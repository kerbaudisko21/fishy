// Brand impersonation on a website's address, for everyone (not only a company's supplier list).
//
// Three tricks, from the research:
//  - typosquatting: a near-copy of a brand's address (rnicrosoft.com, paypa1.com, klikbcaa.com);
//  - combosquatting: the real brand name inside someone else's address (paypal-secure-login.com,
//    microsoft.com.verify-account.top). Kintis et al. 2017 (CCS) found it growing and more durable
//    than typosquatting;
//  - homographs: letters from another alphabet that look Latin (аpple.com with a Cyrillic "а"),
//    which the browser shows as xn--… (ShamFinder, IMC 2019; >1,500 homographs registered against
//    the top 1,000 brand domains).
// The brands: the most impersonated in Check Point's 2026 Brand Phishing Reports (Microsoft ~22–23%
// of attempts, then Apple, Google, Amazon, LinkedIn; ChatGPT entered the top 10 in Q2 2026), plus
// the banks, e-wallets and services most used in Indonesia, where FISHY started.
import { core, levenshtein, registrable } from './domain';

export interface Brand {
  name: string;
  /** The brand's own registrable domains: any of these, or a subdomain of them, is the real thing. */
  domains: string[];
  /** Words that name the brand in an address. Short ones (≤ 4) must be a whole word between dots or dashes. */
  words: string[];
}

