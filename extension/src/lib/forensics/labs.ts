import type { CheckItem, ForensicHint, MediaForensics } from '../types';
import { combineSync, faceVerdict, frameAnomalies, measureFace, pickFrames } from './face-math';
import { lipSync, lipSyncHint } from './lipsync';
import { meanDiff, motionOf } from './video-math';
import { voiceHints, voiceMetrics, voiceMetricsText, voiceQuality } from './voice-math';

/*
 * The laptop's own measurements of a voice clip or a set of video frames, turned into what the
 * card shows (hints and rows) and what Gemini is told (a short paragraph).
 */

export interface Lab extends MediaForensics {
  measured: string;
}

/** Voice: pitch, silence, background, breaths and rhythm. `live` is a call (noise filters likely). */
export function voiceLab(samples: Float32Array, rate: number, live: boolean): Lab {
  const m = voiceMetrics(samples, rate);
  const hints: ForensicHint[] = voiceHints(m)
    // On a live call the app's noise filter empties pauses and removes breaths: don't count those.
    .filter((h) => !(live && (h.id === 'empty_silence' || h.id === 'no_breaths')))
    .map((h) => ({ id: h.id, text: h.text, strength: h.strength }));
  const flagged = new Set(hints.map((h) => h.id));
  const rows: CheckItem[] = [];
  if (m.pitchRange !== null) rows.push({ ok: !flagged.has('flat_pitch'), title: 'Pitch movement', detail: `${m.pitchRange.toFixed(1)} semitones around ${Math.round(m.pitchMedian ?? 0)} Hz` });
  if (m.noiseFloor !== null) {
    rows.push({ ok: !flagged.has('empty_silence'), title: 'Room sound between words', detail: m.emptySilence > 0.6 ? `Digitally silent (${Math.round(m.noiseFloor)} dBFS)${live ? '; normal for a call app’s noise filter' : ''}` : `Present (${Math.round(m.noiseFloor)} dBFS)` });
  }
  if (m.backgroundJump !== null) rows.push({ ok: !flagged.has('background_jump'), title: 'Background from pause to pause', detail: `Changes by up to ${Math.round(m.backgroundJump)} dB` });
  if (m.speechSeconds >= 3) rows.push({ ok: !flagged.has('no_breaths'), title: 'Breaths', detail: `${m.breaths} heard in ${Math.round(m.speechSeconds)} s of speech${live ? ' (call apps often filter them out)' : ''}` });
  if (m.pauseVariation !== null) rows.push({ ok: !flagged.has('even_pauses'), title: 'Rhythm of the pauses', detail: m.pauseVariation < 0.12 ? 'Almost the same length every time' : 'Varies, as in natural speech' });
  if (m.speech < 0.15) rows.push({ ok: true, title: 'Too little speech to measure', detail: 'Record again while the person is talking' });
  // Voice quality (files only: a call app's own processing on a live call hasn't been measured).
  // Thresholds and weights measured on 400 labelled clips (Deepfake-Eval-2024, ASVspoof 2019 LA).
  const vq = live ? null : voiceQuality(samples, rate);
  if (vq?.jitter != null) {
    const smooth = vq.jitter < 0.07;
    if (smooth) hints.push({ id: 'smooth_pitch', strength: 1, text: 'The pitch barely wobbles from one moment to the next. Natural voices have small, constant wobbles; many generated voices are smoother.' });
    rows.push({ ok: !smooth, title: 'Pitch wobble (jitter)', detail: `${(vq.jitter * 100).toFixed(1)}% between moments${smooth ? ': smoother than most real voices' : ''}` });
  }
  if (vq?.hnr != null) {
    const clean = vq.hnr > 11;
    if (clean) hints.push({ id: 'clean_voice', strength: 1, text: 'The voice is unusually clean, with almost no breath in it. Generated voices often are; a studio microphone can be too.' });
    rows.push({ ok: !clean, title: 'Breathiness (harmonics-to-noise)', detail: `${vq.hnr.toFixed(1)} dB${clean ? ': cleaner than most real voices' : ''}` });
  }
  return {
    hints,
    rows,
    pitch: m.pitch,
    measured: `${voiceMetricsText(m)}${live ? ' This is a live call through a call app, whose noise filter can empty pauses and remove breaths.' : ''}`,
  };
}

/**
 * Video: did the picture move, and did it jump? `at`: when each thumb was taken (seconds), to say
 * "at 2.3 s" rather than frame numbers when the thumbs aren't the frames the card shows.
 */
