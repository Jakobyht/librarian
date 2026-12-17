// MIT. Compact term lists and four-bit vectors. No queries or evidence labels here.
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),readline=require('node:readline');
const L=require('./semantic.js'),E=require('./search.js');
const model=L.encoder(require('./vocab.json'),fs.readFileSync(__dirname+'/potion.bin').buffer);
const [input,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const docs=[],index=new Map(),vectors=[];
function save(file,content){
 const data=Buffer.isBuffer(content)?content:Buffer.from(JSON.stringify(content));
 const packed=zlib.gzipSync(data,{level:6});
 fs.writeFileSync(out+'/'+file+'.bin',packed);
 console.log(file,packed.length)
}
function cue(s){
 return (/\b(no (?:significant |statistically significant |clear |detectable |consistent |measurable |beneficial )?(?:evidence|effect|difference|association|relationship|benefit|correlation|impact|change)|not (?:significantly |statistically )?(?:associated|related|significant|correlated|different)|did not (?:increase|improve|reduce|affect|find|alter|show)|null (?:result|effect|finding)s?)\b/i.test(s)?1:0)
  |(/\b(failed to (?:replicate|reproduce|confirm)|failure to (?:replicate|reproduce)|nonreplication|unsuccessful replication|not replicated|could not (?:replicate|confirm|reproduce))\b/i.test(s)?2:0)
  |(/\b(contrary to|contradicts?|inconsistent with|opposite (?:direction|effect|trend)|counterexample|conflicting (?:results|evidence))\b/i.test(s)?4:0)
}
async function build(){
 for await(const line of readline.createInterface({input:fs.createReadStream(input),crlfDelay:Infinity})){
  const [title,key,year,field,text]=JSON.parse(line),id=docs.length;
  const body=E.words(text),head=E.words(title),terms=new Map();
  for(const w of body)if(w.length<55)terms.set(w,(terms.get(w)||0)+1);
  for(const w of head)terms.set(w,(terms.get(w)||0)+3);
  docs.push([title,key,year,field,cue(title+' '+text),body.length+head.length]);
  const v=model.embed(title+' '+title+' '+text);
  const max=Math.max(...v,-Math.min(...v))||1,code=x=>Math.round(x*7/max)+7;
  const bytes=Buffer.alloc(64);
  for(let i=0;i<64;i++)bytes[i]=(code(v[i*2])<<4)|code(v[i*2+1]);
  vectors.push(bytes);
  for(const [w,tf] of terms){
   if(!index.has(w))index.set(w,[]);
   index.get(w).push(id*32+Math.min(tf,15)*2+Number(head.includes(w)))
  }
  if(id%20000===0)console.log(id,index.size)
 }
 const dict=[],buf=Buffer.alloc(140*1024*1024);
 let off=0;
 function write(n){while(n>=128){buf[off++]=(n&127)|128;n>>>=7}buf[off++]=n}
 for(const w of [...index.keys()].sort()){
  const postings=index.get(w);
  if(postings.length===1&&!(postings[0]&1))continue;
  dict.push(w);write(postings.length);let prev=0;
  for(const v of postings){
   const id=v>>>5;
   write((id-prev)*16+((v>>>1)&15));prev=id
  }
 }
 if(off>buf.length)throw Error('Increase build buffer');
 console.log('docs',docs.length,'terms',dict.length);
 save('records',docs);save('terms',dict);save('lists',buf.subarray(0,off));save('directions',Buffer.concat(vectors))
}
build().catch(e=>{console.error(e);process.exitCode=1});
