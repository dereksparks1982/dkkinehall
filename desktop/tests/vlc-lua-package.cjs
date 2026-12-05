"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const player=fs.readFileSync(path.join(__dirname,"../../docs/player.js"),"utf8");
const a=host.indexOf("function normalizeLuaPackage("),b=host.indexOf("function luaRecordValid(",a);
assert(a>=0&&b>a);
const ctx=vm.createContext({Buffer});
vm.runInContext(host.slice(a,b),ctx);
const source="return 1",good={entry:"main.lua",files:[{path:"main.lua",source},{path:"modules/a.lua",source:"return 2"}]};
ctx.source=source;ctx.value=good;assert.equal(vm.runInContext("normalizeLuaPackage(source,value)",ctx).files.length,2);
for(const invalid of ["../escape.lua","/a.lua","a/../b.lua","a\\b.lua","a;bad.lua","main.lua"]){
 ctx.value={...good,files:[...good.files,{path:invalid,source:"return 3"}]};
 assert.throws(()=>vm.runInContext("normalizeLuaPackage(source,value)",ctx),/Invalid Lua package module/);
}
ctx.value={...good,entry:"unknown.lua"};assert.throws(()=>vm.runInContext("normalizeLuaPackage(source,value)",ctx),/Invalid Lua package entry/);
ctx.value={...good,files:[...good.files,{path:"modules/a.lua/b.lua",source:"return 3"}]};assert.throws(()=>vm.runInContext("normalizeLuaPackage(source,value)",ctx),/path conflict/);
assert.match(host,/child\.on\("close",\(code,signal\)=>\{cleanPackage\(\);/);
assert.match(player,/folderPicker\.webkitdirectory=true/);
console.log("Lua package source validation passed");
