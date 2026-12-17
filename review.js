'use strict';
const $=id=>document.getElementById(id);
let plan,rows;
function show(){
 const current=rows.find(x=>!x.judgment);
 if(!current)return finish();
 $('status').textContent='Source '+(rows.indexOf(current)+1)+' of '+rows.length+' · ranks hidden';
 $('task').innerHTML=`<article><h2 id="paper"></h2><a id="origin" target="_blank" rel="noopener noreferrer">Read original ↗</a></article>
 <form id="rate">
 <label for="direction">Direction relative to your claim</label>
 <select id="direction" required><option value="">Choose</option><option>Supports</option><option>Contradicts</option><option>Mixed or inconclusive</option><option>Outside scope</option><option>Unable to assess</option></select>
 <label for="grade">Strength for this question, regardless of direction</label>
 <select id="grade" required><option value="">Choose</option><option value="0">0 · Outside scope</option><option value="1">1 · Indirect or serious limitations</option><option value="2">2 · Direct evidence with material uncertainty</option><option value="3">3 · Direct, precise and low risk of bias</option><option value="-1">Unable to assess</option></select>
 <label for="basis">Evidence location, comparison, study design, precision and risk of bias</label>
 <textarea id="basis" rows="3" required maxlength="1500"></textarea>
 <label><input type="checkbox" id="read"> I checked the original</label>
 <p>Use the same criteria on both sides. A nonsignificant effect can be inconclusive. Record inaccessible papers as unable to assess.</p>
 <button type="submit">Save and continue</button><span id="warning" role="alert"></span></form>`;
 $('paper').textContent=current.title;$('origin').href=current.url;
 $('rate').onsubmit=e=>{
  e.preventDefault();
  const grade=Number($('grade').value),direction=$('direction').value,basis=$('basis').value.trim();
  if(!basis||grade>=0&&!$('read').checked||(grade===0)!==(direction==='Outside scope')||(grade===-1)!==(direction==='Unable to assess')){
   $('warning').textContent='Check the original and provide a consistent rating and reason.';return
  }
  current.judgment={grade,direction,basis,read:$('read').checked};show()
 };
 $('status').scrollIntoView()
}
function finish(){
 $('task').replaceChildren();$('status').textContent='Ranks revealed · '+rows.length+' sources';
 const judged=rows.filter(x=>x.judgment.grade>=0);
 const against=judged.filter(x=>x.judgment.grade>=2&&x.judgment.direction==='Contradicts');
 const dcg=arr=>arr.slice(0,5).reduce((sum,x,i)=>sum+x.judgment.grade/Math.log2(i+2),0);
 const ideal=dcg(judged.slice().sort((a,b)=>b.judgment.grade-a.judgment.grade));
 $('report').innerHTML='<h2>Your ranking test</h2>';
 const summary={};
 for(const [key,name] of [['normal','Research'],['challenge','Counterevidence']]){
  const list=rows.filter(x=>x[key]).sort((a,b)=>a[key]-b[key]);
  const score=ideal&&judged.length===rows.length?(dcg(list)/ideal).toFixed(3):null;
  const count=against.filter(x=>x[key]).length;
  summary[key]={ndcg5:score,strongOpposingFound:count,knownStrongOpposing:against.length};
  const p=document.createElement('p');p.textContent=name+' · '+(score?'Quality nDCG@5 '+score:'Quality score unavailable')+' · '+(against.length?count+' of '+against.length+' direct opposing papers found':'No direct opposing papers identified in this pool');
  $('report').append(p)
 }
 const note=document.createElement('p');
 note.textContent='A score of 1 means the five strongest grades in this pool appeared in ideal order. We withhold scores for incomplete or all-zero judgments. Have another reviewer work independently before drawing conclusions.';
 $('report').append(note);
 for(const x of rows){
  const p=document.createElement('p');
  p.textContent=x.title+' · '+x.judgment.direction+' · Research '+(x.normal||'outside five')+' · Challenge '+(x.challenge||'outside five');
  $('report').append(p)
 }
 const b=document.createElement('button');b.textContent='Download review and scores';
 b.onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({plan,summary,rows},null,2)],{type:'application/json'}));
  a.download='evidence-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 };$('report').append(b);$('status').scrollIntoView()
}
$('protocol').onsubmit=async e=>{
 e.preventDefault();
 const claim=$('claim').value.trim(),criterion=$('criterion').value.trim();
 const seeds=$('seeds').value.toLowerCase().split(/\s+/).filter(Boolean).map(x=>x.replace(/^https?:\/\/doi\.org\//,''));
 if(!claim||!criterion||claim===criterion||seeds.some(x=>!/^10\.\d{4,9}\/\S+$/.test(x))){$('status').textContent='Check the claim, criterion and DOI format.';return}
 plan={claim,criterion,seeds,time:new Date().toISOString()};
 const controls=[...$('protocol').elements];
 controls.forEach(x=>x.disabled=true);$('status').textContent='Searching local research records…';
 try{
  const pool=new Map();
  for(const [key,counter] of [['normal',false],['challenge',true]]){
   const {main}=await researchLookup(claim,counter);
   main.results.slice(0,5).forEach(({doc:[title,id]},i)=>{
    const url=typeof id==='string'?'https://doi.org/'+id:'https://api.semanticscholar.org/CorpusID:'+id;
    pool.set(url,{...pool.get(url),url,title,[key]:i+1})
   })
  }
  for(const doi of seeds){
   const url='https://doi.org/'+doi;
   if(!pool.has(url))pool.set(url,{title:doi,url})
  }
  rows=[...pool.values()];
  if(!rows.length)throw Error('Empty');
  for(let i=rows.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]]
  }
  show()
 }catch(err){
  controls.forEach(x=>x.disabled=false);$('status').textContent=err.message==='Empty'?'No candidates. Include known papers or revise the question.':'Index unavailable. Please retry.'
 }
};
