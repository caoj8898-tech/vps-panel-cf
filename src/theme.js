// Coherent day/night theme by Beijing time (UTC+8), independent of the
// phone system dark mode: 07:00-18:00 light (custom bg applies, white
// cards, dark text), 18:00-07:00 dark (black bg, dark cards, light text).
// Injected into every page by worker.js pageWithTitle(); the inline script
// sets html[data-theme] before first paint and re-checks every 30s, so an
// open page flips on its own at 07:00 / 18:00 Beijing time. The CSS below
// mirrors every prefers-color-scheme rule in ui.js/settings-ui.js under
// both themes with !important, so system dark mode can never produce a
// mixed light-bg/dark-card state.
// A custom background only applies in light theme, and only if it is
// actually light: a stored dark colour (e.g. deep blue picked earlier)
// must never become the light-theme page background behind white cards.
export function lightBgColor(color) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(String(color || ""));
  if (!m) return "#eef1f4";
  const n = parseInt(m[1], 16);
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = 0.2126 * lin(n >> 16 & 255) + 0.7152 * lin(n >> 8 & 255) + 0.0722 * lin(n & 255);
  return lum > 0.3 ? "#" + m[1].toLowerCase() : "#eef1f4";
}
export function beijingThemeName(nowMs = Date.now()) {
  const hour = new Date(nowMs + 8 * 3600 * 1000).getUTCHours();
  return hour >= 7 && hour < 18 ? "light" : "dark";
}
export const THEME_CSS = `html[data-theme="light"]{color-scheme:light}
html[data-theme="dark"]{color-scheme:dark}
html[data-theme="dark"] body{background:#000 !important}
html[data-theme="light"] body{background:var(--panel-bg) !important;color:#2b3440 !important}
html[data-theme="light"] h1{color:#3a4656 !important}
html[data-theme="light"] h1 small{color:#8a97a5 !important}
html[data-theme="light"] .card{background:#fff !important;border-color:#dde4ea !important;box-shadow:0 4px 24px rgba(0,0,0,.08) !important}
html[data-theme="light"] .name{color:#1f2937 !important}
html[data-theme="light"] .uptime{color:#66788c !important;background:#f2f5f8 !important}
html[data-theme="light"] .osline{color:#54687c !important}
html[data-theme="light"] .archvirt{color:#8a97a5 !important}
html[data-theme="light"] .detsub{color:#54687c !important}
html[data-theme="light"] .row .lab{color:#54687c !important}
html[data-theme="light"] .row .lab b{color:#2b3440 !important}
html[data-theme="light"] .bar{background:#e7edf2 !important}
html[data-theme="light"] .spark{border-top-color:#e3eaf0 !important;border-bottom-color:#e3eaf0 !important}
html[data-theme="light"] .net{color:#54687c !important}
html[data-theme="light"] .net b{color:#2b3440 !important}
html[data-theme="light"] .month{color:#54687c !important}
html[data-theme="light"] .month b{color:#2b3440 !important}
html[data-theme="light"] .tag{color:#5b7186 !important;background:#eef3f7 !important;border-color:#dfe7ee !important}
html[data-theme="light"] .tag.green{color:#1d9e5f !important;background:#e7f7ee !important;border-color:#cdeeda !important}
html[data-theme="light"] .tag.warn{color:#b35c12 !important;background:#fdeeda !important;border-color:#f3d3ac !important}
html[data-theme="light"] .tag.bad{color:#b3352a !important;background:#fdeceb !important;border-color:#f3c1bb !important}
html[data-theme="light"] .pill.good{background:#fdf3e3 !important;color:#9a6a14 !important}
html[data-theme="light"] .pill.mid{background:#fdeeda !important;color:#b35c12 !important}
html[data-theme="light"] .pill.bad{background:#fdeceb !important;color:#b3352a !important}
html[data-theme="light"] .pill.none{background:#eef1f4 !important;color:#8a97a5 !important}
html[data-theme="light"] .lpill.ok{background:#dcf5e8 !important;color:#177245 !important}
html[data-theme="light"] .lpill.mid{background:#fdf3e3 !important;color:#9a6a14 !important}
html[data-theme="light"] .lpill.bad{background:#fdeceb !important;color:#b3352a !important}
html[data-theme="light"] .lpill.none{background:#eef1f4 !important;color:#8a97a5 !important}
html[data-theme="light"] .sla .lab{color:#54687c !important}
html[data-theme="light"] .blocks i.down{background:#e8a09a !important}
html[data-theme="light"] .blocks i.na{background:#edf1f4 !important}
html[data-theme="light"] .sla .pct{color:#1d9e5f !important;background:#e7f7ee !important}
html[data-theme="light"] .off-note{color:#a33 !important}
html[data-theme="light"] .summary span{color:#54687c !important;background:#fff !important;border-color:#dde4ea !important}
html[data-theme="light"] .summary b{color:#2b3440 !important}
html[data-theme="light"] .pairbar{background:#fff7e6 !important;border-color:#f0d9a8 !important;color:#8a6414 !important}
html[data-theme="light"] .pausebar{background:#fff7e6 !important;border-color:#f0d9a8 !important;color:#7a5510 !important}
html[data-theme="light"] .pausebar.fresh{background:#e7f7ee !important;border-color:#bfe6cf !important;color:#14532d !important}
html[data-theme="light"] .pausebar.waiting{background:#e8f1fc !important;border-color:#c3d9f5 !important;color:#1e3a5f !important}
html[data-theme="light"] .pausedtag{background:#fff3cf !important;border-color:#f0d9a8 !important;color:#7a5510 !important}
html[data-theme="light"] .monitorbox{background:#f2f7ff !important;border-color:#bcd3f5 !important}
html[data-theme="light"] .monitordesc{color:#66788c !important}
html[data-theme="light"] .pausedbanner{background:#fff7e6 !important;border-color:#f0d9a8 !important;color:#7a5510 !important}
html[data-theme="light"] .sortbar{background:#dbeafe !important;color:#1e40af !important}
html[data-theme="light"] .sortbtn{color:#3a7cc0 !important;background:#fff !important;border-color:#c9d8e6 !important}
html[data-theme="light"] .gearbtn{color:#3a7cc0 !important;background:#fff !important;border-color:#c9d8e6 !important}
html[data-theme="light"] .sortbtn.done{background:#2563eb !important;color:#fff !important;border-color:#2563eb !important}
html[data-theme="light"] .events{background:#fff !important;border-color:#dde4ea !important}
html[data-theme="light"] .events h2{color:#3a4656 !important}
html[data-theme="light"] .events .ev{color:#54687c !important;border-top-color:#edf1f4 !important}
html[data-theme="light"] .events .et{color:#93a3b1 !important}
html[data-theme="light"] .grip{color:#9fb0c0 !important}
html[data-theme="light"] .throttlebar.limit{background:#fff7e6 !important;color:#b45309 !important}
html[data-theme="light"] .throttlebar.cutoff{background:#fdeceb !important;color:#991b1b !important}
html[data-theme="light"] .throttlebar.held{background:#eef3f7 !important;color:#54687c !important}
html[data-theme="light"] .drop-ph{border-color:#b9c4cf !important;background:rgba(43,52,64,.05) !important}
html[data-theme="light"] .dot.off{background:#c3ccd4 !important}
html[data-theme="light"] body.editing .card.dragging{box-shadow:0 10px 24px rgba(30,50,80,.25) !important}
html[data-theme="light"] .cmpbtn{background:#2563eb !important;border-color:#2563eb !important}
html[data-theme="light"] .backbtn{color:#2563eb !important}
html[data-theme="light"] .viewtitle{color:#1f2937 !important}
html[data-theme="light"] .seg{background:#e7edf2 !important}
html[data-theme="light"] .seg button{color:#54687c !important}
html[data-theme="light"] .seg button.on{background:#fff !important;color:#1f2937 !important;box-shadow:0 1px 3px rgba(30,50,80,.18) !important}
html[data-theme="light"] .switcher button{color:#54687c !important;background:#fff !important;border-color:#dde4ea !important}
html[data-theme="light"] .switcher button.on{color:#1f2937 !important;border-color:#2563eb !important;box-shadow:0 0 0 1px #2563eb inset !important}
html[data-theme="light"] .minitags span{color:#54687c !important;background:#fff !important;border-color:#dde4ea !important}
html[data-theme="light"] .minitags b{color:#2b3440 !important}
html[data-theme="light"] .chartcard{background:#fff !important;border-color:#dde4ea !important;box-shadow:0 1px 3px rgba(30,50,80,.05) !important}
html[data-theme="light"] .resgroup{background:#f4f8fc !important;border-color:#c9d8e6 !important}
html[data-theme="light"] .resgroup>.reshead{background:#e3edf7 !important;border-bottom-color:#b9cfe2 !important}
html[data-theme="light"] .ressrv{border-bottom-color:#c9d8e6 !important}
html[data-theme="light"] .charthead .t{color:#1f2937 !important}
html[data-theme="light"] .charthead .note{color:#8a97a5 !important}
html[data-theme="light"] .charthead .peak{color:#54687c !important}
html[data-theme="light"] .charthead .peak b{color:#2b3440 !important}
html[data-theme="light"] .legend{color:#54687c !important}
html[data-theme="light"] .legend b{color:#2b3440 !important}
html[data-theme="light"] .empty{color:#8a97a5 !important}
html[data-theme="light"] .ranktable th{color:#8a97a5 !important;border-bottom-color:#e7edf2 !important}
html[data-theme="light"] .ranktable td{color:#2b3440 !important;border-bottom-color:#edf1f4 !important}
html[data-theme="light"] .ranktag.best{color:#1d9e5f !important;background:#e7f7ee !important}
html[data-theme="light"] .ranktag.worst{color:#b3352a !important;background:#fdeceb !important}
html[data-theme="light"] .rcoupon{color:#248a3d !important;border-color:rgba(36,138,61,.6) !important}
html[data-theme="light"] .cmpnote{color:#8a97a5 !important}
html[data-theme="light"] .sheet{background:#f2f2f7 !important}
html[data-theme="light"] .sheethandle{background:#c7c7cc !important}
html[data-theme="light"] .sheettitle{color:#1f2937 !important}
html[data-theme="light"] .sheetsearch{background:#e3e3e8 !important}
html[data-theme="light"] .sheetsearch input{background:transparent !important;border:0 !important;color:#1f2937 !important}
html[data-theme="light"] .sheetlist{background:#fff !important}
html[data-theme="light"] .sheetrow{border-bottom-color:#e5e5ea !important}
html[data-theme="light"] .sheetrow .sn{color:#1f2937 !important}
html[data-theme="light"] .sheetdone:disabled{background:#c7c7cc !important;color:#fff !important}
html[data-theme="light"] input{background:#fff !important;border-color:#d5dae0 !important;color:#2b3440 !important}
html[data-theme="light"] select{background:#fff !important;border-color:#d5dae0 !important;color:#2b3440 !important}
html[data-theme="light"] textarea{background:#fff !important;border-color:#d5dae0 !important;color:#2b3440 !important}
html[data-theme="light"] label{color:#666 !important}
html[data-theme="light"] button.ghost{background:#fff !important}
html[data-theme="light"] .datebtn{background:#fff !important;border-color:#d5dae0 !important;color:#2b3440 !important}
html[data-theme="light"] .datebtn.empty{color:#a7b0ba !important}
html[data-theme="light"] .datesheet{background:#fff !important;color:#2b3440 !important}
html[data-theme="light"] .datehandle{background:#c7c7cc !important}
html[data-theme="light"] .datesub{color:#8a97a5 !important}
html[data-theme="light"] .dateweek span{color:#8a97a5 !important}
html[data-theme="light"] .dateday{color:#2b3440 !important}
html[data-theme="light"] .dateday.today{color:#2563eb !important}
html[data-theme="light"] .dateday.sel{background:#2563eb !important;color:#fff !important}
html[data-theme="light"] .srv{border-color:#e3eaf0 !important}
html[data-theme="light"] .err{color:#d33 !important}
html[data-theme="light"] .tip{color:#999 !important}
html[data-theme="light"] #install_card{background:#f2f7ff !important;border-color:#bcd3f5 !important}
html[data-theme="dark"] body{background:#000 !important;color:#e5e5ea !important}
html[data-theme="dark"] h1{color:#fff !important}
html[data-theme="dark"] h1 small{color:#8e8e93 !important}
html[data-theme="dark"] .card{background:#1c1c1e !important;border-color:#38383a !important;box-shadow:none !important}
html[data-theme="dark"] .name{color:#fff !important}
html[data-theme="dark"] .uptime{color:#8e8e93 !important;background:#2c2c2e !important}
html[data-theme="dark"] .osline{color:#aeaeb2 !important}
html[data-theme="dark"] .archvirt{color:#8e8e93 !important}
html[data-theme="dark"] .detsub{color:#aeaeb2 !important}
html[data-theme="dark"] .row .lab{color:#aeaeb2 !important}
html[data-theme="dark"] .row .lab b{color:#fff !important}
html[data-theme="dark"] .bar{background:#3a3a3c !important}
html[data-theme="dark"] .spark{border-top-color:#2c2c2e !important;border-bottom-color:#2c2c2e !important}
html[data-theme="dark"] .net{color:#aeaeb2 !important}
html[data-theme="dark"] .net b{color:#fff !important}
html[data-theme="dark"] .month{color:#aeaeb2 !important}
html[data-theme="dark"] .month b{color:#fff !important}
html[data-theme="dark"] .tag{color:#aeaeb2 !important;background:#2c2c2e !important;border-color:#38383a !important}
html[data-theme="dark"] .tag.green{color:#4ade80 !important;background:#1c3a26 !important;border-color:#2a5238 !important}
html[data-theme="dark"] .tag.warn{color:#f0b429 !important;background:#33270f !important;border-color:#5a4517 !important}
html[data-theme="dark"] .tag.bad{color:#ff8a80 !important;background:#3d1f1c !important;border-color:#5c2b26 !important}
html[data-theme="dark"] .pill.good{background:#33270f !important;color:#e5a83d !important}
html[data-theme="dark"] .pill.mid{background:#3a2313 !important;color:#e07b39 !important}
html[data-theme="dark"] .pill.bad{background:#3d1f1c !important;color:#ff8a80 !important}
html[data-theme="dark"] .pill.none{background:#2c2c2e !important;color:#8e8e93 !important}
html[data-theme="dark"] .lpill.ok{background:#123d2a !important;color:#7ddba8 !important}
html[data-theme="dark"] .lpill.mid{background:#33270f !important;color:#e5a83d !important}
html[data-theme="dark"] .lpill.bad{background:#3d1f1c !important;color:#ff8a80 !important}
html[data-theme="dark"] .lpill.none{background:#2c2c2e !important;color:#8e8e93 !important}
html[data-theme="dark"] .sla .lab{color:#aeaeb2 !important}
html[data-theme="dark"] .blocks i.down{background:#7a3a34 !important}
html[data-theme="dark"] .blocks i.na{background:#2c2c2e !important}
html[data-theme="dark"] .sla .pct{color:#4ade80 !important;background:#1c3a26 !important}
html[data-theme="dark"] .off-note{color:#ff8a80 !important}
html[data-theme="dark"] .summary span{color:#aeaeb2 !important;background:#1c1c1e !important;border-color:#38383a !important}
html[data-theme="dark"] .summary b{color:#fff !important}
html[data-theme="dark"] .pairbar{background:#33270f !important;border-color:#5a4517 !important;color:#e5a83d !important}
html[data-theme="dark"] .pausebar{background:#33270f !important;border-color:#5a4517 !important;color:#e5a83d !important}
html[data-theme="dark"] .pausebar.fresh{background:#123d2a !important;border-color:#2a5238 !important;color:#7ddba8 !important}
html[data-theme="dark"] .pausebar.waiting{background:#12294d !important;border-color:#2c4a7a !important;color:#7fb3ff !important}
html[data-theme="dark"] .pausedtag{background:#33270f !important;border-color:#5a4517 !important;color:#e5a83d !important}
html[data-theme="dark"] .monitorbox{background:#16233a !important;border-color:#2c4a7c !important}
html[data-theme="dark"] .monitordesc{color:#aeaeb2 !important}
html[data-theme="dark"] .pausedbanner{background:#33270f !important;border-color:#5a4517 !important;color:#e5a83d !important}
html[data-theme="dark"] .sortbar{background:#12294d !important;color:#7fb3ff !important}
html[data-theme="dark"] .sortbtn{color:#5ac8fa !important;background:#1c1c1e !important;border-color:#38383a !important}
html[data-theme="dark"] .gearbtn{color:#5ac8fa !important;background:#1c1c1e !important;border-color:#38383a !important}
html[data-theme="dark"] .sortbtn.done{background:#0a84ff !important;color:#fff !important;border-color:#0a84ff !important}
html[data-theme="dark"] .events{background:#1c1c1e !important;border-color:#38383a !important}
html[data-theme="dark"] .events h2{color:#e5e5ea !important}
html[data-theme="dark"] .events .ev{color:#aeaeb2 !important;border-top-color:#2c2c2e !important}
html[data-theme="dark"] .events .et{color:#8e8e93 !important}
html[data-theme="dark"] .grip{color:#636366 !important}
html[data-theme="dark"] .throttlebar.limit{background:#33270f !important;color:#e5a83d !important}
html[data-theme="dark"] .throttlebar.cutoff{background:#3d1f1c !important;color:#ff8a80 !important}
html[data-theme="dark"] .throttlebar.held{background:#2c2c2e !important;color:#aeaeb2 !important}
html[data-theme="dark"] .drop-ph{border-color:#48484a !important;background:rgba(255,255,255,.05) !important}
html[data-theme="dark"] .dot.off{background:#48484a !important}
html[data-theme="dark"] body.editing .card.dragging{box-shadow:0 10px 24px rgba(0,0,0,.6) !important}
html[data-theme="dark"] .cmpbtn{background:#0a84ff !important;border-color:#0a84ff !important}
html[data-theme="dark"] .backbtn{color:#5ac8fa !important}
html[data-theme="dark"] .viewtitle{color:#fff !important}
html[data-theme="dark"] .seg{background:#2c2c2e !important}
html[data-theme="dark"] .seg button{color:#aeaeb2 !important}
html[data-theme="dark"] .seg button.on{background:#48484a !important;color:#fff !important;box-shadow:none !important}
html[data-theme="dark"] .switcher button{color:#aeaeb2 !important;background:#1c1c1e !important;border-color:#38383a !important}
html[data-theme="dark"] .switcher button.on{color:#fff !important;border-color:#0a84ff !important;box-shadow:0 0 0 1px #0a84ff inset !important}
html[data-theme="dark"] .minitags span{color:#aeaeb2 !important;background:#1c1c1e !important;border-color:#38383a !important}
html[data-theme="dark"] .minitags b{color:#fff !important}
html[data-theme="dark"] .chartcard{background:#1c1c1e !important;border-color:#38383a !important;box-shadow:none !important}
html[data-theme="dark"] .resgroup{background:#24272c !important;border-color:#454b54 !important}
html[data-theme="dark"] .resgroup>.reshead{background:#2e343c !important;border-bottom-color:#55606c !important}
html[data-theme="dark"] .ressrv{border-bottom-color:#454b54 !important}
html[data-theme="dark"] .charthead .t{color:#fff !important}
html[data-theme="dark"] .charthead .note{color:#8e8e93 !important}
html[data-theme="dark"] .charthead .peak{color:#aeaeb2 !important}
html[data-theme="dark"] .charthead .peak b{color:#fff !important}
html[data-theme="dark"] .legend{color:#aeaeb2 !important}
html[data-theme="dark"] .legend b{color:#fff !important}
html[data-theme="dark"] .empty{color:#8e8e93 !important}
html[data-theme="dark"] .ranktable th{color:#8e8e93 !important;border-bottom-color:#38383a !important}
html[data-theme="dark"] .ranktable td{color:#e5e5ea !important;border-bottom-color:#2c2c2e !important}
html[data-theme="dark"] .ranktag.best{color:#4ade80 !important;background:#1c3a26 !important}
html[data-theme="dark"] .ranktag.worst{color:#ff8a80 !important;background:#3d1f1c !important}
html[data-theme="dark"] .rcoupon{color:#4ade80 !important;border-color:rgba(74,222,128,.55) !important}
html[data-theme="dark"] .cmpnote{color:#8e8e93 !important}
html[data-theme="dark"] .sheet{background:#1c1c1e !important}
html[data-theme="dark"] .sheethandle{background:#48484a !important}
html[data-theme="dark"] .sheettitle{color:#fff !important}
html[data-theme="dark"] .sheetsearch{background:#2c2c2e !important}
html[data-theme="dark"] .sheetsearch input{background:transparent !important;border:0 !important;color:#fff !important}
html[data-theme="dark"] .sheetlist{background:#2c2c2e !important}
html[data-theme="dark"] .sheetrow{border-bottom-color:#38383a !important}
html[data-theme="dark"] .sheetrow .sn{color:#fff !important}
html[data-theme="dark"] .sheetdone:disabled{background:#48484a !important;color:#8e8e93 !important}
html[data-theme="dark"] #install_card{background:#16233a !important;border-color:#2c4a7c !important}
html[data-theme="dark"] input{background:#2c2c2e !important;border-color:#38383a !important;color:#fff !important}
html[data-theme="dark"] select{background:#2c2c2e !important;border-color:#38383a !important;color:#fff !important}
html[data-theme="dark"] textarea{background:#2c2c2e !important;border-color:#38383a !important;color:#fff !important}
html[data-theme="dark"] label{color:#aeaeb2 !important}
html[data-theme="dark"] button.ghost{background:#1c1c1e !important}
html[data-theme="dark"] .datebtn{background:#2c2c2e !important;border-color:#38383a !important;color:#fff !important}
html[data-theme="dark"] .datebtn.empty{color:#8e8e93 !important}
html[data-theme="dark"] .datesheet{background:#1c1c1e !important;color:#e5e5ea !important}
html[data-theme="dark"] .datehandle{background:#48484a !important}
html[data-theme="dark"] .datesub{color:#8e8e93 !important}
html[data-theme="dark"] .dateweek span{color:#8e8e93 !important}
html[data-theme="dark"] .dateday{color:#e5e5ea !important}
html[data-theme="dark"] .dateday.today{color:#0a84ff !important;box-shadow:inset 0 0 0 2px #0a84ff !important}
html[data-theme="dark"] .dateday.sel{background:#0a84ff !important;color:#fff !important}
html[data-theme="dark"] .datecancel{color:#0a84ff !important}
html[data-theme="dark"] .datenav button{color:#0a84ff !important}
html[data-theme="dark"] .datemonth:after{color:#0a84ff !important}
html[data-theme="dark"] .srv{border-color:#38383a !important}
html[data-theme="dark"] .err{color:#ff8a80 !important}
html[data-theme="dark"] .tip{color:#8e8e93 !important}
`;
export function themeSnippet(rawBgColor) {
  const bgColor = lightBgColor(rawBgColor);
  // Manual override (settings 深色模式 switch) is temporary: stored with an
  // expiry at the next 07:00/18:00 Beijing boundary, when the schedule
  // takes over again automatically.
  return "<style>:root{--panel-bg:" + bgColor + "}" + THEME_CSS + "</style>" +
    "<script>(function(){var KEY='panel-theme-manual';" +
    "function sched(){var h=new Date(Date.now()+288e5).getUTCHours();return (h>=7&&h<18)?'light':'dark';}" +
    "function nextBoundary(){var bj=new Date(Date.now()+288e5);var y=bj.getUTCFullYear(),mo=bj.getUTCMonth(),d=bj.getUTCDate(),h=bj.getUTCHours();" +
    "var t=h<7?Date.UTC(y,mo,d,7):h<18?Date.UTC(y,mo,d,18):Date.UTC(y,mo,d+1,7);return t-288e5;}" +
    "function manual(){try{var v=JSON.parse(localStorage.getItem(KEY)||'null');" +
    "if(v&&(v.t==='light'||v.t==='dark')&&Date.now()<v.until)return v.t;" +
    "if(v)localStorage.removeItem(KEY);}catch(e){}return null;}" +
    "function apply(){var t=manual()||sched();var el=document.documentElement;" +
    "if(el.getAttribute('data-theme')!==t){el.setAttribute('data-theme',t);" +
    "var m=document.querySelector('meta[name=theme-color]');" +
    "if(m)m.setAttribute('content',t==='dark'?'#000000':'" + bgColor + "');}" +
    "var sw=document.getElementById('theme_dark');if(sw)sw.checked=(t==='dark');" +
    "var st=document.getElementById('st_theme_dark');if(st)st.textContent=(t==='dark'?'开启':'关闭');}" +
    "window.__setManualTheme=function(t){try{localStorage.setItem(KEY,JSON.stringify({t:t,until:nextBoundary()}));}catch(e){}apply();};" +
    "apply();setInterval(apply,30000);})();</" + "script>";
}
