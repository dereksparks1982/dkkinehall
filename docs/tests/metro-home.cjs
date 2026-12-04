"use strict";
const assert=require("node:assert/strict");
const {pack,normalize,defaults}=require("../experimental.js");
const original=[{id:"a",x:0,y:0,w:2,h:2},{id:"b",x:2,y:0,w:2,h:2},{id:"c",x:4,y:0,w:2,h:2}];
const expanded=original.map(t=>t.id==="a"?{...t,w:4}:t);
assert.notDeepEqual(pack(expanded,6,"a").get("b"),pack(original,6,"a").get("b"));
assert.deepEqual(pack(original,6,"a").get("b"),{x:2,y:0,w:2,h:2});
for(const cols of [4,6,12]){const seen=new Set();for(const r of pack(expanded,cols,"a").values())for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){assert(x<cols&&!seen.has(y*cols+x));seen.add(y*cols+x);}}
console.log("Metro grid collision and restoration PASS");

const layout=defaults();layout.priority="tabMovies";Object.assign(layout.groups[0].tiles[1],{x:3,y:2,w:5,h:2});const restored=normalize(JSON.parse(JSON.stringify(layout)));assert.equal(restored.priority,"tabMovies");assert.equal(restored.groups[0].tiles[1].w,5);assert.equal(restored.groups[0].tiles[1].x,3);

const {migrate,palette,glyphs}=require("../experimental.js");const legacy=defaults();legacy.groups[0].tiles[0].color="#315c91";legacy.groups[0].tiles[0].x=17;legacy.groups[0].tiles[0].w=5;const migrated=migrate(legacy);assert.equal(migrated.groups[0].tiles[0].color,palette.dkNavLibrary);assert.equal(migrated.groups[0].tiles[0].x,undefined);assert.equal(migrated.groups[0].tiles[0].w,5);assert(migrated.groups.length>=4);assert(Object.keys(glyphs).length>=18);

const {upgradeUtilitySizes}=require("../experimental.js");const utility=defaults();const getTile=id=>utility.groups.flatMap(g=>g.tiles).find(t=>t.id===id);assert.equal(getTile("librarySettings").size,getTile("libraryLiveTV").size);assert.equal(getTile("dkSidebarServer").size,getTile("libraryLiveTV").size);getTile("librarySettings").size="small";Object.assign(getTile("dkSidebarServer"),{size:"small",w:3,h:2});upgradeUtilitySizes(utility);assert.equal(getTile("librarySettings").size,"medium");assert.equal(getTile("dkSidebarServer").w,3);

const {defaults:sideDefaults,normalize:sideNormalize}=require("../metro-sidebar.js");
const ids=["dkNavHome","tabMovies","libraryRadio","dkSidebarServer"];const side=sideDefaults(ids);side.width=300;Object.assign(side.tiles[1],{x:1,y:0,w:1,h:2,color:"#ffc400",locked:true});side.priority="tabMovies";const recovered=sideNormalize(JSON.parse(JSON.stringify(side)),ids);assert.equal(recovered.width,300);assert.deepEqual(recovered.tiles[1],side.tiles[1]);assert.equal(recovered.priority,"tabMovies");assert.equal(sideNormalize({width:999,tiles:[{id:"invalid"}]},ids).width,520);assert.equal(sideNormalize({},ids).tiles.length,ids.length);assert(!defaults().groups.flatMap(g=>g.tiles).some(t=>t.id==="clock"));assert(!normalize({groups:[{id:"media",tiles:[{id:"clock"},{id:"libraryRadio"}]}]}).groups[0].tiles.some(t=>t.id==="clock"));console.log("Metro sidebar preferences and clock migration PASS");

const mixedIds=["dkNavHome","dkNavLibrary","tabMovies","tabTV","dkNavAddons","dkSidebarServer"];const mixed=sideDefaults(mixedIds);assert.equal(mixed.tiles[0].w,4);assert.equal(mixed.tiles[2].w,2);assert.equal(mixed.tiles[4].w,1);const oldSide={tiles:mixedIds.map((id,y)=>({id,x:0,y,w:0,h:1}))};oldSide.tiles[2].w=3;const migratedSide=sideNormalize(oldSide,mixedIds);assert.equal(migratedSide.tiles[0].h,2);assert.equal(migratedSide.tiles[2].w,3);assert.equal(migratedSide.tiles[4].w,1);console.log("Mixed sidebar migration PASS");

