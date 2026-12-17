// MIT. Keep parsing, tokenization and vector scans off the UI thread.
'use strict';
importScripts('search.js','semantic.js');
let pending;
async function asset(file,retry=true){
 // Retry only the failed asset. A fresh request also bypasses a stale cache.
 try{
  const r=await fetch(file,{credentials:'omit',cache:retry?'default':'reload'});
  if(!r.ok)throw Error(file);
  return await (file.endsWith('.json')?r.json():r.arrayBuffer())
 }catch{
  if(!retry)throw Error(file);
  await new Promise(resolve=>setTimeout(resolve,450));
  return asset(file,false)
 }
}
async function loadLibrary(){
 const [articles,papers,vocab,weights,vectors]=await Promise.all(
  ['articles.json','papers.json','vocab.json','potion.bin','vectors.bin'].map(file=>asset(file)));
 const model=Library.encoder(vocab,weights);
 const index=Library.index(Library.documents(articles,papers),model,new Int8Array(vectors));
 return {index,model}
}
async function compressed(file,json,folder='research'){
 const bytes=await asset(folder+'/'+file+'.bin');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const res=new Response(stream);
 return json?res.json():new Uint8Array(await res.arrayBuffer())
}
let research;
async function loadResearch(){
 importScripts('evidence.js','discovery.js','pairs.js','input.js');
 const [docs,terms,lists,vectors,vocab,model,calibration]=await Promise.all([
  compressed('records',true),compressed('terms',true),compressed('lists'),compressed('directions'),
  asset('vocab.json'),asset('potion.bin'),asset('calibration.json')
 ]);
 const encoder=Library.encoder(vocab,model);
 const index=Evidence.index(docs,terms,lists,vectors,encoder);
 let extra,pairs;
 async function semantic(){
  const [dict,terms,topics]=await Promise.all([compressed('dictionary',true,'neural'),compressed('concepts',false,'neural'),compressed('topics',false,'neural')]);
  async function loadPairs(){
   importScripts('neural/ort.wasm.min.js');
   const [rank,lex]=await Promise.all([asset('neural/rank.bin'),asset('neural/vocab.txt')]);
   return makePairs(ort,new URL('neural/',self.location.href).href,new Uint8Array(rank),new TextDecoder().decode(lex))
  }
  return Discovery.create(index,encoder,vectors,dict,new Int8Array(terms.buffer),new Int8Array(topics.buffer),
   async(...args)=>(await(pairs??=loadPairs()))(...args))
 }
 return {index,calibration,get:()=>extra??=semantic(),reset(){extra=pairs=null}}
}
self.onmessage=async({data:{id,query,compare,science,question}})=>{
 if(science){
  try{
   const api=await(research??=loadResearch()),{index}=api;
   const start=performance.now();
   let items,trace,context;
   if(compare==='meaning'){
    const {best,count}=(await api.get()).scan(query);
    items=(enoughSignal(count,best[0].sim)?best:[]).slice(0,12).map((x,i)=>({...x,bm:0,score:x.sim,hit:[],reasons:['Vector similarity only'],neural:{dense:i+1}}));
    trace={N:index.docs.length,anchors:[],opposite:[],scanned:index.docs.length,concepts:count,meaning:true}
   }else if(compare===true){
    let result;
    try{
     const pool=await (await api.get()).candidates(query);
     result=Discovery.rank(pool,query);
     if(!enoughSignal(pool.count,pool.best[0].sim,pool.base.results.length+pool.base.counter.length)){
      result.counter=[];result.trace.weak=true
     }
    }
    catch{api.reset();result=index.search(query);result.trace.fallback=true}
    items=result.counter;trace=result.trace;
    if(question){
     context=question;
     items=Discovery.withContext(items,index.search(question).results);
     items=items.map(x=>x.context?{...x,hit:[],reasons:['From the original question',...x.reasons]}:x)
    }
   }else{
    const result=index.search(query);
    items=compare==='previous'?result.counter:result.results;trace=result.trace
   }
   self.postMessage({id,main:{results:items.map(r=>({...r,doc:index.docs[r.id],p:null})),
    trace:{...trace,ms:Math.round(performance.now()-start),research:true,counter:compare===true,context}}})
  }catch{research=null;self.postMessage({id,error:true})}
  return
 }
 try{
  const {index,model}=await(pending??=loadLibrary());
  function lookup(mode,screen){
   const {results,trace}=index.search(query,mode,screen);
   return {trace,results:results.map(r=>({...r,doc:index.docs[r.id]}))}
  }
  const main=lookup('hybrid',true);
  const extra=compare?{words:lookup('words',false),vector:lookup('vector',false),hybrid:lookup('hybrid',false),
   coordinates:Array.from(model.embed(query)).slice(0,8)}:{};
  self.postMessage({id,main,...extra})
 }catch{pending=null;self.postMessage({id,error:true})}
};
