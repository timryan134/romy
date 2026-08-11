/**
 * /api/profile — Owner profile for a household.
 * Phone verification uses an in-memory OTP (10-min expiry).
 */
import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "crypto";
import { db, householdsTable, householdContactsTable, reportSchedulesTable } from "@workspace/db";
import { and, count, eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";

/**
 * Seed two default report schedules on first profile completion.
 * Idempotent — does nothing if the household already has any reports.
 */
async function seedDefaultReports(
  householdId: number,
  household: typeof householdsTable.$inferSelect,
) {
  const [{ value }] = await db
    .select({ value: count() })
    .from(reportSchedulesTable)
    .where(eq(reportSchedulesTable.householdId, householdId));

  if (Number(value) > 0) return; // already seeded

  const phone = household.ownerPhone ?? null;

  await db.insert(reportSchedulesTable).values([
    {
      householdId,
      title: "Morning Briefing",
      description: "Your schedule for today — reminders and tasks due today.",
      frequency: "daily",
      sendTime: "08:00",
      deliveryChannel: "sms",
      recipientPhone: phone,
      sections: "reminders,tasks,events",
      active: true,
    },
    {
      householdId,
      title: "Evening Preview",
      description: "A heads-up on what's coming tomorrow.",
      frequency: "daily",
      sendTime: "20:00",
      deliveryChannel: "sms",
      recipientPhone: phone,
      sections: "reminders,tasks,events",
      active: true,
    },
  ]);

  console.log(`[profile] seeded default reports for household #${householdId}`);
}

/**
 * Ensure the household owner exists as a contact in their own household.
 * Idempotent — safe to call multiple times.
 */
export async function ensureSelfContact(householdId: number, household: typeof householdsTable.$inferSelect) {
  // Check if a self-contact already exists (email matches owner)
  const [existing] = await db.select().from(householdContactsTable)
    .where(and(
      eq(householdContactsTable.householdId, householdId),
      eq(householdContactsTable.email, household.ownerEmail),
    )).limit(1);

  if (existing) return existing;

  // Create one from profile data
  const [created] = await db.insert(householdContactsTable).values({
    householdId,
    firstName: household.ownerFirstName?.trim() || household.ownerEmail.split("@")[0] || "Me",
    lastName: household.ownerLastName?.trim() || null,
    email: household.ownerEmail,
    phone: household.ownerPhone || null,
    address: household.ownerAddress || null,
    birthday: household.ownerBirthday || null,
    relationship: "self",
    notes: null,
    avatarColor: "#7c3aed",
  }).returning();

  return created;
}

const router: IRouter = Router();

// ── In-memory phone OTP store ─────────────────────────────────────────────────
interface PhoneOtpEntry { phone: string; code: string; expiresAt: number }
const phoneOtpStore = new Map<number, PhoneOtpEntry>();

function generateOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

// ── GET /api/profile ──────────────────────────────────────────────────────────
router.get("/profile", async (req: Request, res: Response) => {
  const [row] = await db.select().from(householdsTable)
    .where(eq(householdsTable.id, req.householdId!)).limit(1);
  if (!row) { res.status(404).json({ error: "Household not found" }); return; }
  // Auto-repair: if profile is complete but self-contact doesn't exist yet, create it
  if (row.profileComplete) {
    ensureSelfContact(req.householdId!, row).catch(() => {});
  }
  res.json({
    firstName: row.ownerFirstName ?? "",
    lastName: row.ownerLastName ?? "",
    email: row.ownerEmail,
    phone: row.ownerPhone ?? "",
    phoneVerified: row.ownerPhoneVerified,
    address: row.ownerAddress ?? "",
    birthday: row.ownerBirthday ?? "",
    sex: row.ownerSex ?? "",
    profileComplete: row.profileComplete,
    householdName: row.name,
    timezone: row.timezone ?? "America/Chicago",
  });
});

// ── PUT /api/profile ──────────────────────────────────────────────────────────
router.put("/profile", async (req: Request, res: Response) => {
  const { firstName, lastName, phone, address, birthday, sex, householdName, markComplete, timezone } = req.body ?? {};

  const updates: Record<string, unknown> = {};
  if (firstName !== undefined) updates.ownerFirstName = String(firstName).trim();
  if (lastName !== undefined)  updates.ownerLastName  = String(lastName).trim();
  if (phone !== undefined) {
    // Always store phone in E.164 format so lookups are consistent
    const raw = String(phone).trim();
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 10) updates.ownerPhone = `+1${digits}`;
    else if (digits.length === 11 && digits.startsWith("1")) updates.ownerPhone = `+${digits}`;
    else updates.ownerPhone = raw; // already normalized or international
  }
  if (address !== undefined)   updates.ownerAddress   = String(address).trim();
  if (birthday !== undefined)  updates.ownerBirthday  = String(birthday).trim();
  if (sex !== undefined)       updates.ownerSex       = String(sex).trim();
  if (householdName !== undefined) updates.name       = String(householdName).trim() || "My Household";
  if (timezone !== undefined)  updates.timezone       = String(timezone).trim();
  if (markComplete === true)   updates.profileComplete = true;

  const [updated] = await db.update(householdsTable)
    .set(updates as never)
    .where(eq(householdsTable.id, req.householdId!))
    .returning();

  // Auto-create the owner as a household contact when completing onboarding
  if (markComplete === true && updated) {
    await ensureSelfContact(req.householdId!, updated);
    seedDefaultReports(req.householdId!, updated).catch(() => {});
  }

  res.json({
    firstName: updated?.ownerFirstName ?? "",
    lastName: updated?.ownerLastName ?? "",
    email: updated?.ownerEmail ?? "",
    phone: updated?.ownerPhone ?? "",
    phoneVerified: updated?.ownerPhoneVerified ?? false,
    address: updated?.ownerAddress ?? "",
    birthday: updated?.ownerBirthday ?? "",
    sex: updated?.ownerSex ?? "",
    profileComplete: updated?.profileComplete ?? false,
    householdName: updated?.name ?? "",
    timezone: updated?.timezone ?? "America/Chicago",
  });
});

