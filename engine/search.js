// MIT · The same analyzer runs at build time and query time.
'use strict';
const SearchEngine=(()=>{
 const ignore=new Set('a an the do did does is are was were how what which where who why when can could would should of for to by in on at as and or with it about there i my me der die das ein eine wie was wann ist sind von und oder im den dem'.split(' '));
 function normalize(w){
  if(w==='gravitational'||w==='gravitation')return 'gravity';
  if(w.endsWith('ies')&&w.length>5)return w.slice(0,-3)+'y';
  if(w.length>4&&w.endsWith('s')&&!/(ss|us|is|ics|ous|ness)$/.test(w))return w.slice(0,-1);
  return w
 }
 function words(s){
  const raw=String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  return raw.filter(t=>!ignore.has(t)).map(normalize)
 }
 const terms=s=>[...new Set(words(s))];
 const needed=n=>n<=3?n:Math.ceil(.75*n);
 function build(pages,date){
  const docs=[],postings=Object.create(null);
  for(const page of pages){
   const {title,issuer,url,paragraphs}=page;
   const body=words(paragraphs.join(' ')),heading=words(title);
   if(!body.length)continue;
   const id=docs.length, counts=new Map();
   for(const t of body)counts.set(t,(counts.get(t)||0)+1);
   for(const t of new Set(heading))if(!counts.has(t))counts.set(t,0);
   for(const [t,n] of counts)(postings[t]??=[]).push([id,n,heading.includes(t)?1:0]);
   const original=paragraphs[0].split(/\s+/);
   docs.push({title,issuer,url,length:body.length,text:original.slice(0,20).join(' '),truncated:original.length>20});
  }
  return {date,docs,postings,avg:docs.reduce((n,r)=>n+r.length,0)/Math.max(1,docs.length)}
 }
 function lookup(index,q){
  const start=performance.now(),query=terms(q),N=index.docs.length;
  const found=new Map(),lists=[];
  for(const word of query){
   const list=Object.hasOwn(index.postings,word)?index.postings[word]:[];
   const idf=Math.log(1+(N-list.length+0.5)/(list.length+0.5));
   lists.push({word,count:list.length,weight:+idf.toFixed(2),ids:list.slice(0,8).map(x=>x[0])});
   for(const [id,tf,heading] of list){
    const hit=found.get(id)||{id,score:0,hit:[],title:0};
    const length=index.docs[id].length;
    // BM25 with k1=1.2 and b=0.75. A separate title match adds one IDF.
    hit.score+=idf*(tf*2.2/(tf+1.2*(.25+.75*length/index.avg))+heading);
    hit.hit.push(word);hit.title+=heading;found.set(id,hit)
   }
  }
  const eligible=[...found.values()].filter(x=>x.hit.length>=needed(query.length)&&x.title>0);
  eligible.sort((a,b)=>b.score-a.score);
  const seen=new Set(),rows=[];
  for(const x of eligible){
   const {length,...d}=index.docs[x.id],base=d.url.split('#')[0];
   if(seen.has(base))continue;
   seen.add(base);
   rows.push({...d,provider:'Science index',category:'Government',excerptProvider:d.issuer,level:'Page excerpt',kind:'Explanation',date:'',author:'',
    indexed:{id:x.id,date:index.date,terms:query,hit:x.hit,score:+x.score.toFixed(3)}});
   if(rows.length===12)break
  }
  return {rows,trace:{query,lists,N,visited:found.size,allTerms:[...found.values()].filter(x=>x.hit.length===query.length).length,eligible:eligible.length,date:index.date,ms:+(performance.now()-start).toFixed(2)}}
 }
 return {words,terms,needed,build,lookup}
})();
if(typeof module!=='undefined')module.exports=SearchEngine;
