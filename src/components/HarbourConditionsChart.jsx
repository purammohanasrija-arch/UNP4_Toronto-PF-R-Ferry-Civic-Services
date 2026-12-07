import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Eye,
  ShieldCheck,
  Thermometer,
  Waves,
  Wind
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
const LiveEdgeDot = ({ cx, cy, index, total, color, pulse }) => {
  if (cx === void 0 || cy === void 0 || index !== total - 1) {
    return null;
  }
  return <g>
      {pulse && <circle
    cx={cx}
    cy={cy}
    r={8}
    fill={color}
    fillOpacity={0.25}
    className="live-pulse"
  />}
      <circle cx={cx} cy={cy} r={4} fill={color} stroke="#ffffff" strokeWidth={1.5} />
    </g>;
};
const HarbourTooltip = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const stabilityClass = pt.stabilityLabel === "Advisory" ? "text-red-700 dark:text-red-300" : pt.stabilityLabel === "Breezy" ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300";
  return <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-md text-xs space-y-1">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-1">
        <span className="font-mono font-semibold text-slate-900 dark:text-white">{label}</span>
        <span className={`font-semibold ${stabilityClass}`}>{pt.stabilityLabel}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-sky-600 inline-block" aria-hidden="true" />
          Wind Speed
        </span>
        <span className="font-mono font-semibold tabular-nums">{pt.windKnots.toFixed(1)} kts</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-teal-600 inline-block" aria-hidden="true" />
          Wave Height
        </span>
        <span className="font-mono font-semibold tabular-nums">{pt.waveHeightM.toFixed(2)} m</span>
      </div>
    </div>;
};
const HarbourConditionsChart = ({
  harbour,
  isDark,
  wsConnected,
  serverTime,
  onToggleGust
}) => {
  const [metricView, setMetricView] = useState("both");
  const [windowView, setWindowView] = useState("24h");
  const prevSampleRef = useRef({
    wind: harbour.windKnots,
    wave: harbour.waveHeightM
  });
  const [deltas, setDeltas] = useState({ wind: 0, wave: 0 });
  useEffect(() => {
    const dw = Number((harbour.windKnots - prevSampleRef.current.wind).toFixed(1));
    const dh = Number((harbour.waveHeightM - prevSampleRef.current.wave).toFixed(2));
    if (dw !== 0 || dh !== 0) {
      setDeltas({ wind: dw, wave: dh });
      prevSampleRef.current = { wind: harbour.windKnots, wave: harbour.waveHeightM };
    }
  }, [harbour.windKnots, harbour.waveHeightM]);
  const history24h = useMemo(() => {
    if (harbour.history24h && harbour.history24h.length > 0) {
      return harbour.history24h;
    }
    return [
      {
        hourLabel: "Now",
        windKnots: harbour.windKnots,
        waveHeightM: harbour.waveHeightM,
        stabilityLabel: harbour.windKnots > 25 ? "Advisory" : harbour.windKnots >= 15 ? "Breezy" : "Optimal"
      }
    ];
  }, [harbour.history24h, harbour.windKnots, harbour.waveHeightM]);
  const liveStreamData = useMemo(() => {
    if (harbour.liveStream && harbour.liveStream.length > 0) {
      return harbour.liveStream;
    }
    return history24h.slice(-12);
  }, [harbour.liveStream, history24h]);
  const chartData = useMemo(() => {
    if (windowView === "live") return liveStreamData;
    if (windowView === "6h") return history24h.slice(-6);
    return history24h;
  }, [history24h, liveStreamData, windowView]);
  const stats = useMemo(() => {
    const peakWind = Math.max(...chartData.map((d) => d.windKnots));
    const peakWave = Math.max(...chartData.map((d) => d.waveHeightM));
    const stableHours = chartData.filter((d) => d.windKnots <= 25).length;
    const stabilityPct = Math.round(stableHours / Math.max(1, chartData.length) * 100);
    return { peakWind, peakWave, stabilityPct };
  }, [chartData]);
  const severeWind = harbour.windKnots > 25;
  const isStreaming = wsConnected && !harbour.simulationPaused;
  const gridColor = isDark ? "#334155" : "#e2e8f0";
  const tickColor = isDark ? "#94a3b8" : "#64748b";
  const showWind = metricView === "both" || metricView === "wind";
  const showWave = metricView === "both" || metricView === "wave";
  const formattedClock = useMemo(() => {
    if (!serverTime) return "Syncing";
    return new Date(serverTime).toLocaleTimeString([], {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }, [serverTime]);
  return <section
    aria-label="Harbour Conditions and 24-Hour Service Stability"
    className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden"
  >
      {
    /* Header & Interactive Chart Controls */
  }
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Harbour Conditions &amp; 24-Hour Crossing Stability
            </h2>
            <span
    className={`inline-flex items-center gap-1 text-xs font-semibold ${severeWind ? "text-red-700 dark:text-red-300 severe-weather-pulse" : "text-emerald-700 dark:text-emerald-300"}`}
  >
              {severeWind ? <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" /> : <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>
                {severeWind ? "Wind Advisory (>25 kts)" : `${stats.stabilityPct}% Stable Service Window`}
              </span>
            </span>
            <span
    className={`inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums ${isStreaming ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}
  >
              <Activity
    className={`w-3.5 h-3.5 ${isStreaming ? "live-pulse" : ""}`}
    aria-hidden="true"
  />
              <span>
                {harbour.simulationPaused ? "Feed Paused" : wsConnected ? `Live \xB7 ${formattedClock}` : "Reconnecting"}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Real-time Lake Ontario wind speed (kts) and wave height (m) against the 25-knot ferry advisory threshold.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
    role="group"
    aria-label="Chart metric filter"
    className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
            {[
    { id: "both", label: "Wind & Waves" },
    { id: "wind", label: "Wind (kts)" },
    { id: "wave", label: "Waves (m)" }
  ].map((opt) => <button
    key={opt.id}
    type="button"
    onClick={() => setMetricView(opt.id)}
    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${metricView === opt.id ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                {opt.label}
              </button>)}
          </div>

          <div
    role="group"
    aria-label="Chart time window"
    className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
            {[
    { id: "24h", label: "24h" },
    { id: "6h", label: "6h" },
    { id: "live", label: "Live 1s" }
  ].map((win) => <button
    key={win.id}
    type="button"
    onClick={() => setWindowView(win.id)}
    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${windowView === win.id ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                {win.label}
              </button>)}
          </div>

          {onToggleGust && <button
    type="button"
    onClick={onToggleGust}
    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${severeWind ? "border-red-400 bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-200" : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
  >
              {severeWind ? "Clear Gust" : "Test Wind Gust"}
            </button>}
        </div>
      </div>

      {
    /* Live Marine Readings + Recharts Trend Mini-Chart */
  }
      <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
        <div className="lg:col-span-4 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-4">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Wind className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>Current Wind</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span
    className={`text-lg font-mono font-bold tabular-nums ${severeWind ? "text-red-700 dark:text-red-300" : "text-slate-900 dark:text-white"}`}
  >
                {harbour.windKnots.toFixed(1)} kts
              </span>
              {deltas.wind !== 0 && <span
    className={`text-[10px] font-mono tabular-nums ${deltas.wind > 0 ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}`}
  >
                  {deltas.wind > 0 ? `+${deltas.wind.toFixed(1)}` : deltas.wind.toFixed(1)}
                </span>}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {harbour.windDirection} · Peak {stats.peakWind.toFixed(1)} kts
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Waves className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>Wave Height</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {harbour.waveHeightM.toFixed(2)} m
              </span>
              {deltas.wave !== 0 && <span
    className={`text-[10px] font-mono tabular-nums ${deltas.wave > 0 ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"}`}
  >
                  {deltas.wave > 0 ? `+${deltas.wave.toFixed(2)}` : deltas.wave.toFixed(2)}
                </span>}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Peak {stats.peakWave.toFixed(2)} m ({windowView === "live" ? "Live" : windowView})
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Visibility</span>
            </div>
            <div className="mt-0.5 text-sm font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {harbour.visibilityKm} km
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Thermometer className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Lake Surface</span>
            </div>
            <div className="mt-0.5 text-sm font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {harbour.waterTempC}°C
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 p-4 sm:px-5 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-4">
              {showWind && <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <span className="w-2.5 h-0.5 bg-sky-600 inline-block" aria-hidden="true" />
                  <span>Wind Speed (kts)</span>
                </span>}
              {showWave && <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <span className="w-2.5 h-0.5 bg-teal-600 inline-block" aria-hidden="true" />
                  <span>Wave Height (m)</span>
                </span>}
              {showWind && <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400">
                  <span
    className="w-2.5 h-0 border-t border-dashed border-red-600 dark:border-red-400 inline-block"
    aria-hidden="true"
  />
                  <span>25 kt Advisory</span>
                </span>}
            </div>
            <span className="font-mono text-[10px]">
              {windowView === "live" ? "1s rolling buoy stream" : "Hover chart \xB7 switch to Live 1s for rolling stream"}
            </span>
          </div>

          <div className="w-full h-[185px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="harbourWindFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
    dataKey="hourLabel"
    tick={{ fill: tickColor, fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
    tickLine={false}
    axisLine={{ stroke: gridColor }}
    minTickGap={22}
  />
                {showWind && <YAxis
    yAxisId="wind"
    domain={[0, (max) => Math.max(30, Math.ceil(max + 4))]}
    tick={{ fill: tickColor, fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
    tickLine={false}
    axisLine={false}
    unit="kt"
  />}
                {showWave && <YAxis
    yAxisId="wave"
    orientation={showWind ? "right" : "left"}
    domain={[0, (max) => Number(Math.max(1.4, max + 0.2).toFixed(1))]}
    tick={{ fill: tickColor, fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
    tickLine={false}
    axisLine={false}
    unit="m"
  />}
                <Tooltip content={<HarbourTooltip />} />
                {showWind && <ReferenceLine
    yAxisId="wind"
    y={25}
    stroke="#dc2626"
    strokeDasharray="4 4"
    strokeWidth={1.2}
  />}
                {showWind && <Area
    yAxisId="wind"
    type="monotone"
    dataKey="windKnots"
    name="Wind Speed (kts)"
    stroke="#0284c7"
    strokeWidth={2}
    fill="url(#harbourWindFill)"
    dot={(dotProps) => <LiveEdgeDot
      key={`wind-dot-${dotProps.index ?? 0}`}
      cx={dotProps.cx}
      cy={dotProps.cy}
      index={dotProps.index}
      total={chartData.length}
      color="#0284c7"
      pulse={isStreaming}
    />}
    activeDot={{ r: 4, fill: "#0284c7" }}
    isAnimationActive={false}
  />}
                {showWave && <Line
    yAxisId="wave"
    type="monotone"
    dataKey="waveHeightM"
    name="Wave Height (m)"
    stroke="#0d9488"
    strokeWidth={2.2}
    dot={(dotProps) => <LiveEdgeDot
      key={`wave-dot-${dotProps.index ?? 0}`}
      cx={dotProps.cx}
      cy={dotProps.cy}
      index={dotProps.index}
      total={chartData.length}
      color="#0d9488"
      pulse={isStreaming}
    />}
    activeDot={{ r: 4, fill: "#0d9488" }}
    isAnimationActive={false}
  />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>;
};
export {
  HarbourConditionsChart
};