// ── POST /api/profile/send-phone-otp ─────────────────────────────────────────
router.post("/profile/send-phone-otp", async (req: Request, res: Response) => {
  const { phone } = req.body ?? {};
  if (!phone || typeof phone !== "string") {
    res.status(400).json({ error: "Phone number is required" }); return;
  }
  const cleaned = phone.replace(/\s/g, "");
  const code = generateOtp();
  phoneOtpStore.set(req.householdId!, { phone: cleaned, code, expiresAt: Date.now() + 10 * 60 * 1000 });

  try {
    await sendSms({ to: cleaned, content: `Your Romy verification code is: ${code}` });
    res.json({ success: true });
  } catch (err: any) {
    phoneOtpStore.delete(req.householdId!);
    res.status(500).json({ error: err.message ?? "Failed to send SMS" });
  }
});

// ── POST /api/profile/verify-phone ────────────────────────────────────────────
router.post("/profile/verify-phone", async (req: Request, res: Response) => {
  const { phone, code } = req.body ?? {};
  const entry = phoneOtpStore.get(req.householdId!);

  if (!entry || entry.code !== String(code).trim() || entry.phone !== phone?.replace(/\s/g, "") || entry.expiresAt < Date.now()) {
    res.status(400).json({ error: "Invalid or expired code" }); return;
  }

  phoneOtpStore.delete(req.householdId!);
  await db.update(householdsTable)
    .set({ ownerPhone: entry.phone, ownerPhoneVerified: true })
    .where(eq(householdsTable.id, req.householdId!));

  res.json({ success: true, phoneVerified: true });
});

export default router;
