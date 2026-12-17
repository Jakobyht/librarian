'use strict';
// Run *after* ranking. Use stable row IDs and never transfer test text to the site.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const [dir]=process.argv.slice(2);
for(const list of ['discovery','frozen'])for(const row of fs.readFileSync(__dirname+'/'+list+'.sha256','utf8').trim().split('\n')){
 const [expected,file]=row.split('  ');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.resolve(__dirname,'..',file))).digest('hex'),expected)
}
const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
const readJSON=file=>JSON.parse(read(file+'.json'));
const previous=new Set(readJSON('audit').map(r=>r.topic));
function interval(k,n){
 const p=k/n,z=1.96,a=1+z*z/n,b=p+z*z/(2*n),d=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n);
 return [(b-d)/a,(b+d)/a].map(x=>+x.toFixed(5))
}
const live=new Set(JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(__dirname+'/../engine/research/records.bin'))).map(d=>d[1]));
const report={passage:readJSON('passage')};
for(const [set,log] of [['fresh','fresh'],['audit','repeat'],['prior','prior'],['dev','dev2']]){
 const data=readJSON(set),rows=read(log+'.jsonl').trim().split('\n').map(l=>JSON.parse(l));
 assert.equal(data.length,rows.length);
 const cases=[];
 for(const [i,r] of rows.entries()){
  const x=data[i];assert.equal(x.id,r.id);
  for(const k of ['normal','old','new','dense','topic','context'])assert.equal(new Set(r[k]).size,r[k].length);
  for(const [direction,refs] of Object.entries(x.labels)){
   const targets=x.passages?.[direction]||refs;
   const hit=(list,ids=refs)=>1+list.findIndex(y=>ids.includes(y));
   const metrics={};
   for(const k of ['normal','old','new','dense','topic','context']){
    metrics[k]=hit(r[k].slice(0,10));
    metrics[k+'Any']=hit(r[k].slice(0,10),targets)
   }
   const pool=r.pool;
   const ce=pool.slice().sort((a,b)=>b.cross-a.cross||a.id-b.id).slice(0,10);
   cases.push({id:x.id,direction,covered:x.passages?!!refs.length:refs.some(k=>live.has(k)),linked:x.passages?!!targets.length:targets.some(k=>live.has(k)),...metrics,
    outsidePreviousTopics:set==='fresh'&&!previous.has(x.topic),cross:hit(ce.map(y=>y.key)),
    dense100:hit(r.dense),pool:pool.some(y=>refs.includes(y.key)),added:pool.some(y=>y.independent&&refs.includes(y.key)),
    unique:!pool.some(y=>!y.independent&&refs.includes(y.key))&&pool.some(y=>y.independent&&refs.includes(y.key)),
    independentHit:r.new.slice(0,10).some(k=>refs.includes(k)&&pool.some(y=>y.key===k&&y.independent))})
  }
 }
 function summary(label){
  const group=cases.filter(x=>x.direction===label);
  const count=fn=>group.filter(fn).length;
  const stats={n:group.length};
  for(const k of Object.keys(group[0]).slice(2))stats[k]=count(x=>x[k]);
  return {...stats,both:count(x=>x.new||x.normal),gain:count(x=>x.new&&!x.old),loss:count(x=>x.old&&!x.new),
   outsideHits:count(x=>x.new&&x.outsidePreviousTopics),ci:interval(stats.new,group.length)}
 }
 const stats={against:summary('Refutes'),support:summary('Supports')};
 report[set]={...stats,cases};
 console.log(set,stats.against,'supports',stats.support.old,stats.support.new,stats.support.context)
}
assert.equal(report.audit.against.old,16);assert.equal(report.prior.against.old,84);assert.equal(report.dev.against.old,53);
const target=__dirname+'/discovery.json';
if(process.argv.includes('--write'))fs.writeFileSync(target,JSON.stringify(report)+'\n');
else assert.deepEqual(require(target),report)
