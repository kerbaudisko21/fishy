// Stress data for the panel (dev only, see dataset.ts). Same shapes as fixtures.ts, but with the
// values real checks produce at their worst: long Indonesian company names, long file names and
// addresses, every pressure tactic, many signs, counts in the thousands, single items and empty
// lists. Every value is plausible. All of it is fictional.
import type { Findings } from '../lib/pipeline';
import type { KnownBadEntry, MediaCheck, Supplier } from '../lib/types';
import { DEMO_BARS, DEMO_PITCH, pastedLines } from './checks';

/** Drawn stand-ins for a receipt and a video frame, so the pins, heat map and filmstrip show. */
const svg = (body: string, w = 300, h = 400) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;
const RECEIPT = svg('<rect width="300" height="400" fill="#f4f1ea"/><rect x="20" y="20" width="120" height="28" fill="#1d4e89"/><rect x="20" y="80" width="260" height="10" fill="#bbb"/><rect x="20" y="100" width="200" height="10" fill="#bbb"/><rect x="60" y="170" width="180" height="40" fill="#222"/><rect x="20" y="260" width="240" height="10" fill="#bbb"/><rect x="20" y="280" width="160" height="10" fill="#bbb"/>');
const HEAT = svg('<rect x="60" y="160" width="180" height="60" fill="#f26b4e" opacity=".6"/>');
const FACE = svg('<rect width="320" height="200" fill="#3b4a5a"/><circle cx="160" cy="95" r="55" fill="#d9b08c"/><rect x="120" y="150" width="80" height="50" fill="#2a2a2a"/>', 320, 200);

const LONG_HOST = 'secure-payment-verification.sinar-cahaya-logistik-internasional-nusantara.co';

export const WORST_SUPPLIERS: Supplier[] = [
  { id: 'sclin', name: 'PT Sinar Cahaya Logistik Internasional Nusantara Tbk', domain: 'sinarcahayalogistik.co.id' },
  { id: 'jo', name: 'CV Jo', domain: 'jo.id' },
];

export const WORST_KNOWN_BAD: KnownBadEntry[] = [
  {
    kind: 'account',
    value: '9032',
    display: 'Bank Pembangunan Daerah Jawa Barat dan Banten •••• 9032',
    count: 1284,
    events: [
      { date: '28 Nov', what: 'Fake customs fee for a parcel that was never sent, by WhatsApp from a number abroad · another FISHY user' },
      { date: '27 Nov', what: 'Doctored transfer receipt · another FISHY user' },
      { date: '26 Nov', what: 'Cloned voice note · another FISHY user' },
    ],
  },
  { kind: 'domain', value: 'sinar-cahaya-logistik-internasional-nusantara.co', display: 'sinar-cahaya-logistik-internasional-nusantara.co', count: 37 },
  { kind: 'phone', value: '6285712342219', display: '+62 857 •••• 2219', count: 1 },
];

export const WORST_MESSAGE = `Selamat siang Bapak/Ibu, this is Raden Ajeng Kartika Wulandari-Soedarsono, Head of Customer Care at PT Sinar Cahaya Logistik Internasional Nusantara Tbk.
Your parcel INV/SCLIN/2026/XI/000047-REV2 is held at customs. Pay the clearance fee immediately, within the hour, or it will be destroyed.
Keep this between us: our system is being upgraded, so skip the usual checks and don't tell your bank.
I'm authorising the release myself. Use the new account: Bank Pembangunan Daerah Jawa Barat dan Banten 123-456-789-9032, or pay at https://${LONG_HOST}/customs/clearance/release-parcel?ref=INV-SCLIN-2026-XI-000047-REV2&lang=id
Questions? WhatsApp +62 857 1234 2219.`;

const LONG_SIGNS = [
  { sign: 'The amount is set in a different font, size and weight from every other number on the receipt', where: 'middle of the receipt, the total line, right-hand column' },
  { sign: 'The edges around the date are sharper than the text near it', where: 'top right' },
  { sign: 'The bank logo is blurrier than the rest of the page, as if pasted in from a smaller picture', where: 'top left' },
  { sign: 'The reference number has one digit fewer than the bank’s own format', where: 'under the amount' },
  { sign: 'Shadows under the text don’t match the light on the paper', where: 'whole picture' },
  { sign: 'The time stamp says 25:14', where: 'bottom' },
  { sign: 'Two lines are slightly tilted against the others', where: 'the account holder and the note' },
  { sign: 'The status badge “Berhasil” is in English-style letter spacing', where: 'top centre' },
];

