#!/usr/bin/env python3
"""
Polite, cached Wikipedia fetcher for content research.

  python3 scripts/wiki.py source "List of WWE Intercontinental Champions"   # raw wikitext
  python3 scripts/wiki.py links  "Royal Rumble match" [--section "Dates"]   # [[links]] in order
  python3 scripts/wiki.py grep   "Royal Rumble (1992)" "Repo Man"           # lines containing text
  python3 scripts/wiki.py exists "Shane Douglas"                            # resolves redirects -> canonical title
  python3 scripts/wiki.py prefetch "WrestleMania 21" "WrestleMania 22" ...  # caches many pages, 10 per request

All responses are cached in .cache/wiki so repeated lookups never hit the
network. Requests are serialised with a lock file, spaced >= 1.5s apart and
back off on HTTP 429 (Wikipedia rate-limits shared IPs hard).
"""
import fcntl, json, os, re, sys, time, urllib.parse, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, '.cache', 'wiki')
os.makedirs(CACHE, exist_ok=True)
UA = 'JobberTriviaContentTool/0.1 (independent fan trivia project; content verification; low volume)'
LOCK = os.path.join(CACHE, '.lock')
STAMP = os.path.join(CACHE, '.last')


def _cache_path(kind, title):
    safe = re.sub(r'[^A-Za-z0-9._-]+', '_', title)[:150]
    return os.path.join(CACHE, f'{kind}__{safe}.json')


def _get(url):
    with open(LOCK, 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        delay = 20
        for attempt in range(9):
            try:
                last = float(open(STAMP).read()) if os.path.exists(STAMP) else 0
            except Exception:
                last = 0
            wait = 1.5 - (time.time() - last)
            if wait > 0:
                time.sleep(wait)
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
            try:
                with urllib.request.urlopen(req, timeout=40) as r:
                    body = r.read().decode('utf-8')
                open(STAMP, 'w').write(str(time.time()))
                return 200, body
            except urllib.error.HTTPError as e:
                open(STAMP, 'w').write(str(time.time()))
                if e.code == 429:
                    sys.stderr.write(f'[wiki] 429 rate limited, sleeping {delay}s (attempt {attempt+1})\n')
                    time.sleep(delay)
                    delay = min(delay * 1.6, 120)
                    continue
                return e.code, ''
            except Exception as e:  # network hiccup
                sys.stderr.write(f'[wiki] error {e}, retrying\n')
                time.sleep(5)
        return 429, ''


def page(title):
    """Returns dict(title, source, redirect_from) or None if missing."""
    p = _cache_path('page', title)
    if os.path.exists(p):
        return json.load(open(p))
    t = urllib.parse.quote(title.replace(' ', '_'), safe='')
    code, body = _get(f'https://en.wikipedia.org/w/rest.php/v1/page/{t}?redirect=true')
    if code != 200:
        out = None if code == 404 else {'error': code}
        if code == 404:
            json.dump(None, open(p, 'w'))
        return out
    d = json.loads(body)
    src = d.get('source', '')
    m = re.match(r'#REDIRECT\s*\[\[([^\]|#]+)', src, re.I)
    if m:
        target = m.group(1).strip()
        res = page(target)
        if res and 'error' not in res:
            res = dict(res)
            res['redirect_from'] = title
        json.dump(res, open(p, 'w'))
        return res
    res = {'title': d.get('title', title), 'source': src}
    json.dump(res, open(p, 'w'))
    return res


def prefetch(titles, chunk=10):
    """Caches many pages in a few requests (the action API takes up to 50 titles a call), which
    keeps well clear of Wikipedia's per-request rate limit. Pages already cached are skipped."""
    todo = [t for t in dict.fromkeys(titles) if not os.path.exists(_cache_path('page', t))]
    for i in range(0, len(todo), chunk):
        part = todo[i:i + chunk]
        q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'formatversion': '2', 'prop': 'revisions',
                                    'rvprop': 'content', 'rvslots': 'main', 'redirects': '1', 'titles': '|'.join(part)})
        code, body = _get(f'https://en.wikipedia.org/w/api.php?{q}')
        if code != 200:
            sys.stderr.write(f'[wiki] prefetch failed ({code}) for {part}\n')
            continue
        d = json.loads(body).get('query', {})
        hop = {x['from']: x['to'] for x in d.get('normalized', []) + d.get('redirects', [])}
        pages = {p['title']: p for p in d.get('pages', [])}
        for t in part:
            final = t
            for _ in range(5):
                if final not in hop:
                    break
                final = hop[final]
            p = pages.get(final)
            if p is None:
                continue
            if p.get('missing'):
                json.dump(None, open(_cache_path('page', t), 'w'))
                continue
            revs = p.get('revisions') or []
            if not revs:  # response was split; a later run picks it up
                continue
            res = {'title': final, 'source': revs[0]['slots']['main']['content']}
            json.dump(res, open(_cache_path('page', final), 'w'))
            if final != t:
                json.dump(dict(res, redirect_from=t), open(_cache_path('page', t), 'w'))
        print(f'cached {min(i + chunk, len(todo))}/{len(todo)}', flush=True)


def pageviews(title, start='20251101', end='20261101'):
    p = _cache_path('pv', title)
    if os.path.exists(p):
        return json.load(open(p))
    t = urllib.parse.quote(title.replace(' ', '_'), safe='')
    url = f'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/{t}/monthly/{start}/{end}'
    code, body = _get(url)
    if code != 200:
        val = None
    else:
        items = json.loads(body).get('items', [])
        val = round(sum(i['views'] for i in items) / max(1, len(items)))
    json.dump(val, open(p, 'w'))
    return val


def section(src, name):
    if not name:
        return src
    m = re.search(r'\n(=+)\s*[^\n]*' + re.escape(name) + r'[^\n]*?\1', src, re.I)
    if not m:
        return ''
    level = len(m.group(1))
    rest = src[m.end():]
    end = re.search(r'\n={1,%d}[^=\n][^\n]*={1,%d}\s*\n' % (level, level), rest)
    return rest[: end.start()] if end else rest


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    cmd, title = sys.argv[1], sys.argv[2]
    args = sys.argv[3:]
    if cmd == 'pageviews':
        print(json.dumps(pageviews(title)))
        return
    if cmd == 'prefetch':
        prefetch([title, *args])
        return
    res = page(title)
    if res is None:
        print('MISSING')
        sys.exit(2)
    if 'error' in res:
        print(f"ERROR {res['error']}")
        sys.exit(3)
    if cmd == 'exists':
        print(res['title'])
        return
    sec = ''
    if '--section' in args:
        sec = args[args.index('--section') + 1]
    src = section(res['source'], sec)
    if cmd == 'source':
        print(src)
    elif cmd == 'links':
        seen = []
        for m in re.finditer(r'\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]', src):
            seen.append(m.group(1).strip() + (f'  |  {m.group(2)}' if m.group(2) else ''))
        print('\n'.join(seen))
    elif cmd == 'grep':
        needle = args[0].lower()
        for line in src.split('\n'):
            if needle in line.lower():
                print(line[:400])
    else:
        print('unknown command')


if __name__ == '__main__':
    main()
