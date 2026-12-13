# Toronto PF&R — Ferry Operations & Park Services

A full-stack real-time civic operations and passenger management platform for **Toronto Parks, Forestry & Recreation (PF&R)**, built with **HTML5, CSS3, JavaScript (ES2022), React.js, Tailwind CSS, Node.js/Express REST & WebSocket APIs**, and an optional **Headless CMS (Strapi / Contentful)** content adapter.

## Live Deployment

- **Frontend (Vercel):** https://unp-4-toronto-pf-r-ferry-civic-serv.vercel.app
- **Backend API & WebSocket (Render):** https://toronto-pfr-api.onrender.com
- **Health Check:** https://toronto-pfr-api.onrender.com/healthz

## Technology Stack

- **Frontend:** HTML5, CSS3, JavaScript (`.js` / `.jsx`), React.js 19, Tailwind CSS v4, Vite 8, Recharts, Lucide Icons, `vite-plugin-pwa`
- **Backend & CMS:** Node.js 22, Express 4, WebSocket (`ws`), plus optional **Headless CMS** hydration adapter for **Strapi** or **Contentful** (`src/lib/cmsAdapter.js`) with built-in fallback catalog
- **APIs:** REST APIs for ferry schedules, service alerts, capacity-enforced bookings, parks, programs, permits, 311 support, and CMS sync, paired with 1-second `/ws` live telemetry
- **Deployment:** Split cloud architecture — static frontend & PWA on **Vercel** (`vercel.json`) and Node.js API + WebSocket service on **Render** (`render.yaml`, `.node-version`)

## Key Features

- **Real-Time Ferry & Harbour Telemetry:** Live 1-second WebSocket (`/ws` / `wss://`) vessel tracking, 24-hour harbour stability charts, interactive Toronto Harbour route map, vessel deck blueprints, and simulation controls.
- **Public Citizen & Tourist Portal:** Capacity-enforced QR boarding passes and gate check-in, 12 parks & waterfront trail guides with citizen condition reporting, 10 recreation programs with batch registration, park/event permit applications, seasonal events/news, and 311 support intake.
- **Role-Based Operations Console:** Authenticated portals (`scrypt` + HMAC-SHA256 Bearer tokens) for **Staff** (schedule dispatch, service alerts, permit approvals, CMS sync), **Mechanic** (vessel maintenance work orders), and **Management** (ridership, utilization, live web engagement KPIs, CSV export).
- **Progressive Web App (PWA):** Installable offline-ready experience powered by `vite-plugin-pwa` with precached static assets and network-first `/api/state` caching.

## Run Locally

**Prerequisites:** Node.js 22+

1. Install dependencies:
   ```bash
   npm install
   ```
2. (Optional) Copy `.env.example` to `.env` to configure `STAFF_ACCESS_PASSCODE`, `SESSION_SECRET`, or optional Headless CMS credentials (`STRAPI_URL` / `CONTENTFUL_SPACE_ID`). Leave `VITE_API_URL` unset for single-origin local development.
3. Start the development server (`server.js` + Vite + `/ws` on `http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Check syntax and build for production:
   ```bash
   npm run lint
   npm run build
   ```

## Documentation & Report

- Project Explanation Video Script & Walkthrough: [PROJECT_EXPLANATION_VIDEO_GUIDE.md](./PROJECT_EXPLANATION_VIDEO_GUIDE.md)
- Technologies Used Flowchart: [technologies-used-flowchart.png](./docs/images/technologies-used-flowchart.png)
- Development & How It Works Flowchart: [development-and-how-it-works-flowchart.png](./docs/images/development-and-how-it-works-flowchart.png)
- Detailed Project Report (PDF): [Toronto_PFR_Detailed_Project_Report.pdf](./Toronto_PFR_Detailed_Project_Report.pdf)
- Deployment & API Reference: [DEPLOYMENT_AND_HANDOVER.md](./DEPLOYMENT_AND_HANDOVER.md)
- Research & EDA Summary: [RESEARCH_AND_EDA_SUMMARY.md](./RESEARCH_AND_EDA_SUMMARY.md)
