import json,tarfile,sys
with tarfile.open('open.tar.gz','r|gz') as f:
 for m in f:
  if m.name=='data/corpus.jsonl':
   for l in f.extractfile(m):
    r=json.loads(l)
    print(json.dumps([r['title'] or '',r['doc_id'],0,0,' '.join(r['abstract'])],ensure_ascii=False))
   break
