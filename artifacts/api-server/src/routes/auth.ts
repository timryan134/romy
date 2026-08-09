import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "crypto";
import {
  clearSession,
  getSessionId,
  createSession,
  SESSION_COOKIE,
  SESSION_TTL,
  type SessionData,
} from "../lib/auth";
import { db, otpCodesTable } from "@workspace/db";
import { and, eq, gt } from "drizzle-orm";
import { sendEmail } from "../lib/mailgun";

const router: IRouter = Router();

const ALLOWED_EMAILS = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

// "email=First Last,email2=First2 Last2"
const USER_DISPLAY_NAMES: Record<string, { firstName: string; lastName: string }> =
  Object.fromEntries(
    (process.env.USER_DISPLAY_NAMES ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [email, ...nameParts] = s.split("=");
        const [firstName, ...rest] = (nameParts.join("=")).trim().split(" ");
        return [email.trim().toLowerCase(), { firstName: firstName ?? "", lastName: rest.join(" ") }];
      })
  );

const OTP_TTL_MINUTES = 10;

function setSessionCookie(res: Response, sid: string) {
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

function generateOtp(): string {
  // Cryptographically random 6-digit code
  return String(crypto.randomInt(100000, 999999));
}

// GET /api/auth/user
router.get("/auth/user", (req: Request, res: Response) => {
  res.json({ authenticated: req.isAuthenticated() });
});

// POST /api/auth/send-otp
router.post("/auth/send-otp", async (req: Request, res: Response) => {
  const { email } = req.body ?? {};

  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  const normalised = email.trim().toLowerCase();

  if (!ALLOWED_EMAILS.includes(normalised)) {
    // Return 200 so we don't leak which emails are allowed
    res.json({ sent: true });
    return;
  }

  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  // Invalidate any existing unused codes for this email
  await db
    .update(otpCodesTable)
    .set({ used: true })
    .where(and(eq(otpCodesTable.email, normalised), eq(otpCodesTable.used, false)));

  await db.insert(otpCodesTable).values({ email: normalised, code, expiresAt });

  try {
    await sendEmail({
      to: normalised,
      subject: "Your Fulfillment Tank login code",
      html: `
        <div style="font-family:sans-serif;background:#0d1117;color:#e6edf3;padding:32px;border-radius:12px;max-width:420px">
          <h2 style="margin:0 0 8px;font-size:22px;color:#c084fc">Fulfillment Tank</h2>
          <p style="color:#8b949e;margin:0 0 24px">Your one-time login code:</p>
          <div style="font-size:40px;font-weight:bold;letter-spacing:10px;color:#fff;background:#161b22;border:1px solid #30363d;border-radius:10px;padding:20px;text-align:center">
            ${code}
          </div>
          <p style="color:#8b949e;font-size:13px;margin:20px 0 0">
            Expires in ${OTP_TTL_MINUTES} minutes. If you didn't request this, ignore it.
          </p>
        </div>
      `,
      text: `Your Fulfillment Tank login code is: ${code}\n\nExpires in ${OTP_TTL_MINUTES} minutes.`,
    });
  } catch (err) {
    console.error("Mailgun send error:", err);
    res.status(500).json({ error: "Failed to send email" });
    return;
  }

  res.json({ sent: true });
});

// POST /api/auth/verify-otp
router.post("/auth/verify-otp", async (req: Request, res: Response) => {
  const { email, code } = req.body ?? {};

  if (!email || !code) {
    res.status(400).json({ error: "Email and code are required" });
    return;
  }

  const normalised = email.trim().toLowerCase();
  const now = new Date();

  const [row] = await db
    .select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.email, normalised),
        eq(otpCodesTable.code, String(code).trim()),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(401).json({ error: "Invalid or expired code" });
    return;
  }

  // Mark used
  await db
    .update(otpCodesTable)
    .set({ used: true })
    .where(eq(otpCodesTable.id, row.id));

  const profile = USER_DISPLAY_NAMES[normalised];
  const sessionData: SessionData = {
    user: {
      id: normalised,
      email: normalised,
      firstName: profile?.firstName ?? null,
      lastName: profile?.lastName ?? null,
      profileImageUrl: null,
    },
    access_token: "",
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid);
  res.json({ success: true });
});

// POST /api/auth/logout
router.post("/auth/logout", async (req: Request, res: Response) => {
  const sid = getSessionId(req);
  await clearSession(res, sid);
  res.json({ success: true });
});

export default router;
