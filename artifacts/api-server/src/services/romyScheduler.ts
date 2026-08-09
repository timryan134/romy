import cron from "node-cron";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, entriesTable, romyTextsTable, romyRemindersTable, householdsTable } from "@workspace/db";
import { gte, eq, and } from "drizzle-orm";
import { sendSms } from "../lib/openphone";
import { sendEmail } from "../lib/mailgun";

const TIM_PHONE = process.env.TIM_PHONE!;
const MIKENZIE_PHONE = process.env.MIKENZIE_PHONE!;

// Email address that owns the household used by the scheduler's background tasks.
// The scheduler currently serves a single household (Tim's); a future version
// should iterate over all active households.
const SCHEDULER_OWNER_EMAIL = process.env.SCHEDULER_OWNER_EMAIL ?? "tim.ryan134@gmail.com";

let schedulerHouseholdId: number | null = null;

async function getSchedulerHouseholdId(): Promise<number> {
  if (schedulerHouseholdId !== null) return schedulerHouseholdId;
  const [row] = await db.select().from(householdsTable)
    .where(eq(householdsTable.ownerEmail, SCHEDULER_OWNER_EMAIL))
    .limit(1);
  if (!row) throw new Error(`[romy-scheduler] no household found for ${SCHEDULER_OWNER_EMAIL}`);
  schedulerHouseholdId = row.id;
  return schedulerHouseholdId;
}

const ROMY_SYSTEM = `You are Romy, a professional AI assistant helping Tim and Mikenzie manage their marriage and household. Be concise, professional, and direct. When writing texts, keep them under 160 characters. No emojis. Output only the text content, nothing else.`;

async function getFulfillmentSnapshot(householdId: number) {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().slice(0, 10);

  const allEntries = await db.select().from(entriesTable)
    .where(and(eq(entriesTable.householdId, householdId), gte(entriesTable.date, weekAgoStr)));

  const timEntries = allEntries.filter(e => e.owner === "tim");
  const mikEntries = allEntries.filter(e => e.owner === "mikenzie");
  const emotions = allEntries.filter(e => e.owner === "emotions");

  const mikGoals: Record<string, number> = { alone_time: 1, game: 1, physical_touch: 2 };
  const mikTotal = 4;
  const mikScored = Object.entries(mikGoals).reduce((s, [k, goal]) => {
    return s + Math.min(mikEntries.filter(e => e.eventType === k).length, goal);
  }, 0);
  const mikPct = Math.round((mikScored / mikTotal) * 100);

  const highEmotions = emotions.filter(e => e.value >= 7).length;

  return {
    timEntries: timEntries.length,
    mikPct,
    highEmotions,
    summary: `Tim: ${timEntries.length} entries this week. Mikenzie fulfillment: ${mikPct}%. High-intensity emotions: ${highEmotions}.`,
  };
}

async function shouldSendToday(householdId: number): Promise<boolean> {
  // Don't send if already sent today for this household
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const recents = await db.select().from(romyTextsTable)
    .where(and(eq(romyTextsTable.householdId, householdId), gte(romyTextsTable.sentAt, today)))
    .limit(1);
  return recents.length === 0;
}

async function generateAndSendProactive(householdId: number) {
  const snap = await getFulfillmentSnapshot(householdId);

  // Only proactively text if something needs attention
  const needsAttention = snap.mikPct < 75 || snap.highEmotions > 2 || snap.timEntries < 3;
  if (!needsAttention) {
    console.log("[romy] fulfillment looks good, skipping proactive text");
    return;
  }

  const context = snap.summary;

  const messages: { recipient: "tim" | "mikenzie"; phone: string; prompt: string }[] = [
    {
      recipient: "tim",
      phone: TIM_PHONE,
      prompt: `Based on this data, write a brief proactive check-in text to Tim about what he should prioritize for the relationship today. Data: ${context}`,
    },
    {
      recipient: "mikenzie",
      phone: MIKENZIE_PHONE,
      prompt: `Based on this data, write a brief proactive check-in text to Mikenzie about what she should prioritize or what Tim is working on. Data: ${context}`,
    },
  ];

  for (const m of messages) {
    try {
      const resp = await openai.chat.completions.create({
        model: "gpt-5.6-terra",
        max_completion_tokens: 200,
        messages: [
          { role: "system", content: ROMY_SYSTEM },
          { role: "user", content: m.prompt },
        ],
      });
      const content = resp.choices[0]?.message?.content?.trim() ?? "";
      if (!content) continue;

      await sendSms({ to: m.phone, content });
      await db.insert(romyTextsTable).values({ householdId, recipient: m.recipient, phone: m.phone, content });
      console.log(`[romy] proactive text sent to ${m.recipient}`);
    } catch (err) {
      console.error(`[romy] failed to send to ${m.recipient}:`, err);
    }
  }
}

const PHONE_MAP: Record<string, string> = {
  tim: process.env.TIM_PHONE ?? "",
  mikenzie: process.env.MIKENZIE_PHONE ?? "",
};

async function generateReminderMessage(reminder: typeof romyRemindersTable.$inferSelect, householdId: number): Promise<string> {
  // Build a rich prompt using current fulfillment data so the message has real content
  const snap = await getFulfillmentSnapshot(householdId);
  const intervalLabel = reminder.intervalMinutes
    ? reminder.intervalMinutes < 60
      ? `every ${reminder.intervalMinutes} min`
      : `every ${reminder.intervalMinutes / 60}h`
    : null;

  const promptContext = `
Current fulfillment data:
${snap.summary}

Tim entries this week: ${snap.timEntries}
Mikenzie fulfillment score: ${snap.mikPct}%
High-intensity emotional events: ${snap.highEmotions}
`.trim();

  const resp = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    max_completion_tokens: 200,
    messages: [
      { role: "system", content: ROMY_SYSTEM },
      {
        role: "user",
        content: `Write a concise SMS reminder to ${reminder.owner} for the following task. Include real data where relevant. Keep it under 160 characters. Output only the text content.\n\nReminder task: ${reminder.description}\n${intervalLabel ? `(This is a recurring ${intervalLabel} check-in)\n` : ""}\n${promptContext}`,
      },
    ],
  });
  return resp.choices[0]?.message?.content?.trim() ?? `Reminder: ${reminder.description}`;
}

