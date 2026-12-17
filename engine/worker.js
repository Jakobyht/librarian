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
async function compressed(file,json){
 const bytes=await asset('research/'+file+'.bin');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const res=new Response(stream);
 return json?res.json():new Uint8Array(await res.arrayBuffer())
}
let research;
async function loadResearch(){
 importScripts('evidence.js');
 const [docs,terms,lists,vectors,vocab,model,calibration]=await Promise.all([
  compressed('records',true),compressed('terms',true),compressed('lists'),compressed('directions'),
  asset('vocab.json'),asset('potion.bin'),asset('calibration.json')
 ]);
 return {index:Evidence.index(docs,terms,lists,vectors,Library.encoder(vocab,model)),calibration}
}
self.onmessage=async({data:{id,query,compare,science}})=>{
 if(science){
  try{
   const {index,calibration}=await(research??=loadResearch());
   const {results,p,trace,counter}=index.search(query,{calibration});
   const items=compare?counter:results;
   self.postMessage({id,main:{results:items.map((r,i)=>({...r,doc:index.docs[r.id],p:!compare&&i===0?p:null})),
    trace:{...trace,research:true,counter:compare}}})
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
