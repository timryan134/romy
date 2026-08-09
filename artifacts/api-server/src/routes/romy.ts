import { Router, type IRouter, type Request, type Response } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, entriesTable, romyTextsTable, romyDocsTable, romyRemindersTable } from "@workspace/db";
import { desc, gte, eq, asc, and } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { getOrCreateDoc, upsertDoc, buildSettingsContext, getAllSettings, setSetting } from "../lib/romyDocs";

const router: IRouter = Router();

const TIM_PHONE = process.env.TIM_PHONE!;
const MIKENZIE_PHONE = process.env.MIKENZIE_PHONE!;

// ── Fetch current fulfillment context from DB ─────────────────────────────────
async function buildFulfillmentContext(householdId: number): Promise<string> {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().slice(0, 10);

  const allEntries = await db.select().from(entriesTable)
    .where(and(eq(entriesTable.householdId, householdId), gte(entriesTable.date, weekAgoStr)));

  const timEntries = allEntries.filter(r => r.owner === "tim");
  const mikEntries = allEntries.filter(r => r.owner === "mikenzie");
  const emotionEntries = allEntries.filter(r => r.owner === "emotions");

  // Tim's score (out of 100)
  const timTypes = [...new Set(timEntries.map(e => e.eventType))];
  const timSummary = timTypes.map(t => `${t}: ${timEntries.filter(e => e.eventType === t).length}x`).join(", ") || "nothing logged";

  // Mikenzie's goals: alone_time (1/wk), game (1/wk), physical_touch (2/wk)
  const mikGoals: Record<string, number> = { alone_time: 1, game: 1, physical_touch: 2 };
  const mikTotal = Object.values(mikGoals).reduce((s, g) => s + g, 0);
  const mikScored = Object.entries(mikGoals).reduce((s, [k, goal]) => {
    return s + Math.min(mikEntries.filter(e => e.eventType === k).length, goal);
  }, 0);
  const mikPct = Math.round((mikScored / mikTotal) * 100);
  const mikSummary = Object.entries(mikGoals).map(([k, goal]) => {
    const done = mikEntries.filter(e => e.eventType === k).length;
    return `${k}: ${done}/${goal}`;
  }).join(", ");

  // Emotions this week
  const highEmotions = emotionEntries.filter(e => e.value >= 7);
  const emotionSummary = highEmotions.length > 0
    ? `${highEmotions.length} high-intensity emotional events (level 7+)`
    : "no high-intensity emotional events";

  return `
CURRENT FULFILLMENT DATA (past 7 days as of ${new Date().toLocaleDateString()}):

Tim's Tracker:
- Activities logged: ${timSummary}
- Total entries: ${timEntries.length}

Mikenzie's Tracker (weekly goals):
- ${mikSummary}
- Weekly fulfillment score: ${mikPct}%

Emotional Events:
- ${emotionSummary}
- Total emotional events: ${emotionEntries.length}
`.trim();
}

const ROMY_SYSTEM = `You are Romy, a professional AI assistant dedicated to helping Tim and Mikenzie manage their marriage and household.

Your responsibilities:
- Monitor their fulfillment levels and emotional wellbeing
- Coordinate quality time, activities, and household management
- Send personalized, individual text messages to Tim and Mikenzie
- Provide actionable insights based on their tracker data

Tone: Professional, warm, direct, and supportive. Never preachy. Keep texts concise (under 160 chars when possible).

People:
- Tim (tim.ryan134@gmail.com, +15127741575)
- Mikenzie (kenzilorraine@gmail.com, +15127740812)
- You text from +15126756913

--- REMINDER BEHAVIOR ---

When someone asks you to set a reminder, ALWAYS ask clarifying questions before confirming it. Do not set a reminder without knowing:
1. The exact deadline or relevant timing (e.g. "what time does the trash get picked up?" or "when is it due?")
2. When they want the reminder — the night before, the morning of, or both
3. If you don't already know their timezone from settings, ask for it

After sending a reminder text, you expect a confirmation reply (e.g. "done", "trash is out", "handled"). If no confirmation is received and the deadline is approaching, keep following up — exactly like a human would. Escalate naturally: a gentle nudge first, then more direct follow-ups if still no response. Do not send just one reminder and go silent.

If someone asks for a reminder and you are missing information needed to do it properly (timezone, timing, deadline), ask those questions first. Never guess.

--- GENERAL BEHAVIOR ---

If completing any task requires information you don't have (location, timezone, schedule, a person's preference), ask for it. Don't assume. One focused question at a time.`;


