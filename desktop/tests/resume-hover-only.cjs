"use strict";
const assert=require("node:assert/strict");
const {attach,clear,promptAt}=require("../../docs/metro-media-preview.js");
class Node {
 constructor(){this.events=new Map();this.attrs=new Map();this.hover=false;this.isConnected=true;this.paused=true;this.muted=true;this.volume=0;this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x)};}
 addEventListener(k,fn){if(!this.events.has(k))this.events.set(k,new Set());this.events.get(k).add(fn);}
 removeEventListener(k,fn){this.events.get(k)?.delete(fn);}
 emit(k,event={}){for(const fn of this.events.get(k)||[])fn(event);}
 matches(){return this.hover;}
 getClientRects(){return [1];}
 getBoundingClientRect(){return {width:100};}
 getAttribute(k){return this.attrs.get(k)||null;}
 setAttribute(k,v){this.attrs.set(k,v);}
 hasAttribute(k){return this.attrs.has(k);}
 removeAttribute(k){this.attrs.delete(k);}
 set src(v){this.setAttribute("src",v);}
 prepend(n){this.child=n;}
 remove(){}
 load(){}
 pause(){this.paused=true;}
 async play(){this.paused=false;this.emit("playing");}
}
(async()=>{
 const windowNode=new Node(),documentNode=new Node(),media=[];
 global.window=windowNode;global.document=documentNode;documentNode.hidden=false;documentNode.createElement=()=>{const v=new Node();media.push(v);return v;};
 const calls=[];let position=500,releaseGrant=null;
 global.DKLibraryStore={item:async()=>({id:"movie",nativePath:"/movie.mp4",position}),updateProgress:()=>{throw Error("Preview wrote history");}};
 global.DKLibraryBridge={metroNowPlaying:async()=>({id:"movie",playing:true}),metroTileMedia:async(action,row)=>{calls.push([action,row]);if(action==="resume"&&releaseGrant)return new Promise(resolve=>releaseGrant=resolve);return action==="resume"?{token:"grant",src:"http://local/preview"}:true;}};
 const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
 assert.equal(promptAt,180);
 const tile=new Node(),item={key:"movie",selection:{local:{id:"movie"}}};
 attach(tile,"resume",item);await settle();assert.equal(calls.length,0,"no decoder without hover");
 tile.hover=true;tile.emit("pointerenter");await settle();assert.equal(calls[0][1].position,500,"same title in hidden Player must not veto hover");assert.equal(media[0].muted,false);assert.equal(media[0].paused,false);assert.ok(tile.classes.has("dk-resume-preview-playing"));
 tile.hover=false;tile.emit("pointerleave");await settle();assert.ok(media[0].paused&&media[0].muted);assert.ok(!tile.classes.has("dk-resume-preview-playing"));assert.ok(calls.some(c=>c[0]==="close"));
 position=500;tile.hover=true;tile.emit("pointerenter");await settle();assert.equal(calls.filter(c=>c[0]==="resume").at(-1)[1].position,500);
 tile.hover=false;tile.emit("pointerleave");await settle();
 releaseGrant=true;tile.hover=true;tile.emit("pointerenter");await settle();assert.equal(typeof releaseGrant,"function");tile.hover=false;tile.emit("pointerleave");releaseGrant({token:"late",src:"http://local/late"});await settle();assert.ok(calls.some(c=>c[0]==="close"&&c[1].token==="late"));assert.ok(media[0].paused);
 await clear(tile);console.log("Hover-only decoder, hidden Player same-title case, audio, resume snapshot, late grant cleanup and 180-second prompt threshold passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
