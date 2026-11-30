/* The browser tab a check reads: only on the person's click (activeTab). */

export async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/**
 * Runs `capture` with the floating FISHY window stepped out of the picture (when the panel is open
 * as the floating window on the page), so it is not in the screenshot or the video.
 */
export async function withPanelHidden<T>(capture: () => Promise<T>, settleMs = 150, noticeMs = 0): Promise<T> {
  const floating = window.parent !== window;
  if (floating) {
    // A long capture first says what's about to happen, so the window going away isn't a surprise.
    if (noticeMs) await new Promise((r) => setTimeout(r, noticeMs));
    window.parent.postMessage({ fishy: 'hide' }, '*');
    await new Promise((r) => setTimeout(r, settleMs));
  }
  try {
    return await capture();
  } finally {
    if (floating) window.parent.postMessage({ fishy: 'show' }, '*');
  }
}
