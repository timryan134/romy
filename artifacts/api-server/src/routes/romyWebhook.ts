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
  taskCompletionsTable,
  contactTodosTable,
  shoppingStoresTable,
  shoppingItemsTable,
  groupThreadsTable,
  memoriesTable,
  otpCodesTable,
  reportSchedulesTable,
} from "@workspace/db";
import { and, eq, isNotNull, or } from "drizzle-orm";
import { sendSms, sendGroupSms } from "../lib/openphone";
import { generateVcardToken, type VcardContact } from "./vcard";
import { webhookContext, logSmsCost, logAiCost } from "../lib/costTracking";

/** Send an SMS from Romy and log the $0.01 cost. */
async function romySend(to: string, content: string): Promise<void> {
  await sendSms({ to, content });
  const ctx = webhookContext.getStore();
  if (ctx) logSmsCost(ctx.householdId).catch(() => {});
}

/** Send a group SMS from Romy (multiple recipients). */
async function romySendGroup(to: string[], content: string): Promise<void> {
  await sendGroupSms({ to, content: content + ROMY_SIGNATURE });
  const ctx = webhookContext.getStore();
  if (ctx) logSmsCost(ctx.householdId).catch(() => {});
}
import { emitRomyEvent } from "../lib/romyEvents";
import fs from "node:fs/promises";
import path from "node:path";

const BRAIN_DIR = path.resolve(__dirname, "../romy-brain");
const BRAIN_FILE_ORDER = [
  "receiving-texts.md",
  "reminders.md",
  "shopping.md",
  "time-handling.md",
  "scheduling.md",
  "group-threads.md",
  "formatting.md",
];

async function loadBrainDocs(): Promise<string> {
  const sections: string[] = [];
  for (const filename of BRAIN_FILE_ORDER) {
    try {
      const content = await fs.readFile(path.join(BRAIN_DIR, filename), "utf-8");
      sections.push(content.trim());
    } catch {
      // file missing — skip
    }
  }
  return sections.join("\n\n---\n\n");
}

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
// Normalise before querying: DB phones may have different formatting.
// Two-pass: contacts first (most common), then household owner phone.
async function findHousehold(fromPhone: string) {
  const normalized = normalizePhone(fromPhone);

  // 1. Contact match — fetch only contacts that have a phone stored.
  //    We cannot do SQL LIKE on normalised digits without a computed column,
  //    so we pull only rows where phone IS NOT NULL and filter the small set.
  const contacts = await db.select().from(householdContactsTable)
    .where(isNotNull(householdContactsTable.phone));
  const contact = contacts.find(c => c.phone && normalizePhone(c.phone) === normalized);

  if (contact) {
    const [household] = await db.select().from(householdsTable)
      .where(eq(householdsTable.id, contact.householdId)).limit(1);
    if (!household) return null;
    return {
      household,
      ownerName: `${contact.firstName} ${contact.lastName ?? ""}`.trim(),
      contactId: contact.id,
    };
  }

  // 2. Household owner phone — fetch only households that have ownerPhone set.
  const households = await db.select().from(householdsTable)
    .where(isNotNull(householdsTable.ownerPhone));
  const matched = households.find(h => h.ownerPhone && normalizePhone(h.ownerPhone) === normalized);
  if (matched) {
    const ownerName = [matched.ownerFirstName, matched.ownerLastName]
      .filter(Boolean).join(" ") || matched.ownerEmail || "you";
    return { household: matched, ownerName, contactId: null };
  }

  return null;
}

function normalizePhone(p: string) {
  const digits = p.replace(/\D/g, "");
  // Compare only the last 10 digits so "+15127741575" matches "5127741575"
  return digits.slice(-10);
}

/** Returns true if the message looks like a task-completion acknowledgement. */
function isConfirmationMessage(text: string): boolean {
  // Thumbs-up emoji variants (all skin tones)
  if (/👍[\u{1F3FB}-\u{1F3FF}]?/u.test(text)) return true;
  if (/✅|☑️|✔️|✓/.test(text)) return true;
  const t = text.toLowerCase().trim().replace(/[!.]+$/, "");
  const CONFIRMATIONS = [
    "done", "done it", "did it", "finished", "complete", "completed",
    "yes", "yep", "yup", "yeah", "ya", "yea",
    "ok", "okay", "k", "kk",
    "got it", "got it done", "took care of it", "took care",
    "on it", "handled", "all set", "all done",
    "task complete", "task done", "marked done",
    "just did", "just done", "just finished",
    "will do", "sure", "absolutely",
  ];
  return CONFIRMATIONS.includes(t) || CONFIRMATIONS.some(c => t.startsWith(c + " "));
}

// ── Fetch memories for a household (all scopes) ───────────────────────────────
async function fetchMemories(householdId: number) {
  return db.select().from(memoriesTable)
    .where(eq(memoriesTable.householdId, householdId));
}

function formatMemoriesForPrompt(
  memories: Awaited<ReturnType<typeof fetchMemories>>,
  contacts: { id: number; firstName: string; lastName: string | null }[],
): string {
  if (memories.length === 0) return "No memories saved yet.";
  return memories.map(m => {
    const contactName = m.contactId
      ? (() => {
          const c = contacts.find(x => x.id === m.contactId);
          return c ? `${c.firstName}${c.lastName ? " " + c.lastName : ""}` : `contact #${m.contactId}`;
        })()
      : null;
    const scope = contactName ? `[${contactName}]` : "[household]";
    const labelPart = m.label ? ` (${m.label})` : "";
    return `[id:${m.id}] ${scope}${labelPart}: ${m.content}`;
  }).join("\n");
}

// ── Fetch reminders for a household ──────────────────────────────────────────
async function fetchReminders(householdId: number) {
  return db.select().from(remindersTable)
    .where(and(eq(remindersTable.householdId, householdId), eq(remindersTable.active, true)));
}

