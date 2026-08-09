import { db, emailRecipientsTable, entriesTable, ideasTable, habitsTable, habitLogsTable } from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { getUncachableResendClient } from "./resend";

/**
 * Send a fulfillment summary email to all recipients for a user.
 * When householdId is provided, entries are scoped to that household;
 * otherwise the legacy userId filter is used as a fallback.
 */
export async function sendSummaryEmails(userId: string, householdId?: number | null): Promise<{ sent: number }> {
  const entryWhere = householdId
    ? eq(entriesTable.householdId, householdId)
    : eq(entriesTable.userId, userId);

  const [recipients, recentEntries, ideas, habits, habitLogs] = await Promise.all([
    db.select().from(emailRecipientsTable).where(eq(emailRecipientsTable.userId, userId)),
    db.select().from(entriesTable).where(entryWhere).orderBy(desc(entriesTable.date)).limit(30),
    db.select().from(ideasTable).where(eq(ideasTable.userId, userId)).orderBy(desc(ideasTable.createdAt)).limit(50),
    db.select().from(habitsTable).where(eq(habitsTable.userId, userId)),
    db.select().from(habitLogsTable).where(eq(habitLogsTable.userId, userId)),
  ]);

  if (recipients.length === 0) return { sent: 0 };

  const lastEntry = recentEntries[0];
  const lastEntryText = lastEntry
    ? `${lastEntry.label} on ${lastEntry.date}${lastEntry.note ? ` — "${lastEntry.note}"` : ""}`
    : "Nothing logged yet";

  const shuffled = [...ideas].sort(() => Math.random() - 0.5).slice(0, 5);

  function computeCurrentStreak(habitId: string) {
    const dates = new Set(habitLogs.filter(l => l.habitId === habitId).map(l => l.date));
    let count = 0;
    const d = new Date();
    if (!dates.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
    while (dates.has(d.toISOString().slice(0, 10))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }

  const ideasHtml = shuffled.length > 0
    ? shuffled.map(i => `<li style="margin:6px 0;color:#c4b5fd;">${i.title}${i.details ? `<span style="color:#9ca3af;font-size:13px;"> — ${i.details}</span>` : ""}</li>`).join("")
    : `<li style="color:#6b7280;">No ideas yet</li>`;

  const habitsHtml = habits.length > 0
    ? habits.map(h => {
        const streak = computeCurrentStreak(h.id);
        const today = new Date().toISOString().slice(0, 10);
        const doneToday = habitLogs.some(l => l.habitId === h.id && l.date === today);
        return `<tr>
          <td style="padding:8px 12px;color:#e5e7eb;">${h.emoji} ${h.name}</td>
          <td style="padding:8px 12px;color:#a78bfa;text-align:center;">${streak}d</td>
          <td style="padding:8px 12px;text-align:center;">${doneToday ? "✅" : "⬜"}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="3" style="padding:8px 12px;color:#6b7280;">No habits yet</td></tr>`;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0d0f17;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <div style="background:linear-gradient(135deg,#1e1b4b,#0f172a);border:1px solid rgba(167,139,250,0.2);border-radius:20px;padding:32px;margin-bottom:24px;">
      <h1 style="font-size:28px;font-weight:300;color:transparent;background:linear-gradient(135deg,#a78bfa,#67e8f9);-webkit-background-clip:text;background-clip:text;margin:0 0 4px;">Romy</h1>
      <p style="color:#6b7280;font-size:13px;margin:0;">Your summary · ${new Date().toLocaleDateString("en-US",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</p>
    </div>
    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.06);border-radius:16px;padding:24px;margin-bottom:16px;">
      <p style="color:#6b7280;font-size:11px;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px;">Last Activity</p>
      <p style="color:#e5e7eb;font-size:15px;margin:0;">${lastEntryText}</p>
    </div>
    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.06);border-radius:16px;padding:24px;margin-bottom:16px;">
      <p style="color:#6b7280;font-size:11px;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px;">Ideas to Try</p>
      <ul style="margin:0;padding-left:20px;">${ideasHtml}</ul>
    </div>
    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.06);border-radius:16px;padding:24px;margin-bottom:32px;">
      <p style="color:#6b7280;font-size:11px;text-transform:uppercase;letter-spacing:2px;margin:0 0 12px;">Habit Streaks</p>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>
          <th style="padding:6px 12px;color:#6b7280;font-size:11px;text-align:left;font-weight:400;">Habit</th>
          <th style="padding:6px 12px;color:#6b7280;font-size:11px;text-align:center;font-weight:400;">Streak</th>
          <th style="padding:6px 12px;color:#6b7280;font-size:11px;text-align:center;font-weight:400;">Today</th>
        </tr></thead>
        <tbody>${habitsHtml}</tbody>
      </table>
    </div>
    <p style="color:#374151;font-size:11px;text-align:center;">Sent from Romy</p>
  </div>
</body>
</html>`;

  const { client, fromEmail } = await getUncachableResendClient();
  await client.emails.send({
    from: fromEmail || "Romy <onboarding@resend.dev>",
    to: recipients.map(r => r.email),
    subject: "Romy · Your Summary",
    html,
  });

  return { sent: recipients.length };
}
