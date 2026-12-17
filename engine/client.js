// MIT. The worker receives query text via a local message only.
'use strict';
function lookupClient(science=false){
 let worker,sequence=0;
 const jobs=new Map();
 function stop(){
  worker?.terminate();worker=null;
  for(const job of jobs.values())job.reject(Error('Local library unavailable'));
  jobs.clear()
 }
 return (query,compare=false,question='')=>new Promise((resolve,reject)=>{
  if(!worker){
   worker=new Worker('engine/worker.js');
   worker.onerror=stop;
   worker.onmessage=({data})=>{
    const job=jobs.get(data.id);
    if(!job)return;
    jobs.delete(data.id);
    data.error?job.reject(Error('Index unavailable')):job.resolve(data)
   }
  }
  const id=++sequence,timeout=setTimeout(stop,science?90000:30000);
  jobs.set(id,{resolve:d=>{clearTimeout(timeout);resolve(d)},reject:e=>{clearTimeout(timeout);reject(e)}});
  worker.postMessage({id,query,compare,science,question})
 })
}
const localLookup=lookupClient(),researchLookup=lookupClient(true);
