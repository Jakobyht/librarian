'use strict';
const fs=require('node:fs'),z=require('node:zlib');
module.exports=dir=>{
 const read=(k,src=dir)=>z.gunzipSync(fs.readFileSync(src+'/'+k+'.bin'));
 const docs=dir?read('docs'):read('records',__dirname+'/research');
 dir??=__dirname+'/windows';
 const raw=read('starts');
 return require('./passages.js').create(JSON.parse(docs),JSON.parse(read('dictionary')),read('lengths'),new Uint32Array(raw.buffer,raw.byteOffset,raw.byteLength/4),read('positions'))
}
