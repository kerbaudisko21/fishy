// The demo check (dev only, see dataset.ts): what a person might check on an ordinary day. A
// pressuring message with a link, a doctored receipt, a copied website and a voice note.
// Every name, address and number is made up.
import type { Findings } from '../lib/pipeline';
import type { MediaCheck } from '../lib/types';

export const DEMO_MESSAGE = `Hi, it's Dewi from Sinar Logistik. Your parcel is held at the depot.
Pay the delivery fee today, before 5 pm, or it goes back to the sender.
Keep this between us, the offer is only for you.
Use the new account: Bank Teluk 123-456-9032, or pay at https://pay.sinar-logistik.co/fee`;

/** Loudness for a demo voice clip's waveform. */
export const DEMO_BARS = [30, 52, 40, 68, 84, 60, 44, 72, 90, 64, 38, 56, 80, 96, 70, 48, 34, 58, 76, 88, 62, 42, 66, 82, 94, 74, 50, 36, 54, 70, 86, 60, 40, 64, 78, 52, 32, 46, 30, 22].map((h) => h / 100);
/** A demo voice's pitch: unusually flat, around 118 Hz, with gaps for the pauses. */
export const DEMO_PITCH = Array.from({ length: 300 }, (_, i) => (i % 60 > 48 ? 0 : 118 + Math.sin(i / 7) * 3 + ((i * 7919) % 5) * 0.4));

/** A pasted message as the panel keeps it: one line per line of text. */
export const pastedLines = (text: string, at = '10:41') =>
  text
    .split('\n')
    .map((t) => ({ speaker: 'Pasted', at, text: t.trim() }))
    .filter((l) => l.text);

export const DEMO_MEDIA: MediaCheck[] = [
  {
    id: 'demo-receipt',
    kind: 'picture',
    name: 'transfer-receipt.jpg',
    at: '10:42',
    facts: { editedWith: 'a photo editor' },
    checks: [{ ok: false, title: 'Edited in a photo editor', detail: 'Editing is normal for photos, but not for a receipt, an ID or proof of payment' }],
    forensics: {
      hints: [{ id: 'resaved', strength: 1, text: 'One patch was saved fewer times than the rest of the picture.' }],
      rows: [
        { ok: false, title: 'Re-saving', detail: 'The amount changes differently from the rest when re-saved' },
        { ok: true, title: 'Copied patches', detail: 'No part is copied from elsewhere in the picture' },
      ],
    },
    gemini: {
      assessment: 'likely_edited',
      confidence: 'high',
      source: 'cloud',
      model: 'gemini-cloud',
      signs: [
        { sign: 'The amount is set in a different font from the rest', where: 'middle, the total' },
        { sign: 'The edges around the date are sharper than the text near it', where: 'top right' },
      ],
    },
    demo: true,
  },
  {
    id: 'demo-site',
    kind: 'site',
    name: 'pay.sinar-logistik.co',
    at: '10:43',
    checks: [],
    forensics: {
      hints: [
        { id: 'lookalike', strength: 2, text: 'The address looks like sinarlogistik.co.id (PT Sinar Logistik, a known supplier) but isn’t it.' },
        { id: 'young', strength: 2, text: 'The address was registered 9 days ago.' },
      ],
      rows: [
        { ok: false, title: 'Looks like a supplier’s address', detail: 'sinar-logistik.co vs the real sinarlogistik.co.id' },
        { ok: false, title: 'Age', detail: 'Registered 9 days ago' },
        { ok: true, title: 'Secure connection', detail: 'https' },
      ],
    },
    gemini: {
      assessment: 'likely_ai',
      confidence: 'medium',
      claimsToBe: 'PT Sinar Logistik',
      source: 'on_device',
      model: 'gemini-nano',
      signs: [{ sign: 'Asks for a card number and a one-time code to “release the parcel”', where: 'the payment form' }],
    },
    demo: true,
  },
  {
    id: 'demo-voice',
    kind: 'voice',
    name: 'voice-note-dewi.ogg',
    at: '10:44',
    levels: DEMO_BARS,
    checks: [],
    forensics: {
      hints: [{ id: 'flat_pitch', strength: 1, text: 'The voice barely moves up or down (about 1.8 semitones; people usually move 4 or more).' }],
      rows: [
        { ok: false, title: 'Pitch movement', detail: '1.8 semitones around 118 Hz' },
        { ok: true, title: 'Background from pause to pause', detail: 'Changes by up to 4 dB' },
        { ok: true, title: 'Breaths', detail: '2 heard in 8 s of speech' },
      ],
      pitch: DEMO_PITCH,
    },
    gemini: {
      assessment: 'likely_ai',
      source: 'cloud',
      model: 'gemini-cloud',
      signs: [
        { sign: 'No breathing between sentences', where: 'whole clip' },
        { sign: 'A metallic edge on the "s" sounds', where: 'at about 4 s' },
      ],
    },
    demo: true,
  },
];

/** The demo check: the message, read for pressure, and the files and website checked with it. */
export const DEMO_FINDINGS: Omit<Findings, 'known'> = {
  pasted: true,
  tactics: {
    hits: [
      { tactic: 'urgency', quote: 'today, before 5 pm' },
      { tactic: 'secrecy', quote: 'Keep this between us' },
      { tactic: 'new_payment_details', quote: 'new account' },
    ],
    source: 'on_device',
    model: 'keywords',
    lines: pastedLines(DEMO_MESSAGE),
  },
  media: DEMO_MEDIA,
};
