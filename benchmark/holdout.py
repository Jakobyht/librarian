"""Extract a fresh evaluation slice. No claims are loaded by the retriever."""
import json,re,tarfile,hashlib
from pathlib import Path
assert hashlib.file_digest(open('open.tar.gz','rb'),'sha256').hexdigest()=='8f4dc238b2eff422bab5c7918fcbddb6996b29d37cb887942ef6ee1a16fb3415'
def read(file):
    return [json.loads(x) for x in open(file+'.jsonl')]
prev=read('claims_train')+read('claims_dev')
norm=lambda s:re.sub('[^a-z0-9]','',s.lower())
seen={norm(x['claim']) for x in prev}
with tarfile.open('open.tar.gz','r|gz') as archive:
    for m in archive:
        if m.name=='data/claims.jsonl':
            claims=[json.loads(line) for line in archive.extractfile(m)]
            break
ids={x['id'] for x in prev}
fresh=[x for x in claims if x['id'] not in ids and norm(x['claim']) not in seen]
assert len(fresh)==278
assert len(set(d['id'] for d in fresh))==278
assert sum(any(x['label']=='CONTRADICT' for x in d['evidence'].values()) for d in fresh)==105
assert sum(any(x['label']=='SUPPORT' for x in d['evidence'].values()) for d in fresh)==115
Path('unseen.json').write_text(json.dumps(fresh))
print('Held out',len(fresh),'claim IDs. No retrieval scores computed.')
