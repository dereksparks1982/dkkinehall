"use strict";
const assert=require("node:assert/strict");
const {findItem,guide,VirtualTV,planSchedules,scheduledPoint,scheduledGuide}=require("../virtual-tv.cjs");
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

const channels=[{id:"1111111111111111"},{id:"2222222222222222"}];
const films=Array.from({length:8},(_,i)=>({path:"/movie"+i,mtime:1,title:"Movie "+i,kind:"movie",seconds:900+i*137}));
const pools=new Map(channels.map(c=>[c.id,films]));
const plans=planSchedules(channels,pools,{},anchor,anchor+86400);
const [a,b]=channels.map(c=>plans[c.id]);
assert(a.length&&b.length);
for(const x of a)for(const y of b)assert(!(x.key===y.key&&x.start<y.end&&y.start<x.end),"avoid simultaneous duplicate broadcasts");
assert.deepEqual(planSchedules(channels,pools,JSON.parse(JSON.stringify(plans)),anchor,anchor+86400),plans,"stable after restart");
for(const c of channels){
 const rows=plans[c.id];assert(rows.every((x,i)=>!i||rows[i-1].end===x.start));
 const at=anchor+1000;assert.equal(scheduledPoint(rows,films,at).title,scheduledGuide(rows,films,at,at+1)[0].title);
}
const only=new Map(channels.map(c=>[c.id,[films[0]]]));
assert(planSchedules(channels,only,{},anchor,anchor+3600)[channels[1].id].length,"limited channels remain on air");
console.log("DK My TV independent schedules, conflict avoidance and guide consistency PASS");
