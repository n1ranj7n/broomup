# BroomUp design system

Team Strikr, Tatweer Hackathon Track 1 (Environment). Version 1, 6 Dec 2026.
Files in this folder: `logo.svg`, `tokens.ts`, `mockups.html`, `screen-specs.md`, this file.

---

## 1. Brand concept: the tideline

The tideline is the wavy line of wet sand and debris the sea leaves behind. It is exactly where bottles, nets and tar balls collect, and it is where a reporter stands when they open BroomUp. We use it as the one memorable visual idea:

- **In the logo**, three sweep strokes fan out from one point. They read as broom bristles and as a breaking wave at the same time. A lifted dot is the item that got spotted and swept up.
- **In the product**, the status timeline of every report is drawn as a tideline that "rises" from Reported to Cleared. The same curve is the divider on onboarding, the wallet card pattern and the loading indicator.
- **Everywhere else, we stay quiet.** Flat salt-white surfaces, deep-sea ink type, no gradients as decoration, no mascots.

Playful lives in the name, the verbs ("Sweep it up", "Swept") and the motion of the sweep strokes. Credibility lives in everything a government reviewer looks at: coordinates shown in full, timestamps, reference numbers, confidence scores, and honest labels such as "possible slick, please verify".

**Colour principle:** the brand lives in cool water colours. Warm hues are reserved for severity. On any screen, the warm colour is the problem.

---

## 2. Logo

File: `design/logo.svg` (mark + wordmark, 360 x 96).

- **Mark:** ink rounded tile (radius 24 on 88), three foam sweep strokes from a single pivot at bottom left, decreasing opacity (100, 70, 42 %), a faint ink-2 tideline behind them, and a white dot top right.
- **Wordmark:** lowercase `broomup` in Archivo, width 125, weight 800, tight tracking. `up` is set in lagoon so the action reads first. Outline the text before final export (the SVG uses live text with a font fallback).
- **App icon:** the mark alone, full bleed tile.
- **Clear space:** the height of the dot on all sides. **Minimum size:** mark 24 px; lockup 112 px wide.
- **On ink backgrounds:** wordmark in white, `up` in foam.
- **Arabic lockup (concept):** `برووم أب` set in Readex Pro 700 to the left of the mark in RTL contexts. The Latin name stays primary for the hackathon (English-only submissions).
- Don't: put the mark on photos without the tile, recolour strokes to severity colours, or add a broom illustration.

---

## 3. Colour

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `ink` | `#0D2E36` | Text, nav, dark surfaces | 14.4:1 on white, 13.2:1 on salt |
| `ink2` | `#1C4550` | Raised dark surfaces | |
| `slate` | `#4B6870` | Secondary text | 6.0:1 on white, 5.5:1 on salt |
| `mist` | `#9FB9BF` | Secondary text on ink; borders on white | 7.0:1 on ink |
| `line` | `#D5E2E2` | Hairlines, input borders | decorative |
| `salt` | `#F2F6F5` | App and dashboard background | |
| `white` | `#FFFFFF` | Cards, sheets | |
| `lagoon` | `#0A7C7A` | Primary buttons, links, selected | 5.0:1 with white |
| `lagoonDeep` | `#075E5D` | Pressed; text on `foamTint` | |
| `foam` | `#5CD6C8` | Report button, accents on ink | 8.2:1 with ink |
| `foamTint` | `#DDF5F1` | Selected rows, focus halo | use `lagoonDeep` text on it |
| `sand` | `#E9DFCB` | Illustration and map beaches only | never a background |
| `sea` / `land` | `#BFE3E0` / `#EDEFEA` | Map fills | |

Rules
1. One lagoon primary button per view. The Report button (foam on ink) is the only element that uses foam as a large fill.
2. Never put severity colours on brand elements, or brand colours on severity.
3. Body text is always ink or slate. Never lagoon for paragraphs.

### Severity scale

Severity always shows **colour + label + shape**, so it survives colour blindness, glare on a beach, and greyscale printouts for municipal reports.

