'use strict';
const $=id=>document.getElementById(id);
const localHost=location.origin==='http://127.0.0.1:8782';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const selected=id=>[...$(id).querySelectorAll('input:checked:enabled')].map(e=>e.value);
function el(tag,text,cls){
 const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e
}
let rows=[],limit=10,onlyChallenges=false,quota={},worker,semantic=false;
$('claim').value=(new URLSearchParams(location.hash.slice(1)).get('q')||'').slice(0,440);
function update(){
 const expand=$('expand').checked;
 for(const i of $('web').querySelectorAll('input')){
  const n=quota[i.value]||0,required=i.value==='Brave'&&expand?2:1;
  i.disabled=n<required;if(i.disabled)i.checked=false;
  $(i.value).textContent=n?'· '+n+' requests left, uses '+required:'· unavailable'
 }
 const box=$('preview');box.replaceChildren();
 let plan;
 try{plan=Federation.plan($('claim').value)}catch{box.append(el('p','Enter a topic to preview the exact queries.'));return}
 const providers=selected('sources');
 for(const [name,route,link] of Federation.requests(plan)){
  if(!providers.includes(name)||(!expand&&route==='challenge'))continue;
  const args=new URL(link).searchParams;
  box.append(el('p',name+' · '+route+' · '+(args.get('term')||args.get('search')||args.get('query.bibliographic'))))
 }
 if($('local').checked)box.append(el('p','Local · '+plan.claim));
 if(selected('web').includes('Brave'))for(const t of expand?[plan.subject,plan.against+' no significant difference']:[plan.subject])box.append(el('p','Brave · '+t.slice(0,390).split(/\s+/).slice(0,50).join(' ')));
 if(selected('web').includes('Perplexity'))for(const t of expand?new Set(plan.web):[plan.subject])box.append(el('p','Perplexity · '+t))
}
async function refresh(){
 if(localHost){
  for(const id of ['home','private','report','review']){
   const a=$(id);a.href=new URL(a.getAttribute('href'),'https://librarian.opal-bear-1824.chatgpt.site/').href
  }
  try{quota=await fetch('/api/status').then(r=>r.json())}catch{quota={}}
 }
 update()
}
$('search').oninput=update;refresh();
function task(data){
 return new Promise((resolve,reject)=>{
  worker??=new Worker('engine/fed-worker.js');
  const stop=()=>{clearTimeout(timer);worker.terminate();worker=null;reject(Error())};
  const timer=setTimeout(stop,95000);
  worker.onerror=stop;
  worker.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
  worker.postMessage(data)
 })
}
function show(){
 const subset=onlyChallenges?rows.filter(r=>r.routes.some(x=>x.route==='challenge')):rows;
 $('all').setAttribute('aria-pressed',String(!onlyChallenges));$('against').setAttribute('aria-pressed',String(onlyChallenges));
 $('basis').textContent=(onlyChallenges?'These papers appeared in a dedicated challenge query. A mixed Perplexity response cannot identify the particular query that found each page. ':'')+
 (semantic?'Ordered by provider rank, term overlap and local embedding similarity.':'Embedding unavailable. Ordered by provider rank and term overlap.')+' A match is a lead. Check the study design, comparison group and outcome.';
 const list=$('list');list.replaceChildren();
 if(!subset.length)list.append(el('p','No separate challenge matches in these 50 candidates. This does not confirm the claim.'));
 for(const r of subset.slice(0,limit)){
  const card=el('article',''),h=el('h2',''),a=el('a',r.title);
  a.href=r.url;a.rel='noopener noreferrer';a.target='_blank';h.append(a);
  const domain=new URL(r.url).hostname;
  const academic=r.routes.some(x=>['Local','PubMed','Crossref','OpenAlex'].includes(x.provider));
  const category=academic?'Academic record':/(\.gov|\.gov\.uk|\.gv\.at)$/.test(domain)?'Government domain':'Web source';
  const names=[...new Set(r.routes.map(x=>x.provider))].join(' + ');
  card.append(el('div',['#'+(rows.indexOf(r)+1),category,r.year,names].filter(Boolean).join(' · '),'meta'),h);
  if(r.retracted)card.append(el('strong','Retraction reported. Check the notice.','warn'));
  card.append(el('p',r.journal||domain,'note'));
  if(r.text){
   const parts=Segments.split(r.text),hits=t=>new Set(Segments.words(t).filter(w=>r.matched.includes(w))).size;
   const best=parts.sort((a,b)=>hits(b)-hits(a))[0];
   card.append(el('blockquote',best),el('p',r.provider+' · '+(['Brave','Perplexity'].includes(r.provider)?'Search excerpt, possibly incomplete.':'Abstract excerpt, possibly shortened.')+' Check the full text for limitations.','note'))
  }else card.append(el('p','Title only. The direction of the finding is unverified.','note'));
  const details=el('details','');details.append(el('summary','Where did this appear?'));
  for(const x of r.routes)details.append(el('p',x.provider+' · '+x.route+' · rank '+x.rank));
  details.append(el('p','Matched terms after normalization · '+(r.matched.join(', ')||'none')));
  if(r.text)details.append(el('p',r.text));
  card.append(details);list.append(card)
 }
 $('more').hidden=limit>=subset.length
}
$('all').onclick=()=>{onlyChallenges=false;limit=10;show()};
$('against').onclick=()=>{onlyChallenges=true;limit=10;show()};
$('more').onclick=()=>{limit+=10;show()};
$('search').onsubmit=async e=>{
 e.preventDefault();
 let plan;
 try{plan=Federation.plan($('claim').value)}catch(err){$('status').textContent=err.message;return}
 const sources=selected('sources'),web=selected('web'),local=$('local').checked,expand=$('expand').checked;
 $('results').hidden=true;$('counts').replaceChildren();
 if(!sources.length&&!web.length&&!local){$('status').textContent='Select at least one source.';return}
 const controls=[...$('search').querySelectorAll('button,input')];controls.forEach(e=>e.disabled=true);
 $('status').textContent='Searching selected sources…';
 const stamp=g=>{
  $('counts').append(el('span',g.provider+' · '+g.route+' · '+(g.error?'unavailable':g.rows.length),g.error?'warn':''));return g
 };
 try{
  const outputs=await Promise.all(sources.map(async provider=>{
   const out=[];
   let next=0;
   async function get(url){
    for(let n=0;n<2;n++){
     await pause(Math.max(0,next-Date.now()));next=Date.now()+(provider==='Crossref'?1120:405);
     try{
      const r=await fetch(url,{signal:AbortSignal.timeout(20000),credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok){
       if(r.status===429)next=Date.now()+Math.max(4000,1000*Number(r.headers.get('retry-after')||4));
       throw Error()
      }
      return await r.json()
     }catch(err){
      if(n||provider==='OpenAlex')throw err;
      await pause(1600)
     }
    }
   }
   for(const req of Federation.requests(plan).filter(([p,r])=>p===provider&&(expand||r==='topic'))){
    try{out.push(stamp(await Federation.collect(req,get)))}catch{out.push(stamp({provider,route:req[1],rows:[],error:true}))}
   }
   return out
  }).concat([local?task({claim:plan.claim}).catch(()=>({provider:'Local',route:'topic',error:true,rows:[]})).then(stamp):[],
   (async()=>{
    if(!localHost||!web.length)return [];
    try{
     const r=await fetch('/api/web',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({claim:plan.claim,providers:web,expand}),signal:AbortSignal.timeout(65000)});
     return (await r.json()).map(stamp)
    }catch{return web.map(provider=>stamp({provider,route:'web',rows:[],error:true}))}
   })()]));
  const lists=outputs.flat();
  lists.sort((a,b)=>['OpenAlex','PubMed','Crossref','Local','Brave','Perplexity'].indexOf(a.provider)-['OpenAlex','PubMed','Crossref','Local','Brave','Perplexity'].indexOf(b.provider));
  const data=await task({claim:plan.claim,lists});
  rows=data.rows;semantic=data.semantic;limit=10;onlyChallenges=false;
  $('results').hidden=!rows.length;
  $('status').textContent=(rows.length?'Showing '+rows.length+' of '+data.total+' distinct leads.':'No leads returned. Try more specific terms.')+(lists.some(g=>g.error)?' Some sources were unavailable.':'');
  if(rows.length)show()
 }catch{$('status').textContent='Could not finish ranking. Please try again.'}
 finally{controls.forEach(e=>e.disabled=false);update();await refresh()}
};
