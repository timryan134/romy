import { useState, useEffect } from "react";
import { TagChips, TagPicker } from "./TagPicker";

type Priority = "low" | "medium" | "high" | null;
type Task = {
  id: number;
  contactId: number;
  title: string;
  location: string | null;
  completed: boolean;
  isChore: boolean;
  dayOfWeek: number | null;
  dueDate: string | null;
  priority: Priority;
  notes: string | null;
  tags: string | null;
  createdAt: string;
};

const DOW: Record<number, string> = { 1:"Monday",2:"Tuesday",3:"Wednesday",4:"Thursday",5:"Friday",6:"Saturday",7:"Sunday" };
const DOW_SHORT: Record<number, string> = { 1:"Mon",2:"Tue",3:"Wed",4:"Thu",5:"Fri",6:"Sat",7:"Sun" };
const DAYS = [1,2,3,4,5,6,7] as const;

const PRIORITY_COLOR: Record<string, string> = {
  high: "#f87171", medium: "#fb923c", low: "#60a5fa",
};
const PRIORITY_LABEL: Record<string, string> = { high: "High", medium: "Med", low: "Low" };

function fmt(date: string) {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

const inp = "bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";
const btn = "px-3 py-1.5 rounded-lg text-xs font-medium transition-all";

export default function TasksTab({ contactId, BASE }: { contactId: number; BASE: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [fTitle, setFTitle] = useState("");
  const [fLocation, setFLocation] = useState("");
  const [fIsChore, setFIsChore] = useState(false);
  const [fDay, setFDay] = useState<number>(1);
  const [fDueDate, setFDueDate] = useState("");
  const [fPriority, setFPriority] = useState<string>("");
  const [fNotes, setFNotes] = useState("");
  const [fTags, setFTags] = useState<string[]>([]);

  useEffect(() => {
    fetch(`${BASE}api/contacts/${contactId}/tasks`, { credentials: "include" })
      .then(r => r.json()).then(d => setTasks(d.tasks ?? [])).finally(() => setLoading(false));
  }, [contactId, BASE]);

  function resetForm() {
    setFTitle(""); setFLocation(""); setFIsChore(false); setFDay(1);
    setFDueDate(""); setFPriority(""); setFNotes(""); setFTags([]); setAdding(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!fTitle.trim()) return;
    setSaving(true);
    const res = await fetch(`${BASE}api/contacts/${contactId}/tasks`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: fTitle.trim(),
        location: fLocation.trim() || null,
        isChore: fIsChore,
        dayOfWeek: fIsChore ? fDay : null,
        dueDate: !fIsChore && fDueDate ? fDueDate : null,
        priority: fPriority || null,
        notes: fNotes.trim() || null,
        tags: fTags.length ? fTags : null,
      }),
    });
    const data = await res.json();
    if (data.task) { setTasks(ts => [...ts, data.task]); resetForm(); }
    setSaving(false);
  }

  async function toggleDone(task: Task) {
    const res = await fetch(`${BASE}api/contacts/${contactId}/tasks/${task.id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: !task.completed }),
    });
    const data = await res.json();
    if (data.task) setTasks(ts => ts.map(t => t.id === task.id ? data.task : t));
  }

  async function del(id: number) {
    await fetch(`${BASE}api/contacts/${contactId}/tasks/${id}`, { method: "DELETE", credentials: "include" });
    setTasks(ts => ts.filter(t => t.id !== id));
  }

  if (loading) return <p className="text-sm text-gray-600 text-center py-12">Loading…</p>;

  const chores = tasks.filter(t => t.isChore).sort((a, b) => (a.dayOfWeek ?? 8) - (b.dayOfWeek ?? 8));
  const todos = tasks.filter(t => !t.isChore).sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1; if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
  const pendingTodos = todos.filter(t => !t.completed);
  const doneTodos = todos.filter(t => t.completed);
  const today = todayStr();

  function TaskRow({ task }: { task: Task }) {
    return (
      <div className="flex items-start gap-3 px-3 py-2.5 rounded-xl bg-white/3 hover:bg-white/5 group transition-colors">
        {/* Checkbox */}
        <button onClick={() => toggleDone(task)}
          className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
            task.completed ? "bg-violet-600 border-violet-600" : "border-white/25 hover:border-violet-400"
          }`}>
          {task.completed && (
            <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/>
            </svg>
          )}
        </button>
        {/* Priority bar */}
        {task.priority && (
          <div className="w-0.5 h-full min-h-4 rounded-full shrink-0 mt-1" style={{ backgroundColor: PRIORITY_COLOR[task.priority] }} />
        )}
        {/* Content */}
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium leading-snug ${task.completed ? "line-through text-gray-500" : "text-gray-100"}`}>
            {task.title}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            {task.isChore && task.dayOfWeek && (
              <span className="text-xs text-emerald-400/70 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                </svg>
                Every {DOW[task.dayOfWeek]}
              </span>
            )}
            {!task.isChore && task.dueDate && (
              <span className={`text-xs flex items-center gap-1 ${task.dueDate < today && !task.completed ? "text-red-400" : "text-gray-500"}`}>
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                </svg>
                {task.dueDate === today ? "Today" : fmt(task.dueDate)}
              </span>
            )}
            {task.location && (
              <span className="text-xs text-gray-600 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
                </svg>
                {task.location}
              </span>
            )}
            {task.priority && (
              <span className="text-xs font-medium" style={{ color: PRIORITY_COLOR[task.priority] }}>
                {PRIORITY_LABEL[task.priority]}
              </span>
            )}
          </div>
          <TagChips tags={task.tags} className="mt-1.5" />
        </div>
        {/* Delete */}
        <button onClick={() => del(task.id)}
          className="text-gray-700 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-xs shrink-0 mt-0.5">✕</button>
      </div>
    );
  }

  return (
    <div data-dev-id="Tasks.Page" className="space-y-6">
      {/* Header */}
      <div data-dev-id="Tasks.Header" className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Tasks</h2>
          <p className="text-xs text-gray-500 mt-0.5">To-dos and chores</p>
        </div>
        {!adding && (
          <button data-dev-id="Tasks.Header.AddTaskButton" onClick={() => setAdding(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium bg-violet-600/20 text-violet-300 border border-violet-500/20 hover:bg-violet-600/30 transition-all">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/>
            </svg>
            Add Task
          </button>
        )}
      </div>

      {/* Add form */}
      {adding && (
        <form onSubmit={save} className="space-y-3 bg-white/3 rounded-2xl p-4 border border-white/8">
          <input autoFocus value={fTitle} onChange={e => setFTitle(e.target.value)}
            placeholder="Task name" className={`${inp} w-full`} />
          <input value={fLocation} onChange={e => setFLocation(e.target.value)}
            placeholder="Location (optional)" className={`${inp} w-full`} />

          {/* Chore toggle */}
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setFIsChore(v => !v)}
              className={`relative w-9 h-5 rounded-full transition-all shrink-0 ${fIsChore ? "bg-emerald-600" : "bg-white/10"}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${fIsChore ? "translate-x-4" : ""}`}/>
            </button>
            <span className="text-sm text-gray-400">
              {fIsChore ? <span className="text-emerald-400">Chore — repeats weekly</span> : "One-time task"}
            </span>
          </div>

          {/* Chore: pick day */}
          {fIsChore && (
            <div className="flex gap-1.5 flex-wrap">
              {DAYS.map(d => (
                <button key={d} type="button" onClick={() => setFDay(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${fDay === d ? "bg-emerald-600 text-white" : "bg-white/5 text-gray-400 hover:bg-white/10"}`}>
                  {DOW_SHORT[d]}
                </button>
              ))}
            </div>
          )}

          {/* One-time: pick date */}
          {!fIsChore && (
            <input type="date" value={fDueDate} onChange={e => setFDueDate(e.target.value)}
              className={`${inp} [color-scheme:dark]`} />
          )}

          {/* Priority */}
          <div className="flex gap-1.5">
            {["", "low", "medium", "high"].map(p => (
              <button key={p} type="button" onClick={() => setFPriority(p)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all border ${
                  fPriority === p
                    ? p ? `border-transparent text-white` : "border-white/20 text-gray-300 bg-white/10"
                    : "border-white/8 text-gray-500 hover:text-gray-300 hover:bg-white/5"
                }`}
                style={fPriority === p && p ? { backgroundColor: PRIORITY_COLOR[p] + "40", borderColor: PRIORITY_COLOR[p] + "60", color: PRIORITY_COLOR[p] } : {}}>
                {p ? PRIORITY_LABEL[p] : "No priority"}
              </button>
            ))}
          </div>

          {/* Tags */}
          <TagPicker BASE={BASE} value={fTags} onChange={setFTags} />

          <div className="flex gap-2 justify-end pt-1">
            <button type="button" onClick={resetForm} className={`${btn} text-gray-500 hover:text-white bg-white/5 hover:bg-white/10`}>Cancel</button>
            <button type="submit" disabled={saving || !fTitle.trim()} className={`${btn} text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-40`}>
              {saving ? "Saving…" : fIsChore ? "Add Chore" : "Add Task"}
            </button>
          </div>
        </form>
      )}

      {/* Chores section */}
      {chores.length > 0 && (
        <div data-dev-id="Tasks.ChoresSection" className="space-y-2">
          <p className="text-[11px] uppercase tracking-widest text-gray-600 font-semibold flex items-center gap-2">
            <svg className="w-3.5 h-3.5 text-emerald-500/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
            </svg>
            Chores
          </p>
          <div className="space-y-1">
            {chores.map(t => <TaskRow key={t.id} task={t} />)}
          </div>
        </div>
      )}

      {/* To Do section */}
      {pendingTodos.length > 0 && (
        <div data-dev-id="Tasks.TodoSection" className="space-y-2">
          <p className="text-[11px] uppercase tracking-widest text-gray-600 font-semibold flex items-center gap-2">
            <svg className="w-3.5 h-3.5 text-sky-500/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
            </svg>
            To Do
          </p>
          <div className="space-y-1">
            {pendingTodos.map(t => <TaskRow key={t.id} task={t} />)}
          </div>
        </div>
      )}

      {/* Done section */}
      {doneTodos.length > 0 && (
        <div data-dev-id="Tasks.DoneSection" className="space-y-2">
          <p className="text-[11px] uppercase tracking-widest text-gray-600 font-semibold">Done</p>
          <div className="space-y-1 opacity-50">
            {doneTodos.map(t => <TaskRow key={t.id} task={t} />)}
          </div>
        </div>
      )}

      {tasks.length === 0 && !adding && (
        <p className="text-sm text-gray-600 text-center py-10 italic">No tasks yet — add one above</p>
      )}
    </div>
  );
}
