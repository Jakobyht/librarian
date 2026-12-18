// MIT. Search individual segments. Collapse to one candidate per paper.
'use strict';
const Passages=(()=>{
 const S=typeof module==='undefined'?Segments:require('./segments.js');
 const weak=new Set(S.words('people person many number often effective effect increase decrease impact take taking risk treatment disease high low level response infection patient year health evidence change likely important associated potential possible known new time common significant show report data group case first severe condition develop treatment cause found result including symptoms protect problem public prevent spread help positive negative different higher suggest good benefit better usually provide recommend currently appear according need research'));
 function create(docs,dict,lengths,starts,postings){
  const n=docs.length,m=lengths.length,loc=new Map(),owner=new Uint32Array(m);
  if(starts.length!==n+1||starts[n]!==m)throw Error('Document alignment failed');
  for(let i=0;i<n;i++)owner.fill(i,starts[i],starts[i+1]);
  let off=0;
  function read(){
   let a=0,shift=0,b;
   do{b=postings[off++];a|=(b&127)<<shift;shift+=7}while(b&128);
   return a
  }
  for(const w of dict){
   const df=read();loc.set(w,[off,df]);
   let i=0;while(i<df)if(postings[off++]<128)i++
  }
  if(off!==postings.length)throw Error('Postings alignment failed');
  const sums=new Float32Array(m),bits=new Uint8Array(m),counts=new Uint8Array(m);
  const pop=new Uint8Array(16);for(let i=1;i<16;i++)pop[i]=pop[i>>1]+(i&1);
  function search(query,facets=[],depth=1000){
   const fields=facets.slice(0,4).map(s=>new Set(S.words(s)));
   const terms=[...new Set(S.words(query+' '+facets.join(' ')))].filter(t=>loc.has(t)).slice(0,64);
   const detail=[],seen=[];
   let norm=0;
   for(const w of terms){
    const [start,df]=loc.get(w);
    const mask=fields.reduce((b,f,i)=>b|(f.has(w)?1<<i:0),0);
    const idf=Math.min(8,Math.log(1+(m-df+.5)/(df+.5)));
    const weight=Math.pow(idf,.84)*(mask?1.6:weak.has(w)?.48:1);
    detail.push({w,weight,mask,start,df});
    norm+=weight;
    off=start;
    let j=0;
    for(let i=0;i<df;i++){
     j+=read();
     if(!counts[j]++)seen.push(j);
     sums[j]+=weight;bits[j]|=mask
    }
   }
   if(!seen.length)return {rows:[],terms,detail,examined:0};
   const active=new Uint8Array(n),rows=[];
   for(const j of seen){
    const id=owner[j];
    if(active[id])continue;
    active[id]=1;
    const a=starts[id],b=starts[id+1];
    let best=0,at=0,peak=0,total=0,flags=0;
    for(let k=a+1;k<b;k++){
     if(!counts[k])continue;
     const score=sums[k]*(1+.12*Math.log1p(counts[k]))/(.82+.18*lengths[k]/20);
     const neighbor=Math.max(k>a+1?sums[k-1]:0,k+1<b?sums[k+1]:0);
     const lit=(score+.18*neighbor)*(1+.12*pop[bits[k]])*(k===b-1?1.055:1);
     if(lit>best){best=lit;at=k-a;peak=counts[k]}
     flags|=bits[k];total+=sums[k]
    }
    if(!at)continue;
    const head=sums[a],support=total/(1+.032*(b-a));
    const score=(best+.36*head+.21*Math.min(support,2*norm))*(1+.10*pop[flags])/norm;
    rows.push({id,at,score,peak,flags,local:best/norm,head:head/norm,body:support/norm})
   }
   for(const j of seen){sums[j]=0;counts[j]=0;bits[j]=0}
   const examined=rows.length;
   rows.sort((a,b)=>b.score-a.score||a.id-b.id);
   rows.length=Math.min(depth,rows.length);
   return {rows,terms,detail,examined}
  }
  function matches(result,rows){
   const selected=new Map(rows.map(r=>[starts[r.id]+r.at,[]]));
   for(const {w,df,start} of result.detail){
    off=start;
    let j=0;
    for(let i=0;i<df;i++){j+=read();selected.get(j)?.push(w)}
   }
   return rows.map(r=>({...r,hit:selected.get(starts[r.id]+r.at)}))
  }
  return {search,matches,docs,segments:m-n}
 }
 return {create}
})();
if(typeof module!=='undefined')module.exports=Passages;
