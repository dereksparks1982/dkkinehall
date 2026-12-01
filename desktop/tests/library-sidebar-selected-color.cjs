"use strict";
// The selected sidebar view turns white; all other library views stay blue.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../.."),read=name=>fs.readFileSync(path.join(root,name),"utf8");
const js=read("docs/library-home.js"),css=read("docs/library-home.css"),html=read("docs/library.html");
new vm.Script(js);
assert(css.includes("DK Softworks sidebar selection rule"));
assert(css.includes("#dkCinemaSidebar button.dk-cinema-nav-button:not(#showPlayer):not([aria-current=\"page\"])"));
assert(css.includes("#dkCinemaSidebar button.dk-cinema-nav-button:not(#showPlayer)[aria-current=\"page\"]"));
assert(css.includes("background-color:#233f65!important"),"Unselected sidebar color remains blue");
assert(css.includes("background-color:#ede8dc!important"),"Selected sidebar color becomes white");
assert(css.includes("#showPlayer.dk-cinema-nav-button"),"Original red Player selector retained");
assert(css.includes("background-color:#8b2332!important"),"Original red Player palette retained");
assert(js.includes('const settingsOpen=Boolean(document.getElementById("dkInlineLibrarySettings")?.open);'));
assert(js.includes('const studioOpen=Boolean(document.getElementById("dkStudio")?.open);'));
assert(js.includes('const skinsOpen=Boolean(document.getElementById("dkStudioSkins")?.open);'));
assert(js.includes('const addonsOpen=Boolean(document.querySelector("dialog.dk-foreign-addons-dialog[open]"));'));
assert(js.includes('settingsOpen?"librarySettings":addonsOpen?"dkNavAddons":skinsOpen?"dkNavSkins":studioOpen?"dkNavStudio"'));
assert(js.includes('dlg.remove();if(cinema)syncCinema();'),"Closing Studio/Skins restores library selection");
assert(js.includes('requestAnimationFrame(syncCinema);'),"Add-ons selection recomputes after opening");
assert(html.includes("library-home.css?v="));
assert(html.includes("library-home.js?v="));

// New sidebar: one Home-blue exception; all other active pages white.
// Existing selected palette rules above remain as historical baselines.
const contract=css.slice(css.lastIndexOf("/* 2026-12-01: one sidebar state contract."));
assert(contract.includes("background-color:#233f65!important"),"Inactive blue remains in final contract");
assert(contract.includes("background-color:#f5f7fb!important"),"Selected white is the final override");
assert(contract.includes("button.dk-cinema-nav-button:not(#showPlayer):not(#dkNavHome)[aria-current=\"page\"]"),"Home and Player are excluded from white active rule");
assert(contract.includes("button#dkNavHome.dk-cinema-nav-button:is(:hover,:focus,:active,:focus-visible,[aria-current=\"page\"])"),"Home stays blue when selected");
assert(contract.includes("background-color:#233f65!important"),"Home uses existing blue palette");
const tv=read("docs/live-tv.js");
new vm.Script(tv);
assert(js.includes('navButton("dkNavRecordings","▣","DVR","DVR"'),"DVR button is labeled DVR");
assert(js.includes('navButton("dkNavRecordings"'),"Recordings navigation is added");
assert(js.indexOf('navButton("dkNavCollections"')<js.indexOf('navButton("dkNavRecordings"'),"Recordings comes after Collections");
assert(js.indexOf('navButton("dkNavRecordings"')<js.indexOf('const player=adopt($("showPlayer")'),"Recordings sits above Player");
assert(js.includes("window.DKLiveTV?.openRecordings?.()"),"Recordings uses the existing DVR manager");
assert(js.includes('recordings?"dkNavRecordings":live?"libraryLiveTV"'),"Recordings has its own selected state");
assert(js.includes('window.addEventListener("dk-live-route-change"'),"Navigating from DVR reselects correct sidebar item");
assert(tv.includes("function openRecordings(){open();void showDVR();}"),"Live TV exports Recordings route");
assert(tv.includes('panel.parentElement.classList.remove("dk-live-recordings")'),"Recording selection clears on exit");
assert(tv.includes("window.DKLiveTV={open,openRecordings,close,syncTabs}"),"Live TV route remains exposed");
assert(html.includes("library-home.css?v=20261201-home-blue2"),"Library CSS asset version updated");
assert(html.includes("library-home.js?v=20261201-dvr-label1"),"DVR label asset version updated");
assert(html.includes("live-tv.js?v=20261201-sidebar-recordings1"),"Live TV JS asset version updated");

console.log("DK Kinehall Library sidebar blue/white state and red Player preservation PASS");
