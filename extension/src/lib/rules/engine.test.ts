import { describe, expect, it } from 'vitest';
import { decide, DEFAULT_RULES, mergeRules, type RulesConfig } from './engine';
import { mediaSignals } from '../pipeline';
import type { MediaCheck, Signal } from '../types';

// A neutral case: a pressuring message with a link to a known scam domain, and a picture Gemini doubts.
const SIGNALS: Signal[] = [
  { kind: 'pressure_tactics', step: 'read', source: 'on_device', title: 'Pressure in the request', detail: 'Urgency and secrecy in the text.', strength: 2 },
  { kind: 'known_bad_domain', step: 'match', source: 'on_device', title: 'Known scam domain', detail: 'sinar-logistik.co is in 1 confirmed scam.', seenCount: 1 },
  { kind: 'picture_signs', step: 'check', source: 'cloud', title: 'Signs the picture was edited', detail: 'The total is in another font (bottom right). A sign, not proof.', strength: 3 },
];

describe('decide', () => {
  it('flags a pressuring message with a known scam link and a doubted picture as fishy, with every flag', () => {
    const v = decide(SIGNALS);
    expect(v.level).toBe('fishy');
    expect(v.flags).toHaveLength(3);
    expect(v.patterns).toContain('Pressure scam: urgent and secret');
  });

  it('gives the same verdict for the same signals in any order (R2)', () => {
    const a = decide(SIGNALS);
    const b = decide([...SIGNALS].reverse());
    expect(b).toEqual(a);
  });

  it('treats a known scam account as fishy on its own', () => {
    const only: Signal[] = [{ kind: 'known_bad_account', step: 'match', source: 'on_device', title: 'Known scam account', detail: '', seenCount: 1 }];
    expect(decide(only).level).toBe('fishy');
  });

  it('does not call a check fishy on one weak sign alone', () => {
    const only: Signal[] = [{ kind: 'voice_artifacts', step: 'check', source: 'on_device', title: 'Odd measurements in the voice', detail: '', strength: 1 }];
    expect(decide(only).level).toBe('clear');
  });

  it('weighs pressure by the number of distinct tactics', () => {
    const pressure = (strength: number): Signal[] => [
      { kind: 'pressure_tactics', step: 'read', source: 'on_device', title: '', detail: '', strength },
    ];
    expect(decide(pressure(1)).level).toBe('clear');
    expect(decide(pressure(3)).level).toBe('fishy');
  });

  it('never tells anyone to rely on details "on record"', () => {
    for (const p of DEFAULT_RULES.patterns) expect(`${p.action ?? ''} ${(p.signs ?? []).join(' ')}`).not.toMatch(/on record/);
  });

  describe('pictures, documents and voices', () => {
    const item = (over: Partial<MediaCheck>): MediaCheck => ({ id: 'x', kind: 'picture', name: 'receipt.jpg', at: '10:00', checks: [], ...over });
    const gemini = (assessment: NonNullable<MediaCheck['gemini']>['assessment'], signs = [{ sign: 'The total is in another font', where: 'bottom right' }]) =>
      ({ assessment, signs, source: 'on_device', model: 'gemini-nano' }) as const;

    it('a file labelled as made by AI is fishy on its own', () => {
      expect(decide(mediaSignals([item({ facts: { aiLabel: 'Content Credentials say it was made by AI' } })])).level).toBe('fishy');
    });

    it('Gemini seeing signs of AI or editing is fishy on its own', () => {
      expect(decide(mediaSignals([item({ gemini: gemini('likely_edited') })])).level).toBe('fishy');
      expect(decide(mediaSignals([item({ kind: 'voice', gemini: gemini('likely_ai') })])).flags[0].title).toBe('Signs of a cloned voice');
    });

    it('"hard to tell" needs another red flag, and "no clear signs" adds none', () => {
      expect(decide(mediaSignals([item({ gemini: gemini('unclear') })])).level).toBe('clear');
      expect(mediaSignals([item({ gemini: gemini('no_clear_signs', []) })])).toEqual([]);
    });

    it('editing software alone is not fishy: photos are edited every day', () => {
      expect(decide(mediaSignals([item({ facts: { editedWith: 'a photo editor' } })])).level).toBe('clear');
    });
  });
});

