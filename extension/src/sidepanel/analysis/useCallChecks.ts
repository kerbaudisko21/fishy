import { useCallback, useEffect, useRef, useState } from 'react';
import { boxOnSheet } from '../../lib/ai/boxes';
import { glanceFrames, readFrames } from '../../lib/ai/media';
import { NANO_IMAGE } from '../../lib/ai/prompts';
import { recordAnswer, trustFor } from '../../lib/ai/stats';
import { nanoStatus } from '../../lib/ai/tactics';
import { captureError } from '../../lib/check-words';
import { clock, newId } from '../../lib/check-utils';
import { IN_EXTENSION } from '../../lib/config';
import { combineSync, mouthOpening, mouthSync } from '../../lib/forensics/face-math';
import { loadFaceModel, trackFaces } from '../../lib/forensics/face-track';
import { faceClipLab, videoLab } from '../../lib/forensics/labs';
import { lipSync, lipSyncHint } from '../../lib/forensics/lipsync';
import { sprtPosition, sprtStep, startSprt } from '../../lib/forensics/sprt';
import { geminiLR, HINT_LR } from '../../lib/media-score';
import { overlayMask } from '../../lib/overlay-mask';
import { FACE_W, grabFrames, makeSheet, openTabVideo, recordFaceClip, recordTabClip, VIDEO_SECONDS, VOICE_SECONDS, type FaceClip, type TabVideo } from '../../lib/voice';
import type { CheckStore } from './store';
import { activeTab, withPanelHidden } from './tab';

/** Watch mode, for the home screen. */
export interface WatchState {
  on: boolean;
  rounds: number;
  /** Where the evidence sits between "real" (0) and "fake" (1). */
  position: number;
  /** Rounds that ended in "looks real so far". */
  realRounds: number;
  last: string;
  alarm?: boolean;
}