const {sectionCapacity,sectionColumns,trackWidth}=require("../experimental.js");
assert.equal(sectionCapacity(2,3,2),12);assert.equal(sectionCapacity(0,3,2),6);assert.equal(sectionCapacity(1,3,2),6);assert.equal(sectionCapacity(2,3,1),6);assert.equal(sectionCapacity(3,4,3),18);
assert.equal(sectionColumns({},2,3,2),6);assert.equal(sectionColumns({columns:12},2,3,2),12);assert.equal(sectionColumns({columns:12},2,3,1),6);assert.equal(trackWidth(12),"calc(200% + 6px)");
const sixTools=Array.from({length:6},(_,i)=>({id:"tool"+i,x:(i%3)*2,y:Math.floor(i/3)*2,w:2,h:2}));assert.deepEqual([...pack(sixTools,sectionColumns({},2,3,2))],[...pack(sixTools,6)]);
const rowTools=sixTools.map((t,i)=>({...t,x:2*i,y:0}));for(const [i,t] of [...pack(rowTools,12).values()].entries()){assert.equal(t.x,i*2);assert.equal(t.y,0);assert.equal(t.w,2);assert.equal(t.h,2);}
assert.equal(normalize({groups:[{id:"tools",columns:12,tiles:[]}]}).groups[0].columns,12);assert.equal(normalize({groups:[{id:"tools",tiles:[]}]}).groups[0].columns,undefined);console.log("Opt-in Home row extension and baseline geometry PASS");

const {intervalFor}=require("../experimental.js");
assert.equal(intervalFor("resume",()=>0),10000);assert.equal(intervalFor("resume",()=>0.99),10000);assert.equal(intervalFor("discover",()=>0),35000);assert.equal(intervalFor("discover",()=>1),60000);assert.equal(intervalFor("tabMovies",()=>0),24000);assert.equal(intervalFor("tabTV",()=>1),48000);assert.notEqual(intervalFor("tabMovies",()=>0.2),intervalFor("tabTV",()=>0.8));console.log("Independent tile intervals PASS");

const {presets,presetLayout,catalog,sizes}=require("../experimental.js");
for(const id of Object.keys(presets)){
 const preset=presetLayout(id),ids=preset.groups.flatMap(g=>g.tiles.map(t=>t.id));
 assert.equal(ids.length,catalog.length);assert.equal(new Set(ids).size,ids.length);
 for(const group of preset.groups){const packed=pack(group.tiles.map(t=>({...t,w:t.w||sizes[t.size][0],h:t.h||sizes[t.size][1]})),6),occupied=new Set();for(const r of packed.values())for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){assert(x<6&&!occupied.has(y*6+x));occupied.add(y*6+x);}if(id==="all")assert.equal(Math.max(...[...packed.values()].map(r=>r.y+r.h)),3);}
}
console.log("All six Home presets contain every tile; no overlap; All-in-One uses three rows PASS");


const {swapTilePositions}=require("../experimental.js");
const allInOne=presetLayout("all"),allTiles=allInOne.groups[0].tiles,library=allTiles.find(t=>t.id==="dkNavLibrary"),resume=allTiles.find(t=>t.id==="resume");
const positions=pack(allTiles,6),priorLibrary={...library},priorResume={...resume};
assert(swapTilePositions(resume,library,positions));
const swapped=pack(allTiles,6,resume.id);
assert.deepEqual(swapped.get(resume.id),positions.get(library.id));assert.deepEqual(swapped.get(library.id),positions.get(resume.id));
assert.equal(library.color,priorLibrary.color);assert.equal(resume.color,priorResume.color);assert.equal(resume.live,priorResume.live);assert.equal(resume.w,priorResume.w);assert.equal(resume.h,priorResume.h);
for(const [id,r] of positions)if(id!==library.id&&id!==resume.id)assert.deepEqual(swapped.get(id),r);
const savedSwap=normalize(JSON.parse(JSON.stringify(allInOne)));assert.deepEqual([...pack(savedSwap.groups[0].tiles,6)], [...pack(allTiles,6)]);
library.locked=true;assert(!swapTilePositions(resume,library,swapped));assert(!swapTilePositions(resume,resume,swapped));
const different=[{id:"small",x:0,y:0,w:1,h:1,color:"red"},{id:"big",x:2,y:0,w:2,h:2,color:"blue"},{id:"other",x:0,y:1,w:2,h:1}];
assert(swapTilePositions(different[0],different[1],pack(different,6)));assert.equal(different[1].w,2);assert.equal(different[0].w,1);
const unique=new Set();for(const r of pack(different,6,"small").values())for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){assert(x<6&&!unique.has(y*6+x));unique.add(y*6+x);}
console.log("Direct tile swaps, size and colour retention, locked targets, persistence and unequal-size collision checks PASS");


