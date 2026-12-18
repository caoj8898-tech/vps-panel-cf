#!/usr/bin/env node
// 把旧 vps-panel 的 config.json（+ 可选历史 JSON）导入 vps-panel-cf。
// 用法:
//   PANEL_URL=https://panel.example.com PANEL_USER=admin PANEL_PASS='密码' \
//     node scripts/import-from-panel.mjs /path/to/config.json [history.json]
//   node scripts/import-from-panel.mjs --dry-run /path/to/config.json [history.json]
//
// history.json 格式: 数组，每行 {server_id, ts, cpu_pct, mem_pct, disk_pct,
//   rx_speed, tx_speed, ping1, ping2, ping3, loss1, loss2, loss3}
// 旧面板机上导出历史（在 panel.db 所在目录执行）:
//   sqlite3 panel.db "SELECT json_group_array(json_object(
//     'server_id',server_id,'ts',ts,'cpu_pct',cpu_pct,'mem_pct',mem_pct,
//     'disk_pct',disk_pct,'rx_speed',rx_speed,'tx_speed',tx_speed,
//     'ping1',ping1,'ping2',ping2,'ping3',ping3,
//     'loss1',loss1,'loss2',loss2,'loss3',loss3)) FROM history;" > history.json
// 历史按每批 500 行分批导入（单次请求有 1MB 上限）。
// 注意: 面板已有可用登录时导入保留当前账号；只有无可用登录且旧密码是 scrypt 时才要打开 /setup 重设。
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const files = args.filter((a) => a !== "--dry-run");
if (!files[0]) {
  console.error("用法: node scripts/import-from-panel.mjs [--dry-run] config.json [history.json]");
  process.exit(2);
}
const config = JSON.parse(readFileSync(files[0], "utf8"));
const history = files[1] ? JSON.parse(readFileSync(files[1], "utf8")) : [];
const servers = config.servers || [];
console.log(`config: 服务器 ${servers.length} 台 (${servers.map((s) => s.id).join(", ")})`);
console.log(`history: ${history.length} 行`);
console.log(`密码格式: ${String(config.dashboard_password || "").startsWith("scrypt$") ? "scrypt（面板已有登录则保留当前账号，无可用登录才需 /setup 重设）" : "其他"}`);
if (dryRun) { console.log("--dry-run: 只看不导入"); process.exit(0); }

const base = (process.env.PANEL_URL || "").replace(/\/$/, "");
const user = process.env.PANEL_USER || "admin";
const pass = process.env.PANEL_PASS || "";
if (!base || !pass) {
  console.error("请设置环境变量 PANEL_URL 和 PANEL_PASS（PANEL_USER 默认 admin）");
  process.exit(2);
}
const auth = "Basic " + Buffer.from(`${user}:${pass}`).toString("base64");
async function postImport(body) {
  const r = await fetch(base + "/api/settings/import", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`导入失败 HTTP ${r.status}: ${JSON.stringify(d)}`);
  return d;
}
const first = await postImport({ config });
console.log("config 导入完成:", JSON.stringify(first));
for (let i = 0; i < history.length; i += 500) {
  const chunk = history.slice(i, i + 500);
  const d = await postImport({ history: chunk });
  console.log(`history ${i + chunk.length}/${history.length}`, JSON.stringify(d));
}
if (first.must_reset_password) console.log("重要: 打开 " + base + "/setup 重设登录密码后才能登录。");
console.log("完成。Agent 只需把 PANEL_URL 改成 " + base + "，Token 不变。");
