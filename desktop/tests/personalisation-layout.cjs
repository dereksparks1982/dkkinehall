"use strict";const assert=require("node:assert/strict"),api=require("../../docs/personalisation-layout.js");
function check(s){for(const live of [false,true]){const r=api.rows(s,live),all=[...r.top,...r.bottom];assert.equal(all.length,live?9:8);assert.equal(new Set(all).size,all.length);assert(r.top.length>=4&&r.top.length<=5&&r.bottom.length>=4&&r.bottom.length<=5);if(!live){assert.equal(r.top.length,4);assert.equal(r.bottom.length,4);assert(!all.includes("guide"));}}}
for(const live of [false,true])for(const id of api.ids)for(const row of ["top","bottom"])for(let i=0;i<=5;i++){let s=api.move(api.defaults(),id,row,i,live);check(s);for(const id2 of api.ids){s=api.move(s,id2,row,i,!live);check(s);}}
const moved=api.move(api.defaults(),"guide","top",2,true);assert.equal(moved.liveTop,5);assert.equal(api.rows(moved,true).top[2],"guide");assert.deepEqual(api.move({...moved,locked:true},"guide","bottom",0,true).order,moved.order);
check(api.normalize({version:1,order:["open","open","bad"],liveTop:8}));assert.equal(api.defaults().locked,false);console.log("PASS Personalisation capacity, identity, Guide and lock fixtures");

assert.deepEqual(api.rows(api.defaults(),false),{top:["windows","picture","audio","more"],bottom:["queue","library","open","record"]});
assert.deepEqual(api.rows(api.normalize({version:1,order:[...api.ids],liveTop:4,appearance:{audio:{color:"#112233"}}}),false),api.rows(api.defaults(),false));
const custom=api.move(api.defaults(),"audio","bottom",1,false);assert.notDeepEqual(custom.order,api.defaults().order);assert.deepEqual(api.normalize(JSON.parse(JSON.stringify(custom))).order,custom.order);
assert.deepEqual(api.normalize({...custom,version:1}).order,custom.order);
