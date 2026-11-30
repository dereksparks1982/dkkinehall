"use strict";
/* Node source regression, not a real disc or DVD VM acceptance test.
 * Run: node docs/tests/dvd-menu-navigation.cjs
 */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const nav=require("../dvd-menu-navigation.js");

const menus=nav.normalize([
 {vts:0,lu:1,pgc:1,programs:3,language:"en",type:3},
 {vts:2,lu:2,pgc:5,programs:2,language:"ru",type:7},
 {vts:0,lu:1,pgc:1,programs:8,language:"en",type:3}, // duplicate
 {vts:2,lu:2,pgc:7,programs:0,language:"ru",type:7}, // invalid
 {vts:-1,lu:2,pgc:5,programs:2,language:"ru",type:7}, // invalid
 {vts:2,lu:1,pgc:6,programs:2,language:"invalid",type:999}
]);
assert.equal(menus.length,3);
assert(Object.isFrozen(menus[0]));
assert.equal(menus[0].programs,3);
assert.equal(menus[2].language,"");
assert.equal(menus[2].type,0);
assert.equal(nav.nextIndex(-1,menus.length,1),0);
assert.equal(nav.nextIndex(0,menus.length,-1),menus.length-1);
assert.equal(nav.nextIndex(2,menus.length,1),0);
assert.equal(nav.nextIndex(0,0,1),-1);
assert.equal(nav.nextProgram(1,3,-1),3);
assert.equal(nav.nextProgram(3,3,1),1);
assert.equal(nav.nextProgram(2,3,1),3);
assert.deepEqual(nav.coordinates(menus[0],2),{vts:0,lu:1,pgc:1,pg:2});
assert.equal(nav.coordinates(menus[0],4),null);
assert.equal(nav.coordinates(menus[0],0),null);
assert.match(nav.caption(menus[0]),/Root menu/);
assert.match(nav.caption(menus[1],true),/Меню глав/);
assert.equal(nav.normalize(Array(600).fill({vts:0,lu:1,pgc:1,programs:1})).length,1);
assert.equal(nav.normalize(null).length,0);

const player=fs.readFileSync(path.resolve(__dirname,"../player.js"),"utf8");
const host=fs.readFileSync(path.resolve(__dirname,"../../desktop/codec-host.cjs"),"utf8");
const html=fs.readFileSync(path.resolve(__dirname,"../index.html"),"utf8");
assert.match(player,/menuBrowser\.addEventListener\("keydown",event=>/);
assert.match(player,/ArrowUp:\(\)=>selectMenuDelta\(-1\)/);
assert.match(player,/ArrowRight:\(\)=>selectProgramDelta\(1\)/);
assert.match(player,/menuPreview\.click\(\)/);
assert.match(player,/dvdMenuCoordinates:entry\.dvdMenu===true/);
assert.match(host,/menuCoordinates:\{lu:menu\.lu,vts:menu\.vts,pgc:menu\.pgc,pg:menu\.pg\}/);
assert(html.indexOf("dvd-menu-navigation.js")<html.indexOf("player.js"));
console.log("DVD IFO menu-program navigation regression passed (authored button VM remains separate).");
