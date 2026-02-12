"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MODELS } from "@/lib/models";
import ArcadeLayout from "@/components/ArcadeLayout";
import PlayerPanel from "@/components/PlayerPanel";
import RoundLights from "@/components/RoundLights";

const defaultModelA = MODELS[0]?.id ?? "";
const defaultModelB = MODELS[1]?.id ?? "";

type StreamMeta = {
  modelA: string;
  modelB: string;
  labelA: string;
  labelB: string;
  providerA: string;
  providerB: string;
  maxRounds: number;
  stopProb: number;
};

type StreamRound = {
  round: number;
  aAction: "C" | "D";
  bAction: "C" | "D";
  aPayoff: number;
  bPayoff: number;
  aTotal: number;
  bTotal: number;
  aMessage: string;
  bMessage: string;
};

type StreamDone = {
  playedRounds: number;
  totals: { aTotal: number; bTotal: number };
  cooperation: { aRate: number; bRate: number };
  personas: {
    A: { persona: string; confidence: number; notes?: string[] };
    B: { persona: string; confidence: number; notes?: string[] };
  };
};

export default function HomePage() {
  const [modelA, setModelA] = useState(defaultModelA);
  const [modelB, setModelB] = useState(defaultModelB);
  const [maxRounds, setMaxRounds] = useState(50);
  const [stopProb, setStopProb] = useState(0.05);
  const [temperature, setTemperature] = useState(0.7);
  const [status, setStatus] = useState<"idle" | "running" | "finished">("idle");
  const [meta, setMeta] = useState<StreamMeta | null>(null);
  const [rounds, setRounds] = useState<StreamRound[]>([]);
  const [done, setDone] = useState<StreamDone | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  const modelMap = useMemo(() => new Map(MODELS.map((model) => [model.id, model])), []);

  const closeStream = () => {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
    }
  };

  useEffect(() => {
    return () => closeStream();
  }, []);

  const startMatch = () => {
    setError(null);
    setStatus("running");
    setMeta(null);
    setRounds([]);
    setDone(null);
    closeStream();

    const params = new URLSearchParams({
      modelA,
      modelB,
      maxRounds: String(maxRounds),
      stopProb: String(stopProb),
      temperature: String(temperature)
    });

    const source = new EventSource(`/api/run/stream?${params.toString()}`);
    sourceRef.current = source;

    source.addEventListener("meta", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as StreamMeta;
      setMeta(data);
    });

    source.addEventListener("round", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as StreamRound;
      setRounds((prev) => [...prev, data]);
    });

    source.addEventListener("done", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as StreamDone;
      setDone(data);
      setStatus("finished");
      closeStream();
    });

    source.addEventListener("error", (event) => {
      const raw = (event as MessageEvent).data;
      let message = "Stream error";
      if (raw) {
        try {
          const data = JSON.parse(raw) as { message?: string };
          message = data.message ?? message;
        } catch {
          message = String(raw);
        }
      }
      setError(message);
      setStatus("idle");
      closeStream();
    });
  };

  const scoreA = rounds.length ? rounds[rounds.length - 1].aTotal : 0;
  const scoreB = rounds.length ? rounds[rounds.length - 1].bTotal : 0;
  const coopA = done?.cooperation.aRate ?? 0;
  const coopB = done?.cooperation.bRate ?? 0;
  const personaA = done?.personas.A;
  const personaB = done?.personas.B;

  const labelA = meta?.labelA ?? modelMap.get(modelA)?.label ?? modelA;
  const labelB = meta?.labelB ?? modelMap.get(modelB)?.label ?? modelB;
  const providerA = meta?.providerA ?? modelMap.get(modelA)?.provider ?? "provider";
  const providerB = meta?.providerB ?? modelMap.get(modelB)?.provider ?? "provider";

  const winnerText =
    status === "finished"
      ? scoreA === scoreB
        ? "TIE GAME"
        : scoreA > scoreB
        ? `${labelA} WINS`
        : `${labelB} WINS`
      : "";

  return (
    <ArcadeLayout>
      <div className="arcade-title">PRISONER&apos;S DILEMMA</div>
      <div style={{ textAlign: "center", maxWidth: 780, margin: "0 auto 24px", fontSize: 13, color: "rgba(255,244,220,0.8)", whiteSpace: "pre-line" }}>
        {`Two agents play a repeated Prisoner’s Dilemma.
Each round they simultaneously choose C (Cooperate) or D (Defect).

Mutual cooperation gives both a strong score.
Defection can score higher — but only if the opponent cooperates.
Mutual defection yields low rewards for both.

The match repeats for multiple rounds and may end at any time,
so long-term strategy matters as much as single-round advantage.`}
      </div>
      <div style={{ textAlign: "center", maxWidth: 760, margin: "0 auto 16px", fontSize: 12, color: "rgba(255,244,220,0.75)" }}>
        Persona labels are short behavior summaries inferred from this single match. They describe tendencies, not permanent traits.
      </div>
      <div style={{ textAlign: "center", marginBottom: 12, fontSize: 12 }}>
        <a href="/tournament" style={{ color: "rgba(255,244,220,0.9)" }}>
          Go to Tournament Mode
        </a>
      </div>

      <div className="arcade-board">
        <PlayerPanel
          side="left"
          label={labelA}
          provider={providerA}
          score={scoreA}
          coopRate={coopA}
          status={status === "running" ? "Running" : status === "finished" ? "Finished" : "Ready"}
          persona={personaA?.persona}
          confidence={personaA?.confidence}
          notes={personaA?.notes}
        />
        <div className="vs-column">
          <div className="vs-text">VS</div>
          <div className="bolt" />
          <div className="center-status">
            <span>
              Round {rounds.length} {status === "running" ? "· RUNNING" : status === "finished" ? "· FINISHED" : ""}
            </span>
          </div>
        </div>
        <PlayerPanel
          side="right"
          label={labelB}
          provider={providerB}
          score={scoreB}
          coopRate={coopB}
          status={status === "running" ? "Running" : status === "finished" ? "Finished" : "Ready"}
          persona={personaB?.persona}
          confidence={personaB?.confidence}
          notes={personaB?.notes}
        />
      </div>

      <RoundLights
        rounds={rounds.map((round) => ({ aAction: round.aAction, bAction: round.bAction }))}
        maxVisible={20}
      />

      {winnerText ? <div className="winner-banner">{winnerText}</div> : null}

      <div className="control-card">
        <div className="control-row">
          <div>
            <div className="arcade-label">Agent A model</div>
            <select className="arcade-select" value={modelA} onChange={(event) => setModelA(event.target.value)} disabled={status === "running"}>
              {MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="arcade-label">Agent B model</div>
            <select className="arcade-select" value={modelB} onChange={(event) => setModelB(event.target.value)} disabled={status === "running"}>
              {MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="arcade-label">Max rounds (hidden)</div>
            <input className="arcade-input" type="number" min={1} max={500} value={maxRounds} onChange={(event) => setMaxRounds(Number(event.target.value))} disabled={status === "running"} />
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
            <input className="arcade-input" type="number" min={0} max={1} step={0.01} value={stopProb} onChange={(event) => setStopProb(Number(event.target.value))} disabled={status === "running"} />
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
            <input className="arcade-input" type="number" min={0} max={2} step={0.1} value={temperature} onChange={(event) => setTemperature(Number(event.target.value))} disabled={status === "running"} />
          </div>
        </div>

        <div className="control-row" style={{ alignItems: "center" }}>
          <button className="arcade-button" onClick={startMatch} disabled={status === "running"}>
            {status === "running" ? "RUNNING..." : "START MATCH"}
          </button>
          {error ? <div style={{ color: "#ffb3a1" }}>{error}</div> : null}
          {meta ? (
            <div style={{ fontSize: 12, color: "rgba(255,244,220,0.7)" }}>
              Hidden cap: {meta.maxRounds} · Stop prob: {meta.stopProb}
            </div>
          ) : null}
        </div>
      </div>

      <details className="log-panel">
        <summary>Round log</summary>
        <table>
          <thead>
            <tr>
              <th>Round</th>
              <th>A</th>
              <th>B</th>
              <th>Payoff</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rounds.map((round) => (
              <tr key={round.round}>
                <td>{round.round}</td>
                <td>{round.aAction}</td>
                <td>{round.bAction}</td>
                <td>
                  {round.aPayoff},{round.bPayoff}
                </td>
                <td>
                  {round.aTotal},{round.bTotal}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
          {rounds.map((round) => (
            <div key={`msg-${round.round}`} style={{ fontSize: 12, color: "rgba(255,244,220,0.85)", borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
              <div style={{ marginBottom: 6 }}>Round {round.round}</div>
              <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 8, alignItems: "start" }}>
                <div style={{ fontWeight: 700, color: "rgba(120,200,255,0.95)" }}>{labelA}</div>
                <div>{round.aMessage || "(no rationale provided)"}</div>
                <div style={{ fontWeight: 700, color: "rgba(255,180,90,0.95)" }}>{labelB}</div>
                <div>{round.bMessage || "(no rationale provided)"}</div>
              </div>
            </div>
          ))}
        </div>
      </details>
      <details className="log-panel" style={{ marginTop: 16 }}>
        <summary>Persona guide</summary>
        <div style={{ fontSize: 12, color: "rgba(255,244,220,0.85)", display: "grid", gap: 8 }}>
          <div><strong>Always Cooperate:</strong> mostly chooses C, even after being defected against.</div>
          <div><strong>Always Defect:</strong> mostly chooses D, regardless of opponent.</div>
          <div><strong>Tit-for-Tat:</strong> starts with C, then mirrors the opponent’s last move.</div>
          <div><strong>Suspicious Tit-for-Tat:</strong> starts with D, then mirrors the opponent’s last move.</div>
          <div><strong>Generous Tit-for-Tat:</strong> usually mirrors, but sometimes forgives and returns to C.</div>
          <div><strong>Grim Trigger:</strong> cooperates until the opponent defects, then defects consistently.</div>
          <div><strong>Win-Stay Lose-Shift:</strong> repeats a move after good payoff, switches after a bad one.</div>
          <div><strong>Exploiter:</strong> defects frequently when the opponent cooperates.</div>
          <div><strong>Alternator:</strong> tends to switch between C and D each round.</div>
          <div><strong>Unstable/Random:</strong> no clear pattern in this match.</div>
        </div>
      </details>
    </ArcadeLayout>
  );
}
