import { useState, useEffect } from "react";
import { RomyBrain } from "./RomyBrain";
import { CostTracker } from "./CostTracker";

const BASE = import.meta.env.BASE_URL;

const TIMEZONES = [
  { value: "America/New_York",    label: "Eastern Time (ET)" },
  { value: "America/Chicago",     label: "Central Time (CT)" },
  { value: "America/Denver",      label: "Mountain Time (MT)" },
  { value: "America/Phoenix",     label: "Arizona (MT, no DST)" },
  { value: "America/Los_Angeles", label: "Pacific Time (PT)" },
  { value: "America/Anchorage",   label: "Alaska Time (AKT)" },
  { value: "Pacific/Honolulu",    label: "Hawaii Time (HT)" },
  { value: "Europe/London",       label: "London (GMT/BST)" },
  { value: "Europe/Paris",        label: "Central Europe (CET)" },
  { value: "Asia/Tokyo",          label: "Japan (JST)" },
  { value: "Australia/Sydney",    label: "Sydney (AEST)" },
];

export function SettingsPanel({ onLogout }: { onLogout: () => void }) {
  const [timezone, setTimezone] = useState("America/Chicago");
  const [tzSaving, setTzSaving] = useState(false);
  const [tzSaved, setTzSaved] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/profile`, { credentials: "include" })
      .then(r => r.json())
      .then(d => { if (d.timezone) setTimezone(d.timezone); })
      .catch(() => {});
  }, []);

  async function saveTimezone(tz: string) {
    setTimezone(tz);
    setTzSaving(true);
    setTzSaved(false);
    try {
      await fetch(`${BASE}api/profile`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: tz }),
      });
      setTzSaved(true);
      setTimeout(() => setTzSaved(false), 2000);
    } finally {
      setTzSaving(false);
    }
  }

  return (
    <div data-dev-id="Settings.Page" className="max-w-2xl mx-auto space-y-6">

      {/* Household */}
      <div data-dev-id="Settings.HouseholdSection" className="bg-[#13182a] border border-white/8 rounded-2xl px-6 py-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-white">Household</p>
          <p className="text-xs text-gray-500 mt-0.5">Settings that apply to Romy and reminders</p>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-gray-300">Timezone</p>
            <p className="text-xs text-gray-600 mt-0.5">Used by Romy when scheduling reminders from SMS</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              data-dev-id="Settings.HouseholdSection.TimezoneSelect"
              value={timezone}
              onChange={e => saveTimezone(e.target.value)}
              disabled={tzSaving}
              className="bg-[#0d1220] border border-white/10 text-gray-200 text-sm rounded-xl px-3 py-2 focus:outline-none focus:border-violet-500/50 disabled:opacity-50"
            >
              {TIMEZONES.map(tz => (
                <option key={tz.value} value={tz.value}>{tz.label}</option>
              ))}
            </select>
            {tzSaved && (
              <span className="text-xs text-green-400 whitespace-nowrap">Saved ✓</span>
            )}
          </div>
        </div>
      </div>

      {/* Romy's Brain */}
      <RomyBrain />

      {/* Usage Costs */}
      <div data-dev-id="Settings.CostTrackerSection" className="bg-[#13182a] border border-white/8 rounded-2xl px-6 py-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-white">Usage Costs</p>
          <p className="text-xs text-gray-500 mt-0.5">OpenPhone SMS and AI spend tracked per billing cycle</p>
        </div>
        <CostTracker />
      </div>

      {/* Account */}
      <div data-dev-id="Settings.AccountSection" className="bg-[#13182a] border border-white/8 rounded-2xl px-6 py-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-white">Account</p>
          <p className="text-xs text-gray-500 mt-0.5">Sign out of your account</p>
        </div>
        <button
          data-dev-id="Settings.AccountSection.LogoutButton"
          onClick={onLogout}
          className="text-xs text-gray-400 hover:text-white border border-white/10 hover:border-white/25 px-4 py-2 rounded-xl transition-all"
        >
          Log out
        </button>
      </div>
    </div>
  );
}
