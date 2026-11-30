import type { Signal, SignalKind, Verdict } from '../types';

/**
 * Scam patterns, fetched from Remote Config (key: `scam_rules`) so new scam
 * types are blocked without a release. DEFAULT_PATTERNS is the offline fallback
 * and must match remoteconfig.template.json.
 */
export interface ScamPattern {
  name: string;
  /** All of these must be present for the pattern to match. */
  requires: SignalKind[];
  /** Plain-language signs, shown on the Known scams screen. */
  signs?: string[];
  /** What to do about it, in one line. */
  action?: string;
}

export interface RulesConfig {
  version: number;
  /** Signals that make a check fishy on their own. */
  alwaysFishy: SignalKind[];
  /** Weight per signal; a check is fishy when the sum reaches `threshold`. */
  weights: Partial<Record<SignalKind, number>>;
  threshold: number;
  patterns: ScamPattern[];
}

export const DEFAULT_RULES: RulesConfig = {
  version: 20,
  // A file that says it was made by AI, or names the AI tool, is fishy whatever else is true.
  // So is a face that breaks up when a hand passes in front of it.
  alwaysFishy: ['known_bad_account', 'known_bad_domain', 'unsafe_link', 'ai_label', 'ai_tool', 'liveness_failed'],
  weights: {
    // Per distinct tactic: one ("need it today") stays clear, three or more (urgent + secret + skip approval) is fishy.
    pressure_tactics: 1,
    // Measured on the UCI SMS Spam Collection: at least one lure in 41% of spam, 0.1% of legitimate
    // texts, so one is enough to call it fishy (docs/evaluation/messages.md).
    scam_lure: 3,
    risky_link: 3,
    young_domain: 1,
    // Gemini's signs: "likely AI" or "likely edited" has strength 3 and is fishy on its own;
    // "something odd" has strength 1 and needs another red flag.
    picture_signs: 1,
    voice_signs: 1,
    video_signs: 1,
    document_signs: 1,
    // The laptop's own measurements: hints that add to other signs.
    tamper_trace: 2,
    video_frozen: 2,
    voice_artifacts: 1,
    site_signs: 1,
    lookalike_site: 3,
    site_risk: 2,
    qr_risky: 3,
    lipsync_off: 1,
    reported_before: 3,
    // Editing software is normal for photos, so it only adds to other signs.
    edited_with: 1,
  },
  threshold: 3,
  patterns: [
    {
      name: 'Scam text',
      requires: ['scam_lure'],
      signs: ['It asks for a code, a fee, a prize claim, gift cards or crypto, or a text to a short number'],
      action: 'Don’t reply, click or pay. Check with the company or person another way you trust.',
    },
    {
      name: 'Scam link in a message',
      requires: ['risky_link'],
      signs: ['A link in it imitates a brand, uses a risky ending, or hides where it goes'],
      action: 'Don’t open it. Go to the company’s site by typing its address yourself.',
    },
    { name: 'Pressure scam: urgent and secret', requires: ['pressure_tactics'] },
    // What kind of scam the media points to. Names repeat where different evidence means the same scam.
    {
      name: 'Deepfake on a video call, with pressure',
      requires: ['video_signs', 'pressure_tactics'],
      signs: ['Someone you know asks, on video, for something urgent and secret', 'The face shows deepfake signs across frames'],
      action: 'Don’t act on what they asked. Check with them another way you trust.',
    },
    {
      name: 'Deepfake video',
      requires: ['video_signs'],
      signs: ['The face changes in ways a real face doesn’t, from frame to frame'],
      action: 'Don’t take it as proof. Check with the person another way you trust; on a live call, ask them to pass a hand slowly across their face.',
    },
    {
      name: 'Real-time face swap',
      requires: ['liveness_failed'],
      signs: ['The face broke up when a hand passed in front of it'],
      action: 'Don’t act on anything they asked. Check with them another way you trust.',
    },
    {
      name: 'Fake camera feed',
      requires: ['video_frozen'],
      signs: ['The video didn’t move at all for seconds: possibly a still picture played as a camera'],
      action: 'Ask them to wave or turn their head, then check the video again.',
    },
    {
      name: 'Cloned voice, with pressure',
      requires: ['voice_signs', 'pressure_tactics'],
      signs: ['A familiar voice asks for something urgent', 'The voice shows signs of being generated'],
      action: 'Don’t act on it. Check with them another way you trust.',
    },
    {
      name: 'Cloned voice',
      requires: ['voice_signs'],
      signs: ['The voice shows signs of being generated or cut together'],
      action: 'Don’t act on it yet. Ask something only the real person would know, or check with them another way you trust.',
    },
    {
      name: 'Fake website copying a supplier',
      requires: ['lookalike_site'],
      signs: ['The address is a near-copy of a known supplier’s'],
      action: 'Close it. Type the real address yourself, or check with the company another way you trust.',
    },
    {
      name: 'Phishing or fake website',
      requires: ['site_signs'],
      signs: ['The page shows signs of a scam or of copying a real company'],
      action: 'Don’t log in, pay or type anything here. Go to the company’s site by typing its address yourself.',
    },
    {
      name: 'Phishing or fake website',
      requires: ['site_risk'],
      signs: ['The address or the page has tricks scam sites use'],
      action: 'Don’t log in, pay or type anything here. Go to the company’s site by typing its address yourself.',
    },
    {
      name: 'QR code scam (quishing)',
      requires: ['qr_risky'],
      signs: ['A QR code leads to a risky address, or a payment QR code was edited'],
      action: 'Don’t scan it or pay with it. Pay only to details you already know are theirs.',
    },
    {
      name: 'A known scam picture',
      requires: ['reported_before'],
      signs: ['The same picture was reported as a scam by other FISHY users'],
      action: 'Treat it as fake. Check with the sender another way you trust.',
    },
    {
      name: 'Forged document',
      requires: ['document_signs'],
      signs: ['The page shows signs of AI or editing'],
      action: 'Ask the sender for the original, and confirm it with them by phone.',
    },
    {
      name: 'AI-made picture',
      requires: ['ai_label'],
      signs: ['The file itself says it was made by AI'],
      action: 'Don’t accept it as proof. Ask for the original from its source.',
    },
    {
      name: 'AI-made picture',
      requires: ['ai_tool'],
      signs: ['An AI image generator is named in the file'],
      action: 'Don’t accept it as proof. Ask for the original from its source.',
    },
    {
      name: 'Edited picture',
      requires: ['tamper_trace'],
      signs: ['The file shows traces of editing after it was taken'],
      action: 'Don’t take it as proof. Ask the sender for the original, or check with the person another way.',
    },
    {
      name: 'AI-made or edited picture',
      requires: ['picture_signs'],
      signs: ['The picture shows signs of AI or editing'],
      action: 'Don’t take it as proof. Ask the sender for the original, or check with the person another way.',
    },
  ],
};

