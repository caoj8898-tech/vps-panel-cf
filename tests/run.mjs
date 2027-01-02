// vps-panel-cf tests: plain node, in-memory D1 fake, sandbox only.
// Run: node tests/run.mjs   (needs Node >= 22.5 for node:sqlite)
import { FakeD1 } from "./fake-d1.mjs";
import worker, { handleFetch, runCron, periodKey, aliveDays, serverType, onlineDays, hashPassword, verifyPassword, agentSha, AGENT_SH, notify, serverchanDaily, VERSION, importData, siteTitle, runDomainReminders, normalizeDomainReminders, geoView, geoNeedsLookup, lookupIpGeo, normalizeProvider, cityZh, cityEn, normalizeCountryCode, quotaBytes, migrateLegacyQuota, specTotalBytes, autoSpecGb, fmtTrafficGb, fmtGb, GIB, normalizeRestock, restockMessage, runRestockTick, parseStock, parseCoupon, validatePublicUrl, takeProbeTasks, applyProbeResults, queueFetchTask, fetchTaskStage, parsePastedText, classifyPasteLine, parsePlanInfo, parseIpInfo, configMissingFromNote, altFreshness, stockHit } from "../src/worker.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DASHBOARD_HTML, LOGIN_HTML } from "../src/ui.js";
import { SETTINGS_HTML, SETUP_HTML } from "../src/settings-ui.js";
import { beijingThemeName, THEME_CSS, themeSnippet, lightBgColor } from "../src/theme.js";
import { computeQuota, estimateQuota, QUOTA_BUDGETS } from "../src/quota.js";
import { fetchAccountUsage, usageLevel, dueUsageSlot } from "../src/usage.js";

let pass = 0, fail = 0;
function ok(cond, name, extra = "") {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra); }
}
function eq(a, b, name) { ok(a === b, name, `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`); }

const T0 = Math.floor(Date.UTC(2026, 11, 18, 4, 0, 0) / 1000); // 2026-12-18 12:00 Beijing
function makeEnv() { return { DB: new FakeD1() }; }
async function req(env, path, { method = "GET", body, headers = {}, now = T0, fetchFn } = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    if (!init.headers["Content-Type"]) init.headers["Content-Type"] = "application/json";
  }
  const r = await handleFetch(new Request("https://vpspanel.example" + path, init), env, fetchFn, now);
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { }
  return { status: r.status, headers: r.headers, text, json };
}
const SPECIAL_PWD = "P@ss w0rd!#$%^&*()_+-=[]{}|;':\",./<>?`~中文";
async function setupAdmin(env, pwd = SPECIAL_PWD) {
  const r = await req(env, "/setup", { method: "POST", body: { username: "admin", password: pwd, password2: pwd } });
  const cookie = (r.headers.get("Set-Cookie") || "").split(";")[0];
  return { r, cookie, auth: { Cookie: cookie } };
}
// Realistic agent.sh payload (field names/types exactly as collect_and_send).
function agentPayload(over = {}) {
  return {
    cpu_model: "AMD EPYC 7763", cores: 4, cpu_pct: 12.5,
    mem_used: 2147483648, mem_total: 4294967296,
    disk_used: 10737418240, disk_total: 53687091200,
    rx_total: 1000000000, tx_total: 2000000000,
    load1: 0.42, tcp: 37, uptime_sec: 864000,
    pings: [
      { label: "电信", ms: 168.2, loss: 0.0 },
      { label: "联通", ms: 181.0, loss: 3.3 },
      { label: "移动", ms: null, loss: 100.0 },
    ],
    tcp_retrans: 0.4, country: "us", ip: "170.9.26.154",
    os: "Ubuntu 24.04 LTS", arch: "arm64", virt: "kvm",
    created: "2026-10-05", vnstat_rx: null, vnstat_tx: null,
    throttle_state: "none", agent_sha: "abc123",
    ...over,
  };
}

