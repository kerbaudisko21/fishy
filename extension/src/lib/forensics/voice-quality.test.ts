import { describe, expect, it } from 'vitest';
import { voiceQuality } from './voice-math';

const RATE = 16000;
/** A voiced tone: pitch `f0` Hz, with optional pitch wobble, loudness wobble and breath noise. */
function voice(seconds: number, f0: number, opts: { wobble?: number; tremble?: number; noise?: number; seed?: number } = {}) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);
  let phase = 0;
  let seed = opts.seed ?? 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let f = f0;
  let a = 0.4;
  for (let i = 0; i < n; i++) {
    if (i % 160 === 0) {
      f = f0 * (1 + (opts.wobble ?? 0) * rnd());
      a = 0.4 * (1 + (opts.tremble ?? 0) * rnd());
    }
    phase += (2 * Math.PI * f) / RATE;
    out[i] = a * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase)) + (opts.noise ?? 0) * rnd();
  }
  return out;
}

describe('voice quality: jitter, shimmer, harmonics-to-noise', () => {
  it('a perfectly steady tone is smooth and clean', () => {
    const q = voiceQuality(voice(3, 140), RATE);
    expect(q.jitter).not.toBeNull();
    expect(q.jitter!).toBeLessThan(0.02);
    expect(q.hnr!).toBeGreaterThan(15);
  });

  it('a wobbling, breathy voice has more jitter and a lower HNR', () => {
    const steady = voiceQuality(voice(3, 140), RATE);
    const human = voiceQuality(voice(3, 140, { wobble: 0.08, tremble: 0.25, noise: 0.12 }), RATE);
    expect(human.jitter!).toBeGreaterThan(steady.jitter!);
    expect(human.hnr!).toBeLessThan(steady.hnr!);
    expect(human.shimmer!).toBeGreaterThan(steady.shimmer!);
  });

  it('says nothing about silence or too little speech', () => {
    const q = voiceQuality(new Float32Array(RATE * 3), RATE);
    expect(q).toMatchObject({ jitter: null, shimmer: null, hnr: null, voicedFrames: 0 });
    expect(voiceQuality(voice(0.2, 140), RATE).jitter).toBeNull();
  });
});
