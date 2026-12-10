# BroomUp

**Spot it on the sand. Get it swept up.**

BroomUp lets beachgoers report marine pollution in seconds, by app or WhatsApp, and follows every report until a crew has cleared it and the reporter has confirmed the beach is really clean. Built for the Tatweer Hackathon 2026, Track 1 Environment, by team Strikr. Test site: Jumeirah Public Beach. Target: the public beaches of Al Mirfa and the Marawah coast in Al Dhafra.

**See the product: [BroomUp product tour](https://n1ranj7n.github.io/broomup/mockups.html)** (reporter app, proof of clean, crew dashboard, WhatsApp flow)

## The problem

When someone at Al Mirfa sees litter, dumped waste or oil on the shore, there is no simple way to report it. Most people do not know who is responsible, so they ignore it or tell the wrong place. Reports that do get made are not tracked, so nobody knows if or when the problem was cleared. And a ticket marked "closed" does not prove the beach is clean.

## How it works

1. **Report.** A beachgoer photographs the problem in the app or sends a photo and location pin on WhatsApp. GPS and time are captured on the phone, and reports queue offline when there is no signal.
2. **AI check.** Claude vision tags the type (oil sheen, tar balls, litter, plastic bottles, dumped waste, ghost nets) and severity. The reporter confirms or edits. Hazards such as oil show a "do not touch" warning.
3. **Route.** Rules pick the responsible authority and the nearest crew.
4. **Clear.** The crew marks the report cleared with a required after photo, kilograms removed and bottles counted. The reporter gets a status update and points.
5. **Prove it stayed clean (next build).** The reporter confirms the cleanup, or reopens it with a photo. People nearby can also check satellite or camera alerts on the ground before a crew is sent.

## What is real today, and what is not

We keep this list honest on purpose. The full version is in [CHANGELOG.md](CHANGELOG.md).

| Works in the code today | Planned, shown as designs in the tour | Concept only |
|---|---|---|
| Reporter app in English and Arabic with camera, GPS, offline queue | Reporter confirms or reopens a cleanup | Partner rewards (Ma Hawa, Carrefour, Tadweer Rewards) |
| WhatsApp bot: photo, pin, confirm, reference number | After photo checked against the original spot | UAE PASS sign in |
| AI tagging with human confirm, and a labelled mock when no API key is set | Ground checks of satellite and camera alerts by people nearby | Any live connection to an authority |
| Routing rules, crew assignment, live ops dashboard, public status page | Merging reports of the same pile into one incident | Face blurring (the toggle is disabled) |
| Points for verified reports and cleanups, with rules enforced in the database | | |

Things we have not done: no AI accuracy has been measured, no authority receives reports yet (the routing rules are our proposal), and the satellite panel is an illustrative replay drawn from press reports, not live detection. A real user test at Jumeirah Public Beach is planned for 13 December.

## How it differs from what exists

Existing channels such as web forms give no photo, no GPS and no tracking. BroomUp adds evidence, routing, a public status page per report, and a confirmation step so that "cleared" has to be true.

## Run it in two minutes (demo mode, no accounts or keys)

You need Node 22.13 or newer.

```
npm install
cp apps/dashboard/.env.example apps/dashboard/.env.local   # PowerShell: Copy-Item
cp apps/mobile/.env.example apps/mobile/.env
npm run dev:dashboard     # ops dashboard on http://localhost:5173
npm run dev:mobile        # reporter app, scan the QR code with Expo Go
```

Both apps start in demo mode with seeded data around Jumeirah, the Abu Dhabi Corniche, Al Mirfa and Marawah. On one phone you can run the full loop: report, crew assigned, cleared, points. Live setup with Supabase, Claude and the WhatsApp test number is in [docs/DEVELOPER-SETUP.md](docs/DEVELOPER-SETUP.md).

## Built with

Expo and React Native for the app, Vite and React with Leaflet and OpenStreetMap for the dashboard, Supabase (Postgres, row level security, edge functions) for the backend, Claude vision for tagging, and the WhatsApp Cloud API. Shared code in `packages/shared` is used by both apps and the edge functions, and 56 unit tests cover the parser, routing, points, offline queue and KPIs.

## Team

Strikr: Niranjan Subash Nair and Syed Abdul Rahman.
