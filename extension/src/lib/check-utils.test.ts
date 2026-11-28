import { describe, expect, it } from 'vitest';
import { captureError, geminiError } from './check-words';
import { loudness, within } from './check-utils';

describe('check helpers', () => {
  it('turns Chrome capture errors into steps a person can take', () => {
    expect(captureError('website', new Error('Cannot access a chrome:// URL'))).toMatch(/Chrome’s own pages/);
    expect(captureError('voice', new Error('Extension has not been invoked for the current page'))).toMatch(/click the FISHY icon/);
  });

  it('turns Gemini errors into steps a person can take', () => {
    expect(geminiError(new Error('429 RESOURCE_EXHAUSTED'))).toMatch(/busy or out of free quota/);
    expect(geminiError(new Error('boom'))).toBe('Gemini could not read it: boom');
  });

  it('gives 40 loudness bars scaled to the loudest', () => {
    const bars = loudness(Float32Array.from({ length: 4000 }, (_, i) => (i < 2000 ? 0.1 : 0.4)));
    expect(bars).toHaveLength(40);
    expect(Math.max(...bars)).toBeCloseTo(1);
    expect(bars[0]).toBeCloseTo(0.25);
  });

  it('gives up on a slow lookup instead of holding the check', async () => {
    expect(await within(new Promise(() => {}), 10)).toBeNull();
    expect(await within(Promise.resolve(3), 10)).toBe(3);
  });
});
