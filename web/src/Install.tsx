import { useEffect, useState } from 'react';
import { Icon } from './ui';

/*
 * Getting FISHY on a phone. Android: install it, then share from WhatsApp (the installed app appears
 * in the share sheet). iPhone: Safari has no share target, so add it to the Home Screen and choose
 * the file in FISHY. Nothing shows once FISHY runs installed.
 */

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = () => /Android/.test(navigator.userAgent);

export function useInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(standalone);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => {
      setPrompt(null);
      setInstalled(true);
    };
    addEventListener('beforeinstallprompt', onPrompt);
    addEventListener('appinstalled', onInstalled);
    return () => {
      removeEventListener('beforeinstallprompt', onPrompt);
      removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!prompt) return;
    // The prompt can be shown once: either way, the button goes.
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  };

  return { canInstall: !!prompt && !installed, install, installed, ios: !installed && ios(), android: !installed && android() };
}

/** In the header: one button, only when the browser offers to install. */
export function InstallButton({ state }: { state: ReturnType<typeof useInstall> }) {
  if (!state.canInstall) return null;
  return (
    <button className="bar-install" onClick={() => void state.install()}>
      {Icon.phone(16)}
      <span>Install app</span>
    </button>
  );
}

/** Under the headline: how to send things to FISHY from a phone. */
export function InstallHint({ state }: { state: ReturnType<typeof useInstall> }) {
  if (state.installed) {
    return <p className="hint">{Icon.phone(15)} In WhatsApp, long-press a picture, video, voice note or message, then Share → FISHY.</p>;
  }
  if (state.ios) {
    return (
      <p className="hint">
        {Icon.phone(15)} On iPhone: Share → <strong>Add to Home Screen</strong>, then choose a file in FISHY.
      </p>
    );
  }
  if (state.android || state.canInstall) {
    return (
      <p className="hint">
        {Icon.phone(15)} On Android: <strong>install FISHY</strong>, then share from WhatsApp straight to it.
      </p>
    );
  }
  return null;
}
