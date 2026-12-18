#!/usr/bin/env node
// 把新版 agent.sh 嵌进 src/agent-sh.js（面板 /dl/agent.sh 下发用）。
// 用法: node scripts/gen-agent-sh.mjs /path/to/agent.sh
// 之后提交推送部署，Agent 上报时会自己拉新版、校验 SHA-256 和语法、替换重启。
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const file = process.argv[2];
if (!file) { console.error("用法: node scripts/gen-agent-sh.mjs /path/to/agent.sh"); process.exit(2); }
const content = readFileSync(file, "utf8");
const sha = createHash("sha256").update(content).digest("hex");
const out = `// Embedded agent.sh served at /dl/agent.sh for agent self-update.\n// sha256 ${sha}\n// To bump: node scripts/gen-agent-sh.mjs /path/to/new/agent.sh\n// then commit + deploy; agents reporting to this panel will pull it,\n// verify sha256 + bash syntax themselves, replace and restart (same as old panel).\nexport const AGENT_SH = ${JSON.stringify(content)};\n`;
writeFileSync(new URL("../src/agent-sh.js", import.meta.url), out);
console.log("src/agent-sh.js 已更新, sha256", sha);