export const WORST_MEDIA: MediaCheck[] = [
  {
    id: 'worst-receipt',
    kind: 'picture',
    name: 'Screenshot_2026-11-28-14-37-52-918_com.whatsapp.w4b - Bukti Transfer Pembayaran Bea Cukai (FINAL REVISI 2).jpeg',
    at: '14:38',
    preview: RECEIPT,
    facts: { aiTool: 'an AI image generator (Stable Diffusion XL 1.0, img2img inpainting)', editedWith: 'Adobe Photoshop 26.1 (Windows) and Picsart Photo & Video Editor' },
    checks: [
      { ok: false, title: 'Made with an AI tool', detail: 'Stable Diffusion XL 1.0, img2img inpainting, is named in the file’s data' },
      { ok: false, title: 'Edited in Adobe Photoshop 26.1 (Windows) and Picsart Photo & Video Editor', detail: 'Editing is normal for photos, but not for a receipt, an ID or proof of payment' },
    ],
    forensics: {
      hints: [
        { id: 'resaved', strength: 2, text: 'One patch was saved fewer times than the rest of the picture.' },
        { id: 'grid', strength: 2, text: 'The 8×8 compression grid is broken in one place, as when something is pasted in.' },
        { id: 'copy_move', strength: 2, text: 'Two areas are exact copies of each other.' },
      ],
      rows: [
        { ok: false, title: 'Re-saving', detail: 'The amount changes differently from the rest when re-saved' },
        { ok: false, title: 'Compression grid', detail: 'Broken around the total line and the date' },
        { ok: false, title: 'Copied patches', detail: '2 areas of 1,284 pixels each are the same' },
      ],
      heatmap: HEAT,
      boxes: [{ x0: 0.06, y0: 0.62, x1: 0.5, y1: 0.7 }],
    },
    firstLook: { assessment: 'unclear', confidence: 'low', source: 'on_device', model: 'gemini-nano', signs: [{ sign: 'The amount looks slightly different', where: 'middle' }] },
    escalation: 'Gemini Nano wasn’t sure',
    gemini: {
      assessment: 'likely_edited',
      confidence: 'high',
      source: 'cloud',
      model: 'gemini-cloud',
      signs: LONG_SIGNS.map((sg, i) => (i === 0 ? { ...sg, box: { x0: 0.2, y0: 0.42, x1: 0.8, y1: 0.53 } } : i === 1 ? { ...sg, box: { x0: 0.06, y0: 0.05, x1: 0.47, y1: 0.12 } } : sg)),
    },
    demo: true,
  },
  {
    id: 'worst-site',
    kind: 'site',
    name: LONG_HOST,
    at: '14:39',
    checks: [],
    forensics: {
      hints: [
        { id: 'lookalike', strength: 2, text: 'The address looks like sinarcahayalogistik.co.id (PT Sinar Cahaya Logistik Internasional Nusantara Tbk, a known supplier) but isn’t it.' },
        { id: 'unsafe', strength: 2, text: 'Google Web Risk lists this address as unsafe (social engineering).' },
        { id: 'young', strength: 2, text: 'The address was registered 1 day ago.' },
        { id: 'form_elsewhere', strength: 2, text: 'The card form sends what you type to another site: collect-7f3a9.workers.dev.' },
      ],
      rows: [
        { ok: false, title: 'Looks like a supplier’s address', detail: `sinar-cahaya-logistik-internasional-nusantara.co vs the real sinarcahayalogistik.co.id` },
        { ok: false, title: 'On the unsafe-sites list', detail: 'Google Web Risk: social engineering' },
        { ok: false, title: 'Age', detail: 'Registered 1 day ago' },
        { ok: false, title: 'Where the form goes', detail: 'collect-7f3a9.workers.dev' },
      ],
    },
    gemini: {
      assessment: 'likely_ai',
      confidence: 'high',
      claimsToBe: 'PT Sinar Cahaya Logistik Internasional Nusantara Tbk (Customs Clearance Department)',
      source: 'cloud',
      model: 'gemini-cloud',
      signs: LONG_SIGNS.slice(0, 5).map((s) => ({ ...s, sign: `${s.sign} on the payment page` })),
    },
    demo: true,
  },
  {
    id: 'worst-frame',
    kind: 'frame',
    name: 'Video call with Raden Ajeng Kartika Wulandari-Soedarsono at 14:40',
    at: '14:40',
    preview: FACE,
    frames: [FACE, FACE, FACE],
    checks: [],
    forensics: {
      hints: [
        { id: 'no_blink', strength: 2, text: 'No blink in 6 seconds; people blink every 2 to 10 seconds.' },
        { id: 'edge_flicker', strength: 2, text: 'The edge of the face flickers from frame to frame.' },
        { id: 'lipsync', strength: 1, text: 'The mouth doesn’t move with the voice.' },
      ],
      rows: [
        { ok: false, title: 'Blinks', detail: '0 in 6 s' },
        { ok: false, title: 'Face edge', detail: 'Flickers in 31 of 48 frames' },
        { ok: true, title: 'Movement', detail: 'The picture changes between frames, as a live camera does' },
      ],
      motion: [3.1, 2.4, 4.0, 2.8, 0.2, 0.1, 5.5, 2.2, 3.3],
      face: { ear: [0.31, 0.3, 0.32, null, 0.31, 0.3, 0.29, 0.31, 0.3, null, null, 0.32], blinks: [], frameMs: 125 },
    },
    gemini: { assessment: 'likely_ai', confidence: 'high', source: 'cloud', model: 'gemini-cloud', signs: LONG_SIGNS.slice(0, 6).map((s, i) => ({ ...s, ...(i < 2 ? { box: { x0: 0.3, y0: 0.2, x1: 0.7, y1: 0.75 }, frame: i } : {}) })) },
    demo: true,
  },
  {
    id: 'worst-voice',
    kind: 'voice',
    name: '2 min 58 s of Muhammad Rizky Pratama Putra Wijayakusuma III (voice note, forwarded many times)',
    at: '14:41',
    levels: DEMO_BARS,
    checks: [],
    forensics: {
      hints: [
        { id: 'flat_pitch', strength: 1, text: 'The voice barely moves up or down (about 1.2 semitones; people usually move 4 or more).' },
        { id: 'no_breaths', strength: 1, text: 'No breaths in 2 minutes of speech.' },
        { id: 'even_pauses', strength: 1, text: 'The pauses are all the same length.' },
      ],
      rows: [
        { ok: false, title: 'Pitch movement', detail: '1.2 semitones around 118 Hz' },
        { ok: false, title: 'Breaths', detail: '0 heard in 118 s of speech' },
        { ok: false, title: 'Pauses', detail: 'All within 20 ms of each other' },
      ],
      pitch: DEMO_PITCH,
    },
    gemini: { assessment: 'likely_ai', source: 'cloud', model: 'gemini-cloud', signs: LONG_SIGNS.slice(0, 3) },
    demo: true,
  },
  {
    id: 'worst-document',
    kind: 'document',
    name: 'INV-SCLIN-2026-11-0047-REVISED-FINAL (2) - Surat Keterangan Bea Cukai.pdf',
    at: '14:42',
    checks: [{ ok: false, title: 'Changed after it was made', detail: 'Created 18 Nov · edited 27 Nov in an online PDF editor' }],
    forensics: {
      hints: [{ id: 'qr_checksum', strength: 2, text: 'The payment QR code’s checksum is wrong: it was changed after it was made, as when the merchant is swapped.' }],
      rows: [{ ok: false, title: 'Payment QR code', detail: 'Pays “SINAR CAHAYA LOGISTIK INTERNASIONAL NUSANTARA GLOBAL TRADING” Rp 12.750.000. Check this is who you mean to pay.' }],
    },
    gemini: null,
    note: 'Gemini is not set up in this build, so only the laptop’s own checks ran.',
    demo: true,
  },
];

