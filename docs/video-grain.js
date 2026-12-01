/* DK Kinehall VLC-style Grain increment for the original Picture Enhancements
 * SVG pipeline. Display only. A zero/invalid strength never attaches a filter.
 * Not VideoLAN's GPL grain module, video export or a replacement decoder. */
(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.DKVideoGrain=api;
})(typeof window!=="undefined"?window:null,function(){
 "use strict";
 function normalizeStrength(value){
  if(value==null||value===""||typeof value==="boolean")return 0;
  const n=Number(value);
  return Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n))):0;
 }
 function opacity(value){
  const s=normalizeStrength(value);
  return s===0?0:Number((0.35*s/100).toFixed(4));
 }
 function apply(alpha,strength){
  const value=opacity(strength);
  if(value===0)return false;
  if(!alpha||typeof alpha.setAttribute!=="function")
   throw new TypeError("Grain requires an SVG alpha transfer node");
  alpha.setAttribute("type","linear");
  alpha.setAttribute("slope","0");
  alpha.setAttribute("intercept",String(value));
  return true;
 }
 return Object.freeze({normalizeStrength,opacity,apply});
});
