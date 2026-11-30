import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BAND_LABEL, lrLabel, scoreMedia, STAMP, whySentence } from '../../lib/media-score';
import { buildStops, pinsOf, zoomFor, type Stop } from '../../lib/replay';
import { recordReplay, videoType } from '../../lib/replay-video';
import type { MediaAssessment, MediaCheck } from '../../lib/types';
import { DetailHead, Icon, Note, Privacy, SourceBadge } from '../components';
import { useFirstSeen } from '../motion';
import { DropZone, EyeChart, Filmstrip, HybridTrail, PitchChart, ScamType, ScoreRing, Stamp } from '../scanner';

interface Props {
  items: MediaCheck[];
  busy: boolean;
  /** The check to bring into view (from "Your checks"). */
  focusId?: string | null;
  onBack: () => void;
  onFile: (file: File) => void;
  /** What kind of scam all the checks together point to. */
  patterns?: string[];
  patternInfo?: (name: string) => { signs?: string[]; action?: string } | undefined;
  /** Check the call's video again while the caller passes a hand across their face. */
  onChallenge?: () => void;
  /** 5 s of the call: does the mouth move with the voice? */
  onLipSync?: () => void;
  /** Report a picture as a scam (its fingerprint only). */
  onReport?: (id: string) => void;
}

const TITLE: Record<MediaCheck['kind'], string> = { picture: 'Picture', document: 'Document', voice: 'Voice', frame: 'Video call', site: 'Website' };

const LOOKS: Record<MediaAssessment, { picture: string; voice: string; site: string }> = {
  likely_ai: { picture: 'Looks made by AI', voice: 'Sounds like a cloned voice', site: 'Looks like a scam website' },
  likely_edited: { picture: 'Looks edited', voice: 'Sounds spliced together', site: 'Looks suspicious' },
  no_clear_signs: { picture: 'No clear signs', voice: 'No clear signs', site: 'No clear signs' },
  unclear: { picture: 'Hard to tell', voice: 'Hard to tell', site: 'Hard to tell' },
};

const looks = (kind: MediaCheck['kind'], a: MediaAssessment) => (kind === 'voice' ? LOOKS[a].voice : kind === 'site' ? LOOKS[a].site : LOOKS[a].picture);

function kindIcon(kind: MediaCheck['kind'], size = 16) {
  return kind === 'voice' ? Icon.mic(size) : kind === 'frame' ? Icon.video(size) : kind === 'site' ? Icon.link(size) : kind === 'document' ? Icon.file(size) : Icon.image(size);
}

/** Plays the replay: frames advance, then each area Gemini pointed at is zoomed into and explained. */
function useReplay(item: MediaCheck, stops: Stop[]) {
  const [at, setAt] = useState<number | null>(null);
  const scanning = item.gemini === undefined;
  const wasScanning = useRef(scanning);
  // Plays once by itself when a check finishes (not for checks reopened from the history).
  useEffect(() => {
    if (wasScanning.current && !scanning && stops.length) setAt(0);
    wasScanning.current = scanning;
  }, [scanning, stops.length]);
  useEffect(() => {
    if (at === null) return;
    const t = setTimeout(() => setAt(at + 1 < stops.length ? at + 1 : null), stops[at]?.ms ?? 0);
    return () => clearTimeout(t);
  }, [at, stops]);
  return { stop: at === null ? null : (stops[at] ?? null), playing: at !== null, play: () => setAt(0), halt: () => setAt(null) };
}

