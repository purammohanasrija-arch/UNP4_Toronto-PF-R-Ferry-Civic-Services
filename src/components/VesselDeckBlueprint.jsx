import { Accessibility, Bike, Sun, Users } from "lucide-react";
const ZONE_META = {
  "upper-deck": {
    title: "Upper Open-Air Sun Deck",
    subtitle: "360\xB0 skyline & Lake Ontario views \xB7 Bench seating",
    capacityShare: 0.48,
    feature: "Open canopy \xB7 Stroller parking at mid-stairs"
  },
  "main-saloon": {
    title: "Main Accessible Saloon",
    subtitle: "Step-free boarding \xB7 Heated indoor cabin \xB7 Washrooms",
    capacityShare: 0.42,
    feature: "Priority wheelchair & mobility bays at bow ramp"
  },
  "bicycle-bay": {
    title: "Stern Bicycle & Cargo Bay",
    subtitle: "Dedicated wheel racks \xB7 Roll-on stern gangway",
    capacityShare: 0.1,
    feature: "Supports standard, cargo & adaptive bicycles"
  }
};
const VesselDeckBlueprint = ({
  schedule,
  selectedZone,
  onSelectZone
}) => {
  if (!schedule) return null;
  const totalCap = Math.max(1, schedule.capacity);
  const overallRatio = Math.min(1, schedule.bookedCount / totalCap);
  const zoneInfo = ZONE_META[selectedZone];
  const getZoneLoadPct = (zone) => {
    const variance = zone === "upper-deck" ? 1.08 : zone === "main-saloon" ? 0.96 : 0.72;
    return Math.min(100, Math.round(overallRatio * variance * 100));
  };
  return <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Interactive Vessel Deck Blueprint — {schedule.vesselName}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Click a vessel zone to inspect live deck occupancy and choose your preferred boarding area.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          {schedule.bookedCount} / {schedule.capacity} booked
        </span>
      </div>

      {
    /* Architectural Ferry Cross-Section SVG */
  }
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
        <svg
    viewBox="0 0 640 165"
    className="w-full h-auto block select-none"
    role="img"
    aria-label={`Interactive deck cross-section for ${schedule.vesselName}`}
  >
          {
    /* Waterline */
  }
          <path
    d="M 10 144 Q 160 138, 320 144 T 630 144"
    fill="none"
    className="stroke-sky-400/60 dark:stroke-sky-600/60"
    strokeWidth="2"
  />

          {
    /* Lower Hull */
  }
          <path
    d="M 48 122 L 580 122 L 605 140 L 38 140 Z"
    className="fill-slate-800 dark:fill-slate-700"
  />

          {
    /* Main Saloon (Step-Free Lower Deck) */
  }
          <g
    onClick={() => onSelectZone("main-saloon")}
    className="cursor-pointer"
  >
            <rect
    x="56"
    y="72"
    width="386"
    height="48"
    rx="4"
    className={`transition-colors ${selectedZone === "main-saloon" ? "fill-sky-100 dark:fill-sky-900/70 stroke-sky-700 dark:stroke-sky-300" : "fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600 hover:fill-sky-50 dark:hover:fill-slate-700"}`}
    strokeWidth={selectedZone === "main-saloon" ? 2.5 : 1.5}
  />
            <rect
    x="60"
    y="113"
    width={Math.round(378 * getZoneLoadPct("main-saloon") / 100)}
    height="4"
    rx="2"
    className="fill-sky-600 dark:fill-sky-400 transition-all duration-500"
  />
            <text
    x="72"
    y="93"
    className="fill-slate-900 dark:fill-white text-[11px] font-semibold"
  >
              Main Accessible Saloon ({getZoneLoadPct("main-saloon")}% full)
            </text>
            <text
    x="72"
    y="108"
    className="fill-slate-500 dark:fill-slate-300 text-[9.5px]"
  >
              Step-Free Bow Ramp · Heated Cabin · Washrooms
            </text>
          </g>

          {
    /* Stern Bicycle & Cargo Bay */
  }
          <g
    onClick={() => onSelectZone("bicycle-bay")}
    className="cursor-pointer"
  >
            <rect
    x="448"
    y="72"
    width="134"
    height="48"
    rx="4"
    className={`transition-colors ${selectedZone === "bicycle-bay" ? "fill-emerald-100 dark:fill-emerald-900/70 stroke-emerald-700 dark:stroke-emerald-300" : "fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600 hover:fill-emerald-50 dark:hover:fill-slate-700"}`}
    strokeWidth={selectedZone === "bicycle-bay" ? 2.5 : 1.5}
  />
            <rect
    x="452"
    y="113"
    width={Math.round(126 * getZoneLoadPct("bicycle-bay") / 100)}
    height="4"
    rx="2"
    className="fill-emerald-600 dark:fill-emerald-400 transition-all duration-500"
  />
            <text
    x="460"
    y="93"
    className="fill-slate-900 dark:fill-white text-[10.5px] font-semibold"
  >
              Bike Bay ({getZoneLoadPct("bicycle-bay")}%)
            </text>
            <text
    x="460"
    y="108"
    className="fill-slate-500 dark:fill-slate-300 text-[9px]"
  >
              Stern Gangway
            </text>
          </g>

          {
    /* Upper Open-Air Sun Deck */
  }
          <g
    onClick={() => onSelectZone("upper-deck")}
    className="cursor-pointer"
  >
            <rect
    x="92"
    y="26"
    width="430"
    height="40"
    rx="4"
    className={`transition-colors ${selectedZone === "upper-deck" ? "fill-amber-100 dark:fill-amber-900/60 stroke-amber-600 dark:stroke-amber-300" : "fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600 hover:fill-amber-50 dark:hover:fill-slate-700"}`}
    strokeWidth={selectedZone === "upper-deck" ? 2.5 : 1.5}
  />
            <rect
    x="96"
    y="59"
    width={Math.round(422 * getZoneLoadPct("upper-deck") / 100)}
    height="4"
    rx="2"
    className="fill-amber-600 dark:fill-amber-400 transition-all duration-500"
  />
            <text
    x="108"
    y="45"
    className="fill-slate-900 dark:fill-white text-[11px] font-semibold"
  >
              Upper Open-Air Sun Deck ({getZoneLoadPct("upper-deck")}% full)
            </text>
            <text
    x="108"
    y="56"
    className="fill-slate-500 dark:fill-slate-300 text-[9px]"
  >
              Skyline Observation · Outdoor Bench Seating
            </text>
          </g>

          {
    /* Bridge / Wheelhouse */
  }
          <rect
    x="278"
    y="8"
    width="64"
    height="18"
    rx="3"
    className="fill-slate-700 dark:fill-slate-600"
  />
          <text
    x="310"
    y="20"
    textAnchor="middle"
    className="fill-white text-[8.5px] font-mono"
  >
            BRIDGE
          </text>
        </svg>
      </div>

      {
    /* Zone Detail & Quick Selector */
  }
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            {selectedZone === "upper-deck" ? <Sun className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" /> : selectedZone === "main-saloon" ? <Accessibility className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" /> : <Bike className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />}
            <span>{zoneInfo.title}</span>
          </div>
          <div className="text-slate-600 dark:text-slate-300">
            {zoneInfo.subtitle} · {zoneInfo.feature}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {["main-saloon", "upper-deck", "bicycle-bay"].map((z) => <button
    key={z}
    type="button"
    onClick={() => onSelectZone(z)}
    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${selectedZone === z ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
              {z === "main-saloon" ? "Main Saloon" : z === "upper-deck" ? "Upper Deck" : "Bike Bay"}
            </button>)}
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          Selected boarding preference: <strong className="text-slate-800 dark:text-slate-200">{zoneInfo.title}</strong>
        </span>
      </div>
    </div>;
};
export {
  VesselDeckBlueprint
};
