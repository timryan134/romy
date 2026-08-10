/**
 * GET  /api/romy/brain          — list all instruction files + contents
 * PUT  /api/romy/brain/:file    — update a file's content
 */
import { Router, type Request, type Response } from "express";
import fs from "node:fs/promises";
import path from "node:path";

const router = Router();

// romy-brain/ lives two dirs up from src/routes/ → project root
const BRAIN_DIR = path.resolve(__dirname, "../../romy-brain");

const FILE_META: Record<string, { title: string; description: string; icon: string }> = {
  "receiving-texts.md": {
    title: "Receiving Texts",
    description: "How Romy interprets and responds to incoming SMS",
    icon: "💬",
  },
  "reminders.md": {
    title: "Handling Reminders",
    description: "Creating, editing, and deleting reminders via text",
    icon: "🔔",
  },
  "time-handling.md": {
    title: "Time Handling",
    description: "Timezone conversion, UTC, and past-time guard",
    icon: "🕐",
  },
  "formatting.md": {
    title: "Description Formatting",
    description: "How reminder descriptions are cleaned up before saving",
    icon: "✏️",
  },
};

// ── GET /api/romy/brain ───────────────────────────────────────────────────────
router.get("/romy/brain", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  try {
    const files = await fs.readdir(BRAIN_DIR);
    const mdFiles = files.filter(f => f.endsWith(".md")).sort();

    const docs = await Promise.all(
      mdFiles.map(async (filename) => {
        const content = await fs.readFile(path.join(BRAIN_DIR, filename), "utf-8");
        const meta = FILE_META[filename] ?? {
          title: filename.replace(/\.md$/, "").replace(/-/g, " "),
          description: "",
          icon: "📄",
        };
        return { filename, ...meta, content };
      })
    );

    res.json({ docs });
  } catch (err) {
    console.error("[romy-brain] read error:", err);
    res.status(500).json({ error: "Failed to read brain files" });
  }
});

// ── PUT /api/romy/brain/:file ─────────────────────────────────────────────────
router.put("/romy/brain/:file", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Unauthorized" }); return; }

  const filename = req.params.file;

  // Safety: only allow .md files, no path traversal
  if (!filename.endsWith(".md") || filename.includes("/") || filename.includes("..")) {
    res.status(400).json({ error: "Invalid filename" }); return;
  }

  const { content } = req.body ?? {};
  if (typeof content !== "string") {
    res.status(400).json({ error: "content is required" }); return;
  }

  try {
    await fs.writeFile(path.join(BRAIN_DIR, filename), content, "utf-8");
    res.json({ ok: true });
  } catch (err) {
    console.error("[romy-brain] write error:", err);
    res.status(500).json({ error: "Failed to save file" });
  }
});

export default router;
