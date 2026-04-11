import { Router, type IRouter } from "express";
import { db, emailScheduleTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const router: IRouter = Router();

router.get("/email-schedule", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [row] = await db.select().from(emailScheduleTable).where(eq(emailScheduleTable.userId, req.user.id));
  res.json({ schedule: row ?? null });
});

router.put("/email-schedule", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { frequency, sendTime, dayOfWeek, enabled } = req.body;
  const userId = req.user.id;
  const now = Date.now();

  const existing = await db.select().from(emailScheduleTable).where(eq(emailScheduleTable.userId, userId));
  if (existing.length > 0) {
    const [updated] = await db.update(emailScheduleTable)
      .set({ frequency, sendTime, dayOfWeek: dayOfWeek ?? 1, enabled: enabled ? 1 : 0, updatedAt: now })
      .where(eq(emailScheduleTable.userId, userId))
      .returning();
    res.json({ schedule: updated });
  } else {
    const [created] = await db.insert(emailScheduleTable).values({
      id: randomUUID(), userId, frequency, sendTime: sendTime ?? "08:00",
      dayOfWeek: dayOfWeek ?? 1, enabled: enabled ? 1 : 0, updatedAt: now,
    }).returning();
    res.json({ schedule: created });
  }
});

export default router;
