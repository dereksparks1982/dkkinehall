"use strict";
// Source-only regression: brightness threshold lives in the original Picture section.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const player=read("docs/player.js"),index=read("docs/index.html");
new vm.Script(player);
assert.equal(player.split('{id:"brightnessThreshold",label:"Brightness threshold (0 = Off)"').length-1,1);
assert(player.includes('id:"dk-picture-brightness-threshold"'));
assert(player.includes('const thresholdLuma=svgNode("feColorMatrix"'));
assert(player.includes('const thresholdChannels=["R","G","B"].map'));
assert(player.includes('const cutoff=Math.round(values.brightnessThreshold*255/100);'));
assert(player.includes('Array.from({length:256},(_,index)=>index<cutoff?"0":"1")'));
assert(player.includes('if(values.brightnessThreshold>0){'));
assert(player.includes('filters.push("url(#dk-picture-brightness-threshold)")'));
assert(player.includes('media.style.filter=filters.length?filters.join(" "):"";'));
assert(player.includes('for(const spec of specs)values[spec.id]=spec.neutral;'));
assert(index.includes("player.js?v=20261201-threshold1"));
const binaryTable=level=>{const cutoff=Math.round(level*255/100);
  return Array.from({length:256},(_,index)=>index<cutoff?0:1);};
for(const level of [1,10,25,50,75,99,100]){
  const table=binaryTable(level),cutoff=Math.round(level*255/100);
  assert.equal(table.length,256);
  assert.equal(table.filter(v=>v===0).length,cutoff);
  assert(table.every((v,i)=>i<cutoff?v===0:v===1));
}
console.log("VLC-style brightness threshold: shared Picture controls, cutoff and neutral bypass PASS");
