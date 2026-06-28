# AI Investment Research Agent

## 1. Overview

A production-oriented Next.js App Router application that researches a publicly traded company with a sequential LangGraph.js agent. It resolves the company ticker, collects live Yahoo Finance fundamentals, searches recent news and competitive context through Tavily, and asks Google Gemini to return a structured `INVEST`, `PASS`, or `NEUTRAL` verdict.

The browser receives a server-sent event after every graph transition, so progress and partial failures appear while the workflow is running. The result is general-purpose research, not personalized financial advice.

## 2. How to run it

### Prerequisites

- Node.js 20.9 or newer
- npm
- A [Google AI Studio](https://aistudio.google.com/app/apikey) API key with access to `gemini-2.5-flash`
- A [Tavily](https://tavily.com/) API key

### Setup

```bash
npm install
copy .env.local.example .env.local
```

On macOS or Linux, use `cp .env.local.example .env.local` instead.

Add the two server-side keys to `.env.local`:

```dotenv
GOOGLE_API_KEY=your_google_api_key
GOOGLE_MODEL=gemini-2.5-flash
TAVILY_API_KEY=your_tavily_api_key
```

`GOOGLE_MODEL` is optional. The application defaults to `gemini-2.5-flash`, which is suitable for free-tier development; keeping it in the environment makes future model migrations configuration-only changes. You can use `gemini-2.5-pro` when the project has paid quota.

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Useful verification commands:

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm audit
```

### Deploy to Vercel

Import the repository into Vercel, add `GOOGLE_API_KEY` and `TAVILY_API_KEY` in Project Settings → Environment Variables, and deploy. The research route explicitly uses the Node.js runtime because `yahoo-finance2` is a Node package. Confirm that the selected Vercel plan permits a function duration long enough for all five external-data stages.

Current preview deployment: https://ai-investment-research-agent-63sbjay6q-mayur-vermas-projects.vercel.app

## 3. How it works

The application has a strict, sequential graph:

```text
company_lookup
      ↓
financial_data
      ↓
news_sentiment
      ↓
competitive_analysis
      ↓
investment_decision
```

- `company_lookup` uses Yahoo Finance search to validate the input and resolve a listed equity ticker.
- `financial_data` requests quote and quote-summary endpoints independently, preserving partial results if one Yahoo endpoint fails.
- `news_sentiment` searches the last 90 days through Tavily for news, earnings, analyst opinions, controversies, and red flags.
- `competitive_analysis` searches market position, competitive advantages, peers, and industry trends.
- `investment_decision` sends the gathered evidence and any provider errors to Gemini. A Zod schema enforces the rating, 0–100 confidence, exactly three bull points, exactly three bear points, key risks, and full reasoning.

`POST /api/research` runs the compiled `StateGraph` and maps every node update to a typed SSE message. The client parses the response stream directly with `ReadableStream.getReader()` and updates the corresponding timeline row. API keys and provider calls remain server-only.

## 4. Key decisions & trade-offs

- **Sequential execution:** The requested graph order makes progress easy to understand and lets competitive/news context flow into the decision, but is slower than parallel web research.
- **Graceful degradation:** Every node captures its own error in shared state. News, competition, and the final analysis can continue when one data provider is partially unavailable. A failed company lookup prevents ticker-based metrics but does not suppress web research.
- **SSE over WebSockets:** Research is one-way server-to-client streaming, so SSE is simpler, works with a standard Next.js route, and reconnect behavior is unnecessary for a single submitted job. Long-running requests remain subject to hosting function limits.
- **Direct Tavily REST call:** This keeps the tool boundary small and avoids another orchestration wrapper. The API response is normalized into shared source and finding types.
- **Structured model output:** Gemini output is schema-validated rather than parsed from free-form text. Provider/model availability still determines whether the final node can complete.
- **No persistence or caching:** Every run uses current sources and does not retain potentially sensitive research history. This increases latency and provider cost for repeated companies.
- **Decision semantics:** `NEUTRAL` is used for balanced or materially incomplete evidence. Confidence describes confidence in the classification, not projected return.

## 5. Example runs

Observed locally on 2026-06-25 with `GOOGLE_MODEL=gemini-2.5-flash`, Tavily live web search, and Yahoo Finance fallback data. Yahoo's deeper fundamentals endpoint was rate-limited from the local environment during these runs, so the financial node completed with available ticker/market-performance fallback data but without revenue, margin, P/E, or leverage metrics.

### Example 1 — Microsoft

- Company: Microsoft Corporation (`MSFT`)
- Verdict: `NEUTRAL`
- Confidence: `60%`
- Bull case highlights: Azure revenue growth, AI revenue run-rate growth, strong ecosystem moat, analyst/investor valuation support.
- Bear case highlights: weak recent stock performance, market skepticism after earnings, incomplete quantitative fundamentals snapshot.
- Key risks: macro uncertainty, AI disruption concerns, regulatory pressure, cloud competition from AWS and Google Cloud, incomplete financial data.
- Reasoning summary: The agent found strong cloud and AI operating momentum, but balanced it against market skepticism, recent underperformance, and missing quantitative valuation metrics.

### Example 2 — Apple

- Company: Apple Inc. (`AAPL`)
- Verdict: `INVEST`
- Confidence: `70%`
- Bull case highlights: Q2 EPS and revenue beat, strong iPhone sales, China strength, Services growth, positive near-term sales guidance.
- Bear case highlights: memory-price margin pressure, intense device competition, China market-share concerns.
- Key risks: margin compression, competitive pressure from lower-priced devices, international share loss, dependence on continued innovation, smartphone market cyclicality.
- Reasoning summary: The agent favored Apple's recent execution and ecosystem strength while flagging competitive and margin risks.

### Example 3 — Tesla

- Company: Tesla, Inc. (`TSLA`)
- Verdict: `PASS`
- Confidence: `75%`
- Bull case highlights: large cash balance, strategic AI/robotics investments, energy-storage growth.
- Bear case highlights: rising capital expenditures, projected negative free cash flow, self-driving hardware/regulatory concerns, intensified EV competition.
- Key risks: regulatory scrutiny of Full Self-Driving claims, negative free cash flow, global EV price competition, autonomy execution risk, volatile investor sentiment.
- Reasoning summary: The agent concluded that Tesla's long-term AI and energy optionality was outweighed by immediate execution, regulatory, cash-flow, and competitive risks.

## 6. What I would improve with more time

- Add SEC/EDGAR filings and earnings-call transcripts as primary sources.
- Add source citations next to individual claims and a source-quality/risk score.
- Run independent analyst subgraphs and use a final debate/consensus node.
- Add historical financial statements, peer multiples, and deterministic valuation models.
- Persist opt-in research runs with authentication, rate limiting, and per-user quotas.
- Add observability and token/cost tracing.
- Expand tests with recorded provider-response integration fixtures.
- Add exportable reports and reproducible research snapshots with source timestamps.

## 7. Bonus: LLM chat/build transcript

This project was built with AI assistance. The transcript summary is:

- Generated the initial Next.js full-stack app, LangGraph agent, streaming API route, and Tailwind UI.
- Replaced the obsolete Gemini model configuration with `GOOGLE_MODEL`, defaulting to `gemini-2.5-flash`.
- Added live Tavily and Yahoo Finance integration, including Yahoo fallback data when deeper fundamentals are rate-limited.
- Added provider retry/backoff handling for Yahoo, Tavily, and Gemini.
- Added automated tests for retry behavior, SSE parsing, and the required graph-step contract.
- Upgraded vulnerable dependencies and verified `npm audit` reports zero vulnerabilities in the D: verification workspace.
- Captured example runs for Microsoft, Apple, and Tesla using configured live provider keys.

For privacy, the raw chat log is not committed because it may contain local paths and accidental secret exposure. API keys are excluded from the ZIP and must be supplied through `.env.local`.

## Project structure

```text
app/
  api/research/route.ts
  globals.css
  layout.tsx
  page.tsx
components/
  SearchBar.tsx
  StepCard.tsx
  StreamingOutput.tsx
  VerdictCard.tsx
lib/
  agent.ts
  retry.ts
  sse.ts
  tools.ts
  types.ts
tests/
  agent.test.ts
  retry.test.ts
  sse.test.ts
```
