// MIT. This scan does not consult the keyword shortlist or any relevance labels.
'use strict';
const Discovery=(()=>{
 const E=typeof module==='undefined'?SearchEngine:require('./search.js');
 function create(index,model,packed,[words,scales],terms,topics,score){
  const N=index.docs.length,d=96;
  if(topics.length!==d*N||terms.length!==words.length*d||packed.length!==N*64)throw Error('Vector collection mismatch');
  const vocab=new Map(words.map((w,i)=>[w,i])),scaleA=new Float32Array(N),scaleB=new Float32Array(N);
  for(let i=0;i<N;i++){
   let a=0,b=0;
   for(let j=0;j<64;j++){
    const z=packed[i*64+j],x=(z>>4)-7,y=(z&15)-7;
    a+=x*x+y*y
   }
   for(let j=0;j<d;j++){const v=topics[i*d+j];b+=v*v}
   scaleA[i]=1/Math.sqrt(a||1);scaleB[i]=1/Math.sqrt(b||1)
  }
  function scan(q){
   const vector=model.embed(q),u=new Float32Array(d);
   let count=0;
   for(const w of E.terms(q)){
    const k=vocab.get(w);
    if(k===undefined)continue;
    count++;
    for(let j=0;j<d;j++)u[j]+=terms[k*d+j]*scales[k]
   }
   const norm=Math.hypot(...u)||1;
   for(let j=0;j<d;j++)u[j]/=norm;
   const best=[];
   let threshold=-Infinity;
   for(let i=0;i<N;i++){
    let a=0,b=0;
    for(let j=0;j<64;j++){
     const z=packed[i*64+j];a+=((z>>4)-7)*vector[2*j]+((z&15)-7)*vector[2*j+1]
    }
    for(let j=0;j<d;j++)b+=topics[i*d+j]*u[j];
    const cos=a*scaleA[i],topic=b*scaleB[i],sim=count?.54*cos+.46*topic:cos;
    if(sim<=threshold)continue;
    let k=best.length;
    while(k&&best[k-1].sim<sim)k--;
    best.splice(k,0,{id:i,sim,cos,topic});
    if(best.length>100)best.pop();
    if(best.length===100)threshold=best[99].sim
   }
   return {best,count}
  }
  async function candidates(q){
   const base=index.search(q);
   const {best,count}=scan(q);
   const pool=new Map();
   function add(item,key,i){
    const row=pool.get(item.id)||{id:item.id};
    row[key]=i+1;
    if(key==='dense')row.semantic=item;
    else if(!row.original)row.original=item;
    pool.set(item.id,row)
   }
   for(const [key,list] of [['normal',base.results],['challenge',base.counter],['lexical',base.plain],['literal',base.literal],['dense',best.slice(0,32)]])
    list.forEach((v,i)=>add(v,key,i));
   const rows=[...pool.values()];
   const values=await score(q,rows.map(r=>index.docs[r.id][0]));
   rows.forEach((r,i)=>{
    r.cross=values[i];
    r.cue=index.docs[r.id][4]
   });
   return {base,best,count,rows}
  }
  return {scan,candidates,search:async q=>rank(await candidates(q),q)}
 }
 function rank(data,q){
  const {base,best,count,rows}=data;
  const by=(f)=>rows.slice().sort((a,b)=>f(b)-f(a)||a.id-b.id);
  // Seven stable slots. Fuse the other candidates by reciprocal rank.
  const bonus=k=>k?1/(12+k):0;
  by(r=>r.cross).forEach((r,i)=>r.joint=i+1);
  const merit=r=>bonus(r.joint)+.7*bonus(r.dense)+1.5*bonus(r.normal)+2*bonus(r.challenge);
  const selected=base.counter.slice(0,7).map(x=>rows.find(r=>r.id===x.id));
  const eligible=r=>(r.original||r.semantic?.sim>=.38&&(r.cross>=-7||r.dense<=3&&r.semantic.sim>=.55));
  if(E.terms(q).length>=2&&(count||base.results.length)){
   // Offer one independent lead only when both the scan and joint model favor it.
   const extra=by(r=>-((r.dense||100)+r.joint)).find(r=>!r.original&&eligible(r)&&r.dense<=3&&r.joint<=10);
   if(extra)selected.push(extra);
   for(const r of by(merit)){
    if(!selected.includes(r)&&eligible(r))selected.push(r);
    if(selected.length>=12)break
   }
  }else selected.push(...base.counter.slice(7).map(x=>rows.find(r=>r.id===x.id)));
  function asResult(r){
   const x=r.original||{id:r.id,bm:0,cos:r.semantic.cos,score:r.semantic.sim,hit:[],reasons:[]};
   return {hit:[],...x,neural:{dense:r.dense||null,joint:r.joint,independent:!r.original},reasons:[...(x.reasons||[]),...(!r.original?['Independent semantic lead']:[])]}
  }
  return {results:base.results,counter:selected.map(asResult),trace:{...base.trace,scanned:base.trace.N,concepts:count,pairs:rows.length,independent:rows.filter(r=>!r.original).length}}
 }
 function withContext(list,topic){
  // Optional user-provided question. Both inputs share one reading budget.
  const result=[],seen=new Set();
  for(let i=0;i<Math.max(list.length,topic.length);i++){
   for(const row of [list[i],topic[i]]){
    if(row&&!seen.has(row.id)){
     seen.add(row.id);
     result.push({...row,context:row===topic[i]});
    }
   }
  }
  return result.slice(0,12)
 }
 return {create,rank,withContext}
})();
if(typeof module!=='undefined')module.exports=Discovery;
