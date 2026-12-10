# BroomUp MVP

Spot pollution early on UAE beaches (oil sheen, tar balls, litter, plastic bottles, dumped waste, ghost nets) and get it to the right crew.
Tatweer Hackathon 2026, Track 1 Environment.

The core loop: a citizen reports by photo (app or WhatsApp). Claude vision tags the type and severity in seconds, and the reporter confirms or edits the tags. Routing rules pick the authority and the nearest crew, and the ops dashboard updates live. The crew marks the report cleared with an after photo, and the reporter gets the status update plus points.

> **Read `CHANGELOG.md` before demoing.** It lists what is real, what is mock and what is a concept only.

---

## Architecture

```mermaid
flowchart LR
  subgraph Citizens
    APP["Expo app<br/>camera + GPS + offline queue"]
    WA["WhatsApp user"]
  end
  subgraph Meta
    WACLOUD["WhatsApp Cloud API<br/>(test number)"]
  end
  subgraph Supabase
    ST[("Storage<br/>report-photos")]
    DB[("Postgres + RLS<br/>reports, events, crews,<br/>routing_rules, points")]
    RT["Realtime"]
    AN["fn: analyze-report"]
    WH["fn: whatsapp-webhook"]
    NW["fn: notify-whatsapp"]
  end
  CLAUDE["Anthropic API<br/>claude-haiku-4-5 vision"]
  DASH["Ops dashboard<br/>Vite + React + Leaflet/OSM"]
  CREW["Crew phone<br/>Google Maps link"]

  APP -- "photo" --> ST
  APP -- "insert report" --> DB
  APP -- "analyze / confirm" --> AN
  AN -- "image + prompt (forced tool call)" --> CLAUDE
  AN -- "zod-validated tags, route, crew" --> DB
  WA <--> WACLOUD
  WACLOUD -- "webhook" --> WH
  WH -- "media download" --> WACLOUD
  WH --> ST
  WH -- "classify + create report" --> DB
  DB --> RT --> DASH
  RT --> APP
  DASH -- "assign / clear + after photo" --> DB
  DB -- "pg_net trigger on status change" --> NW
  DASH -- "manual send" --> NW
  NW --> WACLOUD
  WACLOUD --> CREW
```

| Folder | What |
|---|---|
| `apps/mobile` | Expo SDK 58 (React Native 0.88, React 19.3), TypeScript, expo-router. Reporter app (A1 to A8 in the design specs), English + Arabic with RTL |
| `apps/dashboard` | Vite + React + TypeScript. Ops dashboard with Leaflet + OpenStreetMap tiles (no paid map keys). Also serves the public status page at `/r/BU-1234` |
| `supabase/migrations` | Schema, RLS, triggers, points, storage and WhatsApp state. Plain lat/lng + geohash, **no PostGIS needed** |
| `supabase/seed.sql` | Demo data around Jumeirah, the Abu Dhabi Corniche, Al Mirfa and Marawah. **Generated:** `npm run gen:seed` |
| `supabase/functions` | Deno edge functions: `analyze-report`, `whatsapp-webhook`, `notify-whatsapp` |
| `packages/shared` | Types, design tokens and theme, AI parser (zod), routing rules, points, offline queue, KPIs, demo data |

The edge functions use the **same** parser, routing and points code as the apps. `npm run sync:functions` copies `packages/shared/src/*` into `supabase/functions/_shared/core/`. Run it after you edit shared code.

---

## Prerequisites

