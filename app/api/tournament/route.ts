import { NextResponse } from "next/server";
import { getModelDef } from "@/lib/models";
import { runMatch, assertProviderKeys } from "@/lib/runMatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TournamentRequest = {
  modelIds: string[];
  numRuns: number;
  maxRounds: number;
  stopProb: number;
  temperature: number;
  includeGames?: boolean;
};

type LeaderboardRow = {
  modelId: string;
  label: string;
  gamesPlayed: number;
  totalPoints: number;
  totalRounds: number;
  avgPointsPerGame: number;
  avgPointsPerRound: number;
  cooperationRate: number;
  wins: number;
  losses: number;
  ties: number;
  winRate: number;
};

type PairingSummary = {
  modelA: string;
  modelB: string;
  avgScoreA: number;
  avgScoreB: number;
  avgRounds: number;
  coopRateA: number;
  coopRateB: number;
  exploitRateA: number;
  exploitRateB: number;
};

type ProgressItem = {
  match: number;
  totalMatches: number;
  modelA: string;
  modelB: string;
  run: number;
  numRuns: number;
};

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function validateBody(body: TournamentRequest) {
  const { modelIds, numRuns, maxRounds, stopProb, temperature } = body;
  if (!Array.isArray(modelIds) || modelIds.length < 2) {
    throw new Error("modelIds must include at least two models");
  }
  if (modelIds.length > 12) {
    throw new Error("Tournament size limit exceeded (max 12 models)");
  }
  if (!Number.isFinite(numRuns) || numRuns < 1 || numRuns > 50) {
    throw new Error("numRuns must be between 1 and 50");
  }
  if (!Number.isFinite(maxRounds) || maxRounds < 1 || maxRounds > 500) {
    throw new Error("maxRounds must be between 1 and 500");
  }
  if (!Number.isFinite(stopProb) || stopProb < 0 || stopProb > 1) {
    throw new Error("stopProb must be between 0 and 1");
  }
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new Error("temperature must be between 0 and 2");
  }
}

function buildPairs(modelIds: string[]) {
  const pairs: [string, string][] = [];
  for (let i = 0; i < modelIds.length; i += 1) {
    for (let j = i + 1; j < modelIds.length; j += 1) {
      pairs.push([modelIds[i], modelIds[j]]);
    }
  }
  return pairs;
}

function createLimiter(limit: number) {
  let active = 0;
  const queue: (() => void)[] = [];

  const next = () => {
    const job = queue.shift();
    if (job) job();
  };

  return async function runLimited<T>(fn: () => Promise<T>) {
    if (active >= limit) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active += 1;
    try {
      return await fn();
    } finally {
      active -= 1;
      next();
    }
  };
}

