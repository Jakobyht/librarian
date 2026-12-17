// Verify the post-evaluation empty-state guard leaves all measured lists intact.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const guard=require('../engine/input.js'),E=require('../engine/search.js');
const dir=process.argv[2],read=name=>fs.readFileSync(path.join(dir,name),'utf8');
for(const [set,log] of [['fresh','fresh'],['audit','repeat'],['prior','prior'],['dev','dev2']]){
 const src=['prior','dev'].includes(set)?__dirname+'/../engine/neural':dir+'/tc';
 const dict=new Set(JSON.parse(z.gunzipSync(fs.readFileSync(src+'/dictionary.bin')))[0]);
 const rows=read(log+'.jsonl').trim().split('\n').map(l=>JSON.parse(l));
 const items=JSON.parse(read(set+'.json'));
 let hidden=0;
 for(const [i,r] of rows.entries()){
  const n=E.terms(items[i].claim).filter(w=>dict.has(w)).length;
  if(!guard(n,r.pool.find(x=>x.dense===1).sim,r.normal.length+r.old.length)&&r.new.length)hidden++
 }
 console.log(set,hidden,'lists changed');
 if(hidden)process.exitCode=1
}
