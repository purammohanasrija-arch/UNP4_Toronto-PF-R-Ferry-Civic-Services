import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Lock,
  LogOut,
  ShieldCheck,
  Ship,
  Wrench
} from "lucide-react";
import { apiFetch } from "../lib/api";
function formatSessionDuration(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.max(0, totalSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}
const OperationsPortalView = ({
  t,
  routes,
  vessels,
  schedules,
  alerts,
  maintenanceRequests,
  permits,
  authToken,
  staffSession,
  onAuthenticated,
  onSignOut,
  onRefreshState
}) => {
  const [authStatus, setAuthStatus] = useState(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [roleInput, setRoleInput] = useState("staff");
  const [nameInput, setNameInput] = useState("");
  const [authError, setAuthError] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [opsFeedback, setOpsFeedback] = useState(null);
  const [newAlertTitle, setNewAlertTitle] = useState("");
  const [newAlertMsg, setNewAlertMsg] = useState("");
  const [newAlertSeverity, setNewAlertSeverity] = useState("advisory");
  const [newAlertRoute, setNewAlertRoute] = useState("all");
  const [mrVesselId, setMrVesselId] = useState(vessels[0]?.id || "sam-mcbride");
  const [mrTitle, setMrTitle] = useState("");
  const [mrDesc, setMrDesc] = useState("");
  const [mrPriority, setMrPriority] = useState("Urgent");
  const [mrImpact, setMrImpact] = useState("None");
  const [mechanicNoteById, setMechanicNoteById] = useState({});
  const [metrics, setMetrics] = useState(null);
  useEffect(() => {
    apiFetch("/api/auth/status", {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
    }).then((r) => r.json()).then((d) => setAuthStatus(d)).catch(() => {
    });
  }, [authToken]);
  useEffect(() => {
    if (!authToken || !staffSession) return;
    if (staffSession.role === "management" || staffSession.role === "staff") {
      apiFetch("/api/management/metrics", {
        headers: { Authorization: `Bearer ${authToken}` }
      }).then((r) => r.ok ? r.json() : null).then((d) => {
        if (d) setMetrics(d);
      }).catch(() => {
      });
    }
  }, [authToken, staffSession, schedules, alerts, maintenanceRequests, permits]);
  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    const endpoint = authStatus?.requiresBootstrap ? "/api/auth/bootstrap" : "/api/auth/login";
    try {
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passcode: passcodeInput,
          role: roleInput,
          name: nameInput
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed.");
        return;
      }
      setPasscodeInput("");
      onAuthenticated(data.token, data.session);
    } catch {
      setAuthError("Network error authenticating staff session.");
    } finally {
      setAuthLoading(false);
    }
  }
  async function handleScheduleUpdate(scheduleId, patch) {
    if (!authToken) return;
    setOpsFeedback(null);
    const res = await apiFetch(`/api/schedules/${scheduleId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify(patch)
    });
    const data = await res.json();
    if (!res.ok) {
      setOpsFeedback(data.error || "Failed to update schedule.");
      return;
    }
    setOpsFeedback(`Updated ${data.schedule.vesselName} (${data.schedule.departureTime}) to ${data.schedule.status}.`);
    onRefreshState();
  }
  async function handleCreateAlert(e) {
    e.preventDefault();
    if (!authToken) return;
    setOpsFeedback(null);
    const res = await apiFetch("/api/alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({
        title: newAlertTitle,
        message: newAlertMsg,
        severity: newAlertSeverity,
        routeId: newAlertRoute
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setOpsFeedback(data.error || "Failed to publish alert.");
      return;
    }
    setNewAlertTitle("");
    setNewAlertMsg("");
    setOpsFeedback(`Published live service alert: "${data.alert.title}".`);
    onRefreshState();
  }
  async function handleToggleAlert(alert) {
    if (!authToken) return;
    await apiFetch(`/api/alerts/${alert.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({ active: !alert.active })
    });
    onRefreshState();
  }
  async function handleCreateMaintenance(e) {
    e.preventDefault();
    if (!authToken) return;
    setOpsFeedback(null);
    const res = await apiFetch("/api/maintenance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({
        vesselId: mrVesselId,
        issueTitle: mrTitle,
        description: mrDesc,
        priority: mrPriority,
        dockingImpact: mrImpact
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setOpsFeedback(data.error || "Failed to submit maintenance request.");
      return;
    }
    setMrTitle("");
    setMrDesc("");
    setOpsFeedback(`Dispatched maintenance request for ${data.maintenanceRequest.vesselName}.`);
    onRefreshState();
  }
  async function handleMechanicAction(mr, action) {
    if (!authToken) return;
    setOpsFeedback(null);
    const res = await apiFetch(`/api/maintenance/${mr.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({
        action,
        mechanicNotes: mechanicNoteById[mr.id] ?? mr.mechanicNotes
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setOpsFeedback(data.error || "Failed to update work order.");
      return;
    }
    const labelMap = {
      accept: "accepted by mechanic",
      start: "marked in progress",
      complete: "completed and vessel cleared"
    };
    setOpsFeedback(`Work order ${mr.id} ${labelMap[action]}.`);
    onRefreshState();
  }
  async function handlePermitDecision(permitId, status) {
    if (!authToken) return;
    const res = await apiFetch(`/api/permits/${permitId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({ status })
    });
    if (res.ok) {
      setOpsFeedback(`Permit updated to ${status}.`);
      onRefreshState();
    }
  }
  function handleExportCsv() {
    if (!metrics) return;
    const rows = [
      ["Route", "Departures", "Total Capacity", "Passengers Booked", "Utilization %"],
      ...metrics.byRoute.map((r) => [
        r.routeName,
        String(r.departures),
        String(r.capacity),
        String(r.booked),
        `${r.utilizationPct}%`
      ])
    ];
    if (metrics.engagement) {
      rows.push([]);
      rows.push(["Web Engagement KPI", "Value", "Context", "", ""]);
      rows.push(["Website Bounce Rate", `${metrics.engagement.bounceRatePct}%`, `${metrics.engagement.totalSessions} sessions`, "", ""]);
      rows.push(["Average Session Duration", formatSessionDuration(metrics.engagement.avgSessionSeconds), `${metrics.engagement.avgSessionSeconds} seconds`, "", ""]);
      rows.push(["Mobile Usage Percentage", `${metrics.engagement.mobileUsagePct}%`, "Mobile & narrow viewports", "", ""]);
      rows.push(["Ferry Information Page Visits", String(metrics.engagement.ferryInfoVisits), "Ferry & Transit views", "", ""]);
      rows.push(["Search Success Rate", `${metrics.engagement.searchSuccessRatePct}%`, `${metrics.engagement.totalSearches} total searches`, "", ""]);
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `toronto-pfr-ferry-metrics-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  if (!staffSession || !authToken) {
    const isBootstrap = authStatus?.requiresBootstrap ?? false;
    return <div className="max-w-xl mx-auto border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>Role-Based Municipal Portal</span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {isBootstrap ? "First-Run Staff Access Setup" : "Staff, Mechanic & Management Sign In"}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isBootstrap ? "No staff access passcode is configured yet. Create an initial passcode (at least 6 characters) to unlock Operations Admin, Marine Mechanic, and Senior Management consoles." : "Enter the municipal staff passcode and select your operational role to manage live ferry statuses, mechanic work orders, and executive analytics."}
          </p>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Operational Role
            </label>
            <select
      value={roleInput}
      onChange={(e) => setRoleInput(e.target.value)}
      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
    >
              <option value="staff">Operations &amp; Admin Staff (Schedules, Alerts, Permits)</option>
              <option value="mechanic">Marine Mechanic (Accept &amp; Complete Fleet Work Orders)</option>
              <option value="management">Senior Management (Ridership &amp; Service Analytics)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Staff Display Name
            </label>
            <input
      type="text"
      value={nameInput}
      onChange={(e) => setNameInput(e.target.value)}
      placeholder="e.g. K. Patel or Harbour Duty Desk"
      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
    />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              {isBootstrap ? "Create Staff Portal Passcode (min 6 chars)" : "Staff Portal Passcode"}
            </label>
            <input
      type="password"
      required
      minLength={6}
      value={passcodeInput}
      onChange={(e) => setPasscodeInput(e.target.value)}
      placeholder="Enter passcode"
      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
    />
          </div>

          {authError && <div
      role="alert"
      className="p-3 text-xs font-medium text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
    >
              {authError}
            </div>}

          <button
      type="submit"
      disabled={authLoading}
      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors cursor-pointer"
    >
            {authLoading ? "Verifying..." : isBootstrap ? "Claim Passcode & Enter Portal" : "Sign In to Operations Portal"}
          </button>
        </form>
      </div>;
  }
  return <div className="space-y-8">
      {
    /* Authenticated Session Header */
  }
      <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>
              Authenticated Session · {staffSession.role.toUpperCase()} · {staffSession.badgeId}
            </span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {t.operationsTitle}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Signed in as {staffSession.name}. Changes synchronize instantaneously across all public screens.
          </p>
        </div>

        <button
    type="button"
    onClick={onSignOut}
    className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
  >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out / Switch Role</span>
        </button>
      </div>

      {opsFeedback && <div
    role="status"
    className="p-3.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sm font-medium text-sky-900 dark:text-sky-100"
  >
          {opsFeedback}
        </div>}

      {
    /* SENIOR MANAGEMENT METRICS (Visible to management & staff) */
  }
      {(staffSession.role === "management" || staffSession.role === "staff") && metrics && <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>Senior Management — Service Visibility &amp; Ridership KPIs</span>
            </h3>
            <button
    type="button"
    onClick={handleExportCsv}
    className="px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
  >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Route CSV</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Fleet Seat Utilization</div>
              <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1">
                {metrics.utilizationPct}%
              </div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1">
                {metrics.totalBooked} / {metrics.totalCapacity} seats
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">On-Time Performance</div>
              <div className="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                {metrics.onTimeRate}%
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Active daily crossings
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Open Work Orders</div>
              <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1">
                {metrics.openMaintenanceCount}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {metrics.activeAlertsCount} active public alerts
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Pending Park Permits</div>
              <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1">
                {metrics.pendingPermitsCount}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {metrics.supportTicketsCount} citizen 311 inquiries
              </div>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Ferry Route</th>
                  <th className="py-3 px-4 text-right">Scheduled Crossings</th>
                  <th className="py-3 px-4 text-right">Booked Passengers</th>
                  <th className="py-3 px-4 text-right">Total Capacity</th>
                  <th className="py-3 px-4 text-right">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {metrics.byRoute.map((row) => <tr key={row.routeId}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {row.routeName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-200">
                      {row.departures}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-200">
                      {row.booked}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-200">
                      {row.capacity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-sky-700 dark:text-sky-300">
                      {row.utilizationPct}%
                    </td>
                  </tr>)}
              </tbody>
            </table>
          </div>

          {metrics.engagement && <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Citizen Web Engagement &amp; Discovery KPIs
                </h4>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {metrics.engagement.totalSessions.toLocaleString()} tracked sessions
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Website Bounce Rate</div>
                  <div className="text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-1">
                    {metrics.engagement.bounceRatePct}%
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Single-view sessions
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Avg Session Duration</div>
                  <div className="text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-1">
                    {formatSessionDuration(metrics.engagement.avgSessionSeconds)}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Active citizen dwell time
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Mobile Usage</div>
                  <div className="text-2xl font-mono tabular-nums font-bold text-sky-700 dark:text-sky-300 mt-1">
                    {metrics.engagement.mobileUsagePct}%
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Smartphone &amp; tablet share
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Ferry Page Visits</div>
                  <div className="text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-1">
                    {metrics.engagement.ferryInfoVisits.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Schedule &amp; dock lookups
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-4 col-span-2 sm:col-span-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Search Success Rate</div>
                  <div className="text-2xl font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                    {metrics.engagement.searchSuccessRatePct}%
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-1">
                    {metrics.engagement.totalSearches.toLocaleString()} global searches
                  </div>
                </div>
              </div>
            </div>}
        </section>}

      {
    /* MECHANIC WORKFLOW ("Mechanic accepts request") */
  }
      {(staffSession.role === "mechanic" || staffSession.role === "staff") && <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-5 h-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span>Fleet Maintenance &amp; Mechanic Dispatch</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Mechanics accept incoming vessel work orders, log diagnostic progress, and clear vessels back to active service.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {
    /* Work Order Queue */
  }
            <div className="lg:col-span-7 space-y-3">
              {maintenanceRequests.map((mr) => <div
    key={mr.id}
    className="border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3"
  >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {mr.vesselName} · {mr.priority} · Impact: {mr.dockingImpact}
                    </div>
                    <span
    className={`text-xs font-semibold ${mr.status === "Completed" ? "text-emerald-700 dark:text-emerald-300" : mr.status === "Accepted" || mr.status === "In Progress" ? "text-sky-700 dark:text-sky-300" : "text-amber-700 dark:text-amber-300"}`}
  >
                      {mr.status}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {mr.issueTitle}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {mr.description}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      Requested by {mr.requestedBy}
                      {mr.assignedMechanic ? ` \xB7 Assigned: ${mr.assignedMechanic}` : ""}
                    </div>
                  </div>

                  {mr.status !== "Completed" && <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <input
    type="text"
    placeholder="Add mechanic diagnostic or repair notes..."
    value={mechanicNoteById[mr.id] ?? mr.mechanicNotes}
    onChange={(e) => setMechanicNoteById((prev) => ({ ...prev, [mr.id]: e.target.value }))}
    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                      <div className="flex flex-wrap items-center gap-2">
                        {mr.status === "Requested" && <button
    type="button"
    onClick={() => handleMechanicAction(mr, "accept")}
    className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
  >
                            Accept Request
                          </button>}
                        {(mr.status === "Requested" || mr.status === "Accepted") && <button
    type="button"
    onClick={() => handleMechanicAction(mr, "start")}
    className="px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
  >
                            Start Repair
                          </button>}
                        <button
    type="button"
    onClick={() => handleMechanicAction(mr, "complete")}
    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
  >
                          Complete &amp; Clear Vessel
                        </button>
                      </div>
                    </div>}

                  {mr.status === "Completed" && mr.mechanicNotes && <div className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 rounded-md p-2">
                      Resolution Notes: {mr.mechanicNotes}
                    </div>}
                </div>)}
            </div>

            {
    /* Submit New Maintenance Request */
  }
            <form
    onSubmit={handleCreateMaintenance}
    className="lg:col-span-5 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3"
  >
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Dispatch New Maintenance Request
              </h4>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Target Vessel
                </label>
                <select
    value={mrVesselId}
    onChange={(e) => setMrVesselId(e.target.value)}
    className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                  {vessels.map((v) => <option key={v.id} value={v.id}>
                      {v.name} ({v.status})
                    </option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Issue Summary
                </label>
                <input
    type="text"
    required
    value={mrTitle}
    onChange={(e) => setMrTitle(e.target.value)}
    placeholder="e.g. Stern Gangway Hydraulic Seal Check"
    className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Priority
                  </label>
                  <select
    value={mrPriority}
    onChange={(e) => setMrPriority(e.target.value)}
    className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                    <option value="Routine">Routine</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Safety Critical">Safety Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Docking Impact
                  </label>
                  <select
    value={mrImpact}
    onChange={(e) => setMrImpact(e.target.value)}
    className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                    <option value="None">None (In Service)</option>
                    <option value="Reduced Speed">Reduced Speed</option>
                    <option value="Out of Service">Out of Service (Dock)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Inspection Details
                </label>
                <textarea
    rows={3}
    value={mrDesc}
    onChange={(e) => setMrDesc(e.target.value)}
    placeholder="Describe observed mechanical or electrical symptom..."
    className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <button
    type="submit"
    className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 dark:hover:bg-sky-600 rounded-md cursor-pointer"
  >
                Submit Work Order to Mechanic Queue
              </button>
            </form>
          </div>
        </section>}

      {
    /* OPERATIONS STAFF CONTROLS (Schedules, Alerts, Permits) */
  }
      {staffSession.role === "staff" && <div className="space-y-8">
          {
    /* Live Schedule Dispatch Control */
  }
          <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Ship className="w-5 h-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span>Live Ferry Schedule &amp; Gate Dispatch</span>
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold">
                    <th className="py-3 px-4">Departure</th>
                    <th className="py-3 px-4">Route &amp; Vessel</th>
                    <th className="py-3 px-4">Booked / Cap</th>
                    <th className="py-3 px-4">Current Status</th>
                    <th className="py-3 px-4 text-right">Quick Dispatch Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {schedules.map((sch) => {
    const rName = routes.find((r) => r.id === sch.routeId)?.name || sch.routeId;
    return <tr key={sch.id}>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                          {sch.estimatedTime} ({sch.gate})
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                          {rName} · {sch.vesselName}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-200">
                          {sch.bookedCount} / {sch.capacity}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          {sch.status}
                          {sch.delayMinutes > 0 ? ` (+${sch.delayMinutes}m)` : ""}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
      type="button"
      onClick={() => handleScheduleUpdate(sch.id, { status: "On Time", delayMinutes: 0 })}
      className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
    >
                            On Time
                          </button>
                          <button
      type="button"
      onClick={() => handleScheduleUpdate(sch.id, { status: "Boarding", delayMinutes: 0 })}
      className="px-2.5 py-1 rounded border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
    >
                            Boarding
                          </button>
                          <button
      type="button"
      onClick={() => handleScheduleUpdate(sch.id, { status: "Delayed", delayMinutes: 15 })}
      className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
    >
                            +15m Delay
                          </button>
                          <button
      type="button"
      onClick={() => handleScheduleUpdate(sch.id, { status: "Cancelled" })}
      className="px-2.5 py-1 rounded border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
    >
                            Cancel
                          </button>
                        </td>
                      </tr>;
  })}
                </tbody>
              </table>
            </div>
          </section>

          {
    /* Service Alerts + Permit Approvals Split */
  }
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <section className="lg:col-span-6 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Broadcast Public Service Alert</span>
              </h3>
              <form onSubmit={handleCreateAlert} className="space-y-3">
                <input
    type="text"
    required
    value={newAlertTitle}
    onChange={(e) => setNewAlertTitle(e.target.value)}
    placeholder="Alert headline (e.g. Gate 2 Weather Boarding Hold)"
    className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                <div className="grid grid-cols-2 gap-2">
                  <select
    value={newAlertSeverity}
    onChange={(e) => setNewAlertSeverity(e.target.value)}
    className="px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                    <option value="advisory">Advisory</option>
                    <option value="delay">Delay</option>
                    <option value="peak">Peak Crowding</option>
                    <option value="disruption">Service Disruption</option>
                  </select>
                  <select
    value={newAlertRoute}
    onChange={(e) => setNewAlertRoute(e.target.value)}
    className="px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  >
                    <option value="all">All Routes</option>
                    <option value="centre-island">Centre Island</option>
                    <option value="wards-island">Ward&apos;s Island</option>
                    <option value="hanlans-point">Hanlan&apos;s Point</option>
                  </select>
                </div>
                <textarea
    rows={2}
    required
    value={newAlertMsg}
    onChange={(e) => setNewAlertMsg(e.target.value)}
    placeholder="Clear citizen instructions..."
    className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
                <button
    type="submit"
    className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer"
  >
                  Publish Live Alert
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                {alerts.map((al) => <div key={al.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-white truncate">
                        {al.title}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {al.severity} · {al.active ? "Active" : "Resolved"}
                      </div>
                    </div>
                    <button
    type="button"
    onClick={() => handleToggleAlert(al)}
    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
  >
                      {al.active ? "Resolve" : "Reopen"}
                    </button>
                  </div>)}
              </div>
            </section>

            <section className="lg:col-span-6 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>Park &amp; Event Permit Review Queue</span>
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                {permits.map((prm) => <div key={prm.id} className="py-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {prm.referenceCode} · {prm.status}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {prm.requestedDate} · {prm.attendees} pax
                      </span>
                    </div>
                    <div className="font-medium text-slate-800 dark:text-slate-100">
                      {prm.permitType} — {prm.parkName}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Applicant: {prm.applicantName} ({prm.applicantEmail})
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
    type="button"
    onClick={() => handlePermitDecision(prm.id, "Approved")}
    className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer"
  >
                        Approve
                      </button>
                      <button
    type="button"
    onClick={() => handlePermitDecision(prm.id, "Declined")}
    className="px-2.5 py-1 rounded border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 font-medium cursor-pointer"
  >
                        Decline
                      </button>
                    </div>
                  </div>)}
              </div>
            </section>
          </div>
        </div>}
    </div>;
};
export {
  OperationsPortalView
};
