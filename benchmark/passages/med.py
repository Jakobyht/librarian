"""Offline cross-encoder. Each candidate gets a complete segment, no title or label."""
import hashlib,sys,json,time,os
import numpy as np
from tokenizers import Tokenizer
import onnxruntime as rt
def check(file,digest):
    assert hashlib.file_digest(open(file,'rb'),'sha256').hexdigest()==digest
check('model_quantized.onnx','222c017aa3a75ee63a3b05f16e15c945e62edf081d3d135676ac57c910235d8a')
check('tokenizer.json','6e046044df8a2fcedb10607075dca187cae61d806c0d80a96c5b81017edc90c9')
os.environ['TOKENIZERS_PARALLELISM']='false'
tokenizer=Tokenizer.from_file('tokenizer.json')
tokenizer.no_truncation()
tokenizer.no_padding()
opt=rt.SessionOptions()
opt.intra_op_num_threads=4
opt.inter_op_num_threads=1
opt.add_session_config_entry('session.intra_op.allow_spinning','0')
net=rt.InferenceSession('model_quantized.onnx',opt,providers=['CPUExecutionProvider'])
def rank(q,rows):
    enc=[(i,tokenizer.encode(q,p)) for i,(_,_,p,_) in enumerate(rows) if p]
    enc.sort(key=lambda t:len(t[1].ids))
    scores={}
    for start in range(0,len(enc),8):
        chunk=enc[start:start+8];n=max(len(e.ids) for _,e in chunk)
        if n>512:raise ValueError('Pair exceeds model limit. No silent truncation.')
        def batch(field):
            return np.array([getattr(e,field)+[0]*(n-len(e.ids)) for _,e in chunk],dtype=np.int64)
        out=net.run(None,{'input_ids':batch('ids'),'attention_mask':batch('attention_mask'),'token_type_ids':batch('type_ids')})[0]
        for (i,_),v in zip(chunk,out):scores[i]=float(v[0])
    return [rows[i][0] for i in sorted(scores,key=lambda i:(-scores[i],i))]
if __name__=='__main__':
    stem=sys.argv[1]
    started=time.time()
    with open(stem+'-med.jsonl','w') as f:
        for i,line in enumerate(open(stem+'-pairs.jsonl')):
            row=json.loads(line)
            ranked=rank(row['claim'],row['pairs'])
            print(json.dumps({'id':row['id'],'order':ranked}),file=f,flush=True)
            if i%10==0:print(i,round(time.time()-started,1),flush=True)
