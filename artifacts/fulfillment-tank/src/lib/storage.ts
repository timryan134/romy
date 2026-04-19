export interface VideoLink {
  id: string;
  userId: string;
  title: string;
  url: string;
  description: string | null;
  body: string | null;
  categoryId: string | null;
  thumbnailPath: string | null;
  isFavorite: number;
  createdAt: number;
  updatedAt: number | null;
}

export interface HotThought {
  id: string;
  userId: string;
  text: string;
  videoPath: string | null;
  sortOrder: number;
  createdAt: number;
}

export interface MeditationStage {
  id: string;
  userId: string;
  prompt: string;
  durationSeconds: number;
  stageType: string;
  contentTypes: string;
  sortOrder: number;
  createdAt: number;
}

export interface Experience {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  rating: number | null;
  categoryId: string | null;
  onTable: number;
  sortOrder: number;
  createdAt: number;
  updatedAt: number | null;
}

export interface ExperienceCategory {
  id: string;
  name: string;
  createdAt: number;
}

export interface PeriodLog {
  id: string;
  date: string;
  createdAt: number;
}

export interface LinkCategory {
  id: string;
  name: string;
  createdAt: number;
}

export interface LogEntry {
  id: string;
  date: string;
  eventType: EventType;
  label: string;
  value: number;
  note?: string;
  ideaId?: string | null;
}

export type EventType =
  | "extreme"
  | "intense"
  | "good"
  | "low"
  | "none"
  | "softmiss"
  | "rejection";

export interface DayRecord {
  date: string;
  entries: LogEntry[];
  totalAdded: number;
  level: number;
  status: TankStatus;
}

export type TankStatus = "Fulfilled" | "Stable" | "Low" | "Empty";

export const EVENT_TYPES: Record<
  EventType,
  { label: string; description: string; value: number; color: string; short: string }
> = {
  extreme: {
    label: "Extreme / Peak / Highly Novel Experience",
    description: "Extremely intense, highly novel, especially memorable, or \"next-level\" shared experiences. Real life experiences.",
    value: 100,
    color: "#f0abfc",
    short: "Extreme",
  },
  intense: {
    label: "Intense / Very Passionate / Mutual / Novel",
    description: "Passionate, extremely connective sex, or novel experiences, or fantasy nights.",
    value: 50,
    color: "#a855f7",
    short: "Intense",
  },
  good: {
    label: "Good Mutual",
    description: "Mutual, connective sex.",
    value: 30,
    color: "#22d3ee",
    short: "Good",
  },
  low: {
    label: "Low Connection / Solo / Weak",
    description: "Solo release, or lower-impact experiences.",
    value: 10,
    color: "#6366f1",
    short: "Low",
  },
  none: {
    label: "No Intimacy Day",
    description: "Use for neutral days with no intimacy event.",
    value: 0,
    color: "#6b7280",
    short: "None",
  },
  softmiss: {
    label: "Soft Miss / Mismatch",
    description: "Missed connection without major emotional damage, like one person being tired or it just not lining up.",
    value: -10,
    color: "#fb923c",
    short: "Soft Miss",
  },
  rejection: {
    label: "Rejection / Disconnect",
    description: "Emotionally negative, distancing, or painful disconnect experiences.",
    value: -30,
    color: "#ef4444",
    short: "Rejection",
  },
};

export interface Idea {
  id: string;
  title: string;
  details?: string;
  categoryId?: string | null;
  usedAt?: number | null;
  createdAt: number;
}

export interface IdeaCategory {
  id: string;
  name: string;
  createdAt: number;
}

export interface Story {
  id: string;
  title: string;
  description?: string | null;
  body: string;
  categoryId?: string | null;
  createdAt: number;
  updatedAt?: number | null;
}

export interface StoryCategory {
  id: string;
  name: string;
  createdAt: number;
}

export const IDEAS_STORAGE_KEY = "fulfillment_tank_ideas";

export function loadIdeas(): Idea[] {
  try {
    const raw = localStorage.getItem(IDEAS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveIdeas(ideas: Idea[]): void {
  localStorage.setItem(IDEAS_STORAGE_KEY, JSON.stringify(ideas));
}

export const DECAY_PER_DAY = 8;
export const INITIAL_LEVEL = 50;
export const STORAGE_KEY = "fulfillment_tank_entries";

export function getStatus(level: number): TankStatus {
  if (level >= 80) return "Fulfilled";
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
