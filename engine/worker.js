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
self.onmessage=async({data:{id,query,compare}})=>{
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
