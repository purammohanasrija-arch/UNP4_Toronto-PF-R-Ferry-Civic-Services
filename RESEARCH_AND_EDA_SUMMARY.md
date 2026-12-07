# Toronto PF&R Redesign — Research, EDA & Architecture Summary

## 1. Problem Analysis & Legacy Limitations
Citizens, tourists, and municipal staff interacting with legacy Parks, Forestry & Recreation (PF&R) digital channels encountered four primary friction points:
1. **Information Fragmentation**: Ferry schedules, park trail advisories, recreation registration, and permit requests required navigating disconnected pages.
2. **Lack of Real-Time Maritime Visibility**: Static ferry timetables lacked live vessel locations, wind/wave stability indicators, capacity remaining per crossing, or dynamic weather warnings.
3. **Mobile & Accessibility Gaps**: High-density tables and ungrouped controls degraded usability on smartphones and lacked consistent high-contrast, reduced-motion, and multilingual support.
4. **Operational Silos**: Dispatchers, marine mechanics, and senior management lacked a shared real-time surface to coordinate delays, accept vessel work orders, and monitor engagement KPIs.

---

## 2. Exploratory Insights & Design Decisions
| Challenge Area | Exploratory Finding | Implemented Solution |
| :--- | :--- | :--- |
| **Navigation & Discovery** | Citizens primarily arrive for 4 tasks: catching a ferry, checking parks/trails, registering for programs/permits, or reading notices/311 help. | Consolidated top-level IA (`Home`, `Ferry`, `Parks`, `Programs`, `Events & 311`, `Operations`) paired with unified Global Search (`/api/search`). |
| **Peak Ferry Overcrowding** | Walk-up surges cause berth uncertainty when seats remaining are unknown. | Enforced server-side capacity limits (`409` on overbooking), live seat bars, vessel deck zone blueprints, and QR gate check-in. |
| **Harbour Weather Uncertainty** | Crossing stability depends heavily on Lake Ontario wind speed (>25 kts triggers advisories). | Added interactive Recharts 24h & 1s live wind/wave chart with a 25-knot threshold line and an automatic pulsating **Severe Weather** header alert. |
| **Multi-Program Friction** | Families often register for multiple seasonal clinics across Waterfront and Forestry categories. | Added **Multi-Enroll** batch tray (`POST /api/programs/enroll-batch`) to enroll across multiple programs in a single transaction. |
| **Mobile Field Access** | Visitors check ferry times and QR passes directly on piers with intermittent cell reception. | Implemented PWA installability, offline caching (`vite-plugin-pwa`), and offline connectivity indicator. |

---

## 3. KPI Measurement Framework
The Senior Management console (`Operations -> Management`) unifies **Maritime Operational KPIs** with **Digital Experience Engagement KPIs**:
- **Operational KPIs**: Fleet Seat Utilization %, On-Time Performance %, Open Mechanic Work Orders, Pending Park Permits, and Per-Route Ridership CSV export.
- **Web Engagement KPIs (Tracked Live)**:
  - **Website Bounce Rate (%)**: Share of single-view sessions without interactive engagement.
  - **Average Session Duration**: Mean active dwell time per visitor session.
  - **Mobile Usage Percentage (%)**: Share of sessions originating from mobile/narrow viewports.
  - **Ferry Information Page Visits**: Direct traffic volume into `Ferry & Transit`.
  - **Search Success Rate (%)**: Percentage of global search queries returning relevant results.

---

## 4. Accessibility & Government Standards Alignment
- **AODA & WCAG 2.1 AA Controls**: Skip-to-main-content link, visible `3px` keyboard focus outlines, semantic landmarks (`header`, `main`, `nav`, `footer`), `prefers-reduced-motion` support, and one-click High Contrast mode.
- **Multilingual Coverage**: Interface localization across `English`, `Français`, `Español`, and `中文`.
- **Role-Based Security**: Scrypt-hashed staff passcodes, timing-safe comparison, HMAC-SHA256 Bearer tokens, and strict server-side role authorization (`staff`, `mechanic`, `management`).
