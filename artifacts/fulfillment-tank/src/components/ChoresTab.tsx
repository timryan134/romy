import { useEffect, useState } from "react";
import { TagChips, TagPicker } from "./TagPicker";

const BASE = import.meta.env.BASE_URL;

// ── Types ──────────────────────────────────────────────────────────────────────

type IntervalType = "daily" | "weekly" | "monthly" | "yearly" | "custom";

interface Chore {
  id: number;
  title: string;
  notes: string | null;
  intervalType: IntervalType;
  intervalDays: number | null;
  lastDoneAt: string | null;
  nextDueAt: string | null;
  tags: string | null;
  createdAt: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const INTERVAL_LABELS: Record<IntervalType, string> = {
  daily:   "Every day",
  weekly:  "Every week",
  monthly: "Every month",
  yearly:  "Every year",
  custom:  "Custom",
};

function intervalLabel(chore: Chore): string {
  if (chore.intervalType === "custom" && chore.intervalDays) {
    return `Every ${chore.intervalDays} day${chore.intervalDays !== 1 ? "s" : ""}`;
  }
  return INTERVAL_LABELS[chore.intervalType];
}

function daysUntilDue(chore: Chore): number | null {
  if (!chore.nextDueAt) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const due = new Date(chore.nextDueAt);
  due.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - now.getTime()) / 86_400_000);
}

function dueLabel(chore: Chore): { text: string; color: string } {
  const days = daysUntilDue(chore);
  if (days === null) return { text: "No schedule", color: "text-gray-600" };
  if (days < 0)     return { text: `Overdue by ${Math.abs(days)} day${Math.abs(days) !== 1 ? "s" : ""}`, color: "text-red-400" };
  if (days === 0)   return { text: "Due today",                color: "text-amber-400" };
  if (days === 1)   return { text: "Due tomorrow",             color: "text-amber-300" };
  if (days <= 3)    return { text: `Due in ${days} days`,      color: "text-amber-300" };
  return            { text: `Due in ${days} days`,              color: "text-gray-500" };
}

function urgencyOrder(chore: Chore): number {
  const days = daysUntilDue(chore);
  return days ?? 9999;
}

// ── Add Chore Form ─────────────────────────────────────────────────────────────

interface AddFormProps { onAdded: (chore: Chore) => void; onCancel: () => void; }

