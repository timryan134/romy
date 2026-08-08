/**
 * Romy Memory Engine
 * ─────────────────────────────────────────────────────────
 * Handles extraction, storage, retrieval, and privacy enforcement
 * for Romy's structured household + marriage memory system.
 *
 * Memory types:
 *   household_fact | relationship_need | preference | pattern |
 *   working_context | event | relationship_playbook
 *
 * Privacy: "shared" | "tim_private" | "kenzie_private" | "romy_internal"
 */

import { openai } from "@workspace/integrations-openai-ai-server";
import {
  db,
  romyMemoriesTable,
  romyPeopleTable,
  romyCommitmentsTable,
  romyRoutinesTable,
  romyMemoryAuditTable,
} from "@workspace/db";
import { eq, and, or, ilike, desc, gte } from "drizzle-orm";

// ── Types ─────────────────────────────────────────────────────────────────────

type Sender = "tim" | "mikenzie";

interface ExtractedMemory {
  memoryType: string;
  category?: string;
  subject?: string;
  predicate?: string;
  value?: string;
  visibility: string;
  confidence: number;
  lifespan: string;
  expiresAt?: string | null;   // ISO string for working_context
  patternStatus?: string;
}

interface ExtractedPerson {
  name: string;
  nickname?: string;
  relationshipToHousehold?: string;
  relationshipToTim?: string;
  relationshipToKenzie?: string;
  phone?: string;
  email?: string;
  notes?: string;
  confidence: number;
  visibility: string;
}

interface ExtractedCommitment {
  description: string;
  owner?: string;
  requestedBy?: string;
  relatedPeople?: string;
  dueDate?: string;
  dueTime?: string;
  location?: string;
  visibility: string;
}

interface ExtractedRoutine {
  routineName: string;
  participants?: string;
  recurrence?: string;
  expectedTime?: string;
  location?: string;
  confidence: number;
  confirmationStatus: string;
  visibility: string;
}

interface ExtractionResult {
  memories: ExtractedMemory[];
  people: ExtractedPerson[];
  commitments: ExtractedCommitment[];
  routines: ExtractedRoutine[];
  completedCommitmentDescriptions: string[];  // text snippets that mark existing loops as done
}

// ── Audit helper ──────────────────────────────────────────────────────────────

async function audit(
  action: string,
  table: string,
  id: number | string,
  source: string,
  newValue?: object,
  prevValue?: object,
  reason?: string,
) {
  try {
    await db.insert(romyMemoryAuditTable).values({
      action,
      memoryTable: table,
      memoryId: String(id),
      previousValue: prevValue ? JSON.stringify(prevValue) : null,
      newValue: newValue ? JSON.stringify(newValue) : null,
      reason: reason ?? null,
      source,
    });
  } catch {
    // non-blocking
  }
}

// ── Extraction ────────────────────────────────────────────────────────────────

