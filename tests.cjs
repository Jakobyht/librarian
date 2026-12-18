const {test}=require('node:test');
const assert=require('node:assert/strict');
const {rate,combine,tokens,decodeRow,rankRecords}=require('./catalog.js');
const row={title:'Sleep and memory',category:'Academic',doi:'10.1/test',date:'2022',issuer:'Journal',text:'Learning and sleep',kind:'article',url:'https://doi.org/10.1/test'};
test('topic fit is distinct from source confidence',()=>{
 const m=rate(row,'sleep memory');
 assert.equal(m.confidence,'High');assert.equal(m.sourceConfidence,'Moderate');
 assert.equal(rate(row,'urban planning').confidence,'Low')
});
test('lack of material and preprint flags lower the ranking',()=>{
 const a=rate(row,'sleep'),b=rate({...row,text:''},'sleep'),c=rate({...row,kind:'preprint'},'sleep');
 assert.equal(b.sourceConfidence,'Unknown');assert.equal(c.sourceConfidence,'Limited');
 assert(a.score>b.score&&a.score>c.score)
});
test('keep negation and numbers',()=>assert.deepEqual(tokens('Does X not affect 12 people?'),['x','not','affect','12','people']));
test('both routes preserved and withdrawal wins',async()=>{
 const rows=await combine([{s:{route:'Topic'},rows:[row]},{s:{route:'Challenge'},rows:[{...row,retracted:true}]}]);
 assert.equal(rows.length,1);assert.equal(rows[0].traces.length,2);
 assert.equal(rate(rows[0],'sleep').score,-1)
});
test('the query that found a paper does not classify its findings',()=>{
 const [r]=rankRecords({plan:{},query:'sleep',counter:'memory',items:[{...row,traces:[{route:'Challenge',rank:1}]}]});
 assert.equal(r.match.terms,'memory');assert.equal(r.finding,undefined)
});
test('ignore malformed government links',()=>assert.equal(decodeRow('GOV.UK',{link:'data:abc'}),undefined));
const engine=require('./engine/search.js');
const index=require('./engine/index.json');
const {eligibleRecords}=require('./catalog');
test('the government badge cannot admit a record with one ambiguous match',()=>{
 for(const title of ['UK border control','How to use out-of-court resolutions']){
  const text=title.startsWith('UK')?'Border Force guidance':'The gravity of an offence';
  assert.equal(eligibleRecords({query:'Gravity Force',items:[{...row,title,text,category:'Government',traces:[]}]}).items.length,0);
 }
});
test('all three reported queries retrieve both original explanations',()=>{
 for(const q of ['Gravity Force','is gravity force','is gravity a force?']){
  const local=engine.lookup(index,q);
  assert.deepEqual(local.trace.query,['gravity','force']);
  assert(local.trace.visited<index.docs.length);
  assert(local.rows.some(r=>r.title==='What Is Gravity?'));
  assert(local.rows.some(r=>r.url.endsWith('#gravitational-force')));
 }
});
test('same algorithm handles other science questions and empty results',()=>{
 for(const q of ['Why is the sky blue?','What is a black hole?','What causes the seasons?']){
  assert.equal(engine.lookup(index,q).rows[0].title.toLowerCase(),q.toLowerCase())
 }
 for(const q of ['is the','unknownzzxyz','constructor __proto__'])assert.equal(engine.lookup(index,q).rows.length,0)
});
test('BM25 uses frequency, rarity, and length',()=>{
 const docs=['rare rare common','rare common other','common other common'].map((s,i)=>({url:'https://example.org/'+i,paragraphs:[s],title:'Common'}));
 const x=engine.lookup(engine.build(docs,'test'),'rare common');
 assert(x.trace.lists[0].weight>x.trace.lists[1].weight);assert.equal(x.rows[0].indexed.id,0);
 assert.equal(x.rows.length,2)
});
test('counterevidence remains eligible via its own query',()=>{
 const sample={...row,title:'Surface cooling',text:'Surface cooling',traces:[{route:'Challenge',rank:1}]};
 assert.equal(rankRecords({query:'urban warming',counter:'surface cooling',items:[sample]}).length,1)
});
test('the trace distinguishes intersection, eligibility and duplicate sections',()=>{
 const x=engine.lookup(index,'Is gravity a force?');
 assert.equal(x.trace.allTerms,x.trace.lists.reduce((n,r)=>n+r.count,0)-x.trace.visited);
 assert(x.trace.eligible<=x.trace.allTerms);
 assert.equal(new Set(x.rows.map(r=>r.url.split('#')[0])).size,x.rows.length)
})
const {libraryRow}=require('./catalog.js');
const library=require('./engine/vectors.cjs')();
test('the local library contains distinct identifiers from all 26 fields',()=>{
 const papers=library.docs.filter(d=>d.doi);
 assert.equal(new Set(papers.map(d=>d.field)).size,26);
 assert.equal(new Set(papers.map(d=>d.doi)).size,5199);
 assert.equal(new Set(library.docs.filter(d=>d.pid).map(d=>d.title)).size,5457);
 assert.equal(library.docs.length,10656);
});
test('embedding has unit length and the model loses word order',()=>{
 const a=library.model.embed('earth orbits sun'),b=library.model.embed('sun orbits earth');
 assert.equal(a.length,128);assert(Math.abs(Math.hypot(...a)-1)<1e-5);
 assert(a.every((v,i)=>Math.abs(v-b[i])<1e-6));
 assert.deepEqual(library.model.tokens('Is gravity a force?'),['is','gravity','a','force','?']);
});
test('empty questions and implausible terms do not get padded with nearest neighbors',()=>{
 for(const q of ['','is the','wqwerty unknown','xyzabc12344423'])assert.equal(library.search(q).results.length,0);
});
test('NASA explanations stay ahead of reference passages, which carry a limitation',async()=>{
 const query='Is gravity a force?',science=engine.lookup(index,query).rows;
 const rows=library.search(query).results.map(r=>libraryRow(query,{...r,doc:library.docs[r.id]}));
 const items=await combine([{s:{route:'Topic',provider:'Science index'},rows:science},{s:{route:'Topic',provider:'Local library'},rows}]);
 const ranked=rankRecords(eligibleRecords({query,items}));
 assert.deepEqual(ranked.slice(0,2).map(x=>x.title),science.slice(0,2).map(x=>x.title));
 const ref=ranked.find(r=>r.title==='Free fall');
 assert.equal(ref.match.sourceConfidence,'Limited');
 assert.match(ref.match.limits[0],/archive/i);
 assert(!ranked.some(r=>/border|weapons|out.of.court/i.test(r.title)))
});
test('local challenge matches keep independent scores when duplicated',async()=>{
 const doc={title:'Shared entry',pid:'1',text:'background'};
 const batches=['Topic','Challenge'].map((route,i)=>({s:{provider:'Local library',route},rows:[
  libraryRow(i?'opposing':'proposed',{doc,id:1,score:i+1,cos:.8,bm25:4})
 ]}));
 const items=await combine(batches);
 assert.equal(items.length,1);assert.equal(items[0].local.length,2);
 const [x]=rankRecords({query:'proposed',counter:'opposing',items});
 assert.equal(x.match.terms,'opposing');
 assert.equal(x.match.local.score,2)
});
test('a temporary library download error retries just that file once',async()=>{
 const requests=[];
 const scope={importScripts(){},self:{},setTimeout:f=>f(),fetch:async(file,opts)=>{
  requests.push([file,opts.cache,opts.credentials]);
  return {ok:requests.length>1,json:async()=>['ready']}
 }};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/engine/worker.js','utf8'),scope);
 assert.deepEqual(await scope.asset('vocab.json'),['ready']);
 assert.deepEqual(requests,[['vocab.json','default','omit'],['vocab.json','reload','omit']]);
 let failures=0;
 scope.fetch=async()=>{failures++;throw Error('offline')};
 await assert.rejects(scope.asset('papers.json'),/papers.json/);
 assert.equal(failures,2)
});
const {researchRow}=require('./catalog.js');
const academic=require('./engine/open.cjs')(),calibration=require('./engine/calibration.json');
const scientific=require('./benchmark/scientific.json'),graded=require('./benchmark/graded.json');
test('the research index has 100,000 distinct DOIs and 5,183 SciFact IDs',()=>{
 const oa=academic.docs.filter(d=>d[3]);
 assert.equal(oa.length,100000);assert.equal(new Set(oa.map(d=>d[1])).size,oa.length);
 assert.equal(new Set(oa.map(d=>d[3])).size,26);
 assert.equal(new Set(academic.docs.filter(d=>!d[3]).map(d=>d[1])).size,5183);
 assert(oa.every(d=>/^10\.\d+\//.test(d[1])));
});
test('neutral topics preserve both directions and the alternate language changes',()=>{
 const reformulate=require('./engine/evidence.js').reformulate;
 const a=reformulate('exercise increases blood pressure'),b=reformulate('exercise decreases blood pressure');
 assert.deepEqual(a.anchors,b.anchors);
 assert(a.opposite.includes('decrease')&&b.opposite.includes('increase'));
 assert.equal(reformulate('exercise does not increase blood pressure').negated,true)
});
test('the academic UI returns the same IDs in the evaluated order and assigns no stance',async()=>{
 for(const item of [scientific.cases.find(x=>x.id===513),scientific.cases.find(x=>x.label==='SUPPORT')]){
  const query=item.claim,raw=academic.search(query,{calibration});
  for(const challenge of [false,true]){
   const rows=(challenge?raw.counter:raw.results).map((r,i)=>researchRow(query,{...r,p:!challenge&&!i?raw.p:null,doc:academic.docs[r.id]},i,challenge));
   const items=await combine([{s:{route:challenge?'Countercheck':'Topic',provider:'Research index'},rows}]);
   const ranked=rankRecords(eligibleRecords({query,items}));
   const ids=ranked.map(x=>x.doi||Number(x.url.split(':').at(-1)));
   assert.deepEqual(ids.slice(0,10),challenge?item.challenge.slice(0,10):item.results);
   assert(ranked.every(x=>!x.finding&&!x.assessment));
   assert(ranked.every(x=>x.match.confidence==="Unrated"));
   assert(ranked.filter(x=>x.match.research.p!==null).length<=1)
  }
 }
});
test('hidden targets stay outside both lists, blank queries produce no leads',()=>{
 const c=scientific.cases.find(x=>x.label==='CONTRADICT'&&x.rank===1);
 const result=academic.search(c.claim,{exclude:new Set(c.gold)});
 assert(!result.results.concat(result.counter).some(x=>c.gold.includes(academic.docs[x.id][1])));
 for(const q of ['','is the','wqwerty unknown'])assert.equal(academic.search(q).results.length,0)
});
test('judged errors stay separate from unjudged papers and unresolved claims',()=>{
 const st=scientific.stats,t=graded.stats.shown;
 assert.equal(st.against.count+st.support.count+st.unresolved,300);
 assert.equal(t.judged+t.unjudged,t.returned);assert.equal(t.full+t.partial+t.irrelevant,t.judged);
 assert.equal(st.buckets.reduce((n,x)=>n+x.n,0),st.rated);
 assert.equal(st.buckets.reduce((n,x)=>n+x.correct,0),st.overall.first)
});
test('the 18 original misses have reproducible causes and ten recoveries',()=>{
 const rows=require('./benchmark/misses.json');
 assert.equal(new Set(rows.map(r=>r.id)).size,18);
 const filtered=rows.filter(r=>!r.rank);
 assert.equal(filtered.length,9);
 assert(filtered.every(r=>r.targets.length&&r.targets.every(t=>t.hits<t.min)));
 assert(rows.filter(r=>r.rank).every(r=>r.rank>10&&r.rank<=87));
 assert.equal(rows.filter(r=>r.research||r.counter).length,10);
 for(const r of rows){
  const c=scientific.cases.find(x=>x.id===r.id),out=academic.search(c.claim);
  const position=list=>1+list.slice(0,10).findIndex(x=>c.gold.includes(academic.docs[x.id][1]));
  assert.deepEqual([position(out.results),position(out.counter)],[r.research,r.counter])
 }
});
test('alternate candidates expose spelling, symbol and identifier expansions',()=>{
 const expansions=id=>academic.search(scientific.cases.find(c=>c.id===id).claim).trace.expanded;
 assert(expansions(598).some(x=>x.others.includes('programme')));
 assert(expansions(1382).some(x=>x.others.includes('pkcζ')));
 assert(expansions(1088).some(x=>x.joined&&x.word==='bcl2'))
});
test('held-out tallies include missing targets and use distinct top-ten budgets',()=>{
 for(const mode of ['live','open','health']){
  const report=require('./benchmark/heldout-'+mode+'.json');
  for(const [direction,group] of [['Refutes',report.against],['Supports',report.support]]){
   const rows=report.cases.filter(r=>r.direction===direction);
   assert.equal(new Set(rows.map(r=>r.id)).size,group.n);
   assert.equal(rows.filter(r=>r.present).length,group.covered);
   for(const r of rows)for(const rank of [...r.old,...r.revised])assert(Number.isInteger(rank)&&rank>=0&&rank<=(r.present?10:0));
   for(const [i,name] of ['research','counter','either'].entries()){
    const s=group[name],hit=r=>i===2?r.some(Boolean):!!r[i];
    assert.equal(rows.filter(r=>hit(r.old)).length,s.before);
    assert.equal(rows.filter(r=>hit(r.revised)).length,s.after);
    assert.equal(rows.filter(r=>hit(r.revised)&&!hit(r.old)).length,s.gained);
    assert.equal(s.after-s.before,s.gained-s.lost)
   }
  }
 }
});
test('the full vector scan can surface a paper outside every supplied keyword list',async()=>{
 const api=await require('./engine/discovery.cjs')(),claim=scientific.cases.find(c=>c.id===183);
 const data=await api.candidates(claim.claim),output=require('./engine/discovery.js').rank(data,claim.claim);
 const target=output.counter[7];
 assert.equal(output.trace.scanned,105183);
 assert(target.neural.independent&&target.neural.dense===2);
 assert(claim.gold.includes(api.docs[target.id][1]));
 assert(!data.base.results.concat(data.base.plain,data.base.counter,data.base.literal).some(x=>x.id===target.id));
 assert.deepEqual(output.counter.slice(0,7).map(x=>x.id),data.base.counter.slice(0,7).map(x=>x.id));
 assert.equal(new Set(output.counter.map(x=>x.id)).size,output.counter.length);
 const bad=await api.candidates('wqwerty unknown');
 const guard=require('./engine/input.js');
 assert.equal(guard(bad.count,bad.best[0].sim,bad.base.results.length+bad.base.counter.length),false);
 assert.equal(guard(0,.64,0),true)
});
test('explicit context interleaves distinct records without expanding the display budget',()=>{
 const rows=Array.from({length:24},(_,id)=>({id}));
 const result=require('./engine/discovery.js').withContext(rows.slice(0,12),[rows[0],...rows.slice(12)]);
 assert.equal(result.length,12);assert.equal(new Set(result.map(x=>x.id)).size,12);
 assert.deepEqual(result.slice(0,3).map(x=>x.id),[0,1,12]);assert(result[2].context)
});
test('the passage screen abstains on null findings and unrelated language',()=>{
 const screen=require('./engine/contrast.js'),model=require('./engine/screen.json');
 assert(!screen.check('Walking increases speed','No significant difference in walking speed was observed.',model).flag);
 assert(!screen.check('Sea levels increase','Book prices decrease.',model).flag)
});
test('discovery metrics count identifiable misses and separate scoring rules',()=>{
 const report=require('./benchmark/discovery.json'),audit=require('./benchmark/health-audit.json');
 assert.equal(audit.cases.length,109);
 assert.equal(Object.values(audit.counts).reduce((a,b)=>a+b),109);
 for(const set of ['fresh','audit','prior','dev']){
  for(const [name,label] of [['against','Refutes'],['support','Supports']]){
   const rows=report[set].cases.filter(x=>x.direction===label),g=report[set][name];
   assert.equal(new Set(rows.map(r=>r.id)).size,g.n);
   for(const k of ['old','new','normal','dense','cross','context','oldAny','newAny','pool','covered','linked'])
    assert.equal(rows.filter(x=>x[k]).length,g[k]);
   assert.equal(g.new-g.old,g.gain-g.loss);
   assert(rows.every(x=>(!x.new||x.covered&&x.newAny&&x.pool)&&x.new<=10&&x.context<=10&&x.dense<=10))
  }
 }
});
const segments=require('./engine/segments.js'),mixPassages=require('./engine/mix.js');
test('passage boundaries handle decimals, whitespace and very long sentences',()=>{
 const text='First sentence with 1.25 units. Second! '+Array(130).fill('Measurement').join(' ');
 const parts=segments.split(text);
 assert.equal(parts.length,5);assert.equal(parts[0],'First sentence with 1.25 units.');
 assert.equal(parts.join(' '),text);assert(parts.every(s=>s.split(' ').length<=64));
 assert.deepEqual(segments.split('Second! lowercase continues.'),['Second! lowercase continues.']);
 assert.equal(segments.split('  ').length,0)
});
test('candidate budgets preserve early leads and avoid duplicates',()=>{
 const a=Array.from({length:48},(_,i)=>i);
 const b=[1,4,0,9,65,66,66,71];
 const mixed=mixPassages(a,b);
 assert.deepEqual(mixed.slice(0,15),a.slice(0,15));
 assert.equal(mixed.length,48);assert.equal(new Set(mixed).size,48);
 assert.deepEqual(mixed.slice(15,18),[65,66,71]);assert.deepEqual(mixPassages(a,[]),a)
});
test('local passage index covers the entire live corpus and fields are not inferred',()=>{
 const idx=require('./engine/passages.cjs')();
 assert.equal(idx.docs.length,105183);assert.equal(idx.segments,889091);
 const res=idx.search('sleep and memory');
 const top=idx.matches(res,res.rows.slice(0,10));
 assert(top[0].hit.includes('sleep')&&top[0].hit.includes('memory'));
 assert(top.every(r=>r.flags===0&&r.at>0));
 assert.equal(idx.search('wqwertyz').rows.length,0);
 const extra=idx.search('sleep and memory',['adults','','','recall']);
 assert(extra.rows.some(r=>r.flags&1));assert(extra.rows.some(r=>r.flags&8));
 assert(extra.rows.every(r=>!(r.flags&6)));
 assert.deepEqual(idx.search('sleep and memory').rows.slice(0,10),res.rows.slice(0,10));
 assert.equal(new Set(res.rows.map(r=>r.id)).size,res.rows.length)
});
test('all public previews have an explicit CC BY marker and original DOI',()=>{
 const z=require('node:zlib'),fs=require('node:fs');
 const rows=JSON.parse(z.gunzipSync(fs.readFileSync(__dirname+'/engine/windows/open.bin')));
 assert.equal(rows.length,30455);
 assert(rows.every(([id,license,text])=>license==='cc-by'&&academic.docs[id][3]&&academic.docs[id][1].startsWith('10.')&&!text.includes('@')));
 assert(new Set(rows.map(r=>r[0])).size===rows.length)
});
test('the 103 earlier cases have exclusive failure stages',()=>{
 const {cases,counts}=require('./benchmark/passages/audit.json');
 assert.equal(new Set(cases.map(r=>r.id)).size,103);
 for(const [stage,n] of Object.entries(counts))assert.equal(cases.filter(r=>r.stage===stage).length,n);
 assert.equal(cases.filter(x=>x.stage!=='found'&&x.dense).length,5);
 assert.equal(cases.filter(x=>x.duplicateHit).length,35);
 assert.equal(counts.found,21)
});
test('published passage results reproduce paired counts and rank cutoffs',()=>{
 const report=require('./benchmark/passages/results.json');
 for(const label of ['Refutes','Supports']){
  const rows=report.fresh.cases.filter(x=>x.direction===label);
  const a=report.fresh.stats[label];
  assert.equal(new Set(rows.map(r=>r.id)).size,a.n);
  for(const field of ['mixed','old','context','med']){
   assert(rows.every(x=>x[field]>=0&&x[field]<=x.budget&&(!x[field]||x.covered)));
  }
  for(const [field,k] of [['previous10','original'],['med10','med'],['before10','mixed']]){
   assert.equal(rows.filter(x=>x[k]>0&&x[k]<=10).length,a[field])
  }
  assert.equal(rows.filter(x=>x.mixed).length,a.mixed);
  assert.equal(rows.filter(x=>x.old).length,a.old);
  assert.equal(a.gains-a.losses,a.mixed-a.old);
  for(const [cut,n] of Object.entries(a.curve))assert.equal(rows.filter(x=>x.depth&&x.depth<=Number(cut)).length,n)
 }
 for(const key of ['climate','pubmed','qasper']){
  const {cases,stats}=report[key];
  assert.equal(cases.filter(x=>x.rank&&x.rank<=50).length,stats.all.top50)
 }
});
test('separate passage-only recoveries from combined recoveries after truncation',()=>{
 const {cases}=require('./benchmark/passages/audit.json');
 const previous=require('./benchmark/passages/results.json').development.cases.filter(r=>r.direction==='Refutes');
 const byID=new Map(previous.map(r=>[r.id,r]));
 const dropped=cases.filter(x=>x.stage==='truncated').map(x=>byID.get(x.id));
 assert.equal(dropped.length,25);
 assert.equal(dropped.filter(r=>r.passage).length,16);
 assert.equal(dropped.filter(r=>r.mixed).length,15);
 assert.equal(cases.filter(x=>x.stage==='found'&&byID.get(x.id).mixed).length,20)
});
const federation=require('./engine/federation.js'),fusion=require('./engine/fuse.js');
const webAdapters=require('./engine/web-providers.cjs');
test('a negative claim triggers a search for a positive result, no clinical labels are inferred',()=>{
 const plan=federation.plan('Sleep does not improve memory.');
 assert.equal(plan.web.length,5);assert.match(plan.against,/significant association/);
 assert.equal(federation.requests(plan).filter(x=>x[1]==='challenge').length,2);
 assert.throws(()=>federation.plan('???'));
});
test('IDs join web and academic results transitively without counting repeated routes as independent',()=>{
 const x=federation.record('Sleep and memory','','https://doi.org/10.1111/example');
 const y=federation.record('Learning','','https://pubmed.ncbi.nlm.nih.gov/159/');
 const z=federation.record('Learning and sleep','memory','https://example.org',{pmid:159,doi:'10.1111/EXAMPLE'});
 const lists=[x,y,z].map((r,i)=>({provider:['Brave','Perplexity','OpenAlex'][i],route:'topic',rows:[r]}));
 const [hit,...others]=fusion.rank('sleep memory',lists);
 assert.equal(others.length,0);assert.equal(hit.routes.length,3);assert.equal(hit.keys.length,2);
 assert.equal(fusion.rank('sleep memory',[...lists,{...lists[0],route:'challenge'}])[0].score,hit.score);
 assert.equal(federation.record('unsafe','','javascript:alert(0)'),undefined);
});
test('without verified free quotas neither provider makes any network requests',async()=>{
 let calls=0;
 const client=webAdapters.create({BRAVE_SEARCH_API_KEY:'fixture',PERPLEXITY_API_KEY:'fixture',BRAVE_FREE_REQUESTS:20},async()=>calls++);
 const rows=await client.run('sleep memory',['Brave','Perplexity']);
 assert.equal(calls,0);assert.equal(rows.length,2);assert(rows.every(r=>r.error));
});
test('mock web providers use five-query Perplexity batching and two Brave routes, with persistent caps',async()=>{
 const fs=require('node:fs'),path=require('node:path');
 const folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'federation-'));
 try{
 const env={BRAVE_SEARCH_API_KEY:'fixture',PERPLEXITY_API_KEY:'fixture',BRAVE_FREE_REQUESTS:2,PERPLEXITY_FREE_REQUESTS:1,LIBRARIAN_FREE_ONLY:new Date().toISOString().slice(0,7)};
 const calls=[];
 const fixture=async(url,args)=>{
  calls.push([url,JSON.parse(args.body)]);
  return {ok:true,json:async()=>url.includes('brave.com')?{web:{results:[{title:'Sleep',url:'https://example.org/1',description:'<b>Sleep</b>'}]}}:{results:[{title:'Study',snippet:'A study',url:'https://example.org/2'}]}}
 };
 const client=webAdapters.create(env,fixture,folder);
 const groups=await client.run('Sleep improves memory in older adults',['Brave','Perplexity']);
 assert.deepEqual(groups.map(r=>r.route),['topic','challenge','multi']);
 assert.equal(groups[0].rows[0].text,'Sleep');assert.equal(groups[2].rows[0].text,'A study');
 assert.equal(calls[2][1].query.length,5);assert.equal(calls[2][1].search_type,'fast');
 assert(!JSON.stringify(groups).includes('fixture'));
 const another=webAdapters.create(env,fixture,folder);
 await another.run('sleep and memory',['Brave','Perplexity']);assert.equal(calls.length,3);
 }finally{fs.rmSync(folder,{recursive:true})}
});
test('federated report enforces cohort membership, first 50 hits and provider availability',()=>{
 const d=require('./benchmark/federation/results.json');
 assert.deepEqual(Object.keys(d.providers).sort(),['Crossref','Local','OpenAlex','PubMed']);
 assert.equal(new Set(d.cases.map(c=>c.id)).size,74);
 for(const [name,n] of [['HealthVer',34],['EvidenceInference',40]]){
  const cases=d.cases.filter(c=>c.id.startsWith(name[0]));
  assert.equal(cases.length,n);assert.equal(d[name].required,Math.ceil(n*.95));
  for(const [key,s] of Object.entries(d[name].results)){
   assert.equal(s.fifty,cases.filter(r=>r.rank[key]>0&&r.rank[key]<=50).length);
   assert.equal(s.ten,cases.filter(r=>r.rank[key]>0&&r.rank[key]<=10).length);
   assert.equal(s.any,cases.filter(r=>r.rank[key]>0).length)
  }
  assert(cases.every(c=>c.rank.academic<=c.pool&&c.unavailable.length===0))
 }
});
const deep=require('./engine/deep.js'),sig=require('./engine/signatures.js');
test('the 128-dimensional signature distinguishes identical, orthogonal-bit and opposite signs',()=>{
 const mean=new Float32Array(128),a=sig.encode(mean.map(()=>1),mean);
 assert.equal(sig.match(a,a,0),128);
 assert.equal(sig.match(a,sig.encode(mean.map(()=>-1),mean),0),0);
 assert.equal(sig.match(a,sig.encode(mean.map((v,i)=>i%2?1:-1),mean),0),64)
});
test('deep semantic retrieval admits a paper even with zero lexical candidates',()=>{
 const one=new Float32Array(128).fill(1),bits=new Uint32Array(128+4*4);
 sig.encode(one,new Float32Array(128),bits,128+4*3);
 const idx={docs:[['First','a'],['Second','b']],segments:2,search:()=>({rows:[]})};
 const shard=deep.setup(idx,new Uint32Array([0,2,4]),bits.buffer,()=>null);
 const r=deep.retrieve([shard],{embed:()=>one},'unmatched');
 assert.equal(r.lex.length,0);assert.equal(r.semantic[0].key,'b');
 assert.equal(deep.pool(r)[0].key,'b')
});
test('the deployed 105,183-paper index yields strictly nested, unique candidate sets',()=>{
 const fs=require('node:fs'),z=require('node:zlib'),idx=require('./engine/passages.cjs')();
 const load=file=>{const b=z.gunzipSync(fs.readFileSync(__dirname+'/engine/windows/'+file+'.bin'));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
 const sh=deep.setup(idx,new Uint32Array(load('starts')),load('signatures'),()=>null);
 const p=fs.readFileSync(__dirname+'/engine/potion.bin');
 const enc=require('./engine/semantic.js').encoder(require('./engine/vocab.json'),p.buffer.slice(p.byteOffset,p.byteOffset+p.byteLength));
 const q='Sleep improves memory',other='Does sleep improve memory recall in older adults?';
 const initial=deep.retrieve([sh],enc,q);
 const pool=deep.pool(initial,deep.retrieve([sh],enc,other));
 const a=deep.refine(pool,enc,q,other,require('./engine/stance.json'));
 let prev;
 for(const [i,group] of [pool,a.five,a.hundred,a.thirty,a.ten].entries()){
  const keys=new Set(group.map(x=>x.key));assert.equal(keys.size,group.length);assert.equal(keys.size,[5000,500,100,30,10][i]);
  if(prev)assert([...keys].every(k=>prev.has(k)));prev=keys
 }
 assert(a.ten.some(r=>r.positions.claim===1));assert(a.ten.some(r=>r.positions.question===1))
});
test('null findings are never flagged solely as a challenge',()=>{
 const s=require('./engine/stance.js').check('sleep improves memory','There was no significant difference in memory after sleep.',require('./engine/stance.json'));
 assert(s.zero);assert(!s.lead)
});
test('all deep search losses and aggregate results replay from case ranks',()=>{
 const d=require('./benchmark/deep/results.json');
 for(const name of ['prior','priorQuestion','health','healthQuestion','trial']){
  const {cases,stats}=d[name];
  assert.equal(new Set(cases.map(c=>c.id)).size,stats.n);
  for(let i=0;i<5;i++){
   assert.equal(cases.filter(r=>r.hits[i]).length,stats.stages[i]);
   assert.equal(cases.reduce((v,r)=>v+r.hits[i],0),stats.papers[i]);
   assert(cases.every(c=>c.hits[i]<=(i?c.hits[i-1]:c.total)))
  }
  assert(cases.every(c=>c.top.length===c.hits[4]&&c.top.every(x=>x>=1&&x<=10)));
  assert.equal(stats.lexicalChange[0]-stats.lexicalChange[1],stats.stages[4]-stats.base)
 }
 const reader=require('./benchmark/deep/reader.json');
 for(const arm of [reader.claim,reader.context]){
  assert.equal(arm.cases.length,40);
  assert(arm.cases.every(c=>!d.health.cases.some(x=>x.id===c.id)));
  assert.equal(arm.stats.gained-arm.stats.lost,arm.stats.after-arm.stats.before);
  assert.equal(arm.cases.filter(c=>c.after).length,arm.stats.after)
 }
});
