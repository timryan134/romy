import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useUndo } from "@/lib/undoContext";
import { toast } from "sonner";
import { useRomyEvents } from "@/hooks/useRomyEvents";
import { useAuth } from "@/lib/useAuth";
import { PeopleTab, ContactProfile, Avatar, fullName, AddContactModal, type Contact, type ContactTab } from "@/components/PeopleTab";
import { FulfillmentTab } from "@/components/FulfillmentTab";
import { BuyTab } from "@/components/BuyTab";
import TasksTab from "@/components/TasksTab";
import EventsTab from "@/components/EventsTab";
import { VehiclesTab } from "@/components/VehiclesTab";
import { MaintenanceTab } from "@/components/MaintenanceTab";
import { SettingsPanel } from "@/components/SettingsPanel";
import { RomyBrain } from "@/components/RomyBrain";
import { ChoresTab } from "@/components/ChoresTab";
import { ProfileSetupModal } from "@/components/ProfileSetupModal";
import { MyProfilePanel } from "@/components/MyProfilePanel";
import ReportsTab from "@/components/ReportsTab";
import RememberTab from "@/components/RememberTab";
import { DevViewToggle } from "@/lib/developerView";

function UndoButton() {
  const { canUndo, undo, undoing, lastLabel } = useUndo();
  if (!canUndo) return null;
  return (
    <button
      onClick={undo}
      disabled={undoing}
      title={lastLabel}
      className="flex items-center justify-center w-6 h-6 rounded-full text-gray-500 hover:text-white hover:bg-white/8 transition-all disabled:opacity-40"
    >
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
      </svg>
    </button>
  );
}

const SUBTITLE_PHRASES = [
  "Romycule",
  "2nd Wife",
  "Household OS",
];

function CyclingSubtitle() {
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIdx(i => (i + 1) % SUBTITLE_PHRASES.length);
        setVisible(true);
      }, 1800);
    }, 11800);
    return () => clearInterval(interval);
  }, []);

  return (
    <span
      style={{
        opacity: visible ? 1 : 0,
        transition: "opacity 1.8s ease-in-out",
        textShadow: visible
          ? "0 0 8px rgba(167,139,250,0.7), 0 0 20px rgba(103,232,249,0.35)"
          : "none",
      }}
      className="text-xs font-medium text-purple-300/80 truncate select-none"
    >
      {SUBTITLE_PHRASES[idx]}
    </span>
  );
}

