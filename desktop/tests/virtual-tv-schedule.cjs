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

// A real temporary folder fixture for direct drops, parent sorting and removals.
(async()=>{
 const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"dk-radio-watch-"));
 const data=path.join(root,"data"),videos=path.join(root,"Videos");fs.mkdirSync(data);fs.mkdirSync(videos);
 const cfg=path.join(data,"virtual-tv-v1");fs.mkdirSync(cfg);
 for(const marker of ["default-channels-v2.json","specialty-lineup-v1.json","radio-lineup-v1.json"])fs.writeFileSync(path.join(cfg,marker),"{}");
 const channel={id:"abcdef0123456789",kind:"radio",name:"Flash FM",folderName:"Flash FM",network:"GTA Vice City",number:"151"};
 fs.writeFileSync(path.join(cfg,"channels.json"),JSON.stringify([channel]));
 const engine=new VirtualTV({app:{getPath:key=>key==="videos"?videos:data},getSources:()=>[],inSource:()=>false});
 const write=(file,age=120000)=>{fs.writeFileSync(file,"fixture");const old=new Date(Date.now()-age);fs.utimesSync(file,old,old);};
 try{
  const folder=engine.stationFolder(channel,true),parent=path.dirname(folder);
  const direct=path.join(folder,"Direct recording.mp3"),loose=path.join(parent,"GTA Vice City Flash FM.mp3"),target=path.join(folder,path.basename(loose));
  write(direct);write(loose);write(path.join(folder,"Unfinished.part.mp3"));write(path.join(folder,"Recent.mp3"),0);write(path.join(parent,"Unknown.mp3"));
  const rev=await engine.scanRadioFolders();assert(rev>0);assert(fs.existsSync(loose));assert(fs.existsSync(target));assert.equal(engine.stationItems(channel).length,2);assert.equal(await engine.scanRadioFolders(),rev);
  fs.unlinkSync(target);assert(await engine.scanRadioFolders()>rev);assert(!fs.existsSync(target));assert.equal(engine.stationItems(channel).length,1);
  const restarted=new VirtualTV({app:{getPath:key=>key==="videos"?videos:data},getSources:()=>[],inSource:()=>false});await restarted.scanRadioFolders();assert(!fs.existsSync(target));restarted.close();
  fs.unlinkSync(direct);await engine.scanRadioFolders();assert.equal(engine.stationItems(channel).length,0);
  console.log("DK direct folder detection, parent import, partial exclusion and persistent receipts PASS");
 }finally{engine.close();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Distinct offline station identities and safe name/number editing preserve physical folder identities.
{
 const engine=Object.create(VirtualTV.prototype);engine.base="/nonexistent-dk-fixture";
 const first={id:"1111111111111111",kind:"radio",name:"Flash FM",folderName:"Flash FM",network:"GTA Vice City",number:"151"};
 const second={...first,id:"2222222222222222",name:"V-Rock",folderName:"V-Rock",number:"152"};
 assert(engine.radioArtwork(first).startsWith("data:image/svg+xml;base64,"));assert.notEqual(engine.radioArtwork(first),engine.radioArtwork(second));assert.equal(engine.radioArtwork({...first,kind:"movie"}),"");
 assert.equal(engine.programme(first,{title:"Broadcast",kind:"radio",audioOnly:true}).audioOnly,true);
 engine.channels=[first,second];engine.persist=()=>{};engine.status=async()=>engine.channels;engine.radioRevision=0;
 (async()=>{await assert.rejects(engine.handle("radio-edit",{id:first.id,name:"Flash",number:"152"}));await engine.handle("radio-edit",{id:first.id,name:"Flash",number:"153"});assert.equal(first.folderName,"Flash FM");assert.equal(first.name,"Flash");assert.equal(first.number,"153");})().catch(e=>{console.error(e);process.exitCode=1;});
}