| Level | Fill | Text on white/tint | Tint | Shape (lucide) | Typical cases |
|---|---|---|---|---|---|
| Minor | `#1F7A52` (white text) | `#1F7A52` | `#E3F3EA` | `circle` | Scattered litter, cigarette filters |
| Moderate | `#F2B21B` (ink text) | `#8A5A00` | `#FDF1D3` | `triangle` | Bottle cluster, bags left after a picnic, 10+ items |
| Serious | `#C2410C` (white text) | `#A8360A` | `#FDE8DD` | `diamond` | Tar balls, dumped construction waste, ghost nets |
| Hazard | `#9F1239` (white text) | `#9F1239` | `#FBE4EA` | `octagon-alert` | Oil sheen, chemical drums, oiled wildlife |
| Possible, verify | `#5B4FC4` (white text) | `#5B4FC4` | `#ECEAFB` | `satellite` | Satellite dark-spot flags not yet ground-checked |

All fill/text pairs pass WCAG AA for small text (lowest is Minor on tint at 4.6:1). Map heat uses the same hues at 35 % opacity, blended with radial falloff.

**Source badges:** App (ink outline, `smartphone` icon), WhatsApp (`#1F7A52` outline, `message-circle` icon), Satellite (`#5B4FC4` outline, `satellite` icon). The text label is always present; we do not use the WhatsApp logo.

---

## 4. Typography

| Role | Family | Settings |
|---|---|---|
| Display, numbers, wordmark | **Archivo** (Google Fonts, variable `wdth` 62 to 125) | 700 to 800, width 112 to 125 for headlines and big numbers; width 75 for dense dashboard tables |
| UI and body, Latin and Arabic | **Readex Pro** (Google Fonts, variable 160 to 700) | 400 body, 500 labels, 600 buttons |

Why: Archivo's wide cuts feel engineered and civic, like signage on a corniche, and the width axis lets one family do both the loud wordmark and a dense crew table. Readex Pro was designed for Arabic and Latin together, so a bilingual screen keeps one rhythm and the RTL build needs no second font stack.

Google Fonts URL:
`https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..800&family=Readex+Pro:wght@300..700&display=swap`

Scale (px): 12, 14, 16, 18, 22, 28, 36, 46. Line height 1.5 for Latin body, 1.7 for Arabic body, 1.1 for display. Sentence case everywhere. No all-caps labels. Tabular figures (`font-variant-numeric: tabular-nums`) for coordinates, times, counts.

---

## 5. Spacing, radii, elevation

- **Spacing:** 4 pt grid: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Mobile screen gutter 20. Dashboard panel padding 20, gap 16.
- **Radii follow hierarchy:** tags 6, inputs and thumbnails 10, cards 16, sheets and wallet card 24, shutter tray 32, Report button and avatars round. Do not use one radius for everything.
- **Elevation:** only floating things get shadows (Report button, bottom sheets, map callouts). Shadows are tinted with ink (`rgba(13,46,54,.16)`). Cards sit flat on salt, separated by white fill and a `line` hairline.
- **Touch targets:** minimum 44. Report button 76.

---

## 6. Iconography

Lucide (`lucide-react-native` in the app, `lucide-react` on web; CDN `lucide` for the mockups). Stroke 1.75 at 20 to 24 px, 2 at 16 px. Icons are always paired with a label except in the tab bar (which has labels under icons anyway) and map controls (which have accessible names).

Core set: `camera`, `map-pin`, `navigation`, `layers`, `bell`, `wallet`, `user`, `house`, `list-checks`, `badge-check`, `users`, `sparkles`, `cloud-off`, `refresh-cw`, `image`, `pencil`, `check`, `x`, `chevron-right`, `chevron-left`, `scan-line`, `zap`, `flashlight`, `satellite`, `smartphone`, `message-circle`, `gift`, `ticket`, `languages`, `shield-check`, `clock`, `trash-2`, `droplets`, `recycle`, `fish`, `octagon-alert`, `triangle`, `diamond`, `circle`, `filter`, `search`, `download`.

Item glyphs used by the AI tags: plastic bottle `milk` (closest lucide shape) with label "Plastic bottle", litter `trash-2`, oil sheen `droplets`, tar balls `circle-dot`, net `fish`, dumped waste `package-open`.

