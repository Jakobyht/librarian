'use strict';
const $=id=>document.getElementById(id);
const pct=(x,n=1)=>(100*x/n).toFixed(1)+'%';
const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const position=c=>c.challenge.slice(0,10).findIndex(x=>c.gold.includes(x))+1;
function render({stats:s,cases},g){
 const a=s.against,b=s.support;
 $('summary').innerHTML=[[a.ten+' / '+a.count,'Opposing paper found'],[b.ten+' / '+b.count,'Supporting paper found'],[a.count-a.combined,'Opposing targets missed by both']].map(([value,label])=>`<div><strong>${value}</strong><span>${label}</span></div>`).join('');
 $('paired').textContent=`Research only found ${pct(a.ten,a.count)} of opposing targets and ${pct(b.ten,b.count)} of supporting targets. For ${s.pairs} papers labeled on both sides under different wording, ${s.both} appeared in the top ten for every associated claim.`;
 const groups=[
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
  const links=[['Run research search','./#research='+encodeURIComponent(c.claim)],['Run countercheck','./#counter='+encodeURIComponent(c.claim)],...c.gold.map(id=>['Labeled paper '+id,'https://api.semanticscholar.org/CorpusID:'+id])];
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
 $('comparison').textContent=`Combining both top-ten lists found ${a.combined} of ${a.count} opposing targets. Forcing a challenge into every third position with stricter filters found ${a.reserved}. We chose the separate searches after looking at these results. A fresh test set is needed to confirm the improvement.`;
 $('ranking').innerHTML=table(['Method','Opposing / '+a.count,'Supporting / '+b.count],[['Word ranking','baseline'],['Stricter mixed ranking','reserved'],['Research only','ten'],['Clues alone','cues'],['Find counterevidence','challengeHits'],['Either search','combined']].map(([name,key])=>[name,a[key],b[key]]));
 const t=g.stats,x=t.shown;
 $('graded').innerHTML=table(['Method','nDCG@10','Fully relevant','Irrelevant'],[['Word ranking',t.lexical],['Stricter mixed ranking',t.reserved],['Research only',x]].map(([name,v])=>[name,v.ndcg.toFixed(3),v.full,v.irrelevant]));
 $('errors').textContent=`Among ${x.returned} results, ${x.full} were fully relevant, ${x.partial} partially relevant, ${x.irrelevant} irrelevant and ${x.unjudged} unjudged. Of the ${x.judged} judged results, ${pct(x.irrelevant,x.judged)} were irrelevant. The first paper was fully relevant on ${x.firstFull} of 50 questions.`;
 $('fit').textContent=`We fitted estimates on ${s.calibrationRows} training claims after removing repeated statements and shared cited papers. On ${s.rated} evaluation claims with evidence, the first paper matched a labeled target ${s.overall.first} times. The three groups below compare predicted and observed results.`;
 $('bins').innerHTML=table(['Estimate band','Mean estimate','Observed','Hits'],s.buckets.map((v,i)=>[['Below 40%','40% to under 75%','75% and above'][i],pct(v.predicted),pct(v.correct,v.n),v.correct+' / '+v.n]));
 $('negative').textContent=`Stress test · We removed the labeled papers from the candidates. Search still returned something for ${s.absentAny} of ${s.controls} claims and scored ${s.absentHigh} at 75% or higher. Among the ${s.unresolved} claims without evidence labels, ${s.unresolvedHigh} also scored at least 75%. Other papers could be valid. Treat high scores as retrieval clues only.`;
}
Promise.all(['scientific','graded'].map(n=>fetch('benchmark/'+n+'.json',{credentials:'omit'}).then(r=>r.json()))).then(args=>render(...args)).catch(()=>{$('summary').textContent='Could not load benchmark results. Please reload.'});
