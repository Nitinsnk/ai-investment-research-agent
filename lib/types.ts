/** The ordered nodes executed by the LangGraph research workflow. */
export const RESEARCH_STEPS = [
  "company_lookup",
  "financial_data",
  "news_sentiment",
  "competitive_analysis",
  "investment_decision",
] as const;

export type ResearchStepName = (typeof RESEARCH_STEPS)[number];

export type StepStatus = "pending" | "running" | "completed" | "error";

export type InvestmentRating = "INVEST" | "PASS" | "NEUTRAL";

export interface CompanyIdentity {
  name: string;
  ticker: string;
  exchange?: string;
  currency?: string;
  sector?: string;
  industry?: string;
}

export interface FinancialData {
  revenue: number | null;
  netIncome: number | null;
  profitMargin: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  debtToEquity: number | null;
  marketCap: number | null;
  fiftyTwoWeekChange: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  currentPrice: number | null;
  currency: string | null;
  asOf: string;
}

export interface ResearchSource {
  title: string;
  url: string;
  publishedDate?: string;
  score?: number;
}

export interface WebResearchResult {
  summary: string;
  findings: string[];
  sources: ResearchSource[];
}

export interface InvestmentDecision {
  rating: InvestmentRating;
  confidence: number;
  bullCase: [string, string, string];
  bearCase: [string, string, string];
  keyRisks: string[];
  reasoning: string;
}

/** Serializable state shared by every LangGraph node. */
export interface ResearchState {
  query: string;
  company: CompanyIdentity | null;
  financials: FinancialData | null;
  news: WebResearchResult | null;
  competition: WebResearchResult | null;
  decision: InvestmentDecision | null;
  errors: Partial<Record<ResearchStepName, string>>;
  debugErrors: Partial<Record<ResearchStepName, string>>;
  summaries: Partial<Record<ResearchStepName, string>>;
}

export interface ResearchStep {
  name: ResearchStepName;
  status: StepStatus;
  title: string;
  summary?: string;
  error?: string;
}

/** Events emitted by the API as server-sent events. */
export type ResearchStreamEvent =
  | {
      type: "step_started";
      step: ResearchStepName;
      title: string;
    }
  | {
      type: "step_completed";
      step: ResearchStepName;
      title: string;
      summary: string;
      state: Partial<ResearchState>;
    }
  | {
      type: "step_error";
      step: ResearchStepName;
      title: string;
      error: string;
    }
  | {
      type: "complete";
      state: ResearchState;
    }
  | {
      type: "error";
      error: string;
    };

export interface ResearchRequest {
  company: string;
}