In RTL, mirror directional icons (chevrons, arrows, `send`) and nothing else.

---

## 7. Components

Shared (app and web)
- Button: primary (lagoon), secondary (white with ink border), quiet (text), destructive (danger). Sizes 44 and 52.
- Report button (app only): 76 round, foam on ink, sweep-stroke icon, label "Report" beneath.
- Severity chip: shape glyph + label, tint background, `text` colour. Solid variant for map pins.
- Status pill and Status timeline (the tideline): vertical, nodes on a curved line, completed segments in lagoon, the current node pulses once on change.
- Source badge: App, WhatsApp, Satellite.
- AI tag row: item glyph, label, count, confidence (for example "Plastic bottle x14, 92 %").
- Photo frame: 4:3 with optional bounding-box overlay and before/after toggle.
- Coordinates line: `24.1043° N, 53.4417° E` with copy action, tabular figures.
- Reference number: `BU-2187` in Archivo 700, width 112.
- Map: pins by severity, clustered count bubbles, heat layer, "you are here" foam dot with halo.
- Empty state, Offline banner, Error banner, Skeleton (tideline shimmer, reduced-motion safe).
- Toast: one line, verb in past tense matching the action ("Report sent", "Marked cleared").

App only: Onboarding pager, Sign-in sheet, UAE PASS link button (concept, neutral styling with text label only), Camera viewfinder with guide frame, Queue card, Points wallet card, Reward tile, Tab bar (Home, My reports, Report, Wallet, Profile), Language switch.

Dashboard only: Sidebar nav, KPI strip with sparklines, Live feed row, Filter bar, Map panel with layer toggle, Report detail drawer, Assign crew menu, Clear-with-photo dialog, Satellite watch panel with replay scrubber, Crew roster chip.

---

## 8. Tone of voice

- **Plain, quick, warm.** Short sentences, active verbs, sentence case. Write for someone standing on hot sand with one hand free.
- **Playful in verbs, never in facts.** "Sweep it up" on a button is fine. A severity, location or status is always literal.
- **Honest about uncertainty.** AI results show confidence and invite edits ("Looks like tar balls. Is that right?"). Satellite flags always say "possible slick, please verify".
- **Credit the crew, not ourselves.** "Al Dhafra crew cleared it" beats "BroomUp cleaned your beach".
- **No guilt, no doom.** We never shame litterers in copy or show distressing wildlife images.
- **Errors give direction.** "No signal. Your report is saved and will send when you're back in range." Not "Something went wrong".
- Word list: Report (not "submit"), Cleared (not "resolved"), Crew (not "agent"), Points (not "coins"), Spot (verb, fine in marketing).

---

## 9. WhatsApp bot copy

Number shown as `BroomUp on WhatsApp`. Messages are short, one idea each, and stay inside the 24 hour service window where possible (finance brief: templates outside it are the biggest variable cost). Placeholders in `{braces}` are filled by the backend. Arabic is Modern Standard, friendly, and right-aligned.

### Flow A: report

| Step | Trigger | English | Arabic |
|---|---|---|---|
| A0 | First message, no photo | Hi, I'm BroomUp. Send a photo of any litter, oil or tar on the beach and I'll get it to the right crew. | مرحباً، أنا برووم أب. أرسل صورة لأي نفايات أو زيت أو قار على الشاطئ وسأوصلها للفريق المختص. |
| A1 | Photo received | Got your photo, thanks. Now tap 📎 then **Location** and send the pin where you took it. WhatsApp removes the location from photos, so I need it separately. | وصلت الصورة، شكراً. الآن اضغط 📎 ثم **الموقع** وأرسل الموقع الذي التقطت فيه الصورة. واتساب يحذف الموقع من الصور، لذلك أحتاجه منفصلاً. |
| A2 | Pin received | Checking the photo… | جارٍ فحص الصورة… |
| A3 | AI result | Looks like **{type}**, **{severity}**. I can see about {count} plastic bottles. Reply **1** if that's right, **2** to change it. | يبدو أنها **{type}**، بدرجة **{severity}**. أرى حوالي {count} من القوارير البلاستيكية. أرسل **1** إذا كان ذلك صحيحاً، أو **2** للتعديل. |
| A4 | Reply 1 | Reported. Your reference is **{ref}**. I've sent it to {authority}. I'll message you when a crew is on it. | تم الإبلاغ. رقم البلاغ **{ref}**. أرسلته إلى {authority}. سأراسلك عندما يتولاه فريق. |
| A4b | Reply 2 | What is it? Reply with a number: 1 Litter, 2 Plastic bottles, 3 Oil or tar, 4 Fishing net, 5 Dumped waste, 6 Something else | ما هو؟ أرسل رقماً: 1 نفايات، 2 قوارير بلاستيكية، 3 زيت أو قار، 4 شبكة صيد، 5 مخلفات ملقاة، 6 شيء آخر |
| A5 | Hazard only (oil, chemicals) | Please don't touch it. Oil and tar can irritate skin. Keep children and pets away. | من فضلك لا تلمسه. الزيت والقار قد يهيّجان الجلد. أبعد الأطفال والحيوانات الأليفة. |

