import { AlertCircle, Check, Circle, LoaderCircle } from "lucide-react";

import type { ResearchStep } from "@/lib/types";

const labels = {
  company_lookup: "Company lookup",
  financial_data: "Financial data",
  news_sentiment: "News sentiment",
  competitive_analysis: "Competitive analysis",
  investment_decision: "Investment decision",
} as const;

const descriptions = {
  company_lookup: "Validate the company and resolve its listed ticker.",
  financial_data: "Retrieve valuation, profitability, leverage, and performance.",
  news_sentiment: "Review recent news, earnings, opinions, and red flags.",
  competitive_analysis: "Assess market position, competitors, and industry direction.",
  investment_decision: "Synthesize the evidence into a risk-aware verdict.",
} as const;

interface StepCardProps {
  index: number;
  step: ResearchStep;
  last: boolean;
}

export function StepCard({ index, step, last }: StepCardProps) {
  const icon = {
    pending: <Circle className="h-4 w-4 text-slate-600" aria-hidden="true" />,
    running: (
      <LoaderCircle className="h-4 w-4 animate-spin text-emerald-300" aria-hidden="true" />
    ),
    completed: <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />,
    error: <AlertCircle className="h-4 w-4 text-red-400" aria-hidden="true" />,
  }[step.status];

  return (
    <li className="relative grid grid-cols-[2.5rem_1fr] gap-4 sm:grid-cols-[3rem_14rem_1fr] sm:gap-6">
      {!last && (
        <span
          aria-hidden="true"
          className={`absolute left-[1.22rem] top-10 h-[calc(100%-1rem)] w-px sm:left-[1.47rem] ${
            step.status === "completed" ? "bg-emerald-500/60" : "bg-line"
          }`}
        />
      )}
      <div
        className={`relative z-10 mt-1 flex h-10 w-10 items-center justify-center rounded-full border font-mono text-sm sm:h-12 sm:w-12 ${
          step.status === "running"
            ? "border-emerald-400 bg-emerald-500/10 text-emerald-200"
            : step.status === "completed"
              ? "border-emerald-600 bg-emerald-500/10 text-emerald-300"
              : step.status === "error"
                ? "border-red-700 bg-red-500/10 text-red-300"
                : "border-line bg-ink text-muted"
        }`}
      >
        {index + 1}
      </div>

      <div className="border-b border-line/80 pb-6 sm:py-1">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="font-medium text-slate-100">{labels[step.name]}</h3>
        </div>
        <p className="mt-1 text-sm leading-5 text-muted">{descriptions[step.name]}</p>
      </div>

      <div className="col-start-2 -mt-3 border-b border-line/80 pb-6 sm:col-start-auto sm:mt-0 sm:py-1">
        <p
          className={`text-xs font-medium uppercase tracking-wider ${
            step.status === "running"
              ? "text-emerald-300"
              : step.status === "completed"
                ? "text-emerald-400"
                : step.status === "error"
                  ? "text-red-400"
                  : "text-slate-600"
          }`}
        >
          {step.status}
        </p>
        <p
          className={`mt-2 max-w-3xl text-sm leading-6 ${
            step.error ? "text-red-300" : step.summary ? "text-slate-300" : "text-slate-600"
          }`}
        >
          {step.error ?? step.summary ?? (step.status === "running" ? step.title : "Waiting…")}
        </p>
      </div>
    </li>
  );
}
