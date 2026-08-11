import { AddressAutocomplete } from "./AddressAutocomplete";
import { MiniMap } from "./MiniMap";
import RememberTab from "./RememberTab";
import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { TagChips, TagPicker } from "./TagPicker";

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
type Todo = { id: number; contactId: number; title: string; done: boolean; priority: string; dueDate?: string; reminderId?: number | null; reminderDate?: string | null; createdAt: string };
type Goal = { id: number; contactId: number; title: string; description?: string; targetDate?: string; status: string; createdAt: string; updatedAt: string };
type FrequencyType = "daily" | "weekly" | "multiple_weekly" | "specific_days" | "monthly" | "last_weekday_of_month";
type FrequencyConfig = { day?: number; days?: number[]; count?: number; weekday?: number } | null;
type Habit = { id: number; contactId: number; title: string; description?: string; frequencyType: FrequencyType; frequencyConfig: FrequencyConfig; active: boolean; createdAt: string; updatedAt: string };
type HabitCompletion = { id: number; habitId: number; completedDate: string; createdAt: string };
type ScheduleItem = { id: number; contactId: number; title: string; dayOfWeek: number; startTime?: string; endTime?: string; color: string; recurring: boolean; weekOf?: string; notes?: string; done: boolean; priority?: string | null; createdAt: string };
type Reminder = { id: number; owner: string; description: string; frequency?: string; intervalMinutes?: number; dayOfWeek?: number; daysOfWeek?: string; dayOfMonth?: number; daysBefore: number; active: boolean; reminderTime?: string; isOneTime?: boolean; dueAt?: string; deliveryChannel?: string; referenceDate?: string; tags?: string };
type ContactTab = "overview" | "todos" | "schedule" | "goals" | "habits" | "reminders" | "remember";

const AVATAR_COLORS = ["#7c3aed","#2563eb","#059669","#d97706","#dc2626","#db2777","#0891b2","#65a30d"];
const DOW_LABELS = ["", "Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

// ── Avatar ─────────────────────────────────────────────────────────────────────
export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <div
      style={{ width: size, height: size, background: color, borderRadius: "50%", flexShrink: 0, fontSize: Math.max(9, Math.round(size * 0.38)) }}
      className="flex items-center justify-center text-white font-bold leading-none select-none"
    >
      {name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2)}
    </div>
  );
}

// ── Add Member Modal ───────────────────────────────────────────────────────────
export function AddContactModal({ BASE, onAdded, onClose }: { BASE: string; onAdded: (c: Contact) => void; onClose: () => void }) {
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
        { key: "birthday", label: "Birthday", placeholder: "YYYY-MM-DD" },
      ].map(f => (
        <div key={f.key}>
          <label className="text-xs text-gray-500 block mb-1">{f.label}</label>
          <input value={(form as Record<string, string>)[f.key] ?? ""} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.placeholder}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
        </div>
      ))}
      <div>
        <label className="text-xs text-gray-500 block mb-1">Address</label>
        <AddressAutocomplete
          value={form.address ?? ""}
          onChange={v => setForm(prev => ({ ...prev, address: v }))}
          placeholder="Search address…"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors"
        />
      </div>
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
        {contact.address && (
          <div className="bg-white/3 border border-white/8 rounded-xl px-4 py-3 sm:col-span-2">
            <p className="text-xs text-gray-500 mb-2">Address</p>
            <p className="text-sm text-white mb-3">{contact.address}</p>
            <MiniMap address={contact.address} />
          </div>
        )}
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

/** Converts a JS dayOfWeek (0=Sun…6=Sat) to schedule convention (1=Mon…7=Sun). */
function jsToScheduleDay(jsDay: number): number { return jsDay === 0 ? 7 : jsDay; }

/** Returns the set of schedule-day numbers (1–7) a reminder fires on. */
function reminderScheduleDays(r: Reminder): number[] {
  if (!r.active) return [];
  if (r.isOneTime && r.dueAt) {
    return [jsToScheduleDay(new Date(r.dueAt + "T12:00:00").getDay())];
  }
  if (r.frequency === "daily") return [1,2,3,4,5,6,7];
  if ((r.frequency === "weekly" || r.frequency === "biweekly") && r.dayOfWeek != null) {
    return [jsToScheduleDay(r.dayOfWeek)];
  }
  if (r.frequency === "specific_days" && r.daysOfWeek) {
    return r.daysOfWeek.split(",").map(d => jsToScheduleDay(Number(d.trim())));
  }
  return [];
}

/** Returns schedule-day numbers (1–7) a habit fires on, for the current week. */
function habitScheduleDays(habit: Habit): number[] {
  if (!habit.active) return [];
  const cfg = habit.frequencyConfig;
  switch (habit.frequencyType) {
    case "daily": return [1,2,3,4,5,6,7];
    case "weekly": return cfg?.day != null ? [jsToScheduleDay(cfg.day)] : [];
    case "specific_days": return (cfg?.days ?? []).map((d: number) => jsToScheduleDay(d));
    // monthly / last_weekday / multiple_weekly don't map cleanly to a weekly grid
    default: return [];
  }
}

type ContactScheduleData = { contact: Contact; items: ScheduleItem[]; reminders: Reminder[]; habits: Habit[] };