function Preview({ item, stamp }: { item: MediaCheck; stamp: ReactNode }) {
  const scanning = item.gemini === undefined;
  const [heat, setHeat] = useState(false);
  // A video check opens on the frame Gemini pointed at first.
  const firstPinned = item.gemini?.signs.find((sg) => sg.box && sg.frame !== undefined)?.frame;
  const [picked, setPicked] = useState(firstPinned ?? 0);
  // When the result arrives after the frames, move to that frame.
  useEffect(() => {
    if (firstPinned !== undefined) setPicked(firstPinned);
  }, [firstPinned]);
  const allPins = pinsOf(item);
  const stops = useMemo(() => (scanning ? [] : buildStops(item)), [item, scanning]);
  const replay = useReplay(item, stops);
  // Tapping a numbered area zooms into it; tapping again (or the picture) zooms out.
  const [zoomed, setZoomed] = useState<number | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [saveError, setSaveError] = useState('');
  const frame = replay.stop?.frame ?? picked;
  const focus = replay.playing ? replay.stop?.pin : allPins.find((p) => p.n === zoomed);
  const pins = allPins.filter((x) => (item.frames ? x.frame === frame : true));
  const z = zoomFor(focus?.box);
  const caption = replay.stop?.caption ?? (focus && !replay.playing ? focus.label : undefined);

  const save = async () => {
    setSaveError('');
    setSaving(0);
    try {
      const score = scoreMedia(item);
      const images = item.frames?.length ? item.frames : item.preview ? [item.preview] : [];
      const band = score.score === null || score.band === 'pending' ? 'low' : score.band;
      const { blob, ext } = await recordReplay(
        { stops, images, band: STAMP[band], bandColor: band === 'high' ? '#cf2419' : band === 'some' ? '#f7d51d' : '#1a5634', why: whySentence(score) },
        (f) => setSaving(f),
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fishy-${item.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'check'}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'The video could not be made.');
    } finally {
      setSaving(null);
    }
  };

  if (item.kind === 'voice') {
    return (
      <>
      <div className="media-frame voice">
        {item.levels?.length ? (
          <div className={`wave${scanning ? ' listening' : ''}`} aria-hidden="true">
            {item.levels.map((h, i) => (
              <span key={i} style={{ height: `${Math.max(6, Math.round(h * 100))}%`, '--i': i } as CSSProperties} />
            ))}
          </div>
        ) : (
          <span className="voice-placeholder">{Icon.mic(28)}</span>
        )}
        {stamp}
      </div>
      {item.forensics?.pitch && <PitchChart pitch={item.forensics.pitch} />}
      </>
    );
  }
  const shown = item.frames?.[frame] ?? item.preview;
  const heatmap = item.forensics?.heatmap;
  const isVideo = !!item.frames && item.frames.length > 1;
  return (
    <>
      <div
        className={`media-frame${scanning ? ' scanning' : ''}${isVideo ? ' reel' : ''}${focus ? ' zoomed' : ''}`}
        onClick={() => !replay.playing && zoomed !== null && setZoomed(null)}
      >
        <div className="media-view">
        <div className="media-stage" style={{ transform: `translate(${z.tx * 100}%, ${z.ty * 100}%) scale(${z.s})`, '--z': z.s } as CSSProperties}>
          {shown ? (
            <img className="media-preview" src={shown} alt={`The ${TITLE[item.kind].toLowerCase()} that was checked`} />
          ) : (
            <span className="voice-placeholder">{kindIcon(item.kind, 28)}</span>
          )}
          {heatmap && heat && <img className="media-heat" src={heatmap} alt="" aria-hidden="true" />}
          {pins.map((pin) => (
            <button
              key={`pin${pin.n}`}
              className={`pin-box${focus?.n === pin.n ? ' on' : ''}`}
              title={pin.label}
              aria-label={`Zoom into area ${pin.n}: ${pin.label}`}
              aria-pressed={focus?.n === pin.n}
              disabled={replay.playing}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((n) => (n === pin.n ? null : pin.n));
              }}
              style={{ left: `${pin.box.x0 * 100}%`, top: `${pin.box.y0 * 100}%`, width: `${(pin.box.x1 - pin.box.x0) * 100}%`, height: `${(pin.box.y1 - pin.box.y0) * 100}%` }}
            >
              <span className="pin-num">{pin.n}</span>
            </button>
          ))}
          {item.forensics?.boxes?.map((b, i) => (
            <span key={i} className="media-box" aria-hidden="true" style={{ left: `${b.x0 * 100}%`, top: `${b.y0 * 100}%`, width: `${(b.x1 - b.x0) * 100}%`, height: `${(b.y1 - b.y0) * 100}%` }} />
          ))}
        </div>
        {scanning && <span className="scan-line" aria-hidden="true" />}
        {isVideo && replay.playing && <span className="reel-count">Frame {frame + 1} of {item.frames!.length}</span>}
        {!focus && stamp}
        </div>
        {/* Under the picture, so it never covers the area it describes. */}
        {allPins.length > 0 && !scanning && (
          <span className={`replay-caption${caption ? '' : ' idle'}`} aria-live="polite">
            {focus && <span className="pin-num">{focus.n}</span>}
            <span>{caption ?? 'Tap a numbered box to zoom in.'}</span>
          </span>
        )}
      </div>
      {isVideo && (
        <Filmstrip
          frames={item.frames!}
          motion={item.forensics?.motion}
          picked={frame}
          onPick={(i) => {
            replay.halt();
            setZoomed(null);
            setPicked(i);
          }}
        />
      )}
      {stops.length > 0 && (
        <div className="replay-row">
          <button
            className="replay-btn"
            onClick={() => {
              setZoomed(null);
              if (replay.playing) replay.halt();
              else replay.play();
            }}
          >
            {replay.playing ? Icon.stop(14) : Icon.play(14)}
            {replay.playing ? 'Stop' : isVideo ? 'Replay what’s fishy' : 'Show me what’s fishy'}
          </button>
          {videoType() && (
            <button className="replay-btn ghost" onClick={save} disabled={saving !== null}>
              {Icon.download(14)}
              {saving !== null ? `Making the video… ${Math.round(saving * 100)}%` : 'Save video'}
            </button>
          )}
        </div>
      )}
      {saveError && <p className="replay-error" role="alert">{saveError}</p>}
      {heatmap && (
        <button className="heat-toggle" aria-pressed={heat} onClick={() => setHeat((h) => !h)}>
          {heat ? 'Hide the heat map' : 'Show the re-save heat map'}
        </button>
      )}
    </>
  );
}

