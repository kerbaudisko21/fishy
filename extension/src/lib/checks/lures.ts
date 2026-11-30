// What a scam message asks for, beyond pressure (urgency, secrecy, authority): the lures and the
// asks that scam texts are built around, read on the device. English and Indonesian.
//
// From the research: smishing today is dominated by fake delivery, parcel and toll-fee texts
// (Bitdefender "Operation Road Trap": 79,000+ texts in 40 campaigns, 2025–26; Unit 42: 10,000+
// domains registered for them; the FTC: "a text about unpaid tolls is probably a scam"), prize and
// "you've won" lures, account threats, requests for a one-time code (the account-takeover step), odd
// ways to pay (gift cards, crypto, money transfer), and premium-rate "text WORD to 12345" replies.
// Every link in the message also gets the website address checks (brand impersonation and more).
import { siteLab, type PageFacts } from './site';

export type LureId = 'asks_code' | 'prize' | 'fee_lure' | 'odd_payment' | 'account_threat' | 'premium_reply' | 'risky_link' | 'short_link';

export interface Lure {
  id: LureId;
  /** Short plain label for the card. */
  label: string;
  /** The words that triggered it (for highlighting), or the link. */
  quote: string;
}

const LABEL: Record<LureId, string> = {
  asks_code: 'Asks for a code or password',
  prize: 'A prize or free offer',
  fee_lure: 'A delivery, parcel or toll fee',
  odd_payment: 'An odd way to pay',
  account_threat: 'Threatens your account',
  premium_reply: 'Asks you to text a short number',
  risky_link: 'A risky link',
  short_link: 'A shortened link that hides where it goes',
};

const RULES: Array<{ id: Exclude<LureId, 'risky_link' | 'short_link'>; test: (t: string) => string | null }> = [
  {
    id: 'asks_code',
    test: (t) => {
      const secret = /\b(otp|one[- ]?time (?:pass)?(?:code|password)|verification code|security code|kode (?:otp|verifikasi|keamanan)|password|kata sandi|\bpin\b|cvv)\b/i.exec(t);
      const give = /\b(send|share|give|reply|tell|enter|provide|confirm|kirim|berikan|bagikan|sebutkan|balas|masukkan)\b/i.test(t);
      return secret && give ? secret[0] : null;
    },
  },
  {
    id: 'prize',
    test: (t) => /\b(you(?:'ve| have)? won(?!['’]t)|you are a winner|winner|congratulations|claim (?:your|now|it)|free (?:gift|entry|prize|tickets?)|prize|reward points?|hadiah|selamat[,!]? anda|pemenang|undian|gratis)\b/i.exec(t)?.[0] ?? null,
  },
  {
    id: 'fee_lure',
    test: (t) => {
      const what = /\b(parcel|package|delivery|shipment|courier|toll|e-?toll|paket|kurir|pengiriman|ongkir|tilang)\b/i.exec(t);
      const pay = /\b(fee|pay|payment|unpaid|update (?:your )?(?:address|details)|confirm|redeliver|reschedule|bayar|biaya|tagihan|denda)\b/i.test(t);
      return what && pay ? what[0] : null;
    },
  },
  {
    id: 'odd_payment',
    test: (t) => /\b(gift ?cards?|itunes cards?|google play (?:cards?|vouchers?)|steam cards?|vouchers?|bitcoin|btc|usdt|crypto(?:currency)?|western union|moneygram|pulsa)\b/i.exec(t)?.[0] ?? null,
  },
  {
    id: 'account_threat',
    test: (t) =>
      /\b(?:account|akun|rekening|card|kartu)\b[^.!?\n]{0,40}\b(?:suspend\w*|block\w*|lock\w*|clos\w*|limit\w*|deactivat\w*|diblokir|ditutup|dinonaktifkan|terblokir)\b/i.exec(t)?.[0] ??
      /\b(?:suspend\w*|block\w*|lock\w*|deactivat\w*)\b[^.!?\n]{0,25}\b(?:account|card)\b/i.exec(t)?.[0] ??
      null,
  },
  {
    id: 'premium_reply',
    // "Text WIN to 87121", "reply STOP to 85023", "call 09061701461" (premium-rate numbers).
    // The verb in any case; the keyword itself in capitals, as these texts write it.
    test: (t) => /\b(?:[Tt][Ee]?[Xx][Tt]|[Ss][Mm][Ss]|[Ss][Ee][Nn][Dd]|[Rr][Ee][Pp][Ll][Yy])\b[^.!?\n]{0,25}\b[A-Z]{2,}\b[^.!?\n]{0,10}\b\d{4,6}\b/.exec(t)?.[0] ?? /\b(?:call|ring)\b[^.!?\n]{0,15}\b09\d{8,9}\b/i.exec(t)?.[0] ?? null,
  },
];

const SHORTENERS = ['bit.ly', 'tinyurl.com', 's.id', 'cutt.ly', 'rb.gy', 'shorturl.at', 'is.gd', 't.ly', 'ow.ly', 'goo.gl', 'tiny.cc', 'lnkd.in', 'qrco.de'];

/** The links in a message: full URLs, www. addresses and bare domains with a usual ending. */
export function linksIn(text: string): URL[] {
  const out: URL[] = [];
  const seen = new Set<string>();
  const re = /\b((?:https?:\/\/|www\.)[^\s<>"')]+|[a-z0-9][a-z0-9-]{1,62}(?:\.[a-z0-9-]{2,63})*\.(?:com|net|org|id|co|io|info|top|xyz|site|online|shop|link|click|live|vip|me|ly|gl|cc|app|icu|cfd|sbs)(?:\/[^\s<>"')]*)?)/gi;
  for (const m of text.matchAll(re)) {
    // An email address isn't a link.
    if (m.index && text[m.index - 1] === '@') continue;
    try {
      const raw = m[1].replace(/[.,;:!?]+$/, '');
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (seen.has(u.hostname)) continue;
      seen.add(u.hostname);
      out.push(u);
    } catch {
      /* not a link */
    }
    if (out.length >= 5) break;
  }
  return out;
}

/** The lures and asks in a message, and what its links look like, all on the device. */
export function luresIn(text: string, suppliers: Array<{ name: string; domain: string }> = []): Lure[] {
  const t = text.slice(0, 5000);
  const out: Lure[] = [];
  for (const r of RULES) {
    const q = r.test(t);
    if (q) out.push({ id: r.id, label: LABEL[r.id], quote: q.slice(0, 80) });
  }
  for (const u of linksIn(t)) {
    const host = u.hostname.toLowerCase();
    if (SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`))) {
      if (!out.some((l) => l.id === 'short_link')) out.push({ id: 'short_link', label: LABEL.short_link, quote: host });
      continue;
    }
    const page: PageFacts = { url: u.href, host, https: u.protocol === 'https:', title: '', text: '', passwordFields: 0, cardFields: 0, otpFields: 0, formHosts: [] };
    const risky = siteLab(page, suppliers).hints.filter((h) => h.id !== 'not_https');
    if (risky.length && !out.some((l) => l.id === 'risky_link')) out.push({ id: 'risky_link', label: `${LABEL.risky_link}: ${risky[0].text.replace(/\.$/, '')}`, quote: host });
  }
  return out;
}

export const LURE_LABEL = LABEL;
