# Supabase 直连与 ECS 代理网络对比

此脚本只发送公开、只读请求，不修改生产服务或数据库。它比较同一搜索 RPC 和同一张公开
Supabase Storage 图片经过以下两条路径时的表现：

- Supabase 直连：`https://agtujigvxxdppngirqtu.supabase.co`
- ECS 代理：`https://nomenuapp.com/api/supabase`

## 已从代码确认的请求契约

消费者 App 在 `taplist-mobile/lib/supabase.ts` 中将生产 Supabase 地址映射到 ECS 地址。
搜索实现位于 `taplist-mobile/lib/api/taplist.ts`，使用：

- `POST /rest/v1/rpc/search_public_taplist_i18n`
- JSON 参数：`p_city`、`p_query`
- 请求头：公开客户端 publishable/anon key，同时作为 `apikey` 与 Bearer token
- 有效业务响应：`{ "ok": true, "results": [...] }`

ECS 的版本化 Nginx 配置使用 `proxy_pass` 将 REST、Auth、Functions、Storage 和 Realtime
转发至 Supabase，并透传请求头；配置没有对这些路径使用 30x `return` 或外部重定向。
脚本也设置 `redirect: manual`：如果线上行为变成 HTTP 重定向，会作为失败样本记录，而不会
自动跟随。

不要使用 `service_role` 或 `sb_secret_...`。脚本会拒绝这两类凭据，并且不会打印或写入
任何 key/token。输出不保存响应正文、搜索结果内容、用户信息或图片对象路径。

## 运行

使用下列 `--env-file` 命令需要 Node.js 20.6+，且不需要安装新依赖。每种请求默认对每条路径请求 30 次，严格交替、串行、
间隔 1 秒且不重试。一次完整运行包括 60 次搜索和 60 次图片 GET，约需两分钟加网络耗时。

使用 consumer App 的公开环境变量文件：

```bash
node --env-file=taplist-mobile/.env scripts/compare-supabase-network-paths.mjs --label wifi
node --env-file=taplist-mobile/.env scripts/compare-supabase-network-paths.mjs --label hotspot
node --env-file=taplist-mobile/.env scripts/compare-supabase-network-paths.mjs --label wifi-vpn-on
node --env-file=taplist-mobile/.env scripts/compare-supabase-network-paths.mjs --label wifi-vpn-off
```

默认会从有效搜索响应中选择第一张仍位于公开 Supabase Storage 的图片。若当前搜索结果全部使用
OSS CDN，可显式提供一张公开 `taplist-media` 图片；URL 只用于提取对象路径，不会写入输出：

```bash
node --env-file=taplist-mobile/.env scripts/compare-supabase-network-paths.mjs \
  --label wifi \
  --image-url 'https://agtujigvxxdppngirqtu.supabase.co/storage/v1/object/public/taplist-media/...'
```

可用 `--first proxy` 在另一轮中反转首个请求，检查固定先后顺序的影响。完整参数见：

```bash
node scripts/compare-supabase-network-paths.mjs --help
```

## 输出与解读

每次运行写入 `output/network-path-comparison/<UTC 时间>_<label>/`：

- `metadata.json`：非敏感测试条件和固定请求契约
- `samples.jsonl`：所有样本，包括网络错误、HTTP 状态、业务有效性、条数、耗时和缓存头
- `failures.jsonl`：失败样本的独立副本；失败不会从成功率或慢请求比例的分母中移除
- `summary.json`：每种请求和路径的成功率、状态分布、中位数、P95、超过 3 秒/5 秒比例及缓存分类

`duration_ms_all_attempts` 和慢请求比例使用全部计划样本；另附
`duration_ms_successes_only` 便于观察成功请求本身，但不能用它替代总体成功率。缓存信息来自
`Age`、`CF-Cache-Status`、`X-Cache`、`Server-Timing` 等实际响应头；`unknown` 表示服务端没有
暴露明确命中信号，不能据此断言未缓存。比较两条路径时应同时查看缓存分类，避免把缓存命中
收益误判为纯网络收益。

该脚本和 curl 都只是通用 HTTP 客户端测量，不等同于微信小程序或 App 真机表现。真机还会受
运行时 DNS/TLS 实现、连接池、系统代理、VPN 接管方式、移动网络无线状态和平台网络栈影响。

