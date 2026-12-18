# AI Collaboration Log — MatiExplore (ITPFE 1 Final Project)

This log documents AI tool usage by our 4-member team (**Junnuryn Mannuel**, **Ryan Jhay Lagno**, **Maykyla Villamero**, and **Mark Bryan Aguimod**) across Activities 1–6, including human review and modifications for every submitted component.

---

## Entry 1 — Semantic HTML5 & Responsive Design System (Activity 1)
- **Date:** December 14, 2026 | **Member:** Ryan Jhay Lagno | **AI Tool:** Gemini
- **Prompt Summary:** Requested a responsive HTML5 application shell and CSS3 design system using the MatiExplore color specification (`#0B1733`, `#0891B2`, `#F0FAFC`, `#7C3AED` / `#F3E8FF`) without React.
- **AI Output Summary:** Generated semantic page landmarks, sticky top navigation, responsive card grids, KPI stat cards, modals, and print stylesheets.
- **Human Review & Changes:** Refined visual hierarchy to replace harsh wireframe outlines with subtle card shadows, added image category/price overlays, and verified mobile single-column stacking below 720px.
- **Files:** `public/index.html`, `public/css/styles.css`

## Entry 2 — Local Mati City Visual Assets & English Captions (Activity 1)
- **Date:** December 14, 2026 | **Member:** Ryan Jhay Lagno | **AI Tool:** Gemini
- **Prompt Summary:** Requested lightweight local SVG illustrations of Mati City destinations and accommodations plus an English WebVTT caption file so visuals work reliably offline.
- **AI Output Summary:** Created 11 local SVG illustrations and `public/assets/captions-mati-tour.vtt`.
- **Human Review & Changes:** Verified `alt` descriptions and wired the interactive "Play Captioned Tour" showcase with `aria-live="polite"`.
- **Files:** `public/assets/images/*.jpg`, `public/assets/images/mati-banner.jpg`, `public/assets/images/logo.png`

## Entry 3 — Pure Functions, Validation & Intl API Formatting (Activity 2)
- **Date:** December 15, 2026 | **Member:** Maykyla Villamero | **AI Tool:** Gemini
- **Prompt Summary:** Requested pure ES6 utility modules for stay-night math, PHP reservation totals, Haversine distance, itinerary budgets, Philippine mobile validation, and `Intl` PHP/date formatting.
- **AI Output Summary:** Drafted `pureLogic.js`, `validation.js`, `formatting.js`, and 8 unit tests.
- **Human Review & Changes:** Handled reversed/same-day date edge cases, excluded hidden reviews from rating averages, configured `public/js/package.json` (`"type": "module"`) and `tests/pureLogic.test.mjs` for Node 18–26 compatibility.
- **Files:** `public/js/utils/*.js`, `public/js/package.json`, `tests/pureLogic.test.mjs`

## Entry 4 — Client-Side MVC Architecture & 10 Feature Views (Activity 3)
- **Date:** December 15, 2026 | **Member:** Ryan Jhay Lagno & Maykyla Villamero | **AI Tool:** Gemini
- **Prompt Summary:** Requested clean MVC separation with a single `AppModel`, modular view functions for all 10 MatiExplore features, and a delegated `AppController`.
- **AI Output Summary:** Generated `AppModel.js`, `AppController.js`, `app.js`, and the 10 view modules.
- **Human Review & Changes:** Enforced strict role-based rendering so Guests never see Tourist booking forms or review submission forms, grouped itinerary stops cleanly by day, and added an interactive clickable 5-star rating picker.
- **Files:** `public/js/models/AppModel.js`, `public/js/controllers/AppController.js`, `public/js/views/*.js`, `public/js/app.js`

## Entry 5 — Interactive Leaflet + OpenStreetMap Integration (Activity 3)
- **Date:** December 15, 2026 | **Member:** Ryan Jhay Lagno | **AI Tool:** Gemini
- **Prompt Summary:** Needed Leaflet 1.9.4 map integration centered on Mati City with color-coded markers, category/type filters, external Google Maps directions, and nearby place discovery.
- **AI Output Summary:** Implemented `MapView.js` and `mountLeafletMap()`.
- **Human Review & Changes:** Fixed OpenStreetMap's "Access blocked" tile error by setting `referrerPolicy: 'strict-origin-when-cross-origin'` in Helmet, HTML meta, and `L.tileLayer` using the official `https://tile.openstreetmap.org/{z}/{x}/{y}.png` URL, plus a CARTO Voyager layer switcher/fallback.
- **Files:** `public/js/views/MapView.js`, `public/js/controllers/AppController.js`, `server/index.js`, `public/index.html`

