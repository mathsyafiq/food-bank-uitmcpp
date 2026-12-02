# Decisions

Each entry records the decision and why. Newest dates at the bottom.

## 2026-10-18: Answers from the project owner

| # | Decision | Why |
|---|---|---|
| 1 | Students use pantry devices and, when none is available, their own phones. | A pantry device is not always available. |
| 2 | Staff use UiTM Google Workspace accounts, and UiTM's Workspace allows publishing an Apps Script web app to "Anyone". Confirmed by the spike (2026-10-18). | The static PWA can only call Apps Script if this is allowed. |
| 3 | The roster will be requested from the Assistant Registrar. If it is not provided, students self-register. | The roster may not be available. |
| 4 | Expected volume is about 200 visits per day per pantry. | Sizing for Sheets and Apps Script. |
| 5 | The main pantry device is a laptop with a USB scanner, attended by someone. | Laptops cannot scan with their camera reliably; attended means no kiosk lockdown is needed. |
| 6 | Picks are never blocked by stock. Stock may go negative. | The student already holds the item; blocking would only lose the record. |
| 7 | Deliveries go into a central store and are then transferred to pantries. Stock is tracked per location, with a TRANSFER transaction type. | This matches how stock physically moves. |
| 8 | Visit-level student data is kept for 1 year. | PDPA retention. |
| 9 | Staff sign in through staff pages served by Apps Script, restricted to UiTM accounts (option B, was P6). | Google handles the login; no Cloud project or token code. |
| 10 | Without a roster, students self-register with student ID, name, and faculty (from a drop-down). | Chosen by the project owner. The name makes the Students tab identifying, so it stays admin-only. |

## 2026-10-18: Proposals in revision 2

Approved on 2026-10-19 when the owner approved the plan and asked to build it.

| # | Decision | Why |
|---|---|---|
| P1 | Visits refer to students by an HMAC key whose secret is kept only in Apps Script. No ID list on devices; offline only checks the ID format. (Plain IDs are now also kept in the Students tab; see decision 12.) | Student IDs are short and predictable. A salted hash list on a device can be reversed in seconds. |
| P2 | Offline queue only on pantry devices. Students' own phones are online-only. | iOS has no background sync and may clear site storage; a queue on a phone that leaves may never sync. |
| P3 | Retention anonymises old rows (blanks `student_key`) instead of deleting them. | Keeps the append-only ledger and stock totals intact. |
| P4 | Many barcodes per item (Barcodes tab). | Donated items of the same product come in different brands. |
| P5 | Update stock incrementally and check the full sum nightly. A yearly archive comes later (see "Deferred"). | Recomputing from the whole ledger gets slower every day; Sheets caps a spreadsheet at 10 million cells. |
| P7 | Frontend on GitHub Pages from a public repo, with no data, secrets, or third-party scripts. | Free and HTTPS. The deployed code is public on any host anyway. |
| P8 | Large-quantity alerts as a nightly digest, with visit ID only (no student data). | Avoids email noise; the original spec contradicted itself on IDs in emails. |
| P9 | Two timestamps per row (`occurred_at`, `recorded_at`), inactivity reset, masked ID, void visit, BM and English UI, admin and staff roles. | Gaps found in review. |

## 2026-10-19: Owner's answers and build decisions

