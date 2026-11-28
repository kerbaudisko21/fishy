import { describe, expect, it } from 'vitest';
import {
  alignSimilarity,
  boundaryFlicker,
  boxTrack,
  combineSync,
  detectBlinks,
  EYE_LEFT,
  EYE_RIGHT,
  eyeAspectRatio,
  FACE_LIMITS,
  faceVerdict,
  frameAnomalies,
  landmarkJitter,
  measureFace,
  mouthOpening,
  mouthSync,
  OVAL,
  pickFrames,
  type Box,
  type GreyImage,
} from './face-math';
import { faceClipLab } from './labs';

/* ---------- A made-up face: 478 points, with the eyes, mouth and outline where they belong ---------- */

/** Deterministic pseudo-random numbers (mulberry32), so the tests never flake. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

const CX = 160;
const CY = 90;
const RX = 40;
const RY = 52;

/** A face at (CX, CY), eye distance 50 px. `eyeOpen` 0–1 per eye, `mouth` the lip gap in px. */
function face(opts: { left?: number; right?: number; mouth?: number } = {}): Float32Array {
  const l = new Float32Array(478 * 2);
  const r = rng(7);
  const set = (i: number, x: number, y: number) => {
    l[2 * i] = x;
    l[2 * i + 1] = y;
  };
  for (let i = 0; i < 478; i++) {
    const a = r() * 2 * Math.PI;
    const d = Math.sqrt(r()) * 0.7;
    set(i, CX + RX * d * Math.cos(a), CY + RY * d * Math.sin(a));
  }
  OVAL.forEach((i, k) => {
    const a = -Math.PI / 2 + (k / OVAL.length) * 2 * Math.PI;
    set(i, CX + RX * Math.cos(a), CY + RY * Math.sin(a));
  });
  const eye = (idx: number[], outerX: number, innerX: number, open: number) => {
    const [p1, p2, p3, p4, p5, p6] = idx;
    const h = 3 * open;
    const a = outerX + (innerX - outerX) / 3;
    const b = outerX + (2 * (innerX - outerX)) / 3;
    set(p1, outerX, 80);
    set(p4, innerX, 80);
    set(p2, a, 80 - h);
    set(p3, b, 80 - h);
    set(p6, a, 80 + h);
    set(p5, b, 80 + h);
  };
  eye(EYE_RIGHT, 135, 152, opts.right ?? 1);
  // Left eye: p1 is the inner corner (362), p4 the outer (263).
  eye(EYE_LEFT, 168, 185, opts.left ?? 1);
  set(61, 145, 115);
  set(291, 175, 115);
  set(13, 160, 114);
  set(14, 160, 114 + (opts.mouth ?? 1));
  set(1, 160, 100);
  return l;
}

/** The face moved as a whole: scaled, turned and shifted about its centre. */
function moved(l: Float32Array, s: number, deg: number, tx: number, ty: number): Float32Array {
  const c = Math.cos((deg * Math.PI) / 180);
  const n = Math.sin((deg * Math.PI) / 180);
  const out = new Float32Array(l.length);
  for (let i = 0; i < l.length; i += 2) {
    const x = l[i] - CX;
    const y = l[i + 1] - CY;
    out[i] = CX + s * (c * x - n * y) + tx;
    out[i + 1] = CY + s * (n * x + c * y) + ty;
  }
  return out;
}

describe('eye aspect ratio and mouth opening', () => {
  it('follows Soukupová & Čech: (|p2−p6| + |p3−p5|) / (2|p1−p4|)', () => {
    // Lids 6 px apart, eye 17 px wide: (6 + 6) / 34.
    expect(eyeAspectRatio(face(), EYE_RIGHT)).toBeCloseTo(12 / 34, 5);
    expect(eyeAspectRatio(face(), EYE_LEFT)).toBeCloseTo(12 / 34, 5);
    expect(eyeAspectRatio(face({ right: 0.1 }), EYE_RIGHT)).toBeCloseTo(1.2 / 34, 5);
  });

  it('does not change when the head moves, turns or comes closer', () => {
    expect(eyeAspectRatio(moved(face(), 1.4, 20, 30, -10), EYE_RIGHT)).toBeCloseTo(12 / 34, 5);
    expect(mouthOpening(moved(face({ mouth: 9 }), 0.7, -15, 5, 5))).toBeCloseTo(9 / 30, 5);
  });
});

