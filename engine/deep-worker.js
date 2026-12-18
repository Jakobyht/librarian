'use strict';
importScripts('segments.js','passages.js','signatures.js','stance.js','deep.js','search.js','semantic.js');
let ready;
async function asset(file,json=false,packed=true){
 for(let attempt=0;attempt<2;attempt++){
  try{
   const r=await fetch(file,{credentials:'omit',cache:attempt?'reload':'default'});
   if(!r.ok)throw Error('Asset not available');
   const b=packed?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
   return json?await b.json():await b.arrayBuffer()
  }catch(e){if(attempt)throw e}
 }
}
async function load(){
 const [docs,dict,len,starts,post,bits,preview,vocab,model,classifier]=await Promise.all([
  asset('research/records.bin',true),asset('windows/dictionary.bin',true),asset('windows/lengths.bin'),
  asset('windows/starts.bin'),asset('windows/positions.bin'),asset('windows/signatures.bin'),asset('windows/open.bin',true),
  asset('vocab.json',true,false),asset('potion.bin',false,false),asset('stance.json',true,false)
 ]);
 const begin=new Uint32Array(starts),idx=Passages.create(docs,dict,new Uint8Array(len),begin,new Uint8Array(post));
 const bodies=new Map(preview.map(([id,license,text])=>[id,text]));
 return {shard:Deep.setup(idx,begin,bits,id=>bodies.get(id)),net:Library.encoder(vocab,model),classifier}
}
self.onmessage=async({data:{claim,question}})=>{
 try{
  const {shard,net,classifier}=await(ready??=load());
  self.postMessage({progress:'Searching the full passage index…'});
  const main=Deep.retrieve([shard],net,claim);
  const ask=question?Deep.retrieve([shard],net,question):null;
  if(!main.lex.length&&!ask?.lex.length){self.postMessage({empty:true});return}
  const pool=Deep.pool(main,ask);
  const cut=Deep.refine(pool,net,claim,question,classifier);
  const stages=[pool,cut.five,cut.hundred,cut.thirty,cut.ten];
  const ranks=stages.map(stage=>new Map(stage.map((r,i)=>[r.key,i+1])));
  const examined=new Map(cut.hundred.map(r=>[r.key,r]));
  const rows=pool.map(r=>{
   const read=examined.get(r.key),doc=shard.idx.docs[r.id];
   return {doc,positions:r.positions,steps:ranks.map(k=>k.get(r.key)||0),text:read?.text,at:read?.at,check:read?.check}
  });
  self.postMessage({rows,read:cut.hundred.filter(r=>r.text).length})
 }catch{ready=null;self.postMessage({error:true})}
};