| # | Decision | Why |
|---|---|---|
| 11 | Self-registration asks for ID, name and faculty on every visit (option 1). "Remember my details on this phone" is offered on students' own phones only. | No screen depends on past visits, so no one can check whether a friend uses the food bank. |
| 12 | The name is collected so the student's name and ID can be matched, and so Student Affairs (HEP) can contact students who need more help. The Students tab therefore keeps the plain student ID, name and faculty, and admins can export it for HEP. Look-ups and exports are logged in AuditLog. | Owner's stated purpose. HEP needs real IDs to contact students. |
| 13 | Item photos are stored in the Sheet (Photos tab), added through the staff app, shrunk in the browser to fit one cell. | No Drive sharing settings involved; works offline once cached. |
| 14 | The code lives in the OneDrive project folder. OneDrive syncs every change continuously (not once), so the folder should be set to "Always keep on this device" and GitHub is the real backup. | Owner's choice. |
| 15 | One Apps Script project, bound to the Sheet, with two deployments: API (Anyone) and Staff (UiTM accounts only). `tools/deploy.js` gives each deployment its own version with the right access setting. | The spike showed each deployment keeps its own access setting. One project means one script lock for all writes. |
| 16 | Pantry device setup codes are 8 characters (not 6 digits). | Too long to guess within 10 minutes through the public API. |
| 17 | No npm packages. The offline queue is tested with an in-memory store instead of `fake-indexeddb`; `clasp` is installed globally. | Nothing to install, and no `node_modules` folder syncing through OneDrive. |
| 18 | Placeholders to confirm: student ID format `^\d{10}$` (10 digits) and default low-stock threshold 5. Both are editable on the staff Setup page. | Not yet specified by the owner. |
| 19 | Barcodes are stored in a `code` column (not `gtin`), because some codes are UPC-E or internal labels rather than GTINs. `appsscript.json` sits at the repo root, as clasp requires. | Accuracy and tooling. |
| 20 | Pantry devices show the thank-you screen as soon as a visit is saved on the device, then send it in the background. | Students never wait for Apps Script. |

## 2026-10-19: QR posters, barcode labels and data policy (deliverables 8 and 9)

| # | Decision | Why |
|---|---|---|
| 21 | The QR and Code 128 encoders are written for this project (`core/qr.js`, `core/code128.js`), not taken from a library. Tests match every QR version and level module for module against the bundled ZXing encoder, and read both kinds of code back with ZXing. | No npm packages or CDNs (decision 17). Both formats are small enough to write and test completely. |
| 22 | QR posters: one A4 page per active pantry, printed by admins from Setup. The code links to the `pwa_url` setting with `?p=<location_id>` and uses error correction level Q, so up to a quarter of it can be scuffed or taped over. | Posters live on walls. Level Q still fits the link in a 37 × 37 code. |
| 23 | Barcode labels: Code 128 of the item's internal code (NB-001), 24 per A4 page (3 × 8 cells of 62 × 34 mm, cut along dashed lines), chosen on the Items page. Items with no barcode of their own are ticked by default. | The USB scanner and phone cameras already read Code 128, and the student app already looks up NB- codes. Plain paper works. |
| 24 | `docs/DATA-POLICY.md` is a bilingual draft. Its "to confirm" items go to UiTM's legal office, ICT division and HEP before it is final. | The owner cannot settle these alone. |

## 2026-10-19: Items page changes requested by the owner

| # | Decision | Why |
|---|---|---|
| 25 | Category and unit are drop-downs. The choices are two comma-separated settings (`item_categories`, `item_units`) that admins edit on Setup. Starting values: Makanan, Minuman, Kebersihan diri, Lain-lain; pek, bungkus, botol, tin, kotak, kg, unit. An item keeps a value removed from a list later. | Owner asked for drop-downs. Consistent names make reports and grouping reliable. |
| 26 | "Sort order" is labelled "Position on the students' screen": 1 shows first; blank items follow in A–Z order. | The old label did not say what it controlled. |
| 27 | Staff can photograph a barcode on a phone and have the digits read and linked automatically, using the phone's built-in reader or the student app's ZXing file. On a laptop the USB scanner types into the barcode box as before. | Staff pages run inside Google's frame, where live camera scanning is uncertain; reading a still photo needs no camera permission. Lets one person register a whole item on a phone. |

## 2026-10-19: Name, redesign and staff link