describe('blinks from dips in the eye aspect ratio', () => {
  const open = 0.35;
  const series = (n: number, dips: Record<number, number>) => Array.from({ length: n }, (_, t) => dips[t] ?? open);

  it('counts a short dip of both eyes as one blink', () => {
    const s = series(48, { 10: 0.12, 11: 0.2, 30: 0.1 });
    const r = detectBlinks(s, s, 125);
    expect(r.baseline).toBeCloseTo(open, 5);
    expect(r.blinks.map((b) => b.start)).toEqual([10, 30]);
    expect(r.blinks[0].end).toBe(11);
    expect(r.blinks[0].oneEye).toBe(false);
  });

  it('does not count closed eyes held for a second (looking down), nor a dip at the very edge', () => {
    const long = series(48, Object.fromEntries(Array.from({ length: 8 }, (_, k) => [20 + k, 0.1])));
    expect(detectBlinks(long, long, 125).blinks).toHaveLength(0);
    const edge = series(48, { 0: 0.1, 47: 0.1 });
    expect(detectBlinks(edge, edge, 125).blinks).toHaveLength(0);
  });

  it('marks a one-eyed close (people blink both eyes together)', () => {
    const both = series(48, {});
    const one = series(48, { 15: 0.1 });
    const r = detectBlinks(one, both, 125);
    expect(r.blinks).toHaveLength(1);
    expect(r.blinks[0].oneEye).toBe(true);
  });

  it('says the eyes can’t be measured when they are never open', () => {
    const shut = series(48, {}).map(() => 0.05);
    expect(detectBlinks(shut, shut, 125).baseline).toBeNull();
  });

  it('skips frames without a face', () => {
    const s: Array<number | null> = series(48, { 20: 0.1 });
    s[5] = null;
    expect(detectBlinks(s, s, 125).blinks).toHaveLength(1);
  });
});

describe('landmark jitter after removing the head’s own movement', () => {
  it('a similarity alignment maps a moved face back exactly', () => {
    const a = face();
    const b = moved(a, 1.3, 25, 12, -7);
    const pa: Array<[number, number]> = [];
    const pb: Array<[number, number]> = [];
    for (const i of [10, 33, 263, 1, 152, 234, 454]) {
      pa.push([a[2 * i], a[2 * i + 1]]);
      pb.push([b[2 * i], b[2 * i + 1]]);
    }
    alignSimilarity(pb, pa).forEach(([x, y], k) => {
      // Float32 landmarks: exact to a hundred-thousandth of a pixel.
      expect(x).toBeCloseTo(pa[k][0], 4);
      expect(y).toBeCloseTo(pa[k][1], 4);
    });
  });

  it('is near zero for a face that only moves rigidly, even in sudden steps', () => {
    const base = face();
    const seq = Array.from({ length: 48 }, (_, t) => moved(base, 1 + 0.1 * Math.sin(t / 3) + (t === 20 ? 0.2 : 0), 10 * Math.sin(t / 5) + (t % 7 === 0 ? 8 : 0), 3 * t, t % 2 ? 6 : -6));
    const j = landmarkJitter(seq);
    expect(j.iod).toBeCloseTo(50, 0);
    expect(j.median!).toBeLessThan(1e-4);
  });

  it('is high when the points shake from frame to frame (a face re-fitted every frame)', () => {
    const base = face();
    const r = rng(3);
    const shaky = Array.from({ length: 48 }, (_, t) => {
      const l = moved(base, 1, 5 * Math.sin(t / 6), t, 0);
      for (let i = 0; i < l.length; i++) l[i] += 2 * gauss(r); // σ 2 px on a 50 px eye distance
      return l;
    });
    const calm = Array.from({ length: 48 }, (_, t) => {
      const l = moved(base, 1, 5 * Math.sin(t / 6), t, 0);
      for (let i = 0; i < l.length; i++) l[i] += 0.2 * gauss(r); // ordinary model noise
      return l;
    });
    expect(landmarkJitter(shaky).median!).toBeGreaterThan(FACE_LIMITS.jitter);
    expect(landmarkJitter(calm).median!).toBeLessThan(FACE_LIMITS.jitter);
  });

  it('needs enough frames with a face', () => {
    expect(landmarkJitter([face(), null, face(), null]).median).toBeNull();
  });
});

/* ---------- Pictures: a textured background with a textured face, and an optional flickering blend line ---------- */

const W = 320;
const H = 180;

function frame(t: number, opts: { seam?: number; noise?: number; brightness?: number; seed?: number }): GreyImage {
  const r = rng(1000 + t * 31 + (opts.seed ?? 0));
  const data = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const e = Math.hypot((x - CX) / RX, (y - CY) / RY);
      let v = e < 1 ? 150 + 20 * Math.sin(x / 3) * Math.cos(y / 4) : 60 + 30 * Math.sin(x / 5 + y / 7);
      if (opts.seam && e > 0.78 && e < 0.92) v += opts.seam * (r() * 2 - 1);
      v += (opts.noise ?? 1) * gauss(r) + (opts.brightness ?? 0) * t;
      data[y * W + x] = v;
    }
  }
  return { data, w: W, h: H };
}

