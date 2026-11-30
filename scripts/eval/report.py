"""FISHY evaluation report: how often the checks catch fakes and wrongly flag real files.

    python scripts/eval/report.py <results.json> [more results.json …] [--gemini gemini.json] [--md out.md] [--model out.json]

Reads the runner's results (scripts/eval/drive.mjs), prints a Markdown report and, with --model,
fits FISHY's learned weights (a logistic regression on the laptop checks' measurements),
validated with stratified 5-fold cross-validation and across datasets.

Definitions (per dataset):
- caught: a fake whose result is "Fishy" (score ≥ 60); "flagged" adds "Suspect" (score ≥ 25).
- false alarm: a real file whose result is "Fishy" ("flagged": also "Suspect").
- AUC: how well the score ranks fakes above real files (0.5 = chance, 1 = perfect).
A result with no evidence (no sign found, Gemini off) counts as the prior, 15, i.e. "Looks OK".
"""
import argparse, json, math, collections
import numpy as np

PRIOR_SCORE = 15


def auc(scores, labels):
    """Mann–Whitney AUC with ties counted half."""
    pos = [s for s, l in zip(scores, labels) if l]
    neg = [s for s, l in zip(scores, labels) if not l]
    if not pos or not neg:
        return float('nan')
    wins = 0.0
    for p in pos:
        for n in neg:
            wins += 1 if p > n else 0.5 if p == n else 0
    return wins / (len(pos) * len(neg))


def wilson(k, n, z=1.96):
    """95% Wilson interval for a proportion, as (low, high)."""
    if n == 0:
        return (float('nan'), float('nan'))
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0, c - h), min(1, c + h))


def pct(k, n):
    lo, hi = wilson(k, n)
    return f'{100 * k / n:.0f}% ({k}/{n}; 95% CI {100 * lo:.0f}–{100 * hi:.0f}%)' if n else '–'


def score_of(r):
    return PRIOR_SCORE if r['score'] is None else r['score']


def table(rows, name):
    real = [r for r in rows if r['label'] == 'real']
    fake = [r for r in rows if r['label'] == 'fake']
    s = [score_of(r) for r in rows]
    y = [r['label'] == 'fake' for r in rows]
    caught = sum(score_of(r) >= 60 for r in fake)
    flagged = sum(score_of(r) >= 25 for r in fake)
    fa = sum(score_of(r) >= 60 for r in real)
    fa_flag = sum(score_of(r) >= 25 for r in real)
    return f'| {name} | {len(real)} / {len(fake)} | {pct(caught, len(fake))} | {pct(flagged, len(fake))} | {pct(fa, len(real))} | {pct(fa_flag, len(real))} | {auc(s, y):.2f} |'


HEAD = '| Dataset | Real / fake | Fakes caught ("Fishy") | Fakes flagged ("Fishy" or "Suspect") | Real wrongly "Fishy" | Real wrongly flagged | AUC |\n|---|---|---|---|---|---|---|'


# ---------- learned weights ----------
PIC_FEATURES = ['thumbnail', 'resaved', 'grid', 'copy_move', 'cropped_resaved', 'double_jpeg', 'aiLabel', 'aiTool', 'editedWith', 'camera']
VOICE_FEATURES = ['pitchRange', 'backgroundJump', 'breathsPerMin', 'pauseVariation', 'emptySilence', 'noiseFloor', 'flatness', 'highBand', 'speech']


def features(r):
    if r['kind'] == 'picture':
        ids = {h['id'] for h in r['hints']}
        f = r.get('facts') or {}
        return [1.0 if k in ids else 0.0 for k in PIC_FEATURES[:6]] + [1.0 if f.get(k) else 0.0 for k in PIC_FEATURES[6:]]
    m = r.get('metrics') or {}
    sp = m.get('speechSeconds') or 0
    vals = {
        'pitchRange': m.get('pitchRange'),
        'backgroundJump': m.get('backgroundJump'),
        'breathsPerMin': (m.get('breaths') or 0) / sp * 60 if sp >= 3 else None,
        'pauseVariation': m.get('pauseVariation'),
        'emptySilence': m.get('emptySilence'),
        'noiseFloor': m.get('noiseFloor'),
        'flatness': m.get('flatness'),
        'highBand': m.get('highBand'),
        'speech': m.get('speech'),
    }
    # A measurement that couldn't be made: the column's typical value plus a "missing" flag.
    out = []
    for k in VOICE_FEATURES:
        v = vals[k]
        out += [0.0 if v is None else float(v), 1.0 if v is None else 0.0]
    return out


