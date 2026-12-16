'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,label,cls='')=>/^https:\/\//.test(url||'')? `<a class="${cls}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)}</a>`:'';
const categories=['Academic','Government','Public data'];
const catalogs=providersList;
const panel=$('panel'), mobile=matchMedia('(max-width:740px)');
let live=false, data={items:[],sources:[],query:''}, filter='All', active, items=[], book={}, offline=false;
const storageKey='librarian:v1';
try{book=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{offline=true}
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(book))}catch{offline=true}
 if(offline)storageWarning();
}
const context=()=>data.plan?"test:"+data.plan.id:JSON.stringify([live?'live':'example',data.query,data.sources.map(s=>s.provider)]);
const project=()=>book[context()]??={notes:{},question:'',answer:''};
const entry=r=>project().notes[r.revision]??={decision:'Unreviewed',group:'',reason:'',fit:'Unrated',reading:'Unrated',claim:data.plan?.claim||'',checks:[]};
const count=(rows,pred)=>rows.filter(pred).length;
const flag=r=>r.retracted||r.pulled;
const badging=r=>`<span class="badge ${r.category==='Academic'?'':r.category==='Government'?'gov':'data'}">${esc(r.category==='Academic'?'Academic index':r.category)}</span>`;
function load(d,isLive){
 live=isLive;data=d;filter='All';
 document.body.classList.remove('home','reading');
 items=rankRecords(d);active=null;updateStatus();render();detail();
 window.scrollTo(0,0)
}
function updateStatus(){
 const ok=data.sources.filter(s=>!s.error).length;
 $('scope').textContent=(live?'Live':data.plan?.demo?'Example':'Saved')+' · '+ok+' of '+data.sources.length+(data.plan?' searches':' catalogs')+' available';
}
function visible(r,f){return f==='All'||r.category===f||(data.plan&&(reviewed(r)?.finding===f||(f==='Challenge search'&&r.traces.some(t=>t.route==='Challenge'))))||(f==='Kept'&&entry(r).decision==='Keep')}
function render(){
 showSummary();
 const shown=items.filter(r=>visible(r,filter));
 $('heading').textContent=shown.length+' source'+(shown.length===1?'':'s');
 $('filters').innerHTML=['All',...categories,'Kept',...(data.plan?['Challenge search',...(findings.includes(filter)?[filter]:[])]:[])].map(f=>`<button aria-pressed="${filter===f}" data-filter="${f}">${f} ${count(items,r=>visible(r,f))}</button>`).join('');
 $('rows').innerHTML=shown.map(r=>{
 const n=entry(r),m=r.match;
 const snip=r.text? r.text.split(' ').slice(0,24).join(' '):'';
 return `<article class="result ${active===r?'selected':''}" data-id="${r.id}">
 <div class="meta">${badging(r)} <span>${esc(r.issuer)}</span> · ${esc(r.date?.slice(0,4)||'Undated')}</div>
 <h3>${link(r.url,r.title)}</h3>
 ${r.author?`<div class="byline">${esc(r.author)}</div>`:''}
 ${data.plan?`<div class="sourceRoute">${esc([...new Set(r.traces.map(t=>t.route))].join(' + '))} search · ${esc(n.assessment?.finding||'Unassessed')}</div>`:''}
 ${snip?`<p class="snippet">${r.fragment?'… ':''}${esc(snip)}${snip.length<r.text.length||r.truncated?' …':''}</p>`:''}
 <div class="fit"><strong class="${m.confidence}">${m.confidence==='Flagged'?'Flagged':m.confidence+' fit'}</strong> <span>Source confidence · ${m.sourceConfidence}</span><span>${m.n} of ${m.all} terms · ${esc(r.level)}</span></div>
 <p class="limits"><b>Limits</b> ${esc(m.limits.join(' '))}</p>
 <div class="resultTools"><button data-read="true">${data.plan?'Assess source':'Inspect source'}</button><button data-keep="true" aria-pressed="${n.decision==='Keep'}">${n.decision==='Keep'?'Kept ✓':'Keep'}</button>
 <details><summary>Why this rank?</summary><p>${m.relevance}/75 for term coverage, ${m.context}/25 for available context. ${m.penalty?'Preprint adjustment −6. ':''}${flag(r)?'Withdrawal flag overrides the score.':''} ${m.title} terms in the title. ${esc(m.hit.join(', '))}${data.plan?' · Best matching search “'+esc(m.terms)+'”':''}</p></details></div>
 </article>`
 }).join('')||'<p class="empty">No records here. Try a broader term or another catalog.</p>';
}
$('filters').onclick=e=>{if(e.target.dataset.filter)setFilter(e.target.dataset.filter)};
function setFilter(f){
 filter=f;active=null;document.body.classList.remove('reading');render();detail()
}
$('rows').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const r=items.find(r=>r.id===b.closest('article').dataset.id);
 if(!r)return;
 if(b.dataset.keep){
  const n=entry(r);n.decision=n.decision==='Keep'?'Unreviewed':'Keep';
  retireConclusion();save();render();
  if(active===r){if(!visible(r,filter))setFilter(filter);else detail()}
  return
 }
 active=r;document.body.classList.add('reading');render();detail();
 if(mobile.matches)panel.scrollIntoView();
 else if(panel.getBoundingClientRect().top>innerHeight*.6)panel.scrollIntoView()
};

