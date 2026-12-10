# BroomUp screen specs

Build reference for the tech team. Read with `design-system.md` (rules) and `tokens.ts` (values). Visuals: `mockups.html`.
Token names in `code` refer to `tokens.ts`. Sizes are dp (app) and px (web).

## Global rules

- **Stack assumptions:** Expo React Native (expo-router, expo-camera, expo-location, react-native-maps or Mapbox, lucide-react-native, @expo-google-fonts/archivo and /readex-pro). Web dashboard: React + Supabase Realtime + Mapbox GL or MapLibre.
- **RTL:** all layout uses logical props (`marginStart`, `paddingEnd`, web `margin-inline-start`). Switching language calls `I18nManager.forceRTL` and reloads. Mirror only directional icons (`chevron-*`, `arrow-*`, `send`). Coordinates, reference numbers and phone numbers stay LTR inside RTL text (wrap in a `dir="ltr"` span or Unicode LRI).
- **Strings:** every string in `en.json` / `ar.json`. Arabic body uses `lineHeights.arabic` (1.7).
- **Severity display:** always chip = shape icon + label + tint (`severity[key]`). Never colour alone.
- **Reference format:** `BU-` + 4 digits, sequential (`BU-2187`). Satellite flags: `SAT-` + 3 digits.
- **Coordinates format:** 4 decimals, hemisphere letters, tabular figures: `24.1043° N, 53.4417° E`.
- **Time:** relative in lists ("4 min", "1 h", "Yesterday"), absolute 24 h in timelines ("09:42"). Gulf Standard Time.
- **Touch targets:** min 44. Gutter 20. Section gap 24.
- **Motion:** `motion.base` (200 ms) for sheets and toggles. Respect Reduce Motion: no scan line, no pulse, instant transitions.
- **Global states (apply to every screen):**
  - Offline: slate banner under the status bar, `cloud-off` icon, "No signal. Reports are saved on this phone." Stays until connectivity returns, then "Back online. Sending 1 report" for 3 s.
  - Loading: skeleton blocks in `line` colour; no spinners except inside buttons.
  - Error: inline banner in the affected section, danger text, one action ("Try again"). Errors say what happened and what to do.
  - Session expired: bottom sheet "Sign in again to keep your points", reporting still allowed.

---

# A. Reporter app

Tab bar (Home, My reports, Report, Points, Profile): height 86 incl. safe area, white, top hairline `line`. Report button: 68 disc in `ink`, 4 white ring, `shadows.float`, raised 30 above the bar, sweep-mark icon (from `logo.svg` mark strokes) 34, label "Report" 11/600 under it. Active tab `lagoon`, inactive `slate`.

## A1. Welcome and sign in

**Layout:** top panel `ink`, 306 tall incl. status bar. Language pill top end ("العربية" / "English"), `languages` icon, border `ink2`. Animated mark (104) then headline "See it. Snap it. Sweep it up." Archivo 800, width 125, 28/1.05, white, three lines. The panel's bottom edge is a tideline wave (SVG path, fill `salt`).
Body (`salt`, gutter 24): intro 15 `slate` "Report litter, oil and tar on UAE beaches. We send it to the crew who can clear it." Then stacked:
1. Primary "Continue with phone" (`phone` icon) to OTP flow (Supabase phone auth).
2. Secondary "Continue with email" (`mail`) to magic link.
3. "Link UAE PASS" row: dashed `mist` border, `shield-check`, "Concept" tag. Tap opens sheet: "UAE PASS sign-in is planned once BroomUp is approved as a government partner." Button "Got it". No real integration.
4. Footnote 12 `slate`: "You can report without an account. Points need one." Tapping it skips to Home as guest.

**Animation:** on first mount only, the three sweep strokes draw (stroke-dashoffset, 900 ms, staggered 120 ms), then the dot lifts. Reduce Motion: static.
**States:** OTP sending (button shows spinner, label "Sending code"), OTP error ("That code didn't match. Check the SMS and try again."), no network ("You're offline. You can still report as a guest; we'll send it later." + "Continue as guest").
**After sign in:** location permission primer sheet: "BroomUp uses your location only when you report, so crews know where to go." Buttons "Allow location", "Not now". Then camera primer on first report, not here.

## A2. Home (map)