### Flow B: updates (templates, utility category)

| ID | Trigger | English | Arabic |
|---|---|---|---|
| B1 | Verified | **{ref}** is verified. Thanks for the sharp eyes. | تم التحقق من البلاغ **{ref}**. شكراً على دقة ملاحظتك. |
| B2 | Crew assigned | A crew from {authority} is on **{ref}**. | فريق من {authority} يعمل الآن على البلاغ **{ref}**. |
| B3 | Cleared | Swept. **{ref}** at {place} is cleared. Before and after photos: {link} | تم التنظيف. البلاغ **{ref}** في {place} أصبح نظيفاً. صور قبل وبعد: {link} |
| B4 | Points | You earned **{points} points** for this report. Balance: {balance}. Get the app to spend them: {applink} | حصلت على **{points} نقطة** مقابل هذا البلاغ. رصيدك: {balance}. حمّل التطبيق لاستخدامها: {applink} |
| B5 | Not actionable | We couldn't act on **{ref}**: {reason}. Send a new photo any time. | لم نتمكن من معالجة البلاغ **{ref}**: {reason}. يمكنك إرسال صورة جديدة في أي وقت. |

### Edge cases

| Case | English | Arabic |
|---|---|---|
| No pin after 10 min | Still there? Send the location pin and I'll finish your report. | هل ما زلت هنا؟ أرسل الموقع وسأكمل بلاغك. |
| Pin outside UAE coast | That pin looks far from the coast. Can you send it again from where you took the photo? | يبدو أن الموقع بعيد عن الساحل. هل يمكنك إرساله مرة أخرى من مكان التقاط الصورة؟ |
| Photo unclear | I couldn't make out the photo. Try again a little closer, with the item in the middle. | لم أتمكن من تمييز الصورة. حاول مرة أخرى من مسافة أقرب، مع وضع الشيء في المنتصف. |
| Video or voice note | I can only read photos for now. Send a photo and the location pin. | أستطيع قراءة الصور فقط حالياً. أرسل صورة والموقع. |
| Language | Detect from the user's first message; reply **AR** or **EN** any time to switch. | يتم التعرّف على اللغة من أول رسالة؛ أرسل **AR** أو **EN** في أي وقت للتبديل. |

Severity words in Arabic: بسيط (Minor), متوسط (Moderate), خطير (Serious), تهديد بيئي (Hazard).
Types in Arabic: نفايات (Litter), قوارير بلاستيكية (Plastic bottles), بقعة زيت (Oil sheen), كرات قار (Tar balls), شبكة صيد مهملة (Ghost net), مخلفات ملقاة (Dumped waste).

Note for the tech team: have a native Arabic speaker review the Arabic before demo day. It is written to be natural, but it has not been proofread by one.

---

## 10. Partner and integration labels

Partner concepts appear as **text labels only**, never logos: "Carrefour voucher", "ZOOM coffee", "Ma Hawa refill", "Tadweer Rewards (concept)", "TAMM (future integration)", "Link UAE PASS (concept)". Every concept item carries a small "Concept" tag so judges never mistake it for a live integration.
