const fs=require('node:fs'),path=require('node:path');
const engine=require('./search.js');
const {pages,date}=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const seen=new Set();
const valid=pages.filter(d=>d.title&&!/bingo|game|loteria|glossary|your birthday/i.test(d.title)&&!seen.has(d.title)&&seen.add(d.title)&&!/^(make |play |build |do |print |color |write |craft |bake |draw |create |cook )/i.test(d.title));
for(const d of valid){
 if(d.issuer==='NASA Science'&&d.title.includes(' · ')){
  d.url+='#'+d.title.split(' · ')[1].toLowerCase().replace(/ +/g,'-');
  // Keep the overview's model distinction visible in the short preview.
  const comparison=d.paragraphs.find(s=>s.startsWith('According to the general theory'));
  if(comparison)d.paragraphs=[comparison,...d.paragraphs.filter(s=>s!==comparison)];
 }
}
const index=engine.build(valid,date);
if(!index.docs.length)throw Error('No indexable pages');
fs.writeFileSync(path.join(__dirname,'index.json'),JSON.stringify(index));
console.log(index.docs.length,'documents,',Object.keys(index.postings).length,'terms');
