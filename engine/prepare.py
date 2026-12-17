"""Rebuild the library outside the web root, using only public data."""
import gzip, hashlib, json, re, sys, time, urllib.request
from pathlib import Path
import ijson
import numpy as np

cache = Path(sys.argv[1]).resolve()
out = Path(__file__).parent
(cache/'oa').mkdir(exist_ok=True, parents=True)
model = 'https://huggingface.co/minishlab/potion-base-4M/resolve/9b3cff412d30be9ae8603fe10224c224f3401869/'

def download(name, url, digest=None):
    f = cache/name
    if not f.exists():
        time.sleep(.6)
        urllib.request.urlretrieve(url, f)
    if digest and hashlib.file_digest(f.open('rb'), 'sha256').hexdigest() != digest:
        raise ValueError(f'Unexpected file {name}')
    return f

def write(name, obj):
    (out/name).write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':'))+'\n')

tokenizer = download('tokenizer.json',model+'tokenizer.json','e67e803f624fb4d67dea1c730d06e1067e1b14d830e2c2202569e3ef0f70bb50')
vocab = json.loads(tokenizer.read_text())['model']['vocab']
write('vocab.json', sorted(vocab, key=vocab.get))
weights = download('model.safetensors',model+'model.safetensors','8a7140edd17ffab30ddcff1135eda127df57abfae856203dbd7b3d061295c31a')
with weights.open('rb') as f:
    spec = json.loads(f.read(int.from_bytes(f.read(8),'little')))['embeddings']
    assert spec['dtype']=='F32' and spec['shape']==[len(vocab),128] and spec['data_offsets'][0]==0
    matrix = np.frombuffer(f.read(),dtype='<f4').reshape(-1,128)
    scales = np.maximum(abs(matrix).max(axis=1),1e-12)/127
    (out/'potion.bin').write_bytes(scales.astype('<f4').tobytes()+np.rint(matrix/scales[:,None]).astype('int8').tobytes())

nq = download('nq.gz','https://dl.fbaipublicfiles.com/dpr/data/retriever/biencoder-nq-dev.json.gz','b583e78adcad00fbd4b421f691fac60e477c30a1b142fbcba1cf24b3a782f621')
articles, queries = {}, {}
with gzip.open(nq) as f:
    for row in ijson.items(f,'item'):
        c = row['positive_ctxs'][0]
        title = c['title'].strip()
        articles.setdefault(title, [title, c['text'].removeprefix(title).strip(), c['passage_id']])
        queries.setdefault(title, row['question'])
# One question per article. Split by stable title hash, independent of scores.
titles = sorted(articles,key=lambda s:hashlib.sha256(s.encode()).digest())
for group,subset in [('dev',titles[:200]),('test',titles[200:1200])]:
    write('../benchmark/'+group+'.json',[[queries[t],t] for t in subset])
write('articles.json',sorted(articles.values()))
papers = {}
for field in range(11,37):
    url = f'https://api.openalex.org/works?filter=primary_topic.field.id:{field},type:article,has_doi:true,is_retracted:false&sort=cited_by_count:desc&per_page=200&select=id,doi,title,publication_year,primary_location'
    data = json.loads(download(f'oa/{field}.json',url).read_text())
    for item in data['results']:
        doi = item['doi'].lower().removeprefix('https://doi.org/')
        title = re.sub(r'<[^>]+>', '', item['title'] or '').strip()
        source = (item['primary_location'] or {}).get('source') or {}
        if title and doi.startswith('10.'):
            papers[doi] = [title,doi,source.get('display_name') or '',item['publication_year'],field]
write('papers.json',sorted(papers.values()))
print(len(articles),'articles and',len(papers),'paper titles')
