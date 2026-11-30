// FISHY's evaluation runner. Runs the extension's own laptop checks — the same functions the side
// panel calls — over a labelled set of files and collects what each one found. Driven by
// scripts/eval/drive.mjs through headless Chrome; see scripts/eval/README.md.
//
// Open /eval/index.html?manifest=<absolute path to a manifest JSON>. The manifest lists
// { path, label: 'real' | 'fake', source, set } entries; files are read through Vite's /@fs/.
import { decodeMono16k, VOICE_RATE, wavFrom } from '../src/lib/ai/files';
import { readFrames, readPicture, readVoice, type HybridResult } from '../src/lib/ai/media';
import { scanPicture } from '../src/lib/checks/media';
import { faceClipLab, voiceLab } from '../src/lib/forensics/labs';
import { trackFaces } from '../src/lib/forensics/face-track';
import { grey } from '../src/lib/forensics/video-math';
import { FACE_W, makeSheet } from '../src/lib/voice';
import { VOICE_ANALYSIS_SECONDS } from '../src/lib/forensics/limits';
import { analysePicture } from '../src/lib/forensics/picture';
import { voiceMetrics, voiceQuality } from '../src/lib/forensics/voice-math';
import { scoreMedia } from '../src/lib/media-score';
import type { MediaCheck } from '../src/lib/types';

interface Entry {
  path: string;
  label: 'real' | 'fake';
  source: string;
  set: string;
  /** Also ask Gemini (throttled; the free tier allows a few requests a minute). */
  gemini?: boolean;
}

interface Result extends Entry {
  kind: 'picture' | 'voice' | 'video';
  rows?: Array<{ title: string; detail: string; ok: boolean }>;
  ok: boolean;
  error?: string;
  hints: Array<{ id: string; strength: number }>;
  facts?: { aiLabel?: string; aiTool?: string; editedWith?: string; camera?: string };
  metrics?: Record<string, number | null>;
  score: number | null;
  band: string;
  /** With Gemini: its reading, and the score with it included. */
  g?: { assessment: string; signs: number; source: string; escalated: boolean; score: number | null; band: string; error?: string; nano?: { assessment: string; signs: number } | null };
  ms: number;
  bytes: number;
  format: string;
}

declare global {
  interface Window {
    __eval: { total: number; done: number; results: Result[]; finished: boolean };
  }
}

const state: Window['__eval'] = (window.__eval = { total: 0, done: 0, results: [], finished: false });
const status = document.getElementById('status')!;

const formatOf = (b: Uint8Array) =>
  b[0] === 0xff && b[1] === 0xd8 ? 'jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0x52 && b[8] === 0x57 ? 'webp-or-wav' : b[0] === 0x66 && b[1] === 0x4c ? 'flac' : b[0] === 0x49 && b[1] === 0x44 ? 'mp3' : b[0] === 0xff ? 'mp3' : 'other';

const GAP_MS = Number(new URLSearchParams(location.search).get('gap') ?? 7000);
let lastCall = 0;

/** Asks Gemini as the panel does, spaced out and retried on rate limits, and scores with it included. */
async function withGemini(item: MediaCheck & { g?: Result['g'] }, run: () => Promise<HybridResult | null>) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastCall + GAP_MS * (attempt + 1) - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = performance.now();
    try {
      const res = await run();
      if (!res) throw new Error('Gemini not configured');
      const scored = scoreMedia({ ...item, gemini: res.final, firstLook: res.firstLook });
      // Gemini Nano's own reading: its first look when the cloud gave a second opinion, or the
      // final answer when Nano answered alone. null: Nano didn't run (not in this browser).
      const nanoRead = res.firstLook ?? (res.final.source === 'on_device' ? res.final : null);
      item.g = { assessment: res.final.assessment, signs: res.final.signs.length, source: res.final.source, escalated: !!res.firstLook, score: scored.score, band: scored.band, nano: nanoRead && { assessment: nanoRead.assessment, signs: nanoRead.signs.length } };
      return;
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      if (!/429|quota|rate|exhausted|503|overloaded/i.test(msg) || attempt === 3) {
        item.g = { assessment: 'error', signs: 0, source: '', escalated: false, score: null, band: 'error', error: msg.slice(0, 200) };
        return;
      }
    }
  }
}

