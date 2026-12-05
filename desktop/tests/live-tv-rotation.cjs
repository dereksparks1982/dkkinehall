const assert=require("node:assert/strict");
const api=require("../../docs/live-tv-sources.js");
assert.equal(api.previewDurationMs,120000);
const rows=Array.from({length:1000},(_,i)=>({kind:"url",value:"https://example.org/"+i,name:"Station "+i}));
let state=null,previous="",seen=new Set();
for(let i=0;i<rows.length;i++){const next=api.pickRotation(rows,state,previous,()=>0.37),key=api.rotationKey(next.row);assert(!seen.has(key),"Station repeated before round completed");seen.add(key);state=JSON.parse(JSON.stringify(next.state));previous=key;}
assert.equal(seen.size,1000);assert.notEqual(api.rotationKey(api.pickRotation(rows,state,previous,()=>0.71).row),previous);assert.equal(api.pickRotation([],state,previous),null);assert.equal(api.pickRotation([rows[0]],null,api.rotationKey(rows[0])).row,rows[0]);
console.log("Live TV rotation checks passed");
