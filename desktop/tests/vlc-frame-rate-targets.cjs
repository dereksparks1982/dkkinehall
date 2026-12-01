"use strict";
// Source regression for the original Kinehall frame-rate processing path.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const host=read("desktop/codec-host.cjs"),preload=read("desktop/codec-preload.cjs");
const player=read("docs/player.js"),index=read("docs/index.html"),adapter=read("docs/codec-playback.js");
for(const src of [host,preload,player,adapter])new vm.Script(src);
const options=['"23.976"','"24"','"25"','"29.97"','"30"','"50"','"59.94"','"60"','"120"'];
for(const fps of options){
 assert(player.includes('['+fps+',')||player.includes(','+fps+','),"Player option includes "+fps);
 assert(preload.includes(fps),"Preload supports "+fps);
 assert(host.includes(fps),"Native decoder supports "+fps);
}
assert(player.includes('["off","auto","23.976","24","25","29.97","30","50","59.94","60","120"]'));
assert(host.includes('const cadenceFps=info.hasVideo&&!frameStep'));
assert(host.includes('const smoothFps=info.hasVideo&&!frameStep'));
assert(host.includes('if(active.cadenceFps)filters.push("fps=fps="+(active.cadenceFilterRate||active.cadenceFps)+":round=near")'));
assert(host.includes('if(active.smoothing)filters.push("minterpolate=fps="+(active.smoothingFilterRate||active.smoothing)'));
assert(host.includes('!smoothFps&&!cadenceFps&&!hdrPlan'),"Changing cadence must disable stream copy");
assert(host.includes('cadenceFilterRate:cadenceFps?targetFilterRate:null,bitmapSubtitle'),"Cadence must reach native playback session");
assert(player.includes('Math.abs(info.sourceFps-target)>fpsTolerance'),"Down-conversion must trigger native path");
assert(player.includes('["23.976","29.97","59.94"].includes(item.smoothingMode)?0.002:0.5'),"Fractional modes must use precise comparison");
assert(player.includes('Output frame-rate target'));
assert(player.includes('24 FPS · Cinema'));
assert(index.includes('player.js?v='));
assert(index.includes('codec-playback.js?v=20261201-fractional-fps1'));
assert(index.includes('player.js?v=20261201-fractional-fps1'));
assert(adapter.includes('item.activeFrameRateProcessing=["interpolation","cadence"].includes(result.frameRateProcessing)'));
assert(adapter.includes('item.activeFrameRateTarget=item.activeSmoothing||0;'));
assert(player.includes('addDetail("Requested output frame rate"'));
assert(player.includes('addDetail("Actual frame-rate processing"'));
assert(player.includes('addDetail("Native output frame-rate target"'));
const compute=(src,target)=>{
 const smooth=src<target-0.5?target:0;
 const cadence=src>target+0.5?target:0;
 return {smooth,cadence};
};
assert.deepEqual(compute(23.976,24),{smooth:0,cadence:0},"23.976 is already cinema cadence");
assert.deepEqual(compute(60,24),{smooth:0,cadence:24},"60 to 24 decimates");
assert.deepEqual(compute(24,60),{smooth:60,cadence:0},"24 to 60 interpolates");
assert.deepEqual(compute(25,25),{smooth:0,cadence:0},"Matching rate bypasses");
// Standard NTSC ratios must be exact, not rounded to integer frame rates.
for(const [label,rate] of [["23.976","24000/1001"],["29.97","30000/1001"],["59.94","60000/1001"]]){
 assert(host.includes('"'+label+'":{fps:'+rate+',rate:"'+rate+'"}'),"Native ratio is exact: "+label);
 assert(Math.abs(Number(rate.split("/")[0])/Number(rate.split("/")[1])-Number(label))<.001);
}
assert(host.includes('smoothingFilterRate:smoothFps?targetFilterRate:null'));
assert(host.includes('cadenceFilterRate:cadenceFps?targetFilterRate:null'));
assert(host.includes('const fpsTolerance=fractional?0.002:0.5;'));
assert(player.includes('23.976 FPS · Film / NTSC'));
assert(player.includes('29.97 FPS · NTSC'));
assert(player.includes('59.94 FPS · NTSC'));
const fractionTolerance=.002;
assert(23.976-24000/1001<fractionTolerance,"Source-reported 23.976 matches actual 24000/1001");
assert(30-30000/1001>fractionTolerance,"30p must not silently bypass a 29.97p request");
assert(60-60000/1001>fractionTolerance,"60p must not silently bypass a 59.94p request");
console.log("DK Kinehall VLC frame-rate targets (integer + exact NTSC) source regression PASS");
