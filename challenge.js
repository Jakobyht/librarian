'use strict';
// A test freezes the reader's question and both queries before fetching any results.
const samplePlan={
 claim:'City centers always have higher daytime land surface temperatures than their nonurban surroundings during the dry season.',
 criterion:'A city center with lower daytime land surface temperature than its nonurban surroundings in comparable dry-season measurements.',
 query:'urban heat island',counter:'urban cool island',kind:'Universal',id:'erbil-example',demo:true
};
const findings=['Contradicts','Qualifies','Supports','Inconclusive','Outside scope'];
const reviewed=r=>entry(r).assessment;
const isAverage=()=>data.plan?.kind==='Average or probability';
const runKey='librarian:tests:2';
let runs=[],pending=false;
function storageWarning(){
 $('storageWarning').textContent='Browser storage is unavailable or full. Export before leaving. Recent changes may be in memory only.';
}
function setPending(b){
 pending=b;
 for(const id of ['submit','newTest','history','demo','revise','conclude'])if($(id))$(id).disabled=b;
}
function openTest(d,restored=false){
 $('q').value=d.query;
 for(const box of $('providers').querySelectorAll('input'))box.checked=d.sources.some(s=>s.provider===box.value);
 $('notice').textContent='';
 $('setup').open=false;
 const visibleData=d.screened===undefined?eligibleRecords(d):d;
 load(visibleData,!d.plan.demo&&!restored);
 if(d.plan.demo){
  const erbil=items.find(r=>r.doi==='10.1016/j.uclim.2015.09.001');
  if(erbil){active=erbil;render();detail()}
 }
}
function initTests(){
 try{runs=JSON.parse(localStorage.getItem(runKey)||'[]')}catch{storageWarning()}
 $('newTest').onclick=()=>planForm();
 $('history').onclick=()=>{
  modal(`<h2>Past tests</h2><p>Saved in this browser. Each test keeps its own records, criteria and judgments.</p>${runs.length?'':'<p>No live tests saved yet.</p>'}
   ${runs.map((d,i)=>`<button class="savedRun" data-i="${i}">${esc(d.plan.claim)}<br><span class="fine">${esc(d.at.slice(0,16).replace('T',' '))} UTC · ${d.items.length} records</span></button>`).join('')}
   <button id="savedDemo" class="outline">Open the Erbil example</button>`);
  for(const b of document.querySelectorAll('.savedRun'))b.onclick=()=>{$('dialog').close();openTest(runs[b.dataset.i],true)};
  $('savedDemo').onclick=()=>{$('dialog').close();openTest({...trial,plan:samplePlan})}
 };
}
function planForm(prev){
 const values=prev||{query:$('q').value};
 modal(`<h2>Test a claim</h2>
 <p>Write down what would change your mind before opening the results. A revised test keeps the previous one intact.</p>
 <form id="planForm">
 <label class="field" for="hypothesis">Claim, including the place, time and measure</label>
 <textarea id="hypothesis" required maxlength="550" placeholder="State a testable prediction">${esc(values.claim)}</textarea>
 ${select('kind','Type of claim',['Universal','Average or probability','Other'],values)}
 <p id="typeHint" class="fine"></p>
 <label class="field" for="criterion">What observable result would count against it?</label>
 <textarea id="criterion" maxlength="550" required placeholder="Specify the comparison, outcome and any threshold">${esc(values.criterion)}</textarea>
 <label class="field" for="topicTerms">Topic search</label><input id="topicTerms" class="fieldinput" maxlength="220" required value="${esc(values.query)}">
 <label class="field" for="counterTerms">Search for a counterexample or competing explanation</label>
 <input id="counterTerms" class="fieldinput" maxlength="220" required value="${esc(values.counter)}" placeholder="Try the opposite outcome or a failed replication">
 <p class="fine">Only these two searches go to the catalogs selected below. The claim and criterion stay in your browser.</p>
 <div id="testProviders"></div>
 <p id="badPlan" role="alert" class="warn"></p>
 <div class="actions"><button type="submit" class="solid">Save plan &amp; search</button><button type="button" class="subtle" id="fillExample">Fill example</button></div></form>`);
 $('testProviders').innerHTML=Array.from($('providers').querySelectorAll('input'),b=>`<label><input type="checkbox" value="${esc(b.value)}" ${b.checked?'checked':''}> ${esc(b.value)}</label>`).join(' ');
 $('kind').onchange=()=>{$('typeHint').textContent=([
  'One verified exception in the stated conditions can overturn an “always” claim.',
  'Specify an effect size and uncertainty boundary. A single exception or a nonsignificant result alone is insufficient.',
  'Identify an observable prediction that distinguishes the claim from an alternative.'
 ])[$('kind').selectedIndex]};
 $('kind').onchange();
 $('fillExample').onclick=()=>{
  for(const [id,key] of Object.entries({hypothesis:'claim',kind:'kind',criterion:'criterion',topicTerms:'query',counterTerms:'counter'}))$(id).value=samplePlan[key];
  $('kind').onchange()
 };
 $('planForm').onsubmit=async e=>{
  e.preventDefault();
  if(pending)return;
  const [claim,criterion,query,counter,kind]=['hypothesis','criterion','topicTerms','counterTerms','kind'].map(id=>$(id).value.trim());
  const providers=[...$('testProviders').querySelectorAll('input:checked')].map(i=>i.value);
  const norm=s=>s.toLowerCase().replace(/\s+/g,' ');
  if(!claim||!criterion||!query||!counter||!providers.length||norm(query)===norm(counter)||norm(claim)===norm(criterion)){
   $('badPlan').textContent='Provide a distinct criterion, two different queries and at least one catalog.';return
  }
  const plan=Object.freeze({id:crypto.randomUUID(),parent:prev?.id||null,created:new Date().toISOString(),kind,claim,criterion,query,counter,providers});
  $('dialog').close();setPending(true);$('notice').textContent='Searching both sets of terms with the same catalogs…';
  try{
   const d=await post('/challenge',{query,counter,providers});
   d.plan=plan;runs.unshift(d);
   try{localStorage.setItem(runKey,JSON.stringify(runs))}catch{storageWarning()}
   openTest(d);
  }catch{$('notice').textContent='Paired search failed. Previous results remain visible. Try again.'}
  finally{setPending(false)}
 }
}
function coverage(d){
 const route=name=>d.sources.filter(s=>s.route===name);
 return ['Topic','Challenge'].map(name=>{
  const rows=route(name);
  return {name,returned:rows.reduce((n,r)=>n+r.count,0),failed:rows.filter(s=>s.error).map(s=>s.provider),
   distinct:d.items.filter(r=>r.traces.some(t=>t.route===name)).length}
 })
}
function showSummary(){
 const box=$('testSummary'),p=data.plan;
 if(!p){box.innerHTML='';return}
 const [base,challenge]=coverage(data);
 const failed=[base,challenge].flatMap(x=>x.failed.map(y=>x.name+' · '+y));
 const n=f=>count(items,r=>reviewed(r)?.finding===f);
 const excluded=count(items,r=>entry(r).decision==='Exclude'&&!entry(r).reason.trim());
 const conclusion=project().conclusion;
 box.innerHTML=`<div class="testBox">
 <div class="between"><div class="eyebrow">${p.demo?'Worked example':live?'Live test':'Saved test'} · ${esc(p.kind)}</div>
 <button class="subtle" id="revise">Revise as new test</button></div>
 <h2>${esc(p.claim)}</h2><p><b>Would count against it</b> · ${esc(p.criterion)}</p>
 <div class="routePair">${[base,challenge].map((x,i)=>`<div><b>${x.name} · ${x.distinct} records</b><br>${esc(i?p.counter:p.query)}</div>`).join('')}</div>
 <div class="fine">${base.distinct+challenge.distinct-items.length} shared records · Search terms tell you how a record was found. You judge what it says.</div>
 ${failed.length?`<p class="warn">Partial coverage · ${esc(failed.join(', '))} unavailable.</p>`:''}
 ${!challenge.distinct?'<p class="warn">No challenge records retrieved. The claim remains untested by that search.</p>':''}
 ${p.demo?'<p class="demoNote">Start with the Erbil study. Compare its city center with its outskirts. Would either finding settle a claim about the average city?</p><button class="subtle" id="erbil">Inspect Erbil study</button>':''}
 <div class="tally">${findings.map(f=>`<button data-finding="${f}" class="${f==='Contradicts'?'opposing':''}">${f} <b>${n(f)}</b></button>`).join('')}<span>${count(items,r=>!reviewed(r))} unassessed</span></div>
 <div class="between"><span class="fine">All recorded readings, including excluded records. Counts never decide the outcome.</span><button id="conclude" class="outline">Review findings</button></div>
 ${excluded?`<p class="warn">${excluded} exclusions need a reason under Methods and limitations.</p>`:''}
 ${conclusion?`<p><b>${esc(conclusion.position)}</b> · ${esc(conclusion.reason)}</p>`:''}</div>`;
 $('revise').onclick=()=>planForm(p);
 $('conclude').onclick=()=>reviewFindings();
 if($('erbil'))$('erbil').onclick=()=>inspect(items.find(r=>r.doi==='10.1016/j.uclim.2015.09.001'));
 for(const b of box.querySelectorAll('[data-finding]'))b.onclick=()=>{setFilter(b.dataset.finding);$('heading').scrollIntoView()}
}
function inspect(r){
 if(!r)return;
 filter='All';active=r;render();detail();document.body.classList.add('reading');panel.scrollIntoView()
}
function testReading(r,n){
 if(!data.plan)return '';
 const a=n.assessment||{};
 return `<section class="appraisal"><h3>Does this test the claim?</h3>
 <p class="fine">${esc(data.plan.criterion)}</p>
 ${select('finding','Your reading',['Choose a finding',...findings],a)}
 ${select('scopeMatch','Conditions and measurement',['Unchecked','Match','Differ','Unclear'],a)}
 ${select('criterionMet','Does the observation meet your counterexample criterion?',['Unclear','Yes','No'],a)}
 ${isAverage()?`<label class="field" for="estimate">Group estimate, uncertainty and comparison with your threshold</label>
 <textarea id="estimate" maxlength="850" placeholder="Effect, interval, units and population">${esc(a.estimate)}</textarea>
 <label><input id="populationCheck" type="checkbox" ${a.populationCheck?'checked':''}> I checked the group estimate and uncertainty against the stated threshold.</label>`:''}
 <label class="field" for="locator">Evidence location</label><input id="locator" class="fieldinput" maxlength="260" placeholder="Page, figure, table or abstract section" value="${esc(a.locator)}">
 <label class="field" for="rationale">Observed result and limitations</label><textarea id="rationale" maxlength="1600" placeholder="What changed? Could measurement or sampling explain it?">${esc(a.rationale)}</textarea>
 <label><input type="checkbox" id="original" ${a.original?'checked':''}> I checked the original source</label>
 <p class="fine">A null or imprecise result can leave the question open. A counterexample must match the stated scope. Apply the same standard to supporting evidence.</p>
 <button class="solid" id="recordFinding">Record reading</button> <span role="status" id="readingStatus" class="fine">${a.finding?'Recorded · '+esc(a.finding):''}</span>
 </section>`
}
function bindReading(r,n){
 if(!data.plan)return;
 for(const el of panel.querySelectorAll('.appraisal input,.appraisal select,.appraisal textarea')){
  el.oninput=()=>{$('readingStatus').textContent='Draft · record this reading before switching sources.'}
 }
 $('recordFinding').onclick=()=>{
  const a=Object.fromEntries(['finding','scopeMatch','criterionMet','locator','rationale'].map(k=>[k,$(k).value.trim()]));
  a.original=$('original').checked;
  if(isAverage()){a.estimate=$('estimate').value.trim();a.populationCheck=$('populationCheck').checked}
  const message=$('readingStatus');
  const directional=['Contradicts','Supports'].includes(a.finding);
  let error='';
  if(!findings.includes(a.finding)||!a.rationale||!a.locator)error='Choose a finding and cite where you found it, with reasons.';
  else if(directional&&(!a.original||a.scopeMatch!=='Match'||flag(r)))error='For either direction, check the original and match the scope. Flagged records cannot decide direction.';
  else if(directional&&isAverage()&&(!a.estimate||!a.populationCheck))error='A single case cannot settle an average. Check and record the estimate and uncertainty, or choose Inconclusive.';
  else if(directional&&a.criterionMet!==(a.finding==='Contradicts'?'Yes':'No'))error='Check the counterexample criterion. Use Inconclusive if you cannot decide.';
  else if(!directional&&a.criterionMet==='Yes')error='Resolve the criterion first. Use Unclear if the comparison is uncertain.';
  if(error){message.textContent=error;return}
  a.at=new Date().toISOString();a.revision=r.revision;
  if(n.assessment)(n.previousReadings??=[]).push(n.assessment);
  n.assessment=a;retireConclusion();save();message.textContent='Recorded · '+a.finding;
  $('currentFinding').textContent=a.finding;
  if(!visible(r,filter))filter='All';
  render()
 }
}
function retireConclusion(){
 const p=project();
 if(data.plan&&p.conclusion){(p.previousConclusions??=[]).push(p.conclusion);delete p.conclusion}
}
function reviewFindings(){
 const p=project(),prev=p.conclusion||{};
 const read=items.filter(reviewed).sort((a,b)=>findings.indexOf(reviewed(a).finding)-findings.indexOf(reviewed(b).finding));
 const missing=items.filter(r=>entry(r).decision==='Exclude'&&!entry(r).reason.trim());
 modal(`<h2>Review findings</h2><p>${esc(data.plan.claim)}</p><p><b>Counterexample criterion</b> · ${esc(data.plan.criterion)}</p>
 <p>${items.length-read.length} unassessed. Zero contradictions cannot establish truth. Averages require evidence about the distribution and uncertainty.</p>
 ${read.map(r=>`<div class="note"><b>${esc(reviewed(r).finding)}</b> · ${esc(entry(r).decision)}<br><button data-source="${r.id}" class="subtle">${esc(r.title)}</button>
 <p>${esc(reviewed(r).locator)} · ${esc(reviewed(r).rationale)}</p>${entry(r).decision==='Exclude'?`<p>Excluded · ${esc(entry(r).reason||'Reason needed')}</p>`:''}</div>`).join('')}
 ${missing.map(r=>`<p><button class="subtle" data-source="${r.id}">Explain exclusion · ${esc(r.title)}</button></p>`).join('')}
 ${select('position','Your provisional judgment',['Unresolved','Narrow the claim','Reject as stated','Retain provisionally'],prev)}
 <label class="field" for="reasoning">Strongest challenge and how it affects your view</label><textarea id="reasoning" maxlength="1800">${esc(prev.reason)}</textarea>
 <button class="solid" id="recordPosition">Record judgment</button><p class="warn" role="alert" id="positionError"></p>`);
 for(const b of $('modal').querySelectorAll('[data-source]'))b.onclick=()=>{$('dialog').close();inspect(items.find(r=>r.id===b.dataset.source))};
 $('recordPosition').onclick=()=>{
  const position=$('position').value,reason=$('reasoning').value.trim(),has=f=>read.some(r=>reviewed(r).finding===f&&entry(r).decision!=='Exclude');
  let error='';
  if(!reason||missing.length)error='Explain your judgment and all exclusions first.';
  else if(position==='Reject as stated'&&!has('Contradicts'))error='Identify a matching counterexample first.';
  else if(position==='Retain provisionally'&&(!has('Supports')||has('Contradicts')||!coverage(data)[1].distinct||data.sources.some(s=>s.error)||!read.some(r=>entry(r).decision!=='Exclude'&&reviewed(r).original&&reviewed(r).scopeMatch==='Match'&&reviewed(r).finding!=='Outside scope'&&!flag(r)&&r.traces.some(t=>t.route==='Challenge'))))error='Retention requires support, a matching original from the challenge search, successful catalog requests and no unresolved included contradictions.';
  else if(position==='Narrow the claim'&&!has('Contradicts')&&!has('Qualifies'))error='Record a qualification or counterexample first.';
  if(error){$('positionError').textContent=error;return}
  retireConclusion();p.conclusion={position,reason,at:new Date().toISOString(),readings:read.map(r=>r.revision)};
  save();$('dialog').close();showSummary()
 }
}
