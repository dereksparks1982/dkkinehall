/* DK Kinehall standalone Live TV. Guide timing adapted from DK Media Plus. */
(() => {
"use strict";
const bridge=window.DKLibraryBridge;
if(!bridge?.internalPages||!window.DKProfile)return;
const builtin=window.DKLiveSources;
const $=id=>document.getElementById(id);
const ru=()=>document.documentElement.lang==="ru";
const tr=(en,russian)=>window.DKLocale?.pair(en,russian)??(ru()?russian:en);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const button=(en,russian,fn,cls="dk-live-small")=>{const b=el("button",cls,tr(en,russian));b.type="button";b.addEventListener("click",fn);return b;};
const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback;}catch(_){return fallback;}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch(_){return false;}};
const keys={playlist:"dk-kinehall.live.playlist.v1",saved:(window.DKProfile?.key("dk-kinehall.live.saved.v1")||"dk-kinehall.live.saved.v1"),host:"dk-kinehall.live.host.v1",state:"dk-kinehall.live.state.v1"};
const validURL=value=>{try{const u=new URL(value);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!u.hash&&u.href.length<=4096?u.href:null;}catch(_){return null;}};
const checkPending=new Map();
let checks=new Map(),checkObserver=null,checkQueue=[],checking=0,availableOnly=false,guideRestored=false,guideSaveTimer=null,recent=read((window.DKProfile?.key("dk-kinehall.live.recent.v1")||"dk-kinehall.live.recent.v1"),[]);if(!Array.isArray(recent))recent=[];
let catalogPending=false,catalogAgain=false,catalogAt=0,categoryFilter="",languageFilter="",filters=null,guideRefreshTimer=null;const catalogMatches=new Map();
let directory=[],directoryCountry="",guideSources=new Set(),guideLast=new Map(),logoObserver=null,logoGeneration=0,logoQueue=[],logoBusy=0;const logoCache=new Map();
let imported=read(keys.playlist,[]);if(!Array.isArray(imported))imported=[];
imported=imported.filter(x=>x&&validURL(x.url)&&typeof x.name==="string").slice(0,3000);
let saved=read(keys.saved,[]);if(!Array.isArray(saved))saved=[];
let host=read(keys.host,"");if(typeof host!=="string")host="";
const builtinRows={us:[],free:[],state:[],worldwide:[]},builtinLoading=new Set(),builtinAt=new Map();
let selectedState=read(keys.state,"");
if(typeof selectedState!=="string"||!builtin?.states?.[selectedState])selectedState="";
let worldRadioRows=[],worldRadioPending=null,worldRadioAt=0,worldRadioError="",worldRadioStale=false,worldRadioScannedAt=0,radioCountry="",radioRegion="",radioGenre="",radioLanguage="",radioDecade="";
const worldRadioEndpoint="https://de1.api.radio-browser.info/json/stations/search?hidebroken=true&order=votes&reverse=true&limit=20000";
const allRadioRows=()=>[...virtualRows.filter(r=>r.radio),...worldRadioRows];
let virtualRows=[],virtualPrograms=new Map(),virtualState=null,virtualList=null,radioRefreshBusy=false;const virtualPending=new Map();
let tuner=[],localChannels=[],broadcastPrograms=new Map(),atscRunning=false,atscCancelled=false,programs=new Map(),xmlNames=new Map(),logoFiles=[],mode="us",country="",active=false,busy=false,panel=null,notice=null,workspace=null,grid=null,heading=null,search=null,serial=0;
const radioViewKey="dk-kinehall.radio.guide-mode.v2";
const radioView=()=>read(radioViewKey,"list")==="cards"?"cards":"list";
let guideMode=["grid","cards","list"].includes(read("dk-kinehall.live.guide-mode.v1","grid"))?read("dk-kinehall.live.guide-mode.v1","grid"):"grid",guideShift=0,guideSelected=null;
const PAGE_SIZE=60;
let guidePage=0,guidePageKey="",guidePageRows=[],guidePager=null,radioCompactFilters=null,radioExtraFilters=null,guidePages=1,guideSource=null,guideCoverage=null,allSource="all",allAntennaPending=false;
const sourceType=row=>row.kind==="virtual"?(row.radio?"Radio":"My TV"):["atsc","tuner"].includes(row.kind)?"Antenna":"IPTV";
const stationSort=(a,b)=>{const n=r=>{const m=/^(\d+)(?:\.(\d+))?$/.exec(String(r.number||""));return m?Number(m[1])*10000+Number(m[2]||0):Infinity;};return (a.radio&&b.radio?Number(!!a.offAir)-Number(!!b.offAir):0)||n(a)-n(b)||String(a.name||"").localeCompare(String(b.name||""),undefined,{numeric:true});};
const aliases=[
["pbs kids","pbs_kids"],["ion plus","ion_plus"],["daystar espanol","daystar_espanol"],["one america news plus","oan_plus"],["oan plus","oan_plus"],["my network tv","mynetworktv"],["great american","great_american"],["family channel","family_channel"],["hasbro legends","hasbro_legends"],["moviesphere gold","moviesphere_gold"],["the nest","the_nest"],["true crime","true_crime"],["weather nation","weathernation"],["court tv","courttv"],["start tv","starttv"],["shop lc","shoplc"],["me tv","metv"],["catchy tv","catchy"],["the 365","365blk"],["action channel","action_channel"],["silver spur","silverspur"]
];
const normalize=s=>String(s??"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
const compact=s=>normalize(s).replace(/ /g,"");
const guideBase=s=>String(s||"").replace(/@[^@]+$/,"").replace(/\.(?:us_locals\d+|[a-z]{2}\d*)$/i,"");
const guideKeys=s=>[...new Set([compact(s),compact(guideBase(s))].filter(x=>x.length>=3))];
const localLogoNames=Object.freeze({ksnw:"nbc",ksnwdt:"nbc",tmundo:"telemundo",kpts:"pbs",kptshd:"pbs",explore:"pbs",kptsexplore:"pbs",kptskid:"pbs_kids",kptskids:"pbs_kids",kake:"abc",kakedt:"abc",kwch:"cbs",kwchdt:"cbs",ksas:"fox",ksastv:"fox",kscw:"cw",kscwdt:"cw",ion:"ion",busted:"busted",create:"create"});
// Only apply Wichita RF virtual-channel mappings when the scanned lineup
// actually contains an identifying local call sign.
const wichitaLogoChannels=Object.freeze({
 "3.1":"nbc","3.2":"telemundo","3.3":"ion","3.4":"busted",
 "8.1":"pbs","8.2":"pbs","8.3":"create","8.4":"pbs_kids",
 "10.1":"abc","10.2":"metv","10.3":"bounce","10.4":"ion_plus","10.5":"shoplc",
 "12.1":"cbs","12.3":"heroes","12.4":"outlaw",
 "24.1":"fox","24.2":"mynetworktv","24.3":"comet",
 "26.1":"cozi","26.3":"cbn","26.6":"buzzr","26.8":"oan_plus",
 "26.10":"weathernation","26.11":"tcn","26.12":"silverspur",
 "28.1":"daystar","28.2":"daystar_espanol",
 "30.1":"heartland","30.2":"retro","30.3":"hasbro_legends","30.4":"action_channel",
 "30.5":"family_channel","30.6":"revival","30.7":"greater_love",
 "33.1":"cw","33.2":"catchy","33.3":"365blk","33.4":"starttv",
 "34.1":"sonlife","34.2":"great_american","34.3":"moviesphere_gold",
 "34.4":"oxygen","34.5":"jtv","34.6":"ntd","34.7":"defy",
 "36.1":"roar","36.2":"the_nest","36.3":"charge","36.4":"tcn",
 "46.1":"univision","46.2":"grit"
});
function logo(row){
 const n=normalize(row.name),n2=compact(row.name);
  const named=row.kind==="atsc"&&localLogoNames[n2];
  if(named&&logoFiles.includes(named+".bmp"))return named+".bmp";
  const wichita=row.kind==="atsc"&&localChannels.some(x=>/^(?:ksnw|kpts|kake|kwch)/.test(compact(x.name||"")));
  const regional=wichita&&wichitaLogoChannels[row.number];
  if(regional&&logoFiles.includes(regional+".bmp"))return regional+".bmp";
 const station=logoFiles.find(x=>{const m=/^(\d+\.\d+)_(.+)\.bmp$/i.exec(x);return m&&m[1]===row.number&&(compact(m[2])===n2||n2.includes(compact(m[2])));});
 if(station)return station;
 for(const [key,value] of aliases){if((" "+n+" ").includes(" "+key+" ")||n2===compact(key)){const found=logoFiles.find(x=>x===value+".bmp");if(found)return found;}}
 return logoFiles.filter(x=>! /^\d+\./.test(x)).sort((a,b)=>b.length-a.length).find(x=>{const base=x.replace(/\.bmp$/i,""),name=normalize(base);return n2===compact(base)||(" "+n+" ").includes(" "+name+" ");})||"";
}
const entryKey=row=>row.internetRadio?"radio:"+row.id:row.kind==="virtual"?"virtual:"+row.id:row.kind==="atsc"?"atsc:"+row.device+":"+row.number:row.kind==="tuner"?"tuner:"+row.host+":"+row.number:"url:"+row.url;
const isSaved=row=>row.radio?!!window.DKCollections?.radioHas(row.id):saved.some(x=>entryKey(x)===entryKey(row));
function tileChannelRow(target){
 if(!target?.name||!target.value)return null;
 const found=[...virtualRows,...localChannels,...tuner,...recent,...saved,...imported,...builtinRows.us,...builtinRows.state,...builtinRows.free,...builtinRows.worldwide,...directory].find(r=>!r.radio&&matchesMetroGuide(r,target));
 if(found)return found;
 if(target.kind==="virtual")return {kind:"virtual",id:target.value,name:target.name};
 if(target.kind==="atsc"){const [device,number]=target.value.split("|");return device&&number?{kind:"atsc",device,number,name:target.name}:null;}
 if(target.kind==="url"&&validURL(target.value))return {kind:"url",url:target.value,name:target.name,httpHeaders:target.headers||null};
 return null;
}
function tileFavoriteLabel(target){const row=tileChannelRow(target);return row?(isSaved(row)?"Remove from":"Add to")+" Saved Channels":"";}
function toggleTileFavorite(target){
 const row=tileChannelRow(target);if(!row)return false;
 saved=read(keys.saved,[]);if(!Array.isArray(saved))saved=[];
 const removing=isSaved(row);if(!removing&&saved.length>=3000)return false;
 const next=removing?saved.filter(x=>entryKey(x)!==entryKey(row)):[...saved,{...row}];
 if(!write(keys.saved,next))return false;
 saved=next;window.dispatchEvent(new Event("dk-favorites-changed"));
 if(active&&mode==="saved")render();return true;
}
let radioNetworkFilter=read("dk-kinehall.radio.network.v1",""),radioTabs=null,radioHardware=null,radioSettings=null,radioSettingsButton=null,tvSettings=null,tvSettingsButton=null,tvManagement=null,tvManageButton=null;
function openTVSettings(){if(tvSettings&&!tvSettings.open)tvSettings.showModal();}
function openRadioSettings(){if(radioSettings&&!radioSettings.open){paintVirtualList();radioSettings.showModal();}}
const radioMatches=row=>radioNetworkFilter==="@favorites"?isSaved({...row,radio:true}):radioNetworkFilter==="@amfm"?false:!radioNetworkFilter||row.network===radioNetworkFilter;
const radioSort=(a,b)=>Number(!!a.offAir)-Number(!!b.offAir)||Number(a.internetRadio===true)-Number(b.internetRadio===true)||(Number(a.number)-Number(b.number)||0)||String(a.name).localeCompare(String(b.name));
async function loadWorldRadio(force=false){
 if(!force&&worldRadioRows.length&&Date.now()-worldRadioAt<12*3600000)return;
 if(worldRadioPending)return worldRadioPending;
 worldRadioError="";worldRadioPending=(async()=>{try{const data=await bridge.liveTvResource(worldRadioEndpoint+(force?"&refresh=1":""),"playlist");const rows=JSON.parse(data.text);if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw Error("Invalid World Radio catalogue");worldRadioRows=rows.filter(r=>r?.internetRadio&&r.radio&&typeof r.id==="string"&&r.id.startsWith("rb:")&&validURL(r.url)&&typeof r.name==="string");worldRadioAt=Date.now();worldRadioStale=data.stale===true;worldRadioScannedAt=Number(data.scannedAt)||0;}catch(e){worldRadioStale=worldRadioRows.length>0;worldRadioError="World Radio directory unavailable. Try Refresh World Radio.";}finally{worldRadioPending=null;if(active&&mode==="radio")render();}})();return worldRadioPending;
}
const radioWiki=row=>/^GTA (?:V|Vice City)$/.test(row.network||"");
const openRadioWiki=row=>void bridge.virtualTV("radio-wiki",row.id).catch(e=>report(String(e.message||e),"Wiki unavailable"));
function paintSavedStar(star,row){
 const selected=isSaved(row),label=selected?tr("Remove from saved channels","Убрать из избранных каналов"):tr("Save channel","Сохранить канал");
 if(star===radioMiniStar)paintMiniIcon(star,"star");else star.textContent=selected?"★":"☆";
 star.setAttribute("aria-pressed",String(selected));
 star.setAttribute("aria-label",label);
 star.title=label;
}
function saveRow(row,star){
 if(row.radio){if(!window.DKCollections?.radioToggle(row.id))return report("Could not save station.","Could not save station.");paintSavedStar(star,row);if(radioNetworkFilter==="@favorites"){render();paintVirtualList();}return;}
 saved=read(keys.saved,[]);if(!Array.isArray(saved))saved=[];
 const key=entryKey(row),removing=isSaved(row);
 if(!removing&&saved.length>=3000){report("Saved channel limit reached.","Достигнут предел избранных каналов.");return;}
 const next=removing?saved.filter(x=>entryKey(x)!==key):[...saved,{...row,id:["virtual","tuner"].includes(row.kind)?row.id:undefined}];
 if(!write(keys.saved,next)){report("Could not save channels.","Не удалось сохранить каналы.");return;}
 saved=next;window.dispatchEvent(new Event("dk-favorites-changed"));
 // No full grid render: keep existing art, availability requests, focus,
 // card geometry and scroll position stable when saving or unsaving.
 if(mode==="saved"&&removing){
  const card=star.closest(".dk-live-card");
  const target=card?.nextElementSibling?.querySelector(".dk-live-save")||card?.previousElementSibling?.querySelector(".dk-live-save");
  logoObserver?.unobserve(card?.querySelector(".dk-live-art")||star);
  if(card)checkObserver?.unobserve(card);
  card?.remove();
  if(!grid.querySelector(".dk-live-card")){grid.replaceChildren(el("p","dk-live-muted",tr("No saved channels match this view.","Нет избранных каналов в этом разделе.")));return;}
  target?.focus({preventScroll:true});
 }else{
  paintSavedStar(star,row);
 }
}
function report(en,russian){if(notice)notice.textContent=tr(en,russian);}
function setBusy(v){busy=v;panel?.setAttribute("aria-busy",String(v));}
function epoch(v){return v===serial&&active;}
const tvActive=()=>active&&mode!=="radio"&&mode!=="virtual";
let builtinSequence=null,startupTimer=null;
const countryLabel=c=>{try{return new Intl.DisplayNames([ru()?"ru":"en"],{type:"region"}).of(c)||c;}catch(_){return c;}};
function parseDate(s){
 const m=/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4}|Z)?$/.exec(String(s||"").trim());
 if(!m)return 0;
 const offset=m[7]&&m[7]!=="Z"?((m[7][0]==="-"?-1:1)*(Number(m[7].slice(1,3))*60+Number(m[7].slice(3)))):0;
 return Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0))/1000-offset*60;
}
const antennaGuideAliases=Object.freeze({
 "3.1":["KSNW-DT1","KSNW-DT","KSNW"],"3.2":["KSNW-DT2","T Mundo"],
 "3.3":["KSNW-DT3","ION"],"3.4":["KSNW-DT4","BUSTED"],
 "8.1":["KPTS-DT1","KPTS-DT","KPTS"],"8.2":["KPTS-DT2","Explore"],
 "8.3":["KPTS-DT3","Create"],"8.4":["KPTS-DT4","KPTSKID"],
 "10.1":["KAKE-DT1","KAKE-DT","KAKE"],"12.1":["KWCH-DT1","KWCH-DT","KWCH"],
 "24.1":["KSAS-DT1","KSAS-DT","KSAS"],"33.1":["KSCW-DT1","KSCW-DT","KSCW"]
});
const isWichitaAntenna=()=>localChannels.some(row=>/^(?:ksnw|kpts|kake|kwch)/i.test(String(row.name||"")));
const antennaAliasesFor=row=>isWichitaAntenna()?antennaGuideAliases[row.number]||[]:[];
const antennaGuideNames=()=>[...new Set(localChannels.flatMap(row=>[row.name,...antennaAliasesFor(row)]).filter(Boolean))].slice(0,300);
function programRows(row){
 if(row.kind==="virtual")return virtualPrograms.get(row.guideId)||[];
 const now=Date.now()/1000;
 const live=rows=>Array.isArray(rows)&&rows.some(p=>p.end>now);
 const ids=[row.kind==="atsc"?null:row.guideId,row.catalogId,row.catalogName,row.guideName,row.name?.replace(/\s*\(\d+p\)\s*$/i,""),row.name,...(row.kind==="atsc"?antennaAliasesFor(row):[])].filter(Boolean);
 let id=ids.find(x=>live(programs.get(x)));
 if(!id){const keys=ids.flatMap(guideKeys),cc=row.country||"";
  id=keys.map(k=>xmlNames.get((cc||"*")+":"+k)).find(x=>x&&live(programs.get(x)));
 }
 const online=programs.get(id)||[];
 if(row.kind!=="atsc")return online;
 const broadcast=(broadcastPrograms.get(entryKey(row))||[]).filter(p=>p.end>now-3600);
 if(!live(broadcast))return online.length?online:broadcast;
 // Prefer actual PSIP for its covered intervals; fill only uncovered times.
 return [...broadcast,...online.filter(p=>!broadcast.some(b=>b.start<p.end&&b.end>p.start))].sort((a,b)=>a.start-b.start);
}
function guideInfo(row){
 const list=programRows(row),now=Date.now()/1000;
 return {current:list.find(p=>p.start<=now&&p.end>now),next:list.find(p=>p.start>now)};
}
const clock=t=>new Date(t*1000).toLocaleTimeString(ru()?"ru-RU":undefined,{hour:"2-digit",minute:"2-digit"});
function programBlock(label,translated,p){
 const d=el("div","dk-live-program");
 d.append(el("span","dk-live-label",tr(label,translated)));
 if(!p){d.append(el("span","dk-live-muted dk-live-program-title",tr("No guide data","Нет данных программы")));return d;}
 const title=el("strong","dk-live-program-title",p.title);
 title.title=[p.title,p.desc].filter(Boolean).join("\n");
 d.append(title,el("small","dk-live-program-time",clock(p.start)+" – "+clock(p.end)));
 return d;
}
let guideTuneBusy=false,guideTuneNext=null;
async function play(row,stayInGuide=false){
 stayInGuide=row.radio===true||stayInGuide===true;
 if(row.guidePending){report("Checking local media for this channel…","Checking local media for this channel…");return;}
 if(row.offAir){report("Off Air — no matching media.","Off Air");return;}
 if(guideTuneBusy){guideTuneNext={row,stayInGuide,rev:serial};return;}
 if(busy)return;const rev=serial;guideTuneBusy=true;setBusy(true);report("Opening channel…","Открытие канала…");
 try{
  let id=row.kind==="atsc"?row.device+"|"+row.number:row.id;
  if(row.kind==="tuner"&&!id){
   const rows=await bridge.liveTvLineup(row.host);id=rows.find(x=>x.number===row.number)?.id;
   if(!id)throw Error("Unavailable");
  }
  if(!epoch(rev))return;
  const localArt=row.internetRadio?"":logo(row),logoURL=validURL(row.logo||"");
  const art=localArt?"./assets/channel_logos/builtin/"+encodeURIComponent(localArt):logoCache.get(logoURL)||"";
  const alternates=row.kind==="url"&&row.guideId?[...new Set([...builtinRows.us,...builtinRows.state,...builtinRows.free,...builtinRows.worldwide,...imported,...directory].filter(x=>x.guideId===row.guideId&&x.url!==row.url&&validURL(x.url)).map(x=>x.url))].slice(0,2):[];
  const kind=row.internetRadio?"radio":row.kind==="atsc"?"atsc":row.kind==="tuner"?"tuner":row.kind==="virtual"?"virtual":"url",value=row.internetRadio?row.id:row.kind==="url"?row.url:id;
  if(!row.radio){guideVideoPending=row;paintGuideVideo(guideVideoState);}
  const playing=!row.radio?await bridge.metroNowPlaying?.(true).catch(()=>null):null;
  if(!epoch(rev))return;
  if(!row.radio&&matchesTunedTV(playing,{kind,value})){
   if(!stayInGuide)await bridge.showPlayer();
  }else await bridge.liveTvPlay(kind,value,row.name,art,alternates,row.httpHeaders||null,stayInGuide);
  if(!row.radio&&epoch(rev)&&!guideTuneNext){guideSelected={key:entryKey(row),start:guideInfo(row).current?.start??null};paintStationStates();void refreshStationStatus();}
  recent=[{...row,id:row.internetRadio||["virtual","tuner"].includes(row.kind)?row.id:undefined},...recent.filter(x=>entryKey(x)!==entryKey(row))].slice(0,50);write((window.DKProfile?.key("dk-kinehall.live.recent.v1")||"dk-kinehall.live.recent.v1"),recent);
  if(epoch(rev))report(stayInGuide?"":"Channel sent to Player.","Channel sent to Player.");
 }catch(error){if(epoch(rev)){
  const cause=String(error?.message||"");
  if(row.kind==="atsc")report(
    /Updated ATSC stream helper/.test(cause)?"Update Kinehall to activate antenna playback.":/permissions|unavailable|device/i.test(cause)?"Hauppauge tuner unavailable or permission denied.":"Cannot tune this antenna channel. Run Scan Antenna and check signal.",
    /Updated ATSC stream helper/.test(cause)?"Обновите Kinehall для просмотра эфирных каналов.":/permissions|unavailable|device/i.test(cause)?"ТВ-тюнер недоступен или нет разрешения.":"Не удалось настроить эфирный канал. Повторите поиск и проверьте сигнал.");
  else report((row.kind==="virtual"?"My TV channel unavailable: ":"Channel unavailable: ")+(cause||"No playable source responded.").slice(0,185),"Канал недоступен. Проверьте источник.");
 }}
 finally{
  guideTuneBusy=false;setBusy(false);guideVideoPending=null;void refreshStationStatus();
  const next=guideTuneNext;guideTuneNext=null;
  if(next&&epoch(next.rev))void play(next.row,next.stayInGuide);
 }
}
let radioNavRows=[],radioMiniPrev=null,radioMiniNext=null,radioMiniPause=null,radioMiniBusy=false,radioMiniVolume=null,radioVolumePanel=null,radioVolumeRange=null,radioVolumeValue=null,radioVolumeBusy=false,radioMiniLast=null,radioMiniStopped=false,radioMiniSeek=null,radioMiniElapsed=null,radioMiniDuration=null,radioMiniMuteRestore=100;
const miniIcons={volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',muted:'<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',radio:'<circle cx="12" cy="12" r="1.6"/><path d="M8.5 8.5a5 5 0 0 0 0 7m7 0a5 5 0 0 0 0-7M5.5 5.5a9 9 0 0 0 0 13m13 0a9 9 0 0 0 0-13"/>',previous:'<path d="M5 5v14m14-14L8 12l11 7z"/>',next:'<path d="M19 5v14M5 5l11 7-11 7z"/>',pause:'<circle cx="12" cy="12" r="9"/><path d="M10 9v6m4-6v6"/>',play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',star:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/>'};
Object.assign(miniIcons,{"previous":"<path d=\"M5 5v14M19 5l-10 7 10 7z\"/>","next":"<path d=\"M19 5v14M5 5l10 7-10 7z\"/>","play":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m10 8 6 4-6 4z\" fill=\"currentColor\" stroke=\"none\"/>","stop":"<rect x=\"4.5\" y=\"4.5\" width=\"15\" height=\"15\" rx=\"2\"/>","rewind10":"<path d=\"M11 7.5 4 12l7 4.5zM20 7.5 13 12l7 4.5z\" fill=\"currentColor\" stroke-linejoin=\"round\"/>","forward10":"<path d=\"m4 7.5 7 4.5-7 4.5zM13 7.5 20 12l-7 4.5z\" fill=\"currentColor\" stroke-linejoin=\"round\"/>"});
function paintMiniIcon(node,name){if(node.dataset.miniIcon===name)return;node.dataset.miniIcon=name;const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.8");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.setAttribute("aria-hidden","true");svg.innerHTML=miniIcons[name];node.replaceChildren(svg);}
let radioMini=null,radioMiniName=null,radioMiniSong=null,radioMiniArt=null,radioMiniStop=null,radioMiniOpen=null,radioMiniStar=null,radioMiniState=null,radioMiniArtKey="",radioRecentShelf=null,radioRecentKey="";
let playingStationKey="",tunedStationKey="",stationStatusTimer=null,stationStatusBusy=false,guideVideoBar=null,guideVideoSlot=null,guideVideoTitle=null,guideVideoStatus=null,guideVideoFull=null,guideVideoStop=null,guideVideoLocate=null,guideVideoOnDemand=null,guideVideoTimer=null,guideVideoWanted=false,guideVideoBoundsKey="",guideVideoRequestBusy=false,guideVideoState=null,guideVideoPending=null,locateOnOpen=false;
function paintRadioMini(p){
 if(!radioMini)return;if(p?.radio){radioMiniLast=p;radioMiniStopped=false;}else if(p){radioMiniLast=null;radioMiniStopped=false;}const on=active&&mode==="radio"&&!!(p?.radio||radioMiniStopped&&radioMiniLast);radioMini.hidden=!on;radioMiniState=on?(p?.radio?p:{...radioMiniLast,playing:false,paused:false}):null;if(!on)return;p=radioMiniState;
 radioMiniName.textContent=p.channelName||p.name||"Radio";
 if(radioMiniVolume){const max=Number(p.volumeMax)||100,level=p.muted?0:Number(p.volume)||0;paintMiniIcon(radioMiniVolume,level?"volume":"muted");radioMiniVolume.title="Volume "+level+"%";radioMiniVolume.setAttribute("aria-label",radioMiniVolume.title);radioVolumeRange.max=String(max);if(!radioVolumeBusy&&document.activeElement!==radioVolumeRange){radioVolumeRange.value=String(level);radioVolumeValue.textContent=level+"%";radioVolumeRange.style.setProperty("--dk-mini-progress",100*level/max+"%");}}
 radioMiniSong.textContent=radioMiniStopped?"Radio off":p.music?[p.music.artist,p.music.title].filter(Boolean).join(" · "):p.playing?"On air":"Tuning…";const finite=p.radioFinite&&!radioMiniStopped,progress=finite?Math.max(0,Math.min(1,Number(p.radioProgress)||0)):0;radioMiniElapsed.textContent=radioMiniStopped?"0:00":finite?p.radioPosition||"0:00":"LIVE";radioMiniDuration.textContent=radioMiniStopped?"0:00":finite?p.radioDuration||"0:00":"LIVE";radioMiniSeek.value=String(Math.round(progress*1000));radioMiniSeek.style.setProperty("--dk-mini-progress",progress*100+"%");radioMiniSeek.classList.toggle("dk-radio-live-timeline",!finite);
 if(radioMiniPause){paintMiniIcon(radioMiniPause,"play");radioMiniPause.disabled=radioMiniBusy||!p.radioStationId||!radioMiniStopped&&!p.paused;}
 radioMiniStop.disabled=radioMiniStopped||radioMiniBusy;radioMiniOpen.disabled=radioMiniStopped;radioMiniVolume.disabled=radioMiniStopped;radioVolumeRange.disabled=radioMiniStopped;const nav=radioNavRows.filter(r=>!r.guidePending&&!r.offAir);const canStep=nav.length>1&&nav.some(r=>r.id===p.radioStationId);if(radioMiniPrev)radioMiniPrev.disabled=!canStep;if(radioMiniNext)radioMiniNext.disabled=!canStep;
 const row=allRadioRows().find(r=>r.id===p.radioStationId);
 if(row&&p.playing&&recent[0]?.id!==row.id){recent=[{...row},...recent.filter(x=>entryKey(x)!==entryKey(row))].slice(0,50);write((window.DKProfile?.key("dk-kinehall.live.recent.v1")||"dk-kinehall.live.recent.v1"),recent);}
 radioMiniStar.hidden=!row;if(row)paintSavedStar(radioMiniStar,row);
 paintMiniIcon(radioMiniArt,"radio");
}
function paintRadioRecents(){
 if(!radioRecentShelf||mode!=="radio")return;
 const byId=new Map(allRadioRows().filter(r=>!r.offAir&&!r.guidePending).map(r=>[r.id,r]));
 const rows=[...new Set([radioMiniState?.radioStationId,...recent.filter(r=>r.radio).map(r=>r.id)].filter(Boolean))].map(id=>byId.get(id)).filter(Boolean).slice(0,6);
 const k=rows.map(r=>r.id+":"+r.name).join("|");radioRecentShelf.hidden=!rows.length;if(k===radioRecentKey)return;radioRecentKey=k;radioRecentShelf.replaceChildren();if(!rows.length)return;
 radioRecentShelf.append(el("h3","","Recently played"));
 const track=el("div","dk-radio-recent-track");for(const row of rows){
  const b=button("","",()=>void play(row),"dk-radio-recent-card"),art=el("span","dk-radio-recent-art");attachLogo(art,row);
  b.setAttribute("aria-label","Listen to "+row.name);b.append(art,el("strong","",row.name));track.append(b);
 }radioRecentShelf.append(track);
}
function channelKeyForTarget(target){if(!target)return "";if(target.kind==="radio")return "radio:"+target.value;if(target.kind==="virtual")return "virtual:"+target.value;if(target.kind==="atsc")return "atsc:"+target.value.replace("|",":");if(target.kind==="url")return "url:"+target.value;if(target.kind==="tuner"){const row=[...tuner,...recent,...saved].find(r=>r.kind==="tuner"&&r.id===target.value);return row?entryKey(row):"";}return "";}
function syncGuideVideo(){if(!guideVideoSlot)return;const r=guideVideoSlot.getBoundingClientRect(),blocked=!!document.querySelector("dialog[open],.dk-sidebar-tile-menu,.dk-metro-menu");const visible=active&&mode!=="radio"&&guideVideoWanted&&!blocked&&!document.hidden&&r.width>=80&&r.height>=45&&r.top>=0&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;const b=visible?{x:Math.round(r.x),y:Math.round(r.y),width:Math.floor(r.width),height:Math.floor(r.height)}:null,k=JSON.stringify(b);if(!bridge.guidePlayer||guideVideoRequestBusy||k===guideVideoBoundsKey)return;guideVideoRequestBusy=true;void bridge.guidePlayer(b).then(ok=>{if(ok)guideVideoBoundsKey=k;}).catch(()=>{}).finally(()=>{guideVideoRequestBusy=false;if(!active||mode==="radio"||!guideVideoWanted){if(k!=="null"){guideVideoBoundsKey="";syncGuideVideo();}}});}
function hideGuideVideo(){guideVideoWanted=false;guideVideoBoundsKey="";syncGuideVideo();}
function paintGuideVideo(p){if(!guideVideoBar)return;guideVideoBar.hidden=!active||mode==="radio";const tv=!!(p?.liveChannel&&!p.radio);guideVideoState=tv?p:null;guideVideoWanted=tv;if(tv&&!p.guideVisible&&guideVideoBoundsKey!=="null")guideVideoBoundsKey="";guideVideoTitle.textContent=guideVideoPending?.name||(tv?p.channelName||p.name:"Live TV");guideVideoStatus.textContent=guideVideoPending?"Tuning channel…":tv?(p.playing?"LIVE · "+p.name:p.paused?"Paused / tuning":"Connecting…"):"Choose a channel to watch while browsing the guide.";guideVideoFull.disabled=!tv;guideVideoStop.disabled=!tv;guideVideoLocate.disabled=!tv||!p.tuned;if(guideVideoOnDemand)guideVideoOnDemand.disabled=!p?.onDemand;syncGuideVideo();}
function centerTuned(){const target=guideVideoState?.tuned;if(!target)return;revealMetroGuide({...target,name:target.name||guideVideoState.channelName},false);}
function paintStationStates(){if(!grid)return;for(const node of grid.querySelectorAll("[data-station-key]")){const selected=node.dataset.stationKey===guideSelected?.key,playing=node.dataset.stationKey===playingStationKey;node.classList.toggle("dk-station-selected",selected);node.classList.toggle("dk-station-playing",playing);node.classList.toggle("dk-station-tuned",node.dataset.stationKey===tunedStationKey);if(node.matches(".dk-live-card")){node.classList.toggle("dk-metro-tuned",selected);node.setAttribute("aria-current",String(selected));}else node.querySelector(".dk-classic-station")?.setAttribute("aria-pressed",String(selected));const posterState=node.querySelector(".dk-radio-poster-state");if(posterState){posterState.hidden=node.dataset.stationKey!==tunedStationKey;posterState.textContent=playing?"PLAYING":"TUNED";}const title=node.querySelector(".dk-classic-station-name,.dk-live-channel-title");if(title){let label=title.querySelector(".dk-station-onair");const tuned=node.dataset.stationKey===tunedStationKey;if(tuned){if(!label){label=el("span","dk-station-onair");title.append(label);}label.textContent=playing?"PLAYING":"TUNED";}else label?.remove();}}}
async function refreshStationStatus(){if(stationStatusBusy||!active||!bridge.metroNowPlaying)return;stationStatusBusy=true;const rev=serial;try{const p=await bridge.metroNowPlaying(true);if(!epoch(rev))return;const radio=mode==="radio",target=radio?(p?.radio&&p.radioStationId?{kind:p.radioStationId.startsWith("rb:")?"radio":"virtual",value:p.radioStationId}:null):p?.liveChannel&&!p.radio?p.tuned:null;const key=channelKeyForTarget(target);tunedStationKey=key;playingStationKey=p?.playing?key:"";if(p?.liveChannel&&!p.radio&&!guideTuneBusy&&!metroTuning)guideVideoPending=null;paintGuideVideo(p);paintRadioMini(p);if(radio)paintRadioRecents();if(locateOnOpen&&!radio&&target&&!metroTuning){locateOnOpen=false;if(!metroGuideTarget){metroGuideTarget=target;render();}}paintStationStates();}catch(_){}finally{stationStatusBusy=false;}}
let radioPosterMenu=null;
function closeRadioPosterMenu(){if(radioPosterMenu?.open)radioPosterMenu.close();}
function openRadioPosterMenu(row,anchor){
 closeRadioPosterMenu();
 const dlg=el("dialog","dk-radio-poster-menu");radioPosterMenu=dlg;
 dlg.setAttribute("aria-label",row.name+" station actions");
 const action=(label,fn)=>button(label,label,()=>{dlg.close();fn();},"dk-radio-poster-menu-action");
 dlg.append(el("h3","",row.name),action("Listen Live",()=>void play(row)),action(isSaved(row)?"Remove from Favourites":"Add to Favourites",()=>{window.DKCollections?.radioToggle(row.id);render();}),action("Schedule",()=>showSchedule(row)));
 if(radioWiki(row))dlg.append(action("Station Wiki",()=>openRadioWiki(row)));
 dlg.append(action("Close",()=>{}));document.body.append(dlg);
 dlg.addEventListener("click",e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();}});
 dlg.addEventListener("close",()=>{dlg.remove();if(radioPosterMenu===dlg)radioPosterMenu=null;if(anchor?.isConnected)anchor.focus({preventScroll:true});},{once:true});
 dlg.showModal();
}
function radioPoster(row){
 const card=el("article","dk-radio-poster-card"),face=el("div","dk-radio-poster-face"),art=el("span","dk-radio-poster-art");
 card.dataset.stationKey=entryKey(row);attachLogo(art,row);
 let suppress=0,hold=null,origin=null;
 const listen=()=>{if(performance.now()<suppress||row.guidePending||row.offAir)return;guideSelected={key:entryKey(row),start:guideInfo(row).current?.start??null};paintStationStates();void play(row);};
 const tune=button("","",listen,"dk-radio-poster-tune");tune.setAttribute("aria-label","Listen to "+row.name);tune.title="Listen to "+row.name;tune.disabled=!!(row.guidePending||row.offAir);
 const playMark=el("span","dk-radio-poster-play","▶");playMark.setAttribute("aria-hidden","true");tune.append(art,playMark);
 const star=button("☆","",()=>saveRow(row,star),"dk-radio-poster-star");star.dataset.radioStar="1";paintSavedStar(star,row);
 const more=button("⋯","",()=>openRadioPosterMenu(row,more),"dk-radio-poster-more");more.setAttribute("aria-label","Station actions for "+row.name);more.title="Station actions";
 const stopHold=()=>{clearTimeout(hold);hold=null;origin=null;};
 tune.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"||!e.isPrimary)return;stopHold();origin={x:e.clientX,y:e.clientY};hold=setTimeout(()=>{suppress=performance.now()+1000;stopHold();openRadioPosterMenu(row,tune);},550);});
 tune.addEventListener("pointermove",e=>{if(origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>10)stopHold();});
 for(const ev of ["pointerup","pointercancel","pointerleave"])tune.addEventListener(ev,stopHold);
 card.addEventListener("contextmenu",e=>{e.preventDefault();stopHold();suppress=performance.now()+1000;if(!radioPosterMenu?.open)openRadioPosterMenu(row,tune);});
 tune.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10"){e.preventDefault();openRadioPosterMenu(row,tune);}});
 face.append(tune,star,more);
 const title=el("strong","dk-radio-poster-title",row.name);title.title=row.name;
 const detail=el("small","dk-radio-poster-detail",[row.number,row.network].filter(Boolean).join(" · "));detail.title=detail.textContent;
 const badge=el("span","dk-radio-poster-state");badge.hidden=true;
 card.append(face,title,detail,badge);return card;
}
function render(){
 if(!grid)return;
 if(mode==="radio"&&guideMode!=="cards"&&guideMode!=="list")guideMode=radioView();
 if(tvSettingsButton)tvSettingsButton.hidden=mode==="radio";if(tvManageButton)tvManageButton.hidden=mode!=="virtual";
 const oldScroll=grid.querySelector(".dk-classic-rows")?.scrollTop??grid.scrollTop;
 if(active&&mode!=="radio")write("dk-kinehall.live.last-local.v1",mode==="virtual"?"virtual":mode==="all"?"all":"us");
 const query=normalize(search?.value),all=["all","world"].includes(mode)?[...tuner,...localChannels,...virtualRows.filter(r=>!r.radio),...(builtin?.merge?.([...builtinRows.worldwide,...builtinRows.free,...builtinRows.us,...builtinRows.state,...imported,...directory])||[])].map(enriched):[];
 let rows=mode==="recent"?recent.filter(r=>!r.radio).map(enriched):mode==="saved"?saved.map(enriched):
 mode==="us"?[...builtinRows.us,...builtinRows.state,...builtinRows.free.filter(x=>enriched(x).country==="US")].map(enriched):
 mode==="free"?[...builtinRows.free,...builtinRows.us,...builtinRows.state].map(enriched):
 mode==="antenna"?[...tuner,...localChannels]:mode==="virtual"?virtualRows.filter(r=>!r.radio).map(enriched):mode==="radio"?allRadioRows().filter(r=>radioMatches(r)).sort(radioSort):mode==="mine"?imported.map(enriched):
 mode==="world"?all.filter(x=>x.kind==="url"&&(!country||x.country===country)):all;
 if(mode==="radio"){paintRadioTabs();paintRadioRecents();rows=rows.filter(r=>(!radioCountry||r.country===radioCountry)&&(!radioRegion||r.region===radioRegion)&&(!radioGenre||r.categories?.includes(radioGenre))&&(!radioLanguage||r.languages?.includes(radioLanguage))&&(!radioDecade||r.categories?.some(t=>t.includes(radioDecade))));}
 if(mode==="all"&&metroGuideRow&&!rows.some(r=>entryKey(r)===entryKey(metroGuideRow)))rows.push(metroGuideRow);
 rows=[...new Map(rows.map(x=>[entryKey(x),x])).values()].filter(row=>!row.offAir);
 // Count the loaded source/network before search, category, availability or rendering caps.
 const total=rows.length;
 if(guideSource){guideSource.hidden=mode!=="all";guideSource.value=allSource;}
 if(mode==="all"&&allSource!=="all")rows=rows.filter(x=>sourceType(x)===allSource);
 syncFilters(rows);
 if(categoryFilter)rows=rows.filter(x=>x.categories?.includes(categoryFilter)||x.group===categoryFilter);
 if(languageFilter)rows=rows.filter(x=>x.languages?.includes(languageFilter));
 if(query)rows=rows.filter(x=>normalize((x.number||"")+" "+x.name+" "+(x.country||"")+" "+(x.country?countryLabel(x.country):"")+" "+(x.group||"")+" "+(x.region||"")+" "+(x.network||"")+" "+(x.categories||[]).join(" ")+(mode==="radio"?" "+[x.programme?.music?.artist,x.programme?.music?.title,x.programme?.music?.album].filter(Boolean).join(" "):"")).includes(query));
 for(const tile of panel.querySelectorAll(".dk-live-tile")){tile.setAttribute("aria-pressed",String(tile.classList.contains("dk-live-"+(mode==="antenna"?"scan":mode))));}
 heading.textContent=mode==="recent"?tr("Recently opened channels","Недавно открытые каналы"):mode==="saved"?tr("Saved Channels","Избранные каналы"):mode==="us"?tr("U.S. Digital TV","Цифровое ТВ США"):mode==="free"?tr("Free TV","Бесплатное ТВ"):mode==="antenna"?tr("Antenna TV","Эфирное ТВ"):mode==="virtual"?"My TV":mode==="radio"?"My Radio":mode==="mine"?tr("Imported Channels","Мои каналы"):mode==="world"?tr("World TV","Мировое телевидение"):tr("Channel Guide","Телепрограмма");
 if(mode==="radio")heading.textContent="Radio Stations ("+total.toLocaleString("en-US")+")";
 else if(mode==="virtual")heading.textContent="My TV Channels ("+total.toLocaleString("en-US")+")";
 else if(["us","free","world","mine"].includes(mode))heading.textContent="IPTV Channels ("+total.toLocaleString("en-US")+")";
 else if(mode==="antenna")heading.textContent="Antenna TV ("+total.toLocaleString("en-US")+")";
 else heading.textContent+=" ("+total.toLocaleString("en-US")+")";
 const candidates=rows;logoObserver?.disconnect();checkObserver?.disconnect();logoGeneration++;logoQueue=[];for(const job of checkQueue)checkPending.delete(job.url);checkQueue=[];
 if(availableOnly){rows=rows.filter(x=>x.kind==="atsc"||x.kind==="tuner"||x.kind==="virtual"||["working","reachable"].includes(checks.get(x.url)?.state));for(const row of candidates.slice(0,60))if(row.kind==="url"&&!checks.has(row.url))enqueueCheck(row.url,null); }
 const pageKey=JSON.stringify([mode,country,query,categoryFilter,languageFilter,availableOnly,mode==="all"?allSource:"",mode==="radio"?[radioNetworkFilter,radioCountry,radioRegion,radioGenre,radioLanguage,radioDecade]:""]);
 const changedPage=pageKey!==guidePageKey;if(changedPage){guidePage=0;guideSelected=null;guidePageKey=pageKey;}
 rows.sort(mode==="radio"?radioSort:stationSort);const target=metroGuideTarget,chosenIndex=target?rows.findIndex(row=>matchesMetroGuide(row,target)):-1;if(chosenIndex>=0){const chosen=rows[chosenIndex];guidePage=Math.floor(chosenIndex/PAGE_SIZE);guideSelected={key:entryKey(chosen),start:guideInfo(chosen).current?.start??null};metroGuideTarget=null;}const filtered=rows.length,pages=Math.max(1,Math.ceil(filtered/PAGE_SIZE));guidePages=pages;guidePage=Math.max(0,Math.min(guidePage,pages-1));
 if(mode==="radio"){radioNavRows=rows; if(radioMiniState)paintRadioMini(radioMiniState);}
 rows=rows.slice(guidePage*PAGE_SIZE,(guidePage+1)*PAGE_SIZE);guidePageRows=rows;
 if(guidePager){const [first,prev,label,next,last]=guidePager.children;first.disabled=prev.disabled=guidePage===0;next.disabled=last.disabled=guidePage>=pages-1;label.disabled=pages<=1;label.firstElementChild.textContent=filtered.toLocaleString("en-US")+(mode==="radio"?" stations":" channels");label.lastElementChild.textContent=(guidePage+1)+" / "+pages;label.title=filtered?(guidePage*PAGE_SIZE+1)+"–"+Math.min((guidePage+1)*PAGE_SIZE,filtered)+" of "+filtered+" · Jump to page":"No matching results";label.setAttribute("aria-label","Page "+(guidePage+1)+" of "+pages+". "+label.firstElementChild.textContent+". Jump to page");}
 if(guideCoverage){const now=Date.now()/1000;const covered=rows.filter(row=>programRows(row).some(p=>p.start<=now&&p.end>now)).length;const off=rows.filter(row=>row.offAir).length;guideCoverage.textContent=rows.length?covered+" / "+rows.length+" with current listings"+(off?" · "+off+" Off Air":""):"";}
 grid.replaceChildren();
 grid.classList.toggle("dk-classic-active",guideMode==="grid");
 grid.classList.toggle("dk-live-list",guideMode==="list");
 grid.classList.toggle("dk-radio-poster-grid",mode==="radio"&&guideMode==="cards");
 for(const choice of panel.querySelectorAll(".dk-guide-view-mode")){choice.hidden=mode==="radio"&&choice.dataset.guideView==="grid";choice.setAttribute("aria-pressed",String(choice.dataset.guideView===guideMode));}
 if(!rows.length){grid.append(el("p","dk-live-muted",mode==="world"?tr("Import a playlist with country information.","Импортируйте список с указанием страны."):mode==="saved"?tr("No saved channels yet.","Нет избранных каналов."):mode==="us"||mode==="free"?tr("Loading public channels. Use Refresh Channels if the list is empty.","Загружаются бесплатные каналы. Если список пуст, нажмите «Обновить каналы»."):mode==="antenna"?tr("Connect a compatible tuner to scan antenna TV.","Подключите совместимый тюнер для поиска эфирных каналов."):mode==="virtual"?(!virtualState?"Loading your saved My TV channels…":query?"No matching My TV channels.":"Create a channel from your indexed movies and shows."):mode==="radio"?(radioNetworkFilter==="World Radio"&&worldRadioPending?"Loading worldwide internet radio stations…":radioNetworkFilter==="World Radio"&&worldRadioError?worldRadioError:radioNetworkFilter==="@amfm"?"Choose an AM/FM receiver in Radio Settings.":radioNetworkFilter==="@favorites"?"No favourite radio stations yet.":"No stations in this network yet."):mode==="mine"?tr("Import a playlist to add your channels.","Импортируйте список, чтобы добавить свои каналы."):tr("Scan a tuner or import a playlist to find channels.","Найдите каналы через тюнер или импортируйте список.")));return;}
 if(mode!=="radio"&&guideMode==="grid"&&window.DKClassicGuide){
  window.DKClassicGuide.render({grid,rows,programmes:programRows,attachLogo,play,tune:row=>void play(row,true),schedule:showSchedule,
   key:entryKey,isSaved,sourceLabel:sourceType,
   record:(row,event)=>void recordRow(row,event),
   wiki:row=>radioWiki(row)?()=>openRadioWiki(row):null,
   save:row=>{if(row.radio){window.DKCollections?.radioToggle(row.id);if(radioNetworkFilter==="@favorites"){render();paintVirtualList();}return;}saved=read(keys.saved,[]);if(!Array.isArray(saved))saved=[];const id=entryKey(row),removing=isSaved(row);
    if(!removing&&saved.length>=3000){report("Saved channel limit reached.","Достигнут предел избранных каналов.");return;}
    const next=removing?saved.filter(x=>entryKey(x)!==id):[...saved,{...row,id:["virtual","tuner"].includes(row.kind)?row.id:undefined}];
    if(!write(keys.saved,next)){report("Could not save channels.","Не удалось сохранить каналы.");return;}
    saved=next;window.dispatchEvent(new Event("dk-favorites-changed"));if(removing&&mode==="saved")render();
   },
   offset:guideShift,selection:guideSelected,onSelect:value=>{guideSelected=value;paintStationStates();},translate:tr,
   onShift:hours=>{guideShift=hours===0?0:Math.max(-48,Math.min(336,guideShift+hours));render();}
  });const scroller=grid.querySelector(".dk-classic-rows");if(scroller)scroller.scrollTop=changedPage?0:oldScroll;paintStationStates();if(chosenIndex>=0)grid.querySelector(".dk-station-selected")?.scrollIntoView({block:"center",inline:"nearest"});return;
 }
 const frag=document.createDocumentFragment();
 for(const row of rows){
  if(row.radio&&guideMode==="cards"){frag.append(radioPoster(row));continue;}
  const card=el("article","dk-live-card"+(row.radio?" dk-radio-card":"")+(guideSelected?.key===entryKey(row)?" dk-metro-tuned":"")),identity=el("div","dk-live-identity"),art=el("div","dk-live-art"),name=el("div","dk-live-name");
  card.dataset.stationKey=entryKey(row);card.addEventListener("click",()=>{guideSelected={key:entryKey(row),start:guideInfo(row).current?.start??null};paintStationStates();},true);attachLogo(art,row);
  const channelTitle=el("strong","dk-live-channel-title",row.name);channelTitle.title=row.name;name.append(channelTitle);
  const location=row.kind==="virtual"?(row.guidePending?"Checking media":row.offAir?"Off Air":row.network||"My TV"):row.region&&builtin?.states?.[row.region]?flag("US")+" "+builtin.states[row.region]:row.country?flag(row.country)+" "+countryLabel(row.country):row.kind==="url"?tr("Country unknown","Страна неизвестна"):tr("Local tuner","Местный тюнер");
  const locationText=[row.radio?"":sourceType(row),row.number,location].filter(Boolean).join(" · ");
  const countryLine=el("small","dk-live-country",locationText);countryLine.title=locationText;name.append(countryLine);
  const details=[(row.categories||[]).map(categoryName).join(", "),(row.languages||[]).map(languageName).join(", ")].filter(Boolean).join(" · ");
  if(details&&(!row.radio||row.internetRadio)){const detailLine=el("small","dk-live-details",details);detailLine.title=details;name.append(detailLine);}
  if(row.kind==="url"){const badge=el("small","dk-live-check");paintCheck(badge,checks.get(row.url));name.append(badge);observeCheck(card,row.url,badge);}
  const star=el("button","dk-live-small dk-live-save");star.type="button";paintSavedStar(star,row);star.addEventListener("click",()=>saveRow(row,star));
  identity.append(art,name,star);
  if(!row.radio){identity.addEventListener("click",e=>{if(!e.target.closest("button")&&e.detail<=1)void play(row,true);});identity.addEventListener("dblclick",e=>{if(!e.target.closest("button"))void play(row,false);});}
  const {current,next}=guideInfo(row);
  const info=el("div","dk-live-programs");if(row.guidePending)info.append(el("strong","dk-live-muted","Checking local media…"));else if(row.offAir)info.append(el("strong","dk-live-muted","Off Air — no matching media"));else if(row.radio){const song=row.programme?.music,nowTitle=song?[song.artist,song.title].join(" · "):current?.title||"On Air";const label=el("strong","dk-radio-now",nowTitle);label.title=nowTitle;info.append(label);}else info.append(programBlock("Now","Сейчас",current),programBlock("Next","Далее",next));
  const watch=button(row.guidePending?"Checking media…":row.offAir?"Off Air":row.radio?"Listen Live":"Watch Live","Смотреть",()=>void play(row,!row.radio),"dk-live-small dk-live-watch");watch.disabled=!!(row.offAir||row.guidePending);
  const actions=el("div","dk-live-card-actions");actions.append(watch,button("Schedule","Расписание",()=>showSchedule(row)));if(row.radio&&radioWiki(row))actions.append(button("Station Wiki","Station Wiki",()=>openRadioWiki(row)));
  if(!row.radio){const record=button("Record","Запись",()=>showRecord(row));record.disabled=row.kind!=="url";actions.append(record);}
  card.append(identity,info,actions);frag.append(card);
 }
 grid.append(frag);paintStationStates();
 grid.scrollTop=changedPage?0:oldScroll;if(chosenIndex>=0)grid.querySelector(".dk-metro-tuned")?.scrollIntoView({block:"center",inline:"nearest"});
}
function paintCheck(node,result){if(!node)return;const state=result?.state||"unknown";const labels={working:["Played successfully","Воспроизведён успешно"],reachable:["Server responds; playback unverified","Сервер отвечает; воспроизведение не проверено"],denied:["Access denied","Доступ отклонён"],offline:["Unavailable","Недоступен"],unknown:["Not verified","Не проверен"]};node.textContent=tr(...(labels[state]||labels.unknown));node.dataset.state=state;}
function enqueueCheck(url,node,force=false){
 const old=checks.get(url);if(old&&!force&&Date.now()-old.at<(old.state==="working"||old.state==="reachable"?3*3600000:5*60000)){paintCheck(node,old);return;}
 const existing=checkPending.get(url);
 if(existing){existing.listeners.push({node,rev:serial});return;}
 if(checkQueue.length>=100)return;
 const job={url,force,listeners:[{node,rev:serial}]};checkPending.set(url,job);checkQueue.push(job);queueMicrotask(pumpChecks);
}
function observeCheck(card,url,node){
 if(!checkObserver&&typeof IntersectionObserver==="function")checkObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){checkObserver.unobserve(e.target);const j=e.target.dkCheck;if(j)enqueueCheck(j.url,j.node);}}, {rootMargin:"100px"});
 if(checkObserver){card.dkCheck={url,node};checkObserver.observe(card);}else enqueueCheck(url,node);
}
function pumpChecks(){
 while(active&&checking<2&&checkQueue.length){const job=checkQueue.shift();if(!job.listeners.some(x=>epoch(x.rev)&&x.node?.isConnected)){checkPending.delete(job.url);continue;}checking++;
  bridge.liveTvCheck(job.url,job.force).then(r=>{const result={...r,at:r?.at||Date.now()};checks.set(job.url,result);while(checks.size>4000)checks.delete(checks.keys().next().value);for(const x of job.listeners)if(epoch(x.rev)&&x.node?.isConnected)paintCheck(x.node,result);}).catch(()=>{checks.set(job.url,{state:"unknown",at:Date.now()});for(const x of job.listeners)if(epoch(x.rev)&&x.node?.isConnected)paintCheck(x.node,{state:"unknown"});}).finally(()=>{checking--;checkPending.delete(job.url);if(active&&availableOnly&&!checking&&!checkQueue.length)render();pumpChecks();});
 }
}
async function dvr(action="status",data=null){return bridge.liveTvDVR(action,data);}
async function recordRow(row,programme,series=false){
 if(row.kind!=="url")return;
 const item={url:row.url,name:row.name,title:programme.title,start:programme.start,end:programme.end};
 try{let s=await dvr();if(!s.folder)s=await dvr("folder");if(!s.folder)return;
 await dvr(series?"series":"add",item);report("Recording scheduled.","Запись запланирована.");if(series)void syncSeries();}catch(_){report("Could not schedule recording. Check destination and programme time.","Не удалось запланировать запись. Проверьте папку и время.");}
}
function showRecord(row){
 clearWork();const wrap=el("div","dk-live-schedule"),duration=el("select","dk-live-input");
 for(const min of [15,30,60,90,120,180]){const option=el("option","",min+tr(" minutes"," мин."));option.value=String(min);duration.append(option);}duration.value="60";
 wrap.append(el("h2","",row.name),el("p","",tr("Record live television for:","Длительность записи:")),duration,button("Start Recording","Начать запись",()=>{const start=Date.now()/1000;void recordRow(row,{start,end:start+Number(duration.value)*60,title:row.name});}));workspace.append(wrap);
}
function showSchedule(row){
 clearWork();const wrap=el("div","dk-live-schedule");wrap.append(el("h2","",row.name));
 const from=el("input","dk-live-input");from.type="datetime-local";const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());from.value=d.toISOString().slice(0,16);
 const listBox=el("div");wrap.append(from,listBox);workspace.append(wrap);
 const draw=()=>{listBox.replaceChildren();const time=new Date(from.value).getTime()/1000||Date.now()/1000;
 const list=programRows(row).filter(x=>x.end>time).slice(0,100);
 if(!list.length)listBox.append(el("p","dk-live-muted",tr("No published programme schedule.","Нет опубликованной телепрограммы.")));
 for(const programme of list){const line=el("div","dk-live-schedule-row");const summary=el("span","",new Date(programme.start*1000).toLocaleString(ru()?"ru-RU":undefined)+" · "+programme.title);if(programme.desc)summary.title=programme.desc;line.append(summary);
 if(row.kind==="url"&&programme.end>Date.now()/1000)line.append(button("Record","Записать",()=>void recordRow(row,programme)),button("Record Series","Записать сериал",()=>void recordRow(row,programme,true)));listBox.append(line);}};
 from.addEventListener("change",draw);draw();
}
function saveGuideCache(){
 clearTimeout(guideSaveTimer);guideSaveTimer=setTimeout(()=>{
  const now=Date.now()/1000,rows=[];let count=0;
  for(const [id,items] of programs){const valid=items.filter(x=>x.end>now-3600).slice(0,100).map(x=>({...x,desc:String(x.desc||"").slice(0,160)}));if(valid.length&&count+valid.length<=18000){rows.push([id,valid]);count+=valid.length;}}
  void bridge.liveTvGuideCache("write",{programs:rows,names:[...xmlNames].slice(0,40000)}).catch(()=>{});
 },1200);
}
async function restoreGuide(){
 if(guideRestored)return;guideRestored=true;
 try{const data=await bridge.liveTvGuideCache("read");if(!data||!Array.isArray(data.programs)||!Array.isArray(data.names))return;
 const now=Date.now()/1000;let count=0;for(const pair of data.programs.slice(0,10000)){if(!Array.isArray(pair))continue;const [id,rows]=pair;if(typeof id!=="string"||programs.has(id)||!Array.isArray(rows))continue;const valid=rows.slice(0,100).filter(x=>x&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.end>x.start&&x.end>now-3600).slice(0,18000-count);if(valid.length){programs.set(id,valid);count+=valid.length;}if(count>=18000)break;}for(const pair of data.names.slice(0,40000)){if(!Array.isArray(pair))continue;const [key,id]=pair;if(typeof key==="string"&&(typeof id==="string"||id===null)&&!xmlNames.has(key))xmlNames.set(key,id);}if(tvActive()){render();void syncSeries();}
 }catch(_){}
}
async function syncSeries(){
 try{const s=await dvr();if(!s.series.length)return;const rows=[];
 for(const rule of s.series){const raw=[...builtinRows.us,...builtinRows.state,...builtinRows.free,...builtinRows.worldwide,...imported,...directory,...saved,...recent].find(x=>x.url===rule.url);if(!raw)continue;for(const programme of programRows(enriched(raw)))if(programme.title===rule.title&&programme.end>Date.now()/1000)rows.push({...programme,url:rule.url,name:raw.name});}
 if(rows.length)await dvr("sync",rows.slice(0,3000));
 }catch(_){}
}
function flag(c){return /^[A-Z]{2}$/.test(c)?String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt(0))):"";}
const categoryLabels={general:["General","Общие"],news:["News","Новости"],sports:["Sports","Спорт"],movies:["Movies","Фильмы"],music:["Music","Музыка"],entertainment:["Entertainment","Развлечения"],documentary:["Documentary","Документальные"],kids:["Children","Детские"],education:["Education","Образование"],religious:["Religion","Религия"],series:["Series","Сериалы"],lifestyle:["Lifestyle","Образ жизни"],business:["Business","Бизнес"],culture:["Culture","Культура"],comedy:["Comedy","Комедия"],family:["Family","Семейные"],animation:["Animation","Анимация"],weather:["Weather","Погода"],shop:["Shopping","Покупки"],travel:["Travel","Путешествия"],cooking:["Cooking","Кулинария"],outdoor:["Outdoors","Природа"],science:["Science","Наука"],auto:["Automotive","Автомобили"],classic:["Classic","Классика"],legislative:["Legislative","Парламент"],relax:["Relaxation","Отдых"],xxx:["Adult","Для взрослых"]};
const categoryName=c=>categoryLabels[c]?tr(...categoryLabels[c]):c;
const languageName=c=>{try{return new Intl.DisplayNames([ru()?"ru":"en"],{type:"language"}).of(c)||c;}catch(_){return c;}};
function enriched(row){
 if(row.kind!=="url")return row;
 const m=catalogMatches.get(row.url),groups=[...new Set(String(row.group||"").split(";").map(s=>s.trim().toLowerCase()).filter(Boolean))];
 if(!m)return groups.length?{...row,categories:groups}:row;
 return {...row,country:m.country||row.country,guideId:row.guideId||m.id+(m.feed?"@"+m.feed:""),catalogId:m.id,catalogName:m.name,logo:m.logo||row.logo,playlistLogo:row.logo,categories:[...new Set([...(m.categories||[]),...groups])],languages:m.languages};
}
async function enrichCatalog(){
 if(!active||["radio","virtual"].includes(mode))return;
 if(catalogPending){catalogAgain=true;return;}
 const rows=[...new Map([...builtinRows.worldwide,...builtinRows.free,...builtinRows.us,...builtinRows.state,...imported,...directory,...saved.filter(x=>x.kind==="url")].map(x=>[x.url,x])).values()].slice(0,30000);
 const pending=rows.filter(x=>!catalogMatches.has(x.url)||Date.now()-catalogAt>12*3600000);
 if(!pending.length){void autoGuide();return;}
 catalogPending=true;const rev=serial;
 try{
  for(let at=0;at<pending.length;at+=3000){if(!epoch(rev)||!tvActive())return;const batch=pending.slice(at,at+3000),matches=await bridge.liveTvCatalog(batch.map(x=>({url:x.url,id:x.guideId||""})));if(!Array.isArray(matches)||matches.length!==batch.length)throw Error("Invalid catalogue");matches.forEach((m,i)=>catalogMatches.set(batch[i].url,m));}
  catalogAt=Date.now();while(catalogMatches.size>30000)catalogMatches.delete(catalogMatches.keys().next().value);
  if(epoch(rev)&&tvActive()){render();void autoGuide();}
 }catch(_){if(epoch(rev)&&tvActive()){report("Channel metadata source unavailable; playlist data retained.","База телеканалов недоступна; сохранены данные списка.");void autoGuide();}}
 finally{catalogPending=false;if(catalogAgain){catalogAgain=false;void enrichCatalog();}}
}
function syncFilters(rows){
 if(!filters)return;
 const opt=(v,t)=>{const o=el("option","",t);o.value=v;return o;};
 const cats=[...new Set(rows.flatMap(x=>x.categories?.length?x.categories:x.group?[x.group]:[]))].sort();
 const langs=[...new Set(rows.flatMap(x=>x.languages||[]))].sort();
 if(!cats.includes(categoryFilter))categoryFilter="";if(!langs.includes(languageFilter))languageFilter="";
 filters.cat.replaceChildren(opt("",tr("All categories","Все категории")),...cats.map(c=>opt(c,categoryName(c))));filters.cat.value=categoryFilter;
 filters.lang.replaceChildren(opt("",tr("All languages","Все языки")),...langs.map(c=>opt(c,languageName(c))));filters.lang.value=languageFilter;
}
// Built-in My TV station marks: local vector artwork, no remote image requests.
const myTVMarks=[["Movies","#344e73","M4 5h16v14H4z M4 9h16 M8 5v4 M16 5v4 M9 12l5 3-5 3z"],["Cartoons","#986025","M4 5h16v12H9l-5 4z M8 10h1 M15 10h1 M8 13q4 5 8 0"],["Classics","#75664f","M4 7h16v13H4z M4 7l15-4 1 4 M8 7l2 3 M14 6l2 3 M8 15h8"],["Westerns","#925d3b","M3 16q9 5 18 0l-5-3-2-7h-4l-2 7z M8 13h8"],["Holiday","#36705c","M12 3l-6 8h3l-5 6h16l-5-6h3z M12 17v4"],["Horror","#823e49","M5 12a7 7 0 1 1 14 0v4l-3 3H8l-3-3z M8 12h2 M14 12h2 M10 19v-3 M14 19v-3"],["Sci-Fi","#375d87","M3 14q9-7 18 0-9 7-18 0z M8 11a4 4 0 0 1 8 0 M8 19l-2 2 M16 19l2 2"],["Comedy","#976b31","M4 5h16v9q-8 12-16 0z M8 10h1 M15 10h1 M8 14q4 5 8 0"],["Action","#a34d32","M13 3L5 13h6l-1 8 9-12h-7z"],["Drama","#765080","M3 4h12v8q-6 8-12 0z M7 9h1 M11 9h1 M6 13q3 3 6 0 M17 8h4v9q-4 6-8 1"],["Crime","#46596d","M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0z M15 15l6 6"],["War","#626a48","M4 15h16 M6 15v-3a6 6 0 0 1 12 0v3 M3 15v3h18v-3 M9 18v3h6v-3"],["Documentary","#3b7179","M4 7h11v12H4z M15 11l5-3v10l-5-3z M7 4h5"],["Retro TV","#806444","M3 7h18v13H3z M7 3l5 4 5-4 M6 10h10v7H6z M19 11v4"],["Family","#477467","M12 20L4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6z"],["Fantasy","#68518d","M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z M19 3v4 M17 5h4 M5 17v4 M3 19h4"],["Thriller","#754456","M12 3l9 17H3z M12 9v5 M12 17h.01"],["80s Cinema","#98608b","M3 6h18v12H3z M7 9h10l2 6H5z M9 12h.01 M15 12h.01"],["90s Cinema","#397c84","M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M15 5l3 3"],["History","#766343","M3 8l9-5 9 5z M5 10v8 M10 10v8 M14 10v8 M19 10v8 M3 20h18"],["Food","#9a633d","M7 3v7 M4 3v5q0 3 3 3t3-3V3 M7 11v10 M18 3q-5 5-5 10h5v8 M18 3v10"],["Masterclass","#665b92","M3 7l9-4 9 4-9 4z M6 9v6q6 5 12 0V9 M21 7v9"],["Nature","#477652","M4 20q0-15 16-16 0 16-16 16z M4 20L17 7 M9 15h5 M13 11V6"],["Science","#356e88","M9 3h6 M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3 M7 15h10"],["Travel","#477b86","M3 12l18-8-6 17-3-7-9-2z M12 14l9-10"],["Home & Garden","#687b44","M3 10l9-7 9 7 M5 9v11h14V9 M10 20v-6h4v6"],["Automotive","#586879","M3 16v-5l3-1 2-5h8l2 5 3 1v5 M3 16h18 M6 16v3h3v-3 M15 16v3h3v-3 M7 10h10"],["Military","#68694b","M12 3l8 3v7q0 5-8 8-8-3-8-8V6z M12 7l1 3h3l-2 2 1 3-3-2-3 2 1-3-2-2h3z"]];
function myTVMark(row){
 if(row.kind!=="virtual")return null;
 const index=myTVMarks.findIndex(m=>m[0]===row.name),mark=myTVMarks[index],name=String(row.name||"My TV");
 const accents=["#f0c75a","#ffe268","#f4d3a2","#f3b66a","#e9e6ce","#ff5365","#8af6ff","#ffcf63","#ffb647","#f0b4ff","#c6e3ff","#d3d797","#a2f0e4","#f5d387","#f8eab1","#d5b4ff","#f6a5bb","#ff8be5","#62fff3","#e8cda1","#ffcf8b","#d4bcff","#b9ee9a","#81e8ff","#a4f4ed","#dbeea2","#e7e8ef","#e0df9d"];
 const slot=index<0?Array.from(name).reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0)%accents.length:index,accent=accents[slot];
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 240 144");svg.setAttribute("width","100%");svg.setAttribute("height","100%");svg.setAttribute("aria-hidden","true");
 const add=(tag,attrs,parent=svg)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;};
 const text=(label,x,y,size,attrs={})=>{const n=add("text",{x,y,"font-size":size,"font-weight":"800","text-anchor":"middle",fill:accent,"font-family":"Arial,sans-serif",...attrs});n.textContent=label;};
 add("rect",{width:240,height:144,fill:"#161820"});add("rect",{width:240,height:144,fill:mark?.[1]||"#39516a",opacity:".5"});add("path",{d:"M0 0h240v17L0 65z",fill:accent,opacity:".12"});add("rect",{y:136,width:240,height:8,fill:accent});
 if([0,2,17,18].includes(index)){for(const y of [8,127])for(let x=10;x<239;x+=18)add("rect",{x,y,width:10,height:5,fill:accent,opacity:".5"});}else if(index===3){add("circle",{cx:120,cy:43,r:31,fill:accent,opacity:".16"});add("path",{d:"M0 70L55 39l35 24 44-27 56 28 50-19v47H0z",fill:accent,opacity:".14"});}else if(index===6){for(const [x,y] of [[24,27],[194,19],[210,51],[42,65],[159,13]])add("circle",{cx:x,cy:y,r:2,fill:accent});add("ellipse",{cx:120,cy:41,rx:82,ry:17,transform:"rotate(-15 120 41)",fill:"none",stroke:accent,"stroke-width":1.5,opacity:".5"});}
 const icon=add("g",{transform:"translate(95 12) scale(2.1)",fill:"none",stroke:accent,"stroke-width":"2.2","stroke-linecap":"round","stroke-linejoin":"round"});add("path",{d:row.radio?"M4 9h16v11H4z M4 9l14-5 M8 13h4 M16 14a2 2 0 1 0 0 4a2 2 0 1 0 0-4":mark?.[2]||"M3 5h18v14H3z M9 9l6 3-6 3z"},icon);
 const label=name.toUpperCase(),size=Math.min(38,Math.floor(320/Math.max(4,label.length)));text(label,120,99,size,{"font-family":[0,2,3,4,9,13,19].includes(index)?"Georgia,serif":"Arial Black,sans-serif",textLength:Math.min(218,Math.max(42,label.length*size*.64)),lengthAdjust:"spacingAndGlyphs"});text(row.radio?"RADIO":"DK • MY TV",120,120,12,{"letter-spacing":"2.5",fill:"#fff",opacity:".85"});
 return svg;
}
const radioArtCache=new Map(),radioArtPending=new Map();
const validRadioArt=src=>typeof src==="string"&&src.length<400000&&/^data:image\/(?:png|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(src);
function attachLogo(art,row){
 if(row.kind==="virtual"&&row.radio&&row.id){
  const cacheKey=[row.id,row.name,row.artworkRevision||""].join(":");
  const fallback=myTVMark(row);if(fallback)art.replaceChildren(fallback);
  const paint=src=>{if(!validRadioArt(src))return;const img=el("img");img.alt="";img.src=src;img.onerror=()=>{if(fallback)art.replaceChildren(fallback);};art.replaceChildren(img);};
  const cached=radioArtCache.get(cacheKey);if(cached){paint(cached.src);if(Date.now()-cached.at<cached.ttl)return;}
  if(!radioArtPending.has(cacheKey)){const pending=Promise.resolve().then(()=>bridge.virtualTV("radio-artwork",row.id)).then(src=>{if(validRadioArt(src)){radioArtCache.set(cacheKey,{src,at:Date.now(),ttl:src.startsWith("data:image/svg+xml;")?60000:3600000});while(radioArtCache.size>128)radioArtCache.delete(radioArtCache.keys().next().value);}return src;}).finally(()=>radioArtPending.delete(cacheKey));radioArtPending.set(cacheKey,pending);}radioArtPending.get(cacheKey).then(src=>{if(art.isConnected&&validRadioArt(src))paint(src);}).catch(()=>{});
  return;
 }
 const mark=myTVMark(row);if(mark){art.replaceChildren(mark);return;}
 const file=row.internetRadio?"":logo(row),url=validURL(row.logo||"");
 const initials=String(row.catalogName||row.name||"").replace(/\s*\(\d+p\)\s*$/i,"").split(/\s+/).map(x=>x[0]||"").join("").slice(0,4).toUpperCase();
 art.textContent=initials||row.number||"▣";
 const paint=src=>{const img=el("img");img.alt="";img.loading="lazy";img.src=src;img.addEventListener("error",()=>{img.remove();art.textContent=initials||row.number||"▣";},{once:true});art.replaceChildren(img);};
 if(file){paint("./assets/channel_logos/builtin/"+encodeURIComponent(file));return;}
 if(!url)return;
 if(logoCache.has(url)){paint(logoCache.get(url));return;}
 if(!logoObserver&&typeof IntersectionObserver==="function")logoObserver=new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){logoObserver.unobserve(e.target);const job=e.target.dkLogoJob;if(job)logoQueue.push(job);}
  pumpLogos();
 },{rootMargin:"150px"});
 const job={url,paint,generation:logoGeneration,alternate:validURL(row.playlistLogo||"")};art.dkLogoJob=job;
 if(logoObserver)logoObserver.observe(art);else{logoQueue.push(job);pumpLogos();}
}
function pumpLogos(){
 while(logoBusy<3&&logoQueue.length){
  const job=logoQueue.shift();if(job.generation!==logoGeneration||!active)continue;
  logoBusy++;
  Promise.resolve().then(()=>bridge.liveTvResource(job.url,"logo")).then(data=>{
   if(!/^image\/(?:png|jpeg|webp|gif|svg\+xml|avif)$/.test(data.mime)||typeof data.base64!=="string"||data.base64.length>2800000)return;
   const src="data:"+data.mime+";base64,"+data.base64;
   if(src.length<400000){logoCache.set(job.url,src);while(logoCache.size>48)logoCache.delete(logoCache.keys().next().value);}
   if(active&&job.generation===logoGeneration)job.paint(src);
  }).catch(()=>{if(job.alternate&&job.alternate!==job.url&&job.generation===logoGeneration)logoQueue.push({...job,url:job.alternate,alternate:null});}).finally(()=>{logoBusy--;pumpLogos();});
 }
}
function clearWork(){if(tvManagement){if(tvManagement.open)tvManagement.close();tvManagement.remove();tvManagement=null;}if(radioSettings){if(radioSettings.open)radioSettings.close();radioSettings.remove();radioSettings=null;}workspace.replaceChildren();radioCompactFilters?.replaceChildren();radioExtraFilters=null;virtualList=null;radioTabs=null;radioHardware=null;}
function makeInput(type,en,russian){const input=el("input","dk-live-input");input.type=type;input.placeholder=tr(en,russian);input.setAttribute("aria-label",tr(en,russian));return input;}
async function loadAllAntenna(){
 if(allAntennaPending||atscRunning||busy||!bridge.liveTvLocalTuners||!bridge.liveTvAtscRun)return;
 allAntennaPending=true;const rev=serial;
 try{const [devices,ready]=await Promise.all([bridge.liveTvLocalTuners(),bridge.liveTvAtscStatus?.()]);if(!ready)return;
 for(const d of devices.filter(x=>x.accessible).slice(0,8)){
  if(!epoch(rev)||mode!=="all"||atscRunning||busy)break;
  const device="adapter"+d.adapter+"/frontend"+d.frontend;
  try{const data=await bridge.liveTvAtscRun("cached",device);if(!epoch(rev)||mode!=="all")break;if(Array.isArray(data?.channels)&&data.channels.length)storeAtscData(device,data);}catch(_){}
 }
 if(epoch(rev)&&mode==="all"){render();void autoGuide();}
 }catch(_){}finally{allAntennaPending=false;}
}
function showAll(force=false){if(busy&&force!==true)return;mode="all";country="";categoryFilter="";languageFilter="";search.value="";guideSelected=null;guideShift=0;syncTabs();if(virtualState?.scope!=="tv"){virtualState=null;virtualRows=[];virtualPrograms=new Map();}render();void restoreGuide();void ensureBuiltins();void loadVirtual();void loadAllAntenna();}
async function loadLineup(value){
 if(busy)return;const rev=serial;setBusy(true);report("Loading tuner channels…","Загрузка каналов тюнера…");
 try{const rows=await bridge.liveTvLineup(value.trim());if(!epoch(rev))return;host=value.trim();write(keys.host,host);tuner=rows.map(x=>({...x,kind:"tuner",host}));mode="antenna";render();report(tuner.length?"Channels loaded.":"No compatible channels found.",tuner.length?"Каналы загружены.":"Совместимые каналы не найдены.");}
 catch(_){if(epoch(rev))report("Cannot load tuner channels.","Не удалось загрузить каналы тюнера.");}
 finally{setBusy(false);}
}
function storeAtscData(device,data){
  const channels=Array.isArray(data?.channels)?data.channels:[];
  const guide=Array.isArray(data?.programs)?data.programs:[];
  localChannels=[...localChannels.filter(x=>x.device!==device),...channels.map(x=>({...x,kind:"atsc",country:"US",device,guideId:x.number}))];
  for(const key of [...broadcastPrograms.keys()])if(key.startsWith("atsc:"+device+":"))broadcastPrograms.delete(key);
  for(const p of guide){const key="atsc:"+device+":"+p.number;if(!broadcastPrograms.has(key))broadcastPrograms.set(key,[]);broadcastPrograms.get(key).push(p);}
  for(const rows of broadcastPrograms.values())rows.sort((a,b)=>a.start-b.start);
  return channels.length;
}
async function atscAction(action,device){
 if(busy||atscRunning)return;const rev=serial;atscCancelled=false;atscRunning=true;setBusy(true);
 report(action==="guide"?"Reading broadcast programme guide…":action==="scan"?"Scanning antenna channels…":"Loading saved antenna channels…",action==="guide"?"Чтение эфирной телепрограммы…":action==="scan"?"Поиск эфирных каналов…":"Загрузка сохранённых эфирных каналов…");
 try{
  const data=await bridge.liveTvAtscRun(action,device);if(!epoch(rev))return;
  storeAtscData(device,data);
  mode="antenna";render();
  const count=data.channels.length,events=data.programs.length;
  report(count+" scanned antenna channels; "+events+" programmes in the broadcast guide. "+(!events?"Use Refresh Broadcast Guide for local programme data.":""),"Каналов: "+count+". Программ: "+events+".");
  void autoGuide();
 }catch(error){if(epoch(rev)){
  const cause=String(error?.message||"").replace(/[\x00-\x1f\x7f]/g," ").slice(0,220);
  report(atscCancelled?"Antenna operation cancelled.":cause?"Antenna operation failed: "+cause:"Antenna operation failed. Check tuner permissions and signal.",atscCancelled?"Операция отменена.":"Ошибка. Проверьте доступ к тюнеру и сигнал.");
 }}
 finally{atscRunning=false;setBusy(false);}
}
bridge.onLiveTvAtscProgress?.(p=>{
 if(!active||!atscRunning)return;
 report((p.action==="guide"?"Guide":"Scan")+" "+p.completed+"/"+p.total+" · "+p.found,(p.action==="guide"?"Телепрограмма":"Поиск")+" "+p.completed+"/"+p.total+" · "+p.found);
});
function scanTuners(){
 if(busy)return;clearWork();mode="antenna";render();
 const input=makeInput("text","Tuner IPv4 address","Адрес тюнера IPv4");input.value=host;
 const devices=el("div","dk-live-devices");workspace.append(input,button("Load Channels","Загрузить каналы",()=>void loadLineup(input.value)),devices);
 const rev=serial;setBusy(true);report("Searching for TV tuners…","Поиск телевизионных тюнеров…");
 void (async()=>{try{
  const [network,local]=await Promise.allSettled([bridge.liveTvDiscover(),bridge.liveTvLocalTuners()]);
  if(!epoch(rev))return;
  for(const d of network.status==="fulfilled"?network.value:[]){devices.append(button("HDHomeRun "+d.host,"Сетевой тюнер "+d.host,()=>{input.value=d.host;void loadLineup(d.host);}));}
  const ready=await bridge.liveTvAtscStatus?.().catch(()=>false);if(!epoch(rev))return;
  for(const d of local.status==="fulfilled"?local.value:[]){
   const group=el("div","dk-live-devices"),device="adapter"+d.adapter+"/frontend"+d.frontend;
   group.append(el("p","dk-live-muted",(d.name||tr("TV tuner","ТВ-тюнер"))+" "+d.adapter+":"+d.frontend+" · "+tr(!d.accessible?"Device permission required.":ready?"ATSC 1.0":"ATSC helper unavailable.",!d.accessible?"Требуется доступ к устройству.":ready?"ATSC 1.0":"Модуль ATSC недоступен.")));
   if(ready&&d.accessible)group.append(button("Scan Antenna","Поиск эфирных каналов",()=>void atscAction("scan",device)),button("Load Saved Antenna Channels","Загрузить эфирные каналы",()=>void atscAction("cached",device)),button("Refresh Broadcast Guide","Обновить эфирную телепрограмму",()=>void atscAction("guide",device)),button("Refresh Online Local Guide","Обновить местную телепрограмму",()=>void autoGuide(true)));
   devices.append(group);
  }
  if(ready)devices.append(button("Cancel Antenna Operation","Отменить операцию",()=>{atscCancelled=true;void bridge.liveTvAtscCancel?.().catch(()=>{});}));
  // Restore scanned stations on opening Antenna TV; never retune until Watch Live.
  if(ready&&local.status==="fulfilled"){
   const savedTuner=local.value.find(d=>d.accessible);
   if(savedTuner){
    const device="adapter"+savedTuner.adapter+"/frontend"+savedTuner.frontend;
    try{
     const cached=await bridge.liveTvAtscRun("cached",device);
     if(!epoch(rev))return;
     const savedCount=storeAtscData(device,cached);
     if(savedCount){render();report(savedCount+" saved antenna channels ready. Select Watch Live or Refresh Broadcast Guide.","Каналы загружены. Выберите «Смотреть» или обновите телепрограмму.");void autoGuide();return;}
    }catch(_){if(epoch(rev))report("Cannot load saved antenna channels. Select Scan Antenna.","Не удалось загрузить сохранённые каналы. Выполните поиск.");}
   }
  }
  const count=(network.status==="fulfilled"?network.value.length:0)+(local.status==="fulfilled"?local.value.length:0);
  report(count?"Select a tuner or enter its address.":"No tuners found. Enter an address manually.",count?"Выберите тюнер или введите адрес.":"Тюнеры не найдены. Введите адрес вручную.");
 }catch(_){if(epoch(rev))report("Tuner discovery failed.","Ошибка поиска тюнеров.");}finally{setBusy(false);}})();
}
async function discover(){
 if(busy)return;clearWork();mode="mine";render();const rev=serial;setBusy(true);report("Discovering network media…","Поиск сетевых медиа…");
 try{const rows=await bridge.networkDiscover();if(!epoch(rev))return;
  for(const row of rows){let name;try{name=new URL(row.location).host;}catch(_){continue;}workspace.append(button("Browse "+name,"Обзор "+name,()=>void bridge.openMediaTool("network").catch(()=>report("Cannot open network browser.","Не удалось открыть сетевой обозреватель."))));}
  report(rows.length?"Network media servers found.":"No DLNA media servers found.",rows.length?"Сетевые медиасерверы найдены.":"Медиасерверы не найдены.");
 }catch(_){if(epoch(rev))report("Network discovery failed.","Ошибка поиска в сети.");}finally{setBusy(false);}
}
function direct(){
 if(busy)return;clearWork();const input=makeInput("url","HTTP or HTTPS stream address","Адрес потока HTTP или HTTPS");
 const open=()=>{const url=validURL(input.value.trim());if(!url){report("Enter a valid HTTP or HTTPS address.","Введите действительный адрес HTTP или HTTPS.");return;}if(/\.(?:m3u|pls|xspf|asx|wax|wvx)$/i.test(new URL(url).pathname)){void remotePlaylist(url,false);return;}const name=new URL(url).hostname;void play({kind:"url",url,name});};
 workspace.append(input,button("Play Stream","Воспроизвести поток",open),button("Import URL","Импорт по адресу",()=>void remotePlaylist(input.value.trim(),false)));input.addEventListener("keydown",e=>{if(e.key==="Enter")open();});input.focus();
}
function parseM3U(text,base=null){
 let pending=null;const rows=[],seen=new Set();
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();if(!line)continue;
  if(/^#EXTINF:/i.test(line)){
   const a={};for(const m of line.matchAll(/([\w-]+)="([^"]*)"/g))a[m[1].toLowerCase()]=m[2];
   let q=false,comma=-1;for(let i=0;i<line.length;i++){if(line[i]==='"')q=!q;else if(line[i]===","&&!q){comma=i;break;}}
   pending={name:(comma>=0?line.slice(comma+1):a["tvg-name"]||"").trim().slice(0,250),guideName:(a["tvg-name"]||"").slice(0,250),guideId:(a["tvg-id"]||"").slice(0,250),country:(a["tvg-country"]||/\.([a-z]{2})(?:@[^\s]+)?$/i.exec(a["tvg-id"]||"")?.[1]||"").split(/[;,]/)[0].trim().toUpperCase(),number:(a["tvg-chno"]||"").slice(0,20),logo:validURL(a["tvg-logo"]||"")||"",group:(a["group-title"]||"").slice(0,100)};
  }else if(/^#EXTVLCOPT:http-user-agent=/i.test(line)&&pending){
   pending.httpHeaders??={};pending.httpHeaders.userAgent=line.slice(line.indexOf("=")+1).trim().slice(0,220);
  }else if(/^#EXTVLCOPT:http-referrer=/i.test(line)&&pending){
   pending.httpHeaders??={};pending.httpHeaders.referer=line.slice(line.indexOf("=")+1).trim().slice(0,2048);
  }else if(!line.startsWith("#")){
   let address=line;try{if(base)address=new URL(line,base).href;}catch(_){}const url=validURL(address);if(url&&!seen.has(url)){seen.add(url);const m=pending||{};rows.push({kind:"url",url,name:m.name||new URL(url).hostname,guideId:m.guideId||"",guideName:m.guideName||"",country:/^[A-Z]{2}$/.test(m.country||"")?m.country:"",number:m.number||"",logo:m.logo||"",group:m.group||"",httpHeaders:m.httpHeaders||null});if(rows.length>=30000)break;}
   pending=null;
  }
 }
 return rows;
}
// Import only media addresses, never execute playlist-supplied directives,
 // VLC options, scripts, XML entities, or local filesystem references.
