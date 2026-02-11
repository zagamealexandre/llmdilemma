export type Provider = "groq" | "anthropic" | "google" | "xai";

export type ModelDef = {
  id: string;
  label: string;
  provider: Provider;
};

export const MODELS: ModelDef[] = [
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (Groq)", provider: "groq" },
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Groq)", provider: "groq" },
  { id: "openai/gpt-oss-120b", label: "GPT OSS 120B (Groq)", provider: "groq" },
  { id: "openai/gpt-oss-20b", label: "GPT OSS 20B (Groq)", provider: "groq" },
  { id: "claude-opus-4-6", label: "Claude Opus 4.6 (Anthropic)", provider: "anthropic" },
  { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5 (Anthropic)", provider: "anthropic" },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (Anthropic)", provider: "anthropic" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Google)", provider: "google" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (Google)", provider: "google" },
  { id: "grok-4-1-fast-reasoning", label: "Grok 4.1 Fast Reasoning (xAI)", provider: "xai" },
  { id: "grok-3-mini", label: "Grok 3 Mini (xAI)", provider: "xai" }
];

export function getModelDef(id: string): ModelDef | undefined {
  return MODELS.find((model) => model.id === id);
}
