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
  async getEntries(): Promise<LogEntry[]> {
    const res = await fetch("/api/entries", { credentials: "include" });
    if (!res.ok) throw new Error("Failed to load entries");
    const data = await res.json();
    return data.entries;
  },
  async createEntry(entry: LogEntry): Promise<LogEntry> {
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(entry),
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

function LoginScreen({ login }: { login: (passphrase: string) => Promise<boolean> }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setLoading(true);
    setError(false);
    const ok = await login(value.trim());
    if (!ok) {
      setError(true);
      setValue("");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex flex-col items-center justify-center px-4">
      <div className="text-center max-w-sm w-full">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent mb-3">
          Fulfillment Tank
        </h1>
        <p className="text-gray-500 text-sm mb-8">
          Enter your passphrase to continue.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="password"
            value={value}
            onChange={(e) => { setValue(e.target.value); setError(false); }}
            placeholder="Passphrase…"
            autoFocus
            className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3 text-white text-center text-lg focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
          />
          {error && (
            <p className="text-red-400 text-sm">Incorrect passphrase — try again.</p>
          )}
          <button
            type="submit"
            disabled={loading || !value.trim()}
            className="px-8 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-2xl font-medium transition-colors shadow-lg shadow-purple-900/30"
          >
            {loading ? "Checking…" : "Unlock"}
          </button>
        </form>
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

// ─── Meditation Tab ───────────────────────────────────────────────────────────

function fmt(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ── Meditation sound synthesis ────────────────────────────────────────────────
let _medAudioCtx: AudioContext | null = null;
function getMedAudioCtx(): AudioContext {
  if (!_medAudioCtx || _medAudioCtx.state === "closed") _medAudioCtx = new AudioContext();
  if (_medAudioCtx.state === "suspended") _medAudioCtx.resume();
  return _medAudioCtx;
}

// Custom sound URLs — set by MeditationTab on load
const _customSounds: Record<"begin" | "stage_switch" | "end", string | null> = {
  begin: null, stage_switch: null, end: null,
};

function playCustomOrSynth(type: "begin" | "stage_switch" | "end", synth: () => void) {
  const url = _customSounds[type];
  if (url) {
    try { const a = new Audio(url); a.volume = 0.7; a.play().catch(() => synth()); }
    catch { synth(); }
  } else {
    synth();
  }
}

function synthGong() {
  try {
    const ctx = getMedAudioCtx();
    const now = ctx.currentTime;
    [196, 294, 392, 490, 588].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.value = freq;
      const vol = i === 0 ? 0.45 : 0.22 / (i + 1);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.5);
      osc.start(now); osc.stop(now + 4.5);
    });
  } catch { /* ignore */ }
}

function synthWaterDrop() {
  try {
    const ctx = getMedAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.18);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.start(now); osc.stop(now + 0.24);
  } catch { /* ignore */ }
}

function playMeditationGong(type: "begin" | "end" = "begin") {
  playCustomOrSynth(type, synthGong);
}
function playMeditationWaterDrop() {
  playCustomOrSynth("stage_switch", synthWaterDrop);
}

