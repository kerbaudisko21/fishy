import { useCallback } from 'react';
import { readSite } from '../../lib/ai/media';
import { trustFor } from '../../lib/ai/stats';
import { captureError } from '../../lib/check-words';
import { clock, newId, within } from '../../lib/check-utils';
import { registrable } from '../../lib/checks/domain';
import { readPage, siteLab, type PageFacts } from '../../lib/checks/site';
import { IN_EXTENSION } from '../../lib/config';
import { checkLinks, domainAge } from '../../lib/data';
import type { CheckStore } from './store';
import { activeTab, withPanelHidden } from './tab';

/** Websites: the one open in this tab, or a link checked by its address only. */
export function useSiteCheck(store: CheckStore) {
  const { goLive, setError, setBusy, putMedia, patchMedia, askGemini, suppliers } = store;

  /**
   * The website in this tab: the laptop reads the address and the page (forms, what it asks for),
   * the cloud is asked only for the domain's age and Google's unsafe-site list (the address, never
   * the page), then Gemini looks at a screenshot, on the laptop first.
   */
  const checkSite = useCallback(async () => {
    if (!IN_EXTENSION) return setError('Open this in the extension to check a website.');
    const tab = await activeTab();
    if (tab?.id === undefined) return setError('Open the website’s tab first.');
    setError(null);
    try {
      setBusy('Reading the website on this laptop…');
      const [first] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
      const page = first?.result as PageFacts | undefined;
      if (!page?.host) throw new Error('Cannot access this page.');
      const shot = await withPanelHidden(() => chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 85 }));
      const picture = await (await fetch(shot)).blob();
      goLive();
      const id = newId();
      let lab = siteLab(page, suppliers);
      putMedia({ id, kind: 'site', name: page.host, at: clock(), preview: URL.createObjectURL(picture), checks: [], forensics: { hints: lab.hints, rows: lab.rows } });

      // Only the address goes out: its age, and whether Google lists it (no query string, no page).
      setBusy('Looking up the address…');
      const address = (() => {
        try {
          const u = new URL(page.url);
          return `${u.origin}${u.pathname}`.slice(0, 2048);
        } catch {
          return `https://${page.host}/`;
        }
      })();
      const [age, links] = await Promise.all([within(domainAge(registrable(page.host))), within(checkLinks([address]))]);
      lab = siteLab(page, suppliers, { ageDays: age ? age.days : undefined, unsafe: links ? links.unsafe.length > 0 : undefined });
      patchMedia(id, { forensics: { hints: lab.hints, rows: lab.rows } });

      setBusy('Gemini is looking at the website…');
      await askGemini(id, () => readSite(picture, { measured: lab.measured, localHint: !!lab.hints.length, trust: trustFor('site') }), 'site');
    } catch (e) {
      setError(captureError('website', e));
    } finally {
      setBusy(null);
    }
  }, [askGemini, suppliers, goLive, patchMedia, putMedia]);

  /**
   * A link, checked by its address only, without opening it: look-alike of a supplier, look-alike
   * letters, risky ending, a bare number; and in the cloud (the address only) its age and Google's
   * unsafe-sites list. Opening it is the person's choice afterwards.
   */
  const checkLink = useCallback(
    async (url: string) => {
      goLive();
      setError(null);
      let u: URL;
      try {
        u = new URL(url);
      } catch {
        return setError('That link isn’t a web address FISHY can check.');
      }
      if (!/^https?:$/.test(u.protocol)) return setError('FISHY checks web links (http and https).');
      const id = newId();
      const page: PageFacts = { url: `${u.origin}${u.pathname}`.slice(0, 2048), host: u.hostname, https: u.protocol === 'https:', title: '', text: '', passwordFields: 0, cardFields: 0, otpFields: 0, formHosts: [] };
      let lab = siteLab(page, suppliers);
      putMedia({ id, kind: 'site', name: u.hostname, at: clock(), checks: [], gemini: null, note: 'Only the address was checked: FISHY didn’t open the link. If you open it, use “The website” to check the page too.', forensics: { hints: lab.hints, rows: lab.rows } });
      setBusy('Looking up the address…');
      const [age, links] = await Promise.all([within(domainAge(registrable(u.hostname))), within(checkLinks([page.url]))]);
      lab = siteLab(page, suppliers, { ageDays: age ? age.days : undefined, unsafe: links ? links.unsafe.length > 0 : undefined });
      patchMedia(id, { forensics: { hints: lab.hints, rows: lab.rows } });
      setBusy(null);
    },
    [suppliers, goLive, patchMedia, putMedia],
  );

  return { checkSite, checkLink };
}
