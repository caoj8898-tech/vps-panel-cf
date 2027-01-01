// Restock reminder （补货提醒）: watch VPS plan stock pages, notify only on
// sold-out -> in-stock. Coupon codes are searched at exactly two moments:
// when a plan address is first added (auto-fetch) and when it restocks.
// Normal rounds only check stock and never parse coupons.
//
// Quota budget: the 2-minute cron only does a due-check against the stored
// config (one settings row already loaded); a due round fetches each
// enabled plan once. Default 20 min x 7 plans = 72 rounds/day x 7 =
// 504 outbound fetches/day, zero extra Worker requests (cron already
// runs), ~72 small D1 writes/day. Hard caps below bound the worst case:
// 20 plans x every 5 min = 5,760 fetches/day, still far under the shared
// 100k/day account quota, and each fetch is time/size capped.

export const RESTOCK_MAX_PLANS = 20;
export const RESTOCK_MIN_INTERVAL = 5;
export const RESTOCK_MAX_INTERVAL = 120;
export const RESTOCK_DEFAULT_INTERVAL = 20;
export const RESTOCK_MANUAL_MIN_GAP_SEC = 60; // 立即检查 anti-spam floor
export const RESTOCK_FETCH_TIMEOUT_MS = 8000;
export const RESTOCK_MAX_BYTES = 512 * 1024;
export const RESTOCK_MAX_REDIRECTS = 3;

// Default watched plans, seeded once on first use (deleted ones never
// revive, same rule as domain reminders). Stock/order URLs are the exact
// pages recorded in the restock-watch state file (PickMyVPS backup stock
// pages for GreenCloud, official store/cart pages for the rest).
// SoftShellWeb Los Angeles LXC Two is a to-verify candidate that must NOT
// be auto-added; Dedirock/CloudCone are excluded providers.
export const DEFAULT_RESTOCK_PLANS = [
  // GreenCloud unified fallback (2027-01-01): all three plans share
  // the same four rings — PickMyVPS stock page -> official order page
  // -> official category page -> aggregator (VPSCost, JSON-LD
  // availability, freshness-gated). Root cause of SJC showing
  // 无法识别 while LA/AZ read fine: GreenCloud delisted
  // BudgetKVMSJC-2 from the category page (only the 8G San Jose plan
  // remained listed; LA/AZ 4G plans stayed), so the category ring
  // had no marker for SJC, and stock+order were both 403-walled.
  // The aggregator ring now decides that case, same as TNAHosting.
  { id: "seed-gc-la", name: "绿云 BudgetKVMLA-2", note: "洛杉矶 · 2核4G · 35G SSD · 4TB/月", price: 25,
    stock_url: "https://stock.pickmyvps.com/store/greencloud/budgetkvmla-2-dyt43ywoot",
    order_url: "https://greencloudvps.com/billing/cart.php?a=add&pid=1587",
    fallback_url: "https://greencloudvps.com/billing/store/budget-kvm-sale",
    alt_url: "https://vpscost.com/en/plan/greencloudvps-budgetkvmla-2" },
  { id: "seed-gc-sjc", name: "绿云 BudgetKVMSJC-2", note: "圣何塞 · 2核4G · 35G SSD · 4TB/月", price: 25,
    stock_url: "https://stock.pickmyvps.com/store/greencloud/budgetkvmsjc-2-p24b8l6n4u",
    order_url: "https://greencloudvps.com/billing/cart.php?a=add&pid=837",
    fallback_url: "https://greencloudvps.com/billing/store/budget-kvm-sale",
    alt_url: "https://vpscost.com/en/plan/greencloudvps-budgetkvmsjc-2" },
  { id: "seed-gc-az", name: "绿云 BudgetKVMAZ-2", note: "凤凰城 · 2核4G · 35G SSD · 4TB/月", price: 25,
    stock_url: "https://stock.pickmyvps.com/store/greencloud/budgetkvmaz-2-wo17t2h5c7",
    order_url: "https://greencloudvps.com/billing/store/budget-kvm-sale",
    fallback_url: "https://greencloudvps.com/billing/store/budget-kvm-sale",
    alt_url: "https://vpscost.com/en/plan/greencloudvps-budgetkvmaz-2" },
  { id: "seed-ssw-west", name: "SoftShellWeb USA-West-S2", note: "圣何塞 · 2核2G · 40G SSD · 3TB/月", price: 21.95,
    stock_url: "https://softshellweb.com/client/store/summer-mega-sale-2025",
    order_url: "https://softshellweb.com/client/store/summer-mega-sale-2025" },
  { id: "seed-ssw-china", name: "SoftShellWeb USA-China-S2", note: "圣何塞中国优化 · 2核2G · 40G SSD · 2TB/月", price: 23.95,
    stock_url: "https://softshellweb.com/client/store/summer-mega-sale-2025",
    order_url: "https://softshellweb.com/client/store/summer-mega-sale-2025" },
  { id: "seed-rn-bf", name: "RackNerd 黑五 1GB", note: "多机房 · 1核1G · 20G SSD · 3TB/月", price: 15.98,
    stock_url: "https://my.racknerd.com/cart.php?a=add&pid=968",
    order_url: "https://my.racknerd.com/cart.php?a=add&pid=968",
    // Same unified aggregator ring: RackNerd cart walls Worker
    // egress with 403 too (2027-01-01); VPSCost tracks this exact
    // $15.98 Black Friday 1GB plan with JSON-LD availability.
    alt_url: "https://vpscost.com/en/plan/racknerd-1-gb-kvm-vps-black-friday-2026" },
  { id: "seed-tna", name: "TNAHosting SSD KVM 1GB", note: "芝加哥 · 2核1G · 30G SSD · 15TB/月", price: 16,
    stock_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
    order_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd/ssd-kvm-1gb",
    fallback_url: "https://tnahosting.net/billing/index.php/store/kvm-ssd",
    // Fourth ring: aggregator page (JSON-LD availability). TNAHosting's
    // own pages wall both Worker and probe egress (403, 2026-12-30);
    // CrowsNest re-checks daily, verdict is freshness-gated below and
    // labelled with its data date so stale data never silently counts.
    alt_url: "https://crowsnest.network/plan/tnahosting/ssd-kvm-1gb/" },
];

// Known aggregator rings for user-added plans whose merchant pages
// wall BOTH Worker and probe egress (Dedirock promo LA, 2027-01-01:
// billing.dedirock.com answers 403 to Worker and to every datacenter
// probe, so the probe chain can never return a verdict and 修复
// appeared to do nothing). KiX VPS rechecks DediRock stock every
// 30 minutes and lists this exact plan; alt_name is the name as
// printed there (the plan's Chinese name never appears on that page,
// so window matching needs the aggregator's own wording).
const KNOWN_ALT_PLANS = [
  { match: (name, url) =>
      (/dedirock\.com/i.test(url) && /promo/i.test(url) &&
        /(los-angeles|\bla\b)/i.test(url)) ||
      (/(促销|promo)/i.test(name) && /2\s*gb/i.test(name) &&
        /(洛杉矶|los angeles)/i.test(name)),
    alt_url: "https://cloud.kixtools.com/en/provider/dedirock",
    alt_name: "Promo 2 GB KVM VPS LA" },
];
export function knownAltPlan(name, stockUrl) {
  return KNOWN_ALT_PLANS.find((k) => k.match(String(name || ""), String(stockUrl || ""))) || null;
}

function cleanText(v, max) { return String(v ?? "").trim().slice(0, max); }
function cleanPrice(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n <= 100000 ? Math.round(n * 100) / 100 : null;
}

export function normalizeRestockPlan(p) {
  if (!p || typeof p !== "object") return null;
  const id = cleanText(p.id, 64);
  const name = cleanText(p.name, 120);
  const stockUrl = cleanText(p.stock_url, 600);
  if (!id || !name || !stockUrl) return null;
  return {
    id, name,
    note: cleanText(p.note, 200),
    price: cleanPrice(p.price),
    stock_url: stockUrl,
    order_url: cleanText(p.order_url, 600),
    // fallback_url: third verdict source (e.g. the store category list
    // page) tried when stock+order pages are both walled. Seed plans
    // stored before this field existed get it backfilled by id.
    fallback_url: cleanText(p.fallback_url, 600) ||
      (DEFAULT_RESTOCK_PLANS.find((d) => d.id === id)?.fallback_url || ""),
    // alt_url: fourth verdict source (aggregator), tried only after
    // stock/order/fallback all fail; seed plans backfilled by id.
    alt_url: cleanText(p.alt_url, 600) ||
      (DEFAULT_RESTOCK_PLANS.find((d) => d.id === id)?.alt_url || "") ||
      (knownAltPlan(name, stockUrl)?.alt_url || ""),
    // alt_name: plan name as printed on the aggregator page, used for
    // window matching there when it differs from the panel name.
    alt_name: cleanText(p.alt_name, 120) ||
      (knownAltPlan(name, stockUrl)?.alt_name || ""),
    enabled: p.enabled !== false,
    status: ["in", "out", "unknown"].includes(p.status) ? p.status : "unknown",
    last_result: ["in", "out", "unknown", ""].includes(p.last_result) ? p.last_result : "",
    last_checked_at: Math.max(0, Math.trunc(Number(p.last_checked_at) || 0)),
    // last_fix_at: last 修复-button click, diagnostic only. There
    // is NO fix rate limit (removed 2027-01-01 after Alex was told
    // "7 秒后再点修复" retrying a still-unknown plan).
    last_fix_at: Math.max(0, Math.trunc(Number(p.last_fix_at) || 0)),
    coupon: cleanText(p.coupon, 64),
    coupon_note: cleanText(p.coupon_note, 200),
    coupon_at: Math.max(0, Math.trunc(Number(p.coupon_at) || 0)),
    // unseen: restocked and not yet acknowledged by tapping the plan's
    // 新货上架 marker. Stored server-side so the green home button and
    // the marker survive refresh and match across phone/desktop.
    // acked: Alex tapped this plan's 新货上架 marker for the current
    // in-stock spell. Legacy migration: a plan already in stock with
    // no unseen and never acked (restocked before unseen existed,
    // e.g. under v20261230.2) gets unseen backfilled once so the home
    // button turns green; ack records acked so it never revives.
    acked: p.acked === true,
    unseen: p.unseen === true ||
      (["in"].includes(p.status) && p.acked !== true),
    // last_error: short human reason shown beside 无法识别 (blocked /
    // no stock marker / fetch failure), cleared on a clean verdict.
    last_error: cleanText(p.last_error, 300),
    // last_diag: per-address evidence of the latest round (status
    // codes + snippet hit), shown under the status so one screenshot
    // locates the stuck stage without server access.
    last_diag: cleanText(p.last_diag, 300),
  };
}

