"use strict";const assert=require("node:assert/strict"),a=require("../../docs/bluray-chapter-browser.js");
assert.deepEqual(a.chapters({duration:100,chapters:[0,20,20,60,100]}),[{number:1,seconds:0},{number:2,seconds:20},{number:3,seconds:60}]);
assert.deepEqual(a.chapters({duration:100,chapters:[20,60]}),[]);
assert.deepEqual(a.chapters({duration:100,chapterCount:2,chapters:[20,60]}),[{number:1,seconds:null},{number:2,seconds:null}]);
assert.deepEqual(a.chapters({duration:100,chapterCount:2,chapters:[0,20,60]}),[{number:1,seconds:null},{number:2,seconds:null}]);
assert.deepEqual(a.chapters(null),[]);
assert.equal(a.chapters({duration:100,chapterCount:2000}).length,999);
assert.equal(a.clock(3661),"01:01:01");console.log("PASS Blu-ray chapter directory fixtures");
