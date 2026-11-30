import type { KnownBadEntry, KnownKind } from '../types';
import { registrable } from './domain';

export function normalize(kind: KnownKind, value: string): string {
  return kind === 'domain' ? registrable(value) : value.replace(/\D/g, '');
}

export interface Candidate {
  kind: KnownKind;
  value: string;
  display: string;
  note?: string;
}

export interface KnownMatch {
  candidate: Candidate;
  entry?: KnownBadEntry;
}

/**
 * Step 3 · Match (R5), on the laptop. Accounts match on their last 4 digits plus length when the
 * list holds a masked value, phones and domains match exactly.
 */
export function matchKnown(candidates: Candidate[], list: KnownBadEntry[]): KnownMatch[] {
  const seen = new Set<string>();
  return candidates
    .filter((c) => {
      const key = `${c.kind}:${normalize(c.kind, c.value)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((candidate) => {
      const v = normalize(candidate.kind, candidate.value);
      const entry = list.find((e) => e.kind === candidate.kind && (e.value === v || (candidate.kind === 'account' && e.value.length === 4 && v.endsWith(e.value))));
      return { candidate, entry };
    });
}

/**
 * Banks we recognise by name next to an account number. The first four are made up for the demo,
 * so that no real bank is named in it; the rest are Indonesian and regional banks.
 */
const BANKS = ['Bank Teluk', 'Bank Karang', 'Bank Ombak', 'Bank Selat', 'BCA', 'Mandiri', 'BNI', 'BRI', 'CIMB Niaga', 'Permata', 'Danamon', 'BSI', 'OCBC', 'Maybank', 'Panin', 'BTN', 'UOB', 'DBS', 'HSBC', 'Jago', 'SeaBank'];

export interface AccountFound {
  bank?: string;
  number: string;
}

/** Account numbers next to an account label ("Account", "A/C", "Rekening", "No. Rek"). */
export function findAccounts(text: string): AccountFound[] {
  const out: AccountFound[] = [];
  // The label, an optional bank name ("account: Bank Teluk 123-456-9032"), then the number.
  const re = /(?:account(?:\s*(?:no\.?|number))?|acct\.?|a\/c|rekening|no\.?\s*rek\.?)\s*[:#]?\s*(?:(?:bank\s+)?[A-Za-z]{2,12}\s*[:,-]?\s+)?([0-9][0-9\s.-]{4,24}[0-9])/gi;
  for (const m of text.matchAll(re)) {
    const number = m[1].replace(/\D/g, '');
    if (number.length < 6 || number.length > 20) continue;
    const before = text.slice(Math.max(0, (m.index ?? 0) - 80), (m.index ?? 0) + m[0].length);
    const bank = [...BANKS].reverse().find((b) => new RegExp(`\\b${b}\\b`, 'i').test(before));
    if (!out.some((a) => a.number === number)) out.push({ bank, number });
  }
  return out;
}

export const mask = (digits: string) => `•••• ${digits.slice(-4)}`;

/** Bank accounts, phone numbers and URLs mentioned in a message, as match candidates. */
export function candidatesFromText(text: string): Candidate[] {
  const out: Candidate[] = findAccounts(text).map((a) => ({ kind: 'account' as const, value: a.number, display: `${a.bank ?? 'Account'} ${mask(a.number)}` }));
  const accountDigits = new Set(out.map((a) => a.value));
  for (const m of text.matchAll(/\+?\d[\d\s().-]{8,}\d/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (accountDigits.has(digits)) continue;
    if (digits.length >= 9 && digits.length <= 15 && /^(\+|0|62)/.test(m[0].trim())) {
      out.push({ kind: 'phone', value: digits, display: `${m[0].trim().slice(0, 8)} •••• ${digits.slice(-4)}`, note: 'Number in the message. Don’t use it to check who they are: use contact details you already trust.' });
    }
  }
  for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
    out.push({ kind: 'domain', value: m[1], display: registrable(m[1]) });
  }
  return out;
}
