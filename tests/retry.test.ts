import { describe, expect, it } from "vitest";

import { isRetryableProviderError, retryAsync } from "../lib/retry";

describe("retryAsync", () => {
  it("retries transient provider failures and returns the successful result", async () => {
    let attempts = 0;

    const result = await retryAsync(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error("Too Many Requests (429)");
        return "ok";
      },
      "provider",
      { sleepMs: async () => undefined },
    );

    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("does not retry non-transient validation failures", async () => {
    let attempts = 0;

    await expect(
      retryAsync(
        async () => {
          attempts += 1;
          throw new Error("Invalid company name");
        },
        "provider",
        { sleepMs: async () => undefined },
      ),
    ).rejects.toThrow("provider failed after 3 attempt");

    expect(attempts).toBe(1);
  });
});

describe("isRetryableProviderError", () => {
  it("classifies common rate-limit and timeout errors as retryable", () => {
    expect(isRetryableProviderError(new Error("Request timeout"))).toBe(true);
    expect(isRetryableProviderError(new Error("HTTP 503 unavailable"))).toBe(true);
    expect(isRetryableProviderError(new Error("quota exceeded"))).toBe(true);
  });
});
