/**
 * OpenPhone SMS sender using the REST API.
 */
const OPENPHONE_BASE = "https://api.openphone.com/v1";

async function opPost(endpoint: string, body: Record<string, unknown>): Promise<void> {
  const apiKey = process.env.OPENPHONE_API_KEY;
  const from = process.env.ROMY_PHONE;
  if (!apiKey) throw new Error("OPENPHONE_API_KEY is not set");
  if (!from) throw new Error("ROMY_PHONE is not set");

  const res = await fetch(`${OPENPHONE_BASE}${endpoint}`, {
    method: "POST",
    headers: { Authorization: apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ from, ...body }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenPhone error ${res.status}: ${err}`);
  }
}

/** Send an SMS to a single recipient. */
export async function sendSms({ to, content }: { to: string; content: string }): Promise<void> {
  await opPost("/messages", { content, to: [to] });
}

/**
 * Send an MMS/SMS to a group of recipients.
 * OpenPhone creates a shared group thread when `to` has multiple numbers.
 */
export async function sendGroupSms({ to, content }: { to: string[]; content: string }): Promise<void> {
  await opPost("/messages", { content, to });
}