async function picture(e: Entry, bytes: Uint8Array): Promise<Partial<Result>> {
  const blob = new Blob([bytes.slice()], { type: formatOf(bytes) === 'png' ? 'image/png' : 'image/jpeg' });
  const facts = scanPicture(bytes);
  const lab = await analysePicture(blob, bytes, facts.camera);
  const item: MediaCheck & { g?: Result['g'] } = {
    id: e.path,
    kind: 'picture',
    name: e.path,
    at: '',
    checks: facts.checks,
    gemini: null,
    facts: { aiLabel: facts.aiLabel, aiTool: facts.aiTool, editedWith: facts.editedWith },
    forensics: { hints: lab.hints, rows: lab.rows },
  };
  const s = scoreMedia(item);
  if (e.gemini) await withGemini(item, () => readPicture(blob, { measured: lab.measured, localHint: lab.hints.length > 0 }));
  return {
    g: item.g,
    kind: 'picture',
    hints: lab.hints.map((h) => ({ id: h.id, strength: h.strength })),
    facts: { aiLabel: facts.aiLabel, aiTool: facts.aiTool, editedWith: facts.editedWith, camera: facts.camera },
    score: s.score,
    band: s.band,
  };
}

async function voice(e: Entry, bytes: Uint8Array): Promise<Partial<Result>> {
  const samples = (await decodeMono16k(new Blob([bytes.slice()]))).subarray(0, VOICE_ANALYSIS_SECONDS * VOICE_RATE);
  const lab = voiceLab(samples, VOICE_RATE, false);
  const m = voiceMetrics(samples, VOICE_RATE);
  const vq = voiceQuality(samples, VOICE_RATE);
  const item: MediaCheck & { g?: Result['g'] } = { id: e.path, kind: 'voice', name: e.path, at: '', checks: [], gemini: null, forensics: { hints: lab.hints, rows: lab.rows } };
  const s = scoreMedia(item);
  if (e.gemini) await withGemini(item, () => readVoice(wavFrom(samples), { measured: lab.measured }));
  return {
    g: item.g,
    kind: 'voice',
    hints: lab.hints.map((h) => ({ id: h.id, strength: h.strength })),
    metrics: {
      seconds: samples.length / VOICE_RATE,
      speech: m.speech,
      speechSeconds: m.speechSeconds,
      pitchRange: m.pitchRange,
      pitchMedian: m.pitchMedian,
      noiseFloor: m.noiseFloor,
      emptySilence: m.emptySilence,
      backgroundJump: m.backgroundJump,
      breaths: m.breaths,
      pauseVariation: m.pauseVariation,
      pauses: m.pauses,
      flatness: m.flatness,
      highBand: m.highBand,
      jitter: vq.jitter,
      shimmer: vq.shimmer,
      hnr: vq.hnr,
    },
    score: s.score,
    band: s.band,
  };
}


/**
 * A video file, as the click check sees a call: 48 frames at 8 fps (6 s), 320 px colour frames for
 * the face model and 128 px greys for motion, the voice's loudness per frame, then the same face
 * analysis and score (laptop only; Gemini off).
 */
