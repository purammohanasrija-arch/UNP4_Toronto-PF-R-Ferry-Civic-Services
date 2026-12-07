import { useState } from "react";
import {
  Anchor,
  Bike,
  Accessibility,
  Bell,
  Clock,
  Compass,
  Moon,
  Navigation,
  Pause,
  Play,
  Ship,
  Sun,
  Sunset,
  Waves,
  Wind,
  Zap
} from "lucide-react";
const ISLAND_LANDMARKS = [
  {
    id: "gibraltar-lighthouse",
    name: "Gibraltar Point Lighthouse",
    x: 162,
    y: 300,
    nearestDock: "Hanlan's Point Dock",
    walkMinutes: 18,
    summary: "Built in 1808, Toronto\u2019s oldest surviving stone lighthouse overlooks the western sand dunes and Lake Ontario."
  },
  {
    id: "centreville-pier",
    name: "Centreville & Pier Beach",
    x: 406,
    y: 290,
    nearestDock: "Centre Island Dock",
    walkMinutes: 6,
    summary: "Accessible lakeside promenade leading to Franklin Children\u2019s Garden, picnic pavilions, and Blue Flag swimming beaches."
  },
  {
    id: "wards-cottages",
    name: "Ward's Island Cottages & Gap",
    x: 598,
    y: 266,
    nearestDock: "Ward's Island Dock",
    walkMinutes: 5,
    summary: "Historic pedestrian-only cottage community and eastern harbour boardwalk overlooking the Eastern Channel."
  }
];
const ROUTE_PATHS = {
  "hanlans-point": {
    start: [382, 74],
    ctrl: [240, 145],
    end: [148, 222],
    color: "#0369a1",
    labelPos: [182, 128],
    labelAnchor: "middle"
  },
  "centre-island": {
    start: [406, 74],
    ctrl: [406, 158],
    end: [406, 244],
    color: "#0f766e",
    labelPos: [352, 162],
    labelAnchor: "end"
  },
  "wards-island": {
    start: [430, 74],
    ctrl: [545, 142],
    end: [622, 224],
    color: "#1d4ed8",
    labelPos: [586, 124],
    labelAnchor: "start"
  }
};
function pointOnQuadBezier(p0, p1, p2, t) {
  const u = 1 - t;
  const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
  const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
  return [x, y];
}
function tangentAngleDeg(p0, p1, p2, t, reverse) {
  const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  return reverse ? angle + 180 : angle;
}
function chimeVesselBell() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const strike = (delay) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(784, ctx.currentTime + delay);
      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(1568, ctx.currentTime + delay);
      gain.gain.setValueAtTime(1e-3, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(8e-4, ctx.currentTime + delay + 0.75);
      osc.connect(gain);
      overtone.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      overtone.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.8);
      overtone.stop(ctx.currentTime + delay + 0.8);
    };
    strike(0);
    strike(0.24);
  } catch {
  }
}
const HarbourMap = ({
  routes,
  vessels,
  harbour,
  recentEvents,
  selectedRouteId,
  onSelectRoute,
  selectedVesselId,
  onSelectVessel,
  onHarbourControl
}) => {
  const [atmosphere, setAtmosphere] = useState("daylight");
  const [selectedLandmarkId, setSelectedLandmarkId] = useState(null);
  const activeRoute = selectedRouteId === "all" ? routes[0] : routes.find((r) => r.id === selectedRouteId) || routes[0];
  const activeVessel = vessels.find((v) => v.id === selectedVesselId) || null;
  const activeLandmark = ISLAND_LANDMARKS.find((l) => l.id === selectedLandmarkId) || null;
  const trilliumDeployed = vessels.find((v) => v.id === "trillium")?.status === "Active";
  const severeWind = harbour.windKnots > 25;
  const canvasToneClass = atmosphere === "night" ? "bg-slate-950 text-slate-100" : atmosphere === "golden" ? "bg-amber-50/80 dark:bg-slate-950" : "bg-sky-50/70 dark:bg-slate-950";
  return <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
      {
    /* Map Header, Atmosphere Mode & Route Tabs */
  }
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Toronto Inner Harbour &amp; Live Fleet Radar
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Click any vessel, terminal, or island landmark. Switch harbour lighting or test live wind gusts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {
    /* Harbour Atmosphere Mode Switcher */
  }
          <div
    role="group"
    aria-label="Harbour sky and lighting mode"
    className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
            {[
    { id: "daylight", label: "Day", Icon: Sun },
    { id: "golden", label: "Sunset", Icon: Sunset },
    { id: "night", label: "Night", Icon: Moon }
  ].map(({ id, label, Icon }) => <button
    key={id}
    type="button"
    onClick={() => setAtmosphere(id)}
    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer ${atmosphere === id ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>)}
          </div>

          {
    /* Route Filter Tabs */
  }
          <div
    role="group"
    aria-label="Filter map route"
    className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
            <button
    type="button"
    onClick={() => onSelectRoute("all")}
    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${selectedRouteId === "all" ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
              All Routes
            </button>
            {routes.map((route) => <button
    key={route.id}
    type="button"
    onClick={() => onSelectRoute(route.id)}
    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${selectedRouteId === route.id ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                {route.name.replace(" Ferry", "")}
              </button>)}
          </div>
        </div>
      </div>

      {
    /* Interactive Harbour Telemetry & Scenario Controls Bar */
  }
      <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-700 dark:text-slate-200">
          <span
    className={`inline-flex items-center gap-1.5 font-mono ${severeWind ? "text-red-700 dark:text-red-300 font-semibold" : ""}`}
  >
            <Wind
    className={`w-3.5 h-3.5 ${severeWind ? "text-red-600 dark:text-red-400" : "text-sky-700 dark:text-sky-400"}`}
    aria-hidden="true"
  />
            <span>
              Wind {harbour.windKnots} kts {harbour.windDirection}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Waves className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <span>Waves {harbour.waveHeightM} m</span>
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400">
            Visibility {harbour.visibilityKm} km · Lake {harbour.waterTempC}°C
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
    type="button"
    onClick={() => onHarbourControl("toggle_pause")}
    className="px-2.5 py-1.5 font-medium rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
  >
            {harbour.simulationPaused ? <>
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Resume Live</span>
              </> : <>
                <Pause className="w-3 h-3" aria-hidden="true" />
                <span>Pause Feed</span>
              </>}
          </button>

          <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden">
            {[1, 2, 5].map((spd) => <button
    key={spd}
    type="button"
    onClick={() => onHarbourControl("set_speed", spd)}
    className={`px-2 py-1.5 font-mono text-[11px] cursor-pointer transition-colors ${harbour.simulationSpeed === spd ? "bg-sky-700 text-white font-semibold" : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
  >
                {spd}x
              </button>)}
          </div>

          <button
    type="button"
    onClick={() => onHarbourControl("dispatch_standby")}
    className={`px-2.5 py-1.5 font-medium rounded-md border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${trilliumDeployed ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200" : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
  >
            <Ship className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{trilliumDeployed ? "Recall MV Trillium" : "Deploy MV Trillium"}</span>
          </button>

          <button
    type="button"
    onClick={() => onHarbourControl("peak_surge")}
    className="px-2.5 py-1.5 font-medium rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
  >
            <Zap className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>Simulate Boarding Surge</span>
          </button>

          <button
    type="button"
    onClick={() => onHarbourControl("weather_gust")}
    className={`px-2.5 py-1.5 font-medium rounded-md border transition-colors cursor-pointer ${severeWind ? "border-red-400 bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-200" : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
  >
            {severeWind ? "Clear Wind Gust" : "Toggle Wind Gust"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {
    /* Live SVG Harbour Radar */
  }
        <div
    className={`lg:col-span-8 p-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3 transition-colors duration-300 ${canvasToneClass}`}
  >
          <svg
    viewBox="0 0 760 360"
    className="w-full h-auto block select-none"
    role="img"
    aria-label="Live Toronto Harbour map with moving ferry markers, weather conditions, and clickable island landmarks"
  >
            <defs>
              <radialGradient id="lighthouseBeam" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="goldenWater" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.25" />
              </linearGradient>
            </defs>

            {atmosphere === "golden" && <rect x="0" y="0" width="760" height="360" fill="url(#goldenWater)" />}

            {
    /* Dynamic Water / Severe Weather Wave Crests */
  }
            <path
    d="M0 120 Q 190 112, 380 124 T 760 118"
    fill="none"
    stroke="currentColor"
    className={severeWind ? "text-red-400/50 dark:text-red-400/40" : atmosphere === "night" ? "text-slate-800" : "text-sky-200/80 dark:text-slate-800"}
    strokeWidth={severeWind ? "2" : "1"}
    strokeDasharray={severeWind ? "10 6" : void 0}
  />
            <path
    d="M0 190 Q 220 200, 440 185 T 760 195"
    fill="none"
    stroke="currentColor"
    className={severeWind ? "text-red-400/50 dark:text-red-400/40" : atmosphere === "night" ? "text-slate-800" : "text-sky-200/80 dark:text-slate-800"}
    strokeWidth={severeWind ? "2" : "1"}
    strokeDasharray={severeWind ? "12 8" : void 0}
  />
            {severeWind && <g className="live-pulse">
                <path
    d="M 54 148 L 116 140 M 495 162 L 560 154 M 275 178 L 340 170"
    stroke="#dc2626"
    strokeWidth="1.6"
    strokeLinecap="round"
    opacity="0.65"
  />
              </g>}

            {
    /* Mainland Queens Quay Shoreline */
  }
            <path
    d="M 0 0 L 760 0 L 760 66 Q 580 72, 420 74 Q 240 74, 0 64 Z"
    className={atmosphere === "night" ? "fill-slate-900 stroke-slate-700" : "fill-slate-200 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700"}
    strokeWidth="1.5"
  />
            {
    /* East Layover / Standby Berth Marker */
  }
            <line
    x1="676"
    y1="67"
    x2="676"
    y2="104"
    className={atmosphere === "night" ? "stroke-slate-700" : "stroke-slate-400/70 dark:stroke-slate-600"}
    strokeWidth="1.5"
    strokeDasharray="3 3"
  />
            <circle cx="676" cy="67" r="3" className="fill-amber-600 dark:fill-amber-400" />
            <text
    x="676"
    y="56"
    textAnchor="middle"
    className={atmosphere === "night" ? "fill-slate-400 text-[9px] font-mono" : "fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"}
  >
              Standby Slip
            </text>
            {severeWind && <text
    x="738"
    y="28"
    textAnchor="end"
    className="fill-red-600 dark:fill-red-300 text-[10px] font-mono font-semibold live-pulse"
  >
                HIGH WIND ADVISORY ({harbour.windKnots} KTS)
              </text>}
            {
    /* Minimalist CN Tower Waterfront Silhouette */
  }
            <g transform="translate(294, 10)">
              <line
    x1="8"
    y1="0"
    x2="8"
    y2="34"
    className={atmosphere === "night" ? "stroke-sky-400" : "stroke-slate-500 dark:stroke-slate-400"}
    strokeWidth="2"
  />
              <ellipse
    cx="8"
    cy="14"
    rx="5"
    ry="2.5"
    className={atmosphere === "night" ? "fill-sky-300" : "fill-slate-600 dark:fill-slate-300"}
  />
              {atmosphere === "night" && <circle cx="8" cy="1" r="2.2" className="fill-red-400 live-pulse" />}
            </g>
            <text
    x="20"
    y="26"
    className={atmosphere === "night" ? "fill-slate-100 text-[11.5px] font-semibold" : "fill-slate-700 dark:fill-slate-200 text-[11.5px] font-semibold"}
  >
              Toronto Waterfront — Queens Quay W
            </text>
            <text
    x="20"
    y="43"
    className={atmosphere === "night" ? "fill-slate-400 text-[10px] font-mono" : "fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"}
  >
              Billy Bishop Tunnel (W) · Sugar Beach (E)
            </text>

            {
    /* Toronto Islands Archipelago */
  }
            <path
    d="M 65 258 Q 105 215, 160 220 Q 210 226, 242 260 Q 290 250, 345 245 Q 395 236, 440 248 Q 515 262, 575 238 Q 620 218, 668 232 Q 690 245, 655 278 Q 570 302, 470 304 Q 365 308, 250 326 Q 170 338, 118 320 Q 74 295, 65 258 Z"
    className={atmosphere === "night" ? "fill-emerald-950/90 stroke-emerald-600/70" : "fill-emerald-100 dark:fill-emerald-950/60 stroke-emerald-600/50 dark:stroke-emerald-600"}
    strokeWidth="1.5"
  />
            {
    /* Inner Island Lagoons */
  }
            <path
    d="M 215 282 Q 285 268, 340 284 Q 300 302, 235 298 Z"
    className={atmosphere === "night" ? "fill-slate-950 stroke-emerald-700/40" : "fill-sky-100 dark:fill-slate-900 stroke-emerald-500/30"}
    strokeWidth="1"
  />
            <path
    d="M 455 276 Q 520 264, 575 278 Q 535 294, 468 288 Z"
    className={atmosphere === "night" ? "fill-slate-950 stroke-emerald-700/40" : "fill-sky-100 dark:fill-slate-900 stroke-emerald-500/30"}
    strokeWidth="1"
  />

            {
    /* Gibraltar Lighthouse Beacon Glow in Night / Sunset Mode */
  }
            {(atmosphere === "night" || atmosphere === "golden") && <circle
    cx="162"
    cy="300"
    r="34"
    fill="url(#lighthouseBeam)"
    className="live-pulse pointer-events-none"
  />}

            {
    /* Marine Route Paths */
  }
            {routes.map((route) => {
    const geom = ROUTE_PATHS[route.id];
    const isSelected = selectedRouteId === "all" || selectedRouteId === route.id;
    const d = `M ${geom.start[0]} ${geom.start[1]} Q ${geom.ctrl[0]} ${geom.ctrl[1]}, ${geom.end[0]} ${geom.end[1]}`;
    return <g
      key={route.id}
      onClick={() => onSelectRoute(route.id)}
      className="cursor-pointer"
    >
                  <path
      d={d}
      fill="none"
      stroke={atmosphere === "night" ? "#38bdf8" : geom.color}
      strokeWidth={isSelected ? 3 : 1.5}
      strokeDasharray="6 5"
      opacity={isSelected ? 0.85 : 0.25}
    />
                  <text
      x={geom.labelPos[0]}
      y={geom.labelPos[1]}
      textAnchor={geom.labelAnchor}
      paintOrder="stroke"
      strokeWidth="4"
      stroke={atmosphere === "night" ? "#020617" : atmosphere === "golden" ? "#fffbeb" : "#f0f9ff"}
      className={atmosphere === "night" ? "fill-slate-200 text-[11px] font-medium" : "fill-slate-700 dark:fill-slate-200 text-[11px] font-medium"}
      opacity={isSelected ? 1 : 0.4}
    >
                    {route.crossingMinutes} min · {route.distanceKm} km
                  </text>
                </g>;
  })}

            {
    /* Jack Layton Terminal Node & Pier Slips */
  }
            <g>
              <line
    x1="382"
    y1="44"
    x2="382"
    y2="74"
    className={atmosphere === "night" ? "stroke-slate-600" : "stroke-slate-400 dark:stroke-slate-600"}
    strokeWidth="2"
  />
              <line
    x1="406"
    y1="44"
    x2="406"
    y2="74"
    className={atmosphere === "night" ? "stroke-slate-600" : "stroke-slate-400 dark:stroke-slate-600"}
    strokeWidth="2"
  />
              <line
    x1="430"
    y1="44"
    x2="430"
    y2="74"
    className={atmosphere === "night" ? "stroke-slate-600" : "stroke-slate-400 dark:stroke-slate-600"}
    strokeWidth="2"
  />
              <circle cx="382" cy="74" r="3.5" className="fill-sky-700 dark:fill-sky-300" />
              <circle cx="406" cy="74" r="3.5" className="fill-teal-700 dark:fill-teal-300" />
              <circle cx="430" cy="74" r="3.5" className="fill-blue-700 dark:fill-blue-300" />
              <rect
    x="336"
    y="16"
    width="140"
    height="28"
    rx="6"
    className={atmosphere === "night" ? "fill-sky-400" : "fill-slate-900 dark:fill-white"}
  />
              <text
    x="406"
    y="34"
    textAnchor="middle"
    className={atmosphere === "night" ? "fill-slate-950 text-[11px] font-semibold" : "fill-white dark:fill-slate-900 text-[11px] font-semibold"}
  >
                Jack Layton Terminal
              </text>
            </g>

            {
    /* Island Terminal Nodes */
  }
            {[
    { id: "hanlans-point", x: 148, y: 222, label: "Hanlan's Point", lx: 148, ly: 245 },
    { id: "centre-island", x: 406, y: 244, label: "Centre Island", lx: 406, ly: 268 },
    { id: "wards-island", x: 622, y: 224, label: "Ward's Island", lx: 622, ly: 248 }
  ].map((node) => {
    const active = selectedRouteId === "all" || selectedRouteId === node.id;
    return <g
      key={node.id}
      onClick={() => onSelectRoute(node.id)}
      className="cursor-pointer"
      opacity={active ? 1 : 0.45}
    >
                  <circle
      cx={node.x}
      cy={node.y}
      r="7"
      className={atmosphere === "night" ? "fill-slate-900 stroke-sky-300" : "fill-white dark:fill-slate-900 stroke-slate-900 dark:stroke-white"}
      strokeWidth="2.5"
    />
                  <text
      x={node.lx}
      y={node.ly}
      textAnchor="middle"
      className={atmosphere === "night" ? "fill-slate-100 text-[12px] font-semibold" : "fill-slate-900 dark:fill-white text-[12px] font-semibold"}
    >
                    {node.label}
                  </text>
                </g>;
  })}

            {
    /* Clickable Island Landmarks */
  }
            {ISLAND_LANDMARKS.map((lm) => {
    const isSelected = selectedLandmarkId === lm.id;
    return <g
      key={lm.id}
      transform={`translate(${lm.x}, ${lm.y})`}
      onClick={() => {
        onSelectVessel(null);
        setSelectedLandmarkId(isSelected ? null : lm.id);
      }}
      className="cursor-pointer"
    >
                  <polygon
      points="0,-7 6,4 -6,4"
      className={isSelected ? "fill-amber-500 stroke-white" : "fill-amber-600/85 dark:fill-amber-400 stroke-white dark:stroke-slate-950"}
      strokeWidth="1.2"
    />
                  <text
      x="0"
      y="15"
      textAnchor="middle"
      className={atmosphere === "night" ? "fill-amber-200 text-[9.5px] font-medium" : "fill-emerald-950 dark:fill-emerald-200 text-[9.5px] font-medium"}
    >
                    {lm.name.split(" ")[0]}
                  </text>
                </g>;
  })}

            {
    /* Live Moving Vessels & East Standby Berth */
  }
            {vessels.map((vessel) => {
    const geom = ROUTE_PATHS[vessel.assignedRouteId];
    const visible = selectedRouteId === "all" || selectedRouteId === vessel.assignedRouteId;
    const isDockedOrStandby = vessel.status === "Docked" || vessel.status === "Standby" || vessel.status === "Maintenance";
    const standbySlot = vessels.filter(
      (v) => v.status === "Docked" || v.status === "Standby" || v.status === "Maintenance"
    ).findIndex((v) => v.id === vessel.id);
    const clampedProgress = 0.14 + Math.max(0, Math.min(1, vessel.routeProgress)) * 0.72;
    const [vx, vy] = isDockedOrStandby ? [676 - Math.max(0, standbySlot) * 44, 104] : pointOnQuadBezier(geom.start, geom.ctrl, geom.end, clampedProgress);
    const headingDeg = isDockedOrStandby ? 0 : tangentAngleDeg(
      geom.start,
      geom.ctrl,
      geom.end,
      clampedProgress,
      vessel.heading === "Northbound"
    );
    const isSelected = selectedVesselId === vessel.id;
    const fillClass = vessel.status === "Maintenance" ? "fill-red-600" : vessel.status === "Standby" ? "fill-amber-600" : "fill-sky-700 dark:fill-sky-400";
    return <g
      key={vessel.id}
      style={{
        transform: `translate(${vx}px, ${vy}px)`,
        transition: "transform 850ms linear"
      }}
      onClick={() => {
        setSelectedLandmarkId(null);
        onSelectVessel(isSelected ? null : vessel.id);
      }}
      className="cursor-pointer"
      opacity={visible ? 1 : 0.25}
    >
                  {isSelected && <circle
      cx="0"
      cy="0"
      r="18"
      fill="none"
      className="stroke-sky-600 dark:stroke-sky-300"
      strokeWidth="2"
    />}
                  {vessel.status === "Active" && <g transform={`rotate(${headingDeg})`}>
                      <polygon
      points="16,0 8,-5 8,5"
      className={atmosphere === "night" ? "fill-sky-300" : "fill-sky-700 dark:fill-sky-300"}
    />
                    </g>}
                  {vessel.status === "Active" && !harbour.simulationPaused && <circle
      cx="0"
      cy="0"
      r="14"
      fill="none"
      className="stroke-sky-500/60 dark:stroke-sky-300/60 live-pulse"
      strokeWidth="1.5"
    />}
                  <circle
      cx="0"
      cy="0"
      r="11"
      className={`${fillClass} stroke-white dark:stroke-slate-950`}
      strokeWidth="2"
    />
                  <text
      x="0"
      y="3.5"
      textAnchor="middle"
      className="fill-white dark:fill-slate-950 text-[9px] font-mono font-semibold"
    >
                    {vessel.name.replace("MV ", "").slice(0, 2).toUpperCase()}
                  </text>
                  <text
      x="0"
      y="-15"
      textAnchor="middle"
      paintOrder="stroke"
      strokeWidth="3.5"
      stroke={atmosphere === "night" ? "#020617" : atmosphere === "golden" ? "#fffbeb" : "#f0f9ff"}
      className={atmosphere === "night" ? "fill-slate-100 text-[9px] font-medium" : "fill-slate-800 dark:fill-slate-100 text-[9px] font-medium"}
    >
                    {vessel.name.replace("MV ", "")}
                  </text>
                </g>;
  })}
          </svg>

          {
    /* Real-Time Harbour Event Stream */
  }
          <div
    className={`border-t pt-2.5 flex flex-col gap-1 ${atmosphere === "night" ? "border-slate-800" : "border-sky-200/70 dark:border-slate-800"}`}
  >
            <div
    className={`text-[11px] font-semibold ${atmosphere === "night" ? "text-slate-300" : "text-slate-600 dark:text-slate-300"}`}
  >
              Live Harbour Event Feed
            </div>
            <div className="space-y-1 max-h-20 overflow-y-auto">
              {recentEvents.slice(0, 3).map((evt) => <div
    key={evt.id}
    className={`text-[11px] flex items-center justify-between gap-3 ${atmosphere === "night" ? "text-slate-200" : "text-slate-700 dark:text-slate-300"}`}
  >
                  <span className="truncate">{evt.message}</span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                    {new Date(evt.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  })}
                  </span>
                </div>)}
            </div>
          </div>
        </div>

        {
    /* Route, Landmark & Live Vessel Detail Inspector */
  }
        <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4">
          {activeVessel ? <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {activeVessel.registration} · {activeVessel.status}
                </span>
                <button
    type="button"
    onClick={() => onSelectVessel(null)}
    className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                  Show route info
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {activeVessel.name}
                </h4>
                <button
    type="button"
    onClick={chimeVesselBell}
    className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
    title="Sound vessel brass departure bell"
  >
                  <Bell className="w-3 h-3" aria-hidden="true" />
                  <span>Ship Bell</span>
                </button>
              </div>
              <dl className="divide-y divide-slate-200 dark:divide-slate-700 text-sm">
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-600 dark:text-slate-300">Speed &amp; Heading</dt>
                  <dd className="font-mono font-medium text-slate-900 dark:text-white">
                    {activeVessel.speedKnots.toFixed(1)} kts · {activeVessel.heading}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-600 dark:text-slate-300">ETA to Dock</dt>
                  <dd className="font-mono font-medium text-slate-900 dark:text-white">
                    {activeVessel.status === "Active" ? `${activeVessel.etaMinutes} min (${Math.round(
    activeVessel.routeProgress * 100
  )}%)` : "Docked"}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-600 dark:text-slate-300">Passengers On Board</dt>
                  <dd className="font-mono font-medium text-slate-900 dark:text-white">
                    {activeVessel.passengersOnBoard} / {activeVessel.capacity}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-600 dark:text-slate-300">Last Inspection</dt>
                  <dd className="font-mono text-slate-900 dark:text-white">
                    {activeVessel.lastInspectionDate}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeVessel.accessibilityNote}
              </p>
            </div> : activeLandmark ? <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Island Landmark</span>
                </span>
                <button
    type="button"
    onClick={() => setSelectedLandmarkId(null)}
    className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                  Show route info
                </button>
              </div>
              <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                {activeLandmark.name}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeLandmark.summary}
              </p>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                <div>
                  Nearest Terminal: <strong>{activeLandmark.nearestDock}</strong>
                </div>
                <div className="font-mono text-slate-500 dark:text-slate-400">
                  Approx. {activeLandmark.walkMinutes} min walk along paved trail
                </div>
              </div>
            </div> : <div className="space-y-3">
              <div className="text-xs font-medium text-sky-700 dark:text-sky-300">
                {activeRoute.pier} · {activeRoute.crossingMinutes} min crossing
              </div>
              <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                {activeRoute.name}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {activeRoute.originTerminal} → {activeRoute.destinationTerminal}
              </p>
              <div className="space-y-2 pt-1 text-sm text-slate-700 dark:text-slate-200">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>{activeRoute.frequencySummary}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Accessibility className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>Step-free accessible ramps &amp; priority seating</span>
                </div>
                <div className="flex items-center gap-2">
                  <Bike className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>
                    Bicycles permitted{activeRoute.vehicleFerry ? " \xB7 Municipal vehicle deck" : ""}
                  </span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Island Destinations
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeRoute.highlights.join(" \xB7 ")}
                </div>
              </div>
            </div>}

          {
    /* Live Fleet Telemetry Selector */
  }
          <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Live Vessel Telemetry</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {vessels.map((v) => <button
    key={v.id}
    type="button"
    onClick={() => {
      setSelectedLandmarkId(null);
      onSelectVessel(v.id);
    }}
    className={`flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md border text-left transition-colors cursor-pointer ${selectedVesselId === v.id ? "border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-slate-900 dark:text-white" : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"}`}
  >
                  <span className="font-medium flex items-center gap-1.5 truncate">
                    <Anchor className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{v.name}</span>
                  </span>
                  <span
    className={`font-mono text-[11px] shrink-0 ml-2 ${v.status === "Active" && !harbour.simulationPaused ? "text-sky-700 dark:text-sky-300 font-semibold live-pulse" : "text-slate-500 dark:text-slate-400"}`}
  >
                    {v.status === "Active" ? `${v.speedKnots.toFixed(1)}kt \xB7 ${v.etaMinutes}m` : v.status}
                  </span>
                </button>)}
            </div>
          </div>
        </div>
      </div>
    </div>;
};
export {
  HarbourMap
};
