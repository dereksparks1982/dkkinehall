"use strict";
/* Incremental XMLTV selection for large regional guides.
 * Never send a multi-hundred-MB XML document through Electron IPC.
 * Only complete <channel> and <programme> elements for requested services
 * are retained. No XML entities, DTDs, external URLs or scripts are executed.
 */
const {createGunzip}=require("node:zlib");
const {StringDecoder}=require("node:string_decoder");
const LETTERS=/[^a-z0-9]/gi;
const normalize=value=>String(value||"").replace(/@[^@]+$/,"").replace(/\.(?:us_locals\d+|[a-z]{2}\d*)$/i,"").replace(LETTERS,"").toUpperCase();
const decodeLabel=s=>String(s||"").replace(/&(?:amp|quot|apos|lt|gt);/gi,m=>({"&amp;":"&","&quot;":'"',"&apos;":"'","&lt;":"<","&gt;":">"})[m.toLowerCase()]||m);
const attr=(tag,name)=>new RegExp("\\b"+name+"\\s*=\\s*[\"']([^\"']+)[\"']","i").exec(tag)?.[1]||"";
function picker(names){
 const keep=new Set((Array.isArray(names)?names:[]).filter(x=>typeof x==="string"&&x.length<=100).map(normalize).filter(x=>x.length>=3));
 let pending="",matches=0,channels=[],events=[],ids=new Set(),size=0,tooLarge=false;
 function push(piece){
  size+=Buffer.byteLength(piece);
  if(size>24*1024*1024)throw Error("Selected programme listings exceed 24 MB");
 }
 function feed(chunk){
  pending+=chunk;
  if(pending.length>2*1024*1024)throw Error("Individual XMLTV entry too large");
  while(pending){
   const found=/<(channel|programme)\b/i.exec(pending);
   if(!found){pending=pending.slice(-24);return;}
   if(found.index)pending=pending.slice(found.index);
   const kind=found[1].toLowerCase(),endTag="</"+kind+">",end=pending.toLowerCase().indexOf(endTag);
   if(end<0)return;
   const endOfEntry=end+endTag.length,fragment=pending.slice(0,endOfEntry);
   pending=pending.slice(endOfEntry);
   const start=fragment.slice(0,Math.min(1024,fragment.indexOf(">")+1));
   if(kind==="channel"){
    const id=attr(start,"id");
    const labels=[id,...[...fragment.matchAll(/<display-name\b[^>]*>([^<]{1,200})<\/display-name>/gi)].map(m=>m[1])];
    if(id&&labels.some(value=>keep.has(normalize(decodeLabel(value))))){
     ids.add(id);push(fragment);channels.push(fragment);matches++;
    }
   }else{
    const id=attr(start,"channel");
    if(ids.has(id)){
     const stamp=attr(start,"stop"),m=/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4}|Z)?$/.exec(stamp.trim());
     if(m){const tz=m[7],offset=tz&&tz!=="Z"?(tz[0]==="-"?-1:1)*(Number(tz.slice(1,3))*60+Number(tz.slice(3))):0;const end=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0))-offset*60000;if(end<Date.now()-3600000)continue;}
     push(fragment);events.push(fragment);
    }
   }
  }
 }
 return {feed,finish:()=>({text:'<?xml version="1.0" encoding="UTF-8"?><tv>'+channels.join("")+events.join("")+"</tv>",channels:matches,programmes:events.length})};
}
async function extract(response,{names=[],gzip=false,maxCompressed=128*1024*1024,maxExpanded=1024*1024*1024}={}){
 const chosen=picker(names);const decoder=new StringDecoder("utf8");
 let compressed=0,expanded=0;
 const onChunk=chunk=>{compressed+=chunk.length;if(compressed>maxCompressed)response.destroy(Error("Compressed XMLTV guide exceeds limit"));};
 response.on("data",onChunk);
 const readable=gzip?response.pipe(createGunzip()):response;
 try{
  for await(const chunk of readable){
   expanded+=chunk.length;
   if(expanded>maxExpanded)throw Error("Expanded XMLTV guide exceeds limit");
   chosen.feed(decoder.write(chunk));
  }
  chosen.feed(decoder.end());
  const result=chosen.finish();
  if(!result.channels)throw Error("Guide downloaded but none of the requested stations matched");
  return result;
 }finally{response.off("data",onChunk);if(gzip)readable.destroy();}
}
module.exports={normalize,picker,extract};
