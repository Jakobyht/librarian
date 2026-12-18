'use strict';
const $=id=>document.getElementById(id);
const pct=(x,n=1)=>(100*x/n).toFixed(1)+'%';
const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const position=c=>c.challenge.slice(0,10).findIndex(x=>c.gold.includes(x))+1;
function render({stats:s,cases},g,misses){
 const a=s.against,b=s.support;
 $('summary').innerHTML=[[a.ten+' / '+a.count,'Opposing paper found'],[b.ten+' / '+b.count,'Supporting paper found'],[a.count-a.combined,'Opposing targets missed by both']].map(([value,label])=>`<div><strong>${value}</strong><span>${label}</span></div>`).join('');
 $('paired').textContent=`Research only found ${pct(a.ten,a.count)} of opposing targets and ${pct(b.ten,b.count)} of supporting targets. For ${s.pairs} papers labeled on both sides under different wording, ${s.both} appeared in the top ten for every associated claim.`;
 const original=new Set(misses.map(r=>r.id));
 $('recovered').textContent=misses.filter(r=>r.research||r.counter).length+' of the original 18 now appear in at least one top ten. The previous searches found 46 of 64 opposing targets together. The revised searches found '+a.combined+'.';
 $('diagnoses').innerHTML=table(['Case','Original','Research','Counter','Observed mismatch'],misses.map(r=>['<button data-id="'+r.id+'">#'+r.id+'</button>',r.rank||'Filtered',r.research||'–',r.counter||'–',r.observation]));
 const groups=[
  ['Original misses',c=>original.has(c.id)],
  ['Recovered by countercheck',c=>c.label==='CONTRADICT'&&!c.rank&&position(c)],
  ['Missed by both',c=>c.label==='CONTRADICT'&&!c.rank&&!position(c)],
  ['Opposing',c=>c.label==='CONTRADICT'],
  ['Supporting',c=>c.label==='SUPPORT'],
  ['Unresolved',c=>!c.gold.length]
 ];
 function inspect(){
  const c=cases.find(x=>x.id===Number($('case').value)),box=$('example');
  const h=document.createElement('h3');h.textContent=c.claim;box.replaceChildren(h);
  const p=document.createElement('p');
  p.textContent=c.gold.length?`Labeled ${c.label==='SUPPORT'?'supporting':'contradictory'} · Research rank ${c.rank||'outside ten'} · Countercheck rank ${position(c)||'outside ten'}`:'No evidence label. This claim is excluded from retrieval accuracy.';
  box.append(p);
  const links=[['Run research search','./#research='+encodeURIComponent(c.claim)],['Replay previous countercheck','./#previous='+encodeURIComponent(c.claim)],['Run current countercheck','./#counter='+encodeURIComponent(c.claim)],...c.gold.map(id=>['Labeled paper '+id,'https://api.semanticscholar.org/CorpusID:'+id])];
  for(const [text,href] of links){
   const el=document.createElement('a');el.href=href;el.textContent=text;el.target='_blank';el.rel='noopener noreferrer';box.append(el)
  }
 }
 for(const [label,predicate] of groups){
  const found=cases.filter(predicate),button=document.createElement('button');
  button.textContent=label+' · '+found.length;button.disabled=!found.length;
  button.onclick=()=>{
   for(const b of $('examples').children)b.setAttribute('aria-pressed',String(b===button));
   $('case').replaceChildren(...found.map(c=>new Option('#'+c.id+' · '+c.claim.slice(0,90),c.id)));inspect()
  };$('examples').append(button)
 }
 $('case').onchange=inspect;$('examples').querySelector('button:enabled').click();
 $('diagnoses').onclick=e=>{
  if(!e.target.dataset.id)return;
  $('examples').firstChild.click();$('case').value=e.target.dataset.id;inspect();
  $('example').scrollIntoView({block:'center'})
 };
 $('comparison').textContent=`Combining both top-ten lists found ${a.combined} of ${a.count} opposing targets. Forcing a challenge into every third position with stricter filters found ${a.reserved}. We used these cases during tuning. See the fresh test above for a comparison on new claims.`;
 $('ranking').innerHTML=table(['Method','Opposing / '+a.count,'Supporting / '+b.count],[['Word ranking','baseline'],['Stricter mixed ranking','reserved'],['Research only','ten'],['Clues alone','cues'],['Find counterevidence','challengeHits'],['Either search','combined']].map(([name,key])=>[name,a[key],b[key]]));
 const t=g.stats,x=t.shown;
 $('graded').innerHTML=table(['Method','nDCG@10','Fully relevant','Irrelevant'],[['Word ranking',t.lexical],['Stricter mixed ranking',t.reserved],['Research only',x]].map(([name,v])=>[name,v.ndcg.toFixed(3),v.full,v.irrelevant]));
 $('errors').textContent=`Among ${x.returned} results, ${x.full} were fully relevant, ${x.partial} partially relevant, ${x.irrelevant} irrelevant and ${x.unjudged} unjudged. Of the ${x.judged} judged results, ${pct(x.irrelevant,x.judged)} were irrelevant. The first paper was fully relevant on ${x.firstFull} of 50 questions.`;
 $('fit').textContent=`We fitted estimates on ${s.calibrationRows} training claims after removing repeated statements and shared cited papers. On ${s.rated} evaluation claims with evidence, the first paper matched a labeled target ${s.overall.first} times. The three groups below compare predicted and observed results.`;
 $('bins').innerHTML=table(['Estimate band','Mean estimate','Observed','Hits'],s.buckets.map((v,i)=>[['Below 40%','40% to under 75%','75% and above'][i],pct(v.predicted),pct(v.correct,v.n),v.correct+' / '+v.n]));
 $('negative').textContent=`Stress test · We removed the labeled papers from the candidates. Search still returned something for ${s.absentAny} of ${s.controls} claims and scored ${s.absentHigh} at 75% or higher. Among the ${s.unresolved} claims without evidence labels, ${s.unresolvedHigh} also scored at least 75%. Other papers could be valid. Treat high scores as retrieval clues only.`;
}
Promise.all(['scientific','graded','misses'].map(n=>fetch('benchmark/'+n+'.json',{credentials:'omit'}).then(r=>r.json()))).then(args=>render(...args)).catch(()=>{$('summary').textContent='Could not load benchmark results. Please reload.'});
const sets=[['live','Live collection'],['open','Full SciFact-Open'],['health','HealthVer']];
async function selectCorpus(name,button){
 for(const b of $('corpora').children)b.setAttribute('aria-pressed',String(b===button));
 try{
  const {documents,against:a,support:s}=await fetch('benchmark/heldout-'+name+'.json',{credentials:'omit'}).then(r=>r.json());
  if(button.getAttribute('aria-pressed')!=='true')return;
  const t=a.counter,counts=x=>x+' / '+a.n;
  const metric=(value,label)=>'<div><strong>'+value+'</strong><span>'+label+'</span></div>';
  $('fresh').innerHTML=`<div class="summary">${metric(pct(t.after,a.n),'Countercheck · top ten')}${metric(counts(t.after),'Claims with a hit')}${metric(Math.ceil(.95*a.n)-t.after,'More hits needed for 95%')}</div>
  <p>${documents.toLocaleString('en')} records · ${a.covered} of ${a.n} opposing cases had a matching target ID. ${name==='health'?'We could only link unique matching passages in the TREC-COVID collection. Missing links may reflect differences in text or coverage.':'Missing IDs count as misses.'}</p>
  <p><b>Where the misses happened</b> · ${a.n-a.covered} without a matching ID and ${a.covered-t.after} with a known paper outside the countercheck’s first ten. ${a.covered<Math.ceil(.95*a.n)?'Even perfect ranking of the linked papers could reach only '+pct(a.covered,a.n)+'.':''}</p>
  <p>Compared with the previous countercheck, we gained ${t.gained} and lost ${t.lost}. The 95% interval for its hit rate is ${pct(t.ci95[0])} to ${pct(t.ci95[1])}.</p>
  <div class="table">${table(['Opposing evidence','Previous','Revised','If indexed'],[['Research','research'],['Countercheck','counter'],['Either list','either']].map(([label,key])=>[label,counts(a[key].before),counts(a[key].after),pct(a[key].after,a.covered)]))}</div>
  <p class="note">“Either list” allows up to 20 reads. “If indexed” includes only cases with a linked paper. These scores measure retrieval. You still need to read the paper to assess its findings. For supporting evidence, the countercheck found ${s.counter.after} of ${s.n}, compared with ${s.counter.before} before.</p>`
 }catch{if(button.getAttribute('aria-pressed')==='true')$('fresh').textContent='Comparison unavailable. Please try again.'}
}
for(const [name,title] of sets){
 const b=document.createElement('button');b.textContent=title;b.onclick=()=>selectCorpus(name,b);$('corpora').append(b)
}
$('corpora').firstChild.click();

