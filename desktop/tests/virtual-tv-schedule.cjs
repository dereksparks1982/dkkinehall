"use strict";
const assert=require("node:assert/strict");
const {findItem,guide,VirtualTV}=require("../virtual-tv.cjs");
assert.equal(typeof VirtualTV,"function");
const items=[
 {title:"First show",seconds:1800,kind:"tv",series:"Test"},
 {title:"Second show",seconds:3600,kind:"movie"}
];
const anchor=1700000000;
assert.equal(findItem(items,anchor,anchor).title,"First show");
assert.equal(findItem(items,anchor,anchor+1799).remaining,1);
assert.equal(findItem(items,anchor,anchor+1800).title,"Second show");
assert.equal(findItem(items,anchor,anchor+5400).title,"First show","cycle wraps exactly at boundary");
assert.equal(findItem(items,anchor,anchor-1).title,"Second show","earlier UTC times wrap correctly");
assert.equal(findItem(items,anchor,anchor+2700).offset,900);
assert.equal(findItem([],anchor,anchor),null);
const programmes=guide(items,anchor,anchor+500,anchor+9000);
assert(programmes.length>1);
assert(programmes.every(p=>p.end>p.start&&p.title));
assert(programmes.some(p=>p.title==="Second show"));
assert(programmes.every((p,i)=>i===0||p.start>=programmes[i-1].start));
console.log("DK virtual TV clock boundary and EPG schedule PASS");
