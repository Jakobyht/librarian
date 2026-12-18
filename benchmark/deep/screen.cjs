const fs=require('node:fs'),s=require('../../engine/stance.js'),model=require('../../engine/stance.json');
const rows=JSON.parse(fs.readFileSync('test-pairs.json'));
const confusion={},flagged={};
for(const [q,p,label] of rows){
 const r=s.check(q,p,model);
 confusion[label]??={};
 confusion[label][r.label]=(confusion[label][r.label]||0)+1;
 if(r.lead)flagged[label]=(flagged[label]||0)+1
}
fs.writeFileSync('screen-result.json',JSON.stringify({n:rows.length,confusion,flagged}));
console.log(rows.length,confusion,flagged)
