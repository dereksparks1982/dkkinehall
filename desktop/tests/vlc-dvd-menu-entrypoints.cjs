"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"../..",p),"utf8");
const host=read("desktop/codec-host.cjs"),player=read("docs/player.js"),worker=read("docs/dvdnav-session.py"),lua=read("docs/kinehall-lua.py");
for(const [name,id] of [["root",3],["title-menu",2],["subtitle-menu",4],["audio-menu",5],["angle-menu",6],["chapter-menu",7]]){
 assert(host.includes('"'+name+'"'));assert(player.includes('["'+name+'",'));assert(worker.includes('"'+name+'": '+id));
}
assert(host.includes("if(!dvdVMMenuActions.has(action))throw Error"));
assert(player.includes("vmMenuActions.has(b.dataset.action)"));
assert(worker.includes("self.menu(self.handle, MENU_IDS[action])"));
assert(lua.includes("(n or 1)*32"));
console.log("PASS authored DVD menu wiring and Lua volume source guard");