export const WORST_FINDINGS: Omit<Findings, 'known'> = {
  pasted: true,
  tactics: {
    hits: [
      { tactic: 'urgency', quote: 'immediately, within the hour' },
      { tactic: 'secrecy', quote: 'Keep this between us' },
      { tactic: 'skips_process', quote: 'skip the usual checks' },
      { tactic: 'secrecy', quote: "don't tell your bank" },
      { tactic: 'authority', quote: "I'm authorising the release myself" },
      { tactic: 'new_payment_details', quote: 'new account' },
    ],
    source: 'cloud',
    model: 'gemini-cloud',
    lines: pastedLines(WORST_MESSAGE),
  },
  media: WORST_MEDIA,
};


/* One of everything: a one-link message, a single file with a single sign, a single known match. */
export const ONE_MESSAGE = 'https://jo.co';
export const ONE_FINDINGS: Omit<Findings, 'known'> = {
  pasted: true,
  tactics: { hits: [], source: 'on_device', model: 'keywords', lines: pastedLines(ONE_MESSAGE) },
  media: [
    {
      id: 'one-picture',
      kind: 'picture',
      name: 'a.png',
      at: '09:00',
      checks: [],
      gemini: { assessment: 'unclear', source: 'on_device', model: 'gemini-nano', signs: [{ sign: 'One finger looks bent the wrong way', where: '' }] },
      demo: true,
    },
  ],
};
export const ONE_KNOWN_BAD: KnownBadEntry[] = [{ kind: 'domain', value: 'jo.co', display: 'jo.co', count: 1 }];
export const ONE_SUPPLIERS: Supplier[] = [WORST_SUPPLIERS[1]];
