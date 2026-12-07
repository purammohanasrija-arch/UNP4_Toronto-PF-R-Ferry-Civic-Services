# Toronto PF&R — Deployment & Handover Documentation

## 1. System Overview
The **Toronto Parks, Forestry & Recreation (PF&R) Real-Time Ferry Operations & Passenger Management Web Application** is a full-stack TypeScript application providing:
- **Public Citizen & Tourist Portal**: Real-time island ferry schedules, interactive Toronto Harbour route map, vessel deck blueprints, 24h & 1s live harbour conditions telemetry, capacity-verified QR boarding passes, 12 parks & waterfront trail guides, 10 recreation programs with multi-program batch registration, park permit applications, seasonal Events & News, and 311 Support intake.
- **Role-Based Operations Console**: Authenticated access for `staff` (schedule dispatch, service alerts, permit approvals), `mechanic` (accept, start, and complete vessel work orders), and `management` (ridership/on-time KPIs, live web engagement analytics KPIs, and CSV export).
- **Progressive Web App (PWA)**: Installable offline-ready experience via `vite-plugin-pwa` with precached static assets, network-first `/api/state` caching, in-app install prompt, and offline status indicator.

---

## 2. Technology Stack
- **Frontend**: HTML5, CSS3, JavaScript (ES2022 / JSX), React.js 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Recharts, Lucide Icons
- **Backend & Real-Time**: Node.js 22, Express 4 (`server.js`), WebSocket (`ws` on `/ws`), optional Headless CMS hydration adapter (`src/lib/cmsAdapter.js` for Strapi / Contentful)
- **PWA**: `vite-plugin-pwa` (Workbox `generateSW`, Web App Manifest, iOS & Android PNG icons)
- **Authentication**: `scrypt` salted password hashing + HMAC-SHA256 signed Bearer tokens (`SESSION_SECRET`)

---

## 3. Environment Configuration
Copy `.env.example` to `.env` in your deployment environment:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | Optional (default `3000`) | HTTP and WebSocket server port |
| `STAFF_ACCESS_PASSCODE` | Recommended for prod | Shared operations portal passcode. If omitted on first run, an inline bootstrap form lets the first operator claim a passcode (`POST /api/auth/bootstrap`). |
| `SESSION_SECRET` | Recommended for prod | Secret key used to sign staff HMAC Bearer tokens. Falls back to an ephemeral 32-byte random key if omitted. |

> **Security Note**: Never expose `STAFF_ACCESS_PASSCODE` or `SESSION_SECRET` with a `VITE_` prefix. All credentials remain strictly server-side.

---

## 4. Build, Verification & Startup Commands
```bash
# Install dependencies
npm install

# Run development server (Express + Vite middlewares + /ws on port 3000)
npm run dev

# Syntax-check server.js
npm run lint

# Build production client bundle to dist/ (including Service Worker & Manifest)
npm run build

# Start production server
NODE_ENV=production npm start
```

---

## 5. API & WebSocket Reference

### Real-Time WebSocket (`/ws`)
- On connect: sends `state:sync` with full `AppStateSnapshot`.
- Every `1000ms` (when unpaused): broadcasts `telemetry:tick` (`vessels`, `harbour` including `history24h` and 1s `liveStream`, `recentEvents`, `serverTime`).
- On mutations (bookings, alerts, maintenance, programs, permits): broadcasts `state:sync` and granular entity events.

### Public REST Endpoints
- `GET /healthz` — Health check & active CMS provider status
- `GET /api/cms/status` — Current Headless CMS integration status (`built-in`, `strapi`, or `contentful`)
- `GET /api/state` — Full application snapshot
- `GET /api/search?q=<query>` — Unified search across routes, schedules, parks, programs, and active alerts (records search success analytics)
- `POST /api/analytics/event` — Records web engagement telemetry (`pageview`, `interaction`, `heartbeat`)
- `POST /api/bookings` — Capacity-enforced ticket reservation (returns `409` if over capacity)
- `GET /api/bookings?q=<code|email>` — Ticket lookup
- `POST /api/bookings/:id/checkin` & `PATCH /api/bookings/:id/cancel` — QR gate check-in & cancellation
- `POST /api/parks/:id/report` — Citizen trail clear/caution reporting
- `POST /api/programs/:id/enroll` & `POST /api/programs/enroll-batch` — Single and multi-program registration with capacity checks
- `POST /api/permits` — Park/event permit submission
- `POST /api/support` — 311 Support inquiry submission
- `POST /api/harbour/controls` — Live harbour simulation controls (`toggle_pause`, `set_speed`, `dispatch_standby`, `peak_surge`, `weather_gust`)

### Protected Operations Endpoints (`Authorization: Bearer <token>`)
- `GET /api/auth/status`, `POST /api/auth/bootstrap`, `POST /api/auth/login`
- `PATCH /api/schedules/:id` (`staff`) — Update departure status, delay minutes, or gate
- `PATCH /api/vessels/:id` (`staff`, `mechanic`) — Update vessel operational status or route progress
- `POST /api/alerts`, `PATCH /api/alerts/:id` (`staff`) — Publish/resolve service alerts
- `POST /api/maintenance`, `PATCH /api/maintenance/:id` (`staff`, `mechanic`) — Create work orders and `accept` / `start` / `complete` requests
- `PATCH /api/permits/:id` (`staff`) — Approve or decline park permits
- `POST /api/cms/sync` (`staff`, `management`) — Manually re-hydrate parks, programs, and news/events from Strapi or Contentful
- `GET /api/management/metrics` (`management`, `staff`) — Ridership KPIs, per-route capacity breakdown, and live web engagement KPIs

---

## 6. Operational Handover & Future Scaling Notes
1. **Database Persistence**: Operational arrays in `server.js` run in-memory for immediate zero-config deployment. For multi-instance cloud hosting, back `bookings`, `schedules`, `maintenanceRequests`, `permits`, `programEnrollments`, and `analyticsSessions` with PostgreSQL or Cloud SQL.
2. **CMS Content Management**: Parks, trails, seasonal news/events, and recreation programs support optional hydration from a municipal Headless CMS (`Strapi` via `STRAPI_URL` or `Contentful` via `CONTENTFUL_SPACE_ID` / `CONTENTFUL_ACCESS_TOKEN`) via `src/lib/cmsAdapter.js`.
3. **Production Verification**: Confirm HTTPS termination is enabled at the load balancer so Service Workers (`/sw.js`) and WebSockets (`wss://`) operate cleanly across desktop and mobile browsers.
