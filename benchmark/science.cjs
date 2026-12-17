// MIT. Reruns the browser research engine, then scores the returned IDs outside it.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {predict}=require('../engine/evidence.js'),open=require('../engine/open.cjs');
const dir=process.argv[2],write=process.argv.includes('--write');
const read=f=>fs.readFileSync(path.join(dir,f),'utf8').trim().split(/\r?\n/);
const lines=f=>read(f).map(s=>JSON.parse(s));
const round=x=>+x.toFixed(5),mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const sum=a=>a.reduce((s,n)=>s+n,0);
function save(file,data){
 const dest=path.resolve(__dirname,file);
 if(write)fs.writeFileSync(dest,JSON.stringify(data)+'\n');
 else assert.deepEqual(JSON.parse(JSON.stringify(data)),JSON.parse(fs.readFileSync(dest)));
}
function fit(rows){
 // Regularized logistic calibration. Only the local top-ranked result is scored.
 const average=rows[0].x.map((_,j)=>mean(rows.map(r=>r.x[j])));
 const sd=average.map((m,j)=>Math.sqrt(mean(rows.map(r=>(r.x[j]-m)**2)))||1);
 const beta=[0,...average.map(()=>0)];
 const vectors=rows.map(({x,y})=>({x:[1,...x.map((v,i)=>(v-average[i])/sd[i])],y}));
 for(let i=0;i<500;i++){
  const g=beta.map((v,j)=>j?.015*v:0);
  for(const {x,y} of vectors){
   const err=1/(1+Math.exp(-sum(x.map((v,j)=>v*beta[j]))))-y;
   x.forEach((v,j)=>g[j]+=err*v/rows.length)
  }
  g.forEach((v,j)=>beta[j]-=.3*v)
 }
 return {mean:average,sd,beta}
}
const dcg=grades=>sum(grades.slice(0,10).map((g,j)=>g/Math.log2(j+2)));
const at=(rank,k)=>Number(rank>0&&rank<=k);
function science(){
 const idx=open();
 const dev=lines('claims_dev.jsonl'),train=lines('claims_train.jsonl');
 const used=new Set(dev.flatMap(r=>[...r.cited_doc_ids,...Object.keys(r.evidence).map(Number)]));
 const phrase=q=>q.toLowerCase().replace(/[^a-z0-9]/g,'');
 const known=new Set(dev.map(r=>phrase(r.claim)));
 const clean=train.filter(r=>Object.keys(r.evidence).length&&!known.has(phrase(r.claim))&&
  ![...r.cited_doc_ids,...Object.keys(r.evidence).map(Number)].some(id=>used.has(id)));
 const keys=xs=>xs.map(x=>idx.docs[x.id][1]);
 const targets=r=>Object.keys(r.evidence).map(Number);
 const trainRows=[];
 for(const r of clean){
  const res=idx.search(r.claim);
  if(res.features)trainRows.push({x:res.features,y:Number(targets(r).includes(keys(res.results)[0]))})
 }
 const model=fit(trainRows);
 save('../engine/calibration.json',model);
 const cases=[],reliability=[],controls=[],ids=new Set(idx.docs.map(d=>d[1]));
 for(const r of dev){
  const gold=targets(r);assert(gold.every(x=>ids.has(x)));
  const label=gold.length?r.evidence[gold[0]][0].label:'UNRESOLVED';
  const res=idx.search(r.claim,{calibration:model});
  const ranked=keys(res.results).slice(0,10);
  const position=xs=>keys(xs).slice(0,10).findIndex(id=>gold.includes(id))+1;
  const rank=position(res.results),isHit=rank===1;
  if(gold.length){
   if(res.p!==null)reliability.push([res.p,Number(isHit)]);
   const absent=idx.search(r.claim,{calibration:model,exclude:new Set(gold)});
   assert(!keys(absent.results).some(id=>gold.includes(id)));
   controls.push({any:absent.results.length>0,high:absent.p>=.75})
  }
  cases.push({id:r.id,claim:r.claim,label,gold,rank,baseline:position(res.literal),neutral:position(res.plain),reserved:position(res.reserved),cues:position(res.cues),
   results:ranked,challenge:keys(res.counter),p:res.p===null?null:round(res.p)})
 }
 const labeled=cases.filter(x=>x.gold.length);
 const summary=rs=>({count:rs.length,first:rs.filter(x=>x.rank===1).length,
  five:sum(rs.map(x=>at(x.rank,5))),ten:sum(rs.map(x=>at(x.rank,10))),
  baseline:sum(rs.map(x=>at(x.baseline,10))),neutral:sum(rs.map(x=>at(x.neutral,10))),
  reserved:sum(rs.map(x=>at(x.reserved,10))),cues:sum(rs.map(x=>at(x.cues,10))),
  combined:rs.filter(x=>x.gold.some(g=>x.results.includes(g)||x.challenge.slice(0,10).includes(g))).length,
  all:rs.filter(x=>x.gold.every(g=>x.results.includes(g))).length,
  challengeHits:rs.filter(x=>x.gold.some(g=>x.challenge.slice(0,10).includes(g))).length,
  reciprocalRank:round(mean(rs.map(x=>x.rank?1/x.rank:0)))});
 const byPaper=new Map();
 for(const x of labeled)for(const id of x.gold){
  if(!byPaper.has(id))byPaper.set(id,[]);
  byPaper.get(id).push(x)
 }
 const pairs=[...byPaper].filter(([,xs])=>new Set(xs.map(x=>x.label)).size===2);
 const both=pairs.filter(([id,xs])=>xs.every(x=>x.results.includes(id))).length;
 const buckets=[[0,.4],[.4,.75],[.75,1.01]].map(([low,high])=>{
  const rows=reliability.filter(([p])=>p>=low&&p<high);
  return {low,n:rows.length,predicted:rows.length?round(mean(rows.map(r=>r[0]))):null,correct:sum(rows.map(r=>r[1]))}
 });
 const unresolved=cases.filter(x=>!x.gold.length);
 const stats={records:idx.docs.length,calibrationClaims:clean.length,calibrationRows:trainRows.length,overall:summary(labeled),
  support:summary(labeled.filter(x=>x.label==='SUPPORT')),against:summary(labeled.filter(x=>x.label==='CONTRADICT')),
  pairs:pairs.length,both,controls:controls.length,absentAny:controls.filter(x=>x.any).length,absentHigh:controls.filter(x=>x.high).length,
  unresolved:unresolved.length,unresolvedHigh:unresolved.filter(x=>x.p>=.75).length,
  rated:reliability.length,brier:round(mean(reliability.map(([p,y])=>(p-y)**2))),
  ece:round(sum(buckets.filter(b=>b.n).map(b=>Math.abs(b.predicted*b.n-b.correct)))/reliability.length),buckets};
 console.log(JSON.stringify(stats,null,2));
 save('scientific.json',{stats,cases})
}
function graded(){
 const idx=open(path.join(dir,'tcindex')),judgments=new Map();
 for(const l of read('test.tsv').slice(1)){
  const [q,id,r]=l.split('\t');
  if(!judgments.has(q))judgments.set(q,new Map());
  judgments.get(q).set(id,Number(r))
 }
 const questions=lines('queries.jsonl').map(q=>{
  const labels=judgments.get(q._id),ideal=dcg([...labels.values()].sort((a,b)=>b-a));
  const result=idx.search(q.text);
  const grade=xs=>{
   const ids=xs.slice(0,10).map(x=>idx.docs[x.id][1]);
   const grades=ids.map(id=>labels.get(id)??null);
   return {ids,grades,ndcg:round(dcg(grades.map(n=>n??0))/ideal)}
  };
  return {id:q._id,question:q.text,shown:grade(result.results),reserved:grade(result.reserved),neutral:grade(result.plain),lexical:grade(result.literal)}
 });
 const stats={records:idx.docs.length,judgments:sum([...judgments.values()].map(m=>m.size)),questions:questions.length};
 for(const mode of ['lexical','neutral','reserved','shown']){
  const rows=questions.map(x=>x[mode]),all=rows.flatMap(r=>r.grades),judged=all.filter(g=>g!==null);
  stats[mode]={ndcg:round(mean(rows.map(r=>r.ndcg))),returned:all.length,judged:judged.length,
   unjudged:all.length-judged.length,irrelevant:judged.filter(g=>g===0).length,
   partial:judged.filter(g=>g===1).length,full:judged.filter(g=>g===2).length,
   firstFull:rows.filter(r=>r.grades[0]===2).length,topTenFull:rows.filter(r=>r.grades.includes(2)).length}
 }
 console.log(stats);
 save('graded.json',{stats,questions})
}
if(process.argv.includes('--trec'))graded();else science()
