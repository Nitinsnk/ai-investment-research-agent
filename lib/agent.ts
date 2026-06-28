import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";

import { retryAsync } from "./retry";
import { fetchFinancialData, lookupCompany, searchTavily } from "./tools";
import type {
  CompanyIdentity,
  FinancialData,
  InvestmentDecision,
  ResearchState,
  ResearchStepName,
  WebResearchResult,
} from "./types";

export const STEP_TITLES: Record<ResearchStepName, string> = {
  company_lookup: "Validating company and ticker",
  financial_data: "Fetching financial data",
  news_sentiment: "Researching news and sentiment",
  competitive_analysis: "Analyzing competitors and industry",
  investment_decision: "Synthesizing investment decision",
};

const ResearchStateAnnotation = Annotation.Root({
  query: Annotation<string>(),
  company: Annotation<CompanyIdentity | null>({
    reducer: (_current, update) => update,
    default: () => null,
  }),
  financials: Annotation<FinancialData | null>({
    reducer: (_current, update) => update,
    default: () => null,
  }),
  news: Annotation<WebResearchResult | null>({
    reducer: (_current, update) => update,
    default: () => null,
  }),
  competition: Annotation<WebResearchResult | null>({
    reducer: (_current, update) => update,
    default: () => null,
  }),
  decision: Annotation<InvestmentDecision | null>({
    reducer: (_current, update) => update,
    default: () => null,
  }),
  errors: Annotation<ResearchState["errors"]>({
    reducer: (current, update) => ({ ...current, ...update }),
    default: () => ({}),
  }),
  debugErrors: Annotation<ResearchState["debugErrors"]>({
    reducer: (current, update) => ({ ...current, ...update }),
    default: () => ({}),
  }),
  summaries: Annotation<ResearchState["summaries"]>({
    reducer: (current, update) => ({ ...current, ...update }),
    default: () => ({}),
  }),
});

type GraphState = typeof ResearchStateAnnotation.State;
type GraphUpdate = Partial<typeof ResearchStateAnnotation.Update>;

const decisionSchema = z.object({
  rating: z.enum(["INVEST", "PASS", "NEUTRAL"]),
  confidence: z.number().min(0).max(100),
  // Gemini's response-schema API supports bounded arrays but not JSON Schema tuples.
  bullCase: z.array(z.string()).length(3),
  bearCase: z.array(z.string()).length(3),
  keyRisks: z.array(z.string()).min(1).max(8),
  reasoning: z.string().min(80),
});

function message(error: unknown): string {
  if (typeof error === "string") return error;
  return error instanceof Error ? error.message : "Unknown research error";
}

function failed(step: ResearchStepName, error: unknown): GraphUpdate {
  const detail = message(error);
  return {
    errors: { [step]: detail },
    debugErrors: { [step]: detail },
    summaries: { [step]: `Could not complete this step: ${detail}` },
  };
}

function limited(step: ResearchStepName, summary: string, debugError: unknown): GraphUpdate {
  return {
    debugErrors: { [step]: message(debugError) },
    summaries: { [step]: summary },
  };
}

