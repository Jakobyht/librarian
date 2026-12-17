// MIT. Separate passage comparison. Never assign a verdict to an entire paper.
'use strict';
const Contrast=(()=>{
 const E=typeof module==='undefined'?SearchEngine:require('./search.js');
 const neg=/\b(?:not|no|never|neither|cannot|unlikely|lack\w*|fail\w* to|without|n't|ineffective|unrelated|insufficient)\b/i;
 const up=/\b(?:increas\w*|more|great\w*|high\w*|rais\w*|improv\w*|elevat\w*|promot\w*|enhanc\w*|positiv\w*|activat\w*|strong\w*)\b/i;
 const down=/\b(?:decreas\w*|less|reduc\w*|low\w*|inhibit\w*|suppress\w*|negativ\w*|declin\w*|weaker|fewer|worse)\b/i;
 const unsure=/\b(?:could|might|may|possibly|potential\w*|unclear|inconclusive|uncertain\w*|further|unknown|suggest\w*)\b/i;
 function features(q,p){
  const a=new Set(E.words(q)),b=new Set(E.words(p)),same=[...a].filter(x=>b.has(x));
  const overlap=same.length/Math.max(a.size,1);
  const an=+neg.test(q),bn=+neg.test(p),diff=+(an!==bn);
  const dir=s=>Number(up.test(s))-Number(down.test(s));
  const sign=dir(q)*dir(p),opposed=+(sign<0),aligned=+(sign>0);
  const certain=+/\b(?:always|all|never|every|only|none|cannot|completely)\b/i.test(q);
  const nullCue=+/\b(?:no (?:significant |clear |statistical )?(?:evidence|difference|effect|association|benefit)|not significant\w*|insufficient evidence)\b/i.test(p);
  const weak=+unsure.test(p);
  return {x:[1,an,bn,diff,opposed,aligned,diff*opposed,diff*aligned,overlap,diff*overlap,opposed*overlap,
   Math.min(same.length,8)/8,certain,nullCue,weak,+unsure.test(q),Math.min(1,b.size/50),nullCue*an,weak*certain],
   same:same.length,diff,opposed,nullCue,weak}
 }
 function check(q,p,model){
  const f=features(q,p);
  const s=f.x.reduce((a,x,i)=>a+x*model.beta[i],0);
  const cue=f.diff||f.opposed;
  const flag=!!(cue&&f.same>=2&&s>=model.cutoff&&!f.nullCue);
  return {flag,why:[f.diff?'Negation differs':'',f.opposed?'Opposite change words':'',f.nullCue?'A null result can be inconclusive':'',f.weak?'Tentative wording':'',f.same<2?'Little wording in common':''].filter(Boolean)}
 }
 return {features,check}
})();
if(typeof module!=='undefined')module.exports=Contrast;
