// vps-panel-cf phase 1: Cloudflare Workers + D1 rewrite of vps-panel 20261217.1.
// Plain ES modules, no build step. Agent (agent.sh) unchanged except PANEL_URL:
//   POST /api/report  header X-Token: <server token>, JSON payload (see agent.sh)
//   POST /api/pair    {agent_id, hostname} -> {status:"pending"} |
//                     {status:"bound", server_id, token}
// Report response keeps the exact shape agent.sh parses with sed:
//   {"ok":true,"throttle":{"mode":...,"limit_mbps":...,"reset_day":...,
//    "period":...,...},"update":{"agent_sha":"...","agent_url":"/dl/agent.sh"}}
// Monitor master switch: when paused, report/pair replies tell agents to
// sleep 5min between probes, cron alerts/calibration stop,
// and all archives/history/monthly data are retained for resume.
// Agent self-update ported from old panel: update offered when the agent's
// reported agent_sha differs from the embedded agent.sh (src/agent-sh.js);
// agent downloads /dl/agent.sh with X-Agent-Token, verifies sha256 + bash
// syntax itself, then replaces and restarts. Panel never sends commands.
// New-machine install: GET /dl/install-agent.sh is public and secret-free
// (embedded agent.sh + empty TOKEN); the agent pairs with a self-generated
// agent_id and only receives a server token after admin approval.
// Password storage: pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>
// (Workers WebCrypto has no scrypt; old scrypt hashes cannot be verified
// here, importing one forces a password reset via /setup.)
import { DASHBOARD_HTML, LOGIN_HTML } from "./ui.js";
import { SETTINGS_HTML, SETUP_HTML } from "./settings-ui.js";
import { AGENT_SH } from "./agent-sh.js";
import { VERSION } from "./version.js";
import { themeSnippet, lightBgColor } from "./theme.js";
import { computeQuota, normalizeQuotaSettings } from "./quota.js";
import { fetchAccountUsage, parseUsage, dueUsageSlot } from "./usage.js";
import { normalizeDomainReminders, domainReminderView, runDomainReminders, nextCycle, reminderStages, isYmd, beijingParts } from "./domain-reminders.js";
export { normalizeDomainReminders, domainReminderView, runDomainReminders } from "./domain-reminders.js";
import { geoView, geoNeedsLookup, lookupIpGeo, cleanIp, cleanGeoText, normalizeCountryCode, cityEn, cityZh } from "./ip-geo.js";
export { geoView, geoNeedsLookup, lookupIpGeo, normalizeProvider, cityZh, cityEn, normalizeCountryCode } from "./ip-geo.js";
import { normalizeRestock, normalizeRestockPlan, restockView, runRestockTick, fetchStockPage, parsePlanInfo, planInfoFromUrl, validatePublicUrl, takeProbeTasks, applyProbeResults, queueFetchTask, fetchTaskStage, parsePastedText, RESTOCK_MAX_PLANS, RESTOCK_MIN_INTERVAL, RESTOCK_MAX_INTERVAL, RESTOCK_MANUAL_MIN_GAP_SEC } from "./restock.js";
export { normalizeRestock, restockMessage, runRestockTick, parseStock, parseCoupon, parsePlanInfo, validatePublicUrl, DEFAULT_RESTOCK_PLANS, takeProbeTasks, applyProbeResults, queueProbeTask, queueFetchTask, fetchTaskStage, FETCH_ROTATE_SEC, parsePastedText, classifyPasteLine, parseIpInfo, configMissingFromNote, altFreshness, stockHit } from "./restock.js";
import { ICON_512_B64, ICON_192_B64, APPLE_TOUCH_ICON_B64, FAVICON_B64 } from "./icons.js";
export { VERSION };

export const SERVER_COLORS = ["#3a7cc0", "#e67e22", "#1d9e5f", "#9b59b6", "#d94f4f", "#16a085", "#b8860b", "#5d6d7e"];
export const HIST_RANGES = { "24h": [24 * 3600, 60], "7d": [7 * 24 * 3600, 600], "30d": [30 * 24 * 3600, 3600] };
const HIST_COLS = ["cpu_pct", "mem_pct", "disk_pct", "rx_speed", "tx_speed", "ping1", "ping2", "ping3", "loss1", "loss2", "loss3"];
const CARRIER_IDX = { "电信": 0, "联通": 1, "移动": 2 };
const PBKDF2_ITER = 100000;
const PWA_ICONS = {
  "/icon-512.png": ICON_512_B64,
  "/icon-192.png": ICON_192_B64,
  "/apple-touch-icon.png": APPLE_TOUCH_ICON_B64,
  "/favicon.png": FAVICON_B64,
  "/favicon.ico": FAVICON_B64,
};
const SESSION_DAYS = 90;

// ---------- small helpers ----------
const enc = new TextEncoder();
export function b64(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}
export function unb64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function timingSafeEqual(a, b) {
  const x = enc.encode(String(a ?? "")), y = enc.encode(String(b ?? ""));
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
function randToken(bytes = 24) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function num(v, d = 0) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function numOrNull(v) { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
function round2(v) { return v === null || v === undefined ? null : Math.round(Number(v) * 100) / 100; }
export function escHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
export function validColor(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || "")); }
export const DEFAULT_SITE_TITLE = "Boss j的服务器cf";
const OLD_DEFAULT_SITE_TITLE = "Boss j的服务器";
export function siteTitle(settings) {
  const t = String(settings?.site_title || "").trim();
  // Fresh installs and panels still on the old default get the new default;
  // any other custom title is preserved (editable in settings).
  return !t || t === OLD_DEFAULT_SITE_TITLE ? DEFAULT_SITE_TITLE : t;
}
// Home-screen app name is exactly the site title (no extra "cf" suffix).
function appName(settings) { return siteTitle(settings); }
// Home "按种类" group headings, editable in settings 外观; empty = default.
export const DEFAULT_GROUP_LABELS = { oracle: "甲骨文 Oracle", aws: "AWS", vps: "普通 VPS" };
export function groupLabelsOf(settings) {
  let raw = {};
  try { raw = JSON.parse(settings?.group_labels || "{}") || {}; } catch { raw = {}; }
  if (typeof raw !== "object" || Array.isArray(raw)) raw = {};
  const out = {};
  for (const k of Object.keys(DEFAULT_GROUP_LABELS)) {
    const v = String(raw[k] ?? "").replace(/\s+/g, " ").trim().slice(0, 32);
    out[k] = v || DEFAULT_GROUP_LABELS[k];
  }
  return out;
}
// Custom home groups + per-group manual order (按种类 view). Stored as one
// settings JSON: {custom:[{id,name,members:[serverId]}],orders:{groupKey:[serverId]}}.
// A server belongs to at most one custom group (first wins); members not in a
// custom group fall back to their auto kind (oracle/aws/vps). Orders are
// per-group and independent of the global manual order; servers missing from
// an order list keep manual order after the listed ones (new servers last).
export function normalizeHomeGroups(raw, validIds = null) {
  let obj = raw;
  if (typeof obj === "string") { try { obj = JSON.parse(obj || "{}"); } catch { obj = {}; } }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) obj = {};
  const idOk = (v) => /^[A-Za-z0-9_-]{1,48}$/.test(String(v || ""));
  const cleanIds = (arr) => {
    const out = [], seen = new Set();
    for (const v of Array.isArray(arr) ? arr : []) {
      const id = String(v || "");
      if (!idOk(id) || seen.has(id)) continue;
      if (validIds && !validIds.has(id)) continue;
      seen.add(id); out.push(id);
      if (out.length >= 200) break;
    }
    return out;
  };
  const custom = [], usedMembers = new Set(), usedGroupIds = new Set();
  for (const g of Array.isArray(obj.custom) ? obj.custom : []) {
    if (!g || typeof g !== "object" || Array.isArray(g)) continue;
    const gid = String(g.id || "");
    if (!idOk(gid) || ["oracle", "aws", "vps"].includes(gid) || usedGroupIds.has(gid)) continue;
    const name = String(g.name ?? "").replace(/\s+/g, " ").trim().slice(0, 32);
    if (!name) continue;
    usedGroupIds.add(gid);
    const members = cleanIds(g.members).filter((id) => !usedMembers.has(id));
    members.forEach((id) => usedMembers.add(id));
    custom.push({ id: gid, name, members });
    if (custom.length >= 20) break;
  }
  const orders = {};
  const rawOrders = obj.orders && typeof obj.orders === "object" && !Array.isArray(obj.orders) ? obj.orders : {};
  for (const k of Object.keys(rawOrders)) {
    if (!idOk(k)) continue;
    if (!["oracle", "aws", "vps"].includes(k) && !usedGroupIds.has(k)) continue;
    const list = cleanIds(rawOrders[k]);
    if (list.length) orders[k] = list;
  }
  return { custom, orders };
}
export function homeGroupsOf(settings) { return normalizeHomeGroups(settings?.home_groups || "{}"); }
export function cleanSysinfo(v) {
  const s = String(v || "").trim().slice(0, 32);
  if (s === "独立服务器") return s;
  const low = s.toLowerCase();
  return /^[a-z0-9][a-z0-9_.\-]{0,23}$/.test(low) ? low : "";
}
// Disk used/total display: GiB (1024-based), labelled GB — same basis as
// the traffic figures, so a 100G volume no longer reads as 102.89 GB.
export function fmtGb(n) {
  n = Number(n);
  if (n < 10 * 1024 * 1024) return (n / 1024 ** 2).toFixed(1) + " MB";
  if (n >= 1024 ** 4) return (n / 1024 ** 4).toFixed(2) + " TB";
  return (n / 1024 ** 3).toFixed(2) + " GB";
}
// Traffic is accounted in GiB (1024-based) like the providers do
// (DediRock/MULTACOM quotas 2048/4096, Oracle free tier 10240), while the
// panel still labels the units GB/TB to match the provider pages.
export const GIB = 1024 ** 3;
export function fmtTrafficGb(n) {
  n = Number(n);
  if (n < 10 * 1024 * 1024) return (n / 1024 ** 2).toFixed(1) + " MB";
  if (n >= 1024 ** 4) return (n / 1024 ** 4).toFixed(2) + " TB";
  return (n / GIB).toFixed(2) + " GB";
}
// quota_gb is stored in GiB (labelled GB). Archives created before
// 2026-12-29 stored decimal-TB quotas (1000/2000/4000/10000 meaning
// 1/2/4/10 TB); convert those once to 1024/2048/4096/10240 and mark
// quota_unit="gib" so a later intentional 2000 stays 2000 GiB.
export function migrateLegacyQuota(srv) {
  if (!srv || typeof srv !== "object") return srv;
  if (srv.quota_unit !== "gib") {
    const q = num(srv.quota_gb);
    if (q > 0 && q % 1000 === 0) srv.quota_gb = q / 1000 * 1024;
    srv.quota_unit = "gib";
  }
  return srv;
}
export function quotaBytes(srv) {
  return num(migrateLegacyQuota({ ...srv }).quota_gb) * GIB;
}
// Spec totals as entered at provisioning （开机规格）: when set, the panel
// shows that total (disk 100G reads 100.00 GB, memory 12G reads 12.00 GB)
// while used stays the measured value; blank/0 = measured total.
// Bytes are scaled to each display formatter's basis (memory fmtBytes is
// 1000-based, disk fmtTraffic/fmtGb is 1024-based) so the entered number
// is exactly what shows.
export function autoMemSpecGb(measured) {
  // Whole-machine memory spec: MemTotal is a bit under the provisioned
  // size (12G Oracle ARM reports ~12.50 decimal GB = 11.64 GiB).
  // Snap to the integer GB spec when close; otherwise no guessing.
  const est = num(measured) / 1000 ** 3 / 1.0417;
  const snap = Math.round(est);
  return snap >= 1 && snap <= 1024 && Math.abs(snap - est) <= 0.25 ? snap : 0;
}
export function autoSpecGb(srv, kind, measured, deviceTotal = 0) {
  const manual = num(kind === "mem" ? srv?.spec_mem_gb : srv?.spec_disk_gb);
  if (manual > 0) return manual;
  if (kind === "disk") {
    const dev = num(deviceTotal);
    // Whole-disk size read on the machine (lsblk/blockdev): a 100G
    // boot volume reports exactly 100 GiB even though df shows 95.82.
    if (dev > 0 && dev >= num(measured) * 0.9) return Math.round(dev / GIB * 100) / 100;
    return 0;
  }
  return autoMemSpecGb(measured);
}
export function specTotalBytes(srv, kind, measured, deviceTotal = 0) {
  const spec = autoSpecGb(srv, kind, measured, deviceTotal);
  if (!(spec > 0)) return num(measured);
  if (kind === "disk" && !(num(srv?.spec_disk_gb) > 0) && num(deviceTotal) > 0)
    return num(deviceTotal);
  return spec * (kind === "mem" ? 1000 ** 3 : GIB);
}

// ---------- time / period / alive ----------
// period_tz: "utc" = UTC midnight reset; "local" = Beijing time (UTC+8)
// midnight reset. Oracle servers always reset at UTC midnight: Oracle's
// official traffic cycle is the UTC calendar month (the brief Beijing
// reset in v20270101.1 was reverted at Alex's word 2027-01-01), whatever
// period_tz was stored before; other providers keep their stored reset
// timezone.
export function periodTz(srv) {
  if (isOracleType(srv)) return "utc";
  return String(srv?.period_tz || "").trim().toLowerCase() === "utc" ? "utc" : "local";
}
function wallClock(srv, tsSec) {
  const offset = periodTz(srv) === "utc" ? 0 : 8 * 3600;
  const d = new Date((tsSec + offset) * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), offset };
}
function fmtDate(y, m, d) { return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }
export function periodStartDate(srv, tsSec) {
  const rd = Math.max(1, Math.min(28, Math.trunc(num(srv?.reset_day, 1)) || 1));
  const w = wallClock(srv, tsSec);
  if (w.d >= rd) return fmtDate(w.y, w.m, rd);
  const pm = w.m === 1 ? 12 : w.m - 1, py = w.m === 1 ? w.y - 1 : w.y;
  return fmtDate(py, pm, rd);
}
export function periodKey(srv, tsSec) { return periodStartDate(srv, tsSec); }
export function nextResetTs(srv, tsSec) {
  const rd = Math.max(1, Math.min(28, Math.trunc(num(srv?.reset_day, 1)) || 1));
  const [y, m] = periodStartDate(srv, tsSec).split("-").map(Number);
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  const offset = periodTz(srv) === "utc" ? 0 : 8 * 3600;
  return Date.UTC(ny, nm - 1, rd) / 1000 - offset;
}
export function beijingDateStr(tsSec) {
  const d = new Date((tsSec + 8 * 3600) * 1000);
  return fmtDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}
export function beijingTimeStr(tsSec) {
  const d = new Date((tsSec + 8 * 3600) * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
export function cleanCreated(v, nowSec = Math.floor(Date.now() / 1000)) {
  const s = String(v || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "";
  if (y < 2010 || s > beijingDateStr(nowSec)) return "";
  return s;
}
export function showDays(srv) {
  // Legacy archives defaulted show_alive=false before the toggle was
  // honoured on the home page, so an unset flag means "show" (the old
  // visible behaviour). Only an explicit toggle (show_alive_set) hides.
  return srv?.show_alive_set ? !!srv.show_alive : true;
}
export function aliveDays(srv, nowSec = Math.floor(Date.now() / 1000)) {
  if (!showDays(srv)) return null;
  if ((srv?.server_type !== undefined || srv?.id || srv?.name) && !isOracleType(srv)) return null;
  const s = cleanCreated(srv.created_manual, nowSec) || cleanCreated(srv.created, nowSec);
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  const [ty, tm, td] = beijingDateStr(nowSec).split("-").map(Number);
  const diff = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86400000);
  return Math.max(1, diff + 1);
}
export function expireDays(srv, nowSec) {
  const exp = String(srv?.expire_date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) return null;
  const [y, m, d] = exp.split("-").map(Number);
  const [ty, tm, td] = beijingDateStr(nowSec).split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}
export function isOracleServer(srv) {
  const t = `${srv?.id || ""} ${srv?.name || ""}`.toLowerCase();
  return t.includes("oracle") || t.includes("甲骨文");
}
// Server type: "auto" (name/ID contains oracle/甲骨文 -> Oracle), or manual
// override "oracle" / "vps" from settings.
export function serverType(srv) {
  const t = String(srv?.server_type || "auto").toLowerCase();
  if (t === "oracle" || t === "vps") return t;
  return isOracleServer(srv) ? "oracle" : "vps";
}
export function isOracleType(srv) { return serverType(srv) === "oracle"; }
// Same account, several machines (Alex 2026-12-31): the ID typed at create
// time is the ACCOUNT id and stays identical for every machine on that
// account (e.g. Oracle x N); machines are told apart by name. Internally
// each archive still needs its own key for history/monthly/bindings, so
// later machines get a hidden internal id (Oracle-2, ...) that is never
// shown as the server ID. Monthly quota is shared per account: usage of
// all machines on the account sums against one pool (the largest quota
// set on any of them, e.g. Oracle 10240 total, not per machine).
export function accountIdOf(srv) { return String(srv?.account_id || srv?.id || ""); }
export function uniqueInternalId(base, servers) {
  const taken = new Set((servers || []).map((x) => String(x.id).toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) { const c = `${base}-${n}`; if (!taken.has(c.toLowerCase())) return c; }
}
export function uniqueMachineName(name, servers) {
  const taken = new Set((servers || []).map((x) => String(x.name || "").trim()).filter(Boolean));
  let nm = String(name || "").trim();
  if (!nm || !taken.has(nm)) return nm;
  const m = nm.match(/^(.*?)(\d+)$/);
  if (m) {
    let n = parseInt(m[2], 10);
    do { n++; nm = m[1] + String(n).padStart(m[2].length, "0"); } while (taken.has(nm));
    return nm;
  }
  let n = 2;
  while (taken.has(nm + String(n).padStart(2, "0"))) n++;
  return nm + String(n).padStart(2, "0");
}
// Cumulative online seconds within the current reset cycle, recorded by the
// panel in the state payload (_online_sec/_online_period). Offline gaps do
// not add, reboot/reinstall do not reset (same archive), a new cycle does.
export function onlineSeconds(srv, payloadObj, nowSec) {
  if (!payloadObj || String(payloadObj._online_period || "") !== periodKey(srv, nowSec)) return 0;
  return Math.max(0, Math.trunc(num(payloadObj._online_sec)));
}
export function onlineDays(srv, payloadObj, nowSec) {
  return Math.floor(onlineSeconds(srv, payloadObj, nowSec) / 86400);
}
export function monthlyUsed(srv, pkey, mrx, mtx) {
  let rx = num(mrx), tx = num(mtx);
  if (String(srv.vnstat_period || "") === pkey) { rx += num(srv.vnstat_rx); tx += num(srv.vnstat_tx); }
  const used = { tx, rx, both: rx + tx, max: Math.max(rx, tx) }[srv.net_mode || "tx"] ?? tx;
  return used + (String(srv.used_offset_period || "") === pkey ? num(srv.used_offset) : 0);
}
// Manual official-traffic calibration: the user fills the provider page's
// current used GB (GiB accounting, GB label); we store only the delta
// against the panel's own accumulation (+vnStat baseline) for this period,
// so the card aligns to the official number at save time and keeps
// accumulating from there. Re-calibrating replaces the delta, never stacks;
// the next period ignores it (used_offset_period mismatch).
export function officialCalibrationOffset(srv, pkey, mrx, mtx, officialGb) {
  const base = monthlyUsed({ ...srv, used_offset: 0, used_offset_period: "" }, pkey, mrx, mtx);
  return Math.round(num(officialGb) * GIB) - base;
}
export function throttleInstruction(srv, nowSec, mrx, mtx) {
  const pkey = periodKey(srv, nowSec);
  const used = monthlyUsed(srv, pkey, mrx, mtx);
  const quota = quotaBytes(srv);
  const pct = quota > 0 ? used / quota * 100 : 0;
  const th = srv.throttle || {}, co = srv.cutoff || {};
  let mode = "none", limit = 0;
  if (quota > 0 && num(srv.throttle_cleared_until) <= nowSec) {
    if (co.enabled && pct >= num(co.pct, 95)) mode = "cutoff";
    else if (th.enabled && pct >= num(th.pct, 80)) { mode = "limit"; limit = Math.trunc(num(th.mbps, 5)) || 5; }
  }
  return {
    mode, limit_mbps: limit, pct: Math.round(pct * 10) / 10,
    limit_pct: num(th.pct, 80), cutoff_pct: num(co.pct, 95),
    limit_enabled: !!th.enabled, cutoff_enabled: !!co.enabled,
    reset_day: Math.trunc(num(srv.reset_day, 1)) || 1, period: pkey, period_tz: periodTz(srv),
  };
}

// ---------- password / session ----------
export async function hashPassword(pwd) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pwd)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITER }, key, 256);
  return `pbkdf2-sha256$${PBKDF2_ITER}$${b64(salt)}$${b64(bits)}`;
}
// Returns {ok, legacy, needsReset}. Legacy plaintext is verified then caller
// rehashes. Old scrypt hashes cannot be verified in Workers: needsReset.
export async function verifyPassword(pwd, stored) {
  stored = String(stored || "");
  if (stored.startsWith("pbkdf2-sha256$")) {
    try {
      const [, iter, saltB64, hashB64] = stored.split("$");
      const key = await crypto.subtle.importKey("raw", enc.encode(String(pwd)), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt: unb64(saltB64), iterations: Math.trunc(num(iter, PBKDF2_ITER)) }, key, 256);
      return { ok: timingSafeEqual(b64(bits), hashB64), legacy: false, needsReset: false };
    } catch { return { ok: false, legacy: false, needsReset: false }; }
  }
  if (stored.startsWith("scrypt$")) return { ok: false, legacy: false, needsReset: true };
  if (!stored) return { ok: false, legacy: false, needsReset: true };
  return { ok: timingSafeEqual(String(pwd), stored), legacy: true, needsReset: false };
}
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sessionToken(settings, user, expiry) {
  const secret = settings.session_secret || ("vps-session:" + (settings.dashboard_password || ""));
  return `${expiry}.${await hmacHex(secret, `${user}:${expiry}`)}`;
}

