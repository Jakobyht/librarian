'use strict';
const $=id=>document.getElementById(id);
const fields=['population','intervention','comparison','outcome'];
let worker,query,base=[],rows=[],limit=10,form;
function el(tag,text,cls){
 const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;
 return node
}
function link(text,url){
 const a=el('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a
}
function busy(value){
 for(const e of [...$('search').elements,$('rerank'),$('restore'),$('weights')])e.disabled=value
}
function show(){
 const list=$('list');list.replaceChildren();
 let last=false;
 for(const [i,r] of rows.slice(0,limit).entries()){
  if(i===0&&r.medical)list.append(el('h3','MedCPT · Reviewed passages'));
  if(!r.medical&&last)list.append(el('h3','Other papers in search order'));
  last=!!r.medical;
  const [title,key,year,field]=r.doc;
  const url=field?'https://doi.org/'+key:'https://api.semanticscholar.org/CorpusID:'+key;
  const card=el('article'),heading=el('h2');
  card.append(el('div',[i+1,field?'OpenAlex':'SciFact',year||'',r.fallback?'Earlier research lead':'Abstract segment '+r.at,r.asked?'Original question':'',r.medical?'Previously #'+r.position:''].filter(Boolean).join(' · '),'meta'));
  heading.append(link(title,url));card.append(heading);
  if(r.text){
   const b=el('blockquote');
   for(const chunk of r.text.split(/([\p{L}\p{M}\p{N}]+)/u)){
    const word=Segments.words(chunk)[0];
    b.append(r.hit.includes(word)?el('mark',chunk):document.createTextNode(chunk))
   }
   card.append(b);
   const detail=el('details');detail.append(el('summary','Surrounding text and attribution'));
   for(const [name,value] of [['Before',r.before],['After',r.after]])if(value)detail.append(el('p',name+' · '+value));
   const credit=el('p','Excerpt from ');credit.append(link(title,url),' · ',link('CC BY','https://creativecommons.org/licenses/by/4.0/'),' as reported by OpenAlex. Spacing normalized and matches highlighted.');detail.append(credit);card.append(detail)
  }else card.append(el('p',r.hit.length?'Index terms in this segment · '+r.hit.join(', '):'No excerpt available.','note'),el('p','Open the original to inspect the text. No wording has been reconstructed.','note'));
  if(r.fallback)card.append(el('p','No ranked passage in the first 5,000. The last available segment is used for context.','note'));
  const check=fields.map((f,j)=>form[j]?f+((r.flags&(1<<j))?' · term found':' · unconfirmed'):'').filter(Boolean);
  if(check.length&&!r.asked)card.append(el('p',check.join('  /  '),'note'));
  list.append(card)
 }
 $('more').hidden=rows.length<=limit
}
function call(message){
 if(!worker)worker=new Worker('engine/pass-worker.js');
 busy(true);
 const medical=message.mode==='medical',status=medical?$('modelStatus'):$('status');
 const stop=()=>{clearTimeout(timer);busy(false)};
 const fail=()=>{stop();worker?.terminate();worker=null;status.textContent='Search could not finish. Check your connection and retry.'};
 const timer=setTimeout(fail,180000);
 worker.onerror=fail;
 worker.onmessage=({data})=>{
  stop();
  if(data.error){status.textContent=data.error;return}
  if(medical){
   const scores=data.scores;
   const picks=base.filter(r=>r.text).slice(0,12).map((r,i)=>({...r,medical:true,score:scores[i]})).sort((a,b)=>b.score-a.score);
   rows=picks.concat(base.filter(r=>!picks.some(x=>x.id===r.id)));
   status.textContent='Compared '+scores.length+' complete segments. This order reflects relevance only.';
   $('restore').hidden=false;limit=Math.max(12,limit)
  }else{
   base=data.rows.map((r,i)=>({...r,position:i+1}));rows=base;limit=10;
   $('results').hidden=!rows.length;$('restore').hidden=true;$('modelStatus').textContent='';
   status.textContent=rows.length?rows.length+' leads for “'+query+'” · '+rows.filter(r=>r.text).length+' with previews':'No passages found. Try fewer terms or remove the preview filter.';
   $('method').textContent=data.total.toLocaleString('en')+' indexed segments. '+data.matched.toLocaleString('en')+' papers matched at least one search term in their abstract. '+(message.mode==='mixed'?'Up to 15 earlier leads come first. We fill the rest of the original candidate budget with distinct passage matches.':'We show up to 50 papers, ordered by the strongest segment, adjacent terms, title and abstract coverage.')+(message.question?' We alternated these leads with distinct matches for “'+message.question+'”.':'')+(message.onlyOpen?' Preview filtering is applied after retrieval.':'')
  }
  show()
 };
 worker.postMessage(message)
}
$('search').onsubmit=e=>{
 e.preventDefault();query=$('claim').value.trim();if(!query)return;
 form=fields.map(k=>$(k).value.trim());$('results').hidden=true;$('starters').hidden=true;
 $('status').textContent='Searching the local passage index…';
 const question=$('question').value.trim();
 call({mode:question||$('mixed').checked?'mixed':'passage',q:query,question,fields:form,onlyOpen:$('open').checked})
};
$('more').onclick=()=>{limit+=10;show()};
$('restore').onclick=()=>{rows=base;show();$('modelStatus').textContent='Original order restored.';$('restore').hidden=true};
$('rerank').onclick=()=>{
 const texts=base.filter(r=>r.text).slice(0,12).map(r=>r.text);
 const selected=Array.from($('weights').files),files=selected.length?['.onnx','.json'].map(s=>selected.find(x=>x.name.endsWith(s))):null;
 if(files?.some(f=>!f)){$('modelStatus').textContent='Choose both model_quantized.onnx and tokenizer.json.';return}
 if(!texts.length){$('modelStatus').textContent='No text previews in these results.';return}
 $('modelStatus').textContent='Loading verified weights and comparing passages locally…';call({mode:'medical',q:query,files,texts})
};
for(const b of $('starters').querySelectorAll('button'))b.onclick=()=>{$('claim').value=b.textContent;$('search').requestSubmit()};
$('question').oninput=()=>{if($('question').value.trim())$('mixed').checked=true};
const initial=new URLSearchParams(location.hash.slice(1)).get('q');
if(initial){$('claim').value=initial.slice(0,550);$('search').requestSubmit()}
