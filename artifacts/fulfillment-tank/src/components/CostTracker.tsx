import { useEffect, useState } from "react";

const BASE = import.meta.env.BASE_URL;

function usd(micros: number) {
  return (micros / 1_000_000).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

interface PeriodSummary {
  start: string;
  end: string;
  totalMicros: number;
  smsMicros: number;
  aiMicros: number;
  aiRomyMicros: number;
  aiEmailMicros: number;
  smsCount: number;
  aiRomyCount: number;
  aiEmailCount: number;
}

interface CostData {
  billingDay: number;
  current: PeriodSummary;
  history: PeriodSummary[];
  pricing: {
    smsPerSegmentCents: number;
    gptInputPerMillionDollars: number;
    gptOutputPerMillionDollars: number;
    grokInputPerMillionDollars: number;
    grokOutputPerMillionDollars: number;
  };
}

function BreakdownRow({ label, micros, count, unit }: { label: string; micros: number; count: number; unit: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
      <div>
        <p className="text-sm text-gray-300">{label}</p>
        <p className="text-xs text-gray-600 mt-0.5">{count} {unit}{count !== 1 ? "s" : ""}</p>
      </div>
      <p className="text-sm text-white font-medium tabular-nums">{usd(micros)}</p>
    </div>
  );
}

function PeriodCard({ period, isCurrent }: { period: PeriodSummary; isCurrent?: boolean }) {
  const [open, setOpen] = useState(isCurrent);

  return (
    <div className="bg-[#13182a] border border-white/8 rounded-2xl overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-5 py-4 text-left"
      >
        <div>
          <p className="text-sm font-medium text-white">
            {isCurrent ? "Current period" : `${formatDate(period.start)} – ${formatDate(period.end)}`}
          </p>
          {isCurrent && (
            <p className="text-xs text-gray-500 mt-0.5">
              {formatDate(period.start)} – {formatDate(period.end)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-base font-semibold tabular-nums ${isCurrent ? "text-violet-300" : "text-gray-300"}`}>
            {usd(period.totalMicros)}
          </span>
          <svg
            className={`w-4 h-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {open && (
        <div className="px-5 pb-4 border-t border-white/5">
          <div className="mt-3">
            {period.smsCount > 0 && (
              <BreakdownRow label="SMS (Romy replies)" micros={period.smsMicros} count={period.smsCount} unit="message" />
            )}
            {period.aiRomyCount > 0 && (
              <BreakdownRow label="AI — Romy (gpt-5.4-mini)" micros={period.aiRomyMicros} count={period.aiRomyCount} unit="call" />
            )}
            {period.aiEmailCount > 0 && (
              <BreakdownRow label="AI — Email (grok-3-latest)" micros={period.aiEmailMicros} count={period.aiEmailCount} unit="call" />
            )}
            {period.smsCount === 0 && period.aiRomyCount === 0 && period.aiEmailCount === 0 && (
              <p className="text-xs text-gray-600 italic py-2">No usage this period</p>
            )}
          </div>
          {period.totalMicros > 0 && (
            <div className="mt-3 flex items-center justify-between pt-2 border-t border-white/8">
              <p className="text-xs text-gray-500">Total</p>
              <p className="text-sm font-semibold text-white tabular-nums">{usd(period.totalMicros)}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CostTracker() {
  const [data, setData] = useState<CostData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${BASE}api/costs`, { credentials: "include" })
      .then(r => r.json())
      .then(setData)
      .catch(() => setError("Failed to load cost data"));
  }, []);

  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (!data) return <p className="text-sm text-gray-600 text-center py-8">Loading…</p>;

  return (
    <div className="space-y-3">
      {/* Current period */}
      <PeriodCard period={data.current} isCurrent />

      {/* History */}
      {data.history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest px-1 pt-1">
            Billing history
          </p>
          {data.history.map((h, i) => (
            <PeriodCard key={i} period={h} />
          ))}
        </div>
      )}

      {/* Pricing reference */}
      <details className="group">
        <summary className="text-xs text-gray-600 hover:text-gray-400 cursor-pointer list-none flex items-center gap-1 px-1 pt-1">
          <svg className="w-3 h-3 group-open:rotate-90 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
          API rate card
        </summary>
        <div className="mt-2 bg-white/3 border border-white/6 rounded-xl px-4 py-3 space-y-1.5 text-xs text-gray-500">
          <div className="flex justify-between"><span>SMS (OpenPhone)</span><span className="tabular-nums">${data.pricing.smsPerSegmentCents / 100} / message</span></div>
          <div className="flex justify-between"><span>gpt-5.4-mini input</span><span className="tabular-nums">${data.pricing.gptInputPerMillionDollars} / 1M tokens</span></div>
          <div className="flex justify-between"><span>gpt-5.4-mini output</span><span className="tabular-nums">${data.pricing.gptOutputPerMillionDollars} / 1M tokens</span></div>
          <div className="flex justify-between"><span>grok-3-latest input</span><span className="tabular-nums">${data.pricing.grokInputPerMillionDollars} / 1M tokens</span></div>
          <div className="flex justify-between"><span>grok-3-latest output</span><span className="tabular-nums">${data.pricing.grokOutputPerMillionDollars} / 1M tokens</span></div>
        </div>
      </details>
    </div>
  );
}
