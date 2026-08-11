import path from "path";
import { fileURLToPath } from "url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import app from "./app";
import { logger } from "./lib/logger";
import { validateConfig } from "./lib/config";
import { db } from "@workspace/db";
import { startEmailScheduler } from "./services/emailScheduler";
import { startReminderScheduler } from "./services/reminderScheduler";
import { startReportScheduler } from "./services/reportScheduler";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// ── Validate environment configuration ───────────────────────────────────────
validateConfig();

// ── Run pending DB migrations at startup ──────────────────────────────────────
// Resolve the migrations folder relative to the compiled bundle file
// (artifacts/api-server/dist/index.mjs → workspace root → lib/db/drizzle).
// This is CWD-independent: it always resolves correctly regardless of how pnpm
// or the OS launches the process.
const bundleDir = path.dirname(fileURLToPath(import.meta.url));
// bundleDir = <workspace>/artifacts/api-server/dist
// ../../../ → <workspace>
const migrationsFolder = path.resolve(bundleDir, "../../../lib/db/drizzle");

// Migration failures abort startup — the app should not run against a broken schema.
await migrate(db, { migrationsFolder });
logger.info("DB migrations applied");

// ── Start background services ─────────────────────────────────────────────────
startEmailScheduler();
startReminderScheduler();
startReportScheduler();

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
