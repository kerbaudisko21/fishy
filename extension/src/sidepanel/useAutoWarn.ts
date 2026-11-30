import { useEffect, useState } from 'react';

/**
 * "Watch over me": FISHY checks every website the person opens, on the laptop (address and page,
 * nothing sent), and warns on clearly risky ones with a banner and "!" on its icon. Off until the
 * person switches it on; Chrome then asks for access to all sites, and switching off gives it back.
 */
export function useAutoWarn() {
  const [on, setOn] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    void Promise.all([chrome.storage.local.get('fishyAutoWarn'), chrome.permissions.contains({ origins: ['<all_urls>'] })]).then(([v, granted]) => setOn(!!v.fishyAutoWarn && granted));
  }, []);
  const toggle = async () => {
    setNote('');
    if (on) {
      await chrome.storage.local.set({ fishyAutoWarn: false });
      // Give the access back too: FISHY only keeps what it uses.
      await chrome.permissions.remove({ origins: ['<all_urls>'] }).catch(() => undefined);
      setOn(false);
      return;
    }
    // Chrome asks the person here, on this click: FISHY never has this access unless they say yes.
    const granted = await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
    if (!granted) return setNote('Chrome didn’t give access, so FISHY can’t watch websites for you.');
    await chrome.storage.local.set({ fishyAutoWarn: true });
    setOn(true);
  };
  return { on, toggle, note };
}
