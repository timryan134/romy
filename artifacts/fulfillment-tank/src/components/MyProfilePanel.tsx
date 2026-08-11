import { useState, useEffect } from "react";
import { BirthdayInput } from "./BirthdayInput";
import { AddressAutocomplete } from "./AddressAutocomplete";
import { MiniMap } from "./MiniMap";

interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  phoneVerified: boolean;
  address: string;
  birthday: string;
  sex: string;
  householdName: string;
}

interface Props {
  onClose?: () => void;
  onLogout?: () => void;
}

export function MyProfilePanel({ onClose, onLogout }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Phone re-verification
  const [phoneEdit, setPhoneEdit] = useState("");
  const [verifyStep, setVerifyStep] = useState<"idle" | "sending" | "code">("idle");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    fetch("/api/profile", { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        setProfile(d);
        setPhoneEdit(d.phone ?? "");
      })
      .catch(() => setError("Failed to load profile"));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true); setError(null); setSaved(false);
    const r = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        firstName: profile.firstName,
        lastName: profile.lastName,
        address: profile.address,
        birthday: profile.birthday,
        sex: profile.sex,
        householdName: profile.householdName,
      }),
    });
    setSaving(false);
    if (r.ok) { setSaved(true); setTimeout(() => setSaved(false), 2500); }
    else setError("Failed to save");
  };

  const startPhoneVerify = async () => {
    if (!phoneEdit.trim()) return;
    setVerifyStep("sending"); setPhoneError(null); setPhoneLoading(true);
    const r = await fetch("/api/profile/send-phone-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ phone: phoneEdit.trim() }),
    });
    setPhoneLoading(false);
    if (r.ok) {
      setVerifyStep("code");
      setResendCooldown(60);
      const tick = setInterval(() => {
        setResendCooldown(c => { if (c <= 1) { clearInterval(tick); return 0; } return c - 1; });
      }, 1000);
    } else {
      const d = await r.json();
      setPhoneError(d.error ?? "Failed to send SMS");
      setVerifyStep("idle");
    }
  };

  const submitPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneCode.length < 6) return;
    setPhoneLoading(true); setPhoneError(null);
    const r = await fetch("/api/profile/verify-phone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ phone: phoneEdit.trim(), code: phoneCode.trim() }),
    });
    setPhoneLoading(false);
    if (r.ok) {
      setProfile(p => p ? { ...p, phone: phoneEdit.trim(), phoneVerified: true } : p);
      setVerifyStep("idle");
      setPhoneCode("");
    } else {
      const d = await r.json();
      setPhoneError(d.error ?? "Invalid code");
      setPhoneCode("");
    }
  };

  const field = (label: string, children: React.ReactNode) => (
    <div>
      <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">{label}</label>
      {children}
    </div>
  );

  const input = (value: string, onChange: (v: string) => void, rest: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
      {...rest}
    />
  );

  if (!profile) return (
    <div className="flex items-center justify-center h-48">
      <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
        <div>
          <h2 className="text-white font-semibold">My Profile</h2>
          <p className="text-gray-500 text-xs mt-0.5">Your personal info & household details</p>
        </div>
        <button onClick={onClose} className="text-gray-500 hover:text-gray-300 transition-colors text-xl leading-none">×</button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <form onSubmit={handleSave} className="flex flex-col gap-5">

          {/* Avatar placeholder */}
          <div className="flex items-center gap-4 mb-2">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center text-white text-2xl font-bold flex-shrink-0">
              {(profile.firstName?.[0] ?? profile.email[0])?.toUpperCase()}
            </div>
            <div>
              <p className="text-white font-medium">{[profile.firstName, profile.lastName].filter(Boolean).join(" ") || "—"}</p>
              <p className="text-gray-500 text-xs">{profile.email}</p>
            </div>
          </div>

          {/* Household name */}
          {field("Household name", input(profile.householdName, v => setProfile(p => p ? { ...p, householdName: v } : p)))}

          <hr className="border-white/5" />
          <p className="text-xs text-gray-500 uppercase tracking-wider -mb-2">Personal info</p>

          {/* Name */}
          <div className="flex gap-3">
            <div className="flex-1">
              {field("First name", input(profile.firstName, v => setProfile(p => p ? { ...p, firstName: v } : p), { placeholder: "First" }))}
            </div>
            <div className="flex-1">
              {field("Last name", input(profile.lastName, v => setProfile(p => p ? { ...p, lastName: v } : p), { placeholder: "Last" }))}
            </div>
          </div>

          {/* Email (read-only) */}
          {field("Email", (
            <input value={profile.email} readOnly
              className="w-full bg-white/3 border border-white/5 rounded-xl px-4 py-2.5 text-gray-500 text-sm cursor-not-allowed" />
          ))}

          {/* Phone */}
          {field("Cell phone", (
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={phoneEdit}
                  onChange={e => { setPhoneEdit(e.target.value); setPhoneError(null); }}
                  placeholder="+1 (555) 000-0000"
                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
                />
                {profile.phoneVerified && phoneEdit === profile.phone ? (
                  <span className="flex items-center gap-1 px-3 text-green-400 text-xs font-medium whitespace-nowrap">
                    <span>✓</span> Verified
                  </span>
                ) : (
                  <button type="button" onClick={startPhoneVerify} disabled={phoneLoading || !phoneEdit.trim()}
                    className="px-4 py-2.5 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/30 text-purple-300 text-xs rounded-xl disabled:opacity-40 transition-colors whitespace-nowrap">
                    {phoneLoading && verifyStep === "sending" ? "Sending…" : "Verify"}
                  </button>
                )}
              </div>
              {verifyStep === "code" && (
                <form onSubmit={submitPhoneCode} className="flex gap-2">
                  <input
                    autoFocus type="text" inputMode="numeric" maxLength={6}
                    value={phoneCode}
                    onChange={e => { setPhoneCode(e.target.value.replace(/\D/g, "")); setPhoneError(null); }}
                    placeholder="Enter 6-digit code"
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-white text-sm text-center tracking-widest focus:outline-none focus:border-purple-500"
                  />
                  <button type="submit" disabled={phoneLoading || phoneCode.length < 6}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs rounded-xl disabled:opacity-40 transition-colors">
                    {phoneLoading ? "…" : "Confirm"}
                  </button>
                  <button type="button" onClick={startPhoneVerify} disabled={resendCooldown > 0 || phoneLoading}
                    className="text-xs text-gray-500 hover:text-gray-300 disabled:opacity-40 px-2 transition-colors">
                    {resendCooldown > 0 ? `${resendCooldown}s` : "Resend"}
                  </button>
                </form>
              )}
              {phoneError && <p className="text-red-400 text-xs">{phoneError}</p>}
            </div>
          ))}

          {/* Address */}
          {field("Home address", (
            <AddressAutocomplete
              value={profile.address}
              onChange={v => setProfile(p => p ? { ...p, address: v } : p)}
              placeholder="123 Main St, Springfield, IL"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
            />
          ))}
          {profile.address && (
            <div className="mt-1">
              <MiniMap address={profile.address} />
            </div>
          )}

          {/* Birthday + Sex */}
          {field("Birthday", (
            <BirthdayInput
              value={profile.birthday}
              onChange={v => setProfile(p => p ? { ...p, birthday: v } : p)}
            />
          ))}

          {field("Sex", (
            <div className="flex gap-2 mt-1">
              {(["male", "female"] as const).map(s => (
                <button key={s} type="button"
                  onClick={() => setProfile(p => p ? { ...p, sex: s } : p)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                    profile.sex === s
                      ? "bg-purple-600 border-purple-500 text-white"
                      : "bg-white/5 border-white/10 text-gray-400 hover:border-purple-500/50"
                  }`}
                >
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          ))}

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button type="submit" disabled={saving}
            className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-sm font-semibold transition-colors">
            {saving ? "Saving…" : saved ? "✓ Saved" : "Save changes"}
          </button>
        </form>

        {onLogout && (
          <div className="mt-6 pt-6 border-t border-white/8">
            <button
              onClick={onLogout}
              className="flex items-center gap-2 text-sm text-gray-500 hover:text-red-400 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              Log out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