export function normalizeRestock(raw) {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v || "{}"); } catch { v = {}; } }
  if (!v || typeof v !== "object" || Array.isArray(v)) v = {};
  const seen = new Set();
  let plans = (Array.isArray(v.plans) ? v.plans : [])
    .map(normalizeRestockPlan)
    .filter((p) => p && !seen.has(p.id) && seen.add(p.id))
    .slice(0, RESTOCK_MAX_PLANS);
  const seeded = v.seeded === true || plans.length > 0;
  if (!seeded && plans.length === 0) {
    // First use: the seven watched plans arrive prefilled, switches on,
    // last confirmed state sold out, so the first in-stock sighting is a
    // restock transition and notifies.
    plans = DEFAULT_RESTOCK_PLANS.map((p) => normalizeRestockPlan({
      ...p, enabled: true, status: "out", last_result: "", last_checked_at: 0,
      coupon: "", coupon_note: "", coupon_at: 0,
    }));
  }
  const interval = Math.trunc(Number(v.interval_min));
  const probeTasks = (Array.isArray(v.probe_tasks) ? v.probe_tasks : [])
    .map((t) => {
      if (!t || typeof t !== "object") return null;
      const planId = cleanText(t.plan_id, 64);
      const urls = (Array.isArray(t.urls) ? t.urls : [])
        .map((u) => cleanText(u, 600)).filter((u) => validatePublicUrl(u).ok).slice(0, 4);
      const nonce = cleanText(t.nonce, 64);
      if (!planId || !urls.length || !nonce) return null;
      return { plan_id: planId, name: cleanText(t.name, 120), urls, nonce,
        queued_at: Math.max(0, Math.trunc(Number(t.queued_at) || 0)),
        assigned_to: cleanText(t.assigned_to, 64),
        assigned_at: Math.max(0, Math.trunc(Number(t.assigned_at) || 0)),
        tried: (Array.isArray(t.tried) ? t.tried : [])
          .map((x) => cleanText(x, 64)).filter(Boolean).slice(0, 8) };
    }).filter(Boolean).slice(0, RESTOCK_MAX_PLANS);
  return {
    enabled: v.enabled !== false,
    interval_min: Number.isFinite(interval)
      ? Math.min(RESTOCK_MAX_INTERVAL, Math.max(RESTOCK_MIN_INTERVAL, interval))
      : RESTOCK_DEFAULT_INTERVAL,
    seeded: true,
    last_check_at: Math.max(0, Math.trunc(Number(v.last_check_at) || 0)),
    last_manual_check_at: Math.max(0, Math.trunc(Number(v.last_manual_check_at) || 0)),
    probe_tasks: probeTasks,
    // fetch_tasks: add-time auto-fetch double fallback. When the
    // Worker itself is walled from a pasted address, a probe agent
    // fetches that exact page and returns it for parsePlanInfo; the
    // form polls by nonce. Short-lived, capped, result kept only
    // until the form reads it / it expires.
    fetch_tasks: (Array.isArray(v.fetch_tasks) ? v.fetch_tasks : [])
      .map((t) => {
        if (!t || typeof t !== "object") return null;
        const url = cleanText(t.url, 600), nonce = cleanText(t.nonce, 64);
        if (!nonce || !validatePublicUrl(url).ok) return null;
        return { url, nonce,
          queued_at: Math.max(0, Math.trunc(Number(t.queued_at) || 0)),
          assigned_to: cleanText(t.assigned_to, 64),
          assigned_at: Math.max(0, Math.trunc(Number(t.assigned_at) || 0)),
          tried: (Array.isArray(t.tried) ? t.tried : [])
            .map((x) => cleanText(x, 64)).filter(Boolean).slice(0, 8),
          rotations: Math.max(0, Math.trunc(Number(t.rotations) || 0)),
          result: t.result && typeof t.result === "object" ? t.result : null };
      }).filter(Boolean).slice(0, 4),
    plans,
  };
}

export function restockView(cfg, nowSec) {
  const next = cfg.enabled && cfg.last_check_at
    ? cfg.last_check_at + cfg.interval_min * 60
    : (cfg.enabled ? nowSec : 0);
  return { ...cfg, next_check_at: next, max_plans: RESTOCK_MAX_PLANS,
    unseen_count: cfg.plans.filter((p) => p.unseen).length };
}

export function beijingStamp(nowSec) {
  const d = new Date((nowSec + 8 * 3600) * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

// ---------- SSRF guard ----------
// Only public http/https URLs. IP literals in private/reserved ranges,
// localhost and *.local are rejected; every redirect hop is re-validated.
// (DNS rebinding to a private address cannot be fully prevented from a
// Worker fetch; the literal/hostname checks plus redirect checks are the
// enforceable layer, and responses are size/time capped.)
export function validatePublicUrl(raw) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { return { ok: false, error: "地址格式不对" }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { ok: false, error: "只支持 http/https 地址" };
  if (u.username || u.password) return { ok: false, error: "地址里不能带账号密码" };
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") && !host.includes(":"))
    return { ok: false, error: "这个地址不像是公网地址" };
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    const priv = a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19)) || (a === 192 && b === 0);
    if (priv) return { ok: false, error: "内网地址不能抓" };
  }
  if (host.includes(":")) {
    const h = host;
    if (h === "::1" || h === "::" || h.startsWith("fe8") || h.startsWith("fe9") ||
        h.startsWith("fea") || h.startsWith("feb") || h.startsWith("fc") || h.startsWith("fd") ||
        h.startsWith("::ffff:127.") || h.startsWith("::ffff:10.") || h.startsWith("::ffff:192.168."))
      return { ok: false, error: "内网地址不能抓" };
  }
  return { ok: true, url: u.toString() };
}

// Cloudflare-style bot walls answer either 403 or a 200 challenge page
// ("Just a moment..." / 请稍候… / cf-challenge). The 200 variant used to
// fall through to 页面无库存标记， hiding the real reason. Detect it so
// the UI can say 页面被拦截（人机验证） and the fetch can retry.
export function isChallengePage(text) {
  const t = String(text || "").slice(0, 20000).toLowerCase();
  return t.includes("just a moment") || t.includes("one moment, please") ||
    t.includes("one moment please") || t.includes("请稍候") ||
    t.includes("attention required") || t.includes("cf-challenge") ||
    t.includes("challenge-platform") || t.includes("verify you are human") ||
    t.includes("checking your browser") || t.includes("enable javascript and cookies");
}

const UA_MOBILE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Fetch one page with manual redirect validation, timeout and size cap.
// On a bot-wall answer (401/403/429/503 or a 200 challenge page) retry
// once with a desktop fingerprint: some stores wall the mobile UA /
// Worker egress on first sight and let the second shape through. The
// retry is failure-only, so quota cost is bounded by blocked plans.
export async function fetchStockPage(fetchFn, rawUrl) {
  const first = await fetchStockPageOnce(fetchFn, rawUrl, UA_MOBILE, "zh-CN,zh;q=0.9,en;q=0.8");
  if (first.ok || !first.blocked) return first;
  const second = await fetchStockPageOnce(fetchFn, rawUrl, UA_DESKTOP, "en-US,en;q=0.9");
  return second.ok ? second : first;
}

async function fetchStockPageOnce(fetchFn, rawUrl, ua, acceptLang) {
  let cur = validatePublicUrl(rawUrl);
  if (!cur.ok) return { ok: false, error: cur.error, text: "", final_url: "" };
  let url = cur.url;
  for (let hop = 0; hop <= RESTOCK_MAX_REDIRECTS; hop++) {
    let r;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), RESTOCK_FETCH_TIMEOUT_MS) : null;
      try {
        r = await fetchFn(url, {
          method: "GET", redirect: "manual",
          headers: {
            "User-Agent": ua,
            Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
            "Accept-Language": acceptLang,
          },
          ...(ctrl ? { signal: ctrl.signal } : {}),
        });
      } finally { if (timer) clearTimeout(timer); }
    } catch (e) {
      return { ok: false, error: "抓取失败：" + String(e?.message || e).slice(0, 80), text: "", final_url: url };
    }
    const status = Number(r?.status) || 0;
    if (status >= 300 && status < 400) {
      const loc = r.headers?.get ? r.headers.get("location") : "";
      if (!loc || hop === RESTOCK_MAX_REDIRECTS)
        return { ok: false, error: "跳转太多或没有跳转地址", text: "", final_url: url };
      let next;
      try { next = new URL(loc, url).toString(); } catch { return { ok: false, error: "跳转地址不对", text: "", final_url: url }; }
      const v = validatePublicUrl(next);
      if (!v.ok) return { ok: false, error: "跳转到了内网地址，已拒绝", text: "", final_url: url };
      url = v.url;
      continue;
    }
    if (status < 200 || status >= 300) {
      const blocked = [401, 403, 429, 503].includes(status);
      return { ok: false, status, blocked,
        error: blocked ? `页面被拦截（${status}）` : `页面返回 ${status || "未知状态"}`,
        text: "", final_url: url };
    }
    let text = "";
    try {
      if (r.body && typeof r.body.getReader === "function") {
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let total = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > RESTOCK_MAX_BYTES) { try { await reader.cancel(); } catch { } break; }
          text += dec.decode(value, { stream: true });
        }
        text += dec.decode();
      } else {
        text = String(await r.text()).slice(0, RESTOCK_MAX_BYTES);
      }
    } catch (e) {
      return { ok: false, error: "读取页面失败：" + String(e?.message || e).slice(0, 80), text: "", final_url: url };
    }
    if (isChallengePage(text)) {
      return { ok: false, status, blocked: true,
        error: "页面被拦截（人机验证）", text: "", final_url: url };
    }
    return { ok: true, status, text, final_url: url };
  }
  return { ok: false, error: "跳转太多", text: "", final_url: url };
}

const HTML_ENTITIES = {
  nbsp: " ", mdash: "—", ndash: "–", hellip: "…", middot: "·",
  bull: "•", laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’",
  ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™",
  deg: "°", lt: "<", gt: ">", quot: '"', apos: "'",
};
// Decode entities so titles like "Create VPS &mdash; CLOUDCONE" read
// as written (Alex 2026-12-30: raw &mdash; filled as the plan name
// and also broke the generic-title split). &amp; decodes last so
// "&amp;mdash;" stays literal text, never double-decodes.
export function decodeHtmlEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const n = parseInt(h, 16);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    })
    .replace(/&#(\d+);/g, (_, d) => {
      const n = parseInt(d, 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    })
    .replace(/&([a-z]+);/gi, (m, name) =>
      HTML_ENTITIES[name.toLowerCase()] ?? m)
    .replace(/&amp;/gi, "&");
}

