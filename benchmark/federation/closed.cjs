'use strict';
// Exploratory only. Directly search the source collection before looking up any labels.
const fs=require('node:fs'),idx=require('../../engine/passages.cjs')('../passage/tc');
const rows=JSON.parse(fs.readFileSync('context.json'));
const rank=q=>idx.search(q,[],5000).rows.map(x=>idx.docs[x.id][1]);
const results=rows.map(({id,claim,question})=>({id,claim:rank(claim),question:rank(question)}));
const refs=JSON.parse(fs.readFileSync('diagnostic-gold.json'));
const cases=results.map(({id,claim,question})=>{
 const pos=a=>a.findIndex(k=>refs[id].includes(k))+1;
 return {id,claim:pos(claim),question:pos(question)}
});
for(const key of ['claim','question'])console.log(key,[10,50,500,5000].map(n=>cases.filter(x=>x[key]&&x[key]<=n).length));
fs.writeFileSync('closed.json',JSON.stringify(cases));
