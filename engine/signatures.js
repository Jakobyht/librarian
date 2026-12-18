'use strict';
// Unit vectors from the local encoder. Center each dimension, then store one sign bit.
const Signatures=(()=>{
 function encode(v,mean,target=new Uint32Array(4),offset=0){
  for(let k=0;k<4;k++){
   let word=0;
   for(let j=k*32;j<(k+1)*32;j++)word=word<<1|Number(v[j]>mean[j]);
   target[offset+k]=word
  }
  return target
 }
 function count(v){
  v-=(v>>>1)&0x55555555;
  v=(v&0x33333333)+((v>>>2)&0x33333333);
  return (((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24
 }
 function match(a,b,i){
  return 128-count(a[0]^b[i])-count(a[1]^b[i+1])-count(a[2]^b[i+2])-count(a[3]^b[i+3])
 }
 return {encode,match}
})();
if(typeof module!=='undefined')module.exports=Signatures;
