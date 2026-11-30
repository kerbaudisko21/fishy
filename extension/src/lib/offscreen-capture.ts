/*
 * Capturing the call from the floating window, without muting it.
 *
 * While Chrome captures a tab, everything that tab plays goes to the capture instead of the
 * speakers. The floating window is a frame inside that tab, so the sound it plays back is muted
 * too (and fed back into the recording). So from the floating window the capture runs in FISHY's
 * offscreen page, which is not part of any tab: the call plays back from there and stays audible.
 *
 * Flow: the floating window asks the service worker, which gets a stream id for its tab and
 * passes it to the offscreen page. The offscreen page records, plays the sound back, and returns
 * the result. Messages are JSON, so blobs travel as base64.
 */
import type { Clip, Mask, RawFaceClip } from './voice';

/** True in the floating window: a frame inside the page (and the tab) being captured. */
export const inCapturedTab = () => typeof window !== 'undefined' && window.parent !== window;

export const CAPTURE_REQUEST = 'fishy_offscreen_capture';
export const OFFSCREEN_TARGET = 'fishy-offscreen';

export type CaptureOp = 'voice' | 'face';
export interface CaptureOptions {
  seconds: number;
  fps?: number;
  mask?: Mask | null;
}

/** What the offscreen page answers. */
export type CaptureReply =
  | { ok: true; voice?: WireClip; face?: WireFaceClip }
  | { ok: false; error: string };

export interface WireClip {
  b64: string;
  mime: string;
  seconds: number;
  levels: number[];
}
export interface WireFaceClip {
  jpegs: string[];
  loudness: number[];
  times: number[];
  frameMs: number;
  seconds: number;
}

export async function blobToB64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function b64ToBlob(b64: string, type: string): Blob {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function captureInOffscreen(op: 'voice', o: CaptureOptions): Promise<Clip>;
export async function captureInOffscreen(op: 'face', o: CaptureOptions): Promise<RawFaceClip>;
export async function captureInOffscreen(op: CaptureOp, o: CaptureOptions): Promise<Clip | RawFaceClip> {
  const reply = (await chrome.runtime.sendMessage({ type: CAPTURE_REQUEST, op, ...o })) as CaptureReply | undefined;
  if (!reply) throw new Error('The recording did not start. Close FISHY, click its icon on the call’s tab, and try again.');
  if (!reply.ok) throw new Error(reply.error);
  if (op === 'voice' && reply.voice) {
    const v = reply.voice;
    return { blob: b64ToBlob(v.b64, v.mime), mime: v.mime, seconds: v.seconds, levels: v.levels };
  }
  if (op === 'face' && reply.face) {
    const f = reply.face;
    if (!f.jpegs.length) throw new Error('The tab shows no picture yet. Wait until the call’s video is on screen, then check again.');
    return { jpegs: f.jpegs.map((j) => b64ToBlob(j, 'image/jpeg')), loudness: f.loudness, times: f.times, frameMs: f.frameMs, seconds: f.seconds };
  }
  throw new Error('The recording came back empty.');
}
