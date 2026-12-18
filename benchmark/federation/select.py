"""Prepare private queries and a separate reference file. Run in a private cache."""
import csv,json,hashlib,io,re,zipfile,collections,ahocorasick
from pathlib import Path
def sha(x):return hashlib.sha256(x.encode()).hexdigest()
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
def read(path):return json.loads(Path(path).read_text())
for file,digest in [
 ('annotations_merged.csv','a5dd1a3583e5105a0f77d3e1c695008879859425c9a93dfbc07054ef462e0255'),
 ('prompts_merged.csv','0d70d9e1e78d113fdbbd4919310eab7768d6a328368f7d8f9d5a3b48f99c25d3'),
 ('test.txt','4fe6c633ba8f077a68a8feea48d4408c1749175e1c46f2b77d96727d291ef9d8'),
 ('../evidence/tc.zip','120f42a7864d2214234537733c0d2c6684e42fdfafff2c5eacf98afca6656aa0'),
 ('../fresh/hv.zip','97fa2d3cc7a09132f35d1f3126b54e49b2d719e65f5ad398a69bee9c061b0558')]:
    assert hashlib.file_digest(open(file,'rb'),'sha256').hexdigest()==digest
seen={norm(x[0]) for x in read('../semantic/fit.json')}
for f in ['../fresh/unseen.json','../passage/blind.json','../semantic/fresh.json']:
    seen.update(norm(r['claim']) for r in read(f))
for f in ['claims_train','claims_dev']:
    seen.update(norm(json.loads(x)['claim']) for x in open('../fresh/'+f+'.jsonl'))
with zipfile.ZipFile('../fresh/hv.zip') as archive:
    def data(part):return list(csv.DictReader(io.TextIOWrapper(archive.open('HealthVer-master/data/healthver_'+part+'.csv'))))
    past=data('test')+data('dev')
    seen.update(norm(r['claim']) for r in past)
    past_ev={norm(r['evidence']) for r in past}
    groups=collections.defaultdict(list)
    for r in data('train'):
        key=norm(r['claim'])
        if key and key not in seen and r['label']=='Refutes' and len(norm(r['evidence']))>=60:groups[key].append(r)
matcher=ahocorasick.Automaton()
for group in groups.values():
    for r in group:
        e=norm(r['evidence'])
        matcher.add_word(e,e)
matcher.make_automaton()
hits=collections.defaultdict(list)
with zipfile.ZipFile('../evidence/tc.zip') as archive:
    for line in archive.open('trec-covid/corpus.jsonl'):
        d=json.loads(line)
        for e in {e for _,e in matcher.iter(norm(d['title']+' '+d['text']))}:
            m=d['metadata']
            keys=set()
            if re.fullmatch('[1-9][0-9]*',str(m.get('pubmed_id') or '')):keys.add('pmid:'+str(m['pubmed_id']))
            url=m.get('url') or ''
            for pmc in re.findall(r'PMC[0-9]+',url):keys.add('pmc:'+pmc)
            for doi in re.findall(r'doi.org/(10\.[^\s]+)',url):keys.add('doi:'+doi.lower())
            hits[e].append((d['_id'],keys))
queries=[];gold=[];used=set();topics=set()
def save(id,claim,targets,topic,seenEvidence):
    assert norm(claim) not in seen
    seen.add(norm(claim))
    queries.append(dict(id=id,claim=claim))
    gold.append(dict(id=id,targets=sorted(targets),topic=topic,seenEvidence=seenEvidence))
for k in sorted(groups,key=lambda s:sha('federated-v1'+s)):
    rows=groups[k];r=rows[0];topic=r['topic_ip']
    if topic in topics:continue
    links=[hits[norm(x['evidence'])] for x in rows]
    keys=set().union(*(t[0][1] for t in links if len(t)==1))
    if not keys or keys&used:continue
    save('H'+r['id'],r['claim'],keys,topic,any(norm(x['evidence']) in past_ev for x in rows))
    topics.add(topic);used.update(keys)
    if len(queries)==40:break
print('Distinct eligible topics selected',len(queries),'prior evidence',sum(r['seenEvidence'] for r in gold))
test=set(open('test.txt').read().split())
labels=collections.defaultdict(set)
for x in csv.DictReader(open('annotations_merged.csv')):
    if x['PMCID'] in test and x['Valid Label']=='True' and x['Valid Reasoning']=='True':labels[x['PromptID']].add(x['Label Code'])
trials=0
for x in sorted(csv.DictReader(open('prompts_merged.csv')),key=lambda r:sha('federated-v1'+r['PromptID'])):
    l=labels[x['PromptID']];pmc='PMC'+x['PMCID']
    if l not in ({'-1'},{'1'}) or 'pmc:'+pmc in used:continue
    i,c,o=(x[k].strip() for k in ('Intervention','Comparator','Outcome'))
    if not all([i,c,o]) or len(i+c+o)>160:continue
    verb='decreased' if '1' in l else 'increased'
    claim=f'Compared with {c}, {i} significantly {verb} {o}.'
    if norm(claim) in seen:continue
    save('E'+x['PromptID'],claim,{'pmc:'+pmc},pmc,False)
    used.add('pmc:'+pmc);trials+=1
    if trials==40:break
assert trials==40
for file,rows in [('queries',queries),('references',gold)]:
    s=json.dumps(rows,separators=(',',':'))
    Path(file+'.json').write_text(s)
    print(file,len(rows),sha(s))
