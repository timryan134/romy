/**
 * ONE-TIME backfill endpoint — removes itself after use.
 * Protected by a hardcoded seed token so it can't be called by accident.
 * DELETE THIS FILE after the backfill is confirmed.
 */
import { Router } from "express";
import { db, costEventsTable, reportSchedulesTable, householdsTable } from "@workspace/db";
import { count, eq } from "drizzle-orm";

const router = Router();

// 30 outbound Romy SMS timestamps sourced from OpenPhone API (Aug 10–11 2026)
const SMS_TIMESTAMPS = [
  "2026-08-10T08:01:14.262Z","2026-08-10T08:01:21.139Z","2026-08-10T11:50:00.845Z",
  "2026-08-10T11:57:22.326Z","2026-08-10T11:57:43.826Z","2026-08-10T12:14:40.637Z",
  "2026-08-10T12:26:21.946Z","2026-08-10T13:20:03.371Z","2026-08-10T13:20:46.064Z",
  "2026-08-10T13:35:09.851Z","2026-08-10T13:35:44.414Z","2026-08-10T15:11:44.787Z",
  "2026-08-10T15:12:09.016Z","2026-08-10T15:12:28.763Z","2026-08-10T15:30:22.005Z",
  "2026-08-10T15:55:00.996Z","2026-08-10T15:55:02.798Z","2026-08-10T16:05:53.802Z",
  "2026-08-10T16:06:03.733Z","2026-08-10T18:15:03.478Z","2026-08-10T18:16:28.830Z",
  "2026-08-10T20:32:26.512Z","2026-08-10T21:08:19.911Z","2026-08-11T00:30:31.387Z",
  "2026-08-11T00:30:42.356Z","2026-08-11T12:10:44.505Z","2026-08-11T12:10:50.311Z",
  "2026-08-11T12:10:58.456Z","2026-08-11T13:52:49.713Z","2026-08-11T13:53:17.753Z",
];

const SEED_TOKEN = "romy-backfill-aug2026";
const HOUSEHOLD_ID = 1;

router.post("/admin/seed-costs", async (req, res) => {
  if (req.headers["x-seed-token"] !== SEED_TOKEN) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }

  // Guard: don't double-insert
  const existing = await db.select().from(costEventsTable)
    .limit(1);
  if (existing.length > 0) {
    res.json({ skipped: true, reason: "cost_events already has data" });
    return;
  }

  const rows = SMS_TIMESTAMPS.map(ts => ({
    householdId: HOUSEHOLD_ID,
    type: "sms" as const,
    amountMicros: 10_000,
    createdAt: new Date(ts),
  }));

  await db.insert(costEventsTable).values(rows);

  res.json({ inserted: rows.length, total_usd: (rows.length * 0.01).toFixed(2) });
});

router.post("/admin/seed-reports", async (req, res) => {
  if (req.headers["x-seed-token"] !== SEED_TOKEN) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }

  const households = await db.select().from(householdsTable);
  const results: { householdId: number; status: string }[] = [];

  for (const h of households) {
    const [{ value }] = await db
      .select({ value: count() })
      .from(reportSchedulesTable)
      .where(eq(reportSchedulesTable.householdId, h.id));

    if (Number(value) > 0) {
      results.push({ householdId: h.id, status: "skipped (already has reports)" });
      continue;
    }

    await db.insert(reportSchedulesTable).values([
      {
        householdId: h.id,
        title: "Morning Briefing",
        description: "Your schedule for today — reminders and tasks due today.",
        frequency: "daily",
        sendTime: "08:00",
        deliveryChannel: "sms",
        recipientPhone: h.ownerPhone ?? null,
        sections: "reminders,tasks,events",
        active: true,
      },
      {
        householdId: h.id,
        title: "Evening Preview",
        description: "A heads-up on what's coming tomorrow.",
        frequency: "daily",
        sendTime: "20:00",
        deliveryChannel: "sms",
        recipientPhone: h.ownerPhone ?? null,
        sections: "reminders,tasks,events",
        active: true,
      },
    ]);

    results.push({ householdId: h.id, status: "seeded 2 reports" });
  }

  res.json({ results });
});

export default router;
