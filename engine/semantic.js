// MIT. Shared by the browser worker, vector builder and offline evaluator.
'use strict';
const Library=(()=>{
 const E=typeof module==='undefined'?SearchEngine:require('./search.js');
 const D=128;
 function encoder(vocab,buffer){
  if(buffer.byteLength!==vocab.length*(D+4))throw Error('Model size mismatch');
  const ids=new Map(vocab.map((s,i)=>[s,i]));
  const scale=new Float32Array(buffer,0,vocab.length),table=new Int8Array(buffer,vocab.length*4);
  // English WordPiece. Discard unknown words and special tokens.
  function split(text){
   const parts=[];
   for(const word of text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+|[\p{P}\p{S}]/gu)||[]){
    if(word.length>100)continue;
    const before=parts.length;
    for(let i=0;i<word.length;){
     let j=word.length,id;
     while(j>i){
      id=ids.get((i?'##':'')+word.slice(i,j));
      if(id!==undefined)break;
      j--
     }
     if(j===i){parts.length=before;break}
     parts.push(id);i=j
    }
   }
   return parts
  }
  function embed(text){
   const v=new Float32Array(D);
   for(const id of split(text))for(let j=0;j<D;j++)v[j]+=scale[id]*table[id*D+j];
   // The mean and sum have the same unit direction.
   const norm=Math.hypot(...v)||1;
   for(let j=0;j<D;j++)v[j]/=norm;
   return v
  }
  return {embed,tokens:s=>split(s).map(i=>vocab[i])}
 }
 function documents(articles,papers){
  return articles.map(([title,text,pid])=>({title,text,pid})).concat(
   papers.map(([title,doi,issuer,year,field])=>({title,doi,issuer,year,field,text:''})))
 }
 function pack(docs,model){
  const packed=new Int8Array(docs.length*D);
  docs.forEach(({title,text},i)=>{
   const v=model.embed(text?title+' '+title+' '+text:title);
   for(let j=0;j<D;j++)packed[i*D+j]=Math.round(127*v[j])
  });
  return packed
 }
 function index(docs,model,packed){
  const N=docs.length,postings=new Map(),lengths=new Uint32Array(N);
  if(packed.length!==N*D)throw Error('Collection size mismatch');
  const vectors=new Float32Array(N*D);
  let total=0;
  docs.forEach(({title,text},id)=>{
   const body=E.words(text),head=E.words(title),counts=new Map();
   lengths[id]=body.length+head.length;total+=lengths[id];
   for(const w of body)counts.set(w,(counts.get(w)||0)+1);
   for(const w of head)counts.set(w,(counts.get(w)||0)+2.5);
   for(const [w,tf] of counts){
    if(!postings.has(w))postings.set(w,[]);
    postings.get(w).push(id,tf)
   }
   const norm=Math.hypot(...packed.subarray(id*D,id*D+D))||1;
   for(let j=0;j<D;j++)vectors[id*D+j]=packed[id*D+j]/norm
  });
  function search(query,mode='hybrid',screen=true){
   const start=performance.now(),words=E.terms(query),v=model.embed(query);
   const lexical=new Float32Array(N),hits=new Uint16Array(N);
   let weight=0;
   for(const w of words){
    const list=postings.get(w)||[],df=list.length/2,idf=Math.log((N+1)/(df+.5));
    weight+=idf;
    for(let i=0;i<list.length;i+=2){
     const id=list[i],tf=list[i+1];
     lexical[id]+=idf*tf*2.2/(tf+1.2*(.55+.45*lengths[id]*N/total));
     hits[id]++
    }
   }
   const results=[];
   if(words.length)for(let id=0;id<N;id++){
    let c=0;
    for(let j=0;j<D;j++)c+=vectors[id*D+j]*v[j];

    const fraction=hits[id]/words.length,b=lexical[id]/weight;
    const score=mode==='words'?b:mode==='vector'?c:b+.65*c;
    if(score<=0||!screen&&results.length>=12&&score<=results[11].score)continue;
    if(screen){
     // Short queries invite spurious one-word matches. For long questions
     // allow a distinctive subset, especially when the vector agrees.
     const short=words.length<=3;
     const exact=fraction===1&&(c>=.4||words.length===1&&E.words(docs[id].title).includes(words[0]));
     const related=short?fraction>0&&c>=.70:hits[id]>=2&&(c>=.38||b>=.78)||fraction>0&&c>=.65;
     if(!exact&&!related&&c<.82)continue;
     if(words.length===1&&c<.55&&!E.words(docs[id].title).includes(words[0]))continue;
    }
    results.push({id,score,cos:c,bm25:lexical[id],fraction});
    if(!screen&&results.length>=12){results.sort((a,b)=>b.score-a.score);results.length=12}
   }
   results.sort((a,b)=>b.score-a.score||a.id-b.id);
   if(screen&&results.length){
    const floor=results[0].score*.69;
    while(results.at(-1).score<floor)results.pop()
   }
   return {results:results.slice(0,12),trace:{N,query,mode,terms:words,pieces:model.tokens(query),eligible:results.length,ms:+(performance.now()-start).toFixed(2)}}
  }
  return {docs,search}
 }
 return {encoder,documents,pack,index}
})();
if(typeof module!=='undefined')module.exports=Library;
