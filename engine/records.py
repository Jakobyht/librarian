"""Generate temporary inputs for the research engine. Run from the download cache."""
import re, json, zipfile, tarfile, hashlib, sys, collections, html
from pathlib import Path
from itertools import zip_longest

def check(name, fingerprint):
    assert hashlib.file_digest(open(name,'rb'),'sha256').hexdigest()==fingerprint

def dump(f, obj):
    print(json.dumps(obj,ensure_ascii=False,separators=(',',':')),file=f)

if sys.argv[1]=='trec':
    check('tc.zip','120f42a7864d2214234537733c0d2c6684e42fdfafff2c5eacf98afca6656aa0')
    with zipfile.ZipFile('tc.zip') as archive,open('trec.jsonl','w') as f:
        for name in ['queries.jsonl','qrels/test.tsv']:
            Path(name.split('/')[-1]).write_bytes(archive.read('trec-covid/'+name))
        for line in archive.open('trec-covid/corpus.jsonl'):
            d=json.loads(line)
            dump(f,[d['title'] or '',d['_id'],0,0,d['text'] or ''])
    sys.exit()

check('sci.tar.gz','11c621288d41ac144d29b13b0f8503b3820b7d6e8b1f6ff24dff335c196d76be')
def key(t):
    return ''.join(c for c in t.casefold() if c.isalnum())

with open('research.jsonl','w') as f,tarfile.open('sci.tar.gz') as archive:
    seen,dois=set(),set()
    for name in ['claims_train','claims_dev']:
        Path(name+'.jsonl').write_bytes(archive.extractfile('data/'+name+'.jsonl').read())
    for line in archive.extractfile('data/corpus.jsonl'):
        d=json.loads(line)
        seen.add(key(d['title']))
        dump(f,[d['title'],d['doc_id'],0,0,' '.join(d['abstract'])])
    counts=collections.Counter()
    for field in range(11,37):
        eras=[[] for _ in range(3)]
        for n in range(21):
            data=json.load(open(f'raw/{field}-{n:02}.json'))
            eras[n//7].extend(data['results'])
        for group in zip_longest(*eras):
            for d in group:
                if not d or counts[field]>=3846+(field<15):continue
                title=html.unescape(re.sub('<[^>]*>','',d['title'] or '')).strip()
                doi=d['doi'].lower().removeprefix('https://doi.org/')
                if not doi.startswith('10.') or doi in dois or len(title)<8 or key(title) in seen:continue
                inv=d['abstract_inverted_index'] or {}
                words=sorted((i,w) for w,positions in inv.items() for i in positions if i<1200)
                if len(words)<25:continue
                text=' '.join(w for i,w in words)
                seen.add(key(title));dois.add(doi);counts[field]+=1
                dump(f,[title,doi,d['publication_year'],field,text])
    print(counts,len(dois))
    assert len(dois)==100000
