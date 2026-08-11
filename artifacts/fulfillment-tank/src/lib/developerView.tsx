/**
 * Developer View — global UI component inspector.
 *
 * Usage:
 *   1. Wrap the app tree with <DeveloperViewProvider>
 *   2. Add data-dev-id="Page.Section.Component" to meaningful elements
 *   3. Press Escape to toggle (or click the indicator in the top bar)
 *   4. Hover to see canonical component names; Alt+click to copy
 *
 * To gate on env/user role later, just check a flag before rendering
 * DeveloperViewProvider or before the useDeveloperView hook returns `enabled`.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";

// ── Context ────────────────────────────────────────────────────────────────────

interface DeveloperViewContextValue {
  enabled: boolean;
  toggle: () => void;
}

const DeveloperViewContext = createContext<DeveloperViewContextValue>({
  enabled: false,
  toggle: () => {},
});

export function useDeveloperView() {
  return useContext(DeveloperViewContext);
}

// ── DOM helpers ────────────────────────────────────────────────────────────────

/** Walk upward from el to find the nearest data-dev-id attribute. */
function findDevTarget(
  el: Element | null
): { devId: string; element: Element } | null {
  let current: Element | null = el;
  while (current && current !== document.documentElement) {
    const id = current.getAttribute("data-dev-id");
    if (id) return { devId: id, element: current };
    current = current.parentElement;
  }
  return null;
}

/** Return true if there is an open modal/dialog/dropdown that should own Escape. */
function hasOpenOverlay(): boolean {
  return !!(
    document.querySelector('[role="dialog"]') ||
    document.querySelector('[data-radix-dialog-content]') ||
    document.querySelector('[data-radix-dropdown-menu-content]') ||
    document.querySelector('[data-radix-popover-content]') ||
    document.querySelector('[data-state="open"][role="menu"]')
  );
}

// ── Overlay ────────────────────────────────────────────────────────────────────

interface HoveredTarget {
  devId: string;
  rect: DOMRect;
  tag: string;
}

function DevOverlay() {
  const { enabled } = useDeveloperView();
  const [hovered, setHovered] = useState<HoveredTarget | null>(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setHovered(null);
      return;
    }

    function onMove(e: MouseEvent) {
      setCursor({ x: e.clientX, y: e.clientY });
      const found = findDevTarget(e.target as Element);
      if (found) {
        setHovered({
          devId: found.devId,
          rect: found.element.getBoundingClientRect(),
          tag: found.element.tagName.toLowerCase(),
        });
      } else {
        setHovered(null);
      }
    }

    function onClick(e: MouseEvent) {
      if (!e.altKey) return;
      const found = findDevTarget(e.target as Element);
      if (!found) return;
      e.preventDefault();
      e.stopPropagation();
      navigator.clipboard.writeText(found.devId).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      });
    }

    document.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("click", onClick, true);
    };
  }, [enabled]);

  if (!enabled) return null;

  const tooltipLeft = Math.min(cursor.x + 14, window.innerWidth - 340);
  const tooltipTop =
    cursor.y + 80 > window.innerHeight ? cursor.y - 72 : cursor.y + 14;

  return createPortal(
    <>
      {/* ── DEV VIEW badge ── */}
      <div
        style={{
          position: "fixed",
          top: 6,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 100000,
          background: "rgba(239,68,68,0.92)",
          color: "white",
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.15em",
          padding: "2px 10px",
          borderRadius: 4,
          fontFamily: "monospace",
          pointerEvents: "none",
          boxShadow: "0 2px 12px rgba(239,68,68,0.4)",
        }}
      >
        DEV VIEW
      </div>

      {/* ── Highlight box ── */}
      {hovered && (
        <div
          style={{
            position: "fixed",
            top: hovered.rect.top - 1,
            left: hovered.rect.left - 1,
            width: hovered.rect.width + 2,
            height: hovered.rect.height + 2,
            border: "2px solid #8b5cf6",
            borderRadius: 5,
            pointerEvents: "none",
            zIndex: 99998,
            boxShadow:
              "0 0 0 1px rgba(139,92,246,0.15) inset, 0 0 16px rgba(139,92,246,0.15)",
            background: "rgba(139,92,246,0.04)",
          }}
        />
      )}

      {/* ── Tooltip ── */}
      {hovered && (
        <div
          style={{
            position: "fixed",
            left: tooltipLeft,
            top: tooltipTop,
            zIndex: 99999,
            pointerEvents: "none",
            background: "rgba(9,13,24,0.97)",
            border: "1px solid rgba(139,92,246,0.45)",
            borderRadius: 8,
            padding: "7px 11px",
            backdropFilter: "blur(12px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
            maxWidth: 340,
          }}
        >
          <div
            style={{
              fontFamily: "monospace",
              fontSize: 12,
              color: "#c4b5fd",
              fontWeight: 600,
              lineHeight: 1.4,
              wordBreak: "break-all",
            }}
          >
            {hovered.devId}
          </div>
          <div
            style={{
              fontFamily: "monospace",
              fontSize: 10,
              color: "#4b5563",
              marginTop: 3,
            }}
          >
            {hovered.tag} &nbsp;·&nbsp; alt+click to copy
          </div>
        </div>
      )}

      {/* ── Copy confirmation ── */}
      {copied && (
        <div
          style={{
            position: "fixed",
            bottom: 28,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 100001,
            background: "#10b981",
            color: "white",
            fontSize: 12,
            fontWeight: 600,
            padding: "6px 18px",
            borderRadius: 20,
            pointerEvents: "none",
            fontFamily: "monospace",
            boxShadow: "0 4px 20px rgba(16,185,129,0.4)",
          }}
        >
          ✓ Copied component name
        </div>
      )}
    </>,
    document.body
  );
}

// ── Provider ───────────────────────────────────────────────────────────────────

export function DeveloperViewProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [enabled, setEnabled] = useState(false);
  const toggle = useCallback(() => setEnabled((v) => !v), []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Don't intercept while typing
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      // Don't intercept while a modal/dialog/menu is open — let that handle it first
      if (hasOpenOverlay()) return;
      toggle();
    }
    // Bubble phase — lets inner elements handle Escape first
    window.addEventListener("keydown", onKeyDown, false);
    return () => window.removeEventListener("keydown", onKeyDown, false);
  }, [toggle]);

  return (
    <DeveloperViewContext.Provider value={{ enabled, toggle }}>
      {children}
      <DevOverlay />
    </DeveloperViewContext.Provider>
  );
}

// ── DevViewToggle button (for nav bar) ─────────────────────────────────────────

export function DevViewToggle() {
  const { enabled, toggle } = useDeveloperView();
  return (
    <button
      onClick={toggle}
      title={enabled ? "Developer View ON — press Escape or click to disable" : "Enable Developer View (Escape)"}
      style={{ fontFamily: "monospace" }}
      className={`text-[10px] font-bold tracking-widest px-2 py-0.5 rounded transition-all border ${
        enabled
          ? "bg-red-500/20 text-red-400 border-red-500/40 hover:bg-red-500/30"
          : "text-gray-600 border-white/8 hover:text-gray-400 hover:border-white/20 bg-transparent"
      }`}
      data-dev-id="Nav.TopBar.DevViewToggle"
    >
      DEV
    </button>
  );
}
