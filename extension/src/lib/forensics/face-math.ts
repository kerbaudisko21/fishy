import type { CheckItem, ForensicHint } from '../types';
import { pearson, type LipSyncResult } from './lipsync';

/*
 * What a face does over a few seconds of a video call, measured from MediaPipe Face Landmarker's
 * 478 points per frame (face-track.ts runs the model; everything here is plain arithmetic, so it
 * can be tested on made-up landmark sequences).
 *
 * Landmarks are flat [x0, y0, x1, y1, …] in PIXELS of the small analysis frame (MediaPipe gives
 * 0–1 fractions of width and height; multiplying by both keeps distances true for non-square frames).
 *
 * The features, and where they come from:
 *  - Eye aspect ratio (EAR), Soukupová & Čech 2016: (|p2−p6| + |p3−p5|) / (2·|p1−p4|) over six eye
 *    points; it falls towards 0 as the eye closes. A blink is a short dip. People blink about
 *    8–21 times a minute at rest and more while talking (Bentivoglio et al. 1997); a blink lasts
 *    about 100–400 ms (Caffier et al. 2003). Early face swaps hardly blinked (Li, Chang & Lyu 2018,
 *    "In Ictu Oculi"); newer ones do, so no blink in 6 s is only weak evidence.
 *  - Landmark jitter: every frame's stable points (upper face outline, nose, eye corners) are
 *    aligned to the mean face by a similarity (Procrustes: shift, turn, scale), which removes the
 *    head's own movement. What is left, high-pass filtered with a second difference
 *    r(t+1) − 2·r(t) + r(t−1), is shaking that no real head makes: face swaps re-fit the face on
 *    every frame and their landmarks flicker (Sun et al. 2021, LRNet: landmark trajectories after
 *    calibration separate real from fake). Normalised by the distance between the eyes.
 *  - Face-boundary flicker: the blend line of a pasted face changes from frame to frame (Li et al.
 *    2020, Face X-ray: the blending boundary is the tell). Grey levels are sampled at the face
 *    outline pulled 15% in (just inside the face) and pushed 15% out (just outside), following the
 *    face; the frame-to-frame change inside is compared with the change outside. A uniform change
 *    (the camera's exposure) is taken out first.
 *  - Mouth opening: inner-lip gap / mouth width, the landmark version of the lip-sync check.
 *  - Face lost and box jumps: a tracked face that vanishes mid-clip, or a face box that leaps while
 *    the rest of the clip is calm, as when a face swap loses tracking for a moment.
 *  - Head pose proxy: where the nose tip sits between the eyes (yaw) and below them (pitch), and the
 *    tilt of the eye line (roll). Used to describe the clip, not as a sign on its own.
 */

export type Landmarks = ArrayLike<number>;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface GreyImage {
  data: ArrayLike<number>;
  w: number;
  h: number;
}

/** MediaPipe Face Mesh indices. Eyes as p1…p6 of Soukupová & Čech: corner, top, top, corner, bottom, bottom. */
export const EYE_RIGHT = [33, 160, 158, 133, 153, 144];
export const EYE_LEFT = [362, 385, 387, 263, 373, 380];
export const MOUTH = { top: 13, bottom: 14, left: 61, right: 291 };
export const NOSE_TIP = 1;
/** The face outline, clockwise from the top of the forehead. */
export const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
/** Points that move only with the head, not with talking or expressions: upper outline, nose, eye corners. */
export const STABLE = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 93, 234, 127, 162, 21, 54, 103, 67, 109, 168, 6, 197, 195, 5, 4, 1, 33, 133, 362, 263];

const X = (l: Landmarks, i: number) => l[2 * i];
const Y = (l: Landmarks, i: number) => l[2 * i + 1];
const dist = (l: Landmarks, a: number, b: number) => Math.hypot(X(l, a) - X(l, b), Y(l, a) - Y(l, b));

export function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Soukupová & Čech's eye aspect ratio for one eye (indices p1…p6). */
export function eyeAspectRatio(l: Landmarks, eye: number[] = EYE_RIGHT): number {
  const [p1, p2, p3, p4, p5, p6] = eye;
  const across = dist(l, p1, p4);
  return across > 0 ? (dist(l, p2, p6) + dist(l, p3, p5)) / (2 * across) : 0;
}

