import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DEMO_KNOWN_BAD } from '../../extension/src/demo/fixtures';
import { candidatesFromText, matchKnown } from '../../extension/src/lib/checks/known';
import { decide } from '../../extension/src/lib/rules/engine';
import type { Signal, Source, Tactic, Verdict } from '../../extension/src/lib/types';
import { CONFIGURED } from './api';
import { PARTLY_CHECKED } from '../../extension/src/lib/ai/fallback';
import { explain, nanoStatus, readTactics, type Explanation, type NanoStatus, type ReadResult } from './hybrid';
import { line, Reveal } from '../../extension/src/lib/transitions';
import { FileCheck } from './FileCheck';
import { InstallButton, useInstall } from './Install';
import { forgetSharedParam, takeShared } from './share';
import { EXTENSION_URL, Header, Icon, Version } from './ui';

/*
 * /try: the hosted way to see the message check and the explanation run through Firebase AI Logic,
 * with nothing to install. The verdict comes from the extension's own rules engine, and known scam
 * details are matched against a sample list (labelled as such).
 */

const SAMPLE = `Hi, it's Dewi from Sinar Logistik. Your parcel is held at the depot. Pay the delivery fee today before 5pm or it goes back to the sender. Use the new account: Bank Teluk 1234569032. Keep this between us, the offer is only for you.`;

const LABEL: Record<Tactic, string> = {
  urgency: 'Urgency',
  secrecy: 'Secrecy',
  authority: 'Authority',
  skips_process: 'Skips the process',
  new_payment_details: 'New payment details',
};

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function signalsFrom(text: string, read: ReadResult): Signal[] {
  const out: Signal[] = [];
  const kinds = [...new Set(read.hits.map((h) => h.tactic))];
  if (kinds.length) {
    out.push({
      kind: 'pressure_tactics',
      step: 'read',
      source: read.source,
      title: 'Pressure in the request',
      detail: `${list(kinds.map((k) => LABEL[k].toLowerCase())).replace(/^./, (c) => c.toUpperCase())} in the text.`,
      strength: kinds.length,
    });
  }
  for (const m of matchKnown(candidatesFromText(text), DEMO_KNOWN_BAD)) {
    if (!m.entry) continue;
    const account = m.entry.kind === 'account';
    out.push({
      kind: account ? 'known_bad_account' : 'known_bad_domain',
      step: 'match',
      source: 'on_device',
      title: account ? 'Known scam account' : 'Known scam domain',
      detail: `${m.entry.display} is in ${m.entry.count} confirmed scam${m.entry.count === 1 ? '' : 's'} on the sample list.`,
      seenCount: m.entry.count,
    });
  }
  return out;
}

const WHERE: Record<string, string> = {
  'gemini-nano': 'Gemini Nano, on this device',
  'gemini-cloud': 'Gemini, cloud (redacted text)',
  keywords: 'Keyword reader (no Firebase config)',
  'keywords-fallback': 'Keyword list (Gemini didn’t answer)',
  template: 'Built from the red flags',
};

function Ran({ source, reader }: { source: Source; reader: string }) {
  return <span className={`ran ${source}`}>{WHERE[reader] ?? reader}</span>;
}

