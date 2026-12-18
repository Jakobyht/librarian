// MIT. Delta-encode a term's sentence IDs. Never ship unlicensed abstract text.
'use strict';
const fs=require('node:fs'),z=require('node:zlib'),readline=require('node:readline'),S=require('./segments.js');
const [file,dir,raw]=process.argv.slice(2);
fs.mkdirSync(dir,{recursive:true});
const save=(name,bytes)=>fs.writeFileSync(dir+'/'+name+'.bin',z.gzipSync(Buffer.isBuffer(bytes)?bytes:JSON.stringify(bytes)));
(async()=>{
 const postings=new Map(),lengths=[],starts=[],keys=[],docs=[],license=new Map(),open=[];
 if(raw)for(const f of fs.readdirSync(raw).filter(f=>f.endsWith('.json')).sort()){
  for(const d of JSON.parse(fs.readFileSync(raw+'/'+f)).results){
   if(['cc-by','cc0'].includes(d.primary_location?.license)&&d.doi)license.set(d.doi.toLowerCase().replace('https://doi.org/',''),d.primary_location.license)
  }
 }
 for await(const line of readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity})){
  const [title,key,year,field,body]=JSON.parse(line);
  const parts=S.split(body);
  if(license.has(key))open.push([docs.length,license.get(key),body]);
  starts.push(lengths.length);keys.push(key);docs.push([title,key,year,field]);
  for(const part of [title,...parts]){
   const terms=new Set(S.words(part)),id=lengths.length;
   lengths.push(Math.min(255,terms.size));
   for(const t of terms){
    const l=postings.get(t);
    if(l)l.push(id);else postings.set(t,[id])
   }
  }
 }
 starts.push(lengths.length);
 const buf=Buffer.alloc(120*1024*1024),dict=[];
 let off=0;
 function write(n){while(n>=128){buf[off++]=(n&127)|128;n>>>=7}buf[off++]=n}
 for(const w of [...postings.keys()].sort()){
  const list=postings.get(w);
  if(list.length<2)continue;
  dict.push(w);write(list.length);
  let prev=0;
  for(const n of list){write(n-prev);prev=n}
 }
 if(off>buf.length)throw Error('Increase build buffer');
 save('dictionary',dict);save('lengths',Buffer.from(lengths));save('starts',Buffer.from(Uint32Array.from(starts).buffer));
 save('positions',buf.subarray(0,off));
 if(!raw)save('docs',docs);
 else{
  const actual=JSON.parse(z.gunzipSync(fs.readFileSync(__dirname+'/research/records.bin')));
  if(actual.length!==keys.length||keys.some((k,i)=>k!==actual[i][1]))throw Error('Index order mismatch');
  // OpenAlex primary-location license, original source identified by DOI.
  save('open',open)
 }
 console.log(JSON.stringify({papers:docs.length,segments:lengths.length-docs.length,terms:dict.length,open:open.length}))
})().catch(err=>{console.error(err.message);process.exitCode=1});