/** Inner-lip gap over mouth width: 0 closed, about 0.3–0.6 wide open. */
export function mouthOpening(l: Landmarks): number {
  const w = dist(l, MOUTH.left, MOUTH.right);
  return w > 0 ? dist(l, MOUTH.top, MOUTH.bottom) / w : 0;
}

/** Distance between the outer eye corners, the scale everything is measured against. */
export function interOcular(l: Landmarks): number {
  return dist(l, 33, 263);
}

/** A rough head pose: yaw and pitch as the nose tip's offset in eye-distances, roll in degrees. */
export function headPose(l: Landmarks): { yaw: number; pitch: number; roll: number } {
  const iod = interOcular(l) || 1;
  const mx = (X(l, 33) + X(l, 263)) / 2;
  const my = (Y(l, 33) + Y(l, 263)) / 2;
  return {
    yaw: (X(l, NOSE_TIP) - mx) / iod,
    pitch: (Y(l, NOSE_TIP) - my) / iod,
    roll: (Math.atan2(Y(l, 263) - Y(l, 33), X(l, 263) - X(l, 33)) * 180) / Math.PI,
  };
}

/** The face box: the outline's extent. */
export function faceBox(l: Landmarks): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const i of OVAL) {
    x0 = Math.min(x0, X(l, i));
    x1 = Math.max(x1, X(l, i));
    y0 = Math.min(y0, Y(l, i));
    y1 = Math.max(y1, Y(l, i));
  }
  return { x0, y0, x1, y1 };
}

/* ---------- Blinks ---------- */

export interface Blink {
  /** First and last frame with the eyes closed (inclusive). */
  start: number;
  end: number;
  /** Lowest EAR over the open-eye baseline (0 fully shut, 1 not at all). */
  depth: number;
  /** One eye closed while the other stayed open: people blink both eyes together. */
  oneEye: boolean;
}

/** Closed below 75% of the open-eye EAR; open again above 85%. Relative, so it works at any face size. */
const CLOSED = 0.75;
const OPEN = 0.85;

export function detectBlinks(left: Array<number | null>, right: Array<number | null>, frameMs: number): { baseline: number | null; blinks: Blink[] } {
  const mean = left.map((l, i) => (l === null || right[i] === null ? null : (l + (right[i] as number)) / 2));
  const valid = mean.filter((v): v is number => v !== null);
  const baseline = valid.length >= 6 ? median(valid) : null;
  // An EAR this low on most frames means the eyes can't be measured (looking down, glasses glare, tiny face).
  if (baseline === null || baseline < 0.12) return { baseline: null, blinks: [] };
  const baseL = median(left.filter((v): v is number => v !== null)) ?? baseline;
  const baseR = median(right.filter((v): v is number => v !== null)) ?? baseline;
  // A blink is short: longer closures are looking down or closing the eyes on purpose.
  const maxRun = Math.max(1, Math.round(500 / frameMs));
  const closed = (v: number | null) => v !== null && v < CLOSED * baseline;
  const open = (v: number | null) => v !== null && v >= OPEN * baseline;
  const blinks: Blink[] = [];
  for (let t = 1; t < mean.length; t++) {
    if (!closed(mean[t]) || closed(mean[t - 1])) continue;
    let e = t;
    while (e + 1 < mean.length && closed(mean[e + 1])) e++;
    if (open(mean[t - 1]) && e + 1 < mean.length && open(mean[e + 1]) && e - t + 1 <= maxRun) {
      let minL = Infinity;
      let minR = Infinity;
      let minM = Infinity;
      for (let k = t; k <= e; k++) {
        minL = Math.min(minL, (left[k] as number) / baseL);
        minR = Math.min(minR, (right[k] as number) / baseR);
        minM = Math.min(minM, (mean[k] as number) / baseline);
      }
      blinks.push({ start: t, end: e, depth: minM, oneEye: (minL < CLOSED && minR > 0.92) || (minR < CLOSED && minL > 0.92) });
    }
    t = e;
  }
  return { baseline, blinks };
}