// ---------- embedded agent.sh (self-update) ----------
let agentShaPromise = null;
export function agentSha() {
  if (!agentShaPromise) {
    agentShaPromise = crypto.subtle.digest("SHA-256", enc.encode(AGENT_SH))
      .then((d) => [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  }
  return agentShaPromise;
}
export { AGENT_SH };

// ---------- public install script (no secrets) ----------
// Served unauthenticated so a brand-new machine can install with one line:
//   curl -fsSL https://panel.example.com/dl/install-agent.sh | bash -s -- https://panel.example.com
// It embeds the same agent.sh, writes agent.conf with TOKEN= (empty) and
// starts pairing; a token is issued only after admin approval in settings.
// Nothing secret is in here: no server token, no password, no keys.
export function installAgentScript() {
  return `#!/usr/bin/env bash
# Vps Panel Agent 安装脚本（新机器一行安装，自动配对模式）
# 用法：curl -fsSL <面板地址>/dl/install-agent.sh | bash -s -- <面板地址>
# 不带 Token：装完去面板「设置 → 待绑定的 Agent」核对主机名/IP 后批准，
# 它会自动领到 Token 开始上报。未批准前拿不到任何数据和控制权。
set -e
if [ "$(id -u)" != "0" ]; then
  echo "请用 root 运行" >&2
  exit 1
fi
PANEL_URL="\${1:-}"
case "$PANEL_URL" in
  https://*|http://*) ;;
  *) echo "用法：curl -fsSL <面板地址>/dl/install-agent.sh | bash -s -- <面板地址>" >&2; exit 1 ;;
esac
case "$PANEL_URL" in
  *[!A-Za-z0-9:./_-]*) echo "面板地址格式不对" >&2; exit 1 ;;
esac
PANEL_URL="\${PANEL_URL%/}"
# 依赖（已装会跳过，装不上也不中断：agent 会降级上报）
if command -v apt-get >/dev/null 2>&1; then
  apt-get update -qq >/dev/null 2>&1 || true
  apt-get install -y -qq curl iputils-ping iproute2 vnstat >/dev/null 2>&1 || true
  systemctl enable --now vnstat >/dev/null 2>&1 || true
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y -q curl iputils iproute vnstat >/dev/null 2>&1 || true
elif command -v yum >/dev/null 2>&1; then
  yum install -y -q curl iputils iproute vnstat >/dev/null 2>&1 || true
elif command -v apk >/dev/null 2>&1; then
  apk add --no-cache curl iputils iproute2 vnstat >/dev/null 2>&1 || true
fi
DEST="/opt/vps-agent"
mkdir -p "$DEST"
cat > "$DEST/agent.sh" <<'VPS_AGENT_SH_EOF'
${AGENT_SH}VPS_AGENT_SH_EOF
chmod +x "$DEST/agent.sh"
cat > "$DEST/agent.conf" <<EOF
PANEL_URL=$PANEL_URL
TOKEN=
INTERVAL=60
PING_TARGETS="电信|202.102.134.68,联通|210.21.196.6,移动|211.136.192.6"
EOF
chmod 600 "$DEST/agent.conf" 2>/dev/null || true
chown root:root "$DEST/agent.conf" 2>/dev/null || true
if command -v systemctl >/dev/null 2>&1; then
  cat > /etc/systemd/system/vps-agent.service <<EOF
[Unit]
Description=Vps Panel Agent (metrics reporter, outbound only)
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/env bash $DEST/agent.sh
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable vps-agent >/dev/null 2>&1 || true
  systemctl restart vps-agent
else
  nohup bash "$DEST/agent.sh" >/var/log/vps-agent.log 2>&1 &
fi
echo "Agent 已启动（自动配对模式，还没有 Token）。"
echo "去面板「设置 → 待绑定的 Agent」，核对主机名和 IP 是这台机后，选档案批准绑定。"
echo "批准后约 1 分钟开始上报；申请 30 分钟没批准会自动过期，Agent 会重新申请。"
`;
}

// ---------- D1 access ----------
async function getSettings(db, keys = null) {
  const sql = keys && keys.length
    ? `SELECT k, v FROM settings WHERE k IN (${keys.map(() => "?").join(",")})`
    : "SELECT k, v FROM settings";
  const stmt = db.prepare(sql);
  const { results } = await (keys && keys.length ? stmt.bind(...keys) : stmt).all();
  const out = {};
  for (const r of results || []) out[r.k] = r.v;
  return out;
}
async function setSetting(db, k, v) {
  await db.prepare("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
    .bind(k, v === null || v === undefined ? null : String(v)).run();
}
async function getServers(db) {
  const { results } = await db.prepare("SELECT id, sort, data FROM servers ORDER BY sort, id").all();
  return (results || []).map((r) => { try { return migrateLegacyQuota(JSON.parse(r.data)); } catch { return { id: r.id }; } });
}
async function getServerByToken(db, token) {
  if (!token) return null;
  const row = await db.prepare(
    "SELECT data, (SELECT COUNT(*) FROM servers) AS total FROM servers WHERE token = ?")
    .bind(token).first();
  if (!row) return null;
  try { return { srv: migrateLegacyQuota(JSON.parse(row.data)), total: num(row.total) }; } catch { return null; }
}
async function saveServer(db, srv, sort) {
  if (sort === undefined) {
    const row = await db.prepare("SELECT sort FROM servers WHERE id = ?").bind(srv.id).first();
    sort = row ? row.sort : 0;
  }
  await db.prepare("INSERT INTO servers (id, sort, data, token) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET sort = excluded.sort, data = excluded.data, token = excluded.token")
    .bind(srv.id, sort, JSON.stringify(srv), String(srv.token || "")).run();
}
async function addEvent(db, serverId, kind, text, nowSec) {
  try {
    await db.prepare("INSERT INTO events (ts, server_id, kind, text) VALUES (?, ?, ?, ?)")
      .bind(nowSec, serverId || "", kind, text).run();
  } catch { /* events must never break reporting */ }
}
function alertsOf(settings) {
  try { return JSON.parse(settings.alerts || "{}"); } catch { return {}; }
}
export const MONITOR_PAUSED_SLEEP_SEC = 300;
export function monitorState(settings = {}) {
  const paused = settings.monitor_paused === "1" || settings.monitor_paused === 1 || settings.monitor_paused === true;
  const resumed_at = paused ? 0 : Math.max(0, Math.trunc(num(settings.monitor_resumed_at)));
  const fresh_at = paused ? 0 : Math.max(0, Math.trunc(num(settings.monitor_resume_fresh_at)));
  return {
    paused,
    paused_at: paused ? Math.max(0, Math.trunc(num(settings.monitor_paused_at))) : 0,
    resumed_at,
    fresh_at,
    fresh_pending: !!(resumed_at && !fresh_at),
    sleep_sec: MONITOR_PAUSED_SLEEP_SEC,
  };
}

// ---------- notify ----------
// Alert routing: ServerChan (方糖) free tier is ~5/day, so when both
// ServerChan and Telegram are configured, the first 5 alerts each Beijing
// day go via ServerChan only, from the 6th on via Telegram only. With
// only one of them configured, that one is always used. Webhook always
// receives. ServerChan sends are counted per Beijing day in settings
// (serverchan_daily); only successful sends count. If ServerChan fails
// inside its 5, fall back to Telegram so the alert is not lost.
export const SERVERCHAN_DAILY_LIMIT = 5;
export function serverchanDaily(settings = {}, nowSec = Math.floor(Date.now() / 1000)) {
  const date = beijingDateStr(nowSec);
  let used = 0;
  try {
    const d = JSON.parse(settings.serverchan_daily || "{}");
    if (d && d.date === date) used = Math.max(0, Math.trunc(num(d.count)));
  } catch { }
  return { date, used, limit: SERVERCHAN_DAILY_LIMIT };
}
export async function notify(settings, text, fetchFn = fetch, opts = {}) {
  const alerts = alertsOf(settings);
  const title = siteTitle(settings);
  // Restock (VPS到货) pushes carry their own label and no panel-title
  // prefix (Alex: 不显示 cf-panel); every other alert keeps the prefix.
  if (!opts.noTitlePrefix && !String(text).startsWith(`[${title}]`)) text = `[${title}] ${text}`;
  const channels = [], failed = [];
  const tg = alerts.telegram || {};
  const hasTg = !!(tg.bot_token && tg.chat_id);
  const hasSc = !!alerts.serverchan_sendkey;
  const nowSec = Math.trunc(num(opts.nowSec)) || Math.floor(Date.now() / 1000);
  const daily = serverchanDaily(settings, nowSec);
  const all = opts.allChannels === true; // test push: verify every channel
  let useSc = hasSc && (all || !hasTg || daily.used < SERVERCHAN_DAILY_LIMIT);
  let useTg = hasTg && (all || !hasSc || daily.used >= SERVERCHAN_DAILY_LIMIT);
  const sendTg = async () => {
    try {
      const r = await fetchFn(`https://api.telegram.org/bot${tg.bot_token}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ chat_id: String(tg.chat_id), text }).toString(),
      });
      if (r && r.ok) channels.push("Telegram"); else failed.push("Telegram");
    } catch { failed.push("Telegram"); }
  };
  if (useSc) {
    let scOk = false;
    try {
      const [first, ...rest] = text.split("\n");
      const r = await fetchFn(`https://sctapi.ftqq.com/${alerts.serverchan_sendkey}.send`, {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ title: first, desp: rest.join("\n") || first }).toString(),
      });
      if (r && r.ok) { channels.push("Server酱"); scOk = true; } else failed.push("Server酱");
    } catch { failed.push("Server酱"); }
    if (scOk) {
      daily.used += 1;
      settings.serverchan_daily = JSON.stringify({ date: daily.date, count: daily.used });
      if (opts.db) {
        try { await setSetting(opts.db, "serverchan_daily", settings.serverchan_daily); } catch { }
      }
    } else if (hasTg && !useTg) {
      useTg = true; // ServerChan failed inside its quota: Telegram fallback
    }
  }
  if (useTg) await sendTg();
  if (alerts.webhook_url) {
    try {
      const r = await fetchFn(alerts.webhook_url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (r && r.ok) channels.push("Webhook"); else failed.push("Webhook");
    } catch { failed.push("Webhook"); }
  }
  return { ok: channels, failed, serverchan_today: daily };
}

// After pause -> resume, once every enabled agent (bound, or has reported
// before) has reported fresh data at/after the resume moment, announce
// exactly once per resume: one push via the configured channels
// (Telegram / ServerChan / webhook) plus fresh_at for the home banner.
// The conditional UPDATE claims the announcement so concurrent reports
// cannot double-push. Servers never bound/reported do not block it.
export async function maybeResumeFresh(db, settings, nowSec, fetchFn = fetch) {
  const mon = monitorState(settings);
  if (mon.paused || !mon.resumed_at || mon.fresh_at) return false;
  const rows = ((await db.prepare(
    `SELECT s.id AS id, st.last_ts AS last_ts,
            EXISTS(SELECT 1 FROM bindings b WHERE b.server_id = s.id) AS bound
     FROM servers s LEFT JOIN state st ON st.server_id = s.id`).all()).results || []);
  const enabled = rows.filter((r) => num(r.last_ts) > 0 || num(r.bound) > 0);
  if (!enabled.length || !enabled.every((r) => num(r.last_ts) >= mon.resumed_at)) return false;
  const claim = await db.prepare(
    "UPDATE settings SET v = ? WHERE k = 'monitor_resume_fresh_at' AND (v IS NULL OR v = '' OR v = '0')")
    .bind(String(nowSec)).run();
  if (!num(claim?.meta?.changes)) return false;
  settings.monitor_resume_fresh_at = String(nowSec);
  const msg = `✅ 监控已恢复，数据已是最新（更新于 ${beijingTimeStr(nowSec)}，全部 ${enabled.length} 台已上报）`;
  if (alertsOf(settings).enabled !== false) await notify(settings, msg, fetchFn, { db, nowSec });
  await addEvent(db, "", "monitor", msg, nowSec);
  return true;
}

// ---------- HTTP helpers ----------
function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
}
function html(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache, no-store, must-revalidate", ...extra } });
}
function clientIp(req) {
  return req.headers.get("CF-Connecting-IP") || (req.headers.get("X-Forwarded-For") || "").split(",")[0].trim() || "unknown";
}
function sameOrigin(req) {
  const origin = req.headers.get("Origin") || req.headers.get("Referer") || "";
  if (!origin) return true; // curl/API clients send none (same as old panel)
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}
async function readBody(req) {
  const len = num(req.headers.get("Content-Length"));
  if (len > 1048576) return { error: 413 };
  const text = await req.text();
  if (enc.encode(text).length > 1048576) return { error: 413 };
  return { text };
}
async function readJson(req) {
  const { text, error } = await readBody(req);
  if (error) return { error };
  try { return { data: JSON.parse(text || "{}") }; } catch { return { error: 400 }; }
}
function cookieValue(req, name) {
  for (const part of (req.headers.get("Cookie") || "").split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return "";
}

// ---------- login lockout (5 fails / 10 min -> 15 min lock, per IP) ----------
async function loginLocked(db, ip, nowSec) {
  const row = await db.prepare("SELECT locked_until FROM login_fails WHERE ip = ?").bind(ip).first();
  return !!(row && num(row.locked_until) > nowSec);
}
async function noteLoginFail(db, settings, ip, nowSec, fetchFn) {
  const row = await db.prepare("SELECT fails, locked_until, alerted_ts FROM login_fails WHERE ip = ?").bind(ip).first();
  let fails = [];
  try { fails = JSON.parse(row?.fails || "[]"); } catch { }
  fails = fails.filter((t) => nowSec - t < 600);
  fails.push(nowSec);
  const lockedUntil = fails.length >= 5 ? nowSec + 900 : num(row?.locked_until);
  let alerted = num(row?.alerted_ts);
  await db.prepare("INSERT INTO login_fails (ip, fails, locked_until, alerted_ts) VALUES (?, ?, ?, ?) ON CONFLICT(ip) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until, alerted_ts = excluded.alerted_ts")
    .bind(ip, JSON.stringify(fails), lockedUntil, alerted).run();
  if (fails.length >= 5 && nowSec - alerted > 3600) {
    alerted = nowSec;
    await db.prepare("UPDATE login_fails SET alerted_ts = ? WHERE ip = ?").bind(alerted, ip).run();
    const msg = `🔐 登录告警：有人从 ${ip} 连续 ${fails.length} 次输错面板密码（10 分钟内），请留意`;
    if (alertsOf(settings).enabled !== false) await notify(settings, msg, fetchFn, { db, nowSec });
    await addEvent(db, "", "login", msg, nowSec);
  }
  return fails.length;
}
async function clearLoginFails(db, ip) {
  await db.prepare("DELETE FROM login_fails WHERE ip = ?").bind(ip).run();
}

async function sessionOk(req, settings, nowSec) {
  const token = cookieValue(req, "vps_session");
  if (!token.includes(".")) return false;
  const expiry = Math.trunc(num(token.split(".")[0]));
  if (!expiry || expiry <= nowSec) return false;
  const user = settings.dashboard_user || "admin";
  return timingSafeEqual(token, await sessionToken(settings, user, expiry));
}
async function authOk(req, env, settings, nowSec, fetchFn) {
  if (await sessionOk(req, settings, nowSec)) return true;
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Basic ")) return false;
  let user = "", pwd = "";
  try {
    const decoded = new TextDecoder().decode(unb64(auth.slice(6)));
    const i = decoded.indexOf(":");
    user = decoded.slice(0, i); pwd = decoded.slice(i + 1);
  } catch { return false; }
  const ip = clientIp(req);
  if (await loginLocked(env.DB, ip, nowSec)) return false;
  const v = await verifyPassword(pwd, settings.dashboard_password || "");
  const ok = user === (settings.dashboard_user || "admin") && v.ok;
  if (!ok) await noteLoginFail(env.DB, settings, ip, nowSec, fetchFn);
  else if (v.legacy) await setSetting(env.DB, "dashboard_password", await hashPassword(pwd));
  return ok;
}
function needAuth() {
  return new Response("unauthorized", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Vps Panel"' } });
}
async function issueSession(db, settings, nowSec) {
  if (!settings.session_secret) {
    settings.session_secret = randToken(32);
    await setSetting(db, "session_secret", settings.session_secret);
  }
  const expiry = nowSec + SESSION_DAYS * 24 * 3600;
  const token = await sessionToken(settings, settings.dashboard_user || "admin", expiry);
  // Cloudflare serves HTTPS only, so Secure is always set here (old panel
  // had to skip it for http://IP:25800 direct access).
  return `vps_session=${token}; Max-Age=${SESSION_DAYS * 24 * 3600}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
function needsSetup(settings) {
  return !settings.dashboard_password || String(settings.dashboard_password).startsWith("scrypt$") || settings.must_reset_password === "1";
}
function pageWithTitle(tpl, settings, extra = {}) {
  const bg = lightBgColor(settings.bg_color);
  let out = tpl.replaceAll("__VERSION__", VERSION)
    .replaceAll("__APP_NAME__", escHtml(appName(settings)))
    .replaceAll("__SITE_TITLE__", escHtml(siteTitle(settings)))
    .replaceAll("__BG_COLOR__", bg)
    // No inline body background: theme.js decides by Beijing time
    // (07:00-18:00 light with custom bg, 18:00-07:00 dark), so a custom
    // light bg can never mix with dark cards/title again.
    .replaceAll("__BG_STYLE__", "");
  for (const [k, v] of Object.entries(extra)) out = out.replaceAll(k, escHtml(v));
  return out.replace("</head>", themeSnippet(bg) + "</head>");
}

// ---------- server view / state ----------
// SLA 24h: 48 half-hour slots kept as a bitmask in the state payload
// (_sla_mask/_sla_epoch/_sla_first, updated on each report), so the home
// page never scans the reports table. Legacy panels without a mask fall
// back to one bounded (ts >= now-24h, indexed) reports query until the
// next report persists the mask.
function slaFromMask(mask, epoch, first, nowSec, hasLast) {
  if (!hasLast) return { pct: 0, blocks: Array(48).fill(null) };
  const from = nowSec - 24 * 3600;
  const curSlot = Math.floor(nowSec / 1800);
  let start = from;
  if (first && first > start) start = first;
  const blocks = [];
  for (let i = 0; i < 48; i++) {
    const slot = curSlot - 47 + i;
    const slotTs = slot * 1800;
    if (slotTs + 1800 <= start && slot < curSlot) { blocks.push(null); continue; }
    const age = epoch - slot; // bit position relative to mask epoch
    blocks.push(age >= 0 && age < 48 && (mask & (1n << BigInt(age))) !== 0n ? 1 : 0);
  }
  const valid = blocks.filter((b) => b !== null);
  return { pct: valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length * 10000) / 100 : 0, blocks };
}
function slaMaskOf(payloadObj) {
  try { return BigInt(payloadObj?._sla_mask || "0"); } catch { return 0n; }
}
async function legacySlaMasks(db, nowSec) {
  // Only for state rows that predate the mask (imported old backups).
  const from = nowSec - 24 * 3600;
  const { results } = await db.prepare(
    "SELECT server_id, CAST(ts / 1800 AS INTEGER) AS slot, MIN(ts) AS first_ts FROM reports WHERE ts >= ? GROUP BY server_id, slot")
    .bind(from).all();
  const curSlot = Math.floor(nowSec / 1800);
  const out = {};
  for (const r of results || []) {
    const e = out[r.server_id] ||= { mask: 0n, first: null };
    const age = curSlot - num(r.slot);
    if (age >= 0 && age < 48) e.mask |= 1n << BigInt(age);
    if (e.first === null || r.first_ts < e.first) e.first = r.first_ts;
  }
  return out;
}
export function serverDisplayName(srv) {
  const name = String(srv?.name || "").trim();
  const provider = geoView(srv).provider;
  if (!name) return provider || srv?.id || "";
  return provider && !name.toLowerCase().includes(provider.toLowerCase()) ? `${provider} ${name}` : name;
}
export function serverView(srv, st, monthly, sla, nowSec, idx, latestSha = "") {
  const p = st?.payloadObj || {};
  // IPv4/IPv6 identification: new agents report ip4/ip6 separately (empty =
  // none); older agents only report one ip, classified by its shape.
  let ip4 = cleanIp(p.ip4 || srv.last_ip4 || "");
  let ip6 = cleanIp(p.ip6 || srv.last_ip6 || "");
  if (ip4.includes(":")) ip4 = "";
  if (ip6 && !ip6.includes(":")) ip6 = "";
  if (!ip4 && !ip6) {
    const legacy = cleanIp(p.ip || srv.last_ip || "");
    if (legacy.includes(":")) ip6 = legacy; else ip4 = legacy;
  }
  const lastTs = num(st?.last_ts);
  const pkey = periodKey(srv, nowSec);
  const m = monthly?.[`${srv.id}|${pkey}`] || { rx: 0, tx: 0 };
  const used = monthlyUsed(srv, pkey, m.rx, m.tx);
  const quota = quotaBytes(srv);
  const daysLeft = Math.max(0, Math.floor((nextResetTs(srv, nowSec) - nowSec) / 86400));
  return {
    id: srv.id, account_id: accountIdOf(srv), name: String(srv.name || "").trim(), display_name: serverDisplayName(srv), color: SERVER_COLORS[idx % SERVER_COLORS.length],
    flag: srv.flag || "", country: normalizeCountryCode(srv.country) || normalizeCountryCode(srv.ip_geo?.country), tags: srv.tags || [],
    ...geoView(srv),
    online: !!(lastTs && nowSec - lastTs <= 150), last_ts: lastTs,
    cpu_model: p.cpu_model || "", os: p.os || srv.os || "",
    arch: cleanSysinfo(p.arch) || srv.arch || "", virt: cleanSysinfo(p.virt) || srv.virt || "",
    cores: num(p.cores), cpu_pct: num(p.cpu_pct),
    mem_used: num(p.mem_used), mem_total: specTotalBytes(srv, "mem", p.mem_total),
    disk_used: num(p.disk_used), disk_total: specTotalBytes(srv, "disk", p.disk_total, p.disk_device_total),
    rx_speed: num(st?.rx_speed), tx_speed: num(st?.tx_speed),
    load1: num(p.load1), tcp: num(p.tcp), uptime_sec: num(p.uptime_sec),
    pings: Array.isArray(p.pings) ? p.pings.slice(0, 8).map((x) => ({ label: String(x?.label || "").slice(0, 24), ms: x?.ms === null || x?.ms === undefined ? null : num(x.ms), loss: x?.loss === null || x?.loss === undefined ? null : num(x.loss) })) : [], tcp_retrans: p.tcp_retrans === null || p.tcp_retrans === undefined ? null : num(p.tcp_retrans),
    spark: st?.sparkArr || [],
    monthly: {
      used, quota, pct: quota > 0 ? used / quota * 100 : 0, mode: srv.net_mode || "tx",
      reset_day: Math.trunc(num(srv.reset_day, 1)) || 1, days_left: daysLeft, period_tz: periodTz(srv),
    },
    sla_pct: sla.pct, sla_blocks: sla.blocks,
    ip: ip4 || ip6 || p.ip || srv.last_ip || "", ip4, ip6,
    expire_date: srv.expire_date || "",
    // Oracle has no expiry: always 无限期, never an expiry countdown.
    expire_days: isOracleType(srv) ? null : expireDays(srv, nowSec),
    server_type: serverType(srv),
    // Oracle alive days freeze at the last report while offline.
    alive_days: isOracleType(srv) ? aliveDays(srv, lastTs && nowSec - lastTs > 150 ? lastTs : nowSec) : null,
    online_sec: isOracleType(srv) || !showDays(srv) ? null : onlineSeconds(srv, p, nowSec),
    online_days: isOracleType(srv) || !showDays(srv) ? null : onlineDays(srv, p, nowSec),
    throttle: throttleInstruction(srv, nowSec, m.rx, m.tx),
    throttle_applied: p.throttle_state || "",
    agent_sha: p.agent_sha || "", agent_latest_sha: latestSha,
  };
}
// Auto-sync provider/region for existing servers from their known IP.
// Cached in the server blob; only a new/changed IP (or a monthly refresh,
// daily retry after failure) costs an outbound lookup.
async function syncIpGeo(db, servers, nowSec, fetchFn = fetch) {
  const due = servers.filter((srv) => geoNeedsLookup(srv, nowSec));
  if (!due.length) return;
  await Promise.all(due.map(async (srv) => {
    const ip = cleanIp(srv.last_ip);
    let geo = null;
    try { geo = await lookupIpGeo(ip, fetchFn); } catch { geo = null; }
    srv.ip_geo = geo ? { ...geo, checked_at: nowSec }
      : { ip, provider: "", city_zh: "", city_en: "", country: "", ok: false, checked_at: nowSec };
    const storedCc = normalizeCountryCode(srv.country);
    if (storedCc && storedCc !== srv.country) srv.country = storedCc;
    else if (geo?.country && !srv.country) srv.country = normalizeCountryCode(geo.country);
    await saveServer(db, srv);
  }));
}
async function statePayload(db, settings, nowSec, fetchFn = fetch) {
  await maybeResumeFresh(db, settings, nowSec, fetchFn);
  const monitor = monitorState(settings);
  const servers = await getServers(db);
  const quota = computeQuota(settings, servers.length, nowSec);
  const stateRows = (await db.prepare("SELECT * FROM state").all()).results || [];
  const states = {};
  let needLegacySla = false;
  for (const r of stateRows) {
    try { r.payloadObj = JSON.parse(r.payload || "{}"); } catch { r.payloadObj = {}; }
    try { r.sparkArr = JSON.parse(r.spark || "[]"); } catch { r.sparkArr = []; }
    if (r.payloadObj._sla_mask === undefined && num(r.last_ts)) needLegacySla = true;
    states[r.server_id] = r;
  }
  // Force provider/region sync on every state view for existing servers:
  // fall back to the IP in the latest agent payload when the archive has
  // no last_ip yet, so the lookup is never skipped for a known machine.
  for (const srv of servers) {
    if (!cleanIp(srv.last_ip)) {
      const payloadIp = cleanIp(states[srv.id]?.payloadObj?.ip);
      if (payloadIp) srv.last_ip = payloadIp;
    }
  }
  await syncIpGeo(db, servers, nowSec, fetchFn);
  const legacy = needLegacySla ? await legacySlaMasks(db, nowSec) : {};
  const monthlyRows = (await db.prepare("SELECT server_id, period, rx_bytes, tx_bytes FROM monthly WHERE period >= ?")
    .bind(beijingDateStr(nowSec - 70 * 86400)).all()).results || [];
  const monthly = {};
  for (const r of monthlyRows) monthly[`${r.server_id}|${r.period}`] = { rx: num(r.rx_bytes), tx: num(r.tx_bytes) };
  // Unflushed monthly deltas live in the state payload; fold them in so
  // the card total is exact even between 10-minute flushes.
  for (const srv of servers) {
    const po = states[srv.id]?.payloadObj;
    if (!po || !po._pend_period) continue;
    const key = `${srv.id}|${po._pend_period}`;
    const m = monthly[key] ||= { rx: 0, tx: 0 };
    m.rx += num(po._pend_rx); m.tx += num(po._pend_tx);
  }
  const latestSha = await agentSha();
  const views = servers.map((srv, i) => {
    const st = states[srv.id];
    const po = st?.payloadObj || {};
    const sla = po._sla_mask !== undefined
      ? slaFromMask(slaMaskOf(po), num(po._sla_epoch), num(po._sla_first), nowSec, !!st?.last_ts)
      : slaFromMask(legacy[srv.id]?.mask || 0n, Math.floor(nowSec / 1800), legacy[srv.id]?.first || 0, nowSec, !!st?.last_ts);
    return serverView(srv, st, monthly, sla, nowSec, i, latestSha);
  });
  // Shared account quota: pool usage/quota across machines of one account.
  const acctGroups = {};
  for (const v of views) (acctGroups[v.account_id.toLowerCase()] ||= []).push(v);
  for (const g of Object.values(acctGroups)) {
    if (g.length < 2) continue;
    const totalUsed = g.reduce((a, v) => a + num(v.monthly.used), 0);
    const poolQuota = Math.max(...g.map((v) => num(v.monthly.quota)));
    for (const v of g) {
      v.monthly.account_count = g.length;
      v.monthly.account_used = totalUsed;
      v.monthly.account_quota = poolQuota;
      v.monthly.account_pct = poolQuota > 0 ? totalUsed / poolQuota * 100 : 0;
    }
  }
  if (monitor.paused) for (const v of views) { v.online = false; v.paused = true; }
  const events = ((await db.prepare("SELECT ts, server_id, kind, text FROM events ORDER BY ts DESC, id DESC LIMIT 30").all()).results || []);
  const pairing = monitor.paused ? [] : ((await db.prepare("SELECT agent_id, hostname, ip, first_ts, last_ts FROM pairing ORDER BY first_ts LIMIT 50").all()).results || []);
  return { version: VERSION, servers: views, events, pairing, quota, monitor, domain_reminder_enabled: domainRemindersOf(settings).enabled, restock_unseen: restockOf(settings).plans.filter((p) => p.unseen).length, group_labels: groupLabelsOf(settings), home_groups: homeGroupsOf(settings) };
}

// ---------- history / compare ----------
// Detail/compare: ONE indexed history scan per recompute (bucket sums in
// SQL, series+stats derived from the same rows), cached in-isolate.
// Cache TTL = detail refresh interval, x10 for 7d and x60 for 30d, so a
// long-range compare left open cannot rescan tens of thousands of rows
// every minute.
const histCache = new Map();
function cachedHist(key, ttlSec, nowSec, build) {
  const hit = histCache.get(key);
  if (hit && nowSec - hit.at < ttlSec) return Promise.resolve(hit.data);
  return build().then((data) => {
    if (histCache.size > 64) histCache.clear();
    histCache.set(key, { at: nowSec, data });
    return data;
  });
}
const LOSS_EXPR = `(CASE WHEN loss1 IS NULL AND loss2 IS NULL AND loss3 IS NULL THEN NULL
  ELSE (COALESCE(loss1,0)+COALESCE(loss2,0)+COALESCE(loss3,0)) /
       ((loss1 IS NOT NULL)+(loss2 IS NOT NULL)+(loss3 IS NOT NULL)) END)`;
const EVENING = `CAST((ts + 28800) / 3600 AS INTEGER) % 24 >= 20 AND CAST((ts + 28800) / 3600 AS INTEGER) % 24 < 23`;
const DAYTIME = `CAST((ts + 28800) / 3600 AS INTEGER) % 24 >= 8 AND CAST((ts + 28800) / 3600 AS INTEGER) % 24 < 18`;
function aggSel(expr, alias) {
  return `SUM(${expr}) AS ${alias}_sum, COUNT(${expr}) AS ${alias}_cnt, MAX(${expr}) AS ${alias}_max,
    SUM(CASE WHEN ${EVENING} THEN ${expr} END) AS ${alias}_esum,
    COUNT(CASE WHEN ${EVENING} THEN ${expr} END) AS ${alias}_ecnt,
    SUM(CASE WHEN ${DAYTIME} THEN ${expr} END) AS ${alias}_dsum,
    COUNT(CASE WHEN ${DAYTIME} THEN ${expr} END) AS ${alias}_dcnt`;
}
function avgOf(sum, cnt) { return cnt ? round2(sum / cnt) : null; }
// Latest reported mem/disk used+total, read fresh (not from the history
// cache) so the resource card's "current" numbers match the home card.
async function currentRes(db, ids) {
  const out = {};
  if (!ids.length) return out;
  const rows = ((await db.prepare("SELECT server_id, payload FROM state").all()).results || []);
  for (const r of rows) {
    if (!ids.includes(r.server_id)) continue;
    let po = {}; try { po = JSON.parse(r.payload || "{}"); } catch { }
    out[r.server_id] = {
      mem: { used: num(po.mem_used), total: num(po.mem_total) },
      disk: { used: num(po.disk_used), total: num(po.disk_total), device_total: num(po.disk_device_total) },
    };
  }
  return out;
}
function withCurrent(resources, cur, srv) {
  if (!cur) return resources;
  return { ...resources,
    mem: { ...resources.mem, used: cur.mem.used, total: specTotalBytes(srv, "mem", cur.mem.total) },
    disk: { ...resources.disk, used: cur.disk.used, total: specTotalBytes(srv, "disk", cur.disk.total, cur.disk.device_total) } };
}
function seriesFrom(buckets, alias) {
  return buckets.filter((b) => b[`${alias}_cnt`] > 0)
    .map((b) => [b.b, avgOf(b[`${alias}_sum`], b[`${alias}_cnt`]), round2(b[`${alias}_max`])]);
}
function statsFrom(buckets, alias) {
  let sum = 0, cnt = 0, esum = 0, ecnt = 0, dsum = 0, dcnt = 0, peak = null;
  for (const b of buckets) {
    sum += num(b[`${alias}_sum`]); cnt += num(b[`${alias}_cnt`]);
    esum += num(b[`${alias}_esum`]); ecnt += num(b[`${alias}_ecnt`]);
    dsum += num(b[`${alias}_dsum`]); dcnt += num(b[`${alias}_dcnt`]);
    if (b[`${alias}_max`] !== null && b[`${alias}_max`] !== undefined &&
        (peak === null || b[`${alias}_max`] > peak)) peak = b[`${alias}_max`];
  }
  return { evening: avgOf(esum, ecnt), daytime: avgOf(dsum, dcnt), day: avgOf(sum, cnt), peak: round2(peak) };
}
async function historyApi(db, servers, serverId, rangeKey, nowSec, quota) {
  if (!HIST_RANGES[rangeKey]) rangeKey = "24h";
  const [span, bucket] = HIST_RANGES[rangeKey];
  const idx = servers.findIndex((s) => s.id === serverId);
  if (idx < 0) return null;
  const srv = servers[idx];
  const ttl = (quota?.detail_refresh_sec || 60) * (rangeKey === "30d" ? 60 : rangeKey === "7d" ? 10 : 1);
  const data = await cachedHist(`h|${serverId}|${rangeKey}`, ttl, nowSec, async () => {
    const fromTs = nowSec - span;
    const sel = [...HIST_COLS.map((c) => aggSel(c, c)), aggSel(LOSS_EXPR, "loss")].join(", ");
    const buckets = ((await db.prepare(
      `SELECT CAST(ts / ? AS INTEGER) * ? AS b, COUNT(*) AS cnt, MIN(ts) AS first_ts, ${sel}
       FROM history WHERE server_id = ? AND ts >= ? GROUP BY b ORDER BY b`)
      .bind(bucket, bucket, serverId, fromTs).all()).results || []);
    const cnt = buckets.reduce((a, b) => a + num(b.cnt), 0);
    const firstTs = buckets.length ? Math.min(...buckets.map((b) => num(b.first_ts))) : 0;
    let onlinePct = null;
    if (cnt && firstTs) {
      const spanMin = Math.max(1, (nowSec - Math.max(fromTs, firstTs)) / 60);
      onlinePct = Math.min(100, cnt * (quota?.history_interval_min || 1) / spanMin * 100);
    }
    const loss = statsFrom(buckets, "loss");
    return {
      id: serverId, name: serverDisplayName(srv), color: SERVER_COLORS[idx % SERVER_COLORS.length],
      os: srv.os || "", arch: srv.arch || "", virt: srv.virt || "",
      range: rangeKey, bucket, from: fromTs, to: nowSec, quota,
      series: {
        cpu: seriesFrom(buckets, "cpu_pct"), mem: seriesFrom(buckets, "mem_pct"),
        rx: seriesFrom(buckets, "rx_speed"), tx: seriesFrom(buckets, "tx_speed"),
        ping1: seriesFrom(buckets, "ping1"), ping2: seriesFrom(buckets, "ping2"), ping3: seriesFrom(buckets, "ping3"),
        loss: seriesFrom(buckets, "loss"),
      },
      resources: {
        cpu: statsFrom(buckets, "cpu_pct"), mem: statsFrom(buckets, "mem_pct"),
        disk: statsFrom(buckets, "disk_pct"),
      },
      stats: {
        online_pct: round2(onlinePct),
        cpu_avg: statsFrom(buckets, "cpu_pct").day, cpu_peak: statsFrom(buckets, "cpu_pct").peak,
        tx_peak: statsFrom(buckets, "tx_speed").peak,
        ping1_avg: statsFrom(buckets, "ping1").day, ping3_avg: statsFrom(buckets, "ping3").day,
        loss_avg: loss.day, samples: cnt,
      },
    };
  });
  const cur = await currentRes(db, [serverId]);
  return { ...data, resources: withCurrent(data.resources, cur[serverId], srv) };
}
const COMPARE_METRICS = { ping1: "ping1", ping2: "ping2", ping3: "ping3", cpu: "cpu_pct", tx_speed: "tx_speed", rx_speed: "rx_speed" };
async function compareApi(db, servers, metric, rangeKey, nowSec, quota) {
  if (metric !== "loss" && !COMPARE_METRICS[metric]) metric = "ping1";
  if (!HIST_RANGES[rangeKey]) rangeKey = "24h";
  const [span, bucket] = HIST_RANGES[rangeKey];
  const ttl = (quota?.detail_refresh_sec || 60) * (rangeKey === "30d" ? 60 : rangeKey === "7d" ? 10 : 1);
  const idsKey = servers.map((s) => s.id).join(",");
  const data = await cachedHist(`c|${metric}|${rangeKey}|${idsKey}`, ttl, nowSec, async () => {
    const fromTs = nowSec - span;
    const expr = metric === "loss" ? LOSS_EXPR : COMPARE_METRICS[metric];
    const rows = servers.length ? ((await db.prepare(
      `SELECT server_id, CAST(ts / ? AS INTEGER) * ? AS b, ${aggSel(expr, "m")},
              ${aggSel("cpu_pct", "rcpu")}, ${aggSel("mem_pct", "rmem")}, ${aggSel("disk_pct", "rdisk")}
       FROM history WHERE ts >= ? GROUP BY server_id, b ORDER BY server_id, b`)
      .bind(bucket, bucket, fromTs).all()).results || []) : [];
    const byServer = {};
    for (const r of rows) (byServer[r.server_id] ||= []).push(r);
    const out = servers.map((srv, i) => {
      const buckets = byServer[srv.id] || [];
      const stats = statsFrom(buckets, "m");
      const geo = geoView(srv);
      return {
        id: srv.id, name: serverDisplayName(srv), color: SERVER_COLORS[i % SERVER_COLORS.length],
        region_zh: geo.region_zh, region_en: geo.region_en,
        series: seriesFrom(buckets, "m"),
        evening_avg: stats.evening, daytime_avg: stats.daytime, day_avg: stats.day, peak: stats.peak,
        resources: {
          cpu: statsFrom(buckets, "rcpu"), mem: statsFrom(buckets, "rmem"),
          disk: statsFrom(buckets, "rdisk"),
        },
      };
    });
    const ranking = [...out].sort((a, b) =>
      (a.evening_avg === null) - (b.evening_avg === null) || (a.evening_avg ?? 0) - (b.evening_avg ?? 0)).map((s) => s.id);
    const daytimeRanking = [...out].sort((a, b) =>
      (a.daytime_avg === null) - (b.daytime_avg === null) || (a.daytime_avg ?? 0) - (b.daytime_avg ?? 0)).map((s) => s.id);
    return { metric, range: rangeKey, bucket, from: fromTs, to: nowSec, servers: out, ranking, daytime_ranking: daytimeRanking, quota };
  });
  const cur = await currentRes(db, servers.map((s) => s.id));
  return { ...data, servers: data.servers.map((s) => ({ ...s, resources: withCurrent(s.resources, cur[s.id], servers.find((x) => x.id === s.id)) })) };
}

// ---------- agent report ingestion ----------
export async function handleReport(db, settings, srv, payload, nowSec, fetchFn = fetch, actualCount = 1) {
  if (monitorState(settings).paused) {
    // Do not ingest/write/alert while paused. Reply with the long-sleep
    // directive so the agent probes every 5 minutes; still offer agent
    // self-update (old agents upgrade first, then sleep), and report the
    // current throttle instruction so an old agent does not clear an
    // active limit/cutoff just because monitoring is paused.
    const pkey = periodKey(srv, nowSec);
    const m = await db.prepare("SELECT rx_bytes, tx_bytes FROM monthly WHERE server_id = ? AND period = ?")
      .bind(srv.id, pkey).first();
    let pendRx = 0, pendTx = 0;
    const st = await db.prepare("SELECT payload FROM state WHERE server_id = ?").bind(srv.id).first();
    try {
      const po = JSON.parse(st?.payload || "{}");
      if (po._pend_period === pkey) { pendRx = num(po._pend_rx); pendTx = num(po._pend_tx); }
    } catch { }
    const latestSha = await agentSha();
    const update = String(payload?.agent_sha || "") === latestSha
      ? {} : { agent_sha: latestSha, agent_url: "/dl/agent.sh" };
    return {
      ok: true, paused: true, sleep_sec: MONITOR_PAUSED_SLEEP_SEC,
      throttle: throttleInstruction(srv, nowSec, num(m?.rx_bytes) + pendRx, num(m?.tx_bytes) + pendTx),
      update,
    };
  }
  const quota = computeQuota(settings, actualCount, nowSec);
  const rx = Math.trunc(num(payload.rx_total)), tx = Math.trunc(num(payload.tx_total));
  const prev = await db.prepare("SELECT * FROM state WHERE server_id = ?").bind(srv.id).first();
  const hadLast = !!(prev && num(prev.last_ts));
  let prevPayload = {};
  try { prevPayload = JSON.parse(prev?.payload || "{}"); } catch { }
  // Internal bookkeeping rides in the state payload (no extra rows):
  // _pend_* unflushed monthly delta, _m_* monthly base cache,
  // _sla_* 48-slot SLA bitmask. Agent-sent "_" keys are never trusted.
  const internal = {};
  for (const k of Object.keys(prevPayload)) if (k.startsWith("_")) internal[k] = prevPayload[k];
  const cleanPayload = {};
  for (const [k, v] of Object.entries(payload || {})) if (!k.startsWith("_")) cleanPayload[k] = v;

  const pkey = periodKey(srv, nowSec);
  let pendRx = num(internal._pend_rx), pendTx = num(internal._pend_tx);
  let pendPeriod = String(internal._pend_period || "");
  let baseRx = num(internal._m_rx), baseTx = num(internal._m_tx);
  let basePeriod = String(internal._m_period || "");
  const stmts = [];
  const flushMonthly = async (period, frx, ftx) => {
    if (!period || (!frx && !ftx)) return;
    stmts.push(db.prepare(
      "INSERT INTO monthly (server_id, period, rx_bytes, tx_bytes) VALUES (?, ?, ?, ?) ON CONFLICT(server_id, period) DO UPDATE SET rx_bytes = rx_bytes + excluded.rx_bytes, tx_bytes = tx_bytes + excluded.tx_bytes")
      .bind(srv.id, period, frx, ftx));
  };
  // Period rollover: flush the old period's pending delta first.
  if (pendPeriod && pendPeriod !== pkey) {
    await flushMonthly(pendPeriod, pendRx, pendTx);
    pendRx = 0; pendTx = 0; pendPeriod = pkey;
  }
  if (!pendPeriod) pendPeriod = pkey;
  // Monthly base cache: one indexed read per period / after a flush,
  // not one per report.
  if (basePeriod !== pkey) {
    const m = await db.prepare("SELECT rx_bytes, tx_bytes FROM monthly WHERE server_id = ? AND period = ?")
      .bind(srv.id, pkey).first();
    baseRx = num(m?.rx_bytes); baseTx = num(m?.tx_bytes); basePeriod = pkey;
  }

  let rxSpeed = 0, txSpeed = 0;
  if (hadLast) {
    const dt = Math.max(1, nowSec - num(prev.last_ts));
    let drx = rx - num(prev.last_rx), dtx = tx - num(prev.last_tx);
    if (drx < 0) drx = rx; // counter wrap / reboot: restart from current value
    if (dtx < 0) dtx = tx;
    rxSpeed = drx / dt; txSpeed = dtx / dt;
    pendRx += drx; pendTx += dtx;
  }
  // Flush monthly at most every 10 minutes (pending stays exact in the
  // state payload and is folded into card/cron totals meanwhile).
  if (nowSec - num(internal._flush_ts) >= 600 && (pendRx || pendTx)) {
    await flushMonthly(pendPeriod, pendRx, pendTx);
    baseRx += pendRx; baseTx += pendTx;
    pendRx = 0; pendTx = 0;
    internal._flush_ts = nowSec;
  }

  let spark = [];
  try { spark = JSON.parse(prev?.spark || "[]"); } catch { }
  spark.push(Math.round((rxSpeed + txSpeed) * 10) / 10);
  spark = spark.slice(-60);

  // Server-blob fields learned from the agent (same as old handle_report).
  let srvChanged = false;
  const cc = normalizeCountryCode(payload.country);
  const storedCc2 = normalizeCountryCode(srv.country);
  if (storedCc2 && storedCc2 !== srv.country) { srv.country = storedCc2; srvChanged = true; }
  else if (cc && !srv.country) { srv.country = cc; srvChanged = true; }
  const osName = String(payload.os || "").trim();
  if (osName && osName !== (srv.os || "")) { srv.os = osName; srvChanged = true; }
  for (const key of ["arch", "virt"]) {
    const val = cleanSysinfo(payload[key]);
    if (val && val !== (srv[key] || "")) { srv[key] = val; srvChanged = true; }
  }
  const created = cleanCreated(payload.created, nowSec);
  if (created && created !== (srv.created || "")) { srv.created = created; srvChanged = true; }
  // vnstat calendar-month baseline (only for reset_day=1, same as old panel)
  if (payload.vnstat_rx !== null && payload.vnstat_rx !== undefined &&
      payload.vnstat_tx !== null && payload.vnstat_tx !== undefined &&
      (Math.trunc(num(srv.reset_day, 1)) || 1) === 1) {
    const pkeyV = periodKey({ ...srv, reset_day: 1 }, nowSec);
    const curRx = pkeyV === pkey ? baseRx + pendRx : 0;
    const curTx = pkeyV === pkey ? baseTx + pendTx : 0;
    const offRx = Math.max(0, Math.trunc(num(payload.vnstat_rx)) - curRx);
    const offTx = Math.max(0, Math.trunc(num(payload.vnstat_tx)) - curTx);
    if (String(srv.vnstat_period || "") !== pkeyV ||
        Math.abs(num(srv.vnstat_rx) - offRx) > 1048576 || Math.abs(num(srv.vnstat_tx) - offTx) > 1048576) {
      // If the user manually calibrated to the official number this period,
      // absorb the vnStat baseline change into the calibration delta so the
      // total stays aligned instead of double-counting the missed traffic.
      if (String(srv.used_offset_period || "") === pkey) {
        const before = monthlyUsed(srv, pkey, curRx, curTx);
        const after = monthlyUsed({ ...srv, vnstat_rx: offRx, vnstat_tx: offTx, vnstat_period: pkeyV }, pkey, curRx, curTx);
        srv.used_offset = num(srv.used_offset) - (after - before);
      }
      srv.vnstat_rx = offRx; srv.vnstat_tx = offTx; srv.vnstat_period = pkeyV; srvChanged = true;
    }
  }
  for (const [field, key] of [["ip4", "last_ip4"], ["ip6", "last_ip6"]]) {
    if (payload[field] === undefined) continue; // old agent: keep unknown
    let v = cleanIp(payload[field]);
    if (field === "ip4" && v.includes(":")) v = "";
    if (field === "ip6" && v && !v.includes(":")) v = "";
    if (v !== (srv[key] || "")) { srv[key] = v; srvChanged = true; }
  }
  const ip = String(payload.ip || "").trim();
  let ipMsg = "";
  if (ip && ip !== (srv.last_ip || "")) {
    const oldIp = srv.last_ip || "";
    srv.last_ip = ip; srvChanged = true;
    if (oldIp) ipMsg = `🌐 IP 变更：${serverDisplayName(srv)} 的出口 IP 从 ${oldIp} 变成了 ${ip}`;
  }
  if (srvChanged) await saveServer(db, srv);
  await syncIpGeo(db, [srv], nowSec, fetchFn);
  if (ipMsg) {
    if (alertsOf(settings).enabled !== false) await notify(settings, ipMsg, fetchFn, { db, nowSec });
    await addEvent(db, srv.id, "ip", ipMsg, nowSec);
  }

  // SLA mask: initialize once from legacy reports (bounded, indexed),
  // then roll the 48 half-hour slots forward in the payload.
  let mask = slaMaskOf(internal);
  let epoch = num(internal._sla_epoch);
  let slaFirst = num(internal._sla_first);
  const curSlot = Math.floor(nowSec / 1800);
  if (internal._sla_mask === undefined) {
    const legacy = await legacySlaMasks(db, nowSec);
    mask = legacy[srv.id]?.mask || 0n;
    slaFirst = legacy[srv.id]?.first || nowSec;
    epoch = curSlot;
  } else if (epoch < curSlot) {
    const shift = curSlot - epoch;
    mask = shift >= 48 ? 0n : (mask << BigInt(shift)) & ((1n << 48n) - 1n);
    epoch = curSlot;
  }
  mask |= 1n;
  if (!slaFirst) slaFirst = nowSec;

  // History sample at the quota density (every N minutes per server),
  // only with a real computed speed.
  let histMin = num(prev?.hist_min);
  const minute = Math.floor(nowSec / 60);
  if (hadLast && minute - histMin >= quota.history_interval_min) {
    histMin = minute;
    const memTotal = numOrNull(payload.mem_total), memUsed = numOrNull(payload.mem_used);
    const diskTotal = numOrNull(payload.disk_total), diskUsed = numOrNull(payload.disk_used);
    const pings = [null, null, null], losses = [null, null, null];
    (payload.pings || []).forEach((p, i) => {
      if (!p || typeof p !== "object") return;
      const idx = CARRIER_IDX[String(p.label || "")] ?? (i < 3 ? i : null);
      if (idx === null || idx > 2) return;
      pings[idx] = numOrNull(p.ms);
      losses[idx] = numOrNull(p.loss);
    });
    stmts.push(db.prepare("INSERT OR IGNORE INTO history (server_id, ts, cpu_pct, mem_pct, disk_pct, rx_speed, tx_speed, ping1, ping2, ping3, loss1, loss2, loss3) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(srv.id, nowSec, numOrNull(payload.cpu_pct),
        memTotal && memUsed !== null ? memUsed / memTotal * 100 : null,
        diskTotal && diskUsed !== null ? diskUsed / diskTotal * 100 : null,
        rxSpeed, txSpeed, pings[0], pings[1], pings[2], losses[0], losses[1], losses[2]));
  }
  // Cumulative online time (panel-recorded): add the gap since the last
  // report when it looks like continuous reporting; a long offline gap
  // only counts this report's minute, so offline time never accumulates
  // and coming back online continues from the previous total.
  let onlineSec = num(internal._online_sec);
  if (String(internal._online_period || "") !== pkey) onlineSec = 0;
  if (hadLast) {
    const gap = nowSec - num(prev.last_ts);
    onlineSec += gap > 0 && gap <= 180 ? gap : 60;
  }
  const storedPayload = {
    ...cleanPayload,
    _pend_rx: pendRx, _pend_tx: pendTx, _pend_period: pendPeriod,
    _m_rx: baseRx, _m_tx: baseTx, _m_period: basePeriod,
    _flush_ts: num(internal._flush_ts),
    _sla_mask: mask.toString(), _sla_epoch: epoch, _sla_first: slaFirst,
    _online_sec: onlineSec, _online_period: pkey,
  };
  stmts.push(db.prepare("INSERT INTO state (server_id, last_ts, last_rx, last_tx, rx_speed, tx_speed, spark, payload, hist_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(server_id) DO UPDATE SET last_ts = excluded.last_ts, last_rx = excluded.last_rx, last_tx = excluded.last_tx, rx_speed = excluded.rx_speed, tx_speed = excluded.tx_speed, spark = excluded.spark, payload = excluded.payload, hist_min = excluded.hist_min")
    .bind(srv.id, nowSec, rx, tx, rxSpeed, txSpeed, JSON.stringify(spark), JSON.stringify(storedPayload), histMin));
  if (db.batch) await db.batch(stmts);
  else for (const st of stmts) await st.run();
  await maybeResumeFresh(db, settings, nowSec, fetchFn);

  // Restock probe: agents may return fetched stock-page snippets for
  // plans the Worker itself was walled from, and take new queued tasks.
  // This is the ONLY panel->agent work item: fetch these exact public
  // pages the admin configured in 补货提醒. No commands, no arbitrary
  // URLs (results must match a queued task nonce + its own URLs).
  let restockProbe = [];
  try {
    const cfg = restockOf(settings);
    const beforeProbe = JSON.stringify(cfg);
    if (Array.isArray(payload.restock_probe_results) && payload.restock_probe_results.length) {
      let probeCount = 3;
      try {
        const pc = await db.prepare("SELECT COUNT(*) AS c FROM state WHERE last_ts > ?").bind(nowSec - 180).first();
        probeCount = Math.max(1, num(pc?.c) || 1);
      } catch { }
      await applyProbeResults(cfg, payload.restock_probe_results, nowSec, { serverId: srv.id, probeCount,
        persistFn: async (c) => {
          settings.restock = JSON.stringify(c);
          await setSetting(db, "restock", settings.restock);
        },
        notifyFn: async (text) => {
          const r = await notify(settings, text, fetchFn, { db, nowSec, noTitlePrefix: true });
          if (r.ok.length) await addEvent(db, "", "restock", text.split("\n")[0], nowSec);
          return r;
        },
      });
    }
    restockProbe = takeProbeTasks(cfg, srv.id, nowSec); // plan tasks only exist when enabled; fetch tasks always
    if (JSON.stringify(cfg) !== beforeProbe) {
      settings.restock = JSON.stringify(cfg);
      await setSetting(db, "restock", settings.restock);
    }
  } catch { restockProbe = []; }

  const latestSha = await agentSha();
  const update = String(payload.agent_sha || "") === latestSha
    ? {} : { agent_sha: latestSha, agent_url: "/dl/agent.sh" };
  return { ok: true, throttle: throttleInstruction(srv, nowSec, baseRx + pendRx, baseTx + pendTx), update,
    ...(restockProbe.length ? { restock_probe: restockProbe } : {}) };
}

// ---------- pairing ----------
// Pending requests expire after 30 minutes unapproved (a still-running
// agent simply re-applies on its next cycle, so approval stays possible;
// one-shot strangers do not pile up in the list forever).
export const PAIR_EXPIRY_SEC = 30 * 60;
async function prunePairing(db, nowSec) {
  await db.prepare("DELETE FROM pairing WHERE first_ts < ?").bind(nowSec - PAIR_EXPIRY_SEC).run();
}
async function handlePair(req, db, settings, nowSec, fetchFn = fetch) {
  const { data, error } = await readJson(req);
  if (error) return json({ status: "error" }, error);
  if (monitorState(settings).paused) {
    // No pairing rows, alerts or token issue while paused; the agent
    // probes every 5 minutes and pairing resumes automatically after unpause.
    return json({ status: "paused", paused: true, sleep_sec: MONITOR_PAUSED_SLEEP_SEC });
  }
  const ip = clientIp(req);
  const hitRow = await db.prepare("SELECT hits FROM pair_hits WHERE ip = ?").bind(ip).first();
  let hits = [];
  try { hits = JSON.parse(hitRow?.hits || "[]"); } catch { }
  hits = hits.filter((t) => nowSec - t < 60);
  hits.push(nowSec);
  await db.prepare("INSERT INTO pair_hits (ip, hits) VALUES (?, ?) ON CONFLICT(ip) DO UPDATE SET hits = excluded.hits")
    .bind(ip, JSON.stringify(hits)).run();
  if (hits.length > 10) return json({ status: "error" }, 429);
  const agentId = String(data.agent_id || "").trim();
  const hostname = String(data.hostname || "").trim().slice(0, 64).replace(/[^A-Za-z0-9._\- ]/g, "") || "?";
  if (!/^[A-Za-z0-9\-_]{8,64}$/.test(agentId)) return json({ status: "error" }, 400);
  const binding = await db.prepare("SELECT server_id FROM bindings WHERE agent_id = ?").bind(agentId).first();
  if (binding) {
    const servers = await getServers(db);
    const srv = servers.find((s) => s.id === binding.server_id);
    if (srv) return json({ status: "bound", server_id: srv.id, token: srv.token || "" });
    await db.prepare("DELETE FROM bindings WHERE agent_id = ?").bind(agentId).run();
  }
  await prunePairing(db, nowSec);
  const cnt = await db.prepare("SELECT COUNT(*) AS c FROM pairing").first();
  const old = await db.prepare("SELECT first_ts FROM pairing WHERE agent_id = ?").bind(agentId).first();
  if (!old && num(cnt?.c) >= 50) {
    await db.prepare("DELETE FROM pairing WHERE agent_id IN (SELECT agent_id FROM pairing ORDER BY last_ts LIMIT 1)").run();
  }
  await db.prepare("INSERT INTO pairing (agent_id, hostname, ip, first_ts, last_ts) VALUES (?, ?, ?, ?, ?) ON CONFLICT(agent_id) DO UPDATE SET hostname = excluded.hostname, ip = excluded.ip, last_ts = excluded.last_ts")
    .bind(agentId, hostname, ip, nowSec, nowSec).run();
  if (!old) {
    // New pairing request: push an alert so a stranger applying unseen is
    // noticed. Repeat polls from the same agent_id do not re-alert.
    const msg = `🔗 新的 Agent 待绑定申请：主机名 ${hostname}，IP ${ip}。如是你刚装的机器，去设置页核对后批准；不是就拒绝。申请 30 分钟后自动过期。`;
    if (alertsOf(settings).enabled !== false) await notify(settings, msg, fetchFn, { db, nowSec });
    await addEvent(db, "", "pairing", msg, nowSec);
  }
  return json({ status: "pending" });
}

// ---------- settings CRUD ----------
function normalizeServerInput(body, existing = {}, nowSec = Math.floor(Date.now() / 1000)) {
  const srv = { ...existing };
  if (body.name !== undefined) srv.name = String(body.name ?? "").trim();
  if (body.country !== undefined) srv.country = normalizeCountryCode(body.country);
  if (body.provider_manual !== undefined) srv.provider_manual = cleanGeoText(body.provider_manual, 32);
  if (body.region_zh_manual !== undefined) srv.region_zh_manual = cleanGeoText(body.region_zh_manual, 32);
  if (body.region_en_manual !== undefined) srv.region_en_manual = cleanGeoText(body.region_en_manual, 48);
  // Hand-typed known Chinese city pairs with its English on save too:
  // a stale English left in the field (auto Slough) must not block
  // 伦敦 -> London, in storage or on the card. An English that already
  // matches the Chinese city is kept as typed.
  if (body.region_zh_manual !== undefined || body.region_en_manual !== undefined) {
    // Chinese city typed into the English field （伦敦 in region_en):
    // move it to the Chinese field and pair English, so storage is
    // correct too, not only the display.
    if (/[\u3400-\u9fff]/.test(srv.region_en_manual || "") && cityEn(srv.region_en_manual)) {
      if (!srv.region_zh_manual) srv.region_zh_manual = srv.region_en_manual;
      srv.region_en_manual = cityEn(srv.region_zh_manual);
    }
    if (srv.region_zh_manual && !/[\u3400-\u9fff]/.test(srv.region_zh_manual) && cityZh(srv.region_zh_manual, "")) {
      const enTyped = srv.region_zh_manual;
      srv.region_zh_manual = cityZh(enTyped, "");
      if (!srv.region_en_manual || /[\u3400-\u9fff]/.test(srv.region_en_manual)) srv.region_en_manual = enTyped;
    }
    const paired = cityEn(srv.region_zh_manual);
    if (paired && cityZh(srv.region_en_manual, "") !== cleanGeoText(srv.region_zh_manual, 32).replace(/(市|地区|区)$/, "")) {
      srv.region_en_manual = paired;
    }
  }
  if (body.flag !== undefined) srv.flag = String(body.flag || "").replace(/[<>&"'`]/g, "").slice(0, 16);
  if (body.tags !== undefined) srv.tags = Array.isArray(body.tags) ? body.tags.map(String).slice(0, 10) : [];
  if (body.quota_gb !== undefined) srv.quota_gb = Math.max(0, num(body.quota_gb));
  if (body.spec_mem_gb !== undefined) srv.spec_mem_gb = Math.min(100000, Math.max(0, num(body.spec_mem_gb)));
  if (body.spec_disk_gb !== undefined) srv.spec_disk_gb = Math.min(1000000, Math.max(0, num(body.spec_disk_gb)));
  if (body.quota_unit === "gib") srv.quota_unit = "gib";
  migrateLegacyQuota(srv);
  if (body.net_mode !== undefined) srv.net_mode = ["tx", "rx", "both", "max"].includes(body.net_mode) ? body.net_mode : "tx";
  if (body.reset_day !== undefined) srv.reset_day = Math.max(1, Math.min(28, Math.trunc(num(body.reset_day, 1)) || 1));
  if (body.period_tz !== undefined) srv.period_tz = body.period_tz === "utc" ? "utc" : "local";
  if (body.expire_date !== undefined) {
    const exp = String(body.expire_date || "").trim();
    const dm = exp.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    srv.expire_date = dm && +dm[2] >= 1 && +dm[2] <= 12 && +dm[3] >= 1 && +dm[3] <= 31 ? exp : "";
  }
  if (body.show_alive !== undefined) { srv.show_alive = !!body.show_alive; srv.show_alive_set = true; }
  if (body.server_type !== undefined) {
    srv.server_type = ["oracle", "vps"].includes(body.server_type) ? body.server_type : "auto";
  }
  if (body.days_manual !== undefined && body.days_manual !== null && body.days_manual !== "") {
    const days = Math.max(0, Math.min(36500, Math.trunc(num(body.days_manual))));
    if (isOracleType(srv)) {
      // Alive days = calendar days since creation (creation day = day 1),
      // so a manual value converts back to a manual creation date and
      // keeps counting from there.
      const [ty, tm, td] = beijingDateStr(nowSec).split("-").map(Number);
      const dt = new Date(Date.UTC(ty, tm - 1, td) - Math.max(0, days - 1) * 86400000);
      srv.created_manual = fmtDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      srv.show_alive = true; srv.show_alive_set = true;
    } else {
      // Consumed by the PUT handler, which writes it into the state
      // payload accumulator; accumulation continues from this value.
      srv._online_manual_sec = days * 86400;
      srv.show_alive = true; srv.show_alive_set = true;
    }
  }
  if (body.created_manual !== undefined) srv.created_manual = cleanCreated(body.created_manual) || "";
  if (body.throttle !== undefined) {
    const th = body.throttle || {};
    srv.throttle = { enabled: !!th.enabled, pct: Math.min(100, Math.max(1, num(th.pct, 80) || 80)), mbps: Math.max(0, num(th.mbps, 5)) };
  }
  if (body.cutoff !== undefined) {
    const co = body.cutoff || {};
    srv.cutoff = { enabled: !!co.enabled, pct: Math.min(100, Math.max(1, num(co.pct, 95) || 95)) };
  }
  if (body.throttle_enabled !== undefined) {
    const th = srv.throttle || {};
    srv.throttle = { enabled: !!body.throttle_enabled, pct: th.pct == null ? 80 : th.pct, mbps: th.mbps == null ? 5 : th.mbps };
  }
  if (body.cutoff_enabled !== undefined) {
    const co = srv.cutoff || {};
    srv.cutoff = { enabled: !!body.cutoff_enabled, pct: co.pct == null ? 95 : co.pct };
  }
  if (body.used_offset_gb !== undefined && body.used_offset_gb !== null && body.used_offset_gb !== "") {
    srv.used_offset = Math.round(num(body.used_offset_gb) * GIB);
    srv.used_offset_period = periodKey(srv, nowSec);
  }
  if (body.used_offset !== undefined) srv.used_offset = Math.trunc(num(body.used_offset));
  if (body.used_offset_period !== undefined) srv.used_offset_period = String(body.used_offset_period || "");
  if (isOracleType(srv)) srv.period_tz = "utc";
  return srv;
}
async function createServer(db, body, nowSec) {
  const accountId = String(body.id || "").trim();
  if (!/^[A-Za-z0-9\-_]+$/.test(accountId)) {
    return { error: "服务器 ID 只能用英文字母、数字、- 和 _（不能有空格或中文），如 oracle、dedirock-la", status: 400 };
  }
  const servers = await getServers(db);
  // Same account ID again = another machine on that account, not an error.
  const siblings = servers.filter((x) => accountIdOf(x).toLowerCase() === accountId.toLowerCase());
  const id = uniqueInternalId(accountId, servers);
  let name = uniqueMachineName(String(body.name ?? "").trim(), servers);
  if (!name && siblings.length) name = uniqueMachineName(`${accountId} ${String(siblings.length + 1).padStart(2, "0")}`, servers);
  let srv = {
    id, account_id: siblings.length ? accountIdOf(siblings[0]) : accountId,
    name, token: String(body.token || "") || randToken(),
    flag: "", country: "", tags: [], quota_gb: 0, quota_unit: "gib", reset_day: 1, net_mode: "tx",
    expire_date: "", last_ip: "",
    period_tz: "local",
    show_alive: true, show_alive_set: true, created_manual: "",
    server_type: ["oracle", "vps"].includes(body.server_type) ? body.server_type : "auto",
    throttle: { enabled: false, pct: 80, mbps: 5 }, cutoff: { enabled: false, pct: 95 },
  };
  srv = normalizeServerInput(body, srv, nowSec);
  srv.id = id; srv.account_id = siblings.length ? accountIdOf(siblings[0]) : accountId; srv.name = name;
  if (!num(srv.quota_gb) && siblings.length) srv.quota_gb = Math.max(...siblings.map((x) => quotaBytes(x))) / GIB;
  if (!srv.token) srv.token = randToken();
  const sortRow = await db.prepare("SELECT COALESCE(MAX(sort), -1) AS m FROM servers").first();
  const sort = num(sortRow?.m, -1) + 1;
  try {
    // Insert-only (servers.id is PRIMARY KEY): a concurrent create of the
    // same ID hits the unique constraint instead of overwriting the archive.
    await db.prepare("INSERT INTO servers (id, sort, data, token) VALUES (?, ?, ?, ?)")
      .bind(srv.id, sort, JSON.stringify(srv), String(srv.token || "")).run();
  } catch (e) {
    if (/unique|constraint|primary/i.test(String(e?.message || e))) {
      return { error: "建档冲突，请再点一次新建服务器", status: 409 };
    }
    throw e;
  }
  return { server: srv, account_count: siblings.length + 1 };
}

// ---------- export / import ----------
// Export v2 includes everything needed for a faithful restore: servers,
// settings, monthly, bindings, state, reports (SLA source), events and
// sent_alerts (alert dedup), plus history on request. History/reports can
// be paged with offset/limit so a >1MB backup never has to move in one
// response; the settings UI loops the pages and assembles one file, and
// splits a big import back into <1MB chunks.
// Browser-local page prefs （首页手动/按种类、最近事件显示、全部对比
// 排除名单） live in localStorage; the settings UI attaches the current
// browser's values to the export file and writes them back on import.
// The server also stores the last imported set so an API export carries
// them too. Only these three known keys, values size-capped.
export const BROWSER_PREF_KEYS = ["home_view_mode", "events_visible", "cmp_excluded_servers"];
export function normalizeBrowserPrefs(raw) {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v || "{}"); } catch { v = {}; } }
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out = {};
  for (const k of BROWSER_PREF_KEYS) {
    if (typeof v[k] === "string" && v[k].length <= 4096) out[k] = v[k];
  }
  return out;
}
export function browserPrefsOf(settings) {
  return normalizeBrowserPrefs(settings?.browser_prefs || "{}");
}
async function exportData(db, settings, opts, nowSec) {
  const { includeHistory = false, offset = 0, limit = 0, aux = true } = opts || {};
  const servers = await getServers(db);
  const monthly = ((await db.prepare("SELECT server_id, period, rx_bytes, tx_bytes FROM monthly").all()).results || []);
  const bindings = ((await db.prepare("SELECT agent_id, server_id FROM bindings").all()).results || []);
  const out = {
    format: "vps-panel-cf", version: 2, exported_at: new Date(nowSec * 1000).toISOString(),
    settings: {
      dashboard_user: settings.dashboard_user || "admin",
      dashboard_password: settings.dashboard_password || "",
      site_title: siteTitle(settings), group_labels: groupLabelsOf(settings), home_groups: homeGroupsOf(settings), bg_color: settings.bg_color || "",
      alerts: alertsOf(settings),
      quota_mode: normalizeQuotaSettings(settings).mode,
      quota_count_mode: normalizeQuotaSettings(settings).count_mode,
      quota_manual_count: normalizeQuotaSettings(settings).manual_count,
      monitor_paused: monitorState(settings).paused ? "1" : "0",
      monitor_paused_at: monitorState(settings).paused_at,
      monitor_resumed_at: monitorState(settings).resumed_at,
      monitor_resume_fresh_at: monitorState(settings).fresh_at,
      serverchan_daily: settings.serverchan_daily || "",
      domain_reminders: domainRemindersOf(settings),
      restock: restockOf(settings),
      cf_usage: settings.cf_usage || "",
      browser_prefs: browserPrefsOf(settings),
    },
    servers, monthly, bindings,
  };
  if (aux) {
    out.state = ((await db.prepare("SELECT * FROM state").all()).results || []);
    out.events = ((await db.prepare("SELECT id, ts, server_id, kind, text FROM events ORDER BY ts, id").all()).results || []);
    out.sent_alerts = ((await db.prepare("SELECT key, ts FROM sent_alerts").all()).results || []);
  }
  const page = async (table, order) => {
    const total = num((await db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).first())?.c);
    const lim = limit > 0 ? limit : total;
    const rows = ((await db.prepare(`SELECT * FROM ${table} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(lim, offset).all()).results || []);
    return { rows, total, next: offset + rows.length < total ? offset + rows.length : null };
  };
  if (includeHistory) {
    const h = await page("history", "server_id, ts");
    out.history = h.rows; out.history_total = h.total; out.history_offset = offset; out.history_next_offset = h.next;
    const r = await page("reports", "server_id, ts");
    out.reports = r.rows; out.reports_total = r.total; out.reports_offset = offset; out.reports_next_offset = r.next;
  }
  return out;
}
// Accepts: (a) vps-panel-cf export v1/v2, (b) {config: <old config.json>,
// history?, monthly?}, (c) raw old config.json object, (d) chunk payloads
// {chunk:true, history:[...]} / {chunk:true, reports:[...]} from the
// settings UI or scripts/import-from-panel.mjs (append, INSERT OR IGNORE).
// Everything is validated and normalized BEFORE any write, then applied in
// one D1 batch (transaction: all-or-nothing).
export async function importData(db, data, nowSec) {
  const bad = (msg) => ({ error: msg, status: 400 });
  if (!data || typeof data !== "object" || Array.isArray(data)) return bad("导入内容不是 JSON 对象");
  const isCf = data.format === "vps-panel-cf";
  const cfg = isCf ? null : (data.config || data || {});
  const serversIn = isCf ? data.servers : cfg.servers;
  const idOk = (v) => /^[A-Za-z0-9\-_]+$/.test(String(v || ""));
  const arrOk = (v) => v === undefined || Array.isArray(v);
  for (const k of ["monthly", "bindings", "history", "reports", "events", "sent_alerts", "state"]) {
    if (!arrOk(data[k])) return bad(`导入字段 ${k} 格式不对（应为数组）`);
  }
  if (serversIn !== undefined && !Array.isArray(serversIn)) return bad("导入字段 servers 格式不对（应为数组）");

  const stmts = [];
  const prep = (sql, ...args) => stmts.push(db.prepare(sql).bind(...args));
  let mustReset = false;
  let loginPreserved = false;
  // If this panel already has a usable login (PBKDF2, or legacy plaintext
  // that verifyPassword can still check), importing must never overwrite it
  // with the backup's credentials — old-panel scrypt hashes can't be
  // verified in Workers, so overwriting forced a /setup reset and could
  // lock the admin out after logout. Only a panel with no usable login
  // adopts the imported credentials (scrypt then still forces /setup).
  const currentSettings = await getSettings(db);
  const currentPwd = String(currentSettings.dashboard_password || "");
  const hasUsableLogin = !!currentPwd && !currentPwd.startsWith("scrypt$")
    && currentSettings.must_reset_password !== "1";

  // --- servers (validate all first; invalid IDs skipped for old-config
  // compatibility, duplicate IDs inside one import rejected outright) ---
  let serverCount = null;
  if (Array.isArray(serversIn) && serversIn.length) {
    const seen = new Set();
    const normalized = [];
    for (const raw of serversIn) {
      if (!raw || typeof raw !== "object" || !idOk(raw.id)) continue;
      const id = String(raw.id);
      if (seen.has(id)) return bad(`导入内容里服务器 ID「${id}」重复，已取消导入（原数据未动）`);
      seen.add(id);
      let srv = {
        id, name: String(raw.name ?? ""), token: String(raw.token || "") || randToken(),
        flag: "", country: "", tags: [], quota_gb: 0, reset_day: 1, net_mode: "tx",
        expire_date: "", last_ip: String(raw.last_ip || "").slice(0, 64),
        last_ip4: cleanIp(raw.last_ip4 || ""), last_ip6: cleanIp(raw.last_ip6 || ""),
        period_tz: "local", show_alive: false, created_manual: "",
        throttle: { enabled: false, pct: 80, mbps: 5 }, cutoff: { enabled: false, pct: 95 },
      };
      srv = normalizeServerInput(raw, srv, nowSec);
      srv.id = id;
      if (idOk(raw.account_id)) srv.account_id = String(raw.account_id);
      if (raw.show_alive === undefined && isOracleServer(srv)) srv.show_alive = true; srv.show_alive_set = true;
      if (raw.created !== undefined) srv.created = cleanCreated(raw.created, nowSec) || "";
      if (raw.created_auto) srv.created_auto = cleanCreated(raw.created_auto, nowSec) || "";
      if (raw.vnstat_rx !== undefined) srv.vnstat_rx = num(raw.vnstat_rx);
      if (raw.vnstat_tx !== undefined) srv.vnstat_tx = num(raw.vnstat_tx);
      if (raw.vnstat_period !== undefined) srv.vnstat_period = String(raw.vnstat_period || "");
      if (raw.throttle_cleared_until !== undefined) srv.throttle_cleared_until = Math.trunc(num(raw.throttle_cleared_until));
      if (raw.ip_geo && typeof raw.ip_geo === "object" && !Array.isArray(raw.ip_geo)) {
        const g = {};
        for (const k of ["provider", "city_zh", "city_en", "country", "ip"]) {
          if (typeof raw.ip_geo[k] === "string") g[k] = raw.ip_geo[k].slice(0, 128);
        }
        if (g.country) g.country = normalizeCountryCode(g.country);
        if (raw.ip_geo.checked_at !== undefined) g.checked_at = Math.trunc(num(raw.ip_geo.checked_at));
        if (raw.ip_geo.ok !== undefined) g.ok = raw.ip_geo.ok === true;
        if (Object.keys(g).length) srv.ip_geo = g;
      }
      if (raw.os !== undefined) srv.os = String(raw.os || "").slice(0, 128);
      if (raw.arch !== undefined) srv.arch = cleanSysinfo(raw.arch);
      if (raw.virt !== undefined) srv.virt = cleanSysinfo(raw.virt);
      normalized.push(srv);
    }
    prep("DELETE FROM servers");
    normalized.forEach((srv, i) => prep("INSERT INTO servers (id, sort, data, token) VALUES (?, ?, ?, ?)", srv.id, i, JSON.stringify(srv), String(srv.token || "")));
    serverCount = normalized.length;
  }

  // --- settings ---
  const settingsIn = isCf ? (data.settings || {}) : cfg;
  if (settingsIn && typeof settingsIn === "object") {
    const setS = (k, v) => prep("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v));
    if (settingsIn.site_title !== undefined && settingsIn.site_title !== "") setS("site_title", settingsIn.site_title);
    if (settingsIn.bg_color) setS("bg_color", settingsIn.bg_color);
    if (settingsIn.group_labels && typeof settingsIn.group_labels === "object" && !Array.isArray(settingsIn.group_labels))
      setS("group_labels", JSON.stringify(groupLabelsOf({ group_labels: JSON.stringify(settingsIn.group_labels) })));
    if (settingsIn.home_groups && typeof settingsIn.home_groups === "object" && !Array.isArray(settingsIn.home_groups))
      setS("home_groups", JSON.stringify(normalizeHomeGroups(settingsIn.home_groups)));
    const qIn = normalizeQuotaSettings(settingsIn);
    if (settingsIn.quota_mode !== undefined) setS("quota_mode", qIn.mode);
    if (settingsIn.quota_count_mode !== undefined) setS("quota_count_mode", qIn.count_mode);
    if (settingsIn.quota_manual_count !== undefined) setS("quota_manual_count", qIn.manual_count);
    if (settingsIn.monitor_paused !== undefined) {
      const paused = settingsIn.monitor_paused === "1" || settingsIn.monitor_paused === 1 || settingsIn.monitor_paused === true;
      setS("monitor_paused", paused ? "1" : "0");
      setS("monitor_paused_at", paused ? Math.max(0, Math.trunc(num(settingsIn.monitor_paused_at))) : 0);
      setS("monitor_resumed_at", paused ? 0 : Math.max(0, Math.trunc(num(settingsIn.monitor_resumed_at))));
      setS("monitor_resume_fresh_at", paused ? 0 : Math.max(0, Math.trunc(num(settingsIn.monitor_resume_fresh_at))));
      if (settingsIn.serverchan_daily !== undefined) setS("serverchan_daily", String(settingsIn.serverchan_daily || ""));
    }
    if (settingsIn.alerts) {
      if (typeof settingsIn.alerts !== "object") return bad("导入字段 alerts 格式不对");
      setS("alerts", JSON.stringify(settingsIn.alerts));
    }
    if (settingsIn.domain_reminders !== undefined) {
      if (!settingsIn.domain_reminders || typeof settingsIn.domain_reminders !== "object" || Array.isArray(settingsIn.domain_reminders))
        return bad("导入字段 domain_reminders 格式不对");
      setS("domain_reminders", JSON.stringify(normalizeDomainReminders(settingsIn.domain_reminders)));
    }
    if (settingsIn.cf_usage !== undefined) setS("cf_usage", String(settingsIn.cf_usage || "").slice(0, 8192));
    if (settingsIn.browser_prefs !== undefined) {
      if (!settingsIn.browser_prefs || typeof settingsIn.browser_prefs !== "object" || Array.isArray(settingsIn.browser_prefs))
        return bad("导入字段 browser_prefs 格式不对");
      setS("browser_prefs", JSON.stringify(normalizeBrowserPrefs(settingsIn.browser_prefs)));
    }
    if (settingsIn.restock !== undefined) {
      if (!settingsIn.restock || typeof settingsIn.restock !== "object" || Array.isArray(settingsIn.restock))
        return bad("导入字段 restock 格式不对");
      setS("restock", JSON.stringify(normalizeRestock(settingsIn.restock)));
    }
    const pwd = settingsIn.dashboard_password || "";
    if (hasUsableLogin) {
      // Keep current username/password hash exactly as-is; ignore any
      // imported credentials. Session stays valid, no /setup reset.
      loginPreserved = true;
    } else {
      if (settingsIn.dashboard_user) setS("dashboard_user", settingsIn.dashboard_user);
      if (pwd) {
        setS("dashboard_password", pwd);
        if (String(pwd).startsWith("scrypt$")) { mustReset = true; setS("must_reset_password", "1"); }
        else setS("must_reset_password", "0");
      }
    }
  }

  // --- monthly / bindings ---
  let monthlyCount = 0;
  for (const m of data.monthly || []) {
    if (!m || !idOk(m.server_id) || !/^\d{4}-\d{2}-\d{2}$/.test(String(m.period || ""))) return bad("导入字段 monthly 有一行格式不对，已取消导入（原数据未动）");
    prep("INSERT INTO monthly (server_id, period, rx_bytes, tx_bytes) VALUES (?, ?, ?, ?) ON CONFLICT(server_id, period) DO UPDATE SET rx_bytes = excluded.rx_bytes, tx_bytes = excluded.tx_bytes",
      String(m.server_id), String(m.period), Math.trunc(num(m.rx_bytes)), Math.trunc(num(m.tx_bytes)));
    monthlyCount++;
  }
  for (const b of data.bindings || []) {
    if (!b || !/^[A-Za-z0-9\-_]{8,64}$/.test(String(b.agent_id || "")) || !idOk(b.server_id)) return bad("导入字段 bindings 有一行格式不对，已取消导入（原数据未动）");
    prep("INSERT INTO bindings (agent_id, server_id) VALUES (?, ?) ON CONFLICT(agent_id) DO UPDATE SET server_id = excluded.server_id",
      String(b.agent_id), String(b.server_id));
  }

  // --- aux tables (state / events / sent_alerts): a full (non-chunk) CF
  // import replaces them exactly; chunk imports append idempotently. ---
  const auxReplace = data.replace_aux === true || (isCf && data.chunk !== true);
  if (Array.isArray(data.state)) {
    if (auxReplace) prep("DELETE FROM state");
    for (const r of data.state) {
      if (!r || !idOk(r.server_id)) return bad("导入字段 state 有一行格式不对，已取消导入（原数据未动）");
      prep("INSERT INTO state (server_id, last_ts, last_rx, last_tx, rx_speed, tx_speed, spark, payload, hist_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(server_id) DO UPDATE SET last_ts = excluded.last_ts, last_rx = excluded.last_rx, last_tx = excluded.last_tx, rx_speed = excluded.rx_speed, tx_speed = excluded.tx_speed, spark = excluded.spark, payload = excluded.payload, hist_min = excluded.hist_min",
        String(r.server_id), Math.trunc(num(r.last_ts)), Math.trunc(num(r.last_rx)), Math.trunc(num(r.last_tx)),
        num(r.rx_speed), num(r.tx_speed), String(r.spark || "[]"), String(r.payload || "{}"), Math.trunc(num(r.hist_min)));
    }
  }
  let eventCount = 0;
  if (Array.isArray(data.events)) {
    if (auxReplace) prep("DELETE FROM events");
    for (const e of data.events) {
      if (!e || !Number.isFinite(Number(e.ts))) return bad("导入字段 events 有一行格式不对，已取消导入（原数据未动）");
      if (e.id !== undefined && e.id !== null) {
        prep("INSERT OR IGNORE INTO events (id, ts, server_id, kind, text) VALUES (?, ?, ?, ?, ?)",
          Math.trunc(num(e.id)), Math.trunc(num(e.ts)), String(e.server_id || ""), String(e.kind || ""), String(e.text || ""));
      } else {
        prep("INSERT INTO events (ts, server_id, kind, text) VALUES (?, ?, ?, ?)",
          Math.trunc(num(e.ts)), String(e.server_id || ""), String(e.kind || ""), String(e.text || ""));
      }
      eventCount++;
    }
  }
  let alertCount = 0;
  if (Array.isArray(data.sent_alerts)) {
    if (auxReplace) prep("DELETE FROM sent_alerts");
    for (const a of data.sent_alerts) {
      if (!a || !String(a.key || "")) return bad("导入字段 sent_alerts 有一行格式不对，已取消导入（原数据未动）");
      prep("INSERT INTO sent_alerts (key, ts) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET ts = excluded.ts",
        String(a.key).slice(0, 200), Math.trunc(num(a.ts)));
      alertCount++;
    }
  }

  // --- history / reports (SLA source): append, ignore duplicates ---
  let historyCount = 0;
  for (const r of data.history || []) {
    if (!r || !idOk(r.server_id) || !Number.isFinite(Number(r.ts))) return bad("导入字段 history 有一行格式不对，已取消导入（原数据未动）");
    prep("INSERT OR IGNORE INTO history (server_id, ts, cpu_pct, mem_pct, disk_pct, rx_speed, tx_speed, ping1, ping2, ping3, loss1, loss2, loss3) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      String(r.server_id), Math.trunc(num(r.ts)), numOrNull(r.cpu_pct), numOrNull(r.mem_pct), numOrNull(r.disk_pct),
      numOrNull(r.rx_speed), numOrNull(r.tx_speed), numOrNull(r.ping1), numOrNull(r.ping2), numOrNull(r.ping3),
      numOrNull(r.loss1), numOrNull(r.loss2), numOrNull(r.loss3));
    historyCount++;
  }
  let reportCount = 0;
  for (const r of data.reports || []) {
    if (!r || !idOk(r.server_id) || !Number.isFinite(Number(r.ts))) return bad("导入字段 reports 有一行格式不对，已取消导入（原数据未动）");
    prep("INSERT OR IGNORE INTO reports (server_id, ts, rx_total, tx_total) VALUES (?, ?, ?, ?)",
      String(r.server_id), Math.trunc(num(r.ts)), Math.trunc(num(r.rx_total)), Math.trunc(num(r.tx_total)));
    reportCount++;
  }

  // One batch = one D1 transaction. Nothing above has written yet, so a
  // validation failure or a mid-batch error leaves the old data untouched.
  if (stmts.length) {
    if (db.batch) await db.batch(stmts);
    else for (const st of stmts) await st.run();
  }
  const servers = await getServers(db);
  return {
    ok: true, servers: serverCount === null ? servers.length : serverCount,
    monthly: monthlyCount, history: historyCount, reports: reportCount,
    events: eventCount, sent_alerts: alertCount, must_reset_password: mustReset,
    login_preserved: loginPreserved,
  };
}

// ---------- domain expiry reminders ----------
// Bypass normal alert routing: Telegram and ServerChan (方糖) are sent
// simultaneously, each counting its own 3 successful days. ServerChan
// respects the shared 5/day free quota (normal alerts included): quota
// full -> defer to tomorrow without counting. Successful ServerChan
// sends count into serverchan_daily like normal alerts.
export function domainRemindersOf(settings) {
  return normalizeDomainReminders(settings.domain_reminders || "{}");
}
async function runDomainReminderTick(db, settings, nowSec, fetchFn) {
  const cfg = domainRemindersOf(settings);
  if (!cfg.enabled || !cfg.domains.length) return [];
  const alerts = alertsOf(settings);
  const tg = alerts.telegram || {};
  const title = siteTitle(settings);
  const daily = serverchanDaily(settings, nowSec);
  let reserved = 0;
  const senders = {
    telegram: async (text) => {
      if (!(tg.bot_token && tg.chat_id)) return false;
      try {
        const r = await fetchFn(`https://api.telegram.org/bot${tg.bot_token}/sendMessage`, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ chat_id: String(tg.chat_id), text: `[${title}] ${text}` }).toString(),
        });
        return !!(r && r.ok);
      } catch { return false; }
    },
    serverchan: async (text) => {
      if (!alerts.serverchan_sendkey) return false;
      if (daily.used + reserved >= SERVERCHAN_DAILY_LIMIT) return null; // quota full: defer
      reserved += 1; // reserve synchronously so parallel domains cannot overshoot
      try {
        const full = `[${title}] ${text}`;
        const [first, ...rest] = full.split("\n");
        const r = await fetchFn(`https://sctapi.ftqq.com/${alerts.serverchan_sendkey}.send`, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ title: first, desp: rest.join("\n") || first }).toString(),
        });
        if (r && r.ok) { daily.used += 1; reserved -= 1; return true; }
        reserved -= 1; return false;
      } catch { reserved -= 1; return false; }
    },
  };
  const beforeDaily = settings.serverchan_daily || "";
  const { sent, changed } = await runDomainReminders(cfg, nowSec, senders);
  if (changed) {
    settings.domain_reminders = JSON.stringify(cfg);
    await setSetting(db, "domain_reminders", settings.domain_reminders);
  }
  const dailyStr = JSON.stringify({ date: daily.date, count: daily.used });
  if (dailyStr !== beforeDaily && sent.some((x) => x.channel === "serverchan")) {
    settings.serverchan_daily = dailyStr;
    await setSetting(db, "serverchan_daily", dailyStr);
  }
  for (const x of sent)
    await addEvent(db, "", "domain", `⏰ 域名到期提醒已发（${x.channel === "telegram" ? "Telegram" : "方糖"} 第 ${x.count}/3 天）：${x.domain}`, nowSec);
  return sent;
}

