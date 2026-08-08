/**
 * Shared helpers for Romy's persistent memory (markdown docs + reminders).
 */
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, romyDocsTable, romyRemindersTable, romySettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// ── Default doc templates ─────────────────────────────────────────────────────

const DEFAULT_DOCS: Record<string, { title: string; content: string }> = {
  tim: {
    title: "Tim",
    content: `# Tim

## Profile
Tim Ryan — tracking personal fulfillment, relationship health, and household responsibilities.

## Preferences

## Reminders

## Notes
`,
  },
  mikenzie: {
    title: "Mikenzie",
    content: `# Mikenzie

## Profile
Mikenzie — weekly goals: alone time (1x), game night (1x), physical touch (2x).

## Preferences

## Reminders

## Notes
`,
  },
  household: {
    title: "Household",
    content: `# Household

## Routines

## Rules

## Notes
`,
  },
};

// ── Get or create a doc ───────────────────────────────────────────────────────

export async function getOrCreateDoc(slug: string) {
  const [existing] = await db.select().from(romyDocsTable).where(eq(romyDocsTable.slug, slug));
  if (existing) return existing;

  const def = DEFAULT_DOCS[slug] ?? { title: slug, content: `# ${slug}\n\n` };
  const [created] = await db.insert(romyDocsTable).values({
    slug,
    title: def.title,
    content: def.content,
  }).returning();
  return created;
}

// ── Upsert doc content ────────────────────────────────────────────────────────

export async function upsertDoc(slug: string, content: string) {
  const existing = await db.select().from(romyDocsTable).where(eq(romyDocsTable.slug, slug));
  if (existing.length > 0) {
    await db.update(romyDocsTable)
      .set({ content, updatedAt: new Date() })
      .where(eq(romyDocsTable.slug, slug));
  } else {
    const def = DEFAULT_DOCS[slug];
    await db.insert(romyDocsTable).values({
      slug,
      title: def?.title ?? slug,
      content,
    });
  }
}

// ── Append text to a section in a doc ────────────────────────────────────────

export function appendToSection(content: string, section: string, text: string): string {
  const header = `## ${section}`;
  if (content.includes(header)) {
    return content.replace(header, `${header}\n${text}`);
  }
  return content + `\n\n${header}\n${text}`;
}

// ── Settings ──────────────────────────────────────────────────────────────────

export async function buildSettingsContext(): Promise<string> {
  const rows = await db.select().from(romySettingsTable);
  if (!rows.length) return "";
  const lines = rows
    .filter(r => r.value.trim())
    .map(r => `${r.key}: ${r.value}`);
  return lines.length ? `HOUSEHOLD SETTINGS:\n${lines.join("\n")}` : "";
}

export async function getSetting(key: string): Promise<string> {
  const [row] = await db.select().from(romySettingsTable).where(eq(romySettingsTable.key, key));
  return row?.value ?? "";
}

