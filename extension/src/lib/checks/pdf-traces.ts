import type { CheckItem } from '../types';

/** PDF date "D:20261118093000+07'00'" → Date */
export function parsePdfDate(s?: string): Date | undefined {
  const m = s && /D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+-])?(\d{2})?'?(\d{2})?/.exec(s);
  if (!m) return undefined;
  const [, y, mo = '01', d = '01', h = '00', mi = '00', se = '00', tz, th = '00', tm = '00'] = m;
  const offset = !tz || tz === 'Z' ? 'Z' : `${tz}${th}:${tm}`;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${se}${offset}`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const EDITORS = /ilovepdf|smallpdf|sejda|pdfescape|pdf24|pdffiller|dochub|online|foxit phantom|pdf-xchange editor/i;

/** What a PDF says about itself: when it was made and changed, and what saved it. */
export interface PdfFacts {
  created?: Date;
  modified?: Date;
  producer?: string;
}

const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Edit traces: changed well after it was made, or saved by an online PDF editor. */
export function editTraces(f: PdfFacts): CheckItem[] {
  const edited = f.created && f.modified && f.modified.getTime() - f.created.getTime() > 60 * 60 * 1000;
  const online = !!f.producer && EDITORS.test(f.producer);
  if (edited || online) {
    const when = edited ? `Created ${day(f.created!)} · edited ${day(f.modified!)}` : 'Saved';
    return [{ ok: false, title: 'Changed after it was made', detail: `${when}${online ? ' in an online PDF editor' : ''}` }];
  }
  return [{ ok: true, title: 'No later edits found', detail: f.created ? `Created ${day(f.created)}, not changed since` : 'No edit dates in the file' }];
}
