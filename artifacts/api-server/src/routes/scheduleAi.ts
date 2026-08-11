/**
 * POST /api/ai/schedule-suggest
 *
 * Analyzes a reminder description + proposed time and decides whether
 * to ask a clarifying scheduling question (e.g. "is that the flight
 * time or when you need to leave?").
 *
 * Step 1 — initial analysis:
 *   { description, proposedTime, proposedDate? }
 *   → { shouldAsk: true, question: string }   (needs clarification)
 *   → { shouldAsk: false }                     (time looks right as-is)
 *
 * Step 2 — resolve after user answers:
 *   { description, proposedTime, proposedDate?, question, answer }
 *   → { adjustedTime: string, explanation: string }   (suggested better time)
 *   → { adjustedTime: null, explanation: string }     (keep original)
 */

import { Router } from "express";
import type { Request, Response } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

const SYSTEM_PROMPT = `You are a smart scheduling assistant embedded in a household management app. Your job is to help users set the RIGHT reminder time for time-sensitive tasks.

When a user creates a reminder like "Take Zack to airport at 12pm", the 12pm might be the flight time (event time), not when they need to act (action time). You need to figure out which it is.

You respond in JSON only. No extra text.`;

const ANALYZE_PROMPT = (description: string, proposedTime: string, proposedDate?: string) => `
A user is creating a reminder with this description: "${description}"
Proposed reminder time: ${proposedTime}${proposedDate ? ` on ${proposedDate}` : ""}

Analyze whether this time is likely ambiguous — i.e., whether the stated time is an EVENT time (flight departs, appointment starts) rather than when the user actually needs to act/leave.

Tasks involving travel, appointments, events, pickups/dropoffs, performances, or reservations are often ambiguous.
Simple action reminders ("call mom", "take pill", "pay bill") are NOT ambiguous.

Respond with JSON:
- If clarification is needed: { "shouldAsk": true, "question": "<one short specific question>" }
- If the time looks correct as-is: { "shouldAsk": false }

The question should be specific to the task. Examples:
- "Is 12pm when the flight departs, or when you need to leave for the airport?"
- "Is the appointment at 3pm, or do you need to be there by 3pm? How far away is it?"
- "Does the concert start at 8pm, or is that when you want to head out?"
`;

const RESOLVE_PROMPT = (description: string, proposedTime: string, question: string, answer: string, proposedDate?: string) => `
A user is setting a reminder: "${description}"
Originally proposed time: ${proposedTime}${proposedDate ? ` on ${proposedDate}` : ""}
You asked: "${question}"
They answered: "${answer}"

Based on their answer, determine the ideal reminder time (when they should actually be alerted to take action — NOT the event time).

Respond with JSON:
- If you can determine a better time: { "adjustedTime": "HH:MM" (24h format), "adjustedDate": "YYYY-MM-DD or null if same day", "explanation": "<one sentence confirming what you set and why>" }
- If the original time is correct or unclear: { "adjustedTime": null, "explanation": "<one sentence>" }

Be practical — build in reasonable lead time. For airport pickups: 15-30 min before leaving. For appointments: suggest leaving time based on typical travel. If they said "I need to leave at 10am", use 10:00 as adjustedTime.
`;

router.post("/ai/schedule-suggest", async (req: Request, res: Response) => {
  const { description, proposedTime, proposedDate, question, answer } = req.body ?? {};

  if (!description?.trim() || !proposedTime?.trim()) {
    res.status(400).json({ error: "description and proposedTime are required" });
    return;
  }

  try {
    // Step 2: resolve after user answered a question
    if (question && answer) {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        max_completion_tokens: 256,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: RESOLVE_PROMPT(description, proposedTime, question, answer, proposedDate) },
        ],
      });
      const raw = completion.choices[0]?.message?.content ?? "{}";
      const result = JSON.parse(raw);
      res.json(result);
      return;
    }

    // Step 1: initial analysis
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 256,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: ANALYZE_PROMPT(description, proposedTime, proposedDate) },
      ],
    });
    const raw = completion.choices[0]?.message?.content ?? "{}";
    const result = JSON.parse(raw);
    res.json(result);
  } catch (err: any) {
    console.error("[schedule-ai] error:", err.message);
    res.status(500).json({ error: "AI unavailable" });
  }
});

export { router as scheduleAiRouter };
