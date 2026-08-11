import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { contactEventsTable } from "@workspace/db/schema/tasks";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

// GET /api/contacts/:contactId/events
router.get("/api/contacts/:contactId/events", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const contactId = parseInt(req.params.contactId, 10);
  const events = await db.select().from(contactEventsTable)
    .where(eq(contactEventsTable.contactId, contactId))
    .orderBy(contactEventsTable.createdAt);
  res.json({ events });
});

// POST /api/contacts/:contactId/events
router.post("/api/contacts/:contactId/events", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const contactId = parseInt(req.params.contactId, 10);
  const { title, location, startTime, endTime, isRepeating, dayOfWeek, eventDate, notes } = req.body;
  if (!title?.trim()) { res.status(400).json({ error: "title required" }); return; }
  const [event] = await db.insert(contactEventsTable).values({
    contactId,
    title: title.trim(),
    location: location?.trim() || null,
    startTime: startTime || null,
    endTime: endTime || null,
    isRepeating: !!isRepeating,
    dayOfWeek: isRepeating ? (dayOfWeek ?? null) : null,
    eventDate: !isRepeating ? (eventDate ?? null) : null,
    notes: notes?.trim() || null,
  }).returning();
  res.status(201).json({ event });
});

// PATCH /api/contacts/:contactId/events/:eventId
router.patch("/api/contacts/:contactId/events/:eventId", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const eventId = parseInt(req.params.eventId, 10);
  const contactId = parseInt(req.params.contactId, 10);
  const updates: Record<string, any> = { updatedAt: new Date() };
  const { title, location, startTime, endTime, isRepeating, dayOfWeek, eventDate, notes } = req.body;
  if (title !== undefined) updates.title = title.trim();
  if (location !== undefined) updates.location = location?.trim() || null;
  if (startTime !== undefined) updates.startTime = startTime || null;
  if (endTime !== undefined) updates.endTime = endTime || null;
  if (isRepeating !== undefined) updates.isRepeating = isRepeating;
  if (dayOfWeek !== undefined) updates.dayOfWeek = dayOfWeek;
  if (eventDate !== undefined) updates.eventDate = eventDate;
  if (notes !== undefined) updates.notes = notes;
  const [event] = await db.update(contactEventsTable).set(updates)
    .where(and(eq(contactEventsTable.id, eventId), eq(contactEventsTable.contactId, contactId)))
    .returning();
  if (!event) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ event });
});

// DELETE /api/contacts/:contactId/events/:eventId
router.delete("/api/contacts/:contactId/events/:eventId", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const eventId = parseInt(req.params.eventId, 10);
  const contactId = parseInt(req.params.contactId, 10);
  await db.delete(contactEventsTable)
    .where(and(eq(contactEventsTable.id, eventId), eq(contactEventsTable.contactId, contactId)));
  res.json({ success: true });
});

export default router;
