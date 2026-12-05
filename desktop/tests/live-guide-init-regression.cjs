"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const js=fs.readFileSync(path.join(__dirname,"../../docs/live-tv.js"),"utf8");
new Function(js);
assert(!/\bgridChoice\b/.test(js),"Removed Grid Guide must not leave references");
assert(js.includes('cardsChoice.dataset.guideView="cards"'));
assert(js.includes('listChoice.dataset.guideView="list"'));
assert(js.includes("guideBar.append(heading,radioCompactFilters,cardsChoice,listChoice,guidePager)"));
console.log("PASS guide initialization source guard");
