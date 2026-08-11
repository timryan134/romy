import { Router, type IRouter } from "express";
import { db, emailAiSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logAiCost } from "../lib/costTracking";

const router: IRouter = Router();

const USER_ID = "shared";

function parsePrompts(raw: string): string[] {
  try { return JSON.parse(raw) ?? []; } catch { return []; }
}

router.get("/email-ai/settings", async (req, res) => {
  const [row] = await db.select().from(emailAiSettingsTable).where(eq(emailAiSettingsTable.userId, USER_ID));
  res.json({ prompts: parsePrompts(row?.prompts ?? "[]") });
});

router.put("/email-ai/settings", async (req, res) => {
  const { prompts } = req.body;
  if (!Array.isArray(prompts)) { res.status(400).json({ error: "prompts array required" }); return; }
  const promptsJson = JSON.stringify(prompts.filter((p: unknown) => typeof p === "string" && p.trim()));
  const [existing] = await db.select().from(emailAiSettingsTable).where(eq(emailAiSettingsTable.userId, USER_ID));
  if (existing) {
    await db.update(emailAiSettingsTable)
      .set({ prompts: promptsJson, updatedAt: Date.now() })
      .where(eq(emailAiSettingsTable.id, existing.id));
  } else {
    await db.insert(emailAiSettingsTable).values({ id: `settings-${USER_ID}`, userId: USER_ID, prompt: "", prompts: promptsJson, updatedAt: Date.now() });
  }
  res.json({ success: true });
});

router.post("/email-ai/generate", async (req, res) => {

  const { selectedPrompt } = req.body;
  if (!selectedPrompt || typeof selectedPrompt !== "string" || !selectedPrompt.trim()) {
    res.status(400).json({ error: "No prompt selected." });
    return;
  }

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) { res.status(500).json({ error: "API key not configured" }); return; }

  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "grok-3-latest",
      messages: [
        {
          role: "system",
          content: "You are an expert email writing assistant. Generate ONLY the first three sentences of an email body — no subject line, no greeting, no sign-off. Just the opening three sentences, nothing else.",
        },
        { role: "user", content: selectedPrompt.trim() },
      ],
      max_tokens: 300,
      temperature: 0.9,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    res.status(502).json({ error: "AI request failed", detail: err });
    return;
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";

  // Log AI cost using actual token usage from response
  if (data.usage && req.householdId) {
    logAiCost(req.householdId, "ai_email", data.usage.prompt_tokens ?? 0, data.usage.completion_tokens ?? 0).catch(() => {});
  }

  res.json({ text });
});

export default router;
