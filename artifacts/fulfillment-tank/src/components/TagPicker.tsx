import { useState, useEffect, useRef } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ReportTag {
  id: number;
  title: string;
  tag: string;
}

// ── Tag chip display (read-only) ──────────────────────────────────────────────

export function TagChips({ tags, className = "" }: { tags: string | null | undefined; className?: string }) {
  if (!tags) return null;
  const list = tags.split(",").map(t => t.trim()).filter(Boolean);
  if (!list.length) return null;
  return (
    <div className={`flex flex-wrap gap-1 ${className}`}>
      {list.map(tag => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/25"
        >
          <span className="opacity-60">#</span>{tag}
        </span>
      ))}
    </div>
  );
}

// ── Tag picker (editable) ─────────────────────────────────────────────────────

interface TagPickerProps {
  BASE: string;
  value: string[];          // currently selected tag slugs
  onChange: (tags: string[]) => void;
}

export function TagPicker({ BASE, value, onChange }: TagPickerProps) {
  const [allTags, setAllTags]   = useState<ReportTag[]>([]);
  const [open, setOpen]         = useState(false);
  const [loading, setLoading]   = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Load once on first open
  useEffect(() => {
    if (!open || allTags.length > 0) return;
    setLoading(true);
    fetch(`${BASE}api/report-tags`, { credentials: "include" })
      .then(r => r.json())
      .then(d => setAllTags(d.tags ?? []))
      .finally(() => setLoading(false));
  }, [open, BASE, allTags.length]);

  // Close on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  function toggle(tag: string) {
    onChange(value.includes(tag) ? value.filter(t => t !== tag) : [...value, tag]);
  }

  return (
    <div ref={ref} className="relative">
      <label className="block text-xs font-semibold text-gray-400 mb-1.5">Report tags</label>

      {/* Selected chips + open button */}
      <div
        onClick={() => setOpen(o => !o)}
        className="min-h-[38px] w-full flex flex-wrap gap-1.5 items-center px-3 py-2 bg-white/5 border border-white/10 rounded-xl cursor-pointer hover:border-white/20 transition-colors"
      >
        {value.length === 0 && (
          <span className="text-xs text-gray-600">Attach to a report…</span>
        )}
        {value.map(tag => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/25"
          >
            <span className="opacity-60">#</span>{tag}
            <button
              onClick={e => { e.stopPropagation(); toggle(tag); }}
              className="ml-0.5 hover:text-white transition-colors"
            >×</button>
          </span>
        ))}
        <svg className={`w-3 h-3 text-gray-600 ml-auto shrink-0 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-[#1a2035] border border-white/12 rounded-xl shadow-2xl shadow-black/50 overflow-hidden">
          {loading && <p className="text-xs text-gray-500 text-center py-3">Loading…</p>}
          {!loading && allTags.length === 0 && (
            <div className="px-3.5 py-3 text-center">
              <p className="text-xs text-gray-500">No report tags yet.</p>
              <p className="text-[10px] text-gray-600 mt-0.5">Create a report with a tag first.</p>
            </div>
          )}
          {!loading && allTags.map(rt => {
            const on = value.includes(rt.tag!);
            return (
              <button
                key={rt.id}
                onClick={() => toggle(rt.tag!)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-white/5 transition-colors ${on ? "bg-violet-600/10" : ""}`}
              >
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${on ? "bg-violet-500/20 text-violet-300 border-violet-500/30" : "bg-white/5 text-gray-500 border-white/10"}`}>
                  #{rt.tag}
                </span>
                <span className="text-xs text-gray-400 truncate">{rt.title}</span>
                {on && (
                  <svg className="w-3.5 h-3.5 text-violet-400 ml-auto shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
