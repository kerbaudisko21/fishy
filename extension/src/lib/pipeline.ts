import type { TacticHit, TacticResult } from './ai/tactics';
import type { Lure } from './checks/lures';
import type { KnownMatch } from './checks/known';
import type { RulesConfig } from './rules/engine';
import type { Evidence, MediaCheck, MessageLine, Signal, Tactic } from './types';
import { mediaSignals } from './media-signals';
import { plural } from './names';

export { mediaSignals } from './media-signals';

/*
 * Turns raw check results ("findings") into the two things the panel shows:
 * red-flag signals (for the rules engine) and evidence (for the detail screens).
 * Pure functions: easy to test, and the same findings always give the same output.
 */

export interface TranscriptLine {
  speaker: string;
  at: string;
  text: string;
}

export interface Findings {
  /** A message was pasted (or sent from a right-click) and read. */
  pasted?: boolean;
  tactics?: TacticResult & { lines: TranscriptLine[] };
  /** What the message asks for, and what its links look like (checks/lures.ts). */
  lures?: Lure[];
  /** Accounts, numbers and link domains in the message, matched against the known-scam list. */
  known: KnownMatch[];
  /** Pictures, documents, voice clips, video frames and websites the person chose to check. */
  media?: MediaCheck[];
}

export const TACTIC_LABEL: Record<Tactic, string> = {
  urgency: 'Urgency',
  secrecy: 'Secrecy',
  authority: 'Authority',
  skips_process: 'Skips the process',
  new_payment_details: 'New payment details',
};

const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function toSignals(f: Findings): Signal[] {
  const out: Signal[] = [];

  if (f.tactics?.hits.length) {
    const kinds = [...new Set(f.tactics.hits.map((h) => h.tactic))].map((t) => TACTIC_LABEL[t].toLowerCase());
    out.push({
      kind: 'pressure_tactics',
      step: 'read',
      source: f.tactics.source,
      title: 'Pressure in the request',
      detail: `${listWords(kinds).replace(/^./, (c) => c.toUpperCase())} in the text.`,
      strength: kinds.length,
    });
  }

  const asks = (f.lures ?? []).filter((l) => l.id !== 'risky_link' && l.id !== 'short_link');
  if (asks.length) {
    out.push({ kind: 'scam_lure', step: 'read', source: 'on_device', title: 'What it asks for', detail: `${listWords(asks.map((l) => l.label.toLowerCase())).replace(/^./, (c) => c.toUpperCase())}.`, strength: asks.length });
  }
  const link = (f.lures ?? []).find((l) => l.id === 'risky_link' || l.id === 'short_link');
  if (link) out.push({ kind: 'risky_link', step: 'check', source: 'on_device', title: 'A risky link', detail: `${link.quote}: ${link.label.replace(/^A risky link: /, '').replace(/^./, (c) => c.toLowerCase())}.` });

  out.push(...mediaSignals(f.media ?? []));

  for (const m of f.known) {
    if (!m.entry) continue;
    const kind = m.candidate.kind === 'domain' ? 'known_bad_domain' : 'known_bad_account';
    if (out.some((s) => s.kind === kind)) continue;
    out.push({
      kind,
      step: 'match',
      source: 'on_device',
      title: m.candidate.kind === 'domain' ? 'Known scam domain' : m.candidate.kind === 'phone' ? 'Known scam number' : 'Known scam account',
      // Counts with separators and the right plural ("1 confirmed scam", "1,284 confirmed scams").
      detail: `${m.entry.display} is in ${plural(m.entry.count, 'confirmed scam')}.`,
      seenCount: m.entry.count,
    });
  }
  return out;
}

/** Splits a line into plain and highlighted parts for the quotes the reader returned. */
export function highlight(text: string, hits: TacticHit[]): MessageLine['parts'] {
  const ranges: Array<{ start: number; end: number; tactic: Tactic }> = [];
  const lower = text.toLowerCase();
  for (const h of hits) {
    const i = lower.indexOf(h.quote.toLowerCase());
    if (i >= 0 && !ranges.some((r) => i < r.end && i + h.quote.length > r.start)) ranges.push({ start: i, end: i + h.quote.length, tactic: h.tactic });
  }
  ranges.sort((a, b) => a.start - b.start);
  const parts: MessageLine['parts'] = [];
  let at = 0;
  for (const r of ranges) {
    if (r.start > at) parts.push({ text: text.slice(at, r.start) });
    parts.push({ text: text.slice(r.start, r.end), tactic: r.tactic });
    at = r.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

export function toEvidence(f: Findings, rules: RulesConfig, patterns: string[], knownUpdatedAt: number): Evidence {
  const ev: Evidence = {};
  if (f.media?.length) ev.media = f.media;

  if (f.tactics?.hits.length) {
    const counts = new Map<Tactic, TacticHit[]>();
    for (const h of f.tactics.hits) counts.set(h.tactic, [...(counts.get(h.tactic) ?? []), h]);
    const lines = f.tactics.lines.filter((l) => f.tactics!.hits.some((h) => l.text.toLowerCase().includes(h.quote.toLowerCase())));
    ev.tactics = {
      counts: [...counts.entries()].map(([tactic, hs]) => ({ tactic, label: TACTIC_LABEL[tactic], count: hs.length, example: `“${hs[0].quote}”` })),
      lines: lines.map((l) => ({ speaker: l.speaker, at: l.at, parts: highlight(l.text, f.tactics!.hits) })),
      window: 'pasted text',
      pattern: patterns.find((p) => rules.patterns.find((x) => x.name === p)?.requires.includes('pressure_tactics')),
      rulesVersion: rules.version,
      source: f.tactics.source,
      ...(f.tactics.model === 'keywords' ? { keywordsOnly: true } : {}),
    };
  }

  if (f.known.length) {
    const pattern = rules.patterns.find((p) => patterns.includes(p.name) && p.signs?.length);
    ev.known = {
      matches: f.known.map((m) => ({
        value: m.entry?.display ?? m.candidate.display,
        count: m.entry?.count ?? 0,
        events: m.entry?.events,
        note: m.candidate.note,
      })),
      pattern: pattern ? { name: pattern.name, bullets: pattern.signs! } : undefined,
      rulesVersion: rules.version,
      updated: agoText(knownUpdatedAt),
    };
  }
  return ev;
}

export function agoText(t: number, now = Date.now()) {
  const min = Math.round((now - t) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  return `${Math.round(min / 60)} h ago`;
}
