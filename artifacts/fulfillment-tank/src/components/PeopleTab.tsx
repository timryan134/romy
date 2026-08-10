import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";

// ── Celebration ────────────────────────────────────────────────────────────────
function playCelebrationSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    // Upbeat ascending arpeggio + sparkle
    const notes = [
      { freq: 523.25, t: 0.00, dur: 0.25 },
      { freq: 659.25, t: 0.10, dur: 0.25 },
      { freq: 783.99, t: 0.20, dur: 0.25 },
      { freq: 1046.5, t: 0.30, dur: 0.35 },
      { freq: 1318.5, t: 0.40, dur: 0.35 },
      { freq: 1567.98,t: 0.48, dur: 0.45 },
      { freq: 2093.0, t: 0.55, dur: 0.55 },
    ];
    notes.forEach(({ freq, t, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.value = freq;
      const s = ctx.currentTime + t;
      gain.gain.setValueAtTime(0, s);
      gain.gain.linearRampToValueAtTime(0.22, s + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, s + dur);
      osc.start(s); osc.stop(s + dur);
    });
    setTimeout(() => ctx.close(), 3000);
  } catch (_) {}
}

type Particle = { x: number; y: number; vx: number; vy: number; color: string; rot: number; rotV: number; w: number; h: number; opacity: number };

function CelebrationOverlay({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#a855f7","#ec4899","#f59e0b","#10b981","#3b82f6","#f97316","#eab308","#06b6d4"];
    const particles: Particle[] = Array.from({ length: 100 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 5 + Math.random() * 10;
      return {
        x: canvas.width / 2 + (Math.random() - 0.5) * 300,
        y: canvas.height * 0.38,
        vx: Math.cos(angle) * speed,
        vy: -(Math.random() * 14 + 3),
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI * 2,
        rotV: (Math.random() - 0.5) * 0.25,
        w: 7 + Math.random() * 9,
        h: 4 + Math.random() * 5,
        opacity: 1,
      };
    });

    let frame = 0;
    let animId: number;
    function draw() {
      ctx2d!.clearRect(0, 0, canvas!.width, canvas!.height);
      let alive = false;
      for (const p of particles) {
        p.vy += 0.4; p.x += p.vx; p.y += p.vy; p.rot += p.rotV;
        if (frame > 55) p.opacity -= 0.016;
        if (p.opacity > 0) { alive = true; }
        ctx2d!.save();
        ctx2d!.globalAlpha = Math.max(0, p.opacity);
        ctx2d!.translate(p.x, p.y); ctx2d!.rotate(p.rot);
        ctx2d!.fillStyle = p.color;
        ctx2d!.beginPath();
        if (Math.random() > 0.5) ctx2d!.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        else { ctx2d!.arc(0, 0, p.h / 2, 0, Math.PI * 2); ctx2d!.fill(); }
        ctx2d!.restore();
      }
      frame++;
      if (alive) animId = requestAnimationFrame(draw);
      else doneRef.current();
    }
    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-50" style={{ width: "100vw", height: "100vh" }} />
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-50">
        <div className="flex flex-col items-center gap-2 animate-bounce">
          <span className="text-6xl">🎉</span>
          <p className="text-2xl font-bold text-white drop-shadow-lg">Day complete!</p>
          <p className="text-sm text-purple-300 drop-shadow">Keep it up! 🔥</p>
        </div>
      </div>
    </>
  );
}

// ── Types ──────────────────────────────────────────────────────────────────────
export type Contact = {
  id: number; firstName: string; lastName?: string; phone?: string; email?: string; address?: string;
  birthday?: string; relationship?: string; notes?: string; avatarColor: string;
  createdAt: string; updatedAt: string;
};
export function fullName(c: Contact) { return [c.firstName, c.lastName].filter(Boolean).join(" "); }
export type { ContactTab };
type Todo = { id: number; contactId: number; title: string; done: boolean; priority: string; dueDate?: string; createdAt: string };
type Project = { id: number; contactId: number; name: string; description?: string; status: string; dueDate?: string; createdAt: string; updatedAt: string };
type Goal = { id: number; contactId: number; title: string; description?: string; targetDate?: string; status: string; createdAt: string; updatedAt: string };
type ScheduleItem = { id: number; contactId: number; title: string; dayOfWeek: number; startTime?: string; endTime?: string; color: string; recurring: boolean; weekOf?: string; notes?: string; done: boolean; priority?: string | null; createdAt: string };
type Reminder = { id: number; owner: string; description: string; frequency?: string; intervalMinutes?: number; dayOfWeek?: number; dayOfMonth?: number; daysBefore: number; active: boolean; reminderTime?: string; isOneTime?: boolean; dueAt?: string; deliveryChannel?: string };
type ContactTab = "overview" | "todos" | "schedule" | "projects" | "goals" | "reminders";

const AVATAR_COLORS = ["#7c3aed","#2563eb","#059669","#d97706","#dc2626","#db2777","#0891b2","#65a30d"];
const DOW_LABELS = ["", "Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

// ── Avatar ─────────────────────────────────────────────────────────────────────
export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <div
      style={{ width: size, height: size, background: color, borderRadius: "50%", flexShrink: 0 }}
      className="flex items-center justify-center text-white font-bold text-sm"
    >
      {name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2)}
    </div>
  );
}

