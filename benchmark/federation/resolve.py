"""Crosswalk reference identifiers separately from retrieval. Never sent to a search engine."""
import json,urllib.parse,urllib.request,collections,hashlib,time
from pathlib import Path
rows=json.loads(Path('references.json').read_text())
for kind in ['pmc','pmid','doi']:
    ids=sorted({key.split(':',1)[1] for r in rows if not any(t.startswith('doi:') for t in r['targets']) for key in r['targets'] if key.startswith(kind+':')})
    if not ids:continue
    for start in range(0,len(ids),70):
        p=Path('map-'+kind+'-'+str(start)+'.json')
        if not p.exists():
            url='https://pmc.ncbi.nlm.nih.gov/tools/idconv/api/v1/articles/?'+urllib.parse.urlencode(dict(ids=','.join(ids[start:start+70]),format='json',tool='LibrarianResearch'))
            p.write_bytes(urllib.request.urlopen(url,timeout=40).read())
            time.sleep(1)
        for record in json.loads(p.read_bytes())['records']:
            ref=kind+':'+record['requested-id']
            links={key+':'+str(record[k]) for k,key in [('pmid','pmid'),('pmcid','pmc'),('doi','doi')] if record.get(k)}
            for r in rows:
                if ref in r['targets']:r['targets']=sorted(set(r['targets'])|links)
for r in rows:r['targets']=sorted({t.lower() for t in r['targets']})
s=json.dumps(rows,separators=(',',':'))
Path('gold.json').write_text(s)
print('Gold',hashlib.sha256(s.encode()).hexdigest())
print('Reference identifiers',collections.Counter(t.split(':')[0] for r in rows for t in r['targets']))
