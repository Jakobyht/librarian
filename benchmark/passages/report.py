"""Score complete outputs. Raw passages, claim text and model inputs stay in the local cache."""
import json,sys,hashlib,random,collections,math,io,csv,zipfile,re
from pathlib import Path
base=Path(__file__).resolve().parent
for filename in [base/'frozen.sha256',base.parent/'discovery.sha256',base.parent/'frozen.sha256']:
    for line in filename.read_text().splitlines():
        sha,name=line.split('  ')
        assert hashlib.file_digest(open(base.parents[1]/name,'rb'),'sha256').hexdigest()==sha
def read(name):return json.loads(Path(name).read_text())
def lines(name):return [json.loads(l) for l in open(name)]
def clean(x):return re.sub('[^a-z0-9]','',x.lower())
def first(rank,refs):return next((i+1 for i,k in enumerate(rank) if k in refs),0)
def clustered(group):
    # Resample whole topics to keep claims from the same question together.
    d=collections.defaultdict(list)
    for x in group:d[x['topic']].append(int(bool(x['mixed']))-int(bool(x['old'])))
    totals=[(sum(v),len(v)) for v in d.values()]
    rand=random.Random(44)
    def once():
        a,b=zip(*rand.choices(totals,k=len(totals)))
        return sum(a)/sum(b)
    sample=sorted(once() for _ in range(5000))
    return dict(topics=len(d),delta95=[round(sample[i],5) for i in [125,4874]])
def summary(group):
    def n(key,limit=99999):return sum(0<x[key]<=limit for x in group)
    stats=dict(n=len(group),**{k:n(k) for k in ('old','mixed','covered','passage','context','oldAny','mixedAny','contextAny','question','overlap')})
    stats['gains']=sum(bool(x['mixed']) and not x['old'] for x in group)
    stats['losses']=sum(bool(x['old']) and not x['mixed'] for x in group)
    stats['curve']={str(k):n('depth',k) for k in [10,50,100,200,500,1000,5000]}
    stats.update(clustered(group))
    if 'med' in group[0]:
        stats.update(previous10=n('original',10),before10=n('mixed',10),med10=n('med',10),medOverlap10=n('overlap',10),med1=n('med',1))
    return stats
def health(stem,gold,logs):
    records=read(gold);runs=lines(stem+'-ranked.jsonl');pairs=lines(stem+'-pairs.jsonl')
    old=lines(logs)
    fresh=stem=='blind'
    med=lines('blind-med.jsonl') if fresh else None
    assert len(records)==len(runs)==len(pairs)==len(old)==(192 if fresh else 159)
    if fresh:assert len(med)==len(records),'Wait for all biomedical comparisons'
    with zipfile.ZipFile(sys.argv[1]) as f:
        csvfile='HealthVer-master/data/healthver_'+('train' if fresh else 'dev')+'.csv'
        texts=collections.defaultdict(list)
        for r in csv.DictReader(io.TextIOWrapper(f.open(csvfile))):
            texts[clean(r['claim']),r['label']].append(clean(r['evidence']))
    cases=[];budgets=[];scored=0
    for i,(r,x,p,b) in enumerate(zip(runs,records,pairs,old)):
        assert r['id']==x['id']==p['id']==b['id']
        a=r['old'];v=r['shortlist'];w=len(a)
        assert [y['key'] for y in b['pool']]==a and len(set(a))==w==len(set(v))==len(v)==len(r['contextual'])
        assert [t[0] for t in p['pairs']]==v
        order=v
        if fresh:
            assert med[i]['id']==x['id']
            order=med[i]['order']
            assert len(order)==len(set(order)) and set(order)=={k for k,_,s,_ in p['pairs'] if s}
            scored+=len(order)
        for label,refs in x['labels'].items():
            if label=='Refutes':budgets.append(w)
            alt=x['passages'][label]
            # Require a full segment inside a label or vice versa, minimum 60 alphanumerics.
            snippets=texts[clean(x['claim']),label]
            overlap={k for k,_,s,_ in p['pairs'] if k in refs and any(min(len(clean(s)),len(t))>=60 and (t in clean(s) or clean(s) in t) for t in snippets)}
            c=dict(id=r['id'],topic=x['topic'],direction=label,budget=w,covered=bool(refs),old=first(a,refs),mixed=first(v,refs),
                passage=first(r['passage'][:w],refs),depth=first(r['passage'],refs),context=first(r['contextual'],refs),
                question=first(r['question'],refs),oldAny=first(a,alt),mixedAny=first(v,alt),contextAny=first(r['contextual'],alt),overlap=first(order,overlap))
            if fresh:c.update(original=first(b['new'][:10],refs),med=first(order,refs))
            cases.append(c)
    stats={l:summary([r for r in cases if r['direction']==l]) for l in ['Refutes','Supports']}
    stats['budget']=[min(budgets),sorted(budgets)[len(budgets)//2],max(budgets)]
    stats['scored']=scored
    if not fresh:assert stats['Refutes']['old']==21
    return dict(stats=stats,cases=cases)
def external(name):
    gold=read(name+'-gold.json');rows=lines(name+'-ranked.jsonl')
    assert len(rows)==len(gold)==dict(climate=407,pubmed=1000,qasper=1294)[name]
    stats={};cases=[]
    for r,x in zip(rows,gold):
        assert r['id']==x['id']
        pos=first(r['passage'],x['targets'])
        cases.append(dict(id=x['id'],group=x['group'],rank=pos))
    for label in ['all']+sorted({x['group'] for x in cases}):
        rr=[r['rank'] for r in cases if label=='all' or r['group']==label]
        stats[label]=dict(n=len(rr),top1=rr.count(1),top10=sum(0<i<=10 for i in rr),top50=sum(0<i<=50 for i in rr))
    return dict(stats=stats,cases=cases)
report={k:external(k) for k in ['climate','pubmed','qasper']}
report['development']=health('development',sys.argv[2]+'/fresh.json',sys.argv[2]+'/fresh.jsonl')
report['fresh']=health('blind','gold.json','baseline.jsonl')
for name,v in report.items():print(name,v['stats'])
target=base/'results.json'
if '--write' in sys.argv:target.write_text(json.dumps(report,separators=(',',':'))+'\n')
else:assert read(target)==report
