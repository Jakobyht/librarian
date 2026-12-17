// MIT. Joint query/title scoring with TinyBERT in a single-threaded local runtime.
'use strict';
async function makePairs(ort,root,bytes,vocab){
 ort.env.wasm.numThreads=1;
 ort.env.wasm.proxy=false;
 ort.env.wasm.wasmPaths=root;
 const net=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 const lex=new Map(vocab.trimEnd().split(/\r?\n/).map((w,i)=>[w,i]));
 function encode(s,limit){
  const out=[];
  for(const w of s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+|[^\s]/gu)||[]){
   const pieces=[];
   for(let i=0;i<w.length;){
    let j=Math.min(w.length,100),id;
    while(j>i&&(id=lex.get((i?'##':'')+w.slice(i,j)))===undefined)j--;
    if(j<=i){pieces.length=0;pieces.push(100);break}
    pieces.push(id);i=j
   }
   out.push(...pieces);if(out.length>=limit)break
  }
  return out.slice(0,limit)
 }
 return async(query,titles)=>{
  const left=[101,...encode(query,62),102],logits=[];
  for(let offset=0;offset<titles.length;offset+=12){
   const rows=titles.slice(offset,offset+12).map(s=>[...left,...encode(s,46),102]);
   const dims=[rows.length,Math.max(...rows.map(x=>x.length))],feeds={};
   for(const name of net.inputNames){
    const data=new BigInt64Array(dims[0]*dims[1]);
    rows.forEach((row,i)=>row.forEach((x,j)=>data[i*dims[1]+j]=BigInt(name==='input_ids'?x:name==='attention_mask'?1:Number(j>=left.length))));
    feeds[name]=new ort.Tensor('int64',data,dims)
   }
   const result=await net.run(feeds);
   logits.push(...result.logits.data)
  }
  if(logits.some(x=>!Number.isFinite(x)))throw Error('Invalid relevance score');
  return logits
 }
}
if(typeof module!=='undefined')module.exports=makePairs;
