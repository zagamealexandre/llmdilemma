type RoundLightsProps = {
  rounds: Array<{ aAction?: "C" | "D"; bAction?: "C" | "D" }>;
  maxVisible: number;
};

function actionClass(action?: "C" | "D") {
  if (!action) return "pending";
  return action === "C" ? "coop" : "defect";
}

export default function RoundLights({ rounds, maxVisible }: RoundLightsProps) {
  const slice = rounds.slice(-maxVisible);
  const remaining = Math.max(0, maxVisible - slice.length);

  const padded = [
    ...slice,
    ...Array.from({ length: remaining }).map(() => ({ aAction: undefined, bAction: undefined }))
  ];

  return (
    <div className="round-lights">
      <div className="round-row">
        <span className="row-label a">A</span>
        {padded.map((round, idx) => (
          <span key={`a-${idx}`} className={`pip ${actionClass(round.aAction)}`} />
        ))}
      </div>
      <div className="round-row">
        <span className="row-label b">B</span>
        {padded.map((round, idx) => (
          <span key={`b-${idx}`} className={`pip ${actionClass(round.bAction)}`} />
        ))}
      </div>
    </div>
  );
}
