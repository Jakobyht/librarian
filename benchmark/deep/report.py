"""Score frozen files only. Publish ranks and counts without paper or claim text."""
from pathlib import Path
import json,hashlib,collections,random,math
def read(file):return json.loads(Path(file+'.json').read_text())
def check(f,h):assert hashlib.sha256(Path(f).read_bytes()).hexdigest()==h
check('gold.json','b9dd70ba600889701a692cec71a52d74b23952c7bcf9f349ee34baf258ac2ce6')
check('test-pairs.json','76bd79ac868e635dfce2730b9b89bd863718ceda1488835dd05cf15ac2616d14')
gold={g['id']:g for g in read('gold')}
for id,keys in read('../federate/diagnostic-gold').items():
    assert id not in gold
    gold[id]=dict(against=keys,topic=id,support=[])
def ranks(a,targets):
    return [i for i,k in enumerate(a,1) if k in targets]
def grouped(rows):
    clusters=collections.defaultdict(list)
    for r in rows:clusters[gold[r['id']]['topic']].append(r)
    blocks=[(len(v),sum(bool(r['hits'][-1]) for r in v),sum(bool(r['base']) for r in v)) for v in clusters.values()]
    rand=random.Random(23)
    samples=[]
    for i in range(5000):
        ns,fin,old=zip(*rand.choices(blocks,k=len(blocks)))
        samples.append((sum(fin)-sum(old))/sum(ns))
    return dict(topics=len(blocks),delta95=[round(sorted(samples)[i],4) for i in [125,4874]])
def score(name):
    data=collections.defaultdict(list)
    for line in open(name+'.jsonl'):
        x=json.loads(line);case=x['id'];g=gold[case]
        stages=x['stages'];targets=set(g['against']);support=set(g['support'])
        assert targets
        for i,k in enumerate([5000,500,100,30,10]):
            assert len(stages[i])==len(set(stages[i]))==k
            if i:assert set(stages[i]).issubset(stages[i-1])
        def hits(key,n):return len(ranks(x[key][:n],targets))
        a=dict(id=case,total=len(targets),hits=[len(ranks(stage,targets)) for stage in stages],
          support=len(support),support10=len(ranks(stages[-1],support)),top=ranks(stages[-1],targets),
          base=hits('lexical',10),wide=hits('lexical',5000),dense=hits('meaning',5000),
          dense10=hits('meaning',10),uncued=hits('uncued',10),leads=len(x['leads']),flagged=hits('leads',10))
        if x['ctx']:a.update(ask=hits('asked',10),askWide=hits('asked',5000))
        data[name+('Question' if x['ctx'] else '')].append(a)
    results={}
    for key,cases in data.items():
        n=len(cases)
        assert len({c['id'] for c in cases})==n==dict(health=80,trial=60,prior=34)[name]
        def count(k):return sum(bool(r[k]) for r in cases)
        def total(k):return sum(r[k] for r in cases)
        def compare(k,j=-1):return [sum(bool(r['hits'][j]) and not r[k] for r in cases),sum(not r['hits'][j] and bool(r[k]) for r in cases)]
        stats=dict(n=n,required=math.ceil(.95*n),corpus=x['count'],stages=[sum(bool(r['hits'][j]) for r in cases) for j in range(5)],
          papers=[sum(r['hits'][j] for r in cases) for j in range(5)],targets=total('total'),multi=sum(r['total']>1 for r in cases),
          support=count('support'),support10=count('support10'),base=count('base'),wide=count('wide'),dense=count('dense'),dense10=count('dense10'),
          lexicalChange=compare('base'),poolChange=compare('wide',0),uncued=count('uncued'),cueChange=compare('uncued'),leads=total('leads'),flagged=total('flagged'),
          both=sum(bool(r['support10'] and r['top']) for r in cases),**grouped(cases))
        if key.endswith('Question'):stats.update(ask=count('ask'),askWide=count('askWide'))
        print(key,stats)
        results[key]=dict(stats=stats,cases=cases)
    return results
report={'screen':read('screen-result')}
for name in ['health','trial','prior']:report.update(score(name))
assert len(report)==6
target=Path(__file__).with_name('results.json')
if target.exists():assert read(str(target)[:-5])==report
else:target.write_text(json.dumps(report,separators=(',',':'))+'\n')
