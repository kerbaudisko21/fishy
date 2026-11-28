// Works out what the seed script writes to Firestore. No database in here, so it can be tested.
//
// The suppliers and the known-bad list come from extension/src/demo/fixtures.ts. Suppliers
// (name and domain) feed the website check's look-alike test and the QR code's name check.

import type { KnownBadEntry, Supplier } from '../extension/src/lib/types.ts';

export interface SeedInput {
  suppliers: readonly Supplier[];
  knownBad: readonly KnownBadEntry[];
}

export interface SeedOutput {
  /** Readable by the panel: the suppliers' names and real domains, nothing else. */
  directoryPublic: Record<string, { type: 'supplier' } & Omit<Supplier, 'id'>>;
  /** Document ID to entry. */
  knownBad: Record<string, KnownBadEntry>;
}

export function buildSeed({ suppliers, knownBad }: SeedInput): SeedOutput {
  const output: SeedOutput = { directoryPublic: {}, knownBad: {} };
  for (const { id, name, domain } of suppliers) output.directoryPublic[id] = { type: 'supplier', name, domain };
  for (const entry of knownBad) output.knownBad[`${entry.kind}:${entry.value}`] = { ...entry };
  return output;
}
