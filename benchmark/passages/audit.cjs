'use strict';
// Observe the published engine at 1b25253 without changing its cutoffs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const [cache,tc]=process.argv.slice(2);
const source=fs.readFileSync(__dirname+'/../../engine/evidence.js','utf8').replace('return {results,features,p,','return {debug:{shortlist,plain,hits,k,broad,eligible},results,features,p,');
const old={exports:{}};
vm.runInThisContext('(function(module,require){'+source+'})')(old,x=>require('../../engine/'+x));
const idx=require('../../engine/open.cjs')(tc,old.exports);
const byID=new Map(idx.docs.map((d,i)=>[d[1],i]));
const prior=require('../discovery.json').fresh.cases.filter(r=>r.direction==='Refutes');
const data=JSON.parse(fs.readFileSync(cache+'/fresh.json'));
const logs=fs.readFileSync(cache+'/fresh.jsonl','utf8').trim().split('\n').map(l=>JSON.parse(l));
const out=[];
for(const [i,r] of data.entries()){
 if(!r.labels.Refutes)continue;
 const keys=new Set(r.labels.Refutes.map(t=>byID.get(t)));
 const res=idx.search(r.claim),d=res.debug;
 const pos=list=>1+list.findIndex(x=>keys.has(x.id??x));
 const x=logs[i];assert.equal(x.id,r.id);
 const actual=x.pool.some(y=>keys.has(y.id));
 assert.equal(actual,prior.find(c=>c.id===r.id).pool);
 const lexical=pos(d.shortlist),variants=pos(d.broad),normal=pos(d.eligible);
 const dense=x.dense.findIndex(k=>keys.has(byID.get(k)))+1;
 const stage=!keys.size?'unlinked':actual?'found':normal?'truncated':lexical||variants?'filtered':'outside';
 const targetWords=Math.max(0,...Array.from(keys,k=>d.hits[k]));
 out.push({id:r.id,stage,dense,lexical,variants,normal,words:d.k,matched:targetWords,budget:x.pool.length,
  duplicateHit:x.pool.some(y=>r.passages.Refutes.includes(y.key)),belowMinimum:targetWords<Math.min(3,Math.max(1,Math.ceil(d.k*.36)))})
}
const counts={};
for(const x of out)counts[x.stage]=(counts[x.stage]||0)+1;
console.log(counts,'outside below min',out.filter(r=>r.stage==='outside'&&r.belowMinimum).length,'duplicate-inclusive',out.filter(r=>r.duplicateHit).length);
assert.equal(counts.found,21);
const file=__dirname+'/audit.json';
if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify({counts,cases:out})+'\n');
else assert.deepEqual(require(file),{counts,cases:out});
