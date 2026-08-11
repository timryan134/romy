import { pgTable, serial, text, varchar, boolean, integer, timestamp, jsonb, unique } from "drizzle-orm/pg-core";

// ── Households ────────────────────────────────────────────────────────────────
export const householdsTable = pgTable("households", {
  id: serial("id").primaryKey(),
  ownerEmail: varchar("owner_email", { length: 200 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull().default("My Household"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  // Owner profile — filled in via the profile-setup modal on first login
  ownerFirstName: varchar("owner_first_name", { length: 100 }),
  ownerLastName: varchar("owner_last_name", { length: 100 }),
  ownerPhone: varchar("owner_phone", { length: 30 }),
  ownerPhoneVerified: boolean("owner_phone_verified").notNull().default(false),
  ownerAddress: text("owner_address"),
  ownerBirthday: varchar("owner_birthday", { length: 20 }), // YYYY-MM-DD
  ownerSex: varchar("owner_sex", { length: 10 }), // 'male' | 'female'
  profileComplete: boolean("profile_complete").notNull().default(false),
  timezone: varchar("timezone", { length: 50 }).notNull().default("America/Chicago"),
});

export type Household = typeof householdsTable.$inferSelect;
export type InsertHousehold = typeof householdsTable.$inferInsert;

// ── Household Contacts ────────────────────────────────────────────────────────
export const householdContactsTable = pgTable("household_contacts", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }),
  phone: varchar("phone", { length: 30 }),
  email: varchar("email", { length: 200 }),
  address: text("address"),
  birthday: varchar("birthday", { length: 20 }), // ISO date string
  relationship: varchar("relationship", { length: 100 }), // "spouse", "child", "parent", etc.
  notes: text("notes"),
  avatarColor: varchar("avatar_color", { length: 20 }).notNull().default("#7c3aed"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type HouseholdContact = typeof householdContactsTable.$inferSelect;
export type InsertHouseholdContact = typeof householdContactsTable.$inferInsert;

// ── Contact Todos ─────────────────────────────────────────────────────────────
export const contactTodosTable = pgTable("contact_todos", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  title: text("title").notNull(),
  done: boolean("done").notNull().default(false),
  priority: varchar("priority", { length: 10 }).notNull().default("normal"), // "high" | "normal" | "low"
  dueDate: varchar("due_date", { length: 20 }), // ISO date string
  // Reminder bridge — links this todo to the originating reminder
  reminderId: integer("reminder_id"),          // FK to reminders.id — nullable for manual todos
  reminderDate: varchar("reminder_date", { length: 20 }), // YYYY-MM-DD the reminder was fired (so next occurrence creates a fresh todo)
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ContactTodo = typeof contactTodosTable.$inferSelect;
export type InsertContactTodo = typeof contactTodosTable.$inferInsert;

// ── Contact Goals ─────────────────────────────────────────────────────────────
export const contactGoalsTable = pgTable("contact_goals", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  targetDate: varchar("target_date", { length: 20 }),
  status: varchar("status", { length: 20 }).notNull().default("active"), // "active" | "achieved" | "dropped"
  // comma-separated report tag slugs
  tags: varchar("tags", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ContactGoal = typeof contactGoalsTable.$inferSelect;
export type InsertContactGoal = typeof contactGoalsTable.$inferInsert;

// ── Contact Habits ────────────────────────────────────────────────────────────
export const contactHabitsTable = pgTable("contact_habits", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  // 'daily' | 'weekly' | 'multiple_weekly' | 'specific_days' | 'monthly' | 'last_weekday_of_month'
  frequencyType: varchar("frequency_type", { length: 30 }).notNull().default("daily"),
  // weekly: { day: 0-6 }  multiple_weekly: { count: 2-6 }  specific_days: { days: [0-6] }
  // monthly: { day: 1-31 }  last_weekday_of_month: { weekday: 0-6 }
  frequencyConfig: jsonb("frequency_config"),
  active: boolean("active").notNull().default(true),
  // comma-separated report tag slugs
  tags: varchar("tags", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ContactHabit = typeof contactHabitsTable.$inferSelect;
export type InsertContactHabit = typeof contactHabitsTable.$inferInsert;

export const habitCompletionsTable = pgTable("habit_completions", {
  id: serial("id").primaryKey(),
  habitId: integer("habit_id").notNull(),
  completedDate: varchar("completed_date", { length: 20 }).notNull(), // YYYY-MM-DD
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type HabitCompletion = typeof habitCompletionsTable.$inferSelect;
export type InsertHabitCompletion = typeof habitCompletionsTable.$inferInsert;

// ── Contact Schedule Items ────────────────────────────────────────────────────
export const contactScheduleItemsTable = pgTable("contact_schedule_items", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  dayOfWeek: integer("day_of_week").notNull(), // 1=Mon … 7=Sun
  startTime: varchar("start_time", { length: 10 }), // "HH:MM"
  endTime: varchar("end_time", { length: 10 }),
  color: varchar("color", { length: 20 }).notNull().default("#7c3aed"),
  recurring: boolean("recurring").notNull().default(true), // true = every week, false = one-off
  weekOf: varchar("week_of", { length: 20 }), // ISO date of Mon for one-off items
  notes: text("notes"),
  done: boolean("done").notNull().default(false),
  priority: varchar("priority", { length: 10 }), // null | "low" | "medium" | "high"
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ContactScheduleItem = typeof contactScheduleItemsTable.$inferSelect;
export type InsertContactScheduleItem = typeof contactScheduleItemsTable.$inferInsert;

// ── Household Vehicles ────────────────────────────────────────────────────────
export const householdVehiclesTable = pgTable("household_vehicles", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  name: varchar("name", { length: 200 }).notNull(),      // e.g. "Mom's SUV"
  make: varchar("make", { length: 100 }),
  model: varchar("model", { length: 100 }),
  year: integer("year"),
  color: varchar("color", { length: 50 }),
  licensePlate: varchar("license_plate", { length: 30 }),
  vin: varchar("vin", { length: 50 }),
  mileage: integer("mileage"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type HouseholdVehicle = typeof householdVehiclesTable.$inferSelect;
export type InsertHouseholdVehicle = typeof householdVehiclesTable.$inferInsert;

// ── Household Maintenance ─────────────────────────────────────────────────────
export const householdMaintenanceTable = pgTable("household_maintenance", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  category: varchar("category", { length: 100 }),        // HVAC, Lawn, Plumbing…
  frequencyDays: integer("frequency_days"),               // recurrence in days
  lastDoneAt: timestamp("last_done_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type HouseholdMaintenance = typeof householdMaintenanceTable.$inferSelect;
export type InsertHouseholdMaintenance = typeof householdMaintenanceTable.$inferInsert;

// ── Group Threads ─────────────────────────────────────────────────────────────
// Records an active SMS group thread between Romy, the household owner, and a contact.
// Used to route incoming group messages and to track who was invited.
export const groupThreadsTable = pgTable("group_threads", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  contactId: integer("contact_id").notNull(),
  ownerPhone: varchar("owner_phone", { length: 30 }).notNull(),
  contactPhone: varchar("contact_phone", { length: 30 }).notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [unique().on(t.householdId, t.contactId)]);

export type GroupThread = typeof groupThreadsTable.$inferSelect;
export type InsertGroupThread = typeof groupThreadsTable.$inferInsert;

// ── Memories ──────────────────────────────────────────────────────────────────
// Free-form household or per-person notes Romy can recall.
// contactId NULL  → household-level memory
// contactId set   → memory attached to a specific contact
export const memoriesTable = pgTable("memories", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").notNull(),
  contactId: integer("contact_id"),           // nullable — NULL = household
  label: varchar("label", { length: 200 }),   // short title / tag
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Memory = typeof memoriesTable.$inferSelect;
export type InsertMemory = typeof memoriesTable.$inferInsert;
