/*
 * FISHY's offscreen page: records the call for the floating window, outside the captured tab, so
 * the call's sound plays back from here and the person keeps hearing it (see lib/offscreen-capture).
 * Nothing is kept: the clip goes back to the window that asked, then this page forgets it.
 */
import { blobToB64, OFFSCREEN_TARGET, type CaptureOp, type CaptureReply } from '../lib/offscreen-capture';
import { recordClip, recordStreamFaceClip, type Mask } from '../lib/voice';

interface Job {
  target?: string;
  op: CaptureOp;
  streamId: string;
  seconds: number;
  fps?: number;
  mask?: Mask | null;
}

async function run(job: Job): Promise<CaptureReply> {
  try {
    if (job.op === 'voice') {
      const c = await recordClip(job.streamId, job.seconds);
      return { ok: true, voice: { b64: await blobToB64(c.blob), mime: c.mime, seconds: c.seconds, levels: c.levels } };
    }
    const c = await recordStreamFaceClip(job.streamId, { seconds: job.seconds, fps: job.fps ?? 8, audio: true, keep: true, mask: job.mask ?? null });
    return { ok: true, face: { jpegs: await Promise.all(c.jpegs.map(blobToB64)), loudness: c.loudness, times: c.times, frameMs: c.frameMs, seconds: c.seconds } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

chrome.runtime.onMessage.addListener((msg: Job, _sender, reply) => {
  if (msg?.target !== OFFSCREEN_TARGET) return;
  void run(msg).then(reply);
  return true;
});
