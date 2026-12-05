"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const api=require("../../docs/subtitle-text.js");
const html=fs.readFileSync(path.join(__dirname,"../../docs/index.html"),"utf8");
const js=fs.readFileSync(path.join(__dirname,"../../docs/player.js"),"utf8");
const accept=html.match(/id="subtitlePicker"[^>]*accept="([^"]+)"/)[1].split(",").filter(x=>x.startsWith(".")).map(x=>x.slice(1));
assert.deepEqual([...accept].sort(),[...api.externalExtensions].sort());
for(const ext of api.externalExtensions){assert(api.supportsFilename("film."+ext));assert(api.supportsFilename("FILM."+ext.toUpperCase()));}
for(const name of ["film","film.exe","film.srt.exe",".",""])assert(!api.supportsFilename(name));
assert(js.includes("DKSubtitleText.externalExtensions.map"));
assert(js.includes("DKSubtitleText?.supportsFilename(file.name)"));
assert(js.includes("file.size>8*1024*1024"));
assert(api.toWebVTT('10,20,"Legacy cue"',"x.pjs").includes("00:00:01.000 --> 00:00:02.000"));
assert.throws(()=>api.toWebVTT("ordinary prose","x.txt"));
console.log("PASS external subtitle extension registry");
