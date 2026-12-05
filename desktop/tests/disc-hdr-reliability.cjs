"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../codec-host.cjs"),"utf8");
const player=fs.readFileSync(path.join(__dirname,"../../docs/player.js"),"utf8");
function extract(a,b){const start=host.indexOf(a),end=host.indexOf(b,start);assert(start>=0&&end>start);return host.slice(start,end);}
const ctx=vm.createContext({Buffer});
vm.runInContext(extract("function parseHDRDisplay(","async function displayHDRDiagnostics(")+extract("function sourceHDRMetadata(","function parseReceiverELD(")+extract("function hdrFilterPlan(","async function hdrFiltersAvailable(")+extract("function sameDiscNode(","function dvdFolderIdentity("),ctx);
const run=s=>vm.runInContext(s,ctx);
ctx.info={hasVideo:true,hdr:"PQ",colorPrimaries:"bt2020",colorSpace:"bt2020nc",colorTransfer:"smpte2084",colorRange:"tv"};
for(const mode of ["linear","clip"]){ctx.mode=mode;assert(run("hdrFilterPlan(info,mode).expression").includes("tonemap=tonemap="+mode));}
assert.equal(run("sourceHDRMetadata({side_data_list:[{side_data_type:'Content light level metadata',max_content:null}]}).maxCLL"),null);
assert.equal(run("sameDiscNode({dev:1,ino:2,size:3,mtimeMs:4},{dev:1,ino:2,size:3,modified:4})"),true);
assert.equal(run("sameDiscNode({dev:1,ino:9,size:3,mtimeMs:4},{dev:1,ino:2,size:3,modified:4})"),false);
const edid=Buffer.alloc(256);edid.set([0,255,255,255,255,255,255,0]);edid[126]=1;
edid.set([2,3,14,0,230,6,13,1,96,64,128,226,5,224],128);
for(const off of [0,128])edid[off+127]=(256-edid.subarray(off,off+127).reduce((sum,x)=>sum+x,0)%256)%256;
ctx.edid=edid;const caps=run("parseHDRDisplay(edid)");
assert.equal(caps.peakNits,400);assert.equal(caps.averageNits,200);assert.equal(caps.minimumNits,1.0079);assert(caps.staticType1&&caps.bt2020);
assert.match(player,/discResumeOnce=returnDiscPosition/);assert.match(player,/menuRevision!==menuDirectoryRevision/);assert.match(player,/if\(completed.file\?\.dvdMenu\)/);
console.log("Disc and HDR reliability fixtures passed");
