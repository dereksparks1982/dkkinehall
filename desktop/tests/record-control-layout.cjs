"use strict";
// Regression: styling-only REC correction, no alternate player or recorder.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const html=read("docs/index.html"),css=read("docs/player.css");
const player=read("docs/player.js");
const bundler=read("maintenance/library_bundle.py");
const record='<button type="button" class="icon-btn dk-player-record-button" id="recordVideo"';
assert.equal(html.split('id="recordVideo"').length-1,1,"single original recorder");
assert(html.includes(record),"reuse existing REC button");
assert(html.indexOf('id="next"')<html.indexOf('id="recordVideo"'));
assert(html.indexOf('id="recordVideo"')<html.indexOf('id="mute"'));
assert(player.includes('media.captureStream?.()'),"preserve existing video/audio capture");
assert(player.includes('bridge.liveTvAtscRecord("start"'),"preserve original antenna capture");
const selector='html.dk-standalone body:has(#media) .screen .controls .buttons-row > #recordVideo.dk-player-record-button';
assert(css.includes(selector),"REC must override generic blue control styling");
const rule=css.slice(css.indexOf(selector)).match(/\{([^}]+)\}/);
assert(rule,"REC geometry rule");
for(const value of [
  "flex:0 0 var(--dk-control-size)!important",
  "width:var(--dk-control-size)!important",
  "height:var(--dk-control-size)!important",
  "min-width:var(--dk-control-size)!important",
  "max-width:var(--dk-control-size)!important",
  "padding:0!important",
  "background-color:#8b2332!important"
])assert(rule[1].includes(value),value);
assert(css.includes(selector+':disabled'),"disabled REC must remain red");
assert(css.includes(selector+'[aria-pressed="true"]'),"recording state must be red");
assert(bundler.includes("self.prepare_scte35()"),"independent additive VideoLAN scanner");
assert(bundler.includes('self.dvb_binary=None'),"existing tuner retained");
console.log("DK Kinehall REC transport styling and additive scanner invariants passed");