/* ---------- Landmark jitter after rigid alignment ---------- */

type Pts = Array<[number, number]>;

const pick = (l: Landmarks, idx: number[]): Pts => idx.map((i) => [X(l, i), Y(l, i)]);

/**
 * The similarity transform (shift, turn, scale) that best maps `src` onto `dst` (least squares,
 * closed form for 2-D Procrustes), applied to `src`.
 */
export function alignSimilarity(src: Pts, dst: Pts): Pts {
  const n = src.length;
  let sx = 0, sy = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    sx += src[i][0];
    sy += src[i][1];
    dx += dst[i][0];
    dy += dst[i][1];
  }
  sx /= n; sy /= n; dx /= n; dy /= n;
  let a = 0, b = 0, norm = 0;
  for (let i = 0; i < n; i++) {
    const x = src[i][0] - sx;
    const y = src[i][1] - sy;
    const u = dst[i][0] - dx;
    const v = dst[i][1] - dy;
    a += x * u + y * v;
    b += x * v - y * u;
    norm += x * x + y * y;
  }
  if (!norm) return src.map(() => [dx, dy]);
  const c = a / norm;
  const s = b / norm;
  return src.map(([x0, y0]) => {
    const x = x0 - sx;
    const y = y0 - sy;
    return [c * x - s * y + dx, s * x + c * y + dy];
  });
}

export interface JitterResult {
  /** Per frame: high-frequency landmark shake in eye-distances (null where it can't be measured). */
  perFrame: Array<number | null>;
  median: number | null;
  /** Eye distance of the mean face, in pixels of the analysis frame. */
  iod: number | null;
}

export function landmarkJitter(seq: Array<Landmarks | null>, idx: number[] = STABLE): JitterResult {
  const perFrame: Array<number | null> = seq.map(() => null);
  const found = seq.map((l, t) => (l ? t : -1)).filter((t) => t >= 0);
  if (found.length < 5) return { perFrame, median: null, iod: null };
  // Generalised Procrustes, one round: align to the first face, average, align everything to the average.
  const ref = pick(seq[found[0]]!, idx);
  const first = found.map((t) => alignSimilarity(pick(seq[t]!, idx), ref));
  const meanShape: Pts = ref.map((_, i) => [first.reduce((s, p) => s + p[i][0], 0) / first.length, first.reduce((s, p) => s + p[i][1], 0) / first.length]);
  const aligned = new Map<number, Pts>();
  found.forEach((t) => aligned.set(t, alignSimilarity(pick(seq[t]!, idx), meanShape)));
  const a = idx.indexOf(33);
  const b = idx.indexOf(263);
  const iod = a >= 0 && b >= 0 ? Math.hypot(meanShape[a][0] - meanShape[b][0], meanShape[a][1] - meanShape[b][1]) : null;
  if (!iod) return { perFrame, median: null, iod: null };
  const vals: number[] = [];
  for (let t = 1; t + 1 < seq.length; t++) {
    const p = aligned.get(t - 1);
    const c = aligned.get(t);
    const n = aligned.get(t + 1);
    if (!p || !c || !n) continue;
    let sum = 0;
    for (let i = 0; i < c.length; i++) sum += (n[i][0] - 2 * c[i][0] + p[i][0]) ** 2 + (n[i][1] - 2 * c[i][1] + p[i][1]) ** 2;
    const j = Math.sqrt(sum / c.length) / iod;
    perFrame[t] = j;
    vals.push(j);
  }
  return { perFrame, median: vals.length >= 3 ? median(vals) : null, iod };
}

/* ---------- Face-boundary flicker ---------- */

/** Mean grey level of the 3×3 patch around (x, y); null outside the picture. */
export function sampleAt(img: GreyImage, x: number, y: number): number | null {
  const cx = Math.round(x);
  const cy = Math.round(y);
  if (cx < 1 || cy < 1 || cx >= img.w - 1 || cy >= img.h - 1) return null;
  let s = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += img.data[(cy + j) * img.w + cx + i];
  return s / 9;
}

