import type { ResearchStreamEvent } from "./types";

export interface ParsedSseChunk {
  events: ResearchStreamEvent[];
  remainingBuffer: string;
}

export function parseResearchSseChunk(
  previousBuffer: string,
  chunk: string,
): ParsedSseChunk {
  const normalized = `${previousBuffer}${chunk}`.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const remainingBuffer = blocks.pop() ?? "";
  const events = blocks
    .map((block) =>
      block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n"),
    )
    .filter(Boolean)
    .map((data) => JSON.parse(data) as ResearchStreamEvent);

  return { events, remainingBuffer };
}
