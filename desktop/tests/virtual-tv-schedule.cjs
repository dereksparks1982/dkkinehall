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

const {presetMatches,PRESET_CHANNELS,holidays}=require("../virtual-tv.cjs");
assert.equal(PRESET_CHANNELS.length,28);
const p=k=>PRESET_CHANNELS.find(c=>c.preset===k);
const film={kind:"movie",title:"Stagecoach",year:1939,genres:["Western"]};
const cartoon={kind:"tv",title:"A Charlie Brown Christmas",year:1965,genres:["Animation"]};
assert(presetMatches(p("all"),film));assert(!presetMatches(p("all"),cartoon));assert(presetMatches(p("classics"),film));assert(!presetMatches(p("classics"),{...cartoon,kind:"movie"}));assert(presetMatches(p("westerns"),film));assert(presetMatches(p("holiday"),cartoon));assert(!presetMatches(p("holiday"),{kind:"movie",title:"Alien",genres:["Horror"]}));assert(presetMatches(p("scifi"),{kind:"movie",genres:["Science Fiction"]}));

// Specialty station matching, migration and empty/manual rotation behavior.
assert(presetMatches(p("food"),{kind:"tv",title:"Example",genres:["Cooking"]}));
assert(presetMatches(p("masterclass"),{kind:"tv",title:"Example",genres:["Education"]}));
assert(presetMatches(p("nature"),{kind:"tv",title:"Example",genres:["Nature"]}));
assert(presetMatches(p("science"),{kind:"tv",title:"Example",genres:["Science"]}));
assert(presetMatches(p("travel"),{kind:"tv",title:"Example",genres:["Travel"]}));
assert(presetMatches(p("homegarden"),{kind:"tv",title:"Example",genres:["Gardening"]}));
assert(presetMatches(p("automotive"),{kind:"tv",title:"Example",genres:["Automotive"]}));
assert(presetMatches(p("military"),{kind:"tv",title:"Example",genres:["Military"]}));
assert(!presetMatches(p("science"),{kind:"movie",title:"Alien",genres:["Science Fiction"]}));
assert(!presetMatches(p("food"),{kind:"movie",title:"Chef",genres:["Comedy"]}));
assert(presetMatches(p("masterclass"),{kind:"tv",title:"Masterclass: Writing",genres:[]}));
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"dk-specialty-"));
try{
 const dir=path.join(root,"virtual-tv-v1");fs.mkdirSync(dir);for(const name of ["default-channels-v2.json","radio-lineup-v1.json"])fs.writeFileSync(path.join(dir,name),"{}");
 const custom={id:"aaaaaaaaaaaaaaaa",name:"My station",number:"21",kind:"mixed",rotation:{mode:"manual",ids:["local"]}};
 fs.writeFileSync(path.join(dir,"channels.json"),JSON.stringify([custom]));
 const options={app:{getPath:()=>root},getSources:()=>[],inSource:()=>false};
 const engine=new VirtualTV(options);assert.deepEqual(engine.channels[0],custom);assert.equal(engine.channels.length,9);assert.equal(new Set(engine.channels.map(c=>c.number)).size,9);
 const food=engine.channels.find(c=>c.preset==="food");assert.equal(food.number,"29");assert.deepEqual(engine.chosen(food,[]),[]);
 const film={id:"local",kind:"movie",title:"Unclassified",genres:["Drama"],path:"/example"};assert.deepEqual(engine.chosen({...food,rotation:{mode:"manual",ids:["local"]}},[film]),[film]);
 fs.writeFileSync(path.join(dir,"channels.json"),JSON.stringify(engine.channels.filter(c=>c.preset!=="food")));assert(!new VirtualTV(options).channels.some(c=>c.preset==="food"));
}finally{fs.rmSync(root,{recursive:true,force:true});}
console.log("DK specialty channels, custom rotation and one-time migration PASS");

const {matchRadioStation}=require("../virtual-tv.cjs");
const radio=[{kind:"radio",name:"Los Santos Rock Radio",network:"GTA V"},{kind:"radio",name:"Radio Los Santos",network:"GTA V"},{kind:"radio",name:"Non-Stop-Pop FM",network:"GTA V"},{kind:"radio",name:"Radio Los Santos",network:"GTA San Andreas"}];
assert.equal(matchRadioStation("GTA V - Los Santos Rock Radio (Full).mp3",radio,"GTA V"),radio[0]);
assert.equal(matchRadioStation("GTA V Non Stop Pop FM.mp3",radio,"GTA V"),radio[2]);
assert.equal(matchRadioStation("Radio Los Santos.mp3",radio,"GTA San Andreas"),radio[3]);
assert.equal(matchRadioStation("Radio Los Santos and Non-Stop-Pop FM.mp3",radio,"GTA V"),null);
assert.equal(matchRadioStation("Unknown station.mp3",radio,"GTA V"),null);
console.log("DK network-scoped radio import matching PASS");
