import { pgTable, serial, integer, varchar, text, boolean, timestamp } from "drizzle-orm/pg-core";

// ── Report Schedules ──────────────────────────────────────────────────────────
// Romy sends a structured digest on a schedule — daily, weekly, or monthly.
// `sections` is a comma-separated list of content buckets to include:
//   tasks | habits | goals | chores | events | shopping | reminders | fulfillment
export const reportSchedulesTable = pgTable("report_schedules", {
  id:              serial("id").primaryKey(),
  householdId:     integer("household_id").notNull(),
  title:           varchar("title", { length: 200 }).notNull(),
  description:     text("description"),
  // 'daily' | 'weekly' | 'monthly'
  frequency:       varchar("frequency", { length: 20 }).notNull().default("daily"),
  sendTime:        varchar("send_time", { length: 5 }).notNull().default("08:00"),  // HH:MM in household local time
  dayOfWeek:       integer("day_of_week"),   // 0=Sun … 6=Sat — used when frequency='weekly'
  dayOfMonth:      integer("day_of_month"),  // 1–31 — used when frequency='monthly'
  // Delivery
  deliveryChannel: varchar("delivery_channel", { length: 20 }).notNull().default("sms"),
  recipientPhone:  varchar("recipient_phone", { length: 30 }),
  recipientEmail:  varchar("recipient_email", { length: 200 }),
  // The slug users apply to items to include them in this report (e.g. "wife-check-in")
  tag:             varchar("tag", { length: 100 }),
  // Content — comma-separated bucket names
  sections:        varchar("sections", { length: 500 }).notNull().default("tasks,habits"),
  active:          boolean("active").notNull().default(true),
  lastSentAt:      timestamp("last_sent_at", { withTimezone: true }),
  createdAt:       timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt:       timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ReportSchedule   = typeof reportSchedulesTable.$inferSelect;
export type InsertReportSchedule = typeof reportSchedulesTable.$inferInsert;
