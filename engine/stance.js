'use strict';
// An experimental text-pair screen. Labels describe reading leads only.
const Stance=(()=>{
 const S=typeof module==='undefined'?Segments:require('./segments.js');
 const neg=/\b(no|not|never|neither|cannot|unlikely|unrelated|without|ineffective|failed to|insufficient|lack\w*|doesn't|don't)\b/i;
 const high=/\b(increas\w*|higher|more|greater|improv\w*|rais\w*|elevat\w*|positiv\w*|enhanc\w*|promot\w*|boost\w*|wors\w*)\b/i;
 const low=/\b(decreas\w*|lower|less|reduc\w*|fewer|weaker|declin\w*|negativ\w*|inhibit\w*|suppress\w*|prevent\w*|protect\w*)\b/i;
 const uncertain=/\b(possible|possibly|suggest\w*|potential\w*|unknown|uncertain|further|may|could|might|limited|unclear)\b/i;
 const none=/\b(no (?:statistically |clinically )?(?:significant |meaningful |clear )?(?:differences?|effect|change|association|benefit|improvement)|not (?:statistically )?significant\w*|did not differ|did not (?:significantly )?change|no statistically significant|similar between|non[- ]?significant)\b/i;
 const direction=t=>Number(high.test(t))-Number(low.test(t));
 const broad=/\b(everyone|always|never|every|all|completely|impossible|only|none|cannot)\b/i;
 function features(q,p){
  const a=new Set(S.words(q)),b=new Set(S.words(p)),same=[...a].filter(k=>b.has(k)).length;
  const overlap=same/Math.max(1,a.size),j=same/Math.max(1,a.size+b.size-same);
  const x=+neg.test(q),y=+neg.test(p),diff=+(x!==y),product=direction(q)*direction(p);
  const opposed=+(product<0),aligned=+(product>0),weak=+uncertain.test(p),zero=+none.test(p);
  const sig=+/\bsignificant\w*\b/i.test(p),stat=+/\b(?:p\s*[<=>]|CI\b|SD\b)|%/.test(p);
  const vector=[x,y,diff,opposed,aligned,diff*opposed,diff*aligned,overlap,j,Math.min(same,10)/10,overlap*diff,opposed*overlap,aligned*overlap,weak,zero,sig,stat,+broad.test(q),+uncertain.test(q),x*zero,weak*diff,+high.test(p),+low.test(p),+high.test(q),+low.test(q),Math.min(1,b.size/50),+!same,+/\b(conclude|found|results?|showed|observed)\b/i.test(p)];
  return {vector,opposed,diff,zero,weak,same,overlap}
 }
 function check(q,p,m){
  const f=features(q,p);
  const scores=m.coef.map((w,i)=>w.reduce((s,x,j)=>s+x*f.vector[j],m.intercept[i]));
  const exp=scores.map(x=>Math.exp(x-Math.max(...scores))),total=exp.reduce((s,x)=>s+x,0);
  const prob=Object.fromEntries(m.classes.map((c,i)=>[c,exp[i]/total]));
  const label=m.classes[scores.indexOf(Math.max(...scores))];
  const lead=f.same>=2&&f.overlap>=.18&&!f.zero&&(f.opposed||f.diff)&&label==='Refutes'&&prob.Refutes>=.42;
  return {label,lead:!!lead,zero:!!f.zero,weak:!!f.weak,opposed:!!f.opposed,diff:!!f.diff,overlap:f.overlap,same:f.same}
 }
 return {features,check}
})();
if(typeof module!=='undefined')module.exports=Stance;