## Entry 6 — Role-Specific UI Polish & Modal Clean-Up (Activity 4)
- **Date:** December 16, 2026 | **Member:** Maykyla Villamero & Mark Bryan Aguimod | **AI Tool:** Gemini
- **Prompt Summary:** Audited all views for UX flaws, leaked demo shortcuts, browser `prompt()`/`confirm()` popups, and form state bugs.
- **AI Output Summary:** Recommended removing demo quick-login buttons from the Sign In page, replacing browser popups with styled in-app modals, and updating reservation availability summaries without re-rendering the entire form.
- **Human Review & Changes:** Removed all wireframe lettering (`A.`–`F.`) and quick-login buttons, added Owner Studio tabs with Edit Property & Edit Room modals, added Admin Console Destinations tab + visual analytics bars, and fixed zero-flicker search and itinerary dropdown rebuilding.
- **Files:** `public/js/views/*.js`, `public/js/controllers/AppController.js`, `public/css/styles.css`

## Entry 7 — Express REST API & Double-Booking Prevention (Activity 5)
- **Date:** December 16, 2026 | **Member:** Junnuryn Mannuel | **AI Tool:** Gemini
- **Prompt Summary:** Built Express REST routes for reservations with real-time overlap checks against `Pending`/`Confirmed` holds and `room_blocks`, unique reference generation, and automated 24h expiry.
- **AI Output Summary:** Created `server/routes/reservations.js`, `schedulerService.js`, and `notificationService.js`.
- **Human Review & Changes:** Updated today's date validation to Philippine Time (`Asia/Manila`) so late-night bookings never drift across UTC midnight, and verified HTTP `409 Conflict` when overlapping units exceed capacity.
- **Files:** `server/routes/reservations.js`, `server/services/schedulerService.js`, `server/services/notificationService.js`

## Entry 8 — Private Business Permit Uploads & Verified Reviews API (Activity 5)
- **Date:** December 16, 2026 | **Member:** Mark Bryan Aguimod & Junnuryn Mannuel | **AI Tool:** Gemini
- **Prompt Summary:** Implemented Multer permit uploads stored securely in the database and completed-stay verification for accommodation reviews.
- **AI Output Summary:** Created `server/middleware/upload.js`, `GET /api/properties/:id/permit`, and `server/routes/reviews.js`.
- **Human Review & Changes:** Added server-computed review eligibility (`canReview` and `eligibilityReason`) and rating breakdown stats in `GET /api/reviews` so tourists see upfront whether they are eligible to review a property.
- **Files:** `server/middleware/upload.js`, `server/routes/properties.js`, `server/routes/reviews.js`

## Entry 9 — 15-Table Relational Database Schema & Seed Data (Activity 6)
- **Date:** December 17, 2026 | **Member:** Junnuryn Mannuel | **AI Tool:** Gemini
- **Prompt Summary:** Translated the 15-table MatiExplore database schema into SQLite (`sql.js`) and realistic Mati City seed records.
- **AI Output Summary:** Produced `database/schema_sqlite.sql`, `server/config/db.js`, and `database/seed.js`.
- **Human Review & Changes:** Verified `PRAGMA foreign_keys = ON` and seeded 5 real Mati City destinations and 3 approved Mati City accommodations (8 places total with real local photos), and 1 reported review for moderation testing.
- **Files:** `database/schema_sqlite.sql`, `database/seed.js`, `server/config/db.js`

## Entry 10 — Authentication, Role-Based Access Control & RA 10173 Privacy (Activity 6)
- **Date:** December 17, 2026 | **Member:** Junnuryn Mannuel & Mark Bryan Aguimod | **AI Tool:** Gemini
- **Prompt Summary:** Implemented `bcryptjs` password hashing, JWT authentication, rate-limited login/recovery, strict email verification token validation, and Admin audit logging.
- **AI Output Summary:** Built `server/routes/auth.js`, `server/middleware/auth.js`, `server/middleware/rateLimiter.js`, and `server/routes/admin.js`.
- **Human Review & Changes:** Hardened `/api/auth/verify-email` to require a matching token, added `/api/auth/resend-verification`, removed any dev token leakage from API responses, and verified every admin route enforces `requireRole('admin')` and writes to `activity_logs`.
- **Files:** `server/routes/auth.js`, `server/middleware/auth.js`, `server/routes/admin.js`

