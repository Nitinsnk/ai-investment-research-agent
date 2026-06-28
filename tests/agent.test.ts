import { describe, expect, it } from "vitest";

import { createInitialState, STEP_TITLES } from "../lib/agent";
import { RESEARCH_STEPS } from "../lib/types";

describe("research graph contract", () => {
  it("keeps the required five-step order and titles", () => {
    expect(RESEARCH_STEPS).toEqual([
      "company_lookup",
      "financial_data",
      "news_sentiment",
      "competitive_analysis",
      "investment_decision",
    ]);

    for (const step of RESEARCH_STEPS) {
      expect(STEP_TITLES[step]).toEqual(expect.any(String));
      expect(STEP_TITLES[step].length).toBeGreaterThan(0);
    }
  });

  it("creates a serializable empty state for a submitted company", () => {
    expect(createInitialState("Microsoft")).toEqual({
      query: "Microsoft",
      company: null,
      financials: null,
      news: null,
      competition: null,
      decision: null,
      errors: {},
      debugErrors: {},
      summaries: {},
    });
  });
});
