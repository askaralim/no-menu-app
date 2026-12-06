# 消费者搜索重构：ECS 当前在售搜索

截至 2026-11-30，ECS Search 自 11/22 起服务线上 Taplist OTA，新版搜索采集已于 11/30 部署。产品负责人确认微信小程序 `1.5.4` 和 Taplist iOS `1.4.0` 已通过审核并上线。小程序体验版真实搜索事件已入库。

## 1. 决策摘要

本轮搜索只解决主动查找：

1. 输入酒吧名称或片段，进入本城公开酒吧的酒单。
2. 输入酒厂，展示本城至少一款在售酒款的酒厂。
3. 输入标准风格或批准的宽泛风格词，展示本城当前在售酒款。
4. 输入具体酒名，展示本城当前在售酒款和供应门店。
5. 输入“酒厂＋风格”，严格取两项条件交集。

首页继续承担上新和个性化发现。搜索不承担全局商品目录、无供应商品详情、推荐理由、行为排序或语义问答。

## 2. 现有 ECS Feed 的实际逻辑

### 2.1 同步

现有 Consumer Intelligence Worker 每次执行：

1. 用仅存在于 Worker 环境的 Supabase `service_role` 调用 `intelligence_export_snapshot_v1`。
2. 分别读取 `catalog` 和 `consumer` 两份完整导出。
3. 校验 `schema_version`、`export_id`、`complete`、数组数量、城市映射和时间新鲜度。
4. 在 RDS 中原子发布 catalog/consumer 投影；旧请求不会读到半份投影。
5. 基于投影后台生成 Latest/For You 快照和 Assisted Visit 派生结果。

Worker 由 systemd timer 在上一次执行结束约 60 秒后再次运行，附加 0–5 秒抖动。重叠执行通过数据库 advisory lock 跳过，不并发发布。

Feed catalog 只包含满足下列条件的当前在枪周期：生命周期未结束、未取消、`accuracy=exact`、酒头已分配、门店/分类/酒款公开有效，并且公开状态为 `new / available / low`。因此它是推荐候选投影，不是完整的公开在售事实。

### 2.2 Feed 请求

- Latest：按城市、最近 14 天和上枪时间生成固定 Feed Instance；完整列表使用签名 cursor。
- For You：登录用户至少 5 个唯一 TAP 后，按 Taxonomy E1、关注加权、同店 TAP 排除、标准酒款去重和 λ=1 风格覆盖生成快照。
- 排名在 Worker 中预计算；公共请求不临时重跑推荐模型。
- Feed Instance 保留当时的排序和解释，用于稳定分页与归因。

### 2.3 前端调用

Taplist：

1. `beerFeed.ts` 先读取城市目录和 Supabase 会话。
2. 创建或复用 `feed_instance_id`，调用 `https://nomenuapp.com/api/feed/v1/new-beers`。
3. React Query 不常驻轮询；重新进入页面且数据超过 60 秒时才刷新。
4. 首页登录用户优先 For You，同时预取 Latest；匿名用户只显示 Latest。
5. Feed 失败不会阻断酒吧、活动等首页模块。
6. 曝光需满足至少 50% 可见、持续 750ms，随后才上传 impression。

Feed 需要 Instance、快照和签名分页，是因为推荐解释与行为归因必须能重建“用户当时看见了什么”。搜索只回答当前事实，不复用这些机制。

## 3. Search 与 Feed 的明确边界

| 项目 | Feed | Search |
| --- | --- | --- |
| 目标 | 发现与个性化推荐 | 主动找到酒吧或本城在售酒 |
| 酒款资格 | 精确生命周期、未结束周期等推荐候选规则 | 公开有效酒单且状态为 `new / available / low` |
| 历史稳定性 | Feed Instance 固定 | 刷新后允许随当前供应变化 |
| 用户数据 | TAP、关注、Profile 等 | 无用户数据 |
| 排序 | 推荐规则与解释 | 名称匹配、供应门店数、更新时间 |
| 分页 | 签名 cursor | 普通 offset/limit，客户端按 ID 去重 |

