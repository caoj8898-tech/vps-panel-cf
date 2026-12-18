// D1 / Workers free-quota guard.
//
// Hard panel budgets keep a reserve for the account's other projects
// (Workers 100k requests/day and D1 5M reads / 100k writes per day are
// account-wide). The user picks a server count (auto = actual archives,
// manual = slider 1-30) and a density mode; the backend then chooses the
// finest history density / refresh intervals that still fit the budgets.
// Manual count below the actual archive count never under-counts: the
// effective count is max(actual, manual), so no selection can push the
// panel over budget. Agent reporting stays 1/minute/server (unchanged).
//
// Estimate assumptions (shown in settings): home page visible 4h/day,
// detail/compare visible 1h/day at 24h range, plus one 7d and one 30d
// compare scan per day (longer ranges are cached much longer server-side).
export const QUOTA_BUDGETS = { requests: 70000, reads: 3500000, writes: 80000 };
export const QUOTA_MODES = {
  fine: { label: "精细", use: 0.95, home: 15, detail: 60 },
  balanced: { label: "均衡", use: 0.7, home: 15, detail: 60 },
  save: { label: "省额度", use: 0.45, home: 30, detail: 120 },
};
const HIST_CANDIDATES = [1, 2, 3, 5, 10, 15, 30, 60];
const HOME_CANDIDATES = [15, 30, 60, 120, 300];
const DETAIL_CANDIDATES = [60, 120, 300, 600, 900];

function clampCount(v, fallback = 10) {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.max(1, Math.min(30, n)) : fallback;
}
export function normalizeQuotaSettings(settings = {}) {
  return {
    mode: QUOTA_MODES[settings.quota_mode] ? settings.quota_mode : "balanced",
    count_mode: settings.quota_count_mode === "manual" ? "manual" : "auto",
    manual_count: clampCount(settings.quota_manual_count),
  };
}

// Row-read / row-write / request estimate for one day at N servers.
// Reads: report = subset settings(4) + token lookup(1) + state(1) +
// amortized monthly flush/vnstat(0.1); home poll = settings(8) +
// servers/state/monthly(3N) + events(30); cron = settings(8) +
// servers/state/monthly/sent(4N); detail = single-scan history rows.
// Writes: state every report + monthly flush every 10 min + history
// every histMin minutes. SLA lives in the state payload (no reports row).
export function estimateQuota(n, histMin, homeSec, detailSec) {
  const reports = n * 1440;
  const homePolls = 4 * 3600 / homeSec;
  const detailScans = 3600 / detailSec;
  const requests = reports + 720 + homePolls + detailScans + 500;
  const writes = reports + reports / 10 + reports / histMin + 200;
  const reads =
    reports * 6.1 +
    homePolls * (38 + 3 * n) +
    720 * (8 + 4 * n) +
    detailScans * (n * 1440 / histMin + 10) +
    (n * 10080 / histMin) + // one 7d compare scan
    (n * 43200 / histMin) + // one 30d compare scan
    20000; // settings/login/misc
  return {
    requests: Math.round(requests),
    reads: Math.round(reads),
    writes: Math.round(writes),
  };
}

export function computeQuota(settings = {}, actualCount = 0) {
  const sel = normalizeQuotaSettings(settings);
  const actual = Math.max(0, Math.trunc(Number(actualCount) || 0));
  const effective = Math.max(1, actual, sel.count_mode === "manual" ? sel.manual_count : 0);
  const mode = QUOTA_MODES[sel.mode];
  const target = {
    requests: QUOTA_BUDGETS.requests * mode.use,
    reads: QUOTA_BUDGETS.reads * mode.use,
    writes: QUOTA_BUDGETS.writes * mode.use,
  };
  const fits = (est, lim) =>
    est.requests <= lim.requests && est.reads <= lim.reads && est.writes <= lim.writes;
  // Finest density first; refresh intervals only stretch if density alone
  // cannot fit. If even the sparsest combo misses the mode target (e.g.
  // 省额度 at 30 servers, where agent reports alone exceed the target),
  // fall back to the sparsest combo that fits the hard budgets.
  let chosen = null;
  outer:
  for (const histMin of HIST_CANDIDATES) {
    for (const homeSec of HOME_CANDIDATES.filter((s) => s >= mode.home)) {
      for (const detailSec of DETAIL_CANDIDATES.filter((s) => s >= mode.detail)) {
        const est = estimateQuota(effective, histMin, homeSec, detailSec);
        if (fits(est, target)) { chosen = { histMin, homeSec, detailSec, est }; break outer; }
      }
    }
  }
  if (!chosen) {
    // Target unreachable (unavoidable agent reports alone exceed it):
    // pick the sparsest combo inside the hard budgets, i.e. the one with
    // the lowest worst-case utilization against the mode target.
    let bestScore = Infinity;
    for (const histMin of HIST_CANDIDATES) {
      for (const homeSec of HOME_CANDIDATES.filter((x) => x <= 60)) {
        for (const detailSec of DETAIL_CANDIDATES.filter((x) => x <= 300)) {
          const est = estimateQuota(effective, histMin, homeSec, detailSec);
          if (!fits(est, QUOTA_BUDGETS)) continue;
          const score = Math.max(
            est.requests / target.requests, est.reads / target.reads, est.writes / target.writes);
          if (score < bestScore) { bestScore = score; chosen = { histMin, homeSec, detailSec, est }; }
        }
      }
    }
  }
  if (!chosen) {
    const histMin = 60, homeSec = 300, detailSec = 900;
    chosen = { histMin, homeSec, detailSec, est: estimateQuota(effective, histMin, homeSec, detailSec) };
  }
  return {
    mode: sel.mode,
    mode_label: mode.label,
    count_mode: sel.count_mode,
    manual_count: sel.manual_count,
    actual_count: actual,
    effective_count: effective,
    history_interval_min: chosen.histMin,
    home_refresh_sec: chosen.homeSec,
    detail_refresh_sec: chosen.detailSec,
    report_interval_sec: 60,
    estimate: chosen.est,
    budgets: { ...QUOTA_BUDGETS },
    within_budget: fits(chosen.est, QUOTA_BUDGETS),
  };
}
