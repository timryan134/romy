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

export async function learnFromConversation(
  owner: "tim" | "mikenzie",
  userMessage: string,
  romyReply: string,
): Promise<void> {
  const prompt = `You are analyzing a text message exchange between ${owner} and Romy (their household AI assistant).

User message: "${userMessage}"
Romy's reply: "${romyReply}"

Extract any information worth saving long-term. Reply ONLY with a valid JSON object in this exact shape (no markdown, no extra text):

{
  "reminder": {
    "description": "short description of what to remind about",
    "frequency": "daily" | "weekly" | "monthly",
    "dayOfWeek": 0-6 (0=Sun) or null if not weekly,
    "daysBefore": 1
  } | null,
  "profileUpdate": "brief markdown text to append to ${owner}'s profile (1-3 bullet points max)" | null
}

Only extract a reminder if the user explicitly asked to be reminded about something. Only extract a profileUpdate if there's a meaningful new fact worth remembering (preference, important date, household info). Return null for fields where nothing applies.`;

  let extracted: { reminder: any; profileUpdate: string | null } = {
    reminder: null,
    profileUpdate: null,
  };

  try {
    const resp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 250,
      messages: [{ role: "user", content: prompt }],
    });
    const raw = resp.choices[0]?.message?.content?.trim() ?? "{}";
    // Strip markdown code fences if present
    const cleaned = raw.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "").trim();
    extracted = JSON.parse(cleaned);
  } catch (err) {
    console.error("[romy-learn] extraction parse error:", err);
    return;
  }

  // Save reminder to structured table
  if (extracted.reminder) {
    try {
      await db.insert(romyRemindersTable).values({
        owner,
        description: extracted.reminder.description,
        frequency: extracted.reminder.frequency ?? "weekly",
        dayOfWeek: extracted.reminder.dayOfWeek ?? null,
        daysBefore: extracted.reminder.daysBefore ?? 1,
        active: true,
      });

      // Also write to the person's doc
      const doc = await getOrCreateDoc(owner);
      const dayLabel = extracted.reminder.dayOfWeek != null
        ? DAY_NAMES[extracted.reminder.dayOfWeek]
        : extracted.reminder.frequency;
      const line = `- **${extracted.reminder.description}** — every ${dayLabel}`;
      const updated = appendToSection(doc.content, "Reminders", line);
      await upsertDoc(owner, updated);
      console.log(`[romy-learn] saved reminder for ${owner}: ${extracted.reminder.description}`);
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