export async function extractMemoriesFromConversation(
  sender: Sender,
  userMessage: string,
  romyReply: string,
): Promise<void> {
  const now = new Date().toISOString();
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const prompt = `You are Romy's memory extraction system. Analyze this SMS exchange and extract ALL information worth storing long-term.

Sender: ${sender}   (the other spouse is ${sender === "tim" ? "mikenzie" : "tim"})
Current time: ${now}

User said: "${userMessage}"
Romy replied: "${romyReply}"

Reply ONLY with a valid JSON object (no markdown):

{
  "memories": [
    {
      "memoryType": "household_fact" | "relationship_need" | "preference" | "pattern" | "working_context" | "event" | "relationship_playbook",
      "category": "children" | "home" | "pets" | "vehicles" | "shopping" | "family" | "intimacy" | "communication" | "health" | "other",
      "subject": "who/what this is about",
      "predicate": "the relationship or attribute",
      "value": "the value or description",
      "visibility": "shared" | "${sender}_private" | "romy_internal",
      "confidence": 0.0–1.0,
      "lifespan": "permanent" | "long_term" | "temporary" | "event",
      "expiresAt": "ISO datetime or null — required if lifespan=temporary",
      "patternStatus": "hypothesis" | "emerging_pattern" | "strong_pattern" | null
    }
  ],
  "people": [
    {
      "name": "full or common name",
      "nickname": "optional",
      "relationshipToHousehold": "son | daughter | parent | friend | doctor | contractor | babysitter | neighbor | teacher | other",
      "relationshipToTim": "optional",
      "relationshipToKenzie": "optional",
      "phone": "optional",
      "email": "optional",
      "notes": "any relevant detail",
      "confidence": 0.0–1.0,
      "visibility": "shared" | "${sender}_private"
    }
  ],
  "commitments": [
    {
      "description": "what was committed to, specific and actionable",
      "owner": "tim" | "mikenzie" | "both",
      "requestedBy": "${sender}" or the other spouse,
      "relatedPeople": "comma-separated names",
      "dueDate": "YYYY-MM-DD or null",
      "dueTime": "HH:MM or null",
      "location": "optional",
      "visibility": "shared" | "${sender}_private"
    }
  ],
  "routines": [
    {
      "routineName": "descriptive name for the routine",
      "participants": "comma-separated",
      "recurrence": "daily | weekly:mon | weekly:thu | monthly:1 | etc.",
      "expectedTime": "HH:MM or null",
      "location": "optional",
      "confidence": 0.0–1.0,
      "confirmationStatus": "confirmed" | "inferred",
      "visibility": "shared"
    }
  ],
  "completedCommitmentDescriptions": [
    "short description of a commitment that was just marked done, e.g. 'picked up Bear from school'"
  ]
}

EXTRACTION RULES:

MEMORIES:
- household_fact: stable/semi-stable facts about how the house operates (trash day, school, doctor, etc.)
- relationship_need: what helps a person feel loved, connected, fulfilled
- preference: likes/dislikes (restaurants, activities, communication style)
- pattern: recurring behavior Romy has noticed — confidence ≤ 0.7 unless repeated many times
- working_context: temporary state ("Tim is traveling today") — set expiresAt to end of today
- event: something that happened (date night, conflict, pickup done)
- relationship_playbook: advice on how to support this person

PRIVACY:
- If ${sender} says something about themselves that is personal/sensitive: "${sender}_private"
- If the information is about household logistics: "shared"
- If Romy is noting something she observed but neither asked about: "romy_internal"
- NEVER mark something as the OTHER spouse's private info if they didn't tell you

PEOPLE:
- Only extract if a new person is mentioned who Romy likely doesn't know yet
- Be conservative — don't extract Tim or Kenzie as "new people"

COMMITMENTS:
- Detect phrases like "I'll...", "I can...", "We need to...", "Can you...", "Remind me to..."
- Only create if there is a clear future obligation

QUALITY BAR:
- "lol", "ok", "thanks", "sounds good" → extract nothing
- Before saving, ask: "Will knowing this later help Romy understand the family, operate the household, or support the relationship?"
- Return empty arrays [] if nothing qualifies

Do NOT extract reminders (those are handled separately). Focus on long-term knowledge.`;

  let result: ExtractionResult = {
    memories: [],
    people: [],
    commitments: [],
    routines: [],
    completedCommitmentDescriptions: [],
  };

  try {
    const resp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 1000,
      messages: [{ role: "user", content: prompt }],
    });
    const raw = resp.choices[0]?.message?.content?.trim() ?? "{}";
    const cleaned = raw.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "").trim();
    result = JSON.parse(cleaned);
  } catch (err) {
    console.error("[romy-memory] extraction error:", err);
    return;
  }

  // ── Save memories ──────────────────────────────────────────────────────────
  for (const m of result.memories ?? []) {
    if (!m.memoryType || !m.value) continue;
    try {
      const [row] = await db.insert(romyMemoriesTable).values({
        memoryType: m.memoryType,
        category: m.category ?? null,
        subject: m.subject ?? null,
        predicate: m.predicate ?? null,
        value: m.value,
        visibility: m.visibility ?? "shared",
        confidence: Math.min(1, Math.max(0, m.confidence ?? 0.8)),
        source: sender,
        lifespan: m.lifespan ?? "long_term",
        expiresAt: m.expiresAt ? new Date(m.expiresAt) : null,
        patternStatus: m.patternStatus ?? null,
        active: "true",
      }).returning();
      await audit("create", "romy_memories", row.id, sender, m);
      console.log(`[romy-memory] saved ${m.memoryType}: ${m.subject} → ${m.predicate} = ${m.value}`);
    } catch (err) {
      console.error("[romy-memory] memory save error:", err);
    }
  }

  // ── Save people ────────────────────────────────────────────────────────────
  for (const p of result.people ?? []) {
    if (!p.name) continue;
    try {
      // Check if person already exists (case-insensitive)
      const existing = await db.select().from(romyPeopleTable)
        .where(ilike(romyPeopleTable.name, p.name))
        .limit(1);
      if (existing.length > 0) {
        // Update if we got new info
        await db.update(romyPeopleTable).set({
          relationshipToHousehold: p.relationshipToHousehold ?? existing[0].relationshipToHousehold,
          relationshipToTim: p.relationshipToTim ?? existing[0].relationshipToTim,
          relationshipToKenzie: p.relationshipToKenzie ?? existing[0].relationshipToKenzie,
          phone: p.phone ?? existing[0].phone,
          email: p.email ?? existing[0].email,
          notes: p.notes ? `${existing[0].notes ?? ""}\n${p.notes}`.trim() : existing[0].notes,
          confidence: Math.max(existing[0].confidence ?? 0, p.confidence ?? 0.9),
          updatedAt: new Date(),
        }).where(eq(romyPeopleTable.id, existing[0].id));
        await audit("update", "romy_people", existing[0].id, sender, p);
      } else {
        const [row] = await db.insert(romyPeopleTable).values({
          name: p.name,
          nickname: p.nickname ?? null,
          relationshipToHousehold: p.relationshipToHousehold ?? null,
          relationshipToTim: p.relationshipToTim ?? null,
          relationshipToKenzie: p.relationshipToKenzie ?? null,
          phone: p.phone ?? null,
          email: p.email ?? null,
          notes: p.notes ?? null,
          confidence: p.confidence ?? 0.9,
          source: sender,
          visibility: p.visibility ?? "shared",
        }).returning();
        await audit("create", "romy_people", row.id, sender, p);
        console.log(`[romy-memory] saved person: ${p.name} (${p.relationshipToHousehold})`);
      }
    } catch (err) {
      console.error("[romy-memory] person save error:", err);
    }
  }

  // ── Save commitments ───────────────────────────────────────────────────────
  for (const c of result.commitments ?? []) {
    if (!c.description) continue;
    try {
      const [row] = await db.insert(romyCommitmentsTable).values({
        description: c.description,
        owner: c.owner ?? sender,
        requestedBy: c.requestedBy ?? null,
        relatedPeople: c.relatedPeople ?? null,
        dueDate: c.dueDate ?? null,
        dueTime: c.dueTime ?? null,
        location: c.location ?? null,
        status: "open",
        visibility: c.visibility ?? "shared",
        source: sender,
      }).returning();
      await audit("create", "romy_commitments", row.id, sender, c);
      console.log(`[romy-memory] saved commitment: ${c.description}`);
    } catch (err) {
      console.error("[romy-memory] commitment save error:", err);
    }
  }

  // ── Save routines ──────────────────────────────────────────────────────────
  for (const r of result.routines ?? []) {
    if (!r.routineName) continue;
    try {
      const existing = await db.select().from(romyRoutinesTable)
        .where(ilike(romyRoutinesTable.routineName, r.routineName))
        .limit(1);
      if (existing.length > 0) {
        await db.update(romyRoutinesTable).set({
          confidence: Math.max(existing[0].confidence ?? 0, r.confidence ?? 0.8),
          lastObservedAt: new Date(),
          updatedAt: new Date(),
          confirmationStatus: r.confirmationStatus === "confirmed" ? "confirmed" : existing[0].confirmationStatus,
        }).where(eq(romyRoutinesTable.id, existing[0].id));
        await audit("update", "romy_routines", existing[0].id, sender, r);
      } else {
        const [row] = await db.insert(romyRoutinesTable).values({
          routineName: r.routineName,
          participants: r.participants ?? null,
          recurrence: r.recurrence ?? null,
          expectedTime: r.expectedTime ?? null,
          location: r.location ?? null,
          confidence: r.confidence ?? 0.8,
          confirmationStatus: r.confirmationStatus ?? "inferred",
          visibility: r.visibility ?? "shared",
          source: sender,
          lastObservedAt: new Date(),
        }).returning();
        await audit("create", "romy_routines", row.id, sender, r);
        console.log(`[romy-memory] saved routine: ${r.routineName}`);
      }
    } catch (err) {
      console.error("[romy-memory] routine save error:", err);
    }
  }

  // ── Mark completed open loops ──────────────────────────────────────────────
  for (const desc of result.completedCommitmentDescriptions ?? []) {
    try {
      const open = await db.select().from(romyCommitmentsTable)
        .where(eq(romyCommitmentsTable.status, "open"))
        .limit(20);
      // Simple keyword match
      const match = open.find(c =>
        desc.toLowerCase().split(" ").some(w => w.length > 4 && c.description.toLowerCase().includes(w))
      );
      if (match) {
        await db.update(romyCommitmentsTable)
          .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
          .where(eq(romyCommitmentsTable.id, match.id));
        await audit("update", "romy_commitments", match.id, sender, { status: "completed" }, { status: "open" }, `Completed: ${desc}`);
      }
    } catch {}
  }
}

