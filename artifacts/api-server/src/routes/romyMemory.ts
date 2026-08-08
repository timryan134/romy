/**
 * Romy Memory Admin API
 * Provides read/write access to Romy's structured memory for the admin view.
 */
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  romyMemoriesTable,
  romyPeopleTable,
  romyCommitmentsTable,
  romyRoutinesTable,
  romyMemoryAuditTable,
} from "@workspace/db";
import { eq, desc, and, or } from "drizzle-orm";

const router: IRouter = Router();

// ── GET /api/romy/memory/all ─────────────────────────────────────────────────
// Returns all memory stores for the admin view
router.get("/api/romy/memory/all", async (_req: Request, res: Response) => {
  try {
    const [memories, people, commitments, routines, audit] = await Promise.all([
      db.select().from(romyMemoriesTable)
        .where(eq(romyMemoriesTable.active, "true"))
        .orderBy(desc(romyMemoriesTable.updatedAt))
        .limit(200),
      db.select().from(romyPeopleTable)
        .where(eq(romyPeopleTable.active, "true"))
        .orderBy(desc(romyPeopleTable.updatedAt)),
      db.select().from(romyCommitmentsTable)
        .orderBy(desc(romyCommitmentsTable.createdAt))
        .limit(50),
      db.select().from(romyRoutinesTable)
        .where(eq(romyRoutinesTable.active, "true"))
        .orderBy(desc(romyRoutinesTable.updatedAt)),
      db.select().from(romyMemoryAuditTable)
        .orderBy(desc(romyMemoryAuditTable.createdAt))
        .limit(50),
    ]);
    res.json({ memories, people, commitments, routines, audit });
  } catch (err) {
    console.error("[romy-memory] GET all error:", err);
    res.status(500).json({ error: "Failed to load memories" });
  }
});

// ── DELETE /api/romy/memory/:id ──────────────────────────────────────────────
router.delete("/api/romy/memory/:id", async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" }) as any;
  try {
    await db.update(romyMemoriesTable)
      .set({ active: "false", updatedAt: new Date() })
      .where(eq(romyMemoriesTable.id, id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete" });
  }
});

// ── DELETE /api/romy/people/:id ──────────────────────────────────────────────
router.delete("/api/romy/people/:id", async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" }) as any;
  try {
    await db.update(romyPeopleTable)
      .set({ active: "false", updatedAt: new Date() })
      .where(eq(romyPeopleTable.id, id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete" });
  }
});

// ── PATCH /api/romy/commitments/:id ─────────────────────────────────────────
router.patch("/api/romy/commitments/:id", async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" }) as any;
  const { status } = req.body as { status: string };
  if (!status) return res.status(400).json({ error: "status required" }) as any;
  try {
    await db.update(romyCommitmentsTable)
      .set({
        status,
        completedAt: ["completed", "cancelled", "missed"].includes(status) ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(romyCommitmentsTable.id, id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to update" });
  }
});

// ── DELETE /api/romy/routines/:id ────────────────────────────────────────────
router.delete("/api/romy/routines/:id", async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" }) as any;
  try {
    await db.update(romyRoutinesTable)
      .set({ active: "false", updatedAt: new Date() })
      .where(eq(romyRoutinesTable.id, id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete" });
  }
});

export default router;
