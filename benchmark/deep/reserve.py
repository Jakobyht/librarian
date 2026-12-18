"""Private cache. Selection is deterministic, independent of all retrieval ranks."""
import csv,json,hashlib,io,re,zipfile,collections,ahocorasick
from pathlib import Path
def sha(x):return hashlib.sha256(x.encode()).hexdigest()
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
def read(path):return json.loads(Path(path+'.json').read_text())
def write(name,obj):
    data=json.dumps(obj,separators=(',',':'))
    Path(name+'.json').write_text(data)
    print(name,len(obj),sha(data))
seen={norm(x[0]) for x in read('../semantic/fit')}
for f in ['../fresh/unseen','../passage/blind','../semantic/fresh','../federate/queries']:
    seen.update(norm(r['claim']) for r in read(f))
for f in ['claims_train','claims_dev']:
    seen.update(norm(json.loads(x)['claim']) for x in open('../fresh/'+f+'.jsonl'))
with zipfile.ZipFile('../fresh/hv.zip') as archive:
    def data(part):return list(csv.DictReader(io.TextIOWrapper(archive.open('HealthVer-master/data/healthver_'+part+'.csv'))))
    past=data('test')+data('dev');train=data('train')
seen.update(norm(r['claim']) for r in past)
prior_evidence={norm(r['evidence']) for r in past}
groups=collections.defaultdict(list)
for r in train:
    k=norm(r['claim'])
    if k and k not in seen:groups[k].append(r)
matcher=ahocorasick.Automaton()
for group in groups.values():
    for r in group:
        e=norm(r['evidence'])
        if len(e)>=60 and r['label']!='Neutral':matcher.add_word(e,e)
matcher.make_automaton()
hits=collections.defaultdict(set)
for line in open('../evidence/trec.jsonl'):
    title,key,_,_,body=json.loads(line)
    for _,e in matcher.iter(norm(title+' '+body)):hits[e].add(key)
def refs(rows,label):
    return sorted({next(iter(v)) for r in rows if r['label']==label and len(v:=hits[norm(r['evidence'])])==1})
candidates=collections.defaultdict(list)
for k in sorted(groups,key=lambda x:sha('deep-1'+x)):
    rows=groups[k]
    if refs(rows,'Refutes'):candidates[rows[0]['topic_ip']].append(k)
ordered=sorted((j,sha('topic-1'+t),k) for t,keys in candidates.items() for j,k in enumerate(keys))
queries=[];gold=[];pairs=[];held=set();evidence=set()
for _,_,k in ordered[:80]:
    rows=groups[k];r=rows[0];ident='H'+r['id']
    queries.append(dict(id=ident,claim=r['claim'],question=r['question']))
    held.add(k)
    gold.append(dict(id=ident,topic=r['topic_ip'],against=refs(rows,'Refutes'),support=refs(rows,'Supports'),
        reused=any(norm(x['evidence']) in prior_evidence for x in rows if x['label']=='Refutes')))
    for x in rows:
        pairs.append([x['claim'],x['evidence'],x['label']]);evidence.add(norm(x['evidence']))
print('Eligible',len(ordered),'topics',len(candidates),'multiple',sum(len(g['against'])>1 for g in gold),'reuse',sum(g['reused'] for g in gold))
assert len(queries)==80
test=set(open('../federate/test.txt').read().split())
used={key.lower() for row in read('../federate/normalized') for key in row['targets']}
labels=collections.defaultdict(set);snips=collections.defaultdict(list)
for r in csv.DictReader(open('../federate/annotations_merged.csv')):
    if r['Valid Label']=='True' and r['Valid Reasoning']=='True':
        labels[r['PromptID']].add(r['Label Code']);snips[r['PromptID']].append(r['Annotations'])
prompts=sorted(csv.DictReader(open('../federate/prompts_merged.csv')),key=lambda r:sha('trial-1'+r['PromptID']))
def form(x,sign):
    i,c,o=(x[k].strip() for k in ('Intervention','Comparator','Outcome'))
    if not all([i,c,o]) or len(i+c+o)>160:return ''
    return f"Compared with {c}, {i} significantly {'decreased' if sign=='1' else 'increased'} {o}."
for x in prompts:
    l=labels[x['PromptID']];pmc='PMC'+x['PMCID'];pid='pmc:'+pmc.lower()
    if x['PMCID'] not in test or l not in ({'-1'},{'1'}) or pid in used:continue
    claim=form(x,next(iter(l)))
    if not claim or norm(claim) in seen|held:continue
    held.add(norm(claim));used.add(pid)
    ident='E'+x['PromptID']
    queries.append(dict(id=ident,claim=claim,question=''))
    gold.append(dict(id=ident,topic=pmc,against=[pmc],support=[]))
    if len(queries)==140:break
assert len(queries)==len(held)==140 and not held&seen
write('queries',queries);write('gold',gold);write('test-pairs',pairs)
# Exclude held-out claim texts AND annotated evidence from fitting.
fit=[];dupes=set()
def add(q,t,label):
    if not q or not t or norm(q) in held or norm(t) in evidence:return
    key=(norm(q),norm(t))
    if key in dupes:return
    dupes.add(key);fit.append([q,t,label])
for x in train:
    add(x['claim'],x['evidence'],x['label'])
for x in prompts:
    pid=x['PromptID'];l=labels[pid]
    if x['PMCID'] in test or len(l)!=1:continue
    t=next((s for s in snips[pid] if 60<=len(s)<=550 and not re.search(r'[\t\n]',s)),None)
    if not t:continue
    for direction in ('1','-1'):
        add(form(x,direction),t,'Null' if '0' in l else 'Refutes' if direction in l else 'Supports')
write('fit',fit)
print('Test label counts',collections.Counter(x[2] for x in pairs),'Fit labels',collections.Counter(x[2] for x in fit))