- **Node 22.13+ or Node 24.3+ (LTS)**. Expo SDK 58 refuses older Node (its `engines` field is `^22.13 || ^24.3 || >=26`). Node 20 will not work any more.
- npm 10+
- For Supabase: the [Supabase CLI](https://supabase.com/docs/guides/cli) (`npm i -g supabase` or `scoop install supabase` on Windows)
- Optional: Deno 2 for `npm run test:functions` (falls back to `npx deno`)

### Windows (PowerShell) quick start

```powershell
# Node LTS (22 or 24): winget install OpenJS.NodeJS.LTS   (then open a new terminal)
cd C:\dev\broomup
node -v            # must be v22.13+ or v24.3+
npm install
npm run check      # typecheck all packages + unit tests + dashboard build

# Dashboard on demo data (no keys needed)
Copy-Item apps\dashboard\.env.example apps\dashboard\.env.local
npm run dev:dashboard          # http://localhost:5173

# Mobile on demo data
Copy-Item apps\mobile\.env.example apps\mobile\.env
npm run dev:mobile             # scan the QR code (see the Expo Go note below)
```

`npm run validate:sql` needs Postgres binaries and bash, so on Windows run it inside WSL (`wsl npm run validate:sql`). It is optional: it re-checks the migrations on a throwaway local Postgres.

If PowerShell blocks `npm` scripts ("running scripts is disabled"), run this once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

---

## Run everything on demo data (no accounts, no keys)

Both apps switch to **DEMO_MODE** automatically when `VITE_DEMO_MODE=true` / `EXPO_PUBLIC_DEMO_MODE=true` is set or when the Supabase key is still a placeholder. In demo mode:

- **Dashboard:** 18 seeded reports, live KPIs, map with heat and clusters, and the satellite replay. **Simulate report** (top bar) shows a phone report arriving, then the AI result landing 1.6 s later, exactly like the live pipeline. Assign, mark cleared (with a real after-photo file) and not-actionable all work in memory.
- **Mobile:** real camera, GPS, compression and offline queue. The AI step is a mock that cycles through presets, and the presenter can pin the next result under **Profile > Demo: next AI result**. After you send, the report moves to Crew assigned (8 s) and then Cleared (20 s) with notifications and points, so you can show the full loop on one phone.
- Demo mode never touches the network.

```bash
npm install
npm run dev:dashboard
npm run dev:mobile        # or: npm run start:demo -w @broomup/mobile
```

### Expo Go

The app targets **Expo SDK 58**, the current stable SDK on npm (`expo@58.1.1`), so it opens in the **App Store / Play Store Expo Go**. iPhone testers need nothing extra.

- Install Expo Go from the store, run `npm run dev:mobile`, and scan the QR code (iPhone: Camera app; Android: inside Expo Go). Phone and laptop must be on the same Wi-Fi. If that fails, use `npx expo start --tunnel -w @broomup/mobile`.
- If Expo Go says the project is "incompatible", the store has moved to a newer SDK. Upgrade with `npx expo install expo@latest --fix` inside `apps/mobile`, then run `npm run check`.
- After any dependency change, check for duplicate native packages. There must be exactly one `node_modules/react-native-screens` and one `node_modules/react-native`. The root `package.json` pins them with `overrides` for this reason.

react-native-maps works inside Expo Go. A standalone Android build would need a Google Maps API key (not needed for the hackathon).

---

## Supabase setup (live mode)

Project: `broomup`, ref `xixdhlyybsscmvwubqxn`, URL `https://xixdhlyybsscmvwubqxn.supabase.co`.

1. **Link the CLI**
   ```bash
   supabase login
   supabase link --project-ref xixdhlyybsscmvwubqxn
   ```
2. **Apply migrations + seed** (migrations are ordered `20261206000001..3`, made for a fresh project, and need no PostGIS):
   ```bash
   supabase db push --include-seed
   ```
   Or paste `supabase/migrations/*.sql` in order, then `supabase/seed.sql`, into the SQL editor. The seed creates 3 demo users directly in `auth.users`. If your Auth version rejects that insert, delete the three `insert into auth.users` statements and the `update public.profiles` line, and seed the rest.
3. **Auth settings** (Dashboard > Authentication):
   - Email provider on. The default email template sends a magic link; to get the **6-digit code** the apps expect, edit the "Magic Link" template to include `{{ .Token }}`.
   - **Anonymous sign-ins: on** (the app's "report without an account" guest path uses it).
   - The built-in email sender is rate limited (a few emails per hour). For the user test, add SMTP (e.g. Resend) or pre-create the testers.
4. **Make yourself admin** so the dashboard shows data (RLS only lets staff see all reports). Sign in once on the dashboard, then run:
   ```sql
   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
   ```
5. **Function secrets** (copy `supabase/functions/.env.example` to `supabase/functions/.env` and fill it in):
   ```bash
   supabase secrets set --env-file supabase/functions/.env
   ```
   Without `ANTHROPIC_API_KEY`, `analyze-report` uses a clearly labelled mock classifier (`ai_model = 'mock'`).
6. **Deploy functions**
   ```bash
   npm run sync:functions
   supabase functions deploy analyze-report
   supabase functions deploy whatsapp-webhook --no-verify-jwt
   supabase functions deploy notify-whatsapp --no-verify-jwt
   ```
7. **Automatic WhatsApp status messages** (optional; the dashboard also has manual "Send status" / "Send job to crew" buttons):
   ```sql
   insert into public.app_settings (key, value) values
     ('functions_url', 'https://xixdhlyybsscmvwubqxn.supabase.co/functions/v1'),
     ('notify_secret', '<same value as NOTIFY_SECRET>');
   ```
   This needs the `pg_net` extension (Dashboard > Database > Extensions). The migration tries to enable it.
8. **Point the apps at Supabase:** set `VITE_SUPABASE_ANON_KEY` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Dashboard > Project Settings > API) and `*_DEMO_MODE=false`.

Local alternative with no cloud: `supabase start` (needs Docker) runs the whole stack locally, and seed + functions work the same way.

---

## Meta WhatsApp test number, step by step

Everything here is free on the test number. **Limits:** you can message at most **5 allowlisted numbers**, and free-form replies only work within **24 h** of that person messaging you.

1. Go to https://developers.facebook.com, log in, and register as a developer if asked (phone verification).
2. **My Apps > Create app.** Choose the use case "Connect with customers through WhatsApp" (or type **Business**), name it "BroomUp", and attach or create a Meta Business portfolio.
3. In the app dashboard, **add the WhatsApp product** (WhatsApp > Set up).
4. Open **WhatsApp > API Setup**. Meta shows a **test phone number**. Copy:
   - **Phone number ID** into `WHATSAPP_PHONE_NUMBER_ID`
   - **Temporary access token** into `WHATSAPP_TOKEN`. **It expires after about 24 h.** For demo day, create a permanent one: Business Settings > Users > System users > Add, give it the app with the `whatsapp_business_messaging` permission, then Generate token.
5. Still in API Setup, under **"To"**, **add up to 5 recipient numbers** (the testers' and crew phones). Each one gets a verification code on WhatsApp.
6. Choose any long random string for `VERIFY_TOKEN`, then run `supabase secrets set` again and redeploy `whatsapp-webhook`.
7. Open **WhatsApp > Configuration > Webhook > Edit**:
   - Callback URL: `https://xixdhlyybsscmvwubqxn.supabase.co/functions/v1/whatsapp-webhook`
   - Verify token: the same `VERIFY_TOKEN`
   - **Verify and save**, then under webhook fields click **Subscribe** on `messages`.
8. Optional but recommended: copy **App settings > Basic > App secret** into `WHATSAPP_APP_SECRET`. The webhook then rejects requests without a valid `X-Hub-Signature-256`.
9. **Test:** from an allowlisted phone, message the test number "hi", send a photo, share a location pin, then reply **1**. You should get a `BU-` reference and see the report on the dashboard.
10. **Crews on WhatsApp:** put the crew's number (digits only, e.g. `9715XXXXXXXX`) in `crews.whatsapp_phone`. It must be one of the 5 allowlisted numbers, and the crew must have messaged the bot in the last 24 h (send "hi" each morning). Otherwise Meta rejects the free-form job message. Outside the window you need an approved template: set `WHATSAPP_STATUS_TEMPLATE`.

Bot flow (from design-system.md section 9, English and Arabic, auto-detected; `AR` / `EN` switches language):
photo > A1 ask for pin > pin > A2 "Checking the photo…" > A3 type, severity and bottles, "Reply 1 / 2" > **1** > A4 reference + authority (+ A5 safety line for oil and tar) | **2** > type menu > (oil/tar: size question) > A4.
Also: `STATUS [BU-1234]`, `CANCEL`, `STOP`. Videos and voice notes get the edge-case reply. **We never read GPS from WhatsApp photos.** WhatsApp strips it, so we always ask for a pin.

---

## Tests and checks

```bash
npm run check            # typecheck (shared, dashboard, mobile) + 56 unit tests + vite build
npm run test:functions   # deno check of all 3 functions + 5 Deno tests (needs Deno or uses npx deno)
npm run validate:sql     # throwaway Postgres: migrations + seed + RLS / points / redemption assertions (Linux/macOS/WSL)
```

Unit tests cover the AI response parser, routing rules, points logic, offline queue, KPIs and the severity mapping (`packages/shared/test`).

---

## Stage demo script (about 3 minutes)

Before going on stage: dashboard open on a laptop (live mode, or demo mode if the Wi-Fi is bad), one phone signed in, Profile > Demo AI result set to **oil** if you are in demo mode, and one allowlisted phone for WhatsApp.

1. **The problem (20 s).** "In October, people smelled oil days before the Gem No. 2 spill was confirmed. No public reporting number was published. EAD's web form has no photo, GPS or tracking."
2. **Report (40 s).** Tap the Report button, photograph the prop (a dark sheen printout or bottles), and point out "GPS locked". The AI result shows in about 2 s: *Oil sheen, Hazard, 86%*, plus the "Don't touch it" safety line. Tap Edit to show that the human stays in control, then **Send report**.
3. **Dashboard (40 s).** The report slides into "Incoming" with a **New** tag, a hazard pin appears on the map and the KPIs tick. Open it: AI tags, coordinates, **Open in Google Maps (directions)**, routed to EAD with a Coast Guard copy, suggested crew 1.2 km away. Click **Assign crew**, then **Send job to crew** (WhatsApp, live mode).
4. **WhatsApp (30 s, live mode).** On the second phone: photo, pin, A3 reply, "1", reference **BU-30xx**. It appears on the dashboard tagged WhatsApp.
5. **Close the loop (30 s).** Click **Mark cleared**, drop the after photo, enter 6 kg and 3 bottles. The phone gets "Swept…" and the timeline fills to Cleared. Show the Points tab: +40 verified, +20 cleared, +10 bottles. Open a concept reward (Ma Hawa refill).
6. **Satellite watch (20 s).** Press play on the replay: "possible slick, please verify". Say plainly that it is an illustrative replay from press reports, and that real Sentinel-1 detection is roadmap.
7. **Proof (10 s).** "Time to clear, bottles found and reports by source are in the KPI strip. That is the evidence the track asks for."

**If anything fails on stage**, switch both apps to demo mode (`*_DEMO_MODE=true`, restart). The **Simulate report** button replays the arrival on the dashboard.
