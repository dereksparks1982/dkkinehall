/* Blu-ray authored chapter directory: only expose known marks/counts. */
(function(root,factory){"use strict";const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKBlurayChapterBrowser=api;})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
function chapters(row){
 if(!row)return [];
 const count=Number.isInteger(row.chapterCount)&&row.chapterCount>0?Math.min(999,row.chapterCount):0;
 const marks=Array.isArray(row.chapters)?row.chapters:[];
 // Never repair malformed or missing marks by sorting/deduplicating: doing
 // so can silently assign a different authored chapter to a timestamp.
 const valid=Number.isFinite(row.duration)&&row.duration>0&&marks.length>0&&marks.length<=999&&marks[0]===0&&marks.every((n,i)=>Number.isFinite(n)&&n>=0&&n<row.duration&&(i===0||n>marks[i-1]));
 if(valid&&(!count||count===marks.length))return marks.map((seconds,i)=>({number:i+1,seconds}));
 if(count)return Array.from({length:count},(_,i)=>({number:i+1,seconds:null}));
 return [];
}
function clock(value){if(!Number.isFinite(value)||value<0)return "";const n=Math.floor(value);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");}
// Keep unparsed playlist IDs available, but do not invent their running time.
function playlists(rows,available,query="",order="number",selected=""){
 const byId=new Map();
 for(const n of Array.isArray(available)?available:[])if(Number.isInteger(n)&&n>=0&&n<=99999)byId.set(n,{playlist:n,duration:null,chapterCount:null});
 for(const r of Array.isArray(rows)?rows:[])if(r&&Number.isInteger(r.playlist)&&r.playlist>=0&&r.playlist<=99999)byId.set(r.playlist,{...r,duration:Number.isFinite(r.duration)&&r.duration>0?r.duration:null,chapterCount:Number.isInteger(r.chapterCount)&&r.chapterCount>0?Math.min(999,r.chapterCount):chapters(r).length||null});
 const q=String(query||"").trim().toLowerCase().slice(0,80);
 const result=[...byId.values()].filter(r=>!q||String(r.playlist).includes(q)||String(r.playlist).padStart(5,"0").includes(q)||clock(r.duration).includes(q)||String(r.playlist)===String(selected));
 const duration=r=>r.duration??-1,chapterCount=r=>r.chapterCount??-1;
 result.sort((a,b)=>(order==="duration"?duration(b)-duration(a):order==="chapters"?chapterCount(b)-chapterCount(a):0)||a.playlist-b.playlist);
 return result;
}
return Object.freeze({chapters,clock,playlists});
});