/** The call in this tab: the voice, the face (and the hand check), lip-sync, and watch mode. */
export function useCallChecks(store: CheckStore, checkVoiceClip: (blob: Blob, mime: string, name: string, levels?: number[], live?: boolean) => Promise<void>) {
  const { goLive, setError, setBusy, putMedia, askGemini } = store;

  /** Records 20 s of the call in this tab, only on the user's click, and has Gemini listen to it. */
  const checkVoice = useCallback(async () => {
    if (!IN_EXTENSION) return setError('Open this in the extension to record the call.');
    const tab = await activeTab();
    if (tab?.id === undefined) return setError('Open the call’s tab first.');
    setError(null);
    try {
      const clip = await recordTabClip(tab.id, VOICE_SECONDS, (left) => setBusy(`Recording the voice… ${left} s`));
      await checkVoiceClip(clip.blob, clip.mime, `${clip.seconds} s of the call`, clip.levels, true);
    } catch (e) {
      setError(captureError('voice', e));
      setBusy(null);
    }
  }, [checkVoiceClip]);

  /**
   * Ten seconds of the video call in this tab, only on the user's click, about 8 frames a second.
   * The laptop checks whether the picture moves and follows the face over time (blinks, shaking
   * landmarks, a flickering face edge, a lost or jumping face, the mouth against the voice); then
   * Gemini compares the oddest frames side by side (on the laptop first), told which were flagged.
   * `challenge`: the caller was asked to pass a hand slowly across their face while it captures.
   */
  const checkFrame = useCallback(
    async (challenge = false) => {
      if (!IN_EXTENSION) return setError('Open this in the extension to check the video call.');
      const tab = await activeTab();
      if (tab?.id === undefined) return setError('Open the call’s tab first.');
      setError(null);
      // Gemini still sees 9 frames (12 during the hand check), picked from about 80.
      const count = challenge ? 12 : 9;
      try {
        // The face model loads while the call is captured (it ships with FISHY; nothing is downloaded).
        const model = loadFaceModel();
        model.catch(() => undefined);
        const says = (left: number) => setBusy(challenge ? `Watching the hand pass… keep it slow (${left} s)` : `Watching the video… ${left} s`);
        setBusy(challenge ? `FISHY steps out of the picture for ${VIDEO_SECONDS} s while it watches the hand pass. It comes back by itself.` : `FISHY steps out of the picture for ${VIDEO_SECONDS} s while it watches the video. It comes back by itself.`);
        // In the floating window, step out of the picture while it captures.
        const tabId = tab.id;
        const clip: FaceClip = await withPanelHidden(() => recordFaceClip(tabId, { seconds: VIDEO_SECONDS, fps: 8, audio: true, keep: true, onTick: says }), 120, 1800);
        goLive();
        setBusy('Following the face on this laptop…');
        const landmarks = await model
          .then(() => trackFaces(clip.images, clip.times))
          .catch((e) => {
            console.warn('[FISHY] face model unavailable', e);
            return null;
          });
        const lab = faceClipLab({
          greys: clip.greys,
          gw: clip.gw,
          gh: clip.gh,
          faceGreys: clip.faceGreys,
          fw: clip.images[0]?.width ?? FACE_W,
          fh: clip.images[0]?.height ?? 1,
          landmarks,
          times: clip.times,
          frameMs: clip.frameMs,
          seconds: clip.seconds,
          loudness: clip.loudness,
          count,
          challenge,
        });
        // Gemini judges the face, not the page around it: the frames are cropped to the face (with
        // room around it for the hair, ears and edges), so a video's title or comments can't decide.
        const chosen = await cropToFace(lab.picks.map((i) => clip.jpegs[i]), lab.picks.map((i) => landmarks?.[i] ?? null), clip.images[0]?.width ?? FACE_W);
        const bitmaps = await Promise.all(chosen.map((b) => createImageBitmap(b)));
        const sheet = await makeSheet(bitmaps, bitmaps[0].width, bitmaps[0].height);
        const id = newId();
        const frames = chosen.map((f) => URL.createObjectURL(f));
        putMedia({
          id,
          kind: 'frame',
          name: challenge ? `Hand check at ${clock()}` : `Video call at ${clock()}`,
          at: clock(),
          preview: frames[0],
          frames,
          challenge,
          checks: [],
          forensics: { hints: lab.hints, rows: lab.rows, motion: lab.motion, ...(lab.face ? { face: lab.face } : {}) },
        });
        setBusy(challenge ? 'Gemini is checking the face behind the hand…' : 'Gemini is comparing the frames…');
        await askGemini(
          id,
          async () => {
            const r = await readFrames(sheet, { measured: lab.measured, localHint: !!lab.hints.length, challenge, trust: trustFor('frame') });
            if (!r) return r;
            // Gemini points on the sheet; each box moves onto the frame it is in (an index into `frames`).
            const onFrames = (signs: typeof r.final.signs) =>
              signs.map((sg) => {
                const at = sg.box ? boxOnSheet(sg.box, frames.length) : null;
                return at ? { ...sg, box: at.box, frame: at.frame } : { ...sg, box: undefined };
              });
            return { ...r, final: { ...r.final, signs: onFrames(r.final.signs) }, firstLook: r.firstLook && { ...r.firstLook, signs: onFrames(r.firstLook.signs) } };
          },
          'frame',
        );
      } catch (e) {
        setError(captureError('video', e));
      } finally {
        setBusy(null);
      }
    },
    [askGemini, goLive, putMedia],
  );

  /* ---------- Watch mode: the face, every 20 s, on the laptop, with a sequential test ---------- */

  const [watch, setWatch] = useState<WatchState | null>(null);
  const watchRun = useRef<{ stop: () => void } | null>(null);

  const stopWatch = useCallback(() => {
    watchRun.current?.stop();
    watchRun.current = null;
    setWatch((w) => (w && w.on ? { ...w, on: false } : w));
  }, []);
  useEffect(() => () => watchRun.current?.stop(), []);

  /**
   * Keeps one capture of the call open and, every round, grabs 3 frames (FISHY blacked out of
   * them), measures the motion, and has Gemini glance at them: Gemini Nano on the laptop when it
   * is ready (every 20 s), the cloud otherwise (every 45 s, to keep calls down). Each round's
   * likelihood ratio goes into Wald's SPRT: it raises the alarm only when the evidence adds up,
   * then asks the cloud for a second opinion and shows the result as a card.
   */
  const startWatch = useCallback(async () => {
    if (!IN_EXTENSION) return setError('Open this in the extension to watch the call.');
    if (watchRun.current) return;
    const tab = await activeTab();
    if (tab?.id === undefined) return setError('Open the call’s tab first.');
    setError(null);
    let capture: TabVideo;
    try {
      capture = await openTabVideo(tab.id);
    } catch (e) {
      return setError(captureError('video', e));
    }
    goLive();
    let stopped = false;
    let timer: number | undefined;
    let sprt = startSprt();
    let realRounds = 0;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      capture.stop();
    };
    watchRun.current = { stop };
    setWatch({ on: true, rounds: 0, position: sprtPosition(sprt), realRounds: 0, last: 'Starting…' });
    capture.stream.getVideoTracks()[0]?.addEventListener('ended', () => stopWatch());

    const round = async () => {
      if (stopped) return;
      const nano = (await nanoStatus(NANO_IMAGE)) === 'available';
      try {
        const set = await grabFrames(capture.video, 3, 600, await overlayMask());
        if (stopped) return;
        const lab = videoLab(set.thumbs, set.seconds);
        const started = performance.now();
        const look = await glanceFrames(set.sheet, lab.measured).catch(() => null);
        if (look) recordAnswer('frame', { source: look.source, ms: performance.now() - started, final: look });
        const lr = (look ? geminiLR(look.assessment, look.signs.length, false) : 1) * (lab.frozen ? HINT_LR.frozen : 1);
        sprt = sprtStep(sprt, lr);
        const said = look ? `${look.source === 'on_device' ? 'Gemini Nano' : 'Gemini cloud'}: ${look.assessment === 'likely_ai' || look.assessment === 'likely_edited' ? 'signs of a fake' : look.assessment === 'no_clear_signs' ? 'no clear signs' : 'hard to tell'}` : lab.frozen ? 'The picture didn’t move' : 'Motion checked (Gemini not connected)';
        if (sprt.decision === 'fake') {
          stop();
          watchRun.current = null;
          setWatch({ on: false, rounds: sprt.rounds, position: 1, realRounds, last: said, alarm: true });
          const id = newId();
          const frames = set.frames.map((f) => URL.createObjectURL(f));
          putMedia({ id, kind: 'frame', name: `Watch mode alarm at ${clock()}`, at: clock(), preview: frames[0], frames, checks: [], forensics: { hints: lab.hints, rows: [...lab.rows, { ok: false, title: 'Watch mode raised the alarm', detail: `The evidence added up over ${sprt.rounds} rounds (sequential test, 1% false-alarm rate)` }], motion: lab.motion } });
          await askGemini(id, () => readFrames(set.sheet, { measured: lab.measured, forceCloud: 'watch mode raised the alarm, so the cloud double-checks' }), 'frame');
          return;
        }
        if (sprt.decision === 'real') {
          realRounds += sprt.rounds;
          sprt = startSprt(); // keep watching: a face can be swapped in later
        }
        setWatch({ on: true, rounds: sprt.rounds, position: sprtPosition(sprt), realRounds, last: said });
      } catch (e) {
        console.warn('[FISHY] watch round failed', e);
      }
      if (!stopped) timer = window.setTimeout(() => void round(), nano ? 20_000 : 45_000);
    };
    void round();
  }, [askGemini, goLive, putMedia, stopWatch]);

  /**
   * Lip-sync: 5 s of the call; does the mouth open and close with the voice? With the face model
   * the real mouth is followed; without a face (or the model), whatever on screen moves best with
   * the voice is compared instead. Measured on the laptop.
   */
  const checkLipSync = useCallback(async () => {
    if (!IN_EXTENSION) return setError('Open this in the extension to check the call.');
    const tab = await activeTab();
    if (tab?.id === undefined) return setError('Open the call’s tab first.');
    setError(null);
    try {
      const model = loadFaceModel();
      model.catch(() => undefined);
      setBusy('Watching the mouth and listening for 5 s…');
      const clip = await recordFaceClip(tab.id, { seconds: 5, fps: 10, audio: true, mask: await overlayMask(), onTick: (left) => setBusy(`Watching the mouth and listening… ${left} s`) });
      goLive();
      const screen = lipSync(clip.greys, clip.loudness, clip.gw, clip.gh);
      const landmarks = await model.then(() => trackFaces(clip.images, clip.times)).catch(() => null);
      const found = landmarks ? landmarks.filter(Boolean).length / Math.max(1, landmarks.length) : 0;
      const face = landmarks && found >= 0.7 ? combineSync(mouthSync(landmarks.map((l) => (l ? mouthOpening(l) : null)), clip.loudness, clip.frameMs), screen) : null;
      const r = face ?? screen;
      const hint = lipSyncHint(r, clip.frameMs);
      const what = face ? 'The mouth' : 'Something on screen';
      const detail =
        r.verdict === 'unclear'
          ? r.speech < 0.25
            ? 'Too little speech to compare: try again while the person talks'
            : 'Nothing clear either way'
          : r.verdict === 'in_step'
            ? `${what} moves with the voice (match ${r.r.toFixed(2)}). Some fakes match too, so this proves nothing`
            : `Best match ${r.r.toFixed(2)}${r.verdict === 'lagging' ? `, ${Math.abs(r.lag) * clip.frameMs} ms apart` : ''}`;
      putMedia({
        id: newId(),
        kind: 'frame',
        name: `Lip-sync at ${clock()}`,
        at: clock(),
        checks: [],
        gemini: null,
        note: 'Measured on this laptop only: no picture or sound left it.',
        forensics: {
          hints: hint ? [hint] : [],
          rows: [
            { ok: !hint, title: 'Mouth and voice', detail },
            { ok: true, title: 'How it was measured', detail: face ? 'The face model followed the mouth opening' : 'No face found: every part of the screen was compared with the voice' },
            { ok: true, title: 'Speech in the clip', detail: `${Math.round(r.speech * 100)}% of 5 s` },
          ],
        },
      });
    } catch (e) {
      setError(captureError('video', e));
    } finally {
      setBusy(null);
    }
  }, [goLive, putMedia]);

  return { checkVoice, checkFrame, checkLipSync, watch, startWatch, stopWatch };
}