export async function setSetting(key: string, value: string): Promise<void> {
  const existing = await db.select().from(romySettingsTable).where(eq(romySettingsTable.key, key));
  if (existing.length) {
    await db.update(romySettingsTable).set({ value, updatedAt: new Date() }).where(eq(romySettingsTable.key, key));
  } else {
    await db.insert(romySettingsTable).values({ key, value });
  }
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.select().from(romySettingsTable);
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

// ── Learn from a conversation and update docs ─────────────────────────────────

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface ExtractedReminder {
  description: string;
  // Interval-based: every N minutes (e.g. 30 = every 30 min, 60 = every hour)
  intervalMinutes?: number | null;
  // Recurring fields
  frequency?: "daily" | "weekly" | "monthly" | null;
  dayOfWeek?: number | null;       // 0=Sun … 6=Sat
  daysBefore?: number;             // 0 = same day, 1 = night before
  reminderTime?: string | null;    // "HH:MM" 24h, e.g. "07:00", "21:00"
  // One-time fields
  isOneTime?: boolean;
  dueAt?: string | null;           // ISO 8601 datetime string
}

function formatReminderLine(r: ExtractedReminder): string {
  const parts: string[] = [];

  if (r.intervalMinutes && r.intervalMinutes > 0) {
    if (r.intervalMinutes < 60) {
      parts.push(`every ${r.intervalMinutes} minutes`);
    } else if (r.intervalMinutes % 60 === 0) {
      const hrs = r.intervalMinutes / 60;
      parts.push(`every ${hrs} hour${hrs > 1 ? "s" : ""}`);
    } else {
      parts.push(`every ${r.intervalMinutes} minutes`);
    }
  } else if (r.isOneTime) {
    if (r.dueAt) {
      try {
        const d = new Date(r.dueAt);
        parts.push(`one-time at ${d.toLocaleString()}`);
      } catch {
        parts.push("one-time");
      }
    } else {
      parts.push("one-time");
    }
  } else if (r.frequency === "daily") {
    parts.push("every day");
  } else if (r.frequency === "weekly" && r.dayOfWeek != null) {
    const timing = r.daysBefore === 1 ? "night before" : r.daysBefore === 0 ? "morning of" : `${r.daysBefore} days before`;
    parts.push(`every ${DAY_NAMES[r.dayOfWeek]} (${timing})`);
  } else if (r.frequency === "monthly") {
    parts.push(`monthly`);
  } else {
    parts.push("recurring");
  }

  if (r.reminderTime && !r.intervalMinutes) {
    const [h, m] = r.reminderTime.split(":").map(Number);
    const ampm = h >= 12 ? "pm" : "am";
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    parts.push(`at ${hour12}:${String(m ?? 0).padStart(2, "0")}${ampm}`);
  }

  return `- **${r.description}** — ${parts.join(", ")}`;
}

export async function learnFromConversation(
  owner: "tim" | "mikenzie",
  userMessage: string,
  romyReply: string,
): Promise<void> {
  const now = new Date().toISOString();

  const prompt = `You are analyzing a text message exchange between ${owner} and Romy (their household AI assistant).

Current time (ISO 8601): ${now}

User message: "${userMessage}"
Romy's reply: "${romyReply}"

Extract any information worth saving long-term. Reply ONLY with a valid JSON object in this exact shape (no markdown, no extra text):

{
  "reminders": [
    {
      "description": "detailed, specific description of exactly what Romy should remind about and why",
      "intervalMinutes": integer (e.g. 30 for every 30 min, 60 for hourly, 120 for every 2 hours) | null,
      "isOneTime": true | false,
      "dueAt": "ISO 8601 datetime if one-time, else null",
      "frequency": "daily" | "weekly" | "monthly" | null,
      "dayOfWeek": 0-6 (0=Sun) or null,
      "daysBefore": 0 (same day / morning of) | 1 (night before) | integer,
      "reminderTime": "HH:MM" in 24h format or null
    }
  ],
  "profileUpdate": "brief markdown text to append to ${owner}'s profile (1-3 bullet points max)" | null
}

REMINDER TYPE RULES — pick exactly one type per reminder:

TYPE 1 — INTERVAL (every X minutes/hours):
  Use when user says "every 30 min", "every hour", "every 2 hours", etc.
  Set intervalMinutes = the number (30, 60, 120…), frequency=null, isOneTime=false, dueAt=null.
  Example: "every 30 min" → intervalMinutes=30

TYPE 2 — ONE-TIME (fires once at a specific time):
  Use when user says "in 2 hours", "tomorrow at 3pm", "at 6pm tonight", etc.
  Set isOneTime=true, dueAt=ISO datetime calculated from now, intervalMinutes=null, frequency=null.
  Example: "in 2 hours" → isOneTime=true, dueAt=now+2h

TYPE 3 — DAILY (every day at a time):
  Set frequency="daily", reminderTime="HH:MM", isOneTime=false, intervalMinutes=null.

TYPE 4 — WEEKLY (specific day each week):
  Set frequency="weekly", dayOfWeek=0-6, reminderTime="HH:MM", daysBefore=0 or 1.
  daysBefore=1 means send the night before (e.g. Wed night for a Thu event).
  daysBefore=0 means send the morning of.

TYPE 5 — MONTHLY (specific date each month):
  Set frequency="monthly", dayOfMonth=1-31, reminderTime="HH:MM".

DESCRIPTION RULES:
- Be specific and detailed. BAD: "Updates on Mikenzie's fulfillment". GOOD: "Check Mikenzie's weekly fulfillment tracker and send Tim a summary: how many of her 3 goals (alone_time, game, physical_touch) are completed this week, her % score, and what Tim can do to help if she's below 75%."
- Include the purpose, who it's for, what action to take, and any context needed to write a useful message.

OTHER RULES:
- Only extract reminders if the user explicitly asked for one AND Romy confirmed it.
- If asked for night-before AND morning reminders, create TWO objects.
- reminderTime: "7am"="07:00", "night"="21:00", "morning"="08:00". Null if not specified.
- If Romy was still asking clarifying questions and did NOT confirm, do NOT extract.
- Return [] if no reminders confirmed.

Rules for profileUpdate:
- Only extract if there's a meaningful new fact worth remembering (preference, important date, household info, location).
- Return null if nothing applies.`;

  let extracted: { reminders: ExtractedReminder[]; profileUpdate: string | null } = {
    reminders: [],
    profileUpdate: null,
  };

  try {
    const resp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 400,
      messages: [{ role: "user", content: prompt }],
    });
    const raw = resp.choices[0]?.message?.content?.trim() ?? "{}";
    const cleaned = raw.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "").trim();
    extracted = JSON.parse(cleaned);
  } catch (err) {
    console.error("[romy-learn] extraction parse error:", err);
    return;
  }

  // Save each reminder to structured table
  const reminders = Array.isArray(extracted.reminders) ? extracted.reminders : [];
  for (const reminder of reminders) {
    if (!reminder?.description) continue;
    try {
      await db.insert(romyRemindersTable).values({
        owner,
        description: reminder.description,
        intervalMinutes: reminder.intervalMinutes ?? null,
        frequency: reminder.intervalMinutes ? null : (reminder.frequency ?? null),
        dayOfWeek: reminder.dayOfWeek ?? null,
        daysBefore: reminder.daysBefore ?? 0,
        reminderTime: reminder.intervalMinutes ? null : (reminder.reminderTime ?? null),
        isOneTime: reminder.intervalMinutes ? false : (reminder.isOneTime ?? false),
        dueAt: reminder.dueAt ? new Date(reminder.dueAt) : null,
        active: true,
      });

      // Write to the person's doc
      const doc = await getOrCreateDoc(owner);
      const line = formatReminderLine(reminder);
      const updated = appendToSection(doc.content, "Reminders", line);
      await upsertDoc(owner, updated);
      console.log(`[romy-learn] saved reminder for ${owner}: ${reminder.description}`);
    } catch (err) {
      console.error("[romy-learn] reminder save error:", err);
    }
  }

  // Append profile update to doc
  if (extracted.profileUpdate) {
    try {
      const doc = await getOrCreateDoc(owner);
      const updated = appendToSection(doc.content, "Notes", extracted.profileUpdate);
      await upsertDoc(owner, updated);
      console.log(`[romy-learn] profile update saved for ${owner}`);
    } catch (err) {
      console.error("[romy-learn] profile update error:", err);
    }
  }
}
