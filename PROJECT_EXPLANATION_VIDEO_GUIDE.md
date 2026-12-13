# Project Explanation Video & Walkthrough Guide

**Project:** Toronto PF&R — Ferry Operations & Park Services  
**Live Frontend (Vercel):** https://unp-4-toronto-pf-r-ferry-civic-serv.vercel.app/  
**Live Backend API & WebSocket (Render):** https://toronto-pfr-api.onrender.com (`/healthz`)  
**GitHub Repository:** https://github.com/purammohanasrija-arch/UNP4_Toronto-PF-R-Ferry-Civic-Services

---

## 1. Architecture & Flowcharts

### Technologies Used Flowchart

![Technologies Used Flowchart](./docs/images/technologies-used-flowchart.png)

### Development, Deployment & How It Works Flowchart

![Development, Deployment & How It Works Flowchart](./docs/images/development-and-how-it-works-flowchart.png)

---

## 2. Core Modules Explained

| Module / File | Responsibility |
| :--- | :--- |
| [`src/App.jsx`](./src/App.jsx) | Main shell, top navigation (`Home`, `Ferry & Transit`, `Parks & Trails`, `Programs & Permits`, `Events & 311`, `Operations`), global search (`/api/search`), 4-language switcher, High Contrast toggle, live WebSocket `/ws` subscriber, and `localStorage` offline fallback. |
| [`src/components/FerryTransitView.jsx`](./src/components/FerryTransitView.jsx) | Live departures table, active service alerts, capacity-enforced passenger booking (`POST /api/bookings` with `409` over-capacity guard), ticket lookup, QR boarding pass, and gate check-in/cancellation. |
| [`src/components/HarbourMap.jsx`](./src/components/HarbourMap.jsx) | Interactive Toronto Harbour route map animating vessels along curved Bezier paths (`Outbound`/`Inbound`) with live ETA, route filtering, and simulation controls. |
| [`src/components/VesselDeckBlueprint.jsx`](./src/components/VesselDeckBlueprint.jsx) | Interactive vessel deck layout showing capacity, accessible spaces, and bicycle zones. |
| [`src/components/HarbourConditionsChart.jsx`](./src/components/HarbourConditionsChart.jsx) | Recharts visualization for 24-hour harbour stability trends and 1-second live wind/wave telemetry stream, plus severe-weather gust simulation. |
| [`src/components/ParksProgramsView.jsx`](./src/components/ParksProgramsView.jsx) | 12 Toronto parks & waterfront trails with citizen trail-condition reporting (`POST /api/parks/:id/report`), 10 recreation programs with batch registration (`POST /api/programs/enroll-batch`), and park/event permit applications (`POST /api/permits`). |
| [`src/components/EventsSupportView.jsx`](./src/components/EventsSupportView.jsx) | Seasonal waterfront events/notices and direct 311 & accessibility support intake (`POST /api/support`). |
| [`src/components/OperationsPortalView.jsx`](./src/components/OperationsPortalView.jsx) | Authenticated multi-role console (`scrypt` + HMAC-SHA256 Bearer tokens) for **Operations Staff**, **Marine Mechanic**, and **Senior Management** (ridership KPIs, web engagement analytics, CSV export, and Headless CMS sync). |
| [`src/components/PWAInstallButton.jsx`](./src/components/PWAInstallButton.jsx) & [`OfflineIndicator.jsx`](./src/components/OfflineIndicator.jsx) | Installable Progressive Web App prompt and network connectivity banner backed by `vite-plugin-pwa` Workbox caching. |
| [`src/i18n.js`](./src/i18n.js) | Multilingual civic UI dictionary supporting English (`en`), French (`fr`), Spanish (`es`), and Chinese (`zh`). |
| [`src/lib/api.js`](./src/lib/api.js) | Routes REST calls (`apiUrl`, `apiFetch`) and WebSocket URLs (`wsUrl` -> `wss://`) through `VITE_API_URL` in split-cloud hosting, falling back to same-origin locally. |
| [`src/lib/cmsAdapter.js`](./src/lib/cmsAdapter.js) | Optional Headless CMS hydration adapter for **Strapi** (`STRAPI_URL`, `STRAPI_API_TOKEN`) or **Contentful** (`CONTENTFUL_SPACE_ID`, `CONTENTFUL_ACCESS_TOKEN`), with a built-in municipal catalog fallback. |
| [`server.js`](./server.js) | Node.js 22 + Express 4 backend hosting all REST endpoints, WebSocket `/ws` 1-second telemetry loop, CORS allowlist (`ALLOWED_ORIGINS`), authentication, and production static/API routing. |

