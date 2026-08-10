/**
 * Romy real-time event bus (Server-Sent Events)
 *
 * The webhook emits events here; the /api/romy/events SSE route
 * streams them to all connected browser clients.
 */
import type { Response } from "express";

export type RomyEvent =
  | { type: "incoming"; body: string; from: string }
  | { type: "thinking" }
  | { type: "done"; reply: string };

const clients = new Set<Response>();

export function addSseClient(res: Response) {
  clients.add(res);
}

export function removeSseClient(res: Response) {
  clients.delete(res);
}

export function emitRomyEvent(event: RomyEvent) {
  const data = JSON.stringify(event);
  for (const client of clients) {
    try {
      client.write(`data: ${data}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
}