def fit_report(rows, kind, md, model_out):
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import StratifiedKFold, cross_val_predict
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    rows = [r for r in rows if r['ok'] and r['kind'] == kind]
    if len(rows) < 40:
        return
    X = np.array([features(r) for r in rows])
    y = np.array([r['label'] == 'fake' for r in rows])
    names = PIC_FEATURES if kind == 'picture' else [f'{k}{suffix}' for k in VOICE_FEATURES for suffix in ('', '_missing')]
    model = make_pipeline(StandardScaler(), LogisticRegression(C=0.5, max_iter=2000, class_weight='balanced'))
    p = cross_val_predict(model, X, y, cv=StratifiedKFold(5, shuffle=True, random_state=7), method='predict_proba')[:, 1]
    md.append(f'\n### Learned weights ({kind}s): 5-fold cross-validation\n')
    md.append(f'- Hand-set weights AUC: {auc([score_of(r) for r in rows], list(y)):.2f}; learned weights AUC: **{auc(list(p), list(y)):.2f}** ({len(rows)} files)')
    # At the threshold where at most 5% of real files are flagged:
    real_p = np.sort(p[~y])
    thr = real_p[int(math.ceil(0.95 * len(real_p))) - 1] if len(real_p) else 1
    caught = int((p[y] > thr).sum())
    md.append(f'- At ≤5% false alarms on real files, the learned weights catch {pct(caught, int(y.sum()))} of fakes')
    # Across datasets: train on one, test on the other (does it generalise?).
    sets = sorted({r['set'] for r in rows})
    if len(sets) > 1:
        for a in sets:
            for b in sets:
                if a == b:
                    continue
                ia = np.array([r['set'] == a for r in rows])
                ib = np.array([r['set'] == b for r in rows])
                if len(set(y[ia])) < 2 or len(set(y[ib])) < 2:
                    continue
                m = model.fit(X[ia], y[ia])
                md.append(f'- Trained on {a}, tested on {b}: AUC {auc(list(m.predict_proba(X[ib])[:, 1]), list(y[ib])):.2f}')
    model.fit(X, y)
    sc, lr = model.named_steps['standardscaler'], model.named_steps['logisticregression']
    md.append('\n| Feature | Weight (log-odds per standard deviation) |\n|---|---|')
    for n_, w in sorted(zip(names, lr.coef_[0]), key=lambda t: -abs(t[1])):
        if abs(w) >= 0.05:
            md.append(f'| {n_} | {w:+.2f} |')
    if model_out:
        model_out[kind] = {'features': names, 'mean': sc.mean_.tolist(), 'scale': sc.scale_.tolist(), 'coef': lr.coef_[0].tolist(), 'intercept': float(lr.intercept_[0]), 'n': len(rows), 'cv_auc': auc(list(p), list(y)), 'threshold_5pct_fpr': float(thr)}


# ---------- calibration: each sign's likelihood ratio measured from labelled files ----------
PRIOR = 0.15
DAMPING = 0.8


def fuse(lrs):
    """FISHY's fusion (media-score.ts): supporting signs strongest first, each weaker one damped."""
    up = sorted([x for x in lrs if x >= 1], reverse=True)
    down = [x for x in lrs if x < 1]
    lo = math.log(PRIOR / (1 - PRIOR)) + sum(DAMPING ** k * math.log(x) for k, x in enumerate(up)) + sum(math.log(x) for x in down)
    return max(1, min(99, round(100 / (1 + math.exp(-lo)))))


