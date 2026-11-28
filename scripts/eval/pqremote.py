"""Read selected columns / rows of a remote parquet file over HTTP range requests."""
import io, sys, urllib.request, collections
import pyarrow.parquet as pq


class HttpFile(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        req = urllib.request.Request(url, method='HEAD')
        with urllib.request.urlopen(req) as r:
            self.size = int(r.headers['Content-Length'])
            self.url = r.url  # follow the redirect once
        self.pos = 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos

    def readinto(self, b):
        n = len(b)
        if self.pos >= self.size or n == 0:
            return 0
        end = min(self.size, self.pos + n) - 1
        req = urllib.request.Request(self.url, headers={'Range': f'bytes={self.pos}-{end}'})
        with urllib.request.urlopen(req) as r:
            data = r.read()
        b[:len(data)] = data
        self.pos += len(data)
        return len(data)


def open_remote(url):
    return pq.ParquetFile(io.BufferedReader(HttpFile(url), buffer_size=1 << 20))


if __name__ == '__main__':
    base, split, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
    for i in range(n):
        url = f'https://huggingface.co/datasets/{base}/resolve/main/data/{split}-{i:05d}-of-{n:05d}.parquet'
        f = open_remote(url)
        t = f.read(columns=['label', 'source'])
        print(i, f.metadata.num_row_groups, collections.Counter(zip(t.column('label').to_pylist(), t.column('source').to_pylist())), flush=True)