export function videoLab(thumbs: Uint8Array[], seconds: number, at?: number[]): Lab & { frozen: boolean } {
  const m = motionOf(thumbs);
  const when = (i: number) => (at ? `at ${at[i + 1].toFixed(1)} s` : `between frames ${i + 1} and ${i + 2}`);
  const hints: ForensicHint[] = [];
  const rows: CheckItem[] = [];
  if (m.frozen) {
    hints.push({ id: 'frozen', strength: 2, text: `Nothing moved in ${seconds.toFixed(1)} s: it may be a still picture played as a camera, or a frozen connection.` });
    rows.push({ ok: false, title: 'No movement', detail: `The frames are the same for ${seconds.toFixed(1)} s` });
  } else {
    rows.push({ ok: true, title: 'Movement', detail: `The picture changes between frames, as a live camera does` });
  }
  if (m.jumpAt !== null) {
    hints.push({ id: 'jump', strength: 1, text: `The picture jumps suddenly ${when(m.jumpAt)} while the rest is calm, as when a fake face loses tracking.` });
    const w = when(m.jumpAt);
    rows.push({ ok: false, title: 'A sudden jump', detail: w.charAt(0).toUpperCase() + w.slice(1) });
  }
  const measured = `Motion between frames (0–255): ${m.diffs.map((d) => d.toFixed(1)).join(', ')}.${m.frozen ? ' The frames are practically identical.' : ''}${m.jumpAt !== null ? ` Sudden jump ${when(m.jumpAt)}.` : ''}`;
  return { hints, rows, motion: m.diffs, measured, frozen: m.frozen };
}

export interface FaceClipInput {
  /** Grey frames for motion and the whole-screen lip-sync (gw × gh). */
  greys: Uint8Array[];
  gw: number;
  gh: number;
  /** Grey frames the face was found in (fw × fh), and the landmarks per frame; null if the model didn't load. */
  faceGreys: Uint8Array[];
  fw: number;
  fh: number;
  landmarks: Array<ArrayLike<number> | null> | null;
  times: number[];
  frameMs: number;
  seconds: number;
  /** Voice loudness per frame; empty without sound. */
  loudness: number[];
  /** How many frames go on Gemini's sheet. */
  count: number;
  challenge?: boolean;
}

export interface FaceLab extends Lab {
  frozen: boolean;
  /** The frames picked for the card and Gemini's sheet (indices into the clip), in time order. */
  picks: number[];
}

/**
 * The click check over a few seconds of frames: motion, then the face over time (blinks, landmark
 * shake, edge flicker, lost or jumping face, mouth against voice), then which frames Gemini sees:
 * the oddest ones, plus the first and last. Gemini is told which frames were flagged and why.
 */
export function faceClipLab(c: FaceClipInput): FaceLab {
  const n = c.greys.length;
  // Motion is judged about every 450 ms, as the older 9-frame check did, so its thresholds still hold.
  const step = Math.max(1, Math.round(450 / c.frameMs));
  const sub: number[] = [];
  for (let i = 0; i < n; i += step) sub.push(i);
  const motion = videoLab(sub.map((i) => c.greys[i]), c.seconds, sub.map((i) => c.times[i] / 1000));
  const hints = [...motion.hints];
  const rows = [...motion.rows];
  const parts = [motion.measured];
  const grid = c.loudness.length ? lipSync(c.greys, c.loudness, c.gw, c.gh) : null;

  let scores = new Array<number>(n).fill(0);
  let why: string[][] = scores.map(() => []);
  let face: FaceLab['face'];
  if (c.landmarks) {
    const m = measureFace(c.landmarks, c.faceGreys.map((data) => ({ data, w: c.fw, h: c.fh })), c.frameMs, c.loudness);
    if (m.sync) m.sync = combineSync(m.sync, grid);
    const v = faceVerdict(m, c.challenge);
    hints.push(...v.hints);
    rows.push(...v.rows);
    parts.push(v.measured);
    const a = frameAnomalies(m, c.landmarks.map(Boolean));
    scores = a.map((x) => x.score);
    why = a.map((x) => x.why);
    if (m.box.foundShare > 0) face = { ear: m.ear.map((e) => (e === null ? null : Math.round(e * 1000) / 1000)), blinks: m.blinks.blinks.map((b) => b.start), frameMs: c.frameMs };
  } else {
    rows.push({ ok: true, title: 'Face', detail: 'The face model didn’t load, so only movement was measured' });
    const h = grid && lipSyncHint(grid, c.frameMs);
    if (h) hints.push(h);
  }

  const picks = pickFrames(scores, Math.min(c.count, n));
  const flagged = picks.map((t, k) => (why[t].length ? `frame ${k + 1}: ${[...new Set(why[t])].join('; ')}` : '')).filter(Boolean);
  parts.push(
    `The sheet's ${picks.length} frames were picked from ${n} frames over ${c.seconds.toFixed(1)} s, so they are not evenly spaced; frame times: ${picks.map((t, k) => `${k + 1} at ${(c.times[t] / 1000).toFixed(1)} s`).join(', ')}.`,
  );
  if (flagged.length) parts.push(`FISHY flagged these frames as places to look (hints to check, not conclusions; confirm or reject each from what you see): ${flagged.join('. ')}.`);

  return {
    hints,
    rows,
    // Change between the frames the card shows, so the filmstrip and the replay line up.
    motion: picks.slice(1).map((t, k) => meanDiff(c.greys[picks[k]], c.greys[t])),
    measured: parts.join(' '),
    frozen: motion.frozen,
    picks,
    ...(face ? { face } : {}),
  };
}
