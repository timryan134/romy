import { useState, useEffect, useCallback } from "react";
import { TagChips } from "./TagPicker";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ReportSchedule {
  id: number;
  title: string;
  description: string | null;
  frequency: "daily" | "weekly" | "monthly";
  sendTime: string;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  deliveryChannel: "sms" | "email";
  recipientPhone: string | null;
  recipientEmail: string | null;
  tag: string | null;
  sections: string;
  active: boolean;
  lastSentAt: string | null;
  createdAt: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SECTION_OPTIONS: { id: string; label: string; icon: string; description: string }[] = [
  { id: "tasks",       label: "Tasks",       icon: "✅", description: "Completed & upcoming to-dos" },
  { id: "habits",      label: "Habits",      icon: "🔄", description: "Streak progress and completions" },
  { id: "goals",       label: "Goals",       icon: "⚡", description: "Goal status and progress" },
  { id: "chores",      label: "Chores",      icon: "🏠", description: "Overdue and upcoming household chores" },
  { id: "events",      label: "Events",      icon: "📅", description: "Upcoming appointments and occasions" },
  { id: "reminders",   label: "Reminders",   icon: "🔔", description: "Active reminders summary" },
  { id: "shopping",    label: "Shopping",    icon: "🛒", description: "Buy list items pending purchase" },
  { id: "fulfillment", label: "Fulfillment", icon: "❤️", description: "Fulfillment ratings and reflections" },
];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDINALS = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th",
  "11th", "12th", "13th", "14th", "15th", "16th", "17th", "18th", "19th", "20th",
  "21st", "22nd", "23rd", "24th", "25th", "26th", "27th", "28th", "29th", "30th", "31st"];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hr = h % 12 || 12;
  return `${hr}:${String(m).padStart(2, "0")} ${ampm}`;
}

function scheduleLabel(r: ReportSchedule): string {
  if (r.frequency === "daily") return `Every day at ${fmtTime(r.sendTime)}`;
  if (r.frequency === "weekly") {
    const day = r.dayOfWeek != null ? DAY_NAMES[r.dayOfWeek] : "Monday";
    return `Every ${day} at ${fmtTime(r.sendTime)}`;
  }
  if (r.frequency === "monthly") {
    const ord = r.dayOfMonth != null ? ORDINALS[r.dayOfMonth] : "1st";
    return `${ord} of each month at ${fmtTime(r.sendTime)}`;
  }
  return "";
}

function deliveryLabel(r: ReportSchedule): string {
  if (r.deliveryChannel === "sms")   return r.recipientPhone ? `SMS → ${r.recipientPhone}` : "SMS";
  if (r.deliveryChannel === "email") return r.recipientEmail ? `Email → ${r.recipientEmail}` : "Email";
  return r.deliveryChannel;
}

// ── Blank form ────────────────────────────────────────────────────────────────

const BLANK_FORM = {
  title: "",
  description: "",
  tag: "",
  frequency: "daily" as "daily" | "weekly" | "monthly",
  sendTime: "08:00",
  dayOfWeek: 1,
  dayOfMonth: 1,
  deliveryChannel: "sms" as "sms" | "email",
  recipientPhone: "",
  recipientEmail: "",
  sections: ["tasks", "habits"],
  active: true,
};

type FormState = typeof BLANK_FORM;

// ── Form component ────────────────────────────────────────────────────────────

