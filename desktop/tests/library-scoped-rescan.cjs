"use strict";
/* Scoped scan regression: movie rescans must never mark unscanned TV videos
 * missing (and vice versa). Does not touch any user's video or local DB. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.resolve(__dirname,"../..",p),"utf8");
const home=read("docs/library-home.js"),store=read("docs/library-store.js");
const host=read("desktop/library-host.cjs"),preload=read("desktop/library-preload.cjs");
const css=read("docs/library-home.css"),html=read("docs/library.html");
for(const [name,source] of [["home",home],["store",store],["host",host],["preload",preload]])new vm.Script(source,{filename:name});
assert(home.includes('n.rescan.textContent=mode==="tv"?"Rescan TV":"Rescan Movies"'));
assert(home.includes('append(addFolder,rescan)'),"both actions beside each other");
assert(home.includes('scan(true,mode)'),"page action scopes the scan");
assert(home.includes('n.rescan.hidden=n.addFolder.hidden||studioOpen'),"only collection pages");
assert(home.includes('n.rescan.disabled=scanning||maintaining'),"busy operations guarded");
assert(home.includes('nativeBridge.discover(manual,scopeKind)'),"native scope forwarded");
assert(home.includes('selectedSources=scopeKind?assignedSources.filter(source=>source.kind===scopeKind):assignedSources'));
assert(preload.includes('discover:(manual,kind=null)=>libIpc.invoke("dk-library:discover",Boolean(manual),kind||null)'));
assert(host.includes('const selected=kind?sources.filter(source=>source.kind===kind):sources'));
assert(host.includes('scopeRoots:kind?selected.map(source=>source.path):null'));
assert(store.includes('const scopeRoots=Array.isArray(scan.scopeRoots)'));
assert(store.includes('row.nativeRoot===root'));
assert(css.includes('.dk-cinema #dkCinemaCollection>.section-heading .dk-cinema-rescan'));
assert(css.includes('#dkCinemaRescan[hidden]'));
assert(html.includes('library-home.js?v=20261201-rescan-pages20'));
assert(html.includes('library-home.css?v=20261201-rescan-pages20'));
const begin=store.indexOf("async function ingestNative(scan){");
const end=store.indexOf("// Consolidate obsolete catalog records",begin);
assert(begin>=0&&end>begin);
const rows=[
 {id:"native:"+"a".repeat(64),source:"native",nativePath:"/media/owner/Movies/Film.mkv",nativeRoot:"/media/owner/Movies",missing:false},
 {id:"native:"+"b".repeat(64),source:"native",nativePath:"/media/owner/TV/Show.mkv",nativeRoot:"/media/owner/TV",missing:false}
];
const updates=[];
const ingest=new Function("entries","putBatch","changed","excludedDiscovery",store.slice(begin,end)+"\nreturn ingestNative;")(
 async()=>rows,async(_table,items)=>updates.push(...items),()=>{},()=>false);
(async()=>{
 const tv=await ingest({items:[],scopeRoots:["/media/owner/TV"],complete:true});
 assert.equal(tv.missing,1);assert.deepEqual(updates.map(x=>x.nativeRoot),["/media/owner/TV"]);
 updates.length=0;
 const movie=await ingest({items:[],scopeRoots:["/media/owner/Movies"],complete:true});
 assert.equal(movie.missing,1);assert.deepEqual(updates.map(x=>x.nativeRoot),["/media/owner/Movies"]);
 updates.length=0;
 const none=await ingest({items:[],scopeRoots:[],complete:true});
 assert.equal(none.missing,0);assert.equal(updates.length,0);
 const partial=await ingest({items:[],scopeRoots:["/media/owner/Movies"],complete:false});
 assert.equal(partial.missing,0);assert.equal(updates.length,0);
 console.log("Rescan TV / Movies controls and isolated missing-file accounting PASS");
})().catch(error=>{console.error(error);process.exitCode=1;});
