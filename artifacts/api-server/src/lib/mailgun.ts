/**
 * Mailgun email sender using the raw HTTP API.
 * No package needed — just fetch + Basic auth.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}) {
  const apiKey = process.env.MAILGUN_API_KEY;
  const domain = process.env.MAILGUN_DOMAIN;
  const from = process.env.MAILGUN_FROM_EMAIL;

  if (!apiKey || !domain || !from) {
    throw new Error("Mailgun env vars (MAILGUN_API_KEY, MAILGUN_DOMAIN, MAILGUN_FROM_EMAIL) are not set");
  }

  const body = new URLSearchParams();
  body.append("from", from);
  body.append("to", to);
  body.append("subject", subject);
  if (text) body.append("text", text);
  if (html) body.append("html", html);

  const credentials = Buffer.from(`api:${apiKey}`).toString("base64");

  const res = await fetch(`https://api.mailgun.net/v3/${domain}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Mailgun error ${res.status}: ${err}`);
  }

  return res.json();
}
