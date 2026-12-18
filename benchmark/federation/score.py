"""Score only after retrieval is complete. Public output has ranks and aggregate counts."""
import json,sys,hashlib,math
from pathlib import Path
assert hashlib.sha256(Path('normalized.json').read_bytes()).hexdigest()=='86c18bb38d38773e3714bd1f487798a82e9265c3fe516d70a1d1c470e3532517'
truth=json.loads(Path('normalized.json').read_text())
runs=[json.loads(line) for line in open(sys.argv[1])]
assert len(runs)==len(truth)==74
assert len({r['id'] for r in runs})==74
def interval(k,n):
    p=k/n
    z=1.96
    d=1+z*z/n
    a=(p+z*z/(2*n))/d
    b=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
    return [round(a-b,4),round(a+b,4)]
def summary(xs):
    n=len(xs)
    stats={}
    for key in xs[0]['rank']:
        ranks=[x['rank'][key] for x in xs]
        hits=sum(0<i<=50 for i in ranks)
        stats[key]=dict(ten=sum(0<i<=10 for i in ranks),fifty=hits,any=sum(bool(i) for i in ranks),interval=interval(hits,n))
        assert stats[key]['ten']<=hits<=stats[key]['any']<=n
    def compare(before,after):
        pairs=[(0<x['rank'][before]<=50,0<x['rank'][after]<=50) for x in xs]
        return dict(gained=pairs.count((False,True)),lost=pairs.count((True,False)))
    return dict(n=n,required=math.ceil(.95*n),results=stats,challenge=compare('topic','academic'),semantic=compare('lexical','academic'))
cases=[]
providers={}
for g,r in zip(truth,runs):
    assert g['id']==r['id'] and g['targets']
    rank={k:next((i+1 for i,ids in enumerate(v) if set(ids).intersection(g['targets'])),0) for k,v in r['arms'].items()}
    cases.append(dict(id=g['id'],rank=rank,pool=len(r['arms']['academic']),unavailable=[p+' '+route for p,route,_,error in r['requests'] if error]))
    for p,route,n,err in r['requests']:
        t=providers.setdefault(p,dict(lists=0,failed=0,empty=0))
        t['lists']+=1;t['failed']+=int(err);t['empty']+=int(not err and not n)
report=dict(providers=providers,cases=cases)
for label,prefix,count in [('HealthVer','H',34),('EvidenceInference','E',40)]:
    group=[x for x in cases if x['id'].startswith(prefix)]
    assert len(group)==count
    report[label]=s=summary(group)
    print(label,s['n'],s['challenge'],s['semantic'])
    for k,v in s['results'].items():print(k,v['ten'],v['fifty'],v['any'])
print(providers)
output=Path(sys.argv[2]) if len(sys.argv)>2 else Path(__file__).with_name('results.json')
if output.exists():assert json.loads(output.read_text())==report
else:output.write_text(json.dumps(report,separators=(',',':'))+'\n')
