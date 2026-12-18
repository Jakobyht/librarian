'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,label,cls='')=>/^https:\/\//.test(url||'')? `<a class="${cls}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)}</a>`:'';
const categories=['Academic','Government','Public data','Reference'];
const catalogs=providersList;
const panel=$('panel'), mobile=matchMedia('(max-width:740px)');
let live=false, data={items:[],sources:[],query:''}, filter='All', active, items=[], book={}, offline=false;
const storageKey='librarian:v1';
try{book=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{offline=true}
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(book))}catch{offline=true}
 if(offline)storageWarning();
}
const context=()=>data.plan?"test:"+data.plan.id:JSON.stringify([live?'live':'example',data.query,...data.sources.flatMap(s=>s.trace?.context?[s.trace.context]:s.route==='Meaning'||s.route==='Previous'?[s.route]:[]),...(data.sources.some(s=>s.route==='Countercheck')?['countercheck']:[]),data.scopeProviders||data.sources.map(s=>s.provider)]);
const project=()=>book[context()]??={notes:{},question:'',answer:''};
const entry=r=>project().notes[r.revision]??={decision:'Unreviewed',group:'',reason:'',fit:'Unrated',reading:'Unrated',claim:data.plan?.claim||'',checks:[]};
const count=(rows,pred)=>rows.filter(pred).length;
const flag=r=>r.retracted||r.pulled;
const badging=r=>`<span class="badge ${r.category==='Academic'?'':r.category==='Government'?'gov':'data'}">${esc(r.category==='Academic'?'Academic index':r.category)}</span>`;
function explainLookup(){
 const traces=data.sources.filter(s=>s.trace);
 $('trace').hidden=!traces.length;
 $('traceBody').innerHTML=traces.map(({trace:x,query})=>x.meaning?`<p>We compared your query with all ${x.scanned.toLocaleString('en')} records in ${x.ms} ms after loading. The scientific embedding recognized ${x.concepts} terms. This list uses vector similarity alone, so even weak matches may appear.</p>`:x.research?`
 ${x.scanned?`<p><b>Independent scan</b> · ${x.scanned.toLocaleString('en')} vectors checked, ${x.independent} additional leads. TinyBERT compared the claim with ${x.pairs} titles. We retain seven positions from the earlier countercheck when available, then combine ranks.</p>`:''}
 ${x.context?`<p>We also interleaved results for “${esc(x.context)}”.</p>`:''}
 <p><b>${esc(query)}</b> · ${x.N.toLocaleString('en')} academic records. Search kept these topic terms <b>${esc(x.anchors.join(', ')||'none')}</b>.</p>
 <p>${x.opposite.length?'Alternative wording included '+esc(x.opposite.slice(0,8).join(', '))+'. ':''}${x.expanded?.length?'We also tried '+esc(x.expanded.slice(0,6).map(t=>t.word+' → '+[...t.others.slice(0,3),...(t.joined?['joined form']:[])].join(', ')).join(' · '))+'. Variants can have different meanings. ':''}The original shortlist held ${x.examined} records. Search finished in ${x.ms} ms after loading. ${x.eligible} passed the general filter. Papers mentioning null results, replication failures, disagreement or an alternative direction get a second look. These cues may refer to a different outcome.</p>`:x.mode?`
 <p><b>${esc(query)}</b> · ${x.N.toLocaleString('en')} local records. The model splits your question into <code>${esc(x.pieces.join(' · '))}</code>.</p>
 <p>Each piece has 128 learned numbers. We add the vectors and scale the result to length one. Its dot product with each stored vector measures similarity. We combine that signal with rare word matches, then screen weak results. ${x.eligible} passed in ${x.ms} ms after loading. Up to 12 are returned. <a href="bench.html#q=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer">Compare broader matches</a></p>`:`
 <p><b>${esc(query)}</b> · ${x.N} indexed science pages and sections, collected ${esc(x.date)}.</p>
 <p>Each word points to a list of document IDs. The same number in two lists means both terms appear in that document. We combine common word forms before lookup.</p>
 <div class="postings">${x.lists.map(l=>`<div><b>${esc(l.word)}</b> · ${l.count} matches<br><code>${l.ids.join(' · ')||'No IDs'}${l.count>l.ids.length?' …':''}</code></div>`).join('')}</div>
 <p>${x.visited} documents contained at least one term. ${x.allTerms} contained every term. ${x.eligible} passed the coverage and title checks. Each page contributes at most one section per search. Local lookup took ${x.ms} ms on this device, excluding index download, rendering and external searches.</p>`).join('')+
 `<p>Across all selected sources, ${data.screened||0} distinct records failed the relevance check. <button id="rankingHelp" class="subtle">How ranking works</button></p>`;
 $('rankingHelp').onclick=$('method').onclick
}
function load(d,isLive,append=false){
 const preserve=append&&active;
 live=isLive;data=d;if(!append)filter='All';
 if(append){
  items=rankRecords(d);active=preserve?items.find(r=>r.id===preserve.id):null;
  updateStatus();render();explainLookup();
  if(preserve&&active?.revision!==preserve.revision)detail();
  return
 }
 $('trace').open=false;explainLookup();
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
 const against=data.sources.some(s=>s.route==='Countercheck');
 $('counterInfo').innerHTML=against?`<section class="contrast"><b>Possible challenges to check</b><p>The countercheck mixes possible challenges with topic matches. ${data.sources.some(s=>s.trace?.fallback)?'<b>The local model could not load. Showing the previous search.</b>':data.sources.some(s=>s.trace?.context)?'You included the original question. Its matches alternate with the claim results.':'Open the search details to inspect the independent vector scan.'} Opposing findings can lack obvious clues. Read the original to see which outcome the clue describes. A null result alone cannot disprove a claim.</p>${items.length?'':'<p>No candidates passed. The claim remains unresolved.</p>'}<button class="subtle" id="precommit">Set a falsification criterion</button></section>`:'';
 if($('precommit'))$('precommit').onclick=()=>{
  planForm({query:data.query,claim:data.query});
  for(const b of $('testProviders').querySelectorAll('input'))b.checked=b.value==='Research index'
 };
 $('heading').textContent=shown.length+' source'+(shown.length===1?'':'s');
 $('filters').innerHTML=['All',...categories,'Kept',...(data.plan?['Challenge search',...(findings.includes(filter)?[filter]:[])]:[])].map(f=>`<button aria-pressed="${filter===f}" data-filter="${f}">${f} ${count(items,r=>visible(r,f))}</button>`).join('');
 $('rows').innerHTML=shown.map(r=>{
 const n=entry(r),m=r.match;
 const snip=r.text? r.text.split(' ').slice(0,24).join(' '):'';
 return `<article class="result ${active===r?'selected':''}" data-id="${r.id}">
 <div class="meta">${badging(r)} <span>${esc(r.issuer)}</span> · ${esc(r.category==='Reference'?'Archive':r.indexed?'Science explainer':r.date?.slice(0,4)||'Undated')}</div>
 <h3>${link(r.url,r.title)}</h3>
 ${r.author?`<div class="byline">${esc(r.author)}</div>`:''}
 ${data.plan?`<div class="sourceRoute">${esc([...new Set(r.traces.map(t=>t.route))].join(' + '))} search · ${esc(n.assessment?.finding||'Unassessed')}</div>`:''}
 ${snip?`<p class="snippet">${r.fragment?'… ':''}${esc(snip)}${snip.length<r.text.length||r.truncated?' …':''}</p>`:''}
 <div class="fit"><strong class="${m.confidence}">${m.confidence==='Flagged'?'Flagged':m.confidence+' fit'}</strong> <span>Source confidence · ${m.sourceConfidence}</span><span>${m.n} of ${m.all} terms · ${esc(r.level)}</span></div>
 ${m.research?`<div class="clue">${m.research.reasons.length?'<b>Check the context</b> · '+esc(m.research.reasons.join(' · ')):'Matched the topic'}</div>`:''}
 ${m.local?`<div class="fine">Local match · cosine ${m.local.cos.toFixed(2)} · BM25 ${m.local.bm25.toFixed(2)}${r.passageId?' · <a href="bench.html#credits">CC BY-SA</a>':''}</div>`:''}
 <p class="limits"><b>Limits</b> ${esc(m.limits.join(' '))}</p>
 <div class="resultTools"><button data-read="true">${data.plan?'Assess source':'Inspect source'}</button>${m.research?'<button data-compare="true">Check a passage</button>':''}<button data-keep="true"  aria-pressed="${n.decision==='Keep'}">${n.decision==='Keep'?'Kept ✓':'Keep'}</button>
 <details><summary>Why this rank?</summary><p>${m.useResearch?`Research rank ${m.research.rank}. ${m.research.context?'Retrieved for the additional question.':m.research.neural?`Vector position ${m.research.neural.dense||'outside 32'}. ${m.research.neural.joint?'Query and title position '+m.research.neural.joint+'.':'Vector search only.'}`:'We combine a literal ranking with a second ranking that allows spelling variants and joined identifiers.'} Normalized BM25 ${m.research.bm.toFixed(2)}, cosine ${m.research.cos.toFixed(2)}. ${m.research.challenge?'The countercheck mixes challenge clues and topic matches, making room for papers outside the first list.':'Topic ranking keeps both directions eligible.'} The combined catalog uses ${m.researchBase} minus twice the position.`:m.useLocal?`Library score ${m.local.score.toFixed(3)} from normalized BM25 and cosine similarity. We rescale for comparison with the other catalogs.`:`${m.relevance} points for term coverage, ${m.context} for context, ${m.specificity} for a focused title.${r.indexed?` Indexed document ${r.indexed.id} · BM25 plus title weight ${r.indexed.score} (${m.retrieval} points), explanation bonus ${m.explanation}.`:''}`} ${m.penalty?'Preprint adjustment −6. ':''}${flag(r)?'Withdrawal flag overrides the score.':''} Final score ${+m.score.toFixed(2)} points. ${m.title} terms in the title. ${esc(m.hit.join(', '))}${data.plan?' · Best matching search “'+esc(m.terms)+'”':''}</p></details></div>
 </article>`
 }).join('')||'<p class="empty">No close matches here. Try fewer keywords or select another source.</p>';
}
$('filters').onclick=e=>{if(e.target.dataset.filter)setFilter(e.target.dataset.filter)};
function setFilter(f){
 filter=f;active=null;document.body.classList.remove('reading');render();detail()
}
$('rows').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const r=items.find(r=>r.id===b.closest('article').dataset.id);
 if(!r)return;
 if(b.dataset.compare){
  $('modal').innerHTML=`<h2>Check a passage</h2><p>${esc(data.query)}</p><p>${link(r.url,r.title)}</p>
  <label for="passage">Paste an exact passage from this paper</label>
  <textarea id="passage" rows="6" maxlength="4000"></textarea><p>Local experiment · Only 71 of 221 flags matched a human refutation. Read the original before judging. The text stays in this tab.</p>
  <button id="analyze" class="solid">Compare wording</button><p id="interpretation" role="status"></p>`;
  $('dialog').showModal();
  $('analyze').onclick=async()=>{
   const p=$('passage').value.trim(),out=$('interpretation');
   if(!p){out.textContent='Paste a passage first.';return}
   try{
    const model=await fetch('engine/screen.json',{credentials:'omit'}).then(r=>r.json());
    const test=Contrast.check(data.query,p,model);
    out.textContent=(test.flag?'Possible conflict to check. ':'No conclusion. ')+(test.why.length?test.why.join(' · ')+'. ':'')+'Check the population, comparison and outcome. Silence does not indicate agreement.'
   }catch{out.textContent='The local comparison could not load.'}
  };
  return
 }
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
 <div class="between">${badging(r)}<span class="fine">${esc(r.provider)} · ${esc(r.indexed?'Indexed '+r.indexed.date:r.date||'Undated')}</span></div>
 <h2>${esc(r.title)}</h2><div class="fine">${esc([r.author||(r.category==='Academic'?'Author unavailable':''),r.issuer,r.country].filter(Boolean).join(' · '))}</div>
 <div class="actions">${link(r.url,'Open original','solid')} ${r.free!==r.url?link(r.free,'Open access'):''}<button class="outline" id="keep">${n.decision==='Keep'?'Kept ✓':'Keep source'}</button></div>
 ${flag(r)?'<div class="warn">Index flags this record as withdrawn or retracted. Review disabled.</div>':''}
 ${data.plan?`<div class="fine">${esc([...new Set(r.traces.map(t=>t.route))].join(' + '))} search · <span id="currentFinding">${esc(n.assessment?.finding||'Awaiting your reading')}</span></div>`:''}
 <div class="eyebrow">${esc(r.level)} · ${esc(r.excerptProvider)}</div>
 ${r.text?`<blockquote>${r.fragment?'[…] ':''}${esc(r.text)}${r.truncated?' […]':''}</blockquote><div class="fine">Source wording · ${r.passageId?'archived passage · Wikipedia contributors · CC BY-SA':r.indexed?'indexed page excerpt':r.level==='Abstract'?'abstract only':'description only'}${r.category==='Public data'?' · may be translated':''}. Verify against the original before quoting.</div>`:'<div class="note">I don’t know what this work concludes. Only the title and metadata are available here.</div>'}
 <div class="note"><b>${m.n} of ${m.all} search terms matched</b><p>${esc(m.hit.join(', ')||'No literal terms matched')} · ${m.title} in the title.</p>
 ${r.passageId?'Follow the cited sources. The live page may have changed since this passage was collected.':r.level==='Title only'?'Read the original before judging relevance.':r.indexed?'Read the explanation in context. Some matched terms may appear beyond this excerpt.':r.category==='Academic'?'Check the study design, sample and uncertainty in the paper. Peer review has not been verified.':r.category==='Government'?'Check the issuing body, scope, effective date and references.':'Check the producer, units, coverage and collection method. The portal may only host the record.'}</div>
 ${m.research?`<div class="note"><b>What would falsify this claim?</b> Compare the population, outcome, time frame and uncertainty. ${esc(m.research.reasons.join('. '))} Check what the authors measured before deciding which side it supports.</div>`:''}
 ${testReading(r,n)}<details><summary>Provenance &amp; assumptions</summary>
 <p>${r.passageId?'Wikipedia passage '+esc(r.passageId)+' from Dense Passage Retrieval. The title links to the current article and its edit history. <a href="bench.html#credits">Attribution and license</a>':r.indexed?'Indexed from NASA. The date of the crawl can differ from publication.':r.category==='Academic'?'Classed as academic by bibliographic index. Some indexed pieces may be commentary.':r.category==='Government'?'Government label follows GOV.UK publication. Authorship can differ.':'Classed as public data by catalog. Government authorship is unconfirmed.'}</p>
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
 <p><b>Filter live catalogs and NASA.</b> Short queries of up to three meaningful terms require all of them. Longer ones require 75%, rounded up. Catalog records need a title match or all terms in the available text for a multi-term query. Science pages require a title match as well. This can miss relevant work with different vocabulary.</p>
 <p><b>Find pages quickly.</b> The science index maps each term to page IDs. BM25 gives more weight to uncommon terms, adjusts for document length and makes each extra repetition matter less. Matching a heading adds weight. We display one section per science page per query.</p>
 <p><b>Research index.</b> Search terms and embeddings come from 100,000 OpenAlex records and 5,183 SciFact abstracts. The index removes some directional words from the topic, checks alternative language and offers a separate challenge search. The combined list uses a base of 62 for common question forms and 79 otherwise, minus twice the position. This leaves space for direct explanations. A challenge is a reading suggestion. <a href="evidence.html">See the independent tests and failures</a>.</p>
 <p><b>Local library.</b> Search 5,199 paper titles and 5,457 Wikipedia passages on your device. The library adds 0.65 times cosine similarity to BM25 divided by the sum of query term weights. A title occurrence counts 2.5 times. Short partial matches need at least 0.70 cosine. Longer questions can match a distinctive subset. Results under 69% of the leading eligible score drop out. See <a href="bench.html">examples and test results</a>.</p>
 <p>For comparison across catalogs, we convert a library score S to 87 × S / (S + 0.55). This preserves local order. A duplicate with a qualifying live match gets the higher score. These are design choices. Similarity cannot tell whether two claims agree.</p>
 <p><b>Other results.</b> Up to 55 points for term coverage, 20 for title coverage, 6 for a focused title and 10 for metadata. Indexed science explanations get up to 9 points from the index score plus 18 for short queries or common question forms. A labeled preprint loses 6. Withdrawal flags override ranking.</p>
 <p><b>Fit and trust.</b> Research fit stays unrated because the score can be high even when the target is missing. See the <a href="evidence.html#reliability">calibration test</a>. For other sources high fit requires every term, at least 84 points, text, an outlet and a date or indexed source. Source confidence is capped at moderate. Both labels describe retrieval signals. Check the original for scientific validity and contrary evidence.</p>
 <p>Claim tests use the better match across the two searches that returned a source. Either search can yield opposing evidence. Citation totals and direction of findings have no weight.</p>
 <p>Each source can return up to 12 results. Both indexes and the library run locally. Each selected external catalog receives the original terms. Notes and readings stay in your browser until you export them.</p>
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
 assumptions:[data.plan?'Retrieval route does not establish evidence direction':'Term overlap and local vector similarity proxy relevance','Catalog is a classification signal only','Exact DOI or URL deduplication','Study independence unknown','Up to 12 records per provider per query','Software assesses catalog text only']},null,2),'application/json');