const bands=['Unrated','Not sure','Partially sure','Well supported'];
function select(id,label,opts,n){
 return `<div><label class="field" for="${id}">${label}</label><select id="${id}">${opts.map(v=>`<option ${v===n[id]?'selected':''}>${v}</option>`).join('')}</select></div>`
}
function detail(){
 const r=active;panel.scrollTop=0;
 if(!r){document.body.classList.remove('reading');panel.innerHTML='<h3>No source selected</h3><p>Choose another category or search again.</p>';return}
 const n=entry(r),m=r.match;
 panel.innerHTML=`<button class="subtle" id="back">Close details</button>
 <div class="between">${badging(r)}<span class="fine">${esc(r.provider)} · ${esc(r.date||'Undated')}</span></div>
 <h2>${esc(r.title)}</h2><div class="fine">${esc([r.author||(r.category==='Academic'?'Author unavailable':''),r.issuer,r.country].filter(Boolean).join(' · '))}</div>
 <div class="actions">${link(r.url,'Open original','solid')} ${r.free!==r.url?link(r.free,'Open access'):''}<button class="outline" id="keep">${n.decision==='Keep'?'Kept ✓':'Keep source'}</button></div>
 ${flag(r)?'<div class="warn">Index flags this record as withdrawn or retracted. Review disabled.</div>':''}
 ${data.plan?`<div class="fine">${esc([...new Set(r.traces.map(t=>t.route))].join(' + '))} search · <span id="currentFinding">${esc(n.assessment?.finding||'Awaiting your reading')}</span></div>`:''}
 <div class="eyebrow">${esc(r.level)} · ${esc(r.excerptProvider)}</div>
 ${r.text?`<blockquote>${r.fragment?'[…] ':''}${esc(r.text)}${r.truncated?' […]':''}</blockquote><div class="fine">Catalog wording · ${r.level==='Abstract'?'abstract only':'description only'}${r.category==='Public data'?' · may be translated':''}. Verify against the original before quoting.</div>`:'<div class="note">I don’t know what this work concludes. Only the title and metadata are available here.</div>'}
 <div class="note"><b>${m.n} of ${m.all} search terms visible</b><p>${esc(m.hit.join(', ')||'No literal terms matched')} · ${m.title} in the title.</p>
 ${r.level==='Title only'?'Read the original before judging relevance.':r.category==='Academic'?'Check the study design, sample and uncertainty in the paper. Peer review has not been verified.':r.category==='Government'?'Check the issuing body, scope, effective date and references.':'Check the producer, units, coverage and collection method. The portal may only host the record.'}</div>
 ${testReading(r,n)}<details><summary>Provenance &amp; assumptions</summary>
 <p>${r.category==='Academic'?'Classed as academic by bibliographic index. Some indexed pieces may be commentary.':r.category==='Government'?'Government label follows GOV.UK publication. Authorship can differ.':'Classed as public data by catalog. Government authorship is unconfirmed.'}</p>
 <p>Visible words are a proxy for relevance. Nothing here establishes that a finding is true. Text is normalized for spacing and markup.</p>
 ${r.doi?'<p>DOI · '+esc(r.doi)+'</p>':''}
 <p>${r.traces.map(t=>link(t.url,(t.route?t.route+' · ':'')+t.provider+' · rank '+t.rank)).join('<br>')}</p>
 <p>${r.citations!=null?esc(r.citations)+' citations in '+esc(r.provider)+' · no quality weight.<br>':''}${r.files!=null?esc(r.files)+' distributions listed.<br>':''}${r.retracted===false?'OpenAlex did not flag a retraction.':flag(r)?'Withdrawal flag.':'Retraction status unknown.'}</p></details>
 <hr><h3>Your judgment</h3>
 <p class="fine">Saved in this browser for this search and record version. Export before leaving to keep a portable copy.</p>
 ${select('decision','Use in this search',['Unreviewed','Keep','Undecided','Exclude'],n)}
 <div class="pair">${select('fit','Source fit for the claim',bands,n)}${select('reading','Confidence in your reading',bands,n)}</div>
 <label class="field" for="group">Study or dataset ID</label><input id="group" class="fieldinput" maxlength="120" placeholder="Use the same ID for related reports" value="${esc(n.group)}">
 <details><summary>Appraise the original</summary>
 <label class="field" for="location">Page, table, section or dataset version</label><input id="location" class="fieldinput" value="${esc(n.location)}">
 <label class="field" for="passage">Your excerpt from the original</label><textarea id="passage" placeholder="Record the exact wording here">${esc(n.passage)}</textarea>
 <p class="fine">Private note stored in this browser.</p>
 ${select('direct','Does it cover your population, place and outcome?',['Unknown','Directly','Partly','No'],n)}
 ${select('bias','Risk of bias in collection or selection',['Unknown','Low concern','Some concerns','High concern'],n)}
 ${select('precision','Are sample size and uncertainty reported?',['Unknown','Both','One only','Neither','Not applicable'],n)}
 <label class="field" for="design">Design, data producer and potential conflicts</label><textarea id="design">${esc(n.design)}</textarea>
 </details>
 <label class="field" for="reason">Methods, limitations and page references</label><textarea id="reason" placeholder="What supports or weakens this source?">${esc(n.reason)}</textarea>
 <hr><h3>Check a claim</h3><p class="fine">Record the statement you are evaluating.</p>
 <textarea id="claim" ${data.plan?'readonly':''} aria-label="Statement to check" maxlength="550" placeholder="Enter the statement you want to test">${esc(n.claim)}</textarea>
`;
 $('back').onclick=()=>{document.body.classList.remove('reading');$('rows').querySelector('.selected')?.scrollIntoView({block:'center'})};
 bindReading(r,n);
 const change=()=>{
  retireConclusion();
  save();render();$('keep').textContent=n.decision==='Keep'?'Kept ✓':'Keep source';
  if(!visible(r,filter)){active=items.find(x=>visible(x,filter));render();detail()}
 };
 $('keep').onclick=()=>{n.decision=n.decision==='Keep'?'Unreviewed':'Keep';$('decision').value=n.decision;change()};
 for(const id of ['decision','group','reason','fit','reading','claim','location','passage','direct','bias','precision','design']){
  $(id).oninput=()=>{n[id]=$(id).value;if(id==='decision')change();else {if(data.plan&&id==='reason'){retireConclusion();showSummary()}save()}}
 }
}
function modal(markup){$('modal').innerHTML=markup;$('dialog').showModal();$('dialog').scrollTop=0}
$('method').onclick=()=>{
 const kept=items.filter(r=>entry(r).decision==='Keep'),groups=new Set(kept.map(r=>entry(r).group.trim()).filter(Boolean));
 modal(`<h2>How ranking works</h2>
 <p>Fit describes the match to your query. Source confidence describes how much the catalog lets you verify. Check the original before relying on its conclusions.</p>
 <p><b>Term match · 75 points</b><br>Up to 55 for the share of search terms in the title or excerpt, plus up to 20 for the share in the title. Common question words are ignored. Matching is literal and can miss synonyms or negation.</p>
 <p><b>Available context · 25 points</b><br>12 for an excerpt, 5 for a named outlet or catalog, 4 for a date and 4 for a DOI or government or public data record. Withdrawal flags send a result to the bottom.</p>
 <p><b>Source confidence</b> is unknown with no text, limited with missing context or a preprint label, and at most moderate for catalog records with text, issuer, date and identifiable origin. We subtract 6 points for an explicit preprint label. The catalog cannot establish scientific validity.</p>
 <p><b>High fit</b> requires all terms, 85 points, text, date and outlet. <b>Low</b> applies with no excerpt or less than half the terms. The rest are <b>Moderate</b>. These are rules for finding useful sources, with no calibrated probability of truth.</p>
 <p>Claim tests use the better match across the two searches that returned a source. Either search can yield opposing evidence. Citation totals and direction of findings have no weight.</p>
 <p>Each selected catalog can return 12 records per query. Search terms are sent directly to those services. Notes and readings stay in your browser until you export them.</p>
 ${data.sources.length?`<h3>Coverage</h3>
 <p>${data.sources.reduce((a,s)=>a+s.count,0)} retrieved · ${items.length} distinct records · ${count(items,r=>!!r.text)} with text</p>
 <p>${kept.length} kept · ${groups.size} groups named by you · ${count(kept,r=>!entry(r).group.trim())} kept without a group. Independent studies remain unknown.</p>
 <ul>${data.sources.map(s=>`<li>${esc((s.route?s.route+' · ':'')+s.provider)} · ${esc(s.error||s.count+' records')}</li>`).join('')}</ul>
 <p>Equal DOIs or URLs merge. Several records may report the same study.</p>`:''}`)
};
$('ask').onclick=()=>{
 const p=project(),kept=items.filter(r=>entry(r).decision==='Keep');
 modal(`<h2>Question notebook</h2><p>Private to this browser and search. Nothing is posted.</p>
 <label class="field" for="question">Question for a researcher or forum</label><textarea id="question">${esc(p.question)}</textarea>
 <label class="field" for="answer">Your answer or open uncertainties</label><textarea id="answer">${esc(p.answer)}</textarea>
 <div class="eyebrow">Kept sources · ${kept.length}</div>${kept.map(r=>'<p>'+link(r.url,r.title)+'</p>').join('')||'Keep a source to include it here.'}
 <p><button class="outline" id="draft">Download question draft</button></p>`);
 for(const k of ['question','answer'])$(k).oninput=()=>{p[k]=$(k).value;save()};
 $('draft').onclick=()=>download('question.txt',[p.question,...kept.map(r=>r.title+'\n'+r.url)].join('\n\n'),'text/plain')
};
function download(name,text,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('export').onclick=()=>download('librarian-review.json',JSON.stringify({version:3,mode:live?'live':data.plan&&!data.plan.demo?'restored test':'saved example',...data,
 ...(data.plan?{coverage:coverage(data),conclusion:project().conclusion||null,previousConclusions:project().previousConclusions||[]}:{}),
 items:items.map(r=>({...r,judgment:entry(r)})),question:project().question,answer:project().answer,
 assumptions:[data.plan?'Retrieval route does not establish evidence direction':'Literal term overlap proxies relevance','Catalog is a classification signal only','Exact DOI or URL deduplication','Study independence unknown','Up to 12 records per provider per query','Software assesses catalog text only']},null,2),'application/json');
$('providers').innerHTML=catalogs.map(p=>`<label><input type="checkbox" checked value="${esc(p)}"> ${esc(p)}</label>`).join('');
$('search').onsubmit=async e=>{
 e.preventDefault();
 const query=$('q').value.trim(),providers=[...$('providers').querySelectorAll('input:checked')].map(i=>i.value);
 if(!query||!providers.length){$('notice').textContent='Enter search terms and select a catalog.';return}
 if(pending)return;
 setPending(true);$('submit').textContent='Searching…';$('notice').textContent='Searching '+providers.length+' catalogs…';
 let done=0;
 try{
  const d=await post('/search',{query,providers},()=>{$('notice').textContent=`Checked ${++done} of ${providers.length} catalogs…`});
  $('setup').open=false;load(d,true);
  $('notice').textContent=d.sources.filter(s=>s.error).map(s=>s.provider+' · '+s.error).join('   ');
 }catch{$('notice').textContent='Search could not finish. Please retry.'}
 finally{setPending(false);$('submit').textContent='Search'}
};
for(const b of $('examples').querySelectorAll('button'))b.onclick=()=>{if(!pending){$('q').value=b.textContent;$('search').requestSubmit()}};
$('tour').onclick=()=>{if(!pending)openTest({...trial,plan:samplePlan})};
initTests();
if(location.hash==='#erbil')openTest({...trial,plan:samplePlan});

