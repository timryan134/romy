/**
 * Romy inbound SMS webhook (OpenPhone → POST /romy/webhook)
 *
 * Flow:
 *  1. OpenPhone delivers an inbound message
 *  2. We find the household from the sender's phone number
 *  3. We maintain a short conversation history in memory (keyed by phone)
 *  4. We call the AI with tool-calling:
 *     - `reply`          — ask a clarifying question or confirm
 *     - `create_reminder` — save the reminder and confirm
 *  5. We send the AI's response back via OpenPhone SMS
 */

import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import type OpenAI from "openai";
import {
  db,
  householdsTable,
  householdContactsTable,
  remindersTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";

const router = Router();

// ── In-memory conversation history ────────────────────────────────────────────
type Msg = { role: "user" | "assistant"; content: string };
const conversations = new Map<string, { msgs: Msg[]; expiresAt: number }>();
const TTL_MS = 10 * 60 * 1000; // 10 minutes idle

function getHistory(phone: string): Msg[] {
  const entry = conversations.get(phone);
  if (!entry || Date.now() > entry.expiresAt) return [];
  return entry.msgs;
}

function pushHistory(phone: string, msgs: Msg[]) {
  const existing = getHistory(phone);
  const all = [...existing, ...msgs].slice(-20); // keep last 20 turns
  conversations.set(phone, { msgs: all, expiresAt: Date.now() + TTL_MS });
}

// ── Household lookup by phone ─────────────────────────────────────────────────
async function findHousehold(fromPhone: string) {
  // 1. Check household contacts
  const contacts = await db.select().from(householdContactsTable);
  const contact = contacts.find(c => c.phone && normalizePhone(c.phone) === normalizePhone(fromPhone));
  if (contact) {
    const [household] = await db.select().from(householdsTable)
      .where(eq(householdsTable.id, contact.householdId)).limit(1);
    return { household, ownerName: `${contact.firstName} ${contact.lastName ?? ""}`.trim() };
  }

  // 2. Check household owner phone
  const households = await db.select().from(householdsTable);
  const matched = households.find(h => h.ownerPhone && normalizePhone(h.ownerPhone) === normalizePhone(fromPhone));
  if (matched) {
    const ownerName = [matched.ownerFirstName, matched.ownerLastName]
      .filter(Boolean).join(" ") || matched.ownerEmail || "you";
    return { household: matched, ownerName };
  }

  return null;
}

function normalizePhone(p: string) {
  const digits = p.replace(/\D/g, "");
  // Compare only the last 10 digits so "+15127741575" matches "5127741575"
  return digits.slice(-10);
}

// ── AI tools ──────────────────────────────────────────────────────────────────
const TOOLS: OpenAI.Chat.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "reply",
      description: "Send a message back to the user — use for clarifying questions or confirmations that don't involve creating a reminder.",
      parameters: {
        type: "object",
        properties: {
          message: { type: "string", description: "The message to send back to the user." },
        },
        required: ["message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_reminder",
      description: "Create a reminder for the user. Use this when you have enough information: what to remind them about and when.",
      parameters: {
        type: "object",
        properties: {
          description: { type: "string", description: "What to remind the user about." },
          isOneTime: { type: "boolean", description: "True for a one-time reminder, false for repeating." },
          dueAt: { type: "string", description: "ISO 8601 datetime for one-time reminders. Required when isOneTime is true." },
          frequency: { type: "string", enum: ["daily", "weekly", "monthly"], description: "Frequency for repeating reminders." },
          reminderTime: { type: "string", description: "Time of day in HH:MM (24h) for repeating reminders." },
          dayOfWeek: { type: "number", description: "0=Sunday … 6=Saturday. Required for weekly reminders." },
          dayOfMonth: { type: "number", description: "1–31. Required for monthly reminders." },
          confirmationMessage: { type: "string", description: "Short friendly confirmation message to send to the user." },
        },
        required: ["description", "isOneTime", "confirmationMessage"],
      },
    },
  },
];

