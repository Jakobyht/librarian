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
const shards=[load('../passage/tc','tc.bin','../evidence/trec.jsonl')];
assert.equal(hash('extra.json'),'981e01b7f3b52ed808c288758b15a6cbdb1fcf8b35eb78ad3bddef4cb53827c2');
const output=fs.openSync('reader.jsonl','wx');
for(const {id,claim,question} of JSON.parse(fs.readFileSync('extra.json'))){
 const main=D.retrieve(shards,net,claim),ask=D.retrieve(shards,net,question);
 for(const ctx of [false,true]){
  const pool=D.pool(main,ctx?ask:null);
  const a=D.refine(pool,net,claim,ctx?question:'',classifier);
  const rows=a.thirty.map(x=>[x.key,x.text||x.shard.idx.docs[x.id][0]]);
  fs.writeSync(output,JSON.stringify({id,ctx,claim,rows,baseline:a.ten.map(r=>r.key),pool:pool.map(r=>r.key)})+'\n')
 }
}
fs.closeSync(output)
