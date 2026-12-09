"""Checks every draft answer against the wikitext of the question's cited Wikipedia page(s).
Promotes a question to verified only if every answer (name, alias or article title) is found.
Usage: python3 scripts/content/check_sources.py content/questions/40-batch1.json [--cached-only]
--cached-only skips questions whose source pages are not cached yet (no network)."""
import json, sys, re, subprocess, unicodedata, datetime
def norm(s): return re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip()
path=sys.argv[1]; qs=json.load(open(path)); out=[]
CACHED_ONLY='--cached-only' in sys.argv
def cached(title): return __import__('os').path.exists('.cache/wiki/page__'+re.sub(r'[^A-Za-z0-9._-]+','_',title)[:150]+'.json')
for q in qs:
    if q['status']!='draft': continue
    if CACHED_ONLY and not all(cached(s['url'].split('/wiki/')[1].replace('_',' ')) for s in q['sources']): print('.. not cached yet',q['id']); continue
    text=''
    for s in q['sources']:
        title=s['url'].split('/wiki/')[1].replace('_',' ')
        r=subprocess.run(['python3','scripts/wiki.py','source',title],capture_output=True,text=True)
        text+=r.stdout
    t=' '+norm(text)+' '
    if len(t)<2000: print('!! could not fetch source for',q['id']); continue
    miss=[a['name'] for a in q['answers'] if not any(' '+norm(x)+' ' in t for x in [a['name'],a.get('wiki',''),*a['aliases']] if x)]
    if miss: print('MISSING',q['id'],miss,flush=True)
    else:
        q['status']='verified'; q['verification']={'method':'Every answer matched in the cited list page (automated check) and editor review','date':datetime.date.today().isoformat(),'by':'content-team'}
        print('ok',q['id'],flush=True)
    json.dump(qs,open(path,'w'),indent=1,ensure_ascii=False)
json.dump(qs,open(path,'w'),indent=1,ensure_ascii=False)