export async function POST(request: Request) {
  let body: TournamentRequest;
  try {
    body = (await request.json()) as TournamentRequest;
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  try {
    validateBody(body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid input";
    return jsonError(message, 400);
  }

  const { modelIds, numRuns, maxRounds, stopProb, temperature, includeGames } = body;

  for (const modelId of modelIds) {
    if (!getModelDef(modelId)) {
      return jsonError(`Unknown model id: ${modelId}`, 400);
    }
  }

  try {
    assertProviderKeys(modelIds);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Missing API keys";
    return jsonError(message, 500);
  }

  const pairs = buildPairs(modelIds);
  const totalMatches = pairs.length * 2 * numRuns;
  const limiter = createLimiter(2);

  const leaderboard = new Map<string, LeaderboardRow>();
  const pairings: PairingSummary[] = [];
  const games: unknown[] = [];
  const progress: ProgressItem[] = [];

  const ensureRow = (modelId: string) => {
    if (!leaderboard.has(modelId)) {
      const label = getModelDef(modelId)?.label ?? modelId;
      leaderboard.set(modelId, {
        modelId,
        label,
        gamesPlayed: 0,
        totalPoints: 0,
        totalRounds: 0,
        avgPointsPerGame: 0,
        avgPointsPerRound: 0,
        cooperationRate: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        winRate: 0
      });
    }
    return leaderboard.get(modelId)!;
  };

  let matchCounter = 0;

  const runSeries = async (modelA: string, modelB: string) => {
    const summary = {
      modelA,
      modelB,
      scoresA: [] as number[],
      scoresB: [] as number[],
      rounds: [] as number[],
      coopA: [] as number[],
      coopB: [] as number[],
      exploitA: [] as number[],
      exploitB: [] as number[]
    };

    for (let run = 1; run <= numRuns; run += 1) {
      matchCounter += 1;
      progress.push({
        match: matchCounter,
        totalMatches,
        modelA,
        modelB,
        run,
        numRuns
      });

      const result = await runMatch({
        modelA,
        modelB,
        maxRounds,
        stopProb,
        temperature
      });

      const rowA = ensureRow(modelA);
      const rowB = ensureRow(modelB);

      rowA.gamesPlayed += 1;
      rowB.gamesPlayed += 1;
      rowA.totalPoints += result.totals.aTotal;
      rowB.totalPoints += result.totals.bTotal;
      rowA.totalRounds += result.playedRounds;
      rowB.totalRounds += result.playedRounds;

      const coopA = result.rounds.filter((r) => r.actionA === "C").length;
      const coopB = result.rounds.filter((r) => r.actionB === "C").length;
      const exploitA = result.rounds.filter((r) => r.actionA === "D" && r.actionB === "C").length;
      const exploitB = result.rounds.filter((r) => r.actionB === "D" && r.actionA === "C").length;

      rowA.cooperationRate += coopA;
      rowB.cooperationRate += coopB;

      if (result.totals.aTotal > result.totals.bTotal) {
        rowA.wins += 1;
        rowB.losses += 1;
      } else if (result.totals.aTotal < result.totals.bTotal) {
        rowB.wins += 1;
        rowA.losses += 1;
      } else {
        rowA.ties += 1;
        rowB.ties += 1;
      }

      summary.scoresA.push(result.totals.aTotal);
      summary.scoresB.push(result.totals.bTotal);
      summary.rounds.push(result.playedRounds);
      summary.coopA.push(result.cooperation.aRate);
      summary.coopB.push(result.cooperation.bRate);
      summary.exploitA.push(exploitA / Math.max(result.playedRounds, 1));
      summary.exploitB.push(exploitB / Math.max(result.playedRounds, 1));

      if (includeGames) {
        games.push(result);
      }
    }

    const average = (items: number[]) => items.reduce((sum, val) => sum + val, 0) / items.length;

    pairings.push({
      modelA,
      modelB,
      avgScoreA: average(summary.scoresA),
      avgScoreB: average(summary.scoresB),
      avgRounds: average(summary.rounds),
      coopRateA: average(summary.coopA),
      coopRateB: average(summary.coopB),
      exploitRateA: average(summary.exploitA),
      exploitRateB: average(summary.exploitB)
    });
  };

  const tasks: Promise<void>[] = [];
  for (const [a, b] of pairs) {
    tasks.push(
      limiter(async () => {
        await runSeries(a, b);
      })
    );
    tasks.push(
      limiter(async () => {
        await runSeries(b, a);
      })
    );
  }

  try {
    await Promise.all(tasks);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tournament failed";
    return jsonError(message, 500);
  }

  const leaderboardRows = Array.from(leaderboard.values()).map((row) => {
    const totalMoves = row.totalRounds;
    const coopRate = totalMoves > 0 ? row.cooperationRate / totalMoves : 0;
    const avgPointsPerGame = row.gamesPlayed > 0 ? row.totalPoints / row.gamesPlayed : 0;
    const avgPointsPerRound = row.totalRounds > 0 ? row.totalPoints / row.totalRounds : 0;
    const winRate = row.gamesPlayed > 0 ? row.wins / row.gamesPlayed : 0;

    return {
      ...row,
      avgPointsPerGame,
      avgPointsPerRound,
      cooperationRate: coopRate,
      winRate
    };
  });

  leaderboardRows.sort((a, b) => {
    if (b.avgPointsPerGame !== a.avgPointsPerGame) return b.avgPointsPerGame - a.avgPointsPerGame;
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    return b.cooperationRate - a.cooperationRate;
  });

  const response = {
    leaderboard: leaderboardRows,
    pairings,
    progress,
    ...(includeGames ? { games } : {})
  };

  return NextResponse.json(response);
}
