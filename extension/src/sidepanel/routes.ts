import type { SignalKind } from '../lib/types';

export type Screen = 'verdict' | 'tactics' | 'media' | 'known' | 'directory' | 'paste' | 'settings';

/** Which evidence screen a red flag opens, or null when it has none of its own. */
export function screenFor(kind: SignalKind): Screen | null {
  switch (kind) {
    case 'pressure_tactics':
      return 'tactics';
    case 'young_domain':
    case 'unsafe_link':
      return null;
    case 'ai_label':
    case 'ai_tool':
    case 'edited_with':
    case 'picture_signs':
    case 'voice_signs':
      return 'media';
    default:
      return 'known';
  }
}
