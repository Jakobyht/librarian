'use strict';
// Run with Node 22+. Hold expected titles outside the retrieval code.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {libraryRow,rankRecords,combine}=require('../catalog.js');
const lib=require('../engine/vectors.cjs')(),dev=require('./dev.json'),test=require('./test.json');
const modes=['words','vector','hybrid','shown'];
const questions=process.argv.includes('--dev')?dev:test;
assert.equal(new Set([...dev,...test].map(q=>q[1])).size,dev.length+test.length);
assert.equal(new Set([...dev,...test].map(q=>q[0])).size,dev.length+test.length);
const titles=new Set(lib.docs.filter(d=>d.pid).map(d=>d.title));
const times=[],records=[];
async function evaluate(){
 for(const [query,target] of questions){
  assert(titles.has(target));
  const ranks=[];
  for(const name of modes){
   const shown=name==='shown';
   const {results,trace}=lib.search(query,shown?'hybrid':name,shown);
   let docs=results.map(r=>lib.docs[r.id]);
   if(shown){
    times.push(trace.ms);
    const rows=results.map(r=>libraryRow(query,{...r,doc:lib.docs[r.id]}));
    const items=await combine([{s:{route:'Topic',provider:'Local library'},rows}]);
    docs=rankRecords({query,items});
    assert.deepEqual(docs.map(x=>x.title),rows.map(x=>x.title))
   }
   ranks.push(1+docs.findIndex(d=>d.title===target&&!d.doi))
  }
  records.push([query,target,...ranks])
 }
 times.sort((a,b)=>a-b);
 const scores=modes.map((mode,i)=>{
  const ranks=records.map(row=>row[2+i]);
  return {mode,first:ranks.filter(x=>x===1).length,five:ranks.filter(x=>x&&x<=5).length,
   mrr10:+(ranks.reduce((s,x)=>s+(x&&x<=10?1/x:0),0)/questions.length).toFixed(4)}
 });
 const hit=x=>x>0&&x<=5;
 const gain=records.filter(r=>!hit(r[2])&&hit(r[4])).length,loss=records.filter(r=>hit(r[2])&&!hit(r[4])).length;
 const hashes={};
 for(const file of ['articles.json','papers.json','vocab.json','potion.bin','vectors.bin','semantic.js','search.js']){
  hashes[file]=crypto.createHash('sha256').update(fs.readFileSync(__dirname+'/../engine/'+file)).digest('hex')
 }
 const summary={count:questions.length,documents:lib.docs.length,scores,gain,loss,hashes};
 console.table(scores);console.log({gain,loss,medianMs:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)]});
 if(questions===test){
  const filename=__dirname+'/results.json';
  if(process.argv.includes('--write'))fs.writeFileSync(filename,JSON.stringify({...summary,records})+'\n');
  else assert.deepEqual({...summary,records},require(filename))
 }
}
evaluate().catch(e=>{console.error(e);process.exitCode=1});