function MeditationTab() {
  const BASE = import.meta.env.BASE_URL;

  // ── data ──────────────────────────────────────────────────────────────────
  const [stages, setStages] = useState<MeditationStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"timer" | "settings">("timer");

  // ── custom sounds ─────────────────────────────────────────────────────────
  type SoundType = "begin" | "stage_switch" | "end";
  type SoundRow = { soundType: SoundType; objectPath: string; originalName: string };
  const [customSounds, setCustomSounds] = useState<Record<SoundType, SoundRow | null>>({ begin: null, stage_switch: null, end: null });
  const [soundUploading, setSoundUploading] = useState<SoundType | null>(null);

  // ── settings form ─────────────────────────────────────────────────────────
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fPrompt, setFPrompt] = useState("");
  const [fMins, setFMins] = useState(5);
  const [fSecs, setFSecs] = useState(0);
  const [fStageType, setFStageType] = useState<"standard" | "content">("standard");
  const [fContentTypes, setFContentTypes] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // ── timer state ───────────────────────────────────────────────────────────
  type TimerStatus = "idle" | "running" | "paused" | "done";
  const [status, setStatus] = useState<TimerStatus>("idle");
  const [stageIdx, setStageIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── content stage state ───────────────────────────────────────────────────
  type ContentItem = { type: "hotthought" | "story" | "video" | "photo"; item: any };
  const [contentPool, setContentPool] = useState<ContentItem[]>([]);
  const [currentContent, setCurrentContent] = useState<ContentItem | null>(null);
  const [contentHistory, setContentHistory] = useState<ContentItem[]>([]);
  const pickedForStageRef = useRef<string | null>(null);
  const shuffleQueueRef = useRef<ContentItem[]>([]);
  const shuffleQueueTypesRef = useRef<string>("");
  const contentVideoRef = useRef<HTMLVideoElement>(null);

  const load = useCallback(async () => {
    const [stagesRes, soundsRes] = await Promise.all([
      fetch(`${BASE}api/meditation-stages`, { credentials: "include" }),
      fetch(`${BASE}api/meditation-sounds`, { credentials: "include" }),
    ]);
    if (stagesRes.ok) {
      const { stages: s } = await stagesRes.json();
      setStages(s.sort((a: MeditationStage, b: MeditationStage) => a.sortOrder - b.sortOrder));
    }
    if (soundsRes.ok) {
      const { sounds } = await soundsRes.json();
      const map: Record<SoundType, SoundRow | null> = { begin: null, stage_switch: null, end: null };
      for (const s of sounds) map[s.soundType as SoundType] = s;
      setCustomSounds(map);
      _customSounds.begin = map.begin ? `${BASE}api/storage${map.begin.objectPath}` : null;
      _customSounds.stage_switch = map.stage_switch ? `${BASE}api/storage${map.stage_switch.objectPath}` : null;
      _customSounds.end = map.end ? `${BASE}api/storage${map.end.objectPath}` : null;
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { load(); }, [load]);

  async function uploadSound(type: SoundType, file: File) {
    if (!file.type.startsWith("audio/")) return;
    setSoundUploading(type);
    try {
      const metaRes = await fetch(`${BASE}api/storage/uploads/request-url`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
      });
      if (!metaRes.ok) throw new Error("Failed to get upload URL");
      const { uploadURL, objectPath } = await metaRes.json();
      const putRes = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      if (!putRes.ok) throw new Error("Upload failed");
      await fetch(`${BASE}api/meditation-sounds/${type}`, {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectPath, originalName: file.name }),
      });
      const row: SoundRow = { soundType: type, objectPath, originalName: file.name };
      setCustomSounds(prev => ({ ...prev, [type]: row }));
      _customSounds[type] = `${BASE}api/storage${objectPath}`;
    } catch { /* silent */ }
    setSoundUploading(null);
  }

  async function deleteSound(type: SoundType) {
    await fetch(`${BASE}api/meditation-sounds/${type}`, { method: "DELETE", credentials: "include" });
    setCustomSounds(prev => ({ ...prev, [type]: null }));
    _customSounds[type] = null;
  }

  function previewSound(type: SoundType) {
    if (type === "stage_switch") playMeditationWaterDrop();
    else playMeditationGong(type);
  }

  // interval tick
  useEffect(() => {
    if (status === "running") {
      intervalRef.current = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            // advance stage
            setStageIdx((idx) => {
              const next = idx + 1;
              setStages((ss) => {
                if (next >= ss.length) {
                  setStatus("done");
                  clearInterval(intervalRef.current!);
                  playMeditationGong("end");
                  return ss;
                }
                setSecondsLeft(ss[next].durationSeconds);
                playMeditationWaterDrop();
                return ss;
              });
              return next < stages.length ? next : idx;
            });
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [status]);  // eslint-disable-line

  async function begin() {
    if (stages.length === 0) return;
    const hasContentStage = stages.some((s) => s.stageType === "content");
    if (hasContentStage) {
      const [htRes, stRes, vdRes] = await Promise.all([
        fetch(`${BASE}api/hot-thoughts`, { credentials: "include" }),
        fetch(`${BASE}api/stories`, { credentials: "include" }),
        fetch(`${BASE}api/links`, { credentials: "include" }),
      ]);
      const pool: ContentItem[] = [];
      const phRes = await fetch(`${BASE}api/photos`, { credentials: "include" });
      if (htRes.ok) { const { thoughts } = await htRes.json(); pool.push(...thoughts.map((t: any) => ({ type: "hotthought" as const, item: t }))); }
      if (stRes.ok) { const { stories } = await stRes.json(); pool.push(...stories.map((s: any) => ({ type: "story" as const, item: s }))); }
      if (vdRes.ok) { const { links } = await vdRes.json(); pool.push(...links.map((v: any) => ({ type: "video" as const, item: v }))); }
      if (phRes.ok) { const { photos } = await phRes.json(); pool.push(...photos.map((p: any) => ({ type: "photo" as const, item: p }))); }
      setContentPool(pool);
    }
    pickedForStageRef.current = null;
    shuffleQueueRef.current = [];
    shuffleQueueTypesRef.current = "";
    setCurrentContent(null);
    setContentHistory([]);
    setStageIdx(0);
    setSecondsLeft(stages[0].durationSeconds);
    setStatus("running");
    playMeditationGong();
  }
  function pause() { setStatus("paused"); }
  function resume() { setStatus("running"); }
  function stop() {
    setStatus("idle");
    if (intervalRef.current) clearInterval(intervalRef.current);
    pickedForStageRef.current = null;
    shuffleQueueRef.current = [];
    shuffleQueueTypesRef.current = "";
    setCurrentContent(null);
    setContentHistory([]);
  }

  // ── content pool logic ────────────────────────────────────────────────────
  function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pickForStage(stage: MeditationStage, pool: ContentItem[], exclude?: ContentItem | null) {
    const types: string[] = (() => { try { return JSON.parse(stage.contentTypes ?? "[]"); } catch { return []; } })();
    const typesKey = [...types].sort().join(",");
    const filtered = pool.filter((c) => types.includes(c.type));
    if (filtered.length === 0) { setCurrentContent(null); return; }

    // If the content types changed (different stage), reset the queue
    if (shuffleQueueTypesRef.current !== typesKey) {
      shuffleQueueRef.current = [];
      shuffleQueueTypesRef.current = typesKey;
    }

    // If the queue is empty, fill it with a fresh shuffle of all filtered items
    if (shuffleQueueRef.current.length === 0) {
      let fresh = shuffle(filtered);
      // If the last item shown is the same as what would be first in the new cycle, swap it back
      if (exclude && fresh.length > 1 && fresh[0].item.id === exclude.item.id && fresh[0].type === exclude.type) {
        [fresh[0], fresh[1]] = [fresh[1], fresh[0]];
      }
      shuffleQueueRef.current = fresh;
    }

    const picked = shuffleQueueRef.current.shift()!;
    setCurrentContent(picked);
  }

  // When stageIdx or contentPool changes, auto-pick content for content stages
  useEffect(() => {
    if (status !== "running" && status !== "paused") { setCurrentContent(null); pickedForStageRef.current = null; return; }
    const stage = stages[stageIdx];
    if (!stage || stage.stageType !== "content") { setCurrentContent(null); pickedForStageRef.current = null; return; }
    if (pickedForStageRef.current !== stage.id) {
      pickedForStageRef.current = stage.id;
      pickForStage(stage, contentPool, null);
    }
  }, [stageIdx, status, contentPool]); // eslint-disable-line

  // Hot thought audio during content stage
  useEffect(() => {
    const vid = contentVideoRef.current;
    if (!vid) return;
    if (currentContent?.type === "hotthought" && currentContent.item.videoPath) {
      vid.src = `${BASE}api/storage${currentContent.item.videoPath}`;
      vid.loop = true;
      vid.play().catch(() => {});
    } else {
      vid.pause();
      vid.src = "";
    }
  }, [currentContent, BASE]);

  // ── stage CRUD ────────────────────────────────────────────────────────────
  function openNew() {
    setEditingId(null); setFPrompt(""); setFMins(5); setFSecs(0);
    setFStageType("standard"); setFContentTypes([]);
    setShowForm(true);
  }
  function openEdit(s: MeditationStage) {
    setEditingId(s.id);
    setFPrompt(s.prompt);
    setFMins(Math.floor(s.durationSeconds / 60));
    setFSecs(s.durationSeconds % 60);
    setFStageType((s.stageType ?? "standard") as "standard" | "content");
    setFContentTypes(() => { try { return JSON.parse(s.contentTypes ?? "[]"); } catch { return []; } });
    setShowForm(true);
  }
  async function saveStage() {
    const prompt = fPrompt.trim();
    if (!prompt) return;
    const durationSeconds = fMins * 60 + fSecs;
    const stageType = fStageType;
    const contentTypes = JSON.stringify(stageType === "content" ? fContentTypes : []);
    if (editingId) {
      const res = await fetch(`${BASE}api/meditation-stages/${editingId}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ prompt, durationSeconds, stageType, contentTypes }),
      });
      if (res.ok) { const updated = await res.json(); setStages((p) => p.map((s) => s.id === editingId ? updated : s)); }
    } else {
      const res = await fetch(`${BASE}api/meditation-stages`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ id: generateId(), prompt, durationSeconds, stageType, contentTypes, sortOrder: stages.length, createdAt: Date.now() }),
      });
      if (res.ok) { const created = await res.json(); setStages((p) => [...p, created]); }
    }
    setShowForm(false); setEditingId(null);
  }
  async function deleteStage(id: string) {
    await fetch(`${BASE}api/meditation-stages/${id}`, { method: "DELETE", credentials: "include" });
    setStages((p) => p.filter((s) => s.id !== id));
  }

  // ── drag reorder ──────────────────────────────────────────────────────────
  function handleDragStart(id: string) { setDragId(id); }
  function handleDragOver(e: { preventDefault: () => void }, id: string) { e.preventDefault(); setDragOverId(id); }
  function handleDrop(targetId: string) {
    if (!dragId || dragId === targetId) { setDragId(null); setDragOverId(null); return; }
    const newOrder = [...stages];
    const from = newOrder.findIndex((s) => s.id === dragId);
    const to = newOrder.findIndex((s) => s.id === targetId);
    const [moved] = newOrder.splice(from, 1);
    newOrder.splice(to, 0, moved);
    const reindexed = newOrder.map((s, i) => ({ ...s, sortOrder: i }));
    setStages(reindexed);
    setDragId(null); setDragOverId(null);
    fetch(`${BASE}api/meditation-stages/reorder`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ ids: reindexed.map((s) => s.id) }),
    });
  }
  function handleDragEnd() { setDragId(null); setDragOverId(null); }

  const totalSeconds = stages.reduce((sum, s) => sum + s.durationSeconds, 0);
  const currentStage = stages[stageIdx] ?? null;

  if (loading) return <div className="text-center py-20 text-gray-600 text-sm">Loading…</div>;

  return (
    <div>
      {/* Top bar */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Meditation</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {stages.length === 0 ? "No stages yet" : `${stages.length} stage${stages.length !== 1 ? "s" : ""} · ${fmt(totalSeconds)} total`}
          </p>
        </div>
        <button
          onClick={() => setView(view === "timer" ? "settings" : "timer")}
          className="px-4 py-2 text-sm bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 hover:text-white rounded-xl transition-all"
        >
          {view === "timer" ? "⚙ Settings" : "← Timer"}
        </button>
      </div>

      {/* ── TIMER VIEW ─────────────────────────────────────────────────── */}
      {view === "timer" && (
        <div className="flex flex-col items-center">
          {stages.length === 0 ? (
            <div className="text-center py-20 text-gray-600">
              <p className="text-4xl mb-4">🧘</p>
              <p className="text-sm">No stages configured yet.</p>
              <button onClick={() => setView("settings")} className="mt-4 text-sm text-purple-400 hover:text-purple-300 transition-colors">
                Open settings to add stages →
              </button>
            </div>
          ) : status === "idle" ? (
            /* ── IDLE ── */
            <div className="flex flex-col items-center w-full max-w-lg py-8">
              <div className="w-full bg-[#13182a] border border-white/8 rounded-2xl p-6 mb-8">
                <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">Session overview</p>
                {stages.map((s, i) => (
                  <div key={s.id} className="flex items-start gap-3 py-2.5 border-b border-white/5 last:border-0">
                    <span className="text-xs text-gray-600 w-5 shrink-0 pt-0.5">{i + 1}</span>
                    <span className="flex-1 text-sm text-gray-300 leading-snug">{s.prompt}</span>
                    <span className="text-xs text-gray-600 shrink-0 font-mono">{fmt(s.durationSeconds)}</span>
                  </div>
                ))}
                <div className="flex justify-between mt-4 pt-3 border-t border-white/8">
                  <span className="text-xs text-gray-600">Total</span>
                  <span className="text-xs text-gray-400 font-mono font-semibold">{fmt(totalSeconds)}</span>
                </div>
              </div>
              <button
                onClick={begin}
                className="px-12 py-4 bg-purple-600 hover:bg-purple-500 text-white rounded-2xl text-lg font-semibold transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-purple-900/30"
              >
                Begin
              </button>
            </div>
          ) : status === "done" ? (
            /* ── DONE ── */
            <div className="flex flex-col items-center gap-6 py-16">
              <div className="text-6xl">✨</div>
              <div className="text-center">
                <p className="text-2xl font-semibold text-white mb-2">Session complete</p>
                <p className="text-sm text-gray-500">{fmt(totalSeconds)} of meditation</p>
              </div>
              <button
                onClick={begin}
                className="mt-4 px-10 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-2xl text-sm font-semibold transition-all hover:scale-[1.02]"
              >
                Begin again
              </button>
            </div>
          ) : (
            /* ── RUNNING / PAUSED ── */
            (() => {
              const totalStageSecs = currentStage?.durationSeconds ?? 1;
              const progress = Math.max(0, Math.min(1, secondsLeft / totalStageSecs));
              const R = 130;
              const circ = 2 * Math.PI * R;
              const offset = circ * (1 - progress);
              const paused = status === "paused";
              const isContentStage = currentStage?.stageType === "content";
              return (
                <div className="fixed inset-0 z-50 bg-[#0d1117] flex select-none">
                  {/* Hidden audio player for hot thoughts */}
                  <video ref={contentVideoRef} className="hidden" playsInline />

                  {/* Subtle X to exit */}
                  <button
                    onClick={stop}
                    className="fixed top-6 right-7 text-gray-700 hover:text-gray-400 transition-colors text-xl leading-none z-10"
                    aria-label="End session"
                  >
                    ✕
                  </button>

                  {/* ── LEFT: Timer ring ── */}
                  <div className="flex flex-col items-center justify-center shrink-0 w-[320px] border-r border-white/5">
                    <div className="relative" style={{ width: 260, height: 260 }}>
                      <svg width="260" height="260" viewBox="0 0 300 300" style={{ transform: "rotate(-90deg)" }}>
                        <circle cx="150" cy="150" r={R} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1.5" />
                        <circle
                          cx="150" cy="150" r={R} fill="none"
                          stroke={paused ? "rgba(139,92,246,0.2)" : "rgba(139,92,246,0.65)"}
                          strokeWidth="1.5" strokeLinecap="round"
                          strokeDasharray={`${circ}`} strokeDashoffset={`${offset}`}
                          style={{ transition: "stroke-dashoffset 0.9s linear, stroke 0.6s ease" }}
                        />
                        <circle
                          cx="150" cy="150" r={R} fill="none"
                          stroke={paused ? "rgba(139,92,246,0.05)" : "rgba(139,92,246,0.12)"}
                          strokeWidth="14" strokeLinecap="round"
                          strokeDasharray={`${circ}`} strokeDashoffset={`${offset}`}
                          style={{ transition: "stroke-dashoffset 0.9s linear, stroke 0.6s ease", filter: "blur(6px)" }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className={`text-5xl font-extralight tabular-nums tracking-widest transition-colors duration-700 ${paused ? "text-gray-700" : "text-white/70"}`}>
                          {fmt(secondsLeft)}
                        </span>
                      </div>
                    </div>
                    <div className="mt-8">
                      {paused ? (
                        <button onClick={resume} className="text-sm text-gray-500 hover:text-gray-300 tracking-widest uppercase transition-colors">
                          Resume
                        </button>
                      ) : (
                        <button onClick={pause} className="text-sm text-gray-700 hover:text-gray-500 tracking-widest uppercase transition-colors">
                          Pause
                        </button>
                      )}
                    </div>
                  </div>

                  {/* ── RIGHT: Prompt + content ── */}
                  <div className="flex-1 flex flex-col overflow-hidden" style={{ maxWidth: "672px" }}>
                    {!isContentStage ? (
                      <div className="flex-1 flex items-center justify-center px-14">
                        <p className={`text-center font-extralight leading-snug tracking-wide transition-colors duration-700 text-5xl ${paused ? "text-gray-700" : "text-white/90"}`}>
                          {currentStage?.prompt}
                        </p>
                      </div>
                    ) : (
                      <div className="flex-1 overflow-y-auto">
                        <div className="min-h-full flex flex-col justify-center px-8 py-10">
                        <div className="w-full max-w-lg mx-auto">
                        <p className={`text-xs font-light tracking-widest uppercase mb-8 transition-colors duration-700 ${paused ? "text-gray-700" : "text-white/30"}`}>
                          {currentStage?.prompt}
                        </p>
                        <div>
                        {currentContent ? (
                          <>
                            {/* ── Hot Thought — same card style as HotThoughtsTab ── */}
                            {currentContent.type === "hotthought" && (
                              <div className={`rounded-2xl border p-6 transition-all duration-500 ${paused ? "bg-[#13182a] border-white/8" : "bg-purple-500/10 border-purple-500/40 shadow-lg shadow-purple-900/20"}`}>
                                <p className="text-base leading-relaxed text-white/90">
                                  {currentContent.item.text}
                                </p>
                                {currentContent.item.videoPath && (
                                  <div className="flex items-center gap-0.5 mt-5">
                                    {[1,2,3].map((bar) => (
                                      <div key={bar} className="w-0.5 bg-purple-400 rounded-full" style={{
                                        height: `${8 + bar * 4}px`,
                                        animation: paused ? "none" : `pulse ${0.6 + bar * 0.15}s ease-in-out infinite alternate`,
                                      }} />
                                    ))}
                                    <span className="text-[10px] text-purple-400/50 ml-2">ambient sound</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* ── Story — exact same as Stories reader view ── */}
                            {currentContent.type === "story" && (
                              <div className="bg-[#13182a] border border-white/8 rounded-2xl p-8">
                                <h2 className="text-xl font-bold text-white leading-snug mb-2">
                                  {currentContent.item.title}
                                </h2>
                                {currentContent.item.description && (
                                  <p className="text-gray-400 text-sm italic mb-6 leading-relaxed">
                                    {currentContent.item.description}
                                  </p>
                                )}
                                <div className="text-gray-300 text-sm leading-relaxed">
                                  {renderStoryBody(currentContent.item.body ?? "", BASE)}
                                </div>
                              </div>
                            )}

                            {/* ── Photo ── */}
                            {currentContent.type === "photo" && (
                              <div className="flex flex-col items-center gap-4">
                                <img
                                  src={`${BASE}api/storage${currentContent.item.objectPath}`}
                                  alt={currentContent.item.caption || "Photo"}
                                  className="max-w-full max-h-[55vh] rounded-2xl object-contain border border-white/10 shadow-xl"
                                />
                                {currentContent.item.caption && (
                                  <p className="text-sm text-gray-400 italic text-center">{currentContent.item.caption}</p>
                                )}
                              </div>
                            )}

                            {/* ── Video — exact same as Videos reader view ── */}
                            {currentContent.type === "video" && (
                              <div>
                                <div className="mb-2 flex items-start justify-between gap-4">
                                  <h2 className="text-2xl font-bold text-white leading-snug">
                                    {currentContent.item.title}
                                  </h2>
                                </div>
                                <p className="text-xs text-purple-400/70 font-mono mb-4">
                                  {extractDomain(currentContent.item.url)}
                                </p>
                                {currentContent.item.description && (
                                  <p className="text-sm text-gray-400 italic mb-6 leading-relaxed border-l-2 border-white/10 pl-4">
                                    {currentContent.item.description}
                                  </p>
                                )}
                                {currentContent.item.body && (
                                  <div className="text-gray-200 text-sm leading-loose whitespace-pre-wrap mb-8">
                                    {currentContent.item.body}
                                  </div>
                                )}
                                {currentContent.item.thumbnailPath && (
                                  <a
                                    href={currentContent.item.url} target="_blank" rel="noopener noreferrer"
                                    className="relative block w-full rounded-2xl overflow-hidden mb-8 border border-white/8 hover:border-white/20 transition-colors group"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <img
                                      src={`${BASE}api/storage${currentContent.item.thumbnailPath}`}
                                      alt={currentContent.item.title}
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
                                  href={currentContent.item.url} target="_blank" rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  Open link ↗
                                </a>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="rounded-2xl border border-white/5 p-6 text-center">
                            <p className="text-sm text-gray-700">No content available for this stage</p>
                          </div>
                        )}
                        </div>
                        </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── RIGHT: Back / Next arrows ── */}
                  {isContentStage && (
                    <div className="shrink-0 w-[72px] flex flex-col items-center justify-center gap-4 border-l border-white/5">
                      <button
                        onClick={() => {
                          const prev = contentHistory[contentHistory.length - 1];
                          if (!prev) return;
                          setContentHistory((h) => h.slice(0, -1));
                          setCurrentContent(prev);
                        }}
                        disabled={paused || contentHistory.length === 0}
                        className={`flex items-center justify-center w-12 h-12 rounded-full border transition-all duration-300 ${paused || contentHistory.length === 0 ? "border-white/5 text-white/10 cursor-not-allowed" : "border-purple-500/30 text-purple-400 hover:border-purple-400 hover:text-purple-300 hover:bg-purple-500/10 active:scale-95"}`}
                        aria-label="Previous content"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                          <polyline points="15 18 9 12 15 6" />
                        </svg>
                      </button>
                      <button
                        onClick={() => { if (currentContent) setContentHistory((h) => [...h, currentContent]); pickedForStageRef.current = null; const s = stages[stageIdx]; if (s) pickForStage(s, contentPool, currentContent); }}
                        disabled={paused}
                        className={`flex items-center justify-center w-12 h-12 rounded-full border transition-all duration-300 ${paused ? "border-white/5 text-white/10 cursor-not-allowed" : "border-purple-500/30 text-purple-400 hover:border-purple-400 hover:text-purple-300 hover:bg-purple-500/10 active:scale-95"}`}
                        aria-label="Next content"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* ── SETTINGS VIEW ──────────────────────────────────────────────── */}
      {view === "settings" && (
        <div>
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm text-gray-400">Configure the stages that play during a session.</p>
            <button
              onClick={openNew}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-medium transition-colors"
            >
              + Add Stage
            </button>
          </div>

          {/* Stage form */}
          {showForm && (
            <div className="bg-[#13182a] border border-white/8 rounded-2xl p-5 mb-5">
              <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">{editingId ? "Edit Stage" : "New Stage"}</p>
              <div className="flex flex-col gap-3">
                {/* Stage type toggle */}
                <div className="flex gap-2">
                  {(["standard", "content"] as const).map((type) => (
                    <button
                      key={type}
                      onClick={() => setFStageType(type)}
                      className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all border ${
                        fStageType === type
                          ? "bg-purple-600 border-purple-500 text-white"
                          : "bg-white/5 border-white/10 text-gray-500 hover:text-white"
                      }`}
                    >
                      {type === "standard" ? "Standard" : "✦ Content Exploration"}
                    </button>
                  ))}
                </div>

                <textarea
                  value={fPrompt} onChange={(e) => setFPrompt(e.target.value)}
                  placeholder={fStageType === "content" ? "Prompt shown alongside the content…" : "Prompt shown during this stage… e.g. 'Focus on your breath'"}
                  rows={2}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600 leading-relaxed"
                />

                {/* Content type checkboxes — only for content stages */}
                {fStageType === "content" && (
                  <div className="bg-white/3 border border-white/8 rounded-xl p-4">
                    <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-3">Draw randomly from:</p>
                    <div className="flex flex-wrap gap-3">
                      {(["hotthought", "story", "video", "photo"] as const).map((ct) => {
                        const labels: Record<string, string> = { hotthought: "🔥 Hot Thoughts", story: "📖 Stories", video: "🎬 Videos", photo: "📷 Photos" };
                        const checked = fContentTypes.includes(ct);
                        return (
                          <label key={ct} className="flex items-center gap-2 cursor-pointer group">
                            <div
                              onClick={() => setFContentTypes((p) => checked ? p.filter((x) => x !== ct) : [...p, ct])}
                              className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                                checked ? "bg-purple-600 border-purple-500" : "border-white/20 group-hover:border-white/40"
                              }`}
                            >
                              {checked && <span className="text-white text-[10px] leading-none">✓</span>}
                            </div>
                            <span className="text-sm text-gray-400 group-hover:text-gray-200 transition-colors">{labels[ct]}</span>
                          </label>
                        );
                      })}
                    </div>
                    {fContentTypes.length === 0 && (
                      <p className="text-[10px] text-amber-500/60 mt-3">Select at least one content type</p>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-500 shrink-0">Duration:</span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number" min={0} max={99} value={fMins}
                        onChange={(e) => setFMins(Math.max(0, Math.min(99, parseInt(e.target.value) || 0)))}
                        className="w-16 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-white text-center focus:outline-none focus:border-purple-500 transition-colors"
                      />
                      <span className="text-xs text-gray-600">min</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number" min={0} max={59} value={fSecs}
                        onChange={(e) => setFSecs(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))}
                        className="w-16 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-white text-center focus:outline-none focus:border-purple-500 transition-colors"
                      />
                      <span className="text-xs text-gray-600">sec</span>
                    </div>
                  </div>
                  <span className="text-xs text-gray-600 font-mono ml-1">= {fmt(fMins * 60 + fSecs)}</span>
                </div>
                <div className="flex gap-3 justify-end">
                  <button onClick={() => { setShowForm(false); setEditingId(null); }} className="text-sm text-gray-500 hover:text-white px-4 py-2 transition-colors">Cancel</button>
                  <button
                    onClick={saveStage} disabled={!fPrompt.trim() || (fMins === 0 && fSecs === 0)}
                    className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors"
                  >
                    {editingId ? "Save" : "Add Stage"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Stage list */}
          {stages.length === 0 ? (
            <div className="text-center py-16 text-gray-600">
              <p className="text-4xl mb-3">🧘</p>
              <p className="text-sm">No stages yet. Add your first stage above.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {stages.map((s, i) => (
                <div
                  key={s.id}
                  draggable
                  onDragStart={() => handleDragStart(s.id)}
                  onDragOver={(e) => handleDragOver(e, s.id)}
                  onDrop={() => handleDrop(s.id)}
                  onDragEnd={handleDragEnd}
                  className={`group flex items-center gap-4 bg-[#13182a] border rounded-2xl px-4 py-4 transition-all ${
                    dragId === s.id ? "opacity-40 scale-[0.98]" :
                    dragOverId === s.id ? "border-purple-500/60 bg-purple-500/5" :
                    "border-white/8 hover:border-white/20"
                  }`}
                >
                  <div className="text-gray-700 group-hover:text-gray-500 cursor-grab active:cursor-grabbing select-none shrink-0 text-lg leading-none">⠿</div>
                  <span className="text-xs text-gray-600 shrink-0 w-5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-200 leading-snug">{s.prompt}</p>
                    {s.stageType === "content" && (() => {
                      const types: string[] = (() => { try { return JSON.parse(s.contentTypes ?? "[]"); } catch { return []; } })();
                      const labels: Record<string, string> = { hotthought: "🔥 Hot Thoughts", story: "📖 Stories", video: "🎬 Videos", photo: "📷 Photos" };
                      return <p className="text-[10px] text-purple-400/60 mt-1">{types.length === 0 ? "⚠ No content types selected" : types.map((t) => labels[t] ?? t).join(" · ")}</p>;
                    })()}
                  </div>
                  <span className="shrink-0 text-xs text-gray-500 font-mono">{fmt(s.durationSeconds)}</span>
                  <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button onClick={() => openEdit(s)} className="px-2 py-1 text-xs bg-white/5 text-gray-400 hover:text-white rounded-lg border border-white/10 hover:border-white/30 transition-all">Edit</button>
                    <button onClick={() => deleteStage(s.id)} className="px-2 py-1 text-xs bg-white/5 text-red-500 hover:text-red-400 rounded-lg border border-red-500/20 hover:border-red-400/50 transition-all">Del</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── Sounds section ── */}
          <div className="mt-10 border-t border-white/8 pt-8">
            <p className="text-xs text-gray-600 uppercase tracking-widest mb-5">Custom Sounds</p>
            <div className="space-y-3">
              {([ 
                { type: "begin" as SoundType, label: "Session begins", icon: "🔔" },
                { type: "stage_switch" as SoundType, label: "Stage switches", icon: "💧" },
                { type: "end" as SoundType, label: "Session ends", icon: "🔔" },
              ]).map(({ type, label, icon }) => {
                const row = customSounds[type];
                const uploading = soundUploading === type;
                return (
                  <div key={type} className="flex items-center gap-3 bg-white/3 border border-white/8 rounded-xl px-4 py-3">
                    <span className="text-lg shrink-0">{icon}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-300">{label}</p>
                      <p className="text-xs text-gray-600 truncate mt-0.5">{row ? row.originalName : "Default (synthesized)"}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => previewSound(type)}
                        className="px-2.5 py-1.5 text-xs bg-white/5 border border-white/10 text-gray-400 hover:text-white rounded-lg transition-all"
                      >▶ Preview</button>
                      <label className={`px-2.5 py-1.5 text-xs border rounded-lg cursor-pointer transition-all ${uploading ? "opacity-50 cursor-wait bg-white/5 border-white/10 text-gray-500" : "bg-purple-600/20 border-purple-500/40 text-purple-300 hover:bg-purple-600/30"}`}>
                        {uploading ? "Uploading…" : "Upload"}
                        <input
                          type="file" accept="audio/*" className="hidden"
                          disabled={uploading}
                          onChange={e => { const f = e.target.files?.[0]; if (f) uploadSound(type, f); e.target.value = ""; }}
                        />
                      </label>
                      {row && (
                        <button
                          onClick={() => deleteSound(type)}
                          className="px-2.5 py-1.5 text-xs bg-white/5 border border-red-500/20 text-red-500 hover:text-red-400 hover:border-red-400/50 rounded-lg transition-all"
                        >Reset</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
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

// ─── Emails Tab ───────────────────────────────────────────────────────────────

function EmailsTab() {
  const BASE = import.meta.env.BASE_URL;
  type Recipient = { id: string; email: string; createdAt: number };

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [newEmail, setNewEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  type Schedule = { frequency: string; sendTime: string; dayOfWeek: number; enabled: boolean };
  const [schedule, setSchedule] = useState<Schedule>({ frequency: "never", sendTime: "08:00", dayOfWeek: 1, enabled: false });
  const [schedSaving, setSchedSaving] = useState(false);
  const [schedSaved, setSchedSaved] = useState(false);

  const loadRecipients = useCallback(async () => {
    const [recipRes, schedRes] = await Promise.all([
      fetch(`${BASE}api/email-recipients`, { credentials: "include" }),
      fetch(`${BASE}api/email-schedule`, { credentials: "include" }),
    ]);
    if (recipRes.ok) {
      const { recipients: r } = await recipRes.json();
      setRecipients(r.sort((a: Recipient, b: Recipient) => a.createdAt - b.createdAt));
    }
    if (schedRes.ok) {
      const { schedule: s } = await schedRes.json();
      if (s) setSchedule({ frequency: s.frequency, sendTime: s.sendTime, dayOfWeek: s.dayOfWeek, enabled: !!s.enabled });
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { loadRecipients(); }, [loadRecipients]);

  async function saveSchedule(patch: Partial<Schedule>) {
    const next = { ...schedule, ...patch };
    setSchedule(next);
    setSchedSaving(true);
    await fetch(`${BASE}api/email-schedule`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    setSchedSaving(false);
    setSchedSaved(true);
    setTimeout(() => setSchedSaved(false), 2000);
  }

  async function addEmail() {
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) return;
    setAdding(true);
    const id = generateId();
    const res = await fetch(`${BASE}api/email-recipients`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, email: trimmed, createdAt: Date.now() }),
    });
    if (res.ok) {
      const r = await res.json();
      setRecipients(prev => [...prev, r]);
      setNewEmail("");
    }
    setAdding(false);
  }

  async function deleteRecipient(id: string) {
    await fetch(`${BASE}api/email-recipients/${id}`, { method: "DELETE", credentials: "include" });
    setRecipients(prev => prev.filter(r => r.id !== id));
  }

  async function sendTest() {
    const trimmed = testEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) return;
    setTestSending(true);
    setTestResult(null);
    const res = await fetch(`${BASE}api/email-summary/test`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: trimmed }),
    });
    if (res.ok) {
      const body = await res.json().catch(() => ({}));
      const fromNote = body.from ? ` (sent from ${body.from})` : "";
      setTestResult({ ok: true, msg: `Test email sent to ${trimmed}${fromNote}` });
    } else {
      const body = await res.json().catch(() => ({ error: "Unknown error" }));
      const fromNote = body.from ? ` · sender: ${body.from}` : "";
      setTestResult({ ok: false, msg: `${body.error ?? "Unknown error"}${fromNote}` });
    }
    setTestSending(false);
    setTimeout(() => setTestResult(null), 6000);
  }

  async function sendSummary() {
    setSending(true);
    setSendResult(null);
    const res = await fetch(`${BASE}api/email-summary/send`, { method: "POST", credentials: "include" });
    if (res.ok) {
      const { sent } = await res.json();
      setSendResult({ ok: true, msg: `Summary sent to ${sent} recipient${sent !== 1 ? "s" : ""}!` });
    } else {
      const { error } = await res.json().catch(() => ({ error: "Unknown error" }));
      setSendResult({ ok: false, msg: error });
    }
    setSending(false);
    setTimeout(() => setSendResult(null), 6000);
  }

  if (loading) return <div className="text-gray-600 text-sm py-16 text-center">Loading…</div>;

  return (
    <div className="max-w-lg">
      <p className="text-sm text-gray-500 mb-8 leading-relaxed">
        Add email addresses to receive periodic summaries — your last logged activity, period prediction, ideas from the bank, and streak progress.
      </p>

      {/* Recipient list */}
      <div className="space-y-2 mb-6">
        {recipients.map(r => (
          <div key={r.id} className="group flex items-center gap-3 bg-white/3 border border-white/8 rounded-xl px-4 py-3">
            <span className="text-sm text-gray-300 flex-1">{r.email}</span>
            <button
              onClick={() => deleteRecipient(r.id)}
              className="opacity-0 group-hover:opacity-100 text-gray-700 hover:text-red-400 transition-all text-lg leading-none"
            >×</button>
          </div>
        ))}

        {recipients.length === 0 && (
          <p className="text-sm text-gray-700 py-4">No recipients yet.</p>
        )}
      </div>

      {/* Add email */}
      <div className="flex gap-2 mb-10">
        <input
          value={newEmail}
          onChange={e => setNewEmail(e.target.value)}
          onKeyDown={e => e.key === "Enter" && addEmail()}
          placeholder="email@example.com"
          type="email"
          className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-purple-500/50"
        />
        <button
          onClick={addEmail}
          disabled={adding}
          className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-xl text-sm text-white transition-colors"
        >
          Add
        </button>
      </div>

      {/* Divider */}
      <div className="border-t border-white/8 mb-8" />

      {/* What's in the summary */}
      <div className="mb-8">
        <p className="text-xs text-gray-600 uppercase tracking-widest mb-4">Summary includes</p>
        <div className="grid grid-cols-2 gap-3">
          {[
            { icon: "📊", label: "Last logged activity" },
            { icon: "🩸", label: "Period prediction" },
            { icon: "💡", label: "5 random ideas from your bank" },
            { icon: "🔥", label: "Habit streaks at a glance" },
          ].map(({ icon, label }) => (
            <div key={label} className="flex items-center gap-2.5 bg-white/3 border border-white/8 rounded-xl px-4 py-3">
              <span>{icon}</span>
              <span className="text-xs text-gray-400">{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Send button */}
      <button
        onClick={sendSummary}
        disabled={sending || recipients.length === 0}
        className="flex items-center gap-2 px-6 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-sm text-white font-medium transition-all"
      >
        {sending ? (
          <>
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Sending…
          </>
        ) : "Send Summary Now"}
      </button>

      {sendResult && (
        <div className={`mt-4 text-sm px-4 py-3 rounded-xl border ${sendResult.ok ? "bg-green-500/10 border-green-500/30 text-green-400" : "bg-red-500/10 border-red-500/30 text-red-400"}`}>
          {sendResult.msg}
        </div>
      )}

      {/* ── Schedule ── */}
      <div className="mt-10 border-t border-white/8 pt-8">
        <div className="flex items-center justify-between mb-5">
          <p className="text-xs text-gray-600 uppercase tracking-widest">Automatic Schedule</p>
          <div className="flex items-center gap-2">
            {schedSaving && <span className="text-xs text-gray-600">Saving…</span>}
            {schedSaved && <span className="text-xs text-green-500">Saved</span>}
            <button
              onClick={() => saveSchedule({ enabled: !schedule.enabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${schedule.enabled ? "bg-purple-600" : "bg-white/10"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${schedule.enabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>
        </div>

        <div className={`space-y-4 ${!schedule.enabled ? "opacity-40 pointer-events-none" : ""}`}>
          {/* Frequency */}
          <div>
            <p className="text-xs text-gray-600 mb-2">How often</p>
            <div className="flex gap-2">
              {(["daily", "weekly"] as const).map(f => (
                <button
                  key={f}
                  onClick={() => saveSchedule({ frequency: f })}
                  className={`px-4 py-2 rounded-xl text-sm border transition-all ${schedule.frequency === f ? "bg-purple-600/20 border-purple-500/50 text-purple-300" : "bg-white/5 border-white/10 text-gray-400 hover:text-white"}`}
                >
                  {f === "daily" ? "Every day" : "Once a week"}
                </button>
              ))}
            </div>
          </div>

          {/* Day of week (weekly only) */}
          {schedule.frequency === "weekly" && (
            <div>
              <p className="text-xs text-gray-600 mb-2">Day of week</p>
              <div className="flex gap-1 flex-wrap">
                {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d, i) => (
                  <button
                    key={i}
                    onClick={() => saveSchedule({ dayOfWeek: i })}
                    className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${schedule.dayOfWeek === i ? "bg-purple-600/20 border-purple-500/50 text-purple-300" : "bg-white/5 border-white/10 text-gray-400 hover:text-white"}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Time */}
          <div>
            <p className="text-xs text-gray-600 mb-2">Time to send</p>
            <input
              type="time"
              value={schedule.sendTime}
              onChange={e => setSchedule(s => ({ ...s, sendTime: e.target.value }))}
              onBlur={e => saveSchedule({ sendTime: e.target.value })}
              className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-purple-500/50"
            />
          </div>
        </div>
      </div>

      {/* ── Test email ── */}
      <div className="mt-10 border-t border-white/8 pt-8">
        <p className="text-xs text-gray-600 uppercase tracking-widest mb-4">Send a test email</p>
        <div className="flex gap-2">
          <input
            value={testEmail}
            onChange={e => setTestEmail(e.target.value)}
            onKeyDown={e => e.key === "Enter" && sendTest()}
            placeholder="email@example.com"
            type="email"
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-purple-500/50"
          />
          <button
            onClick={sendTest}
            disabled={testSending || !testEmail.includes("@")}
            className="px-4 py-2.5 bg-white/8 hover:bg-white/12 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 rounded-xl text-sm text-gray-300 transition-all whitespace-nowrap flex items-center gap-2"
          >
            {testSending ? (
              <><span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Sending…</>
            ) : "Send Test Email"}
          </button>
        </div>
        {testResult && (
          <div className={`mt-3 text-sm px-4 py-3 rounded-xl border ${testResult.ok ? "bg-green-500/10 border-green-500/30 text-green-400" : "bg-red-500/10 border-red-500/30 text-red-400"}`}>
            {testResult.msg}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Streaks Tab ──────────────────────────────────────────────────────────────

function StreaksTab() {
  const BASE = import.meta.env.BASE_URL;
  type HabitRow = { id: string; name: string; emoji: string; color: string; createdAt: number };
  type HabitLogRow = { id: string; habitId: string; date: string };

  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [logs, setLogs] = useState<HabitLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("🔥");

  const today = new Date().toISOString().slice(0, 10);

  const loadHabits = useCallback(async () => {
    const res = await fetch(`${BASE}api/habits`, { credentials: "include" });
    if (res.ok) {
      const { habits: h, logs: l } = await res.json();
      setHabits(h.sort((a: HabitRow, b: HabitRow) => a.createdAt - b.createdAt));
      setLogs(l);
    }
    setLoading(false);
  }, [BASE]);

  useEffect(() => { loadHabits(); }, [loadHabits]);

  function getStreak(habitId: string) {
    const dates = new Set(logs.filter(l => l.habitId === habitId).map(l => l.date));
    let current = 0;
    const d = new Date();
    if (!dates.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
    while (dates.has(d.toISOString().slice(0, 10))) {
      current++;
      d.setDate(d.getDate() - 1);
    }
    const sorted = [...dates].sort();
    let longest = 0, streak = 0, prev: string | null = null;
    for (const date of sorted) {
      if (prev === null) { streak = 1; } else {
        const p = new Date(prev + "T00:00:00"); p.setDate(p.getDate() + 1);
        streak = p.toISOString().slice(0, 10) === date ? streak + 1 : 1;
      }
      prev = date;
      if (streak > longest) longest = streak;
    }
    return { current, longest };
  }

  function isToday(habitId: string) {
    return logs.some(l => l.habitId === habitId && l.date === today);
  }

  async function toggleToday(habit: HabitRow) {
    if (isToday(habit.id)) {
      const res = await fetch(`${BASE}api/habit-logs/${habit.id}/${today}`, { method: "DELETE", credentials: "include" });
      if (res.ok) setLogs(prev => prev.filter(l => !(l.habitId === habit.id && l.date === today)));
    } else {
      const id = generateId();
      const res = await fetch(`${BASE}api/habit-logs`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, habitId: habit.id, date: today, createdAt: Date.now() }),
      });
      if (res.ok) { const log = await res.json(); setLogs(prev => [...prev, log]); }
    }
  }

  async function addHabit() {
    if (!newName.trim()) return;
    const id = generateId();
    const res = await fetch(`${BASE}api/habits`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, name: newName.trim(), emoji: newEmoji, color: "purple", createdAt: Date.now() }),
    });
    if (res.ok) {
      const habit = await res.json();
      setHabits(prev => [...prev, habit]);
      setNewName(""); setNewEmoji("🔥"); setAdding(false);
    }
  }

  async function deleteHabit(id: string) {
    const res = await fetch(`${BASE}api/habits/${id}`, { method: "DELETE", credentials: "include" });
    if (res.ok) {
      setHabits(prev => prev.filter(h => h.id !== id));
      setLogs(prev => prev.filter(l => l.habitId !== id));
    }
  }

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    return d.toISOString().slice(0, 10);
  });

  const totalHabits = habits.length;
  const checkedToday = habits.filter(h => isToday(h.id)).length;
  const activeStreaks = habits.filter(h => getStreak(h.id).current > 0).length;
  const longestEver = habits.length > 0 ? Math.max(...habits.map(h => getStreak(h.id).longest)) : 0;

  const EMOJIS = ["🔥", "💪", "🧘", "❤️", "📚", "💧", "🏃", "🧠", "🌙", "⚡", "🎯", "✨", "🌿", "💊", "🍎"];

  if (loading) return <div className="text-gray-600 text-sm py-16 text-center">Loading…</div>;

  return (
    <div>
      {/* ── Metrics ── */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          { label: "Habits", value: totalHabits, icon: "📋" },
          { label: "Done Today", value: `${checkedToday}/${totalHabits}`, icon: "✅" },
          { label: "Active Streaks", value: activeStreaks, icon: "🔥" },
          { label: "Longest Ever", value: longestEver > 0 ? `${longestEver}d` : "—", icon: "🏆" },
        ].map(({ label, value, icon }) => (
          <div key={label} className="bg-white/3 border border-white/8 rounded-2xl p-5">
            <div className="text-2xl mb-2">{icon}</div>
            <div className="text-2xl font-light text-white">{value}</div>
            <div className="text-xs text-gray-500 mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* ── Habit list ── */}
      <div className="space-y-3">
        {habits.map(habit => {
          const { current, longest } = getStreak(habit.id);
          const done = isToday(habit.id);
          return (
            <div key={habit.id} className={`group border rounded-2xl p-5 transition-all duration-300 ${done ? "bg-purple-500/8 border-purple-500/25" : "bg-white/3 border-white/8"}`}>
              <div className="flex items-center gap-4">
                <span className="text-3xl shrink-0">{habit.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2.5">
                    <span className="font-medium text-white">{habit.name}</span>
                    {current > 0 && (
                      <span className="text-xs bg-orange-500/15 text-orange-400 border border-orange-500/25 rounded-full px-2.5 py-0.5">
                        🔥 {current} day{current !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {last7.map(date => {
                      const logged = logs.some(l => l.habitId === habit.id && l.date === date);
                      const isToday_ = date === today;
                      return (
                        <div key={date} title={date} className={`w-6 h-6 rounded-full flex items-center justify-center text-xs transition-all ${logged ? "bg-purple-500 text-white" : isToday_ ? "border border-purple-500/40 text-purple-600" : "bg-white/5 text-gray-700"}`}>
                          {logged ? "✓" : ""}
                        </div>
                      );
                    })}
                    <span className="text-xs text-gray-700 ml-1">7 days</span>
                  </div>
                </div>
                <div className="text-right mr-3 shrink-0 hidden sm:block">
                  <div className="text-2xl font-light text-white">{current}</div>
                  <div className="text-xs text-gray-600">current</div>
                  {longest > 0 && <div className="text-xs text-gray-700 mt-0.5">best {longest}</div>}
                </div>
                <button
                  onClick={() => toggleToday(habit)}
                  className={`w-11 h-11 rounded-full border-2 flex items-center justify-center text-base transition-all duration-300 shrink-0 ${done ? "bg-purple-500 border-purple-500 text-white scale-105" : "border-white/15 text-gray-600 hover:border-purple-500/50 hover:text-purple-400 hover:scale-105"}`}
                >
                  {done ? "✓" : "○"}
                </button>
                <button
                  onClick={() => deleteHabit(habit.id)}
                  className="opacity-0 group-hover:opacity-100 text-gray-700 hover:text-red-400 transition-all text-lg leading-none shrink-0 ml-1"
                >×</button>
              </div>
            </div>
          );
        })}

        {habits.length === 0 && !adding && (
          <div className="text-center py-16 text-gray-700">
            <div className="text-4xl mb-3">🌱</div>
            <p className="text-sm">No habits yet. Add one to start tracking your streaks.</p>
          </div>
        )}

        {adding && (
          <div className="bg-white/3 border border-white/10 rounded-2xl p-5">
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">New Habit</p>
            <div className="flex flex-wrap gap-2 mb-4">
              {EMOJIS.map(e => (
                <button key={e} onClick={() => setNewEmoji(e)} className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-all ${newEmoji === e ? "bg-purple-500/30 ring-1 ring-purple-500" : "hover:bg-white/10"}`}>{e}</button>
              ))}
            </div>
            <div className="flex gap-3">
              <input
                autoFocus
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addHabit()}
                placeholder="Habit name…"
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600 outline-none focus:border-purple-500/50"
              />
              <button onClick={addHabit} className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 rounded-xl text-sm text-white transition-colors">Add</button>
              <button onClick={() => { setAdding(false); setNewName(""); setNewEmoji("🔥"); }} className="px-4 py-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-sm text-gray-400 transition-colors">Cancel</button>
            </div>
          </div>
        )}
      </div>

      {!adding && (
        <button onClick={() => setAdding(true)} className="mt-4 flex items-center gap-2 text-sm text-gray-500 hover:text-purple-400 transition-colors">
          <span className="w-6 h-6 rounded-full border border-white/15 flex items-center justify-center text-xs">+</span>
          Add habit
        </button>
      )}
    </div>
  );
}

