import { describe, expect, it } from 'vitest';
import { editTraces, parsePdfDate } from './pdf-traces';

describe('edit traces', () => {
  it('parses PDF dates', () => {
    expect(parsePdfDate("D:20261118093000+07'00'")?.toISOString()).toBe('2026-11-18T02:30:00.000Z');
  });

  it('flags an edit made days later in an online editor', () => {
    const items = editTraces({
      created: parsePdfDate('D:20261118093000Z'),
      modified: parsePdfDate('D:20261121080000Z'),
      producer: 'iLovePDF',
    });
    expect(items.map((i) => i.ok)).toEqual([false]);
    expect(items[0].detail).toContain('online PDF editor');
  });

  it('passes an untouched file', () => {
    expect(editTraces({ created: parsePdfDate('D:20261118093000Z'), modified: parsePdfDate('D:20261118093000Z') })[0].ok).toBe(true);
  });
});