const {planTileDrop,layoutName,readNamedLayouts}=require("../experimental.js");
const groups={theme:"app",density:"normal",groups:[{id:"a",name:"Media",tiles:[{id:"resume",size:"small",x:0,y:0,color:"#0078c6",live:true},{id:"dkNavLibrary",size:"small",x:1,y:0,color:"#123456",live:false}]},{id:"b",name:"TV",tiles:[{id:"tabMovies",size:"small",x:0,y:0,color:"#a20075",live:true}]},{id:"empty",name:"New section",tiles:[]}]};
const pos=new Map(groups.groups.flatMap(g=>[...pack(g.tiles.map(t=>({...t,w:1,h:1})),6)])),widths=new Map(groups.groups.map(g=>[g.id,6])),unchanged=JSON.stringify(groups);
const cross=planTileDrop(groups,"resume","b",0,0,pos,widths,"tabMovies");
assert(cross);assert.equal(cross.layout.groups[0].tiles.length,1);assert.equal(cross.layout.groups[1].tiles.length,2);assert.equal(cross.positions.get("resume").group,"b");assert.equal(cross.positions.get("tabMovies").group,"b");assert.notDeepEqual(cross.positions.get("resume"),cross.positions.get("tabMovies"));
assert.equal(JSON.stringify(groups),unchanged);
const emptyDrop=planTileDrop(groups,"resume","empty",1,0,pos,widths);assert.equal(emptyDrop.positions.get("resume").group,"empty");assert.equal(emptyDrop.positions.get("resume").x,1);
const swap=planTileDrop(groups,"resume","a",1,0,pos,widths,"dkNavLibrary");assert.equal(swap.positions.get("resume").x,1);assert.equal(swap.positions.get("dkNavLibrary").x,0);assert.equal(swap.layout.groups[0].tiles.find(t=>t.id==="dkNavLibrary").live,false);
groups.groups[0].tiles[1].locked=true;assert.equal(planTileDrop(groups,"resume","a",1,0,pos,widths,"dkNavLibrary"),null);groups.groups[0].tiles[1].locked=false;
const record={name:" My Cinema  Layout ",saved:emptyDrop.layout,fit:true,spacing:3,style:"all"};
const names=readNamedLayouts(JSON.parse(JSON.stringify({"user-a":record,"bad":record})));assert.equal(Object.keys(names).length,1);assert.equal(names["user-a"].name,"My Cinema Layout");assert.equal(names["user-a"].saved.groups[2].tiles[0].id,"resume");assert.equal(names["user-a"].fit,true);assert.equal(names["user-a"].spacing,3);assert.equal(names["user-a"].style,"all");assert.equal(layoutName("  "),"");
console.log("Cross-category moves, empty sections, stable swap, source immutability, locked targets and named layout persistence PASS");


{
const {workspaceBands,MAX_COLUMNS}=require("../experimental.js");
const toolsIds=["dkNavStudio","dkNavAddons","dkSidebarServer","dkNavSkins","dkNavRecordings","librarySettings"];
let sideways={theme:"app",groups:[{id:"media",name:"Media",tiles:[]},{id:"broadcast",name:"Broadcast",tiles:[]},{id:"tools",name:"Tools",tiles:toolsIds.map((id,i)=>({id,size:"medium",w:2,h:2,x:(i%3)*2,y:Math.floor(i/3)*2}))}]};
let bandGeometry=workspaceBands(sideways.groups);
assert.equal(bandGeometry.width,12);
let initial=pack(sideways.groups[2].tiles,6);
for(let i=3;i<6;i++){
 const plan=planTileDrop(sideways,toolsIds[i],"tools",i*2,0,initial,bandGeometry.widths);
 assert(plan);assert.equal(plan.positions.get(toolsIds[i]).x,i*2);assert.equal(plan.positions.get(toolsIds[i]).y,0);
 sideways=plan.layout;initial=plan.positions;bandGeometry=workspaceBands(sideways.groups);
}
assert.equal(sideways.groups[2].columns,12);
for(let i=0;i<6;i++){assert.equal(initial.get(toolsIds[i]).x,i*2);assert.equal(initial.get(toolsIds[i]).y,0);}
const expanded=planTileDrop(sideways,toolsIds[5],"tools",16,0,initial,bandGeometry.widths);
assert.equal(expanded.layout.groups[2].columns,18);
assert.equal(workspaceBands(expanded.layout.groups).width,18);
assert.equal(expanded.positions.get(toolsIds[5]).x,16);
const persisted=normalize(JSON.parse(JSON.stringify(expanded.layout)));
assert.equal(persisted.groups[2].columns,18);assert.equal(persisted.groups[2].tiles.find(t=>t.id===toolsIds[5]).x,16);
const savedWide=readNamedLayouts({"user-wide":{name:"Wide tools",saved:persisted,fit:true,spacing:6,style:"classic"}});
assert.equal(savedWide["user-wide"].saved.groups[2].columns,18);
assert.equal(workspaceBands([{id:"wide",columns:MAX_COLUMNS}]).width,MAX_COLUMNS);
console.log("Six medium tiles side by side, horizontal expansion, fixed bands and saved wide layout PASS");
}


