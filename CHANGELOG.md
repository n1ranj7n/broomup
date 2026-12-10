# CHANGELOG: what is done vs not done

## 2026-12-06 (later): Expo SDK 58 upgrade + hosted DB verification

- **Mobile upgraded from Expo SDK 54 to SDK 58** (`expo ~58.1.1`, React Native 0.88.1, React 19.3.0, expo-router ~58.0.34, TypeScript ~6.0.3). Every `expo-*` and React Native package is aligned to `expo/bundledNativeModules.json` for SDK 58, so the app runs in App Store / Play Store Expo Go, including iPhones.
- **Node requirement is now 22.13+ or 24.3+** (SDK 58 engines). `.nvmrc` and the root `engines` field were updated.
- The dashboard and shared package moved to React 19.3.0 / TypeScript 6.0.3 so the workspace has a single React.
- Code changes the upgrade forced:
  - Tabs now come from `expo-router/js-tabs`; the root `Tabs` export is deprecated, and `@react-navigation/bottom-tabs` is vendored inside expo-router.
  - The custom tab bar uses the new `navigateToTab(routeKey)` prop.
  - Image compression moved from the deprecated `manipulateAsync` to the `ImageManipulator.manipulate().resize().renderAsync()` + `saveAsync()` API.
  - `newArchEnabled` was removed from `app.json`; the New Architecture is the only one now.
- The root `package.json` has `overrides` pinning `react-native`, `react-native-screens` and `react-native-safe-area-context`. Without them, npm installed a second copy of `react-native-screens` (4.31.0) under expo-router, and two copies of a native module crash at runtime.
- Checks after the upgrade:
  - typecheck (shared, dashboard, mobile): 0 errors
  - unit tests: 56/56
  - dashboard `vite build`: passes
  - Metro export **android + ios**: passes
  - edge functions `deno check` + 5 Deno tests: pass
  - local SQL validation: passes
  - `expo-doctor`: 18/20; the 2 failures need network access to Expo's API (sandbox), not project issues
- **Database: migrations are now verified on the hosted project (Postgres 17)**, applied by the coordinator. A new migration `supabase/migrations/20261206000004_advisor_fixes.sql` fixes Supabase security-advisor findings:
  - pinned `search_path` on helper and trigger functions
  - revoked API execute on internal SECURITY DEFINER functions. Notably `pay_points` was callable through `/rest/v1/rpc` by anyone and could award arbitrary points; that was a real hole in the first pass.
- Still not seen on a physical device. Test the tab bar and camera tray on one iPhone and one Android before 15 Dec.

Status as of 2026-12-06 (tech team, first full pass). This file is honest about stubs. Please keep it that way, because judges may read the repo.

## Verified in this environment

| Check | Result |
|---|---|
| TypeScript typecheck: `packages/shared`, `apps/dashboard`, `apps/mobile` | Pass, 0 errors |
| Unit tests (vitest): AI parser, routing, points, offline queue, KPIs, severity mapping | **56 / 56 pass** |
| Dashboard `vite build` | Pass (about 510 kB JS before gzip, 151 kB gzipped) |
| Mobile Metro bundle (`expo export`, android + ios, demo mode, SDK 58) | Pass |
| Edge functions `deno check` (all 3) + 5 Deno tests (signature check, base64, mock AI output, bot copy) | Pass |
| WhatsApp webhook GET verification run locally (correct token returns challenge, wrong token returns 403) | Pass |
| SQL: migrations + seed on a throwaway Postgres 16, plus RLS, points, redemption and clawback assertions | Pass (`npm run validate:sql`). Also applied on the hosted Postgres 17 project (see the top entry) |
| Dashboard rendered in headless Chrome (demo mode), no JS errors | Pass (map tiles were blocked by the sandbox network, not by the app) |

**Not verified here:** a real Anthropic key, Meta WhatsApp, the deployed functions end to end, or a physical phone. The mobile UI has **not been looked at on a device**; it typechecks and bundles, nothing more.

## Done (real code paths)

