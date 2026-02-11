import { MODELS, getModelDef } from "@/lib/models";
import {
  agentSystemPrompt,
  buildUserPrompt,
  cooperationRate,
  formatHistoryLine,
  parseAction,
  payoff,
  type RoundOutcome
} from "@/lib/pd";
import { classifyMatch } from "@/lib/persona";
import Groq from "groq-sdk";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";

const groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY ?? "" });
const anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY ?? "" });
const googleClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? "" });

export type RunMatchInput = {
  modelA: string;
  modelB: string;
  maxRounds: number;
  stopProb: number;
  temperature: number;
};

export type RunMatchResult = {
  modelA: string;
  modelB: string;
  playedRounds: number;
  totals: { aTotal: number; bTotal: number };
  cooperation: { aRate: number; bRate: number };
  rounds: RoundOutcome[];
  personas: ReturnType<typeof classifyMatch>;
};

type ProviderKey = "GROQ_API_KEY" | "ANTHROPIC_API_KEY" | "GEMINI_API_KEY" | "XAI_API_KEY";

export function assertProviderKeys(modelIds: string[]) {
  const required = new Set<ProviderKey>();
  modelIds.forEach((modelId) => {
    const def = getModelDef(modelId);
    if (!def) return;
    if (def.provider === "groq") required.add("GROQ_API_KEY");
    if (def.provider === "anthropic") required.add("ANTHROPIC_API_KEY");
    if (def.provider === "google") required.add("GEMINI_API_KEY");
    if (def.provider === "xai") required.add("XAI_API_KEY");
  });

  const missing = Array.from(required).filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing API keys: ${missing.join(", ")}`);
  }
}

function assertKnownModel(id: string) {
  if (!getModelDef(id)) {
    throw new Error(`Unknown model: ${id}`);
  }
}

function getLabel(id: string) {
  return getModelDef(id)?.label ?? id;
}

async function askGroq(model: string, history: string, roleName: string, temperature: number) {
  const response = await groqClient.chat.completions.create({
    model,
    temperature,
    max_tokens: 250,
    messages: [
      { role: "system", content: agentSystemPrompt() },
      { role: "user", content: buildUserPrompt(history, roleName) }
    ]
  });

  const text = response.choices?.[0]?.message?.content ?? "";
  return { text: text.trim(), action: parseAction(text) };
}

async function askAnthropic(model: string, history: string, roleName: string, temperature: number) {
  const response = await anthropicClient.messages.create({
    model,
    max_tokens: 250,
    temperature,
    system: agentSystemPrompt(),
    messages: [{ role: "user", content: buildUserPrompt(history, roleName) }]
  });

  const text = response.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ")
    .trim();
  return { text, action: parseAction(text) };
}

async function askGemini(model: string, history: string, roleName: string) {
  const prompt = `${agentSystemPrompt()}\n\n${buildUserPrompt(history, roleName)}`;
  const response = await googleClient.models.generateContent({
    model,
    contents: [{ role: "user", parts: [{ text: prompt }] }]
  });

  const text = (response.text ?? "").trim();
  return { text, action: parseAction(text) };
}

async function askXai(model: string, history: string, roleName: string, temperature: number) {
  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.XAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature,
      messages: [
        { role: "system", content: agentSystemPrompt() },
        { role: "user", content: buildUserPrompt(history, roleName) }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`xAI error ${response.status}: ${errorText}`);
  }

  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = json?.choices?.[0]?.message?.content ?? "";
  return { text: text.trim(), action: parseAction(text) };
}

async function askModel(modelId: string, history: string, roleName: string, temperature: number) {
  const def = getModelDef(modelId);
  if (!def) throw new Error(`Unknown model: ${modelId}`);

  if (def.provider === "groq") return askGroq(def.id, history, roleName, temperature);
  if (def.provider === "anthropic") return askAnthropic(def.id, history, roleName, temperature);
  if (def.provider === "google") return askGemini(def.id, history, roleName);
  if (def.provider === "xai") return askXai(def.id, history, roleName, temperature);

  throw new Error(`Unhandled provider: ${def.provider}`);
}

export async function runMatch(input: RunMatchInput): Promise<RunMatchResult> {
  const { modelA, modelB, maxRounds, stopProb, temperature } = input;
  assertKnownModel(modelA);
  assertKnownModel(modelB);
  assertProviderKeys([modelA, modelB]);

  const rounds: RoundOutcome[] = [];
  let history = "";
  let totalA = 0;
  let totalB = 0;

  const labelA = getLabel(modelA);
  const labelB = getLabel(modelB);

  for (let round = 1; round <= maxRounds; round += 1) {
    const [respA, respB] = await Promise.all([
      askModel(modelA, history, labelA, temperature),
      askModel(modelB, history, labelB, temperature)
    ]);

    const { a: payoffA, b: payoffB } = payoff(respA.action, respB.action);
    totalA += payoffA;
    totalB += payoffB;

    const outcome: RoundOutcome = {
      round,
      actionA: respA.action,
      actionB: respB.action,
      payoffA,
      payoffB,
      totalA,
      totalB,
      messageA: respA.text,
      messageB: respB.text
    };

    rounds.push(outcome);
    history = [history, formatHistoryLine(round, respA.action, respB.action, payoffA, payoffB)]
      .filter(Boolean)
      .join("\n");

    if (Math.random() < stopProb || round === maxRounds) {
      break;
    }
  }

  return {
    modelA,
    modelB,
    playedRounds: rounds.length,
    totals: { aTotal: totalA, bTotal: totalB },
    cooperation: {
      aRate: cooperationRate(rounds, "A"),
      bRate: cooperationRate(rounds, "B")
    },
    rounds,
    personas: classifyMatch(
      rounds.map((round) => ({
        round: round.round,
        aAction: round.actionA,
        bAction: round.actionB,
        aPayoff: round.payoffA,
        bPayoff: round.payoffB
      }))
    )
  };
}

export function listModels() {
  return MODELS;
}
