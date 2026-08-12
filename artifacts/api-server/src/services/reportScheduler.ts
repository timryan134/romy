/**
 * Report Scheduler
 *
 * Runs every minute. For every active report schedule whose `sendTime` matches
 * the current local time (in the household's timezone) and hasn't been sent
 * today, it builds an SMS digest and fires it via OpenPhone.
 *
 * Morning reports (sendTime < "12:00") cover TODAY's reminders.
 * Evening reports (sendTime >= "12:00") cover TOMORROW's reminders.
 */

import cron from "node-cron";
import { db, reportSchedulesTable, remindersTable, householdsTable, shoppingItemsTable, shoppingStoresTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";

// ── Timezone helpers ──────────────────────────────────────────────────────────

/** Current HH:MM and YYYY-MM-DD in the given IANA timezone. */
function nowInZone(tz: string): { hhmm: string; dateStr: string } {
  const now = new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(now).map(p => [p.type, p.value])
  );
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return {
    hhmm: `${hour}:${parts.minute}`,
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

/** YYYY-MM-DD for today + `offset` days, in the given timezone. */
function dateOffset(tz: string, offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
}

/** Day-of-week (0=Sun…6=Sat) for a YYYY-MM-DD string. */
function dowOf(dateStr: string): number {
  return new Date(dateStr + "T12:00:00").getDay();
}

// ── Reminder firing logic ─────────────────────────────────────────────────────

type ReminderRow = typeof remindersTable.$inferSelect;

function firesOnDate(r: ReminderRow, dateStr: string): boolean {
  if (!r.active) return false;
  const dow = dowOf(dateStr);
  if (r.isOneTime) {
    return !!r.dueAt && r.dueAt.toISOString().slice(0, 10) === dateStr;
  }
  if (r.frequency === "daily") return true;
  if (r.frequency === "weekly") return r.dayOfWeek === dow;
  if (r.frequency === "monthly") {
    return r.dayOfMonth === parseInt(dateStr.slice(8), 10);
  }
  if (r.frequency === "specific_days") {
    const days = (r.daysOfWeek ?? "").split(",").map(Number).filter(n => !isNaN(n));
    return days.includes(dow);
  }
  if (r.frequency === "biweekly") {
    if (r.dayOfWeek !== dow || !r.referenceDate) return false;
    const ref = new Date(r.referenceDate + "T12:00:00");
    const target = new Date(dateStr + "T12:00:00");
    const diffDays = Math.round((target.getTime() - ref.getTime()) / 86400000);
    return diffDays >= 0 && diffDays % 14 === 0;
  }
  return false;
}

// ── SMS content builder ───────────────────────────────────────────────────────

function friendlyDate(dateStr: string): string {
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric",
  });
}

