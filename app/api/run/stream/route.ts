import { runMatchStream } from "@/lib/runMatchStream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toNumber(value: string | null, fallback: number) {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sseEvent(event: string, payload: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modelA = searchParams.get("modelA");
  const modelB = searchParams.get("modelB");
  const maxRounds = toNumber(searchParams.get("maxRounds"), 50);
  const stopProb = toNumber(searchParams.get("stopProb"), 0.05);
  const temperature = toNumber(searchParams.get("temperature"), 0.7);

  if (!modelA || !modelB) {
    return new Response("Missing modelA or modelB", { status: 400 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      try {
        await runMatchStream(
          { modelA, modelB, maxRounds, stopProb, temperature },
          {
            onMeta(meta) {
              controller.enqueue(sseEvent("meta", meta));
            },
            onRound(round) {
              controller.enqueue(sseEvent("round", round));
            },
            onDone(done) {
              controller.enqueue(sseEvent("done", done));
            }
          }
        );
        controller.close();
      } catch (error) {
        const message = error instanceof Error ? error.message : "Stream error";
        controller.enqueue(sseEvent("error", { message }));
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}
