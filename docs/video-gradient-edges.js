/* DK Kinehall: additive display-only VLC-style Gradient/Edge modes.
 * This uses the existing Picture Enhancements SVG filter pipeline.
 * It is not a port of VideoLAN's native gradient/Hough detector. */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKVideoGradientEdges=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  const modes=Object.freeze([
    Object.freeze({value:0,label:"Off"}),
    Object.freeze({value:1,label:"Edge contours"}),
    Object.freeze({value:2,label:"Gradient (black on white)"}),
    Object.freeze({value:3,label:"Cartoon ink"})
  ]);
  function normalizeMode(value){
    const n=Number(value);
    return Number.isInteger(n)&&n>=0&&n<=3?n:0;
  }
  function normalizeStrength(value){
    const n=Number(value);
    return value!==null&&value!==undefined&&value!==""&&Number.isFinite(n)?
      Math.max(0,Math.min(100,Math.round(n))):50;
  }
  function parameters(mode,strength){
    const m=normalizeMode(mode),s=normalizeStrength(strength);
    const active=m!==0&&s>0;
    return Object.freeze({
      active,mode:m,strength:s,
      base:m===2?"dk-edge-white":m===3?"dk-edge-cartoon":"SourceGraphic",
      radius:s>=65?2:1,
      alphaSlope:Number((.5+5.5*s/100).toFixed(3))
    });
  }
  function apply(nodes,mode,strength){
    const p=parameters(mode,strength);
    if(!p.active)return false; // True Off, do not touch the active picture chain.
    if(!nodes||["mergeBase","dilate","erode","alpha"].some(
      name=>typeof nodes[name]?.setAttribute!=="function"))
      throw new TypeError("Gradient effect requires existing SVG filter nodes");
    nodes.mergeBase.setAttribute("in",p.base);
    nodes.dilate.setAttribute("radius",String(p.radius));
    nodes.erode.setAttribute("radius",String(p.radius));
    nodes.alpha.setAttribute("slope",String(p.alphaSlope));
    return true;
  }
  return Object.freeze({modes,normalizeMode,normalizeStrength,parameters,apply});
});
