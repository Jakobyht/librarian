// Instrument the frozen baseline. The observer sees the ranks after scoring.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/original.cjs','utf8').replace('return {results,features,p,','return {debug:{shortlist,plain,hits,k},results,features,p,');
const original={exports:{}};
vm.runInThisContext('(function(module,require){'+src+'})')(original,require);
const idx=require('../engine/open.cjs')(undefined,original.exports);
const before=require('./previous/scientific.json'),after=require('./scientific.json');
const pos=c=>c.challenge.slice(0,10).findIndex(id=>c.gold.includes(id))+1;
const misses=before.cases.filter(c=>c.label==='CONTRADICT'&&!c.rank&&!pos(c));
assert.equal(misses.length,18);
const observations={
 115:'Two distinctive terms matched. The remaining wording described the question in different language.',
 183:'Four terms matched, but a paper about local maintenance ranked behind papers repeating the source and cell terms more often.',
 185:'The paper describes gene–environment interactions. The claim uses an absolute causal statement and the broader phrase genetic factors.',
 452:'Each of the two targets shared only three terms. One emphasized variation between identical cells, the other gene expression.',
 598:'The title uses British “programmes”. The longer question adds several qualifiers absent from the source.',
 619:'Three terms matched. The article frames its findings around delivery rather than the precise outcome wording in the claim.',
 728:'The title describes subpopulations and inflammatory response. The shorthand in the claim did not contribute enough exact matches.',
 859:'The shared identifier and topic were distinctive, but two matches fell short of the required three.',
 873:'The reference papers use familial, genetic and adoption terminology. Three of five passed the first filter, with the strongest at rank 58.',
 1049:'The claim names a condition and the paper uses related terminology for the underlying mechanism. Only two exact anchors survived.',
 1088:'The claim uses a joined identifier. The article hyphenates it, so the literal tokenizer split the identifier.',
 1110:'Only one anchor matched the labeled paper. A broad comparative study is hard to retrieve using a narrowly phrased claim.',
 1137:'The paper uses a different name in its title. Three terms still matched in the index, but the paper landed one place outside ten.',
 1140:'The question uses a compound name and dose. The study title uses common vitamin names. Only two topic words matched.',
 1221:'A misspelling and a change of grammatical form made the main term hard to align. Only two words matched.',
 1303:'The claim and paper use different names for the subject. Only two topic words passed the original term lookup.',
 1370:'Four terms matched. Other papers moved ahead during scoring, pushing the target from ninth on the lexical shortlist to fifteenth.',
 1382:'British and US spelling differ. A Latin abbreviation and a Greek character also made the same concept look different.'
};
const rows=misses.map(c=>{
 const {debug:d,results,counter}=idx.search(c.claim);
 assert.deepEqual(results.slice(0,10).map(r=>idx.docs[r.id][1]),c.results);
 assert.deepEqual(counter.map(r=>idx.docs[r.id][1]),c.challenge);
 const targets=c.gold.map(key=>{
  const id=idx.docs.findIndex(x=>x[1]===key);assert(id>=0);
  return {key,hits:d.hits[id],k:d.k,min:Math.min(3,Math.max(1,Math.ceil(d.k*.36))),
   pre:d.shortlist.indexOf(id)+1,rank:d.plain.findIndex(r=>r.id===id)+1}
 });
 const revised=after.cases.find(x=>x.id===c.id);
 const ranks=targets.map(t=>t.rank).filter(Boolean);
 assert(observations[c.id]);
 return {id:c.id,targets,stage:ranks.length?'Ranking':'Term filter',rank:ranks.length?Math.min(...ranks):0,
  research:revised.rank,counter:pos(revised),observation:observations[c.id]}
});
if(process.argv.includes('--write'))fs.writeFileSync(__dirname+'/misses.json',JSON.stringify(rows,null,2)+'\n');
else assert.deepEqual(rows,require('./misses.json'));
console.log(rows.length,'misses checked',rows.filter(r=>r.research||r.counter).length,'recovered')
