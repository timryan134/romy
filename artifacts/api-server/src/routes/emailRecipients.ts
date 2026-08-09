import { Router, type IRouter } from "express";
import { db, emailRecipientsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { getUncachableResendClient } from "../lib/resend";
import { sendSummaryEmails } from "../lib/sendSummaryEmails";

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
  try {
    const { sent } = await sendSummaryEmails(req.user.id, req.householdId);
    if (sent === 0) { res.status(400).json({ error: "No recipients configured" }); return; }
    res.json({ success: true, sent });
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
    const from = fromEmail || "Fulfillment Tank <onboarding@resend.dev>";
    console.log(`[test-email] sending from="${from}" to="${email.trim()}"`);
    const { data, error } = await client.emails.send({
      from,
      to: [email.trim().toLowerCase()],
      subject: "Fulfillment Tank · Test Email",
      html,
    });
    console.log(`[test-email] resend response data=${JSON.stringify(data)} error=${JSON.stringify(error)}`);
    if (error) {
      res.status(500).json({ error: `Resend error: ${error.message ?? JSON.stringify(error)}`, from });
      return;
    }
    res.json({ success: true, from, id: data?.id });
  } catch (err: any) {
    console.error("[test-email] exception:", err);
    res.status(500).json({ error: err.message ?? "Failed to send email" });
  }
});

export default router;
