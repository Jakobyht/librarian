// MIT. Queries stay in this local worker. Only fixed assets are downloaded.
'use strict';
importScripts('segments.js','passages.js','mix.js','medical.js');
let core,older,readable;
async function asset(file,json=false){
 for(let attempt=0;attempt<2;attempt++){
  try{
   const r=await fetch(file,{credentials:'omit',cache:attempt?'reload':'default'});
   if(!r.ok)throw Error('Asset not available');
   const body=new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
   return json?await body.json():new Uint8Array(await body.arrayBuffer())
  }catch(e){if(attempt)throw e}
 }
}
async function load(){
 const [docs,dict,lengths,starts,positions]=await Promise.all([asset('research/records.bin',true),asset('windows/dictionary.bin',true),asset('windows/lengths.bin'),asset('windows/starts.bin'),asset('windows/positions.bin')]);
 return Passages.create(docs,dict,lengths,new Uint32Array(starts.buffer),positions)
}
async function combine(idx){
 importScripts('search.js','semantic.js','evidence.js','discovery.js');
 const read=async(file,json)=>{
  const response=await fetch(file,{credentials:'omit'});
  if(!response.ok)throw Error('Missing model');
  return json?response.json():response.arrayBuffer()
 };
 const [dict,lists,packed,lex,weights,concepts,u,v]=await Promise.all([asset('research/terms.bin',true),asset('research/lists.bin'),asset('research/directions.bin'),read('vocab.json',true),read('potion.bin'),asset('neural/dictionary.bin',true),asset('neural/concepts.bin'),asset('neural/topics.bin')]);
 const model=Library.encoder(lex,weights);
 const index=Evidence.index(idx.docs,dict,lists,packed,model);
 // TinyBERT runs *after* pool assembly and cannot affect membership.
 return Discovery.create(index,model,packed,concepts,new Int8Array(u.buffer),new Int8Array(v.buffer),async(q,t)=>t.map(()=>0))
}
self.onmessage=async({data:{q,fields,mode,onlyOpen,files,texts,question}})=>{
 try{
  if(mode==='medical'){
   self.postMessage({scores:await medical(q,texts,files)});return
  }
  const idx=await(core??=load());
  const open=await(readable??=asset('windows/open.bin',true).then(lines=>new Map(lines.map(([i,license,text])=>[i,text]))));
  const result=idx.search(q,fields,5000),primary=result.rows;
  const byID=new Map(primary.map(r=>[r.id,r]));
  let ids=primary.map(x=>x.id);
  if(mode==='mixed'){
   const model=await(older??=combine(idx));
   const previous=(await model.candidates([q,...fields].join(' ').trim())).rows.map(r=>r.id);
   ids=blend(previous,ids)
  }
  const fromQuestion=new Set();
  let extra;
  if(question){
   extra=idx.search(question,[],500);
   const asked=extra.rows.map(x=>x.id);
   const pool=new Set();
   for(let j=0;j<ids.length;j++){
    pool.add(ids[j]);
    if(pool.size===ids.length)break;
    if(asked[j]!==undefined&&!pool.has(asked[j])){
     pool.add(asked[j]);fromQuestion.add(asked[j]);byID.set(asked[j],extra.rows[j])
    }
    if(pool.size===ids.length)break
   }
   ids=Array.from(pool)
  }
  if(onlyOpen)ids=ids.filter(i=>open.has(i));
  const selected=ids.slice(0,mode==='mixed'?ids.length:50).map(id=>byID.get(id)||{id,flags:0,at:0,score:0});
  const matches=new Map(idx.matches(result,selected.filter(x=>!fromQuestion.has(x.id))).map(x=>[x.id,x]));
  if(extra)for(const item of idx.matches(extra,selected.filter(x=>fromQuestion.has(x.id))))matches.set(item.id,{...item,asked:true});
  const rows=selected.map(s=>{
   const r=matches.get(s.id);
   const body=open.get(r.id),parts=body?Segments.split(body):[];
   const at=r.at||parts.length;
   return {...r,doc:idx.docs[r.id],at,text:parts[at-1]||'',before:parts[at-2],after:parts[at],fallback:!r.at}
  });
  self.postMessage({rows,total:idx.segments,matched:result.examined,preview:open.size,terms:result.terms})
 }catch(e){
  if(mode!=='medical'){core=older=readable=null}
  self.postMessage({error:mode==='medical'?'Could not score these passages. Check the model files or try a shorter claim.':'Index unavailable. Please retry the search.'})
 }
}
