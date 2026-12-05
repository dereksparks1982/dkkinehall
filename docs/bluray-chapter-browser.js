/* Blu-ray authored chapter directory: only expose known marks/counts. */
(function(root,factory){"use strict";const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKBlurayChapterBrowser=api;})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
function chapters(row){
 if(!row||!Number.isFinite(row.duration)||row.duration<=0)return [];
 const count=Number.isInteger(row.chapterCount)&&row.chapterCount>0?Math.min(999,row.chapterCount):0;
 const marks=Array.isArray(row.chapters)?[...new Set(row.chapters.filter(n=>Number.isFinite(n)&&n>=0&&n<row.duration))].sort((a,b)=>a-b).slice(0,999):[];
 // A mark at zero establishes an unambiguous first authored chapter.
 // If it is absent, do not assume a backend chapter index from a mark.
 if(marks.length&&marks[0]===0&&(!count||count===marks.length))return marks.map((seconds,i)=>({number:i+1,seconds}));
 if(count)return Array.from({length:count},(_,i)=>({number:i+1,seconds:null}));
 return [];
}
function clock(value){if(!Number.isFinite(value)||value<0)return "";const n=Math.floor(value);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");}
return Object.freeze({chapters,clock});
});
