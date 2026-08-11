import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";

// ── Cost Events ───────────────────────────────────────────────────────────────
// Every outbound SMS and AI API call is logged here.
// Amounts in microdollars (1 microdollar = $0.000001 USD).
// $0.01 SMS = 10,000 micros  |  $0.75/1M input tokens = 0.75 micros/token
export const costEventsTable = pgTable("cost_events", {
  id:           serial("id").primaryKey(),
  householdId:  integer("household_id").notNull(),
  // 'sms' | 'ai_romy' | 'ai_email'
  type:         text("type").notNull(),
  amountMicros: integer("amount_micros").notNull(),
  inputTokens:  integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  createdAt:    timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type CostEvent = typeof costEventsTable.$inferSelect;
