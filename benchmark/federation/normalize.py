"""Repair delimiter punctuation in TREC metadata and verify aliases with NCBI. Scoring only."""
import json,urllib.parse,urllib.request,time,hashlib
from pathlib import Path
assert hashlib.sha256(Path('gold.json').read_bytes()).hexdigest()=='93d79689828f358094956b98ff05d302385f5edf39c82b14e137b8d869fbb2b7'
rows=json.loads(Path('gold.json').read_text())
for row in rows:
    row['targets']=sorted({s.rstrip(';') for s in row['targets']})
ids=sorted({t[4:] for r in rows if r['id'].startswith('H') for t in r['targets'] if t.startswith('doi:')})
file=Path('doi-aliases.json')
if not file.exists():
    url='https://pmc.ncbi.nlm.nih.gov/tools/idconv/api/v1/articles/?'+urllib.parse.urlencode(dict(ids=','.join(ids),idtype='doi',format='json',tool='LibrarianResearch'))
    file.write_bytes(urllib.request.urlopen(url,timeout=45).read())
for rec in json.loads(file.read_text())['records']:
    if rec.get('status')=='error':continue
    for row in rows:
        if 'doi:'+rec['requested-id'].lower() not in row['targets']:continue
        row['targets']=sorted(set(row['targets'])|{k+':'+str(rec[f]).lower() for f,k in [('pmid','pmid'),('pmcid','pmc')] if rec.get(f)})
s=json.dumps(rows,separators=(',',':'))
Path('normalized.json').write_text(s)
print('Normalized references',hashlib.sha256(s.encode()).hexdigest())
