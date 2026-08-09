import { pgTable, text, integer, bigint } from "drizzle-orm/pg-core";

export const entriesTable = pgTable("entries", {
  id: text("id").primaryKey(),
  householdId: integer("household_id"),  // null for legacy rows; set on all new rows
  userId: text("user_id").notNull(),
  owner: text("owner").notNull().default("tim"),
  date: text("date").notNull(),
  eventType: text("event_type").notNull(),
  label: text("label").notNull(),
  value: integer("value").notNull(),
  note: text("note"),
  ideaId: text("idea_id"),
});

export type Entry = typeof entriesTable.$inferSelect;
export type InsertEntry = typeof entriesTable.$inferInsert;

export const categoriesTable = pgTable("categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  owner: text("owner").notNull().default("tim"),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type Category = typeof categoriesTable.$inferSelect;
export type InsertCategory = typeof categoriesTable.$inferInsert;

export const ideasTable = pgTable("ideas", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  details: text("details"),
  categoryId: text("category_id"),
  worth: integer("worth"),
  usedAt: bigint("used_at", { mode: "number" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type Idea = typeof ideasTable.$inferSelect;
export type InsertIdea = typeof ideasTable.$inferInsert;

export const storyCategoriesTable = pgTable("story_categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type StoryCategory = typeof storyCategoriesTable.$inferSelect;
export type InsertStoryCategory = typeof storyCategoriesTable.$inferInsert;

export const storiesTable = pgTable("stories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  body: text("body").notNull(),
  categoryId: text("category_id"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }),
});

export type Story = typeof storiesTable.$inferSelect;
export type InsertStory = typeof storiesTable.$inferInsert;

export const hotThoughtsTable = pgTable("hot_thoughts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  text: text("text").notNull(),
  videoPath: text("video_path"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type HotThought = typeof hotThoughtsTable.$inferSelect;
export type InsertHotThought = typeof hotThoughtsTable.$inferInsert;

export const meditationStagesTable = pgTable("meditation_stages", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  prompt: text("prompt").notNull(),
  durationSeconds: integer("duration_seconds").notNull().default(60),
  stageType: text("stage_type").notNull().default("standard"),
  contentTypes: text("content_types").notNull().default("[]"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type MeditationStage = typeof meditationStagesTable.$inferSelect;
export type InsertMeditationStage = typeof meditationStagesTable.$inferInsert;

export const experienceCategoriesTable = pgTable("experience_categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type ExperienceCategory = typeof experienceCategoriesTable.$inferSelect;
export type InsertExperienceCategory = typeof experienceCategoriesTable.$inferInsert;

export const experiencesTable = pgTable("experiences", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  rating: integer("rating"),
  categoryId: text("category_id"),
  onTable: integer("on_table").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }),
});

export type Experience = typeof experiencesTable.$inferSelect;
export type InsertExperience = typeof experiencesTable.$inferInsert;

export const periodLogsTable = pgTable("period_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  date: text("date").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type PeriodLog = typeof periodLogsTable.$inferSelect;
export type InsertPeriodLog = typeof periodLogsTable.$inferInsert;

export const photoCategoriesTable = pgTable("photo_categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type PhotoCategory = typeof photoCategoriesTable.$inferSelect;
export type InsertPhotoCategory = typeof photoCategoriesTable.$inferInsert;

export const photosTable = pgTable("photos", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  objectPath: text("object_path").notNull(),
  caption: text("caption").notNull().default(""),
  categoryId: text("category_id"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type Photo = typeof photosTable.$inferSelect;
export type InsertPhoto = typeof photosTable.$inferInsert;

export const meditationSoundsTable = pgTable("meditation_sounds", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  soundType: text("sound_type").notNull(),
  objectPath: text("object_path").notNull(),
  originalName: text("original_name").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export type MeditationSound = typeof meditationSoundsTable.$inferSelect;
export type InsertMeditationSound = typeof meditationSoundsTable.$inferInsert;

export const emailScheduleTable = pgTable("email_schedule", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  frequency: text("frequency").notNull().default("never"),
  sendTime: text("send_time").notNull().default("08:00"),
  dayOfWeek: integer("day_of_week").notNull().default(1),
  enabled: integer("enabled").notNull().default(0),
  lastSentDate: text("last_sent_date"),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export type EmailSchedule = typeof emailScheduleTable.$inferSelect;
export type InsertEmailSchedule = typeof emailScheduleTable.$inferInsert;

export const emailRecipientsTable = pgTable("email_recipients", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  email: text("email").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type EmailRecipient = typeof emailRecipientsTable.$inferSelect;
export type InsertEmailRecipient = typeof emailRecipientsTable.$inferInsert;

export const habitsTable = pgTable("habits", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("🔥"),
  color: text("color").notNull().default("purple"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type Habit = typeof habitsTable.$inferSelect;
export type InsertHabit = typeof habitsTable.$inferInsert;

export const habitLogsTable = pgTable("habit_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  habitId: text("habit_id").notNull(),
  date: text("date").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type HabitLog = typeof habitLogsTable.$inferSelect;
export type InsertHabitLog = typeof habitLogsTable.$inferInsert;

export const linkCategoriesTable = pgTable("link_categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export type LinkCategory = typeof linkCategoriesTable.$inferSelect;
export type InsertLinkCategory = typeof linkCategoriesTable.$inferInsert;

export const linksTable = pgTable("links", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  description: text("description"),
  body: text("body"),
  categoryId: text("category_id"),
  thumbnailPath: text("thumbnail_path"),
  isFavorite: integer("is_favorite").notNull().default(0),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }),
});

export type VideoLink = typeof linksTable.$inferSelect;
export type InsertVideoLink = typeof linksTable.$inferInsert;

export const emailAiSettingsTable = pgTable("email_ai_settings", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  prompt: text("prompt").notNull().default(""),
  prompts: text("prompts").notNull().default("[]"),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});