async function latest(){
 const [report,audit]=await Promise.all(['discovery','health-audit'].map(k=>fetch('benchmark/'+k+'.json',{credentials:'omit'}).then(r=>r.json())));
 const a=report.fresh.against;
 const cell=(number,label)=>`<div><strong>${number}</strong><span>${label}</span></div>`;
 $('newResults').innerHTML=`<div class="summary">${cell(pct(a.new,a.n),'Current countercheck')}${cell(a.old+' → '+a.new,'Hits out of '+a.n)}${cell(a.context+' / '+a.n,'With the original question')}</div>
 <p>We needed 98 hits to reach 95%. We gained ${a.gain} cases and lost ${a.loss}. The approximate 95% interval is ${pct(a.ci[0])} to ${pct(a.ci[1])}. Only ${a.covered} claims had a unique document match.</p>
 <p>On the live collection, the earlier 105 SciFact-Open claims went from ${report.prior.against.old} to ${report.prior.against.new} hits. The new ranking shows no consistent improvement.</p>`;
 const c=audit.counts;
 $('breakdown').innerHTML=table(['Earlier countercheck','Cases'],[['No unique paper link',c.unlinked],['Outside both shortlists',c.outside],['Removed before final ranking',c.filter],['Ranked too low',c.rank],['Found only in Research',c['other list']],['Found in countercheck',c.hit]]);
 const modes=Array.from($('linkMode').children);
 for(const [i,b] of modes.entries())b.onclick=()=>{
  modes.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  const suffix=i?'Any':'';
  $('comparisonTable').innerHTML=table(['Search · top ten','Earlier / 109','New / 103'],[['Previous countercheck','old'],['Current countercheck','new'],['Vector scan alone','dense'],['Question plus claim','context'],['Original question alone · Research','topic']].map(([label,key])=>[label,...[report.audit,report.fresh].map(x=>x.against[key+suffix])]))
 };
 modes[0].click();
 $('stages').innerHTML=table(['Stage','Fresh HealthVer / 103','Prior SciFact-Open / 105'],[['Vector top 100','dense100'],['In combined pool','pool'],['Only added by vectors','unique'],['Title model top ten','cross'],['Current countercheck top ten','new'],['From independent leads in top ten','independentHit']].map(([label,key])=>[label,a[key],report.prior.against[key]]));
}
latest().catch(()=>{$('newResults').textContent='New benchmark unavailable. Please reload.'});

