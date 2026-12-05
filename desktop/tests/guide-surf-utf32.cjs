"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8"),api=require("../../docs/subtitle-text.js");
function encode(s,little,bom){const cps=[...(bom?[0xfeff]:[]),...Array.from(s,x=>x.codePointAt(0))],b=new Uint8Array(cps.length*4),v=new DataView(b.buffer);cps.forEach((x,i)=>v.setUint32(i*4,x,little));return b;}
for(const little of [true,false])for(const bom of [true,false]){
 const s="1\n00:00:01,000 --> 00:00:02,000\nПривет مرحبا 😀";
 assert.equal(api.decodeBytes(encode(s,little,bom),bom?"auto":little?"utf-32le":"utf-32be"),s);
}
for(const bad of [new Uint8Array([255,254,0,0,1]),new Uint8Array([255,254,0,0,0,216,0,0]),new Uint8Array([0,0,254,255,0,17,0,0])])assert.throws(()=>api.decodeBytes(bad));
assert.match(read("docs/index.html"),/id="nowTitle">Nothing playing<\/div><button[^>]+id="dkNowFavourite"/);
assert.match(read("docs/live-tv.js"),/row.httpHeaders\|\|null,stayInGuide\)/);
assert.match(read("docs/classic-guide.js"),/if\(!keyboardMoving&&e.detail<=1\)tuneRow\(row\)/);
console.log("PASS UTF-32 and guide wiring source checks");