function compactMoney(value: number | null, currency: string | null): string {
  if (value === null) return "unavailable";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency ?? "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

async function companyLookupNode(state: GraphState): Promise<GraphUpdate> {
  try {
    const company = await lookupCompany(state.query);
    return {
      company,
      summaries: {
        company_lookup: `${company.name} (${company.ticker})${company.exchange ? ` on ${company.exchange}` : ""}.`,
      },
    };
  } catch (error) {
    return limited(
      "company_lookup",
      `No public ticker was found for "${state.query}". This company may be private, unlisted, or unavailable in Yahoo Finance. Continuing with web-only research.`,
      error,
    );
  }
}

async function financialDataNode(state: GraphState): Promise<GraphUpdate> {
  if (!state.company) {
    return limited(
      "financial_data",
      "Skipped market fundamentals because no public ticker was available. The final verdict will rely on web research and will treat missing financial data as a limitation.",
      "Financial data requires a valid ticker.",
    );
  }

  try {
    const financials = await fetchFinancialData(state.company.ticker);
    const margin =
      financials.profitMargin === null
        ? "margin unavailable"
        : `${(financials.profitMargin * 100).toFixed(1)}% profit margin`;
    const pe =
      financials.trailingPE === null
        ? "P/E unavailable"
        : `${financials.trailingPE.toFixed(1)} trailing P/E`;

    return {
      financials,
      summaries: {
        financial_data: `${compactMoney(financials.revenue, financials.currency)} revenue, ${margin}, ${pe}.`,
      },
    };
  } catch (error) {
    return failed("financial_data", error);
  }
}

async function newsSentimentNode(state: GraphState): Promise<GraphUpdate> {
  const company = state.company?.name ?? state.query;
  const ticker = state.company?.ticker ? ` ${state.company.ticker}` : "";

  try {
    const news = await searchTavily(
      `${company}${ticker} recent news earnings analyst opinions sentiment controversies red flags`,
      { topic: "news", days: 90, maxResults: 7 },
    );
    return {
      news,
      summaries: {
        news_sentiment: `${news.summary} (${news.sources.length} sources)`,
      },
    };
  } catch (error) {
    return failed("news_sentiment", error);
  }
}

async function competitiveAnalysisNode(state: GraphState): Promise<GraphUpdate> {
  const company = state.company?.name ?? state.query;
  const context = [state.company?.sector, state.company?.industry]
    .filter(Boolean)
    .join(" ");

  try {
    const competition = await searchTavily(
      `${company} ${context} market position competitive advantages main competitors industry trends outlook`,
      { topic: "general", maxResults: 7 },
    );
    return {
      competition,
      summaries: {
        competitive_analysis: `${competition.summary} (${competition.sources.length} sources)`,
      },
    };
  } catch (error) {
    return failed("competitive_analysis", error);
  }
}

function researchPayload(state: GraphState) {
  const trimFindings = (research: WebResearchResult | null) =>
    research
      ? {
          summary: research.summary.slice(0, 4_000),
          findings: research.findings.slice(0, 7).map((item) => item.slice(0, 1_500)),
          sources: research.sources.map(({ title, url, publishedDate }) => ({
            title,
            url,
            publishedDate,
          })),
        }
      : null;

  return {
    company: state.company,
    financials: state.financials,
    recentNews: trimFindings(state.news),
    competition: trimFindings(state.competition),
    providerErrors: state.errors,
    providerDebugErrors: state.debugErrors,
  };
}

async function investmentDecisionNode(state: GraphState): Promise<GraphUpdate> {
  try {
    if (!process.env.GOOGLE_API_KEY) {
      throw new Error("GOOGLE_API_KEY is not configured.");
    }

    const model = new ChatGoogleGenerativeAI({
      apiKey: process.env.GOOGLE_API_KEY,
      model: process.env.GOOGLE_MODEL?.trim() || "gemini-2.5-flash",
      temperature: 0.1,
    }).withStructuredOutput(decisionSchema);

    const decision = await retryAsync(() =>
      model.invoke([
        [
          "system",
          `You are a rigorous equity research analyst. Use only the supplied live research. Distinguish facts from inference, account for missing data, and avoid false precision. Return INVEST only when the risk-adjusted evidence is clearly favorable, PASS when downside or uncertainty dominates, and NEUTRAL when evidence is balanced or materially incomplete. Confidence measures confidence in the rating, not expected return. Each bull and bear point must be specific. The reasoning must explain the decisive evidence and data limitations. This is general research, not personalized financial advice.`,
        ],
        [
          "human",
          `Assess this company using the following research snapshot:\n${JSON.stringify(researchPayload(state), null, 2)}`,
        ],
      ]),
      "Gemini decision generation",
      { baseDelayMs: 800 },
    );

    const normalizedDecision: InvestmentDecision = {
      ...decision,
      bullCase: [decision.bullCase[0], decision.bullCase[1], decision.bullCase[2]],
      bearCase: [decision.bearCase[0], decision.bearCase[1], decision.bearCase[2]],
    };

    return {
      decision: normalizedDecision,
      summaries: {
        investment_decision: `${normalizedDecision.rating} with ${Math.round(normalizedDecision.confidence)}% confidence.`,
      },
    };
  } catch (error) {
    return failed("investment_decision", error);
  }
}

export const researchGraph = new StateGraph(ResearchStateAnnotation)
  .addNode("company_lookup", companyLookupNode)
  .addNode("financial_data", financialDataNode)
  .addNode("news_sentiment", newsSentimentNode)
  .addNode("competitive_analysis", competitiveAnalysisNode)
  .addNode("investment_decision", investmentDecisionNode)
  .addEdge(START, "company_lookup")
  .addEdge("company_lookup", "financial_data")
  .addEdge("financial_data", "news_sentiment")
  .addEdge("news_sentiment", "competitive_analysis")
  .addEdge("competitive_analysis", "investment_decision")
  .addEdge("investment_decision", END)
  .compile();

export function createInitialState(query: string): ResearchState {
  return {
    query,
    company: null,
    financials: null,
    news: null,
    competition: null,
    decision: null,
    errors: {},
    debugErrors: {},
    summaries: {},
  };
}
