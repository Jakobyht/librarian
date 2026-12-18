// MIT. Optional local biomedical inference. Only model files leave the origin as requests.
'use strict';
const medical=(()=>{
 const root='https://huggingface.co/SigmaHealth/MedCPT-Cross-Encoder-onnx/resolve/5a709d7ae171ec590f48649bd305945a742dd8cd/';
 const signature=['222c017aa3a75ee63a3b05f16e15c945e62edf081d3d135676ac57c910235d8a','6e046044df8a2fcedb10607075dca187cae61d806c0d80a96c5b81017edc90c9'];
 let session;
 async function load(files){
  const paths=['onnx/model_quantized.onnx','tokenizer.json'];
  const [weights,json]=await Promise.all(paths.map(async (path,i)=>{
   const response=files?files[i]:await fetch(root+path,{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!files&&!response.ok)throw Error('Model download failed');
   const bytes=await response.arrayBuffer();
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
   if(digest!==signature[i])throw Error('Model integrity check failed');
   return bytes
  }));
  const dict=new Map(Object.entries(JSON.parse(new TextDecoder().decode(json)).model.vocab));
  function encode(s){
   const out=[];
   for(const w of s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+|[^\s]/gu)||[]){
    const part=[];
    for(let i=0;i<w.length;){
     let j=w.length,id;
     while(j>i&&(id=dict.get((i?'##':'')+w.slice(i,j)))===undefined)j--;
     if(i===j){part.length=0;part.push(1);break}
     part.push(id);i=j
    }
    out.push(...part)
   }
   return out
  }
  if(typeof ort==='undefined')importScripts('neural/ort.wasm.min.js');
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
  ort.env.wasm.wasmPaths=new URL('neural/',self.location.href).href;
  const net=await ort.InferenceSession.create(new Uint8Array(weights),{executionProviders:['wasm']});
  return async(q,passages)=>{
   const left=[2,...encode(q),3],scores=[];
   for(const p of passages){
    const row=[...left,...encode(p),3];
    if(row.length>512)throw Error('Input exceeds model context');
    const feeds={};
    for(const name of net.inputNames){
     const x=BigInt64Array.from(row,(v,j)=>BigInt(name==='input_ids'?v:name==='attention_mask'?1:Number(j>=left.length)));
     feeds[name]=new ort.Tensor('int64',x,[1,x.length])
    }
    const value=(await net.run(feeds)).logits.data[0];
    if(!Number.isFinite(value))throw Error('Invalid model output');
    scores.push(value)
   }
   return scores
  }
 }
 return async(q,p,files)=>{
  try{return await (await(session??=load(files)))(q,p)}
  catch(e){session=null;throw e}
 }
})();