// ── Member Switcher dropdown ──────────────────────────────────────────────────
function MemberSwitcher({
  contacts,
  navPerson,
  householdName,
  onChange,
  onAddMember,
}: {
  contacts: Contact[];
  navPerson: "home" | Contact;
  householdName: string | null;
  onChange: (p: "home" | Contact) => void;
  onAddMember: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const label = navPerson === "home"
    ? householdName ?? "The Household"
    : fullName(navPerson);
  const avatarEl = navPerson === "home"
    ? <span className="w-5 h-5 rounded-full bg-white/8 flex items-center justify-center shrink-0">
        <svg className="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
      </span>
    : <Avatar name={fullName(navPerson)} color={navPerson.avatarColor} size={20} />;

  // Order: self first, then others
  const self = contacts.find(c => c.relationship === "self");
  const others = contacts.filter(c => c.relationship !== "self");
  const ordered = [...(self ? [self] : []), ...others];

  return (
    <div ref={ref} className="relative px-2 py-2 border-b border-white/8">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/8 transition-colors text-left border border-white/8 hover:border-white/12"
      >
        {avatarEl}
        <span className="flex-1 text-sm font-medium text-gray-200 truncate">{label}</span>
        <svg className={`w-3.5 h-3.5 text-gray-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-2 right-2 top-full mt-1 z-50 bg-[#111827] border border-white/12 rounded-xl shadow-2xl shadow-black/60 py-1 overflow-hidden">
          {/* Home option */}
          <button
            onClick={() => { onChange("home"); setOpen(false); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors text-left ${navPerson === "home" ? "bg-violet-600/15 text-violet-300" : "text-gray-400 hover:bg-white/6 hover:text-gray-200"}`}
          >
            <span className="w-5 h-5 rounded-full bg-white/8 flex items-center justify-center shrink-0">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            </span>
            <span className="flex-1 truncate">{householdName ?? "The Household"}</span>
            {navPerson === "home" && <svg className="w-3.5 h-3.5 text-violet-400 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>}
          </button>

          {ordered.length > 0 && <div className="mx-3 my-1 border-t border-white/8" />}

          {/* Contacts */}
          {ordered.map(c => {
            const isActive = navPerson !== "home" && navPerson.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => { onChange(c); setOpen(false); }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors text-left ${isActive ? "bg-violet-600/15 text-violet-300" : "text-gray-400 hover:bg-white/6 hover:text-gray-200"}`}
              >
                <Avatar name={fullName(c)} color={c.avatarColor} size={20} />
                <span className="flex-1 truncate">{fullName(c)}</span>
                {c.relationship && <span className="text-[10px] text-gray-600 shrink-0">{c.relationship}</span>}
                {isActive && <svg className="w-3.5 h-3.5 text-violet-400 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>}
              </button>
            );
          })}

          {/* Add member */}
          <div className="mx-3 my-1 border-t border-white/8" />
          <button
            onClick={() => { onAddMember(); setOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-500 hover:text-gray-200 hover:bg-white/6 transition-colors text-left"
          >
            <span className="w-5 h-5 rounded-full border border-dashed border-gray-600 flex items-center justify-center shrink-0">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            </span>
            <span>Add member…</span>
          </button>
        </div>
      )}
    </div>
  );
}

function NavInfoTooltip({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  return (
    <span
      ref={ref}
      className="ml-auto shrink-0 pl-1"
      onMouseEnter={() => setRect(ref.current?.getBoundingClientRect() ?? null)}
      onMouseLeave={() => setRect(null)}
      onClick={e => e.stopPropagation()}
    >
      <svg className="w-3 h-3 text-gray-700 hover:text-gray-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      {rect && createPortal(
        <div
          style={{ position: "fixed", top: rect.top + rect.height / 2, left: rect.right + 10, transform: "translateY(-50%)", zIndex: 9999 }}
          className="w-60 bg-[#1c2237] border border-white/10 rounded-xl px-3.5 py-2.5 shadow-2xl shadow-black/60 pointer-events-none"
        >
          <div className="absolute right-full top-1/2 -translate-y-1/2 border-[5px] border-transparent border-r-[#1c2237]" />
          <p className="text-xs text-gray-300 leading-relaxed">{text}</p>
        </div>,
        document.body
      )}
    </span>
  );
}

function LiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const date = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
  return (
    <p className="text-xs tabular-nums text-gray-500 select-none whitespace-nowrap">
      {date} <span className="text-gray-700 mx-1">·</span> {time}
    </p>
  );
}

function LoginScreen({
  sendOtp,
  verifyOtp,
  sendOtpPhone,
  verifyOtpPhone,
  verifyRomyCode,
}: {
  sendOtp: (email: string) => Promise<boolean>;
  verifyOtp: (email: string, code: string) => Promise<{ ok: boolean; profileComplete: boolean }>;
  sendOtpPhone: (phone: string) => Promise<{ ok: boolean; error?: string }>;
  verifyOtpPhone: (phone: string, code: string) => Promise<{ ok: boolean; profileComplete: boolean }>;
  verifyRomyCode: (code: string) => Promise<{ ok: boolean; profileComplete: boolean }>;
}) {
  const [mode, setMode] = useState<"email" | "phone" | "romy">("phone");
  const [step, setStep] = useState<"input" | "code">("input");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Countdown for resend button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const switchMode = (m: "email" | "phone" | "romy") => {
    setMode(m);
    setStep("input");
    setCode("");
    setError(null);
  };

  const handleVerifyRomyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length < 6) return;
    setLoading(true);
    setError(null);
    const result = await verifyRomyCode(code.trim());
    setLoading(false);
    if (!result.ok) {
      setError("Invalid or expired code — try again.");
      setCode("");
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    if (mode === "email") {
      if (!email.trim()) { setLoading(false); return; }
      const ok = await sendOtp(email.trim());
      setLoading(false);
      if (ok) { setStep("code"); setResendCooldown(60); }
      else setError("Couldn't send code. Please try again.");
    } else {
      if (!phone.trim()) { setLoading(false); return; }
      const result = await sendOtpPhone(phone.trim());
      setLoading(false);
      if (result.ok) { setStep("code"); setResendCooldown(60); }
      else setError(result.error ?? "Couldn't send code. Please try again.");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    const result = mode === "email"
      ? await verifyOtp(email.trim(), code.trim())
      : await verifyOtpPhone(phone.trim(), code.trim());
    setLoading(false);
    if (!result.ok) {
      setError("Invalid or expired code — try again.");
      setCode("");
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    setError(null);
    setCode("");
    if (mode === "email") await sendOtp(email.trim());
    else await sendOtpPhone(phone.trim());
    setLoading(false);
    setResendCooldown(60);
  };

  return (
    <div className="min-h-screen bg-[#080a12] flex">

      {/* ── Left: Hero ── */}
      <div className="hidden lg:flex lg:w-[55%] relative overflow-hidden">
        <img
          src="/romy-hero.png"
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        {/* Right-side fade so it merges into the form panel */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#080a12]" />
        {/* Bottom fade */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080a12]/60 via-transparent to-transparent" />

        {/* Tagline anchored to bottom-left */}
        <div className="absolute bottom-10 left-10 right-[30%] z-10">
          <p className="text-white/90 text-2xl font-light leading-snug">
            2nd Wife
          </p>
        </div>
      </div>

      {/* ── Right: Form panel ── */}
      <div className="flex-1 flex flex-col justify-center px-8 py-12 lg:pl-12 lg:pr-16">
        <div className="max-w-sm w-full mx-auto lg:mx-0">

          {/* Logo */}
          <div className="mb-10">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent mb-1">
              Romy
            </h1>
            <p className="text-gray-500 text-sm">AI for your home life</p>
          </div>

          {/* Mode toggle — Email / Phone only; Romy code is a secondary option */}
          {step === "input" && mode !== "romy" && (
            <div className="flex gap-1 mb-7 bg-white/5 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => switchMode("email")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${mode === "email" ? "bg-purple-600 text-white shadow" : "text-gray-500 hover:text-gray-300"}`}
              >
                Email
              </button>
              <button
                type="button"
                onClick={() => switchMode("phone")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${mode === "phone" ? "bg-purple-600 text-white shadow" : "text-gray-500 hover:text-gray-300"}`}
              >
                Phone
              </button>
            </div>
          )}

          {/* ── Romy code mode (always shows code input, no prior step needed) ── */}
          {mode === "romy" ? (
            <>
              <div className="mb-7">
                <h2 className="text-xl font-semibold text-white mb-1">Got a code from Romy?</h2>
                <p className="text-gray-500 text-sm">
                  Text Romy <span className="text-purple-300 font-medium">"login"</span> and she'll send you a 6-digit code. Enter it below.
                </p>
              </div>
              <form onSubmit={handleVerifyRomyCode} className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                    Code from Romy
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={code}
                    onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(null); }}
                    placeholder="000000"
                    autoFocus
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-2xl font-bold tracking-[0.35em] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 transition-all placeholder:text-gray-700"
                  />
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <button
                  type="submit"
                  disabled={loading || code.length < 6}
                  className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-colors shadow-lg shadow-purple-900/40 mt-1"
                >
                  {loading ? "Signing in…" : "Sign in →"}
                </button>
              </form>
            </>
          ) : step === "input" ? (
            <>
              <div className="mb-7">
                <h2 className="text-xl font-semibold text-white mb-1">Get started</h2>
                <p className="text-gray-500 text-sm">
                  {mode === "email"
                    ? "Enter your email — we'll send a code. No password needed."
                    : "Enter your phone number — we'll text you a code."}
                </p>
              </div>

              <form onSubmit={handleSendOtp} className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                    {mode === "email" ? "Email address" : "Phone number"}
                  </label>
                  {mode === "email" ? (
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(null); }}
                      placeholder="you@example.com"
                      autoFocus
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 transition-all placeholder:text-gray-600"
                    />
                  ) : (
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); setError(null); }}
                      placeholder="+1 (555) 000-0000"
                      autoFocus
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 transition-all placeholder:text-gray-600"
                    />
                  )}
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <button
                  type="submit"
                  disabled={loading || (mode === "email" ? !email.trim() : !phone.trim())}
                  className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-colors shadow-lg shadow-purple-900/40 mt-1"
                >
                  {loading ? "Sending…" : mode === "email" ? "Continue with email →" : "Text me a code →"}
                </button>
              </form>

              {/* Romy code shortcut — only shown on Phone tab */}
              {mode === "phone" && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={() => switchMode("romy")}
                    className="text-xs text-gray-600 hover:text-gray-400 transition-colors"
                  >
                    Got a code from Romy? Enter it →
                  </button>
                </div>
              )}

              {/* Feature highlights */}
              <div className="mt-8 border-t border-white/5 pt-8 flex flex-col gap-3">
                {[
                  ["🏠", "Household CRM", "Track your people, reminders & conversations"],
                  ["📊", "Fulfillment tracking", "Keep both partners' needs in view"],
                ].map(([icon, title, desc]) => (
                  <div key={title} className="flex items-start gap-3">
                    <span className="text-lg mt-0.5">{icon}</span>
                    <div>
                      <p className="text-white text-xs font-medium">{title}</p>
                      <p className="text-gray-500 text-xs">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="mb-7">
                <h2 className="text-xl font-semibold text-white mb-1">
                  {mode === "email" ? "Check your email" : "Check your texts"}
                </h2>
                <p className="text-gray-500 text-sm">
                  We sent a 6-digit code to{" "}
                  <span className="text-purple-300 font-medium">{mode === "email" ? email : phone}</span>
                </p>
              </div>

              <form onSubmit={handleVerifyOtp} className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                    Verification code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={code}
                    onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(null); }}
                    placeholder="000000"
                    autoFocus
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-2xl font-bold tracking-[0.35em] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 transition-all placeholder:text-gray-700"
                  />
                </div>
                {error && <p className="text-red-400 text-xs">{error}</p>}
                <button
                  type="submit"
                  disabled={loading || code.length < 6}
                  className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-colors shadow-lg shadow-purple-900/40 mt-1"
                >
                  {loading ? "Verifying…" : "Verify & sign in →"}
                </button>
              </form>

              <div className="flex items-center gap-4 mt-5">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendCooldown > 0 || loading}
                  className="text-xs text-gray-500 hover:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                </button>
                <span className="text-gray-700 text-xs">·</span>
                <button
                  type="button"
                  onClick={() => { setStep("input"); setCode(""); setError(null); }}
                  className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                >
                  {mode === "email" ? "Change email" : "Change number"}
                </button>
              </div>
            </>
          )}

          <p className="mt-12 text-gray-600 text-xs">
            By continuing you agree to Romy's{" "}
            <span className="text-gray-500 underline cursor-pointer">Terms</span>
            {" & "}
            <span className="text-gray-500 underline cursor-pointer">Privacy Policy</span>.
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Navigation types ────────────────────────────────────────────────────────

type AppTab = "people" | "settings";
const VALID_TABS: AppTab[] = ["people", "settings"];

const VALID_SECTIONS = ["me", "fulfillment", "buy", "tasks", "chores", "events", "reports", "manage", "vehicles", "maintenance", "profile"] as const;
const VALID_ME_TABS: ContactTab[] = ["schedule", "goals", "habits", "reminders", "remember"];

function getInitialTab(): AppTab {
  const p = new URLSearchParams(window.location.search).get("tab");
  return VALID_TABS.includes(p as AppTab) ? (p as AppTab) : "people";
}
function getInitialSection(): "me" | "fulfillment" | "buy" | "manage" | "vehicles" | "maintenance" | "profile" | null {
  const p = new URLSearchParams(window.location.search).get("section") as typeof VALID_SECTIONS[number] | null;
  return VALID_SECTIONS.includes(p as typeof VALID_SECTIONS[number]) ? p as typeof VALID_SECTIONS[number] : null;
}
function getInitialMeTab(): ContactTab {
  const p = new URLSearchParams(window.location.search).get("meTab") as ContactTab | null;
  return p && VALID_ME_TABS.includes(p) ? p : "schedule";
}
function getInitialMemberId(): number | null {
  const p = new URLSearchParams(window.location.search).get("member");
  const n = p ? parseInt(p, 10) : NaN;
  return isNaN(n) ? null : n;
}

export default function Home() {
  const { isLoading: authLoading, isAuthenticated, householdName, profileComplete, sendOtp, verifyOtp, sendOtpPhone, verifyOtpPhone, verifyRomyCode, logout, refreshProfile } = useAuth();

  // ── Romy real-time events ─────────────────────────────────────────────────
  const { status: romyStatus } = useRomyEvents({
    onIncoming: (body) => {
      toast("📱 Romy got a text", {
        description: body.length > 80 ? body.slice(0, 80) + "…" : body,
        duration: 5000,
      });
    },
    onDone: (reply) => {
      toast("✅ Romy replied", {
        description: reply.length > 80 ? reply.slice(0, 80) + "…" : reply,
        duration: 4000,
      });
    },
  });

  // Track the email that logged in so we can pass it to the setup modal
  const [loginEmail, setLoginEmail] = useState("");
  const [tab, setTab] = useState<AppTab>(getInitialTab);
  const [settingsSection, setSettingsSection] = useState<"romy-brain" | null>(null);
  // ── My own sections nav ──────────────────────────────────────────────────────
  // "me" = viewing my own ContactProfile sub-tab; "fulfillment" = FulfillmentTab; null = other (settings etc)
  const [sideSection, setSideSection] = useState<"me" | "fulfillment" | "buy" | "tasks" | "chores" | "events" | "reports" | "manage" | "vehicles" | "maintenance" | "profile" | null>(
    () => getInitialSection() ?? "me"
  );
  const [meTab, setMeTab] = useState<ContactTab>(getInitialMeTab);
  const [selectedMember, setSelectedMember] = useState<Contact | null>(null);
  const [sidebarContacts, setSidebarContacts] = useState<Contact[]>([]);
  // navPerson: "home" = household admin view; Contact = personal nav for that person
  const [navPerson, setNavPerson] = useState<"home" | Contact>("home");
  const [showAddMember, setShowAddMember] = useState(false);
  const BASE_CONTACTS = import.meta.env.BASE_URL;

  useEffect(() => {
    if (!isAuthenticated) return;
    fetch(`${BASE_CONTACTS}api/contacts`, { credentials: "include" })
      .then(r => r.json()).then(d => {
        const contacts: Contact[] = d.contacts ?? [];
        setSidebarContacts(contacts);
        // Restore selected member from URL after contacts load
        const memberId = getInitialMemberId();
        if (memberId !== null) {
          const match = contacts.find(c => c.id === memberId);
          if (match) {
            setSelectedMember(match);
            setNavPerson(match);
          }
        } else {
          // Default navPerson to self contact
          const self = contacts.find(c => c.relationship === "self");
          const initSection = getInitialSection();
          if (initSection === "vehicles" || initSection === "maintenance" || initSection === "manage") {
            setNavPerson("home");
          } else if (self) {
            setNavPerson(self);
          }
        }
      });
  }, [isAuthenticated, BASE_CONTACTS]);

  // ── Sync nav state → URL so reload restores position ─────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    const params = new URLSearchParams(window.location.search);
    params.set("tab", tab);
    if (sideSection) params.set("section", sideSection); else params.delete("section");
    params.set("meTab", meTab);
    if (selectedMember?.id != null) params.set("member", String(selectedMember.id)); else params.delete("member");
    const newUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, "", newUrl);
  }, [isAuthenticated, tab, sideSection, meTab, selectedMember]);

  const selfContact = sidebarContacts.find(c => c.relationship === "self") ?? null;

  // ── Switch the nav context when the dropdown changes ─────────────────────
  function handleNavPersonChange(person: "home" | Contact) {
    setNavPerson(person);
    if (person === "home") {
      setSelectedMember(null);
      setTab("people");
      setSideSection("vehicles");
    } else if (selfContact && person.id === selfContact.id) {
      setSelectedMember(null);
      setTab("people");
      setSideSection("me");
      setMeTab("schedule");
    } else {
      setSelectedMember(person);
      setTab("people");
      setSideSection("me");
      setMeTab("schedule");
    }
  }

  // ── Navigate to a personal section for whichever person is active ────────
  function navToPersonSection(section: "me", meTabId: ContactTab): void;
  function navToPersonSection(section: "fulfillment" | "buy" | "tasks" | "chores" | "events" | "reports"): void;
  function navToPersonSection(section: string, meTabId?: ContactTab) {
    setTab("people");
    if (section === "me" && meTabId) {
      setSideSection("me");
      setMeTab(meTabId);
      if (navPerson !== "home" && selfContact && navPerson.id !== selfContact.id) {
        setSelectedMember(navPerson);
      } else {
        setSelectedMember(null);
      }
    } else {
      setSideSection(section as typeof sideSection);
      setSelectedMember(null);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0d1117] flex items-center justify-center">
        <div className="text-gray-500 text-sm">Loading…</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        sendOtp={sendOtp}
        verifyOtp={async (email, code) => {
          const result = await verifyOtp(email, code);
          if (result.ok) setLoginEmail(email);
          return result;
        }}
        sendOtpPhone={sendOtpPhone}
        verifyOtpPhone={verifyOtpPhone}
        verifyRomyCode={verifyRomyCode}
      />
    );
  }

  // Show profile setup modal for new users who haven't filled in their profile
  if (!profileComplete) {
    return (
      <ProfileSetupModal
        email={loginEmail}
        onComplete={async () => { await refreshProfile(); }}
        onCancel={async () => { await logout(); }}
      />
    );
  }

  return (
    <div className="flex h-screen bg-[#0d1117] text-white overflow-hidden">


      {/* ── Left Sidebar ── */}
      <aside data-dev-id="Nav.Sidebar" className="w-56 shrink-0 bg-[#090d18] border-r border-white/8 flex flex-col">
        {/* Logo */}
        <div data-dev-id="Nav.Sidebar.Logo" className="px-5 border-b border-white/8 flex items-center gap-4 h-14 shrink-0 overflow-hidden">
          <img src={`${import.meta.env.BASE_URL}romy-avatar.png`} alt="Romy" className="w-7 h-7 rounded-lg object-cover shrink-0 ring-1 ring-purple-500/40" />
          <h1 className="text-lg font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent tracking-tight shrink-0">Romy</h1>
          {romyStatus === "thinking" ? (
            <>
              <span className="flex items-center gap-0.5 shrink-0">
                <span className="w-1 h-1 rounded-full bg-purple-400 animate-bounce [animation-delay:0ms]" />
                <span className="w-1 h-1 rounded-full bg-violet-400 animate-bounce [animation-delay:150ms]" />
                <span className="w-1 h-1 rounded-full bg-cyan-400 animate-bounce [animation-delay:300ms]" />
              </span>
              <span className="text-xs bg-gradient-to-r from-purple-500/80 to-cyan-500/80 bg-clip-text text-transparent font-medium truncate">thinking…</span>
            </>
          ) : (
            <CyclingSubtitle />
          )}
        </div>

        {/* ── Member Switcher dropdown ── */}
        <MemberSwitcher
          contacts={sidebarContacts}
          navPerson={navPerson}
          householdName={householdName}
          onChange={handleNavPersonChange}
          onAddMember={() => setShowAddMember(true)}
        />

        {/* Nav */}
        <nav className="flex-1 px-2 py-3 overflow-y-auto flex flex-col gap-4">

          {navPerson === "home" ? (
            /* ── Home / Admin nav ── */
            <div className="space-y-0.5">
              <button
                data-dev-id="Nav.Sidebar.VehiclesButton"
                onClick={() => { setSideSection("vehicles"); setSelectedMember(null); setTab("people"); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "vehicles" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10m10 0H3m10 0h3.5a.5.5 0 00.5-.5V10a1 1 0 00-.146-.52L15 6.5A1 1 0 0014.17 6H13" /></svg>
                <span className="flex-1 truncate">Vehicles</span>
              </button>
              <button
                data-dev-id="Nav.Sidebar.MaintenanceButton"
                onClick={() => { setSideSection("maintenance"); setSelectedMember(null); setTab("people"); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "maintenance" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                <span className="flex-1 truncate">Maintenance</span>
              </button>
              <button
                data-dev-id="Nav.Sidebar.HouseholdRememberButton"
                onClick={() => { setSideSection("remember"); setSelectedMember(null); setTab("people"); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "remember" && navPerson === "home" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>
                <span className="flex-1 truncate">Remember</span>
                <NavInfoTooltip text="Things Romy should remember about this household. Ask her anything via text." />
              </button>
            </div>
          ) : (
            /* ── Personal sections nav (self or any member) ── */
            <div className="space-y-0.5">
              {([
                { id: "schedule" as ContactTab, label: "Schedule", tip: "Your week at a glance — habits, reminders, and schedule items by day.", icon: <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg> },
                { id: "goals" as ContactTab,    label: "Goals",    tip: "Long-term personal goals with target dates and progress status.", icon: <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg> },
                { id: "habits" as ContactTab,   label: "Habits",   tip: "Build routines that stick. Track streaks and log completions daily, weekly, or on custom schedules.", icon: <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
                { id: "reminders" as ContactTab, label: "Reminders", tip: "Smart nudges Romy sends via SMS — one-time or recurring, timed to the minute.", icon: <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg> },
                { id: "remember" as ContactTab, label: "Remember", tip: "Things Romy should know about this person. Ask her anything later via text.", icon: <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg> },
              ]).map(({ id, label, icon, tip }) => {
                const isSelf = selfContact && navPerson !== "home" && navPerson.id === selfContact.id;
                const isActive = sideSection === "me" && meTab === id && (isSelf ? !selectedMember : selectedMember?.id === (navPerson as Contact).id);
                return (
                  <button key={id}
                    data-dev-id={`Nav.Sidebar.${label}Button`}
                    onClick={() => navToPersonSection("me", id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                      isActive ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                    }`}>
                    {icon}<span className="flex-1 truncate">{label}</span><NavInfoTooltip text={tip} />
                  </button>
                );
              })}
              {/* Fulfillment */}
              <button
                data-dev-id="Nav.Sidebar.FulfillmentButton"
                onClick={() => navToPersonSection("fulfillment")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "fulfillment" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
                <span className="flex-1 truncate">Fulfillment</span>
                <NavInfoTooltip text="Track how fulfilled each partner feels across key life areas. Rate and reflect regularly to keep both people's needs visible." />
              </button>
              {/* Buy */}
              <button
                data-dev-id="Nav.Sidebar.BuyButton"
                onClick={() => navToPersonSection("buy")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "buy" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                <span className="flex-1 truncate">Buy</span>
                <NavInfoTooltip text="Shared shopping list organized by store. Add items anytime and check them off together." />
              </button>
              {/* Tasks */}
              <button
                data-dev-id="Nav.Sidebar.TasksButton"
                onClick={() => navToPersonSection("tasks")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "tasks" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>
                <span className="flex-1 truncate">Tasks</span>
                <NavInfoTooltip text="One-off to-dos tied to your contact profile — things to get done once, not on a repeating schedule." />
              </button>
              {/* Chores */}
              <button
                data-dev-id="Nav.Sidebar.ChoresButton"
                onClick={() => navToPersonSection("chores")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "chores" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span className="flex-1 truncate">Chores</span>
                <NavInfoTooltip text="Household repeating tasks like cleaning, maintenance, or errands." />
              </button>
              {/* Events */}
              <button
                data-dev-id="Nav.Sidebar.EventsButton"
                onClick={() => navToPersonSection("events")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "events" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                <span className="flex-1 truncate">Events</span>
                <NavInfoTooltip text="Upcoming events tied to your contacts — appointments, plans, birthdays, and occasions to remember." />
              </button>
              {/* Reports */}
              <button
                data-dev-id="Nav.Sidebar.ReportsButton"
                onClick={() => navToPersonSection("reports")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                  sideSection === "reports" ? "bg-violet-600/20 text-violet-300 border border-violet-500/25" : "text-gray-500 hover:text-gray-200 hover:bg-white/5 border border-transparent"
                }`}>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                <span className="flex-1 truncate">Reports</span>
                <NavInfoTooltip text="Schedule daily, weekly, or monthly digests Romy sends you." />
              </button>
            </div>
          )}

        </nav>

        {/* Footer: Profile + Settings icon */}
        <div data-dev-id="Nav.Sidebar.Footer" className="px-2 py-3 border-t border-white/8 flex items-center gap-1">
          <button
            data-dev-id="Nav.Sidebar.MyProfileButton"
            onClick={() => { setTab("people"); setSideSection("profile"); setSelectedMember(null); }}
            className={`flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all text-left border ${sideSection === "profile" ? "bg-violet-600/20 text-violet-300 border-violet-500/25" : "text-gray-500 hover:text-gray-300 hover:bg-white/5 border-transparent"}`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
            <span className="flex-1 truncate">My Profile</span>
          </button>
          <button
            data-dev-id="Nav.Sidebar.SettingsButton"
            onClick={() => { setTab("settings"); setSelectedMember(null); setSideSection(null); }}
            title="Settings"
            className={`p-2.5 rounded-xl transition-all border ${tab === "settings" ? "bg-violet-600/20 text-violet-400 border-violet-500/25" : "text-gray-600 hover:text-gray-300 hover:bg-white/5 border-transparent"}`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
          </button>
        </div>
      </aside>

      {/* ── Add Member Modal (from dropdown) ── */}
      {showAddMember && (
        <AddContactModal
          BASE={import.meta.env.BASE_URL}
          onAdded={c => {
            setSidebarContacts(prev => [...prev, c]);
            setShowAddMember(false);
            handleNavPersonChange(c);
          }}
          onClose={() => setShowAddMember(false)}
        />
      )}

      {/* ── Main Content ── */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Slim top header */}
        <div data-dev-id="Nav.TopBar" className="shrink-0 flex items-center justify-end gap-3 px-6 border-b border-white/5 h-10">
          <DevViewToggle />
          <UndoButton />
          <LiveClock />
        </div>
        <div className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-6 py-8">
        {tab === "people" && (() => {
          const BASE = import.meta.env.BASE_URL;
          // Panels that don't need the contact guard
          if (sideSection === "fulfillment") return <FulfillmentTab />;
          if (sideSection === "buy") return <BuyTab />;
          if (sideSection === "tasks" && selfContact) return <TasksTab contactId={selfContact.id} BASE={BASE} />;
          if (sideSection === "chores") return <ChoresTab />;
          if (sideSection === "events" && selfContact) return <EventsTab contactId={selfContact.id} BASE={BASE} />;
          if (sideSection === "remember" && navPerson === "home") return <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6"><RememberTab BASE={BASE} /></div>;
          if (sideSection === "vehicles") return <VehiclesTab BASE={BASE} />;
          if (sideSection === "maintenance") return <MaintenanceTab BASE={BASE} />;
          if (sideSection === "profile") return <MyProfilePanel onLogout={logout} />;
          if (sideSection === "reports") return <ReportsTab BASE={BASE} />;
          // Viewing a specific household member — drive their active tab from the sidebar
          if (selectedMember) {
            return (
              <div className="max-w-5xl mx-auto">
                <ContactProfile
                  contact={selectedMember}
                  BASE={BASE}
                  activeTab={meTab}
                  onTabChange={setMeTab}
                  hideTabs
                  allContacts={sidebarContacts}
                  onUpdated={c => { setSidebarContacts(prev => prev.map(x => x.id === c.id ? c : x)); setSelectedMember(c); setNavPerson(c); }}
                  onDeleted={() => { setSidebarContacts(prev => prev.filter(x => x.id !== selectedMember.id)); setSelectedMember(null); setNavPerson("home"); }}
                />
              </div>
            );
          }
          // Manage all members view
          if (sideSection === "manage" || (!sideSection && !selectedMember)) {
            return <PeopleTab />;
          }
          // My own sections — show self contact if found, otherwise show manage view
          if (sideSection === "me" && selfContact) {
            return (
              <div className="max-w-5xl mx-auto">
                <ContactProfile
                  contact={selfContact}
                  BASE={BASE}
                  activeTab={meTab}
                  onTabChange={setMeTab}
                  hideTabs
                  allContacts={sidebarContacts}
                  onUpdated={c => setSidebarContacts(prev => prev.map(x => x.id === c.id ? c : x))}
                  onDeleted={() => setSidebarContacts(prev => prev.filter(x => x.id !== selfContact.id))}
                />
              </div>
            );
          }
          // Self contact not set up yet — show manage view
          return <PeopleTab />;
        })()}
        {tab === "settings" && settingsSection === "romy-brain" && (
          <div>
            <button
              onClick={() => setSettingsSection(null)}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-white transition-colors mb-6"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Settings
            </button>
            <RomyBrain />
          </div>
        )}
        {tab === "settings" && !settingsSection && (
          <SettingsPanel onLogout={logout} onOpenRomyBrain={() => setSettingsSection("romy-brain")} onHouseholdNameSaved={refreshProfile} />
        )}
        </div>
        </div>
      </main>
    </div>
  );
}
