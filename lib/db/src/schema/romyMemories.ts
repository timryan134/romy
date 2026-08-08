import { pgTable, serial, varchar, text, real, timestamp, jsonb } from "drizzle-orm/pg-core";

/**
 * General-purpose structured memory store.
 * Covers memory types: household_fact, relationship_need, preference,
 *   pattern, working_context, event, relationship_playbook
 *
 * Privacy via visibility: "shared" | "tim_private" | "kenzie_private" | "romy_internal"
 * Confidence: 0–1 (1.0 = directly confirmed, 0.7 = inferred, <0.5 = unreliable)
 * Lifespan: "permanent" | "long_term" | "temporary" | "event"
 */
export const romyMemoriesTable = pgTable("romy_memories", {
  id: serial("id").primaryKey(),

  // What kind of memory
  memoryType: varchar("memory_type", { length: 50 }).notNull(),
  // household_fact | relationship_need | preference | pattern | working_context | event | relationship_playbook

  category: varchar("category", { length: 100 }),
  // e.g. "children", "home", "pets", "vehicles", "shopping", "intimacy", "communication"

  // Structured triple: subject → predicate → value
  subject: varchar("subject", { length: 200 }),     // "Bear", "Tim", "Kenzie", "household"
  predicate: varchar("predicate", { length: 200 }), // "attends_school", "prefers", "dislikes"
  value: text("value"),                              // "XYZ Elementary", "foot rubs", "loud environments"
  valueJson: jsonb("value_json"),                    // for richer structured data

  // Privacy
  visibility: varchar("visibility", { length: 30 }).notNull().default("shared"),
  // "shared" | "tim_private" | "kenzie_private" | "romy_internal"

  // Confidence & source
  confidence: real("confidence").notNull().default(1.0),
  source: varchar("source", { length: 50 }),
  // "tim" | "mikenzie" | "shared" | "romy_inference" | "fulfillment_tracker" | "repeated_observation"
  sourceMessageId: varchar("source_message_id", { length: 50 }),

  // Lifespan
  lifespan: varchar("lifespan", { length: 20 }).notNull().default("long_term"),
  // "permanent" | "long_term" | "temporary" | "event"
  expiresAt: timestamp("expires_at", { withTimezone: true }),

  // Pattern-specific
  evidenceCount: varchar("evidence_count", { length: 10 }),  // stored as string for simplicity
  patternStatus: varchar("pattern_status", { length: 30 }),
  // "hypothesis" | "emerging_pattern" | "strong_pattern" | "disproven"

  // Lifecycle
  active: varchar("active", { length: 10 }).notNull().default("true"),
  validFrom: timestamp("valid_from", { withTimezone: true }),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  supersededBy: varchar("superseded_by", { length: 20 }),  // id of newer memory

  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  lastConfirmedAt: timestamp("last_confirmed_at", { withTimezone: true }),
});

export type RomyMemory = typeof romyMemoriesTable.$inferSelect;
export type InsertRomyMemory = typeof romyMemoriesTable.$inferInsert;