def gemini_lr_old(g):
    a, n = g['assessment'], g['signs']
    if a == 'likely_ai':
        return min(6, 3 * 1.3 ** max(0, n - 1))
    if a == 'likely_edited':
        return min(4, 2 * 1.3 ** max(0, n - 1))
    if a == 'unclear':
        return 1 + 0.3 * n
    return 0.7


def measure_lrs(rows, key):
    """LR = P(sign | fake) / P(sign | real), add-one smoothed, kept within [0.5, 8]."""
    real = [r for r in rows if r['label'] == 'real']
    fake = [r for r in rows if r['label'] == 'fake']
    ids = {k for r in rows for k in key(r)}
    out = {}
    for i in ids:
        kf = sum(i in key(r) for r in fake)
        kr = sum(i in key(r) for r in real)
        out[i] = min(8.0, max(0.5, ((kf + 1) / (len(fake) + 2)) / ((kr + 1) / (len(real) + 2))))
    return out


def hint_ids(r):
    return {h['id'] for h in r['hints']}


def g_key(r):
    g = r.get('g')
    return {g['assessment']} if g and g['assessment'] != 'error' else set()


def calibrate(rows, md, hint_lr_old):
    """Two-fold: measure on one half, score the other half old vs new; then measure on everything."""
    import random
    rows = [r for r in rows if r['ok']]
    rng = random.Random(7)
    folds = [[], []]
    for lab in ('real', 'fake'):
        rs = [r for r in rows if r['label'] == lab]
        rng.shuffle(rs)
        for i, r in enumerate(rs):
            folds[i % 2].append(r)
    old_s, new_s, ys, old_g, new_g, ys_g = [], [], [], [], [], []
    for a, b in ((0, 1), (1, 0)):
        lr = measure_lrs(folds[a], hint_ids)
        glr = measure_lrs([r for r in folds[a] if g_key(r)], g_key)
        for r in folds[b]:
            y = r['label'] == 'fake'
            old_s.append(fuse([hint_lr_old.get(h, 1.5) for h in hint_ids(r)]))
            new_s.append(fuse([lr.get(h, 1) for h in hint_ids(r)]))
            ys.append(y)
            if g_key(r):
                old_g.append(fuse([hint_lr_old.get(h, 1.5) for h in hint_ids(r)] + [gemini_lr_old(r['g'])]))
                new_g.append(fuse([lr.get(h, 1) for h in hint_ids(r)] + [glr.get(r['g']['assessment'], 1)]))
                ys_g.append(y)

    def line(name, s_old, s_new, y):
        n_r, n_f = sum(not v for v in y), sum(y)
        fl = lambda s: f"{pct(sum(x >= 25 for x, v in zip(s, y) if v), n_f)} / {pct(sum(x >= 25 for x, v in zip(s, y) if not v), n_r)}"
        md.append(f'| {name} | {auc(s_old, y):.2f} → **{auc(s_new, y):.2f}** | {fl(s_old)} | {fl(s_new)} |')

    md.append('\n### Calibrated weights, tested on files they were not measured on (2-fold)\n')
    md.append('| Scored with | AUC hand-set → measured | Hand-set: fakes flagged / real flagged | Measured: fakes flagged / real flagged |\n|---|---|---|---|')
    line('Laptop signs', old_s, new_s, ys)
    if ys_g:
        line('Laptop signs + Gemini', old_g, new_g, ys_g)
    full = measure_lrs(rows, hint_ids)
    gfull = measure_lrs([r for r in rows if g_key(r)], g_key)
    md.append('\nWeights measured on all files (FISHY ships these rounded, and more conservative where the sample is small; the exact values are in extension/src/lib/media-score.ts): ' + ', '.join(f'{k} ×{v:.1f}' for k, v in sorted(full.items())) + '; Gemini: ' + ', '.join(f'{k} ×{v:.1f}' for k, v in sorted(gfull.items())))
    return full, gfull


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('results', nargs='+')
    ap.add_argument('--md')
    ap.add_argument('--model')
    a = ap.parse_args()
    rows = [r for f in a.results for r in json.load(open(f, encoding='utf-8'))]
    errors = [r for r in rows if not r['ok']]
    rows_ok = [r for r in rows if r['ok']]
    md = ['## Laptop checks only (Gemini off)\n', HEAD]
    by_set = collections.defaultdict(list)
    for r in rows_ok:
        by_set[(r['kind'], r['set'])].append(r)
    for (kind, s), rs in sorted(by_set.items()):
        md.append(table(rs, f'{s} ({kind}s)'))
    if errors:
        md.append(f'\n{len(errors)} files could not be read and are left out: ' + ', '.join(sorted({e["error"][:60] for e in errors})[:5]))
    # Per source (generator / attack), fakes only.
    for (kind, s), rs in sorted(by_set.items()):
        src = collections.defaultdict(list)
        for r in rs:
            if r['label'] == 'fake':
                src[r['source']].append(r)
        if len(src) > 1:
            md.append(f'\n**{s}: fakes flagged by source** (\"Fishy\" or \"Suspect\")\n\n| Source | Flagged |\n|---|---|')
            for k, v in sorted(src.items()):
                md.append(f'| {k} | {pct(sum(score_of(r) >= 25 for r in v), len(v))} |')
        # What fired, on real vs fake.
        hint = collections.Counter()
        for r in rs:
            for h in {h['id'] for h in r['hints']}:
                hint[(h, r['label'])] += 1
        nr, nf = sum(r['label'] == 'real' for r in rs), sum(r['label'] == 'fake' for r in rs)
        if hint:
            md.append(f'\n**{s}: how often each sign fired**\n\n| Sign | On real files | On fakes | Measured likelihood ratio |\n|---|---|---|---|')
            for h in sorted({k[0] for k in hint}):
                kr, kf = hint[(h, 'real')], hint[(h, 'fake')]
                lr = ((kf + 0.5) / (nf + 1)) / ((kr + 0.5) / (nr + 1))
                md.append(f'| {h} | {kr}/{nr} | {kf}/{nf} | {lr:.1f} |')
    # ---------- with Gemini (the subset that was also sent to Gemini) ----------
    with_g = [r for r in rows_ok if r.get('g')]
    if with_g:
        md.append('\n## With Gemini (the hybrid FISHY users get)\n')
        md.append('The same subset scored three ways: the laptop checks alone, Gemini alone ("likely AI" or "likely edited" counts as caught), and both together (FISHY\'s score).\n')
        md.append('| Dataset | Real / fake | Laptop only: fakes flagged / real flagged | Gemini alone: fakes caught / real flagged | FISHY (both): fakes caught ("Fishy") | FISHY: fakes flagged ("Fishy" or "Suspect") | FISHY: real wrongly flagged | AUC laptop → FISHY | Gemini errors |')
        md.append('|---|---|---|---|---|---|---|---|---|')
        by = collections.defaultdict(list)
        for r in with_g:
            by[(r['kind'], r['set'])].append(r)
        for (kind, s), rs in sorted(by.items()):
            ok = [r for r in rs if r['g']['assessment'] != 'error']
            err = len(rs) - len(ok)
            real = [r for r in ok if r['label'] == 'real']
            fake = [r for r in ok if r['label'] == 'fake']
            gpos = lambda r: r['g']['assessment'] in ('likely_ai', 'likely_edited')
            gs = lambda r: PRIOR_SCORE if r['g']['score'] is None else r['g']['score']
            lap = f"{pct(sum(score_of(r) >= 25 for r in fake), len(fake))} / {pct(sum(score_of(r) >= 25 for r in real), len(real))}"
            gem = f"{pct(sum(gpos(r) for r in fake), len(fake))} / {pct(sum(gpos(r) for r in real), len(real))}"
            y = [r['label'] == 'fake' for r in ok]
            a1 = auc([score_of(r) for r in ok], y)
            a2 = auc([gs(r) for r in ok], y)
            md.append(f"| {s} ({kind}s) | {len(real)} / {len(fake)} | {lap} | {gem} | {pct(sum(gs(r) >= 60 for r in fake), len(fake))} | {pct(sum(gs(r) >= 25 for r in fake), len(fake))} | {pct(sum(gs(r) >= 25 for r in real), len(real))} | {a1:.2f} → {a2:.2f} | {err} |")
            src = collections.defaultdict(list)
            for r in fake:
                src[r['source']].append(r)
            if len(src) > 1:
                md.append(f'\n**{s}, with Gemini: fakes flagged by source**\n\n| Source | Flagged by FISHY |\n|---|---|')
                for k, v in sorted(src.items()):
                    md.append(f'| {k} | {pct(sum(gs(r) >= 25 for r in v), len(v))} |')
                md.append('')
    # ---------- Gemini Nano on the device (runs where the browser had Nano) ----------
    with_nano = [r for r in rows_ok if r.get('g') and r['g'].get('nano') is not None and r['g']['assessment'] != 'error']
    if with_nano:
        md.append('\n## Gemini Nano on the device\n')
        md.append("Run in Chrome with Gemini Nano available, through Firebase AI Logic's hybrid mode (`PREFER_ON_DEVICE`). Nano reads every picture first; the cloud is asked for a second opinion only when Nano is unsure or the laptop's checks disagree with it.\n")
        md.append('| Dataset | Real / fake | Nano alone: fakes caught / real flagged | Answered on the device alone | Cloud second opinion asked | Hybrid (final answer): fakes caught / real flagged | FISHY (both): fakes flagged / real flagged |')
        md.append('|---|---|---|---|---|---|---|')
        byn = collections.defaultdict(list)
        for r in with_nano:
            byn[(r['kind'], r['set'])].append(r)
        pos = lambda a: a in ('likely_ai', 'likely_edited')
        for (kind, s), rs in sorted(byn.items()):
            real = [r for r in rs if r['label'] == 'real']
            fake = [r for r in rs if r['label'] == 'fake']
            local = sum(r['g']['source'] == 'on_device' for r in rs)
            esc = sum(bool(r['g'].get('escalated')) for r in rs)
            gs = lambda r: PRIOR_SCORE if r['g']['score'] is None else r['g']['score']
            md.append(
                f"| {s} ({kind}s) | {len(real)} / {len(fake)} "
                f"| {pct(sum(pos(r['g']['nano']['assessment']) for r in fake), len(fake))} / {pct(sum(pos(r['g']['nano']['assessment']) for r in real), len(real))} "
                f"| {local} of {len(rs)} | {esc} of {len(rs)} "
                f"| {pct(sum(pos(r['g']['assessment']) for r in fake), len(fake))} / {pct(sum(pos(r['g']['assessment']) for r in real), len(real))} "
                f"| {pct(sum(gs(r) >= 25 for r in fake), len(fake))} / {pct(sum(gs(r) >= 25 for r in real), len(real))} |"
            )
    # The hand-set weights, read from media-score.ts.
    import re, pathlib
    src = pathlib.Path(__file__).resolve().parents[2] / 'extension/src/lib/media-score.ts'
    hand = {m.group(1): float(m.group(2)) for m in re.finditer(r'^\s+(\w+): ([\d.]+),', src.read_text(encoding='utf-8'), re.M)}
    calibrated = {}
    for kind in ('picture', 'voice'):
        kr = [r for r in rows_ok if r['kind'] == kind]
        if len(kr) >= 40:
            md.append(f'\n## Calibrating the {kind} weights\n')
            calibrated[kind] = calibrate(kr, md, hand)
    model_out = {} if a.model else None
    for kind in ('picture', 'voice'):
        fit_report(rows_ok, kind, md, model_out)
    text = '\n'.join(md)
    print(text)
    if a.md:
        open(a.md, 'w', encoding='utf-8').write(text + '\n')
    if a.model:
        model_out['calibrated'] = {k: {'hints': v[0], 'gemini': v[1]} for k, v in calibrated.items()}
        json.dump(model_out, open(a.model, 'w'), indent=1)


if __name__ == '__main__':
    main()
