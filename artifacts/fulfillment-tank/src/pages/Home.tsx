import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { useAuth } from "@/lib/useAuth";
import {
  LogEntry,
  EventType,
  DayRecord,
  Idea,
  IdeaCategory,
  Story,
  StoryCategory,
  VideoLink,
  LinkCategory,
  PeriodLog,
  HotThought,
  MeditationStage,
  Experience,
  ExperienceCategory,
  EVENT_TYPES,
  generateId,
  todayString,
  toDateString,
  calculateHistory,
  getStatus,
  DECAY_PER_DAY,
} from "@/lib/storage";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

// ─── API helpers ─────────────────────────────────────────────────────────────

const api = {
  async getEntries(owner = "tim"): Promise<LogEntry[]> {
    const res = await fetch(`/api/entries?owner=${owner}`, { credentials: "include" });
    if (!res.ok) throw new Error("Failed to load entries");
    const data = await res.json();
    return data.entries;
  },
  async createEntry(entry: LogEntry, owner = "tim"): Promise<LogEntry> {
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ ...entry, owner }),
    });
    if (!res.ok) throw new Error("Failed to create entry");
    return res.json();
  },
  async updateEntry(entry: LogEntry): Promise<LogEntry> {
    const res = await fetch(`/api/entries/${entry.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(entry),
    });
    if (!res.ok) throw new Error("Failed to update entry");
    return res.json();
  },
  async deleteEntry(id: string): Promise<void> {
    const res = await fetch(`/api/entries/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) throw new Error("Failed to delete entry");
  },
  async getIdeas(): Promise<Idea[]> {
    const res = await fetch("/api/ideas", { credentials: "include" });
    if (!res.ok) throw new Error("Failed to load ideas");
    const data = await res.json();
    return data.ideas;
  },
  async createIdea(idea: Idea): Promise<Idea> {
    const res = await fetch("/api/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(idea),
    });
    if (!res.ok) throw new Error("Failed to create idea");
    return res.json();
  },
  async updateIdea(idea: Idea): Promise<Idea> {
    const res = await fetch(`/api/ideas/${idea.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(idea),
    });
    if (!res.ok) throw new Error("Failed to update idea");
    return res.json();
  },
  async deleteIdea(id: string): Promise<void> {
    const res = await fetch(`/api/ideas/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) throw new Error("Failed to delete idea");
  },
  async getCategories(): Promise<IdeaCategory[]> {
    const res = await fetch("/api/categories", { credentials: "include" });
    if (!res.ok) throw new Error("Failed to load categories");
    const data = await res.json();
    return data.categories;
  },
  async createCategory(cat: IdeaCategory): Promise<IdeaCategory> {
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(cat),
    });
    if (!res.ok) throw new Error("Failed to create category");
    return res.json();
  },
  async renameCategory(id: string, name: string): Promise<IdeaCategory> {
    const res = await fetch(`/api/categories/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error("Failed to rename category");
    return res.json();
  },
  async deleteCategory(id: string): Promise<void> {
    const res = await fetch(`/api/categories/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) throw new Error("Failed to delete category");
  },
  async markIdeaUsed(ideaId: string, entryDate: string): Promise<Idea> {
    const res = await fetch(`/api/ideas/${ideaId}/use`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ entryDate }),
    });
    if (!res.ok) throw new Error("Failed to mark idea used");
    return res.json();
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function timeSinceDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const past = new Date(y, m - 1, d);
  const now = new Date();
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((nowMidnight.getTime() - past.getTime()) / 86400000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 30) return `${diffDays} days ago`;
  const months = Math.floor(diffDays / 30);
  const remDays = diffDays - months * 30;
  if (remDays === 0) return `${months} month${months > 1 ? "s" : ""} ago`;
  return `${months} month${months > 1 ? "s" : ""} ${remDays} day${remDays > 1 ? "s" : ""} ago`;
}

const IMAGE_MARKER_RE = /^\[image:(\/objects\/[^\]]+)\]$/;

function renderStoryBody(body: string, base: string): ReactNode {
  const lines = body.split("\n");
  const nodes: ReactNode[] = [];
  let textBuffer: string[] = [];

  function flushText() {
    if (textBuffer.length === 0) return;
    nodes.push(
      <span key={nodes.length} className="whitespace-pre-wrap">{textBuffer.join("\n")}</span>
    );
    textBuffer = [];
  }

  for (const line of lines) {
    const m = line.match(IMAGE_MARKER_RE);
    if (m) {
      flushText();
      const src = `${base}api/storage${m[1]}`;
      nodes.push(
        <img
          key={nodes.length}
          src={src}
          alt="story image"
          className="max-w-full rounded-xl my-4 border border-white/10"
          loading="lazy"
        />
      );
    } else {
      textBuffer.push(line);
    }
  }
  flushText();
  return <>{nodes}</>;
}

type StoryBlock =
  | { id: string; type: "text"; content: string }
  | { id: string; type: "image"; objectPath: string };

function parseBodyToBlocks(body: string): StoryBlock[] {
  const segments = body.split(/(\[image:\/objects\/[^\]]+\])/);
  const blocks: StoryBlock[] = [];
  for (const seg of segments) {
    const m = seg.match(/^\[image:(\/objects\/[^\]]+)\]$/);
    if (m) {
      blocks.push({ id: generateId(), type: "image", objectPath: m[1] });
    } else {
      blocks.push({ id: generateId(), type: "text", content: seg.replace(/^\n+|\n+$/g, "") });
    }
  }
  const filtered = blocks.filter((b, i) => {
    if (b.type === "text" && b.content === "") {
      const prev = blocks[i - 1];
      const next = blocks[i + 1];
      if (prev?.type === "image" || next?.type === "image") return false;
    }
    return true;
  });
  if (filtered.length === 0) return [{ id: generateId(), type: "text", content: "" }];
  if (filtered[0].type === "image") filtered.unshift({ id: generateId(), type: "text", content: "" });
  if (filtered[filtered.length - 1].type === "image") filtered.push({ id: generateId(), type: "text", content: "" });
  return filtered;
}

