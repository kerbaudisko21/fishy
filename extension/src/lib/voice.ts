import { grey } from './forensics/video-math';
import { captureInOffscreen, inCapturedTab } from './offscreen-capture';

/** How long the voice check listens to the call. */
export const VOICE_SECONDS = 20;
/** How long the video check watches the call. */
export const VIDEO_SECONDS = 10;

/**
 * R8 · Records a short clip of the meeting's audio, only when the user clicks "Check this voice".
 * Uses chrome.tabCapture; the user keeps hearing the meeting while it records. In the side panel
 * the capture is played back from there. In the floating window (a frame inside the captured tab)
 * it can't be: Chrome mutes everything the captured tab plays, so the capture runs in FISHY's
 * hidden offscreen page instead, outside the tab, and plays back from there.
 * The clip stays in memory and is sent once to the voice-check function, then dropped.
 */
export interface Clip {
  blob: Blob;
  mime: string;
  seconds: number;
  /** 40 loudness values (0–1) for the waveform. */
  levels: number[];
}

const BARS = 40;

export async function recordTabClip(tabId: number, seconds = VOICE_SECONDS, onTick?: (left: number) => void): Promise<Clip> {
  if (inCapturedTab()) {
    const stopTicks = ticker(seconds, onTick);
    try {
      return await captureInOffscreen('voice', { seconds });
    } finally {
      stopTicks();
    }
  }
  return recordClip(await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }), seconds, onTick);
}

/** A countdown in whole seconds, for a capture that runs elsewhere. */
function ticker(seconds: number, onTick?: (left: number) => void) {
  let left = seconds;
  onTick?.(left);
  const t = window.setInterval(() => left > 1 && onTick?.(--left), 1000);
  return () => window.clearInterval(t);
}

/** Records `seconds` of a captured tab's sound (a stream id from chrome.tabCapture), played back as it records. */
export async function recordClip(streamId: string, seconds: number, onTick?: (left: number) => void): Promise<Clip> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } as unknown as MediaTrackConstraints,
    video: false,
  });

  // Capturing a tab mutes it for the user; play it back so the meeting stays audible.
  // Chrome can start audio suspended: resume it, or the person hears silence while it records.
  const ctx = new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  source.connect(ctx.destination);

  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const levels: number[] = [];
  const buf = new Float32Array(analyser.fftSize);
  const sampleEvery = (seconds * 1000) / BARS;
  const sampler = window.setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    const rms = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
    levels.push(Math.min(1, rms * 4));
  }, sampleEvery);

  let left = seconds;
  onTick?.(left);
  const ticker = window.setInterval(() => onTick?.(--left), 1000);

  try {
    await new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error('Recording failed.'));
      recorder.start(1000);
      window.setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), seconds * 1000);
    });
  } finally {
    window.clearInterval(sampler);
    window.clearInterval(ticker);
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  }

  const peak = Math.max(0.05, ...levels);
  return { blob: new Blob(chunks, { type: mime }), mime, seconds, levels: levels.slice(0, BARS).map((l) => l / peak) };
}

export interface FrameSet {
  /** The frames as JPEG, in time order. */
  frames: Blob[];
  /** The frames side by side in one picture, numbered, for Gemini to compare in one look. */
  sheet: Blob;
  /** Small greyscale copies (96 px wide) for the motion check. */
  thumbs: Uint8Array[];
  /** Seconds between the first and the last frame. */
  seconds: number;
}

const THUMB_W = 96;
const SHEET_COLS = 3;
const SHEET_CELL_W = 512;

/** Part of the page to black out of every frame: FISHY's own floating window. In page CSS pixels. */
export interface Mask {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The page's viewport, to scale CSS pixels to the captured video's pixels. */
  vw: number;
  vh: number;
}

/** An open capture of the tab's video, for several grabs (watch mode). Stop it when done. */
export interface TabVideo {
  video: HTMLVideoElement;
  stream: MediaStream;
  stop: () => void;
}

export async function openTabVideo(tabId: number, withAudio = false): Promise<TabVideo> {
  return openStreamVideo(await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }), withAudio);
}

