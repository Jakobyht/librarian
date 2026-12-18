"""One fixed zero-shot rerank. Premise is a source passage, hypothesis is the claim."""
import os,json,time,hashlib
from pathlib import Path
import numpy as np
import onnxruntime as rt
from tokenizers import Tokenizer
def check(f,h):assert hashlib.file_digest(open(f,'rb'),'sha256').hexdigest()==h
check('model_quint8_avx2.onnx','cd21e27865fdf2dcc63407e32bdb334a83e6713f160e64d09de720670c0281cb')
check('tokenizer.json','2bb1a22cfbe25b8e5a232b7fc4d7fc5073923b45724a5f813b00811bb6620f66')
os.environ['TOKENIZERS_PARALLELISM']='false'
opt=rt.SessionOptions()
opt.intra_op_num_threads=4
opt.inter_op_num_threads=1
opt.add_session_config_entry('session.intra_op.allow_spinning','0')
net=rt.InferenceSession('model_quint8_avx2.onnx',opt,providers=['CPUExecutionProvider'])
tok=Tokenizer.from_file('tokenizer.json')
tok.no_truncation();tok.no_padding()
def infer(pairs):
    encoded=sorted([(j,tok.encode(p,q)) for j,(q,p) in enumerate(pairs)],key=lambda x:len(x[1].ids))
    scores={}
    for i in range(0,len(encoded),10):
        group=encoded[i:i+10]
        n=max(len(e.ids) for _,e in group)
        assert n<=512
        x=np.array([e.ids+[1]*(n-len(e.ids)) for _,e in group],dtype=np.int64)
        y=net.run(None,{'input_ids':x,'attention_mask':(x!=1).astype(np.int64)})[0]
        for (j,e),v in zip(group,y):
            prob=np.exp(v-max(v));scores[j]=(prob/prob.sum()).tolist()
    return [scores[j] for j in range(len(pairs))]
start=time.time()
with open('nli.jsonl','x') as out:
    for i,line in enumerate(open('reader.jsonl')):
        x=json.loads(line);q=x['claim'];k=[t for t,_ in x['rows']]
        s=infer([(q,t) for _,t in x['rows']])
        # Preserve five best. Other slots balance contradiction, relatedness and rank.
        def score(j):return .55*s[j][0]+.15*s[j][1]+.3*8/(8+j)
        keys=x['baseline'][:5]+[k[j] for j in sorted(range(len(k)),key=score,reverse=True) if k[j] not in x['baseline'][:5]][:5]
        assert len(set(keys))==10
        print(json.dumps(dict(id=x['id'],ctx=x['ctx'],top=keys)),file=out,flush=True)
        if i%10==0:print(i,round(time.time()-start,1),flush=True)
check('extra-pairs.json','b11f360c9dedc635aa836449846798ee281190b1890fe0efc9c1cda4dda030d9')
pairs=json.loads(Path('extra-pairs.json').read_text())
pred=infer([(q,t) for q,t,y in pairs])
Path('nli-pairs.json').write_text(json.dumps([int(np.argmax(x)) for x in pred]))
print('done',len(pairs),time.time()-start)
