import { pgTable, serial, integer, varchar, boolean, timestamp, text } from "drizzle-orm/pg-core";

export const remindersTable = pgTable("reminders", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  owner: varchar("owner", { length: 100 }).notNull(),
  description: varchar("description", { length: 500 }).notNull(),
  isOneTime: boolean("is_one_time").default(false),
  dueAt: timestamp("due_at"),
  frequency: varchar("frequency", { length: 20 }),
  dayOfWeek: integer("day_of_week"),
  daysOfWeek: varchar("days_of_week", { length: 20 }), // comma-separated: "1,3,5" = Mon/Wed/Fri
  dayOfMonth: integer("day_of_month"),
  daysBefore: integer("days_before").default(0),
  reminderTime: varchar("reminder_time", { length: 5 }),
  intervalMinutes: integer("interval_minutes"),
  deliveryChannel: varchar("delivery_channel", { length: 20 }).default("email"),
  active: boolean("active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  // Biweekly anchor: the date of the first intended firing (YYYY-MM-DD).
  // Scheduler fires when dayOfWeek matches AND (today − referenceDate) % 14 === 0.
  referenceDate: varchar("reference_date", { length: 20 }),
  // Tags — comma-separated, e.g. "Mikenzies EOD Report,chores"
  tags: varchar("tags", { length: 500 }),
  // ── Confirmation tracking ──────────────────────────────────────────────────
  awaitingConfirmation: boolean("awaiting_confirmation").notNull().default(false),
  confirmationPhone: varchar("confirmation_phone", { length: 30 }),   // phone the SMS was sent to
  confirmationSentAt: timestamp("confirmation_sent_at", { withTimezone: true }), // when reminder fired
  lastFollowupAt: timestamp("last_followup_at", { withTimezone: true }),          // when last nudge sent
  // Group thread cross-notification — when set, Romy texts requesterPhone when task is confirmed
  requesterPhone: varchar("requester_phone", { length: 30 }),
  requesterMessage: varchar("requester_message", { length: 500 }),
  // Shopping link — when this reminder was created alongside a shopping item,
  // completing it auto-marks the item as purchased.
  linkedShoppingItemId: integer("linked_shopping_item_id"),
});
