/**
 * Three-field birthday input: Month | Day | Year
 * Accepts and emits ISO date strings ("YYYY-MM-DD").
 */
import { useState, useEffect } from "react";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function daysInMonth(month: number, year: number) {
  if (!month) return 31;
  return new Date(year || 2000, month, 0).getDate();
}

interface Props {
  value: string; // "YYYY-MM-DD" or ""
  onChange: (value: string) => void;
}

export function BirthdayInput({ value, onChange }: Props) {
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [year, setYear] = useState("");

  // Sync from external value
  useEffect(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split("-");
      setMonth(String(parseInt(m, 10)));
      setDay(String(parseInt(d, 10)));
      setYear(y);
    }
  }, []); // only on mount

  const emit = (m: string, d: string, y: string) => {
    if (m && d && y && y.length === 4) {
      const mm = m.padStart(2, "0");
      const dd = d.padStart(2, "0");
      onChange(`${y}-${mm}-${dd}`);
    } else {
      onChange("");
    }
  };

  const maxDays = daysInMonth(parseInt(month, 10), parseInt(year, 10));
  const dayOptions = Array.from({ length: maxDays }, (_, i) => i + 1);
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 120 }, (_, i) => currentYear - i);

  const selectCls = "flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500 transition-colors appearance-none cursor-pointer [color-scheme:dark]";

  return (
    <div className="flex gap-2">
      {/* Month */}
      <select
        value={month}
        onChange={e => { setMonth(e.target.value); emit(e.target.value, day, year); }}
        className={selectCls}
        style={{ flex: "2" }}
      >
        <option value="" disabled>Month</option>
        {MONTHS.map((name, i) => (
          <option key={i + 1} value={String(i + 1)}>{name}</option>
        ))}
      </select>

      {/* Day */}
      <select
        value={day}
        onChange={e => { setDay(e.target.value); emit(month, e.target.value, year); }}
        className={selectCls}
      >
        <option value="" disabled>Day</option>
        {dayOptions.map(d => (
          <option key={d} value={String(d)}>{d}</option>
        ))}
      </select>

      {/* Year */}
      <select
        value={year}
        onChange={e => { setYear(e.target.value); emit(month, day, e.target.value); }}
        className={selectCls}
        style={{ flex: "1.5" }}
      >
        <option value="" disabled>Year</option>
        {yearOptions.map(y => (
          <option key={y} value={String(y)}>{y}</option>
        ))}
      </select>
    </div>
  );
}