---

## 3. How It Was Built & Deployed

1. **Local Development (`npm run dev`)**:
   - `server.js` runs Express 4 + WebSocket (`ws` on `/ws`) and attaches Vite 8 middleware on port `3000` so frontend and backend share one origin during development.
   - Written in **pure JavaScript** (`.js` / `.jsx`, no TypeScript) with HTML5, CSS3, Tailwind CSS v4 (`@tailwindcss/vite`), React 19, Recharts, and `jsconfig.json` path aliases.
2. **Build & PWA Packaging (`npm run lint` & `npm run build`)**:
   - `npm run lint` runs `node --check server.js`.
   - `npm run build` runs `vite build`, bundling the SPA into `dist/`, generating the Workbox Service Worker (`sw.js`) and PWA manifest, and copying static assets under `dist/src/assets`.
3. **Split-Cloud Production Deployment**:
   - **Frontend on Vercel (`vercel.json`)**: Imports the GitHub `main` branch, builds with `npm run build` into `dist/`, configures SPA fallback rewrites (`/(.*) -> /index.html`), sets `Cache-Control: no-cache` on `/sw.js`, and sets `VITE_API_URL=https://toronto-pfr-api.onrender.com`.
   - **Backend on Render (`render.yaml`)**: Runs `node server.js` on Node 22 (`.node-version`) with health check `/healthz`, server-side secrets (`SESSION_SECRET`, `STAFF_ACCESS_PASSCODE`), strict CORS allowlist (`FRONTEND_URL` / `ALLOWED_ORIGINS`), and optional Strapi/Contentful CMS environment variables.

---

## 4. Screen & Voice Recording Script (5–6 Minutes)

> **Recording Tip:** Open `https://unp-4-toronto-pf-r-ferry-civic-serv.vercel.app/` in full-screen browser mode before starting your screen + microphone recorder (e.g., OBS Studio, Loom, or Windows Game Bar + mic). Keep the two flowchart images open in another tab to switch to during Sections 6 & 7.

### 0:00 – 0:45 | Introduction & Live Portal Overview
- **[SCREEN ACTION]** Show the live homepage at `https://unp-4-toronto-pf-r-ferry-civic-serv.vercel.app/`. Point at the **Live Stream Active** indicator in the top bar.
- **[VOICEOVER]**  
  "Hello! Today I am demonstrating **Toronto PF&R — Ferry Operations & Park Services**, a real-time civic web application built for Toronto Parks, Forestry & Recreation. It unifies island ferry scheduling, capacity-verified passenger ticketing, interactive harbour radar, parks and trails discovery, recreation programs, and role-based municipal operations in one installable Progressive Web App."

### 0:45 – 1:45 | Home Dashboard, Accessibility, Search & Trip Planner
- **[SCREEN ACTION]** Toggle **High Contrast** mode, switch the language dropdown (`English` → `Français` → `English`), type `"Centre Island"` into the global search bar, and adjust passengers in the **Interactive Island Trip Planner**.
- **[VOICEOVER]**  
  "At the top, we have AODA/WCAG 2.1 AA accessibility controls including skip-to-content navigation, a High Contrast dark mode toggle, four-language support in English, French, Spanish, and Chinese, and unified search powered by `/api/search`. Right below is the Interactive Island Trip Planner—selecting a destination and passenger count calculates the fare in CAD, finds the next available sailing with open seats, and shows live vessel ETA."

