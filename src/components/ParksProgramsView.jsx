import { useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  Trees,
  Users,
  Waves
} from "lucide-react";
import { apiFetch } from "../lib/api";
const ParksProgramsView = ({
  t,
  mode,
  parks,
  programs,
  permits,
  newsEvents,
  onRefreshState,
  onOpenFerry,
  onOpenEventsSupport
}) => {
  const [districtFilter, setDistrictFilter] = useState("all");
  const [facilityTypeFilter, setFacilityTypeFilter] = useState("all");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [parkSearch, setParkSearch] = useState("");
  const [expandedParkId, setExpandedParkId] = useState(null);
  const [reportingParkId, setReportingParkId] = useState(null);
  const [cautionFormParkId, setCautionFormParkId] = useState(null);
  const [cautionNote, setCautionNote] = useState("");
  const [reportFeedback, setReportFeedback] = useState(null);
  const [programCategoryFilter, setProgramCategoryFilter] = useState("all");
  const [programSearch, setProgramSearch] = useState("");
  const [freeProgramsOnly, setFreeProgramsOnly] = useState(false);
  const [accessibleProgramsOnly, setAccessibleProgramsOnly] = useState(false);
  const [selectedProgramIds, setSelectedProgramIds] = useState([]);
  const [enrollingId, setEnrollingId] = useState(null);
  const [participantName, setParticipantName] = useState("");
  const [participantEmail, setParticipantEmail] = useState("");
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [recentEnrollments, setRecentEnrollments] = useState([]);
  const [enrollStatus, setEnrollStatus] = useState(null);
  const [permitType, setPermitType] = useState("Picnic Shelter");
  const [parkName, setParkName] = useState("Toronto Islands Park \u2014 Site 4 (Centre Island)");
  const [requestedDate, setRequestedDate] = useState("2026-12-20");
  const [attendees, setAttendees] = useState(25);
  const [applicantName, setApplicantName] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [permitNotes, setPermitNotes] = useState("");
  const [permitResult, setPermitResult] = useState(null);
  const [supportTopic, setSupportTopic] = useState("Ferry & Ticketing");
  const [supportName, setSupportName] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportMsg, setSupportMsg] = useState("");
  const [supportResult, setSupportResult] = useState(null);
  const districts = ["all", ...Array.from(new Set(parks.map((p) => p.district)))];
  const facilityTypes = [
    "all",
    "Waterfront Park",
    "Beach & Pool",
    "Ravine & Trail",
    "Urban Park"
  ];
  const normalizedParkQuery = parkSearch.trim().toLowerCase();
  const filteredParks = parks.filter((p) => {
    const matchDistrict = districtFilter === "all" || p.district === districtFilter;
    const matchType = facilityTypeFilter === "all" || p.facilityType === facilityTypeFilter;
    const matchAccess = !accessibleOnly || p.accessibleTrails;
    const matchSearch = !normalizedParkQuery || p.name.toLowerCase().includes(normalizedParkQuery) || p.district.toLowerCase().includes(normalizedParkQuery) || p.facilityType.toLowerCase().includes(normalizedParkQuery) || p.description.toLowerCase().includes(normalizedParkQuery) || p.amenities.some((a) => a.toLowerCase().includes(normalizedParkQuery));
    return matchDistrict && matchType && matchAccess && matchSearch;
  });
  const totalTrailKm = parks.reduce((sum, p) => sum + (p.trailLengthKm ?? 0), 0);
  const openTrailsCount = parks.filter((p) => p.trailStatus === "Open").length;
  const accessibleSitesCount = parks.filter((p) => p.accessibleTrails).length;
  async function handleTrailReport(parkId, status, note) {
    setReportingParkId(parkId);
    setReportFeedback(null);
    try {
      const res = await apiFetch(`/api/parks/${parkId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note })
      });
      const data = await res.json();
      if (!res.ok) {
        setReportFeedback({
          parkId,
          type: "err",
          msg: data.error || "Could not submit trail report."
        });
        return;
      }
      setReportFeedback({
        parkId,
        type: "ok",
        msg: status === "clear" ? `Verified clear (${data.park.citizenClearReports ?? 0} citizen reports).` : "Caution notice logged for municipal trail patrol."
      });
      if (status === "caution") {
        setCautionFormParkId(null);
        setCautionNote("");
      }
      onRefreshState();
    } catch {
      setReportFeedback({
        parkId,
        type: "err",
        msg: "Network error submitting trail condition report."
      });
    } finally {
      setReportingParkId(null);
    }
  }
  async function handleEnroll(e, programId) {
    e.preventDefault();
    setEnrollStatus(null);
    try {
      const res = await apiFetch(`/api/programs/${programId}/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantName, email: participantEmail })
      });
      const data = await res.json();
      if (!res.ok) {
        setEnrollStatus({ type: "err", msg: data.error || "Enrollment failed." });
        return;
      }
      setEnrollStatus({
        type: "ok",
        msg: `Confirmed registration for ${data.enrollment.participantName} in ${data.enrollment.programTitle}.`
      });
      setRecentEnrollments((prev) => [data.enrollment, ...prev]);
      setSelectedProgramIds((prev) => prev.filter((id) => id !== programId));
      setEnrollingId(null);
      onRefreshState();
    } catch {
      setEnrollStatus({ type: "err", msg: "Network error submitting registration." });
    }
  }
  function toggleProgramSelection(programId) {
    setEnrollStatus(null);
    setSelectedProgramIds(
      (prev) => prev.includes(programId) ? prev.filter((id) => id !== programId) : [...prev, programId]
    );
  }
  async function handleBatchEnroll(e) {
    e.preventDefault();
    if (selectedProgramIds.length === 0) return;
    setBatchSubmitting(true);
    setEnrollStatus(null);
    try {
      const res = await apiFetch("/api/programs/enroll-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programIds: selectedProgramIds,
          participantName,
          email: participantEmail
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setEnrollStatus({ type: "err", msg: data.error || "Batch registration failed." });
        return;
      }
      const created = data.enrollments || [];
      setRecentEnrollments((prev) => [...created, ...prev]);
      setEnrollStatus({
        type: "ok",
        msg: `Confirmed ${created.length} program registration${created.length === 1 ? "" : "s"} for ${participantName.trim()} (Total: ${data.totalFeeCad === 0 ? "Free" : `$${data.totalFeeCad} CAD`}).`
      });
      setSelectedProgramIds([]);
      onRefreshState();
    } catch {
      setEnrollStatus({ type: "err", msg: "Network error submitting multi-program registration." });
    } finally {
      setBatchSubmitting(false);
    }
  }
  async function handlePermitSubmit(e) {
    e.preventDefault();
    setPermitResult(null);
    try {
      const res = await apiFetch("/api/permits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permitType,
          parkName,
          requestedDate,
          attendees,
          applicantName,
          applicantEmail,
          notes: permitNotes
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setPermitResult({ type: "err", msg: data.error || "Permit submission failed." });
        return;
      }
      setPermitResult({
        type: "ok",
        msg: `Permit application submitted. Reference: ${data.permit.referenceCode} (${data.permit.status}).`
      });
      setApplicantName("");
      setApplicantEmail("");
      setPermitNotes("");
      onRefreshState();
    } catch {
      setPermitResult({ type: "err", msg: "Network error submitting permit application." });
    }
  }
  async function handleSupportSubmit(e) {
    e.preventDefault();
    setSupportResult(null);
    try {
      const res = await apiFetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: supportTopic,
          name: supportName,
          email: supportEmail,
          message: supportMsg
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSupportResult({ type: "err", msg: data.error || "Could not submit inquiry." });
        return;
      }
      setSupportResult({
        type: "ok",
        msg: `Inquiry logged with City 311 & PF&R Desk. Tracking Code: ${data.ticket.referenceCode}.`
      });
      setSupportName("");
      setSupportEmail("");
      setSupportMsg("");
      onRefreshState();
    } catch {
      setSupportResult({ type: "err", msg: "Network error sending support message." });
    }
  }
  if (mode === "parks") {
    return <div className="space-y-8">
        {
      /* Parks Network Summary Strip */
    }
        <section
      aria-label="Parks and Waterfront Network Summary"
      className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-700 overflow-hidden"
    >
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Waterfront &amp; Park Sites
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {parks.length}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Active PF&amp;R facilities
            </div>
          </div>
          <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-700 lg:border-l-0">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Mapped Trail Network
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-300">
              {totalTrailKm.toFixed(1)} km
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Waterfront &amp; ravine paths
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Trails Open
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {openTrailsCount} / {parks.length}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Live patrol &amp; citizen status
            </div>
          </div>
          <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-700 lg:border-l-0">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Step-Free Accessible
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {accessibleSitesCount}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Paved barrier-free routes
            </div>
          </div>
        </section>

        {
      /* Parks & Trails Header + Filter Bar */
    }
        <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t.parksTitle}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Verified trail openings, beaches, ravine corridors, transit connections, and step-free accessibility across Toronto.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
      aria-hidden="true"
    />
                <input
      type="search"
      value={parkSearch}
      onChange={(e) => setParkSearch(e.target.value)}
      placeholder="Search park, trail, or amenity..."
      aria-label="Search parks, trails, and waterfront facilities"
      className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white w-56 sm:w-64"
    />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
      type="checkbox"
      checked={accessibleOnly}
      onChange={(e) => setAccessibleOnly(e.target.checked)}
      className="w-4 h-4 rounded border-slate-300"
    />
                <span>Accessible Trails Only</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <div
      role="group"
      aria-label="Filter parks by facility type"
      className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
    >
                {facilityTypes.map((type) => <button
      key={type}
      type="button"
      onClick={() => setFacilityTypeFilter(type)}
      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${facilityTypeFilter === type ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
    >
                    {type === "all" ? "All Facilities" : type}
                  </button>)}
              </div>

              <div
      role="group"
      aria-label="Filter parks by district"
      className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
    >
                {districts.map((dist) => <button
      key={dist}
      type="button"
      onClick={() => setDistrictFilter(dist)}
      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${districtFilter === dist ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
    >
                    {dist === "all" ? "All Districts" : dist}
                  </button>)}
              </div>
            </div>

            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Showing {filteredParks.length} of {parks.length} sites
            </span>
          </div>
        </section>

        {
      /* Parks Grid */
    }
        {filteredParks.length === 0 ? <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-10 text-center space-y-3">
            <Trees className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              No parks or waterfront facilities match these filters
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Try clearing your search term or switching district and facility filters.
            </p>
            <button
      type="button"
      onClick={() => {
        setDistrictFilter("all");
        setFacilityTypeFilter("all");
        setAccessibleOnly(false);
        setParkSearch("");
      }}
      className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg cursor-pointer"
    >
              Reset Filters
            </button>
          </section> : <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredParks.map((park) => {
      const isWaterfront = park.facilityType === "Waterfront Park" || park.facilityType === "Beach & Pool";
      return <article
        key={park.id}
        className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col"
      >
                  {park.imageUrl ? <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
        src={park.imageUrl}
        alt={`${park.name} waterfront trail and park grounds`}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
                    </div> : <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 p-6 flex flex-col justify-between border-b border-slate-200 dark:border-slate-700">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {park.facilityType} · {park.district}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {park.trailLengthKm !== void 0 ? `${park.trailLengthKm} km` : "PF&R Site"}
                        </span>
                      </div>
                      <div>
                        {isWaterfront ? <Waves className="w-8 h-8 text-sky-700 dark:text-sky-400 mb-3" aria-hidden="true" /> : <Trees className="w-8 h-8 text-emerald-700 dark:text-emerald-400 mb-3" aria-hidden="true" />}
                        <div className="text-lg font-semibold text-slate-900 dark:text-white">
                          {park.name}
                        </div>
                      </div>
                    </div>}

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{park.facilityType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{park.district}</span>
                        <span aria-hidden="true">·</span>
                        <span
        className={`font-semibold ${park.trailStatus === "Open" ? "text-emerald-700 dark:text-emerald-300" : park.trailStatus === "Closed" ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}`}
      >
                          Trails {park.trailStatus}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {park.name}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {park.description}
                      </p>
                      {park.advisory && <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
                          Advisory: {park.advisory}
                        </p>}
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{park.transitAccess}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{park.hours}</span>
                      </div>
                      {park.accessibleTrails && <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
                          <Accessibility className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Paved step-free accessible routes available</span>
                        </div>}
                      <div className="pt-1 text-slate-500 dark:text-slate-400">
                        {park.amenities.join(" \xB7 ")}
                      </div>
                      <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                        <button
        type="button"
        onClick={() => {
          setExpandedParkId(expandedParkId === park.id ? null : park.id);
          setCautionFormParkId(null);
        }}
        className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
      >
                          {expandedParkId === park.id ? "Hide Trail Specs" : "Inspect Trail Specs"}
                        </button>
                        {park.linkedFerryRouteId && onOpenFerry && <button
        type="button"
        onClick={onOpenFerry}
        className="px-2.5 py-1 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
      >
                            Check Island Ferry
                          </button>}
                      </div>

                      {expandedParkId === park.id && <div className="mt-2 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                            {park.trailLengthKm !== void 0 && <div>
                                <span className="text-slate-500 dark:text-slate-400">Trail Network: </span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {park.trailLengthKm} km
                                </span>
                              </div>}
                            {park.difficulty && <div>
                                <span className="text-slate-500 dark:text-slate-400">Grade: </span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {park.difficulty}
                                </span>
                              </div>}
                            {park.washroomsOpen !== void 0 && <div>
                                <span className="text-slate-500 dark:text-slate-400">Washrooms: </span>
                                <span
        className={park.washroomsOpen ? "font-medium text-emerald-700 dark:text-emerald-300" : "font-medium text-slate-600 dark:text-slate-400"}
      >
                                  {park.washroomsOpen ? "Open" : "Seasonal Closed"}
                                </span>
                              </div>}
                            {park.parkingAvailable !== void 0 && <div className="flex items-center gap-1">
                                <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                <span className="text-slate-800 dark:text-slate-200">
                                  {park.parkingAvailable ? "On-site Parking" : "Car-Free / Transit"}
                                </span>
                              </div>}
                          </div>

                          {park.surfaceType && <div>
                              <span className="text-slate-500 dark:text-slate-400">Surface: </span>
                              <span className="text-slate-800 dark:text-slate-200">
                                {park.surfaceType}
                              </span>
                            </div>}

                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">
                                Citizen Check-Ins
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                {park.citizenClearReports ?? 0} verified clear
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
        type="button"
        disabled={reportingParkId === park.id}
        onClick={() => handleTrailReport(park.id, "clear")}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 rounded-md cursor-pointer"
      >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Verify Trail Clear</span>
                              </button>
                              <button
        type="button"
        disabled={reportingParkId === park.id}
        onClick={() => setCautionFormParkId(
          cautionFormParkId === park.id ? null : park.id
        )}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-700 rounded-md cursor-pointer"
      >
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Report Caution</span>
                              </button>
                            </div>

                            {cautionFormParkId === park.id && <form
        onSubmit={(e) => {
          e.preventDefault();
          handleTrailReport(park.id, "caution", cautionNote);
        }}
        className="space-y-2 pt-1"
      >
                                <input
        type="text"
        value={cautionNote}
        onChange={(e) => setCautionNote(e.target.value)}
        placeholder="Optional note (e.g., icy boardwalk near pier)"
        maxLength={140}
        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
      />
                                <div className="flex items-center gap-2">
                                  <button
        type="submit"
        disabled={reportingParkId === park.id}
        className="px-2.5 py-1 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md cursor-pointer"
      >
                                    Submit Caution
                                  </button>
                                  <button
        type="button"
        onClick={() => {
          setCautionFormParkId(null);
          setCautionNote("");
        }}
        className="text-xs text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
      >
                                    Cancel
                                  </button>
                                </div>
                              </form>}

                            {reportFeedback && reportFeedback.parkId === park.id && <div
        role="status"
        className={`p-2 rounded-md border text-xs font-medium ${reportFeedback.type === "ok" ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200" : "border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200"}`}
      >
                                {reportFeedback.msg}
                              </div>}
                          </div>
                        </div>}
                    </div>
                  </div>
                </article>;
    })}
          </section>}

        {
      /* News & Events Preview + Handoff */
    }
        <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {t.newsSupportTitle}
            </h2>
            {onOpenEventsSupport && <button
      type="button"
      onClick={onOpenEventsSupport}
      className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
    >
                Open Events &amp; 311 Support Desk
              </button>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-700">
            {newsEvents.map((item, idx) => <article
      key={item.id}
      className={idx > 0 ? "pt-4 md:pt-0 md:pl-6 space-y-1.5" : "space-y-1.5"}
    >
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {item.category} · {item.date}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.summary}
                </p>
                <div className="text-xs font-medium text-sky-700 dark:text-sky-300 pt-1">
                  {item.location}
                </div>
              </article>)}
          </div>
        </section>
      </div>;
  }
  const programCategories = [
    "all",
    "Waterfront",
    "Forestry",
    "Sports",
    "Nature"
  ];
  const normalizedProgQuery = programSearch.trim().toLowerCase();
  const filteredPrograms = programs.filter((prog) => {
    const matchCategory = programCategoryFilter === "all" || prog.category === programCategoryFilter;
    const matchFree = !freeProgramsOnly || prog.feeCad === 0;
    const matchAccess = !accessibleProgramsOnly || prog.accessible;
    const matchSearch = !normalizedProgQuery || prog.title.toLowerCase().includes(normalizedProgQuery) || prog.location.toLowerCase().includes(normalizedProgQuery) || prog.category.toLowerCase().includes(normalizedProgQuery) || prog.description.toLowerCase().includes(normalizedProgQuery) || prog.ageGroup.toLowerCase().includes(normalizedProgQuery);
    return matchCategory && matchFree && matchAccess && matchSearch;
  });
  const totalOpenProgramSpots = programs.reduce(
    (sum, p) => sum + Math.max(0, p.capacity - p.enrolledCount),
    0
  );
  const freeProgramsCount = programs.filter((p) => p.feeCad === 0).length;
  const accessibleProgramsCount = programs.filter((p) => p.accessible).length;
  const selectedPrograms = programs.filter((p) => selectedProgramIds.includes(p.id));
  const selectedTotalFeeCad = selectedPrograms.reduce((sum, p) => sum + p.feeCad, 0);
  return <div className="space-y-8">
      {
    /* Recreation Programs Summary Strip */
  }
      <section
    aria-label="Recreation Programs Summary"
    className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-700 overflow-hidden"
  >
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Programs
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {programs.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Waterfront, forestry &amp; sports
          </div>
        </div>
        <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-700 lg:border-l-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Open Participant Spots
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-300">
            {totalOpenProgramSpots}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Real-time seat inventory
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Free Community Clinics
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
            {freeProgramsCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            No registration fee
          </div>
        </div>
        <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-700 lg:border-l-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Accessible Sessions
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {accessibleProgramsCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Adaptive &amp; barrier-free
          </div>
        </div>
      </section>

      {
    /* Recreation Programs */
  }
      <section className="space-y-4">
        <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                {t.programsTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Register for individual sessions or select multiple programs below to enroll together in one step.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
    aria-hidden="true"
  />
                <input
    type="search"
    value={programSearch}
    onChange={(e) => setProgramSearch(e.target.value)}
    placeholder="Search programs or locations..."
    aria-label="Search recreation programs"
    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white w-56 sm:w-64"
  />
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
    type="checkbox"
    checked={freeProgramsOnly}
    onChange={(e) => setFreeProgramsOnly(e.target.checked)}
    className="w-4 h-4 rounded border-slate-300"
  />
                <span>Free Only</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
    type="checkbox"
    checked={accessibleProgramsOnly}
    onChange={(e) => setAccessibleProgramsOnly(e.target.checked)}
    className="w-4 h-4 rounded border-slate-300"
  />
                <span>Accessible Only</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
            <div
    role="group"
    aria-label="Filter programs by category"
    className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
              {programCategories.map((cat) => <button
    key={cat}
    type="button"
    onClick={() => setProgramCategoryFilter(cat)}
    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${programCategoryFilter === cat ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                  {cat === "all" ? "All Categories" : cat}
                </button>)}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Showing {filteredPrograms.length} of {programs.length} programs
              </span>
              {selectedProgramIds.length > 0 && <button
    type="button"
    onClick={() => setSelectedProgramIds([])}
    className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
  >
                  Clear Selection ({selectedProgramIds.length})
                </button>}
            </div>
          </div>
        </div>

        {
    /* Multi-Program Batch Registration Tray */
  }
        {selectedPrograms.length > 0 && <section
    aria-label="Multi-program registration tray"
    className="border border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/30 rounded-xl p-5 space-y-4"
  >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  <span>
                    Multi-Program Registration ({selectedPrograms.length} Selected)
                  </span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Submit once to enroll the participant across all selected recreation programs.
                </p>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Combined Fee</div>
                <div className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {selectedTotalFeeCad === 0 ? "Free" : `$${selectedTotalFeeCad.toFixed(2)} CAD`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {selectedPrograms.map((sp) => <div
    key={sp.id}
    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
  >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {sp.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono truncate">
                      {sp.scheduleText} · {sp.feeCad === 0 ? "Free" : `$${sp.feeCad} CAD`}
                    </div>
                  </div>
                  <button
    type="button"
    onClick={() => toggleProgramSelection(sp.id)}
    aria-label={`Remove ${sp.title} from selection`}
    className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0 cursor-pointer"
  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>)}
            </div>

            <form
    onSubmit={handleBatchEnroll}
    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-2 border-t border-sky-200 dark:border-sky-800/60"
  >
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Participant Full Name
                </label>
                <input
    type="text"
    required
    placeholder="Jordan Lee"
    value={participantName}
    onChange={(e) => setParticipantName(e.target.value)}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Confirmation Email
                </label>
                <input
    type="email"
    required
    placeholder="jordan@example.ca"
    value={participantEmail}
    onChange={(e) => setParticipantEmail(e.target.value)}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div className="sm:col-span-4">
                <button
    type="submit"
    disabled={batchSubmitting}
    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer"
  >
                  {batchSubmitting ? "Registering..." : `Register in ${selectedPrograms.length} Program${selectedPrograms.length === 1 ? "" : "s"}`}
                </button>
              </div>
            </form>
          </section>}

        {enrollStatus && <div
    role="status"
    className={`p-3.5 rounded-lg border text-sm font-medium ${enrollStatus.type === "ok" ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200" : "border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200"}`}
  >
            {enrollStatus.msg}
          </div>}

        {recentEnrollments.length > 0 && <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Your Confirmed Program Registrations ({recentEnrollments.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {recentEnrollments.slice(0, 6).map((enr) => <div
    key={enr.id}
    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60"
  >
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {enr.programTitle}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 font-mono truncate">
                    {enr.participantName} · {enr.id.toUpperCase()}
                  </div>
                </div>)}
            </div>
          </div>}

        {filteredPrograms.length === 0 ? <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-10 text-center space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              No recreation programs match your current filters
            </h3>
            <button
    type="button"
    onClick={() => {
      setProgramCategoryFilter("all");
      setProgramSearch("");
      setFreeProgramsOnly(false);
      setAccessibleProgramsOnly(false);
    }}
    className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg cursor-pointer"
  >
              Reset Program Filters
            </button>
          </div> : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPrograms.map((prog) => {
    const spotsLeft = Math.max(0, prog.capacity - prog.enrolledCount);
    const isEnrolling = enrollingId === prog.id;
    const isSelected = selectedProgramIds.includes(prog.id);
    return <article
      key={prog.id}
      className={`border bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${isSelected ? "border-sky-600 dark:border-sky-400 ring-1 ring-sky-600/30" : "border-slate-200 dark:border-slate-700"}`}
    >
                  {prog.imageUrl && <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
      src={prog.imageUrl}
      alt={prog.title}
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover"
    />
                    </div>}
                  <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {prog.category} · {prog.ageGroup} ·{" "}
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {prog.feeCad === 0 ? "Free" : `$${prog.feeCad} CAD`}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {prog.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {prog.description}
                      </p>
                      <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-1">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          <span>{prog.location}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          <span>{prog.scheduleText}</span>
                        </div>
                        {prog.accessible && <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
                            <Accessibility className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Step-free &amp; adaptive support</span>
                          </div>}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                      {isEnrolling ? <form onSubmit={(e) => handleEnroll(e, prog.id)} className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
      type="text"
      required
      placeholder="Participant name"
      value={participantName}
      onChange={(e) => setParticipantName(e.target.value)}
      className="px-3 py-1.5 text-sm rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
    />
                            <input
      type="email"
      required
      placeholder="Email address"
      value={participantEmail}
      onChange={(e) => setParticipantEmail(e.target.value)}
      className="px-3 py-1.5 text-sm rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
    />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
      type="submit"
      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
    >
                              Complete Registration
                            </button>
                            <button
      type="button"
      onClick={() => setEnrollingId(null)}
      className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
    >
                              Cancel
                            </button>
                          </div>
                        </form> : <>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {spotsLeft} of {prog.capacity} spots open
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
      type="button"
      disabled={spotsLeft === 0}
      onClick={() => toggleProgramSelection(prog.id)}
      className={`flex-1 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 ${isSelected ? "border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200" : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
    >
                              {isSelected ? <>
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Selected</span>
                                </> : <>
                                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Multi-Enroll</span>
                                </>}
                            </button>
                            <button
      type="button"
      disabled={spotsLeft === 0}
      onClick={() => {
        setEnrollingId(prog.id);
        setEnrollStatus(null);
      }}
      className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
    >
                              {spotsLeft === 0 ? "Waitlist Full" : "Register Now"}
                            </button>
                          </div>
                        </>}
                    </div>
                  </div>
                </article>;
  })}
          </div>}
      </section>

      {
    /* Permits & Bookings + 311 Support Split */
  }
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {
    /* Permits Form & Active List */
  }
        <div className="lg:col-span-7 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>{t.permitsTitle}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Apply for picnic shelters, athletic fields, or community event permits. Staff review updates appear live.
            </p>
          </div>

          <form onSubmit={handlePermitSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Permit Category
                </label>
                <select
    value={permitType}
    onChange={(e) => setPermitType(e.target.value)}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                  <option value="Picnic Shelter">Picnic Shelter</option>
                  <option value="Sports Field">Sports Field</option>
                  <option value="Special Event">Special Event</option>
                  <option value="Community Gathering">Community Gathering</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Park / Facility Location
                </label>
                <select
    value={parkName}
    onChange={(e) => setParkName(e.target.value)}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                  <option value="Toronto Islands Park — Site 4 (Centre Island)">
                    Toronto Islands Park — Site 4 (Centre Island)
                  </option>
                  <option value="High Park — Hillside Amphitheatre">
                    High Park — Hillside Amphitheatre
                  </option>
                  <option value="Trinity Bellwoods — South Lawn">
                    Trinity Bellwoods — South Lawn
                  </option>
                  <option value="Bluffer’s Park — Picnic Area A">
                    Bluffer’s Park — Picnic Area A
                  </option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Event Date
                </label>
                <input
    type="date"
    required
    value={requestedDate}
    onChange={(e) => setRequestedDate(e.target.value)}
    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Attendees
                </label>
                <input
    type="number"
    min={1}
    max={1e3}
    required
    value={attendees}
    onChange={(e) => setAttendees(Number(e.target.value) || 1)}
    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Applicant Name
                </label>
                <input
    type="text"
    required
    value={applicantName}
    onChange={(e) => setApplicantName(e.target.value)}
    placeholder="Alex Rivera"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Applicant Email
                </label>
                <input
    type="email"
    required
    value={applicantEmail}
    onChange={(e) => setApplicantEmail(e.target.value)}
    placeholder="alex@example.ca"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Accessibility / Setup Notes
                </label>
                <input
    type="text"
    value={permitNotes}
    onChange={(e) => setPermitNotes(e.target.value)}
    placeholder="Power access, accessible seating, etc."
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
            </div>

            {permitResult && <div
    role="status"
    className={`p-3 rounded-lg border text-xs font-medium ${permitResult.type === "ok" ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200" : "border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200"}`}
  >
                {permitResult.msg}
              </div>}

            <button
    type="submit"
    className="px-5 py-2.5 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors cursor-pointer"
  >
              Submit Permit Application
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Recent Permit Registry
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-700 text-xs">
              {permits.slice(0, 4).map((prm) => <div key={prm.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {prm.permitType} · {prm.parkName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                      {prm.referenceCode} · {prm.requestedDate} · {prm.attendees} guests
                    </div>
                  </div>
                  <span
    className={`font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${prm.status === "Approved" ? "text-emerald-700 dark:text-emerald-300" : prm.status === "Declined" ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}`}
  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{prm.status}</span>
                  </span>
                </div>)}
            </div>
          </div>
        </div>

        {
    /* 311 Contact & Support */
  }
        <div className="lg:col-span-5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span>Contact PF&amp;R &amp; 311 Support</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Report ferry terminal accessibility needs, trail hazards, or ticketing inquiries directly to municipal support.
              </p>
            </div>
            {onOpenEventsSupport && <button
    type="button"
    onClick={onOpenEventsSupport}
    className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
  >
                Full Directory
              </button>}
          </div>

          <form onSubmit={handleSupportSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Inquiry Topic
              </label>
              <select
    value={supportTopic}
    onChange={(e) => setSupportTopic(e.target.value)}
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                <option value="Ferry & Ticketing">Ferry &amp; Ticketing</option>
                <option value="Parks & Trails">Parks &amp; Trails</option>
                <option value="Accessibility">Accessibility Assistance</option>
                <option value="Permits & Programs">Permits &amp; Programs</option>
                <option value="311 General">311 General Inquiry</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Full Name
              </label>
              <input
    type="text"
    required
    value={supportName}
    onChange={(e) => setSupportName(e.target.value)}
    placeholder="Samira Hassan"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Email Address
              </label>
              <input
    type="email"
    required
    value={supportEmail}
    onChange={(e) => setSupportEmail(e.target.value)}
    placeholder="samira@example.ca"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Message
              </label>
              <textarea
    rows={4}
    required
    value={supportMsg}
    onChange={(e) => setSupportMsg(e.target.value)}
    placeholder="Describe your question, trail report, or ferry assistance request..."
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
            </div>

            {supportResult && <div
    role="status"
    className={`p-3 rounded-lg border text-xs font-medium ${supportResult.type === "ok" ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200" : "border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200"}`}
  >
                {supportResult.msg}
              </div>}

            <button
    type="submit"
    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 dark:hover:bg-sky-600 rounded-lg transition-colors cursor-pointer"
  >
              Send to PF&amp;R 311 Desk
            </button>
          </form>
        </div>
      </section>
    </div>;
};
export {
  ParksProgramsView
};