function bandPoints(l: Landmarks, scale: number): Pts {
  let cx = 0;
  let cy = 0;
  for (const i of OVAL) {
    cx += X(l, i);
    cy += Y(l, i);
  }
  cx /= OVAL.length;
  cy /= OVAL.length;
  return OVAL.map((i) => [cx + scale * (X(l, i) - cx), cy + scale * (Y(l, i) - cy)]);
}

/** Mean frame-to-frame change along a band of points that follows the face, with any uniform change taken out. */
function bandChange(a: GreyImage, b: GreyImage, pa: Pts, pb: Pts): number | null {
  const d: number[] = [];
  for (let k = 0; k < pa.length; k++) {
    const ga = sampleAt(a, pa[k][0], pa[k][1]);
    const gb = sampleAt(b, pb[k][0], pb[k][1]);
    if (ga !== null && gb !== null) d.push(gb - ga);
  }
  if (d.length < 8) return null;
  const m = median(d)!;
  return d.reduce((s, v) => s + Math.abs(v - m), 0) / d.length;
}

export interface FlickerResult {
  /** Per frame (from the frame before): change just inside and just outside the face outline, grey levels. */
  inner: Array<number | null>;
  outer: Array<number | null>;
  innerMedian: number | null;
  outerMedian: number | null;
  /** Inside over outside; above ~1.6 the face's edge changes more than what is around it. */
  ratio: number | null;
}

export const INSIDE = 0.85;
export const OUTSIDE = 1.15;

export function boundaryFlicker(images: GreyImage[], seq: Array<Landmarks | null>): FlickerResult {
  const inner: Array<number | null> = seq.map(() => null);
  const outer: Array<number | null> = seq.map(() => null);
  for (let t = 1; t < seq.length; t++) {
    const p = seq[t - 1];
    const c = seq[t];
    if (!p || !c || !images[t - 1] || !images[t]) continue;
    inner[t] = bandChange(images[t - 1], images[t], bandPoints(p, INSIDE), bandPoints(c, INSIDE));
    outer[t] = bandChange(images[t - 1], images[t], bandPoints(p, OUTSIDE), bandPoints(c, OUTSIDE));
  }
  const ins = inner.filter((v, t): v is number => v !== null && outer[t] !== null);
  const outs = outer.filter((v, t): v is number => v !== null && inner[t] !== null);
  const innerMedian = ins.length >= 3 ? median(ins) : null;
  const outerMedian = outs.length >= 3 ? median(outs) : null;
  // A floor of 1 grey level: compression noise alone shouldn't make a big ratio from tiny numbers.
  const ratio = innerMedian !== null && outerMedian !== null ? innerMedian / Math.max(1, outerMedian) : null;
  return { inner, outer, innerMedian, outerMedian, ratio };
}

/* ---------- Face lost, box jumps ---------- */

export interface BoxTrack {
  /** Share of frames with a face. */
  foundShare: number;
  /** Frames without a face between frames with one (the face vanished mid-clip). */
  lostInside: number;
  /** Per frame: how far the box centre moved since the frame before, in face widths. */
  steps: Array<number | null>;
  /** The frame the box leapt to while the rest of the clip was calm. */
  jumpAt: number | null;
}

export function boxTrack(boxes: Array<Box | null>): BoxTrack {
  const n = boxes.length;
  const foundAt = boxes.map((b, t) => (b ? t : -1)).filter((t) => t >= 0);
  const foundShare = n ? foundAt.length / n : 0;
  let lostInside = 0;
  if (foundAt.length) for (let t = foundAt[0]; t <= foundAt[foundAt.length - 1]; t++) if (!boxes[t]) lostInside++;
  const steps: Array<number | null> = boxes.map(() => null);
  for (let t = 1; t < n; t++) {
    const a = boxes[t - 1];
    const b = boxes[t];
    if (!a || !b) continue;
    const w = ((a.x1 - a.x0) + (b.x1 - b.x0)) / 2 || 1;
    const move = Math.hypot((b.x0 + b.x1 - a.x0 - a.x1) / 2, (b.y0 + b.y1 - a.y0 - a.y1) / 2) / w;
    const grow = Math.abs(Math.log(Math.max(1e-6, b.x1 - b.x0) / Math.max(1e-6, a.x1 - a.x0)));
    steps[t] = Math.max(move, grow);
  }
  const vals = steps.filter((v): v is number => v !== null);
  let jumpAt: number | null = null;
  if (vals.length >= 6) {
    const typical = median(vals)!;
    const max = Math.max(...vals);
    // A third of a face in one frame (1/8 s) while the face otherwise barely moves.
    if (max > 0.33 && typical < 0.06) jumpAt = steps.indexOf(max);
  }
  return { foundShare, lostInside, steps, jumpAt };
}

