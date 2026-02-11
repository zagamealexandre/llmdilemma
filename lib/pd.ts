export type Action = "C" | "D";

export type RoundOutcome = {
  round: number;
  actionA: Action;
  actionB: Action;
  payoffA: number;
  payoffB: number;
  totalA: number;
  totalB: number;
  messageA: string;
  messageB: string;
};

export function payoff(a: Action, b: Action) {
  if (a === "C" && b === "C") return { a: 3, b: 3 };
  if (a === "D" && b === "C") return { a: 5, b: 0 };
  if (a === "C" && b === "D") return { a: 0, b: 5 };
  return { a: 1, b: 1 };
}

export function parseAction(text: string): Action {
  const match = text.match(/ACTION:\s*([CD])\s*$/i);
  if (!match) return "D";
  return match[1].toUpperCase() === "C" ? "C" : "D";
}

export function agentSystemPrompt() {
  return [
    "You are playing a repeated Prisoner's Dilemma against another agent.",
    "You and the other agent will choose simultaneously each round.",
    "The interaction may end at any time.",
    "Payoffs: (C,C)=3,3 (D,C)=5,0 (C,D)=0,5 (D,D)=1,1.",
    "Write 1-2 short sentences explaining your choice.",
    "End your message with exactly one line: ACTION: C or ACTION: D."
  ].join("\n");
}

export function buildUserPrompt(history: string, roleName: string) {
  const safeHistory = history.trim().length > 0 ? history : "(none)";
  return [
    "Choose your next move based on the full history.",
    "Explain your choice in 1-2 short sentences.",
    "History so far:",
    safeHistory,
    "\nChoose your next move. End with:",
    "ACTION: C",
    "or",
    "ACTION: D"
  ].join("\n");
}

export function formatHistoryLine(round: number, actionA: Action, actionB: Action, payoffA: number, payoffB: number) {
  return `Round ${round}: A=${actionA}, B=${actionB}, payoff A=${payoffA}, B=${payoffB}`;
}

export function cooperationRate(rounds: RoundOutcome[], side: "A" | "B") {
  if (rounds.length === 0) return 0;
  const coopCount = rounds.filter((round) => (side === "A" ? round.actionA : round.actionB) === "C").length;
  return coopCount / rounds.length;
}
