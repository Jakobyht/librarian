'use strict';
const $=id=>document.getElementById(id);
const names=['Keywords (BM25)','Embeddings','Combined','Combined with filters'];
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let cases=new Map(),sequence=0;
async function compare(q){
 if(!q)return;
 $('q').value=q;
 const turn=++sequence,target=cases.get(q);
 $('status').textContent='Loading the local model and index…';
 $('output').replaceChildren();
 try{
  const {words,vector,hybrid,main,coordinates}=await localLookup(q,true);
  if(turn!==sequence)return;
  $('status').textContent=target?'Expected article · '+target:'Your question has no assigned benchmark target.';
  const lists=[words,vector,hybrid,main].map(({results},i)=>{
   const rank=results.findIndex(r=>r.doc.title===target&&!r.doc.doi)+1;
   return `<div><h3>${names[i]}</h3>${target?`<small>Target · ${rank?'rank '+rank:'outside returned results'}</small>`:''}
    <ol>${results.slice(0,5).map(({doc:d,bm25,cos})=>{
     const href=d.doi?'https://doi.org/'+d.doi:'https://en.wikipedia.org/wiki/'+encodeURIComponent(d.title.replaceAll(' ','_'));
     return `<li><a class="${d.title===target&&!d.doi?'match':''}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(d.title)}</a>
     <small>${d.doi?'Paper title':'Wikipedia'} · BM25 ${bm25.toFixed(2)} · cosine ${cos.toFixed(3)}</small></li>`
    }).join('')}</ol>${results.length?'':'No results.'}</div>`
  });
  $('output').innerHTML=`<details open><summary>Inside the embedding</summary>
   <p>We split your text into pieces. Each has a learned vector of 128 numbers.</p>
   <code>${esc(main.trace.pieces.join(' · ')||'No recognized pieces')}</code>
   <p>We add those vectors and scale the result to length one. Here are the first eight coordinates of your question.</p>
   <code>[${coordinates.map(x=>x.toFixed(3)).join(', ')}, …]</code>
   <p>Multiply corresponding coordinates of the question and a document, then add all 128 products. A cosine close to 1 means similar directions. A claim and its opposite can be close. The model also loses word order.</p></details>
   <div class="grid">${lists.join('')}</div>`
 }catch{if(turn===sequence)$('status').textContent='Library unavailable. Please retry.'}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();compare($('q').value.trim())};
fetch('benchmark/results.json',{credentials:'omit'}).then(r=>r.json()).then(({scores,records,count,gain,loss})=>{
 cases=new Map(records.map(([q,t])=>[q,t]));
 const percent=n=>(100*n/count).toFixed(1)+'%';
 $('metrics').innerHTML=scores.map((s,i)=>`<tr><td>${names[i]}</td><td>${percent(s.first)}</td><td>${percent(s.five)}</td><td>${s.mrr10.toFixed(3)}</td></tr>`).join('');
 $('delta').textContent=`Adding embeddings moved ${gain} expected articles into the top five and pushed ${loss} out. Filtering weak matches then reduced the top-five count by ${scores[2].five-scores[3].five} overall.`;
 for(const [label,title] of [['Embeddings help','Taxonomy (biology)'],['Keywords win','Robbie Coltrane'],['Filter misses','Lincoln (film)']]){
  const button=document.createElement('button');
  button.textContent=label;button.onclick=()=>compare(records.find(r=>r[1]===title)[0]);
  $('cases').append(button)
 }
 if(location.hash==='#credits')return;
 if(location.hash.startsWith('#q=')){
  compare(decodeURIComponent(location.hash.slice(3)).slice(0,220));$('compare').scrollIntoView()
 }else $('cases').firstChild.click()
}).catch(()=>{$('status').textContent='Benchmark data unavailable.'});
