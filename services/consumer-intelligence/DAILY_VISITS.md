# 每日消费者访问 — 本地实现（2026-11-18）

**2026-11-30 搜索采集：** 新版 Consumer Intelligence collector 已上线，小程序 `1.5.4-ci-trial` 的搜索完成、酒款与酒厂点击已核对入库。微信小程序 `1.5.4` 与 Taplist iOS `1.4.0` 均已通过审核并上线。正式版已核对到两端搜索完成及 Taplist 结果点击，其他事件类型继续按实际样本观察。见 [搜索发布与体验数据](../../docs/SEARCH_ECS_REFACTOR_2026-11-22.md#2026-11-30-生产采集发布)。

**2026-11-26 07:55 网页队列修复已发布：** 同批上传期间新增事件在上一批成功后继续发送；每轮最多10批、每批20条，失败或无有效确认最多自动重试3次（1/5/15秒），保留原event_id及既有前台重试入口。恢复联网、页面隐藏/pagehide尽力flush，fetch使用keepalive；仍非零丢失保证，不篡改历史时间。11项测试和Vite构建通过，公开产物摘要及服务健康验证通过。旧站点备份`/var/www/taplist.bak.20261126075556`，机器证据`outputs/web-queue-fix-20261126/`。未修改ECS API/Worker、数据库、二维码绑定、Web Admin、小程序或Taplist客户端。实际新事件延迟改善需后续自然流量观察，不把部署成功当生产指标验收。

**2026-11-26 07:43（北京时间）最新只读收数复核：** 最近24小时正式入库小程序951条、Taplist297条、网页81条；小程序/Taplist上传延迟P95为2.32/4.46秒。HTTP日志batch1095×202、identity71×202、Feed348×200，未见请求级错误；202仍不证明批次内零拒收。11/22以来小程序TAP成功14、关注成功11、路线曝光189、大地图打开12，补齐此前缺样本的事件种类；Taplist TAP成功5，关注仍无正式样本。网页81条中8条迟到超过1小时、最长约45.6小时，迟到原因未定位，不能声称网页实时统计完全正常。小程序94条客户端时间略晚于接收时间，最大偏差3.679秒，无超过1分钟者。11/25访客标识：小程序82、Taplist10、网页18，分别统计不当跨渠道真实人数。证据在`outputs/consumer-collection-verification-20261126/`；未写生产、未注入测试事件。下方11/22核验与缺样本结论保留为历史记录。

## 2026-11-26 对话收口（依据 11/22 核验，不是今日实时检查）

小程序 1.5.3 已审核上线，产品负责人于 11/26 确认上线验证完成。用户于 11/22 确认 Taplist 本轮 OTA 已发布，未提供本批 EAS group ID。ECS、网页及管理员查询函数已完成部署或应用。Web Admin 由用户自行发布，本对话尚无最终发布确认。

11/22 03:23（北京时间）的生产只读核验：11/21 起收到小程序 1.5.3 正式事件 145 条、Taplist 正式事件 234 条，前台打开分别 33 / 34 次，上传延迟 P95 为 3.06 / 3.38 秒，成功关联账号 4 / 2 个。Taplist 保持包版本 1.3.2，因此这些总量不能全部归为某个 OTA；新 consumer_open/action 证明已有设备运行新采集代码。网页的酒单加载、可见小程序码事件也已收到。原始聚合证据：`outputs/consumer-collection-verification-20261122/aggregate-checks.jsonl`。

小程序 1.5.3 首次收数为 11/21 23:23；其后检查窗口中 batch 187×202、identity 15×202、Feed 68×200，未见 5xx。此前当天 identity 有 2 次 503，阶段为 identity_body；尚不能声称历史偶发故障已修复。HTTP 202 支持逐项拒收，现有日志没有批次内拒收总量，不据此声称零丢失。

核心交付可以收口；保留以下独立后续项，不标记为已完成：

- TAP 成功、关注成功、路线曝光/大地图打开在上述正式环境窗口没有样本，仍需真实事件核验；未重查 11/22 之后是否已有样本。
- 身份关联偶发 503 的根因与批次内拒收可观测性；匿名/未升级/关闭采集等覆盖边界继续保留。
- Web Admin 发布及页面验收由用户负责，尚未确认；Users RPC 已生效但迁移历史未登记，不应因此重复执行 SQL。
- 90 天事件保留维护的自动调度在既有 RUNBOOK 中仍未完成；不能将保留策略与自动执行混为一谈。
- Latest“日期→门店→酒款、同日同店合并”已在新版完整列表接入。发布时先更新 ECS Feed 服务，再发布客户端；旧客户端沿用原排序。小程序既有路线问题和营业时间迁移登记见 [1.5.3 发布记录](../../../no-menu-miniprogram/docs/releases/2026-11-21-v1.5.3.md)。

本次仅补文档和保存已有脱敏聚合结果，未访问生产、未修改代码或数据库、未提交推送。下方旧日期状态为历史记录。

**2026-11-21 发布记录**　微信小程序 **1.5.3 通过审核并正式上线**，访问、打开、行为、入口及路线统计随新版发布。ECS 接收端及公开网页已发布。管理员迁移 `20261120083241_consumer_admin_account_semantics.sql` 已由用户执行，三个函数经只读比对与本地一致，匿名/PUBLIC 无执行权限，保留超级管理员校验及 5 秒超时。迁移历史表当时未登记。小程序版本范围见 [1.5.3 发布记录](../../../no-menu-miniprogram/docs/releases/2026-11-21-v1.5.3.md)。

**2026-11-21 网页发布更新：** 14:48 CST，公开 Taplist 网页已通过原 ECS 静态发布流程上线，新增来源/酒单加载/引导/可见码事件及第一方存储隐私说明；网页 5/5 测试和 Vite 生产构建通过。备份目录 `/var/www/taplist.bak.20261121144833`；线上主包 `/assets/main-p8ySv8Wu.js` 与本地产物 SHA-256 一致（`21239cb12ddf8adb5289b181ee368ad10a0e6213fa42f6d2694429b6dbc23ae1`）。Web Admin 由用户另行发布；本轮未发 Taplist OTA、小程序、Supabase RPC 迁移或修改推荐服务。日志：`outputs/consumer-web-release-20261121/`。

只读收数核验截至 2026-11-21 14:46 CST：11/19 网页 2 / Taplist 1 个访客标识；11/20 网页 27 / Taplist 4；11/21 网页 10 / Taplist 4。当前访问表无小程序记录，不能解释为小程序零访问。所有这些记录均为 consumer_visit，已识别账号为 0；不代表没有注册/登录用户，也不代表完整打开次数。所选时段按渠道×安装标识去重，不能将每日数简单累加为时段访客或真实人数。后台身份解析/未升级客户端/分析关闭等缺口应独立看待，不补造历史数据。

**2026-11-20 ECS部署更新：** API已发布至`consumer-analytics-20261120`，打开/行为/来源新契约及报表查询已在Node26真实环境验证。Worker、Bundle、CI迁移与业务数据不变。下方“未部署”是本地阶段记录；客户端/Web Admin/网页仍未发布，Users所需Supabase管理员RPC迁移未执行。部署摘要、验证与回退见[RUNBOOK](RUNBOOK.md#2026-11-20消费者访问与行为采集ecs部署)。

## 2026-11-20 本地落地结果（未部署）

本节状态优先于下方设计草稿。小程序已对受版本管理的JS/JSON/WXML/WXSS及采集模块、依赖声明搜索PostHog，未发现SDK、调用或配置，因此没有删除微信分析/ECS。Taplist和网页的PostHog保留。

已实现：

- ECS新增consumer_open、consumer_action、consumer_entry严格契约；旧事件信封兼容可选environment。新自然日统计仅纳入有release证明的访问、打开、有效行为和入口事件。打开与网页加载分列；有行为访客来自同一分母并集，不用旧滚动报表拼分子。
- 小程序/Taplist前台打开去重；页面/语言变化不增加打开。小程序平台数字场景值entry_scene与二维码scene内容分开，不上传任意启动参数。搜索完成、TAP成功、关注成功走原队列；幂等TAP成功保留created_drink/created_venue=false，不当作新增记录。
- 网页成功酒单加载、引导点击、实际50%可见的小程序码展示直接异步进入ECS；PostHog独立发送。网页来源取现有校验结果；小程序码解析与目标页加载分开。重复React效果不重复记同一页面来源；观察器卸载清理。
- Web Admin原五视图增补打开、行为参与、每日账号和来源明细；Users与Intelligence互链。Users修正身份/日期标签，支持未绑定身份但有业务记录的消费者及按需20条分页TAP/关注详情。
- 新本地迁移20261120083241_consumer_admin_account_semantics.sql仅更新管理员只读RPC及EXECUTE授权，不新增/改写业务表和账号记录。列表拆账号创建与微信绑定，24小时计算增加下界；详情拒绝非管理员、管理角色账号、无消费者依据账号及无效分页。没有将迁移应用于生产。
- 异步隔离：小程序队列写入合并到微任务；网页入口入队调度到任务；Taplist达到批量阈值改为调度发送、核心enqueue捕获异常；隐私选择保存不再等待PostHog.ready/optIn，SDK异常不会阻止确认。隐私选择仍必须保存，不跳过同意。网络队列仍有界、有限超时及幂等重试；不声称进程崩溃前尚未落盘的数据零丢失。

Users已补近90天账号渠道摘要：服务端在管理员授权后，通过只读admin_resolve_consumer_ref解析既有短标识，再用现有userKey HMAC查询resolved且release的CI事件；返回渠道最早/最近观测、打开与会话数，不向浏览器返回UUID、CI user_key或事件明细。没有可靠关联记录时显示暂无，不冒充首次使用或将登录前匿名历史归入账号。真机和浏览器交互验收、生产收数仍未执行。

接口增量（旧字段保留）：

```json
{"event_id":"<uuid>","event_name":"consumer_action","schema_version":1,"occurred_at":"<ISO time>","session_id":"<uuid>","session_started_at":"<ISO time>","environment":"release","action":"tap_succeeded","created_drink":false,"created_venue":false}
```

仍通过POST /api/analytics/v1/events/batch，返回accepted/duplicates/rejected。consumer_open无action；consumer_entry的action为menu_loaded/code_resolved/code_visible/guide_clicked/target_loaded。可选来源字段受白名单约束，不允许URL、user_id、token、搜索正文。

管理员报表visits新增summary/daily/channels中的opens、menu_opens、actions、engaged_visitors，另有behaviors按日/渠道/行为的events与visitors，以及entries按渠道/阶段/门店/入口/物料/浏览器/场景值聚合。visits.definition为consumer_activity_v2；旧窗口的summary/feed/business不变。

Users继续调用admin_list_consumer_users；新行semantics_version=2、registered_at为账号创建、wechat_linked_at为微信绑定，source增加unbound。账号渠道摘要使用同一GET /api/internal/v1/intelligence-report?user_ref=<16位既有标识>；不允许混用days/application，非超级管理员403，无效范围400，依赖故障503。响应scope(from/until/retention_days=90)、channels(channel/first_observed_at/last_observed_at/opens/sessions)。它与全局聚合独立，使用相同管理员权限、受控origin和5秒SQL超时。

详情调用admin_get_consumer_user_detail({p_user_ref,p_offset})，响应ok/offset/limit/tap_count/follow_count/taps/follows，不返回用户UUID或认证信息。旧RPC仍可显示列表，但明确标旧混合日期；未迁移时详情显示错误，不伪造空历史。

本轮验证：ECS check 177通过、1条既有跳过；小程序preflight 324/324；Taplist上传/隔离与Admin展示19/19；网页5/5且Vite构建通过；Admin tsc通过；新增聚合真实SQL与管理员RPC合成数据SQL通过。完整PostgreSQL回归首次46通过、2失败（同一并发子测试及父测试），原样单独重跑4/4、完整重跑48/48。采样DB比宿主约慢8.5ms，而该测试使用5ms间隔，疑似时间敏感；没有修改原断言或推荐代码，不隐瞒首次失败。

构建阻断：Taplist preflight卡在AsyncStorage依赖声明文件读取，Expo导出未开始；Admin next build无完成结果。本轮停止了自己的挂起进程，不改依赖。不能标为完整发布验收通过。

可复现命令：CI目录npm run check、node test/run-admin-report-local.cjs、专用本机CI_TEST_DATABASE_URL下npm run test:integration；根目录node scripts/test-consumer-users-sql.cjs、node --test taplist-mobile/tools/analytics-isolation.test.cjs taplist-mobile/tools/intelligence-upload.test.cjs scripts/test-intelligence-presentation.cjs；小程序npm run preflight；网页node --test tests/consumer-visits.test.js及npm run build。测试日志与results.json在outputs/consumer-analytics-local-20261120/。

发布仍需统一安排：先管理员RPC迁移和ECS兼容契约，再Admin及客户端；保留既有信任摘要、CORS与隐私审查。未提交、推送、部署或写入生产。上述所有本地增量不能视为正式收数已开启。

## 2026-11-20 代码复核与更新方案

本节取代此前聊天中的待开发范围；下方原实现记录保留。这里只更新方案，不实施新增采集、不处理其他未提交代码、不部署。结论来自当前工作区源码与针对性测试，不代表已核实生产版本、PostHog后台或微信后台实际收数。尤其consumer_visit、语言统计和Beer Route增量不得仅凭本地代码标为线上可用。

### 已实现范围：不要重复建设

| 能力 | 当前实现与数据流 | 剩余边界 |
| --- | --- | --- |
| 每日访客、会话、已识别账号 | 三端consumer_visit → ECS → visits；北京时间自然日、正式环境、渠道内访客去重、可信账号去重 | 已有本地实现，不是打开次数；每日表尚未展示已有的accounts列；未核实生产接入 |
| 英文访问 | language、英文访客/会话/账号、英文会话占比、语言未知 | 已实现，保留；不能把中英文会话直接相加 |
| 应用生命周期 | Taplist PostHog配置captureAppLifecycleEvents=true；微信分析承担平台访问统计 | 不是“完全没有打开数据”；ECS没有统一打开事件，不能直接拼接两平台计数 |
| 页面浏览 | Taplist AnalyticsTracker发送screen_viewed到PostHog，覆盖固定路由；微信有平台页面分析 | Taplist路由映射未覆盖所有当前页面；ECS没有统一页面浏览报表 |
| 门店/酒款/活动详情 | 小程序成功加载后上报；Taplist useIntelligenceDetail → recordDetailOpened成功加载后发ECS | Taplist部分同名PostHog事件来自点击；必须按通道解释，不能将两者相加 |
| 搜索 | 新版 collector 已部署；两端候选把搜索完成、失败和酒吧／酒款／酒厂点击直接送到 ECS | 小程序体验版已落实真实事件验收，正式版待对账。采集口径见 [搜索统一采集](../../docs/SEARCH_ECS_REFACTOR_2026-11-22.md#16-2026-11-28-搜索统一采集本地候选) |
| TAP | 两端drink_light_succeeded已有平台事件；ECS已有consumer投影的TAP事实与归因报表 | 成功操作事件不等于新增酒款记录；当前全渠道业务事实不能拆成渠道行为漏斗 |
| 关注 | 两端已有关注业务成功调用与状态更新 | 未发现通用关注成功事件及Dashboard关注统计；不能称“只需显示已有事件” |
| Feed | 曝光、点击、按模式/位置/渠道/版本CTR；同账号同店同酒点击后72小时TAP | 已实现，不重做；不是随机实验、购买或验证到店 |
| 浏览后的TAP | 24/48/72小时Observed Assisted Visit、门店分布、全渠道TAP账号及记录数 | 已实现；消费日06:00分组，不改成访问统计的自然日；不受渠道筛选影响 |
| 精酿地图 | 小程序新增beer_route_impression与beer_route_map_opened；ECS契约和通用事件明细可接收展示 | 本地待统一发布；目标店导航已有事件，但不是同一路线漏斗，无需新建专属Dashboard |
| 网页酒单来源 | PostHog已有web_bar_viewed、验证后的qr_id/placement、引导/复制/App入口点击 | ECS本地网页路径只有consumer_visit；来源明细未接入当前Dashboard |
| 小程序码 | wx.reportEvent已有qr_entry_opened，门店码解析成功时记录bar/placement | 解析成功不等于页面成功；未进ECS，没有完整小程序入口场景与码级报表 |

主要证据：`taplist-mobile/lib/analytics.ts`、`components/taplist/AnalyticsTracker.tsx`、`lib/intelligenceAnalytics.ts`、`lib/useIntelligenceDetail.ts`；相邻小程序`utils/analytics.js`、`utils/intelligence-trial.js`、`utils/consumer-visit.js`、`pages/bar/bar.js`；相邻网页`src/pages/BarTaplist.jsx`、`src/lib/analytics.js`。

### 当前Dashboard全部五个视图

源码：`app/admin/platform/intelligence/page.tsx`与`report-presentation.ts`；数据：`services/consumer-intelligence/src/admin-report.js`。前端直接请求既有ECS `GET /api/internal/v1/intelligence-report?days=7&application=all`，不是新增Next API代理。

| 视图 | 已实现内容 | 本轮方案处理 |
| --- | --- | --- |
| 每日访问 | 自然日访客、账号/会话摘要、语言、趋势、每日渠道表、缺数据提示 | 原位增加打开与行为参与统计；补每日账号列 |
| 门店与酒款 | 详情打开概览、每日趋势、门店/酒款Top50、浏览城市、来源 | 保留；补已验证网页/码来源分区，不另造重复排行榜 |
| 上新效果 | for_you/latest、home/feed_page、曝光后点击率、版本明细、72小时点击后TAP | 保留原公式、时间窗、归因与解释 |
| 浏览后的TAP | 全渠道TAP与账号、24/48/72小时关联访问组、门店明细 | 保留；不拿此处全渠道TAP作某渠道访问转化分子 |
| 采集健康 | 上传P50/P95延迟、迟到、时钟倒置、身份状态、投影新鲜度、刷新队列、事件明细 | 保留；增加新事件接入覆盖信息即可 |

HTTP错误/请求耗时、拒绝与重复上传总量、设备端未上传事件仍未接入健康页；已有null及“尚未接入”提示是正确的，不应换成零或全绿。旧四页按滚动24h/7d/30d，只有visits按自然日；旧查询也没有visits同等的release过滤。不能直接用旧页总量除以每日访问人数。

### 更新后的最小实施方案

1. **补打开事件，不重做访问系统。** 保留consumer_visit的session×北京时间日期×语言去重及跨日活跃检查。单独补ECS消费者前台打开事件：冷启动/后台返回消费者页面各一次；App与Page回调不得双计；页面切换、语言切换、定时器不增加打开。小程序进入商户页不计消费者打开，首次进入消费者页面再记录一次。Taplist现有PostHog生命周期继续独立保留，不回灌相加。网页“酒单打开”使用成功加载事件，前后台恢复不作为新酒单打开。
2. **补行为接入及日聚合。** 复用ECS现有成功详情、导航事件；把现有搜索完成和TAP成功调用点接入ECS，关注在业务成功处补事件。TAP明确区分成功操作、created_drink/created_venue及新增业务记录，幂等成功不虚增新增TAP。新增查询统一使用release、自然日、三消费者渠道与同一身份口径，不直接复用旧滚动汇总的分子。事件缺乏环境证明时标为旧覆盖，不猜测正式环境。
3. **先做可验证的每日参与，不做隐式打开漏斗。** 每日活跃访客取当日访问标记或有效消费者打开/行为的标识并集；有行为访客取至少一次有效行为的子集，参与率不超过100%。行为次数只累计门店详情、酒款详情、搜索完成、导航点击、TAP成功、关注成功，不再把同次Feed点击计入；曝光、页面浏览和系统事件排除。按行为分别给出次数/访客数。前版“每次打开后行为率”暂缓：当前没有可靠的打开关联ID，不能用session或最近时间猜测归属；日参与率足够先回答本轮问题。
4. **补来源，不建设跨端身份追踪。** 网页复用现有QR校验及事件触发点，把成功酒单加载、引导点击送入ECS，保留原PostHog；成功加载按页面实例去重，重绘不增计。小程序将码解析及目标页成功分开记录；来源拆为入口、已验证物料位置、打开环境。未验证参数和复用物料无法区分时显示未知。微信场景值与二维码scene内容分开处理，只保留所需枚举/已验证标识，不上传原始URL或任意查询参数。
5. **网页到小程序分阶段展示。** 现有wechat_miniprogram_code_viewed在取得图片URL时发送，不等于实际可见；若要真实展示量，新增明确版本的可见事件，不改旧名历史语义。展示、引导点击、码解析成功、目标页成功分别列出。相同码可能用于网页和实体物料，无法证明网页来源的小程序到达不归给网页，不计算跨端转化率。本轮不增加动态归因码或跨端个人关联服务。
6. **缩减页面统计范围。** 保留Taplist screen_viewed和微信页面分析；本轮不全量复制到ECS。先用已有详情行为解决“做了什么”；新增全页面ECS报表不是当前每日访问/来源统计的前置条件。
7. **沿用五个Dashboard视图与接口。** 每日访问增补上述指标；门店与酒款增加网页/小程序码来源区，保留原来源表及统计时间提示；其余三页不重做。接口只增补兼容字段，保留旧summary/daily/feed/business语义。网页成功加载与应用打开分渠道展示，跨渠道访客叫“标识合计”而非人数。无收数/未接入与真正零行为分别显示。

保留英文统计、既有权限、60秒缓存、单报告并发、SQL超时、事件队列/去重/擦除与90天保留。采集失败不得影响业务；不增加Schema、服务、推荐功能或常驻聚合任务。新增字段与事件沿用现有严格契约，发布时必须先ECS兼容再客户端。网页新增第一方采集的隐私披露和CORS须在统一发布前验收。

### 用户页分工、异步隔离与网页接入补充（2026-11-20）

**保留两个页面，不合并。** `/admin/platform/users`负责账号与业务状态；`/admin/platform/intelligence`负责渠道、访客和行为的聚合。两页增加普通互链即可，不将匿名访问硬绑定到账号，也不向聚合报表引入用户明细。

本地依据：`app/admin/platform/users/page.tsx` → Supabase `admin_list_consumer_users()`，定义位于`supabase/migrations/20261008120000_admin_list_consumer_users.sql`。本轮只读代码，没有查询生产账号或确认线上RPC定义。

| 用户页当前字段 | 实际口径及修订要求 |
| --- | --- |
| 微信 / App / 微信+App | 依据微信身份与Apple provider；不是实际访问渠道。改称微信身份/Apple身份/两者已绑定，不能把Apple身份自动视为已使用Taplist |
| 用户覆盖 | 当前仅微信或Apple身份，且排除所有有user_roles记录的账号；Taplist仅匿名身份的消费者遗漏。补消费者账号范围时，以已确认消费者业务资料/TAP/关注为依据，不枚举全部Auth匿名账号冒充消费者；纯匿名浏览留在intelligence |
| 注册 | 微信取consumer_wechat_identities最早created_at，否则Auth created_at；统一概念应拆为账号创建与微信绑定，保留Apple绑定信息可用性边界，不再使用混合日期表示首次使用 |
| 最近微信登录 | 微信身份last_login_at；不是每次打开，也不是Taplist最近活跃。保留准确标签，不将Token刷新等同主动登录 |
| 首次/最近使用 | 目前无此字段。后续只能展示可信绑定账号在各渠道的“最早/最近观测访问”，同时显示覆盖起点和90天保留边界；不能声称人生首次使用，不回填登录前匿名历史 |
| TAP / 关注 | 当前现存user_drink_lights/user_bar_follows数量，不是历史累计操作数；取消或删除会改变值。顶部多数业务卡片仅统计微信身份用户，须注明或改为所选账号范围 |
| 最近记录/关注 | 当前TAP last_activity_at与现存关注created_at最大值；不是最近应用使用时间 |
| 24小时内激活 | 当前仅检查first_core_at <= registered_at+24h，缺下界；已有TAP后才绑定微信可能被误计。后续应按统一账号创建时点校验0至24h区间；现存记录删除后无法还原历史激活，需标注“基于当前保留记录”，无历史证据不能当作确定未激活 |

用户页保留搜索昵称/短标识、身份绑定、账号日期、现存TAP/关注数量；后续增加只读按账号展开的关注门店及TAP摘要，采用服务器授权、按需分页，默认不导出全量历史。此为计划，不是现有详情功能。新增实际渠道使用摘要需在服务端通过已有可信账号映射关联ECS，不能从昵称、Apple身份或前端短哈希猜测；暂不为此引入新的身份系统。没有可信映射时显示未知。不要直接将现有聚合intelligence接口改为账号明细接口。

**异步与故障隔离是验收条件，不是本次已经证明的结论。**

- 小程序现有ECS通过定时队列上传，track/trackFeed捕获存储等异常；但每条路径仍调用wx.setStorageSync。网页本地访问队列也在调用栈同步localStorage写入。网络异步不等于整个采集过程无阻塞；改为内存入队、调度后批量持久化/上传，队列与重试保持有界，禁止在渲染/点击业务链等待网络。
- Taplist普通trackEvent已有try/catch，ECS持久化串行异步并捕获失败；但FirstLaunchLegalGate.onContinue等待setAnalyticsEnabled，而后者等待posthog.ready/optIn/optOut。SDK悬挂仍可能拖住首次确认。必须把“保存用户隐私选择”与“启动分析SDK”分开，业务只等待必要的隐私选择保存；SDK初始化和上传在后台执行、捕获异常并有超时。不能为绕过等待而跳过用户同意保存。
- 网页trackEvent等待initializeAnalytics，且动态import/capture没有统一错误兜底；BarTaplist中void trackView、void trackEvent也未全面catch。void只是不等待，不会消除Promise rejection。所有采集入口须同时隔离同步异常与异步拒绝；PostHog故障不得阻止ECS收集或二维码/跳转业务继续。
- auth回调、页面可见性、Feed证据采集、地图observer等入口一并检查。分析身份关联失败不得阻塞浏览、业务登录、TAP或关注；业务API自身的认证/错误处理必须保留。
- 故障测试注入：SDK初始化永不完成、同步throw、Promise rejection、存储不可用/写入失败、离线、超时、429/5xx、畸形响应和队列满。断言页面可进入、业务成功结果不变、导航/码显示正常、无未处理rejection、无无限重试或队列增长。生产环境不注入故障。

**网页来源直接进入ECS。** 扩展已存在的consumer_web批量事件路径与CI私有ci.events，来源为浏览器调用点直接采集，不从PostHog二次拉取并累加。白名单事件覆盖酒单成功加载、已验证码来源、实际可见码展示、引导点击；保留event_id幂等、环境/会话、允许的公开门店和QR标识，拒绝完整URL、任意查询参数、认证信息和个人输入。ECS与PostHog各自独立失败，Dashboard只用ECS为该组指标计数，旧PostHog记录不混入。匿名公开事件接口不能当作可验证客流或抗造假系统，继续沿用校验与限流。

网页匿名标识只表示浏览器，不新增登录要求。沿用现有DNT/GPC、受控CORS、隐私披露与90天保留/擦除规则，不修改Supabase业务表。身份/来源展示与实际可证明程度一致：引导点击不是小程序到达，码共用时不能归因网页成功转化。Admin在现有“门店与酒款”分区展示来源，在“每日访问”展示渠道量，无须新服务或另建Dashboard。

本补充仅更新设计；上述用户字段修订、异步缺口修复及网页新事件接入仍待本地实施与隔离测试。不能据此宣称所有现有埋点已完全非阻塞。

### 验证与交付边界

上一轮Dashboard核查在Node v24.5.0执行：`node --test scripts/test-intelligence-presentation.cjs` 6/6通过；CI目录执行`node --test test/admin-report.test.js test/assisted-visits.test.js contracts/test/beer-route.test.js` 13/13通过。初次本机监听受沙箱EPERM限制，允许隔离本机测试端口后原断言全部通过。本轮用户页与异步补充仅静态检查，未新增执行测试；上述测试不证明新列出的异步边界安全。没有执行数据库集成、完整客户端构建、真机、生产收数或浏览器视觉验收。

后续实施需覆盖前后台/页面回调去重、跨午夜/语言不增打开、商户排除、离线补传、匿名与换号、仅行为但访问标记丢失、Feed与详情不重复、TAP幂等成功、关注失败、QR验证与页面失败、未知来源、跨渠道不冒充人数、历史报表不回归。新行为正式环境范围与分母必须同测。保留旧客户端“未接入”状态，不补造历史。

本轮没有改业务代码；只更新本方案及Dashboard文档入口。全部待发布增量（含每日访问、语言与精酿地图）留待功能完成后一起验收发布，不提交、不推送。

状态：本地代码与测试，未部署ECS、Web Admin、网页或客户端，未发布OTA。不能据此认为当前线上已开始采集。复用既有事件存储、身份解析、隐私擦除及管理员报表，不新增数据库迁移，不改Feed或推荐算法。

## 范围与采集

| 渠道 | application | 本地入口 | 排除/边界 |
|---|---|---|---|
| 小程序 | miniprogram | app.js组合Page可见性；utils/consumer-visit.js消费者路由白名单 | 商户管理/登录/店铺操作不启动访问定时器；沿用采集开关 |
| Taplist | taplist | AnalyticsTracker及现有前台生命周期 | 沿用使用情况分析同意；后台不产生访问 |
| 消费者网页 | consumer_web | 相邻taplist-web/src/App.jsx及lib/consumer-visits* | 仅首页、tonight、bar、隐私/条款/支持页；POS、Admin、未知路由排除；尊重DNT/GPC |

网页现有PostHog保持原样，新增ECS路径不发送URL、referrer、搜索词或身份；网页没有可靠账号绑定，不为统计创建账号。浏览器使用独立第一方localStorage UUID；被禁用时不生成短暂标识反复冒充新访客。网页存储范围变化须在未来发布前核对隐私披露，不能继续将所有网页分析描述为无存储。

新增严格事件 `consumer_visit`，schema_version=1，仅包含event_id、occurred_at、session_id、session_started_at、environment及可选 `language=zh|en`。Taplist与小程序写入当前实际显示语言；旧客户端或未提供语言的渠道在报表中保留为unknown，不猜测。通过原 `POST /api/analytics/v1/events/batch` 上传；新增application=consumer_web。环境明确为release/trial/develop并固定在事件中，离线补传不按上传环境改写。ECS去重/身份重算和抹除沿用现有机制；不信任客户端user_id。

访问去重键扩展为session + 北京日期 + 显示语言：同日切换语言可以补充另一种语言证据，但总会话仍按channel + installation + session去重，不因切换语言加倍。

每次进入前台消费者页面检查一次；同session、同北京时间日期只发一次，持续可见时定期检查跨午夜。被动检查不延长会话，不每分钟增加会话或访问次数；闲置30分钟后再次进入产生新session。换号/重新登录沿用原session轮换，再产生访问，账号从服务端可靠绑定解析，匿名历史不猜测合并。队列最多200条/7天；失败重传保持event_id。未上传、永久拒绝或超期丢弃可能造成漏计。

小程序和Taplist复用原队列。网页轻量队列保存同样边界的数据，在可见页面的路由/前台/每分钟检查时重试；网页各标签页独立session，installation来自同源存储，不使用指纹。没有跨设备自然人识别能力。

## 报表与口径

原管理员接口增加 `visits` 对象，原有summary/daily/feed/business仍保持滚动窗口口径；新增页明确采用 `visits.scope`：北京时间自然日，days=1为今天，7/30为包含今天的7/30个日期，until为报告截止时刻，左闭右开。今天标记截至当前；旧数据不回填consumer_visit。

- 只统计consumer_visit、environment=release及三个消费者application，排除历史ios标签、unknown和未接入应用。
- visitors：COUNT DISTINCT(channel, installation_id)。跨渠道同一个标识仍分开计数；合计标为访客标识合计（非人数）。
- sessions：COUNT DISTINCT(channel, installation_id, session_id)。不是打开次数；跨日持续同一会话在两日各有记录，但全窗口去重一次。
- accounts：COUNT DISTINCT resolved_user_key，仅identity_state=resolved。多个渠道确实对应同一账号时总计去重；不把匿名标识当账号、不按设备猜测归并。不是实名自然人数。
- english_visitors / english_sessions / english_accounts：在对应去重口径中筛选至少一条 `language=en` 的访问证据；英文会话占比为english_sessions / sessions。
- unknown_language_sessions：缺少language的会话，用于暴露旧客户端/尚未接入渠道覆盖；不按系统地区、IP或其他事件回填。
- visits.summary为所选自然日窗口去重；visits.daily为每日总计；visits.channels为每日渠道明细。各天/各渠道的去重账号数不能直接相加。
- 无事件日期在图表/表格显示缺数据而非已验证的零访问；某渠道无记录不等于没有用户。拒绝分析、旧客户端、网络/队列等限制需一起解读。环境由客户端报告，release中仍可能有测试人员，不声称完全排除测试。
- 不返回账号、installation或session原值。原管理员授权、只读REPEATABLE READ、SQL超时及缓存不变。数据保留仍受原90天政策影响，不是永久日统计台账。

## 本地验证

- ECS `npm run check`：174通过，0失败，1条既有实采样本测试跳过。
- 新报表真实PostgreSQL：`node test/run-admin-report-local.cjs`通过；仅现有127.0.0.1:55433隔离测试容器，新建独立库。覆盖午夜、原ID重复、同标识跨渠道、同账号跨渠道、匿名、开发环境排除、历史空窗口及不泄露身份。
- 原PostgreSQL完整回归：48/48通过。维护测试的过时“5个迁移”断言更新为精确核对既有001–006六个版本；没有新增或修改迁移。
- 小程序 `npm run preflight`：318/318通过，包含页面回调保留、商户排除、退出页面停止计时及访问去重。
- Taplist `node --test tools/intelligence-upload.test.cjs`：10/10通过，覆盖同会话跨日、匿名、关闭分析、前后台、换号及队列并发。
- 网页 `node --test tests/consumer-visits.test.js`：3/3通过；`npm run build`通过，保留既有bundle体积警告。
- Admin展示单测：6/6通过，包含英文会话占比计算；TypeScript检查通过。完整生产构建状态及Taplist完整构建另见下方验证限制，不混为通过。

## 发布前边界

先发布兼容新event/application的ECS，再发布三端及Admin；旧Collector会拒绝新事件，不能先发客户端。消费者网页的实际origin须沿用受控CORS配置验证，不使用通配符。部署时需按照既有Reader信任摘要流程更新资产，本次不改生产配置。

还需真机/浏览器实际前后台、午夜、拒绝分析、生产CORS和匿名/已绑定账号对账。本次没有请求生产Feed、没有写生产事件或数据库，也没有提交/推送。

## 完整构建限制（本轮未通过）

Taplist两次preflight停在TypeScript依赖读取，进程采样显示uv_fs_read/read，打开文件为node_modules/react-native-screens/lib/typescript/components/bottom-tabs/BottomTabs.types.d.ts；没有产出完整类型检查结果，Expo导出未开始。Admin的Next生产构建也长时间无完成结果。本轮停止这些本地进程、保留日志；没有更换依赖或将构建标记通过。Admin独立tsc和前端逻辑测试已通过，消费者网页Vite完整构建已通过。后续需恢复本地构建环境后补跑Taplist preflight、Admin build，再进行真机/浏览器视觉验收。

本次源码修改范围：ECS事件契约/collector/admin-report及相应tests；Admin现有page.tsx及report-presentation.ts；Taplist AnalyticsTracker/intelligenceAnalytics及上传测试；小程序app.js、consumer-visit包装器、intelligence-trial与测试；相邻taplist-web的App及consumer-visits模块/测试/README。其他工作区已有改动不属于本轮，没有覆盖或提交。taplist-web当前目录没有.git，本轮未初始化或变更仓库结构。
