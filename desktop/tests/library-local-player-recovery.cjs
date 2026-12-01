"use strict";
// Regression: local movies and episodes must open the ORIGINAL Player even if
// the optional codec bridge fails; a failed initial load cannot strand Home.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const host=read("desktop/library-host.cjs");
const library=read("docs/library-home.js");
const style=read("docs/library-home.css");
const page=read("docs/library.html");
for(const script of [host,library])new vm.Script(script);
const source=(begin,end)=>{
  const start=host.indexOf(begin),stop=host.indexOf(end,start);
  assert(start>=0&&stop>start,"Expected original Player launch and disposal functions");
  return host.slice(start,stop);
};
const cleanup=source("function disposeFailedPlayer(view){","// One language preference");
const open=source("let playerOpenQueue=Promise.resolve();",
  "// Local playlist import is intentionally separate");
assert(open.includes('if(!showPage("player"))throw Error("Could not activate the player view")'));
assert(open.includes("disposeFailedPlayer(view)"));
assert(open.includes("let playerOpenQueue=Promise.resolve()"));
assert(open.includes("openPlayerUnlocked(id,external,settingsOnly)"));
assert(open.includes("playerOpenQueue=next.catch(()=>{})"));

assert(open.includes("isCrashed?.()"),"Crashed Player views are not reusable");
assert(open.includes("Native codec bridge unavailable; opening original player"));
assert(open.includes("view.webContents.loadFile(playerFile,options)"));
assert(open.includes('player.webContents.send("dk-library:selection",id)'));
assert(library.includes("await window.DKLibraryBridge.openPlayer(row.id)"));
assert(library.includes('node.setAttribute("role",error?"alert":"status")'));
assert(library.includes("libraryNoticeTimer=setTimeout"));
assert(style.includes("#libraryStatus.library-status.error"));
assert(style.includes("font-size:clamp(20px,2.2vw,28px)!important"));
assert(style.includes("color:#fff!important"));
assert(style.includes("background:#101827f5!important"));
assert(page.includes("library-home.css?v=20261201-playback-recovery1"));
assert(page.includes("library-home.js?v=20261201-playback-recovery1"));

