"use strict";
/* Structural regression for live playback and guide wiring.
 * Independent of network outages, regional broadcaster restrictions and tuners.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const ui=read("docs/live-tv.js"),player=read("docs/player.js"),css=read("docs/player.css");
const virtual=read("desktop/virtual-tv.cjs"),codec=read("desktop/codec-host.cjs"),host=read("desktop/library-host.cjs");
const index=read("docs/index.html"),lib=read("docs/library.html");
for(const source of [ui,player,virtual,codec,host])new vm.Script(source);
assert(css.includes("html.dk-standalone .screen > .dk-live-player-tools{"),"Live controls have a scoped positioning rule");
assert(css.includes("left:auto!important;right:12px!important;top:12px!important;"),"Live controls are top-right");
assert(css.includes("max-width:min(410px,44%)!important"),"Notifications remain compact");
assert(index.includes("player.css?v=20261201-live-repair2"));
assert(index.includes("player.js?v=20261201-live-repair2"));
assert(lib.includes("live-tv.js?v=20261201-live-guide-repair2"));
assert(virtual.includes("this.codecEnv(ffmpeg)"),"Virtual encoder must inherit bundled runtime libs");
assert(virtual.includes("execFile(probe"),"FFprobe duration checks are asynchronous");
assert(!virtual.includes("spawnSync("),"Electron main thread must not block for media duration checks");
assert(virtual.includes("if(!startedOutput){"),"Virtual encoder waits for actual output");
assert(codec.includes('["udp","rtp","srt","rist","virtual"].includes(transport)'),"Virtual source uses MPEG-TS demux");
assert(codec.includes('["udp","rtp","srt","rist","virtual"].includes(active.transport)'),"Virtual playback uses MPEG-TS demux");
assert(player.includes('["dash","mms","ftp","sftp","smb","virtual"].includes(item.networkTransport)'),"Virtual Player selects native pipeline");
assert(host.includes('async function preflightLiveStream(value,headers=null)'),"External streams checked before opening");
assert(host.includes("if(kind===\"url\")await preflightLiveStream(candidates[i],httpHeaders)"),"Failed providers do not replace Player");
assert(host.includes("transport:\"virtual\""),"Virtual grants have dedicated transport");
assert(ui.includes("guideTargetNames()"),"XMLTV is selected by actual channel aliases");
assert(ui.includes('const chosen=mode==="us"?"US":'),"US directory guide selection remains automatic");
assert(ui.includes('https://vcicio.github.io/US-EPG/states/KS.xml.gz'),"Scanned Wichita lineup has regional guide option");
assert(ui.includes("guideSources"),"Playlist-provided guide URLs are preserved");
console.log("DK Kinehall TV HUD, native virtual playback, IPTV preflight, EPG wiring PASS");
