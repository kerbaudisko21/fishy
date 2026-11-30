// Runs FISHY's evaluation page (extension/eval) in headless Chrome over a labelled dataset and
// saves the results as JSON. See scripts/eval/README.md.
//
//   node scripts/eval/drive.mjs <dataDir> <set: pictures|voice> <out.json> [cdpPort=9350] [vitePort=4324]
//
// Expects the eval Vite server on vitePort and Chrome with --remote-debugging-port=cdpPort.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dataDir, set, out, cdpPort = '9350', vitePort = '4324'] = process.argv.slice(2);
if (!dataDir || !set || !out) throw new Error('usage: drive.mjs <dataDir> <pictures|voice> <out.json>');

// Folders: pictures/{real,fake}/<source>__<id>.<ext>; voice/<corpus>/{real,fake}/[<attack>__]<file>.
const entries = [];
const walk = (dir, corpus) => {
  for (const label of ['real', 'fake']) {
    const d = join(dir, label);
    let names = [];
    try {
      names = readdirSync(d);
    } catch {
      continue;
    }
    for (const n of names.sort()) {
      const p = join(d, n);
      if (!statSync(p).isFile()) continue;
      const source = n.includes('__') ? n.split('__')[0] : label === 'real' ? 'bonafide' : 'unknown';
      entries.push({ path: p.replaceAll('\\', '/'), label, source, set: corpus });
    }
  }
};
if (set === 'pictures') walk(join(dataDir, 'pictures'), process.env.SET_NAME ?? 'synthbuster');
else if (set === 'video') walk(join(dataDir, 'video'), process.env.SET_NAME ?? 'video');
else for (const corpus of readdirSync(join(dataDir, 'voice'))) if (statSync(join(dataDir, 'voice', corpus)).isDirectory()) walk(join(dataDir, 'voice', corpus), corpus);
// GEMINI_PER_CLASS=n also asks Gemini about n real and n fake files per dataset, spread evenly over
// the sources (generators / attacks), in a fixed order. GEMINI_ONLY=1 keeps just those files.
const perClass = Number(process.env.GEMINI_PER_CLASS ?? 0);
if (perClass) {
  const groups = new Map();
  for (const e of entries) {
    const k = `${e.set}|${e.label}`;
    if (!groups.has(k)) groups.set(k, new Map());
    const bySource = groups.get(k);
    if (!bySource.has(e.source)) bySource.set(e.source, []);
    bySource.get(e.source).push(e);
  }
  for (const bySource of groups.values()) {
    const lists = [...bySource.values()];
    let picked = 0;
    for (let round = 0; picked < perClass && lists.some((l) => l.length > round); round++) {
      for (const l of lists) {
        if (l[round] && picked < perClass) {
          l[round].gemini = true;
          picked++;
        }
      }
    }
  }
  if (process.env.GEMINI_ONLY) entries.splice(0, entries.length, ...entries.filter((e) => e.gemini));
  console.log(`${entries.filter((e) => e.gemini).length} files also go to Gemini`);
}
const manifest = join(dataDir, `manifest-${set}.json`).replaceAll('\\', '/');
writeFileSync(manifest, JSON.stringify(entries));
console.log(`${entries.length} files`);

const page = (await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pend = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) {
    pend.get(m.id)(m);
    pend.delete(m.id);
  }
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true })).result?.result?.value;
await send('Page.navigate', { url: `http://localhost:${vitePort}/eval/index.html?manifest=${encodeURIComponent(manifest)}&gap=${process.env.GAP ?? 7000}` });
let last = -1;
for (;;) {
  await new Promise((r) => setTimeout(r, 3000));
  const s = await ev('window.__eval && { done: window.__eval.done, total: window.__eval.total, finished: window.__eval.finished }');
  if (s && s.done !== last) {
    last = s.done;
    process.stdout.write(`\r${s.done}/${s.total}   `);
  }
  if (s?.finished) break;
}
const results = await ev('window.__eval.results');
writeFileSync(out, JSON.stringify(results, null, 1));
console.log(`\nsaved ${results.length} results to ${out}`);
ws.close();