// ── Add Member Modal ───────────────────────────────────────────────────────────
function AddContactModal({ BASE, onAdded, onClose }: { BASE: string; onAdded: (c: Contact) => void; onClose: () => void }) {
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", email: "", relationship: "", avatarColor: AVATAR_COLORS[0] });
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.firstName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${BASE}api/contacts`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.contact) {
        onAdded(data.contact);
      }
    } catch {}
    setSaving(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#13182a] border border-white/10 rounded-2xl w-full max-w-lg shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <p className="text-sm font-semibold text-white">Add Member</p>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={submit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} placeholder="First name *" required autoFocus
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
            <input value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} placeholder="Last name"
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
            <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="Phone"
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
            <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="Email"
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
            <select value={form.relationship} onChange={e => setForm(f => ({ ...f, relationship: e.target.value }))}
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors appearance-none cursor-pointer [color-scheme:dark]">
              <option value="">Relationship</option>
              <option value="self">Self</option>
              <option value="Wife">Wife</option>
              <option value="Husband">Husband</option>
              <option value="Partner">Partner</option>
              <option value="Child">Child</option>
              <option value="Roommate">Roommate</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <p className="text-xs text-gray-500">Color:</p>
            {AVATAR_COLORS.map(c => (
              <button key={c} type="button" onClick={() => setForm(f => ({ ...f, avatarColor: c }))}
                style={{ background: c, width: 22, height: 22, borderRadius: "50%", border: form.avatarColor === c ? "2px solid white" : "2px solid transparent" }}
                className="transition-all flex-shrink-0" />
            ))}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={saving || !form.firstName.trim()}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">
              {saving ? "Adding…" : "Add Member"}
            </button>
            <button type="button" onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-white/10 hover:border-white/20 text-gray-400 hover:text-white text-sm font-medium transition-all">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Overview Sub-tab ───────────────────────────────────────────────────────────
function OverviewTab({ contact, BASE, onUpdated, onDeleted }: { contact: Contact; BASE: string; onUpdated: (c: Contact) => void; onDeleted: () => void }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ ...contact });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save() {
    setSaving(true);
    const res = await fetch(`${BASE}api/contacts/${contact.id}`, {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (data.contact) { onUpdated(data.contact); setEditing(false); }
    setSaving(false);
  }

  async function del() {
    setDeleting(true);
    await fetch(`${BASE}api/contacts/${contact.id}`, { method: "DELETE", credentials: "include" });
    onDeleted();
  }

  if (editing) return (
    <div className="space-y-3">
      {[
        { key: "firstName", label: "First name", placeholder: "First name" },
        { key: "lastName", label: "Last name", placeholder: "Last name" },
        { key: "phone", label: "Phone", placeholder: "Phone" },
        { key: "email", label: "Email", placeholder: "Email" },
        { key: "address", label: "Address", placeholder: "Address" },
        { key: "birthday", label: "Birthday", placeholder: "YYYY-MM-DD" },
      ].map(f => (
        <div key={f.key}>
          <label className="text-xs text-gray-500 block mb-1">{f.label}</label>
          <input value={(form as Record<string, string>)[f.key] ?? ""} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.placeholder}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
        </div>
      ))}
      <div>
        <label className="text-xs text-gray-500 block mb-1">Relationship</label>
        <select value={form.relationship ?? ""} onChange={e => setForm(prev => ({ ...prev, relationship: e.target.value }))}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors appearance-none cursor-pointer [color-scheme:dark]">
          <option value="">— Select —</option>
          <option value="self">Self</option>
          <option value="Wife">Wife</option>
          <option value="Husband">Husband</option>
          <option value="Partner">Partner</option>
          <option value="Child">Child</option>
          <option value="Roommate">Roommate</option>
        </select>
      </div>
      <div>
        <label className="text-xs text-gray-500 block mb-1">Notes</label>
        <textarea value={form.notes ?? ""} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={3} placeholder="Anything important about this person…"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors resize-none" />
      </div>
      <div className="flex items-center gap-3">
        {AVATAR_COLORS.map(c => (
          <button key={c} type="button" onClick={() => setForm(f => ({ ...f, avatarColor: c }))}
            style={{ background: c, width: 22, height: 22, borderRadius: "50%", border: form.avatarColor === c ? "2px solid white" : "2px solid transparent" }}
            className="flex-shrink-0" />
        ))}
      </div>
      <div className="flex gap-2">
        <button onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>
        <button onClick={() => { setEditing(false); setForm({ ...contact }); }} className="px-4 py-2 rounded-xl border border-white/10 hover:border-white/20 text-gray-400 text-sm transition-all">Cancel</button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-4">
        <Avatar name={fullName(contact)} color={contact.avatarColor} size={56} />
        <div className="flex-1 min-w-0">
          <h3 className="text-xl font-bold text-white">{fullName(contact)}</h3>
          {contact.relationship && <p className="text-sm text-gray-400 mt-0.5">{contact.relationship}</p>}
        </div>
        <button onClick={() => setEditing(true)} className="text-xs text-gray-500 hover:text-violet-300 border border-white/10 hover:border-violet-500/30 px-3 py-1.5 rounded-lg transition-all">Edit</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {contact.phone && <div className="bg-white/3 border border-white/8 rounded-xl px-4 py-3"><p className="text-xs text-gray-500 mb-1">Phone</p><p className="text-sm text-white">{contact.phone}</p></div>}
        {contact.email && <div className="bg-white/3 border border-white/8 rounded-xl px-4 py-3"><p className="text-xs text-gray-500 mb-1">Email</p><p className="text-sm text-white">{contact.email}</p></div>}
        {contact.birthday && <div className="bg-white/3 border border-white/8 rounded-xl px-4 py-3"><p className="text-xs text-gray-500 mb-1">Birthday</p><p className="text-sm text-white">{contact.birthday}</p></div>}
        {contact.address && <div className="bg-white/3 border border-white/8 rounded-xl px-4 py-3"><p className="text-xs text-gray-500 mb-1">Address</p><p className="text-sm text-white">{contact.address}</p></div>}
      </div>
      {contact.notes && (
        <div className="bg-white/3 border border-white/8 rounded-xl px-4 py-3">
          <p className="text-xs text-gray-500 mb-1">Notes</p>
          <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">{contact.notes}</p>
        </div>
      )}
      <div className="pt-2">
        {confirmDelete ? (
          <div className="flex items-center gap-3">
            <p className="text-sm text-red-400">Delete {fullName(contact)}? This cannot be undone.</p>
            <button onClick={del} disabled={deleting} className="text-xs px-3 py-1.5 bg-red-600/20 hover:bg-red-600/40 text-red-400 border border-red-500/30 rounded-lg transition-all">{deleting ? "Deleting…" : "Confirm"}</button>
            <button onClick={() => setConfirmDelete(false)} className="text-xs text-gray-500 hover:text-white">Cancel</button>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="text-xs text-gray-600 hover:text-red-400 transition-all">Delete contact</button>
        )}
      </div>
    </div>
  );
}

// ── Todos Sub-tab ──────────────────────────────────────────────────────────────
function TodosTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/todos`, { credentials: "include" })
      .then(r => r.json()).then(d => setTodos(d.todos ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  async function addTodo(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setAdding(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/todos`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle.trim() }),
    });
    const data = await res.json();
    if (data.todo) { setTodos(t => [...t, data.todo]); setNewTitle(""); }
    setAdding(false);
  }

  async function toggle(todo: Todo) {
    const res = await fetch(`${BASE}api/contacts/${contactId}/todos/${todo.id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: !todo.done }),
    });
    const data = await res.json();
    if (data.todo) setTodos(t => t.map(x => x.id === data.todo.id ? data.todo : x));
  }

  async function deleteTodo(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/todos/${id}`, { method: "DELETE", credentials: "include" });
    setTodos(t => t.filter(x => x.id !== id));
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  const pending = todos.filter(t => !t.done);
  const done = todos.filter(t => t.done);

  return (
    <div className="space-y-4">
      <form onSubmit={addTodo} className="flex gap-2">
        <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Add a to-do…"
          className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
        <button type="submit" disabled={adding || !newTitle.trim()} className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">Add</button>
      </form>
      {pending.length === 0 && done.length === 0 && <p className="text-sm text-gray-600 text-center py-6">No to-dos yet.</p>}
      {pending.map(t => (
        <div key={t.id} className="flex items-center gap-3 bg-white/3 border border-white/8 rounded-xl px-4 py-3">
          <button onClick={() => toggle(t)} className="w-5 h-5 rounded border-2 border-white/20 hover:border-violet-400 transition-all flex-shrink-0" />
          <span className="flex-1 text-sm text-gray-200">{t.title}</span>
          <button onClick={() => deleteTodo(t.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all">✕</button>
        </div>
      ))}
      {done.length > 0 && (
        <details className="group">
          <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300 transition-all">Done ({done.length})</summary>
          <div className="space-y-2 mt-2">
            {done.map(t => (
              <div key={t.id} className="flex items-center gap-3 bg-white/2 border border-white/5 rounded-xl px-4 py-3 opacity-50">
                <button onClick={() => toggle(t)} className="w-5 h-5 rounded bg-violet-600/40 border-2 border-violet-500/40 flex-shrink-0 flex items-center justify-center">
                  <span className="text-violet-300 text-xs">✓</span>
                </button>
                <span className="flex-1 text-sm text-gray-400 line-through">{t.title}</span>
                <button onClick={() => deleteTodo(t.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all">✕</button>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

// ── Schedule Sub-tab ───────────────────────────────────────────────────────────
function ScheduleTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingDay, setAddingDay] = useState<number | null>(null);
  const [form, setForm] = useState({ title: "", startTime: "", endTime: "" });
  const [saving, setSaving] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const togglingIds = useRef<Set<number>>(new Set());
  // Drag state
  const dragId = useRef<number | null>(null);
  const dragOverId = useRef<number | null>(null);
  const dragOverPos = useRef<'before' | 'after'>('before');
  const [dropIndicator, setDropIndicator] = useState<{ id: number; position: 'before' | 'after' } | null>(null);
  const [dragOverDay, setDragOverDay] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/schedule`, { credentials: "include" })
      .then(r => r.json())
      .then(d => setItems((d.items ?? []).sort((a: ScheduleItem, b: ScheduleItem) => a.dayOfWeek - b.dayOfWeek)))
      .finally(() => setLoading(false));
  }, [contactId, BASE]);

  function openForm(day: number) {
    setAddingDay(day);
    setForm({ title: "", startTime: "", endTime: "" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || addingDay === null) return;
    setSaving(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/schedule`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: form.title, dayOfWeek: addingDay, startTime: form.startTime || undefined, endTime: form.endTime || undefined, color: "#7c3aed" }),
    });
    const data = await res.json();
    if (data.item) {
      setItems(prev => [...prev, data.item].sort((a, b) => a.dayOfWeek - b.dayOfWeek));
      setAddingDay(null);
    }
    setSaving(false);
  }

  async function del(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/schedule/${id}`, { method: "DELETE", credentials: "include" });
    setItems(i => i.filter(x => x.id !== id));
  }

  const PRIORITY_CYCLE: (string | null)[] = [null, "low", "medium", "high"];
  const PRIORITY_META: Record<string, { label: string; color: string; bg: string }> = {
    low:    { label: "Low",    color: "#3b82f6", bg: "rgba(59,130,246,0.15)" },
    medium: { label: "Medium", color: "#f59e0b", bg: "rgba(245,158,11,0.15)" },
    high:   { label: "High",   color: "#ef4444", bg: "rgba(239,68,68,0.15)"  },
  };

  async function cyclePriority(item: ScheduleItem) {
    const cur = PRIORITY_CYCLE.indexOf(item.priority ?? null);
    const next = PRIORITY_CYCLE[(cur + 1) % PRIORITY_CYCLE.length];
    setItems(prev => prev.map(x => x.id === item.id ? { ...x, priority: next } : x));
    await fetch(`${BASE}api/contacts/${contactId}/schedule/${item.id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority: next }),
    });
  }

  async function toggleDone(item: ScheduleItem) {
    // Block only if this exact item is already mid-flight to the server
    if (togglingIds.current.has(item.id)) return;
    togglingIds.current.add(item.id);

    // Toggle in-place — no positional reorder while the user is interacting.
    // Items are sorted correctly on load; they'll be in the right order next visit.
    let newDone = !item.done;
    setItems(prev => {
      const current = prev.find(x => x.id === item.id);
      if (!current) return prev;
      newDone = !current.done;
      const updated = prev.map(x => x.id === item.id ? { ...x, done: newDone } : x);
      // Fire celebration if this day just became fully done
      if (newDone) {
        const dayItems = updated.filter(x => x.dayOfWeek === current.dayOfWeek);
        if (dayItems.length > 0 && dayItems.every(x => x.done)) {
          setTimeout(() => { playCelebrationSound(); setCelebrating(true); }, 0);
        }
      }
      return updated;
    });

    try {
      await fetch(`${BASE}api/contacts/${contactId}/schedule/${item.id}`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: newDone }),
      });
    } finally {
      togglingIds.current.delete(item.id);
    }
  }

  function onDragStart(id: number) {
    dragId.current = id;
  }

  function onDragOver(e: React.DragEvent, id: number) {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const position: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (dragOverId.current !== id || dragOverPos.current !== position) {
      dragOverId.current = id;
      dragOverPos.current = position;
      setDropIndicator({ id, position });
    }
  }

  function onDayDragOver(e: React.DragEvent, day: number) {
    e.preventDefault();
    if (dragOverDay !== day) setDragOverDay(day);
  }

  function onDrop(e: React.DragEvent, day: number) {
    e.preventDefault();
    const fromId = dragId.current;
    if (fromId === null) { cleanup(); return; }
    const toId = dragOverId.current;

    setItems(prev => {
      const fromItem = prev.find(x => x.id === fromId);
      if (!fromItem) return prev;

      // Update the item's day
      const updated = prev.map(x => x.id === fromId ? { ...x, dayOfWeek: day } : x);

      // If dropping onto a specific item in the target day, reorder around it
      if (toId !== null && toId !== fromId) {
        const toItem = updated.find(x => x.id === toId);
        if (toItem && toItem.dayOfWeek === day) {
          const pos = dragOverPos.current;
          const dayItems = updated.filter(x => x.dayOfWeek === day);
          const rest = updated.filter(x => x.dayOfWeek !== day);
          const fromIdx = dayItems.findIndex(x => x.id === fromId);
          let toIdx = dayItems.findIndex(x => x.id === toId);
          if (fromIdx !== -1 && toIdx !== -1) {
            const reordered = [...dayItems];
            const [moved] = reordered.splice(fromIdx, 1);
            // Recalculate toIdx after splice
            toIdx = reordered.findIndex(x => x.id === toId);
            reordered.splice(pos === 'before' ? toIdx : toIdx + 1, 0, moved);
            return [...rest, ...reordered].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
          }
        }
      }

      return updated.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    });

    // Persist day change if moved to a different day
    const fromItem = items.find(x => x.id === fromId);
    if (fromItem && fromItem.dayOfWeek !== day) {
      fetch(`${BASE}api/contacts/${contactId}/schedule/${fromId}`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayOfWeek: day }),
      });
    }

    cleanup();
  }

  function cleanup() {
    dragId.current = null;
    dragOverId.current = null;
    dragOverPos.current = 'before';
    setDropIndicator(null);
    setDragOverDay(null);
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  const byDay: Record<number, ScheduleItem[]> = {};
  for (const item of items) { (byDay[item.dayOfWeek] ??= []).push(item); }

  const inp = "bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";

  return (
    <>
    {celebrating && <CelebrationOverlay onDone={() => setCelebrating(false)} />}
    <div className="space-y-0">
      {[1,2,3,4,5,6,7].map(day => (
        <div key={day}
          onDragOver={e => onDayDragOver(e, day)}
          onDrop={e => onDrop(e, day)}
          className={`rounded-xl transition-colors ${dragOverDay === day && dragId.current !== null ? "bg-violet-500/8 ring-1 ring-violet-500/20" : ""}`}>
          {/* Day label row */}
          <div className="flex items-center justify-between py-2">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{DOW_LABELS[day]}</p>
            {addingDay !== day && (
              <button onClick={() => openForm(day)}
                className="w-5 h-5 mr-3 flex items-center justify-center rounded-full text-gray-600 hover:text-violet-400 hover:bg-violet-500/10 transition-all text-base leading-none">
                +
              </button>
            )}
          </div>

          {/* Items directly under the day label */}
          <div className="mb-1" onDragOver={e => e.preventDefault()} onDrop={e => onDrop(e, day)}>
            {(byDay[day] ?? []).map(item => (
              <div key={item.id} className="relative mb-1">
                {/* Drop line — BEFORE */}
                {dropIndicator?.id === item.id && dropIndicator.position === 'before' && (
                  <div className="absolute -top-0.5 left-0 right-0 h-0.5 bg-violet-400 rounded-full z-10"
                    style={{ boxShadow: "0 0 8px 2px rgba(167,139,250,0.8)" }} />
                )}
                <div
                  draggable
                  onDragStart={() => onDragStart(item.id)}
                  onDragOver={e => onDragOver(e, item.id)}
                  onDragEnd={cleanup}
                  style={{ borderLeft: `2px solid ${item.priority ? PRIORITY_META[item.priority].color : "#7c3aed"}` }}
                  className="flex items-center gap-2 bg-white/4 hover:bg-white/6 rounded-r-lg pl-2 pr-3 py-2 group transition-colors cursor-grab active:cursor-grabbing">
                  {/* Drag handle — visible on hover */}
                  <svg viewBox="0 0 8 14" className="w-2.5 h-3.5 shrink-0 text-gray-700 opacity-0 group-hover:opacity-100 transition-opacity" fill="currentColor">
                    <circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/>
                    <circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/>
                    <circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/>
                  </svg>
                  {/* Priority flag — click to cycle */}
                  <button
                    onClick={() => cyclePriority(item)}
                    title={item.priority ? `Priority: ${PRIORITY_META[item.priority].label} — click to change` : "Set priority"}
                    className="shrink-0 w-4 h-4 flex items-center justify-center rounded-sm transition-all hover:scale-110"
                    style={item.priority ? { color: PRIORITY_META[item.priority].color } : { color: "rgba(255,255,255,0.15)" }}>
                    <svg viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3">
                      <path d="M2 2h10l-3 4 3 4H2V2z"/>
                    </svg>
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm truncate transition-colors ${item.done ? "line-through text-gray-500" : "text-gray-200"}`}>
                      {item.title}
                    </p>
                    {(item.startTime || item.endTime) && (
                      <p className="text-xs text-gray-600 mt-0.5">
                        {[item.startTime, item.endTime].filter(Boolean).join(" – ")}
                      </p>
                    )}
                  </div>
                  <button onClick={() => del(item.id)}
                    className="text-gray-700 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-xs shrink-0">✕</button>
                  <button onClick={() => toggleDone(item)}
                    title={item.done ? "Mark incomplete" : "Mark complete"}
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                      item.done ? "bg-violet-600 border-violet-600" : "border-white/25 hover:border-violet-400"
                    }`}>
                    {item.done && (
                      <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                </div>
                {/* Drop line — AFTER */}
                {dropIndicator?.id === item.id && dropIndicator.position === 'after' && (
                  <div className="absolute -bottom-0.5 left-0 right-0 h-0.5 bg-violet-400 rounded-full z-10"
                    style={{ boxShadow: "0 0 8px 2px rgba(167,139,250,0.8)" }} />
                )}
              </div>
            ))}

            {addingDay === day && (
              <form onSubmit={save} className="flex flex-wrap gap-2 items-center py-1">
                <input autoFocus value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="Event name" className={`${inp} flex-1 min-w-32`} />
                <input type="time" value={form.startTime} onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                  className={`${inp} [color-scheme:dark]`} />
                <input type="time" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                  className={`${inp} [color-scheme:dark]`} />
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setAddingDay(null)}
                    className="px-3 py-1.5 rounded-lg text-xs text-gray-500 hover:text-white bg-white/5 hover:bg-white/10 transition-colors">Cancel</button>
                  <button type="submit" disabled={saving || !form.title.trim()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40 transition-colors">
                    {saving ? "…" : "Add"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ))}
    </div>
    </>
  );
}

// ── Projects Sub-tab (Kanban) ──────────────────────────────────────────────────
function ProjectsTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const COLS: { id: Project["status"]; label: string }[] = [
    { id: "todo", label: "To Do" }, { id: "in_progress", label: "In Progress" }, { id: "done", label: "Done" },
  ];

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/projects`, { credentials: "include" })
      .then(r => r.json()).then(d => setProjects(d.projects ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/projects`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() }),
    });
    const data = await res.json();
    if (data.project) { setProjects(p => [...p, data.project]); setNewName(""); }
    setAdding(false);
  }

  async function moveStatus(id: number, status: string) {
    const res = await fetch(`${BASE}api/contacts/${contactId}/projects/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (data.project) setProjects(p => p.map(x => x.id === id ? data.project : x));
  }

  async function del(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/projects/${id}`, { method: "DELETE", credentials: "include" });
    setProjects(p => p.filter(x => x.id !== id));
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="New project…"
          className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
        <button type="submit" disabled={adding || !newName.trim()} className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">Add</button>
      </form>
      <div className="grid grid-cols-3 gap-3">
        {COLS.map(col => (
          <div key={col.id} className="bg-white/2 border border-white/6 rounded-2xl p-3">
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-3 font-medium">{col.label}</p>
            <div className="space-y-2">
              {projects.filter(p => p.status === col.id).map(p => (
                <div key={p.id} className="bg-[#13182a] border border-white/8 rounded-xl px-3 py-2.5 group">
                  <p className="text-sm text-gray-200 mb-2 leading-snug">{p.name}</p>
                  <div className="flex gap-1 flex-wrap">
                    {COLS.filter(c => c.id !== col.id).map(c => (
                      <button key={c.id} onClick={() => moveStatus(p.id, c.id)}
                        className="text-xs px-2 py-0.5 rounded-lg border border-white/10 text-gray-500 hover:text-white hover:bg-white/5 transition-all">
                        → {c.label}
                      </button>
                    ))}
                    <button onClick={() => del(p.id)} className="text-xs text-gray-600 hover:text-red-400 ml-auto transition-all">✕</button>
                  </div>
                </div>
              ))}
              {projects.filter(p => p.status === col.id).length === 0 && (
                <p className="text-xs text-gray-700 text-center py-4 italic">Empty</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Goals Sub-tab ──────────────────────────────────────────────────────────────
function GoalsSubTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/goals`, { credentials: "include" })
      .then(r => r.json()).then(d => setGoals(d.goals ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setAdding(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/goals`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle.trim() }),
    });
    const data = await res.json();
    if (data.goal) { setGoals(g => [...g, data.goal]); setNewTitle(""); }
    setAdding(false);
  }

  async function updateStatus(id: number, status: string) {
    const res = await fetch(`${BASE}api/contacts/${contactId}/goals/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (data.goal) setGoals(g => g.map(x => x.id === id ? data.goal : x));
  }

  async function del(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/goals/${id}`, { method: "DELETE", credentials: "include" });
    setGoals(g => g.filter(x => x.id !== id));
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  const STATUS_COLORS: Record<string, string> = {
    active: "text-cyan-400 border-cyan-500/20 bg-cyan-500/8",
    achieved: "text-green-400 border-green-500/20 bg-green-500/8",
    dropped: "text-gray-500 border-white/10 bg-white/3",
  };

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="New goal…"
          className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
        <button type="submit" disabled={adding || !newTitle.trim()} className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">Add</button>
      </form>
      {goals.length === 0 && <p className="text-sm text-gray-600 text-center py-6">No goals yet.</p>}
      {goals.map(g => (
        <div key={g.id} className="bg-white/3 border border-white/8 rounded-xl px-4 py-3 flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-200 mb-1.5">{g.title}</p>
            {g.targetDate && <p className="text-xs text-gray-500">Target: {g.targetDate}</p>}
            <div className="flex gap-1 mt-2">
              {(["active","achieved","dropped"] as const).map(s => (
                <button key={s} onClick={() => updateStatus(g.id, s)}
                  className={`text-xs px-2 py-0.5 rounded-lg border transition-all ${g.status === s ? STATUS_COLORS[s] : "text-gray-600 border-white/8 hover:text-gray-300"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <button onClick={() => del(g.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all mt-0.5">✕</button>
        </div>
      ))}
    </div>
  );
}

// ── Reminder helpers ───────────────────────────────────────────────────────────
const DAY_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function reminderScheduleLabel(r: Reminder): string {
  if (r.isOneTime && r.dueAt) {
    const d = new Date(r.dueAt);
    return `One-time · ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} at ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }
  if (r.frequency === "daily") return `Daily${r.reminderTime ? ` at ${fmt12(r.reminderTime)}` : ""}`;
  if (r.frequency === "weekly" && r.dayOfWeek != null)
    return `Every ${DAY_NAMES[r.dayOfWeek]}${r.reminderTime ? ` at ${fmt12(r.reminderTime)}` : ""}`;
  if (r.frequency === "monthly" && r.dayOfMonth != null)
    return `Monthly · day ${r.dayOfMonth}${r.reminderTime ? ` at ${fmt12(r.reminderTime)}` : ""}`;
  return r.frequency ?? "one-time";
}

function fmt12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  return `${h % 12 || 12}:${String(m).padStart(2,"0")} ${ampm}`;
}

// ── Add Reminder Form ──────────────────────────────────────────────────────────
type ReminderType = "once" | "daily" | "weekly" | "monthly";

function AddReminderForm({
  ownerName, BASE,
  onCreated, onCancel,
}: {
  ownerName: string; BASE: string;
  onCreated: (r: Reminder) => void; onCancel: () => void;
}) {
  const [description, setDescription] = useState("");
  const [type, setType] = useState<ReminderType>("once");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [delivery, setDelivery] = useState<"text" | "email" | "both">("text");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [offsetHours, setOffsetHours] = useState("");
  const [offsetMins, setOffsetMins] = useState("");

  function applyOffset() {
    const h = Math.max(0, parseInt(offsetHours || "0", 10));
    const m = Math.max(0, parseInt(offsetMins  || "0", 10));
    if (h === 0 && m === 0) return;
    const t = new Date(Date.now() + (h * 60 + m) * 60 * 1000);
    setDate(t.toISOString().slice(0, 10));
    setTime(`${String(t.getHours()).padStart(2,"0")}:${String(t.getMinutes()).padStart(2,"0")}`);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!description.trim()) { setError("Please enter what to remind you about."); return; }

    // Auto-apply "from now" offset if time is still blank but offset fields are filled
    let resolvedDate = date;
    let resolvedTime = time;
    if (type === "once" && !resolvedTime) {
      const h = Math.max(0, parseInt(offsetHours || "0", 10));
      const m = Math.max(0, parseInt(offsetMins   || "0", 10));
      if (h > 0 || m > 0) {
        const t = new Date(Date.now() + (h * 60 + m) * 60 * 1000);
        resolvedDate = t.toISOString().slice(0, 10);
        resolvedTime = `${String(t.getHours()).padStart(2,"0")}:${String(t.getMinutes()).padStart(2,"0")}`;
      }
    }

    if (type === "once" && !resolvedDate) { setError("Please pick a date."); return; }
    if (type === "once" && !resolvedTime) { setError("Please set a time — use the offset or the time picker."); return; }
    if ((type === "daily" || type === "weekly" || type === "monthly") && !resolvedTime) { setError("Please set a time of day."); return; }
    setSaving(true); setError(null);

    const body: Record<string, unknown> = {
      owner: ownerName.toLowerCase(),
      description: description.trim(),
      deliveryChannel: delivery,
    };
    if (type === "once") {
      body.isOneTime = true;
      body.dueAt = new Date(`${resolvedDate}T${resolvedTime}:00`).toISOString();
    } else {
      body.isOneTime = false;
      body.frequency = type;
      body.reminderTime = time;
      if (type === "weekly") body.dayOfWeek = dayOfWeek;
      if (type === "monthly") body.dayOfMonth = dayOfMonth;
    }

    try {
      const res = await fetch(`${BASE}api/reminders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      onCreated(data.reminder);
    } catch (err: any) {
      setError(err.message ?? "Failed to save reminder.");
      setSaving(false);
    }
  }

  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors";
  const selCls = `${inputCls} appearance-none cursor-pointer [color-scheme:dark]`;
  const typeBtnCls = (active: boolean) =>
    `flex-1 py-2 text-xs rounded-lg font-medium transition-colors ${active ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`;

  return (
    <form onSubmit={handleSubmit} className="bg-white/3 border border-white/10 rounded-2xl p-5 space-y-4">
      <p className="text-sm font-medium text-white">New reminder</p>

      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">What to remind you?</label>
        <textarea
          className={`${inputCls} resize-none`}
          rows={2}
          placeholder="e.g. Take out the trash, Call to check in…"
          value={description}
          onChange={e => setDescription(e.target.value)}
          autoFocus
        />
      </div>

      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">When</label>
        <div className="flex gap-1.5">
          {(["once","daily","weekly","monthly"] as ReminderType[]).map(t => (
            <button key={t} type="button" className={typeBtnCls(type === t)} onClick={() => setType(t)}>
              {t === "once" ? "One-time" : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {type === "once" && (
        <div className="space-y-3">
          {/* Row 1: Date */}
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Date</label>
            <input type="date" className={selCls} value={date} onChange={e => setDate(e.target.value)} min={new Date().toISOString().slice(0,10)} />
          </div>

          {/* Row 2: From-now shortcut | or | Exact time — side by side */}
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Time</label>
            <div className="flex items-center gap-2">
              {/* From now */}
              <div className="flex items-center gap-1.5 flex-1">
                <input
                  type="number" min="0" placeholder="0"
                  value={offsetHours}
                  onChange={e => setOffsetHours(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-2 py-2.5 text-white text-sm text-center focus:outline-none focus:border-purple-500 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-gray-500 shrink-0">hr</span>
                <input
                  type="number" min="0" max="59" placeholder="0"
                  value={offsetMins}
                  onChange={e => setOffsetMins(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-2 py-2.5 text-white text-sm text-center focus:outline-none focus:border-purple-500 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-gray-500 shrink-0">min</span>
                <button type="button" onClick={applyOffset}
                  className="shrink-0 px-2.5 py-2.5 text-xs font-medium text-purple-300 bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/30 rounded-xl transition-colors">
                  Set
                </button>
              </div>

              {/* Divider */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="w-px h-3 bg-white/10" />
                <span className="text-xs text-gray-600">or</span>
                <div className="w-px h-3 bg-white/10" />
              </div>

              {/* Exact time */}
              <input type="time" className={`${selCls} flex-1`} value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>
        </div>
      )}

      {type === "daily" && (
        <div>
          <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Time of day</label>
          <input type="time" className={selCls} value={time} onChange={e => setTime(e.target.value)} />
        </div>
      )}

      {type === "weekly" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Day of week</label>
            <div className="flex gap-1">
              {DAY_NAMES.map((name, i) => (
                <button key={i} type="button"
                  className={`flex-1 py-1.5 text-xs rounded-lg transition-colors ${dayOfWeek === i ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}
                  onClick={() => setDayOfWeek(i)}
                >
                  {name.slice(0,2)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Time</label>
            <input type="time" className={selCls} value={time} onChange={e => setTime(e.target.value)} />
          </div>
        </div>
      )}

      {type === "monthly" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Day of month</label>
            <select className={selCls} value={dayOfMonth} onChange={e => setDayOfMonth(Number(e.target.value))}>
              {Array.from({length:31},(_,i)=>i+1).map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Time</label>
            <input type="time" className={selCls} value={time} onChange={e => setTime(e.target.value)} />
          </div>
        </div>
      )}

      {/* Delivery */}
      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Deliver via</label>
        <div className="flex gap-1.5">
          {(["text", "email", "both"] as const).map(ch => (
            <button key={ch} type="button"
              className={`flex-1 py-2 text-xs rounded-lg font-medium transition-colors ${delivery === ch ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}
              onClick={() => setDelivery(ch)}
            >
              {ch === "email" ? "📧 Email" : ch === "text" ? "💬 Text" : "📧 + 💬 Both"}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel}
          className="flex-1 py-2.5 text-sm text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors">
          Cancel
        </button>
        <button type="submit" disabled={saving}
          className="flex-1 py-2.5 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 rounded-xl transition-colors">
          {saving ? "Saving…" : "Set reminder"}
        </button>
      </div>
    </form>
  );
}

// ── Reminders Sub-tab ─────────────────────────────────────────────────────────
type ReminderSection = "repeating" | "one-time" | "past";

function RemindersSubTab({ contactId, contact, BASE }: { contactId: number; contact: Contact; BASE: string }) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [section, setSection] = useState<ReminderSection>("repeating");

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/reminders`, { credentials: "include" })
      .then(r => r.json()).then(d => setReminders(d.reminders ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  async function handleDelete(id: number) {
    setDeleting(id);
    await fetch(`${BASE}api/reminders/${id}`, { method: "DELETE", credentials: "include" });
    setReminders(prev => prev.filter(r => r.id !== id));
    setDeleting(null);
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  const now = new Date();
  const repeating = reminders.filter(r => !r.isOneTime && r.active);
  const upcoming  = reminders.filter(r => r.isOneTime && r.active && (!r.dueAt || new Date(r.dueAt) >= now));
  const past      = reminders.filter(r => !r.active || (r.isOneTime && r.dueAt && new Date(r.dueAt) < now));

  const counts: Record<ReminderSection, number> = { repeating: repeating.length, "one-time": upcoming.length, past: past.length };
  const TABS: { id: ReminderSection; label: string }[] = [
    { id: "repeating", label: "Repeating" },
    { id: "one-time",  label: "One-time"  },
    { id: "past",      label: "Past"      },
  ];

  const ReminderRow = ({ r, compact = false }: { r: Reminder; compact?: boolean }) => (
    <div className={`flex items-start gap-3 bg-white/3 border border-white/8 rounded-xl px-4 ${compact ? "py-2" : "py-3"}`}>
      <div className="flex-1 min-w-0">
        <p className={compact ? "text-xs text-gray-400" : "text-sm text-gray-200 font-medium"}>{r.description}</p>
        <p className="text-xs text-gray-500 mt-0.5">{reminderScheduleLabel(r)}</p>
      </div>
      <button
        onClick={() => handleDelete(r.id)}
        disabled={deleting === r.id}
        className="text-gray-600 hover:text-red-400 transition-colors text-xs mt-0.5 shrink-0 disabled:opacity-40"
      >
        {deleting === r.id ? "…" : "✕"}
      </button>
    </div>
  );

  const visibleItems = section === "repeating" ? repeating : section === "one-time" ? upcoming : past;
  const emptyMsg = section === "repeating" ? "No repeating reminders" : section === "one-time" ? "No upcoming reminders" : "No past reminders";

  return (
    <div className="space-y-4">
      {/* Header: tabs + add button */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 flex-1">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setSection(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                section === t.id
                  ? "bg-violet-600/30 text-violet-300 border border-violet-500/20"
                  : "text-gray-500 hover:text-gray-200 hover:bg-white/5"
              }`}>
              {t.label}{t.id !== "past" && counts[t.id] > 0 ? ` · ${counts[t.id]}` : ""}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="shrink-0 px-3 py-1.5 text-xs font-medium text-purple-400 hover:text-purple-300 border border-purple-500/30 hover:border-purple-500/50 rounded-xl transition-colors"
        >
          + Add
        </button>
      </div>

      {/* Content */}
      {visibleItems.length === 0
        ? <p className="text-sm text-gray-600 text-center py-6">{emptyMsg}</p>
        : <div className="space-y-2">
            {visibleItems.map(r => <ReminderRow key={r.id} r={r} compact={section === "past"} />)}
          </div>
      }

      {/* Modal */}
      {showForm && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.35)", backdropFilter: "blur(2px)" }}
          onMouseDown={e => { if (e.target === e.currentTarget) setShowForm(false); }}
        >
          <div className="w-full max-w-lg" onMouseDown={e => e.stopPropagation()}>
            <AddReminderForm
              ownerName={fullName(contact)}
              BASE={BASE}
              onCreated={r => { setReminders(prev => [r, ...prev]); setShowForm(false); }}
              onCancel={() => setShowForm(false)}
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// ── Contact Profile ────────────────────────────────────────────────────────────
export function ContactProfile({ contact, BASE, onUpdated, onDeleted, activeTab, onTabChange, hideTabs }: {
  contact: Contact; BASE: string;
  onUpdated: (c: Contact) => void; onDeleted: () => void;
  activeTab?: ContactTab; onTabChange?: (t: ContactTab) => void;
  hideTabs?: boolean;
}) {
  const [subTabInternal, setSubTabInternal] = useState<ContactTab>(activeTab ?? "overview");
  const subTab = activeTab ?? subTabInternal;
  const setSubTab = (t: ContactTab) => { setSubTabInternal(t); onTabChange?.(t); };

  const SUB_TABS: { id: ContactTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "todos", label: "To-dos" },
    { id: "schedule", label: "Schedule" },
    { id: "projects", label: "Projects" },
    { id: "goals", label: "Goals" },
    { id: "reminders", label: "Reminders" },
  ];

  return (
    <div>
      {/* Sub-tab nav — hidden for self contact (sidebar drives navigation instead) */}
      {!hideTabs && (
        <div className="flex items-center gap-1 mb-6 flex-wrap">
          {SUB_TABS.map(t => (
            <button key={t.id} onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                subTab === t.id ? "bg-violet-600/30 text-violet-300 border border-violet-500/20" : "text-gray-500 hover:text-gray-200 hover:bg-white/5"
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Sub-tab content */}
      <div className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
        {subTab === "overview" && <OverviewTab contact={contact} BASE={BASE} onUpdated={onUpdated} onDeleted={onDeleted} />}
        {subTab === "todos" && <TodosTab contactId={contact.id} BASE={BASE} />}
        {subTab === "schedule" && <ScheduleTab contactId={contact.id} BASE={BASE} />}
        {subTab === "projects" && <ProjectsTab contactId={contact.id} BASE={BASE} />}
        {subTab === "goals" && <GoalsSubTab contactId={contact.id} BASE={BASE} />}
        {subTab === "reminders" && <RemindersSubTab contactId={contact.id} contact={contact} BASE={BASE} />}
      </div>
    </div>
  );
}

// ── Main PeopleTab ─────────────────────────────────────────────────────────────
export function PeopleTab() {
  const BASE = import.meta.env.BASE_URL;
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/contacts`, { credentials: "include" })
      .then(r => r.json()).then(d => setContacts(d.contacts ?? [])).finally(() => setLoading(false));
  }, [BASE]);

  function handleAdded(c: Contact) {
    setContacts(prev => [...prev, c].sort((a, b) => fullName(a).localeCompare(fullName(b))));
    setSelectedContact(c);
    setShowAdd(false);
  }


  function handleUpdated(c: Contact) {
    setContacts(prev => prev.map(x => x.id === c.id ? c : x));
    setSelectedContact(c);
  }

  function handleDeleted() {
    if (selectedContact) setContacts(prev => prev.filter(x => x.id !== selectedContact.id));
    setSelectedContact(null);
  }

  if (loading) return <div className="text-center py-20 text-gray-500 text-sm">Loading contacts…</div>;

  return (
    <div className="max-w-5xl mx-auto">
      {selectedContact ? (
        <div>
          {/* Back + header */}
          <div className="flex items-center gap-4 mb-6">
            <button onClick={() => setSelectedContact(null)} className="text-sm text-gray-500 hover:text-white transition-all flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
              Household Members
            </button>
            <div className="flex items-center gap-3">
              <Avatar name={fullName(selectedContact)} color={selectedContact.avatarColor} size={36} />
              <h2 className="text-lg font-bold text-white">{fullName(selectedContact)}</h2>
              {selectedContact.relationship && <span className="text-xs text-gray-500">{selectedContact.relationship}</span>}
            </div>
          </div>
          <ContactProfile
            contact={selectedContact}
            BASE={BASE}
            onUpdated={handleUpdated}
            onDeleted={handleDeleted}
          />
        </div>
      ) : (
        <div>
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-white">Household Members</h2>
              <p className="text-xs text-gray-500 mt-0.5">{contacts.length} contact{contacts.length !== 1 ? "s" : ""}</p>
            </div>
            <button onClick={() => setShowAdd(true)} className="px-4 py-2 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/20 text-violet-300 text-sm font-medium transition-all">
              + Add Member
            </button>
          </div>

          {showAdd && <AddContactModal BASE={BASE} onAdded={handleAdded} onClose={() => setShowAdd(false)} />}

          {contacts.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-500 text-sm mb-4">No contacts yet.</p>
              <button onClick={() => setShowAdd(true)} className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all">Add your first contact</button>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-white/6 border border-white/8 rounded-2xl overflow-hidden">
              {contacts.map(c => (
                <button key={c.id} onClick={() => setSelectedContact(c)}
                  className="flex items-center gap-3 px-4 py-3 text-left transition-all hover:bg-white/4 group bg-[#13182a]">
                  <Avatar name={fullName(c)} color={c.avatarColor} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white group-hover:text-violet-200 transition-colors truncate">{fullName(c)}</p>
                    {(c.relationship || c.phone) && (
                      <p className="text-xs text-gray-500 truncate mt-0.5">
                        {[c.relationship, c.phone].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <svg className="w-4 h-4 text-gray-600 group-hover:text-violet-400 flex-shrink-0 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
