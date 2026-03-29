import { useState, useEffect, useCallback, useRef } from "react";
import {
  LogEntry,
  EventType,
  DayRecord,
  EVENT_TYPES,
  loadEntries,
  saveEntries,
  generateId,
  toDateString,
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

function TankVisual({ level }: { level: number }) {
  const status = getStatus(level);
  const fillColor =
    level >= 80
      ? "#22d3ee"
      : level >= 50
        ? "#a855f7"
        : level >= 20
          ? "#6366f1"
          : "#ef4444";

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
          style={{
            height: `${level}%`,
            background: `linear-gradient(to top, ${fillColor}cc, ${fillColor}66)`,
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-3xl font-bold text-white drop-shadow-lg">{level}</span>
        </div>
        {[25, 50, 75].map((mark) => (
          <div
            key={mark}
            className="absolute left-0 right-0 border-t border-white/10"
            style={{ bottom: `${mark}%` }}
          />
        ))}
      </div>
      <div className={`text-lg font-semibold ${statusColor}`}>{status}</div>
    </div>
  );
}

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatShort(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface EditModalProps {
  entry: LogEntry;
  onSave: (updated: LogEntry) => void;
  onClose: () => void;
}

function EditModal({ entry, onSave, onClose }: EditModalProps) {
  const [eventType, setEventType] = useState<EventType>(entry.eventType);
  const [note, setNote] = useState(entry.note || "");

  const handleSave = () => {
    const def = EVENT_TYPES[eventType];
    onSave({
      ...entry,
      eventType,
      label: def.label,
      value: def.value,
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-[#1a1f35] border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl">
        <h2 className="text-lg font-bold text-white mb-4">Edit Entry</h2>
        <div className="mb-4">
          <p className="text-xs text-gray-400 mb-2 uppercase tracking-wide">Event Type</p>
          <div className="flex flex-col gap-2">
            {(Object.entries(EVENT_TYPES) as [EventType, (typeof EVENT_TYPES)[EventType]][]).map(
              ([key, def]) => (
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
                    {def.value > 0 ? "+" : ""}
                    {def.value}
                  </span>{" "}
                  — {def.label}
                </button>
              ),
            )}
          </div>
        </div>
        <div className="mb-5">
          <p className="text-xs text-gray-400 mb-2 uppercase tracking-wide">Note (optional)</p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white resize-none focus:outline-none focus:border-purple-500"
            rows={2}
            placeholder="Add a note..."
          />
        </div>
        <div className="flex gap-2 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors"
          >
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

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
}) => {
  if (active && payload && payload.length && label) {
    const level = payload[0].value;
    const status = getStatus(level);
    return (
      <div className="bg-[#1a1f35] border border-white/10 rounded-xl px-3 py-2 text-xs">
        <p className="text-gray-400">{formatShort(label)}</p>
        <p className="text-white font-bold">Level: {level}</p>
        <p className="text-purple-400">{status}</p>
      </div>
    );
  }
  return null;
};

export default function Home() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [selectedDate, setSelectedDate] = useState(todayString());
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const loaded = loadEntries();
    setEntries(loaded);
    setHistory(calculateHistory(loaded));
  }, []);

  const updateEntries = useCallback((newEntries: LogEntry[]) => {
    saveEntries(newEntries);
    setEntries(newEntries);
    setHistory(calculateHistory(newEntries));
  }, []);

  const addEntry = (type: EventType) => {
    const def = EVENT_TYPES[type];
    const entry: LogEntry = {
      id: generateId(),
      date: selectedDate,
      eventType: type,
      label: def.label,
      value: def.value,
      note: noteInput.trim() || undefined,
    };
    updateEntries([...entries, entry]);
    setNoteInput("");
  };

  const deleteEntry = (id: string) => {
    updateEntries(entries.filter((e) => e.id !== id));
  };

  const saveEdit = (updated: LogEntry) => {
    updateEntries(entries.map((e) => (e.id === updated.id ? updated : e)));
    setEditingEntry(null);
  };

  const resetAll = () => {
    updateEntries([]);
    setConfirmReset(false);
  };

  const today = todayString();
  const todayRecord = history.find((r) => r.date === today);
  const currentLevel = todayRecord ? todayRecord.level : 50;

  const selectedRecord = history.find((r) => r.date === selectedDate);
  const selectedEntries = entries.filter((e) => e.date === selectedDate);

  const chartData = history.map((r) => ({
    date: r.date,
    level: r.level,
  }));

  const sortedDates = [
    ...new Set(entries.map((e) => e.date)),
  ].sort((a, b) => b.localeCompare(a));

  return (
    <div className="min-h-screen bg-[#0d1117] text-white">
      {editingEntry && (
        <EditModal
          entry={editingEntry}
          onSave={saveEdit}
          onClose={() => setEditingEntry(null)}
        />
      )}

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">
              Fulfillment Tank
            </h1>
            <p className="text-gray-500 text-sm mt-1">Track your intimacy & connection over time</p>
          </div>
          <button
            onClick={() => setConfirmReset(true)}
            className="text-xs text-gray-500 hover:text-red-400 border border-white/10 hover:border-red-500/30 px-3 py-1.5 rounded-lg transition-all"
          >
            Reset All
          </button>
        </div>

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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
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
              <label className="text-xs text-gray-500 block mb-1">Note (optional)</label>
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
                    className="flex items-center justify-between px-4 py-3 rounded-xl border border-white/8 bg-white/3 hover:bg-white/8 hover:border-white/15 transition-all text-left group"
                  >
                    <span className="text-sm text-gray-300 group-hover:text-white transition-colors">
                      {def.label}
                    </span>
                    <span
                      className="text-sm font-bold ml-2 shrink-0"
                      style={{ color: def.color }}
                    >
                      {def.value > 0 ? "+" : ""}
                      {def.value}
                    </span>
                  </button>
                ),
              )}
            </div>
          </div>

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
                  <span
                    className={`text-xs ${selectedRecord.totalAdded > 0 ? "text-green-400" : "text-red-400"}`}
                  >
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
                          <span
                            className="text-xs font-bold"
                            style={{ color: def.color }}
                          >
                            {def.value > 0 ? "+" : ""}
                            {def.value}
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
                          {isToday && (
                            <span className="ml-1.5 text-xs text-cyan-500/70">today</span>
                          )}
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
                                style={{ color: EVENT_TYPES[e.eventType].color }}
                              >
                                {e.eventType === "intense"
                                  ? "Intense"
                                  : e.eventType === "good"
                                    ? "Good"
                                    : e.eventType === "low"
                                      ? "Low"
                                      : e.eventType === "rejection"
                                        ? "Rejection"
                                        : "None"}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-right">
                        {record.totalAdded !== 0 ? (
                          <span
                            className={
                              record.totalAdded > 0 ? "text-green-400" : "text-red-400"
                            }
                          >
                            {record.totalAdded > 0 ? "+" : ""}
                            {record.totalAdded}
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
      </div>
    </div>
  );
}
