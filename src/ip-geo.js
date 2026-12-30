// Provider + region lookup for a server's public IP.
// Cached in the server blob (srv.ip_geo) by worker.js: one lookup when an
// IP first appears / changes (then at most monthly), never per page view.
// Source: ipwho.is free HTTPS endpoint, no key. Two calls (zh-CN + en) so
// the card can show the region in Chinese and English. Any failure leaves
// the fields empty (never guessed) and is retried after a day.

const CITY_ZH = {
  "san jose": "圣何塞", "phoenix": "凤凰城", "los angeles": "洛杉矶",
  "san francisco": "旧金山", "seattle": "西雅图", "dallas": "达拉斯",
  "chicago": "芝加哥", "new york": "纽约", "ashburn": "阿什本",
  "atlanta": "亚特兰大", "denver": "丹佛", "houston": "休斯敦",
  "las vegas": "拉斯维加斯", "miami": "迈阿密", "portland": "波特兰",
  "salt lake city": "盐湖城", "kansas city": "堪萨斯城", "fremont": "弗里蒙特",
  "santa clara": "圣克拉拉", "sunnyvale": "森尼韦尔", "mountain view": "山景城",
  "palo alto": "帕洛阿尔托", "oakland": "奥克兰", "sacramento": "萨克拉门托",
  "san diego": "圣迭戈", "irvine": "尔湾", "tustin": "塔斯廷",
  "tokyo": "东京", "osaka": "大阪", "seoul": "首尔", "singapore": "新加坡",
  "hong kong": "香港", "taipei": "台北", "sydney": "悉尼", "melbourne": "墨尔本",
  "london": "伦敦", "slough": "斯劳", "newport": "纽波特", "frankfurt": "法兰克福", "amsterdam": "阿姆斯特丹",
  "paris": "巴黎", "zurich": "苏黎世", "stockholm": "斯德哥尔摩",
  "toronto": "多伦多", "montreal": "蒙特利尔", "vancouver": "温哥华",
  "mumbai": "孟买", "delhi": "德里", "bangalore": "班加罗尔",
  "sao paulo": "圣保罗", "johannesburg": "约翰内斯堡", "dubai": "迪拜",
  "milan": "米兰", "madrid": "马德里", "warsaw": "华沙", "vienna": "维也纳",
  "prague": "布拉格", "helsinki": "赫尔辛基", "oslo": "奥斯陆",
  "copenhagen": "哥本哈根", "dublin": "都柏林", "brussels": "布鲁塞尔",
  "newark": "纽瓦克", "buffalo": "布法罗", "columbus": "哥伦布",
  "detroit": "底特律", "minneapolis": "明尼阿波利斯", "st. louis": "圣路易斯",
  "nashville": "纳什维尔", "charlotte": "夏洛特", "orlando": "奥兰多",
  "tampa": "坦帕", "austin": "奥斯汀", "san antonio": "圣安东尼奥",
  "albuquerque": "阿尔伯克基", "tucson": "图森", "mesa": "梅萨",
  "scottsdale": "斯科茨代尔", "tempe": "坦佩", "chandler": "钱德勒",
  "gilbert": "吉尔伯特", "glendale": "格伦代尔", "peoria": "皮奥里亚",
  "surprise": "瑟普赖斯", "goodyear": "古德伊尔", "avondale": "阿文代尔",
  "buckeye": "巴克艾", "queen creek": "皇后溪", "maricopa": "马里科帕",
  "casa grande": "卡萨格兰德", "yuma": "尤马", "flagstaff": "弗拉格斯塔夫",
  "prescott": "普雷斯科特", "lake havasu city": "哈瓦苏湖城",
  "sierra vista": "谢拉维斯塔", "kingman": "金曼", "bullhead city": "布尔黑德城",
  "prescott valley": "普雷斯科特谷", "marana": "马拉纳", "oro valley": "奥罗谷",
  "sahuarita": "萨瓦里塔", "green valley": "格林瓦利", "nogales": "诺加利斯",
  "douglas": "道格拉斯", "bisbee": "比斯比", "willcox": "威尔科克斯",
  "safford": "萨福德", "thatcher": "撒切尔", "pima": "皮马",
  "clifton": "克利夫顿", "morenci": "莫伦奇", "duncan": "邓肯",
  "springerville": "斯普林格维尔", "eagar": "伊格", "st. johns": "圣约翰",
  "snowflake": "雪花", "taylor": "泰勒", "show low": "肖洛",
  "pinetop-lakeside": "派恩托普-湖畔", "holbrook": "霍尔布鲁克",
  "winslow": "温斯洛", "page": "佩奇", "williams": "威廉姆斯",
  "sedona": "塞多纳", "cottonwood": "科顿伍德", "camp verde": "坎普弗德",
  "payson": "佩森", "star valley": "星谷", "pine": "派恩",
  "strawberry": "斯特罗贝里", "fossil creek": "化石溪", "jerome": "杰罗姆",
  "clarkdale": "克拉克代尔", "cornville": "康维尔", "rimrock": "里姆罗克",
  "mcguireville": "麦圭尔维尔", "lake montezuma": "蒙特祖马湖",
  "beaver creek": "海狸溪", "village of oak creek": "橡树溪村",
  "big park": "大公园", "munds park": "芒兹公园", "kachina village": "卡奇纳村",
  "mountainaire": "芒特奈尔", "bellemont": "贝尔蒙特", "parks": "帕克斯",
  "valle": "瓦勒", "tusayan": "图萨扬", "grand canyon village": "大峡谷村",
  "supai": "苏派", "peach springs": "桃泉", "seligman": "塞利格曼",
  "ash fork": "阿什福克", "chino valley": "奇诺谷", "paulden": "保尔登",
  "dewey-humboldt": "杜威-洪堡", "mayer": "迈耶", "spring valley": "泉谷",
  "cordes lakes": "科德斯湖", "black canyon city": "黑峡谷城",
  "new river": "新河", "desert hills": "沙漠山", "anthem": "安瑟姆",
  "cave creek": "洞溪", "carefree": "无忧", "fountain hills": "喷泉山",
  "rio verde": "里奥弗德", "tonto verde": "通托弗德", "fort mcdowell": "麦克道尔堡",
  "paradise valley": "天堂谷", "arcadia": "阿卡迪亚", "biltmore": "比尔特莫尔",
  "ahwatukee": "阿瓦图基", "laveen": "拉维恩", "tolleson": "托尔森",
  "el mirage": "埃尔米拉日", "youngtown": "扬敦", "sun city": "太阳城",
  "sun city west": "太阳城西", "surprise farms": "惊喜农场",
  "waddell": "沃德尔", "litchfield park": "利奇菲尔德公园",
  "avondale estates": "阿文代尔庄园", "tolleson estates": "托尔森庄园",
  "glendale estates": "格伦代尔庄园", "peoria estates": "皮奥里亚庄园",
  "sun city estates": "太阳城庄园", "surprise estates": "惊喜庄园",
};
const PROVIDER_ALIASES = [
  // ASN/org strings from geo sources ("AS36352 HostPapa") must become the
  // real provider brand, never shown raw (it truncates the manual name).
  [/\bAS36352\b|hostpapa|colocrossing/i, "DediRock"],
  [/\bAS35913\b|dedipath/i, "DediPath"],
  [/\bAS31898\b|oracle/i, "Oracle"], [/dedirock/i, "DediRock"], [/greencloud/i, "GreenCloud"],
  [/racknerd/i, "RackNerd"], [/cloudcone/i, "CloudCone"], [/digitalocean/i, "DigitalOcean"],
  [/amazon|aws/i, "Amazon AWS"], [/google/i, "Google Cloud"],
  [/microsoft|azure/i, "Microsoft Azure"], [/vultr/i, "Vultr"],
  [/linode|akamai/i, "Linode"], [/hetzner/i, "Hetzner"], [/ovh/i, "OVH"],
  [/alibaba|aliyun/i, "阿里云"], [/tencent/i, "腾讯云"], [/huawei/i, "华为云"],
  [/cloudflare/i, "Cloudflare"], [/contabo/i, "Contabo"], [/hostinger/i, "Hostinger"],
  [/ionos/i, "IONOS"], [/scaleway/i, "Scaleway"], [/upcloud/i, "UpCloud"],
  [/kamatera/i, "Kamatera"], [/interserver/i, "InterServer"],
  [/buyvm|frantech/i, "BuyVM"], [/hosthatch/i, "HostHatch"],
  [/servarica/i, "ServaRICA"], [/crunchbits/i, "Crunchbits"],
  [/hosting/i, ""], // generic hosting names are not a brand; handled below
];

