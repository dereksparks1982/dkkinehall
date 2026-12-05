"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {favoriteLabel,paintTileFavorite,toggleTileFavorite}=require("../experimental.js");
const radioStationId="rb:12345678-1234-1234-1234-123456789abc";
const selection={radio:true,radioStationId};
const saved=new Set();
const api={radioHas:id=>saved.has(id),radioToggle:id=>{if(saved.has(id))saved.delete(id);else saved.add(id);return true;}};
const star={dataset:{}};
paintTileFavorite(star,selection,"libraryRadio",api);
assert.equal(star.textContent,"☆");
assert.equal(favoriteLabel(selection,"libraryRadio",api),"Add to Radio Favourites");
assert.equal(toggleTileFavorite(selection,"libraryRadio",api),true);
paintTileFavorite(star,selection,"libraryRadio",api);
assert.equal(star.textContent,"★");assert.equal(star.dataset.favorite,"true");
assert.equal(toggleTileFavorite(selection,"libraryRadio",api),true);
paintTileFavorite(star,selection,"libraryRadio",api);
assert.equal(star.textContent,"☆");assert.equal(star.dataset.favorite,"false");
for(const file of ["experimental.js","metro-sidebar.js"]){
 const code=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
 assert(code.includes('addEventListener("dk-radio-favorites-changed",refreshFavorites)'));
 assert(code.includes('removeEventListener("dk-radio-favorites-changed",refreshFavorites)'));
}
console.log("Live tile favourite model and event wiring checks passed");
