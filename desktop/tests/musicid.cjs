"use strict";
const assert=require("node:assert/strict"),{musicTags,musicTrackSheet,musicAt}=require("../virtual-tv.cjs");
const song=musicTags({TITLE:"Song",ARTIST:"Artist",ALBUM:"Album",DATE:"1984-02-03"},240);
assert.equal(song.title,"Song");assert.equal(song.year,"1984");assert.equal(musicTags({title:"Mix",artist:"DJ"},3600),null);
const tracks=musicTrackSheet({version:1,tracks:[{start:5,end:10,title:"A",artist:"B"},{start:12,end:20,title:"C",artist:"D"}]});
assert.equal(musicAt(tracks,null,5,20).title,"A");assert.equal(musicAt(tracks,song,10,20),null);assert.equal(musicAt(tracks,null,12,20).title,"C");assert.equal(musicAt(tracks,null,20,20),null);assert.equal(musicTrackSheet({version:1,tracks:[{start:0,end:10,title:"A",artist:"B"},{start:9,end:11,title:"C",artist:"D"}]}).length,0);
assert.equal(musicAt([],song,10,240).artist,"Artist");assert.equal(musicAt([],song,10,3600),null);
console.log("MusicID tags, intervals, DJ gaps, long-recording protection: PASS");
