import cron from "node-cron";
import { db, emailScheduleTable, householdsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sendSummaryEmails } from "../lib/sendSummaryEmails";

// For scheduled emails the scheduler resolves household by SCHEDULER_OWNER_EMAIL
// (same env var as the Romy scheduler). Falls back to legacy userId-scoped query
// when household lookup fails, so existing schedules keep working.
const SCHEDULER_OWNER_EMAIL = process.env.SCHEDULER_OWNER_EMAIL ?? "tim.ryan134@gmail.com";
let cachedSchedulerHouseholdId: number | null = null;

async function getSchedulerHouseholdId(): Promise<number | null> {
  if (cachedSchedulerHouseholdId !== null) return cachedSchedulerHouseholdId;
  const [row] = await db.select().from(householdsTable)
    .where(eq(householdsTable.ownerEmail, SCHEDULER_OWNER_EMAIL))
    .limit(1);
  if (row) { cachedSchedulerHouseholdId = row.id; return row.id; }
  return null;
}

export function startEmailScheduler() {
  // Run every minute — check if any schedule should fire
  cron.schedule("* * * * *", async () => {
    try {
      const schedules = await db.select().from(emailScheduleTable).where(eq(emailScheduleTable.enabled, 1));
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      const currentHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const currentDow = now.getDay(); // 0=Sun … 6=Sat

      const householdId = await getSchedulerHouseholdId();

      for (const schedule of schedules) {
        if (schedule.sendTime !== currentHHMM) continue;
        if (schedule.lastSentDate === todayStr) continue;

        if (schedule.frequency === "daily") {
          // fire every day at this time
        } else if (schedule.frequency === "weekly") {
          if (schedule.dayOfWeek !== currentDow) continue;
        } else {
          continue;
        }

        try {
          const { sent } = await sendSummaryEmails(schedule.userId, householdId);
          await db.update(emailScheduleTable)
            .set({ lastSentDate: todayStr })
            .where(eq(emailScheduleTable.userId, schedule.userId));
          console.log(`[scheduler] sent summary to ${sent} recipient(s) for user ${schedule.userId}`);
        } catch (err) {
          console.error(`[scheduler] failed to send for user ${schedule.userId}:`, err);
        }
      }
    } catch (err) {
      console.error("[scheduler] error reading schedules:", err);
    }
  });

  console.log("[scheduler] email scheduler started");
}