export function TryPage() {
  const [text, setText] = useState('');
  const [nano, setNano] = useState<NanoStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ read: ReadResult; verdict: Verdict } | null>(null);
  const [why, setWhy] = useState<Explanation | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  const [incoming, setIncoming] = useState<File | null>(null);
  const [shareNote, setShareNote] = useState('');
  const installState = useInstall();

  // The folder's two tabs; the yellow marker slides to the open one.
  const [tab, setTab] = useState<'file' | 'message'>('file');
  const tabsRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const active = tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      const marker = markerRef.current;
      if (!active || !marker) return;
      if (!animate) marker.style.transition = 'none';
      marker.style.transform = `translateX(${active.offsetLeft}px)`;
      marker.style.width = `${active.offsetWidth}px`;
      if (!animate) {
        void marker.offsetWidth;
        marker.style.transition = '';
      }
    };
    place(placed.current);
    placed.current = true;
    const onResize = () => place(false);
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, [tab]);

  // Results go to the Findings column; on a phone that is below the folder, so it scrolls into view.
  const findingsRef = useRef<HTMLDivElement>(null);
  const [fileSlot, setFileSlot] = useState<HTMLDivElement | null>(null);
  const [hasFile, setHasFile] = useState(false);
  const toFindings = () => {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => findingsRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }));
  };
  const onFileResult = useCallback(() => {
    setHasFile(true);
    toFindings();
  }, []);

  useEffect(() => {
    void nanoStatus().then(setNano);
  }, []);

  // Shared from another app (Android's share sheet, through the service worker): load it once, then check it.
  useEffect(() => {
    const key = new URLSearchParams(location.search).get('shared');
    if (!key) return;
    forgetSharedParam();
    if (key === 'failed') return setShareNote('That share didn’t come through. Try again, or choose the file below.');
    void takeShared(key).then((shared) => {
      if (!shared || (!shared.file && !shared.text)) return setShareNote('That share was already opened. Share it again, or choose the file below.');
      if (shared.file) {
        setTab('file');
        setIncoming(shared.file);
        // A caption that came with it is checked as a message too.
        if (shared.text) {
          setText(shared.text);
          void check(shared.text, true);
        }
      } else {
        setTab('message');
        setText(shared.text);
        void check(shared.text);
      }
    });
    // Once, on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = async (given?: string, besideFile = false) => {
    const message = (given ?? text).trim();
    if (!message) return;
    setError('');
    setResult(null);
    setWhy(null);
    setBusy('Reading for pressure…');
    try {
      const read = await readTactics(message);
      const verdict = decide(signalsFrom(message, read));
      setResult({ read, verdict });
      // A shared caption is checked alongside a shared file: don't scroll away from the file's result.
      requestAnimationFrame(() => resultRef.current?.focus({ preventScroll: true }));
      if (!besideFile) toFindings();
      if (verdict.level === 'fishy') {
        setBusy('Gemini is explaining the red flags…');
        setWhy(await explain(verdict));
      }
    } catch (e) {
      console.warn('[FISHY] try failed', e);
      setError('The check did not finish. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const fishy = result?.verdict.level === 'fishy';
  // Gemini never read the message and the keyword list found nothing: that is not "Looks normal".
  const partly = !!result?.read.geminiFailed && !fishy;
  // Below the rules' threshold but with red flags: never "No red flags".
  const flagged = !fishy && (result?.verdict.flags.length ?? 0) > 0;
  const nFlags = result ? `${result.verdict.flags.length} red flag${result.verdict.flags.length === 1 ? '' : 's'}` : '';

  const anything = !!result || hasFile || (!!busy && tab === 'message');

  return (
    <div className="app">
      <Header install={<InstallButton state={installState} />} />
      <main>
        {/* 1. What FISHY is, in one line. */}
        <section className="band hero">
          <div className="wrap">
            <h1>
              Is it <mark>real?</mark>
            </h1>
            <p className="lead">Check a picture, video, voice note or message before you act on it.</p>
            <p className={`engine ${!CONFIGURED ? 'preview' : nano === 'available' ? 'on' : ''}`} role="status">
              <span className="engine-dot" aria-hidden="true" />
              <span>
                {!CONFIGURED
                  ? 'Preview without Firebase: a keyword reader stands in for Gemini.'
                  : nano === null
                    ? 'Looking for Gemini Nano in this browser…'
                    : nano === 'available'
                      ? 'Gemini Nano is ready: checks run on this device first.'
                      : 'Gemini Nano isn’t in this browser, so Gemini in the cloud answers.'}
              </span>
            </p>
            {shareNote && (
              <p className="notice" role="alert">
                {Icon.bang(15)}
                <span>{shareNote}</span>
              </p>
            )}
          </div>
        </section>

        {/* 2. The check, and its result right under it. */}
        <section className="band check" id="check" aria-label="Check something">
          <div className="wrap narrow">
            <div className="folder-tabs" role="tablist" aria-label="What to check" ref={tabsRef}>
              <span className="folder-marker" aria-hidden="true" ref={markerRef} />
              {(['file', 'message'] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  id={`tab-${t}`}
                  aria-controls={`panel-${t}`}
                  aria-selected={tab === t}
                  tabIndex={tab === t ? 0 : -1}
                  className="folder-tab"
                  onClick={() => setTab(t)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                      const next = t === 'file' ? 'message' : 'file';
                      setTab(next);
                      document.getElementById(`tab-${next}`)?.focus();
                    }
                  }}
                >
                  {t === 'file' ? Icon.file(17) : Icon.message(17)}
                  {t === 'file' ? 'A file' : 'A message'}
                </button>
              ))}
            </div>
            <div className="folder-body">
              <div role="tabpanel" id="panel-file" aria-labelledby="tab-file" hidden={tab !== 'file'}>
                <FileCheck incoming={incoming} findings={fileSlot} onResult={onFileResult} />
              </div>
              <div role="tabpanel" id="panel-message" aria-labelledby="tab-message" hidden={tab !== 'message'} className="message-panel">
                <label htmlFor="message">Paste a message, an email or a chat</label>
                <textarea id="message" autoCapitalize="sentences" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} placeholder="“Hi, it’s your bank. Your account is blocked…”" rows={6} />
                <div className="actions">
                  <button className="btn primary" onClick={() => void check()} disabled={!text.trim() || !!busy}>
                    {busy && !result ? 'Checking…' : 'Check it'}
                  </button>
                  <button className="btn quiet" onClick={() => setText(SAMPLE)}>
                    Use a sample
                  </button>
                </div>
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
              </div>
            </div>

            <div className="findings" aria-label="Results" ref={findingsRef} hidden={!anything}>
              <h2 className="findings-head">Result</h2>
              <div ref={setFileSlot} className="findings-file" />
              {busy && !result && tab === 'message' && (
                <div className="verdict pending" role="status">
                  <span className="t-shimmer" data-text={busy}>
                    {busy}
                  </span>
                </div>
              )}
              {result && (
                <Reveal as="article" key={result.read.hits.map((h) => h.quote).join('|') + result.verdict.flags.length} className="tag-result" aria-label="Result for the message">
                  <div className={line(1, `verdict ${fishy ? 'high' : flagged || partly ? 'some' : 'low'}`)}>
                    <span className="verdict-stamp">{fishy ? 'Fishy' : flagged ? nFlags.replace(/^./, (c) => c.toUpperCase()) : partly ? PARTLY_CHECKED.pill : 'No red flags'}</span>
                    <h2 tabIndex={-1} ref={resultRef}>
                      {fishy ? 'Something’s fishy.' : flagged ? 'Take a closer look.' : partly ? PARTLY_CHECKED.title : 'Looks normal.'}
                    </h2>
                    <p>
                      {fishy
                        ? `${nFlags}. Don’t act on it until you’ve checked with them another way.`
                        : flagged
                          ? 'Not enough on its own to call it a scam. Before you act on it, check with them another way.'
                          : partly
                            ? PARTLY_CHECKED.line
                            : 'A good fake can pass every check: if it matters, check with them another way.'}
                    </p>
                  </div>

                  <div className={line(2, 'sheet')}>
                    {why && (
                      <section className="sheet-part">
                        <div className="part-head">
                          <h3>Why this is risky</h3>
                          <Ran source={why.source} reader={why.reader} />
                        </div>
                        <p className="explain">{why.text}</p>
                      </section>
                    )}
                    <section className="sheet-part">
                      <div className="part-head">
                        <h3>Pressure found</h3>
                        <Ran source={result.read.source} reader={result.read.geminiFailed ? 'keywords-fallback' : result.read.reader} />
                      </div>
                      {result.read.hits.length === 0 ? (
                        <span className="muted">No pressure tactics in this text.</span>
                      ) : (
                        <ul className="rows">
                          {result.read.hits.map((h, i) => (
                            <li key={i}>
                              <span className="hit-label">{LABEL[h.tactic]}</span>
                              <mark>{h.quote}</mark>
                            </li>
                          ))}
                        </ul>
                      )}
                      {result.read.sentToCloud && (
                        <details>
                          <summary>What the cloud model was sent</summary>
                          <p className="sent">{result.read.sentToCloud}</p>
                        </details>
                      )}
                    </section>
                    {result.verdict.flags.length > 0 && (
                      <section className="sheet-part">
                        <div className="part-head">
                          <h3>Red flags</h3>
                        </div>
                        <ul className="rows">
                          {result.verdict.flags.map((f) => (
                            <li key={f.kind}>
                              <span className="row-title">{f.title}</span>
                              <span className="muted">{f.detail}</span>
                            </li>
                          ))}
                        </ul>
                        <span className="muted small">The verdict comes from fixed rules, not from the model: the same red flags always give the same verdict.</span>
                      </section>
                    )}
                  </div>
                </Reveal>
              )}
            </div>
          </div>
        </section>

        {/* 3. How it works. */}
        <section className="band how" id="how" aria-labelledby="how-title">
          <div className="wrap">
            <h2 className="band-title" id="how-title">
              How it works
            </h2>
            <ol className="steps">
              <li>
                <span className="step-icon">{Icon.chip(20)}</span>
                <h3>This device first</h3>
                <p>The file’s own marks and measurements, and Gemini Nano when your browser has it. Nothing leaves your device for this part.</p>
              </li>
              <li>
                <span className="step-icon">{Icon.cloud(20)}</span>
                <h3>The cloud when needed</h3>
                <p>Gemini in the cloud answers when Nano isn’t there or isn’t sure, and always listens to voices. A message goes with names and numbers taken out.</p>
              </li>
              <li>
                <span className="step-icon">{Icon.check(20)}</span>
                <h3>What to do</h3>
                <p>A verdict in plain words, the signs it’s based on, and the safe next step: check with the person another way.</p>
              </li>
            </ol>
          </div>
        </section>

        {/* 4. Where else FISHY runs. */}
        <section className="band get" id="get" aria-labelledby="get-title">
          <div className="wrap">
            <h2 className="band-title" id="get-title">
              Get FISHY
            </h2>
            <div className="get-grid">
              <div className="get-item">
                <span className="step-icon">{Icon.extension(20)}</span>
                <h3>On a laptop</h3>
                <p>The Chrome extension checks video calls, voices, websites and anything you right-click.</p>
                <a className="btn primary small-btn" href={EXTENSION_URL} target="_blank" rel="noopener">
                  Get the extension
                </a>
              </div>
              <div className="get-item">
                <span className="step-icon">{Icon.phone(20)}</span>
                <h3>On Android</h3>
                <p>Install this page as an app, then in WhatsApp: long-press a picture, video, voice note or message → Share → FISHY.</p>
                {installState.canInstall ? (
                  <button className="btn primary small-btn" onClick={() => void installState.install()}>
                    Install app
                  </button>
                ) : (
                  <p className="muted small">{installState.installed ? 'Installed on this device.' : 'Open this page in Chrome on Android, then tap Install.'}</p>
                )}
              </div>
              <div className="get-item">
                <span className="step-icon">{Icon.phone(20)}</span>
                <h3>On iPhone</h3>
                <p>In Safari: Share → Add to Home Screen. Then open FISHY and choose the file.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <p>
            {Icon.lock(14)}
            <span>FISHY doesn’t store what you check. Known scam details are matched against a sample list; names in the sample are made up.</span>
          </p>
          <p className="foot-links">
            <a href="https://github.com/kerbaudisko21/fishy" target="_blank" rel="noopener">
              Source code
            </a>
            <a href={EXTENSION_URL} target="_blank" rel="noopener">
              Chrome extension
            </a>
          </p>
          <Version />
        </div>
      </footer>
    </div>
  );
}
