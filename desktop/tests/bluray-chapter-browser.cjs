"use strict";const assert=require("node:assert/strict"),a=require("../../docs/bluray-chapter-browser.js");
assert.deepEqual(a.chapters({duration:100,chapters:[0,20,20,60,100]}),[{number:1,seconds:0},{number:2,seconds:20},{number:3,seconds:60}]);
assert.deepEqual(a.chapters({duration:100,chapters:[20,60]}),[]);
assert.deepEqual(a.chapters({duration:100,chapterCount:2,chapters:[20,60]}),[{number:1,seconds:null},{number:2,seconds:null}]);
assert.deepEqual(a.chapters({duration:100,chapterCount:2,chapters:[0,20,60]}),[{number:1,seconds:null},{number:2,seconds:null}]);
assert.deepEqual(a.chapters(null),[]);
assert.equal(a.chapters({duration:100,chapterCount:2000}).length,999);
assert.equal(a.clock(3661),"01:01:01");console.log("PASS Blu-ray chapter directory fixtures");

const directory=[{playlist:20,duration:90,chapterCount:2},{playlist:2,duration:7200,chapterCount:10},{playlist:9,duration:3600,chapters:[0,100,200]}];
assert.deepEqual(a.playlists(directory,[5,2,9,20],"","duration").map(x=>x.playlist),[2,9,20,5]);
assert.deepEqual(a.playlists(directory,[5],"","chapters").map(x=>x.playlist),[2,9,20,5]);
assert.deepEqual(a.playlists(directory,[5],"00005").map(x=>x.playlist),[5]);
assert.deepEqual(a.playlists(directory,[5],"02:00:00","number","20").map(x=>x.playlist),[2,20]);
assert.equal(a.playlists(directory,[5]).find(x=>x.playlist===5).duration,null);
assert.deepEqual(a.playlists([{playlist:-1},{playlist:100000}],[null,-1,100000]),[]);
