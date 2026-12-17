'use strict';
const fs=require('node:fs'),path=require('node:path'),C=require('../engine/contrast.js');
const [mode,file,dir]=process.argv.slice(2);
const pairs=JSON.parse(fs.readFileSync(file));
if(mode==='fit'){
 const corpus=new Map(fs.readFileSync(path.join(dir,'corpus.jsonl'),'utf8').trim().split('\n').map(l=>{const r=JSON.parse(l);return [r.doc_id,r.abstract]}));
 for(const line of fs.readFileSync(path.join(dir,'claims_train.jsonl'),'utf8').trim().split('\n')){
  const r=JSON.parse(line);
  for(const [doc,items] of Object.entries(r.evidence))for(const item of items)
   pairs.push([r.claim,item.sentences.map(i=>corpus.get(+doc)[i]).join(' '),item.label==='CONTRADICT'?'Refutes':'Supports'])
 }
 const data=pairs.map(([q,p,l])=>[C.features(q,p).x,Number(l==='Refutes')]);
 const beta=new Array(data[0][0].length).fill(0);
 for(let i=0;i<800;i++){
  const g=beta.map((x,j)=>j?x:0);
  for(const [x,y] of data){
   const err=1/(1+Math.exp(-x.reduce((s,v,j)=>s+v*beta[j],0)))-y;
   x.forEach((v,j)=>g[j]+=err*v)
  }
  g.forEach((v,j)=>beta[j]-=v/data.length)
 }
 fs.writeFileSync(__dirname+'/../engine/screen.json',JSON.stringify({beta,cutoff:-.65,n:data.length})+'\n')
}
const model=require('../engine/screen.json');
let flags=0,correct=0,positives=0;
for(const [q,p,l] of pairs){
 const r=C.check(q,p,model);
 positives+=Number(l==='Refutes');
 if(r.flag){flags++;correct+=Number(l==='Refutes')}
}
const summary={pairs:pairs.length,flags,correct,positives};
console.log(summary);
if(mode==='score'&&dir)fs.writeFileSync(dir,JSON.stringify(summary)+'\n');
