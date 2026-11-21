# Beer Route analytics — staged 2026-11-19

Local implementation only. Do not deploy or publish independently of the planned release.

## Events

- `beer_route_impression`: at least 50% of the preview map intersects the viewport excluding the fixed header. No dwell requirement. Once per page instance; language changes and returning from another page do not reset it. Hidden/unloaded pages disconnect the observer. Loading a route is not exposure.
- `beer_route_map_opened`: navigation to the full map succeeds. Repeated deliberate opens count separately.

Both use schema version 1, `tenant_id` for the route's starting venue, `source` limited to `bar_detail` or `beer_detail`, and the existing event/session/city envelope. No coordinates, venue names, addresses or extra payloads. Existing analytics switches, asynchronous outbox, retry and event-ID deduplication apply. Unsupported observers produce no exposure.

Existing `bar_opened` and `map_navigation_clicked` with `source=beer_route` remain target-venue actions. Navigation clicks do not establish arrival or navigation completion. Since the new events identify the anchor while existing actions identify the destination, report aggregate usage separately; this does not provide route-instance attribution or a per-route conversion funnel. No new dashboard or database migration is included.

## Rollout and validation

Deploy the compatible ECS schema and collector before releasing the mini-program. The old collector permanently rejects unknown events; do not publish the client first. Preserve other staged work, including consumer_visit, and review the combined deployment scope before release.

Local mini-program preflight: 321 tests passed. Coverage includes visibility threshold, background callback suppression, page-instance deduplication, unsupported observers, queue field filtering and analytics opt-out. ECS contract coverage checks both events and rejects missing anchors, unknown sources, location fields and unsupported versions.

Production receipt validation and device observation are pending coordinated deployment/release. No production events were written by this implementation task.


## Handoff / conversation closed scope

As of 2026-11-19, implementation, local verification and documentation are complete. ECS `npm run check` passed OpenAPI validation and 175 tests, with 1 existing test skipped and no failures. Mini-program preflight passed all 321 tests; both repositories passed `git diff --check`.

The product owner confirmed the released mini-program 1.5.2 works after online regression. This does not validate the two newly staged events in production. The user explicitly deferred deployment and mini-program review/release until other features are ready. At that time, deploy compatible ECS handling first, then release the client and verify actual device impressions, background deduplication and production receipts. No commit, push, deployment, upload or release was performed for this analytics increment. The conversation may close with those release tasks handed off.
