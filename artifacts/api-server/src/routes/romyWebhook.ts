/**
 * Romy inbound SMS webhook (OpenPhone → POST /romy/webhook)
 *
 * Flow:
 *  1. OpenPhone delivers an inbound message
 *  2. We find the household from the sender's phone number
 *  3. We maintain a short conversation history in memory (keyed by phone)
 *  4. We call the AI with tool-calling:
 *     - `reply`             — ask a clarifying question or confirm
 *     - `create_reminder`   — save a new reminder
 *     - `update_reminder`   — edit an existing reminder
 *     - `delete_reminder`   — delete an existing reminder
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
import { and, eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { emitRomyEvent } from "../lib/romyEvents";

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

// ── Fetch reminders for a household ──────────────────────────────────────────
async function fetchReminders(householdId: number) {
  return db.select().from(remindersTable)
    .where(and(eq(remindersTable.householdId, householdId), eq(remindersTable.active, true)));
}

function formatRemindersForPrompt(reminders: Awaited<ReturnType<typeof fetchReminders>>, timezone: string): string {
  if (reminders.length === 0) return "No active reminders.";

  return reminders.map(r => {
    const parts: string[] = [`[id:${r.id}] "${r.description}" (owner: ${r.owner})`];
    if (r.isOneTime && r.dueAt) {
      const local = new Date(r.dueAt).toLocaleString("en-US", {
        timeZone: timezone,
        month: "short", day: "numeric", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZoneName: "short",
      });
      parts.push(`one-time · due ${local}`);
    } else if (r.frequency) {
      let schedule = r.frequency;
      if (r.frequency === "weekly" && r.dayOfWeek != null) {
        const days = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
        schedule += ` on ${days[r.dayOfWeek]}`;
      } else if (r.frequency === "monthly" && r.dayOfMonth != null) {
        schedule += ` on day ${r.dayOfMonth}`;
      }
      if (r.reminderTime) schedule += ` at ${r.reminderTime}`;
      parts.push(`repeating · ${schedule}`);
    }
    return parts.join(" · ");
  }).join("\n");
}

// ── AI tools ──────────────────────────────────────────────────────────────────
const TOOLS: OpenAI.Chat.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "reply",
      description: "Send a message back to the user — use for clarifying questions or confirmations that don't involve creating/editing/deleting a reminder.",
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
      description: "Create a new reminder for the user. Use this when you have enough information: what to remind them about and when.",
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
  {
    type: "function",
    function: {
      name: "update_reminder",
      description: "Edit an existing reminder. Only include fields you want to change — omit fields that should stay the same. Match the reminder by id from the active reminders list in the system prompt.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "number", description: "The id of the reminder to update." },
          description: { type: "string", description: "New description (if changing)." },
          isOneTime: { type: "boolean", description: "Change whether it's one-time or repeating." },
          dueAt: { type: "string", description: "New ISO 8601 datetime for one-time reminders." },
          frequency: { type: "string", enum: ["daily", "weekly", "monthly"], description: "New frequency for repeating reminders." },
          reminderTime: { type: "string", description: "New time of day in HH:MM (24h)." },
          dayOfWeek: { type: "number", description: "0=Sunday … 6=Saturday." },
          dayOfMonth: { type: "number", description: "1–31." },
          confirmationMessage: { type: "string", description: "Short friendly confirmation message to send to the user." },
        },
        required: ["id", "confirmationMessage"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_reminder",
      description: "Delete an existing reminder by id. Use when the user asks to cancel, remove, or delete a reminder.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "number", description: "The id of the reminder to delete." },
          confirmationMessage: { type: "string", description: "Short friendly confirmation message to send to the user." },
        },
        required: ["id", "confirmationMessage"],
      },
    },
  },
];

function buildSystemPrompt(timezone: string, remindersText: string): string {
  const now = new Date();
  const localNow = now.toLocaleString("en-US", {
    timeZone: timezone,
    weekday: "long", year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });
  const utcNow = now.toISOString();

  return `You are Romy, a friendly household assistant. People text you to manage reminders via SMS.

You can CREATE, EDIT, and DELETE reminders. Be smart about intent:
- "remind me", "send me a text before", "don't let me forget" → create
- "change", "edit", "update", "move", "reschedule" → update
- "cancel", "remove", "delete", "get rid of" → delete

Active reminders for this household:
${remindersText}

When editing or deleting, match the reminder from the list above using the id. Understand natural references:
- "last reminder" → the reminder created most recently (highest id in the list)
- "gym reminder" → reminder whose description mentions gym
- "the adderall one" → reminder whose description mentions adderall
If the reference is ambiguous, use reply to ask which one.

Reminder descriptions — always format them cleanly:
- Write a short, natural sentence in title case. Example: "Go to the gym", "Take Adderall", "Call the dentist", "Pay rent".
- Strip filler phrases like "remind me to", "don't let me forget to", "send me a text to", "I need to".
- Capitalize the first word. Keep it concise — no more than 6–8 words.
- Never just copy the raw text the user sent.

When creating or editing:
- If you have enough info, act immediately — don't ask unnecessary questions.
- If you're missing key info, ask ONE short question.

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
- If the computed dueAt would already be in the past, use the reply tool to tell the user and ask if they meant a different time.

All reminder changes MUST go through the tools — never promise to send a text yourself outside this system.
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

    // Notify browser clients immediately — text received
    emitRomyEvent({ type: "incoming", body: messageBody.trim(), from: fromPhone });

    // Find household
    const result = await findHousehold(fromPhone);
    if (!result) {
      console.log(`[romy-webhook] unknown sender ${fromPhone} — ignoring`);
      return;
    }
    const { household, ownerName } = result;
    const timezone = household.timezone ?? "America/Chicago";

    // Fetch current reminders for context
    const activeReminders = await fetchReminders(household.id);
    const remindersText = formatRemindersForPrompt(activeReminders, timezone);

    // Build message history
    const history = getHistory(fromPhone);
    const userMsg: Msg = { role: "user", content: messageBody.trim() };
    const allMsgs: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: buildSystemPrompt(timezone, remindersText) },
      ...history,
      userMsg,
    ];

    // Tell browser clients Romy is now thinking
    emitRomyEvent({ type: "thinking" });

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
      await sendSms({ to: fromPhone, content: args.message });
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: args.message }]);
      emitRomyEvent({ type: "done", reply: args.message });

    } else if (fnName === "create_reminder") {
      // Guard: if dueAt is already in the past, tell the user instead of saving
      if (args.isOneTime && args.dueAt) {
        const dueAt = new Date(args.dueAt);
        if (dueAt.getTime() < Date.now() - 60_000) {
          const msg = `That time has already passed. Did you mean a different time?`;
          await sendSms({ to: fromPhone, content: msg });
          pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
          emitRomyEvent({ type: "done", reply: msg });
          return;
        }
      }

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
      emitRomyEvent({ type: "done", reply: confirmation });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] reminder created for ${ownerName}: "${args.description}"`);

    } else if (fnName === "update_reminder") {
      // Guard: verify the reminder belongs to this household
      const existing = activeReminders.find(r => r.id === args.id);
      if (!existing) {
        const msg = "I couldn't find that reminder. Can you describe it again?";
        await sendSms({ to: fromPhone, content: msg });
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }

      // Guard: new dueAt in the past?
      if (args.dueAt) {
        const dueAt = new Date(args.dueAt);
        if (dueAt.getTime() < Date.now() - 60_000) {
          const msg = `That time has already passed. Did you mean a different time?`;
          await sendSms({ to: fromPhone, content: msg });
          pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
          emitRomyEvent({ type: "done", reply: msg });
          return;
        }
      }

      // Build only the fields that were provided
      const updates: Record<string, unknown> = {};
      if (args.description !== undefined) updates.description = args.description;
      if (args.isOneTime !== undefined) updates.isOneTime = args.isOneTime;
      if (args.dueAt !== undefined) updates.dueAt = new Date(args.dueAt);
      if (args.frequency !== undefined) updates.frequency = args.frequency;
      if (args.reminderTime !== undefined) updates.reminderTime = args.reminderTime;
      if (args.dayOfWeek !== undefined) updates.dayOfWeek = args.dayOfWeek;
      if (args.dayOfMonth !== undefined) updates.dayOfMonth = args.dayOfMonth;

      await db.update(remindersTable)
        .set(updates)
        .where(and(eq(remindersTable.id, args.id), eq(remindersTable.householdId, household.id)));

      const confirmation = args.confirmationMessage ?? "Done! Reminder updated.";
      await sendSms({ to: fromPhone, content: confirmation });
      emitRomyEvent({ type: "done", reply: confirmation });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] reminder ${args.id} updated for ${ownerName}`);

    } else if (fnName === "delete_reminder") {
      const existing = activeReminders.find(r => r.id === args.id);
      if (!existing) {
        const msg = "I couldn't find that reminder. Can you describe it again?";
        await sendSms({ to: fromPhone, content: msg });
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }

      await db.delete(remindersTable)
        .where(and(eq(remindersTable.id, args.id), eq(remindersTable.householdId, household.id)));

      const confirmation = args.confirmationMessage ?? "Done! Reminder deleted.";
      await sendSms({ to: fromPhone, content: confirmation });
      emitRomyEvent({ type: "done", reply: confirmation });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] reminder ${args.id} deleted for ${ownerName}`);
    }
  } catch (err) {
    console.error("[romy-webhook] error:", err);
  }
});

export default router;
