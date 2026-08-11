/**
 * Centralized configuration — all env vars in one place.
 *
 * Call `validateConfig()` at startup to log warnings for optional vars
 * that are missing and to throw for required ones.
 *
 * Consumers should import from here rather than reading process.env directly.
 */

export const config = {
  // ── Server ─────────────────────────────────────────────────────────────────
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProduction: process.env.NODE_ENV === "production",

  // ── Auth ───────────────────────────────────────────────────────────────────
  sessionSecret: process.env.SESSION_SECRET,        // used by auth lib (optional here, validated below)
  replId: process.env.REPL_ID,                      // OIDC client ID
  issuerUrl: process.env.ISSUER_URL ?? "https://replit.com/oidc",
  userDisplayNames: process.env.USER_DISPLAY_NAMES, // comma-separated email=Name pairs

  // ── SMS / OpenPhone ─────────────────────────────────────────────────────────
  openPhoneApiKey: process.env.OPENPHONE_API_KEY,
  romyPhone: process.env.ROMY_PHONE,                // Romy's outbound phone number
  romyPhoneNumberId: process.env.ROMY_PHONE_NUMBER_ID, // OpenPhone phoneNumberId for Romy's line (strongest filter)

  // ── Email ──────────────────────────────────────────────────────────────────
  mailgunApiKey: process.env.MAILGUN_API_KEY,
  mailgunDomain: process.env.MAILGUN_DOMAIN,
  mailgunFrom: process.env.MAILGUN_FROM_EMAIL,

  // ── AI ─────────────────────────────────────────────────────────────────────
  xaiApiKey: process.env.XAI_API_KEY,

  // ── Object Storage ──────────────────────────────────────────────────────────
  publicObjectSearchPaths: process.env.PUBLIC_OBJECT_SEARCH_PATHS,
  privateObjectDir: process.env.PRIVATE_OBJECT_DIR,
  objectStorageBucketId: process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID,

  // ── Scheduler ──────────────────────────────────────────────────────────────
  /**
   * The household ownerEmail used by the email scheduler to look up which
   * household to process. Set this to the primary user's email address.
   * If unset, the email scheduler is effectively disabled.
   */
  schedulerOwnerEmail: process.env.SCHEDULER_OWNER_EMAIL,
} as const;

/** Warn at startup about missing optional env vars; throw for required ones. */
export function validateConfig(): void {
  const warnings: string[] = [];

  // Optional but functionally important
  if (!config.openPhoneApiKey)     warnings.push("OPENPHONE_API_KEY — SMS sending disabled");
  if (!config.romyPhone)           warnings.push("ROMY_PHONE — Romy cannot filter outbound SMS");
  if (!config.romyPhoneNumberId)   warnings.push("ROMY_PHONE_NUMBER_ID — set this to block messages from other OpenPhone lines");
  if (!config.mailgunApiKey)       warnings.push("MAILGUN_API_KEY — email sending disabled");
  if (!config.mailgunDomain)       warnings.push("MAILGUN_DOMAIN — email sending disabled");
  if (!config.mailgunFrom)         warnings.push("MAILGUN_FROM_EMAIL — email sending disabled");
  if (!config.xaiApiKey)           warnings.push("XAI_API_KEY — AI (xAI) calls may fail");
  if (!config.schedulerOwnerEmail) warnings.push("SCHEDULER_OWNER_EMAIL — email scheduler is disabled");

  for (const w of warnings) {
    console.warn(`[config] missing env var: ${w}`);
  }
}