Search 不能读取 Feed catalog 作为唯一来源。否则没有完整或 `exact` 生命周期的公开在售酒款会被错误遗漏。

## 4. 搜索数据范围

### 酒吧

- 当前城市。
- `tenants.status = active`。
- `is_public_visible = true`。
- 即使暂时没有在售酒款也导出。

### 酒厂

- 当前城市至少有一款符合下述在售口径的酒款。
- 标准酒厂优先使用 `drink_companies` ID、正式名称、中英文名和登记别名。
- 暂未关联 company 的酒厂使用规范化文本键，不与相似名称强行合并。

### 酒款

- 门店、分类和酒款均公开有效。
- `public_sort_order >= 1`。
- `public_status IN ('new','available','low')`。
- 标准 Product Pool 酒款按 `city + product_id` 聚合。
- 未匹配标准商品的酒款按 `city + drink_id` 保留，不按相似名称合并。
- 同一门店多个酒头或杯型只计一个供应门店。

### 风格

- 只使用冻结的 `style-localization-v1.2` 标准 `style_key`。
- `unknown`、待人工复核或未解析风格不进入风格入口。
- 未解析风格的酒款仍可按酒名找到。
- 默认入口数量与风格结果列表基于同一份去重后的在售酒款。

## 5. 同步架构

```text
Supabase CRUD / source of truth
        │
        │ private search_export_snapshot_v1() / service_role only
        ▼
consumer-search-worker (about every 60s)
        │ validate complete export before DB transaction
        ▼
Alibaba RDS search schema (current rows only)
        │
        ▼
consumer-search API :8792
        │ Nginx /api/search/v1/
        ▼
Taplist / WeChat mini program
```

同步步骤：

1. 远程导出在事务外完成，避免长时间占用 RDS 写事务。
2. Worker 校验 envelope、时间、城市、UUID、数组数量、门店去重和供应门店数。
3. Worker 从同一份 item 数据派生酒厂和标准风格数量。
4. 获取独立 Worker advisory lock。
5. 在一个短事务内删除旧当前数据、写入全部新数据、最后更新 `sync_state`。
6. API 的并发事务在提交前继续看见上一份完整数据；不会看见先清空后逐步写入的状态。
7. 任一步失败则整个事务回滚，保留上一份成功数据。

没有多代长期快照、Search Instance、manifest 或旧供应叠加查询。`sync_state.export_id` 只用于 API 缓存失效，不是可供客户端读取的历史 generation。

## 6. RDS 表和权限

当前表：

- `search.sync_state`：最近成功导出、源时间和计数。
- `search.cities`：稳定 city_code 与业务城市名映射。
- `search.bars`：当前公开酒吧，包括零在售酒款门店。
- `search.breweries`：当前城市有供应的酒厂聚合。
- `search.items`：本城当前在售酒款、门店聚合和搜索词。
- `search.styles`：本城标准风格数量和搜索词。

角色：

- `search_api`：只读上述当前表。
- `search_worker`：可替换当前表，不具备建表、建角色或读取其他业务 schema 的权限。
- schema owner：只用于迁移和授权，不进入常驻服务环境。

API 环境不含 Supabase `service_role`。Worker 环境才包含源导出凭据。

## 7. API

### `GET /api/search/v1/cities`

返回稳定 city_code 与前端已有 source city 的映射。

### `GET /api/search/v1/discovery?city_code=shanghai`

返回：

- 按本城在售酒款数降序的全部标准风格；客户端默认显示前六项。
- 本城公开酒吧数、当前有供应酒厂数。
- 本城是否存在在售酒款。
- `data_as_of`。

### `POST /api/search/v1/query`

请求：

```json
{
  "city_code": "shanghai",
  "query": "邪恶双子的酸啤",
  "offset": 0,
  "limit": 20
}
```

响应只包含一种 `intent`：`bar`、`brewery`、`style`、`beer` 或 `brewery_style`。结果普通分页，稳定排序，最多每页 20 条。

