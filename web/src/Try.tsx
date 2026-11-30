import { useEffect, useRef, useState, type ReactNode } from 'react';
import { luresIn } from '../../extension/src/lib/checks/lures';
import { DEMO_KNOWN_BAD } from '../../extension/src/demo/fixtures';
import { candidatesFromText, matchKnown } from '../../extension/src/lib/checks/known';
import { decide } from '../../extension/src/lib/rules/engine';
import type { Signal, Source, Tactic, Verdict } from '../../extension/src/lib/types';
import { CONFIGURED } from './api';
import { PARTLY_CHECKED } from '../../extension/src/lib/ai/fallback';
import { explain, nanoStatus, readTactics, type Explanation, type NanoStatus, type ReadResult } from './hybrid';
import { line, Reveal } from '../../extension/src/lib/transitions';
import { FileCheck, type FileKind } from './FileCheck';
import { isJustAddress, LinkCheck } from './LinkCheck';
import { isAudio, isVideo } from './media';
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
  // What it asks for (a code, a fee, a prize, gift cards or crypto) and what its links look like,
  // on this device: the same lure rules as the extension (measured on 5,574 SMS).
  const lures = luresIn(text);
  const asks = lures.filter((l) => l.id !== 'risky_link' && l.id !== 'short_link');
  if (asks.length) {
    out.push({ kind: 'scam_lure', step: 'read', source: 'on_device', title: 'What it asks for', detail: `${list(asks.map((l) => l.label.toLowerCase())).replace(/^./, (c) => c.toUpperCase())}.`, strength: asks.length });
  }
  const link = lures.find((l) => l.id === 'risky_link' || l.id === 'short_link');
  if (link) out.push({ kind: 'risky_link', step: 'check', source: 'on_device', title: 'A risky link', detail: `${link.quote}: ${link.label.replace(/^A risky link: /, '').replace(/^./, (c) => c.toLowerCase())}.` });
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

type View = FileKind | 'message' | 'link';

const TILES: Array<{ id: View; title: string; short: string; hint: string; lead: string; icon: (s?: number) => ReactNode }> = [
  { id: 'picture', title: 'A picture', short: 'Picture', hint: 'Photo, screenshot, receipt', lead: 'Made by AI, or edited? FISHY reads the file’s own marks, then Gemini looks.', icon: Icon.picture },
  { id: 'video', title: 'A video', short: 'Video', hint: 'A clip or a recorded call', lead: 'A deepfake? FISHY measures the motion between frames, then Gemini compares them.', icon: Icon.video },
  { id: 'voice', title: 'A voice note', short: 'Voice', hint: 'Is it really their voice?', lead: 'FISHY measures pitch, pauses and breaths on this device, then Gemini listens.', icon: Icon.voice },
  { id: 'message', title: 'A message', short: 'Message', hint: 'A text, an email, a chat', lead: 'Pressure to act fast, new bank details, keep it secret: the signs of a scam message.', icon: Icon.message },
  { id: 'link', title: 'A website link', short: 'Link', hint: 'Before you open it', lead: 'A copy of a bank’s or a shop’s address? Checked on this device, without opening the link.', icon: Icon.link },
];

