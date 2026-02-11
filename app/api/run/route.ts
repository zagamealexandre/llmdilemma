import { NextResponse } from "next/server";
import { listModels, runMatch } from "@/lib/runMatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RunRequest = {
  modelA: string;
  modelB: string;
  maxRounds: number;
  stopProb: number;
  temperature?: number;
};

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let body: RunRequest;
  try {
    body = (await request.json()) as RunRequest;
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const { modelA, modelB, maxRounds, stopProb, temperature } = body ?? {};
  if (!modelA || !modelB) return jsonError("modelA and modelB are required", 400);
  if (!Number.isFinite(maxRounds) || maxRounds < 1 || maxRounds > 500) {
    return jsonError("maxRounds must be between 1 and 500", 400);
  }
  if (!Number.isFinite(stopProb) || stopProb < 0 || stopProb > 1) {
    return jsonError("stopProb must be between 0 and 1", 400);
  }

  try {
    const safeTemperature = typeof temperature === "number" && Number.isFinite(temperature) ? temperature : 0.7;
    const result = await runMatch({
      modelA,
      modelB,
      maxRounds,
      stopProb,
      temperature: safeTemperature
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return jsonError(message, 500);
  }
}

export function GET() {
  return NextResponse.json({ models: listModels() });
}
