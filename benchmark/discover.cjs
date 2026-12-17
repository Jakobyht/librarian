'use strict';
// This phase has access to query text only. Evaluation labels stay out of both
// shortlists, the ONNX session and the final ranker.
const fs=require('node:fs'),path=require('node:path');
const [file,dir,extra,out,mode='claim']=process.argv.slice(2);
const discovery=require('../engine/discovery.js');
(async()=>{
 const items=JSON.parse(fs.readFileSync(file));
 const idx=await require('../engine/discovery.cjs')(dir==='live'?undefined:dir,extra==='live'?undefined:extra);
 const topics=new Map();
 const output=fs.openSync(out,'w');
 const ids=xs=>xs.map(x=>idx.docs[x.id][1]);
 for(const [i,x] of items.entries()){
  const q=mode==='question'?x.question:mode==='context'?x.question+' '+x.claim:x.claim;
  const data=await idx.candidates(q);
  const result=discovery.rank(data,q);
  if(x.question&&!topics.has(x.question))topics.set(x.question,(await idx.candidates(x.question)).base.results);
  const topic=topics.get(x.question)||[];
  const obj={id:x.id,topic:ids(topic),context:ids(discovery.withContext(result.counter,topic)),normal:ids(data.base.results),old:ids(data.base.counter),new:ids(result.counter),
   dense:ids(data.best),pool:data.rows.map(({id,dense,normal,challenge,lexical,literal,cross,cue,semantic,original})=>
    ({id,key:idx.docs[id][1],dense,normal,challenge,lexical,literal,cross,cue,sim:semantic?.sim,independent:!original}))};
  fs.writeSync(output,JSON.stringify(obj)+'\n');
  if(i%20===0)console.log(i,items.length,new Date().toISOString())
 }
 fs.closeSync(output)
})().catch(err=>{console.error(err.message);process.exitCode=1});
