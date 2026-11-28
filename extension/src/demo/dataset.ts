// Which demo data the panel runs on. Always the normal demo in a release build; in development
// (or a build made with VITE_DATA_TOGGLE=true for design checks) `?data=demo|worst|one|empty` in the
// panel's URL opens the panel on that data's result, at this one boundary, so the screens are
// tested exactly as they are: the data goes through the same pipeline and rules as a real check.
import { candidatesFromText, type Candidate } from '../lib/checks/known';
import type { Findings } from '../lib/pipeline';
import type { KnownBadEntry, Supplier } from '../lib/types';
import { DEMO_FINDINGS, DEMO_MESSAGE } from './checks';
import { DEMO_KNOWN_BAD, DEMO_SUPPLIERS } from './fixtures';
import { ONE_FINDINGS, ONE_KNOWN_BAD, ONE_MESSAGE, ONE_SUPPLIERS, WORST_FINDINGS, WORST_KNOWN_BAD, WORST_MESSAGE, WORST_SUPPLIERS } from './worst';

export const DATASETS = ['demo', 'worst', 'one', 'empty'] as const;
export type DataSet = (typeof DATASETS)[number];

/** True only where the switch may appear: never in a release build. */
export const DATA_TOGGLE = import.meta.env.DEV || import.meta.env.VITE_DATA_TOGGLE === 'true';

export function currentDataSet(): DataSet {
  if (!DATA_TOGGLE || typeof location === 'undefined') return 'demo';
  const asked = new URLSearchParams(location.search).get('data');
  return (DATASETS as readonly string[]).includes(asked ?? '') ? (asked as DataSet) : 'demo';
}

/** The data set asked for in the URL (development only), or null: then the panel starts empty, as it always does. */
export function requestedDataSet(): DataSet | null {
  if (!DATA_TOGGLE || typeof location === 'undefined' || !new URLSearchParams(location.search).has('data')) return null;
  return currentDataSet();
}

export interface DemoData {
  /** A check to open on: the message and files, and the details in the message. Undefined: nothing checked. */
  check?: { findings: Omit<Findings, 'known'>; candidates: Candidate[] };
  /** Suppliers for the look-alike tests, and the known-scam list, used without a Firebase config. */
  suppliers: Supplier[];
  knownBad: KnownBadEntry[];
}

export function demoData(set: DataSet = currentDataSet()): DemoData {
  switch (set) {
    case 'worst':
      return { check: { findings: WORST_FINDINGS, candidates: candidatesFromText(WORST_MESSAGE) }, suppliers: WORST_SUPPLIERS, knownBad: WORST_KNOWN_BAD };
    case 'one':
      return { check: { findings: ONE_FINDINGS, candidates: candidatesFromText(ONE_MESSAGE) }, suppliers: ONE_SUPPLIERS, knownBad: ONE_KNOWN_BAD };
    case 'empty':
      return { suppliers: [], knownBad: [] };
    default:
      return { check: { findings: DEMO_FINDINGS, candidates: candidatesFromText(DEMO_MESSAGE) }, suppliers: DEMO_SUPPLIERS, knownBad: DEMO_KNOWN_BAD };
  }
}
