/* DK Personalisation: versioned, profile-local layout data; no executable templates. */
(function(root,factory){"use strict";const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKPersonalisationLayout=api;})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
const ids=Object.freeze(["open","queue","more","windows","library","guide","picture","audio","record"]);
const defaultOrder=Object.freeze(["windows","picture","audio","more","queue","library","open","record","guide"]);
const defaults=()=>({version:2,order:[...defaultOrder],liveTop:4,locked:false,appearance:{}});
const colour=v=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():"";
function style(raw){
 const result={};
 if(!raw||typeof raw!=="object")return result;
 const color=colour(raw.color);
 if(color)result.color=color;
 const label=typeof raw.label==="string"?raw.label.replace(/[\u0000-\u001f\u007f-\u009f]/g,"").trim().slice(0,36):"";
 if(label)result.label=label;
 return result;
}
function ink(hex){
 const value=colour(hex);if(!value)return "";
 const rgb=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?"#111111":"#ffffff";
}
function normalize(raw){
 const safe=defaults();
 if(![1,2].includes(raw?.version))return safe;
 const order=Array.isArray(raw.order)?[...new Set(raw.order.filter(x=>ids.includes(x)))]:[];
 if(order.length===ids.length&&!(raw.version===1&&order.join("|")===ids.join("|")&&raw.liveTop!==5))safe.order=order;
 safe.liveTop=raw.liveTop===5?5:4;
 safe.locked=raw.locked===true;
 for(const id of ids){const entry=style(raw.appearance?.[id]);if(Object.keys(entry).length)safe.appearance[id]=entry;}
 return safe;
}
function rows(raw,live){
 const s=normalize(raw),visible=live?s.order:s.order.filter(x=>x!=="guide"),split=live?s.liveTop:4;
 return {top:visible.slice(0,split),bottom:visible.slice(split)};
}
// Drop at the indicated gap in the destination row. Overflow is displaced
// across the adjacent row boundary; no action can vanish or be duplicated.
function move(raw,id,row,index,live){
 const s=normalize(raw);
 if(s.locked||!ids.includes(id)||!["top","bottom"].includes(row)||!Number.isInteger(index)||(!live&&id==="guide"))return s;
 const parts=rows(s,live),source=parts.top.includes(id)?"top":"bottom";
 const old=parts[source].indexOf(id);
 if(old<0)return s;
 const dest=parts[row];
 index=Math.max(0,Math.min(dest.length,index));
 parts[source].splice(old,1);
 if(source===row&&old<index)index--;
 parts[row].splice(index,0,id);
 let topCount=live?s.liveTop:4;
 if(live&&source!==row&&parts[row].length===5)topCount=row==="top"?5:4;
 const cap=row==="top"?topCount:(live?9:8)-topCount;
 if(parts[row].length>cap){
  if(row==="top"){
   const j=parts.top.at(-1)===id?parts.top.length-2:parts.top.length-1;
   parts.bottom.unshift(parts.top.splice(j,1)[0]);
  }else{
   const j=parts.bottom[0]===id?1:0;
   parts.top.push(parts.bottom.splice(j,1)[0]);
  }
 }
 const order=[...parts.top,...parts.bottom];
 if(live)return normalize({...s,order,liveTop:topCount});
 // Preserve the conditional Guide's row/position while moving normal controls.
 const prior=rows(s,true),guideRow=prior.top.includes("guide")?"top":"bottom",guideIndex=prior[guideRow].indexOf("guide");
 const next=[...order];next.splice((guideRow==="top"?0:4)+Math.min(4,guideIndex),0,"guide");
 return normalize({...s,order:next,liveTop:guideRow==="top"?5:4});
}
function customise(raw,id,value){
 const s=normalize(raw);if(!ids.includes(id))return s;
 const entry=style(value);if(Object.keys(entry).length)s.appearance[id]=entry;else delete s.appearance[id];
 return s;
}
return Object.freeze({ids,defaults,normalize,rows,move,customise,ink});
});
