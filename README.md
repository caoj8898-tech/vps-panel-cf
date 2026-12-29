# Vps Panel CF 版 v20261229.4 —— 跑在 Cloudflare 上的服务器监控面板

本版改动：手机端设置页每台服务器选项也按「基本信息 / 流量 / 日期与类型 / 限速与断流 / 开关」分组排版，字段紧凑并排、输入框底边对齐、保存等按钮一排，不再一列拉长和明显空行；字段顺序、内容和保存逻辑不变，电脑端布局不变。上一版改动：电脑端（宽屏）设置页每台服务器选项按「基本信息 / 流量 / 日期与类型 / 限速与断流 / 开关」分组排版，字段统一网格对齐、开关两列卡片，不再散排和大片空白。上一版改动：设置页每台服务器「月流量上限」旁新增「官方已用校准 GB」——平时留空不改；面板流量和商家对不上时，填商家页面当前已用（如 258.50）点保存，首页月流量立刻对齐官方值，之后继续累计，下个周期自动失效，填 0 清除校准；字段下显示面板当前值。原「本周期已用起点」栏取消（校准代替它）。上一版改动：流量改按商家口径统计——后台用 GiB（1024 进制），面板显示仍写 GB/TB，和 DediRock/MULTACOM/Oracle 商家页面对齐（旧档案额度 2000/4000/10000 自动转成 2048/4096/10240；新建档按商家口径填，2TB 填 2048、10TB 填 10240）；内存/磁盘显示原样不动。同时修好 Agent 的 vnStat 月流量校准（兼容 vnStat 2.12 的 month 字段），月流量会自动校准到 vnStat，补回漏计。首页「最近事件」旁新增苹果风「显示日志」折叠开关：默认展开，关掉只剩标题一行，选择记在本机浏览器，圆钮可拖。其余功能与上一版相同，原布局和按钮位置不变。

这是 vps-panel 的 Cloudflare 版：面板跑在 Cloudflare Workers + D1 数据库上，不再需要一台面板机常开，也不用隧道。被监控服务器上的 Agent 不用改，只改面板地址（PANEL_URL）。Agent 自动更新和旧版一样：面板在上报回包里告诉 Agent 有新版，Agent 自己凭 Token 下载、校验 SHA-256 和语法后替换重启。

这一版有的功能：

- 首页卡片：国旗、在线状态、运行时间、系统+架构、到期和存活天数、CPU/内存/磁盘、速率曲线、上下行速率、月流量配额和重置倒计时、三网延迟和丢包、TCP 重传、24 小时 SLA
- 点卡片看单机详情（24 小时 / 7 天 / 30 天曲线），「全部对比」按北京时间晚高峰 20:00-23:00 与白天 08:00-18:00 分别排名
- 网页设置页代替旧菜单：建档、改配额/重置日/到期日、存活天数开关、限速/断流、告警推送（Telegram / Server酱 / Webhook，可发测试）、外观、改密码、备份导出导入
- Agent 自动配对：建档后自动生成一行安装命令（面板地址自动填、无 Token、带复制按钮），新机器运行后回设置页核对主机名/IP 批准绑定；新申请有告警推送，30 分钟未批准自动过期
- 域名到期提醒：设置页最下面默认预填三个域名（可增减、删后不复活），也可手动填域名与开始/到期时间，提前月数可改（默认 2 个月），Telegram + 方糖同时连发 3 个成功天数，方糖额度满顺延；零服务器、监控暂停也提醒，数据进备份
- 告警：离线/恢复（每 2 分钟检查，离线提醒最迟约 2 分钟）、流量阈值、磁盘快满、到期提醒、IP 变更、登录失败锁定
- 监控总开关：阶段性不用时一键暂停（Agent 每 5 分钟探一次、告警和用量校准停、数据保留），首页一键恢复；全部机器上报最新后推一条恢复提醒，首页弹「数据已是最新」提示（可关闭、不重复）
- Agent 自动更新：和旧版同一套（回包下发新版校验和，Agent 自行下载校验替换）
- 备份完整导出：服务器、设置、月流量、历史、SLA 记录、事件、告警去重状态全带走；备份再大也会自动分页导出、分批导入，导入先全校验再整批写入，不会导一半坏一半
- 流量达标自动限速/保底断流（Agent 本地执行，指令随上报回包下发）
- 登录密码支持特殊符号；输错 5 次锁 15 分钟
- 推送代码到 GitHub 自动部署（自动升级）
- 添加到主屏幕名称跟随站点标题，图标是旧版原图（PWA 清单 + 192/512/180 图标 + favicon）

