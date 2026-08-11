/**
 * Household CRM — contacts and all per-contact sub-resources.
 *
 * Every request is scoped to the authenticated user's household.
 * Child-resource mutations are scoped to BOTH the child resource ID and the
 * parent contactId, preventing cross-contact data access.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  householdContactsTable,
  contactTodosTable,
  contactProjectsTable,
  contactGoalsTable,
  contactScheduleItemsTable,
  contactHabitsTable,
  habitCompletionsTable,
  taskCompletionsTable,
} from "@workspace/db";
import { eq, and, asc, inArray } from "drizzle-orm";

const router: IRouter = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

const auth = (req: Request, res: Response): boolean => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return false; }
  return true;
};

/** Safely parse a route param that Express types as `string | string[]`. */
function param(v: string | string[]): number {
  const s = Array.isArray(v) ? v[0] : v;
  return parseInt(s ?? "0", 10);
}

/**
 * Fetch a contact, verify it belongs to the request's household, and send
 * 404 if not found / not owned. Returns the contact or null.
 */
async function requireContact(contactId: number, householdId: number, res: Response) {
  const rows = await db.select()
    .from(householdContactsTable)
    .where(and(
      eq(householdContactsTable.id, contactId),
      eq(householdContactsTable.householdId, householdId),
    ));
  const contact = rows[0];
  if (!contact) { res.status(404).json({ error: "Contact not found" }); return null; }
  return contact;
}

// ── Contacts ──────────────────────────────────────────────────────────────────

router.get("/contacts", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const householdId = req.householdId!;
  const contacts = await db.select().from(householdContactsTable)
    .where(eq(householdContactsTable.householdId, householdId))
    .orderBy(asc(householdContactsTable.firstName), asc(householdContactsTable.lastName));
  res.json({ contacts });
});

router.post("/contacts", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const householdId = req.householdId!;
  const { firstName, lastName, phone, email, address, birthday, relationship, notes, avatarColor } = req.body ?? {};
  if (!firstName?.trim()) { res.status(400).json({ error: "firstName required" }); return; }
  const [contact] = await db.insert(householdContactsTable)
    .values({ householdId, firstName: firstName.trim(), lastName: lastName?.trim() || null, phone, email, address, birthday, relationship, notes, avatarColor })
    .returning();
  res.json({ contact });
});

router.put("/contacts/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const householdId = req.householdId!;
  const id = param(req.params.id);
  if (!await requireContact(id, householdId, res)) return;
  const { firstName, lastName, phone, email, address, birthday, relationship, notes, avatarColor } = req.body ?? {};
  const [contact] = await db.update(householdContactsTable)
    .set({ firstName, lastName: lastName || null, phone, email, address, birthday, relationship, notes, avatarColor, updatedAt: new Date() })
    .where(and(eq(householdContactsTable.id, id), eq(householdContactsTable.householdId, householdId)))
    .returning();
  res.json({ contact });
});

router.delete("/contacts/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const householdId = req.householdId!;
  const id = param(req.params.id);
  if (!await requireContact(id, householdId, res)) return;

  // Cascade: remove all child records before deleting the contact
  await Promise.all([
    db.delete(contactTodosTable).where(eq(contactTodosTable.contactId, id)),
    db.delete(contactProjectsTable).where(eq(contactProjectsTable.contactId, id)),
    db.delete(contactGoalsTable).where(eq(contactGoalsTable.contactId, id)),
    db.delete(contactScheduleItemsTable).where(eq(contactScheduleItemsTable.contactId, id)),
  ]);

  await db.delete(householdContactsTable).where(and(
    eq(householdContactsTable.id, id),
    eq(householdContactsTable.householdId, householdId),
  ));
  res.json({ ok: true });
});

// ── Todos ─────────────────────────────────────────────────────────────────────

router.get("/contacts/:id/todos", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const todos = await db.select().from(contactTodosTable)
    .where(eq(contactTodosTable.contactId, contactId))
    .orderBy(asc(contactTodosTable.createdAt));
  res.json({ todos });
});

router.post("/contacts/:id/todos", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, priority, dueDate, reminderId, reminderDate } = req.body ?? {};
  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  const [todo] = await db.insert(contactTodosTable)
    .values({
      contactId,
      title: title.trim(),
      priority: priority ?? "normal",
      dueDate: dueDate ?? null,
      reminderId: reminderId ?? null,
      reminderDate: reminderDate ?? null,
    })
    .returning();
  res.json({ todo });
});

