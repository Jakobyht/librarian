'use strict';
// Run in the private evaluation cache after holdout.py.
const fs=require('node:fs');
const prior=JSON.parse(fs.readFileSync('unseen.json')).filter(r=>Object.keys(r.evidence).length).map(r=>{
 const labels={};
 for(const [id,e] of Object.entries(r.evidence))(labels[e.label==='CONTRADICT'?'Refutes':'Supports']??=[]).push(Number(id));
 return {id:r.id,claim:r.claim,labels}
});
const dev=require('./scientific.json').cases.filter(r=>r.gold.length).map(r=>({id:r.id,claim:r.claim,labels:{[r.label==='CONTRADICT'?'Refutes':'Supports']:r.gold}}));
for(const [name,rows] of Object.entries({prior,dev}))fs.writeFileSync(name+'.json',JSON.stringify(rows))
