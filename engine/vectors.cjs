'use strict';
const fs=require('node:fs'),L=require('./semantic.js');
function read(name){
 const buf=fs.readFileSync(__dirname+'/'+name);
 return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)
}
function open(){
 const docs=L.documents(require('./articles.json'),require('./papers.json'));
 const model=L.encoder(require('./vocab.json'),read('potion.bin'));
 return {docs,model}
}
if(require.main===module){
 const {docs,model}=open();
 fs.writeFileSync(__dirname+'/vectors.bin',L.pack(docs,model));
 console.log(docs.length,'document vectors saved')
}
module.exports=()=>{
 const {docs,model}=open();
 return {...L.index(docs,model,new Int8Array(read('vectors.bin'))),model}
}
