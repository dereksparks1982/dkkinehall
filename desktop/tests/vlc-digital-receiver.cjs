"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {inspect,required}=require("../digital-audio-route.cjs");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const card={card:"card0",id:"PCH",elds:[{connected:true,valid:true,connector:"card0/eld#0.0",
 name:"AV receiver",formats:["LPCM","AC3","DTS","EAC3","DTSHD","TRUEHD"]}]};
for(const [codec,format] of Object.entries(required)){
 const result=inspect("alsa/hdmi:CARD=PCH,DEV=0",codec,[card]);
 assert.equal(result.status,"advertised",codec);
 assert.equal(result.codec,format,codec);
 assert.equal(result.evidence.connector,"card0/eld#0.0");
}
assert.equal(inspect("alsa/hdmi:CARD=PCH,DEV=0","truehd",[{...card,elds:[{...card.elds[0],formats:["LPCM","AC3"]}]}]).status,"unsupported");
assert.equal(inspect("alsa/hdmi:CARD=PCH,DEV=0","ac3",[{...card,elds:[{...card.elds[0],connected:false,valid:false}]}]).status,"disconnected");
assert.equal(inspect("alsa/hdmi:CARD=PCH,DEV=0","ac3",[{...card,elds:[{...card.elds[0],connected:true,valid:false}]}]).status,"unverified","Connected receiver with stale ELD must not be declared disconnected");
assert.match(inspect("alsa/hdmi:CARD=PCH,DEV=0","ac3",[{...card,elds:[{...card.elds[0],connected:true,valid:false}]}]).reason,/not valid/);
assert.equal(inspect("alsa/hdmi:CARD=PCH,DEV=0","ac3",[{...card,elds:[card.elds[0],{...card.elds[0],connector:"card0/eld#0.1"}]}]).status,"unverified");
assert.equal(inspect("alsa/hdmi:CARD=PCH,DEV=0","ac3",[]).status,"unverified");
assert.equal(inspect("alsa/spdif:CARD=PCH,DEV=0","ac3",[]).status,"unverified","SPDIF must not require HDMI ELD");
assert.equal(inspect("alsa/iec958:CARD=PCH","dts",[]).status,"unverified");
assert.equal(inspect("http://localhost/","ac3",[card]).status,"invalid");
assert.equal(inspect("alsa/hdmi:CARD=PCH,DEV=0","aac",[card]).status,"unsupported");
const host=read("desktop/codec-host.cjs"),preload=read("desktop/codec-preload.cjs"),ui=read("docs/player.js");
const bundle=read("maintenance/codec_bundle.py"),sync=read("maintenance/sync_original_runtime.py");
assert(host.includes("digitalReceiverRoute(device,codec)"));
assert(host.includes('["unsupported","disconnected"].includes(route.status)'));
assert(host.includes('route.evidence?.connector!==s.receiverEvidence.connector'),"Receiver loss must close native session");
assert(host.includes('ipcMain.handle("dk-codec:digital-route"'),"Authenticated IPC must expose read-only route");
assert(preload.includes('digitalRoute:(device,codec)=>ipcRenderer.invoke("dk-codec:digital-route"'));
assert(ui.includes("explainDigitalRoute=async"),"Existing Audio settings must show receiver compatibility");
assert(ui.includes("decoded audio retained"),"PCM fallback must be user-visible");
assert(bundle.includes('APP_PREFIX+"desktop/digital-audio-route.cjs"') &&
 bundle.includes('"resources/app/desktop/digital-audio-route.cjs"'),"All codec packaging modes must include route policy");
assert(sync.includes('archive.extractfile("./resources/app/desktop/digital-audio-route.cjs")'));
console.log("VLC native HDMI receiver evidence, codec capability and safe fallback policy PASS");
