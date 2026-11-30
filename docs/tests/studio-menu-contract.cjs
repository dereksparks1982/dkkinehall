"use strict";
/* Source-level menu contract checks. Run locally with:
 * node docs/tests/studio-menu-contract.cjs
 * These checks do NOT stand in for installed Electron pointer/keyboard tests.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const base=path.resolve(__dirname,"..");
const root=path.resolve(base,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const player=read("docs/player.js");
const library=read("docs/library-home.js");
const dismiss=read("docs/ui-dismiss.js");
const bridge=read("desktop/library-preload.cjs");
const host=read("desktop/library-host.cjs");
const stylesheet=read("docs/player.css");
const libraryHTML=read("docs/library.html");
const playerHTML=read("docs/index.html");

assert.match(library,/close=cinemaButton\("×","×",\(\)=>dlg\.close\(\)\)/,
 "DK Studio must render one close X, not a separate Close button");
assert.match(library,/close\.classList\.add\("dk-ui-close"\)/);
assert.match(dismiss,/const existing=dismissButton\(d\)/);
assert.match(dismiss,/if\(existing\)\{/);
assert.match(dismiss,/if\(!d\.open\)return;/);
assert.match(dismiss,/existing\.dataset\.dkClosePrepared="1"/);
assert.match(dismiss,/existing\.classList\.add\("dk-ui-close"\)/);
assert.match(dismiss,/existing\.title=existing\.getAttribute\("aria-label"\)/);
assert.match(dismiss,/x\.onclick=\(\)=>closeDialog\(d\)/);
assert.match(dismiss,/if\(start\.d!==topDialog\(\)\|\|Math\.hypot/);
assert.match(dismiss,/if\(d\)\{event\.preventDefault\(\);event\.stopImmediatePropagation\(\);closeDialog\(d\);\}/);

const menuStart=player.indexOf("    const entries=[");
const menuEnd=player.indexOf("    let active=null;const groups=[]",menuStart);
assert(menuStart>=0&&menuEnd>menuStart,"Player application-menu declaration must exist");
const menu=player.slice(menuStart,menuEnd);
const names=["Media","Playback","Audio","Video","Subtitle","Studio","View","Settings"];
for(const name of names)
 assert(menu.includes('["'+name+'",['),"Missing Player menu "+name);
const declaredMenus=[...menu.matchAll(/^      \["([^"]+)",\[$/gm)].map(m=>m[1]);
assert.deepEqual(declaredMenus,names,"Player menu groups must be unique and consistently ordered");
for(let i=0;i<declaredMenus.length;i++){
 const start=menu.indexOf('["'+declaredMenus[i]+'",['),end=i+1<declaredMenus.length?menu.indexOf('["'+declaredMenus[i+1]+'",[',start):menu.length;
 const actions=[...menu.slice(start,end).matchAll(/^        \["([^"]+)",/gm)].map(m=>m[1]);
 assert.equal(new Set(actions).size,actions.length,"Duplicate labeled action in "+declaredMenus[i]);
}
assert(!menu.includes('["Tools",['),"Top-level Tools menu should be named Studio");
for(const name of ["Video Studio","Audio Studio","Disc Studio","Cover Designer","Restoration Studio"])
 assert(menu.includes('["'+name+'",()=>openStudioWorkspace('),"Missing workspace route "+name);
assert.match(menu,/\["Open optical disc…",\(\)=>click\("dkOpenDVD"\)/);
assert.match(menu,/\["Open network media…",\(\)=>click\("dkOpenNetwork"\)/);
assert(!menu.slice(menu.indexOf('["Studio",['),menu.indexOf('["View",[')).includes('["Server",'),
 "Server is not a Studio tool");
assert(stylesheet.includes('[data-menu="studio"]')&&!stylesheet.includes('[data-menu="tools"]'),
 "Studio styling must follow its renamed menu key");

const workspaceKinds=["video","audio","disc","cover","restore"];
for(const kind of workspaceKinds){
 assert(library.includes('["'+kind+'",')||library.includes(kind+':[['),"Studio workspace missing "+kind);
 assert(bridge.includes('studio-(video|audio|disc|cover|restore)'),"Preload allowlist missing");
 assert(host.includes('^studio-(video|audio|disc|cover|restore)$'),"Host allowlist missing");
}
for(const command of ["trim-video","join-videos","video-conversion","audio-extraction","screen-recording","broadcast-diagnostics","disc"]){
 assert(library.includes('"'+command+'"'),"Studio action missing "+command);
 assert(host.includes('"'+command+'"'),"Native tool target missing "+command);
}
assert(bridge.includes('onOpenStudio:callback=>subscribe("dk-library:open-studio",callback)'));
assert(library.includes("nativeBridge.onOpenStudio?.(workspace=>openStudio(workspace))"));
assert(host.includes('home.webContents.send("dk-library:open-studio",category.slice(7))'));
assert(player.includes('close.dataset.dkDialogClose="true"'));
assert.match(libraryHTML,/library-home\\.js\\?v=[0-9]{8}-[a-z0-9-]+/,"Library home must use a versioned script asset");
assert.match(playerHTML,/player\\.js\\?v=[0-9]{8}-[a-z0-9-]+/,"Player must use a versioned script asset");
console.log("DK Studio menu/dialog source-contract checks passed; installed GUI acceptance still required.");