| # | Decision | Why |
|---|---|---|
| 28 | The app is called **Food Bank UiTMCPP** in every screen, the PWA name, emails and posters. The web address (`food-bank-urhp`), the repo and the Drive folder and Sheet names are unchanged. | Owner's request. Changing the address would break printed QR posters, home-screen installs and pantry devices. |
| 29 | Redesign following Emil Kowalski's design-engineering principles: neutral palette with a violet brand mark, black primary buttons, soft shadow borders, dark mode, press feedback (`scale(0.97)`) on everything tappable, hover effects only on mouse devices, motion limited to transform and opacity with a strong ease-out, short screen fades (180 ms), quantity badges on item tiles, and a success mark plus reset countdown on the thank-you screen. Nothing animates on keyboard or scanner input, and `prefers-reduced-motion` keeps fades only. | Owner's request; makes the frequent student flow feel responsive and calm. |
| 30 | The pantry device setup page links to the staff app ("Staff sign-in"), set in `web/config.js` as `staffUrl`. | Staff need the staff app to get a setup code; this saves looking for the link. |
| 31 | The web address moves to `https://mathsyafiq.github.io/food-bank-uitmcpp/` (repo `mathsyafiq/food-bank-uitmcpp`), replacing decision 28's "address unchanged". The old address stops working. A `pwa_url` setting still holding the old address is ignored, and saving the Setup form stores the default links blank so they follow `APP_URLS`. | Owner's request, made before any poster was printed or device set up, so nothing in use breaks. |

## 2026-10-19: Student namelist

| # | Decision | Why |
|---|---|---|
| 32 | Admins import the student namelist (a Google Sheet the owner account can open, for example "Namelist RESIDEN KOLEJ 20264") from the staff Setup page. The import finds the header row and the ID, name and programme columns, shows a preview, and keeps only those three columns; IC, phone, email and address columns are never offered. Importing switches `student_mode` to ROSTER. Students key in only their ID and confirm "Ya, ini saya", which also records consent. IDs not on the namelist give their name and faculty as before, and those visits show "not on namelist" in reports. | Owner's request: students should not have to type details. The import runs inside Apps Script with the existing permission, so the list never leaves Google. |
| 33 | The student's full name and programme are shown on every device after the ID is entered, including students' own phones, and on the thank-you screen: "Terima kasih [Nama]. Selamat menjamu selera!". The owner accepted that anyone with the app link who knows or guesses an ID can see that student's name and programme. Mitigation: look-ups from students' own phones are capped (`public_lookups_per_minute`, default 60); pantry devices are not capped. | Owner chose "full name everywhere" over first-name-only or pantry-devices-only (asked 2026-10-19). |
| 34 | Re-importing keeps visit history for students already known. Students no longer on the namelist are removed if they never visited, or kept as self-registered if they did (retention removes them a year after their last visit). | Keeps HEP's contact list accurate without losing visit counts. |
| 35 | Names in capitals are shown in title case ("Ahmad Faiz bin Rahman"), with bin, binti, a/l and a/p in lower case; mixed-case names are shown as written. Students gain a `program` column at the end of the tab, added automatically. | Registrar lists are usually in capitals. Adding the column at the end keeps existing data in place. |

## 2026-10-19: Reports dashboard

| # | Decision | Why |
|---|---|---|
| 36 | The staff Reports page opens on a dashboard built with IBM's Carbon Design System: KPI tiles (visits, students, items given out and received, flagged visits, and visits not on the namelist), visits per day, week or month, visits by location, items given out, stock at or below its threshold, and the latest flagged visits. Transactions, Visits and Flagged visits stay as Carbon tables with CSV download. Only the Reports page uses Carbon; the rest of the staff app keeps decision 29's design. The Carbon CSS is a trimmed build (`tools/carbon/build.sh`, `@carbon/styles` 1.116.0) with IBM Plex Sans embedded, so there are no CDN or font requests, and it loads only when Reports first opens. It follows the device's light or dark setting (Carbon Gray 10 and Gray 100). The dashboard sends only totals to the browser, never student keys, IDs or names. "Print / Save as PDF" opens the browser's print dialog with a print layout (A4, light theme, no controls, the period and location at the top); choosing "Save as PDF" there makes the PDF. `#reports` at the end of the staff link opens Reports directly. | Owner's request. Printing through the browser needs no PDF library and keeps the report on the device. Carbon and Plex are Apache-2.0 and SIL OFL; their licences are in `tools/carbon/licenses`. |

