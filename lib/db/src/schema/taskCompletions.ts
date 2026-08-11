import { pgTable, serial, integer, varchar, timestamp, text } from "drizzle-orm/pg-core";

/**
 * task_completions — one row per confirmed/completed task instance.
 * Written when:
 *   • A reminder is confirmed via SMS (👍 / "Done")
 *   • A todo linked to a reminder is checked off in the UI
 *   • Romy marks something done conversationally
 *
 * Used by Romy's send_eod_report tool to generate end-of-day summaries
 * filtered by tag.
 */
export const taskCompletionsTable = pgTable("task_completions", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  reminderId: integer("reminder_id"), // nullable — could be a manual completion
  description: varchar("description", { length: 500 }).notNull(),
  tags: varchar("tags", { length: 500 }), // comma-separated, copied from reminder at time of completion
  completedBy: varchar("completed_by", { length: 100 }), // person's name
  completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow(),
  notes: text("notes"),
});
