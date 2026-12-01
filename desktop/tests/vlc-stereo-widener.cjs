"use strict";
// Run: node desktop/tests/vlc-stereo-widener.cjs
// A deliberate test of the additive effect, not a claim of speaker acceptance.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const api=require("../../docs/stereo-widener.js");
assert.equal(api.clamp(-2),0);
assert.equal(api.clamp("25"),25);
assert.equal(api.clamp(150),100);
assert.equal(api.clamp(NaN),0);
assert.equal(api.clamp(Infinity),0);
assert.equal(api.gains(0).dry,1);
assert.equal(api.gains(0).cross,0);
assert.equal(api.gains(100).delaySeconds,.012);
for(const strength of [1,5,25,50,75,100]){
 const g=api.gains(strength);
 assert(g.cross<0&&g.cross>=-0.26,"Crossfeed stays moderate");
 assert(Math.abs(g.dry)+Math.abs(g.cross)<=1.0000001,"Bound combined peak");
}
assert.equal(api.create({},0),null,"Zero strength leaves original path unchanged");
assert.throws(()=>api.create({},20),/unavailable/);
let n=0;const nodes=[];
function createNode(type){
 const node={name:type,n:n++,edges:[],gain:{value:1},delayTime:{value:0},
  connect(target,out=0,input=0){this.edges.push([target.n,out,input]);},
  disconnect(){this.edges=[];}};
 nodes.push(node);return node;
}
const ctx={
 createGain:()=>createNode("gain"),
 createChannelSplitter:()=>createNode("splitter"),
 createChannelMerger:()=>createNode("merger"),
 createDelay:()=>createNode("delay")
};
const stage=api.create(ctx,50);
assert.equal(stage.nodes.length,9);
assert.equal(stage.input.channelCount,2);
assert.equal(stage.input.channelCountMode,"explicit");
assert.equal(stage.input.channelInterpretation,"speakers");
const delays=nodes.filter(x=>x.name==="delay");
assert.equal(delays.length,2);
assert(delays.every(x=>x.delayTime.value===.012));
assert.equal(stage.output.name,"merger");
const splitter=nodes.find(x=>x.name==="splitter");
assert.deepEqual(splitter.edges.map(x=>x[1]),[0,1,0,1]);
const g50=api.gains(50);
const gainNodes=nodes.filter(x=>x.name==="gain");
assert.equal(gainNodes.filter(x=>x.gain.value===g50.cross).length,2);
stage.update(100);
const g100=api.gains(100);
assert.equal(gainNodes.filter(x=>x.gain.value===g100.cross).length,2);
stage.disconnect();
assert(nodes.every(x=>!x.edges.length),"All temporary audio routes disconnect");
const player=read("docs/player.js"),page=read("docs/index.html"),packer=read("maintenance/sync_original_runtime.py");
assert.equal(player.split('id="dkAudioStereoWidth"').length-1,0,"Control ID assigned through DOM API");
assert.equal(player.split('input.id="dkAudioStereoWidth"').length-1,1,"Single slider");
assert(player.includes('const extras={};')&&player.indexOf('input.id="dkAudioStereoWidth"')>
 player.indexOf('for(const [id,labelText,min,max] of [["bass"'),"Width is with balance/EQ");
assert(player.includes('widenStage=stereoWidenApi.create(context,stereoWidth);'));
assert(player.includes('widenStage?.disconnect();widenStage=null;'));
assert(player.includes('widenStage?.update(stereoWidth);'));
assert(player.includes('stereoWidth=0;write(stereoWidenKey,0);'),"Existing reset clears width");
assert(player.includes('stereoWidth>0&&!!stereoWidenApi;'));
assert(player.includes('const stereoWidenApi=window.DKStereoWidener;'));
assert(page.indexOf("stereo-widener.js")>=0&&page.indexOf("stereo-widener.js")<page.indexOf("player.js?v="));
assert(packer.includes('"stereo-widener.js"'),"Bundled player includes optional effect");
assert(!read("docs/audio-output.js").includes("DKStereoWidener"),"Original output backend unchanged");
console.log("DK Kinehall optional stereo widener graph and UI regression checks passed");