function buildSystemPrompt(timezone: string): string {
  const now = new Date();
  const localNow = now.toLocaleString("en-US", {
    timeZone: timezone,
    weekday: "long", year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });
  const utcNow = now.toISOString();

  return `You are Romy, a friendly household assistant. People text you to set reminders via the CRM system.

Your job: understand what the user wants and create reminders using the create_reminder tool. Be smart about intent — phrases like "remind me", "send me a text before", "don't let me forget", "heads up before" all mean they want a reminder. You don't need them to say "create a reminder" explicitly.

When someone texts you:
- Figure out WHAT they want to be reminded about and WHEN.
- If you have both, create the reminder immediately with create_reminder.
- If you're missing key info (what? or when?), ask ONE short question. Never ask multiple things at once.

Reminder types:
- One-time: fires at a specific date and time
- Daily: fires every day at a set time
- Weekly: fires on a specific day of the week at a set time
- Monthly: fires on a specific day of the month at a set time

Time handling (critical):
- The user's local time is: ${localNow}
- Server UTC time is: ${utcNow}
- The user's timezone is: ${timezone}
- ALL times the user mentions are in their local timezone (${timezone}). Convert to UTC ISO 8601 when setting dueAt.
- Example: if user says "9:15am" and timezone is America/Chicago, compute the UTC equivalent and use that for dueAt.
- If the computed dueAt would already be in the past, use the reply tool to tell the user it's already passed and ask if they mean a different time.

All reminders MUST go through the create_reminder tool — never promise to send a text yourself outside this system.
Keep all messages short — this is SMS.`;
}

// ── Webhook handler ───────────────────────────────────────────────────────────
router.post("/romy/webhook", async (req, res) => {
  res.sendStatus(200); // acknowledge immediately

  try {
    const body = req.body;
    const fromPhone: string | undefined =
      body?.data?.object?.from ?? body?.from;
    const messageBody: string | undefined =
      body?.data?.object?.body ?? body?.body;
    const direction: string | undefined =
      body?.data?.object?.direction ?? body?.direction;

    // Only handle inbound messages
    if (direction && direction !== "incoming") return;
    if (!fromPhone || !messageBody?.trim()) return;

    // Don't respond to our own number
    const romyPhone = process.env.ROMY_PHONE;
    if (romyPhone && normalizePhone(fromPhone) === normalizePhone(romyPhone)) return;

    console.log(`[romy-webhook] inbound from ${fromPhone}: ${messageBody}`);

    // Find household
    const result = await findHousehold(fromPhone);
    if (!result) {
      console.log(`[romy-webhook] unknown sender ${fromPhone} — ignoring`);
      return;
    }
    const { household, ownerName } = result;

    // Build message history
    const timezone = household.timezone ?? "America/Chicago";
    const history = getHistory(fromPhone);
    const userMsg: Msg = { role: "user", content: messageBody.trim() };
    const allMsgs: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: buildSystemPrompt(timezone) },
      ...history,
      userMsg,
    ];

    // Call AI
    const completion = await openai.chat.completions.create({
      model: "gpt-5.4-mini",
      max_completion_tokens: 512,
      messages: allMsgs,
      tools: TOOLS,
      tool_choice: "required",
    });

    const choice = completion.choices[0];
    const toolCall = choice?.message?.tool_calls?.[0];
    if (!toolCall) {
      console.error("[romy-webhook] AI returned no tool call");
      return;
    }

    const fnName = toolCall.function.name;
    const args = JSON.parse(toolCall.function.arguments);

    if (fnName === "reply") {
      // Send question / acknowledgement
      await sendSms({ to: fromPhone, content: args.message });
      pushHistory(fromPhone, [
        userMsg,
        { role: "assistant", content: args.message },
      ]);
    } else if (fnName === "create_reminder") {
      // Guard: if dueAt is already in the past, tell the user instead of saving
      if (args.isOneTime && args.dueAt) {
        const dueAt = new Date(args.dueAt);
        if (dueAt.getTime() < Date.now() - 60_000) {
          const msg = `That time has already passed. Did you mean a different time?`;
          await sendSms({ to: fromPhone, content: msg });
          pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
          return;
        }
      }

      // Save reminder to DB
      await db.insert(remindersTable).values({
        householdId: household.id,
        owner: ownerName.toLowerCase(),
        description: args.description,
        isOneTime: args.isOneTime ?? true,
        dueAt: args.dueAt ? new Date(args.dueAt) : null,
        frequency: args.frequency ?? null,
        reminderTime: args.reminderTime ?? null,
        dayOfWeek: args.dayOfWeek ?? null,
        dayOfMonth: args.dayOfMonth ?? null,
        deliveryChannel: "text",
        active: true,
        daysBefore: 0,
      });

      const confirmation = args.confirmationMessage ?? "Got it! Reminder set.";
      await sendSms({ to: fromPhone, content: confirmation });

      // Clear conversation after successful creation
      conversations.delete(fromPhone);

      console.log(`[romy-webhook] reminder created for ${ownerName}: "${args.description}"`);
    }
  } catch (err) {
    console.error("[romy-webhook] error:", err);
  }
});

export default router;
