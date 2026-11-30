import { BAND_LABEL, type MediaScore } from '../../extension/src/lib/media-score';

/** The score part of a result sheet: the number, where it sits on the three bands, and why. Shared by the file and link checks. */
export function ScorePart({ score: s, label }: { score: MediaScore; label?: string }) {
  if (s.score === null) return null;
  const score = { ...s, score: s.score };
  return (
    <section className={`sheet-part score ${score.band}`}>
      <div className="score-line">
        <span className="score-big">{score.score}</span>
        <span className="score-of">/100</span>
        <strong>{label ?? BAND_LABEL[score.band]}</strong>
      </div>
      <div className="scale" role="img" aria-label={`Score ${score.score} of 100: ${score.score >= 60 ? 'Fishy' : score.score >= 25 ? 'Suspect' : 'Looks OK'}`}>
        <div className="scale-bar">
          <span className="scale-zone low" style={{ width: '25%' }} />
          <span className="scale-zone some" style={{ width: '35%' }} />
          <span className="scale-zone high" style={{ width: '40%' }} />
          <span className="scale-mark" style={{ left: `${Math.min(99, Math.max(1, score.score))}%` }} />
        </div>
        <div className="scale-labels" aria-hidden="true">
          <span style={{ width: '25%' }}>Looks OK · 0–24</span>
          <span style={{ width: '35%' }}>Suspect · 25–59</span>
          <span style={{ width: '40%' }}>Fishy · 60–100</span>
        </div>
      </div>
      {score.reasons.length > 0 && (
        <ul className="why-list">
          {score.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
