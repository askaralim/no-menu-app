# Documentation index (source of truth)

**2026-11-26 本对话收口：** 推荐、客户端发布与消费者采集核心交付已完成；11/22 生产收数证据和仍未完成的独立后续项统一留档于 [每日访问收口记录](../services/consumer-intelligence/DAILY_VISITS.md#2026-11-26-对话收口依据-1122-核验不是今日实时检查)。不代表本索引中的其他并行任务已完成。

Last updated: 2026-12-07（Taplist iOS 生产 OTA 已发布，小程序 1.6.0 已提交审核）。

## 2026-12-07 客户端发布进度

| 客户端 | 发布方式 | 本轮已记录的改动 |
| --- | --- | --- |
| 微信小程序 | [1.6.0 已合并提交微信审核](../../no-menu-miniprogram/docs/releases/2026-12-07-v1.6.0-candidate.md)，等待结果 | 酒款详情支持全屏查看完整海报，双指缩放至 4 倍，轻点图片或右上角 × 关闭，长按不弹菜单。关闭按钮按图片边界定位并避开微信胶囊。商户端酒单图片改动见下方 12 月 5 日记录。 |
| Taplist iOS | [生产 OTA 已发布](../taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md#2026-12-07-ios-生产-ota) | 酒吧酒单和酒款库的详情页均支持轻点海报看全图，轻点图片或 × 关闭，长按不弹菜单。「我的 → 关于」移除电话入口，中英文均显示微信号 `nomenuapp`。iOS 首页酒吧搜索框随键盘自动避让。 |
| Tonight POS | OTA | 商户端「完整酒单」与「今晚上新」高清 PNG 导出优化，范围与真机验证情况见下方 12 月 5 日记录。 |

小程序海报模板和样式已编译，7 项详情页测试通过。Taplist 类型检查和海报预览回归测试通过。待真机复核小程序缩放、长按和关闭按钮与胶囊的间距，以及 Taplist 海报手势和 iOS 键盘弹出、收起后的布局。

**2026-11-30 上线状态：** 产品负责人确认 Taplist iOS `1.4.0` 与微信小程序 `1.5.4` 均已通过审核并上线。Taplist TestFlight 已由用户验证；小程序体验版已完成测试，ECS 已核对两端正式版搜索完成和 Taplist 结果点击。上一正式版本分别为 `1.3.2`（build 48）和 `1.5.3`。见 [Taplist 发布记录](../taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md) 与 [小程序发布记录](../../no-menu-miniprogram/docs/releases/2026-11-30-v1.5.4.md)。

**POS & 小程序酒单图片重构（2026-12-05 本地已验证；小程序已随 1.6.0 提审，POS 待 OTA）：** POS (`FullTaplistPoster` / `TonightSharePoster` / `TonightShareSheet`) 与小程序 (`menu-export` / `tonight-share`) 已统一为高清 PNG 导出与一致卡片视觉：双端均支持深色/浅色主题及「不加入 / 网页码 / 小程序码」三选一；完整酒单按酒头序号左到右排列，横版 4:3 单页最多 16 款（超 16 款均分分页）；今晚上新 3:4 海报按 1–5 款自适应版式（1 款大竖卡、2/3/5 款四角平衡横卡、4 款 2×2 网格），统一卡片右上角状态标签并全档支持酒款简介。POS 端同步修复了离线高分截图清晰度、双栏末行单卡对齐及切换酒款后按钮卡加载问题。产品负责人已完成 POS 与小程序实机图片核验。见[商家操作说明](../supabase/OWNER_USER_GUIDE.md#导出酒单图片)。

**消费者搜索重构（2026-11-22，已上线）：** 搜索范围冻结为本城公开酒吧及当前在售酒款；Supabase 私有导出 RPC、独立 ECS Search/RDS 和公网路由已发布，Taplist 已有生产 OTA 接入；小程序 `1.5.4` 已接入并上线。新版搜索采集已于 11/30 部署。架构、口径、识别规则、验收和回退见[搜索设计与实施记录](SEARCH_ECS_REFACTOR_2026-11-22.md)。

**小程序 1.5.3 线上验收完成（2026-11-26）**　产品负责人于 11/21 确认微信小程序 `1.5.3` 通过审核并正式上线，取代 `1.5.2`，并于 11/26 确认上线验证完成。见 [1.5.3 发布记录](../../no-menu-miniprogram/docs/releases/2026-11-21-v1.5.3.md)。ECS 新采集契约与公开网页已发布；Web Admin 由用户发布；用户已于 11/22 确认 Taplist 本轮 OTA 发布，主要新采集事件已核验入库。

**2026-11-12 本地新增：** Web Admin「行为与 Feed 看板」包含发现与门店、Feed 与 TAP、数据质量三个视图。2026-11-13用户批准提交推送；Admin 托管发布结果待确认，ECS接口及数据库迁移尚未部署。权限、指标口径和部署步骤见 [内部看板](../services/consumer-intelligence/ADMIN_DASHBOARD.md)。

Use this file to find the **canonical** doc for a topic. Prefer current ops docs over design-era `docs/` archives.

**2026-11-20 发布后收尾：** 核心 Taplist OTA / 小程序 1.5.1 已发布；冻结推荐与视觉主逻辑，本地新功能暂缓发布。最新状态见 [11/18 状态报告（含 5 条英文勘误）](CURRENT_RELEASE_READINESS_2026-11-18.md)，后续验收只跟踪 [Release Stabilization 收尾清单](RELEASE_STABILIZATION_2026-11-20.md)。清单建立不代表修复已完成。

Consumer beer-list UI: [统一视觉与复用约定](CONSUMER_BEER_LIST_UI.md). New Feed / brewery / bar lists must reuse the client’s shared beer-row styles.

Taplist Feed / Reason V2 / 英文风格 / 第一方事件迁移：[2026-11-10 本地实现与手工验收](../taplist-mobile/docs/CONSUMER_INTELLIGENCE_PORT_2026-11-10.md)。已随生产 OTA 发布并获用户验收；最终范围以 [OTA 发布记录](../taplist-mobile/docs/OTA_CANDIDATE_2026-11-10.md) 为准，包含后续联合活动前台。

Consumer Product Pool 英文风格从数据库写入、Supabase RPC、ECS Feed 到小程序/Taplist 的运行契约：[Consumer style localization runtime contract](CONSUMER_STYLE_LOCALIZATION_RUNTIME.md)。

**Consumer Feed 服务端阶段记录（2026-11-08）：** 现有 ECS 已部署 E1 Taxonomy V2 + λ=1.0 及 Recommendation Reason V2。首页横滑最多6款、完整个性化 Feed 最多20款；新 Snapshot 返回真实去重 TAP 聚合证据，历史 Instance 保留原解释。本次未新增客户端入口，不代表消费者正式发布。部署摘要、真实验收边界与回退命令见 [Consumer Intelligence RUNBOOK](../services/consumer-intelligence/RUNBOOK.md)，解释契约见 [服务 README](../services/consumer-intelligence/README.md#recommendation-reason-v2)。此进展不改变下方已发布客户端版本状态。

**2026-11-10待办整理：** Taplist Feed 已随 OTA 开放并获用户验收；该阶段的小程序1.5.0提审事项已于2026-11-11由用户确认发布完成。转化效果验证及商户报表/长期归因仍未完成；运行维护事项以服务端 RUNBOOK 的分项记录为准。E2探索、隐式Family回退和凑数策略暂不实施；不重新要求额外ECS或新增Shadow阶段。完成范围见 [服务README](../services/consumer-intelligence/README.md)，具体边界见 [RUNBOOK文末](../services/consumer-intelligence/RUNBOOK.md)。

**跨端交付约定：** 小程序全部相关功能测试确认后，完整同步到Taplist，再逐项复验。服务地址/开放范围、request/response、认证、Feed/Reason、事件与异常处理统一见 [客户端接入手册](../services/consumer-intelligence/CLIENT_INTEGRATION.md)；手册与OpenAPI、Schema、可执行样例必须随实现同步保留。

**酒厂身份功能发布（2026-11-13）：** 用户确认本轮功能完成，小程序 `1.5.1` 已正式上线并取代 `1.5.0`。Taplist 对应功能已随 production OTA group `756d0c78-7371-4829-87af-e1ef29e3fba5` 发布。生产只读复核确认 tenant 旗标字段、8 个 V2 RPC 和国家代码回填结果已生效；仅剩 1 家酒厂缺少国家代码，83 个 tenant 中已有 2 个开启旗标。

**6×6 联名活动收口（2026-11-10）：** Taplist 首页入口、活动内容及全部图片展示已 OTA，并由用户确认验证完成；线上护照、打卡及活动海报仍以小程序为主。正式活动码已生成、上传并写入数据库，固定短码 `8b60ed3b`，海报码 scene 为 `p_8b60ed3b`；不再列为待创建。ECS 已核对17条真实 trial 操作入库。后台维护边界及证据见 [活动采集与正式码记录](../services/consumer-intelligence/CAMPAIGN_ANALYTICS.md#正式活动码与后台维护2026-11-10)，历史发布记录见 [1.5.0 发布记录](../../no-menu-miniprogram/docs/releases/2026-11-10-consumer-localization-feed-candidate.md)。

**酒厂身份与展示增量（已完成）：** Taplist TAP 文案与紧凑按钮已和小程序统一；酒厂关联使用 company ID 优先、旧名称回退，tenant 可通过默认关闭的开关让 V2 RPC 返回“旗标 + 酒厂”的展示名；酒吧酒款列表已补齐城市优先/国家回退的产地信息，酒款详情标题为 `36/43`。Taplist 和小程序发布状态及数据库验证边界见 [OTA 发布记录](../taplist-mobile/docs/OTA_CANDIDATE_2026-11-10.md#subsequent-increment--published-and-rollout-confirmed)。

Current POS binary: [`mobile/docs/APP_STORE_CONNECT_1.1.2.md`](../mobile/docs/APP_STORE_CONNECT_1.1.2.md). Recognition OTA record: [`mobile/docs/POS_RECOGNITION_OTA_2026-10-23.md`](../mobile/docs/POS_RECOGNITION_OTA_2026-10-23.md). Unified mini-program/POS drink-entry contract: [`mobile/docs/DRINK_ENTRY_AND_RECOGNITION_FLOW.md`](../mobile/docs/DRINK_ENTRY_AND_RECOGNITION_FLOW.md). Status and lifecycle actions: [`mobile/docs/TAPLIST_STATUS_ACTION_FLOW.md`](../mobile/docs/TAPLIST_STATUS_ACTION_FLOW.md).

**POS 换桶入口修复已随生产 OTA 发布（2026-11-22）**　EAS iOS production 更新组 `d4d987ed-0b40-46be-96ef-64c47d4526e3` 对应提交 `b430434`，包含「即将上新」隐藏「记录换桶」的修复。见 [POS 状态流程](../mobile/docs/TAPLIST_STATUS_ACTION_FLOW.md#状态规则)。

**Do not edit production SQL from this index.** Schema changes go through `supabase/migrations/` only.

---

## Release status

| Surface | Version | Status |
|---------|---------|--------|
| **No Menu Tonight** (POS) | App Store `1.1.2` (build 24) + production OTA | **Live / verified** — beer-label recognition, multi-store switching, tap lifecycle/keg records, paginated operations, brewery labels and merchant update reminder. The 2026-11-22 production OTA includes the coming-soon keg-entry fix. |
| **No Menu Tonight** (POS) | App Store `1.1.1` (build 23) | Superseded by `1.1.2` — 分享上新、高清图片下载、群文案和酒单筛选优化 |
| **No Menu Tonight** (POS) | `1.1.0` (build ≥20) | Superseded by `1.1.1` — fixed tap slots release |
| **No Menu Tonight** (POS) | `1.0.0` (build ≥16) | Superseded — baseline metadata in [`mobile/docs/APP_STORE_LISTED_V1.md`](../mobile/docs/APP_STORE_LISTED_V1.md) |
| **No Menu** (consumer) | App Store `1.3.2` (build 48) + production OTA | **Previous release** — 历史 OTA group `756d0c78-7371-4829-87af-e1ef29e3fba5`，包含酒厂 ID/旗标、酒单产地、TAP 与事件上传优化；见 [发布记录](../taplist-mobile/docs/OTA_CANDIDATE_2026-11-10.md) |
| **No Menu** (consumer) | iOS `1.4.0` | **已通过 App Store 审核并上线** — TestFlight 用户验收通过，见 [1.4.0 发布记录](../taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md) |
| **No Menu** (微信小程序) | `1.5.4` | **已通过微信审核并上线** — 搜索重构、月度 TAP 风格筛选，见 [1.5.4 发布记录](../../no-menu-miniprogram/docs/releases/2026-11-30-v1.5.4.md) |
| **No Menu** (微信小程序) | `1.5.3` | **上一正式版，已完成线上验收** — 商户活动、每周营业时间、页面加载、酒单分享与访问统计。见 [发布记录](../../no-menu-miniprogram/docs/releases/2026-11-21-v1.5.3.md) |
| **No Menu** (微信小程序) | `1.5.2` | **Superseded by 1.5.3** — 用户于 2026-11-19 确认上线及回归；精酿路线、地图与中英文展示，见 [发布记录](../../no-menu-miniprogram/docs/releases/2026-11-19-v1.5.2.md) |
| **No Menu** (微信小程序) | `1.5.1` | **Superseded by 1.5.2** — 用户于 2026-11-13 确认正式上线；包含酒厂身份、旗标和兼容跳转能力 |
| **No Menu** (微信小程序) | `1.5.0` | **Superseded by 1.5.1** — Feed、Reason V2、英文风格及联合活动；2026-11-11 上线 |
| **No Menu** (微信小程序) | `1.4.0` | **Superseded by 1.5.0** — 中英文消费者端、酒头数据与在枪周期、换桶、分页、商户提示、多门店切换、活动分享与页面加载优化；`2026-11-03` 由产品负责人确认正式发布并完成实机功能测试 |
| **No Menu** (微信小程序) | `1.3.0` | Superseded by `1.4.0` — AI 酒标识别上酒、酒单状态操作、“喝过”与 TAP 记录、员工邀请和微信 We 分析基础版本 |
| Taplist Web | Production | Cookieless QR landing, follow CTA and mini-program-code display events verified 2026-10-09 |
| ECS Supabase proxy | `nomenuapp.com/api/supabase` | **Live / verified 2026-10-08** — mini-program, POS iOS, consumer iOS, and public Taplist Web; Android intentionally excluded |
| Production DB | migration history through `20261109221754` + brewery V2 live objects | **Live / verified** — 酒厂 tenant 字段、8 个 V2 RPC 与回填结果已生效；两个 brewery migration 版本未登记在 history，不能仅据此重复部署 |

**Tonight live ops:** new owners → App Store 搜「No Menu Tonight」；微信用 [`OWNER_WECHAT_GUIDE.md`](../supabase/OWNER_WECHAT_GUIDE.md) 已上架模板；完整说明 [`OWNER_USER_GUIDE.md`](../supabase/OWNER_USER_GUIDE.md). Do not send TestFlight / 审核中 copy.

**Consumer live ops:** App Store 搜「No Menu」；follow / new-tap push ops: [`supabase/NEW_TAP_PUSH_DEPLOYMENT.md`](../supabase/NEW_TAP_PUSH_DEPLOYMENT.md). Current live ASC record: [`taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md`](../taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md). TAP-history rollout: [`taplist-mobile/docs/CONSUMER_TAP_HISTORY_ROLLOUT_2026-10-25.md`](../taplist-mobile/docs/CONSUMER_TAP_HISTORY_ROLLOUT_2026-10-25.md). Brewery discovery OTA / RPC record: [`taplist-mobile/docs/BREWERY_DISCOVERY_2026-10-09.md`](../taplist-mobile/docs/BREWERY_DISCOVERY_2026-10-09.md).

**Admin web (concierge only, does not change POS/iOS binaries):** `/admin/taplist` 公开状态中文化 + 上新提示、封面空串误清保护；产品池关联门店酒文案；品牌别名合酿提示。Do **not** add follower analytics or push toggles to admin.

POS does **not** need new UI for new-tap push: enqueue is DB-triggered when a drink is public + `public_status = 'new'`. Owners keep setting 上新 as today.

---

## POS next (after 1.1.2 approval)

### Phase 1 — App Store live ops (now)

1. ~~Flip owner WeChat copy to 已上架 templates~~ — done (`OWNER_WECHAT_GUIDE.md`).
2. ~~App Store search install path~~ — current for new owners.
3. Onboarding loop: provision → App Store install → 改密 → 今晚酒单；point at [`OWNER_USER_GUIDE.md`](../supabase/OWNER_USER_GUIDE.md).
4. Optional: one-time cover restore ops if any bar still missing images from pre-`07170000` clears.
5. ~~Ship Tonight `1.1.0` (fixed tap slots)~~ — **Approved / superseded**.
6. ~~Ship Tonight `1.1.1` (分享上新)~~ — **Approved / superseded by 1.1.2**.
7. ~~Ship Tonight `1.1.2` (image preview + OTA)~~ — **Approved / live**.
8. ~~Consumer `1.3.0` ASC~~ — **Approved / superseded by 1.3.1**.
9. ~~Expose the existing multi-store selector from the tap-list header~~ — **live in production OTA / user-tested**.
10. ~~Hide「记录换桶」for「即将上新」~~ — **published in the 2026-11-22 iOS production OTA**.

### Phase 2 — Next POS binary (post-1.1.2)

Ship when Phase 1 is calm and pilot owners report real gaps. Suggested order:

| Priority | Item | Notes |
|----------|------|--------|
| P1 | Create-drink **same-name soft warning** | **Shipped in `1.1.0`** — local catalog matches surface first, plus a 「已有同名酒款，仍要创建？」 confirm that does not block create. |
| P2 | POS owner **user manual** | Done for live ops: [`OWNER_USER_GUIDE.md`](../supabase/OWNER_USER_GUIDE.md); revise after 2–3 live owners stress gaps. |
| P3 | **店休徽章** | Spec in `PRODUCT_BACKLOG.md`; unpark only when owners ask / empty rest-day visits show up. Needs POS toggle + consumer/web badge — not POS-only. |

### Phase 3 — Later POS evolution (parked)

Not scheduled. Revisit when pilot bars hit real pain:

- Schema-level drink archive (`archived_at`) once 已下架 lists get noisy
- Ordering enablement playbook per bar (still opt-in; ASC review tenants stay off)
- Any push-adjacent POS surfaces (e.g. “followers / notify” analytics) — only after consumer follow/push usage is proven in production
- Public-price legacy repair flow: keep the hard block for unpriced drinks; add 「补充价格」 + preserve/resume tap assignment only after a real bar reports that the current 商品库 round trip materially slows service

### Explicit non-goals for the next POS cut

- Daily 营业/打烊/店休 three-state ritual
- Reworking Tonight Control publish model unless a production bug forces it

Canonical Tonight ASC docs:
- [`mobile/docs/APP_STORE_CONNECT_1.1.2.md`](../mobile/docs/APP_STORE_CONNECT_1.1.2.md) — current live release
- [`mobile/docs/APP_STORE_CONNECT_1.1.1.md`](../mobile/docs/APP_STORE_CONNECT_1.1.1.md) — previous release
- [`mobile/docs/APP_STORE_CONNECT_1.1.0.md`](../mobile/docs/APP_STORE_CONNECT_1.1.0.md) — previous release
- [`mobile/docs/APP_STORE_LISTED_V1.md`](../mobile/docs/APP_STORE_LISTED_V1.md) — `1.0.0` baseline metadata
- [`mobile/APP_STORE_CONNECT_SUBMISSION.md`](../mobile/APP_STORE_CONNECT_SUBMISSION.md) — `1.0.0` fill-in checklist

---

## Current ops (use these)

| Topic | Canonical doc |
|-------|----------------|
| Concierge bar + owner bind | [`supabase/REAL_BAR_ONBOARDING.md`](../supabase/REAL_BAR_ONBOARDING.md) |
| Owner WeChat copy | [`supabase/OWNER_WECHAT_GUIDE.md`](../supabase/OWNER_WECHAT_GUIDE.md) |
| Owner user guide (Tonight) | [`supabase/OWNER_USER_GUIDE.md`](../supabase/OWNER_USER_GUIDE.md) |
| Venue QR (DB + nginx JSON) | [`supabase/TENANT_QR_LINKS.md`](../supabase/TENANT_QR_LINKS.md) |
| Support requests / account deletion deploy | [`supabase/SUPPORT_REQUESTS_DEPLOYMENT.md`](../supabase/SUPPORT_REQUESTS_DEPLOYMENT.md) |
| Multi-city backend deploy | [`supabase/DEPLOY_MULTI_CITY_BACKEND.md`](../supabase/DEPLOY_MULTI_CITY_BACKEND.md) |
| ECS Supabase proxy rollout / rollback | [`docs/ECS_SUPABASE_PROXY.md`](./ECS_SUPABASE_PROXY.md) |
| Supabase: greenfield vs existing DB | [`supabase/README.md`](../supabase/README.md) · [`supabase/GREENFIELD.md`](../supabase/GREENFIELD.md) |
| Tonight ASC `1.1.2` (current live) | [`mobile/docs/APP_STORE_CONNECT_1.1.2.md`](../mobile/docs/APP_STORE_CONNECT_1.1.2.md) |
| POS recognition/status OTA 2026-10-23 | [`mobile/docs/POS_RECOGNITION_OTA_2026-10-23.md`](../mobile/docs/POS_RECOGNITION_OTA_2026-10-23.md) |
| Unified drink entry and recognition flow | [`mobile/docs/DRINK_ENTRY_AND_RECOGNITION_FLOW.md`](../mobile/docs/DRINK_ENTRY_AND_RECOGNITION_FLOW.md) |
| POS / mini-program status action flow | [`mobile/docs/TAPLIST_STATUS_ACTION_FLOW.md`](../mobile/docs/TAPLIST_STATUS_ACTION_FLOW.md) |
| Consumer Taplist `1.4.0` App Store release | [Submission record](../taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md) |
| Mini-program `1.5.4` WeChat release | [Submission record](../../no-menu-miniprogram/docs/releases/2026-11-30-v1.5.4.md) |
| Mini-program `1.5.3` release and online acceptance | [Release record](../../no-menu-miniprogram/docs/releases/2026-11-21-v1.5.3.md) |
| Mini-program `1.4.0` historical release / tap lifecycle record | [`no-menu-miniprogram/docs/releases/2026-10-29-next-release.md`](../../no-menu-miniprogram/docs/releases/2026-10-29-next-release.md) |
| Tonight ASC `1.1.1` (previous) | [`mobile/docs/APP_STORE_CONNECT_1.1.1.md`](../mobile/docs/APP_STORE_CONNECT_1.1.1.md) |
| Tonight ASC `1.1.0` (previous) | [`mobile/docs/APP_STORE_CONNECT_1.1.0.md`](../mobile/docs/APP_STORE_CONNECT_1.1.0.md) |
| Tonight ASC listed v1 (`1.0.0` baseline) | [`mobile/docs/APP_STORE_LISTED_V1.md`](../mobile/docs/APP_STORE_LISTED_V1.md) |
| Tonight ASC Connect fill-in checklist | [`mobile/APP_STORE_CONNECT_SUBMISSION.md`](../mobile/APP_STORE_CONNECT_SUBMISSION.md) |
| Tonight agent / release notes | [`mobile/AGENTS.md`](../mobile/AGENTS.md) · [`mobile/README.md`](../mobile/README.md) |
| Consumer No Menu app | [`taplist-mobile/README.md`](../taplist-mobile/README.md) |
| Consumer WeChat mini-program | [`no-menu-miniprogram/README.md`](../../no-menu-miniprogram/README.md) |
| Public Taplist Web | [`taplist-web/README.md`](../../taplist-web/README.md) |
| Consumer analytics contract / rollout | [`taplist-mobile/docs/CONSUMER_ANALYTICS.md`](../taplist-mobile/docs/CONSUMER_ANALYTICS.md) |
| Consumer “喝过” / TAP-history rollout | [`taplist-mobile/docs/CONSUMER_TAP_HISTORY_ROLLOUT_2026-10-25.md`](../taplist-mobile/docs/CONSUMER_TAP_HISTORY_ROLLOUT_2026-10-25.md) |
| Consumer analytics 2026-10-08 baseline | [`taplist-mobile/docs/ANALYTICS_BASELINE_2026-10-08.md`](../taplist-mobile/docs/ANALYTICS_BASELINE_2026-10-08.md) |
| Consumer brewery discovery OTA / RPC rollout | [`taplist-mobile/docs/BREWERY_DISCOVERY_2026-10-09.md`](../taplist-mobile/docs/BREWERY_DISCOVERY_2026-10-09.md) |
| Consumer i18n OTA 2026-11-04 | [`taplist-mobile/docs/I18N_OTA_2026-11-04.md`](../taplist-mobile/docs/I18N_OTA_2026-11-04.md) |
| Consumer agent rules | [`taplist-mobile/AGENTS.md`](../taplist-mobile/AGENTS.md) |
| Consumer ASC 1.3.2 (previous release) | [`taplist-mobile/docs/APP_STORE_CONNECT_1.3.2.md`](../taplist-mobile/docs/APP_STORE_CONNECT_1.3.2.md) |
| Consumer ASC 1.3.1 (previous live release) | [`taplist-mobile/docs/APP_STORE_CONNECT_1.3.1.md`](../taplist-mobile/docs/APP_STORE_CONNECT_1.3.1.md) |
| Consumer ASC 1.3.0 (follow / 我的) | [`taplist-mobile/docs/APP_STORE_CONNECT_1.3.0.md`](../taplist-mobile/docs/APP_STORE_CONNECT_1.3.0.md) |
| New-tap push deploy | [`supabase/NEW_TAP_PUSH_DEPLOYMENT.md`](../supabase/NEW_TAP_PUSH_DEPLOYMENT.md) |
| Parked product ideas | [`PRODUCT_BACKLOG.md`](./PRODUCT_BACKLOG.md) |

### Related SQL (read-only pointers — apply via migrations)

| Concern | Migration / artifact |
|---------|----------------------|
| Business-day close/restore harden (Tonight 1.0.0) | `supabase/migrations/20260807160000_business_day_close_restore_hardening.sql` |
| Support requests table/RPCs | `supabase/migrations/20260806120000_support_requests.sql` (+ `20260806140000_…`) |
| Serving soft-archive when in orders | `supabase/migrations/20260807130000_serving_archive_when_in_orders.sql` |
| Public collab breweries (bar taplist only; not search/NEW ON TAP) | `supabase/migrations/20260814120000_public_collab_bar_taplist_only.sql` (supersedes display scope of `20260807140000_…`) |
| Default cup sizes | `supabase/migrations/20260807120000_tenant_default_cup_sizes.sql` |
| Tonight fixed tap slots (also rewrites `set_drink_taplist_listing`) | `supabase/migrations/20260817120000_tenant_tap_slot_count.sql` |
| Copy product image on pool link | `supabase/migrations/20260817130000_link_drink_copy_product_image.sql` |
| Storefront: null cover/brewing preserve | `supabase/migrations/20260807170000_storefront_preserve_null_cover.sql` |
| Consumer bar follows + new-tap push outbox | `supabase/migrations/20260807180000_consumer_bar_follows_and_new_tap_push.sql` |
| Consumer usernames (NoMenuist) | `supabase/migrations/20260811120000_consumer_usernames.sql` |
| Doubar venue QR | `supabase/migrations/20260812120000_add_doubar_qr.sql` |
| Narrow `last_menu_updated_at` freshness | `supabase/migrations/20260813120000_narrow_last_menu_updated_at.sql` |
| New-tap push Edge Function deploy | [`supabase/NEW_TAP_PUSH_DEPLOYMENT.md`](../supabase/NEW_TAP_PUSH_DEPLOYMENT.md) |
| Owner bind / provision | `20260720120000_admin_bind_owner.sql`, `20260720130000_admin_provision_owner.sql` |
| Greenfield empty DB | See [`supabase/GREENFIELD.md`](../supabase/GREENFIELD.md) |
| Tap lifecycle, keg changes, pending/sold-out rules, pagination and brewery labels | `20261025105300` → `20261026053527` → `20261026124858` → `20261028192300` → `20261029110918` → `20261029145403` → `20261030164547` → `20261102120625` |
| Legacy SQL (do not apply) | [`supabase/legacy/`](../supabase/legacy/) |

---

## Stale / archive (do not treat as ops SoT)

Marked with a banner at the top of each file. Keep for history; verify against `migrations/` before acting.

| Doc | Why stale |
|-----|-----------|
| [`PROJECT_STATUS.md`](./PROJECT_STATUS.md) | Pre–Tonight listed framing; dual-app model outdated |
| [`taplist_phase_summary.md`](./taplist_phase_summary.md) | Phase notes; snippet / RPC pointers may be wrong |
| [`taplist_mvp_schema_sql.md`](./taplist_mvp_schema_sql.md) | Design-era schema; superseded by `migrations/` |
| [`nomenu_taplist_unified_architecture_prd.md`](./nomenu_taplist_unified_architecture_prd.md) | Architecture PRD (May 2026) |
| [`no_menu_taplist_adr.md`](./no_menu_taplist_adr.md) | ADR companion to PRD |
| [`nomenu_taplist_ui_spec_aligned_with_schema.md`](./nomenu_taplist_ui_spec_aligned_with_schema.md) | Consumer UI spec (design era) |
| [`no_menu_taplist_ui_design_requirements.md`](./no_menu_taplist_ui_design_requirements.md) | UI requirements overlap |
| [`no_menu_taplist_mvp_ui_redesign.md`](./no_menu_taplist_mvp_ui_redesign.md) | Narrow UI redesign note |
| [`ORDERING_SYSTEM_DESIGN.md`](./ORDERING_SYSTEM_DESIGN.md) | Early ordering design; predates `ordering_enabled` |
| [`ORDERING_SYSTEM_GUIDE.md`](./ORDERING_SYSTEM_GUIDE.md) | Points at archived `supabase/legacy/orders_schema.sql` |
| [`DEBUG_BUSINESS_DAY.md`](./DEBUG_BUSINESS_DAY.md) | Still useful for symptoms; verify against `20260807160000_…` |
| Root [`README.md`](../README.md) body below the status header | Legacy feature list; use this INDEX for ops |

---

## Missing (intentional / follow-up)

POS 1.0.0 round deliberately deferred these; do not treat as review blockers.

| Item | Status |
|------|--------|
| Full POS owner user manual | Written: [`OWNER_USER_GUIDE.md`](../supabase/OWNER_USER_GUIDE.md); WeChat short copy in `OWNER_WECHAT_GUIDE.md` |
| Create-drink same-name soft warning | **Shipped in live `1.1.0`** |
| Closed-day / 店休 badge on storefront | Agreed product follow-up; not shipped |
| Restore wiped `cover_image_url` rows | One-time ops if any bars lost covers before `07170000`; Storage files usually remain |
| Consumer follow + new-tap push | **Live in `1.3.0`**; dual kill-switch ops remain in `NEW_TAP_PUSH_DEPLOYMENT.md` |
| Admin: edit collab breweries on Tap List drink form | Deferred; companies aliases support `collaboration_text` only — do not block release |
| Admin: follower / notify analytics for bars | Parked (privacy + product); never expose follower identities |

---

## Product surfaces (quick map)

| Surface | Path | Bundle / notes |
|---------|------|----------------|
| Tonight (POS / owner) | `mobile/` | `com.taklip.nomenuapp` — **1.1.2 (build 24) + production OTA**，11/22 OTA 包含换桶入口修复 |
| No Menu (consumer) | `taplist-mobile/` | `com.nomenuapp.taplist` — **1.4.0 App Store live**，12 月 7 日 iOS 生产 OTA 已发布 |
| No Menu (微信小程序) | `../no-menu-miniprogram/` | `1.5.5` 正式版；`1.6.0` 审核中 |
| Admin / platform web | `app/` | Next static export；Web 酒单新增与商品池创建不再录入产品级产地，编辑旧酒款时保留既有 `profile.country` |
| Public web menu | `../taplist-web/` | `/bar/{slug}`, `/tonight`, `/support`; cookieless QR analytics live |