// ── Fetch shopping data for a household ───────────────────────────────────────
async function fetchShoppingContext(householdId: number): Promise<string> {
  const [stores, items, contacts] = await Promise.all([
    db.select().from(shoppingStoresTable).where(eq(shoppingStoresTable.householdId, householdId)),
    db.select().from(shoppingItemsTable).where(eq(shoppingItemsTable.householdId, householdId)),
    db.select().from(householdContactsTable).where(eq(householdContactsTable.householdId, householdId)),
  ]);
  if (items.length === 0) return "No saved shopping items yet.";
  return items.map(item => {
    const store = stores.find(s => s.id === item.storeId);
    const status = item.inCart ? "in cart" : "not in cart";
    let addedBy = "";
    if (item.inCart && item.addedByContactId) {
      const c = contacts.find(ct => ct.id === item.addedByContactId);
      if (c) addedBy = ` added-by:${c.firstName}`;
    }
    return `[id:${item.id}] "${item.name}"${store ? ` (store: ${store.name})` : ""}${item.quantity ? ` qty: ${item.quantity}` : ""} — ${status}${addedBy}`;
  }).join("\n");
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
          frequency: { type: "string", enum: ["daily", "weekly", "biweekly", "specific_days", "monthly"], description: "Frequency for repeating reminders." },
          reminderTime: { type: "string", description: "Time of day in HH:MM (24h) for repeating reminders." },
          dayOfWeek: { type: "number", description: "0=Sunday … 6=Saturday. Required for weekly/biweekly reminders." },
          dayOfMonth: { type: "number", description: "1–31. Required for monthly reminders." },
          daysOfWeek: { type: "array", items: { type: "number" }, description: "Array of day numbers (0=Sun…6=Sat) for specific_days reminders." },
          referenceDate: { type: "string", description: "YYYY-MM-DD. Required for biweekly — the first firing date." },
          tags: { type: "array", items: { type: "string" }, description: "Optional tags to categorize the reminder, e.g. ['Mikenzies EOD Report', 'chores']. Use when the user mentions reporting, accountability, or categories." },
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
          frequency: { type: "string", enum: ["daily", "weekly", "biweekly", "specific_days", "monthly"], description: "New frequency for repeating reminders." },
          reminderTime: { type: "string", description: "New time of day in HH:MM (24h)." },
          dayOfWeek: { type: "number", description: "0=Sunday … 6=Saturday." },
          dayOfMonth: { type: "number", description: "1–31." },
          daysOfWeek: { type: "array", items: { type: "number" }, description: "Array of day numbers for specific_days reminders." },
          referenceDate: { type: "string", description: "YYYY-MM-DD anchor for biweekly reminders." },
          tags: { type: "array", items: { type: "string" }, description: "New tags list (replaces existing tags)." },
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
  {
    type: "function",
    function: {
      name: "add_to_cart",
      description: "Mark an existing shopping item as in_cart = true. Use when the user mentions a known item they want to buy. Check the Shopping Items list in the system prompt first — if the item exists, use this tool.",
      parameters: {
        type: "object",
        properties: {
          item_id: { type: "number", description: "The id of the shopping item to add to cart." },
          confirmation_message: { type: "string", description: "Short confirmation to send, e.g. 'Added Listerine to the HEB cart ✓'" },
        },
        required: ["item_id", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_shopping_item",
      description: "Create a new shopping item the household buys. Optionally associate it with a store (creates the store if it doesn't exist). Use when the user mentions a product that isn't in the known items list yet AND there is NO timing qualifier (no 'tomorrow', 'Friday', 'next week', etc.). If the user mentions WHEN they want to buy the item, use buy_item_on_date instead.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name of the item, e.g. 'Listerine'." },
          store_name: { type: "string", description: "Name of the store where this is usually bought, e.g. 'HEB'. Creates the store if it doesn't exist." },
          quantity: { type: "string", description: "Optional quantity, e.g. '2 bottles'." },
          add_to_cart: { type: "boolean", description: "Whether to immediately add it to the cart. Default true." },
          confirmation_message: { type: "string", description: "Short confirmation to send." },
        },
        required: ["name", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "buy_item_on_date",
      description: "Add an item to the shopping list AND create a one-time reminder to buy it on a specific date. Use this — not create_shopping_item — whenever the user mentions WHEN they want to buy something ('cones tomorrow', 'milk on Friday', 'get batteries next week'). This is the right tool any time a shopping request has a timing qualifier.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name of the item, e.g. 'Cones'." },
          store_name: { type: "string", description: "Store name, e.g. 'Planet K'. Creates the store if it doesn't exist." },
          quantity: { type: "string", description: "Optional quantity, e.g. '2 boxes'." },
          due_date: { type: "string", description: "YYYY-MM-DD date the user wants to buy the item. Required." },
          confirmation_message: { type: "string", description: "Short confirmation that covers both actions, e.g. 'Added Cones to the Planet K list and set a reminder for tomorrow 🛒'" },
        },
        required: ["name", "due_date", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "remove_from_cart",
      description: "Mark a shopping item as in_cart = false (purchased or no longer needed). Use when the user says they got something or wants to remove an item from the list.",
      parameters: {
        type: "object",
        properties: {
          item_id: { type: "number", description: "The id of the shopping item to remove from cart." },
          confirmation_message: { type: "string", description: "Short confirmation to send." },
        },
        required: ["item_id", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_store",
      description: "Create a new store in the household shopping list. Use when the user mentions a store that doesn't exist yet.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name of the store, e.g. 'Walmart'." },
          confirmation_message: { type: "string", description: "Short confirmation to send." },
        },
        required: ["name", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "reassign_task",
      description: "Move today's todo for a reminder from one household member to another. Use when someone says 'can you move [task] to [person]' or 'can [person] do [task] today instead'. Sends the new owner a heads-up text if they have a phone number.",
      parameters: {
        type: "object",
        properties: {
          reminder_id: { type: "number", description: "The id of the reminder whose today-todo should be moved. Prefer this over description when you have the id." },
          reminder_description: { type: "string", description: "Partial description to match the reminder (used if reminder_id is not known)." },
          new_owner_name: { type: "string", description: "First name (or full name) of the household member who should take the task." },
          note: { type: "string", description: "Optional short note to add to the todo when reassigning (e.g. 'Tim asked you to take this one today')." },
          confirmation_message: { type: "string", description: "Short message to send to the requester confirming the reassignment." },
        },
        required: ["new_owner_name", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_household_member",
      description: "Add a new person to the household — create a contact record and ask the owner for permission before texting them. Use when the owner says they want to add someone (wife, partner, roommate, etc.) with a phone number.",
      parameters: {
        type: "object",
        properties: {
          first_name: { type: "string", description: "First name of the new member." },
          last_name: { type: "string", description: "Last name (optional)." },
          phone: { type: "string", description: "Their phone number — include country code if provided." },
          relationship: { type: "string", description: "e.g. 'spouse', 'partner', 'roommate', 'parent'" },
          permission_request: { type: "string", description: "The message to send back to the owner asking for permission to text the new member and set up a group thread. Should be friendly and confirm the name + number you heard." },
        },
        required: ["first_name", "phone", "permission_request"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "onboard_household_member",
      description: "Send an intro SMS to a newly added household member and create a group thread between them, the owner, and Romy. Call this ONLY after the owner has confirmed they want to proceed (said yes, go ahead, etc.). The contact must already exist from a prior add_household_member call.",
      parameters: {
        type: "object",
        properties: {
          contact_first_name: { type: "string", description: "First name of the contact to onboard." },
          intro_message: { type: "string", description: "What Romy texts the new member directly to introduce herself." },
          group_intro_message: { type: "string", description: "What Romy says in the group thread to explain what it's for." },
          confirmation_message: { type: "string", description: "Short message to send back to the owner confirming it's done." },
        },
        required: ["contact_first_name", "intro_message", "group_intro_message", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_group_task",
      description: "When someone in a group thread asks another person to do a task, use this to create a reminder for the assignee, acknowledge in the group, and text the assignee directly. Romy will follow up and report back to the group when done.",
      parameters: {
        type: "object",
        properties: {
          task_description: { type: "string", description: "What needs to be done, e.g. 'rotate the clothes'." },
          assignee_name: { type: "string", description: "First name of the person who should do the task." },
          requester_phone: { type: "string", description: "Phone number of the person who made the request — Romy will notify them when done." },
          requester_name: { type: "string", description: "First name of the person who made the request." },
          delay_minutes: { type: "number", description: "How many minutes before the reminder fires. Default 10 for small household tasks." },
          group_acknowledgement: { type: "string", description: "Short message Romy sends in the group thread right now. e.g. 'Got it 👍 I'll remind Tim in 10 min.'" },
          direct_message: { type: "string", description: "What Romy texts the assignee directly to give them the task. Should sound like a friendly nudge." },
          completion_message: { type: "string", description: "What Romy will text the requester when the assignee confirms it's done. e.g. 'Clothes rotated ✅'" },
        },
        required: ["task_description", "assignee_name", "requester_phone", "requester_name", "group_acknowledgement", "direct_message", "completion_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "save_memory",
      description: "Save something important to remember for this household or a specific person. Use when the user says 'remember that…', 'don't forget…', 'make note that…', or tells you a fact they want available later.",
      parameters: {
        type: "object",
        properties: {
          content: { type: "string", description: "The thing to remember, written as a clear statement." },
          label: { type: "string", description: "Short category label, e.g. 'Allergy', 'Preference', 'Account', 'Pet'. Optional." },
          person_name: { type: "string", description: "First name of the specific person this is about, if applicable. Omit for household-wide facts." },
          confirmation_message: { type: "string", description: "Short friendly confirmation to send to the user, e.g. 'Got it — I'll remember that 🧠'" },
        },
        required: ["content", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_contact_card",
      description: "Text a vCard (.vcf) contact card link to the user so they can save a person's info directly to their phone's contacts. Use when the user asks to 'send me [name]'s contact', 'text me [name]'s info', 'share [name]'s contact', or similar. Works on both iPhone and Android — they'll tap the link and get an 'Add Contact' prompt.",
      parameters: {
        type: "object",
        properties: {
          contact_name: { type: "string", description: "First name (or full name) of the household contact whose card to send." },
          confirmation_message: { type: "string", description: "Short message sent along with the contact link, e.g. 'Here's Sarah's contact 📇 Tap to save it!'" },
        },
        required: ["contact_name", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_eod_report",
      description: "Generate and send an end-of-day summary of completed tasks filtered by tag. Use when someone asks for their EOD report, daily summary, or wants to know what was done today.",
      parameters: {
        type: "object",
        properties: {
          tag: { type: "string", description: "The tag to filter completions by, e.g. 'Mikenzies EOD Report'. Required." },
          recipient_name: { type: "string", description: "Whose report this is, for framing — e.g. 'Tim'. Defaults to the current user's name." },
          recipient_phone: { type: "string", description: "If the report should also be sent to a different phone number (e.g. Mikenzie's phone), include it here." },
          confirmation_message: { type: "string", description: "Short message to send to the requester confirming the report was sent." },
        },
        required: ["tag", "confirmation_message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_report_schedule",
      description: "Create a recurring SMS digest report for the household. Use when the user asks Romy to send them a report on a schedule — e.g. 'send me a daily report at 12pm', 'give me a weekly summary every Friday at 6pm', 'remind me of what I have left every day at noon'. Do NOT use send_eod_report for this — that is for immediate one-off EOD summaries, not recurring scheduled reports.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short title for the report, e.g. 'Midday Check-in' or 'Weekly Wrap-up'." },
          send_time: { type: "string", description: "24-hour HH:MM time to send the report, in the household's local timezone. E.g. '12:00' for noon, '20:00' for 8pm." },
          frequency: {
            type: "string",
            enum: ["daily", "weekly", "monthly"],
            description: "How often to send: 'daily', 'weekly' (use day_of_week), or 'monthly' (use day_of_month).",
          },
          day_of_week: { type: "number", description: "0=Sun, 1=Mon … 6=Sat. Required when frequency='weekly'." },
          day_of_month: { type: "number", description: "1–31. Required when frequency='monthly'." },
          sections: { type: "string", description: "Comma-separated content sections to include. Options: reminders, tasks, events. Default: 'reminders,tasks,events'." },
          confirmation_message: { type: "string", description: "Friendly reply to send back to the user confirming the report has been scheduled." },
        },
        required: ["title", "send_time", "frequency", "confirmation_message"],
      },
    },
  },
];

async function buildSystemPrompt(
  timezone: string,
  remindersText: string,
  shoppingText: string,
  memoriesText: string,
  groupContext?: { speakerName: string; otherParticipants: string; membersText: string },
  accountInfo?: { email?: string | null; phone?: string | null },
): Promise<string> {
  const now = new Date();
  const localNow = now.toLocaleString("en-US", {
    timeZone: timezone,
    weekday: "long", year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });
  const utcNow = now.toISOString();
  const brainDocs = await loadBrainDocs();

  const groupSection = groupContext ? `
---

## [GROUP THREAD]

This message is from a shared group thread. Romy is monitoring the conversation.

- Speaker: ${groupContext.speakerName}
- Other participants: ${groupContext.otherParticipants}

### Group members
${groupContext.membersText}

When a task request is detected, use \`create_group_task\` (not \`create_reminder\`).
` : "";

  const accountSection = accountInfo ? `
---

## Account Info (this household)

- Login email: ${accountInfo.email ?? "not set"}
- Phone on file: ${accountInfo.phone ?? "not set"}

If the user asks what email or phone is on their account, tell them directly from the above.
` : "";

  return `${brainDocs}
${groupSection}${accountSection}
---

## Memories (things to remember)

${memoriesText}

---

## Active Reminders (this household)

${remindersText}

---

## Shopping Items (this household)

${shoppingText}

---

## Current Time Context

- User's local time: ${localNow}
- Server UTC: ${utcNow}
- User's timezone: ${timezone}

Keep all replies short — this is SMS.`;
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
    // OpenPhone sends MMS attachments as an array of { url, type } objects
    const mediaAttachments: { url: string; type: string }[] =
      body?.data?.object?.media ?? body?.media ?? [];

    // Only handle inbound messages
    if (direction && direction !== "incoming") return;
    // Require either text or at least one media attachment
    if (!fromPhone || (!messageBody?.trim() && mediaAttachments.length === 0)) return;

    const romyPhone = process.env.ROMY_PHONE;
    const romyPhoneNumberId = process.env.ROMY_PHONE_NUMBER_ID;

    // ── SAFETY LAYER 1: phoneNumberId check (most robust) ──────────────────
    // OpenPhone webhooks fire for ALL lines in the account. The phoneNumberId
    // field identifies exactly which line received the message. If it doesn't
    // match Romy's configured line, drop immediately — no further processing.
    const incomingPhoneNumberId: string | undefined =
      body?.data?.object?.phoneNumberId ?? body?.phoneNumberId;
    if (romyPhoneNumberId && incomingPhoneNumberId && incomingPhoneNumberId !== romyPhoneNumberId) {
      console.log(`[romy-webhook] BLOCKED — phoneNumberId ${incomingPhoneNumberId} is not Romy's line (${romyPhoneNumberId})`);
      return;
    }

    // Don't respond to our own outbound messages
    if (romyPhone && normalizePhone(fromPhone) === normalizePhone(romyPhone)) return;

    // Parse `to` — may be a string (1:1) or an array (group thread)
    const toRaw: string | string[] | undefined = body?.data?.object?.to ?? body?.to;
    const toPhones: string[] = Array.isArray(toRaw)
      ? toRaw
      : typeof toRaw === "string"
        ? toRaw.split(",").map(p => p.trim()).filter(Boolean)
        : [];

    // ── SAFETY LAYER 2: to-phone check ─────────────────────────────────────
    // A group thread is ONLY when Romy's number IS in the recipient list AND
    // other phones are also present. If Romy's number is absent entirely, the
    // message was sent to a different OpenPhone line — drop it.
    const romyPhoneNorm = romyPhone ? normalizePhone(romyPhone) : null;
    const romyIsRecipient = romyPhoneNorm
      ? toPhones.some(p => normalizePhone(p) === romyPhoneNorm)
      : toPhones.length === 0; // no `to` field → assume it's for us

    if (romyPhoneNorm && toPhones.length > 0 && !romyIsRecipient) {
      console.log(`[romy-webhook] BLOCKED — message addressed to [${toPhones.join(", ")}], not Romy's line (${romyPhone})`);
      return;
    }

    // Group thread: Romy is in the list AND other recipients are present too
    const isGroupThread = romyIsRecipient &&
      toPhones.filter(p => normalizePhone(p) !== romyPhoneNorm).length > 0;

    console.log(`[romy-webhook] inbound from ${fromPhone}${isGroupThread ? " (group)" : ""}: ${messageBody}`);

    // Notify browser clients immediately — text received
    emitRomyEvent({ type: "incoming", body: messageBody.trim(), from: fromPhone });

    // ── Group thread resolution ───────────────────────────────────────────────
    // For group threads, look up the group_threads record to find the household
    // and the other participants. Fall through to normal lookup for 1:1 messages.
    let groupThread: typeof groupThreadsTable.$inferSelect | null = null;
    let groupParticipantPhones: string[] = [];

    if (isGroupThread) {
      // Find a group thread that includes the sender's phone (as contact or owner)
      const allGroupThreads = await db.select().from(groupThreadsTable)
        .where(eq(groupThreadsTable.active, true));
      const fromNorm = normalizePhone(fromPhone);
      groupThread = allGroupThreads.find(gt =>
        normalizePhone(gt.contactPhone) === fromNorm ||
        normalizePhone(gt.ownerPhone) === fromNorm
      ) ?? null;
      if (groupThread) {
        groupParticipantPhones = [groupThread.ownerPhone, groupThread.contactPhone];
      }
    }

    // Find household
    const result = await findHousehold(fromPhone);
    if (!result) {
      console.log(`[romy-webhook] unknown sender ${fromPhone} — ignoring`);
      return;
    }
    const { household, ownerName, contactId } = result;
    const timezone = household.timezone ?? "America/Chicago";

    // ── Login code request (short-circuit before AI) ──────────────────────────
    // If the user texts "login" (or similar), generate an OTP and text it back.
    // They can then enter it in the Romy web app without typing their phone.
    {
      const loginText = messageBody?.trim().toLowerCase() ?? "";
      const LOGIN_PHRASES = ["login", "log in", "sign in", "signin", "send code", "send me a code", "get code", "code please"];
      const isLoginRequest = !isGroupThread && LOGIN_PHRASES.some(
        p => loginText === p || loginText.startsWith(p + " ")
      );
      if (isLoginRequest) {
        const code = String(Math.floor(100000 + Math.random() * 900000));
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        const key = normalizePhone(fromPhone);
        await db.update(otpCodesTable).set({ used: true })
          .where(and(eq(otpCodesTable.email, key), eq(otpCodesTable.used, false)));
        await db.insert(otpCodesTable).values({ email: key, code, expiresAt });
        await sendSms({
          to: fromPhone,
          content: `Your Romy login code is ${code}. Open the app and enter it to sign in. Expires in 10 minutes 🔐`,
        });
        console.log(`[romy-webhook] login code sent to ${fromPhone}`);
        return;
      }
    }

    await webhookContext.run({ householdId: household.id }, async () => {
    // ── Confirmation intercept ──────────────────────────────────────────────
    // If the sender has reminders awaiting confirmation AND this message looks
    // like an acknowledgement, mark them confirmed and skip the AI entirely.
    const pendingConfirmations = await db.select().from(remindersTable)
      .where(
        and(
          eq(remindersTable.householdId, household.id),
          eq(remindersTable.awaitingConfirmation, true),
        )
      );

    if (pendingConfirmations.length > 0 && isConfirmationMessage(messageBody.trim())) {
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);

      // Fetch contacts once for todo syncing
      const allContacts = await db.select().from(householdContactsTable)
        .where(eq(householdContactsTable.householdId, household.id));

      for (const r of pendingConfirmations) {
        await db.update(remindersTable)
          .set({ awaitingConfirmation: false, lastFollowupAt: null })
          .where(eq(remindersTable.id, r.id));

        // Log to task_completions for EOD reporting
        await db.insert(taskCompletionsTable).values({
          householdId: household.id,
          reminderId: r.id,
          description: r.description,
          tags: r.tags ?? null,
          completedBy: ownerName,
          completedAt: now,
        });

        // Mark the linked todo as done (if one exists for today)
        const contact = allContacts.find(c => {
          const full = `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase();
          return full === r.owner.toLowerCase();
        });
        if (contact) {
          await db.update(contactTodosTable)
            .set({ done: true })
            .where(
              and(
                eq(contactTodosTable.contactId, contact.id),
                eq(contactTodosTable.reminderId, r.id),
                eq(contactTodosTable.reminderDate, todayStr),
                eq(contactTodosTable.done, false),
              )
            );
        }

        // Auto-mark linked shopping item as purchased
        if (r.linkedShoppingItemId) {
          await db.update(shoppingItemsTable)
            .set({ inCart: false, updatedAt: new Date() })
            .where(and(
              eq(shoppingItemsTable.id, r.linkedShoppingItemId),
              eq(shoppingItemsTable.householdId, household.id),
            ));
        }

        // ── Group task cross-notification ─────────────────────────────────
        // If this reminder was created from a group thread request, text the
        // requester back so they know it's done.
        if (r.requesterPhone && r.requesterMessage) {
          try {
            // Send to the group thread if we can find it, else direct to requester
            const allGroupThreads = await db.select().from(groupThreadsTable)
              .where(and(eq(groupThreadsTable.householdId, household.id), eq(groupThreadsTable.active, true)));
            const reqNorm = normalizePhone(r.requesterPhone);
            const gt = allGroupThreads.find(g =>
              normalizePhone(g.ownerPhone) === reqNorm ||
              normalizePhone(g.contactPhone) === reqNorm
            );
            if (gt) {
              await romySendGroup([gt.ownerPhone, gt.contactPhone], r.requesterMessage);
            } else {
              await romySend(r.requesterPhone, r.requesterMessage);
            }
          } catch (err) {
            console.error("[romy-webhook] requester cross-notification failed:", err);
          }
        }
      }
      const tasks = pendingConfirmations.map(r => `"${r.description}"`).join(", ");
      const reply = `✓ Got it! Marked as done: ${tasks}`;
      await romySend(fromPhone, reply);
      emitRomyEvent({ type: "done", body: `Confirmed: ${tasks}`, from: fromPhone });
      console.log(`[romy-webhook] confirmation received for ${tasks}`);
      return;
    }
    // ───────────────────────────────────────────────────────────────────────

    // Fetch current reminders, shopping context, and memories
    const [activeReminders, shoppingText, allMemories, allContacts] = await Promise.all([
      fetchReminders(household.id),
      fetchShoppingContext(household.id),
      fetchMemories(household.id),
      db.select().from(householdContactsTable).where(eq(householdContactsTable.householdId, household.id)),
    ]);
    const remindersText = formatRemindersForPrompt(activeReminders, timezone);
    const memoriesText = formatMemoriesForPrompt(allMemories, allContacts);

    // ── Group thread context ──────────────────────────────────────────────────
    let groupContext: Parameters<typeof buildSystemPrompt>[4] | undefined;
    if (isGroupThread && groupThread) {
      // Find the contact whose phone matches the group thread
      const groupContact = allContacts.find(c => c.phone && normalizePhone(c.phone) === normalizePhone(groupThread!.contactPhone));
      const groupContactName = groupContact
        ? `${groupContact.firstName}${groupContact.lastName ? " " + groupContact.lastName : ""}`
        : "Unknown";
      const ownerFullName = [household.ownerFirstName, household.ownerLastName].filter(Boolean).join(" ") || ownerName;

      // Determine who's speaking and who the other participant is
      const fromNorm = normalizePhone(fromPhone);
      const isContactSpeaking = groupContact?.phone && normalizePhone(groupContact.phone) === fromNorm;
      const speakerName = isContactSpeaking ? groupContactName : ownerFullName;
      const otherName = isContactSpeaking ? ownerFullName : groupContactName;
      const otherPhone = isContactSpeaking ? groupThread.ownerPhone : groupThread.contactPhone;

      const membersText = [
        `- ${ownerFullName} (owner) — phone: ${groupThread.ownerPhone}`,
        `- ${groupContactName} (${groupContact?.relationship ?? "contact"}) — phone: ${groupThread.contactPhone}`,
      ].join("\n");

      groupContext = { speakerName, otherParticipants: `${otherName} (${otherPhone})`, membersText };
    }

    // Build message history
    const history = getHistory(fromPhone);

    // If media was attached, build a vision-capable content array
    const imageAttachments = mediaAttachments.filter(m => m.type?.startsWith("image/"));
    let userMsg: Msg;
    if (imageAttachments.length > 0) {
      const contentParts: OpenAI.Chat.ChatCompletionContentPart[] = [];
      // Include text first (if any)
      const textBody = messageBody?.trim() ?? "";
      if (textBody) contentParts.push({ type: "text", text: textBody });
      // Then each image
      for (const img of imageAttachments) {
        contentParts.push({ type: "image_url", image_url: { url: img.url, detail: "auto" } });
      }
      // If picture-only, add a hint so the AI knows there's no accompanying text
      if (!textBody) contentParts.push({ type: "text", text: "(picture received, no caption)" });
      userMsg = { role: "user", content: JSON.stringify(contentParts) };
    } else {
      userMsg = { role: "user", content: messageBody?.trim() ?? "" };
    }

    // For the actual OpenAI call, use the rich content when images are present
    const userMsgForAI: OpenAI.Chat.ChatCompletionMessageParam = imageAttachments.length > 0
      ? { role: "user", content: JSON.parse(userMsg.content) as OpenAI.Chat.ChatCompletionContentPart[] }
      : { role: "user", content: userMsg.content };

    const allMsgs: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: await buildSystemPrompt(timezone, remindersText, shoppingText, memoriesText, groupContext, { email: household.ownerEmail, phone: household.ownerPhone }) },
      ...history,
      userMsgForAI,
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

    // Log AI cost from actual token usage
    if (completion.usage) {
      logAiCost(household.id, "ai_romy", completion.usage.prompt_tokens, completion.usage.completion_tokens).catch(() => {});
    }

    const choice = completion.choices[0];
    const toolCall = choice?.message?.tool_calls?.[0];
    if (!toolCall) {
      console.error("[romy-webhook] AI returned no tool call");
      return;
    }

    const fnName = toolCall.function.name;
    const args = JSON.parse(toolCall.function.arguments);

    if (fnName === "reply") {
      await romySend(fromPhone, args.message);
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: args.message }]);
      emitRomyEvent({ type: "done", reply: args.message });

    } else if (fnName === "create_reminder") {
      // Guard: if dueAt is already in the past, tell the user instead of saving
      if (args.isOneTime && args.dueAt) {
        const dueAt = new Date(args.dueAt);
        if (dueAt.getTime() < Date.now() - 60_000) {
          const msg = `That time has already passed. Did you mean a different time?`;
          await romySend(fromPhone, msg);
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
        daysOfWeek: Array.isArray(args.daysOfWeek) ? args.daysOfWeek.join(",") : null,
        referenceDate: args.referenceDate ?? null,
        tags: Array.isArray(args.tags) ? args.tags.join(",") : null,
        deliveryChannel: "text",
        active: true,
        daysBefore: 0,
      });

      const confirmation = args.confirmationMessage ?? "Got it! Reminder set.";
      await romySend(fromPhone, confirmation);
      emitRomyEvent({ type: "done", reply: confirmation });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] reminder created for ${ownerName}: "${args.description}"`);

    } else if (fnName === "update_reminder") {
      // Guard: verify the reminder belongs to this household
      const existing = activeReminders.find(r => r.id === args.id);
      if (!existing) {
        const msg = "I couldn't find that reminder. Can you describe it again?";
        await romySend(fromPhone, msg);
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }

      // Guard: new dueAt in the past?
      if (args.dueAt) {
        const dueAt = new Date(args.dueAt);
        if (dueAt.getTime() < Date.now() - 60_000) {
          const msg = `That time has already passed. Did you mean a different time?`;
          await romySend(fromPhone, msg);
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
      if (args.daysOfWeek !== undefined) updates.daysOfWeek = Array.isArray(args.daysOfWeek) ? args.daysOfWeek.join(",") : null;
      if (args.referenceDate !== undefined) updates.referenceDate = args.referenceDate;
      if (args.tags !== undefined) updates.tags = Array.isArray(args.tags) ? args.tags.join(",") : null;

      await db.update(remindersTable)
        .set(updates)
        .where(and(eq(remindersTable.id, args.id), eq(remindersTable.householdId, household.id)));

      const confirmation = args.confirmationMessage ?? "Done! Reminder updated.";
      await romySend(fromPhone, confirmation);
      emitRomyEvent({ type: "done", reply: confirmation });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] reminder ${args.id} updated for ${ownerName}`);

    } else if (fnName === "delete_reminder") {
      const existing = activeReminders.find(r => r.id === args.id);
      if (!existing) {
        const msg = "I couldn't find that reminder. Can you describe it again?";
        await romySend(fromPhone, msg);
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }

      await db.delete(remindersTable)
        .where(and(eq(remindersTable.id, args.id), eq(remindersTable.householdId, household.id)));

      const confirmation = args.confirmationMessage ?? "Done! Reminder deleted.";
      await romySend(fromPhone, confirmation);
      emitRomyEvent({ type: "done", reply: confirmation });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] reminder ${args.id} deleted for ${ownerName}`);

    } else if (fnName === "add_to_cart") {
      const { item_id, confirmation_message } = args;
      const [item] = await db.update(shoppingItemsTable)
        .set({ inCart: true, updatedAt: new Date(), addedByContactId: contactId ?? null })
        .where(and(eq(shoppingItemsTable.id, item_id), eq(shoppingItemsTable.householdId, household.id)))
        .returning();
      if (!item) {
        const msg = "I couldn't find that item. Want me to create it?";
        await romySend(fromPhone, msg);
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
      } else {
        await romySend(fromPhone, confirmation_message);
        emitRomyEvent({ type: "done", reply: confirmation_message });
        conversations.delete(fromPhone);
      }

    } else if (fnName === "create_shopping_item") {
      const { name, store_name, quantity, add_to_cart: addToCart, confirmation_message } = args;

      // Find or create the store if specified
      let storeId: number | null = null;
      if (store_name) {
        const existingStores = await db.select().from(shoppingStoresTable)
          .where(eq(shoppingStoresTable.householdId, household.id));
        const existingStore = existingStores.find(s =>
          s.name.toLowerCase() === (store_name as string).toLowerCase()
        );
        if (existingStore) {
          storeId = existingStore.id;
        } else {
          const [newStore] = await db.insert(shoppingStoresTable)
            .values({ householdId: household.id, name: store_name as string })
            .returning();
          storeId = newStore.id;
        }
      }

      await db.insert(shoppingItemsTable).values({
        householdId: household.id,
        name: name as string,
        storeId,
        quantity: quantity ?? null,
        inCart: addToCart !== false, // default true
        addedByContactId: (addToCart !== false) ? (contactId ?? null) : null,
      });

      await romySend(fromPhone, confirmation_message);
      emitRomyEvent({ type: "done", reply: confirmation_message });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] shopping item created: "${name}"${store_name ? ` at ${store_name}` : ""}`);

    } else if (fnName === "buy_item_on_date") {
      const { name, store_name, quantity, due_date, confirmation_message } = args as {
        name: string;
        store_name?: string;
        quantity?: string;
        due_date: string; // YYYY-MM-DD
        confirmation_message: string;
      };

      // ── 1. Find or create store ───────────────────────────────────────────
      let storeId: number | null = null;
      if (store_name) {
        const existingStores = await db.select().from(shoppingStoresTable)
          .where(eq(shoppingStoresTable.householdId, household.id));
        const existingStore = existingStores.find(s =>
          s.name.toLowerCase() === store_name.toLowerCase()
        );
        if (existingStore) {
          storeId = existingStore.id;
        } else {
          const [newStore] = await db.insert(shoppingStoresTable)
            .values({ householdId: household.id, name: store_name })
            .returning();
          storeId = newStore.id;
        }
      }

      // ── 2. Add to shopping list ───────────────────────────────────────────
      const [insertedItem] = await db.insert(shoppingItemsTable).values({
        householdId: household.id,
        name,
        storeId,
        quantity: quantity ?? null,
        inCart: true,
        addedByContactId: contactId ?? null,
      }).returning();

      // ── 3. Create one-time reminder for the target date ───────────────────
      // Set dueAt to 9 AM in the household's timezone on the specified date
      const tz = household.timezone ?? "America/Chicago";
      const dueAt = new Date(`${due_date}T09:00:00`);
      // Adjust for timezone offset so it fires at 9am local time
      const tzOffset = new Intl.DateTimeFormat("en-US", {
        timeZone: tz, timeZoneName: "shortOffset",
      }).formatToParts(dueAt).find(p => p.type === "timeZoneName")?.value ?? "";
      const offsetMatch = tzOffset.match(/([+-])(\d+)(?::(\d+))?/);
      const offsetMinutes = offsetMatch
        ? (parseInt(offsetMatch[2]) * 60 + parseInt(offsetMatch[3] ?? "0")) * (offsetMatch[1] === "+" ? -1 : 1)
        : 0;
      dueAt.setMinutes(dueAt.getMinutes() + offsetMinutes);

      const reminderDescription = store_name
        ? `Buy ${name} at ${store_name}`
        : `Buy ${name}`;

      await db.insert(remindersTable).values({
        householdId: household.id,
        owner: ownerName.toLowerCase(),
        description: reminderDescription,
        isOneTime: true,
        dueAt,
        deliveryChannel: "text",
        active: true,
        daysBefore: 0,
        linkedShoppingItemId: insertedItem?.id ?? null,
      });

      await romySend(fromPhone, confirmation_message);
      emitRomyEvent({ type: "done", reply: confirmation_message });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] buy_item_on_date: "${name}"${store_name ? ` at ${store_name}` : ""} on ${due_date}`);

    } else if (fnName === "remove_from_cart") {
      const { item_id, confirmation_message } = args;
      await db.update(shoppingItemsTable)
        .set({ inCart: false, updatedAt: new Date() })
        .where(and(eq(shoppingItemsTable.id, item_id), eq(shoppingItemsTable.householdId, household.id)));
      await romySend(fromPhone, confirmation_message);
      emitRomyEvent({ type: "done", reply: confirmation_message });
      conversations.delete(fromPhone);

    } else if (fnName === "create_store") {
      const { name, confirmation_message } = args;
      const existing = await db.select().from(shoppingStoresTable)
        .where(eq(shoppingStoresTable.householdId, household.id));
      const found = existing.find(s => s.name.toLowerCase() === (name as string).toLowerCase());
      if (!found) {
        await db.insert(shoppingStoresTable)
          .values({ householdId: household.id, name: name as string });
      }
      await romySend(fromPhone, confirmation_message);
      emitRomyEvent({ type: "done", reply: confirmation_message });
      conversations.delete(fromPhone);

    } else if (fnName === "reassign_task") {
      const { reminder_id, reminder_description, new_owner_name, note, confirmation_message } = args;
      const todayStr = new Date().toISOString().slice(0, 10);

      // Find the reminder
      let targetReminder = reminder_id
        ? activeReminders.find(r => r.id === reminder_id)
        : activeReminders.find(r => reminder_description && r.description.toLowerCase().includes((reminder_description as string).toLowerCase()));

      if (!targetReminder) {
        const msg = "I couldn't find that reminder. Can you describe it more specifically?";
        await romySend(fromPhone, msg);
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }

      // Find the new owner contact
      const allContacts = await db.select().from(householdContactsTable)
        .where(eq(householdContactsTable.householdId, household.id));
      const newContact = allContacts.find(c => {
        const full = `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase();
        return full.includes((new_owner_name as string).toLowerCase()) ||
          c.firstName.toLowerCase() === (new_owner_name as string).toLowerCase();
      });
      if (!newContact) {
        const msg = `I couldn't find ${new_owner_name} in your household contacts. Check the spelling?`;
        await romySend(fromPhone, msg);
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }

      // Find the current owner's contact to locate the todo
      const currentContact = allContacts.find(c => {
        const full = `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase();
        return full === targetReminder!.owner.toLowerCase();
      });

      let todoMoved = false;
      if (currentContact) {
        // Find the todo linked to this reminder for today
        const [existingTodo] = await db.select().from(contactTodosTable)
          .where(
            and(
              eq(contactTodosTable.contactId, currentContact.id),
              eq(contactTodosTable.reminderId, targetReminder.id),
              eq(contactTodosTable.reminderDate, todayStr),
              eq(contactTodosTable.done, false),
            )
          ).limit(1);

        if (existingTodo) {
          // Move the todo to the new contact (and update its title with optional note)
          const newTitle = note
            ? `${existingTodo.title} (${note})`
            : existingTodo.title;
          await db.update(contactTodosTable)
            .set({ contactId: newContact.id, title: newTitle })
            .where(eq(contactTodosTable.id, existingTodo.id));
          todoMoved = true;
        }
      }

      // If no existing todo, create one for the new owner
      if (!todoMoved) {
        const title = note
          ? `${targetReminder.description} (${note})`
          : targetReminder.description;
        await db.insert(contactTodosTable).values({
          contactId: newContact.id,
          title,
          done: false,
          priority: "normal",
          dueDate: todayStr,
          reminderId: targetReminder.id,
          reminderDate: todayStr,
        });
      }

      // Send heads-up to new owner if they have a phone
      if (newContact.phone) {
        const headsUp = note
          ? `Hey ${newContact.firstName}! ${ownerName} asked if you could handle: "${targetReminder.description}" today. ${note}`
          : `Hey ${newContact.firstName}! ${ownerName} is passing "${targetReminder.description}" to your list for today.`;
        await romySend(newContact.phone, headsUp);
      }

      const confirmMsg = confirmation_message ?? `Done! Moved "${targetReminder.description}" to ${newContact.firstName}'s list.`;
      await romySend(fromPhone, confirmMsg);
      emitRomyEvent({ type: "done", reply: confirmMsg });
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: confirmMsg }]);
      console.log(`[romy-webhook] reassign_task: "${targetReminder.description}" moved to ${newContact.firstName}`);

    } else if (fnName === "add_household_member") {
      const { first_name, last_name, phone, relationship, permission_request } = args;
      // Create the contact record
      const [newContact] = await db.insert(householdContactsTable).values({
        householdId: household.id,
        firstName: first_name,
        lastName: last_name ?? null,
        phone: phone,
        relationship: relationship ?? null,
      }).returning();
      // Ask the owner for permission
      await romySend(fromPhone, permission_request);
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: permission_request }]);
      emitRomyEvent({ type: "done", reply: permission_request });
      console.log(`[romy-webhook] added household member: ${first_name} (id:${newContact.id})`);

    } else if (fnName === "onboard_household_member") {
      const { contact_first_name, intro_message, group_intro_message, confirmation_message } = args;
      // Find the contact
      const allContacts = await db.select().from(householdContactsTable)
        .where(eq(householdContactsTable.householdId, household.id));
      const target = allContacts.find(c => c.firstName.toLowerCase() === (contact_first_name as string).toLowerCase());
      if (!target || !target.phone) {
        const msg = `I couldn't find ${contact_first_name} in your household contacts with a phone number.`;
        await romySend(fromPhone, msg);
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        emitRomyEvent({ type: "done", reply: msg });
        return;
      }
      // 1. Text the new member directly to introduce Romy
      await romySend(target.phone, intro_message);
      // 2. Create the group thread record (upsert)
      const ownerPhone = household.ownerPhone ?? fromPhone;
      await db.insert(groupThreadsTable).values({
        householdId: household.id,
        contactId: target.id,
        ownerPhone,
        contactPhone: target.phone,
        active: true,
      }).onConflictDoUpdate({
        target: [groupThreadsTable.householdId, groupThreadsTable.contactId],
        set: { active: true, contactPhone: target.phone, ownerPhone },
      });
      // 3. Send group intro message to the group thread
      await romySendGroup([ownerPhone, target.phone], group_intro_message);
      // 4. Confirm to owner
      await romySend(fromPhone, confirmation_message);
      emitRomyEvent({ type: "done", reply: confirmation_message });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] onboarded ${contact_first_name} — group thread created`);

    } else if (fnName === "create_group_task") {
      const { task_description, assignee_name, requester_phone, delay_minutes, group_acknowledgement, direct_message, completion_message } = args;
      // Find the assignee contact
      const allContacts = await db.select().from(householdContactsTable)
        .where(eq(householdContactsTable.householdId, household.id));
      const assignee = allContacts.find(c =>
        c.firstName.toLowerCase() === (assignee_name as string).toLowerCase()
      );

      const dueAt = new Date(Date.now() + ((delay_minutes as number) ?? 10) * 60 * 1000);

      // Determine assignee owner string — could be owner or a contact
      let assigneeOwner = ownerName.toLowerCase();
      if (assignee) {
        assigneeOwner = `${assignee.firstName}${assignee.lastName ? " " + assignee.lastName : ""}`.toLowerCase();
      }

      // Create reminder for the assignee
      const [reminder] = await db.insert(remindersTable).values({
        householdId: household.id,
        owner: assigneeOwner,
        description: task_description,
        isOneTime: true,
        dueAt,
        deliveryChannel: "text",
        active: true,
        daysBefore: 0,
        requesterPhone: requester_phone,
        requesterMessage: completion_message,
      }).returning();

      // Acknowledge in the group thread
      if (isGroupThread && groupParticipantPhones.length > 0) {
        await romySendGroup(groupParticipantPhones, group_acknowledgement);
      } else {
        await romySend(fromPhone, group_acknowledgement);
      }

      // Text the assignee directly if they have a phone
      const assigneePhone = assignee?.phone ?? (normalizePhone(fromPhone) !== normalizePhone(requester_phone as string) ? fromPhone : null);
      if (assigneePhone) {
        await romySend(assigneePhone, direct_message);
      }

      emitRomyEvent({ type: "done", reply: group_acknowledgement });
      conversations.delete(fromPhone);
      console.log(`[romy-webhook] group task created: "${task_description}" for ${assignee_name} (reminder id:${reminder.id})`);

    } else if (fnName === "send_eod_report") {
      const { tag, recipient_name, recipient_phone, confirmation_message } = args;
      const personName = recipient_name ?? ownerName;

      // Query today's completions filtered by tag
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      const allCompletions = await db.select().from(taskCompletionsTable)
        .where(eq(taskCompletionsTable.householdId, household.id));

      const needle = (tag ?? "").toLowerCase();
      const todayCompletions = allCompletions.filter(c => {
        if (!c.completedAt) return false;
        const ts = c.completedAt.getTime();
        if (ts < todayStart.getTime() || ts > todayEnd.getTime()) return false;
        if (needle) {
          const tags = (c.tags ?? "").split(",").map(t => t.trim().toLowerCase());
          return tags.some(t => t.includes(needle));
        }
        return true;
      });

      let reportText: string;
      if (todayCompletions.length === 0) {
        reportText = `No tasks completed today${tag ? ` tagged "${tag}"` : ""}.`;
      } else {
        const items = todayCompletions.map(c => c.description);
        if (items.length === 1) {
          reportText = `Here's ${personName}'s day: ${items[0]}. ✓`;
        } else {
          const last = items.splice(-1)[0];
          reportText = `Here's ${personName}'s day: ${items.join(", ")}, and ${last}. ✓`;
        }
      }

      // Send to the requester
      const confirmMsg = confirmation_message ?? `EOD report sent!`;
      if (recipient_phone && normalizePhone(recipient_phone) !== normalizePhone(fromPhone)) {
        // Send report to recipient, confirmation to requester
        await romySend(recipient_phone, reportText);
        await romySend(fromPhone, `${confirmMsg}\n\n${reportText}`);
      } else {
        await romySend(fromPhone, reportText);
      }

      emitRomyEvent({ type: "done", reply: reportText });
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: reportText }]);
      console.log(`[romy-webhook] EOD report sent for tag "${tag}" — ${todayCompletions.length} completions`);

    } else if (fnName === "save_memory") {
      const { content, label, person_name, confirmation_message } = args;

      // Resolve optional contact
      let contactId: number | null = null;
      if (person_name) {
        const match = allContacts.find(c =>
          c.firstName.toLowerCase() === (person_name as string).toLowerCase() ||
          `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase() === (person_name as string).toLowerCase()
        );
        if (match) contactId = match.id;
      }

      await db.insert(memoriesTable).values({
        householdId: household.id,
        contactId,
        label: label?.trim() || null,
        content: (content as string).trim(),
      });

      const confirmation = confirmation_message ?? "Got it — I'll remember that 🧠";
      await romySend(fromPhone, confirmation);
      emitRomyEvent({ type: "done", reply: confirmation });
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: confirmation }]);
      console.log(`[romy-webhook] memory saved${contactId ? ` for contact #${contactId}` : " (household)"}: "${content}"`);

    } else if (fnName === "create_report_schedule") {
      const {
        title,
        send_time,
        frequency,
        day_of_week,
        day_of_month,
        sections,
        confirmation_message,
      } = args as {
        title: string;
        send_time: string;
        frequency: "daily" | "weekly" | "monthly";
        day_of_week?: number;
        day_of_month?: number;
        sections?: string;
        confirmation_message: string;
      };

      await db.insert(reportSchedulesTable).values({
        householdId,
        title,
        frequency,
        sendTime: send_time,
        dayOfWeek: day_of_week ?? null,
        dayOfMonth: day_of_month ?? null,
        deliveryChannel: "sms",
        recipientPhone: fromPhone,
        sections: sections ?? "reminders,tasks,events",
        active: true,
      });

      await romySend(fromPhone, confirmation_message);
      emitRomyEvent({ type: "done", reply: confirmation_message });
      pushHistory(fromPhone, [userMsg, { role: "assistant", content: confirmation_message }]);
      console.log(`[romy-webhook] report schedule created: "${title}" ${frequency} at ${send_time} → ${fromPhone}`);

    } else if (fnName === "send_contact_card") {
      const { contact_name, confirmation_message } = args;

      // Resolve the contact by name
      const match = allContacts.find(c =>
        c.firstName.toLowerCase() === (contact_name as string).toLowerCase().split(" ")[0] ||
        `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase() === (contact_name as string).toLowerCase()
      );

      if (!match) {
        const notFound = `I couldn't find anyone named "${contact_name}" in the household contacts.`;
        await romySend(fromPhone, notFound);
        emitRomyEvent({ type: "done", reply: notFound });
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: notFound }]);
      } else {
        const vcardContact: VcardContact = {
          firstName: match.firstName,
          lastName: match.lastName,
          phone: match.phone,
          email: match.email,
          address: match.address,
          birthday: match.birthday,
        };
        const vcardUrl = generateVcardToken(vcardContact);
        const msg = `${confirmation_message ?? `Here's ${match.firstName}'s contact 📇`}\n\n${vcardUrl}`;
        await romySend(fromPhone, msg);
        emitRomyEvent({ type: "done", reply: msg });
        pushHistory(fromPhone, [userMsg, { role: "assistant", content: msg }]);
        console.log(`[romy-webhook] contact card sent for ${match.firstName} ${match.lastName ?? ""} → ${vcardUrl}`);
      }
    }
    }); // end webhookContext.run
  } catch (err) {
    console.error("[romy-webhook] error:", err);
  }
});

export default router;
