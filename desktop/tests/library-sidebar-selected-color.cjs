"use strict";
// Regression guard: selected navigation white (including Home), inactive blue;
// red Player styling is untouched. Discover hero never changes height.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const css=read("docs/library-home.css"),js=read("docs/library-home.js"),
      html=read("docs/library.html"),tv=read("docs/live-tv.js");
new vm.Script(js);new vm.Script(tv);
const contract=css.slice(css.lastIndexOf("/* 2026-12-01: unified sidebar state contract"));
assert(contract.length>1000,"Last sidebar CSS contract must exist");
assert(contract.includes('button#dkNavHome.dk-cinema-nav-button:not([aria-current="page"])'),
       "Inactive Home must explicitly return to blue, overruling old white defaults");
assert(contract.includes('button#dkNavHome.dk-cinema-nav-button[aria-current="page"]'),
       "Selected Home must use white selected style");
assert(contract.includes("background-color:#233f65!important"),"Unselected navigation remains blue");
assert(contract.includes("background-color:#f5f7fb!important"),"Selected navigation remains white");
assert(js.includes('home?"dkNavHome"'),"Home selection computed from current page");
assert(js.includes('b.setAttribute("aria-current","page")'),"Selected sidebar semantic state propagated");
assert(js.includes('navButton("dkNavRecordings","▣","DVR Center","DVR Center"'),"DVR Center stays a separate Live TV destination");
assert(js.includes('recordings?say("DVR Center","DVR Center")'),"DVR Center page heading matches the sidebar");
assert(js.includes("window.DKDVR?.open();"),"DVR retains its standalone route");
assert(css.includes("#showPlayer.dk-cinema-nav-button"),"Red Player selector kept");
assert(css.includes("#8b2332!important"),"Existing red Player palette remains");

assert(css.includes(".dk-cinema-hero.dk-discovery{"),"Discover card geometry present");
assert(css.includes("height:clamp(210px,26vh,265px)!important"),"Discover card is now compact and leaves Up Next visible");
assert(css.includes(".dk-discovery-content{"),"Discover scrolling content exists");
assert(css.includes("overflow-y:auto;"),"Long cards scroll internally");
assert(js.includes('const content=create("div","dk-discovery-content")'),"Discover wraps recommendation in scrollable region");
assert(js.includes("hero.append(content,cinemaButton"),"Next suggestion remains outside scroll content");
assert(html.includes("library-home.css?v=20261201-compact-list-taste2"),"Sidebar CSS cache revision set");
assert(css.includes("height:var(--dk-nav-height)!important"),"Sidebar navigation buttons use identical height");
assert(css.includes("white-space:nowrap!important"),"DVR Center and all navigation labels remain on one line");
assert(html.includes("library-home.js?v=20261201-compact-list-taste2"),"JS cache version set");
console.log("DK Kinehall sidebar and fixed-size Discover cards PASS");
