# No Menu Tonight — agent notes

POS / owner app under `mobile/`.  
Doc index: [`../docs/INDEX.md`](../docs/INDEX.md).
Sibling WeChat mini program: [`no-menu-miniprogram`](/Users/askar/Documents/code/demo/no-menu-miniprogram).

## Release status

Release status reviewed 2026-12-07 (Asia/Shanghai).

**The merchant 酒单月报 production OTA has been published, and the product owner confirmed it works on their phone.** It is no longer a pending OTA. This confirmation does not establish a new App Store binary approval, an exact EAS update-group ID, or rollout to every historical runtime; do not infer those details.

App Store `1.1.2` (build 24) was approved / live as of 2026-09-03. Its ASC record documents the historical binary and `1.1.2` runtime, not the monthly-report OTA's runtime. The `1.2.0` candidate record describes build 26 and an upload blocked by an Apple agreement; do not promote that candidate to approved/live without newer confirmation.

Sibling WeChat mini program **1.6.0 was submitted for review on 2026-12-07**, including the merchant monthly report and other features. It is awaiting the result, not confirmed approved or released; current mini-program public version is 1.5.5. Submission and monthly-report records are in the separate `no-menu-miniprogram/docs/releases/` directory.

`1.1.1`, `1.1.0`, and `1.0.0` are superseded; keep their ASC docs as historical metadata only.

Production migrations for this release: `20260817120000_tenant_tap_slot_count.sql` and `20260817130000_link_drink_copy_product_image.sql` (applied). The tap-slot migration rewrites `set_drink_taplist_listing`; do not regress that RPC.

Sibling consumer **No Menu** `1.4.0` was approved and released on 2026-11-30 — see `taplist-mobile/docs/APP_STORE_CONNECT_1.4.0.md`. `1.3.2` is historical. POS still needs no UI for push enqueue.

Canonical ASC:
- [`docs/APP_STORE_CONNECT_1.1.2.md`](./docs/APP_STORE_CONNECT_1.1.2.md) — historical approved binary
- [`docs/APP_STORE_CONNECT_1.1.1.md`](./docs/APP_STORE_CONNECT_1.1.1.md) — previous release
- [`docs/APP_STORE_CONNECT_1.1.0.md`](./docs/APP_STORE_CONNECT_1.1.0.md) — previous release
- [`docs/APP_STORE_LISTED_V1.md`](./docs/APP_STORE_LISTED_V1.md) — `1.0.0` baseline metadata
- [`APP_STORE_CONNECT_SUBMISSION.md`](./APP_STORE_CONNECT_SUBMISSION.md) — `1.0.0` fill-in checklist

## Product rules (short)

- Tabs: **酒单 | 商品库 | 门店** (and 开台/订单 only when `ordering_enabled`; `开台` was called `点单` before `1.1.0`).
- Ordering stays hidden from the App Store listing and from any `ordering_enabled = false` tenant. New ordering-adjacent copy must branch on `orderingEnabled` — see the audit table in [`docs/APP_STORE_CONNECT_1.1.0.md`](./docs/APP_STORE_CONNECT_1.1.0.md) §6.1.
- Landing after login: always `/(tabs)/taplist`.
- Multi-store accounts: the current store name in the tap-list header opens `/(tabs)/house/switch-tenant`; show this affordance only when `memberships.length > 1`. This is live in production OTA and was user-tested; do not list it as pending.
- Reviewer / ASC tenants: `ordering_enabled = false`.
- Storefront save: RPC treats `p_cover_image_url = null` as preserve (`20260807170000_…`). Do not reintroduce hard-coded null clears.
- Schema changes: only via repo-root `supabase/migrations/`. Never re-run `install_all_in_one.sql` on production.

## Merchant monthly report contract

- Entry: 酒头数据 → 酒单月报. Keep the accepted summary, all-style statistics, same-page filtering and single-cycle detail; do not restore older overlapping report views.
- Style statistics and drink rows use complete, non-cancelled cycles ending in the selected completed Beijing calendar month. Preserve full cross-month duration. One row is one cycle; multiple cycles of the same drink stay separate.
- Distinct drinks use drink identity; month-end on-tap count uses cycles (段). Starts and month-end status have their own monthly scope. Duration is a median, not sales or sell-out speed.
- Selecting a style changes rows and chart highlight only; keep full-month summary values and chart scales stable. Chart selection scrolls to records; returning from detail retains state and scroll position.
- Reuse `get_tap_lifecycle_monthly_report` and `get_tap_lifecycle_monthly_cycle_detail`. On `report_changed`, refresh the whole report before reopening detail. Do not mix new events with old aggregates.
- Unknown historical archive operations appear only once in the end-event timeline as 「历史记录未区分具体结束操作」; do not translate them into sold-out, replacement, or removal without evidence.
- The mini program implements the same business contract but uses native WeChat navigation. Its 2026-12-07 automatic-scroll regression was fixed after removing a stale custom-header height reference; user validation remains separate from automated checks.

## Local / EAS

See [`README.md`](./README.md). Production Supabase URL/anon key must be in EAS `production` env before `eas build`.