// ── Retrieval ─────────────────────────────────────────────────────────────────

/**
 * Fetch memories relevant to a message and format them as context for Romy.
 * Enforces privacy: only shared + sender's own private memories.
 */
export async function getRelevantMemoryContext(
  sender: Sender,
  messageText: string,
): Promise<string> {
  const allowedVisibility = ["shared", `${sender}_private`, "romy_internal"];
  const parts: string[] = [];

  try {
    // Extract keywords from the message (names, topics)
    const words = messageText.toLowerCase().split(/\W+/).filter(w => w.length > 3);

    // ── People mentioned in message ──────────────────────────────────────────
    const allPeople = await db.select().from(romyPeopleTable)
      .where(eq(romyPeopleTable.active, "true"));

    const relevantPeople = allPeople.filter(p =>
      allowedVisibility.includes(p.visibility) &&
      (words.some(w => p.name.toLowerCase().includes(w) || (p.nickname ?? "").toLowerCase().includes(w)))
    );

    if (relevantPeople.length > 0) {
      parts.push("KNOWN PEOPLE:");
      for (const p of relevantPeople) {
        const rel = [p.relationshipToHousehold, p.phone ? `📞 ${p.phone}` : null, p.notes].filter(Boolean).join(" | ");
        parts.push(`  • ${p.name}${p.nickname ? ` (${p.nickname})` : ""}: ${rel}`);
      }
    }

    // ── Recent active memories ───────────────────────────────────────────────
    const now = new Date();
    const allMemories = await db.select().from(romyMemoriesTable)
      .where(eq(romyMemoriesTable.active, "true"))
      .orderBy(desc(romyMemoriesTable.updatedAt))
      .limit(200);

    const relevant = allMemories.filter(m => {
      if (!allowedVisibility.includes(m.visibility)) return false;
      if (m.expiresAt && new Date(m.expiresAt) < now) return false;  // expired working context
      if (parseFloat(m.confidence as unknown as string) < 0.5) return false;

      // Topic relevance: keyword match on subject/predicate/value/category
      const text = `${m.subject ?? ""} ${m.predicate ?? ""} ${m.value ?? ""} ${m.category ?? ""}`.toLowerCase();
      const topicMatch = words.some(w => text.includes(w));
      const highImportance = ["relationship_need", "relationship_playbook", "working_context"].includes(m.memoryType);
      return topicMatch || (highImportance && m.memoryType === "working_context");
    }).slice(0, 20);

    if (relevant.length > 0) {
      const byType: Record<string, typeof relevant> = {};
      for (const m of relevant) {
        (byType[m.memoryType] ??= []).push(m);
      }

      for (const [type, items] of Object.entries(byType)) {
        const label = {
          household_fact: "HOUSEHOLD FACTS",
          relationship_need: "RELATIONSHIP NEEDS",
          preference: "PREFERENCES",
          pattern: "PATTERNS",
          working_context: "CURRENT CONTEXT",
          event: "RECENT EVENTS",
          relationship_playbook: "RELATIONSHIP PLAYBOOK",
        }[type] ?? type.toUpperCase();

        parts.push(`\n${label}:`);
        for (const m of items) {
          const conf = m.confidence >= 0.9 ? "" : ` (confidence: ${Math.round((m.confidence as unknown as number) * 100)}%)`;
          parts.push(`  • ${m.subject ? `${m.subject} → ` : ""}${m.predicate ? `${m.predicate}: ` : ""}${m.value}${conf}`);
        }
      }
    }

    // ── Open commitments ─────────────────────────────────────────────────────
    const openCommitments = await db.select().from(romyCommitmentsTable)
      .where(and(
        eq(romyCommitmentsTable.status, "open"),
        or(...allowedVisibility.map(v => eq(romyCommitmentsTable.visibility, v)))
      ))
      .orderBy(desc(romyCommitmentsTable.createdAt))
      .limit(10);

    if (openCommitments.length > 0) {
      parts.push("\nOPEN COMMITMENTS:");
      for (const c of openCommitments) {
        const due = c.dueDate ? ` (due ${c.dueDate}${c.dueTime ? ` at ${c.dueTime}` : ""})` : "";
        parts.push(`  • [${c.owner ?? "?"}] ${c.description}${due}`);
      }
    }

    // ── Confirmed routines ───────────────────────────────────────────────────
    const routines = await db.select().from(romyRoutinesTable)
      .where(and(
        eq(romyRoutinesTable.active, "true"),
        or(...allowedVisibility.map(v => eq(romyRoutinesTable.visibility, v)))
      ))
      .orderBy(desc(romyRoutinesTable.confidence))
      .limit(10);

    const relevantRoutines = routines.filter(r =>
      words.some(w => r.routineName.toLowerCase().includes(w) || (r.participants ?? "").toLowerCase().includes(w))
    );

    if (relevantRoutines.length > 0) {
      parts.push("\nROUTINES:");
      for (const r of relevantRoutines) {
        const conf = r.confirmationStatus === "inferred" ? " (inferred)" : "";
        parts.push(`  • ${r.routineName}: ${r.recurrence ?? "recurring"}${r.expectedTime ? ` at ${r.expectedTime}` : ""}${conf}`);
      }
    }

  } catch (err) {
    console.error("[romy-memory] retrieval error:", err);
  }

  if (parts.length === 0) return "";
  return `ROMY'S MEMORY:\n${parts.join("\n")}`;
}

// ── Expire working context automatically ──────────────────────────────────────

export async function expireWorkingContext(): Promise<void> {
  const now = new Date();
  try {
    await db.update(romyMemoriesTable)
      .set({ active: "false", updatedAt: now })
      .where(and(
        eq(romyMemoriesTable.memoryType, "working_context"),
        eq(romyMemoriesTable.active, "true"),
      ));
    // Only expire if expiresAt is set and past — we'll just check all expired
  } catch {}
}