export function cleanIp(v) {
  const s = String(v || "").trim().toLowerCase();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split(".").every((x) => Number(x) <= 255)) {
    const [a, b] = s.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224) return "";
    return s;
  }
  if (/^[0-9a-f:]+$/.test(s) && s.includes(":") && !s.startsWith("::1") &&
      !s.startsWith("fe80") && !s.startsWith("fc") && !s.startsWith("fd")) return s;
  return "";
}

export function cleanGeoText(v, max = 48) {
  return String(v || "").replace(/[<>&"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

// Country codes are case-insensitive. "uk" is the common name people type
// for Britain, but the ISO/flag code is "gb" (flagcdn has no uk.png, so
// uk showed a broken "?"). Map common aliases / alpha-3 / names to the
// two-letter code on save and on display, so stored "uk" also fixes itself.
const COUNTRY_ALIASES = {
  uk: "gb", gbr: "gb", eng: "gb", "英国": "gb", "英格兰": "gb", "大不列颠": "gb",
  usa: "us", "美国": "us", chn: "cn", "中国": "cn", hkg: "hk", "香港": "hk",
  twn: "tw", "台湾": "tw", jpn: "jp", "日本": "jp", kor: "kr", "韩国": "kr",
  sgp: "sg", "新加坡": "sg", deu: "de", "德国": "de", fra: "fr", "法国": "fr",
  nld: "nl", "荷兰": "nl", can: "ca", "加拿大": "ca", aus: "au", "澳大利亚": "au",
  ind: "in", "印度": "in", tp: "tl",
};
export function normalizeCountryCode(v) {
  const c = String(v || "").trim().toLowerCase();
  if (COUNTRY_ALIASES[c]) return COUNTRY_ALIASES[c];
  return /^[a-z]{2}$/.test(c) ? c : "";
}

export function normalizeProvider(org, isp) {
  const both = cleanGeoText(`${org || ""} ${isp || ""}`, 120);
  for (const [re, name] of PROVIDER_ALIASES) if (name && re.test(both)) return name;
  // Generic org labels (e.g. "NOC Operator") are not a brand: use ISP.
  let raw = /^(noc|network operations?|operator|unknown)\b/i.test(cleanGeoText(org, 80))
    ? cleanGeoText(isp || org || "", 80) : cleanGeoText(org || isp || "", 80);
  raw = raw.replace(/^AS\d+\s*[-–—:]?\s*/i, "").trim();
  if (/^AS\d+$/i.test(raw)) return "";
  if (!raw) return "";
  const cleaned = raw
    .replace(/\b(llc|inc\.?|ltd\.?|corp\.?|corporation|company|co\.?|gmbh|s\.?a\.?s?\.?|b\.?v\.?|p\.?l\.?c\.?)\b/gi, "")
    .replace(/\b(technologies|technology|solutions|networks|network|systems|hosting|cloud|datacenter|data center|internet services?)\b/gi, "")
    .replace(/[,\s]+$/g, "").replace(/\s+/g, " ").trim();
  return cleanGeoText(cleaned || raw, 32);
}

export function cityZh(cityEn, cityZhRaw) {
  const zh = cleanGeoText(cityZhRaw, 32);
  if (zh && /[\u3400-\u9fff]/.test(zh)) return zh;
  // No Chinese from the source: use the known-city map, else leave empty.
  // Never echo the English city into the Chinese field (that made the
  // card look like the Chinese city had been "translated" to English).
  return CITY_ZH[String(cityEn || "").trim().toLowerCase()] || "";
}

// Reverse of CITY_ZH: hand-typed 伦敦 pairs with London on the pill.
const CITY_EN = {};
for (const [en, zh] of Object.entries(CITY_ZH)) if (!CITY_EN[zh]) CITY_EN[zh] = en.replace(/\b\w/g, (c) => c.toUpperCase());
export function cityEn(cityZhName) {
  const zh = cleanGeoText(cityZhName, 32);
  if (CITY_EN[zh]) return CITY_EN[zh];
  // 伦敦市 / 英国伦敦 typed by hand must still pair with London.
  const bare = zh.replace(/(市|地区|区)$/, "");
  if (CITY_EN[bare]) return CITY_EN[bare];
  let best = "";
  for (const name of Object.keys(CITY_EN)) {
    if (name.length >= 2 && zh.includes(name) && name.length > best.length) best = name;
  }
  return best ? CITY_EN[best] : "";
}

// Effective display values: manual override wins, auto lookup fills the rest.
export function geoView(srv) {
  const g = (srv && typeof srv.ip_geo === "object" && srv.ip_geo) || {};
  const manualZh = cleanGeoText(srv?.region_zh_manual, 32);
  const manualEn = cleanGeoText(srv?.region_en_manual, 48);
  // Cached city_zh may be English from an older lookup; re-derive it so
  // e.g. Slough becomes 斯劳 instead of showing English twice.
  const autoZh = cityZh(g.city_en, g.city_zh);
  const autoEn = cleanGeoText(g.city_en, 48);
  // Region pill is bilingual （伦敦 over London): hand-typed Chinese
  // shows exactly as typed, paired with its English counterpart when
  // the city is known （伦敦->London, even if auto/manual English said
  // Slough, a different place); unknown custom Chinese pairs with the
  // manual/auto English. Hand-typed English pairs with its Chinese
  // counterpart. Only one known -> only that one shows.
  // Real-device root cause (2026-12-31): Alex's London card had the
  // city only in the server NAME （伦敦） and/or typed into the English
  // field, with region_zh_manual empty -- pairing never fired and the
  // pill showed a single line. Normalize swapped fields, and when no
  // manual region is set, a known city in the hand-typed name is the
  // city he filled in: pair it bilingual, overriding auto Slough.
  let zhIn = manualZh, enIn = manualEn;
  if (/[\u3400-\u9fff]/.test(enIn) && cityEn(enIn)) { if (!zhIn) zhIn = enIn; enIn = cityEn(enIn); }
  if (zhIn && !/[\u3400-\u9fff]/.test(zhIn) && cityZh(zhIn, "")) { if (!enIn || /[\u3400-\u9fff]/.test(enIn)) enIn = zhIn; zhIn = cityZh(zhIn, ""); }
  const nameCityZh = (!zhIn && !enIn) ? (() => { const n = cleanGeoText(srv?.name, 48); let best = ""; for (const z of Object.keys(CITY_EN)) if (z.length >= 2 && n.includes(z) && z.length > best.length) best = z; return best; })() : "";
  const regionZh = zhIn || nameCityZh || (enIn ? cityZh(enIn, "") : autoZh);
  const regionEn = (zhIn && cityEn(zhIn)) || (nameCityZh && CITY_EN[nameCityZh]) || enIn || autoEn;
  return {
    provider: cleanGeoText(srv?.provider_manual, 32) || normalizeProvider(g.provider, ""),
    region_zh: regionZh,
    region_en: regionEn,
    provider_auto: normalizeProvider(g.provider, ""),
    region_zh_auto: autoZh,
    region_en_auto: autoEn,
  };
}

export function geoNeedsLookup(srv, nowSec) {
  const ip = cleanIp(srv?.last_ip);
  if (!ip) return false;
  // Fully manual: nothing to look up.
  if (cleanGeoText(srv?.provider_manual, 32) &&
      (cleanGeoText(srv?.region_zh_manual, 32) || cleanGeoText(srv?.region_en_manual, 48))) return false;
  const g = (srv && typeof srv.ip_geo === "object" && srv.ip_geo) || {};
  if (g.ip !== ip) return true;
  const age = nowSec - Number(g.checked_at || 0);
  // A failed lookup must not hide provider/region for an hour/day: the
  // next state view after a minute forces a fresh multi-source lookup.
  // Partial results (provider or city missing) also retry hourly.
  if (!g.ok) return age > 60;
  if (!cleanGeoText(g.provider, 32) || !(cleanGeoText(g.city_zh, 32) || cleanGeoText(g.city_en, 48))) return age > 3600;
  return age > 30 * 86400;
}

async function fetchJson(fetchFn, url) {
  const opts = { headers: { Accept: "application/json" } };
  try { opts.signal = AbortSignal.timeout(3000); } catch { }
  const r = await fetchFn(url, opts);
  if (!r || r.ok === false) throw new Error("ip geo http");
  return typeof r.json === "function" ? await r.json() : null;
}

function geoResult(clean, providerRaw, ispRaw, cityRaw, countryRaw, zhRaw = "") {
  const cityEn = cleanGeoText(cityRaw, 48);
  const zhCity = cityZh(cityEn, zhRaw);
  const provider = normalizeProvider(providerRaw, ispRaw);
  const country = normalizeCountryCode(countryRaw);
  if (!provider && !cityEn && !zhCity) return null;
  return { ip: clean, provider, city_zh: zhCity, city_en: cityEn, country, ok: true };
}

export async function lookupIpGeo(ip, fetchFn = fetch) {
  const clean = cleanIp(ip);
  if (!clean) return null;
  const e = encodeURIComponent(clean);
  // Query every source in parallel and take the first usable answer.
  // Sequential fallbacks let one blocked/slow source (Workers egress is
  // blocked by some free geo APIs) stall or poison the whole lookup.
  const attempts = [
    (async () => {
      const fields = "success,country_code,region,city,connection";
      const base = `https://ipwho.is/${e}?fields=${fields}`;
      const [zh, en] = await Promise.all([
        fetchJson(fetchFn, `${base}&lang=zh-CN`).catch(() => null),
        fetchJson(fetchFn, `${base}&lang=en`).catch(() => null),
      ]);
      const d = en?.success ? en : (zh?.success ? zh : null);
      if (!d) return null;
      return geoResult(clean, d.connection?.org, d.connection?.isp,
        en?.city || zh?.city, d.country_code, zh?.city);
    })(),
    (async () => {
      const j = await fetchJson(fetchFn, `https://ipapi.co/${e}/json/`);
      if (j?.error) return null;
      return geoResult(clean, j?.org || j?.organization, j?.isp, j?.city, j?.country_code || j?.country);
    })(),
    (async () => {
      const j = await fetchJson(fetchFn, `https://api.ip.sb/geoip/${e}`);
      return geoResult(clean, j?.organization || j?.org, j?.isp, j?.city, j?.country_code || j?.country);
    })(),
    (async () => {
      const j = await fetchJson(fetchFn, `https://api.ipapi.is/?q=${e}`);
      return geoResult(clean, j?.company?.name || j?.asn?.org, j?.company?.name,
        j?.location?.city, j?.location?.country_code);
    })(),
    (async () => {
      const j = await fetchJson(fetchFn, `https://ipinfo.io/${e}/json`);
      return geoResult(clean, j?.org, j?.org, j?.city, j?.country);
    })(),
    (async () => {
      const j = await fetchJson(fetchFn, `https://freeipapi.com/api/json/${e}`);
      return geoResult(clean, j?.isp || j?.organization, j?.isp, j?.cityName || j?.city, j?.countryCode);
    })(),
  ];
  const results = await Promise.all(attempts.map((a) => a.catch(() => null)));
  // Prefer a complete answer (provider + city); otherwise any usable one.
  return results.find((r) => r && r.provider && (r.city_en || r.city_zh)) ||
         results.find(Boolean) || null;
}
