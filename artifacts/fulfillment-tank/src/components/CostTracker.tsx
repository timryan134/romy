import { useEffect, useState } from "react";

const BASE = import.meta.env.BASE_URL;

function usd(micros: number) {
  return (micros / 1_000_000).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatMonthYear(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatDateRange(start: string, end: string) {
  const s = new Date(start).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const e = new Date(end).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${s} – ${e}`;
}

interface PeriodSummary {
  start: string;
  end: string;
  totalMicros: number;
  smsMicros: number;
  aiMicros: number;
  aiRomyMicros: number;
  aiEmailMicros: number;
  totalTokens: number;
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

// ── Icons ──────────────────────────────────────────────────────────────────────

function IconSms() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
    </svg>
  );
}

function IconAi() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M9 3H7a2 2 0 00-2 2v2M9 3h6M9 3V1m6 2h2a2 2 0 012 2v2M15 3V1M3 9v6M21 9v6M9 21H7a2 2 0 01-2-2v-2M9 21h6m-6 0v2m6-2h2a2 2 0 002-2v-2M15 21v2M9 9h6v6H9z" />
    </svg>
  );
}

function IconCard() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
    </svg>
  );
}

function IconTrend() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
    </svg>
  );
}

// ── Metric card ────────────────────────────────────────────────────────────────

interface MetricCardProps {
  icon: React.ReactNode;
  iconColor: string;    // tailwind text color
  iconBg: string;       // tailwind bg color
  amount: number;
  label: string;
  sublabel: string;
  highlight?: boolean;
}

function MetricCard({ icon, iconColor, iconBg, amount, label, sublabel, highlight }: MetricCardProps) {
  return (
    <div className={`flex-1 rounded-2xl px-5 py-5 flex flex-col gap-3 transition-all ${
      highlight
        ? "bg-violet-500/10 border border-violet-400/20"
        : "bg-white/5 border border-white/8"
    }`}>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconBg} ${iconColor}`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-semibold text-white tabular-nums leading-none">{usd(amount)}</p>
        <p className="text-sm text-gray-300 mt-1.5">{label}</p>
        <p className="text-xs text-gray-600 mt-0.5">{sublabel}</p>
      </div>
    </div>
  );
}

// ── History row ────────────────────────────────────────────────────────────────

function HistoryRow({ period }: { period: PeriodSummary }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
      <div>
        <p className="text-sm text-gray-300">{formatMonthYear(period.start)}</p>
        <p className="text-xs text-gray-600 mt-0.5">{formatDateRange(period.start, period.end)}</p>
      </div>
      <div className="text-right">
        <p className="text-sm font-medium text-white tabular-nums">{usd(period.totalMicros)}</p>
        <p className="text-xs text-gray-600 mt-0.5">
          {period.smsCount} SMS · {(period.aiRomyCount + period.aiEmailCount)} AI calls
        </p>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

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
  if (!data) return <p className="text-sm text-gray-600 text-center py-6">Loading…</p>;

  const { current, history } = data;
  const totalAiCalls = current.aiRomyCount + current.aiEmailCount;

  return (
    <div className="space-y-5">

      {/* This Month header */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
          <IconTrend />
        </div>
        <div>
          <p className="text-sm font-semibold text-white leading-none">This Month</p>
          <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
            {formatMonthYear(current.start)}
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              live
            </span>
          </p>
        </div>
      </div>

      {/* Three metric cards */}
      <div className="flex gap-3">
        <MetricCard
          icon={<IconSms />}
          iconColor="text-sky-400"
          iconBg="bg-sky-400/15"
          amount={current.smsMicros}
          label="Text Messages"
          sublabel={`${current.smsCount} message${current.smsCount !== 1 ? "s" : ""}`}
        />
        <MetricCard
          icon={<IconAi />}
          iconColor="text-violet-400"
          iconBg="bg-violet-400/15"
          amount={current.aiMicros}
          label="AI (Romy / Email)"
          sublabel={current.totalTokens > 0 ? `${current.totalTokens.toLocaleString()} tokens` : `${totalAiCalls} call${totalAiCalls !== 1 ? "s" : ""}`}
        />
        <MetricCard
          icon={<IconCard />}
          iconColor="text-emerald-400"
          iconBg="bg-emerald-400/15"
          amount={current.totalMicros}
          label="Total Spend"
          sublabel="combined"
          highlight
        />
      </div>

      {/* Billing history */}
      {history.length > 0 && (
        <div className="bg-white/3 border border-white/6 rounded-2xl px-5 py-1">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest pt-4 pb-2">
            Billing history
          </p>
          {history.map((h, i) => <HistoryRow key={i} period={h} />)}
        </div>
      )}

      {/* Pricing reference */}
      <details className="group">
        <summary className="text-xs text-gray-600 hover:text-gray-400 cursor-pointer list-none flex items-center gap-1">
          <svg className="w-3 h-3 group-open:rotate-90 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
          API rate card
        </summary>
        <div className="mt-2 bg-white/3 border border-white/6 rounded-xl px-4 py-3 space-y-1.5 text-xs text-gray-500">
          <div className="flex justify-between"><span>OpenPhone SMS</span><span className="tabular-nums">${data.pricing.smsPerSegmentCents / 100} / message</span></div>
          <div className="flex justify-between"><span>gpt-5.4-mini input</span><span className="tabular-nums">${data.pricing.gptInputPerMillionDollars} / 1M tokens</span></div>
          <div className="flex justify-between"><span>gpt-5.4-mini output</span><span className="tabular-nums">${data.pricing.gptOutputPerMillionDollars} / 1M tokens</span></div>
          <div className="flex justify-between"><span>grok-3-latest input</span><span className="tabular-nums">${data.pricing.grokInputPerMillionDollars} / 1M tokens</span></div>
          <div className="flex justify-between"><span>grok-3-latest output</span><span className="tabular-nums">${data.pricing.grokOutputPerMillionDollars} / 1M tokens</span></div>
        </div>
      </details>

    </div>
  );
}
