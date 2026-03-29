import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/useAuth";
import {
  LogEntry,
  EventType,
  DayRecord,
  Idea,
  EVENT_TYPES,
  generateId,
  todayString,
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

  const handleSave = () => {
    const def = EVENT_TYPES[eventType];
    onSave({ ...entry, eventType, label: def.label, value: def.value, note: note.trim() || undefined });
  };

  const pickIdea = (idea: Idea) => {
    setNote(idea.title + (idea.details ? ` — ${idea.details}` : ""));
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

        <div className="mb-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-gray-400 uppercase tracking-wide">Note (optional)</p>
            {ideas.length > 0 && (
              <button
                onClick={() => setShowPicker(!showPicker)}
                className="text-xs text-cyan-400 hover:text-cyan-300 border border-cyan-500/30 hover:border-cyan-400/50 px-2 py-0.5 rounded-lg transition-all"
              >
                💡 Ideas Bank
              </button>
            )}
          </div>

          {showPicker && (
            <div className="mb-2 bg-[#0d1117] border border-white/10 rounded-xl max-h-40 overflow-y-auto">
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

function IdeasBankTab() {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDetails, setEditDetails] = useState("");

  useEffect(() => {
    api.getIdeas().then(setIdeas).finally(() => setLoading(false));
  }, []);

  const addIdea = async () => {
    if (!title.trim()) return;
    const idea: Idea = {
      id: generateId(),
      title: title.trim(),
      details: details.trim() || undefined,
      createdAt: Date.now(),
    };
    const saved = await api.createIdea(idea);
    setIdeas((prev) => [saved, ...prev]);
    setTitle("");
    setDetails("");
  };

  const startEdit = (idea: Idea) => {
    setEditingId(idea.id);
    setEditTitle(idea.title);
    setEditDetails(idea.details || "");
  };

  const saveEdit = async (id: string) => {
    if (!editTitle.trim()) return;
    const original = ideas.find((i) => i.id === id);
    if (!original) return;
    const updated = { ...original, title: editTitle.trim(), details: editDetails.trim() || undefined };
    const saved = await api.updateIdea(updated);
    setIdeas((prev) => prev.map((i) => (i.id === id ? saved : i)));
    setEditingId(null);
  };

  const deleteIdea = async (id: string) => {
    await api.deleteIdea(id);
    setIdeas((prev) => prev.filter((i) => i.id !== id));
  };

  if (loading) {
    return <div className="text-center py-20 text-gray-500 text-sm">Loading…</div>;
  }

  return (
    <div>
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6 mb-6">
        <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">Add New Idea</p>
        <div className="flex flex-col gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addIdea()}
            placeholder="Idea title..."
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
          />
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Details or description (optional)..."
            rows={2}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white resize-none focus:outline-none focus:border-purple-500 transition-colors placeholder:text-gray-600"
          />
          <button
            onClick={addIdea}
            disabled={!title.trim()}
            className="self-start px-5 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-medium transition-colors"
          >
            Add to Bank
          </button>
        </div>
      </div>

      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
        <p className="text-xs text-gray-500 uppercase tracking-widest mb-4">
          Saved Ideas ({ideas.length})
        </p>

        {ideas.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-4xl mb-3">💡</p>
            <p className="text-gray-500 text-sm">Your ideas bank is empty.</p>
            <p className="text-gray-600 text-xs mt-1">Add your first idea above.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {ideas.map((idea) =>
              editingId === idea.id ? (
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
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-xs text-gray-500 hover:text-white px-3 py-1.5 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => saveEdit(idea.id)}
                      className="text-xs bg-purple-600 hover:bg-purple-500 text-white px-4 py-1.5 rounded-lg transition-colors"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={idea.id}
                  className="flex items-start justify-between bg-white/3 border border-white/8 rounded-2xl px-4 py-4 gap-3 group hover:border-white/12 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white">{idea.title}</p>
                    {idea.details && (
                      <p className="text-xs text-gray-500 mt-1 leading-relaxed">{idea.details}</p>
                    )}
                  </div>
                  <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => startEdit(idea)}
                      className="text-xs text-gray-500 hover:text-cyan-400 px-2 py-1 rounded-lg hover:bg-cyan-400/10 transition-all"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteIdea(idea.id)}
                      className="text-xs text-gray-500 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-400/10 transition-all"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Home Component ──────────────────────────────────────────────────────

export default function Home() {
  const { isLoading: authLoading, isAuthenticated, login, logout } = useAuth();
  const [tab, setTab] = useState<"tracker" | "ideas">("tracker");
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [showIdeaPicker, setShowIdeaPicker] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([api.getEntries(), api.getIdeas()])
      .then(([loadedEntries, loadedIdeas]) => {
        setEntries(loadedEntries);
        setHistory(calculateHistory(loadedEntries));
        setIdeas(loadedIdeas);
      })
      .finally(() => setDataLoading(false));
  }, [isAuthenticated]);

  const refreshIdeas = useCallback(async () => {
    if (tab === "tracker") {
      const loadedIdeas = await api.getIdeas();
      setIdeas(loadedIdeas);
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
    };
    const saved = await api.createEntry(entry);
    const next = [...entries, saved];
    setEntries(next);
    setHistory(calculateHistory(next));
    setNoteInput("");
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
    setNoteInput(idea.title + (idea.details ? ` — ${idea.details}` : ""));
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
          {(["tracker", "ideas"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-5 py-2 rounded-xl text-sm font-medium transition-all ${
                tab === t
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {t === "tracker" ? "📊 Tracker" : "💡 Ideas Bank"}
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

                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs text-gray-500">Note (optional)</label>
                      <button
                        onClick={() => setShowIdeaPicker(true)}
                        className={`text-xs border px-2 py-0.5 rounded-lg transition-all ${
                          ideas.length > 0
                            ? "text-cyan-400 border-cyan-500/30 hover:border-cyan-400/60 hover:text-cyan-300"
                            : "text-gray-600 border-white/10 cursor-default"
                        }`}
                        title={ideas.length === 0 ? "Add ideas in the Ideas Bank tab" : "Pick an idea"}
                      >
                        💡 {ideas.length > 0 ? "Pick Idea" : "Ideas Bank"}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add a note or pick from your Ideas Bank..."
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
                                  record.status === "Satisfied"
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
        {tab === "ideas" && <IdeasBankTab />}
      </div>
    </div>
  );
}