function parsePlaylist(text,base=null){
 text=String(text||"").replace(/^\uFEFF/,"").trim();
 if(text.length>8*1024*1024)throw Error("Playlist too large");
 if(/^#EXTM3U/i.test(text)||!/^(\[playlist\]|<)/i.test(text))return parseM3U(text,base);
 const rows=[],seen=new Set();
 const resolve=(value,origin=base)=>{if(!value||/^[a-z]:[\\/]|^\\\\/i.test(value))return null;try{return validURL(origin?new URL(value,origin).href:value);}catch(_){return null;}};
 const add=(address,title="",art="",origin=base)=>{
  const url=resolve(String(address||"").trim(),origin);if(!url||seen.has(url)||rows.length>=30000)return;
  seen.add(url);rows.push({kind:"url",url,name:String(title||new URL(url).hostname).trim().slice(0,250)||new URL(url).hostname,guideId:"",country:"",number:"",logo:resolve(String(art||"").trim(),origin)||"",group:""});
 };
 if(/^\[playlist\]/i.test(text)){
  const entries=new Map();
  for(const line of text.split(/\r?\n/)){
   const m=/^\s*(File|Title)(\d{1,6})\s*=(.*)$/i.exec(line);if(!m)continue;
   const n=Number(m[2]);if(n<1||n>12000)continue;
   const row=entries.get(n)||{};row[m[1].toLowerCase()]=m[3].trim();entries.set(n,row);
  }
  for(const [,row] of [...entries].sort((a,b)=>a[0]-b[0]))if(row.file)add(row.file,row.title);
  return rows;
 }
 if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("Unsafe playlist XML");
 const doc=new DOMParser().parseFromString(text,"application/xml");
 if(doc.querySelector("parsererror"))throw Error("Invalid playlist XML");
 const root=doc.documentElement,tag=node=>node.localName.toLowerCase(),children=(node,name)=>Array.from(node.children).filter(x=>tag(x)===name),value=(node,name)=>children(node,name)[0]?.textContent?.trim()||"";
 const attr=(node,name)=>Array.from(node.attributes).find(x=>x.localName.toLowerCase()===name)?.value||"";
 if(tag(root)==="playlist"){
  for(const list of children(root,"tracklist"))for(const track of children(list,"track")){
   const title=value(track,"title"),art=value(track,"image");
   for(const location of children(track,"location"))add(location.textContent,title,art);
  }
 }else if(tag(root)==="asx"){
  const title=value(root,"title");
  for(const entry of children(root,"entry")){
   for(const ref of children(entry,"ref"))add(attr(ref,"href"),value(entry,"title")||title);
  }
  // ENTRYREF points to another list, not a media file. Do not recurse.
 }else throw Error("Unsupported playlist");
 return rows;
}
function chooseFile(accept,limit,fn){
 const input=el("input");input.type="file";input.accept=accept;input.hidden=true;panel.append(input);
 input.addEventListener("change",async()=>{const file=input.files?.[0];try{if(!file)return;if(file.size>limit)throw Error("size");await fn(await file.text());}catch(_){report("Could not import this file.","Не удалось импортировать файл.");}finally{input.remove();}},{once:true});
 input.addEventListener("cancel",()=>input.remove(),{once:true});input.click();
}
function importPlaylist(){
 if(busy)return;
 chooseFile(".m3u,.m3u8,.pls,.xspf,.asx,.wax,.wvx,text/plain,application/vnd.apple.mpegurl",8*1024*1024,text=>{
  if(/#EXT-X-(?:TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(text)){report("This is an HLS media manifest, not a channel list.","Это манифест HLS, а не список каналов.");return;}
  readGuideHeader(text);
  const rows=parsePlaylist(text);if(!rows.length){report("No compatible channel addresses in this playlist.","В списке нет совместимых адресов каналов.");return;}
  imported=[...new Map([...imported,...rows].map(x=>[x.url,x])).values()].slice(0,3000);
  if(!write(keys.playlist,imported))report("Playlist loaded for this session only.","Список загружен только для этого сеанса.");
  else report("Playlist imported.","Список импортирован.");clearWork();mode="mine";render();void enrichCatalog();
 });
}
function parseGuide(text,fallbackCountry=""){
  text=text.replace(/<!DOCTYPE\s+tv\s+SYSTEM\s+["\']xmltv\.dtd["\']\s*>/i,"");
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("Invalid XML");
  const doc=new DOMParser().parseFromString(text,"application/xml");if(doc.querySelector("parsererror")||doc.documentElement.localName!=="tv")throw Error("Invalid guide");
  const names=new Map(),items=new Map();let count=0;
  for(const c of doc.querySelectorAll("channel")){
   const id=c.getAttribute("id");if(!id)continue;
   const tag=/\.(us_locals\d+|[a-z]{2}\d*)(?:@.*)?$/i.exec(id)?.[1]?.toUpperCase();
   const cc=tag?.startsWith("US")?"US":tag?.slice(0,2)||fallbackCountry||(mode==="antenna"&&localChannels.length?"US":null);
   for(const value of [id,...Array.from(c.querySelectorAll("display-name"),n=>n.textContent)]){
    for(const k of guideKeys(value))for(const scope of new Set([cc,"*"].filter(Boolean))){
     const key=scope+":"+k;
     if(names.has(key)&&names.get(key)!==id)names.set(key,null);else names.set(key,id);
    }
   }
  }
  for(const p of doc.querySelectorAll("programme")){
   const id=p.getAttribute("channel"),start=parseDate(p.getAttribute("start")),end=parseDate(p.getAttribute("stop")),now=Date.now()/1000;
   if(!id||!start||end<=start||end<now-3600||start>now+48*3600)continue;
   if(++count>50000)break;const row={start,end,title:(p.querySelector("title")?.textContent||tr("Untitled programme","Без названия")).slice(0,250),desc:(p.querySelector("desc")?.textContent||"").slice(0,700)};
   if(!items.has(id))items.set(id,[]);items.get(id).push(row);
  }
  for(const rows of items.values())rows.sort((a,b)=>a.start-b.start);
  for(const [id,rows] of items){
   const from=rows[0]?.start,to=rows.reduce((end,p)=>Math.max(end,p.end),0),previous=programs.get(id)||[];
   const merged=[...previous.filter(p=>p.end<=from||p.start>=to),...rows],unique=new Map();
   for(const p of merged)unique.set(p.start+":"+p.end+":"+p.title,p);
   programs.set(id,[...unique.values()].sort((a,b)=>a.start-b.start||a.end-b.end).slice(0,300));
  }
  for(const [name,id] of names){const old=xmlNames.get(name);if(id&&(!old||old===id||!(programs.get(old)||[]).some(p=>p.end>Date.now()/1000)))xmlNames.set(name,id);else if(id!==old)xmlNames.set(name,null);}
  while(xmlNames.size>40000)xmlNames.delete(xmlNames.keys().next().value);
  while(programs.size>10000)programs.delete(programs.keys().next().value);
  const accepted=[...items.values()].reduce((sum,rows)=>sum+rows.length,0);
  saveGuideCache();void syncSeries();render();return accepted;
}
function importGuide(){
 if(busy)return;
 clearWork();
 const input=makeInput("url","Free XMLTV guide URL (.xml or .xml.gz)","Адрес бесплатной телепрограммы (.xml или .xml.gz)");
 workspace.append(input,button("Load Guide URL","Загрузить телепрограмму",()=>void fetchGuide(input.value.trim(),true)),button("Choose Guide File","Выбрать файл телепрограммы",()=>chooseFile(".xml,.xmltv,text/xml,application/xml",20*1024*1024,text=>{parseGuide(text);report("Programme guide imported.","Телепрограмма импортирована.");})),button("Refresh Free Guide","Обновить бесплатную телепрограмму",()=>void autoGuide(true)));
}
function readGuideHeader(text){
 const header=text.split(/\r?\n/,1)[0]||"";
 for(const m of header.matchAll(/(?:x-tvg-url|url-tvg|tvg-url)="([^"]+)"/gi))for(const url of m[1].split(",")){const u=validURL(url.trim());if(u&&guideSources.size<6)guideSources.add(u);}
}
const localBroadcastGuide="https://epgshare01.online/epgshare01/epg_ripper_US_LOCALS1.xml.gz";
const localBroadcastGuideSources=[
 "https://epg.pw/xmltv/epg_US.xml.gz",
 localBroadcastGuide,
 "https://epgtalk.com/US_local_guide.xml.gz"
];
const regionalGuides=Object.fromEntries(Object.entries({US:"US2",GB:"UK1",CA:"CA2",AU:"AU1",NZ:"NZ1",IE:"IE1",DE:"DE1",FR:"FR1",ES:"ES1",IT:"IT1",BE:"BE2",AT:"AT1",CH:"CH1",PT:"PT1",DK:"DK1",SE:"SE1",FI:"FI1",GR:"GR1",RO:"RO1",CZ:"CZ1",HU:"HU1",HR:"HR1",RS:"RS1",BA:"BA1",BG:"BG1",JP:"JP1",KR:"KR1",IN:"IN1",SG:"SG1",HK:"HK1",ID:"ID1",AE:"AE1",IL:"IL1",SA:"SA2",UA:"UA1",AR:"AR1",BR:"BR1",CL:"CL1",CO:"CO1",CR:"CR1",LT:"LT1",LV:"LV1",LU:"LU1",MX:"MX1",MY:"MY1",NG:"NG1",NL:"NL1",NO:"NO1",PA:"PA1",PE:"PE1",PH:"PH2",PL:"PL1",MT:"MT1",KZ:"KZ1",MN:"MN1"}).map(([country,tag])=>[country,"https://epgshare01.online/epgshare01/epg_ripper_"+tag+".xml.gz"]));

function guideTargetRows(){
 return guidePageRows.filter(x=>x&&x.kind!=="virtual");
}
function guideTargetNames(){
 const names=[];
 for(const raw of guideTargetRows()){
  const row=enriched(raw);
  for(const value of [row.kind==="atsc"?null:row.guideId,row.catalogId,row.guideName,row.name,row.catalogName,...(row.kind==="atsc"?antennaAliasesFor(row):[])]){
   if(typeof value==="string"&&value.length>=3&&value.length<=100){names.push(value);const base=guideBase(value);if(base!==value&&base.length>=3)names.push(base);}
  }
 }
 return [...new Set(names)].slice(0,1200);
}

let guideLoading=false,guideFollowup=false;
async function fetchGuide(value,manual=false){
 const url=validURL(value);if(!url||guideLoading||!tvActive())return;
 const names=guideTargetNames();if(!names.length)return false;
 const stamp=url+"|"+names.slice().sort().join("|");
 if(!manual&&Date.now()<(guideLast.get(stamp)||0))return false;
 guideLast.set(stamp,Date.now()+5*60000);while(guideLast.size>128)guideLast.delete(guideLast.keys().next().value);
 guideLoading=true;const rev=serial,atMode=mode,atCountry=country;report("Loading free programme guide…","Загрузка бесплатной телепрограммы…");
 try{
  const local=guideTargetRows().some(row=>row.kind==="atsc");
  // Always extract only the services shown by this guide. Large worldwide
  // XMLTV feeds can exceed IPC/memory limits if downloaded wholesale.
  const data=await bridge.liveTvResource(url,"guide",names);if(!epoch(rev)||!tvActive()||mode!==atMode||country!==atCountry)return false;
  const fallbackCountry=local||atMode==="us"?"US":atCountry||(atMode==="world"?directoryCountry:"");
  const accepted=parseGuide(data.text,fallbackCountry);
  if(!accepted)throw Error("No current programmes matched these channels");
  const useful=guideTargetRows().filter(row=>programRows(enriched(row)).some(p=>p.end>Date.now()/1000)).length;
  if(!useful)throw Error("Guide has no matching current listings for the selected channels");
  guideLast.set(stamp,Date.now()+30*60000);
  report(data.matchedChannels?"Local guide: "+data.matchedChannels+" stations, "+data.matchedProgrammes+" listings.":"Guide loaded; available channel matches are shown.","Телепрограмма загружена; показаны найденные соответствия.");
  return true;
 }catch(error){if(epoch(rev)&&mode===atMode&&country===atCountry){
   if(["virtual","radio"].includes(mode))return false;
    const reason=String(error?.message||"Guide unavailable").replace(/[\x00-\x1f\x7f]/g," ").slice(0,160);
   report("Programme guide: "+reason,"Не удалось загрузить телепрограмму.");
  }return false;}
 finally{guideLoading=false;if(guideFollowup){guideFollowup=false;if(tvActive())void autoGuide();}}
}
async function autoGuide(force=false){
 if(!active||["virtual","radio"].includes(mode))return;
 if(guideLoading){guideFollowup=true;return;}
 const target=guideTargetRows();if(!target.length){if(force)report("Load channels before refreshing the guide.","Load channels before refreshing the guide.");return;}
 const counts=new Map();for(const raw of target){const r=enriched(raw);if(r.country)counts.set(r.country,(counts.get(r.country)||0)+1);}
 const chosen=mode==="us"?"US":country||(mode==="world"?directoryCountry:"");
 const top=chosen?[chosen]:[...counts].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).filter(x=>regionalGuides[x]).slice(0,3);
 const localGuide=target.some(row=>row.kind==="atsc");
 const localSources=isWichitaAntenna()?["https://vcicio.github.io/US-EPG/states/KS.xml.gz",...localBroadcastGuideSources]:localBroadcastGuideSources;
 const freeSources=["https://raw.githubusercontent.com/acidjesuz/EPGTalk/master/FreeTV_guide.xml.gz","https://i.mjh.nz/PlutoTV/us.xml.gz","https://i.mjh.nz/SamsungTVPlus/us.xml.gz","https://i.mjh.nz/Plex/us.xml.gz"],usSources=["https://raw.githubusercontent.com/acidjesuz/EPGTalk/master/US_guide.xml.gz"];
 const urls=localGuide?[...new Set([...localSources,...usSources,...guideSources,...(mode==="all"?freeSources:[]),...top.map(x=>regionalGuides[x]).filter(Boolean)])].slice(0,10):[...new Set([...guideSources,...top.map(x=>regionalGuides[x]),...(top.includes("US")||mode==="free"?[...usSources,...freeSources]:[])].filter(Boolean))].slice(0,10);
 if(!urls.length){if(force)report("Select a supported country or enter a free XMLTV guide URL.","Выберите поддерживаемую страну или введите адрес бесплатной телепрограммы.");return;}
 const rev=serial,atMode=mode,atCountry=country,atPage=guidePage,atKey=guidePageKey;for(const url of urls){if(!epoch(rev)||!tvActive()||mode!==atMode||country!==atCountry||guidePage!==atPage||guidePageKey!==atKey)break;await fetchGuide(url,force);if(guideTargetRows().every(row=>programRows(enriched(row)).some(p=>p.end>Date.now()/1000)))break;}
 if(epoch(rev)&&tvActive()&&mode===atMode&&country===atCountry&&guidePage===atPage&&guidePageKey===atKey){const rows=guideTargetRows(),covered=rows.filter(row=>programRows(enriched(row)).some(p=>p.end>Date.now()/1000)).length;report("Programme guide: "+covered+" of "+rows.length+" selected channels have current or upcoming listings."+ (covered<rows.length?" Unmatched listings are unavailable.":""),"Programme guide refreshed.");}

}
async function remotePlaylist(value,worldMode,chosen=""){
 const url=validURL(value);if(!url||busy)return;
 const rev=serial;setBusy(true);report("Loading free channel directory…","Загрузка бесплатного списка каналов…");
 try{
  const data=await bridge.liveTvResource(url,"playlist");if(!epoch(rev))return;
  if(/#EXT-X-(?:TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(data.text)){setBusy(false);await play({kind:"url",url,name:new URL(url).hostname});return;}
  readGuideHeader(data.text);const rows=parsePlaylist(data.text,validURL(data.url)||url);
  if(!rows.length)throw Error("Empty playlist");
  if(worldMode){directory=rows.map(x=>chosen&&!x.country?{...x,country:chosen}:x);directoryCountry=chosen;mode="world";country=chosen;render();}
  else{imported=[...new Map([...imported,...rows].map(x=>[x.url,x])).values()].slice(0,3000);write(keys.playlist,imported);showAll();}
  report("Channels loaded: "+rows.length,"Каналов загружено: "+rows.length);void enrichCatalog();
 }catch(_){if(epoch(rev))report("Channel directory unavailable.","Список каналов недоступен.");}
 finally{setBusy(false);}
}

const builtinCacheKey=id=>"dk-kinehall.live.builtin.v1."+id+(id==="state"?"."+selectedState:"");
async function loadBuiltin(id,force=false){
 if(!builtin||builtinLoading.has(id))return;
 const stateAtStart=selectedState,source=id==="state"?builtin.stateSource(stateAtStart):builtin.sources[id];
 if(!source)return;
 const key=builtinCacheKey(id),cache=id==="worldwide"?null:read(key,null);
 if(cache&&Array.isArray(cache.rows)&&cache.rows.length<=4500){
  builtinRows[id]=cache.rows.filter(x=>x&&x.kind==="url"&&validURL(x.url)&&typeof x.name==="string").map(x=>({...x,sourceId:source.id,region:source.region||""}));
  metroTVAt=0;if(tvActive())render();
 }
 if(!builtin.due(builtinAt.get(id)||cache?.at,force)&&builtinRows[id].length){builtinAt.set(id,builtinAt.get(id)||cache.at);return;}
 builtinLoading.add(id);
 try{
  const data=await bridge.liveTvResource(source.url,"playlist",[]);
  readGuideHeader(data.text);
  if(/#EXT-X-(?:TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(data.text))throw Error("Media manifest, not a channel list");
  const rows=builtin.decorate(parsePlaylist(data.text,validURL(data.url)||source.url),source);
  if(!rows.length)throw Error("Empty directory");
  if(id==="state"&&stateAtStart!==selectedState)return;
  builtinRows[id]=rows;builtinAt.set(id,Date.now());metroTVAt=0;if(id!=="worldwide")write(key,{at:Date.now(),rows:rows.slice(0,4500)});
  if(tvActive())render();
 }catch(_){
  if(active&&!builtinRows[id].length&&(mode==="us"||mode==="free"))report("Public "+source.name+" directory unavailable; saved channels still work.","Список "+source.name+" недоступен; избранные каналы сохранены.");
 }finally{builtinLoading.delete(id);if(id==="state"&&selectedState&&stateAtStart!==selectedState&&active)void loadBuiltin("state");}
}
function ensureBuiltins(){
 if(!tvActive())return;
 if(builtinSequence)return builtinSequence;
 const rev=serial;
 builtinSequence=(async()=>{for(const id of ["us","state","free","worldwide"]){if(!epoch(rev)||!tvActive())return;if(id!=="state"||selectedState)await loadBuiltin(id);}if(epoch(rev)&&tvActive()){void autoGuide();void enrichCatalog();}})().finally(()=>{builtinSequence=null;if(tvActive()&&serial!==rev)void ensureBuiltins();});
 return builtinSequence;
}
function showUS(){
 clearWork();mode="us";country="";
 const select=el("select","dk-live-input"),all=el("option","",tr("All U.S. states","Все штаты США"));all.value="";select.append(all);
 for(const [code,name] of Object.entries(builtin?.states||{})){const option=el("option","",name);option.value=code;select.append(option);}
 select.value=selectedState;select.setAttribute("aria-label",tr("State or territory","Штат или территория"));
 select.addEventListener("change",()=>{selectedState=select.value;write(keys.state,selectedState);builtinRows.state=[];render();if(selectedState)void loadBuiltin("state");});
 workspace.append(el("span","dk-live-muted",tr("Public U.S. channels without playlist setup.","Открытые каналы США без настройки списков.")),select);
 render();if(!startupTimer)ensureBuiltins();
}
function showFree(){clearWork();mode="free";country="";workspace.append(el("span","dk-live-muted",tr("Free public channel listings; some streams are region-limited.","Списки бесплатных каналов; некоторые потоки ограничены по региону.")));render();ensureBuiltins();}
function showMine(){clearWork();mode="mine";country="";workspace.append(button("Import Playlist","Импорт списка",importPlaylist),button("Open Network Stream","Открыть сетевой поток",direct),button("Discover Streams","Поиск потоков",()=>void discover()));render();}
function refreshChannels(){
 if(busy)return;
 if(mode==="world"){const chosen=country||directoryCountry;void remotePlaylist("https://iptv-org.github.io/iptv/"+(chosen?"countries/"+chosen.toLowerCase()+".m3u":"index.m3u"),true,chosen);}
 else if(mode==="antenna")scanTuners();
 else if(mode==="mine")importPlaylist();
 else if(["virtual","radio"].includes(mode))void loadVirtual();
 else if(mode==="all"){void loadVirtual();void loadAllAntenna();void (async()=>{await ensureBuiltins();await loadBuiltin("worldwide",true);void enrichCatalog();void autoGuide(true);})();}
 else{checks.clear();void (async()=>{const rev=serial;for(const id of ["us","state","free"]){if(!epoch(rev)||!tvActive())return;if(id!=="state"||selectedState)await loadBuiltin(id,true);}if(epoch(rev)&&tvActive())void enrichCatalog();})();}
}

function world(){
 clearWork();mode="world";country=directoryCountry;
 const select=el("select","dk-live-input"),all=el("option","",tr("All countries","Все страны"));all.value="";select.append(all);
 const countries=new Set([...("US GB CA AU NZ DE FR ES IT RU UA PL BR MX AR IN PK SA AE EG TR JP KR CN NL BE SE NO FI DK IE CH AT GR PT RO ZA NG KE MA TN DZ IQ IR IL ID MY PH TH VN SG CZ SK HU BG HR RS BA SI LT LV EE IS LU MT CY GE AM AZ KZ UZ BD LK NP CL CO PE VE EC UY PY BO CR PA DO CU JM TT").split(" "),...imported.map(x=>x.country).filter(Boolean)]);
 for(const c of [...countries].sort()){const opt=el("option","",countryLabel(c));opt.value=c;select.append(opt);}
 select.value=country;
 const load=()=>{if(busy){select.value=country;return;}const chosen=select.value;const url="https://iptv-org.github.io/iptv/"+(chosen?"countries/"+chosen.toLowerCase()+".m3u":"index.m3u");void remotePlaylist(url,true,chosen);};
 select.addEventListener("change",()=>{if(busy){select.value=country;return;}country=select.value;render();load();});
 workspace.append(select,button("Refresh Free Channels","Обновить бесплатные каналы",load),button("Refresh Free Guide","Обновить бесплатную телепрограмму",()=>void autoGuide(true)));render();
 if(!country){void ensureBuiltins();}else if(!directory.length&&!busy)load();else void enrichCatalog();
}
function showSaved(){clearWork();mode="saved";render();void autoGuide();}

async function refreshRadioFolders(){
 if(!active||mode!=="radio"||radioRefreshBusy||!bridge.virtualTV)return;
 radioRefreshBusy=true;
 try{const rev=await bridge.virtualTV("radio-folder-revision");if(active&&mode==="radio"&&Number.isFinite(rev)&&rev!==virtualState?.radioRevision)await loadVirtual();}catch(_){}finally{radioRefreshBusy=false;}
}
async function loadVirtual(){
 if(!bridge.virtualTV||!active||!["radio","virtual","all"].includes(mode))return;
 const scope=mode==="radio"?"radio":"tv",rev=serial,atMode=mode;
 if(virtualPending.has(scope))return virtualPending.get(scope);
 const pending=(async()=>{try{
  if(atMode==="virtual"||atMode==="all"){
   const lineup=await bridge.virtualTV("tv-lineup");if(!epoch(rev)||mode!==atMode)return;
   if(!virtualState||virtualState.scope!=="tv"||virtualState.guidePending){virtualState=lineup;virtualRows=lineup.rows;virtualPrograms=new Map();render();paintVirtualList();}
   if(atMode==="virtual")report("Checking local media and preparing the My TV guide…","Checking local media and preparing the My TV guide…");
  }
  const state=await bridge.virtualTV("status",scope);
  if(!epoch(rev)||mode!==atMode)return;
  virtualState=state;virtualRows=Array.isArray(state.rows)?state.rows:[];virtualPrograms=new Map(Array.isArray(state.programs)?state.programs:[]);
  render();paintVirtualList();if(atMode==="radio"&&notice?.textContent.startsWith("My Radio unavailable:"))report("","");if(atMode==="virtual")report(state.rows.length+" My TV channels · "+state.catalogCount+" indexed media files","My TV guide ready");
 }catch(error){if(epoch(rev)&&mode===atMode)report((scope==="radio"?"My Radio":"My TV")+" unavailable: "+String(error?.message||error).slice(0,150),"Local channel guide unavailable");}})().finally(()=>{virtualPending.delete(scope);if(active&&mode===atMode&&serial!==rev)void loadVirtual();});
 virtualPending.set(scope,pending);return pending;
}
async function editRotation(channel){
 const dialog=el("dialog","dk-collection-dialog dk-rotation-editor"),header=el("h2","",channel.number+" · "+channel.name+" — Programme Rotation"),note=el("p","dk-live-muted","Choose individual titles or episodes from your indexed library. Changes never delete media."),controls=el("div","dk-virtual-editor"),list=el("div","dk-rotation-results"),msg=el("p","dk-live-muted");msg.setAttribute("role","status");
 const select=(items,label)=>{const node=el("select","dk-live-input");node.setAttribute("aria-label",label);for(const [v,t] of items){const option=el("option","",t);option.value=v;node.append(option);}return node;};
 const source=select([["hybrid","Hybrid"],["automatic","Automatic"],["manual","Manual only"]],"Rotation source"),order=select([["shuffle","Shuffle"],["sequential","Sequential"]],"Programme order"),kind=select([["","All media"],["movie","Movies"],["tv","TV episodes"]],"Media type"),query=makeInput("search","Search movie, series or episode","Search catalogue"),selected=el("input");selected.type="checkbox";const label=el("label","");label.append(selected,el("span",""," Show assigned / excluded only"));
 const close=button("Close","Close",()=>dialog.close()),save=button("Save Rotation","Save Rotation",async()=>{save.disabled=true;try{const state=await bridge.virtualTV("rotation-save",{id:channel.id,mode:source.value,order:order.value,ids:[...included],excluded:[...excluded]});virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);paintVirtualList();render();dialog.close();report("Rotation saved.","Rotation saved");}catch(e){msg.textContent=String(e.message||e);}finally{save.disabled=false;}});
 let included=new Set(channel.rotation?.ids||[]),excluded=new Set(channel.rotation?.excluded||[]),offset=0,rev=0,timer=null;
 source.value=channel.rotation?.mode||"hybrid";order.value=channel.rotation?.order||"shuffle";
 const previous=button("Previous","Previous",()=>{offset=Math.max(0,offset-80);void load();}),next=button("Next","Next",()=>{offset+=80;void load();});
 async function load(){const ticket=++rev;try{const result=await bridge.virtualTV("rotation-search",{id:channel.id,query:query.value,kind:kind.value,offset,selected:selected.checked,selectedIds:selected.checked?[...new Set([...included,...excluded])]:[]});if(ticket!==rev||!dialog.open)return;list.replaceChildren();for(const row of result.rows){const line=el("div","dk-rotation-row"),title=el("strong","",row.kind==="tv"?[row.series,"S"+String(row.season).padStart(2,"0")+"E"+String(row.episode).padStart(2,"0"),row.title].join(" · "):row.title+(row.year?" ("+row.year+")":"")),choice=select([["default","Automatic / not assigned"],["include","Include"],["exclude","Exclude"]],"Rotation action for "+row.title);choice.value=excluded.has(row.id)?"exclude":included.has(row.id)?"include":"default";choice.onchange=()=>{included.delete(row.id);excluded.delete(row.id);if(choice.value==="include")included.add(row.id);if(choice.value==="exclude")excluded.add(row.id);msg.textContent=included.size+" manual additions · "+excluded.size+" exclusions";};line.append(title,choice);list.append(line);}previous.disabled=offset===0;next.disabled=offset+80>=result.total;msg.textContent=(result.total?offset+1:0)+"–"+Math.min(offset+80,result.total)+" of "+result.total+" results · "+included.size+" additions · "+excluded.size+" exclusions";}catch(e){if(ticket===rev)msg.textContent=String(e.message||e);}}
 function refresh(){offset=0;clearTimeout(timer);timer=setTimeout(()=>void load(),180);}
 query.oninput=refresh;kind.onchange=refresh;selected.onchange=refresh;
 controls.append(source,order,query,kind,label);const nav=el("div","dk-rotation-nav");nav.append(previous,next,save,close);dialog.append(header,note,controls,list,msg,nav);document.body.append(dialog);dialog.addEventListener("close",()=>{rev++;clearTimeout(timer);dialog.remove();},{once:true});dialog.showModal();void load();
}
function editRadioStation(channel){
 const dlg=el("dialog","dk-collection-dialog dk-radio-editor"),title=el("h2","","Edit Radio Station"),name=makeInput("text","Station name","Station name"),number=makeInput("number","Station number","Station number"),feedback=el("p","dk-live-muted"),actions=el("div","dk-rotation-nav");
 name.value=channel.name;name.maxLength=80;number.value=channel.number;number.min="1";number.max="999999";number.step="1";
 const save=button("Save","Save",async()=>{save.disabled=true;try{const state=await bridge.virtualTV("radio-edit",{id:channel.id,name:name.value,number:number.value});virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);paintVirtualList();render();dlg.close();}catch(e){feedback.textContent=String(e.message||e);}finally{save.disabled=false;}});
 const close=button("Cancel","Cancel",()=>dlg.close());actions.append(save,close);
 dlg.append(title,el("p","dk-live-muted","The existing station folder and recordings stay where they are."),el("label","","Station name"),name,el("label","","Channel number"),number,feedback,actions);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal();
}
function paintRadioTabs(){
 if(!radioTabs||mode!=="radio")return;
 const networks=[...new Set((virtualState?.channels||[]).filter(c=>c.kind==="radio").map(c=>c.network||"Personal Radio"))].sort();
 if(virtualState?.scope==="radio"&&radioNetworkFilter&&!["@favorites","@amfm","World Radio",...networks].includes(radioNetworkFilter))radioNetworkFilter="";
 radioTabs.replaceChildren();radioCompactFilters?.replaceChildren();radioExtraFilters?.replaceChildren();const autoplay=button("Home autoplay: "+(metroRadioAutoplay()?"On":"Off"),"Automatically play the station selected on Home",()=>{write(metroRadioAutoplayKey,!metroRadioAutoplay());paintRadioTabs();},"dk-live-small dk-radio-autoplay");autoplay.setAttribute("aria-pressed",String(metroRadioAutoplay()));radioTabs.append(autoplay);for(const [id,label] of [["","All Stations"],["World Radio","World Radio"],["@favorites","Favourites"],...networks.filter(n=>n!=="World Radio").map(n=>[n,n]),["@amfm","AM / FM"]]){const b=button(label,label,()=>{radioNetworkFilter=id;radioCountry=radioRegion=radioGenre=radioLanguage=radioDecade="";write("dk-kinehall.radio.network.v1",id);guideSelected=null;guideShift=0;categoryFilter="";languageFilter="";search.value="";render();paintVirtualList();if(id==="@amfm")openRadioSettings();},"dk-live-small");b.setAttribute("aria-pressed",String(id===radioNetworkFilter));radioTabs.append(b);}
 const filter=(label,value,choices,set)=>{const s=el("select","dk-live-input");s.setAttribute("aria-label",label);for(const [id,name] of [["",label],...choices]){const o=el("option","",name);o.value=id;s.append(o);}s.value=value;s.onchange=()=>{set(s.value);render();};(["All countries","All regions","All genres"].includes(label)?radioCompactFilters:radioExtraFilters)?.append(s);};
 const pool=worldRadioRows,values=(rs,fn)=>[...new Set(rs.flatMap(fn).filter(Boolean))].sort().map(x=>[x,x]);
 if(!radioNetworkFilter||radioNetworkFilter==="World Radio"){filter("All countries",radioCountry,values(pool,r=>[r.country]).map(([x])=>[x,countryLabel(x)]),(x)=>{radioCountry=x;radioRegion="";});filter("All regions",radioRegion,values(pool.filter(r=>!radioCountry||r.country===radioCountry),r=>[r.region]),x=>radioRegion=x);filter("All genres",radioGenre,values(pool,r=>r.categories||[]),x=>radioGenre=x);filter("All languages",radioLanguage,values(pool,r=>r.languages||[]),x=>radioLanguage=x);filter("All decades",radioDecade,["50s","60s","70s","80s","90s","2000s","2010s","2020s"].map(x=>[x,x]),x=>radioDecade=x);radioExtraFilters?.append(button("Clear filters","Clear filters",()=>{radioCountry=radioRegion=radioGenre=radioLanguage=radioDecade="";render();}));}
 if(worldRadioPending)radioExtraFilters?.append(el("span","dk-live-muted","Scanning World Radio catalogue…"));else {const reload=button(worldRadioError?"Retry World Radio":"Scan World Radio","Refresh worldwide radio directory",()=>{void loadWorldRadio(true);paintRadioTabs();});radioExtraFilters?.append(reload);if(worldRadioRows.length){const status=worldRadioRows.length.toLocaleString("en-US")+" directory stations"+(worldRadioStale?" · cached (scan unavailable)":"")+(worldRadioScannedAt?" · last scan "+new Date(worldRadioScannedAt).toLocaleString("en-US"):"");radioExtraFilters?.append(el("span","dk-live-muted",status));}if(worldRadioError)radioExtraFilters?.append(el("span","dk-live-muted",worldRadioError));}
 if(radioNetworkFilter==="GTA Vice City")radioTabs.append(button("Network Source","Network Source",()=>void bridge.virtualTV("radio-network-source","GTA Vice City").catch(e=>report(String(e.message||e),"Source unavailable"))));
 if(radioHardware){radioHardware.hidden=false;if(radioNetworkFilter==="@amfm")radioHardware.open=true;}
}
function paintVirtualList(){
 if(!virtualList)return;
 virtualList.replaceChildren();
 const channels=(virtualState?.channels||[]).filter(c=>(c.kind==="radio")===(mode==="radio")&&(mode!=="radio"||radioMatches(c)));if(mode==="radio"){const byId=new Map(virtualRows.map(r=>[r.id,r]));channels.sort((a,b)=>radioSort(byId.get(a.id)||a,byId.get(b.id)||b));}
 const groups=new Map();
 for(const channel of channels){
  const row=virtualRows.find(x=>x.id===channel.id),line=el("div","dk-virtual-network-row");
  line.append(el("strong","",channel.number+" · "+channel.name),
   el("small","dk-live-muted",(row?.guidePending?"Checking media · ":row?.offAir?"Off Air · ":(row?.count||0)+" indexed titles · ")+(channel.kind==="radio"?"Radio · "+channel.network:"Commercial-free")+
    (row?.estimated?" · programme times may be approximate":"")));
  if(channel.kind==="radio"){
   const art=el("div","dk-radio-manager-art");if(row)attachLogo(art,row);line.prepend(art);if(radioWiki(channel))line.append(button("Station Wiki","Station Wiki",()=>openRadioWiki(channel)));
   const update=async(action,value)=>{try{const state=await bridge.virtualTV(action,value);if(state?.rows){virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);paintVirtualList();render();}}catch(e){report(String(e.message||e),"Station action failed");}};
   const drop=el("div","dk-station-drop","Drop audio or video files here");drop.setAttribute("role","group");drop.setAttribute("aria-label","Import recordings into "+channel.name);drop.addEventListener("dragover",event=>{event.preventDefault();event.stopPropagation();drop.classList.add("dk-drop-active");});drop.addEventListener("dragleave",()=>drop.classList.remove("dk-drop-active"));drop.addEventListener("drop",async event=>{event.preventDefault();event.stopPropagation();drop.classList.remove("dk-drop-active");if(drop.dataset.busy)return;drop.dataset.busy="1";try{const state=await bridge.dropStationMedia(channel.id,Array.from(event.dataTransfer.files));virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);paintVirtualList();render();report("Station recordings imported.","Station recordings imported");}catch(e){report(String(e.message||e),"Station import failed");}finally{delete drop.dataset.busy;}});line.append(drop);
   line.append(button("Open Folder","Open Folder",()=>void update("open-station-folder",channel.id)),button("Add Media","Add Media",()=>void update("import-station-media",{id:channel.id})),button("Rescan Station","Rescan Station",()=>void update("status","radio")),button("Edit Station","Edit Station",()=>editRadioStation(channel)),button("Choose Artwork","Choose Artwork",()=>void update("radio-artwork-pick",channel.id)),button("Reset Artwork","Reset Artwork",()=>void update("radio-artwork-reset",channel.id)));
  }
  if(channel.kind!=="radio"){const art=el("div","dk-radio-manager-art");attachLogo(art,row||{kind:"virtual",name:channel.name,id:channel.id});line.prepend(art);line.append(button("Edit Rotation","Edit Rotation",()=>void editRotation(channel)));}
  line.append(button("Remove","Remove",async()=>{
   if(!confirm("Remove this "+(channel.kind==="radio"?"radio station":"My TV channel")+"? Your original media will not be changed."))return;
   try{const state=await bridge.virtualTV("remove",channel.id);virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);paintVirtualList();render();}
   catch(error){report("Could not remove channel: "+String(error.message||error),"Could not remove channel");}
  }));
  if(mode==="radio"){const network=channel.network||"Personal Radio";let group=groups.get(network);if(!group){group=el("details","dk-radio-group");group.open=true;group.append(el("summary","",network));virtualList.append(group);groups.set(network,group);}group.append(line);}else virtualList.append(line);
 }
 if(!channels.length)virtualList.append(el("p","dk-live-muted","No stations yet. Restore the starter stations or create your own."));
}
function hardwareRadioPanel(){
 const details=el("details","dk-my-tv-management dk-hardware-radio");details.append(el("summary","","AM / FM Radio"));
 const form=el("div","dk-virtual-editor"),device=el("select","dk-live-input"),band=el("select","dk-live-input"),freq=makeInput("number","Frequency","Frequency"),msg=el("p","dk-live-muted"),units=el("small","","MHz");let receivers=[];
 device.setAttribute("aria-label","Radio receiver");band.setAttribute("aria-label","Radio band");freq.setAttribute("aria-label","Frequency");msg.style.gridColumn="1 / -1";
 const option=(v,t)=>{const o=el("option","",t);o.value=v;return o;};
 function syncBand(){const fm=band.value==="FM";freq.min=fm?"87.5":"530";freq.max=fm?"108":"1710";freq.step=fm?"0.1":"10";freq.value=fm?"100.1":"1000";units.textContent=fm?"MHz":"kHz";}
 function syncDevice(){const d=receivers.find(x=>x.id===device.value);band.replaceChildren(...(d?.bands||["FM"]).map(x=>option(x,x)));syncBand();tune.disabled=!d?.ready;}
 const tune=button("Tune Live","Tune Live",async()=>{tune.disabled=true;try{await bridge.virtualTV("radio-hardware-tune",{device:device.value,band:band.value,hz:Math.round(Number(freq.value)*(band.value==="FM"?1000000:1000))});msg.textContent="Receiver sent to Player.";}catch(e){msg.textContent=String(e.message||e);}finally{tune.disabled=!receivers.find(x=>x.id===device.value)?.ready;}});
 async function refresh(){try{const state=await bridge.virtualTV("radio-hardware-status");receivers=state.devices||[];device.replaceChildren(...receivers.map(d=>option(d.id,d.name+(d.ready?"":" (unavailable)"))));if(!receivers.length)device.append(option("","No compatible receiver detected"));syncDevice();msg.textContent=state.note+" Tools: V4L2 "+(state.tools.v4l2?"available":"missing")+", ALSA "+(state.tools.alsa?"available":"missing")+", RTL-SDR "+(state.tools.rtl?"available":"missing")+".";}catch(e){msg.textContent=String(e.message||e);tune.disabled=true;}}
 tune.disabled=true;device.onchange=syncDevice;band.onchange=syncBand;
 form.append(device,band,freq,units,tune,button("Detect Receivers","Detect Receivers",()=>void refresh()),msg);
 details.append(form);details.addEventListener("toggle",()=>{if(details.open)void refresh();});return details;
}
function showVirtual(radio=false){
 if(!radio){serial++;clearTimeout(startupTimer);startupTimer=null;guideFollowup=false;search.value="";report("Loading your saved My TV channels…","Loading your saved My TV channels…");}
 clearWork();mode=radio?"radio":"virtual";syncTabs();country="";categoryFilter="";languageFilter="";search.value="";guideSelected=null;guideShift=0;guideMode=radio?radioView():read("dk-kinehall.live.guide-mode.v1","grid");if(!["grid","list","cards"].includes(guideMode))guideMode=radio?"list":"grid";
 if(virtualState?.scope!==(radio?"radio":"tv")){virtualState=null;virtualRows=[];virtualPrograms=new Map();}
 if(radio){radioRecentKey="";radioRecentShelf=el("section","dk-radio-recent-shelf");radioRecentShelf.hidden=true;workspace.append(radioRecentShelf);radioTabs=el("div","dk-live-tiles dk-radio-network-tabs");radioTabs.setAttribute("aria-label","Radio networks");workspace.append(radioTabs);radioHardware=hardwareRadioPanel();radioSettings=el("dialog","dk-radio-settings");const settingsTitle=el("h2","","Radio Settings"),closeSettings=button("Close","Close",()=>radioSettings?.close());const settingsHead=el("div","dk-radio-settings-head");settingsHead.append(settingsTitle,closeSettings);radioExtraFilters=el("div","dk-radio-extra-filters");radioSettings.append(settingsHead,radioExtraFilters,radioHardware);document.body.append(radioSettings);paintRadioTabs();}
 const management=el("details","dk-my-tv-management");management.append(el("summary","",radio?"Manage My Radio stations":"Manage My TV channels"));
  const controls=el("div","dk-my-tv-controls");management.append(controls);management.open=true;if(radio){radioSettings.append(management);}else{tvManagement=el("dialog","dk-radio-settings dk-tv-management-dialog");const head=el("div","dk-radio-settings-head");head.append(el("h2","","Manage My TV channels"),button("Close","Close",()=>tvManagement?.close()));tvManagement.append(head,management);document.body.append(tvManagement);}
  controls.append(el("p","dk-live-muted",
  radio?"Drop recordings into their station folder or the network folder in Videos/Stations. Completed recordings are detected automatically. Empty stations appear Off Air.":"Automatic and custom rotations. Empty channels appear Off Air."));
 const form=el("form","dk-virtual-editor");
 const name=makeInput("text","Network name (e.g. Classic Westerns)","Network name");
 name.maxLength=80;name.required=true;
 const filter=makeInput("text","Optional title or series keyword","Optional keyword");filter.maxLength=80;
 const kind=el("select","dk-live-input"),era=el("select","dk-live-input");
 for(const [v,t] of [["movie","Movies"],["tv","TV Shows"],["mixed","Movies and TV"]]){const option=el("option","",t);option.value=v;kind.append(option);}
 for(const [v,t] of [["modern","Modern scheduling"],["classic","Classic network"]]){const option=el("option","",t);option.value=v;era.append(option);}
 const add=el("button","dk-live-small","Create Network");add.type="submit";
 form.append(name,kind,era,filter,add);
 form.addEventListener("submit",async event=>{
  event.preventDefault();add.disabled=true;
  try{
   const state=await bridge.virtualTV("create",{name:name.value,kind:kind.value,era:era.value,filter:filter.value});
   virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);name.value="";paintVirtualList();render();
   report("My TV channel created and added to the guide.","My TV channel created");
  }catch(error){report("Cannot create network: "+String(error?.message||error).slice(0,160),"Cannot create network");}
  finally{add.disabled=false;}
 });
 virtualList=el("div","dk-virtual-network-list");
 const restore=button(radio?"Restore default radio stations":"Restore default channels",radio?"Restore default radio stations":"Restore default channels",async()=>{
  restore.disabled=true;
  try{
   const state=await bridge.virtualTV(radio?"restore-radio-presets":"restore-tv-presets");
   virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);
   paintVirtualList();render();report("Default channels restored.","Default channels restored");
  }catch(error){report("Cannot restore channels: "+String(error?.message||error).slice(0,150),"Cannot restore channels");}
  finally{restore.disabled=false;}
 },"dk-live-small");
 const radioForm=el("form","dk-virtual-editor"),stationName=makeInput("text","Station name (e.g. Flash FM)","Station name"),networkName=makeInput("text","Network (e.g. GTA Vice City)","Network");
 stationName.required=true;stationName.maxLength=80;networkName.maxLength=80;
 const createStation=el("button","dk-live-small","Create Station");createStation.type="submit";radioForm.append(stationName,networkName,createStation);
 radioForm.addEventListener("submit",async event=>{event.preventDefault();createStation.disabled=true;try{const state=await bridge.virtualTV("create-radio",{name:stationName.value,network:networkName.value});virtualState=state;virtualRows=state.rows;virtualPrograms=new Map(state.programs);stationName.value="";paintVirtualList();render();report("Station created. Open Folder to drag recordings into it, or choose Add Media.","Station created");}catch(e){report(String(e.message||e),"Cannot create station");}finally{createStation.disabled=false;}});
 controls.append(radio?radioForm:form,restore);
 if(radio){
  const bulk=el("div","dk-virtual-editor"),network=el("select","dk-live-input"),summary=el("div","dk-live-muted"),drop=el("div","dk-station-drop","Drop a folder or completed radio recordings here");
  network.setAttribute("aria-label","Radio network for automatic import");summary.setAttribute("role","status");
  summary.style.gridColumn="1 / -1";summary.style.overflowWrap="anywhere";
  const refreshNetworks=()=>{
   const current=network.value,networks=[...new Set((virtualState?.channels||[]).filter(c=>c.kind==="radio").map(c=>c.network))].sort();
   network.replaceChildren();for(const n of networks){const o=el("option","",n);o.value=n;network.append(o);}
   network.value=networks.includes(current)?current:networks.includes("GTA V")?"GTA V":networks[0]||"";
  };
  let busy=false;
  const run=async files=>{
   if(busy)return;refreshNetworks();if(!network.value){report("No radio networks available","No radio networks available");return;}
   busy=true;choose.disabled=true;network.disabled=true;drop.dataset.busy="1";summary.textContent="Importing completed recordings without modifying originals…";
   try{
    const response=files?await bridge.dropRadioFolder(network.value,files):await bridge.virtualTV("bulk-radio-folder",{network:network.value});
    if(response.canceled){summary.textContent="Import cancelled.";return;}
    const r=response.result;virtualState=response.state;virtualRows=virtualState.rows;virtualPrograms=new Map(virtualState.programs);
    if(mode==="radio"){paintVirtualList();render();}
    summary.replaceChildren(el("strong","",r.imported.length+" imported · "+r.existing.length+" existing · "+r.unmatched.length+" unmatched · "+r.skipped.length+" skipped"));
    for(const [label,items] of [["Imported",r.imported],["Already present",r.existing],["Unmatched",r.unmatched],["Skipped",r.skipped]])if(items.length){
     const detail=el("details","");detail.append(el("summary","",label+" ("+items.length+")"));const list=el("ul","");
     for(const item of items)list.append(el("li","",item.name+(item.station?" → "+item.station:"")+(item.reason?" — "+item.reason:"")));
     detail.append(list);summary.append(detail);
    }
    if(r.limited)summary.append(el("p","","Import limit reached. Select a smaller folder to import the remainder."));
   }catch(e){summary.textContent="Import failed: "+String(e.message||e);}finally{busy=false;choose.disabled=false;network.disabled=false;delete drop.dataset.busy;}
  };
  const choose=button("Import Radio Folder","Import Radio Folder",()=>void run(null));
  network.addEventListener("focus",refreshNetworks);drop.setAttribute("role","group");
  drop.addEventListener("dragover",e=>{e.preventDefault();e.stopPropagation();if(!busy)drop.classList.add("dk-drop-active");});
  drop.addEventListener("dragleave",()=>drop.classList.remove("dk-drop-active"));
  drop.addEventListener("drop",e=>{e.preventDefault();e.stopPropagation();drop.classList.remove("dk-drop-active");if(!busy)void run(Array.from(e.dataTransfer.files));});
  refreshNetworks();bulk.append(el("strong","","Automatic radio import"),network,choose,drop,summary);controls.append(bulk);
 }
 controls.append(virtualList,el("p","dk-live-muted","Commercial-free broadcasting. Original recordings remain intact."));
 paintVirtualList();render();void loadVirtual();if(radio){void loadWorldRadio();paintRadioTabs();}
}

