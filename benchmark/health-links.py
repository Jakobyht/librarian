"""Reproduce the original links and lock a disjoint claim split before scoring."""
import csv,zipfile,io,json,re,collections,hashlib,sys
from pathlib import Path
src=Path(sys.argv[1])
assert hashlib.file_digest(open(src/'hv.zip','rb'),'sha256').hexdigest()=='97fa2d3cc7a09132f35d1f3126b54e49b2d719e65f5ad398a69bee9c061b0558'
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
with zipfile.ZipFile(src/'hv.zip') as f:
    def rows(split):return list(csv.DictReader(io.TextIOWrapper(f.open('HealthVer-master/data/healthver_'+split+'.csv'))))
    old,dev,train=map(rows,('test','dev','train'))
used={norm(x['claim']) for x in old+train}
for name in ['claims_dev.jsonl','claims_train.jsonl']:
    used.update(norm(json.loads(x)['claim']) for x in open(src/name))
used.update(norm(x['claim']) for x in json.load(open(src/'unseen.json')))
new=[x for x in dev if norm(x['claim']) not in used]
print('Excluded',len(set(x['claim'] for x in dev))-len(set(x['claim'] for x in new)),flush=True)
snips={norm(r['evidence']) for r in old+new if r['label']!='Neutral' and len(norm(r['evidence']))>=60}
import ahocorasick
matcher=ahocorasick.Automaton()
for s in snips:matcher.add_word(s,s)
matcher.make_automaton()
hits=collections.defaultdict(set)
for line in open(sys.argv[2]):
    title,ident,_,_,body=json.loads(line)
    for _,s in matcher.iter(norm(title+' '+body)):hits[s].add(ident)
for part,data in [('audit',old),('fresh',new)]:
    claims={}
    for r in data:
        if r['label']=='Neutral':continue
        row=claims.setdefault(r['claim'],dict(claim=r['claim'],question=r['question'],topic=r['topic_ip'],id=r['id'],labels={},issues={},passages={}))
        label=r['label']
        targets=row['labels'].setdefault(label,[])
        issue=row['issues'].setdefault(label,collections.Counter())
        s=norm(r['evidence'])
        found=hits[s]
        row['passages'].setdefault(label,[]).extend(sorted(found))
        if len(found)==1:targets.extend(found)
        else:issue['short' if len(s)<60 else 'ambiguous' if found else 'unmatched']+=1
    if part=='audit':assert {k:r['labels'] for k,r in claims.items()}==json.load(open(src/'health.json'))
    print(part,len(claims),len({x['topic'] for x in claims.values()}),[(l,sum(l in x['labels'] for x in claims.values()),sum(bool(x['labels'].get(l)) for x in claims.values())) for l in ['Refutes','Supports']])
    Path(part+'.json').write_text(json.dumps(list(claims.values())))
    Path(part+'-pairs.json').write_text(json.dumps([[r['claim'],r['evidence'],r['label']] for r in data]))
# Disjoint claims and exact passages for fitting the passage screen.
seen={norm(r['evidence']) for r in dev+old}
held={norm(r['claim']) for r in dev+old}
fit=[[r['claim'],r['evidence'],r['label']] for r in train if norm(r['evidence']) not in seen and norm(r['claim']) not in held]
Path('fit.json').write_text(json.dumps(fit))
print('Training pairs',len(fit))
