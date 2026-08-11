import { useState, useEffect } from "react";

type Vehicle = {
  id: number;
  name: string;
  make: string | null;
  model: string | null;
  year: number | null;
  color: string | null;
  licensePlate: string | null;
  vin: string | null;
  mileage: number | null;
  notes: string | null;
};

const BLANK: Omit<Vehicle, "id"> = {
  name: "", make: "", model: "", year: null, color: "",
  licensePlate: "", vin: "", mileage: null, notes: "",
};

const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors";

export function VehiclesTab({ BASE }: { BASE: string }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<Omit<Vehicle, "id">>(BLANK);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${BASE}api/vehicles`, { credentials: "include" })
      .then(r => r.json())
      .then(d => { setVehicles(d.vehicles ?? []); setLoading(false); });
  }, [BASE]);

  function openAdd() { setForm(BLANK); setEditing(null); setShowForm(true); }
  function openEdit(v: Vehicle) {
    setForm({ name: v.name, make: v.make ?? "", model: v.model ?? "", year: v.year, color: v.color ?? "", licensePlate: v.licensePlate ?? "", vin: v.vin ?? "", mileage: v.mileage, notes: v.notes ?? "" });
    setEditing(v); setShowForm(true);
  }

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    const url = editing ? `${BASE}api/vehicles/${editing.id}` : `${BASE}api/vehicles`;
    const method = editing ? "PUT" : "POST";
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(form) });
    const row: Vehicle = await res.json();
    setVehicles(prev => editing ? prev.map(x => x.id === row.id ? row : x) : [...prev, row]);
    setShowForm(false); setSaving(false);
  }

  async function handleDelete(id: number) {
    await fetch(`${BASE}api/vehicles/${id}`, { method: "DELETE", credentials: "include" });
    setVehicles(prev => prev.filter(x => x.id !== id));
    if (expanded === id) setExpanded(null);
  }

  const fieldVal = (key: keyof typeof form) => (form as any)[key] ?? "";

  if (loading) return <p className="text-sm text-gray-600 text-center py-12">Loading…</p>;

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Vehicles</h2>
          <p className="text-sm text-gray-500 mt-0.5">{vehicles.length} vehicle{vehicles.length !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white rounded-xl transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          Add vehicle
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6 mb-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">{editing ? "Edit vehicle" : "New vehicle"}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Nickname *</label>
              <input value={fieldVal("name")} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Mom's SUV" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Make</label>
              <input value={fieldVal("make")} onChange={e => setForm(f => ({ ...f, make: e.target.value }))} placeholder="Toyota" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Model</label>
              <input value={fieldVal("model")} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="Camry" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Year</label>
              <input type="number" value={fieldVal("year") ?? ""} onChange={e => setForm(f => ({ ...f, year: e.target.value ? Number(e.target.value) : null }))} placeholder="2021" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Color</label>
              <input value={fieldVal("color")} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} placeholder="Silver" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">License plate</label>
              <input value={fieldVal("licensePlate")} onChange={e => setForm(f => ({ ...f, licensePlate: e.target.value }))} placeholder="ABC-1234" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Mileage</label>
              <input type="number" value={fieldVal("mileage") ?? ""} onChange={e => setForm(f => ({ ...f, mileage: e.target.value ? Number(e.target.value) : null }))} placeholder="42000" className={inputCls} />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">VIN</label>
              <input value={fieldVal("vin")} onChange={e => setForm(f => ({ ...f, vin: e.target.value }))} placeholder="1HGBH41JXMN109186" className={inputCls} />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Notes</label>
              <textarea value={fieldVal("notes")} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Insurance, service notes…" className={inputCls + " resize-none"} />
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

      {/* List */}
      {vehicles.length === 0 && !showForm && (
        <div className="text-center py-16 text-gray-600">
          <svg className="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <p className="text-sm">No vehicles yet</p>
        </div>
      )}
      <div className="space-y-3">
        {vehicles.map(v => {
          const isOpen = expanded === v.id;
          const subtitle = [v.year, v.make, v.model].filter(Boolean).join(" ");
          return (
            <div key={v.id} className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
              <button onClick={() => setExpanded(isOpen ? null : v.id)}
                className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-white/3 transition-colors">
                {/* Car icon */}
                <div className="w-10 h-10 rounded-xl bg-violet-600/10 border border-violet-500/15 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10m10 0H3m10 0h3.5a.5.5 0 00.5-.5V10a1 1 0 00-.146-.52L15 6.5A1 1 0 0014.17 6H13" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{v.name}</p>
                  {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}{v.color ? ` · ${v.color}` : ""}</p>}
                </div>
                {v.licensePlate && <span className="text-xs text-gray-500 shrink-0 font-mono bg-white/5 px-2 py-1 rounded-lg">{v.licensePlate}</span>}
                <svg className={`w-4 h-4 text-gray-600 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </button>

              {isOpen && (
                <div className="border-t border-white/6 px-5 py-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {v.mileage != null && <Detail label="Mileage" value={v.mileage.toLocaleString() + " mi"} />}
                    {v.vin && <Detail label="VIN" value={v.vin} mono />}
                    {v.notes && <div className="col-span-2"><p className="text-xs text-gray-500 mb-1">Notes</p><p className="text-sm text-gray-300 whitespace-pre-wrap">{v.notes}</p></div>}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => openEdit(v)} className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-white/5 hover:bg-white/10 rounded-lg transition-colors">Edit</button>
                    <button onClick={() => handleDelete(v.id)} className="px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 bg-red-400/5 hover:bg-red-400/10 rounded-lg transition-colors">Delete</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-gray-500 mb-0.5">{label}</p>
      <p className={`text-sm text-gray-200 ${mono ? "font-mono text-xs" : ""}`}>{value}</p>
    </div>
  );
}
