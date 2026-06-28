import { describe, expect, it } from "vitest";

import { parseResearchSseChunk } from "../lib/sse";

describe("parseResearchSseChunk", () => {
  it("parses complete research events and preserves incomplete data", () => {
    const first = parseResearchSseChunk(
      "",
      'data: {"type":"step_started","step":"company_lookup","title":"Lookup"}\n\n' +
        'data: {"type":"step_completed","step":"company_lookup"',
    );

    expect(first.events).toHaveLength(1);
    expect(first.events[0]).toMatchObject({
      type: "step_started",
      step: "company_lookup",
    });
    expect(first.remainingBuffer).toContain("step_completed");

    const second = parseResearchSseChunk(
      first.remainingBuffer,
      ',"title":"Lookup","summary":"Done","state":{}}\n\n',
    );

    expect(second.events).toHaveLength(1);
    expect(second.events[0]).toMatchObject({
      type: "step_completed",
      step: "company_lookup",
      summary: "Done",
    });
    expect(second.remainingBuffer).toBe("");
  });

  it("supports CRLF-delimited SSE frames", () => {
    const parsed = parseResearchSseChunk(
      "",
      'data: {"type":"error","error":"failed"}\r\n\r\n',
    );

    expect(parsed.events).toEqual([{ type: "error", error: "failed" }]);
  });
});