router.patch("/contacts/:contactId/todos/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  const contact = await requireContact(contactId, req.householdId!, res);
  if (!contact) return;
  const { done, title, priority, dueDate } = req.body ?? {};
  const [todo] = await db.update(contactTodosTable)
    .set({
      ...(done !== undefined ? { done } : {}),
      ...(title !== undefined ? { title } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
    })
    .where(and(eq(contactTodosTable.id, id), eq(contactTodosTable.contactId, contactId)))
    .returning();
  if (!todo) { res.status(404).json({ error: "Todo not found for this contact" }); return; }

  // If this todo is linked to a reminder and just got checked off, log a task completion
  if (done === true && todo.reminderId) {
    const ownerName = `${contact.firstName}${contact.lastName ? " " + contact.lastName : ""}`;
    await db.insert(taskCompletionsTable).values({
      householdId: req.householdId!,
      reminderId: todo.reminderId,
      description: todo.title,
      completedBy: ownerName,
      completedAt: new Date(),
    }).onConflictDoNothing();
  }

  res.json({ todo });
});

router.delete("/contacts/:contactId/todos/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const [deleted] = await db.delete(contactTodosTable)
    .where(and(eq(contactTodosTable.id, id), eq(contactTodosTable.contactId, contactId)))
    .returning();
  if (!deleted) { res.status(404).json({ error: "Todo not found for this contact" }); return; }
  res.json({ ok: true });
});

// ── Projects ──────────────────────────────────────────────────────────────────

router.get("/contacts/:id/projects", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const projects = await db.select().from(contactProjectsTable)
    .where(eq(contactProjectsTable.contactId, contactId))
    .orderBy(asc(contactProjectsTable.createdAt));
  res.json({ projects });
});

router.post("/contacts/:id/projects", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { name, description, status, dueDate } = req.body ?? {};
  if (!name?.trim()) { res.status(400).json({ error: "name required" }); return; }
  const [project] = await db.insert(contactProjectsTable)
    .values({ contactId, name: name.trim(), description, status: status ?? "todo", dueDate })
    .returning();
  res.json({ project });
});

router.patch("/contacts/:contactId/projects/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { name, description, status, dueDate } = req.body ?? {};
  const [project] = await db.update(contactProjectsTable)
    .set({
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(contactProjectsTable.id, id), eq(contactProjectsTable.contactId, contactId)))
    .returning();
  if (!project) { res.status(404).json({ error: "Project not found for this contact" }); return; }
  res.json({ project });
});

router.delete("/contacts/:contactId/projects/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const [deleted] = await db.delete(contactProjectsTable)
    .where(and(eq(contactProjectsTable.id, id), eq(contactProjectsTable.contactId, contactId)))
    .returning();
  if (!deleted) { res.status(404).json({ error: "Project not found for this contact" }); return; }
  res.json({ ok: true });
});

// ── Goals ─────────────────────────────────────────────────────────────────────

router.get("/contacts/:id/goals", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const goals = await db.select().from(contactGoalsTable)
    .where(eq(contactGoalsTable.contactId, contactId))
    .orderBy(asc(contactGoalsTable.createdAt));
  res.json({ goals });
});

router.post("/contacts/:id/goals", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, description, targetDate } = req.body ?? {};
  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  const [goal] = await db.insert(contactGoalsTable)
    .values({ contactId, title: title.trim(), description, targetDate })
    .returning();
  res.json({ goal });
});

router.patch("/contacts/:contactId/goals/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, description, targetDate, status } = req.body ?? {};
  const [goal] = await db.update(contactGoalsTable)
    .set({
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(targetDate !== undefined ? { targetDate } : {}),
      ...(status !== undefined ? { status } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(contactGoalsTable.id, id), eq(contactGoalsTable.contactId, contactId)))
    .returning();
  if (!goal) { res.status(404).json({ error: "Goal not found for this contact" }); return; }
  res.json({ goal });
});

router.delete("/contacts/:contactId/goals/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const [deleted] = await db.delete(contactGoalsTable)
    .where(and(eq(contactGoalsTable.id, id), eq(contactGoalsTable.contactId, contactId)))
    .returning();
  if (!deleted) { res.status(404).json({ error: "Goal not found for this contact" }); return; }
  res.json({ ok: true });
});

// ── Schedule ──────────────────────────────────────────────────────────────────

router.get("/contacts/:id/schedule", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const items = await db.select().from(contactScheduleItemsTable)
    .where(eq(contactScheduleItemsTable.contactId, contactId))
    .orderBy(asc(contactScheduleItemsTable.dayOfWeek), asc(contactScheduleItemsTable.startTime));
  res.json({ items });
});

router.post("/contacts/:id/schedule", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, dayOfWeek, startTime, endTime, color, recurring, weekOf, notes, priority } = req.body ?? {};
  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  if (dayOfWeek == null) { res.status(400).json({ error: "dayOfWeek required" }); return; }
  const [item] = await db.insert(contactScheduleItemsTable)
    .values({
      contactId, title: title.trim(), dayOfWeek, startTime, endTime,
      color: color ?? "#7c3aed", recurring: recurring ?? true, weekOf, notes,
      priority: priority ?? null,
    })
    .returning();
  res.json({ item });
});

