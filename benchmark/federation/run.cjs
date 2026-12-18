// Private cache working directory. Inputs contain query text only. Output has IDs, no snippets.
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const F=require('../../engine/federation.js'),Fuse=require('../../engine/fuse.js');
const root=path.resolve(__dirname,'../..');
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for(const row of fs.readFileSync(__dirname+'/frozen.sha256','utf8').trim().split('\n')){
 const [hash,file]=row.split('  ');if(sha(path.join(root,file))!==hash)throw Error('Different '+file)
}
if(sha('queries.json')!=='163c6cf4e46ca90ca12f9ea35664e6acd3155f157a54ddd27f44ed7e62b57031')throw Error('Different queries');
const queries=JSON.parse(fs.readFileSync('queries.json'));
const local=require('../../engine/passages.cjs')(),packed=fs.readFileSync(root+'/engine/potion.bin');
const model=require('../../engine/semantic.js').encoder(require('../../engine/vocab.json'),packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length));
const api=require('../../engine/web-providers.cjs').create();
const web=['Brave','Perplexity'].filter(n=>process.argv.includes('--'+n.toLowerCase()));
const tag=web.join('-')||'academic';
for(const p of web)if(api.status()[p]<queries.length*(p==='Brave'?2:1))throw Error('Insufficient free allocation for '+p);
const filename='runs-'+tag+'.jsonl';
const ids=rows=>rows.map(r=>r.keys.filter(k=>/^(doi|pmc|pmid):/.test(k)));
async function run(){
 const output=fs.openSync(filename,'wx');
 for(const {claim,id} of queries){
  const files=F.requests(F.plan(claim)).map(([p,r])=>'cache/'+[id,p,r].join('-')+'.json');
  const groups=files.map((f,i)=>{
   if(fs.existsSync(f))return JSON.parse(fs.readFileSync(f));
   if(!process.argv.includes('--allow-outages'))throw Error('Missing '+f);
   const [provider,route]=F.requests(F.plan(claim))[i];
   return {provider,route,error:'Unavailable',rows:[]}
  });
  const a=[...groups,Fuse.local(local,claim)];
  const w=web.length?await api.run(claim,web,true):[];
  const all=[...a,...w],topic=a.filter(g=>g.route==='topic');
  const out={id,requests:all.map(g=>[g.provider,g.route,g.rows.length,!!g.error]),arms:{}};
  const arm=(key,lists,m=model)=>{out.arms[key]=ids(Fuse.rank(claim,lists,m))};
  for(const name of ['Local','OpenAlex','Crossref','PubMed',...web]){
   const src=all.filter(x=>x.provider===name);
   out.arms[name]=ids(src[0].rows);
   if(src.length>1)arm(name+'Both',src)
  }
  arm('topic',topic);arm('lexical',a,null);arm('academic',a);
  if(web.length){
   for(const name of web)arm('with'+name,[...a,...w.filter(r=>r.provider===name)]);
   arm('web',w);arm('combined',all);arm('combinedLexical',all,null)
  }
  fs.writeSync(output,JSON.stringify(out)+'\n')
 }
 fs.closeSync(output);console.log(filename,queries.length)
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
