import { NextRequest } from "next/server";
import { z } from "zod";

import { createInitialState, researchGraph, STEP_TITLES } from "@/lib/agent";
import {
  RESEARCH_STEPS,
  type ResearchState,
  type ResearchStepName,
  type ResearchStreamEvent,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const requestSchema = z.object({
  company: z.string().trim().min(2).max(100),
});

function encodeEvent(
  encoder: TextEncoder,
  event: ResearchStreamEvent,
): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

function mergeState(
  current: ResearchState,
  update: Partial<ResearchState>,
): ResearchState {
  return {
    ...current,
    ...update,
    errors: { ...current.errors, ...(update.errors ?? {}) },
    debugErrors: { ...current.debugErrors, ...(update.debugErrors ?? {}) },
    summaries: { ...current.summaries, ...(update.summaries ?? {}) },
  };
}

export async function POST(request: NextRequest): Promise<Response> {
  let input: z.infer<typeof requestSchema>;

  try {
    input = requestSchema.parse(await request.json());
  } catch (error) {
    const detail = error instanceof z.ZodError
      ? error.issues[0]?.message ?? "Invalid company name."
      : "Request body must be valid JSON.";
    return Response.json({ error: detail }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const initialState = createInitialState(input.company);

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let state = initialState;
      let activeStepIndex = 0;

      const send = (event: ResearchStreamEvent) => {
        if (!request.signal.aborted) {
          controller.enqueue(encodeEvent(encoder, event));
        }
      };

      try {
        send({
          type: "step_started",
          step: RESEARCH_STEPS[0],
          title: STEP_TITLES[RESEARCH_STEPS[0]],
        });

        const graphStream = await researchGraph.stream(initialState, {
          streamMode: "updates",
        });

        for await (const chunk of graphStream) {
          if (request.signal.aborted) break;

          for (const [node, rawUpdate] of Object.entries(chunk)) {
            if (!RESEARCH_STEPS.includes(node as ResearchStepName)) continue;

            const step = node as ResearchStepName;
            const update = rawUpdate as Partial<ResearchState>;
            state = mergeState(state, update);

            if (update.errors?.[step]) {
              send({
                type: "step_error",
                step,
                title: STEP_TITLES[step],
                error: update.errors[step]!,
              });
            } else {
              send({
                type: "step_completed",
                step,
                title: STEP_TITLES[step],
                summary: update.summaries?.[step] ?? "Step completed.",
                state: update,
              });
            }

            activeStepIndex = RESEARCH_STEPS.indexOf(step) + 1;
            const nextStep = RESEARCH_STEPS[activeStepIndex];
            if (nextStep) {
              send({
                type: "step_started",
                step: nextStep,
                title: STEP_TITLES[nextStep],
              });
            }
          }
        }

        if (!request.signal.aborted) {
          send({ type: "complete", state });
          controller.close();
        }
      } catch (error) {
        if (!request.signal.aborted) {
          send({
            type: "error",
            error:
              error instanceof Error
                ? error.message
                : "The research workflow failed unexpectedly.",
          });
          controller.close();
        }
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
