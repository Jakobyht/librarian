const fs=require('node:fs'),url=require('node:url');
module.exports=()=>{
 const root=__dirname+'/neural/';
 return require('./pairs.js')(require('./neural/ort.wasm.min.js'),url.pathToFileURL(root).href,new Uint8Array(fs.readFileSync(root+'rank.bin')),fs.readFileSync(root+'vocab.txt','utf8'))
};