function AddForm({ onAdded, onCancel }: AddFormProps) {
  const [title, setTitle]               = useState("");
  const [intervalType, setIntervalType] = useState<IntervalType>("weekly");
  const [intervalDays, setIntervalDays] = useState(2);
  const [notes, setNotes]               = useState("");
  const [tags, setTags]                 = useState<string[]>([]);
  const [saving, setSaving]             = useState(false);
  const [error, setError]               = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setError("Title required"); return; }
    setSaving(true);
    setError("");
    try {
      const r = await fetch(`${BASE}api/chores`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(), intervalType, intervalDays,
          notes: notes.trim() || null,
          tags: tags.length ? tags : null,
        }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? "Failed"); return; }
      onAdded(d.chore);
    } catch { setError("Network error"); }
    finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} className="bg-[#13182a] border border-white/10 rounded-2xl p-5 space-y-4">
      <p className="text-sm font-semibold text-white">New Chore</p>

      <input
        autoFocus
        value={title} onChange={e => setTitle(e.target.value)}
        placeholder="e.g. Check water softener salt"
        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50"
      />

      {/* Interval selector */}
      <div className="space-y-2">
        <p className="text-xs text-gray-500">Repeat every</p>
        <div className="flex flex-wrap gap-2">
          {(["daily","weekly","monthly","yearly","custom"] as IntervalType[]).map(t => (
            <button
              key={t} type="button"
              onClick={() => setIntervalType(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                intervalType === t
                  ? "bg-violet-500/25 text-violet-300 border border-violet-500/40"
                  : "bg-white/5 text-gray-400 border border-white/8 hover:border-white/20"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {intervalType === "custom" && (
          <div className="flex items-center gap-2">
            <input
              type="number" min={1} max={365}
              value={intervalDays} onChange={e => setIntervalDays(Number(e.target.value))}
              className="w-20 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500/50"
            />
            <span className="text-sm text-gray-400">days</span>
          </div>
        )}
      </div>

      <textarea
        value={notes} onChange={e => setNotes(e.target.value)}
        placeholder="Notes (optional)"
        rows={2}
        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50 resize-none"
      />

      {/* Tag picker */}
      <TagPicker BASE={BASE} value={tags} onChange={setTags} />

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel}
          className="px-4 py-2 text-sm text-gray-500 hover:text-white transition-colors">
          Cancel
        </button>
        <button type="submit" disabled={saving}
          className="px-4 py-2 text-sm bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-xl transition-all">
          {saving ? "Adding…" : "Add Chore"}
        </button>
      </div>
    </form>
  );
}

// ── Chore Card ─────────────────────────────────────────────────────────────────

interface ChoreCardProps {
  chore: Chore;
  onDone: (id: number) => void;
  onDelete: (id: number) => void;
  markingDone: boolean;
}

function ChoreCard({ chore, onDone, onDelete, markingDone }: ChoreCardProps) {
  const { text, color } = dueLabel(chore);
  const days = daysUntilDue(chore);
  const overdue = days !== null && days < 0;
  const dueToday = days === 0;
  const soon = days !== null && days > 0 && days <= 3;

  return (
    <div className={`bg-[#13182a] border rounded-2xl px-5 py-4 flex items-start gap-4 group transition-all ${
      overdue  ? "border-red-500/25 bg-red-500/5"
      : dueToday ? "border-amber-500/25"
      : "border-white/8 hover:border-white/15"
    }`}>
      {/* Status dot */}
      <div className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
        overdue ? "bg-red-400" : dueToday ? "bg-amber-400 animate-pulse" : soon ? "bg-amber-300" : "bg-gray-700"
      }`} />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate">{chore.title}</p>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <span className="text-xs text-gray-600">{intervalLabel(chore)}</span>
          <span className="text-gray-700">·</span>
          <span className={`text-xs ${color}`}>{text}</span>
        </div>
        {chore.notes && (
          <p className="text-xs text-gray-600 mt-1 truncate">{chore.notes}</p>
        )}
        <TagChips tags={chore.tags} className="mt-2" />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => onDone(chore.id)}
          disabled={markingDone}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-emerald-400 border border-emerald-500/25 rounded-lg hover:bg-emerald-500/10 disabled:opacity-40 transition-all"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          Done
        </button>
        <button
          onClick={() => onDelete(chore.id)}
          className="opacity-0 group-hover:opacity-100 p-1.5 text-gray-600 hover:text-red-400 transition-all"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export function ChoresTab() {
  const [chores, setChores]     = useState<Chore[]>([]);
  const [loading, setLoading]   = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [markingDone, setMarkingDone] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${BASE}api/chores`, { credentials: "include" })
      .then(r => r.json())
      .then(d => setChores(d.chores ?? []))
      .finally(() => setLoading(false));
  }, []);

  async function markDone(id: number) {
    setMarkingDone(id);
    try {
      const r = await fetch(`${BASE}api/chores/${id}/done`, {
        method: "POST", credentials: "include",
      });
      const d = await r.json();
      if (r.ok) setChores(prev => prev.map(c => c.id === id ? d.chore : c).sort((a, b) => urgencyOrder(a) - urgencyOrder(b)));
    } finally { setMarkingDone(null); }
  }

  async function deleteChore(id: number) {
    await fetch(`${BASE}api/chores/${id}`, { method: "DELETE", credentials: "include" });
    setChores(prev => prev.filter(c => c.id !== id));
  }

  // Group chores
  const overdue  = chores.filter(c => (daysUntilDue(c) ?? 0) < 0);
  const dueToday = chores.filter(c => daysUntilDue(c) === 0);
  const upcoming = chores.filter(c => { const d = daysUntilDue(c); return d !== null && d > 0 && d <= 7; });
  const future   = chores.filter(c => (daysUntilDue(c) ?? 9999) > 7);

  function Section({ label, items, accent }: { label: string; items: Chore[]; accent: string }) {
    if (!items.length) return null;
    return (
      <div>
        <p className={`text-xs font-semibold uppercase tracking-widest mb-2 ${accent}`}>{label}</p>
        <div className="space-y-2">
          {items.map(c => (
            <ChoreCard
              key={c.id} chore={c}
              onDone={markDone} onDelete={deleteChore}
              markingDone={markingDone === c.id}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div data-dev-id="Chores.Page" className="space-y-6">
      {/* Header */}
      <div data-dev-id="Chores.Header" className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Chores</h2>
          <p className="text-sm text-gray-500 mt-0.5">Repeating household responsibilities</p>
        </div>
        <button
          data-dev-id="Chores.Header.AddButton"
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-1.5 px-4 py-2 text-sm bg-violet-600 hover:bg-violet-500 text-white rounded-xl transition-all"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Chore
        </button>
      </div>

      {showForm && (
        <AddForm
          onAdded={chore => {
            setChores(prev => [...prev, chore].sort((a, b) => urgencyOrder(a) - urgencyOrder(b)));
            setShowForm(false);
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {loading && <p className="text-sm text-gray-600 text-center py-12">Loading…</p>}

      {!loading && chores.length === 0 && !showForm && (
        <div className="text-center py-16 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mx-auto">
            <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </div>
          <p className="text-sm text-gray-500">No chores yet</p>
          <p className="text-xs text-gray-700">Add repeating tasks like "Walk Molly" or "Check water softener"</p>
        </div>
      )}

      {!loading && chores.length > 0 && (
        <div className="space-y-6">
          <Section label="Overdue"   items={overdue}  accent="text-red-400" />
          <Section label="Due Today" items={dueToday} accent="text-amber-400" />
          <Section label="This Week" items={upcoming} accent="text-gray-400" />
          <Section label="Upcoming"  items={future}   accent="text-gray-600" />
        </div>
      )}
    </div>
  );
}