/* ---------- Lip sync from the real mouth ---------- */

/**
 * Does the mouth open with the voice? Mouth opening against loudness, at shifts of up to ±0.5 s,
 * keeping the best. Speech loudness follows mouth opening (Chandrasekaran et al. 2009); SyncNet-style
 * checks (Chung & Zisserman 2016) use the same idea with a learned model.
 */
export function mouthSync(mouth: Array<number | null>, loudness: number[], frameMs: number): LipSyncResult {
  const n = Math.min(mouth.length, loudness.length);
  const peak = Math.max(1e-6, ...loudness.slice(0, n));
  const speech = n ? loudness.slice(0, n).filter((l) => l > Math.max(0.02, peak * 0.3)).length / n : 0;
  const seen = mouth.slice(0, n).filter((m) => m !== null).length;
  if (n < 20 || seen < 0.7 * n || speech < 0.25) return { speech, r: 0, lag: 0, verdict: 'unclear' };
  const maxLag = Math.max(1, Math.round(500 / frameMs));
  let best = { r: -1, lag: 0 };
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    const a: number[] = [];
    const b: number[] = [];
    for (let t = 0; t < n; t++) {
      const m = mouth[t + lag];
      if (t + lag < 0 || t + lag >= n || m === null || m === undefined) continue;
      a.push(m);
      b.push(loudness[t]);
    }
    const r = pearson(a, b);
    if (r > best.r) best = { r, lag };
  }
  const lagging = Math.abs(best.lag) * frameMs >= 300;
  const verdict = best.r >= 0.3 ? (lagging ? 'lagging' : 'in_step') : best.r < 0.12 ? 'out_of_step' : 'unclear';
  return { speech, r: best.r, lag: best.lag, verdict };
}

/**
 * The landmark answer, checked against the old whole-screen one: when the tracked face's mouth
 * doesn't follow the voice but something else on screen does, another person is probably the one
 * talking, so it is "unclear", not a sign.
 */
export function combineSync(face: LipSyncResult, screen: LipSyncResult | null): LipSyncResult {
  if (face.verdict === 'out_of_step' && screen && (screen.verdict === 'in_step' || screen.verdict === 'lagging')) return { ...face, verdict: 'unclear' };
  return face;
}

/* ---------- From measurements to signs ---------- */

/*
 * Thresholds. Estimates, set conservatively: FISHY has no labelled set of live deepfake calls to
 * tune them on, so each is set where a real face on a normal webcam should rarely reach it.
 */
export const FACE_LIMITS = {
  /** Below this share of frames with a face, nothing about the face is judged. */
  minFound: 0.7,
  /** Faces smaller than this (eye distance, analysis pixels) are too small for jitter and edges. */
  minIod: 18,
  /**
   * High-frequency shake, in eye-distances. Measured in headless Chrome on a public-domain portrait
   * drifting and turning slightly over 48 frames at 320 px: 0.5%. Webcam noise and compression add
   * to that, so the line is set at ten times it.
   */
  jitter: 0.05,
  /** Edge change inside over outside, and at least this many grey levels inside. */
  flickerRatio: 1.6,
  flickerMin: 3,
  /** Seconds of open eyes needed before "no blink" means anything. */
  blinkSeconds: 5,
};

