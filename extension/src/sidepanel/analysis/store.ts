import { useCallback, useEffect, useState } from 'react';
import { demoData, requestedDataSet } from '../../demo/dataset';
import type { HybridResult } from '../../lib/ai/media';
import { loadStats, recordAnswer, type StatKind } from '../../lib/ai/stats';
import { geminiError, NO_GEMINI } from '../../lib/check-words';
import type { Candidate } from '../../lib/checks/known';
import { IN_EXTENSION } from '../../lib/config';
import { loadKnownBad, loadRules, loadSuppliers } from '../../lib/data';
import type { Findings } from '../../lib/pipeline';
import { DEFAULT_RULES, type RulesConfig } from '../../lib/rules/engine';
import type { KnownBadEntry, MediaCheck, Supplier } from '../../lib/types';

export const EMPTY: Findings = { known: [] };

/** The check the panel opens on: always nothing, except with `?data=…` in a development build. */
const startCheck = () => {
  const set = requestedDataSet();
  return set ? demoData(set).check : undefined;
};

/**
 * The state every check shares: what was found so far, the busy and error lines, and the lists
 * the checks compare against (suppliers, known scam details, scam rules). Each check hook gets
 * this store and adds its findings to it.
 */
export function useCheckStore() {
  // FISHY always starts empty: the person checks something of their own.
  const [start] = useState(startCheck);
  const [mode, setMode] = useState<'demo' | 'live'>(start ? 'demo' : 'live');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [known, setKnown] = useState<{ list: KnownBadEntry[]; updatedAt: number }>({ list: [], updatedAt: 0 });
  const [rules, setRules] = useState<RulesConfig>(DEFAULT_RULES);
  const [findings, setFindings] = useState<Findings>(start ? { ...start.findings, known: [] } : EMPTY);
  const [candidates, setCandidates] = useState<Candidate[]>(start?.candidates ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadSuppliers()
      .then((list) => {
        setSuppliers(list);
        // For the automatic website warnings: supplier names and domains only, kept on this laptop.
        if (IN_EXTENSION) void chrome.storage.local.set({ fishySuppliers: list.map((s) => ({ name: s.name, domain: s.domain })) });
      })
      // Suppliers only sharpen the look-alike checks: without them every check still runs.
      .catch((e) => console.warn('[FISHY] supplier list unavailable', e));
    loadKnownBad().then(setKnown).catch((e) => console.warn('[FISHY] known list', e));
    loadRules().then(setRules);
    void loadStats();
  }, []);

  const goLive = useCallback(() => setMode('live'), []);
  const addCandidates = useCallback((c: Candidate[]) => setCandidates((prev) => [...prev, ...c]), []);

  const putMedia = useCallback((item: MediaCheck) => setFindings((f) => ({ ...f, media: [...(f.media ?? []).filter((m) => m.id !== item.id), item] })), []);
  const patchMedia = useCallback(
    (id: string, patch: Partial<MediaCheck>) => setFindings((f) => ({ ...f, media: (f.media ?? []).map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    [],
  );

  /** Gemini's reading fills in the card once it arrives; a failure is said on the card, not hidden. */
  const askGemini = useCallback(
    async (id: string, run: () => Promise<HybridResult | null>, kind?: StatKind) => {
      try {
        const started = performance.now();
        const result = await run();
        if (result && kind) recordAnswer(kind, { source: result.final.source, ms: performance.now() - started, firstLook: result.firstLook, final: result.final });
        patchMedia(id, result ? { gemini: result.final, firstLook: result.firstLook, escalation: result.escalation } : { gemini: null, note: NO_GEMINI });
      } catch (e) {
        console.warn('[FISHY] Gemini media check failed', e);
        patchMedia(id, { gemini: null, note: geminiError(e) });
      }
    },
    [patchMedia],
  );

  return { mode, setMode, suppliers, known, rules, findings, setFindings, candidates, setCandidates, addCandidates, busy, setBusy, error, setError, goLive, putMedia, patchMedia, askGemini };
}

export type CheckStore = ReturnType<typeof useCheckStore>;
