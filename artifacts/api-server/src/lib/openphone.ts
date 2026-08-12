/**
 * OpenPhone SMS sender using the REST API.
 *
 * NOTE: Outgoing SMS is currently DISABLED. sendSms / sendGroupSms are no-ops.
 * To re-enable, restore the opPost implementation and wire it back in.
 */

/** Send an SMS to a single recipient. (Currently disabled — no-op) */
export async function sendSms({ to, content }: { to: string; content: string }): Promise<void> {
  console.log(`[openphone] SMS suppressed → ${to}: ${content.slice(0, 80)}`);
}

/**
 * Send an MMS/SMS to a group of recipients. (Currently disabled — no-op)
 */
export async function sendGroupSms({ to, content }: { to: string[]; content: string }): Promise<void> {
  console.log(`[openphone] Group SMS suppressed → ${to.join(", ")}: ${content.slice(0, 80)}`);
}
