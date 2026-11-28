"""Extract the picture sample from downloaded Synthbuster+ test shards (original bytes)."""
import collections, glob, os, sys
import pyarrow.parquet as pq

N_FAKE = int(sys.argv[1]) if len(sys.argv) > 1 else 20
OUT = os.path.join(os.environ.get('FISHY_EVAL_DATA', 'fishy-eval-data'), 'pictures')
quota = collections.Counter()
for d in ('real', 'fake'):
    os.makedirs(f'{OUT}/{d}', exist_ok=True)
    for f in glob.glob(f'{OUT}/{d}/*'):
        os.remove(f)


def ext_of(b):
    return 'jpg' if b[:3] == b'\xff\xd8\xff' else 'png' if b[:8] == b'\x89PNG\r\n\x1a\n' else 'webp' if b[8:12] == b'WEBP' else 'bin'


for path in sorted(glob.glob(os.path.join(os.environ.get('FISHY_EVAL_DATA', 'fishy-eval-data'), 'sb', 'test-*.parquet'))):
    f = pq.ParquetFile(path)
    for g in range(f.metadata.num_row_groups):
        t = f.read_row_group(g, columns=['label', 'source', 'image_id', 'image']).to_pylist()
        for r in t:
            src, label = r['source'], r['label']
            if (label == 0 and quota[src] >= 200) or (label == 1 and quota[src] >= N_FAKE):
                continue
            b = r['image']['bytes']
            with open(f'{OUT}/{"real" if label == 0 else "fake"}/{src}__{r["image_id"]}.{ext_of(b)}', 'wb') as fh:
                fh.write(b)
            quota[src] += 1
    print(os.path.basename(path), dict(quota), flush=True)
print('done', sum(quota.values()))