router.patch("/contacts/:contactId/schedule/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, dayOfWeek, startTime, endTime, color, recurring, weekOf, notes, done, priority } = req.body ?? {};
  const [item] = await db.update(contactScheduleItemsTable)
    .set({
      ...(title !== undefined ? { title } : {}),
      ...(dayOfWeek !== undefined ? { dayOfWeek } : {}),
      ...(startTime !== undefined ? { startTime } : {}),
      ...(endTime !== undefined ? { endTime } : {}),
      ...(color !== undefined ? { color } : {}),
      ...(recurring !== undefined ? { recurring } : {}),
      ...(weekOf !== undefined ? { weekOf } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(done !== undefined ? { done } : {}),
      ...(priority !== undefined ? { priority } : {}),
    })
    .where(and(eq(contactScheduleItemsTable.id, id), eq(contactScheduleItemsTable.contactId, contactId)))
    .returning();
  if (!item) { res.status(404).json({ error: "Schedule item not found for this contact" }); return; }
  res.json({ item });
});

router.delete("/contacts/:contactId/schedule/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const [deleted] = await db.delete(contactScheduleItemsTable)
    .where(and(eq(contactScheduleItemsTable.id, id), eq(contactScheduleItemsTable.contactId, contactId)))
    .returning();
  if (!deleted) { res.status(404).json({ error: "Schedule item not found for this contact" }); return; }
  res.json({ ok: true });
});

// ── Habits ────────────────────────────────────────────────────────────────────

router.get("/contacts/:id/habits", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const habits = await db.select().from(contactHabitsTable)
    .where(and(eq(contactHabitsTable.contactId, contactId), eq(contactHabitsTable.active, true)))
    .orderBy(asc(contactHabitsTable.createdAt));
  let completions: (typeof habitCompletionsTable.$inferSelect)[] = [];
  if (habits.length > 0) {
    completions = await db.select().from(habitCompletionsTable)
      .where(inArray(habitCompletionsTable.habitId, habits.map(h => h.id)));
  }
  res.json({ habits, completions });
});

router.post("/contacts/:id/habits", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, description, frequencyType, frequencyConfig } = req.body ?? {};
  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  const [habit] = await db.insert(contactHabitsTable)
    .values({ contactId, title: title.trim(), description, frequencyType: frequencyType ?? "daily", frequencyConfig: frequencyConfig ?? null })
    .returning();
  res.json({ habit });
});

router.patch("/contacts/:contactId/habits/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  const { title, description, frequencyType, frequencyConfig } = req.body ?? {};
  const [habit] = await db.update(contactHabitsTable)
    .set({
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(frequencyType !== undefined ? { frequencyType } : {}),
      ...(frequencyConfig !== undefined ? { frequencyConfig } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(contactHabitsTable.id, id), eq(contactHabitsTable.contactId, contactId)))
    .returning();
  if (!habit) { res.status(404).json({ error: "Habit not found" }); return; }
  res.json({ habit });
});

router.delete("/contacts/:contactId/habits/:id", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const id = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  // Soft-delete so history is preserved
  const [habit] = await db.update(contactHabitsTable)
    .set({ active: false, updatedAt: new Date() })
    .where(and(eq(contactHabitsTable.id, id), eq(contactHabitsTable.contactId, contactId)))
    .returning();
  if (!habit) { res.status(404).json({ error: "Habit not found" }); return; }
  res.json({ ok: true });
});

// Toggle completion for today (or a given date)
router.post("/contacts/:contactId/habits/:id/complete", async (req: Request, res: Response) => {
  if (!auth(req, res)) return;
  const contactId = param(req.params.contactId);
  const habitId = param(req.params.id);
  if (!await requireContact(contactId, req.householdId!, res)) return;
  // Verify habit belongs to this contact
  const [habit] = await db.select().from(contactHabitsTable)
    .where(and(eq(contactHabitsTable.id, habitId), eq(contactHabitsTable.contactId, contactId))).limit(1);
  if (!habit) { res.status(404).json({ error: "Habit not found" }); return; }

  const date: string = req.body?.date ?? new Date().toISOString().slice(0, 10);

  // Check if already completed for this date
  const [existing] = await db.select().from(habitCompletionsTable)
    .where(and(eq(habitCompletionsTable.habitId, habitId), eq(habitCompletionsTable.completedDate, date))).limit(1);

  if (existing) {
    // Toggle off
    await db.delete(habitCompletionsTable).where(eq(habitCompletionsTable.id, existing.id));
    res.json({ completed: false, date });
  } else {
    const [completion] = await db.insert(habitCompletionsTable)
      .values({ habitId, completedDate: date })
      .returning();
    res.json({ completed: true, date, completion });
  }
});

export default router;
