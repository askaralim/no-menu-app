# No Menu Consumer Search

独立 ECS 当前搜索服务。Supabase 保持唯一写入源；Worker 每分钟导出公开搜索数据，RDS `search` schema 只保留当前数据，API 监听回环 `127.0.0.1:8792`。

完整产品与架构说明见 [`../../docs/SEARCH_ECS_REFACTOR_2026-11-22.md`](../../docs/SEARCH_ECS_REFACTOR_2026-11-22.md)。

## 本地命令

```sh
npm ci
npm test
npm run migrate
npm run worker
npm start
```

API 环境只配置 `SEARCH_DATABASE_URL`。Worker 环境额外配置 `SUPABASE_URL` 和 `SUPABASE_SERVICE_ROLE_KEY`。禁止把 service-role key 放进 API 环境或客户端。

公共路由：

- `GET /api/search/v1/cities`
- `GET /api/search/v1/discovery?city_code=...`
- `POST /api/search/v1/query`

内部探针：`/healthz`、`/readyz`。

## 代码边界

- `src/worker.js`：导出校验、酒厂/风格聚合和当前数据原子替换。
- `src/search.js`：可测试的识别、组合筛选和排序。
- `src/server.js`：HTTP、限流、新鲜度和响应 envelope。
- `db/001_initial.sql`：独立 RDS schema。
- `db/runtime-grants.sql`：API/Worker 最小权限。
- `deploy/`：systemd 与 Nginx 模板。

不包含推荐、行为数据、Search Instance、签名 cursor、无供应商品或客户端运行时 Supabase fallback。
