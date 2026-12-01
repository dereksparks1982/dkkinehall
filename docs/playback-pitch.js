/* DK Kinehall: playback pitch preservation over the existing media element.
 * No DSP engine or decoder replacement. Uses HTMLMediaElement's exposed
 * preservesPitch API where available and detects failed assignments.
 */
(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.DKPlaybackPitch=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 const fields=Object.freeze(["preservesPitch","webkitPreservesPitch","mozPreservesPitch"]);
 function available(media){
  if(!media)return null;
  for(const field of fields){
   try{if(field in media&&typeof media[field]==="boolean")return field;}catch(_){}
  }
  return null;
 }
 function read(media){
  const field=available(media);
  if(!field)return {supported:false,field:null,enabled:null};
  try{return {supported:true,field,enabled:media[field]===true};}
  catch(_){return {supported:false,field:null,enabled:null};}
 }
 function apply(media,enabled){
  const field=available(media);
  if(!field)return {supported:false,applied:false,field:null,enabled:null};
  const requested=enabled===true;
  try{
   media[field]=requested;
   const actual=read(media);
   return {supported:actual.supported,applied:actual.enabled===requested,field,enabled:actual.enabled};
  }catch(_){return {supported:true,applied:false,field,enabled:read(media).enabled};}
 }
 return Object.freeze({available,read,apply});
});
