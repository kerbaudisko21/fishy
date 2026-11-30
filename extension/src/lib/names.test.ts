import { describe, expect, it } from 'vitest';
import { plural } from './names';

describe('names', () => {
  it('counts with separators and the right plural', () => {
    expect(plural(1, 'confirmed scam')).toBe('1 confirmed scam');
    expect(plural(1284, 'confirmed scam')).toBe('1,284 confirmed scams');
  });
});
