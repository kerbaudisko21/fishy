import { describe, expect, it } from 'vitest';
import { DEMO_FINDINGS, DEMO_MESSAGE } from '../demo/checks';
import { DEMO_KNOWN_BAD } from '../demo/fixtures';
import { WORST_FINDINGS, WORST_KNOWN_BAD, WORST_MESSAGE } from '../demo/worst';
import { keywordTactics } from './ai/keywords';
import { candidatesFromText, matchKnown } from './checks/known';
import { highlight, toEvidence, toSignals, type Findings } from './pipeline';
import { decide, DEFAULT_RULES } from './rules/engine';

const message = "Pay today, before 5 pm, to keep your parcel. Keep this between us. Open https://pay.sinar-logistik.co/fee";

function messageFindings(): Findings {
  return {
    pasted: true,
    tactics: { hits: keywordTactics(message), source: 'on_device', model: 'keywords', lines: [{ speaker: 'Pasted', at: '10:43', text: message }] },
    known: matchKnown(candidatesFromText(message), DEMO_KNOWN_BAD),
  };
}

describe('pipeline', () => {
  it('turns a pressuring message with a known scam link into red flags, and a fishy verdict', () => {
    const signals = toSignals(messageFindings());
    expect(signals.map((s) => s.kind)).toEqual(['pressure_tactics', 'known_bad_domain']);
    expect(signals[0].detail).toBe('Urgency and secrecy in the text.');
    expect(decide(signals).level).toBe('fishy');
  });

  it('builds evidence for every screen it has data for', () => {
    const f = messageFindings();
    const v = decide(toSignals(f));
    const ev = toEvidence(f, DEFAULT_RULES, v.patterns, Date.now());
    expect(ev.tactics?.counts.length).toBeGreaterThan(0);
    expect(ev.tactics?.window).toBe('pasted text');
    expect(ev.tactics?.pattern).toBe('Pressure scam: urgent and secret');
    expect(ev.known?.matches.map((m) => m.count)).toEqual([1]);
    expect(ev.media).toBeUndefined();
  });

  it('highlights quoted phrases without overlap', () => {
    const parts = highlight('Pay today, before three.', [
      { tactic: 'urgency', quote: 'today, before three' },
      { tactic: 'urgency', quote: 'today' },
    ]);
    expect(parts).toEqual([{ text: 'Pay ' }, { text: 'today, before three', tactic: 'urgency' }, { text: '.' }]);
  });

  it('a picture reported by several people is a red flag, like one reported once', () => {
    for (const id of ['reported', 'reported_many']) {
      const f: Findings = { known: [], media: [{ id: 'p', kind: 'picture', name: 'p.jpg', at: '', checks: [], forensics: { hints: [{ id, strength: 2, text: 'Reported.' }], rows: [] } }] };
      expect(toSignals(f).map((s) => s.kind)).toContain('reported_before');
      expect(decide(toSignals(f)).level).toBe('fishy');
    }
  });

  it('gives a clear verdict for a normal message', () => {
    const f: Findings = { pasted: true, tactics: { hits: [], source: 'on_device', model: 'keywords', lines: [] }, known: [] };
    expect(decide(toSignals(f)).level).toBe('clear');
  });
});

describe('the demo and worst-case data', () => {
  it('runs through the pipeline like a real check: every quote is in the message, and the result is fishy', () => {
    for (const [findings, message, list] of [
      [DEMO_FINDINGS, DEMO_MESSAGE, DEMO_KNOWN_BAD],
      [WORST_FINDINGS, WORST_MESSAGE, WORST_KNOWN_BAD],
    ] as const) {
      const f: Findings = { ...findings, known: matchKnown(candidatesFromText(message), list) };
      const text = f.tactics!.lines.map((l) => l.text).join('\n').toLowerCase();
      for (const h of f.tactics!.hits) expect(text).toContain(h.quote.toLowerCase());
      const v = decide(toSignals(f));
      expect(v.level).toBe('fishy');
      expect(v.flags.some((s) => s.kind === 'known_bad_account')).toBe(true);
      expect(toEvidence(f, DEFAULT_RULES, v.patterns, Date.now()).media?.length).toBe(findings.media!.length);
    }
  });
});