describe('face-boundary flicker: the face edge against just outside it', () => {
  const seq = Array.from({ length: 12 }, () => face());

  it('is low for a real face, even when the camera’s exposure changes', () => {
    const f = boundaryFlicker(Array.from({ length: 12 }, (_, t) => frame(t, { brightness: 4 })), seq);
    expect(f.ratio!).toBeLessThan(FACE_LIMITS.flickerRatio);
  });

  it('is high when the blend line inside the face outline flickers', () => {
    const f = boundaryFlicker(Array.from({ length: 12 }, (_, t) => frame(t, { seam: 25 })), seq);
    expect(f.innerMedian!).toBeGreaterThan(FACE_LIMITS.flickerMin);
    expect(f.ratio!).toBeGreaterThan(FACE_LIMITS.flickerRatio);
  });

  it('skips frames without a face', () => {
    const f = boundaryFlicker(Array.from({ length: 4 }, (_, t) => frame(t, {})), [face(), null, face(), face()]);
    expect(f.inner[1]).toBeNull();
    expect(f.inner[2]).toBeNull();
    expect(f.inner[3]).not.toBeNull();
  });
});

describe('face lost and box jumps', () => {
  const box = (x: number, w = 80): Box => ({ x0: x, y0: 40, x1: x + w, y1: 140 });

  it('finds the one frame the face box leaps while it otherwise barely moves', () => {
    const boxes = Array.from({ length: 48 }, (_, t) => box(100 + 0.5 * t + (t >= 30 ? 40 : 0)));
    expect(boxTrack(boxes).jumpAt).toBe(30);
  });

  it('does not call a face that moves a lot all along a jump', () => {
    const boxes = Array.from({ length: 48 }, (_, t) => box(100 + 30 * Math.sin(t)));
    expect(boxTrack(boxes).jumpAt).toBeNull();
  });

  it('counts frames lost in the middle, not before the face first shows', () => {
    const boxes: Array<Box | null> = Array.from({ length: 20 }, () => box(100));
    boxes[0] = null;
    boxes[8] = null;
    boxes[9] = null;
    const r = boxTrack(boxes);
    expect(r.lostInside).toBe(2);
    expect(r.foundShare).toBeCloseTo(17 / 20, 5);
  });
});

describe('lip sync from the real mouth', () => {
  const r = rng(11);
  const loud = Array.from({ length: 48 }, (_, t) => (t % 6 < 3 ? 0.3 + 0.1 * r() : 0.01 * r()));

  it('in step when the mouth opens with the voice', () => {
    const mouth = loud.map((l) => 0.05 + l + 0.02 * r());
    expect(mouthSync(mouth, loud, 125).verdict).toBe('in_step');
  });

  it('lagging when the mouth trails the voice by half a second', () => {
    const mouth = loud.map((_, t) => 0.05 + (loud[t - 4] ?? 0));
    const s = mouthSync(mouth, loud, 125);
    expect(s.verdict).toBe('lagging');
    expect(s.lag).toBe(4);
  });

  it('out of step when the mouth doesn’t follow, unless something else on screen does', () => {
    const still = loud.map(() => 0.1);
    const s = mouthSync(still, loud, 125);
    expect(s.verdict).toBe('out_of_step');
    expect(combineSync(s, { speech: 0.5, r: 0.6, lag: 0, verdict: 'in_step' }).verdict).toBe('unclear');
    expect(combineSync(s, { speech: 0.5, r: 0.05, lag: 0, verdict: 'out_of_step' }).verdict).toBe('out_of_step');
  });

  it('unclear without enough speech or without the face', () => {
    expect(mouthSync(loud.map(() => 0.1), loud.map(() => 0), 125).verdict).toBe('unclear');
    expect(mouthSync(loud.map(() => null), loud, 125).verdict).toBe('unclear');
  });
});

