// Domain expiry reminders (settings card at the very bottom).
// Independent of server monitoring: runs even with zero servers and while
// the monitor master switch is paused. Telegram + ServerChan (方糖) are
// sent simultaneously (no routing order); each channel must succeed on 3
// separate days per reminder stage, failures/quota defer to the next day.
export const DOMAIN_REMINDER_SEND_HOUR = 9; // Beijing 09:00-11:59 window

const DAY = 86400;
function pad(n) { return String(n).padStart(2, "0"); }
export function fmtYmd(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }
export function parseYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}
export function isYmd(s) { return !!parseYmd(s); }
function ymdToDays(s) { const p = parseYmd(s); return Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86400000); }
export function addDaysYmd(s, days) {
  const dt = new Date((ymdToDays(s) + days) * 86400000);
  return fmtYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
// Add months clamping the day to the target month's last day
// (2027-08-31 minus 2 months = 2027-06-30, never 2027-07-01).
export function addMonthsYmd(s, months) {
  const p = parseYmd(s);
  const total = p.y * 12 + (p.m - 1) + months;
  const y = Math.floor(total / 12), m = total - y * 12 + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return fmtYmd(y, m, Math.min(p.d, last));
}
export function beijingParts(nowSec) {
  const d = new Date((nowSec + 8 * 3600) * 1000);
  return {
    date: fmtYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()),
    hour: d.getUTCHours(),
    text: `${fmtYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

// Whole-year validity when expiry is exactly start + N years, else null.
export function validityYears(start, expiry) {
  if (!isYmd(start) || !isYmd(expiry)) return null;
  for (let n = 1; n <= 50; n++) if (addMonthsYmd(start, n * 12) === expiry) return n;
  return null;
}
export function validityLabel(start, expiry) {
  const n = validityYears(start, expiry);
  if (n) return `${n} 年`;
  const days = ymdToDays(expiry) - ymdToDays(start);
  return days > 0 ? `${days} 天` : "-";
}
// Next cycle after activation: start = old expiry, expiry rolls by the
// same validity (whole years when exact, otherwise the same day count).
export function nextCycle(start, expiry) {
  const n = validityYears(start, expiry);
  if (n) return { start: expiry, expiry: addMonthsYmd(expiry, n * 12) };
  const days = Math.max(1, ymdToDays(expiry) - ymdToDays(start));
  return { start: expiry, expiry: addDaysYmd(expiry, days) };
}

// Reminder stages for one cycle, earliest first, de-duplicated when the
// lead time collapses onto a fixed stage (lead 1 month = the 1-month
// stage; same trigger date keeps only the earliest stage).
export function reminderStages(expiry, leadMonths) {
  const lead = Math.max(1, Math.min(12, Math.trunc(Number(leadMonths) || 2)));
  const raw = [
    { key: "lead", label: `到期前 ${lead} 个月`, date: addMonthsYmd(expiry, -lead) },
    { key: "m1", label: "到期前 1 个月", date: addMonthsYmd(expiry, -1) },
    { key: "d7", label: "到期前 7 天", date: addDaysYmd(expiry, -7) },
    { key: "d0", label: "到期当天", date: expiry },
  ];
  const seen = new Set(), out = [];
  for (const s of raw) {
    if (seen.has(s.date)) continue;
    seen.add(s.date); out.push(s);
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

// Default domains prefilled at the owner's explicit request. Seeded only
// when the list is empty and seeding has never happened; once seeded (or
// once any domain exists) the seeded flag is persisted with the config,
// so deleting a default domain never resurrects it.
export const DEFAULT_DOMAINS = [
  { id: "seed-1", domain: "corg.cc.cd", start: "2026-08-25", expiry: "2027-08-25" },
  { id: "seed-2", domain: "corg.de5.net", start: "2026-09-08", expiry: "2027-09-08" },
  { id: "seed-3", domain: "corg.ccwu.cc", start: "2026-09-25", expiry: "2036-09-25" },
];

export function normalizeDomainReminders(raw) {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v || "{}"); } catch { v = {}; } }
  if (!v || typeof v !== "object" || Array.isArray(v)) v = {};
  const lead = Math.trunc(Number(v.lead_months));
  let domains = (Array.isArray(v.domains) ? v.domains : [])
    .filter((d) => d && typeof d === "object")
    .slice(0, 20)
    .map((d) => ({
      id: String(d.id || "").slice(0, 64),
      domain: String(d.domain || "").trim().toLowerCase().slice(0, 253),
      start: isYmd(d.start) ? d.start : "",
      expiry: isYmd(d.expiry) ? d.expiry : "",
      last_activated_at: Math.max(0, Math.trunc(Number(d.last_activated_at) || 0)),
      prev: d.prev && typeof d.prev === "object" && isYmd(d.prev.start) && isYmd(d.prev.expiry)
        ? { start: d.prev.start, expiry: d.prev.expiry,
            last_activated_at: Math.max(0, Math.trunc(Number(d.prev.last_activated_at) || 0)),
            rounds: (d.prev.rounds && typeof d.prev.rounds === "object") ? d.prev.rounds : {} }
        : null,
      rounds: (d.rounds && typeof d.rounds === "object" && !Array.isArray(d.rounds)) ? d.rounds : {},
    }))
    .filter((d) => d.id && d.domain && d.start && d.expiry && d.start < d.expiry);
  const seeded = v.seeded === true || domains.length > 0;
  if (!seeded && domains.length === 0)
    domains = DEFAULT_DOMAINS.map((d) => ({ ...d, last_activated_at: 0, prev: null, rounds: {} }));
  return {
    enabled: v.enabled !== false,
    lead_months: Number.isFinite(lead) && lead >= 1 && lead <= 12 ? lead : 2,
    seeded: true,
    domains,
  };
}

function channelState(rounds, stageKey, ch) {
  const r = (rounds && rounds[stageKey]) || {};
  const c = r[ch] || {};
  return {
    count: Math.max(0, Math.min(3, Math.trunc(Number(c.count) || 0))),
    last_attempt: isYmd(c.last_attempt) ? c.last_attempt : "",
    last_success: isYmd(c.last_success) ? c.last_success : "",
  };
}

// Enriched view for the settings UI / API.
export function domainReminderView(cfg, nowSec) {
  const today = beijingParts(nowSec).date;
  return {
    enabled: cfg.enabled,
    lead_months: cfg.lead_months,
    domains: cfg.domains.map((d) => {
      const stages = reminderStages(d.expiry, cfg.lead_months);
      const first = stages[0];
      const canActivate = today >= first.date;
      const next = stages.find((s) => s.date > today);
      const active = stages.filter((s) => s.date <= today).pop();
      return {
        id: d.id, domain: d.domain, start: d.start, expiry: d.expiry,
        validity: validityLabel(d.start, d.expiry),
        next_cycle: nextCycle(d.start, d.expiry),
        can_activate: canActivate,
        activate_from: first.date,
        next_reminder: canActivate
          ? (next ? `${next.date}（${next.label}）` : "正在提醒中")
          : `${first.date} 上午（${first.label}）`,
        active_stage: active ? active.label : "",
        last_activated_at: d.last_activated_at,
        last_activated_text: d.last_activated_at ? beijingParts(d.last_activated_at).text : "",
        can_undo: !!d.prev,
        prev_range: d.prev ? `${d.prev.start} ～ ${d.prev.expiry}` : "",
      };
    }),
  };
}

// One cron tick of domain reminders. senders: {telegram(text)->bool,
// serverchan(text)->bool|null} where serverchan returns null when today's
// free quota is already used up (defer, do not count). Both channels are
// attempted in parallel (simultaneous, no order). Returns a summary and
// whether cfg changed (caller persists).
export async function runDomainReminders(cfg, nowSec, senders) {
  const bj = beijingParts(nowSec);
  const sent = [];
  if (!cfg.enabled || !cfg.domains.length) return { sent, changed: false };
  if (bj.hour < DOMAIN_REMINDER_SEND_HOUR || bj.hour >= DOMAIN_REMINDER_SEND_HOUR + 3)
    return { sent, changed: false };
  let changed = false;
  for (const d of cfg.domains) {
    const stages = reminderStages(d.expiry, cfg.lead_months);
    // Per channel: earliest due stage not yet at 3 successful days and
    // not already attempted today. Channels progress independently.
    const jobs = [];
    for (const ch of ["telegram", "serverchan"]) {
      // One attempt per channel per domain per day, across all stages:
      // finishing/attempting one stage today never starts the next today.
      if (stages.some((s) => channelState(d.rounds, s.key, ch).last_attempt === bj.date)) continue;
      const stage = stages.find((s) => {
        if (s.date > bj.date) return false;
        const st = channelState(d.rounds, s.key, ch);
        return st.count < 3 && st.last_attempt !== bj.date;
      });
      if (!stage) continue;
      const st = channelState(d.rounds, stage.key, ch);
      const daysLeft = ymdToDays(d.expiry) - ymdToDays(bj.date);
      const text = [
        `⏰ 域名到期提醒：${d.domain}`,
        `有效期 ${d.start} ～ ${d.expiry}（${validityLabel(d.start, d.expiry)}），${daysLeft > 0 ? `还有 ${daysLeft} 天到期` : daysLeft === 0 ? "今天到期" : `已过期 ${-daysLeft} 天`}。`,
        `这是「${stage.label}」提醒的第 ${st.count + 1}/3 天（${ch === "telegram" ? "Telegram" : "方糖"}）。请去域名网站激活下一个周期，激活成功后到面板设置页最下面「域名到期提醒」点「今年已激活」。`,
      ].join("\n");
      jobs.push({ ch, stage, st, text });
    }
    if (!jobs.length) continue;
    // Simultaneous: start both sends before awaiting either.
    const results = await Promise.all(jobs.map(async (j) => {
      try { return await senders[j.ch](j.text); } catch { return false; }
    }));
    jobs.forEach((j, i) => {
      const okSend = results[i] === true;
      d.rounds[j.stage.key] = d.rounds[j.stage.key] || {};
      d.rounds[j.stage.key][j.ch] = {
        count: okSend ? j.st.count + 1 : j.st.count,
        last_attempt: bj.date,
        last_success: okSend ? bj.date : j.st.last_success,
      };
      changed = true;
      if (okSend) sent.push({ domain: d.domain, stage: j.stage.key, channel: j.ch, count: j.st.count + 1 });
    });
  }
  return { sent, changed };
}
export { DAY as _DAY };
