import { useState, useEffect, useRef } from "react";

type Memory = {
  id: number;
  householdId: number;
  contactId: number | null;
  label: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
};

const inp =
  "bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors w-full";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Inline editable memory card ───────────────────────────────────────────────
function MemoryCard({
  memory,
  onSaved,
  onDeleted,
  BASE,
}: {
  memory: Memory;
  onSaved: (m: Memory) => void;
  onDeleted: (id: number) => void;
  BASE: string;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(memory.label ?? "");
  const [content, setContent] = useState(memory.content);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!content.trim()) return;
    setSaving(true);
    const res = await fetch(`${BASE}api/memories/${memory.id}`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: label.trim() || null, content: content.trim() }),
    });
    const data = await res.json();
    setSaving(false);
    if (data.memory) { onSaved(data.memory); setEditing(false); }
  }

  async function del() {
    await fetch(`${BASE}api/memories/${memory.id}`, { method: "DELETE", credentials: "include" });
    onDeleted(memory.id);
  }

  if (editing) {
    return (
      <div className="rounded-xl border border-violet-500/30 bg-violet-600/5 p-4 flex flex-col gap-2">
        <input
          className={inp}
          placeholder="Label (optional)"
          value={label}
          onChange={e => setLabel(e.target.value)}
        />
        <textarea
          className={`${inp} resize-none`}
          rows={3}
          placeholder="What should Romy remember?"
          value={content}
          onChange={e => setContent(e.target.value)}
        />
        <div className="flex gap-2 mt-1">
          <button
            onClick={save}
            disabled={saving || !content.trim()}
            className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-all disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            onClick={() => { setEditing(false); setLabel(memory.label ?? ""); setContent(memory.content); }}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 text-xs font-medium transition-all"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group rounded-xl border border-white/8 bg-white/3 hover:bg-white/5 hover:border-white/15 p-4 transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          {memory.label && (
            <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-1">{memory.label}</p>
          )}
          <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">{memory.content}</p>
          <p className="text-xs text-gray-600 mt-2">{timeAgo(memory.createdAt)}</p>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            onClick={() => setEditing(true)}
            title="Edit"
            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-white/8 transition-all"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </button>
          <button
            onClick={del}
            title="Delete"
            className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// ── AddForm ───────────────────────────────────────────────────────────────────
function AddForm({
  contactId,
  BASE,
  onAdded,
  onCancel,
}: {
  contactId?: number | null;
  BASE: string;
  onAdded: (m: Memory) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { contentRef.current?.focus(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    const res = await fetch(`${BASE}api/memories`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId: contactId ?? null,
        label: label.trim() || null,
        content: content.trim(),
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (data.memory) {
      onAdded(data.memory);
      setLabel("");
      setContent("");
    }
  }

  return (
    <form onSubmit={save} className="rounded-xl border border-violet-500/30 bg-violet-600/5 p-4 flex flex-col gap-2">
      <input
        className={inp}
        placeholder={'Label (optional, e.g. "Doctor", "Password", "Preference")'}
        value={label}
        onChange={e => setLabel(e.target.value)}
      />
      <textarea
        ref={contentRef}
        className={`${inp} resize-none`}
        rows={3}
        placeholder="What should Romy remember?"
        value={content}
        onChange={e => setContent(e.target.value)}
        required
      />
      <div className="flex gap-2 mt-1">
        <button
          type="submit"
          disabled={saving || !content.trim()}
          className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-all disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 text-xs font-medium transition-all"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

// ── RememberTab ───────────────────────────────────────────────────────────────
export default function RememberTab({
  contactId,
  BASE,
}: {
  contactId?: number | null;
  BASE: string;
}) {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const url = contactId != null
    ? `${BASE}api/memories?contactId=${contactId}`
    : `${BASE}api/memories`;

  useEffect(() => {
    setLoading(true);
    fetch(url, { credentials: "include" })
      .then(r => r.json())
      .then(d => setMemories(d.memories ?? []))
      .finally(() => setLoading(false));
  }, [url]);

  const scope = contactId != null ? "this person" : "the household";

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-base font-semibold text-white">Remember</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Things Romy should know about {scope}. Ask her anything later via text.
          </p>
        </div>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 text-xs font-medium border border-violet-500/25 transition-all"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add
          </button>
        )}
      </div>

      {/* Add form */}
      {adding && (
        <div className="mb-4">
          <AddForm
            contactId={contactId}
            BASE={BASE}
            onAdded={m => { setMemories(prev => [...prev, m]); setAdding(false); }}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="text-center py-12 text-gray-500 text-sm">Loading…</div>
      ) : memories.length === 0 ? (
        <div className="text-center py-12 text-gray-600 text-sm">
          <div className="text-2xl mb-2">🧠</div>
          <p>Nothing saved yet.</p>
          <p className="text-xs mt-1 text-gray-700">Add things like names, preferences, account info, or anything Romy should be able to recall.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {memories.map(m => (
            <MemoryCard
              key={m.id}
              memory={m}
              BASE={BASE}
              onSaved={updated => setMemories(prev => prev.map(x => x.id === updated.id ? updated : x))}
              onDeleted={id => setMemories(prev => prev.filter(x => x.id !== id))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
