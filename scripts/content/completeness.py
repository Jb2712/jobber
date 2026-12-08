"""Completeness audit: lists names linked in a question's source table (within its year range)
that no answer covers, so missing correct answers can be added. Review output by hand.
Usage: python3 scripts/content/completeness.py [question-id ...]"""
import json, glob, re, subprocess, sys, unicodedata
CFG = {  # id: (page, section, from_year, to_year)
 'mens-royal-rumble-winners': ('Royal Rumble match', 'Dates, venues, and winners', 1988, 2026),
 'womens-royal-rumble-winners-2018-2025': ('Royal Rumble match', 'Dates, venues, and winners', 2018, 2025),
 'mens-money-in-the-bank-winners-2005-2024': ('Money in the Bank ladder match', 'Matches', 2005, 2024),
 'womens-money-in-the-bank-winners-2017-2024': ('Money in the Bank ladder match', 'Matches', 2017, 2024),
 'king-of-the-ring-winners-1985-2024': ('King of the Ring tournament', 'List of winners', 1985, 2024),
 'wwe-2k-cover-stars': ('WWE 2K', 'Cover stars', 2013, 2025),
 'd-generation-x-members': ('D-Generation X', 'Members', 1997, 2010),
 'wwe-divas-champions': ('List of WWE Divas Champions', 'Title history', 2008, 2016),
 'nxt-champions-2012-2023': ('List of NXT Champions', 'Title history', 2012, 2023),
 'ecw-brand-champions-2006-2010': ('List of ECW World Heavyweight Champions', 'Reigns', 2006, 2010),
 'raw-womens-champions-2016-2023': ("List of WWE Women's Champions", 'Title history', 2016, 2023),
 'four-horsemen-members': ('The Four Horsemen (professional wrestling)', 'Members', 1985, 1999),
 'ministry-of-darkness-members': ('The Ministry of Darkness', 'Members', 1998, 1999),
 'wwf-champions-1980s': ('List of WWE Champions', 'Title history', 1980, 1989),
 'wwf-champions-attitude-era': ('List of WWE Champions', 'Title history', 1997, 2001),
 'undisputed-champions-2001-2002': ('List of WWE Champions', 'Title history', 2001, 2002),
 'andre-the-giant-battle-royal-winners': ('André the Giant Memorial Trophy', 'Winners', 2014, 2022),
 'nation-of-domination-members': ('Nation of Domination', 'Members', 1996, 1998),
 'universal-champions-2016-2023': ('WWE Universal Championship', 'Reigns', 2016, 2023),
 'smackdown-womens-champions-2016-2023': ("List of Women's World Champions (WWE)", 'Title history', 2016, 2023),
 'nxt-womens-champions-2013-2023': ("List of NXT Women's Champions", 'Title history', 2013, 2023),
 'undertaker-wrestlemania-opponents': ('The Streak (professional wrestling)', 'Results', 1991, 2020),
 'european-champions': ('List of WWE European Champions', 'Title history', 1997, 2002),
 'intercontinental-champions-1980s': ('List of WWE Intercontinental Champions', 'Title history', 1980, 1989),
 'wcw-world-heavyweight-champions': ('List of WCW World Heavyweight Champions', 'Title history', 1991, 2001),
 'ecw-world-champions-original': ('List of ECW World Heavyweight Champions', 'Reigns', 1992, 2001),
 'nxt-north-american-champions-2018-2023': ('List of NXT North American Champions', 'Title history', 2018, 2023),
 'judgment-day-members': ('The Judgment Day (professional wrestling)', 'Members', 2022, 2024),
 'wyatt-family-members': ('The Wyatt Family', 'Members', 2012, 2017),
 'us-champions-2020-2024': ('List of WWE United States Champions', 'Title history', 2020, 2024),
 'intercontinental-champions-2010s': ('List of WWE Intercontinental Champions', 'Title history', 2010, 2019),
 'womens-champions-1998-2010': ("List of WWE Women's Champions (1956–2010)", 'Title history', 1998, 2010),
 'cruiserweight-champions-2002-2007': ('WWE Cruiserweight Championship', 'Reigns', 2002, 2007),
 'nwo-members-wcw': ('New World Order (professional wrestling)', 'Members', 1996, 2000),
 'bloodline-members-2020-2024': ('The Bloodline (professional wrestling)', 'Members', 2020, 2024),
 'nexus-members': ('The Nexus (professional wrestling)', 'Members', 2010, 2011),
 'light-heavyweight-champions': ('WWF Light Heavyweight Championship', 'Reigns', 1997, 2001),
 'corporation-members': ('The Corporation (professional wrestling)', 'Members', 1998, 1999),
 'wcw-united-states-champions': ('List of WCW United States Heavyweight Champions', 'Title history', 1991, 2001),
 'cruiserweight-champions-2016-2022': ('WWE Cruiserweight Championship (2016–2022)', 'Reigns', 2016, 2022),
 'world-heavyweight-champions-2002-2013': ('World Heavyweight Championship (WWE, 2002–2013)', 'Reigns', 2002, 2013),
 'wwf-womens-champions-1984-1995': ("List of WWE Women's Champions (1956–2010)", 'Title history', 1984, 1995),
 'intercontinental-champions-1990s': ('List of WWE Intercontinental Champions', 'Title history', 1990, 1999),
}
def norm(s): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).strip()
def section(src, name):
    m = re.search(r'^(=+)\s*' + re.escape(name) + r'\s*=+\s*$', src, re.M)
    if not m: return None
    lvl = len(m.group(1)); rest = src[m.end():]
    e = re.search(r'^={1,%d}[^=].*?=+\s*$' % lvl, rest, re.M)
    return rest[:e.start()] if e else rest
qs = {q['id']: q for f in glob.glob('content/questions/*.json') for q in json.load(open(f))}
for qid, (page, sec, y1, y2) in CFG.items():
    if len(sys.argv) > 1 and qid not in sys.argv[1:]: continue
    q = qs.get(qid)
    if not q: continue
    src = subprocess.run(['python3', 'scripts/wiki.py', 'source', page], capture_output=True, text=True).stdout
    body = section(src, sec)
    if body is None: print(f'## {qid}: section "{sec}" not found'); continue
    known = set()
    for a in q['answers']:
        for x in [a['name'], a.get('wiki', ''), *a['aliases']]:
            if x: known.add(norm(x))
    rows = re.split(r'\n\|-|\n\*', body)
    gaps = {}
    for r in rows:
        years = [int(y) for y in re.findall(r'\b(19[5-9]\d|20[0-3]\d)\b', r)]
        if years and not any(y1 <= y <= y2 for y in years): continue
        for target, label in re.findall(r'\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]', r):
            if re.search(r'\d{3,}|File:|Category:|^(WWE|WWF|WCW|NXT|ECW|AEW|TNA|NWA)\b|, |match|Match|WrestleMania|Championship|Raw|SmackDown|^[a-z]', target): continue
            if norm(target) in known or (label and norm(label) in known): continue
            gaps.setdefault(target.strip(), label or '')
    print(f'## {qid} ({len(q["answers"])} answers): ' + (' | '.join(sorted(gaps)) if gaps else 'no gaps'))
