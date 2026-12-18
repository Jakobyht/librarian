// Inputs are private, ordered identically to segments-build.cjs. Title first, then body.
'use strict';
const fs=require('node:fs'),z=require('node:zlib'),rl=require('node:readline'),S=require('./segments.js'),sig=require('./signatures.js');
const packed=fs.readFileSync(__dirname+'/potion.bin');
const net=require('./semantic.js').encoder(require('./vocab.json'),packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length));
async function build(src,out){
 const lines=()=>rl.createInterface({input:fs.createReadStream(src),crlfDelay:Infinity});
 const sample=new Float64Array(128);
 let i=0,n=0;
 for await(const line of lines()){
  if(i++%103!==0)continue;
  const [title,,,,body]=JSON.parse(line);
  for(const s of [title,...S.split(body)]){
   const v=net.embed(s);for(let j=0;j<128;j++)sample[j]+=v[j];n++
  }
 }
 const mean=Float32Array.from(sample,x=>x/n),buf=new Uint32Array(4*1800000);
 i=n=0;
 for await(const line of lines()){
  const [title,,,,body]=JSON.parse(line);
  for(const s of [title,...S.split(body)]){
   if(n>=buf.length)throw Error('Index too large');
   sig.encode(net.embed(s),mean,buf,n);n+=4
  }
  if(++i%20000===0)console.log(src,i,n/4,new Date().toISOString())
 }
 const bytes=Buffer.concat([Buffer.from(mean.buffer),Buffer.from(buf.buffer,0,n*4)]);
 fs.writeFileSync(out,z.gzipSync(bytes,{level:1}));console.log('Done',src,i,n/4)
}
(async()=>{for(let i=2;i<process.argv.length;i+=2)await build(process.argv[i],process.argv[i+1])})().catch(e=>{console.error(e.message);process.exitCode=1});
