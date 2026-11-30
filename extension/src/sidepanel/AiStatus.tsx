import { useEffect, useState } from 'react';
import { NANO_IMAGE, NANO_TEXT } from '../lib/ai/prompts';
import { nanoStatus, prepareNano, type NanoStatus } from '../lib/ai/tactics';
import { FIREBASE_READY } from '../lib/config';

/*
 * Where the AI runs right now, always in view: Gemini Nano on this laptop, the cloud, or neither.
 * It checks the picture-capable model (what FISHY needs), and whether the laptop is online.
 */

export interface AiState {
  nano: NanoStatus;
  /** Text-only Nano (messages): some Chromes have it without picture input. */
  nanoText?: NanoStatus;
  online: boolean;
  cloud: boolean;
}

export function useAiStatus(): AiState {
  const [nano, setNano] = useState<NanoStatus>('unavailable');
  const [nanoText, setNanoText] = useState<NanoStatus>('unavailable');
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    let alive = true;
    const check = () => {
      void nanoStatus(NANO_IMAGE).then((s) => alive && setNano(s));
      void nanoStatus(NANO_TEXT).then((s) => alive && setNanoText(s));
    };
    check();
    const timer = window.setInterval(check, 30_000);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return { nano, nanoText, online, cloud: FIREBASE_READY };
}

/** The words and colour for a state. Pure, so it can be tested. */
export function aiLabel({ nano, nanoText, online, cloud }: AiState): { text: string; tone: 'device' | 'cloud' | 'none' | 'wait'; title: string } {
  const ready = nano === 'available';
  const cloudOk = cloud && online;
  if (ready && !online) return { text: 'Offline · Gemini Nano', tone: 'device', title: 'No internet: Gemini Nano checks pictures, video and websites on this laptop. Voice and second opinions need the cloud.' };
  if (ready) return { text: cloudOk ? 'Gemini Nano + cloud' : 'Gemini Nano', tone: 'device', title: 'Gemini Nano runs on this laptop first; the cloud is asked only when it isn’t sure, and for voice.' };
  if (nano === 'downloading' || nano === 'downloadable') return { text: cloudOk ? 'Nano getting ready · cloud' : 'Nano getting ready', tone: 'wait', title: 'Chrome is preparing Gemini Nano. Until then, Gemini in the cloud answers.' };
  // Nano without picture input: messages stay on the laptop, pictures go to the cloud.
  if (nanoText === 'available') return { text: cloudOk ? 'Gemini Nano (text) + cloud' : 'Gemini Nano (text)', tone: 'device', title: 'Gemini Nano reads messages on this laptop. This Chrome’s Nano doesn’t take pictures yet, so pictures and video frames go to Gemini in the cloud.' };
  if (cloudOk) return { text: 'Cloud only', tone: 'cloud', title: 'Chrome says Gemini Nano isn’t available here (see chrome://on-device-internals), so Gemini in the cloud answers. On a page that blocks it, open FISHY in the side panel instead.' };
  return { text: online ? 'Laptop checks only' : 'Offline · laptop checks', tone: 'none', title: 'No Gemini right now: FISHY’s own measurements still run on this laptop.' };
}

export function AiChip({ onHelp }: { onHelp?: () => void } = {}) {
  const state = useAiStatus();
  const { text, tone, title } = aiLabel(state);
  const [progress, setProgress] = useState<number | null>(null);
  // Chrome only downloads Nano after a click: when it's downloadable, the chip is that button.
  if (state.nano === 'downloadable' || state.nanoText === 'downloadable' || progress !== null) {
    return (
      <button
        className="ai-chip wait"
        title="Download Gemini Nano so checks run on this laptop first (once, about 4 GB)."
        disabled={progress !== null}
        onClick={() => {
          setProgress(0);
          void prepareNano((p) => setProgress(p)).catch(() => setProgress(null));
        }}
      >
        <span className="ai-dot" aria-hidden="true" />
        {progress === null ? 'Get Gemini Nano' : `Getting Nano… ${Math.round(progress * 100)}%`}
      </button>
    );
  }
  // Not on the laptop: the chip opens the guide to getting Gemini Nano.
  if (tone !== 'device' && onHelp) {
    return (
      <button className={`ai-chip ${tone}`} title={`${title} Tap for how to get Gemini Nano.`} onClick={onHelp}>
        <span className="ai-dot" aria-hidden="true" />
        {text}
      </button>
    );
  }
  return (
    <span className={`ai-chip ${tone}`} title={title} role="status" aria-label={`AI: ${text}. ${title}`}>
      <span className="ai-dot" aria-hidden="true" />
      {text}
    </span>
  );
}
