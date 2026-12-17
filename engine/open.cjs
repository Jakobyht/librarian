'use strict';
const z=require('node:zlib'),fs=require('node:fs'),L=require('./semantic.js'),E=require('./evidence.js');
module.exports=(dir=__dirname+'/research',engine=E)=>{
 const data=f=>z.gunzipSync(fs.readFileSync(dir+'/'+f+'.bin'));
 const model=L.encoder(require('./vocab.json'),fs.readFileSync(__dirname+'/potion.bin').buffer);
 return engine.index(JSON.parse(data('records')),JSON.parse(data('terms')),data('lists'),data('directions'),model)
};
