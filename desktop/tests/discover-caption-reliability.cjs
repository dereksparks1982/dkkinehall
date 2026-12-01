"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const identity=require("../../docs/discover-identity.js");
const captions=require("../../docs/subtitle-text.js");

const ownedMovies=identity.ownedIndex([
 {kind:"movie",title:"The Thing",year:1982,jellyfinIdentity:{providerIds:{Imdb:"tt0084787"}}},
 {kind:"tv",series:"South Park",season:4}
],"movie");
assert.equal(identity.isOwned({name:"The Thing",id:"tt0084787",year:"1982"},ownedMovies),true);
assert.equal(identity.isOwned({name:"The Thing",id:"tt1234567",year:"2011"},ownedMovies),false);
assert.equal(identity.isOwned({name:"Other Movie",id:"tt0084787"},ownedMovies),true);
assert.equal(identity.candidates([{name:"The Thing",id:"tt0084787"},{name:"The Thing",id:"tt9999999",year:2011}],ownedMovies).length,1);

const ownedSeries=identity.ownedIndex([{kind:"tv",series:"South Park",season:2,title:"Episode 1"}],"series");
assert.equal(identity.isOwned({name:"South Park",id:"tt0121955"},ownedSeries),true);
assert.equal(identity.isOwned({name:"South Park: Different Show",id:"tt9999999"},ownedSeries),false);

const services=[["Netflix","url"],["Disney+","url"],["Paramount+","url"]];
assert.deepEqual(identity.prioritizeServices(services,["Disney+"]).map(x=>x[0]),["Disney+","Netflix","Paramount+"]);
assert.deepEqual(services.map(x=>x[0]),["Netflix","Disney+","Paramount+"]);

const lrc=captions.toWebVTT("[ar:Example]\n[offset:250]\n[00:01.00]One\n[00:03.25][00:04.50]Two","lyrics.lrc");
assert.match(lrc,/WEBVTT/);
assert.match(lrc,/00:00:01\.250 --> 00:00:03\.500/);
assert.match(lrc,/00:00:04\.750 --> 00:00:12\.750/);
assert.match(captions.toWebVTT("[00:00.10]<b>HTML</b>","lyrics.lrc"),/&lt;b&gt;HTML&lt;\/b&gt;/);
assert.throws(()=>captions.toWebVTT("[title:No timestamps]","lyrics.lrc"),/No readable synchronized LRC lyrics/);
assert.match(captions.toWebVTT("0:00:01.000,0:00:02.000\nExample","movie.sbv"),/WEBVTT/);

const root=path.resolve(__dirname,"../..");
for(const file of ["docs/discover-identity.js","docs/library-home.js","docs/subtitle-text.js","docs/player.js"]){
 new vm.Script(fs.readFileSync(path.join(root,file),"utf8"),{filename:file});
}
const home=fs.readFileSync(path.join(root,"docs/library-home.js"),"utf8");
assert(home.includes("Discover: Your Library"));
assert(home.includes("Discover: Outside Suggestion"));
assert(home.includes('const discoveryServiceCatalog=['));
const defaultServices=[...home.matchAll(/\{name:"([^"]+)",url:[^\n]+basic:true\}/g)].map(m=>m[1]);
assert.deepEqual(defaultServices,["Disney+","Paramount+","Netflix","Prime Video","Hulu","Tubi"]);
assert(home.includes('const extraLinks=discoverySources.filter('));
assert(home.includes('...extraLinks.map(([name,url])=>make(name,url))'));
assert(home.includes('list.append(cinemaReferenceLinks(title,year,kind,imdbId))'));
assert(!home.includes('otherBody.hidden=true;'));
assert(!home.includes('Other sources ▸'));
assert(home.indexOf('name:"Internet Archive"')<home.indexOf('name:"The Pirate Bay"'));
assert(!home.includes('name:"1337x"'));
assert(!home.includes('name:"Demonoid"'));
assert(home.includes('cinemaButton("My services"'));
assert(home.includes('cinemaButton("Add service"'));
assert(home.includes('stream.replaceChildren(...ordered.map'));
assert(!home.includes('name+" · Search"'));
assert(!home.includes('dk-discovery-service-toggle");'));
assert(home.includes('cinemaReferenceLinks(row.movieTitle||row.title'));
assert(home.includes('discoverySearchSources(r.name,genres,year,r.id,kind)'));
assert(home.includes('https://www.imdb.com/title/'));
assert(home.includes('https://en.wikipedia.org/wiki/Special:Search?search='));
const choices=fs.readFileSync(path.join(root,"docs/library-home.css"),"utf8");
assert(choices.includes(".dk-discovery-service-picker[hidden]{display:none}"));
assert(choices.includes(".dk-discovery-source-row{display:flex;flex-wrap:wrap;gap:6px;max-height:none;overflow:visible}"));
assert(!choices.includes(".dk-discovery-other-body"));
assert(home.includes("discoveryIdentity.candidates(rows,indexed)"));
const library=fs.readFileSync(path.join(root,"docs/library.html"),"utf8");
assert(library.indexOf("discover-identity.js")<library.indexOf("library-home.js"));
const player=fs.readFileSync(path.join(root,"docs/index.html"),"utf8");
assert(player.includes(".ttml,.dfxp,.xml,.lrc"));
console.log("Discover ownership, subscriptions, rotation assets, and LRC/SBV caption checks: PASS");