## 2026-10-19: Changes requested by the College Office

| # | Decision | Why |
|---|---|---|
| 37 | Students give **name, student ID and college**; faculty and programme are no longer asked or imported. The colleges are Nilam, Zamrud, Kristal A, Kristal B, Baiduri, Delima, Intan and NR (non-resident), fixed in `core/colleges.js` and shared by both apps. The namelist import reads the college column and matches spellings such as "KOLEJ KEDIAMAN NILAM" or "KK KRISTAL-A"; a value that is none of these is kept as written and listed after the import. An ID not on the namelist belongs to a non-resident student: a pop-up asks them to register as non-resident in SIMS, opening SIMS in a separate window so the food bank screen and basket stay as they are (the inactivity reset waits up to 10 minutes while they are away). Taking food is never blocked: they continue to a form with College set to NR, which they can change in case the namelist is out of date. Their details join the food bank's student list (Students tab, source SELF, not the namelist file in Drive), so on later visits they key in only their ID and confirm, like a student on the namelist. The owner accepted that this shows a walk-in's name and college to anyone who types their ID, which also shows that they have used the food bank; look-ups from students' own phones stay capped per minute. In reports their visits still count as "not on namelist". SELF mode (no namelist) is unchanged: details on every visit, nothing looked up. The Faculties tab is no longer used and the Setup page no longer edits it; the Students tab gains a `college` column, and its `faculty_code` and `program` columns stay in place but are no longer filled. The HEP export lists student ID, name, college, on namelist, first and last visit and visits. A visit queued by an older app that sent a faculty is still accepted, without a college. | College Office request, 19 October 2026 (owner's answers: NR chosen but changeable; walk-ins join the food bank's own list; the namelist has a college column). |
| 38 | Everything the user presses that waits for the server shows that it is loading: the button keeps its size while its label blurs out and a spinner scales in (150 ms, strong ease-out), a thin bar runs along the top of the screen (shown after 120 ms so quick answers never flash it), and in the student app a line under the button says "still working" after 3 seconds. The spinner and bar move at a constant, quick speed. Background refreshes show nothing. With reduced motion, the spinner and bar pulse instead of moving. A pressed button cannot start its action twice. The Reports dashboard keeps Carbon's skeleton tiles. | Owner's request: Apps Script often takes several seconds, and without feedback users press again or think the app is stuck. Follows decision 29's motion rules (emil-design-eng). |
| 39 | On the pantry laptop (any device with a mouse), the basket screen has a scan box that has the focus from the start and gets it back after each click, with a "Scanner ready" indicator. The USB scanner types each code and Enter (or Tab) into it; a code typed while a button has the focus is still caught. The camera button appears only on devices that have a camera (phones and tablets always show it, because some browsers list no camera before permission). The student ID box accepts a scanned student card QR code, which holds a link: only the student ID inside it is kept (`StudentId.fromScan`, parameters named like an ID first), and a link with no ID gets a clear message. A student card scanned on the basket screen is never logged as an unknown barcode. | College Office request: the pantry computer has a scanner but no camera, and scanning the card's QR code typed a whole link into the ID box. |
| 40 | A visit holds up to 5 items in total (setting `max_items_per_visit`). When the basket is full, the other items fade back, + buttons turn off, and tapping an item explains the limit and that the student can start a new visit afterwards. Repeat visits are never blocked. The limit is in the student app only: the server still accepts larger visits, so visits queued by older app versions never fail. The QR poster states the limit. | College Office request ("up to 5 items… don't block revisits"); owner chose 5 in total, not 5 different items. |

## 2026-12-02: Staff without a UiTM account

