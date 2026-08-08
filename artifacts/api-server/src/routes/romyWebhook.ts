/**
 * OpenPhone inbound webhook — no session auth, receives SMS from Tim/Mikenzie
 * and replies as Romy.
 *
 * Register this route BEFORE authMiddleware in app.ts.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, entriesTable, romyTextsTable } from "@workspace/db";
import { desc, gte, eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { learnFromConversation, buildSettingsContext } from "../lib/romyDocs";
import { extractMemoriesFromConversation, getRelevantMemoryContext } from "../lib/romyMemoryEngine";

const router: IRouter = Router();

const TIM_PHONE = process.env.TIM_PHONE!;
const MIKENZIE_PHONE = process.env.MIKENZIE_PHONE!;

function identifySender(from: string): { name: "tim" | "mikenzie"; phone: string } | null {
  const clean = (p: string) => p.replace(/\D/g, "");
  if (clean(from) === clean(TIM_PHONE)) return { name: "tim", phone: TIM_PHONE };
  if (clean(from) === clean(MIKENZIE_PHONE)) return { name: "mikenzie", phone: MIKENZIE_PHONE };
  return null;
}

async function getFulfillmentContext(): Promise<string> {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().slice(0, 10);

  const allEntries = await db.select().from(entriesTable)
    .where(gte(entriesTable.date, weekAgoStr));

  const timEntries = allEntries.filter(e => e.owner === "tim");
  const mikEntries = allEntries.filter(e => e.owner === "mikenzie");

  const mikGoals: Record<string, number> = { alone_time: 1, game: 1, physical_touch: 2 };
  const mikScored = Object.entries(mikGoals).reduce((s, [k, goal]) => {
    return s + Math.min(mikEntries.filter(e => e.eventType === k).length, goal);
  }, 0);
  const mikPct = Math.round((mikScored / 4) * 100);

  return `Tim: ${timEntries.length} activities logged this week. Mikenzie fulfillment: ${mikPct}% of weekly goals.`;
}

async function getRecentConversation(phone: string): Promise<{ role: "user" | "assistant"; content: string }[]> {
  const recent = await db.select().from(romyTextsTable)
    .where(eq(romyTextsTable.phone, phone))
    .orderBy(desc(romyTextsTable.sentAt))
    .limit(10);

  return recent.reverse().map(t => ({
    role: t.direction === "inbound" ? "user" as const : "assistant" as const,
    content: t.content,
  }));
}

const ROMY_SYSTEM = `You are Romy, a professional AI assistant helping Tim and Mikenzie manage their marriage and household. You are responding to an SMS message. Be concise (under 160 characters when possible), professional, warm, and direct. No emojis unless they use them first. Just the reply text, nothing else.

REMINDER BEHAVIOR — When someone asks you to set a reminder, confirm these details before saving:
- INTERVAL reminders ("every 30 min", "every hour"): confirm the interval and what data to include in each message.
- ONE-TIME reminders ("in 2 hours", "at 6pm"): confirm the exact time and what to say.
- DAILY reminders: confirm the time of day.
- WEEKLY reminders: confirm the day, whether they want the night-before or morning-of, and the exact time.
- MONTHLY reminders: confirm the date and time.
Ask one focused clarifying question at a time. Once confirmed, say clearly "Got it, I'll set that reminder." so the system knows to save it.
After a reminder fires, if no "done" or acknowledgment arrives, follow up once more. Escalate naturally, like a human would.

GENERAL: If you need missing context, ask one focused question. Never guess.`;

router.post("/api/romy/webhook", async (req: Request, res: Response) => {
  // Acknowledge immediately so OpenPhone doesn't retry
  res.status(200).json({ ok: true });

  try {
    const payload = req.body;
    // Support both OpenPhone payload shapes
    const obj = payload?.data?.object ?? payload;
    const from: string = obj?.from ?? obj?.body?.from ?? "";
    const incomingText: string = obj?.body ?? obj?.text ?? obj?.content ?? "";
    // to may be a string or array
    const toRaw = obj?.to ?? obj?.body?.to ?? "";
    const toNumber: string = Array.isArray(toRaw) ? (toRaw[0] ?? "") : toRaw;

    if (!from || !incomingText) return;

    // Only handle messages addressed to Romy's number
    const romyPhone = (process.env.ROMY_PHONE ?? "").replace(/\D/g, "");
    if (romyPhone && toNumber.replace(/\D/g, "") !== romyPhone) {
      console.log(`[romy-webhook] message sent to ${toNumber}, not Romy's number — ignoring`);
      return;
    }

    const sender = identifySender(from);
    if (!sender) {
      console.log(`[romy-webhook] unknown sender ${from}, ignoring`);
      return;
    }

    console.log(`[romy-webhook] inbound from ${sender.name}: ${incomingText}`);

    // Store inbound + fetch history + fetch context + fetch settings + fetch memory — all in parallel
    const [, history, context, settings, memoryContext] = await Promise.all([
      db.insert(romyTextsTable).values({
        recipient: sender.name,
        phone: sender.phone,
        content: incomingText,
        direction: "inbound",
      }),
      getRecentConversation(sender.phone),
      getFulfillmentContext().catch(() => ""),
      buildSettingsContext().catch(() => ""),
      getRelevantMemoryContext(sender.name, incomingText).catch(() => ""),
    ]);

    const systemMsg = ROMY_SYSTEM
      + (settings ? `\n\n${settings}` : "")
      + (context ? `\n\nCurrent data: ${context}` : "")
      + (memoryContext ? `\n\n${memoryContext}` : "");

    // Generate reply
    const resp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 80,
      messages: [
        { role: "system", content: systemMsg },
        ...history,
        { role: "user", content: incomingText },
      ],
    });

    const reply = resp.choices[0]?.message?.content?.trim();
    if (!reply) return;

    // Send reply
    await sendSms({ to: sender.phone, content: reply });

    // Store outbound reply
    await db.insert(romyTextsTable).values({
      recipient: sender.name,
      phone: sender.phone,
      content: reply,
      direction: "outbound",
    });

    console.log(`[romy-webhook] replied to ${sender.name}: ${reply}`);

    // Fire-and-forget: learn from this conversation (docs/reminders + structured memory)
    learnFromConversation(sender.name, incomingText, reply)
      .catch(err => console.error("[romy-webhook] learn error:", err));
    extractMemoriesFromConversation(sender.name, incomingText, reply)
      .catch(err => console.error("[romy-webhook] memory extract error:", err));

  } catch (err) {
    console.error("[romy-webhook] error:", err);
  }
});

export default router;