/**
 * The picked frames cropped to the face: the box around every landmark in them, widened by 60% on
 * each side (square-ish, at least a third of the frame). Without a face, the frames stay whole.
 * `faceW`: the width the landmarks were measured at.
 */
async function cropToFace(jpegs: Blob[], marks: Array<ArrayLike<number> | null>, faceW: number): Promise<Blob[]> {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of marks) {
    if (!m) continue;
    for (let i = 0; i + 1 < m.length; i += 2) {
      x0 = Math.min(x0, m[i]); x1 = Math.max(x1, m[i]);
      y0 = Math.min(y0, m[i + 1]); y1 = Math.max(y1, m[i + 1]);
    }
  }
  if (!Number.isFinite(x0) || !jpegs.length) return jpegs;
  const first = await createImageBitmap(jpegs[0]);
  const W = first.width, H = first.height;
  first.close();
  const k = W / faceW;
  const cx = ((x0 + x1) / 2) * k, cy = ((y0 + y1) / 2) * k;
  const side = Math.min(Math.max(W, H), Math.max((x1 - x0) * k, (y1 - y0) * k) * 2.2, Math.max(W, H)) ;
  const w = Math.min(W, Math.max(side, W / 3)), h = Math.min(H, Math.max(side, H / 3));
  const sx = Math.max(0, Math.min(W - w, cx - w / 2)), sy = Math.max(0, Math.min(H - h, cy - h / 2));
  return Promise.all(
    jpegs.map(async (b) => {
      const bm = await createImageBitmap(b, Math.round(sx), Math.round(sy), Math.round(w), Math.round(h));
      const c = new OffscreenCanvas(bm.width, bm.height);
      c.getContext('2d')!.drawImage(bm, 0, 0);
      bm.close();
      return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    }),
  );
}
