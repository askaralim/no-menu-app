# 内部行为与 Feed 看板

**2026-11-30 搜索采集状态**　新版 ECS 搜索事件已上线，小程序 `1.5.4` 体验版真实搜索事件已入库。微信小程序 `1.5.4` 和 Taplist `1.4.0` 均已通过审核并上线。搜索专属诊断分区仍为提议，现有看板继续提供通用事件与来源汇总。见 [搜索事件发布记录](../../docs/SEARCH_ECS_REFACTOR_2026-11-22.md#2026-11-30-生产采集发布)。

**2026-11-26 收口更新**　产品负责人确认小程序 1.5.3 已上线并完成验证。小程序及 Taplist OTA 的主要事件已有 11/22 生产入库证据。Web Admin 发布由用户执行，尚无最终确认。管理员 RPC 已生效，迁移历史未登记。检查时间、覆盖范围和后续项见 [每日访问收口记录](DAILY_VISITS.md#2026-11-26-对话收口依据-1122-核验不是今日实时检查)。

**2026-11-21 发布记录**　微信小程序 **1.5.3 通过审核并正式上线**，访问、打开、行为、入口及路线统计随新版发布。ECS 接收端及公开网页已发布。管理员迁移 `20261120083241_consumer_admin_account_semantics.sql` 已由用户执行，三个函数经只读比对与本地一致，匿名/PUBLIC 无执行权限，保留超级管理员校验及 5 秒超时。迁移历史表当时未登记。小程序版本范围见 [1.5.3 发布记录](../../../no-menu-miniprogram/docs/releases/2026-11-21-v1.5.3.md)。

**2026-11-20 ECS部署更新：** API已发布至`consumer-analytics-20261120`，打开/行为/来源新契约及报表查询已在Node26真实环境验证。Worker、Bundle、CI迁移与业务数据不变。下方“未部署”是本地阶段记录；客户端/Web Admin/网页仍未发布，Users所需Supabase管理员RPC迁移未执行。部署摘要、验证与回退见[RUNBOOK](RUNBOOK.md#2026-11-20消费者访问与行为采集ecs部署)。

2026-11-20本地落地：打开/行为/来源统计及Users账号摘要、分页业务详情已实现，未部署。账号页面保留，身份与使用渠道分开；ECS和客户端新增事件须统一发布。管理员只读RPC迁移、请求响应、测试及构建阻断见 [每日访问落地结果](DAILY_VISITS.md#2026-11-20-本地落地结果未部署)。下方同日“仅文档”描述是落地前历史记录。

2026-11-20代码复核：当前工作区已有下列五个视图，不再规划重复Dashboard。保留现有浏览、Feed CTR、TAP归因和健康报表；新增范围收窄为ECS打开事件、自然日行为参与、搜索/TAP/关注渠道采集与网页/小程序码来源。Taplist已启用PostHog生命周期，但不等于ECS已有打开统计；ECS详情成功事件已独立实现。完整现状矩阵、时间/环境口径差异及修订方案见 [每日访问：代码复核与更新方案](DAILY_VISITS.md#2026-11-20-代码复核与更新方案)。本次仅文档更新与针对性测试，未核查生产收数、未发布。

2026-11-18本地增量（未部署）：新增“每日访问”页和consumer_visit事件，覆盖小程序、Taplist、消费者网页。访问页按北京时间自然日，原有浏览/Feed页保持原滚动窗口；访客标识、账号、会话分开，不称跨渠道真实人数。契约、测试与发布边界见 [每日访问](DAILY_VISITS.md)。

2026-11-12：完成本地实现与验证。2026-11-13：用户批准提交并推送本轮看板代码；ECS / Nginx / 数据库迁移已部署；实际 Admin origin 为 `https://no-menu-app.pages.dev`，生产预检 204、匿名 401、非允许来源 403 已验证。现有客户端无需更新。

## 入口与目的

Web Admin → 平台超级管理员菜单 → 行为与 Feed 看板
路由 `/admin/platform/intelligence/`。

1. 每日访问：北京时间自然日访客标识、会话、英文访问与语言未知覆盖；支持Taplist/小程序渠道筛选。
2. 门店与酒款：主动打开概览、日趋势、门店/酒款 Top 50、入口来源、浏览城市。
3. 上新效果：同一位置的「适合你的 / 全部上新」曝光与点击率；同人同酒同店点击后 TAP；渠道和排序版本为可展开明细。
4. 浏览后的 TAP：全渠道 TAP 与 Observed Assisted Visit，24/48/72 小时为嵌套窗口，不能相加。
5. 采集健康：上传延迟、迟到、客户端时钟倒置、身份解析分布、业务投影新鲜度、刷新队列、尚未覆盖的监控指标。原始事件量保留在此页。

## 接口与权限

`GET /api/internal/v1/intelligence-report?days=7&application=all`

- days 仅 1/7/30；application 仅 all/ios/taplist/miniprogram/consumer_web/unknown；拒绝未知参数和重复参数。
- Bearer 为当前管理员 Supabase access token，使用现有 authorize 验证；再以同一个 token 调用已有 `is_super_admin()`。只有严格布尔 true 放行。
- 每次请求均授权后才读缓存；不相信浏览器角色、user_metadata 或客户端传入账号。
- 私有 RDS 连接仅在服务端；不返回用户、installation、session、原始事件或 token。允许返回公开业务酒款/门店 ID。
- 响应顶层：api_version/requestId/server_time/generated_at/scope/summary/daily/events/sources/cities/beers/venues/identity/feed/feed_taps/business/health。
- HTTP 401 登录缺失/过期；403 非超级管理员；400 参数错误；503 REPORT_BUSY 或依赖失败。前端展示错误，不用示例数据代替。
- 60 秒缓存；整个进程同时最多一个报告生成任务；SQL 只读 REPEATABLE READ，每条最多 5 秒。需要上线后观察查询时间，数据增长后再考虑预聚合。

## 指标口径

- 范围是滚动 24h/7d/30d，半开区间 [from,until)，按 occurred_at；日分组 Asia/Shanghai，首尾日可能不满一天。
- 事件来自已入库去重 ci.events。不是请求数/发送数，不证明无丢失。
- 渠道取第一次接受上传时的 enrichment.client.application；未知单列。离线事件的上传版本不证明发生时版本。
- 设备去重 installation；会话去重 installation+session；账号仅 resolved_user_key。三者不互相替代，不跨渠道相加为人数。
- 渠道/城市/入口为客户端上下文，非可信物理位置。历史 home city 不回填。
- 门店及酒款 Top 按详情与 Feed 点击事件总量排，分别显示；这两个事件可来自同一次点击，不称作独立访客。
- 展示名称取当前 candidate catalog；下架/缺少名称有明确 fallback，不伪造历史名称。
- Feed 曝光统计同设备+instance+item；CTR 的分子是窗口内先曝光后点击的卡片数，分母是窗口内曝光卡片数。不是点击事件总数除曝光。
- Feed→TAP：仅 resolved 点击；同用户同门店，双方 canonical product 都存在时匹配 product，否则 source_drink；created_at 严格在点击之后且 <=72h、早于报告截止。重复点击可关联同一 TAP，点击和 TAP 各自去重，不跨模式相加。展示满72h点击数，不宣称成熟队列转化率。
- TAP总数及AV独立于渠道筛选，页面明确标为全渠道。TAP来自consumer投影，以created_at选窗。AV直接读取现有算法结果，以first_tap_created_at选窗，不另建归因算法。24/48/72h为嵌套窗口。
- AV 不是验证到店或因果提升；现有全量重算及90天原始数据保留限制仍存在。不可作为长期核实商户报表。
- 延迟=received_at-occurred_at，包含离线/队列/网络。负值单独计数且不纳入P50/P95。所有延迟指标按发生时间窗口选取。
- 身份解析分布不称为关联成功率，匿名不是故障。
- 无AV投影显示未知，无consumer投影TAP及Feed关联TAP计数显示未知；真正有投影但没有记录才显示0。
- HTTP错误率、批次拒绝和重复上传计数未接入；health字段为null，UI显示未接入，不显示0或全绿。看板不是主动告警系统。
- 当前包括测试账号及未显式隔离的开发行为；页面明确提示仅内部，禁止直接发布经营数字。

## 部署步骤

1. 沿用现有E1 reader发布流程，将新 `src/admin-report.js` 与 server.js 一同进入release，更新相应文件校验清单，不能仅复制server.js。
2. 先以 Intelligence DB owner 执行迁移 `006_admin_report`，再应用 `db/runtime-grants.sql`。新增 occurred_at 索引与不含身份、证据的 `ci.admin_assisted_visit_summary` 只读视图；API 仅获得该视图 SELECT，仍不能读原始 assisted_visit_projection。已有 is_super_admin RPC 使用管理员 token 执行。迁移包含普通 CREATE INDEX，部署前按实际事件量选择低峰窗口。
3. Nginx HTTPS server include `services/consumer-intelligence/deploy/nginx-admin-report.conf`，先 nginx -t；只新增精确内部路由，不改Feed/采集路由。
4. CORS_ORIGINS补入实际Admin origin；不要使用通配符。前端默认https://nomenuapp.com，可用NEXT_PUBLIC_INTELLIGENCE_ORIGIN设置同样受控的服务地址（不是密钥）。
5. 发布Web Admin静态构建。实际浏览器以管理员登录验证；匿名401、普通用户403；切换时间/渠道检查scope和数字。
6. 验证不返回身份标识；观察报告耗时及Feed/采集请求耗时；不得为方便测试关闭鉴权。

## 本地验证

- `npx tsc --noEmit`
- `node --test scripts/test-intelligence-presentation.cjs`：前端加权汇总、零曝光、北京时间不完整日及历史门店名称回退。
- `cd services/consumer-intelligence && npm run test:admin-report`
- 独立本机PostgreSQL：设置CI_TEST_DATABASE_URL，运行npm run test:admin-report:integration。
- 测试仅允许127.0.0.1:55432/55433、入口库nomenu_ci_test；每轮新建独立库保留，不清理业务数据。
- 已有测试容器可用 `node test/run-admin-report-local.cjs` 读取测试容器连接配置，不输出凭据。

验证结果：TypeScript 检查及 Web Admin 静态生产构建通过（23 个页面，含新看板）；6 项 HTTP/错误日志测试通过；真实 PostgreSQL 集成测试通过（含运行账号权限、关联去重、曝光顺序及 24/48/72h 口径）。生产后端部署及聚合查询验证已完成；用户已能查看真实数据，修订后前端视觉待用户验收。

构建沿用项目已有的字体/img lint 警告；受网络限制 Google Fonts 样式下载未成功，Next 跳过字体优化，构建仍成功。未改动这些已有问题。

## 2026-11-13：连接、展示与日趋势口径修正

- 原报表路径未转发到 API，OPTIONS 被 Nginx 返回 405；已增加精确路由和实际 Admin origin 的 CORS 白名单，保留超级管理员鉴权。
- API release：`/opt/no-menu/releases/admin-report-20261113`，保留 E1 reader launcher 与 digest 校验；Worker 未变。迁移 006 已执行，API 可读聚合视图，仍不可读原始归因表。
- 生产 1/7/30 天聚合只读查询通过，单次约 66–104ms；这不是浏览器端请求时延。备份与回退文件在 ECS `/root/nomenu-admin-report-20261113`，含敏感配置，不可公开。
- 看板改为符合 Admin 的浅色样式。日趋势原文称详情浏览，但图表使用全事件量，已修正为 `beer_opens + bar_opens`。总量列改名“事件总量（含曝光）”，设备列明确为“安装标识数”，窗口首尾不完整日加标记。
- 只读复核上海时间 2026-11-06 全日：1,447 条事件、6 个安装标识、87 个 session；全部上报 `miniprogram / 1.3.0-ci-trial`。其中曝光 1,198、Feed 展示 216、酒款打开 13、门店打开 10、Feed 点击 10。
- 当日 04:00 后恰好复现截图 1,311 条：曝光 1,101、Feed 展示 177、酒款打开 13、门店打开 10、Feed 点击 10。符合滚动 7 天截断首日的行为；截图未包含 scope，无法确认原请求的精确秒级边界。
- 全日 event_id 无重复；曝光按安装标识 + instance + item 去重仍为 1,198，跨 instance 按安装标识 + item 合计 227 对。不同 instance 可重复展示相同酒款，不能把曝光总量称为独立用户/酒款数量，也不能仅凭这些结果证明所有曝光都是真实自然使用。
- 该日处于体验版阶段，混有开发/验收行为，不能拿这组数据评估正式发布后的自然用户转化。

## 2026-11-13：实际页面审阅与可读性优化

已在登录后的生产页面逐页查看「发现与门店 / Feed 与 TAP / 数据质量」。原页面的问题是展示顺序偏向技术排查：总事件量包含曝光却占据首屏，算法版本长字符串压缩业务数字，Feed 点击关联与全部渠道访问归因混在同一页。仅有 SQL 口径正确，不代表用户能理解。

本轮为前端展示优化，不修改 ECS 查询、采集、身份解析或推荐逻辑：

- 以四个业务问题组织导航，主动详情浏览放在首页；原始事件总量移到采集健康，避免把曝光与点击视为同一种行为。
- Feed 按位置与模式汇总当前筛选内的版本/渠道计数，以总分子除总分母得到点击率；不平均各行百分比，不相加去重设备或账号数。完整版本明细仍可展开。
- 门店/酒款默认展示前 10 行，其余可展开；名称缺失明确显示历史门店，不展示 UUID 作为名称。当前 Top 50 排序口径不变。
- TAP 与访问归因独立成页，显式说明其为全部渠道；区分点击数、TAP 记录与访问组。同一 TAP 可关联多次点击，24/48/72 小时结果不能相加。
- P50/P95 显示秒和直白解释；503/5xx 仍标记未接入，不能从事件入库推断所有接口正常。未关联账号包括匿名访问，不等于身份接口失败。
- 滚动窗口首尾日标注非完整日；总览不是自然日同比。测试/验收行为尚未隔离，数字仅供内部观察。

审阅时 7 天窗口（北京时间 11 月 6 日 05:49:56 至 11 月 13 日 05:49:56）：7,081 条事件、127 个安装标识；酒款打开 348、门店打开 402。总事件数和这两类详情打开不是同一口径。该窗口属于历史截图观察，后续刷新会变化，页面不得硬编码这些数值。

验证：4 项前端汇总测试通过，Next.js 生产构建及构建内 TypeScript 检查通过。当前新增展示尚待浏览器视觉验证（检查时 Mac 锁定），尚未提交或推送。既有字体下载/img lint 警告未在本轮扩大处理。

### 名称与城市缺失复核

2026-11-13 再次只读查询 ECS 最近 7 天：56 个被浏览的门店中，6 个不在 catalog.active_cycles；158 条携带 source_drink_id 的酒款相关事件无法从该目录按同店同酒或 canonical product 查到名称（事件数，不是酒款数）。目前报表把推荐候选目录当作名称字典，不能覆盖全部被浏览门店和酒款。“历史酒款”不代表已经证实下架，补齐需要完整业务名称映射，不能只隐藏 ID。

同次查询，未记录城市共 301 条，全部来自小程序：bar_opened 173、campaign_interaction 91、activity_opened 33、beer_opened 4。该滚动窗口数字会变化。小程序 track 在触发异步 loadCities 后立即查映射，目录未就绪、未存储选择城市或无法映射时均写 null；这些情况仅凭入库 null 无法逐条区分。Feed 事件城市由 instance enrich，与普通事件路径不同。

UI 将 unknown 改为“未记录浏览城市”，保留单独统计。不得用当前 profile、门店城市或上传时城市冒充行为发生当时的浏览城市。本轮尚未修改采集端或扩展业务目录同步。


## 按店铺查看网页二维码与小程序码（2026-11-26 核对）

实现入口：`/admin/platform/intelligence` → “门店与酒款” → “网页酒单与门店码来源”。选最近7天或30天与消费者网页/小程序渠道，点击刷新。此分区以北京时间自然日和release事件统计；不是上方其他旧报表的滚动24小时口径。公开访问线上Admin被403拒绝，本轮仅核实本地UI和已部署ECS接口，不声称已登录验证线上面板；若缺此分区，需用户发布对应Admin代码。

| 要看什么 | 渠道 / 阶段 / 入口 | 正确解释 |
| --- | --- | --- |
| 网页二维码带来的酒单到达 | 消费者网页 / 网页酒单加载(menu_loaded) / 二维码(qr) | 验证二维码归因后成功加载次数；转发同一带参链接、刷新可重复，不是摄像头扫描次数或人数 |
| 小程序门店码打开 | 小程序 / 门店码解析(code_resolved) / 二维码(qr) | 有效门店码解析次数；不等于页面已加载 |
| 小程序码成功到达门店页 | 小程序 / 码目标页加载(target_loaded) / 二维码(qr) | 目标门店页加载次数，与解析分别看，不将两阶段相加 |
| 网页展示小程序码 | 消费者网页 / 小程序码可见(code_visible) | 码达到可见阈值，不代表有人扫码 |
| 网页引导操作 | 消费者网页 / 打开引导点击(guide_clicked) | 点击，不代表小程序成功打开 |

在表中按同一tenant_id核对，同一阶段可能按物料、浏览器等拆为多行，可在结果完整时相加“次数”，不能跨阶段相加或当去重人数。当前没有门店名称搜索/单店筛选、码级全量分页或扫码访客去重列；接口按次数降序仅返回100个分组，低频店铺可能未显示，因此不能用该表保证统计“每家店全部记录”。当前小程序entry事件未携带entry_scene，打开事件的场景值不能直接当该门店扫码方式细分。复用同一码的网页/海报/店内物料也无法可靠拆来源；不构造网页到小程序转化率。码映射或绑定本轮未修改。

### 2026-11-26 门店来源空值修正（ECS 已发布，Web Admin 已推送）

用户提供的线上截图已确认来源分区可见。此次查明：

- `consumer_open` 是应用级打开，通常没有门店或码物料上下文；前端将其移到“应用打开与微信入口场景”，不再混入门店来源表。它不是扫码次数。
- 生产 `resolve_public_qr_link` 返回 slug 但缺少 tenant_id；现有小程序 `loadQr` 读取 result.tenant_id 上报 code_resolved，因此解析事件丢失归属，而随后 target_loaded 可从酒单结果取得 ID。
- 新迁移 `20261126000601_resolve_public_qr_link_tenant_id.sql` 仅为公开解析响应增加 tenant_id，保留码绑定、可见性过滤和权限。部署后既有小程序即可上报未来解析的门店，不需要更换二维码；历史缺 ID 事件不猜测回填。
- ECS 报表在既有 catalog.active_cycles 中按事件 tenant_id 补充 tenant_slug，不改变聚合数量或事件原始值，不增加业务库查询。目录无该店时 slug 为 null，前端保留 ID 并提示 slug 暂不可用；不是完整历史门店字典。
- “环境”改为“网页浏览器”：wechat 显示“微信内”，小程序/App 为“不适用”，网页未上报为“未记录”。原 environment=release 正式环境过滤保持不变。
- venue 物料显示“门店通用码”；无物料值显式说明未记录，不据入口或浏览器猜测桌面/海报位置。原先100个入口分组上限保持不变，两个表共享该结果，不可视为所有店铺全量。

本地验证：展示逻辑 7 项、统计接口鉴权/窗口 5 项、隔离 PostgreSQL 集成 1 项通过。真实 SQL 验证 slug/ID/无ID分组、次数不变、RPC重复执行、无效/禁用/隐藏/绑定不一致码拒绝，以及匿名解析允许但不可直接读码表。

上述本地阶段之后，用户执行了 Supabase RPC 迁移，并授权发布 ECS 和推送 Web Admin。最新结果见本节末尾；小程序、Taplist、公共网页与二维码配置未修改。

校验边界：两个前端文件的 TypeScript/TSX 转译语法检查通过；整仓 TypeScript 检查持续无输出、未取得结果，不计为通过。未运行浏览器视觉验收或完整生产构建。

2026-11-26 发布更新：用户已执行 RPC 迁移，只读核验 tenant_id/tenant_slug 均存在。API 切换至 `/opt/no-menu/releases/venue-entry-20261126`，仅修改 `src/admin-report.js`；Worker/Bundle/算法不变。服务账号门禁验证2个历史引用通过；7天窗口62个入口分组中41个补出slug、2个有ID但目录未解析、19个无ID，新旧次数一致。公网统计接口匿名401，API健康且无重启循环。隔离依赖目录的 Next 生产构建及类型检查通过，取代上次未完成的检查；原有字体、图片和Hook lint警告保留。回退：`ssh root@47.116.222.78 /root/nomenu-venue-entry-20261126/rollback.sh`。本次GitHub提交仅包含Web Admin页面、展示函数及其测试，其余已有本地提交/修改保留。

Web Admin 已正常推送到 GitHub main：`390b80e5a949a945973b09b8aac82ac035a49886`，只含页面、展示函数、测试3个文件。构建通过，但尚未独立确认托管平台这次自动部署完成。为了不夹带本地未推送提交 b430434，本次使用 codex/venue-entry-slugs-20261126 临时工作树，从远端 e4e6df1 创建提交后正常快进推送 main；原本地 main 及其他未提交文件保留，后续开发需先协调与 origin/main 的分叉，不能强推。