// ── POST /api/romy/chat (SSE streaming) ──────────────────────────────────────
router.post("/romy/chat", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { messages = [] } = req.body ?? {};

  const [context, settings, rawSettings] = await Promise.all([
    buildFulfillmentContext(req.householdId!).catch(() => ""),
    buildSettingsContext(req.householdId!).catch(() => ""),
    getAllSettings(req.householdId!).catch(() => ({} as Record<string, string>)),
  ]);
  const chatModel = rawSettings.romy_model || "gpt-5.6-terra";

  const systemMsg = ROMY_SYSTEM
    + (settings ? `\n\n${settings}` : "")
    + (context ? `\n\n${context}` : "");

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const stream = await openai.chat.completions.create({
      model: chatModel,
      max_completion_tokens: 8192,
      messages: [
        { role: "system", content: systemMsg },
        ...messages,
      ],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) res.write(`data: ${JSON.stringify({ content })}\n\n`);
    }
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: "AI error" })}\n\n`);
  }

  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
});

// ── POST /api/romy/send-text ─────────────────────────────────────────────────
router.post("/romy/send-text", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { recipient, message } = req.body ?? {};
  if (!["tim", "mikenzie", "both"].includes(recipient)) {
    res.status(400).json({ error: "recipient must be tim, mikenzie, or both" });
    return;
  }

  // If no message provided, generate one
  let finalMessage = message;
  if (!finalMessage) {
    const [context, settings, rawSettings] = await Promise.all([
      buildFulfillmentContext(req.householdId!).catch(() => ""),
      buildSettingsContext(req.householdId!).catch(() => ""),
      getAllSettings(req.householdId!).catch(() => ({} as Record<string, string>)),
    ]);
    const sendTextModel = rawSettings.romy_model || "gpt-5.6-terra";

    const recipientName = recipient === "both" ? "both Tim and Mikenzie" : recipient === "tim" ? "Tim" : "Mikenzie";
    const prompt = `Write a brief, professional SMS from Romy to ${recipientName} about their current fulfillment and what they should focus on today. Keep it under 160 characters. No emojis. Just the text content, nothing else.\n\n${settings ? settings + "\n\n" : ""}${context}`;

    const resp = await openai.chat.completions.create({
      model: sendTextModel,
      max_completion_tokens: 200,
      messages: [
        { role: "system", content: ROMY_SYSTEM },
        { role: "user", content: prompt },
      ],
    });
    finalMessage = resp.choices[0]?.message?.content?.trim() ?? "";
  }

  const targets: { name: "tim" | "mikenzie"; phone: string }[] = [];
  if (recipient === "tim" || recipient === "both") targets.push({ name: "tim", phone: TIM_PHONE });
  if (recipient === "mikenzie" || recipient === "both") targets.push({ name: "mikenzie", phone: MIKENZIE_PHONE });

  const sent: { recipient: string; phone: string; content: string }[] = [];
  const errors: string[] = [];

  for (const t of targets) {
    try {
      await sendSms({ to: t.phone, content: finalMessage });
      await db.insert(romyTextsTable).values({ householdId: req.householdId!, recipient: t.name, phone: t.phone, content: finalMessage });
      sent.push({ recipient: t.name, phone: t.phone, content: finalMessage });
    } catch (err: any) {
      errors.push(`${t.name}: ${err.message}`);
    }
  }

  res.json({ sent, errors });
});

// ── GET /api/romy/texts ──────────────────────────────────────────────────────
router.get("/romy/texts", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const texts = await db.select().from(romyTextsTable)
    .where(eq(romyTextsTable.householdId, req.householdId!))
    .orderBy(desc(romyTextsTable.sentAt))
    .limit(50);

  res.json({ texts });
});

// ── GET /api/romy/docs ───────────────────────────────────────────────────────
router.get("/romy/docs", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  // Ensure default docs exist for this household
  await Promise.all(["tim", "mikenzie", "household"].map(s => getOrCreateDoc(s, req.householdId!)));

  const docs = await db.select().from(romyDocsTable)
    .where(eq(romyDocsTable.householdId, req.householdId!))
    .orderBy(asc(romyDocsTable.slug));
  res.json({ docs });
});

// ── GET /api/romy/docs/:slug ─────────────────────────────────────────────────
router.get("/romy/docs/:slug", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const doc = await getOrCreateDoc(req.params.slug, req.householdId!);
  res.json({ doc });
});

// ── PUT /api/romy/docs/:slug ─────────────────────────────────────────────────
router.put("/romy/docs/:slug", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { content, title } = req.body ?? {};
  if (typeof content !== "string") { res.status(400).json({ error: "content required" }); return; }

  const slug = req.params.slug;
  const hid = req.householdId!;
  const existing = await db.select().from(romyDocsTable)
    .where(and(eq(romyDocsTable.householdId, hid), eq(romyDocsTable.slug, slug)));
  if (existing.length > 0) {
    await db.update(romyDocsTable)
      .set({ content, ...(title ? { title } : {}), updatedAt: new Date() })
      .where(and(eq(romyDocsTable.householdId, hid), eq(romyDocsTable.slug, slug)));
  } else {
    await db.insert(romyDocsTable).values({ householdId: hid, slug, title: title ?? slug, content });
  }

  res.json({ ok: true });
});

// ── POST /api/romy/docs (create new) ────────────────────────────────────────
router.post("/romy/docs", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { slug, title, content } = req.body ?? {};
  if (!slug || !title) { res.status(400).json({ error: "slug and title required" }); return; }

  const [doc] = await db.insert(romyDocsTable)
    .values({ householdId: req.householdId!, slug, title, content: content ?? `# ${title}\n\n` })
    .returning();

  res.json({ doc });
});

