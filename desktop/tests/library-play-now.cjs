"use strict";
// Regression for explicit Library Play while another file is already playing.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const plan=require(path.join(root,"docs/queue-autoplay.js")).plan;
const player=fs.readFileSync(path.join(root,"docs/player.js"),"utf8");
const html=fs.readFileSync(path.join(root,"docs/index.html"),"utf8");
new vm.Script(player);
const now=plan("play-now",2,5,true);
assert.deepEqual(now,{insertAt:3,activate:true,autoplay:true},
  "Explicit Play must start the selected episode even during playback");
assert.deepEqual(plan("play-now",-1,0,false),{insertAt:0,activate:true,autoplay:true});
assert.deepEqual(plan("queue",2,5,true),{insertAt:3,activate:false,autoplay:false},
  "Add to Queue must not interrupt playback");
assert.deepEqual(plan("open",2,5,true),{insertAt:3,activate:false,autoplay:false},
  "Existing Open behavior must stay unchanged");
assert.deepEqual(plan("restore",-1,0,false),{insertAt:0,activate:true,autoplay:false});
assert.throws(()=>plan("unknown",0,0,false),TypeError);
assert(player.includes('queueOnly?"queue":"play-now"'),
  "New Library Play must use the explicit immediate-play intent");
assert(player.includes('if(mode!=="play-now")status('),
  "Playback must not be misreported as queue-only success");
assert(player.includes('status("Could not open this library video. "+detail,false,true)'),
  "A failed local selection must produce a persistent readable diagnostic");
assert(html.includes("queue-autoplay.js?v=20261201-library-play-now1"));
assert(html.includes("player.js?v=20261201-library-play-now1"));
console.log("Library Play immediate activation, queue isolation, visible error path and asset version PASS");
