"use strict";
const assert=require("node:assert/strict"),api=require("../../docs/secondary-personalisation.js");
assert.deepEqual(api.order(["b","b","obsolete"],["a","b","c"]),["b","a","c"]);
assert.deepEqual(api.move(["b","a"],["a","b","c"],"a",1),["b","c","a"]);
assert.deepEqual(api.move([],["a","b"],"a",-1),["a","b"]);
const s=api.normalize({version:1,groups:{toolbar:{locked:true,order:["a","a","b"]}},appearance:{a:{label:" Test ",color:"#ABCDEF"},b:{color:"bad"}}});
assert.equal(s.groups.toolbar.locked,true);assert.deepEqual(s.groups.toolbar.order,["a","b"]);assert.equal(s.appearance.a.label,"Test");assert.equal(s.appearance.a.color,"#abcdef");assert.equal(s.appearance.b,undefined);
console.log("PASS secondary personalisation model");
