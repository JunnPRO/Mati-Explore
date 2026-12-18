# MatiExplore — Local Tourism Information and Reservation System

**Course:** ITPFE 1 — Web Systems and Technologies 2 (Final Project)
**Target Locality:** Mati City, Davao Oriental, Philippines
**Architecture:** HTML5, CSS3, Vanilla JavaScript (ES6+ MVC), Leaflet Interactive Map (OpenStreetMap + Esri Satellite Hybrid / Terrain), Node.js + Express REST API, Supabase PostgreSQL, Brevo HTTPS Email API, `bcryptjs` & JWT Role-Based Access Control.

---

## Live Published Application

* **Published Web App & API URL:** *(Add your live Render HTTPS URL here after deployment, e.g., `https://matiexplore.onrender.com`)*
* **API Health Check:** `/api/health`

---

## Development Team & Roles

| Group Member | Developer Role | Assigned Modules & Activity Tags |
|---|---|---|
| **Junnuryn Mannuel** | Project Lead & Backend / Database Developer | Express REST API, 15-table PostgreSQL/SQLite schemas, Supabase database integration, `bcryptjs` + JWT authentication & RBAC, scheduled jobs (`activity-5`, `activity-6`) |
| **Ryan Jhay Lagno** | Frontend Architecture & MVC / Map Developer | Semantic HTML5, MatiExplore responsive design system, custom branding & hero banner, Tourism Dashboard, Destinations directory, Leaflet interactive map, MVC Model & Controller (`activity-1`, `activity-3`) |
| **Maykyla Villamero** | Client Logic, Reservations & Itinerary Developer | Pure functions (`pureLogic.js`), PH validation (`validation.js`), `Intl` PHP/date formatting (`formatting.js`), Reservations & Itinerary Planner with auto-suggest, unit tests (`activity-2`, `activity-4`) |
| **Mark Bryan Aguimod** | Owner Studio, Admin Console, Reviews & QA Lead | Owner Studio (property registration, photo & permit uploads, rooms, availability calendar), Verified Reviews & moderation, Admin Console (dual account verification, analytics/CSV export, activity logs), Notifications & `AI_LOG.md` (`activity-3`, `activity-4`, `activity-6`) |

---

## Coursework Activities (Git Tags `activity-1` – `activity-6`)

1. **`activity-1` — Web Essentials & ES6+:** Semantic HTML5, responsive CSS3 design system, custom MatiExplore brand icon & seamless hero banner, ES6+ modules, and real Mati City photography.
2. **`activity-2` — Client-Side Logic, Validation & `Intl`:** Deterministic pure functions (`public/js/utils/pureLogic.js`), Philippine mobile & form validation (`validation.js`), `Intl` PHP currency and date formatting (`formatting.js`), and unit tests (`tests/pureLogic.test.mjs`).
3. **`activity-3` — MVC Design:** Strict separation of Model (`public/js/models/AppModel.js`), 10 feature views (`public/js/views/*.js`), and delegated Controller (`public/js/controllers/AppController.js`).
4. **`activity-4` — Review & Clean-Up:** XSS HTML escaping, role-strict UI gating, single navbar Sign Out control, accessible modals, print/PDF styles, and clean directory layout.
5. **`activity-5` — Node.js + Express REST API:** Modular REST endpoints under `server/routes/` covering all 10 features (`FR1.1`–`FR10.6`), persistent photo/permit uploads (`/api/photos/:id`, `/api/properties/:id/permit`), automated 24-hour booking expiry, and 1-day check-in reminders.
6. **`activity-6` — Database & Authentication:** 15-table normalized relational schema (`database/schema_postgres.sql` for Supabase PostgreSQL with local SQLite fallback), `bcryptjs` password hashing, JWT authentication, dual verification (email verification code + Admin direct verification), password recovery, and RA 10173 Data Privacy compliance.

---

## Core System Features (FR1.1 – FR10.6)

| # | Feature | Capabilities |
|---|---|---|
| 1 | **Tourism Dashboard** | Full-bleed MatiExplore welcome banner, live search & category filters, featured Mati City spots, official announcements, and role-specific dashboards |
| 2 | **Tourist Destination Management** | Search & filter by keyword, category, barangay, and rating; full profiles; Admin add/edit with direct photo uploads, hide, and archive controls |
| 3 | **Location & Map** | Interactive Leaflet map with Street (OpenStreetMap), Satellite Hybrid (Esri), and Terrain views, teardrop pins, photo popups, GPS Locate Me, Google Maps directions, and nearby places |
| 4 | **Accommodation Management** | Owner Studio for property registration, cover photo & private business permit uploads, room/rate management, and availability date blocking |
| 5 | **Online Reservation** | Real-time availability check preventing double bookings, PHP cost computation, unique reference numbers, 24-hour owner confirmation window, and pay-at-property workflow |
| 6 | **Travel Itinerary Planner** | Create trips with Mati City place auto-suggest, day-by-day timeline, reorder/edit/remove stops, live PHP entrance + lodging budget estimator, map route view, and print/PDF export |
| 7 | **Reviews & Ratings** | 1–5 star ratings with breakdown bars, completed-stay verification for accommodations, one editable review per place, reporting, and Admin moderation |
| 8 | **Admin Management** | User account direct verification & suspension, property permit approvals with mandatory remarks, destination/category/announcement management, CSV/PDF reports, and immutable activity log |
| 9 | **Registration, Login & Privacy** | Account signup with RA 10173 consent logging, rate-limited sign in, email verification code + Admin verification, password recovery, profile updates, and account deletion requests |
| 10 | **Notifications** | Live unread badge, All/Unread filters, in-app alerts, and Brevo HTTPS transactional emails for bookings, approvals, verifications, and check-in reminders |

---

## Published Production Hosting Configuration

The Express server serves both the static front end (`public/`) and REST API (`/api/*`) together from a single published Web Service:

* **Web Hosting (Frontend + Backend):** Render Web Service (Node runtime)
* **Cloud Database:** Supabase PostgreSQL (connected via Session Pooler IPv4 URI; all 15 tables auto-initialize on startup)
* **Transactional Email:** Brevo HTTPS Email API (port 443)

### Required Production Environment Variables
Configure these in your hosting dashboard (see `.env.example` for reference):
* `NODE_ENV` = `production`
* `JWT_SECRET` = *(long random secret string)*
* `DATABASE_URL` = *(Supabase Session Pooler PostgreSQL URI)*
* `BREVO_API_KEY` = *(Brevo transactional API key)*
* `EMAIL_FROM` = *(Brevo-verified sender email)*
* `ADMIN_EMAIL` & `ADMIN_PASSWORD` = *(private administrator login credentials)*

---

## Default Seeded Evaluation Accounts

| Role | Email | Password | Status |
|---|---|---|---|
| **Administrator** | `admin@matiexplore.ph` | `Admin@123` | Verified |
| **Accommodation Owner** | `owner@matiexplore.ph` | `Owner@123` | Verified |
| **Tourist (Verified)** | `tourist@matiexplore.ph` | `Tourist@123` | Verified |
| **Tourist (Unverified)** | `newtourist@matiexplore.ph` | `Tourist@123` | Unverified (tests email code `VERIFY26` & Admin `Verify` button) |
