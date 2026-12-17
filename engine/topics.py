"""Fit latent semantic analysis on this collection's title-weighted postings. No claims."""
from pathlib import Path
import gzip, json, sys, math, array
import numpy as np
from scipy.sparse import csc_matrix
from sklearn.decomposition import TruncatedSVD
from sklearn.preprocessing import normalize
src,out=map(Path,sys.argv[1:3])
out.mkdir(exist_ok=True,parents=True)
def load(name):
    return gzip.decompress((src/(name+'.bin')).read_bytes())
N=len(json.loads(load('records')))
terms=json.loads(load('terms'))
stream=iter(load('lists'))
def read():
    n=shift=0
    while True:
        b=next(stream)
        n|=(b&127)<<shift
        if b<128:return n
        shift+=7
freq=array.array('B')
ids=array.array('i')
ptr=[0]
vocab=[]
for w in terms:
    n=read()
    include=10<=n<=N*.38 and len(w)>1
    i=0
    for _ in range(n):
        entry=read()
        if include:
            i+=entry>>4
            ids.append(i)
            freq.append(entry&15)
    if include:
        ptr.append(len(ids))
        vocab.append(w)
print('Index',N,len(vocab),len(ids),flush=True)
d=96
m=csc_matrix((np.log1p(np.asarray(freq,dtype=np.float32)),np.asarray(ids),ptr),shape=(N,len(vocab)))
idf=np.log((N+1)/(np.diff(ptr)+1)).astype('f')
m=normalize(m.multiply(idf).tocsr(),copy=False)
svd=TruncatedSVD(n_components=d+1,random_state=17,n_iter=4)
# Remove a collection-wide component and soften the dominance of large topics.
x=svd.fit_transform(m)[:,1:]
basis=svd.components_[1:].T
weight=svd.singular_values_[1:]**-.5
def pack(a):
    return np.round(np.clip(normalize(a)*255,-127,127)).astype('i1').tobytes()
def save(name,bytes_):
    (out/(name+'.bin')).write_bytes(gzip.compress(bytes_,compresslevel=5,mtime=0))
save('topics',pack(x*weight))
q=basis*weight*idf[:,None]
scale=np.max(abs(q),axis=1)/127
save('concepts',np.rint(q/np.maximum(scale[:,None],1e-12)).astype('i1').tobytes())
save('dictionary',json.dumps([vocab,scale.tolist()],separators=(',',':')).encode())
print('Done',N,flush=True)
