"""Use the next claims after the original frozen selection for a separate, zero-shot test."""
from pathlib import Path
src=Path(__file__).with_name('reserve.py').read_text()
exec(src.split('queries=[];gold=[];pairs=')[0])
fitkeys={norm(x[0]) for x in read('fit')}
old={norm(x['claim']) for x in read('queries')}
remaining=[k for _,_,k in ordered[80:] if k not in old]
print('Remaining',len(remaining),'also absent from feature training',sum(k not in fitkeys for k in remaining))
fresh=[k for k in remaining if k not in fitkeys]
keys=(fresh if len(fresh)>=32 else remaining)[:40]
q=[];g=[];pairs=[]
for k in keys:
    rows=groups[k];r=rows[0];ident='H'+r['id']
    q.append(dict(id=ident,claim=r['claim'],question=r['question']))
    g.append(dict(id=ident,topic=r['topic_ip'],against=refs(rows,'Refutes'),support=refs(rows,'Supports')))
    pairs.extend([x['claim'],x['evidence'],x['label']] for x in rows)
assert not old.intersection(keys)
write('extra',q);write('extra-targets',g);write('extra-pairs',pairs)
