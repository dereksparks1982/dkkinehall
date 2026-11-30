"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const start=host.indexOf("function timecodeRate("),end=host.indexOf("function conversionTimecodeProbe(",start);
assert.ok(start>=0&&end>start);
const api=vm.runInNewContext(host.slice(start,end)+"\n({timecodeRate,validateStartTimecode,sourceTimecode,planStartTimecode,verifyStartTimecode})");
function checks(assert,api){
 const {timecodeRate,validateStartTimecode,sourceTimecode,planStartTimecode,verifyStartTimecode}=api;
 const probe=(value,rate="25/1",extra=[])=>({format:{tags:value?{timecode:value}:{}},streams:[{index:0,codec_type:"video",avg_frame_rate:rate,r_frame_rate:rate},...extra]});
 assert.equal(timecodeRate("60000/2002").rate,"30000/1001");assert.equal(timecodeRate("0/0"),null);assert.equal(timecodeRate("50/1"),null);
 assert.equal(validateStartTimecode("01:02:03;04","30000/1001").drop,true);assert.equal(validateStartTimecode("00:10:00;00","30000/1001").value,"00:10:00;00");
 for(const [label,rate] of [["00:01:00;00","30000/1001"],["00:01:00;01","30000/1001"],["00:00:00;00","25/1"],["24:00:00:00","25/1"],["00:00:00:25","25/1"],["00:60:00:00","25/1"]])assert.throws(()=>validateStartTimecode(label,rate));
 const a=planStartTimecode(probe("01:02:03:04"),-1,"preserve","");assert.equal(a.value,"01:02:03:04");assert.equal(verifyStartTimecode(probe(a.value),a),a.value);
 assert.throws(()=>verifyStartTimecode(probe("01:02:03:05"),a));assert.throws(()=>verifyStartTimecode(probe(a.value,"30/1"),a));assert.throws(()=>planStartTimecode(probe(a.value),-1,"preserve","","30000/1001"));
 assert.equal(planStartTimecode(probe(a.value),-1,"set","02:00:00;00","30000/1001").rate,"30000/1001");
 assert.equal(planStartTimecode(probe(undefined),-1,"preserve",""),null);assert.equal(planStartTimecode(probe(a.value),-1,"skip",""),null);
 const missing=probe(undefined);missing.format.tags.timecode=undefined;assert.equal(planStartTimecode(missing,-1,"preserve",""),null);
 const multi=probe(a.value,"25/1",[{index:1,codec_type:"video",avg_frame_rate:"25/1",r_frame_rate:"25/1"}]);assert.equal(sourceTimecode(multi,1).ambiguous,true);assert.throws(()=>planStartTimecode(multi,1,"preserve",""));multi.streams[1].tags={timecode:"03:00:00:00"};assert.equal(sourceTimecode(multi,1).value,"03:00:00:00");
 const conflict=probe(a.value,"25/1",[{index:2,codec_type:"data",codec_tag_string:"tmcd",tags:{timecode:"04:00:00:00"}}]);assert.throws(()=>planStartTimecode(conflict,-1,"preserve",""));
}
checks(assert,api);
console.log("PASS: SMPTE starting timecode validation and preservation");
