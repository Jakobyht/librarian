'use strict';
// Run separately per corpus. No gold identifiers, passage labels or evaluation files here.
const path=require('node:path'),fs=require('node:fs'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for(const l of fs.readFileSync(__dirname+'/frozen.sha256','utf8').trim().split('\n')){
 const [h,file]=l.split('  ');assert.equal(hash(path.join(root,file)),h,file)
}
const D=require('../../engine/deep.js'),classifier=require('../../engine/stance.json');
const packed=fs.readFileSync(root+'/engine/potion.bin');
const net=require('../../engine/semantic.js').encoder(require('../../engine/vocab.json'),packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length));
const unzip=file=>{const b=z.gunzipSync(fs.readFileSync(file));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
function load(dir,sig,source,aliases){
 const idx=require('../../engine/passages.cjs')(dir);
 const body=fs.readFileSync(source,'utf8').trimEnd().split('\n').map((line,i)=>{
  const row=JSON.parse(line);assert.equal(row[1],idx.docs[i][1]);return row[4]
 });
 assert.equal(body.length,idx.docs.length);
 return D.setup(idx,new Uint32Array(unzip((dir||root+'/engine/windows')+'/starts.bin')),unzip(sig),i=>body[i],aliases)
}
const mode=process.argv[2];assert(['health','trial','prior'].includes(mode));
const trials=mode==='trial';
const shards=trials?[load(undefined,'live.bin','../evidence/research.jsonl',JSON.parse(fs.readFileSync('aliases.json'))),load('trials','trials.bin','trials.jsonl')]:[load('../passage/tc','tc.bin','../evidence/trec.jsonl')];
const count=new Set(shards.flatMap(s=>s.keys)).size;
const file=mode==='prior'?'../federate/context.json':'queries.json';
if(mode!=='prior')assert.equal(hash(file),'160bce8bf41fef6a648d3a557b1d0e7552adf1a040ef726adc07ba0b63b1e2c8');
const queries=JSON.parse(fs.readFileSync(file)).filter(x=>x.id.startsWith(trials?'E':'H'));
const ids=a=>a.map(x=>x.key);
const output=fs.openSync(mode+'.jsonl','wx');
const questions=new Map();
for(const [i,{id,claim,question}] of queries.entries()){
 const main=D.retrieve(shards,net,claim);
 if(question&&!questions.has(question))questions.set(question,D.retrieve(shards,net,question));
 const ask=questions.get(question);
 for(const ctx of (ask?[false,true]:[false])){
  const pool=D.pool(main,ctx?ask:null);
  const a=D.refine(pool,net,claim,ctx?question:'',classifier);
  const stages=[pool,a.five,a.hundred,a.thirty,a.ten].map(ids);
  for(const [j,stage] of stages.entries()){
   assert.equal(stage.length,[5000,500,100,30,10][j]);assert.equal(new Set(stage).size,stage.length);
   if(j){const prev=new Set(stages[j-1]);assert(stage.every(k=>prev.has(k)))}
  }
  const row={id,count,ctx,stages,uncued:ids(a.uncued),lexical:ids(main.lex),meaning:ids(main.semantic),asked:ctx?ids(ask.lex):[],leads:ids(a.ten.filter(r=>r.check?.lead))};
  fs.writeSync(output,JSON.stringify(row)+'\n')
 }
 if(i%5===0)console.log(mode,i,queries.length,count,new Date().toISOString())
}
fs.closeSync(output)
