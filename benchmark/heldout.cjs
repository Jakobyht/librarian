// MIT. Frozen comparison. Inspect labels only after the two rankings are returned.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const open=require('../engine/open.cjs'),[mode,dir]=process.argv.slice(2);
assert(['live','open','health'].includes(mode));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
for(const row of fs.readFileSync(__dirname+'/frozen.sha256','utf8').trim().split('\n')){
 const [expected,file]=row.split('  ');assert.equal(hash(fs.readFileSync(path.resolve(__dirname,'..',file))),expected)
}
assert.equal(hash(fs.readFileSync(__dirname+'/original.cjs','utf8').replace("require('../engine/search.js')","require('./search.js')")),'f68d48d2ddb6145d29658dd6aa93118155f0e30f1ff433300743d90d91558589');
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const input=mode==='health'?Object.entries(read('health.json')).map(([claim,labels],i)=>({id:i+1,claim,labels})):read('unseen.json').map(({id,claim,evidence})=>{
 const labels={};
 for(const [doc,item] of Object.entries(evidence))(labels[item.label==='SUPPORT'?'Supports':'Refutes']??=[]).push(Number(doc));
 return {id,claim,labels}
});
const location=mode==='open'?path.join(dir,'openindex'):mode==='health'?path.join(dir,'tcindex'):undefined;
let n,ids;
function evaluate(engine){
 const idx=open(location,engine);n=idx.docs.length;
 ids=new Set(idx.docs.map(r=>r[1]));assert.equal(ids.size,n);
 const ranked=new Map();
 for(const {claim,id} of input){
  const res=idx.search(claim);
  const keys=xs=>xs.slice(0,10).map(r=>idx.docs[r.id][1]);
  ranked.set(id,[keys(res.results),keys(res.counter)])
 }
 return ranked
}
const base=evaluate(require('./original.cjs'));
global.gc?.();
const revised=evaluate(require('../engine/evidence.js'));
function interval(k,n){
 const p=k/n,z=1.96,a=1+z*z/n,b=p+z*z/(2*n),d=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n);
 return [(b-d)/a,(b+d)/a].map(x=>+x.toFixed(5))
}
const cases=[];
for(const {id,labels} of input)for(const [direction,refs] of Object.entries(labels)){
 const targets=[...new Set(refs)].filter(k=>ids.has(k));
 function score(run){return run.get(id).map(list=>1+list.findIndex(key=>targets.includes(key)))}
 cases.push({id,direction,present:targets.length>0,old:score(base),revised:score(revised)})
}
function summary(direction){
 const group=cases.filter(x=>x.direction===direction);
 const covered=group.filter(r=>r.present).length;
 const stats={n:group.length,covered};
 for(const [name,index] of [['research',0],['counter',1],['either',2]]){
  const hit=xs=>index===2?xs.some(Boolean):!!xs[index];
  const count=fn=>group.filter(fn).length;
  const before=count(x=>hit(x.old)),after=count(x=>hit(x.revised));
  stats[name]={before,after,gained:count(x=>hit(x.revised)&&!hit(x.old)),lost:count(x=>!hit(x.revised)&&hit(x.old)),
   ci95:interval(after,group.length),conditional95:interval(after,covered)}
 }
 return stats
}
const report={mode,documents:n,claims:input.length,against:summary('Refutes'),support:summary('Supports'),cases};
const dest=__dirname+'/heldout-'+mode+'.json';
if(process.argv.includes('--write'))fs.writeFileSync(dest,JSON.stringify(report)+'\n');
else assert.deepEqual(report,JSON.parse(fs.readFileSync(dest)));
console.log(mode,n,JSON.stringify(report.against),JSON.stringify(report.support))
