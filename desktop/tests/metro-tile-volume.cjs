const assert=require("node:assert/strict");const api=require("../../docs/metro-media-preview.js");
for(const [v,d,w] of [[80,-1,85],[80,1,75],[0,1,0],[200,-1,200],[98,-1,103],[10,0,10]])assert.equal(api.wheelVolume(v,d),w);
assert.equal(api.readVolume("resume"),80);assert.equal(api.wheelEligible({deltaY:1,ctrlKey:true}),false);assert.equal(api.wheelEligible({deltaY:1}),true);assert.equal(api.wheelEligible({deltaY:1,target:{closest:()=>true}}),false);
console.log("Metro tile volume checks passed");

// Preview cards must leave the wheel available for ordinary page scrolling.
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../../docs/metro-media-preview.js'),'utf8');
assert(!/addEventListener\(["']wheel["']/.test(source));
