/**
 * vCard endpoint — serves a .vcf contact file identified by a short-lived token.
 *
 * Romy generates a token via `generateVcardToken()` and texts the URL.
 * When the recipient taps the link, iOS and Android both offer "Add Contact".
 * No auth required — access is gated by the opaque token.
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";

export interface VcardContact {
  firstName: string;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  birthday?: string | null; // YYYY-MM-DD
}

interface VcardEntry {
  contact: VcardContact;
  expiresAt: number; // ms since epoch
}

// In-memory token store; tokens expire after 24 hours.
const vcardTokens = new Map<string, VcardEntry>();

// Purge expired tokens every 30 minutes.
setInterval(() => {
  const now = Date.now();
  for (const [token, entry] of vcardTokens) {
    if (entry.expiresAt < now) vcardTokens.delete(token);
  }
}, 30 * 60 * 1000).unref();

/** Generate a token, store the contact data, and return the public URL. */
export function generateVcardToken(contact: VcardContact): string {
  const token = crypto.randomBytes(16).toString("hex");
  vcardTokens.set(token, { contact, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
  const base = process.env.APP_URL ?? `https://${process.env.REPLIT_DEV_DOMAIN}`;
  return `${base}/api/vcard/${token}`;
}

/** Escape special vCard characters (backslash, comma, semicolon, newline). */
function vcEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
}

function buildVcard(c: VcardContact): string {
  const lines: string[] = ["BEGIN:VCARD", "VERSION:3.0"];

  const fn = [c.firstName, c.lastName].filter(Boolean).join(" ");
  lines.push(`FN:${vcEscape(fn)}`);
  lines.push(`N:${vcEscape(c.lastName ?? "")};${vcEscape(c.firstName)};;;`);

  if (c.phone) lines.push(`TEL;TYPE=CELL:${c.phone}`);
  if (c.email) lines.push(`EMAIL;TYPE=INTERNET:${vcEscape(c.email)}`);
  if (c.address) lines.push(`ADR;TYPE=HOME:;;${vcEscape(c.address)};;;;`);

  // vCard BDAY format: YYYYMMDD
  if (c.birthday) {
    const bday = c.birthday.replace(/-/g, "");
    lines.push(`BDAY:${bday}`);
  }

  lines.push("END:VCARD");
  return lines.join("\r\n");
}

const router = Router();

// GET /api/vcard/:token
router.get("/api/vcard/:token", (req: Request, res: Response) => {
  const entry = vcardTokens.get(req.params.token);

  if (!entry || entry.expiresAt < Date.now()) {
    res.status(404).send("Contact card not found or expired.");
    return;
  }

  const { contact } = entry;
  const slug = [contact.firstName, contact.lastName].filter(Boolean).join("-").toLowerCase().replace(/\s+/g, "-");
  const vcf = buildVcard(contact);

  res.setHeader("Content-Type", "text/vcard; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${slug}.vcf"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(vcf);
});

export default router;
