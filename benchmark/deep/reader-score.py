"""Report transfer to a second untouched set. This comparison was added after the main study."""
import json,collections,hashlib
from pathlib import Path
def data(n):return json.loads(Path(n+'.json').read_text())
def rows(n):return list(map(json.loads,open(n+'.jsonl')))
assert hashlib.sha256(Path('extra-targets.json').read_bytes()).hexdigest()=='5d90a65eaf43b12557baaff5619ee555609c0c3bad4cc6845bc186f90ec24834'
gold={g['id']:g for g in data('extra-targets')}
assert len(gold)==40 and not set(gold)&{x['id'] for x in data('gold')}
orig=rows('reader');result=rows('nli')
assert len(orig)==len(result)==80
combined={}
for ctx in [False,True]:
    cases=[]
    for a,b in zip(orig,result):
        assert (a['id'],a['ctx'])==(b['id'],b['ctx'])
        if ctx!=a['ctx']:continue
        targets=set(gold[a['id']]['against'])
        slots=[k for k,t in a['rows']]
        assert len(set(b['top']))==10 and b['top'][:5]==a['baseline'][:5] and set(b['top'])<=set(slots)
        def pos(keys):return next((i+1 for i,t in enumerate(keys) if t in targets),0)
        cases.append(dict(id=a['id'],pool=pos(a['pool']),thirty=pos(slots),before=pos(a['baseline']),after=pos(b['top'])))
    assert len({c['id'] for c in cases})==40
    stats={k:sum(bool(x[k]) for x in cases) for k in ['pool','thirty','before','after']}
    stats.update(gained=sum(bool(x['after']) and not x['before'] for x in cases),lost=sum(bool(x['before']) and not x['after'] for x in cases))
    combined['context' if ctx else 'claim']=dict(cases=cases,stats=stats)
    print(ctx,stats)
labels=data('extra-pairs');pred=data('nli-pairs')
assert len(labels)==len(pred)==349
confusion={name:[sum(y==name and v==j for (_,_,y),v in zip(labels,pred)) for j in range(3)] for name in ['Refutes','Supports','Neutral']}
print(confusion)
combined['pairLabels']=['Refutes','Supports','Neutral'];combined['confusion']=confusion
target=Path(__file__).with_name('reader.json')
if target.exists():assert json.loads(target.read_text())==combined
else:target.write_text(json.dumps(combined,separators=(',',':'))+'\n')
