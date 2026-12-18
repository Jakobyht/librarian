"""Exploratory miss audit after scoring. Compare title matches and prepare a closed-corpus control."""
import json,re,zipfile,csv,io,collections
from pathlib import Path
def clean(s):return re.sub('[^0-9a-z]','',s.lower())
def read(p):return json.loads(Path(p).read_text())
claims={r['id']:r['claim'] for r in read('queries.json')}
with zipfile.ZipFile('../fresh/hv.zip') as archive:
    original={'H'+x['id']:x['question'] for x in csv.DictReader(io.TextIOWrapper(archive.open('HealthVer-master/data/healthver_train.csv')))}
targets={r['id']:set(r['targets']) for r in read('normalized.json') if r['id'].startswith('H')}
reverse={k:i for i,t in targets.items() for k in t}
docs=collections.defaultdict(set);titles=collections.defaultdict(set)
with zipfile.ZipFile('../evidence/tc.zip') as z:
    for line in z.open('trec-covid/corpus.jsonl'):
        row=json.loads(line);m=row['metadata'];u=(m.get('url') or '').lower()
        keys={'pmid:'+str(m.get('pubmed_id'))}
        keys.update('doi:'+t.rstrip(';') for t in re.findall(r'doi.org/(10\.[^\s]+)',u))
        keys.update('pmc:'+t for t in re.findall('pmc[0-9]+',u))
        for k in keys.intersection(reverse):
            i=reverse[k]
            docs[i].add(row['_id'])
            title=clean(row['title'])
            if len(title)>=40:titles[i].add(title)
assert len(docs)==34
extra=0
for i in targets:
    groups=[read(f) for f in Path('cache').glob(i+'-*.json')]
    if not any(set(x['keys'])&targets[i] for g in groups for x in g['rows']):
        extra+=any(clean(x['title']) in titles[i] for g in groups for x in g['rows'])
print('Additional exact title matches among external API misses',extra)
Path('context.json').write_text(json.dumps([dict(id=i,claim=claims[i],question=original[i]) for i in targets]))
Path('diagnostic-gold.json').write_text(json.dumps({i:sorted(v) for i,v in docs.items()}))