使用 POST 传递搜索词，Nginx 对该 location 关闭 access log。搜索服务的首屏文字查询日志字段见 [Consumer Search Runbook](../services/consumer-search/RUNBOOK.md#日志)。

## 8. 识别规则

输入先做 Unicode NFKC、大小写和连续空白规范化，同时生成保留空格与紧凑形式。

匹配等级只有四档：

1. 完整名称。
2. 完整登记别名。
3. 前缀。
4. 普通包含。

流程：

1. 先检查完整实体名称/别名，固定优先级为酒吧、酒厂、风格、酒款。
2. 完整实体未命中后，尝试“完整酒厂名称或别名＋完整支持风格词”的组合拆解。
3. 再处理酒吧片段、酒厂片段。
4. 明确风格映射为风格结果。
5. 其余输入回退为在售酒款字段匹配。

不能理解的组合剩余文字不会被丢弃。只有剩余部分能被完整识别为支持风格词时才执行交集。

生产目录实际存在 6 组酒吧/酒厂同名冲突；上海包括“山雀”“造啤师”。精确同名时仍只展示一个主结果类型，并返回一个可直接打开另一实体的轻量入口，不增加常驻 Tab。

## 9. 宽泛风格词白名单

以下映射只服务搜索，不修改推荐模型：

| 输入组 | 标准键范围 |
| --- | --- |
| IPA / 印度淡色艾尔 | `ipa.*` |
| 酸啤 / 酸艾尔 / Sour | `sour.*` + `ipa.sour` |
| 世涛 / Stout | `stout.*` |
| 拉格 / Lager | `lager.*` + `pilsner.*` + `bock.*` |
| 小麦 / Wheat | `wheat.*` + `sour.wheat` + `bock.weizen` |
| 西打 / 苹果酒 / Cider | `cider.*` |
| 赛松 / 农舍 / Saison / Farmhouse | `saison.*` |
| 波特 / Porter | `porter.*` |
| 蜂蜜酒 / Mead | `mead.*` |
| 果泥 / Smoothie Sour | `sour.smoothie` |

本轮不承诺“清爽”“不苦”“果香浓”等主观口味词。

## 10. 排序

| 类型 | 排序 |
| --- | --- |
| 酒款名称 | 匹配等级 → 供应门店数 → 酒单更新时间 → 稳定 item key |
| 风格 / 酒厂＋风格 | 供应门店数 → 酒单更新时间 → 稳定 item key |
| 酒吧 | 匹配等级 → 酒单更新时间 → 稳定 UUID |
| 酒厂 | 匹配等级 → 本城在售酒款数 → 稳定 brewery key |

不使用 TAP、关注、点击热度、推荐分或品质分。

## 11. 客户端

默认页：

1. 城市选择和搜索框。
2. “按风格找酒”：本城供应数量最多的六个标准风格。
3. “全部风格”展开入口。
4. 酒吧目录、酒厂目录。
5. 无在售酒款时保留酒吧目录并显示明确说明。

结果页：

- 风格、酒厂＋风格和酒名结果复用现有酒款卡片。
- 卡片继续显示酒标、酒名、酒厂、风格、ABV、本城门店数、最多两家门店和 `+N`。
- 酒吧使用紧凑行；不为本轮新增营业时间计算。
- 酒厂使用现有目录行信息，补本城在售数量。
- 300ms debounce，旧请求通过 AbortSignal 取消。
- 切换城市保留输入并按新城市重新请求。
- React Query 保留同一页面返回时的输入、结果缓存和滚动上下文。

前端只调用 ECS Search。旧 Supabase 搜索 RPC 和旧客户端代码历史可用于版本回退，但运行时不自动混合两个来源，也不把服务错误伪装为空结果。

## 12. 失败与新鲜度

- 正常同步目标：约 1–2 分钟。
- 源导出超过 10 分钟、结构不完整或计数不一致：Worker 拒绝发布。
- API 当前数据源时间超过 10 分钟：返回 `503 SEARCH_DATA_STALE`。
- 前端显示可重试错误，不显示“本城没有结果”。
- 同步失败保留上一份完整数据，并由 systemd 失败结果和日志告警。
- API/Worker 使用独立连接池上限、CPU/内存限制、请求体 8KB、8 秒 Nginx 超时和每 IP 分钟限流。

## 13. 验收查询集

正式发布前固定 20–30 个生产真实查询，至少覆盖：

- 酒吧全名、英文名、slug/登记别名、中文中间片段。
- 酒厂中文名、英文名和登记别名。
- 具体标准风格和上述宽泛风格词。
- 经典酒名和中英文别名。
- 酒厂＋风格严格交集及不可理解剩余词。
- 酒吧/酒厂真实同名冲突。
- 多店同酒、同店多枪、未关联标准产品。
- 售罄、即将上新、隐藏门店、无供应城市。
- 切城市、连续输入、返回列表、普通分页。
- 同步失败、API 失败和过期数据。

## 14. 发布顺序和回退

1. 发布 Supabase 私有导出 RPC并验证权限。
2. 创建 RDS `search` schema、`search_api`、`search_worker`。
3. 部署并手动运行 Worker，核对源/目标计数。
4. 启动回环 API，验证健康、新鲜度和真实查询。
5. 加入 Nginx `/api/search/v1/`，验证公网但暂不发布客户端。
6. 小程序和 Taplist 分别跑核心查询集。
7. 先发布服务端兼容能力，再发布客户端。

回退：先回退客户端到旧搜索入口；必要时移除 Nginx search location 并停止独立 Search API/Worker timer。不要删除 Supabase 导出函数或 RDS 当前表作为第一回退动作，它们不影响旧 CRUD、旧搜索 RPC或 Feed。

## 15. 2026-11-22 首次上线证据

- Supabase 生产 RPC：已发布。
- 权限：`anon=false`、`authenticated=false`、`service_role=true`。
- 一次生产导出：17 城、77 家公开酒吧、940 个“城市×在售酒款”实体。
- 供应门店数与 venues 数组不一致：0。
- 未解析风格实体：170，只按酒名搜索。
- 缺酒厂信息实体：1，只按酒名搜索。
- Search 单元/API 测试：11/11。
- Taplist 预检：`tsc --noEmit` 与 Expo Web 静态导出通过。
- RDS：使用既有 `ci_owner` 完成 `search` schema 和 `search_api`/`search_worker` 最小权限账号初始化；API 写入和 Worker DDL 两项负向检查均返回 `42501`。
- 首轮及 timer 同步：17 城、77 家公开酒吧、494 个城市×酒厂聚合、940 个城市×在售酒款实体、249 个城市×标准风格聚合。
- ECS：Search API 仅监听 `127.0.0.1:8792`，独立 API 与 Worker timer 均为 active；现有 Feed 8791 未改动。
- Nginx：`/api/search/v1/` 已开放，配置测试通过后平滑 reload；原配置备份为 `/etc/nginx/conf.d/nomenuapp.conf.before-search-20261122`。
- 公网验收：cities/discovery 返回 200；`BEERVIBE`、`邪恶双子`、`浑浊 IPA`、`邪恶双子的酸啤` 分别返回酒吧、酒厂、风格、酒厂＋风格结果。
- 当日 Taplist OTA 已由产品负责人确认发布；微信小程序于后续 `1.5.4` 接入。

## 16. 2026-11-28 搜索统一采集（本地候选）

搜索查询仍由 ECS Search 提供。Taplist 和小程序的搜索行为直接进入 Consumer Intelligence 的 `POST /api/analytics/v1/events/batch`，由 RDS `ci.events` 保存。本轮搜索事件无需配置 We 分析或 PostHog。其他功能的旧采集适配器按现有范围运行。

| 行为 | ECS 记录口径 |
| --- | --- |
| 完成 | `consumer_action/search_completed` 的可选 `search` 属性记录城市、入口、筛选类型、结果类型和首批去重数量，包括 0。酒厂目录等最后一个目录分页完成才记录。分页及同条件重试不重复上报完成。 |
| 点击 | `search_result_opened` 记录酒吧、酒款、酒厂，以及主列表、同名入口或酒厂目录来源。主列表及目录筛选计实际位置，同名入口无位置。酒厂只带可信的公司 UUID，酒款无明确门店时省略租户。主查询可用首批请求 ID 对应完成和点击。 |
| 失败与切城 | `search_failed` 区分发现、搜索和分页失败。真实切城复用 `city_changed`。 |
| 详情 | 酒吧和酒款详情加载事件继续独立记录，不能与点击合计。 |

搜索原文、展示名称和错误正文不进入埋点。上线顺序为先部署 Consumer Intelligence collector，再发布两个客户端。旧客户端历史事件结构继续可接收；本地验证与线上真实入库核对分开。

### 2026-11-30 生产采集发布

生产 Consumer Intelligence API 已切换到 `/opt/no-menu/releases/search-analytics-20261130`。候选以已上线的 `feed-day-venue-20261128` 为基线，只替换采集器及四个事件契约文件。无需数据库迁移，Search 服务和 Consumer Intelligence Worker 沿用现有发布。

切换前，独立候选使用 `develop` 测试数据，经实际采集接口收到旧版搜索完成和三种新版事件的接受确认。切换后，API 就绪检查、公网城市目录、上海 Search 发现页和上海 Latest Feed 均通过。北京时间 02:58–03:01，从小程序 `1.5.4-ci-trial` 核对到上海搜索完成 16 次（含零结果 1 次和组合搜索 1 次），酒款点击 2 次、酒厂点击 2 次、酒款详情加载 2 次。该窗口无切城及搜索失败样本。

回滚入口为 ECS 上的 `/root/nomenu-search-analytics-20261130.vOMFPj/rollback.sh`，恢复前一版 API 配置。

### 正式版收数与后续事项

2026-11-30 北京时间只读核对最近 24 小时 `release` 环境数据。按 ECS 接收时记录的客户端版本分组。

| 客户端 | 全部事件 | 搜索完成（含新版字段） | 搜索结果点击 | 最晚接收时间 |
| --- | ---: | ---: | ---: | --- |
| 微信小程序 `1.5.4` | 313 | 3 | 0 | 18:29:45 |
| Taplist iOS `1.4.0` | 303 | 10 | 2 | 18:13:06 |

本窗口两端均无酒厂点击或搜索失败的正式版样本，小程序体验版曾验证酒厂点击入库。以上为事件次数，无样本的类型继续按后续自然流量核对。

两端客户端已通过审核并上线，搜索、月度 TAP 风格筛选及 ECS 采集交付可收口。后续独立跟踪「小麦啤酒」「科隆啤酒」入口文案、`疯熊工业 浑浊` 等简称识别，以及 Web Admin「搜索表现」分区提议。小程序提审包是否含最后一次酒名字号调整、Taplist 实际上架构建号仍未单独核实。

### 2026-12-06 搜索日志上线与下一轮客户端发布安排

北京时间 23:19，生产 Search API 开始记录成功完成的首屏文字搜索，包括零结果。微信小程序和 Taplist iOS 的现有正式版已发送搜索词和城市，这次日志更新在服务端生效，无需等待客户端发布。上线前的 34 次零结果搜索（其中上海 26 次）无法回查原词。

上海生产接口验收时，`BEERVIBE` 返回 1 家酒吧，`验收零结果20261206` 返回 0 条。两次均通过请求 ID 核对了原词和城市，当时上海索引有 483 款酒。字段与查询方法见 [Consumer Search Runbook](../services/consumer-search/RUNBOOK.md#日志)。

本轮客户端发布进度如下。

| 客户端 | 发布进度 |
| --- | --- |
| 微信小程序 | 2026-12-07 已随 1.6.0 合并提交微信审核，等待结果 |
| Taplist iOS | 2026-12-07 已发布生产 OTA，见 [Taplist 发布记录](../taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md#2026-12-07-ios-生产-ota) |
| Tonight POS | 通过 OTA 发布 |
