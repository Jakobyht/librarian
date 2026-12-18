'use strict';
// Pool papers by identifier. Each engine votes at most once per paper.
// Multiple routes from one engine cannot simulate independent agreement.
const Fuse=(()=>{
 const S=typeof module==='undefined'?Segments:require('./segments.js');
 function rank(claim,lists,model){
  const words=new Set(S.words(claim)),q=model?.embed(claim),map=new Map(),groups=new Set();
  for(const {provider,route,rows} of lists)for(const [index,r] of rows.entries()){
   if(!r.url||!r.title)continue;
   const keys=r.keys.length?r.keys:['url:'+r.url.split('#')[0]];
   const matches=[...new Set(keys.map(k=>map.get(k)).filter(Boolean))];
   const g=matches.shift()||{rows:[],keys:new Set()};
   for(const other of matches){
    g.rows.push(...other.rows);groups.delete(other);
    for(const k of other.keys)g.keys.add(k)
   }
   groups.add(g);
   for(const k of keys)g.keys.add(k);
   for(const k of g.keys)map.set(k,g);
   g.rows.push({...r,provider,route,rank:index+1})
  }
  const out=[];
  for(const g of groups){
   const votes=new Map(),routes=[];
   for(const r of g.rows){
    const value=(r.route==='challenge'?.85:1)*20/(19+r.rank);
    votes.set(r.provider,Math.max(votes.get(r.provider)||0,value));
    routes.push({provider:r.provider,route:r.route,rank:r.rank})
   }
   const best=g.rows.reduce((a,b)=>a.text.length>=b.text.length?a:b);
   const v=model?.embed(best.title+' '+best.text.slice(0,800));
   const similarity=v?v.reduce((sum,x,i)=>sum+x*q[i],0):0;
   const terms=new Set(S.words(best.title+' '+best.text));
   const matched=[...words].filter(t=>terms.has(t));
   const coverage=matched.length/Math.max(1,words.size);
   const weight=[...votes.values()].sort((a,b)=>b-a);
   const consensus=weight[0]+.45*weight.slice(1).reduce((a,b)=>a+b,0);
   const retracted=g.rows.some(r=>r.retracted);
   const score=consensus+.8*coverage+(model?.65*similarity:0)-(retracted?3:0);
   out.push({...best,keys:[...g.keys],routes,matched,similarity,score,retracted})
  }
  return out.sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url,'en'))
 }
 function local(idx,claim){
  const r=idx.search(claim,[],50);
  return {provider:'Local',route:'topic',rows:r.rows.map(x=>{
   const [title,key,year,field]=idx.docs[x.id];
   return {title,year,text:'',url:field?'https://doi.org/'+key:'https://api.semanticscholar.org/CorpusID:'+key,keys:field?['doi:'+key.toLowerCase()]:[]}
  })}
 }
 return {rank,local}
})();
if(typeof module!=='undefined')module.exports=Fuse;
