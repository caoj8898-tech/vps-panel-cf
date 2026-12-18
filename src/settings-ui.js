// Settings page: replaces the old setup.sh menu. Apple classic switches
// (pill track, draggable knob with pointer capture, green #30d158 when on).
export const SETTINGS_HTML = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>设置 - __SITE_TITLE__</title>
<style>
*{box-sizing:border-box}body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:__BG_COLOR__;color:#2b3440;margin:0;padding:18px}
.wrap{max-width:980px;margin:0 auto}h1{font-size:18px}h2{font-size:15px;margin:0 0 10px}
.card{background:#fff;border:1px solid #dde4ea;border-radius:14px;padding:16px;margin:0 0 14px}
label{display:block;font-size:12.5px;color:#54687c;margin:10px 0 4px}
input,select,textarea{width:100%;padding:9px;border:1px solid #d5dae0;border-radius:9px;font-size:15px;background:#fff;color:#2b3440}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0 14px}
button{border:0;border-radius:9px;background:#2563eb;color:#fff;font-size:14px;padding:9px 16px;cursor:pointer;margin:12px 8px 0 0}
button.ghost{background:#fff;color:#2563eb;border:1px solid #c9d8e6}button.danger{background:#dc2626}
a{color:#2563eb;text-decoration:none}.row{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:8px 0;border-top:1px dashed #edf1f4}
.msg{font-size:13px;color:#1d9e5f;min-height:18px}.err{color:#d33}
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
small{color:#8a97a5}code{word-break:break-all}
@media(prefers-color-scheme:dark){body{background:#000;color:#e5e5ea}.card{background:#1c1c1e;border-color:#38383a}input,select,textarea{background:#2c2c2e;border-color:#38383a;color:#fff}label{color:#aeaeb2}button.ghost{background:#1c1c1e}.srv{border-color:#38383a}}
</style></head><body><div class="wrap">
<h1><a href="/">‹ 返回</a> 设置</h1><div class="msg" id="msg"></div>

<div class="card"><h2>待绑定的 Agent</h2><div id="pairing">加载中…</div>
<small>批准时只能绑到已有服务器；没有档案先在下面「新建服务器」建档，再回来批准。</small></div>

<div class="card"><h2>服务器</h2><div id="servers">加载中…</div>
<details class="srv"><summary>新建服务器（建档）</summary>
<div class="grid">
<div><label>ID（英文/数字/-/_，建好不能改）</label><input id="n_id" placeholder="oracle"></div>
<div><label>名称</label><input id="n_name" placeholder="甲骨文-圣何塞"></div>
<div><label>国家代码（两位，如 us）</label><input id="n_country" maxlength="2"></div>
<div><label>月流量上限 GB（0=不限）</label><input id="n_quota" type="number" step="any" value="0"></div>
<div><label>计费方式</label><select id="n_mode"><option value="tx">仅出站 (Tx)</option><option value="rx">仅入站 (Rx)</option><option value="both">双向</option><option value="max">双向取大</option></select></div>
<div><label>每月重置日（1-28）</label><input id="n_reset" type="number" min="1" max="28" value="1"></div>
<div><label>重置时区</label><select id="n_tz"><option value="local">北京时间</option><option value="utc">UTC</option></select></div>
<div><label>到期日（可空）</label><input id="n_expire" type="date"></div>
</div><button onclick="createServer()">新建服务器</button></details>
<small>排序：在首页点「排序」拖动卡片即可，松手自动保存。</small></div>

<div class="card"><h2>告警推送</h2>
<div class="swrow"><span>开启告警</span><span class="swstate" id="st_a_enabled">开启</span><label class="switch"><input type="checkbox" id="a_enabled" checked onchange="document.getElementById('st_a_enabled').textContent=this.checked?'开启':'关闭'"><span class="track"></span><span class="knob"></span></label></div>
<div class="grid">
<div><label>离线判定（分钟没上报）</label><input id="a_offline" type="number" min="1" value="5"></div>
<div><label>流量阈值 %（逗号分隔）</label><input id="a_thresholds" value="80,90,100"></div>
<div><label>Telegram Bot Token</label><input id="a_tg_token" autocomplete="off"></div>
<div><label>Telegram Chat ID</label><input id="a_tg_chat"></div>
<div><label>Server酱 SendKey</label><input id="a_sckey" autocomplete="off"></div>
<div><label>通用 Webhook 地址</label><input id="a_webhook" placeholder="https://…"></div>
</div><button onclick="saveAlerts()">保存告警设置</button><button class="ghost" onclick="testAlerts()">发送测试推送</button></div>

<div class="card"><h2>外观</h2><div class="grid">
<div><label>面板标题</label><input id="s_title"></div>
<div><label>背景颜色（如 #eef1f4）</label><input id="s_bg" type="color"></div></div>
<button onclick="saveAppearance()">保存外观</button></div>

<div class="card"><h2>登录账号</h2><div class="grid">
<div><label>用户名</label><input id="p_user"></div>
<div><label>当前密码</label><input id="p_cur" type="password" autocomplete="current-password"></div>
<div><label>新密码（支持特殊符号）</label><input id="p_new" type="password" autocomplete="new-password"></div></div>
<button onclick="savePassword()">修改登录账号</button></div>

<div class="card"><h2>备份导出 / 导入</h2>
<button class="ghost" onclick="exportBackup()">导出备份 JSON</button>
<label>导入（粘贴备份 JSON，或旧面板 config.json 内容；导入会覆盖服务器与设置）</label>
<textarea id="import_text" rows="6" placeholder="粘贴 JSON"></textarea>
<button onclick="importBackup()">导入</button>
<small>备份含服务器、历史、SLA、事件和告警状态；再大也会自动分页导出、分批导入。备份里含服务器 Token 和推送密钥，别发给别人。</small></div>
</div>
<script>
var DATA=null;
function msg(t,err){var m=document.getElementById("msg");m.textContent=t;m.className="msg"+(err?" err":"");}
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
async function api(path,opt){var r=await fetch(path,opt||{});var d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.error||("请求失败 "+r.status));return d;}
function post(path,body){return api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});}
function sw(id,on){return '<span class="swstate" id="st_'+id+'">'+(on?"开启":"关闭")+'</span><label class="switch"><input type="checkbox" id="'+id+'"'+(on?" checked":"")+' onchange="document.getElementById(\'st_'+id+'\').textContent=this.checked?\'开启\':\'关闭\'"><span class="track"></span><span class="knob"></span></label>';}
async function load(){
 DATA=await api("/api/settings");
 document.getElementById("s_title").value=DATA.site_title||"";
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
 renderPairing();renderServers();
}
function renderPairing(){
 var box=document.getElementById("pairing"),list=DATA.pairing||[];
 if(!list.length){box.innerHTML="<small>暂无等待绑定的 Agent</small>";return;}
 var opts=(DATA.servers||[]).map(function(s){return '<option value="'+esc(s.id)+'">'+esc(s.name)+"（"+esc(s.id)+"）</option>";}).join("");
 box.innerHTML=list.map(function(p,i){
  return '<div class="row"><span>'+esc(p.hostname)+"（"+esc(p.ip)+"）</span>"+
  '<span><select id="pair_sel_'+i+'" style="width:auto">'+opts+'</select> '+
  '<button onclick="approvePair('+i+')">绑到已有服务器</button>'+
  '<button class="danger" onclick="rejectPair('+i+')">拒绝</button></span></div>';
 }).join("")+(opts?"":'<div class="err">还没有服务器档案，先在下面新建服务器再批准。</div>');
}
async function approvePair(i){try{await post("/api/pairing/approve",{agent_id:DATA.pairing[i].agent_id,server_id:document.getElementById("pair_sel_"+i).value});msg("已绑定，Agent 约 1 分钟内开始上报");load();}catch(e){msg(e.message,1);}}
async function rejectPair(i){try{await post("/api/pairing/reject",{agent_id:DATA.pairing[i].agent_id});msg("已拒绝");load();}catch(e){msg(e.message,1);}}
function srvForm(s){
 var th=s.throttle||{},co=s.cutoff||{};
 return '<details class="srv"><summary>'+esc(s.name)+"（"+esc(s.id)+"）</summary>"+
 '<div class="grid">'+
 '<div><label>名称</label><input id="f_name_'+s.id+'" value="'+esc(s.name)+'"></div>'+
 '<div><label>国家代码</label><input id="f_country_'+s.id+'" maxlength="2" value="'+esc(s.country||"")+'"></div>'+
 '<div><label>月流量上限 GB</label><input id="f_quota_'+s.id+'" type="number" step="any" value="'+(s.quota_gb||0)+'"></div>'+
 '<div><label>计费方式</label><select id="f_mode_'+s.id+'">'+["tx","rx","both","max"].map(function(m){return '<option value="'+m+'"'+(s.net_mode===m?" selected":"")+">"+({tx:"仅出站 (Tx)",rx:"仅入站 (Rx)",both:"双向",max:"双向取大"})[m]+"</option>";}).join("")+'</select></div>'+
 '<div><label>每月重置日（1-28）</label><input id="f_reset_'+s.id+'" type="number" min="1" max="28" value="'+(s.reset_day||1)+'"></div>'+
 '<div><label>重置时区</label><select id="f_tz_'+s.id+'"><option value="local"'+(s.period_tz!=="utc"?" selected":"")+'>北京时间</option><option value="utc"'+(s.period_tz==="utc"?" selected":"")+'>UTC</option></select></div>'+
 '<div><label>到期日（清空=无限期）</label><input id="f_expire_'+s.id+'" type="date" value="'+esc(s.expire_date||"")+'"></div>'+
 '<div><label>手动开通日期（存活天数用，清空=自动识别）</label><input id="f_created_'+s.id+'" type="date" value="'+esc(s.created_manual||"")+'"></div>'+
 '<div><label>本周期已用起点 GB（留空不改）</label><input id="f_offset_'+s.id+'" type="number" step="any" placeholder="如 12.5"></div>'+
 '<div><label>限速触发 %</label><input id="f_thpct_'+s.id+'" type="number" step="any" value="'+(th.pct==null?80:th.pct)+'"></div>'+
 '<div><label>限速 Mbps</label><input id="f_thmbps_'+s.id+'" type="number" step="any" value="'+(th.mbps==null?5:th.mbps)+'"></div>'+
 '<div><label>断流触发 %</label><input id="f_copct_'+s.id+'" type="number" step="any" value="'+(co.pct==null?95:co.pct)+'"></div>'+
 '</div>'+
 '<div class="swrow"><span>显示存活天数</span>'+sw("f_alive_"+s.id,!!s.show_alive)+'</div>'+
 '<div class="swrow"><span>流量达标自动限速</span>'+sw("f_then_"+s.id,!!th.enabled)+'</div>'+
 '<div class="swrow"><span>流量达标保底断流</span>'+sw("f_coen_"+s.id,!!co.enabled)+'</div>'+
 '<label>Agent Token</label><code>'+esc(s.token||"")+'</code><br>'+
 '<button onclick="saveServer(\\''+s.id+'\\')">保存</button>'+
 '<button class="ghost" onclick="rotateToken(\\''+s.id+'\\')">换 Token</button>'+
 '<button class="danger" onclick="deleteServer(\\''+s.id+'\\')">删除服务器</button></details>';
}
function renderServers(){document.getElementById("servers").innerHTML=(DATA.servers||[]).map(srvForm).join("")||"<small>还没有服务器，先在下面新建。</small>";}
function v(id){return document.getElementById(id).value;}
function c(id){return document.getElementById(id).checked;}
async function createServer(){try{var d=await post("/api/settings/servers",{id:v("n_id").trim(),name:v("n_name").trim(),country:v("n_country").trim(),quota_gb:Number(v("n_quota")||0),net_mode:v("n_mode"),reset_day:Number(v("n_reset")||1),period_tz:v("n_tz"),expire_date:v("n_expire")});msg("已建档 "+d.server.id+"，Token 已生成（展开服务器可看）");load();}catch(e){msg(e.message,1);}}
async function saveServer(id){try{var body={name:v("f_name_"+id),country:v("f_country_"+id),quota_gb:Number(v("f_quota_"+id)||0),net_mode:v("f_mode_"+id),reset_day:Number(v("f_reset_"+id)||1),period_tz:v("f_tz_"+id),expire_date:v("f_expire_"+id),created_manual:v("f_created_"+id),show_alive:c("f_alive_"+id),throttle:{enabled:c("f_then_"+id),pct:Number(v("f_thpct_"+id)||80),mbps:Number(v("f_thmbps_"+id)||5)},cutoff:{enabled:c("f_coen_"+id),pct:Number(v("f_copct_"+id)||95)}};var off=v("f_offset_"+id);if(off!=="")body.used_offset_gb=Number(off);await api("/api/settings/servers/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});msg("已保存 "+id);load();}catch(e){msg(e.message,1);}}
async function rotateToken(id){if(!confirm("换 Token 后旧 Token 立即失效，Agent 要重新绑定或改配置。确定？"))return;try{await api("/api/settings/servers/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({rotate_token:true})});msg("Token 已更换");load();}catch(e){msg(e.message,1);}}
async function deleteServer(id){if(!confirm("删除服务器 "+id+"？它的历史数据也会删。"))return;try{await api("/api/settings/servers/"+encodeURIComponent(id),{method:"DELETE"});msg("已删除 "+id);load();}catch(e){msg(e.message,1);}}
async function saveAlerts(){try{await post("/api/settings/alerts",{enabled:c("a_enabled"),offline_minutes:Number(v("a_offline")||5),traffic_thresholds:v("a_thresholds").split(",").map(function(x){return Number(x.trim());}).filter(function(x){return x>0;}),telegram:{bot_token:v("a_tg_token").trim(),chat_id:v("a_tg_chat").trim()},serverchan_sendkey:v("a_sckey").trim(),webhook_url:v("a_webhook").trim()});msg("告警设置已保存");}catch(e){msg(e.message,1);}}
async function testAlerts(){try{var d=await post("/api/settings/alerts/test",{});msg("测试推送已发送："+(d.channels.join("、")||"没有配置任何通道"));}catch(e){msg(e.message,1);}}
async function saveAppearance(){try{await post("/api/settings/appearance",{site_title:v("s_title"),bg_color:v("s_bg")});msg("外观已保存，刷新首页看效果");}catch(e){msg(e.message,1);}}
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
  delete out.history_total;delete out.history_offset;delete out.history_next_offset;
  delete out.reports_total;delete out.reports_offset;delete out.reports_next_offset;
  var blob=new Blob([JSON.stringify(out,null,2)],{type:"application/json"});
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="vps-panel-cf-backup.json";a.click();
  msg("导出完成：历史 "+hist.length+" 行，SLA 记录 "+reps.length+" 行");
 }catch(e){msg(e.message,1);}
}
async function importBackup(){
 try{
  var data=JSON.parse(v("import_text"));
  var size=new Blob([JSON.stringify(data)]).size;
  var d;
  if(size<=900000){
   d=await post("/api/settings/import",data);
  }else{
   // Big backup: base first (servers/settings/events/alert-dedup), then
   // history and SLA reports in <1MB chunks. Each chunk is one transaction.
   var hist=data.history||[],reps=data.reports||[];
   var base=Object.assign({},data,{history:undefined,reports:undefined,replace_aux:true});
   msg("备份较大，正在分批导入…");
   d=await post("/api/settings/import",base);
   var i;
   for(i=0;i<hist.length;i+=500){await post("/api/settings/import",{chunk:true,history:hist.slice(i,i+500)});msg("正在导入历史 "+Math.min(i+500,hist.length)+"/"+hist.length+" 行");}
   for(i=0;i<reps.length;i+=500){await post("/api/settings/import",{chunk:true,reports:reps.slice(i,i+500)});msg("正在导入 SLA 记录 "+Math.min(i+500,reps.length)+"/"+reps.length+" 行");}
  }
  msg("导入完成：服务器 "+d.servers+" 台"+(d.must_reset_password?"；旧密码无法迁移，请用 /setup 重设密码":""));
  load();
 }catch(e){msg(e.message,1);}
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
load().catch(function(e){msg(e.message,1);});
</script></body></html>`;

export const SETUP_HTML = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>首次设置 - __SITE_TITLE__</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;background:#eef1f4;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh}
.card{background:#fff;border-radius:14px;padding:28px 24px;width:min(340px,88vw);box-shadow:0 4px 24px rgba(0,0,0,.08)}
h1{font-size:19px;margin:0 0 8px;text-align:center}label{display:block;font-size:13px;color:#666;margin:12px 0 6px}
input{width:100%;box-sizing:border-box;padding:11px;border:1px solid #d5dae0;border-radius:9px;font-size:16px}
button{width:100%;margin-top:20px;padding:12px;border:0;border-radius:9px;background:#2563eb;color:#fff;font-size:16px}
.err{color:#d33;font-size:13px;min-height:18px;text-align:center}.tip{color:#999;font-size:12px;text-align:center;margin-top:14px}
@media(prefers-color-scheme:dark){body{background:#000}.card{background:#1c1c1e}h1{color:#fff}input{background:#2c2c2e;border-color:#38383a;color:#fff}}</style></head>
<body><form class="card" method="post" action="/setup">
<h1>设置面板登录密码</h1><div class="err">__SETUP_ERROR__</div>
<label>用户名</label><input name="username" autocomplete="username" autocapitalize="off" required>
<label>密码（支持特殊符号）</label><input name="password" type="password" autocomplete="new-password" required>
<label>再输一遍密码</label><input name="password2" type="password" autocomplete="new-password" required>
<label>设置口令（部署时设了 SETUP_TOKEN 才填）</label><input name="setup_token" autocomplete="off">
<button type="submit">保存并登录</button>
<div class="tip">只在还没设密码、或导入旧数据后需要重设密码时可用</div>
</form></body></html>`;
