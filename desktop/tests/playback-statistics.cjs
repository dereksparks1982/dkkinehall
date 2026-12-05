"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const stats=require("../../docs/playback-statistics.js");

const item={id:"current"},other={id:"next"};
let total=100,dropped=2,paused=false;
const media={
 currentTime:21,duration:90,ended:false,seeking:false,readyState:4,networkState:2,
 videoWidth:1920,videoHeight:1080,playbackRate:1,
 buffered:{length:2,start:i=>[0,20][i],end:i=>[12,25][i]},
 getVideoPlaybackQuality:()=>({totalVideoFrames:total,droppedVideoFrames:dropped,corruptedVideoFrames:0})
};
Object.defineProperty(media,"paused",{get:()=>paused});
const tracker=stats.createTracker();
const first=tracker.sample(media,item,{},1000);
assert.equal(first.state,"Playing");
assert.equal(first.ahead,4);
assert.equal(first.bufferedSeconds,17);
assert.equal(first.ranges,2);
assert.equal(first.decodedFps,null,"First sample must never invent FPS");
assert.equal(first.totalFrames,100);
assert.equal(first.droppedFrames,2);
assert.equal(first.measuredBps,null,"Unavailable network bitrate must not report zero");

total=130;dropped=3;
const second=tracker.sample(media,item,{streamStats:{measuredBps:5e6,selectedBitrate:3e6}},2000);
assert.equal(second.decodedFps,30);
assert.equal(second.totalFrames,130);
assert.equal(second.droppedFrames,3);
assert.equal(second.measuredBps,5000000);
assert.equal(second.selectedBitrate,3000000);
paused=true;
const third=tracker.sample(media,item,{},3000);
assert.equal(third.state,"Paused");
assert.equal(third.decodedFps,0);

tracker.record(item,"waiting",3100);
tracker.record(item,"waiting",3200);
tracker.record(item,"stalled",3250);
const counted=tracker.sample(media,item,{},4000);
assert.equal(counted.waits,1,"Repeated waiting events must be rate-limited");
assert.equal(counted.stalls,1);
const switched=tracker.sample(media,other,{},5000);
assert.equal(switched.waits,0);
assert.equal(switched.stalls,0);
assert.equal(switched.decodedFps,null,"FPS must reset on new media");
assert.equal(tracker.sample(media,other,{streamStats:{measuredBps:-1}},6000).measuredBps,null);

const session=stats.createTracker(),sessionItem={playbackEpoch:1};
paused=false;total=100;dropped=2;
session.sample(media,sessionItem,{streamStats:{measuredBps:1e6}},1000);
total=130;dropped=3;
const measured=session.sample(media,sessionItem,{streamStats:{measuredBps:4e6,decoder:{hardware:"vaapi",speed:1.2},adaptiveSwitches:2,datagramDrops:0}},2000);
assert.equal(measured.averageFps,30);
assert.equal(measured.playing,1);
assert.equal(measured.peakBps,4e6);
assert.equal(measured.dropPercent,300/130);
assert.equal(measured.decoderHardware,"vaapi");
assert.equal(measured.datagramDrops,0);
session.suspend();
assert.equal(session.sample(media,sessionItem,{},3000).observed,1);
sessionItem.playbackEpoch++;
assert.equal(session.sample(media,sessionItem,{},4000).observed,0);
session.reset();
assert.equal(session.sample(media,sessionItem,{},5000).averageFps,null);

const notReported=stats.videoQuality({getVideoPlaybackQuality(){throw Error("not implemented");}});
assert.equal(notReported.totalFrames,null);
assert.equal(notReported.droppedFrames,null);
const fallback=stats.videoQuality({webkitDecodedFrameCount:80,webkitDroppedFrameCount:4});
assert.equal(fallback.totalFrames,80);
assert.equal(fallback.droppedFrames,4);
assert.deepEqual(stats.bufferedPosition({buffered:{length:1,start(){throw Error("bad range");},end(){return 5;}}},2),
 {ranges:0,ahead:0,bufferedSeconds:0});

const docs=path.resolve(__dirname,"../../docs");
const player=fs.readFileSync(path.join(docs,"player.js"),"utf8");
const html=fs.readFileSync(path.join(docs,"index.html"),"utf8");
new vm.Script(player,{filename:"player.js"});
new vm.Script(fs.readFileSync(path.join(docs,"playback-statistics.js"),"utf8"),{filename:"playback-statistics.js"});
assert(player.includes("startMediaStats();"),"Stats must run when Media Information opens");
assert(player.includes("stopMediaStats();"),"Stats must stop when Media Information closes");
assert(html.includes('id="mediaStatsDetails"'));
assert(html.indexOf("playback-statistics.js")<html.indexOf("player.js"),"Statistics helper must load first");
console.log("VLC playback statistics: measured counters, unsupported APIs, reset and player wiring PASS");
