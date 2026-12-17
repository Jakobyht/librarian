'use strict';
const fs=require('node:fs'),z=require('node:zlib');
module.exports=async(dir=__dirname+'/research',extra=__dirname+'/neural')=>{
 const index=require('./open.cjs')(dir),data=(f,key)=>z.gunzipSync(fs.readFileSync(f+'/'+key+'.bin'));
 const model=require('./semantic.js').encoder(require('./vocab.json'),fs.readFileSync(__dirname+'/potion.bin').buffer);
 const api=require('./discovery.js').create(index,model,data(dir,'directions'),JSON.parse(data(extra,'dictionary')),
 new Int8Array(data(extra,'concepts')),new Int8Array(data(extra,'topics')),await require('./pairs.cjs')());
 return {...api,docs:index.docs}
};
