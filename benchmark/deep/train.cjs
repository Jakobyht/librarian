const fs=require('node:fs'),s=require('../../engine/stance.js');
const rows=JSON.parse(fs.readFileSync('fit.json'));
fs.writeFileSync('features.json',JSON.stringify(rows.map(([q,t,y])=>[s.features(q,t).vector,y])));
