import { useState } from "react";

type AppTab = "people" | "settings" | "tracker" | "mtracker" | "emotions" | "ideas" | "stories" | "videos" | "experiences" | "hotthoughts" | "photos" | "goals";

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
  const [legacyOpen, setLegacyOpen] = useState(false);

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Account */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl px-6 py-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-white">Account</p>
          <p className="text-xs text-gray-500 mt-0.5">Sign out of your account</p>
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
