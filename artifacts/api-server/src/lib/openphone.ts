/**
 * OpenPhone SMS sender using the REST API.
 */
const OPENPHONE_BASE = "https://api.openphone.com/v1";

export async function sendSms({
  to,
  content,
}: {
  to: string;
  content: string;
}): Promise<void> {
  const apiKey = process.env.OPENPHONE_API_KEY;
  const from = process.env.ROMY_PHONE;

  if (!apiKey) throw new Error("OPENPHONE_API_KEY is not set");
  if (!from) throw new Error("ROMY_PHONE is not set");

  const res = await fetch(`${OPENPHONE_BASE}/messages`, {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ content, from, to: [to] }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenPhone error ${res.status}: ${err}`);
  }
}
