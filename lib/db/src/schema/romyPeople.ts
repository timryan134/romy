import { pgTable, serial, varchar, text, real, timestamp } from "drizzle-orm/pg-core";

export const romyPeopleTable = pgTable("romy_people", {
  id: serial("id").primaryKey(),
  // Core identity
  name: varchar("name", { length: 100 }).notNull(),
  nickname: varchar("nickname", { length: 100 }),
  relationshipToHousehold: varchar("relationship_to_household", { length: 100 }), // "son", "neighbor", "doctor"
  relationshipToTim: varchar("relationship_to_tim", { length: 100 }),
  relationshipToKenzie: varchar("relationship_to_kenzie", { length: 100 }),
  // Contact / logistics
  phone: varchar("phone", { length: 30 }),
  email: varchar("email", { length: 200 }),
  // Extra structured info (school, doctor, etc.)
  notes: text("notes"),
  // Memory metadata
  confidence: real("confidence").notNull().default(1.0),   // 0–1
  source: varchar("source", { length: 50 }),               // "tim" | "mikenzie" | "shared" | "inferred"
  visibility: varchar("visibility", { length: 30 }).notNull().default("shared"),
  // Lifecycle
  active: varchar("active", { length: 10 }).notNull().default("true"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  lastConfirmedAt: timestamp("last_confirmed_at", { withTimezone: true }),
});

export type RomyPerson = typeof romyPeopleTable.$inferSelect;
export type InsertRomyPerson = typeof romyPeopleTable.$inferInsert;
