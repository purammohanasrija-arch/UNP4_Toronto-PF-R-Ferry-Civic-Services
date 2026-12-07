import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  Compass,
  Contrast,
  FileCheck2,
  Globe,
  Menu,
  MessageSquare,
  Search,
  Ship,
  Trees,
  Waves,
  Wind,
  Wrench,
  X
} from "lucide-react";
import { LANGUAGE_LABELS, TRANSLATIONS } from "./i18n";
import { FerryTransitView, renderStatusLabel } from "./components/FerryTransitView";
import { ParksProgramsView } from "./components/ParksProgramsView";
import { EventsSupportView } from "./components/EventsSupportView";
import { OperationsPortalView } from "./components/OperationsPortalView";
import { HarbourMap } from "./components/HarbourMap";
import { HarbourConditionsChart } from "./components/HarbourConditionsChart";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { API_BASE_URL, apiFetch, apiUrl, wsUrl } from "./lib/api";
const CACHED_STATE_KEY = "pfr_cached_state_v1";
function App() {
  const [activeTab, setActiveTab] = useState("home");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState("en");
  const [highContrast, setHighContrast] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [state, setState] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selectedBookingScheduleId, setSelectedBookingScheduleId] = useState(null);
  const [homeMapRouteId, setHomeMapRouteId] = useState("all");
  const [homeMapVesselId, setHomeMapVesselId] = useState(null);
  const [plannerRouteId, setPlannerRouteId] = useState("centre-island");
  const [plannerPax, setPlannerPax] = useState(2);
  const [authToken, setAuthToken] = useState(null);
  const [staffSession, setStaffSession] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const t = TRANSLATIONS[lang];
  const reconnectTimerRef = useRef(null);
  const analyticsSessionIdRef = useRef("");
  const sessionStartMsRef = useRef(Date.now());
  if (!analyticsSessionIdRef.current) {
    analyticsSessionIdRef.current = `sess-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;
  }
  const sendAnalyticsEvent = useCallback(
    (eventType, tab) => {
      const payload = JSON.stringify({
        sessionId: analyticsSessionIdRef.current,
        eventType,
        tab,
        isMobile: typeof window !== "undefined" ? window.innerWidth < 768 : false,
        durationMs: Date.now() - sessionStartMsRef.current
      });
      if (!API_BASE_URL && eventType === "heartbeat" && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon(apiUrl("/api/analytics/event"), blob);
        return;
      }
      apiFetch("/api/analytics/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: eventType === "heartbeat"
      }).catch(() => {
      });
    },
    []
  );
  useEffect(() => {
    sendAnalyticsEvent("pageview", activeTab);
  }, [activeTab, sendAnalyticsEvent]);
  useEffect(() => {
    const interval = window.setInterval(() => {
      sendAnalyticsEvent("heartbeat", activeTab);
    }, 15e3);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        sendAnalyticsEvent("heartbeat", activeTab);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeTab, sendAnalyticsEvent]);
  useEffect(() => {
    if (highContrast) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [highContrast]);
  const fetchState = useCallback(async () => {
    try {
      const res = await apiFetch("/api/state");
      if (!res.ok) throw new Error("Failed to load municipal state");
      const data = await res.json();
      setState(data);
      setLoadError(null);
      try {
        localStorage.setItem(CACHED_STATE_KEY, JSON.stringify(data));
      } catch {
      }
    } catch {
      try {
        const cached = localStorage.getItem(CACHED_STATE_KEY);
        if (cached) {
          setState(JSON.parse(cached));
          setLoadError(null);
          return;
        }
      } catch {
      }
      setLoadError("Unable to reach Toronto PF&R live service. Retrying...");
    }
  }, []);
  useEffect(() => {
    fetchState();
    let ws = null;
    let disposed = false;
    function connect() {
      if (disposed) return;
      ws = new WebSocket(wsUrl("/ws"));
      ws.onopen = () => {
        setWsConnected(true);
        setLoadError(null);
      };
      ws.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload.type === "state:sync" && payload.data) {
            setState(payload.data);
            setLoadError(null);
          } else if (payload.type === "telemetry:tick" && payload.data) {
            const tick = payload.data;
            setLoadError(null);
            setState(
              (prev) => prev ? {
                ...prev,
                vessels: tick.vessels,
                harbour: tick.harbour,
                recentEvents: tick.recentEvents,
                serverTime: tick.serverTime
              } : prev
            );
          } else {
            fetchState();
          }
        } catch {
        }
      };
      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
    }
    connect();
    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      ws?.close();
    };
  }, [fetchState]);
  async function handleHarbourControl(action, speed) {
    try {
      const res = await apiFetch("/api/harbour/controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, speed })
      });
      if (res.ok) {
        const snapshot = await res.json();
        setState(snapshot);
      }
    } catch {
    }
  }
  async function handleGlobalSearch(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    sendAnalyticsEvent("interaction", activeTab);
    setSearching(true);
    try {
      const res = await apiFetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setSearchResults(data);
    } catch {
      setSearchResults(null);
    } finally {
      setSearching(false);
    }
  }
  function navigateTo(tab, bookingScheduleId) {
    sendAnalyticsEvent("interaction", tab);
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setSearchResults(null);
    if (bookingScheduleId) {
      setSelectedBookingScheduleId(bookingScheduleId);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const nextDeparture = state?.schedules.find(
    (s) => s.status === "Boarding" || s.status === "On Time"
  );
  const totalOpenSeats = state ? state.schedules.filter((s) => s.status !== "Cancelled" && s.status !== "Departed").reduce((acc, s) => acc + Math.max(0, s.capacity - s.bookedCount), 0) : 0;
  const activeAlertsCount = state ? state.alerts.filter((a) => a.active).length : 0;
  const plannerDeparture = state?.schedules.find(
    (s) => s.routeId === plannerRouteId && s.direction === "To Island" && s.status !== "Cancelled" && s.status !== "Departed" && s.capacity - s.bookedCount >= plannerPax
  );
  const plannerVessel = state?.vessels.find((v) => v.id === plannerDeparture?.vesselId);
  return <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <a
    href="#main-content"
    className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-sky-700 focus:text-white focus:rounded-md focus:text-sm focus:font-semibold"
  >
        {t.skipToContent}
      </a>

      {
    /* Top Bar Contract: 3 zones separated by gap-8 */
  }
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
    type="button"
    onClick={() => navigateTo("home")}
    className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
  >
            {t.brand}
          </button>

          <nav
    aria-label="Primary navigation"
    className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
  >
            {[
    { id: "home", label: t.navHome },
    { id: "ferry", label: t.navFerry },
    { id: "parks", label: t.navParks },
    { id: "programs", label: t.navPrograms },
    { id: "events", label: t.navEventsSupport },
    { id: "operations", label: t.navOperations }
  ].map((item) => <button
    key={item.id}
    type="button"
    onClick={() => navigateTo(item.id)}
    className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${activeTab === item.id ? "border-sky-700 dark:border-sky-400 text-slate-900 dark:text-white font-semibold" : "border-transparent hover:text-slate-900 dark:hover:text-white"}`}
  >
                {item.label}
              </button>)}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {state && state.harbour.windKnots > 25 && <button
    type="button"
    onClick={() => navigateTo("ferry")}
    title={`Harbour winds at ${state.harbour.windKnots} kts \u2014 potential ferry disruptions`}
    aria-label={`Severe Weather warning: harbour winds at ${state.harbour.windKnots} knots, potential ferry disruptions. Click to view ferry alerts.`}
    className="severe-weather-pulse px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/80 border border-red-400 dark:border-red-600 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
  >
                <AlertTriangle
    className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0"
    aria-hidden="true"
  />
                <span>Severe Weather</span>
              </button>}

            <button
    type="button"
    onClick={() => navigateTo("ferry")}
    className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
              {t.navBookCta}
            </button>

            <button
    type="button"
    aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
    aria-expanded={mobileMenuOpen}
    onClick={() => setMobileMenuOpen((v) => !v)}
    className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
  >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && <nav
    aria-label="Mobile navigation"
    className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1"
  >
            {[
    { id: "home", label: t.navHome },
    { id: "ferry", label: t.navFerry },
    { id: "parks", label: t.navParks },
    { id: "programs", label: t.navPrograms },
    { id: "events", label: t.navEventsSupport },
    { id: "operations", label: t.navOperations }
  ].map((item) => <button
    key={item.id}
    type="button"
    onClick={() => navigateTo(item.id)}
    className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${activeTab === item.id ? "bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 font-semibold" : "text-slate-700 dark:text-slate-200"}`}
  >
                {item.label}
              </button>)}
          </nav>}
      </header>

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {
    /* Global Search + Accessibility + Multilingual + Live Sync Bar */
  }
        <section
    aria-label="Search and accessibility controls"
    className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800"
  >
          <form onSubmit={handleGlobalSearch} className="flex-1 max-w-2xl flex gap-2">
            <label htmlFor="global-search" className="sr-only">
              {t.searchPlaceholder}
            </label>
            <div className="relative flex-1 min-w-0">
              <Search
    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
    aria-hidden="true"
  />
              <input
    id="global-search"
    type="search"
    value={searchQuery}
    onChange={(e) => {
      setSearchQuery(e.target.value);
      if (!e.target.value.trim()) setSearchResults(null);
    }}
    placeholder={t.searchPlaceholder}
    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
  />
            </div>
            <button
    type="submit"
    disabled={searching}
    className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
  >
              {t.searchButton}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Globe className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <label htmlFor="language-select" className="sr-only">
                Language
              </label>
              <select
    id="language-select"
    value={lang}
    onChange={(e) => setLang(e.target.value)}
    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white cursor-pointer"
  >
                {Object.keys(LANGUAGE_LABELS).map((code) => <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>)}
              </select>
            </div>

            <button
    type="button"
    onClick={() => setHighContrast((prev) => !prev)}
    aria-pressed={highContrast}
    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
  >
              <Contrast className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{highContrast ? t.standardContrastLabel : t.highContrastLabel}</span>
            </button>

            <PWAInstallButton />

            <span
    className={`inline-flex items-center gap-1.5 text-xs font-mono whitespace-nowrap ${wsConnected ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}
  >
              <span
    aria-hidden="true"
    className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-600 dark:bg-emerald-400 live-pulse" : "bg-amber-600 dark:bg-amber-400"}`}
  />
              <span className={wsConnected ? "live-pulse" : ""}>
                {wsConnected ? "Live Stream Active" : "Stream Reconnecting"}
              </span>
            </span>
          </div>

          {searchResults && <div className="absolute left-0 right-0 top-full mt-2 z-30 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Search results for &ldquo;{searchQuery}&rdquo;
                </span>
                <button
    type="button"
    onClick={() => setSearchResults(null)}
    className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">
                    Ferry Routes &amp; Departures ({searchResults.routes.length + searchResults.schedules.length})
                  </div>
                  {searchResults.routes.map((r) => <button
    key={r.id}
    type="button"
    onClick={() => navigateTo("ferry")}
    className="block w-full text-left py-1 text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                      {r.name} · {r.pier}
                    </button>)}
                  {searchResults.schedules.slice(0, 4).map((s) => <button
    key={s.id}
    type="button"
    onClick={() => navigateTo("ferry", s.id)}
    className="block w-full text-left py-1 text-slate-800 dark:text-slate-200 hover:underline cursor-pointer"
  >
                      {s.departureTime} · {s.vesselName} ({s.status})
                    </button>)}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">
                    Parks &amp; Trails ({searchResults.parks.length})
                  </div>
                  {searchResults.parks.map((p) => <button
    key={p.id}
    type="button"
    onClick={() => navigateTo("parks")}
    className="block w-full text-left py-1 text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                      {p.name} ({p.trailStatus})
                    </button>)}
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">
                    Programs &amp; Alerts ({searchResults.programs.length + searchResults.alerts.length})
                  </div>
                  {searchResults.programs.map((pr) => <button
    key={pr.id}
    type="button"
    onClick={() => navigateTo("programs")}
    className="block w-full text-left py-1 text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                      {pr.title}
                    </button>)}
                  {searchResults.alerts.map((al) => <button
    key={al.id}
    type="button"
    onClick={() => navigateTo("ferry")}
    className="block w-full text-left py-1 text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
  >
                      Alert: {al.title}
                    </button>)}
                </div>
              </div>
            </div>}
        </section>

        {loadError && <div
    role="alert"
    className="p-4 rounded-xl border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/50 text-sm text-red-800 dark:text-red-200"
  >
            {loadError}
          </div>}

        {!state ? <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading Toronto PF&amp;R live schedules and municipal services...
          </div> : activeTab === "home" ? <div className="space-y-10">
            {
    /* Hero Split */
  }
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5 py-2">
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                  {t.heroEyebrow}
                </div>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
                  {t.heroTitle}
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  {t.heroSubtitle}
                </p>

                {
    /* Interactive Quick Island Trip Planner */
  }
                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Interactive Island Trip Planner</span>
                    <span className="font-mono text-sky-700 dark:text-sky-300">
                      ${(9.11 * plannerPax).toFixed(2)} CAD est.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-6">
                      <label
    htmlFor="planner-dest"
    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
  >
                        Island Destination
                      </label>
                      <select
    id="planner-dest"
    value={plannerRouteId}
    onChange={(e) => setPlannerRouteId(e.target.value)}
    className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                        {state.routes.map((r) => <option key={r.id} value={r.id}>
                            {r.name} ({r.crossingMinutes} min)
                          </option>)}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label
    htmlFor="planner-pax"
    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
  >
                        Pax
                      </label>
                      <input
    id="planner-pax"
    type="number"
    min={1}
    max={20}
    value={plannerPax}
    onChange={(e) => setPlannerPax(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
    className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                    </div>
                    <div className="sm:col-span-4">
                      <button
    type="button"
    onClick={() => navigateTo("ferry", plannerDeparture?.id)}
    className="w-full py-2 px-3 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
  >
                        {plannerDeparture ? `Book ${plannerDeparture.estimatedTime}` : "View Departures"}
                      </button>
                    </div>
                  </div>
                  {plannerDeparture && <div className="text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Next: <strong className="text-slate-900 dark:text-white">{plannerDeparture.vesselName}</strong> at{" "}
                        <span className="font-mono">{plannerDeparture.gate}</span>
                      </span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-300">
                        {plannerDeparture.capacity - plannerDeparture.bookedCount} seats open
                        {plannerVessel?.status === "Active" ? ` \xB7 ${plannerVessel.etaMinutes}m to dock` : ""}
                      </span>
                    </div>}
                </div>
              </div>

              <div className="lg:col-span-6 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-200 dark:bg-slate-800 relative min-h-[280px]">
                <img
    src="/src/assets/images/hero_toronto_ferry_1796401279233.jpg"
    alt="Toronto Island municipal passenger ferry crossing Lake Ontario toward island parkland with downtown skyline"
    referrerPolicy="no-referrer"
    className="w-full h-full lg:h-full object-cover"
  />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-white">
                    Jack Layton Ferry Terminal · Serving Centre Island, Ward&apos;s Island &amp; Hanlan&apos;s Point
                  </p>
                  <span className="text-[11px] font-mono text-sky-200 inline-flex items-center gap-2">
                    <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                    {state.harbour.windKnots} kts · <Waves className="w-3.5 h-3.5" aria-hidden="true" />
                    {state.harbour.waveHeightM} m
                  </span>
                </div>
              </div>
            </section>

            {
    /* Full-Width 4-Column Live KPI Strip */
  }
            <section
    aria-label="Live service summary"
    className="grid grid-cols-2 lg:grid-cols-4 gap-4"
  >
              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Next Island Departure</div>
                <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1">
                  {nextDeparture ? nextDeparture.estimatedTime : "\u2014"}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                  {nextDeparture ? `${nextDeparture.vesselName} \xB7 ${nextDeparture.gate}` : "No active sailings"}
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Open Crossing Seats</div>
                <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1">
                  {totalOpenSeats.toLocaleString()}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Capacity-verified today
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Active Fleet Vessels</div>
                <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1">
                  {state.vessels.filter((v) => v.status === "Active").length} / {state.vessels.length}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Streaming live radar
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Active Service Alerts</div>
                <div className="text-2xl font-mono font-bold text-amber-700 dark:text-amber-300 mt-1">
                  {activeAlertsCount}
                </div>
                <button
    type="button"
    onClick={() => navigateTo("ferry")}
    className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline mt-1 cursor-pointer"
  >
                  Inspect advisories
                </button>
              </div>
            </section>

            {
    /* Harbour Conditions & 24h Crossing Stability Mini-Chart */
  }
            <HarbourConditionsChart
    harbour={state.harbour}
    isDark={highContrast}
    wsConnected={wsConnected}
    serverTime={state.serverTime}
    onToggleGust={() => handleHarbourControl("weather_gust")}
  />

            {
    /* Live Interactive Harbour Radar right on Home */
  }
            <section aria-label="Live Toronto Harbour Fleet Map">
              <HarbourMap
    routes={state.routes}
    vessels={state.vessels}
    harbour={state.harbour}
    recentEvents={state.recentEvents}
    selectedRouteId={homeMapRouteId}
    onSelectRoute={setHomeMapRouteId}
    selectedVesselId={homeMapVesselId}
    onSelectVessel={setHomeMapVesselId}
    onHarbourControl={handleHarbourControl}
  />
            </section>

            {
    /* Clear Service Categorization Grid */
  }
            <section className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                  Unified Civic Services Directory
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  Direct paths for citizens, island visitors, marine mechanics, and municipal leadership.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[
    {
      title: "Ferry Schedules & Ticketing",
      desc: "Live departures, interactive harbour map, and capacity-verified QR boarding passes.",
      cta: "Open Ferry Hub",
      tab: "ferry",
      Icon: Ship
    },
    {
      title: "Parks, Beaches & Trails",
      desc: "Check accessible trail openings, TTC transit access, and seasonal park advisories across 12 sites.",
      cta: "Explore Parks",
      tab: "parks",
      Icon: Trees
    },
    {
      title: "Recreation Programs",
      desc: "Browse waterfront, forestry, and sports sessions with multi-program batch registration.",
      cta: "Browse Programs",
      tab: "programs",
      Icon: Compass
    },
    {
      title: "Park Permits & Bookings",
      desc: "Apply for picnic shelters, athletic fields, and community event permits with live tracking.",
      cta: "Apply for Permit",
      tab: "programs",
      Icon: FileCheck2
    },
    {
      title: "Events, Notices & 311 Support",
      desc: "View seasonal waterfront announcements and submit direct 311 & terminal accessibility inquiries.",
      cta: "Events & 311 Desk",
      tab: "events",
      Icon: MessageSquare
    },
    {
      title: "Operations, Mechanic & Management",
      desc: "Staff schedule dispatch, mechanic request acceptance, and ridership & web engagement KPIs.",
      cta: "Staff Sign In",
      tab: "operations",
      Icon: Wrench
    }
  ].map((card) => <div
    key={card.title}
    className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-col justify-between gap-4"
  >
                    <div className="space-y-2.5">
                      <card.Icon
    className="w-6 h-6 text-sky-700 dark:text-sky-400"
    aria-hidden="true"
  />
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {card.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                    <button
    type="button"
    onClick={() => navigateTo(card.tab)}
    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                      <span>{card.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>)}
              </div>
            </section>

            {
    /* Live Departures Preview Table */
  }
            <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Anchor className="w-4 h-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    <span>Upcoming Crossings from Jack Layton Terminal</span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Real-time departure times and seat availability updated directly by harbour operations.
                  </p>
                </div>
                <button
    type="button"
    onClick={() => navigateTo("ferry")}
    className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
  >
                  <span>Full Schedule &amp; Ticketing</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4">Departure</th>
                      <th className="py-3 px-4">Route</th>
                      <th className="py-3 px-4">Vessel</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Seats Remaining</th>
                      <th className="py-3 px-4 text-right">Reserve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                    {state.schedules.slice(0, 5).map((sch) => {
    const rName = state.routes.find((r) => r.id === sch.routeId)?.name || sch.routeId;
    const rem = Math.max(0, sch.capacity - sch.bookedCount);
    const { label, textClass, Icon } = renderStatusLabel(sch.status, t);
    return <tr key={sch.id}>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                            {sch.estimatedTime} · {sch.gate}
                          </td>
                          <td className="py-3 px-4 text-slate-800 dark:text-slate-100">
                            {rName} ({sch.direction})
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {sch.vesselName}
                          </td>
                          <td className="py-3 px-4">
                            <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${textClass} ${sch.status === "Boarding" || sch.status === "On Time" ? "live-pulse" : ""}`}
    >
                              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{label}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-900 dark:text-white">
                            {rem} / {sch.capacity}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
      type="button"
      onClick={() => navigateTo("ferry", sch.id)}
      className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
    >
                              Book
                            </button>
                          </td>
                        </tr>;
  })}
                  </tbody>
                </table>
              </div>
            </section>
          </div> : activeTab === "ferry" ? <FerryTransitView
    t={t}
    routes={state.routes}
    vessels={state.vessels}
    schedules={state.schedules}
    alerts={state.alerts}
    harbour={state.harbour}
    recentEvents={state.recentEvents}
    onHarbourControl={handleHarbourControl}
    initialBookingScheduleId={selectedBookingScheduleId}
    onBookingCreated={() => fetchState()}
    onBookingCancelled={() => fetchState()}
  /> : activeTab === "parks" ? <ParksProgramsView
    t={t}
    mode="parks"
    parks={state.parks}
    programs={state.programs}
    permits={state.permits}
    newsEvents={state.newsEvents}
    onRefreshState={fetchState}
    onOpenFerry={() => navigateTo("ferry")}
    onOpenEventsSupport={() => navigateTo("events")}
  /> : activeTab === "programs" ? <ParksProgramsView
    t={t}
    mode="programs"
    parks={state.parks}
    programs={state.programs}
    permits={state.permits}
    newsEvents={state.newsEvents}
    onRefreshState={fetchState}
    onOpenEventsSupport={() => navigateTo("events")}
  /> : activeTab === "events" ? <EventsSupportView
    t={t}
    newsEvents={state.newsEvents}
    onRefreshState={fetchState}
    onNavigateFerry={() => navigateTo("ferry")}
    onNavigateParks={() => navigateTo("parks")}
  /> : <OperationsPortalView
    t={t}
    routes={state.routes}
    vessels={state.vessels}
    schedules={state.schedules}
    alerts={state.alerts}
    maintenanceRequests={state.maintenanceRequests}
    permits={state.permits}
    authToken={authToken}
    staffSession={staffSession}
    onAuthenticated={(token, session) => {
      setAuthToken(token);
      setStaffSession(session);
    }}
    onSignOut={() => {
      setAuthToken(null);
      setStaffSession(null);
    }}
    onRefreshState={fetchState}
  />}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">{t.footerAgency}</div>
            <div className="mt-0.5">{t.footerAccessibility}</div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
    type="button"
    onClick={() => navigateTo("ferry")}
    className="hover:underline cursor-pointer"
  >
              {t.navFerry}
            </button>
            <button
    type="button"
    onClick={() => navigateTo("parks")}
    className="hover:underline cursor-pointer"
  >
              {t.navParks}
            </button>
            <button
    type="button"
    onClick={() => navigateTo("programs")}
    className="hover:underline cursor-pointer"
  >
              {t.navPrograms}
            </button>
            <button
    type="button"
    onClick={() => navigateTo("events")}
    className="hover:underline cursor-pointer"
  >
              {t.navEventsSupport}
            </button>
            <button
    type="button"
    onClick={() => navigateTo("operations")}
    className="hover:underline cursor-pointer"
  >
              {t.navOperations}
            </button>
          </div>
        </div>
      </footer>

      <OfflineIndicator />
    </div>;
}
export {
  App as default
};
