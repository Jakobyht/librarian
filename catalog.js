'use strict';
// Browser-only public metadata adapters. Catalog failures remain visible.
const Engine=typeof module!=='undefined'?require('./engine/search.js'):SearchEngine;
const providersList=['Science index','OpenAlex','Crossref','GOV.UK','data.europa.eu','Local library','Research index'];
const simple=x=>String(x??'').replace(/<\/?[\w:]+(?:\s[^>]*)?>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
const translated=x=>typeof x==='string'?x:x?.en||Object.values(x||{})[0]||'';
function secure(s){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function endpoint(p,q){
 const [base,params]={
 'OpenAlex':['https://api.openalex.org/works',{search:q,per_page:12,select:'id,title,doi,publication_date,primary_location,authorships,type,abstract_inverted_index,is_retracted,open_access,cited_by_count'}],
 'Crossref':['https://api.crossref.org/works',{'query.title':q,rows:12,filter:'type:journal-article'}],
 'GOV.UK':['https://www.gov.uk/api/search.json',{q,count:12}],
 'data.europa.eu':['https://data.europa.eu/api/hub/search/search',{q,limit:12,filter:'dataset'}]
 }[p];
 return base+'?'+new URLSearchParams(params);
}
function decodeRow(p,x){
 let r={provider:p,excerptProvider:p,category:'Academic',title:x.title,date:'',text:'',issuer:'',author:''};
 if(p==='OpenAlex'){
  const loc=x.primary_location||{},words=[];
  for(const [w,places] of Object.entries(x.abstract_inverted_index||{}))for(const i of places)if(i>=0&&i<20000)words[i]=w;
  Object.assign(r,{doi:x.doi,kind:x.type,date:x.publication_date,issuer:loc.source?.display_name,index:secure(x.id),free:secure(x.open_access?.oa_url),url:secure(loc.landing_page_url)||secure(x.id),text:words.join(' '),author:(x.authorships||[]).slice(0,3).map(a=>a.author?.display_name).filter(Boolean).join(', '),retracted:x.is_retracted,citations:x.cited_by_count})
 }else if(p==='Crossref'){
  Object.assign(r,{doi:x.DOI,title:x.title?.[0],url:secure(x.URL),kind:x.type,date:x.issued?.['date-parts']?.[0]?.[0],issuer:x['container-title']?.[0]||x.publisher,text:x.abstract,author:(x.author||[]).slice(0,3).map(a=>[a.given,a.family].filter(Boolean).join(' ')).join(', '),citations:x['is-referenced-by-count']})
 }else if(p==='GOV.UK'){
  if(!x.link?.startsWith('/'))return;
  Object.assign(r,{category:'Government',kind:x.format,date:x.public_timestamp,issuer:(x.organisations||[]).map(o=>o.title).filter(Boolean).join(', '),text:x.description,url:'https://www.gov.uk'+x.link})
 }else{
  if(!x.id)return;
  Object.assign(r,{category:'Public data',title:translated(x.title),kind:'dataset',issuer:translated(x.catalog?.title),date:x.issued,country:x.country?.label,text:translated(x.description),files:x.distributions?.length,url:'https://data.europa.eu/data/datasets/'+encodeURIComponent(x.id)+'?locale=en'})
 }
 for(const k of ['title','issuer','author','kind','text','date'])r[k]=simple(r[k]);
 r.kind=r.kind.replace(/[-_]/g,' ');r.date=r.date.slice(0,10);
 r.doi=simple(r.doi).toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//,'');
 if(r.doi)r.url='https://doi.org/'+r.doi;
 r.url=secure(r.url);if(!r.title||!r.url)return;
 r.issuer||='Issuer unreported';
 r.truncated=r.text.length>4200;r.text=r.text.slice(0,4200);
 r.level=!r.text?'Title only':r.category==='Academic'?'Abstract':'Description';
 return r
}
function libraryRow(query,{doc:d,id,score,cos,bm25}){
 const paper=!!d.doi;
 const url=paper?'https://doi.org/'+d.doi:'https://en.wikipedia.org/wiki/'+encodeURIComponent(d.title.replaceAll(' ','_'));
 return {provider:'Local library',title:d.title,doi:d.doi,url:secure(url),issuer:paper?d.issuer||'OpenAlex':'Wikipedia contributors',
  author:'',text:d.text,fragment:!paper,truncated:!paper,category:paper?'Academic':'Reference',date:String(d.year||''),
  excerptProvider:paper?'OpenAlex':'Wikipedia via DPR',level:paper?'Title only':'Archive passage',kind:paper?'Article':'Reference',
  passageId:d.pid,field:d.field,local:[{query,id,score,cos,bm25}]}
}
function researchRow(query,r,i,challenge){
 const [title,key,year,field]=r.doc,doi=field?key:undefined;
 const url=doi?'https://doi.org/'+doi:'https://api.semanticscholar.org/CorpusID:'+key;
 return {provider:'Research index',category:'Academic',kind:'Article',title,doi,url:secure(url),
  date:year?String(year):'',field,author:'',issuer:doi?'OpenAlex':'Semantic Scholar · SciFact',
  excerptProvider:'Indexed title and abstract terms',level:'Abstract index',text:'',
  research:[{query,rank:i+1,challenge,neural:r.neural,context:r.context,hit:r.hit,reasons:r.reasons,p:r.p,cos:r.cos,bm:r.bm,score:r.score}]}
}
let pendingIndex;
async function requestRows(provider,query,route,question){
 if(provider==='Research index'){
  const stat={provider,query,route,at:new Date().toISOString(),count:0};
  try{
   const challenge=route==='Countercheck';
   const {main:{results,trace}}=await researchLookup(query,route==='Meaning'?'meaning':route==='Previous'?'previous':challenge,question);
   const rows=results.map((r,i)=>researchRow(query,r,i,challenge));
   return {s:{...stat,count:rows.length,trace},rows}
  }catch{return {s:{...stat,error:'Academic index failed to load. Retry this search.'},rows:[]}}
 }
 if(provider==='Local library'){
  const stat={provider,query,route,at:new Date().toISOString(),count:0};
  try{
   const {main:{results,trace}}=await localLookup(query);
   const rows=results.map(result=>libraryRow(query,result));
   return {s:{...stat,count:rows.length,trace},rows}
  }catch{return {s:{...stat,error:'Local library unavailable'},rows:[]}}
 }
 if(provider==='Science index'){
  const stat={provider,query,route,at:new Date().toISOString(),count:0};
  try{
   pendingIndex??=fetch('engine/index.json',{credentials:'omit'}).then(r=>r.json());
   const {rows,trace}=Engine.lookup(await pendingIndex,query);
   return {s:{...stat,count:rows.length,trace},rows}
  }catch{pendingIndex=null;return {s:{...stat,error:'Index unavailable'},rows:[]}}
 }
 const request=endpoint(provider,query), s={provider,query,request,route,count:0,at:new Date().toISOString()};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),11500);
 try{
  const res=await fetch(request,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!res.ok)throw Error(String(res.status));
  const d=await res.json(),rows=(d.results||d.message?.items||d.result?.results).slice(0,12).map(x=>decodeRow(provider,x)).filter(Boolean);
  s.count=rows.length;return {s,rows}
 }catch(e){s.error=e.message==='429'?'Rate limit reached':e.name==='AbortError'?'Timed out':'Unavailable';return {s,rows:[]}}
 finally{clearTimeout(timer)}
}
async function hash(value){
 const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('')
}
async function combine(batches){
 const records=new Map();
 for(let i=0;i<12;i++)for(const {s,rows} of batches){
  const r=rows[i];if(!r)continue;
  const key=r.doi||r.url,trace={provider:s.provider,rank:i+1,url:r.index||r.url,route:s.route};
  const old=records.get(key);
  if(!old){records.set(key,{...r,traces:[trace]});continue}
  old.traces.push(trace);
  if(r.research)old.research=[...(old.research||[]),...r.research];
  if(r.local)old.local=[...(old.local||[]),...r.local];
  if(r.indexed&&old.indexed)old.indexed.hit=[...new Set([...old.indexed.hit,...r.indexed.hit])];
  if(r.retracted||old.retracted===undefined)old.retracted=r.retracted;
  if(!old.text&&r.text)for(const k of ['text','level','truncated','excerptProvider'])old[k]=r[k];
  if(!old.author&&r.author)old.author=r.author;
 }
 return Promise.all(Array.from(records,async([key,r])=>({...r,id:await hash(key),revision:await hash([key,r.title,r.date,r.issuer,r.author,r.text,r.retracted,...(r.indexed?[r.indexed.date]:[])])})))
}
async function post(path,{query,counter,providers,question},progress){
 const groups=await Promise.all(providers.map(async p=>{
  const main=await requestRows(p,query,path==='/contrast'?'Countercheck':path==='/meaning'?'Meaning':path==='/previous'?'Previous':'Topic',question);
  if(progress)await progress(main);
  if(path==='/challenge')return [main,await requestRows(p,counter,'Challenge')];
  return [main]
 }));
 const batches=groups.flat();
 return eligibleRecords({query,counter,at:new Date().toISOString(),sources:batches.map(b=>b.s),items:await combine(batches)})
}
// Remove only common question scaffolding. Keep negation, numbers and comparisons.
const omit=new Set('a an the do did does is are was were how what which where who why when can could would should of for to by in on at as and or with it about there i my me der die das ein eine wie was wann ist sind von und oder im den dem'.split(' '));
function tokens(s){
 const raw=String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 const content=raw.filter(t=>!omit.has(t));return [...new Set(content.length?content:raw)]
}
function rate(r,q){
 const research=r.research?.find(x=>x.query===q);
 const terms=Engine.terms(q),title=new Set(Engine.words(r.title)),body=new Set([...Engine.words(r.text),...(r.indexed?.hit||[]),...(research?.hit||[])]);
 const hit=terms.filter(t=>title.has(t)||body.has(t)),missing=terms.filter(t=>!hit.includes(t));
 const n=hit.length,all=terms.length,t=terms.filter(w=>title.has(w)).length;
 const withdrawn=!!(r.retracted||r.pulled),named=!!r.issuer&&r.issuer!=='Issuer unreported';
 const dated=/^\d{4}/.test(r.date),identified=!!(r.doi||r.category==='Government'||r.category==='Public data');
 const text=!!r.text,ratio=n/(all||1);
 const relevance=Math.round(55*ratio+20*t/(all||1));
 const context=(text?5:0)+(named?2:0)+(dated?1:0)+(identified?2:0);
 const local=r.local?.find(x=>x.query===q);
 const standard=!!all&&n>=Engine.needed(all)&&(t>0||all>1&&n===all);
 const explanatory=terms.length<=3||/^(is|what|why|how|are|does|do|can|when|where)\b/i.test(q.trim());
 const explanation=r.indexed&&explanatory?18:0;
 const specificity=t===all&&title.size<=all+2?6:0;
 const retrieval=r.indexed?Math.min(9,Math.round(r.indexed.score)):0;
 const early=/preprint|posted content/i.test(r.kind);
 const sourceConfidence=withdrawn?'Flagged':!text?'Unknown':early||!named||(!dated&&!r.indexed)||!identified?'Limited':'Moderate';
 const penalty=early?6:0;
 const accepted=standard||!!local||!!research;
 const localScore=local?87*local.score/(local.score+.55):0;
 const regular=standard&&!['Local library','Research index'].includes(r.provider)?relevance+context+explanation+specificity+retrieval:0;
 // Preserve the research provider's order, including its challenge slots.
 const question=/^(what|who|where|why|how|when|is|are)\b/i.test(q.trim());
 const researchBase=question?62:79;
 const researchScore=research?researchBase-2*research.rank:0;
 const useResearch=research&&researchScore>=Math.max(regular,localScore);
 const useLocal=!useResearch&&local&&localScore>=regular;
 const score=withdrawn?-1:Math.max(regular,localScore,researchScore)-penalty;
 const confidence=withdrawn?'Flagged':useResearch?'Unrated':!text||ratio<0.5?'Low':score>=84&&ratio===1&&named&&(dated||r.indexed)?'High':'Moderate';
 const limits=[];
 if(withdrawn)limits.push('Withdrawal or retraction flagged. Check the original notice.');
 if(r.category==='Reference')limits.push('Archived encyclopedia passage. Check its references and the current article.');
 else if(r.indexed)limits.push(r.issuer==='NASA Space Place'?'Introductory explanation for younger readers. Check the physical model and assumptions.':'Science overview. Check the model and its scope in the original section.');
 else if(research&&!text)limits.push('Indexed abstract terms only. Verify the direction, design and uncertainty in the original.');
 else if(!text)limits.push('Title only. Methods and findings are unavailable.');
 else if(r.category==='Public data')limits.push('Catalog description only. Check collection methods, units and coverage.');
 else if(r.category==='Government')limits.push('UK government summary. Verify the jurisdiction and underlying evidence.');
 else if(early)limits.push('Preprint. Review status and later versions need checking.');
 else if(/review/i.test(r.kind))limits.push('Review abstract only. Check study selection and overlap.');
 else limits.push('Abstract only. Study design and peer review remain unverified.');
 if(/\bcross[- ]sectional\b/i.test(r.text))limits.push('Mentions cross-sectional data. Check whether timing supports causal claims.');
 if(!identified&&!research&&r.category!=='Reference')limits.push('No DOI listed.');
 if(missing.length)limits.push('Missing terms include '+missing.slice(0,3).join(', ')+'.');
 if(!dated&&!r.indexed&&r.category!=='Reference')limits.push('Date unavailable.');
 if(!named)limits.push('Issuer unclear.');
 return {research,researchBase,useResearch,local,useLocal,n,all,title:t,hit,missing,relevance,context,accepted,explanation,specificity,retrieval,penalty,score,confidence,sourceConfidence,limits}
}

function assessRoutes(r,d){
 const routes=new Set(r.traces.map(t=>t.route));
 const queries=(d.plan||d.counter)?[...(routes.has('Topic')?[d.query]:[]),...(routes.has('Challenge')?[d.counter]:[])]:[d.query];
 return queries.filter(Boolean).map(q=>({...rate(r,q),terms:q})).filter(m=>m.accepted).sort((a,b)=>b.score-a.score)
}
function eligibleRecords(d){
 const raw=d.items.length;
 const items=d.items.filter(r=>assessRoutes(r,d).length);
 return {...d,items,screened:raw-items.length}
}
function rankRecords(d){
 return d.items.flatMap(r=>{
  const match=assessRoutes(r,d)[0];
  return match?[{...r,match}]:[]
 }).sort((a,b)=>b.match.score-a.match.score||a.traces[0].rank-b.traces[0].rank)
}
if(typeof module!=='undefined')module.exports={researchRow,libraryRow,rate,combine,tokens,decodeRow,rankRecords,eligibleRecords,post};