export interface FaceMeasures {
  frames: number;
  frameMs: number;
  blinks: { baseline: number | null; blinks: Blink[] };
  jitter: JitterResult;
  flicker: FlickerResult;
  box: BoxTrack;
  /** Lip-sync from the tracked mouth, when there was sound. */
  sync?: LipSyncResult | null;
}

export interface FaceVerdict {
  hints: ForensicHint[];
  rows: CheckItem[];
  /** A short paragraph for Gemini. */
  measured: string;
}

/** `challenge`: a hand passed across the face on purpose, so a lost or shaking face is expected. */
export function faceVerdict(m: FaceMeasures, challenge = false): FaceVerdict {
  const hints: ForensicHint[] = [];
  const rows: CheckItem[] = [];
  const seconds = (m.frames * m.frameMs) / 1000;
  const secs = `${Math.round(seconds)} s`;
  if (m.box.foundShare === 0) {
    rows.push({ ok: true, title: 'Face', detail: 'No face found in the frames, so only movement was measured' });
    return { hints, rows, measured: 'The face model found no face in the frames.' };
  }
  const enough = m.box.foundShare >= FACE_LIMITS.minFound;
  const bigEnough = (m.jitter.iod ?? 0) >= FACE_LIMITS.minIod;
  const foundOf = `Found in ${Math.round(m.box.foundShare * m.frames)} of ${m.frames} frames`;

  // Face in view, and lost mid-clip.
  if (!challenge && enough && m.box.lostInside >= 2) {
    hints.push({ id: 'face_lost', strength: 1, text: `The face disappeared for ${m.box.lostInside} frames in the middle of the clip and came back, as when a face swap loses track of the face.` });
    rows.push({ ok: false, title: 'Face in view', detail: `${foundOf}; lost for ${m.box.lostInside} frames in the middle` });
  } else {
    rows.push({ ok: true, title: 'Face in view', detail: enough ? foundOf : `${foundOf}: too few to judge the face` });
  }
  if (!enough) return { hints, rows, measured: `The face model found a face in only ${Math.round(m.box.foundShare * 100)}% of the frames.` };

  // Blinks.
  const { baseline, blinks } = m.blinks;
  const n = blinks.length;
  const usual = `people usually blink ${Math.max(1, Math.round((seconds * 8) / 60))}–${Math.max(2, Math.round((seconds * 21) / 60))} times in ${secs}`;
  if (baseline === null) {
    rows.push({ ok: true, title: 'Blinks', detail: 'The eyes couldn’t be measured (looking down, glare or a small face)' });
  } else if (n === 0 && seconds >= FACE_LIMITS.blinkSeconds) {
    hints.push({ id: 'no_blink', strength: 1, text: `No blink in ${secs} (${usual}). On its own this means little: people sometimes go longer.` });
    rows.push({ ok: false, title: 'Blinks', detail: `0 in ${secs} (${usual})` });
  } else {
    const one = blinks.filter((b) => b.oneEye).length;
    rows.push({ ok: true, title: 'Blinks', detail: `${n} in ${secs} (${usual})${one ? `; ${one} with one eye only` : ''}` });
  }

  // Landmark jitter.
  if (m.jitter.median !== null && bigEnough) {
    const shaky = !challenge && m.jitter.median > FACE_LIMITS.jitter;
    if (shaky) hints.push({ id: 'landmark_jitter', strength: 1, text: 'Points on the face shake from frame to frame more than a real head moves, as a face swap re-fitted on every frame does.' });
    rows.push({ ok: !shaky, title: 'Face shape from frame to frame', detail: shaky ? `Shaky (${pct(m.jitter.median)} of the eye distance per frame, after removing head movement)` : `Steady (${pct(m.jitter.median)} of the eye distance)` });
  } else if (!bigEnough) {
    rows.push({ ok: true, title: 'Face shape from frame to frame', detail: 'The face is too small in the picture to measure' });
  }

  // Boundary flicker.
  const f = m.flicker;
  if (f.ratio !== null && f.innerMedian !== null && bigEnough) {
    const high = !challenge && f.ratio >= FACE_LIMITS.flickerRatio && f.innerMedian >= FACE_LIMITS.flickerMin;
    if (high) hints.push({ id: 'edge_flicker', strength: 1, text: 'The edge of the face flickers from frame to frame more than the background just outside it, as where a pasted face is blended in.' });
    rows.push({ ok: !high, title: 'Face edge flicker', detail: high ? `High: the face outline changes ${f.ratio.toFixed(1)}× as much as just outside it` : f.ratio >= 1.2 ? `Normal (${f.ratio.toFixed(1)}× just outside it)` : 'Low' });
  }

  // Box jumps.
  if (!challenge && m.box.jumpAt !== null) {
    hints.push({ id: 'face_jump', strength: 1, text: 'The face leaps to a new place or size in one frame while it otherwise barely moves, as when a face swap loses tracking.' });
    rows.push({ ok: false, title: 'Face position', detail: `Jumps suddenly at ${((m.box.jumpAt * m.frameMs) / 1000).toFixed(1)} s` });
  } else {
    rows.push({ ok: true, title: 'Face position', detail: 'Moves smoothly' });
  }

  // Lip sync from the mouth.
  const s = m.sync;
  if (s) {
    if (s.verdict === 'out_of_step') {
      hints.push({ id: 'lipsync', strength: 1, text: 'While the voice spoke, the mouth on camera didn’t open and close with it.' });
      rows.push({ ok: false, title: 'Mouth and voice', detail: `The mouth doesn’t follow the voice (match ${s.r.toFixed(2)})` });
    } else if (s.verdict === 'lagging') {
      hints.push({ id: 'lipsync', strength: 1, text: `The mouth moves about ${Math.abs(s.lag) * m.frameMs} ms ${s.lag > 0 ? 'after' : 'before'} the voice, more than a call’s normal delay.` });
      rows.push({ ok: false, title: 'Mouth and voice', detail: `${Math.abs(s.lag) * m.frameMs} ms apart (match ${s.r.toFixed(2)})` });
    } else if (s.verdict === 'in_step') {
      rows.push({ ok: true, title: 'Mouth and voice', detail: `The mouth moves with the voice (match ${s.r.toFixed(2)}). Some fakes match too, so this proves nothing` });
    } else {
      rows.push({ ok: true, title: 'Mouth and voice', detail: s.speech < 0.25 ? 'Too little speech to compare' : 'Nothing clear either way' });
    }
  }

  const measured = [
    `Face model (MediaPipe, on the laptop), ${m.frames} frames over ${seconds.toFixed(1)} s: face found in ${Math.round(m.box.foundShare * 100)}% of frames${m.box.lostInside ? `, lost for ${m.box.lostInside} frames mid-clip` : ''}.`,
    baseline !== null ? `Blinks: ${n}.` : 'Eyes not measurable.',
    m.jitter.median !== null ? `Landmark jitter after removing head motion: ${pct(m.jitter.median)} of the eye distance (above ${pct(FACE_LIMITS.jitter)} is unusual).` : '',
    f.ratio !== null ? `Face-edge change vs just outside the face: ${f.ratio.toFixed(2)}× (above ${FACE_LIMITS.flickerRatio} is unusual).` : '',
    m.box.jumpAt !== null ? `The face box jumped at ${((m.box.jumpAt * m.frameMs) / 1000).toFixed(1)} s.` : '',
    s && s.verdict !== 'unclear' ? `Mouth vs voice: ${s.verdict.replace(/_/g, ' ')} (r ${s.r.toFixed(2)}).` : '',
    challenge ? 'A hand passed across the face on purpose, so a lost or shaking face is expected here.' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return { hints, rows, measured };
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/* ---------- Which frames Gemini sees ---------- */

/**
 * How odd each frame looks, 0 = nothing, ≥ 1 = past a sign's threshold on that frame, with why.
 * Gemini gets the oddest frames rather than evenly spaced ones.
 */
export function frameAnomalies(m: FaceMeasures, found: boolean[]): Array<{ score: number; why: string[] }> {
  const out = found.map(() => ({ score: 0, why: [] as string[] }));
  const add = (t: number, score: number, why: string) => {
    if (t < 0 || t >= out.length || score <= 0) return;
    out[t].score = Math.max(out[t].score, score);
    if (score >= 1) out[t].why.push(why);
  };
  m.jitter.perFrame.forEach((j, t) => j !== null && add(t, j / FACE_LIMITS.jitter, 'points on the face shook'));
  m.flicker.inner.forEach((v, t) => {
    const o = m.flicker.outer[t];
    if (v === null || o === null) return;
    add(t, v < FACE_LIMITS.flickerMin ? 0 : v / Math.max(1, o) / FACE_LIMITS.flickerRatio, 'the face edge flickered more than the background');
  });
  m.box.steps.forEach((s, t) => s !== null && add(t, s / 0.33, 'the face box jumped'));
  for (let t = 1; t < found.length; t++) {
    if (found[t - 1] && !found[t]) add(t, 1.2, 'the face was lost');
    if (!found[t - 1] && found[t] && found.slice(0, t).some(Boolean)) add(t, 1.1, 'the face came back');
  }
  for (const b of m.blinks.blinks) add(b.start, 1, b.oneEye ? 'one eye closed (check the eyelids)' : 'a blink (check the eyes and eyelids look natural)');
  return out;
}

/**
 * `count` frames out of `scores.length`: the first and the last for context, the oddest ones
 * (at least `minGap` frames apart, so they aren't near-duplicates), and evenly spaced frames to fill.
 * Returned in time order.
 */
export function pickFrames(scores: number[], count: number, minGap = 3): number[] {
  const n = scores.length;
  if (n <= count) return scores.map((_, i) => i);
  const picked = new Set<number>([0, n - 1]);
  const farEnough = (t: number) => [...picked].every((p) => Math.abs(p - t) >= minGap);
  const odd = scores.map((s, t) => ({ s, t })).filter((x) => x.s >= 1).sort((a, b) => b.s - a.s || a.t - b.t);
  for (const { t } of odd) {
    if (picked.size >= count) break;
    if (farEnough(t)) picked.add(t);
  }
  // Fill: the evenly spaced frame furthest from anything picked, until there are enough.
  while (picked.size < count) {
    let best = -1;
    let bestD = -1;
    for (let t = 0; t < n; t++) {
      if (picked.has(t)) continue;
      const d = Math.min(...[...picked].map((p) => Math.abs(p - t)));
      if (d > bestD) {
        bestD = d;
        best = t;
      }
    }
    picked.add(best);
  }
  return [...picked].sort((a, b) => a - b);
}

/* ---------- All of it, from one clip ---------- */

export interface FaceSeries extends FaceMeasures {
  /** Per frame (null without a face): mean eye aspect ratio, mouth opening, head pose. */
  ear: Array<number | null>;
  mouth: Array<number | null>;
  pose: Array<{ yaw: number; pitch: number; roll: number } | null>;
  boxes: Array<Box | null>;
}

/**
 * Every measurement from a clip: `seq` the landmarks per frame (pixels of `images`), `images` the
 * same frames in grey, `loudness` the voice per frame when there was sound.
 */
export function measureFace(seq: Array<Landmarks | null>, images: GreyImage[], frameMs: number, loudness?: number[]): FaceSeries {
  const left = seq.map((l) => (l ? eyeAspectRatio(l, EYE_LEFT) : null));
  const right = seq.map((l) => (l ? eyeAspectRatio(l, EYE_RIGHT) : null));
  const mouth = seq.map((l) => (l ? mouthOpening(l) : null));
  const boxes = seq.map((l) => (l ? faceBox(l) : null));
  return {
    frames: seq.length,
    frameMs,
    ear: left.map((l, i) => (l === null || right[i] === null ? null : (l + (right[i] as number)) / 2)),
    mouth,
    pose: seq.map((l) => (l ? headPose(l) : null)),
    boxes,
    blinks: detectBlinks(left, right, frameMs),
    jitter: landmarkJitter(seq),
    flicker: boundaryFlicker(images, seq),
    box: boxTrack(boxes),
    sync: loudness && loudness.length ? mouthSync(mouth, loudness, frameMs) : null,
  };
}
