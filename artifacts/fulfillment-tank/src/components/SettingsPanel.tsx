import { useState, useEffect } from "react";

type AppTab = "people" | "romy" | "settings" | "tracker" | "mtracker" | "emotions" | "ideas" | "stories" | "videos" | "experiences" | "hotthoughts" | "photos" | "goals";

const MODEL_OPTIONS = [
  { value: "gpt-4o-mini", label: "GPT-4o mini — fast & cheap" },
  { value: "gpt-4o", label: "GPT-4o — balanced" },
  { value: "gpt-4.1", label: "GPT-4.1" },
  { value: "gpt-5.6-terra", label: "GPT-5.6 Terra — most capable" },
  { value: "o4-mini", label: "o4-mini — reasoning" },
];
const DEFAULT_MODEL = "gpt-5.6-terra";

const ROMY_FIELDS = [
  { key: "tim_name", label: "Tim's name", placeholder: "Tim" },
  { key: "mikenzie_name", label: "Mikenzie's name", placeholder: "Mikenzie" },
  { key: "tim_phone", label: "Tim's phone", placeholder: "+1..." },
  { key: "mikenzie_phone", label: "Mikenzie's phone", placeholder: "+1..." },
  { key: "relationship_start", label: "Relationship start date", placeholder: "e.g. 2019-06-15" },
  { key: "household_context", label: "Household context", placeholder: "Kids, location, lifestyle notes…", multiline: true },
  { key: "tim_context", label: "Tim context", placeholder: "Tim's work, interests, current focus…", multiline: true },
  { key: "mikenzie_context", label: "Mikenzie context", placeholder: "Mikenzie's work, interests, current focus…", multiline: true },
  { key: "special_instructions", label: "Special instructions for Romy", placeholder: "Tone, topics to avoid, what she should know…", multiline: true },
];

const LEGACY_ITEMS: { id: AppTab; label: string; icon: string; desc: string }[] = [
  { id: "tracker", label: "Tim's Tracker", icon: "📊", desc: "Fulfillment & intimacy tracker" },
  { id: "mtracker", label: "Mikenzie's Tracker", icon: "💜", desc: "Mikenzie's wellness tracker" },
  { id: "emotions", label: "Emotions", icon: "😊", desc: "Emotional check-ins" },
  { id: "ideas", label: "Ideas Bank", icon: "💡", desc: "Idea collection" },
  { id: "stories", label: "Stories", icon: "📖", desc: "Story notes" },
  { id: "videos", label: "Videos", icon: "🎬", desc: "Video links" },
  { id: "experiences", label: "Experiences", icon: "✨", desc: "Experience log" },
  { id: "hotthoughts", label: "Hot Thoughts", icon: "🌶️", desc: "Hot thought log" },
  { id: "photos", label: "Photos", icon: "📸", desc: "Photo memories" },
  { id: "goals", label: "Goals", icon: "🎯", desc: "Personal goals" },
];

export function SettingsPanel({ setTab, onLogout }: { setTab: (t: AppTab) => void; onLogout: () => void }) {
  const BASE = import.meta.env.BASE_URL;
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [legacyOpen, setLegacyOpen] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/romy/settings`, { credentials: "include" })
      .then(r => r.json())
      .then(d => setSettings(d.settings ?? {}))
      .finally(() => setLoading(false));
  }, [BASE]);

  async function save() {
    setSaving(true);
    try {
      await fetch(`${BASE}api/romy/settings`, {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {}
    setSaving(false);
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Romy Settings */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/8">
          <p className="text-sm font-semibold text-white">Romy Settings</p>
          <p className="text-xs text-gray-500 mt-0.5">Context injected into every Romy conversation</p>
        </div>
        <div className="p-6 space-y-4">
          {loading ? (
            <p className="text-sm text-gray-600 text-center py-4">Loading…</p>
          ) : (
            <>
              {ROMY_FIELDS.map(f => (
                <div key={f.key}>
                  <label className="block text-xs text-gray-500 mb-1.5">{f.label}</label>
                  {f.multiline ? (
                    <textarea
                      rows={3}
                      value={settings[f.key] ?? ""}
                      onChange={e => setSettings(prev => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 resize-none transition-colors"
                    />
                  ) : (
                    <input
                      value={settings[f.key] ?? ""}
                      onChange={e => setSettings(prev => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
                    />
                  )}
                </div>
              ))}
              {/* Model selector */}
              <div>
                <label className="block text-xs text-gray-500 mb-1.5">ChatGPT model</label>
                <select
                  value={settings.romy_model ?? DEFAULT_MODEL}
                  onChange={e => setSettings(prev => ({ ...prev, romy_model: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors"
                >
                  {MODEL_OPTIONS.map(o => (
                    <option key={o.value} value={o.value} className="bg-[#13182a]">{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={save}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40"
                >
                  {saving ? "Saving…" : "Save Settings"}
                </button>
                {saved && <span className="text-xs text-green-400">✓ Saved</span>}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Account */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl px-6 py-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-white">Account</p>
          <p className="text-xs text-gray-500 mt-0.5">Sign out of Romy</p>
        </div>
        <button
          onClick={onLogout}
          className="text-xs text-gray-400 hover:text-white border border-white/10 hover:border-white/25 px-4 py-2 rounded-xl transition-all"
        >
          Log out
        </button>
      </div>

      {/* Legacy Section */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
        <button
          onClick={() => setLegacyOpen(o => !o)}
          className="w-full flex items-center justify-between px-6 py-4 hover:bg-white/2 transition-all"
        >
          <div>
            <p className="text-sm font-semibold text-white text-left">Legacy Trackers</p>
            <p className="text-xs text-gray-500 mt-0.5 text-left">Old tracking tools — still available</p>
          </div>
          <svg className={`w-4 h-4 text-gray-500 transition-transform ${legacyOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {legacyOpen && (
          <div className="px-6 pb-6 grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-white/6 pt-4">
            {LEGACY_ITEMS.map(item => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className="flex flex-col items-start gap-1 bg-white/3 border border-white/8 hover:border-violet-500/30 hover:bg-white/5 rounded-xl px-4 py-3 text-left transition-all group"
              >
                <span className="text-lg">{item.icon}</span>
                <p className="text-sm font-medium text-gray-200 group-hover:text-white transition-colors">{item.label}</p>
                <p className="text-xs text-gray-500">{item.desc}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
