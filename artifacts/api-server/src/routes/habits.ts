import { Router, type IRouter } from "express";
import { db, habitsTable, habitLogsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/habits", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const habits = await db.select().from(habitsTable).where(eq(habitsTable.userId, req.user.id));
  const logs = await db.select().from(habitLogsTable).where(eq(habitLogsTable.userId, req.user.id));
  res.json({ habits, logs });
});

router.post("/habits", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, name, emoji, color, createdAt } = req.body;
  const [habit] = await db.insert(habitsTable).values({
    id, userId: req.user.id, name, emoji: emoji ?? "🔥", color: color ?? "purple", createdAt,
  }).returning();
  res.status(201).json(habit);
});

router.put("/habits/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { name, emoji, color } = req.body;
  const [habit] = await db.update(habitsTable)
    .set({ name, emoji, color })
    .where(and(eq(habitsTable.id, req.params.id), eq(habitsTable.userId, req.user.id)))
    .returning();
  if (!habit) { res.status(404).json({ error: "Not found" }); return; }
  res.json(habit);
});

router.delete("/habits/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  await db.delete(habitLogsTable).where(and(eq(habitLogsTable.habitId, req.params.id), eq(habitLogsTable.userId, req.user.id)));
  const deleted = await db.delete(habitsTable)
    .where(and(eq(habitsTable.id, req.params.id), eq(habitsTable.userId, req.user.id)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

router.post("/habit-logs", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, habitId, date, createdAt } = req.body;
  const [log] = await db.insert(habitLogsTable).values({
    id, userId: req.user.id, habitId, date, createdAt,
  }).returning();
  res.status(201).json(log);
});

router.delete("/habit-logs/:habitId/:date", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const deleted = await db.delete(habitLogsTable)
    .where(and(
      eq(habitLogsTable.habitId, req.params.habitId),
      eq(habitLogsTable.date, req.params.date),
      eq(habitLogsTable.userId, req.user.id),
    ))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
