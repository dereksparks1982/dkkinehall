"use strict";
/* Library page-gap removal and factual Movies/TV List-row content.
 * Uses pure renderer helper extraction, no native media, network, or user DB. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const js=read("docs/library-home.js"),css=read("docs/library-home.css"),html=read("docs/library.html");
new vm.Script(js,{filename:"docs/library-home.js"});
const start=js.indexOf("function listCardFacts("),end=js.indexOf("function createCard(",start);
assert(start>=0&&end>start,"List metadata helper is independent from rendering");
const episodes=[
 {kind:"tv",series:"Looney Tunes",season:1,episode:1},
 {kind:"tv",series:"Looney Tunes",season:1,episode:2},
 {kind:"tv",series:"Looney Tunes",season:2,episode:1}
];
const facts=new Function("cinemaYear","cinemaGenres","cinemaRating","seriesRows","formatCode","currentProgress",
 js.slice(start,end)+"\nreturn listCardFacts;")(
 row=>Number(row.year)||0,row=>row.movieDetails?.genres||[],row=>Number(row.movieDetails?.rating)||0,
 row=>row.series==="Looney Tunes"?episodes:[],
 row=>"S"+String(row.season).padStart(2,"0")+"E"+String(row.episode).padStart(2,"0"),
 row=>Number(row.position)||0
);
const film=facts({kind:"movie",year:1985,filename:"A View to a Kill.mkv",duration:7860,
 movieDetails:{genres:["Action","Adventure"],rating:"7.5"}},false);
assert(film.includes("1985")&&film.includes("Action / Adventure")&&film.includes("★ 7.5/10"));
assert(film.includes("2h 11m")&&film.includes("MKV"),"Runtime and file extension are actual record fields");
const show=facts({kind:"tv",year:1930,series:"Looney Tunes"},true);
assert(show.includes("1930")&&show.includes("2 seasons")&&show.includes("3 episodes"),"TV series counts use real indexed episodes");
const episode=facts({kind:"tv",season:1,episode:2,filename:"Looney Tunes S01E02.avi"},false);
assert(episode.includes("S01E02")&&episode.includes("AVI"),"Episode codes and formats are useful in List view");
assert(!episode.includes("★ 0.0/10"),"Unknown ratings are omitted");
const empty=facts({kind:"movie",year:0,filename:"unknown.mkv",duration:0},false);
assert.deepEqual(empty,["MKV"],"No imaginary release year, rating or runtime");
assert(js.includes('if(cinema&&libraryView==="list"&&!resume&&!next)'));
assert(js.includes('card.append(meta);'));
assert(js.includes('for(const fact of facts)meta.append(create("span","dk-list-fact",fact))'));
assert(css.includes('.library-card:has(>.dk-list-card-facts)'),"Extra information occupies a proper third row");
assert(css.includes('grid-template-rows:auto auto minmax(32px,auto)!important'));
assert(css.includes(':is(#libraryCollection,#dkCinemaShelf-movie,#dkCinemaShelf-tv)'),"Only Movies/TV, not Continue Watching or Up Next");
assert(css.includes('.library-shell.dk-cinema>.topbar{\n display:none!important;height:0!important'),"Topbar actually removed");
assert(css.includes('.library-shell.dk-cinema>main{\n grid-column:2!important;grid-row:1!important'),"Content occupies first grid row");
assert(css.includes('main:is(.dk-dvr-active,.dk-studio-active){\n grid-row:1!important;margin:0!important;padding:0!important'),"DVR and Studio inset removed");
assert(html.includes("library-home.css?v=20261201-no-gap-list24"));
assert(html.includes("library-home.js?v=20261201-list-facts24"));
console.log("Library no-gap and factual Movies/TV List-row regression PASS");