function setup(){
  const views=[],failures=[],env={
    player:null,playerLoading:null,home:null,
    playerFile:"/app/docs/index.html",activePage:"library",
    scanActive:false,metadataRefreshing:false,maintenanceBusy:false,
    fs:{statSync:()=>({isFile:()=>true}),readFileSync:()=>"DKStandalone",existsSync:()=>true},
    path:{join:(...parts)=>parts.join("/")},app:{getAppPath:()=>"/app"},
    console:{error:(...args)=>failures.push(args.join(" "))},
    require:()=>({install:()=>{if(env.codecFails)throw Error("optional codec unavailable");}}),
    fileURLToPath:url=>url,codecFails:false,loadFails:false,loadFailsOnce:false,loadGate:null,
    WebContentsView:function(){
      const view={url:"",destroyed:false,webContents:null,setVisible(){}};
      view.webContents={
        setWindowOpenHandler(){},on(){},send(channel,id){view.lastCommand={channel,id};},
        isDestroyed:()=>view.destroyed,getURL:()=>view.url,
        close:()=>{view.destroyed=true;},
        loadFile:async(file,opts)=>{
          if(env.loadGate)await env.loadGate;
          if(env.loadFailsOnce){env.loadFailsOnce=false;throw Error("HTML loading failed once");}
          if(env.loadFails)throw Error("HTML loading failed");
          view.url="file:///app/docs/index.html";view.options=opts;
        }
      };
      views.push(view);return view;
    },
    resizePlayer(){},showPage:page=>{env.activePage=page;return true},
    installedWindow:()=>Boolean(env.player&&!env.player.webContents.isDestroyed())
  };
  env.home={isDestroyed:()=>false,webContents:{
    getLastWebPreferences:()=>({preload:"/app/preload.cjs"}),session:{}
  },contentView:{addChildView(view){view.attached=true;},removeChildView(view){view.attached=false;}}};
  const launch=Function("env","with(env){"+cleanup+open+"return openPlayer;}")(env);
  return {env,views,failures,launch};
}
(async()=>{
  const first=setup();first.env.codecFails=true;
  assert.equal(await first.launch("south-park-S06E06"),true);
  assert.equal(first.env.activePage,"player");
  assert.equal(first.views[0].options.query.libraryItem,"south-park-S06E06");
  assert(first.failures.some(message=>message.includes("Native codec bridge unavailable")));
  // Same persistent player view receives subsequent selections.
  await first.launch("south-park-S06E07");
  assert.equal(first.views.length,1);
  assert.deepEqual(first.views[0].lastCommand,
    {channel:"dk-library:selection",id:"south-park-S06E07"});

  const retry=setup();retry.env.loadFails=true;
  await assert.rejects(()=>retry.launch("south-park-S06E06"),/HTML loading failed/);
  assert.equal(retry.env.player,null);
  assert.equal(retry.views[0].destroyed,true);
  assert.equal(retry.views[0].attached,false);
  retry.env.loadFails=false;
  assert.equal(await retry.launch("south-park-S06E06"),true);
  assert.equal(retry.views.length,2);
  assert.equal(retry.env.activePage,"player");
  const crashed=setup();
  assert.equal(await crashed.launch("south-park-S06E06"),true);
  crashed.views[0].webContents.isCrashed=()=>true;
  crashed.env.activePage="library";
  assert.equal(await crashed.launch("south-park-S06E07"),true);
  assert.equal(crashed.views.length,2,"Crashed view must be recreated");
  assert.equal(crashed.views[0].destroyed,true,"Crashed view must be closed");
  assert.equal(crashed.views[1].options.query.libraryItem,"south-park-S06E07");
  // Reproduce the race: two episode requests before the first load finishes.
  // No duplicate view or loss of the second selection is permitted.
  const overlapping=setup();let finishFirstLoad;
  overlapping.env.loadGate=new Promise(resolve=>{finishFirstLoad=resolve;});
  const firstEpisode=overlapping.launch("south-park-S06E06");
  const secondEpisode=overlapping.launch("south-park-S06E07");
  for(let i=0;i<20&&!overlapping.views.length;i++)await Promise.resolve();
  assert.equal(overlapping.views.length,1,"Only one Player view may be created during a pending load");
  assert.equal(overlapping.views[0].url,"","Player document must still be loading");
  finishFirstLoad();
  assert.equal(await firstEpisode,true);
  assert.equal(await secondEpisode,true);
  assert.equal(overlapping.views.length,1,"Overlapping requests must reuse the original Player");
  assert.equal(overlapping.views[0].destroyed,false,"The initial view must not be discarded");
  assert.equal(overlapping.views[0].options.query.libraryItem,"south-park-S06E06");
  assert.deepEqual(overlapping.views[0].lastCommand,{
    channel:"dk-library:selection",id:"south-park-S06E07"
  },"The most recent episode request must reach the ready Player");
  // One failed load must not poison the serialized queue or block a newer
  // episode request from recovering the original Player view.
  const pendingRetry=setup();pendingRetry.env.loadFailsOnce=true;
  const rejectedLaunch=pendingRetry.launch("south-park-S06E06");
  const nextLaunch=pendingRetry.launch("south-park-S06E07");
  await assert.rejects(()=>rejectedLaunch,/HTML loading failed once/);
  assert.equal(await nextLaunch,true);
  assert.equal(pendingRetry.views.length,2);
  assert.equal(pendingRetry.views[0].destroyed,true);
  assert.equal(pendingRetry.views[1].options.query.libraryItem,"south-park-S06E07");
  console.log("Original local Player launch, codec fallback, concurrent episodes, failed-load queue recovery and crash retry PASS");
})().catch(error=>{console.error(error);process.exitCode=1;});