async function passageTest(){
 const [report,audit]=await Promise.all(['results','audit'].map(n=>fetch('benchmark/passages/'+n+'.json',{credentials:'omit'}).then(r=>r.json())));
 const a=report.fresh.stats.Refutes,b=report.fresh.stats.Supports;
 const metric=(v,title)=>'<div><strong>'+v+'</strong><span>'+title+'</span></div>';
 $('recall').innerHTML=`<div class="summary">${metric(pct(a.mixed,a.n),'Candidate recall')}${metric(a.old+' → '+a.mixed,'Hits out of '+a.n)}${metric(a.context+' / '+a.n,'With original question')}</div>
 <p>We gained ${a.gains} and lost ${a.losses} cases. A hit means at least one candidate contained a uniquely linked opposing passage. Only ${a.covered} claims had such a link. For 29 others, matching text appeared under multiple IDs. One lacked a qualifying match. Even perfect ranking could reach only ${pct(a.covered,a.n)}. We needed 122 hits.</p>
 <details><summary>Uncertainty and supporting evidence</summary><p>We resampled ${a.topics} whole topics to keep related claims together. The approximate 95% interval for the improvement runs from ${(100*a.delta95[0]).toFixed(1)} to ${(100*a.delta95[1]).toFixed(1)} percentage points. For supporting evidence, hits changed from ${b.old} to ${b.mixed} of ${b.n}.</p></details>`;
 const c=audit.counts;
 $('failureTable').innerHTML=table(['Earlier search stage','Cases'],[['Outside both word shortlists',c.outside],['Cut before the final ranking',c.filtered],['Ranked but dropped from the pool',c.truncated],['No unique link',c.unlinked],['Found',c.found]]);
 const traces=report.development.cases.filter(r=>r.direction==='Refutes');
 const labels={outside:'Outside shortlists',filtered:'Filtered out',truncated:'Dropped from pool',unlinked:'No unique link',found:'Found'};
 for(const [stage,label] of Object.entries(labels)){
  const group=document.createElement('optgroup');group.label=label;
  for(const row of audit.cases.filter(x=>x.stage===stage))group.append(new Option('#'+row.id+' · '+label,row.id));
  $('trace').append(group)
 }
 $('trace').onchange=()=>{
  const id=$('trace').value,r=audit.cases.find(x=>x.id===id),v=traces.find(x=>x.id===id);
  $('traceDetail').textContent=labels[r.stage]+'. '+(v.covered?
    'Vector rank in first 100: '+(r.dense||'outside 100')+'. Passage-only rank in first 5,000: '+(v.depth||'outside 5,000')+'. ':
    'The evidence could not be tied to a single paper. ')+
    'With '+v.budget+' candidates, the earlier pool '+(v.old?'found':'missed')+' the target and the combined pool '+(v.mixed?'found':'missed')+' it.'+(v.mixedAny&&!v.mixed?' The combined pool did include a matching copy.':'')
 };
 $('trace').onchange();
 for(const [budget,hits] of Object.entries(a.curve)){
  const button=document.createElement('button');button.textContent=Number(budget).toLocaleString('en');
  button.onclick=()=>{
   for(const b of $('budgets').children)b.setAttribute('aria-pressed',String(b===button));
   $('budgetResult').innerHTML=`<p><b>${hits} of ${a.n} claims · ${pct(hits,a.n)}</b> within the first ${button.textContent} papers.</p><div class="bar"><span style="width:${pct(hits,a.n)}"></span></div><p class="note">The vertical line marks the 95% goal.</p>`
  };$('budgets').append(button)
 }
 $('budgets').children[1].click();
 $('inputs').innerHTML=table(['Search','Unique ID','Any matching ID'],[['Previous pool',a.old,a.oldAny],['Claim plus passage search',a.mixed,a.mixedAny],['With original question',a.context,a.contextAny]]);
 $('medicalStats').innerHTML=`<p>The earlier countercheck found ${a.previous10} of ${a.n} opposing papers in ten results. The new pool in insertion order found ${a.before10}. MedCPT compared complete segments and placed a linked paper in the first ten for ${a.med10} claims.</p>
 <p>Across the entire combined pool, the selected segment matched the annotated text for ${a.overlap} of ${a.mixed} paper hits. For ${a.medOverlap10} of the ${a.med10} reranked hits, a top-ten segment also contained the annotated text or was fully inside it, with at least 60 normalized characters. This stricter check can miss partial overlaps.</p>`;
 const f=x=>x.toLocaleString('en');
 $('external').innerHTML=table(['Task','First ten','First 50'],[['Climate · refuting sentence','climate'],['Biomedicine · abstract','pubmed'],['Computer science · paragraph','qasper']].map(([label,key])=>{
  const g=report[key].stats.all;return [label,f(g.top10)+' / '+f(g.n),f(g.top50)+' / '+f(g.n)]
 }))
}
passageTest().catch(()=>{$('recall').textContent='Passage results unavailable. Please reload.'});