export async function openStreamVideo(streamId: string, withAudio = false): Promise<TabVideo> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: withAudio ? ({ mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } as unknown as MediaTrackConstraints) : false,
    video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId, maxWidth: 1920, maxHeight: 1080 } } as unknown as MediaTrackConstraints,
  });
  const video = document.createElement('video');
  video.muted = true;
  video.srcObject = stream;
  try {
    await video.play();
    // The first frames of a new capture can be black; give it a moment.
    await new Promise((r) => setTimeout(r, 300));
    if (!video.videoWidth || !video.videoHeight) throw new Error('The tab shows no picture yet. Wait until the call’s video is on screen, then check again.');
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  return {
    video,
    stream,
    stop: () => {
      video.srcObject = null;
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

/** Draws the video's current frame and blacks out the mask (scaled from page to video pixels). */
function drawMasked(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number, mask?: Mask | null) {
  ctx.drawImage(video, 0, 0, w, h);
  if (!mask || !mask.vw || !mask.vh) return;
  const sx = w / mask.vw;
  const sy = h / mask.vh;
  ctx.fillStyle = '#000';
  ctx.fillRect(Math.floor(mask.x * sx), Math.floor(mask.y * sy), Math.ceil(mask.w * sx), Math.ceil(mask.h * sy));
}

/** Several frames from an open capture, a short gap apart. */
export async function grabFrames(video: HTMLVideoElement, count: number, gapMs: number, mask?: Mask | null, onTick?: (n: number) => void): Promise<FrameSet> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const thumbH = Math.max(1, Math.round((THUMB_W * h) / w));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = THUMB_W;
  thumbCanvas.height = thumbH;
  const thumbCtx = thumbCanvas.getContext('2d', { willReadFrequently: true })!;

  const frames: Blob[] = [];
  const thumbs: Uint8Array[] = [];
  const bitmaps: ImageBitmap[] = [];
  for (let i = 0; i < count; i++) {
    if (i) await new Promise((r) => setTimeout(r, gapMs));
    onTick?.(i + 1);
    drawMasked(ctx, video, w, h, mask);
    bitmaps.push(await createImageBitmap(canvas));
    frames.push(await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The frame could not be captured.'))), 'image/jpeg', 0.92)));
    thumbCtx.drawImage(canvas, 0, 0, THUMB_W, thumbH);
    thumbs.push(grey(thumbCtx.getImageData(0, 0, THUMB_W, thumbH).data));
  }

  const sheet = await makeSheet(bitmaps, w, h);
  return { frames, sheet, thumbs, seconds: ((count - 1) * gapMs) / 1000 };
}

/**
 * One numbered sheet: Gemini sees every frame at once and can compare them. Frames in time order,
 * three across, numbered from 1. The bitmaps are closed.
 */
export async function makeSheet(bitmaps: ImageBitmap[], w: number, h: number): Promise<Blob> {
  const count = bitmaps.length;
  const cellH = Math.round((SHEET_CELL_W * h) / w);
  const rows = Math.ceil(count / SHEET_COLS);
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = SHEET_CELL_W * Math.min(SHEET_COLS, count);
  sheetCanvas.height = cellH * rows;
  const s = sheetCanvas.getContext('2d')!;
  s.fillStyle = '#000';
  s.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);
  bitmaps.forEach((b, i) => {
    const x = (i % SHEET_COLS) * SHEET_CELL_W;
    const y = Math.floor(i / SHEET_COLS) * cellH;
    s.drawImage(b, x, y, SHEET_CELL_W, cellH);
    s.fillStyle = 'rgba(0,0,0,.7)';
    s.fillRect(x + 6, y + 6, 30, 26);
    s.fillStyle = '#fff';
    s.font = 'bold 18px sans-serif';
    s.fillText(String(i + 1), x + 15, y + 26);
    b.close();
  });
  return new Promise<Blob>((resolve, reject) => sheetCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The frames could not be put together.'))), 'image/jpeg', 0.9));
}

/** Width of the frames the face model reads, and of the grey copies for motion and lip-sync. */
export const FACE_W = 320;
const GREY_W = 128;
/** Width of the frames kept for the card and Gemini's sheet. */
const KEEP_W = 960;

export interface FaceClip {
  /** Small colour frames (FACE_W wide) for the face model. */
  images: ImageData[];
  /** The same frames in grey, for the face-edge check. */
  faceGreys: Uint8Array[];
  /** Smaller grey copies (128 px wide) for the motion check and the lip-sync fallback. */
  greys: Uint8Array[];
  gw: number;
  gh: number;
  /** Larger JPEGs of every frame (when asked for), for the card and Gemini's sheet. */
  jpegs: Blob[];
  /** The voice's loudness at each frame (empty without sound). */
  loudness: number[];
  /** When each frame was taken, ms from the first. */
  times: number[];
  frameMs: number;
  seconds: number;
}

/**
 * A few seconds of the call at a steady rate, in memory only, on the user's click: small frames for
 * the face model, and (with `keep`) larger JPEGs to show and send. With `audio` the call stays
 * audible (the capture is played back) and its loudness is measured per frame. Nothing is recorded.
 */
export interface FaceClipOptions {
  seconds: number;
  fps: number;
  audio?: boolean;
  keep?: boolean;
  mask?: Mask | null;
  onTick?: (left: number) => void;
}

export async function recordFaceClip(tabId: number, opts: FaceClipOptions): Promise<FaceClip> {
  // With sound, in the floating window: capture outside the tab so the call stays audible (see above).
  if (opts.audio && inCapturedTab()) {
    const stopTicks = ticker(opts.seconds, opts.onTick);
    try {
      const raw = await captureInOffscreen('face', { seconds: opts.seconds, fps: opts.fps, mask: opts.mask ?? null });
      return await faceClipFromJpegs(raw, !!opts.keep);
    } finally {
      stopTicks();
    }
  }
  return recordStreamFaceClip(await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }), opts);
}

/** What the offscreen page sends back for a face clip: the frames as JPEGs, the rest as measured. */
export interface RawFaceClip {
  jpegs: Blob[];
  loudness: number[];
  times: number[];
  frameMs: number;
  seconds: number;
}

/** Rebuilds the small frames for the face model and the grey copies from the kept JPEGs. */
export async function faceClipFromJpegs(raw: RawFaceClip, keep: boolean): Promise<FaceClip> {
  const first = await createImageBitmap(raw.jpegs[0]);
  const vw = first.width;
  const vh = first.height;
  first.close();
  const canvas = (w: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.max(1, Math.round((w * vh) / vw));
    return { c, x: c.getContext('2d', { willReadFrequently: true })! };
  };
  const face = canvas(FACE_W);
  const small = canvas(GREY_W);
  const images: ImageData[] = [];
  const faceGreys: Uint8Array[] = [];
  const greys: Uint8Array[] = [];
  for (const j of raw.jpegs) {
    const b = await createImageBitmap(j);
    face.x.drawImage(b, 0, 0, face.c.width, face.c.height);
    const img = face.x.getImageData(0, 0, face.c.width, face.c.height);
    images.push(img);
    faceGreys.push(grey(img.data));
    small.x.drawImage(b, 0, 0, small.c.width, small.c.height);
    greys.push(grey(small.x.getImageData(0, 0, small.c.width, small.c.height).data));
    b.close();
  }
  return { images, faceGreys, greys, gw: small.c.width, gh: small.c.height, jpegs: keep ? raw.jpegs : [], loudness: raw.loudness, times: raw.times, frameMs: raw.frameMs, seconds: raw.seconds };
}

export async function recordStreamFaceClip(streamId: string, opts: FaceClipOptions): Promise<FaceClip> {
  const tab = await openStreamVideo(streamId, !!opts.audio);
  const ctx = opts.audio ? new AudioContext() : null;
  try {
    let analyser: AnalyserNode | null = null;
    if (ctx) {
      if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
      const source = ctx.createMediaStreamSource(tab.stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      source.connect(ctx.destination);
    }
    const buf = new Float32Array(2048);
    const vw = tab.video.videoWidth;
    const vh = tab.video.videoHeight;
    const canvas = (w: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = Math.max(1, Math.round((w * vh) / vw));
      return { c, x: c.getContext('2d', { willReadFrequently: true })! };
    };
    const keep = canvas(Math.min(KEEP_W, vw));
    const face = canvas(FACE_W);
    const small = canvas(GREY_W);

    const frameMs = Math.round(1000 / opts.fps);
    const total = Math.round((opts.seconds * 1000) / frameMs);
    const images: ImageData[] = [];
    const faceGreys: Uint8Array[] = [];
    const greys: Uint8Array[] = [];
    const jpegs: Array<Promise<Blob>> = [];
    const loudness: number[] = [];
    const times: number[] = [];
    const start = performance.now();
    for (let i = 0; i < total; i++) {
      // Keep to the clock rather than sleeping a fixed gap, so slow frames don't stretch the clip.
      const wait = start + i * frameMs - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (i % opts.fps === 0) opts.onTick?.(Math.ceil((total - i) / opts.fps));
      times.push(performance.now() - start);
      drawMasked(keep.x, tab.video, keep.c.width, keep.c.height, opts.mask);
      face.x.drawImage(keep.c, 0, 0, face.c.width, face.c.height);
      const img = face.x.getImageData(0, 0, face.c.width, face.c.height);
      images.push(img);
      faceGreys.push(grey(img.data));
      small.x.drawImage(keep.c, 0, 0, small.c.width, small.c.height);
      greys.push(grey(small.x.getImageData(0, 0, small.c.width, small.c.height).data));
      // toBlob copies the canvas now and encodes later, so the next frame can be drawn straight away.
      if (opts.keep) jpegs.push(new Promise<Blob>((resolve, reject) => keep.c.toBlob((b) => (b ? resolve(b) : reject(new Error('The frame could not be captured.'))), 'image/jpeg', 0.88)));
      if (analyser) {
        analyser.getFloatTimeDomainData(buf);
        loudness.push(Math.sqrt(buf.reduce((t, v) => t + v * v, 0) / buf.length));
      }
    }
    return { images, faceGreys, greys, gw: small.c.width, gh: small.c.height, jpegs: await Promise.all(jpegs), loudness, times, frameMs, seconds: (times[times.length - 1] ?? 0) / 1000 };
  } finally {
    if (ctx) void ctx.close();
    tab.stop();
  }
}
