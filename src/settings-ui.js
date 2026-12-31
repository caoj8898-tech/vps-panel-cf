// Settings page: replaces the old setup.sh menu. Apple classic switches
// (pill track, draggable knob with pointer capture, green #30d158 when on).
export const SETTINGS_HTML = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="__APP_NAME__">
<meta name="application-name" content="__APP_NAME__">
<meta name="theme-color" content="#eef1f4">
<link rel="manifest" href="/manifest.webmanifest?v=__VERSION__">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=__VERSION__">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=__VERSION__">
<link rel="icon" href="/favicon.ico?v=__VERSION__">
<title>__SITE_TITLE__</title>
<style>
*{box-sizing:border-box}body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:__BG_COLOR__;color:#2b3440;margin:0;padding:18px}
.wrap{max-width:980px;margin:0 auto}h1{font-size:18px}h2{font-size:15px;margin:0 0 10px}
.card{background:#fff;border:1px solid #dde4ea;border-radius:14px;padding:16px;margin:0 0 14px}
label{display:block;font-size:12.5px;color:#54687c;margin:10px 0 4px}
input,select,textarea{width:100%;padding:9px;border:1px solid #d5dae0;border-radius:9px;font-size:15px;background:#fff;color:#2b3440}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0 14px}
.quotarow{grid-column:1/-1}.quotapair{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.quotahint{display:block;margin-top:5px;line-height:1.5}
button{border:0;border-radius:9px;background:#2563eb;color:#fff;font-size:14px;padding:9px 16px;cursor:pointer;margin:12px 8px 0 0}
button.ghost{background:#fff;color:#2563eb;border:1px solid #c9d8e6}button.danger{background:#dc2626}
a{color:#2563eb;text-decoration:none}.backbtn{font-size:20px;font-weight:400;padding:8px 6px 8px 2px;white-space:nowrap}.row{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:8px 0;border-top:1px dashed #edf1f4}
.msg{font-size:13px;color:#1d9e5f;min-height:18px}.err{color:#d33}
#toast{position:fixed;left:50%;bottom:calc(28px + env(safe-area-inset-bottom));transform:translateX(-50%) translateY(16px);background:rgba(28,32,38,.94);color:#fff;font-size:14px;line-height:1.45;padding:11px 18px;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.28);opacity:0;pointer-events:none;transition:.25s;z-index:99;max-width:min(88vw,520px);text-align:center}
#toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
#toast.err{background:rgba(190,30,30,.95)}
.swstate{color:#8a97a5;font-size:13px;margin-left:auto}.swrow .switch{margin-left:8px}.switch{position:relative;width:51px;height:31px;flex:none;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}
.switch.dragging .knob,.switch.dragging .track{transition:none}
.switch input{opacity:0;width:0;height:0;position:absolute}
.switch .track{position:absolute;inset:0;background:#e9e9ea;border-radius:999px;transition:.2s}
.switch .knob{position:absolute;top:2px;left:2px;width:27px;height:27px;background:#fff;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:.2s}
.switch input:checked ~ .track{background:#30d158}
.switch input:checked ~ .knob{transform:translateX(20px)}
.swrow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px dashed #edf1f4;font-size:14px}
.srv{border:1px solid #e3eaf0;border-radius:12px;padding:12px;margin:10px 0}
.srv summary{cursor:pointer;font-weight:700}
@media(max-width:1023px){
.srvform .grid{grid-template-columns:repeat(6,minmax(0,1fr));gap:2px 10px}
.srvform .grid>div{display:flex;flex-direction:column;justify-content:flex-end;min-width:0}
.srvform .m2{grid-column:span 2}.srvform .m3{grid-column:span 3}.srvform .m4{grid-column:span 4}.srvform .m6{grid-column:span 6}
.srvform label{margin:8px 0 4px;line-height:1.35}
.srvform input,.srvform select{min-width:0;max-width:100%;padding:9px 8px}
.srvform .datebtn{font-size:14.5px;padding:9px 6px;min-height:41px}
.srvform .quotapair{gap:0 10px}
.srvgroup{display:flex;align-items:center;gap:12px;grid-column:1/-1;color:#2563eb;font-size:13px;font-weight:700;margin:14px 0 2px}
.srvform .grid>.srvgroup{flex-direction:row;justify-content:flex-start}
.srvform .grid>.srvgroup:first-child{margin-top:4px}
.srvgroup:after{content:"";flex:1;border-top:1px solid #e3eaf0}
.srvbtns{display:flex;gap:6px}
.srvbtns button{flex:1;margin:12px 0 0;padding:9px 4px;font-size:13.5px;white-space:nowrap}
html[data-theme="dark"] .srvgroup:after{border-top-color:#38383a}
}
@media(min-width:1024px){
.srvform{background:#f8fafc;padding:16px 18px}
.srvform .grid{grid-template-columns:repeat(12,1fr);gap:4px 14px}
.srvform label{margin:8px 0 4px;white-space:nowrap}
.srvform .c2{grid-column:span 2}.srvform .c4{grid-column:span 4}.srvform .c6{grid-column:span 6}
.srvgroup{display:flex;align-items:center;gap:12px;grid-column:1/-1;color:#2563eb;font-size:13px;font-weight:700;margin:14px 0 2px}
.srvform .grid>.srvgroup:first-child{margin-top:4px}
.srvgroup:after{content:"";flex:1;border-top:1px solid #e3eaf0}
.srvswitches{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0 10px}
.srvswitches .swrow{border:1px solid #e3eaf0;border-radius:10px;background:#fff;padding:10px 14px}
html[data-theme="dark"] .srvform{background:#232325}
html[data-theme="dark"] .srvgroup:after{border-top-color:#38383a}
html[data-theme="dark"] .srvswitches .swrow{background:#1c1c1e;border-color:#38383a}
}
small{color:#8a97a5}code{word-break:break-all}
.cgtitle{font-size:13px;font-weight:700;color:#2563eb;margin:16px 0 2px}
.cgrow{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px dashed #edf1f4}
.cgrow input{flex:1;min-width:0}
.cgrow button{margin:0;padding:8px 12px;font-size:13.5px;white-space:nowrap}
.addgroup{display:block;width:100%;margin:12px 0 0;padding:13px;background:transparent;color:#2563eb;border:1.5px dashed #b9cfe8;border-radius:12px;font-size:15px;font-weight:600}
.groupsearch{display:flex;align-items:center;gap:7px;background:#e9e9ee;border-radius:999px;padding:8px 14px;margin:4px 0 10px;color:#8a97a5}
.groupsearch input{flex:1;border:0;background:transparent;padding:0;font-size:15px;outline:none;min-width:0}
.grouprow{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:13px 2px;background:transparent;color:inherit;border-bottom:1px solid #e5e5ea;border-radius:0;font-size:15px;text-align:left}
.grouprow .gname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.grouprow .gcheck{color:#2563eb;font-weight:800;font-size:17px;width:22px;text-align:center;flex:none}
.groupdone{width:100%;margin:14px 0 0;padding:13px;font-size:15px;font-weight:700;border-radius:12px}
html[data-theme="dark"] .cgrow{border-top-color:#38383a}
html[data-theme="dark"] .addgroup{border-color:#3a4a63}
html[data-theme="dark"] .groupsearch{background:#2c2c2e}
html[data-theme="dark"] .grouprow{border-bottom-color:#38383a}
.seg{display:flex;background:#eef1f4;border-radius:12px;padding:3px;margin:10px 0}
.seg button{flex:1;margin:0;background:transparent;color:#2b3440;border-radius:9px;padding:9px 4px;font-size:15px}
.seg button.on{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.14);font-weight:700}
.qnum{font-size:44px;font-weight:800;line-height:1.1}.qnum small{font-size:16px;font-weight:400}
.qnum.grey{color:#a7b0ba}
input[type=range]{-webkit-appearance:none;appearance:none;height:6px;border-radius:3px;background:linear-gradient(to right,#7ee2a0 var(--fill,31%),#e3e8ee var(--fill,31%));padding:0;border:0}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:34px;height:24px;border-radius:12px;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.25);cursor:pointer}
input[type=range]:disabled{opacity:.55}
.qticks{display:flex;justify-content:space-between;color:#a7b0ba;font-size:13px;margin:2px 2px 6px}
.qrow{display:flex;justify-content:space-between;gap:12px;padding:9px 0;font-size:15px}
.qrow b{white-space:nowrap}
.monitorbox{border:1px solid #bcd3f5;background:#f2f7ff;border-radius:12px;padding:14px;margin:0 0 12px}
.monitorhead{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.monitortitle{font-size:16px;font-weight:700}.monitordesc{font-size:13px;color:#66788c;line-height:1.55;margin-top:4px}
.monitorstate{font-size:13px;color:#8a97a5;text-align:right;margin-top:5px}
.pausedbanner{display:none;border:1px solid #f0d9a8;background:#fff7e6;color:#7a5510;border-radius:12px;padding:12px 14px;margin:0 0 12px;line-height:1.6;font-size:14px}
.pausedbanner.show{display:block}
#q_controls.paused{opacity:.45}
.pw{position:relative}.pw input{padding-right:46px}.pw .eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:38px;height:34px;margin:0;padding:0;background:transparent;color:#8a97a5;display:flex;align-items:center;justify-content:center;border-radius:8px}.pw .eye svg{width:22px;height:22px}.pw .eye.on{color:#2563eb}.pw .eye .slash{display:block}.pw .eye.on .slash{display:none}
.domrow{border-top:1px dashed #edf1f4;padding:12px 0}
.domhead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.domhead b{font-size:15px;word-break:break-all}
.dommeta{font-size:12.5px;color:#8a97a5;line-height:1.55;margin-top:5px}
.domdates{display:flex;align-items:center;gap:6px;margin-top:7px}
.domdates .datebtn{flex:1;min-width:0;padding:7px 6px;font-size:13.5px;min-height:36px}
.domdates span{color:#8a97a5;flex:none}
.domdates label{margin:0;flex:none;font-size:12.5px}
.domrow>button{margin-top:8px;padding:7px 13px;font-size:13.5px}
button:disabled{background:#e9e9ea;color:#a7b0ba;cursor:not-allowed}
.datebtn{width:100%;margin:0;background:#fff;color:#2b3440;border:1px solid #d5dae0;border-radius:9px;padding:9px;font-size:15px;text-align:center;min-height:41px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.datebtn.empty{color:#a7b0ba}
.datewrap{display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:130;align-items:flex-end;justify-content:center}
.datewrap.show{display:flex}
.datesheet{background:#fff;color:#2b3440;width:100%;max-width:520px;border-radius:20px 20px 0 0;padding:10px 18px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -8px 36px rgba(0,0,0,.28);max-height:92vh;overflow:auto}
.datehandle{width:42px;height:5px;border-radius:999px;background:#c7c7cc;margin:2px auto 12px;touch-action:none}
.datehead{display:flex;align-items:center;justify-content:space-between;gap:12px}
.datehead h3{margin:0;font-size:17px}
.datecancel{margin:0;padding:6px 2px;background:transparent;color:#2563eb;font-size:15px}
.datesub{color:#8a97a5;font-size:12.5px;line-height:1.55;margin:6px 0 10px}
.datemonthrow{display:flex;align-items:center;justify-content:space-between;gap:10px}
.datemonth{margin:0;padding:6px 2px;background:transparent;color:inherit;font-size:20px;font-weight:700}
.datemonth:after{content:" ›";color:#2563eb;font-weight:400}
.datenav{display:flex;gap:4px}
.datenav button{margin:0;width:40px;height:40px;padding:0;background:transparent;color:#2563eb;font-size:30px;line-height:1}
.datejump{display:none;gap:10px;margin:8px 0 4px}
.datejump.show{display:flex}
.datejump select{flex:1}
.dateweek,.dategrid{display:grid;grid-template-columns:repeat(7,1fr)}
.dateweek span{text-align:center;color:#8a97a5;font-size:12.5px;padding:8px 0 4px}
.dateday{margin:2px;padding:0;height:44px;background:transparent;color:inherit;border-radius:50%;font-size:16px}
.dateday.today{box-shadow:inset 0 0 0 2px #2563eb;color:#2563eb;font-weight:700}
.dateday.sel{background:#2563eb;color:#fff;font-weight:700}
.dateday.sel.today{box-shadow:inset 0 0 0 2px #2563eb}
.datefoot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}
.datefoot button{margin:0}
.datefoot small{text-align:right;line-height:1.5}
@media(min-width:1024px){.datewrap{align-items:center;padding:20px}.datesheet{border-radius:20px;max-width:460px;padding:18px}.datehandle{display:none}}

.modalwrap{display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:120;align-items:center;justify-content:center;padding:20px}
.modalwrap.show{display:flex}
.modal{background:#fff;color:#2b3440;border-radius:16px;padding:20px 18px;max-width:360px;width:100%;text-align:center;box-shadow:0 12px 36px rgba(0,0,0,.3)}
.modal h3{margin:0 0 10px;font-size:16px}
.modal p{font-size:13.5px;color:#66788c;line-height:1.7;margin:0}
.modal .mbtns{display:flex;gap:10px;margin-top:16px}
.modal .mbtns button{flex:1;margin:0}
@media(prefers-color-scheme:dark){.modal{background:#1c1c1e;color:#e5e5ea}.modal p{color:#aeaeb2}button:disabled{background:#2c2c2e}}
@media(prefers-color-scheme:dark){#install_card{background:#16233a!important;border-color:#2c4a7c!important}body{background:#000;color:#e5e5ea}.card{background:#1c1c1e;border-color:#38383a}input,select,textarea{background:#2c2c2e;border-color:#38383a;color:#fff}label{color:#aeaeb2}button.ghost{background:#1c1c1e}.srv{border-color:#38383a}}
</style></head><body__BG_STYLE__><div class="wrap">
<h1><a class="backbtn" href="/">‹ 返回</a> 设置</h1><div class="msg" id="msg"></div><div id="toast" role="status"></div>

<div class="card"><h2>待绑定的 Agent</h2><div id="pairing">加载中…</div>
<small>批准时只能绑到已有服务器；没有档案先在下面「新建服务器」建档，再回来批准。申请 30 分钟没批准会自动过期（Agent 会重新申请）。批准前核对主机名和 IP 是不是你刚装的那台。</small></div>

<div class="card"><h2>服务器</h2><div id="servers">加载中…</div>
<details class="srv"><summary>新建服务器（建档）</summary>
<div class="grid">
<div><label>ID（英文/数字/-/_，建好后也能改；同账号多台填同一个 ID，靠名称区分）</label><input id="n_id" placeholder="Oracle"></div>
<div><label>名称（同 ID 多台靠名称区分，如圣何塞01、圣何塞02）</label><input id="n_name" placeholder="圣何塞02"></div>
<div><label>国家代码（两位，如 us；英国 uk/gb 都行）</label><input id="n_country" maxlength="16"></div>
<div><label>月流量上限 GB（商家口径，2TB 填 2048，10TB 填 10240，0=不限）</label><input id="n_quota" type="number" step="any" value="0"></div>
<div><label>计费方式</label><select id="n_mode"><option value="tx">仅出站 (Tx)</option><option value="rx">仅入站 (Rx)</option><option value="both">双向</option><option value="max">双向取大</option></select></div>
<div><label>每月重置日（1-28）</label><input id="n_reset" type="number" min="1" max="28" value="1"></div>
<div><label>重置时区</label><select id="n_tz"><option value="local">北京时间</option><option value="utc">UTC</option></select></div>
<div><label>到期日（可空）</label><input type="hidden" id="n_expire" value=""><button type="button" class="datebtn empty" data-date-for="n_expire" data-date-title="到期日" aria-label="到期日" onclick="openDatePicker(this)">未设置</button></div>
</div><button onclick="createServer()">新建服务器</button></details>
<div id="install_card" style="display:none;border:1px solid #bcd3f5;background:#f2f7ff;border-radius:12px;padding:14px;margin:12px 0">
<h2 id="install_title">安装 Agent</h2>
<small>在新机器上用 root 粘贴运行这一行（面板地址已自动填好，没有 Token）：</small>
<div style="display:flex;gap:8px;align-items:stretch;margin-top:8px">
<code id="install_cmd" style="flex:1;background:#0f172a;color:#e2e8f0;border-radius:9px;padding:11px 12px;font-size:13px;line-height:1.5;word-break:break-all"></code>
<button id="install_copy" style="margin:0;flex:none" onclick="copyInstall()">复制</button></div>
<small id="install_wait">装完后回到本页最上面「待绑定的 Agent」，核对主机名和 IP 是刚装的那台，选档案批准绑定，约 1 分钟上线。申请 30 分钟没批准会自动过期，Agent 会重新申请。</small>
</div>
<small>排序：在首页点「排序」拖动卡片即可，松手自动保存。</small></div>

<div class="card"><h2>额度与数据密度</h2>
<div class="monitorbox"><div class="monitorhead"><div><div class="monitortitle">监控总开关</div>
<div class="monitordesc">关掉后暂停上报和告警，Agent 每 5 分钟只探一次，请求次数让给别的项目；机器和数据都保留，随时打开继续。</div></div>
<div><label class="switch"><input type="checkbox" id="monitor_on" checked onchange="toggleMonitor(this)"><span class="track"></span><span class="knob"></span></label>
<div class="monitorstate" id="monitor_state">开启中</div></div></div></div>
<div class="pausedbanner" id="monitor_paused_banner"></div>
<div id="q_controls">
<div>服务器台数（自动 = 面板自己数；手动 = 拖滑条定台数）</div>
<div class="seg" id="q_count_seg"><button id="q_auto" onclick="setQuotaCountMode('auto')">自动</button><button id="q_manual" onclick="setQuotaCountMode('manual')">手动滑条</button></div>
<div class="qnum" id="q_num">10 <small>台</small></div>
<input type="range" id="q_slider" min="1" max="30" step="1" value="10" oninput="quotaSlider(this.value)">
<div class="qticks"><span>1</span><span>5</span><span>10</span><span>15</span><span>20</span><span>25</span><span>30</span></div>
<div class="qrow"><span>当前实际台数</span><b id="q_actual">- 台</b></div>
<div class="qrow"><span>按多少台算密度</span><b id="q_effective">-</b></div>
<div class="qrow"><span>历史数据密度</span><b id="q_hist">-</b></div>
<div class="qrow"><span>首页刷新</span><b id="q_home">-</b></div>
<div class="qrow"><span>详情 / 对比重算</span><b id="q_detail">-</b></div>
<div class="qrow"><span>上报频率</span><b>每分钟一次（不变）</b></div>
<div style="margin-top:8px">密度模式</div>
<div class="seg" id="q_mode_seg"><button id="q_mode_fine" onclick="setQuotaMode('fine')">精细</button><button id="q_mode_balanced" onclick="setQuotaMode('balanced')">均衡</button><button id="q_mode_save" onclick="setQuotaMode('save')">省额度</button></div>
<div class="qrow"><span>预计每天请求</span><b id="q_est_req">-</b></div>
<div class="qrow"><span>预计每天读行</span><b id="q_est_read">-</b></div>
<div class="qrow"><span>预计每天写行</span><b id="q_est_write">-</b></div>
<div class="qrow"><span>今日全账号用量</span><b id="q_usage">未校准</b></div>
<div class="qrow"><span>上次用量检查</span><b id="q_usage_at">-</b></div>
<button onclick="saveQuota()">保存额度设置</button>
<div class="msg" id="quota_msg"></div>
<small>不管怎么选，后台都会把密度压在免费额度内（给账号里其他项目留了余量）；手动台数比实际少时按实际台数算，不会超。预计按首页每天看 4 小时、详情/对比看 1 小时估算。</small></div></div>

<div class="card"><h2>外观</h2><div class="grid">
<div><label>面板标题</label><input id="s_title"></div>
<div id="s_gl_oracle_wrap" style="display:none"><label>首页分组名 · 甲骨文组</label><input id="s_gl_oracle" maxlength="32" placeholder="甲骨文 Oracle"></div>
<div id="s_gl_aws_wrap" style="display:none"><label>首页分组名 · AWS 组</label><input id="s_gl_aws" maxlength="32" placeholder="AWS"></div>
<div><label>首页分组名 · 普通组</label><input id="s_gl_vps" maxlength="32" placeholder="普通 VPS"></div>
<div class="swrow"><span>深色模式</span><span class="swstate" id="st_theme_dark">关闭</span><label class="switch"><input type="checkbox" id="theme_dark" onchange="window.__setManualTheme&&window.__setManualTheme(this.checked?\'dark\':\'light\')"><span class="track"></span><span class="knob"></span></label></div><small style="margin-top:22px">手动切换只是临时的，到了早上 7 点 / 晚上 6 点会自动按时间切换。</small><div><label>背景颜色（如 #eef1f4）</label><input id="s_bg" type="color" oninput="previewBg(this.value)"></div></div>
<div class="cgtitle">自定义分组</div><div id="custom_groups"></div>
<button type="button" class="addgroup" onclick="openGroupSheet(-1)">＋ 新增分组</button>
<button onclick="saveAppearance()">保存外观</button>
<div class="msg" id="appearance_msg"></div>
<small>首页点「按种类」时按分组名显示（甲骨文 / AWS 分组名只在有对应服务器时出现，其他服务器自动归普通组），清空保存恢复默认名。自定义分组里的服务器不再进上面三组，删组后自动回原分组；每组内部可长按拖动排序。选颜色时本页立刻预览，保存后白天（北京时间 07:00-18:00）首页/详情/对比都用这个背景；夜间 18:00-07:00 自动整页深色，不用手动切。</small></div>

<div class="card"><h2>告警推送</h2>
<div class="swrow"><span>开启告警</span><span class="swstate" id="st_a_enabled">开启</span><label class="switch"><input type="checkbox" id="a_enabled" checked onchange="toggleAlerts(this)"><span class="track"></span><span class="knob"></span></label></div>
<div class="grid">
<div><label>离线判定（分钟没上报）</label><input id="a_offline" type="number" min="1" value="5"></div>
<div><label>流量阈值 %（逗号分隔）</label><input id="a_thresholds" value="80,90,100"></div>
<div><label>Telegram Bot Token</label><div class="pw"><input id="a_tg_token" type="password" autocomplete="off"><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div></div>
<div><label>Telegram Chat ID</label><input id="a_tg_chat"></div>
<div><label>Server酱 SendKey（方糖）</label><div class="pw"><input id="a_sckey" type="password" autocomplete="off"><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div><small id="a_sc_today">今日方糖已用 0/5</small></div>
<div><label>通用 Webhook 地址</label><div class="pw"><input id="a_webhook" type="password" autocomplete="off" placeholder="https://…"><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div></div>
</div><small>推送顺序：方糖和 Telegram 都配了时，每天（北京时间）前 5 条走方糖，第 6 条起走 Telegram；只配一个就一直用那个。测试推送会发到所有已配通道，方糖那条也计入今日次数。</small><br><button onclick="saveAlerts()">保存告警设置</button><button class="ghost" onclick="testAlerts()">发送测试推送</button></div>

<div class="card"><h2>登录账号</h2><div class="grid">
<div><label>用户名</label><input id="p_user"></div>
<div><label>当前密码</label><div class="pw"><input id="p_cur" type="password" autocomplete="current-password"><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div></div>
<div><label>新密码（支持特殊符号）</label><div class="pw"><input id="p_new" type="password" autocomplete="new-password"><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div></div></div>
<button onclick="savePassword()">修改登录账号</button><button class="ghost" onclick="logout()">退出登录</button></div>

<div class="card"><h2>备份导出 / 导入</h2>
<button class="ghost" onclick="exportBackup()">导出备份 JSON</button>
<label>导入（选取备份 JSON 文件，或粘贴备份 JSON / 旧面板 config.json 内容；导入会覆盖服务器与设置）</label>
<input id="import_file" type="file" accept=".json,application/json" style="display:none" onchange="importFile(this)">
<button id="import_file_btn" class="ghost" onclick="document.getElementById('import_file').click()">选取文件导入</button>
<textarea id="import_text" rows="6" placeholder="或把 JSON 内容粘贴到这里"></textarea>
<button id="import_btn" onclick="importBackup()">粘贴导入</button>
<div class="msg" id="import_msg"></div>
<small>备份含服务器、历史、SLA、事件和告警状态；再大也会自动分页导出、分批导入。备份里含服务器 Token 和推送密钥，别发给别人。</small></div>
<div class="card" id="domain_card"><h2>域名到期提醒</h2>
<div class="swrow" style="border-top:0"><span>域名到期提醒<small style="display:block;margin-top:3px">没有挂任何 VPS、监控总开关关了，也会提醒；Telegram 和方糖同时发，各连发 3 天</small></span><span class="swstate" id="st_domain_on">开启</span><label class="switch"><input type="checkbox" id="domain_on" checked onchange="toggleDomainReminders(this)"><span class="track"></span><span class="knob"></span></label></div>
<div style="display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap"><span>提前</span><input id="domain_lead" type="number" min="1" max="12" step="1" value="2" style="width:76px"><span>个月提醒</span><button class="ghost" style="margin:0" onclick="saveDomainLead()">保存</button><small>默认 2 个月，所有域名共用</small></div>
<div id="domain_list"></div>
<div class="domrow"><b style="font-size:14px">手动添加域名</b>
<div style="margin-top:7px"><input id="nd_domain" placeholder="域名 example.com" autocapitalize="none"></div>
<div class="domdates"><input type="hidden" id="nd_start" value=""><button type="button" class="datebtn empty" data-date-for="nd_start" data-date-title="开始时间" aria-label="开始时间" onclick="openDatePicker(this)">未设置</button><span>～</span><input type="hidden" id="nd_expiry" value=""><button type="button" class="datebtn empty" data-date-for="nd_expiry" data-date-title="到期时间" aria-label="到期时间" onclick="openDatePicker(this)">未设置</button></div>
<button onclick="addDomain()">＋ 添加域名</button></div>
<small>系统按开始～到期自动算有效期年限，每周期到期前提前所填月数开始提醒（北京时间上午 9 点后发）；没点「今年已激活」时，1 个月、7 天、到期当天再各提醒一轮。Telegram 和方糖同时发、没有先后顺序，每轮每通道连发 3 个成功天数，没发成功不算、第二天继续；方糖当天免费额度用完就顺延到第二天，直到成功连发满 3 天。</small></div>
<div class="modalwrap" id="domain_modal"><div class="modal"><h3 id="dm_title"></h3><p id="dm_text"></p>
<div class="mbtns"><button class="ghost" onclick="closeDomainModal(false)">取消</button><button id="dm_ok" onclick="closeDomainModal(true)"></button></div></div></div>

<div class="datewrap" id="group_wrap" onclick="if(event.target===this)closeGroupSheet()"><div class="datesheet" role="dialog" aria-modal="true" aria-labelledby="group_title">
<div class="datehandle"></div>
<div class="datehead"><h3 id="group_title">新增分组</h3><button type="button" class="datecancel" onclick="closeGroupSheet()">取消</button></div>
<div class="datesub">勾选哪几台服务器放进这一组；已在别的自定义组里的，勾选后会移到这一组。</div>
<div><label>分组名</label><input id="group_name" maxlength="32" placeholder="如：主力机"></div>
<div class="groupsearch"><span>⌕</span><input id="group_search" placeholder="搜索服务器" oninput="renderGroupRows()"></div>
<div id="group_rows"></div>
<button type="button" class="groupdone" id="group_done" onclick="confirmGroupSheet()">创建分组（0 台）</button>
</div></div>
<div class="datewrap" id="date_wrap" onclick="if(event.target===this)closeDatePicker()"><div class="datesheet" id="date_sheet" role="dialog" aria-modal="true" aria-labelledby="date_title">
<div class="datehandle" id="date_handle"></div>
<div class="datehead"><h3 id="date_title">选择日期</h3><button type="button" class="datecancel" onclick="closeDatePicker()">取消</button></div>
<div class="datesub">点具体某一天才填入；点空白处、下滑或取消，都不填。</div>
<div class="datemonthrow"><button type="button" class="datemonth" id="date_month" onclick="toggleDateJump()" aria-label="快速跳到年和月"></button><span class="datenav"><button type="button" onclick="moveDateMonth(-1)" aria-label="上个月">‹</button><button type="button" onclick="moveDateMonth(1)" aria-label="下个月">›</button></span></div>
<div class="datejump" id="date_jump"><select id="date_year" aria-label="年" onchange="jumpDate()"></select><select id="date_month_sel" aria-label="月" onchange="jumpDate()"><option value="0">1月</option><option value="1">2月</option><option value="2">3月</option><option value="3">4月</option><option value="4">5月</option><option value="5">6月</option><option value="6">7月</option><option value="7">8月</option><option value="8">9月</option><option value="9">10月</option><option value="10">11月</option><option value="11">12月</option></select></div>
<div class="dateweek"><span>周一</span><span>周二</span><span>周三</span><span>周四</span><span>周五</span><span>周六</span><span>周日</span></div>
<div class="dategrid" id="date_grid"></div>
<div class="datefoot"><button type="button" class="ghost" id="date_clear" onclick="clearDatePick()">清空</button><small id="date_hint"></small></div>
</div></div>
<div class="version-footer" style="text-align:center;color:#8a97a5;font-size:12px;padding:4px 0 10px">Vps Panel CF __VERSION__</div>
</div>
<script>
function togglePw(btn){var inp=btn.parentNode.querySelector("input");if(!inp)return;var show=inp.type==="password";inp.type=show?"text":"password";btn.classList.toggle("on",show);btn.setAttribute("aria-label",show?"隐藏":"显示");}
var DATA=null;
var toastTimer=null;
function msg(t,err){var m=document.getElementById("msg");m.textContent=t;m.className="msg"+(err?" err":"");
 // Toast at screen bottom: the top msg line is off-screen when saving from
 // lower cards, which looked like "click save, nothing happens".
 var toast=document.getElementById("toast");
 if(toast&&t){toast.textContent=(err?"✕ ":"✓ ")+t;toast.className="show"+(err?" err":"");
  clearTimeout(toastTimer);toastTimer=setTimeout(function(){toast.className="";},err?5000:3200);}}
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}

// Custom date picker for every settings date field. iOS native date inputs
// pre-fill today when an empty field is opened and dismissed, so dates are
// buttons over a hidden ISO value: only tapping a concrete day writes it.
// Cancel / backdrop / swipe-down / Esc leave the value untouched.
function parseYmd(val){var m=/^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(String(val||""));if(!m)return null;var y=+m[1],mo=+m[2]-1,d=+m[3];var dt=new Date(Date.UTC(y,mo,d));if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo||dt.getUTCDate()!==d)return null;return{y:y,m:mo,d:d};}
function fmtYmd(y,m,d){function p2(n){return String(n).padStart(2,"0");}return y+"-"+p2(m+1)+"-"+p2(d);}
function dateLabel(val){var p=parseYmd(val);return p?p.y+"年"+(p.m+1)+"月"+p.d+"日":"未设置";}
function dateField(id,title,val){var ok=parseYmd(val)?val:"";return '<input type="hidden" id="'+id+'" value="'+esc(ok)+'"><button type="button" class="datebtn'+(ok?"":" empty")+'" data-date-for="'+id+'" data-date-title="'+esc(title)+'" aria-label="'+esc(title)+'" onclick="openDatePicker(this)">'+esc(dateLabel(ok))+"</button>";}
function syncDateBtn(id){var inp=document.getElementById(id),btn=document.querySelector('[data-date-for="'+id+'"]');if(!inp||!btn)return;var ok=parseYmd(inp.value)?inp.value:"";inp.value=ok;btn.textContent=dateLabel(ok);btn.classList.toggle("empty",!ok);}
function setDateValue(id,val){var inp=document.getElementById(id);if(!inp)return;inp.value=parseYmd(val)?val:"";syncDateBtn(id);}
function bjToday(){var d=new Date(Date.now()+8*3600*1000);return{y:d.getUTCFullYear(),m:d.getUTCMonth(),d:d.getUTCDate()};}
var datePick={id:"",year:0,month:0,selected:""};
function openDatePicker(btn){
 var id=btn.getAttribute("data-date-for"),inp=document.getElementById(id);if(!inp)return;
 var cur=parseYmd(inp.value),today=bjToday();
 datePick={id:id,year:cur?cur.y:today.y,month:cur?cur.m:today.m,selected:cur?inp.value:""};
 document.getElementById("date_title").textContent=btn.getAttribute("data-date-title")||"选择日期";
 document.getElementById("date_jump").className="datejump";
 renderDatePicker();
 document.getElementById("date_wrap").className="datewrap show";
 document.body.style.overflow="hidden";
}
function closeDatePicker(){
 document.getElementById("date_wrap").className="datewrap";
 document.body.style.overflow="";
 datePick.id="";
}
function renderDatePicker(){
 var y=datePick.year,m=datePick.month,today=bjToday(),todayVal=fmtYmd(today.y,today.m,today.d);
 document.getElementById("date_month").textContent=y+"年"+(m+1)+"月";
 var yearSel=document.getElementById("date_year"),lo=Math.min(1990,y),hi=Math.max(2070,y),opts="";
 for(var yy=lo;yy<=hi;yy++)opts+='<option value="'+yy+'"'+(yy===y?" selected":"")+">"+yy+"年</option>";
 yearSel.innerHTML=opts;
 document.getElementById("date_month_sel").value=String(m);
 var first=new Date(Date.UTC(y,m,1)),offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(y,m+1,0)).getUTCDate(),html="";
 for(var i=0;i<offset;i++)html+="<span></span>";
 for(var d=1;d<=days;d++){
  var val=fmtYmd(y,m,d),cls="dateday"+(val===todayVal?" today":"")+(val===datePick.selected?" sel":"");
  html+='<button type="button" class="'+cls+'" data-date-day="'+d+'" onclick="pickDateDay('+d+')" aria-label="'+y+"年"+(m+1)+"月"+d+'日">'+d+"</button>";
 }
 document.getElementById("date_grid").innerHTML=html;
 var clear=document.getElementById("date_clear");
 clear.disabled=!datePick.selected;
 document.getElementById("date_hint").textContent=datePick.selected?("已选 "+dateLabel(datePick.selected)+"，点新日期才更换"):"今天只蓝圈标出，不会自动填";
}
function moveDateMonth(delta){
 var t=new Date(Date.UTC(datePick.year,datePick.month+delta,1));
 datePick.year=t.getUTCFullYear();datePick.month=t.getUTCMonth();renderDatePicker();
}
function toggleDateJump(){
 var j=document.getElementById("date_jump");
 j.className=j.className.indexOf("show")>=0?"datejump":"datejump show";
}
function jumpDate(){
 datePick.year=Number(document.getElementById("date_year").value);
 datePick.month=Number(document.getElementById("date_month_sel").value);
 renderDatePicker();
}
function pickDateDay(day){
 if(!datePick.id)return;
 setDateValue(datePick.id,fmtYmd(datePick.year,datePick.month,day));
 closeDatePicker();
}
function clearDatePick(){
 if(!datePick.id||!datePick.selected)return;
 setDateValue(datePick.id,"");
 closeDatePicker();
}
function srvDisplayName(s){var n=String((s&&s.name)||"").trim(),pr=String((s&&s.provider)||"").trim();if(!n)return pr||String((s&&s.id)||"");return pr&&n.toLowerCase().indexOf(pr.toLowerCase())<0?pr+" "+n:n;}
function srvDisplayHtml(s){var n=String((s&&s.name)||"").trim(),pr=String((s&&s.provider)||"").trim();if(!n)return pr?'<span style="color:'+(pr==="Oracle"?"#c74634":"inherit")+'">'+esc(pr)+"</span>":esc((s&&s.id)||"");return pr&&n.toLowerCase().indexOf(pr.toLowerCase())<0?'<span style="color:'+(pr==="Oracle"?"#c74634":"inherit")+'">'+esc(pr)+"</span> "+esc(n):esc(n);}
function srvIdSuffix(s){return String((s&&s.name)||"").trim()?"（"+esc((s&&(s.account_id||s.id))||"")+"）":"";}
async function api(path,opt){var r=await fetch(path,opt||{});var d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.error||("请求失败 "+r.status));return d;}
function post(path,body){return api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});}
function sw(id,on,extra){return '<span class="swstate" id="st_'+id+'">'+(on?"开启":"关闭")+'</span><label class="switch"><input type="checkbox" id="'+id+'"'+(on?" checked":"")+' onchange="document.getElementById(\\'st_'+id+'\\').textContent=this.checked?\\'开启\\':\\'关闭\\';'+(extra||"")+'"><span class="track"></span><span class="knob"></span></label>';}
// Same kind rule as the home page serverKind: Oracle by server_type,
// AWS by provider/name/id, everything else is a plain VPS.
function srvGroupKind(s){
 if(s&&s.server_type==="oracle")return "oracle";
 var t=(((s&&s.provider)||"")+" "+((s&&s.name)||"")+" "+((s&&s.display_name)||"")+" "+((s&&s.id)||"")).toLowerCase();
 if(/(^|[^a-z])aws([^a-z]|$)|amazon|亚马逊/.test(t))return "aws";
 return "vps";
}
// The Oracle/AWS label fields only show when such a server exists (the
// inputs stay in the DOM hidden, so saving appearance never clears a
// previously set name). Called on every load, so adding / deleting /
// re-typing a server shows or hides the field right away.
function syncGroupLabelFields(){
 var list=(DATA&&DATA.servers)||[];
 document.getElementById("s_gl_oracle_wrap").style.display=list.some(function(s){return srvGroupKind(s)==="oracle";})?"":"none";
 document.getElementById("s_gl_aws_wrap").style.display=list.some(function(s){return srvGroupKind(s)==="aws";})?"":"none";
}
async function load(){
 DATA=await api("/api/settings");
 document.getElementById("s_title").value=DATA.site_title||"";
 var gl=DATA.group_labels||{};document.getElementById("s_gl_oracle").value=gl.oracle||"";document.getElementById("s_gl_aws").value=gl.aws||"";document.getElementById("s_gl_vps").value=gl.vps||"";
 syncGroupLabelFields();
 document.getElementById("s_bg").value=/^#[0-9a-fA-F]{6}$/.test(DATA.bg_color||"")?DATA.bg_color:"#eef1f4";
 document.getElementById("p_user").value=DATA.dashboard_user||"admin";
 var a=DATA.alerts||{};
 document.getElementById("a_enabled").checked=a.enabled!==false;document.getElementById("st_a_enabled").textContent=a.enabled!==false?"开启":"关闭";
 document.getElementById("a_offline").value=a.offline_minutes||5;
 document.getElementById("a_thresholds").value=(a.traffic_thresholds||[80,90,100]).join(",");
 document.getElementById("a_tg_token").value=(a.telegram||{}).bot_token||"";
 document.getElementById("a_tg_chat").value=(a.telegram||{}).chat_id||"";
 document.getElementById("a_sckey").value=a.serverchan_sendkey||"";
 document.getElementById("a_webhook").value=a.webhook_url||"";
 var sc=DATA.serverchan_today||{used:0,limit:5};document.getElementById("a_sc_today").textContent="今日方糖已用 "+sc.used+"/"+sc.limit+(sc.used>=sc.limit?"，今天后面的告警走 Telegram":"");
 renderPairing();renderServers();renderCustomGroups();renderMonitor(DATA.monitor);renderQuota(DATA.quota);renderDomains(DATA.domain_reminders);
}
var lastCreatedId="";
function pairTime(ts){if(!ts)return "";var d=new Date((Number(ts)+8*3600)*1000),p2=function(n){return String(n).padStart(2,"0");};return "申请于 "+p2(d.getUTCMonth()+1)+"-"+p2(d.getUTCDate())+" "+p2(d.getUTCHours())+":"+p2(d.getUTCMinutes())+"（北京时间）";}
function renderPairing(){
 var box=document.getElementById("pairing"),list=DATA.pairing||[];
 if(!list.length){box.innerHTML="<small>暂无等待绑定的 Agent</small>";return;}
 var opts=(DATA.servers||[]).map(function(s){return '<option value="'+esc(s.id)+'"'+(s.id===lastCreatedId?" selected":"")+'>'+esc(srvDisplayName(s))+srvIdSuffix(s)+"</option>";}).join("");
 box.innerHTML=list.map(function(p,i){
  return '<div class="row"><span>'+esc(p.hostname)+"（"+esc(p.ip)+"）<br><small>"+esc(pairTime(p.first_ts))+"</small></span>"+
  '<span><select id="pair_sel_'+i+'" style="width:auto">'+opts+'</select> '+
  '<button onclick="approvePair('+i+')">绑到已有服务器</button>'+
  '<button class="danger" onclick="rejectPair('+i+')">拒绝</button></span></div>';
 }).join("")+(opts?"":'<div class="err">还没有服务器档案，先在下面新建服务器再批准。</div>');
}
function showInstall(id,name){
 lastCreatedId=id||"";
 if(!name&&DATA){var f=(DATA.servers||[]).filter(function(x){return x.id===id;})[0];if(f)name=srvDisplayName(f);}
 var origin=location.origin;
 var cmd="curl -fsSL "+origin+"/dl/install-agent.sh | bash -s -- "+origin;
 document.getElementById("install_cmd").textContent=cmd;
 document.getElementById("install_title").textContent="安装 Agent"+(name?"（"+name+"）":"");
 var card=document.getElementById("install_card");
 card.style.display="block";
 card.scrollIntoView({behavior:"smooth",block:"center"});
}
async function copyInstall(){
 var cmd=document.getElementById("install_cmd").textContent;
 try{await navigator.clipboard.writeText(cmd);msg("安装命令已复制，去新机器粘贴运行");}
 catch(e){
  var ta=document.createElement("textarea");ta.value=cmd;document.body.appendChild(ta);
  ta.select();try{document.execCommand("copy");msg("安装命令已复制，去新机器粘贴运行");}catch(e2){msg("复制失败，长按命令手动复制",1);}
  ta.remove();
 }
}
async function approvePair(i){try{await post("/api/pairing/approve",{agent_id:DATA.pairing[i].agent_id,server_id:document.getElementById("pair_sel_"+i).value});msg("已绑定，Agent 约 1 分钟内开始上报");load();}catch(e){msg(e.message,1);}}
async function rejectPair(i){try{await post("/api/pairing/reject",{agent_id:DATA.pairing[i].agent_id});msg("已拒绝");load();}catch(e){msg(e.message,1);}}
function srvForm(s){
 var th=s.throttle||{},co=s.cutoff||{};
 return '<details class="srv srvform"><summary>'+srvDisplayHtml(s)+srvIdSuffix(s)+"</summary>"+
 '<div class="grid">'+
 '<div class="srvgroup">基本信息</div>'+
 '<div class="c4 m4"><label>ID（可后期修改；改成已有 ID 就并入那个账号共用额度，只改这台）</label><input id="f_account_'+s.id+'" value="'+esc(s.account_id||s.id)+'"></div>'+
 '<div class="c4 m4"><label>名称（可后期修改，不能和别的机器重名；可留空，只显示服务商）</label><input id="f_name_'+s.id+'" value="'+esc(s.name)+'"></div>'+
 '<div class="c2 m2"><label>国家代码（uk=英国）</label><input id="f_country_'+s.id+'" maxlength="16" value="'+esc(s.country||"")+'"></div>'+
 '<div class="c6 m6"><label>服务商（留空=按 IP 自动查）</label><input id="f_provider_'+s.id+'" placeholder="'+esc(s.provider_auto||"自动查询")+'" value="'+esc(s.provider_manual||"")+'"></div>'+
 '<div class="c6 m3"><label>地区中文（手填原样显示）</label><input id="f_region_zh_'+s.id+'" placeholder="'+esc(s.region_zh_auto||"自动查询")+'" value="'+esc(s.region_zh_manual||"")+'"></div>'+
 '<div class="c6 m3"><label>地区英文（与中文并显）</label><input id="f_region_en_'+s.id+'" placeholder="'+esc(s.region_en_auto||"自动查询")+'" value="'+esc(s.region_en_manual||"")+'"></div>'+
 '<div class="srvgroup">流量</div>'+
 '<div class="quotarow"><div class="quotapair">'+
 '<div><label>月流量上限 GB（2TB=2048）</label><input id="f_quota_'+s.id+'" type="number" step="any" value="'+(s.quota_gb||0)+'"></div>'+
 '<div><label>官方已用校准 GB（留空不改）</label><input id="f_cal_'+s.id+'" type="number" step="any" min="0" value="" placeholder="如 258.50"></div>'+
 '</div><small class="quotahint">面板当前本机 '+(s.monthly_used_gb==null?"—":Number(s.monthly_used_gb).toFixed(2))+' GB'+(s.account_count>1?' · 同账号 '+s.account_count+' 台共用额度，合计 '+Number(s.account_used_gb||0).toFixed(2)+' GB，上限填账号总量（如甲骨文 10240）不是每台一份':'')+' · 填商家页面当前已用，保存后首页月流量对齐官方值，之后继续累计；填 0 清除校准。平时这栏留空。</small></div>'+
 '<div class="c4 m2"><label>计费方式</label><select id="f_mode_'+s.id+'">'+["tx","rx","both","max"].map(function(m){return '<option value="'+m+'"'+(s.net_mode===m?" selected":"")+">"+({tx:"仅出站 (Tx)",rx:"仅入站 (Rx)",both:"双向",max:"双向取大"})[m]+"</option>";}).join("")+'</select></div>'+
 '<div class="c4 m2"><label>每月重置日（1-28）</label><input id="f_reset_'+s.id+'" type="number" min="1" max="28" value="'+(s.reset_day||1)+'"></div>'+
 '<div class="c4 m2"><label>重置时区</label><select id="f_tz_'+s.id+'"><option value="local"'+(s.period_tz!=="utc"?" selected":"")+'>北京时间</option><option value="utc"'+(s.period_tz==="utc"?" selected":"")+'>UTC</option></select></div>'+
 '<div class="srvgroup">规格总量（按开机输入显示）</div>' +
 '<div class="c4 m3"><label>内存规格 GB（留空=自动读整机）</label><input id="f_spec_mem_'+s.id+'" type="number" step="any" min="0" placeholder="'+(s.spec_auto_mem_gb?"自动 "+s.spec_auto_mem_gb:"如 12")+'" value="'+(s.spec_mem_gb||"")+'"></div>' +
 '<div class="c4 m3"><label>磁盘规格 GB（留空=自动读整盘）</label><input id="f_spec_disk_'+s.id+'" type="number" step="any" min="0" placeholder="'+(s.spec_auto_disk_gb?"自动 "+s.spec_auto_disk_gb:"如 100")+'" value="'+(s.spec_disk_gb||"")+'"></div>' +
 '<div class="c4 m6"><small>不用填：Agent 直接读机器整盘大小（100G 卷就显示 100.00 GB）和整机内存规格自动显示，已用按实际；填了规格就按填的覆盖自动值，清空恢复自动。</small></div>' +
 '<div class="srvgroup">日期与类型</div>'+
 '<div class="c4 m3"><label>到期日（清空=无限期）</label>'+dateField("f_expire_"+s.id,"到期日",s.expire_date||"")+'</div>'+
 '<div class="c4 m3"><label>手动开通日期（存活天数用，清空=自动识别）</label>'+dateField("f_created_"+s.id,"手动开通日期",s.created_manual||"")+'</div>'+
 '<div class="c4 m3"><label>服务器类型</label><select id="f_type_'+s.id+'"><option value="auto"'+(!s.server_type||s.server_type==="auto"?" selected":"")+'>自动识别（甲骨文/普通 VPS）</option><option value="oracle"'+(s.server_type==="oracle"?" selected":"")+'>甲骨文（存活天数 · 无限期）</option><option value="vps"'+(s.server_type==="vps"?" selected":"")+'>普通 VPS（在线天数）</option></select></div>'+
 '<div class="c6 m3"><label>存活 / 在线天数（手动改，留空不改）</label><input id="f_days_'+s.id+'" type="number" min="0" step="1" placeholder="如 18，改完从这个数接着累计"></div>'+

 '<div class="srvgroup">限速与断流</div>'+
 '<div class="c4 m2"><label>限速触发 %</label><input id="f_thpct_'+s.id+'" type="number" step="any" value="'+(th.pct==null?80:th.pct)+'"></div>'+
 '<div class="c4 m2"><label>限速 Mbps</label><input id="f_thmbps_'+s.id+'" type="number" step="any" value="'+(th.mbps==null?5:th.mbps)+'"></div>'+
 '<div class="c4 m2"><label>断流触发 %</label><input id="f_copct_'+s.id+'" type="number" step="any" value="'+(co.pct==null?95:co.pct)+'"></div>'+
 '</div>'+
 '<div class="srvgroup">开关</div><div class="srvswitches">'+
 '<div class="swrow"><span>显示存活 / 在线天数</span>'+sw("f_alive_"+s.id,!!s.show_alive,"toggleAlive(\\'"+s.id+"\\',this)")+'</div>'+
 '<div class="swrow"><span>流量达标自动限速</span>'+sw("f_then_"+s.id,!!th.enabled,"toggleServerFlag(\\'"+s.id+"\\',\\'throttle_enabled\\',this)")+'</div>'+
 '<div class="swrow"><span>流量达标保底断流</span>'+sw("f_coen_"+s.id,!!co.enabled,"toggleServerFlag(\\'"+s.id+"\\',\\'cutoff_enabled\\',this)")+'</div></div>'+
 '<small>Agent Token 不显示（安装走自动配对，不用填 Token）。</small>'+
 '<div class="srvbtns"><button onclick="saveServer(\\''+s.id+'\\')">保存</button>'+
 '<button class="ghost" onclick="showInstall(\\''+s.id+'\\')">安装命令</button>'+
 '<button class="ghost" onclick="rotateToken(\\''+s.id+'\\')">换 Token</button>'+
 '<button class="danger" onclick="deleteServer(\\''+s.id+'\\')">删除服务器</button></div></details>';
}
function renderServers(){document.getElementById("servers").innerHTML=(DATA.servers||[]).map(srvForm).join("")||"<small>还没有服务器，先在下面新建。</small>";}
function v(id){return document.getElementById(id).value;}
function c(id){return document.getElementById(id).checked;}
async function createServer(){try{var d=await post("/api/settings/servers",{id:v("n_id").trim(),name:v("n_name").trim(),country:v("n_country").trim(),quota_gb:Number(v("n_quota")||0),net_mode:v("n_mode"),reset_day:Number(v("n_reset")||1),period_tz:v("n_tz"),expire_date:v("n_expire")});msg("已建档 "+(d.server.account_id||d.server.id)+(d.server.name?" · "+d.server.name:"")+(d.account_count>1?"（同账号第 "+d.account_count+" 台，流量共用额度）":"")+"，复制下面安装命令去新机器运行");await load();showInstall(d.server.id,d.server.name);}catch(e){msg(e.message,1);}}
async function toggleAlive(id,input){input.disabled=true;try{await api("/api/settings/servers/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({show_alive:input.checked})});var f=(DATA.servers||[]).filter(function(x){return x.id===id;})[0];if(f)f.show_alive=input.checked;msg((input.checked?"已开启":"已关闭")+"存活/在线天数显示");}catch(e){input.checked=!input.checked;document.getElementById("st_f_alive_"+id).textContent=input.checked?"开启":"关闭";msg(e.message,1);}input.disabled=false;}
async function toggleServerFlag(id,field,input){input.disabled=true;try{var body={};body[field]=input.checked;await api("/api/settings/servers/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});var f=(DATA.servers||[]).filter(function(x){return x.id===id;})[0];if(f){if(field==="throttle_enabled")f.throttle=Object.assign({},f.throttle,{enabled:input.checked});else f.cutoff=Object.assign({},f.cutoff,{enabled:input.checked});}msg((field==="throttle_enabled"?"自动限速":"保底断流")+(input.checked?"已开启":"已关闭"));}catch(e){input.checked=!input.checked;var st=document.getElementById("st_"+input.id);if(st)st.textContent=input.checked?"开启":"关闭";msg(e.message,1);}input.disabled=false;}
async function toggleAlerts(input){document.getElementById("st_a_enabled").textContent=input.checked?"开启":"关闭";input.disabled=true;try{await post("/api/settings/alerts",{enabled:input.checked});if(DATA&&DATA.alerts)DATA.alerts.enabled=input.checked;msg(input.checked?"告警已开启":"告警已关闭");}catch(e){input.checked=!input.checked;document.getElementById("st_a_enabled").textContent=input.checked?"开启":"关闭";msg(e.message,1);}input.disabled=false;}
async function saveServer(id){try{var body={account_id:v("f_account_"+id).trim(),name:v("f_name_"+id),country:v("f_country_"+id),provider_manual:v("f_provider_"+id),region_zh_manual:v("f_region_zh_"+id),region_en_manual:v("f_region_en_"+id),quota_gb:Number(v("f_quota_"+id)||0),spec_mem_gb:Number(v("f_spec_mem_"+id)||0),spec_disk_gb:Number(v("f_spec_disk_"+id)||0),net_mode:v("f_mode_"+id),reset_day:Number(v("f_reset_"+id)||1),period_tz:v("f_tz_"+id),expire_date:v("f_expire_"+id),created_manual:v("f_created_"+id),show_alive:c("f_alive_"+id),server_type:v("f_type_"+id),days_manual:v("f_days_"+id),throttle:{enabled:c("f_then_"+id),pct:Number(v("f_thpct_"+id)||80),mbps:Number(v("f_thmbps_"+id)||5)},cutoff:{enabled:c("f_coen_"+id),pct:Number(v("f_copct_"+id)||95)}};var cal=v("f_cal_"+id);if(cal!=="")body.official_used_gb=Number(cal);await api("/api/settings/servers/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});msg("已保存 "+(body.account_id||id)+(body.name?" · "+body.name:""));load();}catch(e){msg(e.message,1);}}
async function rotateToken(id){if(!confirm("换 Token 后旧 Token 立即失效，Agent 要重新绑定或改配置。确定？"))return;try{await api("/api/settings/servers/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({rotate_token:true})});msg("Token 已更换");load();}catch(e){msg(e.message,1);}}
async function deleteServer(id){if(!confirm("删除服务器 "+id+"？它的历史数据也会删。"))return;try{await api("/api/settings/servers/"+encodeURIComponent(id),{method:"DELETE"});msg("已删除 "+id);load();}catch(e){msg(e.message,1);}}

function bjTime(ts){if(!ts)return "";var d=new Date((Number(ts)+8*3600)*1000),p2=function(n){return String(n).padStart(2,"0");};return p2(d.getUTCMonth()+1)+"月"+p2(d.getUTCDate())+"日 "+p2(d.getUTCHours())+":"+p2(d.getUTCMinutes());}
function renderMonitor(m){
 m=m||{paused:false,paused_at:0};
 var on=!m.paused;
 document.getElementById("monitor_on").checked=on;
 document.getElementById("monitor_state").textContent=on?"开启中":"已暂停";
 var banner=document.getElementById("monitor_paused_banner");
 if(m.paused){
  banner.innerHTML="<b>已暂停</b>"+(m.paused_at?" · 暂停于 "+bjTime(m.paused_at):"")+"<br>Agent 每 5 分钟只探一次有没有恢复，离线告警和用量校准已停。首页数据停在暂停前，打开总开关后 Agent 最迟 5 分钟内自动回来；想立刻恢复也可以在机器上重启 Agent。";
  banner.className="pausedbanner show";
 }else{banner.innerHTML="";banner.className="pausedbanner";}
 document.getElementById("q_controls").className=m.paused?"paused":"";
}
async function toggleMonitor(input){
 var paused=!input.checked;
 input.disabled=true;
 try{
  var d=await post("/api/settings/monitor",{paused:paused});
  if(DATA)DATA.monitor=d.monitor;
  renderMonitor(d.monitor);
  msg(paused?"监控已暂停，Agent 将每 5 分钟探一次":"监控已恢复，Agent 最迟 5 分钟内回来上报");
 }catch(e){
  input.checked=!paused;
  msg("总开关切换失败："+e.message,1);
 }
 input.disabled=false;
}
var quotaSel={mode:"balanced",count_mode:"auto",manual_count:10};
var quotaTimer=null;
function fmtWan(n){return n>=10000?(Math.round(n/1000)/10)+" 万":String(n);}
function renderQuota(q){
 if(!q)return;
 quotaSel={mode:q.mode,count_mode:q.count_mode,manual_count:q.manual_count};
 document.getElementById("q_auto").className=q.count_mode==="auto"?"on":"";
 document.getElementById("q_manual").className=q.count_mode==="manual"?"on":"";
 ["fine","balanced","save"].forEach(function(m){document.getElementById("q_mode_"+m).className=q.mode===m?"on":"";});
 var slider=document.getElementById("q_slider");
 slider.value=q.manual_count;
 slider.disabled=q.count_mode==="auto";
 slider.style.setProperty("--fill",((q.manual_count-1)/29*100)+"%");
 var num=document.getElementById("q_num");
 num.innerHTML=q.manual_count+" <small>台</small>";
 num.className="qnum"+(q.count_mode==="auto"?" grey":"");
 document.getElementById("q_actual").textContent=q.actual_count+" 台";
 document.getElementById("q_effective").textContent=q.effective_count+" 台（"+(q.count_mode==="auto"?"自动":"手动")+"）";
 document.getElementById("q_hist").textContent=q.history_interval_min<=1?"每分钟一条":"每 "+q.history_interval_min+" 分钟一条";
 document.getElementById("q_home").textContent="每 "+q.home_refresh_sec+" 秒";
 document.getElementById("q_detail").textContent=q.detail_refresh_sec<=60?"每分钟":"每 "+Math.round(q.detail_refresh_sec/60)+" 分钟";
 document.getElementById("q_est_req").textContent=fmtWan(q.estimate.requests)+" / "+fmtWan(q.budgets.requests);
 document.getElementById("q_est_read").textContent=fmtWan(q.estimate.reads)+" / "+fmtWan(q.budgets.reads);
 document.getElementById("q_est_write").textContent=fmtWan(q.estimate.writes)+" / "+fmtWan(q.budgets.writes);
 var cal=q.calibration||{},u=cal.usage;
 if(u&&u.checked_at){
  document.getElementById("q_usage").textContent="请求 "+fmtWan(u.requests||0)+" · 读 "+fmtWan(u.reads||0)+" · 写 "+fmtWan(u.writes||0)+((u.kv_reads||u.kv_writes)?" · KV读 "+fmtWan(u.kv_reads||0)+" KV写 "+fmtWan(u.kv_writes||0):"")+"（"+(cal.label||"正常")+"）";
  var d=new Date((u.checked_at+8*3600)*1000);
  document.getElementById("q_usage_at").textContent=d.toISOString().slice(5,16).replace("T"," ")+"（北京时间）"+(u.error?" · 上次查询失败，保留原密度":"");
 }else{
  document.getElementById("q_usage").textContent="未校准（后台硬上限兜底）";
  document.getElementById("q_usage_at").textContent="每天 10:00 / 15:00 / 21:00 自动检查";
 }
}
function quotaPreview(){
 clearTimeout(quotaTimer);
 quotaTimer=setTimeout(async function(){
  try{var d=await post("/api/settings/quota",{mode:quotaSel.mode,count_mode:quotaSel.count_mode,manual_count:quotaSel.manual_count,preview:true});renderQuota(d.quota);}
  catch(e){msg(e.message,1);}
 },200);
}
function setQuotaCountMode(m){quotaSel.count_mode=m;quotaPreview();}
function setQuotaMode(m){quotaSel.mode=m;quotaPreview();}
function quotaSlider(v){
 quotaSel.manual_count=Number(v);
 var num=document.getElementById("q_num");
 num.innerHTML=v+" <small>台</small>";num.className="qnum";
 document.getElementById("q_slider").style.setProperty("--fill",((Number(v)-1)/29*100)+"%");
 quotaPreview();
}
async function saveQuota(){
 try{
  var d=await post("/api/settings/quota",{mode:quotaSel.mode,count_mode:quotaSel.count_mode,manual_count:quotaSel.manual_count});
  renderQuota(d.quota);
  var m=document.getElementById("quota_msg");if(m){m.textContent="额度设置已保存，密度已按 "+d.quota.effective_count+" 台计算";m.className="msg";}
  msg("额度设置已保存");
 }catch(e){msg(e.message,1);}
}

var domainModalCb=null;
function showDomainModal(title,text,okText,danger,cb){
 document.getElementById("dm_title").textContent=title;
 document.getElementById("dm_text").innerHTML=text;
 var ok=document.getElementById("dm_ok");ok.textContent=okText;ok.className=danger?"danger":"";
 domainModalCb=cb;document.getElementById("domain_modal").className="modalwrap show";
}
function closeDomainModal(yes){
 document.getElementById("domain_modal").className="modalwrap";
 var cb=domainModalCb;domainModalCb=null;if(cb)cb(yes);
}
async function domainPost(body){
 var d=await post("/api/settings/domain-reminders",body);
 if(DATA)DATA.domain_reminders=d.domain_reminders;
 renderDomains(d.domain_reminders);return d;
}
function renderDomains(dr){
 if(!dr)return;
 var on=dr.enabled!==false;
 document.getElementById("domain_on").checked=on;
 document.getElementById("st_domain_on").textContent=on?"开启":"关闭";
 document.getElementById("domain_lead").value=dr.lead_months||2;
 var list=dr.domains||[];
 document.getElementById("domain_list").innerHTML=list.length?list.map(function(d){
  return '<div class="domrow"><div class="domhead"><b>'+esc(d.domain)+'</b>'+
  '<button style="margin:0;flex:none" '+(d.can_activate?'':'disabled ')+'data-id="'+d.id+'" onclick="activateDomain(this.dataset.id)">'+(d.last_activated_at&&!d.can_activate?'今年已激活 ✓':'今年已激活')+'</button></div>'+
  '<input type="hidden" id="dm_domain_'+d.id+'" value="'+esc(d.domain)+'">'+
  '<div class="domdates">'+dateField("dm_start_"+d.id,"开始时间",d.start)+'<span>～</span>'+dateField("dm_expiry_"+d.id,"到期时间",d.expiry)+'</div>'+
  '<div class="dommeta">有效期 <b>'+esc(d.validity)+'</b> · 下次提醒：<b>'+esc(d.next_reminder)+'</b>'+
  (d.can_activate?'':'<br>'+esc(d.activate_from)+' 开始提醒后「今年已激活」按钮才亮')+
  (d.last_activated_text?'<br>上次点「已激活」：'+esc(d.last_activated_text)+'（北京时间）':'')+'</div>'+
  '<button class="ghost" data-id="'+d.id+'" onclick="saveDomain(this.dataset.id)">保存修改</button>'+
  '<button class="danger" data-id="'+d.id+'" onclick="deleteDomain(this.dataset.id)">删除域名</button>'+
  (d.can_undo?'<button class="ghost" style="color:#dc2626;border-color:#f0c9c9" data-id="'+d.id+'" onclick="undoDomain(this.dataset.id)">点错了，恢复上一周期（'+esc(d.prev_range)+'）</button>':'')+
  '</div>';
 }).join(""):'<div class="dommeta" style="padding:10px 0">还没有添加域名，在下面手动添加。</div>';
}
function findDomain(id){return ((DATA.domain_reminders||{}).domains||[]).filter(function(x){return x.id===id;})[0];}
async function toggleDomainReminders(input){
 var on=input.checked;
 if(!on){
  // Anti-mistap: turning OFF needs a second confirmation; cancel keeps it on.
  input.checked=true;
  showDomainModal("确定关闭域名到期提醒？","关闭后，域名到期前不再发 Telegram 和方糖提醒，可能错过激活时间，域名会失效。","确定关闭",true,async function(yes){
   if(!yes)return;
   input.disabled=true;
   try{await domainPost({action:"toggle",enabled:false});msg("域名到期提醒已关闭");}
   catch(e){renderDomains(DATA.domain_reminders);msg(e.message,1);}
   input.disabled=false;
  });
  return;
 }
 input.disabled=true;
 try{await domainPost({action:"toggle",enabled:true});msg("域名到期提醒已开启");}
 catch(e){input.checked=false;document.getElementById("st_domain_on").textContent="关闭";msg(e.message,1);}
 input.disabled=false;
}
async function saveDomainLead(){
 try{await domainPost({action:"lead",lead_months:Number(v("domain_lead")||2)});msg("提前月数已保存");}
 catch(e){msg(e.message,1);}
}
async function addDomain(){
 try{await domainPost({action:"add",domain:v("nd_domain").trim(),start:v("nd_start"),expiry:v("nd_expiry")});
  document.getElementById("nd_domain").value="";setDateValue("nd_start","");setDateValue("nd_expiry","");
  msg("域名已添加");}
 catch(e){msg(e.message,1);}
}
async function saveDomain(id){
 try{await domainPost({action:"update",id:id,domain:v("dm_domain_"+id).trim(),start:v("dm_start_"+id),expiry:v("dm_expiry_"+id)});msg("域名已保存");}
 catch(e){msg(e.message,1);}
}
function deleteDomain(id){
 var d=findDomain(id);if(!d)return;
 showDomainModal("删除这个域名？",esc(d.domain)+"（"+esc(d.start)+" ～ "+esc(d.expiry)+"）<br>删除后不再提醒这个域名。","确定删除",true,async function(yes){
  if(!yes)return;
  try{await domainPost({action:"delete",id:id});msg("域名已删除");}catch(e){msg(e.message,1);}
 });
}
function activateDomain(id){
 var d=findDomain(id);if(!d||!d.can_activate)return;
 showDomainModal("确认今年已激活？",
  esc(d.domain)+"<br>"+esc(d.start)+" ～ "+esc(d.expiry)+"<br>↓ 滚到下一周期 ↓<br><b>"+esc(d.next_cycle.start)+" ～ "+esc(d.next_cycle.expiry)+"</b><br>确认后本轮提醒停止。请确认你已经在域名网站激活成功。",
  "已激活，确认",false,async function(yes){
   if(!yes)return;
   try{await domainPost({action:"activate",id:id});msg("已滚到下一周期，本轮提醒停止");}
   catch(e){msg(e.message,1);}
  });
}
async function undoDomain(id){
 try{await domainPost({action:"undo",id:id});msg("已恢复上一周期，本轮提醒继续");}
 catch(e){msg(e.message,1);}
}
async function saveAlerts(){try{await post("/api/settings/alerts",{enabled:c("a_enabled"),offline_minutes:Number(v("a_offline")||5),traffic_thresholds:v("a_thresholds").split(",").map(function(x){return Number(x.trim());}).filter(function(x){return x>0;}),telegram:{bot_token:v("a_tg_token").trim(),chat_id:v("a_tg_chat").trim()},serverchan_sendkey:v("a_sckey").trim(),webhook_url:v("a_webhook").trim()});msg("告警设置已保存");}catch(e){msg(e.message,1);}}
async function testAlerts(){try{msg("正在发送测试推送…");var d=await post("/api/settings/alerts/test",{});if(d.error)throw new Error(d.error);load();msg("测试推送已发送："+(d.channels.join("、")||"没有配置任何通道"));}catch(e){msg("测试推送失败："+e.message,1);}}
function effBg(c){var m=/^#([0-9a-fA-F]{6})$/.exec(c||"");if(!m)return"#eef1f4";var n=parseInt(m[1],16);function lin(x){x/=255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4);}var lum=0.2126*lin(n>>16&255)+0.7152*lin(n>>8&255)+0.0722*lin(n&255);return lum>0.3?c:"#eef1f4";}
function previewBg(c){if(document.documentElement.getAttribute("data-theme")!=="dark")document.body.style.background=effBg(c);}
function homeGroups(){if(!DATA.home_groups||typeof DATA.home_groups!=="object")DATA.home_groups={custom:[],orders:{}};if(!Array.isArray(DATA.home_groups.custom))DATA.home_groups.custom=[];return DATA.home_groups;}
function renderCustomGroups(){
 var box=document.getElementById("custom_groups");if(!box)return;
 var list=homeGroups().custom;
 box.innerHTML=list.length?list.map(function(g,i){
  return '<div class="cgrow"><input value="'+esc(g.name)+'" maxlength="32" aria-label="分组名" onchange="renameGroup('+i+',this.value)">'+
  '<button type="button" class="ghost" onclick="openGroupSheet('+i+')">选服务器（'+(g.members||[]).length+' 台）</button>'+
  '<button type="button" class="danger" onclick="deleteGroup('+i+')">删除</button></div>';
 }).join(""):"<small>还没有自定义分组，点下面「＋ 新增分组」建一个。</small>";
}
async function saveGroups(okText){
 try{var d=await post("/api/settings/groups",{home_groups:homeGroups()});if(d&&d.home_groups)DATA.home_groups=d.home_groups;renderCustomGroups();msg(okText||"分组已保存");}
 catch(e){msg(e.message,1);load();}
}
function renameGroup(i,name){
 var g=homeGroups().custom[i];if(!g)return;
 name=String(name||"").replace(/\\s+/g," ").trim().slice(0,32);
 if(!name){msg("分组名不能为空",1);renderCustomGroups();return;}
 g.name=name;saveGroups("分组名已保存");
}
function deleteGroup(i){
 var g=homeGroups().custom[i];if(!g)return;
 if(!confirm("删除分组「"+g.name+"」？组里的服务器会回到原来的自动分组。"))return;
 homeGroups().custom.splice(i,1);saveGroups("分组已删除，服务器已回原分组");
}
var groupPick={idx:-1,sel:{}};
function openGroupSheet(idx){
 var g=idx>=0?homeGroups().custom[idx]:null;
 groupPick={idx:idx,sel:{}};
 (g?(g.members||[]):[]).forEach(function(id){groupPick.sel[id]=1;});
 document.getElementById("group_title").textContent=g?("选服务器 · "+g.name):"新增分组";
 document.getElementById("group_name").value=g?g.name:"";
 document.getElementById("group_search").value="";
 renderGroupRows();
 document.getElementById("group_wrap").className="datewrap show";
 document.body.style.overflow="hidden";
}
function closeGroupSheet(){document.getElementById("group_wrap").className="datewrap";document.body.style.overflow="";}
function renderGroupRows(){
 var q=String(document.getElementById("group_search").value||"").trim().toLowerCase();
 var rows=(DATA.servers||[]).filter(function(sv){return !q||(srvDisplayName(sv)+" "+sv.id).toLowerCase().indexOf(q)>=0;});
 document.getElementById("group_rows").innerHTML=rows.length?rows.map(function(sv){
  var on=!!groupPick.sel[sv.id];
  return '<button type="button" class="grouprow" onclick="toggleGroupPick(\\''+esc(sv.id)+'\\')"><span class="gname">'+esc(srvDisplayName(sv))+srvIdSuffix(sv)+'</span><span class="gcheck">'+(on?"✓":"")+"</span></button>";
 }).join(""):"<small>没有符合的服务器</small>";
 var n=Object.keys(groupPick.sel).length;
 document.getElementById("group_done").textContent=(groupPick.idx>=0?"完成":"创建分组")+"（"+n+" 台）";
}
function toggleGroupPick(id){if(groupPick.sel[id])delete groupPick.sel[id];else groupPick.sel[id]=1;renderGroupRows();}
function confirmGroupSheet(){
 var name=String(document.getElementById("group_name").value||"").replace(/\\s+/g," ").trim().slice(0,32);
 if(!name){msg("先填分组名",1);document.getElementById("group_name").focus();return;}
 var members=Object.keys(groupPick.sel);
 var hg=homeGroups();
 hg.custom.forEach(function(g,i){if(i!==groupPick.idx)g.members=(g.members||[]).filter(function(id){return members.indexOf(id)<0;});});
 if(groupPick.idx>=0){hg.custom[groupPick.idx].name=name;hg.custom[groupPick.idx].members=members;}
 else hg.custom.push({id:"g"+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:name,members:members});
 closeGroupSheet();
 saveGroups(groupPick.idx>=0?"分组已保存":"分组已创建，首页「按种类」里看");
}
async function saveAppearance(){try{await post("/api/settings/appearance",{site_title:v("s_title"),bg_color:v("s_bg"),group_labels:{oracle:v("s_gl_oracle"),aws:v("s_gl_aws"),vps:v("s_gl_vps")}}).then(function(d){if(d&&d.group_labels){document.getElementById("s_gl_oracle").value=d.group_labels.oracle;document.getElementById("s_gl_aws").value=d.group_labels.aws;document.getElementById("s_gl_vps").value=d.group_labels.vps;}});if(document.documentElement.getAttribute("data-theme")!=="dark")document.body.style.background=effBg(v("s_bg"));document.documentElement.style.setProperty("--panel-bg",effBg(v("s_bg")));document.getElementById("s_bg").value=effBg(v("s_bg"));var m=document.getElementById("appearance_msg");if(m){m.textContent="外观已保存，背景已生效";m.className="msg";}msg("外观已保存，背景已生效");}catch(e){var m2=document.getElementById("appearance_msg");if(m2){m2.textContent="保存失败："+e.message;m2.className="msg err";}msg(e.message,1);}}
async function savePassword(){try{await post("/api/settings/password",{username:v("p_user"),current_password:v("p_cur"),new_password:v("p_new")});msg("登录账号已修改，下次登录用新密码");}catch(e){msg(e.message,1);}}
async function exportBackup(){
 try{
  msg("正在导出…");
  var offset=0,out=null,hist=[],reps=[];
  while(true){
   var d=await api("/api/settings/export?history=1&limit=2000&offset="+offset+(offset?"&aux=0":""));
   if(!out)out=d;
   hist=hist.concat(d.history||[]);reps=reps.concat(d.reports||[]);
   var next=Math.max(d.history_next_offset==null?-1:d.history_next_offset,d.reports_next_offset==null?-1:d.reports_next_offset);
   if(next<0)break;
   offset=next;msg("正在导出…历史 "+hist.length+"/"+(d.history_total||0)+" 行");
  }
  out.history=hist;out.reports=reps;
  // Browser-local page prefs ride along so a restore looks identical:
  // home manual/kind mode, events log visibility, compare exclusions.
  try{
   out.settings=out.settings||{};
   var bp={};
   ["home_view_mode","events_visible","cmp_excluded_servers"].forEach(function(k){
    var val=localStorage.getItem(k);if(val!=null)bp[k]=val;
   });
   out.settings.browser_prefs=bp;
  }catch(e){}
  delete out.history_total;delete out.history_offset;delete out.history_next_offset;
  delete out.reports_total;delete out.reports_offset;delete out.reports_next_offset;
  var blob=new Blob([JSON.stringify(out,null,2)],{type:"application/json"});
  var bj=new Date(Date.now()+8*3600*1000),p2=function(n){return String(n).padStart(2,"0");};
  var fname="vps-panel-cf-备份-"+bj.getUTCFullYear()+p2(bj.getUTCMonth()+1)+p2(bj.getUTCDate())+"-"+p2(bj.getUTCHours())+p2(bj.getUTCMinutes())+p2(bj.getUTCSeconds())+".json";
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=fname;a.click();
  msg("导出完成：历史 "+hist.length+" 行，SLA 记录 "+reps.length+" 行");
 }catch(e){msg(e.message,1);}
}
function imsg(t,err){var m=document.getElementById("import_msg");if(m){m.textContent=t;m.className="msg"+(err?" err":"");}msg(t,err);}
async function importFile(input){
 var file=input&&input.files&&input.files[0];
 if(!file)return;
 try{
  imsg("正在读取文件 "+file.name+" …");
  var raw;
  if(file.text)raw=await file.text();
  else raw=await new Promise(function(resolve,reject){
   var reader=new FileReader();
   reader.onload=function(){resolve(String(reader.result||""));};
   reader.onerror=function(){reject(new Error("文件读取失败，请重新选取"));};
   reader.readAsText(file);
  });
  await importBackup(raw,file.name);
 }catch(e){imsg("导入失败："+e.message,1);}
 if(input)input.value=""; // allow picking the same file again
}
async function importBackup(rawOverride,sourceName){
 var btn=document.getElementById("import_btn"),fileBtn=document.getElementById("import_file_btn");
 if(btn&&btn.disabled)return;
 if(btn)btn.disabled=true;
 if(fileBtn)fileBtn.disabled=true;
 try{
  imsg(sourceName?("正在导入文件 "+sourceName+"，请稍等…"):"正在导入，请稍等…");
  await new Promise(function(r){setTimeout(r,30);}); // let the status paint before parsing a big paste/file
  var raw=(rawOverride==null?v("import_text"):String(rawOverride)).trim();
  if(!raw)throw new Error(sourceName?"选取的文件是空的":"导入框是空的，先选取文件或把备份 JSON 粘贴进来");
  var data;
  try{data=JSON.parse(raw);}catch(e){throw new Error(sourceName?"选取的文件不是完整的 JSON，请确认选的是备份文件":"粘贴的内容不是完整的 JSON（可能没复制全），请重新全选复制再粘贴");}
  if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("导入内容格式不对（应为 JSON 对象）");
  var size=new Blob([JSON.stringify(data)]).size;
  var d;
  if(size<=900000){
   d=await post("/api/settings/import",data);
  }else{
   // Big backup: base first (servers/settings/events/alert-dedup), then
   // history and SLA reports in <1MB chunks. Each chunk is one transaction.
   var hist=data.history||[],reps=data.reports||[];
   var base=Object.assign({},data,{history:undefined,reports:undefined,replace_aux:true});
   imsg("备份较大，正在分批导入…");
   d=await post("/api/settings/import",base);
   var i;
   for(i=0;i<hist.length;i+=500){await post("/api/settings/import",{chunk:true,history:hist.slice(i,i+500)});imsg("正在导入历史 "+Math.min(i+500,hist.length)+"/"+hist.length+" 行");}
   for(i=0;i<reps.length;i+=500){await post("/api/settings/import",{chunk:true,reports:reps.slice(i,i+500)});imsg("正在导入 SLA 记录 "+Math.min(i+500,reps.length)+"/"+reps.length+" 行");}
  }
  try{
   var bp2=data&&data.settings&&data.settings.browser_prefs;
   if(bp2&&typeof bp2==="object"){
    ["home_view_mode","events_visible","cmp_excluded_servers"].forEach(function(k){
     if(typeof bp2[k]==="string")localStorage.setItem(k,bp2[k]);
    });
   }
  }catch(e){}
  imsg("导入完成：服务器 "+d.servers+" 台"+(d.must_reset_password?"；旧密码无法迁移，请打开 /setup 用设置口令重设密码":(d.login_preserved?"；登录账号保持不变":"")));
  load().catch(function(){});
 }catch(e){imsg("导入失败："+e.message,1);}
 if(btn)btn.disabled=false;
 if(fileBtn)fileBtn.disabled=false;
}
// Apple-style switch: drag the knob (pointer capture, follows finger),
// release past halfway settles on/off; a plain tap toggles. The 开启/关闭
// text syncs through the checkbox change event.
document.addEventListener("pointerdown",function(ev){
 var sw=ev.target.closest?ev.target.closest(".switch"):null;
 if(!sw)return;
 var input=sw.querySelector("input[type=checkbox]"),knob=sw.querySelector(".knob"),track=sw.querySelector(".track");
 if(!input||!knob)return;
 ev.preventDefault();
 var startX=ev.clientX,startOn=input.checked,moved=false,pos=startOn?20:0;
 sw.classList.add("dragging");
 try{sw.setPointerCapture(ev.pointerId);}catch(e){}
 function onMove(e2){
  var dx=e2.clientX-startX;
  if(Math.abs(dx)>3)moved=true;
  pos=Math.max(0,Math.min(20,(startOn?20:0)+dx));
  knob.style.transform="translateX("+pos+"px)";
  if(track)track.style.background=pos>10?"#30d158":"#e9e9ea";
 }
 function onUp(){
  sw.removeEventListener("pointermove",onMove);
  sw.removeEventListener("pointerup",onUp);
  sw.removeEventListener("pointercancel",onUp);
  sw.classList.remove("dragging");
  knob.style.transform="";if(track)track.style.background="";
  var next=moved?(pos>10):!startOn;
  if(next!==input.checked){input.checked=next;input.dispatchEvent(new Event("change",{bubbles:true}));}
 }
 sw.addEventListener("pointermove",onMove);
 sw.addEventListener("pointerup",onUp);
 sw.addEventListener("pointercancel",onUp);
});
document.addEventListener("click",function(ev){
 // The pointer handler above already toggled; stop the label default toggle.
 if(ev.target.closest&&ev.target.closest(".switch"))ev.preventDefault();
},true);
// 左边缘右滑返回首页：与详情/对比页同一套 iOS 跟手动画
// (1:1 跟手、底下首页视差 -30%→0、遮罩 .25→0、松手过四成宽或
//  速度 >0.55px/ms 顺势退出、280ms cubic-bezier(.32,.72,.35,1)、
//  竖滑意图取消、动画后抑制误触点击)。设置是独立页，动画滑出后跳首页。
var swipeBusy=false,edgeSwipe=null,swipeSuppressClickUntil=0;
document.addEventListener("click",function(e){
 if(Date.now()<swipeSuppressClickUntil){e.preventDefault();e.stopPropagation();}
},true);
function swipeSetX(g,dx){
 var p=Math.max(0,Math.min(1,dx/g.W));
 g.wrap.style.transform="translate3d("+dx+"px,0,0)";
 g.home.style.transform="translateX("+(-30+30*p)+"%)";
 g.dim.style.opacity=(0.25*(1-p)).toFixed(3);
}
function swipeSetup(g){
 var wrap=document.querySelector(".wrap");
 var cs=getComputedStyle(document.body);
 g.wrap=wrap;g.W=window.innerWidth||document.documentElement.clientWidth;
 var home=document.createElement("div");
 home.style.cssText="position:fixed;top:0;left:0;right:0;bottom:0;z-index:40;pointer-events:none;will-change:transform;padding:20px 18px;background:"+cs.backgroundColor;
 home.innerHTML='<div style="font-size:17px;font-weight:600;color:#3a4656">__SITE_TITLE__</div>';
 var dim=document.createElement("div");
 dim.style.cssText="position:fixed;top:0;left:0;right:0;bottom:0;background:#000;opacity:.25;z-index:41;pointer-events:none;will-change:opacity";
 g.home=home;g.dim=dim;
 document.body.appendChild(home);document.body.appendChild(dim);
 document.body.style.overflowX="hidden";
 wrap.style.position="relative";wrap.style.zIndex="42";
 wrap.style.background=cs.backgroundColor;
 wrap.style.boxShadow="-12px 0 24px rgba(0,0,0,.18)";
 wrap.style.willChange="transform";
 swipeSetX(g,0);
}
function swipeCleanup(g,goHome){
 if(!g||g.cleaned)return;g.cleaned=true;
 if(goHome){location.href="/";return;}
 try{
  if(g.dim&&g.dim.parentNode)g.dim.parentNode.removeChild(g.dim);
  if(g.home&&g.home.parentNode)g.home.parentNode.removeChild(g.home);
  if(g.wrap){g.wrap.style.position="";g.wrap.style.zIndex="";g.wrap.style.background="";g.wrap.style.boxShadow="";g.wrap.style.willChange="";g.wrap.style.transform="";g.wrap.style.transition="";}
  document.body.style.overflowX="";
 }catch(err){}
 edgeSwipe=null;swipeBusy=false;
}
function swipeFinish(g,goHome){
 swipeSuppressClickUntil=Date.now()+400;
 var done=false;
 function fin(){if(!done){done=true;swipeCleanup(g,goHome);}}
 try{
  var tr="transform .28s cubic-bezier(.32,.72,.35,1)";
  g.wrap.style.transition=tr;g.home.style.transition=tr;g.dim.style.transition="opacity .28s";
  g.wrap.addEventListener("transitionend",fin);
  swipeSetX(g,goHome?g.W:0);
  setTimeout(fin,340);
 }catch(err){fin();}
}
document.addEventListener("touchstart",function(e){
 if(document.getElementById("date_wrap").className.indexOf("show")>=0)return;
 if(swipeBusy||edgeSwipe)return;
 if(e.touches.length!==1)return;
 var t=e.touches[0];
 if(!t||t.clientX>24)return;
 edgeSwipe={id:t.identifier,x0:t.clientX,y0:t.clientY,dx:0,locked:false,samples:[{x:t.clientX,t:Date.now()}]};
},{passive:true});
document.addEventListener("touchmove",function(e){
 var g=edgeSwipe;if(!g)return;
 var t=null;
 for(var i=0;i<e.touches.length;i++)if(e.touches[i].identifier===g.id)t=e.touches[i];
 if(!t)return;
 var dx=t.clientX-g.x0,dy=t.clientY-g.y0;
 if(!g.locked){
  if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){edgeSwipe=null;return;}
  if(dx<=10||dx<=Math.abs(dy))return;
  try{g.locked=true;swipeBusy=true;swipeSetup(g);}catch(err){swipeCleanup(g,false);return;}
 }
 if(e.cancelable)e.preventDefault();
 g.dx=Math.max(0,Math.min(g.W,dx));
 g.samples.push({x:t.clientX,t:Date.now()});
 while(g.samples.length>2&&Date.now()-g.samples[0].t>120)g.samples.shift();
 try{swipeSetX(g,g.dx);}catch(err){swipeCleanup(g,false);}
},{passive:false});
function swipeEnd(e,cancelled){
 var g=edgeSwipe;if(!g)return;
 var t=null;
 for(var i=0;i<e.changedTouches.length;i++)if(e.changedTouches[i].identifier===g.id)t=e.changedTouches[i];
 if(!t)return;
 if(!g.locked){edgeSwipe=null;return;}
 edgeSwipe=null;
 g.dx=Math.max(0,Math.min(g.W,t.clientX-g.x0));
 g.samples.push({x:t.clientX,t:Date.now()});
 while(g.samples.length>1&&Date.now()-g.samples[0].t>120)g.samples.shift();
 var v=0,s=g.samples;
 if(s.length>=2&&s[s.length-1].t>s[0].t)v=(s[s.length-1].x-s[0].x)/(s[s.length-1].t-s[0].t);
 swipeFinish(g,!cancelled&&(g.dx>g.W*0.4||v>0.55));
}
document.addEventListener("touchend",function(e){swipeEnd(e,false);},{passive:true});
document.addEventListener("touchcancel",function(e){swipeEnd(e,true);},{passive:true});

document.addEventListener("keydown",function(ev){
 if(ev.key==="Escape"&&document.getElementById("date_wrap").className.indexOf("show")>=0)closeDatePicker();
});
(function(){
 var handle=document.getElementById("date_handle"),startY=null;
 if(!handle)return;
 handle.addEventListener("touchstart",function(e){if(e.touches.length===1)startY=e.touches[0].clientY;},{passive:true});
 handle.addEventListener("touchmove",function(e){
  if(startY==null||e.touches.length!==1)return;
  if(e.touches[0].clientY-startY>60){startY=null;closeDatePicker();}
 },{passive:true});
 handle.addEventListener("touchend",function(){startY=null;},{passive:true});
})();
function logout(){fetch("/logout",{method:"POST"}).then(function(){location.href="/login";});}
load().catch(function(e){msg(e.message,1);});
</script></body></html>`;

export const SETUP_HTML = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="__APP_NAME__">
<meta name="application-name" content="__APP_NAME__">
<meta name="theme-color" content="#eef1f4">
<link rel="manifest" href="/manifest.webmanifest?v=__VERSION__">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=__VERSION__">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=__VERSION__">
<link rel="icon" href="/favicon.ico?v=__VERSION__">
<title>__SITE_TITLE__</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;background:#eef1f4;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh}
.card{background:#fff;border-radius:14px;padding:28px 24px;width:min(340px,88vw);box-shadow:0 4px 24px rgba(0,0,0,.08)}
h1{font-size:19px;margin:0 0 8px;text-align:center}label{display:block;font-size:13px;color:#666;margin:12px 0 6px}
input{width:100%;box-sizing:border-box;padding:11px;border:1px solid #d5dae0;border-radius:9px;font-size:16px}
button{width:100%;margin-top:20px;padding:12px;border:0;border-radius:9px;background:#2563eb;color:#fff;font-size:16px}
.pw{position:relative}.pw input{padding-right:46px}.pw .eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:38px;height:34px;margin:0;padding:0;background:transparent;color:#8a97a5;display:flex;align-items:center;justify-content:center;border-radius:8px}.pw .eye svg{width:22px;height:22px}.pw .eye.on{color:#2563eb}.pw .eye .slash{display:block}.pw .eye.on .slash{display:none}
.err{color:#d33;font-size:13px;min-height:18px;text-align:center}.tip{color:#999;font-size:12px;text-align:center;margin-top:14px}
@media(prefers-color-scheme:dark){body{background:#000}.card{background:#1c1c1e}h1{color:#fff}input{background:#2c2c2e;border-color:#38383a;color:#fff}}</style></head>
<body><form class="card" method="post" action="/setup">
<h1>设置面板登录密码</h1><div class="err">__SETUP_ERROR__</div>
<label>用户名</label><input name="username" autocomplete="username" autocapitalize="off" required>
<label>密码（支持特殊符号）</label><div class="pw"><input name="password" type="password" autocomplete="new-password" required><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div>
<label>再输一遍密码</label><div class="pw"><input name="password2" type="password" autocomplete="new-password" required><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div>
<label>设置口令（部署时设了 SETUP_TOKEN 才填）</label><div class="pw"><input name="setup_token" type="password" autocomplete="off"><button type="button" class="eye" aria-label="显示或隐藏" title="显示/隐藏" onclick="togglePw(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line class="slash" x1="4" y1="20" x2="20" y2="4"/></svg></button></div>
<button type="submit">保存并登录</button>
<div class="tip">只在还没设密码、或导入旧数据后需要重设密码时可用</div>
</form><script>function togglePw(btn){var inp=btn.parentNode.querySelector("input");if(!inp)return;var show=inp.type==="password";inp.type=show?"text":"password";btn.classList.toggle("on",show);btn.setAttribute("aria-label",show?"隐藏":"显示");}
</script></body></html>`;