describe('from measurements to signs', () => {
  const images = Array.from({ length: 48 }, (_, t) => frame(t, {}));
  const blinking = (t: number) => (t === 12 || t === 33 ? 0.1 : 1);

  it('a calm, blinking real face gives no signs', () => {
    const seq = Array.from({ length: 48 }, (_, t) => moved(face({ left: blinking(t), right: blinking(t) }), 1, Math.sin(t / 8), t / 4, 0));
    const v = faceVerdict(measureFace(seq, images, 125));
    expect(v.hints).toEqual([]);
    expect(v.rows.find((r) => r.title === 'Blinks')?.detail).toBe('2 in 6 s (people usually blink 1–2 times in 6 s)');
  });

  it('no blink in 6 s is a gentle sign; too short a clip is none', () => {
    const seq = Array.from({ length: 48 }, () => face());
    expect(faceVerdict(measureFace(seq, images, 125)).hints.map((h) => h.id)).toEqual(['no_blink']);
    expect(faceVerdict(measureFace(seq.slice(0, 24), images, 125)).hints).toEqual([]);
  });

  it('shaking landmarks and a flickering edge are each a sign, but not during the hand check', () => {
    const r = rng(5);
    const shaky = Array.from({ length: 48 }, (_, t) => {
      const l = face({ left: blinking(t), right: blinking(t) });
      for (let i = 0; i < l.length; i++) l[i] += 2 * gauss(r);
      return l;
    });
    const jitter = measureFace(shaky, images, 125);
    expect(faceVerdict(jitter).hints.map((h) => h.id)).toEqual(['landmark_jitter']);
    expect(faceVerdict(jitter).rows.find((x) => x.title === 'Face shape from frame to frame')?.detail).toMatch(/^Shaky/);

    const steady = Array.from({ length: 48 }, (_, t) => face({ left: blinking(t), right: blinking(t) }));
    const seams = Array.from({ length: 48 }, (_, t) => frame(t, { seam: 25 }));
    const edge = measureFace(steady, seams, 125);
    expect(faceVerdict(edge).hints.map((h) => h.id)).toEqual(['edge_flicker']);
    expect(faceVerdict(edge).rows.find((x) => x.title === 'Face edge flicker')?.detail).toMatch(/^High/);

    expect(faceVerdict(jitter, true).hints).toEqual([]);
    expect(faceVerdict(edge, true).hints).toEqual([]);
  });

  it('says so when there is no face, and judges nothing', () => {
    const v = faceVerdict(measureFace(Array.from({ length: 48 }, () => null), images, 125));
    expect(v.hints).toEqual([]);
    expect(v.rows[0].detail).toMatch(/No face found/);
  });
});

describe('which frames Gemini sees', () => {
  it('keeps the first and last, the oddest frames, and fills evenly, in time order', () => {
    const scores = new Array(48).fill(0);
    scores[20] = 3;
    scores[21] = 2.5; // next to 20: a near-duplicate, skipped
    scores[33] = 1.5;
    const p = pickFrames(scores, 9);
    expect(p).toHaveLength(9);
    expect(p[0]).toBe(0);
    expect(p[8]).toBe(47);
    expect(p).toContain(20);
    expect(p).toContain(33);
    expect(p).not.toContain(21);
    expect([...p].sort((a, b) => a - b)).toEqual(p);
    expect(new Set(p).size).toBe(9);
  });

  it('spreads the frames out when nothing is odd', () => {
    const p = pickFrames(new Array(48).fill(0), 9);
    const gaps = p.slice(1).map((t, i) => t - p[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(3);
  });

  it('takes every frame when there are fewer than asked for', () => {
    expect(pickFrames([0, 0, 5], 9)).toEqual([0, 1, 2]);
  });

  it('flags the frame where the face was lost, and Gemini is told which sheet frame that is', () => {
    const seq: Array<Float32Array | null> = Array.from({ length: 48 }, () => face());
    seq[25] = null;
    seq[26] = null;
    const images = Array.from({ length: 48 }, (_, t) => frame(t, {}));
    const a = frameAnomalies(measureFace(seq, images, 125), seq.map(Boolean));
    expect(a[25].why).toContain('the face was lost');

    const greys = images.map((g) => Uint8Array.from(g.data as Float32Array, (v) => Math.max(0, Math.min(255, v))));
    const lab = faceClipLab({ greys, gw: W, gh: H, faceGreys: greys, fw: W, fh: H, landmarks: seq, times: seq.map((_, t) => t * 125), frameMs: 125, seconds: 5.875, loudness: [], count: 9 });
    expect(lab.picks).toHaveLength(9);
    expect(lab.picks).toContain(25);
    const k = lab.picks.indexOf(25) + 1;
    expect(lab.measured).toContain(`frame ${k}: the face was lost`);
    expect(lab.measured).toContain('hints to check, not conclusions');
    // The card's motion is between the shown frames, one value per pair.
    expect(lab.motion).toHaveLength(8);
    expect(lab.hints.map((h) => h.id)).toContain('face_lost');
    expect(lab.face?.ear).toHaveLength(48);
  });
});
