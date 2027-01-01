"""Download an explicit training/holdout split of 2022 World Cup games."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import os
import time
from urllib.request import urlopen, Request
import gzip

REVISION = '4b73468fc5b0f1950f9f66fada70ad3a4f9327cb'
BASE = f'https://raw.githubusercontent.com/hudl/open-data/{REVISION}/data/'
CACHE = Path(os.environ.get('STATSBOMB_CACHE', Path(__file__).resolve().parents[2] / 'tmp' / 'statsbomb'))


def download(relative):
    path = CACHE / (relative.replace('/', '-') if not relative.startswith('matches/') else 'matches.json')
    if path.exists() and path.stat().st_size > 2000:
        return path
    for attempt in range(4):
        try:
            request = Request(BASE + relative, headers={'Accept-Encoding': 'gzip'})
            with urlopen(request, timeout=80) as response:
                data = response.read()
                if response.headers.get('Content-Encoding') == 'gzip':
                    data = gzip.decompress(data)
            if not data.strip().startswith(b'[') or not data.strip().endswith(b']'):
                raise ValueError('Download is not JSON')
            path.write_bytes(data)
            print(path.name, len(data), flush=True)
            return path
        except Exception as exc:
            print('Retry', relative, str(exc), flush=True)
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def split():
    CACHE.mkdir(parents=True, exist_ok=True)
    matches = json.loads(download('matches/43/106.json').read_bytes())
    matches.sort(key=lambda x: x['match_id'])
    tests = [m for m in matches if 788 in (m['home_team']['home_team_id'], m['away_team']['away_team_id'])]
    tests.sort(key=lambda m: m['match_id'] != 3869486)
    trains = [m for m in matches if m not in tests and m['match_status_360'] == 'available']
    return tests, trains[:14]


if __name__ == '__main__':
    test, train = split()
    order = test[:1] + train[:4] + test[1:] + train[4:]
    paths = [f"{kind}/{m['match_id']}.json" for m in order for kind in ('events', 'three-sixty')]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(download, paths))
