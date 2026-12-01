"use strict";
/* Editor layout source contract: real preview and sequence planning tracks,
 * no claim of an exported multitrack film or audio mix. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>fs.readFileSync(path.resolve(__dirname,"../..",name),"utf8");
const js=read("docs/library-home.js"),css=read("docs/library-home.css"),html=read("docs/library.html"),dismiss=read("docs/ui-dismiss.js");
new vm.Script(js);
assert(js.includes('dlg.classList.add("dk-menu-no-resize","dk-studio-workstation")'));
assert(js.includes('if(kind==="video")makeEmptyEditor();'));
assert(js.includes('function makeEmptyEditor()'));
assert(js.includes('for(const [track,name] of [["video","V1 · VIDEO"]'));
assert(js.includes('makeTimelineRuler(p.assets||[])'));
assert(js.includes('media.addEventListener("timeupdate"'));
assert(js.includes('clip.style.flex="0 0 "'));
assert(js.includes('clip.append(create("small","dk-studio-clip-duration"'));
assert(css.includes('#dkStudio[open].dk-studio-dialog.dk-studio-workstation{'));
assert(css.includes('width:100vw!important;height:100dvh!important;'));
assert(css.includes('grid-template-columns:clamp(210px,19vw,320px) minmax(320px,1fr) clamp(245px,21vw,355px)'));
assert(css.includes('.dk-studio-timeline-ruler{'));
assert(css.includes('.dk-studio-monitor-timecode{'));
assert(dismiss.includes('d.classList.contains("dk-menu-no-resize")'));
assert(html.includes('library-home.js?v=20261201-studio-workstation14'));
assert(html.includes('library-home.css?v=20261201-studio-workstation14'));
assert(js.includes('b(editRange,"Split at playhead"'),"Original functional trim/split preserved");
console.log("DK Studio full-viewport workstation source contract PASS");
