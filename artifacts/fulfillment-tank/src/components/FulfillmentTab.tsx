import { useState, useEffect } from "react";

type FulfillmentNeed = {
  id: number;
  name: string;
  frequencyCount: number;
  frequencyUnit: string;
  durationMinutes?: number | null;
  notes?: string | null;
  createdAt: string;
};

const UNIT_LABELS: Record<string, string> = { day: "day", week: "week", month: "month" };

function durationLabel(minutes?: number | null) {
  if (!minutes) return null;
  if (minutes < 60) return `${minutes}min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

function scheduleLabel(need: FulfillmentNeed) {
  const dur = durationLabel(need.durationMinutes);
  const freq = `${need.frequencyCount}× per ${UNIT_LABELS[need.frequencyUnit] ?? need.frequencyUnit}`;
  return dur ? `${dur} · ${freq}` : freq;
}

// ── Duration picker ────────────────────────────────────────────────────────────
function DurationInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  const sel = "bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors appearance-none cursor-pointer [color-scheme:dark]";
  return (
    <div className="flex gap-2">
      <select value={hours} onChange={e => onChange(Number(e.target.value) * 60 + mins)} className={sel}>
        {Array.from({ length: 13 }, (_, i) => <option key={i} value={i}>{i}h</option>)}
      </select>
      <select value={mins} onChange={e => onChange(hours * 60 + Number(e.target.value))} className={sel}>
        {[0, 15, 30, 45].map(m => <option key={m} value={m}>{m}min</option>)}
      </select>
    </div>
  );
}

// ── Need Form (create/edit) ────────────────────────────────────────────────────
function NeedForm({
  initial, BASE, onSaved, onCancel,
}: {
  initial?: FulfillmentNeed;
  BASE: string;
  onSaved: (need: FulfillmentNeed) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [freqCount, setFreqCount] = useState(initial?.frequencyCount ?? 1);
  const [freqUnit, setFreqUnit] = useState(initial?.frequencyUnit ?? "week");
  const [durMins, setDurMins] = useState(initial?.durationMinutes ?? 0);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-purple-500 transition-colors";
  const selCls = "bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors appearance-none cursor-pointer [color-scheme:dark]";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError("Give this need a name."); return; }
    setSaving(true); setError(null);
    const body = {
      name,
      frequencyCount: freqCount,
      frequencyUnit: freqUnit,
      durationMinutes: durMins > 0 ? durMins : null,
      notes: notes.trim() || null,
    };
    try {
      const res = await fetch(
        `${BASE}api/fulfillment-needs${initial ? `/${initial.id}` : ""}`,
        {
          method: initial ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      onSaved(data.need);
    } catch (err: any) {
      setError(err.message ?? "Failed to save.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-[#13182a] border border-white/10 rounded-2xl p-6 space-y-5">
      <p className="text-sm font-semibold text-white">{initial ? "Edit need" : "Add a need"}</p>

      {/* Name */}
      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">What do I need?</label>
        <input
          className={inputCls}
          placeholder="e.g. Alone time, Play cards, Exercise…"
          value={name}
          onChange={e => setName(e.target.value)}
          autoFocus
        />
      </div>

      {/* Frequency */}
      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">How often?</label>
        <div className="flex items-center gap-2">
          <select value={freqCount} onChange={e => setFreqCount(Number(e.target.value))} className={selCls}>
            {[1,2,3,4,5,6,7,10,14,21,30].map(n => <option key={n} value={n}>{n}×</option>)}
          </select>
          <span className="text-gray-500 text-sm">per</span>
          <select value={freqUnit} onChange={e => setFreqUnit(e.target.value)} className={selCls}>
            <option value="day">day</option>
            <option value="week">week</option>
            <option value="month">month</option>
          </select>
        </div>
      </div>

      {/* Duration */}
      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Minimum duration per session <span className="normal-case text-gray-600">(optional)</span></label>
        <DurationInput value={durMins} onChange={setDurMins} />
      </div>

      {/* Notes */}
      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Notes <span className="normal-case text-gray-600">(rant freely)</span></label>
        <textarea
          className={`${inputCls} resize-none`}
          rows={3}
          placeholder="Why this matters, what it looks like, anything else…"
          value={notes}
          onChange={e => setNotes(e.target.value)}
        />
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel}
          className="flex-1 py-2.5 text-sm text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors">
          Cancel
        </button>
        <button type="submit" disabled={saving}
          className="flex-1 py-2.5 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 rounded-xl transition-colors">
          {saving ? "Saving…" : initial ? "Save changes" : "Add need"}
        </button>
      </div>
    </form>
  );
}

// ── Need Card ──────────────────────────────────────────────────────────────────
function NeedCard({
  need, BASE, onUpdated, onDeleted,
}: {
  need: FulfillmentNeed;
  BASE: string;
  onUpdated: (n: FulfillmentNeed) => void;
  onDeleted: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!confirm(`Delete "${need.name}"?`)) return;
    setDeleting(true);
    await fetch(`${BASE}api/fulfillment-needs/${need.id}`, { method: "DELETE", credentials: "include" });
    onDeleted();
  }

  if (editing) return (
    <NeedForm
      initial={need}
      BASE={BASE}
      onSaved={n => { onUpdated(n); setEditing(false); }}
      onCancel={() => setEditing(false)}
    />
  );

  return (
    <div className="bg-[#13182a] border border-white/8 rounded-2xl p-5">
      <div className="flex items-start gap-3">
        {/* Pulse dot */}
        <div className="mt-1 w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0 ring-4 ring-purple-500/20" />
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-base leading-snug">{need.name}</p>
          <p className="text-sm text-purple-300/80 mt-0.5">{scheduleLabel(need)}</p>
          {need.notes && (
            <div className="mt-2">
              <button
                onClick={() => setExpanded(p => !p)}
                className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
              >
                {expanded ? "▲ Hide notes" : "▼ Show notes"}
              </button>
              {expanded && (
                <p className="mt-2 text-sm text-gray-400 whitespace-pre-wrap border-l-2 border-white/10 pl-3">
                  {need.notes}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={() => setEditing(true)}
            className="text-xs text-gray-600 hover:text-gray-300 px-2 py-1 rounded-lg hover:bg-white/5 transition-colors">
            Edit
          </button>
          <button onClick={handleDelete} disabled={deleting}
            className="text-xs text-gray-600 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-white/5 transition-colors disabled:opacity-40">
            {deleting ? "…" : "✕"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main FulfillmentTab ────────────────────────────────────────────────────────
export function FulfillmentTab() {
  const BASE = import.meta.env.BASE_URL;
  const [needs, setNeeds] = useState<FulfillmentNeed[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/fulfillment-needs`, { credentials: "include" })
      .then(r => r.json()).then(d => setNeeds(d.needs ?? [])).finally(() => setLoading(false));
  }, [BASE]);

  if (loading) return <p className="text-sm text-gray-600 text-center py-12">Loading…</p>;

  return (
    <div data-dev-id="Fulfillment.Page" className="max-w-2xl mx-auto">
      {/* Header */}
      <div data-dev-id="Fulfillment.Header" className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Fulfillment</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {needs.length === 0
              ? "Define what you need to feel whole."
              : `${needs.length} need${needs.length !== 1 ? "s" : ""} defined`}
          </p>
        </div>
        {!showForm && (
          <button
            data-dev-id="Fulfillment.Header.AddNeedButton"
            onClick={() => setShowForm(true)}
            className="px-4 py-2 text-sm font-medium bg-purple-600 hover:bg-purple-500 text-white rounded-xl transition-colors"
          >
            + Add need
          </button>
        )}
      </div>

      {/* Add form */}
      {showForm && (
        <div className="mb-4">
          <NeedForm
            BASE={BASE}
            onSaved={n => { setNeeds(prev => [...prev, n]); setShowForm(false); }}
            onCancel={() => setShowForm(false)}
          />
        </div>
      )}

      {/* Empty state */}
      {needs.length === 0 && !showForm && (
        <div className="text-center py-16 bg-[#13182a] border border-white/8 rounded-2xl">
          <div className="text-4xl mb-3">🌱</div>
          <p className="text-gray-400 font-medium">No needs defined yet</p>
          <p className="text-sm text-gray-600 mt-1 max-w-xs mx-auto">
            Start by naming something you need — alone time, exercise, creative work — and how often.
          </p>
          <button onClick={() => setShowForm(true)}
            className="mt-4 px-5 py-2.5 text-sm font-medium bg-purple-600 hover:bg-purple-500 text-white rounded-xl transition-colors">
            Add your first need
          </button>
        </div>
      )}

      {/* Need cards */}
      <div data-dev-id="Fulfillment.NeedsList" className="space-y-3">
        {needs.map(need => (
          <NeedCard
            key={need.id}
            need={need}
            BASE={BASE}
            onUpdated={updated => setNeeds(prev => prev.map(n => n.id === updated.id ? updated : n))}
            onDeleted={() => setNeeds(prev => prev.filter(n => n.id !== need.id))}
          />
        ))}
      </div>
    </div>
  );
}
