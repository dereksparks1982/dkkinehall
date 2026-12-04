const assert=require("node:assert/strict");
const {clock,promptAt}=require("../../docs/metro-media-preview.js");
assert.equal(promptAt,180);
const a=clock(null,30,1000),b=clock(a,31,2000);
assert.equal(b.delta,1);
assert.equal(clock(b,60,3000).delta,0);
assert.equal(clock(b,29,3000).delta,0);
assert.equal(clock(b,32,12000).delta,0);
console.log("Preview clock rejects seeks, reverse jumps and inactive gaps.");
