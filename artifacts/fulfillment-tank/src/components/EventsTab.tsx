import { useState, useEffect } from "react";

type Event = {
  id: number;
  contactId: number;
  title: string;
  location: string | null;
  startTime: string | null;
  endTime: string | null;
  isRepeating: boolean;
  dayOfWeek: number | null; // 1=Mon…7=Sun
  eventDate: string | null; // YYYY-MM-DD
  notes: string | null;
  createdAt: string;
};

const DOW: Record<number, string> = { 1:"Monday",2:"Tuesday",3:"Wednesday",4:"Thursday",5:"Friday",6:"Saturday",7:"Sunday" };
const DOW_SHORT: Record<number, string> = { 1:"Mon",2:"Tue",3:"Wed",4:"Thu",5:"Fri",6:"Sat",7:"Sun" };
const DAYS = [1,2,3,4,5,6,7] as const;

function fmt(date: string) {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function fmt12(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${ampm}`;
}
function todayStr() { return new Date().toISOString().slice(0, 10); }

const inp = "bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";
const btn = "px-3 py-1.5 rounded-lg text-xs font-medium transition-all";

export default function EventsTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form
  const [fTitle, setFTitle] = useState("");
  const [fLocation, setFLocation] = useState("");
  const [fStart, setFStart] = useState("");
  const [fEnd, setFEnd] = useState("");
  const [fIsRepeating, setFIsRepeating] = useState(false);
  const [fDay, setFDay] = useState<number>(1);
  const [fDate, setFDate] = useState("");
  const [fNotes, setFNotes] = useState("");

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/events`, { credentials: "include" })
      .then(r => r.json()).then(d => setEvents(d.events ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  function resetForm() {
    setFTitle(""); setFLocation(""); setFStart(""); setFEnd("");
    setFIsRepeating(false); setFDay(1); setFDate(""); setFNotes(""); setAdding(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!fTitle.trim()) return;
    setSaving(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/events`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: fTitle.trim(),
        location: fLocation.trim() || null,
        startTime: fStart || null,
        endTime: fEnd || null,
        isRepeating: fIsRepeating,
        dayOfWeek: fIsRepeating ? fDay : null,
        eventDate: !fIsRepeating && fDate ? fDate : null,
        notes: fNotes.trim() || null,
      }),
    });
    const data = await res.json();
    if (data.event) { setEvents(ev => [...ev, data.event]); resetForm(); }
    setSaving(false);
  }

  async function del(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/events/${id}`, { method: "DELETE", credentials: "include" });
    setEvents(ev => ev.filter(e => e.id !== id));
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-12">Loading…</p>;

  const repeating = events.filter(e => e.isRepeating).sort((a, b) => (a.dayOfWeek ?? 8) - (b.dayOfWeek ?? 8));
  const today = todayStr();
  const upcoming = events
    .filter(e => !e.isRepeating)
    .sort((a, b) => (a.eventDate ?? "9999").localeCompare(b.eventDate ?? "9999"));
  const futureEvents = upcoming.filter(e => !e.eventDate || e.eventDate >= today);
  const pastEvents = upcoming.filter(e => e.eventDate && e.eventDate < today);

  function EventRow({ event }: { event: Event }) {
    const timeStr = event.startTime
      ? event.endTime ? `${fmt12(event.startTime)} – ${fmt12(event.endTime)}` : fmt12(event.startTime)
      : null;

    return (
      <div className="flex items-start gap-3 px-3 py-2.5 rounded-xl bg-white/3 hover:bg-white/5 group transition-colors">
        {/* Dot */}
        <div className="w-1.5 h-1.5 rounded-full bg-indigo-400/60 shrink-0 mt-2" />
        {/* Content */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-100 leading-snug">{event.title}</p>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            {event.isRepeating && event.dayOfWeek && (
              <span className="text-xs text-indigo-300/60 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                </svg>
                Every {DOW[event.dayOfWeek]}
              </span>
            )}
            {!event.isRepeating && event.eventDate && (
              <span className="text-xs text-gray-500 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                </svg>
                {event.eventDate === today ? "Today" : fmt(event.eventDate)}
              </span>
            )}
            {timeStr && (
              <span className="text-xs text-gray-500 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                {timeStr}
              </span>
            )}
            {event.location && (
              <span className="text-xs text-gray-600 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
                </svg>
                {event.location}
              </span>
            )}
          </div>
        </div>
        {/* Delete */}
        <button onClick={() => del(event.id)}
          className="text-gray-700 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-xs shrink-0 mt-0.5">✕</button>
      </div>
    );
  }

  return (
    <div data-dev-id="Events.Page" className="space-y-6">
      {/* Header */}
      <div data-dev-id="Events.Header" className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Events</h2>
          <p className="text-xs text-gray-500 mt-0.5">Things you need to be at</p>
        </div>
        {!adding && (
          <button data-dev-id="Events.Header.AddEventButton" onClick={() => setAdding(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium bg-indigo-600/20 text-indigo-300 border border-indigo-500/20 hover:bg-indigo-600/30 transition-all">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/>
            </svg>
            Add Event
          </button>
        )}
      </div>

      {/* Add form */}
      {adding && (
        <form onSubmit={save} className="space-y-3 bg-white/3 rounded-2xl p-4 border border-white/8">
          <input autoFocus value={fTitle} onChange={e => setFTitle(e.target.value)}
            placeholder="Event name" className={`${inp} w-full`} />
          <input value={fLocation} onChange={e => setFLocation(e.target.value)}
            placeholder="Location (optional)" className={`${inp} w-full`} />

          {/* Times */}
          <div className="flex gap-2">
            <div className="flex-1">
              <p className="text-xs text-gray-600 mb-1">Start time</p>
              <input type="time" value={fStart} onChange={e => setFStart(e.target.value)}
                className={`${inp} w-full [color-scheme:dark]`} />
            </div>
            <div className="flex-1">
              <p className="text-xs text-gray-600 mb-1">End time</p>
              <input type="time" value={fEnd} onChange={e => setFEnd(e.target.value)}
                className={`${inp} w-full [color-scheme:dark]`} />
            </div>
          </div>

          {/* Repeating toggle */}
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setFIsRepeating(v => !v)}
              className={`relative w-9 h-5 rounded-full transition-all shrink-0 ${fIsRepeating ? "bg-indigo-600" : "bg-white/10"}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${fIsRepeating ? "translate-x-4" : ""}`}/>
            </button>
            <span className="text-sm text-gray-400">
              {fIsRepeating ? <span className="text-indigo-400">Repeating weekly</span> : "One-time event"}
            </span>
          </div>

          {/* Repeating: day picker */}
          {fIsRepeating && (
            <div className="flex gap-1.5 flex-wrap">
              {DAYS.map(d => (
                <button key={d} type="button" onClick={() => setFDay(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${fDay === d ? "bg-indigo-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}>
                  {DOW_SHORT[d]}
                </button>
              ))}
            </div>
          )}

          {/* One-time: date picker */}
          {!fIsRepeating && (
            <input type="date" value={fDate} onChange={e => setFDate(e.target.value)}
              className={`${inp} [color-scheme:dark]`} />
          )}

          <div className="flex gap-2 justify-end pt-1">
            <button type="button" onClick={resetForm} className={`${btn} text-gray-500 hover:text-white bg-white/5 hover:bg-white/10`}>Cancel</button>
            <button type="submit" disabled={saving || !fTitle.trim()} className={`${btn} text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40`}>
              {saving ? "Saving…" : "Add Event"}
            </button>
          </div>
        </form>
      )}

      {/* Repeating events */}
      {repeating.length > 0 && (
        <div data-dev-id="Events.RepeatingSection" className="space-y-2">
          <p className="text-[11px] uppercase tracking-widest text-gray-600 font-semibold flex items-center gap-2">
            <svg className="w-3.5 h-3.5 text-indigo-500/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
            </svg>
            Repeating
          </p>
          <div className="space-y-1">
            {repeating.map(e => <EventRow key={e.id} event={e} />)}
          </div>
        </div>
      )}

      {/* Upcoming one-time events */}
      {futureEvents.length > 0 && (
        <div data-dev-id="Events.UpcomingSection" className="space-y-2">
          <p className="text-[11px] uppercase tracking-widest text-gray-600 font-semibold flex items-center gap-2">
            <svg className="w-3.5 h-3.5 text-indigo-500/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
            Upcoming
          </p>
          <div className="space-y-1">
            {futureEvents.map(e => <EventRow key={e.id} event={e} />)}
          </div>
        </div>
      )}

      {/* Past events */}
      {pastEvents.length > 0 && (
        <div data-dev-id="Events.PastSection" className="space-y-2">
          <p className="text-[11px] uppercase tracking-widest text-gray-600 font-semibold">Past</p>
          <div className="space-y-1 opacity-40">
            {pastEvents.map(e => <EventRow key={e.id} event={e} />)}
          </div>
        </div>
      )}

      {events.length === 0 && !adding && (
        <p className="text-sm text-gray-600 text-center py-10 italic">No events yet — add one above</p>
      )}
    </div>
  );
}
