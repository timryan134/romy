import { pgTable, serial, varchar, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Audit log: every time Romy creates, edits, deactivates, or supersedes a memory.
 * Makes Romy's brain inspectable.
 */
export const romyMemoryAuditTable = pgTable("romy_memory_audit", {
  id: serial("id").primaryKey(),
  action: varchar("action", { length: 30 }).notNull(),
  // "create" | "update" | "deactivate" | "supersede" | "expire"
  memoryTable: varchar("memory_table", { length: 50 }).notNull(),
  // "romy_memories" | "romy_people" | "romy_commitments" | "romy_routines" | "romy_reminders"
  memoryId: varchar("memory_id", { length: 20 }).notNull(),
  previousValue: text("previous_value"),   // JSON snapshot before change
  newValue: text("new_value"),             // JSON snapshot after change
  reason: text("reason"),                  // why the change was made
  source: varchar("source", { length: 50 }), // "tim" | "mikenzie" | "romy_extraction"
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type RomyMemoryAudit = typeof romyMemoryAuditTable.$inferSelect;
