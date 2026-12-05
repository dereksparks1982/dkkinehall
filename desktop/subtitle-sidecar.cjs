"use strict";
/* Additive VLC-style adjacent subtitles for the existing native source grant.
 * Only files beside the selected video are considered. No recursive search,
 * no remote requests, no media writes, and no arbitrary renderer paths.
 */
const fs=require("node:fs"),path=require("node:path");
const MAX_BYTES=1536*1024,MAX_ENTRIES=6000;
const formats=new Set(["srt","vtt","sbv","ttml","dfxp","smi","sami","mpl","mpl2","lrc","ass","ssa","pjs","aqt","mpsub","rt","jss","vplayer","utf","webvtt","sub","xml"]);
const languageCodes=new Set(["en","eng","english","en-us","en-gb","fr","fra","french","es","spa","spanish","de","ger","german","it","ita","pt","por","ru","rus","ja","jpn","ko","kor","zh","chi","ar","ara","und"]);
function choose(video,names){
 if(typeof video!=="string"||!path.isAbsolute(video)||!Array.isArray(names))return [];
 const stem=path.basename(video,path.extname(video)).toLowerCase();
 if(!stem||stem.length>220)return [];
 const ranked=[];
 for(const name of names.slice(0,MAX_ENTRIES)){
  if(typeof name!=="string"||name.includes("/")||name.includes("\\")||name.length>255)continue;
  const lower=name.toLowerCase(),prefix=stem+".";
  if(!lower.startsWith(prefix))continue;
  const tail=lower.slice(prefix.length),parts=tail.split(".");
  const ext=parts.pop();if(!formats.has(ext))continue;
  if(parts.length>3||parts.some(x=>!languageCodes.has(x)&&!["forced","sdh","cc","hi","default"].includes(x)))continue;
  const isEnglish=parts.some(p=>["en","eng","english","en-us","en-gb"].includes(p));
  const extensionRank={srt:0,vtt:1,ass:2,ssa:3,sbv:4,ttml:5,dfxp:6,smi:7,sami:8,mpl:9,mpl2:10,lrc:11,pjs:12,aqt:13,mpsub:14,rt:15,jss:16,vplayer:17,utf:18,webvtt:19,sub:20,xml:21}[ext];
  const score=(parts.length===0?0:isEnglish?1:2)*100+extensionRank+(parts.length?parts.length:0);
  ranked.push({name,language:parts.find(p=>languageCodes.has(p))||"und",score});
 }
 return ranked.sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name)).slice(0,12);
}
// A selected video's own directory wins. If it has no matching subtitle,
 // also check conventional one-level folders, never recursive media scans.
// .sub can be a binary VobSub stream and .xml can be unrelated metadata.
// Recognise only supported text signatures before offering these sidecars.
function ambiguousTextSubtitle(name,bytes){
 const ext=path.extname(name).toLowerCase();
 if(ext!==".sub"&&ext!==".xml")return true;
 let sample;
 if(bytes.length>=4&&((bytes[0]===255&&bytes[1]===254&&bytes[2]===0&&bytes[3]===0)||(bytes[0]===0&&bytes[1]===0&&bytes[2]===254&&bytes[3]===255))){
  const le=bytes[0]===255,chars=[];for(let i=4;i+3<Math.min(bytes.length,65536);i+=4){const cp=le?bytes.readUInt32LE(i):bytes.readUInt32BE(i);if(cp>0x10ffff||cp>=0xd800&&cp<=0xdfff)return false;chars.push(String.fromCodePoint(cp));}sample=chars.join("");
 }else if(bytes[0]===255&&bytes[1]===254)sample=bytes.subarray(2,65536).toString("utf16le");
 else if(bytes[0]===254&&bytes[1]===255){const end=Math.min(bytes.length,65536)&~1;sample=Buffer.from(bytes.subarray(2,end)).swap16().toString("utf16le");}
 else sample=bytes.subarray(0,65536).toString("latin1");
 if(sample.includes("\0"))return false;
 if(ext===".xml")return !/<!DOCTYPE|<!ENTITY/i.test(sample)&&/<(?:[\w.-]+:)?tt(?:\s|>)/i.test(sample)&&/(?:http:\/\/www\.w3\.org\/ns\/ttml|http:\/\/www\.w3\.org\/2006\/10\/ttaf1)/i.test(sample);
 return /^\s*(?:\{\d+\}\{\d+\}|FORMAT\s*=|\d+:[0-5]\d:[0-5]\d[:=;]|\d+:\d{2}:\d{2}[.,]\d{1,3}\s*,\s*\d+:\d{2}:\d{2}[.,]\d{1,3})/im.test(sample);
}
async function readCandidates(video,directory,names,results,seen){
 for(const candidate of choose(video,names)){
  if(results.length>=8||results.reduce((n,r)=>n+r.data.length,0)>=5*1024*1024)break;
  if(seen.has(candidate.name.toLowerCase()))continue;
  const filename=path.join(directory,candidate.name);
  let file;
  try{
   file=await fs.promises.open(filename,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
   const stat=await file.stat();
   if(!stat.isFile()||stat.size<1||stat.size>MAX_BYTES)continue;
   const content=Buffer.alloc(stat.size);
   let offset=0;
   while(offset<content.length){
    const result=await file.read(content,offset,content.length-offset,offset);
    if(!result.bytesRead)break;
    offset+=result.bytesRead;
   }
   if(offset===content.length&&ambiguousTextSubtitle(candidate.name,content)){const data=content.toString("base64");if(results.length&&results.reduce((n,r)=>n+r.data.length,0)+data.length>5*1024*1024)continue;results.push({name:candidate.name,language:candidate.language,data});seen.add(candidate.name.toLowerCase());}
  }catch(_){/* Inaccessible or changed sidecars must never block video. */}
  finally{if(file)await file.close().catch(()=>{});}
 }
 return null;
}
async function read(video){
 if(typeof video!=="string"||!path.isAbsolute(video)||video.length>4096)throw Error("Selected video required");
 const directory=path.dirname(video),entries=await fs.promises.readdir(directory,{withFileTypes:true});
 if(entries.length>MAX_ENTRIES)return null;
 const results=[],seen=new Set();
 await readCandidates(video,directory,entries.filter(entry=>entry.isFile()).map(entry=>entry.name),results,seen);
 // Only actual child directories are accepted; directory symlinks and deeper
 // trees are deliberately ignored. Original basename and 1.5 MiB limits apply.
 const folders=entries.filter(entry=>entry.isDirectory()&&/^(?:subs|subtitles)$/i.test(entry.name))
  .sort((a,b)=>Number(!/^subs$/i.test(a.name))-Number(!/^subs$/i.test(b.name))||
    a.name.localeCompare(b.name)).slice(0,4);
 for(const folder of folders){
  const child=path.join(directory,folder.name);
  try{
   const stat=await fs.promises.lstat(child);
   if(!stat.isDirectory()||stat.isSymbolicLink())continue;
   const names=await fs.promises.readdir(child,{withFileTypes:true});
   if(names.length>MAX_ENTRIES)continue;
   await readCandidates(video,child,names.filter(entry=>entry.isFile()).map(entry=>entry.name),results,seen);
  }catch(_){/* Missing or unreadable subtitle folders are optional. */}
 }
 return results.length?{...results[0],alternatives:results.slice(1)}:null;
}
module.exports={choose,read,MAX_BYTES,ambiguousTextSubtitle};
