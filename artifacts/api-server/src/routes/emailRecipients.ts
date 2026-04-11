import { Router, type IRouter } from "express";
import { db, emailRecipientsTable, entriesTable, periodLogsTable, ideasTable, habitsTable, habitLogsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { getUncachableResendClient } from "../lib/resend";

const router: IRouter = Router();

// ── CRUD for email recipients ──────────────────────────────────────────────────

router.get("/email-recipients", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const recipients = await db.select().from(emailRecipientsTable).where(eq(emailRecipientsTable.userId, req.user.id));
  res.json({ recipients });
});

router.post("/email-recipients", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { id, email, createdAt } = req.body;
  const [recipient] = await db.insert(emailRecipientsTable).values({
    id, userId: req.user.id, email: email.trim().toLowerCase(), createdAt,
  }).returning();
  res.status(201).json(recipient);
});

router.delete("/email-recipients/:id", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const deleted = await db.delete(emailRecipientsTable)
    .where(and(eq(emailRecipientsTable.id, req.params.id), eq(emailRecipientsTable.userId, req.user.id)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

// ── Send summary email ─────────────────────────────────────────────────────────

router.post("/email-summary/send", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const uid = req.user.id;

  // Gather data
  const [recipients, recentEntries, periodLogs, ideas, habits, habitLogs] = await Promise.all([
    db.select().from(emailRecipientsTable).where(eq(emailRecipientsTable.userId, uid)),
    db.select().from(entriesTable).where(eq(entriesTable.userId, uid)).orderBy(desc(entriesTable.date)).limit(30),
    db.select().from(periodLogsTable).where(eq(periodLogsTable.userId, uid)).orderBy(desc(periodLogsTable.date)).limit(6),
    db.select().from(ideasTable).where(eq(ideasTable.userId, uid)).orderBy(desc(ideasTable.createdAt)).limit(50),
    db.select().from(habitsTable).where(eq(habitsTable.userId, uid)),
    db.select().from(habitLogsTable).where(eq(habitLogsTable.userId, uid)),
  ]);

  if (recipients.length === 0) {
    res.status(400).json({ error: "No recipients configured" }); return;
  }

  // Last intimacy log
  const lastEntry = recentEntries[0];
  const lastEntryText = lastEntry
    ? `${lastEntry.label} on ${lastEntry.date}${lastEntry.note ? ` — "${lastEntry.note}"` : ""}`
    : "Nothing logged yet";

  // Period prediction
  let periodText = "No period logs yet";
  if (periodLogs.length >= 1) {
    const lastPeriod = periodLogs[0].date;
    const avg = periodLogs.length >= 2
      ? Math.round(periodLogs.slice(0, -1).reduce((sum, _, i) => {
          const a = new Date(periodLogs[i].date).getTime();
          const b = new Date(periodLogs[i + 1].date).getTime();
          return sum + (a - b) / 86400000;
        }, 0) / (periodLogs.length - 1))
      : 28;
    const nextDate = new Date(lastPeriod);
    nextDate.setDate(nextDate.getDate() + avg);
    const daysUntil = Math.round((nextDate.getTime() - Date.now()) / 86400000);
    if (daysUntil < 0) {
      periodText = `Last period: ${lastPeriod} · Overdue by ${Math.abs(daysUntil)} days (avg cycle ${avg}d)`;
    } else if (daysUntil === 0) {
      periodText = `Period expected today! (avg cycle ${avg}d)`;
    } else {
      periodText = `Next period in ~${daysUntil} days on ${nextDate.toISOString().slice(0, 10)} (avg cycle ${avg}d)`;
    }
  }

  // Random ideas (pick up to 5)
  const shuffled = [...ideas].sort(() => Math.random() - 0.5).slice(0, 5);

  // Streak summary
  function computeCurrentStreak(habitId: string) {
    const dates = new Set(habitLogs.filter(l => l.habitId === habitId).map(l => l.date));
    let count = 0;
    const d = new Date();
    if (!dates.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
    while (dates.has(d.toISOString().slice(0, 10))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }

  // Build HTML email
  const ideasHtml = shuffled.length > 0
    ? shuffled.map(i => `<li style="margin:6px 0;color:#c4b5fd;">${i.title}${i.details ? `<span style="color:#9ca3af;font-size:13px;"> — ${i.details}</span>` : ""}</li>`).join("")
    : `<li style="color:#6b7280;">No ideas yet</li>`;

  const habitsHtml = habits.length > 0
    ? habits.map(h => {
        const streak = computeCurrentStreak(h.id);
        const done = habitLogs.some(l => l.habitId === h.id && l.date === new Date().toISOString().slice(0, 10));
        return `<tr>
          <td style="padding:8px 12px;color:#e5e7eb;">${h.emoji} ${h.name}</td>
          <td style="padding:8px 12px;color:${streak > 0 ? "#f97316" : "#6b7280"};">${streak > 0 ? `🔥 ${streak} day${streak !== 1 ? "s" : ""}` : "—"}</td>
          <td style="padding:8px 12px;color:${done ? "#a78bfa" : "#6b7280"};">${done ? "✓ done" : "○ pending"}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="3" style="padding:8px 12px;color:#6b7280;">No habits tracked yet</td></tr>`;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0d0f17;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <h1 style="font-size:28px;font-weight:300;color:transparent;background:linear-gradient(135deg,#a78bfa,#67e8f9);-webkit-background-clip:text;background-clip:text;margin:0 0 8px;">Fulfillment Tank</h1>
    <p style="color:#6b7280;font-size:13px;margin:0 0 40px;">Your summary · ${new Date().toLocaleDateString("en-US",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</p>

    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:24px;margin-bottom:20px;">
      <h2 style="font-size:13px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#6b7280;margin:0 0 12px;">Last Logged</h2>
      <p style="color:#e5e7eb;font-size:16px;margin:0;">${lastEntryText}</p>
    </div>

    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:24px;margin-bottom:20px;">
      <h2 style="font-size:13px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#6b7280;margin:0 0 12px;">🩸 Period</h2>
      <p style="color:#f9a8d4;font-size:15px;margin:0;">${periodText}</p>
    </div>

    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:24px;margin-bottom:20px;">
      <h2 style="font-size:13px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#6b7280;margin:0 0 12px;">💡 Ideas to Try</h2>
      <ul style="margin:0;padding-left:20px;">${ideasHtml}</ul>
    </div>

    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:24px;margin-bottom:40px;">
      <h2 style="font-size:13px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#6b7280;margin:0 0 12px;">🏆 Streaks</h2>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>
          <th style="padding:6px 12px;text-align:left;font-size:11px;color:#4b5563;font-weight:400;border-bottom:1px solid rgba(255,255,255,0.05);">Habit</th>
          <th style="padding:6px 12px;text-align:left;font-size:11px;color:#4b5563;font-weight:400;border-bottom:1px solid rgba(255,255,255,0.05);">Streak</th>
          <th style="padding:6px 12px;text-align:left;font-size:11px;color:#4b5563;font-weight:400;border-bottom:1px solid rgba(255,255,255,0.05);">Today</th>
        </tr></thead>
        <tbody>${habitsHtml}</tbody>
      </table>
    </div>

    <p style="color:#374151;font-size:11px;text-align:center;">Sent from Fulfillment Tank</p>
  </div>
</body>
</html>`;

  try {
    const { client, fromEmail } = await getUncachableResendClient();
    const toList = recipients.map(r => r.email);
    await client.emails.send({
      from: fromEmail || "Fulfillment Tank <onboarding@resend.dev>",
      to: toList,
      subject: `Fulfillment Tank · Summary for ${new Date().toLocaleDateString("en-US",{month:"short",day:"numeric"})}`,
      html,
    });
    res.json({ success: true, sent: toList.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Failed to send email" });
  }
});

// ── Send test email ────────────────────────────────────────────────────────────

router.post("/email-summary/test", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { email } = req.body;
  if (!email || !email.includes("@")) { res.status(400).json({ error: "Invalid email address" }); return; }

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0d0f17;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:40px 24px;">
    <h1 style="font-size:28px;font-weight:300;color:transparent;background:linear-gradient(135deg,#a78bfa,#67e8f9);-webkit-background-clip:text;background-clip:text;margin:0 0 8px;">Fulfillment Tank</h1>
    <p style="color:#6b7280;font-size:13px;margin:0 0 40px;">Test email · ${new Date().toLocaleString()}</p>
    <div style="background:#13182a;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:32px;text-align:center;">
      <div style="font-size:48px;margin-bottom:16px;">✅</div>
      <h2 style="color:#e5e7eb;font-weight:400;font-size:20px;margin:0 0 8px;">Email is working!</h2>
      <p style="color:#9ca3af;font-size:14px;margin:0;">Your Fulfillment Tank email setup is configured correctly. Summary emails will deliver to this address.</p>
    </div>
    <p style="color:#374151;font-size:11px;text-align:center;margin-top:32px;">Sent from Fulfillment Tank</p>
  </div>
</body>
</html>`;

  try {
    const { client, fromEmail } = await getUncachableResendClient();
    await client.emails.send({
      from: fromEmail || "Fulfillment Tank <onboarding@resend.dev>",
      to: [email.trim().toLowerCase()],
      subject: "Fulfillment Tank · Test Email",
      html,
    });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message ?? "Failed to send email" });
  }
});

export default router;