async function videoFace(e: Entry, bytes: Uint8Array): Promise<Partial<Result>> {
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'video/webm' }));
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.src = url;
  await new Promise<void>((ok, fail) => {
    v.onloadeddata = () => ok();
    v.onerror = () => fail(new Error('video could not be decoded'));
  });
  const FPS = 8;
  const N = 48;
  const frameMs = 1000 / FPS;
  const canvas = (w: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.max(1, Math.round((w * v.videoHeight) / v.videoWidth));
    return { c, x: c.getContext('2d', { willReadFrequently: true })! };
  };
  const face = canvas(FACE_W);
  const small = canvas(128);
  const images: ImageData[] = [];
  const faceGreys: Uint8Array[] = [];
  const greys: Uint8Array[] = [];
  const times: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = Math.min(0.1 + i / FPS, Math.max(0, v.duration - 0.05));
    await new Promise<void>((ok) => {
      v.onseeked = () => ok();
      v.currentTime = t;
    });
    face.x.drawImage(v, 0, 0, face.c.width, face.c.height);
    const img = face.x.getImageData(0, 0, face.c.width, face.c.height);
    images.push(img);
    faceGreys.push(grey(img.data));
    small.x.drawImage(v, 0, 0, small.c.width, small.c.height);
    greys.push(grey(small.x.getImageData(0, 0, small.c.width, small.c.height).data));
    times.push(i * frameMs);
  }
  URL.revokeObjectURL(url);
  // The voice's loudness per frame, for the mouth–voice check.
  let loudness: number[] = [];
  try {
    const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.slice().buffer);
    const ch = audio.getChannelData(0);
    const per = Math.round(audio.sampleRate / FPS);
    const start = Math.round(0.1 * audio.sampleRate);
    loudness = times.map((_, i) => {
      const a = ch.subarray(start + i * per, start + (i + 1) * per);
      return a.length ? Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length) : 0;
    });
  } catch {
    loudness = [];
  }
  const landmarks = await trackFaces(images, times);
  const lab = faceClipLab({ greys, gw: small.c.width, gh: small.c.height, faceGreys, fw: face.c.width, fh: face.c.height, landmarks, times, frameMs, seconds: (N - 1) / FPS, loudness, count: 9 });
  const item: MediaCheck & { g?: Result['g'] } = { id: e.path, kind: 'frame', name: e.path, at: '', checks: [], gemini: null, forensics: { hints: lab.hints, rows: lab.rows } };
  const s = scoreMedia(item);
  if (e.gemini) {
    // The same sheet the panel sends: the picked frames, numbered, with what the laptop flagged.
    const bitmaps = await Promise.all(lab.picks.map((i) => createImageBitmap(images[i])));
    const sheet = await makeSheet(bitmaps, bitmaps[0].width, bitmaps[0].height);
    await withGemini(item, () => readFrames(sheet, { measured: lab.measured, localHint: lab.hints.length > 0 }));
  }
  return {
    g: item.g,
    kind: 'video',
    hints: lab.hints.map((h) => ({ id: h.id, strength: h.strength })),
    rows: lab.rows.map((r) => ({ title: r.title, detail: r.detail, ok: r.ok })),
    metrics: { facesFound: landmarks.filter(Boolean).length, frames: N, width: v.videoWidth, height: v.videoHeight, withSound: loudness.length ? 1 : 0 },
    score: s.score,
    band: s.band,
  };
}

async function main() {
  const manifest = new URLSearchParams(location.search).get('manifest');
  if (!manifest) {
    status.textContent = 'Add ?manifest=<absolute path>';
    return;
  }
  const entries: Entry[] = await (await fetch(`/@fs/${manifest}`)).json();
  state.total = entries.length;
  for (const e of entries) {
    const t0 = performance.now();
    let r: Result;
    try {
      const bytes = new Uint8Array(await (await fetch(`/@fs/${e.path}`)).arrayBuffer());
      const isVoice = /\.(wav|flac|mp3|ogg|m4a|opus)$/i.test(e.path);
      const isVideo = /\.(webm|mp4|mov)$/i.test(e.path);
      const part = isVideo ? await videoFace(e, bytes) : isVoice ? await voice(e, bytes) : await picture(e, bytes);
      r = { ...e, ok: true, hints: [], score: null, band: 'pending', ...part, ms: performance.now() - t0, bytes: bytes.length, format: formatOf(bytes) } as Result;
    } catch (err) {
      r = { ...e, kind: /\.(wav|flac|mp3)$/i.test(e.path) ? 'voice' : 'picture', ok: false, error: String((err as Error)?.message ?? err), hints: [], score: null, band: 'error', ms: performance.now() - t0, bytes: 0, format: '' };
    }
    state.results.push(r);
    state.done++;
    status.textContent = `${state.done} / ${state.total}`;
  }
  state.finished = true;
  status.textContent = `done: ${state.done}`;
}

void main();
