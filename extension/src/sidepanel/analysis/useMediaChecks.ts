import { useCallback } from 'react';
import { decodeMono16k, VOICE_RATE, wavFrom } from '../../lib/ai/files';
import { readPicture, readVoice } from '../../lib/ai/media';
import { trustFor } from '../../lib/ai/stats';
import { captureError } from '../../lib/check-words';
import { clock, loudness, newId, sha256Hex, within } from '../../lib/check-utils';
import { registrable } from '../../lib/checks/domain';
import { scanPicture } from '../../lib/checks/media';
import { readPdfFacts, renderFirstPage } from '../../lib/checks/pdf';
import { editTraces } from '../../lib/checks/pdf-traces';
import { IN_EXTENSION } from '../../lib/config';
import { checkLinks, domainAge, findReported, reportFake } from '../../lib/data';
import { voiceLab } from '../../lib/forensics/labs';
import { MAX_VOICE_SECONDS, pictureTooBig, recordingSeconds, VOICE_ANALYSIS_SECONDS } from '../../lib/forensics/limits';
import { bands, hamming, SAME_PICTURE_DISTANCE } from '../../lib/forensics/phash';
import { analysePicture } from '../../lib/forensics/picture';
import { qrFromBlob, qrLab } from '../../lib/forensics/qr';
import type { CheckStore } from './store';
import { withPanelHidden } from './tab';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Files: a picture, a PDF or a voice recording the person dropped or chose, and a picture right-clicked on a page. */
export function useMediaChecks(store: CheckStore) {
  const { goLive, setError, setBusy, setFindings, putMedia, patchMedia, askGemini, suppliers, findings } = store;

  /**
   * A QR code in a picture or page: where it leads or who it pays. A link's address (only the
   * address) is looked up for its age and on the unsafe-sites list, like the website check.
   */
  const qrEvidence = useCallback(
    async (blob: Blob) => {
      const data = await qrFromBlob(blob).catch(() => null);
      let lab = qrLab(data, suppliers);
      if (lab?.url && lab.host) {
        const [age, links] = await Promise.all([within(domainAge(registrable(lab.host))), within(checkLinks([lab.url]))]);
        lab = qrLab(data, suppliers, { ageDays: age ? age.days : undefined, unsafe: links ? links.unsafe.length > 0 : undefined });
      }
      return lab;
    },
    [suppliers],
  );

  /** A picture or a frame of the call: the file's own marks on the laptop, then what Gemini sees. */
  const checkPicture = useCallback(
    async (blob: Blob, name: string) => {
      const kind = 'picture' as const;
      goLive();
      setError(null);
      const id = newId();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      // Refused before anything decodes it: a small file can claim to be enormous.
      const tooBig = pictureTooBig(bytes);
      if (tooBig) return setError(tooBig);
      // A damaged file, or a format that isn't a photo (an SVG drawing), is said plainly, with no empty card.
      if (!bytes.length) return setError(`${name} is empty.`);
      try {
        (await createImageBitmap(blob)).close();
      } catch {
        return setError(`${name} couldn’t be opened as a picture. FISHY checks photos and screenshots (JPEG, PNG, WebP, GIF); the file may be damaged or not really a picture.`);
      }
      const facts = scanPicture(bytes);
      putMedia({
        id,
        kind,
        name,
        at: clock(),
        preview: URL.createObjectURL(blob),
        facts: { aiLabel: facts.aiLabel, aiTool: facts.aiTool, editedWith: facts.editedWith },
        checks: facts.checks,
      });
      // The laptop's own pixel checks first; Gemini is told what they found.
      setBusy('Checking the pixels on this laptop…');
      const lab = await analysePicture(blob, bytes, facts.camera).catch((e) => {
        console.warn('[FISHY] pixel checks failed', e);
        return null;
      });
      const qr = await qrEvidence(blob);
      const hints = [...(lab?.hints ?? []), ...(qr?.hints ?? [])];
      const rows = [...(qr?.rows ?? []), ...(lab?.rows ?? [])];
      // Reported before by other FISHY users? Only the 64-bit fingerprint goes out.
      if (lab?.phash) {
        const match = await findReported(lab.phash, bands(lab.phash), hamming, SAME_PICTURE_DISTANCE);
        if (match) {
          const many = match.reports >= 3;
          hints.unshift({ id: many ? 'reported_many' : 'reported', strength: 2, text: `This picture${match.distance ? ' (or a near copy)' : ''} was reported as a scam by ${match.reports} FISHY user${match.reports === 1 ? '' : 's'} before.` });
          rows.unshift({ ok: false, title: 'Reported as a scam before', detail: `${match.reports} report${match.reports === 1 ? '' : 's'}; reports are by users and can be wrong, so ${many ? 'several agree' : 'one counts only a little'}` });
        }
      }
      const sha256 = await sha256Hex(bytes);
      if (lab || qr) patchMedia(id, { phash: lab?.phash, sha256, forensics: { hints, rows, heatmap: lab?.heatmap, boxes: lab?.boxes } });
      setBusy('Gemini is looking at the picture…');
      const measured = [lab?.measured, qr?.measured].filter(Boolean).join(' ');
      await askGemini(id, () => readPicture(blob, { measured, localHint: hints.length > 0, trust: trustFor('picture') }), 'picture');
      setBusy(null);
    },
    [askGemini, goLive, patchMedia, putMedia, qrEvidence],
  );

  /**
   * A voice clip: the laptop measures it first (pitch, silences, breaths, background), then Gemini
   * listens with those numbers in hand. Audio goes to the cloud model (Gemini Nano does not take
   * audio through Firebase AI Logic yet); the measurements are the on-device part.
   */
  const checkVoiceClip = useCallback(
    async (blob: Blob, mime: string, name: string, levels?: number[], live = false) => {
      goLive();
      setError(null);
      const id = newId();
      // A recording's length is read before it is decoded: hours of audio would take gigabytes.
      if (!live) {
        const seconds = await recordingSeconds(blob);
        if (seconds !== null && seconds > MAX_VOICE_SECONDS) {
          return setError(`That recording is ${Math.round(seconds / 60)} minutes long. FISHY checks voice clips up to 5 minutes; cut the part with the voice you doubt.`);
        }
      }
      putMedia({ id, kind: 'voice', name, at: clock(), levels, checks: [] });
      setBusy('Measuring the voice on this laptop…');
      let samples: Float32Array;
      try {
        // Only the first minute is measured and sent: enough for every check, and a fixed cost.
        samples = (await decodeMono16k(new Blob([blob], { type: mime }))).subarray(0, VOICE_ANALYSIS_SECONDS * VOICE_RATE);
      } catch (e) {
        patchMedia(id, { gemini: null, note: `This recording couldn’t be opened: ${(e as Error).message}` });
        setBusy(null);
        return;
      }
      const lab = voiceLab(samples, VOICE_RATE, live);
      patchMedia(id, { forensics: { hints: lab.hints, rows: lab.rows, pitch: lab.pitch }, ...(levels ? {} : { levels: loudness(samples) }) });
      setBusy('Gemini is listening to the voice…');
      await askGemini(id, () => readVoice(wavFrom(samples), { measured: lab.measured }), 'voice');
      setBusy(null);
    },
    [askGemini, goLive, patchMedia, putMedia],
  );

  /** A PDF: its edit traces, and Gemini's look at the first page. */
  const checkDocument = useCallback(
    async (data: ArrayBuffer, name: string) => {
      goLive();
      setError(null);
      setBusy('Reading the document…');
      const id = newId();
      try {
        const facts = await readPdfFacts(data.slice(0));
        const page = await renderFirstPage(data);
        putMedia({ id, kind: 'document', name, at: clock(), preview: URL.createObjectURL(page), checks: editTraces(facts) });
        const qr = await qrEvidence(page);
        if (qr) patchMedia(id, { forensics: { hints: qr.hints, rows: qr.rows } });
        setBusy('Gemini is looking at the first page…');
        await askGemini(id, () => readPicture(page, { measured: 'This is page 1 of a PDF, drawn by FISHY: judge what is on the page, not the drawing.', trust: trustFor('document') }), 'document');
      } catch (e) {
        setError(`Document check: ${(e as Error).message}`);
      } finally {
        setBusy(null);
      }
    },
    [askGemini, goLive, patchMedia, putMedia, qrEvidence],
  );

  /** Whatever the person dropped or chose: a picture, a PDF or a voice recording. */
  const checkFile = useCallback(
    async (file: File) => {
      // Checked before reading: a huge file would freeze the panel and is too big for Gemini anyway.
      if (file.size > MAX_FILE_BYTES) return setError(`That file is ${Math.round(file.size / 1048576)} MB. FISHY checks files up to 20 MB.`);
      if (!file.size) return setError(`${file.name} is empty.`);
      if (file.type.startsWith('image/')) return checkPicture(file, file.name);
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return checkDocument(await file.arrayBuffer(), file.name);
      if (file.type.startsWith('audio/') || /\.(m4a|mp3|wav|ogg|webm|opus)$/i.test(file.name)) return checkVoiceClip(file, file.type || 'audio/webm', file.name);
      setError('FISHY checks pictures, PDF documents and voice recordings.');
    },
    [checkDocument, checkPicture, checkVoiceClip],
  );

  /**
   * A picture the person right-clicked on a page ("Check this picture with FISHY"). Fetched inside
   * the page first, which works for the page's own pictures and for chat apps' blob: pictures;
   * otherwise the picture is cut out of a screenshot (its file marks are lost then, and the card says so).
   */
  const checkPagePicture = useCallback(
    async (job: { src: string; tabId: number; pageUrl?: string }) => {
      if (!IN_EXTENSION) return;
      setError(null);
      setBusy('Getting the picture from the page…');
      const fromUrl = (() => {
        try {
          const u = new URL(job.src);
          const last = decodeURIComponent(u.pathname.split('/').pop() ?? '');
          return /\.(jpe?g|png|webp|gif)$/i.test(last) ? last : `Picture from ${new URL(job.pageUrl ?? job.src).hostname || 'a page'}`;
        } catch {
          return 'Picture from a page';
        }
      })();
      try {
        // 1. In the page: same-origin, blob: and open (CORS) pictures, with their original bytes.
        const [inPage] = await chrome.scripting.executeScript({
          target: { tabId: job.tabId },
          args: [job.src],
          func: async (src: string) => {
            try {
              const r = await fetch(src);
              if (!r.ok) return null;
              const b = await r.blob();
              if (!b.type.startsWith('image/') || b.size > 20 * 1024 * 1024) return null;
              const bytes = new Uint8Array(await b.arrayBuffer());
              let text = '';
              for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
              return { b64: btoa(text), type: b.type };
            } catch {
              return null;
            }
          },
        });
        const got = inPage?.result as { b64: string; type: string } | null | undefined;
        if (got) {
          const bin = atob(got.b64);
          const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
          await checkPicture(new Blob([bytes], { type: got.type }), fromUrl);
          return void setFindings((f) => ({ ...f, media: (f.media ?? []).map((m, i, all) => (i === all.length - 1 && /^https?:/.test(job.src) ? { ...m, sourceUrl: job.src } : m)) }));
        }
        // 2. Where it is on screen, then a screenshot cut to it.
        const [where] = await chrome.scripting.executeScript({
          target: { tabId: job.tabId },
          args: [job.src],
          func: (src: string) => {
            const img = [...document.images].find((i) => i.currentSrc === src || i.src === src);
            if (!img) return null;
            img.scrollIntoView({ block: 'center', inline: 'center' });
            const r = img.getBoundingClientRect();
            return { x: r.left, y: r.top, w: r.width, h: r.height, dpr: window.devicePixelRatio };
          },
        });
        const rect = where?.result as { x: number; y: number; w: number; h: number; dpr: number } | null | undefined;
        if (!rect || rect.w < 8 || rect.h < 8) throw new Error('The picture could not be read from this page.');
        const shot = await withPanelHidden(async () => {
          const tab = await chrome.tabs.get(job.tabId);
          return chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        });
        const full = await createImageBitmap(await (await fetch(shot)).blob());
        const sx = Math.max(0, Math.round(rect.x * rect.dpr));
        const sy = Math.max(0, Math.round(rect.y * rect.dpr));
        const sw = Math.min(full.width - sx, Math.round(rect.w * rect.dpr));
        const sh = Math.min(full.height - sy, Math.round(rect.h * rect.dpr));
        const canvas = new OffscreenCanvas(Math.max(1, sw), Math.max(1, sh));
        canvas.getContext('2d')!.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
        full.close();
        await checkPicture(await canvas.convertToBlob({ type: 'image/png' }), `${fromUrl} (from the screen)`);
      } catch (e) {
        setError(captureError('website', e).replace('check the website again', 'right-click the picture again'));
        setBusy(null);
      }
    },
    [checkPicture],
  );

  /** Reports a checked picture as a scam: its fingerprint only, once per person. */
  const reportPicture = useCallback(
    async (id: string) => {
      const item = findings.media?.find((m) => m.id === id);
      if (!item?.phash) return;
      const ok = await reportFake(item.phash, bands(item.phash), item.kind === 'document' ? 'document' : item.kind === 'frame' ? 'frame' : 'picture');
      if (ok) patchMedia(id, { reported: true });
      else setError('The report couldn’t be sent. Check the internet connection and that Firebase is set up.');
    },
    [findings.media, patchMedia],
  );

  return { checkFile, checkVoiceClip, checkPagePicture, reportPicture };
}
