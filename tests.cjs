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