export const BRANDS: Brand[] = [
  { name: 'Microsoft', domains: ['microsoft.com', 'live.com', 'office.com', 'outlook.com', 'microsoftonline.com', 'office365.com', 'sharepoint.com', 'onedrive.com', 'msn.com', 'bing.com', 'skype.com', 'xbox.com', 'azure.com', 'microsoftstore.com', 'windows.com', 'windowsupdate.com', 'msftauth.net', 'msauth.net', 'azureedge.net', 'outlook-sdf.com', 'hotmail.com', 'hotmail.co.uk', 'live.co.uk', 'windowslive.com'], words: ['microsoft', 'office365', 'outlook', 'onedrive', 'sharepoint', 'hotmail'] },
  { name: 'Google', domains: ['google.com', 'gmail.com', 'youtube.com', 'goo.gl', 'googleusercontent.com', 'gstatic.com', 'google.co.id', 'android.com', 'blogspot.com', 'withgoogle.com', 'googleapis.com', 'googlevideo.com', 'googletagmanager.com', 'googlesyndication.com', 'google-analytics.com', 'googledomains.com', 'googleadservices.com', 'doubleclick.net', 'ggpht.com', 'youtu.be', 'ytimg.com', 'googleblog.com', 'gvt1.com', 'gvt2.com', 'googlezip.net', 'youtube-nocookie.com'], words: ['google', 'gmail', 'youtube'] },
  { name: 'Apple', domains: ['apple.com', 'icloud.com', 'me.com', 'apple.co', 'apple-dns.net', 'apple-cloudkit.com', 'icloud-content.com', 'mzstatic.com', 'cdn-apple.com', 'apple.news'], words: ['apple', 'icloud', 'appleid', 'itunes'] },
  { name: 'Amazon', domains: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.co.jp', 'amazon.in', 'amazon.sg', 'amazonaws.com', 'aws.amazon.com', 'amzn.to', 'primevideo.com', 'amazon-adsystem.com', 'amazonvideo.com', 'amazon.dev', 'media-amazon.com', 'ssl-images-amazon.com', 'amazontrust.com', 'amazonalexa.com'], words: ['amazon'] },
  { name: 'LinkedIn', domains: ['linkedin.com', 'lnkd.in', 'licdn.com'], words: ['linkedin'] },
  { name: 'Meta', domains: ['facebook.com', 'fb.com', 'instagram.com', 'whatsapp.com', 'whatsapp.net', 'messenger.com', 'meta.com', 'fbcdn.net', 'wa.me', 'cdninstagram.com', 'facebook.net', 'fbsbx.com'], words: ['facebook', 'instagram', 'whatsapp', 'messenger'] },
  { name: 'Netflix', domains: ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com', 'netflix.net'], words: ['netflix'] },
  { name: 'PayPal', domains: ['paypal.com', 'paypal.me', 'paypalobjects.com', 'paypal-community.com'], words: ['paypal'] },
  { name: 'DHL', domains: ['dhl.com', 'dhl.de', 'dhl.co.id'], words: ['dhl'] },
  { name: 'FedEx', domains: ['fedex.com'], words: ['fedex'] },
  { name: 'Steam', domains: ['steampowered.com', 'steamcommunity.com', 'steamstatic.com', 'steamserver.net'], words: ['steampowered', 'steamcommunity'] },
  { name: 'Dropbox', domains: ['dropbox.com', 'dropboxusercontent.com', 'dropboxapi.com', 'dropboxstatic.com'], words: ['dropbox'] },
  { name: 'Adobe', domains: ['adobe.com', 'adobe.io', 'adobelogin.com', 'adobecc.com', 'adobe.net', 'typekit.net'], words: ['adobe'] },
  { name: 'DocuSign', domains: ['docusign.com', 'docusign.net'], words: ['docusign'] },
  { name: 'OpenAI', domains: ['openai.com', 'chatgpt.com'], words: ['chatgpt', 'openai'] },
  // Indonesia
  { name: 'BCA', domains: ['bca.co.id', 'klikbca.com'], words: ['klikbca', 'mybca'] },
  { name: 'Bank Mandiri', domains: ['bankmandiri.co.id'], words: ['bankmandiri', 'livinmandiri'] },
  { name: 'BRI', domains: ['bri.co.id'], words: ['bri', 'brimo'] },
  { name: 'BNI', domains: ['bni.co.id'], words: ['bni'] },
  { name: 'BSI', domains: ['bankbsi.co.id'], words: ['bankbsi'] },
  { name: 'DANA', domains: ['dana.id'], words: ['dana'] },
  { name: 'OVO', domains: ['ovo.id'], words: ['ovo'] },
  { name: 'Gojek', domains: ['gojek.com', 'gopay.co.id'], words: ['gojek', 'gopay'] },
  { name: 'Shopee', domains: ['shopee.co.id', 'shopee.com', 'shopee.sg'], words: ['shopee', 'shopeepay'] },
  { name: 'Tokopedia', domains: ['tokopedia.com'], words: ['tokopedia'] },
  { name: 'Telkomsel', domains: ['telkomsel.com'], words: ['telkomsel'] },
  { name: 'DJP (tax office)', domains: ['pajak.go.id'], words: ['djponline'] },
  { name: 'BPJS', domains: ['bpjs-kesehatan.go.id', 'bpjsketenagakerjaan.go.id'], words: ['bpjs'] },
];

/* ---------- Punycode (RFC 3492), to read xn--… labels ---------- */

/** Decodes one punycode label body (without "xn--"); null if it isn't valid. */
export function punyDecode(input: string): string | null {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  let n = 128, bias = 72, i = 0;
  const d = input.lastIndexOf('-');
  const out: number[] = d > 0 ? [...input.slice(0, d)].map((c) => c.charCodeAt(0)) : [];
  const digit = (c: number) => (c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base);
  const adapt = (delta: number, points: number, first: boolean) => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / points);
    let k = 0;
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let pos = d > 0 ? d + 1 : 0; pos < input.length; ) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      if (pos >= input.length) return null;
      const dg = digit(input.charCodeAt(pos++));
      if (dg >= base) return null;
      i += dg * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (dg < t) break;
      w *= base - t;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** The address as people see it: every xn--… label decoded. */
export function unicodeHost(host: string): string {
  return host
    .toLowerCase()
    .split('.')
    .map((l) => (l.startsWith('xn--') ? (punyDecode(l.slice(4)) ?? l) : l))
    .join('.');
}

/*
 * Letters from other alphabets that look like Latin ones, folded to the Latin letter: a working
 * subset of Unicode's confusables (UTS #39), Cyrillic and Greek, the ones homograph attacks use.
 */
const CONFUSABLE: Record<string, string> = {
  'а': 'a', 'в': 'b', 'е': 'e', 'ё': 'e', 'һ': 'h', 'і': 'i', 'ї': 'i', 'ј': 'j', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'с': 'c', 'ѕ': 's', 'т': 't', 'у': 'y', 'х': 'x', 'ԁ': 'd', 'ԛ': 'q', 'ԝ': 'w', 'ɡ': 'g', 'ӏ': 'l',
  'α': 'a', 'β': 'b', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ϲ': 'c',
  'à': 'a', 'á': 'a', 'â': 'a', 'ä': 'a', 'å': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'ö': 'o', 'ø': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y',
};
/** Folds look-alike letters (other alphabets and ASCII tricks) to plain Latin: the "skeleton". */
export function skeleton(s: string): string {
  return [...s.toLowerCase()].map((c) => CONFUSABLE[c] ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/[1|]/g, 'l').replace(/5/g, 's');
}

const isOwn = (b: Brand, reg: string) => b.domains.some((d) => registrable(d) === reg);
/** Brands' own top-level domains (cloud.microsoft, about.google): only the brand can register under them. */
const BRAND_TLDS = new Set(['microsoft', 'google', 'youtube', 'gmail', 'amazon', 'aws', 'apple', 'netflix', 'linkedin', 'adobe', 'android', 'chrome', 'dhl', 'fedex', 'office', 'windows', 'xbox', 'bing', 'skype', 'azure', 'prime', 'kindle', 'audible', 'instagram', 'whatsapp', 'facebook']);

export interface BrandFinding {
  kind: 'lookalike' | 'in_host' | 'homograph';
  brand: Brand;
}

/** Whether an address imitates a well-known brand, and how. Null for the brand's own addresses. */
export function brandTrick(host: string): BrandFinding | null {
  const h = host.toLowerCase().replace(/\.$/, '');
  const reg = registrable(h);
  if (BRANDS.some((b) => isOwn(b, reg)) || BRAND_TLDS.has(h.split('.').pop() ?? '')) return null;
  // The brand's exact name on another country ending (google.de, amazon.fr, shopee.com.br): brands
  // own their country sites, so this is treated as theirs (a risky ending is judged separately).
  if (BRANDS.some((b) => b.domains.some((d) => core(d) === core(h)))) return null;

  // Homograph: decoded, the letters fold to a brand's name.
  if (/(^|\.)xn--/.test(h)) {
    // Fold the letters to Latin first, then take the name part: the name helper drops non-Latin letters.
    const uni = registrable(unicodeHost(h));
    const sk = skeleton(uni.split('.')[0]).replace(/[^a-z0-9]/g, '');
    for (const b of BRANDS) for (const d of b.domains) if (sk === skeleton(core(d))) return { kind: 'homograph', brand: b };
  }

  // Typosquatting: the registrable name is a near-copy of a brand's (not the brand's own name on
  // another ending: real brands own many country endings).
  const c = core(h);
  if (c.length >= 4) {
    for (const b of BRANDS) {
      for (const d of b.domains) {
        const bc = core(d);
        if (bc.length < 5 || c === bc) continue;
        if (skeleton(c) === skeleton(bc) || (Math.min(c.length, bc.length) >= 6 && levenshtein(c, bc) === 1) || c === `${bc}${bc.slice(-1)}`) {
          return { kind: 'lookalike', brand: b };
        }
      }
    }
  }

  // Combosquatting: the brand's word as a whole part of the address (split on dots and dashes),
  // or, for long words, inside a part, on an address that isn't the brand's.
  const parts = h.split(/[.-]/).filter(Boolean);
  for (const b of BRANDS) {
    for (const w of b.words) {
      const whole = parts.includes(w);
      // A long brand word at the start or end of a word (paypalsecure, securepaypal), not hidden in
      // the middle of an unrelated one (hicloudcam has "icloud" inside).
      const inside = w.length >= 6 && parts.some((p) => p !== w && (p.startsWith(w) || p.endsWith(w)));
      if (whole || inside) return { kind: 'in_host', brand: b };
    }
  }
  return null;
}
