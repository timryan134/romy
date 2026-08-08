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

  if (r.isOneTime) {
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
  } else if (r.frequency === "monthly" && r.dayOfWeek != null) {
    parts.push(`monthly`);
  } else {
    parts.push("recurring");
  }

  if (r.reminderTime) {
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
      "description": "clear description of what to remind about",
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

Rules for reminders:
- Only extract reminders if the user explicitly asked to be reminded about something AND Romy confirmed she would set it.
- If the user asked for both a night-before AND a morning reminder for the same event, create TWO separate reminder objects (one with daysBefore=1 reminderTime="21:00", one with daysBefore=0 and the requested morning time).
- For "in X minutes/hours" requests, set isOneTime=true and calculate dueAt from the current time.
- For weekly recurring: set frequency="weekly" and dayOfWeek to the correct day number.
- For one-time reminders: set isOneTime=true, dueAt to the target datetime, frequency=null.
- reminderTime should be "HH:MM" in 24h. "7am"="07:00", "night before"="21:00", "morning"="08:00".
- If no time was specified, set reminderTime=null.
- If Romy was still asking clarifying questions and did NOT confirm the reminder, do NOT extract it.
- Return an empty array [] if no reminders were confirmed.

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
        frequency: reminder.frequency ?? null,
        dayOfWeek: reminder.dayOfWeek ?? null,
        daysBefore: reminder.daysBefore ?? 0,
        reminderTime: reminder.reminderTime ?? null,
        isOneTime: reminder.isOneTime ?? false,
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