$('providers').innerHTML=catalogs.map(p=>`<label><input type="checkbox" checked value="${esc(p)}"> ${esc(p)}</label>`).join('');
$('localOnly').onclick=()=>{
 for(const box of $('providers').querySelectorAll('input'))box.checked=['Science index','Local library','Research index'].includes(box.value)
};
function academic(against){
 if(pending)return;
 if(!$('q').value.trim()){$('q').focus();$('notice').textContent='Enter a question or claim first.';return}
 $('search').dataset.academic=typeof against==='string'?against:against?'counter':'topic';
 $('search').requestSubmit()
}
$('questionOnly').onclick=()=>{
 if(pending)return;
 const q=$('question').value.trim();
 if(!q){$('question').focus();return}
 $('q').value=q;
 academic(false)
};
$('deep').onclick=()=>{location.href='deep.html'+($('q').value.trim()?'#q='+encodeURIComponent($('q').value.trim())+'&question='+encodeURIComponent($('question').value.trim()):'')};
$('federated').onclick=()=>{location.href='federated.html'+($('q').value.trim()?'#q='+encodeURIComponent($('q').value.trim()):'')};
$('passages').onclick=()=>{location.href='passages.html'+($('q').value.trim()?'#q='+encodeURIComponent($('q').value.trim()):'')};
$('meaning').onclick=()=>academic('meaning');
$('papers').onclick=()=>academic(false);
$('countercheck').onclick=()=>academic(true);
$('search').onsubmit=async e=>{
 e.preventDefault();
 const mode=$('search').dataset.academic;delete $('search').dataset.academic;
 const query=$('q').value.trim(),providers=mode?['Research index']:[...$('providers').querySelectorAll('input:checked')].map(i=>i.value);
 if(!query||!providers.length){$('notice').textContent='Enter search terms and select a catalog.';return}
 if(pending)return;
 setPending(true);$('submit').textContent='Searching…';$('notice').textContent=mode?'Loading local search. First use downloads about '+(mode==='counter'?56:mode==='meaning'?40:28)+' MB…':'Searching '+providers.length+' catalogs…';
 let done=0,preview=false;const early=[];
 try{
  const d=await post(mode==='counter'?'/contrast':mode==='meaning'?'/meaning':mode==='previous'?'/previous':'/search',{query,providers,question:mode==='counter'?$('question').value.trim():''},async batch=>{
   if(batch.s.trace&&batch.rows.length&&providers.length>1){
    early.push(batch);
    const batches=early.slice(),rows=await combine(batches);
    if(batches.length===early.length){
     load({query,scopeProviders:providers,at:batch.s.at,sources:batches.map(b=>b.s),items:rows},true,preview);preview=true
    }
   }
   $('notice').textContent=`Checked ${++done} of ${providers.length} sources…`
  });
  $('setup').open=false;load(d,true,preview);
  $('notice').textContent=d.sources.filter(s=>s.error).map(s=>s.provider+' · '+s.error).join('   ');
 }catch{$('notice').textContent='Search could not finish. Please retry.'}
 finally{setPending(false);$('submit').textContent='Search'}
};
for(const b of $('examples').querySelectorAll('button'))b.onclick=()=>{if(!pending){$('q').value=b.textContent;$('search').requestSubmit()}};
$('tour').onclick=()=>{if(!pending)openTest({...trial,plan:samplePlan})};
initTests();
if(/^#(research|counter|previous)=/.test(location.hash)){
 const counter=location.hash.startsWith('#counter='),previous=location.hash.startsWith('#previous=');
 $('q').value=new URLSearchParams(location.hash.slice(1)).get(previous?'previous':counter?'counter':'research').slice(0,550);academic(previous?'previous':counter)
}
else if(location.hash==='#gravity'){$('q').value='Is gravity a force?';$('search').requestSubmit()}
else if(location.hash==='#erbil')openTest({...trial,plan:samplePlan});

