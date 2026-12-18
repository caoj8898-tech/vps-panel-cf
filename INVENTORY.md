# vps-panel-cf 第一阶段：功能清单与对齐检查表

对照来源：`vps-panel-20261217.1-60s/panel.py`（3175 行，线上功能集）+ `agent.sh`（679 行）+ `~/memory/topics/vps-panel.md`。
状态说明：已做 = 本仓库已实现且有测试覆盖；部分 = 做了但有差异（写明）；未做 = 第一阶段没做（写明原因）。

## Agent 协议（agent.sh 不改，只改 PANEL_URL）

| 项目 | 旧版 | CF 版 | 状态 |
|---|---|---|---|
| 上报 | `POST /api/report`，请求头 `X-Token: 服务器Token`，JSON 字段 cpu_model/cores/cpu_pct/mem_used/mem_total/disk_used/disk_total/rx_total/tx_total/load1/tcp/uptime_sec/pings[{label,ms,loss}]/tcp_retrans/country/ip/os/arch/virt/created/vnstat_rx/vnstat_tx/throttle_state/agent_sha | 完全相同（也兼容 `X-Agent-Token`） | 已做 |
| 上报回包 | `{ok, throttle:{mode,limit_mbps,pct,limit_pct,cutoff_pct,limit_enabled,cutoff_enabled,reset_day,period,period_tz}, update:{agent_sha,agent_url}}`，agent 用 sed 抠 mode/limit_mbps/reset_day/period | 字段与顺序相同；`update` 为空对象（见下方未做项） | 部分 |
| 配对 | `POST /api/pair {agent_id,hostname}` -> `{status:"pending"}` 或 `{status:"bound",server_id,token}`；同 IP 1 分钟最多 10 次；待绑定上限 50 | 相同 | 已做 |
| 批准绑定 | 20261217.1 起只有「绑到已有服务器 / 拒绝」，没有新建档案选项；建档 ID 重复直接拒绝 | 相同（设置页批准，建档 ID 重复返回 409 不覆盖） | 已做 |
| 限速/断流执行 | 面板回包下发指令，agent 本地 tc/iptables 执行，手动解除到下个周期 | 指令计算相同（limit/cutoff/手动解除 `throttle_cleared_until`） | 已做 |
| Agent 自动更新 | 面板回包给 agent_sha + `/dl/agent.sh` 下载新版 agent | 已移植：agent.sh 内嵌 `src/agent-sh.js`（20261217.1 60 秒版），上报回包 `update={agent_sha,agent_url:/dl/agent.sh}`（已是新版则为空），`/dl/agent.sh` 凭 X-Agent-Token 下载；更新 Agent 用 `scripts/gen-agent-sh.mjs` 重新嵌入后部署 | 已做 |

## 登录与安全

| 项目 | 旧版 | CF 版 | 状态 |
|---|---|---|---|
| 用户名+密码登录，特殊符号 | 支持（20261217 修过） | 支持，测试含空格/符号/中文密码 | 已做 |
| 密码哈希 | scrypt `scrypt$salt$hash` | PBKDF2-SHA256 10 万次，格式 `pbkdf2-sha256$100000$salt$hash`（Workers 没有 scrypt）。旧 scrypt 哈希无法验证；面板已有可用登录时导入保留当前账号不覆盖，只有无可用登录时才采用导入账号并走 `/setup` 重设 | 部分（已写明） |
| 旧明文密码 | 登录成功后自动改哈希 | 相同 | 已做 |
| 登录锁定 | 同 IP 10 分钟错 5 次锁 15 分钟 + 告警（每小时最多一次） | 相同，存 D1 `login_fails`（旧版是内存，重启清零；CF 版持久） | 已做 |
| 会话 Cookie | 90 天，HttpOnly，SameSite=Lax，Secure 只在 https 时加（http://IP 直连不能加） | 90 天，HttpOnly + Secure + SameSite=Lax（CF 只有 https，永远加 Secure）；改密码轮换会话密钥，旧 Cookie 失效 | 已做 |
| Basic Auth | 支持（API/curl） | 支持，同样计入锁定 | 已做 |
| CSRF | 改状态 POST 查同源（无 Origin/Referer 放行） | 相同 | 已做 |
| 请求体上限 | 1MB | 1MB（Content-Length 和实际长度都查） | 已做 |
| 首次设密码 | 安装时菜单设置 | `/setup` 页（可选 `SETUP_TOKEN` 密钥保护）或 `ADMIN_PASSWORD` 密钥自动建 | 已做（新流程） |
| GitHub webhook 自动更新面板 | `/api/webhook/github` 验签后跑 updater.sh | 不需要：GitHub Actions 直接部署 Worker | 不适用 |

