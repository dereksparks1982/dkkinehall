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
// Actual directory fixtures exercise the native reader, not only name ranking.
async function verifyConventionalSubtitleFolders(){
 const os=require("node:os"),tmp=fs.mkdtempSync(path.join(os.tmpdir(),"dk-kinehall-subs-"));
 try{
  const video=path.join(tmp,"Episode.S01E02.mkv"),subs=path.join(tmp,"Subs");
  fs.writeFileSync(video,"selected-video");fs.mkdirSync(subs);
  fs.writeFileSync(path.join(subs,"Episode.S01E02.en.srt"),"1\\n00:00:01,000 --> 00:00:02,000\\nHello");
  fs.writeFileSync(path.join(subs,"WrongShow.en.srt"),"wrong");
  let result=await sidecar.read(video);
  assert.equal(result.name,"Episode.S01E02.en.srt");
  assert.equal(result.language,"en");
  assert.match(Buffer.from(result.data,"base64").toString("utf8"),/Hello/);
  fs.writeFileSync(path.join(tmp,"Episode.S01E02.srt"),"root-wins");
  result=await sidecar.read(video);
  assert.equal(result.name,"Episode.S01E02.srt");
  assert.equal(Buffer.from(result.data,"base64").toString("utf8"),"root-wins");
  fs.rmSync(path.join(tmp,"Episode.S01E02.srt"));
  fs.rmSync(subs,{recursive:true,force:true});
  const others=path.join(tmp,"external"),linked=path.join(tmp,"Subs");
  fs.mkdirSync(others);
  fs.writeFileSync(path.join(others,"Episode.S01E02.srt"),"must-not-read");
  fs.symlinkSync(others,linked,"dir");
  assert.equal(await sidecar.read(video),null,"Symlinked subtitle directories must be ignored");
  fs.rmSync(linked);
  const subtitles=path.join(tmp,"Subtitles");fs.mkdirSync(subtitles);
  fs.writeFileSync(path.join(subtitles,"Episode.S01E02.eng.vtt"),"WEBVTT\\n\\n00:00:01.000 --> 00:00:02.000\\nEnglish");
  result=await sidecar.read(video);
  assert.equal(result.name,"Episode.S01E02.eng.vtt");
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
verifyConventionalSubtitleFolders().then(()=>
 console.log("VLC-style adjacent and Subs/Subtitles fallback subtitle discovery, existing CC integration: PASS")
).catch(error=>{console.error(error);process.exitCode=1;});
