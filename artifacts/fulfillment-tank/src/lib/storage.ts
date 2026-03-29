export interface LogEntry {
  id: string;
  date: string;
  eventType: EventType;
  label: string;
  value: number;
  note?: string;
}

export type EventType =
  | "intense"
  | "good"
  | "low"
  | "rejection"
  | "none";

export interface DayRecord {
  date: string;
  entries: LogEntry[];
  totalAdded: number;
  level: number;
  status: TankStatus;
}

export type TankStatus = "Satisfied" | "Stable" | "Low" | "Empty";

export const EVENT_TYPES: Record<EventType, { label: string; value: number; color: string }> = {
  intense: { label: "Intense / Very Passionate / Mutual / Novel", value: 50, color: "#a855f7" },
  good: { label: "Good Mutual", value: 30, color: "#22d3ee" },
  low: { label: "Low Connection / Solo / Weak", value: 10, color: "#6366f1" },
  rejection: { label: "Rejection / Bad Disconnect", value: -20, color: "#ef4444" },
  none: { label: "No Intimacy Day", value: 0, color: "#6b7280" },
};

export const DECAY_PER_DAY = 12;
export const INITIAL_LEVEL = 50;
export const STORAGE_KEY = "fulfillment_tank_entries";

export function getStatus(level: number): TankStatus {
  if (level >= 80) return "Satisfied";
  if (level >= 50) return "Stable";
  if (level >= 20) return "Low";
  return "Empty";
}

export function loadEntries(): LogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveEntries(entries: LogEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayString(): string {
  return toDateString(new Date());
}

export function daysBetween(fromDate: string, toDate: string): number {
  const from = new Date(fromDate + "T00:00:00");
  const to = new Date(toDate + "T00:00:00");
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function calculateHistory(entries: LogEntry[]): DayRecord[] {
  if (entries.length === 0) {
    const today = todayString();
    return [
      {
        date: today,
        entries: [],
        totalAdded: 0,
        level: INITIAL_LEVEL,
        status: getStatus(INITIAL_LEVEL),
      },
    ];
  }

  const grouped: Record<string, LogEntry[]> = {};
  for (const entry of entries) {
    if (!grouped[entry.date]) grouped[entry.date] = [];
    grouped[entry.date].push(entry);
  }

  const allDates = Object.keys(grouped).sort();
  const today = todayString();

  const startDate = allDates[0];
  const endDate = today > allDates[allDates.length - 1] ? today : allDates[allDates.length - 1];

  const records: DayRecord[] = [];
  let currentLevel = INITIAL_LEVEL;

  const startDay = new Date(startDate + "T00:00:00");
  const endDay = new Date(endDate + "T00:00:00");

  for (let d = new Date(startDay); d <= endDay; d.setDate(d.getDate() + 1)) {
    const dateStr = toDateString(d);
    const dayEntries = grouped[dateStr] || [];

    if (dateStr !== startDate) {
      currentLevel = Math.max(0, currentLevel - DECAY_PER_DAY);
    }

    const totalAdded = dayEntries.reduce((sum, e) => sum + e.value, 0);
    currentLevel = Math.min(100, Math.max(0, currentLevel + totalAdded));

    records.push({
      date: dateStr,
      entries: dayEntries,
      totalAdded,
      level: Math.round(currentLevel),
      status: getStatus(currentLevel),
    });
  }

  return records;
}
