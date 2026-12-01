"use strict";
/* Pure routing and wiring regression. Run node desktop/tests/vlc-stereo-mode.cjs */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const api=require("../../docs/audio-channel-mode.js");
const expected={
  original:null,
  stereo:[[0,0,1],[1,1,1]],
  reverse:[[0,1,1],[1,0,1]],
  left:[[0,0,1],[0,1,1]],
  right:[[1,0,1],[1,1,1]],
  mono:[[0,0,.5],[1,0,.5],[0,1,.5],[1,1,.5]]
};
for(const [mode,routes] of Object.entries(expected))
  assert.deepEqual(api.matrix(mode),routes,"Matrix for "+mode);
assert.equal(api.normalized("unknown"),"original");
assert.equal(api.create({}, "original"),null,"Neutral routing must be untouched");
let index=0;
const created=[];
const make=type=>{
  const node={id:index++,type,edges:[],gain:{value:1},
    connect(other,src=0,dst=0){this.edges.push([other.id,src,dst]);},
    disconnect(){this.edges=[];}};
  created.push(node);return node;
};
const ctx={createGain:()=>make("gain"),
  createChannelSplitter:()=>make("splitter"),
  createChannelMerger:()=>make("merger")};
const mono=api.create(ctx,"mono");
assert.equal(mono.input.channelCount,2);
assert.equal(mono.input.channelCountMode,"explicit");
assert.equal(mono.input.channelInterpretation,"speakers");
assert.equal(created.filter(n=>n.type==="gain"&&n.gain.value===.5).length,4);
assert.equal(mono.nodes.length,7);
const splitter=created.find(n=>n.type==="splitter");
assert.deepEqual(splitter.edges.map(e=>e[1]),[0,1,0,1]);
mono.disconnect();
assert(created.every(n=>n.edges.length===0),"Nodes must cleanly disconnect");
assert.throws(()=>api.create({}, "right"),/unavailable/);
const player=read("docs/player.js"),indexHtml=read("docs/index.html"),packer=read("maintenance/sync_original_runtime.py");
assert(indexHtml.indexOf("audio-channel-mode.js")<indexHtml.indexOf('player.js?v='));
assert(packer.includes('"audio-channel-mode.js"'));
assert(player.includes('let channelMode=desktopVolume&&channelModeApi?'));
// The same Output mode selector now contains all layout and channel choices.
assert.equal(player.split('modeSelect.id="audioOutputMode"').length-1,1);
assert(!player.includes('modeSelectChannels'),"No second audio channel selector");
for(const choice of ['"auto"','"headphones"','"stereo"','"surround"','"mono"','"left"','"right"','"reverse"']){
  assert(player.includes(choice),"Missing unified Output mode choice "+choice);
}
assert(player.includes('modeSelect.value=channelModeApi?.selectedOutput(outputPrefs.mode,channelMode)||outputPrefs.mode;'));
assert(player.includes('channelModeApi?.outputSelection(modeSelect.value)'));
assert(player.includes('channelMode=nextChannels;'));
for(const layout of ["auto","headphones","stereo","surround"]){
  assert.deepEqual(api.outputSelection(layout),{outputMode:layout,channelMode:"original"});
  assert.equal(api.selectedOutput(layout,"original"),layout);
}
for(const mode of ["mono","left","right","reverse"]){
  assert.deepEqual(api.outputSelection(mode),{outputMode:"stereo",channelMode:mode});
  assert.equal(api.selectedOutput("stereo",mode),mode);
}
assert.equal(api.outputSelection("not-valid"),null);
assert(player.includes('channelStage=channelModeApi.create(context,channelMode);'));
assert(player.includes('channelStage?.disconnect();channelStage=null;'));
assert(player.includes('if(channelMode!=="original"&&channelModeApi){'));
assert(player.includes('channelMode!=="original"&&!!channelModeApi;'));
assert(player.includes('eq.frequencyProfile,channelMode].join(":")'));
assert(player.includes('write(channelModeKey,channelMode)'));
assert(player.includes('volumeAudioGraph?.effects?.apply()'));
assert(player.includes('const source=context.createMediaElementSource(media);'));
assert(!read("docs/audio-output.js").includes("DKAudioChannelMode"),
  "Do not replace original audio output module");
console.log("DK Kinehall additive VLC stereo mode matrix and wiring checks passed");
