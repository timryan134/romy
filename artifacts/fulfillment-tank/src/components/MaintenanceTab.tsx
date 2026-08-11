import { useState, useEffect } from "react";

type MaintenanceItem = {
  id: number;
  name: string;
  category: string | null;
  frequencyDays: number | null;
  lastDoneAt: string | null;
  notes: string | null;
};

const BLANK = { name: "", category: "", frequencyDays: "" as string | number, lastDoneAt: "", notes: "" };

const CATEGORIES = ["HVAC", "Lawn", "Plumbing", "Electrical", "Pest Control", "Roof", "Gutters", "Appliances", "Exterior", "Other"];

const FREQ_PRESETS = [
  { label: "Weekly", days: 7 },
  { label: "Monthly", days: 30 },
  { label: "Quarterly", days: 90 },
  { label: "Biannually", days: 180 },
  { label: "Yearly", days: 365 },
];

const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors";

function daysUntilDue(item: MaintenanceItem): number | null {
  if (!item.lastDoneAt || !item.frequencyDays) return null;
  const last = new Date(item.lastDoneAt).getTime();
  const due = last + item.frequencyDays * 86400000;
  return Math.ceil((due - Date.now()) / 86400000);
}

function dueLabel(days: number | null): { text: string; cls: string } {
  if (days === null) return { text: "No schedule", cls: "text-gray-600" };
  if (days < 0) return { text: `${Math.abs(days)}d overdue`, cls: "text-red-400" };
  if (days === 0) return { text: "Due today", cls: "text-orange-400" };
  if (days <= 7) return { text: `Due in ${days}d`, cls: "text-yellow-400" };
  return { text: `Due in ${days}d`, cls: "text-gray-500" };
}

export function MaintenanceTab({ BASE }: { BASE: string }) {
  const [items, setItems] = useState<MaintenanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MaintenanceItem | null>(null);
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const [markingDone, setMarkingDone] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${BASE}api/maintenance`, { credentials: "include" })
      .then(r => r.json())
      .then(d => { setItems(d.items ?? []); setLoading(false); });
  }, [BASE]);

  function openAdd() {
    setForm(BLANK); setEditing(null); setShowForm(true);
  }
  function openEdit(item: MaintenanceItem) {
    setForm({
      name: item.name,
      category: item.category ?? "",
      frequencyDays: item.frequencyDays ?? "",
      lastDoneAt: item.lastDoneAt ? item.lastDoneAt.split("T")[0] : "",
      notes: item.notes ?? "",
    });
    setEditing(item); setShowForm(true);
  }

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    const url = editing ? `${BASE}api/maintenance/${editing.id}` : `${BASE}api/maintenance`;
    const method = editing ? "PUT" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        name: form.name.trim(),
        category: form.category || null,
        frequencyDays: form.frequencyDays ? Number(form.frequencyDays) : null,
        lastDoneAt: form.lastDoneAt || null,
        notes: form.notes.trim() || null,
      }),
    });
    const row: MaintenanceItem = await res.json();
    setItems(prev => editing ? prev.map(x => x.id === row.id ? row : x) : [...prev, row]);
    setShowForm(false); setSaving(false);
  }

  async function markDone(id: number) {
    setMarkingDone(id);
    const res = await fetch(`${BASE}api/maintenance/${id}/done`, { method: "POST", credentials: "include" });
    const row: MaintenanceItem = await res.json();
    setItems(prev => prev.map(x => x.id === row.id ? row : x));
    setMarkingDone(null);
  }

  async function handleDelete(id: number) {
    await fetch(`${BASE}api/maintenance/${id}`, { method: "DELETE", credentials: "include" });
    setItems(prev => prev.filter(x => x.id !== id));
  }

  // Sort: overdue first, then by days until due asc, then no-schedule last
  const sorted = [...items].sort((a, b) => {
    const da = daysUntilDue(a) ?? 99999;
    const db2 = daysUntilDue(b) ?? 99999;
    return da - db2;
  });

  if (loading) return <p className="text-sm text-gray-600 text-center py-12">Loading…</p>;

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Maintenance</h2>
          <p className="text-sm text-gray-500 mt-0.5">{items.length} item{items.length !== 1 ? "s" : ""} tracked</p>
        </div>
        <button onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white rounded-xl transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          Add item
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6 mb-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">{editing ? "Edit item" : "New maintenance item"}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Name *</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Change HVAC filter" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Category</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                className={inputCls}>
                <option value="">None</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Frequency</label>
              <select value={form.frequencyDays} onChange={e => setForm(f => ({ ...f, frequencyDays: e.target.value }))}
                className={inputCls}>
                <option value="">No schedule</option>
                {FREQ_PRESETS.map(p => <option key={p.days} value={p.days}>{p.label}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Last done</label>
              <input type="date" value={form.lastDoneAt} onChange={e => setForm(f => ({ ...f, lastDoneAt: e.target.value }))} className={inputCls} />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Notes</label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Brand, vendor, details…" className={inputCls + " resize-none"} />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={() => setShowForm(false)} className="flex-1 py-2.5 text-sm text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors">Cancel</button>
            <button onClick={handleSave} disabled={saving || !form.name.trim()} className="flex-1 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40 rounded-xl transition-colors">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}

      {/* Empty */}
      {items.length === 0 && !showForm && (
        <div className="text-center py-16 text-gray-600">
          <svg className="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p className="text-sm">No maintenance items yet</p>
        </div>
      )}

      {/* List */}
      <div className="space-y-2">
        {sorted.map(item => {
          const days = daysUntilDue(item);
          const due = dueLabel(days);
          return (
            <div key={item.id} className="bg-[#13182a] border border-white/8 rounded-2xl px-5 py-4 flex items-center gap-4">
              {/* Status dot */}
              <div className={`w-2 h-2 rounded-full shrink-0 ${days !== null && days < 0 ? "bg-red-400" : days !== null && days <= 7 ? "bg-yellow-400" : "bg-gray-700"}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-white truncate">{item.name}</p>
                  {item.category && (
                    <span className="text-[10px] text-gray-500 bg-white/5 px-2 py-0.5 rounded-full shrink-0">{item.category}</span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className={`text-xs ${due.cls}`}>{due.text}</span>
                  {item.lastDoneAt && (
                    <span className="text-xs text-gray-600">
                      Last: {new Date(item.lastDoneAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                {item.notes && <p className="text-xs text-gray-600 mt-1 truncate">{item.notes}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => markDone(item.id)}
                  disabled={markingDone === item.id}
                  className="px-3 py-1.5 text-xs font-medium text-green-400 bg-green-400/8 hover:bg-green-400/15 rounded-lg transition-colors disabled:opacity-40"
                  title="Mark done today"
                >
                  {markingDone === item.id ? "…" : "✓ Done"}
                </button>
                <button onClick={() => openEdit(item)} className="p-1.5 text-gray-500 hover:text-gray-300 transition-colors">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                </button>
                <button onClick={() => handleDelete(item.id)} className="p-1.5 text-gray-600 hover:text-red-400 transition-colors">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
