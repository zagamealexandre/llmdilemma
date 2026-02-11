type PlayerPanelProps = {
  side: "left" | "right";
  label: string;
  provider: string;
  score: number;
  coopRate: number;
  status: string;
  persona?: string;
  confidence?: number;
  notes?: string[];
};

export default function PlayerPanel({
  side,
  label,
  provider,
  score,
  coopRate,
  status,
  persona,
  confidence,
  notes
}: PlayerPanelProps) {
  return (
    <div className={`player-panel ${side}`}>
      <div className="panel-header">
        <span className="panel-badge">{provider}</span>
        <span className="panel-status">{status}</span>
      </div>
      <div className={`panel-title ${side}`}>{label}</div>
      {persona ? (
        <div className="panel-persona">
          {persona} {typeof confidence === "number" ? `· ${(confidence * 100).toFixed(0)}%` : ""}
        </div>
      ) : null}
      <div className="panel-score">{score}</div>
      <div className="panel-meta">Cooperation: {(coopRate * 100).toFixed(1)}%</div>
      {notes && notes.length > 0 ? (
        <div className="panel-notes">{notes[0]}</div>
      ) : null}
    </div>
  );
}
