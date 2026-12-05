"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const host=fs.readFileSync(path.join(__dirname,"../codec-host.cjs"),"utf8");
const a=host.indexOf("function normalizeNativeBluray("),b=host.indexOf("\nasync function nativeBlurayDirectory",a);
const normalize=new Function(host.slice(a,b)+"\nreturn normalizeNativeBluray")();
const row={playlist:12,duration:90,clips:2,angles:2,chapterCount:3,chapters:[0,30,60]};
assert.deepEqual(normalize([row])[0].chapters,[0,30,60]);
for(const chapters of [[1,30,60],[0,60,30],[0,30,90],[0,30],[0,30,30]]){const r=normalize([{...row,chapters}])[0];assert.deepEqual(r.chapters,[]);assert.equal(r.chapterCount,3)}
console.log("PASS native chapter validation; real disc and worker ABI acceptance required");