function ScheduleTab({ contactId, BASE, allContacts }: { contactId: number; BASE: string; allContacts?: Contact[] }) {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [calView, setCalView] = useState<"day" | "week" | "month">("week");
  const [dayOffset, setDayOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const togglingIds = useRef<Set<number>>(new Set());
  // Drag state
  const dragId = useRef<number | null>(null);
  const dragOverId = useRef<number | null>(null);
  const dragOverPos = useRef<'before' | 'after'>('before');
  const [dropIndicator, setDropIndicator] = useState<{ id: number; position: 'before' | 'after' } | null>(null);
  const [dragOverDay, setDragOverDay] = useState<number | null>(null);
  // Household view
  const [showAll, setShowAll] = useState(false);
  const [othersData, setOthersData] = useState<ContactScheduleData[]>([]);
  const [othersLoading, setOthersLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`${BASE}api/contacts/${contactId}/schedule`, { credentials: "include" }).then(r => r.json()),
      fetch(`${BASE}api/contacts/${contactId}/reminders`, { credentials: "include" }).then(r => r.json()),
      fetch(`${BASE}api/contacts/${contactId}/habits`, { credentials: "include" }).then(r => r.json()),
    ]).then(([sd, rd, hd]) => {
      setItems((sd.items ?? []).sort((a: ScheduleItem, b: ScheduleItem) => a.dayOfWeek - b.dayOfWeek));
      setReminders((rd.reminders ?? []).filter((r: Reminder) => r.active));
      setHabits((hd.habits ?? []).filter((h: Habit) => h.active));
    }).finally(() => setLoading(false));
  }, [contactId, BASE]);

  // Fetch all other household members' schedules when toggled on
  useEffect(() => {
    if (!showAll || !allContacts) return;
    const others = allContacts.filter(c => c.id !== contactId);
    if (others.length === 0) return;
    setOthersLoading(true);
    Promise.all(
      others.map(c =>
        Promise.all([
          fetch(`${BASE}api/contacts/${c.id}/schedule`, { credentials: "include" }).then(r => r.json()),
          fetch(`${BASE}api/contacts/${c.id}/reminders`, { credentials: "include" }).then(r => r.json()),
          fetch(`${BASE}api/contacts/${c.id}/habits`, { credentials: "include" }).then(r => r.json()),
        ]).then(([sd, rd, hd]) => ({
          contact: c,
          items: (sd.items ?? []).sort((a: ScheduleItem, b: ScheduleItem) => a.dayOfWeek - b.dayOfWeek),
          reminders: (rd.reminders ?? []).filter((r: Reminder) => r.active),
          habits: (hd.habits ?? []).filter((h: Habit) => h.active),
        }))
      )
    ).then(results => setOthersData(results)).finally(() => setOthersLoading(false));
  }, [showAll, allContacts, contactId, BASE]);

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

  // ── Shared derived data ───────────────────────────────────────────────────────
  const byDay: Record<number, ScheduleItem[]> = {};
  for (const item of items) { (byDay[item.dayOfWeek] ??= []).push(item); }
  const remindersByDay: Record<number, Reminder[]> = {};
  for (const r of reminders) {
    for (const day of reminderScheduleDays(r)) { (remindersByDay[day] ??= []).push(r); }
  }
  const habitsByDay: Record<number, Habit[]> = {};
  for (const h of habits) {
    for (const day of habitScheduleDays(h)) { (habitsByDay[day] ??= []).push(h); }
  }

  const inp = "bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";

  // ── Renders other household members' items for a given day (read-only) ────────
  function renderOthersDay(day: number) {
    if (!showAll || othersData.length === 0) return null;
    const relevant = othersData.filter(od =>
      od.habits.some(h => habitScheduleDays(h).includes(day)) ||
      od.reminders.some(r => reminderScheduleDays(r).includes(day)) ||
      od.items.some(i => i.dayOfWeek === day)
    );
    if (relevant.length === 0) return null;
    return (
      <>
        {relevant.map(od => (
          <div key={od.contact.id} className="mt-1.5">
            <div className="flex items-center gap-1.5 mb-1">
              <div className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                style={{ backgroundColor: od.contact.avatarColor ?? "#6366f1" }}>
                {od.contact.firstName[0]}
              </div>
              <p className="text-[10px] text-gray-600 font-medium uppercase tracking-wider">{od.contact.firstName}</p>
            </div>
            {od.habits.filter(h => habitScheduleDays(h).includes(day)).map(h => (
              <div key={`oh-${od.contact.id}-${h.id}`} className="flex items-center gap-2 mb-1 pl-2 pr-3 py-1.5 rounded-r-lg bg-emerald-500/4 border-l-2 border-emerald-500/25 opacity-70">
                <svg className="w-3 h-3 shrink-0 text-emerald-500/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-xs text-emerald-200/50 truncate flex-1">{h.title}</p>
              </div>
            ))}
            {od.reminders.filter(r => reminderScheduleDays(r).includes(day)).map(r => (
              <div key={`or-${od.contact.id}-${r.id}`} className="flex items-center gap-2 mb-1 pl-2 pr-3 py-1.5 rounded-r-lg bg-amber-500/4 border-l-2 border-amber-500/25 opacity-70">
                <svg className="w-3 h-3 shrink-0 text-amber-500/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <p className="text-xs text-amber-200/50 truncate flex-1">{r.description}</p>
                {r.reminderTime && <p className="text-xs text-amber-500/40 shrink-0 tabular-nums">{fmt12(r.reminderTime)}</p>}
              </div>
            ))}
            {od.items.filter(i => i.dayOfWeek === day).map(item => (
              <div key={`oi-${od.contact.id}-${item.id}`}
                style={{ borderLeft: "2px solid rgba(124,58,237,0.3)" }}
                className="flex items-center gap-2 bg-white/2 rounded-r-lg pl-2 pr-3 py-2 mb-1 opacity-70">
                <div className="flex-1 min-w-0">
                  <p className={`text-sm truncate ${item.done ? "line-through text-gray-600" : "text-gray-400"}`}>{item.title}</p>
                  {(item.startTime || item.endTime) && (
                    <p className="text-xs text-gray-700 mt-0.5">{[item.startTime, item.endTime].filter(Boolean).join(" – ")}</p>
                  )}
                </div>
                {item.done && (
                  <div className="w-5 h-5 rounded-full bg-violet-600/30 border-2 border-violet-600/40 flex items-center justify-center shrink-0">
                    <svg className="w-2 h-2 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/>
                    </svg>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </>
    );
  }

  // ── Plain function (not a component) — renders one day's reminders + items ───
  function renderDay(day: number) {
    return (
      <>
        {(habitsByDay[day] ?? []).map(h => (
          <div key={`h-${h.id}`} className="flex items-center gap-2 mb-1 pl-2 pr-3 py-1.5 rounded-r-lg bg-emerald-500/6 border-l-2 border-emerald-500/40">
            <svg className="w-3 h-3 shrink-0 text-emerald-500/70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-xs text-emerald-200/70 truncate flex-1">{h.title}</p>
          </div>
        ))}
        {(remindersByDay[day] ?? []).map(r => (
          <div key={`r-${r.id}`} className="flex items-center gap-2 mb-1 pl-2 pr-3 py-1.5 rounded-r-lg bg-amber-500/6 border-l-2 border-amber-500/40">
            <svg className="w-3 h-3 shrink-0 text-amber-500/70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            <p className="text-xs text-amber-200/70 truncate flex-1">{r.description}</p>
            {r.reminderTime && <p className="text-xs text-amber-500/50 shrink-0 tabular-nums">{fmt12(r.reminderTime)}</p>}
          </div>
        ))}
        <div className="mb-1" onDragOver={e => e.preventDefault()} onDrop={e => onDrop(e, day)}>
          {(byDay[day] ?? []).map(item => (
            <div key={item.id} className="relative mb-1">
              {dropIndicator?.id === item.id && dropIndicator.position === 'before' && (
                <div className="absolute -top-0.5 left-0 right-0 h-0.5 bg-violet-400 rounded-full z-10" style={{ boxShadow: "0 0 8px 2px rgba(167,139,250,0.8)" }} />
              )}
              <div draggable onDragStart={() => onDragStart(item.id)} onDragOver={e => onDragOver(e, item.id)} onDragEnd={cleanup}
                style={{ borderLeft: `2px solid ${item.priority ? PRIORITY_META[item.priority].color : "#7c3aed"}` }}
                className="flex items-center gap-2 bg-white/4 hover:bg-white/6 rounded-r-lg pl-2 pr-3 py-2 group transition-colors cursor-grab active:cursor-grabbing">
                <svg viewBox="0 0 8 14" className="w-2.5 h-3.5 shrink-0 text-gray-700 opacity-0 group-hover:opacity-100 transition-opacity" fill="currentColor">
                  <circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/>
                  <circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/>
                  <circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/>
                </svg>
                <button onClick={() => cyclePriority(item)} title={item.priority ? `Priority: ${PRIORITY_META[item.priority].label}` : "Set priority"}
                  className="shrink-0 w-4 h-4 flex items-center justify-center rounded-sm transition-all hover:scale-110"
                  style={item.priority ? { color: PRIORITY_META[item.priority].color } : { color: "rgba(255,255,255,0.15)" }}>
                  <svg viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3"><path d="M2 2h10l-3 4 3 4H2V2z"/></svg>
                </button>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm truncate ${item.done ? "line-through text-gray-500" : "text-gray-200"}`}>{item.title}</p>
                  {(item.startTime || item.endTime) && (
                    <p className="text-xs text-gray-600 mt-0.5">{[item.startTime, item.endTime].filter(Boolean).join(" – ")}</p>
                  )}
                </div>
                <button onClick={() => del(item.id)} className="text-gray-700 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-xs shrink-0">✕</button>
                <button onClick={() => toggleDone(item)} title={item.done ? "Mark incomplete" : "Mark complete"}
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${item.done ? "bg-violet-600 border-violet-600" : "border-white/25 hover:border-violet-400"}`}>
                  {item.done && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/></svg>}
                </button>
              </div>
              {dropIndicator?.id === item.id && dropIndicator.position === 'after' && (
                <div className="absolute -bottom-0.5 left-0 right-0 h-0.5 bg-violet-400 rounded-full z-10" style={{ boxShadow: "0 0 8px 2px rgba(167,139,250,0.8)" }} />
              )}
            </div>
          ))}
        </div>
      </>
    );
  }

  // ── Derived values for day/month views ────────────────────────────────────────
  const todayJs = new Date();
  const todaySchedDay = jsToScheduleDay(todayJs.getDay());

  const viewDate = new Date();
  viewDate.setDate(viewDate.getDate() + dayOffset);
  const viewSchedDay = jsToScheduleDay(viewDate.getDay());
  const isToday = dayOffset === 0;
  const dayLabel = isToday ? "Today" : viewDate.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  const monthBase = new Date(todayJs.getFullYear(), todayJs.getMonth() + monthOffset, 1);
  const monthYear = monthBase.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const firstDow = monthBase.getDay();
  const daysInMonth = new Date(monthBase.getFullYear(), monthBase.getMonth() + 1, 0).getDate();
  const gridStart = (firstDow + 6) % 7; // Mon-aligned
  const totalCells = Math.ceil((gridStart + daysInMonth) / 7) * 7;

  const tabBtn = (id: "day" | "week" | "month", label: string) => (
    <button key={id} onClick={() => setCalView(id)}
      className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${calView === id ? "bg-violet-600/30 text-violet-300 border border-violet-500/20" : "text-gray-500 hover:text-gray-200 hover:bg-white/5"}`}>
      {label}
    </button>
  );

  const navBtn = (onClick: () => void, dir: "left" | "right") => (
    <button onClick={onClick} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-500 hover:text-white hover:bg-white/8 transition-all">
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        {dir === "left"
          ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7"/>
          : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>}
      </svg>
    </button>
  );

  return (
    <>
    {celebrating && <CelebrationOverlay onDone={() => setCelebrating(false)} />}
    <div className="space-y-3">
      {/* ── View switcher + household toggle ── */}
      <div className="flex items-center justify-between border-b border-white/8 pb-3">
        <div className="flex items-center gap-1">
          {tabBtn("day", "Day")}
          {tabBtn("week", "Week")}
          {tabBtn("month", "Month")}
        </div>
        {allContacts && allContacts.filter(c => c.id !== contactId).length > 0 && (
          <button
            onClick={() => setShowAll(v => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all border ${
              showAll
                ? "bg-violet-600/20 text-violet-300 border-violet-500/25"
                : "text-gray-500 hover:text-gray-300 hover:bg-white/5 border-transparent"
            }`}
          >
            <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            Everyone
            {othersLoading && <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse shrink-0" />}
          </button>
        )}
      </div>

      {/* ── DAY VIEW ── */}
      {calView === "day" && (
        <div>
          <div className="flex items-center justify-between mb-4">
            {navBtn(() => setDayOffset(dayOffset - 1), "left")}
            <div className="text-center">
              <p className="text-sm font-semibold text-white">{dayLabel}</p>
              {!isToday && <button onClick={() => setDayOffset(0)} className="text-xs text-violet-400 hover:text-violet-300 transition-all">← Today</button>}
            </div>
            {navBtn(() => setDayOffset(dayOffset + 1), "right")}
          </div>
          <div className="mb-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{DOW_LABELS[viewSchedDay]}</p>
          </div>
          {((byDay[viewSchedDay] ?? []).length > 0 || (remindersByDay[viewSchedDay] ?? []).length > 0 || (habitsByDay[viewSchedDay] ?? []).length > 0)
            ? renderDay(viewSchedDay)
            : <p className="text-sm text-gray-600 text-center py-8 italic">Nothing scheduled</p>}
          {renderOthersDay(viewSchedDay)}
        </div>
      )}

      {/* ── WEEK VIEW ── */}
      {calView === "week" && (
        <div className="space-y-0">
          {[1,2,3,4,5,6,7].map(day => (
            <div key={day} onDragOver={e => onDayDragOver(e, day)} onDrop={e => onDrop(e, day)}
              className={`rounded-xl transition-colors ${dragOverDay === day && dragId.current !== null ? "bg-violet-500/8 ring-1 ring-violet-500/20" : ""}`}>
              <div className="py-2">
                <p className={`text-xs font-semibold uppercase tracking-wider ${day === todaySchedDay ? "text-violet-400" : "text-gray-400"}`}>
                  {DOW_LABELS[day]}{day === todaySchedDay ? " · today" : ""}
                </p>
              </div>
              {renderDay(day)}
              {renderOthersDay(day)}
            </div>
          ))}
        </div>
      )}

      {/* ── MONTH VIEW ── */}
      {calView === "month" && (
        <div>
          <div className="flex items-center justify-between mb-4">
            {navBtn(() => setMonthOffset(monthOffset - 1), "left")}
            <p className="text-sm font-semibold text-white">{monthYear}</p>
            {navBtn(() => setMonthOffset(monthOffset + 1), "right")}
          </div>
          <div className="grid grid-cols-7 mb-1">
            {["M","T","W","T","F","S","S"].map((d, i) => (
              <p key={i} className="text-center text-xs text-gray-600 font-medium py-1">{d}</p>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px">
            {Array.from({ length: totalCells }).map((_, idx) => {
              const dayNum = idx - gridStart + 1;
              if (dayNum < 1 || dayNum > daysInMonth) return <div key={idx} />;
              const cellDate = new Date(monthBase.getFullYear(), monthBase.getMonth(), dayNum);
              const cellSched = jsToScheduleDay(cellDate.getDay());
              const cellItems = byDay[cellSched] ?? [];
              const cellRems = remindersByDay[cellSched] ?? [];
              const cellHabits = habitsByDay[cellSched] ?? [];
              const isCurrentDay = monthOffset === 0 && dayNum === todayJs.getDate();
              const total = cellItems.length + cellRems.length + cellHabits.length;
              let shown = 0;
              return (
                <div key={idx} className={`min-h-[64px] rounded-lg p-1.5 ${isCurrentDay ? "bg-violet-600/10 ring-1 ring-violet-500/30" : "bg-white/2 hover:bg-white/4"}`}>
                  <p className={`text-xs font-medium mb-1 ${isCurrentDay ? "text-violet-400" : "text-gray-500"}`}>{dayNum}</p>
                  <div className="space-y-0.5">
                    {cellHabits.slice(0, 1).map(h => { shown++; return (
                      <p key={`h-${h.id}`} className="text-[10px] leading-tight text-emerald-300/70 truncate">{h.title}</p>
                    );})}
                    {cellRems.slice(0, Math.max(0, 2 - shown)).map(r => { shown++; return (
                      <p key={`r-${r.id}`} className="text-[10px] leading-tight text-amber-300/70 truncate">{r.description}</p>
                    );})}
                    {cellItems.slice(0, Math.max(0, 3 - shown)).map(it => (
                      <p key={it.id} className={`text-[10px] leading-tight truncate ${it.done ? "text-gray-600 line-through" : "text-gray-300/80"}`}>{it.title}</p>
                    ))}
                    {total > 3 && <p className="text-[10px] text-gray-600">+{total - 3} more</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-4 mt-3 pt-3 border-t border-white/5">
            <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400/60 shrink-0"/><p className="text-xs text-gray-600">Habits</p></div>
            <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400/60 shrink-0"/><p className="text-xs text-gray-600">Reminders</p></div>
            <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-gray-400/40 shrink-0"/><p className="text-xs text-gray-600">Schedule items</p></div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}

// ── Goals & Habits helpers ─────────────────────────────────────────────────────
const WEEKDAY_LABELS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const ORDINAL = (n: number) => n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;

function frequencyLabel(habit: Habit): string {
  const cfg = habit.frequencyConfig;
  switch (habit.frequencyType) {
    case "daily": return "Every day";
    case "weekly": return `Every ${WEEKDAY_LABELS[cfg?.day ?? 1]}`;
    case "multiple_weekly": return `${cfg?.count ?? 3}× per week`;
    case "specific_days": return (cfg?.days ?? []).map(d => WEEKDAY_LABELS[d]).join(" · ") || "No days set";
    case "monthly": return `Every month on the ${ORDINAL(cfg?.day ?? 1)}`;
    case "last_weekday_of_month": return `Last ${WEEKDAY_LABELS[cfg?.weekday ?? 2]} of every month`;
    default: return habit.frequencyType;
  }
}

function isScheduledOnDate(habit: Habit, d: Date): boolean {
  const cfg = habit.frequencyConfig;
  const dow = d.getDay();
  const dom = d.getDate();
  switch (habit.frequencyType) {
    case "daily": return true;
    case "weekly": return dow === (cfg?.day ?? 1);
    case "specific_days": return (cfg?.days ?? []).includes(dow);
    case "monthly": return dom === (cfg?.day ?? 1);
    case "last_weekday_of_month": {
      if (dow !== (cfg?.weekday ?? 2)) return false;
      const nxt = new Date(d); nxt.setDate(nxt.getDate() + 7);
      return nxt.getMonth() !== d.getMonth();
    }
    case "multiple_weekly": return false; // no specific days
    default: return false;
  }
}

function computeStreak(habit: Habit, completions: HabitCompletion[]): number {
  if (habit.frequencyType === "multiple_weekly") {
    // Show completions in current week (Sun–Sat)
    const today = new Date(); today.setHours(0,0,0,0);
    const sun = new Date(today); sun.setDate(today.getDate() - today.getDay());
    const sunStr = sun.toISOString().slice(0,10);
    const todStr = today.toISOString().slice(0,10);
    return completions.filter(c => c.habitId === habit.id && c.completedDate >= sunStr && c.completedDate <= todStr).length;
  }
  const done = new Set(completions.filter(c => c.habitId === habit.id).map(c => c.completedDate));
  const today = new Date(); today.setHours(0,0,0,0);
  let streak = 0;
  const d = new Date(today);
  for (let i = 0; i < 365; i++) {
    const dateStr = d.toISOString().slice(0,10);
    if (isScheduledOnDate(habit, d)) {
      if (done.has(dateStr)) {
        streak++;
      } else if (i === 0) {
        // Today not yet done — don't break streak; just skip
      } else {
        break;
      }
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

// ── Goals Sub-tab ─────────────────────────────────────────────────────────────
function GoalsSubTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [gTitle, setGTitle] = useState("");
  const [gDesc, setGDesc] = useState("");
  const [gDate, setGDate] = useState("");
  const [gTags, setGTags] = useState<string[]>([]);
  const [gSaving, setGSaving] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/goals`, { credentials: "include" })
      .then(r => r.json()).then(d => setGoals(d.goals ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  async function addGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!gTitle.trim()) return;
    setGSaving(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/goals`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: gTitle.trim(), description: gDesc.trim() || undefined, targetDate: gDate || undefined, tags: gTags.length ? gTags : undefined }),
    });
    const data = await res.json();
    if (data.goal) { setGoals(g => [...g, data.goal]); setGTitle(""); setGDesc(""); setGDate(""); setGTags([]); setShowGoalForm(false); }
    setGSaving(false);
  }

  async function updateGoalStatus(id: number, status: string) {
    const res = await fetch(`${BASE}api/contacts/${contactId}/goals/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (data.goal) setGoals(g => g.map(x => x.id === id ? data.goal : x));
  }

  async function deleteGoal(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/goals/${id}`, { method: "DELETE", credentials: "include" });
    setGoals(g => g.filter(x => x.id !== id));
  }

  const STATUS_COLORS: Record<string, string> = {
    active: "text-cyan-400 border-cyan-500/20 bg-cyan-500/10",
    achieved: "text-green-400 border-green-500/20 bg-green-500/10",
    dropped: "text-gray-500 border-white/10 bg-white/5",
  };
  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";
  const selectCls = "bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors";

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-200">Goals</h3>
          <p className="text-xs text-gray-600 mt-0.5">Things to achieve by a date</p>
        </div>
        <button onClick={() => setShowGoalForm(v => !v)}
          className="text-xs px-3 py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/20 transition-all">
          {showGoalForm ? "Cancel" : "+ Add goal"}
        </button>
      </div>

      {showGoalForm && (
        <form onSubmit={addGoal} className="mb-4 bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
          <input value={gTitle} onChange={e => setGTitle(e.target.value)} placeholder="Goal title…" required className={inputCls} />
          <textarea value={gDesc} onChange={e => setGDesc(e.target.value)} placeholder="Description (optional)" rows={2} className={inputCls + " resize-none"} />
          <div className="flex items-center gap-3">
            <label className="text-xs text-gray-500 whitespace-nowrap">Achieve by</label>
            <input type="date" value={gDate} onChange={e => setGDate(e.target.value)} className={selectCls} />
          </div>
          <TagPicker BASE={BASE} value={gTags} onChange={setGTags} />
          <button type="submit" disabled={gSaving || !gTitle.trim()}
            className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">
            {gSaving ? "Saving…" : "Create goal"}
          </button>
        </form>
      )}

      {goals.length === 0 && !showGoalForm && <p className="text-sm text-gray-600 text-center py-4">No goals yet.</p>}
      <div className="space-y-2">
        {goals.map(g => (
          <div key={g.id} className={`bg-white/3 border border-white/8 rounded-xl px-4 py-3 flex items-start gap-3 transition-opacity ${g.status === "dropped" ? "opacity-50" : ""}`}>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-200 font-medium">{g.title}</p>
              {g.description && <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{g.description}</p>}
              {g.targetDate && (
                <p className="text-xs text-gray-600 mt-1">🎯 Achieve by <span className="text-gray-400">{new Date(g.targetDate + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span></p>
              )}
              <TagChips tags={(g as any).tags} className="mt-2" />
              <div className="flex gap-1 mt-2.5">
                {(["active","achieved","dropped"] as const).map(s => (
                  <button key={s} onClick={() => updateGoalStatus(g.id, s)}
                    className={`text-xs px-2.5 py-0.5 rounded-lg border transition-all capitalize ${g.status === s ? STATUS_COLORS[s] : "text-gray-600 border-white/8 hover:text-gray-300"}`}>
                    {s === "achieved" ? "✓ Achieved" : s === "dropped" ? "Dropped" : "Active"}
                  </button>
                ))}
              </div>
            </div>
            <button onClick={() => deleteGoal(g.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all mt-0.5 shrink-0">✕</button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Habits Sub-tab ─────────────────────────────────────────────────────────────
function HabitsSubTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHabitForm, setShowHabitForm] = useState(false);
  const [hTitle, setHTitle] = useState("");
  const [hDesc, setHDesc] = useState("");
  const [hTags, setHTags] = useState<string[]>([]);
  const [freqType, setFreqType] = useState<FrequencyType>("daily");
  const [freqDay, setFreqDay] = useState(1);
  const [freqCount, setFreqCount] = useState(3);
  const [freqDays, setFreqDays] = useState<number[]>([1,3,5]);
  const [freqMonthDay, setFreqMonthDay] = useState(1);
  const [freqWeekday, setFreqWeekday] = useState(2);
  const [hSaving, setHSaving] = useState(false);

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/habits`, { credentials: "include" })
      .then(r => r.json()).then(d => { setHabits(d.habits ?? []); setCompletions(d.completions ?? []); })
      .finally(() => setLoading(false));
  }, [contactId, BASE]);

  function buildFreqConfig(): FrequencyConfig {
    switch (freqType) {
      case "weekly": return { day: freqDay };
      case "multiple_weekly": return { count: freqCount };
      case "specific_days": return { days: freqDays };
      case "monthly": return { day: freqMonthDay };
      case "last_weekday_of_month": return { weekday: freqWeekday };
      default: return null;
    }
  }

  async function addHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!hTitle.trim()) return;
    setHSaving(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/habits`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: hTitle.trim(), description: hDesc.trim() || undefined, frequencyType: freqType, frequencyConfig: buildFreqConfig(), tags: hTags.length ? hTags : undefined }),
    });
    const data = await res.json();
    if (data.habit) { setHabits(h => [...h, data.habit]); setHTitle(""); setHDesc(""); setFreqType("daily"); setHTags([]); setShowHabitForm(false); }
    setHSaving(false);
  }

  async function deleteHabit(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/habits/${id}`, { method: "DELETE", credentials: "include" });
    setHabits(h => h.filter(x => x.id !== id));
    setCompletions(c => c.filter(x => x.habitId !== id));
  }

  async function toggleComplete(habitId: number) {
    const today = new Date().toISOString().slice(0,10);
    const res = await fetch(`${BASE}api/contacts/${contactId}/habits/${habitId}/complete`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: today }),
    });
    const data = await res.json();
    if (data.completed) {
      setCompletions(c => [...c, { id: data.completion.id, habitId, completedDate: today, createdAt: new Date().toISOString() }]);
    } else {
      setCompletions(c => c.filter(x => !(x.habitId === habitId && x.completedDate === today)));
    }
  }

  const todayStr = new Date().toISOString().slice(0,10);
  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";
  const selectCls = "bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors";

  if (loading) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-200">Habits</h3>
          <p className="text-xs text-gray-600 mt-0.5">Recurring actions to track &amp; build streaks</p>
        </div>
        <button onClick={() => setShowHabitForm(v => !v)}
          className="text-xs px-3 py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/20 transition-all">
          {showHabitForm ? "Cancel" : "+ Add habit"}
        </button>
      </div>

      {showHabitForm && (
        <form onSubmit={addHabit} className="mb-4 bg-white/3 border border-white/8 rounded-xl p-4 space-y-3">
          <input value={hTitle} onChange={e => setHTitle(e.target.value)} placeholder="Habit name…" required className={inputCls} />
          <textarea value={hDesc} onChange={e => setHDesc(e.target.value)} placeholder="Description (optional)" rows={2} className={inputCls + " resize-none"} />
          <div className="space-y-2">
            <label className="text-xs text-gray-500">How often?</label>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                ["daily", "Every day"],
                ["weekly", "Every week"],
                ["multiple_weekly", "Multiple times a week"],
                ["specific_days", "Specific days"],
                ["monthly", "Every month"],
                ["last_weekday_of_month", "Last ___ of month"],
              ] as [FrequencyType, string][]).map(([val, label]) => (
                <button type="button" key={val} onClick={() => setFreqType(val)}
                  className={`px-3 py-2 rounded-xl text-xs border text-left transition-all ${freqType === val ? "bg-violet-600/20 border-violet-500/30 text-violet-300" : "border-white/10 text-gray-500 hover:text-gray-300 hover:border-white/20"}`}>
                  {label}
                </button>
              ))}
            </div>
            {freqType === "weekly" && (
              <div className="flex gap-1.5 flex-wrap pt-1">
                {WEEKDAY_LABELS.map((lbl, i) => (
                  <button type="button" key={i} onClick={() => setFreqDay(i)}
                    className={`px-2.5 py-1 rounded-lg text-xs border transition-all ${freqDay === i ? "bg-violet-600/20 border-violet-500/30 text-violet-300" : "border-white/10 text-gray-500 hover:text-gray-300"}`}>
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            {freqType === "multiple_weekly" && (
              <div className="flex items-center gap-3 pt-1">
                <label className="text-xs text-gray-500">Times per week:</label>
                <div className="flex gap-1">
                  {[2,3,4,5,6].map(n => (
                    <button type="button" key={n} onClick={() => setFreqCount(n)}
                      className={`w-8 h-8 rounded-lg text-xs border transition-all ${freqCount === n ? "bg-violet-600/20 border-violet-500/30 text-violet-300" : "border-white/10 text-gray-500 hover:text-gray-300"}`}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {freqType === "specific_days" && (
              <div className="flex gap-1.5 flex-wrap pt-1">
                {WEEKDAY_LABELS.map((lbl, i) => (
                  <button type="button" key={i}
                    onClick={() => setFreqDays(d => d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort())}
                    className={`px-2.5 py-1 rounded-lg text-xs border transition-all ${freqDays.includes(i) ? "bg-violet-600/20 border-violet-500/30 text-violet-300" : "border-white/10 text-gray-500 hover:text-gray-300"}`}>
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            {freqType === "monthly" && (
              <div className="flex items-center gap-3 pt-1">
                <label className="text-xs text-gray-500">Day of month:</label>
                <select value={freqMonthDay} onChange={e => setFreqMonthDay(Number(e.target.value))} className={selectCls}>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map(n => (
                    <option key={n} value={n}>{ORDINAL(n)}</option>
                  ))}
                </select>
              </div>
            )}
            {freqType === "last_weekday_of_month" && (
              <div className="flex items-center gap-3 pt-1">
                <label className="text-xs text-gray-500">Last:</label>
                <div className="flex gap-1.5 flex-wrap">
                  {WEEKDAY_LABELS.map((lbl, i) => (
                    <button type="button" key={i} onClick={() => setFreqWeekday(i)}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-all ${freqWeekday === i ? "bg-violet-600/20 border-violet-500/30 text-violet-300" : "border-white/10 text-gray-500 hover:text-gray-300"}`}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <TagPicker BASE={BASE} value={hTags} onChange={setHTags} />
          <button type="submit" disabled={hSaving || !hTitle.trim()}
            className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">
            {hSaving ? "Saving…" : "Create habit"}
          </button>
        </form>
      )}

      {habits.length === 0 && !showHabitForm && <p className="text-sm text-gray-600 text-center py-4">No habits yet.</p>}
      <div className="space-y-2">
        {habits.map(h => {
          const doneToday = completions.some(c => c.habitId === h.id && c.completedDate === todayStr);
          const streak = computeStreak(h, completions);
          const isMulti = h.frequencyType === "multiple_weekly";
          const targetCount = (h.frequencyConfig as { count?: number })?.count ?? 3;
          return (
            <div key={h.id} className={`bg-white/3 border rounded-xl px-4 py-3 flex items-start gap-3 transition-all ${doneToday ? "border-green-500/20 bg-green-500/5" : "border-white/8"}`}>
              <button onClick={() => toggleComplete(h.id)}
                className={`mt-0.5 shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${doneToday ? "border-green-500 bg-green-500 text-white" : "border-white/20 hover:border-violet-400"}`}>
                {doneToday && <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/></svg>}
              </button>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium transition-all ${doneToday ? "text-green-300" : "text-gray-200"}`}>{h.title}</p>
                {h.description && <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{h.description}</p>}
                <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                  <span className="text-xs text-gray-600">{frequencyLabel(h)}</span>
                  {isMulti ? (
                    <span className="text-xs text-orange-400">🔥 {streak}/{targetCount} this week</span>
                  ) : streak > 0 ? (
                    <span className="text-xs text-orange-400">🔥 {streak} day streak</span>
                  ) : null}
                </div>
                <TagChips tags={(h as any).tags} className="mt-1.5" />
              </div>
              <button onClick={() => deleteHabit(h.id)} className="text-xs text-gray-600 hover:text-red-400 transition-all mt-0.5 shrink-0">✕</button>
            </div>
          );
        })}
      </div>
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
  if (r.frequency === "biweekly" && r.dayOfWeek != null)
    return `Every other ${DAY_NAMES[r.dayOfWeek]}${r.referenceDate ? ` (starting ${new Date(r.referenceDate + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })})` : ""}${r.reminderTime ? ` at ${fmt12(r.reminderTime)}` : ""}`;
  if (r.frequency === "specific_days" && r.daysOfWeek)
    return `${r.daysOfWeek.split(",").map(d => DAY_NAMES[Number(d)]?.slice(0,3)).join(" · ")}${r.reminderTime ? ` at ${fmt12(r.reminderTime)}` : ""}`;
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
/** Returns the ISO date (YYYY-MM-DD) of the next occurrence of `weekday` (0=Sun). */
function nextWeekday(weekday: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const diff = (weekday - d.getDay() + 7) % 7 || 7; // 0 means today → push to next week
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

type ReminderType = "once" | "daily" | "weekly" | "biweekly" | "specific_days" | "monthly";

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
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 3, 5]); // Mon/Wed/Fri default
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [biweeklyDay, setBiweeklyDay] = useState(2); // Tuesday default
  const [biweeklyStart, setBiweeklyStart] = useState(() => nextWeekday(2)); // next Tuesday
  const [delivery, setDelivery] = useState<"text" | "email" | "both">("text");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [romyDialog, setRomyDialog] = useState<{ question: string; proposedTime: string; proposedDate: string } | null>(null);
  const [romyAnswer, setRomyAnswer] = useState("");
  const [romyResolving, setRomyResolving] = useState(false);
  const [romyExplanation, setRomyExplanation] = useState<string | null>(null);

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

  // Builds the reminder body and POSTs to the API
  async function doSave(resolvedDate: string, resolvedTime: string) {
    setSaving(true); setError(null);
    const body: Record<string, unknown> = {
      owner: ownerName.toLowerCase(),
      description: description.trim(),
      deliveryChannel: delivery,
      tags: tags.length > 0 ? tags : undefined,
    };
    if (type === "once") {
      body.isOneTime = true;
      body.dueAt = new Date(`${resolvedDate}T${resolvedTime}:00`).toISOString();
    } else {
      body.isOneTime = false;
      body.frequency = type;
      body.reminderTime = resolvedTime;
      if (type === "weekly") body.dayOfWeek = dayOfWeek;
      if (type === "biweekly") { body.dayOfWeek = biweeklyDay; body.referenceDate = biweeklyStart; }
      if (type === "specific_days") body.daysOfWeek = selectedDays;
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
    if ((type === "daily" || type === "weekly" || type === "biweekly" || type === "specific_days" || type === "monthly") && !resolvedTime) { setError("Please set a time of day."); return; }
    if (type === "specific_days" && selectedDays.length === 0) { setError("Please select at least one day."); return; }
    if (type === "biweekly" && !biweeklyStart) { setError("Please choose a starting date."); return; }

    // ── Smart scheduling check (one-time reminders only) ─────────────────────
    if (type === "once" && resolvedTime && description.trim().length > 3) {
      setAnalyzing(true);
      try {
        const r = await fetch(`${BASE}api/ai/schedule-suggest`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: description.trim(), proposedTime: resolvedTime, proposedDate: resolvedDate }),
        });
        if (r.ok) {
          const data = await r.json();
          if (data.shouldAsk && data.question) {
            setRomyDialog({ question: data.question, proposedTime: resolvedTime, proposedDate: resolvedDate });
            setRomyAnswer(""); setRomyExplanation(null);
            setAnalyzing(false);
            return; // wait for user to answer Romy's question
          }
        }
      } catch { /* AI unavailable — fall through */ }
      setAnalyzing(false);
    }

    await doSave(resolvedDate, resolvedTime);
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
        <div className="flex gap-1.5 flex-wrap">
          {([
            ["once", "One-time"],
            ["daily", "Daily"],
            ["weekly", "Weekly"],
            ["biweekly", "Every other week"],
            ["specific_days", "Specific days"],
            ["monthly", "Monthly"],
          ] as [ReminderType, string][]).map(([t, label]) => (
            <button key={t} type="button" className={typeBtnCls(type === t)} onClick={() => setType(t)}>
              {label}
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

      {type === "biweekly" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Day of week</label>
            <div className="flex gap-1">
              {DAY_NAMES.map((name, i) => (
                <button key={i} type="button"
                  className={`flex-1 py-1.5 text-xs rounded-lg transition-colors ${biweeklyDay === i ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}
                  onClick={() => { setBiweeklyDay(i); setBiweeklyStart(nextWeekday(i)); }}
                >
                  {name.slice(0,2)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">
              Starting from <span className="normal-case text-gray-600">(first firing date)</span>
            </label>
            <input type="date" className={selCls} value={biweeklyStart}
              min={new Date().toISOString().slice(0,10)}
              onChange={e => setBiweeklyStart(e.target.value)} />
            <p className="text-xs text-gray-600 mt-1.5">
              Will fire every other {DAY_NAMES[biweeklyDay]} starting{" "}
              {biweeklyStart ? new Date(biweeklyStart + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—"}
            </p>
          </div>
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Time</label>
            <input type="time" className={selCls} value={time} onChange={e => setTime(e.target.value)} />
          </div>
        </div>
      )}

      {type === "specific_days" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Days</label>
            <div className="flex gap-1">
              {DAY_NAMES.map((name, i) => {
                const on = selectedDays.includes(i);
                return (
                  <button key={i} type="button"
                    className={`flex-1 py-1.5 text-xs rounded-lg transition-colors ${on ? "bg-purple-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}
                    onClick={() => setSelectedDays(d => on ? d.filter(x => x !== i) : [...d, i].sort())}
                  >
                    {name.slice(0,2)}
                  </button>
                );
              })}
            </div>
            {selectedDays.length > 0 && (
              <p className="text-xs text-gray-500 mt-1.5">
                Fires every {selectedDays.map(d => DAY_NAMES[d]).join(", ")}
              </p>
            )}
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

      {/* Tags */}
      <div>
        <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">Tags <span className="normal-case text-gray-600">(optional — for reports)</span></label>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {tags.map(tag => (
              <span key={tag} className="flex items-center gap-1 px-2.5 py-1 bg-purple-600/20 border border-purple-500/30 rounded-full text-xs text-purple-300">
                {tag}
                <button type="button" onClick={() => setTags(t => t.filter(x => x !== tag))} className="text-purple-400 hover:text-white transition-colors leading-none">×</button>
              </span>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            className={`${inputCls} flex-1`}
            placeholder='e.g. "Mikenzies EOD Report" or "chores"'
            value={tagInput}
            onChange={e => setTagInput(e.target.value)}
            onKeyDown={e => {
              if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
                e.preventDefault();
                const t = tagInput.trim().replace(/,$/, "");
                if (t && !tags.includes(t)) setTags(prev => [...prev, t]);
                setTagInput("");
              }
            }}
          />
          <button type="button"
            onClick={() => {
              const t = tagInput.trim().replace(/,$/, "");
              if (t && !tags.includes(t)) setTags(prev => [...prev, t]);
              setTagInput("");
            }}
            disabled={!tagInput.trim()}
            className="px-3 py-2 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white disabled:opacity-30 transition-colors border border-white/10"
          >
            Add
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {/* ── Romy Smart Scheduling Dialog ─────────────────────────────────── */}
      {romyDialog && (
        <div className="bg-violet-950/60 border border-violet-500/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-8 h-8 rounded-full bg-violet-600/30 border border-violet-500/40 flex items-center justify-center text-sm">✦</div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-violet-300 mb-1">Romy asks</p>
              <p className="text-sm text-gray-200 leading-relaxed">{romyDialog.question}</p>
              {romyExplanation && (
                <p className="text-xs text-violet-300 mt-2 italic">{romyExplanation}</p>
              )}
            </div>
          </div>
          <textarea
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm resize-none focus:outline-none focus:border-violet-500 transition-colors"
            rows={2}
            placeholder="e.g. The flight is at 12pm, I need to leave around 10am"
            value={romyAnswer}
            onChange={e => setRomyAnswer(e.target.value)}
            autoFocus
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setRomyDialog(null); doSave(romyDialog.proposedDate, romyDialog.proposedTime); }}
              className="flex-1 py-2 text-xs text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors"
            >
              Keep {romyDialog.proposedTime}
            </button>
            <button
              type="button"
              disabled={!romyAnswer.trim() || romyResolving}
              onClick={async () => {
                setRomyResolving(true);
                try {
                  const r = await fetch(`${BASE}api/ai/schedule-suggest`, {
                    method: "POST", credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      description: description.trim(),
                      proposedTime: romyDialog.proposedTime,
                      proposedDate: romyDialog.proposedDate,
                      question: romyDialog.question,
                      answer: romyAnswer.trim(),
                    }),
                  });
                  const data = await r.json();
                  const finalTime = data.adjustedTime ?? romyDialog.proposedTime;
                  const finalDate = data.adjustedDate ?? romyDialog.proposedDate;
                  if (data.explanation) setRomyExplanation(data.explanation);
                  setRomyResolving(false);
                  setRomyDialog(null);
                  await doSave(finalDate, finalTime);
                } catch {
                  setRomyResolving(false);
                  setRomyDialog(null);
                  await doSave(romyDialog.proposedDate, romyDialog.proposedTime);
                }
              }}
              className="flex-1 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40 rounded-xl transition-colors"
            >
              {romyResolving ? "Thinking…" : "Update time →"}
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel}
          className="flex-1 py-2.5 text-sm text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors">
          Cancel
        </button>
        <button type="submit" disabled={saving || analyzing || !!romyDialog}
          className="flex-1 py-2.5 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 rounded-xl transition-colors">
          {analyzing ? "Romy is thinking…" : saving ? "Saving…" : "Set reminder"}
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
  // Set of reminder IDs that have an active (not done) todo for today
  const [activeTodoReminderIds, setActiveTodoReminderIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    Promise.all([
      fetch(`${BASE}api/contacts/${contactId}/reminders`, { credentials: "include" }).then(r => r.json()),
      fetch(`${BASE}api/contacts/${contactId}/todos`, { credentials: "include" }).then(r => r.json()),
    ]).then(([rd, td]) => {
      setReminders(rd.reminders ?? []);
      const todos: Todo[] = td.todos ?? [];
      const activeIds = new Set(
        todos
          .filter(t => !t.done && t.reminderId != null && t.reminderDate === todayStr)
          .map(t => t.reminderId as number)
      );
      setActiveTodoReminderIds(activeIds);
    }).finally(() => setLoading(false));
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

  const ReminderRow = ({ r, compact = false }: { r: Reminder; compact?: boolean }) => {
    const tagList = r.tags ? r.tags.split(",").map(t => t.trim()).filter(Boolean) : [];
    const hasActiveTodo = activeTodoReminderIds.has(r.id);
    return (
      <div className={`flex items-start gap-3 bg-white/3 border border-white/8 rounded-xl px-4 ${compact ? "py-2" : "py-3"}`}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className={compact ? "text-xs text-gray-400" : "text-sm text-gray-200 font-medium"}>{r.description}</p>
            {hasActiveTodo && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-600/15 border border-emerald-500/20 rounded-full text-xs text-emerald-400">
                📋 on todo list
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{reminderScheduleLabel(r)}</p>
          {tagList.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {tagList.map(tag => (
                <span key={tag} className="px-2 py-0.5 bg-purple-600/15 border border-purple-500/20 rounded-full text-xs text-purple-400">
                  {tag}
                </span>
              ))}
            </div>
          )}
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
  };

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
export function ContactProfile({ contact, BASE, onUpdated, onDeleted, activeTab, onTabChange, hideTabs, allContacts }: {
  contact: Contact; BASE: string;
  onUpdated: (c: Contact) => void; onDeleted: () => void;
  activeTab?: ContactTab; onTabChange?: (t: ContactTab) => void;
  hideTabs?: boolean; allContacts?: Contact[];
}) {
  const [subTabInternal, setSubTabInternal] = useState<ContactTab>(activeTab ?? "overview");
  const subTab = activeTab ?? subTabInternal;
  const setSubTab = (t: ContactTab) => { setSubTabInternal(t); onTabChange?.(t); };

  const SUB_TABS: { id: ContactTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "todos", label: "To-dos" },
    { id: "schedule", label: "Schedule" },
    { id: "goals", label: "Goals" },
    { id: "habits", label: "Habits" },
    { id: "reminders", label: "Reminders" },
    { id: "remember", label: "Remember" },
  ];

  return (
    <div>
      {/* Sub-tab nav — hidden for self contact (sidebar drives navigation instead) */}
      {!hideTabs && (
        <div data-dev-id="People.ContactProfile.SubTabNav" className="flex items-center gap-1 mb-6 flex-wrap">
          {SUB_TABS.map(t => (
            <button key={t.id} onClick={() => setSubTab(t.id)}
              data-dev-id={`People.ContactProfile.${t.id.charAt(0).toUpperCase() + t.id.slice(1)}Tab`}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                subTab === t.id ? "bg-violet-600/30 text-violet-300 border border-violet-500/20" : "text-gray-500 hover:text-gray-200 hover:bg-white/5"
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Sub-tab content */}
      <div data-dev-id="People.ContactProfile.Content" className="bg-[#13182a] border border-white/8 rounded-2xl p-6">
        {subTab === "overview" && <OverviewTab contact={contact} BASE={BASE} onUpdated={onUpdated} onDeleted={onDeleted} />}
        {subTab === "todos" && <TodosTab contactId={contact.id} BASE={BASE} />}
        {subTab === "schedule" && <ScheduleTab contactId={contact.id} BASE={BASE} allContacts={allContacts} />}
        {subTab === "goals" && <GoalsSubTab contactId={contact.id} BASE={BASE} />}
        {subTab === "habits" && <HabitsSubTab contactId={contact.id} BASE={BASE} />}
        {subTab === "reminders" && <RemindersSubTab contactId={contact.id} contact={contact} BASE={BASE} />}
        {subTab === "remember" && <RememberTab contactId={contact.id} BASE={BASE} />}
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
