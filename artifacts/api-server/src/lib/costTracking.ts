/**
 * Cost tracking for Romy — logs every outbound SMS and AI API call.
 *
 * Amounts stored in microdollars (1 microdollar = $0.000001 USD).
 * Pricing as of August 2026:
 *   OpenPhone SMS  $0.01 / segment (160 chars)
 *   gpt-5.4-mini   $0.75 / 1M input · $4.50 / 1M output
 *   grok-3-latest  $3.00 / 1M input · $15.00 / 1M output
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { db, costEventsTable, householdsTable } from "@workspace/db";
import { and, eq, gte, lt } from "drizzle-orm";

// ── Async context ─────────────────────────────────────────────────────────────
// Lets romySend() know which household to charge without thread-safety issues.
export const webhookContext = new AsyncLocalStorage<{ householdId: number }>();

// ── Pricing (microdollars per unit) ──────────────────────────────────────────
export const PRICING = {
  smsPerSegment:       10_000,  // $0.01
  gptInputPerToken:    0.75,    // $0.75 / 1M
  gptOutputPerToken:   4.50,    // $4.50 / 1M
  grokInputPerToken:   3.00,    // $3.00 / 1M
  grokOutputPerToken:  15.00,   // $15.00 / 1M
} as const;

// ── Logging helpers ───────────────────────────────────────────────────────────

export async function logSmsCost(householdId: number): Promise<void> {
  await db.insert(costEventsTable).values({
    householdId,
    type: "sms",
    amountMicros: PRICING.smsPerSegment,
  });
}

export async function logAiCost(
  householdId: number,
  type: "ai_romy" | "ai_email",
  inputTokens: number,
  outputTokens: number,
): Promise<void> {
  const isGrok = type === "ai_email";
  const amountMicros = Math.round(
    inputTokens  * (isGrok ? PRICING.grokInputPerToken  : PRICING.gptInputPerToken)  +
    outputTokens * (isGrok ? PRICING.grokOutputPerToken : PRICING.gptOutputPerToken)
  );
  await db.insert(costEventsTable).values({
    householdId,
    type,
    amountMicros,
    inputTokens,
    outputTokens,
  });
}

// ── Billing period helpers ────────────────────────────────────────────────────

interface Period { start: Date; end: Date }

/** Last day of a given month (0-based). */
function lastDayOfMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Clamp billing day to the actual days available in a month. */
function clampDay(year: number, month: number, day: number): number {
  return Math.min(day, lastDayOfMonth(year, month));
}

/**
 * Returns all billing periods from household signup to now (inclusive of the
 * current in-progress period).  Periods run from billing-day to billing-day
 * each month, anchored to the day-of-month the household was created.
 */
export function computePeriods(createdAt: Date, now: Date): Period[] {
  const billingDay = createdAt.getDate();
  const periods: Period[] = [];

  let year  = createdAt.getFullYear();
  let month = createdAt.getMonth();
  let start = new Date(year, month, clampDay(year, month, billingDay));

  // If createdAt is before the billing day this month, the first real period
  // starts at the billing day; otherwise it started at createdAt itself.
  if (createdAt < start) start = new Date(createdAt);

  while (start <= now) {
    // Next billing date is billingDay in the following month
    let endMonth = month + 1;
    let endYear  = year;
    if (endMonth > 11) { endMonth = 0; endYear++; }
    const end = new Date(endYear, endMonth, clampDay(endYear, endMonth, billingDay));

    periods.push({ start: new Date(start), end });

    year  = endYear;
    month = endMonth;
    start = end;
  }

  return periods;
}

// ── Period summarisation ──────────────────────────────────────────────────────

function summarisePeriod(period: Period, events: typeof costEventsTable.$inferSelect[]) {
  const smsEvents = events.filter(e => e.type === "sms");
  const aiEvents  = events.filter(e => e.type !== "sms");

  const smsMicros  = smsEvents.reduce((s, e) => s + e.amountMicros, 0);
  const aiMicros   = aiEvents.reduce ((s, e) => s + e.amountMicros, 0);

  const aiRomyMicros  = events.filter(e => e.type === "ai_romy").reduce((s, e) => s + e.amountMicros, 0);
  const aiEmailMicros = events.filter(e => e.type === "ai_email").reduce((s, e) => s + e.amountMicros, 0);
  const totalTokens   = aiEvents.reduce((s, e) => s + (e.inputTokens ?? 0) + (e.outputTokens ?? 0), 0);

  return {
    start:          period.start.toISOString(),
    end:            period.end.toISOString(),
    totalMicros:    smsMicros + aiMicros,
    smsMicros,
    aiMicros,
    aiRomyMicros,
    aiEmailMicros,
    totalTokens,
    smsCount:       smsEvents.length,
    aiRomyCount:    events.filter(e => e.type === "ai_romy").length,
    aiEmailCount:   events.filter(e => e.type === "ai_email").length,
  };
}

// ── Main query ────────────────────────────────────────────────────────────────

export async function getCostSummary(householdId: number) {
  const [household] = await db
    .select({ createdAt: householdsTable.createdAt })
    .from(householdsTable)
    .where(eq(householdsTable.id, householdId))
    .limit(1);

  if (!household) throw new Error("Household not found");

  const now     = new Date();
  const periods = computePeriods(household.createdAt, now);
  const current = periods[periods.length - 1];
  const past    = periods.slice(0, -1);

  // Fetch all events for this household in one query
  const allEvents = past.length > 0
    ? await db.select().from(costEventsTable)
        .where(and(
          eq(costEventsTable.householdId, householdId),
          gte(costEventsTable.createdAt, past[0].start),
        ))
    : await db.select().from(costEventsTable)
        .where(and(
          eq(costEventsTable.householdId, householdId),
          gte(costEventsTable.createdAt, current.start),
        ));

  const currentEvents = allEvents.filter(
    e => e.createdAt >= current.start,
  );

  const history = past.map(p => {
    const events = allEvents.filter(
      e => e.createdAt >= p.start && e.createdAt < p.end,
    );
    return summarisePeriod(p, events);
  }).reverse(); // most recent first

  return {
    billingDay: household.createdAt.getDate(),
    current: summarisePeriod(current, currentEvents),
    history,
    pricing: {
      smsPerSegmentCents:          1,
      gptInputPerMillionDollars:   0.75,
      gptOutputPerMillionDollars:  4.50,
      grokInputPerMillionDollars:  3.00,
      grokOutputPerMillionDollars: 15.00,
    },
  };
}
