"use strict";
/* VLC-style Posterize display-filter regression.
 * Run: node desktop/tests/vlc-picture-posterize.cjs */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const posterize=require("../../docs/video-posterize.js");
const nearly=(a,b)=>Math.abs(a-b)<1e-7;
assert.equal(posterize.normalizeLevels(null),0);
assert.equal(posterize.normalizeLevels(""),0);
assert.equal(posterize.normalizeLevels(-5),0);
assert.equal(posterize.normalizeLevels(0),0);
assert.equal(posterize.normalizeLevels(1),2);
assert.equal(posterize.normalizeLevels(2),2);
assert.equal(posterize.normalizeLevels(256),256);
assert.equal(posterize.normalizeLevels(300),256);
assert.equal(posterize.normalizeLevels(Infinity),0);
assert.equal(posterize.normalizeLevels("noise"),0);
assert.equal(posterize.tableValues(0),null);
assert.equal(posterize.tableValues(2),"0 1");
assert.equal(posterize.tableValues(4),"0 0.33333333 0.66666667 1");
for(const levels of [2,3,4,6,8,16,32,64,128,256]){
  const colors=posterize.tableValues(levels).split(" ").map(Number);
  assert.equal(colors.length,levels);
  assert.equal(colors[0],0);
  assert.equal(colors[colors.length-1],1);
  assert(colors.every((number,index)=>Number.isFinite(number)&&number>=0&&number<=1&&
    (!index||number>colors[index-1])),"Monotonic transfer table "+levels);
  for(let n=1;n<colors.length-1;n++)
    assert(nearly(colors[n],n/(levels-1)),"Quantization table matches level count "+levels);
}
const attrs=[{},{},{}],channels=attrs.map(state=>({
  setAttribute(key,value){state[key]=value;}
}));
assert.equal(posterize.apply(channels,0),false);
assert(attrs.every(a=>Object.keys(a).length===0),"Off must be true filter bypass");
assert.equal(posterize.apply(channels,6),true);
assert(attrs.every(a=>a.type==="discrete"&&a.tableValues.split(" ").length===6));
assert.throws(()=>posterize.apply([],4),TypeError);
const player=read("docs/player.js"),index=read("docs/index.html");
const pack=read("maintenance/sync_original_runtime.py");
assert(player.includes('const posterizeEngine=window.DKVideoPosterize;'));
assert.equal(player.split('{id:"posterize",label:"Posterize color levels"').length-1,1,
  "Exactly one Posterize adjustment in the existing Picture Enhancements specs");
assert(player.includes('id:"dk-picture-posterize"'));
assert(player.includes('posterizeEngine?.apply(posterizeChannels,values.posterize)'));
assert(player.includes('filters.push("url(#dk-picture-posterize)")'));
assert(player.includes('media.style.filter=filters.length?filters.join(" "):"";'));
assert(player.includes('if(spec.id==="posterize"&&posterizeEngine)'));
assert(player.includes('values[spec.id]=posterizeEngine.normalizeLevels(values[spec.id]);'));
assert(player.includes('for(const spec of specs)values[spec.id]=spec.neutral;'),
  "Original Reset Picture restores Posterize to Off");
assert(index.indexOf("video-posterize.js")>=0);
assert(index.indexOf("video-posterize.js")<index.indexOf("player.js?v="),
  "Posterize helper must load before original player");
assert(pack.includes('"video-posterize.js"'),"Installer includes helper");
assert(!read("docs/audio-output.js").includes("DKVideoPosterize"),
  "Unrelated audio engine unchanged");
console.log("DK Kinehall Posterize level transfer, neutral bypass and shared Picture UI tests passed");
