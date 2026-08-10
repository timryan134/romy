/**
 * Reminder scheduler — fires every 5 minutes and delivers due reminders
 * via SMS (OpenPhone) and/or email (Mailgun).
 *
 * Delivery lookup order:
 *   1. Match reminder.owner (lowercase full name) against household_contacts
 *      to get the contact's phone / email.
 *   2. Fall back to household owner's phone / email if no contact match.
 */
import cron from "node-cron";
import { db, remindersTable, householdsTable, householdContactsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { sendEmail } from "../lib/mailgun";

async function resolveDelivery(
  householdId: number,
  owner: string,
): Promise<{ phone: string | null; email: string | null }> {
  // Try to find a contact whose full name matches the owner field
  const contacts = await db.select().from(householdContactsTable)
    .where(eq(householdContactsTable.householdId, householdId));

  const match = contacts.find(c => {
    const full = `${c.firstName} ${c.lastName ?? ""}`.trim().toLowerCase();
    return full === owner.toLowerCase();
  });

  if (match) {
    return { phone: match.phone ?? null, email: match.email ?? null };
  }

  // Fall back to household owner
  const [household] = await db.select().from(householdsTable)
    .where(eq(householdsTable.id, householdId)).limit(1);
  return {
    phone: household?.ownerPhone ?? null,
    email: household?.ownerEmail ?? null,
  };
}

async function sendReminder(
  reminder: typeof remindersTable.$inferSelect,
): Promise<void> {
  const { phone, email } = await resolveDelivery(reminder.householdId, reminder.owner);
  const channel = reminder.deliveryChannel ?? "email";
  const text = `Reminder: ${reminder.description}`;

  const promises: Promise<unknown>[] = [];

  if ((channel === "text" || channel === "both") && phone) {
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
    return;
  }

  await Promise.all(promises);
  console.log(`[reminders] Delivered reminder ${reminder.id} to ${reminder.owner} via ${channel}`);
}

function shouldFire(
  reminder: typeof remindersTable.$inferSelect,
  now: Date,
): boolean {
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const today = now.getDay();       // 0=Sun … 6=Sat
  const todayDate = now.getDate();

  if (reminder.isOneTime && reminder.dueAt) {
    // One-time: fire if dueAt is within the next 5 minutes
    const diff = reminder.dueAt.getTime() - now.getTime();
    // Use strict < (not <=) so a reminder due at exactly :00 doesn't pass
    // both the :55 run (diff = 5min exactly) and the :00 run (diff = 0).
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

  return false;
}

async function checkAndSend(): Promise<void> {
  const now = new Date();

  const active = await db.select().from(remindersTable)
    .where(eq(remindersTable.active, true));

  for (const reminder of active) {
    if (!shouldFire(reminder, now)) continue;

    try {
      await sendReminder(reminder);
    } catch (err) {
      console.error(`[reminders] Unexpected error for reminder ${reminder.id}:`, err);
    }

    // Deactivate one-time reminders after firing
    if (reminder.isOneTime) {
      await db.update(remindersTable)
        .set({ active: false })
        .where(eq(remindersTable.id, reminder.id));
    }
  }
}

export function startReminderScheduler(): void {
  // Run every 5 minutes
  cron.schedule("*/5 * * * *", async () => {
    try {
      await checkAndSend();
    } catch (err) {
      console.error("[reminders] Scheduler error:", err);
    }
  });

  console.log("[reminders] Scheduler started (every 5 min)");
}
