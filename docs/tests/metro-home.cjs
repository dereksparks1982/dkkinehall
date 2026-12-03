"use strict";
const assert=require("node:assert/strict");
const {pack}=require("../experimental.js");
const original=[{id:"a",x:0,y:0,w:2,h:2},{id:"b",x:2,y:0,w:2,h:2},{id:"c",x:4,y:0,w:2,h:2}];
const expanded=original.map(t=>t.id==="a"?{...t,w:4}:t);
assert.notDeepEqual(pack(expanded,6,"a").get("b"),pack(original,6,"a").get("b"));
assert.deepEqual(pack(original,6,"a").get("b"),{x:2,y:0,w:2,h:2});
for(const cols of [4,6,12]){const seen=new Set();for(const r of pack(expanded,cols,"a").values())for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){assert(x<cols&&!seen.has(y*cols+x));seen.add(y*cols+x);}}
console.log("Metro grid collision and restoration PASS");
