// MIT. A presentation guard for underspecified inputs, outside the frozen ranker.
// No lexical match is required when the best vector signal is strong.
'use strict';
function enoughSignal(concepts,similarity,baseHits=0){
 return baseHits>0||concepts>=2||similarity>=.5
}
if(typeof module!=='undefined')module.exports=enoughSignal;
