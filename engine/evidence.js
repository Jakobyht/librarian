// MIT. One retrieval path for the browser and the scientific benchmarks.
'use strict';
const Evidence=(()=>{
 const E=typeof module==='undefined'?SearchEngine:require('./search.js');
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
 // A second candidate path works on spelling families and joined identifiers.
 // Preserve the literal path so an aggressive normalization cannot veto it.
 const soft=new Set(E.words('only solely exclusively always never mostly primarily often highly similar different specifically common normally frequently generally large small total important cause causes caused effect effects affect affects affecting determined associated contribute related relatedness rate degree found leads results taking use using including among due along compared study patient human adult cell role following help decrease reduction increase treatment linked significantly based responsible problem result change lead between from after before these those both also has have had very more less than their same are such into through impact exclusively contribute predict predictive suboptimal identical participate probability facilitate proportion present low help test known higher mainly normal large across be after before they sufficient'));
 function family(word){
  let s=word.normalize('NFKD').replace(/\p{M}/gu,'').replace(/our/g,'or').replace(/isation/g,'ization').replace(/mme$/,'m');
  if(s.length>=6){
   s=s.replace(/(\w{4,})(?:ization|ational|ation|ative|ably|ibility|ality|ically|iveness|ment|ence|ance|ally|ical|ing|able|ive|ity|ous|ed|ly|al|ic|e)$/,'$1');
  }
  if(s.length>6)s=s.replace(/(\w{5,})(?:opath(?:y|ic)|genesi|ogenesi|oma|opathy|itis)$/,'$1');
  return s.replace(/(\w{5,})ses$/,'$1sis')
 }
 function edits(s){
  const out=[s];
  for(let i=0;i<s.length;i++)out.push(s.slice(0,i)+s.slice(i+1));
  return out
 }
 function buildForms(terms,docs){
  const forms=new Map(),initials=new Map(),joined=new Map();
  function add(map,key,value){if(!map.has(key))map.set(key,[]);map.get(key).push(value)}
  for(const w of terms){
   add(forms,family(w),w);
   if(w.length>=6)add(initials,w[0]+w.slice(-2),w)
  }
  for(let id=0;id<docs.length;id++){
   if(!/[-‐–α-ω]/i.test(docs[id][0]))continue;
   for(const s of docs[id][0].toLowerCase().match(/[a-zα-ω0-9]+(?:[-‐–][a-zα-ω0-9]+)+/gu)||[]){
    if(/\d|[α-ω]/.test(s))add(joined,s.replace(/[-‐–]/g,''),id)
   }
  }
  return {forms,initials,joined}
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
  let formIndex;
  function expand(anchors,exclude,v,original,opposite){
   const {forms,initials,joined}=formIndex??=buildForms(terms,docs);
   const expanded=[],groups=[],used=new Set();
   let weight=0;
   for(const word of anchors){
    const key=family(word);
    if(used.has(key))continue;
    used.add(key);
    const variants=new Map([[word,1]]);
    for(const s of (forms.get(key)||[]).slice(0,15))if(s!==word)variants.set(s,.83);
    // Fuzzy matching is restricted to missing, long tokens. Never silently replace a query.
    if(!dict.has(word)&&word.length>=7&&word.length<=22){
     const del=new Set(edits(word));
     for(const s of initials.get(word[0]+word.slice(-2))||[]){
      if(Math.abs(word.length-s.length)<=1&&edits(s).some(e=>del.has(e)))variants.set(s,.74);
      if(variants.size>8)break
     }
    }
    if(!dict.has(word)&&word.length>=7&&(word.endsWith('se')||word.endsWith('ese'))){
     for(const stem of variants.keys()){
      const alt=stem.slice(0,-1)+'is';
      if(dict.has(alt))variants.set(alt,.72)
     }
    }
    const ids=joined.get(word)||[];
    // Recognize Greek symbols written as Latin initials, with or without a class prefix.
    if(!dict.has(word)&&word.length>=4&&word.length<=10){
     const symbol={a:'α',b:'β',g:'γ',d:'δ',e:'ε',z:'ζ',k:'κ',l:'λ',m:'μ'}[word.at(-1)];
     if(symbol){
      const greek=word.slice(0,-1)+symbol;
      for(const variant of [greek,greek.slice(1)])if(dict.has(variant))variants.set(variant,.8)
     }
    }
    if(!ids.length&&![...variants.keys()].some(s=>dict.has(s)))continue;
    const mult=soft.has(word)?.27:word.length<2?.36:1;
    const others=[...variants.keys()].filter(w=>w!==word&&dict.has(w));
    if(others.length||ids.length)expanded.push({word,others,joined:ids.length>0});
    groups.push({word,variants,ids,mult})
   }
   const pool=[],hit=new Uint16Array(N),value=new Float32Array(N),matched=new Float32Array(N);
   const best=new Float32Array(N),seen=[];
   
   for(const {word,variants,ids,mult} of groups){
    function add(id,tf,factor){
     if(!best[id])seen.push(id);
     const s=tf*2.35/(tf+1.35*(.43+.57*docs[id][5]/avg));
     best[id]=Math.max(best[id],factor*s)
    }
    for(const [w,factor] of variants)visit(w,(id,tf)=>add(id,tf,factor));
    for(const id of ids)add(id,3,1);
    const idf=Math.min(Math.log((N+1)/(seen.length+.5)),9.5)*mult;
    weight+=idf;
    for(const id of seen){
     if(!hit[id]++)pool.push(id);
     value[id]+=idf*best[id];matched[id]+=idf;
     best[id]=0
    }
    seen.length=0
   }
   const candidates=[];
   if(!weight||groups.length<2)return {candidates,expanded};
   const short=groups.length<=2;
   for(const id of pool){
    const fraction=matched[id]/weight;
    if(exclude.has(docs[id][1])||fraction<.18||hit[id]===1&&fraction<.34&&matched[id]<7)continue;
    candidates.push({id,fraction,bm:value[id]/weight})
   }
   candidates.sort((a,b)=>b.bm-a.bm||a.id-b.id);
   candidates.length=Math.min(420,candidates.length);
   for(const r of candidates){
    const {id,fraction,bm}=r;
    const title=new Set(E.words(docs[id][0]).map(family));
    let head=0;
    for(const g of groups)if(title.has(family(g.word)))head+=g.mult;
    const align=head/groups.length;
    const cos=cosine(id,v),cue=docs[id][4],alt=!!opposite[id];
    const bonus=(alt?.105:0)+(cue&2?.16:cue&4?.09:cue&1?.075:0);
    const score=bm+.34*fraction+.30*cos+.13*align;
    const strong=short?hit[id]===groups.length&&cos>=.36&&score>1:
     (score>=.66&&fraction>=.25&&hit[id]>=2)||(score>=.75&&matched[id]>=6&&align>0);
    Object.assign(r,{cos,score,alt,cue,bonus,strong,coverage:fraction,direct:original[id]})
   }
   candidates.sort((a,b)=>b.score-a.score||a.id-b.id);
   return {candidates,expanded}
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
   const legacy=k<=3?filtered:plain.filter(r=>r.score>=.57&&r.coverage>=.33);
   const {candidates:broad,expanded}=k>=3?expand(anchors,exclude,v,literal,alternative):{candidates:[],expanded:[]};
   const rescued=broad.filter(r=>r.strong);
   // Fuse ranks instead of equating numerical scores from different analyzers.
   const byId=new Map(),priority=new Map();
   function vote(arr,scale){
    arr.slice(0,100).forEach((r,i)=>{
     if(!byId.has(r.id))byId.set(r.id,r);
     priority.set(r.id,(priority.get(r.id)||0)+scale/(5+i))
    })
   }
   vote(legacy,1);vote(rescued,1.08);
   const eligible=[...byId.values()].sort((a,b)=>priority.get(b.id)-priority.get(a.id)||a.id-b.id);
   const results=eligible.slice(0,12);
   // Avoid spending every countercheck slot on a repeat of the main ranking.
   const checks=[],included=new Set();
   const varied=rescued.slice().sort((a,b)=>b.score+b.bonus-a.score-a.bonus||a.id-b.id);
   // Distinct rankings for null language and positive alternatives, including
   // unfiltered candidates just below the main threshold.
   const supplement=plain.filter(r=>r.score>=.64&&r.coverage>=.31);
   const mainIds=new Set(results.slice(0,10).map(r=>r.id));
   const clues=counter.concat(varied.filter(x=>x.bonus>0));
   const choices=[clues,results,varied,legacy,results,clues,legacy,rescued,results,clues,results,varied];
   for(const [i,source] of choices.entries()){
    const available=r=>!included.has(r.id);
    const novel=r=>available(r)&&!mainIds.has(r.id);
    const pool=i>=5&&i!==8?source.find(novel):null;
    const pick=pool||source.find(available)||eligible.find(available)||(k>3&&supplement.find(available));
    if(!pick)break;
    included.add(pick.id);checks.push(pick)
   }
   const features=results.length?[results[0].score,results[0].coverage,results[0].cos,
    (priority.get(results[0].id)-(priority.get(results[1]?.id)||0))*4,Math.log1p(k)]:null;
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
    trace:{expanded,N,anchors,opposite,negated,examined:shortlist.length,eligible:eligible.length,ms:+(performance.now()-start).toFixed(1)}}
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
