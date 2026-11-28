/* Small pure helpers the panel's checks share. */

/** "10:44", the time a check was made, as shown on its card. */
export const clock = (t = Date.now()) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** A new check's id. */
export const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now() + Math.random()));

/** SHA-256 of the file as received, hex: what investigators hash before looking (NSA/FBI/CISA). */
export async function sha256Hex(bytes: Uint8Array): Promise<string | undefined> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes.slice().buffer);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}

/** 40 loudness bars (0–1) for a voice file's waveform. */
export function loudness(samples: Float32Array, bars = 40): number[] {
  const size = Math.max(1, Math.floor(samples.length / bars));
  const out = Array.from({ length: bars }, (_, b) => {
    let sum = 0;
    for (let i = b * size; i < Math.min(samples.length, (b + 1) * size); i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / size);
  });
  const peak = Math.max(1e-6, ...out);
  return out.map((v) => v / peak);
}

/** The promise's value, or null after `ms` (a cloud lookup must never hold a check up). */
export function within<T>(p: Promise<T>, ms = 6000): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}
