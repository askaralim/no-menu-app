# No Menu Consumer — TestFlight and ASC handoff

> **2026-11-30:** TestFlight testing passed and iOS `1.4.0` was approved and released on the App Store. See the [1.4.0 release record](./APP_STORE_CONNECT_1.4.0.md).

> Previous release: `1.3.2` build `48`, approved and confirmed available on the App Store on 2026-09-03. Canonical release record: [APP_STORE_CONNECT_1.3.2.md](./APP_STORE_CONNECT_1.3.2.md).

Consumer app in `taplist-mobile/`. POS staff app is `mobile/` — **separate** bundle, App Store Connect app, and EAS Expo project.

## Your App Store / Expo identifiers

| Item | Value |
|------|--------|
| **iOS bundle ID** | `com.nomenuapp.taplist` |
| **App Store Connect app ID** (`ascAppId`) | `6771324382` |
| **ASC SKU** | `nomenuapp-ios-v1` |
| **Privacy policy** | https://nomenuapp.com/privacy |
| **Expo slug** | `no-menu-app` (`@askar.alim/no-menu-app`) |
| **EAS project ID** | `470f9d09-531f-4478-a32c-6a2217b79a87` |

## POS vs Tap List

| | POS `mobile/` | Tap List `taplist-mobile/` |
|--|----------------|----------------------------|
| Bundle ID | `com.taklip.nomenuapp` | `com.nomenuapp.taplist` |
| EAS project | `25370b31-037e-42a1-b6ce-16bf661e1ccc` | `470f9d09-531f-4478-a32c-6a2217b79a87` |
| Auth | Staff login | Public browsing + private anonymous / optional Apple protection |
| Expo slug | `nomenu` | `no-menu-app` |

---

## Done in repo (agent)

- [x] `eas.json` aligned with `mobile/` (`appVersionSource: local`, secrets via dashboard, `ascAppId` in submit)
- [x] `app.config.ts` — `EXPO_PUBLIC_*` / `NEXT_PUBLIC_*` bridge, encryption plist, `extra` for Supabase + privacy URL
- [x] `app.json` — version `1.3.2`, build `48`, bundle `com.nomenuapp.taplist`, EAS `projectId`
- [x] `npm run preflight` — typecheck + web export
- [x] This doc + updated [APP_STORE_SUBMISSION.md](./APP_STORE_SUBMISSION.md)

---

## Before a production `eas build`

### 1. App Store Connect

Already created with bundle `com.nomenuapp.taplist` and app id `6771324382`. No action unless the listing is missing.

### 2. EAS production secrets (required)

Expo dashboard → project **no-menu-app** → **Secrets** → environment **production**:

| Secret | Example |
|--------|---------|
| `EXPO_PUBLIC_SUPABASE_URL` | `https://nomenuapp.com/api/supabase` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
| `EXPO_PUBLIC_PRIVACY_POLICY_URL` | `https://nomenuapp.com/privacy` |

`https://nomenuapp.com/api/supabase` is the target value for future native builds. The live
App Store `1.3.2` build 48 intentionally keeps the hosted Supabase URL in EAS so OTA updates
retain the same runtime fingerprint; `lib/supabase.ts` maps that exact URL to the ECS proxy at
runtime. Do not change the EAS URL during an OTA-only release. See
[`../../docs/ECS_SUPABASE_PROXY.md`](../../docs/ECS_SUPABASE_PROXY.md).

Optional: same values as `NEXT_PUBLIC_*` if your CI only sets those (supported in `app.config.ts`).

Do **not** put secrets in `eas.json` (git).

### 3. `eas init` (slug)

Project is linked via `extra.eas.projectId` in `app.json`. Slug must stay **`no-menu-app`** to match Expo. With `app.config.ts`, EAS cannot auto-edit config — change slug only in `app.json`.

### 4. Preflight

```bash
cd taplist-mobile
npm install
npm run preflight
```

### 5. Production iOS build

```bash
cd taplist-mobile
eas build --platform ios --profile production
```

Apple credentials and the distribution certificate remain separate from the POS `mobile/` app.

### 6. TestFlight

1. App Store Connect → Tap List app → **TestFlight**
2. Add **internal** testers
3. Manual smoke: [APP_STORE_CONNECT_1.3.2.md §7](./APP_STORE_CONNECT_1.3.2.md#7-最终提交检查)

---

## Later — App Store review

1. ASC metadata: screenshots, subtitle, **Food & Drink**, age **17+**, review notes ([APP_STORE_SUBMISSION.md](./APP_STORE_SUBMISSION.md))
2. `eas submit --platform ios --profile production`  
   - `ascAppId` is in `eas.json`  
   - Add `appleId` (Apple ID email) and `appleTeamId` when prompted or in `eas.json`

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `eas init` cannot write `app.config.ts` | Set `slug` in `app.json` manually (`no-menu-app`) |
| Slug mismatch | Match `app.json` slug to Expo project slug |
| About has no privacy link | Set `EXPO_PUBLIC_PRIVACY_POLICY_URL` in EAS secrets and rebuild |
| Empty Tonight on device | Confirm the production config resolves to the ECS proxy and the production Supabase RPCs contain real data; see the ECS proxy runbook |
