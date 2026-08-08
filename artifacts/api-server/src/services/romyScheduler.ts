import cron from "node-cron";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, entriesTable, romyTextsTable } from "@workspace/db";
import { gte } from "drizzle-orm";
import { sendSms } from "../lib/openphone";

const TIM_PHONE = process.env.TIM_PHONE!;
const MIKENZIE_PHONE = process.env.MIKENZIE_PHONE!;

const ROMY_SYSTEM = `You are Romy, a professional AI assistant helping Tim and Mikenzie manage their marriage and household. Be concise, professional, and direct. When writing texts, keep them under 160 characters. No emojis. Output only the text content, nothing else.`;

async function getFulfillmentSnapshot() {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().slice(0, 10);

  const allEntries = await db.select().from(entriesTable)
    .where(gte(entriesTable.date, weekAgoStr));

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

async function shouldSendToday(): Promise<boolean> {
  // Don't send if already sent today
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const recents = await db.select().from(romyTextsTable)
    .where(gte(romyTextsTable.sentAt, today))
    .limit(1);
  return recents.length === 0;
}

async function generateAndSendProactive() {
  const snap = await getFulfillmentSnapshot();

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
      await db.insert(romyTextsTable).values({ recipient: m.recipient, phone: m.phone, content });
      console.log(`[romy] proactive text sent to ${m.recipient}`);
    } catch (err) {
      console.error(`[romy] failed to send to ${m.recipient}:`, err);
    }
  }
}

export function startRomyScheduler() {
  // 8:00 AM every day
  cron.schedule("0 8 * * *", async () => {
    try {
      if (await shouldSendToday()) {
        await generateAndSendProactive();
      }
    } catch (err) {
      console.error("[romy] scheduler error:", err);
    }
  });

  // 8:00 PM every day (evening check-in if morning was skipped or not needed)
  cron.schedule("0 20 * * *", async () => {
    try {
      await generateAndSendProactive();
    } catch (err) {
      console.error("[romy] evening scheduler error:", err);
    }
  });

  console.log("[romy] scheduler started (8am + 8pm daily)");
}