## 首页卡片（CSS/HTML/JS 从 panel.py 提取后适配）

国旗（flagcdn 图片或自定义 flag）、在线圆点、名称、运行时间、OS + 架构·虚拟化、标签、到期 pill、存活天数 pill、CPU 型号/核数 + 内存/磁盘进度条、速率 sparkline、上下行速率 + IP、Load/TCP、月流量（配额/百分比/重置倒计时，UTC 标注）、限速/断流条 + 解除按钮、三网延迟 pill、三网丢包 pill、TCP 重传、SLA 24h 小格子 + 百分比、离线提示、顶部汇总（在线数/本月总流量/最近到期）、最近事件、待绑定提示条、拖动排序、深色模式、手机布局：全部保留。状态：已做。

适配差异：
- 轮询：旧版 5 秒三个请求（state/events/pairing）；CF 版 15 秒一个请求（`GET /api/state` 返回 `{servers, events, pairing}`），页面不可见时不轮询（`document.visibilityState`），切回可见立即刷新。详情/对比 60 秒刷新也改为仅可见时。
- 时钟和事件时间固定北京时间显示（旧版是浏览器本地时间）。
- 顶部新增「设置」「退出」按钮；待绑定提示改为去设置页批准。
- sparkline 数据存 D1 `state.spark`（最近 60 个速率点），Worker 重启不丢（旧版内存，重启清零）。
- 在线判定 150 秒无上报算离线，与旧版相同。Agent 60 秒上报时卡片数据最多旧 60 秒，15 秒轮询只是更快看到新上报。

## 单机详情 / 全部对比

| 项目 | 状态 |
|---|---|
| 24h/7d/30d，分桶 1 分钟/10 分钟/1 小时，avg+max | 已做 |
| 详情：CPU/内存、上行/下行、三网延迟+平均丢包柱、概览统计（在线率/平均 CPU/峰值等） | 已做 |
| 对比指标：电信/联通/移动延迟、平均丢包、CPU、上行、下行 | 已做 |
| 晚高峰排名：北京时间 20:00-23:00 平均，越小越好，最稳/最差标签 | 已做 |
| 固定配色按服务器顺序（蓝/橙/绿…） | 已做 |
| 手机左边缘右滑返回（跟手动画） | 已做（原 JS 整体保留，仅刷新请求合并为一个） |
| 历史采样每台每分钟至多一条，延迟超时存 NULL 不存 0，保留 35 天 | 已做（清理改 Cron） |
| Ctrl+滚轮缩放 | 旧版用户说先不用，本来就没有 |

## 设置（旧 setup.sh 菜单 -> 网页设置页 /settings）

| 旧菜单功能 | CF 版 | 状态 |
|---|---|---|
| 建档（ID/名称/国家/配额/计费方式/重置日/到期日，自动生成 Token） | 设置页新建服务器，Oracle 自动 period_tz=utc + 显示存活 | 已做 |
| 改名、改国家、改配额+计费方式、改重置日、改重置时区、改到期日 | 服务器展开表单 | 已做 |
| 存活天数开关 + 手动开通日期（显式开/关，Apple 开关） | 同左 | 已做 |
| 本周期已用起点（used_offset） | 同左（填 GB） | 已做 |
| 限速/断流开关+触发%+Mbps | 同左（Apple 开关） | 已做 |
| 删服务器 | 同左（连历史/月度/绑定一起删） | 已做 |
| 待绑定批准/拒绝 | 设置页顶部，只能绑已有服务器 | 已做 |
| 告警配置（Telegram/Server酱/Webhook/阈值/离线分钟）+ 测试 | 设置页 + 发送测试推送按钮 | 已做 |
| 外观（标题/背景色） | 设置页 | 已做 |
| 改登录名/密码 | 设置页（验当前密码） | 已做 |
| 拖动排序 | 首页排序模式（原有） | 已做 |
| 换 Token | 设置页「换 Token」按钮（旧版靠菜单/改配置） | 已做 |
| 备份导出/导入 | 设置页导出 JSON（v2：含 SLA reports/事件/告警去重/state，分页拼装）+ 粘贴导入（>1MB 自动分批，先全校验再单批事务写入）；`scripts/import-from-panel.mjs` 导入旧 config.json + 历史分批 | 已做（新增） |
| GitHub token/webhook secret/repo 设置 | 不需要（Actions 部署） | 不适用 |
| 隧道绑定菜单 | 不需要（CF 自定义域名） | 不适用 |
| 一键卸载 | Worker 在 CF 后台删即可，仓库不装任何东西到服务器 | 不适用 |

## 告警与定时任务

