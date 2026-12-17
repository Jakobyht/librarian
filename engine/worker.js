// MIT. Keep parsing, tokenization and vector scans off the UI thread.
'use strict';
importScripts('search.js','semantic.js');
let pending;
async function loadLibrary(){
 const [articles,papers,vocab,weights,vectors]=await Promise.all(
  ['articles.json','papers.json','vocab.json','potion.bin','vectors.bin'].map(async file=>{
   const r=await fetch(file,{credentials:'omit'});
   if(!r.ok)throw Error(file);
   return file.endsWith('.json')?r.json():r.arrayBuffer()
  }));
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
