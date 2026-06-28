import type { ResearchStep } from "@/lib/types";

import { StepCard } from "./StepCard";

interface StreamingOutputProps {
  steps: ResearchStep[];
}

export function StreamingOutput({ steps }: StreamingOutputProps) {
  return (
    <section aria-labelledby="research-progress" aria-live="polite">
      <div className="mb-6 flex items-end justify-between border-b border-line pb-4">
        <div>
          <h2 id="research-progress" className="text-lg font-medium text-white">
            Research progress
          </h2>
          <p className="mt-1 text-sm text-muted">The agent runs each source and analysis step in order.</p>
        </div>
        <span className="hidden font-mono text-xs text-muted sm:block">
          {steps.filter((step) => step.status === "completed").length}/{steps.length} complete
        </span>
      </div>
      <ol className="space-y-0">
        {steps.map((step, index) => (
          <StepCard key={step.name} step={step} index={index} last={index === steps.length - 1} />
        ))}
      </ol>
    </section>
  );
}
