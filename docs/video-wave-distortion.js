/* Optional VLC-style wave/water display distortion for DK Kinehall.
 * Only the displayed video is filtered. Source, subtitles, captions,
 * decoders and media exports are unchanged. No effect at zero.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.DKVideoWave=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  function normalize(value){
    const n=Number(value);
    return Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n))):0;
  }
  function parameters(value){
    const amount=normalize(value);
    if(!amount)return null;
    return Object.freeze({
      // Horizontally elongated, low-frequency turbulence simulates a
      // heat/water ripple. Displacement is limited to 18 CSS pixels.
      baseFrequency:"0.005 0.042",
      scale:Number((amount*0.18).toFixed(2))
    });
  }
  function apply(turbulence,displacement,value){
    if(!turbulence?.setAttribute||!displacement?.setAttribute)return false;
    const params=parameters(value);
    if(!params){displacement.setAttribute("scale","0");return false;}
    turbulence.setAttribute("baseFrequency",params.baseFrequency);
    displacement.setAttribute("scale",String(params.scale));
    return true;
  }
  return Object.freeze({normalize,parameters,apply});
});