export function restockOf(settings) {
  return normalizeRestock(settings.restock || "{}");
}
// Restock checks have their own master switch and run with zero
// servers, but respect the monitor master pause (paused = no outbound
// calls at all, quota handed to other projects); last_check_at is not
// advanced while paused, so the first cron after resume checks at once.
// The 2-minute cron only does a due-check; a due round fetches each
// enabled plan once.
async function runRestockCronTick(db, settings, nowSec, fetchFn, { force = false, onlyPlanId = "" } = {}) {
  const cfg = restockOf(settings);
  if (!cfg.enabled || monitorState(settings).paused)
    return { ran: false, checked: 0, notified: [] };
  const before = JSON.stringify(cfg);
  let probeAvailable = false;
  try {
    const st = await db.prepare("SELECT MAX(last_ts) AS m FROM state").first();
    probeAvailable = num(st?.m) > 0 && nowSec - num(st.m) < 180;
  } catch { }
  const res = await runRestockTick(cfg, nowSec, {
    fetchFn, probeAvailable, force, onlyPlanId,
    persistFn: async (c) => {
      settings.restock = JSON.stringify(c);
      await setSetting(db, "restock", settings.restock);
    },
    notifyFn: async (text) => {
      const r = await notify(settings, text, fetchFn, { db, nowSec, noTitlePrefix: true });
      if (r.ok.length) await addEvent(db, "", "restock", text.split("\n")[0], nowSec);
      return r;
    },
  });
  if (JSON.stringify(cfg) !== before) {
    settings.restock = JSON.stringify(cfg);
    await setSetting(db, "restock", settings.restock);
  }
  return res;
}