### 1:45 – 2:30 | Real-Time Harbour Conditions & Interactive Radar Map
- **[SCREEN ACTION]** Scroll to the **Harbour Conditions** Recharts graph and the **Toronto Harbour Fleet Map**. Click **Toggle Gust** or a vessel/route filter.
- **[VOICEOVER]**  
  "Every second, our Node.js backend pushes a `telemetry:tick` event over a secure WebSocket connection (`wss://.../ws`). That streams live wind knots, wave height, and 24-hour stability trends into Recharts, and animates all five ferries along curved harbour routes. Notice that if wind exceeds 25 knots, a Severe Weather alert badge automatically pulses in the header."

### 2:30 – 3:30 | Ferry & Transit Module, Deck Blueprint & QR Ticketing
- **[SCREEN ACTION]** Click **Ferry & Transit**. Inspect a vessel's deck blueprint, reserve a ticket in the booking form, display the generated QR boarding pass, and test ticket lookup/check-in.
- **[VOICEOVER]**  
  "Inside the **Ferry & Transit** module, citizens can inspect vessel deck blueprints, view active service alerts, and book capacity-verified tickets via `POST /api/bookings`. The server enforces vessel capacity—returning HTTP 409 if a sailing is full—and issues a QR boarding pass that can be looked up, checked in at the gate, or cancelled."

### 3:30 – 4:15 | Parks, Programs, Permits, Events & 311 Support
- **[SCREEN ACTION]** Switch briefly through **Parks & Trails**, **Programs & Permits**, and **Events & 311**. Show a park trail report button and the 311 inquiry form.
- **[VOICEOVER]**  
  "Next, **Parks & Trails** lists 12 Toronto parks and waterfront trails where citizens can submit live trail condition reports. **Programs & Permits** lets residents browse 10 recreation programs with batch enrollment and submit park permit applications. **Events & 311** surfaces seasonal notices and a direct 311 support intake form."

### 4:15 – 5:15 | Role-Based Operations Console (Staff, Mechanic, Management)
- **[SCREEN ACTION]** Open **Operations**. Show the role selector (`Operations & Admin Staff`, `Marine Mechanic`, `Senior Management`) and sign in (if demonstrating locally or with your test passcode) to show schedule updates, alerts, mechanic work orders, and management KPIs/CSV export.
- **[VOICEOVER]**  
  "The **Operations** tab provides a protected multi-role console using `scrypt` password hashing and HMAC-SHA256 Bearer tokens. **Operations Staff** can update sailing gates or delays, publish alerts, approve permits, and trigger Headless CMS sync via `POST /api/cms/sync`. **Marine Mechanics** accept and complete vessel maintenance work orders, and **Senior Management** tracks ridership, route utilization, and live web engagement KPIs with CSV export—and every update broadcasts instantly via `state:sync` over WebSocket."

### 5:15 – 6:15 | Technologies, Development & Split-Cloud Deployment (Show Flowcharts)
- **[SCREEN ACTION]** Switch to the **Technologies Used Flowchart** image, then the **Development, Deployment & How It Works Flowchart** image.
- **[VOICEOVER]**  
  "To summarize the architecture: the frontend uses HTML5, CSS3, pure JavaScript, React 19, Tailwind CSS v4, Vite 8, Recharts, and `vite-plugin-pwa`, deployed as a static PWA on Vercel. The backend runs on Node.js 22 and Express 4 with REST APIs and `ws` WebSockets on Render, protected by a strict CORS allowlist and `/healthz` health check, alongside an optional Strapi or Contentful Headless CMS adapter in `src/lib/cmsAdapter.js`. Together, this gives Toronto PF&R a resilient, real-time, offline-capable civic platform. Thank you for watching!"
