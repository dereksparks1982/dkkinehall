"use strict";
// State-controlled colors only: original playback and audio engine remain intact.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const css=read("docs/player.css"),js=read("docs/player.js"),html=read("docs/index.html");
const states=[
  ["playPause","is-playing",false,"#ede8dc"],
  ["playPause","is-playing",true,"#8b2332"],
  ["mute","is-muted",false,"#ede8dc"],
  ["mute","is-muted",true,"#8b2332"]
];
for(const [id,cls,active,color] of states){
  const selector=id==="playPause"?
    '.transport #playPause.icon-btn'+(active?'.'+cls:':not(.'+cls+')'):
    '.volume #mute.icon-btn'+(active?'.'+cls:':not(.'+cls+')');
  const i=css.lastIndexOf(selector);
  assert(i>=0,'Missing '+selector);
  const block=css.slice(i).match(/\{([^}]+)\}/);
  assert(block&&block[1].includes('background-color:'+color+'!important'),selector+' needs '+color);
}
assert(js.includes('byId("playPause").classList.toggle("is-playing", isPlaying);'));
assert(js.includes('byId("mute").classList.toggle("is-muted", muted);'));
assert(js.includes('const muted = userMuted || volumePercent === 0;'));
assert(html.includes('id="playPause"')&&html.includes('id="mute"'));
console.log("DK Kinehall Play/Volume state colors: source checks passed");
