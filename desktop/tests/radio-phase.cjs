"use strict";
const assert=require("node:assert/strict");
const {radioPlan}=require("../virtual-tv.cjs");
const hash=s=>[...s].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0),station={id:"radio"};
const pool=[{path:"a",seconds:110,mtime:1},{path:"b",seconds:160,mtime:1}];
const first=radioPlan(station,pool,0,100000,hash,x=>x.path),second=radioPlan(station,pool,9000,20000,hash,x=>x.path);
for(const t of [9000,9001,12345,19999])assert.deepEqual(first.find(r=>r.start<=t&&r.end>t),second.find(r=>r.start<=t&&r.end>t));
console.log("Radio wall clock phase PASS");
