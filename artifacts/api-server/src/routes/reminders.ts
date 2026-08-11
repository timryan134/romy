import { Router, type IRouter, type Request, type Response } from "express";
import { db, remindersTable, householdContactsTable, taskCompletionsTable } from "@workspace/db";
import { and, asc, desc, eq } from "drizzle-orm";

const router: IRouter = Router();

// ── GET /api/contacts/:contactId/reminders ────────────────────────────────────
router.get("/contacts/:contactId/reminders", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const contactId = Number(req.params.contactId);
  if (isNaN(contactId)) { res.status(400).json({ error: "Invalid contact id" }); return; }

  // Verify contact belongs to this household
  const [contact] = await db.select().from(householdContactsTable)
    .where(and(eq(householdContactsTable.id, contactId), eq(householdContactsTable.householdId, req.householdId!)))
    .limit(1);
  if (!contact) { res.status(404).json({ error: "Contact not found" }); return; }

  const ownerKey = `${contact.firstName} ${contact.lastName ?? ""}`.trim().toLowerCase();
  const reminders = await db.select().from(remindersTable)
    .where(and(
      eq(remindersTable.householdId, req.householdId!),
      eq(remindersTable.owner, ownerKey),
    ))
    .orderBy(asc(remindersTable.createdAt));

  res.json({ reminders });
});

// ── POST /api/reminders ───────────────────────────────────────────────────────
router.post("/reminders", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const {
    owner, description, isOneTime, dueAt,
    frequency, dayOfWeek, daysOfWeek, dayOfMonth, daysBefore, reminderTime,
    intervalMinutes, deliveryChannel, referenceDate, tags,
  } = req.body ?? {};

  if (!description || typeof description !== "string") {
    res.status(400).json({ error: "description is required" }); return;
  }

  // daysOfWeek can be sent as an array [1,3,5] — store as "1,3,5"
  const daysOfWeekStr = Array.isArray(daysOfWeek) ? daysOfWeek.join(",") : (daysOfWeek ?? null);
  // tags can be sent as an array ["chores","Mikenzies EOD Report"] — store comma-separated
  const tagsStr = Array.isArray(tags) ? tags.join(",") : (tags ?? null);

  const [reminder] = await db.insert(remindersTable).values({
    householdId: req.householdId!,
    owner: owner ?? "household",
    description: description.trim(),
    isOneTime: Boolean(isOneTime),
    dueAt: dueAt ? new Date(dueAt) : null,
    frequency: frequency ?? null,
    dayOfWeek: dayOfWeek ?? null,
    daysOfWeek: daysOfWeekStr,
    dayOfMonth: dayOfMonth ?? null,
    daysBefore: daysBefore ?? 0,
    reminderTime: reminderTime ?? null,
    intervalMinutes: intervalMinutes ?? null,
    deliveryChannel: deliveryChannel ?? "email",
    referenceDate: referenceDate ?? null,
    tags: tagsStr,
    active: true,
  }).returning();

  res.json({ reminder });
});

// ── PUT /api/reminders/:id ────────────────────────────────────────────────────
router.put("/reminders/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const {
    description, isOneTime, dueAt,
    frequency, dayOfWeek, daysOfWeek, dayOfMonth, daysBefore, reminderTime,
    intervalMinutes, deliveryChannel, referenceDate, tags, active,
  } = req.body ?? {};

  const updates: Record<string, unknown> = {};
  if (description !== undefined) updates.description = description;
  if (isOneTime !== undefined) updates.isOneTime = Boolean(isOneTime);
  if (dueAt !== undefined) updates.dueAt = dueAt ? new Date(dueAt) : null;
  if (frequency !== undefined) updates.frequency = frequency;
  if (dayOfWeek !== undefined) updates.dayOfWeek = dayOfWeek;
  if (daysOfWeek !== undefined) updates.daysOfWeek = Array.isArray(daysOfWeek) ? daysOfWeek.join(",") : daysOfWeek;
  if (dayOfMonth !== undefined) updates.dayOfMonth = dayOfMonth;
  if (daysBefore !== undefined) updates.daysBefore = daysBefore;
  if (reminderTime !== undefined) updates.reminderTime = reminderTime;
  if (intervalMinutes !== undefined) updates.intervalMinutes = intervalMinutes;
  if (deliveryChannel !== undefined) updates.deliveryChannel = deliveryChannel;
  if (referenceDate !== undefined) updates.referenceDate = referenceDate;
  if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags.join(",") : tags;
  if (active !== undefined) updates.active = Boolean(active);

  const [reminder] = await db.update(remindersTable)
    .set(updates)
    .where(and(eq(remindersTable.id, id), eq(remindersTable.householdId, req.householdId!)))
    .returning();

  if (!reminder) { res.status(404).json({ error: "Reminder not found" }); return; }

  res.json({ reminder });
});

// ── GET /api/task-completions ─────────────────────────────────────────────────
// Returns today's completions by default; pass ?date=YYYY-MM-DD for a specific day
// or ?tag=xxx to filter by tag.
router.get("/task-completions", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const dateParam = req.query.date as string | undefined;
  const tagParam  = req.query.tag  as string | undefined;

  const allForHousehold = await db.select().from(taskCompletionsTable)
    .where(eq(taskCompletionsTable.householdId, req.householdId!))
    .orderBy(desc(taskCompletionsTable.completedAt));

  const targetDate = dateParam ?? new Date().toISOString().slice(0, 10);

  let completions = allForHousehold.filter(c => {
    if (!c.completedAt) return false;
    const d = c.completedAt.toISOString().slice(0, 10);
    return d === targetDate;
  });

  if (tagParam) {
    const needle = tagParam.toLowerCase();
    completions = completions.filter(c => {
      const tags = (c.tags ?? "").split(",").map(t => t.trim().toLowerCase());
      return tags.some(t => t.includes(needle));
    });
  }

  res.json({ completions, date: targetDate });
});

// ── DELETE /api/reminders/:id ─────────────────────────────────────────────────
router.delete("/reminders/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(remindersTable).where(
    and(eq(remindersTable.id, id), eq(remindersTable.householdId, req.householdId!))
  );
  res.json({ ok: true });
});

export default router;