## Entry 11 — Production Cloud Readiness: Supabase PostgreSQL, Brevo Email API & Keyless Map Upgrade
- **Date:** December 18, 2026 | **Member:** Junnuryn Mannuel & Ryan Jhay Lagno | **AI Tool:** Gemini
- **Prompt Summary:** Upgraded the backend for 100% free cloud deployment on Render + Supabase PostgreSQL + Brevo HTTPS Email API while keeping zero-setup local SQLite compatibility, and replaced CARTO map tiles with free keyless Esri Satellite Hybrid and Terrain layers.
- **AI Output Summary:** Built `database/schema_postgres.sql`, rewrote `server/config/db.js` as a hybrid async `pg` / `sql.js` driver with numeric OID parsers (`INT8`/`NUMERIC`), converted all 9 route modules and `seed.js` to full `async/await` with PostgreSQL-compliant `GROUP BY` and `SUBSTR` date filtering, migrated permit uploads to DB storage (`permit_data`/`permit_mime`), added Brevo HTTPS email delivery in `emailService.js`, added `app.set('trust proxy', 1)`, and upgraded `MapView.js` + `AppController.js` with interactive pins, popups, GPS Locate Me, Fit Bounds, and Esri Satellite Hybrid/Terrain layers.
- **Human Review & Changes:** Verified every `queryAll`/`queryOne`/`runSql` call is properly awaited, confirmed zero SQLite-only `datetime('now')` or `date()` calls remain in route queries, and verified strict role gating across all 10 views.
- **Files:** `package.json`, `.env.example`, `database/schema_postgres.sql`, `database/schema_sqlite.sql`, `database/seed.js`, `server/index.js`, `server/config/db.js`, `server/middleware/*`, `server/services/*`, `server/routes/*`, `public/js/views/MapView.js`, `public/js/controllers/AppController.js`, `public/css/styles.css`

## Entry 12 — Final UX Refinements: Single Navbar Sign Out, Dual Account Verification, Itinerary Auto-Suggest & Photo Uploads
- **Date:** December 18, 2026 | **Member:** All 4 Members (Junnuryn Mannuel, Ryan Jhay Lagno, Maykyla Villamero, Mark Bryan Aguimod) | **AI Tool:** Gemini
- **Prompt Summary:** Consolidated duplicate Sign Out buttons into one navbar button beside the username, added Admin direct user account verification alongside email code verification, added clickable auto-suggest for all Mati City places in the Itinerary trip creator, implemented persistent database photo uploads for destinations and properties, removed the Dashboard captioned tour controls, integrated the custom seamless full-background MatiExplore hero banner and navbar/favicon logo icon, and finalized `README.md` for cloud publication.
- **AI Output Summary:** Updated `public/index.html`, `public/css/styles.css`, `DashboardView.js`, `AuthView.js`, `AdminView.js`, `ItineraryView.js`, `OwnerView.js`, `AppModel.js`, `AppController.js`, `server/middleware/upload.js`, `server/routes/photos.js`, `server/routes/destinations.js`, `server/routes/properties.js`, `server/routes/admin.js`, and database schemas.
- **Human Review & Changes:** Verified only one Sign Out button exists in the entire DOM (beside the logged-in username), confirmed unverified users show a Verify button in Admin Console that switches to Suspend once verified, verified photo uploads persist in the `photos` table across both SQLite and Supabase PostgreSQL, and confirmed all 8 Mati City places populate the itinerary auto-suggest menu.
- **Files:** `public/index.html`, `public/css/styles.css`, `public/js/views/*.js`, `public/js/models/AppModel.js`, `public/js/controllers/AppController.js`, `server/routes/photos.js`, `server/routes/admin.js`, `server/routes/destinations.js`, `server/routes/properties.js`, `server/middleware/upload.js`, `database/schema_sqlite.sql`, `database/schema_postgres.sql`