function Card({ item, focused, onChallenge, onLipSync, onReport }: { item: MediaCheck; focused: boolean; onChallenge?: () => void; onLipSync?: () => void; onReport?: (id: string) => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [focused]);
  // The weights (×3, ÷2) are for people who ask how it's scored, not for the first look.
  const [showOdds, setShowOdds] = useState(false);
  const s = scoreMedia(item);
  const voice = item.kind === 'voice';
  const g = item.gemini;
  const pending = g === undefined;
  // The stamp and the ring play once per result, not again on every visit.
  const first = useFirstSeen(`media:${item.id}:${s.score ?? 'x'}`);
  const why = whySentence(s);

  return (
    <article ref={ref} className={`surface media-card${focused ? ' focused' : ''}`} aria-label={`${TITLE[item.kind]}: ${item.name}`}>
      <header className="media-head">
        <span className="media-kind">{kindIcon(item.kind)}</span>
        <span className="grow">
          <span className="row-title media-name" title={item.name}>{item.name}</span>
          <span className="row-detail">{item.demo ? 'Demo result' : `${TITLE[item.kind]} · checked ${item.at}`}</span>
        </span>
      </header>

      <Preview item={item} stamp={s.score !== null ? <Stamp band={s.band} play={first} /> : null} />

      <div className="result-row" aria-live="polite">
        {s.score !== null ? (
          <>
            <ScoreRing score={s.score} band={s.band} />
            <span className="grow">
              <span className={`result-band ${s.band}`}>{BAND_LABEL[s.band]}</span>
              <span className="why-line">{s.band === 'high' ? <mark className="marker">{why}</mark> : why}</span>
            </span>
          </>
        ) : pending ? (
          <span className="explain">
            <span className="t-shimmer" data-text={voice ? 'Gemini is listening…' : 'Gemini is looking…'}>
              {voice ? 'Gemini is listening…' : 'Gemini is looking…'}
            </span>
          </span>
        ) : (
          <span className="row-detail">{item.note ?? s.reasons[0] ?? 'Gemini did not run.'}</span>
        )}
      </div>

      {voice && !pending && s.band !== 'high' && (
        <p className="voice-caution">
          {Icon.phone(14)}
          <span>
            FISHY can’t prove a voice is real: a good clone passes these checks. <strong>If it asks you to act, call them back on a number you already have.</strong>
          </span>
        </p>
      )}

      {s.score !== null && <ScoreScale score={s.score} />}

      <HybridTrail item={item} />

      {item.kind === 'frame' && !item.challenge && !pending && onChallenge && (
        <div className="challenge">
          <span className="grow">
            <span className="row-title">Make sure: the hand check</span>
            <span className="row-detail">Ask them to pass a hand slowly across their face: a real face stays whole, a live face swap often breaks up. Then ask something only the real person would know (Hong Kong Police advice after the Arup case).</span>
          </span>
          <span className="challenge-actions">
            <button className="btn secondary small" onClick={onChallenge}>
              {Icon.video(14)} Check with hand
            </button>
            {onLipSync && (
              <button className="btn secondary small" onClick={onLipSync} title="5 s while they talk: does the mouth move with the voice?">
                {Icon.mic(14)} Mouth and voice
              </button>
            )}
          </span>
        </div>
      )}

      {s.factors.some((f) => f.lr !== undefined) && (
        <details className="fold">
          <summary>
            See the evidence <span className="fold-count">{s.reasons.length}</span>
          </summary>
          <ul className="why-list">
            {s.factors.map((f, i) => (
              <li key={i} className={f.lr === undefined ? 'detail' : undefined}>
                {f.pin !== undefined && <span className="pin-num inline" aria-label={`Box ${f.pin} on the picture`}>{f.pin}</span>}
                <span>{f.text}</span>
                {showOdds && f.lr !== undefined && <span className={`odds ${f.lr >= 1 ? 'up' : 'down'}`} title="How much this sign changed the odds">{lrLabel(f.lr)}</span>}
              </li>
            ))}
          </ul>
          <details className="odds-how" onToggle={(e) => setShowOdds(e.currentTarget.open)}>
            <summary>How is this scored?</summary>
            <p>
              The score is how likely FISHY thinks it is to be fake, from 0 to 100. It starts at {Math.round(s.prior * 100)}, about how often something people doubt turns out fake. Each sign multiplies the odds by its weight (×3 makes fake three times as likely, ÷2 half as likely); similar signs count less each. 0–24 is <strong>Looks OK</strong>, 25–59 <strong>Suspect</strong> (take a closer look), 60–100 <strong>Fishy</strong>. The weights come from FISHY’s own tests on public data where it has them, from published research, or are estimates; docs/checks.md lists each one. Signs, not proof.
            </p>
          </details>
        </details>
      )}

      <details className="fold">
        <summary>Details</summary>
        <div className="fold-body">
          {item.forensics && item.forensics.rows.length > 0 && (
            <>
              <span className="row-title">Measured on this laptop</span>
              <ul className="rows" aria-label="Measured on this laptop">
                {item.forensics.rows.map((c) => (
                  <li key={c.title} className="check-row">
                    <span className={`dot ${c.ok ? 'ok' : 'flagged'}`}>{c.ok ? Icon.check() : Icon.bang()}</span>
                    <span className="grow">
                      <span className="row-title">{c.title}</span>
                      <span className="row-detail">{c.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {item.forensics.face && <EyeChart {...item.forensics.face} />}
            </>
          )}
          {item.checks.length > 0 && (
            <ul className="rows" aria-label={item.kind === 'document' ? 'In the document' : 'In the file'}>
              {item.checks.map((c) => (
                <li key={c.title} className="check-row">
                  <span className={`dot ${c.ok ? 'ok' : 'flagged'}`}>{c.ok ? Icon.check() : Icon.bang()}</span>
                  <span className="grow">
                    <span className="row-title">{c.title}</span>
                    <span className="row-detail">{c.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="media-verdict">
            <span className="row-title">{voice ? 'What Gemini heard' : 'What Gemini saw'}</span>
            {g ? (
              <>
                <span className="row-detail">
                  {looks(item.kind, g.assessment)}
                  {g.claimsToBe ? `; it presents itself as ${g.claimsToBe}` : ''}
                </span>
                <SourceBadge source={g.source} label={g.source === 'on_device' ? 'Gemini Nano, on device' : 'Gemini, cloud'} />
                {item.firstLook && (
                  <span className="row-detail">
                    First look by Gemini Nano on this laptop: {looks(item.kind, item.firstLook.assessment)}
                    {item.escalation ? `. Asked the cloud because ${item.escalation}.` : '.'}
                  </span>
                )}
              </>
            ) : (
              <span className="row-detail">{pending ? 'Still reading…' : (item.note ?? 'Gemini did not run.')}</span>
            )}
          </div>
          {item.sourceUrl && (
            <div className="media-verdict">
              <span className="row-title">Seen elsewhere?</span>
              <span className="row-detail">A reverse image search finds where else this picture appears, as NSA, FBI and CISA advise. It sends the picture’s web address to that service.</span>
              <span className="link-row">
                <a className="link" href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(item.sourceUrl)}`} target="_blank" rel="noreferrer">
                  Google Lens
                </a>
                <a className="link" href={`https://tineye.com/search?url=${encodeURIComponent(item.sourceUrl)}`} target="_blank" rel="noreferrer">
                  TinEye
                </a>
              </span>
            </div>
          )}
          {item.sha256 && (
            <div className="media-verdict">
              <span className="row-title">File fingerprint (SHA-256)</span>
              <span className="row-detail mono hash">{item.sha256}</span>
              <span className="row-detail">Keep it with your report: it proves which file was checked.</span>
            </div>
          )}
        </div>
      </details>
      {item.phash && onReport && s.score !== null && s.band !== 'low' && (
        <div className="report-row">
          {item.reported ? (
            <span className="row-detail">{Icon.check(13)} Reported. Other FISHY users will see it was reported, by its fingerprint only.</span>
          ) : (
            <>
              <span className="row-detail grow">Confirmed it’s a scam (the real person said no)? Warn other FISHY users.</span>
              <button className="btn secondary small" onClick={() => onReport(item.id)}>
                Report as a scam
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

/** What the checks found: one card per picture, document, voice or video frame, newest first. */
export function Media({ items, busy, focusId, onBack, onFile, patterns = [], patternInfo, onChallenge, onLipSync, onReport }: Props) {
  const newest = items[items.length - 1]?.id;
  return (
    <>
      <DetailHead title="What the checks found" badges={[]} onBack={onBack} />
      <main className="main">
        {patternInfo && <ScamType names={patterns} info={patternInfo} />}
        {[...items].reverse().map((item) => (
          <Card key={item.id} item={item} focused={item.id === (focusId ?? newest) && items.length > 1} onChallenge={busy ? undefined : onChallenge} onLipSync={busy ? undefined : onLipSync} onReport={onReport} />
        ))}

        <Note icon={Icon.phone(15)}>
          Signs, not proof. <strong>Before you reply, click, sign in or pay, check with them another way.</strong>
        </Note>

        <DropZone onFile={onFile} disabled={busy} compact />

        <Privacy>The file’s marks, pixels, motion, the face (with a face model that runs on this laptop), voice and a website’s page are measured on this laptop. A picture, video frame or website screenshot goes to the cloud only when Gemini Nano isn’t available or isn’t sure; a voice clip always does. For a website, only its address is looked up. Nothing is stored.</Privacy>
      </main>
    </>
  );
}

/** Where a score sits: Looks OK (0–24), Suspect (25–59), Fishy (60–100), with a marker at the score. */
function ScoreScale({ score }: { score: number }) {
  return (
    <div className="scale" role="img" aria-label={`Score ${score} of 100: ${score >= 60 ? 'Fishy' : score >= 25 ? 'Suspect' : 'Looks OK'}`}>
      <div className="scale-bar">
        <span className="scale-zone low" style={{ width: '25%' }} />
        <span className="scale-zone some" style={{ width: '35%' }} />
        <span className="scale-zone high" style={{ width: '40%' }} />
        <span className="scale-mark" style={{ left: `${Math.min(99, Math.max(1, score))}%` }} />
      </div>
      <div className="scale-labels" aria-hidden="true">
        <span style={{ width: '25%' }}>Looks OK</span>
        <span style={{ width: '35%' }}>Suspect</span>
        <span style={{ width: '40%' }}>Fishy</span>
      </div>
    </div>
  );
}
