// FISHY's message checks on the UCI SMS Spam Collection (5,574 texts, 747 spam; CC BY 4.0):
// how often each sign fires on spam vs legitimate texts. On the device only (keyword reader for
// pressure tactics, the lure rules, link checks); Gemini isn't part of this run.
//
//   node <bundled> <uci.json> [out.md]
import { readFileSync, writeFileSync } from 'node:fs';
import { keywordTactics } from '../../extension/src/lib/ai/keywords';
import { luresIn } from '../../extension/src/lib/checks/lures';

const [file, out] = process.argv.slice(2);
const rows: Array<{ text: string; label: 'spam' | 'ham' }> = JSON.parse(readFileSync(file, 'utf8'));
const S = rows.filter((r) => r.label === 'spam');
const H = rows.filter((r) => r.label === 'ham');
const signs = (text: string) => {
  const ids = new Set<string>(luresIn(text).map((l) => l.id));
  for (const h of keywordTactics(text)) ids.add(`tactic:${h.tactic}`);
  return ids;
};
const sS = S.map((r) => signs(r.text));
const sH = H.map((r) => signs(r.text));
const all = [...new Set([...sS, ...sH].flatMap((s) => [...s]))].sort();
const pct = (k: number, n: number) => `${((100 * k) / n).toFixed(1)}% (${k}/${n})`;
const lines = [`# Message checks on the UCI SMS Spam Collection\n`, `${S.length} spam and ${H.length} legitimate texts (2012, UK; many spam texts are prize, premium-rate and "claim now" scams). On the device only.\n`, '| Sign | On spam | On legitimate | Measured likelihood ratio |', '|---|---|---|---|'];
for (const id of all) {
  const ks = sS.filter((s) => s.has(id)).length;
  const kh = sH.filter((s) => s.has(id)).length;
  lines.push(`| ${id} | ${pct(ks, S.length)} | ${pct(kh, H.length)} | ${(((ks + 0.5) / (S.length + 1)) / ((kh + 0.5) / (H.length + 1))).toFixed(1)} |`);
}
const anyS = sS.filter((s) => [...s].some((x) => !x.startsWith('tactic:'))).length;
const anyH = sH.filter((s) => [...s].some((x) => !x.startsWith('tactic:'))).length;
lines.push(`\nAt least one lure sign: ${pct(anyS, S.length)} of spam, ${pct(anyH, H.length)} of legitimate texts.`);
lines.push(`\nLegitimate texts with a lure sign, for inspection: ${H.filter((_, i) => [...sH[i]].some((x) => !x.startsWith('tactic:'))).slice(0, 12).map((r, i) => `"${r.text.slice(0, 70)}"`).join('; ')}`);
const text = lines.join('\n');
console.log(text);
if (out) writeFileSync(out, text + '\n');
