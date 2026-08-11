/**
 * Reminder scheduler — fires every 5 minutes and delivers due reminders
 * via SMS (OpenPhone) and/or email (Mailgun).
 *
 * Also handles the confirmation loop:
 *   • If a text reminder isn't acknowledged within 5 min → first nudge
 *   • Every 30 min after that until confirmed
 *
 * Delivery lookup order:
 *   1. Match reminder.owner (lowercase full name) against household_contacts
 *      to get the contact's phone / email.
 *   2. Fall back to household owner's phone / email if no contact match.
 */
import cron from "node-cron";
import { db, remindersTable, householdsTable, householdContactsTable, contactTodosTable } from "@workspace/db";
import { and, eq, isNotNull } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { sendEmail } from "../lib/mailgun";

async function resolveDelivery(
  householdId: number,
  owner: string,
): Promise<{ phone: string | null; email: string | null }> {
  const contacts = await db.select().from(householdContactsTable)
    .where(eq(householdContactsTable.householdId, householdId));

  const match = contacts.find(c => {
    const full = `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase();
    return full === owner.toLowerCase();
  });

  if (match) {
    return { phone: match.phone ?? null, email: match.email ?? null };
  }

  const [household] = await db.select().from(householdsTable)
    .where(eq(householdsTable.id, householdId)).limit(1);
  return {
    phone: household?.ownerPhone ?? null,
    email: household?.ownerEmail ?? null,
  };
}

/**
 * Sends the reminder and returns the SMS phone used (or null if not sent via text).
 */
async function sendReminder(
  reminder: typeof remindersTable.$inferSelect,
): Promise<string | null> {
  const { phone, email } = await resolveDelivery(reminder.householdId, reminder.owner);
  const channel = reminder.deliveryChannel ?? "email";
  const text = `Reminder: ${reminder.description}`;

  const promises: Promise<unknown>[] = [];
  let smsPhone: string | null = null;

  if ((channel === "text" || channel === "both") && phone) {
    smsPhone = phone;
    promises.push(
      sendSms({ to: phone, content: text }).catch(err =>
        console.error(`[reminders] SMS failed for reminder ${reminder.id}:`, err)
      )
    );
  }

  if ((channel === "email" || channel === "both") && email) {
    promises.push(
      sendEmail({
        to: email,
        subject: `Reminder: ${reminder.description}`,
        text,
        html: `<p style="font-family:sans-serif;font-size:15px;color:#111;">${text}</p>`,
      }).catch(err =>
        console.error(`[reminders] Email failed for reminder ${reminder.id}:`, err)
      )
    );
  }

  if (promises.length === 0) {
    console.warn(`[reminders] No delivery target for reminder ${reminder.id} (owner: ${reminder.owner}, channel: ${channel})`);
    return null;
  }

  await Promise.all(promises);
  console.log(`[reminders] Delivered reminder ${reminder.id} to ${reminder.owner} via ${channel}`);
  return smsPhone;
}

function shouldFire(
  reminder: typeof remindersTable.$inferSelect,
  now: Date,
): boolean {
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const today = now.getDay();       // 0=Sun … 6=Sat
  const todayDate = now.getDate();

  if (reminder.isOneTime && reminder.dueAt) {
    const diff = reminder.dueAt.getTime() - now.getTime();
    return diff >= 0 && diff < 5 * 60 * 1000;
  }

  if (reminder.frequency === "daily") {
    if (!reminder.reminderTime) return false;
    const [rh, rm] = reminder.reminderTime.split(":").map(Number);
    return Math.abs(currentMinute - (rh * 60 + rm)) < 5;
  }

  if (reminder.frequency === "weekly") {
    if (reminder.dayOfWeek !== today) return false;
    if (!reminder.reminderTime) return false;
    const [rh, rm] = reminder.reminderTime.split(":").map(Number);
    return Math.abs(currentMinute - (rh * 60 + rm)) < 5;
  }

  if (reminder.frequency === "monthly") {
    if (reminder.dayOfMonth !== todayDate) return false;
    if (!reminder.reminderTime) return false;
    const [rh, rm] = reminder.reminderTime.split(":").map(Number);
    return Math.abs(currentMinute - (rh * 60 + rm)) < 5;
  }

  if (reminder.frequency === "specific_days") {
    const days = (reminder.daysOfWeek ?? "").split(",").map(Number).filter(n => !isNaN(n));
    if (!days.includes(today)) return false;
    if (!reminder.reminderTime) return false;
    const [rh, rm] = reminder.reminderTime.split(":").map(Number);
    return Math.abs(currentMinute - (rh * 60 + rm)) < 5;
  }

  if (reminder.frequency === "biweekly") {
    if (reminder.dayOfWeek !== today) return false;
    if (!reminder.referenceDate || !reminder.reminderTime) return false;
    // referenceDate is YYYY-MM-DD — the first intended firing day.
    // Fire when (today − referenceDate) is a non-negative multiple of 14 days.
    const ref = new Date(reminder.referenceDate + "T12:00:00"); // noon avoids DST edge cases
    const todayNoon = new Date(now);
    todayNoon.setHours(12, 0, 0, 0);
    const diffDays = Math.round((todayNoon.getTime() - ref.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays < 0 || diffDays % 14 !== 0) return false;
    const [rh, rm] = reminder.reminderTime.split(":").map(Number);
    return Math.abs(currentMinute - (rh * 60 + rm)) < 5;
  }

  return false;
}

/**
 * After firing a reminder, create or update a todo for the reminder's owner
 * for today's date. Idempotent — if a todo already exists for this reminder + date,
 * does nothing (so re-runs are safe).
 */
async function upsertReminderTodo(
  reminder: typeof remindersTable.$inferSelect,
  today: string, // YYYY-MM-DD
): Promise<void> {
  // Find the contact whose name matches reminder.owner
  const contacts = await db.select().from(householdContactsTable)
    .where(eq(householdContactsTable.householdId, reminder.householdId));

  const contact = contacts.find(c => {
    const full = `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase();
    return full === reminder.owner.toLowerCase();
  });

  if (!contact) {
    console.warn(`[reminders] upsertReminderTodo: no contact found for owner "${reminder.owner}"`);
    return;
  }

  // Check if a todo already exists for this reminder + date
  const existing = await db.select().from(contactTodosTable)
    .where(
      and(
        eq(contactTodosTable.contactId, contact.id),
        eq(contactTodosTable.reminderId, reminder.id),
        eq(contactTodosTable.reminderDate, today),
      )
    ).limit(1);

  if (existing.length > 0) return; // already created

  await db.insert(contactTodosTable).values({
    contactId: contact.id,
    title: reminder.description,
    done: false,
    priority: "normal",
    dueDate: today,
    reminderId: reminder.id,
    reminderDate: today,
  });

  console.log(`[reminders] todo created for ${reminder.owner} → "${reminder.description}" (${today})`);
}

