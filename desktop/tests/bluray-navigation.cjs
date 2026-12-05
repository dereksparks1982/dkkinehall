"use strict";
/* Standalone Blu-ray option regression. Run with node desktop/tests/bluray-navigation.cjs.
 * Does not require a disc, an Electron process or installed FFmpeg.
 */
const assert=require("node:assert/strict");
const {validate,inputArgs,MAX_CHAPTER,MAX_ANGLE}=require("../bluray-navigation.cjs");

assert.deepEqual(validate(-1),{playlist:-1,chapter:1,angle:1});
assert.deepEqual(validate(99999,MAX_CHAPTER,MAX_ANGLE),{playlist:99999,chapter:MAX_CHAPTER,angle:MAX_ANGLE});
assert.deepEqual(inputArgs({playlist:-1,chapter:1,angle:1}),["-protocol_whitelist","bluray,file","-f","mpegts"]);
assert.deepEqual(inputArgs({playlist:12,chapter:5,angle:2}),["-protocol_whitelist","bluray,file","-playlist","12","-angle","1","-chapter","5","-f","mpegts"]);
assert.deepEqual(inputArgs({playlist:12,chapter:1,angle:1}),["-protocol_whitelist","bluray,file","-playlist","12","-f","mpegts"]);
assert.deepEqual(inputArgs({playlist:2,chapter:3,angle:1}),["-protocol_whitelist","bluray,file","-playlist","2","-chapter","3","-f","mpegts"]);
for(const [playlist,chapter,angle] of [[-2,1,1],[100000,1,1],[1,0,1],[1,1000,1],[1,1,0],[1,1,10],[1,NaN,1],[1,1,Infinity],[1,2.5,1],["3",1,1]]){
 assert.throws(()=>validate(playlist,chapter,angle),/Invalid Blu-ray/);
}
assert.throws(()=>validate(12,1,3,{playlist:12,angles:2}),/does not exist/);
assert.deepEqual(validate(12,4,2,{playlist:12,angles:2}),{playlist:12,chapter:4,angle:2});
assert.deepEqual(validate(12,4,2,{playlist:14,angles:1}),{playlist:12,chapter:4,angle:2});
assert.equal(inputArgs({playlist:12,chapter:1,angle:9}).at(-3),"8");
console.log("Blu-ray playlist/chapter/angle input validation passed.");
