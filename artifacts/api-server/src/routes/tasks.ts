import { Router, type IRouter } from "express";
import { db, contactTasksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

// GET /api/contacts/:contactId/tasks
router.get("/contacts/:contactId/tasks", async (req, res) => {
  const contactId = parseInt(req.params.contactId, 10);
  const tasks = await db.select().from(contactTasksTable)
    .where(eq(contactTasksTable.contactId, contactId))
    .orderBy(contactTasksTable.createdAt);
  res.json({ tasks });
});

// POST /api/contacts/:contactId/tasks
router.post("/contacts/:contactId/tasks", async (req, res) => {
  const contactId = parseInt(req.params.contactId, 10);
  const { title, location, isChore, dayOfWeek, dueDate, priority, notes, tags } = req.body;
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
    tags: Array.isArray(tags) ? tags.join(",") : (tags?.trim() || null),
  }).returning();
  res.status(201).json({ task });
});

// PATCH /api/contacts/:contactId/tasks/:taskId
router.patch("/contacts/:contactId/tasks/:taskId", async (req, res) => {
  const taskId = parseInt(req.params.taskId, 10);
  const contactId = parseInt(req.params.contactId, 10);
  const updates: Record<string, any> = { updatedAt: new Date() };
  const { title, location, completed, isChore, dayOfWeek, dueDate, priority, notes, tags } = req.body;
  if (title !== undefined) updates.title = title.trim();
  if (location !== undefined) updates.location = location?.trim() || null;
  if (completed !== undefined) updates.completed = completed;
  if (isChore !== undefined) updates.isChore = isChore;
  if (dayOfWeek !== undefined) updates.dayOfWeek = dayOfWeek;
  if (dueDate !== undefined) updates.dueDate = dueDate;
  if (priority !== undefined) updates.priority = priority;
  if (notes !== undefined) updates.notes = notes;
  if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags.join(",") : (tags?.trim() || null);
  const [task] = await db.update(contactTasksTable).set(updates)
    .where(and(eq(contactTasksTable.id, taskId), eq(contactTasksTable.contactId, contactId)))
    .returning();
  if (!task) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ task });
});

// DELETE /api/contacts/:contactId/tasks/:taskId
router.delete("/contacts/:contactId/tasks/:taskId", async (req, res) => {
  const taskId = parseInt(req.params.taskId, 10);
  const contactId = parseInt(req.params.contactId, 10);
  await db.delete(contactTasksTable)
    .where(and(eq(contactTasksTable.id, taskId), eq(contactTasksTable.contactId, contactId)));
  res.json({ success: true });
});

export default router;