describe('what kind of scam (media)', () => {
  const sig = (kind: Signal['kind'], strength?: number): Signal => ({ kind, step: 'check', source: 'on_device', title: kind, detail: '', strength });
  it('names the most specific scam first, each name once', () => {
    const v = decide([sig('video_signs', 3), sig('pressure_tactics', 3)]);
    expect(v.patterns[0]).toBe('Deepfake on a video call, with pressure');
    expect(v.patterns).toContain('Deepfake video');
    expect(new Set(v.patterns).size).toBe(v.patterns.length);
    expect(decide([sig('ai_label'), sig('ai_tool')]).patterns).toEqual(['AI-made picture']);
  });
  it('a face that breaks up behind a hand is fishy on its own', () => {
    const v = decide([sig('liveness_failed', 3)]);
    expect(v.level).toBe('fishy');
    expect(v.patterns).toEqual(['Real-time face swap']);
  });
  it('a pixel hint alone is not enough; with Gemini’s signs it is', () => {
    expect(decide([sig('tamper_trace', 1)]).level).toBe('clear');
    expect(decide([sig('tamper_trace', 1), sig('picture_signs', 1)]).level).toBe('fishy');
  });
  it('every pattern says what to do or what it looks like', () => {
    for (const p of DEFAULT_RULES.patterns.filter((p) => p.requires.some((k) => k.includes('video') || k.includes('voice') || k.includes('liveness')))) {
      expect(p.action ?? p.signs).toBeTruthy();
    }
  });
});

describe('Remote Config on top of the built-in rules', () => {
  it('an older deployed config keeps the media signals switched on', () => {
    // Signals the extension no longer knows (from the old payment checks) are carried but never match.
    const old = { version: 14, alwaysFishy: ['bank_account_changed'], weights: { pressure_tactics: 2 }, threshold: 3, patterns: [{ name: 'Vendor bank change', requires: ['bank_account_changed'] }] } as unknown as Partial<RulesConfig>;
    const r = mergeRules(old);
    expect(r.version).toBe(14);
    expect(r.weights.pressure_tactics).toBe(2);
    expect(r.weights.video_signs).toBe(1);
    expect(r.alwaysFishy).toContain('ai_label');
    expect(r.patterns.filter((p) => p.name === 'Vendor bank change')).toHaveLength(1);
    expect(r.patterns.map((p) => p.name)).toContain('Cloned voice');
    expect(decide([{ kind: 'pressure_tactics', step: 'read', source: 'on_device', title: '', detail: '', strength: 1 }], r).patterns).not.toContain('Vendor bank change');
  });
});

describe('scam types fit any picture, video or voice: FISHY is general, not about payments', () => {
  const sig = (kind: Signal['kind'], strength?: number): Signal => ({ kind, step: 'check', source: 'on_device', title: kind, detail: '', strength });
  const MONEY = /\b(bank|payments?|receipts?|invoices?|money|transfer|paid)\b/i;

  it('no scam type talks about banks or payments, except a payment QR code', () => {
    for (const p of DEFAULT_RULES.patterns.filter((p) => !p.requires.includes('qr_risky'))) {
      expect(`${p.name} ${(p.signs ?? []).join(' ')} ${p.action ?? ''}`, p.name).not.toMatch(MONEY);
    }
  });

  it('a picture of a person with signs of AI or editing gets general advice', () => {
    for (const kinds of [['picture_signs'], ['tamper_trace'], ['picture_signs', 'tamper_trace'], ['ai_tool'], ['ai_label']] as Signal['kind'][][]) {
      const d = decide(kinds.map((k) => sig(k)));
      expect(d.patterns.length, kinds.join('+')).toBeGreaterThan(0);
      for (const name of d.patterns) {
        const p = DEFAULT_RULES.patterns.find((x) => x.name === name)!;
        expect(`${name} ${p.action ?? ''}`).not.toMatch(MONEY);
      }
    }
  });

  it('a clean picture gets no scam type at all', () => {
    expect(decide([]).patterns).toEqual([]);
    expect(decide([sig('edited_with')]).patterns).toEqual([]);
  });

  it('a video gets advice for a live call and for a recorded video', () => {
    const p = DEFAULT_RULES.patterns.find((x) => x.name === 'Deepfake video')!;
    expect(p.action).toMatch(/call/i);
    expect(p.action).toMatch(/proof/i);
  });
});

describe('advice is general: check another way you trust, not "call them back"', () => {
  it('no scam type tells people to hang up or call back on a number', () => {
    for (const p of DEFAULT_RULES.patterns) {
      expect(`${p.action ?? ''}`, p.name).not.toMatch(/call (them )?back|hang up|leave the call|number you already have|phone them/i);
    }
  });
});
