import { useState, useEffect } from "react";
import { AddressAutocomplete } from "./AddressAutocomplete";
import { MiniMap } from "./MiniMap";

type HomeProfile = {
  householdName: string;
  address: string;
  email: string;
  phone: string;
};

export function HomeProfilePanel() {
  const BASE = import.meta.env.BASE_URL;
  const [profile, setProfile] = useState<HomeProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ householdName: "", address: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${BASE}api/profile`, { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        setProfile(d);
        setForm({ householdName: d.householdName ?? "", address: d.address ?? "" });
      });
  }, [BASE]);

  async function handleSave() {
    setSaving(true); setError(null);
    try {
      const res = await fetch(`${BASE}api/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ householdName: form.householdName, address: form.address }),
      });
      if (!res.ok) throw new Error(await res.text());
      setProfile(p => p ? { ...p, ...form } : p);
      setEditing(false);
    } catch (e: any) {
      setError(e.message ?? "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500 transition-colors";
  const fieldCls = "bg-[#13182a] border border-white/8 rounded-2xl px-5 py-4";

  if (!profile) return <p className="text-sm text-gray-600 text-center py-12">Loading…</p>;

  return (
    <div className="max-w-xl">
      {/* Header */}
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Home Profile</h2>
          <p className="text-sm text-gray-500 mt-0.5">{profile.householdName}</p>
        </div>
        {!editing && (
          <button onClick={() => setEditing(true)}
            className="px-4 py-2 text-sm font-medium bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl transition-colors border border-white/10">
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6 space-y-4">
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Household name</label>
            <input value={form.householdName} onChange={e => setForm(f => ({ ...f, householdName: e.target.value }))}
              placeholder="e.g. The Ryans" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Home address</label>
            <AddressAutocomplete
              value={form.address}
              onChange={v => setForm(f => ({ ...f, address: v }))}
              placeholder="Street, city, state…"
              className={inputCls}
            />
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={() => setEditing(false)}
              className="flex-1 py-2.5 text-sm text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors">
              Cancel
            </button>
            <button onClick={handleSave} disabled={saving}
              className="flex-1 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40 rounded-xl transition-colors">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* House icon row */}
          <div className="flex items-center gap-4 bg-[#13182a] border border-white/8 rounded-2xl px-5 py-4 mb-2">
            <div className="w-12 h-12 rounded-2xl bg-violet-600/15 border border-violet-500/20 flex items-center justify-center shrink-0">
              <svg className="w-6 h-6 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </div>
            <div>
              <p className="text-white font-semibold">{profile.householdName || "—"}</p>
              <p className="text-xs text-gray-500 mt-0.5">Household</p>
            </div>
          </div>

          {/* Fields */}
          <div className={fieldCls}>
            <p className="text-xs text-gray-500 mb-1">Home address</p>
            <p className="text-sm text-white whitespace-pre-wrap mb-3">{profile.address || <span className="text-gray-600 italic">Not set</span>}</p>
            {profile.address && <MiniMap address={profile.address} />}
          </div>

          <div className={fieldCls}>
            <p className="text-xs text-gray-500 mb-1">Owner email</p>
            <p className="text-sm text-white">{profile.email}</p>
          </div>

          {profile.phone && (
            <div className={fieldCls}>
              <p className="text-xs text-gray-500 mb-1">Owner phone</p>
              <p className="text-sm text-white">{profile.phone}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
