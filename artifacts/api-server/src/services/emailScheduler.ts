import cron from "node-cron";
import { db, emailScheduleTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sendSummaryEmails } from "../lib/sendSummaryEmails";

export function startEmailScheduler() {
  // Run every minute — check if any schedule should fire
  cron.schedule("* * * * *", async () => {
    try {
      const schedules = await db.select().from(emailScheduleTable).where(eq(emailScheduleTable.enabled, 1));
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      const currentHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const currentDow = now.getDay(); // 0=Sun … 6=Sat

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
          const { sent } = await sendSummaryEmails(schedule.userId);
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
