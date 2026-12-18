// MIT. Frozen candidate reduction for local and offline use. No labels or claim IDs.
'use strict';
const Deep=(()=>{
 const req=typeof module!=='undefined';
 const sig=req?require('./signatures.js'):Signatures;
 const judge=req?require('./stance.js'):Stance;
 const S=req?require('./segments.js'):Segments;
 const sort=(a,b)=>b.score-a.score||a.index-b.index;
 function setup(idx,starts,bytes,body,alias={}){
  if(bytes.byteLength!==512+16*(idx.docs.length+idx.segments)||starts.length!==idx.docs.length+1)throw Error('Mismatched passage index');
  const mean=new Float32Array(bytes,0,128),vectors=new Uint32Array(bytes,512);
  const keys=idx.docs.map(d=>Object.hasOwn(alias,d[1])?alias[d[1]]:String(d[1]));
  return {idx,keys,starts,mean,vectors,body}
 }
 // Best passage in every document, independently of lexical retrieval.
 function dense(shard,v){
  const {mean,starts,vectors}=shard;
  const bits=sig.encode(v,mean),scores=new Uint8Array(starts.length-1),where=new Uint16Array(scores.length);
  for(let i=0;i<scores.length;i++){
   const a=starts[i],b=starts[i+1];
   let peak=sig.match(bits,vectors,4*a)-4,at=0;
   for(let j=a+1;j<b;j++){
    const s=sig.match(bits,vectors,4*j);
    if(s>peak){peak=s;at=j-a}
   }
   scores[i]=Math.max(0,peak);where[i]=at
  }
  return {scores,where}
 }
 function compact(sorted,cap){
  const items=[],seen=new Set();
  for(const x of sorted){
   if(seen.has(x.key))continue;
   seen.add(x.key);items.push(x);
   if(items.length===cap)break
  }
  return items
 }
 function retrieve(shards,encoder,q){
  const v=encoder.embed(q),buckets=Array.from({length:129},()=>[]),lex=[];
  let offset=0;
  for(const shard of shards){
   const {idx,keys}=shard;
   const {scores,where}=dense(shard,v);
   const found=idx.search(q,[],5100).rows;
   for(const hit of found)lex.push({key:keys[hit.id],index:offset+hit.id,id:hit.id,at:hit.at,score:hit.score,shard,bits:scores[hit.id]});
   for(let id=0;id<keys.length;id++)buckets[scores[id]].push(id+offset);
   shard.offset=offset;shard.where=where;offset+=keys.length
  }
  const semantic=[],seen=new Set();
  outer:for(let s=128;s>=0;s--)for(const index of buckets[s]){
   const shard=shards.findLast(x=>x.offset<=index),id=index-shard.offset,key=shard.keys[id];
   if(seen.has(key))continue;
   seen.add(key);semantic.push({key,index,id,shard,at:shard.where[id],bits:s});
   if(semantic.length===5000)break outer
  }
  return {lex:compact(lex.sort(sort),5000),semantic}
 }
 const rr=(r,k)=>r?k/(k+r-1):0;
 function pool(main,ask){
  const byKey=new Map();
  function add(list,channel){
   list.forEach((p,i)=>{
    if(!byKey.has(p.key))byKey.set(p.key,{...p,positions:{}});
    const rec=byKey.get(p.key);rec.positions[channel]=i+1;
    if(rec.shard===p.shard)rec[channel+'At']=p.at
   })
  }
  add(main.lex,'claim');add(main.semantic,'meaning');
  if(ask){add(ask.lex,'question');add(ask.semantic,'context')}
  for(const r of byKey.values()){
   const p=r.positions;
   const weight=k=>rr(p.claim,k)+.28*rr(p.meaning,k)+(ask?1.12*rr(p.question,k)+.25*rr(p.context,k):0);
   r.score=weight(180);r.coarse=weight(30)
  }
  return [...byKey.values()].sort(sort).slice(0,5000)
 }
 function pick(rows,protect,n){
  const out=[],seen=new Set();
  for(const r of [...protect,...rows]){
   if(!r||seen.has(r.key))continue;
   seen.add(r.key);out.push(r);
   if(out.length===n)break
  }
  return out
 }
 function refine(candidates,encoder,q,question,model){
  const byRank=candidates.slice().sort((a,b)=>a.coarse-b.coarse||b.index-a.index).reverse();
  const early=byRank.filter(r=>r.positions.claim<=8||r.positions.question<=8);
  const five=pick(byRank,early,500);
  const qv=encoder.embed(q),qWords=new Set(S.words(q)),aWords=new Set(S.words(question));
  function overlap(words,terms){let n=0;for(const w of words)if(terms.has(w))n++;return n/Math.max(1,words.size)}
  for(const r of five){
   const title=r.shard.idx.docs[r.id][0]||'';
   const terms=new Set(S.words(title));
   const topical=overlap(qWords,terms)+(question ? .65*overlap(aWords,terms):0);
   r.score=r.coarse+.25*topical;
  }
  five.sort(sort);
  const hundred=pick(five,early,100);
  for(const r of hundred){
   const body=r.shard.body(r.id);
   const parts=body?S.split(body):[];
   let best=-1;
   r.base=r.score;r.cue=0;
   for(let i=0;i<parts.length;i++){
    const p=parts[i],terms=new Set(S.words(p));
    const fit=overlap(qWords,terms)+.55*overlap(aWords,terms);
    const hinted=[r.claimAt,r.questionAt,r.meaningAt,r.contextAt].includes(i+1);
    const strength=fit+(hinted ? .08:0);
    if(strength>best){best=strength;r.at=i+1;r.text=p}
   }
   if(!r.text)continue;
   const v=encoder.embed(r.text);
   const similarity=v.reduce((s,x,i)=>s+x*qv[i],0);
   r.check=judge.check(q,r.text,model);
   r.base+=.30*best+.16*similarity;
   r.cue=r.check.lead ? .055:0
  }
  function finish(screen){
   const ranked=hundred.map(r=>({...r,score:r.base+(screen?r.cue:0)})).sort(sort);
   const anchors=ranked.filter(r=>r.positions.claim<=3||r.positions.question<=3);
   const thirty=pick(ranked,anchors,30).sort(sort);
   const keep=thirty.filter(r=>r.positions.claim<=2||r.positions.question<=2);
   const ten=pick(thirty,keep,10).sort(sort);
   return {thirty,ten}
  }
  return {five,hundred,...finish(true),uncued:finish(false).ten}
 }
 return {setup,retrieve,pool,refine}
})();
if(typeof module!=='undefined')module.exports=Deep;