// ─── Photos Tab ───────────────────────────────────────────────────────────────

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

// ─── Email AI Tab ─────────────────────────────────────────────────────────────

function EmailAITab() {
  const BASE = import.meta.env.BASE_URL;
  const SETTINGS_CODE = "pineapple";

  // Single stable ref holds both prompts and shuffle queue — no stale closure issues
  const genRef = useRef<{ prompts: string[]; queue: number[] }>({ prompts: [], queue: [] });

  // Saved prompts (for display / UI only)
  const [savedPrompts, setSavedPrompts] = useState<string[]>([]);
  const [queueRemaining, setQueueRemaining] = useState(0);

  // Generation state
  const [result, setResult] = useState("");
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  // Settings panel
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [draftPrompts, setDraftPrompts] = useState<string[]>([]);
  const [newPromptText, setNewPromptText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  useEffect(() => {
    fetch(`${BASE}api/email-ai/settings`, { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        const p: string[] = Array.isArray(d.prompts) ? d.prompts : [];
        applyPrompts(p);
        setDraftPrompts(p);
      })
      .catch(() => {});
  }, [BASE]);

  function applyPrompts(prompts: string[]) {
    genRef.current.prompts = prompts;
    genRef.current.queue = shuffle(prompts.map((_, i) => i));
    setSavedPrompts(prompts);
    setQueueRemaining(prompts.length);
  }

  function pickNext(): string | null {
    const { prompts } = genRef.current;
    if (prompts.length === 0) return null;
    if (genRef.current.queue.length === 0) {
      genRef.current.queue = shuffle(prompts.map((_, i) => i));
    }
    const idx = genRef.current.queue.shift()!;
    setQueueRemaining(genRef.current.queue.length);
    return prompts[idx] ?? prompts[0];
  }

  function generate() {
    const picked = pickNext();
    if (picked === null) return;
    setResult(picked);
    setCopied(false);
    setHistory(prev => [picked, ...prev.slice(0, 9)]);
  }

  async function savePrompts(prompts: string[]) {
    setSaving(true);
    setSaveMsg("");
    await fetch(`${BASE}api/email-ai/settings`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompts }),
    });
    applyPrompts(prompts);
    setSaving(false);
    setSaveMsg("Saved!");
    setTimeout(() => setSaveMsg(""), 2000);
  }

  function addPrompt() {
    const trimmed = newPromptText.trim();
    if (!trimmed) return;
    setDraftPrompts(prev => [...prev, trimmed]);
    setNewPromptText("");
  }

  function removePrompt(i: number) {
    setDraftPrompts(prev => prev.filter((_, idx) => idx !== i));
  }

  function updateDraftPrompt(i: number, val: string) {
    setDraftPrompts(prev => prev.map((p, idx) => idx === i ? val : p));
  }

  function tryUnlock() {
    if (codeInput.toLowerCase().trim() === SETTINGS_CODE) {
      setUnlocked(true);
      setCodeError(false);
    } else {
      setCodeError(true);
      setCodeInput("");
    }
  }

  function copyResult() {
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const hasPrompts = savedPrompts.length > 0;
  const cycleComplete = hasPrompts && queueRemaining === 0;

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Email Opener</h2>
          <p className="text-sm text-gray-500 mt-0.5">Picks a random opener each time — cycles through all before repeating.</p>
        </div>
        <button
          onClick={() => { setSettingsOpen(s => !s); setCodeInput(""); setCodeError(false); }}
          className="text-xs text-gray-500 hover:text-gray-300 border border-white/10 hover:border-white/20 rounded-xl px-3 py-1.5 transition-all"
        >⚙ Settings</button>
      </div>

      {/* Settings panel */}
      {settingsOpen && (
        <div className="mb-6 bg-white/3 border border-white/8 rounded-2xl p-5">
          {!unlocked ? (
            <div className="flex flex-col items-center gap-4 py-4">
              <p className="text-sm text-gray-400">Enter the code word to edit settings</p>
              <div className="flex gap-2 w-full max-w-xs">
                <input
                  type="password"
                  autoFocus
                  value={codeInput}
                  onChange={e => { setCodeInput(e.target.value); setCodeError(false); }}
                  onKeyDown={e => { if (e.key === "Enter") tryUnlock(); }}
                  placeholder="Code word…"
                  className={`flex-1 bg-white/5 border ${codeError ? "border-red-500/60" : "border-white/10"} rounded-xl px-4 py-2 text-white text-sm outline-none focus:border-purple-500/50 transition-colors`}
                />
                <button onClick={tryUnlock} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm transition-colors">Unlock</button>
              </div>
              {codeError && <p className="text-xs text-red-400">Incorrect code word</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">Email Openers</p>
                <p className="text-xs text-gray-600 mb-4">Write each email opener as the actual text you want to send. Generate picks one at random, cycling through all before repeating.</p>

                {/* Existing prompts */}
                <div className="flex flex-col gap-2 mb-3">
                  {draftPrompts.map((p, i) => (
                    <div key={i} className="flex gap-2 items-start">
                      <textarea
                        value={p}
                        onChange={e => updateDraftPrompt(i, e.target.value)}
                        rows={3}
                        className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-purple-500/50 transition-colors resize-none"
                      />
                      <button
                        onClick={() => removePrompt(i)}
                        className="mt-1 text-gray-600 hover:text-red-400 transition-colors text-lg leading-none px-1"
                        title="Remove"
                      >×</button>
                    </div>
                  ))}
                </div>

                {/* Add new prompt */}
                <div className="flex gap-2 items-start">
                  <textarea
                    value={newPromptText}
                    onChange={e => setNewPromptText(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addPrompt(); }}
                    rows={3}
                    placeholder="Add a new opener… (e.g. I just had to tell you about the woman I saw at the coffee shop this morning…)"
                    className="flex-1 bg-white/5 border border-white/10 border-dashed rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-purple-500/50 transition-colors resize-none placeholder:text-gray-700"
                  />
                  <button
                    onClick={addPrompt}
                    disabled={!newPromptText.trim()}
                    className="mt-1 text-gray-500 hover:text-purple-400 disabled:opacity-30 transition-colors text-xl leading-none px-1"
                    title="Add prompt"
                  >+</button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => savePrompts(draftPrompts)}
                  disabled={saving}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-sm transition-all"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
                {saveMsg && <span className="text-xs text-green-400">{saveMsg}</span>}
                <button onClick={() => { setUnlocked(false); setSettingsOpen(false); }} className="ml-auto text-xs text-gray-600 hover:text-gray-400 transition-colors">Lock & Close</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* No openers warning */}
      {!hasPrompts && !settingsOpen && (
        <div className="mb-5 bg-amber-500/8 border border-amber-500/20 rounded-2xl px-5 py-4 text-sm text-amber-400/80">
          No openers added yet — open <button onClick={() => setSettingsOpen(true)} className="underline hover:text-amber-300 transition-colors">Settings</button> to add some.
        </div>
      )}

      {/* Cycle complete notice */}
      {cycleComplete && !settingsOpen && (
        <div className="mb-5 bg-purple-500/8 border border-purple-500/20 rounded-2xl px-5 py-3 text-sm text-purple-400/80">
          All {savedPrompts.length} prompts used — next generate starts a new cycle.
        </div>
      )}

      {/* Queue progress */}
      {hasPrompts && !cycleComplete && (
        <div className="mb-4 flex items-center gap-2">
          <div className="flex-1 h-1 bg-white/6 rounded-full overflow-hidden">
            <div
              className="h-full bg-purple-500/50 rounded-full transition-all duration-500"
              style={{ width: `${((savedPrompts.length - queueRemaining) / savedPrompts.length) * 100}%` }}
            />
          </div>
          <span className="text-xs text-gray-600">{savedPrompts.length - queueRemaining}/{savedPrompts.length}</span>
        </div>
      )}

      {/* Generate button */}
      <button
        onClick={generate}
        disabled={!hasPrompts}
        className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-2xl text-sm font-medium transition-all flex items-center justify-center gap-2 mb-5"
      >
        {result ? "↻ Next Opener" : "Show Opener"}
      </button>

      {/* Result */}
      {result && (
        <div className="bg-white/3 border border-purple-500/20 rounded-2xl p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs text-purple-400/80 uppercase tracking-widest">Opener</p>
            <button
              onClick={copyResult}
              className="text-xs text-gray-500 hover:text-gray-300 border border-white/10 hover:border-white/20 rounded-lg px-3 py-1 transition-all"
            >{copied ? "✓ Copied" : "Copy"}</button>
          </div>
          <p className="text-gray-100 text-base leading-relaxed whitespace-pre-wrap">{result}</p>
        </div>
      )}

      {/* History */}
      {history.length > 1 && (
        <div>
          <p className="text-xs text-gray-600 uppercase tracking-widest mb-3">Previous generations</p>
          <div className="flex flex-col gap-2">
            {history.slice(1).map((h, i) => (
              <div
                key={i}
                className="bg-white/2 border border-white/6 rounded-xl px-4 py-3 cursor-pointer hover:border-white/12 transition-all"
                onClick={() => { setResult(h); setCopied(false); }}
              >
                <p className="text-sm text-gray-500 line-clamp-2 leading-snug">{h}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Share link helpers ────────────────────────────────────────────────────────

type AppTab = "tracker" | "ideas" | "stories" | "videos" | "experiences" | "meditation" | "hotthoughts" | "streaks" | "emails" | "photos" | "emailai";
const VALID_TABS: AppTab[] = ["tracker","ideas","stories","videos","experiences","meditation","hotthoughts","streaks","emails","photos","emailai"];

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
  return VALID_TABS.includes(p as AppTab) ? (p as AppTab) : "tracker";
}
function getInitialItemId(): string | undefined {
  return new URLSearchParams(window.location.search).get("item") ?? undefined;
}

export default function Home() {
  const { isLoading: authLoading, isAuthenticated, login, logout } = useAuth();
  const [tab, setTab] = useState<AppTab>(getInitialTab);
  const [deepLinkItemId] = useState<string | undefined>(getInitialItemId);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [categories, setCategories] = useState<IdeaCategory[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [showIdeaPicker, setShowIdeaPicker] = useState(false);
  const [pickedIdea, setPickedIdea] = useState<Idea | null>(null);
  const [periodLogs, setPeriodLogs] = useState<PeriodLog[]>([]);
  const [showPeriodModal, setShowPeriodModal] = useState(false);

  const BASE_URL = import.meta.env.BASE_URL;

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api.getEntries(),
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

  const refreshIdeas = useCallback(async () => {
    if (tab === "tracker") {
      const [loadedIdeas, loadedCats] = await Promise.all([api.getIdeas(), api.getCategories()]);
      setIdeas(loadedIdeas);
      setCategories(loadedCats);
    }
  }, [tab]);

  useEffect(() => {
    if (tab === "tracker" && isAuthenticated) refreshIdeas();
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
    const saved = await api.createEntry(entry);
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
    return <LoginScreen login={login} />;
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

        {/* Tab Switcher */}
        <div className="flex gap-1 mb-8 bg-white/5 border border-white/8 rounded-2xl p-1 w-fit">
          {(["tracker", "ideas", "stories", "videos", "experiences", "meditation", "hotthoughts", "streaks", "emails", "photos", "emailai"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-5 py-2 rounded-xl text-sm font-medium transition-all ${
                tab === t
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {t === "tracker" ? "📊 Tracker" : t === "ideas" ? "💡 Ideas Bank" : t === "stories" ? "📖 Stories" : t === "videos" ? "🎬 Videos" : t === "experiences" ? "✨ Experiences" : t === "meditation" ? "🧘 Meditation" : t === "hotthoughts" ? "🔥 Hot Thoughts" : t === "streaks" ? "🏆 Streaks" : t === "emails" ? "📬 Emails" : t === "photos" ? "📷 Photos" : "✉️ Email AI"}
            </button>
          ))}
        </div>

        {/* ── TRACKER TAB ── */}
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
        {tab === "experiences" && <ExperiencesTab />}
        {tab === "meditation" && <MeditationTab />}
        {tab === "hotthoughts" && <HotThoughtsTab />}
        {tab === "streaks" && <StreaksTab />}
        {tab === "emails" && <EmailsTab />}
        {tab === "photos" && <PhotosTab initialItemId={deepLinkItemId} />}
        {tab === "emailai" && <EmailAITab />}
      </div>
    </div>
  );
}
