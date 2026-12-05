"use strict";
/* DK Kinehall virtual television: local-only clock-based playout.
 * Original DK Softworks module. Does not mutate source media or replace Player.
 */
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const {spawn,execFile}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const {EventEmitter}=require("node:events");
const CHANNEL_LIMIT=1024,CLIENT_LIMIT=4;
const RADIO_GROUPS=[["GTA Vice City",150,["Wildstyle","Flash FM","Fever 105","V-Rock","Radio Espantoso","Emotion 98.3","Wave 103","K-Chat","VCPR","Custom Radio"]],["GTA V",400,["Los Santos Rock Radio","Non-Stop-Pop FM","Radio Los Santos","Channel X","Rebel Radio","Soulwax FM","East Los FM","West Coast Classics","Blue Ark","Worldwide FM","FlyLo FM","The Lowdown 91.1","Radio Mirror Park","Space 103.2","Vinewood Boulevard Radio","WCTR","Blaine County Radio","The Lab","blonded Los Santos 97.8 FM","Los Santos Underground Radio","iFruit Radio","Still Slipping Los Santos","Kult FM","The Music Locker Radio","MOTOMAMI Los Santos","Media Player","Self Radio"]]];
// MusicID: local metadata and timestamped track lists; no external requests.
function musicText(value){return typeof value==="string"?value.replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,180):"";}
function musicTags(tags,seconds){
 if(!tags||typeof tags!=="object"||!Number.isFinite(seconds)||seconds<=0||seconds>1200)return null;
 const t=Object.fromEntries(Object.entries(tags).map(([k,v])=>[k.toLowerCase(),v]));
 const title=musicText(t.title),artist=musicText(t.artist);
 if(!title||!artist)return null;
 return {title,artist,album:musicText(t.album),year:/^\d{4}/.exec(String(t.date||t.year||""))?.[0]||"",source:"tags"};
}
function musicTrackSheet(raw){
 if(!raw||raw.version!==1||!Array.isArray(raw.tracks)||raw.tracks.length>2000)return [];
 const tracks=[];
 for(const t of raw.tracks){
  if(!t||typeof t.start!=="number"||typeof t.end!=="number"||!Number.isFinite(t.start)||!Number.isFinite(t.end)||t.start<0||t.end<=t.start||t.end>86400)return [];
  const title=musicText(t.title),artist=musicText(t.artist);
  if(!title||!artist)return [];
  tracks.push({start:t.start,end:t.end,title,artist,album:musicText(t.album),year:/^\d{4}$/.test(String(t.year||""))?String(t.year):"",source:"track-sheet"});
 }
 tracks.sort((a,b)=>a.start-b.start);
 return tracks.some((t,i)=>i&&tracks[i-1].end>t.start)?[]:tracks;
}
// Prefer exact chapter artist/title tags over guesses from a station name.
function musicChapters(raw){
 if(!Array.isArray(raw)||raw.length>2000)return [];
 const rows=[];
 for(const ch of raw){
  const tags=Object.fromEntries(Object.entries(ch?.tags||{}).map(([k,v])=>[k.toLowerCase(),v]));
  let artist=musicText(tags.artist||tags.performer),title=musicText(tags.title);
  if(!artist&&title.includes(" - ")){const i=title.indexOf(" - ");artist=musicText(title.slice(0,i));title=musicText(title.slice(i+3));}
  if(!artist||!title)continue;
  rows.push({start:Number(ch.start_time),end:Number(ch.end_time),artist,title,album:musicText(tags.album),year:musicText(tags.date||tags.year).slice(0,4)});
 }
 return musicTrackSheet({version:1,tracks:rows}).map(x=>({...x,source:"chapters"}));
}
function musicAt(tracks,tags,offset,span){
 if(!Number.isFinite(offset)||offset<0||offset>=span)return null;
 if(tracks.length){const t=tracks.find(t=>t.start<=offset&&offset<t.end&&t.end<=span+1);return t?{...t,end:Math.min(t.end,span)}:null;}
 return tags&&span<=1200?{...tags,start:0,end:span}:null;
}
const STATION_AUDIO=/\.(?:mp3|flac|m4a|aac|ogg|opus|wav|wma|aiff|aif|alac)$/i;
const STATION_MEDIA=/\.(?:mp3|flac|m4a|aac|ogg|opus|wav|wma|aiff|aif|alac|mp4|mkv|webm|avi|mov|mpeg|mpg|m4v)$/i;
// Keep partial downloader/encoder outputs out of radio rotations.
function readyRadioFile(name,st,now=Date.now()){
 return !name.startsWith(".")&&STATION_MEDIA.test(name)&&!/(?:\.part(?:\.|$)|\.partial(?:\.|$)|\.tmp(?:\.|$)|\.download(?:\.|$)|\.ytdl(?:\.|$))/i.test(name)&&st.isFile()&&!st.isSymbolicLink()&&st.size>0&&now-st.mtimeMs>=60000;
}
function stationComponent(value){const name=safeText(value,80);if(!name||name==="."||name===".."||/[\\/:*?"<>|]/.test(name)||name.startsWith("."))throw Error("Choose a valid station or network name");return name;}
// Match whole normalized station names within a selected network only.
// Longer exact names take precedence over shorter names contained in them.
function matchRadioStation(filename,channels,network){
 const clean=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const title=" "+clean(path.parse(filename).name)+" ";
 const matches=channels.filter(c=>c.kind==="radio"&&c.network===network).flatMap(c=>{
  const names=[c.name,c.folderName].filter(Boolean).map(clean);
  const score=Math.max(0,...names.filter(n=>n&&title.includes(" "+n+" ")).map(n=>n.length));
  return score?[{channel:c,score}]:[];
 }).sort((a,b)=>b.score-a.score);
 if(!matches.length||matches[1]?.score===matches[0].score)return null;
 // Multiple independent names in a title are ambiguous, not an automatic assignment.
 const winner=matches[0].channel,winnerNames=[winner.name,winner.folderName].map(clean);
 if(matches.slice(1).some(m=>![m.channel.name,m.channel.folderName].map(clean).filter(Boolean).some(n=>winnerNames.some(w=>(" "+w+" ").includes(" "+n+" ")))))return null;
 return winner;
}
const PRESET_CHANNELS=Object.freeze([
 {
  "preset": "all",
  "number": "1",
  "name": "Movies",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "cartoons",
  "number": "2",
  "name": "Cartoons",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "classics",
  "number": "3",
  "name": "Classics",
  "kind": "movie",
  "era": "classic",
  "filter": ""
 },
 {
  "preset": "westerns",
  "number": "4",
  "name": "Westerns",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "holiday",
  "number": "5",
  "name": "Holiday",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "horror",
  "number": "6",
  "name": "Horror",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "scifi",
  "number": "7",
  "name": "Sci-Fi",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "comedy",
  "number": "8",
  "name": "Comedy",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "action",
  "number": "9",
  "name": "Action",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "drama",
  "number": "10",
  "name": "Drama",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "crime",
  "number": "11",
  "name": "Crime",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "war",
  "number": "12",
  "name": "War",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "documentary",
  "number": "13",
  "name": "Documentary",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "retrotv",
  "number": "14",
  "name": "Retro TV",
  "kind": "tv",
  "era": "classic",
  "filter": ""
 },
 {
  "preset": "family",
  "number": "15",
  "name": "Family",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "fantasy",
  "number": "16",
  "name": "Fantasy",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "thriller",
  "number": "17",
  "name": "Thriller",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "80s",
  "number": "18",
  "name": "80s Cinema",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "90s",
  "number": "19",
  "name": "90s Cinema",
  "kind": "movie",
  "era": "modern",
  "filter": ""
 },
 {
  "preset": "history",
  "number": "20",
  "name": "History",
  "kind": "mixed",
  "era": "modern",
  "filter": ""
 },
 {
   "preset": "food",
   "number": "21",
   "name": "Food",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "masterclass",
   "number": "22",
   "name": "Masterclass",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "nature",
   "number": "23",
   "name": "Nature",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "science",
   "number": "24",
   "name": "Science",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "travel",
   "number": "25",
   "name": "Travel",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "homegarden",
   "number": "26",
   "name": "Home & Garden",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "automotive",
   "number": "27",
   "name": "Automotive",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 },
 {
   "preset": "military",
   "number": "28",
   "name": "Military",
   "kind": "mixed",
   "era": "modern",
   "filter": ""
 }
]);
const CARTOON_SERIES=/\b(?:looney tunes|merrie melodies|tom and jerry|south park|the simpsons|the smurfs|scooby[ -]?doo|flintstones|jetsons|animaniacs|tiny toon adventures|pinky and the brain|popeye|betty boop|woody woodpecker|ren and stimpy|rugrats|ducktales|garfield|futurama|family guy|american dad|king of the hill|spongebob|batman the animated series)\b/i;
const isCartoon=item=>Array.isArray(item.genres)&&item.genres.some(g=>/\banimation\b|\bcartoon\b/i.test(g))||
 CARTOON_SERIES.test([item.series,item.title,item.path].join(" "));

const genrePatterns={westerns:/\bwestern\b/i,horror:/\bhorror\b/i,scifi:/\b(?:science fiction|sci[ -]?fi)\b/i,comedy:/\bcomedy\b/i,action:/\b(?:action|adventure)\b/i,drama:/\bdrama\b/i,crime:/\b(?:crime|mystery|detective)\b/i,war:/\bwar\b/i,documentary:/\b(?:documentary|documentaries)\b/i,family:/\bfamily\b/i,fantasy:/\bfantasy\b/i,thriller:/\bthriller\b/i,history:/\b(?:history|historical|period drama)\b/i};
const specialtyPatterns={food:/\b(?:food|cook(?:ing|ery)|culinary|baking|butchery|butcher|cuisine|chef|recipes|barbecue|gastronomy)\b/i,masterclass:/\b(?:master[ -]?class(?:es)?|education(?:al)?|instructional|tutorials?|training courses?|lectures?|workshops?|how[ -]to)\b/i,nature:/\b(?:nature|wildlife|natural history|natural world|planet earth|blue planet|wild animals|ecology)\b/i,science:/\b(?:science|technology|engineering|astronomy|physics|chemistry|biology|scientific|space exploration)\b/i,travel:/\b(?:travel(?:ogue|ling|ing)?|tourism|travel guide|cultural exploration|world travel|road trip)\b/i,homegarden:/\b(?:home and garden|home & garden|gardening|horticulture|home improvement|home renovation|interior design|woodworking|DIY|home restoration)\b/i,automotive:/\b(?:automotive|motoring|motor vehicles|car restoration|car repair|classic cars|car racing|motorsport|top gear|the grand tour)\b/i,military:/\b(?:military|armed forces|military history|world war|battlefield|naval history|military aviation|army history)\b/i};
const holidayPatterns={
 christmas:/\b(?:christmas|xmas|yuletide|santa claus|christmas eve|grinch|home alone|the polar express|it's a wonderful life|miracle on 34th street|jingle all the way|the santa clause|a christmas carol)\b/i,
 halloween:/\b(?:halloween|hocus pocus|great pumpkin|trick or treat|the nightmare before christmas)\b/i,
 thanksgiving:/\b(?:thanksgiving|planes trains and automobiles|planes, trains and automobiles|a charlie brown thanksgiving)\b/i,
 easter:/\b(?:easter|easter bunny|easter parade|it's the easter beagle)\b/i,
 valentines:/\b(?:valentine'?s day|be my valentine)\b/i,
 independence:/\b(?:fourth of july|4th of july|independence day celebration|independence day holiday)\b/i,
 newyear:/\b(?:new year'?s eve|new year'?s day|happy new year)\b/i};
function holidays(item){
 const title=[item.title,item.series].join(" "),meta=[...(item.keywords||[]),item.description||""].join(" ");
 return Object.entries(holidayPatterns).filter(([key,re])=>re.test(title)||re.test(meta)).map(([key])=>key);
}
function seasonHoliday(now){return ["newyear","valentines","easter","easter","easter","independence","independence",null,"halloween","halloween","thanksgiving","christmas"][new Date(now*1000).getMonth()];}
function presetMatches(channel,item){
 const p=channel.preset,animated=isCartoon(item),movie=item.kind==="movie",year=item.year||0;
 if(!p)return true;
 if(p==="all")return movie&&!animated;
 if(p==="cartoons")return animated;
 if(p==="classics")return movie&&!animated&&year>0&&year<2000;
 if(p==="retrotv")return !movie&&!animated&&year>0&&year<2000;
 if(p==="holiday")return (movie||animated)&&holidays(item).length>0;
 if(p==="80s")return movie&&year>=1980&&year<1990;
 if(p==="90s")return movie&&year>=1990&&year<2000;
 if(specialtyPatterns[p]){
  const tags=[...(item.genres||[]),...(item.keywords||[])].join(" ");
  const titles=[item.title,item.series].join(" ");
  // Science fiction, fictional crime/war, etc. must not qualify solely through generic genre words.
  const factual=/\b(?:documentary|documentaries|reality|education|talk|news|instructional|nonfiction|non-fiction)\b/i.test((item.genres||[]).join(" "));
  const relevant=specialtyPatterns[p];
  const explicit=(item.genres||[]).some(g=>relevant.test(g)&&!(/\b(?:science fiction|sci[ -]?fi)\b/i.test(g)));
  return !animated&&(explicit||((factual||!(item.genres||[]).length)&&relevant.test(tags+" "+titles)));
 }
 return !!genrePatterns[p]?.test((item.genres||[]).join(" "));
}

const escapeXML=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const safeText=(value,n=100)=>String(value??"").replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,n);
function findItem(items,anchor,at){
 const total=items.reduce((n,x)=>n+x.seconds,0);
 if(!total)return null;
 let elapsed=((Math.floor(at)-Math.floor(anchor))%total+total)%total;
 for(let i=0;i<items.length;i++){const item=items[i];if(elapsed<item.seconds)return {...item,index:i,offset:elapsed,remaining:item.seconds-elapsed,total};elapsed-=item.seconds;}
 return null;
}
function guide(items,anchor,start,end){
 if(!items.length)return [];
 const rows=[],limit=Math.min(end,start+72*3600);
 let t=Math.floor(start),attempts=0;
 while(t<limit&&attempts++<2000){
  const item=findItem(items,anchor,t);if(!item)break;
  const at=t-item.offset,finish=Math.min(limit,at+item.seconds);
  if(finish<=t)break;
  rows.push({title:item.title,start:at,end:finish,desc:item.kind==="radio"?item.series||"Radio":item.kind==="tv"?item.series||"TV episode":"Movie",estimated:item.estimated});
  t=finish;
 }
 return rows;
}
// Programme identities deliberately ignore duplicate copies of the same title.
// Channel ordering is deterministic, but each persisted channel ID is a
// separate seed. A common clock no longer means identical playlists.
const norm=value=>String(value||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function programmeKey(item){
 if(item.kind==="radio")return "radio:"+item.path;
 if(item.kind==="tv")return "tv:"+norm(item.series)+":"+(norm(item.title)||String(item.season)+":"+item.episode);
 return "movie:"+norm(item.title);
}
function seedHash(value){
 let hash=2166136261;
 for(const c of String(value))hash=Math.imul(hash^c.charCodeAt(0),16777619);
 return hash>>>0;
}
// Retain a contiguous run of already scheduled programmes where possible.
// Extend all channels in chronological order, avoiding overlap with any
// already scheduled matching programme, including a different file copy.
// If a channel has no conflict-free choice, keep it on air rather than stall.
function radioPlan(channel,pool,start,end,hash,keyFn,previous=[],now=start){
 const ranks=new Map((channel.rotation?.ids||[]).map((id,i)=>[id,i]));
 const order=pool.filter(x=>Number.isFinite(x.seconds)&&x.seconds>0).map(item=>({item,hash:hash(channel.id+":"+item.path)})).sort((a,b)=>channel.rotation?.order==="sequential"?((ranks.get(a.item.id)??Infinity)-(ranks.get(b.item.id)??Infinity)||String(a.item.series||a.item.title).localeCompare(String(b.item.series||b.item.title))||(a.item.season||0)-(b.item.season||0)||(a.item.episode||0)-(b.item.episode||0)||(a.item.year||0)-(b.item.year||0)||a.hash-b.hash):a.hash-b.hash||a.item.path.localeCompare(b.item.path)).map(x=>x.item);
 const total=order.reduce((n,x)=>n+Math.ceil(x.seconds),0);if(!total)return [];
 // A stable station-specific UTC phase for a new station. On subsequent
 // schedules preserve the current broadcast's original start through duration
 // corrections and inventory changes instead of rephasing by the new total.
 const anchor=Array.isArray(previous)?previous.find(row=>row.start<=now&&now<row.end):null;
 const anchorIndex=anchor?order.findIndex(item=>item.path===anchor.path&&item.mtime===anchor.mtime):-1;
 const phase=anchorIndex>=0?order.slice(0,anchorIndex).reduce((n,item)=>n+Math.ceil(item.seconds),0)+Math.floor(start)-anchor.start:Math.floor(start)+hash(channel.id);
 let offset=((phase%total)+total)%total,at=Math.floor(start),i=0;
 while(offset>=Math.ceil(order[i].seconds)){offset-=Math.ceil(order[i].seconds);i++;}
 at-=offset;const rows=[];
 while(at<end&&rows.length<60000){const item=order[i],finish=at+Math.ceil(item.seconds);rows.push({path:item.path,mtime:item.mtime,start:at,end:finish,key:keyFn(item),estimated:!!item.estimated});at=finish;i=(i+1)%order.length;}
 return rows;
}
function planSchedules(channels,pools,previous,start,end){
 const plans={},states=[],byProgramme=new Map();
 const indexEntry=(state,entry)=>{let list=byProgramme.get(entry.key);if(!list)byProgramme.set(entry.key,list=[]);list.push({state,entry});};
 for(const channel of channels){
  const pool=(pools.get(channel.id)||[]).filter(x=>Number.isFinite(x.seconds)&&x.seconds>0);
  if(!pool.length){plans[channel.id]=[];continue;}
  const byPath=new Map(pool.map(x=>[x.path,x]));
  const ranks=new Map((channel.rotation?.ids||[]).map((id,i)=>[id,i]));
  const order=pool.map(item=>({item,hash:seedHash(channel.id+":"+item.path)})).sort((a,b)=>channel.rotation?.order==="sequential"?((ranks.get(a.item.id)??Infinity)-(ranks.get(b.item.id)??Infinity)||String(a.item.series||a.item.title).localeCompare(String(b.item.series||b.item.title))||a.item.season-b.item.season||a.item.episode-b.item.episode||a.item.year-b.item.year||a.hash-b.hash):a.hash-b.hash||a.item.path.localeCompare(b.item.path)).map(x=>x.item);
  const orderIndex=new Map(order.map((item,i)=>[item.path,i]));
  const old=Array.isArray(previous?.[channel.id])?previous[channel.id]:[];
  const rows=[];
  for(const entry of old){
   if(entry.end<=start)continue;
   const item=byPath.get(entry.path);
   if(!item||item.mtime!==entry.mtime||entry.end-entry.start!==Math.ceil(item.seconds)||!Number.isFinite(entry.start)||!Number.isFinite(entry.end)||entry.end<=entry.start||(!rows.length&&entry.start>start)||(rows.length&&entry.start!==rows[rows.length-1].end))break;
   rows.push({...entry,key:programmeKey(item)});
  }
  plans[channel.id]=rows;
  const state={channel,order,orderIndex,rows,next:rows.length?rows[rows.length-1].end:start,seed:seedHash(channel.id)};
  states.push(state);for(const entry of rows)indexEntry(state,entry);
 }
 for(let guard=0;guard<60000;guard++){
  states.sort((a,b)=>a.next-b.next||a.seed-b.seed);
  const state=states[0];if(!state||state.next>=end)break;
  if(state.rows.length>=4096){states.shift();continue;}
  const {channel,order,rows,next}=state;
  const last=rows[rows.length-1],previousIndex=last?(state.orderIndex.get(last.path)??-1):-1;
  const offset=previousIndex>=0?(previousIndex+1)%order.length:seedHash(channel.id+":"+next)%order.length;
  let chosen=null,fallback=null;
  for(let i=0;i<Math.min(order.length,256);i++){
   const item=order[(offset+i)%order.length],key=programmeKey(item);
   if(!fallback)fallback=item;
   if(order.length>1&&last?.key===key&&i<order.length-1)continue;
   const finish=next+Math.ceil(item.seconds);
   const overlaps=channel.kind!=="radio"&&(byProgramme.get(key)||[]).some(({state:other,entry})=>other!==state&&entry.start<finish&&entry.end>next);
   if(!overlaps){chosen=item;break;}
  }
  chosen=chosen||fallback;
  const finish=next+Math.ceil(chosen.seconds);
  rows.push({path:chosen.path,mtime:chosen.mtime,start:next,end:finish,key:programmeKey(chosen),estimated:!!chosen.estimated});
  indexEntry(state,rows[rows.length-1]);state.next=finish;
 }
 return plans;
}
function scheduledPoint(plan,items,at){
 const time=Math.floor(at),entry=plan?.find(x=>x.start<=time&&time<x.end);
 if(!entry)return null;
 const item=items.find(x=>x.path===entry.path&&x.mtime===entry.mtime);
 if(!item)return null;
 return {...item,start:entry.start,end:entry.end,offset:time-entry.start,remaining:entry.end-time,estimated:entry.estimated};
}
function scheduledGuide(plan,items,start,end){
 const byPath=new Map(items.map(x=>[x.path,x]));
 return (plan||[]).filter(x=>x.end>start&&x.start<end).map(entry=>{
  const item=byPath.get(entry.path);if(!item)return null;
  return {title:item.title,start:entry.start,end:entry.end,desc:item.kind==="radio"?item.series||"Radio":item.kind==="tv"?item.series||"TV episode":"Movie",estimated:entry.estimated};
 }).filter(Boolean);
}
// Live WebM uses an unknown-length Segment and finite-length Clusters.
// Late subscribers receive the original initialization bytes plus the latest
// video-keyframe cluster and subsequent clusters, never an arbitrary byte cut.
const WEBM_LIMIT=4*1024*1024;
function ebmlVint(buf,at,id=false){
 if(at>=buf.length)return null;const first=buf[at];if(!first)throw Error("Invalid EBML integer");
 let n=1,mask=128;while(!(first&mask)){n++;mask>>=1;}if(id&&n>4)throw Error("Invalid EBML ID");
 if(at+n>buf.length)return null;let value=id?first:first&(mask-1),unknown=!id&&value===mask-1;
 for(let i=1;i<n;i++){value=value*256+buf[at+i];unknown=unknown&&buf[at+i]===255;}
 if(!unknown&&!Number.isSafeInteger(value))throw Error("Oversized EBML integer");
 return {n,value,unknown};
}
function ebmlElement(buf,at=0){const id=ebmlVint(buf,at,true);if(!id)return null;const size=ebmlVint(buf,at+id.n);if(!size)return null;const start=at+id.n+size.n;return {id:id.value,start,end:size.unknown?null:start+size.value};}
function clusterKeyframe(buf){
 const root=ebmlElement(buf);if(!root||root.id!==0x1f43b675)return false;
 for(let at=root.start;at<buf.length;){const e=ebmlElement(buf,at);if(!e||e.end===null||e.end>buf.length)return false;
  if(e.id===0xa3){const track=ebmlVint(buf,e.start);if(track&&track.value===1&&e.start+track.n+2<e.end)return !!(buf[e.start+track.n+2]&128);}
  at=e.end;
 }return false;
}
class LiveWebMJoiner{
 constructor(onCluster){this.onCluster=onCluster;this.pending=Buffer.alloc(0);this.init=[];this.initSize=0;this.header=null;this.inSegment=false;this.recent=[];this.recentSize=0;}
 push(chunk){
  if(this.pending.length+chunk.length>WEBM_LIMIT)throw Error("WebM element exceeds relay limit");
  this.pending=Buffer.concat([this.pending,chunk]);let at=0;
  while(at<this.pending.length){
   const x=ebmlElement(this.pending,at);if(!x)break;
   if(!this.inSegment&&x.id===0x18538067){this.addInit(this.pending.subarray(at,x.start));this.inSegment=true;at=x.start;continue;}
   if(x.end===null)throw Error("Unsupported unbounded WebM element");
   if(x.end-at>WEBM_LIMIT)throw Error("WebM element exceeds relay limit");
   if(x.end>this.pending.length)break;
   const bytes=Buffer.from(this.pending.subarray(at,x.end));at=x.end;
   if(x.id===0x1f43b675&&this.inSegment){
    if(!this.header){this.header=Buffer.concat(this.init);this.init=[];}
    if(clusterKeyframe(bytes)){this.recent=[];this.recentSize=0;}
    if(this.recent.length||clusterKeyframe(bytes)){this.recent.push(bytes);this.recentSize+=bytes.length;if(this.recentSize>WEBM_LIMIT){this.recent=[];this.recentSize=0;}}
    this.onCluster(bytes);
   }else if(!this.header)this.addInit(bytes);
   else this.onCluster(bytes);
  }
  this.pending=Buffer.from(this.pending.subarray(at));
 }
 addInit(bytes){this.initSize+=bytes.length;if(this.initSize>WEBM_LIMIT)throw Error("WebM initialization exceeds relay limit");this.init.push(Buffer.from(bytes));}
 snapshot(){return this.header&&this.recent.length?[this.header,...this.recent]:null;}
}
class VirtualTV{
 constructor({app,getSources,inSource}){
  this.app=app;this.getSources=getSources;this.inSource=inSource;
  this.base=path.join(app.getPath("userData"),"virtual-tv-v1");
  this.file=path.join(this.base,"channels.json");this.durationFile=path.join(this.base,"durations.json");
  this.presetMarker=path.join(this.base,"default-channels-v1.json");
  this.lineupMarker=path.join(this.base,"default-channels-v2.json");
  this.scheduleFile=path.join(this.base,"programme-schedules-v2.json");this.schedules={};
  this.channels=[];this.durations={};this.server=null;this.listening=null;this.clients=new Set();this.fastSessions=new Map();
  this.hardwareRadio=new Map();this.hardwareClient=null;this.statusPending=new Map();this.radioRevision=0;this.radioFingerprint="";this.radioMonitorTimer=null;this.radioMonitorBusy=false;
  this.radioReceiptFile=path.join(this.base,"radio-parent-imports-v1.json");this.radioReceipts=new Map();
  try{const st=fs.statSync(this.radioReceiptFile);if(st.size<16*1024*1024){const rows=JSON.parse(fs.readFileSync(this.radioReceiptFile,"utf8"));if(Array.isArray(rows))this.radioReceipts=new Map(rows.filter(x=>Array.isArray(x)&&typeof x[0]==="string"&&typeof x[1]==="string").slice(0,20000));}}catch(_){}
  this.musicSheets=new Map();this.radioProbeRetry=new Map();this.probeQueue=[];this.probeQueued=new Set();this.probeActive=0;this.closed=false;this.durationDirty=false;this.durationSaveTimer=null;
  try{const data=JSON.parse(fs.readFileSync(this.file,"utf8"));if(Array.isArray(data))this.channels=data.filter(c=>c&&/^[a-f0-9]{16}$/.test(c.id)&&typeof c.name==="string").slice(0,CHANNEL_LIMIT);}catch(_){}
  try{const data=JSON.parse(fs.readFileSync(this.durationFile,"utf8"));if(data&&typeof data==="object"&&!Array.isArray(data))this.durations=data;}catch(_){}
  try{const data=JSON.parse(fs.readFileSync(this.scheduleFile,"utf8"));if(data&&typeof data==="object"&&!Array.isArray(data))this.schedules=data;}catch(_){}
  // Initial installation adds these once. Deleted presets never reappear
  // automatically, but Restore default channels remains available.
  if(!fs.existsSync(this.lineupMarker)){
   try{
    const old=fs.existsSync(this.presetMarker);
    this.channels=this.channels.map(c=>{const p=PRESET_CHANNELS.find(p=>p.preset===c.preset);return p?{...c,...p}:c;});
    this.restorePresets(old?4:1);
    this.persist();
    fs.mkdirSync(this.base,{recursive:true,mode:0o700});
    fs.writeFileSync(this.lineupMarker,JSON.stringify({seeded:true,version:2}),{mode:0o600,flag:"wx"});
   }catch(_){/* Missing permissions must not prevent the main app starting. */}
  }
  const specialtyMarker=path.join(this.base,"specialty-lineup-v1.json");
  if(!fs.existsSync(specialtyMarker)){try{this.restorePresets(21);fs.mkdirSync(this.base,{recursive:true,mode:0o700});fs.writeFileSync(specialtyMarker,"{}",{mode:0o600,flag:"wx"});}catch(_){}}
  // One-time owner-directed retirement of the old Mafia presets; keep media folders and all other stations.
  const retiredMarker=path.join(this.base,"radio-mafia-retired-v1.json");
  if(!fs.existsSync(retiredMarker)){try{const retired=this.channels.filter(c=>c.kind==="radio"&&(c.network==="Mafia Definitive Edition"||c.network==="Mafia")&&["WLH 570","WBDS","Original Soundtrack"].includes(c.folderName||c.name));if(retired.length){fs.mkdirSync(this.base,{recursive:true,mode:0o700});const archive=path.join(this.base,"retired-mafia-stations.json");if(!fs.existsSync(archive))fs.writeFileSync(archive,JSON.stringify(retired,null,2),{mode:0o600,flag:"wx"});const ids=new Set(retired.map(c=>c.id));this.channels=this.channels.filter(c=>!ids.has(c.id));this.persist();}fs.mkdirSync(this.base,{recursive:true,mode:0o700});fs.writeFileSync(retiredMarker,"{}",{mode:0o600,flag:"wx"});}catch(_){}}
  const radioMarker=path.join(this.base,"radio-lineup-v1.json");
  if(!fs.existsSync(radioMarker)){try{this.restorePresets();this.restoreRadioPresets();fs.writeFileSync(radioMarker,"{}",{mode:0o600,flag:"wx"});}catch(_){}}
 }
 restoreRadioPresets(){
  const used=new Set(this.channels.map(c=>String(c.number)));let added=0;
  for(const [network,start,names] of RADIO_GROUPS)for(const [i,name] of names.entries()){
   if(this.channels.some(c=>c.kind==="radio"&&c.network===network&&c.folderName===name))continue;
   if(this.channels.length>=CHANNEL_LIMIT)break;
   let n=start+i;while(used.has(String(n)))n++;used.add(String(n));
   const c={id:randomBytes(8).toString("hex"),name,network,folderName:name,number:String(n),kind:"radio",era:"modern",filter:"",anchor:Math.floor(Date.now()/1000)};
   try{this.stationFolder(c,true);}catch(_){/* Folder can be created on first import if Videos is unavailable. */}
   this.channels.push(c);added++;
  }if(added)this.persist();return added;
 }
 restorePresets(minNumber=1){
  let added=0;const now=Math.floor(Date.now()/1000);
  for(const preset of PRESET_CHANNELS){
   if(Number(preset.number)<minNumber||this.channels.length>=CHANNEL_LIMIT||
    this.channels.some(c=>c.preset===preset.preset))continue;
   let number=Number(preset.number);
   if(this.channels.some(c=>String(c.number)===String(number))){if(number<21)continue;number=29;while(this.channels.some(c=>String(c.number)===String(number)))number++;}
   this.channels.push({...preset,number:String(number),id:randomBytes(8).toString("hex"),anchor:now});
   added++;
  }
  if(added)this.persist();
  return added;
 }
 queueDurationSave(){
  this.durationDirty=true;
  if(this.durationSaveTimer)return;
  this.durationSaveTimer=setTimeout(()=>{this.durationSaveTimer=null;try{this.flushDurations();}catch(_){if(!this.closed)this.queueDurationSave();}},5000);
  this.durationSaveTimer.unref?.();
 }
 flushDurations(){
  if(!this.durationDirty)return;
  fs.mkdirSync(this.base,{recursive:true,mode:0o700});
  const temp=this.durationFile+"."+process.pid+".tmp";fs.writeFileSync(temp,JSON.stringify(this.durations),{mode:0o600});fs.renameSync(temp,this.durationFile);this.durationDirty=false;
 }
 persist(){
  fs.mkdirSync(this.base,{recursive:true,mode:0o700});
  for(const [name,data] of [[this.file,this.channels],[this.durationFile,this.durations]]){
   const temp=name+"."+process.pid+".tmp";fs.writeFileSync(temp,JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(temp,name);
  }
 }
 codecEnv(executable){
  const bundled=path.join(this.app.getAppPath(),"bin")+path.sep;
  if(!executable.startsWith(bundled))return process.env;
  const lib=path.join(this.app.getAppPath(),"lib");
  return {...process.env,LD_LIBRARY_PATH:lib+path.delimiter+(process.env.LD_LIBRARY_PATH||"")};
 }
 executable(name){
  const bundled=path.join(this.app.getAppPath(),"bin",name);
  if(fs.existsSync(bundled))return bundled;
  for(const base of String(process.env.PATH||"").split(path.delimiter)){if(!path.isAbsolute(base))continue;const target=path.join(base,name);try{fs.accessSync(target,fs.constants.X_OK);return target;}catch(_){}}
  return "";
 }
 catalog(){
  let rows=[];try{const file=path.join(this.app.getPath("userData"),"viewer-catalog.json"),st=fs.statSync(file);if(st.size>64*1024*1024)return [];const key=st.mtimeMs+":"+st.size+":"+JSON.stringify(this.getSources().map(r=>r.path));if(this.catalogCache?.key===key&&Date.now()-this.catalogCache.at<15000)return this.catalogCache.rows;rows=JSON.parse(fs.readFileSync(file,"utf8"));this.catalogKey=key;}catch(_){return [];}
  if(!Array.isArray(rows))return [];
  const roots=this.getSources().map(r=>r.path),seen=new Set(),result=[];
  // Reuse verified paths briefly across catalogue publications, including metadata-only updates.
  const rootKey=JSON.stringify(roots),now=Date.now();
  const previous=this.pathChecks?.rootKey===rootKey?this.pathChecks.entries:new Map(),entries=new Map();
  for(const r of rows){
   if(!r||!["movie","tv"].includes(r.kind)||typeof r.nativePath!=="string"||seen.has(r.nativePath))continue;
   try{
    let check=previous.get(r.nativePath);
    if(!check||now-check.at>=60000){
     const actual=fs.realpathSync(r.nativePath),st=fs.statSync(actual);
     if(!st.isFile()||!roots.some(root=>this.inSource(root,actual)))continue;
     check={actual,mtime:Math.floor(st.mtimeMs),at:now};
    }
    entries.set(r.nativePath,check);const actual=check.actual;
    // Archive year folders are usable when historical-shorts metadata
    // has not yet provided a release year.
    const folderYear=Number(path.basename(path.dirname(actual)));
    const year=Number(r.year)||(Number.isInteger(folderYear)&&folderYear>=1900&&folderYear<=2099?folderYear:0);
    seen.add(r.nativePath);result.push({id:typeof r.id==="string"?r.id:"",path:actual,mtime:check.mtime,kind:r.kind,
     title:safeText(r.episodeTitle||r.title||path.basename(actual),200),
     series:safeText(r.series,160),season:Number(r.season)||0,episode:Number(r.episode)||0,year,
     genres:Array.isArray(r.genres)?r.genres.filter(x=>typeof x==="string").slice(0,12):[],description:safeText(r.description,1800),keywords:Array.isArray(r.keywords)?r.keywords.filter(x=>typeof x==="string").slice(0,20):[]});
   }catch(_){}

  }
  this.pathChecks={rootKey,entries};this.catalogCache={key:this.catalogKey,at:Date.now(),rows:result};return result;
 }
 async catalogAsync(){
  let rows=[],catalogKey="";try{const file=path.join(this.app.getPath("userData"),"viewer-catalog.json"),st=await fs.promises.stat(file);if(st.size>64*1024*1024)throw Error("Local media catalogue exceeds the current size limit");const key=st.mtimeMs+":"+st.size+":"+JSON.stringify(this.getSources().map(r=>r.path));if(this.catalogCache?.key===key&&Date.now()-this.catalogCache.at<300000)return this.catalogCache.rows;rows=JSON.parse(await fs.promises.readFile(file,"utf8"));catalogKey=key;}catch(error){if(error.code==="ENOENT")return [];throw Error("Local media catalogue unavailable: "+String(error.message||error).slice(0,160));}
  if(!Array.isArray(rows))return [];
  const roots=this.getSources().map(r=>r.path),seen=new Set(),result=[];
  // Reuse verified paths briefly across catalogue publications, including metadata-only updates.
  const rootKey=JSON.stringify(roots),now=Date.now();
  const previous=this.pathChecks?.rootKey===rootKey?this.pathChecks.entries:new Map(),entries=new Map();
  const candidates=rows.filter(r=>r&&["movie","tv"].includes(r.kind)&&typeof r.nativePath==="string"&&!seen.has(r.nativePath)&&seen.add(r.nativePath));seen.clear();
  for(let i=0;i<candidates.length;i+=48){await Promise.all(candidates.slice(i,i+48).map(async r=>{
   if(seen.has(r.nativePath))return;
   try{
    let check=previous.get(r.nativePath);
    if(!check||now-check.at>=300000){
     const actual=await fs.promises.realpath(r.nativePath),st=await fs.promises.stat(actual);
     if(!st.isFile()||!roots.some(root=>this.inSource(root,actual)))return;
     check={actual,mtime:Math.floor(st.mtimeMs),at:now};
    }
    entries.set(r.nativePath,check);const actual=check.actual;
    // Archive year folders are usable when historical-shorts metadata
    // has not yet provided a release year.
    const folderYear=Number(path.basename(path.dirname(actual)));
    const year=Number(r.year)||(Number.isInteger(folderYear)&&folderYear>=1900&&folderYear<=2099?folderYear:0);
    seen.add(r.nativePath);result.push({id:typeof r.id==="string"?r.id:"",path:actual,mtime:check.mtime,kind:r.kind,
     title:safeText(r.episodeTitle||r.title||path.basename(actual),200),
     series:safeText(r.series,160),season:Number(r.season)||0,episode:Number(r.episode)||0,year,
     genres:Array.isArray(r.genres)?r.genres.filter(x=>typeof x==="string").slice(0,12):[],description:safeText(r.description,1800),keywords:Array.isArray(r.keywords)?r.keywords.filter(x=>typeof x==="string").slice(0,20):[]});
   }catch(_){}
  }));}
  result.sort((a,b)=>a.path.localeCompare(b.path));
  this.pathChecks={rootKey,entries};this.catalogCache={key:catalogKey,at:Date.now(),rows:result};return result;
 }
 // Hardware adaptation of DK Media Plus radio_backend and V4L2 provider.
 hardwareStatus(){
  const devices=[];let capture="";
  try{for(const line of fs.readFileSync("/proc/asound/cards","utf8").split("\n")){const m=/^\s*(\d+)\s+/.exec(line);if(m&&/cx231xx|hauppauge|conexant hybrid/i.test(line)){capture="plughw:"+m[1]+",0";break;}}}catch(_){}
  const tools={v4l2:!!this.executable("v4l2-ctl"),alsa:!!this.executable("arecord"),rtl:!!this.executable("rtl_fm"),ffmpeg:!!this.executable("ffmpeg")};
  try{for(const name of fs.readdirSync("/dev").filter(n=>/^radio\d+$/.test(n)).slice(0,32)){
   const id="/dev/"+name;let accessible=false;try{fs.accessSync(id,fs.constants.R_OK|fs.constants.W_OK);accessible=true;}catch(_){}
   devices.push({id,name:"Native FM "+name,backend:"v4l2",bands:["FM"],ready:!!(accessible&&capture&&tools.v4l2&&tools.alsa&&tools.ffmpeg),capture});
  }}catch(_){}
  if(tools.rtl)devices.push({id:"rtl",name:"RTL-SDR (compatible receiver required)",backend:"rtl",bands:["AM","FM"],ready:tools.ffmpeg});
  return {devices,tools,note:"DVB television frontends are not AM/FM receivers. AM requires hardware supporting medium-wave reception."};
 }
 async hardwareGrant(value){
  const band=value?.band,hz=Number(value?.hz),device=this.hardwareStatus().devices.find(d=>d.id===value?.device);
  if(!device?.ready||!device.bands.includes(band)||!Number.isSafeInteger(hz)||(band==="FM"?(hz<87500000||hz>108000000):(hz<530000||hz>1710000)))throw Error("Choose an available receiver and a valid AM/FM frequency");
  const port=await this.ensureServer(),id=randomBytes(24).toString("hex");
  if(this.hardwareRadio.size>=32)this.hardwareRadio.delete(this.hardwareRadio.keys().next().value);
  const label=band==="FM"?(hz/1000000).toFixed(1)+" FM":String(hz/1000)+" AM";
  this.hardwareRadio.set(id,{device:device.id,band,hz,label});
  return {url:"http://127.0.0.1:"+port+"/hardware-radio/"+id,label,programme:{kind:"radio",audioOnly:true,hardware:true,channel:label,network:"AM/FM Radio",title:"Live antenna reception",start:0,end:0}};
 }
 async serveHardware(req,res,id){
  const cfg=this.hardwareRadio.get(id);if(!cfg)return res.writeHead(404).end();
  if(req.method==="HEAD")return res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store"}).end();
  const device=this.hardwareStatus().devices.find(d=>d.id===cfg.device&&d.ready);
  if(!device)return res.writeHead(503).end("Radio receiver unavailable");
  this.hardwareClient?.stop();
  let capture=null,encoder=null,timer=null,closed=false;
  const stop=()=>{if(closed)return;closed=true;clearTimeout(timer);capture?.kill("SIGTERM");encoder?.kill("SIGTERM");if(this.hardwareClient?.stop===stop)this.hardwareClient=null;if(!res.writableEnded)res.end();};
  const fail=reason=>{console.error("[DK Radio]",String(reason).slice(0,220));if(!res.headersSent&&!res.destroyed)res.writeHead(503);stop();};
  this.hardwareClient={stop};res.once("close",stop);
  try{
   let executable,args,channels;
   if(device.backend==="v4l2"){
    await new Promise((resolve,reject)=>execFile(this.executable("v4l2-ctl"),["--device="+device.id,"--set-freq="+String(cfg.hz/1000000)],{timeout:5000,maxBuffer:32768},e=>e?reject(e):resolve()));
    executable=this.executable("arecord");args=["-q","-D",device.capture,"-t","raw","-f","S16_LE","-r","48000","-c","2"];channels="2";
   }else{
    executable=this.executable("rtl_fm");args=["-f",String(cfg.hz),"-M",cfg.band==="FM"?"wbfm":"am","-s",cfg.band==="FM"?"200000":"12000","-r","48000"];channels="1";
   }
   if(closed||res.destroyed)return stop();
   const ffmpeg=this.executable("ffmpeg");if(!ffmpeg||!executable)throw Error("Receiver tools unavailable");
   capture=spawn(executable,args,{shell:false,stdio:["ignore","pipe","pipe"],env:this.codecEnv(executable)});
   encoder=spawn(ffmpeg,["-nostdin","-hide_banner","-loglevel","error","-f","s16le","-ar","48000","-ac",channels,"-i","pipe:0","-f","lavfi","-i","color=c=0x17243b:s=640x360:r=25","-map","1:v:0","-map","0:a:0","-c:v","mpeg2video","-threads","2","-g","25","-q:v","8","-c:a","mp2","-ar","48000","-ac","2","-b:a","192k","-shortest","-f","mpegts","pipe:1"],{shell:false,stdio:["pipe","pipe","pipe"],env:this.codecEnv(ffmpeg)});
   let diagnostic="";for(const proc of [capture,encoder]){proc.on("error",e=>fail(e.message));proc.stderr.on("data",c=>{diagnostic=(diagnostic+c).slice(-2048);});proc.on("close",()=>{if(!closed)fail(diagnostic||"Radio receiver disconnected");});}
   encoder.stdin.on("error",e=>{if(!closed)fail(e.message);});capture.stdout.pipe(encoder.stdin);
   timer=setTimeout(()=>fail("Receiver produced no audio"),12000);
   encoder.stdout.once("data",chunk=>{if(closed)return;clearTimeout(timer);res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store"});res.write(chunk);encoder.stdout.pipe(res);});
  }catch(e){fail(e.message||e);}
 }
 radioArtwork(channel){
  if(!channel||channel.kind!=="radio"||!/^[a-f0-9]{16}$/.test(channel.id))return "";
  try{
   const file=path.join(this.base,"radio-art",channel.id+".png"),st=fs.lstatSync(file);
   if(st.isFile()&&!st.isSymbolicLink()&&st.size<=290000&&st.size>8){
    const bytes=fs.readFileSync(file);if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return "data:image/png;base64,"+bytes.toString("base64");
   }
  }catch(_){}
  // Original typographic station marks, not third-party game artwork.
  const colors=["#315574","#735346","#42654c","#77547d","#82504e","#3c6e74","#746238","#435381"];
  const hash=seedHash(channel.network+":"+channel.folderName),color=colors[hash%colors.length];
  const words=String(channel.name).split(/\s+/),lines=[""];for(const word of words){
   if(lines.at(-1).length+word.length>19&&lines.at(-1)&&lines.length<3)lines.push(word);
   else lines[lines.length-1]+=(lines.at(-1)?" ":"")+word;
  }
  const initials=words.map(w=>w[0]).join("").slice(0,4).toUpperCase();
  const text=lines.map((line,i)=>'<text x="160" y="'+(142+i*25)+'" font-size="23" font-weight="700" text-anchor="middle" textLength="'+Math.min(280,Math.max(24,line.length*13))+'" lengthAdjust="spacingAndGlyphs">'+escapeXML(line)+'</text>').join("");
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" rx="18" fill="'+color+'"/><rect x="8" y="8" width="304" height="224" rx="12" fill="none" stroke="#fff" stroke-opacity=".5"/><g fill="#fff" font-family="sans-serif"><path d="M35 52h250 M35 70h250 M35 88h250" stroke="#fff" stroke-opacity=".25" stroke-width="2"/><text x="160" y="88" text-anchor="middle" font-size="55" font-weight="800">'+escapeXML(initials)+'</text>'+text+'<text x="160" y="225" text-anchor="middle" font-size="13">'+escapeXML(channel.network)+'</text></g></svg>';
  return "data:image/svg+xml;base64,"+Buffer.from(svg).toString("base64");
 }
 saveRadioArtwork(id,bytes){
  const c=this.channels.find(x=>x.id===id&&x.kind==="radio");if(!c)throw Error("Unknown radio station");
  const dir=path.join(this.base,"radio-art");fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if(fs.lstatSync(dir).isSymbolicLink())throw Error("Invalid artwork directory");
  const file=path.join(dir,id+".png");
  if(bytes===null){try{fs.unlinkSync(file);}catch(e){if(e.code!=="ENOENT")throw e;}}
  else{if(!Buffer.isBuffer(bytes)||bytes.length>290000||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error("Invalid station artwork");
   const temp=file+"."+randomBytes(8).toString("hex")+".tmp";try{fs.writeFileSync(temp,bytes,{mode:0o600,flag:"wx"});fs.renameSync(temp,file);}finally{try{fs.unlinkSync(temp);}catch(_){}}
  }
  c.artworkRevision=randomBytes(8).toString("hex");this.persist();this.radioRevision++;return true;
 }
 stationFolder(channel,create=false){
  const videos=fs.realpathSync(this.app.getPath("videos"));
  let current=videos;for(const segment of ["Stations",stationComponent(channel.network),stationComponent(channel.folderName)]){
   const next=path.join(current,segment);if(create){try{fs.mkdirSync(next,{mode:0o700});}catch(e){if(e.code!=="EEXIST")throw e;}}
   const st=fs.lstatSync(next);if(!st.isDirectory()||st.isSymbolicLink())throw Error("Station folder must be a real directory");current=next;
  }return current;
 }
 startRadioMonitor(){
  if(this.radioMonitorTimer||this.closed)return;
  const scan=()=>void this.scanRadioFolders().catch(()=>{});
  this.radioMonitorTimer=setInterval(scan,10000);this.radioMonitorTimer.unref?.();scan();
 }
 async scanRadioFolders(){
  if(this.closed||this.radioMonitorBusy)return this.radioRevision;
  this.radioMonitorBusy=true;
  try{
   const groups=new Map();for(const c of this.channels)if(c.kind==="radio"){if(!groups.has(c.network))groups.set(c.network,[]);groups.get(c.network).push(c);}
   let receiptsChanged=false;
   for(const [network,channels] of groups){
    if(this.closed)break;
    try{
     // Resolve only the existing Videos/Stations/network directories, not arbitrary paths.
     let folder=await fs.promises.realpath(this.app.getPath("videos"));
     for(const part of ["Stations",stationComponent(network)]){folder=path.join(folder,part);const st=await fs.promises.lstat(folder);if(!st.isDirectory()||st.isSymbolicLink())throw Error("Invalid radio folder");}
     const dir=await fs.promises.opendir(folder),pending=[],fingerprints=new Map();let scanned=0;
     for await(const entry of dir){
      if(this.closed||++scanned>10000)break;
      if(!entry.isFile()||entry.name.startsWith(".")||!STATION_MEDIA.test(entry.name)||!matchRadioStation(entry.name,channels,network))continue;
      const file=path.join(folder,entry.name),st=await fs.promises.lstat(file).catch(()=>null);
      if(!st||!readyRadioFile(entry.name,st))continue;
      const signature=[st.dev,st.ino,st.size,st.mtimeMs].join(":");
      if(this.radioReceipts.get(file)===signature)continue;
      if(pending.length<100){pending.push(file);fingerprints.set(entry.name,{file,signature});}
     }
     if(pending.length&&!this.closed){
      const result=await this.bulkImportRadio(network,pending);
      for(const item of [...result.imported,...result.existing]){
       const receipt=fingerprints.get(item.name);if(!receipt)continue;
       if(this.radioReceipts.size>=20000&&!this.radioReceipts.has(receipt.file))continue;
       this.radioReceipts.set(receipt.file,receipt.signature);receiptsChanged=true;
      }
     }
    }catch(_){/* A missing or unreadable radio root must not interrupt the player. */}
   }
   if(receiptsChanged){try{
    fs.mkdirSync(this.base,{recursive:true,mode:0o700});const temp=this.radioReceiptFile+"."+process.pid+".tmp";
    fs.writeFileSync(temp,JSON.stringify([...this.radioReceipts]),{mode:0o600});fs.renameSync(temp,this.radioReceiptFile);
   }catch(_){}}
   // Fingerprint eligible files, including in-place modifications and deletions.
   // No movie catalogue or EPG rebuilding happens unless the renderer requests it.
   const fingerprint=JSON.stringify(this.channels.filter(c=>c.kind==="radio").map(c=>[c.id,this.stationItems(c).map(x=>[x.path,x.mtime,x.size,this.durations[x.path]?.seconds||0]).sort((a,b)=>a[0].localeCompare(b[0]))]));
   if(fingerprint!==this.radioFingerprint){this.radioFingerprint=fingerprint;this.radioRevision++;}
   return this.radioRevision;
  }finally{this.radioMonitorBusy=false;}
 }
 async bulkImportRadio(network,roots){
  const candidates=this.channels.filter(c=>c.kind==="radio"&&c.network===network);
  if(!candidates.length)throw Error("Choose an existing radio network");
  const result={imported:[],existing:[],unmatched:[],skipped:[],limited:false};
  const visited=new Set(),files=[],pending=(Array.isArray(roots)?roots:[]).filter(p=>typeof p==="string"&&path.isAbsolute(p)).slice(0,100);
  let scanned=0;
  while(pending.length){
   if(++scanned>20000||files.length>=5000){result.limited=true;break;}
   const entry=pending.pop();
   try{
    const st=await fs.promises.lstat(entry);
    if(st.isSymbolicLink())continue;
    const real=await fs.promises.realpath(entry);if(visited.has(real))continue;visited.add(real);
    if(st.isDirectory()){
     if(path.basename(entry).startsWith("."))continue;
     const dir=await fs.promises.opendir(real);
     try{for await(const child of dir){if(pending.length>=20000){result.limited=true;break;}if(!child.isSymbolicLink()&&!child.name.startsWith("."))pending.push(path.join(real,child.name));}}catch(e){if(e.code!=="ERR_DIR_CLOSED")throw e;}
    }else if(st.isFile()&&STATION_MEDIA.test(real))files.push({file:real,st});
   }catch(e){result.skipped.push({name:path.basename(entry),reason:e.code||"Unreadable"});}
  }
  for(const {file,st} of files){
   const name=path.basename(file),channel=matchRadioStation(name,candidates,network);
   if(!channel){result.unmatched.push({name});continue;}
   // Do not import an in-progress recording, including files actively written by FFmpeg.
   if(!readyRadioFile(name,st)){result.skipped.push({name,reason:"Empty or recently modified; try again after recording completes"});continue;}
   let temp="";
   try{
    const folder=this.stationFolder(channel,true),dest=path.join(folder,name);
    if(file===dest){result.existing.push({name,station:channel.name});continue;}
    try{await fs.promises.lstat(dest);result.existing.push({name,station:channel.name});continue;}catch(e){if(e.code!=="ENOENT")throw e;}
    temp=path.join(folder,".import-"+randomBytes(12).toString("hex"));
    await fs.promises.copyFile(file,temp,fs.constants.COPYFILE_EXCL);
    const after=await fs.promises.lstat(file);
    if(!after.isFile()||after.isSymbolicLink()||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ino!==st.ino||after.dev!==st.dev)throw Error("Source changed during copy");
    // Preserve source timestamps so the completed copy is immediately eligible.
    await fs.promises.utimes(temp,st.atime,st.mtime);
    // Publish only complete copies, atomically and without overwriting existing files.
    await fs.promises.link(temp,dest);
    result.imported.push({name,station:channel.name});
   }catch(e){if(e.code==="EEXIST")result.existing.push({name,station:channel.name});else result.skipped.push({name,reason:e.code||e.message||"Import failed"});}
   finally{if(temp)await fs.promises.unlink(temp).catch(()=>{});}
  }
  return result;
 }
 stationItems(channel){
  try{const folder=this.stationFolder(channel),items=[];for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
   if(!entry.isFile()||!STATION_MEDIA.test(entry.name))continue;
   const file=path.join(folder,entry.name),st=fs.lstatSync(file);if(!readyRadioFile(entry.name,st)||this.failedMedia?.has(file))continue;
   items.push({path:file,mtime:Math.floor(st.mtimeMs),size:st.size,kind:"radio",title:path.parse(entry.name).name,series:channel.name,genres:[],audioOnly:STATION_AUDIO.test(entry.name)});
  }return items;}catch(_){return [];}
 }
 chosen(channel,catalog){
  if(channel.kind==="radio")return this.stationItems(channel);
  const search=String(channel.filter||"").toLowerCase();
  const cutoff=!channel.preset&&channel.era==="classic"?1980:0;
  const selected=catalog.filter(item=>(channel.kind==="mixed"||item.kind===channel.kind)
    &&(!cutoff||item.year>0&&item.year<cutoff)&&presetMatches(channel,item)
    &&(!search||[item.title,item.series].join(" ").toLowerCase().includes(search)));
  const rotation=channel.rotation||{},manual=new Set(rotation.ids||[]),excluded=new Set(rotation.excluded||[]);
  const eligible=selected.filter(item=>!excluded.has(item.id));
  let automatic=eligible;
  if(channel.preset==="holiday"){
   const season=seasonHoliday(Date.now()/1000);
   const seasonal=eligible.filter(item=>holidays(item).includes(season));
   if(seasonal.length)automatic=seasonal;
  }
  const additions=catalog.filter(item=>manual.has(item.id)&&!excluded.has(item.id));
  if(rotation.mode==="manual")return additions;
  if(rotation.mode==="hybrid")return [...new Map([...automatic,...additions].map(item=>[item.path,item])).values()];
  return automatic;
 }
 duration(item){
  const existing=this.durations[item.path];
  const valid=existing&&existing.mtime===item.mtime&&existing.seconds>0;
  const needsMusic=item.kind==="radio"&&(!valid||!Object.hasOwn(existing,"music")||!Object.hasOwn(existing,"musicChapters"));
  if(valid&&!needsMusic)return {seconds:existing.seconds,estimated:false};
  // Never spawnSync from Electron's main process: repeated 1200ms probes
  // made live tuning and EPG refresh block for many seconds.
  if(!this.closed&&!this.probeQueued.has(item.path)&&this.probeQueue.length<128&&(!needsMusic||(this.radioProbeRetry.get(item.path)||0)<=Date.now())){
   this.probeQueued.add(item.path);this.probeQueue.push(item);this.pumpProbes();
  }
  return valid?{seconds:existing.seconds,estimated:false}:{seconds:item.kind==="movie"?7200:1800,estimated:true};
 }
 pumpProbes(){
  while(!this.closed&&this.probeActive<2&&this.probeQueue.length){
   const item=this.probeQueue.shift(),probe=this.executable("ffprobe");
   if(!probe){this.probeQueued.delete(item.path);return;}
   this.probeActive++;
   const radio=item.kind==="radio",args=radio?["-v","error","-show_entries","format=duration:format_tags=title,artist,album,date,year:chapter=start_time,end_time:chapter_tags=title,artist,performer,album,date,year","-of","json","--",item.path]:["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1","--",item.path];
   execFile(probe,args,
    {encoding:"utf8",timeout:5500,maxBuffer:radio?512*1024:32768,env:this.codecEnv(probe)},(error,stdout)=>{
      if(!this.closed&&!error){
       let format=null,chapterRows=[];try{if(radio){const info=JSON.parse(stdout||"{}");format=info.format;chapterRows=musicChapters(info.chapters);}}catch(_){}
       const seconds=Math.ceil(Number(radio?format?.duration:String(stdout||"").trim()));
       if(Number.isSafeInteger(seconds)&&seconds>=5&&seconds<=24*3600&&(radio||this.durations[item.path]?.mtime!==item.mtime)){
        this.durations[item.path]={mtime:item.mtime,seconds,...(radio?{music:musicTags(format?.tags,seconds),musicChapters:chapterRows}:{})};
        this.queueDurationSave();
       }
      }
      if(radio){const d=this.durations[item.path];if(!d||d.mtime!==item.mtime||(!Object.hasOwn(d,"music")||!Object.hasOwn(d,"musicChapters"))){this.radioProbeRetry.set(item.path,Date.now()+60000);while(this.radioProbeRetry.size>4096)this.radioProbeRetry.delete(this.radioProbeRetry.keys().next().value);}else this.radioProbeRetry.delete(item.path);}
      this.probeQueued.delete(item.path);this.probeActive--;this.pumpProbes();
    });
  }
 }
 items(channel,catalog){
  return this.chosen(channel,catalog).map(item=>({...item,...this.duration(item)}));
 }
 tuneSchedule(catalog,now,scope,channel){
  // Reuse a valid published schedule for the selected station; fall back to
  // the full coordinated planner when the guide has not prepared that slot.
  const cached=this.tuneCache;
  if(cached&&cached.scope===scope&&cached.catalog===catalog&&cached.channel===channel.id&&Date.now()-cached.at<3000&&scheduledPoint(cached.result.plans[channel.id],cached.result.pools.get(channel.id)||[],now))return cached.result;
  const old=this.schedules[channel.id]||[],entry=old.find(x=>x.start<=now&&x.end>now);
  let result=null;
  if(entry){
   const items=this.items(channel,catalog).filter(x=>!this.failedMedia?.has(x.path));
   const point=scheduledPoint(old,items,now);
   if(point&&point.mtime===entry.mtime&&Math.ceil(point.seconds)===entry.end-entry.start)result={pools:new Map([[channel.id,items]]),plans:{[channel.id]:old}};
  }
  if(!result)result=this.schedule(catalog,now,scope);
  this.tuneCache={scope,catalog,channel:channel.id,at:Date.now(),result};return result;
 }
 schedule(catalog,now,scope="all"){
  const nowMs=Date.now();
  if(this.failedMedia){for(const [file,until] of this.failedMedia)if(until<=nowMs)this.failedMedia.delete(file);catalog=catalog.filter(item=>!this.failedMedia.has(item.path));}
  const channels=this.channels.filter(c=>scope==="all"||(scope==="radio")===(c.kind==="radio"));
  const pools=new Map();for(const c of channels){try{pools.set(c.id,this.items(c,catalog));}catch(error){console.error("[DK Live TV] Station unavailable:",c.id,error?.message);pools.set(c.id,[]);}}
  // Keep enough history for the guide, plus a stable future schedule.
  const start=Math.floor(now/3600)*3600-2*3600,end=Math.floor(now/3600)*3600+26*3600;
  const plans=planSchedules(channels.filter(c=>c.kind!=="radio"),pools,this.schedules,start,end);
  for(const c of channels.filter(c=>c.kind==="radio"))plans[c.id]=radioPlan(c,pools.get(c.id)||[],start,end,seedHash,programmeKey,this.schedules[c.id]||[],now);
  const next=Object.fromEntries(this.channels.map(c=>[c.id,plans[c.id]??this.schedules[c.id]??[]]));
  const before=JSON.stringify(this.schedules),after=JSON.stringify(next);
  this.schedules=next;
  if(before!==after){
   try{fs.mkdirSync(this.base,{recursive:true,mode:0o700});const temp=this.scheduleFile+"."+process.pid+".tmp";fs.writeFileSync(temp,after,{mode:0o600});fs.renameSync(temp,this.scheduleFile);}catch(_){}
  }
  return {pools,plans};
 }
 async ensureServer(){
  if(this.server?.listening)return this.server.address().port;
  if(this.listening)return this.listening;
  this.listening=new Promise((resolve,reject)=>{
   const server=http.createServer((req,res)=>{void this.serve(req,res).catch(error=>{console.error("[DK Live TV] Request failed:",error?.message);if(!res.headersSent)res.writeHead(503);if(!res.writableEnded)res.end();});});
   server.once("error",reject);
   server.listen(0,"127.0.0.1",()=>{this.server=server;server.unref();resolve(server.address().port);});
  }).finally(()=>{this.listening=null;});
  return this.listening;
 }
 musicAtPoint(point,offset){
  if(!point||point.kind!=="radio"||point.estimated)return null;
  const file=point.path+".musicid.json";let tracks=[];
  try{
   const st=fs.lstatSync(file);
   if(st.isFile()&&!st.isSymbolicLink()&&st.size<=512*1024){
    const old=this.musicSheets.get(file);
    if(old&&old.mtime===st.mtimeMs&&old.size===st.size)tracks=old.tracks;
    else {tracks=musicTrackSheet(JSON.parse(fs.readFileSync(file,"utf8")));this.musicSheets.set(file,{mtime:st.mtimeMs,size:st.size,tracks});while(this.musicSheets.size>512)this.musicSheets.delete(this.musicSheets.keys().next().value);}
   }
  }catch(_){}
  const d=this.durations[point.path],tags=d?.mtime===point.mtime?d.music:null;
  return musicAt(tracks.length?tracks:(d?.mtime===point.mtime&&Array.isArray(d.musicChapters)?d.musicChapters:[]),tags,offset,point.end-point.start);
 }
 programme(channel,point){return point?{channel:channel.name,network:channel.network||"",number:String(channel.number),audioOnly:!!point.audioOnly,title:point.title,kind:point.kind,series:point.series||"",year:point.year||0,season:point.season||0,episode:point.episode||0,id:point.id||"",start:point.start,end:point.end,estimated:!!point.estimated,...(point.kind==="radio"?{music:this.musicAtPoint(point,point.offset)}:{})}:null;}
 currentProgramme(token){const session=[...this.fastSessions.values()].find(s=>[...s.subscribers.values()].some(x=>x.token===token));const clients=[...this.clients].filter(c=>c.token===(session?.producerToken||token)&&!c.stopped&&c.programme);const c=clients.at(-1);return c?{...c.programme,...(c.radioPoint?{music:this.musicAtPoint(c.radioPoint,Math.max(0,c.radioPoint.offset+(Date.now()-c.radioStarted)/1000))}:{}),completed:c.completed||null}:null;}
 async tuningRow(channel){
  const scope=channel.kind==="radio"?"radio":"tv",port=await this.ensureServer(),now=Math.floor(Date.now()/1000);
  const catalog=scope==="radio"?[]:await this.catalogAsync(),{pools,plans}=this.tuneSchedule(catalog,now,scope,channel),items=pools.get(channel.id)||[];
  const point=scheduledPoint(plans[channel.id],items,now);
  return {id:channel.id,url:"http://127.0.0.1:"+port+"/channel/"+channel.id,count:items.length,offAir:!point,radio:scope==="radio",programme:this.programme(channel,point)};
 }
 // One bounded producer per My TV channel; keep it alive briefly during
 // preview-to-player navigation. Slow or abandoned readers cannot stall it.
 serveSharedWebM(req,res,channel){
  let s=this.fastSessions.get(channel.id);
  if(!s){
   if(this.clients.size>=CLIENT_LIMIT||this.fastSessions.size>=CLIENT_LIMIT){
    const idle=[...this.fastSessions.values()].find(x=>!x.subscribers.size);if(idle)idle.finish(true);
   }
   if(this.clients.size>=CLIENT_LIMIT||this.fastSessions.size>=CLIENT_LIMIT)return res.writeHead(503).end("My TV tuner busy");
   const owner=this,producerToken=randomBytes(24).toString("hex"),sink=new EventEmitter();
   s={producerToken,subscribers:new Map(),timer:null,ended:false,sink,joiner:null};
   this.fastSessions.set(channel.id,s);
   const send=(r,bytes)=>{if(r.destroyed||r.writableEnded)return false;if((r.writableLength||0)+bytes.length>WEBM_LIMIT){r.destroy();return false;}r.write(bytes);return true;};
   const start=(r,sub)=>{const snapshot=s.joiner.snapshot();if(!snapshot)return false;if(!r.headersSent)r.writeHead(200,{"Content-Type":"video/webm","Cache-Control":"no-store","Access-Control-Allow-Origin":"null"});for(const bytes of snapshot)if(!send(r,bytes))return false;sub.started=true;return true;};
   s.start=start;
   s.finish=(abort=false)=>{
    if(s.ended)return;s.ended=true;clearTimeout(s.timer);
    if(owner.fastSessions.get(channel.id)===s)owner.fastSessions.delete(channel.id);
    for(const [r,sub] of s.subscribers){if(r.destroyed||r.writableEnded)continue;if(!sub.started){if(!r.headersSent)r.writeHead(503);r.end();}else if(abort)r.destroy();else r.end();}
    s.subscribers.clear();sink.destroyed=true;sink.writableEnded=true;sink.emit("close");
   };
   s.joiner=new LiveWebMJoiner(bytes=>{for(const [r,sub] of s.subscribers){if(sub.started)send(r,bytes);else start(r,sub);}});
   Object.assign(sink,{headersSent:false,destroyed:false,writableEnded:false,writeHead(code){this.headersSent=true;if(code!==200)s.finish(true);return this;},write(bytes){if(!s.ended)try{s.joiner.push(bytes);}catch(_){s.finish(true);}return true;},end(){s.finish(false);return this;},destroy(){s.finish(true);return this;}});
   // Only this internal call can bypass the relay. HTTP callers cannot select
   // a producer token or start a competing encoder via a query parameter.
   void this.serve({method:"GET",url:req.url,headers:{"x-dk-virtual-token":producerToken}},sink,true).catch(()=>s.finish(true));
  }
  clearTimeout(s.timer);
  const token=/^[a-f0-9]{48}$/.test(String(req.headers["x-dk-virtual-token"]||""))?req.headers["x-dk-virtual-token"]:"";
  const sub={token,started:false};s.subscribers.set(res,sub);
  res.once("close",()=>{s.subscribers.delete(res);if(!s.ended&&!s.subscribers.size){clearTimeout(s.timer);s.timer=setTimeout(()=>s.finish(true),15000);s.timer.unref?.();}});
  s.start(res,sub);
 }
 async status(scope="all"){
  scope=["radio","tv"].includes(scope)?scope:"all";if(!this.statusPending)this.statusPending=new Map();
  if(this.statusPending.has(scope))return this.statusPending.get(scope);
  const pending=this.buildStatus(scope).finally(()=>this.statusPending.delete(scope));this.statusPending.set(scope,pending);return pending;
 }
 async buildStatus(scope){
  const port=await this.ensureServer(),catalog=scope==="radio"?[]:await this.catalogAsync(),now=Math.floor(Date.now()/1000);

  const channels=this.channels.filter(c=>scope==="all"||(scope==="radio")===(c.kind==="radio"));
  const rows=[],programs=[],{pools,plans}=this.schedule(catalog,now,scope);
  for(const c of channels){
   const items=pools.get(c.id)||[],current=scheduledPoint(plans[c.id],items,now);
   rows.push({kind:"virtual",id:c.id,name:c.name,number:String(c.number),url:"http://127.0.0.1:"+port+"/channel/"+c.id,
     guideId:"dk-virtual-"+c.id,categories:[c.kind==="radio"?"radio":c.preset==="all"?"movies":c.preset|| (c.kind==="movie"?"movies":"entertainment")],era:c.era,count:items.length,offAir:!items.length,network:c.network||"",radio:c.kind==="radio",artworkRevision:c.artworkRevision||"",
     estimated:items.some(x=>x.estimated),current:current?.title||"",programme:this.programme(c,current)});
   programs.push(["dk-virtual-"+c.id,scheduledGuide(plans[c.id],items,now-3600,now+24*3600)]);
  }

  return {rows,programs,channels:channels.map(c=>({...c})),scope,catalogCount:catalog.length,port,radioRevision:this.radioRevision,
   m3u:"http://127.0.0.1:"+port+"/channels.m3u",xmltv:"http://127.0.0.1:"+port+"/guide.xml",
   note:"Commercial-free My TV. Original recordings are preserved."};
 }
 async tvLineup(){
  // Channel identity comes from the saved lineup, never from the media index.
  const port=await this.ensureServer(),channels=this.channels.filter(c=>c.kind!=="radio");
  const rows=channels.map(c=>({kind:"virtual",id:c.id,name:c.name,number:String(c.number),url:"http://127.0.0.1:"+port+"/channel/"+c.id,guideId:"dk-virtual-"+c.id,categories:[c.preset==="all"?"movies":c.preset||(c.kind==="movie"?"movies":"entertainment")],era:c.era,count:null,guidePending:true,offAir:false,radio:false,network:c.network||""}));
  return {rows,programs:[],channels:channels.map(c=>({...c})),scope:"tv",guidePending:true};
 }
 async handle(action,value){
  if(action==="tv-lineup")return this.tvLineup();
  if(action==="status")return this.status(value);
  if(action==="radio-folder-revision")return this.radioRevision;
  if(action==="restore-radio-presets"){this.restoreRadioPresets();return this.status("radio");}
  if(action==="restore-tv-presets"){this.restorePresets();return this.status("tv");}
  if(action==="restore-presets"){this.restorePresets();this.restoreRadioPresets();return this.status();}
  if(action==="rotation-search"){
   const channel=this.channels.find(c=>c.id===String(value?.id)&&c.kind!=="radio");if(!channel)throw Error("Unknown TV channel");
   const q=safeText(value?.query,180).toLowerCase(),kind=value?.kind,offset=Math.max(0,Math.min(1000000,Math.floor(Number(value?.offset)||0)));
   const rotation=channel.rotation||{mode:"hybrid",order:"shuffle",ids:[],excluded:[]},ids=new Set(rotation.ids||[]),excluded=new Set(rotation.excluded||[]);
   const selectedIds=new Set(Array.isArray(value?.selectedIds)?value.selectedIds:[]);
   const catalogue=this.catalog(),matches=catalogue.filter(item=>item.id&&(!kind||kind===item.kind)&&(!q||[item.title,item.series,item.year].join(" ").toLowerCase().includes(q))&&(!value?.selected||selectedIds.has(item.id)));
   const rows=matches.slice(offset,offset+80).map(item=>({id:item.id,title:item.title,series:item.series,year:item.year,season:item.season,episode:item.episode,kind:item.kind,included:ids.has(item.id),excluded:excluded.has(item.id)}));
   return {rows,total:matches.length,rotation};
  }
  if(action==="rotation-add"){
   const c=this.channels.find(c=>c.id===String(value?.id)&&c.kind!=="radio");if(!c)throw Error("Unknown TV channel");
   const requested=new Set(Array.isArray(value?.ids)?value.ids:[]),matched=this.catalog().filter(item=>requested.has(item.id));
   if(!matched.length)throw Error("No selected videos are currently indexed");
   const previous=c.rotation||{mode:"hybrid",order:"shuffle",ids:[],excluded:[]},added=new Set(matched.map(item=>item.id));
   c.rotation={...previous,mode:previous.mode==="automatic"?"hybrid":previous.mode,ids:[...new Set([...(previous.ids||[]),...added])],excluded:(previous.excluded||[]).filter(id=>!added.has(id))};
   this.persist();return {added:added.size};
  }
  if(action==="rotation-save"){
   const c=this.channels.find(c=>c.id===String(value?.id)&&c.kind!=="radio");if(!c)throw Error("Unknown TV channel");
   const mode=value?.mode,order=value?.order;
   if(!["automatic","manual","hybrid"].includes(mode)||!["shuffle","sequential"].includes(order))throw Error("Invalid rotation");
   const valid=new Set(this.catalog().map(item=>item.id).filter(Boolean));
   // Preserve assignments to temporarily disconnected library files.
   for(const id of [...(c.rotation?.ids||[]),...(c.rotation?.excluded||[])])valid.add(id);
   const clean=values=>[...new Set((Array.isArray(values)?values:[]).filter(id=>typeof id==="string"&&valid.has(id)))];
   const excluded=clean(value.excluded),blocked=new Set(excluded),ids=clean(value.ids).filter(id=>!blocked.has(id));
   c.rotation={mode,order,ids,excluded};this.persist();return this.status("tv");
  }
  if(action==="radio-artwork"){const c=this.channels.find(c=>c.id===String(value)&&c.kind==="radio");return this.radioArtwork(c);}
  if(action==="radio-edit"){
   const c=this.channels.find(c=>c.id===String(value?.id)&&c.kind==="radio");if(!c)throw Error("Unknown radio station");
   const name=stationComponent(value?.name),number=String(value?.number||"");
   if(!/^[1-9][0-9]{0,5}$/.test(number)||this.channels.some(x=>x.id!==c.id&&String(x.number)===number))throw Error("Choose an unused positive station number");
   if(this.channels.some(x=>x.id!==c.id&&x.kind==="radio"&&x.network===c.network&&x.name.toLowerCase()===name.toLowerCase()))throw Error("Station name already exists in this network");
   // Keep the original physical folder and ID; imports still match its old name.
   c.name=name;c.number=number;this.persist();this.radioRevision++;return this.status("radio");
  }
  if(action==="create-radio"){
   if(this.channels.length>=CHANNEL_LIMIT)throw Error("Station limit reached");
   const name=stationComponent(value?.name),network=stationComponent(value?.network||"Personal Radio");
   if(this.channels.some(c=>c.kind==="radio"&&c.network===network&&c.folderName===name))throw Error("Station already exists");
   const used=new Set(this.channels.map(c=>String(c.number)));let number=100;while(used.has(String(number)))number++;
   const c={id:randomBytes(8).toString("hex"),name,network,folderName:name,number:String(number),kind:"radio",era:"modern",filter:"",anchor:Math.floor(Date.now()/1000)};
   this.stationFolder(c,true);this.channels.push(c);this.persist();return this.status("radio");
  }
  if(action==="station-folder"){const c=this.channels.find(c=>c.id===String(value)&&c.kind==="radio");if(!c)throw Error("Unknown radio station");return this.stationFolder(c,true);}
  if(action==="create"){
   if(this.channels.length>=CHANNEL_LIMIT)throw Error("Virtual channel limit reached");
   const name=safeText(value?.name,80),kind=value?.kind,era=value?.era;
   if(name.length<2||!["movie","tv","mixed"].includes(kind)||!["modern","classic"].includes(era))throw Error("Choose a channel name, content and era");
   const filter=safeText(value?.filter,80),used=new Set(this.channels.map(c=>String(c.number)));
   const number=String(Array.from({length:CHANNEL_LIMIT},(_,i)=>901+i).find(i=>!used.has(String(i))));
   const c={id:randomBytes(8).toString("hex"),name,number,kind,era,filter,anchor:Math.floor(Date.now()/1000)};
   // Empty stations remain visible as Off Air until matching media is available.
   this.channels.push(c);this.persist();return this.status("tv");
  }
  if(action==="remove"){
   const id=String(value||""),removed=this.channels.find(c=>c.id===id);this.channels=this.channels.filter(c=>c.id!==id);this.persist();return this.status(removed?.kind==="radio"?"radio":"tv");
  }
  if(action==="refresh"){this.durations={};this.catalogCache=null;this.pathChecks=null;this.failedMedia?.clear();this.persist();return this.status();}
  throw Error("Unknown virtual TV action");
 }
 async serve(req,res,sharedProducer=false){
  const pathname=(()=>{try{return new URL(req.url,"http://127.0.0.1").pathname;}catch(_){return "";}})();
  if(!["GET","HEAD"].includes(req.method))return res.writeHead(405).end();
  const hardware=/^\/hardware-radio\/([a-f0-9]{48})$/.exec(pathname);if(hardware)return this.serveHardware(req,res,hardware[1]);
  if(pathname==="/channels.m3u"||pathname==="/guide.xml"){
   const status=await this.status().catch(()=>null);if(!status)return res.writeHead(503).end();
   let body="",mime="";
   if(pathname==="/channels.m3u"){
    mime="audio/x-mpegurl";body="#EXTM3U\n"+status.rows.filter(r=>!r.offAir).map(r=>"#EXTINF:-1 tvg-id=\""+r.guideId+"\" tvg-chno=\""+r.number+"\" group-title=\"My TV\","+r.name.replace(/[\r\n,]/g," ")+"\n"+r.url+"\n").join("");
   }else{
    mime="application/xml";const ts=t=>new Date(t*1000).toISOString().replace(/[-:T]/g,"").slice(0,14)+" +0000";
    body="<?xml version=\"1.0\" encoding=\"UTF-8\"?><tv generator-info-name=\"DK Kinehall\">";
    for(const r of status.rows)body+="<channel id=\""+r.guideId+"\"><display-name>"+escapeXML(r.name)+"</display-name></channel>";
    for(const [id,listing] of status.programs)for(const e of listing)body+="<programme channel=\""+id+"\" start=\""+ts(e.start)+"\" stop=\""+ts(e.end)+"\"><title>"+escapeXML(e.title)+"</title><desc>"+escapeXML(e.desc)+(e.estimated?" (approximate duration)":"")+"</desc></programme>";
    body+="</tv>";
   }
   res.writeHead(200,{"Content-Type":mime+"; charset=utf-8","Cache-Control":"no-store","Content-Length":Buffer.byteLength(body)});
   return res.end(req.method==="HEAD"?undefined:body);
  }
  const match=/^\/channel\/([a-f0-9]{16})$/.exec(pathname),channel=match&&this.channels.find(c=>c.id===match[1]);
  const format=new URL(req.url,"http://127.0.0.1").searchParams.get("format"),audioFast=!!channel&&channel.kind==="radio"&&format==="webm",fast=!!channel&&channel.kind!=="radio"&&format==="webm";
  if(!channel)return res.writeHead(404).end();
  if(req.method==="HEAD"){res.writeHead(200,{"Content-Type":audioFast?"audio/webm":fast?"video/webm":"video/mp2t","Cache-Control":"no-store"});return res.end();}
  if(fast&&!sharedProducer)return this.serveSharedWebM(req,res,channel);
  if(this.clients.size>=CLIENT_LIMIT)return res.writeHead(503).end("My TV tuner busy");
  const ffmpeg=this.executable("ffmpeg");if(!ffmpeg)return res.writeHead(503).end("Bundled FFmpeg unavailable");
  const scope=channel.kind==="radio"?"radio":"tv";
  const initial=this.tuneSchedule(scope==="radio"?[]:await this.catalogAsync(),Math.floor(Date.now()/1000),scope,channel);
  if(res.destroyed)return;if(!initial.pools.get(channel.id)?.length)return res.writeHead(503).end("Channel has no media");
  const client={res,child:null,stopped:false,token:/^[a-f0-9]{48}$/.test(String(req.headers["x-dk-virtual-token"]||""))?req.headers["x-dk-virtual-token"]:"",programme:null};this.clients.add(client);
  // Do not commit 200 until FFmpeg actually emits video. Broken source files
  // or missing codec libraries must produce 503, not a blank playable channel.
  let startedOutput=false,failed=false,previousStart=null,retryTimer=null,retries=0;
  const fail=reason=>{if(failed||res.destroyed)return;failed=true;
   if(!res.headersSent)res.writeHead(503,{"Content-Type":"text/plain","Cache-Control":"no-store"});
   if(!res.writableEnded)res.end(res.headersSent&&startedOutput?undefined:"My TV channel unavailable: "+reason);};
  const stop=()=>{client.stopped=true;clearTimeout(retryTimer);this.clients.delete(client);if(client.child&&!client.child.killed)client.child.kill("SIGTERM");};
  res.once("close",stop);
  const recover=(point,reason)=>{
   if(client.stopped||res.destroyed||failed)return;
   if(++retries>3)return fail(reason);
   this.failedMedia??=new Map();this.failedMedia.set(point.path,Date.now()+5*60*1000);
   this.catalogCache=null;this.pathChecks=null;this.tuneCache=null;previousStart=null;
   retryTimer=setTimeout(()=>void playNext().catch(e=>fail(safeText(e.message,220))),150);
  };
  const playNext=async()=>{
   if(client.stopped||res.destroyed)return;
   const catalog=scope==="radio"?[]:await this.catalogAsync(),now=Date.now()/1000,{pools,plans}=this.tuneSchedule(catalog,Math.floor(now),scope,channel);
   let point=scheduledPoint(plans[channel.id],pools.get(channel.id)||[],now);
   if(!point)return fail("No available programmes remain in this station");
   if(point.estimated){const probe=this.executable("ffprobe");if(probe){const seconds=await new Promise(resolve=>execFile(probe,["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1","--",point.path],{encoding:"utf8",timeout:5500,maxBuffer:32768,env:this.codecEnv(probe)},(e,out)=>resolve(e?0:Math.ceil(Number(out)))));if(client.stopped||res.destroyed)return;if(Number.isSafeInteger(seconds)&&seconds>=5&&seconds<=86400){this.durations[point.path]={mtime:point.mtime,seconds};this.queueDurationSave();const revised=this.schedule(scope==="radio"?[]:await this.catalogAsync(),Math.floor(Date.now()/1000),scope);point=scheduledPoint(revised.plans[channel.id],revised.pools.get(channel.id)||[],Date.now()/1000);if(!point)return fail("programme unavailable after duration check");if(point.estimated&&point.offset>=seconds)return fail("programme duration not yet verified; retry tuning");}}}
   try{const actual=fs.realpathSync(point.path);if(actual!==point.path||!(channel.kind==="radio"?path.dirname(actual)===this.stationFolder(channel):this.getSources().some(root=>this.inSource(root.path,actual)))||!fs.statSync(actual).isFile())throw Error("missing");}catch(_){return recover(point,"media drive or file missing");}
   if(point.start===previousStart){
    // Avoid starting the next programme before its advertised airtime.
    // Estimated durations can leave a gap; reconnect rather than show a
    // different title from the guide when that gap is substantial.
    const delay=Math.max(10,Math.ceil((point.end-now)*1000));
    if(delay>5000)return res.end();
    retryTimer=setTimeout(playNext,delay);return;
   }
   previousStart=point.start;let produced=false;
   const upcoming=scheduledPoint(plans[channel.id],pools.get(channel.id)||[],point.end);if(upcoming?.estimated)this.duration(upcoming);
   // FFmpeg reads only explicitly selected indexed files, not arbitrary URLs.
   const started=Date.now(),args=audioFast?["-nostdin","-hide_banner","-loglevel","error","-ss",String(point.offset),"-re","-i",point.path,"-map","0:a:0","-vn","-sn","-dn","-c:a","libopus","-ar","48000","-ac","2","-b:a","128k","-t",String(Math.max(1,point.remaining)),"-flush_packets","1","-f","webm","-live","1","-cluster_time_limit","250","pipe:1"]:fast&&!point.audioOnly?["-nostdin","-hide_banner","-loglevel","error","-ss",String(point.offset),"-re","-i",point.path,"-map","0:v:0","-map","0:a:0?","-sn","-dn","-vf","scale=854:480:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=854:480:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,format=yuv420p","-c:v","libvpx","-deadline","realtime","-cpu-used","8","-lag-in-frames","0","-threads","2","-g","25","-b:v","1100k","-c:a","libopus","-ar","48000","-ac","2","-b:a","96k","-t",String(Math.max(1,point.remaining)),"-flush_packets","1","-f","webm","-live","1","-cluster_time_limit","500","pipe:1"]:point.audioOnly?["-nostdin","-hide_banner","-loglevel","error","-ss",String(point.offset),"-re","-i",point.path,"-f","lavfi","-i","color=c=0x17243b:s=854x480:r=25","-map","1:v:0","-map","0:a:0","-c:v","mpeg2video","-threads","2","-g","25","-q:v","5","-c:a","mp2","-ar","48000","-ac","2","-b:a","192k","-t",String(Math.max(1,point.remaining)),"-shortest","-mpegts_flags","+resend_headers+initial_discontinuity","-muxdelay","0","-flush_packets","1","-f","mpegts","pipe:1"]:["-nostdin","-hide_banner","-loglevel","error","-ss",String(point.offset),"-re","-i",point.path,
    "-map","0:v:0","-map","0:a:0?","-sn","-dn","-vf","scale=854:480:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=854:480:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,format=yuv420p","-c:v","mpeg2video","-threads","2","-g","25","-q:v","5","-c:a","mp2","-ar","48000","-ac","2","-b:a","192k",
    "-t",String(Math.max(1,point.remaining)),"-mpegts_flags","+resend_headers+initial_discontinuity","-muxdelay","0","-flush_packets","1","-f","mpegts","pipe:1"];
   let child;try{child=spawn(ffmpeg,args,{stdio:["ignore","pipe","pipe"],shell:false,env:this.codecEnv(ffmpeg)});}
   catch(_){fail("encoder could not start");return;}
   client.child=child;
   const startup=setTimeout(()=>{if(!produced&&!client.stopped){child.kill("SIGTERM");}},18000);
   let stderr="";
   child.stderr.setEncoding("utf8");
   child.stderr.on("data",value=>{stderr=(stderr+value).slice(-1600);});
   child.stdout.on("data",buf=>{
    if(client.stopped||res.destroyed)return;
    if(!produced){client.programme={...this.programme(channel,point),offsetAtStart:point.offset,instance:randomBytes(8).toString("hex")};client.radioPoint=point.kind==="radio"?point:null;client.radioStarted=Date.now();}
    produced=true;clearTimeout(startup);
     if(!startedOutput){startedOutput=true;
     res.writeHead(200,{"Content-Type":audioFast?"audio/webm":fast?"video/webm":"video/mp2t","Cache-Control":"no-store","Access-Control-Allow-Origin":"null"});
    }
    if(!res.write(buf)){child.stdout.pause();res.once("drain",()=>child.stdout.resume());}
   });
   child.once("error",()=>{clearTimeout(startup);if(!client.stopped)fail("encoder process unavailable");});
   child.once("close",code=>{
    clearTimeout(startup);
    if(client.stopped||res.destroyed||failed)return;
    if(!produced||code!==0){
      if(audioFast||fast){fail("Fast stream unavailable; use compatibility decoder");return;}
      recover(point,/No such file|not found/i.test(stderr)?"media drive or file missing":safeText(stderr||"encoder produced no video",220));return;
     }
     client.completed=client.programme?{...client.programme,finishedAt:Date.now()}:null;retries=0;if(fast||audioFast){res.end();return;}setImmediate(()=>void playNext().catch(e=>fail(safeText(e.message,220))));
   });
  };
  void playNext().catch(e=>fail(safeText(e.message,220)));
 }
 close(){
  this.closed=true;this.hardwareClient?.stop();this.hardwareRadio.clear();clearInterval(this.radioMonitorTimer);this.radioMonitorTimer=null;this.probeQueue.length=0;clearTimeout(this.durationSaveTimer);this.durationSaveTimer=null;try{this.flushDurations();}catch(_){}
  for(const session of this.fastSessions.values())session.finish(true);this.fastSessions.clear();
  for(const client of this.clients){client.stopped=true;client.child?.kill("SIGTERM");client.res.destroy();}
  this.clients.clear();this.server?.close();this.server=null;
 }
}
module.exports={musicTags,musicTrackSheet,musicAt,radioPlan,VirtualTV,findItem,guide,programmeKey,planSchedules,scheduledPoint,scheduledGuide,presetMatches,holidays,PRESET_CHANNELS,matchRadioStation,readyRadioFile,LiveWebMJoiner,clusterKeyframe};
