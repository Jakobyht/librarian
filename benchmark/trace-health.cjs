'use strict';
// Observe the old immutable retrieval code without sending targets to search.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../engine/evidence.js','utf8').replace('return {results,features,p,','return {debug:{shortlist,plain,hits,k,broad,eligible},results,features,p,');
const old={exports:{}};
vm.runInThisContext('(function(module,require){'+src+'})')(old,x=>require('../engine/'+x));
const idx=require('../engine/open.cjs')(process.argv[2],old.exports);
const byID=new Map(idx.docs.map((d,i)=>[d[1],i]));
const prior=require('./heldout-health.json').cases.filter(r=>r.direction==='Refutes');
const data=JSON.parse(fs.readFileSync(process.argv[3]));
const out=[];
for(const [i,r] of data.entries()){
 if(!r.labels.Refutes)continue;
 const keys=new Set(r.labels.Refutes.map(t=>byID.get(t)));
 const res=idx.search(r.claim),d=res.debug;
 const pos=list=>1+list.findIndex(x=>keys.has(x.id??x));
 const rank=pos(res.counter.slice(0,10));
 assert.equal(rank,prior.find(c=>c.id===i+1).revised[1]);
 const lexical=pos(d.shortlist),variants=pos(d.broad),normal=pos(res.results.slice(0,10));
 const stage=!keys.size?'unlinked':rank?'hit':normal?'other list':pos(d.eligible)?'rank':lexical||variants?'filter':'outside';
 out.push({id:i+1,stage,rank,normal,lexical,variants,eligible:pos(d.eligible),words:d.k,
    matched:Math.max(0,...Array.from(keys,k=>d.hits[k])),issue:r.issues.Refutes,topic:r.topic})
}
const counts={};
for(const x of out)counts[x.stage]=(counts[x.stage]||0)+1;
console.log(counts);
const file=__dirname+'/health-audit.json';
if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify({counts,cases:out})+'\n');
else assert.deepEqual(require(file),{counts,cases:out});
