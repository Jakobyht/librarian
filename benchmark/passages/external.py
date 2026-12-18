"""Private cross-discipline corpora. Separate relevance files from index input."""
import duckdb,json,hashlib,tarfile,re,collections
from pathlib import Path
for f,sha in [('climate.parquet','35a53b07a01714a097ee65acfd19b51cf0d5d03554add81970fa8116554951b0'),('pubmed.parquet','3d56bd1abc11884579ecc3aab9dd3cdfce8b7cf54715daeca93b8022b7be231c'),('qasper.tgz','72a52a41193e2838b8074f80ac074b94f956b84886c36a61c58a7df4171bdd72')]:
    assert hashlib.file_digest(open(f,'rb'),'sha256').hexdigest()==sha
def write(name,items,queries):
    with open(name+'.jsonl','w') as f:
        for key,text in sorted(items.items()):print(json.dumps(['',key,0,0,text]),file=f)
    Path(name+'-blind.json').write_text(json.dumps([{'id':i,'claim':q} for i,q,_,_ in queries]))
    Path(name+'-gold.json').write_text(json.dumps([{'id':i,'targets':refs,'group':group} for i,_,refs,group in queries]))
    print(name,len(items),len(queries),collections.Counter(x[-1] for x in queries))
items={};queries=[]
for k,q,evs in duckdb.sql("select claim_id,claim,evidences from 'climate.parquet' order by claim_id").fetchall():
    for e in evs:items[e['evidence_id']]=e['evidence']
    refs=[e['evidence_id'] for e in evs if e['evidence_label']==1]
    if refs:queries.append((k,q,refs,'refutes'))
write('climate',items,queries)
items={};queries=[]
for k,q,ctx,answer in duckdb.sql("select pubid,question,context,final_decision from 'pubmed.parquet' order by pubid").fetchall():
    items[str(k)]=' '.join(ctx['contexts'])
    queries.append((str(k),q,[str(k)],answer))
write('pubmed',items,queries)
items={};queries=[]
with tarfile.open('qasper.tgz') as f:
    data=json.load(f.extractfile('qasper-test-v0.3.json'))
for key,row in data.items():
    bytext={}
    for section in row['full_text']:
        for p in section['paragraphs']:
            if not p.strip():continue
            i=key+'-'+str(len(bytext))
            if p not in bytext:items[i]=p;bytext[p]=i
    for q in row['qas']:
        refs={bytext[e] for a in q['answers'] if not a['answer']['unanswerable'] for e in a['answer']['evidence'] if e in bytext}
        if refs:queries.append((q['question_id'],q['question'],sorted(refs),'paragraph'))
write('qasper',items,queries)