**Layout:** full-bleed map under the status bar.
- Top overlay (gutter 12): location pill (white, radius pill, `shadows.float`, `map-pin`, place name from reverse geocode, emirate on the end in `slate`) + bell button 44 round with red dot when unread.
- Locate button 44 round, end side, 232 from top (above the sheet).
- Map: style uses `sea`, `land`, `sand` beaches; labels Readex Pro. Pins by severity: shapes from tokens (circle, triangle, diamond, octagon) 20, white 2.5 stroke. Clusters: ink circle with white count when 3+ pins within 40 px. Heat: radial gradients at severity fill, 35 to 60 % opacity, radius scales with report count. "You are here": 16 `lagoon` dot, 3 white ring, 44 `foam` halo at 25 %.
- Bottom sheet (white, top radius 24, `shadows.sheet`): snap points peek 190, half 55 %, full. Header "Nearby, last 24 hours" 16/600, count end ("5 reports"). Rows: 44 thumb (radius 10), title 14/600 ("Plastic bottles, 14 found"), meta row = severity chip (20 tall) + status text, distance end ("220 m"). Row tap opens Report detail (A6, read-only for others' reports: no points block, reporter hidden).
- Tab bar with Report button.

**Data:** reports within 5 km, last 24 h, status not `rejected`. Realtime subscription; new pin drops in with 200 ms scale.
**Interactions:** tap pin opens mini card above it (thumb, type, severity, "View"). Long-press map does nothing (avoid accidental reports). Report button opens Camera (A3).
**States:**
- Empty: sheet shows "No reports near you today. Spotted something? Tap Report." with a quiet sweep illustration.
- Loading: map tiles placeholder `land`; sheet shows 2 skeleton rows.
- Offline: banner; map uses cached tiles (offline pack from Profile); sheet says "Showing reports from 14:05. We'll refresh when you're back online."
- Location denied: pill reads "Location off", map centres on Al Mirfa Beach; sheet header "Turn on location to see what's near you" + "Open settings".

## A3. Camera

**Layout:** full-screen camera preview (black behind).
- Top: close `x` and flash `zap` in 40 round translucent ink buttons (`rgba(13,46,54,.55)` + blur).
- Hint pill 104 from top: "Fit the litter inside the frame". Changes to "Hold steady" when motion is high, "Too dark, turn on the flash" in low light.
- Guide frame: four white 3 px corner brackets, inset 30, 260 tall. Scan line `foam` sweeps slowly (decorative; hidden with Reduce Motion).
- GPS pill under the frame: `locate-fixed` in foam + "GPS locked, ±6 m". Before lock: "Finding your location…" with `mist` icon; shutter still allowed.
- Bottom tray (gradient to ink 92 %): gallery thumb 46 (last photo), shutter 78 (white ring 4, `foam` 62 inner), flip camera. Mode row: Video (disabled, greyed, "Soon"), **Photo**, From gallery.

**Capture:** `takePictureAsync({ quality: 0.7, exif: true })`, resize to 1280 long edge, keep a 320 thumbnail. Read location at capture time from `expo-location` (do not trust EXIF alone). Store `{ photoUri, lat, lng, accuracy, capturedAt }` locally first, always.
**From gallery:** use the photo's EXIF GPS and time if present; if missing, show the "Where was this?" map picker (pin on map, "Use this spot").
**States:** permission denied ("BroomUp needs the camera to take report photos." + "Open settings"); camera error ("Camera didn't start. Close and try again.").
**Exit:** shutter goes straight to A4 with the photo; AI runs in the background.

## A4. AI check and confirm

**Layout:** photo top 236 (bleeds under status bar), bounding boxes overlaid (2.5 `foam` stroke, radius 4, label chip "bottle 0.94" on up to 2 boxes to avoid clutter). Back button top start.
Sheet (white, radius 22, overlaps photo by 22), gutter 18, gap 12:
1. Kicker 13 `lagoonDeep` with `scan-line`: "Checked in 2.1 seconds. Is this right?"
2. Title Archivo 800 width 110, 22: plain-language summary from AI ("Plastic bottles on the tideline").
3. Chips: severity chip; time chip (`clock`, `salt` bg).
4. Tag list (bordered, radius 14): rows = 28 icon tile (`foamTint`), item label, count (Archivo 700 16), confidence (12 `slate`). Max 4 rows, sorted by count. **Plastic bottle row always shown, even at 0**, because it feeds the sponsor KPI.
5. Location line: `map-pin` lagoon, place name, coordinates line.
6. Points note 12 `slate` with `sparkles`: "40 points once a crew verifies it" (hidden for guests: "Sign in to earn points for this report").
7. Actions (bottom, padding 22): square secondary Edit (52, `pencil`), primary "Send report" (`send`).

**Edit sheet:** type picker (Litter, Plastic bottles, Oil sheen, Tar balls, Fishing net, Dumped waste, Dead animal, Other), severity segmented control (4 levels with shapes), bottle count stepper, note field (200 chars, placeholder "Anything the crew should know? Optional"). Save returns here with values updated and a small "Edited by you" tag; we store both AI and human values.
**Hazard rule:** if type is Oil sheen or Tar balls or severity is Hazard, add chip "Don't touch it" (`hand`, hazard tint) and show one-line safety copy above actions: "Don't touch it. Keep children and pets away."
**AI call:** POST photo + coords to Edge Function; response `{ type, severity, items:[{label,count,confidence}], summary, boxes[] }`. Timeout 8 s.
**States:**
- Loading (AI pending): photo shown, sheet has skeleton title and 2 skeleton rows, kicker "Checking the photo…". Send is enabled after 3 s with manual fields ("Send without AI check").
- AI low confidence (top < 50 %): title "We're not sure what this is", type defaults to Other, Edit opens automatically.
- Not pollution (AI says clean beach / no items): "We couldn't spot litter or oil here. Send anyway?" Buttons "Retake", "Send anyway".
- Offline: skip AI; go straight to A5 after "Send report".
- Error: "The check didn't finish. You can still send it and a crew will review the photo." Send stays enabled.
**On send:** toast "Report sent", navigate to A6 for that report with status Reported. Haptic success.

## A5. Offline queue

Shown when "Send report" is tapped without connectivity (and reachable from My reports, "Waiting to send" group).
**Layout:** offline banner; gutter 22, gap 16:
- 96 illustration: `foamTint` disc with sweep strokes and tideline.
- Title Archivo 800 26: "Saved. It will send when you're back in range."
- Body 15 `slate`: "No signal at {place} right now. Your photo, location and time are stored, so the report stays accurate." ({place} from last cached geocode, else "here".)
- Queue card (white, radius 16): 64 thumb, user's chosen type (or "Unchecked report"), severity chip if set, status row with 3 pulsing dots "Waiting for signal, 1 of N".
- Checklist 13 `slate`, `check` in `minor`: "{coords} captured", "Photo taken {time}, stored on phone".
- Buttons: secondary "Try now" (`refresh-cw`), primary "Back to map".

**Logic:** queue in SQLite or MMKV; retry on NetInfo change and app foreground, exponential backoff up to 15 min. Upload photo then insert row with original `capturedAt`. Then run AI and notify: push "Your report from Al Mirfa Beach was sent. Ref BU-2191."
**States:** sending ("Sending 1 of 2…", progress bar `lagoon`), failed after 5 tries ("Couldn't send. We'll keep trying. Tap to retry now."), photo missing from storage ("The photo was removed from this phone. Take a new one to report.").

## A6. My reports and status timeline

**My reports list:** segmented control "Active" / "Cleared" with counts; group "Waiting to send" pinned on top when the queue has items. Row: 56 thumb, type, place, status pill, relative time. Empty: "No reports yet. Your first one takes about 20 seconds." + primary "Report".

**Detail layout:**
- Header: back (36 round white), reference Archivo 700 17, subtitle "Plastic bottles, Jumeirah Public Beach".
- Before/after: 158 tall, radius 16, split 50/50 with 2 px gap, labels "Before 09:42" / "After 13:48" on ink 78 % chips. Before Cleared: single photo full width with "After photo appears when the crew clears it". Tap opens full-screen viewer with a swipe between before and after.
- Meta row: severity chip start, current status chip end.
- **Tideline timeline:** vertical SVG curve (3 `lagoon` stroke, gentle S, x varies 16 to 24) behind 24 nodes. Steps in order from `status`: Reported (`send`), Verified (`badge-check`), Crew assigned (`users`), Cleared (`sparkles`). Each: title 14/600, time end 12 `slate`, detail 12.5 `slate` (who/what: "Beach operations team confirmed the photo.", "Crew J3, 2 people, 1.4 km away.", "16 items, 2.1 kg removed. Time to clear: 4 h 06 m."). Completed nodes `lagoon`; latest completed node gets a 5 px tint halo; future nodes white with `line` border and `mist` icon and the curve beyond the current node is dashed `line`. When a new status arrives in realtime, the curve fills up to the next node (320 ms) and the node pulses once.
- Points block (`foamTint`, `lagoonDeep`): "+60 points added: 40 verified, 20 cleared". Before verification: "40 points when verified".

**States:** Not actionable: final node `circle-slash` slate, detail gives the reason ("Duplicate of BU-2180, already being cleared.") and no points, with "Report something else". Loading: skeleton photo + 4 skeleton nodes. Offline: last known timeline with "Updated 14:05".
**Push notifications** map 1:1 to statuses, same copy as WhatsApp B1 to B4.

## A7. Points wallet

**Layout:** title "Points" (Archivo 800 22).
- Wallet card: 156 tall, radius 24, `ink`, tideline pattern (4 `ink2` wave strokes across the lower half). Top row: "BroomUp points" 13 `mist` + sweep mark 28. Balance Archivo 800 width 125, 42, tabular. Footer: "Show at partner tills" + Concept tag. Tap card flips to a QR code (concept, static demo QR) with "Partner scans this to redeem. Concept for the pilot."
- "Spend them" + "See all": 2-column grid of reward tiles (white, radius 14, 30 icon tile, name 12.5/600, cost Archivo 700 13 `lagoonDeep`). Demo items: Ma Hawa refill 300 pts (`droplets`), ZOOM coffee 250 (`coffee`), Carrefour AED 10 800 (`shopping-basket`), Tadweer Rewards (dashed, `recycle`, Concept). Tiles costing more than the balance show cost in `slate` and "{n} more points".
- "Recent": ledger rows (label, `+20` in `minor`, Archivo). Last row: "TAMM wallet link, future integration" + Concept.

**Redeem sheet:** reward name, partner, cost, "Balance after: 940", primary "Redeem 300 points", footnote "Demo only. No real voucher is issued during the pilot." Success: "Redeemed. Show this code at the till." with a code and 15 min timer.
**States:** guest ("Sign in to collect points. Reports you sent as a guest on this phone will be added."), zero balance ("Your first verified report earns 40 points."), loading (skeleton tiles), offline (balance from cache, redeem disabled: "Redeeming needs a connection.").
**Rules shown in "How points work":** points only after verification; 40 verified, +20 cleared, +10 for a bottle count confirmed by the crew; daily cap 200 to stop spam.

## A8. Profile

**Layout:** header (58 `foam` avatar with initials Archivo 800, name 18/600, "Reporting since Dec 2026"). Stats strip: 3 cells divided by hairlines: Reports, Cleared, Bottles (Archivo 800 22).
Groups (white, radius 16, rows 44+ with icon, label, trailing value/chevron):
1. Language (segmented EN / عربي, `ink` active), Status updates (Push / WhatsApp / Off), Offline map ("48 MB", opens download screen: Al Dhafra coast pack, Dubai coast pack, with size and progress).
2. UAE PASS (Concept tag; same sheet as A1), Blur faces in photos (switch, **on by default**; faces blurred on device before upload), Share as open data (switch, on; explains "Your photos and locations, without your name, help build the first open beach-litter map for Al Dhafra.").
3. Help and safety tips, Privacy, Sign out (danger text).
**States:** guest shows a sign-in card in place of the header. Language switch shows confirm sheet "Switch to Arabic? The app will restart." / "التبديل إلى العربية؟ سيُعاد تشغيل التطبيق."

## A9. Arabic RTL

Not a separate screen: every screen above in RTL. Checks for QA: tab order reversed, back chevron points right, sheet handles centred, Report button stays centred, numbers stay Western digits (0-9) for consistency with government systems, coordinates and `BU-` references LTR. Arabic type: Readex Pro, 1.7 line height, titles not Archivo (Archivo has no Arabic).

---

# B. Crew dashboard (web, desktop 1280 to 1920)

**Shell:** grid `224px | 1fr`. Sidebar `ink`: logo lockup (mark 34 + wordmark white/foam), nav items 14.5 `mist` with icons, active item `ink2` bg + white. Items: Live feed (badge "5 new" `serious` fill), Map, Crews, Satellite watch (badge `possible` fill), All reports, Impact, Settings. Footer: workspace name + "4 crews on shift".
**Top bar** (white, 64): title "Live operations" Archivo 800 24, live dot (green, pulsing 2 s; static with reduced motion), area segmented control (All coast / Al Mirfa / Marawah / Jumeirah test site), search (300, "Search reference, place or crew"; matches `BU-` refs, place names, crew codes), date-time end.

## B1. KPI strip

One white band, 4 equal cells divided by hairlines (not cards). Each: label 13 `slate`; value Archivo 800 width 118, 34 (units small: "6h 40m", "412kg"); sparkline 110 x 34 end; delta line 12.5 with trend icon.
1. Open reports: count of status in (reported, verified, assigned). Delta vs 06:00. Rising is shown in `serious.text` (bad).
2. Median time to clear: median(cleared_at - reported_at) over 7 days. Falling shown in `minor` (good).
3. Plastic bottles found this week: sum of confirmed bottle counts. Bars per day, today at 45 % opacity (partial). Subline: top location.
4. Waste removed this week: sum of crew-entered kg. Subline: reports cleared.
Hover: tooltip with exact values per day. Click: opens Impact page filtered. Loading: grey skeleton values. Error: "-" with tooltip "Couldn't load. Retrying."

## B2. Live feed (left column, 348)

Header "Incoming" + sort ("Newest first" / "Most severe"). Filter pills by severity with counts and colour swatch; multi-select; "All" resets.
**Row:** 4 px severity bar on the start edge, 52 thumb (satellite flags show a SAR crop), title 14/600 + "New" tag (serious fill, white) for unopened < 15 min, relative time end, place 12.5 `slate`, badge row: severity chip (22), source badge (App `smartphone` ink outline / WhatsApp `message-circle` green outline / Satellite `satellite` violet outline), status text with icon or crew code.
Selected row: `foamTint` background. Keyboard: up/down moves selection, Enter opens, A assigns, C marks cleared.
**Realtime:** new rows slide in at top (200 ms); if the user has scrolled down, show a pill "3 new reports" at top instead of shifting the list. Sound off by default; Hazard plays a short tone if enabled in Settings.
**States:** empty ("No open reports on this stretch of coast. New ones appear here live."), loading (6 skeleton rows), realtime disconnected (amber bar "Live updates paused. Reconnecting…").

## B3. Map (centre, top)

Map of the selected area. Layers toggled with pill chips bottom start: Hotspot heat (on), Pins, Crews (live crew positions as ink squares with code), Satellite flags. Legend card top end (left of controls): severity shapes and labels. Controls: zoom in, zoom out, layers (38 square, radius 10).
Overlays: Marawah Marine Biosphere Reserve boundary (dashed `lagoon`, label); satellite flag polygons (violet 18 % fill, dashed stroke).
Selected report: ring 18 around its pin + ink label with reference. Clicking a pin selects it in the feed and opens detail. Lasso select (shift-drag) for bulk assign.
**States:** tiles failed ("Map didn't load. Reports are still listed on the left."), no location on a report (listed in feed with "No pin yet" tag, WhatsApp only).

## B4. Satellite watch (centre, bottom, 286 tall)

Two halves. Start: SAR image (grey radar texture) with the dark slick shape and dashed violet outline; flag chip top start "Possible slick, please verify" (`possible` fill); attribution bottom "Sentinel-1 replay, 21 Oct 2026, off Umm Al Quwain. Copernicus data." End: title with `satellite` icon, explanation 13 `slate` ("A long dark patch matches a slick pattern. Radar look-alikes include calm water and algae, so a person must check it."), replay scrubber (play button 32 ink, track with 3 pass ticks: 21 Oct, 24 Oct, 27 Oct; playing animates the slick outline growing per pass, 900 ms per frame), primary "Request ground check".
**Request ground check:** sends push to app users within 10 km and to the nearest crew: "Can you check the water near {place}? A satellite spotted a possible slick." Creates `SAT-014` in the feed with status "Needs ground check". When a ground report within 2 km confirms oil, link them and upgrade severity to Hazard.
**Honesty rules:** never show a confidence % for satellite flags; never use the word "detected"; always "possible". Demo uses a stored replay, not a live feed.
**States:** no flags ("No possible slicks flagged in the last 6 days. Next radar pass expected {date}."), loading (grey block).

## B5. Report detail (right column, 364)

- Header: reference Archivo 700 20, subtitle "Tar balls, Al Mirfa Beach", severity chip end (click to change; logs who changed it).
- Photo 156, radius 14, AI boxes overlay, label "Reporter photo, 10:38". Click opens lightbox; with after photo, a before/after slider.
- AI tags: bordered chips with icon, label, count, confidence ("Tar balls 12+ 88%"). Bottles chip always present.
- Key-value list (96 label column): Location (coords + accuracy source: "GPS from app, ±6 m" or "Pin sent in chat, ±10 m"; copy button; "Open in Maps"), Reported (time), Source (badge + masked phone `+971 50 *** 4417` for WhatsApp, user initials for App), Nearby ("2 similar reports within 500 m today", click to merge), Route to (authority from routing rules, e.g. "Al Dhafra Region Municipality, copy EAD"; Hazard adds "EAD emergency line").
- Assign crew: dropdown card showing suggested crew first (name, size, distance, availability: "3 people, 2.6 km away, free at 11:00"). Others listed below with status.
- Footer actions: primary "Assign crew" (`users`), secondary "Mark cleared" (`camera`). Note: "Mark cleared needs an after photo. Points go to the reporter then."
- Overflow menu: Merge with…, Mark not actionable (requires reason from list: duplicate, not pollution, outside area, unsafe photo), Escalate to EAD.

**Mark cleared dialog:** drop zone for after photo (required), kg removed (number), items removed (bottles count prefilled from AI), crew note. Primary "Mark cleared". On success: toast "Marked cleared", feed row moves to cleared, reporter notified (push or WhatsApp B3 + B4), KPIs update.
**Assign:** toast "Crew M2 assigned"; reporter gets B2; crew gets a job on their phone (out of scope for the demo: show as SMS text).
**States:** nothing selected ("Select a report to see details."), loading (skeleton), conflict ("Lina assigned Crew M1 a moment ago." with "View").

---

# C. WhatsApp bot

Exact copy in `design-system.md` section 9 (English and Arabic). Flow logic for the backend:

1. **Incoming image** → store media, create draft `{ phone, photo, receivedAt }`, reply **A1** (ask for pin). If the message is text only and no draft exists → **A0**.
2. **Incoming location** (type `location`) with an open draft → reply **A2** ("Checking the photo…"), run AI, reply **A3** with type, severity and bottle count. If bottle count is 0, use the variant "No plastic bottles in this one."
3. **Reply "1"** → create report, reply **A4** with reference and routed authority. If Hazard type → also send **A5** safety line.
   **Reply "2"** → **A4b** type menu; on number reply, set type, re-ask severity only if the type is oil or tar ("Is it a small patch or more than a few metres? Reply 1 small, 2 large."), then **A4**.
4. **Status changes** → templates **B1** to **B4** (utility category). Send B3 and B4 together as one message if both fire within 1 minute.
5. **Edge cases** as listed: no pin after 10 min (one reminder only, draft expires after 24 h), pin more than 3 km inland from the coastline polygon, unclear photo (AI confidence < 30 %), video or voice.
6. **Language:** detect Arabic script in the first user message; else English. "AR" / "EN" switches. Store preference on the phone record.
7. **Formatting:** WhatsApp bold with `*asterisks*`. No more than 3 lines per message. Links are plain `broomup.ae/r/{id}` short links to a public status page (before/after photos, timeline, no personal data).
8. **Privacy:** phone numbers are stored hashed for matching, shown masked on the dashboard. Reply "STOP" ends updates: "Done. You won't get more updates from BroomUp. Send a photo any time to report again."

---

# D. Public status page (for WhatsApp links, minimal)

Mobile web, one column: wordmark, reference, type + severity chip, place, before/after photos, tideline timeline (same component as A6), "Get the app" button and "Report via WhatsApp" link. No reporter info. States: not found ("This report link has expired or doesn't exist."), not yet cleared (single photo + current status).

---

# Build priority for the 15 Dec milestone

1. A3 Camera → A4 AI result → send → A6 timeline (the core loop)
2. B2 feed + B5 detail with assign and mark cleared (closes the loop)
3. C WhatsApp report flow (A1 to A4) and B3/B4 templates
4. A5 offline queue (needed for Al Mirfa field test)
5. B1 KPIs, B3 heat, A2 map polish
6. B4 satellite replay (demo-day only), A7 wallet, A8 profile