function serializeBlocksToBody(blocks: StoryBlock[]): string {
  return blocks
    .map((b) => (b.type === "image" ? `[image:${b.objectPath}]` : b.content))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatShort(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// ─── Login Screen ─────────────────────────────────────────────────────────────

function LoginScreen({
  sendOtp,
  verifyOtp,
}: {
  sendOtp: (email: string) => Promise<boolean>;
  verifyOtp: (email: string, code: string) => Promise<boolean>;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    const ok = await sendOtp(email.trim());
    setLoading(false);
    if (ok) {
      setStep("code");
      setResendCooldown(60);
    } else {
      setError("Couldn't send code. Please try again.");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    const ok = await verifyOtp(email.trim(), code.trim());
    setLoading(false);
    if (!ok) {
      setError("Invalid or expired code — try again.");
      setCode("");
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    setError(null);
    setCode("");
    await sendOtp(email.trim());
    setLoading(false);
    setResendCooldown(60);
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex flex-col items-center justify-center px-4">
      <div className="text-center max-w-sm w-full">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent mb-3">
          Fulfillment Tank
        </h1>

        {step === "email" ? (
          <>
            <p className="text-gray-500 text-sm mb-8">
              Enter your email to receive a login code.
            </p>
            <form onSubmit={handleSendOtp} className="flex flex-col gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(null); }}
                placeholder="you@example.com"
                autoFocus
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3 text-white text-center text-base focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
              />
              {error && <p className="text-red-400 text-sm">{error}</p>}
              <button
                type="submit"
                disabled={loading || !email.trim()}
                className="px-8 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-2xl font-medium transition-colors shadow-lg shadow-purple-900/30"
              >
                {loading ? "Sending…" : "Send Code"}
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="text-gray-500 text-sm mb-1">
              Code sent to
            </p>
            <p className="text-purple-300 text-sm font-medium mb-8">{email}</p>
            <form onSubmit={handleVerifyOtp} className="flex flex-col gap-3">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(null); }}
                placeholder="000000"
                autoFocus
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3 text-white text-center text-3xl font-bold tracking-[0.3em] focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-700"
              />
              {error && <p className="text-red-400 text-sm">{error}</p>}
              <button
                type="submit"
                disabled={loading || code.length < 6}
                className="px-8 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-2xl font-medium transition-colors shadow-lg shadow-purple-900/30"
              >
                {loading ? "Verifying…" : "Verify Code"}
              </button>
              <div className="flex items-center justify-center gap-3 mt-1">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendCooldown > 0 || loading}
                  className="text-xs text-gray-500 hover:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                </button>
                <span className="text-gray-700">·</span>
                <button
                  type="button"
                  onClick={() => { setStep("email"); setCode(""); setError(null); }}
                  className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                >
                  Change email
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Tank Visual ─────────────────────────────────────────────────────────────

function TankVisual({ level }: { level: number }) {
  const status = getStatus(level);
  const fillColor =
    level >= 80 ? "#22d3ee" : level >= 50 ? "#a855f7" : level >= 20 ? "#6366f1" : "#ef4444";
  const statusColor =
    level >= 80
      ? "text-cyan-400"
      : level >= 50
        ? "text-purple-400"
        : level >= 20
          ? "text-indigo-400"
          : "text-red-400";

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-28 h-64 rounded-2xl border-2 border-white/10 bg-white/5 overflow-hidden shadow-2xl">
        <div
          className="absolute bottom-0 left-0 right-0 transition-all duration-700 ease-out"
          style={{ height: `${level}%`, background: `linear-gradient(to top, ${fillColor}cc, ${fillColor}66)` }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-3xl font-bold text-white drop-shadow-lg">{level}</span>
        </div>
        {[25, 50, 75].map((mark) => (
          <div key={mark} className="absolute left-0 right-0 border-t border-white/10" style={{ bottom: `${mark}%` }} />
        ))}
      </div>
      <div className={`text-lg font-semibold ${statusColor}`}>{status}</div>
    </div>
  );
}

// ─── Custom Chart Tooltip ─────────────────────────────────────────────────────

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
}) => {
  if (active && payload?.length && label) {
    const level = payload[0].value;
    return (
      <div className="bg-[#1a1f35] border border-white/10 rounded-xl px-3 py-2 text-xs">
        <p className="text-gray-400">{formatShort(label)}</p>
        <p className="text-white font-bold">Level: {level}</p>
        <p className="text-purple-400">{getStatus(level)}</p>
      </div>
    );
  }
  return null;
};

// ─── Edit Entry Modal ─────────────────────────────────────────────────────────

function EditModal({
  entry,
  ideas,
  onSave,
  onClose,
}: {
  entry: LogEntry;
  ideas: Idea[];
  onSave: (updated: LogEntry) => void;
  onClose: () => void;
}) {
  const [eventType, setEventType] = useState<EventType>(entry.eventType);
  const [note, setNote] = useState(entry.note || "");
  const [showPicker, setShowPicker] = useState(false);
  const [linkedIdea, setLinkedIdea] = useState<Idea | null>(
    ideas.find((i) => i.id === entry.ideaId) ?? null
  );

  const handleSave = () => {
    const def = EVENT_TYPES[eventType];
    onSave({
      ...entry,
      eventType,
      label: def.label,
      value: def.value,
      note: note.trim() || undefined,
      ideaId: linkedIdea?.id ?? null,
    });
  };

  const pickIdea = (idea: Idea) => {
    setLinkedIdea(idea);
    setShowPicker(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-[#1a1f35] border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
        <h2 className="text-lg font-bold text-white mb-4">Edit Entry</h2>

        <div className="mb-4">
          <p className="text-xs text-gray-400 mb-2 uppercase tracking-wide">Event Type</p>
          <div className="flex flex-col gap-2">
            {(Object.entries(EVENT_TYPES) as [EventType, (typeof EVENT_TYPES)[EventType]][]).map(([key, def]) => (
              <button
                key={key}
                onClick={() => setEventType(key)}
                className={`text-left px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                  eventType === key
                    ? "border-purple-500 bg-purple-500/20 text-white"
                    : "border-white/10 bg-white/5 text-gray-300 hover:border-white/20"
                }`}
              >
                <span style={{ color: def.color }}>
                  {def.value > 0 ? "+" : ""}{def.value}
                </span>{" "}— {def.label}
              </button>
            ))}
          </div>
        </div>

        {/* Idea */}
        <div className="mb-4">
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Idea (optional)</p>
          {linkedIdea ? (
            <div className="flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl px-3 py-2.5 mb-2">
              <span className="text-sm text-cyan-300 font-medium flex-1 min-w-0 truncate">💡 {linkedIdea.title}</span>
              <button
                onClick={() => setLinkedIdea(null)}
                className="text-gray-500 hover:text-red-400 text-xs shrink-0 transition-colors px-1"
              >✕</button>
              {ideas.length > 0 && (
                <button
                  onClick={() => setShowPicker(!showPicker)}
                  className="text-xs text-gray-500 hover:text-cyan-300 border border-white/10 hover:border-cyan-500/40 px-2 py-0.5 rounded-lg transition-all shrink-0"
                >
                  Change
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={() => setShowPicker(!showPicker)}
              disabled={ideas.length === 0}
              className={`w-full text-left text-sm border border-dashed rounded-xl px-3 py-2.5 transition-all mb-2 ${
                ideas.length > 0
                  ? "text-gray-400 border-white/15 hover:border-cyan-500/40 hover:text-cyan-400"
                  : "text-gray-600 border-white/8 cursor-default"
              }`}
            >
              {ideas.length > 0 ? "💡 Pick from Ideas Bank…" : "No ideas yet"}
            </button>
          )}
          {showPicker && ideas.length > 0 && (
            <div className="bg-[#0d1117] border border-white/10 rounded-xl max-h-40 overflow-y-auto">
              {ideas.map((idea) => (
                <button
                  key={idea.id}
                  onClick={() => pickIdea(idea)}
                  className="w-full text-left px-3 py-2.5 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors"
                >
                  <p className="text-sm text-white font-medium">{idea.title}</p>
                  {idea.details && <p className="text-xs text-gray-500 mt-0.5 truncate">{idea.details}</p>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Note */}
        <div className="mb-5">
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Note (optional)</p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white resize-none focus:outline-none focus:border-purple-500"
            rows={2}
            placeholder="Add a note..."
          />
        </div>

        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Ideas Picker Modal ───────────────────────────────────────────────────────

function IdeasPickerModal({
  ideas,
  onSelect,
  onClose,
}: {
  ideas: Idea[];
  onSelect: (idea: Idea) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const filtered = ideas.filter(
    (i) =>
      i.title.toLowerCase().includes(search.toLowerCase()) ||
      (i.details?.toLowerCase().includes(search.toLowerCase()) ?? false),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-[#1a1f35] border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="p-4 border-b border-white/8">
          <h2 className="text-sm font-bold text-white mb-3">Pick from Ideas Bank</h2>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ideas..."
            autoFocus
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 placeholder:text-gray-600"
          />
        </div>
        <div className="max-h-72 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-8">
              {search ? "No matching ideas" : "No ideas saved yet"}
            </p>
          ) : (
            filtered.map((idea) => (
              <button
                key={idea.id}
                onClick={() => onSelect(idea)}
                className="w-full text-left px-4 py-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors"
              >
                <p className="text-sm text-white font-medium">{idea.title}</p>
                {idea.details && <p className="text-xs text-gray-500 mt-0.5">{idea.details}</p>}
              </button>
            ))
          )}
        </div>
        <div className="p-3 border-t border-white/8">
          <button onClick={onClose} className="w-full text-sm text-gray-500 hover:text-white transition-colors py-1">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Ideas Bank Tab ───────────────────────────────────────────────────────────

const CAT_COLORS = [
  { bg: "bg-purple-500/20", border: "border-purple-500/40", text: "text-purple-300", dot: "bg-purple-400" },
  { bg: "bg-cyan-500/20", border: "border-cyan-500/40", text: "text-cyan-300", dot: "bg-cyan-400" },
  { bg: "bg-pink-500/20", border: "border-pink-500/40", text: "text-pink-300", dot: "bg-pink-400" },
  { bg: "bg-amber-500/20", border: "border-amber-500/40", text: "text-amber-300", dot: "bg-amber-400" },
  { bg: "bg-green-500/20", border: "border-green-500/40", text: "text-green-300", dot: "bg-green-400" },
  { bg: "bg-blue-500/20", border: "border-blue-500/40", text: "text-blue-300", dot: "bg-blue-400" },
];

function getCatColor(idx: number) {
  return CAT_COLORS[idx % CAT_COLORS.length];
}

const WORTH_LEVELS = [
  { value: 100,  label: "+100", short: "Extreme / Peak",           color: "text-purple-300",  border: "border-purple-500/40",  bg: "bg-purple-500/10"  },
  { value: 50,   label: "+50",  short: "Intense / Passionate",     color: "text-purple-400",  border: "border-purple-400/30",  bg: "bg-purple-400/8"   },
  { value: 30,   label: "+30",  short: "Good Mutual",              color: "text-indigo-300",  border: "border-indigo-400/30",  bg: "bg-indigo-400/8"   },
  { value: 10,   label: "+10",  short: "Low Connection / Solo",    color: "text-blue-400",    border: "border-blue-400/30",    bg: "bg-blue-400/8"     },
  { value: 0,    label: "0",    short: "No Intimacy Day",          color: "text-gray-500",    border: "border-white/10",       bg: "bg-white/3"        },
  { value: -10,  label: "−10",  short: "Soft Miss / Mismatch",     color: "text-orange-400",  border: "border-orange-400/30",  bg: "bg-orange-400/8"   },
  { value: -30,  label: "−30",  short: "Rejection / Disconnect",   color: "text-red-400",     border: "border-red-400/30",     bg: "bg-red-400/8"      },
] as const;

function getWorthLevel(worth: number | null | undefined) {
  if (worth == null) return null;
  return WORTH_LEVELS.find(w => w.value === worth) ?? null;
}

function WorthPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {WORTH_LEVELS.map(w => {
        const active = value === w.value;
        return (
          <button
            key={w.value}
            type="button"
            onClick={() => onChange(active ? null : w.value)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition-all ${
              active
                ? `${w.bg} ${w.border} ${w.color} ring-1 ring-inset ring-white/10`
                : "bg-white/3 border-white/8 text-gray-500 hover:border-white/20 hover:text-gray-300"
            }`}
          >
            <span className={`font-semibold tabular-nums ${active ? w.color : ""}`}>{w.label}</span>
            <span className="opacity-70 hidden sm:inline">{w.short}</span>
          </button>
        );
      })}
    </div>
  );
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function IdeasBankTab({ entries }: { entries: LogEntry[] }) {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [categories, setCategories] = useState<IdeaCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // top-level view toggle — default to ideas list
  const [view, setView] = useState<"history" | "ideas">("ideas");

  // filter: null = All, "none" = Uncategorized, else categoryId
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  // list vs browse mode inside the ideas view
  const [browseMode, setBrowseMode] = useState(true);
  const [browseStack, setBrowseStack] = useState<number[]>([]);
  const [browsePos, setBrowsePos] = useState(-1);
  const browseQueueRef = useRef<number[]>([]);

  // add idea modal
  const [showAddModal, setShowAddModal] = useState(false);

  // add idea form
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [newCatId, setNewCatId] = useState<string>("");
  const [newWorth, setNewWorth] = useState<number | null>(null);

  // edit idea
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDetails, setEditDetails] = useState("");
  const [editCatId, setEditCatId] = useState<string>("");
  const [editWorth, setEditWorth] = useState<number | null>(null);

  // category management
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");

  useEffect(() => {
    Promise.all([api.getIdeas(), api.getCategories()])
      .then(([loadedIdeas, loadedCats]) => {
        setIdeas(loadedIdeas);
        setCategories(loadedCats);
      })
      .finally(() => setLoading(false));
  }, []);

  // ── Category CRUD ──────────────────────────────────────────────────────────

  const addCategory = async () => {
    if (!newCatName.trim()) return;
    const cat: IdeaCategory = { id: generateId(), name: newCatName.trim(), createdAt: Date.now() };
    const saved = await api.createCategory(cat);
    setCategories((prev) => [...prev, saved]);
    setNewCatName("");
    setShowAddCat(false);
    setSelectedCat(saved.id);
  };

  const startEditCat = (cat: IdeaCategory) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
  };

  const saveEditCat = async (id: string) => {
    if (!editCatName.trim()) return;
    const saved = await api.renameCategory(id, editCatName.trim());
    setCategories((prev) => prev.map((c) => (c.id === id ? saved : c)));
    setEditingCatId(null);
  };

  const deleteCategory = async (id: string) => {
    await api.deleteCategory(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setIdeas((prev) => prev.map((i) => (i.categoryId === id ? { ...i, categoryId: null } : i)));
    if (selectedCat === id) setSelectedCat(null);
  };

  // ── Idea CRUD ──────────────────────────────────────────────────────────────

  const addIdea = async () => {
    if (!title.trim()) return;
    const idea: Idea = {
      id: generateId(),
      title: title.trim(),
      details: details.trim() || undefined,
      categoryId: newCatId || null,
      worth: newWorth ?? null,
      createdAt: Date.now(),
    };
    const saved = await api.createIdea(idea);
    setIdeas((prev) => [saved, ...prev]);
    setTitle("");
    setDetails("");
    setNewCatId("");
    setNewWorth(null);
    setShowAddModal(false);
  };

  const startEdit = (idea: Idea) => {
    setEditingId(idea.id);
    setEditTitle(idea.title);
    setEditDetails(idea.details || "");
    setEditCatId(idea.categoryId ?? "");
    setEditWorth(idea.worth ?? null);
  };

  const saveEdit = async (id: string) => {
    if (!editTitle.trim()) return;
    const original = ideas.find((i) => i.id === id);
    if (!original) return;
    const updated = {
      ...original,
      title: editTitle.trim(),
      details: editDetails.trim() || undefined,
      categoryId: editCatId || null,
      worth: editWorth,
    };
    const saved = await api.updateIdea(updated);
    setIdeas((prev) => prev.map((i) => (i.id === id ? saved : i)));
    setEditingId(null);
  };

  const deleteIdea = async (id: string) => {
    await api.deleteIdea(id);
    setIdeas((prev) => prev.filter((i) => i.id !== id));
  };

  const markUsed = async (idea: Idea) => {
    const today = new Date().toISOString().slice(0, 10);
    const updated = await api.markIdeaUsed(idea.id, today);
    setIdeas((prev) => prev.map((i) => (i.id === idea.id ? { ...i, usedAt: updated.usedAt } : i)));
  };

  // ── Filtering ──────────────────────────────────────────────────────────────

  const usedIdeas = [...ideas].filter((i) => i.usedAt).sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0));

  const visibleIdeas =
    selectedCat === null
      ? ideas
      : selectedCat === "none"
        ? ideas.filter((i) => !i.categoryId)
        : selectedCat === "used"
          ? usedIdeas
          : ideas.filter((i) => i.categoryId === selectedCat);

  function fmtUsedDate(ts: number): string {
    return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function daysAgo(ts: number): string {
    const d = Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24));
    if (d === 0) return "today";
    if (d === 1) return "1 day ago";
    return `${d} days ago`;
  }

  const ideaHistory = [...entries]
    .filter((e) => e.ideaId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const catMap = Object.fromEntries(categories.map((c, i) => [c.id, { ...c, colorIdx: i }]));

  // ── Browse (carousel) logic ─────────────────────────────────────────────────

  // Reset queue whenever the filtered pool or mode changes
  useEffect(() => {
    if (browseMode && visibleIdeas.length > 0) {
      const queue = shuffle(visibleIdeas.map((_, i) => i));
      const first = queue.shift()!;
      browseQueueRef.current = queue;
      setBrowseStack([first]);
      setBrowsePos(0);
    } else if (browseMode) {
      browseQueueRef.current = [];
      setBrowseStack([]);
      setBrowsePos(-1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browseMode, selectedCat, ideas.length]);

  function browseRight() {
    // If we haven't reached the end of already-visited history, just advance
    if (browsePos < browseStack.length - 1) {
      setBrowsePos(p => p + 1);
      return;
    }
    // Refill queue if exhausted
    if (browseQueueRef.current.length === 0) {
      browseQueueRef.current = shuffle(visibleIdeas.map((_, i) => i));
    }
    const idx = browseQueueRef.current.shift()!;
    setBrowseStack(prev => [...prev, idx]);
    setBrowsePos(prev => prev + 1);
  }

  function browseLeft() {
    if (browsePos > 0) setBrowsePos(p => p - 1);
  }

  const browseIdea = browsePos >= 0 && browsePos < browseStack.length
    ? (visibleIdeas[browseStack[browsePos]] ?? null)
    : null;

  if (loading) {
    return <div className="text-center py-20 text-gray-500 text-sm">Loading…</div>;
  }

  return (
    <div>
      {/* ── View Toggle ── */}
      <div className="flex gap-2 mb-4 items-center">
        <div className="flex gap-1 bg-white/3 border border-white/8 rounded-2xl p-1 flex-1">
          <button
            onClick={() => setView("ideas")}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all ${
              view === "ideas"
                ? "bg-[#1e2740] text-white shadow-sm border border-white/10"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            All Ideas
          </button>
          <button
            onClick={() => setView("history")}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all ${
              view === "history"
                ? "bg-[#1e2740] text-white shadow-sm border border-white/10"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            History
          </button>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="w-10 h-10 flex items-center justify-center bg-purple-600 hover:bg-purple-500 text-white rounded-2xl text-xl font-light transition-all shrink-0"
          title="Add idea"
        >+</button>
      </div>

      {/* ── HISTORY VIEW ── */}
      {view === "history" && (
        <div>
          {ideaHistory.length === 0 ? (
            <div className="bg-[#13182a] border border-white/8 rounded-2xl p-12 text-center">
              <p className="text-4xl mb-3">📖</p>
              <p className="text-gray-400 text-sm font-medium">No idea history yet</p>
              <p className="text-gray-600 text-xs mt-1">Link an idea to an event in the Tracker to start building history.</p>
            </div>
          ) : (
            <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
              <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">
                Idea Usage History ({ideaHistory.length})
              </p>
              <div className="flex flex-col gap-2">
                {ideaHistory.map((entry) => {
                  const idea = ideas.find((i) => i.id === entry.ideaId);
                  const def = EVENT_TYPES[entry.eventType as EventType];
                  const catEntry = idea?.categoryId ? catMap[idea.categoryId] : null;
                  const catColor = catEntry ? getCatColor(catEntry.colorIdx) : null;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center gap-3 bg-white/3 border border-white/8 rounded-xl px-4 py-3"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm text-white font-medium truncate">
                            💡 {idea?.title ?? "Unknown idea"}
                          </p>
                          {catEntry && catColor && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border ${catColor.bg} ${catColor.border} ${catColor.text} shrink-0`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${catColor.dot}`} />
                              {catEntry.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-xs font-medium" style={{ color: def?.color ?? "#6b7280" }}>
                            {def?.short ?? entry.eventType}
                          </span>
                          <span className="text-gray-700 text-xs">·</span>
                          <span className="text-xs text-gray-500">{formatDate(entry.date)}</span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-xs text-gray-500 whitespace-nowrap">{timeSinceDate(entry.date)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── ALL IDEAS VIEW ── */}
      {view === "ideas" && (
      <div>

      {/* ── Category Filter Bar ── */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-4 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* All */}
          <button
            onClick={() => setSelectedCat(null)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
              selectedCat === null
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
            }`}
          >
            All ({ideas.length})
          </button>

          {/* Recently Used */}
          {usedIdeas.length > 0 && (
            <button
              onClick={() => setSelectedCat("used")}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 ${
                selectedCat === "used"
                  ? "bg-amber-500/20 border-amber-500/40 text-amber-300"
                  : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 opacity-80" />
              Recently Used ({usedIdeas.length})
            </button>
          )}

          {/* Uncategorized */}
          {ideas.some((i) => !i.categoryId) && (
            <button
              onClick={() => setSelectedCat("none")}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                selectedCat === "none"
                  ? "bg-white/15 border-white/25 text-white"
                  : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
              }`}
            >
              Uncategorized ({ideas.filter((i) => !i.categoryId).length})
            </button>
          )}

          {/* Category pills */}
          {categories.map((cat, idx) => {
            const color = getCatColor(idx);
            const count = ideas.filter((i) => i.categoryId === cat.id).length;
            const isActive = selectedCat === cat.id;
            return (
              <div key={cat.id} className="flex items-center gap-0.5 group">
                {editingCatId === cat.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editCatName}
                      onChange={(e) => setEditCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEditCat(cat.id);
                        if (e.key === "Escape") setEditingCatId(null);
                      }}
                      autoFocus
                      className="bg-white/10 border border-white/20 rounded-lg px-2 py-1 text-xs text-white w-28 focus:outline-none focus:border-purple-400"
                    />
                    <button onClick={() => saveEditCat(cat.id)} className="text-xs text-green-400 hover:text-green-300 px-1">✓</button>
                    <button onClick={() => setEditingCatId(null)} className="text-xs text-gray-500 hover:text-white px-1">✕</button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => setSelectedCat(cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 ${
                        isActive
                          ? `${color.bg} ${color.border} ${color.text}`
                          : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${color.dot} opacity-80`} />
                      {cat.name} ({count})
                    </button>
                    <div className="hidden group-hover:flex">
                      <button
                        onClick={() => startEditCat(cat)}
                        className="text-gray-600 hover:text-cyan-400 px-1 py-1 text-xs transition-colors"
                        title="Rename"
                      >✎</button>
                      <button
                        onClick={() => deleteCategory(cat.id)}
                        className="text-gray-600 hover:text-red-400 px-1 py-1 text-xs transition-colors"
                        title="Delete category"
                      >✕</button>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {/* Add category */}
          {showAddCat ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addCategory();
                  if (e.key === "Escape") { setShowAddCat(false); setNewCatName(""); }
                }}
                autoFocus
                placeholder="Category name…"
                className="bg-white/5 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white w-36 focus:outline-none focus:border-purple-500 placeholder:text-gray-600"
              />
              <button onClick={addCategory} disabled={!newCatName.trim()} className="text-xs bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white px-3 py-1.5 rounded-xl transition-colors">Add</button>
              <button onClick={() => { setShowAddCat(false); setNewCatName(""); }} className="text-xs text-gray-500 hover:text-white px-2 py-1.5">✕</button>
            </div>
          ) : (
            <button
              onClick={() => setShowAddCat(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium border border-dashed border-white/15 text-gray-500 hover:text-white hover:border-white/30 transition-all"
            >
              + Category
            </button>
          )}
        </div>
      </div>

      {/* ── List / Browse toggle ── */}
      <div className="flex gap-1 bg-white/3 border border-white/8 rounded-2xl p-1 mb-4">
        <button
          onClick={() => setBrowseMode(true)}
          className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition-all ${browseMode ? "bg-[#1e2740] text-white border border-white/10 shadow-sm" : "text-gray-500 hover:text-gray-300"}`}
        >Browse</button>
        <button
          onClick={() => setBrowseMode(false)}
          className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition-all ${!browseMode ? "bg-[#1e2740] text-white border border-white/10 shadow-sm" : "text-gray-500 hover:text-gray-300"}`}
        >List</button>
      </div>

      {/* ── BROWSE MODE (carousel) ── */}
      {browseMode && (
        <div className="flex flex-col items-center py-4">
          {visibleIdeas.length === 0 ? (
            <p className="text-gray-500 text-sm">No ideas to browse.</p>
          ) : (
            <>
              {/* Progress */}
              <p className="text-xs text-gray-600 mb-6 tabular-nums">
                {browsePos + 1} of {visibleIdeas.length}
                {browseQueueRef.current.length === 0 && browsePos >= 0 && (
                  <span className="ml-2 text-purple-400/70">· cycle complete</span>
                )}
              </p>

              <div className="flex items-center gap-4 w-full">
                {/* Left arrow */}
                <button
                  onClick={browseLeft}
                  disabled={browsePos <= 0}
                  className="shrink-0 w-11 h-11 rounded-2xl border border-white/10 bg-white/3 flex items-center justify-center text-gray-400 hover:text-white hover:border-white/25 disabled:opacity-20 transition-all text-lg"
                >‹</button>

                {/* Card */}
                <div className="flex-1 min-h-[220px] bg-[#13182a] border border-white/10 rounded-3xl p-6 flex flex-col">
                  {browseIdea ? (() => {
                    const catEntry = browseIdea.categoryId ? catMap[browseIdea.categoryId] : null;
                    const color = catEntry ? getCatColor(catEntry.colorIdx) : null;
                    const wl = getWorthLevel(browseIdea.worth);
                    return (
                      <>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <p className="text-white text-lg font-semibold leading-snug flex-1">{browseIdea.title}</p>
                          {wl && (
                            <span className={`text-2xl font-bold tabular-nums shrink-0 ${wl.color}`}>{wl.label}</span>
                          )}
                        </div>
                        {browseIdea.details && (
                          <p className="text-gray-400 text-sm leading-relaxed mb-4">{browseIdea.details}</p>
                        )}
                        <div className="mt-auto flex flex-wrap gap-2 items-center">
                          {catEntry && color && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border ${color.bg} ${color.border} ${color.text}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} />
                              {catEntry.name}
                            </span>
                          )}
                          {wl && (
                            <span className={`text-xs ${wl.color} opacity-70`}>{wl.short}</span>
                          )}
                          {browseIdea.usedAt && (
                            <span className="text-xs text-amber-400/70">✓ Used {daysAgo(browseIdea.usedAt)}</span>
                          )}
                          <button
                            onClick={() => markUsed(browseIdea)}
                            className="ml-auto text-xs text-gray-600 hover:text-amber-400 transition-colors"
                          >{browseIdea.usedAt ? "↻ Mark used" : "✓ Mark used"}</button>
                        </div>
                      </>
                    );
                  })() : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center">
                      <p className="text-3xl mb-3">👈</p>
                      <p className="text-gray-500 text-sm">Hit → to reveal your first idea</p>
                    </div>
                  )}
                </div>

                {/* Right arrow */}
                <button
                  onClick={browseRight}
                  className="shrink-0 w-11 h-11 rounded-2xl border border-white/10 bg-white/3 flex items-center justify-center text-gray-400 hover:text-white hover:border-white/25 transition-all text-lg"
                >›</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── LIST MODE ── */}
      {!browseMode && (
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
        <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">
          {selectedCat === null
            ? `All Ideas (${ideas.length})`
            : selectedCat === "none"
              ? `Uncategorized (${visibleIdeas.length})`
              : selectedCat === "used"
                ? `Recently Used (${visibleIdeas.length})`
                : `${categories.find((c) => c.id === selectedCat)?.name ?? ""} (${visibleIdeas.length})`}
        </p>

        {visibleIdeas.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-4xl mb-3">💡</p>
            <p className="text-gray-500 text-sm">No ideas here yet.</p>
            <p className="text-gray-600 text-xs mt-1">Hit + to add one.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {visibleIdeas.map((idea) => {
              const catEntry = idea.categoryId ? catMap[idea.categoryId] : null;
              const color = catEntry ? getCatColor(catEntry.colorIdx) : null;
              return editingId === idea.id ? (
                <div key={idea.id} className="bg-white/5 border border-purple-500/40 rounded-2xl p-4">
                  <div className="flex flex-col gap-2 mb-3">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                    />
                    <textarea
                      value={editDetails}
                      onChange={(e) => setEditDetails(e.target.value)}
                      rows={2}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white resize-none focus:outline-none focus:border-purple-500"
                    />
                    <select
                      value={editCatId}
                      onChange={(e) => setEditCatId(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 [color-scheme:dark]"
                    >
                      <option value="">No category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <div>
                      <p className="text-xs text-gray-600 mb-1.5">Worth</p>
                      <WorthPicker value={editWorth} onChange={setEditWorth} />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => setEditingId(null)} className="text-xs text-gray-500 hover:text-white px-3 py-1.5 transition-colors">Cancel</button>
                    <button onClick={() => saveEdit(idea.id)} className="text-xs bg-purple-600 hover:bg-purple-500 text-white px-4 py-1.5 rounded-lg transition-colors">Save</button>
                  </div>
                </div>
              ) : (
                <div
                  key={idea.id}
                  className="relative bg-white/3 border border-white/8 rounded-2xl px-4 py-4 group hover:border-white/12 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 pr-2">
                      <p className="text-sm font-medium text-white">{idea.title}</p>
                      {idea.details && (
                        <p className="text-xs text-gray-500 mt-1 leading-relaxed">{idea.details}</p>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {catEntry && color && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border ${color.bg} ${color.border} ${color.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} />
                            {catEntry.name}
                          </span>
                        )}
                        {idea.usedAt && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border bg-amber-500/10 border-amber-500/25 text-amber-400">
                            ✓ Used {fmtUsedDate(idea.usedAt)} · {daysAgo(idea.usedAt)}
                          </span>
                        )}
                      </div>
                    </div>
                    {(() => {
                      const wl = getWorthLevel(idea.worth);
                      return wl ? (
                        <div className={`shrink-0 text-right mt-0.5`}>
                          <span className={`text-lg font-bold tabular-nums ${wl.color}`}>{wl.label}</span>
                          <p className={`text-xs mt-0.5 ${wl.color} opacity-60 hidden sm:block`}>{wl.short}</p>
                        </div>
                      ) : null;
                    })()}
                  </div>
                  <div className="absolute top-2.5 right-2.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-[#13182a]/90 rounded-xl px-1 py-0.5 backdrop-blur-sm">
                    <button
                      onClick={() => markUsed(idea)}
                      title={idea.usedAt ? "Update last used to today" : "Mark as used today"}
                      className="text-xs text-gray-500 hover:text-amber-400 px-2 py-1 rounded-lg hover:bg-amber-400/10 transition-all"
                    >
                      {idea.usedAt ? "↻ Used" : "✓ Used"}
                    </button>
                    <button onClick={() => startEdit(idea)} className="text-xs text-gray-500 hover:text-cyan-400 px-2 py-1 rounded-lg hover:bg-cyan-400/10 transition-all">Edit</button>
                    <button onClick={() => deleteIdea(idea.id)} className="text-xs text-gray-500 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-400/10 transition-all">Delete</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* ── Add Idea Modal ── */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && setShowAddModal(false)}
        >
          <div className="w-full max-w-lg bg-[#0f1525] border border-white/10 rounded-t-3xl p-6 pb-10 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <p className="text-sm font-semibold text-white">New Idea</p>
              <button onClick={() => setShowAddModal(false)} className="text-gray-600 hover:text-white text-lg leading-none transition-colors">✕</button>
            </div>
            <div className="flex flex-col gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addIdea()}
                placeholder="Idea title..."
                autoFocus
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
              />
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Details or description (optional)..."
                rows={2}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
              />
              {categories.length > 0 && (
                <select
                  value={newCatId}
                  onChange={(e) => setNewCatId(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors [color-scheme:dark]"
                >
                  <option value="">No category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
              <div>
                <p className="text-xs text-gray-600 mb-1.5">Worth (optional)</p>
                <WorthPicker value={newWorth} onChange={setNewWorth} />
              </div>
              <button
                onClick={addIdea}
                disabled={!title.trim()}
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-colors mt-1"
              >
                Add to Bank
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
      )}

    </div>
  );
}

// ─── Stories Tab ──────────────────────────────────────────────────────────────

function StoriesTab({ initialItemId }: { initialItemId?: string }) {
  const [stories, setStories] = useState<Story[]>([]);
  const [categories, setCategories] = useState<StoryCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [reading, setReading] = useState<Story | null>(null);

  // add/edit form
  const [editing, setEditing] = useState<Story | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formCatId, setFormCatId] = useState("");

  // inline category management
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");

  const BASE = import.meta.env.BASE_URL;

  // block editor
  const [blocks, setBlocks] = useState<StoryBlock[]>([{ id: generateId(), type: "text", content: "" }]);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInsertAfterRef = useRef<number>(-1);

  function updateBlockContent(idx: number, content: string) {
    setBlocks((prev) => prev.map((b, i) => i === idx && b.type === "text" ? { ...b, content } : b));
  }

  function removeBlock(idx: number) {
    setBlocks((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) return [{ id: generateId(), type: "text", content: "" }];
      if (next[0].type === "image") next.unshift({ id: generateId(), type: "text", content: "" });
      if (next[next.length - 1].type === "image") next.push({ id: generateId(), type: "text", content: "" });
      return next;
    });
  }

  function handleDrop(targetIdx: number) {
    if (draggedIdx === null || draggedIdx === targetIdx) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(draggedIdx, 1);
      const insertAt = draggedIdx < targetIdx ? targetIdx - 1 : targetIdx;
      next.splice(insertAt, 0, moved);
      return next;
    });
    setDraggedIdx(null);
    setDragOverIdx(null);
  }

  function triggerImageUpload(insertAfterIdx: number) {
    imageInsertAfterRef.current = insertAfterIdx;
    fileInputRef.current?.click();
  }

  async function uploadImage(file: File) {
    if (!file.type.startsWith("image/")) return;
    setIsUploadingImage(true);
    try {
      const metaRes = await fetch(`${BASE}api/storage/uploads/request-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
      });
      if (!metaRes.ok) throw new Error("Failed to get upload URL");
      const { uploadURL, objectPath } = await metaRes.json();
      const putRes = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!putRes.ok) throw new Error("Upload failed");
      const insertAfter = imageInsertAfterRef.current;
      setBlocks((prev) => {
        const next = [...prev];
        const imgBlock: StoryBlock = { id: generateId(), type: "image", objectPath };
        const textBlock: StoryBlock = { id: generateId(), type: "text", content: "" };
        next.splice(insertAfter + 1, 0, imgBlock, textBlock);
        return next;
      });
    } catch {
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const load = useCallback(async () => {
    const [sRes, cRes] = await Promise.all([
      fetch(`${BASE}api/stories`, { credentials: "include" }),
      fetch(`${BASE}api/story-categories`, { credentials: "include" }),
    ]);
    if (sRes.ok && cRes.ok) {
      const { stories: s } = await sRes.json();
      const { categories: c } = await cRes.json();
      setStories(s.sort((a: Story, b: Story) => b.createdAt - a.createdAt));
      setCategories(c.sort((a: StoryCategory, b: StoryCategory) => a.createdAt - b.createdAt));
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  // Deep-link: auto-open item when stories load
  useEffect(() => {
    if (initialItemId && stories.length > 0 && !reading) {
      const found = stories.find(s => s.id === initialItemId);
      if (found) setReading(found);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialItemId, stories.length]);

  const catMap = Object.fromEntries(
    categories.map((c, idx) => [c.id, { ...c, colorIdx: idx }])
  );

  const visibleStories = selectedCat === null
    ? stories
    : selectedCat === "none"
      ? stories.filter((s) => !s.categoryId)
      : stories.filter((s) => s.categoryId === selectedCat);

  function openNew() {
    setEditing(null);
    setFormTitle("");
    setFormDescription("");
    setBlocks([{ id: generateId(), type: "text", content: "" }]);
    setFormCatId("");
    setShowForm(true);
  }

  function openEdit(story: Story) {
    setEditing(story);
    setFormTitle(story.title);
    setFormDescription(story.description ?? "");
    setBlocks(parseBodyToBlocks(story.body));
    setFormCatId(story.categoryId ?? "");
    setReading(null);
    setShowForm(true);
  }

  async function saveStory() {
    const body = serializeBlocksToBody(blocks);
    if (!formTitle.trim() || !body) return;
    if (editing) {
      const res = await fetch(`${BASE}api/stories/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: formTitle.trim(), description: formDescription.trim() || null, body, categoryId: formCatId || null }),
      });
      if (res.ok) {
        const updated = await res.json();
        setStories((prev) => prev.map((s) => s.id === updated.id ? updated : s));
      }
    } else {
      const res = await fetch(`${BASE}api/stories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: generateId(), title: formTitle.trim(), description: formDescription.trim() || null, body, categoryId: formCatId || null, createdAt: Date.now() }),
      });
      if (res.ok) {
        const created = await res.json();
        setStories((prev) => [created, ...prev]);
      }
    }
    setShowForm(false);
    setEditing(null);
  }

  async function deleteStory(id: string) {
    await fetch(`${BASE}api/stories/${id}`, { method: "DELETE", credentials: "include" });
    setStories((prev) => prev.filter((s) => s.id !== id));
    if (reading?.id === id) setReading(null);
  }

  async function addCategory() {
    if (!newCatName.trim()) return;
    const cat: StoryCategory = { id: generateId(), name: newCatName.trim(), createdAt: Date.now() };
    const res = await fetch(`${BASE}api/story-categories`, {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify(cat),
    });
    if (res.ok) {
      setCategories((prev) => [...prev, cat]);
      setNewCatName(""); setShowAddCat(false);
    }
  }

  async function saveEditCat(id: string) {
    if (!editCatName.trim()) return;
    const res = await fetch(`${BASE}api/story-categories/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ name: editCatName.trim() }),
    });
    if (res.ok) {
      setCategories((prev) => prev.map((c) => c.id === id ? { ...c, name: editCatName.trim() } : c));
      setEditingCatId(null);
    }
  }

  async function deleteCategory(id: string) {
    await fetch(`${BASE}api/story-categories/${id}`, { method: "DELETE", credentials: "include" });
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setStories((prev) => prev.map((s) => s.categoryId === id ? { ...s, categoryId: null } : s));
    if (selectedCat === id) setSelectedCat(null);
  }

  if (loading) {
    return <div className="text-center py-20 text-gray-500 text-sm">Loading stories…</div>;
  }

  // ── READER VIEW ──
  if (reading) {
    const catEntry = reading.categoryId ? catMap[reading.categoryId] : null;
    const color = catEntry ? getCatColor(catEntry.colorIdx) : null;
    return (
      <div className="max-w-2xl mx-auto">
        <button
          onClick={() => setReading(null)}
          className="flex items-center gap-2 text-gray-400 hover:text-white text-sm mb-6 transition-colors group"
        >
          <span className="group-hover:-translate-x-0.5 transition-transform">←</span> Back to Stories
        </button>
        <div className="bg-[#13182a] border border-white/8 rounded-2xl p-8">
          <div className="flex items-start justify-between gap-4 mb-2">
            <h2 className="text-xl font-bold text-white leading-snug flex-1">{reading.title}</h2>
            <div className="flex gap-2 shrink-0">
              <CopyLinkButton tab="stories" itemId={reading.id} />
              <button onClick={() => openEdit(reading)} className="text-xs text-gray-500 hover:text-cyan-400 px-3 py-1.5 rounded-lg hover:bg-cyan-400/10 transition-all">Edit</button>
              <button onClick={() => { deleteStory(reading.id); }} className="text-xs text-gray-500 hover:text-red-400 px-3 py-1.5 rounded-lg hover:bg-red-400/10 transition-all">Delete</button>
            </div>
          </div>
          {catEntry && color && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border mb-4 ${color.bg} ${color.border} ${color.text}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} />
              {catEntry.name}
            </span>
          )}
          {reading.description && (
            <p className="text-gray-400 text-sm italic mb-6 leading-relaxed">{reading.description}</p>
          )}
          <div className="text-gray-300 text-sm leading-relaxed">
            {renderStoryBody(reading.body, BASE)}
          </div>
          <p className="text-xs text-gray-600 mt-8">
            Written {formatDate(new Date(reading.createdAt).toISOString().slice(0, 10))}
            {reading.updatedAt ? ` · edited ${formatDate(new Date(reading.updatedAt).toISOString().slice(0, 10))}` : ""}
          </p>
        </div>
      </div>
    );
  }

  // ── WRITE / EDIT FORM VIEW ──
  if (showForm) {
    return (
      <div className="max-w-2xl mx-auto">
        <button
          onClick={() => { setShowForm(false); setEditing(null); }}
          className="flex items-center gap-2 text-gray-400 hover:text-white text-sm mb-6 transition-colors group"
        >
          <span className="group-hover:-translate-x-0.5 transition-transform">←</span> Back to Stories
        </button>
        <div className="bg-[#13182a] border border-white/8 rounded-2xl p-8">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-6">
            {editing ? "Edit Story" : "Write a New Story"}
          </p>
          <div className="flex flex-col gap-4">
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Story title…"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-base text-white font-medium focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
            />
            <input
              type="text"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Short description or tagline (optional)…"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
            />
            {categories.length > 0 && (
              <select
                value={formCatId}
                onChange={(e) => setFormCatId(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors [color-scheme:dark]"
              >
                <option value="">No category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
            {/* hidden file input for image uploads */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f); }}
            />

            {/* Block editor */}
            <div className="flex flex-col">
              {blocks.map((block, idx) => (
                <div key={block.id}>
                  {/* Insert-image button between blocks (shown above each block after idx 0) */}
                  {idx > 0 && (
                    <div className="flex items-center gap-2 my-1 group/ins">
                      <div className="flex-1 h-px bg-white/5 group-hover/ins:bg-purple-500/30 transition-colors" />
                      <button
                        type="button"
                        onClick={() => triggerImageUpload(idx - 1)}
                        disabled={isUploadingImage}
                        className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-600 hover:text-purple-400 bg-transparent hover:bg-purple-500/10 rounded-lg transition-all opacity-0 group-hover/ins:opacity-100 disabled:opacity-30"
                      >
                        <span>🖼</span> insert image
                      </button>
                      <div className="flex-1 h-px bg-white/5 group-hover/ins:bg-purple-500/30 transition-colors" />
                    </div>
                  )}

                  {/* Block card */}
                  <div
                    draggable
                    onDragStart={() => setDraggedIdx(idx)}
                    onDragOver={(e) => { e.preventDefault(); setDragOverIdx(idx); }}
                    onDrop={() => handleDrop(idx)}
                    onDragEnd={() => { setDraggedIdx(null); setDragOverIdx(null); }}
                    className={`group/block flex items-start gap-2 rounded-xl transition-all ${draggedIdx === idx ? "opacity-30" : ""} ${dragOverIdx === idx && draggedIdx !== idx ? "ring-2 ring-purple-500/60 ring-offset-1 ring-offset-[#0e1220]" : ""}`}
                  >
                    {/* Drag handle */}
                    <div
                      className="mt-3 flex flex-col gap-0.5 px-1 py-2 cursor-grab active:cursor-grabbing text-gray-700 hover:text-gray-400 transition-colors opacity-0 group-hover/block:opacity-100 shrink-0"
                      title="Drag to reorder"
                    >
                      <span className="block w-3.5 h-px bg-current" />
                      <span className="block w-3.5 h-px bg-current mt-1" />
                      <span className="block w-3.5 h-px bg-current mt-1" />
                    </div>

                    {/* Block content */}
                    {block.type === "text" ? (
                      <textarea
                        value={block.content}
                        onChange={(e) => {
                          updateBlockContent(idx, e.target.value);
                          const ta = e.target;
                          ta.style.height = "auto";
                          ta.style.height = `${ta.scrollHeight}px`;
                        }}
                        onFocus={(e) => {
                          const ta = e.target;
                          ta.style.height = "auto";
                          ta.style.height = `${ta.scrollHeight}px`;
                        }}
                        placeholder={idx === 0 ? "Write your story here…" : "Continue writing…"}
                        rows={4}
                        className="flex-1 min-h-[96px] bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-200 resize-none overflow-hidden focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 leading-relaxed"
                      />
                    ) : (
                      <div className="flex-1 relative rounded-xl overflow-hidden border border-white/10 bg-black/20">
                        <img
                          src={`${BASE}api/storage${block.objectPath}`}
                          alt="story image"
                          className="w-full max-h-96 object-contain"
                          loading="lazy"
                        />
                        <div className="absolute top-2 right-2 flex gap-1.5 opacity-0 group-hover/block:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => removeBlock(idx)}
                            className="flex items-center gap-1 px-2 py-1 text-xs bg-black/70 text-red-400 hover:text-red-300 rounded-lg border border-red-500/30 hover:border-red-400/50 transition-all"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Remove text block */}
                    {block.type === "text" && blocks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeBlock(idx)}
                        className="mt-3 shrink-0 w-6 h-6 flex items-center justify-center text-gray-700 hover:text-red-400 rounded transition-colors opacity-0 group-hover/block:opacity-100 text-xs"
                        title="Remove text block"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Add image at the very end */}
              <div className="flex items-center gap-2 mt-2 group/ins">
                <div className="flex-1 h-px bg-white/5 group-hover/ins:bg-purple-500/30 transition-colors" />
                <button
                  type="button"
                  onClick={() => triggerImageUpload(blocks.length - 1)}
                  disabled={isUploadingImage}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-500 hover:text-purple-400 bg-white/3 hover:bg-purple-500/10 border border-white/8 hover:border-purple-500/30 rounded-lg transition-all disabled:opacity-40"
                >
                  {isUploadingImage ? (
                    <><span className="animate-spin inline-block">⟳</span> Uploading…</>
                  ) : (
                    <><span>🖼</span> Add image</>
                  )}
                </button>
                <div className="flex-1 h-px bg-white/5 group-hover/ins:bg-purple-500/30 transition-colors" />
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-2">
              <button
                onClick={() => { setShowForm(false); setEditing(null); }}
                className="text-sm text-gray-500 hover:text-white px-4 py-2 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveStory}
                disabled={!formTitle.trim() || !serializeBlocksToBody(blocks)}
                className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors"
              >
                {editing ? "Save Changes" : "Publish Story"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── LIST VIEW ──
  return (
    <div>
      {/* ── Category Filter Bar ── */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-4 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedCat(null)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
              selectedCat === null
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
            }`}
          >
            All ({stories.length})
          </button>

          {stories.some((s) => !s.categoryId) && (
            <button
              onClick={() => setSelectedCat("none")}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                selectedCat === "none"
                  ? "bg-white/15 border-white/25 text-white"
                  : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
              }`}
            >
              Uncategorized ({stories.filter((s) => !s.categoryId).length})
            </button>
          )}

          {categories.map((cat, idx) => {
            const color = getCatColor(idx);
            const count = stories.filter((s) => s.categoryId === cat.id).length;
            const isActive = selectedCat === cat.id;
            return (
              <div key={cat.id} className="flex items-center gap-0.5 group">
                {editingCatId === cat.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editCatName}
                      onChange={(e) => setEditCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEditCat(cat.id);
                        if (e.key === "Escape") setEditingCatId(null);
                      }}
                      autoFocus
                      className="bg-white/10 border border-white/20 rounded-lg px-2 py-1 text-xs text-white w-28 focus:outline-none focus:border-purple-400"
                    />
                    <button onClick={() => saveEditCat(cat.id)} className="text-xs text-green-400 hover:text-green-300 px-1">✓</button>
                    <button onClick={() => setEditingCatId(null)} className="text-xs text-gray-500 hover:text-white px-1">✕</button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => setSelectedCat(cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 ${
                        isActive
                          ? `${color.bg} ${color.border} ${color.text}`
                          : "bg-white/3 border-white/10 text-gray-400 hover:text-white hover:border-white/20"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${color.dot} opacity-80`} />
                      {cat.name} ({count})
                    </button>
                    <div className="hidden group-hover:flex">
                      <button onClick={() => { setEditingCatId(cat.id); setEditCatName(cat.name); }} className="text-gray-600 hover:text-cyan-400 px-1 py-1 text-xs transition-colors" title="Rename">✎</button>
                      <button onClick={() => deleteCategory(cat.id)} className="text-gray-600 hover:text-red-400 px-1 py-1 text-xs transition-colors" title="Delete">✕</button>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {showAddCat ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addCategory();
                  if (e.key === "Escape") { setShowAddCat(false); setNewCatName(""); }
                }}
                autoFocus
                placeholder="Category name…"
                className="bg-white/5 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white w-36 focus:outline-none focus:border-purple-500 placeholder:text-gray-600"
              />
              <button onClick={addCategory} disabled={!newCatName.trim()} className="text-xs bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white px-3 py-1.5 rounded-xl transition-colors">Add</button>
              <button onClick={() => { setShowAddCat(false); setNewCatName(""); }} className="text-xs text-gray-500 hover:text-white px-2 py-1.5">✕</button>
            </div>
          ) : (
            <button
              onClick={() => setShowAddCat(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium border border-dashed border-white/15 text-gray-500 hover:text-white hover:border-white/30 transition-all"
            >
              + Category
            </button>
          )}

          <div className="ml-auto">
            <button
              onClick={openNew}
              className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-medium transition-colors"
            >
              + Write Story
            </button>
          </div>
        </div>
      </div>

      {/* ── Story Cards ── */}
      {visibleStories.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-4xl mb-3">📖</p>
          <p className="text-gray-400 text-sm font-medium">No stories yet</p>
          <p className="text-gray-600 text-xs mt-1">Write something for her to read.</p>
          <button onClick={openNew} className="mt-4 px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors">
            Write a Story
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleStories.map((story) => {
            const catEntry = story.categoryId ? catMap[story.categoryId] : null;
            const color = catEntry ? getCatColor(catEntry.colorIdx) : null;
            const preview = story.body.length > 160 ? story.body.slice(0, 160).trimEnd() + "…" : story.body;
            return (
              <div
                key={story.id}
                className="relative bg-[#13182a] border border-white/8 rounded-2xl px-5 py-5 group hover:border-white/15 transition-colors cursor-pointer"
                onClick={() => setReading(story)}
              >
                <div className="flex items-start gap-3 mb-1">
                  <h3 className="text-base font-semibold text-white flex-1 leading-snug">{story.title}</h3>
                  {catEntry && color && (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border shrink-0 ${color.bg} ${color.border} ${color.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} />
                      {catEntry.name}
                    </span>
                  )}
                </div>
                {story.description && (
                  <p className="text-xs text-gray-400 italic mb-2 leading-relaxed">{story.description}</p>
                )}
                <p className="text-sm text-gray-500 leading-relaxed">{preview}</p>
                <p className="text-xs text-gray-600 mt-3">
                  {formatDate(new Date(story.createdAt).toISOString().slice(0, 10))}
                  {story.updatedAt ? " · edited" : ""}
                </p>
                <div
                  className="absolute top-3 right-3 hidden group-hover:flex gap-1 bg-[#13182a]/95 rounded-xl px-1 py-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button onClick={() => openEdit(story)} className="text-xs text-gray-500 hover:text-cyan-400 px-2 py-1 rounded-lg hover:bg-cyan-400/10 transition-all">Edit</button>
                  <button onClick={() => deleteStory(story.id)} className="text-xs text-gray-500 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-400/10 transition-all">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Videos Tab ───────────────────────────────────────────────────────────────

const LINK_GRADIENTS = [
  "from-purple-700/50 to-blue-700/50",
  "from-pink-700/50 to-purple-700/50",
  "from-cyan-700/50 to-teal-700/50",
  "from-orange-700/50 to-red-700/50",
  "from-emerald-700/50 to-cyan-700/50",
  "from-yellow-700/50 to-orange-700/50",
  "from-blue-700/50 to-indigo-700/50",
  "from-rose-700/50 to-pink-700/50",
];

function linkGradient(title: string) {
  let h = 0;
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) & 0xffffffff;
  return LINK_GRADIENTS[Math.abs(h) % LINK_GRADIENTS.length];
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function VideosTab({ initialItemId }: { initialItemId?: string }) {
  const BASE = import.meta.env.BASE_URL;

  // ── data state ──────────────────────────────────────────────────────────────
  const [links, setLinks] = useState<VideoLink[]>([]);
  const [categories, setCategories] = useState<LinkCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // ── view state: "list" | "reader" | "form" ──────────────────────────────────
  const [view, setView] = useState<"list" | "reader" | "form">("list");
  const [reading, setReading] = useState<VideoLink | null>(null);
  const [editing, setEditing] = useState<VideoLink | null>(null);

  // ── filter ───────────────────────────────────────────────────────────────────
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // ── category management ──────────────────────────────────────────────────────
  const [showCatManager, setShowCatManager] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editCatId, setEditCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");

  // ── form fields ──────────────────────────────────────────────────────────────
  const [formTitle, setFormTitle] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formBody, setFormBody] = useState("");
  const [formCatId, setFormCatId] = useState<string | null>(null);
  const [formThumbnailPath, setFormThumbnailPath] = useState<string | null>(null);
  const [isUploadingThumb, setIsUploadingThumb] = useState(false);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  // ── load ─────────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    const [linksRes, catsRes] = await Promise.all([
      fetch(`${BASE}api/links`, { credentials: "include" }),
      fetch(`${BASE}api/link-categories`, { credentials: "include" }),
    ]);
    if (linksRes.ok) {
      const { links: l } = await linksRes.json();
      setLinks(l.sort((a: VideoLink, b: VideoLink) => b.createdAt - a.createdAt));
    }
    if (catsRes.ok) {
      const { categories: c } = await catsRes.json();
      setCategories(c.sort((a: LinkCategory, b: LinkCategory) => a.createdAt - b.createdAt));
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  // Deep-link: auto-open item when links load
  useEffect(() => {
    if (initialItemId && links.length > 0 && view === "list") {
      const found = links.find(l => l.id === initialItemId);
      if (found) { setReading(found); setView("reader"); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialItemId, links.length]);

  // ── category CRUD ─────────────────────────────────────────────────────────────
  async function addCat() {
    const name = newCatName.trim();
    if (!name) return;
    const res = await fetch(`${BASE}api/link-categories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id: generateId(), name, createdAt: Date.now() }),
    });
    if (res.ok) {
      const cat = await res.json();
      setCategories((prev) => [...prev, cat]);
      setNewCatName("");
    }
  }

  async function saveCat(id: string) {
    const name = editCatName.trim();
    if (!name) return;
    const res = await fetch(`${BASE}api/link-categories/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const updated = await res.json();
      setCategories((prev) => prev.map((c) => c.id === id ? updated : c));
      setEditCatId(null);
    }
  }

  async function deleteCat(id: string) {
    await fetch(`${BASE}api/link-categories/${id}`, { method: "DELETE", credentials: "include" });
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setLinks((prev) => prev.map((l) => l.categoryId === id ? { ...l, categoryId: null } : l));
    if (selectedCat === id) setSelectedCat(null);
  }

  // ── link CRUD ─────────────────────────────────────────────────────────────────
  function openNew() {
    setEditing(null);
    setFormTitle(""); setFormUrl(""); setFormDescription(""); setFormBody("");
    setFormCatId(null); setFormThumbnailPath(null);
    setView("form");
  }

  function openEdit(link: VideoLink, e: { stopPropagation: () => void }) {
    e.stopPropagation();
    setEditing(link);
    setFormTitle(link.title);
    setFormUrl(link.url);
    setFormDescription(link.description ?? "");
    setFormBody(link.body ?? "");
    setFormCatId(link.categoryId ?? null);
    setFormThumbnailPath(link.thumbnailPath ?? null);
    setView("form");
  }

  async function uploadThumbnail(file: File) {
    if (!file.type.startsWith("image/")) return;
    setIsUploadingThumb(true);
    try {
      const metaRes = await fetch(`${BASE}api/storage/uploads/request-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
      });
      if (!metaRes.ok) return;
      const { uploadURL, objectPath } = await metaRes.json();
      const put = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (put.ok) setFormThumbnailPath(objectPath);
    } finally {
      setIsUploadingThumb(false);
      if (thumbInputRef.current) thumbInputRef.current.value = "";
    }
  }

  async function save() {
    if (!formTitle.trim() || !formUrl.trim()) return;
    const url = formUrl.trim().startsWith("http") ? formUrl.trim() : `https://${formUrl.trim()}`;
    const payload = {
      title: formTitle.trim(),
      url,
      description: formDescription.trim() || null,
      body: formBody.trim() || null,
      categoryId: formCatId || null,
      thumbnailPath: formThumbnailPath,
    };
    if (editing) {
      const res = await fetch(`${BASE}api/links/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const updated = await res.json();
        setLinks((prev) => prev.map((l) => l.id === updated.id ? updated : l));
        if (reading?.id === updated.id) setReading(updated);
      }
    } else {
      const res = await fetch(`${BASE}api/links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: generateId(), ...payload, createdAt: Date.now() }),
      });
      if (res.ok) {
        const created = await res.json();
        setLinks((prev) => [created, ...prev]);
      }
    }
    setView("list");
    setEditing(null);
  }

  async function deleteLink(id: string, e: { stopPropagation: () => void }) {
    e.stopPropagation();
    await fetch(`${BASE}api/links/${id}`, { method: "DELETE", credentials: "include" });
    setLinks((prev) => prev.filter((l) => l.id !== id));
    if (reading?.id === id) setView("list");
  }

  async function toggleFavorite(link: VideoLink, e: { stopPropagation: () => void }) {
    e.stopPropagation();
    const newVal = link.isFavorite ? 0 : 1;
    const res = await fetch(`${BASE}api/links/${link.id}/favorite`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ isFavorite: newVal }),
    });
    if (res.ok) {
      const updated = await res.json();
      setLinks((prev) => prev.map((l) => l.id === updated.id ? updated : l));
      if (reading?.id === updated.id) setReading(updated);
    }
  }

  // ── derived ───────────────────────────────────────────────────────────────────
  const filtered = links
    .filter((l) => !showFavoritesOnly || l.isFavorite === 1)
    .filter((l) => !selectedCat || l.categoryId === selectedCat);

  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;

  if (loading) return <div className="text-center py-20 text-gray-600 text-sm">Loading…</div>;

  // ── READER VIEW ───────────────────────────────────────────────────────────────
  if (view === "reader" && reading) {
    const cat = catName(reading.categoryId ?? null);
    return (
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button onClick={() => setView("list")} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors">
            ← Back
          </button>
          <div className="flex gap-2">
            <CopyLinkButton tab="videos" itemId={reading.id} />
            <button
              onClick={(e) => toggleFavorite(reading, e)}
              className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${reading.isFavorite ? "bg-yellow-500/20 text-yellow-300 border-yellow-500/40 hover:bg-yellow-500/30" : "text-gray-400 hover:text-yellow-300 bg-white/5 hover:bg-white/10 border-white/10"}`}
              title={reading.isFavorite ? "Remove from favorites" : "Add to favorites"}
            >
              {reading.isFavorite ? "★ Favorited" : "☆ Favorite"}
            </button>
            <button
              onClick={(e) => openEdit(reading, e)}
              className="px-3 py-1.5 text-xs text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-all"
            >
              Edit
            </button>
            <button
              onClick={(e) => deleteLink(reading.id, e)}
              className="px-3 py-1.5 text-xs text-red-400 hover:text-red-300 bg-red-500/5 hover:bg-red-500/10 border border-red-500/20 rounded-lg transition-all"
            >
              Delete
            </button>
          </div>
        </div>

        <div className="mb-2 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold text-white leading-snug">{reading.title}</h2>
          {cat && (
            <span className="shrink-0 mt-1 px-2.5 py-0.5 text-xs rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
              {cat}
            </span>
          )}
        </div>

        <p className="text-xs text-purple-400/70 font-mono mb-4">{extractDomain(reading.url)}</p>

        {reading.description && (
          <p className="text-sm text-gray-400 italic mb-6 leading-relaxed border-l-2 border-white/10 pl-4">
            {reading.description}
          </p>
        )}

        {reading.body && (
          <div className="text-gray-200 text-sm leading-loose whitespace-pre-wrap mb-8">
            {reading.body}
          </div>
        )}

        {reading.thumbnailPath && (
          <a
            href={reading.url}
            target="_blank"
            rel="noopener noreferrer"
            className="relative block w-full rounded-2xl overflow-hidden mb-8 border border-white/8 hover:border-white/20 transition-colors group"
            title="Click to open link"
          >
            <img
              src={`${BASE}api/storage${reading.thumbnailPath}`}
              alt={reading.title}
              className="w-full object-cover group-hover:opacity-80 transition-opacity"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-sm border border-white/20 flex items-center justify-center group-hover:scale-110 group-hover:bg-black/70 transition-all duration-200">
                <svg viewBox="0 0 24 24" fill="white" className="w-7 h-7 ml-1"><polygon points="5,3 19,12 5,21"/></svg>
              </div>
            </div>
          </a>
        )}

        <a
          href={reading.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors"
        >
          Visit Link ↗
        </a>
      </div>
    );
  }

  // ── FORM VIEW ─────────────────────────────────────────────────────────────────
  if (view === "form") {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button onClick={() => { setView("list"); setEditing(null); }} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors">
            ← Back
          </button>
          <p className="text-xs text-gray-500 uppercase tracking-widest">{editing ? "Edit Link" : "New Link"}</p>
          <div />
        </div>

        <div className="flex flex-col gap-4">
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Title…"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
          />
          <input
            type="url"
            value={formUrl}
            onChange={(e) => setFormUrl(e.target.value)}
            placeholder="URL (https://…)"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 font-mono"
          />

          {/* Category selector */}
          <select
            value={formCatId ?? ""}
            onChange={(e) => setFormCatId(e.target.value || null)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors appearance-none"
          >
            <option value="">No category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <textarea
            value={formDescription}
            onChange={(e) => setFormDescription(e.target.value)}
            placeholder="Short description or notes (optional)…"
            rows={2}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-200 resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 leading-relaxed"
          />

          <div>
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-2">Your story / thoughts</p>
            <textarea
              value={formBody}
              onChange={(e) => setFormBody(e.target.value)}
              placeholder="Write whatever you want about this link — why you love it, what it means to you, ideas it inspired, memories…"
              rows={10}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-200 resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 leading-loose"
            />
          </div>

          {/* Thumbnail */}
          <div className="flex items-center gap-4">
            <input ref={thumbInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadThumbnail(f); }} />
            <button
              type="button"
              onClick={() => thumbInputRef.current?.click()}
              disabled={isUploadingThumb}
              className="flex items-center gap-2 px-3 py-2 text-xs text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-all disabled:opacity-50"
            >
              {isUploadingThumb ? <><span className="animate-spin inline-block">⟳</span> Uploading…</> : <><span>🖼</span> {formThumbnailPath ? "Change thumbnail" : "Upload thumbnail"}</>}
            </button>
            {formThumbnailPath && (
              <div className="flex items-center gap-2">
                <img src={`${BASE}api/storage${formThumbnailPath}`} alt="" className="w-12 h-8 object-cover rounded-lg border border-white/10" />
                <button type="button" onClick={() => setFormThumbnailPath(null)} className="text-xs text-red-400 hover:text-red-300">Remove</button>
              </div>
            )}
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button onClick={() => { setView("list"); setEditing(null); }} className="text-sm text-gray-500 hover:text-white px-4 py-2 transition-colors">Cancel</button>
            <button
              onClick={save}
              disabled={!formTitle.trim() || !formUrl.trim() || isUploadingThumb}
              className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors"
            >
              {editing ? "Save Changes" : "Add Link"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── LIST VIEW ─────────────────────────────────────────────────────────────────
  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-lg font-semibold text-white">Videos & Links</h2>
          <p className="text-xs text-gray-500 mt-0.5">{links.length} saved {links.length === 1 ? "link" : "links"}</p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors"
        >
          <span>+</span> Add Link
        </button>
      </div>

      {/* Category filter bar */}
      <div className="mb-6">
        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => { setSelectedCat(null); setShowFavoritesOnly(false); }}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${!showFavoritesOnly && selectedCat === null ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}
          >
            All
          </button>
          <button
            onClick={() => { setShowFavoritesOnly(!showFavoritesOnly); setSelectedCat(null); }}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${showFavoritesOnly ? "bg-yellow-500/80 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}
          >
            ★ Favorites
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCat(c.id === selectedCat ? null : c.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${selectedCat === c.id ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}
            >
              {c.name}
            </button>
          ))}
          <button
            onClick={() => setShowCatManager(!showCatManager)}
            className="ml-1 px-2.5 py-1 rounded-full text-xs text-gray-500 hover:text-white bg-white/5 border border-white/10 transition-all"
          >
            {showCatManager ? "Done" : "⚙ Categories"}
          </button>
        </div>

        {/* Category manager */}
        {showCatManager && (
          <div className="mt-3 p-4 bg-[#13182a] border border-white/10 rounded-2xl">
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-3">Manage Categories</p>
            <div className="flex flex-col gap-2 mb-3">
              {categories.length === 0 && (
                <p className="text-xs text-gray-600">No categories yet.</p>
              )}
              {categories.map((c) => (
                <div key={c.id} className="flex items-center gap-2">
                  {editCatId === c.id ? (
                    <>
                      <input
                        value={editCatName}
                        onChange={(e) => setEditCatName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") saveCat(c.id); if (e.key === "Escape") setEditCatId(null); }}
                        className="flex-1 bg-white/5 border border-purple-500/50 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
                        autoFocus
                      />
                      <button onClick={() => saveCat(c.id)} className="text-xs text-purple-400 hover:text-purple-300 px-2">Save</button>
                      <button onClick={() => setEditCatId(null)} className="text-xs text-gray-500 hover:text-white px-1">✕</button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-xs text-gray-300">{c.name}</span>
                      <button onClick={() => { setEditCatId(c.id); setEditCatName(c.name); }} className="text-xs text-gray-500 hover:text-white px-1 transition-colors">Edit</button>
                      <button onClick={() => deleteCat(c.id)} className="text-xs text-red-500 hover:text-red-400 px-1 transition-colors">Delete</button>
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addCat(); }}
                placeholder="New category name…"
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
              />
              <button
                onClick={addCat}
                disabled={!newCatName.trim()}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-xs font-medium transition-colors"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Link Cards Grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-600">
          <p className="text-4xl mb-4">🎬</p>
          <p className="text-sm">{selectedCat ? "No links in this category." : "No links saved yet."}</p>
          {!selectedCat && (
            <button onClick={openNew} className="mt-4 text-sm text-purple-400 hover:text-purple-300 transition-colors">Add your first link →</button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((link) => {
            const cat = catName(link.categoryId ?? null);
            return (
              <div
                key={link.id}
                onClick={() => { setReading(link); setView("reader"); }}
                className="group relative bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden hover:border-white/20 hover:shadow-lg hover:shadow-black/30 transition-all cursor-pointer"
              >
                {/* Thumbnail */}
                <div className="w-full h-44 overflow-hidden">
                  {link.thumbnailPath ? (
                    <img
                      src={`${BASE}api/storage${link.thumbnailPath}`}
                      alt={link.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <div className={`w-full h-full bg-gradient-to-br ${linkGradient(link.title)} flex items-center justify-center`}>
                      <span className="text-4xl opacity-40">🎬</span>
                    </div>
                  )}
                </div>

                {/* Category badge */}
                {cat && (
                  <div className="absolute top-2 left-2">
                    <span className="px-2 py-0.5 text-[10px] rounded-full bg-black/60 text-purple-300 border border-purple-500/30 backdrop-blur-sm">
                      {cat}
                    </span>
                  </div>
                )}

                {/* Info */}
                <div className="px-4 py-3">
                  <h3 className="text-sm font-semibold text-white leading-snug mb-1 line-clamp-2">{link.title}</h3>
                  <p className="text-xs text-purple-400/80 font-mono truncate mb-1">{extractDomain(link.url)}</p>
                  {link.description && (
                    <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">{link.description}</p>
                  )}
                  {link.body && (
                    <p className="text-xs text-gray-600 mt-1 line-clamp-1 italic">{link.body.slice(0, 80)}…</p>
                  )}
                </div>

                {/* Hover action buttons */}
                <div className="absolute top-2 right-2 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => toggleFavorite(link, e)}
                    className={`px-2 py-1 text-xs rounded-lg border backdrop-blur-sm transition-all ${link.isFavorite ? "bg-yellow-500/30 text-yellow-300 border-yellow-500/40" : "bg-black/70 text-gray-400 hover:text-yellow-300 border-white/10 hover:border-yellow-500/40"}`}
                    title={link.isFavorite ? "Remove from favorites" : "Add to favorites"}
                  >
                    {link.isFavorite ? "★" : "☆"}
                  </button>
                  <button
                    onClick={(e) => openEdit(link, e)}
                    className="px-2 py-1 text-xs bg-black/70 text-gray-300 hover:text-white rounded-lg border border-white/10 hover:border-white/30 backdrop-blur-sm transition-all"
                  >
                    Edit
                  </button>
                  <button
                    onClick={(e) => deleteLink(link.id, e)}
                    className="px-2 py-1 text-xs bg-black/70 text-red-400 hover:text-red-300 rounded-lg border border-red-500/20 hover:border-red-400/50 backdrop-blur-sm transition-all"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Hot Thoughts Tab ─────────────────────────────────────────────────────────

function HotThoughtsTab() {
  const BASE = import.meta.env.BASE_URL;
  const [thoughts, setThoughts] = useState<HotThought[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fText, setFText] = useState("");
  const [fVideoPath, setFVideoPath] = useState<string | null>(null);
  const [fVideoName, setFVideoName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`${BASE}api/hot-thoughts`, { credentials: "include" });
    if (res.ok) {
      const { thoughts: t } = await res.json();
      setThoughts(t.sort((a: HotThought, b: HotThought) => a.sortOrder - b.sortOrder));
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  // ── video playback ─────────────────────────────────────────────────────────
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (activeId) {
      const thought = thoughts.find((t) => t.id === activeId);
      if (thought?.videoPath) {
        vid.src = `${BASE}api/storage${thought.videoPath}`;
        vid.loop = true;
        vid.play().catch(() => {});
      } else {
        vid.pause();
        vid.src = "";
      }
    } else {
      vid.pause();
      vid.src = "";
    }
  }, [activeId, thoughts, BASE]);

  // ── mp4 upload ─────────────────────────────────────────────────────────────
  async function handleVideoFile(file: File) {
    if (!file.type.startsWith("video/")) return;
    setUploading(true);
    const metaRes = await fetch(`${BASE}api/storage/uploads/request-url`, {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
    });
    if (!metaRes.ok) { setUploading(false); return; }
    const { uploadURL, objectPath } = await metaRes.json();
    const uploadRes = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
    if (uploadRes.ok) { setFVideoPath(objectPath); setFVideoName(file.name); }
    setUploading(false);
  }

  // ── CRUD ───────────────────────────────────────────────────────────────────
  function openNew() {
    setEditingId(null); setFText(""); setFVideoPath(null); setFVideoName(null); setShowForm(true);
  }
  function openEdit(t: HotThought) {
    setEditingId(t.id); setFText(t.text);
    setFVideoPath(t.videoPath ?? null); setFVideoName(t.videoPath ? "current audio" : null);
    setShowForm(true);
  }
  async function save() {
    const text = fText.trim();
    if (!text) return;
    if (editingId) {
      const res = await fetch(`${BASE}api/hot-thoughts/${editingId}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ text, videoPath: fVideoPath }),
      });
      if (res.ok) { const updated = await res.json(); setThoughts((p) => p.map((t) => t.id === editingId ? updated : t)); }
    } else {
      const res = await fetch(`${BASE}api/hot-thoughts`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ id: generateId(), text, videoPath: fVideoPath, sortOrder: thoughts.length, createdAt: Date.now() }),
      });
      if (res.ok) { const created = await res.json(); setThoughts((p) => [...p, created]); }
    }
    setShowForm(false); setEditingId(null);
  }
  async function deleteThought(id: string) {
    if (activeId === id) setActiveId(null);
    await fetch(`${BASE}api/hot-thoughts/${id}`, { method: "DELETE", credentials: "include" });
    setThoughts((p) => p.filter((t) => t.id !== id));
  }

  function toggleActive(t: HotThought) {
    if (activeId === t.id) { setActiveId(null); }
    else { setActiveId(t.id); }
  }

  if (loading) return <div className="text-center py-20 text-gray-600 text-sm">Loading…</div>;

  return (
    <div>
      {/* Hidden audio/video player */}
      <video ref={videoRef} className="hidden" playsInline />

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Hot Thoughts</h2>
          <p className="text-xs text-gray-500 mt-0.5">{thoughts.length} {thoughts.length === 1 ? "thought" : "thoughts"}</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors">
          + Add Thought
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6 mb-6">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">{editingId ? "Edit Thought" : "New Thought"}</p>
          <div className="flex flex-col gap-4">
            <textarea
              value={fText} onChange={(e) => setFText(e.target.value)} rows={4}
              placeholder="Write your thought…"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 leading-relaxed"
            />

            {/* Video upload */}
            <div>
              <p className="text-xs text-gray-500 mb-2">Sound (.mp4)</p>
              <label className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${uploading ? "border-purple-500/40 bg-purple-500/5" : "border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/8"}`}>
                <span className="text-base">🎵</span>
                <span className="text-sm text-gray-400">
                  {uploading ? "Uploading…" : fVideoName ? fVideoName : "Choose .mp4 file"}
                </span>
                {fVideoName && !uploading && <span className="ml-auto text-xs text-gray-600 hover:text-red-400 transition-colors cursor-pointer" onClick={(e) => { e.preventDefault(); setFVideoPath(null); setFVideoName(null); }}>Remove</span>}
                <input type="file" accept="video/mp4,video/*" className="hidden" disabled={uploading}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVideoFile(f); }} />
              </label>
            </div>

            <div className="flex gap-3 justify-end">
              <button onClick={() => { setShowForm(false); setEditingId(null); }} className="text-sm text-gray-500 hover:text-white px-4 py-2 transition-colors">Cancel</button>
              <button onClick={save} disabled={!fText.trim() || uploading}
                className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors">
                {editingId ? "Save" : "Add Thought"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grid */}
      {thoughts.length === 0 ? (
        <div className="text-center py-20 text-gray-600">
          <p className="text-4xl mb-4">💭</p>
          <p className="text-sm">No hot thoughts yet.</p>
          <button onClick={openNew} className="mt-4 text-sm text-purple-400 hover:text-purple-300 transition-colors">Add your first thought →</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {thoughts.map((t) => {
            const isActive = activeId === t.id;
            const hasSound = !!t.videoPath;
            return (
              <div
                key={t.id}
                className={`group relative rounded-2xl p-6 border transition-all cursor-pointer ${
                  isActive
                    ? "bg-purple-500/10 border-purple-500/40 shadow-lg shadow-purple-900/20"
                    : "bg-[#13182a] border-white/8 hover:border-white/20 hover:bg-[#161d30]"
                }`}
                onClick={() => hasSound && toggleActive(t)}
              >
                {/* Sound playing indicator */}
                {isActive && (
                  <div className="absolute top-4 right-4 flex items-center gap-0.5">
                    {[1,2,3].map((bar) => (
                      <div key={bar} className="w-0.5 bg-purple-400 rounded-full" style={{
                        height: `${8 + bar * 4}px`,
                        animation: `pulse ${0.6 + bar * 0.15}s ease-in-out infinite alternate`,
                      }} />
                    ))}
                  </div>
                )}

                {/* Sound badge (not playing) */}
                {hasSound && !isActive && (
                  <div className="absolute top-4 right-4 text-gray-700 group-hover:text-gray-500 transition-colors text-xs">♪</div>
                )}

                {/* Text */}
                <p className={`text-base leading-relaxed transition-colors ${isActive ? "text-white" : "text-gray-300"}`}>
                  {t.text}
                </p>

                {/* Sound hint */}
                {hasSound && (
                  <p className={`text-[10px] mt-4 transition-colors ${isActive ? "text-purple-400" : "text-gray-700 group-hover:text-gray-600"}`}>
                    {isActive ? "tap to stop" : "tap to play sound"}
                  </p>
                )}

                {/* Edit / Delete */}
                <div className="absolute bottom-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={(e) => { e.stopPropagation(); openEdit(t); }} className="px-2 py-1 text-xs bg-white/5 text-gray-400 hover:text-white rounded-lg border border-white/10 transition-all">Edit</button>
                  <button onClick={(e) => { e.stopPropagation(); deleteThought(t.id); }} className="px-2 py-1 text-xs bg-white/5 text-red-500 hover:text-red-400 rounded-lg border border-red-500/20 transition-all">Del</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <style>{`
        @keyframes pulse {
          from { transform: scaleY(0.5); opacity: 0.7; }
          to   { transform: scaleY(1);   opacity: 1;   }
        }
      `}</style>
    </div>
  );
}

// ─── Experiences Tab ──────────────────────────────────────────────────────────

function ExperiencesTab() {
  const BASE = import.meta.env.BASE_URL;

  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [categories, setCategories] = useState<ExperienceCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [tableFilter, setTableFilter] = useState<"all" | "on" | "off">("all");

  const [showCatManager, setShowCatManager] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editCatId, setEditCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Experience | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formRating, setFormRating] = useState<number | null>(null);
  const [formCatId, setFormCatId] = useState<string | null>(null);
  const [formOnTable, setFormOnTable] = useState(1);

  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [expRes, catRes] = await Promise.all([
      fetch(`${BASE}api/experiences`, { credentials: "include" }),
      fetch(`${BASE}api/experience-categories`, { credentials: "include" }),
    ]);
    if (expRes.ok) {
      const { experiences: e } = await expRes.json();
      setExperiences(e.sort((a: Experience, b: Experience) => a.sortOrder - b.sortOrder));
    }
    if (catRes.ok) {
      const { categories: c } = await catRes.json();
      setCategories(c.sort((a: ExperienceCategory, b: ExperienceCategory) => a.createdAt - b.createdAt));
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  // ── category CRUD ────────────────────────────────────────────────────────────
  async function addCat() {
    const name = newCatName.trim();
    if (!name) return;
    const res = await fetch(`${BASE}api/experience-categories`, {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ id: generateId(), name, createdAt: Date.now() }),
    });
    if (res.ok) { const cat = await res.json(); setCategories((p) => [...p, cat]); setNewCatName(""); }
  }
  async function saveCat(id: string) {
    const name = editCatName.trim();
    if (!name) return;
    const res = await fetch(`${BASE}api/experience-categories/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ name }),
    });
    if (res.ok) { const updated = await res.json(); setCategories((p) => p.map((c) => c.id === id ? updated : c)); setEditCatId(null); }
  }
  async function deleteCat(id: string) {
    await fetch(`${BASE}api/experience-categories/${id}`, { method: "DELETE", credentials: "include" });
    setCategories((p) => p.filter((c) => c.id !== id));
    setExperiences((p) => p.map((e) => e.categoryId === id ? { ...e, categoryId: null } : e));
    if (selectedCat === id) setSelectedCat(null);
  }

  // ── experience CRUD ──────────────────────────────────────────────────────────
  function openNew() {
    setEditing(null); setFormTitle(""); setFormDescription(""); setFormRating(null); setFormCatId(null); setFormOnTable(1); setShowForm(true);
  }
  function openEdit(exp: Experience) {
    setEditing(exp); setFormTitle(exp.title); setFormDescription(exp.description ?? "");
    setFormRating(exp.rating ?? null); setFormCatId(exp.categoryId ?? null); setFormOnTable(exp.onTable); setShowForm(true);
  }

  async function save() {
    if (!formTitle.trim()) return;
    const payload = { title: formTitle.trim(), description: formDescription.trim() || null, rating: formRating, categoryId: formCatId || null, onTable: formOnTable };
    if (editing) {
      const res = await fetch(`${BASE}api/experiences/${editing.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(payload),
      });
      if (res.ok) { const updated = await res.json(); setExperiences((p) => p.map((e) => e.id === updated.id ? updated : e)); }
    } else {
      const newSortOrder = experiences.length;
      const res = await fetch(`${BASE}api/experiences`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ id: generateId(), ...payload, sortOrder: newSortOrder, createdAt: Date.now() }),
      });
      if (res.ok) { const created = await res.json(); setExperiences((p) => [...p, created]); }
    }
    setShowForm(false); setEditing(null);
  }

  async function deleteExp(id: string) {
    await fetch(`${BASE}api/experiences/${id}`, { method: "DELETE", credentials: "include" });
    setExperiences((p) => p.filter((e) => e.id !== id));
  }

  async function toggleTable(exp: Experience) {
    const newVal = exp.onTable ? 0 : 1;
    const res = await fetch(`${BASE}api/experiences/${exp.id}/table`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ onTable: newVal }),
    });
    if (res.ok) { const updated = await res.json(); setExperiences((p) => p.map((e) => e.id === updated.id ? updated : e)); }
  }

  // ── drag-and-drop ────────────────────────────────────────────────────────────
  function handleDragStart(id: string) { setDragId(id); }
  function handleDragOver(e: { preventDefault: () => void }, id: string) { e.preventDefault(); setDragOverId(id); }
  function handleDrop(targetId: string) {
    if (!dragId || dragId === targetId) { setDragId(null); setDragOverId(null); return; }
    const newOrder = [...experiences];
    const fromIdx = newOrder.findIndex((e) => e.id === dragId);
    const toIdx = newOrder.findIndex((e) => e.id === targetId);
    const [moved] = newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, moved);
    const reindexed = newOrder.map((e, i) => ({ ...e, sortOrder: i }));
    setExperiences(reindexed);
    setDragId(null);
    setDragOverId(null);
    fetch(`${BASE}api/experiences/reorder`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ ids: reindexed.map((e) => e.id) }),
    });
  }
  function handleDragEnd() { setDragId(null); setDragOverId(null); }

  // ── derived ──────────────────────────────────────────────────────────────────
  const filtered = experiences
    .filter((e) => !selectedCat || e.categoryId === selectedCat)
    .filter((e) => tableFilter === "all" ? true : tableFilter === "on" ? e.onTable === 1 : e.onTable === 0);

  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;

  if (loading) return <div className="text-center py-20 text-gray-600 text-sm">Loading…</div>;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-lg font-semibold text-white">Experiences</h2>
          <p className="text-xs text-gray-500 mt-0.5">{experiences.length} {experiences.length === 1 ? "experience" : "experiences"}</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors">
          <span>+</span> Add Experience
        </button>
      </div>

      {/* Filter bar */}
      <div className="mb-6">
        <div className="flex flex-wrap gap-2 items-center">
          {/* Table filter */}
          <button onClick={() => setTableFilter("all")} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${tableFilter === "all" && !selectedCat ? "bg-purple-600 text-white" : tableFilter === "all" ? "bg-purple-600/60 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}>All</button>
          <button onClick={() => setTableFilter("on")} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${tableFilter === "on" ? "bg-green-600/80 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}>✓ On the table</button>
          <button onClick={() => setTableFilter("off")} className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${tableFilter === "off" ? "bg-red-600/60 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}>✗ Off the table</button>
          <div className="w-px h-4 bg-white/10 mx-1" />
          {categories.map((c) => (
            <button key={c.id} onClick={() => setSelectedCat(c.id === selectedCat ? null : c.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${selectedCat === c.id ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:text-white border border-white/10"}`}>
              {c.name}
            </button>
          ))}
          <button onClick={() => setShowCatManager(!showCatManager)} className="ml-1 px-2.5 py-1 rounded-full text-xs text-gray-500 hover:text-white bg-white/5 border border-white/10 transition-all">
            {showCatManager ? "Done" : "⚙ Categories"}
          </button>
        </div>

        {/* Category manager */}
        {showCatManager && (
          <div className="mt-3 p-4 bg-[#13182a] border border-white/10 rounded-2xl">
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-3">Manage Categories</p>
            <div className="flex flex-col gap-2 mb-3">
              {categories.length === 0 && <p className="text-xs text-gray-600">No categories yet.</p>}
              {categories.map((c) => (
                <div key={c.id} className="flex items-center gap-2">
                  {editCatId === c.id ? (
                    <>
                      <input value={editCatName} onChange={(e) => setEditCatName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") saveCat(c.id); if (e.key === "Escape") setEditCatId(null); }}
                        className="flex-1 bg-white/5 border border-purple-500/50 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none" autoFocus />
                      <button onClick={() => saveCat(c.id)} className="text-xs text-purple-400 hover:text-purple-300 px-2">Save</button>
                      <button onClick={() => setEditCatId(null)} className="text-xs text-gray-500 hover:text-white px-1">✕</button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-xs text-gray-300">{c.name}</span>
                      <button onClick={() => { setEditCatId(c.id); setEditCatName(c.name); }} className="text-xs text-gray-500 hover:text-white px-1 transition-colors">Edit</button>
                      <button onClick={() => deleteCat(c.id)} className="text-xs text-red-500 hover:text-red-400 px-1 transition-colors">Delete</button>
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addCat(); }}
                placeholder="New category name…"
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600" />
              <button onClick={addCat} disabled={!newCatName.trim()} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-xs font-medium transition-colors">Add</button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <div className="bg-[#13182a] border border-white/10 rounded-2xl p-6 mb-6">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-5">{editing ? "Edit Experience" : "New Experience"}</p>
          <div className="flex flex-col gap-4">
            <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="Experience name…"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600" />
            <textarea value={formDescription} onChange={(e) => setFormDescription(e.target.value)} placeholder="Description (optional)…" rows={2}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-200 resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 leading-relaxed" />
            <select value={formCatId ?? ""} onChange={(e) => setFormCatId(e.target.value || null)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors appearance-none">
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>

            {/* Rating */}
            <div>
              <p className="text-xs text-gray-500 mb-2">Rating {formRating !== null ? `— ${formRating}/10` : "— none"}</p>
              <div className="flex gap-1.5 flex-wrap">
                {[1,2,3,4,5,6,7,8,9,10].map((n) => (
                  <button key={n} type="button" onClick={() => setFormRating(formRating === n ? null : n)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${formRating !== null && n <= formRating ? "bg-purple-500 text-white" : "bg-white/5 text-gray-500 hover:bg-white/10 hover:text-white border border-white/10"}`}>
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* On/Off table toggle */}
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-500">Status:</span>
              <button type="button" onClick={() => setFormOnTable(formOnTable ? 0 : 1)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${formOnTable ? "bg-green-500/20 text-green-300 border border-green-500/40 hover:bg-green-500/30" : "bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25"}`}>
                {formOnTable ? "✓ On the table" : "✗ Off the table"}
              </button>
            </div>

            <div className="flex gap-3 justify-end">
              <button onClick={() => { setShowForm(false); setEditing(null); }} className="text-sm text-gray-500 hover:text-white px-4 py-2 transition-colors">Cancel</button>
              <button onClick={save} disabled={!formTitle.trim()}
                className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors">
                {editing ? "Save Changes" : "Add Experience"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Experience List */}
      {filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-600">
          <p className="text-4xl mb-4">✨</p>
          <p className="text-sm">{experiences.length === 0 ? "No experiences yet." : "Nothing matches this filter."}</p>
          {experiences.length === 0 && <button onClick={openNew} className="mt-4 text-sm text-purple-400 hover:text-purple-300 transition-colors">Add your first experience →</button>}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((exp) => {
            const cat = catName(exp.categoryId ?? null);
            const isDragging = dragId === exp.id;
            const isDragOver = dragOverId === exp.id;
            return (
              <div
                key={exp.id}
                draggable
                onDragStart={() => handleDragStart(exp.id)}
                onDragOver={(e) => handleDragOver(e, exp.id)}
                onDrop={() => handleDrop(exp.id)}
                onDragEnd={handleDragEnd}
                className={`group flex items-center gap-4 bg-[#13182a] border rounded-2xl px-4 py-4 transition-all ${
                  isDragging ? "opacity-40 scale-[0.98]" :
                  isDragOver ? "border-purple-500/60 bg-purple-500/5" :
                  "border-white/8 hover:border-white/20"
                }`}
              >
                {/* Drag handle */}
                <div className="text-gray-700 group-hover:text-gray-500 cursor-grab active:cursor-grabbing select-none shrink-0 text-lg leading-none">⠿</div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-sm font-semibold text-white">{exp.title}</span>
                    {cat && <span className="px-2 py-0.5 text-[10px] rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">{cat}</span>}
                    {exp.rating !== null && (
                      <span className="flex items-center gap-0.5">
                        {[1,2,3,4,5,6,7,8,9,10].map((n) => (
                          <span key={n} className={`text-[7px] ${n <= (exp.rating ?? 0) ? "text-purple-400" : "text-gray-700"}`}>●</span>
                        ))}
                        <span className="text-[10px] text-gray-500 ml-1">{exp.rating}/10</span>
                      </span>
                    )}
                  </div>
                  {exp.description && <p className="text-xs text-gray-500 leading-relaxed line-clamp-1">{exp.description}</p>}
                </div>

                {/* On/Off table toggle */}
                <button
                  onClick={() => toggleTable(exp)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    exp.onTable
                      ? "bg-green-500/15 text-green-300 border-green-500/30 hover:bg-green-500/25"
                      : "bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20"
                  }`}
                >
                  {exp.onTable ? "✓ On" : "✗ Off"}
                </button>

                {/* Edit / Delete */}
                <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <button onClick={() => openEdit(exp)} className="px-2 py-1 text-xs bg-white/5 text-gray-400 hover:text-white rounded-lg border border-white/10 hover:border-white/30 transition-all">Edit</button>
                  <button onClick={() => deleteExp(exp.id)} className="px-2 py-1 text-xs bg-white/5 text-red-500 hover:text-red-400 rounded-lg border border-red-500/20 hover:border-red-400/50 transition-all">Del</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Period Utilities ─────────────────────────────────────────────────────────

function predictNextPeriod(logs: PeriodLog[]): { nextDate: string; daysUntil: number; avgCycle: number } | null {
  if (logs.length === 0) return null;
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));

  // Group consecutive (or near-consecutive) days into period clusters.
  // Days within 3 days of each other are treated as the same period.
  const clusters: string[][] = [];
  let current: string[] = [sorted[0].date];
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1].date + "T00:00:00");
    const curr = new Date(sorted[i].date + "T00:00:00");
    const gap = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    if (gap <= 3) {
      current.push(sorted[i].date);
    } else {
      clusters.push(current);
      current = [sorted[i].date];
    }
  }
  clusters.push(current);

  // Use the first day of each cluster as the period start date.
  const periodStarts = clusters.map((c) => c[0]);

  // The last known period start — predict the next one from here.
  const lastStart = periodStarts[periodStarts.length - 1];

  let avgCycle = 28;
  if (periodStarts.length >= 2) {
    const diffs: number[] = [];
    for (let i = 1; i < periodStarts.length; i++) {
      const a = new Date(periodStarts[i - 1] + "T00:00:00");
      const b = new Date(periodStarts[i] + "T00:00:00");
      const diff = Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
      if (diff >= 18 && diff <= 60) diffs.push(diff);
    }
    if (diffs.length > 0) avgCycle = Math.round(diffs.reduce((s, n) => s + n, 0) / diffs.length);
  }

  const lastObj = new Date(lastStart + "T00:00:00");
  const nextObj = new Date(lastObj);
  nextObj.setDate(nextObj.getDate() + avgCycle);
  const nextDate = toDateString(nextObj);
  const today = new Date(todayString() + "T00:00:00");
  const daysUntil = Math.round((nextObj.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return { nextDate, daysUntil, avgCycle };
}

// ─── Period Modal ─────────────────────────────────────────────────────────────

function PeriodModal({ logs, onLogsChange, onClose }: { logs: PeriodLog[]; onLogsChange: (logs: PeriodLog[]) => void; onClose: () => void }) {
  const BASE = import.meta.env.BASE_URL;
  const today = new Date(todayString() + "T00:00:00");
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-indexed

  async function toggleDate(dateStr: string) {
    const existing = logs.find((l) => l.date === dateStr);
    if (existing) {
      await fetch(`${BASE}api/period-logs/${existing.id}`, { method: "DELETE", credentials: "include" });
      onLogsChange(logs.filter((l) => l.id !== existing.id));
    } else {
      const res = await fetch(`${BASE}api/period-logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: generateId(), date: dateStr, createdAt: Date.now() }),
      });
      if (res.ok) {
        const log = await res.json();
        onLogsChange([...logs, log].sort((a, b) => a.date.localeCompare(b.date)));
      }
    }
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  }

  const prediction = predictNextPeriod(logs);
  const loggedDates = new Set(logs.map((l) => l.date));
  const todayStr = todayString();

  // Build calendar grid
  const firstDay = new Date(viewYear, viewMonth, 1);
  const lastDay = new Date(viewYear, viewMonth + 1, 0);
  const startDow = firstDay.getDay(); // 0=Sun
  const daysInMonth = lastDay.getDate();
  const monthName = firstDay.toLocaleString("default", { month: "long" });
  const cells: (number | null)[] = Array(startDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-[#0e1120] border border-white/10 rounded-3xl p-6 w-full max-w-sm shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <span className="text-lg">🩸</span>
            <h2 className="text-base font-semibold text-white">Period Tracker</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-lg transition-colors leading-none">✕</button>
        </div>

        {/* Prediction banner */}
        {prediction ? (
          <div className={`rounded-2xl px-4 py-3 mb-5 text-center ${prediction.daysUntil < 0 ? "bg-red-500/15 border border-red-500/30" : prediction.daysUntil <= 3 ? "bg-orange-500/15 border border-orange-500/30" : "bg-pink-500/10 border border-pink-500/20"}`}>
            {prediction.daysUntil < 0 ? (
              <p className="text-sm font-medium text-red-300">Period likely started <span className="font-bold">{Math.abs(prediction.daysUntil)}d ago</span></p>
            ) : prediction.daysUntil === 0 ? (
              <p className="text-sm font-medium text-orange-300">Period predicted <span className="font-bold">today</span></p>
            ) : (
              <p className="text-sm font-medium text-pink-300">Next period in <span className="font-bold">{prediction.daysUntil} days</span></p>
            )}
            <p className="text-xs text-gray-500 mt-1">
              Est. {new Date(prediction.nextDate + "T00:00:00").toLocaleDateString("default", { month: "short", day: "numeric" })}
              {" · "}avg cycle {prediction.avgCycle} days
            </p>
          </div>
        ) : (
          <div className="rounded-2xl px-4 py-3 mb-5 bg-white/5 border border-white/10 text-center">
            <p className="text-xs text-gray-500">Tap days below to log period dates.</p>
            <p className="text-xs text-gray-600 mt-1">Add at least one date to predict the next period.</p>
          </div>
        )}

        {/* Month navigation */}
        <div className="flex items-center justify-between mb-3">
          <button onClick={prevMonth} className="text-gray-400 hover:text-white px-2 py-1 rounded-lg hover:bg-white/5 transition-all text-sm">‹</button>
          <span className="text-sm font-medium text-white">{monthName} {viewYear}</span>
          <button onClick={nextMonth} className="text-gray-400 hover:text-white px-2 py-1 rounded-lg hover:bg-white/5 transition-all text-sm">›</button>
        </div>

        {/* Day labels */}
        <div className="grid grid-cols-7 mb-1">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
            <div key={d} className="text-center text-[10px] text-gray-600 font-medium py-1">{d}</div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((day, i) => {
            if (day === null) return <div key={i} />;
            const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const isLogged = loggedDates.has(dateStr);
            const isToday = dateStr === todayStr;
            const isFuture = dateStr > todayStr;
            return (
              <button
                key={i}
                onClick={() => !isFuture && toggleDate(dateStr)}
                disabled={isFuture}
                className={`aspect-square rounded-lg text-xs font-medium transition-all flex items-center justify-center
                  ${isFuture ? "text-gray-700 cursor-not-allowed" :
                    isLogged ? "bg-pink-500/80 text-white hover:bg-pink-500" :
                    isToday ? "text-white ring-1 ring-purple-500 hover:bg-white/10" :
                    "text-gray-400 hover:bg-white/10 hover:text-white"}`}
              >
                {day}
              </button>
            );
          })}
        </div>

        {logs.length > 0 && (
          <p className="text-center text-[10px] text-gray-600 mt-4">{logs.length} day{logs.length !== 1 ? "s" : ""} logged · tap a pink day to remove it</p>
        )}
      </div>
    </div>
  );
}


function PhotosTab({ initialItemId }: { initialItemId?: string }) {
  const BASE = import.meta.env.BASE_URL;
  type PhotoRow = { id: string; objectPath: string; caption: string; categoryId: string | null; createdAt: number };
  type PhotoCat = { id: string; name: string; createdAt: number };

  // ── Mode ───────────────────────────────────────────────────────────────────
  const [photoView, setPhotoView] = useState<"browse" | "manage">("browse");

  // ── Shared state ───────────────────────────────────────────────────────────
  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [categories, setCategories] = useState<PhotoCat[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  // ── Browse carousel state ──────────────────────────────────────────────────
  const [brwStack, setBrwStack] = useState<number[]>([]);
  const [brwPos, setBrwPos] = useState(0);
  const brwQueueRef = useRef<number[]>([]);
  const [brwEditCaption, setBrwEditCaption] = useState<string | null>(null);
  const [brwEditCatId, setBrwEditCatId] = useState<string | null | undefined>(undefined); // undefined = not editing

  // ── Manage state ───────────────────────────────────────────────────────────
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Load ───────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      fetch(`${BASE}api/photos`, { credentials: "include" }),
      fetch(`${BASE}api/photo-categories`, { credentials: "include" }),
    ]);
    if (pRes.ok) { const { photos: p } = await pRes.json(); setPhotos(p); }
    if (cRes.ok) { const { categories: c } = await cRes.json(); setCategories(c); }
    setLoading(false);
  }, [BASE]);
  useEffect(() => { load(); }, [load]);

  // ── Category colors (reuse module-level getCatColor) ────────────────────
  const catMap = Object.fromEntries(categories.map((c, i) => [c.id, { ...c, colorIdx: i }]));

  // ── Category CRUD ──────────────────────────────────────────────────────────
  async function addCat() {
    const name = newCatName.trim();
    if (!name) return;
    const id = generateId();
    const res = await fetch(`${BASE}api/photo-categories`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, name, createdAt: Date.now() }),
    });
    if (res.ok) { const c = await res.json(); setCategories(prev => [...prev, c]); }
    setNewCatName(""); setShowAddCat(false);
  }
  async function saveCatName(id: string) {
    const name = editingCatName.trim();
    if (!name) return;
    await fetch(`${BASE}api/photo-categories/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setCategories(prev => prev.map(c => c.id === id ? { ...c, name } : c));
    setEditingCatId(null);
  }
  async function deleteCat(id: string) {
    await fetch(`${BASE}api/photo-categories/${id}`, { method: "DELETE", credentials: "include" });
    setCategories(prev => prev.filter(c => c.id !== id));
    setPhotos(prev => prev.map(p => p.categoryId === id ? { ...p, categoryId: null } : p));
    if (selectedCat === id) setSelectedCat(null);
  }

  // ── Photo CRUD ─────────────────────────────────────────────────────────────
  async function uploadFiles(files: FileList) {
    const allowed = Array.from(files).filter(f => f.type.startsWith("image/"));
    if (!allowed.length) return;
    setUploading(true);
    await Promise.all(allowed.map(async (file) => {
      try {
        const metaRes = await fetch(`${BASE}api/storage/uploads/request-url`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
        });
        if (!metaRes.ok) return;
        const { uploadURL, objectPath } = await metaRes.json();
        const putRes = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
        if (!putRes.ok) return;
        const id = generateId();
        const res = await fetch(`${BASE}api/photos`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, objectPath, caption: "", categoryId: selectedCat !== "none" ? selectedCat : null, createdAt: Date.now() }),
        });
        if (res.ok) { const p = await res.json(); setPhotos(prev => [p, ...prev]); }
      } catch { /* silent */ }
    }));
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function patchPhoto(id: string, data: Partial<{ caption: string; categoryId: string | null }>) {
    const res = await fetch(`${BASE}api/photos/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const updated = await res.json();
      setPhotos(prev => prev.map(p => p.id === id ? { ...p, ...updated } : p));
    }
  }

  async function deletePhoto(id: string) {
    await fetch(`${BASE}api/photos/${id}`, { method: "DELETE", credentials: "include" });
    setPhotos(prev => prev.filter(p => p.id !== id));
    // Remove from browse stack if present
    setBrwStack(prev => prev.filter(i => {
      const pool = photos.filter(p => p.id !== id);
      return pool[i] !== undefined;
    }));
  }

  // ── Browse carousel ─────────────────────────────────────────────────────────
  const brwPool = selectedCat === null ? photos
    : selectedCat === "none" ? photos.filter(p => !p.categoryId)
    : photos.filter(p => p.categoryId === selectedCat);

  // Auto-start when photos load or filter changes while in browse mode
  useEffect(() => {
    if (photoView === "browse" && brwPool.length > 0) {
      const queue = shuffle(brwPool.map((_, i) => i));
      const first = queue.shift()!;
      brwQueueRef.current = queue;
      setBrwStack([first]);
      setBrwPos(0);
      setBrwEditCaption(null);
      setBrwEditCatId(undefined);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoView, selectedCat, photos.length]);

  function brwNext() {
    setBrwEditCaption(null); setBrwEditCatId(undefined);
    if (brwPos < brwStack.length - 1) { setBrwPos(p => p + 1); return; }
    if (brwQueueRef.current.length === 0) brwQueueRef.current = shuffle(brwPool.map((_, i) => i));
    const next = brwQueueRef.current.shift()!;
    setBrwStack(prev => [...prev, next]);
    setBrwPos(prev => prev + 1);
  }
  function brwPrev() {
    if (brwPos > 0) { setBrwPos(p => p - 1); setBrwEditCaption(null); setBrwEditCatId(undefined); }
  }

  const brwPhoto = brwStack.length > 0 ? (brwPool[brwStack[brwPos]] ?? null) : null;

  async function saveBrwCaption() {
    if (!brwPhoto || brwEditCaption === null) return;
    await patchPhoto(brwPhoto.id, { caption: brwEditCaption });
    setBrwEditCaption(null);
  }
  async function saveBrwCat() {
    if (!brwPhoto || brwEditCatId === undefined) return;
    await patchPhoto(brwPhoto.id, { categoryId: brwEditCatId });
    setBrwEditCatId(undefined);
  }

  // keyboard nav
  useEffect(() => {
    if (photoView !== "browse") return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") brwNext();
      if (e.key === "ArrowLeft") brwPrev();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoView, brwPos, brwStack.length]);

  // Deep-link: navigate to specific photo in browse mode
  useEffect(() => {
    if (initialItemId && brwPool.length > 0 && brwStack.length > 0) {
      const idx = brwPool.findIndex(p => p.id === initialItemId);
      if (idx !== -1) { setBrwStack([idx]); setBrwPos(0); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialItemId, brwPool.length]);

  // ── Drag & drop (manage mode) ───────────────────────────────────────────────
  function onDragEnter(e: React.DragEvent) {
    e.preventDefault(); dragCounterRef.current++;
    if (e.dataTransfer.types.includes("Files")) setIsDragging(true);
  }
  function onDragLeave(e: React.DragEvent) {
    e.preventDefault(); dragCounterRef.current--;
    if (dragCounterRef.current <= 0) { dragCounterRef.current = 0; setIsDragging(false); }
  }
  function onDragOver(e: React.DragEvent) { e.preventDefault(); }
  function onDrop(e: React.DragEvent) {
    e.preventDefault(); dragCounterRef.current = 0; setIsDragging(false);
    if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files);
  }

  if (loading) return <div className="text-gray-600 text-sm py-16 text-center">Loading…</div>;

  // ── JSX ────────────────────────────────────────────────────────────────────

  // Shared category filter chips (used in both modes)
  const CatFilter = () => (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => setSelectedCat(null)}
        className={`px-3 py-1 rounded-lg text-xs font-medium transition-all border ${selectedCat === null ? "bg-purple-600/20 border-purple-500/40 text-purple-300" : "border-white/8 text-gray-500 hover:text-gray-300"}`}>
        All ({photos.length})
      </button>
      {photos.some(p => !p.categoryId) && (
        <button onClick={() => setSelectedCat("none")}
          className={`px-3 py-1 rounded-lg text-xs font-medium transition-all border ${selectedCat === "none" ? "bg-purple-600/20 border-purple-500/40 text-purple-300" : "border-white/8 text-gray-500 hover:text-gray-300"}`}>
          Uncategorized ({photos.filter(p => !p.categoryId).length})
        </button>
      )}
      {categories.map((cat) => {
        const color = getCatColor(catMap[cat.id]?.colorIdx ?? 0);
        const count = photos.filter(p => p.categoryId === cat.id).length;
        return (
          <button key={cat.id} onClick={() => setSelectedCat(cat.id)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all border ${selectedCat === cat.id ? `${color.bg} ${color.border} ${color.text}` : "border-white/8 text-gray-500 hover:text-gray-300"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} />
            {cat.name} ({count})
          </button>
        );
      })}
    </div>
  );

  // ── Mode toggle bar ──────────────────────────────────────────────────────
  const ModeBar = () => (
    <div className="flex gap-1 bg-white/3 border border-white/8 rounded-2xl p-1 mb-4">
      <button onClick={() => setPhotoView("browse")}
        className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition-all ${photoView === "browse" ? "bg-[#1e2740] text-white border border-white/10 shadow-sm" : "text-gray-500 hover:text-gray-300"}`}>
        Browse
      </button>
      <button onClick={() => setPhotoView("manage")}
        className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition-all ${photoView === "manage" ? "bg-[#1e2740] text-white border border-white/10 shadow-sm" : "text-gray-500 hover:text-gray-300"}`}>
        Manage
      </button>
    </div>
  );

  // ── BROWSE VIEW ────────────────────────────────────────────────────────────
  if (photoView === "browse") {
    return (
      <div>
        <ModeBar />

        {/* Category filter */}
        {photos.length > 0 && (
          <div className="bg-[#13182a] border border-white/8 rounded-2xl p-3 mb-4">
            <CatFilter />
          </div>
        )}

        {photos.length === 0 ? (
          <div className="bg-[#13182a] border border-white/8 rounded-2xl p-12 text-center flex flex-col items-center gap-4">
            <p className="text-4xl opacity-30">📷</p>
            <p className="text-gray-500 text-sm">No photos yet.</p>
            <button onClick={() => setPhotoView("manage")}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors">
              Add Photos
            </button>
          </div>
        ) : brwPhoto ? (
          <div className="flex flex-col gap-4">
            {/* Counter */}
            <p className="text-xs text-gray-600 tabular-nums text-center">
              {brwPos + 1} of {brwPool.length}
              {brwQueueRef.current.length === 0 && brwPool.length > 1 && <span className="ml-2 text-purple-400/60">· cycle complete</span>}
            </p>

            {/* Carousel row */}
            <div className="flex items-center gap-3">
              <button onClick={brwPrev} disabled={brwPos <= 0}
                className="shrink-0 w-11 h-11 rounded-2xl border border-white/10 bg-white/3 flex items-center justify-center text-gray-400 hover:text-white hover:border-white/25 disabled:opacity-20 transition-all text-xl">‹</button>

              <div className="flex-1 bg-[#13182a] border border-white/8 rounded-3xl overflow-hidden">
                <img
                  src={`${BASE}api/storage${brwPhoto.objectPath}`}
                  alt={brwPhoto.caption || "Photo"}
                  className="w-full max-h-[60vh] object-contain"
                />

                {/* Caption row */}
                <div className="px-5 py-4 flex flex-col gap-3">
                  {brwEditCaption !== null ? (
                    <div className="flex gap-2 items-center">
                      <input autoFocus value={brwEditCaption} onChange={e => setBrwEditCaption(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") saveBrwCaption(); if (e.key === "Escape") setBrwEditCaption(null); }}
                        className="flex-1 bg-white/5 border border-purple-500/40 rounded-xl px-3 py-1.5 text-sm text-white outline-none placeholder:text-gray-600"
                        placeholder="Add a caption…" />
                      <button onClick={saveBrwCaption} className="text-sm text-purple-400 hover:text-purple-300 px-2 transition-colors">Save</button>
                      <button onClick={() => setBrwEditCaption(null)} className="text-sm text-gray-600 hover:text-white px-1 transition-colors">✕</button>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic cursor-pointer hover:text-gray-300 transition-colors"
                      onClick={() => setBrwEditCaption(brwPhoto.caption)}>
                      {brwPhoto.caption || <span className="text-gray-700">Add caption…</span>}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Category badge / picker */}
                    {brwEditCatId !== undefined ? (
                      <div className="flex items-center gap-2">
                        <select value={brwEditCatId ?? ""} onChange={e => setBrwEditCatId(e.target.value || null)}
                          className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-purple-500 [color-scheme:dark]">
                          <option value="">No category</option>
                          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        <button onClick={saveBrwCat} className="text-xs text-purple-400 hover:text-purple-300 px-2 py-1.5 rounded-lg">Save</button>
                        <button onClick={() => setBrwEditCatId(undefined)} className="text-xs text-gray-600 hover:text-white px-1">✕</button>
                      </div>
                    ) : (
                      <button onClick={() => setBrwEditCatId(brwPhoto.categoryId)}
                        className="flex items-center gap-1.5 text-xs border border-white/8 hover:border-white/20 px-3 py-1.5 rounded-xl transition-all text-gray-600 hover:text-gray-300">
                        {brwPhoto.categoryId && catMap[brwPhoto.categoryId] ? (
                          <><span className={`w-1.5 h-1.5 rounded-full ${getCatColor(catMap[brwPhoto.categoryId].colorIdx).dot}`} />{catMap[brwPhoto.categoryId].name}</>
                        ) : "＋ Category"}
                      </button>
                    )}
                    <CopyLinkButton tab="photos" itemId={brwPhoto.id} />
                    <button onClick={() => deletePhoto(brwPhoto.id)}
                      className="ml-auto text-xs text-red-500/60 hover:text-red-400 transition-colors">Delete</button>
                  </div>
                </div>
              </div>

              <button onClick={brwNext}
                className="shrink-0 w-11 h-11 rounded-2xl border border-white/10 bg-white/3 flex items-center justify-center text-gray-400 hover:text-white hover:border-white/25 transition-all text-xl">›</button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // ── MANAGE VIEW ────────────────────────────────────────────────────────────
  const visiblePhotos = selectedCat === null ? photos
    : selectedCat === "none" ? photos.filter(p => !p.categoryId)
    : photos.filter(p => p.categoryId === selectedCat);

  return (
    <div className="relative"
      onDragEnter={onDragEnter} onDragLeave={onDragLeave} onDragOver={onDragOver} onDrop={onDrop}>
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-20 rounded-2xl border-2 border-purple-500 bg-purple-500/10 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 pointer-events-none">
          <div className="text-5xl">📷</div>
          <p className="text-purple-300 font-medium text-lg">Drop to upload</p>
        </div>
      )}

      <ModeBar />

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500">{photos.length} photo{photos.length !== 1 ? "s" : ""}</p>
        <label className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-all shrink-0 ${uploading ? "bg-white/5 text-gray-500 cursor-wait" : "bg-purple-600 hover:bg-purple-500 text-white"}`}>
          {uploading ? (<><span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Uploading…</>) : "+ Upload"}
          <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" disabled={uploading}
            onChange={e => { if (e.target.files?.length) uploadFiles(e.target.files); }} />
        </label>
      </div>

      {/* Category filter + management bar */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-4 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <CatFilter />
          {/* Category CRUD */}
          {categories.map((cat) => editingCatId === cat.id && (
            <div key={`edit-${cat.id}`} className="flex items-center gap-1">
              <input autoFocus value={editingCatName} onChange={e => setEditingCatName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") saveCatName(cat.id); if (e.key === "Escape") setEditingCatId(null); }}
                className="text-xs bg-white/5 border border-purple-500/40 rounded-lg px-2 py-1 text-white outline-none w-24" />
              <button onClick={() => saveCatName(cat.id)} className="text-xs text-green-400 px-1">✓</button>
              <button onClick={() => setEditingCatId(null)} className="text-xs text-gray-500 px-1">✕</button>
            </div>
          ))}
          {categories.map((cat) => editingCatId !== cat.id && (
            <div key={`mgmt-${cat.id}`} className="flex gap-0.5">
              <button onClick={() => { setEditingCatId(cat.id); setEditingCatName(cat.name); }}
                className="text-[10px] text-gray-600 hover:text-cyan-400 px-1 transition-colors">✎</button>
              <button onClick={() => deleteCat(cat.id)}
                className="text-[10px] text-gray-600 hover:text-red-400 px-1 transition-colors">×</button>
            </div>
          ))}
          {showAddCat ? (
            <div className="flex items-center gap-1">
              <input autoFocus value={newCatName} onChange={e => setNewCatName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") addCat(); if (e.key === "Escape") setShowAddCat(false); }}
                placeholder="Category name…"
                className="text-xs bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-white outline-none focus:border-purple-500 w-32 placeholder:text-gray-600" />
              <button onClick={addCat} disabled={!newCatName.trim()} className="text-xs bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white px-2 py-1 rounded-lg transition-colors">Add</button>
              <button onClick={() => setShowAddCat(false)} className="text-xs text-gray-600 px-1">✕</button>
            </div>
          ) : (
            <button onClick={() => setShowAddCat(true)}
              className="px-3 py-1 rounded-lg text-xs border border-dashed border-white/15 text-gray-600 hover:text-gray-400 hover:border-white/30 transition-all">
              + Category
            </button>
          )}
        </div>
      </div>

      {/* Grid */}
      {visiblePhotos.length === 0 ? (
        <div className="border-2 border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center py-24 gap-4 cursor-pointer hover:border-purple-500/30 transition-colors"
          onClick={() => fileInputRef.current?.click()}>
          <div className="text-5xl opacity-30">📷</div>
          <p className="text-gray-600 text-sm">Drop photos here, or click to upload</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {visiblePhotos.map(photo => {
              const catEntry = photo.categoryId ? catMap[photo.categoryId] : null;
              const color = catEntry ? getCatColor(catEntry.colorIdx) : null;
              return (
                <div key={photo.id} className="group relative rounded-xl overflow-hidden border border-white/8 hover:border-white/20 transition-all bg-white/3">
                  <img src={`${BASE}api/storage${photo.objectPath}`} alt={photo.caption || "Photo"}
                    className="w-full aspect-square object-cover" />
                  {catEntry && color && (
                    <div className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium ${color.bg} ${color.text} border ${color.border}`}>
                      {catEntry.name}
                    </div>
                  )}
                  {/* Caption */}
                  <div className="px-2 py-1.5">
                    {editingId === photo.id ? (
                      <div className="flex gap-1">
                        <input autoFocus value={editCaption}
                          onChange={e => setEditCaption(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === "Enter") { patchPhoto(photo.id, { caption: editCaption }); setEditingId(null); }
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="flex-1 text-xs bg-white/5 border border-purple-500/40 rounded-lg px-2 py-1 text-white outline-none" />
                        <button onClick={() => { patchPhoto(photo.id, { caption: editCaption }); setEditingId(null); }} className="text-xs text-purple-400 px-1">✓</button>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-600 hover:text-gray-400 cursor-text truncate transition-colors"
                        onClick={() => { setEditingId(photo.id); setEditCaption(photo.caption); }}>
                        {photo.caption || <span className="italic">Add caption…</span>}
                      </p>
                    )}
                  </div>
                  {/* Category assign */}
                  <div className="px-2 pb-2">
                    <select value={photo.categoryId ?? ""} onChange={e => patchPhoto(photo.id, { categoryId: e.target.value || null })}
                      className="w-full bg-white/3 border border-white/8 rounded-lg px-2 py-1 text-[10px] text-gray-600 outline-none [color-scheme:dark] cursor-pointer hover:text-gray-400 transition-colors">
                      <option value="">No category</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <button onClick={() => deletePhoto(photo.id)}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white/60 hover:text-white hover:bg-red-600/80 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center text-xs leading-none">×</button>
                </div>
              );
            })}
          </div>
          <div className="mt-3 border border-dashed border-white/8 hover:border-purple-500/30 rounded-xl py-4 flex items-center justify-center gap-2 cursor-pointer transition-colors text-gray-600 hover:text-gray-400 text-sm"
            onClick={() => fileInputRef.current?.click()}>
            <span className="text-base">+</span> Drop more photos here, or click to add
          </div>
        </>
      )}
    </div>
  );
}

// ─── Mikenzie's Tracker ───────────────────────────────────────────────────────

type MActivity = "alone_time" | "game" | "physical_touch";

const M_ACTIVITIES: Record<MActivity, { label: string; sub: string; weeklyGoal: number; color: string; icon: string }> = {
  alone_time: {
    label: "Simple Time Together",
    sub: "30 min of quiet one-on-one time",
    weeklyGoal: 1,
    color: "purple",
    icon: "🫶",
  },
  game: {
    label: "Game Night",
    sub: "Cards, Battleship, or any simple game",
    weeklyGoal: 1,
    color: "cyan",
    icon: "🎲",
  },
  physical_touch: {
    label: "Backscratches / Foot Rubs",
    sub: "Physical care — backscratches or foot rubs",
    weeklyGoal: 2,
    color: "pink",
    icon: "🤲",
  },
};

function getWeekKey(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  const day = d.getDay(); // 0=Sun
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((day + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

function currentWeekKey(): string {
  return getWeekKey(new Date().toISOString().slice(0, 10));
}

function weekLabel(weekStart: string): string {
  const d = new Date(weekStart + "T00:00:00");
  const end = new Date(d);
  end.setDate(d.getDate() + 6);
  const fmt = (x: Date) => x.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${fmt(d)} – ${fmt(end)}`;
}

function MikenzieTracker() {
  const BASE = import.meta.env.BASE_URL;
  type MEntry = { id: string; date: string; eventType: string };

  const [entries, setEntries] = useState<MEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`${BASE}api/entries?owner=mikenzie`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setEntries(data.entries ?? []);
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  // Generate Mon–Sun dates for a week offset (0 = current week)
  function getWeekDates(offset: number): string[] {
    const d = new Date();
    const dow = d.getDay(); // 0=Sun
    const toMon = dow === 0 ? -6 : 1 - dow;
    d.setDate(d.getDate() + toMon + offset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const dd = new Date(d);
      dd.setDate(d.getDate() + i);
      return dd.toISOString().slice(0, 10);
    });
  }

  const weekDates = getWeekDates(weekOffset);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];
  const today = new Date().toISOString().slice(0, 10);

  // Score helpers
  const totalPossible = (Object.keys(M_ACTIVITIES) as MActivity[]).reduce(
    (sum, a) => sum + M_ACTIVITIES[a].weeklyGoal, 0
  );
  const scored = (wkEntries: { eventType: string }[]) =>
    (Object.keys(M_ACTIVITIES) as MActivity[]).reduce((sum, a) => {
      const done = wkEntries.filter((e) => e.eventType === a).length;
      return sum + Math.min(done, M_ACTIVITIES[a].weeklyGoal);
    }, 0);

  function scoreStatus(pct: number): { label: string; color: string } {
    if (pct >= 100) return { label: "Fulfilled", color: "text-cyan-400" };
    if (pct >= 75)  return { label: "Good",      color: "text-purple-400" };
    if (pct >= 40)  return { label: "Low",        color: "text-indigo-400" };
    return               { label: "Empty",       color: "text-red-400" };
  }

  // Entries sliced to displayed week
  const weekEntries = entries.filter((e) => e.date >= weekStart && e.date <= weekEnd);
  const weekScore = Math.round((scored(weekEntries) / totalPossible) * 100);
  const { label: statusLabel, color: statusColor } = scoreStatus(weekScore);

  // SVG arc gauge
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  const dash = (weekScore / 100) * circ;
  const tankGradId = "mTankGrad";

  // Past weeks for history
  const byWeek: Record<string, MEntry[]> = {};
  for (const e of entries) {
    const wk = getWeekKey(e.date);
    if (!byWeek[wk]) byWeek[wk] = [];
    byWeek[wk].push(e);
  }
  const displayedWeekKey = getWeekKey(weekStart);
  const thisWeekKey = currentWeekKey();
  const pastWeeks = Object.keys(byWeek)
    .filter((wk) => wk < thisWeekKey && wk !== displayedWeekKey)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 6);

  async function logForDay(act: MActivity, date: string) {
    setSaving(true);
    const id = generateId();
    const def = M_ACTIVITIES[act];
    const res = await fetch(`${BASE}api/entries`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, date, eventType: act, label: def.label, value: 1, owner: "mikenzie" }),
    });
    if (res.ok) {
      const entry = await res.json();
      setEntries((prev) => [...prev, entry]);
    }
    setSaving(false);
  }

  async function deleteEntry(id: string) {
    setDeletingId(id);
    await fetch(`${BASE}api/entries/${id}`, { method: "DELETE", credentials: "include" });
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setDeletingId(null);
  }

  const DOT_COLOR: Record<string, string> = {
    purple: "bg-purple-400",
    cyan:   "bg-cyan-400",
    pink:   "bg-pink-400",
  };
  const CHIP_COLOR: Record<string, string> = {
    purple: "bg-purple-500/10 border-purple-500/20 text-purple-300",
    cyan:   "bg-cyan-500/10 border-cyan-500/20 text-cyan-300",
    pink:   "bg-pink-500/10 border-pink-500/20 text-pink-300",
  };
  const BTN_COLOR: Record<string, string> = {
    purple: "bg-purple-600/20 hover:bg-purple-600/40 border-purple-500/30 text-purple-300",
    cyan:   "bg-cyan-600/20 hover:bg-cyan-600/40 border-cyan-500/30 text-cyan-300",
    pink:   "bg-pink-600/20 hover:bg-pink-600/40 border-pink-500/30 text-pink-300",
  };
  const PAST_BADGE: Record<string, string> = {
    purple: "bg-purple-500/20 text-purple-300 border-purple-500/30",
    cyan:   "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
    pink:   "bg-pink-500/20 text-pink-300 border-pink-500/30",
  };
  const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // Week range label
  const fmt = (d: string) => d.slice(5).replace("-", "/");
  const weekRangeLabel = `${fmt(weekDates[0])} – ${fmt(weekDates[6])}`;
  const weekTitle =
    weekOffset === 0 ? "This Week" :
    weekOffset === -1 ? "Last Week" :
    `${Math.abs(weekOffset)} weeks ago`;

  // Selected day entries
  const dayEntries = entries.filter((e) => e.date === selectedDay);

  if (loading) {
    return <div className="text-center py-20 text-gray-500 text-sm">Loading…</div>;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* ── Header card: gauge + week nav + goal dots ── */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-5">
        <div className="flex items-center gap-5 mb-5">
          {/* Gauge */}
          <div className="relative shrink-0 w-28 h-28">
            <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
              <defs>
                <linearGradient id={tankGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ec4899" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
              <circle cx="56" cy="56" r={radius} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="10" />
              <circle
                cx="56" cy="56" r={radius} fill="none"
                stroke={weekScore > 0 ? `url(#${tankGradId})` : "transparent"}
                strokeWidth="10" strokeLinecap="round"
                strokeDasharray={`${dash} ${circ}`}
                style={{ transition: "stroke-dasharray 0.6s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-white leading-none">{weekScore}%</span>
              <span className={`text-xs font-medium mt-0.5 ${statusColor}`}>{statusLabel}</span>
            </div>
          </div>

          {/* Week nav + goal progress */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-3">
              <button
                onClick={() => setWeekOffset((w) => w - 1)}
                className="text-gray-500 hover:text-white transition-colors w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/8"
              >‹</button>
              <div className="text-center flex-1">
                <div className="text-sm font-semibold text-white">{weekTitle}</div>
                <div className="text-xs text-gray-500">{weekRangeLabel}</div>
              </div>
              <button
                onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
                disabled={weekOffset >= 0}
                className="text-gray-500 hover:text-white transition-colors w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/8 disabled:opacity-20 disabled:cursor-default"
              >›</button>
            </div>
            <div className="space-y-1.5">
              {(Object.keys(M_ACTIVITIES) as MActivity[]).map((act) => {
                const def = M_ACTIVITIES[act];
                const done = weekEntries.filter((e) => e.eventType === act).length;
                const met = done >= def.weeklyGoal;
                return (
                  <div key={act} className="flex items-center gap-2 text-xs">
                    <span>{def.icon}</span>
                    <span className={met ? "text-gray-300" : "text-gray-600"}>{def.label}</span>
                    <div className="ml-auto flex items-center gap-1">
                      {Array.from({ length: def.weeklyGoal }).map((_, i) => (
                        <div key={i} className={`w-2 h-2 rounded-full ${i < done ? DOT_COLOR[def.color] : "bg-white/10"}`} />
                      ))}
                      <span className={`ml-1 font-medium tabular-nums ${met ? "text-green-400" : "text-gray-500"}`}>{done}/{def.weeklyGoal}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Mon–Sun grid ── */}
        <div className="grid grid-cols-7 gap-1.5">
          {weekDates.map((date, i) => {
            const dayActs = weekEntries.filter((e) => e.date === date).map((e) => e.eventType as MActivity);
            const isToday = date === today;
            const isSelected = date === selectedDay;
            const isFuture = date > today;
            return (
              <button
                key={date}
                onClick={() => setSelectedDay(date)}
                className={`flex flex-col items-center gap-1 py-2.5 px-0.5 rounded-xl border transition-all ${
                  isSelected
                    ? "bg-pink-500/15 border-pink-500/40 ring-1 ring-pink-500/25"
                    : isToday
                    ? "bg-white/6 border-white/15 hover:bg-white/8"
                    : "bg-white/3 border-white/6 hover:bg-white/6 hover:border-white/12"
                }`}
              >
                <span className={`text-[10px] font-medium leading-none ${isToday ? "text-pink-400" : "text-gray-500"}`}>
                  {DAY_NAMES[i]}
                </span>
                <span className={`text-sm font-bold leading-none ${
                  isSelected ? "text-white" : isToday ? "text-pink-300" : isFuture ? "text-gray-600" : "text-gray-300"
                }`}>
                  {date.slice(8)}
                </span>
                {/* Activity dots */}
                <div className="flex flex-wrap justify-center gap-0.5 min-h-[8px] mt-0.5">
                  {dayActs.slice(0, 4).map((act, j) => (
                    <div key={j} className={`w-1.5 h-1.5 rounded-full ${DOT_COLOR[M_ACTIVITIES[act]?.color ?? "purple"]}`} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Day panel ── */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-white font-semibold text-sm leading-tight">
              {selectedDay === today
                ? "Today"
                : (() => {
                    const [y, m, d] = selectedDay.split("-").map(Number);
                    return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
                  })()}
            </h3>
            {selectedDay > today && (
              <p className="text-xs text-amber-400/80 mt-0.5">📅 Planning ahead</p>
            )}
          </div>
        </div>

        {/* Add activity buttons */}
        <div className="flex flex-wrap gap-2 mb-4">
          {(Object.keys(M_ACTIVITIES) as MActivity[]).map((act) => {
            const def = M_ACTIVITIES[act];
            return (
              <button
                key={act}
                onClick={() => logForDay(act, selectedDay)}
                disabled={saving}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-all disabled:opacity-40 ${BTN_COLOR[def.color]}`}
              >
                {def.icon} + {def.label}
              </button>
            );
          })}
        </div>

        {/* Logged entries for selected day */}
        {dayEntries.length > 0 ? (
          <div className="space-y-1.5">
            {dayEntries.map((e) => {
              const def = M_ACTIVITIES[e.eventType as MActivity];
              return (
                <div
                  key={e.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border ${def ? CHIP_COLOR[def.color] : "bg-white/5 border-white/10 text-gray-400"}`}
                >
                  <span className="text-xs font-medium">{def?.icon} {def?.label ?? e.eventType}</span>
                  <button
                    onClick={() => deleteEntry(e.id)}
                    disabled={deletingId === e.id}
                    className="text-xs opacity-40 hover:opacity-100 hover:text-red-400 transition-all ml-3 leading-none"
                    title="Remove"
                  >
                    {deletingId === e.id ? "…" : "✕"}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-gray-600 text-center py-2">Nothing logged for this day</p>
        )}
      </div>

      {/* ── Past weeks (only visible on current week view) ── */}
      {pastWeeks.length > 0 && weekOffset === 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-400 mb-3">Past Weeks</h3>
          <div className="space-y-2">
            {pastWeeks.map((wk) => {
              const wkEntries = byWeek[wk] ?? [];
              const wkScore = Math.round((scored(wkEntries) / totalPossible) * 100);
              const { label: wkLabel, color: wkColor } = scoreStatus(wkScore);
              return (
                <div key={wk} className="bg-[#13182a] border border-white/8 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="shrink-0">
                      <div className="text-sm font-bold text-white leading-none">{wkScore}%</div>
                      <div className={`text-xs ${wkColor}`}>{wkLabel}</div>
                    </div>
                    <span className="text-xs text-gray-500 truncate">{weekLabel(wk)}</span>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {(Object.keys(M_ACTIVITIES) as MActivity[]).map((act) => {
                      const def = M_ACTIVITIES[act];
                      const done = wkEntries.filter((e) => e.eventType === act).length;
                      const met = done >= def.weeklyGoal;
                      return (
                        <span key={act} title={def.label}
                          className={`text-xs px-2 py-0.5 rounded-full border ${met ? PAST_BADGE[def.color] : "bg-white/5 border-white/10 text-gray-600"}`}>
                          {def.icon} {done}/{def.weeklyGoal}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Emotions Tracker ─────────────────────────────────────────────────────────

type EmotionWho = "tim" | "mikenzie" | "both";
type EmotionEntry = {
  id: string;
  date: string;
  eventType: "emotional" | "calm";
  value: number;        // 1-10 for emotional, 0 for calm
  note: string;         // trigger description
  label: string;        // who: "tim" | "mikenzie" | "both"
};

const INTENSITY_COLORS: Record<number, string> = {
  1: "bg-green-700",  2: "bg-green-600",  3: "bg-lime-600",
  4: "bg-yellow-600", 5: "bg-amber-500",  6: "bg-orange-500",
  7: "bg-orange-600", 8: "bg-red-500",    9: "bg-red-600",   10: "bg-red-700",
};
const INTENSITY_LABEL: Record<number, string> = {
  1: "Barely noticeable", 2: "Mild", 3: "Low", 4: "Moderate", 5: "Noticeable",
  6: "Elevated", 7: "High", 8: "Very high", 9: "Severe", 10: "Catastrophic",
};

function EmotionsTracker() {
  const BASE = import.meta.env.BASE_URL;
  const [entries, setEntries] = useState<EmotionEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [formWho, setFormWho] = useState<EmotionWho>("tim");
  const [formLevel, setFormLevel] = useState<number>(5);
  const [formNote, setFormNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWho, setEditWho] = useState<EmotionWho>("tim");
  const [editLevel, setEditLevel] = useState<number>(5);
  const [editNote, setEditNote] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`${BASE}api/entries?owner=emotions`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setEntries(data.entries ?? []);
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  async function logEmotion() {
    if (!formNote.trim()) return;
    setSaving(true);
    const today = new Date().toISOString().slice(0, 10);
    const id = generateId();
    const body: EmotionEntry = { id, date: today, eventType: "emotional", value: formLevel, note: formNote.trim(), label: formWho };
    const res = await fetch(`${BASE}api/entries`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, owner: "emotions" }),
    });
    if (res.ok) {
      const entry = await res.json();
      setEntries((prev) => [...prev, entry]);
    }
    setFormNote(""); setFormLevel(5); setShowForm(false); setSaving(false);
  }

  async function logCalm() {
    setSaving(true);
    const today = new Date().toISOString().slice(0, 10);
    const alreadyCalm = entries.some((e) => e.date === today && e.eventType === "calm");
    if (alreadyCalm) { setSaving(false); return; }
    const id = generateId();
    const res = await fetch(`${BASE}api/entries`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, date: today, eventType: "calm", value: 0, note: "", label: "both", owner: "emotions" }),
    });
    if (res.ok) {
      const entry = await res.json();
      setEntries((prev) => [...prev, entry]);
    }
    setSaving(false);
  }

  function startEdit(e: EmotionEntry) {
    setEditingId(e.id);
    setEditWho((e.label as EmotionWho) ?? "tim");
    setEditLevel(e.value || 5);
    setEditNote(e.note ?? "");
    setShowForm(false); // close create form if open
  }

  function cancelEdit() { setEditingId(null); }

  async function saveEdit() {
    if (!editNote.trim() || !editingId) return;
    setEditSaving(true);
    const entry = entries.find((e) => e.id === editingId);
    if (!entry) { setEditSaving(false); return; }
    const body = { ...entry, value: editLevel, note: editNote.trim(), label: editWho, owner: "emotions" };
    const res = await fetch(`${BASE}api/entries/${editingId}`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setEntries((prev) => prev.map((e) =>
        e.id === editingId ? { ...e, value: editLevel, note: editNote.trim(), label: editWho } : e
      ));
      setEditingId(null);
    }
    setEditSaving(false);
  }

  async function deleteEntry(id: string) {
    await fetch(`${BASE}api/entries/${id}`, { method: "DELETE", credentials: "include" });
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (editingId === id) setEditingId(null);
  }

  // ── Shared helpers ──────────────────────────────────────────────────────────
  const whoLabel: Record<EmotionWho, string> = { tim: "Tim", mikenzie: "Mikenzie", both: "Both" };
  const whoStyle: Record<EmotionWho, string> = {
    tim:      "bg-cyan-500/15 text-cyan-300 border-cyan-500/25",
    mikenzie: "bg-pink-500/15 text-pink-300 border-pink-500/25",
    both:     "bg-amber-500/15 text-amber-300 border-amber-500/25",
  };

  // Inline edit form (reused in both today + history sections)
  function EditForm({ e, padded }: { e: EmotionEntry; padded?: boolean }) {
    return (
      <div className={`space-y-3 ${padded ? "px-5 pb-4" : ""} border-t border-white/8 pt-4 mt-2`}>
        {/* Who */}
        <div>
          <p className="text-xs text-gray-500 mb-2">Who got emotional?</p>
          <div className="flex gap-2 flex-wrap">
            {(["tim","mikenzie","both"] as EmotionWho[]).map((w) => (
              <button key={w} onClick={() => setEditWho(w)}
                className={`px-3 py-1.5 rounded-xl text-sm font-medium border transition-all ${editWho === w ? whoStyle[w] : "bg-white/5 border-white/10 text-gray-500 hover:text-white"}`}>
                {whoLabel[w]}
              </button>
            ))}
          </div>
        </div>
        {/* Level */}
        <div>
          <p className="text-xs text-gray-500 mb-2">
            Intensity — <span className="text-white">{editLevel}/10</span>{" "}
            <span className="text-gray-600">({INTENSITY_LABEL[editLevel]})</span>
          </p>
          <div className="flex gap-1.5 flex-wrap">
            {[1,2,3,4,5,6,7,8,9,10].map((n) => (
              <button key={n} onClick={() => setEditLevel(n)}
                className={`w-9 h-9 rounded-xl text-sm font-bold text-white transition-all ${editLevel === n ? (INTENSITY_COLORS[n] ?? "bg-gray-500") + " scale-110 shadow-lg" : "bg-white/8 hover:bg-white/15"}`}>
                {n}
              </button>
            ))}
          </div>
        </div>
        {/* Note */}
        <textarea
          value={editNote}
          onChange={(ev) => setEditNote(ev.target.value)}
          rows={2}
          className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600 resize-none focus:outline-none focus:border-amber-500/40"
        />
        <div className="flex gap-2">
          <button onClick={saveEdit} disabled={!editNote.trim() || editSaving}
            className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium transition-all disabled:opacity-40">
            {editSaving ? "Saving…" : "Save"}
          </button>
          <button onClick={cancelEdit}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 text-sm transition-all">
            Cancel
          </button>
          <button onClick={() => deleteEntry(e.id)}
            className="ml-auto px-3 py-1.5 rounded-xl text-xs text-red-400 hover:bg-red-500/10 border border-red-500/20 transition-all">
            Delete
          </button>
        </div>
      </div>
    );
  }

  // Entry row (read mode + triggers edit)
  function EntryRow({ e, padded }: { e: EmotionEntry; padded?: boolean }) {
    const isEditing = editingId === e.id;
    return (
      <div className={padded ? "px-5 py-3" : ""}>
        <div className={`flex items-start gap-3 group ${isEditing ? "" : ""}`}>
          <div className={`shrink-0 mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold ${INTENSITY_COLORS[e.value] ?? "bg-gray-600"}`}>
            {e.value}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
              <span className={`text-xs px-2 py-0.5 rounded-full border ${whoStyle[e.label as EmotionWho] ?? whoStyle.both}`}>
                {whoLabel[e.label as EmotionWho] ?? e.label}
              </span>
              <span className="text-xs text-gray-600">{INTENSITY_LABEL[e.value]}</span>
            </div>
            <p className="text-sm text-gray-300 leading-snug">{e.note}</p>
          </div>
          {!isEditing && (
            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-all shrink-0">
              <button onClick={() => startEdit(e)}
                className="text-gray-600 hover:text-amber-400 text-xs px-1.5 py-1 rounded transition-all">✎</button>
              <button onClick={() => deleteEntry(e.id)}
                className="text-gray-600 hover:text-red-400 text-xs px-1.5 py-1 rounded transition-all">✕</button>
            </div>
          )}
        </div>
        {isEditing && <EditForm e={e} />}
      </div>
    );
  }

  // ── Data grouping ────────────────────────────────────────────────────────────
  const byDate: Record<string, EmotionEntry[]> = {};
  for (const e of entries) {
    if (!byDate[e.date]) byDate[e.date] = [];
    byDate[e.date].push(e);
  }
  const sortedDates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  const today = new Date().toISOString().slice(0, 10);
  const todayEntries = byDate[today] ?? [];
  const todayHasCalm = todayEntries.some((e) => e.eventType === "calm");
  const todayEmotional = todayEntries.filter((e) => e.eventType === "emotional");

  function formatDate(d: string) {
    const isYesterday = d === new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (d === today) return "Today";
    if (isYesterday) return "Yesterday";
    return new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  if (loading) return <div className="text-center py-20 text-gray-500 text-sm">Loading…</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white mb-1">Emotions Tracker</h2>
        <p className="text-gray-500 text-sm">Log emotional moments or calm days. Hover any entry to edit or delete.</p>
      </div>

      {/* Today's card */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-300">Today</span>
          {todayHasCalm && !todayEmotional.length && (
            <span className="text-xs px-3 py-1 rounded-full bg-green-500/15 text-green-400 border border-green-500/25">☀️ Calm day</span>
          )}
          {todayEmotional.length > 0 && (
            <span className="text-xs px-3 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/25">
              {todayEmotional.length} emotion{todayEmotional.length > 1 ? "s" : ""} logged
            </span>
          )}
          {!todayHasCalm && !todayEmotional.length && (
            <span className="text-xs text-gray-600">Nothing logged yet</span>
          )}
        </div>

        {todayEmotional.length > 0 && (
          <div className="space-y-2">
            {todayEmotional.map((e) => <EntryRow key={e.id} e={e} />)}
          </div>
        )}

        {/* Calm entry row */}
        {todayHasCalm && (
          <div className="flex items-center justify-between group">
            <span className="text-sm text-gray-500">☀️ Calm day logged</span>
            <button
              onClick={() => {
                const calm = todayEntries.find((e) => e.eventType === "calm");
                if (calm) deleteEntry(calm.id);
              }}
              className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 text-xs transition-all"
            >Remove</button>
          </div>
        )}

        {/* Create form or action buttons */}
        {!showForm ? (
          <div className="flex gap-2 pt-1">
            <button onClick={() => setShowForm(true)}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium transition-all">
              + Log Emotion
            </button>
            {!todayHasCalm && (
              <button onClick={logCalm} disabled={saving}
                className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/12 border border-white/10 text-gray-300 text-sm font-medium transition-all disabled:opacity-50">
                ☀️ Log Calm Day
              </button>
            )}
          </div>
        ) : (
          <div className="border-t border-white/8 pt-4 space-y-4">
            <div>
              <p className="text-xs text-gray-500 mb-2">Who got emotional?</p>
              <div className="flex gap-2 flex-wrap">
                {(["tim","mikenzie","both"] as EmotionWho[]).map((w) => (
                  <button key={w} onClick={() => setFormWho(w)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${formWho === w ? whoStyle[w] : "bg-white/5 border-white/10 text-gray-500 hover:text-white"}`}>
                    {whoLabel[w]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-2">
                Intensity — <span className="text-white">{formLevel}/10</span>{" "}
                <span className="text-gray-600">({INTENSITY_LABEL[formLevel]})</span>
              </p>
              <div className="flex gap-1.5 flex-wrap">
                {[1,2,3,4,5,6,7,8,9,10].map((n) => (
                  <button key={n} onClick={() => setFormLevel(n)}
                    className={`w-9 h-9 rounded-xl text-sm font-bold text-white transition-all ${formLevel === n ? (INTENSITY_COLORS[n] ?? "bg-gray-500") + " scale-110 shadow-lg" : "bg-white/8 hover:bg-white/15"}`}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-2">What triggered it?</p>
              <textarea value={formNote} onChange={(ev) => setFormNote(ev.target.value)}
                placeholder="Describe what happened or what caused the emotional response…"
                rows={3}
                className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 resize-none focus:outline-none focus:border-amber-500/40" />
            </div>
            <div className="flex gap-2">
              <button onClick={logEmotion} disabled={!formNote.trim() || saving}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium transition-all disabled:opacity-40">
                {saving ? "Saving…" : "Save"}
              </button>
              <button onClick={() => { setShowForm(false); setFormNote(""); setFormLevel(5); }}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 text-sm transition-all">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* History */}
      {sortedDates.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-400 mb-3">History</h3>
          <div className="space-y-3">
            {sortedDates.map((date) => {
              const dayEntries = byDate[date];
              const hasCalm = dayEntries.some((e) => e.eventType === "calm");
              const emotional = dayEntries.filter((e) => e.eventType === "emotional");
              const maxLevel = emotional.length ? Math.max(...emotional.map((e) => e.value)) : 0;
              const calmEntry = dayEntries.find((e) => e.eventType === "calm");

              return (
                <div key={date} className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
                    <span className="text-sm font-medium text-gray-300">{formatDate(date)}</span>
                    <div className="flex items-center gap-2">
                      {hasCalm && !emotional.length && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/25">☀️ Calm</span>
                      )}
                      {emotional.length > 0 && (
                        <span className={`text-xs px-2 py-0.5 rounded-full text-white border border-transparent ${INTENSITY_COLORS[maxLevel] ?? "bg-gray-600"}`}>
                          Peak {maxLevel}/10
                        </span>
                      )}
                    </div>
                  </div>

                  {emotional.length > 0 && (
                    <div className="divide-y divide-white/5">
                      {emotional.map((e) => (
                        <div key={e.id} className="py-1">
                          <EntryRow e={e} padded />
                        </div>
                      ))}
                    </div>
                  )}

                  {hasCalm && calmEntry && (
                    <div className="flex items-center justify-between px-5 py-3 group border-t border-white/5">
                      <span className="text-sm text-gray-500">☀️ Calm day</span>
                      <button onClick={() => deleteEntry(calmEntry.id)}
                        className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 text-xs transition-all">
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {sortedDates.length === 0 && (
        <div className="text-center py-16 text-gray-600 text-sm">
          No entries yet — log your first day above.
        </div>
      )}
    </div>
  );
}

// ─── Goals Tab ────────────────────────────────────────────────────────────────

const GOALS_STORAGE_KEY = "fulfillment_goals_active";

interface Goal {
  id: string;
  icon: string;
  title: string;
  who: "both" | "tim" | "mikenzie";
  why: string;
  category: string;
}

const GOAL_CATEGORIES: { id: string; label: string; color: string }[] = [
  { id: "physical",  label: "Physical",        color: "orange"  },
  { id: "home",      label: "Home & Rhythm",   color: "green"   },
  { id: "financial", label: "Financial",       color: "yellow"  },
  { id: "rituals",   label: "Sexual Rituals",  color: "purple"  },
  { id: "connection",label: "Connection",      color: "pink"    },
];

const ALL_GOALS: Goal[] = [
  {
    id: "workout_her",
    icon: "🏋️",
    title: "Mikenzie works out hard",
    who: "mikenzie",
    category: "physical",
    why: "Hard workouts increase her libido directly — it's one of the clearest levers for her sex drive.",
  },
  {
    id: "workout_tim",
    icon: "💪",
    title: "Tim works out hard",
    who: "tim",
    category: "physical",
    why: "Makes Tim more physically attractive and, critically, regulates his nervous system — calmer, more present.",
  },
  {
    id: "meditation_tim",
    icon: "🧘",
    title: "Tim meditates regularly",
    who: "tim",
    category: "physical",
    why: "Grounds Tim's energy and emotional regulation, which creates a safer, more connected space between them.",
  },
  {
    id: "bedtimes",
    icon: "🌙",
    title: "Good bedtimes with the kids",
    who: "both",
    category: "home",
    why: "When the kids are down on time, there's actual space left in the evening — energy, privacy, and bandwidth for each other.",
  },
  {
    id: "clean_house",
    icon: "🏠",
    title: "Keep the house clean",
    who: "both",
    category: "home",
    why: "A cluttered environment kills Mikenzie's headspace. A tidy home lowers background stress and opens her up.",
  },
  {
    id: "cashflow",
    icon: "📈",
    title: "Get the business cashflow positive",
    who: "both",
    category: "financial",
    why: "Financial stress is a libido killer. Losing money is a constant weight — removing it lifts the whole relationship.",
  },
  {
    id: "fun_money",
    icon: "🏨",
    title: "Have more money for fun",
    who: "both",
    category: "financial",
    why: "Hotels, getaways, experiences — novelty and lightness. Money stress compresses life; surplus expands it.",
  },
  {
    id: "ritual_touch",
    icon: "🔥",
    title: "Mikenzie's nightly 5-min ritual",
    who: "mikenzie",
    category: "rituals",
    why: "She sexually touches herself for 5 minutes each night to stay in the sexual mindset — like going to the gym makes the gym easier. Consistency builds the groove.",
  },
  {
    id: "tracker",
    icon: "📊",
    title: "Use the fulfillment tracker",
    who: "both",
    category: "rituals",
    why: "Track each other's needs (this app) and email updates so nothing quietly slips — visibility creates accountability without nagging.",
  },
  {
    id: "quality_time",
    icon: "🃏",
    title: "Connect outside of sex regularly",
    who: "both",
    category: "connection",
    why: "She likes playing cards. Simple, low-stakes time together that isn't charged with expectation — this is the soil everything else grows in.",
  },
  {
    id: "swinging",
    icon: "✨",
    title: "Explore swinging / Mikenzie having a boyfriend",
    who: "both",
    category: "connection",
    why: "The most sexually confident and alive Mikenzie ever was — being around sexually open women rubbed off on her. New relationship energy + novelty kicked her drive in a way Tim alone can't replicate. Worth exploring intentionally.",
  },
];

// ─── Romy Tab ─────────────────────────────────────────────────────────────────


type RomyText = { id: number; recipient: string; content: string; sentAt: string; direction?: string };
type RomyInnerTab = "tim" | "mikenzie" | "group" | "memory";

function RomyTab() {
  const BASE = import.meta.env.BASE_URL;
  const [innerTab, setInnerTab] = useState<RomyInnerTab>("tim");
  const [texts, setTexts] = useState<RomyText[]>([]);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadTexts() {
    try {
      const d = await fetch(`${BASE}api/romy/texts`, { credentials: "include" }).then(r => r.json());
      setTexts(d.texts ?? []);
    } catch {}
  }

  useEffect(() => { loadTexts(); }, [BASE]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [texts, innerTab]);

  async function sendText(recipient: "tim" | "mikenzie" | "both") {
    setSending(true);
    setSendResult(null);
    try {
      const res = await fetch(`${BASE}api/romy/send-text`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient }),
      });
      const data = await res.json();
      if (data.sent?.length > 0) {
        setSendResult(`✓ Sent`);
        await loadTexts();
      } else {
        setSendResult(`⚠ ${data.errors?.join(", ") || "Unknown error"}`);
      }
    } catch {
      setSendResult("⚠ Failed");
    }
    setSending(false);
    setTimeout(() => setSendResult(null), 4000);
  }

  const INNER_TABS: { id: RomyInnerTab; label: string }[] = [
    { id: "tim", label: "Tim" },
    { id: "mikenzie", label: "Mikenzie" },
    { id: "group", label: "Group" },
    { id: "memory", label: "Memory" },
  ];

  // Filter texts per tab
  const tabTexts = texts.filter(t => {
    if (innerTab === "tim") return t.recipient === "tim";
    if (innerTab === "mikenzie") return t.recipient === "mikenzie";
    if (innerTab === "group") return t.recipient === "both";
    return false;
  });

  const sendRecipient = innerTab === "tim" ? "tim" : innerTab === "mikenzie" ? "mikenzie" : "both";

  return (
    <div className="max-w-2xl mx-auto">
      {/* Inner tab bar */}
      <div className="flex gap-1 bg-white/5 border border-white/8 rounded-2xl p-1 mb-5">
        {INNER_TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setInnerTab(t.id)}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all ${
              innerTab === t.id
                ? "bg-violet-600 text-white shadow-sm"
                : "text-gray-400 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Messages tabs */}
      {innerTab !== "memory" && (
        <div className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden flex flex-col" style={{ minHeight: "460px" }}>
          {/* Send button bar */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
            <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">
              {innerTab === "tim" ? "Messages · Tim" : innerTab === "mikenzie" ? "Messages · Mikenzie" : "Group Messages"}
            </p>
            <div className="flex items-center gap-2">
              {sendResult && (
                <span className={`text-xs ${sendResult.startsWith("✓") ? "text-green-400" : "text-amber-400"}`}>
                  {sendResult}
                </span>
              )}
              <button
                onClick={() => sendText(sendRecipient as "tim" | "mikenzie" | "both")}
                disabled={sending}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all disabled:opacity-40 bg-violet-600/15 hover:bg-violet-600/30 border-violet-500/25 text-violet-300"
              >
                {sending ? <span className="animate-pulse">Sending…</span> : "📱 Send from Romy"}
              </button>
            </div>
          </div>

          {/* Message thread */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ maxHeight: "520px" }}>
            {tabTexts.length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <p className="text-gray-600 text-sm">No messages yet.</p>
              </div>
            ) : (
              tabTexts.map(t => {
                const isInbound = t.direction === "inbound";
                return (
                  <div key={t.id} className={`flex gap-2 ${isInbound ? "justify-start" : "justify-end"}`}>
                    {isInbound && (
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-xs shrink-0 mt-1 font-bold text-white">
                        {t.recipient === "tim" ? "T" : "M"}
                      </div>
                    )}
                    <div className="max-w-[78%]">
                      <div className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isInbound
                          ? "bg-white/8 border border-white/10 text-gray-200 rounded-tl-sm"
                          : "bg-violet-600/30 border border-violet-500/20 text-violet-100 rounded-tr-sm"
                      }`}>
                        {t.content}
                      </div>
                      <p className={`text-xs text-gray-600 mt-1 ${isInbound ? "text-left" : "text-right"}`}>
                        {new Date(t.sentAt).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </p>
                    </div>
                    {!isInbound && (
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs shrink-0 mt-1">
                        🤖
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>
        </div>
      )}

      {/* Memory tab */}
      {innerTab === "memory" && <RomyMemory BASE={BASE} />}
    </div>
  );
}

// ── Romy Memory Panel ─────────────────────────────────────────────────────────

type RomyDocEntry = { id: number; slug: string; title: string; content: string; updatedAt: string };
type RomyReminderEntry = { id: number; owner: string; description: string; frequency: string | null; intervalMinutes: number | null; dayOfWeek: number | null; daysBefore: number; active: boolean; reminderTime?: string | null; isOneTime?: boolean; dueAt?: string | null };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function RomyMemory({ BASE }: { BASE: string }) {
  const [docs, setDocs] = useState<RomyDocEntry[]>([]);
  const [reminders, setReminders] = useState<RomyReminderEntry[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [newSlug, setNewSlug] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [tab, setTab] = useState<"docs" | "reminders" | "settings" | "brain">("docs");
  const [settingsValues, setSettingsValues] = useState<Record<string, string>>({});
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Brain tab
  type BrainData = {
    memories: { id: number; memoryType: string; category: string | null; subject: string | null; predicate: string | null; value: string | null; visibility: string; confidence: number; lifespan: string; source: string | null; patternStatus: string | null; updatedAt: string }[];
    people: { id: number; name: string; nickname: string | null; relationshipToHousehold: string | null; phone: string | null; notes: string | null; confidence: number; source: string | null; visibility: string; updatedAt: string }[];
    commitments: { id: number; description: string; owner: string | null; requestedBy: string | null; dueDate: string | null; dueTime: string | null; status: string; visibility: string; createdAt: string }[];
    routines: { id: number; routineName: string; participants: string | null; recurrence: string | null; expectedTime: string | null; confidence: number; confirmationStatus: string; updatedAt: string }[];
    audit: { id: number; action: string; memoryTable: string; memoryId: string; reason: string | null; source: string | null; createdAt: string }[];
  };
  const [brainData, setBrainData] = useState<BrainData | null>(null);
  const [brainLoading, setBrainLoading] = useState(false);
  const [brainSection, setBrainSection] = useState<"memories" | "people" | "commitments" | "routines" | "audit">("memories");

  async function loadDocs() {
    try {
      const d = await fetch(`${BASE}api/romy/docs`, { credentials: "include" }).then(r => r.json());
      setDocs(d.docs ?? []);
      if (!selectedSlug && d.docs?.length > 0) setSelectedSlug(d.docs[0].slug);
    } catch {}
  }

  async function loadReminders() {
    try {
      const d = await fetch(`${BASE}api/romy/reminders`, { credentials: "include" }).then(r => r.json());
      setReminders(d.reminders ?? []);
    } catch {}
  }

  async function loadSettings() {
    try {
      const d = await fetch(`${BASE}api/romy/settings`, { credentials: "include" }).then(r => r.json());
      setSettingsValues(d.settings ?? {});
    } catch {}
  }

  async function loadBrainData() {
    setBrainLoading(true);
    try {
      const d = await fetch(`${BASE}api/romy/memory/all`, { credentials: "include" }).then(r => r.json());
      setBrainData(d);
    } catch {}
    setBrainLoading(false);
  }

  async function deleteMemory(id: number) {
    await fetch(`${BASE}api/romy/memory/${id}`, { method: "DELETE", credentials: "include" });
    setBrainData(prev => prev ? { ...prev, memories: prev.memories.filter(m => m.id !== id) } : prev);
  }
  async function deletePerson(id: number) {
    await fetch(`${BASE}api/romy/people/${id}`, { method: "DELETE", credentials: "include" });
    setBrainData(prev => prev ? { ...prev, people: prev.people.filter(p => p.id !== id) } : prev);
  }
  async function updateCommitment(id: number, status: string) {
    await fetch(`${BASE}api/romy/commitments/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBrainData(prev => prev ? { ...prev, commitments: prev.commitments.map(c => c.id === id ? { ...c, status } : c) } : prev);
  }

  useEffect(() => { loadDocs(); loadReminders(); loadSettings(); }, [BASE]);
  useEffect(() => { if (tab === "brain" && !brainData) loadBrainData(); }, [tab]);

  const selectedDoc = docs.find(d => d.slug === selectedSlug);

  function startEdit() {
    setEditContent(selectedDoc?.content ?? "");
    setEditing(true);
  }

  async function saveEdit() {
    if (!selectedSlug) return;
    setSaving(true);
    try {
      await fetch(`${BASE}api/romy/docs/${selectedSlug}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editContent }),
      });
      await loadDocs();
      setEditing(false);
    } catch {}
    setSaving(false);
  }

  async function createDoc() {
    if (!newSlug.trim() || !newTitle.trim()) return;
    try {
      await fetch(`${BASE}api/romy/docs`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: newSlug.trim().toLowerCase().replace(/\s+/g, "-"), title: newTitle.trim() }),
      });
      setNewDocOpen(false); setNewSlug(""); setNewTitle("");
      await loadDocs();
    } catch {}
  }

  async function deleteReminder(id: number) {
    try {
      await fetch(`${BASE}api/romy/reminders/${id}`, { method: "DELETE", credentials: "include" });
      setReminders(prev => prev.filter(r => r.id !== id));
    } catch {}
  }

  return (
    <div className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
        <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Romy's Memory</p>
        <div className="flex gap-1">
          {(["docs", "reminders", "settings", "brain"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${tab === t ? "bg-violet-600/30 text-violet-300" : "text-gray-500 hover:text-gray-300"}`}>
              {t === "docs" ? "Docs" : t === "reminders" ? "Reminders" : t === "settings" ? "Settings" : "🧠 Brain"}
            </button>
          ))}
        </div>
      </div>

      {tab === "docs" && (
        <div className="flex min-h-[320px]">
          {/* Sidebar */}
          <div className="w-36 border-r border-white/8 flex flex-col shrink-0">
            {docs.map(d => (
              <button key={d.slug} onClick={() => { setSelectedSlug(d.slug); setEditing(false); }}
                className={`text-left px-3 py-2.5 text-xs transition-all border-b border-white/5 ${selectedSlug === d.slug ? "bg-violet-600/20 text-violet-300" : "text-gray-500 hover:text-gray-300 hover:bg-white/5"}`}>
                {d.title}
              </button>
            ))}
            <button onClick={() => setNewDocOpen(o => !o)}
              className="text-left px-3 py-2.5 text-xs text-gray-600 hover:text-gray-400 hover:bg-white/5 transition-all mt-auto border-t border-white/5">
              + New doc
            </button>
            {newDocOpen && (
              <div className="px-3 py-3 bg-white/3 border-t border-white/8 space-y-2">
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Title"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white placeholder:text-gray-600 focus:outline-none" />
                <input value={newSlug} onChange={e => setNewSlug(e.target.value)} placeholder="slug"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white placeholder:text-gray-600 focus:outline-none" />
                <button onClick={createDoc}
                  className="w-full bg-violet-600/30 hover:bg-violet-600/50 text-violet-300 text-xs rounded-lg py-1 transition-all">
                  Create
                </button>
              </div>
            )}
          </div>

          {/* Content area */}
          <div className="flex-1 flex flex-col min-w-0">
            {selectedDoc ? (
              <>
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8">
                  <span className="text-xs text-gray-500">
                    Updated {new Date(selectedDoc.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                  {editing ? (
                    <div className="flex gap-2">
                      <button onClick={() => setEditing(false)} className="text-xs text-gray-500 hover:text-gray-300 transition-all">Cancel</button>
                      <button onClick={saveEdit} disabled={saving}
                        className="text-xs bg-violet-600 hover:bg-violet-500 text-white px-3 py-1 rounded-lg transition-all disabled:opacity-40">
                        {saving ? "Saving…" : "Save"}
                      </button>
                    </div>
                  ) : (
                    <button onClick={startEdit} className="text-xs text-violet-400 hover:text-violet-300 transition-all">Edit</button>
                  )}
                </div>
                {editing ? (
                  <textarea
                    value={editContent}
                    onChange={e => setEditContent(e.target.value)}
                    className="flex-1 bg-transparent text-sm text-gray-300 font-mono px-4 py-3 resize-none focus:outline-none leading-relaxed"
                    style={{ minHeight: "260px" }}
                  />
                ) : (
                  <pre className="flex-1 px-4 py-3 text-sm text-gray-300 whitespace-pre-wrap leading-relaxed overflow-y-auto font-mono" style={{ maxHeight: "400px" }}>
                    {selectedDoc.content || <span className="text-gray-600 italic">Empty document</span>}
                  </pre>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">Select a doc</div>
            )}
          </div>
        </div>
      )}

      {tab === "reminders" && (
        <div className="p-5">
          {reminders.length === 0 ? (
            <p className="text-gray-600 text-sm text-center py-6">No reminders yet. Text Romy to set one.</p>
          ) : (
            <div className="space-y-2">
              {reminders.map(r => {
                // Build schedule label
                let schedLabel = "";
                if (r.intervalMinutes && r.intervalMinutes > 0) {
                  if (r.intervalMinutes < 60) {
                    schedLabel = `Every ${r.intervalMinutes} min`;
                  } else if (r.intervalMinutes % 60 === 0) {
                    const hrs = r.intervalMinutes / 60;
                    schedLabel = `Every ${hrs} hour${hrs > 1 ? "s" : ""}`;
                  } else {
                    schedLabel = `Every ${r.intervalMinutes} min`;
                  }
                } else if (r.isOneTime) {
                  schedLabel = r.dueAt
                    ? `One-time · ${new Date(r.dueAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
                    : "One-time";
                } else if (r.frequency === "weekly" && r.dayOfWeek != null) {
                  const timing = r.daysBefore === 1 ? "night before" : r.daysBefore === 0 ? "morning of" : `${r.daysBefore}d before`;
                  schedLabel = `Every ${DOW[r.dayOfWeek]} · ${timing}`;
                } else if (r.frequency === "daily") {
                  schedLabel = "Every day";
                } else if (r.frequency === "monthly") {
                  schedLabel = "Monthly";
                } else {
                  schedLabel = "Recurring";
                }
                if (r.reminderTime && !r.intervalMinutes) {
                  const [h, m] = r.reminderTime.split(":").map(Number);
                  const ampm = h >= 12 ? "pm" : "am";
                  const h12 = h % 12 === 0 ? 12 : h % 12;
                  schedLabel += ` at ${h12}:${String(m ?? 0).padStart(2, "0")}${ampm}`;
                }
                return (
                  <div key={r.id} className="flex items-center justify-between bg-white/3 border border-white/8 rounded-xl px-4 py-3">
                    <div>
                      <p className="text-sm text-gray-200">{r.description}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {schedLabel}{" · "}<span className="capitalize">{r.owner}</span>
                      </p>
                    </div>
                    <button onClick={() => deleteReminder(r.id)}
                      className="text-xs text-gray-600 hover:text-red-400 transition-all ml-4 shrink-0">
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "brain" && (
        <div className="p-4 space-y-4">
          {/* Sub-nav */}
          <div className="flex gap-1 flex-wrap">
            {(["memories", "people", "commitments", "routines", "audit"] as const).map(s => (
              <button key={s} onClick={() => setBrainSection(s)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all capitalize ${brainSection === s ? "bg-violet-600/30 text-violet-300" : "text-gray-500 hover:text-gray-300"}`}>
                {s === "memories" ? "🧠 Facts & Needs" : s === "people" ? "👤 People" : s === "commitments" ? "✅ Commitments" : s === "routines" ? "🔄 Routines" : "📋 Audit"}
              </button>
            ))}
            <button onClick={loadBrainData} className="ml-auto text-xs text-gray-600 hover:text-gray-400 transition-all px-2">↻ Refresh</button>
          </div>

          {brainLoading && <p className="text-xs text-gray-600 text-center py-8">Loading…</p>}

          {!brainLoading && brainData && brainSection === "memories" && (
            <div className="space-y-2">
              {brainData.memories.length === 0 && <p className="text-xs text-gray-600 text-center py-6">No memories yet. Romy learns from every text conversation.</p>}
              {brainData.memories.map(m => {
                const privacyColor = m.visibility === "shared" ? "text-gray-600" : m.visibility.includes("tim") ? "text-blue-500" : m.visibility.includes("kenzie") ? "text-pink-500" : "text-gray-600";
                const typeColor: Record<string, string> = {
                  household_fact: "text-amber-400", relationship_need: "text-rose-400", preference: "text-violet-400",
                  pattern: "text-cyan-400", working_context: "text-green-400", event: "text-gray-400", relationship_playbook: "text-purple-400"
                };
                return (
                  <div key={m.id} className="bg-white/3 border border-white/8 rounded-xl px-3 py-2.5 flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className={`text-xs font-medium ${typeColor[m.memoryType] ?? "text-gray-500"}`}>{m.memoryType.replace(/_/g, " ")}</span>
                        {m.category && <span className="text-xs text-gray-600">· {m.category}</span>}
                        <span className={`text-xs ml-auto ${privacyColor}`}>{m.visibility}</span>
                      </div>
                      <p className="text-xs text-gray-200 leading-relaxed">
                        {m.subject ? <span className="text-gray-400">{m.subject} → </span> : null}
                        {m.predicate ? <span className="text-gray-400">{m.predicate}: </span> : null}
                        {m.value}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-gray-600">{Math.round((m.confidence as unknown as number) * 100)}% confidence</span>
                        {m.source && <span className="text-xs text-gray-600">· from {m.source}</span>}
                        {m.patternStatus && <span className="text-xs text-cyan-600">· {m.patternStatus.replace(/_/g, " ")}</span>}
                      </div>
                    </div>
                    <button onClick={() => deleteMemory(m.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all shrink-0">✕</button>
                  </div>
                );
              })}
            </div>
          )}

          {!brainLoading && brainData && brainSection === "people" && (
            <div className="space-y-2">
              {brainData.people.length === 0 && <p className="text-xs text-gray-600 text-center py-6">No people yet. Romy learns about people mentioned in conversations.</p>}
              {brainData.people.map(p => (
                <div key={p.id} className="bg-white/3 border border-white/8 rounded-xl px-3 py-2.5 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-violet-600/20 border border-violet-500/20 flex items-center justify-center text-sm font-bold text-violet-300 shrink-0">
                    {p.name[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-medium">{p.name}{p.nickname ? ` (${p.nickname})` : ""}</p>
                    <div className="text-xs text-gray-400 space-y-0.5 mt-0.5">
                      {p.relationshipToHousehold && <p>{p.relationshipToHousehold}</p>}
                      {p.phone && <p>📞 {p.phone}</p>}
                      {p.notes && <p className="text-gray-500">{p.notes}</p>}
                    </div>
                    <p className="text-xs text-gray-600 mt-1">{Math.round((p.confidence as unknown as number) * 100)}% confidence · {p.visibility}</p>
                  </div>
                  <button onClick={() => deletePerson(p.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all shrink-0">✕</button>
                </div>
              ))}
            </div>
          )}

          {!brainLoading && brainData && brainSection === "commitments" && (
            <div className="space-y-2">
              {brainData.commitments.length === 0 && <p className="text-xs text-gray-600 text-center py-6">No commitments tracked yet.</p>}
              {brainData.commitments.map(c => {
                const statusColor: Record<string, string> = {
                  open: "text-amber-400 bg-amber-400/10 border-amber-400/20",
                  completed: "text-green-400 bg-green-400/10 border-green-400/20",
                  cancelled: "text-gray-500 bg-white/5 border-white/10",
                  missed: "text-red-400 bg-red-400/10 border-red-400/20",
                  waiting: "text-blue-400 bg-blue-400/10 border-blue-400/20",
                };
                return (
                  <div key={c.id} className="bg-white/3 border border-white/8 rounded-xl px-3 py-2.5">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-200">{c.description}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {c.owner && <span className="text-xs text-gray-500">owner: {c.owner}</span>}
                          {c.dueDate && <span className="text-xs text-gray-500">due {c.dueDate}{c.dueTime ? ` at ${c.dueTime}` : ""}</span>}
                          <span className={`text-xs px-1.5 py-0.5 rounded border font-medium ${statusColor[c.status] ?? "text-gray-400"}`}>{c.status}</span>
                        </div>
                      </div>
                      {c.status === "open" && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={() => updateCommitment(c.id, "completed")} className="text-xs px-2 py-0.5 rounded bg-green-600/20 text-green-400 hover:bg-green-600/40 border border-green-500/20 transition-all">Done</button>
                          <button onClick={() => updateCommitment(c.id, "cancelled")} className="text-xs text-gray-600 hover:text-red-400 transition-all px-1">✕</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!brainLoading && brainData && brainSection === "routines" && (
            <div className="space-y-2">
              {brainData.routines.length === 0 && <p className="text-xs text-gray-600 text-center py-6">No routines detected yet.</p>}
              {brainData.routines.map(r => (
                <div key={r.id} className="bg-white/3 border border-white/8 rounded-xl px-3 py-2.5 flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-200 font-medium">{r.routineName}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {r.recurrence && <span className="text-xs text-gray-500">{r.recurrence}</span>}
                      {r.expectedTime && <span className="text-xs text-gray-500">at {r.expectedTime}</span>}
                      {r.participants && <span className="text-xs text-gray-500">· {r.participants}</span>}
                      <span className={`text-xs ${r.confirmationStatus === "confirmed" ? "text-green-400" : "text-amber-400"}`}>
                        {r.confirmationStatus}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5">{Math.round((r.confidence as unknown as number) * 100)}% confidence</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!brainLoading && brainData && brainSection === "audit" && (
            <div className="space-y-1.5">
              {brainData.audit.length === 0 && <p className="text-xs text-gray-600 text-center py-6">No audit entries yet.</p>}
              {brainData.audit.map(a => (
                <div key={a.id} className="bg-white/3 border border-white/8 rounded-lg px-3 py-2 flex items-center gap-3">
                  <span className={`text-xs font-mono px-1.5 py-0.5 rounded border ${a.action === "create" ? "text-green-400 border-green-500/20 bg-green-400/10" : a.action === "update" ? "text-blue-400 border-blue-500/20 bg-blue-400/10" : "text-gray-400 border-white/10 bg-white/5"}`}>{a.action}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-400">{a.memoryTable} #{a.memoryId}{a.reason ? ` · ${a.reason}` : ""}</p>
                    <p className="text-xs text-gray-600">{new Date(a.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {a.source}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "settings" && (() => {
        const FIELDS: { key: string; label: string; placeholder: string; multiline?: boolean }[] = [
          { key: "location", label: "Location", placeholder: "e.g. Austin, TX" },
          { key: "timezone", label: "Time Zone", placeholder: "e.g. America/Chicago" },
          { key: "anniversary", label: "Anniversary Date", placeholder: "e.g. June 14, 2019" },
          { key: "household_members", label: "Household Members", placeholder: "e.g. Tim, Mikenzie, dog named Duke" },
          { key: "tim_schedule", label: "Tim's Schedule", placeholder: "e.g. Works M–F 9–5 from home" },
          { key: "mikenzie_schedule", label: "Mikenzie's Schedule", placeholder: "e.g. Stay-at-home, kids' activities Tue/Thu" },
          { key: "custom_context", label: "Additional Context", placeholder: "Anything else Romy should know about your household…", multiline: true },
        ];

        return (
          <div className="p-5 space-y-4">
            <p className="text-xs text-gray-600">These are injected into every Romy conversation so she always has context about your household.</p>
            {FIELDS.map(f => (
              <div key={f.key}>
                <label className="block text-xs text-gray-500 mb-1">{f.label}</label>
                {f.multiline ? (
                  <textarea
                    rows={3}
                    value={settingsValues[f.key] ?? ""}
                    onChange={e => setSettingsValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500/40 resize-none transition-colors"
                  />
                ) : (
                  <input
                    value={settingsValues[f.key] ?? ""}
                    onChange={e => setSettingsValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500/40 transition-colors"
                  />
                )}
              </div>
            ))}
            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={async () => {
                  setSettingsSaving(true);
                  try {
                    await fetch(`${BASE}api/romy/settings`, {
                      method: "PUT",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ settings: settingsValues }),
                    });
                    setSettingsSaved(true);
                    setTimeout(() => setSettingsSaved(false), 3000);
                  } catch {}
                  setSettingsSaving(false);
                }}
                disabled={settingsSaving}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40"
              >
                {settingsSaving ? "Saving…" : "Save Settings"}
              </button>
              {settingsSaved && <span className="text-xs text-green-400">✓ Saved — Romy will use these in all future conversations</span>}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function GoalsTab() {
  const [active, setActive] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(GOALS_STORAGE_KEY);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch { return new Set(); }
  });

  const [filter, setFilter] = useState<string | null>(null);

  function toggle(id: string) {
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify([...next]));
      return next;
    });
  }

  const catColorMap: Record<string, { pill: string; dot: string; border: string; glow: string }> = {
    orange: { pill: "bg-orange-500/15 text-orange-300 border-orange-500/25", dot: "bg-orange-400", border: "border-orange-500/30", glow: "ring-orange-500/20" },
    green:  { pill: "bg-green-500/15  text-green-300  border-green-500/25",  dot: "bg-green-400",  border: "border-green-500/30",  glow: "ring-green-500/20"  },
    yellow: { pill: "bg-yellow-500/15 text-yellow-300 border-yellow-500/25", dot: "bg-yellow-400", border: "border-yellow-500/30", glow: "ring-yellow-500/20" },
    purple: { pill: "bg-purple-500/15 text-purple-300 border-purple-500/25", dot: "bg-purple-400", border: "border-purple-500/30", glow: "ring-purple-500/20" },
    pink:   { pill: "bg-pink-500/15   text-pink-300   border-pink-500/25",   dot: "bg-pink-400",   border: "border-pink-500/30",   glow: "ring-pink-500/20"   },
  };

  const whoLabel: Record<Goal["who"], string> = { both: "Both", tim: "Tim", mikenzie: "Mikenzie" };
  const whoStyle: Record<Goal["who"], string> = {
    both:     "bg-white/8 text-gray-400 border-white/10",
    tim:      "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    mikenzie: "bg-pink-500/10 text-pink-400 border-pink-500/20",
  };

  const visibleGoals = filter ? ALL_GOALS.filter((g) => g.category === filter) : ALL_GOALS;
  const activeCount = ALL_GOALS.filter((g) => active.has(g.id)).length;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white mb-1">Marriage Goals</h2>
          <p className="text-gray-500 text-sm">What we're working on to build a better sex life and closer connection.</p>
        </div>
        {activeCount > 0 && (
          <div className="shrink-0 text-xs px-3 py-1.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/25 font-medium">
            {activeCount} actively working on
          </div>
        )}
      </div>

      {/* Category filter pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilter(null)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
            filter === null ? "bg-white/15 text-white border-white/20" : "bg-white/5 text-gray-400 border-white/8 hover:text-white"
          }`}
        >
          All ({ALL_GOALS.length})
        </button>
        {GOAL_CATEGORIES.map((cat) => {
          const c = catColorMap[cat.color];
          const count = ALL_GOALS.filter((g) => g.category === cat.id).length;
          return (
            <button
              key={cat.id}
              onClick={() => setFilter(filter === cat.id ? null : cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                filter === cat.id ? c.pill : "bg-white/5 text-gray-400 border-white/8 hover:text-white"
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Goal cards */}
      <div className="space-y-3">
        {visibleGoals.map((goal) => {
          const cat = GOAL_CATEGORIES.find((c) => c.id === goal.category)!;
          const c = catColorMap[cat.color];
          const isActive = active.has(goal.id);
          return (
            <div
              key={goal.id}
              className={`bg-[#13182a] border rounded-2xl p-5 transition-all ${
                isActive ? `border-white/15 ring-1 ${c.glow}` : "border-white/8"
              }`}
            >
              <div className="flex items-start gap-4">
                {/* Active toggle */}
                <button
                  onClick={() => toggle(goal.id)}
                  className={`mt-0.5 w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center transition-all ${
                    isActive
                      ? `${c.dot} border-transparent`
                      : "border-white/20 hover:border-white/40"
                  }`}
                >
                  {isActive && <span className="text-white text-[10px] font-bold">✓</span>}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className="text-base">{goal.icon}</span>
                    <span className={`font-semibold text-sm ${isActive ? "text-white" : "text-gray-300"}`}>
                      {goal.title}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${c.pill}`}>
                      {cat.label}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${whoStyle[goal.who]}`}>
                      {whoLabel[goal.who]}
                    </span>
                  </div>
                  <p className="text-gray-500 text-sm leading-relaxed">{goal.why}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {visibleGoals.length === 0 && (
        <div className="text-center py-12 text-gray-600 text-sm">No goals in this category.</div>
      )}
    </div>
  );
}

// ─── Share link helpers ────────────────────────────────────────────────────────

type AppTab = "tracker" | "mtracker" | "emotions" | "ideas" | "stories" | "videos" | "experiences" | "hotthoughts" | "photos" | "goals" | "romy";
const VALID_TABS: AppTab[] = ["tracker","mtracker","emotions","ideas","stories","videos","experiences","hotthoughts","photos","goals","romy"];

function buildShareUrl(tab: AppTab, itemId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  url.searchParams.set("item", itemId);
  return url.toString();
}

function CopyLinkButton({ tab, itemId }: { tab: AppTab; itemId: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(buildShareUrl(tab, itemId)).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <button onClick={copy}
      className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${copied ? "bg-green-500/20 text-green-300 border-green-500/40" : "text-gray-400 hover:text-purple-300 bg-white/5 hover:bg-white/10 border-white/10"}`}>
      {copied ? "✓ Copied!" : "🔗 Share"}
    </button>
  );
}

// ─── Main Home Component ──────────────────────────────────────────────────────

function getInitialTab(): AppTab {
  const p = new URLSearchParams(window.location.search).get("tab");
  return VALID_TABS.includes(p as AppTab) ? (p as AppTab) : "romy";
}
function getInitialItemId(): string | undefined {
  return new URLSearchParams(window.location.search).get("item") ?? undefined;
}

export default function Home() {
  const { isLoading: authLoading, isAuthenticated, sendOtp, verifyOtp, logout } = useAuth();
  const [tab, setTab] = useState<AppTab>(getInitialTab);
  const [deepLinkItemId] = useState<string | undefined>(getInitialItemId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [trackerMenuOpen, setTrackerMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const trackerMenuRef = useRef<HTMLDivElement>(null);
  // Derive owner from active tab
  const trackerOwner = tab === "mtracker" ? "mikenzie" : "tim";

  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [categories, setCategories] = useState<IdeaCategory[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [romyTimSending, setRomyTimSending] = useState(false);
  const [romyTimResult, setRomyTimResult] = useState<string | null>(null);
  const [showIdeaPicker, setShowIdeaPicker] = useState(false);
  const [pickedIdea, setPickedIdea] = useState<Idea | null>(null);
  const [periodLogs, setPeriodLogs] = useState<PeriodLog[]>([]);
  const [showPeriodModal, setShowPeriodModal] = useState(false);

  const BASE_URL = import.meta.env.BASE_URL;

  // Initial load — Tim's entries + shared data
  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getEntries("tim"),
      api.getIdeas(),
      api.getCategories(),
      fetch(`${BASE_URL}api/period-logs`, { credentials: "include" }).then((r) => r.ok ? r.json() : { logs: [] }),
    ])
      .then(([loadedEntries, loadedIdeas, loadedCats, periodData]) => {
        setEntries(loadedEntries);
        setHistory(calculateHistory(loadedEntries));
        setIdeas(loadedIdeas);
        setCategories(loadedCats);
        setPeriodLogs((periodData.logs as PeriodLog[]).sort((a, b) => a.date.localeCompare(b.date)));
      })
      .finally(() => setDataLoading(false));
  }, [isAuthenticated, BASE_URL]);

  // Reload entries when switching between Tim's and Mikenzie's tracker
  const trackerOwnerRef = useRef(trackerOwner);
  useEffect(() => {
    if (!isAuthenticated) return;
    if (tab !== "tracker" && tab !== "mtracker") return;
    if (trackerOwnerRef.current === trackerOwner) return;
    trackerOwnerRef.current = trackerOwner;
    setDataLoading(true);
    api.getEntries(trackerOwner)
      .then((loaded) => {
        setEntries(loaded);
        setHistory(calculateHistory(loaded));
      })
      .finally(() => setDataLoading(false));
  }, [tab, trackerOwner, isAuthenticated]);

  const refreshIdeas = useCallback(async () => {
    if (tab === "tracker" || tab === "mtracker") {
      const [loadedIdeas, loadedCats] = await Promise.all([api.getIdeas(), api.getCategories()]);
      setIdeas(loadedIdeas);
      setCategories(loadedCats);
    }
  }, [tab]);

  useEffect(() => {
    if ((tab === "tracker" || tab === "mtracker") && isAuthenticated) refreshIdeas();
  }, [tab, isAuthenticated, refreshIdeas]);

  const addEntry = async (type: EventType) => {
    const def = EVENT_TYPES[type];
    const entry: LogEntry = {
      id: generateId(),
      date: selectedDate,
      eventType: type,
      label: def.label,
      value: def.value,
      note: noteInput.trim() || undefined,
      ideaId: pickedIdea?.id ?? null,
    };
    const saved = await api.createEntry(entry, trackerOwner);
    const next = [...entries, saved];
    setEntries(next);
    setHistory(calculateHistory(next));
    setNoteInput("");
    if (pickedIdea) {
      const usedAt = new Date(selectedDate + "T12:00:00").getTime();
      setIdeas((prev) => prev.map((i) => (i.id === pickedIdea.id ? { ...i, usedAt } : i)));
      setPickedIdea(null);
    }
  };

  const deleteEntry = async (id: string) => {
    await api.deleteEntry(id);
    const next = entries.filter((e) => e.id !== id);
    setEntries(next);
    setHistory(calculateHistory(next));
  };

  const saveEdit = async (updated: LogEntry) => {
    const saved = await api.updateEntry(updated);
    const next = entries.map((e) => (e.id === saved.id ? saved : e));
    setEntries(next);
    setHistory(calculateHistory(next));
    setEditingEntry(null);
  };

  const resetAll = async () => {
    await Promise.all(entries.map((e) => api.deleteEntry(e.id)));
    setEntries([]);
    setHistory(calculateHistory([]));
    setConfirmReset(false);
  };

  const pickIdea = (idea: Idea) => {
    setPickedIdea(idea);
    setShowIdeaPicker(false);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0d1117] flex items-center justify-center">
        <div className="text-gray-500 text-sm">Loading…</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen sendOtp={sendOtp} verifyOtp={verifyOtp} />;
  }

  const today = todayString();
  const currentLevel = history.find((r) => r.date === today)?.level ?? 50;
  const selectedRecord = history.find((r) => r.date === selectedDate);
  const selectedEntries = entries.filter((e) => e.date === selectedDate);
  const chartData = history.map((r) => ({ date: r.date, level: r.level }));
  const homeCatMap = Object.fromEntries(categories.map((c, i) => [c.id, { ...c, colorIdx: i }]));

  return (
    <div className="min-h-screen bg-[#0d1117] text-white">
      {editingEntry && (
        <EditModal
          entry={editingEntry}
          ideas={ideas}
          onSave={saveEdit}
          onClose={() => setEditingEntry(null)}
        />
      )}
      {showIdeaPicker && (
        <IdeasPickerModal
          ideas={ideas}
          onSelect={pickIdea}
          onClose={() => setShowIdeaPicker(false)}
        />
      )}

      {showPeriodModal && <PeriodModal logs={periodLogs} onLogsChange={setPeriodLogs} onClose={() => setShowPeriodModal(false)} />}

      <div className="max-w-5xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">
              Fulfillment Tank
            </h1>
            <p className="text-gray-500 text-sm mt-1">Track your intimacy &amp; connection over time</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Period badge */}
            {(() => {
              const pred = predictNextPeriod(periodLogs);
              if (!pred) return (
                <button
                  onClick={() => setShowPeriodModal(true)}
                  className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-pink-300 border border-white/10 hover:border-pink-500/30 px-3 py-1.5 rounded-lg transition-all"
                >
                  🩸 Period
                </button>
              );
              const urgent = pred.daysUntil >= 0 && pred.daysUntil <= 3;
              const overdue = pred.daysUntil < 0;
              return (
                <button
                  onClick={() => setShowPeriodModal(true)}
                  className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all ${
                    overdue ? "text-red-300 border-red-500/40 bg-red-500/10 hover:bg-red-500/20" :
                    urgent ? "text-orange-300 border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20" :
                    "text-pink-300 border-pink-500/20 bg-pink-500/5 hover:bg-pink-500/10"
                  }`}
                >
                  🩸 {overdue ? `${Math.abs(pred.daysUntil)}d ago` : pred.daysUntil === 0 ? "Today" : `${pred.daysUntil}d`}
                </button>
              );
            })()}
            {tab === "tracker" && (
              <button
                onClick={() => setConfirmReset(true)}
                className="text-xs text-gray-500 hover:text-red-400 border border-white/10 hover:border-red-500/30 px-3 py-1.5 rounded-lg transition-all"
              >
                Reset All
              </button>
            )}
            <button
              onClick={logout}
              className="text-xs text-gray-500 hover:text-white border border-white/10 hover:border-white/20 px-3 py-1.5 rounded-lg transition-all"
            >
              Log out
            </button>
          </div>
        </div>

        {/* Nav */}
        <div className="flex items-center gap-2 mb-8 flex-wrap">

          {/* Romy — standalone primary tab */}
          <button
            onClick={() => setTab("romy")}
            className={`px-5 py-2 rounded-xl text-sm font-medium transition-all border ${
              tab === "romy"
                ? "bg-violet-600 text-white border-violet-500 shadow-sm"
                : "bg-white/5 border-white/8 text-gray-400 hover:text-white"
            }`}
          >
            🤖 Romy
          </button>

          {/* Trackers dropdown */}
          <div className="relative" ref={trackerMenuRef}>
            <button
              onClick={() => { setTrackerMenuOpen((o) => !o); setMenuOpen(false); }}
              className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-medium transition-all border ${
                tab === "tracker" || tab === "mtracker" || tab === "emotions"
                  ? "bg-purple-600 text-white border-purple-500 shadow-sm"
                  : "bg-white/5 border-white/8 text-gray-400 hover:text-white"
              }`}
            >
              {tab === "tracker" ? "📊 Tim's Tracker"
                : tab === "mtracker" ? "📊 Mikenzie's"
                : tab === "emotions" ? "💭 Emotions"
                : "📊 Trackers"}
              <svg className={`w-3.5 h-3.5 transition-transform ${trackerMenuOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {trackerMenuOpen && (
              <div
                className="absolute left-0 top-full mt-2 w-52 bg-[#13182a] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
                onMouseLeave={() => setTrackerMenuOpen(false)}
              >
                {([
                  { id: "tracker", label: "📊 Tim's Tracker" },
                  { id: "mtracker", label: "📊 Mikenzie's Tracker" },
                  { id: "emotions", label: "💭 Emotions" },
                ] as const).map(({ id, label }) => (
                  <button
                    key={id}
                    onClick={() => { setTab(id); setTrackerMenuOpen(false); }}
                    className={`w-full text-left px-4 py-3 text-sm transition-all flex items-center gap-2.5 ${
                      tab === id ? "bg-purple-600/20 text-purple-300" : "text-gray-400 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* More dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => { setMenuOpen((o) => !o); setTrackerMenuOpen(false); }}
              className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-medium transition-all border ${
                !["tracker","mtracker","emotions","romy"].includes(tab)
                  ? "bg-purple-600 text-white border-purple-500 shadow-sm"
                  : "bg-white/5 border-white/8 text-gray-400 hover:text-white"
              }`}
            >
              {tab === "ideas" ? "💡 Ideas Bank"
                : tab === "stories" ? "📖 Stories"
                : tab === "videos" ? "🎬 Videos"
                : tab === "experiences" ? "✨ Experiences"
                : tab === "hotthoughts" ? "🔥 Hot Thoughts"
                : tab === "photos" ? "📷 Photos"
                : tab === "goals" ? "🎯 Goals"
                : "✦ More"
              }
              <svg className={`w-3.5 h-3.5 transition-transform ${menuOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {menuOpen && (
              <div
                className="absolute left-0 top-full mt-2 w-52 bg-[#13182a] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
                onMouseLeave={() => setMenuOpen(false)}
              >
                {(["goals", "ideas", "stories", "videos", "experiences", "hotthoughts", "photos"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => { setTab(t); setMenuOpen(false); }}
                    className={`w-full text-left px-4 py-3 text-sm transition-all flex items-center gap-2.5 ${
                      tab === t ? "bg-purple-600/20 text-purple-300" : "text-gray-400 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {t === "goals" ? "🎯 Goals"
                      : t === "ideas" ? "💡 Ideas Bank"
                      : t === "stories" ? "📖 Stories"
                      : t === "videos" ? "🎬 Videos"
                      : t === "experiences" ? "✨ Experiences"
                      : t === "hotthoughts" ? "🔥 Hot Thoughts"
                      : "📷 Photos"}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── MIKENZIE'S TRACKER ── */}
        {tab === "mtracker" && <MikenzieTracker />}

        {/* ── EMOTIONS TRACKER ── */}
        {tab === "emotions" && <EmotionsTracker />}

        {/* ── TIM'S TRACKER ── */}
        {tab === "tracker" && (
          dataLoading ? (
            <div className="text-center py-20 text-gray-500 text-sm">Loading your data…</div>
          ) : (
            <>
              {confirmReset && (
                <div className="mb-6 bg-red-900/20 border border-red-500/30 rounded-2xl p-4 flex items-center justify-between">
                  <p className="text-red-300 text-sm">This will delete all your data. Are you sure?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmReset(false)}
                      className="text-xs px-3 py-1.5 border border-white/10 rounded-lg hover:border-white/20 text-gray-400"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={resetAll}
                      className="text-xs px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg"
                    >
                      Delete Everything
                    </button>
                  </div>
                </div>
              )}

              {/* Romy text button */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      setRomyTimSending(true);
                      setRomyTimResult(null);
                      try {
                        const res = await fetch(`${BASE_URL}api/romy/send-text`, {
                          method: "POST",
                          credentials: "include",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ recipient: "tim" }),
                        });
                        const data = await res.json();
                        setRomyTimResult(data.sent?.length > 0 ? "✓ Text sent to Tim" : `⚠ ${data.errors?.join(", ") || "Failed"}`);
                      } catch {
                        setRomyTimResult("⚠ Failed to send");
                      }
                      setRomyTimSending(false);
                      setTimeout(() => setRomyTimResult(null), 5000);
                    }}
                    disabled={romyTimSending}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all disabled:opacity-40 bg-violet-600/15 hover:bg-violet-600/30 border-violet-500/25 text-violet-300"
                  >
                    {romyTimSending ? <span className="animate-pulse">Sending…</span> : <>🤖 Text Tim from Romy</>}
                  </button>
                  {romyTimResult && (
                    <span className={`text-xs ${romyTimResult.startsWith("✓") ? "text-green-400" : "text-amber-400"}`}>
                      {romyTimResult}
                    </span>
                  )}
                </div>
              </div>

              {/* Tank + Chart */}
              <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 mb-8">
                <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6 flex flex-col items-center gap-2">
                  <p className="text-xs text-gray-500 uppercase tracking-widest mb-2">Today's Level</p>
                  <TankVisual level={currentLevel} />
                  <p className="text-xs text-gray-500 mt-2">−{DECAY_PER_DAY}/day decay</p>
                </div>

                <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
                  <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">Tank History</p>
                  {chartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis
                          dataKey="date"
                          tickFormatter={formatShort}
                          tick={{ fill: "#6b7280", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: "#6b7280", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <ReferenceLine y={80} stroke="#22d3ee22" strokeDasharray="4 4" />
                        <ReferenceLine y={50} stroke="#a855f722" strokeDasharray="4 4" />
                        <ReferenceLine y={20} stroke="#ef444422" strokeDasharray="4 4" />
                        <Line
                          type="monotone"
                          dataKey="level"
                          stroke="url(#tankGradient)"
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 5, fill: "#a855f7" }}
                        />
                        <defs>
                          <linearGradient id="tankGradient" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#a855f7" />
                            <stop offset="100%" stopColor="#22d3ee" />
                          </linearGradient>
                        </defs>
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-48 flex items-center justify-center text-gray-600 text-sm">
                      No data yet — log an event to see your chart
                    </div>
                  )}
                </div>
              </div>

              {/* Log + Selected Day */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                {/* Log Panel */}
                <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
                  <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">Log an Event</p>

                  <div className="mb-4">
                    <label className="text-xs text-gray-500 block mb-1">Select Date</label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      max={today}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors [color-scheme:dark]"
                    />
                  </div>

                  {/* Idea */}
                  <div className="mb-3">
                    <label className="text-xs text-gray-500 block mb-1.5">Idea (optional)</label>
                    {pickedIdea ? (
                      <div className="flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl px-3 py-2.5">
                        <span className="text-sm text-cyan-300 font-medium flex-1 min-w-0 truncate">💡 {pickedIdea.title}</span>
                        <button
                          onClick={() => setPickedIdea(null)}
                          className="text-gray-500 hover:text-red-400 text-xs shrink-0 transition-colors px-1"
                        >✕</button>
                      </div>
                    ) : (
                      <button
                        onClick={() => ideas.length > 0 && setShowIdeaPicker(true)}
                        className={`w-full text-left text-sm border border-dashed rounded-xl px-3 py-2.5 transition-all ${
                          ideas.length > 0
                            ? "text-gray-400 border-white/15 hover:border-cyan-500/40 hover:text-cyan-400"
                            : "text-gray-600 border-white/8 cursor-default"
                        }`}
                      >
                        {ideas.length > 0 ? "💡 Pick from Ideas Bank…" : "No ideas yet — add some in Ideas Bank"}
                      </button>
                    )}
                  </div>

                  {/* Note */}
                  <div className="mb-4">
                    <label className="text-xs text-gray-500 block mb-1.5">Note (optional)</label>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add a note..."
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    {(Object.entries(EVENT_TYPES) as [EventType, (typeof EVENT_TYPES)[EventType]][]).map(
                      ([key, def]) => (
                        <button
                          key={key}
                          onClick={() => addEntry(key)}
                          className="flex items-start justify-between px-4 py-3 rounded-xl border border-white/8 bg-white/3 hover:bg-white/8 hover:border-white/15 transition-all text-left group"
                        >
                          <div className="flex-1 min-w-0 pr-2">
                            <p className="text-sm text-gray-200 group-hover:text-white transition-colors font-medium leading-snug">
                              {def.label}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5 leading-snug">{def.description}</p>
                          </div>
                          <span className="text-sm font-bold shrink-0 mt-0.5" style={{ color: def.color }}>
                            {def.value > 0 ? "+" : ""}{def.value}
                          </span>
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {/* Selected Day Panel */}
                <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
                  <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">
                    {formatDate(selectedDate)}
                  </p>
                  {selectedRecord ? (
                    <div className="mb-4 flex items-center gap-3">
                      <span className="text-2xl font-bold text-white">{selectedRecord.level}</span>
                      <span
                        className={`text-sm font-medium ${
                          selectedRecord.level >= 80
                            ? "text-cyan-400"
                            : selectedRecord.level >= 50
                              ? "text-purple-400"
                              : selectedRecord.level >= 20
                                ? "text-indigo-400"
                                : "text-red-400"
                        }`}
                      >
                        {selectedRecord.status}
                      </span>
                      {selectedRecord.totalAdded !== 0 && (
                        <span className={`text-xs ${selectedRecord.totalAdded > 0 ? "text-green-400" : "text-red-400"}`}>
                          {selectedRecord.totalAdded > 0 ? "+" : ""}
                          {selectedRecord.totalAdded} that day
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-600 mb-4">No data for this date yet</p>
                  )}

                  {selectedEntries.length === 0 ? (
                    <p className="text-sm text-gray-600 italic">No events logged for this date</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {selectedEntries.map((entry) => {
                        const def = EVENT_TYPES[entry.eventType];
                        const linkedIdea = entry.ideaId ? ideas.find((i) => i.id === entry.ideaId) : null;
                        return (
                          <div
                            key={entry.id}
                            className="flex items-start justify-between bg-white/3 border border-white/8 rounded-xl px-4 py-3 gap-2"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold" style={{ color: def?.color ?? "#6b7280" }}>
                                  {(def?.value ?? 0) > 0 ? "+" : ""}{def?.value ?? 0}
                                </span>
                                <span className="text-sm text-gray-300 truncate">{entry.label}</span>
                              </div>
                              {linkedIdea && (
                                <div className="mt-1.5 flex items-center gap-1 bg-cyan-500/8 border border-cyan-500/20 rounded-lg px-2.5 py-1 w-fit max-w-full">
                                  <span className="text-xs text-cyan-400 truncate">💡 {linkedIdea.title}</span>
                                </div>
                              )}
                              {entry.note && (
                                <p className="text-xs text-gray-500 mt-0.5 truncate">{entry.note}</p>
                              )}
                            </div>
                            <div className="flex gap-1 shrink-0">
                              <button
                                onClick={() => setEditingEntry(entry)}
                                className="text-xs text-gray-500 hover:text-cyan-400 px-2 py-1 rounded-lg hover:bg-cyan-400/10 transition-all"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => deleteEntry(entry.id)}
                                className="text-xs text-gray-500 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-400/10 transition-all"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* History Table */}
              <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
                <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">
                  Full History ({history.length} days)
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left border-b border-white/8">
                        <th className="pb-3 text-xs text-gray-500 font-medium">Date</th>
                        <th className="pb-3 text-xs text-gray-500 font-medium">Events</th>
                        <th className="pb-3 text-xs text-gray-500 font-medium text-right">Added</th>
                        <th className="pb-3 text-xs text-gray-500 font-medium text-right">Level</th>
                        <th className="pb-3 text-xs text-gray-500 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...history].reverse().map((record) => {
                        const isToday = record.date === today;
                        return (
                          <tr
                            key={record.date}
                            onClick={() => setSelectedDate(record.date)}
                            className={`border-b border-white/5 cursor-pointer transition-colors hover:bg-white/3 ${
                              record.date === selectedDate ? "bg-purple-500/10" : ""
                            } ${isToday ? "font-medium" : ""}`}
                          >
                            <td className="py-2.5 pr-4">
                              <span className={isToday ? "text-cyan-400" : "text-gray-300"}>
                                {formatShort(record.date)}
                                {isToday && <span className="ml-1.5 text-xs text-cyan-500/70">today</span>}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4">
                              {record.entries.length === 0 ? (
                                <span className="text-gray-600 text-xs">—</span>
                              ) : (
                                <div className="flex flex-col gap-1">
                                  <div className="flex flex-wrap gap-1">
                                    {record.entries.map((e) => (
                                      <span
                                        key={e.id}
                                        className="text-xs px-1.5 py-0.5 rounded bg-white/5"
                                        style={{ color: EVENT_TYPES[e.eventType]?.color ?? "#6b7280" }}
                                      >
                                        {EVENT_TYPES[e.eventType]?.short ?? e.eventType}
                                      </span>
                                    ))}
                                  </div>
                                  {(() => {
                                    const seen = new Set<string>();
                                    const cats = record.entries
                                      .filter((e) => e.ideaId)
                                      .map((e) => {
                                        const idea = ideas.find((i) => i.id === e.ideaId);
                                        return idea?.categoryId ? homeCatMap[idea.categoryId] : null;
                                      })
                                      .filter((c): c is NonNullable<typeof c> => !!c && !seen.has(c.id) && !!seen.add(c.id));
                                    if (cats.length === 0) return null;
                                    return (
                                      <div className="flex flex-wrap gap-1">
                                        {cats.map((cat) => {
                                          const color = getCatColor(cat.colorIdx);
                                          return (
                                            <span
                                              key={cat.id}
                                              className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-md border ${color.bg} ${color.border} ${color.text}`}
                                            >
                                              <span className={`w-1 h-1 rounded-full ${color.dot}`} />
                                              {cat.name}
                                            </span>
                                          );
                                        })}
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pr-4 text-right">
                              {record.totalAdded !== 0 ? (
                                <span className={record.totalAdded > 0 ? "text-green-400" : "text-red-400"}>
                                  {record.totalAdded > 0 ? "+" : ""}{record.totalAdded}
                                </span>
                              ) : (
                                <span className="text-gray-600">—</span>
                              )}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-bold">{record.level}</td>
                            <td className="py-2.5 text-right">
                              <span
                                className={`text-xs ${
                                  record.status === "Fulfilled"
                                    ? "text-cyan-400"
                                    : record.status === "Stable"
                                      ? "text-purple-400"
                                      : record.status === "Low"
                                        ? "text-indigo-400"
                                        : "text-red-400"
                                }`}
                              >
                                {record.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )
        )}

        {/* ── IDEAS BANK TAB ── */}
        {tab === "ideas" && <IdeasBankTab entries={entries} />}
        {tab === "stories" && <StoriesTab initialItemId={deepLinkItemId} />}
        {tab === "videos" && <VideosTab initialItemId={deepLinkItemId} />}
        {tab === "goals" && <GoalsTab />}
        {tab === "experiences" && <ExperiencesTab />}
        {tab === "hotthoughts" && <HotThoughtsTab />}
        {tab === "photos" && <PhotosTab initialItemId={deepLinkItemId} />}
        {tab === "romy" && <RomyTab />}
      </div>
    </div>
  );
}