async function sendReminders() {
  const now = new Date();
  const today = now.getDay();       // 0=Sun … 6=Sat
  const todayDate = now.getDate();
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowDow = tomorrow.getDay();
  const tomorrowDate = tomorrow.getDate();

  const householdId = await getSchedulerHouseholdId();
  const allReminders = await db.select().from(romyRemindersTable)
    .where(and(eq(romyRemindersTable.householdId, householdId), eq(romyRemindersTable.active, true)));

  for (const reminder of allReminders) {
    let fires = false;

    if (reminder.intervalMinutes && reminder.intervalMinutes > 0) {
      // Interval-based: fire if current minute is a multiple of the interval
      fires = currentMinute % reminder.intervalMinutes === 0;
    } else if (reminder.isOneTime && reminder.dueAt) {
      // One-time: fire if dueAt is within the next 15 minutes
      const diff = reminder.dueAt.getTime() - now.getTime();
      if (diff >= 0 && diff <= 15 * 60 * 1000) fires = true;
    } else if (reminder.frequency === "daily") {
      // Check reminderTime match (within the current 5-min window)
      if (reminder.reminderTime) {
        const [rh, rm] = reminder.reminderTime.split(":").map(Number);
        const reminderMinute = rh * 60 + rm;
        fires = Math.abs(currentMinute - reminderMinute) < 5;
      } else {
        fires = true; // no time set, always fires in the daily cron window
      }
    } else if (reminder.frequency === "weekly") {
      const matchDay = reminder.daysBefore === 0 ? today : tomorrowDow;
      if (reminder.dayOfWeek === matchDay) {
        if (reminder.reminderTime) {
          const [rh, rm] = reminder.reminderTime.split(":").map(Number);
          fires = Math.abs(currentMinute - (rh * 60 + rm)) < 5;
        } else {
          fires = true;
        }
      }
    } else if (reminder.frequency === "monthly") {
      const matchDate = reminder.daysBefore === 0 ? todayDate : tomorrowDate;
      if (reminder.dayOfMonth === matchDate) {
        if (reminder.reminderTime) {
          const [rh, rm] = reminder.reminderTime.split(":").map(Number);
          fires = Math.abs(currentMinute - (rh * 60 + rm)) < 5;
        } else {
          fires = true;
        }
      }
    }

    if (!fires) continue;

    // Resolve delivery targets: prefer household owner fields, fall back to legacy PHONE_MAP
    const [household] = await db.select().from(householdsTable).where(eq(householdsTable.id, householdId)).limit(1);
    const phone = household?.ownerPhone || PHONE_MAP[reminder.owner] || "";
    const email = household?.ownerEmail || "";
    const channel = (reminder as any).deliveryChannel ?? "text";

    if (!phone && !email) {
      console.warn(`[romy] reminder ${reminder.id}: no phone or email for delivery, skipping`);
      continue;
    }

    try {
      const content = await generateReminderMessage(reminder, householdId);

      // SMS delivery
      if ((channel === "text" || channel === "both") && phone) {
        await sendSms({ to: phone, content });
        await db.insert(romyTextsTable).values({
          householdId,
          recipient: reminder.owner,
          phone,
          content,
          direction: "outbound",
        });
        console.log(`[romy] reminder SMS sent to ${reminder.owner}: ${reminder.description}`);
      }

      // Email delivery
      if ((channel === "email" || channel === "both") && email) {
        await sendEmail({
          to: email,
          subject: `Romy reminder: ${reminder.description}`,
          text: content,
          html: `<p style="font-family:sans-serif;font-size:15px;color:#111;">${content}</p><p style="font-size:12px;color:#888;margin-top:24px;">— Romy, your household AI</p>`,
        });
        console.log(`[romy] reminder email sent to ${email}: ${reminder.description}`);
      }

      // Deactivate one-time reminders after firing
      if (reminder.isOneTime) {
        await db.update(romyRemindersTable)
          .set({ active: false })
          .where(eq(romyRemindersTable.id, reminder.id));
      }
    } catch (err) {
      console.error(`[romy] reminder send failed for ${reminder.owner}:`, err);
    }
  }
}

export function startRomyScheduler() {
  // 8:00 AM every day — proactive fulfillment check
  cron.schedule("0 8 * * *", async () => {
    try {
      const hid = await getSchedulerHouseholdId();
      if (await shouldSendToday(hid)) {
        await generateAndSendProactive(hid);
      }
    } catch (err) {
      console.error("[romy] scheduler error:", err);
    }
  });

  // 8:00 PM every day — evening check-in + reminders for tomorrow
  cron.schedule("0 20 * * *", async () => {
    try {
      const hid = await getSchedulerHouseholdId();
      if (await shouldSendToday(hid)) {
        await generateAndSendProactive(hid);
      }
      await sendReminders();
    } catch (err) {
      console.error("[romy] evening scheduler error:", err);
    }
  });

  // Every 5 minutes — fire one-time reminders that are due
  cron.schedule("*/5 * * * *", async () => {
    try {
      await sendReminders();
    } catch (err) {
      console.error("[romy] one-time reminder check error:", err);
    }
  });

  console.log("[romy] scheduler started (8am + 8pm daily, reminders at 8pm, one-time check every 5min)");
}
