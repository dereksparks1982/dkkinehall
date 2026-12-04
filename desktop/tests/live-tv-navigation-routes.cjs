"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=n=>fs.readFileSync(path.join(__dirname,"../../docs",n),"utf8");
const source=read("live-tv.js");
const play=source.slice(source.indexOf("async function play(row){"),source.indexOf("let playingStationKey="));
const metro=source.slice(source.indexOf("function matchesTunedTV("),source.indexOf("function bindPreviewAudio("));
const run=new Function("bridge","trace","playing","radio","assert", "let busy=false,serial=1,metroTuning=false,active=true,guideVideoPending=null,guideVideoState=null,guideSelected=null,recent=[];const builtinRows={us:[],state:[],free:[]},imported=[],directory=[],logoCache=new Map();const report=()=>{},setBusy=x=>busy=x,epoch=x=>x===serial,logo=()=>'',validURL=()=>false,paintGuideVideo=()=>{},entryKey=r=>r.id||r.url,guideInfo=()=>({}),refreshStationStatus=async()=>{},write=()=>{},revealMetroGuide=(r,radio)=>trace.push(['guide',r,radio]);\n"+play+"\n"+metro+"\nreturn {play,playMetroTV};");
async function main(){
 for(const same of [false,true]){
  const trace=[],row={kind:"url",url:"https://example.invalid/channel",name:"Test channel"},target={kind:"url",value:row.url,name:row.name};
  const playing=same?{liveChannel:true,radio:false,tuned:target}:null;
  const bridge={metroNowPlaying:async()=>playing,liveTvPlay:async(...a)=>trace.push(["tune",...a]),showPlayer:async()=>trace.push(["player"]),metroTVPreview:async()=>{}};
  const api=run(bridge,trace,playing,false,assert);
  await api.play(row);
  assert.equal(trace.length,1);
  assert.equal(trace[0][0],same?"player":"tune");
  if(!same)assert.equal(trace[0].at(-1),false);
  trace.length=0;
  await api.playMetroTV(target);
  assert.equal(trace[0][0],"guide");
  assert.equal(trace.length,same?1:2);
  if(!same){assert.equal(trace[1][0],"tune");assert.equal(trace[1].at(-1),true);}
 }
 assert.match(read("experimental.js"),/if\(id==="libraryLiveTV"\)\{const row=displayed&&tvPreview\?\.ready/);
 assert.match(read("metro-sidebar.js"),/if\(id==="libraryLiveTV"\)\{if\(preview\?\.ready\)/);
 console.log("Watch Live normal Player, tile Guide mini Player, and already-tuned reuse: PASS");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