| # | Decision | Why |
|---|---|---|
| 41 | Staff sign in with a **6-digit code emailed** to the address on the Staff tab, so a personal Gmail works. The staff page now lives on the student app's site (`/staff/`), built at publish time from the same files as the UiTM-only staff deployment (`tools/build-staff-page.js`), so the screens exist once. A code is sent only to active staff, works once for 10 minutes and allows 5 tries; each address can ask once a minute, and at most 60 codes go out per hour in total. The form answers the same for any address, so it never reveals who is staff. A correct code returns a pass signed with a key kept in Script Properties (`STAFF_PASS_KEY`), valid 12 hours and kept only in that browser tab (closing it signs out). Every staff call goes through the public API with the pass; only the `staff…` and `admin…` functions can be named, each still checks the role (a test guards this), and the Staff tab is checked on every call, so unticking "Active" ends access at once. Sign-ins are recorded in AuditLog. The data stays in the UiTM account; the UiTM-only staff link keeps working as a backup, and the default staff link (alert emails, device setup) now points to the new page. The student app's service worker leaves `/staff/` alone. | Owner's request: the system is in use and helpers with personal Gmail accounts need staff access. Moving the system to a personal account would have broken sign-in for everyone but the owner (Google only reveals a visitor's email to scripts in the same Workspace) and put student data in a personal account. Chosen over Google Sign-In because it needs no Google Cloud setup, adds no permission and loads nothing from other sites. |

## 2026-12-03: Moved to the food bank's own Gmail account

| # | Decision | Why |
|---|---|---|
| 42 | The Sheet and Apps Script project now belong to **foodbankuitmcpp@gmail.com**, an account made for the food bank (2-Step Verification on, recovery email and password held by the unit), not to a person. The Sheet was copied with its history; the student key was copied by hand so visits stay linked, and admins are warned on the Setup page if it ever does not match. The app calls the new account's API; addresses, posters, labels and pantry devices are unchanged. There is no UiTM-only staff link any more: all staff use the emailed-code staff page (decision 41). Gmail allows 100 email recipients a day, so alerts always leave 20 for sign-in codes and otherwise wait (stock alerts retry hourly). The deploy script now checks that each deployment really serves the new version. Steps, follow-ups and how to repeat the move: `docs/MIGRATION.md`. This replaces CLAUDE.md section 3's "owned by a UiTM institutional account". | UiTM's Google admin blocked web apps open to "Anyone" (found on 2 December 2026, when the API refused a new version). Students do not sign in, so the API must be open to anyone. The owner chose to move rather than ask UiTM ICT for an exception. To confirm with UiTM: student IDs and names are now held outside UiTM. |

## 2026-12-03: Office password for pantry device setup

| # | Decision | Why |
|---|---|---|
| 43 | An **office password** lets someone in the office set up a pantry device when no staff member is free to give a setup code. On the device: Pantry device setup > "No staff available? Use the office password", choose the pantry, name the device, enter the password. It does nothing else: it cannot open the staff page, change stock or see student data. Admins set, change or turn it off on the staff Setup page (at least 10 characters, not the Gmail password). Only a salted, 1,000-round HMAC-SHA256 of it is kept, in Script Properties (`OFFICE_PASSWORD`). After 5 wrong tries, password setup stops for 15 minutes for everyone; setup codes keep working, so a stranger cannot lock staff out. Devices set up this way show "office password" as their creator on the Devices page, where staff can remove them, and each setup and lockout is in AuditLog. | Owner's request: when staff are on leave, office colleagues who are not on the staff list must be able to set up the pantry device. Limited to device setup (the owner chose this over a shared login to every staff screen), because a shared password cannot show who did what. |

| 44 | Setting up a device with the office password also asks for **the person's name** (required, 2 to 80 characters). It is saved with the device ("office password: Aminah", shown on the Devices page) and in AuditLog, including the name typed when 5 wrong passwords lock password setup. The name is what the person typed and is not checked. A missing name is refused before the password is checked, so it never counts as a wrong try. | Owner's request: the office keeps a record of who used the office password. |

## Deferred

- **DailySummary tab and yearly archive** (PLAN 5.6): not needed until the ledger grows. Reports read the ledger by date slice for now. Build before the first year ends.
