// Account-wide Cloudflare usage calibration (read-only Analytics token).
// Checks run 3x/day Beijing time from the existing 2-minute cron; the
// hard panel budgets in quota.js remain the guarantee, calibration only
// tightens density earlier when the whole account (other projects
// included) is pacing hot. Any failure keeps the previous level.
export const CF_LIMITS = { requests: 100000, reads: 5000000, writes: 100000, kv_reads: 100000, kv_writes: 1000 };
export const USAGE_SLOTS_BEIJING = [8 * 60 + 10, 14 * 60, 20 * 60]; // 08:10 / 14:00 / 20:00

export function parseUsage(settings = {}) {
  try {
    const u = typeof settings.cf_usage === "string" ? JSON.parse(settings.cf_usage) : settings.cf_usage;
    return u && typeof u === "object" ? u : null;
  } catch { return null; }
}

// Level 0 normal, 1 watch, 2 tight, 3 emergency. Pace = used so far vs
// the share of the UTC quota day elapsed (08:00 Beijing reset); absolute
// share also counts so a late-day spike tightens even if pace math lags.
export function usageLevel(usage, nowSec) {
  if (!usage) return 0;
  const dayStart = Math.floor(nowSec / 86400) * 86400;
  const elapsed = Math.max(0.04, Math.min(1, (nowSec - dayStart) / 86400));
  let level = 0;
  for (const k of ["requests", "reads", "writes"]) {
    const used = Number(usage[k]) || 0;
    const share = used / CF_LIMITS[k];
    const pace = share / elapsed;
    if (pace > 1.6 || share > 0.85) level = Math.max(level, 3);
    else if (pace > 1.15 || share > 0.65) level = Math.max(level, 2);
    else if (pace > 0.85 || share > 0.45) level = Math.max(level, 1);
  }
  return level;
}

// Which calibration slot is due at nowSec (Beijing), or null. A panel
// that has never checked runs once immediately so the user can verify
// the token right after saving it, then follows the 3x/day schedule.
export function dueUsageSlot(prev, nowSec) {
  const bj = new Date((nowSec + 8 * 3600) * 1000);
  const date = bj.toISOString().slice(0, 10);
  const mins = bj.getUTCHours() * 60 + bj.getUTCMinutes();
  if (!prev || !prev.checked_at) return date + ":init";
  for (const slot of USAGE_SLOTS_BEIJING) {
    if (mins >= slot && mins < slot + 30) {
      const key = date + ":" + slot;
      return prev.slot === key ? null : key;
    }
  }
  return null;
}

const GQL = `query Usage($accountTag: string!, $start: Time!, $end: Time!, $date: Date!) {
  viewer { accounts(filter: { accountTag: $accountTag }) {
    workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: $start, datetime_leq: $end }) {
      sum { requests }
    }
    d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date_geq: $date, date_leq: $date }) {
      sum { rowsRead rowsWritten }
    }
    kvOperationsAdaptiveGroups(limit: 10000, filter: { date_geq: $date, date_leq: $date }) {
      sum { requests }
      dimensions { actionType }
    }
  } }
}`;

function sumGroups(groups, field) {
  return (groups || []).reduce((a, g) => a + (Number(g?.sum?.[field]) || 0), 0);
}

// Fetch today's (UTC quota day) account totals. Account id is looked up
// from the token itself, so CF_ANALYTICS_TOKEN is the only secret.
export async function fetchAccountUsage(token, fetchFn = fetch, nowSec = Math.floor(Date.now() / 1000)) {
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const accRes = await fetchFn("https://api.cloudflare.com/client/v4/accounts", { headers });
  const acc = await accRes.json().catch(() => null);
  const accountId = acc?.result?.[0]?.id;
  if (!accRes.ok || !accountId) throw new Error("账号查询失败 HTTP " + accRes.status);
  const dayStart = Math.floor(nowSec / 86400) * 86400;
  const date = new Date(dayStart * 1000).toISOString().slice(0, 10);
  const res = await fetchFn("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST", headers,
    body: JSON.stringify({
      query: GQL,
      variables: {
        accountTag: accountId,
        start: new Date(dayStart * 1000).toISOString(),
        end: new Date(nowSec * 1000).toISOString(),
        date,
      },
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.errors?.length) {
    throw new Error("用量查询失败 HTTP " + res.status + (data?.errors?.[0]?.message ? ": " + data.errors[0].message : ""));
  }
  const acct = data?.data?.viewer?.accounts?.[0];
  if (!acct) throw new Error("用量查询无数据");
  let kvReads = 0, kvWrites = 0;
  for (const g of acct.kvOperationsAdaptiveGroups || []) {
    const n = Number(g?.sum?.requests) || 0;
    if (g?.dimensions?.actionType === "read") kvReads += n;
    else kvWrites += n;
  }
  const usage = {
    checked_at: nowSec, day: date,
    requests: Math.round(sumGroups(acct.workersInvocationsAdaptive, "requests")),
    reads: Math.round(sumGroups(acct.d1AnalyticsAdaptiveGroups, "rowsRead")),
    writes: Math.round(sumGroups(acct.d1AnalyticsAdaptiveGroups, "rowsWritten")),
    kv_reads: Math.round(kvReads), kv_writes: Math.round(kvWrites),
  };
  usage.level = usageLevel(usage, nowSec);
  return usage;
}
