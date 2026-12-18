'use strict';
const $=id=>document.getElementById(id);
const el=(name,value,cls)=>{const a=document.createElement(name);a.textContent=value;if(cls)a.className=cls;return a};
const link=(text,href)=>{const a=el('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a};
const stages=[5000,500,100,30,10],fmt=n=>n.toLocaleString('en');
const notes=['Initial pool from word matches and independent passage embeddings.','Combined the strongest rankings and kept early keyword matches.','Checked title overlap and selected papers for passage review.','Reranked by passage fit where text was available.','Ten starting points. Inspect a wider cut for evidence these ten may miss.'];
let worker,rows=[],stage=4,limit=10;
function render(){
 for(const [i,b] of [...$('cuts').children].entries())b.setAttribute('aria-pressed',String(i===stage));
 $('stageNote').textContent=notes[stage];
 const needle=$('filter').value.toLowerCase().trim();
 const items=rows.filter(r=>r.steps[stage]&&(!$('lost').checked||!r.steps[4])&&(!needle||(r.doc[0]+' '+r.doc[1]).toLowerCase().includes(needle))).sort((a,b)=>a.steps[stage]-b.steps[stage]);
 $('matches').textContent=fmt(items.length)+' papers · showing '+Math.min(items.length,limit);
 const box=$('list');box.replaceChildren();
 for(const r of items.slice(0,limit)){
  const [title,key,year,field]=r.doc;
  const href=field?'https://doi.org/'+key:'https://api.semanticscholar.org/CorpusID:'+key;
  const card=el('article',''),h=el('h2','');h.append(link(title,href));
  const status=r.steps[4]?'Final #'+r.steps[4]:'Last seen in '+fmt(stages[r.steps.findLastIndex(Boolean)]);
  card.append(el('div',['#'+r.steps[stage],field?'OpenAlex':'SciFact',year,stage===4?'From #'+fmt(r.steps[0]):status].filter(Boolean).join(' · '),'meta'),h);
  if(r.text){
   card.append(el('blockquote',r.text));
   const p=el('p','Abstract segment '+r.at+' · ','note');
   p.append(link('Original',href),' · ',link('CC BY','https://creativecommons.org/licenses/by/4.0/'),' reported by OpenAlex. Spacing normalized.');card.append(p);
   if(r.check.zero)card.append(el('p','Check for a null result. A reported lack of significance can be inconclusive.','note'));
   else if(r.check.lead)card.append(el('p','Check this comparison. The wording may point in a different direction. Verify the study groups and outcome.','cue'))
  }else card.append(el('p',r.steps[2]?'No text preview available. Inspect the original before interpreting the result.':'Indexed match only. This paper did not reach passage review.','note'));
  const detail=el('details','');detail.append(el('summary','Trace this paper'));
  const trace=el('p','','trace');
  for(const [i,rank] of r.steps.entries())trace.append(el('span',fmt(stages[i])+' · '+(rank?'#'+fmt(rank):'out')));
  detail.append(trace);
  for(const [label,k] of [['Claim terms','claim'],['Claim meaning','meaning'],['Question terms','question'],['Question meaning','context']]){
   if(r.positions[k])detail.append(el('p',label+' · #'+fmt(r.positions[k])))
  }
  detail.append(el('p',(field?'DOI · ':'Corpus ID · ')+key));card.append(detail);box.append(card)
 }
 $('more').hidden=limit>=items.length
}
function change(i){
 stage=i;limit=10;if(i===4)$('lost').checked=false;
 $('lost').disabled=i===4;render()
}
for(const [i,n] of stages.entries()){
 const b=el('button',fmt(n));b.onclick=()=>change(i);$('cuts').append(b)
}
$('lost').onchange=$('filter').oninput=()=>{limit=10;render()};
$('more').onclick=()=>{limit+=20;render()};
$('sample').onclick=()=>{$('claim').value='Sleep improves memory.';$('question').value='Does sleep improve memory recall in older adults?';$('search').requestSubmit()};
$('search').onsubmit=e=>{
 e.preventDefault();const claim=$('claim').value.trim(),question=$('question').value.trim();if(!claim)return;
 $('results').hidden=true;$('status').textContent='Loading the local index…';
 const busy=x=>{for(const t of $('search').elements)t.disabled=x};
 busy(true);
 const fail=()=>{clearTimeout(timer);worker?.terminate();worker=null;busy(false);$('status').textContent='The local search could not finish. Check the connection or try again.'};
 const timer=setTimeout(fail,180000);
 try{
  worker??=new Worker('engine/deep-worker.js');worker.onerror=fail;
  worker.onmessage=({data})=>{
   if(data.progress){$('status').textContent=data.progress;return}
   if(data.error){fail();return}
   clearTimeout(timer);busy(false);
   if(data.empty){$('status').textContent='No matching terms. Try a more specific claim.';return}
   rows=data.rows;$('results').hidden=false;$('filter').value='';
   $('coverage').textContent='Of the 100 papers selected for closer review, '+data.read+' had available abstract text. Others kept their index-based scores. Only 30,455 of 105,183 records have public text previews.';
   $('status').textContent='Inspect any cut from the same search.';change(4)
  };
  worker.postMessage({claim,question})
 }catch{fail()}
};
const start=new URLSearchParams(location.hash.slice(1));
$('claim').value=(start.get('q')||'').slice(0,440);
$('question').value=(start.get('question')||'').slice(0,440);
if($('claim').value)$('search').requestSubmit();
