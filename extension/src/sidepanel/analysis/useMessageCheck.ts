import { useCallback } from 'react';
import { READER_FELL_BACK } from '../../lib/ai/fallback';
import { readTactics } from '../../lib/ai/tactics';
import { clock } from '../../lib/check-utils';
import { candidatesFromText } from '../../lib/checks/known';
import { luresIn } from '../../lib/checks/lures';
import type { TranscriptLine } from '../../lib/pipeline';
import type { CheckStore } from './store';

/** "A message": its pressure tactics (Gemini, or the keyword list) and the details in it that match known scams. */
export function useMessageCheck(store: CheckStore) {
  const { goLive, setError, setBusy, setFindings, addCandidates, suppliers } = store;

  /** Step 1 · Read. */
  const read = useCallback(
    async (text: string, lines: TranscriptLine[]) => {
      setBusy('Reading for pressure…');
      setError(null);
      try {
        const res = await readTactics(text);
        setFindings((f) => ({ ...f, pasted: true, tactics: { ...res, lines } }));
        // The keyword list read it instead: say so in plain words, and never show it as Gemini's.
        if (res.geminiFailed) setError(READER_FELL_BACK);
      } catch (e) {
        console.warn('[FISHY] reading the message failed', e);
        setError('FISHY couldn’t read this message. Check it again in a moment.');
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  /** A message the person pasted (or sent from a right-click): its pressure tactics and known scam details. */
  const checkText = useCallback(
    (text: string) => {
      goLive();
      // What it asks for and what its links look like: on this laptop, at once.
      const lures = luresIn(text, suppliers);
      setFindings((f) => ({ ...f, pasted: true, lures }));
      addCandidates(candidatesFromText(text));
      const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      return read(text, lines.map((t) => ({ speaker: 'Pasted', at: clock(), text: t })));
    },
    [addCandidates, goLive, read, suppliers],
  );

  return { checkText };
}