旧版：面板进程内每 60 秒检查。CF 版：Cron 每 2 分钟（`*/2 * * * *`）跑 `runCron`。
流量阈值（每阈值每周期一次）、离线/恢复、磁盘 90%（每天一次）、到期 7/3/1/0 天+已过期、IP 变更（上报时即时）、登录失败告警：全部保留，去重存 `sent_alerts`。状态：已做。
差异：离线告警最多晚约 2 分钟（Cron 间隔，用户定版）；旧版 60 秒检查。去重/恢复在 2 分钟节奏下已测。免费版 Cron 触发器数量有限，只用一个触发器没问题。

## 流量周期口径（重要差异）

- `period_tz=utc`：UTC 零点重置，与旧版相同（Oracle 对齐官方自然月）。
- `period_tz=local`：旧版是面板机本地时间（DD 面板机是 UTC，所以 DD/CC 实际是 UTC 零点重置）；CF 没有面板机时区，CF 版把 local 定义为北京时间零点重置。**DD（重置日 27）/CC（重置日 28）如果想保持原来的重置时刻，导入后要在设置页把重置时区改成 UTC；想按北京时间重置就保持 local。** 到期天数、存活天数、晚高峰都按北京时间，与旧版存活/晚高峰口径一致。
- vnstat 日历月基线（reset_day=1 才启用）、used_offset、计费方式 tx/rx/both/max：与旧版相同。
- 计数器回绕/重启后从当前值重新累计：与旧版相同。

## 数据表（D1）

`settings`（键值：账号/密码哈希/标题/背景/告警/会话密钥）、`servers`（id+排序+JSON 档案，字段名与旧 config.json 一致）、`state`（最新上报/速率/sparkline）、`monthly`、`history`（主键 server_id+ts）、`reports`（SLA 用，保留 48 小时）、`pairing`、`bindings`、`login_fails`、`pair_hits`、`sent_alerts`、`events`（保留最近 200 条）。

## 请求量预算（3 台 Agent，60 秒上报）

按 Cloudflare 免费版常见额度估算（部署前以 CF 官网当前额度为准）：Workers 10 万请求/天，D1 读 500 万行/天、写 10 万行/天、存储 5GB。

| 来源 | 计算 | 每天 |
|---|---|---|
| Agent 上报 | 3 台 x 1440 次 | 4320 次请求 |
| 首页轮询 | 15 秒一次、仅可见；按每天看 2 小时算 | 480 次请求 |
| 详情/对比 | 60 秒一次、仅可见，偶尔看 | 约 60 次请求 |
| Cron | 每 2 分钟 | 720 次 |
| 登录/设置/配对 | 偶尔 | 约 50 次 |
| **合计** | | **约 5500 次/天，占全账号共享免费额度约 5.5%（加其他小项目合计约一成）** |

极端情况：首页 24 小时一直开着且可见 = 5760 次/天，总量约 1.1 万/天，仍远低于 10 万。

D1 写入：每次上报写 state + monthly + reports + history（每分钟一条）约 4 行，4320 x 4 = 约 1.7 万行/天，占免费写额度约 17%。
D1 读取：`/api/state` 每次读服务器/状态/月度/SLA 分组/事件/待绑定约几百行，480 次约 10 万行/天以内；上报每次读服务器列表+状态+月度约 10 行，约 4 万行/天。合计远低于 500 万行/天。30 天对比的丢包计算要读原始行（每台最多 4.3 万行），偶尔看一次没问题，别长时间挂着自动刷新。
存储：history 3 台 x 1440 x 35 天 = 约 15 万行，几十 MB 以内，远低于 5GB。

## 已知缺口（第一阶段诚实清单）

1. Agent 自动更新已移植（内嵌 agent.sh + `/dl/agent.sh` Token 下载 + 回包 update）。
2. 旧 scrypt 密码不能迁移验证；面板已有可用登录时导入不覆盖账号，无可用登录时才必须 `/setup` 重设（已做重设流程）。
3. `period_tz=local` 口径从面板机时区改为北京时间（见上，DD/CC 需确认选 UTC 还是北京时间）。
4. 离线告警延迟最多约 2 分钟（Cron 每 2 分钟，用户定版；旧版约 1 分钟）。
5. PBKDF2 10 万次是 Workers CPU 限制下的折中，弱于 scrypt；靠登录锁定 + 强密码补。
6. 未在真实 Cloudflare 上部署验证（本阶段只做沙盒测试）；D1 批量导入、Cron、自定义域名都要部署时实测。
7. Windows agent（windows/agent.ps1）未核对协议，默认与 agent.sh 相同字段，未验证。
8. 导出备份含 Token/推送密钥/密码哈希，文件要自己保管好。
