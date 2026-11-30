/*
 * Gemini Nano for the floating window on sites that block it.
 *
 * The floating window is a frame inside the page, and some sites (Gmail, for one) don't let frames
 * on their page use Chrome's built-in AI: there `LanguageModel.availability()` says "unavailable"
 * though the laptop has Nano ready. FISHY's offscreen page isn't inside any site, so Nano works
 * there. This stands in for Chrome's `LanguageModel` in the floating window: when Chrome's own one
 * can't run a request here, the request goes to the offscreen page (through the service worker) and
 * the answer comes back. Still on this laptop: nothing leaves it on the way.
 *
 * Firebase AI Logic only uses availability(), create() and a session's prompt(),
 * promptStreaming() and destroy(), one prompt per session, so each prompt travels as one message.
 */
import { NANO_REQUEST, type NanoJob, type WireContent, type WireMessage } from './nano-wire';

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';
interface NativeLM {
  availability(o?: unknown): Promise<Availability>;
  create(o?: unknown): Promise<unknown>;
}

/** Create options without the parts that can't travel (a download monitor, an abort signal). */
const plain = (o: unknown) => (o && typeof o === 'object' ? JSON.parse(JSON.stringify(o)) : undefined);

async function ask<T>(job: NanoJob): Promise<T> {
  const r = (await chrome.runtime.sendMessage({ type: NANO_REQUEST, job })) as { ok: true; value: T } | { ok: false; error: string } | undefined;
  if (!r) throw new Error('Gemini Nano could not be reached.');
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

async function imageToWire(v: unknown): Promise<{ b64: string; mime: string }> {
  let blob: Blob;
  if (v instanceof Blob) blob = v;
  else {
    const bm = v as ImageBitmap;
    const c = new OffscreenCanvas(bm.width, bm.height);
    c.getContext('2d')!.drawImage(bm, 0, 0);
    blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { b64: btoa(s), mime: blob.type || 'image/jpeg' };
}

async function toWire(input: unknown): Promise<WireMessage[] | string> {
  if (typeof input === 'string') return input;
  const msgs = input as Array<{ role: string; content: string | Array<{ type: string; value: unknown }> }>;
  return Promise.all(
    msgs.map(async (m) => ({
      role: m.role,
      content: typeof m.content === 'string' ? m.content : await Promise.all(m.content.map(async (c) => (c.type === 'text' ? ({ type: 'text', value: String(c.value) } as WireContent) : ({ type: c.type, image: await imageToWire(c.value) } as WireContent)))),
    })),
  );
}

/** Installs the stand-in in the floating window. Does nothing in the side panel or offscreen page. */
export function installNanoRelay() {
  if (typeof window === 'undefined' || window.parent === window || typeof chrome === 'undefined' || !chrome.runtime?.id) return;
  const g = globalThis as unknown as { LanguageModel?: NativeLM };
  const native = g.LanguageModel;
  const nativeSays = async (o: unknown): Promise<Availability> => {
    try {
      return native ? await native.availability(o) : 'unavailable';
    } catch {
      return 'unavailable';
    }
  };
  const seen = new Map<string, { value: Availability; at: number }>();
  const relay: NativeLM = {
    async availability(o) {
      const n = await nativeSays(o);
      if (n !== 'unavailable') return n;
      // Asked often (the status chip, every check): remember the offscreen page's answer for a minute.
      const key = JSON.stringify(plain(o) ?? null);
      const hit = seen.get(key);
      if (hit && Date.now() - hit.at < 60_000) return hit.value;
      const value = await ask<Availability>({ op: 'availability', options: plain(o) }).catch(() => 'unavailable' as const);
      seen.set(key, { value, at: Date.now() });
      return value;
    },
    async create(o) {
      if ((await nativeSays(o)) !== 'unavailable') return native!.create(o);
      const options = plain(o);
      const prompt = async (input: unknown, opts?: unknown) => ask<string>({ op: 'prompt', options, input: await toWire(input), promptOptions: plain(opts) });
      return {
        prompt,
        promptStreaming(input: unknown, opts?: unknown) {
          return new ReadableStream<string>({
            async start(ctl) {
              try {
                ctl.enqueue(await prompt(input, opts));
                ctl.close();
              } catch (e) {
                ctl.error(e);
              }
            },
          });
        },
        destroy() {},
      };
    },
  };
  try {
    Object.defineProperty(globalThis, 'LanguageModel', { value: relay, configurable: true, writable: true });
  } catch (e) {
    console.warn('[FISHY] could not install the Gemini Nano relay', e);
  }
}
