import { Router, type IRouter, type Request, type Response } from "express";
import { db, reportSchedulesTable } from "@workspace/db";
import { and, asc, eq, isNotNull } from "drizzle-orm";

const router: IRouter = Router();

// ── GET /api/reports ──────────────────────────────────────────────────────────
router.get("/reports", async (req: Request, res: Response) => {
  const reports = await db
    .select()
    .from(reportSchedulesTable)
    .where(eq(reportSchedulesTable.householdId, req.householdId!))
    .orderBy(asc(reportSchedulesTable.createdAt));
  res.json({ reports });
});

// ── GET /api/report-tags ──────────────────────────────────────────────────────
// Returns all reports that have a tag set — used by item forms for the tag picker.
router.get("/report-tags", async (req: Request, res: Response) => {
  const reports = await db
    .select({ id: reportSchedulesTable.id, title: reportSchedulesTable.title, tag: reportSchedulesTable.tag })
    .from(reportSchedulesTable)
    .where(and(
      eq(reportSchedulesTable.householdId, req.householdId!),
      isNotNull(reportSchedulesTable.tag),
    ))
    .orderBy(asc(reportSchedulesTable.title));
  res.json({ tags: reports });
});

// ── POST /api/reports ─────────────────────────────────────────────────────────
router.post("/reports", async (req: Request, res: Response) => {
  const {
    title, description, frequency, sendTime,
    dayOfWeek, dayOfMonth,
    deliveryChannel, recipientPhone, recipientEmail,
    sections, active,
  } = req.body ?? {};

  if (!title || typeof title !== "string") {
    res.status(400).json({ error: "title is required" }); return;
  }

  const { tag } = req.body ?? {};
  const sectionsStr = Array.isArray(sections) ? sections.join(",") : (sections ?? "tasks,habits");

  const [report] = await db.insert(reportSchedulesTable).values({
    householdId:     req.householdId!,
    title:           title.trim(),
    description:     description?.trim() ?? null,
    frequency:       frequency ?? "daily",
    sendTime:        sendTime ?? "08:00",
    dayOfWeek:       dayOfWeek ?? null,
    dayOfMonth:      dayOfMonth ?? null,
    deliveryChannel: deliveryChannel ?? "sms",
    recipientPhone:  recipientPhone?.trim() ?? null,
    recipientEmail:  recipientEmail?.trim() ?? null,
    tag:             tag?.trim() || null,
    sections:        sectionsStr,
    active:          active !== false,
  }).returning();

  res.json({ report });
});

// ── PUT /api/reports/:id ──────────────────────────────────────────────────────
router.put("/reports/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const {
    title, description, frequency, sendTime,
    dayOfWeek, dayOfMonth,
    deliveryChannel, recipientPhone, recipientEmail,
    sections, tag, active,
  } = req.body ?? {};

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (title       !== undefined) updates.title           = title;
  if (description !== undefined) updates.description     = description;
  if (frequency   !== undefined) updates.frequency       = frequency;
  if (sendTime    !== undefined) updates.sendTime        = sendTime;
  if (dayOfWeek   !== undefined) updates.dayOfWeek       = dayOfWeek;
  if (dayOfMonth  !== undefined) updates.dayOfMonth      = dayOfMonth;
  if (deliveryChannel !== undefined) updates.deliveryChannel = deliveryChannel;
  if (recipientPhone  !== undefined) updates.recipientPhone  = recipientPhone?.trim() ?? null;
  if (recipientEmail  !== undefined) updates.recipientEmail  = recipientEmail?.trim() ?? null;
  if (sections    !== undefined) updates.sections = Array.isArray(sections) ? sections.join(",") : sections;
  if (tag         !== undefined) updates.tag             = tag?.trim() || null;
  if (active      !== undefined) updates.active          = Boolean(active);

  const [report] = await db.update(reportSchedulesTable)
    .set(updates)
    .where(and(eq(reportSchedulesTable.id, id), eq(reportSchedulesTable.householdId, req.householdId!)))
    .returning();

  if (!report) { res.status(404).json({ error: "Report not found" }); return; }
  res.json({ report });
});

// ── DELETE /api/reports/:id ───────────────────────────────────────────────────
router.delete("/reports/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(reportSchedulesTable).where(
    and(eq(reportSchedulesTable.id, id), eq(reportSchedulesTable.householdId, req.householdId!))
  );
  res.json({ ok: true });
});

export default router;
