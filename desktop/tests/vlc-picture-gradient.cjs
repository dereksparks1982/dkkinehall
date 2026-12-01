"use strict";
/* Source/geometry regression for additive VLC-style Gradient/Edge effect.
   Run: node desktop/tests/vlc-picture-gradient.cjs */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const filter=require("../../docs/video-gradient-edges.js");
assert.deepEqual(filter.modes.map(mode=>mode.value),[0,1,2,3]);
assert.deepEqual(filter.modes.map(mode=>mode.label),
  ["Off","Edge contours","Gradient (black on white)","Cartoon ink"]);
for(const value of [-1,4,33,NaN,Infinity,"text",.2,null])
  assert.equal(filter.normalizeMode(value),0,"Invalid mode returns Off");
for(const n of [0,1,2,3])assert.equal(filter.normalizeMode(String(n)),n);
assert.equal(filter.normalizeStrength(-30),0);
assert.equal(filter.normalizeStrength(125),100);
assert.equal(filter.normalizeStrength(NaN),50);
assert.equal(filter.normalizeStrength(""),50);
assert.equal(filter.normalizeStrength(34.7),35);
assert.equal(filter.parameters(0,100).active,false,"Off is neutral");
assert.equal(filter.parameters(1,0).active,false,"Zero intensity bypasses effect");
assert.equal(filter.parameters(1,50).base,"SourceGraphic");
assert.equal(filter.parameters(2,50).base,"dk-edge-white");
assert.equal(filter.parameters(3,50).base,"dk-edge-cartoon");
assert.equal(filter.parameters(1,50).radius,1);
assert.equal(filter.parameters(1,100).radius,2);
for(const value of [1,10,50,75,100]){
  const p=filter.parameters(2,value);
  assert(p.alphaSlope>=.5&&p.alphaSlope<=6);
  assert(p.radius===1||p.radius===2);
}
const attrs={},record=key=>({setAttribute(name,value){
  if(!attrs[key])attrs[key]={};attrs[key][name]=value;
}});
const nodes={mergeBase:record("base"),dilate:record("dilate"),erode:record("erode"),alpha:record("alpha")};
assert.equal(filter.apply(nodes,0,100),false);
assert.equal(Object.keys(attrs).length,0,"Off touches no graphics nodes");
assert.equal(filter.apply(nodes,1,0),false);
assert.equal(filter.apply(nodes,2,80),true);
assert.equal(attrs.base.in,"dk-edge-white");
assert.equal(attrs.dilate.radius,"2");
assert.equal(attrs.erode.radius,"2");
assert.equal(attrs.alpha.slope,String(filter.parameters(2,80).alphaSlope));
assert.equal(filter.apply(nodes,3,40),true);
assert.equal(attrs.base.in,"dk-edge-cartoon");
assert.equal(attrs.dilate.radius,"1");
assert.throws(()=>filter.apply({},1,20),TypeError);
const js=read("docs/player.js"),html=read("docs/index.html");
const pkg=read("maintenance/sync_original_runtime.py");
assert(js.includes('const gradientEngine=window.DKVideoGradientEdges;'));
assert.equal(js.split('{id:"edgeMode",label:"Gradient / edge effect"').length-1,1,
  "One Gradient mode control in original Picture Enhancements");
assert.equal(js.split('{id:"edgeStrength",label:"Edge intensity"').length-1,1,
  "One related intensity control");
assert(js.indexOf('{id:"edgeMode"')>js.indexOf('{id:"posterize"'),
  "Existing Picture Effects options are grouped together");
assert(js.includes('document.createElement(spec.id==="edgeMode"?"select":"input")'));
assert(js.includes('gradientEngine?.apply({'));
assert(js.includes('mergeBase:edgeBase,dilate:edgeDilate,erode:edgeErode,alpha:edgeAlpha'));
assert(js.includes('filters.push("url(#dk-picture-gradient-edges)")'));
assert(js.includes('media.style.filter=filters.length?filters.join(" "):"";'),
  "Original video filter chain preserved");
assert(js.includes('for(const spec of specs)values[spec.id]=spec.neutral;'),
  "Original Reset Picture restores Gradient to Off");
for(const primitive of ["feMorphology","feComposite","feComponentTransfer","feMerge",
  "feMergeNode","feFlood"])assert(js.includes('svgNode("'+primitive+'"'));
assert(html.indexOf("video-gradient-edges.js")>=0);
assert(html.indexOf("video-gradient-edges.js")<html.indexOf("player.js?v="));
assert(pkg.includes('"video-gradient-edges.js"'));
assert(js.includes('const codecPlayback = window.DKCodecPlayback?.attach({'),
  "Original decoder remains installed");
console.log("DK Kinehall Gradient/Edge effect, true bypass and grouped Picture UI regression passed");
