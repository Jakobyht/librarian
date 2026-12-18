// MIT. Server-side adapters only. Explicitly allocated free requests, no paid fallback.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {plan,decode}=require('./federation.js');
const names=['Brave','Perplexity'];
function create(env=process.env,transport=fetch,root=path.join(os.homedir(),'.librarian-quota')){
 const config={Brave:env.BRAVE_SEARCH_API_KEY,Perplexity:env.PERPLEXITY_API_KEY};
 const month=new Date().toISOString().slice(0,7);
 function available(name){
  const count=Number(env[name.toUpperCase()+'_FREE_REQUESTS']||0);
  if(!config[name]||env.LIBRARIAN_FREE_ONLY!==month||new Date().toISOString().slice(0,7)!==month||!Number.isSafeInteger(count)||count<=0)return 0;
  const dir=path.join(root,month,name);
  return Math.max(0,count-(fs.existsSync(dir)?fs.readdirSync(dir).length:0))
 }
 function reserve(name,n){
  if(available(name)<n)return false;
  const dir=path.join(root,month,name);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const start=fs.readdirSync(dir).length;
  try{
   for(let i=0;i<n;i++)fs.writeFileSync(path.join(dir,String(start+i)), '',{flag:'wx',mode:0o600});
   return true
  }catch{return false}
 }
 function status(){return Object.fromEntries(names.map(n=>[n,available(n)]))}
 async function run(claim,providers,expand=true){
  const p=plan(claim);
  const groups=[];
  for(const name of names.filter(n=>providers.includes(n))){
   const plans=name==='Brave'?[['topic',p.subject],...(expand?[['challenge',p.against+' no significant difference']]:[])]:[[expand?'multi':'topic',expand?[...new Set(p.web)]:p.subject]];
   if(!reserve(name,plans.length)){groups.push({provider:name,route:'unavailable',error:'Free allocation unavailable',rows:[]});continue}
   for(const [route,query] of plans){
    const brave=name==='Brave';
    const endpoint=brave?'https://api.search.brave.com/res/v1/web/search':'https://api.perplexity.ai/search';
    const auth=brave?{'X-Subscription-Token':config[name]}:{Authorization:'Bearer '+config[name]};
    const body=brave?{q:query.slice(0,390).split(/\s+/).slice(0,50).join(' '),count:20,extra_snippets:true}:{query,search_type:'fast',max_results:20};
    try{
     if(brave&&route==='challenge')await new Promise(r=>setTimeout(r,1050));
     const r=await transport(endpoint,{method:'POST',redirect:'error',headers:{...auth,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(18000)});
     if(!r.ok)throw Error();
     groups.push({provider:name,route,rows:decode(name,await r.json())})
    }catch{groups.push({provider:name,route,error:'Provider request failed',rows:[]})}
   }
  }
  return groups
 }
 return {status,run}
}
module.exports={create};
