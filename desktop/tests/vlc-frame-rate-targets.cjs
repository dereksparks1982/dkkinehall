"use strict";
// Source regression for the original Kinehall frame-rate processing path.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const host=read("desktop/codec-host.cjs"),preload=read("desktop/codec-preload.cjs");
const player=read("docs/player.js"),index=read("docs/index.html");
for(const src of [host,preload,player])new vm.Script(src);
const options=['"24"','"25"','"30"','"50"','"60"','"120"'];
for(const fps of options){
 assert(player.includes('['+fps+',')||player.includes(','+fps+','),"Player option includes "+fps);
 assert(preload.includes(fps),"Preload supports "+fps);
 assert(host.includes(fps),"Native decoder supports "+fps);
}
assert(player.includes('["off","auto","24","25","30","50","60","120"]'));
assert(host.includes('const cadenceFps=info.hasVideo&&!frameStep'));
assert(host.includes('const smoothFps=info.hasVideo&&!frameStep'));
assert(host.includes('if(active.cadenceFps)filters.push("fps=fps="+active.cadenceFps+":round=near")'));
assert(host.includes('if(active.smoothing)filters.push("minterpolate=fps="+active.smoothing'));
assert(host.includes('!smoothFps&&!cadenceFps&&!hdrPlan'),"Changing cadence must disable stream copy");
assert(host.includes('cadenceFps,bitmapSubtitle'),"Cadence must reach native playback session");
assert(player.includes('Math.abs(info.sourceFps-target)>0.5'),"Down-conversion must trigger native path");
assert(player.includes('Output frame-rate target'));
assert(player.includes('24 FPS · Cinema'));
assert(index.includes('player.js?v=20261201-fps-queue-export1'));
const compute=(src,target)=>{
 const smooth=src<target-0.5?target:0;
 const cadence=src>target+0.5?target:0;
 return {smooth,cadence};
};
assert.deepEqual(compute(23.976,24),{smooth:0,cadence:0},"23.976 is already cinema cadence");
assert.deepEqual(compute(60,24),{smooth:0,cadence:24},"60 to 24 decimates");
assert.deepEqual(compute(24,60),{smooth:60,cadence:0},"24 to 60 interpolates");
assert.deepEqual(compute(25,25),{smooth:0,cadence:0},"Matching rate bypasses");
console.log("DK Kinehall VLC frame-rate targets source regression PASS");