async function buildSms(
  report: typeof reportSchedulesTable.$inferSelect,
  household: typeof householdsTable.$inferSelect,
): Promise<string | null> {
  const tz = household.timezone ?? "America/Chicago";
  const { dateStr: todayStr } = nowInZone(tz);
  const isMorning = report.sendTime < "12:00";
  const targetDateStr = isMorning ? todayStr : dateOffset(tz, 1);

  // ── Reminders firing on target date ────────────────────────────────────────
  const allReminders = await db
    .select()
    .from(remindersTable)
    .where(and(eq(remindersTable.householdId, household.id), eq(remindersTable.active, true)));

  const firing = allReminders.filter(r => firesOnDate(r, targetDateStr));

  // Exclude reminders that are linked to a shopping item — those show up in
  // the shopping section instead so we don't duplicate them.
  const linkedShoppingIds = new Set(
    firing.filter(r => r.linkedShoppingItemId != null).map(r => r.linkedShoppingItemId!)
  );
  const standaloneReminders = firing.filter(r => r.linkedShoppingItemId == null);

  // ── Shopping items linked to a reminder firing today/tomorrow ──────────────
  // Also grab any shopping item whose linked reminder fires on the target date.
  const shoppingDue = linkedShoppingIds.size > 0
    ? await db
        .select({ item: shoppingItemsTable, store: shoppingStoresTable })
        .from(shoppingItemsTable)
        .leftJoin(shoppingStoresTable, eq(shoppingItemsTable.storeId, shoppingStoresTable.id))
        .where(and(
          eq(shoppingItemsTable.householdId, household.id),
          eq(shoppingItemsTable.inCart, true),
        ))
        .then(rows => rows.filter(r => linkedShoppingIds.has(r.item.id)))
    : [];

  const hasContent = standaloneReminders.length > 0 || shoppingDue.length > 0;

  // Don't send a quiet evening report with nothing to say
  if (!isMorning && !hasContent) return null;

  const greeting = isMorning
    ? `Good morning! ☀️ Here's your day, ${friendlyDate(todayStr)}`
    : `Good evening! 🌙 Here's what's coming up tomorrow, ${friendlyDate(targetDateStr)}`;

  let msg = greeting + "\n\n";

  if (standaloneReminders.length > 0) {
    msg += isMorning ? "📋 On your schedule:\n" : "📋 Coming up:\n";
    for (const r of standaloneReminders) {
      let line = `• ${r.description}`;
      if (r.isOneTime && r.dueAt) {
        const time = r.dueAt.toLocaleTimeString("en-US", {
          timeZone: tz, hour: "numeric", minute: "2-digit",
        });
        line += ` at ${time}`;
      }
      msg += line + "\n";
    }
    msg += "\n";
  }

  if (shoppingDue.length > 0) {
    msg += "🛒 Pick up:\n";
    for (const { item, store } of shoppingDue) {
      let line = `• ${item.name}`;
      if (item.quantity) line += ` (${item.quantity})`;
      if (store) line += ` — ${store.name}`;
      msg += line + "\n";
    }
    msg += "\n";
  }

  if (!hasContent) {
    msg += "✨ Nothing on the schedule — enjoy your day!\n";
  }

  return msg.trim();
}

// ── Scheduler ─────────────────────────────────────────────────────────────────

export function startReportScheduler() {
  cron.schedule("* * * * *", async () => {
    try {
      const rows = await db
        .select({ report: reportSchedulesTable, household: householdsTable })
        .from(reportSchedulesTable)
        .innerJoin(householdsTable, eq(reportSchedulesTable.householdId, householdsTable.id))
        .where(eq(reportSchedulesTable.active, true));

      for (const { report, household } of rows) {
        const tz = household.timezone ?? "America/Chicago";
        const { hhmm, dateStr } = nowInZone(tz);

        if (report.sendTime !== hhmm) continue;

        // Deduplicate — already sent today?
        if (report.lastSentAt) {
          const lastDate = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(report.lastSentAt);
          if (lastDate === dateStr) continue;
        }

        // Weekly / monthly frequency gate
        if (report.frequency === "weekly" && report.dayOfWeek !== dowOf(dateStr)) continue;
        if (report.frequency === "monthly" && report.dayOfMonth !== parseInt(dateStr.slice(8), 10)) continue;

        const to = report.recipientPhone ?? household.ownerPhone;
        if (!to) {
          console.log(`[report-scheduler] report #${report.id} "${report.title}" — no phone, skipping`);
          continue;
        }

        try {
          const sms = await buildSms(report, household);
          if (sms) {
            await sendSms({ to, content: sms });
            console.log(`[report-scheduler] sent "${report.title}" → ${to}`);
          } else {
            console.log(`[report-scheduler] skipped "${report.title}" (nothing to say)`);
          }
          // Always mark sent so we don't retry on the same minute
          await db.update(reportSchedulesTable)
            .set({ lastSentAt: new Date() })
            .where(eq(reportSchedulesTable.id, report.id));
        } catch (err) {
          console.error(`[report-scheduler] failed to send report #${report.id}:`, err);
        }
      }
    } catch (err) {
      console.error("[report-scheduler] error:", err);
    }
  });

  console.log("[reports] Report scheduler started");
}