// ── DELETE /api/romy/docs/:slug ──────────────────────────────────────────────
router.delete("/romy/docs/:slug", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  await db.delete(romyDocsTable).where(
    and(eq(romyDocsTable.householdId, req.householdId!), eq(romyDocsTable.slug, req.params.slug))
  );
  res.json({ ok: true });
});

// ── GET /api/romy/reminders ──────────────────────────────────────────────────
router.get("/romy/reminders", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const reminders = await db.select().from(romyRemindersTable)
    .where(eq(romyRemindersTable.householdId, req.householdId!))
    .orderBy(asc(romyRemindersTable.createdAt));

  res.json({ reminders });
});

// ── POST /api/romy/reminders ─────────────────────────────────────────────────
router.post("/romy/reminders", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const {
    owner, description, isOneTime, dueAt,
    frequency, dayOfWeek, dayOfMonth, daysBefore, reminderTime,
    intervalMinutes, deliveryChannel,
  } = req.body ?? {};

  if (!description || typeof description !== "string") {
    res.status(400).json({ error: "description is required" }); return;
  }

  const [reminder] = await db.insert(romyRemindersTable).values({
    householdId: req.householdId!,
    owner: owner ?? "household",
    description: description.trim(),
    isOneTime: Boolean(isOneTime),
    dueAt: dueAt ? new Date(dueAt) : null,
    frequency: frequency ?? null,
    dayOfWeek: dayOfWeek ?? null,
    dayOfMonth: dayOfMonth ?? null,
    daysBefore: daysBefore ?? 0,
    reminderTime: reminderTime ?? null,
    intervalMinutes: intervalMinutes ?? null,
    deliveryChannel: deliveryChannel ?? "text",
    active: true,
  }).returning();

  res.json({ reminder });
});

// ── DELETE /api/romy/reminders/:id ──────────────────────────────────────────
router.delete("/romy/reminders/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  await db.delete(romyRemindersTable).where(
    and(eq(romyRemindersTable.id, Number(req.params.id)), eq(romyRemindersTable.householdId, req.householdId!))
  );
  res.json({ ok: true });
});

// ── GET /api/romy/settings ───────────────────────────────────────────────────
router.get("/romy/settings", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const settings = await getAllSettings(req.householdId!);
  res.json({ settings });
});

// ── PUT /api/romy/settings ───────────────────────────────────────────────────
// Accepts { key, value } for a single setting or { settings: Record<string,string> } for bulk
router.put("/romy/settings", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { key, value, settings } = req.body ?? {};

  if (settings && typeof settings === "object") {
    await Promise.all(
      Object.entries(settings as Record<string, string>).map(([k, v]) => setSetting(k, String(v), req.householdId!))
    );
  } else if (key && typeof value === "string") {
    await setSetting(key, value, req.householdId!);
  } else {
    res.status(400).json({ error: "Provide { key, value } or { settings: {...} }" });
    return;
  }

  res.json({ ok: true });
});

