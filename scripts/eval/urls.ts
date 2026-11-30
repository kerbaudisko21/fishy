// FISHY's website address checks on real phishing URLs vs popular legitimate sites.
// Only the address is analysed (no page is opened), with the same siteLab and score as the extension.
//
//   node scripts/eval/urls.ts <dir with openphish.txt, pdb.txt, tranco.csv> [out.md]
//
// Phishing: the OpenPhish community feed (non-commercial use) and a random sample of the
// Phishing.Database active links (MIT), one URL per registrable domain. Legitimate: the Tranco list,
// the top 1,000 sites and 1,000 more drawn from ranks 1,000–200,000.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { registrable } from '../../extension/src/lib/checks/domain.ts';
import { siteLab, type PageFacts } from '../../extension/src/lib/checks/site.ts';
import { scoreMedia } from '../../extension/src/lib/media-score.ts';

const [dir, out] = process.argv.slice(2);
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const shuffle = <T,>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const onePerSite = (urls: string[]) => {
  const seen = new Set<string>();
  const outList: URL[] = [];
  for (const raw of urls) {
    let u: URL;
    try {
      u = new URL(raw.trim());
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol)) continue;
    const reg = registrable(u.hostname);
    if (seen.has(reg)) continue;
    seen.add(reg);
    outList.push(u);
  }
  return outList;
};

const openphish = readFileSync(join(dir, 'openphish.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
const pdb = shuffle(readFileSync(join(dir, 'pdb.txt'), 'utf8').split(/\r?\n/).filter((l) => /^https?:\/\//.test(l)));
const phish = onePerSite([...openphish, ...pdb]).slice(0, 2300);
const tranco = readFileSync(join(dir, 'tranco.csv'), 'utf8').split(/\r?\n/).map((l) => l.split(',')[1]).filter(Boolean);
const legitDomains = [...tranco.slice(0, 1000), ...shuffle(tranco.slice(1000, 200000)).slice(0, 1000)];
const legit = onePerSite(legitDomains.map((d) => `https://${d}/`));

type Row = { label: 'phish' | 'legit'; host: string; hints: string[]; score: number };
const run = (u: URL, label: Row['label']): Row => {
  const page: PageFacts = { url: u.href, host: u.hostname, https: u.protocol === 'https:', title: '', text: '', passwordFields: 0, cardFields: 0, otpFields: 0, formHosts: [] };
  const lab = siteLab(page, []);
  const s = scoreMedia({ id: u.href, kind: 'site', name: u.hostname, at: '', checks: [], gemini: null, forensics: { hints: lab.hints, rows: lab.rows } });
  return { label, host: u.hostname, hints: lab.hints.map((h) => h.id), score: s.score ?? 15 };
};
const rows = [...phish.map((u) => run(u, 'phish')), ...legit.map((u) => run(u, 'legit'))];

const P = rows.filter((r) => r.label === 'phish');
const L = rows.filter((r) => r.label === 'legit');
const pct = (k: number, n: number) => `${((100 * k) / n).toFixed(1)}% (${k}/${n})`;
const ids = [...new Set(rows.flatMap((r) => r.hints))].sort();
const lines: string[] = [];
lines.push(`# Website address checks: phishing vs legitimate\n`);
lines.push(`${P.length} phishing sites (OpenPhish community feed + Phishing.Database active links, one URL per site) and ${L.length} legitimate sites (Tranco top 1,000 + 1,000 from ranks 1,000–200,000). Address only: no page was opened, so the page checks (forms, scripts, title) and the cloud lookups (Web Risk, domain age) are not part of this.\n`);
lines.push('| Sign | On phishing | On legitimate | Measured likelihood ratio |\n|---|---|---|---|');
for (const id of ids) {
  const kp = P.filter((r) => r.hints.includes(id)).length;
  const kl = L.filter((r) => r.hints.includes(id)).length;
  const lr = ((kp + 0.5) / (P.length + 1)) / ((kl + 0.5) / (L.length + 1));
  lines.push(`| ${id} | ${pct(kp, P.length)} | ${pct(kl, L.length)} | ${lr.toFixed(1)} |`);
}
const flagged = (rs: Row[]) => rs.filter((r) => r.score >= 25).length;
let wins = 0;
for (const p of P) for (const l of L) wins += p.score > l.score ? 1 : p.score === l.score ? 0.5 : 0;
lines.push(`\nAddress checks alone: **${pct(flagged(P), P.length)} of phishing flagged** ("Suspect" or "Fishy"), **${pct(flagged(L), L.length)} of legitimate flagged**, AUC ${(wins / (P.length * L.length)).toFixed(2)}.`);
lines.push(`\nLegitimate sites wrongly flagged, for inspection: ${L.filter((r) => r.score >= 25).slice(0, 15).map((r) => `${r.host} (${r.hints.join(', ')})`).join('; ')}`);
const text = lines.join('\n');
console.log(text);
if (out) writeFileSync(out, text + '\n');
