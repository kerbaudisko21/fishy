import type { ReactNode } from 'react';
import { versionLine } from '../../extension/src/lib/version';

export const money = (value: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);

export const when = (t: number) =>
  new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** The extension, for people on a laptop: the release with the zip. */
export const EXTENSION_URL = 'https://github.com/kerbaudisko21/fishy/releases/latest';

/** Which build of the page is running: "v1.3.0 · 760809d · built 23 Nov, 14:05". */
export function Version() {
  return <p className="version">FISHY {versionLine()}</p>;
}

/** The logo: a red evidence tag; a loupe whose handle bends into a fish hook. */
export function Mark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true">
      <rect x="4" y="4" width="120" height="120" rx="12" fill="#CF2419" />
      <circle cx="22" cy="22" r="6" fill="#FBF7EC" />
      <circle cx="56" cy="52" r="23" fill="none" stroke="#FBF7EC" strokeWidth="11" />
      <path d="M73 69L87 83L87 97C87 105 81 110 74 110C67 110 62 105 62 98" fill="none" stroke="#FBF7EC" strokeWidth="11" strokeLinecap="square" />
      <path d="M62 98L72 91" fill="none" stroke="#FBF7EC" strokeWidth="11" strokeLinecap="square" />
    </svg>
  );
}

/* FISHY's own icons, drawn like the extension's: square ends, sharp corners, one stroke. */
const svg = (size: number, children: ReactNode, strokeWidth = 2.2) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
    {children}
  </svg>
);

export const Icon = {
  file: (s = 18) => svg(s, <><path d="M5 3h10l4 4v14H5z" /><path d="M15 3v4h4M8 12h8M8 16h5" /></>),
  message: (s = 18) => svg(s, <><path d="M3 4h18v12H10l-5 4v-4H3z" /><path d="M7 8h10M7 12h6" /></>),
  upload: (s = 28) => svg(s, <><path d="M4 14v6h16v-6" /><path d="M12 16V4M7 9l5-5 5 5" /></>, 2.4),
  chip: (s = 14) => svg(s, <><path d="M6 6h12v12H6z" /><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" /></>, 2.4),
  cloud: (s = 14) => svg(s, <path d="M5 18h14l2-4-3-4h-2l-2-4H9L7 10H5l-2 4z" />),
  extension: (s = 16) => svg(s, <><path d="M4 8h5V5a2 2 0 0 1 4 0v3h5v5h-3a2 2 0 0 0 0 4h3v4H4z" /></>),
  phone: (s = 16) => svg(s, <><path d="M7 2h10v20H7z" /><path d="M11 18h2" /></>),
  check: (s = 14) => svg(s, <path d="M4 12.5l5 5L20 6" />, 2.8),
  bang: (s = 14) => svg(s, <path d="M12 4v10M12 18v2" />, 2.8),
  picture: (s = 18) => svg(s, <><path d="M3 4h18v16H3z" /><path d="M3 17l5-5 4 4 3-3 6 6" /><path d="M15 8h2v2h-2z" /></>),
  video: (s = 18) => svg(s, <><path d="M3 6h13v12H3z" /><path d="M16 10l5-3v10l-5-3" /></>),
  voice: (s = 18) => svg(s, <><path d="M9 3h6v10H9z" /><path d="M5 11v2a7 7 0 0 0 14 0v-2M12 20v2" /></>),
  link: (s = 18) => svg(s, <><path d="M10 14l4-4" /><path d="M8 11l-3 3a3.5 3.5 0 0 0 5 5l3-3M16 13l3-3a3.5 3.5 0 0 0-5-5l-3 3" /></>),
  back: (s = 16) => svg(s, <path d="M20 12H5M11 6l-6 6 6 6" />, 2.6),
  lock: (s = 14) => svg(s, <><path d="M5 11h14v10H5z" /><path d="M8 11V6h8v5" /></>),
};

/** The ink bar across the top, as in the extension: the logo, then the page's three parts. */
export function Header({ install }: { install?: ReactNode }) {
  return (
    <header className="bar">
      <a className="bar-brand" href="/" aria-label="FISHY home">
        <Mark size={34} />
        <span className="bar-word">FISHY</span>
      </a>
      <nav className="bar-nav" aria-label="On this page">
        <a className="bar-link" href="#check">
          Check
        </a>
        <a className="bar-link" href="#how">
          How it works
        </a>
        <a className="bar-link" href="#get">
          Get FISHY
        </a>
        {install}
      </nav>
    </header>
  );
}
