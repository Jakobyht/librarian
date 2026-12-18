"""New HealthVer queries. Use all prior fit/test texts exclusively as a blocklist."""
import csv,zipfile,io,json,re,collections,hashlib,sys,ahocorasick
from pathlib import Path
src,previous,trec=map(Path,sys.argv[1:4])
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
def digest(s):return hashlib.sha256(norm(s).encode()).hexdigest()
assert hashlib.file_digest(open(src/'hv.zip','rb'),'sha256').hexdigest()=='97fa2d3cc7a09132f35d1f3126b54e49b2d719e65f5ad398a69bee9c061b0558'
with zipfile.ZipFile(src/'hv.zip') as f:
    def rows(split):return list(csv.DictReader(io.TextIOWrapper(f.open('HealthVer-master/data/healthver_'+split+'.csv'))))
    old,dev,train=map(rows,('test','dev','train'))
used={norm(x['claim']) for x in old+dev}
used.update(norm(x[0]) for x in json.load(open(previous/'fit.json')))
for name in ['claims_dev.jsonl','claims_train.jsonl']:
    used.update(norm(json.loads(x)['claim']) for x in open(src/name))
used.update(norm(x['claim']) for x in json.load(open(src/'unseen.json')))
seen={norm(x['evidence']) for x in dev+old}
groups={}
for r in train:
    k=norm(r['claim'])
    if k and k not in used and r['label']!='Neutral':groups.setdefault(k,[]).append(r)
negative=[k for k in sorted(groups,key=digest) if any(x['label']=='Refutes' for x in groups[k])]
other=[k for k in sorted(groups,key=digest) if k not in negative]
print('Unused opposing claims',len(negative),'others',len(other),flush=True)
keys=negative[:128]+other[:64]
assert not used.intersection(keys)
snips={norm(r['evidence']) for k in keys for r in groups[k] if len(norm(r['evidence']))>=60}
matcher=ahocorasick.Automaton()
for s in snips:matcher.add_word(s,s)
matcher.make_automaton()
hits=collections.defaultdict(set)
for line in open(trec):
    title,ident,_,_,body=json.loads(line)
    for _,s in matcher.iter(norm(title+' '+body)):hits[s].add(ident)
claims=[]
for k in keys:
    rows=groups[k]
    r=rows[0]
    row=dict(id=r['id'],claim=r['claim'],question=r['question'],topic=r['topic_ip'],labels={},passages={},seen={})
    for z in rows:
        l=z['label']
        s=norm(z['evidence'])
        t=sorted(hits[s])
        row['labels'].setdefault(l,[]).extend(t if len(t)==1 else [])
        row['passages'].setdefault(l,[]).extend(t)
        row['seen'][l]=row['seen'].get(l,False) or s in seen
    claims.append(row)
for l in ['Refutes','Supports']:
    g=[x for x in claims if l in x['labels']]
    print(l,len(g),sum(bool(x['labels'][l]) for x in g),sum(bool(x['passages'][l]) for x in g),'previous passages',sum(x['seen'][l] for x in g))
Path('gold.json').write_text(json.dumps(claims))
Path('blind.json').write_text(json.dumps([{k:r[k] for k in ('claim','question','id')} for r in claims]))
