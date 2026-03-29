import { pgTable, text, integer, bigint } from "drizzle-orm/pg-core";

export const entriesTable = pgTable("entries", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  date: text("date").notNull(),
  eventType: text("event_type").notNull(),
  label: text("label").notNull(),
  value: integer("value").notNull(),
  note: text("note"),
});

export type Entry = typeof entriesTable.$inferSelect;
export type InsertEntry = typeof entriesTable.$inferInsert;

export const ideasTable = pgTable("ideas", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  details: text("details"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type Idea = typeof ideasTable.$inferSelect;
export type InsertIdea = typeof ideasTable.$inferInsert;