## 部署步骤

准备：一个 Cloudflare 账号，域名在 Cloudflare 上（比如 example.com）。下面命令由 Muse 代跑，用户不用自己敲。

1. 建数据库并填 ID：
   `wrangler d1 create vps-panel-cf`，把输出的 database_id 填进 `wrangler.toml`（现在是占位符）。
2. 建表：
   `wrangler d1 migrations apply vps-panel-cf --remote`
3. 设置首次设密码的口令（推荐，防止别人抢先设密码）：
   `wrangler secret put SETUP_TOKEN`，自己定一个口令。这一步不要跳过：没设口令时，谁先打开 /setup 谁就能设密码。
   也可以改用 `wrangler secret put ADMIN_PASSWORD`，首次访问时自动用它建好登录密码。
4. 部署：
   `wrangler deploy`
   之后每次推送 GitHub 都会自动部署（自动升级），前提是仓库里配好下面 4 个 Secret（仓库 Settings → Secrets and variables → Actions → New repository secret）；没配也能手动 `wrangler deploy`，自动部署会明确报错缺哪个 Secret，不会瞎部署：
   - `CLOUDFLARE_API_TOKEN`：Cloudflare API Token，在 Cloudflare 控制台 My Profile → API Tokens → Create Token → Create Custom Token 创建，权限给这四项，范围只选自己的账号和面板域名所在的 Zone，不要给全账号所有 Zone：
     - Account → Workers Scripts → Edit（部署 Worker）
     - Account → D1 → Edit（建表迁移）
     - Zone → Workers Routes → Edit（绑自定义域名，只选面板域名所在 Zone）
     - Zone → DNS → Edit（绑自定义域名时写 DNS，只选面板域名所在 Zone）
   - `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 账号 ID，控制台右侧或 Workers 概览页能看到。
   - `D1_DATABASE_ID`：第 1 步 `wrangler d1 create` 输出的 database_id。
   - `PANEL_DOMAIN`：面板域名，只填域名本身，比如 `panel.example.com`，不要带 `https://`。
   仓库里的 wrangler.toml 只放占位符数据库 ID 和注释掉的假域名，自动部署时把上面两个真实值临时注入，不会把真实域名和数据库 ID 写进仓库。
5. 绑域名（二选一，写在 wrangler.toml 注释里）：
   - 复用现在的 `panel.example.com`：先停旧隧道里这个域名的路由，再在 wrangler.toml 打开 routes 重新部署。Agent 地址不用改。
   - 先用新子域名并行试（比如 `panel-cf.example.com`），确认没问题再切换。
6. 打开面板域名，进 `/setup` 设置登录用户名和密码（填第 3 步的口令）。设好后 `/setup` 自动关闭。

## 加一台服务器

1. 先在网页「设置」页新建服务器档案（ID、名称、国家、流量上限、计费方式、重置日、到期日）。ID 重复会被拒绝，不会覆盖原档案。
2. 保存后自动出现「安装 Agent」卡片，一行命令面板地址已自动填好，点「复制」，去新机器用 root 粘贴运行。命令里没有 Token，也不用填：

   ```
   curl -fsSL https://panel.example.com/dl/install-agent.sh | bash -s -- https://panel.example.com
   ```

   安装脚本是公开的，里面只有 Agent 程序本身，没有任何服务器 Token、密码或密钥；它把 Agent 装到 /opt/vps-agent、写好面板地址（Token 留空）、建 systemd 服务并启动配对。已有档案也可以展开点「安装命令」随时再看这行命令。
