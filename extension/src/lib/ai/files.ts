// Getting a file ready for Gemini. No Firebase and no extension APIs, so the web pages use it too.

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * A picture Gemini Nano can take: JPEG or PNG, at most 1536 px on its longest side.
 * Other formats the browser can open (WebP, GIF) are redrawn as PNG.
 */
export async function pictureForGemini(blob: Blob): Promise<Blob> {
  // Always redrawn, never sent as the original file: createImageBitmap applies the photo's EXIF
  // rotation, as the browser does on screen. Gemini's boxes (0–1000 of the image it was sent) then
  // land on the picture as the person sees it; a portrait phone photo sent as stored (sideways,
  // with a rotate tag) would put every pin in the wrong place.
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const MAX = 1536;
  const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.convertToBlob({ type: 'image/png' });
}

export const VOICE_RATE = 16000;

/** Any recording the browser can play, as 16 kHz mono samples. */
export async function decodeMono16k(blob: Blob): Promise<Float32Array> {
  const RATE = VOICE_RATE;
  // An offline context: no audio device is opened. A live AudioContext per file was never closed,
  // and Chrome refuses new ones after a few dozen, so decoding failed later in a long session.
  const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

/** 16 kHz mono samples as a WAV file. */
export function wavFrom(samples: Float32Array, RATE = VOICE_RATE): Blob {
  const wav = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  wav.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true); // PCM
  wav.setUint16(22, 1, true); // mono
  wav.setUint32(24, RATE, true);
  wav.setUint32(28, RATE * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  text(36, 'data');
  wav.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([wav], { type: 'audio/wav' });
}

/**
 * Any recording the browser can play, as 16 kHz mono WAV. Chrome records WebM/Opus, which the
 * Gemini API does not accept; WAV it always does. 10 s of speech is about 320 KB.
 */
export async function audioForGemini(blob: Blob): Promise<Blob> {
  return wavFrom(await decodeMono16k(blob));
}