const icons={us:"🇺🇸",free:"📡",world:"🌍",scan:"📺",saved:"☆",mine:"+",virtual:"📼",radio:"♫"};
function makeTile(key,en,russian,fn){const b=button(en,russian,fn,"dk-live-tile dk-live-"+key);const label=el("span","",b.textContent);b.replaceChildren(el("span","dk-live-icon",icons[key]),label);return b;}
function init(){
 if(panel)return;
 panel=el("section","dk-live-panel");panel.id="liveTvPanel";panel.hidden=true;panel.setAttribute("role","tabpanel");
 const top=el("div","dk-live-toolbar"),title=el("h2","",tr("Live TV","Прямой эфир")),tiles=el("div","dk-live-tiles");
 tiles.append(makeTile("us","U.S. TV","ТВ США",showUS),makeTile("free","Free TV","Бесплатное ТВ",showFree),makeTile("world","World TV","Мировое телевидение",world),makeTile("scan","Antenna TV","Эфирное ТВ",scanTuners),makeTile("saved","Saved Channels","Избранные каналы",showSaved),makeTile("mine","Imported Channels","Мои каналы",showMine),makeTile("virtual","My TV","My TV",()=>showVirtual(false)));
 top.append(title,tiles);workspace=el("div","dk-live-workspace");notice=el("p","dk-live-notice");notice.setAttribute("role","status");
 const guideBar=el("div","dk-live-guidebar");heading=el("h2","",tr("Channel Guide","Телепрограмма"));search=makeInput("search","Search channels","Поиск каналов");search.id="dkLiveSearch";search.addEventListener("input",render);let guideSearchTimer;search.addEventListener("input",()=>{clearTimeout(guideSearchTimer);if(tvActive())guideSearchTimer=setTimeout(()=>{if(tvActive())void autoGuide();},750);});
 const cat=el("select","dk-live-input"),lang=el("select","dk-live-input");filters={cat,lang};
 cat.setAttribute("aria-label",tr("Category","Категория"));lang.setAttribute("aria-label",tr("Language","Язык"));
 cat.addEventListener("change",()=>{categoryFilter=cat.value;render();});lang.addEventListener("change",()=>{languageFilter=lang.value;render();});
 const available=el("input");available.type="checkbox";const availabilityLabel=el("label","dk-live-small");availabilityLabel.append(available,el("span","",tr("Responding sources (not guaranteed)","Отвечающие источники (без гарантии)")));
 available.addEventListener("change",()=>{availableOnly=available.checked;render();});
 const gridChoice=button("Grid Guide","Таблица",()=>{if(mode==="radio")return;guideMode="grid";write("dk-kinehall.live.guide-mode.v1",guideMode);render();}),
  cardsChoice=button("Channel Cards","Карточки",()=>{guideMode="cards";write(mode==="radio"?radioViewKey:"dk-kinehall.live.guide-mode.v1",guideMode);render();}),
  listChoice=button("Channel List","Channel List",()=>{guideMode="list";write(mode==="radio"?radioViewKey:"dk-kinehall.live.guide-mode.v1",guideMode);render();});
 gridChoice.classList.add("dk-guide-view-mode");cardsChoice.classList.add("dk-guide-view-mode","dk-shared-view-choice");listChoice.classList.add("dk-guide-view-mode","dk-shared-view-choice");for(const [b,markup,label] of [[cardsChoice,"<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/></svg>","Card view"],[listChoice,"<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01\"/></svg>","List view"]]){b.innerHTML=markup;b.title=label;b.setAttribute("aria-label",label);}gridChoice.dataset.guideView="grid";cardsChoice.dataset.guideView="cards";listChoice.dataset.guideView="list";
 guideSource=el("select","dk-live-input");guideSource.setAttribute("aria-label","Channel source");for(const [id,label] of [["all","All sources"],["Antenna","Antenna"],["IPTV","IPTV"],["My TV","My TV"]]){const o=el("option","",label);o.value=id;guideSource.append(o);}
 guideSource.addEventListener("change",()=>{allSource=guideSource.value;categoryFilter="";languageFilter="";render();void autoGuide();});
 guidePager=el("div","dk-guide-pager");const turnPage=delta=>{guidePage=Math.max(0,Math.min(guidePages-1,guidePage+delta));guideSelected=null;const old=grid.querySelector(".dk-classic-rows");if(old)old.scrollTop=0;grid.scrollTop=0;render();if(tvActive())void autoGuide();};
 const pagerArrow=(label,markup,fn)=>{const b=button("","",fn,"dk-live-small dk-page-arrow");b.innerHTML=markup;b.title=label;b.setAttribute("aria-label",label);return b;};const pageLabel=button("","",()=>{const dlg=el("dialog","dk-radio-settings dk-page-jump"),form=el("form","dk-page-jump-form"),field=el("input","dk-live-input");field.type="number";field.min="1";field.max=String(guidePages);field.step="1";field.required=true;field.value=String(guidePage+1);field.setAttribute("aria-label","Page number");const go=el("button","dk-live-small","Go");go.type="submit";form.append(el("label","","Jump to page (1–"+guidePages+")"),field,go,button("Cancel","Cancel",()=>dlg.close()));form.onsubmit=e=>{e.preventDefault();if(!field.checkValidity())return;const n=Number(field.value);dlg.close();turnPage(n-1-guidePage);};dlg.append(form);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal();field.focus();field.select();},"dk-page-label");pageLabel.append(el("strong",""),el("span",""));guidePager.append(pagerArrow("First page","<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m11 17-5-5 5-5m7 10-5-5 5-5\"/></svg>",()=>turnPage(-guidePage)),pagerArrow("Previous page","<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m15 18-6-6 6-6\"/></svg>",()=>turnPage(-1)),pageLabel,pagerArrow("Next page","<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m9 18 6-6-6-6\"/></svg>",()=>turnPage(1)),pagerArrow("Last page","<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m6 17 5-5-5-5m7 10 5-5-5-5\"/></svg>",()=>turnPage(guidePages-1-guidePage)));guideCoverage=el("span","dk-live-muted dk-guide-coverage");
 const allChannels=button("All Channels","All Channels",()=>{clearWork();showAll();}),recentChannels=button("Recent Channels","Recent Channels",()=>{clearWork();mode="recent";render();});tiles.prepend(allChannels,recentChannels);for(const [b,id] of [[allChannels,"all"],[recentChannels,"recent"]])b.classList.add("dk-live-tile","dk-live-"+id);
 tvSettings=el("dialog","dk-radio-settings dk-tv-settings");const settingsHead=el("div","dk-radio-settings-head");settingsHead.append(el("h2","","TV Settings"),button("Close","Close",()=>tvSettings.close()));const actions=el("div","dk-tv-settings-actions");actions.append(button("Import TV Guide","Import TV Guide",()=>{tvSettings.close();importGuide();}),button("Refresh Channels","Refresh Channels",()=>{tvSettings.close();refreshChannels();}),button("Channel Scanner","Channel Scanner",()=>{tvSettings.close();openChannelScanner();}),button("Refresh Guide","Refresh Guide",()=>{if(mode==="virtual"||mode==="radio")void loadVirtual();else if(mode==="all"){void loadVirtual();void autoGuide(true);}else void autoGuide(true);}),cat,lang,availabilityLabel,guideSource,guideCoverage);tvSettings.append(settingsHead,actions);document.body.append(tvSettings);radioCompactFilters=el("div","dk-radio-compact-filters");radioCompactFilters.setAttribute("aria-label","Radio filters");guideBar.append(heading,radioCompactFilters,gridChoice,cardsChoice,listChoice,guidePager);
 const searchRow=el("div","dk-live-page-search");radioSettingsButton=button("⚙ Radio Settings","Radio Settings",openRadioSettings,"dk-radio-settings-button");radioSettingsButton.hidden=true;tvSettingsButton=button("TV Settings","TV Settings",openTVSettings,"dk-radio-settings-button");tvManageButton=button("Manage My TV","Manage My TV",()=>{if(!tvManagement)showVirtual(false);paintVirtualList();if(tvManagement&&!tvManagement.open)tvManagement.showModal();},"dk-radio-settings-button");tvManageButton.hidden=true;searchRow.append(search,tvManageButton,tvSettingsButton,radioSettingsButton);grid=el("div","dk-live-grid");
 guideVideoBar=el("section","dk-guide-video-bar");guideVideoBar.hidden=true;guideVideoSlot=el("div","dk-guide-video-slot");guideVideoSlot.append(el("span","","LIVE TV"));const info=el("div","dk-guide-video-info");guideVideoTitle=el("strong","","Live TV");guideVideoStatus=el("span","dk-guide-video-status","Choose a channel to watch while browsing the guide.");const actionsMini=el("div","dk-guide-video-actions");guideVideoFull=button("Full Player","Full Player",()=>{guideVideoBoundsKey="";void bridge.showPlayer?.();});guideVideoFull.disabled=true;guideVideoStop=button("Stop","Stop",()=>void bridge.metroStopPlaying?.().then(()=>refreshStationStatus()));guideVideoStop.disabled=true;guideVideoLocate=button("Find playing channel","Find playing channel",centerTuned);guideVideoLocate.disabled=true;guideVideoOnDemand=button("On demand","On demand",()=>void bridge.metroOnDemand?.());guideVideoOnDemand.disabled=true;actionsMini.append(guideVideoFull,guideVideoOnDemand,guideVideoStop,guideVideoLocate);info.append(guideVideoTitle,guideVideoStatus,actionsMini);guideVideoBar.append(guideVideoSlot,info);radioMini=el("section","dk-radio-mini");radioMini.hidden=true;radioMini.setAttribute("aria-label","Radio now playing");radioMiniArt=el("div","dk-radio-mini-art");const radioMiniInfo=el("div","dk-radio-mini-info");radioMiniName=el("strong","","Radio");radioMiniSong=el("span","","");radioMiniInfo.append(radioMiniName,radioMiniSong);
 radioMiniOpen=button("Full Player","Full Player",()=>void bridge.showPlayer?.().catch(()=>{}),"dk-radio-mini-action");
 radioMiniStop=button("","",async()=>{if(radioMiniBusy)return;radioMiniBusy=true;try{if(await bridge.metroStopPlaying?.()){radioMiniStopped=true;paintRadioMini(null);}}catch(_){report("Radio control unavailable.","Radio control unavailable.");}finally{radioMiniBusy=false;void refreshStationStatus();}},"icon-btn dk-radio-mini-action dk-radio-transport-icon");paintMiniIcon(radioMiniStop,"stop");radioMiniStop.title="Stop radio";radioMiniStop.setAttribute("aria-label","Stop radio");
 radioMiniStar=button("☆","Favourite station",()=>{const r=allRadioRows().find(r=>r.id===radioMiniState?.radioStationId);if(r)saveRow(r,radioMiniStar);},"dk-radio-mini-action dk-live-save");radioMiniStar.hidden=true;
 const stepRadio=direction=>{if(guideTuneBusy)return;const rows=radioNavRows.filter(r=>!r.offAir&&!r.guidePending),at=rows.findIndex(r=>r.id===radioMiniState?.radioStationId);if(at<0||rows.length<2)return;const next=rows[(at+direction+rows.length)%rows.length];metroGuideTarget={kind:next.internetRadio?"radio":"virtual",value:next.id};render();void play(next,true);};
 radioMiniPrev=button("","",()=>stepRadio(-1),"dk-radio-mini-action dk-radio-transport-icon");
 radioMiniNext=button("","",()=>stepRadio(1),"dk-radio-mini-action dk-radio-transport-icon");
 radioMiniPause=button("","",async()=>{const p=radioMiniState;if(radioMiniBusy||!p?.radioStationId)return;const row=allRadioRows().find(r=>r.id===p.radioStationId);if(!row)return;radioMiniBusy=true;try{radioMiniStopped=false;await play(row,true);}finally{radioMiniBusy=false;void refreshStationStatus();}},"icon-btn dk-radio-mini-action dk-radio-transport-icon");
 for(const [b,name,label] of [[radioMiniPrev,"previous","Previous station"],[radioMiniPause,"play","Start radio"],[radioMiniNext,"next","Next station"]]){b.classList.add("icon-btn");paintMiniIcon(b,name);b.title=label;b.setAttribute("aria-label",label);}
 radioMiniPrev.disabled=radioMiniPause.disabled=radioMiniNext.disabled=true;
 const left=el("div","dk-radio-mini-left"),transport=el("div","transport dk-radio-mini-transport"),right=el("div","extras dk-radio-mini-right"),timeline=el("div","seek-row dk-radio-mini-seek"),controlRow=el("div","buttons-row dk-radio-mini-controls");radioMiniElapsed=el("time","","LIVE");radioMiniDuration=el("time","","LIVE");radioMiniSeek=el("input","range");radioMiniSeek.type="range";radioMiniSeek.min="0";radioMiniSeek.max="1000";radioMiniSeek.value="0";radioMiniSeek.disabled=true;radioMiniSeek.setAttribute("aria-label","Radio broadcast progress (read only)");const track=el("div","seek-track");track.append(radioMiniSeek);timeline.append(radioMiniElapsed,track,radioMiniDuration);
 radioMiniVolume=button("","",()=>{const p=radioMiniState;if(!p||radioMiniStopped)return;const level=Number(radioVolumeRange.value)||0;if(level)radioMiniMuteRestore=level;radioVolumeRange.value=String(level?0:Math.min(Number(radioVolumeRange.max),radioMiniMuteRestore));radioVolumeRange.dispatchEvent(new Event("input"));},"icon-btn dk-radio-mini-action dk-radio-volume-icon");paintMiniIcon(radioMiniVolume,"volume");radioMiniVolume.setAttribute("aria-label","Volume");
 radioVolumePanel=el("div","volume dk-radio-inline-volume");radioVolumeRange=el("input","range");radioVolumeRange.type="range";radioVolumeRange.min="0";radioVolumeRange.max="200";radioVolumeRange.step="1";radioVolumeRange.setAttribute("aria-label","Radio volume");radioVolumeValue=el("output","","100%");radioVolumePanel.append(radioMiniVolume,radioVolumeRange,radioVolumeValue);
 let pendingVolume=null;const flushVolume=async()=>{if(radioVolumeBusy)return;radioVolumeBusy=true;try{while(pendingVolume){const request=pendingVolume;pendingVolume=null;if(radioMiniState?.radioStationId!==request.station)continue;await bridge.metroRadioVolume?.(request.station,request.level);}}catch(_){report("Radio volume unavailable.","Radio volume unavailable.");}finally{radioVolumeBusy=false;void refreshStationStatus();}};
 radioVolumeRange.addEventListener("input",()=>{const station=radioMiniState?.radioStationId,level=Number(radioVolumeRange.value);radioVolumeValue.textContent=level+"%";radioVolumeRange.style.setProperty("--dk-mini-progress",100*level/Number(radioVolumeRange.max)+"%");if(station){pendingVolume={station,level};void flushVolume();}});
 left.append(radioMiniArt,radioMiniInfo);transport.append(radioMiniPrev,radioMiniPause,radioMiniStop,radioMiniNext);right.append(radioVolumePanel,radioMiniStar,radioMiniOpen);controlRow.append(left,transport,right);radioMini.append(timeline,controlRow);
 panel.append(notice,searchRow,top,workspace,guideVideoBar,guideBar,grid,radioMini);
 $("libraryStatus").after(panel);
 fetch("./assets/channel_logos/manifest.json").then(r=>r.json()).then(m=>{logoFiles=m.files.map(x=>x.name);if(active)render();}).catch(()=>{});
 // File URLs may not support fetch in Chromium; the embedded manifest fallback
 // is generated from the same pinned artwork inventory.
 if(!logoFiles.length)logoFiles=["12.3_Heroes.bmp","12.4_Outlaw.bmp","15.1_K29NL-D.bmp","15.2_QVC.bmp","15.3_HSN2.bmp","15.4_QVC2.bmp","15.5_QVC3.bmp","24.1_FOX.bmp","26.12_SPURS.bmp","26.13_DIVRCTY.bmp","26.14_QUINLEY.bmp","26.8_OAN.bmp","26.9_RAV.bmp","28.2_ESPANOL.bmp","30.1_KSMI-LD.bmp","30.3_Hasbro.bmp","30.4_REVACT.bmp","30.5_Family.bmp","30.6_Revival.bmp","30.7_GLTVii.bmp","33.2_Catchy.bmp","33.3_The365.bmp","33.4_StartTV.bmp","34.1_KFVT-LD.bmp","34.2_KFVT-LD.bmp","34.3_KFVT-LD.bmp","34.4_KFVT-LD.bmp","34.5_KFVT-LD.bmp","34.6_KFVT-LD.bmp","34.7_KFVT-LD.bmp","36.1_ROAR.bmp","36.2_TheNest.bmp","36.3_Charge_.bmp","36.4_TCN.bmp","365blk.bmp","46.1_Univisn.bmp","46.2_Grit.bmp","abc.bmp","action_channel.bmp","biztv.bmp","bounce.bmp","busted.bmp","buzzr.bmp","catchy.bmp","cbn.bmp","cbs.bmp","charge.bmp","comet.bmp","courttv.bmp","cozi.bmp","create.bmp","cw.bmp","daystar.bmp","daystar_espanol.bmp","defy.bmp","divercity.bmp","diya.bmp","family_channel.bmp","fox.bmp","great_american.bmp","greater_love.bmp","grit.bmp","hasbro_legends.bmp","heartland.bmp","heroes.bmp","hsn.bmp","hsn2.bmp","ion.bmp","ion_plus.bmp","jtv.bmp","metv.bmp","moviesphere_gold.bmp","mynetworktv.bmp","nbc.bmp","newsmax.bmp","ntd.bmp","oan.bmp","oan_plus.bmp","outlaw.bmp","oxygen.bmp","pbs.bmp","pbs_kids.bmp","quinnly.bmp","qvc.bmp","qvc2.bmp","qvc3.bmp","rav.bmp","retro.bmp","revival.bmp","roar.bmp","shoplc.bmp","silverspur.bmp","sonlife.bmp","starttv.bmp","tcn.bmp","telemundo.bmp","the_nest.bmp","true_crime.bmp","truecrime.bmp","univision.bmp","weathernation.bmp"];
 new MutationObserver(()=>{if(active)render();}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
 setInterval(()=>{if(active&&(programs.size||broadcastPrograms.size))render();},60000);
 setInterval(()=>void refreshRadioFolders(),10000);
}
function syncTabs(){if(!active)return;for(const id of ["tabMovies","tabTV"])$(id)?.setAttribute("aria-selected","false");$("libraryLiveTV")?.setAttribute("aria-selected",String(mode!=="radio"));$("libraryRadio")?.setAttribute("aria-selected",String(mode==="radio"));panel?.classList.toggle("dk-radio-page",mode==="radio");if(guideVideoBar)guideVideoBar.hidden=mode==="radio";if(mode==="radio")hideGuideVideo();else if(radioMini)radioMini.hidden=true;if(radioSettingsButton)radioSettingsButton.hidden=mode!=="radio";if(search){search.placeholder=mode==="radio"?"Search stations, artists and songs":"Search channels";search.setAttribute("aria-label",search.placeholder);}}
function open(page="tv"){
 window.DKDVR?.close();
 init();active=true;serial++;locateOnOpen=page!=="radio";panel.hidden=false;panel.parentElement.classList.add("dk-live-active");
 
 clearTimeout(startupTimer);startupTimer=null;
 syncTabs();
 if(page!=="radio")guideMode=read("dk-kinehall.live.guide-mode.v1","grid");
 if(page==="radio"){showVirtual(true);}else if(read("dk-kinehall.live.last-local.v1","us")==="virtual"){showVirtual(false);}else{
  const rev=serial;startupTimer=setTimeout(async()=>{startupTimer=null;if(!epoch(rev)||!tvActive())return;await restoreGuide();if(epoch(rev)&&tvActive())void ensureBuiltins();},250);
  if(mode==="radio"||mode==="virtual")mode="us";if(read("dk-kinehall.live.last-local.v1","all")==="all")mode="all";syncTabs();if(mode==="us")showUS();else if(mode==="antenna")scanTuners();else if(mode==="all"||read("dk-kinehall.live.last-local.v1","us")==="all")showAll();else render();
 }
 clearInterval(guideRefreshTimer);clearInterval(stationStatusTimer);clearInterval(guideVideoTimer);guideVideoBoundsKey="";void refreshStationStatus();stationStatusTimer=setInterval(()=>void refreshStationStatus(),1000);guideVideoTimer=setInterval(syncGuideVideo,150);
 guideRefreshTimer=setInterval(()=>{if(active){render();if(mode==="virtual"||mode==="all")void loadVirtual();if(mode!=="radio"&&mode!=="virtual")void autoGuide();}},5*60*1000);
}

function close(){closeRadioPosterMenu();if(radioMini)radioMini.hidden=true;radioMiniState=null;radioMiniLast=null;radioMiniStopped=false;hideGuideVideo();clearInterval(guideVideoTimer);guideVideoTimer=null;guideVideoState=null;guideVideoPending=null;locateOnOpen=false;tunedStationKey="";clearInterval(stationStatusTimer);stationStatusTimer=null;playingStationKey="";metroGuideTarget=null;metroGuideRow=null;if(!active)return;clearTimeout(startupTimer);startupTimer=null;logoObserver?.disconnect();checkObserver?.disconnect();logoQueue=[];for(const job of checkQueue)checkPending.delete(job.url);checkQueue=[];clearInterval(guideRefreshTimer);if(atscRunning){atscCancelled=true;void bridge.liveTvAtscCancel?.().catch(()=>{});}active=false;serial++;if(radioSettings?.open)radioSettings.close();if(tvSettings?.open)tvSettings.close();if(tvManagement?.open)tvManagement.close();panel.hidden=true;panel.parentElement.classList.remove("dk-live-active");$("libraryLiveTV")?.setAttribute("aria-selected","false");$("libraryRadio")?.setAttribute("aria-selected","false");panel.classList.remove("dk-radio-page");}
window.addEventListener("storage",event=>{
 if(event.key!==keys.saved)return;
 saved=read(keys.saved,[]);if(!Array.isArray(saved))saved=[];
 window.dispatchEvent(new Event("dk-favorites-changed"));
 if(!active||mode==="radio")return;
 if(mode==="saved"){render();return;}
 const ids=new Set(saved.map(entryKey));
 for(const card of grid?.querySelectorAll(".dk-live-card[data-station-key]")||[]){
  const star=card.querySelector(".dk-live-save");if(!star)continue;
  const selected=ids.has(card.dataset.stationKey),label=selected?"Remove from saved channels":"Save channel";
  star.textContent=selected?"★":"☆";star.setAttribute("aria-pressed",String(selected));star.setAttribute("aria-label",label);star.title=label;
 }
});
window.addEventListener("dk-radio-favorites-changed",()=>{if(!active||mode!=="radio")return;if(radioNetworkFilter==="@favorites"){render();paintVirtualList();return;}for(const card of grid.querySelectorAll("[data-station-key]")){const row=allRadioRows().find(r=>entryKey(r)===card.dataset.stationKey),star=card.querySelector("[data-radio-star],.dk-live-save");if(row&&star)paintSavedStar(star,row);}});

let metroRadioPending=null,metroGuideTarget=null,metroGuideRow=null;const metroRadioHistory=[];
function matchesMetroGuide(row,target){return target&&(target.kind==="radio"?row.internetRadio&&row.id===target.value:target.kind==="virtual"?row.kind==="virtual"&&row.id===target.value:target.kind==="atsc"?row.kind==="atsc"&&row.device+"|"+row.number===target.value:target.kind==="tuner"?row.kind==="tuner"&&row.id===target.value:row.kind==="url"&&row.url===target.value);}
function revealMetroGuide(target,radio){if(!target?.kind||!target.value){if(radio&&target?.preserveRadio){if(!active||mode!=="radio")$("libraryRadio")?.click();}return;}const keep=radio&&target.preserveRadio===true,snapshot=keep?{page:guidePage,key:guidePageKey,query:search?.value||"",category:categoryFilter,language:languageFilter,available:availableOnly}:null;if(!keep||!active||mode!=="radio")$(radio?"libraryRadio":"libraryLiveTV")?.click();metroGuideTarget=target;metroGuideRow=!radio&&target.kind==="url"?{kind:"url",url:target.value,name:target.name||"Current channel",httpHeaders:target.headers||null}:null;if(keep){if(search)search.value=snapshot.query;categoryFilter=snapshot.category;languageFilter=snapshot.language;availableOnly=snapshot.available;guidePageKey=snapshot.key;guidePage=snapshot.page;render();void loadVirtual();void loadWorldRadio();return;}availableOnly=false;categoryFilter=languageFilter="";if(search)search.value="";if(radio){radioNetworkFilter="";radioCountry=radioRegion=radioGenre=radioLanguage=radioDecade="";write("dk-kinehall.radio.network.v1","");render();void loadVirtual();void loadWorldRadio();}else{clearTimeout(startupTimer);startupTimer=null;allSource="all";showAll(true);void refreshStationStatus();}}
async function metroRadioTile(previous,exclude=[]){
 if(!bridge.virtualTV)return null;
 if(!metroRadioPending)metroRadioPending=Promise.resolve(bridge.virtualTV("status","radio")).catch(()=>null).finally(()=>{metroRadioPending=null;});
 const [state]=await Promise.all([metroRadioPending,loadWorldRadio().catch(()=>{})]);
 const local=(Array.isArray(state?.rows)?state.rows:[]).filter(r=>r.radio&&r.id&&!r.offAir&&!r.guidePending&&Number(r.count)>0),world=worldRadioRows.filter(r=>r.id&&!r.offAir),rows=[...local,...world];
 if(!rows.length)return null;
 const blocked=new Set([previous,...(Array.isArray(exclude)?exclude:[]),...metroRadioHistory]);const fresh=rows.filter(r=>!blocked.has("radio:"+r.id));const pool=fresh.length?fresh:rows.filter(r=>"radio:"+r.id!==previous);const eligible=pool.length?pool:rows;
 const worldPool=eligible.filter(r=>r.internetRadio),localPool=eligible.filter(r=>!r.internetRadio),favourites=eligible.filter(r=>window.DKCollections?.radioHas(r.id)),recentIds=new Set(recent.filter(r=>r.radio).map(r=>r.id)),listened=eligible.filter(r=>recentIds.has(r.id));
 const roll=Math.random(),source=roll<.65&&worldPool.length?worldPool:roll<.8&&localPool.length?localPool:roll<.92&&favourites.length?favourites:listened.length?listened:eligible;
 const row=source[Math.floor(Math.random()*source.length)];const key="radio:"+row.id;metroRadioHistory.push(key);if(metroRadioHistory.length>40)metroRadioHistory.shift();
 let src="",blob=null;try{
 if(row.internetRadio){const url=validURL(row.logo||"");if(url){src=logoCache.get(url)||"";if(!src){const data=await bridge.liveTvResource(url,"logo");if(/^image\/(?:png|jpeg|webp|gif|svg\+xml|avif)$/.test(data.mime)&&typeof data.base64==="string"&&data.base64.length<390000){src="data:"+data.mime+";base64,"+data.base64;logoCache.set(url,src);while(logoCache.size>48)logoCache.delete(logoCache.keys().next().value);}}}}
 else{const cacheKey=[row.id,row.name,row.artworkRevision||""].join(":"),cached=radioArtCache.get(cacheKey);src=cached&&Date.now()-cached.at<cached.ttl?cached.src:await bridge.virtualTV("radio-artwork",row.id);if(validRadioArt(src)){radioArtCache.set(cacheKey,{src,at:Date.now(),ttl:60000});while(radioArtCache.size>128)radioArtCache.delete(radioArtCache.keys().next().value);}}
 const m=/^data:(image\/(?:png|jpeg|webp|gif|svg\+xml|avif));base64,(.+)$/.exec(src);if(m)blob=new Blob([Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))],{type:m[1]});
 }catch(_){}
 if(!blob&&row.internetRadio){const canvas=document.createElement("canvas");canvas.width=canvas.height=256;const ctx=canvas.getContext("2d");if(ctx){ctx.fillStyle="#252329";ctx.fillRect(0,0,256,256);ctx.fillStyle="#a855f7";ctx.font="bold 64px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("♫",128,90);ctx.fillStyle="#fff";ctx.font="bold 19px sans-serif";ctx.fillText(String(row.name).slice(0,23),128,160,230);blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));}}
 return {key,selection:{radio:true,radioStationId:row.id,internetRadio:!!row.internetRadio,name:row.name,music:row.programme?.music||null,radioArtwork:validRadioArt(src)?src:""},blob};
}
let metroTuning=false;
const metroRadioAutoplayKey="dk-kinehall.radio.home-autoplay.v1";
const metroRadioAutoplay=()=>read(metroRadioAutoplayKey,true)!==false;
async function playMetroRadio(selection){
 if(metroTuning||!selection?.radioStationId)return;
 metroTuning=true;
 try{const kind=selection.internetRadio||selection.radioStationId.startsWith("rb:")?"radio":"virtual";revealMetroGuide({kind,value:selection.radioStationId},true);if(metroRadioAutoplay()){await bridge.liveTvPlay(kind,selection.radioStationId,selection.name,selection.radioArtwork||"",[],null,true);report("Station sent to Player.","Station sent to Player.");void refreshStationStatus();}}
 catch(error){const status=document.getElementById("libraryStatus");if(status){status.classList.remove("dk-cinema-idle","dk-scan-quiet");status.classList.add("error");status.textContent="Radio station unavailable: "+String(error?.message||error).slice(0,150);}}
 finally{metroTuning=false;}
}
let metroTVCache=[],metroTVAt=0,metroTVPending=null,metroSourceWarmup=null;const metroTVFailed=new Map();
const rotationStorage=window.DKProfile.key("dk-kinehall.live.rotation.v2");
let rotationState=read(rotationStorage,null);
// Prepare public sources from Home without requiring the guide to be opened.
function warmMetroSources(){
 if(metroSourceWarmup)return metroSourceWarmup;
 const ids=["worldwide","us","free",...(selectedState?["state"]:[])].filter(id=>!builtinLoading.has(id)&&builtin.due(builtinAt.get(id)));
 if(!ids.length)return Promise.resolve();
 metroSourceWarmup=Promise.allSettled(ids.map(id=>loadBuiltin(id))).finally(()=>{metroSourceWarmup=null;});
 return metroSourceWarmup;
}
async function metroTVRows(){
 const warming=warmMetroSources();
 if(!metroTVCache.length&&!builtinRows.worldwide.length)await Promise.race([warming,new Promise(resolve=>setTimeout(resolve,1500))]);
 if(metroTVAt&&Date.now()-metroTVAt<(metroTVCache.length?120000:15000))return metroTVCache;
 if(metroTVPending)return metroTVPending;
 metroTVPending=(async()=>{
  const rows=[];
  try{const state=await bridge.virtualTV("status","tv");for(const c of state.rows||[])if(!c.radio&&!c.offAir&&c.count)rows.push({kind:"virtual",value:c.id,name:c.name});}catch(_){}
  try{const devices=await bridge.liveTvLocalTuners();for(const d of devices.filter(x=>x.accessible).slice(0,4)){const device="adapter"+d.adapter+"/frontend"+d.frontend;try{const state=await bridge.liveTvAtscRun("cached",device);for(const c of state.channels||[])if(c.number&&c.name)rows.push({kind:"atsc",value:device+"|"+c.number,name:c.name});}catch(_){}}}catch(_){}
  for(const c of [...recent,...saved,...imported,...tuner,...builtinRows.us,...builtinRows.state,...builtinRows.free,...builtinRows.worldwide,...directory]){
   if(c.radio||c.offAir||c.kind==="virtual"||c.kind==="atsc")continue;
   if(c.kind==="tuner"&&c.id)rows.push({kind:"tuner",value:c.id,name:c.name});
   else if(validURL(c.url))rows.push({kind:"url",value:c.url,name:c.name||"Live TV",headers:c.httpHeaders||null});
  }
  const seen=new Set();metroTVCache=rows.filter(r=>r.value&&r.name&&!seen.has(r.kind+":"+r.value)&&seen.add(r.kind+":"+r.value));metroTVAt=Date.now();return metroTVCache;
 })().finally(()=>{metroTVPending=null;});return metroTVPending;
}
// Low-priority whole-catalogue reachability scan. Actual decoded playback
// remains a separate signal; HTTP success is never labelled "working".
const healthKey="dk-media-window.iptv.health.v1";
const healthStates=["working","reachable","offline","denied","unknown"];
const freshHealth=()=>({enabled:false,status:"idle",cursor:0,signature:"",total:0,counts:Object.fromEntries(healthStates.map(k=>[k,0])),completed:0,force:false});
const savedHealth=read(healthKey,null);
let health={...freshHealth(),...(savedHealth&&typeof savedHealth==="object"?savedHealth:{})};
health.counts={...freshHealth().counts,...health.counts};
if(!["idle","running","paused","complete","stopped"].includes(health.status))health.status="idle";
let healthBusy=false,healthEpoch=0,healthDialog=null,healthText=null,healthProgress=null,healthButtons=null,healthReason="",healthPool=[],healthPoolAt=0;
function persistHealth(){write(healthKey,health);}
function healthCatalogue(){
 const map=new Map();
 for(const c of [...recent,...saved,...imported,...builtinRows.us,...builtinRows.state,...builtinRows.free,...builtinRows.worldwide,...directory]){
  const url=validURL(c.url);if(!url||c.radio||c.offAir||c.kind==="virtual"||c.kind==="atsc")continue;
  if(!map.has(url))map.set(url,{url,name:c.name||"Live TV"});
 }
 return [...map.values()].sort((a,b)=>a.url<b.url?-1:a.url>b.url?1:0);
}
function healthSignature(pool){let h=2166136261;for(const {url} of pool){for(let i=0;i<url.length;i++)h=Math.imul(h^url.charCodeAt(i),16777619);h=Math.imul(h^10,16777619);}return pool.length+":"+(h>>>0);}
function paintHealth(){
 if(!healthDialog?.open)return;
 const n=health.counts;healthText.textContent=[health.status==="running"?(healthReason||"Scanning channels automatically"):health.status,"Checked "+health.cursor+" of "+health.total,"Played successfully: "+n.working,"Reachable, playback unverified: "+n.reachable,"Offline: "+n.offline,"Access denied: "+n.denied,"Unknown: "+n.unknown].join("\n");
 healthProgress.max=Math.max(1,health.total);healthProgress.value=Math.min(health.cursor,health.total);
 healthButtons.start.disabled=health.status==="running";healthButtons.pause.disabled=health.status!=="running";healthButtons.stop.disabled=!["running","paused"].includes(health.status);
}
function setHealth(action){
 healthEpoch++;healthReason="";
 if(action==="start"){health.enabled=true;health.status="running";}
 if(action==="pause"){health.enabled=false;health.status="paused";}
 if(action==="stop"){health.enabled=false;health.status="stopped";}
 if(action==="rescan"){health={...freshHealth(),enabled:true,status:"running",force:true};healthPoolAt=0;}
 persistHealth();paintHealth();
}
function openChannelScanner(){
 if(!healthDialog){
  const dlg=el("dialog","dk-radio-settings dk-tv-settings");healthDialog=dlg;
  const head=el("div","dk-radio-settings-head");head.append(el("h2","","Worldwide Channel Scanner"),button("Close","Close",()=>dlg.close()));
  healthText=el("p","");healthText.style.whiteSpace="pre-line";healthProgress=el("progress","");healthProgress.style.width="100%";
  const buttons=el("div","dk-tv-settings-actions");healthButtons={start:button("Start / Resume","Start / Resume",()=>setHealth("start")),pause:button("Pause","Pause",()=>setHealth("pause")),stop:button("Stop","Stop",()=>setHealth("stop")),rescan:button("Rescan All","Rescan All",()=>setHealth("rescan"))};
  buttons.append(...Object.values(healthButtons));
  dlg.append(head,el("p","","Checks all loaded internet TV sources one at a time, resumes after restart and pauses during main playback. A reachable stream is not necessarily playable. Start enables daily repeat scans; Pause or Stop disables them."),healthProgress,healthText,buttons);document.body.append(dlg);
 }
 if(!healthDialog.open)healthDialog.showModal();paintHealth();
}
async function healthTick(){
 if(healthBusy||!health.enabled||document.hidden)return;
 if(health.status==="complete"){if(Date.now()-health.completed<86400000)return;health={...freshHealth(),enabled:true,status:"running"};healthPoolAt=0;}
 if(health.status!=="running")return;
 healthBusy=true;const epoch=healthEpoch;
 try{
  if(checking>=2){healthReason="Waiting for guide checks";return;}
  const playing=await bridge.metroNowPlaying?.(true).catch(()=>null);
  if(epoch!==healthEpoch)return;
  if(playing?.playing){healthReason="Paused during main playback";return;}
  if(!healthPoolAt||Date.now()-healthPoolAt>120000){
   await warmMetroSources();if(epoch!==healthEpoch)return;
   if(!builtinRows.worldwide.length){healthReason="Waiting for worldwide catalogue";healthPoolAt=0;return;}
   healthPool=healthCatalogue();healthPoolAt=Date.now();const signature=healthSignature(healthPool);
   if(health.signature!==signature){health={...freshHealth(),enabled:true,status:"running",signature,total:healthPool.length,force:health.force};persistHealth();}
  }
  const row=healthPool[health.cursor];
  if(!row){health.status="complete";health.completed=Date.now();health.force=false;persistHealth();return;}
  healthReason="Checking "+row.name;paintHealth();
  const result=await bridge.liveTvCheck(row.url,health.force);
  if(epoch!==healthEpoch)return;
  const state=healthStates.includes(result?.state)?result.state:"unknown";
  health.counts[state]=(Number(health.counts[state])||0)+1;health.cursor++;health.total=healthPool.length;persistHealth();
  checks.set(row.url,{...result,state,at:result?.at||Date.now()});while(checks.size>30000)checks.delete(checks.keys().next().value);
 }catch(_){healthReason="Waiting for library connection";}finally{healthBusy=false;paintHealth();}
}
const healthTimer=setInterval(()=>void healthTick(),2500);
window.addEventListener("pagehide",()=>clearInterval(healthTimer),{once:true});
async function nextMetroTV(previous){
 const rows=await metroTVRows(),now=Date.now(),available=rows.filter(r=>now-(metroTVFailed.get(builtin.rotationKey(r))||0)>180000);
 if(!available.length)return null;const picked=builtin.pickRotation(available,rotationState,previous);if(!picked)return null;
 rotationState=picked.state;write(rotationStorage,rotationState);return picked.row;
}
function metroTVFail(row){if(row)metroTVFailed.set(builtin.rotationKey(row),Date.now());while(metroTVFailed.size>30000)metroTVFailed.delete(metroTVFailed.keys().next().value);}
function matchesTunedTV(playing,row){return !!(playing?.liveChannel&&!playing.radio&&playing.tuned?.kind===row.kind&&playing.tuned?.value===row.value);}
async function playMetroTV(row){
 if(!row||metroTuning)return;
 metroTuning=true;
 try{
  // A home or sidebar TV tile is an entrance to the Guide, not the Player.
  // Preserve the selected channel even when it lies on another guide page.
  revealMetroGuide(row,false);
  locateOnOpen=false;
  const rev=serial;
  await bridge.metroTVPreview?.("stop");
  if(!epoch(rev))return;
  const playing=await bridge.metroNowPlaying?.(true).catch(()=>null);
  if(!epoch(rev))return;
  if(!matchesTunedTV(playing,row)){
   guideVideoPending=row;paintGuideVideo(guideVideoState);
   await bridge.liveTvPlay(row.kind,row.value,row.name,"",[],row.headers||null,true);
  }
  // Reapply after tuning: asynchronous guide refreshes may have consumed
  // the first selection. Render locates the row across all guide pages.
  if(epoch(rev)&&mode==="all"){metroGuideTarget=row;render();}
 }catch(error){if(active)report("Channel unavailable: "+String(error?.message||error),"Channel unavailable.");}
 finally{metroTuning=false;guideVideoPending=null;void refreshStationStatus();}
}
function bindPreviewAudio(tile,video,token){
 const api=window.DKMetroMediaPreview;if(!api)return ()=>{};
 const owner={},unhover=api.hover(tile,video,owner,async current=>{
  if(!current())return false;
  if(video.readyState<2||video.paused){
   await new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);video.removeEventListener("playing",done);resolve();};video.addEventListener("playing",done,{once:true});timer=setTimeout(done,15000);});
  }
  if(!current()||video.paused||video.readyState<2)return false;
  return bridge.metroTVPreview("audio",{token,on:true});
 },()=>bridge.metroTVPreview("audio",{token,on:false}).catch(()=>{}));
 const untrack=api.liveTracker(video,()=>bridge.metroTVPreview("programme",{token}),null,()=>owner.isAuditioning?.()===true);
 return ()=>{unhover();untrack();};
}
window.DKLiveTV={open,close,syncTabs,revealMetroGuide,tileFavoriteLabel,toggleTileFavorite,metroRadioTile,playMetroRadio,nextMetroTV,metroTVFail,playMetroTV,bindPreviewAudio,isRadio:()=>active&&mode==="radio"};
})();