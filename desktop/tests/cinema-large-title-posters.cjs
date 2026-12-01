"use strict";
/* Oversized title covers are scoped to dedicated Movies / TV Shows pages.
 * Does not affect episode stills, the Home shelves or list rows. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const js=read("docs/library-home.js"),css=read("docs/library-home.css"),html=read("docs/library.html");
new vm.Script(js,{filename:"docs/library-home.js"});
assert(js.includes('n.shell.classList.toggle("dk-cinema-large-title-posters"'));
assert(js.includes('!home&&!watch&&!collections&&!live&&!studioOpen&&'));
assert(js.includes('(mode==="movie"||mode==="tv"&&!selectedSeries)'));
assert(css.includes('.dk-cinema.dk-cinema-large-title-posters:not(.dk-library-list-view)'));
assert(css.includes('#dkCinemaCollection #libraryCollection.library-posters:not(.dk-cinema-episodes)'));
assert(css.includes('repeat(auto-fill,minmax(min(100%,clamp(240px,21.5vw,340px)),1fr))!important'));
assert(css.includes('@media(max-width:700px)'));
assert(css.includes('repeat(auto-fill,minmax(min(100%,180px),1fr))!important'));
assert(html.includes('library-home.js?v=20261201-large-posters21'));
assert(html.includes('library-home.css?v=20261201-large-posters21'));
// Existing episode-state assignment remains unchanged; only title grids grow.
assert(js.includes('list.classList.toggle("dk-cinema-episodes",!!(tv&&selectedSeries))'));
console.log("Dedicated Movies and TV series large poster layout contract PASS");
