// Optional local companion. Only serves the federated search page and its public assets.
'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const gateway=require('./engine/web-providers.cjs').create();
const host='127.0.0.1:8782';
const assets=new Set(('federated.html federated.js federated.css bench.css passages.css book.svg engine/search.js engine/semantic.js engine/segments.js engine/passages.js engine/fuse.js engine/federation.js engine/fed-worker.js engine/research/records.bin engine/windows/dictionary.bin engine/windows/lengths.bin engine/windows/starts.bin engine/windows/positions.bin engine/vocab.json engine/potion.bin').split(' '));
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 function done(code,data){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 if(req.headers.host!==host)return done(403,{});
 if(req.method==='GET'){
  if(req.url==='/api/status')return done(200,gateway.status());
  const file=req.url==='/'?'federated.html':req.url.slice(1);
  if(!assets.has(file))return done(404,{});
  const type={js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',svg:'image/svg+xml'};
  res.setHeader('Content-Type',type[file.split('.').pop()]||'application/octet-stream');
  return fs.createReadStream(path.join(__dirname,file)).on('error',()=>res.destroy()).pipe(res)
 }
 if(req.method!=='POST'||req.url!=='/api/web'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return done(403,{});
 try{
  let body='';for await(const data of req){body+=data;if(body.length>4096)return done(413,{})}
  const {claim,providers,expand}=JSON.parse(body);
  if(typeof claim!=='string'||claim.length>440||!Array.isArray(providers))return done(400,{});
  done(200,await gateway.run(claim,providers,expand===true))
 }catch{done(400,{})}
});
server.listen(8782,'127.0.0.1',()=>console.log('Open http://'+host+'/'));
