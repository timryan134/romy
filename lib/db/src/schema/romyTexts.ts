import { pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const romyTextsTable = pgTable("romy_texts", {
  id: serial("id").primaryKey(),
  recipient: varchar("recipient", { length: 20 }).notNull(), // "tim" | "mikenzie" | "romy"
  phone: varchar("phone", { length: 20 }).notNull(),
  content: text("content").notNull(),
  direction: varchar("direction", { length: 10 }).notNull().default("outbound"), // "inbound" | "outbound"
  sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertRomyTextSchema = createInsertSchema(romyTextsTable).omit({
  id: true,
  sentAt: true,
});

export type RomyText = typeof romyTextsTable.$inferSelect;
export type InsertRomyText = z.infer<typeof insertRomyTextSchema>;
