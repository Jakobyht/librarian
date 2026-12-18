// MIT. Shared by the local runner and the browser. The ranker never receives judgments.
'use strict';
const Federation=(()=>{
 const S=typeof module==='undefined'?Segments:require('./segments.js');
 const generic=new Set(('compared comparison versus significantly increased decreased increase decreases increases increasing decrease reduced reducing reduces higher lower effective effects effect efficacy patients treatment people group controls subjects placebo intervention significant difference associated caused causes cause outcome trial trials study clinical resulted reported use change better worse risk positive negative levels level given commonly likely different risk develop following found greater shown may provide showed').split(' '));
 const plain=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
 const https=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
 function plan(raw){
  const claim=raw.replace(/\s+/g,' ').trim().slice(0,440);
  const tokens=[...new Set(claim.toLowerCase().match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu)||[])].filter(x=>S.words(x).length&&/\p{L}/u.test(x)&&x.length<42);
  const keep=tokens.filter(t=>!generic.has(t));
  const terms=(keep.length>=2?keep:tokens).slice(0,14);
  if(!terms.length)throw Error('Include a specific topic or outcome.');
  const subject=terms.join(' ');
  const primary=terms.map((t,i)=>({t,w:Math.min(t.length,11)+(i<2?2:0)+(/\d/.test(t)?2:0)})).sort((a,b)=>b.w-a.w).slice(0,5).map(x=>x.t);
  const opposite=/\b(no|not|never|ineffective|without|neither|cannot)\b/i.test(claim)?'significant association benefit harm':
    /\b(decreas\w*|reduc\w*|lower\w*|prevent\w*|less)\b/i.test(claim)?'increased higher risk':'decreased lower risk';
  const against=subject+' '+opposite;
  const web=[claim,subject,subject+' systematic review meta-analysis',subject+' no significant difference null results',against];
  const tagged=primary.map(w=>w+'[Title/Abstract]');
  const clauses=[];
  for(let i=0;i<tagged.length;i++)for(let j=i+1;j<tagged.length;j++)clauses.push('('+tagged[i]+' AND '+tagged[j]+')');
  const pub='('+(clauses.length?clauses.join(' OR '):tagged[0])+')';
  const challenge=pub+' AND ("no significant"[Title/Abstract] OR "not associated"[Title/Abstract] OR "no difference"[Title/Abstract] OR '+opposite.split(' ').map(w=>w+'[Title/Abstract]').join(' OR ')+')';
  return {claim,subject,against,web,primary,pub,challenge,open:primary.slice(0,3).join(' ')}
 }
 const url=(base,parameters)=>base+'?'+new URLSearchParams(parameters);
 const cross='https://api.crossref.org/works',alex='https://api.openalex.org/works',ncbi='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
 function requests(p){
  const cr=t=>url(cross,{'query.bibliographic':t,rows:50,filter:'type:journal-article',select:'DOI,title,abstract,published,container-title'});
  const pm=t=>url(ncbi+'esearch.fcgi',{db:'pubmed',term:t,retmode:'json',sort:'relevance',retmax:50,tool:'LibrarianResearch'});
  return [
   ['OpenAlex','topic',url(alex,{search:p.open,per_page:50,select:'id,title,doi,ids,publication_year,abstract_inverted_index,is_retracted,primary_location'})],
   ['PubMed','topic',pm(p.pub)],['PubMed','challenge',pm(p.challenge)],
   ['Crossref','topic',cr(p.subject)],['Crossref','challenge',cr(p.against+' no significant difference')]
  ]
 }
 function refs({doi,pmid,pmc,link}){
  const out=[],d=String(doi||'').toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//,'').trim();
  if(/^10\.\d{4,9}\/\S+$/.test(d))out.push('doi:'+d);
  const id=String(pmid||'').match(/(?:^|\/)([1-9]\d*)\/?$/)?.[1];
  if(id)out.push('pmid:'+id);
  const pc=String(pmc||'').match(/(?:^|\/)(PMC\d+)\/?$/i)?.[1];
  if(pc)out.push('pmc:'+pc.toLowerCase());
  if(link&&https(link)){
   const u=new URL(link);
   if(/^(?:dx\.)?doi\.org$/.test(u.hostname))out.push(...refs({doi:u.pathname.slice(1)}));
   if(u.hostname==='pubmed.ncbi.nlm.nih.gov')out.push(...refs({pmid:u.pathname}));
   if(u.hostname==='pmc.ncbi.nlm.nih.gov')out.push(...refs({pmc:u.pathname}));
   const d=u.pathname.match(/\/(10\.\d{4,9}\/[^\s]+)$/i)?.[1];
   if(d)out.push(...refs({doi:d.replace(/\/$/,'')}));
  }
  return [...new Set(out)]
 }
 function record(title,text,link,meta={}){
  const keys=refs({...meta,link});
  const doi=keys.find(k=>k.startsWith('doi:'));
  const href=https(link)||https(doi?'https://doi.org/'+doi.slice(4):'');
  if(!href||!plain(title))return;
  return {title:plain(title).slice(0,500),text:plain(text).slice(0,3500),url:href,keys,year:String(meta.year||'').slice(0,4),journal:plain(meta.journal),retracted:!!meta.retracted}
 }
 function decode(provider,data){
  if(provider==='OpenAlex')return data.results.map(r=>{
   const words=[];
   for(const [w,arr] of Object.entries(r.abstract_inverted_index||{}))for(const j of arr)if(j>=0&&j<3000)words[j]=w;
   return record(r.title,words.join(' '),r.doi||r.id,{doi:r.doi,pmid:r.ids?.pmid,pmc:r.ids?.pmcid,year:r.publication_year,journal:r.primary_location?.source?.display_name,retracted:r.is_retracted})
  }).filter(Boolean);
  if(provider==='Crossref')return data.message.items.map(r=>record(r.title?.[0],r.abstract,'',{doi:r.DOI,journal:r['container-title']?.[0],year:r.published?.['date-parts']?.[0]?.[0]})).filter(Boolean);
  if(provider==='PubMed')return data.result.uids.map(id=>{
   const r=data.result[id],pick=type=>r.articleids?.find(k=>k.idtype===type)?.value;
   return record(r.title,'','https://pubmed.ncbi.nlm.nih.gov/'+id+'/',{pmid:id,pmc:pick('pmc'),doi:pick('doi'),journal:r.source,year:r.pubdate,retracted:r.pubtype?.includes('Retracted Publication')})
  }).filter(Boolean);
  if(provider==='Brave')return (data.web?.results||[]).map(r=>record(r.title,[r.description,...(r.extra_snippets||[])].join(' '),r.url)).filter(Boolean);
  if(provider==='Perplexity')return data.results.map(r=>record(r.title,r.snippet,r.url,{year:r.date})).filter(Boolean);
  throw Error('Unknown source')
 }
 async function collect([provider,route,link],get){
  const first=await get(link);
  let rows;
  if(provider==='PubMed'){
   const ids=first.esearchresult.idlist;
   if(!ids.length)rows=[];
   else{
    const summary=await get(url(ncbi+'esummary.fcgi',{id:ids.join(','),db:'pubmed',retmode:'json',tool:'LibrarianResearch'}));
    const map=new Map(decode(provider,summary).map(r=>[r.keys.find(x=>x.startsWith('pmid:')),r]));
    rows=ids.map(id=>map.get('pmid:'+id)).filter(Boolean)
   }
  }else rows=decode(provider,first);
  return {provider,route,rows}
 }
 return {plan,requests,collect,decode,record,refs}
})();
if(typeof module!=='undefined')module.exports=Federation;
