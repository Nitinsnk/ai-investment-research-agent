import yahooFinance from "yahoo-finance2";
import { request as httpsRequest } from "node:https";

import type {
  CompanyIdentity,
  FinancialData,
  ResearchSource,
  WebResearchResult,
} from "./types";
import { providerErrorMessage, retryAsync } from "./retry";

// Tavily's advanced search can take longer than a basic search, especially for
// news-heavy queries. Keep this below typical serverless function limits.
const REQUEST_TIMEOUT_MS = 45_000;
const RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 500, 502, 503, 504]);

type YahooSearchQuote = {
  symbol?: string;
  shortname?: string;
  longname?: string;
  exchange?: string;
  exchDisp?: string;
  quoteType?: string;
  sector?: string;
  industry?: string;
};

type YahooQuote = {
  currency?: string;
  marketCap?: number;
  regularMarketPrice?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  fiftyTwoWeekChangePercent?: number;
  trailingPE?: number;
  forwardPE?: number;
};

type YahooQuoteSummary = {
  price?: {
    currency?: string;
    marketCap?: number;
    regularMarketPrice?: number;
  };
  summaryDetail?: {
    marketCap?: number;
    trailingPE?: number;
    forwardPE?: number;
    fiftyTwoWeekHigh?: number;
    fiftyTwoWeekLow?: number;
  };
  defaultKeyStatistics?: {
    trailingPE?: number;
    forwardPE?: number;
    fiftyTwoWeekChange?: number;
  };
  financialData?: {
    totalRevenue?: number;
    netIncomeToCommon?: number;
    profitMargins?: number;
    debtToEquity?: number;
    currentPrice?: number;
  };
  assetProfile?: {
    sector?: string;
    industry?: string;
  };
};

type YahooSearchResponse = {
  quotes?: YahooSearchQuote[];
};

type YahooChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        currency?: string;
        regularMarketPrice?: number;
      };
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
};

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
  published_date?: string;
}

interface TavilyResponse {
  answer?: string;
  results?: TavilyResult[];
}

export interface TavilySearchOptions {
  topic?: "general" | "news";
  days?: number;
  maxResults?: number;
}

function postTavily(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<{ status: number; text: string }> {
  const payload = JSON.stringify(body);

  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        hostname: "api.tavily.com",
        path: "/search",
        method: "POST",
        family: 4,
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          Authorization: `Bearer ${apiKey}`,
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          resolve({
            status: response.statusCode ?? 500,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );

    request.on("timeout", () => {
      request.destroy(new Error("Tavily search timed out."));
    });
    request.on("error", reject);
    request.end(payload);
  });
}

function getYahooJson<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        hostname: "query1.finance.yahoo.com",
        path,
        method: "GET",
        family: 4,
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          Accept: "application/json",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const status = response.statusCode ?? 500;
          if (status < 200 || status >= 300) {
            reject(new Error(`Yahoo fallback failed (${response.statusCode}): ${text.slice(0, 120)}`));
            return;
          }

          try {
            resolve(JSON.parse(text) as T);
          } catch (error) {
            reject(error);
          }
        });
      },
    );

    request.on("timeout", () => request.destroy(new Error("Yahoo fallback timed out.")));
    request.on("error", reject);
    request.end();
  });
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function errorMessage(error: unknown): string {
  return providerErrorMessage(error);
}

/** Resolve a human company name (or ticker) to a public equity symbol. */
export async function lookupCompany(companyName: string): Promise<CompanyIdentity> {
  const query = companyName.trim();

  if (query.length < 2 || query.length > 100) {
    throw new Error("Enter a company name between 2 and 100 characters.");
  }

  try {
    const response = await retryAsync(
      () =>
        yahooFinance.search(query, {
          quotesCount: 10,
          newsCount: 0,
        }),
      "Yahoo Finance company lookup",
    );
    const quotes = (response.quotes ?? []) as YahooSearchQuote[];
    const equity = quotes.find(
      (quote) => quote.symbol && quote.quoteType?.toUpperCase() === "EQUITY",
    );

    if (!equity?.symbol) {
      throw new Error(`No publicly traded company found for "${query}".`);
    }

    return {
      name: equity.longname ?? equity.shortname ?? query,
      ticker: equity.symbol,
      exchange: equity.exchDisp ?? equity.exchange,
      sector: equity.sector,
      industry: equity.industry,
    };
  } catch (error) {
    const message = errorMessage(error);
    if (message.startsWith("No publicly traded company")) throw error;
    try {
      const fallback = await retryAsync(
        () =>
          getYahooJson<YahooSearchResponse>(
            `/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`,
          ),
        "Yahoo Finance lookup fallback",
      );
      const equity = (fallback.quotes ?? []).find(
        (quote) => quote.symbol && quote.quoteType?.toUpperCase() === "EQUITY",
      );
      if (!equity?.symbol) throw new Error(`No publicly traded company found for "${query}".`);
      return {
        name: equity.longname ?? equity.shortname ?? query,
        ticker: equity.symbol,
        exchange: equity.exchDisp ?? equity.exchange,
        sector: equity.sector,
        industry: equity.industry,
      };
    } catch (fallbackError) {
      throw new Error(
        `Yahoo Finance company lookup failed: ${message}; fallback failed: ${errorMessage(fallbackError)}`,
      );
    }
  }
}

/**
 * Fetch current valuation, performance, profitability, and leverage metrics.
 * Quote and quote-summary calls are independent so one failed endpoint does not
 * discard data returned by the other.
 */