async function main() {
  // --- password hashing / special symbols ---
  {
    const h = await hashPassword(SPECIAL_PWD);
    ok(h.startsWith("pbkdf2-sha256$100000$"), "hash format pbkdf2-sha256");
    eq((await verifyPassword(SPECIAL_PWD, h)).ok, true, "special-symbol password verifies");
    eq((await verifyPassword(SPECIAL_PWD + "x", h)).ok, false, "wrong password rejected");
    eq((await verifyPassword("x", "scrypt$c2FsdA==$aGFzaA==")).needsReset, true, "old scrypt hash forces reset");
  }
  // --- period boundary UTC vs local(Beijing) ---
  {
    // 2026-12-31 17:00 UTC = 2027-01-01 01:00 Beijing, reset_day=1
    const ts = Math.floor(Date.UTC(2026, 11, 31, 17, 0, 0) / 1000);
    eq(periodKey({ reset_day: 1, period_tz: "utc" }, ts), "2026-12-01", "period UTC boundary");
    eq(periodKey({ reset_day: 1, period_tz: "local" }, ts), "2027-01-01", "period Beijing boundary");
    // reset_day=27, 2026-12-26 20:00 UTC = 12-27 04:00 Beijing
    const ts2 = Math.floor(Date.UTC(2026, 11, 26, 20, 0, 0) / 1000);
    eq(periodKey({ reset_day: 27, period_tz: "utc" }, ts2), "2026-11-27", "period reset27 UTC");
    eq(periodKey({ reset_day: 27, period_tz: "local" }, ts2), "2026-12-27", "period reset27 Beijing");
    // Oracle always UTC reset (official UTC calendar month; Beijing reset
    // of v20270101.1 reverted 2027-01-01) even if stored period_tz=local;
    // non-Oracle utc servers keep UTC.
    eq(periodKey({ id: "oracle", name: "伦敦", reset_day: 1, period_tz: "local" }, ts), "2026-12-01", "oracle stored local still UTC reset");
    eq(periodKey({ id: "x1", name: "伦敦", server_type: "oracle", reset_day: 1, period_tz: "local" }, ts), "2026-12-01", "manual oracle type UTC reset");
    eq(periodKey({ id: "dd", name: "DD", reset_day: 1, period_tz: "utc" }, ts), "2026-12-01", "non-oracle utc unchanged");
  }
  // --- alive days ---
  {
    eq(aliveDays({ show_alive: true, created_manual: "2026-10-02" }, T0), 78, "alive days manual 2026-10-02 -> 78 on 2026-12-18");
    eq(aliveDays({ show_alive: false, show_alive_set: true, created_manual: "2026-10-02" }, T0), null, "alive hidden when toggle off");
    eq(aliveDays({ show_alive: false, created_manual: "2026-10-02" }, T0), 78, "legacy unset toggle defaults show");
    eq(aliveDays({ show_alive: true, created_manual: "", created: "2026-12-18" }, T0), 1, "alive day 1 on creation day");
    eq(aliveDays({ show_alive: true, created_manual: "2999-01-01" }, T0), null, "alive rejects future date");
  }

  const env = makeEnv();
  // --- setup + login ---
  {
    const noauth = await req(env, "/api/state");
    eq(noauth.status, 401, "state requires auth");
    const { r, auth } = await setupAdmin(env);
    eq(r.status, 200, "setup first password");
    ok((r.headers.get("Set-Cookie") || "").includes("HttpOnly"), "session cookie HttpOnly");
    ok((r.headers.get("Set-Cookie") || "").includes("Secure"), "session cookie Secure");
    ok((r.headers.get("Set-Cookie") || "").includes("SameSite=Lax"), "session cookie SameSite=Lax");
    const again = await req(env, "/setup", { method: "POST", body: { username: "x", password: "y", password2: "y" } });
    eq(again.status, 409, "setup blocked after password set");
    const bad = await req(env, "/login", { method: "POST", body: { username: "admin", password: "wrong" } });
    eq(bad.status, 401, "login wrong password rejected");
    const good = await req(env, "/login", { method: "POST", body: { username: "admin", password: SPECIAL_PWD } });
    eq(good.status, 200, "login special-symbol password ok");
    const home = await req(env, "/", { headers: auth });
    eq(home.status, 200, "dashboard loads authed");
    ok(home.text.includes("全部对比") && home.text.includes("设置"), "dashboard has compare + settings");
    ok(home.text.includes("homeRefreshMs = 15000") && home.text.includes("visibilityState") && home.text.includes("applyQuota"), "dashboard quota-aware visible-only polling (default 15s)");
    const settingsPage = await req(env, "/settings", { headers: auth });
    ok(settingsPage.text.includes("待绑定的 Agent") && settingsPage.text.includes("#30d158"), "settings page + apple switch");
    ok(settingsPage.text.indexOf("<h2>外观</h2>") > -1 && settingsPage.text.indexOf("<h2>外观</h2>") < settingsPage.text.indexOf("<h2>告警推送</h2>"), "settings appearance above alerts");
    // CSRF same-origin
    const csrf = await req(env, "/api/order", { method: "POST", headers: { ...auth, Origin: "https://evil.example" }, body: { order: [] } });
    eq(csrf.status, 403, "cross-origin write rejected");
    // 1MB body limit
    const big = await req(env, "/api/settings/import", { method: "POST", headers: auth, body: "x".repeat(1048577) });
    eq(big.status, 413, "1MB body limit");
    var AUTH = auth;
  }
  // --- login lockout 5/10min -> 15min ---
  {
    const env2 = makeEnv();
    await setupAdmin(env2, "correct horse");
    const ipH = { "CF-Connecting-IP": "203.0.113.9" };
    for (let i = 0; i < 5; i++) {
      await req(env2, "/login", { method: "POST", headers: ipH, body: { username: "admin", password: "bad" + i } });
    }
    const locked = await req(env2, "/login", { method: "POST", headers: ipH, body: { username: "admin", password: "correct horse" } });
    eq(locked.status, 401, "locked out after 5 fails even with right password");
    ok((locked.json?.error || "").includes("锁定"), "lockout message");
    const after = await req(env2, "/login", { method: "POST", headers: ipH, body: { username: "admin", password: "correct horse" }, now: T0 + 901 });
    eq(after.status, 200, "login works after 15min lock expires");
  }
  // --- server CRUD + duplicate ID ---
  let oracleToken, ddToken;
  {
    const c1 = await req(env, "/api/settings/servers", { method: "POST", headers: AUTH, body: { id: "oracle", name: "甲骨文-圣何塞", country: "us", quota_gb: 10000, net_mode: "tx", reset_day: 1, expire_date: "2027-10-02" } });
    eq(c1.status, 200, "create server oracle");
    oracleToken = c1.json.server.token;
    eq(c1.json.server.period_tz, "utc", "oracle defaults period_tz UTC");
    eq(c1.json.server.show_alive, true, "oracle defaults show_alive on");
    // Same account ID again = second machine on that account (Alex 2026-12-31):
    // displayed ID stays "oracle", name tells machines apart, quota inherited.
    const dup = await req(env, "/api/settings/servers", { method: "POST", headers: AUTH, body: { id: "oracle", name: "圣何塞02" } });
    eq(dup.status, 200, "same account ID creates second machine");
    eq(dup.json.server.account_id, "oracle", "second machine keeps account ID oracle");
    ok(dup.json.server.id !== "oracle", "second machine internal key differs (hidden)");
    eq(dup.json.account_count, 2, "account_count reports 2 machines");
    eq(dup.json.server.quota_gb, 10000, "second machine inherits shared account quota pool");
    const dupName = await req(env, "/api/settings/servers", { method: "POST", headers: AUTH, body: { id: "Oracle", name: "圣何塞02" } });
    eq(dupName.json.server.name, "圣何塞03", "duplicate machine name auto-increments");
    eq(dupName.json.server.account_id, "oracle", "account ID case-insensitive, keeps first spelling");
    const stAcct = await req(env, "/api/state", { headers: AUTH });
    const acctViews = stAcct.json.servers.filter((x) => x.account_id === "oracle");
    eq(acctViews.length, 3, "state lists all machines of the account");
    ok(acctViews.every((x) => x.monthly.account_count === 3), "shared quota pool count on every card");
    ok(acctViews.every((x) => x.monthly.account_quota === 10000 * 1024 ** 3), "shared pool quota is account total, not per machine");
    // ID/name editable later (Alex 2026-12-31): rename shown ID + name,
    // internal key/archive unchanged; duplicate name and bad ID rejected.
    const ren = await req(env, "/api/settings/servers/" + dup.json.server.id, { method: "PUT", headers: AUTH, body: { account_id: "oracle2", name: "大阪01" } });
    eq(ren.status, 200, "rename ID and name later");
    eq(ren.json.server.account_id, "oracle2", "shown ID renamed");
    eq(ren.json.server.id, dup.json.server.id, "internal archive key unchanged on rename");
    eq(ren.json.server.name, "大阪01", "name renamed");
    const renBack = await req(env, "/api/settings/servers/" + dup.json.server.id, { method: "PUT", headers: AUTH, body: { account_id: "ORACLE", name: "圣何塞02" } });
    eq(renBack.json.server.account_id, "oracle", "rename into existing account joins it (first spelling)");
    const dupRen = await req(env, "/api/settings/servers/" + dup.json.server.id, { method: "PUT", headers: AUTH, body: { name: "圣何塞03" } });
    eq(dupRen.status, 409, "rename to another machine name rejected");
    const badRen = await req(env, "/api/settings/servers/" + dup.json.server.id, { method: "PUT", headers: AUTH, body: { account_id: "中文 id" } });
    eq(badRen.status, 400, "rename to invalid ID rejected");
    await req(env, "/api/settings/servers/" + dup.json.server.id, { method: "DELETE", headers: AUTH });
    await req(env, "/api/settings/servers/" + dupName.json.server.id, { method: "DELETE", headers: AUTH });
    const c2 = await req(env, "/api/settings/servers", { method: "POST", headers: AUTH, body: { id: "dd", name: "DediRock", quota_gb: 2000, reset_day: 27 } });
    ddToken = c2.json.server.token;
    const badId = await req(env, "/api/settings/servers", { method: "POST", headers: AUTH, body: { id: "中文 id", name: "x" } });
    eq(badId.status, 400, "invalid server ID rejected");
    const upd = await req(env, "/api/settings/servers/oracle", { method: "PUT", headers: AUTH, body: { created_manual: "2026-10-02", throttle: { enabled: true, pct: 80, mbps: 5 }, cutoff: { enabled: true, pct: 95 } } });
    eq(upd.json.server.created_manual, "2026-10-02", "update created_manual");
    const order = await req(env, "/api/order", { method: "POST", headers: AUTH, body: { order: ["dd", "oracle"] } });
    eq(order.status, 200, "drag order saved");
    await req(env, "/api/order", { method: "POST", headers: AUTH, body: { order: ["oracle", "dd"] } });
  }
  // --- report ingestion + throttle directive ---
  {
    const noTok = await req(env, "/api/report", { method: "POST", body: agentPayload() });
    eq(noTok.status, 403, "report without token rejected");
    const r1 = await req(env, "/api/report", { method: "POST", headers: { "X-Token": oracleToken }, body: agentPayload() });
    eq(r1.status, 200, "report accepted X-Token");
    eq(r1.json.ok, true, "report response ok");
    eq(r1.json.throttle.mode, "none", "throttle none under quota");
    eq(r1.json.throttle.reset_day, 1, "throttle reset_day for agent sed parse");
    ok(typeof r1.json.throttle.period === "string", "throttle period present");
    // second report 60s later: +60MB tx, +30MB rx => speeds, monthly, history
    const r2 = await req(env, "/api/report", {
      method: "POST", headers: { "X-Token": oracleToken }, now: T0 + 60,
      body: agentPayload({ rx_total: 1030000000, tx_total: 2060000000 }),
    });
    eq(r2.status, 200, "second report accepted");
    const state = await req(env, "/api/state", { headers: AUTH, now: T0 + 60 });
    const oracle = state.json.servers.find((s) => s.id === "oracle");
    eq(oracle.online, true, "card online");
    eq(oracle.tx_speed, 1000000, "tx speed computed");
    eq(oracle.rx_speed, 500000, "rx speed computed");
    eq(oracle.monthly.used, 60000000, "monthly tx used");
    eq(oracle.alive_days, 78, "card alive days");
    eq(oracle.arch, "arm64", "card arch");
    eq(oracle.virt, "kvm", "card virt");
    eq(oracle.pings.length, 3, "card three carriers");
    ok(Array.isArray(state.json.events) && Array.isArray(state.json.pairing), "single /api/state includes events+pairing");
    ok(oracle.spark.length >= 2, "sparkline data present");
    // throttle: push used over 80% via used_offset, then report
    await req(env, "/api/settings/servers/oracle", { method: "PUT", headers: AUTH, body: { used_offset_gb: 8500 } });
    const r3 = await req(env, "/api/report", {
      method: "POST", headers: { "X-Token": oracleToken }, now: T0 + 120,
      body: agentPayload({ rx_total: 1031000000, tx_total: 2061000000 }),
    });
    eq(r3.json.throttle.mode, "limit", "throttle limit directive over 80%");
    eq(r3.json.throttle.limit_mbps, 5, "throttle limit_mbps");
    await req(env, "/api/settings/servers/oracle", { method: "PUT", headers: AUTH, body: { used_offset_gb: 9600 } });
    const r4 = await req(env, "/api/report", {
      method: "POST", headers: { "X-Token": oracleToken }, now: T0 + 180,
      body: agentPayload({ rx_total: 1032000000, tx_total: 2062000000 }),
    });
    eq(r4.json.throttle.mode, "cutoff", "cutoff directive over 95%");
    const un = await req(env, "/api/unthrottle", { method: "POST", headers: AUTH, now: T0 + 180, body: { server_id: "oracle" } });
    eq(un.status, 200, "manual unthrottle");
    const r5 = await req(env, "/api/report", {
      method: "POST", headers: { "X-Token": oracleToken }, now: T0 + 240,
      body: agentPayload({ rx_total: 1033000000, tx_total: 2063000000 }),
    });
    eq(r5.json.throttle.mode, "none", "unthrottle clears directive until reset");
    await req(env, "/api/settings/servers/oracle", { method: "PUT", headers: AUTH, body: { used_offset_gb: 0 } });
  }
  // --- pairing approve bind-existing only / reject ---
  {
    const p1 = await req(env, "/api/pair", { method: "POST", body: { agent_id: "agent-uuid-0001", hostname: "dd-host" } });
    eq(p1.json.status, "pending", "pair pending");
    const badApprove = await req(env, "/api/pairing/approve", { method: "POST", headers: AUTH, body: { agent_id: "agent-uuid-0001", server_id: "nope" } });
    eq(badApprove.status, 400, "approve to non-existing server rejected (no create-archive)");
    const approve = await req(env, "/api/pairing/approve", { method: "POST", headers: AUTH, body: { agent_id: "agent-uuid-0001", server_id: "dd" } });
    eq(approve.status, 200, "approve bind-existing");
    const p2 = await req(env, "/api/pair", { method: "POST", body: { agent_id: "agent-uuid-0001", hostname: "dd-host" } });
    eq(p2.json.status, "bound", "pair returns bound after approve");
    eq(p2.json.token, ddToken, "pair returns server token");
    await req(env, "/api/pair", { method: "POST", body: { agent_id: "agent-uuid-0002", hostname: "stranger" } });
    const reject = await req(env, "/api/pairing/reject", { method: "POST", headers: AUTH, body: { agent_id: "agent-uuid-0002" } });
    eq(reject.status, 200, "pair reject");
    const list = await req(env, "/api/pairing", { headers: AUTH });
    eq(list.json.length, 0, "pairing list empty after approve+reject");
  }
  // --- history / compare seeded ---
  {
    // Seed history directly: evening peak (Beijing 21:00 = 13:00 UTC) ping1 high for dd
    const db = env.DB.db;
    const ins = db.prepare("INSERT OR IGNORE INTO history VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const dayStart = Math.floor(Date.UTC(2026, 11, 17, 16, 0, 0) / 1000); // Beijing 2026-12-18 00:00
    for (let i = 0; i < 24; i++) {
      const ts = dayStart + i * 3600;
      const evening = i >= 20 && i < 23;
      ins.run("oracle", ts, 10 + i, 50, 20, 1000, 2000, evening ? 200 : 100, 110, 120, 0, 1, 2);
      ins.run("dd", ts, 20, 60, 30, 3000, 4000, evening ? 300 : 90, 95, 100, 5, 5, 5);
    }
    const hist = await req(env, "/api/history?id=oracle&range=24h", { headers: AUTH, now: dayStart + 24 * 3600 });
    eq(hist.status, 200, "history api");
    ok(hist.json.series.cpu.length > 0, "history cpu series bucketed");
    eq(hist.json.bucket, 60, "history 24h bucket 1min");
    ok(hist.json.stats.samples >= 24, "history samples counted");
    ok(hist.json.series.loss.length > 0, "history loss avg series");
    const hist7 = await req(env, "/api/history?id=oracle&range=7d", { headers: AUTH, now: dayStart + 24 * 3600 });
    eq(hist7.json.bucket, 600, "history 7d bucket 10min");
    const hist30 = await req(env, "/api/history?id=oracle&range=30d", { headers: AUTH, now: dayStart + 24 * 3600 });
    eq(hist30.json.bucket, 3600, "history 30d bucket 1h");
    const cmp = await req(env, "/api/compare?metric=ping1&range=24h", { headers: AUTH, now: dayStart + 24 * 3600 });
    eq(cmp.json.servers.length, 2, "compare servers");
    eq(cmp.json.ranking[0], "oracle", "compare ranking by Beijing evening peak (oracle 200 < dd 300)");
    const oracleCmp = cmp.json.servers.find((s) => s.id === "oracle");
    eq(oracleCmp.evening_avg, 200, "compare evening_avg");
    ok(oracleCmp.daytime_avg !== null && cmp.json.servers.find((x) => x.id === "dd").daytime_avg < oracleCmp.daytime_avg, "compare daytime_avg 08-18 Beijing");
    eq(cmp.json.daytime_ranking[0], "dd", "compare daytime ranking separate (dd 90 < oracle 100)");
    ok(hist.json.resources.cpu.daytime !== null && hist.json.resources.cpu.evening > hist.json.resources.cpu.daytime, "detail resource cpu daytime/evening avgs");
    eq(hist.json.resources.mem.day, 50, "detail resource mem day avg");
    eq(hist.json.resources.disk.peak, 20, "detail resource disk peak");
    eq(hist.json.resources.mem.used, 2147483648, "detail resource mem current used");
    eq(hist.json.resources.mem.total, 4000000000, "detail resource mem current total auto whole spec 4G");
    eq(oracleCmp.resources.disk.used, 10737418240, "compare resource disk current used");
    eq(oracleCmp.resources.disk.total, 53687091200, "compare resource disk current total");
    eq(oracleCmp.resources.disk.day, 20, "compare resource disk day avg");
    eq(cmp.json.servers.find((x) => x.id === "dd").resources.mem.daytime, 60, "compare resource mem daytime");
    eq(cmp.json.servers.map((x) => x.id).join(","), "oracle,dd", "compare resource order follows config, not sorted by usage");
    ok(DASHBOARD_HTML.includes("resCur") && DASHBOARD_HTML.includes("当前 ") && DASHBOARD_HTML.includes(">= 85") && DASHBOARD_HTML.includes(">= 70") && DASHBOARD_HTML.includes("#c93a2a") && DASHBOARD_HTML.includes("#d98a1f"), "resource used/total + 70 yellow 85 red bars");
    ok(DASHBOARD_HTML.includes(".resgroup { margin: 10px 0 0;") && DASHBOARD_HTML.includes("border: 1.5px solid #c9d8e6") && DASHBOARD_HTML.includes(".resgroup > .reshead") && DASHBOARD_HTML.includes(".ressrv {") && DASHBOARD_HTML.includes("border-bottom: 1px dashed #c9d8e6"), "resource groups strong separators, servers dashed");
    ok(DASHBOARD_HTML.includes("资源占用对比") && !DASHBOARD_HTML.includes("只看占比，不排名") && DASHBOARD_HTML.includes("resourceDetailCard(d)") && DASHBOARD_HTML.includes("resourceCompareCard(selServers)"), "resource compare card in detail and compare, no ranking");
    ok(DASHBOARD_HTML.includes("排名（晚高峰 20:00–23:00 平均") && DASHBOARD_HTML.includes("排名（白天 08:00–18:00 平均") && DASHBOARD_HTML.includes("白天最稳"), "compare two ranking cards with time ranges in titles");
    eq(oracleCmp.color, "#3a7cc0", "compare fixed color by order");
    ok("region_zh" in oracleCmp && "region_en" in oracleCmp, "compare servers carry region for selection sheet");
    ok(DASHBOARD_HTML.includes('class="cmpselbtn"') && DASHBOARD_HTML.includes("已选 ") && DASHBOARD_HTML.includes('id="cmpSheetWrap"') && DASHBOARD_HTML.includes("sheethandle") && DASHBOARD_HTML.includes("搜索服务器或地区") && DASHBOARD_HTML.includes("全选") && DASHBOARD_HTML.includes("清空") && DASHBOARD_HTML.includes("sheetcheck"), "compare selection bottom sheet (Apple style) present");
    ok(DASHBOARD_HTML.includes("cmp_excluded_servers") && DASHBOARD_HTML.includes("至少选 1 台") && DASHBOARD_HTML.includes("done.disabled = n < 1"), "compare selection remembered, at least one");
    {
      // Execute the selection logic: default (nothing stored) = all selected;
      // excluded list hides only those; excluding everything falls back to 1.
      const mSel = DASHBOARD_HTML.match(/var cmpExcluded = \[\];[\s\S]*?function cmpRegionText/);
      ok(!!mSel, "compare selection logic found");
      if (mSel) {
        const mk = (stored) => new Function("localStorage", mSel[0].replace(/function cmpRegionText$/, "") +
          "return { get: function () { return cmpExcluded; }, set: function (v) { cmpExcluded = v; }, sel: cmpSelectedServers };")(
          { getItem: () => stored, setItem: () => {} });
        const fake = { servers: [{ id: "a" }, { id: "b" }, { id: "c" }] };
        eq(mk(null).sel(fake).length, 3, "compare selection default all selected");
        eq(mk('["b"]').sel(fake).map((x) => x.id).join(","), "a,c", "compare selection remembered exclusions, new servers included");
        const all = mk('["a","b","c"]');
        eq(all.sel(fake).length, 1, "compare selection never empty");
      }
    }
    const cmpLoss = await req(env, "/api/compare?metric=loss&range=24h", { headers: AUTH, now: dayStart + 24 * 3600 });
    ok(cmpLoss.json.servers[0].series.length > 0, "compare loss series");
    const cmpCpu = await req(env, "/api/compare?metric=cpu&range=24h", { headers: AUTH, now: dayStart + 24 * 3600 });
    ok(cmpCpu.json.servers[0].peak !== null, "compare cpu peak");
  }
  // --- settings: alerts/appearance/password ---
  {
    const sentTo = [];
    const fakeFetch = async (url, init) => { sentTo.push(String(url)); return new Response("ok"); };
    await req(env, "/api/settings/alerts", { method: "POST", headers: AUTH, body: { enabled: true, offline_minutes: 5, traffic_thresholds: [80, 90], telegram: { bot_token: "tok", chat_id: "42" }, serverchan_sendkey: "sck", webhook_url: "https://hook.example/x" } });
    const test = await req(env, "/api/settings/alerts/test", { method: "POST", headers: AUTH, body: {}, fetchFn: fakeFetch });
    eq(test.json.channels.length, 3, "alert test all three channels");
    eq(sentTo.length, 3, "alert test actually sent 3 requests");
    const app = await req(env, "/api/settings/appearance", { method: "POST", headers: AUTH, body: { site_title: "我的服务器", bg_color: "#ddeeff" } });
    eq(app.status, 200, "appearance save");
    const badColor = await req(env, "/api/settings/appearance", { method: "POST", headers: AUTH, body: { bg_color: "red;evil" } });
    eq(badColor.status, 400, "appearance bad color rejected");
    const pwBad = await req(env, "/api/settings/password", { method: "POST", headers: AUTH, body: { current_password: "nope", new_password: "New!Pass1" } });
    eq(pwBad.status, 401, "password change wrong current rejected");
    const pw = await req(env, "/api/settings/password", { method: "POST", headers: AUTH, body: { username: "boss", current_password: SPECIAL_PWD, new_password: "New!Pass#1" } });
    eq(pw.status, 200, "password change ok");
    const relogin = await req(env, "/login", { method: "POST", body: { username: "boss", password: "New!Pass#1" } });
    eq(relogin.status, 200, "login with new username/password");
    AUTH = { Cookie: (relogin.headers.get("Set-Cookie") || "").split(";")[0] };
  }
  // --- cron alerts: offline/threshold/expiry/dedupe/prune ---
  {
    const sentTo = [];
    const fakeFetch = async (url) => { sentTo.push(String(url)); return new Response("ok"); };
    // oracle last report T0+240; run cron 10 min later => offline alert
    const c1 = await runCron(env, T0 + 240 + 601, fakeFetch);
    ok(c1.sent.some((m) => m.includes("离线告警")), "cron offline alert");
    const c2 = await runCron(env, T0 + 240 + 1200, fakeFetch);
    ok(!c2.sent.some((m) => m.includes("离线告警")), "cron offline dedupe");
    // recovery: report again then cron
    await req(env, "/api/report", { method: "POST", headers: { "X-Token": oracleToken }, now: T0 + 2000, body: agentPayload({ rx_total: 1040000000, tx_total: 2070000000 }) });
    const c3 = await runCron(env, T0 + 2060, fakeFetch);
    ok(c3.sent.some((m) => m.includes("已恢复")), "cron recovery alert");
    // traffic threshold: set offset 85% (thresholds 80/90) but unthrottle cleared; alerts independent
    await req(env, "/api/settings/servers/oracle", { method: "PUT", headers: AUTH, body: { used_offset_gb: 8500 } });
    const c4 = await runCron(env, T0 + 2120, fakeFetch);
    ok(c4.sent.some((m) => m.includes("流量告警")), "cron traffic threshold alert");
    const c5 = await runCron(env, T0 + 2180, fakeFetch);
    ok(!c5.sent.some((m) => m.includes("流量告警")), "cron traffic dedupe per period+threshold");
    await req(env, "/api/settings/servers/oracle", { method: "PUT", headers: AUTH, body: { used_offset_gb: 0 } });
    // expiry: dd expires in 3 days from T0 (Beijing 2026-12-18)
    await req(env, "/api/settings/servers/dd", { method: "PUT", headers: AUTH, body: { expire_date: "2026-12-21" } });
    const c6 = await runCron(env, T0 + 2240, fakeFetch);
    ok(c6.sent.some((m) => m.includes("即将到期")), "cron expiry alert");
    // prune: old history row removed
    env.DB.db.prepare("INSERT OR IGNORE INTO history (server_id, ts) VALUES (?, ?)").run("oracle", T0 - 40 * 86400);
    await runCron(env, T0 + 2300, fakeFetch);
    const old = env.DB.db.prepare("SELECT COUNT(*) AS c FROM history WHERE ts < ?").get(T0 - 35 * 86400);
    eq(old.c, 0, "cron prunes history >35d");
  }
  // --- export/import roundtrip + old config import (scrypt reset) ---
  {
    const exp = await req(env, "/api/settings/export?history=1", { headers: AUTH });
    eq(exp.json.format, "vps-panel-cf", "export format");
    eq(exp.json.servers.length, 2, "export servers");
    ok(exp.json.history.length > 0, "export history when requested");
    const env3 = makeEnv();
    const { auth: auth3 } = await setupAdmin(env3, "temp!pass");
    const imp = await req(env3, "/api/settings/import", { method: "POST", headers: auth3, body: exp.json });
    eq(imp.json.servers, 2, "import roundtrip servers");
    ok(imp.json.history > 0, "import roundtrip history");
    eq(imp.json.must_reset_password, false, "pbkdf2 export imports without reset");
    eq(imp.json.login_preserved, true, "import preserves existing login");
    const login3 = await req(env3, "/login", { method: "POST", body: { username: "admin", password: "temp!pass" } });
    eq(login3.status, 200, "current password still works after import");
    const login3b = await req(env3, "/login", { method: "POST", body: { username: "boss", password: "New!Pass#1" } });
    eq(login3b.status, 401, "imported credentials ignored when login exists");
    // old panel config.json with scrypt hash
    const env4 = makeEnv();
    const { auth: auth4 } = await setupAdmin(env4, "temp!pass");
    const oldCfg = {
      dashboard_user: "admin", dashboard_password: "scrypt$c2FsdA==$aGFzaA==",
      site_title: "Boss j的服务器", bg_color: "#eef1f4",
      alerts: { enabled: true, telegram: { bot_token: "t", chat_id: "1" } },
      servers: [{ id: "cc", name: "CC", token: "oldtoken123", quota_gb: 1000, reset_day: 28, net_mode: "both", period_tz: "local" }],
    };
    const imp4 = await req(env4, "/api/settings/import", { method: "POST", headers: auth4, body: { config: oldCfg, history: [{ server_id: "cc", ts: T0, cpu_pct: 5 }] } });
    eq(imp4.json.must_reset_password, false, "old scrypt import does not force reset when login exists");
    eq(imp4.json.login_preserved, true, "old scrypt import preserves current login");
    eq(imp4.json.servers, 1, "old config servers imported");
    const login4 = await req(env4, "/login", { method: "POST", body: { username: "admin", password: "temp!pass" } });
    eq(login4.status, 200, "current password works after scrypt import (no lockout)");
    const stillAuthed4 = await req(env4, "/api/settings", { headers: auth4 });
    eq(stillAuthed4.status, 200, "session stays logged in after scrypt import");
    eq(stillAuthed4.json.dashboard_user, "admin", "username unchanged after scrypt import");
    const reset = await req(env4, "/setup", { method: "POST", body: { username: "admin", password: "Fresh!Pass9", password2: "Fresh!Pass9" } });
    eq(reset.status, 409, "setup stays closed after preserved-login import");
    // agent token from old config still reports (agent unchanged)
    const rep = await req(env4, "/api/report", { method: "POST", headers: { "X-Token": "oldtoken123" }, body: agentPayload() });
    eq(rep.status, 200, "old agent token still works after import");
    // delete server
    const del = await req(env4, "/api/settings/servers/cc", { method: "DELETE", headers: auth4 });
    eq(del.status, 200, "delete server");
  }
  // --- audit fixes: XSS numeric sanitize + import validation ---
  {
    const env5 = makeEnv();
    const { auth: auth5 } = await setupAdmin(env5, "Audit!Pass1");
    const bad = { format: "vps-panel-cf", servers: [
      { id: "bad id<script>", name: "X", token: "t1" },
      { id: "good1", name: "G", token: "tok-good", flag: "<svg onload=1>", net_mode: "evil", quota_gb: "9" },
    ], settings: {} };
    const imp5 = await req(env5, "/api/settings/import", { method: "POST", headers: auth5, body: bad });
    eq(imp5.json.servers, 1, "import skips invalid server id");
    const rep5 = await req(env5, "/api/report", { method: "POST", headers: { "X-Token": "tok-good" }, body: { ...agentPayload(), cores: "<svg onload=1>", tcp: "<b>9</b>" } });
    eq(rep5.status, 200, "report with evil cores accepted");
    const st5 = await req(env5, "/api/state", { headers: auth5 });
    const g = (st5.json.servers || []).find((s) => s.id === "good1") || {};
    eq(typeof g.cores, "number", "cores numeric in state (no XSS passthrough)");
    eq(typeof g.tcp, "number", "tcp numeric in state");
    ok(!String(g.flag || "").includes("<"), "imported flag stripped of html");
    eq(g.monthly?.mode, "tx", "imported net_mode whitelist");
  }
  // --- audit fixes: expiry thresholds + notify failure ---
  {
    const env6 = makeEnv();
    const { auth: auth6 } = await setupAdmin(env6, "Audit!Pass2");
    await req(env6, "/api/settings/servers", { method: "POST", headers: auth6, body: { id: "exp1", name: "Exp", expire_date: "2026-12-25" } });
    await req(env6, "/api/settings/alerts", { method: "POST", headers: auth6, body: { enabled: true, webhook_url: "https://hook.example/x" } });
    const okFetch = async () => new Response("ok");
    const d7 = await runCron(env6, T0, okFetch); // 7 days left
    ok(d7.sent.some((m) => m.includes("只剩 7 天")), "expiry 7d alert");
    const d3 = await runCron(env6, T0 + 4 * 86400, okFetch); // 3 days left
    ok(d3.sent.some((m) => m.includes("只剩 3 天")), "expiry 3d alert after 7d (not swallowed)");
    const d0 = await runCron(env6, T0 + 7 * 86400, okFetch);
    ok(d0.sent.some((m) => m.includes("今天")), "expiry 0d alert");
    // notify failure: test endpoint reports failure, cron alert not marked sent
    const failFetch = async () => new Response("no", { status: 500 });
    const tf = await req(env6, "/api/settings/alerts/test", { method: "POST", headers: auth6, body: {}, fetchFn: failFetch });
    eq(tf.json.ok, false, "alert test failure reported honestly");
    eq(tf.json.failed.length, 1, "alert test failed channel named");
    await req(env6, "/api/settings/servers", { method: "POST", headers: auth6, body: { id: "exp2", name: "Exp2", expire_date: "2026-12-25" } });
    const f1 = await runCron(env6, T0, failFetch);
    ok(!f1.sent.some((m) => m.includes("Exp2")), "failed alert not counted sent");
    const f2 = await runCron(env6, T0 + 300, okFetch);
    ok(f2.sent.some((m) => m.includes("Exp2")), "failed alert retried next cron");
  }

  // --- gap fixes: agent self-update / cron 2min / race / atomic import /
  //     export completeness (SLA+events+dedup) / paging / switch drag ---
  {
    const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
    ok(toml.includes('crons = ["*/2 * * * *"]'), "cron every 2 minutes (offline alert latency)");
    const env7 = makeEnv();
    const { auth: auth7 } = await setupAdmin(env7, "Gap!Pass1");
    const c = await req(env7, "/api/settings/servers", { method: "POST", headers: auth7, body: { id: "s1", name: "S1" } });
    const tok = c.json.server.token;
    // old agent (different sha) is offered the update, exact old-panel shape
    const repOld = await req(env7, "/api/report", { method: "POST", headers: { "X-Token": tok }, body: agentPayload({ agent_sha: "0".repeat(64) }) });
    eq(repOld.json.update.agent_url, "/dl/agent.sh", "update offered with /dl/agent.sh url");
    eq(repOld.json.update.agent_sha, await agentSha(), "update sha is embedded agent sha");
    // download requires agent token; content sha matches the offered sha
    const dlNo = await req(env7, "/dl/agent.sh");
    eq(dlNo.status, 403, "agent download without token rejected");
    const dlBad = await req(env7, "/dl/agent.sh", { headers: { "X-Agent-Token": "wrong" } });
    eq(dlBad.status, 403, "agent download wrong token rejected");
    const dl = await req(env7, "/dl/agent.sh", { headers: { "X-Agent-Token": tok } });
    eq(dl.status, 200, "agent download with token ok");
    eq(createHash("sha256").update(dl.text).digest("hex"), repOld.json.update.agent_sha, "downloaded agent.sh sha256 matches offered sha");
    eq(dl.text, AGENT_SH, "downloaded content is embedded agent.sh");
    ok(dl.text.includes("check_update"), "embedded agent has self-update logic");
    // current agent: no update offered
    const repCur = await req(env7, "/api/report", { method: "POST", headers: { "X-Token": tok }, now: T0 + 60, body: agentPayload({ agent_sha: await agentSha(), rx_total: 1001000000, tx_total: 2001000000 }) });
    eq(Object.keys(repCur.json.update).length, 0, "no update offered when agent current");
    const st7 = await req(env7, "/api/state", { headers: auth7, now: T0 + 60 });
    eq(st7.json.servers[0].agent_latest_sha, await agentSha(), "state exposes agent_latest_sha");
    ok(st7.json.servers[0].sla_pct > 0, "SLA pct computed from reports");
    // switch drag + narrow header CSS present in pages
    const sp7 = await req(env7, "/settings", { headers: auth7 });
    ok(sp7.text.includes("setPointerCapture") && sp7.text.includes("pointerdown"), "settings switch knob draggable");
    const home7 = await req(env7, "/", { headers: auth7 });
    ok(!home7.text.includes("h1::after") && home7.text.includes("gearbtn"), "header old layout + gear, no wrap CSS");
    ok(home7.text.indexOf("gearbtn") < home7.text.indexOf("sortBtn") && home7.text.indexOf("sortBtn") < home7.text.indexOf("cmpBtn"), "gear far right (float order)");
    ok(!home7.text.includes("logoutBtn") && !home7.text.includes("footbtn"), "no logout/footer buttons on home");
    ok(home7.text.includes("activePointerCount > 1") && home7.text.includes("cancelSortGesture") && home7.text.includes("gesturestart"), "pinch/multi-touch cancels long-press sort and drag");
    ok(home7.text.includes('id="sortExit"') && home7.text.includes("退出排序"), "sort mode has explicit exit button");
    ok(home7.text.includes('e.target.closest(".card, button, a")') && home7.text.includes("setEdit(false)"), "tap outside cards exits sort mode");
    ok(home7.text.includes("touch-action: pinch-zoom"), "cards allow pinch zoom while sorting");
    ok(home7.text.includes("dragTapExit") && home7.text.includes("点任意卡片退出"), "tap any card exits sort mode (drag still sorts)");
    ok(home7.text.includes("suppressCardClickUntil = Date.now() + 400") && home7.text.includes("Date.now() < suppressCardClickUntil"), "tap-exit click suppressed, does not open detail");
    ok(home7.text.includes("}, 550);"), "sort mode only via 550ms long-press");
    ok(sp7.text.includes("退出登录") && sp7.text.includes("function logout"), "logout inside settings");
    ok(sp7.text.includes("edgeSwipe") && sp7.text.includes("cubic-bezier(.32,.72,.35,1)") && sp7.text.includes("0.55"), "settings swipe-back animation");
    ok(sp7.text.includes("‹ 返回"), "settings back button");

    // cron at 2-minute cadence: offline once, dedupe, recovery once
    await req(env7, "/api/settings/alerts", { method: "POST", headers: auth7, body: { enabled: true, offline_minutes: 5, webhook_url: "https://hook.example/x" } });
    const sent7 = [];
    const ff7 = async (u, init) => { sent7.push(JSON.parse(init.body).text); return new Response("ok"); };
    await runCron(env7, T0 + 60 + 301, ff7);            // first 2-min tick past threshold
    await runCron(env7, T0 + 60 + 301 + 120, ff7);      // next tick: dedupe
    await runCron(env7, T0 + 60 + 301 + 240, ff7);
    eq(sent7.filter((m) => m.includes("离线告警")).length, 1, "offline alert once at 2min cadence");
    await req(env7, "/api/report", { method: "POST", headers: { "X-Token": tok }, now: T0 + 900, body: agentPayload({ rx_total: 1002000000, tx_total: 2002000000 }) });
    await runCron(env7, T0 + 960, ff7);
    await runCron(env7, T0 + 1080, ff7);
    eq(sent7.filter((m) => m.includes("已恢复")).length, 1, "recovery alert once at 2min cadence");

    // a dedup row that persists (traffic threshold style key)
    env7.DB.db.prepare("INSERT OR IGNORE INTO sent_alerts (key, ts) VALUES (?, ?)").run("traffic:s1:2026-12-01:80", T0);
    // export completeness: SLA reports + events + alert dedup + state
    const exp7 = await req(env7, "/api/settings/export?history=1", { headers: auth7, now: T0 + 1080 });
    eq(exp7.json.version, 2, "export v2");
    ok(JSON.parse(exp7.json.state[0].payload)._sla_mask !== undefined, "export includes SLA mask in state (no per-minute reports rows)");
    ok(exp7.json.events.length > 0, "export includes events");
    ok(exp7.json.sent_alerts.length > 0, "export includes alert dedup state");
    ok(exp7.json.state.length === 1, "export includes server state");
    const env8 = makeEnv();
    const { auth: auth8 } = await setupAdmin(env8, "temp!pass");
    const imp8 = await req(env8, "/api/settings/import", { method: "POST", headers: auth8, body: exp7.json, now: T0 + 1080 });
    eq(imp8.json.ok, true, "full export imports");
    ok(imp8.json.events > 0 && imp8.json.sent_alerts > 0, "import restores events/dedup counts (SLA mask rides in state)");
    eq(imp8.json.login_preserved, true, "full export import preserves existing login");
    const login8 = await req(env8, "/login", { method: "POST", body: { username: "admin", password: "temp!pass" } });
    eq(login8.status, 200, "preserved password logs in after full import");
    const auth8b = { Cookie: (login8.headers.get("Set-Cookie") || "").split(";")[0] };
    const st8 = await req(env8, "/api/state", { headers: auth8b, now: T0 + 1080 });
    ok(st8.json.servers[0].sla_pct > 0, "SLA survives export/import (not zeroed)");
    ok(st8.json.events.length > 0, "events survive export/import");
    // dedup restored: go offline again past threshold, but first re-arm by
    // checking the restored sent_alerts row exists for a traffic/expiry key
    const dedupRows = env8.DB.db.prepare("SELECT COUNT(*) AS c FROM sent_alerts").get();
    ok(dedupRows.c > 0, "alert dedup rows restored");

    // export paging + chunk import
    for (let i = 0; i < 5; i++) {
      env7.DB.db.prepare("INSERT OR IGNORE INTO history (server_id, ts, cpu_pct) VALUES (?, ?, ?)").run("s1", T0 - 10000 + i * 60, i);
    }
    const page1 = await req(env7, "/api/settings/export?history=1&limit=2&offset=0", { headers: auth7 });
    eq(page1.json.history.length, 2, "export page 1 limited");
    ok(page1.json.history_next_offset === 2 && page1.json.history_total >= 5, "export paging next_offset/total");
    const page2 = await req(env7, "/api/settings/export?history=1&limit=2&offset=2&aux=0", { headers: auth7 });
    eq(page2.json.history.length, 2, "export page 2");
    ok(page2.json.events === undefined, "export aux=0 skips aux on later pages");
    const env9 = makeEnv();
    const { auth: auth9 } = await setupAdmin(env9, "temp!pass");
    const chunkImp = await req(env9, "/api/settings/import", { method: "POST", headers: auth9, body: { chunk: true, history: page1.json.history, reports: page1.json.reports } });
    eq(chunkImp.json.history, 2, "chunk import history appends");
    const chunkImp2 = await req(env9, "/api/settings/import", { method: "POST", headers: auth9, body: { chunk: true, history: page1.json.history } });
    eq(chunkImp2.json.history, 2, "chunk re-import idempotent (ignore dup)");
    const histRows9 = env9.DB.db.prepare("SELECT COUNT(*) AS c FROM history").get();
    eq(histRows9.c, 2, "chunk re-import does not duplicate rows");

    // atomic import: invalid row anywhere -> nothing written
    const before = await req(env7, "/api/settings", { headers: auth7 });
    const badImp = await req(env7, "/api/settings/import", { method: "POST", headers: auth7, body: {
      format: "vps-panel-cf", settings: {},
      servers: [{ id: "new1", name: "New", token: "tok-new" }],
      monthly: [{ server_id: "new1", period: "not-a-date", rx_bytes: 1, tx_bytes: 2 }],
    } });
    eq(badImp.status, 400, "invalid import rejected");
    const after = await req(env7, "/api/settings", { headers: auth7 });
    eq(after.json.servers.map((x) => x.id).join(","), before.json.servers.map((x) => x.id).join(","), "failed import leaves servers untouched");
    const dupImp = await req(env7, "/api/settings/import", { method: "POST", headers: auth7, body: {
      format: "vps-panel-cf", settings: {},
      servers: [{ id: "x1", name: "A", token: "t1" }, { id: "x1", name: "B", token: "t2" }],
    } });
    eq(dupImp.status, 400, "duplicate IDs inside import rejected");
    const after2 = await req(env7, "/api/settings", { headers: auth7 });
    eq(after2.json.servers.length, before.json.servers.length, "duplicate-ID import leaves data untouched");

    // duplicate-ID race: concurrent creates, exactly one wins, token intact
    const env10 = makeEnv();
    const { auth: auth10 } = await setupAdmin(env10, "Race!Pass1");
    const [rA, rB] = await Promise.all([
      req(env10, "/api/settings/servers", { method: "POST", headers: auth10, body: { id: "race", name: "A" } }),
      req(env10, "/api/settings/servers", { method: "POST", headers: auth10, body: { id: "race", name: "B" } }),
    ]);
    eq([rA.status, rB.status].sort().join(","), "200,200", "concurrent same-ID create: two machines on one account");
    const raceList = await req(env10, "/api/settings", { headers: auth10 });
    eq(raceList.json.servers.filter((x) => (x.account_id || x.id) === "race").length, 2, "race leaves two archives, same account ID");
    ok(raceList.json.servers[0].token !== raceList.json.servers[1].token, "each machine keeps its own token");
  }
  // --- chunked >1MB import: existing login preserved, session stays valid ---
  {
    const env11 = makeEnv();
    const { auth: auth11 } = await setupAdmin(env11, "First!Pass1");
    // Build a >1MB old-panel import exactly like the settings UI splits it:
    // base (config, no history/reports) first, then 500-row chunks.
    const hist = [], reps = [];
    for (let i = 0; i < 6000; i++) hist.push({ server_id: "dd", ts: T0 - i * 60, cpu_pct: 1.5, mem_pct: 2.5, disk_pct: 3.5, rx_speed: 100, tx_speed: 200, ping1: 10, ping2: 11, ping3: 12, loss1: 0, loss2: 0, loss3: 0 });
    for (let i = 0; i < 2000; i++) reps.push({ server_id: "dd", ts: T0 - i * 60, rx_total: i, tx_total: i * 2 });
    const bigImport = {
      config: { dashboard_user: "olduser", dashboard_password: "scrypt$c2FsdA==$aGFzaA==", site_title: "Boss j的服务器",
        servers: [{ id: "dd", name: "DD", token: "tok-dd" }] },
      history: hist, reports: reps,
    };
    ok(JSON.stringify(bigImport).length > 1048576, "chunked-import fixture is >1MB");
    const base = { ...bigImport, history: undefined, reports: undefined, replace_aux: true };
    const baseRes = await req(env11, "/api/settings/import", { method: "POST", headers: auth11, body: base });
    eq(baseRes.status, 200, "chunked import base ok");
    eq(baseRes.json.must_reset_password, false, "chunked import base does not flag scrypt reset");
    eq(baseRes.json.login_preserved, true, "chunked import base preserves login");
    // Original session must keep working for every chunk (no username
    // change, no cookie swap needed) and the password must be untouched.
    let authNow = auth11, chunkFails = 0, histImported = 0, repsImported = 0;
    for (let i = 0; i < hist.length; i += 500) {
      const r = await req(env11, "/api/settings/import", { method: "POST", headers: authNow, body: { chunk: true, history: hist.slice(i, i + 500) } });
      if (r.status !== 200) chunkFails++; else histImported += r.json.history;
    }
    for (let i = 0; i < reps.length; i += 500) {
      const r = await req(env11, "/api/settings/import", { method: "POST", headers: authNow, body: { chunk: true, reports: reps.slice(i, i + 500) } });
      if (r.status !== 200) chunkFails++; else repsImported += r.json.reports;
    }
    eq(chunkFails, 0, "all history/reports chunks succeed with re-issued session");
    eq(histImported, 6000, "chunked import history rows all in");
    eq(repsImported, 2000, "chunked import SLA rows all in");
    const afterImp = await req(env11, "/api/settings", { headers: auth11 });
    eq(afterImp.status, 200, "original session still logged in after large chunked import");
    eq(afterImp.json.dashboard_user, "admin", "username unchanged after large import");
    const relogin11 = await req(env11, "/login", { method: "POST", body: { username: "admin", password: "First!Pass1" } });
    eq(relogin11.status, 200, "password unchanged after large import");
    const oldLogin11 = await req(env11, "/login", { method: "POST", body: { username: "olduser", password: "First!Pass1" } });
    eq(oldLogin11.status, 401, "imported username not adopted");
    // Small (single-shot) old-config import: same session continuity.
    const env12 = makeEnv();
    const { auth: auth12 } = await setupAdmin(env12, "First!Pass1");
    const small = await req(env12, "/api/settings/import", { method: "POST", headers: auth12, body: {
      config: { dashboard_user: "olduser", dashboard_password: "scrypt$c2FsdA==$aGFzaA==",
        servers: [{ id: "cc", name: "CC", token: "tok-cc" }] },
      history: [{ server_id: "cc", ts: T0, cpu_pct: 5 }],
    } });
    eq(small.status, 200, "small import ok");
    eq(small.json.login_preserved, true, "small import preserves login");
    eq(small.json.must_reset_password, false, "small scrypt import no reset when login exists");
    const reload12 = await req(env12, "/api/settings", { headers: auth12 });
    eq(reload12.status, 200, "original session works right after small import");
    eq(reload12.json.dashboard_user, "admin", "small import username unchanged");
    eq(reload12.json.servers.length, 1, "small import server present after reload");
    // No usable login yet: imported credentials are adopted; scrypt still
    // forces /setup, PBKDF2 logs in directly.
    const envNoLogin = makeEnv();
    const impNoLogin = await importData(envNoLogin.DB, { config: { dashboard_user: "olduser", dashboard_password: "scrypt$c2FsdA==$aGFzaA==", servers: [{ id: "dd", name: "DD", token: "tok-dd" }] } }, T0);
    eq(impNoLogin.must_reset_password, true, "no-login scrypt import still forces setup reset");
    eq(impNoLogin.login_preserved, false, "no-login import does not claim preserved login");
    const blockedNoLogin = await req(envNoLogin, "/login", { method: "POST", body: { username: "olduser", password: "whatever" } });
    eq(blockedNoLogin.status, 401, "no-login scrypt import login blocked until setup");
    const setupNoLogin = await req(envNoLogin, "/setup", { method: "POST", body: { username: "olduser", password: "Fresh!Pass9", password2: "Fresh!Pass9" } });
    eq(setupNoLogin.status, 200, "setup works after no-login scrypt import");
    const envPbkdf2 = makeEnv();
    const impPbkdf2 = await importData(envPbkdf2.DB, { format: "vps-panel-cf", settings: { dashboard_user: "boss", dashboard_password: await hashPassword("Boss!Pass1") }, servers: [{ id: "dd", name: "DD", token: "tok-dd" }] }, T0);
    eq(impPbkdf2.must_reset_password, false, "no-login pbkdf2 import needs no reset");
    const loginPbkdf2 = await req(envPbkdf2, "/login", { method: "POST", body: { username: "boss", password: "Boss!Pass1" } });
    eq(loginPbkdf2.status, 200, "no-login pbkdf2 imported password works");
    // Import UI feedback lives next to the button (top-of-page msg was
    // invisible at the bottom card -> looked like "click does nothing").
    ok(SETTINGS_HTML.includes('id="import_msg"') && SETTINGS_HTML.includes('id="import_btn"'), "import status element next to button");
    ok(SETTINGS_HTML.includes("正在导入，请稍等") && SETTINGS_HTML.includes("导入失败："), "import shows immediate + failure feedback");
    ok(SETTINGS_HTML.includes("不是完整的 JSON"), "import parse error is friendly Chinese");
    ok(SETTINGS_HTML.includes('id="import_file"') && SETTINGS_HTML.includes('type="file"') && SETTINGS_HTML.includes('accept=".json,application/json"'), "settings has .json file picker for import");
    ok(SETTINGS_HTML.includes("选取文件导入") && SETTINGS_HTML.includes("async function importFile") && SETTINGS_HTML.includes("file.text()"), "file import reads selected file");
    ok(SETTINGS_HTML.includes("await importBackup(raw,file.name)"), "file import reuses chunked import flow");
    ok(SETTINGS_HTML.includes("粘贴导入"), "paste import remains alongside file import");
    ok(SETTINGS_HTML.includes("登录账号保持不变"), "import completion message says login unchanged");
    ok(SETTINGS_HTML.includes('var fname="vps-panel-cf-备份-"'), "export filename includes 备份");
    ok(/^v\d{8}\.\d+$/.test(VERSION) && readFileSync(new URL("../README.md", import.meta.url), "utf8").includes(VERSION), "VERSION format ok and README title matches VERSION", VERSION);
    ok(DASHBOARD_HTML.includes("version-footer") && DASHBOARD_HTML.includes("__VERSION__"), "home footer has version placeholder");
    ok(SETTINGS_HTML.includes("version-footer") && SETTINGS_HTML.includes("__VERSION__"), "settings footer has version placeholder");
    const envVer = makeEnv();
    const { auth: authVer } = await setupAdmin(envVer, "VerPass1!");
    const homeVer = await req(envVer, "/", { headers: authVer });
    const settingsVer = await req(envVer, "/settings", { headers: authVer });
    ok(homeVer.text.includes("Vps Panel CF " + VERSION) && !homeVer.text.includes("__VERSION__"), "rendered home footer shows version");
    ok(settingsVer.text.includes("Vps Panel CF " + VERSION) && !settingsVer.text.includes("__VERSION__"), "rendered settings footer shows version");
  }
  // --- alert messages carry panel-title prefix ---
  {
    const sentBodies = [];
    const capFetch = async (url, init) => { sentBodies.push(String(init?.body || "")); return new Response("ok"); };
    const st = { site_title: "Boss j的服务器", alerts: JSON.stringify({ enabled: true, telegram: { bot_token: "t", chat_id: "1" }, webhook_url: "https://hook.example/x" }) };
    await notify(st, "🔴 离线告警：DD 已离线", capFetch);
    ok(sentBodies.length === 2 && sentBodies.every((b) => decodeURIComponent(b.replace(/\+/g, " ")).includes("[Boss j的服务器cf]")), "notify prefixes panel title on all channels", sentBodies.join(" | ").slice(0, 200));
    sentBodies.length = 0;
    await notify({ ...st, site_title: "另一个面板" }, "测试", capFetch);
    ok(sentBodies.every((b) => decodeURIComponent(b.replace(/\+/g, " ")).includes("[另一个面板]")), "notify prefix follows settings title");
    sentBodies.length = 0;
    await notify(st, "[Boss j的服务器] 已带前缀", capFetch);
    ok(!decodeURIComponent(sentBodies[0].replace(/\+/g, " ")).includes("[Boss j的服务器] [Boss j的服务器]"), "notify does not double-prefix");
  }
  // --- appearance: bg color save/apply/persist, wins over dark mode ---
  {
    const env13 = makeEnv();
    const { auth: auth13 } = await setupAdmin(env13, "First!Pass1");
    const home0 = await req(env13, "/", { headers: auth13 });
    ok(!home0.text.includes('<body style="background:'), "no inline bg before user sets color (dark mode intact)");
    const save = await req(env13, "/api/settings/appearance", { method: "POST", headers: auth13, body: { site_title: "Boss j的服务器", bg_color: "#ffcc00" } });
    eq(save.status, 200, "appearance save ok");
    const home1 = await req(env13, "/", { headers: auth13 });
    ok(home1.text.includes("--panel-bg:#ffcc00") && !home1.text.includes('<body style="background:'), "home custom bg via theme var, no inline body bg (no mixed theme)");
    const set1 = await req(env13, "/settings", { headers: auth13 });
    ok(set1.text.includes("--panel-bg:#ffcc00") && !set1.text.includes('<body style="background:'), "settings custom bg via theme var, no inline body bg");
    const api13 = await req(env13, "/api/settings", { headers: auth13 });
    eq(api13.json.bg_color, "#ffcc00", "bg color persists after reload");
    ok(SETTINGS_HTML.includes("appearance_msg") && SETTINGS_HTML.includes("previewBg(this.value)") && SETTINGS_HTML.includes("effBg"), "appearance live preview + local feedback");
    const badColor = await req(env13, "/api/settings/appearance", { method: "POST", headers: auth13, body: { bg_color: "red" } });
    eq(badColor.status, 400, "invalid bg color rejected");
  }
  // --- save feedback toast + password-change session continuity ---
  {
    ok(SETTINGS_HTML.includes('id="toast"') && SETTINGS_HTML.includes("toast.className=\"show\""), "settings toast feedback element + show logic");
    for (const fn of ["createServer", "saveServer", "rotateToken", "deleteServer", "saveAlerts", "testAlerts", "saveAppearance", "savePassword", "exportBackup", "importBackup", "approvePair", "rejectPair"]) {
      ok(SETTINGS_HTML.includes("function " + fn) || SETTINGS_HTML.includes("async function " + fn), "settings action present: " + fn);
    }
    const env14 = makeEnv();
    const { auth: auth14 } = await setupAdmin(env14, "First!Pass1");
    const pw = await req(env14, "/api/settings/password", { method: "POST", headers: auth14, body: { username: "admin", current_password: "First!Pass1", new_password: "Second!Pass2" } });
    eq(pw.status, 200, "password change ok");
    const pwCookie = (pw.headers.get("Set-Cookie") || "").split(";")[0];
    ok(pwCookie.startsWith("vps_session="), "password change re-issues session cookie");
    const still = await req(env14, "/api/settings", { headers: { Cookie: pwCookie } });
    eq(still.status, 200, "session survives password change (no silent kick to login)");
    const kicked = await req(env14, "/api/settings", { headers: auth14 });
    eq(kicked.status, 401, "old session cookie dead after password change");
    const noChan = await req(env14, "/api/settings/alerts/test", { method: "POST", headers: { Cookie: pwCookie }, body: {} });
    eq(noChan.status, 400, "alert test with no channels is an error, not fake success");
    ok(String(noChan.json.error || "").includes("还没配置"), "alert test no-channel error text");
  }
  // --- export filename: vps-panel-cf-备份-YYYYMMDD-HHmmss.json (Beijing) ---
  {
    ok(SETTINGS_HTML.includes('"vps-panel-cf-备份-"') && SETTINGS_HTML.includes("Date.now()+8*3600*1000"), "export filename uses Beijing timestamp");
    ok(!SETTINGS_HTML.includes("vps-panel-cf-backup.json"), "old fixed export filename gone");
    // execute the filename expression extracted from the page script
    const m = SETTINGS_HTML.match(/var bj=new Date\(Date\.now\(\)\+8\*3600\*1000\)[\s\S]*?var fname=([^;]+);/);
    ok(!!m, "export filename expression found");
    if (m) {
      const fixed = new Date(Date.UTC(2026, 11, 18, 15, 38, 5)); // 23:38:05 Beijing
      const fname = new Function("Date", "var bj=new Date(Date.now()+8*3600*1000),p2=function(n){return String(n).padStart(2,\"0\");};return " + m[1] + ";")(
        class extends Date { static now() { return fixed.getTime(); } });
      eq(fname, "vps-panel-cf-备份-20261218-233805.json", "export filename format vps-panel-cf-备份-YYYYMMDD-HHmmss.json");
    }
  }

  // --- add-server flow: public install script + pairing security ---
  {
    const env15 = makeEnv();
    const { auth: auth15 } = await setupAdmin(env15, "Install!Pass1");
    const created = await req(env15, "/api/settings/servers", { method: "POST", headers: auth15, body: { id: "newbox", name: "新机器", quota_gb: 1000 } });
    const secretToken = created.json.server.token;
    // public install script: no auth, no secrets, empty TOKEN, embedded agent
    const inst = await req(env15, "/dl/install-agent.sh");
    eq(inst.status, 200, "install script public without auth");
    ok(inst.text.startsWith("#!/usr/bin/env bash"), "install script is bash");
    ok(!inst.text.includes(secretToken), "install script contains no server token");
    ok(!inst.text.includes("Install!Pass1"), "install script contains no panel password");
    ok(/^TOKEN=$/m.test(inst.text), "install script writes TOKEN= empty");
    ok(inst.text.includes('PANEL_URL=$PANEL_URL') && inst.text.includes("${1:-}"), "install script takes panel URL arg");
    ok(inst.text.includes('DEST="/opt/vps-agent"') && inst.text.includes("$DEST/agent.sh") && inst.text.includes("vps-agent.service") && inst.text.includes("systemctl restart vps-agent"), "install script installs agent + systemd service");
    const a = inst.text.indexOf("<<'VPS_AGENT_SH_EOF'\n") + 21;
    const b = inst.text.indexOf("\nVPS_AGENT_SH_EOF");
    eq(inst.text.slice(a, b + 1), AGENT_SH, "install script embeds exact agent.sh");
    // settings UI: install card, origin command, copy, no token display
    ok(SETTINGS_HTML.includes('id="install_card"') && SETTINGS_HTML.includes('id="install_cmd"') && SETTINGS_HTML.includes('id="install_copy"'), "settings has install card + copy button");
    ok(SETTINGS_HTML.includes("location.origin") && SETTINGS_HTML.includes("/dl/install-agent.sh | bash -s -- "), "install command auto-fills panel origin");
    ok(SETTINGS_HTML.includes("showInstall(d.server.id,d.server.name)"), "create server shows install card");
    ok(!SETTINGS_HTML.includes("esc(s.token"), "settings no longer displays server token");
    ok(SETTINGS_HTML.includes("pairTime(p.first_ts)") && SETTINGS_HTML.includes("申请于"), "pairing list shows hostname/IP/time");
    // new pairing request pushes alert once; repeat poll does not re-alert
    const pushes = [];
    const fakeFetch = async (url, init) => { pushes.push(String(init?.body || "")); return new Response("ok"); };
    await req(env15, "/api/settings/alerts", { method: "POST", headers: auth15, body: { enabled: true, telegram: { bot_token: "tok", chat_id: "42" } } });
    const pair1 = await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.50" }, body: { agent_id: "agent-newbox-01", hostname: "newbox-host" }, fetchFn: fakeFetch });
    eq(pair1.json.status, "pending", "new agent pairing pending");
    ok(!("token" in pair1.json), "pending pairing returns no token");
    eq(pushes.length, 1, "new pairing request pushes one alert");
    ok(decodeURIComponent(pushes[0]).includes("newbox-host") && decodeURIComponent(pushes[0]).includes("203.0.113.50"), "pairing alert has hostname + IP");
    await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.50" }, body: { agent_id: "agent-newbox-01", hostname: "newbox-host" }, now: T0 + 60, fetchFn: fakeFetch });
    eq(pushes.length, 1, "repeat pairing poll does not re-alert");
    // token only to the approved agent_id; another agent_id gets nothing
    const stranger = await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.51" }, body: { agent_id: "agent-stranger-1", hostname: "stranger" }, now: T0 + 70, fetchFn: fakeFetch });
    ok(!("token" in stranger.json), "stranger pairing gets no token before approval");
    await req(env15, "/api/pairing/approve", { method: "POST", headers: auth15, body: { agent_id: "agent-newbox-01", server_id: "newbox" }, now: T0 + 80 });
    const bound = await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.50" }, body: { agent_id: "agent-newbox-01", hostname: "newbox-host" }, now: T0 + 90, fetchFn: fakeFetch });
    eq(bound.json.token, secretToken, "approved agent_id receives server token");
    const stranger2 = await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.51" }, body: { agent_id: "agent-stranger-1", hostname: "stranger" }, now: T0 + 100, fetchFn: fakeFetch });
    ok(!("token" in stranger2.json), "other agent_id still gets no token after approval");
    // expiry: stranger request from T0+70 is gone after 30min, approve fails
    const listAfter = await req(env15, "/api/pairing", { headers: auth15, now: T0 + 70 + 1801 });
    eq(listAfter.json.length, 0, "pending pairing expires after 30min");
    const lateApprove = await req(env15, "/api/pairing/approve", { method: "POST", headers: auth15, body: { agent_id: "agent-stranger-1", server_id: "newbox" }, now: T0 + 70 + 1801 });
    eq(lateApprove.status, 404, "expired pairing cannot be approved");
    // cron also prunes expired pairing
    await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.52" }, body: { agent_id: "agent-cron-expire", hostname: "cronhost" }, now: T0 + 2000, fetchFn: fakeFetch });
    await runCron(env15, T0 + 2000 + 1801, fakeFetch);
    const listCron = await req(env15, "/api/pairing", { headers: auth15, now: T0 + 2000 + 1801 });
    eq(listCron.json.length, 0, "cron prunes expired pairing");
    // rate limit: >10 pair hits/min/IP -> 429
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const r = await req(env15, "/api/pair", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.99" }, body: { agent_id: "agent-flood-" + i, hostname: "flood" }, now: T0 + 5000, fetchFn: fakeFetch });
      lastStatus = r.status;
    }
    eq(lastStatus, 429, "pairing rate limit 10/min/IP");
  }
  // --- embedded page scripts must parse as browser JS (escaping regression) ---
  {
    const pages = { dashboard: DASHBOARD_HTML, login: LOGIN_HTML, settings: SETTINGS_HTML, setup: SETUP_HTML };
    for (const [name, html] of Object.entries(pages)) {
      const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      if (name === "dashboard" || name === "settings") ok(scripts.length >= 1, name + " page has embedded script");
      for (const sc of scripts) {
        let parsed = true;
        try { new Function(sc); } catch { parsed = false; }
        ok(parsed, name + " embedded script parses");
      }
      const handlers = [...html.split("<script")[0].matchAll(/ on\w+="([^"]*)"/g)].map((m) => m[1]);
      let handlersOk = true;
      for (const h of handlers) { try { new Function(h); } catch { handlersOk = false; } }
      ok(handlersOk, name + " inline handlers parse (" + handlers.length + ")");
    }
    // sw() generated onchange handler must itself parse and target st_<id>
    const settingsScript = [...SETTINGS_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
    const swFn = new Function(settingsScript.split("async function load")[0] + ";return sw;")();
    const swHtml = swFn("f_alive_oracle", true);
    const onchange = (swHtml.match(/onchange="([^"]*)"/) || [])[1] || "";
    let onchangeOk = true;
    try { new Function(onchange); } catch { onchangeOk = false; }
    ok(onchangeOk && onchange.includes("st_f_alive_oracle"), "sw() onchange handler parses and targets st_ label", onchange);
  }
  // --- PWA icons + manifest (old server-tower style, public routes) ---
  {
    const envPwa = makeEnv(); // no login: home-screen install is unauthenticated
    const pngSize = (buf) => [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    for (const [path, size] of [["/icon-512.png", 512], ["/icon-192.png", 192], ["/apple-touch-icon.png", 180], ["/favicon.ico", 64], ["/favicon.png", 64]]) {
      const r = await handleFetch(new Request("https://vpspanel.example" + path), envPwa, fetch, T0);
      const buf = Buffer.from(await r.arrayBuffer());
      ok(r.status === 200 && (r.headers.get("Content-Type") || "").includes("image/png"), "PWA icon route " + path + " 200 image/png unauthenticated");
      ok(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && pngSize(buf)[0] === size && pngSize(buf)[1] === size,
        "PWA icon " + path + " is " + size + "x" + size + " PNG");
    }
    const man = await req(envPwa, "/manifest.webmanifest");
    ok(man.status === 200 && (man.headers.get("Content-Type") || "").includes("application/manifest+json"), "manifest route content-type");
    eq(man.json.name, "Boss j的服务器cf", "manifest default name is Boss j的服务器cf");
    eq(man.json.short_name, "Boss j的服务器cf", "manifest default short_name is Boss j的服务器cf");
    ok((man.headers.get("Cache-Control") || "").includes("no-cache"), "manifest not stale-cached after title change");
    const apple = await handleFetch(new Request("https://vpspanel.example/apple-touch-icon.png"), envPwa, fetch, T0);
    const appleBuf = Buffer.from(await apple.arrayBuffer());
    eq(createHash("sha256").update(appleBuf).digest("hex"),
      "f6227586e98a22c84311ea986bb3518aa3971191f40bd25681a954cbb92e00d5",
      "apple-touch-icon is old art with opaque light bg baked full-square (no black corners)");
    const { auth: authPwa } = await setupAdmin(envPwa, "PwaPass1!");
    await req(envPwa, "/api/settings/appearance", { method: "POST", headers: authPwa, body: { site_title: "自定义面板名", bg_color: "#eef1f4" } });
    const manCustom = await req(envPwa, "/manifest.webmanifest");
    eq(manCustom.json.name, "自定义面板名", "manifest name is exactly custom site_title (preserved, no cf appended)");
    eq(manCustom.json.short_name, "自定义面板名", "manifest short_name is exactly custom site_title");
    for (const [path, headers] of [["/", authPwa], ["/settings", authPwa], ["/login", {}]]) {
      const page = await req(envPwa, path, { headers });
      ok(page.text.includes('name="apple-mobile-web-app-title" content="自定义面板名"'),
        path + " apple-mobile-web-app-title is exactly custom site_title");
      ok(page.text.includes("<title>自定义面板名</title>")
        && page.text.includes('name="application-name" content="自定义面板名"')
        && page.text.includes("/manifest.webmanifest?v="),
        path + " title/application-name exactly site_title (iOS home-screen name), manifest cache-busted");
      ok(!page.text.slice(0, page.text.indexOf("</head>")).includes("Vps Panel"),
        path + " head has no generic Vps Panel name");
    }
    {
      const envFresh = makeEnv();
      for (const path of ["/login", "/setup"]) {
        const page = await req(envFresh, path);
        ok(page.text.includes("<title>Boss j的服务器cf</title>")
          && page.text.includes('name="apple-mobile-web-app-title" content="Boss j的服务器cf"')
          && !page.text.includes("Boss j的服务器cfcf"),
          path + " fresh default title+apple title Boss j的服务器cf, no double cf");
      }
    }
    eq(siteTitle({}), "Boss j的服务器cf", "fresh default site title is Boss j的服务器cf");
    eq(siteTitle({ site_title: "Boss j的服务器" }), "Boss j的服务器cf", "old default title migrates to Boss j的服务器cf");
    eq(siteTitle({ site_title: "我的面板" }), "我的面板", "custom title preserved");
    eq(siteTitle({ site_title: "Boss j的服务器cf" }), "Boss j的服务器cf", "new default unchanged, no double cf");
    {
      // Existing panel still on old default: header/settings/alerts all show cf title.
      const envOld = makeEnv();
      const { auth: authOld } = await setupAdmin(envOld, "OldPass1!");
      await req(envOld, "/api/settings/appearance", { method: "POST", headers: authOld, body: { site_title: "Boss j的服务器", bg_color: "#eef1f4" } });
      const stOld = await req(envOld, "/api/settings", { headers: authOld });
      eq(stOld.json.site_title, "Boss j的服务器cf", "settings API migrates old default title");
      const homeOld = await req(envOld, "/", { headers: authOld });
      ok(homeOld.text.includes("<title>Boss j的服务器cf</title>") && homeOld.text.includes("Boss j的服务器cf"), "home header/title migrated to cf");
      const manOld = await req(envOld, "/manifest.webmanifest");
      eq(manOld.json.name, "Boss j的服务器cf", "home-screen name migrated, no double cf");
      const bodies = [];
      await notify({ site_title: "Boss j的服务器", alerts: JSON.stringify({ enabled: true, webhook_url: "https://hook.example/x" }) },
        "离线提醒", async (u, init) => { bodies.push(init.body); return { ok: true, status: 200 }; });
      ok(decodeURIComponent(bodies[0].replace(/\+/g, " ")).includes("[Boss j的服务器cf]"), "alert prefix uses migrated cf title");
    }
    ok(man.json && man.json.display === "standalone" && man.json.start_url === "/" && man.json.icons.length === 2
      && man.json.icons.every((i) => i.purpose === "any")
      && man.json.icons.some((i) => i.sizes === "192x192"), "manifest valid standalone + 192/512 any-purpose icons (no maskable shrink)");
    for (const [name, html] of [["dashboard", DASHBOARD_HTML], ["login", LOGIN_HTML], ["settings", SETTINGS_HTML], ["setup", SETUP_HTML]]) {
      ok(html.includes('rel="manifest"') && html.includes("/manifest.webmanifest?v=__VERSION__")
        && html.includes("apple-touch-icon") && html.includes("/apple-touch-icon.png?v=__VERSION__")
        && html.includes("/favicon.ico?v=__VERSION__"), name + " head has manifest + apple-touch-icon + favicon");
    }
  }
  // --- worker default export shape ---
  ok(typeof worker.fetch === "function" && typeof worker.scheduled === "function", "default export fetch+scheduled");

    // --- Beijing-time coherent theme (07-18 light / 18-07 dark) ---
  {
    eq(beijingThemeName(Date.UTC(2026, 11, 18, 9, 20)), "light", "17:20 Beijing is light");
    eq(beijingThemeName(Date.UTC(2026, 11, 18, 10, 0)), "dark", "18:00 Beijing is dark");
    eq(beijingThemeName(Date.UTC(2026, 11, 18, 22, 59)), "dark", "06:59 Beijing is dark");
    eq(beijingThemeName(Date.UTC(2026, 11, 18, 23, 0)), "light", "07:00 Beijing is light");
    ok(THEME_CSS.includes('html[data-theme="light"] .card{background:#fff !important'), "light theme white cards");
    ok(THEME_CSS.includes('html[data-theme="dark"] .card{background:#1c1c1e'), "dark theme dark cards");
    ok(THEME_CSS.includes('html[data-theme="light"] h1{color:#3a4656 !important}'), "light theme dark title (not white-on-light)");
    ok(THEME_CSS.includes('html[data-theme="light"] body{background:var(--panel-bg)'), "light theme custom bg");
    ok(THEME_CSS.includes('html[data-theme="dark"] body{background:#000 !important}'), "dark theme black bg");
    const envT = makeEnv();
    const { auth: authT } = await setupAdmin(envT, "ThemePass1!");
    for (const path of ["/", "/settings"]) {
      const pg = await req(envT, path, { headers: authT });
      ok(pg.text.includes("data-theme") && pg.text.includes("setInterval(apply,30000)"), path + " auto re-evaluates theme every 30s");
      ok(pg.text.indexOf("data-theme") < pg.text.indexOf("</head>"), path + " theme set in head before paint");
    }
    const loginT = await req(envT, "/login");
    ok(loginT.text.includes("data-theme"), "login page themed too");
    const snip = themeSnippet("#eef1f4");
    ok(snip.includes("panel-theme-manual") && snip.includes("__setManualTheme") && snip.includes("nextBoundary"), "manual theme override stored until next 07/18 boundary");
    ok(snip.includes("manual()||sched()"), "schedule overrides expired manual choice");
    const setT = await req(envT, "/settings", { headers: authT });
    eq(lightBgColor("#0a1e5e"), "#eef1f4", "deep blue custom bg rejected in light theme");
    eq(lightBgColor("#000000"), "#eef1f4", "black custom bg rejected in light theme");
    eq(lightBgColor("#dce8dc"), "#dce8dc", "light custom bg kept");
    eq(lightBgColor("#ffcc00"), "#ffcc00", "bright custom bg kept");
    eq(lightBgColor("junk"), "#eef1f4", "invalid bg defaults");
    ok(themeSnippet("#0a1e5e").includes("--panel-bg:#eef1f4"), "dark stored bg never reaches light page");
    ok(setT.text.includes('id="theme_dark"') && setT.text.includes("深色模式") && setT.text.includes('<small style="margin-top:22px">手动切换只是临时的'), "settings has Apple dark-mode switch with temporary note lowered");
  }

  // --- D1 quota guard: density clamp + estimates + settings UI ---
  {
    for (const mode of ["fine", "balanced", "save"]) {
      for (const n of [3, 10, 12, 20, 30]) {
        const q = computeQuota({ quota_mode: mode, quota_count_mode: "manual", quota_manual_count: n }, 3);
        ok(q.within_budget && q.estimate.requests <= QUOTA_BUDGETS.requests &&
           q.estimate.reads <= QUOTA_BUDGETS.reads && q.estimate.writes <= QUOTA_BUDGETS.writes,
           `quota ${mode} ${n}台 within budgets (hist ${q.history_interval_min}min home ${q.home_refresh_sec}s detail ${q.detail_refresh_sec}s req ${q.estimate.requests} read ${q.estimate.reads} write ${q.estimate.writes})`);
        eq(q.effective_count, Math.max(3, n), `quota ${mode} ${n}台 effective count`);
      }
    }
    const q3 = computeQuota({}, 3);
    eq(q3.history_interval_min, 1, "quota default 3台 history every minute (mockup)");
    eq(q3.home_refresh_sec, 15, "quota default 3台 home refresh 15s (mockup)");
    eq(q3.detail_refresh_sec, 60, "quota default 3台 detail recompute 1min (mockup)");
    eq(q3.actual_count, 3, "quota actual count display");
    const qUnder = computeQuota({ quota_count_mode: "manual", quota_manual_count: 1 }, 20);
    eq(qUnder.effective_count, 20, "manual count below actual never under-counts");
    const qClamp = computeQuota({ quota_mode: "bogus", quota_count_mode: "manual", quota_manual_count: 999 }, 3);
    eq(qClamp.manual_count, 30, "manual count clamped to 30");
    eq(qClamp.mode, "balanced", "bogus mode falls back to balanced");
    ok(estimateQuota(30, 1, 15, 60).writes > QUOTA_BUDGETS.writes, "30台 1min density would bust write budget (clamp is load-bearing)");
    // settings UI exactly mockup controls
    ok(SETTINGS_HTML.includes("服务器台数（自动 = 面板自己数；手动 = 拖滑条定台数）") &&
       SETTINGS_HTML.includes('id="q_slider"') && SETTINGS_HTML.includes('min="1" max="30"') &&
       SETTINGS_HTML.includes("手动滑条") && SETTINGS_HTML.includes("当前实际台数") &&
       SETTINGS_HTML.includes("按多少台算密度") && SETTINGS_HTML.includes("历史数据密度") &&
       SETTINGS_HTML.includes("精细") && SETTINGS_HTML.includes("均衡") && SETTINGS_HTML.includes("省额度") &&
       SETTINGS_HTML.includes("每分钟一次（不变）"), "settings quota card matches mockup + modes");
    // API: preview does not save, save persists, density applies to history writes
    const envQ = makeEnv();
    const { auth: authQ } = await setupAdmin(envQ, "QuotaPass1!");
    const cQ = await req(envQ, "/api/settings/servers", { method: "POST", headers: authQ, body: { id: "q1", name: "Q1" } });
    const tokQ = cQ.json.server.token;
    const prev = await req(envQ, "/api/settings/quota", { method: "POST", headers: authQ, body: { mode: "save", count_mode: "manual", manual_count: 30, preview: true } });
    eq(prev.json.quota.effective_count, 30, "quota preview manual 30");
    const afterPrev = await req(envQ, "/api/settings", { headers: authQ });
    eq(afterPrev.json.quota.count_mode, "auto", "quota preview does not save");
    eq(afterPrev.json.quota.actual_count, 1, "settings quota actual count");
    const saveQ = await req(envQ, "/api/settings/quota", { method: "POST", headers: authQ, body: { mode: "save", count_mode: "manual", manual_count: 30 } });
    ok(saveQ.json.quota.history_interval_min >= 2, "quota save 30台 save-mode sparsens history");
    const histInterval = saveQ.json.quota.history_interval_min;
    await req(envQ, "/api/report", { method: "POST", headers: { "X-Token": tokQ }, body: agentPayload() });
    await req(envQ, "/api/report", { method: "POST", headers: { "X-Token": tokQ }, now: T0 + 60, body: agentPayload({ rx_total: 1001000000, tx_total: 2001000000 }) });
    await req(envQ, "/api/report", { method: "POST", headers: { "X-Token": tokQ }, now: T0 + 120, body: agentPayload({ rx_total: 1002000000, tx_total: 2002000000 }) });
    const histRows = envQ.DB.db.prepare("SELECT COUNT(*) AS c FROM history WHERE server_id='q1'").get().c;
    eq(histRows, 1, `history density applied (interval ${histInterval}min, 3 reports -> 1 row)`);
    const reportRows = envQ.DB.db.prepare("SELECT COUNT(*) AS c FROM reports").get().c;
    eq(reportRows, 0, "no per-minute reports rows written (SLA mask instead)");
    const stQ = await req(envQ, "/api/state", { headers: authQ, now: T0 + 120 });
    ok(stQ.json.servers[0].sla_pct > 0, "SLA pct from mask");
    eq(stQ.json.servers[0].monthly.used, 2000000, "monthly pending delta exact before flush");
    eq(stQ.json.quota.effective_count, 30, "state carries quota for refresh intervals");
    // detail cache: second call within TTL returns same object data even after new history row
    const h1 = await req(envQ, "/api/history?id=q1&range=24h", { headers: authQ, now: T0 + 120 });
    envQ.DB.db.prepare("INSERT OR IGNORE INTO history (server_id, ts, cpu_pct) VALUES ('q1', ?, 99)").run(T0 + 180);
    const h2 = await req(envQ, "/api/history?id=q1&range=24h", { headers: authQ, now: T0 + 180 });
    eq(h2.json.stats.samples, h1.json.stats.samples, "detail served from cache within TTL (no rescan)");
    // token index column populated
    const tokRow = envQ.DB.db.prepare("SELECT token FROM servers WHERE id='q1'").get();
    eq(tokRow.token, tokQ, "servers.token column populated for indexed lookup");
  }

  // --- CF account usage calibration (mock GraphQL) ---
  {
    const calls = [];
    const mockFetch = async (url, init = {}) => {
      calls.push(String(url));
      if (String(url).endsWith("/accounts")) return Response.json({ success: true, result: [{ id: "acct123" }] });
      const body = JSON.parse(init.body);
      ok(body.query.includes("workersInvocationsAdaptive") && body.query.includes("d1AnalyticsAdaptiveGroups") && body.query.includes("kvOperationsAdaptiveGroups"), "usage GraphQL covers Workers+D1+KV");
      eq(body.variables.accountTag, "acct123", "account id looked up from token");
      return Response.json({ data: { viewer: { accounts: [{
        workersInvocationsAdaptive: [{ sum: { requests: 40000 } }, { sum: { requests: 5000 } }],
        d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: 2000000, rowsWritten: 30000 } }],
        kvOperationsAdaptiveGroups: [
          { sum: { requests: 1234 }, dimensions: { actionType: "read" } },
          { sum: { requests: 56 }, dimensions: { actionType: "write" } },
        ],
      }] } } });
    };
    const noonUtc = Math.floor(Date.UTC(2026, 11, 19, 6, 0, 0) / 1000); // 14:00 Beijing, 25% of quota day
    const u = await fetchAccountUsage("tok", mockFetch, noonUtc);
    eq(u.requests, 45000, "usage workers requests summed");
    eq(u.reads, 2000000, "usage D1 rows read");
    eq(u.writes, 30000, "usage D1 rows written");
    eq(u.kv_reads, 1234, "usage KV reads");
    eq(u.kv_writes, 56, "usage KV writes");
    ok(u.level >= 2, "hot pace raises calibration level", "level=" + u.level);
    eq(usageLevel({ requests: 1000, reads: 100000, writes: 1000 }, noonUtc), 0, "cool pace level 0");
    // density tightens under calibration, hard caps still hold
    const hot = computeQuota({ cf_usage: JSON.stringify(u) }, 3, noonUtc);
    const cool = computeQuota({}, 3, noonUtc);
    ok(hot.history_interval_min > cool.history_interval_min || hot.home_refresh_sec > cool.home_refresh_sec, "calibration tightens density");
    ok(hot.within_budget, "calibrated quota within hard budgets");
    eq(hot.calibration.usage.requests, 45000, "quota carries usage for settings card");
    // slots: init immediately, then 10:00/15:00/21:00 Beijing once each
    // (08:00 is quota reset, so 08:10 was too early to judge pace)
    ok(dueUsageSlot(null, noonUtc).endsWith(":init"), "first calibration runs immediately");
    const bj = (h, m = 0) => Math.floor(Date.UTC(2026, 11, 19, h - 8, m, 0) / 1000);
    const prevDay = { checked_at: bj(9), slot: "x" };
    ok((dueUsageSlot(prevDay, bj(10)) || "").endsWith(":600"), "10:00 Beijing slot due");
    const slot1500 = dueUsageSlot(prevDay, bj(15));
    ok(slot1500 && slot1500.endsWith(":900"), "15:00 Beijing slot due");
    ok((dueUsageSlot(prevDay, bj(21)) || "").endsWith(":1260"), "21:00 Beijing slot due");
    eq(dueUsageSlot(prevDay, bj(8, 10)), null, "08:10 no longer a slot");
    eq(dueUsageSlot(prevDay, bj(14)), null, "14:00 no longer a slot");
    eq(dueUsageSlot(prevDay, bj(20)), null, "20:00 no longer a slot");
    eq(dueUsageSlot({ checked_at: bj(15), slot: slot1500 }, bj(15) + 120), null, "slot runs once");
    eq(dueUsageSlot({ checked_at: bj(15) }, bj(16)), null, "no check outside slots");
    ok(SETTINGS_HTML.includes("每天 10:00 / 15:00 / 21:00 自动检查"), "settings shows new usage check times");
    // cron integration + failure keeps previous level
    const envU = makeEnv(); envU.CF_ANALYTICS_TOKEN = "tok";
    const { auth: authU } = await setupAdmin(envU, "UsagePass1!");
    const cron1 = await runCron(envU, noonUtc, mockFetch);
    eq(cron1.usage.requests, 45000, "cron calibration stores usage");
    const setU = await req(envU, "/api/settings", { headers: authU, now: noonUtc });
    eq(setU.json.quota.calibration.usage.reads, 2000000, "settings quota shows account usage");
    ok(SETTINGS_HTML.includes("今日全账号用量") && SETTINGS_HTML.includes("上次用量检查"), "settings card usage rows");
    const failFetch = async () => Response.json({ success: false }, { status: 500 });
    const evening = Math.floor(Date.UTC(2026, 11, 19, 13, 0, 0) / 1000); // 21:00 Beijing
    const cron2 = await runCron(envU, evening, failFetch);
    ok(cron2.usage.error, "failed calibration recorded");
    eq(cron2.usage.level, u.level, "failure keeps previous level (fail closed)");
    eq(cron2.usage.requests, 45000, "failure keeps previous usage values");
    // no token: cron does not call out, hard caps only
    const envN = makeEnv();
    const cron3 = await runCron(envN, noonUtc, async () => { throw new Error("should not fetch"); });
    eq(cron3.usage, null, "no token = no calibration call");
  }
  // --- monitor master switch (pause / resume) ---
  {
    ok(SETTINGS_HTML.includes("监控总开关") && SETTINGS_HTML.includes('id="monitor_on"') &&
       SETTINGS_HTML.includes("已暂停") && SETTINGS_HTML.includes("每 5 分钟只探一次"),
       "settings quota card top has Apple master switch + paused banner");
    ok(DASHBOARD_HTML.includes("监控已暂停") && DASHBOARD_HTML.includes("恢复监控") &&
       DASHBOARD_HTML.includes("pausedtag") && DASHBOARD_HTML.includes("/api/settings/monitor"),
       "home paused banner + resume button + paused tag");
    ok(AGENT_SH.includes("paused_sleep_from_resp") && AGENT_SH.includes("PAUSED_SLEEP") &&
       AGENT_SH.includes('sleep "$NEXT_SLEEP"'), "agent long-sleep directive support embedded");
    const envP = makeEnv(); envP.CF_ANALYTICS_TOKEN = "tok";
    const { auth: authP } = await setupAdmin(envP, "PausePass1!");
    const cP = await req(envP, "/api/settings/servers", { method: "POST", headers: authP, body: { id: "p1", name: "P1" } });
    const tokP = cP.json.server.token;
    await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP }, body: agentPayload({ agent_sha: await agentSha() }) });
    await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP }, now: T0 + 60, body: agentPayload({ agent_sha: await agentSha(), rx_total: 1001000000, tx_total: 2001000000 }) });
    const badPause = await req(envP, "/api/settings/monitor", { method: "POST", headers: authP, body: { paused: "yes" } });
    eq(badPause.status, 400, "monitor switch rejects non-boolean");
    const pause = await req(envP, "/api/settings/monitor", { method: "POST", headers: authP, now: T0 + 120, body: { paused: true } });
    eq(pause.json.monitor.paused, true, "pause switch on");
    eq(pause.json.monitor.paused_at, T0 + 120, "paused_at recorded");
    eq(pause.json.monitor.sleep_sec, 300, "paused sleep is 5-minute probe");
    const setP = await req(envP, "/api/settings", { headers: authP, now: T0 + 120 });
    eq(setP.json.monitor.paused, true, "settings API exposes monitor state");
    const stPaused = await req(envP, "/api/state", { headers: authP, now: T0 + 120 });
    eq(stPaused.json.monitor.paused, true, "state exposes paused monitor");
    eq(stPaused.json.servers[0].online, false, "paused server not shown online");
    eq(stPaused.json.servers[0].paused, true, "paused server flag for grey card");
    eq(stPaused.json.servers[0].monthly.used, 1000000, "monthly data retained while paused");
    // report while paused: directive only, no ingest/write/alert, update still offered
    let fetchCalls = 0;
    const countingFetch = async () => { fetchCalls++; throw new Error("no outbound while paused"); };
    const repPaused = await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP }, now: T0 + 180, fetchFn: countingFetch,
      body: agentPayload({ agent_sha: "oldsha", rx_total: 1009000000, tx_total: 2009000000, ip: "198.51.100.7" }) });
    eq(repPaused.json.paused, true, "paused report reply directive");
    eq(repPaused.json.sleep_sec, 300, "paused report sleep_sec 5 minutes");
    eq(repPaused.json.update.agent_url, "/dl/agent.sh", "paused report still offers agent update");
    ok(repPaused.json.throttle && repPaused.json.throttle.mode === "none", "paused report keeps throttle instruction shape");
    const lastTs = envP.DB.db.prepare("SELECT last_ts FROM state WHERE server_id='p1'").get().last_ts;
    eq(lastTs, T0 + 60, "paused report not ingested (last_ts unchanged)");
    eq(fetchCalls, 0, "paused report sends no alerts");
    // pairing while paused: no row, no alert, 5-minute probe
    const pairPaused = await req(envP, "/api/pair", { method: "POST", now: T0 + 180, fetchFn: countingFetch,
      body: { agent_id: "agent-paused-1", hostname: "newbox" } });
    eq(pairPaused.json.status, "paused", "pairing paused status");
    eq(pairPaused.json.sleep_sec, 300, "pairing paused sleep 5 minutes");
    eq(envP.DB.db.prepare("SELECT COUNT(*) AS c FROM pairing").get().c, 0, "no pairing row while paused");
    eq(fetchCalls, 0, "paused pairing sends no alert");
    // cron while paused: no alerts, no calibration, no prune writes
    envP.DB.db.prepare("INSERT OR IGNORE INTO history (server_id, ts, cpu_pct) VALUES ('p1', ?, 1)").run(T0 - 40 * 86400);
    const cronPaused = await runCron(envP, T0 + 3600, countingFetch);
    eq(cronPaused.paused, true, "cron reports paused");
    eq(cronPaused.usage, null, "cron calibration off while paused");
    eq(cronPaused.sent.length, 0, "cron alerts off while paused");
    eq(fetchCalls, 0, "paused cron makes no outbound calls");
    eq(envP.DB.db.prepare("SELECT COUNT(*) AS c FROM history WHERE ts < ?").get(T0 - 35 * 86400).c, 1, "paused cron does not prune retained data");
    // export carries pause state
    const expP = await req(envP, "/api/settings/export", { headers: authP, now: T0 + 3600 });
    eq(expP.json.settings.monitor_paused, "1", "export carries monitor_paused");
    // resume: normal reporting returns, data intact
    const resume = await req(envP, "/api/settings/monitor", { method: "POST", headers: authP, now: T0 + 3700, body: { paused: false } });
    eq(resume.json.monitor.paused, false, "resume switch off");
    eq(resume.json.monitor.paused_at, 0, "paused_at cleared on resume");
    const repAfter = await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP }, now: T0 + 3760,
      body: agentPayload({ agent_sha: await agentSha(), rx_total: 1010000000, tx_total: 2010000000 }) });
    ok(!repAfter.json.paused, "report after resume is normal");
    const stAfter = await req(envP, "/api/state", { headers: authP, now: T0 + 3760 });
    eq(stAfter.json.monitor.paused, false, "state monitor resumed");
    eq(stAfter.json.servers[0].online, true, "server online again after resume report");
    ok(stAfter.json.servers[0].monthly.used >= 1000000, "monthly data survived pause/resume");
    eq(stAfter.json.monitor.fresh_at, T0 + 3760, "fresh_at set when all agents reported after resume");
    eq(stAfter.json.monitor.fresh_pending, false, "fresh no longer pending after all reported");
    ok(DASHBOARD_HTML.includes("数据已是最新") && DASHBOARD_HTML.includes("dismissFresh") &&
       DASHBOARD_HTML.includes("resume_fresh_seen") && DASHBOARD_HTML.includes("等待 Agent 回报最新数据"),
       "home fresh banner dismissible + waiting banner");
    // second pause/resume with 2 servers: push only after BOTH fresh, once
    await req(envP, "/api/settings/alerts", { method: "POST", headers: authP, now: T0 + 3800,
      body: { enabled: true, telegram: { bot_token: "tok", chat_id: "42" }, serverchan_sendkey: "sck" } });
    const cP2 = await req(envP, "/api/settings/servers", { method: "POST", headers: authP, now: T0 + 3800, body: { id: "p2", name: "P2" } });
    const tokP2 = cP2.json.server.token;
    const shaNow = await agentSha();
    await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP2 }, now: T0 + 3860, body: agentPayload({ agent_sha: shaNow }) });
    await req(envP, "/api/settings/monitor", { method: "POST", headers: authP, now: T0 + 3900, body: { paused: true } });
    const resume2 = await req(envP, "/api/settings/monitor", { method: "POST", headers: authP, now: T0 + 4200, body: { paused: false } });
    eq(resume2.json.monitor.resumed_at, T0 + 4200, "resumed_at recorded");
    eq(resume2.json.monitor.fresh_pending, true, "fresh pending right after resume");
    const pushes = [];
    const pushFetch = async (url, init) => { pushes.push({ url: String(url), body: String(init?.body || "") }); return { ok: true }; };
    await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP }, now: T0 + 4260, fetchFn: pushFetch,
      body: agentPayload({ agent_sha: shaNow, rx_total: 1011000000, tx_total: 2011000000 }) });
    eq(pushes.length, 0, "no fresh push until all agents reported");
    const stWait = await req(envP, "/api/state", { headers: authP, now: T0 + 4260, fetchFn: pushFetch });
    eq(stWait.json.monitor.fresh_pending, true, "state still waiting for second agent");
    await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP2 }, now: T0 + 4320, fetchFn: pushFetch,
      body: agentPayload({ agent_sha: shaNow, rx_total: 1001000000, tx_total: 2001000000 }) });
    eq(pushes.length, 1, "fresh push sent once (ServerChan primary within daily 5)");
    ok(pushes.some((x) => x.url.includes("sctapi.ftqq.com")), "fresh push via ServerChan");
    ok(pushes.every((x) => decodeURIComponent(x.body).includes("监控已恢复，数据已是最新")), "fresh push text");
    await req(envP, "/api/report", { method: "POST", headers: { "X-Token": tokP }, now: T0 + 4380, fetchFn: pushFetch,
      body: agentPayload({ agent_sha: shaNow, rx_total: 1012000000, tx_total: 2012000000 }) });
    await req(envP, "/api/state", { headers: authP, now: T0 + 4380, fetchFn: pushFetch });
    eq(pushes.length, 1, "fresh push not repeated on later reports/state");
    const stFresh = await req(envP, "/api/state", { headers: authP, now: T0 + 4380 });
    eq(stFresh.json.monitor.fresh_at, T0 + 4320, "fresh_at is when last agent reported");
    const expFresh = await req(envP, "/api/settings/export", { headers: authP, now: T0 + 4380 });
    eq(expFresh.json.settings.monitor_resume_fresh_at, T0 + 4320, "export carries fresh_at (no re-push after import)");
  }
  // --- alert routing: ServerChan first 5/day, then Telegram ---
  {
    ok(SETTINGS_HTML.includes("今日方糖已用") && SETTINGS_HTML.includes("第 6 条起走 Telegram"),
       "settings shows ServerChan daily usage + routing rule");
    const envR = makeEnv();
    const { auth: authR } = await setupAdmin(envR, "RoutePass1!");
    await req(envR, "/api/settings/alerts", { method: "POST", headers: authR,
      body: { enabled: true, telegram: { bot_token: "tok", chat_id: "42" }, serverchan_sendkey: "sck" } });
    const calls = [];
    const cap = async (url) => { calls.push(String(url)); return { ok: true }; };
    const stR = { site_title: "Boss j的服务器cf", alerts: JSON.stringify({ enabled: true, telegram: { bot_token: "tok", chat_id: "42" }, serverchan_sendkey: "sck" }) };
    for (let i = 0; i < 7; i++) await notify(stR, "告警" + i, cap, { db: envR.DB, nowSec: T0 + i * 60 });
    eq(calls.filter((u) => u.includes("sctapi")).length, 5, "first 5 alerts via ServerChan");
    eq(calls.filter((u) => u.includes("telegram")).length, 2, "6th+ alerts via Telegram only");
    eq(serverchanDaily(stR, T0).used, 5, "ServerChan daily count = 5");
    const setR = await req(envR, "/api/settings", { headers: authR, now: T0 + 600 });
    eq(setR.json.serverchan_today.used, 5, "settings API shows today ServerChan used 5/5");
    eq(setR.json.serverchan_today.limit, 5, "settings API ServerChan limit 5");
    // next Beijing day resets
    eq(serverchanDaily(stR, T0 + 86400).used, 0, "ServerChan count resets next Beijing day");
    const calls2 = [];
    await notify(stR, "新一天", async (u) => { calls2.push(String(u)); return { ok: true }; }, { db: envR.DB, nowSec: T0 + 86400 });
    ok(calls2.length === 1 && calls2[0].includes("sctapi"), "next day back to ServerChan");
    // only ServerChan: always used even past 5
    const stSc = { alerts: JSON.stringify({ enabled: true, serverchan_sendkey: "sck" }),
      serverchan_daily: JSON.stringify({ date: "2026-12-18", count: 9 }) };
    const c3 = [];
    await notify(stSc, "只有方糖", async (u) => { c3.push(String(u)); return { ok: true }; }, { db: envR.DB, nowSec: T0 });
    ok(c3.length === 1 && c3[0].includes("sctapi"), "only ServerChan configured: always ServerChan");
    // only Telegram
    const stTg = { alerts: JSON.stringify({ enabled: true, telegram: { bot_token: "tok", chat_id: "42" } }) };
    const c4 = [];
    await notify(stTg, "只有TG", async (u) => { c4.push(String(u)); return { ok: true }; }, { db: envR.DB, nowSec: T0 });
    ok(c4.length === 1 && c4[0].includes("telegram"), "only Telegram configured: always Telegram");
    // ServerChan failure inside quota falls back to Telegram, not counted
    const stFail = { alerts: JSON.stringify({ enabled: true, telegram: { bot_token: "tok", chat_id: "42" }, serverchan_sendkey: "sck" }) };
    const c5 = [];
    const resFail = await notify(stFail, "方糖挂了", async (u) => { c5.push(String(u)); return { ok: String(u).includes("telegram") }; }, { db: envR.DB, nowSec: T0 });
    ok(c5.length === 2 && resFail.ok.includes("Telegram"), "ServerChan failure falls back to Telegram");
    eq(serverchanDaily(stFail, T0).used, 0, "failed ServerChan send not counted");
    // test push hits all channels and counts ServerChan
    const c6 = [];
    await notify(stFail, "测试", async (u) => { c6.push(String(u)); return { ok: true }; }, { db: envR.DB, nowSec: T0, allChannels: true });
    eq(c6.length, 2, "test push sends to all configured channels");
    eq(serverchanDaily(stFail, T0).used, 1, "test push ServerChan counts toward daily 5");
  }
  // --- password eye toggle: all secret fields masked by default ---
  {
    for (const id of ["a_tg_token","a_sckey","a_webhook","p_cur","p_new"])
      ok(SETTINGS_HTML.includes('id="'+id+'" type="password"'), "settings secret masked: "+id);
    eq((SETTINGS_HTML.match(/class="eye"/g)||[]).length, 5, "settings+setup eye buttons (5 settings + 3 setup)");
    ok(LOGIN_HTML.includes('name="password" type="password"') && LOGIN_HTML.includes('class="eye"') && LOGIN_HTML.includes("togglePw"), "login password masked + eye");
    ok(SETUP_HTML.includes('name="setup_token" type="password"'), "setup token masked");
    eq((SETUP_HTML.match(/class="eye"/g)||[]).length, 3, "setup eye buttons x3");
    ok(SETTINGS_HTML.includes("function togglePw"), "togglePw defined");
  }

  // --- Oracle 存活/无限期 vs VPS 在线累计 + OS icon (A版) ---
  {
    eq(serverType({ id: "oracle-osaka", name: "甲骨文大阪" }), "oracle", "auto type oracle by name/id");
    eq(serverType({ id: "dd", name: "DediRock" }), "vps", "auto type vps");
    eq(serverType({ id: "dd", name: "DediRock", server_type: "oracle" }), "oracle", "type override oracle");
    eq(serverType({ id: "oracle", name: "Oracle", server_type: "vps" }), "vps", "type override vps");
    ok(DASHBOARD_HTML.includes("function osIcon") && DASHBOARD_HTML.includes("#e95420") && DASHBOARD_HTML.includes("#d70a53"), "os icons ubuntu/debian embedded svg");
    ok(DASHBOARD_HTML.indexOf("osIcon(s.os)") < DASHBOARD_HTML.indexOf("esc(s.os) + avHtml"), "os icon before os text (A版)");
    ok(DASHBOARD_HTML.includes("expTag + daysTag"), "expiry pill before days pill");
    ok(DASHBOARD_HTML.includes("esc(s.name || (s.provider ? \"\" : s.id)) + '</span>' + archBadge"), "ARM/AMD after server name, no oracle ring badge");
    ok(!DASHBOARD_HTML.includes("oracleBadge") && !DASHBOARD_HTML.includes('alt="ORACLE"'), "red oracle ring icon removed (Alex 2026-12-31)");
    ok(SETTINGS_HTML.includes("服务器类型") && SETTINGS_HTML.includes("存活 / 在线天数（手动改"), "settings type + manual days");

    const envD = makeEnv();
    const { auth: authD } = await setupAdmin(envD, "DaysPass1!");
    const c1 = await req(envD, "/api/settings/servers", { method: "POST", headers: authD,
      body: { id: "oracle-osaka", name: "Oracle Osaka", expire_date: "2027-01-01", created_manual: "2026-10-02" } });
    const c2 = await req(envD, "/api/settings/servers", { method: "POST", headers: authD,
      body: { id: "dd", name: "DediRock", expire_date: "2027-01-15", reset_day: 1, show_alive: true } });
    const tokO = c1.json.server.token, tokD = c2.json.server.token;
    await req(envD, "/api/report", { method: "POST", headers: { "X-Token": tokO }, body: agentPayload() });
    await req(envD, "/api/report", { method: "POST", headers: { "X-Token": tokD }, body: agentPayload({ os: "Debian 12" }) });
    await req(envD, "/api/report", { method: "POST", headers: { "X-Token": tokD }, now: T0 + 60, body: agentPayload({ os: "Debian 12" }) });
    let st = await req(envD, "/api/state", { headers: authD, now: T0 + 60 });
    let so = st.json.servers.find((x) => x.id === "oracle-osaka");
    let sd = st.json.servers.find((x) => x.id === "dd");
    eq(so.server_type, "oracle", "state oracle type");
    eq(so.expire_days, null, "oracle expire_days null = 无限期");
    eq(so.alive_days, 78, "oracle alive days");
    eq(sd.server_type, "vps", "state vps type");
    eq(sd.alive_days, null, "vps no alive days");
    eq(sd.online_sec, 60, "vps online accumulates report gap");
    // offline gap does not accumulate; coming back continues, not reset
    await req(envD, "/api/report", { method: "POST", headers: { "X-Token": tokD }, now: T0 + 86400, body: agentPayload({ os: "Debian 12", uptime_sec: 60 }) });
    st = await req(envD, "/api/state", { headers: authD, now: T0 + 86400 });
    sd = st.json.servers.find((x) => x.id === "dd");
    eq(sd.online_sec, 120, "offline gap not counted, total continues after reboot");
    // manual edit online days, then keeps accumulating
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, now: T0 + 86400, body: { days_manual: 18 } });
    st = await req(envD, "/api/state", { headers: authD, now: T0 + 86400 });
    sd = st.json.servers.find((x) => x.id === "dd");
    eq(sd.online_days, 18, "manual online days set");
    await req(envD, "/api/report", { method: "POST", headers: { "X-Token": tokD }, now: T0 + 86460, body: agentPayload({ os: "Debian 12" }) });
    st = await req(envD, "/api/state", { headers: authD, now: T0 + 86460 });
    eq(st.json.servers.find((x) => x.id === "dd").online_sec, 18 * 86400 + 60, "manual days keep accumulating");
    // manual edit alive days (oracle)
    await req(envD, "/api/settings/servers/oracle-osaka", { method: "PUT", headers: authD, body: { days_manual: 80 } });
    st = await req(envD, "/api/state", { headers: authD, now: T0 });
    // created_manual is derived from real today, so just check it was set
    const setD = await req(envD, "/api/settings", { headers: authD });
    ok(!!setD.json.servers.find((x) => x.id === "oracle-osaka").created_manual, "manual alive days sets created_manual");
    // show_alive toggle: home respects it for both, PUT persists
    ok(SETTINGS_HTML.includes("function toggleAlive") && SETTINGS_HTML.includes("显示存活 / 在线天数"), "alive toggle auto-saves");
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, body: { show_alive: false } });
    await req(envD, "/api/settings/servers/oracle-osaka", { method: "PUT", headers: authD, body: { show_alive: false } });
    st = await req(envD, "/api/state", { headers: authD, now: T0 + 86460 });
    eq(st.json.servers.find((x) => x.id === "dd").online_sec, null, "toggle off hides online days");
    eq(st.json.servers.find((x) => x.id === "oracle-osaka").alive_days, null, "toggle off hides alive days");
    let setT = await req(envD, "/api/settings", { headers: authD });
    eq(setT.json.servers.find((x) => x.id === "dd").show_alive, false, "toggle off persisted");
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, body: { show_alive: true } });
    await req(envD, "/api/settings/servers/oracle-osaka", { method: "PUT", headers: authD, body: { show_alive: true } });
    setT = await req(envD, "/api/settings", { headers: authD });
    eq(setT.json.servers.find((x) => x.id === "dd").show_alive, true, "toggle on persisted (no reset)");
    st = await req(envD, "/api/state", { headers: authD, now: T0 + 86460 });
    eq(st.json.servers.find((x) => x.id === "dd").online_sec, 18 * 86400 + 60, "toggle back on shows accumulated online again");
    // per-server isolation: turning dd off must not hide oracle
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, body: { show_alive: false } });
    st = await req(envD, "/api/state", { headers: authD, now: T0 + 86460 });
    eq(st.json.servers.find((x) => x.id === "dd").online_sec, null, "isolation: dd hidden");
    ok(st.json.servers.find((x) => x.id === "oracle-osaka").alive_days !== null, "isolation: oracle still shows");
    setT = await req(envD, "/api/settings", { headers: authD });
    eq(setT.json.servers.find((x) => x.id === "oracle-osaka").show_alive, true, "isolation: oracle toggle untouched");
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, body: { show_alive: true } });
    // all Apple switches autosave: throttle/cutoff per server, alerts
    ok(SETTINGS_HTML.includes("function toggleServerFlag") && SETTINGS_HTML.includes("function toggleAlerts") && SETTINGS_HTML.includes("toggleMonitor(this)"), "switches autosave handlers present");
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, body: { throttle_enabled: true } });
    await req(envD, "/api/settings/servers/dd", { method: "PUT", headers: authD, body: { cutoff_enabled: true } });
    setT = await req(envD, "/api/settings", { headers: authD });
    eq(setT.json.servers.find((x) => x.id === "dd").throttle.enabled, true, "throttle switch autosaved");
    eq(setT.json.servers.find((x) => x.id === "dd").cutoff.enabled, true, "cutoff switch autosaved");
    eq(setT.json.servers.find((x) => x.id === "oracle-osaka").throttle.enabled, false, "throttle isolation other server");
    await req(envD, "/api/settings/alerts", { method: "POST", headers: authD, body: { enabled: true, offline_minutes: 7, telegram: { bot_token: "tok", chat_id: "1" }, serverchan_sendkey: "key", webhook_url: "" } });
    await req(envD, "/api/settings/alerts", { method: "POST", headers: authD, body: { enabled: false } });
    setT = await req(envD, "/api/settings", { headers: authD });
    eq(setT.json.alerts.enabled, false, "alert switch autosaved");
    eq(setT.json.alerts.offline_minutes, 7, "alert switch keeps numeric fields");
    eq(setT.json.alerts.serverchan_sendkey, "key", "alert switch keeps keys");
    // cycle rollover clears online accumulation (reset_day=1, next month)
    const feb = Math.floor(Date.UTC(2027, 1, 1, 4, 0, 0) / 1000);
    await req(envD, "/api/report", { method: "POST", headers: { "X-Token": tokD }, now: feb, body: agentPayload({ os: "Debian 12" }) });
    st = await req(envD, "/api/state", { headers: authD, now: feb });
    eq(st.json.servers.find((x) => x.id === "dd").online_sec, 60, "new cycle clears online accumulation");
    eq(onlineDays({ reset_day: 1, period_tz: "local" }, { _online_sec: 18 * 86400, _online_period: periodKey({ reset_day: 1, period_tz: "local" }, T0) }, T0), 18, "onlineDays helper");
  }

  // --- domain expiry reminders ---
  {
    // layout: card at very bottom of settings, status line atop home
    ok(SETTINGS_HTML.indexOf('id="domain_card"') > SETTINGS_HTML.indexOf("备份导出 / 导入")
      && SETTINGS_HTML.indexOf('id="domain_card"') < SETTINGS_HTML.indexOf("version-footer"),
      "domain card at settings bottom before version");
    ok(DASHBOARD_HTML.indexOf('id="domainbar"') > -1 && DASHBOARD_HTML.indexOf('id="domainbar"') < DASHBOARD_HTML.indexOf("<h1>"),
      "home domain status line at very top");
    ok(DASHBOARD_HTML.includes("域名到期提醒 <span") && DASHBOARD_HTML.includes("✕") && DASHBOARD_HTML.includes("#30d158") && DASHBOARD_HTML.includes("#ff453a"),
      "home domain status check/cross wording+colors");
    ok(SETTINGS_HTML.includes("确定关闭域名到期提醒？") && SETTINGS_HTML.includes("确认今年已激活？")
      && SETTINGS_HTML.includes("点错了，恢复上一周期") && SETTINGS_HTML.includes("can_activate?'':'disabled '"),
      "domain confirm popups + grey button + undo present");
    ok(SETTINGS_HTML.includes('class="domdates"') && SETTINGS_HTML.includes('aria-label="开始时间"') && SETTINGS_HTML.includes('aria-label="到期时间"')
      && !SETTINGS_HTML.includes("<label>开始时间</label>") && !SETTINGS_HTML.includes("<label>到期时间</label>"),
      "domain start-expiry compact one line");

    const bj9 = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d, 1, 0, 0) / 1000); // 09:00 Beijing
    const envDm = makeEnv();
    const { auth: authDm } = await setupAdmin(envDm);
    await req(envDm, "/api/settings/alerts", { method: "POST", headers: authDm,
      body: { enabled: true, telegram: { bot_token: "tok", chat_id: "1" }, serverchan_sendkey: "key", webhook_url: "" } });
    // defaults: three seeded domains prefilled when empty
    let dm = await req(envDm, "/api/settings", { headers: authDm });
    eq(dm.json.domain_reminders.enabled, true, "domain reminders default on");
    eq(dm.json.domain_reminders.lead_months, 2, "domain lead default 2 months");
    eq(dm.json.domain_reminders.domains.length, 3, "three default domains seeded when empty");
    eq(dm.json.domain_reminders.domains.map((d) => d.domain + " " + d.start + " " + d.expiry).join("|"),
      "corg.cc.cd 2026-08-25 2027-08-25|corg.de5.net 2026-09-08 2027-09-08|corg.ccwu.cc 2026-09-25 2036-09-25",
      "seeded domain names and dates exact");
    eq(dm.json.domain_reminders.domains[2].validity, "10 年", "seeded 10y validity auto");
    // seeding rules: only when empty and never seeded; delete never resurrects
    eq(normalizeDomainReminders({ seeded: true, domains: [] }).domains.length, 0, "seeded empty stays empty");
    eq(normalizeDomainReminders({ domains: [{ id: "x", domain: "example.org", start: "2026-01-01", expiry: "2027-01-01" }] }).domains.length, 1,
      "existing domains: no seeding on top");
    let add = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm,
      body: { action: "add", domain: "example.com", start: "2026-01-15", expiry: "2027-01-15" } });
    eq(add.status, 200, "domain add ok");
    eq(add.json.domain_reminders.domains[3].validity, "1 年", "validity years auto 1");
    eq(add.json.domain_reminders.domains[3].can_activate, true, "activate bright inside reminder window");
    add = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm,
      body: { action: "add", domain: "example.net", start: "2026-09-25", expiry: "2036-09-25" } });
    eq(add.json.domain_reminders.domains[4].validity, "10 年", "validity years auto 10");
    eq(add.json.domain_reminders.domains[4].can_activate, false, "activate grey before reminder window");
    eq(add.json.domain_reminders.domains[4].next_reminder, "2036-07-25 上午（到期前 2 个月）", "next reminder date shown");
    const dup = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm,
      body: { action: "add", domain: "example.com", start: "2026-01-15", expiry: "2027-01-15" } });
    eq(dup.status, 409, "duplicate domain rejected");
    const badDate = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm,
      body: { action: "add", domain: "example.org", start: "2027-01-15", expiry: "2026-01-15" } });
    eq(badDate.status, 400, "expiry before start rejected");
    const future = add.json.domain_reminders.domains[4];
    const earlyAct = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm,
      body: { action: "activate", id: future.id } });
    eq(earlyAct.status, 409, "activate blocked before window (grey button server-side)");
    // switch round-trip + home flag
    await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm, body: { action: "toggle", enabled: false } });
    dm = await req(envDm, "/api/settings", { headers: authDm });
    eq(dm.json.domain_reminders.enabled, false, "domain switch off persisted");
    let stDm = await req(envDm, "/api/state", { headers: authDm });
    eq(stDm.json.domain_reminder_enabled, false, "home flag off");
    eq(stDm.json.servers.length, 0, "zero servers in domain test env");
    await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm, body: { action: "toggle", enabled: true } });
    dm = await req(envDm, "/api/settings", { headers: authDm });
    eq(dm.json.domain_reminders.enabled, true, "domain switch back on persisted");
    // lead months manual
    await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm, body: { action: "lead", lead_months: 3 } });
    dm = await req(envDm, "/api/settings", { headers: authDm });
    eq(dm.json.domain_reminders.lead_months, 3, "lead months saved");
    await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm, body: { action: "lead", lead_months: 2 } });
    // cron: zero servers + monitor paused still sends, both channels
    await req(envDm, "/api/settings/monitor", { method: "POST", headers: authDm, body: { paused: true } });
    const calls = [];
    const okFetchDm = async (url) => { calls.push(String(url)); return { ok: true }; };
    let cronDm = await runCron(envDm, bj9(2026, 12, 19), okFetchDm);
    eq(cronDm.paused, true, "cron paused with domain reminders");
    eq(cronDm.domain_sent.length, 2, "paused+zero servers: both channels sent day1");
    ok(calls.some((u) => u.includes("api.telegram.org")) && calls.some((u) => u.includes("sctapi.ftqq.com")), "telegram+serverchan both called");
    calls.length = 0;
    cronDm = await runCron(envDm, bj9(2026, 12, 19) + 3600, okFetchDm);
    eq(cronDm.domain_sent.length, 0, "same day no repeat");
    cronDm = await runCron(envDm, bj9(2026, 12, 20), okFetchDm);
    eq(cronDm.domain_sent.length, 2, "day2 both channels");
    cronDm = await runCron(envDm, bj9(2026, 12, 21), okFetchDm);
    eq(cronDm.domain_sent.length, 2, "day3 both channels (3 successful days)");
    eq(cronDm.domain_sent[0].count, 3, "third successful day counted");
    cronDm = await runCron(envDm, bj9(2026, 12, 22), okFetchDm);
    ok(cronDm.domain_sent.length === 2 && cronDm.domain_sent.every((x) => x.stage === "m1"), "next stage m1 starts after lead round done");
    // activate rolls cycle, other domain untouched; undo restores
    dm = await req(envDm, "/api/settings", { headers: authDm });
    const d1 = dm.json.domain_reminders.domains.find((d) => d.domain === "example.com");
    let act = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm, body: { action: "activate", id: d1.id }, now: bj9(2026, 12, 22) });
    eq(act.json.domain_reminders.domains.find((d) => d.domain === "example.com").start, "2027-01-15", "activate rolls start");
    eq(act.json.domain_reminders.domains.find((d) => d.domain === "example.com").expiry, "2028-01-15", "activate rolls expiry +1y");
    eq(act.json.domain_reminders.domains.find((d) => d.domain === "example.com").can_activate, false, "button grey again after activate");
    eq(act.json.domain_reminders.domains.find((d) => d.domain === "example.com").can_undo, true, "undo available after activate");
    ok(act.json.domain_reminders.domains.find((d) => d.domain === "example.com").last_activated_text.includes("2026-12-22"), "last activated time shown Beijing");
    eq(act.json.domain_reminders.domains.find((d) => d.domain === "example.net").expiry, "2036-09-25", "other domain untouched by activate");
    let undo = await req(envDm, "/api/settings/domain-reminders", { method: "POST", headers: authDm, body: { action: "undo", id: d1.id } });
    eq(undo.json.domain_reminders.domains.find((d) => d.domain === "example.com").expiry, "2027-01-15", "undo restores previous cycle");
    eq(undo.json.domain_reminders.domains.find((d) => d.domain === "example.com").can_activate, true, "undo brightens button again");
    // export/import carries domain data
    const exp = await req(envDm, "/api/settings/export", { headers: authDm });
    eq(exp.json.settings.domain_reminders.domains.length, 5, "export includes seeded+added domains");
    const envDm2 = makeEnv();
    const { auth: authDm2 } = await setupAdmin(envDm2);
    const imp = await req(envDm2, "/api/settings/import", { method: "POST", headers: authDm2, body: exp.json });
    eq(imp.status, 200, "import with domains ok");
    const dm2 = await req(envDm2, "/api/settings", { headers: authDm2 });
    eq(dm2.json.domain_reminders.domains.length, 5, "import restores domains");
    eq(dm2.json.domain_reminders.lead_months, 2, "import restores lead months");
    // delete isolation
    const delId = dm2.json.domain_reminders.domains.find((d) => d.domain === "example.net").id;
    const del = await req(envDm2, "/api/settings/domain-reminders", { method: "POST", headers: authDm2, body: { action: "delete", id: delId } });
    eq(del.json.domain_reminders.domains.length, 4, "delete one domain");
    ok(del.json.domain_reminders.domains.some((d) => d.domain === "example.com"), "delete leaves other domain");
    // deleting seeded defaults never resurrects them (even deleting all)
    for (const d of [...del.json.domain_reminders.domains])
      await req(envDm2, "/api/settings/domain-reminders", { method: "POST", headers: authDm2, body: { action: "delete", id: d.id } });
    const dm3 = await req(envDm2, "/api/settings", { headers: authDm2 });
    eq(dm3.json.domain_reminders.domains.length, 0, "all deleted incl seeded: none resurrect");
  }
  {
    // ServerChan quota full -> defer, Telegram unaffected; counting from
    // first success, failed days do not count.
    const bj9 = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d, 1, 0, 0) / 1000);
    const envQ = makeEnv();
    const { auth: authQ } = await setupAdmin(envQ);
    await req(envQ, "/api/settings/alerts", { method: "POST", headers: authQ,
      body: { enabled: true, telegram: { bot_token: "tok", chat_id: "1" }, serverchan_sendkey: "key", webhook_url: "" } });
    await req(envQ, "/api/settings/domain-reminders", { method: "POST", headers: authQ,
      body: { action: "add", domain: "example.com", start: "2026-01-15", expiry: "2027-01-15" } });
    await envQ.DB.prepare("INSERT INTO settings (k,v) VALUES ('serverchan_daily',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v")
      .bind(JSON.stringify({ date: "2026-12-19", count: 5 })).run();
    const callsQ = [];
    const fetchQ = async (url) => { callsQ.push(String(url)); return { ok: true }; };
    let c = await runCron(envQ, bj9(2026, 12, 19), fetchQ);
    eq(c.domain_sent.length, 1, "quota full: only telegram day1");
    eq(c.domain_sent[0].channel, "telegram", "quota full: telegram still sent");
    ok(!callsQ.some((u) => u.includes("sctapi")), "quota full: serverchan not attempted over limit");
    c = await runCron(envQ, bj9(2026, 12, 20), fetchQ);
    eq(c.domain_sent.length, 2, "next day both send");
    eq(c.domain_sent.find((x) => x.channel === "serverchan").count, 1, "serverchan counting starts at first success");
    c = await runCron(envQ, bj9(2026, 12, 21), fetchQ);
    eq(c.domain_sent.find((x) => x.channel === "telegram").count, 3, "telegram done in 3 days");
    c = await runCron(envQ, bj9(2026, 12, 22), fetchQ);
    eq(c.domain_sent.find((x) => x.channel === "serverchan").count, 3, "serverchan completes deferred 3rd day");
    const setQ = await req(envQ, "/api/settings", { headers: authQ, now: bj9(2026, 12, 22) });
    ok(setQ.json.serverchan_today.used >= 1, "serverchan domain send counted in daily quota");
  }
  {
    // Telegram failure does not block ServerChan; simultaneous start.
    const cfg = normalizeDomainReminders({ enabled: true, lead_months: 2, domains: [
      { id: "d1", domain: "example.com", start: "2026-01-15", expiry: "2027-01-15", rounds: {} }] });
    const started = [];
    const senders = {
      telegram: async () => { started.push("tg"); await new Promise((r) => setTimeout(r, 20)); return false; },
      serverchan: async () => { started.push("sc"); return true; },
    };
    const t9 = Math.floor(Date.UTC(2026, 11, 19, 1, 0, 0) / 1000);
    const r = await runDomainReminders(cfg, t9, senders);
    eq(started.join(","), "tg,sc", "both channels started simultaneously");
    eq(r.sent.length, 1, "telegram fail, serverchan still sent");
    eq(cfg.domains[0].rounds.lead.telegram.count, 0, "failed day not counted");
    eq(cfg.domains[0].rounds.lead.serverchan.count, 1, "serverchan success counted");
    // lead=1 dedup: no duplicate lead/m1 stage
    const cfg1 = normalizeDomainReminders({ enabled: true, lead_months: 1, domains: [
      { id: "d1", domain: "example.com", start: "2026-01-15", expiry: "2027-01-15", rounds: {} }] });
    const r1 = await runDomainReminders(cfg1, Math.floor(Date.UTC(2026, 11, 16, 1, 0, 0) / 1000),
      { telegram: async () => true, serverchan: async () => true });
    eq(r1.sent.length, 2, "lead=1 single stage sends once per channel");
    ok(r1.sent.every((x) => x.stage === "lead"), "lead=1 dedup stage key");
  }

  {
    // provider + region bilingual auto lookup, cache, manual override
    eq(normalizeProvider("Oracle Cloud Infrastructure"), "Oracle", "provider oracle normalized");
    eq(normalizeProvider("Dedirock LLC"), "DediRock", "provider dedirock normalized");
    eq(normalizeProvider("NOC Operator", "HostPapa"), "DediRock", "generic org falls back to isp brand");
    eq(normalizeProvider("AS36352 HostPapa"), "DediRock", "ASN org maps to DediRock, never AS shown");
    eq(normalizeProvider("AS35913 DediPath"), "DediPath", "ASN org maps to DediPath");
    eq(normalizeProvider("AS12345"), "", "bare ASN never shown as provider");
    eq(geoView({ ip_geo: { provider: "AS36352 HostPapa" } }).provider, "DediRock", "cached AS provider normalized on view");
    eq(cityZh("San Jose", "San Jose"), "圣何塞", "city zh map san jose");
    eq(cityZh("Phoenix", "凤凰城"), "凤凰城", "city zh from api");
    const geoCalls = [];
    const geoFetch = async (url) => {
      geoCalls.push(String(url));
      const zh = String(url).includes("lang=zh-CN");
      return { ok: true, json: async () => ({ success: true, country_code: "US",
        city: zh ? "圣何塞" : "San Jose", region: "California",
        connection: { org: "Oracle Cloud Infrastructure", isp: "Oracle" } }) };
    };
    const g = await lookupIpGeo("170.9.26.154", geoFetch);
    eq(g.provider, "Oracle", "lookup provider");
    eq(g.city_zh, "圣何塞", "lookup city zh");
    eq(g.city_en, "San Jose", "lookup city en");
    ok(geoCalls.length >= 2, "lookup multi-source parallel calls");
    eq(await lookupIpGeo("192.168.1.1", geoFetch), null, "private ip never looked up");
    eq(geoNeedsLookup({ last_ip: "1.2.3.4" }, T0), true, "existing server without geo syncs");
    eq(geoNeedsLookup({ last_ip: "1.2.3.4", ip_geo: { ip: "1.2.3.4", ok: true, checked_at: T0 } }, T0 + 3600), false, "cached geo not re-looked-up");
    eq(geoNeedsLookup({ last_ip: "5.6.7.8", ip_geo: { ip: "1.2.3.4", ok: true, checked_at: T0 } }, T0), true, "ip change re-looks-up");
    eq(geoNeedsLookup({ last_ip: "1.2.3.4", ip_geo: { ip: "1.2.3.4", ok: false, checked_at: T0 } }, T0 + 61), true, "failed lookup forces retry after a minute");
    eq(geoNeedsLookup({ last_ip: "1.2.3.4", ip_geo: { ip: "1.2.3.4", ok: true, provider: "", city_en: "", checked_at: T0 } }, T0 + 3601), true, "partial lookup retries hourly");
    const gAlt = await lookupIpGeo("107.174.123.59", async (url) => {
      if (String(url).includes("ipapi.is")) return { ok: true, json: async () => ({ company: { name: "Dedirock LLC" }, location: { city: "Los Angeles", country_code: "US" } }) };
      throw new Error("blocked");
    });
    eq(gAlt.provider, "DediRock", "fallback source provider when ipwho blocked");
    eq(gAlt.city_zh, "洛杉矶", "fallback source city zh");
    const gv = geoView({ provider_manual: "我的服务商", region_zh_manual: "凤凰城",
      ip_geo: { provider: "Oracle", city_zh: "圣何塞", city_en: "San Jose" } });
    eq(gv.provider, "我的服务商", "manual provider wins");
    eq(gv.region_zh, "凤凰城", "manual region zh wins");
    eq(gv.region_en, "Phoenix", "manual chinese city pairs with its english on pill");
    // country alias/case: uk typed for Britain must become gb (flagcdn
    // has no uk.png; it showed a broken "?"), stored uk fixes on view
    eq(normalizeCountryCode("uk"), "gb", "uk alias maps to gb");
    eq(normalizeCountryCode("UK"), "gb", "country code case-insensitive");
    eq(normalizeCountryCode(" Gb "), "gb", "gb trims and lowercases");
    eq(normalizeCountryCode("US"), "us", "uppercase us normalizes");
    eq(normalizeCountryCode("英国"), "gb", "chinese country name maps to gb");
    eq(normalizeCountryCode("gbr"), "gb", "alpha-3 gbr maps to gb");
    eq(normalizeCountryCode(""), "", "empty country stays empty");
    eq(normalizeCountryCode("u1"), "", "invalid country rejected");
    eq(cityZh("Slough", "Slough"), "斯劳", "slough chinese name, english not echoed as zh");
    eq(cityZh("Nowhereville", "Nowhereville"), "", "unknown city zh empty not english");
    const gvUk = geoView({ region_zh_manual: "伦敦", region_en_manual: "Slough",
      ip_geo: { provider: "Oracle", city_zh: "Slough", city_en: "Slough" } });
    eq(gvUk.region_zh, "伦敦", "hand-typed chinese city shows as typed");
    eq(gvUk.region_en, "London", "manual chinese pairs with London, not auto Slough");
    eq(cityEn("伦敦"), "London", "city en reverse map london");
    eq(cityEn("伦敦市"), "London", "hand-typed london with city suffix pairs");
    eq(cityEn("英国伦敦"), "London", "hand-typed prefixed london pairs");
    eq(geoView({ region_zh_manual: "伦敦市", region_en_manual: "Slough" }).region_en, "London", "stale Slough does not block London pairing");
    const gvCustom = geoView({ region_zh_manual: "我的城市" });
    eq(gvCustom.region_zh, "我的城市", "custom chinese region alone");
    eq(gvCustom.region_en, "", "only one region known shows only one");
    const gvEnOnly = geoView({ region_en_manual: "Slough" });
    eq(gvEnOnly.region_zh, "斯劳", "manual english pairs with chinese counterpart");
    eq(gvEnOnly.region_en, "Slough", "manual english shows as typed");
    const gvAuto = geoView({ ip_geo: { provider: "Oracle", city_zh: "Slough", city_en: "Slough" } });
    eq(gvAuto.region_zh, "斯劳", "cached english city_zh re-derived to chinese");
    eq(gvAuto.region_en, "Slough", "auto english shows when chinese not hand-typed");
    // Alex real device 2026-12-31: city only in name / wrong field
    eq(geoView({ name: "伦敦", ip_geo: { city_en: "Slough" } }).region_zh, "伦敦", "name city london zh");
    eq(geoView({ name: "伦敦", ip_geo: { city_en: "Slough" } }).region_en, "London", "name city pairs London over auto Slough");
    eq(geoView({ name: "圣何塞01", ip_geo: { city_en: "Slough" } }).region_en, "San Jose", "name city with suffix pairs");
    eq(geoView({ region_en_manual: "伦敦" }).region_zh, "伦敦", "chinese in english field zh");
    eq(geoView({ region_en_manual: "伦敦" }).region_en, "London", "chinese in english field pairs London");
    eq(geoView({ region_zh_manual: "London" }).region_zh, "伦敦", "english in chinese field zh");
    eq(geoView({ region_zh_manual: "London" }).region_en, "London", "english in chinese field en");
    // integration: existing archive with known IP auto-syncs on /api/state,
    // second view uses cache (no extra lookup), manual override persists
    const envG = makeEnv(); const { auth: authG } = await setupAdmin(envG);
    const cg = await req(envG, "/api/settings/servers", { method: "POST", headers: authG, body: { id: "dd2", name: "DD", country: "us" } });
    await envG.DB.prepare("UPDATE servers SET data = ? WHERE id = 'dd2'")
      .bind(JSON.stringify({ ...cg.json.server, last_ip: "107.174.123.59" })).run();
    let callsG = 0;
    const fetchG = async (url) => { callsG++; const zh = String(url).includes("lang=zh-CN");
      return { ok: true, json: async () => ({ success: true, country_code: "US",
        city: zh ? "洛杉矶" : "Los Angeles", connection: { org: "Dedirock LLC", isp: "Dedirock" } }) }; };
    const stG = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    const dd2 = stG.json.servers.find((x) => x.id === "dd2");
    eq(dd2.provider, "DediRock", "existing server provider auto-synced on state");
    eq(dd2.region_zh, "洛杉矶", "existing server region zh auto-synced");
    eq(dd2.region_en, "Los Angeles", "existing server region en auto-synced");
    const callsAfterFirst = callsG;
    await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    eq(callsG, callsAfterFirst, "cached: no lookup on later views");
    await req(envG, "/api/settings/servers/dd2", { method: "PUT", headers: authG,
      body: { provider_manual: "手动商", region_zh_manual: "圣何塞", region_en_manual: "San Jose" } });
    const stG2 = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    const dd2b = stG2.json.servers.find((x) => x.id === "dd2");
    eq(dd2b.provider, "手动商", "manual provider shown on card");
    eq(dd2b.region_zh, "圣何塞", "manual region shown on card");
    eq(dd2b.region_en, "San Jose", "manual chinese+english bilingual on card");
    await req(envG, "/api/settings/servers/dd2", { method: "PUT", headers: authG, body: { country: "UK" } });
    const stUk = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    eq(stUk.json.servers.find((x) => x.id === "dd2").country, "gb", "saved UK normalized to gb for flag");
    const setUk = await req(envG, "/api/settings", { headers: authG, fetchFn: fetchG });
    eq(setUk.json.servers.find((x) => x.id === "dd2").country, "gb", "settings country shows normalized gb");
    // Alex real device: region zh typed 伦敦 while English field still
    // held auto Slough -> save pairs London, card shows 伦敦/London
    await req(envG, "/api/settings/servers/dd2", { method: "PUT", headers: authG,
      body: { region_zh_manual: "伦敦", region_en_manual: "Slough" } });
    const setLon = await req(envG, "/api/settings", { headers: authG, fetchFn: fetchG });
    eq(setLon.json.servers.find((x) => x.id === "dd2").region_en_manual, "London", "save pairs london over stale slough");
    const stLon = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    eq(stLon.json.servers.find((x) => x.id === "dd2").region_zh, "伦敦", "card region zh london");
    eq(stLon.json.servers.find((x) => x.id === "dd2").region_en, "London", "card region en london shown");
    await req(envG, "/api/settings/servers/dd2", { method: "PUT", headers: authG,
      body: { provider_manual: "", region_zh_manual: "", region_en_manual: "" } });
    const stG3 = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    eq(stG3.json.servers.find((x) => x.id === "dd2").provider, "DediRock", "clearing manual restores auto");
    ok(DASHBOARD_HTML.includes("providerPrefix") && DASHBOARD_HTML.includes("regionBadge"), "dashboard provider prefix + region badge");
    ok(DASHBOARD_HTML.includes('flagCc') && DASHBOARD_HTML.includes('=== "uk" ? "gb"'), "dashboard flag uk alias to gb");
    ok(DASHBOARD_HTML.includes("regionbadge") && DASHBOARD_HTML.includes("flex-direction: column") && DASHBOARD_HTML.includes("rzh") && DASHBOARD_HTML.includes("ren"), "region pill stacked zh over en");
    ok(DASHBOARD_HTML.includes(".regionbadge { margin-left: auto; margin-right: 0;") && DASHBOARD_HTML.includes(".osline .uptime { margin-left: auto;"), "scheme A: region pill first line right, uptime second line right");
    ok(DASHBOARD_HTML.includes(".head { display: flex; align-items: center; gap: 7px; flex-wrap: wrap;") && DASHBOARD_HTML.includes("flex: none; max-width: 100%"), "long provider name wraps region pill instead of truncating");
    ok(SETTINGS_HTML.includes("f_provider_") && SETTINGS_HTML.includes("f_region_zh_") && SETTINGS_HTML.includes("provider_manual"), "settings manual provider/region fields");
    // settings server list name syncs provider+manual like home (no dup)
    const dnFn = SETTINGS_HTML.match(/function srvDisplayName\(s\)\{[^}]+\}/);
    ok(!!dnFn, "settings srvDisplayName helper present");
    const srvDisplayName = eval("(" + dnFn[0].replace("function srvDisplayName", "function") + ")");
    eq(srvDisplayName({ name: "DD", provider: "DediRock" }), "DediRock DD", "settings list provider+manual");
    eq(srvDisplayName({ name: "CC", provider: "MULTACOM" }), "MULTACOM CC", "settings list provider+manual cc");
    eq(srvDisplayName({ name: "Oracle Osaka", provider: "Oracle" }), "Oracle Osaka", "settings list no duplicate provider");
    eq(srvDisplayName({ name: "DD", provider: "" }), "DD", "settings list manual only before lookup");
    ok(SETTINGS_HTML.includes("srvDisplayHtml(s)") && SETTINGS_HTML.includes("esc(srvDisplayName(s))"), "settings summary + pairing option use display name");
    const setG = await req(envG, "/api/settings", { headers: authG, fetchFn: fetchG });
    eq(setG.json.servers.find((x) => x.id === "dd2").provider, "DediRock", "settings API carries provider for list name");
    // blank manual name is allowed: home/settings show provider only, no ID refill
    eq(srvDisplayName({ id: "dd2", name: "", provider: "DediRock" }), "DediRock", "settings blank name provider only");
    eq(srvDisplayName({ id: "dd2", name: "  ", provider: "" }), "dd2", "settings blank name+provider falls back to id");
    const sufFn = SETTINGS_HTML.match(/function srvIdSuffix\(s\)\{[^}]+\}/);
    ok(!!sufFn, "settings srvIdSuffix helper present");
    const esc = (x) => String(x == null ? "" : x); const srvIdSuffix = eval("(" + sufFn[0].replace("function srvIdSuffix", "function") + ")");
    eq(srvIdSuffix({ id: "DD", name: "" }), "", "settings title blank name hides id suffix");
    eq(srvIdSuffix({ id: "DD", name: "  " }), "", "settings title whitespace name hides id suffix");
    eq(srvIdSuffix({ id: "DD", name: "DD" }), "（DD）", "settings title named keeps id suffix");
    ok(SETTINGS_HTML.includes("srvDisplayHtml(s)+srvIdSuffix(s)"), "settings summary uses conditional id suffix");
    await req(envG, "/api/settings/servers/dd2", { method: "PUT", headers: authG, body: { name: "" } });
    const stBlank = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    const blankSrv = stBlank.json.servers.find((x) => x.id === "dd2");
    eq(blankSrv.name, "", "blank name saved, not refilled with id");
    eq(blankSrv.display_name, "DediRock", "home blank name display provider only");
    const setBlank = await req(envG, "/api/settings", { headers: authG, fetchFn: fetchG });
    eq(setBlank.json.servers.find((x) => x.id === "dd2").name, "", "settings blank name round-trip");
    ok(DASHBOARD_HTML.includes("s.name || (s.provider"), "dashboard blank name provider-only rendering");
    await req(envG, "/api/settings/servers/dd2", { method: "PUT", headers: authG, body: { name: "DD" } });
    const stNamed = await req(envG, "/api/state", { headers: authG, fetchFn: fetchG });
    eq(stNamed.json.servers.find((x) => x.id === "dd2").display_name, "DediRock DD", "renaming back restores provider+name");
  }

  // --- traffic GiB accounting + events collapse switch (2026-12-29) ---
  {
    eq(quotaBytes({ quota_gb: 2000 }), 2048 * GIB, "legacy 2000 quota -> 2048 GiB");
    eq(quotaBytes({ quota_gb: 4000 }), 4096 * GIB, "legacy 4000 quota -> 4096 GiB");
    eq(quotaBytes({ quota_gb: 10000 }), 10240 * GIB, "legacy Oracle 10000 quota -> 10240 GiB");
    eq(quotaBytes({ quota_gb: 2000, quota_unit: "gib" }), 2000 * GIB, "marked gib 2000 stays 2000 GiB");
    eq(quotaBytes({ quota_gb: 2048, quota_unit: "gib" }), 2048 * GIB, "gib 2048 quota bytes");
    const mig = migrateLegacyQuota({ quota_gb: 2000 });
    eq(mig.quota_gb, 2048, "legacy quota migrated in place");
    eq(mig.quota_unit, "gib", "legacy quota marked gib");
    eq(migrateLegacyQuota(mig).quota_gb, 2048, "quota migration idempotent");
    // provider screenshot bytes format to provider numbers, labelled GB/TB
    eq(fmtTrafficGb(101222534407 + 176343267342), "258.50 GB", "DediRock vnStat bytes -> 258.50 GB");
    eq(fmtTrafficGb(2048 * GIB), "2.00 TB", "2048 GiB -> 2.00 TB");
    eq(fmtTrafficGb(4096 * GIB), "4.00 TB", "4096 GiB -> 4.00 TB");
    eq(fmtTrafficGb(10240 * GIB), "10.00 TB", "Oracle 10240 GiB -> 10.00 TB");
    eq(fmtGb(100 * GIB), "100.00 GB", "disk 100 GiB -> 100.00 GB");
    eq(fmtGb(102890000000), "95.82 GB", "Oracle 100G volume df bytes -> 95.82 GB GiB display");
    // spec totals （开机规格）: entered total shows exactly, blank = measured
    eq(fmtGb(specTotalBytes({ spec_disk_gb: 100 }, "disk", 102890000000)), "100.00 GB", "spec disk 100 shows 100.00 GB");
    eq(specTotalBytes({ spec_mem_gb: 12 }, "mem", 12500000000), 12 * 1000 ** 3, "spec mem 12 -> 12.00 GB fmtBytes basis");
    eq(specTotalBytes({}, "disk", 102890000000), 102890000000, "no spec disk = measured");
    eq(specTotalBytes({ spec_mem_gb: 0 }, "mem", 12500000000), 12000000000, "spec mem 0 = auto whole spec");
    ok(SETTINGS_HTML.includes("规格总量（按开机输入显示）") && SETTINGS_HTML.includes("f_spec_mem_") && SETTINGS_HTML.includes("f_spec_disk_"), "settings spec total fields");
    // whole-disk auto: agent reports block device size, no manual fill needed
    eq(fmtGb(specTotalBytes({}, "disk", 95.82 * GIB, 100 * GIB)), "100.00 GB", "whole disk 100G shows 100.00 without manual spec");
    eq(fmtGb(specTotalBytes({ spec_disk_gb: 90 }, "disk", 95.82 * GIB, 100 * GIB)), "90.00 GB", "manual disk spec overrides whole disk");
    eq(specTotalBytes({}, "disk", 95.82 * GIB, 0), 95.82 * GIB, "old agent no device size = measured df");
    eq(autoSpecGb({}, "disk", 95.82 * GIB, 100 * GIB), 100, "auto disk spec 100");
    eq(specTotalBytes({}, "mem", 12500000000), 12 * 1000 ** 3, "mem auto whole spec 12G");
    eq(specTotalBytes({ spec_mem_gb: 16 }, "mem", 12500000000), 16 * 1000 ** 3, "manual mem spec overrides auto");
    ok(AGENT_SH.includes("disk_device_total") && AGENT_SH.includes("blockdev"), "agent reports whole disk size");
    ok(DASHBOARD_HTML.includes("function fmtTraffic"), "dashboard fmtTraffic present");
    ok(DASHBOARD_HTML.includes("fmtTraffic(totalUsed)") && DASHBOARD_HTML.includes("fmtTraffic(s.monthly.used)") && DASHBOARD_HTML.includes("fmtTraffic(s.monthly.quota)"), "home total + monthly traffic use GiB formatting");
    ok(DASHBOARD_HTML.includes("fmtBytes(s.mem_used)"), "memory formatting untouched");
    ok(DASHBOARD_HTML.includes("fmtTraffic(s.disk_used)") && DASHBOARD_HTML.includes("fmtTraffic(s.disk_total)"), "disk used/total GiB formatting");
    ok(DASHBOARD_HTML.includes('kind === "disk" ? fmtTraffic : fmtBytes') && DASHBOARD_HTML.includes("resCur(st, it.k)"), "resource compare disk GiB, memory unchanged");
    ok(DASHBOARD_HTML.includes('id="eventsToggle"') && DASHBOARD_HTML.includes("显示日志") && DASHBOARD_HTML.includes("events_visible") && DASHBOARD_HTML.includes("setEventsVisible"), "events collapse switch + remembered choice");
    ok(DASHBOARD_HTML.includes(".evswitch input:checked ~ .track { background: #30d158; }"), "events switch Apple green");
    ok(AGENT_SH.includes('tr.get("month") or tr.get("months")'), "agent vnstat month/months compatible");
    ok(SETTINGS_HTML.includes("2TB 填 2048"), "settings quota hint provider numbers");
    // legacy archive end-to-end: import 2000 -> settings shows 2048, state quota 2 TiB
    const envT = makeEnv(); const { auth: authT } = await setupAdmin(envT, "Traffic!Pass1");
    await req(envT, "/api/settings/import", { method: "POST", headers: authT, body: { config: { servers: [{ id: "dd", name: "DD", token: "tok-dd", quota_gb: 2000, reset_day: 1, net_mode: "both" }] } } });
    const setT = await req(envT, "/api/settings", { headers: authT });
    eq(setT.json.servers.find((x) => x.id === "dd").quota_gb, 2048, "imported legacy quota shows 2048 in settings");
    await req(envT, "/api/report", { method: "POST", headers: { "X-Token": "tok-dd" }, body: agentPayload({ vnstat_rx: 101222534407, vnstat_tx: 176343267342 }) });
    const stT = await req(envT, "/api/state", { headers: authT });
    const ddT = stT.json.servers.find((x) => x.id === "dd");
    eq(ddT.monthly.quota, 2048 * GIB, "state quota is 2048 GiB bytes");
    eq(ddT.monthly.used, 101222534407 + 176343267342, "vnstat calibration fills monthly used to provider bytes");
    ok(Math.abs(ddT.monthly.pct - 12.6) < 0.05, "monthly pct matches provider 12.6%");
    // saving from settings (2048 shown) must not re-convert
    await req(envT, "/api/settings/servers/dd", { method: "PUT", headers: authT, body: { quota_gb: 2048 } });
    const setT2 = await req(envT, "/api/settings", { headers: authT });
    eq(setT2.json.servers.find((x) => x.id === "dd").quota_gb, 2048, "settings save does not double-convert quota");
    // official used calibration beside quota, empty by default
    ok(SETTINGS_HTML.includes("官方已用校准 GB（留空不改）") && SETTINGS_HTML.includes("quotapair") &&
       SETTINGS_HTML.includes('id="f_cal_') && SETTINGS_HTML.includes('value="" placeholder="如 258.50"'),
       "calibration field beside quota, empty by default");
    ok(!SETTINGS_HTML.includes("本周期已用起点"), "old used-offset field replaced by calibration");
    ok(SETTINGS_HTML.indexOf("月流量上限 GB（2TB=2048）") < SETTINGS_HTML.indexOf("官方已用校准 GB"),
       "calibration right after monthly quota");
    ok(Math.abs(setT2.json.servers.find((x) => x.id === "dd").monthly_used_gb - 258.5) < 0.01,
       "settings shows panel current monthly used GB");
    const usedOf = async () => (await req(envT, "/api/state", { headers: authT })).json.servers.find((x) => x.id === "dd").monthly.used;
    await req(envT, "/api/settings/servers/dd", { method: "PUT", headers: authT, body: { official_used_gb: 260 } });
    eq(await usedOf(), 260 * GIB, "calibration aligns monthly used to official 260 GB");
    await req(envT, "/api/settings/servers/dd", { method: "PUT", headers: authT, body: { quota_gb: 2048 } });
    eq(await usedOf(), 260 * GIB, "saving with calibration empty leaves used unchanged");
    await req(envT, "/api/settings/servers/dd", { method: "PUT", headers: authT, body: { official_used_gb: 261 } });
    eq(await usedOf(), 261 * GIB, "re-calibration replaces delta, never stacks");
    // vnStat baseline grows later: absorbed, calibrated total does not jump
    await req(envT, "/api/report", { method: "POST", headers: { "X-Token": "tok-dd" },
      body: agentPayload({ vnstat_rx: 101222534407 + 5 * GIB, vnstat_tx: 176343267342 + 5 * GIB }) });
    eq(await usedOf(), 261 * GIB, "later vnStat baseline absorbed into calibration");
    await req(envT, "/api/settings/servers/dd", { method: "PUT", headers: authT, body: { official_used_gb: 0 } });
    eq(await usedOf(), 101222534407 + 176343267342 + 10 * GIB, "calibration 0 clears back to vnStat total");
    const badCal = await req(envT, "/api/settings/servers/dd", { method: "PUT", headers: authT, body: { official_used_gb: -1 } });
    eq(badCal.status, 400, "negative calibration rejected");
    // grouped server settings layout on desktop and phone
    ok(SETTINGS_HTML.includes("@media(max-width:1023px)") && SETTINGS_HTML.includes("@media(min-width:1024px)") &&
       !SETTINGS_HTML.includes(".srvgroup{display:none}"),
       "server group headings shown on phone and desktop");
    ok(["基本信息","流量","日期与类型","限速与断流","开关"].every((g)=>SETTINGS_HTML.includes('<div class="srvgroup">'+g+"</div>")),
       "server settings has all five group headings");
    ok(SETTINGS_HTML.includes(".srvform .grid{grid-template-columns:repeat(6,minmax(0,1fr))") &&
       SETTINGS_HTML.includes('class="c4 m4"><label>名称') &&
       SETTINGS_HTML.includes('class="c6 m3"><label>地区中文') &&
       SETTINGS_HTML.includes('class="c4 m2"><label>计费方式') &&
       SETTINGS_HTML.includes('class="c4 m3"><label>到期日') &&
       SETTINGS_HTML.includes('class="c4 m3"><label>手动开通日期') &&
       SETTINGS_HTML.includes('.srvform .datebtn{font-size:14.5px;padding:9px 6px;min-height:41px}') &&
       SETTINGS_HTML.includes('.srvform input,.srvform select{min-width:0;max-width:100%') &&
       SETTINGS_HTML.includes('class="c4 m2"><label>限速触发') &&
       SETTINGS_HTML.includes('class="srvbtns"'),
       "phone grouped layout: compact side-by-side fields and one button row");
    ok(SETTINGS_HTML.indexOf("基本信息") < SETTINGS_HTML.indexOf("ID（可后期修改") < SETTINGS_HTML.indexOf("名称（可后期修改") && SETTINGS_HTML.indexOf("基本信息") < SETTINGS_HTML.indexOf("ID（可后期修改") &&
       SETTINGS_HTML.indexOf("srvgroup\">流量") < SETTINGS_HTML.indexOf("月流量上限 GB（2TB=2048）") &&
       SETTINGS_HTML.indexOf("日期与类型") < SETTINGS_HTML.indexOf("到期日（清空=无限期）") &&
       SETTINGS_HTML.indexOf("限速与断流") < SETTINGS_HTML.indexOf("限速触发 %") &&
       SETTINGS_HTML.indexOf("srvgroup\">开关") < SETTINGS_HTML.indexOf("显示存活 / 在线天数"),
       "group headings sit before their fields, field order unchanged");
    // custom date picker: no native date input anywhere (iOS pre-fills
    // today on open+dismiss); empty shows 未设置, only a day tap writes.
    ok(!SETTINGS_HTML.includes('type="date"'), "settings has no native date input");
    ok(SETTINGS_HTML.includes('data-date-for="n_expire"') &&
       SETTINGS_HTML.includes('data-date-for="nd_start"') &&
       SETTINGS_HTML.includes('data-date-for="nd_expiry"') &&
       SETTINGS_HTML.includes('dateField("f_expire_"+s.id,"到期日"') &&
       SETTINGS_HTML.includes('dateField("f_created_"+s.id,"手动开通日期"') &&
       SETTINGS_HTML.includes('dateField("dm_start_"+d.id,"开始时间"') &&
       SETTINGS_HTML.includes('dateField("dm_expiry_"+d.id,"到期时间"'),
       "every settings date field uses the custom picker");
    ok(SETTINGS_HTML.includes('id="date_wrap"') &&
       SETTINGS_HTML.includes("点具体某一天才填入；点空白处、下滑或取消，都不填。") &&
       SETTINGS_HTML.includes("今天只蓝圈标出，不会自动填") &&
       SETTINGS_HTML.includes(".dateday.today{box-shadow:inset 0 0 0 2px #2563eb") &&
       SETTINGS_HTML.includes(".dateday.sel{background:#2563eb") &&
       SETTINGS_HTML.includes('onclick="closeDatePicker()">取消</button>') &&
       SETTINGS_HTML.includes("if(event.target===this)closeDatePicker()") &&
       SETTINGS_HTML.includes('ev.key==="Escape"') &&
       SETTINGS_HTML.includes("clear.disabled=!datePick.selected"),
       "picker: today outline only, cancel/backdrop/Esc write nothing, clear disabled when empty");
    {
      const script = [...SETTINGS_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
      const helpers = new Function(script.split("async function load")[0] +
        ";return {parseYmd,fmtYmd,dateLabel,dateField};")();
      eq(helpers.dateLabel(""), "未设置", "empty date label is 未设置");
      eq(helpers.dateLabel("2027-09-27"), "2027年9月27日", "date label zh format");
      eq(helpers.dateLabel("2026-02-30"), "未设置", "invalid date label falls back to 未设置");
      eq(helpers.fmtYmd(2026, 11, 5), "2026-12-05", "fmtYmd zero-pads");
      const emptyField = helpers.dateField("f_created_dd", "手动开通日期", "");
      ok(emptyField.includes('type="hidden" id="f_created_dd" value=""') &&
         emptyField.includes('class="datebtn empty"') && emptyField.includes(">未设置</button>"),
         "empty date field: hidden empty value + 未设置 button", emptyField);
      const filledField = helpers.dateField("f_expire_dd", "到期日", "2027-09-27");
      ok(filledField.includes('value="2027-09-27"') && filledField.includes(">2027年9月27日</button>") &&
         !filledField.includes("datebtn empty"),
         "filled date field keeps ISO value + zh display", filledField);
    }
    ok(THEME_CSS.includes('html[data-theme="dark"] .datesheet') &&
       THEME_CSS.includes('html[data-theme="light"] .datebtn'),
       "date picker follows Beijing light/dark theme");
    ok(SETTINGS_HTML.includes("srv srvform") && SETTINGS_HTML.includes("srvswitches") &&
       SETTINGS_HTML.includes("grid-template-columns:repeat(12,1fr)") &&
       SETTINGS_HTML.includes(".srvswitches{display:grid;grid-template-columns:1fr 1fr"),
       "desktop 12-column field grid and two-column switch cards");
  }

  // --- home 按种类 grouping + editable labels + IPv4/IPv6/双栈 badge ---
  {
    ok(DASHBOARD_HTML.includes('class="viewseg"') && DASHBOARD_HTML.includes("手动顺序") &&
       DASHBOARD_HTML.includes("按种类") && DASHBOARD_HTML.includes("home_view_mode") &&
       DASHBOARD_HTML.includes('class="grouphead"') && DASHBOARD_HTML.includes("group_labels"),
       "home manual/kind segmented switch + group heads + labels from state");
    ok(DASHBOARD_HTML.includes(".viewseg button.on { background: #2563eb; color: #fff;") &&
       DASHBOARD_HTML.includes(".viewseg button.on { background: #0a84ff; color: #fff;"),
       "selected manual/kind segment is blue with white text (light and dark)");
    ok(DASHBOARD_HTML.includes(".ipbadge.v4") && DASHBOARD_HTML.includes(".ipbadge.v6") &&
       DASHBOARD_HTML.includes(".ipbadge.dual") && DASHBOARD_HTML.includes("双栈"),
       "ip badge v4/v6/dual styles");
    ok(DASHBOARD_HTML.includes("minmax(min(330px, 100%), 1fr)"),
       "grid wraps and never overflows narrow phones");
    ok(SETTINGS_HTML.includes('id="s_gl_oracle"') && SETTINGS_HTML.includes('id="s_gl_aws"') &&
       SETTINGS_HTML.includes('id="s_gl_vps"') && SETTINGS_HTML.includes("首页分组名"),
       "settings appearance editable group labels");
    // Oracle/AWS label fields hidden until such a server exists: wrappers
    // start display:none (no flash before load), syncGroupLabelFields
    // shows each only when a matching server is present, inputs stay in
    // the DOM so saving appearance never clears a hidden name.
    ok(SETTINGS_HTML.includes('id="s_gl_oracle_wrap" style="display:none"') &&
       SETTINGS_HTML.includes('id="s_gl_aws_wrap" style="display:none"') &&
       !SETTINGS_HTML.includes('id="s_gl_vps_wrap"'),
       "oracle/aws label fields hidden by default, vps field always shown");
    const mSync = SETTINGS_HTML.match(/function srvGroupKind\(s\)\{[\s\S]*?\n\}\nasync function load\(\)/);
    ok(!!mSync, "srvGroupKind/syncGroupLabelFields logic found");
    if (mSync) {
      const wraps = { s_gl_oracle_wrap: { style: { display: "none" } },
                      s_gl_aws_wrap: { style: { display: "none" } } };
      const runSync = (servers) => new Function("DATA", "document",
        mSync[0].replace(/\nasync function load\(\)$/, "") +
        ";syncGroupLabelFields();return srvGroupKind;")(
        { servers }, { getElementById: (id) => wraps[id] });
      const kindOf = runSync([{ server_type: "vps", provider: "DediRock", name: "", id: "dd" }]);
      eq(wraps.s_gl_oracle_wrap.style.display, "none", "no oracle server: oracle label field hidden");
      eq(wraps.s_gl_aws_wrap.style.display, "none", "no aws server: aws label field hidden");
      eq(kindOf({ server_type: "oracle", name: "x" }), "oracle", "settings kind oracle by type");
      eq(kindOf({ server_type: "vps", provider: "Amazon AWS", name: "日本" }), "aws", "settings kind aws by provider");
      eq(kindOf({ server_type: "vps", name: "clawserver" }), "vps", "settings kind aws substring is not aws");
      runSync([{ server_type: "oracle", name: "甲骨文", id: "o1" },
               { server_type: "vps", provider: "DediRock", name: "", id: "dd" }]);
      eq(wraps.s_gl_oracle_wrap.style.display, "", "oracle server exists: oracle label field shown");
      eq(wraps.s_gl_aws_wrap.style.display, "none", "still no aws server: aws label field hidden");
      runSync([{ server_type: "vps", name: "AWS 韩国", id: "a1" }]);
      eq(wraps.s_gl_oracle_wrap.style.display, "none", "oracle removed: oracle label field hidden again");
      eq(wraps.s_gl_aws_wrap.style.display, "", "aws server exists: aws label field shown");
      runSync([]);
      eq(wraps.s_gl_aws_wrap.style.display, "none", "no servers: aws label field hidden");
    }
    ok(AGENT_SH.includes("ip_family()") && AGENT_SH.includes('ip4addr=$(ip_family 4)') &&
       AGENT_SH.includes('ip6addr=$(ip_family 6)') && AGENT_SH.includes('"ip4":"%s","ip6":"%s"'),
       "agent reports ip4/ip6 separately");
    // execute kind + badge logic from the shipped dashboard
    const mKind = DASHBOARD_HTML.match(/function serverKind\(s\) \{[\s\S]*?\n\}\nfunction setHomeViewMode/);
    const mBadge = DASHBOARD_HTML.match(/function ipBadgeHtml\(s\) \{[\s\S]*?\n\}\nfunction render/);
    ok(!!mKind && !!mBadge, "serverKind/ipBadgeHtml logic found");
    if (mKind && mBadge) {
      const fns = new Function("esc",
        mKind[0].replace(/\nfunction setHomeViewMode$/, "") + "\n" +
        mBadge[0].replace(/\nfunction render$/, "") +
        ";return { serverKind, ipBadgeHtml };")((x) => String(x));
      eq(fns.serverKind({ server_type: "oracle", name: "x" }), "oracle", "kind oracle by type");
      eq(fns.serverKind({ server_type: "vps", provider: "Amazon AWS", name: "日本" }), "aws", "kind aws by provider");
      eq(fns.serverKind({ server_type: "vps", name: "AWS 韩国" }), "aws", "kind aws by name");
      eq(fns.serverKind({ server_type: "vps", provider: "DediRock", name: "" }), "vps", "kind plain vps");
      eq(fns.serverKind({ server_type: "vps", name: "clawserver" }), "vps", "kind aws substring inside word is not aws");
      ok(fns.ipBadgeHtml({ ip4: "203.0.113.7", ip6: "" }).includes("ipbadge v4"), "badge ipv4 only");
      ok(fns.ipBadgeHtml({ ip4: "", ip6: "2001:db8::7" }).includes("ipbadge v6"), "badge ipv6 only shows v6");
      const dual = fns.ipBadgeHtml({ ip4: "203.0.113.7", ip6: "2001:db8::7" });
      ok(dual.includes("ipbadge dual") && dual.includes("双栈") && dual.includes("203.0.113.7"), "badge dual shows v4 + 双栈");
      ok(fns.ipBadgeHtml({ ip: "2001:db8::9" }).includes("ipbadge v6"), "badge legacy ip shape v6");
      eq(fns.ipBadgeHtml({}), "", "badge empty when no ip");
      ok(fns.ipBadgeHtml({ ip4: "203.0.113.7", ip6: "" }).includes('class="netip"'), "ip span netip class for centering");
      ok(DASHBOARD_HTML.includes(".net .netip { flex: 1 1 auto; white-space: nowrap; text-align: center; }"), "netip centered in remaining blank css");
      const mOrd = DASHBOARD_HTML.match(/function orderedCarrierPings\(pings\) \{[\s\S]*?\n\}\nfunction ipBadgeHtml/);
      ok(!!mOrd, "orderedCarrierPings logic found");
      if (mOrd) {
        const ord = new Function(mOrd[0].replace(/\nfunction ipBadgeHtml$/, "") + ";return orderedCarrierPings;")();
        eq(ord([{ label: "电信" }, { label: "移动" }, { label: "联通" }]).map((x) => x.label).join(","), "电信,移动,联通", "carrier order mobile before unicom");
        eq(ord([{ label: "移动" }, { label: "联通" }, { label: "电信" }]).map((x) => x.label).join(","), "电信,移动,联通", "carrier order normalized regardless of report order");
      }
      ok(DASHBOARD_HTML.includes("const pills = orderedPings.map") && DASHBOARD_HTML.includes("const lossRow = orderedPings.map"), "latency and loss rows share carrier order");
    }
    // end-to-end: labels default -> edit -> state/settings -> clear restores default;
    // dual-stack report -> state ip4/ip6; v6-only report clears ip4
    const envG = makeEnv(); const { auth: authG } = await setupAdmin(envG, "Group!Pass1");
    const st0 = await req(envG, "/api/state", { headers: authG });
    eq(st0.json.group_labels.oracle, "甲骨文 Oracle", "group label default oracle");
    eq(st0.json.group_labels.aws, "AWS", "group label default aws");
    eq(st0.json.group_labels.vps, "普通 VPS", "group label default vps");
    const save = await req(envG, "/api/settings/appearance", { method: "POST", headers: authG,
      body: { group_labels: { oracle: "甲骨文机", aws: "亚马逊", vps: "其他" } } });
    eq(save.json.group_labels.oracle, "甲骨文机", "group label saved oracle");
    const st1 = await req(envG, "/api/state", { headers: authG });
    eq(st1.json.group_labels.aws, "亚马逊", "state carries edited group labels");
    const setG = await req(envG, "/api/settings", { headers: authG });
    eq(setG.json.group_labels.vps, "其他", "settings carries edited group labels");
    const clear = await req(envG, "/api/settings/appearance", { method: "POST", headers: authG,
      body: { group_labels: { oracle: "", aws: "  ", vps: "" } } });
    eq(clear.json.group_labels.oracle, "甲骨文 Oracle", "clearing group label restores default");
    eq(clear.json.group_labels.vps, "普通 VPS", "clearing vps label restores default");
    await req(envG, "/api/settings/servers", { method: "POST", headers: authG,
      body: { id: "dual1", name: "双栈机", quota_gb: 2048, reset_day: 1 } });
    const setG2 = await req(envG, "/api/settings", { headers: authG });
    const tokG = setG2.json.servers.find((x) => x.id === "dual1").token;
    await req(envG, "/api/report", { method: "POST", headers: { "X-Token": tokG },
      body: agentPayload({ ip: "203.0.113.7", ip4: "203.0.113.7", ip6: "2001:db8::7" }) });
    let srvG = (await req(envG, "/api/state", { headers: authG })).json.servers.find((x) => x.id === "dual1");
    eq(srvG.ip4, "203.0.113.7", "state ip4 from dual report");
    eq(srvG.ip6, "2001:db8::7", "state ip6 from dual report");
    eq(srvG.ip, "203.0.113.7", "state display ip prefers v4");
    await req(envG, "/api/report", { method: "POST", headers: { "X-Token": tokG }, now: T0 + 60,
      body: agentPayload({ ip: "2001:db8::7", ip4: "", ip6: "2001:db8::7", rx_total: 1001000000, tx_total: 2001000000 }) });
    srvG = (await req(envG, "/api/state", { headers: authG, now: T0 + 60 })).json.servers.find((x) => x.id === "dual1");
    eq(srvG.ip4, "", "v6-only report clears ip4");
    eq(srvG.ip, "2001:db8::7", "v6-only display ip is v6");
    // old agent (no ip4/ip6 fields) must not wipe known addresses
    await req(envG, "/api/report", { method: "POST", headers: { "X-Token": tokG }, now: T0 + 120,
      body: agentPayload({ ip: "2001:db8::7", rx_total: 1002000000, tx_total: 2002000000 }) });
    srvG = (await req(envG, "/api/state", { headers: authG, now: T0 + 120 })).json.servers.find((x) => x.id === "dual1");
    eq(srvG.ip6, "2001:db8::7", "old agent report keeps known ip6");
  }

  // --- custom groups + in-group manual order + hint further down ---
  {
    ok(SETTINGS_HTML.includes("＋ 新增分组") && SETTINGS_HTML.includes("选服务器（") &&
       SETTINGS_HTML.includes("openGroupSheet") && SETTINGS_HTML.includes("创建分组"),
       "settings appearance add-group button + pick-servers sheet");
    ok(SETTINGS_HTML.includes('style="margin-top:22px">手动切换只是临时的'),
       "dark-mode hint moved further down");
    ok(DASHBOARD_HTML.includes("groupKeyOf") && DASHBOARD_HTML.includes("orderInGroup") &&
       DASHBOARD_HTML.includes("/api/group-order") && DASHBOARD_HTML.includes("home_groups"),
       "dashboard custom groups + per-group order save");
    ok(!DASHBOARD_HTML.includes('if (homeViewMode === "kind") return;'),
       "kind view no longer blocks long-press drag");
    const envC = makeEnv(); const { auth: authC } = await setupAdmin(envC, "Group!Pass2");
    for (const [id, name, type] of [["o1","甲骨文一","oracle"],["o2","甲骨文二","oracle"],["v1","普通一","vps"],["v2","普通二","vps"]])
      await req(envC, "/api/settings/servers", { method: "POST", headers: authC,
        body: { id, name, server_type: type, quota_gb: 2048, reset_day: 1 } });
    const saveC = await req(envC, "/api/settings/groups", { method: "POST", headers: authC,
      body: { home_groups: { custom: [{ id: "gmain", name: "主力机", members: ["o1", "v1", "o1", "ghost"] },
                                       { id: "g2", name: "第二组", members: ["v1", "v2"] }], orders: {} } } });
    eq(saveC.json.home_groups.custom[0].members.join(","), "o1,v1", "custom members deduped + unknown dropped");
    eq(saveC.json.home_groups.custom[1].members.join(","), "v2", "server in only one custom group (first wins)");
    let stC = await req(envC, "/api/state", { headers: authC });
    eq(stC.json.home_groups.custom[0].name, "主力机", "state carries custom groups");
    const setC = await req(envC, "/api/settings", { headers: authC });
    eq(setC.json.home_groups.custom.length, 2, "settings carries custom groups");
    const ord = await req(envC, "/api/group-order", { method: "POST", headers: authC,
      body: { group: "gmain", order: ["v1", "o1"] } });
    eq(ord.json.home_groups.orders.gmain.join(","), "v1,o1", "in-group order saved");
    const ordAuto = await req(envC, "/api/group-order", { method: "POST", headers: authC,
      body: { group: "oracle", order: ["o2"] } });
    eq(ordAuto.json.home_groups.orders.oracle.join(","), "o2", "auto group order saved independently");
    eq(ordAuto.json.home_groups.orders.gmain.join(","), "v1,o1", "other group order untouched");
    const badGroup = await req(envC, "/api/group-order", { method: "POST", headers: authC,
      body: { group: "nope", order: ["o1"] } });
    eq(badGroup.status, 400, "unknown group order rejected");
    // editing groups (rename) keeps surviving group orders
    const ren = await req(envC, "/api/settings/groups", { method: "POST", headers: authC,
      body: { home_groups: { custom: [{ id: "gmain", name: "主力", members: ["o1", "v1"] }], orders: {} } } });
    eq(ren.json.home_groups.orders.gmain.join(","), "v1,o1", "group edit keeps in-group order");
    eq(ren.json.home_groups.custom.length, 1, "deleted group gone (members fall back to auto)");
    // global manual order untouched by group orders
    stC = await req(envC, "/api/state", { headers: authC });
    eq(stC.json.servers.map((x) => x.id).join(","), "o1,o2,v1,v2", "manual order untouched by group sorting");
    // export carries home_groups
    const exp = await req(envC, "/api/settings/export", { headers: authC });
    eq(exp.json.settings.home_groups.custom[0].name, "主力", "export carries custom groups");
  }
  // --- restock reminder （补货提醒） ---
  {
    // UI anchors: blue button left of 排序 (float:right => DOM after sort),
    // sheet + add form present, selected-segment blue untouched.
    const sortAt = DASHBOARD_HTML.indexOf('id="sortBtn"');
    const restockAt = DASHBOARD_HTML.indexOf('id="restockBtn"');
    const cmpAt = DASHBOARD_HTML.indexOf('id="cmpBtn"');
    ok(sortAt > -1 && restockAt > sortAt && cmpAt > restockAt,
      "restock button between sort and compare (left of 排序 visually)");
    ok(DASHBOARD_HTML.includes("🔔 补货提醒"), "restock button full label");
    ok(DASHBOARD_HTML.includes('id="restockWrap"') && DASHBOARD_HTML.includes("补货提醒总开关")
      && DASHBOARD_HTML.includes("＋ 新增盯货套餐") && DASHBOARD_HTML.includes("自动获取信息")
      && DASHBOARD_HTML.includes("保存并开始盯"), "restock sheet + add form present");
    ok(DASHBOARD_HTML.includes(".viewseg button.on { background: #2563eb"),
      "manual/kind selected blue not regressed");

    // Defaults: 7 seeded plans, switches on, exact recorded URLs, no
    // LXC Two / Dedirock / CloudCone; deleted defaults never revive.
    const envR = makeEnv();
    const { auth: authR } = await setupAdmin(envR, "RestockPass1!");
    let rr = await req(envR, "/api/restock", { headers: authR });
    eq(rr.json.restock.plans.length, 7, "restock defaults: 7 plans seeded");
    eq(rr.json.restock.enabled, true, "restock master switch default on");
    eq(rr.json.restock.interval_min, 20, "restock interval default 20");
    ok(rr.json.restock.plans.every((p) => p.enabled && p.stock_url && p.order_url && p.price > 0 && p.note),
      "default plans: switches on, urls/price/note prefilled");
    eq(rr.json.restock.plans.map((p) => p.name).join("|"),
      "绿云 BudgetKVMLA-2|绿云 BudgetKVMSJC-2|绿云 BudgetKVMAZ-2|SoftShellWeb USA-West-S2|SoftShellWeb USA-China-S2|RackNerd 黑五 1GB|TNAHosting SSD KVM 1GB",
      "default plan names exact");
    eq(rr.json.restock.plans[2].stock_url,
      "https://stock.pickmyvps.com/store/greencloud/budgetkvmaz-2-wo17t2h5c7",
      "phoenix stock url from watch record");
    ok(!JSON.stringify(rr.json.restock.plans).includes("LXC")
      && !/dedirock|cloudcone/i.test(JSON.stringify(rr.json.restock.plans)),
      "no LXC Two / Dedirock / CloudCone auto-added");
    eq(normalizeRestock({ seeded: true, plans: [] }).plans.length, 0,
      "seeded empty stays empty (deleted defaults do not revive)");

    // Per-plan switch round-trip + isolation (3 plans checked).
    const [p1, p2, p3] = rr.json.restock.plans;
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "toggle_plan", id: p2.id, enabled: false } });
    eq(rr.json.restock.plans.find((p) => p.id === p2.id).enabled, false, "plan switch off saved");
    eq(rr.json.restock.plans.find((p) => p.id === p1.id).enabled, true, "plan switch isolation: p1 untouched");
    eq(rr.json.restock.plans.find((p) => p.id === p3.id).enabled, true, "plan switch isolation: p3 untouched");
    rr = await req(envR, "/api/restock", { headers: authR }); // leave + return
    eq(rr.json.restock.plans.find((p) => p.id === p2.id).enabled, false, "plan switch round-trip persists");
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "toggle_plan", id: p2.id, enabled: true } });
    eq(rr.json.restock.plans.find((p) => p.id === p2.id).enabled, true, "plan switch back on");

    // Master switch round-trip keeps per-plan states.
    await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "toggle_plan", id: p1.id, enabled: false } });
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "toggle_master", enabled: false } });
    eq(rr.json.restock.enabled, false, "master switch off saved");
    eq(rr.json.restock.plans.find((p) => p.id === p1.id).enabled, false, "master off keeps plan off state");
    eq(rr.json.restock.plans.find((p) => p.id === p2.id).enabled, true, "master off keeps plan on state");
    rr = await req(envR, "/api/restock", { headers: authR });
    eq(rr.json.restock.enabled, false, "master switch round-trip persists");
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "toggle_master", enabled: true } });
    eq(rr.json.restock.enabled, true, "master switch back on");
    eq(rr.json.restock.plans.find((p) => p.id === p1.id).enabled, false,
      "master back on restores per-plan states");
    await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "toggle_plan", id: p1.id, enabled: true } });

    // Interval bounds.
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "set_interval", interval_min: 3 } });
    eq(rr.status, 400, "interval below 5 rejected");
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "set_interval", interval_min: 30 } });
    eq(rr.json.restock.interval_min, 30, "interval set saved");
    await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "set_interval", interval_min: 20 } });

    // SSRF guard.
    eq(validatePublicUrl("http://127.0.0.1/admin").ok, false, "ssrf loopback rejected");
    eq(validatePublicUrl("http://169.254.169.254/latest/meta-data").ok, false, "ssrf metadata rejected");
    eq(validatePublicUrl("http://192.168.1.1/").ok, false, "ssrf private rejected");
    eq(validatePublicUrl("http://[::1]/").ok, false, "ssrf ipv6 loopback rejected");
    eq(validatePublicUrl("file:///etc/passwd").ok, false, "ssrf file scheme rejected");
    eq(validatePublicUrl("https://example.com/store").ok, true, "public url allowed");

    // Stock parsing: single-plan page, list page window, ambiguous.
    eq(parseStock("<html><body>BudgetKVMAZ-2 售罄 $25/year</body></html>", "绿云 BudgetKVMAZ-2"),
      "out", "parse sold out zh");
    eq(parseStock("<html><body>USA-West-S2 0 Available x USA-China-S2 0 Available</body></html>",
      "SoftShellWeb USA-West-S2"), "out", "parse list page window out");
    eq(parseStock("<html><body>USA-West-S2 3 Available Order Now USA-China-S2 0 Available</body></html>",
      "SoftShellWeb USA-West-S2"), "in", "parse list page window in for named plan");
    eq(parseStock("<html><body>USA-West-S2 3 Available Order Now USA-China-S2 0 Available</body></html>",
      "SoftShellWeb USA-China-S2"), "out", "parse list page other plan still out");
    eq(parseStock("<html><body>hello world</body></html>", "x"), "unknown", "parse unknown page");

    // Coupon parsing.
    eq(parseCoupon("<p>Use coupon code: SAVE10NOW for 10% off</p>").code, "SAVE10NOW", "coupon parsed");
    eq(parseCoupon("<p>优惠码：HELLO2026 年付可用</p>").code, "HELLO2026", "coupon parsed zh");
    eq(parseCoupon("<p>no offers here</p>").code, "", "coupon none");

    // Auto-fetch success (local fixture, no real merchant) + failure state.
    const fixture = `<html><head><title>BudgetKVMXX-2 - Phoenix</title></head><body>
      <h1>GreenCloud BudgetKVMXX-2</h1><p>Phoenix location 2 cores 4GB RAM 35GB SSD
      4TB Bandwidth $25.00 USD Annually</p><p>Out of Stock</p>
      <p>Coupon code: PHX2026</p></body></html>`;
    const fixtureFetch = async () => new Response(fixture, { status: 200 });
    rr = await req(envR, "/api/restock/fetch-info", { method: "POST", headers: authR,
      body: { url: "https://example.com/store/plan" }, fetchFn: fixtureFetch });
    eq(rr.json.info.name, "GreenCloud BudgetKVMXX-2", "auto-fetch name");
    eq(rr.json.info.price, 25, "auto-fetch price");
    eq(rr.json.info.status, "out", "auto-fetch status");
    eq(rr.json.info.coupon, "PHX2026", "auto-fetch coupon at add time");
    ok(rr.json.info.note.includes("凤凰城"), "auto-fetch location note");
    const failFetch = async () => new Response("blocked", { status: 403 });
    rr = await req(envR, "/api/restock/fetch-info", { method: "POST", headers: authR,
      body: { url: "https://example.com/store/plan" }, fetchFn: failFetch });
    eq(rr.json.ok, false, "auto-fetch failure reported");
    ok(rr.json.info.missing.length >= 4 && rr.json.error.includes("手动"),
      "auto-fetch failure lists missing + manual fill hint");
    // Dedirock promo category (Alex): page walled 403 -> slug fills
    // name + city, price/stock reported missing, never silent.
    rr = await req(envR, "/api/restock/fetch-info", { method: "POST", headers: authR,
      body: { url: "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles" },
      fetchFn: failFetch });
    eq(rr.json.ok, false, "dedirock walled fetch reported");
    eq(rr.json.info.name, "Promo VPS Los Angeles", "dedirock slug name filled");
    eq(rr.json.info.note, "洛杉矶", "dedirock slug city filled");
    ok(rr.json.info.missing.includes("价格") && rr.json.info.missing.includes("当前库存")
      && rr.json.error.includes("403"), "dedirock missing price/stock + blocked reason");
    // Double fallback: Worker walled -> probe fetches the pasted page,
    // Dedirock zh content parses (0 个可用=售罄，每年起价 X 美元）.
    const zhPage = `<html><head><title>促销 VPS - DediRock</title></head><body>
      <h1>促销 2 GB KVM VPS 洛杉矶</h1><p>0 个可用</p>
      <p>每年起价 12.88 美元</p><p>2GB内存 1 vCore 30GB SSD 2TB 1Gbps 1 IPv4</p></body></html>`;
    const zhInfo = parsePlanInfo(zhPage, "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles");
    eq(zhInfo.price, 12.88, "zh 每年起价 price parsed");
    eq(zhInfo.status, "out", "zh 0 个可用 = sold out");
    ok(zhInfo.note.includes("洛杉矶") && zhInfo.note.includes("1核2G")
      && zhInfo.note.includes("30G SSD") && zhInfo.note.includes("2TB/月"), "zh note parsed");
    eq(parseStock("<p>3 个可用</p>"), "in", "zh N 个可用 = in stock");
    const cfgF = normalizeRestock({});
    const ft = queueFetchTask(cfgF, "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles", T0);
    const takenF = takeProbeTasks(cfgF, "srv-dd", T0);
    ok(takenF.some((t) => t.kind === "fetch" && t.nonce === ft.nonce), "fetch task taken by probe");
    await applyProbeResults(cfgF, [{ nonce: ft.nonce, plan_id: "fetch",
      pages: [{ url: ft.url, status: 200, text: zhPage }] }], T0, { serverId: "srv-dd", probeCount: 2 });
    eq(cfgF.fetch_tasks[0].result.info.price, 12.88, "probe fetch result parsed price");
    eq(cfgF.fetch_tasks[0].result.info.status, "out", "probe fetch result parsed status");
    ok(DASHBOARD_HTML.includes("探针获取中") && DASHBOARD_HTML.includes("fetch-info?nonce="),
      "form shows probe fetching + polls");
    // Slow probe simulation (Alex .20 timeout): agent reports ~60s,
    // claims, returns next report -- worst ~128s. Form must wait
    // >=2 cycles; claimed-but-silent probe rotates to another probe
    // before that; late result from the first probe still counts.
    const cfgS = normalizeRestock({});
    const ftS = queueFetchTask(cfgS, "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles", T0);
    eq(fetchTaskStage(ftS, T0).stage, "queued", "fetch stage queued before claim");
    takeProbeTasks(cfgS, "srv-slow", T0 + 59); // claimed just before its cycle ends
    eq(fetchTaskStage(ftS, T0 + 60).stage, "claimed", "fetch stage claimed");
    // Assignee reports again at +119 without a result (old agent /
    // lost result): retake must not refresh assigned_at, or the
    // rotate window would never be reached.
    takeProbeTasks(cfgS, "srv-slow", T0 + 119);
    eq(ftS.assigned_at, T0 + 59, "same-probe retake keeps assigned_at");
    // Other probe cannot steal before rotate window, can after.
    eq(takeProbeTasks(cfgS, "srv-fast", T0 + 150).some((t) => t.nonce === ftS.nonce),
      false, "no steal before rotate window");
    eq(fetchTaskStage(ftS, T0 + 210).stage, "rotating", "fetch stage rotating when silent");
    ok(takeProbeTasks(cfgS, "srv-fast", T0 + 210).some((t) => t.nonce === ftS.nonce),
      "silent probe task rotates to another probe");
    eq(ftS.rotations, 1, "rotation counted");
    // First (slow) probe returns late at +240: nonce match still fills.
    await applyProbeResults(cfgS, [{ nonce: ftS.nonce, plan_id: "fetch",
      pages: [{ url: ftS.url, status: 200, text: zhPage }] }], T0 + 240,
      { serverId: "srv-slow", probeCount: 2 });
    eq(cfgS.fetch_tasks[0].result.info.price, 12.88, "late probe result still accepted");
    eq(fetchTaskStage(ftS, T0 + 240).stage, "done", "fetch stage done after late return");
    ok(DASHBOARD_HTML.includes("elapsed < 300") && DASHBOARD_HTML.includes("elapsed < 900")
      && DASHBOARD_HTML.includes("stage_text") && DASHBOARD_HTML.includes("applyFetchInfo(pd, true)"),
      "form waits 5min foreground, slow-polls to 15min, staged progress, late fill");
    ok(AGENT_SH.includes('t.get("kind") == "fetch"'), "agent returns page head for fetch tasks");
    ok(DASHBOARD_HTML.includes("event.key===\\'Enter\\'") && DASHBOARD_HTML.includes("fetchRestockInfo()"),
      "stock url enter triggers auto-fetch");
    ok(DASHBOARD_HTML.includes("获取中…正在读取库存页") && DASHBOARD_HTML.includes("已填：")
      && DASHBOARD_HTML.includes("自动获取失败："), "fetch feedback: busy/filled/failed");
    ok(DASHBOARD_HTML.includes("还不能保存：套餐名没填") && DASHBOARD_HTML.includes("rbad"),
      "save validation prominent + field highlight");
    ok(DASHBOARD_HTML.includes('placeholder="没获取到，手动填"')
      && !DASHBOARD_HTML.includes('id="rPrice" type="number" min="0" step="0.01" value="" placeholder="25"')
      && DASHBOARD_HTML.includes("还不能保存：价格没填"),
      "price not prefilled 25; empty price blocked with reason");
    rr = await req(envR, "/api/restock/fetch-info", { method: "POST", headers: authR,
      body: { url: "http://10.0.0.5/store" }, fetchFn: fixtureFetch });
    eq(rr.status, 400, "auto-fetch ssrf rejected");
    // Third method: paste merchant-page text, parse with same rules.
    const pasted = "促销 2 GB KVM VPS 洛杉矶\n0 个可用\n2 GB 内存,\n1 个 vCore CPU,\n"
      + "30 GB 固态硬盘\n, 2 TB 月带宽,\n每年 起价\n12.88 美元\n立即订购";
    const pInfo = parsePastedText(pasted);
    eq(pInfo.name, "促销 2 GB KVM VPS 洛杉矶", "paste parse name from first line");
    eq(pInfo.price, 12.88, "paste parse price");
    eq(pInfo.status, "out", "paste parse 0 个可用 = out");
    ok(pInfo.note.includes("洛杉矶") && pInfo.note.includes("1核2G")
      && pInfo.note.includes("30G SSD"), "paste parse note");
    eq(pInfo.missing.length, 0, "paste parse nothing missing");
    // His real copy order: name + stock count on one line, config
    // lines after — "1 Gbps 网络端口，" must not win via its "GB".
    const pasted2 = "促销 2 GB KVM VPS 洛杉矶\t0 个可用\n2 GB 内存,\n1 个 vCore CPU,\n"
      + "30 GB 固态硬盘\n, 2 TB 月带宽,\n1 Gbps 网络端口,\n1 个 IPv4 地址\n"
      + "每年 起价\n12.88 美元\n立即订购";
    const pInfo2 = parsePastedText(pasted2);
    eq(pInfo2.name, "促销 2 GB KVM VPS 洛杉矶", "paste name not config line (real order)");
    eq(pInfo2.price, 12.88, "paste price (real order)");
    eq(pInfo2.status, "out", "paste stock (real order)");
    ok(pInfo2.note.includes("2TB/月") && pInfo2.note.includes("1Gbps端口"),
      "paste note carries bandwidth + port");
    // Per-line semantic classifier: each line kind by scored features.
    eq(classifyPasteLine("促销 2 GB KVM VPS 洛杉矶\t0 个可用").kind, "name", "classify name+stock line = name");
    eq(classifyPasteLine("1 Gbps 网络端口,").kind, "config", "classify Gbps port = config");
    eq(classifyPasteLine("2 GB 内存,").kind, "config", "classify RAM = config");
    eq(classifyPasteLine("12.88 美元").kind, "price", "classify price line");
    eq(classifyPasteLine("0 个可用").kind, "stock", "classify stock line");
    eq(classifyPasteLine("优惠码 SAVE20").kind, "coupon", "classify coupon line");
    // GreenCloud-style paste.
    const gc = parsePastedText("BudgetKVMLA-2\nLos Angeles\n2 CPU cores\n4 GB RAM\n35 GB SSD\n4 TB Bandwidth\n$25.00 USD / year\nOut of Stock\nOrder Now");
    eq(gc.name, "BudgetKVMLA-2", "gc paste name");
    eq(gc.price, 25, "gc paste price");
    eq(gc.status, "out", "gc paste stock");
    ok(gc.note.includes("洛杉矶") && gc.note.includes("2核4G"), "gc paste note");
    // SoftShellWeb-style paste.
    const ssw = parsePastedText("USA-West-S2\nSan Jose\n2 vCPU\n2 GB RAM\n40 GB SSD\n3 TB Transfer\n$21.95 USD Annually\nIn Stock");
    eq(ssw.name, "USA-West-S2", "ssw paste name");
    eq(ssw.price, 21.95, "ssw paste price");
    eq(ssw.status, "in", "ssw paste stock");
    // RackNerd-style paste.
    const rn = parsePastedText("1GB KVM VPS Black Friday\n1 vCore\n1 GB RAM\n20 GB SSD\n3 TB Bandwidth\n$15.98 / year\nOut of Stock");
    ok(rn.name.includes("KVM VPS"), "rn paste name");
    eq(rn.price, 15.98, "rn paste price");
    eq(rn.status, "out", "rn paste stock");
    // CloudCone-style paste: config-label lines only, no name line.
    // "CORES" must never become the plan name; fallback assembles
    // merchant + location/config. Deploy button + total = in stock.
    eq(classifyPasteLine("CORES").kind, "config", "classify CORES label = config");
    eq(classifyPasteLine("RAM").kind, "config", "classify RAM label = config");
    eq(classifyPasteLine("STORAGE").kind, "config", "classify STORAGE label = config");
    eq(classifyPasteLine("BANDWIDTH").kind, "config", "classify BANDWIDTH label = config");
    eq(classifyPasteLine("1 CORES").kind, "config", "classify value+label = config");
    eq(classifyPasteLine("登录部署").kind, "stock", "classify deploy button = stock");
    const ccText = "位置\n加利福尼亚州洛杉矶 - DC4，每年 18.28 美元\nCORES\n1\nRAM\n1 GB\n"
      + "STORAGE\n30 GB\nBANDWIDTH\n4 TB\n总计\n每年18.28美元\n登录部署";
    const cc = parsePastedText(ccText, "https://app.cloudcone.com/vps/522/create");
    eq(cc.name, "CloudCone 洛杉矶", "cloudcone fallback name merchant+loc only, no config");
    ok(cc.name_note && cc.name_note.includes("可改"), "cloudcone fallback name says editable");
    eq(cc.price, 18.28, "cloudcone paste price kept");
    ok(cc.note.includes("洛杉矶") && cc.note.includes("1核1G") && cc.note.includes("30G SSD") && cc.note.includes("4TB/月"),
      "cloudcone paste note kept");
    eq(cc.status, "in", "cloudcone deploy button + total = in stock");
    eq(cc.missing.length, 0, "cloudcone paste nothing missing");
    // Sold-out marker beats the deploy button.
    const ccOut = parsePastedText(ccText + "\nOut of Stock",
      "https://app.cloudcone.com/vps/522/create");
    eq(ccOut.status, "out", "sold-out marker wins over deploy button");
    // IP info in config note (Alex 2026-12-30): IPv4 count + IPv6
    // presence, only when the page states it, same parser all paths.
    ok(pInfo2.note.includes("1个IPv4"), "dedirock paste note carries 1 IPv4");
    ok(!cc.note.includes("IPv"), "cloudcone no IP mention -> no IP in note, not guessed");
    ok(!gc.note.includes("IPv"), "gc no IP mention -> no IP in note");
    const gcIp = parsePastedText("BudgetKVMLA-2\nLos Angeles\n2 CPU cores\n4 GB RAM\n35 GB SSD\n4 TB Bandwidth\n1 IPv4\nIPv6 /64 subnet\n$25.00 USD / year\nOut of Stock");
    ok(gcIp.note.includes("1个IPv4") && gcIp.note.includes("IPv6 /64子网"),
      "gc paste note carries IPv4 count + IPv6 subnet");
    const ccIp = parsePlanInfo("<h1>CORES</h1><p>Los Angeles CORES 1 RAM 1 GB STORAGE 30 GB BANDWIDTH 4 TB 2x IPv4 IPv6 supported $18.28/year</p>",
      "https://app.cloudcone.com/vps/522/create");
    ok(ccIp.note.includes("2个IPv4") && ccIp.note.includes("有IPv6"),
      "cloudcone fetch note carries 2x IPv4 + IPv6 support");
    // Real-device regression (.31, Alex screenshots): CloudCone
    // bandwidth written "4 TB/月，1 Gb/s" (Gb/s, not Gbps) and IPv4
    // as label/value/unit split lines "IPV4 ADDRESS / 1 / IPs" —
    // neither was recognized. Same parser: paste + fetch paths.
    const ccShot = "VPS Resources\nBDAY26-VPS-1\nCPU\n1\nCORES\nRAM\n1024\nMB\n"
      + "DISK\n25\nGBs\nIPV4 ADDRESS\n1\nIPs\n带宽\n4 TB/月，1 Gb/s\n"
      + "加利福尼亚州洛杉矶 - DC4，每年 18.28 美元\n总计 每年18.28美元\n登录部署";
    const ccShotPaste = parsePastedText(ccShot, "https://app.cloudcone.com/vps/522/create");
    ok(ccShotPaste.note.includes("1Gbps端口"),
      `cloudcone Gb/s bandwidth recognized (${ccShotPaste.note})`);
    ok(ccShotPaste.note.includes("1个IPv4"),
      `cloudcone split-line IPv4 recognized (${ccShotPaste.note})`);
    eq(ccShotPaste.missing_config.length, 0,
      "cloudcone screenshot config complete, no missing bandwidth");
    const ccShotFetch = parsePlanInfo(
      "<title>Create VPS &mdash; CLOUDCONE</title><p>洛杉矶 CORES 1 RAM 1 GB DISK 25 GBs "
      + "IPV4 ADDRESS 1 IPs 带宽 4 TB/月，1 Gb/s 总计 每年18.28美元</p><button>登录部署</button>",
      "https://app.cloudcone.com/vps/522/create");
    ok(ccShotFetch.note.includes("1Gbps端口") && ccShotFetch.note.includes("1个IPv4"),
      `cloudcone fetch Gb/s + split IPv4 (${ccShotFetch.note})`);
    eq(parseIpInfo("IPV4 ADDRESS\n1\nIPs").join(","), "1个IPv4",
      "split-line ipv4 label/value/unit");
    // Real CloudCone create-page structure (fetched 2026-12-30):
    // each resource is an h6 label + readonly number input + unit
    // span; the IPv4 input id is just "ip", so visible text and
    // id+value pairing both lose the count (.33 device miss).
    // Nearby-label pairing must recover all four sliders.
    const ccReal = "<title>Create VPS &mdash; CLOUDCONE</title>"
      + '<div class="content" id="cpu"><h6 class="category">CPU</h6><h1 class="title">'
      + '<div class="input-group"><input id="cpu" type="number" value="1" class="form-control" readonly>'
      + '<span class="input-group-addon">CORES</span></div></h1></div>'
      + '<div class="content" id="ram"><h6 class="category">RAM</h6><h1 class="title">'
      + '<div class="input-group"><input id="ram" type="number" value="1024" class="form-control" readonly>'
      + '<span class="input-group-addon">MB</span></div></h1></div>'
      + '<div class="content" id="disk"><h6 class="category">DISK</h6><h1 class="title">'
      + '<div class="input-group"><input id="disk" type="number" value="25" class="form-control" readonly>'
      + '<span class="input-group-addon">GBs</span></div></h1></div>'
      + '<div class="content" id="ips"><h6 class="category">IPv4 Address</h6><h1 class="title">'
      + '<div class="input-group"><input id="ip" type="number" value="1" class="form-control" readonly>'
      + '<span class="input-group-addon">IPs</span></div></h1></div>'
      + "<p>洛杉矶 带宽 4 TB/月，1 Gb/s 总计 每年18.28美元</p><button>登录部署</button>";
    const ccRealInfo = parsePlanInfo(ccReal, "https://app.cloudcone.com/vps/522/create");
    ok(ccRealInfo.note.includes("1个IPv4"),
      `cloudcone real slider structure ipv4 via nearby label (${ccRealInfo.note})`);
    ok(ccRealInfo.note.includes("1核1G") && ccRealInfo.note.includes("25G SSD")
      && ccRealInfo.note.includes("4TB/月") && ccRealInfo.note.includes("1Gbps端口"),
      `cloudcone real slider structure config complete (${ccRealInfo.note})`);
    eq(ccRealInfo.missing_config.length, 0,
      "cloudcone real structure no missing required config");
    eq(configMissingFromNote("洛杉矶 · 1核1G · 25G SSD · 4TB/月 · 1 Gb/s").length, 0,
      "hand-written Gb/s counts as bandwidth");
    // Complete page scan (Alex 2026-12-30): visible text + input
    // values + data attributes + JS/JSON all scanned, config five
    // required + IP multi-wording. Root cause was wording-specific
    // patterns + htmlToText dropping non-visible config.
    for (const [label, page, want] of [
      ["slider inputs + data attrs",
        '<p>Los Angeles</p><input name="cpu" value="2"><input name="ram" value="2048">'
        + '<input name="disk" value="40"><div data-bandwidth="3 TB" data-port="1 Gbps" data-ipv4="1"></div>'
        + "<p>$21.95/year In Stock</p>",
        ["2核2G", "40G SSD", "3TB/月", "1Gbps端口", "1个IPv4"]],
      ["JS JSON data",
        '<p>San Jose</p><script>var p={"cores":2,"ram":4096,"storage_gb":60,'
        + '"transfer":"5 TB","port":"1000 Mbps","ipv6":"/64 subnet"}</script>'
        + "<p>$25/year Out of Stock</p>",
        ["2核4G", "60G SSD", "5TB/月", "1000Mbps端口", "IPv6 /64子网"]],
      ["WHMCS wording",
        "<p>Chicago 2 vCPU 2 GB RAM 30 GB SSD 15 TB Bandwidth 1 Gbps 1 IPv4 IPv6 supported $16/year Out of Stock</p>",
        ["2核2G", "30G SSD", "15TB/月", "1Gbps端口", "1个IPv4", "有IPv6"]],
    ]) {
      const inf = parsePlanInfo(page, "https://example.com/plan");
      for (const w of want)
        ok(inf.note.includes(w), `complete scan ${label} -> ${w} (${inf.note})`);
      eq(inf.missing_config.length, 0, `complete scan ${label} config complete`);
    }
    eq(parseIpInfo("NAT IPv4, No IPv6").join(","), "NAT IPv4,无IPv6", "nat + no ipv6 explicit");
    eq(parseIpInfo("IPv6 only /64 子网").join(","), "无IPv4,IPv6 /64子网", "ipv6 only explicit");
    eq(parseIpInfo("不支持 IPv6，1 个 IPv4 地址").join(","), "1个IPv4,无IPv6", "zh no ipv6");
    eq(parseIpInfo("16 IPv6 addresses").join(","), "16个IPv6", "ipv6 address count");
    eq(parseIpInfo("2x IPv4 IPv6 supported").join(","), "2个IPv4,有IPv6", "ipv4 digit not read as ipv6 count");
    eq(parseIpInfo("IPv6").length, 0, "bare IPv6 mention not guessed");
    eq(parseIpInfo("2 CPU cores 4 GB RAM").length, 0, "no IP mention -> empty");
    // Required config items (Alex 2026-12-30): CPU/内存/磁盘/带宽/
    // 月流量 must all be present; banner names missing, save asks
    // confirm once, IP info not required.
    eq(parsePlanInfo("<h1>X VPS</h1><p>Los Angeles 2 CPU cores 4 GB RAM 35 GB SSD 4 TB Bandwidth $25/year</p>")
      .missing_config.join(","), "带宽", "fetch missing_config names bandwidth");
    eq(pInfo2.missing_config.length, 0, "dedirock paste config complete");
    eq(configMissingFromNote("洛杉矶 · 1核1G · 4TB/月").join(","), "磁盘,带宽",
      "note missing disk+bandwidth named");
    eq(configMissingFromNote("洛杉矶 · 2核4G · 35G SSD · 4TB/月 · 1Gbps端口").length, 0,
      "complete note no missing (IP not required)");
    ok(DASHBOARD_HTML.includes("配置缺必填项") && DASHBOARD_HTML.includes("再点一次保存确认"),
      "banner + save confirm wording present");
    {
      const grabFn2 = (name) => {
        const i = DASHBOARD_HTML.indexOf("function " + name);
        let d = 0; const j = DASHBOARD_HTML.indexOf("{", i);
        for (let k = j; k < DASHBOARD_HTML.length; k++) {
          if (DASHBOARD_HTML[k] === "{") d++;
          if (DASHBOARD_HTML[k] === "}") { d--; if (!d) return DASHBOARD_HTML.slice(i, k + 1); }
        }
        return "";
      };
      const els2 = { rStockUrl: { value: "https://example.com/plan" }, rName: { value: "X VPS" },
        rNote: { value: "洛杉矶 · 1核1G · 4TB/月", classList: { add() {} }, focus() {}, scrollIntoView() {} },
        rPrice: { value: "18.28" }, rStatus: { value: "in" }, rCoupon: { value: "" }, rOrderUrl: { value: "" } };
      let posted = 0;
      const sb2 = {
        restockAdd: { id: "", msg: "", msgOk: true, coupon_note: "" },
        document: { getElementById: (id) => els2[id] || null },
        renderRestockAdd: () => {}, syncRestockForm: () => {},
        rPost: async () => { posted++; return { restock: {} }; },
        applyRestock: () => {},
      };
      sb2.rField = (id) => els2[id] ? String(els2[id].value).trim() : "";
      const code2 = ["rConfigMissing", "saveRestockAdd"].map(grabFn2).join("\n");
      const fe2 = new Function("sandbox",
        "with (sandbox) { " + code2 + "; return { saveRestockAdd, rConfigMissing }; }")(sb2);
      eq(fe2.rConfigMissing(els2.rNote.value).join(","), "磁盘,带宽", "frontend checker same verdict");
      fe2.saveRestockAdd();
      eq(posted, 0, "save with missing config asks first, not posted");
      ok(sb2.restockAdd.msg.includes("配置缺必填项：磁盘、带宽"), "save warning names missing items");
      fe2.saveRestockAdd();
      eq(posted, 1, "second save click confirms and posts (not hard-blocked)");
    }
    eq(parseStock("<p>总计 每年18.28美元</p><button>登录部署</button>"), "in",
      "deploy page verdict in");
    eq(parseStock("<p>售罄 总计 每年18.28美元</p><button>登录部署</button>"), "out",
      "deploy page sold-out priority");
    rr = await req(envR, "/api/restock/parse-text", { method: "POST", headers: authR,
      body: { text: pasted } });
    eq(rr.json.info.price, 12.88, "parse-text endpoint price");
    rr = await req(envR, "/api/restock/parse-text", { method: "POST", headers: authR,
      body: { text: "  " } });
    eq(rr.status, 400, "parse-text empty rejected with reason");
    ok(DASHBOARD_HTML.includes("解析粘贴文字") && DASHBOARD_HTML.includes('id="rPaste"')
      && DASHBOARD_HTML.includes("/api/restock/parse-text"),
      "form paste box + parse button");
    // Real-device regression (.25, Alex): name stayed "CORES". Paste
    // path was fine; fetch-info/probe path (parsePlanInfo) took the
    // page h1 "CORES" as the name with no label guard. Both paths and
    // the actual frontend functions must land on the assembled name.
    const ccPage = "<html><head><title>Create VPS &mdash; CLOUDCONE</title></head><body>"
      + "<h1>CORES</h1><p>加利福尼亚州洛杉矶 - DC4，每年 18.28 美元</p>"
      + "<p>CORES 1 RAM 1 GB STORAGE 30 GB BANDWIDTH 4 TB</p><p>总计 每年18.28美元</p>"
      + "<button>登录部署</button></body></html>";
    const ccFetched = parsePlanInfo(ccPage, "https://app.cloudcone.com/vps/522/create");
    eq(ccFetched.name, "CloudCone 洛杉矶",
      "fetch-info page h1 CORES never becomes plan name");
    eq(ccFetched.status, "in", "fetch-info cloudcone deploy page in stock");
    // Real-device regression (.26, Alex): title "Create VPS &mdash;
    // CLOUDCONE" filled verbatim (entity undecoded, generic title not
    // skipped) and config note missed the disk. Name = merchant +
    // location only; STORAGE label+value lands in the note as SSD.
    ok(!ccFetched.name.includes("&mdash;") && !/核/.test(ccFetched.name),
      "fetch-info name has no entity and no config");
    ok(ccFetched.note.includes("30G SSD"), "fetch-info note includes disk STORAGE 30 GB");
    eq(parsePlanInfo("<title>创建 VPS — CLOUDCONE</title><p>洛杉矶 CORES 1 RAM 1 GB 30 GB STORAGE</p>",
      "https://app.cloudcone.com/vps/522/create").name, "CloudCone 洛杉矶",
      "generic zh title skipped, assembled name");
    ok(parsePlanInfo("<p>洛杉矶 1核 1GB内存 SSD 60GB</p>").note.includes("60G SSD"),
      "disk label-first SSD 60GB in note");
    // Real CloudCone wordings (verified 2026-12-30, cloudcone.com/vps
    // + hello.cloudcone.com): size and disk word not adjacent —
    // .27 on device still missed the disk with adjacent-only match.
    for (const [frag, want] of [
      ["2 vCPU Cores 1 GB Dedicated RAM 30 GB Pure SSD Disk 4 TB/Mo Bandwidth", "30G SSD"],
      ["1 vCPU Cores 1 GB Dedicated RAM 27 GB of Pure SSD Disk 3 TB/Mo Bandwidth", "27G SSD"],
      ["1 vCPU Core 1 GB Dedicated RAM 55 GB of SSD-Cached Disk 4 TB/Mo Bandwidth", "55G SSD"],
      ["1 vCPU Core 1 GB Dedicated RAM 20 GB RAID-10 SSD Disk 3 TB/Mo Bandwidth", "20G SSD"],
      ["Storage 25 GB RAID-10 SSD Bandwidth 3000 GB", "25G SSD"],
    ]) {
      const inf = parsePlanInfo(`<p>洛杉矶 ${frag}</p>`,
        "https://app.cloudcone.com/vps/522/create");
      ok(inf.note.includes(want), `real cloudcone disk wording -> ${want} (${inf.note})`);
      if (frag.includes("RAM"))
        ok(inf.note.includes("核1G"), `real cloudcone ram kept (${inf.note})`);
    }
    // Create page: disk size only in input value / JS data (sliders),
    // visible text has no disk figure at all.
    const ccSlider = "<title>Create VPS &mdash; CLOUDCONE</title>"
      + "<p>洛杉矶 CORES 1 RAM 1 GB BANDWIDTH 4 TB 总计 每年18.28美元</p>"
      + "<input type=\"range\" name=\"disk\" value=\"30\">"
      + "<button>登录部署</button>";
    ok(parsePlanInfo(ccSlider, "https://app.cloudcone.com/vps/522/create")
      .note.includes("30G SSD"), "create page disk from input value");
    const ccJs = "<title>Create VPS &mdash; CLOUDCONE</title>"
      + "<p>洛杉矶 CORES 1 RAM 1 GB BANDWIDTH 4 TB 总计 每年18.28美元</p>"
      + "<script>var plan={cores:1,ram:1,disk:45,bandwidth:4};</script>"
      + "<button>登录部署</button>";
    ok(parsePlanInfo(ccJs, "https://app.cloudcone.com/vps/522/create")
      .note.includes("45G SSD"), "create page disk from page JS data");
    // Frontend actual code path: extract syncRestockForm /
    // parsePastedRestock / rIsLabelName / applyFetchInfo from the
    // served HTML and drive them with stub DOM + fetch returning the
    // real server parse result, starting from a stale CORES name.
    {
      const grabFn = (name) => {
        const i = DASHBOARD_HTML.indexOf("function " + name);
        let d = 0; const j = DASHBOARD_HTML.indexOf("{", i);
        for (let k = j; k < DASHBOARD_HTML.length; k++) {
          if (DASHBOARD_HTML[k] === "{") d++;
          if (DASHBOARD_HTML[k] === "}") { d--; if (!d) return DASHBOARD_HTML.slice(i, k + 1); }
        }
        return "";
      };
      const ccUrl = "https://app.cloudcone.com/vps/522/create";
      const els = { rStockUrl: { value: ccUrl }, rName: { value: "CORES" },
        rNote: { value: "" }, rPrice: { value: "" }, rStatus: { value: "unknown" },
        rCoupon: { value: "" }, rOrderUrl: { value: "" }, rPaste: { value: ccText } };
      const sandbox = {
        restockAdd: { stock_url: ccUrl, name: "CORES", note: "", price: "",
          status: "unknown", coupon: "", order_url: "", paste: ccText, msg: "", fetched: false },
        document: { getElementById: (id) => els[id] || null },
        renderRestockAdd: () => {},
        fetch: async () => ({ json: async () => ({ ok: true, info: parsePastedText(ccText, ccUrl) }) }),
      };
      sandbox.rField = (id) => els[id] ? els[id].value.trim() : "";
      const code = ["syncRestockForm", "parsePastedRestock", "rIsLabelName", "rConfigMissing", "applyFetchInfo"]
        .map(grabFn).join("\n");
      ok(code.includes("rIsLabelName") && code.includes("/api/restock/parse-text"),
        "frontend paste functions extracted from served HTML");
      const run = new Function("sandbox",
        "with (sandbox) { " + code + "; return { parsePastedRestock, applyFetchInfo }; }");
      const fe = run(sandbox);
      fe.parsePastedRestock();
      await new Promise((r) => setTimeout(r, 30));
      eq(sandbox.restockAdd.name, "CloudCone 洛杉矶",
        "frontend paste parse overwrites stale CORES name");
      eq(sandbox.restockAdd.status, "in", "frontend paste parse stock in");
      // Late probe result must also overwrite a stale label name, and
      // a label name from any server path must never be filled.
      sandbox.restockAdd.name = "CORES";
      fe.applyFetchInfo({ ok: true, info: ccFetched }, true);
      eq(sandbox.restockAdd.name, "CloudCone 洛杉矶",
        "frontend late probe result overwrites stale CORES");
      sandbox.restockAdd.name = "";
      fe.applyFetchInfo({ ok: true, info: { ...ccFetched, name: "CORES" } });
      eq(sandbox.restockAdd.name, "", "frontend never fills label name CORES");
      fe.applyFetchInfo({ ok: true, info: { ...ccFetched, name: "Create VPS &mdash; CLOUDCONE" } });
      eq(sandbox.restockAdd.name, "", "frontend never fills generic create title");
    }

    // Add plan (manual values win), cap, delete.
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR, body: {
      action: "add_plan", name: "手改的名字", note: "洛杉矶 · 2核4G", price: 19.99,
      stock_url: "https://example.com/store/plan", order_url: "https://example.com/order",
      status: "out", coupon: "PHX2026", coupon_note: "" } });
    eq(rr.json.restock.plans.length, 8, "add plan saved");
    const added = rr.json.restock.plans[7];
    eq(added.name, "手改的名字", "manual edit wins over auto-fetch");
    eq(added.enabled, true, "added plan switch default on");
    rr = await req(envR, "/api/restock", { method: "POST", headers: authR,
      body: { action: "delete_plan", id: added.id } });
    eq(rr.json.restock.plans.length, 7, "delete plan saved");

    // Tick logic: transition notifies once, sustained in-stock silent,
    // sell-out then restock notifies again, unknown never alerts,
    // coupon searched only on transition (order page fetched only then).
    const mkCfg = () => normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
      last_check_at: 0, plans: [{ id: "t1", name: "绿云 BudgetKVMAZ-2", note: "凤凰城 · 2核4G",
        price: 25, stock_url: "https://example.com/stock", order_url: "https://example.com/order",
        enabled: true, status: "out" }] });
    let pageState = "out", orderFetches = 0, stockFetches = 0;
    const tickFetch = async (url) => {
      if (String(url).includes("/order")) { orderFetches++; return new Response("<p>Coupon code: BACK2026</p>"); }
      stockFetches++;
      return new Response(pageState === "in" ? "<p>BudgetKVMAZ-2 Order Now $25/year</p>"
        : pageState === "out" ? "<p>BudgetKVMAZ-2 Out of Stock</p>" : "<p>???</p>");
    };
    const sentMsgs = [];
    const notifyFn = async (text) => { sentMsgs.push(text); return { ok: ["Server酱"], failed: [] }; };
    const cfgT = mkCfg();
    let tr = await runRestockTick(cfgT, T0, { fetchFn: tickFetch, notifyFn });
    eq(tr.notified.length, 0, "tick sold-out: no notify");
    eq(orderFetches, 0, "normal round does not search coupon (no order fetch)");
    pageState = "in";
    tr = await runRestockTick(cfgT, T0 + 20 * 60, { fetchFn: tickFetch, notifyFn });
    eq(tr.notified.length, 1, "restock transition notifies");
    eq(sentMsgs.length, 1, "exactly one notification");
    ok(sentMsgs[0].includes("BACK2026"), "notification carries fresh coupon");
    ok(sentMsgs[0].includes("https://example.com/order"), "notification carries order link");
    eq(cfgT.plans[0].coupon, "BACK2026", "panel coupon updated at restock");
    eq(orderFetches, 1, "coupon searched at restock moment");
    tr = await runRestockTick(cfgT, T0 + 40 * 60, { fetchFn: tickFetch, notifyFn });
    eq(sentMsgs.length, 1, "sustained in-stock: no repeat");
    eq(orderFetches, 1, "sustained in-stock: coupon not re-searched");
    pageState = "out";
    await runRestockTick(cfgT, T0 + 60 * 60, { fetchFn: tickFetch, notifyFn });
    eq(cfgT.plans[0].status, "out", "sell-out tracked");
    pageState = "unknown";
    tr = await runRestockTick(cfgT, T0 + 80 * 60, { fetchFn: tickFetch, notifyFn });
    eq(sentMsgs.length, 1, "unknown page: no false alert");
    eq(cfgT.plans[0].status, "out", "unknown keeps prior status");
    eq(cfgT.plans[0].last_result, "unknown", "unknown shown as 无法识别");
    pageState = "in";
    tr = await runRestockTick(cfgT, T0 + 100 * 60, { fetchFn: tickFetch, notifyFn });
    eq(sentMsgs.length, 2, "second restock notifies again");
    // Not due yet + master off + plan off.
    const beforeFetches = stockFetches;
    tr = await runRestockTick(cfgT, T0 + 105 * 60, { fetchFn: tickFetch, notifyFn });
    eq(tr.ran, false, "not due: round skipped");
    eq(stockFetches, beforeFetches, "not due: zero fetches");
    cfgT.enabled = false;
    tr = await runRestockTick(cfgT, T0 + 200 * 60, { fetchFn: tickFetch, notifyFn });
    eq(tr.ran, false, "master off: no check");
    cfgT.enabled = true; cfgT.plans[0].enabled = false;
    tr = await runRestockTick(cfgT, T0 + 220 * 60, { fetchFn: tickFetch, notifyFn });
    eq(tr.checked, 0, "plan switch off: that plan not checked");

    // 方糖 quota routing shared with alerts: full -> Telegram.
    const routeSettings = { site_title: "T", serverchan_daily: "",
      alerts: JSON.stringify({ enabled: true, serverchan_sendkey: "SCTx",
        telegram: { bot_token: "tok", chat_id: "42" }, webhook_url: "" }) };
    const chanCalls = [];
    const chanFetch = async (url) => { chanCalls.push(String(url)); return new Response("ok"); };
    // 到货文案 (Alex): 标注「VPS到货」+详情, 不显示 cf-panel/面板名前缀;
    // 方糖标题=首行, Telegram 正文同文; 其他告警前缀不变 (上方已测)。
    const arrival = restockMessage({ name: "绿云 BudgetKVMAZ-2", note: "凤凰城 · 2核4G · 35G SSD · 4TB/月",
      price: 25, coupon: "CODE1", order_url: "https://example.com/order" }, T0);
    ok(arrival.startsWith("🔔 VPS到货：绿云 BudgetKVMAZ-2"), "arrival title labels VPS到货 + plan name", arrival);
    ok(arrival.includes("机房/配置：凤凰城") && arrival.includes("价格：$25/年")
      && arrival.includes("优惠码：CODE1") && arrival.includes("下单链接：https://example.com/order")
      && arrival.includes("（北京时间）"), "arrival body carries config/price/coupon/link/Beijing time", arrival);
    ok(!/cf-panel|vps-panel|补货提醒/.test(arrival), "arrival text has no cf-panel/panel wording", arrival);
    const arrivalBodies = [];
    const arrivalFetch = async (url, init) => { arrivalBodies.push(decodeURIComponent(String(init?.body || "").replace(/\+/g, " "))); return new Response("ok"); };
    await notify(routeSettings, arrival, arrivalFetch, { nowSec: T0, noTitlePrefix: true });
    ok(arrivalBodies.length === 1 && arrivalBodies[0].includes("title=🔔 VPS到货：绿云 BudgetKVMAZ-2")
      && !arrivalBodies[0].includes("[T]"), "方糖 arrival title has no panel prefix", arrivalBodies.join(" | "));
    let nr = await notify(routeSettings, arrival, chanFetch, { nowSec: T0, noTitlePrefix: true });
    eq(nr.ok.join(","), "Server酱", "restock notify: 方糖 first");
    // exhaust the 5/day free quota
    routeSettings.serverchan_daily = JSON.stringify({
      date: new Date((T0 + 8 * 3600) * 1000).toISOString().slice(0, 10), count: 5 });
    chanCalls.length = 0;
    const tgBodies = [];
    nr = await notify(routeSettings, arrival, async (url, init) => {
      chanCalls.push(String(url));
      tgBodies.push(decodeURIComponent(String(init?.body || "").replace(/\+/g, " ")));
      return new Response("ok");
    }, { nowSec: T0, noTitlePrefix: true });
    eq(nr.ok.join(","), "Telegram", "方糖 quota full: Telegram");
    ok(tgBodies[0].includes("text=🔔 VPS到货：绿云 BudgetKVMAZ-2") && !tgBodies[0].includes("[T]"),
      "Telegram arrival body has no panel prefix", tgBodies.join(" | "));
    ok(chanCalls[0].includes("api.telegram.org"), "telegram endpoint used after quota");

    // Cron integration: due round runs inside runCron, persists status.
    const envCron = makeEnv();
    const { auth: authCron } = await setupAdmin(envCron, "CronPass1!");
    await req(envCron, "/api/restock", { headers: authCron }); // seed view
    const cronFetch = async (url) => String(url).includes("pickmyvps")
      ? new Response("<p>BudgetKVMAZ-2 有货 Order Now</p>")
      : new Response("<p>Out of Stock 0 Available 售罄</p>");
    const cronRes = await runCron(envCron, T0, cronFetch);
    eq(cronRes.restock.ran, true, "cron runs due restock round");
    eq(cronRes.restock.checked, 7, "cron checks 7 enabled default plans");
    rr = await req(envCron, "/api/restock", { headers: authCron });
    eq(rr.json.restock.plans.find((p) => p.id === "seed-gc-az").status, "in",
      "cron restock status persisted");
    eq(rr.json.restock.last_check_at, T0, "cron last check persisted");

    // 立即检查 (Alex): force round bypasses the interval due-check,
    // backend rate-limits manual checks to one per 60s.
    {
      let manualFetches = 0;
      const manualFetch = async () => { manualFetches++;
        return new Response("<p>Out of Stock 0 Available 售罄</p>"); };
      // last_check_at is T0 and interval is 20min: not due, but manual runs
      let mr = await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 60, fetchFn: manualFetch, body: { action: "check_now" } });
      eq(mr.json.ok, true, "check_now runs before interval due");
      eq(mr.json.checked, 7, "check_now checks all enabled plans");
      eq(mr.json.restock.last_check_at, T0 + 60, "check_now updates last check time");
      eq(mr.json.restock.next_check_at, T0 + 60 + 20 * 60, "check_now pushes next auto check");
      ok(manualFetches >= 6, "check_now really fetched stock pages (shared pages deduped)");
      const fetchesAfterFirst = manualFetches;
      mr = await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 90, fetchFn: manualFetch, body: { action: "check_now" } });
      eq(mr.status, 429, "check_now within 60s rate-limited");
      ok(mr.json.error.includes("秒后再点"), "rate limit tells wait seconds");
      eq(manualFetches, fetchesAfterFirst, "rate-limited: zero fetches");
      mr = await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 121, fetchFn: manualFetch, body: { action: "check_now" } });
      eq(mr.json.ok, true, "check_now allowed again after 60s");
      await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 200, body: { action: "toggle_master", enabled: false } });
      mr = await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 300, fetchFn: manualFetch, body: { action: "check_now" } });
      eq(mr.status, 409, "check_now with master off rejected with hint");
      await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 300, body: { action: "toggle_master", enabled: true } });
      ok(DASHBOARD_HTML.includes('class="rcheck" onclick="checkRestockNow()"'),
        "immediate-check button rendered under interval row");
      ok(DASHBOARD_HTML.includes("检查中…") && DASHBOARD_HTML.includes("restockChecking"),
        "check button busy state prevents repeat taps");
      ok(DASHBOARD_HTML.includes("restockPollStart") && DASHBOARD_HTML.includes("probe_tasks"),
        "sheet polls for probe results while open");
      // 修复 twice 3s apart: both run, never "秒后再点修复".
      let fr = await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 400, fetchFn: manualFetch, body: { action: "fix_plan", id: "seed-gc-az" } });
      eq(fr.json.ok, true, "fix_plan first click runs");
      eq(fr.json.checked, 1, "fix_plan checks only that plan");
      fr = await req(envCron, "/api/restock", { method: "POST", headers: authCron,
        now: T0 + 403, fetchFn: manualFetch, body: { action: "fix_plan", id: "seed-gc-az" } });
      eq(fr.json.ok, true, "fix_plan retry 3s later runs, no rate limit");
      eq(fr.json.checked, 1, "fix_plan retry rechecks that plan");
    }

    // PickMyVPS real page structure (fetched 2026-12-30): visible 售罄
    // badge plus stats text containing bare 有货 （有货比例/有货 1%) and
    // JSON-LD offers. Must read out, not 无法识别.
    const pickOut = `<html><head><title>GreenCloud BudgetKVMAZ-2 补货 - PickMyVPS</title>
      <script type="application/ld+json">{"@type":"Product","name":"GreenCloud BudgetKVMAZ-2",
      "offers":{"@type":"Offer","price":"25.00","priceCurrency":"USD",
      "availability":"https://schema.org/OutOfStock"}}</script></head><body>
      <h1>GreenCloud BudgetKVMAZ-2</h1><p>配置 2C / 4G / 35G SSD @ 10Gbps</p>
      <p>地区 🇺🇸凤凰城 北美</p><h2>价格</h2><p>$25.00 / 年付 ≈ ¥167</p>
      <p>售罄 上次补货 21 小时前</p><p>通常 18 分钟内售罄 · 近 30 天补 3 次</p>
      <h2>近 90 天有货比例</h2><p>2026-12-29 有货 1%</p>
      <h2>补货时段（北京时间）</h2><p>10:00–11:00 3 次</p></body></html>`;
    eq(parseStock(pickOut, "绿云 BudgetKVMAZ-2"), "out", "pickmyvps sold-out page reads out");
    const pickOutNoLd = pickOut.replace(/<script[\s\S]*?<\/script>/, "");
    eq(parseStock(pickOutNoLd, "绿云 BudgetKVMAZ-2"), "out",
      "pickmyvps sold-out without JSON-LD still out (stats 有货 stripped)");
    const pickIn = pickOut.replace("OutOfStock", "InStock")
      .replace("售罄 上次补货 21 小时前", "有货 上次补货 5 分钟前");
    eq(parseStock(pickIn, "绿云 BudgetKVMAZ-2"), "in", "pickmyvps in-stock page reads in");
    eq(parseStock(pickIn.replace(/<script[\s\S]*?<\/script>/, ""), "绿云 BudgetKVMAZ-2"),
      "in", "pickmyvps in-stock badge without JSON-LD reads in");

    // Unseen （新货上架） lifecycle: transition sets unseen, sustained
    // keeps it, ack clears one by one, sell-out clears, restock re-sets.
    const cfgU = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
      last_check_at: 0, plans: [
        { id: "u1", name: "绿云 BudgetKVMAZ-2", stock_url: "https://example.com/a",
          order_url: "https://example.com/a", enabled: true, status: "out" },
        { id: "u2", name: "绿云 BudgetKVMLA-2", stock_url: "https://example.com/b",
          order_url: "https://example.com/b", enabled: true, status: "out" }] });
    let uState = { a: "in", b: "in" };
    const uFetch = async (url) => new Response(
      uState[String(url).endsWith("/a") ? "a" : "b"] === "in"
        ? "<p>Order Now 有货</p>" : uState[String(url).endsWith("/a") ? "a" : "b"] === "out"
        ? "<p>Out of Stock 售罄</p>" : "<p>???</p>");
    const uNotify = async () => ({ ok: ["Server酱"], failed: [] });
    await runRestockTick(cfgU, T0, { fetchFn: uFetch, notifyFn: uNotify });
    eq(cfgU.plans.filter((p) => p.unseen).length, 2, "restock sets unseen on both plans");
    await runRestockTick(cfgU, T0 + 20 * 60, { fetchFn: uFetch, notifyFn: uNotify });
    eq(cfgU.plans.filter((p) => p.unseen).length, 2, "sustained in-stock keeps unseen");
    // ack via API shape: one acked, other still unseen -> button stays green
    const envU = makeEnv();
    const { auth: authU } = await setupAdmin(envU, "UnseenPass1!");
    await req(envU, "/api/restock", { headers: authU });
    // seed unseen through a cron round where pickmyvps plans are in stock
    const uCronFetch = async (url) => String(url).includes("pickmyvps")
      ? new Response("<p>BudgetKVM 有货 Order Now</p>")
      : new Response("<p>Out of Stock 售罄</p>");
    await runCron(envU, T0, uCronFetch);
    let ru = await req(envU, "/api/restock", { headers: authU });
    eq(ru.json.restock.unseen_count, 3, "three greencloud restocks unseen");
    let stU = await req(envU, "/api/state", { headers: authU });
    eq(stU.json.restock_unseen, 3, "home state carries unseen count for green button");
    ru = await req(envU, "/api/restock", { method: "POST", headers: authU,
      body: { action: "ack_plan", id: "seed-gc-az" } });
    eq(ru.json.restock.unseen_count, 2, "ack one plan: others still unseen");
    eq(ru.json.restock.plans.find((p) => p.id === "seed-gc-az").unseen, false,
      "acked plan marker cleared");
    ru = await req(envU, "/api/restock", { headers: authU }); // refresh / other device
    eq(ru.json.restock.unseen_count, 2, "unseen persists across reload (server-side)");
    await req(envU, "/api/restock", { method: "POST", headers: authU,
      body: { action: "ack_plan", id: "seed-gc-la" } });
    ru = await req(envU, "/api/restock", { method: "POST", headers: authU,
      body: { action: "ack_plan", id: "seed-gc-sjc" } });
    eq(ru.json.restock.unseen_count, 0, "all acked: button back to normal");
    stU = await req(envU, "/api/state", { headers: authU });
    eq(stU.json.restock_unseen, 0, "home state unseen cleared after all acked");
    // sell-out must NOT clear unseen: green stays until ack tap
    uState = { a: "out", b: "in" };
    await runRestockTick(cfgU, T0 + 40 * 60, { fetchFn: uFetch, notifyFn: uNotify });
    eq(cfgU.plans[0].unseen, true, "sell-out keeps unseen until ack");
    eq(cfgU.plans[1].unseen, true, "other plan unseen untouched");
    uState = { a: "in", b: "in" };
    await runRestockTick(cfgU, T0 + 60 * 60, { fetchFn: uFetch, notifyFn: uNotify });
    eq(cfgU.plans[0].unseen, true, "restock again re-sets unseen");
    // Regression (Alex real device): 方糖 alert arrived but button not
    // green. unseen must be persisted BEFORE notify, survive notify
    // failure and a later sell-out round; only ack clears it.
    {
      const cfgR = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "r1", name: "绿云 BudgetKVMAZ-2",
          stock_url: "https://example.com/r", order_url: "https://example.com/r",
          enabled: true, status: "out" }] });
      let persistedUnseen = null;
      await runRestockTick(cfgR, T0, {
        fetchFn: async () => new Response("<p>Order Now 有货</p>"),
        persistFn: async (c) => { persistedUnseen = c.plans[0].unseen; },
        notifyFn: async () => ({ ok: [], failed: ["Server酱"] }) });
      eq(persistedUnseen, true, "unseen persisted before notify");
      eq(cfgR.plans[0].unseen, true, "notify failure still unseen (green)");
      await runRestockTick(cfgR, T0 + 20 * 60, {
        fetchFn: async () => new Response("<p>Out of Stock 售罄</p>"),
        notifyFn: uNotify });
      eq(cfgR.plans[0].unseen, true, "later sell-out round keeps green until ack");
    }

    // Legacy migration (Alex real device): TNAHosting restocked under
    // v20261230.2 before unseen existed (.3), so stored status=in with
    // no unseen and sustained stock never re-triggers. Upgrade must
    // backfill unseen once; ack restores and reload never re-greens.
    {
      const legacy = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: T0, plans: [{ id: "seed-tna", name: "TNAHosting SSD KVM 1GB",
          stock_url: "https://example.com/tna", order_url: "https://example.com/tna",
          enabled: true, status: "in", last_result: "in" }] });
      eq(legacy.plans[0].unseen, true, "legacy in-stock without unseen backfilled green");
      const envL = makeEnv();
      const { auth: authL } = await setupAdmin(envL, "LegacyPass1!");
      await req(envL, "/api/restock", { headers: authL }); // seed defaults
      // simulate stored legacy state via import-shaped settings write:
      // ack flow is what must stick, so ack the backfilled plan shape
      const cfgL = normalizeRestock(JSON.stringify(legacy));
      cfgL.plans[0].unseen = false; cfgL.plans[0].acked = true;
      eq(normalizeRestock(JSON.stringify(cfgL)).plans[0].unseen, false,
        "acked legacy plan does not re-green on reload");
      await runRestockTick(cfgL, T0 + 20 * 60, {
        fetchFn: async () => new Response("<p>Order Now 有货</p>"), notifyFn: uNotify });
      eq(cfgL.plans[0].unseen, false, "sustained stock after ack stays normal");
    }

    // 无法识别 reasons: blocked vs no marker, cleared on clean verdict.
    const cfgE = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
      last_check_at: 0, plans: [{ id: "e1", name: "绿云 BudgetKVMAZ-2",
        stock_url: "https://example.com/stock", order_url: "https://example.com/stock",
        enabled: true, status: "out" }] });
    await runRestockTick(cfgE, T0, { fetchFn: async () => new Response("cf", { status: 403 }),
      notifyFn: uNotify });
    eq(cfgE.plans[0].last_result, "unknown", "blocked page unknown");
    ok(cfgE.plans[0].last_error.includes("被拦截") && cfgE.plans[0].last_error.includes("403"),
      "blocked reason shown", cfgE.plans[0].last_error);
    await runRestockTick(cfgE, T0 + 20 * 60,
      { fetchFn: async () => new Response("<p>hello</p>"), notifyFn: uNotify });
    eq(cfgE.plans[0].last_error, "库存页无标记，无在线探针", "no-marker reason shown");
    await runRestockTick(cfgE, T0 + 40 * 60,
      { fetchFn: async () => new Response(pickOut), notifyFn: uNotify });
    eq(cfgE.plans[0].last_result, "out", "pickmyvps fixture verdict out in tick");
    eq(cfgE.plans[0].last_error, "", "clean verdict clears reason");

    // Bot-wall reality (2026-12-30 sandbox): PickMyVPS + RackNerd cart
    // answer 403 "Just a moment..." to non-browser egress; the pages
    // themselves carry clear markers. 200 challenge pages must read as
    // 被拦截（人机验证）, a blocked fetch retries once with desktop UA,
    // and a walled stock page falls back to the official order page.
    eq(parseStock("<p>Out of Stock The plan you selected is out of stock and not available for ordering at this time.</p>",
      "RackNerd 黑五 1GB"), "out", "racknerd cart sold-out page reads out");
    eq(parseStock("<h2>Configure Your Server</h2><p>Choose Billing Cycle</p><p>Hostname</p><p>Root Password</p>",
      "RackNerd 黑五 1GB"), "in", "whmcs configure form reads in stock");
    {
      let calls = 0;
      const cfgW = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "w1", name: "绿云 BudgetKVMAZ-2",
          stock_url: "https://example.com/stock", order_url: "https://example.com/stock",
          enabled: true, status: "out" }] });
      await runRestockTick(cfgW, T0, { notifyFn: uNotify, fetchFn: async () => {
        calls++;
        return calls === 1
          ? new Response("<title>Just a moment...</title>cf-challenge", { status: 200 })
          : new Response(pickOut);
      } });
      eq(calls, 2, "challenge page retried once with desktop fingerprint");
      eq(cfgW.plans[0].last_result, "out", "retry verdict used");
      const cfgW2 = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "w2", name: "绿云 BudgetKVMAZ-2",
          stock_url: "https://example.com/stock", order_url: "https://example.com/stock",
          enabled: true, status: "out" }] });
      await runRestockTick(cfgW2, T0, { notifyFn: uNotify,
        fetchFn: async () => new Response("<title>请稍候…</title>challenge-platform", { status: 200 }) });
      eq(cfgW2.plans[0].last_error, "库存页人机验证，无在线探针", "200 challenge reason is blocked, not no-marker");
      // Stock page walled, order page readable -> order verdict wins.
      const cfgW3 = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "w3", name: "绿云 BudgetKVMLA-2",
          stock_url: "https://example.com/stock", order_url: "https://example.com/order",
          enabled: true, status: "out" }] });
      await runRestockTick(cfgW3, T0, { notifyFn: uNotify, fetchFn: async (url) =>
        String(url).includes("/order")
          ? new Response("<p>Out of Stock</p>")
          : new Response("cf", { status: 403 }) });
      eq(cfgW3.plans[0].last_result, "out", "order page fallback verdict when stock page walled");
      eq(cfgW3.plans[0].last_error, "", "fallback verdict clears blocked reason");
      // LA/SJC reality: stock (PickMyVPS) + order (pid) both walled,
      // category list page readable -> verdict from plan-name window.
      const catPage = "<p>BudgetKVMSJC-2 Order Now $25</p><p>BudgetKVMLA-2 Out of Stock $25</p><p>BudgetKVMAZ-2 Out of Stock</p>";
      const cfgW4 = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "seed-gc-la", name: "绿云 BudgetKVMLA-2",
          stock_url: "https://example.com/stock", order_url: "https://example.com/order",
          enabled: true, status: "out" }] });
      ok(cfgW4.plans[0].fallback_url.includes("budget-kvm-sale"),
        "seed LA plan fallback category url backfilled", cfgW4.plans[0].fallback_url);
      await runRestockTick(cfgW4, T0, { notifyFn: uNotify, probeAvailable: true,
        fetchFn: async (url) => String(url).includes("budget-kvm-sale")
          ? new Response(catPage) : new Response("cf", { status: 403 }) });
      eq(cfgW4.plans[0].last_result, "out", "category fallback verdict when stock+order walled");
      eq(cfgW4.plans[0].last_error, "", "category verdict clears reason");
      // All three walled (incl. One moment challenge) -> staged reason
      // per address + probe queue carrying all three urls and the name.
      const cfgW5 = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "seed-gc-sjc", name: "绿云 BudgetKVMSJC-2",
          stock_url: "https://example.com/stock", order_url: "https://example.com/order",
          enabled: true, status: "out" }] });
      await runRestockTick(cfgW5, T0, { notifyFn: uNotify, probeAvailable: true,
        fetchFn: async (url) => String(url).includes("budget-kvm-sale")
          ? new Response("<title>One moment, please...</title>", { status: 200 })
          : new Response("cf", { status: 403 }) });
      eq(cfgW5.plans[0].last_error,
        "库存页被拦截403·下单页被拦截403·备用页人机验证·聚合站被拦截403，探针代查中",
        "per-address staged reason", cfgW5.plans[0].last_error);
      eq(cfgW5.probe_tasks[0].urls.length, 4, "probe task carries stock+order+fallback+aggregator");
      eq(cfgW5.probe_tasks[0].name, "绿云 BudgetKVMSJC-2", "probe task carries plan name for snippet window");
      ok(AGENT_SH.includes("one moment, please") && AGENT_SH.includes('snippet(text, t.get("name"'),
        "agent snippet: challenge variant + plan-name window");
      // TNAHosting: stock=order page walled 403, category list page
      // is the third source; list prints "SSD KVM 1GB" (no provider
      // word, no long alphanumeric token) among other plans.
      const tnaCat = "<p>SSD KVM 2GB Order Now $24</p><p>SSD KVM 1GB Out of Stock $16</p><p>SSD KVM 4GB Order Now $60</p>";
      eq(parseStock(tnaCat, "TNAHosting SSD KVM 1GB"), "out",
        "tna category window: nearest marker after SSD KVM 1GB wins");
      eq(parseStock(tnaCat.replace("SSD KVM 1GB Out of Stock", "SSD KVM 1GB Order Now"),
        "TNAHosting SSD KVM 1GB"), "in", "tna category window in-stock");
      const cfgTna = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "seed-tna", name: "TNAHosting SSD KVM 1GB",
          stock_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
          order_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
          enabled: true, status: "in", acked: true }] });
      eq(cfgTna.plans[0].fallback_url,
        "https://tnahosting.net/billing/index.php/store/kvm-ssd",
        "seed tna fallback category url backfilled");
      await runRestockTick(cfgTna, T0, { notifyFn: uNotify, probeAvailable: true,
        fetchFn: async (url) => String(url).endsWith("/store/kvm-ssd")
          ? new Response(tnaCat) : new Response("cf", { status: 403 }) });
      eq(cfgTna.plans[0].last_result, "out", "tna category fallback verdict when product page walled");
      eq(cfgTna.plans[0].last_error, "", "tna category verdict clears reason");
      ok(AGENT_SH.includes("words[len(words)-n:]"),
        "agent snippet: provider-less phrase candidates for list pages");
      // Fourth ring: official pages all walled (TNAHosting reality
      // 2026-12-30), aggregator JSON-LD decides with freshness gate
      // and per-address diagnostic evidence.
      eq(cfgTna.plans[0].alt_url, "https://crowsnest.network/plan/tnahosting/ssd-kvm-1gb/",
        "seed tna aggregator alt_url backfilled");
      const agg = (date) => '<script type="application/ld+json">{"offers":{"availability":"https://schema.org/InStock"}}</script>'
        + "<p>TNAHosting SSD KVM 1GB tracked, last checked " + date + ".</p>";
      eq(stockHit(agg("Dec 29, 2026"), "TNAHosting SSD KVM 1GB"), "命中InStock", "diag hit: JSON-LD");
      const tnaNow = Math.floor(Date.UTC(2026, 11, 30, 2, 0, 0) / 1000);
      eq(altFreshness(agg("Dec 29, 2026"), tnaNow).ageDays, 1, "aggregator freshness age");
      const cfgAlt = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "seed-tna", name: "TNAHosting SSD KVM 1GB",
          stock_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
          order_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
          enabled: true, status: "in", acked: true }] });
      await runRestockTick(cfgAlt, tnaNow, { notifyFn: uNotify, probeAvailable: true,
        fetchFn: async (url) => String(url).includes("crowsnest")
          ? new Response(agg("Dec 29, 2026")) : new Response("cf", { status: 403 }) });
      eq(cfgAlt.plans[0].last_result, "in", "aggregator fourth ring verdict when official walled");
      ok(cfgAlt.plans[0].last_diag.includes("库存页403") && cfgAlt.plans[0].last_diag.includes("聚合站200命中InStock"),
        "diag: per-address status + hit", cfgAlt.plans[0].last_diag);
      eq(cfgAlt.probe_tasks.length, 0, "aggregator verdict: no probe task queued");
      // Stale aggregator data must not decide.
      const cfgStale = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [{ id: "seed-tna", name: "TNAHosting SSD KVM 1GB",
          stock_url: "https://example.com/s", order_url: "https://example.com/o",
          enabled: true, status: "out" }] });
      await runRestockTick(cfgStale, tnaNow, { notifyFn: uNotify, probeAvailable: true,
        fetchFn: async (url) => String(url).includes("crowsnest")
          ? new Response(agg("Dec 20, 2026")) : new Response("cf", { status: 403 }) });
      eq(cfgStale.plans[0].last_result, "unknown", "stale aggregator data does not decide");
      ok(cfgStale.plans[0].last_error.includes("聚合站数据过期"), "stale reason staged", cfgStale.plans[0].last_error);
      eq(cfgStale.probe_tasks[0].urls.length, 4, "probe task carries four urls incl aggregator");
      ok(AGENT_SH.includes("[:4]") && AGENT_SH.includes("last checked"),
        "agent probe: four urls + freshness snippet");
      // Row layout (Alex 2026-12-30): desktop single row like before
      // (name/config left, status/switch/open/edit/delete right);
      // yellow reason/diag drops to its own full-width line below.
      ok(DASHBOARD_HTML.includes(".rstcol { display: block; text-align: right; flex: none; width: 230px; }")
        && DASHBOARD_HTML.includes(".sheet.rsheet { max-width: 720px; }")
        && DASHBOARD_HTML.includes(".rstcol { width: 165px; }")
        && !DASHBOARD_HTML.includes("min-width: 230px")
        && !DASHBOARD_HTML.includes("max-width: 300px"),
        "reason wraps inside fixed right column like mobile, sheet widened, no squeeze");
      // Mobile form width (Alex 2026-12-30): iOS auto-zooms the page
      // when a focused input font is <16px, pushing the sheet's right
      // edge off-screen; mobile form fields are 16px, sheet capped at
      // 100vw with no horizontal scroll, long URLs cannot stretch it.
      ok(DASHBOARD_HTML.includes("@media (max-width: 520px) { .rsheet .rform input, .rsheet .rform select, .rsheet .rform textarea, .sheet .sheetsearch input { font-size: 16px; } }")
        && DASHBOARD_HTML.includes(".rsheet { max-height: 88vh; max-width: 100vw; overflow-y: auto; overflow-x: hidden;")
        && DASHBOARD_HTML.includes(".rform input, .rform select, .rform textarea { width: 100%; max-width: 100%; min-width: 0;"),
        "mobile form: 16px fields (no iOS focus zoom), sheet <=100vw, no h-overflow");
      // Immediate check (force) runs the same chain incl. aggregator.
      const cfgForce = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: tnaNow, plans: [{ id: "seed-tna", name: "TNAHosting SSD KVM 1GB",
          stock_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
          order_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
          enabled: true, status: "out", acked: true }] });
      const forceRes = await runRestockTick(cfgForce, tnaNow + 60,
        { notifyFn: uNotify, probeAvailable: true, force: true,
          fetchFn: async (url) => String(url).includes("crowsnest")
            ? new Response(agg("Dec 29, 2026")) : new Response("cf", { status: 403 }) });
      ok(forceRes.ran && cfgForce.plans[0].last_result === "in"
        && cfgForce.plans[0].last_diag.includes("聚合站200命中InStock"),
        "immediate check executes aggregator fourth ring", cfgForce.plans[0].last_diag);
      ok(DASHBOARD_HTML.includes(".rnew { display: inline-block; white-space: nowrap;"),
        "new-stock marker stays one line");
      // GreenCloud SJC reality 2027-01-01: delisted from category
      // page (no marker), stock+order 403 -> aggregator ring decides.
      const gcAgg = '<script type="application/ld+json">{"offers":{"availability":"https://schema.org/OutOfStock"}}</script>'
        + "<p>BudgetKVMSJC-2 Stock confirmed: 2026-12-30 03:58 (UTC)</p>";
      eq(altFreshness(gcAgg, tnaNow).ageDays, 0, "vpscost ISO freshness parsed");
      const cfgGc = normalizeRestock({ seeded: true, enabled: true, interval_min: 20,
        last_check_at: 0, plans: [
          { id: "seed-gc-la", name: "绿云 BudgetKVMLA-2", enabled: true, status: "out",
            stock_url: "https://example.com/la-stock", order_url: "https://example.com/la-order" },
          { id: "seed-gc-sjc", name: "绿云 BudgetKVMSJC-2", enabled: true, status: "out",
            stock_url: "https://example.com/sjc-stock", order_url: "https://example.com/sjc-order" },
          { id: "seed-gc-az", name: "绿云 BudgetKVMAZ-2", enabled: true, status: "out",
            stock_url: "https://example.com/az-stock",
            order_url: "https://greencloudvps.com/billing/store/budget-kvm-sale" },
          { id: "seed-rn-bf", name: "RackNerd 黑五 1GB", enabled: true, status: "out",
            stock_url: "https://example.com/rn-stock", order_url: "https://example.com/rn-stock" }] });
      ok(cfgGc.plans.every((x) => x.alt_url.includes("vpscost.com")),
        "greencloud x3 + racknerd unified aggregator ring backfilled");
      ok(cfgGc.plans[2].fallback_url.includes("budget-kvm-sale"),
        "seed AZ fallback category url backfilled like LA/SJC");
      let catFetches = 0;
      const catNoSjc = "<p>BudgetKVMLA-2 Out of Stock</p><p>BudgetKVMAZ-2 Out of Stock</p>";
      await runRestockTick(cfgGc, tnaNow, { notifyFn: uNotify, probeAvailable: true,
        fetchFn: async (url) => {
          const u = String(url);
          if (u.includes("budget-kvm-sale")) { catFetches++; return new Response(catNoSjc); }
          if (u.includes("vpscost")) return new Response(gcAgg);
          return new Response("cf", { status: 403 });
        } });
      eq(catFetches, 1, "shared category page fetched once per round");
      eq(cfgGc.plans[1].last_result, "out", "SJC delisted from category: aggregator verdict");
      eq(cfgGc.plans[1].last_error, "", "SJC aggregator verdict clears error");
      ok(cfgGc.plans[1].last_diag.includes("聚合站200命中OutOfStock"),
        "SJC diag names aggregator ring", cfgGc.plans[1].last_diag);
      eq(cfgGc.plans[3].last_result, "out", "racknerd 403: aggregator verdict");
      // 修复 button: onlyPlanId re-runs one plan full chain, others
      // and round schedule untouched; known verdict clears error so
      // the button (rendered only on unknown) disappears.
      cfgGc.plans[1].last_result = "unknown";
      cfgGc.plans[1].last_error = "库存页被拦截403，探针代查中";
      const schedBefore = cfgGc.last_check_at;
      const laChecked = cfgGc.plans[0].last_checked_at;
      await runRestockTick(cfgGc, tnaNow + 3600, { notifyFn: uNotify, probeAvailable: true,
        force: true, onlyPlanId: "seed-gc-sjc",
        fetchFn: async (url) => String(url).includes("vpscost")
          ? new Response(gcAgg.replace("2026-12-30", "2026-12-30"))
          : new Response("cf", { status: 403 }) });
      eq(cfgGc.plans[1].last_result, "out", "fix recheck: verdict known");
      eq(cfgGc.plans[1].last_error, "", "fix recheck: error cleared, button gone");
      eq(cfgGc.last_check_at, schedBefore, "fix recheck: schedule untouched");
      eq(cfgGc.plans[0].last_checked_at, laChecked, "fix recheck: other plans untouched");
      ok(DASHBOARD_HTML.includes('class="rfix"') && DASHBOARD_HTML.includes("fixRestockPlan")
        && DASHBOARD_HTML.includes('action: "fix_plan"'),
        "fix button beside unknown error wired to fix_plan");
      // Dedirock promo LA (Alex user-added, 2027-01-01): merchant
      // pages 403 Worker AND probes, so fix never resolved. Known
      // aggregator ring (KiX, rechecked 30min) backfilled by
      // name/url match; status badge sits BEFORE the plan name and
      // the next card is In stock — must still judge this plan out.
      const kixPage = "<p>DediRock Out of stock</p><h3>Promo 2 GB KVM VPS LA</h3>"
        + "<p>1 vCPU 2 GB RAM 30 GB SSD 1.95 TB traffic 1 Gbps Los Angeles</p>"
        + "<p>$12.88/yr billed yearly</p>"
        + "<p>DediRock In stock</p><h3>Promo 2 GB KVM VPS NY</h3>"
        + "<p>1 vCPU 2 GB RAM 30 GB SSD New York $12.88/yr</p>";
      eq(parseStock(kixPage, "促销 2 GB KVM VPS 洛杉矶", "Promo 2 GB KVM VPS LA"),
        "out", "kix badge-before-name: LA out despite NY in stock");
      eq(parseStock(kixPage.replace("Out of stock", "In stock"),
        "促销 2 GB KVM VPS 洛杉矶", "Promo 2 GB KVM VPS LA"),
        "in", "kix badge-before-name: LA in when badge flips");
      const cfgDedi = normalizeRestock({ seeded: true, enabled: true,
        interval_min: 20, last_check_at: 0, plans: [
          { id: "user-dedi", name: "促销 2 GB KVM VPS 洛杉矶", enabled: true,
            status: "unknown", last_result: "unknown",
            last_error: "库存页被拦截403，探针代查中",
            stock_url: "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles",
            order_url: "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles" }] });
      eq(cfgDedi.plans[0].alt_url, "https://cloud.kixtools.com/en/provider/dedirock",
        "dedirock promo LA aggregator ring backfilled");
      eq(cfgDedi.plans[0].alt_name, "Promo 2 GB KVM VPS LA",
        "dedirock aggregator alt_name backfilled");
      await runRestockTick(cfgDedi, tnaNow + 7200, { notifyFn: uNotify,
        probeAvailable: true, force: true, onlyPlanId: "user-dedi",
        fetchFn: async (url) => String(url).includes("kixtools")
          ? new Response(kixPage) : new Response("cf", { status: 403 }) });
      eq(cfgDedi.plans[0].last_result, "out",
        "dedirock fix: aggregator verdict sold out");
      eq(cfgDedi.plans[0].last_error, "",
        "dedirock fix: error cleared, button disappears");
      ok(cfgDedi.plans[0].last_diag.includes("聚合站200"),
        "dedirock diag names aggregator ring", cfgDedi.plans[0].last_diag);
      eq(cfgDedi.probe_tasks.length, 0,
        "dedirock fix: no probe task left queued");
    }
    // Mobile restock button sits just below the domain-reminder line:
    // top:-48px (up 8px from -40), title row reserve unchanged.
    ok(DASHBOARD_HTML.includes("h1 .restockbtn { position: absolute; right: 0; top: -48px;"),
      "mobile restock button raised toward domain line");

    // Edit plan: prefill is UI-side; API update saves, address change
    // resets verdict/unseen/stale coupon, refetch coupon kept.
    ok(DASHBOARD_HTML.includes("openRestockEdit") && DASHBOARD_HTML.includes("编辑盯货套餐")
      && DASHBOARD_HTML.includes("保存修改"), "edit form present");
    ok(DASHBOARD_HTML.includes("event.stopPropagation();deleteRestockPlan")
      && DASHBOARD_HTML.includes("event.stopPropagation();ackRestockPlan"),
      "delete/marker clicks do not open edit");
    let re2 = await req(envU, "/api/restock", { method: "POST", headers: authU, body: {
      action: "update_plan", id: "seed-gc-az", name: "绿云凤凰城改名", note: "凤凰城 · 2核4G",
      price: 26, stock_url: "https://stock.pickmyvps.com/store/greencloud/budgetkvmaz-2-wo17t2h5c7",
      order_url: "https://greencloudvps.com/billing/store/budget-kvm-sale",
      status: "out", coupon: "", coupon_note: "" } });
    const edited = re2.json.restock.plans.find((p) => p.id === "seed-gc-az");
    eq(edited.name, "绿云凤凰城改名", "edit save: name updated in list");
    eq(edited.price, 26, "edit save: price updated");
    eq(edited.status, "out", "edit save: status from form");
    re2 = await req(envU, "/api/restock", { method: "POST", headers: authU, body: {
      action: "update_plan", id: "seed-gc-az", name: "绿云凤凰城改名", note: "凤凰城",
      price: 25, stock_url: "https://example.com/new-stock",
      order_url: "https://example.com/order", coupon: "", coupon_note: "" } });
    const moved = re2.json.restock.plans.find((p) => p.id === "seed-gc-az");
    eq(moved.stock_url, "https://example.com/new-stock", "edit save: new address");
    eq(moved.status, "unknown", "address change: verdict reset for new page");
    eq(moved.unseen, false, "address change: unseen cleared");
    // UI anchors: normal colour = 排序 colour, green unseen, mobile row 2
    ok(DASHBOARD_HTML.includes(".restockbtn { float: right; margin-right: 6px; font-size: 13px; color: #3a7cc0; background: #fff; border: 1px solid #c9d8e6;"),
      "restock button normal colour matches sort button");
    ok(DASHBOARD_HTML.includes(".restockbtn.unseen { background: #30d158"),
      "restock button green when unseen");
    ok(DASHBOARD_HTML.includes("h1 .restockbtn { position: absolute; right: 0; top: -48px;"),
      "mobile restock button on row above sort/gear");
    ok(DASHBOARD_HTML.includes('class="redit"') && DASHBOARD_HTML.includes(">编辑</button>"),
      "per-plan blue edit button present");
    ok(DASHBOARD_HTML.indexOf('class="redit"') < DASHBOARD_HTML.indexOf('class="rdel"'),
      "edit button left of delete");
    ok(DASHBOARD_HTML.includes('class="ropen"') && DASHBOARD_HTML.includes(">打开↗</a>")
      && DASHBOARD_HTML.includes('target="_blank" rel="noopener noreferrer"'),
      "per-plan open-link button opens order page in new tab");
    ok(DASHBOARD_HTML.indexOf('class="ropen"') < DASHBOARD_HTML.indexOf('class="redit"'),
      "open button left of edit");
    ok(DASHBOARD_HTML.includes("p.order_url") && DASHBOARD_HTML.includes("p.stock_url"),
      "open link falls back to stock url, hidden when neither");
    ok(DASHBOARD_HTML.includes('class="racts"') && DASHBOARD_HTML.includes('class="ract1"')
      && DASHBOARD_HTML.includes('class="ract3"')
      && DASHBOARD_HTML.includes(".racts { flex-direction: column; align-items: flex-end;")
      && DASHBOARD_HTML.includes(".rrow.plan .grow { flex: 1 1 0; min-width: 0; }"),
      "mobile plan row: text left wide, controls stacked in rows right");
    ok(DASHBOARD_HTML.includes('class="rcoupon"') && DASHBOARD_HTML.includes("· 点我复制</button>")
      && DASHBOARD_HTML.includes("border: 1px dashed rgba(36,138,61,.6)")
      && DASHBOARD_HTML.includes("event.stopPropagation();copyRestockCoupon(this,"),
      "coupon green dashed capsule under config, whole capsule copies, no row-edit trigger");
    ok(DASHBOARD_HTML.includes("已复制 ✓") && DASHBOARD_HTML.includes("优惠码：暂无"),
      "coupon copy feedback in place, no-coupon grey text");
    ok(DASHBOARD_HTML.includes("等下一轮检查确认原因"),
      "unknown without recorded reason still shows placeholder reason");
    ok(DASHBOARD_HTML.includes("ptrAllowed") && DASHBOARD_HTML.includes("松开刷新")
      && DASHBOARD_HTML.includes('d.version !== "__VERSION__"'),
      "mobile pull-to-refresh with version check present");
    ok(DASHBOARD_HTML.includes('return "已更新到 " + ver;')
      && DASHBOARD_HTML.includes('return "已是最新 " + ver;')
      && DASHBOARD_HTML.includes('localStorage.setItem("ptrPull"')
      && DASHBOARD_HTML.includes('localStorage.getItem("ptrPull")')
      && DASHBOARD_HTML.includes("overscroll-behavior-y: none")
      && DASHBOARD_HTML.includes("}, 2500);"),
      "pull-to-refresh shows version capsule ~2.5s (updated / latest), durable marker + native PTR disabled");
    ok(DASHBOARD_HTML.includes('localStorage.getItem("panelLastVersion")')
      && DASHBOARD_HTML.includes("ptrVersionMsg(ptrPull, ptrLastVer"),
      "version capsule decision uses pull marker + last-seen version on both mobile and desktop");
    {
      // Simulate the exact first-pull transition: old page pulls, server
      // already on new version, reload -> capsule must say updated on the
      // FIRST pull, even if the pull marker was lost during reload.
      const mv = DASHBOARD_HTML.match(/function ptrVerNum[\s\S]*?\n}/);
      const mm = DASHBOARD_HTML.match(/function ptrVersionMsg[\s\S]*?\n}/);
      ok(!!mv && !!mm, "ptr version decision helpers present");
      const ptrVerNum = eval("(" + mv[0].replace("function ptrVerNum", "function") + ")");
      const ptrVersionMsg = eval("(" + mm[0].replace("function ptrVersionMsg", "function") + ")");
      const now = Date.now();
      ok(ptrVersionMsg({ v: "v20261230.9", t: now }, "v20261230.9", "v20261230.10", 390, now) === "已更新到 v20261230.10",
        "first pull old->new shows updated immediately");
      ok(ptrVersionMsg(null, "v20261230.9", "v20261230.10", 390, now) === "已更新到 v20261230.10",
        "marker lost in reload: last-seen version still shows updated on mobile");
      ok(ptrVersionMsg({ v: "v20261230.10", t: now }, "v20261230.10", "v20261230.10", 390, now) === "已是最新 v20261230.10",
        "pull when already latest shows latest");
      ok(ptrVersionMsg(null, "v20261230.10", "v20261230.10", 390, now) === null,
        "mobile normal open same version: no capsule");
      ok(ptrVersionMsg(null, "v20261230.9", "v20261230.10", 1280, now) === "已更新到 v20261230.10",
        "desktop refresh to newer version shows updated");
      ok(ptrVersionMsg(null, "v20261230.10", "v20261230.10", 1280, now) === null,
        "desktop same version: no capsule");
      ok(ptrVersionMsg(null, null, "v20261230.10", 390, now) === null,
        "first ever open: no capsule");
    }
    ok(DASHBOARD_HTML.includes("#ptr { position: fixed;")
      && DASHBOARD_HTML.includes("pointer-events: none; transition: transform .18s ease; }")
      && DASHBOARD_HTML.includes("@media (prefers-color-scheme: dark) { #ptr {"),
      "version capsule top overlay, click-through, dark theme synced");
    ok(DASHBOARD_HTML.includes("🟢 新货上架 · 点我确认"), "new-stock marker present");
    ok(DASHBOARD_HTML.includes("p.last_error"), "unknown reason rendered beside status");

    // Summary count capsule: 共 N 台 · 在线 X 台 (+ 离线 Y 台 only when
    // some offline), green/red dots, red rim when offline present.
    {
      const m = DASHBOARD_HTML.match(/function countCapHtml[\s\S]*?\n}/);
      ok(!!m, "count capsule helper present");
      const countCapHtml = eval("(" + m[0].replace("function countCapHtml", "function") + ")");
      const all = countCapHtml(2, 2);
      ok(all.includes("共 <b>2 台</b>") && all.includes("在线 2 台") && !all.includes("离线")
        && !all.includes("hasoff"), "capsule all online: no offline segment", all);
      const part = countCapHtml(5, 3);
      ok(part.includes("共 <b>5 台</b>") && part.includes("在线 3 台")
        && part.includes("离线 2 台") && part.includes("hasoff"),
        "capsule partial offline: red segment + rim", part);
      const none = countCapHtml(3, 0);
      ok(none.includes("在线 0 台") && none.includes("离线 3 台") && none.includes("hasoff"),
        "capsule all offline", none);
      ok(DASHBOARD_HTML.includes(".summary .countcap.hasoff { border-color: #f0b3ad; background: #fdf0ef; }")
        && DASHBOARD_HTML.includes(".con { color: #4ade80; }"),
        "capsule light/dark colours present");
    }


    // ---- Probe-agent restock fetch （代查） ----
    {
      const cfgP = normalizeRestock({ enabled: true, interval_min: 20, seeded: true, plans: [
        { id: "gc", name: "绿云 BudgetKVMAZ-2", note: "凤凰城", price: 25, enabled: true, status: "out",
          stock_url: "https://stock.example.com/gc", order_url: "https://shop.example.com/cart?pid=1" },
      ]});
      const blockedFetch = async () => new Response("Just a moment...", { status: 403 });
      let pNotify = [];
      const pNotifyFn = async (text) => { pNotify.push(text); return { ok: ["serverchan"], failed: [] }; };
      // No probe online: stays unknown with blocked reason, no queue.
      await runRestockTick(cfgP, T0, { fetchFn: blockedFetch, notifyFn: pNotifyFn, probeAvailable: false });
      eq(cfgP.plans[0].last_result, "unknown", "blocked no-probe: unknown");
      ok(cfgP.plans[0].last_error.includes("被拦截"), "blocked no-probe: reason shown", cfgP.plans[0].last_error);
      eq(cfgP.probe_tasks.length, 0, "blocked no-probe: nothing queued");
      // Probe online: task queued with only the plan's own urls.
      await runRestockTick(cfgP, T0 + 20 * 60, { fetchFn: blockedFetch, notifyFn: pNotifyFn, probeAvailable: true });
      eq(cfgP.probe_tasks.length, 1, "blocked with probe: task queued");
      eq(JSON.stringify(cfgP.probe_tasks[0].urls),
        JSON.stringify(["https://stock.example.com/gc", "https://shop.example.com/cart?pid=1"]),
        "probe task urls are the plan's own stock+order pages");
      ok(cfgP.plans[0].last_error.includes("探针代查中"), "blocked with probe: UI says probe checking");
      const nonce = cfgP.probe_tasks[0].nonce;
      const taken1 = takeProbeTasks(cfgP, "dd", T0 + 20 * 60 + 30);
      eq(taken1.length, 1, "first agent takes probe task");
      eq(takeProbeTasks(cfgP, "cc", T0 + 20 * 60 + 40).length, 0, "second agent does not duplicate task");
      // Forged result (wrong nonce / foreign url) rejected.
      let pr = await applyProbeResults(cfgP, [{ nonce: "forged", plan_id: "gc",
        pages: [{ url: "https://stock.example.com/gc", status: 200, text: "In Stock Order Now" }] }],
        T0 + 21 * 60, { notifyFn: pNotifyFn });
      eq(pr.applied, 0, "forged nonce probe result rejected");
      eq(cfgP.plans[0].status, "out", "forged result does not change status");
      // Real result: in stock + coupon -> notify, unseen, status in.
      pr = await applyProbeResults(cfgP, [{ nonce, plan_id: "gc", pages: [
        { url: "https://stock.example.com/gc", status: 200, text: "BudgetKVMAZ-2 In Stock" },
        { url: "https://shop.example.com/cart?pid=1", status: 200, text: "Configure your server Root Password coupon: PROBE25" },
        { url: "https://evil.example.com/x", status: 200, text: "Out of Stock" },
      ]}], T0 + 22 * 60, { notifyFn: pNotifyFn });
      eq(pr.applied, 1, "probe result applied");
      eq(cfgP.plans[0].status, "in", "probe verdict in-stock applied");
      ok(cfgP.plans[0].unseen, "probe restock sets unseen (green button)");
      eq(cfgP.plans[0].coupon, "PROBE25", "probe restock coupon searched at transition");
      eq(pNotify.length, 1, "probe restock notified once");
      ok(pNotify[0].includes("PROBE25"), "probe notification carries coupon");
      eq(cfgP.probe_tasks.length, 0, "probe task consumed");
      ok(AGENT_SH.includes("restock_probe") && AGENT_SH.includes("run_restock_probe")
        && AGENT_SH.includes("169.254.0.0/16") && !AGENT_SH.includes("eval "),
        "agent probe fetch present, private ranges refused, no eval");
    }

    // ---- Generic fallback chain: probe rotation + staged reasons ----
    {
      const cfgR = normalizeRestock({ enabled: true, interval_min: 20, seeded: true, plans: [
        { id: "la", name: "绿云 BudgetKVMLA-2", note: "洛杉矶", price: 25, enabled: true, status: "out",
          stock_url: "https://stock.example.com/la", order_url: "https://shop.example.com/cart?pid=2" },
      ]});
      const blockedFetch = async () => new Response("Just a moment...", { status: 403 });
      const nFn = async () => ({ ok: ["serverchan"], failed: [] });
      await runRestockTick(cfgR, T0, { fetchFn: blockedFetch, notifyFn: nFn, probeAvailable: true });
      const nonceR = cfgR.probe_tasks[0].nonce;
      eq(takeProbeTasks(cfgR, "dd", T0 + 30).length, 1, "rotation: dd takes first");
      // DD also walled -> rotate, staged reason, task kept for CC.
      await applyProbeResults(cfgR, [{ nonce: nonceR, plan_id: "la", pages: [
        { url: "https://stock.example.com/la", status: 403, text: "Just a moment..." }]}],
        T0 + 60, { notifyFn: nFn, serverId: "dd", probeCount: 2 });
      eq(cfgR.probe_tasks.length, 1, "rotation: task kept after first probe walled");
      ok(cfgR.plans[0].last_error.includes("换探针代查中"), "rotation: staged reason", cfgR.plans[0].last_error);
      eq(takeProbeTasks(cfgR, "dd", T0 + 90).length, 0, "rotation: failed probe not re-offered");
      eq(takeProbeTasks(cfgR, "cc", T0 + 90).length, 1, "rotation: cc takes over");
      // CC reads it: sold out -> recovered automatically, reason cleared.
      await applyProbeResults(cfgR, [{ nonce: nonceR, plan_id: "la", pages: [
        { url: "https://stock.example.com/la", status: 200, text: "BudgetKVMLA-2 售罄 Out of Stock" }]}],
        T0 + 120, { notifyFn: nFn, serverId: "cc", probeCount: 2 });
      eq(cfgR.plans[0].status, "out", "rotation: second probe verdict applied");
      eq(cfgR.plans[0].last_error, "", "rotation: reason cleared on recovery");
      eq(cfgR.probe_tasks.length, 0, "rotation: task consumed on success");
      // All probes walled -> final staged reason, task dropped till next round.
      await runRestockTick(cfgR, T0 + 20 * 60, { fetchFn: blockedFetch, notifyFn: nFn, probeAvailable: true });
      const nonce2 = cfgR.probe_tasks[0].nonce;
      takeProbeTasks(cfgR, "dd", T0 + 20 * 60 + 10);
      await applyProbeResults(cfgR, [{ nonce: nonce2, plan_id: "la", pages: [
        { url: "https://stock.example.com/la", status: 403, text: "" }]}],
        T0 + 20 * 60 + 20, { notifyFn: nFn, serverId: "dd", probeCount: 2 });
      takeProbeTasks(cfgR, "cc", T0 + 20 * 60 + 30);
      await applyProbeResults(cfgR, [{ nonce: nonce2, plan_id: "la", pages: [
        { url: "https://stock.example.com/la", status: 403, text: "" }]}],
        T0 + 20 * 60 + 40, { notifyFn: nFn, serverId: "cc", probeCount: 2 });
      eq(cfgR.probe_tasks.length, 0, "all probes walled: task dropped");
      ok(cfgR.plans[0].last_error.includes("直抓和探针都读不到"),
        "all probes walled: final staged reason", cfgR.plans[0].last_error);
      // Unknown without block (no marker) also enters probe stage.
      const cfgU = normalizeRestock({ enabled: true, interval_min: 20, seeded: true, plans: [
        { id: "x", name: "X Plan", enabled: true, status: "out",
          stock_url: "https://stock.example.com/x", order_url: "" }]});
      await runRestockTick(cfgU, T0, { fetchFn: async () => new Response("<html>hello</html>"),
        notifyFn: nFn, probeAvailable: true });
      eq(cfgU.probe_tasks.length, 1, "no-marker unknown also queues probe");
      ok(cfgU.plans[0].last_error.includes("探针代查中"), "no-marker staged reason", cfgU.plans[0].last_error);
      // Dedirock promo stuck at 探针代查中 (2027-01-01): re-queueing
      // (auto round / fix click) must keep the in-flight nonce and
      // tried list, a silent assignee rotates after 180s (not 600),
      // and the agent snippet keys carry Chinese stock markers
      // (0 个可用) so a zh page verdict survives snippet extraction.
      const nonceU = cfgU.probe_tasks[0].nonce;
      takeProbeTasks(cfgU, "dd", T0 + 30);
      await runRestockTick(cfgU, T0 + 60, { fetchFn: async () => new Response("cf", { status: 403 }),
        notifyFn: nFn, probeAvailable: true, force: true, onlyPlanId: "x" });
      eq(cfgU.probe_tasks[0].nonce, nonceU, "requeue keeps in-flight probe nonce");
      eq(takeProbeTasks(cfgU, "cc", T0 + 30 + 179).length, 0, "silent probe holds task under 180s");
      eq(takeProbeTasks(cfgU, "cc", T0 + 30 + 181).length, 1, "silent probe rotates after 180s");
      ok(cfgU.probe_tasks[0].tried.includes("dd"), "silent probe counted as tried");
      ok(AGENT_SH.includes("个可用") && AGENT_SH.includes("无货")
        && AGENT_SH.includes("立即购买"), "agent snippet keys carry zh stock markers");
      // Fix button has NO server rate limit (Alex 2027-01-01 20:59:
      // retrying a still-unknown plan was told "7 秒后再点修复").
      // The button only disables itself while in flight.
      const workerSrc = await (await import("node:fs/promises"))
        .readFile(new URL("../src/worker.js", import.meta.url), "utf8");
      ok(!workerSrc.includes("秒后再点修复"),
        "fix button: no rate-limit rejection left in worker");
      eq(normalizeRestock({ seeded: true, plans: [{ id: "d", name: "促销 2 GB KVM VPS 洛杉矶",
        stock_url: "https://billing.dedirock.com/index.php/store/promo-vps-los-angeles",
        last_checked_at: T0, last_fix_at: T0 }] }).plans[0].last_fix_at, T0,
        "last_fix_at kept as diagnostic stamp only");
    }

    // ---- Backup round-trip: ALL settings identical after restore ----
    {
      const full = {
        format: "vps-panel-cf", version: 2,
        settings: {
          dashboard_user: "boss", dashboard_password: await hashPassword("Boss!Pass1"),
          site_title: "我的面板", bg_color: "#dfe9f5",
          group_labels: { oracle: "甲骨文组", aws: "亚马逊组", vps: "普通组" },
          home_groups: { custom: [{ id: "g1", name: "主力", members: ["dd"] }],
            order: { oracle: [], aws: [], vps: ["cc", "dd"], g1: ["dd"] } },
          alerts: { enabled: true, telegram: { bot_token: "123:fake-token", chat_id: "999" },
            serverchan_sendkey: "SCTfake", webhook: "https://hook.example.com/x",
            offline_min: 5, disk_pct: 90, traffic_pct: 85, expire_days: 7 },
          quota_mode: "manual", quota_count_mode: "manual", quota_manual_count: 3,
          monitor_paused: "0", monitor_paused_at: 0, monitor_resumed_at: 0, monitor_resume_fresh_at: 0,
          serverchan_daily: JSON.stringify({ date: "2026-12-30", count: 2 }),
          cf_usage: JSON.stringify({ date: "2026-12-30", requests: 12345 }),
          browser_prefs: { home_view_mode: "kind", events_visible: "0",
            cmp_excluded_servers: JSON.stringify(["cc"]) },
          domain_reminders: { enabled: true, lead_months: 2, domains: [
            { id: "d1", domain: "example.com", start: "2026-01-01", expiry: "2027-01-01", sent: {} } ] },
          restock: { enabled: true, interval_min: 15, seeded: true, last_check_at: T0, plans: [
            { id: "gc", name: "绿云 BudgetKVMAZ-2", note: "凤凰城 · 2核4G", price: 25, enabled: true,
              stock_url: "https://stock.example.com/gc", order_url: "https://shop.example.com/cart?pid=1",
              status: "in", last_result: "in", last_checked_at: T0, coupon: "SAVE25",
              coupon_note: "年付优惠", coupon_at: T0, unseen: true, acked: false, last_error: "" },
            { id: "rn", name: "RackNerd 黑五 1GB", note: "多机房", price: 15.98, enabled: false,
              stock_url: "https://shop.example.com/rn", order_url: "",
              status: "unknown", last_result: "unknown", last_checked_at: T0,
              coupon: "", coupon_note: "", coupon_at: 0, unseen: false, acked: false,
              last_error: "页面被拦截（403）" },
          ]},
        },
        servers: [
          { id: "dd", name: "DD", token: "tok-dd", country: "us", flag: "🇺🇸", tags: ["主力"],
            quota_gb: 2048, quota_unit: "gib", net_mode: "both", reset_day: 1, period_tz: "utc",
            expire_date: "2027-09-27", show_alive: true, server_type: "vps",
            provider_manual: "DediRock", region_zh_manual: "洛杉矶", region_en_manual: "Los Angeles",
            created: "2026-10-05", created_auto: "2026-10-05", created_manual: "2026-10-01",
            last_ip: "107.174.123.59", last_ip4: "107.174.123.59", last_ip6: "",
            os: "Ubuntu 24.04 LTS", arch: "x86_64", virt: "kvm",
            vnstat_rx: 111, vnstat_tx: 222, vnstat_period: "2026-12-01",
            used_offset: 333, used_offset_period: "2026-12-01", throttle_cleared_until: 0,
            throttle: { enabled: true, pct: 80, mbps: 5 }, cutoff: { enabled: true, pct: 95 },
            ip_geo: { ip: "107.174.123.59", provider: "DediRock", city_zh: "洛杉矶",
              city_en: "Los Angeles", country: "us", ok: true, checked_at: T0 } },
          { id: "cc", name: "CC", token: "tok-cc", quota_gb: 4096, quota_unit: "gib",
            net_mode: "tx", reset_day: 1, expire_date: "2027-09-28", server_type: "vps" },
        ],
        monthly: [], bindings: [{ agent_id: "agent-dd-1", server_id: "dd" }],
        state: [], events: [], sent_alerts: [],
      };
      const envB1 = makeEnv(); const { auth: authB1 } = await setupAdmin(envB1, "BackPass1!");
      const impB1 = await importData(envB1.DB, full, T0);
      ok(!impB1.error, "full-settings import ok", JSON.stringify(impB1));
      const expB1 = await req(envB1, "/api/settings/export", { headers: authB1 });
      // Wipe: brand-new panel, different login, import the export.
      const envB2 = makeEnv(); const { auth: authB2 } = await setupAdmin(envB2, "OtherPass1!");
      const impB2 = await importData(envB2.DB, expB1.json, T0);
      ok(!impB2.error, "restore import ok", JSON.stringify(impB2));
      const expB2 = await req(envB2, "/api/settings/export", { headers: authB2 });
      const s1 = { ...expB1.json.settings }, s2 = { ...expB2.json.settings };
      delete s1.dashboard_user; delete s1.dashboard_password;
      delete s2.dashboard_user; delete s2.dashboard_password;
      eq(JSON.stringify(s2), JSON.stringify(s1),
        "backup round-trip: every setting identical (restock/groups/prefs/reminders/notify/quota)");
      const canon = (v) => Array.isArray(v) ? v.map(canon)
        : (v && typeof v === "object"
          ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
      eq(JSON.stringify(canon(expB2.json.servers)), JSON.stringify(canon(expB1.json.servers)),
        "backup round-trip: servers identical incl. token/ip_geo/throttle/calibration");
      eq(JSON.stringify(expB2.json.bindings), JSON.stringify(expB1.json.bindings),
        "backup round-trip: agent bindings identical");
      ok(!JSON.stringify(expB1.json).includes("session_secret"),
        "backup carries no session secret (re-login after restore)");
      eq(expB2.json.settings.restock.plans[0].unseen, true, "restock unseen survives backup");
      eq(expB2.json.settings.restock.plans[0].coupon, "SAVE25", "restock coupon survives backup");
      eq(expB2.json.settings.browser_prefs.home_view_mode, "kind", "browser prefs survive backup");
    }

    // Backup export/import carries restock.
    const expR = await req(envR, "/api/settings/export", { headers: authR });
    eq(expR.json.settings.restock.plans.length, 7, "export carries restock plans");
    const envImp = makeEnv();
    await setupAdmin(envImp, "ImpPass1!");
    const imp = await importData(envImp.DB, expR.json, T0);
    ok(!imp.error, "import with restock ok", JSON.stringify(imp));
    const rows = (await envImp.DB.prepare("SELECT v FROM settings WHERE k='restock'").all()).results;
    eq(JSON.parse(rows[0].v).plans.length, 7, "import restores restock plans");
  }

console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
