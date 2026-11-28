/*
 * What went wrong in a check, in words a person can act on. Pure: the panel's checks show these
 * on the card or in the error line.
 */

/** Gemini's errors, in words a person can act on. */
export function geminiError(e: unknown): string {
  const message = (e as Error)?.message ?? String(e);
  if (/firebasevertexai|Firebase AI API/i.test(message)) {
    return 'The Firebase AI Logic API is off in this Firebase project. Turn on “Firebase AI Logic API” (firebasevertexai.googleapis.com) in the Google Cloud console for the project, or open AI Logic → Get started in the Firebase console, wait a minute, then check again.';
  }
  if (/403|ACCESS_DENIED|Permission denied|SERVICE_DISABLED|has not been used/i.test(message)) {
    return 'Gemini is switched off in this Firebase project. In the Firebase console open AI Logic → Get started → Gemini Developer API, wait a minute, then check again.';
  }
  if (/401|app.?check|unauthenticated/i.test(message)) {
    return 'Firebase refused this build (App Check). Check that the debug token in extension/.env.local is added under App Check → Manage debug tokens.';
  }
  if (/429|quota|RESOURCE_EXHAUSTED|prepayment/i.test(message)) {
    return 'Gemini is busy or out of free quota for now. Wait a minute, then check again.';
  }
  if (/failed to fetch|network|offline/i.test(message)) {
    return 'Gemini couldn’t be reached. Check the internet connection, then check again.';
  }
  return `Gemini could not read it: ${message.slice(0, 160)}`;
}

/** Chrome's capture errors, in words a person can act on. */
export function captureError(what: 'video' | 'voice' | 'website', e: unknown): string {
  const message = (e as Error)?.message ?? String(e);
  if (/not been invoked|activeTab|invoked for the current page/i.test(message)) {
    return `Chrome lets FISHY read a tab only after you click the FISHY icon on that tab. Go to the ${what === 'website' ? 'website’s' : 'call’s'} tab, click the FISHY icon in the toolbar, then check the ${what} again.`;
  }
  if (/chrome:\/\/|cannot be captured|Chrome pages|chrome-extension|Cannot access|cannot be scripted/i.test(message)) {
    if (what === 'website') return 'FISHY can’t read Chrome’s own pages or the Web Store. Open the website you want to check in a normal tab.';
    return `This tab can’t be captured. Open the video call in a Chrome tab and check the ${what} there.`;
  }
  if (/active stream|already being captured|another capture/i.test(message)) {
    return `The tab is already being captured (screen sharing or another extension). Stop that, then check the ${what} again.`;
  }
  return `The ${what} check didn’t start: ${message}`;
}

export const NO_GEMINI = 'Gemini is not set up in this build, so only the laptop’s own checks ran.';
