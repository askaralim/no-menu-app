# No Menu Tonight

Home-screen / App Store display name: **No Menu Tonight** (`expo.name` in `app.json`).  
App Store subtitle (listed v1): **酒吧实时酒单管理**.  

**2026-12-07 · 门店 Logo 待发 POS OTA** — 商家可在「门店 → 基本信息」上传、裁剪和更换 Logo。线上已执行[门店 Logo 迁移](../supabase/migrations/20261206134941_tenant_storefront_logo.sql)，并已部署支持门店 Logo 路径的 `media-upload`。小程序端已随 1.6.0 提交微信审核。POS 已通过类型检查和 Logo 上传回归测试，iPhone 真机仍待复测双指缩放、保存后返回门店，以及重新进入后的 Logo 回显。见[商家操作说明](../supabase/OWNER_USER_GUIDE.md#上传或更换门店-logo)。

**2026-11-22 · POS iOS production OTA** — 产品负责人已确认酒单图片更新通过线上验证。商家导出「完整酒单」或「今晚上新」时可选「不加入二维码」，默认仍为「网页码」。二维码选项已加宽，文字单行显示。见[商家操作说明](../supabase/OWNER_USER_GUIDE.md#导出酒单图片)。

**Status (2026-11-03): App Store `1.1.2` build 24 + production OTA live.** The current OTA includes beer-label recognition, unified drink entry, product-pool search parity, multi-store switching, tap lifecycle and keg records, paginated operation history, brewery labels, safe operator names and the lightweight new-feature reminder. Follow-up hotfixes for the iOS Modal transition and preserving the target tap through recognition/save are verified in production.

Recognition OTA record: [`docs/POS_RECOGNITION_OTA_2026-10-23.md`](./docs/POS_RECOGNITION_OTA_2026-10-23.md) · flow: [`docs/DRINK_ENTRY_AND_RECOGNITION_FLOW.md`](./docs/DRINK_ENTRY_AND_RECOGNITION_FLOW.md) · status and lifecycle actions: [`docs/TAPLIST_STATUS_ACTION_FLOW.md`](./docs/TAPLIST_STATUS_ACTION_FLOW.md).

**2026-11-22 · Keg-change entry fix published** — The iOS production OTA group `d4d987ed-0b40-46be-96ef-64c47d4526e3` points to commit `b430434`, which hides「记录换桶」for「即将上新」drinks. See the [status flow](docs/TAPLIST_STATUS_ACTION_FLOW.md#状态规则).

ASC docs: [`docs/APP_STORE_CONNECT_1.1.2.md`](./docs/APP_STORE_CONNECT_1.1.2.md) (current binary) · [`docs/APP_STORE_CONNECT_1.1.1.md`](./docs/APP_STORE_CONNECT_1.1.1.md) (previous) · [`docs/APP_STORE_CONNECT_1.1.0.md`](./docs/APP_STORE_CONNECT_1.1.0.md) (historical) · [`docs/APP_STORE_LISTED_V1.md`](./docs/APP_STORE_LISTED_V1.md) (`1.0.0` baseline) · agent notes: [`AGENTS.md`](./AGENTS.md) · index: [`../docs/INDEX.md`](../docs/INDEX.md).

## iOS release

**Required before `eas build`:** production Supabase URL and anon key must be in the EAS
`production` environment (not only in local `.env` — `.env` is not uploaded to EAS).

```bash
cd mobile
eas env:list --environment production
```

Production routes Supabase Auth, REST, Realtime, Functions, and Storage through the shared ECS
proxy. The current live binary may retain the hosted Supabase URL in EAS for OTA compatibility;
`lib/supabase.ts` maps that exact production URL to the proxy at runtime. Do not change the EAS URL
during an OTA-only release without checking runtime compatibility. Local development continues to
use the Supabase CLI URL from `.env.local.example`.

See [`../docs/ECS_SUPABASE_PROXY.md`](../docs/ECS_SUPABASE_PROXY.md) for the deployed routes,
verification record, OTA commands, and rollback procedure. Rollback requires reverting the runtime
URL mapper; changing the EAS URL alone does not bypass it. The fixed auth storage key preserves
existing POS sessions in either direction.

Then:

```bash
cd mobile
eas build --platform ios --profile production
```

**App Store Connect** (bundle `com.taklip.nomenuapp`): set **Name** to
`No Menu Tonight`. Install a new build for the home-screen label to change.

Brand source files and usage guidance live in [`assets/brand/`](assets/brand/).
Regenerate platform PNGs with `npm run brand:generate`.

If TestFlight opens to a Chinese “应用配置不完整” screen, the build is missing
those two EAS variables — fix env and rebuild (code alone cannot reach production DB).
