'use strict';
importScripts('segments.js','passages.js','fuse.js','search.js','semantic.js');
let idx,model;
async function asset(file,json=false){
 const r=await fetch(file,{credentials:'omit'});
 if(!r.ok)throw Error();
 const b=new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
 return json?b.json():b.arrayBuffer()
}
async function load(){
 const [docs,dict,len,start,post]=await Promise.all([asset('research/records.bin',true),asset('windows/dictionary.bin',true),asset('windows/lengths.bin'),asset('windows/starts.bin'),asset('windows/positions.bin')]);
 return Passages.create(docs,dict,new Uint8Array(len),new Uint32Array(start),new Uint8Array(post))
}
async function embedder(){
 const [v,w]=await Promise.all([fetch('vocab.json').then(r=>r.json()),fetch('potion.bin').then(r=>r.arrayBuffer())]);
 return Library.encoder(v,w)
}
self.onmessage=async({data:{claim,lists}})=>{
 if(!lists){
  try{const group=Fuse.local(await(idx??=load()),claim);self.postMessage(group)}
  catch{idx=null;self.postMessage({provider:'Local',route:'topic',rows:[],error:'Index unavailable'})}
 }else{
  let net;
  try{net=await(model??=embedder())}catch{model=null}
  const rows=Fuse.rank(claim,lists,net);
  self.postMessage({rows:rows.slice(0,50),total:rows.length,semantic:!!net})
 }
};
