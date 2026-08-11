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
import { db, otpCodesTable, householdsTable } from "@workspace/db";
import { and, desc, eq, gt, or } from "drizzle-orm";
import { sendEmail } from "../lib/mailgun";
import { sendSms } from "../lib/openphone";
import { ensureSelfContact } from "./profile";

const router: IRouter = Router();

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
  return String(crypto.randomInt(100000, 999999));
}

/** Find or create a household for the given email. Returns the household row. */
async function upsertHousehold(email: string) {
  // Try to find existing
  const [existing] = await db
    .select()
    .from(householdsTable)
    .where(eq(householdsTable.ownerEmail, email))
    .limit(1);
  if (existing) return existing;

  // Create new — derive a friendly default name from email
  const localPart = email.split("@")[0] ?? "My";
  const defaultName = `${localPart.charAt(0).toUpperCase()}${localPart.slice(1)}'s Household`;
  const [created] = await db
    .insert(householdsTable)
    .values({ ownerEmail: email, name: defaultName })
    .returning();
  return created!;
}

// GET /api/auth/user
router.get("/auth/user", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.json({ authenticated: false, householdId: null, householdName: null, profileComplete: false });
    return;
  }
  // Fetch profileComplete from DB
  const [household] = await db.select().from(householdsTable)
    .where(eq(householdsTable.id, req.householdId!)).limit(1);
  // Auto-create self-contact if profile is complete but contact doesn't exist yet
  if (household?.profileComplete) {
    ensureSelfContact(req.householdId!, household).catch(() => {});
  }
  res.json({
    authenticated: true,
    householdId: req.householdId ?? null,
    householdName: household?.name ?? null,
    profileComplete: household?.profileComplete ?? false,
  });
});

// POST /api/auth/send-otp  — open to anyone
router.post("/auth/send-otp", async (req: Request, res: Response) => {
  const { email } = req.body ?? {};

  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  const normalised = email.trim().toLowerCase();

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
      subject: "Your Romy login code",
      html: `
        <div style="font-family:sans-serif;background:#0d1117;color:#e6edf3;padding:32px;border-radius:12px;max-width:420px">
          <h2 style="margin:0 0 8px;font-size:22px;color:#c084fc">Romy</h2>
          <p style="color:#8b949e;margin:0 0 24px">Your one-time login code:</p>
          <div style="font-size:40px;font-weight:bold;letter-spacing:10px;color:#fff;background:#161b22;border:1px solid #30363d;border-radius:10px;padding:20px;text-align:center">
            ${code}
          </div>
          <p style="color:#8b949e;font-size:13px;margin:20px 0 0">
            Expires in ${OTP_TTL_MINUTES} minutes. If you didn't request this, ignore it.
          </p>
        </div>
      `,
      text: `Your Romy login code is: ${code}\n\nExpires in ${OTP_TTL_MINUTES} minutes.`,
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

  // Upsert household — creates one on first login
  const household = await upsertHousehold(normalised);

  const profile = USER_DISPLAY_NAMES[normalised];
  const sessionData: SessionData = {
    user: {
      id: normalised,
      email: normalised,
      firstName: profile?.firstName ?? null,
      lastName: profile?.lastName ?? null,
      profileImageUrl: null,
    },
    householdId: household.id,
    householdName: household.name,
    access_token: "",
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid);
  res.json({ success: true, householdName: household.name, profileComplete: household.profileComplete ?? false });
});

// Normalise a phone string to E.164 (+1XXXXXXXXXX for US, or +XXXX for intl)
export function normalisePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (raw.trim().startsWith("+")) return `+${digits}`;
  return `+${digits}`;
}

/**
 * Find a household by phone number regardless of how the number was stored.
 * Matches +15127741575, 15127741575, and 5127741575 all against each other.
 * Prefers the account with profileComplete=true when multiple rows exist.
 */
async function findHouseholdByPhone(normalised: string) {
  const withoutPlus = normalised.startsWith("+") ? normalised.slice(1) : normalised;
  const last10 = withoutPlus.slice(-10);
  const [household] = await db
    .select()
    .from(householdsTable)
    .where(or(
      eq(householdsTable.ownerPhone, normalised),
      eq(householdsTable.ownerPhone, withoutPlus),
      eq(householdsTable.ownerPhone, last10),
    ))
    .orderBy(desc(householdsTable.profileComplete))
    .limit(1);
  return household ?? null;
}

