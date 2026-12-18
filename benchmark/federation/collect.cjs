// Run in the private data directory. No keys, no proxy and no paid fallback.
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),F=require('../../engine/federation.js');
const raw=fs.readFileSync('queries.json');
if(crypto.createHash('sha256').update(raw).digest('hex')!=='163c6cf4e46ca90ca12f9ea35664e6acd3155f157a54ddd27f44ed7e62b57031')throw Error('Different query set');
const jobs=JSON.parse(raw).flatMap(({id,claim})=>F.requests(F.plan(claim)).map(req=>({id,req})));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync('cache',{recursive:true});
async function run(name,interval){
 let next=0,stopped=false,count=0;
 const get=async link=>{
  for(let trial=0;trial<2;trial++){
   if(stopped)throw Error('Quota exhausted');
   await delay(Math.max(0,next-Date.now()));next=Date.now()+interval;
   try{
    const reply=await fetch(link,{signal:AbortSignal.timeout(20000),credentials:'omit',redirect:'error'});
    if(reply.ok)return await reply.json();
    if(reply.status===429&&name==='OpenAlex')stopped=true;
    if(reply.status===429)next=Date.now()+Math.max(4000,1000*Number(reply.headers.get('retry-after')||4));
    throw Error('HTTP '+reply.status)
   }catch(e){if(trial||name==='OpenAlex')throw e;await delay(1600)}
  }
 };
 for(const {id,req} of jobs.filter(j=>j.req[0]===name)){
  const file='cache/'+[id,name,req[1]].join('-')+'.json';
  if(fs.existsSync(file))continue;
  try{
   const group=await F.collect(req,get);
   fs.writeFileSync(file,JSON.stringify(group));
   if(++count%10===0)console.log(name,count,new Date().toISOString());
  }catch(e){
   console.log(name,id,req[1],e.message.slice(0,70));if(stopped)return
  }
 }
}
Promise.all([run('Crossref',1120),run('PubMed',395),run('OpenAlex',650)]).catch(e=>{console.error(e.message);process.exitCode=1});