export async function fetchFinancialData(ticker: string): Promise<FinancialData> {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol) throw new Error("A ticker symbol is required.");

  const [quoteResult, summaryResult] = await Promise.allSettled([
    retryAsync(() => yahooFinance.quote(symbol), "Yahoo Finance quote"),
    retryAsync(() =>
      yahooFinance.quoteSummary(symbol, {
        modules: [
          "price",
          "summaryDetail",
          "defaultKeyStatistics",
          "financialData",
          "assetProfile",
        ],
      }),
      "Yahoo Finance quote summary",
    ),
  ]);

  if (quoteResult.status === "rejected" && summaryResult.status === "rejected") {
    return fetchFinancialDataFallback(symbol);
  }

  const quote =
    quoteResult.status === "fulfilled" ? (quoteResult.value as YahooQuote) : {};
  const summary =
    summaryResult.status === "fulfilled"
      ? (summaryResult.value as YahooQuoteSummary)
      : {};
  const price = summary.price ?? {};
  const detail = summary.summaryDetail ?? {};
  const statistics = summary.defaultKeyStatistics ?? {};
  const financial = summary.financialData ?? {};

  return {
    revenue: finiteNumber(financial.totalRevenue),
    netIncome: finiteNumber(financial.netIncomeToCommon),
    profitMargin: finiteNumber(financial.profitMargins),
    trailingPE: finiteNumber(
      quote.trailingPE ?? detail.trailingPE ?? statistics.trailingPE,
    ),
    forwardPE: finiteNumber(
      quote.forwardPE ?? detail.forwardPE ?? statistics.forwardPE,
    ),
    debtToEquity: finiteNumber(financial.debtToEquity),
    marketCap: finiteNumber(quote.marketCap ?? price.marketCap ?? detail.marketCap),
    // Keep performance as a decimal ratio (for example, 0.24 means +24%).
    fiftyTwoWeekChange:
      finiteNumber(statistics.fiftyTwoWeekChange) ??
      (finiteNumber(quote.fiftyTwoWeekChangePercent) === null
        ? null
        : (quote.fiftyTwoWeekChangePercent as number) / 100),
    fiftyTwoWeekHigh: finiteNumber(
      quote.fiftyTwoWeekHigh ?? detail.fiftyTwoWeekHigh,
    ),
    fiftyTwoWeekLow: finiteNumber(
      quote.fiftyTwoWeekLow ?? detail.fiftyTwoWeekLow,
    ),
    currentPrice: finiteNumber(
      quote.regularMarketPrice ?? price.regularMarketPrice ?? financial.currentPrice,
    ),
    currency: quote.currency ?? price.currency ?? null,
    asOf: new Date().toISOString(),
  };
}

async function fetchFinancialDataFallback(symbol: string): Promise<FinancialData> {
  const chart = await retryAsync(
    () =>
      getYahooJson<YahooChartResponse>(
        `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`,
      ),
    "Yahoo Finance chart fallback",
  );
  const result = chart.chart?.result?.[0];
  const closes = result?.indicators?.quote?.[0]?.close?.filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value),
  );
  const firstClose = closes?.[0] ?? null;
  const lastClose = closes?.[closes.length - 1] ?? result?.meta?.regularMarketPrice ?? null;
  const fiftyTwoWeekChange =
    firstClose && lastClose ? (lastClose - firstClose) / firstClose : null;

  return {
    revenue: null,
    netIncome: null,
    profitMargin: null,
    trailingPE: null,
    forwardPE: null,
    debtToEquity: null,
    marketCap: null,
    fiftyTwoWeekChange,
    fiftyTwoWeekHigh: closes?.length ? Math.max(...closes) : null,
    fiftyTwoWeekLow: closes?.length ? Math.min(...closes) : null,
    currentPrice: finiteNumber(lastClose),
    currency: result?.meta?.currency ?? null,
    asOf: new Date().toISOString(),
  };
}

/** Search the live web through Tavily and normalize citations for the agent. */
export async function searchTavily(
  query: string,
  options: TavilySearchOptions = {},
): Promise<WebResearchResult> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_API_KEY is not configured.");

  const searchQuery = query.trim();
  if (!searchQuery) throw new Error("A Tavily search query is required.");

  const response = await retryAsync(() => postTavily(apiKey, {
      query: searchQuery,
      topic: options.topic ?? "general",
      search_depth: "advanced",
      include_answer: true,
      include_raw_content: false,
      max_results: Math.min(Math.max(options.maxResults ?? 6, 1), 10),
      ...(options.days ? { days: options.days } : {}),
  }).then((result) => {
    if (RETRYABLE_STATUS_CODES.has(result.status)) {
      throw new Error(`Tavily search failed (${result.status}): ${result.text.slice(0, 200)}`);
    }
    return result;
  }), "Tavily search");

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Tavily search failed (${response.status})${response.text ? `: ${response.text.slice(0, 200)}` : ""}`,
    );
  }

  const payload = JSON.parse(response.text) as TavilyResponse;
  const validResults = (payload.results ?? []).filter(
    (result): result is TavilyResult & { title: string; url: string } =>
      Boolean(result.title && result.url),
  );

  const sources: ResearchSource[] = validResults.map((result) => ({
    title: result.title,
    url: result.url,
    publishedDate: result.published_date,
    score: finiteNumber(result.score) ?? undefined,
  }));
  const findings = validResults
    .map((result) => result.content?.trim())
    .filter((content): content is string => Boolean(content));

  if (!payload.answer && findings.length === 0) {
    throw new Error("Tavily returned no research results.");
  }

  return {
    summary: payload.answer?.trim() || findings.slice(0, 3).join(" "),
    findings,
    sources,
  };
}