async function federatedTest(){
 const d=await fetch('benchmark/federation/results.json',{credentials:'omit'}).then(r=>r.json());
 const metric=(s,label)=>'<div><strong>'+pct(s.results.academic.fifty,s.n)+'</strong><span>'+label+' · '+s.results.academic.fifty+' / '+s.n+'</span></div>';
 $('fedSummary').innerHTML='<div class="summary">'+metric(d.HealthVer,'HealthVer')+metric(d.EvidenceInference,'Reversed trials')+'<div><strong>95%</strong><span>Goal for each set</span></div></div>';
 $('fedProviders').textContent=Object.entries(d.providers).map(([k,r])=>k+' · '+r.lists+' lists, '+r.failed+' unavailable, '+r.empty+' empty').join('. ')+'.';
 function activate(real){
  const s=real?d.HealthVer:d.EvidenceInference;
  $('real').setAttribute('aria-pressed',String(real));$('inverse').setAttribute('aria-pressed',String(!real));
  $('fedMethod').textContent=real?'34 unused HealthVer claims from 34 topics. Each had a uniquely linkable paper. All reuse evidence from previous splits.':'40 different held-out trials. We reversed the reported direction of a comparison to construct a false claim for each trial. The wording can closely resemble the source.';
  $('fedTable').innerHTML=table(['Search','Top 10','Top 50','Any rank'],[['Local','Local papers'],['OpenAlex','OpenAlex'],['Crossref','Crossref'],['PubMed','PubMed'],['CrossrefBoth','Crossref + contrary'],['PubMedBoth','PubMed + contrary'],['topic','Combined topics'],['lexical','With contrary queries, no embedding'],['academic','With contrary queries and embedding']].map(([key,title])=>{
   const r=s.results[key];return [title,r.ten,r.fifty+' / '+s.n,r.any]
  }));
  const r=s.results.academic;
  $('fedPaired').textContent=(s.n-r.any)+' targets never appeared in the candidate lists. '+(r.any-r.fifty)+' fell below rank 50. Adding contrary queries gained '+s.challenge.gained+' and lost '+s.challenge.lost+' hits. Adding local embedding scores gained '+s.semantic.gained+' and lost '+s.semantic.lost+'. The 95% target requires '+s.required+' hits. The descriptive 95% Wilson interval for the combined hit rate is '+pct(r.interval[0])+' to '+pct(r.interval[1])+'.';
  const cases=d.cases.filter(c=>c.id.startsWith(real?'H':'E'));
  $('fedCase').replaceChildren(...cases.map(c=>new Option(c.id,c.id)));
  $('fedCase').onchange=()=>{
   const c=cases.find(x=>x.id===$('fedCase').value);
   $('fedTrace').textContent=c.pool+' candidates before the cutoff. '+[['Topic only','topic'],['With contrary queries','academic'],['Without embedding','lexical']].map(([label,key])=>label+' · '+(c.rank[key]?'rank '+c.rank[key]:'target absent')).join('. ')+'.'
  };
  $('fedCase').onchange()
 }
 $('real').onclick=()=>activate(true);$('inverse').onclick=()=>activate(false);activate(true)
}
federatedTest().catch(()=>{$('fedSummary').textContent='Federated results unavailable. Please reload.'});

