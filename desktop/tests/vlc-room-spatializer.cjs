"use strict";
// Optional Room Spatializer regression (source and deterministic audio graph).
// Run: node desktop/tests/vlc-room-spatializer.cjs
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const api=require("../../docs/room-spatializer.js");
const approximate=(a,b)=>Math.abs(a-b)<1e-8;
assert.deepEqual(api.normalize({}),api.defaults);
assert.equal(api.normalize({enabled:"true"}).enabled,false,"only explicit true enables effect");
assert.equal(api.normalize({enabled:true}).enabled,true);
assert.equal(api.normalize({size:-4,wet:109,damp:33.2}).size,0);
assert.equal(api.normalize({wet:109}).wet,100);
assert.equal(api.normalize({damp:33.2}).damp,33);
assert.equal(api.normalize({dry:NaN}).dry,api.defaults.dry);
assert.equal(api.create({},{}),null,"default Off adds no processing nodes");
assert.equal(api.create({}, {enabled:false,wet:100}),null,"Off remains neutral");
assert.throws(()=>api.create({}, {enabled:true}),/unavailable/);
for(const size of [0,25,65,100])for(const wet of [0,35,100]){
 const c=api.coefficients({size,wet,dry:100});
 assert(c.feedback>=0&&c.feedback<.5,"bounded feedback");
 assert(c.leftDelay>0&&c.rightDelay<.2);
 assert(c.dry>=0&&c.same>=0&&c.cross>=0);
 assert(c.dry+(c.same+c.cross)/(1-c.feedback)<=1.0000001,"bounded worst case output");
}
assert(approx(api.coefficients({width:100,wet:80}).cross,0),"full room width keeps wet channels apart");
assert(approx(api.coefficients({width:0,wet:80}).same,
 api.coefficients({width:0,wet:80}).cross),"zero width merges room energy");
const all=[];
let seq=0;
function makeNode(type){
 const node={id:seq++,type,edges:[],gain:{value:1},frequency:{value:0},
  delayTime:{value:0},Q:{value:0},connect(next,out=0,input=0){this.edges.push([next.id,out,input]);},
  disconnect(){this.edges=[];}};
 all.push(node);return node;
}
const ctx={
 createGain:()=>makeNode("gain"),
 createDelay:()=>makeNode("delay"),
 createBiquadFilter:()=>makeNode("lowpass"),
 createChannelSplitter:()=>makeNode("splitter"),
 createChannelMerger:()=>makeNode("merger")
};
const s=api.create(ctx,{enabled:true,size:65,width:80,wet:35,dry:100,damp:45});
assert.equal(s.nodes.length,15);
assert.equal(s.input.channelCount,2);
assert.equal(s.input.channelCountMode,"explicit");
assert.equal(s.input.channelInterpretation,"speakers");
assert.equal(s.channels.length,2);
assert.equal(s.channels.filter(c=>c.lowpass.type==="lowpass").length,2);
for(const channel of s.channels){
 assert(channel.feedback.gain.value>0&&channel.feedback.gain.value<1);
 assert(channel.feedback.edges.some(([id])=>id===channel.delay.id),"feedback loop");
 assert(channel.dry.edges.some(([id])=>id===s.output.id),"dry path preserved");
 assert(channel.lowpass.frequency.value>1000);
}
const next=s.update({enabled:true,size:100,width:0,wet:100,dry:75,damp:100});
assert(s.channels.every(c=>approx(c.lowpass.frequency.value,next.cutoff)));
assert(s.channels.every(c=>approx(c.wetSame.gain.value,c.wetCross.gain.value)));
assert(approx(s.channels[0].delay.delayTime.value,next.leftDelay));
assert(approx(s.channels[1].delay.delayTime.value,next.rightDelay));
s.disconnect();
assert(all.every(n=>n.edges.length===0),"feedback loops and downstream routes fully detached");
const player=read("docs/player.js"),html=read("docs/index.html");
const packer=read("maintenance/sync_original_runtime.py");
assert(html.indexOf('room-spatializer.js')>0);
assert(html.indexOf('room-spatializer.js')<html.indexOf('player.js?v='),"helper loads first");
assert(packer.includes('"room-spatializer.js"'),"packaged with existing runtime");
assert(player.includes('const roomSpatialApi=window.DKRoomSpatializer;'));
assert(player.includes('roomStage=roomSpatialApi.create(context,roomSpatial);'));
assert(player.includes('roomStage?.disconnect();roomStage=null;'));
assert(player.includes('roomStage?.update(roomSpatial);'),"existing audio settings update filter parameters");
assert(player.includes('roomSpatial?.enabled===true;'),"Off bypasses processing");
for(const label of ["Room size","Room width","Wet level","Dry level","Damping"])
 assert(player.includes(label),"missing room effect control: "+label);
assert.equal(player.split('enabled.id="dkAudioRoomSpatializer"').length-1,1);
assert.equal(player.split('const section=document.createElement("section");').length>1,true);
assert(player.indexOf('enabled.id="dkAudioRoomSpatializer"')>
  player.indexOf('input.id="dkAudioStereoWidth"'),"Spatializer follows width in same existing Audio panel");
assert(player.includes('Object.assign(roomSpatial,roomSpatialApi.normalize({}));write(roomSpatialKey,roomSpatial);'),
  "Existing Reset Audio Enhancements disables room effect");
assert(player.includes('const source=context.createMediaElementSource(media);'),"existing decoder maintained");
assert(!read("docs/audio-output.js").includes("DKRoomSpatializer"),"original audio output unchanged");
console.log("DK Kinehall optional Room Spatializer graph and grouped Audio UI regression checks passed");