/** Display order: hard evidence first, the weakest supporting signs last. */
const ORDER: SignalKind[] = [
  'pressure_tactics',
  'scam_lure',
  'risky_link',
  'known_bad_account',
  'known_bad_domain',
  'unsafe_link',
  'young_domain',
  'ai_label',
  'ai_tool',
  'edited_with',
  'picture_signs',
  'voice_signs',
  'liveness_failed',
  'video_signs',
  'video_frozen',
  'document_signs',
  'tamper_trace',
  'voice_artifacts',
  'lookalike_site',
  'site_signs',
  'site_risk',
  'qr_risky',
  'reported_before',
  'lipsync_off',
];

/** The signals that come from checking a picture, document, voice or video. */
const MEDIA_KINDS = new Set<SignalKind>(['ai_label', 'ai_tool', 'edited_with', 'picture_signs', 'voice_signs', 'video_signs', 'document_signs', 'tamper_trace', 'video_frozen', 'voice_artifacts', 'liveness_failed', 'site_signs', 'lookalike_site', 'site_risk', 'qr_risky', 'lipsync_off', 'reported_before']);
/** Between two equally specific scams, the one the media points to comes first (0) — FISHY's focus. */
const mediaFirst = (p: ScamPattern) => (p.requires.some((k) => MEDIA_KINDS.has(k)) ? 0 : 1);

/**
 * Deterministic verdict: the same signals always give the same verdict (R2).
 * No model output decides the verdict; Gemini only produces signals and explanations.
 */
export function decide(signals: Signal[], rules: RulesConfig = DEFAULT_RULES): Verdict {
  const kinds = new Set(signals.map((s) => s.kind));
  const strength = (k: SignalKind) => Math.max(1, ...signals.filter((s) => s.kind === k).map((s) => s.strength ?? 1));
  const score = [...kinds].reduce((sum, k) => sum + (rules.weights[k] ?? 0) * strength(k), 0);
  const hard = rules.alwaysFishy.some((k) => kinds.has(k));
  const level = hard || score >= rules.threshold ? 'fishy' : 'clear';

  const flags = [...signals].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  // The most specific scam first (more required signals); each name once.
  const patterns = [...new Set(
    rules.patterns
      .filter((p) => p.requires.every((k) => kinds.has(k)))
      .sort((a, b) => b.requires.length - a.requires.length || mediaFirst(a) - mediaFirst(b))
      .map((p) => p.name),
  )];

  return { level, flags, patterns };
}

/**
 * Rules from Remote Config on top of the built-in ones. A deployed config adds to and adjusts the
 * built-in rules; it never silently drops a signal the extension knows about (an older config
 * without the media signals must not switch them off).
 */
export function mergeRules(remote: Partial<RulesConfig>, base: RulesConfig = DEFAULT_RULES): RulesConfig {
  // A config is data from outside the extension: anything malformed is left out, never trusted.
  const r = (remote && typeof remote === 'object' ? remote : {}) as Record<string, unknown>;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length < 80) : []);
  const patterns = (Array.isArray(r.patterns) ? r.patterns : [])
    .filter((p): p is ScamPattern => !!p && typeof p.name === 'string' && p.name.length < 120 && strings(p.requires).length > 0)
    .map((p) => ({ name: p.name, requires: strings(p.requires) as SignalKind[], signs: strings(p.signs).slice(0, 6), ...(typeof p.action === 'string' ? { action: p.action.slice(0, 200) } : {}) }));
  const weights = Object.fromEntries(
    Object.entries(r.weights && typeof r.weights === 'object' ? (r.weights as Record<string, unknown>) : {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10),
  ) as Partial<Record<SignalKind, number>>;
  const remoteNames = new Set(patterns.map((p) => p.name));
  const number = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback);
  return {
    version: number(r.version, base.version),
    alwaysFishy: [...new Set([...base.alwaysFishy, ...(strings(r.alwaysFishy) as SignalKind[])])],
    weights: { ...base.weights, ...weights },
    threshold: number(r.threshold, base.threshold),
    patterns: [...patterns, ...base.patterns.filter((p) => !remoteNames.has(p.name))],
  };
}

/** The scam pattern behind a name, for its signs and what to do. */
export function patternInfo(name: string, rules: RulesConfig = DEFAULT_RULES): ScamPattern | undefined {
  return rules.patterns.find((p) => p.name === name);
}
