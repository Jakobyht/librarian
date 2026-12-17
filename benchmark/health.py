"""Link only unique normalized evidence passages. Never search using the answer."""
import csv,zipfile,io,json,re,collections,hashlib
from pathlib import Path
assert hashlib.file_digest(open('hv.zip','rb'),'sha256').hexdigest()=='97fa2d3cc7a09132f35d1f3126b54e49b2d719e65f5ad398a69bee9c061b0558'
normalize=lambda s:re.sub('[^a-z0-9]','',s.lower())
with zipfile.ZipFile('hv.zip') as f:
 rows=list(csv.DictReader(io.TextIOWrapper(f.open('HealthVer-master/data/healthver_test.csv'))))
snips={normalize(r['evidence']) for r in rows if r['label'] in ['Supports','Refutes'] and len(normalize(r['evidence']))>=60}
head=collections.defaultdict(list);hits=collections.defaultdict(list)
for s in snips: head[s[:12]].append(s)
for line in open('trec.jsonl'):
 title,ident,_,_,body=json.loads(line)
 text=normalize(title+' '+body)
 for i in range(len(text)-59):
  h=text[i:i+12]
  if h in head:
   for s in head[h]:
    if text.startswith(s,i):hits[s].append(ident)
out={}
for r in rows:
 if r['label']=='Neutral':continue
 data=out.setdefault(r['claim'],{})
 group=data.setdefault(r['label'],[])
 values=set(hits[normalize(r['evidence'])])
 if len(values)==1:group.extend(values)
print('Matched',sum(bool(x) for x in hits.values()),len(snips))
print([(label,sum(label in g for g in out.values()),sum(bool(g.get(label)) for g in out.values())) for label in ['Supports','Refutes']])
json.dump(out,open('health.json','w'))
