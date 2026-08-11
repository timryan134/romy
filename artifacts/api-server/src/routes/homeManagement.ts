/**
 * Household management — Vehicles & Maintenance.
 * All routes are scoped to the authenticated user's household.
 */
import { Router, type IRouter } from "express";
import { db, householdVehiclesTable, householdMaintenanceTable } from "@workspace/db";
import { eq, and, asc } from "drizzle-orm";

const router: IRouter = Router();

// ── Helper ────────────────────────────────────────────────────────────────────
function hid(req: any): number {
  return req.session?.householdId as number;
}

// ═════════════════════════════════════════════════════════════════════════════
// VEHICLES
// ═════════════════════════════════════════════════════════════════════════════

router.get("/api/vehicles", async (req, res) => {
  const rows = await db.select().from(householdVehiclesTable)
    .where(eq(householdVehiclesTable.householdId, hid(req)))
    .orderBy(asc(householdVehiclesTable.createdAt));
  res.json({ vehicles: rows });
});

router.post("/api/vehicles", async (req, res) => {
  const { name, make, model, year, color, licensePlate, vin, mileage, notes } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "name is required" });
  const [row] = await db.insert(householdVehiclesTable).values({
    householdId: hid(req),
    name: name.trim(),
    make: make?.trim() || null,
    model: model?.trim() || null,
    year: year ? Number(year) : null,
    color: color?.trim() || null,
    licensePlate: licensePlate?.trim() || null,
    vin: vin?.trim() || null,
    mileage: mileage ? Number(mileage) : null,
    notes: notes?.trim() || null,
  }).returning();
  res.status(201).json(row);
});

router.put("/api/vehicles/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, make, model, year, color, licensePlate, vin, mileage, notes } = req.body;
  const [row] = await db.update(householdVehiclesTable)
    .set({
      name: name?.trim(),
      make: make?.trim() || null,
      model: model?.trim() || null,
      year: year ? Number(year) : null,
      color: color?.trim() || null,
      licensePlate: licensePlate?.trim() || null,
      vin: vin?.trim() || null,
      mileage: mileage ? Number(mileage) : null,
      notes: notes?.trim() || null,
    })
    .where(and(eq(householdVehiclesTable.id, id), eq(householdVehiclesTable.householdId, hid(req))))
    .returning();
  if (!row) return res.status(404).json({ error: "not found" });
  res.json(row);
});

router.delete("/api/vehicles/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(householdVehiclesTable)
    .where(and(eq(householdVehiclesTable.id, id), eq(householdVehiclesTable.householdId, hid(req))));
  res.sendStatus(204);
});

// ═════════════════════════════════════════════════════════════════════════════
// MAINTENANCE
// ═════════════════════════════════════════════════════════════════════════════

router.get("/api/maintenance", async (req, res) => {
  const rows = await db.select().from(householdMaintenanceTable)
    .where(eq(householdMaintenanceTable.householdId, hid(req)))
    .orderBy(asc(householdMaintenanceTable.createdAt));
  res.json({ items: rows });
});

router.post("/api/maintenance", async (req, res) => {
  const { name, category, frequencyDays, lastDoneAt, notes } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "name is required" });
  const [row] = await db.insert(householdMaintenanceTable).values({
    householdId: hid(req),
    name: name.trim(),
    category: category?.trim() || null,
    frequencyDays: frequencyDays ? Number(frequencyDays) : null,
    lastDoneAt: lastDoneAt ? new Date(lastDoneAt) : null,
    notes: notes?.trim() || null,
  }).returning();
  res.status(201).json(row);
});

router.put("/api/maintenance/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, category, frequencyDays, lastDoneAt, notes } = req.body;
  const [row] = await db.update(householdMaintenanceTable)
    .set({
      name: name?.trim(),
      category: category?.trim() || null,
      frequencyDays: frequencyDays ? Number(frequencyDays) : null,
      lastDoneAt: lastDoneAt ? new Date(lastDoneAt) : null,
      notes: notes?.trim() || null,
    })
    .where(and(eq(householdMaintenanceTable.id, id), eq(householdMaintenanceTable.householdId, hid(req))))
    .returning();
  if (!row) return res.status(404).json({ error: "not found" });
  res.json(row);
});

// Mark done — sets lastDoneAt to now
router.post("/api/maintenance/:id/done", async (req, res) => {
  const id = parseInt(req.params.id);
  const [row] = await db.update(householdMaintenanceTable)
    .set({ lastDoneAt: new Date() })
    .where(and(eq(householdMaintenanceTable.id, id), eq(householdMaintenanceTable.householdId, hid(req))))
    .returning();
  if (!row) return res.status(404).json({ error: "not found" });
  res.json(row);
});

router.delete("/api/maintenance/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(householdMaintenanceTable)
    .where(and(eq(householdMaintenanceTable.id, id), eq(householdMaintenanceTable.householdId, hid(req))));
  res.sendStatus(204);
});

export default router;
