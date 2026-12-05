/* Local-only watchlist and metadata facets; no network or media reads. */
(() => {
"use strict";
if(!window.DKLibraryBridge?.internalPages)return;
if(window.DKLibraryBridge?.internalPages&&!window.DKProfile)return;
const key=(window.DKProfile?.key("dk-kinehall.library.watchlist.v1")||"dk-kinehall.library.watchlist.v1"),norm=s=>String(s??"").normalize("NFKC").trim().toLocaleLowerCase();
const words=v=>Array.isArray(v)?v.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()):[];
let saved=new Set(),versionIds=new Map();
function setVersionGroups(groups){versionIds=new Map();for(const g of groups||[]){const ids=g.filter(r=>r.kind==="movie").map(r=>r.id);for(const id of ids)versionIds.set(id,ids);}}
const favoriteKeys=(row,scope)=>row.kind==="movie"?(versionIds.get(row.id)||[row.id]).map(x=>"movie:"+x):[id(row,scope)];
function reloadFavorites(){try{const v=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(v))saved=new Set(v.filter(x=>typeof x==="string"));}catch(_){}}
reloadFavorites();
const seriesId=r=>"series:"+norm(r.series||r.title);
const id=(r,scope)=>r.kind==="tv"?(scope==="episode"?"episode:"+r.id:seriesId(r)):"movie:"+r.id;
function toggle(row,scope){
 if(!row?.id)return false;
 reloadFavorites();const keys=favoriteKeys(row,scope),next=new Set(saved);
 if(keys.some(k=>next.has(k)))for(const k of keys)next.delete(k);else for(const k of keys)next.add(k);
 try{localStorage.setItem(key,JSON.stringify([...next]));saved=next;window.dispatchEvent(new Event("dk-favorites-changed"));return true;}catch(_){return false;}
}
const has=(row,scope)=>favoriteKeys(row,scope).some(k=>saved.has(k));
window.addEventListener("storage",event=>{if(event.key===key){reloadFavorites();window.dispatchEvent(new Event("dk-favorites-changed"));}});
const customKey="dk-kinehall.library.collections.v1";
let custom={groups:[],editions:{}};
try{const x=JSON.parse(localStorage.getItem(customKey)||"null");if(x&&Array.isArray(x.groups)&&x.editions&&typeof x.editions==="object")custom={groups:x.groups.filter(g=>g&&typeof g.name==="string"&&Array.isArray(g.members)).slice(0,200),editions:x.editions};}catch(_){}
const persist=next=>{try{localStorage.setItem(customKey,JSON.stringify(next));custom=next;return true;}catch(_){return false;}};
const autoKey="dk-kinehall.library.verified-boxsets.v1",excludedKey="dk-kinehall.library.collection-exclusions.v1";
let automatic=[],localAutomatic=[],excluded={};
try{const data=JSON.parse(localStorage.getItem(autoKey)||"[]");if(Array.isArray(data))automatic=data.slice(0,500);}catch(_){}
try{const data=JSON.parse(localStorage.getItem(excludedKey)||"{}");if(data&&typeof data==="object"&&!Array.isArray(data))excluded=data;}catch(_){}
function reload(){
 reloadFavorites();
 try{const x=JSON.parse(localStorage.getItem(customKey)||'null');custom=x&&Array.isArray(x.groups)&&x.editions?{groups:x.groups,editions:x.editions}:{groups:[],editions:{}};}catch(_){}
 try{const x=JSON.parse(localStorage.getItem(autoKey)||'[]');automatic=Array.isArray(x)?x:[];}catch(_){}
 try{const x=JSON.parse(localStorage.getItem(excludedKey)||'{}');excluded=x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch(_){}
}
const manualGroups=()=>custom.groups.map(g=>({...g,name:g.name,members:[...g.members]}));
// Exact title/year identities provide offline collections even before a server
// has indexed the library. Provider collection metadata adds other franchises.
const franchiseRows=[
 ["Fast & Furious Collection","Fast & Furious Collection",[["The Fast and the Furious",2001],["2 Fast 2 Furious",2003],["The Fast and the Furious Tokyo Drift",2006],["Fast & Furious",2009],["Fast Five",2011],["Fast & Furious 6",2013],["Furious 7",2015],["The Fate of the Furious",2017],["Fast & Furious Presents Hobbs & Shaw",2019],["Hobbs & Shaw",2019],["F9",2021],["F9 The Fast Saga",2021],["Fast X",2023]]],
 ["Rocky / Creed Collection","Rocky / Creed Collection",[["Rocky",1976],["Rocky II",1979],["Rocky III",1982],["Rocky IV",1985],["Rocky V",1990],["Rocky Balboa",2006],["Creed",2015],["Creed II",2018],["Creed III",2023]]],
 ["Indiana Jones Collection","Indiana Jones Collection",[["Raiders of the Lost Ark",1981],["Indiana Jones and the Raiders of the Lost Ark",1981],["Indiana Jones and the Temple of Doom",1984],["Indiana Jones and the Last Crusade",1989],["Indiana Jones and the Kingdom of the Crystal Skull",2008],["Indiana Jones and the Dial of Destiny",2023]]],
 ["Alien Collection","Alien Collection",[["Alien",1979],["Aliens",1986],["Alien 3",1992],["Alien Resurrection",1997],["Prometheus",2012],["Alien Covenant",2017],["Alien Romulus",2024]]],
 ["Terminator Collection","Terminator Collection",[["The Terminator",1984],["Terminator 2 Judgment Day",1991],["Terminator 3 Rise of the Machines",2003],["Terminator Salvation",2009],["Terminator Genisys",2015],["Terminator Dark Fate",2019]]],
 ["Back to the Future Collection","Back to the Future Collection",[["Back to the Future",1985],["Back to the Future Part II",1989],["Back to the Future Part III",1990]]],
 ["James Bond Collection","Коллекция Джеймса Бонда",[
 ["Dr No",1962],["From Russia with Love",1963],["Goldfinger",1964],["Thunderball",1965],["Casino Royale",1967],["You Only Live Twice",1967],["On Her Majesty's Secret Service",1969],["Diamonds Are Forever",1971],["Live and Let Die",1973],["The Man with the Golden Gun",1974],["The Spy Who Loved Me",1977],["Moonraker",1979],["For Your Eyes Only",1981],["Octopussy",1983],["Never Say Never Again",1983],["A View to a Kill",1985],["The Living Daylights",1987],["Licence to Kill",1989],["License to Kill",1989],["GoldenEye",1995],["Tomorrow Never Dies",1997],["The World Is Not Enough",1999],["Die Another Day",2002],["Casino Royale",2006],["Quantum of Solace",2008],["Skyfall",2012],["Spectre",2015],["No Time to Die",2021]]],
 ["Jurassic Park Collection","Коллекция Парка юрского периода",[["Jurassic Park",1993],["The Lost World Jurassic Park",1997],["Jurassic Park III",2001],["Jurassic World",2015],["Jurassic World Fallen Kingdom",2018],["Jurassic World Dominion",2022],["Jurassic World Rebirth",2025]]],
 ["Harry Potter Collection","Коллекция Гарри Поттера",[["Harry Potter and the Sorcerer's Stone",2001],["Harry Potter and the Philosopher's Stone",2001],["Harry Potter and the Chamber of Secrets",2002],["Harry Potter and the Prisoner of Azkaban",2004],["Harry Potter and the Goblet of Fire",2005],["Harry Potter and the Order of the Phoenix",2007],["Harry Potter and the Half-Blood Prince",2009],["Harry Potter and the Deathly Hallows Part 1",2010],["Harry Potter and the Deathly Hallows Part 2",2011]]],
 ["Star Wars Collection","Коллекция Звёздных войн",[["Star Wars",1977],["Star Wars A New Hope",1977],["Star Wars Episode IV A New Hope",1977],["The Empire Strikes Back",1980],["Star Wars Episode V The Empire Strikes Back",1980],["Return of the Jedi",1983],["Star Wars Episode VI Return of the Jedi",1983],["Star Wars Episode I The Phantom Menace",1999],["Star Wars Episode II Attack of the Clones",2002],["Star Wars Episode III Revenge of the Sith",2005],["Star Wars The Force Awakens",2015],["Rogue One A Star Wars Story",2016],["Star Wars The Last Jedi",2017],["Solo A Star Wars Story",2018],["Star Wars The Rise of Skywalker",2019]]],
 ["The Lord of the Rings Collection","Коллекция Властелина колец",[["The Lord of the Rings The Fellowship of the Ring",2001],["The Lord of the Rings The Two Towers",2002],["The Lord of the Rings The Return of the King",2003]]],
 ["The Godfather Collection","Коллекция Крёстного отца",[["The Godfather",1972],["The Godfather Part II",1974],["The Godfather Part III",1990]]]
];
const identityNorm=value=>{const s=String(value||"").replace(/&/g," and ");return window.DKMediaMetadata?.normalize(s)||norm(s).replace(/[^a-z0-9]+/g," ").trim();};
const franchiseIdentity=new Map(franchiseRows.flatMap(([name,,films])=>films.map(([title,year])=>[identityNorm(title)+":"+year,name])));
const canonicalName=value=>{
 const name=String(value||"").trim().slice(0,180),n=identityNorm(name);
 if(["james bond","007","007 collection","james bond 007","james bond collection","007 james bond collection"].includes(n))return "James Bond Collection";
 if(["fast and furious","the fast and the furious collection","the fast and furious collection","fast and furious collection","fast saga collection"].includes(n))return "Fast & Furious Collection";
 if(["rocky collection","creed collection","rocky and creed collection"].includes(n))return "Rocky / Creed Collection";
 return franchiseRows.find(([en,ru])=>[identityNorm(en),identityNorm(ru)].includes(n))?.[0]||name;
};
function displayName(name){return document.documentElement.lang==="ru"?franchiseRows.find(([en])=>canonicalName(name)===en)?.[1]||name:name;}
function rebuildLocal(rows){
 const result=new Map();
 const add=(name,id)=>{name=canonicalName(name);if(!name)return;const key=norm(name);if(!result.has(key))result.set(key,{name,members:[]});result.get(key).members.push(id);};
 for(const row of rows||[]){
  if(row.kind!=="movie"||typeof row.id!=="string"||row.userHidden||row.scopeExcluded||row.resetArchived||row.missing||row.unavailable)continue;
  const parsed=window.DKMediaMetadata?.parseFilename(row.filename);
  const title=row.movieMetadataVerified||row.manualMatch||row.manualFields?.title?row.title:parsed?.title||row.title;
  const year=Number(row.movieMetadataVerified||row.manualFields?.year?row.year:parsed?.year||row.year);
  const classic=window.DKMediaMetadata?.classicMovieIdentity(title,year)||window.DKMediaMetadata?.classicMovieIdentity(parsed?.title,parsed?.year);if(classic)add("Abbott and Costello Collection",row.id);
  const known=franchiseIdentity.get(identityNorm(title)+":"+year);
  const provider=row.movieDetails?.collectionName;
  if(known)add(known,row.id);
  if(typeof provider==="string"&&provider.trim())add(provider,row.id);
 }
 localAutomatic=[...result.values()].map(g=>({...g,members:[...new Set(g.members)]})).filter(g=>g.members.length>=2);
}
function setAutomatic(data){
 if(!Array.isArray(data))return false;
 const next=data.filter(g=>g&&typeof g.name==="string"&&typeof g.id==="string"&&/^[a-f0-9]{32}$/i.test(g.id)&&Array.isArray(g.members)).slice(0,500).map(g=>({id:g.id,name:canonicalName(g.name),description:String(g.description||"").slice(0,3000),members:g.members.filter(x=>typeof x==="string"&&x.length<=160).slice(0,5000)}));
 try{localStorage.setItem(autoKey,JSON.stringify(next));}catch(_){}
 automatic=next;return true;
}
function groups(){
 const result=new Map();
 for(const g of [...automatic,...localAutomatic]){if(!g||typeof g.name!=="string"||!Array.isArray(g.members))continue;const key=norm(canonicalName(g.name)),blocked=Array.isArray(excluded[key])?excluded[key]:[];const prev=result.get(key);
  if(prev){prev.members=[...new Set([...prev.members,...g.members.filter(id=>!blocked.includes(id))])];continue;}
  result.set(key,{...g,name:canonicalName(g.name),members:g.members.filter(id=>!blocked.includes(id)),automatic:true});
 }
 for(const g of manualGroups()){const key=norm(g.name),prev=result.get(key);if(prev)prev.members=[...new Set([...prev.members,...g.members])];else result.set(key,g);}
 return [...result.values()].filter(g=>!g.automatic||g.members.length);
}
const groupNames=row=>groups().filter(g=>g.members.some(id=>(versionIds.get(row.id)||[row.id]).includes(id))).map(g=>g.name);
function setMembership(row,name,enabled){
 const title=String(name||"").trim().slice(0,100);if(!title||row.kind!=="movie"||typeof row.id!=="string"||smartCollectionNameTaken(title))return false;
 const ids=versionIds.get(row.id)||[row.id];const key=norm(canonicalName(title)),auto=[...automatic,...localAutomatic].some(g=>norm(canonicalName(g.name))===key&&g.members.some(id=>ids.includes(id)));
 const next=manualGroups(),existing=next.find(g=>norm(g.name)===key);
 if(auto){
  const previous=Array.isArray(excluded[key])?excluded[key]:[];
  const blocked={...excluded,[key]:enabled?previous.filter(x=>!ids.includes(x)):[...new Set([...previous,...ids])]};
  try{localStorage.setItem(excludedKey,JSON.stringify(blocked));excluded=blocked;}catch(_){return false;}
  if(!existing)return true;
 }
 if(existing){existing.members=enabled?[...new Set([...existing.members,row.id])]:existing.members.filter(x=>!ids.includes(x));}
 else if(enabled&&next.length<200)next.push({name:title,members:[row.id]});else return false;
 if(next.some(g=>g.members.length>10000))return false;
 return persist({...custom,groups:next});
}

function collectionNameKey(name){return norm(canonicalName(name));}
function isAutomaticCollection(name){const key=collectionNameKey(name);return [...automatic,...localAutomatic].some(g=>g&&collectionNameKey(g.name)===key);}
function isReservedCollection(name){const key=collectionNameKey(name);return !key||["favorites","favourites","watchlist"].includes(key)||isAutomaticCollection(name)||franchiseRows.some(g=>collectionNameKey(g[0])===key)||key===norm("Abbott and Costello Collection");}
function editableCollection(name){const key=collectionNameKey(name);return !isReservedCollection(name)&&custom.groups.some(g=>collectionNameKey(g.name)===key);}
function saveCustomCollection(original,fields){
 const title=String(fields?.name||"").trim(),description=String(fields?.description||"").trim().slice(0,3000),order=["release","title","newest"].includes(fields?.order)?fields.order:"release";
 if(!title||title.length>100||isReservedCollection(title)||smartCollectionNameTaken(title))return false;
 const next=manualGroups(),oldKey=collectionNameKey(original),index=original?next.findIndex(g=>collectionNameKey(g.name)===oldKey):-1;
 if(original&&(index<0||!editableCollection(original)))return false;
 if(next.some((g,i)=>i!==index&&collectionNameKey(g.name)===collectionNameKey(title)))return false;
 const old=index>=0?next[index]:null,ids=fields?.members;
 if(!Array.isArray(ids)||ids.some(x=>typeof x!=="string"||!x||x.length>512)||ids.length>10000)return false;
 const members=[...new Set(ids)];
 const item={...old,name:title,description,order,members,artName:old?.artName||old?.name||title};
 if(index>=0)next[index]=item;else{if(next.length>=200)return false;next.push(item);}
 return persist({...custom,groups:next});
}
function deleteCustomCollection(name){
 if(!editableCollection(name))return false;
 return persist({...custom,groups:manualGroups().filter(g=>collectionNameKey(g.name)!==collectionNameKey(name))});
}

const editionTypes=["director","extended","theatrical","unrated","special","standard","uncut","final","alternate","restored","colour","blackwhite","imax","3d","fanedit","collector"];
function editionOverride(row){const v=custom.editions[row.id];return editionTypes.includes(v)?v:"";}
function setEdition(row,value){
 if(![...editionTypes,""].includes(value)||row.kind!=="movie"||typeof row.id!=="string")return false;
 const editions={...custom.editions};if(value)editions[row.id]=value;else delete editions[row.id];
 return persist({...custom,editions});
}
const versionPreferenceKey=(window.DKProfile?.key("dk-kinehall.library.preferred-versions.v1")||"dk-kinehall.library.preferred-versions.v1");
function readVersionPreferences(){
 const raw=localStorage.getItem(versionPreferenceKey);if(raw===null)return new Map();
 const data=JSON.parse(raw);if(!Array.isArray(data)||data.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=="string"||typeof x[1]!=="string"))throw Error("Invalid preferred versions");
 return new Map(data);
}
function preferredVersion(row){try{return readVersionPreferences().get(movieIdentity(row))||"";}catch(_){return "";}}
function setPreferredVersion(row,id,copies){
 const key=movieIdentity(row);if(!key||typeof id!=="string"||id&&!copies.some(r=>r.id===id&&movieIdentity(r)===key&&!r.missing&&!r.unavailable))return false;
 try{const next=readVersionPreferences();if(id)next.set(key,id);else next.delete(key);localStorage.setItem(versionPreferenceKey,JSON.stringify([...next]));return true;}catch(_){return false;}
}
function choosePreferredVersion(copies){
 if(!copies.length||copies[0].kind!=="movie")return copies;
 const id=preferredVersion(copies[0]),i=copies.findIndex(r=>r.id===id&&!r.missing&&!r.unavailable);
 return i>0?[copies[i],...copies.slice(0,i),...copies.slice(i+1)]:copies;
}
function movieIdentity(row){
 if(row.kind!=="movie")return "";
 const title=identityNorm(String(row.title||"").replace(/\b(?:director(?:[’']s|s)? cut|extended (?:cut|edition|version)|theatrical (?:cut|edition|version)|unrated (?:cut|edition)|special edition|remastered|restored)\b/gi,""));
 const year=Number(row.year);
 return title&&Number.isInteger(year)&&year>=1880&&year<=2100?title+" ("+year+")":"";
}
function relatedEditions(row,rows){const key=movieIdentity(row);return key?rows.filter(x=>movieIdentity(x)===key):[];}

const edition=row=>{
 const override=editionOverride(row);if(override)return override;
 const s=String(row.filename||"").replace(/[._-]+/g," ").toLowerCase();
 for(const [key,re] of [["director",/\bdirector(?:['’]s|s)? cut\b/],["extended",/\bextended(?: cut| edition| version)\b/],["theatrical",/\btheatrical(?: cut| edition| version)\b/],["unrated",/\b(?:unrated|uncensored)\b/],["uncut",/\buncut\b/],["final",/\bfinal cut\b/],["alternate",/\balternate (?:cut|ending|edition)\b/],["collector",/\bcollector(?:['’]s|s)? edition\b/],["special",/\bspecial edition\b/],["restored",/\b(?:restored|remastered)\b/],["colour",/\bcolou?ri[sz]ed\b/],["blackwhite",/\bblack (?:and )?white\b/],["imax",/\bimax\b/],["3d",/\b(?:3d|half sbs|full sbs)\b/],["fanedit",/\b(?:fan edit|fanedit)\b/]])if(re.test(s))return key;
 return "";
};
function values(row,kind,ratings=null){
 const d=row.movieDetails||{};
 if(kind==="collection")return groupNames(row);
 if(kind==="versions"){const key=movieIdentity(row);return key?[key]:[];}
 if(kind==="genre")return words(d.genres);
 if(kind==="studio")return words(d.studios);
 if(kind==="country")return words(d.countries);
 if(kind==="certificate")return typeof d.officialRating==="string"&&d.officialRating.trim()?[d.officialRating.trim()]:[];
 if(kind==="year"){const y=Number(row.year);return Number.isInteger(y)&&y>=1880&&y<=2100?[String(y)]:[];}
 if(kind==="personalRating"){const rating=Number((ratings||readRatings())[ratingKey(row)])||0;return [rating>=1&&rating<=5&&Number.isInteger(rating)?String(rating)+" / 5":"Not rated"];}
 if(kind==="actor")return words(d.cast);
 if(kind==="director")return words(d.directors);
 if(kind==="decade"){const y=Number(row.year);return Number.isInteger(y)&&y>=1880&&y<=2100?[String(Math.floor(y/10)*10)]:[];}
 if(kind==="edition"){const e=edition(row);return e?[e]:[];}
 return [];
}
function options(rows,kind){
 const found=new Map(),ratings=kind==="personalRating"?readRatings():null;
 for(const row of rows)for(const v of values(row,kind,ratings)){const n=norm(v);if(n&&!found.has(n))found.set(n,v);}
 return [...found.values()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}
function filter(rows,kind,value,query,onlySaved){
 const q=norm(query),v=norm(value),ratings=kind==="personalRating"?readRatings():null;
 return rows.filter(row=>{
  if(onlySaved&&!has(row)&&!(row.kind==="tv"&&has(row,"episode")))return false;
  if(kind&&v&&!values(row,kind,ratings).some(x=>norm(x)===v))return false;
  return !q||[row.title,row.series,row.episodeTitle,row.filename,...words(row.movieDetails?.cast),...words(row.movieDetails?.directors),...words(row.movieDetails?.genres)].some(x=>norm(x).includes(q));
 });
}
const radioKey=(window.DKProfile?.key("dk-kinehall.radio.favorites.v1")||"dk-kinehall.radio.favorites.v1");
function radioIds(){try{const raw=localStorage.getItem(radioKey);if(raw!==null){const a=JSON.parse(raw);return new Set(Array.isArray(a)?a.filter(x=>/^(?:[a-f0-9]{16}|rb:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(x)):[]);}const old=JSON.parse(localStorage.getItem((window.DKProfile?.key("dk-kinehall.live.saved.v1")||"dk-kinehall.live.saved.v1"))||"[]");return new Set(Array.isArray(old)?old.filter(x=>x.radio&&/^(?:[a-f0-9]{16}|rb:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(x.id)).map(x=>x.id):[]);}catch(_){return new Set();}}
const radioHas=id=>radioIds().has(id);
function radioToggle(id){if(!/^(?:[a-f0-9]{16}|rb:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(id))return false;const ids=radioIds();if(ids.has(id))ids.delete(id);else ids.add(id);try{localStorage.setItem(radioKey,JSON.stringify([...ids]));window.dispatchEvent(new Event("dk-radio-favorites-changed"));return true;}catch(_){return false;}}
window.addEventListener("storage",e=>{if(e.key===radioKey)window.dispatchEvent(new Event("dk-radio-favorites-changed"));});
const ratingsKey=(window.DKProfile?.key("dk-kinehall.library.personal-ratings.v1")||"dk-kinehall.library.personal-ratings.v1");
function readRatings(){try{const r=JSON.parse(localStorage.getItem(ratingsKey)||"{}");return r&&typeof r==="object"&&!Array.isArray(r)?r:{};}catch(_){return {};}}
function ratingKey(row){if(!row?.id)return "";return row.kind==="movie"?"film:"+(movieIdentity(row)||row.id):"episode:"+row.id;}
function personalRating(row){const key=ratingKey(row),n=Number(readRatings()[key]);return Number.isInteger(n)&&n>=1&&n<=5?n:0;}
function setPersonalRating(row,value){const key=ratingKey(row);if(!key||!Number.isInteger(value)||value<0||value>5)return false;const next=readRatings();if(value)next[key]=value;else delete next[key];try{localStorage.setItem(ratingsKey,JSON.stringify(next));return true;}catch(_){return false;}}
function relatedMovies(row,rows,limit=8){
 if(!row||row.kind!=="movie")return [];
 const d=row.movieDetails||{},key=movieIdentity(row)||row.id,groupsFor=new Set(groupNames(row)),groupMembers=new Set(groups().filter(g=>groupsFor.has(g.name)).flatMap(g=>g.members)),names=a=>new Set(words(a).map(identityNorm)),cast=names(d.cast),directors=names(d.directors),genres=names(d.genres),year=Number(row.year)||0;
 const overlaps=(a,b)=>[...a].filter(v=>b.has(v)).length,unique=new Map();
 for(const r of rows||[]){if(!r||r.kind!=="movie"||r.id===row.id||r.userHidden||r.scopeExcluded||r.resetArchived||r.missing||r.unavailable)continue;const id=movieIdentity(r)||r.id;if(id===key)continue;const rd=r.movieDetails||{},sharedCast=overlaps(cast,names(rd.cast)),sharedDirectors=overlaps(directors,names(rd.directors)),sharedGenres=overlaps(genres,names(rd.genres)),sameCollection=groupMembers.has(r.id);const score=(sameCollection?20:0)+Math.min(3,sharedCast)*4+sharedDirectors*5+Math.min(3,sharedGenres)*2;if(!score)continue;const ry=Number(r.year)||0,reason=sameCollection?"Same collection":sharedDirectors?"Same director":sharedCast?"Shared cast":"Shared genres";const match={row:r,score:score+(year&&ry&&Math.abs(year-ry)<=10?1:0),reason};if(!unique.has(id)||unique.get(id).score<match.score)unique.set(id,match);}
 return [...unique.values()].sort((a,b)=>b.score-a.score||String(a.row.title).localeCompare(String(b.row.title))).slice(0,Math.max(1,Math.min(24,Number(limit)||8)));
}
const smartKey=(window.DKProfile?.key("dk-kinehall.library.smart-filters.v1")||"dk-kinehall.library.smart-filters.v1"),smartKinds=new Set(["","genre","decade","year","actor","director","collection","edition","versions","studio","country","certificate","personalRating"]);
function smartFilters(){try{const data=JSON.parse(localStorage.getItem(smartKey)||"[]");return Array.isArray(data)?data.filter(x=>x&&typeof x.name==="string"&&x.name.trim()&&smartKinds.has(x.kind)&&typeof x.value==="string"&&typeof x.query==="string").slice(0,100):[];}catch(_){return [];}}
function saveSmartFilter(name,f){name=String(name||"").trim().slice(0,60);if(!name||!smartKinds.has(f.kind))return false;const rows=smartFilters().filter(x=>norm(x.name)!==norm(name));if(rows.length>=100)return false;rows.push({name,kind:f.kind,value:String(f.value||"").slice(0,250),query:String(f.query||"").slice(0,250),saved:!!f.saved});try{localStorage.setItem(smartKey,JSON.stringify(rows));return true;}catch(_){return false;}}
function deleteSmartFilter(name){try{localStorage.setItem(smartKey,JSON.stringify(smartFilters().filter(x=>norm(x.name)!==norm(name))));return true;}catch(_){return false;}}

const smartCollectionKey=(window.DKProfile?.key("dk-kinehall.library.smart-collections.v1")||"dk-kinehall.library.smart-collections.v1");
const smartCollectionFields=new Set(["title","genre","decade","year","actor","director","studio","country","certificate","edition","personalRating","favorite","watched"]);
function normalizeSmartCollection(input){
 if(!input||typeof input.name!=="string"||!input.name.trim()||input.name.trim().length>100||!Array.isArray(input.rules)||input.rules.length<1||input.rules.length>12)return null;
 const rules=[];
 for(const r of input.rules){
  if(!r||!smartCollectionFields.has(r.field)||typeof r.value!=="string"||!r.value.trim()||r.value.length>250)return null;
  const allowed=r.field==="title"?["contains","notContains"]:["is","isNot"];
  if(!allowed.includes(r.op))return null;
  if(r.field==="favorite"||r.field==="watched"){if(!["yes","no"].includes(r.value))return null;}
  rules.push({field:r.field,op:r.op,value:r.value.trim()});
 }
 return {name:input.name.trim(),description:String(input.description||"").trim().slice(0,3000),match:input.match==="any"?"any":"all",order:["release","title","newest"].includes(input.order)?input.order:"release",rules,artName:typeof input.artName==="string"?input.artName:input.name.trim()};
}
function smartCollections(){
 const raw=localStorage.getItem(smartCollectionKey);if(raw===null)return [];
 const data=JSON.parse(raw);if(!Array.isArray(data)||data.length>100)throw Error("Invalid smart collections");
 const rows=data.map(normalizeSmartCollection);
 if(rows.some(x=>!x)||new Set(rows.map(x=>norm(x.name))).size!==rows.length)throw Error("Invalid smart collections");
 return rows;
}
function saveSmartCollection(original,input){
 const record=normalizeSmartCollection(input);if(!record)return false;
 try{
  const rows=smartCollections(),index=original?rows.findIndex(g=>norm(g.name)===norm(original)):-1,key=norm(record.name);
  if(original&&index<0||index<0&&rows.length>=100||isReservedCollection(record.name)||groups().some(g=>norm(g.name)===key)||rows.some((g,i)=>i!==index&&norm(g.name)===key))return false;
  record.artName=index>=0?rows[index].artName:"smart:"+record.name;
  if(index>=0)rows[index]=record;else rows.push(record);
  localStorage.setItem(smartCollectionKey,JSON.stringify(rows));return true;
 }catch(_){return false;}
}
function deleteSmartCollection(name){
 try{const rows=smartCollections(),next=rows.filter(g=>norm(g.name)!==norm(name));if(next.length===rows.length)return false;localStorage.setItem(smartCollectionKey,JSON.stringify(next));return true;}catch(_){return false;}
}
function smartCollectionMembers(rows,record,ratings=readRatings()){
 const g=normalizeSmartCollection(record);if(!g)return [];
 return rows.filter(row=>{
  if(row.kind!=="movie"||row.userHidden||row.scopeExcluded||row.resetArchived||row.missing||row.unavailable)return false;
  const match=r=>{
   const target=norm(r.value);
   if(r.field==="title"){const yes=norm(row.title).includes(target);return r.op==="notContains"?!yes:yes;}
   if(r.field==="favorite"||r.field==="watched"){const yes=r.field==="favorite"?has(row):row.completed===true;const equal=yes===(r.value==="yes");return r.op==="isNot"?!equal:equal;}
   const actual=values(row,r.field,ratings);
   if(!actual.length)return false;
   const equal=actual.some(v=>norm(v)===target);return r.op==="isNot"?!equal:equal;
  };
  return g.match==="any"?g.rules.some(match):g.rules.every(match);
 });
}
function smartCollectionGroups(rows){
 let definitions;try{definitions=smartCollections();}catch(_){return [];}
 const ratings=readRatings();return definitions.map(g=>({...g,smart:true,members:smartCollectionMembers(rows,g,ratings).map(r=>r.id)}));
}
function smartCollectionNameTaken(name){
 try{return smartCollections().some(g=>norm(g.name)===norm(name));}catch(_){return true;}
}

window.DKCollections=Object.freeze({smartCollections,saveSmartCollection,deleteSmartCollection,smartCollectionMembers,smartCollectionGroups,smartFilters,saveSmartFilter,deleteSmartFilter,personalRating,setPersonalRating,relatedMovies,setVersionGroups,radioHas,radioToggle,has,toggle,reloadFavorites,options,filter,edition,groups,groupNames,setMembership,editableCollection,saveCustomCollection,deleteCustomCollection,setEdition,editionOverride,preferredVersion,setPreferredVersion,choosePreferredVersion,relatedEditions,movieIdentity,setAutomatic,rebuildLocal,displayName,reload});
})();