import { Router, type IRouter } from "express";
import { db, periodLogsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

router.get("/period-logs", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const logs = await db.select().from(periodLogsTable).where(eq(periodLogsTable.userId, userId));
  res.json({ logs });
});

router.post("/period-logs", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id, date, createdAt } = req.body;
  const [log] = await db.insert(periodLogsTable).values({ id, userId, date, createdAt }).returning();
  res.status(201).json(log);
});

router.delete("/period-logs/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const userId = req.user.id;
  const { id } = req.params;
  const deleted = await db
    .delete(periodLogsTable)
    .where(and(eq(periodLogsTable.id, id), eq(periodLogsTable.userId, userId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
