import { useState, useEffect } from "react";

const BASE = import.meta.env.BASE_URL;

interface BrainDoc {
  filename: string;
  title: string;
  description: string;
  icon: string;
  content: string;
}

export function RomyBrain() {
  const [docs, setDocs] = useState<BrainDoc[]>([]);
  const [selected, setSelected] = useState<BrainDoc | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${BASE}api/romy/brain`, { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        setDocs(d.docs ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function openDoc(doc: BrainDoc) {
    setSelected(doc);
    setEditing(false);
    setDraft(doc.content);
    setSaved(false);
  }

  function startEdit() {
    setDraft(selected!.content);
    setEditing(true);
    setSaved(false);
  }

  async function saveEdit() {
    if (!selected) return;
    setSaving(true);
    try {
      await fetch(`${BASE}api/romy/brain/${selected.filename}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const updated = { ...selected, content: draft };
      setDocs(prev => prev.map(d => d.filename === selected.filename ? updated : d));
      setSelected(updated);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-5 border-b border-white/8">
        <div className="flex items-center gap-2.5">
          <span className="text-lg">🧠</span>
          <div>
            <p className="text-sm font-semibold text-white">Romy's Brain</p>
            <p className="text-xs text-gray-500 mt-0.5">Instructions that control how Romy thinks and responds</p>
          </div>
        </div>
      </div>

      <div className="flex min-h-[320px]">
        {/* File list */}
        <div className="w-52 shrink-0 border-r border-white/8 py-3">
          {loading ? (
            <div className="px-4 py-3 text-xs text-gray-600">Loading…</div>
          ) : (
            docs.map(doc => (
              <button
                key={doc.filename}
                onClick={() => openDoc(doc)}
                className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-all ${
                  selected?.filename === doc.filename
                    ? "bg-violet-600/15 border-r-2 border-violet-500"
                    : "hover:bg-white/4 border-r-2 border-transparent"
                }`}
              >
                <span className="text-base mt-0.5 shrink-0">{doc.icon}</span>
                <div className="min-w-0">
                  <p className={`text-xs font-medium leading-tight ${selected?.filename === doc.filename ? "text-violet-300" : "text-gray-300"}`}>
                    {doc.title}
                  </p>
                  <p className="text-[10px] text-gray-600 leading-tight mt-0.5 line-clamp-2">{doc.description}</p>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Content pane */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-xs text-gray-600">Select an instruction file to view it</p>
            </div>
          ) : (
            <>
              {/* Pane header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-white/8 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm">{selected.icon}</span>
                  <p className="text-xs font-semibold text-white">{selected.title}</p>
                  <span className="text-[10px] text-gray-600 font-mono">{selected.filename}</span>
                </div>
                <div className="flex items-center gap-2">
                  {saved && <span className="text-xs text-green-400">Saved ✓</span>}
                  {editing ? (
                    <>
                      <button
                        onClick={() => setEditing(false)}
                        className="text-xs text-gray-500 hover:text-gray-300 px-3 py-1.5 rounded-lg border border-white/8 hover:border-white/20 transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={saveEdit}
                        disabled={saving}
                        className="text-xs text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50 px-3 py-1.5 rounded-lg transition-all"
                      >
                        {saving ? "Saving…" : "Save"}
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={startEdit}
                      className="text-xs text-gray-400 hover:text-white px-3 py-1.5 rounded-lg border border-white/8 hover:border-white/20 transition-all"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>

              {/* Content */}
              {editing ? (
                <textarea
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  className="flex-1 bg-transparent text-gray-300 text-xs font-mono leading-relaxed px-5 py-4 resize-none focus:outline-none"
                  spellCheck={false}
                />
              ) : (
                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <MarkdownView content={selected.content} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Lightweight markdown renderer ─────────────────────────────────────────────
function MarkdownView({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let tableRows: string[][] = [];
  let tableHeaders: string[] = [];
  let inTable = false;

  function flushTable(key: string) {
    if (tableHeaders.length === 0 && tableRows.length === 0) return;
    elements.push(
      <div key={key} className="overflow-x-auto my-3">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr>
              {tableHeaders.map((h, i) => (
                <th key={i} className="text-left text-gray-400 font-semibold border-b border-white/10 pb-1.5 pr-4">{h.trim()}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td key={ci} className="text-gray-300 py-1.5 pr-4 border-b border-white/5 align-top">{cell.trim()}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableHeaders = [];
    tableRows = [];
    inTable = false;
  }

  lines.forEach((line, i) => {
    const key = `line-${i}`;

    // Table detection
    if (line.trim().startsWith("|")) {
      const cells = line.split("|").slice(1, -1);
      if (!inTable) {
        // First row = headers
        tableHeaders = cells;
        inTable = true;
      } else if (cells.every(c => /^[-: ]+$/.test(c))) {
        // Separator row — skip
      } else {
        tableRows.push(cells);
      }
      return;
    } else if (inTable) {
      flushTable(`table-${i}`);
    }

    if (line.startsWith("# ")) {
      elements.push(<h1 key={key} className="text-sm font-bold text-white mt-4 mb-2 first:mt-0">{line.slice(2)}</h1>);
    } else if (line.startsWith("## ")) {
      elements.push(<h2 key={key} className="text-xs font-semibold text-violet-300 uppercase tracking-wider mt-4 mb-1.5">{line.slice(3)}</h2>);
    } else if (line.startsWith("### ")) {
      elements.push(<h3 key={key} className="text-xs font-semibold text-gray-200 mt-3 mb-1">{line.slice(4)}</h3>);
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      const text = line.slice(2);
      elements.push(
        <div key={key} className="flex gap-2 text-xs text-gray-400 leading-relaxed my-0.5 ml-2">
          <span className="text-gray-600 shrink-0 mt-0.5">·</span>
          <span dangerouslySetInnerHTML={{ __html: inlineMarkdown(text) }} />
        </div>
      );
    } else if (line.startsWith("---")) {
      elements.push(<hr key={key} className="border-white/8 my-3" />);
    } else if (line.trim() === "") {
      elements.push(<div key={key} className="h-1" />);
    } else {
      elements.push(
        <p key={key} className="text-xs text-gray-400 leading-relaxed"
          dangerouslySetInnerHTML={{ __html: inlineMarkdown(line) }} />
      );
    }
  });

  if (inTable) flushTable("table-end");

  return <div className="space-y-0.5">{elements}</div>;
}

function inlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong class="text-gray-200 font-semibold">$1</strong>')
    .replace(/`(.+?)`/g, '<code class="bg-white/8 text-violet-300 rounded px-1 text-[10px] font-mono">$1</code>')
    .replace(/→/g, '<span class="text-gray-500">→</span>');
}
