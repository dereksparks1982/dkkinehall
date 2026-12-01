"use strict";
/* Single-interface DVR regression, independent of live network and hardware. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const src=read("docs/dvr-center.js"),css=read("docs/dvr-center.css");
const libraryCSS=read("docs/library-home.css"),html=read("docs/library.html");
new vm.Script(src);
assert(html.includes("dvr-center.js?v=20261201-open-repair9"));
assert(html.includes("dvr-center.css?v=20261201-page-fit8"));
assert(css.includes(".dk-dvr-table-area")&&css.includes(".dk-dvr-inspector"));
assert(css.includes(".dk-dvr-splitter")&&src.includes("setPointerCapture"));
assert(libraryCSS.includes("max-height:var(--dk-nav-height)!important"));
assert(libraryCSS.includes("white-space:nowrap!important"));
assert(libraryCSS.includes("grid-template-rows:minmax(0,1fr)!important"),"DVR does not reserve hidden topbar");
assert(libraryCSS.includes("grid-row:1!important"),"DVR content starts in first grid row");
assert(src.indexOf("function resetWindowSize(){")<src.indexOf("function init(){"),"Reset is callable by DVR open");

assert(src.includes('bridge.dvrCenter("status")')&&src.includes('bridge.liveTvDVR("status")'));
assert(src.includes('command("file-priority"')&&src.includes('tvCommand("cancel",job.id)'));
assert(src.includes('tvCommand("remove-job",job.id)'),"Finished TV history can be cleared without deleting media");
assert(read("desktop/library-host.cjs").includes('action==="remove-job"'),"Native TV history-only action exists");
assert(!src.includes("innerHTML"),"Never inject filename or torrent metadata as HTML");
assert(src.includes('previewLinks.set(job.id,response.url)'),"P2P preview URL preserved in unified inspector");
assert(src.includes('command("stream-stop",{id:job.id})'),"P2P local preview can be stopped");

class Node {
 constructor(tag){
  this.tagName=tag;this.children=[];this.className="";this.dataset={};this.attributes={};
  this.style={setProperty:()=>{},removeProperty:()=>{}};this.hidden=false;this.parentElement=null;
  this.events={};this.textContent="";this.value="";
  this.classList={add:()=>{},remove:()=>{},contains:()=>false};
 }
 append(...items){for(const item of items){this.children.push(item);if(item&&typeof item==="object")item.parentElement=this;}}
 replaceChildren(...items){this.children=[];this.append(...items);}
 after(item){this.parentElement?.append(item);}
 contains(item){if(!item)return false;if(this===item)return true;return this.children.some(x=>typeof x==="object"&&x.contains(item));}
 setAttribute(name,value){this.attributes[name]=String(value);}
 getAttribute(name){return this.attributes[name];}
 addEventListener(event,callback){this.events[event]=callback;}
 closest(selector){for(let p=this;p;p=p.parentElement)if(p.className?.split(" ").includes(selector.slice(1)))return p;return null;}
 querySelectorAll(selector){
  const items=[];const visit=n=>{for(const child of n.children)if(child&&typeof child==="object"){items.push(child);visit(child);}};visit(this);
  if(selector==="[data-dvr-action]")return items.filter(x=>x.dataset.dvrAction);
  if(selector==="[data-dvr-filter]")return items.filter(x=>x.dataset.dvrFilter);
  if(selector==="[data-sort]")return items.filter(x=>x.dataset.sort);
  if(selector==="[data-dvr-custom-label]")return items.filter(x=>x.dataset.dvrCustomLabel);
  if(selector.startsWith("."))return items.filter(x=>x.className?.split(" ").includes(selector.slice(1)));
  return [];
 }
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);}
 getBoundingClientRect(){return {width:900,height:600};}
 matches(){return false;}
 setPointerCapture(){}
 hasPointerCapture(){return false;}
}
const findClass=(node,name)=>{
 if(node.className?.split(" ").includes(name))return node;
 for(const child of node.children)if(typeof child==="object"){const value=findClass(child,name);if(value)return value;}
 return null;
};
const main=new Node("main"),status=new Node("p"),tvTab=new Node("button");main.append(status);
const elements={libraryStatus:status,libraryLiveTV:tvTab};
tvTab.click=()=>{};
const document={createElement:tag=>new Node(tag),getElementById:id=>elements[id]||null,activeElement:null};
const downloadStatus={
 engines:{youtube:true,p2p:true},folder:"/tmp/example",jobs:[
  {id:"a",kind:"youtube",name:"Example video",state:"downloading",progress:42,added:Date.now(),speed:1700,total:10000,downloaded:4200},
  {id:"b",kind:"p2p",name:"Example torrent",state:"seeding",progress:100,added:Date.now()-2000,uploadSpeed:1000,peers:3,seeds:4,
   files:[{index:0,path:"example.mkv",size:12345,video:true}]}
 ]
};
const tvStatus={jobs:[{id:"t1",name:"Local TV",title:"Recorded show",state:"scheduled",start:Math.floor(Date.now()/1000)+3600,end:Math.floor(Date.now()/1000)+7200}],series:[]};
const calls=[];
const bridge={
 internalPages:true,dvrCenter:async(action,value)=>{calls.push(["dvr",action,value]);return action==="status"?downloadStatus:{ok:true};},
 liveTvDVR:async(action,value)=>{calls.push(["tv",action,value]);return action==="status"?tvStatus:{ok:true};},
 onDVRIncoming:()=>{},onDVRChanged:()=>{}
};
const window={DKLibraryBridge:bridge,DKLiveTV:{close:()=>{}},dispatchEvent:()=>{},addEventListener:()=>{}};
vm.runInNewContext(src,{window,document,Event:class Event{},setInterval:()=>1,clearInterval:()=>{}},{timeout:5000});
(async()=>{
 window.DKDVR.open();
 await new Promise(setImmediate);
 const panel=findClass(main,"dk-dvr-center"),table=findClass(panel,"dk-dvr-table");
 const tbody=table.children.find(x=>x.tagName==="tbody"),inspector=findClass(panel,"dk-dvr-inspector");
 assert(panel&&!panel.hidden);
 assert.equal(tbody.children.length,3,"One table has yt-dlp, P2P and scheduled TV");
 assert(tbody.children.every(row=>row.children.length===11),"All job types share columns");
 assert(inspector.children.length>=3,"One inspector is mounted");
 const tvRow=tbody.children.find(x=>x.dataset.job==="tv:t1");
 tvRow.events.click();
 assert.equal(findClass(panel,"dk-dvr-table").children.find(x=>x.tagName==="tbody").children.filter(x=>x.attributes["aria-selected"]==="true").length,1);
 const stop=panel.querySelectorAll("[data-dvr-action]").find(x=>x.dataset.dvrAction==="stop");
 assert.equal(stop.disabled,false,"Scheduled TV is cancellable");
 stop.events.click();await new Promise(setImmediate);
 assert(calls.some(([engine,action,id])=>engine==="tv"&&action==="cancel"&&id==="t1"),"Stop uses existing TV cancellation API");
 const footer=findClass(panel,"dk-dvr-footer");
 assert.equal(footer.children.length,3,"Transfer totals and engine status are visible");
 window.DKDVR.close();
 // Regression: open() must never call an init-local function.
 assert.doesNotThrow(()=>window.DKDVR.open(),"DVR must reopen without ReferenceError");
 assert.equal(panel.hidden,false,"Reopened DVR is visible");
 assert.equal(panel.dataset.dvrUserSize,undefined,"Opening restores page-fit sizing");
 window.DKDVR.close();
 console.log("DK DVR unified classic manager: open/reopen and mixed-job UI PASS");
})().catch(e=>{console.error(e);process.exitCode=1;});
