/**
 * OpenPhone inbound webhook — no session auth, receives SMS from Tim/Mikenzie
 * and replies as Romy.
 *
 * Register this route BEFORE authMiddleware in app.ts.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, romyTextsTable, householdsTable } from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { buildSettingsContext } from "../lib/romyDocs";

/**
 * All SMS members (Tim, Mikenzie) share a single household managed by the
 * ROMY_HOUSEHOLD_EMAIL env var. This avoids splitting their conversation
 * history into separate tenant buckets and supports the future household-
 * members feature without a schema change.
 */
const ROMY_HOUSEHOLD_EMAIL = process.env.ROMY_HOUSEHOLD_EMAIL ?? "tim.ryan134@gmail.com";

let sharedHouseholdId: number | null = null;

async function getSharedHouseholdId(): Promise<number | null> {
  if (sharedHouseholdId !== null) return sharedHouseholdId;
  const [row] = await db.select().from(householdsTable)
    .where(eq(householdsTable.ownerEmail, ROMY_HOUSEHOLD_EMAIL))
    .limit(1);
  if (row) { sharedHouseholdId = row.id; return row.id; }
  return null;
}

const router: IRouter = Router();

const TIM_PHONE = process.env.TIM_PHONE!;
const MIKENZIE_PHONE = process.env.MIKENZIE_PHONE!;

function identifySender(from: string): { name: string; phone: string } | null {
  const clean = (p: string) => p.replace(/\D/g, "");
  if (clean(from) === clean(TIM_PHONE)) return { name: "tim", phone: TIM_PHONE };
  if (clean(from) === clean(MIKENZIE_PHONE)) return { name: "mikenzie", phone: MIKENZIE_PHONE };
  return null;
}

async function getRecentConversation(phone: string, householdId: number): Promise<{ role: "user" | "assistant"; content: string }[]> {
  const recent = await db.select().from(romyTextsTable)
    .where(and(eq(romyTextsTable.householdId, householdId), eq(romyTextsTable.phone, phone)))
    .orderBy(desc(romyTextsTable.sentAt))
    .limit(10);

  return recent.reverse().map(t => ({
    role: t.direction === "inbound" ? "user" as const : "assistant" as const,
    content: t.content,
  }));
}

const ROMY_SYSTEM = `You are Romy, a professional AI assistant helping Tim and Mikenzie manage their household. You are responding to an SMS message. Be concise (under 160 characters when possible), professional, warm, and direct. No emojis unless they use them first. Just the reply text, nothing else.

If you need missing context, ask one focused question. Never guess.`;

router.post("/api/romy/webhook", async (req: Request, res: Response) => {
  // Acknowledge immediately so OpenPhone doesn't retry
  res.status(200).json({ ok: true });

  try {
    const payload = req.body;
    const obj = payload?.data?.object ?? payload;
    const from: string = obj?.from ?? obj?.body?.from ?? "";
    const incomingText: string = obj?.body ?? obj?.text ?? obj?.content ?? "";
    const toRaw = obj?.to ?? obj?.body?.to ?? "";
    const toNumber: string = Array.isArray(toRaw) ? (toRaw[0] ?? "") : toRaw;

    if (!from || !incomingText) return;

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

    // Both Tim and Mikenzie belong to the shared household
    const householdId = await getSharedHouseholdId();
    if (!householdId) {
      console.warn(`[romy-webhook] no household found for ${ROMY_HOUSEHOLD_EMAIL}, dropping message`);
      return;
    }

    const [, history, settings] = await Promise.all([
      db.insert(romyTextsTable).values({
        householdId,
        recipient: sender.name,
        phone: sender.phone,
        content: incomingText,
        direction: "inbound",
      }),
      getRecentConversation(sender.phone, householdId),
      buildSettingsContext(householdId).catch(() => ""),
    ]);

    const systemMsg = ROMY_SYSTEM + (settings ? `\n\n${settings}` : "");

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

    await sendSms({ to: sender.phone, content: reply });
    await db.insert(romyTextsTable).values({
      householdId,
      recipient: sender.name,
      phone: sender.phone,
      content: reply,
      direction: "outbound",
    });

    console.log(`[romy-webhook] replied to ${sender.name}: ${reply}`);
  } catch (err) {
    console.error("[romy-webhook] error:", err);
  }
});

export default router;