function ReportForm({
  initial,
  onSave,
  onCancel,
  saving,
}: {
  initial: FormState;
  onSave: (f: FormState) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<FormState>(initial);

  function toggle(section: string) {
    setForm(f => ({
      ...f,
      sections: f.sections.includes(section)
        ? f.sections.filter(s => s !== section)
        : [...f.sections, section],
    }));
  }

  const valid = form.title.trim().length > 0 && form.sections.length > 0
    && (form.deliveryChannel === "sms" ? form.recipientPhone.trim().length > 0 : form.recipientEmail.trim().length > 0);

  return (
    <div className="space-y-5">
      {/* Title */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Report name</label>
        <input
          type="text"
          value={form.title}
          onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
          placeholder="e.g. Morning Briefing, Weekly Review"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20"
        />
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Description <span className="text-gray-600 font-normal">(optional)</span></label>
        <input
          type="text"
          value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="What is this report for?"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20"
        />
      </div>

      {/* Tag */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5">
          Tag <span className="text-gray-600 font-normal">(apply this to chores, tasks, habits, etc. to include them)</span>
        </label>
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-sm select-none">#</span>
          <input
            type="text"
            value={form.tag}
            onChange={e => setForm(f => ({ ...f, tag: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/--+/g, "-") }))}
            placeholder="wife-check-in"
            className="w-full pl-7 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-violet-300 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20"
          />
        </div>
        {form.tag && (
          <p className="text-[10px] text-gray-600 mt-1">Items tagged <span className="text-violet-400">#{form.tag}</span> will be included in this report.</p>
        )}
      </div>

      {/* Frequency */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Frequency</label>
        <div className="flex gap-2">
          {(["daily", "weekly", "monthly"] as const).map(f => (
            <button
              key={f}
              onClick={() => setForm(s => ({ ...s, frequency: f }))}
              className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all capitalize ${
                form.frequency === f
                  ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                  : "bg-white/4 text-gray-500 border-white/8 hover:text-gray-300 hover:bg-white/8"
              }`}
            >{f}</button>
          ))}
        </div>
      </div>

      {/* Day selector */}
      {form.frequency === "weekly" && (
        <div>
          <label className="block text-xs font-semibold text-gray-400 mb-1.5">Day of week</label>
          <div className="flex gap-1.5 flex-wrap">
            {DAY_NAMES.map((d, i) => (
              <button
                key={d}
                onClick={() => setForm(f => ({ ...f, dayOfWeek: i }))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  form.dayOfWeek === i
                    ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                    : "bg-white/4 text-gray-500 border-white/8 hover:text-gray-300"
                }`}
              >{d.slice(0, 3)}</button>
            ))}
          </div>
        </div>
      )}

      {form.frequency === "monthly" && (
        <div>
          <label className="block text-xs font-semibold text-gray-400 mb-1.5">Day of month</label>
          <select
            value={form.dayOfMonth}
            onChange={e => setForm(f => ({ ...f, dayOfMonth: Number(e.target.value) }))}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500/50"
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
              <option key={d} value={d}>{ORDINALS[d]}</option>
            ))}
          </select>
        </div>
      )}

      {/* Time */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Send time</label>
        <input
          type="time"
          value={form.sendTime}
          onChange={e => setForm(f => ({ ...f, sendTime: e.target.value }))}
          className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20"
        />
      </div>

      {/* Delivery */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Deliver via</label>
        <div className="flex gap-2 mb-3">
          {(["sms", "email"] as const).map(ch => (
            <button
              key={ch}
              onClick={() => setForm(f => ({ ...f, deliveryChannel: ch }))}
              className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all uppercase tracking-wide ${
                form.deliveryChannel === ch
                  ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                  : "bg-white/4 text-gray-500 border-white/8 hover:text-gray-300 hover:bg-white/8"
              }`}
            >{ch}</button>
          ))}
        </div>
        {form.deliveryChannel === "sms" ? (
          <input
            type="tel"
            value={form.recipientPhone}
            onChange={e => setForm(f => ({ ...f, recipientPhone: e.target.value }))}
            placeholder="+1 555 000 0000"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20"
          />
        ) : (
          <input
            type="email"
            value={form.recipientEmail}
            onChange={e => setForm(f => ({ ...f, recipientEmail: e.target.value }))}
            placeholder="name@example.com"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20"
          />
        )}
      </div>

      {/* Sections */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-2">What to include</label>
        <div className="grid grid-cols-2 gap-2">
          {SECTION_OPTIONS.map(s => {
            const on = form.sections.includes(s.id);
            return (
              <button
                key={s.id}
                onClick={() => toggle(s.id)}
                className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                  on
                    ? "bg-violet-600/15 border-violet-500/30 text-white"
                    : "bg-white/4 border-white/8 text-gray-500 hover:text-gray-300 hover:bg-white/7"
                }`}
              >
                <span className="text-base leading-none mt-0.5">{s.icon}</span>
                <div>
                  <div className="text-xs font-semibold">{s.label}</div>
                  <div className="text-[10px] text-gray-500 leading-tight mt-0.5">{s.description}</div>
                </div>
                {on && (
                  <svg className="w-3.5 h-3.5 text-violet-400 ml-auto shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
        {form.sections.length === 0 && (
          <p className="text-xs text-rose-400 mt-1.5">Select at least one section.</p>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <button
          onClick={onCancel}
          className="flex-1 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:text-gray-300 bg-white/5 hover:bg-white/8 border border-white/8 transition-all"
        >Cancel</button>
        <button
          disabled={!valid || saving}
          onClick={() => onSave(form)}
          className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white border border-violet-500/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >{saving ? "Saving…" : "Save report"}</button>
      </div>
    </div>
  );
}

// ── Main tab ──────────────────────────────────────────────────────────────────

export default function ReportsTab({ BASE }: { BASE: string }) {
  const [reports, setReports]       = useState<ReportSchedule[]>([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [editing, setEditing]       = useState<ReportSchedule | null>(null);
  const [saving, setSaving]         = useState(false);
  const [deleting, setDeleting]     = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${BASE}api/reports`, { credentials: "include" });
      const d = await r.json();
      setReports(d.reports ?? []);
    } finally {
      setLoading(false);
    }
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  async function handleSave(form: FormState) {
    setSaving(true);
    try {
      const body = {
        ...form,
        sections: form.sections,
        description: form.description.trim() || null,
        tag: form.tag.trim() || null,
        recipientPhone: form.recipientPhone.trim() || null,
        recipientEmail: form.recipientEmail.trim() || null,
        dayOfWeek: form.frequency === "weekly"  ? form.dayOfWeek  : null,
        dayOfMonth: form.frequency === "monthly" ? form.dayOfMonth : null,
      };
      if (editing) {
        await fetch(`${BASE}api/reports/${editing.id}`, {
          method: "PUT", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } else {
        await fetch(`${BASE}api/reports`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      }
      setShowForm(false);
      setEditing(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(r: ReportSchedule) {
    await fetch(`${BASE}api/reports/${r.id}`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !r.active }),
    });
    setReports(prev => prev.map(x => x.id === r.id ? { ...x, active: !r.active } : x));
  }

  async function handleDelete(id: number) {
    setDeleting(id);
    try {
      await fetch(`${BASE}api/reports/${id}`, { method: "DELETE", credentials: "include" });
      setReports(prev => prev.filter(r => r.id !== id));
    } finally {
      setDeleting(null);
    }
  }

  function openEdit(r: ReportSchedule) {
    const sections = r.sections ? r.sections.split(",").map(s => s.trim()).filter(Boolean) : [];
    setEditing(r);
    setShowForm(true);
  }

  function formInitial(): FormState {
    if (!editing) return BLANK_FORM;
    const sections = editing.sections ? editing.sections.split(",").map(s => s.trim()).filter(Boolean) : [];
    return {
      title:           editing.title,
      description:     editing.description ?? "",
      tag:             editing.tag ?? "",
      frequency:       editing.frequency as FormState["frequency"],
      sendTime:        editing.sendTime,
      dayOfWeek:       editing.dayOfWeek ?? 1,
      dayOfMonth:      editing.dayOfMonth ?? 1,
      deliveryChannel: editing.deliveryChannel as FormState["deliveryChannel"],
      recipientPhone:  editing.recipientPhone ?? "",
      recipientEmail:  editing.recipientEmail ?? "",
      sections,
      active:          editing.active,
    };
  }

  const FREQ_COLORS: Record<string, string> = {
    daily:   "text-sky-400 bg-sky-500/10 border-sky-500/20",
    weekly:  "text-violet-400 bg-violet-500/10 border-violet-500/20",
    monthly: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="text-gray-600 text-sm animate-pulse">Loading reports…</div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Reports</h2>
          <p className="text-sm text-gray-500 mt-0.5">Romy sends scheduled digests — daily, weekly, or monthly — covering anything in your household.</p>
        </div>
        {!showForm && (
          <button
            onClick={() => { setEditing(null); setShowForm(true); }}
            className="shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white border border-violet-500/30 transition-all"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New report
          </button>
        )}
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-white/4 border border-white/8 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">
            {editing ? "Edit report" : "Create a report"}
          </h3>
          <ReportForm
            initial={formInitial()}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditing(null); }}
            saving={saving}
          />
        </div>
      )}

      {/* List */}
      {!showForm && reports.length === 0 && (
        <div className="text-center py-16 text-gray-600">
          <div className="text-4xl mb-3">📋</div>
          <p className="text-sm font-medium text-gray-500">No reports yet</p>
          <p className="text-xs mt-1 text-gray-600">Create one and Romy will send you regular updates.</p>
        </div>
      )}

      {!showForm && reports.length > 0 && (
        <div className="space-y-3">
          {reports.map(r => {
            const sections = r.sections ? r.sections.split(",").map(s => s.trim()).filter(Boolean) : [];
            return (
              <div key={r.id} className={`group bg-white/4 border rounded-2xl p-4 transition-all ${r.active ? "border-white/8" : "border-white/4 opacity-60"}`}>
                <div className="flex items-start gap-3">
                  {/* Active toggle */}
                  <button
                    onClick={() => toggleActive(r)}
                    className={`mt-0.5 shrink-0 w-9 h-5 rounded-full border transition-all ${
                      r.active ? "bg-violet-600 border-violet-500" : "bg-white/8 border-white/12"
                    }`}
                  >
                    <div className={`w-3.5 h-3.5 bg-white rounded-full shadow transition-all mx-auto ${r.active ? "translate-x-[7px]" : "-translate-x-[5px]"}`} />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white truncate">{r.title}</span>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border capitalize ${FREQ_COLORS[r.frequency]}`}>
                        {r.frequency}
                      </span>
                      {r.tag && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/25">
                          #{r.tag}
                        </span>
                      )}
                    </div>
                    {r.description && (
                      <p className="text-xs text-gray-500 mt-0.5">{r.description}</p>
                    )}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5">
                      <span className="text-xs text-gray-500">
                        <span className="text-gray-600">⏰</span> {scheduleLabel(r)}
                      </span>
                      <span className="text-xs text-gray-500">
                        <span className="text-gray-600">📤</span> {deliveryLabel(r)}
                      </span>
                    </div>
                    {/* Section chips */}
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {sections.map(sec => {
                        const opt = SECTION_OPTIONS.find(o => o.id === sec);
                        return opt ? (
                          <span key={sec} className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/6 text-gray-400 border border-white/8">
                            {opt.icon} {opt.label}
                          </span>
                        ) : null;
                      })}
                    </div>
                    {r.lastSentAt && (
                      <p className="text-[10px] text-gray-600 mt-2">
                        Last sent {new Date(r.lastSentAt).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      onClick={() => openEdit(r)}
                      className="p-1.5 rounded-lg text-gray-600 hover:text-white hover:bg-white/8 transition-all"
                      title="Edit"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDelete(r.id)}
                      disabled={deleting === r.id}
                      className="p-1.5 rounded-lg text-gray-600 hover:text-rose-400 hover:bg-rose-500/10 transition-all disabled:opacity-40"
                      title="Delete"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
