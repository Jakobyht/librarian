// MIT. One retrieval path for the browser and the scientific benchmarks.
'use strict';
const Evidence=(()=>{
 const E=typeof module==='undefined'?SearchEngine:require('../engine/search.js');
 const groups=[
  ['increase increased increasing raise raised elevated higher high greater enhance enhanced promote promotes accelerate improve improved positive better upregulate upregulated','decrease decreased decreasing reduce reduced reducing lower low less inhibit inhibited impair impaired suppress suppressed negative worse downregulate downregulated'],
  ['beneficial benefit helpful protective protects prevent prevention effective','harmful harm ineffective'],
  ['activate activated stimulate stimulated','inactive inhibit inhibited block blocked']
 ].map(pair=>pair.map(s=>new Set(E.words(s))));
 const negate=new Set(['no','not','never','without','neither','cannot','lack','absent','unrelated']);
 const cueNames=['Null or no-association language','Replication failure language','Conflicting evidence language'];
 function reformulate(q){
  const words=E.terms(q),opposite=new Set(),neutral=[];
  const negated=words.some(w=>negate.has(w));
  for(const w of words){
   if(negate.has(w))continue;
   const pair=groups.find(g=>g.some(v=>v.has(w)));
   if(!pair){neutral.push(w);continue}
   for(const a of pair[Number(pair[0].has(w)!==negated)])opposite.add(a)
  }
  if(negated&&!opposite.size)for(const w of ['associated','significant','evidence','association'])opposite.add(w);
  if(neutral.length<2)return {words,anchors:words,opposite:[],negated};
  return {words,anchors:neutral,opposite:[...opposite].filter(w=>!neutral.includes(w)),negated}
 }
 function index(docs,terms,buf,packed,model){
  const N=docs.length,avg=docs.reduce((s,d)=>s+d[5],0)/N;
  if(packed.length!==N*64)throw Error('Incorrect vector count');
  let offset=0;
  function read(){
   let n=0,shift=0,b;
   do{b=buf[offset++];n|=(b&127)<<shift;shift+=7}while(b&128);
   return n
  }
  const dict=new Map();
  for(const term of terms){
   dict.set(term,offset);
   const df=read();
   let last=0;
   for(let j=0;j<df;j++)last+=read()>>>4;
   if(last>=N)throw Error('Document ID exceeds record count')
  }
  if(offset!==buf.length)throw Error('Incorrect posting count');
  function visit(term,fn){
   if(!dict.has(term))return 0;
   offset=dict.get(term);
   const df=read(),idf=Math.log((N+1)/(df+.5));
   let id=0;
   for(let j=0;j<df;j++){
    const entry=read();id+=entry>>>4;
    fn(id,entry&15,idf)
   }
   return idf
  }
  function cosine(id,v){
   let dot=0,ss=0;
   for(let j=0;j<64;j++){
    const b=packed[id*64+j],x=(b>>>4)-7,y=(b&15)-7;
    dot+=x*v[2*j]+y*v[2*j+1];ss+=x*x+y*y
   }
   return dot/Math.sqrt(ss||1)
  }
  function search(query,{exclude=new Set(),calibration=null}={}){
   const start=performance.now(),{words,anchors,opposite,negated}=reformulate(query);
   const literal=new Float32Array(N),neutral=new Float32Array(N),hits=new Uint16Array(N),alternative=new Uint8Array(N);
   const pool=[],anchorSet=new Set(anchors);
   let total=0,literalWeight=0;
   for(const w of words){
    const fixed=anchorSet.has(w);
    const weight=visit(w,(id,tf,idf)=>{
     const value=idf*2.2*tf/(tf+1.2*(.55+.45*docs[id][5]/avg));
     literal[id]+=value;
     if(fixed){
      if(!hits[id]++)pool.push(id);
      neutral[id]+=value
     }
    })||Math.log(N);
    if(fixed)total+=weight;
    literalWeight+=weight
   }
   for(const word of opposite)visit(word,id=>{alternative[id]=1});
   const v=model.embed(query),k=anchors.length;
   const shortlist=pool.filter(id=>!exclude.has(docs[id][1])&&hits[id]>=Math.min(3,Math.max(1,Math.ceil(k*.36))))
    .sort((a,b)=>neutral[b]-neutral[a]||literal[b]-literal[a]||a-b).slice(0,1000);
   const candidates=[];
   for(const id of shortlist){
    const d=docs[id],cos=cosine(id,v),coverage=hits[id]/k,bm=neutral[id]/total;
    const direct=literal[id]/literalWeight;
    const score=.9*bm+.1*direct+.48*cos+.16*coverage;
    const cue=d[4],alt=!!alternative[id];
    const bonus=(alt?.16:0)+(cue&2?.22:cue&4?.12:cue&1&&!negated?.11:0);
    const strong= k===1 ? E.terms(d[0]).includes(anchors[0])&&cos>=.3 :
      k===2 ? coverage===1&&cos>=.34 :
      coverage>=.45&&(cos>=.42||bm>=.85)&&score>=.79;
    candidates.push({id,score,cos,bm,coverage,direct,cue,alt,bonus,strong})
   }
   const literalTop=candidates.slice().sort((a,b)=>b.direct-a.direct||a.id-b.id).slice(0,10);
   const plain=candidates.slice().sort((a,b)=>b.score-a.score||a.id-b.id);
   // Keep the main ranking neutral. Evaluate the more restrictive trial alongside it.
   const counter=plain.filter(r=>r.bonus>0&&r.strong&&r.score>=.64*plain[0].score)
    .sort((a,b)=>(b.score+b.bonus)-(a.score+a.bonus)||a.id-b.id);
   const reserved=[],taken=new Set();
   const filtered=plain.filter(r=>r.strong&&r.score>=plain[0].score*.57);
   for(let i=0;i<12;i++){
    const pick=(i%3===2&&counter.find(x=>!taken.has(x.id)))||filtered.find(x=>!taken.has(x.id));
    if(!pick)break;
    taken.add(pick.id);reserved.push(pick)
   }
   const eligible=k<=3?filtered:plain.filter(r=>r.score>=.57&&r.coverage>=.33);
   const results=eligible.slice(0,12);
   // Counterchecks leave room for less explicit findings. Interleave strong
   // textual clues and the best neutral matches without repeating a paper.
   const checks=[];
   for(let j=0;j<12;j++){
    const preferred=j%2===0?counter:results;
    const candidate=preferred.find(x=>!checks.includes(x))||counter.find(x=>!checks.includes(x))||results.find(x=>!checks.includes(x));
    if(!candidate)break;
    checks.push(candidate)
   }
   const features=results.length?[results[0].score,results[0].coverage,results[0].cos,
    results[0].score-(plain.find(x=>x.id!==results[0].id)?.score||0),Math.log1p(k)]:null;
   const p=features&&calibration?predict(features,calibration):null;
   const combined=[...new Set([...results,...checks])];
   const claimed=new Map(combined.map(r=>[r.id,[]]));
   for(const word of words)visit(word,id=>claimed.get(id)?.push(word));
   for(const r of combined){
    r.hit=claimed.get(r.id);
    r.reasons=cueNames.filter((_,i)=>r.cue&(1<<i));
    if(r.alt)r.reasons.push('Alternative direction term');
   }
   return {results,features,p,literal:literalTop,plain:plain.slice(0,10),counter:checks,reserved,cues:counter.slice(0,12),
    trace:{N,anchors,opposite,negated,examined:shortlist.length,eligible:eligible.length,ms:+(performance.now()-start).toFixed(1)}}
  }
  return {docs,search}
 }
 function predict(features,{mean,sd,beta}){
  const z=features.reduce((a,x,i)=>a+beta[i+1]*(x-mean[i])/sd[i],beta[0]);
  return 1/(1+Math.exp(-z))
 }
 return {index,reformulate,predict}
})();
if(typeof module!=='undefined')module.exports=Evidence;
