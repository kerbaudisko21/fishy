import { useEffect, useRef, useState, type FormEvent } from 'react';
import { siteLab, type PageFacts } from '../../extension/src/lib/checks/site';
import { registrable } from '../../extension/src/lib/checks/domain';
import { scoreMedia, STAMP, type ScoreBand } from '../../extension/src/lib/media-score';
import { line, Reveal } from '../../extension/src/lib/transitions';
import type { CheckItem } from '../../extension/src/lib/types';
import { ScorePart } from './Score';
import { Icon } from './ui';

/*
 * A website link: the extension's address checks (brand copies, a brand's name on someone else's
 * address, look-alike letters, risky endings, bare numbers, long stacked hosts), run on this device
 * on the address alone. The link is never opened or fetched.
 */

interface Address {
  url: string;
  host: string;
  https: boolean;
  /** Whether the person typed http:// or https:// (otherwise https is only assumed). */
  schemeGiven: boolean;
}

const HOST = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** "example.com", "www.example.com/login" or a full http(s) address; anything else is an error to show. */
export function parseAddress(input: string): Address | { error: string } {
  const raw = input.trim().replace(/^[<"'“]+|[>"'”]+$/g, '');
  if (!raw) return { error: 'Type or paste a website address first.' };
  if (/\s/.test(raw)) return { error: 'Paste one address on its own, like example.com or https://example.com/login.' };
  const schemeGiven = /^https?:\/\//i.test(raw);
  if (!schemeGiven && (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || /^(javascript|data|mailto|file|tel|sms|intent|blob):/i.test(raw))) {
    return { error: 'FISHY checks website addresses (http or https). That one is something else.' };
  }
  let url: URL;
  try {
    url = new URL(schemeGiven ? raw : `https://${raw}`);
  } catch {
    return { error: 'That doesn’t look like a website address. Try something like example.com.' };
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const ipv6 = host.startsWith('[') && host.endsWith(']');
  if (!ipv6 && !IPV4.test(host) && !HOST.test(host)) return { error: 'That doesn’t look like a website address. Try something like example.com.' };
  return { url: url.href.slice(0, 500), host, https: url.protocol === 'https:', schemeGiven };
}

/** True when a shared text is only an address (then it opens the link check, not the message check). */
export const isJustAddress = (text: string) => {
  const t = text.trim();
  return !!t && !/\s/.test(t) && (/^https?:\/\//i.test(t) || /^[\w.-]+\.[a-z]{2,}(?:[/?#]\S*)?$/i.test(t)) && !('error' in parseAddress(t));
};

const SCORE_LABEL: Record<ScoreBand, string> = {
  high: 'Strong signs of a fake site',
  some: 'Some signs: take a closer look',
  low: 'No clear signs found',
  pending: 'Not scored',
};

interface Result {
  run: number;
  address: Address;
  rows: CheckItem[];
  score: ReturnType<typeof scoreMedia>;
}

function check(address: Address, run: number): Result {
  const page: PageFacts = { url: address.url, host: address.host, https: address.https, title: '', text: '', passwordFields: 0, cardFields: 0, otpFields: 0, formHosts: [] };
  const lab = siteLab(page, []);
  // "Secure connection" is only worth saying when the person gave the address's own http or https.
  const rows = address.schemeGiven ? lab.rows : lab.rows.filter((r) => !/secure connection/i.test(r.title));
  const score = scoreMedia({ id: 'link', kind: 'site', name: address.host, at: '', checks: [], gemini: null, forensics: { hints: lab.hints, rows: lab.rows } });
  return { run, address, rows, score };
}

export function LinkCheck({ incoming }: { incoming?: string | null }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const runs = useRef(0);
  const verdictRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const run = (given?: string, fromShare = false) => {
    const parsed = parseAddress(given ?? value);
    if ('error' in parsed) {
      setResult(null);
      return setError(parsed.error);
    }
    setError('');
    setResult(check(parsed, ++runs.current));
    requestAnimationFrame(() => {
      verdictRef.current?.focus({ preventScroll: true });
      if (fromShare) resultRef.current?.scrollIntoView({ block: 'start' });
    });
  };

  // A link shared in from another app is checked as soon as it arrives.
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (!incoming) return;
    setValue(incoming.trim());
    runRef.current(incoming, true);
  }, [incoming]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    run();
  };

  const s = result?.score;
  const band: Exclude<ScoreBand, 'pending'> = s && s.band !== 'pending' ? s.band : 'low';
  const reg = result ? registrable(result.address.host) : '';
  const host = result?.address.host ?? '';
  const regAt = reg && host.endsWith(reg) ? host.length - reg.length : -1;

  return (
    <div className="link-check">
      <form className="link-form" onSubmit={onSubmit} noValidate>
        <label htmlFor="link">A website address, from a message, an email or an ad</label>
        <div className="link-row">
          <input
            id="link"
            type="text"
            inputMode="url"
            enterKeyHint="go"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="example.com or https://…"
            value={value}
            aria-invalid={!!error}
            aria-describedby={error ? 'link-error' : 'link-note'}
            onChange={(e) => setValue(e.target.value)}
          />
          <button className="btn primary" type="submit">
            Check it
          </button>
        </div>
        {error ? (
          <p role="alert" className="error" id="link-error">
            {error}
          </p>
        ) : (
          <p className="muted small" id="link-note">
            Address checks on this device. FISHY doesn’t open the link.
          </p>
        )}
      </form>

      {result && (
        <div ref={resultRef} className="anchor">
          <Reveal as="article" key={result.run} className="tag-result" aria-label="Result for the website link">
            <div className={line(1, 'exhibit exhibit--link')}>
              <span className="link-shown">
                {regAt > 0 && <span className="link-sub">{host.slice(0, regAt)}</span>}
                <span className="link-reg">{regAt >= 0 ? reg : host}</span>
              </span>
              {regAt > 0 && <span className="muted small">The site this address really belongs to: {reg}</span>}
            </div>

            <div className={line(2, `verdict ${band}`)}>
              <span className="verdict-stamp">{STAMP[band]}</span>
              <h2 tabIndex={-1} ref={verdictRef}>
                {band === 'high' ? 'Something’s fishy.' : band === 'some' ? 'Take a closer look.' : 'No red flags in the address.'}
              </h2>
              <p>
                {band === 'high'
                  ? 'Don’t open it, and don’t type a password, card or code into it. If it says it’s from a company, reach them another way you trust: their app, or the address you already know.'
                  : band === 'some'
                    ? 'Not enough to call it a scam. Look at the signs below, and before you sign in or pay, reach them another way you trust.'
                    : 'That isn’t proof it’s safe: a brand-new scam site can pass these checks. If it asks for a password, card or code, check with them another way you trust.'}
              </p>
            </div>

            <div className={line(3, 'sheet')}>
              {s && s.score !== null && <ScorePart score={s} label={SCORE_LABEL[s.band]} />}
              <section className="sheet-part">
                <div className="part-head">
                  <h3>Checked in the address</h3>
                  <span className="ran on_device">
                    {Icon.chip(13)} On this device
                  </span>
                </div>
                {result.rows.length === 0 ? (
                  <span className="muted">No copy of a well-known brand, no risky ending, no bare number, no long stacked address.</span>
                ) : (
                  <ul className="rows">
                    {result.rows.map((c) => (
                      <li key={c.title} className={c.ok ? 'ok' : 'bad'}>
                        <span className="row-title">
                          {c.ok ? Icon.check(14) : Icon.bang(14)}
                          {c.title}
                        </span>
                        <span className="muted">{c.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <span className="muted small">Only the address was checked. How old the site is and Google’s list of unsafe sites are checked by the FISHY Chrome extension.</span>
              </section>
            </div>
          </Reveal>
        </div>
      )}
    </div>
  );
}