// ---------- cron: alerts + prune ----------
export async function runCron(env, nowSec = Math.floor(Date.now() / 1000), fetchFn = fetch) {
  const db = env.DB;
  const settings = await getSettings(db);
  // Domain expiry reminders are independent of server monitoring: they
  // run with zero servers and while the monitor master switch is paused.
  const domainSent = await runDomainReminderTick(db, settings, nowSec, fetchFn);
  const restockRes = await runRestockCronTick(db, settings, nowSec, fetchFn);
  if (monitorState(settings).paused) {
    // Master switch off: no offline/traffic/disk/expiry alerts, no usage
    // calibration and no pruning writes. Data is retained as-is; the
    // 2-minute cron invocation itself is the only remaining cost.
    return { sent: [], usage: null, paused: true, domain_sent: domainSent, restock: restockRes };
  }
  const alerts = alertsOf(settings);
  const sent = [];
  const sentKeys = new Set(((await db.prepare("SELECT key FROM sent_alerts").all()).results || []).map((r) => r.key));
  async function alertOnce(key, serverId, kind, msg) {
    if (sentKeys.has(key)) return false;
    const res = await notify(settings, msg, fetchFn, { db, nowSec });
    if (res.failed.length && !res.ok.length) return false; // retry next cron
    await db.prepare("INSERT OR IGNORE INTO sent_alerts (key, ts) VALUES (?, ?)").bind(key, nowSec).run();
    sentKeys.add(key);
    await addEvent(db, serverId, kind, msg, nowSec);
    sent.push(msg);
    return true;
  }
  if (alerts.enabled !== false) {
    const servers = await getServers(db);
    const cronStates = {};
    for (const r of (await db.prepare("SELECT server_id, last_ts, payload FROM state").all()).results || [])
      cronStates[r.server_id] = r;
    const cronMonthly = {};
    for (const r of (await db.prepare("SELECT server_id, period, rx_bytes, tx_bytes FROM monthly WHERE period >= ?")
      .bind(beijingDateStr(nowSec - 70 * 86400)).all()).results || [])
      cronMonthly[`${r.server_id}|${r.period}`] = { rx: num(r.rx_bytes), tx: num(r.tx_bytes) };
    for (const srv of servers) {
      try {
        const po = JSON.parse(cronStates[srv.id]?.payload || "{}");
        if (po._pend_period) {
          const m = cronMonthly[`${srv.id}|${po._pend_period}`] ||= { rx: 0, tx: 0 };
          m.rx += num(po._pend_rx); m.tx += num(po._pend_tx);
        }
      } catch { }
    }
    const thresholds = Array.isArray(alerts.traffic_thresholds) && alerts.traffic_thresholds.length
      ? alerts.traffic_thresholds : [80, 90, 100];
    const offlineSec = num(alerts.offline_minutes, 5) * 60;
    for (const srv of servers) {
      const name = serverDisplayName(srv);
      const siblings = servers.filter((x) => accountIdOf(x).toLowerCase() === accountIdOf(srv).toLowerCase());
      const quota = Math.max(...siblings.map((x) => quotaBytes(x)));
      // Shared account pool is evaluated once, on the first machine.
      if (quota > 0 && siblings[0].id === srv.id) {
        const pkey = periodKey(srv, nowSec);
        const used = siblings.reduce((a, x) => {
          const m = cronMonthly[`${x.id}|${periodKey(x, nowSec)}`] || { rx: 0, tx: 0 };
          return a + monthlyUsed(x, periodKey(x, nowSec), m.rx, m.tx);
        }, 0);
        const pct = used / quota * 100;
        for (const th of thresholds) {
          if (pct >= num(th)) {
            const shared = siblings.length > 1;
            await alertOnce(shared ? `traffic:account:${accountIdOf(srv).toLowerCase()}:${pkey}:${th}` : `traffic:${srv.id}:${pkey}:${th}`, srv.id, "traffic",
              shared
                ? `⚠️ 流量告警：账号 ${accountIdOf(srv)}（${siblings.length} 台共用）本周期已用 ${pct.toFixed(1)}%（${fmtTrafficGb(used)} / ${fmtTrafficGb(quota)}），达到 ${th}% 阈值`
                : `⚠️ 流量告警：${name} 本周期已用 ${pct.toFixed(1)}%（${fmtTrafficGb(used)} / ${fmtTrafficGb(quota)}），达到 ${th}% 阈值`);
          }
        }
      }
      const st = cronStates[srv.id];
      const lastTs = num(st?.last_ts);
      const okey = `offline:${srv.id}`;
      if (lastTs && nowSec - lastTs > offlineSec) {
        const lastStr = new Date((lastTs + 8 * 3600) * 1000).toISOString().slice(5, 16).replace("T", " ");
        await alertOnce(okey, srv.id, "offline",
          `🔴 离线告警：${name} 已超过 ${Math.trunc(offlineSec / 60)} 分钟没有上报，最后在线 ${lastStr}（北京时间）`);
      } else if (lastTs) {
        if (sentKeys.has(okey)) {
          const msg = `🟢 已恢复：${name} 重新上线`;
          await notify(settings, msg, fetchFn, { db, nowSec });
          await db.prepare("DELETE FROM sent_alerts WHERE key = ?").bind(okey).run();
          sentKeys.delete(okey);
          await addEvent(db, srv.id, "online", msg, nowSec);
          sent.push(msg);
        }
      }
      let payload = {};
      try { payload = JSON.parse(st?.payload || "{}"); } catch { }
      const dTotal = num(payload.disk_total), dUsed = num(payload.disk_used);
      if (dTotal > 0 && dUsed / dTotal * 100 >= 90) {
        await alertOnce(`disk:${srv.id}:${beijingDateStr(nowSec)}`, srv.id, "disk",
          `💽 磁盘告警：${name} 磁盘已用 ${(dUsed / dTotal * 100).toFixed(1)}%（${fmtGb(dUsed)} / ${fmtGb(dTotal)}），快满了`);
      }
      const exp = String(srv.expire_date || "").trim();
      const daysLeft = expireDays(srv, nowSec);
      // Oracle is 无限期: never send expiry/renewal alerts for it.
      if (exp && daysLeft !== null && !isOracleType(srv)) {
        if (daysLeft < 0) {
          await alertOnce(`expiry:${srv.id}:${exp}:past`, srv.id, "expiry",
            `⏰ 已过期：${name} 已于 ${exp} 到期（过期 ${-daysLeft} 天），请尽快续费`);
        } else {
          for (const th of [7, 3, 1, 0]) {
            if (daysLeft <= th) {
              const sentNow = await alertOnce(`expiry:${srv.id}:${exp}:${th}`, srv.id, "expiry",
                daysLeft === 0 ? `⏰ 今天到期：${name} 今天（${exp}）到期，请尽快续费`
                  : `⏰ 即将到期：${name} 将于 ${exp} 到期，只剩 ${daysLeft} 天`);
              if (sentNow) break;
            }
          }
        }
      }
    }
  }
  // Account usage calibration 3x/day Beijing (10:00/15:00/21:00) when
  // the read-only Analytics secret is configured. Failure keeps the
  // previous level (fail closed); no token = hard budgets only.
  let usageCheck = null;
  if (env.CF_ANALYTICS_TOKEN) {
    const prev = parseUsage(settings);
    const slot = dueUsageSlot(prev, nowSec);
    if (slot) {
      try {
        const usage = await fetchAccountUsage(env.CF_ANALYTICS_TOKEN, fetchFn, nowSec);
        usage.slot = slot;
        await setSetting(db, "cf_usage", JSON.stringify(usage));
        usageCheck = usage;
      } catch (e) {
        const kept = { ...(prev || {}), slot, error: String(e?.message || e), error_at: nowSec };
        if (!kept.checked_at) kept.checked_at = nowSec;
        await setSetting(db, "cf_usage", JSON.stringify(kept));
        usageCheck = kept;
      }
    }
  }
  // Prune: history >35d, reports >48h (SLA window), events keep latest 200,
  // stale login fails / pair hits.
  await db.prepare("DELETE FROM history WHERE ts < ?").bind(nowSec - 35 * 24 * 3600).run();
  await db.prepare("DELETE FROM reports WHERE ts < ?").bind(nowSec - 48 * 3600).run();
  await db.prepare("DELETE FROM events WHERE id IN (SELECT id FROM events ORDER BY id DESC LIMIT -1 OFFSET 200)").run();
  await db.prepare("DELETE FROM pair_hits WHERE ip IN (SELECT ip FROM pair_hits LIMIT -1 OFFSET 1000)").run();
  await db.prepare("DELETE FROM login_fails WHERE locked_until < ? AND alerted_ts < ?").bind(nowSec - 86400, nowSec - 86400).run();
  await prunePairing(db, nowSec);
  return { sent, usage: usageCheck, domain_sent: domainSent, restock: restockRes };
}

