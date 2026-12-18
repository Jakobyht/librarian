// MIT. Sentence locations and word families are identical in the builder and browser.
'use strict';
const Segments=(()=>{
 const stop=new Set(('a able about above after again all also am an and any are as at be because been before being below between both but by can cannot could did do does doing down during each either else even ever every few for from further get had has have having he her here him his how however i if in into is it its itself just like many may me might more most much must my neither never no nor not of off often on once one only or other our out over own really said same say she should so some such than that the their them then there these they this those through to too under until up us use used using very was we were what when where which while who why will with would you your whose also study studies results abstract background conclusions conclusion methods result').split(' '));
 function stem(s){
  if(s.length<4)return s;
  return s.replace(/our/g,'or').replace(/isation/g,'ization').replace(/ies$/,'y')
   .replace(/([^sui])s$/,'$1').replace(/^(.{4,}?)(?:e|ed|ing|ation|ative|ly|al)$/,'$1')
 }
 function words(s){
  return (s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>1&&w.length<=48&&!stop.has(w)).map(stem)
 }
 function split(body){
  const out=[];
  for(const sentence of body.trim().split(/(?<=[.!?])\s+(?=[“"'(\[A-Z0-9])/)){
   const raw=sentence.match(/\S+/g)||[];
   for(let i=0;i<raw.length;i+=64)out.push(raw.slice(i,i+64).join(' '))
  }
  return out
 }
 return {words,split}
})();
if(typeof module!=='undefined')module.exports=Segments;
