"use strict";
/* DVR tracker add/remove contract; no native transfer, network or media required. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.resolve(__dirname,"../..",p),"utf8");
const {validTrackerURL}=require("../dvr-center.cjs");
for(const url of ["https://tracker.example/announce","http://tracker.example","udp://tracker.example:1337/announce"])
 assert(validTrackerURL(url),"Valid tracker rejected: "+url);
for(const url of ["","ftp://tracker.example/a","file:///tmp/x","http://user:pass@tracker.example/a",
 "http://tracker.example/a#anchor","http://tracker.example/ann\nounce","x".repeat(2049),"magnet:?xt=urn:btih:abcd"])
 assert(!validTrackerURL(url),"Invalid tracker accepted: "+url);
const cpp=read("desktop/dvr/p2p_engine.cpp"),hpp=read("desktop/dvr/p2p_engine.hpp");
const helper=read("desktop/dvr/p2p-helper.cpp"),coordinator=read("desktop/dvr-center.cjs");
const ui=read("docs/dvr-center.js"),css=read("docs/dvr-center.css"),html=read("docs/library.html");
new vm.Script(ui);
assert(cpp.includes("impl_->handle.add_tracker(")&&cpp.includes("impl_->handle.replace_trackers("));
assert(cpp.includes("entries.erase(it)"));
assert(hpp.includes("bool add_tracker(")&&hpp.includes("bool remove_tracker("));
assert(helper.includes('act=="tracker-add"')&&helper.includes('act=="tracker-remove"'));
assert(coordinator.includes('action==="tracker-add"||action==="tracker-remove"'));
assert(coordinator.includes('return peer.request("trackers")'));
assert(ui.includes('button("Add tracker"')&&ui.includes('command("tracker-remove"'));
assert(css.includes(".dk-dvr-tracker-controls")&&css.includes(".dk-dvr-tracker-row"));
assert(html.includes("dvr-center.css?v=20261201-dvr-trackers6")&&html.includes("dvr-center.js?v=20261201-dvr-trackers6"));
assert(!ui.includes("innerHTML"));
console.log("DK Kinehall DVR tracker source contract PASS");
