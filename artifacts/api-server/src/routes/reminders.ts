import { Router, type IRouter, type Request, type Response } from "express";
import { db, remindersTable, householdContactsTable } from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";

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
    intervalMinutes, deliveryChannel, referenceDate,
  } = req.body ?? {};

  if (!description || typeof description !== "string") {
    res.status(400).json({ error: "description is required" }); return;
  }

  // daysOfWeek can be sent as an array [1,3,5] — store as "1,3,5"
  const daysOfWeekStr = Array.isArray(daysOfWeek) ? daysOfWeek.join(",") : (daysOfWeek ?? null);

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
    intervalMinutes, deliveryChannel, referenceDate, active,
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
  if (active !== undefined) updates.active = Boolean(active);

  const [reminder] = await db.update(remindersTable)
    .set(updates)
    .where(and(eq(remindersTable.id, id), eq(remindersTable.householdId, req.householdId!)))
    .returning();

  if (!reminder) { res.status(404).json({ error: "Reminder not found" }); return; }

  res.json({ reminder });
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