3. 新机器装完会来面板申请绑定，同时推一条告警提醒。回设置页顶部「待绑定的 Agent」，核对主机名、IP 和申请时间是你刚装的那台，选刚建的档案，点「绑到已有服务器」；不是自己装的点「拒绝」。批准前对方拿不到 Token、不能上报、不能控制任何机器；Token 只在批准后发给那台机器自己生成的随机 agent_id。
4. 等约 1 分钟，首页刷新就能看到这台机上线。申请 30 分钟没批准会自动过期，Agent 下一轮会重新申请，不用重装。

已经在用旧面板的 Agent：只改 agent 配置里的 PANEL_URL 为 CF 版域名（要用 https:// 开头，Agent 自动更新只认 https 地址，和旧版一样），Token 不变（导入旧数据时 Token 会一起导入）。

## 从旧面板导入数据

旧面板的 config.json 和历史数据可以导入，Agent Token、服务器档案、告警配置都会带过来：

```
PANEL_URL=https://panel.example.com PANEL_USER=admin PANEL_PASS='你的密码' \
  node scripts/import-from-panel.mjs /path/to/config.json [history.json]
```

history.json 怎么从旧面板导出，脚本开头注释里有现成命令。也可以在设置页点「选取文件导入」选旧 config.json 或本面板的备份 JSON 文件导入，或者粘贴内容导入，内容超过 1MB 时设置页会自动分批。

两个要注意的：

- 登录账号不会被导入覆盖：面板已经设好密码的，导入后继续用现在的用户名和密码登录，不用重设。只有面板还没设可用密码、导入的又是旧 scrypt 哈希时，Cloudflare 版验不了，才需要打开 `/setup` 重设一次。
- 流量重置时区：`period_tz=utc` 的服务器（甲骨文）不变；原来按面板机时间重置的（DD/CC），CF 版默认按北京时间零点重置。如果想保持原来的重置时刻（旧面板机是 UTC），在设置页把那台的重置时区改成 UTC。

## 费用和额度

Cloudflare 免费版额度是整个账号所有项目共享的（Workers 10 万请求/天、D1 读 500 万行/天、写 10 万行/天）。面板给自己定的上限是请求 7 万、读 350 万、写 8 万/天，剩下留给其他项目。设置页「额度与数据密度」里选台数（自动/手动滑条 1-30）和模式（精细/均衡/省额度），后台自动算密度并显示预计用量：3 台均衡约请求 0.66 万、读 53 万、写 0.93 万/天；30 台精细自动降到历史每 2 分钟一条，预计请求 4.5 万、读 259 万、写 6.9 万/天，仍在上限内。预计按首页每天看 4 小时、详情/对比看 1 小时估算。配置只读密钥 CF_ANALYTICS_TOKEN 后，每天北京时间 10:00 / 15:00 / 21:00 读取全账号用量校准密度。阶段性想把请求次数全让给别的项目时，关掉设置页的监控总开关即可。

## 更新 Agent 版本

面板内嵌的 Agent 是 `src/agent-sh.js`（在旧面板 20261217.1 的 60 秒版 agent.sh 基础上加了监控总开关长休眠：暂停时每 5 分钟探一次）。以后 agent.sh 出新版：

```
node scripts/gen-agent-sh.mjs /path/to/agent.sh
```

然后提交推送部署。Agent 下次上报发现校验和不同，就会自己下载新版、校验、替换、重启，和旧版一模一样；已经是新版的 Agent 不会重复下载。

## 本地测试

```
node tests/run.mjs
```

需要 Node 22.5 以上（测试用内置 sqlite 模拟 D1）。测试只在本地沙盒跑，不连 Cloudflare、不碰真实服务器。
