"use strict";
const assert=require("node:assert/strict"),api=require("../../docs/subtitle-text.js"),sidecar=require("../subtitle-sidecar.cjs"),fs=require("node:fs"),path=require("node:path");
const cases=[
  [
    "pjs",
    "10,25,\"One|Two\"",
    "00:00:01.000 --> 00:00:02.500\nOne\nTwo"
  ],
  [
    "aqt",
    "-->> 25\nOne\n-->> 50\n\n-->> 75\nTwo",
    "00:00:01.000 --> 00:00:02.000\nOne"
  ],
  [
    "mpsub",
    "FORMAT=TIME\n1.5 2\nOne\n\n.5 1\nTwo",
    "00:00:04.000 --> 00:00:05.000\nTwo"
  ],
  [
    "sub",
    "FORMAT=25\n25 50\nOne\n\n25 25\nTwo",
    "00:00:04.000 --> 00:00:05.000\nTwo"
  ],
  [
    "txt",
    "00:00:01:One\n00:00:03:\n00:00:05:Two",
    "00:00:01.000 --> 00:00:03.000\nOne"
  ],
  [
    "rt",
    "<window><time begin=\"00:01.0\"/>One<br/>Two<time begin=\"00:03.0\" end=\"00:04.0\"/>Three</window>",
    "00:00:01.000 --> 00:00:03.000\nOne\nTwo"
  ],
  [
    "jss",
    "#TIMERES 100\n0:00:01.25 0:00:02.50 D One\\nTwo",
    "00:00:01.250 --> 00:00:02.500\nOne\nTwo"
  ],
  [
    "jss",
    "@30 @90 D One",
    "00:00:01.000 --> 00:00:03.000\nOne"
  ],
  [
    "utf",
    "1\n00:00:01,000 --> 00:00:02,000\nOne",
    "00:00:01.000 --> 00:00:02.000"
  ],
  [
    "webvtt",
    "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nOne",
    "WEBVTT"
  ],
  [
    "srt",
    "1\n00:00:01,000 --> 00:00:02,000\nOne",
    "00:00:01.000 --> 00:00:02.000"
  ],
  [
    "sub",
    "{25}{50}One|Two",
    "00:00:01.000 --> 00:00:02.000\nOne\nTwo"
  ],
  [
    "pjs",
    "10,20,\"<b>One</b> & two\"",
    "One &amp; two"
  ]
];
for(const [ext,input,expected] of cases)assert(api.toWebVTT(input,"test."+ext,{fps:25}).includes(expected),ext);
for(const [ext,input] of [["jss","#SHIFT 1\n@30 @90 D One"],["pjs",'20,10,"bad"'],["txt","a random transcript"],["ttml","<!DOCTYPE tt><tt/>"]])assert.throws(()=>api.toWebVTT(input,"test."+ext,{fps:25}));
assert.deepEqual(sidecar.choose("/films/Test.mkv",["Test.en.pjs","Test.aqt","Test.txt","Another.rt"]).map(x=>x.name),["Test.aqt","Test.en.pjs"]);
const host=fs.readFileSync(path.join(__dirname,"../codec-host.cjs"),"utf8"),preload=fs.readFileSync(path.join(__dirname,"../codec-preload.cjs"),"utf8");
const modes=JSON.parse(host.match(/const hdrModes=(\[[^\]]+\])/)[1]);
assert.deepEqual(JSON.parse(preload.match(/(\[[^\]]+\])\.includes\(hdrMode\)/)[1]),modes);
console.log("PASS VLC legacy subtitle and HDR bridge fixtures");
