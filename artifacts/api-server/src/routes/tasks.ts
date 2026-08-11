import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { contactTasksTable } from "@workspace/db/schema/tasks";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

// ── Auth helper ───────────────────────────────────────────────────────────────
function getHouseholdId(req: any): number | null {
  return (req.user as any)?.householdId ?? null;
}

// GET /api/contacts/:contactId/tasks
router.get("/api/contacts/:contactId/tasks", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const contactId = parseInt(req.params.contactId, 10);
  const tasks = await db.select().from(contactTasksTable)
    .where(eq(contactTasksTable.contactId, contactId))
    .orderBy(contactTasksTable.createdAt);
  res.json({ tasks });
});

// POST /api/contacts/:contactId/tasks
router.post("/api/contacts/:contactId/tasks", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const contactId = parseInt(req.params.contactId, 10);
  const { title, location, isChore, dayOfWeek, dueDate, priority, notes } = req.body;
  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  const [task] = await db.insert(contactTasksTable).values({
    contactId,
    title: title.trim(),
    location: location?.trim() || null,
    isChore: !!isChore,
    dayOfWeek: isChore ? (dayOfWeek ?? null) : null,
    dueDate: !isChore ? (dueDate ?? null) : null,
    priority: priority ?? null,
    notes: notes?.trim() || null,
  }).returning();
  res.status(201).json({ task });
});

// PATCH /api/contacts/:contactId/tasks/:taskId
router.patch("/api/contacts/:contactId/tasks/:taskId", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const taskId = parseInt(req.params.taskId, 10);
  const contactId = parseInt(req.params.contactId, 10);
  const updates: Record<string, any> = { updatedAt: new Date() };
  const { title, location, completed, isChore, dayOfWeek, dueDate, priority, notes } = req.body;
  if (title !== undefined) updates.title = title.trim();
  if (location !== undefined) updates.location = location?.trim() || null;
  if (completed !== undefined) updates.completed = completed;
  if (isChore !== undefined) updates.isChore = isChore;
  if (dayOfWeek !== undefined) updates.dayOfWeek = dayOfWeek;
  if (dueDate !== undefined) updates.dueDate = dueDate;
  if (priority !== undefined) updates.priority = priority;
  if (notes !== undefined) updates.notes = notes;
  const [task] = await db.update(contactTasksTable).set(updates)
    .where(and(eq(contactTasksTable.id, taskId), eq(contactTasksTable.contactId, contactId)))
    .returning();
  if (!task) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ task });
});

// DELETE /api/contacts/:contactId/tasks/:taskId
router.delete("/api/contacts/:contactId/tasks/:taskId", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const taskId = parseInt(req.params.taskId, 10);
  const contactId = parseInt(req.params.contactId, 10);
  await db.delete(contactTasksTable)
    .where(and(eq(contactTasksTable.id, taskId), eq(contactTasksTable.contactId, contactId)));
  res.json({ success: true });
});

export default router;
