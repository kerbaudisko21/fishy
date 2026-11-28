// Synthetic demo data that would live in Firestore: the supplier list and the shared list of
// confirmed scam details. The seed script (Node) loads them, so this file imports types only.
// Every name, address and number is made up. The demo check itself is in checks.ts.
import type { KnownBadEntry, Supplier } from '../lib/types';

/** The suppliers the website check's look-alike test and the QR code's name check compare against. */
export const DEMO_SUPPLIERS: Supplier[] = [
  { id: 'sinar', name: 'PT Sinar Logistik', domain: 'sinarlogistik.co.id' },
  { id: 'mitra', name: 'PT Mitra Kemas', domain: 'mitrakemas.id' },
];

/** The shared list of confirmed scam details (Firestore `knownBad`), as a demo. */
export const DEMO_KNOWN_BAD: KnownBadEntry[] = [
  {
    kind: 'account',
    value: '9032',
    display: 'Bank Teluk •••• 9032',
    count: 2,
    events: [
      { date: '14 Nov', what: 'Fake parcel fee by chat · another FISHY user' },
      { date: '3 Nov', what: 'Doctored receipt by email · another FISHY user' },
    ],
  },
  { kind: 'domain', value: 'sinar-logistik.co', display: 'sinar-logistik.co', count: 1 },
];