export function htmlToText(html) {
  return decodeHtmlEntities(String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}

// Generic create/deploy/order page titles are page furniture, never a
// plan name — with or without a merchant suffix ("Create VPS —
// CLOUDCONE", "创建 VPS — CLOUDCONE"). Such pages fall through to the
// assembled merchant+location/config name.
export function isGenericTitle(cand) {
  const s = decodeHtmlEntities(String(cand || "")).trim();
  return /^(?:create|deploy|order|configure|checkout|buy|创建|新建|部署|订购|购买|配置|开通)\s*(?:a\s+|the\s+|your\s+|new\s+)?(?:vps|server|instance|cloud\s*server|服务器|实例|主机|云服务器)\b/i.test(s)
    || /^(?:创建|新建)?\s*(?:VPS|服务器|实例|云服务器)$/i.test(s)
    || /^create\s+(?:a\s+)?(?:vps|server|instance)$/i.test(s);
}

// Complete page scan (Alex 2026-12-30): root cause of missed fields
// was twofold — patterns only knew specific wordings (Gbps but not
// Gb/s, adjacent label+value but not split lines), and htmlToText
// drops everything that is not visible text. Create pages keep the
// real config in slider input values, data-* attributes and page
// JS/JSON. Scan ALL of it: visible text first (wins on conflict),
// then attribute values (name/id paired with value, data-*, title,
// alt, aria-label) and script contents.
export function pageScanText(raw) {
  const src = String(raw || "");
  const parts = [htmlToText(src)];
  // Slider/input config paired with its NEARBY LABEL (real CloudCone
  // create page, fetched 2026-12-30): the IPv4 card is
  //   <h6 class="category">IPv4 Address</h6>
  //   <input id="ip" type="number" value="1"> <span>IPs</span>
  // Visible text keeps "IPv4 Address IPs" (value dropped), and the
  // id is just "ip", so name/id+value pairing yields "ip 1" — no
  // IPv4 anywhere near the count, and .33 still missed it on
  // device. Pair every valued input with the nearest preceding
  // heading/label text (and the unit right after it), generically:
  // "IPv4 Address 1 IPs", "CPU 1 CORES", "DISK 25 GBs".
  const labels = [...src.matchAll(/<(?:h[1-6]|label|legend|th|dt)[^>]*>([\s\S]*?)<\/(?:h[1-6]|label|legend|th|dt)>/gi)]
    // Wrapper headings contain the input itself (CloudCone h1.title
    // wraps slider + unit; its text is just "IPs"/"GBs") — they are
    // not labels and would shadow the real h6 label before them.
    .filter((m) => !/<(?:input|div|select|textarea)\b/i.test(m[1]))
    .map((m) => ({ at: m.index, text: htmlToText(m[1]) }))
    .filter((l) => l.text && l.text.length <= 40);
  for (const m of src.matchAll(/<input\b[^>]*>/gi)) {
    const valM = m[0].match(/\bvalue\s*=\s*["']([^"']+)["']/i);
    if (!valM || !valM[1].trim()) continue;
    let label = "";
    for (const l of labels) {
      if (l.at < m.index && m.index - l.at <= 1200) label = l.text;
      else if (l.at >= m.index) break;
    }
    if (!label) continue;
    const unit = htmlToText(src.slice(m.index + m[0].length, m.index + m[0].length + 200))
      .split(" ")[0] || "";
    parts.push(`${label} ${valM[1].trim()} ${/^[A-Za-z]{1,8}$/.test(unit) ? unit : ""}`.trim());
  }
  for (const tag of src.match(/<[^>]+>/g) || []) {
    const nameM = tag.match(/(?:name|id)\s*=\s*["']([^"']+)["']/i);
    const valM = tag.match(/\bvalue\s*=\s*["']([^"']*)["']/i);
    if (nameM && valM) parts.push(nameM[1] + " " + valM[1]);
    for (const a of tag.matchAll(/(data-[\w-]+|title|alt|aria-label|placeholder)\s*=\s*["']([^"']*)["']/gi))
      parts.push(a[1] + " " + a[2]);
  }
  for (const sc of src.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))
    parts.push(decodeHtmlEntities(sc[1]).replace(/[<>{}"]/g, " "));
  return parts.join(" \n ").replace(/\s+/g, " ").trim();
}

const OUT_MARKERS = ["out of stock", "sold out", "0 available", "0 个可用", "0个可用", "售罄", "缺货", "已售完", "无货", "暂时无货"];
// WHMCS cart-add pages (RackNerd/GreenCloud order links) show no
// "Order Now" when in stock: they show the configure form instead
// (billing cycle / hostname / root password), while sold out shows
// "Out of Stock ... not available for ordering". The configure-form
// phrases are the in-stock markers for those pages.
const IN_MARKERS = ["add to cart", "order now", "in stock", "有货", "立即购买", "立即订购", "现在购买",
  "configure your server", "choose billing cycle", "root password",
  "登录部署", "立即部署", "deploy now", "create vps", "创建 vps"];

// Create/deploy pages (CloudCone, Alex 2026-12-30): no stock wording,
// but the page lets you pick config, shows a total price and a
// deploy/order button — that is in stock. A sold-out marker anywhere
// on the page wins over the deploy button.
const DEPLOY_BTN_RE = /登录部署|立即部署|部署服务器|deploy\s*now|create\s+(?:vps|server|instance)|创建\s*(?:vps|服务器|实例)/i;
const TOTAL_PRICE_RE = /(?:总计|总价|合计|total)[^0-9$]{0,20}(?:\$\s*)?\d|\d+(?:\.\d+)?\s*(?:美元|usd)\s*(?:\/|每)?\s*年/i;
function deployPageVerdict(t) {
  if (!DEPLOY_BTN_RE.test(t) || !TOTAL_PRICE_RE.test(t)) return "";
  return OUT_MARKERS.some((m) => t.includes(m)) ? "out" : "in";
}

function markerVerdict(text) {
  const t = text.toLowerCase();
  const deploy = deployPageVerdict(t);
  if (deploy) return deploy;
  const avail = t.match(/\b([1-9]\d*)\s*available\b/) || t.match(/([1-9]\d*)\s*个可用/);
  const hasOut = OUT_MARKERS.some((m) => t.includes(m));
  const hasIn = !!avail || IN_MARKERS.some((m) => t.includes(m));
  if (hasOut && !hasIn) return "out";
  if (hasIn && !hasOut) return "in";
  if (hasOut && hasIn) {
    // Both on one page (plan lists): the marker nearest the plan name
    // wins in parseStock's window; whole-page fallback stays unknown
    // rather than guessing.
    return "unknown";
  }
  return "unknown";
}

// Stock verdict for one plan. When the plan's distinctive token appears
// on the page (store list pages carry many plans), judge by the text
// window around it; otherwise judge the whole page.
export function parseStock(html, planName = "", altName = "") {
  const raw = String(html || "");
  // Structured data first: PickMyVPS (and WHMCS-style stores) embed
  // JSON-LD Product.offers.availability; it is unambiguous where the
  // visible text also carries stats like 近90天有货比例 / 上次补货，
  // whose bare 有货 used to poison the marker scan into 无法识别.
  const availM = raw.match(/"availability"\s*:\s*"[^"]*?(OutOfStock|SoldOut|InStock|PreOrder)"/i)
    || raw.match(/availability[^<]{0,40}?(OutOfStock|SoldOut|InStock)/i);
  if (availM) return /instock|preorder/i.test(availM[1]) ? "in" : "out";
  const text = htmlToText(raw)
    .replace(/有货\s*(比例|时段|率)/g, " ")
    .replace(/有货\s*\d+(\.\d+)?\s*%/g, " ")
    .replace(/(上次|最近|补货)(补货|历史|记录|时段)/g, " ");
  if (!text) return "unknown";
  // Deploy/create page (button + total): sold-out marker wins.
  const deploy = deployPageVerdict(text.toLowerCase());
  if (deploy) return deploy;
  // Name candidates, longest first: full name, name without the
  // provider word (store list pages print "SSD KVM 1GB", not
  // "TNAHosting SSD KVM 1GB"), trailing phrases, then distinctive
  // alphanumeric tokens (incl. short ones like 1GB).
  const candSet = new Set();
  for (const nm of [planName, altName]) {
    const words = String(nm || "").split(/[\s·]+/).filter(Boolean);
    for (let n = words.length; n >= 2; n--)
      candSet.add(words.slice(words.length - n).join(" "));
    if (words.length > 2) candSet.add(words.slice(1).join(" "));
    for (const w of words)
      if (/[A-Za-z]/.test(w) && /\d/.test(w) && w.length >= 3) candSet.add(w);
  }
  const tokens = [...candSet].filter((w) => w.length >= 3)
    .sort((a, b) => b.length - a.length);
  const lower = text.toLowerCase();
  for (const tok of tokens) {
    const i = lower.indexOf(tok.toLowerCase());
    if (i < 0) continue;
    const winStart = Math.max(0, i - 120);
    const win = text.slice(winStart, i + 700);
    // List pages carry both markers; the one nearest the plan name is
    // this plan's verdict (e.g. "USA-West-S2 0 Available" followed by
    // the next plan's "Order Now").
    const wl = win.toLowerCase(), at = i - winStart;
    // Markers after the plan name describe this plan; the previous
    // plan's "Order Now" sitting just before the name must not leak in.
    // Only when nothing follows do we look backwards.
    const dists = (markers) => {
      const after = [], before = [];
      for (const m of markers) {
        let j = wl.indexOf(m);
        while (j >= 0) { (j >= at ? after : before).push(Math.abs(j - at)); j = wl.indexOf(m, j + 1); }
      }
      return { after, before };
    };
    const inD = dists(IN_MARKERS), outD = dists(OUT_MARKERS);
    for (const m of wl.matchAll(/\b[1-9]\d*\s*available\b|[1-9]\d*\s*个可用/g))
      (m.index >= at ? inD.after : inD.before).push(Math.abs(m.index - at));
    // Card-header badge (KiX aggregator, 2027-01-01): status printed
    // BEFORE the plan name ("DediRock Out of stock Promo 2 GB KVM VPS
    // LA … DediRock In stock Promo 2 GB KVM VPS NY"). Only an exact
    // in/out-of-stock badge ending within a brand word of the name
    // counts from before; a previous plan's "Order Now"/"N Available"
    // before the name still must not leak in.
    const badgeDist = (markers) => {
      let best = Infinity;
      for (const m of markers) {
        let j = wl.indexOf(m);
        while (j >= 0) {
          const gap = at - (j + m.length);
          if (gap >= 0 && gap <= 24) best = Math.min(best, at - j);
          j = wl.indexOf(m, j + 1);
        }
      }
      return best;
    };
    const pick = (d, useAfter) => {
      const arr = useAfter ? d.after : d.before;
      return arr.length ? Math.min(...arr) : Infinity;
    };
    const useAfter = inD.after.length > 0 || outD.after.length > 0;
    const inDist = Math.min(pick(inD, useAfter),
      badgeDist(["in stock", "有货"]));
    const outDist = Math.min(pick(outD, useAfter),
      badgeDist(["out of stock", "sold out", "售罄"]));
    const v = inDist === Infinity && outDist === Infinity ? "unknown"
      : inDist < outDist ? "in" : "out";
    if (v !== "unknown") return v;
    // Window ambiguous: fall through to whole-page only if the page is
    // about this single plan (token appears once and page is short-ish).
    if (lower.indexOf(tok.toLowerCase(), i + 1) < 0 && text.length < 6000) break;
    return "unknown";
  }
  // Plan name absent but sibling models present (GreenCloud category
  // page 2027-01-01: BudgetKVMSJC-2 delisted, LA/AZ still listed):
  // this is a list page without this plan, so other plans' markers
  // must not decide it — no marker, next ring decides.
  const modelTok = tokens.map((t) => t.match(/[A-Za-z]{4,}[A-Za-z0-9]*-\d+/)?.[0])
    .find(Boolean);
  if (modelTok) {
    const prefix = modelTok.slice(0, 6).toLowerCase();
    const siblings = text.match(/[A-Za-z]{4,}[A-Za-z0-9]*-\d+/g) || [];
    if (siblings.some((t) => t.toLowerCase().startsWith(prefix)
        && t.toLowerCase() !== modelTok.toLowerCase()))
      return "unknown";
  }
  return markerVerdict(text);
}

// Evidence for one fetched page: what the verdict rested on, in a few
// characters for the diagnostic line （命中InStock / 标记out of stock /
// 名称未出现 / 无标记）.
export function stockHit(html, planName = "") {
  const raw = String(html || "");
  const availM = raw.match(/"availability"\s*:\s*"[^"]*?(OutOfStock|SoldOut|InStock|PreOrder)"/i);
  if (availM) return "命中" + availM[1];
  const text = htmlToText(raw).toLowerCase();
  const words = String(planName || "").split(/[\s·]+/).filter(Boolean);
  const cand = words.length > 1 ? words.slice(1).join(" ").toLowerCase() : "";
  const nameSeen = cand && text.includes(cand);
  for (const m of [...OUT_MARKERS, ...IN_MARKERS])
    if (text.includes(m)) return (nameSeen ? "名称+标记" : "标记") + m;
  return nameSeen ? "名称在·无标记" : "名称未出现·无标记";
}

// Aggregator freshness: "last checked Dec 29, 2026" (CrowsNest) or
// "Last checked 29 Dec, 19:31 UTC" (ServerChaser). Returns
// {ageDays, label} or null when no date is printed. Aggregator data
// older than 3 days must not decide stock (stale InStock would
// false-alert; stale OutOfStock would hide a restock).
const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
export function altFreshness(html, nowSec) {
  const text = htmlToText(html);
  // VPSCost prints "Stock confirmed: 2027-01-01 03:58 (UTC)" (or
  // "Last check attempt: ..."); without this the freshness gate was
  // silently skipped for that aggregator.
  const iso = text.match(/(?:stock confirmed|last check(?:ed| attempt)?)\s*:?\s*(\d{4})-(\d{1,2})-(\d{1,2})/i);
  if (iso) {
    const t = Date.UTC(+iso[1], +iso[2] - 1, +iso[3]) / 1000;
    return { ageDays: Math.max(0, Math.floor((nowSec - t) / 86400)),
      label: `${+iso[2]}-${+iso[3]}` };
  }
  let m = text.match(/last checked\s+([A-Za-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i);
  let y, mo, d;
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) { mo = MONTHS[m[1].toLowerCase()]; d = +m[2]; y = +m[3]; }
  else {
    m = text.match(/last checked\s+(\d{1,2})\s+([A-Za-z]{3})[a-z]*(?:,?\s+(\d{4}))?/i);
    if (!m || MONTHS[m[2].toLowerCase()] === undefined) return null;
    d = +m[1]; mo = MONTHS[m[2].toLowerCase()];
    y = m[3] ? +m[3] : new Date(nowSec * 1000).getUTCFullYear();
  }
  const t = Date.UTC(y, mo, d) / 1000;
  const ageDays = Math.max(0, Math.floor((nowSec - t) / 86400));
  return { ageDays, label: `${mo + 1}-${d}` };
}
export const ALT_MAX_AGE_DAYS = 3;

const COUPON_STOP = new Set(["CODE", "COUPON", "PROMO", "DISCOUNT", "CHECKOUT", "APPLY", "ENTER", "USING", "WITH", "YOUR", "THIS", "THAT", "FROM", "PAGE", "HTML", "HTTP", "HTTPS", "TRUE", "FALSE", "NULL", "NONE", "USD", "YEAR", "ANNUAL"]);
export function parseCoupon(html) {
  const text = htmlToText(html);
  if (!text) return { code: "", note: "" };
  const patterns = [
    /(?:coupon|promo(?:tion)?\s*code|discount\s*code|优惠码|折扣码|优惠代码)\s*(?:code)?\s*[:：]?\s*["'「]?\s*([A-Za-z0-9][A-Za-z0-9_-]{3,31})/i,
    /(?:use|using|enter|apply)\s+(?:the\s+)?code\s+["'「]?\s*([A-Za-z0-9][A-Za-z0-9_-]{3,31})/i,
    /code\s*[:：]\s*["'「]?\s*([A-Z0-9][A-Z0-9_-]{3,31})/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const code = m[1].replace(/[-_]+$/, "");
    if (COUPON_STOP.has(code.toUpperCase()) || !/[A-Za-z]/.test(code)) continue;
    const at = text.indexOf(m[0]);
    const note = text.slice(Math.max(0, at - 40), at + m[0].length + 60).trim().slice(0, 160);
    return { code, note };
  }
  return { code: "", note: "" };
}

const LOCATIONS = [
  ["洛杉矶", /los angeles|洛杉矶/i], ["圣何塞", /san jose|圣何塞/i],
  ["凤凰城", /phoenix|凤凰城/i], ["芝加哥", /chicago|芝加哥/i],
  ["西雅图", /seattle|西雅图/i], ["达拉斯", /dallas|达拉斯/i],
  ["纽约", /new york|纽约/i], ["新加坡", /singapore|新加坡/i],
  ["东京", /tokyo|东京/i], ["香港", /hong kong|香港/i],
];

// IP info for the config string: IPv4 count + IPv6 presence, only
// when the page states it (Alex 2026-12-30). Real wordings:
// "1 IPv4", "2x IPv4", "1 个 IPv4 地址", "1 Dedicated IPv4",
// "IPv4: 1", "NAT IPv4", "No IPv4 / IPv6 only / 纯IPv6";
// "IPv6 supported/included", "支持 IPv6", "有 IPv6", "IPv6 /64
// subnet", "/64 子网", "16 IPv6 addresses", "No IPv6 / 不支持
// IPv6". Bare nav/footer mentions ("IPv6" alone) do not count.
const IP_WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5 };
export function parseIpInfo(text) {
  const t = String(text || "");
  const bits = [];
  const v6Only = /ipv6[\s-]*only|纯\s*ipv6|仅\s*ipv6/i.test(t);
  const noV4 = v6Only || /(?:no|without|not\s+include[ds]?)\s+(?:dedicated\s+)?ipv4|ipv4\s*(?:not\s+(?:available|included|supported)|unavailable)|(?:无|没有|不支持|不含)\s*ipv4/i.test(t);
  const noV6 = /(?:no|without|not\s+include[ds]?)\s+ipv6|ipv6\s*(?:not\s+(?:available|included|supported)|unavailable)|(?:无|没有|不支持|不含)\s*ipv6/i.test(t);
  // IPv4 count: explicit number next to IPv4, either side.
  let v4 = null;
  const v4m = t.match(/(?<![A-Za-z0-9\/])(\d+)\s*(?:x|×)?\s*(?:个)?\s*(?:dedicated\s+)?ipv4\b/i)
    || t.match(/\b(one|two|three|four|five)\s+(?:dedicated\s+)?ipv4\b/i)
    // CloudCone create page (Alex screenshot 2026-12-30): label,
    // value and unit split across lines — "IPV4 ADDRESS / 1 / IPs".
    || t.match(/ipv4\s*(?:address|addresses|地址)\s*[:：]?\s*(\d+)\s*(?:ips?|个)?\b/i)
    || t.match(/ipv4\s*(?:地址|addresses?|ips?)?\s*[:：x×]\s*(\d+)\s*(?:个)?/i)
    || t.match(/ipv4\s*(?:地址)?\s*(\d+)\s*个/i)
    || t.match(/ipv4\s*[:= ]\s*(\d+)\b(?!\s*(?:gb|mb|tb))/i);
  if (v4m) v4 = IP_WORD_NUM[String(v4m[1]).toLowerCase()] ?? parseInt(v4m[1], 10);
  if (noV4) bits.push("无IPv4");
  else if (v4) bits.push(`${v4}个IPv4`);
  else if (/\bnat\s*(?:ipv4|ip)\b|ipv4\s*nat|共享\s*ipv4/i.test(t)) bits.push("NAT IPv4");
  else if (/(?:dedicated|static|public)\s+ipv4|ipv4\s*(?:address\s+)?(?:included|available)|ipv4\s*[:：]\s*(?:yes|有|支持)|(?:含|包含|提供|有)\s*(?:\d+\s*个\s*)?ipv4|ipv4\s*地址|ipv4\s*(?:\+|&|\/)\s*ipv6/i.test(t))
    bits.push("含IPv4");
  // IPv6: subnet size wins ("IPv6 /64"), then address count, then
  // explicit support wording. "/64" is a subnet, never 64 addresses.
  const subnet = t.match(/ipv6[^0-9]{0,16}\/\s*(48|56|64|80|96|112|120|128)\b/i)
    || t.match(/\/\s*(48|56|64|80|96|112|120|128)\s*(?:ipv6|子网|subnet)/i);
  const v6count = !subnet && (t.match(/(?<![A-Za-z0-9\/])(\d+)\s*(?:x|×)?\s*(?:个)?\s*ipv6\s*(?:地址|addresses?)?\b/i)
    || t.match(/ipv6\s*(?:地址|addresses?)?\s*[:：x×]\s*(\d+)\s*(?:个)?/i));
  if (noV6 && !subnet && !v6count) bits.push("无IPv6");
  else if (subnet) bits.push(`IPv6 /${subnet[1]}子网`);
  else if (v6count) bits.push(`${v6count[1]}个IPv6`);
  else if (v6Only
    || /ipv6\s*(?:supported|support|included|available|ready|enabled|地址)|ipv6\s*[:：]\s*(?:yes|有|支持|available)|(?:支持|有|含|包含|提供)\s*ipv6|ipv4\s*(?:\+|&|and|和|与|\/)\s*ipv6|ipv6\s*(?:\+|&|and|和|与|\/)\s*ipv4|双栈/i.test(t))
    bits.push("有IPv6");
  return bits;
}

// Required config items (Alex 2026-12-30): CPU, RAM, disk,
// bandwidth (port speed), monthly traffic must all be in the
// config note; IP info is fill-if-stated, not required. After
// auto-fetch/paste the banner names what is missing; saving with
// a missing item asks for confirmation, never hard-blocks.
export function configMissingFromNote(note) {
  const t = String(note || "");
  const miss = [];
  if (!/\d+\s*(?:核|vCPU|vCore|CPU|cores?)\b/i.test(t) && !/\d+C\d+G/i.test(t)) miss.push("CPU");
  if (!/核\s*\d+(?:\.\d+)?\s*G/i.test(t) && !/\d+C\d+G/i.test(t)
    && !/\d+(?:\.\d+)?\s*G(?:B)?\s*(?:内存|RAM|Memory)/i.test(t)
    && !/(?:内存|RAM|Memory)\s*[:：]?\s*\d/i.test(t)) miss.push("内存");
  if (!/\d+\s*G(?:B)?[^·]{0,10}(?:SSD|NVMe|固态硬盘|硬盘|磁盘|Disk|Storage)/i.test(t)
    && !/(?:SSD|NVMe|固态硬盘|硬盘|磁盘|Disk|Storage)[^·]{0,10}\d/i.test(t)) miss.push("磁盘");
  if (!/Gbps|Mbps|Gb\/s|Mb\/s|带宽|端口/i.test(t)) miss.push("带宽");
  if (!/\d+(?:\.\d+)?\s*(?:TB|GB)\s*(?:\/\s*月|月|流量|Bandwidth|Transfer)/i.test(t)
    && !/月流量|流量\s*[:：]?\s*\d/i.test(t)) miss.push("月流量");
  return miss;
}

// Best-effort auto-fill from a stock/plan page. Every field is editable
// afterwards; missing fields are reported by name so the UI can say
// exactly what was not fetched instead of silently leaving blanks.
export function parsePlanInfo(html, pageUrl = "") {
  const raw = String(html || "");
  const text = htmlToText(raw);
  // Config fields scan the complete page (visible + input values +
  // data attributes + JS data); name/price/stock stay visible-only
  // so script figures never become a price or a stock verdict.
  const scan = pageScanText(raw);
  const missing = [];
  let name = "";
  const titleM = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1M = raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  // Config-label headings (CloudCone create page h1 = "CORES") are
  // config, never a plan name — same rule as the paste classifier,
  // applied here too because fetch-info/probe results use this path
  // (Alex 2026-12-30: name stayed CORES on device at .25).
  for (const candRaw of [h1M?.[1], titleM?.[1]]) {
    const cand = htmlToText(candRaw || "")
      .split(/\s+[|–—-]\s+|\s*\|\s*/)[0].trim().slice(0, 120);
    if (cand && !isConfigLabelLine(cand) && !isGenericTitle(cand)
      && !isGenericTitle(htmlToText(candRaw || ""))) {
      name = cand; break;
    }
  }

  let price = null;
  const annual = text.match(/\$\s*(\d+(?:\.\d{1,2})?)\s*(?:USD)?\s*(?:\/|per\s+)?\s*(?:year|yr|annually|annual|年)/i)
    || text.match(/(?:year|annually|annual|年付)[^$]{0,30}\$\s*(\d+(?:\.\d{1,2})?)/i)
    // Chinese storefronts (Dedirock zh): 每年起价 12.88 美元 / 起价 X 美元
    || text.match(/(?:每年|年付|每年起价|起价)[^0-9]{0,12}(\d+(?:\.\d{1,2})?)\s*(?:美元|USD)/)
    || text.match(/(\d+(?:\.\d{1,2})?)\s*美元\s*(?:\/|每)?\s*年/);
  const anyPrice = text.match(/\$\s*(\d+(?:\.\d{1,2})?)/)
    || text.match(/(\d+(?:\.\d{1,2})?)\s*美元/);
  if (annual) price = cleanPrice(annual[1]);
  else if (anyPrice) price = cleanPrice(anyPrice[1]);
  if (price === null) missing.push("价格");

  const bits = [];
  for (const [zh, re] of LOCATIONS) if (re.test(scan)) { bits.push(zh); break; }
  const cpu = scan.match(/(\d+)\s*个?\s*(?:CPU\s*cores?|cores?|vCPU|vCore|核)/i)
    || scan.match(/\bcores?\s*[:：]?\s*(\d+)\b/i)
    || scan.match(/\bcpu\s*[:：=]?\s*(\d+)\s*(?:cores?)?\b/i);
  // RAM: labelled first, else a GB figure that is not disk/bandwidth
  // (CloudCone lists STORAGE beside RAM; grabbing the disk size as
  // memory — or missing the disk entirely — were both seen).
  // Value-before-label first ("4 GB RAM 35 GB SSD" must not read the
  // disk figure after the RAM label); label-first covers CloudCone.
  const ramMb = scan.match(/(\d+)\s*MB\s*(?:RAM|内存|Memory)\b/i)
    || scan.match(/\b(?:RAM|内存|Memory)\s*[:：=]?\s*(\d+)\s*MB\b/i)
    || scan.match(/\b(?:ram|memory)(?:_mb)?\s*[:= ]\s*(\d{3,})\b/i);
  const ram = scan.match(/(\d+(?:\.\d+)?)\s*(?:GB|G)\s*(?:Dedicated\s+)?(?:RAM|内存|Memory)\b/i)
    || scan.match(/\b(?:RAM|内存|Memory)\s*[:：=]?\s*(\d+(?:\.\d+)?)\s*(?:GB|G)\b/i)
    || (ramMb ? [null, String(Math.round(parseInt(ramMb[1], 10) / 102.4) / 10).replace(/\.0$/, "")] : null)
    || scan.match(/(\d+(?:\.\d+)?)\s*(?:GB|G)\b(?!\s*(?:of\s+)?(?:Pure\s+|RAID-?10\s+|SSD|NVMe|Disk|Storage|固态硬盘|硬盘|存储|Bandwidth|Transfer|带宽|流量))/i);
  // Disk, real merchant wordings (CloudCone verified 2026-12-30 on
  // cloudcone.com/vps + hello.cloudcone.com plan pages): the size
  // and the disk word are NOT adjacent — "30 GB Pure SSD Disk",
  // "27 GB of Pure SSD Disk", "55 GB of SSD-Cached Disk",
  // "20 GB RAID-10 SSD Disk", "25 GB RAID-10 SSD". The old
  // adjacent-only pattern missed every one of these on device.
  // Label-first first: "RAM 1 GB STORAGE 30 GB" must not read the
  // RAM figure as disk just because STORAGE follows it.
  const disk = scan.match(/(?:STORAGE|SSD|NVMe|Disk|固态硬盘|硬盘|存储)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:GBs?|G)\b/i)
    || scan.match(/(\d+(?:\.\d+)?)\s*(?:GB|G)s?\s+(?:of\s+)?(?:Pure\s+|RAID-?10\s+|SSD-?Cached\s+|Cached\s+)*(?:SSD|NVMe)\s*(?:Disk|Storage)?\b/i)
    || scan.match(/(\d+(?:\.\d+)?)\s*(?:GB|G)s?\s+(?:of\s+)?(?:Pure\s+|RAID-?10\s+)*(?:Disk|Storage|固态硬盘|硬盘|存储)/i)
    || scan.match(/\b(?:disk|storage|ssd)(?:_gb|Gb|GB)?\s*[:= ]\s*(\d+(?:\.\d+)?)\b/i);
  const bw = scan.match(/(\d+(?:\.\d+)?)\s*(TB)\s*(?:Bandwidth|Transfer|流量|\/\s*(?:月|mo|month)|monthly|per month)?/i)
    || scan.match(/(\d+(?:\.\d+)?)\s*(GB)\s*(?:Bandwidth|Transfer|流量|\/\s*(?:月|mo|month)|monthly|per month)/i)
    || scan.match(/(?:Bandwidth|Transfer|月流量|流量)\s*[:：=]?\s*(\d+(?:\.\d+)?)\s*(TB|GB)\b/i);
  if (cpu && ram) bits.push(`${cpu[1]}核${ram[1]}G`);
  else if (cpu) bits.push(`${cpu[1]}核`);
  else if (ram) bits.push(`${ram[1]}G内存`);
  if (disk) bits.push(`${disk[1]}G SSD`);
  if (bw) bits.push(`${bw[1]}${bw[2].toUpperCase()}/月`);
  // Port speed belongs in the config string too (Alex 2026-12-30):
  // "1 Gbps 网络端口" -> 1Gbps端口， beside the monthly bandwidth.
  // CloudCone writes it "4 TB/月，1 Gb/s" (screenshot 2026-12-30),
  // so Gb/s / Mb/s / Gbit/s count too, normalized to Gbps/Mbps.
  const port = scan.match(/(\d+(?:\.\d+)?)\s*(Gbps|Mbps|Gb\/s|Mb\/s|Gbit\/s|Mbit\/s)\b/i);
  // IP info before port speed: the note input shows only its head
  // on a phone, and IPv4 at the tail looked missing on device
  // (Alex 2026-12-30, .34: parsed fine, hidden past the input edge).
  for (const b of parseIpInfo(scan)) bits.push(b);
  if (port) bits.push(`${port[1]}${/^(?:g)/i.test(port[2]) ? "Gbps" : "Mbps"}端口`);
  const note = bits.join(" · ").slice(0, 200);
  if (!note) missing.push("机房/配置说明");

  // No qualified heading: assemble merchant + location, same
  // fallback as paste parsing, instead of leaving a label/blank.
  let name_note = "";
  if (!name || isConfigLabelLine(name) || isGenericTitle(name)) {
    const fb = fallbackPlanName(pageUrl, note);
    if (fb) { name = fb; name_note = "套餐名是按商家+机房组装的，可改"; }
    else name = "";
  }
  if (!name) missing.push("套餐名");

  const missing_config = [
    !cpu && "CPU", !ram && "内存", !disk && "磁盘",
    !port && "带宽", !bw && "月流量",
  ].filter(Boolean);
  const status = parseStock(raw, name);
  if (status === "unknown") missing.push("当前库存");
  const coupon = parseCoupon(raw);
  return {
    name, name_note, note, price, status, missing_config,
    coupon: coupon.code, coupon_note: coupon.note,
    order_url: pageUrl || "",
    missing,
  };
}

// Third add-time method (Alex 2026-12-30): he copies text off the
// merchant page and pastes it in. Per his correction this is NOT
// "grab the first plausible line": every pasted line is classified
// by scored features into 套餐名 / 配置 / 价格 / 库存 / 优惠码 / 其他，
// then fields are assembled from the classified lines. A config
// quantifier line ("1 Gbps 网络端口，") can never become the name
// just because it contains "GB", and a name sharing its line with
// the stock count ("促销 2 GB KVM VPS 洛杉矶  0 个可用") still wins
// on product-word score. Nothing is fetched; text stays in panel.
const CONFIG_FEATURES = [
  /内存|\bRAM\b|Memory/i, /vCore|vCPU|\bCPU\b|\bcores?\b|核(?!心)/i,
  /固态硬盘|硬盘|\bSSD\b|\bNVMe\b|Disk|Storage|存储/i,
  /带宽|Bandwidth|Transfer|流量/i, /Gbps|Mbps|Gb\/s|Mb\/s|端口|Port\b/i,
  /IPv4|IPv6|IP\s*地址/i, /\bTB\b.*(?:月|monthly)|月带宽/i,
  /数据中心|Datacenter|机房|操作系统|Operating System/i,
];
// Pure config-label lines (CloudCone-style pages are mostly these:
// CORES / RAM / STORAGE / BANDWIDTH, alone or with just a value).
// They are config, never a plan name — "CORES" was filled as the
// name on device (Alex 2026-12-30).
const CONFIG_LABEL = "(?:cores?|cpu|vcpu|vcore|ram|memory|storage|disk|ssd|nvme|bandwidth|transfer|traffic|port|ipv4|ipv6|location|datacenter|data\\s*center|region|os|operating\\s*system|billing(?:\\s*cycle)?|hostname|password|内存|硬盘|存储|带宽|流量|端口|机房|数据中心|位置|操作系统|计费周期)";
const CONFIG_LABEL_LINE = new RegExp(
  `^(?:${CONFIG_LABEL}\\s*[:：]?\\s*(?:\\d+(?:\\.\\d+)?\\s*(?:GB|TB|MB|G|T)?)?|\\d+(?:\\.\\d+)?\\s*(?:GB|TB|MB|G|T)?\\s*${CONFIG_LABEL})$`, "i");
export function isConfigLabelLine(line) {
  return CONFIG_LABEL_LINE.test(String(line || "").trim());
}
const NAME_FEATURES = [
  [/(?:^|\s)(?:VPS|KVM)(?:\s|$)/i, 4],
  [/促销|promo|黑五|Black Friday|套餐|plan/i, 3],
  [/[A-Za-z]{3,}[A-Za-z0-9]*[-_][A-Za-z0-9]+/, 3], // model token BudgetKVMLA-2 / USA-West-S2
  [/\d+(?:\.\d+)?\s*(?:GB|G)\b/i, 1],
  [/洛杉矶|圣何塞|凤凰城|芝加哥|Los Angeles|San Jose|Phoenix|Chicago/i, 1],
];
export function classifyPasteLine(rawLine) {
  const line = String(rawLine || "").trim();
  const scores = { name: 0, config: 0, price: 0, stock: 0, coupon: 0 };
  if (!line) return { line, kind: "other", scores };
  if (isConfigLabelLine(line)) {
    scores.config += 6;
    return { line, kind: "config", scores };
  }
  if (/(?:优惠码|coupon|promo\s*code|折扣码)/i.test(line)) scores.coupon += 5;
  if (/(?:\d+\s*个可用|售罄|有货|缺货|无货|out of stock|in stock|sold out|available)/i.test(line)) scores.stock += 5;
  // Deploy/create button line = in-stock feature (total price on the
  // page completes it in parseStock; sold-out markers win there).
  if (DEPLOY_BTN_RE.test(line)) scores.stock += 5;
  if (/(?:每年|年付|起价|per year|\/year|\/yr|annually)/i.test(line)) scores.price += 3;
  if (/(?:\$\s*\d|\d+(?:\.\d+)?\s*(?:美元|USD|元\/年))/i.test(line)) scores.price += 4;
  for (const re of CONFIG_FEATURES) if (re.test(line)) scores.config += 2;
  // A pure quantifier line ("2 GB 内存,", "1 Gbps 网络端口,") is config
  // even though it carries GB; product words are what make a name.
  for (const [re, w] of NAME_FEATURES) if (re.test(line)) scores.name += w;
  if (/[,，]$/.test(line)) scores.config += 2;
  if (line.length > 90) scores.name -= 3;
  // Strong single-purpose lines first; name vs config by score.
  let kind = "other";
  if (scores.coupon >= 5) kind = "coupon";
  else if (scores.price >= 4 && scores.name < 4) kind = "price";
  else if (scores.stock >= 5 && scores.name < 4) kind = "stock";
  else if (scores.name >= 4 && scores.name > scores.config) kind = "name";
  else if (scores.config >= 2 && scores.config >= scores.name) kind = "config";
  else if (scores.name >= 2) kind = "name";
  else if (scores.price >= 3) kind = "price";
  else if (scores.stock >= 5) kind = "stock";
  return { line, kind, scores };
}
// No qualified name line (config-label pages like CloudCone): assemble
// an honest fallback from merchant domain + location/config already
// parsed, e.g. "CloudCone 洛杉矶". Query strings are never used
// (they can carry tokens); path slug only when it is a real plan slug.
const MERCHANT_NAMES = [
  [/cloudcone/i, "CloudCone"], [/dedirock/i, "DediRock"],
  [/greencloud/i, "GreenCloud"], [/racknerd/i, "RackNerd"],
  [/tnahosting/i, "TNAHosting"], [/softshellweb/i, "SoftShellWeb"],
];
function fallbackPlanName(pageUrl, note) {
  let merchant = "", slugName = "";
  try {
    const u = new URL(pageUrl);
    const host = u.hostname.replace(/^(?:www|app|my|billing|client|panel)\./i, "");
    for (const [re, n] of MERCHANT_NAMES) if (re.test(host)) { merchant = n; break; }
    if (!merchant) {
      const label = host.split(".")[0].replace(/[-_]+/g, " ").trim();
      if (/[a-z]/i.test(label))
        merchant = label.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    const generic = /^(?:vps|kvm|create|store|cart|billing|index|product|plan|order|checkout|client|app|server|instance|deploy)$/i;
    const seg = u.pathname.split("/").filter(Boolean)
      .map((s) => { try { return decodeURIComponent(s); } catch { return s; } })
      .filter((s) => /[a-z]/i.test(s) && !/^\d+$/.test(s) && !generic.test(s))
      .pop() || "";
    if (seg && /[-_]/.test(seg))
      slugName = seg.replace(/\.(php|html?)$/i, "").split(/[-_]+/).filter(Boolean)
        .map((w) => /^(?:vps|kvm|ssd|nvme)$/i.test(w) ? w.toUpperCase()
          : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  } catch { /* no usable address: note-only fallback below */ }
  const bits = String(note || "").split(" · ").filter(Boolean);
  const loc = bits.find((b) => LOCATIONS.some(([zh]) => zh === b)) || "";
  // Assembled name = merchant + location only (Alex 2026-12-30):
  // config like 1核1G belongs in the config note, never in the name.
  if (merchant && loc) return `${merchant} ${loc}`.slice(0, 120);
  if (merchant && slugName) return `${merchant} ${slugName}`.slice(0, 120);
  if (merchant) return `${merchant} VPS`;
  if (loc) return `${loc} VPS`;
  return slugName;
}

export function parsePastedText(rawText, pageUrl = "") {
  const raw = String(rawText || "").slice(0, 65536);
  const info = parsePlanInfo(raw, pageUrl);
  const classified = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .map(classifyPasteLine);
  const byKind = (k) => classified.filter((c) => c.kind === k);
  // 套餐名： highest name score, earliest on tie; strip any trailing
  // stock/price fragment sharing the line.
  const nameCands = byKind("name")
    .sort((a, b) => b.scores.name - a.scores.name);
  if (nameCands.length) {
    info.name = nameCands[0].line
      .replace(/[\t ]*\d+\s*个可用.*$/, "")
      .replace(/[\t ]*(?:每年\s*)?起价.*$/, "")
      .trim().slice(0, 120);
  }
  // 价格： from price lines first (annual wording wins via parsePlanInfo
  // on just those lines), else keep the whole-text result.
  const priceText = byKind("price").map((c) => c.line).join("\n");
  if (priceText) {
    const p = parsePlanInfo(priceText).price;
    if (p !== null) info.price = p;
  }
  // 库存： stock lines decide; name-line stock fragment counts too.
  const stockText = [...byKind("stock"), ...byKind("name")]
    .map((c) => c.line).join("\n");
  let st = parseStock(stockText || raw, info.name);
  // Deploy-page verdict needs button + total together, which live on
  // different lines: judge the whole pasted text as fallback.
  if (st === "unknown") st = parseStock(raw, info.name);
  if (st !== "unknown") info.status = st;
  // 优惠码： coupon lines only.
  const couponText = byKind("coupon").map((c) => c.line).join("\n");
  if (couponText) {
    const c = parseCoupon(couponText);
    if (c.code) { info.coupon = c.code; info.coupon_note = c.note; }
  }
  // 配置说明： assemble from config lines (+ name line for location).
  const cfgText = classified
    .filter((c) => ["name", "config", "other", "price"].includes(c.kind))
    .map((c) => c.line).join("\n");
  if (cfgText) {
    const n = parsePlanInfo(cfgText).note;
    if (n) info.note = n;
  }
  // Config-label pages have no name line: never leave a label ("CORES")
  // as the name — assemble merchant + location and say so.
  if (!info.name || isConfigLabelLine(info.name) || isGenericTitle(info.name)) {
    const fb = fallbackPlanName(pageUrl, info.note);
    if (fb) {
      info.name = fb;
      info.name_note = "套餐名是按商家+机房组装的，可改";
    } else info.name = "";
  }
  info.missing_config = configMissingFromNote(info.note);
  info.missing = [];
  if (!info.name) info.missing.push("套餐名");
  if (!info.note) info.missing.push("机房/配置说明");
  if (info.price === null) info.missing.push("价格");
  if (info.status === "unknown") info.missing.push("当前库存");
  return info;
}

// When the page itself is walled, still fill what the address slug
// honestly carries (promo-vps-los-angeles -> "Promo VPS Los Angeles"
// + 洛杉矶） so the form is never silently empty; price/stock stay
// missing and are reported as such, never guessed.
export function planInfoFromUrl(rawUrl) {
  let slug = "";
  try {
    const parts = new URL(rawUrl).pathname.split("/").filter(Boolean);
    slug = decodeURIComponent(parts[parts.length - 1] || "");
  } catch { return { name: "", note: "" }; }
  if (!/[a-z]/i.test(slug) || /^(index|store|cart|billing|plan|product)$/i.test(slug))
    return { name: "", note: "" };
  const words = slug.replace(/\.(php|html?)$/i, "").split(/[-_]+/).filter(Boolean);
  const name = words.map((w) => /^(vps|kvm|ssd|nvme|la|sjc|az)$/i.test(w)
    ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(" ").slice(0, 120);
  let note = "";
  for (const [zh, re] of LOCATIONS) if (re.test(slug.replace(/-/g, " "))) { note = zh; break; }
  return { name, note };
}

export function restockMessage(plan, nowSec) {
  const lines = [`🔔 VPS到货：${plan.name}`];
  if (plan.note) lines.push(`机房/配置：${plan.note}`);
  if (plan.price !== null && plan.price !== undefined) lines.push(`价格：$${plan.price}/年`);
  if (plan.coupon) lines.push(`优惠码：${plan.coupon}${plan.coupon_note ? `（${plan.coupon_note}）` : ""}`);
  const link = plan.order_url || plan.stock_url;
  if (link) lines.push(`下单链接：${link}`);
  lines.push(`时间：${beijingStamp(nowSec)}（北京时间）`);
  return lines.join("\n");
}


// Apply one known/unknown verdict to a plan (shared by the Worker round
// and probe-agent results so notification/green/coupon rules are one
// code path). pageText is the page the verdict came from (coupon source
// on transition); extraText is a second page (order page) also searched
// for a coupon at transition time. Returns true when a restock
// notification was delivered.
export async function applyRestockVerdict(cfg, plan, verdict, pageText, nowSec, { notifyFn, persistFn, extraText = "" } = {}) {
  plan.last_checked_at = nowSec;
  plan.last_result = verdict;
  if (verdict === "unknown") {
    if (!plan.last_error) plan.last_error = "页面无库存标记";
    return false;
  }
  plan.last_error = "";
  if (verdict === "out") { plan.status = "out"; plan.acked = false; return false; }
  if (plan.status === "in") return false; // sustained: no repeat, unseen kept
  plan.unseen = true; plan.acked = false;
  if (persistFn) { try { await persistFn(cfg); } catch { } }
  let coupon = parseCoupon(pageText || "");
  if (!coupon.code && extraText) coupon = parseCoupon(extraText);
  plan.coupon = coupon.code;
  plan.coupon_note = coupon.note;
  plan.coupon_at = nowSec;
  const res = notifyFn ? await notifyFn(restockMessage(plan, nowSec), plan) : null;
  const delivered = !res || (res.ok && res.ok.length > 0) || !(res.failed && res.failed.length);
  if (delivered) plan.status = "in";
  return delivered;
}

// Queue a probe-agent fetch for a plan whose pages the Worker could not
// read (bot wall). Only the plan's own configured public stock/order
// URLs are ever queued; one task per plan, replaced each round.
export function queueProbeTask(cfg, plan, nowSec) {
  const urls = [plan.stock_url, plan.order_url, plan.fallback_url, plan.alt_url]
    .filter((u, i, a) => u && a.indexOf(u) === i && validatePublicUrl(u).ok)
    .slice(0, 4);
  if (!urls.length) return null;
  const existing = (cfg.probe_tasks || []).find((t) => t.plan_id === plan.id);
  // A probe may already hold this task and return on its next report
  // (~60s cycle). Replacing the nonce here (every auto round / fix
  // click) silently discarded that in-flight result and reset the
  // tried list, so rotation never exhausted and the plan sat at
  // 探针代查中 forever (Dedirock promo, 2027-01-01). Keep a fresh
  // in-flight task as-is; carry tried over when re-queueing.
  if (existing && JSON.stringify(existing.urls) === JSON.stringify(urls)
      && nowSec - (existing.queued_at || 0) < 600)
    return existing;
  cfg.probe_tasks = (cfg.probe_tasks || []).filter((t) => t.plan_id !== plan.id);
  const task = { plan_id: plan.id,
    name: plan.alt_name ? plan.name + " " + plan.alt_name : plan.name, urls,
    nonce: `${plan.id}-${nowSec}-${Math.random().toString(36).slice(2, 8)}`,
    queued_at: nowSec, assigned_to: "", assigned_at: 0,
    tried: existing && JSON.stringify(existing.urls) === JSON.stringify(urls)
      ? [...(existing.tried || [])] : [] };
  cfg.probe_tasks.push(task);
  return task;
}

// Add-time auto-fetch, second layer: queue one pasted address for a
// probe agent to fetch when the Worker itself was walled. Same narrow
// boundary as plan probe tasks: only this exact public URL the admin
// just pasted, result must match the nonce.
export function queueFetchTask(cfg, url, nowSec) {
  cfg.fetch_tasks = (cfg.fetch_tasks || [])
    .filter((t) => nowSec - t.queued_at <= 900 && t.url !== url);
  const task = { url, nonce: `fetch-${nowSec}-${Math.random().toString(36).slice(2, 10)}`,
    queued_at: nowSec, assigned_to: "", assigned_at: 0, tried: [], rotations: 0, result: null };
  cfg.fetch_tasks.push(task);
  cfg.fetch_tasks = cfg.fetch_tasks.slice(-4);
  return task;
}

// Fetch-task timing (Alex 2026-12-30, probe auto-fetch timed out on
// device): an agent reports every ~60s, claims the task in that
// report's response, fetches (<=8s), and returns the result on its
// NEXT report -- worst case ~60+8+60=128s after queueing. The form
// used to give up at 90s, before a healthy slow probe could return.
// A claimed task with no result after FETCH_ROTATE_SEC is re-offered
// to another probe (the first probe's late result still counts: it
// matches by nonce). The form waits FETCH_FORM_WAIT_SEC in the
// foreground, then keeps slow-polling until the task expires.
export const FETCH_ROTATE_SEC = 140;
export const FETCH_TASK_TTL_SEC = 900;
export function fetchTaskStage(task, nowSec) {
  if (!task) return { stage: "gone", stage_text: "探针代抓任务已过期，重新点自动获取" };
  if (task.result) return { stage: "done", stage_text: "探针已回传" };
  const waited = Math.max(0, nowSec - (task.queued_at || nowSec));
  const triedNote = (task.tried || []).length
    ? `（已有${task.tried.length}台探针读不到）` : "";
  if (!task.assigned_to)
    return { stage: "queued", waited_sec: waited,
      stage_text: `已下发，等待探针领取…${triedNote}` };
  const claimAge = nowSec - (task.assigned_at || nowSec);
  if (claimAge > FETCH_ROTATE_SEC)
    return { stage: "rotating", waited_sec: waited,
      stage_text: `探针领取后超时未回传，已自动换探针重试…${triedNote}` };
  return { stage: "claimed", waited_sec: waited,
    stage_text: `探针已领取，抓取回传中…${triedNote}` };
}

// Tasks a reporting agent may take: unassigned, assigned to itself, or
// assignment stale (>10 min, agent may have died). Assigning records
// the taker so two agents do not fetch the same plan in one round.
export function takeProbeTasks(cfg, serverId, nowSec) {
  const out = [];
  for (const t of cfg.probe_tasks || []) {
    if (nowSec - t.queued_at > 3600) continue; // stale round, drop
    if ((t.tried || []).includes(serverId)) continue; // already failed here, rotate
    // A healthy probe returns on its next ~60s report (worst ~128s).
    // 600s here left a silent/dead probe holding the task for 10 min
    // per rotation; 180s matches the fetch-task rotation window.
    if (t.assigned_to && t.assigned_to !== serverId && nowSec - t.assigned_at < 180) continue;
    if (t.assigned_to && t.assigned_to !== serverId) {
      // Silent assignee: count it as tried so it is not re-offered
      // and rotation can exhaust instead of looping 代查中.
      t.tried = [...new Set([...(t.tried || []), t.assigned_to])];
      if (t.tried.includes(serverId)) continue;
    }
    // Same-server retake must NOT refresh assigned_at: the assignee
    // reports every cycle, so refreshing would make the stale-rotate
    // window unreachable when its result never comes back.
    if (t.assigned_to !== serverId) { t.assigned_to = serverId; t.assigned_at = nowSec; }
    out.push({ plan_id: t.plan_id, name: t.name || "", urls: t.urls, nonce: t.nonce });
  }
  cfg.probe_tasks = (cfg.probe_tasks || []).filter((t) => nowSec - t.queued_at <= 3600);
  // Fetch tasks ride the same channel (kind:"fetch": agent returns the
  // page head verbatim instead of keyword snippets, so parsePlanInfo
  // can read title/price/config). One probe at a time, rotate on fail.
  for (const t of cfg.fetch_tasks || []) {
    if (t.result || nowSec - t.queued_at > FETCH_TASK_TTL_SEC) continue;
    if ((t.tried || []).includes(serverId)) continue;
    if (t.assigned_to && t.assigned_to !== serverId
        && nowSec - t.assigned_at < FETCH_ROTATE_SEC) continue;
    if (t.assigned_to !== serverId) {
      if (t.assigned_to) t.rotations = (t.rotations || 0) + 1; // slow/silent probe: rotate
      t.assigned_to = serverId; t.assigned_at = nowSec;
    }
    out.push({ plan_id: "fetch", kind: "fetch", name: "", urls: [t.url], nonce: t.nonce });
  }
  cfg.fetch_tasks = (cfg.fetch_tasks || []).filter((t) => nowSec - t.queued_at <= 900);
  return out.slice(0, RESTOCK_MAX_PLANS);
}

// Agent-returned probe results: [{nonce, plan_id, pages:[{url,status,
// text}]}]. Only results matching a queued task nonce and that task's
// own URLs are accepted (an agent cannot inject verdicts for arbitrary
// pages); text is size-capped and judged by the same parseStock.
export async function applyProbeResults(cfg, results, nowSec, { notifyFn, persistFn, serverId = "", probeCount = 3 } = {}) {
  const notified = [];
  let applied = 0;
  for (const r of Array.isArray(results) ? results.slice(0, RESTOCK_MAX_PLANS) : []) {
    if (!r || typeof r !== "object") continue;
    const fetchTask = (cfg.fetch_tasks || []).find((t) => t.nonce === String(r.nonce || ""));
    if (fetchTask) {
      const pg = (Array.isArray(r.pages) ? r.pages : [])
        .find((x) => x && String(x.url || "") === fetchTask.url);
      applied++;
      const text = pg ? String(pg.text || "").slice(0, 65536) : "";
      const status = pg ? Math.trunc(Number(pg.status) || 0) : 0;
      if (pg && status >= 200 && status < 300 && text && !isChallengePage(text)) {
        fetchTask.result = { ok: true, info: parsePlanInfo(text, fetchTask.url) };
      } else {
        fetchTask.tried = [...new Set([...(fetchTask.tried || []), serverId].filter(Boolean))];
        fetchTask.assigned_to = ""; fetchTask.assigned_at = 0;
        if (fetchTask.tried.length >= Math.min(3, Math.max(1, probeCount)))
          fetchTask.result = { ok: false,
            error: `探针也读不到这个页面（${status ? "返回" + status : "抓取失败"}${isChallengePage(text) ? "，人机验证" : ""}），手动填写下面几项` };
      }
      continue;
    }
    const task = (cfg.probe_tasks || []).find((t) => t.nonce === String(r.nonce || ""));
    if (!task) continue;
    const plan = cfg.plans.find((p) => p.id === task.plan_id);
    if (!plan || !plan.enabled || !cfg.enabled) {
      cfg.probe_tasks = cfg.probe_tasks.filter((t) => t !== task);
      continue;
    }
    const pages = (Array.isArray(r.pages) ? r.pages : []).slice(0, 4)
      .filter((pg) => pg && task.urls.includes(String(pg.url || "")))
      .map((pg) => ({ url: String(pg.url), status: Math.trunc(Number(pg.status) || 0),
        text: String(pg.text || "").slice(0, 65536) }));
    applied++;
    let verdict = "unknown", verdictText = "", extraText = "", verdictSrc = "";
    const labelOf = (url) => url === plan.stock_url ? "库存页"
      : url === plan.order_url ? "下单页"
      : url === plan.fallback_url ? "备用页" : "聚合站";
    const diagParts = [];
    for (const pg of pages) {
      const label = labelOf(pg.url);
      if (!(pg.status >= 200 && pg.status < 300 && pg.text && !isChallengePage(pg.text))) {
        diagParts.push(`${label}${pg.status || "失败"}${isChallengePage(pg.text) ? "人机验证" : ""}`);
        continue;
      }
      let v = parseStock(pg.text, plan.name, label === "聚合站" ? plan.alt_name : "");
      let note = stockHit(pg.text, plan.name);
      if (label === "聚合站") {
        const fresh = altFreshness(pg.text, nowSec);
        if (fresh && fresh.ageDays > ALT_MAX_AGE_DAYS) { v = "unknown"; note = `数据${fresh.label}已过期${fresh.ageDays}天`; }
        else if (fresh) note += `·数据${fresh.label}`;
      }
      diagParts.push(`${label}${pg.status}${note}`);
      if (v !== "unknown" && verdict === "unknown") { verdict = v; verdictText = pg.text; verdictSrc = label; }
      else if (!extraText) extraText = pg.text;
    }
    plan.last_diag = "探针 " + diagParts.join("·");
    if (verdict === "unknown") {
      // Generic fallback chain, last stage: this probe could not read
      // it either -> rotate to another probe automatically (up to 3
      // probes) before giving up for this round. Staged reason tells
      // Alex exactly which stage it is stuck at.
      const blocked = pages.some((pg) => [401, 403, 429, 503].includes(pg.status) || isChallengePage(pg.text));
      const stageOf = (pg) => {
        const label = labelOf(pg.url);
        const why = [401, 403, 429, 503].includes(pg.status) ? `被拦截${pg.status}`
          : isChallengePage(pg.text) ? "人机验证"
          : pg.status >= 200 && pg.status < 300 ? "无标记" : `返回${pg.status || "失败"}`;
        return label + why;
      };
      const stages = pages.map(stageOf).join("·");
      task.tried = [...new Set([...(task.tried || []), serverId].filter(Boolean))];
      plan.last_result = "unknown";
      plan.last_checked_at = nowSec;
      if (task.tried.length < Math.min(3, Math.max(1, probeCount))) {
        task.assigned_to = ""; task.assigned_at = 0;
        plan.last_error = (stages || (blocked ? "页面被拦截" : "页面无库存标记"))
          + `，探针${task.tried.length}读不到，换探针代查中`;
      } else {
        cfg.probe_tasks = cfg.probe_tasks.filter((t) => t !== task);
        plan.last_error = (stages ? stages + "，" : "")
          + (blocked ? "直抓和探针都读不到，等下一轮"
                     : "直抓和探针都无标记，等下一轮");
      }
      continue;
    }
    cfg.probe_tasks = cfg.probe_tasks.filter((t) => t !== task);
    plan.last_error = "";
    if (await applyRestockVerdict(cfg, plan, verdict, verdictText, nowSec, { notifyFn, persistFn, extraText }))
      notified.push(plan.id);
  }
  return { applied, notified };
}

// One due round. Mutates cfg in place; returns {ran, checked, notified}.
// notifyFn(text, plan) -> {ok:[], failed:[]} like worker.notify.
// Coupon search happens ONLY on a sold-out -> in-stock transition here
// (the other moment is add-time auto-fetch in the API layer).
export async function runRestockTick(cfg, nowSec, { fetchFn, notifyFn, persistFn, probeAvailable = false, force = false, onlyPlanId = "" }) {
  if (!cfg.enabled) return { ran: false, checked: 0, notified: [] };
  // force = the 立即检查 button: same full round (incl. probe queueing
  // for blocked plans), just not gated on the interval due-check.
  // onlyPlanId = the per-plan 修复 button beside a 无法识别 error:
  // re-run that one plan through the full fallback chain right now,
  // without touching the round schedule or other plans.
  if (!force && !onlyPlanId && cfg.last_check_at && nowSec - cfg.last_check_at < cfg.interval_min * 60)
    return { ran: false, checked: 0, notified: [] };
  if (!onlyPlanId) cfg.last_check_at = nowSec;
  const notified = [];
  let checked = 0;
  // Same-merchant plans share fallback pages (GreenCloud x3 share the
  // category list; SoftShellWeb x2 share the store page). Fetch each
  // address once per round and judge it per plan name: repeated
  // same-second hits on one merchant page are what earns 403s, and
  // one plan's walled retry must not wall its siblings.
  const pageCache = new Map();
  const cachedFetch = (url) => {
    if (!pageCache.has(url)) pageCache.set(url, fetchStockPage(fetchFn, url));
    return pageCache.get(url);
  };
  for (const plan of cfg.plans.slice(0, RESTOCK_MAX_PLANS)) {
    if (!plan.enabled) continue;
    if (onlyPlanId && plan.id !== onlyPlanId) continue;
    checked++;
    let page = await cachedFetch(plan.stock_url);
    let verdict = page.ok ? parseStock(page.text, plan.name) : "unknown";
    let orderText = "";
    let blocked = !!page.blocked;
    // Per-address stage results, shown in the reason so a stuck plan
    // says exactly which pages were walled (库存页403·下单页403·…).
    const stageWhy = (pg, v) => pg.ok ? (v === "unknown" ? "无标记" : v)
      : (pg.blocked ? (pg.status && pg.status !== 200 ? `被拦截${pg.status}` : "人机验证")
                    : (pg.error || "抓取失败").replace(/^页面/, ""));
    const stages = [`库存页${stageWhy(page, verdict)}`];
    const diag = [`库存页${page.status || "失败"}${page.ok ? stockHit(page.text, plan.name) : ""}`];
    let verdictSrc = verdict !== "unknown" ? "库存页" : "";
    // Stock page walled/unreadable (PickMyVPS & co. behind bot
    // checks): the official order page carries the same verdict
    // (WHMCS configure form = in stock, Out of Stock = sold out);
    // if that is walled too, the fallback page (store category list,
    // judged by the window around the plan name) is the third source.
    // Phoenix recovered via its category page while LA/SJC pid pages
    // stayed walled, so category is a first-class stage, not a hack.
    const triedUrls = new Set([plan.stock_url]);
    for (const [label, url] of [["下单页", plan.order_url], ["备用页", plan.fallback_url], ["聚合站", plan.alt_url]]) {
      if (verdict !== "unknown" || !url || triedUrls.has(url)) continue;
      triedUrls.add(url);
      const alt = await cachedFetch(url);
      let av = alt.ok ? parseStock(alt.text, plan.name, label === "聚合站" ? plan.alt_name : "") : "unknown";
      let note = alt.ok ? stockHit(alt.text, plan.name) : "";
      if (label === "聚合站" && alt.ok) {
        // Fourth ring: aggregator verdict only with fresh data.
        const fresh = altFreshness(alt.text, nowSec);
        if (fresh && fresh.ageDays > ALT_MAX_AGE_DAYS) {
          av = "unknown"; note = `数据${fresh.label}已过期${fresh.ageDays}天`;
          stages.push(`聚合站数据过期（${fresh.label}）`);
        } else {
          if (fresh) note += `·数据${fresh.label}`;
          stages.push(`聚合站${stageWhy(alt, av)}`);
        }
      } else stages.push(`${label}${stageWhy(alt, av)}`);
      diag.push(`${label}${alt.status || "失败"}${note}`);
      if (alt.ok && !orderText) orderText = alt.text;
      if (av !== "unknown") { page = alt; verdict = av; verdictSrc = label; }
      else if (alt.blocked) blocked = true;
    }
    plan.last_diag = "直抓 " + diag.join("·") +
      (verdictSrc === "聚合站" ? "（聚合站判定，官网被墙时参考）" : "");
    if (verdict === "unknown") {
      plan.last_checked_at = nowSec;
      plan.last_result = "unknown";
      // Generic fallback chain: Worker direct -> fingerprint retry ->
      // official order page (above) -> probe agents with rotation.
      // ANY unknown verdict enters the probe stage, not only blocked
      // ones, so similar problems resolve themselves the same way.
      const queued = probeAvailable ? queueProbeTask(cfg, plan, nowSec) : null;
      plan.last_error = stages.join("·") + (queued ? "，探针代查中"
        : (probeAvailable ? "" : "，无在线探针"));
      continue; // keep prior status, never false-alert
    }
    if (verdict === "in" && plan.status !== "in" && !orderText &&
        plan.order_url && plan.order_url !== plan.stock_url &&
        !parseCoupon(page.text).code) {
      // Coupon-search moment #2 also covers the order page.
      const orderPage = await cachedFetch(plan.order_url);
      if (orderPage.ok) orderText = orderPage.text;
    }
    // Known verdict: any queued probe task for this plan is moot.
    cfg.probe_tasks = (cfg.probe_tasks || []).filter((t) => t.plan_id !== plan.id);
    plan.last_error = "";
    if (await applyRestockVerdict(cfg, plan, verdict, page.text, nowSec,
      { notifyFn, persistFn, extraText: orderText })) notified.push(plan.id);
  }
  return { ran: true, checked, notified };
}
