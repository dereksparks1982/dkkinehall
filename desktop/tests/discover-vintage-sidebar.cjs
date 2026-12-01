"use strict";
/* Vintage Discover + sidebar icon controls; source and pure recommendation
 * tests do not need metadata networking, local storage or an Electron runtime. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=pathName=>fs.readFileSync(path.join(root,pathName),"utf8");
const taste=require("../../docs/discover-taste.js");
const sample=[
 {name:"New release",id:"modern",releaseInfo:"2025",genres:["Action"]},
 {name:"Eighties film",id:"80s",releaseInfo:"1986",genres:["Comedy"]},
 {name:"Early nineties film",id:"90s",releaseInfo:"1992",genres:["Comedy"]},
 {name:"Seventies film",id:"70s",releaseInfo:"1977",genres:["Drama"]}
];
assert.equal(taste.defaults().period,"80s-early90s");
assert.equal(taste.choose(sample,taste.defaults(),new Set(),()=>0).id,"80s");
assert.equal(taste.choose(sample,taste.defaults(),new Set(),()=>0.99).id,"90s");
assert.equal(taste.choose([sample[0],sample[3]],taste.defaults(),new Set(),()=>0).id,"70s","older fallback");
assert.equal(taste.choose([sample[0]],taste.defaults(),new Set(),()=>0),null,"no modern fallback");
assert.equal(taste.choose([sample[0]],{period:"80s",movies:4},new Set(),()=>0),null,"explicit 1980s protected");
assert.equal(taste.choose([sample[0]],{period:"recent",movies:4},new Set(),()=>0).id,"modern","modern choice remains possible");
assert.equal(taste.choose([sample[0],sample[3]],{period:"any"},new Set(),()=>.5).id,"70s","Any year strongly favors older films");
const draws=[.99,0];assert.equal(taste.choose([sample[0],sample[3]],{period:"any"},new Set(),()=>draws.shift()??0).id,"modern","Any year still occasionally permits modern films");
const home=read("docs/library-home.js"),css=read("docs/library-home.css"),html=read("docs/library.html");
new vm.Script(home);
assert(home.includes('bottom.append(server);'),"Server is under Settings in sidebar");
assert(!home.includes('$("languageSelect").before(server);'),"Server not in topbar");
assert(home.includes('bottom.prepend(viewSwitch);'),"view mode at bottom sidebar above settings");
assert(home.includes('["cards","▦","Cards view"]'),"Cards uses glyph only");
assert(home.includes('["list","☷","List view"]'),"List uses glyph only");
assert(home.includes('choice.setAttribute("aria-label",label)'),"Icon-only buttons remain accessible");
assert(!home.includes('n.heading.parentElement.append(n.viewSwitch)'),"No view mode in heading");
assert(!home.includes('n.filters.after(n.viewSwitch)'),"No view mode in filter row");
assert(css.includes('.topbar .dk-cinema-title-line,'),"Redundant page header is hidden");
assert(css.includes('#dkCinemaSidebar .dk-library-view-choice'),"Sidebar views styled");
assert(css.includes('#dkCinemaSidebar .dk-cinema-bottom #dkSidebarServer'),"Server in sidebar");
assert(home.includes('const classicPages=await Promise.all([0,100,200,300,400]'),"Broad older-film retry");
assert(home.includes('discoverTasteApi?.choose(candidates,discoverTaste,new Set())'),"Repeat old film before modern fallback");
assert(home.includes('classicRepeat.length&&Math.random()<.97'),"Any year keeps reusing classics after exhausting unseen titles");
assert(html.includes('library-home.js?v=20261201-vintage-bias19'));
assert(html.includes('library-home.css?v=20261201-home-sidebar16'));
assert(html.includes('discover-taste.js?v=20261201-vintage-bias4'));
console.log("Vintage Discover and icon-only sidebar source contracts PASS");
