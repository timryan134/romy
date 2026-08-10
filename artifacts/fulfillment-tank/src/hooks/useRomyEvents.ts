/**
 * useRomyEvents — connects to /api/romy/events (SSE) and exposes
 * real-time Romy state to the UI.
 */
import { useEffect, useState, useRef, useCallback } from "react";

export type RomyStatus = "idle" | "thinking";

export interface RomyEvent {
  type: "incoming" | "thinking" | "done";
  body?: string;
  from?: string;
  reply?: string;
}

interface UseRomyEventsOptions {
  onIncoming?: (body: string) => void;
  onDone?: (reply: string) => void;
}

export function useRomyEvents({ onIncoming, onDone }: UseRomyEventsOptions = {}) {
  const [status, setStatus] = useState<RomyStatus>("idle");

  // Keep callbacks stable via refs so the SSE connection doesn't need to restart
  const onIncomingRef = useRef(onIncoming);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onIncomingRef.current = onIncoming; }, [onIncoming]);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  const setStatusRef = useRef(setStatus);

  const handleMessage = useCallback((e: MessageEvent) => {
    try {
      const event: RomyEvent = JSON.parse(e.data);
      if (event.type === "incoming") {
        onIncomingRef.current?.(event.body ?? "");
      } else if (event.type === "thinking") {
        setStatusRef.current("thinking");
      } else if (event.type === "done") {
        setStatusRef.current("idle");
        onDoneRef.current?.(event.reply ?? "");
      }
    } catch {
      // ignore malformed frames
    }
  }, []);

  useEffect(() => {
    const base = import.meta.env.BASE_URL ?? "/";
    const url = `${base.replace(/\/$/, "")}/api/romy/events`;

    const es = new EventSource(url, { withCredentials: true });
    es.onmessage = handleMessage;
    es.onerror = () => setStatusRef.current("idle");

    return () => es.close();
  }, [handleMessage]);

  return { status };
}
