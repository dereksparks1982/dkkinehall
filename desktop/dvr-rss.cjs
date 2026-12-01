"use strict";
/* DK Kinehall DVR RSS reader. No external XML engine and no arbitrary local URLs.
 * This reads public RSS/Atom feeds; its caller alone decides whether to add
 * any linked magnet to an opted-in torrent queue. */
const http=require("node:http"),https=require("node:https");
const dns=require("node:dns").promises;
const net=require("node:net");
const MAX_BYTES=1024*1024;
function validateFeedURL(value){
 if(typeof value!=="string"||value.length>2048||/[\x00-\x1f\x7f]/.test(value))throw Error("Invalid RSS feed address");
 let url;
 try{url=new URL(value);}catch(_){throw Error("Invalid RSS feed URL");}
 if(!["http:","https:"].includes(url.protocol)||!url.hostname||
    url.username||url.password||url.hash||net.isIP(url.hostname)||
    (url.port&&url.port!==(url.protocol==="https:"?"443":"80")))
  throw Error("RSS must use a public HTTP(S) feed hostname and a standard port");
 return url.href;
}
function publicIPv4(address){
 if(net.isIP(address)!==4)return false;
 const [a,b,c]=address.split(".").map(Number);
 return !(a===0||a===10||a===127||a>=224||
  a===100&&b>=64&&b<=127||a===169&&b===254||
  a===172&&b>=16&&b<=31||a===192&&(b===0||b===168)||
  a===198&&(b===18||b===19||b===51&&c===100)||
  a===203&&b===0&&c===113||a===192&&b===0&&c===2);
}
async function readPage(address){
 let current=validateFeedURL(address);
 const originHttps=current.startsWith("https:");
 for(let redirect=0;redirect<=3;redirect++){
  const url=new URL(current);
  const ips=await dns.lookup(url.hostname,{family:4,all:true});
  const selected=ips.find(x=>publicIPv4(x.address));
  if(!selected)throw Error("RSS server did not resolve to a public IPv4 address");
  const result=await new Promise((resolve,reject)=>{
   const transport=url.protocol==="https:"?https:http,parts=[];
   let size=0,settled=false;
   const fail=e=>{if(!settled){settled=true;reject(e);}};
   const req=transport.request(url,{
    method:"GET",agent:false,headers:{
     "User-Agent":"DK-Kinehall-RSS/1.0",
     "Accept":"application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9",
     "Accept-Encoding":"identity"
    },
    lookup:(_host,_opts,callback)=>callback(null,selected.address,4)
   },res=>{
    if([301,302,303,307,308].includes(res.statusCode)){
     const location=res.headers.location;res.resume();
     if(!location){fail(Error("RSS redirect missing location"));return;}
     if(!settled){settled=true;resolve({redirect:new URL(location,url).href});}
     return;
    }
    if(res.statusCode!==200){res.resume();fail(Error("RSS server returned HTTP "+res.statusCode));return;}
    res.on("data",chunk=>{
     size+=chunk.length;
     if(size>MAX_BYTES){req.destroy(Error("RSS feed exceeds 1 MiB"));return;}
     parts.push(chunk);
    });
    res.once("end",()=>{if(!settled){settled=true;resolve({body:Buffer.concat(parts).toString("utf8")});}});
    res.once("error",fail);res.once("aborted",()=>fail(Error("RSS response ended early")));
   });
   req.setTimeout(12000,()=>req.destroy(Error("RSS feed timed out")));
   req.once("error",fail);req.end();
  });
  if(result.body!==undefined)return result.body;
  current=validateFeedURL(result.redirect);
  if(originHttps&&!current.startsWith("https:"))throw Error("RSS feed cannot redirect from HTTPS to HTTP");
 }
 throw Error("RSS feed redirected too often");
}
function decode(value){
 return String(value||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
 .replace(/&(?:amp|lt|gt|quot|apos|#(?:x[0-9a-fA-F]+|[0-9]+));/g,entity=>{
  const known={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"};
  if(Object.hasOwn(known,entity))return known[entity];
  const hex=/^&#x/i.test(entity);
  const n=Number.parseInt(entity.slice(hex?3:2,-1),hex?16:10);
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?
   String.fromCodePoint(n):"";
 }).replace(/<[^>]*>/g,"").trim();
}
function tag(body,name){
 const pattern=new RegExp("<(?:[\\w.-]+:)?"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?"+name+"\\s*>","i");
 return decode(body.match(pattern)?.[1]||"");
}
function extractMagnet(body){
 const attribute=/(?:href|url)\s*=\s*(?:"([^"]{1,8192})"|'([^']{1,8192})')/gi;
 for(const match of body.matchAll(attribute)){
  const value=decode(match[1]||match[2]);
  if(value.startsWith("magnet:?"))return value.slice(0,8192);
 }
 const text=decode(body),match=text.match(/magnet:\?[^\s"'<>]{5,8192}/i);
 return match?match[0]:"";
}
function parseFeed(xml){
 if(typeof xml!=="string"||xml.length>MAX_BYTES||/<!DOCTYPE|<!ENTITY/i.test(xml))
  throw Error("Invalid or unsupported RSS XML document");
 if(!/<(?:rss|feed|rdf:RDF)\b/i.test(xml))throw Error("Feed does not contain RSS or Atom XML");
 const pattern=/<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)\s*>/gi;
 const items=[],seen=new Set();
 for(const match of xml.matchAll(pattern)){
  if(items.length>=100)break;
  const body=match[1],title=tag(body,"title").slice(0,240);
  const guid=(tag(body,"guid")||tag(body,"id")||tag(body,"link")||title).slice(0,500);
  if(!title||!guid||seen.has(guid))continue;
  seen.add(guid);
  items.push({key:guid,title,magnet:extractMagnet(body),published:(tag(body,"pubDate")||tag(body,"updated")||"").slice(0,120)});
 }
 return items;
}
async function fetchRSS(address){return parseFeed(await readPage(address));}
module.exports={validateFeedURL,publicIPv4,parseFeed,fetchRSS};