export function TryPage() {
  const [text, setText] = useState('');
  const [nano, setNano] = useState<NanoStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ read: ReadResult; verdict: Verdict } | null>(null);
  const [why, setWhy] = useState<Explanation | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  const [incoming, setIncoming] = useState<{ kind: FileKind; file: File } | null>(null);
  const [sharedLink, setSharedLink] = useState<string | null>(null);
  const [captionChecked, setCaptionChecked] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const installState = useInstall();

  // The home is the tiles; a tile opens its checker alone, with the tiles as a strip above it.
  const [view, setView] = useState<View | null>(null);
  const bandRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<'panel' | View | null>(null);
  const smooth = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const open = (v: View) => {
    focusNext.current = 'panel';
    setView(v);
  };
  const back = () => {
    focusNext.current = view;
    setView(null);
  };
  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (!next) return;
    if (next === 'panel') headingRef.current?.focus({ preventScroll: true });
    else document.getElementById(`tile-${next}`)?.focus({ preventScroll: true });
    // The band's top (the strip, or the tiles) comes into view if it went under the header.
    const top = bandRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 60) bandRef.current?.scrollIntoView({ behavior: smooth() ? 'smooth' : 'auto', block: 'start' });
  }, [view]);

  // The message's result is under the message box; on a phone it scrolls into view.
  const findingsRef = useRef<HTMLDivElement>(null);
  const toFindings = () => {
    requestAnimationFrame(() => findingsRef.current?.scrollIntoView({ behavior: smooth() ? 'smooth' : 'auto', block: 'start' }));
  };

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
        const kind: FileKind = isVideo(shared.file) ? 'video' : isAudio(shared.file) ? 'voice' : 'picture';
        setView(kind);
        setIncoming({ kind, file: shared.file });
        // A caption that came with it is checked as a message too.
        if (shared.text) {
          setText(shared.text);
          setCaptionChecked(true);
          void check(shared.text, true);
        }
      } else if (isJustAddress(shared.text)) {
        setView('link');
        setSharedLink(shared.text);
      } else {
        setView('message');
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

  const anything = !!result || !!busy;
  const tile = TILES.find((t) => t.id === view);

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
            <p className="lead">Check a picture, video, voice note, message or link before you act on it.</p>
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

        {/* 2. The check: a tile for each thing, then only that checker, its result right under it. */}
        <section className="band check" id="check" aria-label="Check something" ref={bandRef}>
          <div className="wrap narrow">
            {!tile ? (
              <>
                <h2 className="check-title">What do you want to check?</h2>
                <div className="tiles">
                  {TILES.map((t) => (
                    <button key={t.id} id={`tile-${t.id}`} className="tile" onClick={() => open(t.id)}>
                      <span className="tile-icon">{t.icon(26)}</span>
                      <span className="tile-text">
                        <span className="tile-title">{t.title}</span>
                        <span className="tile-hint">{t.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <nav className="tile-strip" aria-label="What to check">
                {TILES.map((t) => (
                  <button key={t.id} className="strip-tile" aria-current={t.id === view ? 'true' : undefined} aria-label={t.title} onClick={() => (t.id === view ? headingRef.current?.focus() : open(t.id))}>
                    {t.icon(20)}
                    <span aria-hidden="true">{t.short}</span>
                  </button>
                ))}
              </nav>
            )}

            {tile && (
              <div className="checker-head" key={tile.id}>
                <button className="back" onClick={back}>
                  {Icon.back(16)}
                  <span>All checks</span>
                </button>
                <h2 id="checker-title" tabIndex={-1} ref={headingRef}>
                  {tile.title}
                </h2>
                <p className="checker-lead">{tile.lead}</p>
                {captionChecked && tile.id !== 'message' && (
                  <p className="notice">
                    {Icon.message(15)}
                    <span>
                      The message that came with it was checked too.{' '}
                      <button className="inline-link" onClick={() => open('message')}>
                        See that result
                      </button>
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* Every checker stays mounted, so switching away and back keeps its result. */}
            {(['picture', 'video', 'voice'] as const).map((k) => (
              <div key={k} className="checker-body" hidden={view !== k} role="region" aria-labelledby={view === k ? 'checker-title' : undefined}>
                <FileCheck kind={k} incoming={incoming?.kind === k ? incoming.file : null} />
              </div>
            ))}
            <div className="checker-body" hidden={view !== 'link'} role="region" aria-labelledby={view === 'link' ? 'checker-title' : undefined}>
              <LinkCheck incoming={sharedLink} />
            </div>
            <div className="checker-body message-panel" hidden={view !== 'message'} role="region" aria-labelledby={view === 'message' ? 'checker-title' : undefined}>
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
              <div className="findings" aria-label="Result for the message" ref={findingsRef} hidden={!anything}>
                {busy && !result && (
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
          </div>
        </section>

        {/* 3. How it works. */}
        <section className="band how" id="how" aria-labelledby="how-title">
          <div className="wrap">
            <h2 className="band-title" id="how-title">
              How it works
            </h2>
            <ol className="ledger">
              <li>
                <span className="ledger-when">First</span>
                <h3>This device</h3>
                <p>The file’s own marks and measurements, and Gemini Nano when your browser has it. Nothing leaves your device for this part.</p>
              </li>
              <li>
                <span className="ledger-when">Then, if needed</span>
                <h3>The cloud</h3>
                <p>Gemini in the cloud answers when Nano isn’t there or isn’t sure, and always listens to voices. A message goes with names and numbers taken out.</p>
              </li>
              <li>
                <span className="ledger-when">Last</span>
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
            <ul className="ledger on-ink">
              <li>
                <span className="ledger-when">On a laptop</span>
                <p>The Chrome extension checks video calls, voices, websites and anything you right-click.</p>
                <a className="ledger-action" href={EXTENSION_URL} target="_blank" rel="noopener">
                  Get the extension →
                </a>
              </li>
              <li>
                <span className="ledger-when">On Android</span>
                <p>Install this page as an app, then in WhatsApp long-press a picture, video, voice note or message → Share → FISHY.</p>
                {installState.canInstall ? (
                  <button className="ledger-action" onClick={() => void installState.install()}>
                    Install app →
                  </button>
                ) : (
                  <span className="ledger-note">{installState.installed ? 'Installed here.' : 'Open in Chrome on Android.'}</span>
                )}
              </li>
              <li>
                <span className="ledger-when">On iPhone</span>
                <p>In Safari: Share → Add to Home Screen. Then open FISHY and choose the file.</p>
                <span className="ledger-note">No share menu on iPhone</span>
              </li>
            </ul>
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
