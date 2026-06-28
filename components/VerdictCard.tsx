import { AlertTriangle, ArrowUpRight, ShieldAlert } from "lucide-react";

import type { InvestmentDecision } from "@/lib/types";

interface VerdictCardProps {
  decision: InvestmentDecision;
}

const ratingStyles = {
  INVEST: {
    text: "text-emerald-300",
    border: "border-emerald-600/70",
    background: "bg-emerald-500/10",
    bar: "bg-emerald-400",
  },
  PASS: {
    text: "text-red-300",
    border: "border-red-700/70",
    background: "bg-red-500/10",
    bar: "bg-red-400",
  },
  NEUTRAL: {
    text: "text-amber-300",
    border: "border-amber-600/70",
    background: "bg-amber-500/10",
    bar: "bg-amber-400",
  },
} as const;

export function VerdictCard({ decision }: VerdictCardProps) {
  const style = ratingStyles[decision.rating];
  const confidence = Math.min(100, Math.max(0, Math.round(decision.confidence)));

  return (
    <section className="mt-14 border-t border-slate-400 pt-5" aria-labelledby="verdict-title">
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <div className={`rounded-md border p-6 ${style.border} ${style.background}`}>
          <p className="text-sm font-medium text-slate-300">Investment verdict</p>
          <div className="mt-3 flex items-center justify-between gap-4">
            <h2 id="verdict-title" className={`text-4xl font-semibold tracking-wide ${style.text}`}>
              {decision.rating}
            </h2>
            <ArrowUpRight className={`h-9 w-9 ${style.text}`} aria-hidden="true" />
          </div>
          <p className="mt-5 text-sm leading-6 text-slate-300">
            Evidence-based research verdict based on the data available during this run.
          </p>
        </div>

        <div className="py-2">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="font-medium text-slate-100">Confidence</h3>
            <span className="font-mono text-lg text-white">{confidence}%</span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-slate-700"
            role="progressbar"
            aria-label="Decision confidence"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={confidence}
          >
            <div className={`h-full ${style.bar}`} style={{ width: `${confidence}%` }} />
          </div>

          <div className="mt-8 grid gap-8 md:grid-cols-2 md:divide-x md:divide-line">
            <CaseList title="Bull case" items={decision.bullCase} tone="bull" />
            <div className="md:pl-8">
              <CaseList title="Bear case" items={decision.bearCase} tone="bear" />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-7 border-y border-line py-5">
        <h3 className="flex items-center gap-2 font-medium text-amber-300">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          Key risks
        </h3>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {decision.keyRisks.map((risk) => (
            <li key={risk} className="flex items-start gap-2 text-sm leading-6 text-slate-300">
              <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              {risk}
            </li>
          ))}
        </ul>
      </div>

      <div className="pt-6">
        <h3 className="font-medium text-slate-100">Full reasoning</h3>
        <p className="mt-3 max-w-5xl text-sm leading-7 text-slate-300">{decision.reasoning}</p>
        <p className="mt-4 text-xs text-muted">
          For research purposes only. This is not personalized financial advice.
        </p>
      </div>
    </section>
  );
}

function CaseList({
  title,
  items,
  tone,
}: {
  title: string;
  items: readonly string[];
  tone: "bull" | "bear";
}) {
  return (
    <div>
      <h3 className={tone === "bull" ? "font-medium text-emerald-300" : "font-medium text-red-300"}>
        {title}
      </h3>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-sm leading-6 text-slate-300">
            <span className={tone === "bull" ? "text-emerald-400" : "text-red-400"}>•</span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
