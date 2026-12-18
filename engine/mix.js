// MIT. Fixed-size candidate comparison. The first 15 earlier candidates
// retain their positions. Passage hits take the remaining distinct slots.
'use strict';
function blend(previous,passages,limit=previous.length){
 const keep=new Set();
 const result=[];
 for(const id of [...previous.slice(0,15),...passages,...previous]){
  if(result.length>=limit)break;
  if(!keep.has(id)){keep.add(id);result.push(id)}
 }
 return result
}
if(typeof module!=='undefined')module.exports=blend;