// POST /api/auth/send-otp-phone  — open to anyone, including first-time users
router.post("/auth/send-otp-phone", async (req: Request, res: Response) => {
  const { phone } = req.body ?? {};

  if (!phone || typeof phone !== "string") {
    res.status(400).json({ error: "Phone number is required" });
    return;
  }

  const normalised = normalisePhone(phone);

  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  // Store OTP keyed by the normalised phone (reusing the email column as a generic key)
  await db
    .update(otpCodesTable)
    .set({ used: true })
    .where(and(eq(otpCodesTable.email, normalised), eq(otpCodesTable.used, false)));

  await db.insert(otpCodesTable).values({ email: normalised, code, expiresAt });

  try {
    await sendSms({
      to: normalised,
      content: `Your Romy login code is ${code}. Expires in ${OTP_TTL_MINUTES} minutes.`,
    });
  } catch (err) {
    console.error("SMS send error:", err);
    res.status(500).json({ error: "Failed to send SMS" });
    return;
  }

  res.json({ sent: true });
});

// POST /api/auth/verify-otp-phone
router.post("/auth/verify-otp-phone", async (req: Request, res: Response) => {
  const { phone, code } = req.body ?? {};

  if (!phone || !code) {
    res.status(400).json({ error: "Phone and code are required" });
    return;
  }

  const normalised = normalisePhone(phone);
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

  await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, row.id));

  // Find existing household by phone (format-agnostic), or create one for first-time users
  let household = await findHouseholdByPhone(normalised);

  if (!household) {
    // First-time login via phone — create a new household (no email required)
    const [created] = await db
      .insert(householdsTable)
      .values({ ownerPhone: normalised, name: "My Household" })
      .returning();
    household = created!;
  }

  const profile = USER_DISPLAY_NAMES[household.ownerEmail ?? ""];
  const sessionData: SessionData = {
    user: {
      id: household.ownerEmail ?? normalised,
      email: household.ownerEmail ?? "",
      firstName: profile?.firstName ?? null,
      lastName: profile?.lastName ?? null,
      profileImageUrl: null,
    },
    householdId: household.id,
    householdName: household.name,
    access_token: "",
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid);
  res.json({ success: true, householdName: household.name, profileComplete: household.profileComplete ?? false });
});

// POST /api/auth/verify-romy-code
// Verifies a code that Romy texted to the user (they texted "login" and she replied with a 6-digit code).
// No phone number needed on the web side — just the code.
router.post("/auth/verify-romy-code", async (req: Request, res: Response) => {
  const { code } = req.body ?? {};
  if (!code || typeof code !== "string") {
    res.status(400).json({ error: "Code is required" }); return;
  }

  const now = new Date();
  const [row] = await db
    .select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.code, code.trim()),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(401).json({ error: "Invalid or expired code" }); return;
  }

  await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, row.id));

  // row.email stores the normalized phone (the key used when Romy generated the code)
  const normalised = row.email;

  const [household] = await db
    .select()
    .from(householdsTable)
    .where(eq(householdsTable.ownerPhone, normalised))
    .limit(1);

  if (!household) {
    res.status(404).json({ error: "Account not found. Make sure your phone number is saved in Romy." }); return;
  }

  const profile = USER_DISPLAY_NAMES[household.ownerEmail ?? ""];
  const sessionData: SessionData = {
    user: {
      id: household.ownerEmail ?? normalised,
      email: household.ownerEmail ?? "",
      firstName: profile?.firstName ?? null,
      lastName: profile?.lastName ?? null,
      profileImageUrl: null,
    },
    householdId: household.id,
    householdName: household.name,
    access_token: "",
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid);
  res.json({ success: true, householdName: household.name, profileComplete: household.profileComplete ?? false });
});

// POST /api/auth/logout
router.post("/auth/logout", async (req: Request, res: Response) => {
  // Fire goodbye SMS before the session is cleared
  if (req.householdId) {
    try {
      const [household] = await db.select().from(householdsTable)
        .where(eq(householdsTable.id, req.householdId)).limit(1);
      if (household?.ownerPhone && household?.ownerEmail) {
        sendSms({
          to: household.ownerPhone,
          content: `${household.ownerEmail} — that's the email for your account next time you log back in. See you soon 🖤`,
        }).catch(() => {});
      }
    } catch {
      // don't block logout on SMS failure
    }
  }
  const sid = getSessionId(req);
  await clearSession(res, sid);
  res.json({ success: true });
});

export default router;