async function survivalTest(){
 const [report,reader]=await Promise.all(['results','reader'].map(name=>fetch('benchmark/deep/'+name+'.json',{credentials:'omit'}).then(r=>r.json())));
 const labels=['5,000','500','100','30','10'];
 function activate(mode){
  const {stats:s,cases}=report[mode],final=s.stages[4];
  for(const b of $('deepChoices').children)b.setAttribute('aria-pressed',String(b.dataset.run===mode));
  $('deepNote').textContent=({health:'80 previously unused HealthVer claims across 34 familiar topics.',healthQuestion:'The same 80 claims, with their original research questions supplied.',trial:'60 synthetic reversals of held-out trial findings. These reuse words from the source.'})[mode]+' Each bar counts claims with at least one labeled opposing paper.';
  $('funnel').innerHTML=s.stages.map((n,i)=>'<div class="cut"><b>'+labels[i]+'</b><div class="bar"><span style="width:'+pct(n,s.n)+'"></span></div><span>'+n+' / '+s.n+'</span><strong>'+pct(n,s.n)+'</strong></div>').join('')+'<p class="note">Papers kept per query · the vertical line marks 95%</p>';
  $('deepOutcome').textContent='The final ten kept a target for '+final+' of the '+s.stages[0]+' claims that had one in 5,000. Across all '+s.n+' claims, '+s.papers[4]+' of '+s.targets+' known opposing claim–paper matches survived. We needed hits for '+s.required+' claims to reach 95%.';
  $('deepCompare').innerHTML=table(['Method','First 5,000','First ten'],[['Claim terms',s.wide,s.base],['Passage meaning alone',s.dense,s.dense10],...(mode==='healthQuestion'?[['Question terms',s.askWide,s.ask]]:[]),['Combined',s.stages[0],final]]);
  $('deepChange').textContent='Compared with the first ten from claim terms alone, the combined method gained '+s.lexicalChange[0]+' and lost '+s.lexicalChange[1]+'.'+(s.support?' Among '+s.support+' claims with linked supporting papers, '+s.both+' had evidence on both sides in ten.':'');
  $('inspectDeep').replaceChildren(...cases.map(c=>new Option(c.id+' · '+(c.top.length?'hit at #'+c.top[0]:c.hits[0]?'lost after '+labels[c.hits.findLastIndex(Boolean)]:'outside pool'),c.id)));
  $('inspectDeep').onchange=()=>{
   const r=cases.find(x=>x.id===$('inspectDeep').value);
   $('deepTrace').textContent=r.total+' known opposing '+(r.total===1?'paper':'papers')+'. Remaining after each cut, from 5,000 to ten · '+r.hits.join(' → ')+'. '+(r.top.length?'Final positions · '+r.top.join(', ')+'.':'No target in ten.')
  };
  $('inspectDeep').onchange()
 }
 $('deepChoices').onclick=e=>{if(e.target.dataset.run)activate(e.target.dataset.run)};
 activate('health');
 const a=reader.claim.stats,b=reader.context.stats;
 $('secondReader').innerHTML='<p>On 40 further claims we kept five papers and let a local language model reconsider the other five slots among 30 candidates. It gained '+a.gained+' and lost '+a.lost+' with the claim alone. With the original question, it gained '+b.gained+' and lost '+b.lost+'.</p><div class="table">'+table(['Input','Before','After'],[['Claim',a.before+' / 40',a.after+' / 40'],['With question',b.before+' / 40',b.after+' / 40']])+'</div><p>On 349 supplied passage pairs, the reader identified 58 of 196 labeled refutations. It also called 22 other passages contradictory.</p>'
}
survivalTest().catch(()=>{$('funnel').textContent='Deep search results unavailable. Please reload.'});
