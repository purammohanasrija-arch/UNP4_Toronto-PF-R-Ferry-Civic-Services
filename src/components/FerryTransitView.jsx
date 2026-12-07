import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  QrCode,
  Search,
  Ticket,
  XCircle,
  Users
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { HarbourMap } from "./HarbourMap";
import { VesselDeckBlueprint } from "./VesselDeckBlueprint";
function renderStatusLabel(status, t) {
  switch (status) {
    case "Boarding":
      return {
        label: t.statusBoarding,
        textClass: "text-sky-700 dark:text-sky-300",
        Icon: CheckCircle2
      };
    case "On Time":
      return {
        label: t.statusOnTime,
        textClass: "text-emerald-700 dark:text-emerald-300",
        Icon: CheckCircle2
      };
    case "Delayed":
      return {
        label: t.statusDelayed,
        textClass: "text-amber-700 dark:text-amber-300",
        Icon: AlertTriangle
      };
    case "Cancelled":
      return {
        label: t.statusCancelled,
        textClass: "text-red-700 dark:text-red-300",
        Icon: XCircle
      };
    case "Departed":
      return {
        label: t.statusDeparted,
        textClass: "text-slate-600 dark:text-slate-400",
        Icon: Clock
      };
  }
}
const TicketQrMatrix = ({ code }) => {
  const seed = code.split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 13);
  const cells = [];
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 7; x++) {
      const isCorner = x < 2 && y < 2 || x > 4 && y < 2 || x < 2 && y > 4;
      const hash = (seed + x * 31 + y * 57) % 11 > 4;
      cells.push({ x, y, filled: isCorner || hash });
    }
  }
  return <svg
    viewBox="0 0 70 70"
    className="w-16 h-16 shrink-0 bg-white p-1.5 rounded-md border border-slate-200"
    aria-label={`Boarding QR code for ${code}`}
  >
      {cells.map(
    (c) => c.filled && <rect
      key={`${c.x}-${c.y}`}
      x={c.x * 10}
      y={c.y * 10}
      width="9"
      height="9"
      fill="#0f172a"
    />
  )}
    </svg>;
};
const FerryTransitView = ({
  t,
  routes,
  vessels,
  schedules,
  alerts,
  harbour,
  recentEvents,
  onHarbourControl,
  onBookingCreated,
  onBookingCancelled,
  initialBookingScheduleId
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState("all");
  const [directionFilter, setDirectionFilter] = useState("all");
  const [selectedVesselId, setSelectedVesselId] = useState(null);
  const [selectedDeckZone, setSelectedDeckZone] = useState("main-saloon");
  const bookableSchedules = schedules.filter(
    (s) => s.status !== "Cancelled" && s.status !== "Departed" && s.capacity - s.bookedCount > 0
  );
  const [selectedScheduleId, setSelectedScheduleId] = useState(
    initialBookingScheduleId || (bookableSchedules[0]?.id ?? "")
  );
  const [passengerName, setPassengerName] = useState("");
  const [email, setEmail] = useState("");
  const [passengerType, setPassengerType] = useState("Adult");
  const [passengerCount, setPassengerCount] = useState(1);
  const [bicycleCount, setBicycleCount] = useState(0);
  const [roundTrip, setRoundTrip] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState(null);
  const [issuedBooking, setIssuedBooking] = useState(null);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResults, setLookupResults] = useState(null);
  const [lookupError, setLookupError] = useState(null);
  const [busyBookingId, setBusyBookingId] = useState(null);
  const activeAlerts = alerts.filter(
    (a) => a.active && (selectedRouteId === "all" || a.routeId === "all" || a.routeId === selectedRouteId)
  );
  const filteredSchedules = schedules.filter((s) => {
    const matchRoute = selectedRouteId === "all" || s.routeId === selectedRouteId;
    const matchDir = directionFilter === "all" || s.direction === directionFilter;
    return matchRoute && matchDir;
  });
  const activeSchedule = schedules.find((s) => s.id === selectedScheduleId) || bookableSchedules[0] || schedules[0];
  const seatsRemaining = activeSchedule ? Math.max(0, activeSchedule.capacity - activeSchedule.bookedCount) : 0;
  const farePerPassenger = {
    Adult: 9.11,
    "Senior / Youth": 5.86,
    Child: 4.29,
    "Accessible Companion": 0
  };
  const estimatedTotal = (farePerPassenger[passengerType] * passengerCount).toFixed(2);
  async function handleBookSubmit(e) {
    e.preventDefault();
    if (!activeSchedule) return;
    setBookingError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduleId: activeSchedule.id,
          passengerName,
          email,
          passengerType,
          passengerCount,
          roundTrip,
          bicycleCount
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || "Could not complete reservation.");
        return;
      }
      setIssuedBooking(data.booking);
      setPassengerName("");
      onBookingCreated(data.booking);
    } catch {
      setBookingError("Network error while contacting Ferry Ticketing Service.");
    } finally {
      setSubmitting(false);
    }
  }
  async function runLookup(queryText) {
    setLookupError(null);
    const trimmed = queryText.trim();
    if (!trimmed) {
      setLookupError("Enter your ticket code (e.g. TOR-PFR-4812) or booking email.");
      return;
    }
    try {
      const res = await apiFetch(`/api/bookings?q=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      setLookupResults(data.bookings || []);
    } catch {
      setLookupError("Unable to retrieve booking records.");
    }
  }
  async function handleLookup(e) {
    e.preventDefault();
    await runLookup(lookupQuery);
  }
  async function handleCheckIn(booking) {
    setBusyBookingId(booking.id);
    setLookupError(null);
    try {
      const res = await apiFetch(`/api/bookings/${booking.id}/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketCode: booking.ticketCode })
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || "Unable to check in ticket.");
        return;
      }
      setLookupResults(
        (prev) => prev ? prev.map((b) => b.id === booking.id ? data.booking : b) : null
      );
      if (issuedBooking && issuedBooking.id === booking.id) {
        setIssuedBooking(data.booking);
      }
      onBookingCreated(data.booking);
    } catch {
      setLookupError("Network error during gate check-in.");
    } finally {
      setBusyBookingId(null);
    }
  }
  async function handleCancelTicket(booking) {
    setBusyBookingId(booking.id);
    setLookupError(null);
    try {
      const res = await apiFetch(`/api/bookings/${booking.id}/cancel`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketCode: booking.ticketCode })
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || "Unable to cancel ticket.");
        return;
      }
      setLookupResults(
        (prev) => prev ? prev.map((b) => b.id === booking.id ? data.booking : b) : null
      );
      if (issuedBooking && issuedBooking.id === booking.id) {
        setIssuedBooking(data.booking);
      }
      onBookingCancelled();
    } catch {
      setLookupError("Network error cancelling ticket.");
    } finally {
      setBusyBookingId(null);
    }
  }
  return <div className="space-y-8">
      {
    /* Active Alerts Section */
  }
      {activeAlerts.length > 0 && <section aria-label={t.alertsTitle} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {t.alertsTitle}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {activeAlerts.length} active
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activeAlerts.map((alert) => {
    const borderClass = alert.severity === "disruption" ? "border-red-300 dark:border-red-700 bg-red-50/60 dark:bg-red-950/40" : alert.severity === "delay" ? "border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/40" : "border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/40";
    const labelClass = alert.severity === "disruption" ? "text-red-800 dark:text-red-200" : alert.severity === "delay" ? "text-amber-800 dark:text-amber-200" : "text-sky-800 dark:text-sky-200";
    return <article
      key={alert.id}
      className={`border rounded-xl p-4 space-y-1.5 ${borderClass}`}
    >
                  <div className={`flex items-center gap-1.5 text-xs font-semibold ${labelClass}`}>
                    {alert.severity === "delay" || alert.severity === "disruption" ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    <span>
                      {alert.severity.charAt(0).toUpperCase() + alert.severity.slice(1)} ·{" "}
                      {alert.routeId === "all" ? "All Island Routes" : alert.routeId}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {alert.title}
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {alert.message}
                  </p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    {alert.createdBy}
                  </div>
                </article>;
  })}
          </div>
        </section>}

      {
    /* Interactive Harbour Route Map */
  }
      <section aria-label={t.interactiveMapTitle}>
        <HarbourMap
    routes={routes}
    vessels={vessels}
    harbour={harbour}
    recentEvents={recentEvents}
    selectedRouteId={selectedRouteId}
    onSelectRoute={setSelectedRouteId}
    selectedVesselId={selectedVesselId}
    onSelectVessel={setSelectedVesselId}
    onHarbourControl={onHarbourControl}
  />
      </section>

      {
    /* Live Departures Table + Deck Blueprint + Booking Engine Split */
  }
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <div className="xl:col-span-7 space-y-6">
          <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.liveDeparturesTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Synchronized in real time with terminal boarding gates and vessel capacities.
              </p>
            </div>
            <div
    role="group"
    aria-label="Direction filter"
    className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
              {["all", "To Island", "To Mainland"].map((dir) => <button
    key={dir}
    type="button"
    onClick={() => setDirectionFilter(dir)}
    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${directionFilter === dir ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                  {dir === "all" ? "All Directions" : dir}
                </button>)}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Route &amp; Vessel</th>
                  <th className="py-3 px-4">Gate</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Capacity</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {filteredSchedules.length === 0 ? <tr>
                    <td
    colSpan={6}
    className="py-8 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
  >
                      No ferry crossings match the selected route and direction filters.
                    </td>
                  </tr> : filteredSchedules.map((sch) => {
    const routeObj = routes.find((r) => r.id === sch.routeId);
    const remaining = Math.max(0, sch.capacity - sch.bookedCount);
    const pct = Math.min(100, Math.round(sch.bookedCount / sch.capacity * 100));
    const { label, textClass, Icon } = renderStatusLabel(sch.status, t);
    const isSelected = activeSchedule?.id === sch.id;
    const canBook = sch.status !== "Cancelled" && sch.status !== "Departed" && remaining > 0;
    return <tr
      key={sch.id}
      className={`transition-colors ${isSelected ? "bg-sky-50/70 dark:bg-sky-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}
    >
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {sch.estimatedTime}
                          </div>
                          {sch.delayMinutes > 0 && <div className="font-mono text-[11px] text-amber-700 dark:text-amber-300 line-through">
                              {sch.departureTime}
                            </div>}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {routeObj ? routeObj.name : sch.routeId}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {sch.direction} · {sch.vesselName}
                            {sch.isPeak ? " \xB7 Peak" : ""}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap font-mono text-xs text-slate-700 dark:text-slate-200">
                          {sch.gate}
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <div
      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${textClass} ${sch.status === "Boarding" || sch.status === "On Time" ? "live-pulse" : ""}`}
    >
                            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {label}
                              {sch.delayMinutes > 0 ? ` (+${sch.delayMinutes}m)` : ""}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="font-mono text-xs font-medium text-slate-900 dark:text-white">
                            {remaining > 0 ? `${remaining} ${t.seatsLeft}` : t.fullCapacity}
                          </div>
                          <div className="w-24 ml-auto h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mt-1.5">
                            <div
      className={`h-full transition-all duration-300 ${pct >= 90 ? "bg-red-600" : pct >= 70 ? "bg-amber-600" : "bg-sky-700 dark:bg-sky-400"}`}
      style={{ width: `${pct}%` }}
    />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <button
      type="button"
      disabled={!canBook}
      onClick={() => {
        setSelectedScheduleId(sch.id);
        setBookingError(null);
        setIssuedBooking(null);
      }}
      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${canBook ? "bg-sky-700 hover:bg-sky-800 text-white cursor-pointer" : "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"}`}
    >
                            {isSelected ? "Selected" : "Select"}
                          </button>
                        </td>
                      </tr>;
  })}
              </tbody>
            </table>
          </div>
          </div>

          <VesselDeckBlueprint
    schedule={activeSchedule}
    selectedZone={selectedDeckZone}
    onSelectZone={setSelectedDeckZone}
  />
        </div>

        {
    /* Capacity-Verified Booking & QR Boarding Pass Column */
  }
        <div id="ferry-booking-panel" className="xl:col-span-5 space-y-6">
          <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-5">
            <div className="border-b border-slate-200 dark:border-slate-700 pb-4">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.bookFerryTitle}
              </h2>
              {activeSchedule && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Selected: <strong className="text-slate-900 dark:text-white">{activeSchedule.vesselName}</strong> ·{" "}
                  {activeSchedule.estimatedTime} ({activeSchedule.direction}) ·{" "}
                  <span className="font-mono">{seatsRemaining} seats available</span> ·{" "}
                  <span>
                    Zone:{" "}
                    {selectedDeckZone === "main-saloon" ? "Main Saloon" : selectedDeckZone === "upper-deck" ? "Upper Deck" : "Bike Bay"}
                  </span>
                </p>}
            </div>

            {issuedBooking && <div className="border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-lg p-4 flex items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Pass {issuedBooking.ticketCode} · {issuedBooking.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-800 dark:text-slate-100 font-medium">
                    {issuedBooking.passengerName} · {issuedBooking.passengerCount}×{" "}
                    {issuedBooking.passengerType}
                    {issuedBooking.bicycleCount > 0 ? ` \xB7 ${issuedBooking.bicycleCount} bike(s)` : ""}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {issuedBooking.routeName} · {issuedBooking.departureTime} ·{" "}
                    <span className="font-mono">${issuedBooking.totalCad.toFixed(2)} CAD</span>
                  </div>
                  {issuedBooking.status === "Confirmed" && <button
    type="button"
    disabled={busyBookingId === issuedBooking.id}
    onClick={() => handleCheckIn(issuedBooking)}
    className="mt-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
  >
                      <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {busyBookingId === issuedBooking.id ? "Scanning..." : "Scan & Check In at Gate"}
                      </span>
                    </button>}
                </div>
                <TicketQrMatrix code={issuedBooking.ticketCode} />
              </div>}

            <form onSubmit={handleBookSubmit} className="space-y-4">
              <div>
                <label
    htmlFor="booking-schedule"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                  Departure Crossing
                </label>
                <select
    id="booking-schedule"
    value={activeSchedule?.id || ""}
    onChange={(e) => {
      setSelectedScheduleId(e.target.value);
      setBookingError(null);
    }}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                  {schedules.map((sch) => {
    const rem = Math.max(0, sch.capacity - sch.bookedCount);
    const disabled = sch.status === "Cancelled" || sch.status === "Departed" || rem === 0;
    const rName = routes.find((r) => r.id === sch.routeId)?.name || sch.routeId;
    return <option key={sch.id} value={sch.id} disabled={disabled}>
                        {sch.estimatedTime} · {rName} ({sch.direction}) — {rem} left [{sch.status}]
                      </option>;
  })}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
    htmlFor="passenger-name"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                    Passenger Full Name
                  </label>
                  <input
    id="passenger-name"
    type="text"
    required
    value={passengerName}
    onChange={(e) => setPassengerName(e.target.value)}
    placeholder="Jordan Taylor"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                </div>
                <div>
                  <label
    htmlFor="passenger-email"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                    Ticket Delivery Email
                  </label>
                  <input
    id="passenger-email"
    type="email"
    required
    value={email}
    onChange={(e) => setEmail(e.target.value)}
    placeholder="jordan@example.ca"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
    htmlFor="passenger-type"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                    Fare Category
                  </label>
                  <select
    id="passenger-type"
    value={passengerType}
    onChange={(e) => setPassengerType(e.target.value)}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                    <option value="Adult">Adult ($9.11)</option>
                    <option value="Senior / Youth">Senior / Youth ($5.86)</option>
                    <option value="Child">Child ($4.29)</option>
                    <option value="Accessible Companion">Accessible Companion ($0.00)</option>
                  </select>
                </div>

                <div>
                  <label
    htmlFor="passenger-count"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                    Passengers
                  </label>
                  <input
    id="passenger-count"
    type="number"
    min={1}
    max={Math.max(1, Math.min(20, seatsRemaining))}
    value={passengerCount}
    onChange={(e) => {
      const val = Math.max(1, Math.min(20, Number(e.target.value) || 1));
      setPassengerCount(val);
      if (bicycleCount > val) setBicycleCount(val);
    }}
    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                </div>

                <div>
                  <label
    htmlFor="bicycle-count"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                    Bicycles
                  </label>
                  <input
    id="bicycle-count"
    type="number"
    min={0}
    max={passengerCount}
    value={bicycleCount}
    onChange={(e) => setBicycleCount(Math.max(0, Math.min(passengerCount, Number(e.target.value) || 0)))}
    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
    type="checkbox"
    checked={roundTrip}
    onChange={(e) => setRoundTrip(e.target.checked)}
    className="w-4 h-4 rounded border-slate-300"
  />
                  <span>Includes open return crossing from Island</span>
                </label>
                <div className="text-right">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Total: </span>
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    ${estimatedTotal} CAD
                  </span>
                </div>
              </div>

              {bookingError && <div
    role="alert"
    className="p-3 text-xs font-medium text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg"
  >
                  {bookingError}
                </div>}

              <button
    type="submit"
    disabled={submitting || seatsRemaining === 0 || !activeSchedule}
    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer"
  >
                {submitting ? "Verifying Capacity..." : t.confirmBooking}
              </button>
            </form>
          </div>

          {
    /* Interactive Ticket Lookup, Gate Check-In & Cancellation */
  }
          <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span>{t.lookupTicket}</span>
              </h3>
              <button
    type="button"
    onClick={() => {
      setLookupQuery("TOR-PFR-4812");
      runLookup("TOR-PFR-4812");
    }}
    className="text-xs font-mono text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
  >
                Load sample TOR-PFR-4812
              </button>
            </div>

            <form onSubmit={handleLookup} className="flex gap-2">
              <label htmlFor="ticket-lookup" className="sr-only">
                Ticket code or email
              </label>
              <input
    id="ticket-lookup"
    type="text"
    value={lookupQuery}
    onChange={(e) => setLookupQuery(e.target.value)}
    placeholder="Ticket code (e.g. TOR-PFR-4812) or email"
    className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              <button
    type="submit"
    className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
  >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Find</span>
              </button>
            </form>

            {lookupError && <p className="text-xs text-red-700 dark:text-red-300" role="alert">
                {lookupError}
              </p>}

            {lookupResults !== null && <div className="space-y-2.5">
                {lookupResults.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">
                    No matching tickets found. Try code TOR-PFR-4812.
                  </p> : lookupResults.map((b) => <div
    key={b.id}
    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs"
  >
                      <div className="flex items-center gap-3 min-w-0">
                        <TicketQrMatrix code={b.ticketCode} />
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {b.ticketCode} · {b.status}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 truncate">
                            {b.passengerName} · {b.routeName} ({b.departureTime})
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {b.passengerCount} pax · ${b.totalCad.toFixed(2)} CAD
                          </div>
                        </div>
                      </div>
                      {b.status !== "Cancelled" && <div className="flex flex-col gap-1.5 shrink-0">
                          {b.status === "Confirmed" && <button
    type="button"
    disabled={busyBookingId === b.id}
    onClick={() => handleCheckIn(b)}
    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap cursor-pointer"
  >
                              {busyBookingId === b.id ? "Checking In..." : "Gate Check-In"}
                            </button>}
                          <button
    type="button"
    disabled={busyBookingId === b.id}
    onClick={() => handleCancelTicket(b)}
    className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 whitespace-nowrap cursor-pointer"
  >
                            {t.cancelTicket}
                          </button>
                        </div>}
                    </div>)}
              </div>}
          </div>
        </div>
      </section>
    </div>;
};
export {
  FerryTransitView,
  renderStatusLabel
};
