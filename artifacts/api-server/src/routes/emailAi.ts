import { Router, type IRouter } from "express";
import { db, emailAiSettingsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

const USER_ID = "shared";

router.get("/email-ai/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const [row] = await db.select().from(emailAiSettingsTable).where(eq(emailAiSettingsTable.userId, USER_ID));
  res.json({ prompt: row?.prompt ?? "" });
});

router.put("/email-ai/settings", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { prompt } = req.body;
  if (typeof prompt !== "string") { res.status(400).json({ error: "prompt required" }); return; }
  const [existing] = await db.select().from(emailAiSettingsTable).where(eq(emailAiSettingsTable.userId, USER_ID));
  if (existing) {
    await db.update(emailAiSettingsTable)
      .set({ prompt, updatedAt: Date.now() })
      .where(eq(emailAiSettingsTable.id, existing.id));
  } else {
    await db.insert(emailAiSettingsTable).values({ id: `settings-${USER_ID}`, userId: USER_ID, prompt, updatedAt: Date.now() });
  }
  res.json({ success: true });
});

router.post("/email-ai/generate", async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { topic } = req.body;
  if (!topic) { res.status(400).json({ error: "topic required" }); return; }

  const [row] = await db.select().from(emailAiSettingsTable).where(eq(emailAiSettingsTable.userId, USER_ID));
  const systemPrompt = row?.prompt?.trim() || "You are an assistant helping write professional, engaging emails.";

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) { res.status(500).json({ error: "API key not configured" }); return; }

  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "grok-3-latest",
      messages: [
        { role: "system", content: systemPrompt + "\n\nYour task: Generate ONLY the first three sentences of an email body. Do not include a subject line, greeting, or sign-off. Just the first three sentences of the email body text, nothing else." },
        { role: "user", content: topic },
      ],
      max_tokens: 300,
      temperature: 0.8,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    res.status(502).json({ error: "AI request failed", detail: err });
    return;
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  res.json({ text });
});

export default router;
