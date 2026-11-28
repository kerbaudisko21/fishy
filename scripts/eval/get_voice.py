"""Sample voice clips: ASVspoof 2019 LA (eval) and Deepfake-Eval-2024 audio (test)."""
import collections, csv, os, random, sys, urllib.request, urllib.parse
from pqremote import open_remote

N = int(sys.argv[1]) if len(sys.argv) > 1 else 100
OUT = os.path.join(os.environ.get('FISHY_EVAL_DATA', 'fishy-eval-data'), 'voice')

# The label files: Deepfake-Eval-2024's test protocol and ASVspoof 2019 LA's eval protocol.
os.makedirs(OUT, exist_ok=True)
for name, url in [('df24_test.csv', 'https://huggingface.co/datasets/xxuan-speech/Deepfake-Eval-2024-Protocals/resolve/main/df24_test_protocol.csv'),
                  ('asv_protocol.txt', 'https://huggingface.co/datasets/SpeechAntiSpoofingBenchmarks/ASVspoof2019_LA/resolve/main/protocols/ASVspoof2019.LA.cm.eval.trl.txt')]:
    if not os.path.exists(f'{OUT}/{name}'):
        urllib.request.urlretrieve(url, f'{OUT}/{name}')

# ---- ASVspoof 2019 LA: walk row groups spread over the shards until N real and N spoofed.
got = collections.Counter()
attacks = collections.Counter()
ATTACK = {l.split()[1]: l.split()[3] for l in open(f'{OUT}/asv_protocol.txt', encoding='utf-8') if l.strip()}
f = None
for shard in range(9):
    f = open_remote(f'https://huggingface.co/datasets/SpeechAntiSpoofingBenchmarks/ASVspoof2019_LA/resolve/main/data/test-{shard:05d}-of-00009.parquet')
    for g in range(0, f.metadata.num_row_groups, 16):
        t = f.read_row_group(g, columns=['path', 'audio', 'label', 'notes']).to_pylist()
        for r in t:
            real = r['label'] == 0
            key = 'real' if real else 'fake'
            if got[key] >= N:
                continue
            attack = ATTACK.get(os.path.splitext(os.path.basename(r['path']))[0], '?')
            if not real and attacks[attack] >= max(1, N // 13 + 1):
                continue
            d = f'{OUT}/asvspoof/{key}'
            os.makedirs(d, exist_ok=True)
            name = ('' if real else attack + '__') + os.path.basename(r['audio']['path'] or r['path'])
            with open(f'{d}/{name}', 'wb') as fh:
                fh.write(r['audio']['bytes'])
            got[key] += 1
            if not real:
                attacks[attack] += 1
        print('asvspoof', shard, g, dict(got), flush=True)
        if got['real'] >= N and got['fake'] >= N:
            break
    if got['real'] >= N and got['fake'] >= N:
        break
print('asvspoof attacks', dict(attacks))

# ---- Deepfake-Eval-2024: N real and N fake source recordings (the protocol labels segments; a
# source's segments all share its label).
rows = list(csv.DictReader(open(f'{OUT}/df24_test.csv', encoding='utf-8')))
label = {}
for x in rows:
    label[x['Filename'].rsplit('_', 1)[0]] = x['Ground Truth']
rng = random.Random(7)
for want in ('Real', 'Fake'):
    ids = sorted(k for k, v in label.items() if v == want)
    rng.shuffle(ids)
    d = f'{OUT}/df24/{want.lower()}'
    os.makedirs(d, exist_ok=True)
    ok = 0
    for i in ids:
        if ok >= N:
            break
        url = 'https://huggingface.co/datasets/xxuan-speech/Deepfake-Eval-2024-audio/resolve/main/audio-data/audio-data/' + urllib.parse.quote(i) + '.mp3'
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                b = r.read()
        except Exception as e:  # missing file: skip
            continue
        if len(b) > 25_000_000:
            continue
        open(f'{d}/{i}.mp3', 'wb').write(b)
        ok += 1
    print('df24', want, ok, flush=True)
print('done')
