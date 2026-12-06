# Consumer Search Runbook

## 发布前置

1. Supabase `search_export_snapshot_v1()` 已部署，且只有 `service_role` 可执行。
2. RDS schema owner、`search_api`、`search_worker` 三个账号独立；运行账号无 DDL 权限。
3. API 环境不含 `SUPABASE_SERVICE_ROLE_KEY`。
4. 生产 RDS 强制 `verify-full`，使用 `/etc/nomenu-search/rds-ca.pem`。
5. 先完成回环验证，再加载 Nginx location。

## 顺序

```sh
# schema owner
npm run migrate
# 审核后执行 db/runtime-grants.sql

# worker account + service_role source key
npm run worker

# API account
npm start
```

systemd 安装目标：

- `/etc/systemd/system/consumer-search.service`
- `/etc/systemd/system/consumer-search-worker.service`
- `/etc/systemd/system/consumer-search-worker.timer`

配置：

- `/etc/no-menu/consumer-search-api.env`，root:root `0600`。
- `/etc/no-menu/consumer-search-worker.env`，root:root `0600`。
- `/etc/nomenu-search/search_api-password`、`search_worker-password`，root:root `0600`。

## 验证

```sh
systemctl start consumer-search-worker.service
systemctl status consumer-search-worker.service --no-pager
curl -fsS http://127.0.0.1:8792/readyz
curl -fsS http://127.0.0.1:8792/api/search/v1/discovery?city_code=shanghai
curl -fsS -X POST http://127.0.0.1:8792/api/search/v1/query \
  -H 'Content-Type: application/json' \
  --data '{"city_code":"shanghai","query":"BEERVIBE","limit":20,"offset":0}'
```

核对：

- `source_counts` 与 Supabase 导出相同。
- `published_counts.items` 等于 API 当前 item 数。
- 上海默认风格按 `product_count DESC, style_key` 排序。
- 同酒同店只出现一次；`venue_count` 与 venues 数量一致。
- 过期数据返回 `SEARCH_DATA_STALE`，不返回空结果。
- API 只监听 127.0.0.1:8792。
- Feed 8791、media/AI 和现有 Nginx 路由仍健康。

## 日志

Worker 成功：`search_sync_published`，包含 export_id、source_as_of 和计数。

Worker 失败：`search_sync_failed`，只记录稳定错误码，不记录凭据或完整源响应。

API 的 `search_request` 记录 requestId、路由、状态和耗时。成功完成的首屏文字搜索另记原始 `query`、`city_code`、`intent`、首屏返回条数 `result_count`、当时本城索引酒款数 `city_item_count` 和快照时间 `data_as_of`。可用埋点的 `search_id` 对应日志的 `requestId`。

从北京时间 2026-12-06 23:19 起，可在生产 ECS 上用下面的命令回查单次搜索。将占位符替换为零结果完成事件的 `search_id`。

```sh
journalctl -u consumer-search.service --since '2026-12-06 15:19:00 UTC' -o cat --no-pager |
  grep -F '"requestId":"<search_id>"'
```

排查时先看 `city_item_count`。为 0 表示当时该城市的搜索索引没有酒款；大于 0 时，要结合原词、城市和快照时间核对目标酒款的在售记录及名称或别名。`intent` 表示服务选择的匹配分支，不能单独证明用户想找哪种结果。

## 回退

1. 客户端先回退旧搜索版本。
2. 移除 Nginx search include，`nginx -t` 后 reload。
3. 停止并 disable `consumer-search-worker.timer` 和 `consumer-search.service`。
4. 保留 RDS 当前表和 Supabase 导出 RPC供复盘；不要在故障处理中删除数据。

Search 与 Consumer Intelligence 独立，回退 Search 不应停止 Feed 8791 或修改 `ci` schema。

## 当前状态（2026-11-22）

Supabase 私有导出 RPC、RDS `search` schema、ECS API/Worker timer 与 Nginx `/api/search/v1/` 已发布。API 仅监听 `127.0.0.1:8792`，公网真实查询验收通过；现有 Feed 8791 未改动。Nginx 发布前备份为 `/etc/nginx/conf.d/nomenuapp.conf.before-search-20261122`。