{
 const {normalizeProfiles,cleanName}=require("../metro-sidebar.js");
 const ids=["dkNavHome","tabMovies","libraryRadio"],legacy=sideDefaults(ids);
 legacy.width=310;Object.assign(legacy.tiles[1],{w:3,h:2,x:1,y:4,color:"#ffc400",live:false,locked:true});
 const migrated=normalizeProfiles(null,ids,legacy);assert.deepEqual(migrated.working,legacy);
 const named={active:"sidebar-cinema",working:legacy,layouts:{"sidebar-cinema":{name:" Cinema  Night ",saved:legacy,working:{...legacy,width:400}},"sidebar-other":{name:"Radio",saved:{...legacy,width:200}},"invalid":{name:"Bad",saved:legacy}}};
 const recovered=normalizeProfiles(JSON.parse(JSON.stringify(named)),ids,legacy);
 assert.equal(recovered.active,"sidebar-cinema");assert.equal(recovered.layouts["sidebar-cinema"].name,"Cinema Night");assert.equal(recovered.layouts["sidebar-cinema"].saved.width,310);assert.equal(recovered.layouts["sidebar-cinema"].working.width,400);assert.equal(recovered.layouts["sidebar-other"].working.width,200);assert.deepEqual(recovered.layouts["sidebar-cinema"].saved.tiles[1],legacy.tiles[1]);assert.equal(Object.keys(recovered.layouts).length,2);
 recovered.layouts["sidebar-cinema"].working.tiles[1].w=1;assert.equal(recovered.layouts["sidebar-cinema"].saved.tiles[1].w,3);assert.equal(recovered.working.tiles[1].w,3);
 assert.equal(normalizeProfiles({active:"sidebar-missing",layouts:{}},ids,legacy).active,"default");assert.equal(cleanName("  "), "");
 console.log("Named sidebar profiles, migration, independent working snapshots and persistence PASS");
}

{
const {favoriteTarget,favoriteLabel,paintTileFavorite,toggleTileFavorite}=require("../experimental.js");
const episode={local:{id:"ep1",kind:"tv"}},movie={local:{id:"m1",kind:"movie"}},saved=new Set(),api={has:(r,scope)=>saved.has(r.id+":"+scope),toggle:(r,scope)=>{const k=r.id+":"+scope;if(saved.has(k))saved.delete(k);else saved.add(k);return true;}};
assert.equal(favoriteTarget(episode,"resume").scope,"episode");assert.equal(favoriteTarget(episode,"next").scope,"episode");assert.equal(favoriteTarget(episode,"tabTV").scope,"series");assert.equal(favoriteTarget(episode,"dkNavLibrary").scope,"episode");assert.equal(favoriteTarget({radio:true,local:episode.local},"libraryRadio"),null);assert.equal(favoriteTarget({local:null},"discover"),null);
const star={dataset:{}};paintTileFavorite(star,episode,"resume",api);assert.equal(star.textContent,"☆");assert(toggleTileFavorite(episode,"resume",api));paintTileFavorite(star,episode,"resume",api);assert.equal(star.textContent,"★");assert.equal(favoriteLabel(episode,"tabTV",api),"Add to Favorites");assert(toggleTileFavorite(movie,"tabMovies",api));assert.equal(favoriteLabel(movie,"dkNavLibrary",api),"Remove from Favorites");assert(toggleTileFavorite(episode,"resume",api));assert.equal(favoriteLabel(episode,"resume",api),"Add to Favorites");paintTileFavorite(star,null,"resume",api);assert.equal(star.hidden,true);
console.log("Live tile favorite scope, toggling, sync and missing media checks PASS");
}
