'use strict';
// Run in the private cache. The query files and corpus contain no judgments.
const fs=require('node:fs'),open=require('../../engine/passages.cjs'),S=require('../../engine/segments.js'),mix=require('../../engine/mix.js');
const [set,source,prior]=process.argv.slice(2);
const health=['blind','development'].includes(set);
const queries=JSON.parse(fs.readFileSync(health?set+'.json':set+'-blind.json'));
const idx=open(health?'tc':set);
const ids=idx.docs.map(r=>r[1]),offset=new Map(ids.map((k,i)=>[k,i]));
const earlier=health?fs.readFileSync(prior,'utf8').trim().split('\n').map(l=>JSON.parse(l)):null;
const output=fs.openSync(set+'-ranked.jsonl','w');
const store=health?fs.openSync(set+'-pairs.jsonl','w'):null;
const texts=health?fs.readFileSync(source,'utf8').trimEnd().split('\n').map((line,i)=>{
 const r=JSON.parse(line);
 if(ids[i]!==r[1])throw Error('Document order mismatch');
 return r[4]
}):null;
for(const [i,x] of queries.entries()){
 const r=idx.search(x.claim,[],5000);
 const order=r.rows.map(y=>ids[y.id]);
 const row={id:x.id,passage:order.slice(0,health?5000:100)};
 if(health){
  if(x.id!==earlier[i].id)throw Error('Claim order mismatch');
  const old=earlier[i].pool.map(y=>y.key);
  const shortlist=mix(old,order);
  if(shortlist.length!==old.length||new Set(shortlist).size!==old.length)throw Error('Unmatched budgets');
  const question=idx.search(x.question,[],500).rows.map(y=>ids[y.id]);
  const contextual=[...new Set(shortlist.flatMap((id,k)=>[id,question[k]]).filter(Boolean))].slice(0,old.length);
  Object.assign(row,{old,shortlist,contextual,question:question.slice(0,old.length)});
  const byID=new Map(r.rows.map(y=>[ids[y.id],y.at]));
  const pairs=shortlist.map(k=>{
   const parts=S.split(texts[offset.get(k)]),at=byID.get(k)||parts.length;
   return [k,at,parts[at-1]||'',!!byID.get(k)]
  });
  fs.writeSync(store,JSON.stringify({id:x.id,claim:x.claim,pairs})+'\n')
 }
 fs.writeSync(output,JSON.stringify(row)+'\n')
}
fs.closeSync(output);if(health)fs.closeSync(store);
console.log(set,queries.length,idx.docs.length,idx.segments)
