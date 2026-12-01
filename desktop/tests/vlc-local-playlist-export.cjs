"use strict";
// Keep native M3U8 export additive and reachable through the existing Media menu.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const host=read("desktop/library-host.cjs"),preload=read("desktop/library-preload.cjs"),
 player=read("docs/player.js");
for(const source of [host,preload,player])new vm.Script(source);
assert(host.includes('async function exportLocalPlaylist(sources){'));
assert(host.includes('localPlaylistExportBusy'));
assert(host.includes('if(!Array.isArray(sources)||sources.length<1||sources.length>256)'));
assert(host.includes('source.kind==="native"&&source.id!==native.fileIdentity(file)'));
assert(host.includes('pathToFileURL(file).href'),"Must escape playlist file URLs");
for(const ext of ["m3u8","pls","xspf","wpl","asx"]){
 assert(host.includes('extensions:["'+ext+'"]'),"Export must offer "+ext);
 assert(host.includes('extension===".'+ext+'"'),"Export must serialize "+ext);
}
assert(host.includes("const xmlEscape=value=>"),"XML-based playlists must escape URI text");
assert(host.includes('<track><location>'),"XSPF track locations retained");
assert(host.includes('<media src="'),"WPL media entries retained");
assert(host.includes('<entry><ref href="'),"ASX entries retained");
assert(host.includes('Buffer.byteLength(contents,"utf8")>1024*1024'));
assert(host.includes('fs.promises.open(temporary,"wx",0o600)'));
assert(host.includes('fs.promises.link(temporary,destination)'),"Never overwrite a playlist");
assert(host.includes('ipcMain.handle("dk-library:export-local-playlist"'));
assert(host.includes('if(!onlyPlayer(event)||activePage!=="player")'));
assert(preload.includes('exportLocalPlaylist:files=>'));
assert(preload.includes('libWebUtils?.getPathForFile?.(file)'));
assert(preload.includes('libIpc.invoke("dk-library:export-local-playlist",sources)'));
assert(player.includes('saveLocalPlaylist=async()=>'));
assert(player.includes('state.queue.slice(Math.max(0,state.current))'));
assert(player.includes('["Save Up Next playlist…"'));
assert.equal(player.split('"Save Up Next playlist…"').length-1,1,"One menu entry only");
assert(host.includes('async function importLocalPlaylist(language)'),"Original import retained");
assert(player.includes('["Import local playlist…"'),"Original import menu retained");
console.log("DK Kinehall native M3U8 export source regression PASS");