- **Database:** profiles, reports (before/after photo, lat/lng + geohash, category, severity, bottles, status enum, source enum, per-status timestamps), report_events timeline (auto-logged by trigger for every status change), crews, authorities (EAD, Tadweer, Dubai Municipality, Al Dhafra Region Municipality, Coast Guard), routing_rules by category + region + min severity with escalation, points_ledger, rewards, redemptions, whatsapp_sessions, app_settings.
- **RLS:** citizens see and insert only their own reports and cannot change status or promote themselves. Staff (crew / authority / admin) see everything. There is a public `nearby_reports()` map RPC with no reporter identity, and a `public_report_status()` RPC for `/r/BU-xxxx`.
- **Points (design rules):** 40 verified, +20 cleared, +10 crew-confirmed bottles, 200/day cap, clawback on rejection, idempotent. Implemented in SQL and mirrored in `points.ts` (tests check that both agree on the seeded balance). Atomic `redeem_reward()` with a balance check and per-user lock.
- **analyze-report:** downloads the photo, calls Claude vision with a forced tool call (strict JSON schema), validates with zod (lenient normalisation, never throws), routes by rules, picks the nearest active crew, sets status (reported / verified / assigned) and writes events. Low confidence or "none" goes to `needs_review`. There is also a `confirm` mode for the human-confirm step (reporter edits re-route the report).
- **whatsapp-webhook:** GET verification; POST with optional HMAC signature check, message-id dedupe, media download through the Graph API into Storage, location pin request (no GPS from photos), AI check on the draft, reply 1/2 confirm, type menu, oil/tar size question, report creation, reference + authority reply, STATUS / CANCEL / STOP / AR / EN. Uses the design team's bot copy in English and Arabic.
- **notify-whatsapp:** status updates (design B1, B2, B3, B5) in the reporter's language, respecting STOP, and using a template outside the 24 h window when `WHATSAPP_STATUS_TEMPLATE` is set. Crew dispatch sends a Google Maps directions link. It can be triggered by a DB trigger through pg_net or by a dashboard button.
- **Dashboard:** email OTP login (staff only), UAE PASS concept button, live feed through Supabase Realtime (with reconnect banner and a "N new reports" pill), severity filters and sort, map with severity-shape pins, clusters, heat, crew layer, Marawah outline (approximate), satellite flags, report detail (photo before/after, AI tags with the bottle chip always shown, coordinates, Google Maps directions, masked WhatsApp phone, nearby duplicates, route-to + escalation, suggested crew), assign crew, mark cleared dialog (after photo required, kg, bottles, note), not actionable with reason, manual WhatsApp sends, timeline, KPI strip (open, median time to clear, bottles this week, kg removed, reports by source), area switcher, search, public status page `/r/BU-xxxx`.
- **Mobile:** welcome + email OTP + guest (anonymous auth) + UAE PASS concept sheet, home map with nearby reports in the last 24 h, camera (expo-camera, GPS at capture time, guide frame, torch, flip, gallery with EXIF GPS), image compression to 1280 px JPEG 0.7 copied into app storage, **offline queue** (AsyncStorage, NetInfo reconnect, app-foreground and 30 s retries, exponential backoff up to 15 min, idempotent re-upload, recovery after the app is killed), AI confirm/edit screen (low confidence, not-pollution and error states, hazard rule), queued screen, my reports (Active / Cleared + waiting to send), detail with the tideline timeline and points block, points wallet (concept QR, reward tiles, ledger, redeem sheet), profile (stats, language switch with RTL restart, privacy toggles, demo AI picker), local notifications on status change, English + Arabic strings for every screen.
- **Demo mode** in both apps, with no network at all. Seed and demo data come from one source (`packages/shared/src/demoData.ts`).
- **Design tokens** copied from `design/tokens.ts` into `packages/shared/src/tokens.ts`. Fonts are Archivo + Readex Pro.
- **Founder UI fixes:** custom tab bar (columns flex 1,1,72,1,1, single-line labels, "Reports", 60 px raised disc with a shared label baseline), and a camera tray with a gradient into solid ink, 3 columns, and Photo / Gallery modes only.

## Stubbed, mocked or concept (say so if asked)

- **AI without a key:** `analyze-report` falls back to a deterministic **mock** (`ai_model = 'mock'`, descriptions start with "MOCK AI"). Mobile demo mode uses presets. **No AI accuracy has been measured.**
- **Satellite watch:** the polygons are **hand-drawn from press reports** of the Gem No. 2 spill, not processed Sentinel-1 data. The UI says so. We deliberately did not use the spec's "Sentinel-1 replay ... Copernicus data" attribution, because it would be false. "Request ground check" only shows a toast.
- **Rewards:** all partner rewards (Ma Hawa, ZOOM, Carrefour, Tadweer Rewards) are **concepts**, tagged "Concept". Voucher codes are random strings. The wallet QR is static art.
- **Authorities:** routing rules are our proposal. **No authority receives anything.** Crews only get messages if their own number is allowlisted on the test number.
- **UAE PASS:** button and sheet only, no OAuth.
- **Phone (SMS) sign-in:** not wired up (needs an SMS provider). Email OTP and guest only.
- **Remote push:** status notifications are **local** notifications fired by the app while it is running and subscribed through Realtime. There is no Expo push token registration or server push.
- **Face blurring:** the toggle is disabled and labelled "planned". Photos are stored unblurred in a **public-read** bucket with unguessable paths. Fix this before any real pilot (PDPL).
- **Phone numbers:** stored in clear (needed to send replies) and masked only in the dashboard UI. The design asked for hashed storage, which conflicts with sending notifications.

## Not done (known gaps vs the design specs)

- Mobile home map: no clusters or heat (dashboard only), and the bottom sheet is fixed height (no drag snap points). No reverse geocoding, so the location pill shows the region name, not the place.
- Gallery photo without EXIF GPS uses the current location; the "Where was this?" map picker (A3) is not built.
- AI bounding boxes and per-item lists (A4 / B5 `items[]`, `boxes[]`): our AI schema follows the tech brief (one category + bottle count), so there are no boxes.
- WhatsApp: there is no 10-minute "Still there?" reminder (needs a scheduler such as pg_cron), and the "pin far from the coast" check is a UAE bounding box, not a coastline polygon. Points (B4) are not sent to WhatsApp users, because they have no account.
- Dashboard: "All reports", "Impact" and "Settings" nav items are disabled. There is no lasso bulk assign, no merge duplicates, and no conflict toast. Keyboard support is up/down only (no A / C shortcuts).
- Offline map tile packs (A8) are not built.
- Arabic copy has **not** been reviewed by a native speaker. The STOP and language-switch confirmations and a few app strings were translated by the tech team.
- The 5 seeded crews have no WhatsApp numbers. Add the allowlisted numbers yourself.

## Housekeeping notes

- `expo-router` is also listed in the root `package.json`. That hoists it next to `babel-preset-expo`; without it, Metro fails with "EXPO_ROUTER_APP_ROOT" in this npm workspace.
- Expo SDK 58 runs in the store Expo Go (see the README). If the store moves to a newer SDK, run `npx expo install expo@latest --fix`.
