import { useCallback, useMemo } from 'react';
import { matchKnown } from '../lib/checks/known';
import { toEvidence, toSignals, type Findings } from '../lib/pipeline';
import { decide } from '../lib/rules/engine';
import { EMPTY, useCheckStore } from './analysis/store';
import { useCallChecks } from './analysis/useCallChecks';
import { useMediaChecks } from './analysis/useMediaChecks';
import { useMessageCheck } from './analysis/useMessageCheck';
import { useSiteCheck } from './analysis/useSiteCheck';

export type { WatchState } from './analysis/useCallChecks';

/**
 * Holds everything one check knows: the message, files, call and website checked → signals,
 * evidence and verdict. Each kind of check is its own hook (analysis/); they share one store.
 * With `?data=…` (development only) it opens on demo data; any new input switches to live.
 */
export function useAnalysis() {
  const store = useCheckStore();
  const { mode, setMode, findings, setFindings, candidates, setCandidates, known, rules, busy, error, setError } = store;

  const { checkText } = useMessageCheck(store);
  const { checkFile, checkVoiceClip, checkPagePicture, reportPicture } = useMediaChecks(store);
  const { checkVoice, checkFrame, checkLipSync, watch, startWatch, stopWatch } = useCallChecks(store, checkVoiceClip);
  const { checkSite, checkLink } = useSiteCheck(store);

  const clear = useCallback(() => {
    // The previews, frames and heat maps were object URLs: give their memory back.
    setFindings((f) => {
      for (const m of f.media ?? []) for (const url of [m.preview, m.forensics?.heatmap, ...(m.frames ?? [])]) if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
      return EMPTY;
    });
    setCandidates([]);
    setError(null);
    setMode('live');
  }, [setCandidates, setError, setFindings, setMode]);

  const full: Findings = useMemo(() => ({ ...findings, known: matchKnown(candidates, known.list) }), [findings, candidates, known.list]);

  const out = useMemo(() => {
    const signals = toSignals(full);
    const verdict = decide(signals, rules);
    return { signals, evidence: toEvidence(full, rules, verdict.patterns, known.updatedAt), verdict };
  }, [full, rules, known.updatedAt]);

  /** Did anything get checked yet? (live mode starts empty) */
  const hasInput = !!(findings.tactics || findings.media?.length || candidates.length);

  return {
    mode,
    ...out,
    hasInput,
    /** A pasted message is part of this check. */
    pasted: !!findings.pasted,
    rules,
    busy,
    error,
    setError,
    checkText,
    checkVoice,
    checkFrame,
    checkSite,
    checkLink,
    checkPagePicture,
    checkLipSync,
    reportPicture,
    watch,
    startWatch,
    stopWatch,
    checkFile,
    clear,
    /** Gemini did not answer on the last message, so only the keyword list read it. */
    readerFailed: !!findings.tactics?.geminiFailed,
  };
}

export type Analysis = ReturnType<typeof useAnalysis>;
