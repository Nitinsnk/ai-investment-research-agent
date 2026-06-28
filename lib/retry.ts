export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
  sleepMs?: (ms: number) => Promise<void>;
}

export function providerErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown service error";
}

export function isRetryableProviderError(error: unknown): boolean {
  const text = providerErrorMessage(error).toLowerCase();
  return (
    text.includes("timed out") ||
    text.includes("timeout") ||
    text.includes("too many requests") ||
    text.includes("quota") ||
    text.includes("rate") ||
    text.includes("(408)") ||
    text.includes("(425)") ||
    text.includes("(429)") ||
    text.includes("(500)") ||
    text.includes("(502)") ||
    text.includes("(503)") ||
    text.includes("(504)") ||
    text.includes(" 408") ||
    text.includes(" 425") ||
    text.includes(" 429") ||
    text.includes(" 500") ||
    text.includes(" 502") ||
    text.includes(" 503") ||
    text.includes(" 504") ||
    text.includes("econnreset") ||
    text.includes("etimedout") ||
    text.includes("unavailable")
  );
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function delayForAttempt(attempt: number, baseDelayMs: number, maxDelayMs: number): number {
  const exponentialDelay = baseDelayMs * 2 ** attempt;
  const jitter = Math.floor(Math.random() * Math.min(250, baseDelayMs));
  return Math.min(exponentialDelay + jitter, maxDelayMs);
}

export async function retryAsync<T>(
  operation: () => Promise<T>,
  label: string,
  options: RetryOptions = {},
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 600;
  const maxDelayMs = options.maxDelayMs ?? 5_000;
  const shouldRetry = options.shouldRetry ?? isRetryableProviderError;
  const sleepMs = options.sleepMs ?? defaultSleep;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt === retries || !shouldRetry(error)) break;
      await sleepMs(delayForAttempt(attempt, baseDelayMs, maxDelayMs));
    }
  }

  throw new Error(`${label} failed after ${retries + 1} attempt(s): ${providerErrorMessage(lastError)}`);
}