// ---------- router ----------
export async function handleFetch(req, env, fetchFn = fetch, nowSec = Math.floor(Date.now() / 1000)) {
  const db = env.DB;
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;
  // Agent endpoints load only the settings they need (quota guard: the
  // full settings table on every 60s report is wasted row reads).
  const agentPath = path === "/api/report" || path === "/api/pair" ||
    path === "/dl/agent.sh" || path === "/dl/install-agent.sh";
  const settings = agentPath
    ? await getSettings(db, ["alerts", "site_title", "quota_mode", "quota_count_mode", "quota_manual_count", "cf_usage", "monitor_paused", "monitor_paused_at", "monitor_resumed_at", "monitor_resume_fresh_at", "serverchan_daily"])
    : await getSettings(db);
  // Optional first-password seeding from a Worker secret (documented in README).
  if (!agentPath && needsSetup(settings) && env.ADMIN_PASSWORD && settings.must_reset_password !== "1") {
    settings.dashboard_user = env.ADMIN_USER || settings.dashboard_user || "admin";
    settings.dashboard_password = await hashPassword(env.ADMIN_PASSWORD);
    await setSetting(db, "dashboard_user", settings.dashboard_user);
    await setSetting(db, "dashboard_password", settings.dashboard_password);
    await setSetting(db, "must_reset_password", "0");
  }

  // PWA icons + manifest: public (home-screen install fetches them
  // without a session; iOS falls back to a page screenshot otherwise).
  if ((method === "GET" || method === "HEAD") && PWA_ICONS[path]) {
    return new Response(method === "HEAD" ? null : unb64(PWA_ICONS[path]), {
      status: 200,
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
    });
  }
  if (path === "/manifest.webmanifest" && (method === "GET" || method === "HEAD")) {
    const title = appName(settings);
    const manifest = {
      name: title, short_name: title, lang: "zh-CN",
      start_url: "/", scope: "/", display: "standalone",
      background_color: lightBgColor(settings.bg_color),
      theme_color: "#eef1f4",
      icons: [
        { src: "/icon-192.png?v=" + VERSION, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-512.png?v=" + VERSION, sizes: "512x512", type: "image/png", purpose: "any" },
      ],
    };
    return new Response(method === "HEAD" ? null : JSON.stringify(manifest), {
      status: 200,
      headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "no-cache, must-revalidate" },
    });
  }

  if (path === "/login" && method === "GET") {
    if (await sessionOk(req, settings, nowSec)) return new Response(null, { status: 302, headers: { Location: "/" } });
    return html(pageWithTitle(LOGIN_HTML, settings, { __LOGIN_ERROR__: "" }));
  }
  if (path === "/login" && method === "POST") {
    if (!sameOrigin(req)) return json({ error: "跨站请求已拒绝" }, 403);
    const { text, error } = await readBody(req);
    if (error) return new Response("too large", { status: error });
    let user = "", pwd = "";
    if ((req.headers.get("Content-Type") || "").includes("application/json")) {
      try { const d = JSON.parse(text || "{}"); user = d.username || ""; pwd = d.password || ""; } catch { }
    } else {
      const form = new URLSearchParams(text);
      user = form.get("username") || ""; pwd = form.get("password") || "";
    }
    const ip = clientIp(req);
    const loginErr = async (msg) => (req.headers.get("Content-Type") || "").includes("application/json")
      ? json({ error: msg }, 401)
      : html(pageWithTitle(LOGIN_HTML, settings, { __LOGIN_ERROR__: msg }));
    if (await loginLocked(db, ip, nowSec)) return loginErr("输错太多次，已临时锁定，请 15 分钟后再试");
    if (needsSetup(settings)) return loginErr("还没设置登录密码（或旧密码需重设），请先打开 /setup 设置");
    const v = await verifyPassword(pwd, settings.dashboard_password || "");
    const ok = user === (settings.dashboard_user || "admin") && v.ok;
    if (!ok) {
      await noteLoginFail(db, settings, ip, nowSec, fetchFn);
      return loginErr("用户名或密码不对，请重试");
    }
    if (v.legacy) {
      settings.dashboard_password = await hashPassword(pwd);
      await setSetting(db, "dashboard_password", settings.dashboard_password);
    }
    await clearLoginFails(db, ip);
    const cookie = await issueSession(db, settings, nowSec);
    if ((req.headers.get("Content-Type") || "").includes("application/json")) {
      return json({ ok: true }, 200, { "Set-Cookie": cookie });
    }
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": cookie } });
  }
  if (path === "/setup" && method === "GET") {
    if (!needsSetup(settings)) return new Response(null, { status: 302, headers: { Location: "/login" } });
    return html(pageWithTitle(SETUP_HTML, settings, { __SETUP_ERROR__: "" }));
  }
  if (path === "/setup" && method === "POST") {
    if (!sameOrigin(req)) return json({ error: "跨站请求已拒绝" }, 403);
    if (!needsSetup(settings)) return json({ error: "密码已经设置好了" }, 409);
    const { text, error } = await readBody(req);
    if (error) return new Response("too large", { status: error });
    let user = "", pwd = "", pwd2 = "", token = "";
    if ((req.headers.get("Content-Type") || "").includes("application/json")) {
      try { const d = JSON.parse(text || "{}"); user = d.username || ""; pwd = d.password || ""; pwd2 = d.password2 ?? pwd; token = d.setup_token || ""; } catch { }
    } else {
      const form = new URLSearchParams(text);
      user = form.get("username") || ""; pwd = form.get("password") || "";
      pwd2 = form.get("password2") || ""; token = form.get("setup_token") || "";
    }
    const setupErr = (msg) => (req.headers.get("Content-Type") || "").includes("application/json")
      ? json({ error: msg }, 400)
      : html(pageWithTitle(SETUP_HTML, settings, { __SETUP_ERROR__: msg }));
    if (env.SETUP_TOKEN && !timingSafeEqual(token, env.SETUP_TOKEN)) return setupErr("设置口令不对");
    if (!user.trim()) return setupErr("用户名不能为空");
    if (!pwd) return setupErr("密码不能为空");
    if (pwd !== pwd2) return setupErr("两次输入的密码不一致");
    settings.dashboard_user = user.trim();
    settings.dashboard_password = await hashPassword(pwd);
    await setSetting(db, "dashboard_user", settings.dashboard_user);
    await setSetting(db, "dashboard_password", settings.dashboard_password);
    await setSetting(db, "must_reset_password", "0");
    const cookie = await issueSession(db, settings, nowSec);
    if ((req.headers.get("Content-Type") || "").includes("application/json")) return json({ ok: true }, 200, { "Set-Cookie": cookie });
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": cookie } });
  }
  if (path === "/logout" && method === "POST") {
    if (!sameOrigin(req)) return json({ error: "跨站请求已拒绝" }, 403);
    return json({ ok: true }, 200, { "Set-Cookie": "vps_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax" });
  }

  // Agent endpoints (token / pairing, no login session).
  if (path === "/dl/agent.sh" && method === "GET") {
    // Agent self-update download: agent token only (same as old panel).
    const token = req.headers.get("X-Agent-Token") || req.headers.get("X-Token") || "";
    const found = await getServerByToken(db, token);
    if (!found || !timingSafeEqual(String(found.srv.token || ""), token)) return new Response("forbidden", { status: 403 });
    return new Response(AGENT_SH, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  if (path === "/dl/install-agent.sh" && method === "GET") {
    // Public, secret-free installer (see installAgentScript). No auth:
    // a new machine has no token yet, and there is nothing to leak.
    return new Response(installAgentScript(), { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  if (path === "/api/pair" && method === "POST") return handlePair(req, db, settings, nowSec, fetchFn);
  if (path === "/api/report" && method === "POST") {
    const token = req.headers.get("X-Token") || req.headers.get("X-Agent-Token") || "";
    const found = await getServerByToken(db, token);
    if (!found || !timingSafeEqual(String(found.srv.token || ""), token)) return new Response("forbidden", { status: 403 });
    const { data, error } = await readJson(req);
    if (error) return new Response("bad request", { status: error });
    return json(await handleReport(db, settings, found.srv, data, nowSec, fetchFn, found.total));
  }

  // Everything below needs login.
  const authed = await authOk(req, env, settings, nowSec, fetchFn);
  if (path === "/" && method === "GET") {
    if (!authed) return new Response(null, { status: 302, headers: { Location: needsSetup(settings) ? "/setup" : "/login" } });
    return html(pageWithTitle(DASHBOARD_HTML, settings));
  }
  if (path === "/settings" && method === "GET") {
    if (!authed) return new Response(null, { status: 302, headers: { Location: "/login" } });
    return html(pageWithTitle(SETTINGS_HTML, settings));
  }
  if (!authed) return needAuth();
  if (method !== "GET" && !sameOrigin(req)) return json({ error: "跨站请求已拒绝" }, 403);

  if (path === "/api/state" && method === "GET") return json(await statePayload(db, settings, nowSec, fetchFn));
  if (path === "/api/events" && method === "GET") {
    return json(((await db.prepare("SELECT ts, server_id, kind, text FROM events ORDER BY ts DESC, id DESC LIMIT 30").all()).results || []));
  }
  if (path === "/api/pairing" && method === "GET") {
    await prunePairing(db, nowSec);
    return json(((await db.prepare("SELECT agent_id, hostname, ip, first_ts, last_ts FROM pairing ORDER BY first_ts").all()).results || []));
  }
  if (path === "/api/history" && method === "GET") {
    const servers = await getServers(db);
    const data = await historyApi(db, servers, url.searchParams.get("id") || "", url.searchParams.get("range") || "24h", nowSec, computeQuota(settings, servers.length, nowSec));
    return data ? json(data) : json({ status: "error" }, 404);
  }
  if (path === "/api/compare" && method === "GET") {
    const servers = await getServers(db);
    return json(await compareApi(db, servers, url.searchParams.get("metric") || "ping1", url.searchParams.get("range") || "24h", nowSec, computeQuota(settings, servers.length, nowSec)));
  }
  if (path === "/api/order" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ status: "error" }, error);
    const order = (data.order || []).map(String);
    const servers = await getServers(db);
    const ids = servers.map((s) => s.id);
    if (order.length !== ids.length || new Set(order).size !== ids.length || !order.every((id) => ids.includes(id))) {
      return json({ status: "error" }, 400);
    }
    for (let i = 0; i < order.length; i++) {
      await db.prepare("UPDATE servers SET sort = ? WHERE id = ?").bind(i, order[i]).run();
    }
    return json({ status: "ok" });
  }
  if (path === "/api/group-order" && method === "POST") {
    // In-group manual order for the 按种类 view; independent per group and
    // never touches the global manual order (servers.sort).
    const { data, error } = await readJson(req);
    if (error) return json({ status: "error" }, error);
    const group = String(data.group || "");
    const order = Array.isArray(data.order) ? data.order.map(String) : null;
    if (!order) return json({ status: "error" }, 400);
    const servers = await getServers(db);
    const ids = new Set(servers.map((s) => s.id));
    const groups = normalizeHomeGroups(settings.home_groups || "{}", ids);
    if (!["oracle", "aws", "vps"].includes(group) && !groups.custom.some((g) => g.id === group))
      return json({ status: "error" }, 400);
    if (new Set(order).size !== order.length || !order.every((id) => ids.has(id)))
      return json({ status: "error" }, 400);
    if (order.length) groups.orders[group] = order; else delete groups.orders[group];
    await setSetting(db, "home_groups", JSON.stringify(groups));
    return json({ status: "ok", home_groups: groups });
  }
  if (path === "/api/settings/groups" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    if (!data.home_groups || typeof data.home_groups !== "object" || Array.isArray(data.home_groups))
      return json({ error: "分组格式不对" }, 400);
    const servers = await getServers(db);
    const ids = new Set(servers.map((s) => s.id));
    // Keep existing per-group orders for groups that survive the edit.
    const prev = normalizeHomeGroups(settings.home_groups || "{}", ids);
    const groups = normalizeHomeGroups(data.home_groups, ids);
    for (const k of Object.keys(prev.orders))
      if (groups.orders[k] === undefined && (["oracle", "aws", "vps"].includes(k) || groups.custom.some((g) => g.id === k)))
        groups.orders[k] = prev.orders[k];
    await setSetting(db, "home_groups", JSON.stringify(groups));
    return json({ ok: true, home_groups: groups });
  }
  if (path === "/api/unthrottle" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ status: "error" }, error);
    const servers = await getServers(db);
    const srv = servers.find((s) => s.id === String(data.server_id || ""));
    if (!srv) return json({ status: "error" }, 400);
    srv.throttle_cleared_until = nextResetTs(srv, nowSec);
    await saveServer(db, srv);
    const nr = beijingDateStr(srv.throttle_cleared_until).slice(5);
    await addEvent(db, srv.id, "throttle", `🔓 手动解除了 ${serverDisplayName(srv)} 的限速/断流（到 ${nr} 号重置前不再执行）`, nowSec);
    return json({ status: "ok" });
  }
  if (path === "/api/pairing/approve" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const servers = await getServers(db);
    const srv = servers.find((s) => s.id === String(data.server_id || ""));
    if (!srv) return json({ error: "只能绑到已有服务器：先在设置页新建服务器档案，再批准绑定" }, 400);
    await prunePairing(db, nowSec);
    const pending = await db.prepare("SELECT agent_id FROM pairing WHERE agent_id = ?").bind(String(data.agent_id || "")).first();
    if (!pending) return json({ error: "这个 Agent 不在待绑定列表里（可能已批准、已拒绝或申请已过期，等它重新申请）" }, 404);
    await db.prepare("INSERT INTO bindings (agent_id, server_id) VALUES (?, ?) ON CONFLICT(agent_id) DO UPDATE SET server_id = excluded.server_id")
      .bind(String(data.agent_id), srv.id).run();
    await db.prepare("DELETE FROM pairing WHERE agent_id = ?").bind(String(data.agent_id)).run();
    return json({ ok: true, server_id: srv.id });
  }
  if (path === "/api/pairing/reject" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    await db.prepare("DELETE FROM pairing WHERE agent_id = ?").bind(String(data.agent_id || "")).run();
    return json({ ok: true });
  }

  // Settings APIs
  if (path === "/api/settings" && method === "GET") {
    return json({
      site_title: siteTitle(settings),
      group_labels: groupLabelsOf(settings),
      home_groups: homeGroupsOf(settings),
      bg_color: lightBgColor(settings.bg_color),
      dashboard_user: settings.dashboard_user || "admin",
      alerts: alertsOf(settings),
      serverchan_today: serverchanDaily(settings, nowSec),
      domain_reminders: domainReminderView(domainRemindersOf(settings), nowSec),
      monitor: monitorState(settings),
      quota: computeQuota(settings, (await getServers(db)).length, nowSec),
      servers: await (async () => {
        const list = await getServers(db); await syncIpGeo(db, list, nowSec, fetchFn);
        // Current monthly used (GB, provider accounting) so the settings
        // calibration field can show the panel value next to the quota.
        // Two batched reads on settings load only, no per-server queries.
        const monthly = {};
        for (const r of ((await db.prepare("SELECT server_id, period, rx_bytes, tx_bytes FROM monthly WHERE period >= ?")
          .bind(beijingDateStr(nowSec - 70 * 86400)).all()).results || []))
          monthly[`${r.server_id}|${r.period}`] = { rx: num(r.rx_bytes), tx: num(r.tx_bytes) };
        const stateTotals = {};
        for (const r of ((await db.prepare("SELECT server_id, payload FROM state").all()).results || [])) {
          let po = {}; try { po = JSON.parse(r.payload || "{}"); } catch { }
          stateTotals[r.server_id] = po;
          if (!po._pend_period) continue;
          const m = monthly[`${r.server_id}|${po._pend_period}`] ||= { rx: 0, tx: 0 };
          m.rx += num(po._pend_rx); m.tx += num(po._pend_tx);
        }
        const ownGb = {};
        for (const srv of list) {
          const pkey = periodKey(srv, nowSec);
          const m = monthly[`${srv.id}|${pkey}`] || { rx: 0, tx: 0 };
          ownGb[srv.id] = Math.round(monthlyUsed(srv, pkey, m.rx, m.tx) / GIB * 100) / 100;
        }
        const acctCount = {}, acctGb = {};
        for (const srv of list) {
          const k = accountIdOf(srv).toLowerCase();
          acctCount[k] = (acctCount[k] || 0) + 1;
          acctGb[k] = Math.round(((acctGb[k] || 0) + ownGb[srv.id]) * 100) / 100;
        }
        return list.map((srv) => ({ ...srv, ...geoView(srv), country: normalizeCountryCode(srv.country), show_alive: showDays(srv), period_tz: periodTz(srv),
          account_id: accountIdOf(srv), monthly_used_gb: ownGb[srv.id],
          spec_auto_mem_gb: autoSpecGb(srv, "mem", stateTotals[srv.id]?.mem_total),
          spec_auto_disk_gb: autoSpecGb(srv, "disk", stateTotals[srv.id]?.disk_total, stateTotals[srv.id]?.disk_device_total),
          account_count: acctCount[accountIdOf(srv).toLowerCase()] || 1,
          account_used_gb: acctGb[accountIdOf(srv).toLowerCase()] || ownGb[srv.id] }));
      })(),
      pairing: await (async () => { await prunePairing(db, nowSec); return ((await db.prepare("SELECT agent_id, hostname, ip, first_ts, last_ts FROM pairing ORDER BY first_ts").all()).results || []); })(),
    });
  }
  if (path === "/api/settings/monitor" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    if (typeof data.paused !== "boolean") return json({ error: "paused 必须是 true 或 false" }, 400);
    const was = monitorState(settings);
    if (data.paused !== was.paused) {
      await setSetting(db, "monitor_paused", data.paused ? "1" : "0");
      await setSetting(db, "monitor_paused_at", data.paused ? nowSec : 0);
      await setSetting(db, "monitor_resumed_at", data.paused ? 0 : nowSec);
      await setSetting(db, "monitor_resume_fresh_at", 0);
      settings.monitor_paused = data.paused ? "1" : "0";
      settings.monitor_paused_at = data.paused ? String(nowSec) : "0";
      settings.monitor_resumed_at = data.paused ? "0" : String(nowSec);
      settings.monitor_resume_fresh_at = "0";
      await addEvent(db, "", "monitor", data.paused
        ? "⏸ 监控已暂停：Agent 每 5 分钟探一次，告警和用量校准已停，数据保留"
        : "▶️ 监控已恢复：Agent 最迟 5 分钟内自动回来上报", nowSec);
    }
    return json({ ok: true, monitor: monitorState(settings) });
  }
  if (path === "/api/settings/quota" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const sel = normalizeQuotaSettings({
      quota_mode: data.mode, quota_count_mode: data.count_mode,
      quota_manual_count: data.manual_count,
    });
    if (data.preview !== true) {
      await setSetting(db, "quota_mode", sel.mode);
      await setSetting(db, "quota_count_mode", sel.count_mode);
      await setSetting(db, "quota_manual_count", sel.manual_count);
    }
    const servers = await getServers(db);
    return json({ ok: true, quota: computeQuota(
      { quota_mode: sel.mode, quota_count_mode: sel.count_mode, quota_manual_count: sel.manual_count, cf_usage: settings.cf_usage },
      servers.length, nowSec) });
  }
  if (path === "/api/settings/servers" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const r = await createServer(db, data, nowSec);
    return r.error ? json({ error: r.error }, r.status) : json({ ok: true, server: r.server, account_count: r.account_count || 1 });
  }
  const srvMatch = path.match(/^\/api\/settings\/servers\/([^/]+)$/);
  if (srvMatch && (method === "PUT" || method === "DELETE")) {
    const id = decodeURIComponent(srvMatch[1]);
    const servers = await getServers(db);
    const srv = servers.find((s) => s.id === id);
    if (!srv) return json({ error: "服务器不存在" }, 404);
    if (method === "DELETE") {
      await db.prepare("DELETE FROM servers WHERE id = ?").bind(id).run();
      await db.prepare("DELETE FROM state WHERE server_id = ?").bind(id).run();
      await db.prepare("DELETE FROM monthly WHERE server_id = ?").bind(id).run();
      await db.prepare("DELETE FROM history WHERE server_id = ?").bind(id).run();
      await db.prepare("DELETE FROM reports WHERE server_id = ?").bind(id).run();
      await db.prepare("DELETE FROM bindings WHERE server_id = ?").bind(id).run();
      await db.prepare("DELETE FROM sent_alerts WHERE key LIKE ?").bind(`%:${id}:%`).run();
      await db.prepare("DELETE FROM sent_alerts WHERE key = ?").bind(`offline:${id}`).run();
      return json({ ok: true });
    }
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    let updated = normalizeServerInput(data, srv, nowSec);
    updated.id = id; // internal key stays (history/monthly/bindings key on it)
    // ID and name are editable after creation (Alex 2026-12-31). The shown
    // ID is account_id; renaming it only changes that field, so the archive,
    // history, monthly traffic and agent binding are untouched. Renaming to
    // an existing account ID moves this machine into that account (shared
    // quota pool); other machines of the old account keep their ID.
    const rawNewId = data.account_id !== undefined ? data.account_id : data.id;
    if (rawNewId !== undefined) {
      const newId = String(rawNewId || "").trim();
      if (!/^[A-Za-z0-9\-_]+$/.test(newId)) {
        return json({ error: "服务器 ID 只能用英文字母、数字、- 和 _（不能有空格或中文），如 Oracle、dedirock-la" }, 400);
      }
      const target = servers.find((x) => x.id !== id && accountIdOf(x).toLowerCase() === newId.toLowerCase());
      updated.account_id = target ? accountIdOf(target) : newId;
    } else if (srv.account_id) updated.account_id = srv.account_id;
    // Machine names tell same-account machines apart: no duplicates.
    const newName = String(updated.name || "").trim();
    if (newName && servers.some((x) => x.id !== id && String(x.name || "").trim() === newName)) {
      return json({ error: `名称「${newName}」已被另一台服务器使用，换一个名称（如圣何塞02）` }, 409);
    }
    // Official used-traffic calibration (settings field beside the quota,
    // empty = no change, 0 = clear). Aligns this period's monthly used to
    // the provider number; accumulation continues from there.
    if (data.official_used_gb !== undefined && data.official_used_gb !== null && data.official_used_gb !== "") {
      const official = Number(data.official_used_gb);
      if (!Number.isFinite(official) || official < 0)
        return json({ error: "官方已用校准要填不小于 0 的数字（留空不改，填 0 清除校准）" }, 400);
      if (official === 0) {
        updated.used_offset = 0; updated.used_offset_period = "";
      } else {
        const pkey = periodKey(updated, nowSec);
        const m = await db.prepare("SELECT rx_bytes, tx_bytes FROM monthly WHERE server_id = ? AND period = ?")
          .bind(id, pkey).first();
        let pendRx = 0, pendTx = 0;
        const st = await db.prepare("SELECT payload FROM state WHERE server_id = ?").bind(id).first();
        try {
          const po = JSON.parse(st?.payload || "{}");
          if (po._pend_period === pkey) { pendRx = num(po._pend_rx); pendTx = num(po._pend_tx); }
        } catch { }
        updated.used_offset = officialCalibrationOffset(updated, pkey,
          num(m?.rx_bytes) + pendRx, num(m?.tx_bytes) + pendTx, official);
        updated.used_offset_period = pkey;
      }
    }
    if (updated._online_manual_sec !== undefined) {
      const manualSec = updated._online_manual_sec;
      delete updated._online_manual_sec;
      const st = await db.prepare("SELECT payload FROM state WHERE server_id = ?").bind(id).first();
      let po = {}; try { po = JSON.parse(st?.payload || "{}"); } catch { }
      po._online_sec = manualSec;
      po._online_period = periodKey(updated, nowSec);
      if (st) await db.prepare("UPDATE state SET payload = ? WHERE server_id = ?").bind(JSON.stringify(po), id).run();
      else await db.prepare("INSERT INTO state (server_id, payload) VALUES (?, ?)").bind(id, JSON.stringify(po)).run();
    }
    if (data.rotate_token) updated.token = randToken();
    else if (data.token) updated.token = String(data.token);
    await saveServer(db, updated);
    return json({ ok: true, server: updated });
  }
  if (path === "/api/settings/alerts" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const prevAlerts = alertsOf(settings);
    const alerts = {
      enabled: data.enabled !== undefined ? data.enabled !== false : prevAlerts.enabled !== false,
      offline_minutes: data.offline_minutes === undefined ? Math.max(1, num(prevAlerts.offline_minutes, 5)) : Math.max(1, num(data.offline_minutes, 5)),
      traffic_thresholds: Array.isArray(data.traffic_thresholds) && data.traffic_thresholds.length
        ? data.traffic_thresholds.map((x) => num(x)).filter((x) => x > 0)
        : (Array.isArray(prevAlerts.traffic_thresholds) && prevAlerts.traffic_thresholds.length ? prevAlerts.traffic_thresholds : [80, 90, 100]),
      telegram: data.telegram === undefined ? (prevAlerts.telegram || { bot_token: "", chat_id: "" })
        : { bot_token: String(data.telegram?.bot_token || ""), chat_id: String(data.telegram?.chat_id || "") },
      serverchan_sendkey: data.serverchan_sendkey === undefined ? String(prevAlerts.serverchan_sendkey || "") : String(data.serverchan_sendkey || ""),
      webhook_url: data.webhook_url === undefined ? String(prevAlerts.webhook_url || "") : String(data.webhook_url || ""),
    };
    await setSetting(db, "alerts", JSON.stringify(alerts));
    return json({ ok: true, alerts });
  }
  if (path === "/api/settings/domain-reminders" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const cfg = domainRemindersOf(settings);
    const action = String(data.action || "");
    const findDomain = () => cfg.domains.find((d) => d.id === String(data.id || ""));
    const validDomainInput = (domain, start, expiry) => {
      const dm = String(domain || "").trim().toLowerCase();
      if (!/^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(dm))
        return "域名格式不对，要像 example.com";
      if (!isYmd(start) || !isYmd(expiry)) return "开始时间和到期时间都要填（年-月-日）";
      if (!(start < expiry)) return "到期时间要晚于开始时间";
      return "";
    };
    if (action === "toggle") {
      if (typeof data.enabled !== "boolean") return json({ error: "enabled 必须是 true 或 false" }, 400);
      cfg.enabled = data.enabled;
    } else if (action === "lead") {
      const lead = Math.trunc(num(data.lead_months));
      if (!(lead >= 1 && lead <= 12)) return json({ error: "提前月数填 1-12" }, 400);
      cfg.lead_months = lead;
    } else if (action === "add") {
      const err = validDomainInput(data.domain, data.start, data.expiry);
      if (err) return json({ error: err }, 400);
      const dm = String(data.domain).trim().toLowerCase();
      if (cfg.domains.some((d) => d.domain === dm)) return json({ error: "这个域名已经添加过了" }, 409);
      if (cfg.domains.length >= 20) return json({ error: "域名最多添加 20 个" }, 400);
      cfg.domains.push({ id: "d" + randToken(6), domain: dm, start: data.start, expiry: data.expiry,
        last_activated_at: 0, prev: null, rounds: {} });
    } else if (action === "update") {
      const d = findDomain();
      if (!d) return json({ error: "域名不存在" }, 404);
      const err = validDomainInput(data.domain, data.start, data.expiry);
      if (err) return json({ error: err }, 400);
      const dm = String(data.domain).trim().toLowerCase();
      if (cfg.domains.some((x) => x.id !== d.id && x.domain === dm)) return json({ error: "这个域名已经添加过了" }, 409);
      if (dm !== d.domain || data.start !== d.start || data.expiry !== d.expiry) {
        d.domain = dm; d.start = data.start; d.expiry = data.expiry;
        d.rounds = {}; d.prev = null; // dates changed: reminder rounds restart
      }
    } else if (action === "delete") {
      const d = findDomain();
      if (!d) return json({ error: "域名不存在" }, 404);
      cfg.domains = cfg.domains.filter((x) => x.id !== d.id);
    } else if (action === "activate") {
      const d = findDomain();
      if (!d) return json({ error: "域名不存在" }, 404);
      const first = reminderStages(d.expiry, cfg.lead_months)[0];
      if (beijingParts(nowSec).date < first.date)
        return json({ error: `还没到提醒时间（${first.date} 开始），按钮暂时不能点` }, 409);
      const nc = nextCycle(d.start, d.expiry);
      d.prev = { start: d.start, expiry: d.expiry, last_activated_at: d.last_activated_at, rounds: d.rounds };
      d.start = nc.start; d.expiry = nc.expiry; d.rounds = {};
      d.last_activated_at = nowSec;
      await addEvent(db, "", "domain", `✅ 域名已激活并滚到下一周期：${d.domain}（${d.start} ～ ${d.expiry}）`, nowSec);
    } else if (action === "undo") {
      const d = findDomain();
      if (!d) return json({ error: "域名不存在" }, 404);
      if (!d.prev) return json({ error: "没有可恢复的上一周期" }, 409);
      d.start = d.prev.start; d.expiry = d.prev.expiry;
      d.last_activated_at = d.prev.last_activated_at; d.rounds = d.prev.rounds || {};
      d.prev = null;
      await addEvent(db, "", "domain", `↩️ 域名已恢复上一周期：${d.domain}（${d.start} ～ ${d.expiry}），本轮提醒继续`, nowSec);
    } else {
      return json({ error: "未知操作" }, 400);
    }
    settings.domain_reminders = JSON.stringify(cfg);
    await setSetting(db, "domain_reminders", settings.domain_reminders);
    return json({ ok: true, domain_reminders: domainReminderView(cfg, nowSec) });
  }

  if (path === "/api/restock" && method === "GET") {
    return json({ ok: true, restock: restockView(restockOf(settings), nowSec) });
  }
  if (path === "/api/restock/fetch-info" && method === "GET") {
    const nonce = url.searchParams.get("nonce") || "";
    const cfg = restockOf(settings);
    const task = (cfg.fetch_tasks || []).find((t) => t.nonce === nonce);
    if (!task) return json({ ok: false, error: "探针代抓任务已过期，重新点自动获取" }, 404);
    if (!task.result) return json({ ok: false, pending: true,
      ...fetchTaskStage(task, nowSec) });
    cfg.fetch_tasks = cfg.fetch_tasks.filter((t) => t !== task);
    settings.restock = JSON.stringify(cfg);
    await setSetting(db, "restock", settings.restock);
    return json(task.result.ok
      ? { ok: true, info: task.result.info }
      : { ok: false, error: task.result.error });
  }
  if (path === "/api/restock/fetch-info" && method === "POST") {
    // Add-time auto-fetch: coupon-search moment #1. Fills name/note/
    // price/status/coupon from the pasted stock page; every field stays
    // editable in the form and manual edits win on save.
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const v = validatePublicUrl(data.url || "");
    if (!v.ok) return json({ error: v.error }, 400);
    const page = await fetchStockPage(fetchFn, v.url);
    if (!page.ok) {
      const slug = planInfoFromUrl(v.url);
      const missing = [];
      if (!slug.name) missing.push("套餐名");
      if (!slug.note) missing.push("机房/配置说明");
      missing.push("价格", "当前库存");
      const info = { name: slug.name, note: slug.note, price: null, status: "unknown",
        coupon: "", coupon_note: "", order_url: v.url, missing };
      // Double fallback: Worker walled -> a probe agent fetches the
      // exact pasted page and returns it for parsing; form polls.
      let probeOnline = false;
      try {
        const st = await db.prepare("SELECT MAX(last_ts) AS m FROM state").first();
        probeOnline = num(st?.m) > 0 && nowSec - num(st.m) < 180;
      } catch { }
      if (!probeOnline)
        return json({ ok: false, error: page.error + "，且无在线探针可代抓，已按地址先填能填的，其余手动补", info });
      const cfg = restockOf(settings);
      const task = queueFetchTask(cfg, v.url, nowSec);
      settings.restock = JSON.stringify(cfg);
      await setSetting(db, "restock", settings.restock);
      return json({ ok: false, pending: true, nonce: task.nonce,
        ...fetchTaskStage(task, nowSec),
        error: page.error + "，已下发探针代抓这个页面，稍等自动填", info });
    }
    const info = parsePlanInfo(page.text, page.final_url || v.url);
    return json({ ok: true, info });
  }
  if (path === "/api/restock/parse-text" && method === "POST") {
    // Third add-time method: parse text Alex copied off the merchant
    // page. No fetching; same zh/en rules as auto-fetch.
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const text = String(data.text || "").slice(0, 65536);
    if (!text.trim()) return json({ ok: false, error: "先把商家页面文字粘贴进来，再点解析" }, 400);
    const url = data.url && validatePublicUrl(data.url).ok ? data.url : "";
    return json({ ok: true, info: parsePastedText(text, url) });
  }
  if (path === "/api/restock" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const cfg = restockOf(settings);
    const action = String(data.action || "");
    if (action === "fix_plan") {
      // 修复 button beside a 无法识别 error: re-run only this plan
      // through the full fallback chain (stock -> order -> fallback
      // -> aggregator -> probe queue) right now. On a known verdict
      // last_result/last_error clear and the button disappears.
      if (!cfg.enabled)
        return json({ ok: false, error: "补货提醒总开关关着，先打开再修复",
          restock: restockView(cfg, nowSec) }, 409);
      if (monitorState(settings).paused)
        return json({ ok: false, error: "监控总开关暂停中，恢复监控后才能修复",
          restock: restockView(cfg, nowSec) }, 409);
      const plan = cfg.plans.find((x) => x.id === String(data.id || ""));
      if (!plan) return json({ error: "套餐不存在" }, 404);
      if (!plan.enabled)
        return json({ ok: false, error: "这一档开关关着，先打开再修复",
          restock: restockView(cfg, nowSec) }, 409);
      // Rate-limit repeated fix clicks only (last_fix_at), never the
      // first click after an auto round stamped last_checked_at.
      const wait = 10 - (nowSec - (plan.last_fix_at || 0));
      if (plan.last_fix_at && wait > 0)
        return json({ ok: false, error: `刚查过，${wait} 秒后再点修复`,
          wait_sec: wait, restock: restockView(cfg, nowSec) }, 429);
      plan.last_fix_at = nowSec;
      settings.restock = JSON.stringify(cfg);
      await setSetting(db, "restock", settings.restock);
      const res = await runRestockCronTick(db, settings, nowSec, fetchFn,
        { force: true, onlyPlanId: plan.id });
      return json({ ok: true, checked: res.checked, notified: res.notified,
        restock: restockView(restockOf(settings), nowSec) });
    }
    if (action === "check_now") {
      // 立即检查： one full round right now (blocked plans queue probe
      // tasks the same way), rate-limited so the button cannot be
      // spammed into extra outbound fetches.
      if (!cfg.enabled)
        return json({ ok: false, error: "补货提醒总开关关着，先打开再检查",
          restock: restockView(cfg, nowSec) }, 409);
      if (monitorState(settings).paused)
        return json({ ok: false, error: "监控总开关暂停中，恢复监控后才能检查",
          restock: restockView(cfg, nowSec) }, 409);
      const wait = RESTOCK_MANUAL_MIN_GAP_SEC - (nowSec - (cfg.last_manual_check_at || 0));
      if (cfg.last_manual_check_at && wait > 0)
        return json({ ok: false, error: `刚查过，${wait} 秒后再点立即检查`,
          wait_sec: wait, restock: restockView(cfg, nowSec) }, 429);
      cfg.last_manual_check_at = nowSec;
      settings.restock = JSON.stringify(cfg);
      await setSetting(db, "restock", settings.restock);
      const res = await runRestockCronTick(db, settings, nowSec, fetchFn, { force: true });
      return json({ ok: true, checked: res.checked, notified: res.notified,
        restock: restockView(restockOf(settings), nowSec) });
    }
    const findPlan = () => cfg.plans.find((x) => x.id === String(data.id || ""));
    if (action === "toggle_master") {
      if (typeof data.enabled !== "boolean") return json({ error: "enabled 必须是 true 或 false" }, 400);
      cfg.enabled = data.enabled; // per-plan switches untouched
    } else if (action === "set_interval") {
      const mins = Math.trunc(num(data.interval_min));
      if (!(mins >= RESTOCK_MIN_INTERVAL && mins <= RESTOCK_MAX_INTERVAL))
        return json({ error: `检查间隔填 ${RESTOCK_MIN_INTERVAL}-${RESTOCK_MAX_INTERVAL} 分钟` }, 400);
      cfg.interval_min = mins;
    } else if (action === "toggle_plan") {
      const plan = findPlan();
      if (!plan) return json({ error: "套餐不存在" }, 404);
      if (typeof data.enabled !== "boolean") return json({ error: "enabled 必须是 true 或 false" }, 400);
      plan.enabled = data.enabled; // only this plan; others untouched
    } else if (action === "ack_plan") {
      // Tapping a plan's 新货上架 marker acknowledges that one plan;
      // the home button stays green until every unseen plan is acked.
      const plan = findPlan();
      if (!plan) return json({ error: "套餐不存在" }, 404);
      plan.unseen = false; plan.acked = true; // acked: never re-green this spell
    } else if (action === "delete_plan") {
      const plan = findPlan();
      if (!plan) return json({ error: "套餐不存在" }, 404);
      cfg.plans = cfg.plans.filter((x) => x.id !== plan.id);
    } else if (action === "add_plan" || action === "update_plan") {
      const stockV = validatePublicUrl(data.stock_url || "");
      if (!stockV.ok) return json({ error: "库存页地址：" + stockV.error }, 400);
      let orderUrl = String(data.order_url || "").trim();
      if (orderUrl) {
        const ov = validatePublicUrl(orderUrl);
        if (!ov.ok) return json({ error: "下单链接：" + ov.error }, 400);
        orderUrl = ov.url;
      }
      if (!String(data.name || "").trim()) return json({ error: "套餐名不能为空" }, 400);
      if (action === "add_plan") {
        if (cfg.plans.length >= RESTOCK_MAX_PLANS)
          return json({ error: `最多盯 ${RESTOCK_MAX_PLANS} 档，先删掉不盯的` }, 400);
        const plan = normalizeRestockPlan({
          id: "r" + randToken(6), name: data.name, note: data.note, price: data.price,
          stock_url: stockV.url, order_url: orderUrl, enabled: true,
          status: ["in", "out"].includes(data.status) ? data.status : "unknown",
          last_result: ["in", "out"].includes(data.status) ? data.status : "",
          last_checked_at: nowSec, coupon: data.coupon, coupon_note: data.coupon_note,
          coupon_at: data.coupon ? nowSec : 0,
        });
        if (!plan) return json({ error: "套餐信息不完整" }, 400);
        cfg.plans.push(plan);
      } else {
        const plan = findPlan();
        if (!plan) return json({ error: "套餐不存在" }, 404);
        const addrChanged = stockV.url !== plan.stock_url;
        const couponIn = data.coupon !== undefined ? String(data.coupon || "") : plan.coupon;
        const merged = normalizeRestockPlan({ ...plan, name: data.name, note: data.note,
          price: data.price, stock_url: stockV.url, order_url: orderUrl,
          // New address: verdict judged from the new page next round,
          // old 新货 marker cleared, and a coupon carried over unchanged
          // from the old page is stale (re-searched on auto-fetch).
          ...(addrChanged ? { status: ["in", "out"].includes(data.status) ? data.status : "unknown",
            last_result: ["in", "out"].includes(data.status) ? data.status : "",
            last_error: "", unseen: false,
            coupon: couponIn === plan.coupon ? "" : couponIn,
            coupon_note: couponIn === plan.coupon ? "" : (data.coupon_note ?? plan.coupon_note),
            coupon_at: couponIn === plan.coupon ? 0 : nowSec } : {
            coupon: couponIn,
            coupon_note: data.coupon_note !== undefined ? data.coupon_note : plan.coupon_note,
            ...(["in", "out"].includes(data.status)
              ? { status: data.status, last_result: data.status, last_error: "" } : {}) }) });
        if (!merged) return json({ error: "套餐信息不完整" }, 400);
        Object.assign(plan, merged);
      }
    } else {
      return json({ error: "未知操作" }, 400);
    }
    settings.restock = JSON.stringify(cfg);
    await setSetting(db, "restock", settings.restock);
    return json({ ok: true, restock: restockView(cfg, nowSec) });
  }
  if (path === "/api/settings/alerts/test" && method === "POST") {
    const res = await notify(settings, "✅ vps-panel-cf 测试推送：告警通道配置成功", fetchFn, { db, nowSec, allChannels: true });
    if (!res.ok.length && !res.failed.length) return json({ ok: false, error: "还没配置任何推送通道，先填 Telegram/Server酱/Webhook 并保存", channels: [], failed: [] }, 400);
    return json({ ok: res.failed.length === 0, channels: res.ok, failed: res.failed,
      ...(res.failed.length ? { error: `这些通道发送失败：${res.failed.join("、")}，检查 Token/地址` } : {}) },
      res.failed.length ? 502 : 200);
  }
  if (path === "/api/settings/appearance" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    if (data.site_title !== undefined) await setSetting(db, "site_title", String(data.site_title).slice(0, 64));
    if (data.bg_color !== undefined) {
      if (!validColor(data.bg_color)) return json({ error: "背景颜色格式不对，要像 #eef1f4" }, 400);
      await setSetting(db, "bg_color", lightBgColor(data.bg_color));
    }
    if (data.group_labels !== undefined) {
      if (!data.group_labels || typeof data.group_labels !== "object" || Array.isArray(data.group_labels))
        return json({ error: "分组名格式不对" }, 400);
      const labels = groupLabelsOf({ group_labels: JSON.stringify(data.group_labels) });
      await setSetting(db, "group_labels", JSON.stringify(labels));
      return json({ ok: true, group_labels: labels });
    }
    return json({ ok: true });
  }
  if (path === "/api/settings/password" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: "请求格式不对" }, error);
    const v = await verifyPassword(data.current_password || "", settings.dashboard_password || "");
    if (!v.ok) return json({ error: "当前密码不对" }, 401);
    if (!data.new_password) return json({ error: "新密码不能为空" }, 400);
    if (data.username) await setSetting(db, "dashboard_user", String(data.username).trim());
    await setSetting(db, "dashboard_password", await hashPassword(data.new_password));
    await setSetting(db, "must_reset_password", "0");
    // Rotate session secret so old cookies stop working, then re-issue a
    // session for this browser so changing the password doesn't silently
    // kick the admin to /login on the next click.
    const secret = randToken(32);
    await setSetting(db, "session_secret", secret);
    const fresh = await getSettings(db);
    fresh.session_secret = secret;
    const cookie = await issueSession(db, fresh, nowSec);
    return json({ ok: true }, 200, { "Set-Cookie": cookie });
  }
  if (path === "/api/settings/export" && method === "GET") {
    const q = url.searchParams;
    return json(await exportData(db, settings, {
      includeHistory: q.get("history") === "1",
      offset: Math.max(0, Math.trunc(num(q.get("offset")))),
      limit: Math.max(0, Math.min(5000, Math.trunc(num(q.get("limit"))))),
      aux: q.get("aux") !== "0",
    }, nowSec));
  }
  if (path === "/api/settings/import" && method === "POST") {
    const { data, error } = await readJson(req);
    if (error) return json({ error: error === 413 ? "单次导入超过 1MB：设置页会自动分批，脚本导入请分批" : "请求格式不对" }, error);
    const r = await importData(db, data, nowSec);
    if (r.error) return json({ error: r.error }, r.status || 400);
    // When the panel already has a usable login, import preserves it, so
    // the current session simply stays valid. Only when imported
    // credentials were adopted (no usable login before) may the username
    // change; re-issuing a session either way keeps the settings page's
    // chunked import (>1MB: base first, then history/reports chunks) and
    // its reload working instead of dying with 401 mid-import. The caller
    // was already authenticated as admin to reach this endpoint;
    // must_reset_password still forces /setup before the next login in
    // the adopted-scrypt case.
    const fresh = await getSettings(db);
    const cookie = await issueSession(db, fresh, nowSec);
    return json(r, 200, { "Set-Cookie": cookie });
  }
  return new Response("not found", { status: 404 });
}

export default {
  fetch(req, env, ctx) { return handleFetch(req, env); },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(env, Math.floor((event.scheduledTime || Date.now()) / 1000)));
  },
};