/** Fire due reminders and stamp confirmation state on any sent via text. */
async function checkAndSend(now: Date): Promise<void> {
  const active = await db.select().from(remindersTable)
    .where(eq(remindersTable.active, true));

  for (const reminder of active) {
    if (!shouldFire(reminder, now)) continue;

    let smsPhone: string | null = null;
    try {
      smsPhone = await sendReminder(reminder);
    } catch (err) {
      console.error(`[reminders] Unexpected error for reminder ${reminder.id}:`, err);
    }

    // Create a linked todo for the owner (if reminder has an identifiable contact)
    const todayStr = now.toISOString().slice(0, 10);
    upsertReminderTodo(reminder, todayStr).catch(err =>
      console.error(`[reminders] upsertReminderTodo failed for ${reminder.id}:`, err)
    );

    // Start confirmation tracking if sent via SMS
    const updates: Record<string, unknown> = {};
    if (smsPhone) {
      updates.awaitingConfirmation = true;
      updates.confirmationPhone = smsPhone;
      updates.confirmationSentAt = now;
      updates.lastFollowupAt = null;
    }

    // Deactivate one-time reminders after firing
    if (reminder.isOneTime) {
      updates.active = false;
    }

    if (Object.keys(updates).length > 0) {
      await db.update(remindersTable)
        .set(updates)
        .where(eq(remindersTable.id, reminder.id));
    }
  }
}

const FIRST_NUDGE_MS  =  5 * 60 * 1000;  // 5 minutes
const REPEAT_NUDGE_MS = 30 * 60 * 1000;  // 30 minutes

const FIRST_NUDGE_TEMPLATE  = (desc: string) =>
  `Hey — did you get a chance to: "${desc}"? Reply 👍 or "Done" to confirm.`;
const REPEAT_NUDGE_TEMPLATE = (desc: string) =>
  `Just checking in — were you able to: "${desc}"? Let me know when it's done!`;

/** Send nudges for any SMS reminders still awaiting confirmation. */
async function checkPendingConfirmations(now: Date): Promise<void> {
  const pending = await db.select().from(remindersTable)
    .where(eq(remindersTable.awaitingConfirmation, true));

  for (const reminder of pending) {
    if (!reminder.confirmationPhone || !reminder.confirmationSentAt) continue;

    const sentAt    = reminder.confirmationSentAt.getTime();
    const lastNudge = reminder.lastFollowupAt?.getTime() ?? null;

    let shouldNudge = false;
    let isFirstNudge = false;

    if (lastNudge === null) {
      // Haven't sent any follow-up yet — fire first nudge after 5 min
      if (now.getTime() - sentAt >= FIRST_NUDGE_MS) {
        shouldNudge  = true;
        isFirstNudge = true;
      }
    } else {
      // Already nudged — repeat every 30 min
      if (now.getTime() - lastNudge >= REPEAT_NUDGE_MS) {
        shouldNudge = true;
      }
    }

    if (!shouldNudge) continue;

    const message = isFirstNudge
      ? FIRST_NUDGE_TEMPLATE(reminder.description)
      : REPEAT_NUDGE_TEMPLATE(reminder.description);

    try {
      await sendSms({ to: reminder.confirmationPhone, content: message });
      await db.update(remindersTable)
        .set({ lastFollowupAt: now })
        .where(eq(remindersTable.id, reminder.id));
      console.log(`[reminders] Confirmation nudge sent for reminder ${reminder.id} (${isFirstNudge ? "first" : "repeat"})`);
    } catch (err) {
      console.error(`[reminders] Nudge failed for reminder ${reminder.id}:`, err);
    }
  }
}

export function startReminderScheduler(): void {
  cron.schedule("*/5 * * * *", async () => {
    const now = new Date();
    try {
      await checkAndSend(now);
    } catch (err) {
      console.error("[reminders] Scheduler error:", err);
    }
    try {
      await checkPendingConfirmations(now);
    } catch (err) {
      console.error("[reminders] Confirmation check error:", err);
    }
  });

  console.log("[reminders] Scheduler started (every 5 min)");
}
