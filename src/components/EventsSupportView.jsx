import { useState } from "react";
import {
  Accessibility,
  ArrowRight,
  Calendar,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  Ship,
  Trees
} from "lucide-react";
import { apiFetch } from "../lib/api";
const EventsSupportView = ({
  t,
  newsEvents,
  onRefreshState,
  onNavigateFerry,
  onNavigateParks
}) => {
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [newsQuery, setNewsQuery] = useState("");
  const [supportTopic, setSupportTopic] = useState("Ferry & Ticketing");
  const [supportName, setSupportName] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportMsg, setSupportMsg] = useState("");
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportResult, setSupportResult] = useState(
    null
  );
  const normalizedQuery = newsQuery.trim().toLowerCase();
  const filteredNews = newsEvents.filter((item) => {
    const matchCategory = categoryFilter === "all" || item.category === categoryFilter;
    const matchSearch = !normalizedQuery || item.title.toLowerCase().includes(normalizedQuery) || item.summary.toLowerCase().includes(normalizedQuery) || item.location.toLowerCase().includes(normalizedQuery);
    return matchCategory && matchSearch;
  });
  async function handleSupportSubmit(e) {
    e.preventDefault();
    setSupportResult(null);
    setSupportSubmitting(true);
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
    } finally {
      setSupportSubmitting(false);
    }
  }
  return <div className="space-y-8">
      {
    /* Events & News Section */
  }
      <section className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {t.newsSupportTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Official City of Toronto PF&amp;R public notices, seasonal waterfront events, and municipal 311 assistance.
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
    value={newsQuery}
    onChange={(e) => setNewsQuery(e.target.value)}
    placeholder="Search notices & events..."
    aria-label="Search events and public notices"
    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white w-52 sm:w-60"
  />
            </div>

            <div
    role="group"
    aria-label="Filter announcements by category"
    className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
  >
              {["all", "News", "Event", "Public Notice"].map((cat) => <button
    key={cat}
    type="button"
    onClick={() => setCategoryFilter(cat)}
    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${categoryFilter === cat ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"}`}
  >
                  {cat === "all" ? "All Updates" : cat}
                </button>)}
            </div>
          </div>
        </div>

        {filteredNews.length === 0 ? <div className="py-10 text-center space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No announcements match your selected category or search query.
            </p>
            <button
    type="button"
    onClick={() => {
      setCategoryFilter("all");
      setNewsQuery("");
    }}
    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg cursor-pointer"
  >
              Show All Notices
            </button>
          </div> : <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-700">
            {filteredNews.map((item, idx) => <article
    key={item.id}
    className={idx > 0 ? "pt-4 md:pt-0 md:pl-6 flex flex-col justify-between gap-3" : "flex flex-col justify-between gap-3"}
  >
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.category} · <span className="font-mono">{item.date}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-medium">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.location}</span>
                  </span>
                </div>
              </article>)}
          </div>}
      </section>

      {
    /* Contact & 311 Support + Terminal Accessibility Desk */
  }
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>Contact PF&amp;R &amp; 311 Support Desk</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Submit ferry ticketing inquiries, trail hazard reports, permit questions, or terminal accessibility requests directly to City 311 operations.
            </p>
          </div>

          <form onSubmit={handleSupportSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
    htmlFor="support-topic"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                  Inquiry Topic
                </label>
                <select
    id="support-topic"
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
                <label
    htmlFor="support-name"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                  Full Name
                </label>
                <input
    id="support-name"
    type="text"
    required
    value={supportName}
    onChange={(e) => setSupportName(e.target.value)}
    placeholder="Samira Hassan"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
              <div>
                <label
    htmlFor="support-email"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                  Email Address
                </label>
                <input
    id="support-email"
    type="email"
    required
    value={supportEmail}
    onChange={(e) => setSupportEmail(e.target.value)}
    placeholder="samira@example.ca"
    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
  />
              </div>
            </div>

            <div>
              <label
    htmlFor="support-msg"
    className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1"
  >
                Message
              </label>
              <textarea
    id="support-msg"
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
    disabled={supportSubmitting}
    className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-sky-700 hover:bg-slate-800 dark:hover:bg-sky-600 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer"
  >
              {supportSubmitting ? "Sending..." : "Send to PF&R 311 Desk"}
            </button>
          </form>
        </div>

        <aside className="lg:col-span-5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Terminal &amp; Citizen Service Directory
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Direct municipal touchpoints for ferry boarding assistance and park services.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-700 text-xs space-y-3">
            <div className="pb-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span>Jack Layton Ferry Terminal</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                9 Queens Quay West, Toronto, ON M5J 2H3 · Union Station TTC Streetcar 509 / 510
              </p>
            </div>

            <div className="py-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span>311 Toronto Municipal Support</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Dial <span className="font-mono font-semibold">311</span> (within Toronto) or{" "}
                <span className="font-mono font-semibold">416-392-2489</span> · Available 24/7 in 180+ languages.
              </p>
            </div>

            <div className="py-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Accessibility className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>AODA &amp; Boarding Assistance</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Step-free boarding ramps at Gates 1–4. Accessible Companion passes are issued at $0.00 CAD in the Ferry Booking module.
              </p>
            </div>

            <div className="pt-3 space-y-2">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                <span>Quick Self-Service Links</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
    type="button"
    onClick={onNavigateFerry}
    className="px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
  >
                  <Ship className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Live Ferry Schedules</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
    type="button"
    onClick={onNavigateParks}
    className="px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
  >
                  <Trees className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Parks &amp; Trail Status</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      </section>
    </div>;
};
export {
  EventsSupportView
};
