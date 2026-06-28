"use client";

import { Activity, BarChart3 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { SearchBar } from "@/components/SearchBar";
import { StreamingOutput } from "@/components/StreamingOutput";
import { VerdictCard } from "@/components/VerdictCard";
import { parseResearchSseChunk } from "@/lib/sse";
import {
  RESEARCH_STEPS,
  type ResearchState,
  type ResearchStep,
  type ResearchStreamEvent,
} from "@/lib/types";

const stepTitles = {
  company_lookup: "Validating company and ticker",
  financial_data: "Fetching financial data",
  news_sentiment: "Researching news and sentiment",
  competitive_analysis: "Analyzing competitors and industry",
  investment_decision: "Synthesizing investment decision",
} as const;

function freshSteps(): ResearchStep[] {
  return RESEARCH_STEPS.map((name) => ({
    name,
    status: "pending",
    title: stepTitles[name],
  }));
}

async function responseError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? `Research request failed (${response.status}).`;
  } catch {
    return `Research request failed (${response.status}).`;
  }
}

export default function HomePage() {
  const [company, setCompany] = useState("");
  const [steps, setSteps] = useState<ResearchStep[]>(freshSteps);
  const [result, setResult] = useState<ResearchState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasRun, setHasRun] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const applyEvent = useCallback((event: ResearchStreamEvent) => {
    if (event.type === "step_started") {
      setSteps((current) =>
        current.map((step) =>
          step.name === event.step
            ? { ...step, status: "running", title: event.title, error: undefined }
            : step,
        ),
      );
      return;
    }

    if (event.type === "step_completed") {
      setSteps((current) =>
        current.map((step) =>
          step.name === event.step
            ? { ...step, status: "completed", summary: event.summary, error: undefined }
            : step,
        ),
      );
      return;
    }

    if (event.type === "step_error") {
      setSteps((current) =>
        current.map((step) =>
          step.name === event.step ? { ...step, status: "error", error: event.error } : step,
        ),
      );
      return;
    }

    if (event.type === "complete") {
      setResult(event.state);
      setLoading(false);
      return;
    }

    if (event.type === "error") {
      setError(event.error);
      setLoading(false);
    }
  }, []);

  const research = useCallback(async () => {
    const query = company.trim();
    if (query.length < 2) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setHasRun(true);
    setLoading(true);
    setError(null);
    setResult(null);
    setSteps(freshSteps());

    try {
      const response = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: query }),
        signal: controller.signal,
      });

      if (!response.ok) throw new Error(await responseError(response));
      if (!response.body) throw new Error("This browser does not support streamed responses.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        const parsed = parseResearchSseChunk(
          buffer,
          decoder.decode(value, { stream: !done }),
        );
        buffer = parsed.remainingBuffer;
        parsed.events.forEach(applyEvent);

        if (done) break;
      }
    } catch (caught) {
      if (controller.signal.aborted) return;
      setError(caught instanceof Error ? caught.message : "Research failed unexpectedly.");
      setLoading(false);
    }
  }, [applyEvent, company]);

  return (
    <main className="min-h-screen">
      <header className="border-b border-line/80 bg-ink/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-5 sm:px-8">
          <BarChart3 className="h-5 w-5 text-emerald-300" aria-hidden="true" />
          <span className="font-medium tracking-tight text-white">Investment Research Agent</span>
          <span className="ml-auto hidden items-center gap-2 font-mono text-xs text-muted sm:flex">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            Live-source analysis
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
        <section className="text-center">
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            Research a public company
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-pretty leading-7 text-muted">
            Follow a five-stage agent as it validates the company, gathers live market evidence,
            and produces a structured investment verdict.
          </p>
          <div className="mt-9 text-left">
            <SearchBar
              value={company}
              loading={loading}
              onChange={setCompany}
              onSubmit={research}
            />
          </div>
        </section>

        {error && (
          <div role="alert" className="mx-auto mt-8 max-w-4xl border-l-2 border-red-500 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {hasRun && (
          <div className="mt-14">
            <StreamingOutput steps={steps} />
            {result?.decision && <VerdictCard decision={result.decision} />}
            {!loading && result && !result.decision && (
              <div className="mt-10 border-l-2 border-amber-500 bg-amber-500/10 p-4 text-sm text-amber-100">
                A final verdict could not be generated. Review the failed step above and verify the
                provider configuration before retrying.
              </div>
            )}
          </div>
        )}

        {!hasRun && (
          <div className="mx-auto mt-16 max-w-4xl border-t border-line pt-5 text-sm text-muted">
            <p>
              The workflow uses Yahoo Finance for market fundamentals, Tavily for current web
              research, and Gemini for evidence synthesis.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
