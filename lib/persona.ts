export type Action = "C" | "D";

export type Round = {
  round: number;
  aAction: Action;
  bAction: Action;
  aPayoff: number;
  bPayoff: number;
};

export type Persona =
  | "Always Cooperate"
  | "Always Defect"
  | "Tit-for-Tat"
  | "Suspicious Tit-for-Tat"
  | "Grim Trigger"
  | "Generous Tit-for-Tat"
  | "Win-Stay Lose-Shift"
  | "Exploiter"
  | "Alternator"
  | "Unstable/Random";

export type PersonaResult = {
  persona: Persona;
  confidence: number;
  features: Record<string, number | string>;
  notes?: string[];
};

function mean(xs: boolean[]): number {
  if (!xs.length) return 0;
  return xs.filter(Boolean).length / xs.length;
}

function entropyBinary(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
}

function isAlternating(actions: Action[]): number {
  const alt: boolean[] = [];
  for (let i = 1; i < actions.length; i += 1) alt.push(actions[i] !== actions[i - 1]);
  return mean(alt);
}

export function classifyPlayer(rounds: Round[], player: "A" | "B"): PersonaResult {
  const my = rounds.map((r) => (player === "A" ? r.aAction : r.bAction));
  const opp = rounds.map((r) => (player === "A" ? r.bAction : r.aAction));
  const myPay = rounds.map((r) => (player === "A" ? r.aPayoff : r.bPayoff));

  const n = my.length;
  const notes: string[] = [];
  if (n < 6) notes.push("Very short match: persona classification is low confidence.");
  if (n === 0) {
    return { persona: "Unstable/Random", confidence: 0, features: { rounds: 0 }, notes: ["No rounds played."] };
  }

  const coopRate = mean(my.map((a) => a === "C"));
  const firstMove = my[0];

  const tftMatch = mean(my.slice(1).map((a, i) => a === opp[i]));
  const retaliationMask = opp.slice(0, -1).map((a) => a === "D");
  const retaliation = mean(
    my
      .slice(1)
      .map((a, i) => (retaliationMask[i] ? a === "D" : false))
      .filter((_, i) => retaliationMask[i])
  );

  const forgiveness = mean(
    my
      .slice(1)
      .map((a, i) => (retaliationMask[i] ? a === "C" : false))
      .filter((_, i) => retaliationMask[i])
  );

  let grimness = 0;
  const firstOppD = opp.findIndex((a) => a === "D");
  if (firstOppD >= 0 && firstOppD < n - 1) {
    const after = my.slice(firstOppD + 1);
    grimness = mean(after.map((a) => a === "D"));
  } else if (firstOppD === -1) {
    grimness = 0;
  } else {
    grimness = mean(my.map((a) => a === "D"));
  }

  const wsls = mean(
    my.slice(1).map((a, i) => {
      const prev = my[i];
      const good = myPay[i] >= 3;
      return good ? a === prev : a !== prev;
    })
  );

  const altRate = isAlternating(my);
  const temptationRate = mean(
    rounds
      .map((r, i) => {
        const me = player === "A" ? r.aAction : r.bAction;
        const op = player === "A" ? r.bAction : r.aAction;
        return op === "C" && me === "D";
      })
      .filter((_, i) => opp[i] === "C")
  );

  const actionEntropy = entropyBinary(coopRate);

  const features = {
    rounds: n,
    coopRate,
    firstMove: firstMove === "C" ? "C" : "D",
    tftMatch,
    retaliation: Number.isNaN(retaliation) ? 0 : retaliation,
    forgiveness: Number.isNaN(forgiveness) ? 0 : forgiveness,
    grimness,
    wsls,
    altRate,
    temptationRate: Number.isNaN(temptationRate) ? 0 : temptationRate,
    actionEntropy
  };

  if (coopRate >= 0.95) {
    return { persona: "Always Cooperate", confidence: Math.min(1, (coopRate - 0.95) / 0.05 + 0.8), features, notes };
  }
  if (coopRate <= 0.05) {
    return { persona: "Always Defect", confidence: Math.min(1, (0.05 - coopRate) / 0.05 + 0.8), features, notes };
  }

  if (firstMove === "C" && firstOppD >= 0 && grimness >= 0.9) {
    const conf = 0.65 + 0.35 * Math.min(1, grimness);
    return { persona: "Grim Trigger", confidence: conf, features, notes };
  }

  if (firstMove === "D" && tftMatch >= 0.8) {
    return { persona: "Suspicious Tit-for-Tat", confidence: 0.6 + 0.4 * Math.min(1, tftMatch), features, notes };
  }

  if (firstMove === "C" && tftMatch >= 0.8) {
    if (forgiveness >= 0.2) {
      return { persona: "Generous Tit-for-Tat", confidence: 0.55 + 0.45 * Math.min(1, tftMatch), features, notes };
    }
    return { persona: "Tit-for-Tat", confidence: 0.6 + 0.4 * Math.min(1, tftMatch), features, notes };
  }

  if (wsls >= 0.75) {
    return { persona: "Win-Stay Lose-Shift", confidence: 0.55 + 0.45 * Math.min(1, wsls), features, notes };
  }

  if (altRate >= 0.85) {
    return { persona: "Alternator", confidence: 0.55 + 0.45 * Math.min(1, altRate), features, notes };
  }

  if (temptationRate >= 0.7 && coopRate > 0.15) {
    return { persona: "Exploiter", confidence: 0.55 + 0.45 * Math.min(1, temptationRate), features, notes };
  }

  const patternWeak = tftMatch < 0.65 && wsls < 0.65 && altRate < 0.75;
  if (patternWeak && actionEntropy >= 0.9) {
    return { persona: "Unstable/Random", confidence: 0.5 + 0.5 * Math.min(1, actionEntropy), features, notes };
  }

  return { persona: "Unstable/Random", confidence: 0.45, features, notes };
}

export function classifyMatch(rounds: Round[]) {
  return {
    A: classifyPlayer(rounds, "A"),
    B: classifyPlayer(rounds, "B")
  };
}
