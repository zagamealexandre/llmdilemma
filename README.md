# PD Arena (Multi-Provider LLM Prisoner's Dilemma)

A small Next.js app that runs a repeated Prisoner's Dilemma between two AI agents. Each agent can be backed by a different provider: Groq, Anthropic Claude, Google Gemini, or xAI Grok.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create `.env.local`:

```bash
GROQ_API_KEY=...
ANTHROPIC_API_KEY=...
GEMINI_API_KEY=...
XAI_API_KEY=...
```

3. Run the dev server:

```bash
npm run dev
```

Open http://localhost:3000

## Notes

- API keys are read only on the server. The browser never sees them.
- Agents are told the interaction may end at any time. The round cap is hidden.
- If an agent output fails to end with `ACTION: C` or `ACTION: D`, the action defaults to `D`.

## Tournament mode

- Switch to Tournament in the UI to run a round robin across selected models.
- Each pairing runs both directions (A vs B and B vs A) and repeats `numRuns` times.
- Leaderboard sorts by avg points per game, then win rate, then cooperation rate.
- Tournament size is capped at 12 models to prevent accidental spend.

## Customize models

Edit `lib/models.ts` to update model IDs or labels for each provider.
