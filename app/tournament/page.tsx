"use client";

import { useEffect, useMemo, useState } from "react";
import { MODELS } from "@/lib/models";
import ArcadeLayout from "@/components/ArcadeLayout";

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

type TournamentResponse = {
  leaderboard: LeaderboardRow[];
  pairings: PairingSummary[];
  progress: {
    match: number;
    totalMatches: number;
    modelA: string;
    modelB: string;
    run: number;
    numRuns: number;
  }[];
  error?: string;
};

export default function TournamentPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => MODELS.map((model) => model.id));
  const [numRuns, setNumRuns] = useState(10);
  const [maxRounds, setMaxRounds] = useState(50);
  const [stopProb, setStopProb] = useState(0.05);
  const [temperature, setTemperature] = useState(0.7);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TournamentResponse | null>(null);

  const modelMap = useMemo(() => new Map(MODELS.map((model) => [model.id, model])), []);
  const storageKey = "pd-arena:tournament:last";

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as TournamentResponse;
        setResult(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleModel = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const totalMatches = useMemo(() => {
    const n = selectedIds.length;
    if (n < 2) return 0;
    return (n * (n - 1)) / 2 * 2 * numRuns;
  }, [selectedIds.length, numRuns]);

  const runTournament = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/tournament", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelIds: selectedIds,
          numRuns,
          maxRounds,
          stopProb,
          temperature
        })
      });

      const json = (await response.json()) as TournamentResponse;
      if (!response.ok) {
        setError(json.error ?? "Failed to run tournament");
        return;
      }

      setResult(json);
      try {
        localStorage.setItem(storageKey, JSON.stringify(json));
      } catch {
        // ignore
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ArcadeLayout>
      <div className="arcade-title">TOURNAMENT MODE</div>
      <div style={{ textAlign: "center", marginBottom: 12, fontSize: 12 }}>
        <a href="/" style={{ color: "rgba(255,244,220,0.9)" }}>
          Back to Single Match
        </a>
      </div>
      <div style={{ textAlign: "center", maxWidth: 780, margin: "0 auto 20px", fontSize: 13, color: "rgba(255,244,220,0.8)" }}>
        Round-robin arena. Every model plays every other model, in both directions, repeated across multiple runs.
      </div>
      <div className="control-card">
        <div className="control-row">
          <div>
            <div className="arcade-label">Models in tournament</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
              <button
                className="arcade-button"
                style={{ background: "#e6ddd3", color: "#3a2a12" }}
                onClick={() => setSelectedIds(MODELS.map((model) => model.id))}
                disabled={loading}
              >
                Select all
              </button>
              <button
                className="arcade-button"
                style={{ background: "#e6ddd3", color: "#3a2a12" }}
                onClick={() => setSelectedIds([])}
                disabled={loading}
              >
                Clear
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginTop: 12 }}>
              {MODELS.map((model) => (
                <label key={model.id} className="player-panel left" style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, minHeight: 0 }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(model.id)}
                    onChange={() => toggleModel(model.id)}
                    disabled={loading}
                  />
                  <span>{model.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="control-row">
          <div>
            <div className="arcade-label">Runs per pairing</div>
            <input className="arcade-input" type="number" min={1} max={50} value={numRuns} onChange={(event) => setNumRuns(Number(event.target.value))} disabled={loading} />
          </div>
          <div>
            <div className="arcade-label">Max rounds (hidden)</div>
            <input className="arcade-input" type="number" min={1} max={500} value={maxRounds} onChange={(event) => setMaxRounds(Number(event.target.value))} disabled={loading} />
          </div>
          <div>
            <div className="arcade-label info-wrap">
              Stop probability
              <span className="info-icon">
                ?
                <span className="tooltip">
                  Chance the match ends after each round. Lower values make longer games.
                </span>
              </span>
            </div>
            <input className="arcade-input" type="number" min={0} max={1} step={0.01} value={stopProb} onChange={(event) => setStopProb(Number(event.target.value))} disabled={loading} />
          </div>
          <div>
            <div className="arcade-label info-wrap">
              Temperature
              <span className="info-icon">
                ?
                <span className="tooltip">
                  Controls randomness. Lower = more consistent strategy, higher = more unpredictable behavior.
                </span>
              </span>
            </div>
            <input className="arcade-input" type="number" min={0} max={2} step={0.1} value={temperature} onChange={(event) => setTemperature(Number(event.target.value))} disabled={loading} />
          </div>
        </div>

        <div className="control-row" style={{ alignItems: "center" }}>
          <button className="arcade-button" onClick={runTournament} disabled={loading}>
            {loading ? "RUNNING..." : "START TOURNAMENT"}
          </button>
          <div style={{ fontSize: 12, color: "rgba(255,244,220,0.7)" }}>
            Matches: {totalMatches}
          </div>
          {error ? <div style={{ color: "#ffb3a1" }}>{error}</div> : null}
        </div>
      </div>

      {result ? (
        <div style={{ display: "grid", gap: 20, marginTop: 24 }}>
          <div className="log-panel">
            <div style={{ marginBottom: 12, fontWeight: 700 }}>Leaderboard</div>
            <table>
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Total points</th>
                  <th>Avg / game</th>
                  <th>Avg / round</th>
                  <th>Coop rate</th>
                  <th>Win rate</th>
                  <th>W-L-T</th>
                </tr>
              </thead>
              <tbody>
                {result.leaderboard.map((row) => (
                  <tr key={row.modelId}>
                    <td>{row.label}</td>
                    <td>{row.totalPoints.toFixed(2)}</td>
                    <td>{row.avgPointsPerGame.toFixed(2)}</td>
                    <td>{row.avgPointsPerRound.toFixed(2)}</td>
                    <td>{(row.cooperationRate * 100).toFixed(1)}%</td>
                    <td>{(row.winRate * 100).toFixed(1)}%</td>
                    <td>
                      {row.wins}-{row.losses}-{row.ties}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="log-panel">
            <div style={{ marginBottom: 12, fontWeight: 700 }}>Pairings</div>
            <table>
              <thead>
                <tr>
                  <th>Matchup</th>
                  <th>Avg score (A,B)</th>
                  <th>Avg rounds</th>
                  <th>Coop (A,B)</th>
                  <th>Exploit (A,B)</th>
                </tr>
              </thead>
              <tbody>
                {result.pairings.map((pair, idx) => (
                  <tr key={`${pair.modelA}-${pair.modelB}-${idx}`}>
                    <td>
                      {modelMap.get(pair.modelA)?.label ?? pair.modelA} vs {modelMap.get(pair.modelB)?.label ?? pair.modelB}
                    </td>
                    <td>
                      {pair.avgScoreA.toFixed(2)},{pair.avgScoreB.toFixed(2)}
                    </td>
                    <td>{pair.avgRounds.toFixed(1)}</td>
                    <td>
                      {(pair.coopRateA * 100).toFixed(1)}%,{(pair.coopRateB * 100).toFixed(1)}%
                    </td>
                    <td>
                      {(pair.exploitRateA * 100).toFixed(1)}%,{(pair.exploitRateB * 100).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </ArcadeLayout>
  );
}
