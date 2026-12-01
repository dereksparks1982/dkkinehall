/* DK Kinehall VLC-style ReplayGain for tagged local media.
 * Decoded PCM volume adjustment only. No dynamic compression, tagging,
 * media rewriting or replacement of the original audio output graph. */
(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.DKReplayGain=api;
})(typeof window!=="undefined"?window:null,function(){
 "use strict";
 const modes=Object.freeze(["off","track","album"]);
 function mode(value){return modes.includes(value)?value:"off";}
 function parseDb(value){
  if(typeof value!=="string"&&typeof value!=="number")return null;
  const text=String(value).trim();
  if(!/^[+-]?(?:\d{1,2}(?:\.\d{1,3})?|\.\d{1,3})(?:\s*dB)?$/i.test(text))return null;
  const db=Number.parseFloat(text);
  return Number.isFinite(db)?Math.max(-24,Math.min(12,db)):null;
 }
 function peak(value){
  if(value===null||value===undefined||value==="")return null;
  const n=Number(value);
  return Number.isFinite(n)&&n>0&&n<=16?n:null;
 }
 function gain(tags,requested){
  const selected=mode(requested);
  if(selected==="off"||!tags||typeof tags!=="object")
   return Object.freeze({available:false,db:0,factor:1});
  const primary=selected==="album"?"album":"track",other=selected==="album"?"track":null;
  let scope=primary,db=parseDb(tags[primary+"Gain"]);
  if(db===null&&other){scope=other;db=parseDb(tags[other+"Gain"]);}
  if(db===null)return Object.freeze({available:false,db:0,factor:1});
  const amplification=Math.pow(10,db/20),maxPeak=peak(tags[scope+"Peak"]);
  const factor=Math.max(0.05,Math.min(4,amplification,maxPeak?1/maxPeak:4));
  return Object.freeze({available:true,scope,db,factor});
 }
 return Object.freeze({modes,mode,parseDb,peak,gain});
});
