"use strict";
/* Source contracts for corrected yellow watched state and maximized DVR.
 * No media, user history or native torrent network is touched. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>fs.readFileSync(path.resolve(__dirname,"../..",name),"utf8");
const ui=read("docs/library-home.js"),css=read("docs/library-home.css");
const dvr=read("docs/dvr-center.js"),dvrCSS=read("docs/dvr-center.css"),html=read("docs/library.html");
new vm.Script(ui);new vm.Script(dvr);
assert(ui.includes('const done=rows.length>0&&count===rows.length'));
assert(ui.includes('mark.setAttribute("aria-pressed",String(done))'));
assert(css.includes('background:#40536c!important;color:transparent!important;font-size:0!important;'));
assert(css.includes('.dk-watched-mark[aria-pressed="false"]{'));
assert(css.includes('background:#40536c!important;opacity:.50;'));
assert(css.includes('.dk-watched-mark[aria-pressed="true"]{'));
assert(css.includes('background:#ffdf00!important;opacity:1;'));
assert(dvr.includes('resetWindowSize(); // Always occupy the full page on navigation.'));
assert(dvr.includes('delete panel.dataset.resized;'));
assert(dvr.includes('panel.dataset.resized="true";'));
assert(!dvr.includes('restoreWindowSize()'));
assert(!dvr.includes('localStorage.setItem(sizeKey'));
assert(dvrCSS.includes('height:100dvh;min-height:0;'));
assert(dvrCSS.includes('grid-template-rows:auto minmax(0,1fr)'));
assert(dvrCSS.includes('>.dk-dvr-center:not([data-resized="true"])'));
assert(dvrCSS.includes('flex:1 1 auto;height:auto;min-height:0;max-height:none;'));
assert(html.includes('library-home.css?v=20261201-studio-workstation14'));
assert(html.includes('dvr-center.css?v=20261201-dvr-maximize7'));
assert(html.includes('dvr-center.js?v=20261201-dvr-maximize7'));
console.log("DK Kinehall watched corner and full-page DVR source contract PASS");
