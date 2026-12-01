"use strict";
const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs"),vm=require("node:vm");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const sidecar=require("../subtitle-sidecar.cjs");
const video="/home/test/Film.2025.mkv";
const names=["Film.2025.ru.srt","Film.2025.en.srt","Film.2025.srt","Film.2025.en.vtt",
 "Other.srt","Film.2025.srt.exe","Film.2025.meta.txt","Film.2025.en.ass"];
assert.deepEqual(sidecar.choose(video,names).map(x=>x.name),[
 "Film.2025.srt","Film.2025.en.srt","Film.2025.en.vtt","Film.2025.en.ass","Film.2025.ru.srt"]);
assert.deepEqual(sidecar.choose(video,["Film.2025.en.srt","Other.srt"]).map(x=>x.language),["en"]);
assert.equal(sidecar.choose("relative.mp4",["relative.srt"]).length,0);
const host=read("desktop/codec-host.cjs"),preload=read("desktop/codec-preload.cjs"),player=read("docs/player.js");
for(const js of [host,preload,player,read("desktop/subtitle-sidecar.cjs")])new vm.Script(js);
assert(host.includes('ipcMain.handle("dk-codec:sidecar-subtitle"'));
assert(host.includes('selectedFile(await resolveSource(localPath,checkVideo))'));
assert(preload.includes('sidecarSubtitle:file=>'));
assert(player.includes('void loadAdjacentSubtitle(item);'));
assert(player.includes('if(activate)chooseSubtitleTrack({label, language: node.srclang});'));
assert(player.includes('state.subtitleEpoch!==subtitleEpoch'));
assert(player.includes('sidecarSubtitle:typeof rawCodecBridge.sidecarSubtitle==="function"'));
console.log("VLC-style adjacent subtitle name selection, CC preference preservation and original player integration: PASS");
