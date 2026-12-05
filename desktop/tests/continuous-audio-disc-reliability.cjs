"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const player=fs.readFileSync(path.join(__dirname,"../../docs/player.js"),"utf8");
const host=fs.readFileSync(path.join(__dirname,"../codec-host.cjs"),"utf8");
function extract(s,a,b){const start=s.indexOf(a),end=s.indexOf(b,start);assert(start>=0&&end>start);return s.slice(start,end);}
const ctx=vm.createContext({Buffer});
vm.runInContext(extract(player,"function continuousAudioResume(","  // Keep a second local audio decoder"),ctx);
for(const [item,resume,expected] of [
 [{key:"a"},{a:12},true],[{key:"a"},{a:0},false],
 [{key:"a",libraryResumeOverride:0},{a:12},false],
 [{key:"a",libraryResumeOverride:14},{a:0},true],[{key:"a"},{},false]
]){ctx.item=item;ctx.resume=resume;assert.equal(vm.runInContext("continuousAudioResume(item,resume)",ctx),expected);}
assert.match(player,/eq\.replayGainMode==="off"&&!audioDelayFor\(from\)&&!audioDelayFor\(next\)/);
assert.match(player,/media\.currentSrc!==handoff\.audio\.currentSrc/);
assert.match(player,/entry\.source!==next\.src/);
assert.match(player,/if\(seamlessHandoff===handoff\)resetSeamlessAudio/);
assert.match(player,/directoryRevision!==bdDirectoryRevision/);
vm.runInContext(extract(host,"function parseBlurayPlaylist(","const blurayDirectoryPython="),ctx);
const b=Buffer.alloc(160);b.write("MPLS0200");b.writeUInt32BE(40,8);b.writeUInt32BE(90,12);
b.writeUInt32BE(40,40);b.writeUInt16BE(1,46);b.writeUInt16BE(32,50);b.write("00001M2TS",52);b.writeUInt32BE(45000,64);b.writeUInt32BE(135000,68);
b.writeUInt32BE(58,90);b.writeUInt16BE(4,94);
for(const [i,stamp] of [0,45000,90000,135000].entries()){const pos=96+i*14;b[pos+1]=1;b.writeUInt16BE(0,pos+2);b.writeUInt32BE(stamp,pos+4);}
ctx.b=b;const result=vm.runInContext("parseBlurayPlaylist(b,7)",ctx);assert.equal(result.duration,2);assert.deepEqual(Array.from(result.chapters),[0,1]);
assert.match(host,/\.find\(row=>row\.playlist===source\.playlist\)\|\|null/);
console.log("Continuous audio and Blu-ray reliability fixtures passed");
