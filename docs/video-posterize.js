/* DK Kinehall display-only posterization for the existing Picture Enhancements
 * SVG filter chain. No pixel readback, re-encoding, player or decoder change.
 * 0 means Off, 2..256 are discrete color levels per RGB channel. */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKVideoPosterize=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  function normalizeLevels(value){
    if(value==null||value===""||typeof value==="boolean")return 0;
    const number=Number(value);
    if(!Number.isFinite(number))return 0;
    const rounded=Math.round(number);
    if(rounded<=0)return 0;
    return Math.min(256,Math.max(2,rounded));
  }
  function tableValues(levels){
    const count=normalizeLevels(levels);
    if(count===0)return null;
    return Array.from({length:count},(_,index)=>{
      if(index===0)return "0";
      if(index===count-1)return "1";
      return String(Number((index/(count-1)).toFixed(8)));
    }).join(" ");
  }
  function apply(channels,levels){
    const values=tableValues(levels);
    if(!values)return false;
    if(!Array.isArray(channels)||channels.length!==3||
       channels.some(channel=>!channel||typeof channel.setAttribute!=="function"))
      throw new TypeError("Posterize requires RGB component-transfer channels");
    for(const channel of channels){
      channel.setAttribute("type","discrete");
      channel.setAttribute("tableValues",values);
    }
    return true;
  }
  return Object.freeze({normalizeLevels,tableValues,apply});
});
