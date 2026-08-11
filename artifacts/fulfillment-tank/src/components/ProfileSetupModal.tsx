import { useState } from "react";
import { BirthdayInput } from "./BirthdayInput";
import { AddressAutocomplete } from "./AddressAutocomplete";

interface Props {
  email: string;
  onComplete: () => void;
  onCancel: () => void;
}

type Step = "info" | "phone" | "phone-verify" | "details";

export function ProfileSetupModal({ email, onComplete, onCancel }: Props) {
  const [step, setStep] = useState<Step>("info");

  // Step 1: basic info
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  // Step 2: phone
  const [phone, setPhone] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneResendCooldown, setPhoneResendCooldown] = useState(0);

  // Step 3: details
  const [address, setAddress] = useState("");
  const [birthday, setBirthday] = useState("");
  const [sex, setSex] = useState<"male" | "female" | "">("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const api = async (path: string, body: object) => {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
    return r;
  };

  const put = async (body: object) => {
    return fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
  };

  // ── Step 1 submit ──────────────────────────────────────────────────────────
  const handleInfoNext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) { setError("First name is required"); return; }
    setLoading(true); setError(null);
    await put({ firstName: firstName.trim(), lastName: lastName.trim() });
    setLoading(false);
    setStep("phone");
  };

  // ── Step 2: send phone OTP ─────────────────────────────────────────────────
  const handleSendPhoneOtp = async (skipPhone = false) => {
    if (skipPhone) { setStep("details"); return; }
    if (!phone.trim()) { setError("Enter your phone number first"); return; }
    setLoading(true); setError(null);
    const r = await api("/api/profile/send-phone-otp", { phone: phone.trim() });
    setLoading(false);
    if (r.ok) {
      setStep("phone-verify");
      setPhoneResendCooldown(60);
      const tick = setInterval(() => {
        setPhoneResendCooldown(c => { if (c <= 1) { clearInterval(tick); return 0; } return c - 1; });
      }, 1000);
    } else {
      const d = await r.json();
      setError(d.error ?? "Failed to send SMS");
    }
  };

  // ── Step 2: verify phone OTP ───────────────────────────────────────────────
  const handleVerifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneCode.length < 6) return;
    setLoading(true); setError(null);
    const r = await api("/api/profile/verify-phone", { phone: phone.trim(), code: phoneCode.trim() });
    setLoading(false);
    if (r.ok) {
      setPhoneVerified(true);
      setStep("details");
    } else {
      const d = await r.json();
      setError(d.error ?? "Invalid code");
      setPhoneCode("");
    }
  };

  // ── Step 3: finish ─────────────────────────────────────────────────────────
  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError(null);
    await put({ address: address.trim(), birthday, sex: sex || null, markComplete: true });
    setLoading(false);
    onComplete();
  };

  const steps: Step[] = ["info", "phone", "phone-verify", "details"];
  const stepIdx = steps.indexOf(step === "phone-verify" ? "phone" : step);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="bg-[#0e1120] border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">

        {/* Progress bar */}
        <div className="h-1 bg-white/5">
          <div
            className="h-1 bg-gradient-to-r from-purple-600 to-cyan-500 transition-all duration-500"
            style={{ width: `${((stepIdx + 1) / 3) * 100}%` }}
          />
        </div>

        <div className="p-8">
          {/* Header */}
          <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-white text-xl font-semibold">
              {step === "info" && "Welcome to Romy 👋"}
              {(step === "phone" || step === "phone-verify") && "Verify your phone"}
              {step === "details" && "A few more details"}
            </h2>
            <p className="text-gray-500 text-sm mt-1">
              {step === "info" && "Tell us a bit about yourself to get started."}
              {step === "phone" && "We'll send a verification code by text."}
              {step === "phone-verify" && `Code sent to ${phone}. Check your messages.`}
              {step === "details" && "Optional info — you can update this later in your profile."}
            </p>
          </div>
            <button
              type="button"
              onClick={onCancel}
              className="text-gray-600 hover:text-gray-300 transition-colors text-sm ml-4 mt-0.5 shrink-0"
              title="Cancel and go back"
            >
              ✕
            </button>
          </div>

          {/* ── Step 1: Name ── */}
          {step === "info" && (
            <form onSubmit={handleInfoNext} className="flex flex-col gap-4">
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">First name *</label>
                  <input
                    autoFocus
                    value={firstName}
                    onChange={e => { setFirstName(e.target.value); setError(null); }}
                    placeholder="Tim"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Last name</label>
                  <input
                    value={lastName}
                    onChange={e => setLastName(e.target.value)}
                    placeholder="Ryan"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Email</label>
                <input
                  value={email}
                  readOnly
                  className="w-full bg-white/3 border border-white/5 rounded-xl px-4 py-2.5 text-gray-500 text-sm cursor-not-allowed"
                />
              </div>
              {error && <p className="text-red-400 text-xs">{error}</p>}
              <button
                type="submit"
                disabled={loading || !firstName.trim()}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-sm font-semibold transition-colors mt-1"
              >
                {loading ? "Saving…" : "Continue →"}
              </button>
            </form>
          )}

          {/* ── Step 2a: Phone entry ── */}
          {step === "phone" && (
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Cell phone</label>
                <input
                  autoFocus
                  type="tel"
                  value={phone}
                  onChange={e => { setPhone(e.target.value); setError(null); }}
                  placeholder="+1 (555) 000-0000"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
                />
              </div>
              {error && <p className="text-red-400 text-xs">{error}</p>}
              <button
                disabled={loading || !phone.trim()}
                onClick={() => handleSendPhoneOtp(false)}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-sm font-semibold transition-colors"
              >
                {loading ? "Sending…" : "Send verification code →"}
              </button>
              <button
                type="button"
                onClick={() => handleSendPhoneOtp(true)}
                className="text-xs text-gray-500 hover:text-gray-300 transition-colors text-center"
              >
                Skip for now
              </button>
            </div>
          )}

          {/* ── Step 2b: Phone code verify ── */}
          {step === "phone-verify" && (
            <form onSubmit={handleVerifyPhone} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">6-digit code</label>
                <input
                  autoFocus
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={phoneCode}
                  onChange={e => { setPhoneCode(e.target.value.replace(/\D/g, "")); setError(null); }}
                  placeholder="000000"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-center text-2xl font-bold tracking-[0.35em] focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-700"
                />
              </div>
              {error && <p className="text-red-400 text-xs">{error}</p>}
              <button
                type="submit"
                disabled={loading || phoneCode.length < 6}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-sm font-semibold transition-colors"
              >
                {loading ? "Verifying…" : "Verify phone →"}
              </button>
              <div className="flex justify-center gap-4">
                <button
                  type="button"
                  onClick={() => handleSendPhoneOtp(false)}
                  disabled={phoneResendCooldown > 0 || loading}
                  className="text-xs text-gray-500 hover:text-gray-300 disabled:opacity-40 transition-colors"
                >
                  {phoneResendCooldown > 0 ? `Resend in ${phoneResendCooldown}s` : "Resend code"}
                </button>
                <span className="text-gray-700 text-xs">·</span>
                <button
                  type="button"
                  onClick={() => setStep("phone")}
                  className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                >
                  Change number
                </button>
              </div>
            </form>
          )}

          {/* ── Step 3: Details ── */}
          {step === "details" && (
            <form onSubmit={handleFinish} className="flex flex-col gap-4">
              {phoneVerified && (
                <div className="flex items-center gap-2 bg-green-900/20 border border-green-500/20 rounded-xl px-4 py-2.5">
                  <span className="text-green-400 text-xs">✓</span>
                  <span className="text-green-400 text-xs font-medium">Phone verified — {phone}</span>
                </div>
              )}
              <div>
                <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Home address</label>
                <AddressAutocomplete
                  value={address}
                  onChange={setAddress}
                  placeholder="123 Main St, Springfield, IL"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Birthday</label>
                <BirthdayInput value={birthday} onChange={setBirthday} />
              </div>
              <div>
                <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Sex</label>
                <div className="flex gap-2">
                  {(["male", "female"] as const).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSex(s)}
                      className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-colors ${
                        sex === s
                          ? "bg-purple-600 border-purple-500 text-white"
                          : "bg-white/5 border-white/10 text-gray-400 hover:border-purple-500/50"
                      }`}
                    >
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              {error && <p className="text-red-400 text-xs">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-sm font-semibold transition-colors mt-1"
              >
                {loading ? "Finishing…" : "Complete setup →"}
              </button>
              <button
                type="button"
                onClick={() => { put({ markComplete: true }); onComplete(); }}
                className="text-xs text-gray-500 hover:text-gray-300 transition-colors text-center"
              >
                Skip for now
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
