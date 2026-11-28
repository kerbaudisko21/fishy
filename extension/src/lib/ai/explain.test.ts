import { describe, expect, it } from 'vitest';
import type { Signal, Verdict } from '../types';
import { explainPrompt, explainVerdict, templateExplanation } from './explain';

const flag = (title: string, detail: string): Signal => ({ kind: 'pressure_tactics', step: 'read', source: 'on_device', title, detail });

const fishy: Verdict = {
  level: 'fishy',
  flags: [
    flag('Known scam account', 'Bank Teluk 1234567890 is in 2 confirmed scams'),
    flag('Pressure in the request', 'Urgency and secrecy'),
    flag('Signs the picture was edited', 'The total is in another font'),
    flag('Copies a supplier’s address', 'sinar-abadi.co vs sinarabadi.co.id'),
  ],
  patterns: ['Pressure scam: urgent and secret'],
};

describe('explainPrompt', () => {
  it('carries the flags and the pattern', () => {
    const p = explainPrompt(fishy);
    expect(p).toContain('- Known scam account:');
    expect(p).toContain('Pressure scam: urgent and secret');
  });

  it('never carries a full account number', () => {
    expect(explainPrompt(fishy)).not.toContain('1234567890');
  });
});

describe('templateExplanation', () => {
  it('names the top three flags and counts the rest', () => {
    const t = templateExplanation(fishy);
    expect(t).toContain('4 red flags: known scam account, pressure in the request and signs the picture was edited, plus 1 more.');
    expect(t).toContain('check with them another way');
  });

  it('still advises checking another way when nothing was found', () => {
    expect(templateExplanation({ ...fishy, level: 'clear', flags: [], patterns: [] })).toContain('check with the person another way');
  });
});

describe('explainVerdict', () => {
  it('uses the labelled template without a Firebase config', async () => {
    const r = await explainVerdict(fishy);
    expect(r.model).toBe('template');
    expect(r.text).toBe(templateExplanation(fishy));
  });
});

describe('parseMedia', () => {
  it('drops a "sign" that says there is no sign, so a clean result stays clean', async () => {
    const { parseMedia } = await import('./prompts');
    const r = parseMedia(JSON.stringify({ assessment: 'no_clear_signs', signs: [{ sign: 'No visible signs of AI or edits', where: 'Overall image' }] }));
    expect(r).toEqual({ assessment: 'no_clear_signs', signs: [], confidence: 'medium' });
    expect(parseMedia(JSON.stringify({ assessment: 'unclear', signs: [{ sign: 'The face appears natural', where: '' }, { sign: 'Warped fingers', where: 'left hand' }] })).signs).toEqual([
      { sign: 'Warped fingers', where: 'left hand' },
    ]);
  });
});

