/**
 * /api/profile — Owner profile for a household.
 * Phone verification uses an in-memory OTP (10-min expiry).
 */
import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "crypto";
import { db, householdsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sendSms } from "../lib/openphone";

const router: IRouter = Router();

// ── In-memory phone OTP store ─────────────────────────────────────────────────
interface PhoneOtpEntry { phone: string; code: string; expiresAt: number }
const phoneOtpStore = new Map<number, PhoneOtpEntry>();

function generateOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

// ── GET /api/profile ──────────────────────────────────────────────────────────
router.get("/profile", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [row] = await db.select().from(householdsTable)
    .where(eq(householdsTable.id, req.householdId!)).limit(1);
  if (!row) { res.status(404).json({ error: "Household not found" }); return; }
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
  });
});

// ── PUT /api/profile ──────────────────────────────────────────────────────────
router.put("/profile", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { firstName, lastName, phone, address, birthday, sex, householdName, markComplete } = req.body ?? {};

  const updates: Record<string, unknown> = {};
  if (firstName !== undefined) updates.ownerFirstName = String(firstName).trim();
  if (lastName !== undefined)  updates.ownerLastName  = String(lastName).trim();
  if (phone !== undefined)     updates.ownerPhone     = String(phone).trim();
  if (address !== undefined)   updates.ownerAddress   = String(address).trim();
  if (birthday !== undefined)  updates.ownerBirthday  = String(birthday).trim();
  if (sex !== undefined)       updates.ownerSex       = String(sex).trim();
  if (householdName !== undefined) updates.name       = String(householdName).trim() || "My Household";
  if (markComplete === true)   updates.profileComplete = true;

  const [updated] = await db.update(householdsTable)
    .set(updates as never)
    .where(eq(householdsTable.id, req.householdId!))
    .returning();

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
  });
});

// ── POST /api/profile/send-phone-otp ─────────────────────────────────────────
router.post("/profile/send-phone-otp", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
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
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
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