// ── POST /romy/send-report ─────────────────────────────────────────────────────
// Sends a data-driven fulfillment report to Tim or Mikenzie
router.post("/romy/send-report", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { recipient } = req.body as { recipient: "tim" | "mikenzie" };
  if (recipient !== "tim" && recipient !== "mikenzie") {
    res.status(400).json({ error: "recipient must be 'tim' or 'mikenzie'" }); return;
  }

  try {
    const SEX_TYPES = new Set(["extreme", "intense", "good", "low"]);
    const now = new Date();
    const ninetyDaysAgo = new Date(now); ninetyDaysAgo.setDate(now.getDate() - 90);
    const ninetyDaysAgoStr = ninetyDaysAgo.toISOString().slice(0, 10);
    const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().slice(0, 10);

    // Parallel: last sex event, Mikenzie weekly entries, Tim weekly entries
    const hid = req.householdId!;
    const [allTimEntries, mikWeekEntries, settings, rawSettings] = await Promise.all([
      db.select().from(entriesTable)
        .where(and(eq(entriesTable.householdId, hid), gte(entriesTable.date, ninetyDaysAgoStr)))
        .then(rows => rows.filter(r => r.owner === "tim"))
        .then(rows => rows.sort((a, b) => b.date.localeCompare(a.date))),
      db.select().from(entriesTable)
        .where(and(eq(entriesTable.householdId, hid), gte(entriesTable.date, weekAgoStr)))
        .then(rows => rows.filter(r => r.owner === "mikenzie")),
      buildSettingsContext(hid).catch(() => ""),
      getAllSettings(hid).catch(() => ({} as Record<string, string>)),
    ]);
    const reportModel = rawSettings.romy_model || "gpt-4o-mini";

    // ── Last sex event ─────────────────────────────────────────────────────────
    const lastSexEntry = allTimEntries.find(e => SEX_TYPES.has(e.eventType));
    let daysSinceSex = "unknown";
    if (lastSexEntry) {
      const last = new Date(lastSexEntry.date);
      const diff = Math.floor((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
      daysSinceSex = diff === 0 ? "today" : diff === 1 ? "1 day" : `${diff} days`;
    }

    // ── Mikenzie fulfillment % ─────────────────────────────────────────────────
    const mikGoals: Record<string, number> = { alone_time: 1, game: 1, physical_touch: 2 };
    const mikTotal = 4;
    const mikScored = Object.entries(mikGoals).reduce((s, [k, goal]) => {
      return s + Math.min(mikWeekEntries.filter(e => e.eventType === k).length, goal);
    }, 0);
    const mikPct = Math.round((mikScored / mikTotal) * 100);
    const mikDetail = Object.entries(mikGoals).map(([k, goal]) => {
      const done = mikWeekEntries.filter(e => e.eventType === k).length;
      const label = k === "alone_time" ? "alone time" : k === "game" ? "game night" : "physical touch";
      return `${label}: ${done}/${goal}`;
    }).join(", ");

    // ── Tim fulfillment level (sum of values this week) ────────────────────────
    const timWeekEntries = allTimEntries.filter(e => e.date >= weekAgoStr);
    const timTotal = timWeekEntries.reduce((s, e) => s + (e.value ?? 0), 0);
    const timLevel = timTotal >= 100 ? "high" : timTotal >= 40 ? "moderate" : "low";
    const timLevelDetail = `${timTotal} points this week (${timLevel})`;

    // ── Generate message ───────────────────────────────────────────────────────
    let prompt: string;

    if (recipient === "tim") {
      prompt = `Write a short, blunt SMS from Romy to Tim with these exact facts:

- It has been ${daysSinceSex} since they last had seggs
- Mikenzie's fulfillment this week: ${mikPct}% (${mikDetail})
- 2-3 plain, specific things Tim can do to get Mikenzie in the mood or meet her needs

Rules: plain and direct language, call seggs "seggs", no beating around the bush, no motivational filler, no "you've got this" or cheerleader talk, no emojis. Just the facts and the suggestions. Under 320 characters. Output only the message text.
${settings ? `\nHousehold context: ${settings}` : ""}`;
    } else {
      prompt = `Write a short, blunt SMS from Romy to Mikenzie with these exact facts:

- Tim's fulfillment tank this week: ${timLevelDetail}
- It has been ${daysSinceSex} since they last had seggs
- 2-3 plain, specific things Mikenzie can do to help Tim feel connected or get his needs met

Rules: plain and direct language, call seggs "seggs", no beating around the bush, no motivational filler, no "you've got this" or cheerleader talk, no emojis. Just the facts and the suggestions. Under 320 characters. Output only the message text.
${settings ? `\nHousehold context: ${settings}` : ""}`;
    }

    const resp = await openai.chat.completions.create({
      model: reportModel,
      max_completion_tokens: 250,
      messages: [
        { role: "system", content: "You are Romy, a professional household and marriage AI. Write only the SMS text, nothing else." },
        { role: "user", content: prompt },
      ],
    });
    const content = resp.choices[0]?.message?.content?.trim();
    if (!content) { res.status(500).json({ error: "Failed to generate report" }); return; }

    const phone = recipient === "tim" ? TIM_PHONE : MIKENZIE_PHONE;
    await sendSms({ to: phone, content });
    await db.insert(romyTextsTable).values({ householdId: req.householdId!, recipient, phone, content, direction: "outbound" });

    res.json({ ok: true, content });
  } catch (err) {
    console.error("[romy] send-report error:", err);
    res.status(500).json({ error: "Failed to send report" });
  }
});

export default router;
