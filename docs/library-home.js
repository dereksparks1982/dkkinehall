/* DK Kinehall Library Home: Movies | TV Shows, Continue Watching and
 * the entire on-demand collection. No server, daemon or media duplication.
 * player.css supplies the SAME Soviet poster backdrop and approved icons.
 */
(() => {
"use strict";
if(window.DKLibraryBridge?.internalPages&&!window.DKProfile){document.body.textContent="No viewing profile selected. Reopen DK Media Window.";return;}
const store=window.DKLibraryStore;
const nativeBridge=window.DKLibraryBridge?.nativeLibrary?
  window.DKLibraryBridge:null;
if(!store)return;
const $=id=>document.getElementById(id);
const storedMode=()=>{
  try{return localStorage.getItem("dk-kinehall.library.category.v1")==="tv"?"tv":"movie";}
  catch(_){return "movie";}
};
let mode=storedMode(),selectedSeries=null,selectedSeason=null;
let cinema=null,homePage=nativeBridge?.internalPages?"start":null,seriesMetadata=new Map();
const libraryViewKey="dk-kinehall.library.view.v1";
const viewKeys=["home-continue","home-upNext","home-movie","home-tv","movie","tv","collections","watch-movie","watch-tv","watch-episode"];
 const libraryViews=(()=>{try{
  const legacy=localStorage.getItem(libraryViewKey)==="list"?"list":"cards";
  const saved=JSON.parse(localStorage.getItem(libraryViewKey+".sections")||"{}");
  return Object.fromEntries(viewKeys.map(key=>[key,saved?.[key]==="list"||saved?.[key]==="cards"?saved[key]:legacy]));
 }catch(_){return Object.fromEntries(viewKeys.map(key=>[key,"cards"]));}})();
 const collectionViewKey=()=>homePage==="collections"?"collections":mode;
 const shelfViewKey=kind=>(homePage==="watch"?"watch-":"home-")+kind;
 const cardViewKey=(row,resume,next,series=false)=>resume?"home-continue":next?"home-upNext":homePage==="home"||homePage==="watch"?shelfViewKey(homePage==="watch"&&row.kind==="tv"&&!series?"episode":row.kind):collectionViewKey();
const discoverTasteApi=window.DKDiscoverTaste;
const discoverTasteKey=(window.DKProfile?.key("dk-kinehall.discover.taste.v1")||"dk-kinehall.discover.taste.v1");
const discoverMinKey="dk-kinehall.discover.minimized.v1";
let discoverTaste=(()=>{let v=null;try{v=JSON.parse(localStorage.getItem(discoverTasteKey)||"null");}catch(_){}return discoverTasteApi?.normalize(v)||{period:"80s-early90s",genres:[],movies:4};})();
let discoverMinimized=(()=>{try{return localStorage.getItem(discoverMinKey)==="1";}catch(_){return false;}})();
// Keep all Home shelves independently collapsible. The saved states are
// presentation only; they never discard films or viewing progress.
const homeShelfFoldKey="dk-kinehall.home.folded-shelves.v1";
let homeShelfFolds=(()=>{try{const x=JSON.parse(localStorage.getItem(homeShelfFoldKey)||"{}");return {continue:!!x.continue,upNext:!!x.upNext};}catch(_){return {continue:false,upNext:false};}})();
function persistHomeShelfFolds(){try{localStorage.setItem(homeShelfFoldKey,JSON.stringify(homeShelfFolds));}catch(_){}}
function applyHomeShelfFolds(){
 const resume=$("continueWatching"),continueToggle=$("continueToggle");
 if(resume&&continueToggle){
  resume.hidden=homeShelfFolds.continue;
  continueToggle.setAttribute("aria-expanded",String(!homeShelfFolds.continue));
  const chevron=continueToggle.querySelector(".dk-shelf-chevron");if(chevron)chevron.textContent=homeShelfFolds.continue?"▸":"▾";
 }
 const next=$("libraryUpNext"),nextToggle=$("libraryUpNextToggle");
 if(next&&nextToggle){
  const expanded=!homeShelfFolds.upNext&&next.children.length>0;
  next.hidden=!expanded;
  nextToggle.setAttribute("aria-expanded",String(expanded));
  const chevron=$("libraryUpNextChevron");if(chevron)chevron.textContent=expanded?"▾":"▸";
 }
}
let homeFilters={query:"",genre:"",year:"",rating:"",watched:"",sort:"title"};
let collectionFilter={kind:"",value:"",query:"",saved:false},collectionTools=null;
let all=[],folders=[],assignedSources=[],visibleCount=72,renderEpoch=0;
let catalogueRevision=0,catalogueLoaded=-1,catalogueLoad=null,indexSource=null,rowById=new Map(),seriesIndex=new Map(),kindIndex=new Map();
let facetRevision=0;
function invalidateCatalogue(){catalogueRevision++;facetRevision++;}
function ensureCatalogueIndex(){if(indexSource===all)return;const ids=new Map(),groups=new Map(),kinds=new Map();for(let i=0;i<all.length;i++){const row=all[i];ids.set(row.id,i);if(!kinds.has(row.kind))kinds.set(row.kind,[]);kinds.get(row.kind).push(row);if(row.kind==='tv'){const key=seriesIdentity(row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}}rowById=ids;seriesIndex=groups;kindIndex=kinds;indexSource=all;}
function catalogueKind(kind){ensureCatalogueIndex();return kindIndex.get(kind)||[];}
function catalogueSeries(series){ensureCatalogueIndex();return seriesIndex.get(seriesKey(series))||[];}
function catalogueItem(id){ensureCatalogueIndex();const i=rowById.get(id);return i===undefined?null:all[i];}
function updateCatalogueRow(row){ensureCatalogueIndex();const i=rowById.get(row.id);if(i===undefined)return false;const old=all[i];if(old.kind!==row.kind||seriesIdentity(old)!==seriesIdentity(row)){all[i]=row;indexSource=null;}else Object.assign(old,row);facetRevision++;return true;}
const uiYield=()=>new Promise(resolve=>setTimeout(resolve,0));
async function loadCatalogue(){if(catalogueLoaded===catalogueRevision)return;if(catalogueLoad){await catalogueLoad;if(catalogueLoaded!==catalogueRevision)return loadCatalogue();return;}const revision=catalogueRevision;catalogueLoad=(async()=>{const [nextFolders,raw]=await Promise.all([store.folders(),store.entries()]);const rows=[];for(let i=0;i<raw.length;i++){const row=raw[i];if((!nativeBridge||!store.excludedDiscovery?.(row))&&visibleLibraryItem(row))rows.push(row);if(i&&i%2048===0)await uiYield();}if(revision!==catalogueRevision)return;folders=nextFolders;all=nativeBridge?suppressExactDuplicates(rows):rows;if(nativeBridge)await handoffDuplicateHistory();ensureCatalogueIndex();window.DKCollections?.rebuildLocal(rows);if(nativeBridge)legacyProgressById=recoverLegacyProgress(all);await readSeriesMetadata();catalogueLoaded=revision;publishViewerCatalog();scheduleDuplicateVerification();})().finally(()=>{catalogueLoad=null;});await catalogueLoad;if(catalogueLoaded!==catalogueRevision)return loadCatalogue();}
// Only filter the visible catalog. Preserve records, art and resume data.
let sourceConnectivity=new Map(),sourceMounts=new Map(),sourceTopologySignature="",sourceRefreshSerial=0,availabilityRenderTimer=null;
async function refreshSourceConnectivity(){
 if(!nativeBridge?.sourceStatuses)return false;
 const serial=++sourceRefreshSerial,statuses=await nativeBridge.sourceStatuses();
 if(serial!==sourceRefreshSerial)return false;
 if(!Array.isArray(statuses))return false;
 const next=new Map(statuses.filter(s=>typeof s?.id==="string"&&typeof s.connected==="boolean").map(s=>[s.id,s.connected]));
 const mounts=new Map(statuses.filter(s=>typeof s?.id==="string").map(s=>[s.id,Array.isArray(s.mounts)?s.mounts:[]]));
 const signature=JSON.stringify([...mounts]);
 const topologyChanged=signature!==sourceTopologySignature;
 const changed=topologyChanged||next.size!==sourceConnectivity.size||[...next].some(([id,value])=>sourceConnectivity.get(id)!==value);
 const reconnected=newlyConnectedSource(sourceConnectivity,next)||topologyChanged&&[...next.values()].some(Boolean);
 sourceConnectivity=next;sourceMounts=mounts;sourceTopologySignature=signature;
 if(changed){
  invalidateCatalogue();
  // Remove cached rows immediately, even if an automatic scan noticed the
  // disconnect first or a long catalogue refresh is already in progress.
  all=all.filter(visibleLibraryItem);indexSource=null;metroPools=null;
  if(discoverSelection?.local&&!connectedLibraryItem(discoverSelection.local)){clearFeature();if(homePage==="home")nextLocal();}
  window.dispatchEvent(new Event("dk-library-availability-changed"));
  clearTimeout(availabilityRenderTimer);availabilityRenderTimer=setTimeout(()=>{availabilityRenderTimer=null;void render().catch(()=>{});},0);
 }
 if(reconnected)requestAutomaticScan();
 return changed;
}
function mountedCatalogueRow(row,sources,connectivity,mounts){
 if(row.source!=="native")return true;
 const within=(root,target)=>typeof root==="string"&&typeof target==="string"&&(target===root||target.startsWith(root==="/"?"/":root+"/"));
 // Match the actual file location rather than trusting an old source ID.
 const source=sources.find(src=>within(src.path,row.nativePath));
 if(!source||connectivity.get(source.id)!==true)return false;
 const points=mounts.get(source.id)||[];
 if(row.volumeIdentity&&points.length){
  const actual=points.find(m=>within(m.point,row.nativePath));
  if(!actual||actual.identity!==row.volumeIdentity)return false;
 }
 return true;
}
function connectedLibraryItem(row){return !nativeBridge||mountedCatalogueRow(row,assignedSources,sourceConnectivity,sourceMounts);}
function visibleLibraryItem(row){return connectedLibraryItem(row)&&(!nativeBridge||row.source!=="native"||!row.missing&&!row.unavailable);}
window.DKLibraryMediaAvailable=item=>!item?.selection?.local||visibleLibraryItem(item.selection.local);
let scanning=false,controller=null,repaintTimer=null;
let maintaining=false,refreshCancelled=false,maintenanceCatalogueDirty=false,metadataRepairActive=false;
function flushMaintenanceCatalogue(){if(maintenanceCatalogueDirty){maintenanceCatalogueDirty=false;invalidateCatalogue();}}
let bottomObserver=null;
let contextRow=null,contextSeries=false,watchedFilter="";
let libraryZoom=100;
const libraryZoomKey="dk-kinehall.library.zoom.v1";
const applyLibraryZoom=(value,persist=true)=>{
  if(!nativeBridge?.internalPages)return;
  libraryZoom=Math.max(50,Math.min(200,Math.round(value/10)*10));
  // A page-local CSS zoom avoids Electron's shared-origin zoom preference
  // affecting the independent player WebContentsView.
  document.body.style.zoom=String(libraryZoom/100);
  document.body.style.setProperty("--dk-library-zoom",String(libraryZoom/100));
  if(persist)try{localStorage.setItem(libraryZoomKey,String(libraryZoom));}catch(_){}
  hideContextMenu();
  requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));
};
let deferredProgress=false,historyTimer=null,historyRevision=0;
const artAttempted=new Set(),titleAttempted=new Set(),jfChecked=new Map();
// Share an object URL for the lifetime of a cached Blob and any mounted
// images using it. Revoking a cache entry must not blank a visible card.
function createPosterUrlPool(createUrl,revokeUrl){
 const records=new WeakMap(),images=new Map();
 const acquire=blob=>{let entry=records.get(blob);if(!entry){entry={blob,url:createUrl(blob),pins:0,views:0};records.set(blob,entry);}return entry;};
 const prune=entry=>{if(entry.pins||entry.views)return;records.delete(entry.blob);revokeUrl(entry.url);};
 return {
  pin(blob){acquire(blob).pins++;},
  unpin(blob){const entry=records.get(blob);if(entry&&entry.pins){entry.pins--;prune(entry);}},
  attach(image,blob){if(images.has(image))throw Error("Poster image already attached");const entry=acquire(blob);entry.views++;images.set(image,entry);return entry.url;},
  release(image){const entry=images.get(image);if(!entry)return;images.delete(image);entry.views--;prune(entry);},
  sweep(){for(const image of images.keys())if(!image.isConnected)this.release(image);},
  count(){return images.size;}
 };
}
const posterUrls=createPosterUrlPool(blob=>URL.createObjectURL(blob),url=>URL.revokeObjectURL(url));

const imageQueue=[],activeArtwork=new Map(),memoryArtwork=new Map();let memoryArtworkBytes=0;
const ART_CACHE_BYTES=64*1024*1024,ART_CACHE_ITEMS=384;
function forgetMemoryArtwork(id){const old=memoryArtwork.get(id);if(old){memoryArtworkBytes-=old.size;memoryArtwork.delete(id);posterUrls.unpin(old);}}
function recentArtwork(id){const blob=memoryArtwork.get(id);if(blob){memoryArtwork.delete(id);memoryArtwork.set(id,blob);}return blob;}
function rememberArtwork(id,blob,compact=true){if(!blob||blob.size>ART_CACHE_BYTES)return;if(memoryArtwork.get(id)===blob){recentArtwork(id);return;}forgetMemoryArtwork(id);memoryArtwork.set(id,blob);posterUrls.pin(blob);memoryArtworkBytes+=blob.size;while(memoryArtwork.size>ART_CACHE_ITEMS||memoryArtworkBytes>ART_CACHE_BYTES)forgetMemoryArtwork(memoryArtwork.keys().next().value);if(compact&&memoryArtwork.get(id)===blob)queueThumbnail(id,blob);}
// Smaller in-memory display copies only; original stored art is untouched.
function thumbnailDimensions(width,height,maxEdge=1152){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)return null;
 const scale=Math.min(1,maxEdge/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale)),scale};
}
async function compactPoster(blob){
 let bitmap;
 try{
  bitmap=await createImageBitmap(blob);
  const size=thumbnailDimensions(bitmap.width,bitmap.height);
  if(!size||size.scale===1)return null;
  const canvas=new OffscreenCanvas(size.width,size.height),ctx=canvas.getContext("2d");
  if(!ctx)return null;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.drawImage(bitmap,0,0,size.width,size.height);
  const result=await canvas.convertToBlob({type:"image/webp",quality:0.88});
  return result?.size>0&&result.size<blob.size&&result.type==="image/webp"?result:null;
 }catch(_){return null;}finally{bitmap?.close();}
}
function thumbnailWorkerMain(){
 globalThis.onmessage=async ({data})=>{
  if(data?.type!=="compact"||!(data.blob instanceof Blob))return;
  const blob=await compactPoster(data.blob);
  postMessage({id:data.id,blob});
 };
 postMessage({type:"ready"});
}
const thumbnailQueue=new Map(),thumbnailExamined=new WeakSet();
let thumbnailWorker=null,thumbnailState="not-started",thumbnailJob=null,thumbnailSeq=0,thumbnailTimer=null,thumbnailDeadline=null,thumbnailCount=0;
function queueThumbnail(id,blob){
 if(!nativeBridge||typeof Worker!=="function"||thumbnailState==="unavailable"||!blob||blob.size<192*1024||thumbnailExamined.has(blob)||thumbnailJob?.blob===blob)return;
 thumbnailQueue.set(id,blob);
 while(thumbnailQueue.size>12)thumbnailQueue.delete(thumbnailQueue.keys().next().value);
 scheduleThumbnail();
}
function scheduleThumbnail(){
 if(thumbnailTimer!==null||thumbnailJob||!thumbnailQueue.size||thumbnailState==="unavailable")return;
 thumbnailTimer=setTimeout(()=>{thumbnailTimer=null;pumpThumbnail();},120);
}
function stopThumbnailWorker(){
 thumbnailState="unavailable";thumbnailWorker?.terminate();thumbnailWorker=null;thumbnailJob=null;thumbnailQueue.clear();
 clearTimeout(thumbnailDeadline);thumbnailDeadline=null;
 if(thumbnailTimer!==null){clearTimeout(thumbnailTimer);thumbnailTimer=null;}
}
function startThumbnailWorker(){
 if(thumbnailWorker)return true;
 if(thumbnailState==="unavailable")return false;
 let url=null;
 try{
  const source=thumbnailDimensions.toString()+"\n"+compactPoster.toString()+"\n("+thumbnailWorkerMain.toString()+")();";
  url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
  const worker=new Worker(url,{name:"DK Kinehall poster thumbnails"});thumbnailWorker=worker;thumbnailState="starting";
  thumbnailDeadline=setTimeout(stopThumbnailWorker,4000);
  worker.onerror=stopThumbnailWorker;worker.onmessageerror=stopThumbnailWorker;
  worker.onmessage=({data:m})=>{
   if(worker!==thumbnailWorker)return;
   if(m.type==="ready"){clearTimeout(thumbnailDeadline);thumbnailDeadline=null;thumbnailState="active";scheduleThumbnail();return;}
   const job=thumbnailJob;if(!job||m.id!==job.seq)return;
   clearTimeout(thumbnailDeadline);thumbnailDeadline=null;
   thumbnailJob=null;thumbnailExamined.add(job.blob);
   if(m.blob instanceof Blob&&memoryArtwork.get(job.id)===job.blob&&m.blob.size<job.blob.size){
    thumbnailExamined.add(m.blob);rememberArtwork(job.id,m.blob,false);thumbnailCount++;
   }
   scheduleThumbnail();
  };
  return true;
 }catch(_){stopThumbnailWorker();return false;}
 finally{if(url)URL.revokeObjectURL(url);}
}
function pumpThumbnail(){
 if(thumbnailJob||!thumbnailQueue.size)return;
 // No speculative conversions while explicit maintenance or poster reads run.
 if(scanning||maintaining||cacheReadBusy||cachedArtworkQueue.length){scheduleThumbnail();return;}
 if(!startThumbnailWorker())return;
 if(thumbnailState!=="active"){scheduleThumbnail();return;}
 for(const [id,blob] of thumbnailQueue){
  thumbnailQueue.delete(id);
  if(memoryArtwork.get(id)!==blob||thumbnailExamined.has(blob))continue;
  thumbnailJob={id,blob,seq:++thumbnailSeq};
  try{thumbnailDeadline=setTimeout(stopThumbnailWorker,10000);thumbnailWorker.postMessage({type:"compact",id:thumbnailJob.seq,blob});}
  catch(_){stopThumbnailWorker();}
  return;
 }
}

let artworkBusy=0;
const MAX_LOOKUPS=2,ARTWORK_LIMIT=1200;
let networkArtworkCount=0,artworkBudgetAt=Date.now();
let networkTitleCount=0;
const TITLE_LOOKUP_LIMIT=400;
let legacyResume={},legacyProgressById=new Map();
try{legacyResume=JSON.parse(localStorage.getItem((window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"))||"{}")||{};}
catch(_){legacyResume={};}
const nativeJSON=nativeBridge?.metadataRequest?async(url,opts)=>{
  const result=await nativeBridge.metadataRequest(String(url),"json");
  return {ok:result.ok,status:result.status,text:async()=>result.text,json:async()=>JSON.parse(result.text)};
}:null;
// Match providers, parse JSON and hold provider caches off the UI thread.
// Network access remains behind the existing native URL allowlist, response
// limits and rate controls. No worker receives arbitrary Electron privileges.
function providerWorkerMain(){
 const allowed=new Set(["find","series","searchSeries","episodeTitle","classifyMedia","clear"]);
 const pending=new Map();let seq=0;
 const fetchJSON=(url,opts)=>new Promise((resolve,reject)=>{
  const id=++seq;pending.set(id,{resolve,reject});
  try{postMessage({type:"fetch",id,url:String(url)});}catch(error){pending.delete(id);reject(error);}
 });
 const api=globalThis.__dkProviderFactory().create({fetchJSON,appleSearch:null,enabled:()=>true,token:()=>"",selectImage:globalThis.__dkSelectImage});
 globalThis.onmessage=async ({data:m})=>{
  if(m.type==="fetch-result"){
   const request=pending.get(m.id);if(!request)return;pending.delete(m.id);
   if(m.error){request.reject(Error(m.error));return;}
   const result=m.result||{};
   request.resolve({ok:result.ok,status:result.status,text:async()=>result.text,json:async()=>JSON.parse(result.text)});
   return;
  }
  if(m.type!=="call"||!allowed.has(m.method)||!Array.isArray(m.args))return;
  try{const value=await api[m.method](...m.args);postMessage({type:"result",id:m.id,value});}
  catch(error){postMessage({type:"result",id:m.id,error:String(error?.message||error)});}
 };
 postMessage({type:"ready"});
}
let providerWorkerState="not-started",providerPendingCount=()=>0;
function createProviderFinder(){
 const local=()=>window.DKMediaMetadata?.create({
  ...(nativeJSON?{fetchJSON:nativeJSON,appleSearch:null}:{}),
  enabled:()=>true,token:()=>"",selectImage:(item,opts)=>window.DKJellyfinArtwork?.choose(item,opts)||null
 });
 if(!nativeJSON||typeof Worker!=="function"||!window.DKMediaMetadataWorkerSource||!window.DKJellyfinArtwork?.choose){providerWorkerState=nativeJSON?"unavailable":"not-applicable";return local();}
 let fallback=null,worker=null,starting=null,seq=0;
 const pending=new Map(),names=["find","series","searchSeries","episodeTitle","classifyMedia","clear"];
 providerPendingCount=()=>pending.size;
 const localFinder=()=>fallback||(fallback=local());
 function launch(){
  if(starting)return starting;
  providerWorkerState="starting";
  starting=(async()=>{
   let url=null,w=null;
   try{
    const code="globalThis.__dkProviderFactory=("+window.DKMediaMetadataWorkerSource+");globalThis.__dkSelectImage=("+window.DKJellyfinArtwork.choose.toString()+");("+providerWorkerMain.toString()+")();";
    url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
    w=new Worker(url,{name:"DK Kinehall online metadata"});
    const candidate=w;
    const ok=await new Promise(resolve=>{
     const timer=setTimeout(()=>resolve(false),4000);
     const finish=value=>{clearTimeout(timer);resolve(value);};
     candidate.onmessage=({data:m})=>{if(m.type==="ready")finish(true);};
     candidate.onerror=()=>finish(false);candidate.onmessageerror=()=>finish(false);
    });
    if(!ok){providerWorkerState="local-fallback";w.terminate();console.warn("DK Kinehall: metadata worker startup failed; using local provider matching.");return null;}
    worker=w;providerWorkerState="active";
    const failed=()=>{
     if(worker!==candidate)return;worker=null;providerWorkerState="local-fallback";candidate.terminate();starting=Promise.resolve(null);
     for(const request of pending.values())request.reject(Error("Online metadata worker stopped"));pending.clear();
    };
    candidate.onerror=failed;candidate.onmessageerror=failed;
    candidate.onmessage=async ({data:m})=>{
     if(worker!==candidate)return;
     if(m.type==="fetch"){
      // The main process validates every URL and limits response size;
      // do not bypass that gate or expose local paths to online providers.
      let reply;
      try{if(typeof m.url!=="string"||!m.url.startsWith("https://"))throw Error("Invalid provider URL");reply={result:await nativeBridge.metadataRequest(m.url,"json")};}
      catch(error){reply={error:String(error?.message||error)};}
      if(worker===candidate)try{candidate.postMessage({type:"fetch-result",id:m.id,...reply});}catch(_){failed();}
      return;
     }
     if(m.type!=="result")return;const request=pending.get(m.id);if(!request)return;pending.delete(m.id);
     if(m.error)request.reject(Error(m.error));else request.resolve(m.value);
    };
    return candidate;
   }catch(error){providerWorkerState="local-fallback";w?.terminate();console.warn("DK Kinehall: metadata worker unavailable",error);return null;}
   finally{if(url)URL.revokeObjectURL(url);}
  })();
  return starting;
 }
 async function call(method,args){
  const w=await launch();
  if(!w)return localFinder()?.[method](...args);
  if(worker!==w)throw Error("Online metadata worker unavailable");
  return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});try{w.postMessage({type:"call",id,method,args});}catch(error){pending.delete(id);reject(error);}});
 }
 return Object.fromEntries(names.map(method=>[method,method==="clear"?()=>{void call(method,[]).catch(()=>{});}: (...args)=>call(method,args)]));
}
const artworkFinder=createProviderFinder();
const lang=()=>document.documentElement.lang==="ru"?"ru":"en";
const say=(english,russian)=>window.DKLocale?.pair(english,russian)??(lang()==="ru"?russian:english);
// Localized display text is never used as a filename, provider match or
// grouping identity. Missing translations fall back to source metadata.
const localized=(record,field,fallback="")=>record?.localizations?.[lang()]?.[field]||fallback;
const localizedRecord=record=>({...record,title:localized(record,"title",record?.title),details:{...record?.details,description:localized(record,"description",record?.details?.description)}});
const localizedSearch=record=>["en","ru"].map(code=>record?.localizations?.[code]?.title).filter(Boolean);
const displaySeriesName=row=>{const edition=seriesEdition(row),title=localized(seriesMetadata.get(edition.key),"title",edition.title);return edition.year&&!String(title).endsWith("("+edition.year+")")?title+" ("+edition.year+")":title;};
let libraryNoticeTimer=null,libraryNoticeFadeTimer=null;
const scanDebugKey="dk-kinehall.scan-debug.v1";
let scanDebug=false;try{scanDebug=localStorage.getItem(scanDebugKey)==="on";}catch(_){}
let lastScanMessage="",lastScanIssueCount=0;
function syncScanVisibility(){
 const node=$("libraryStatus");if(!node)return;
 node.classList.toggle("dk-scan-quiet",!scanDebug&&node.classList.contains("dk-scan-background"));
 const issues=$("nativeScanIssues");if(issues){issues.hidden=!scanDebug||lastScanIssueCount===0;if(issues.hidden)issues.open=false;}
 const live=$("dkDiagnosticScanMessage"),stop=$("dkDiagnosticStopScan");
 if(live)live.textContent=(scanning||metadataRepairActive)?lastScanMessage||"Library operation running…":lastScanMessage||"Idle";
 if(stop){stop.disabled=!(scanning||metadataRepairActive)||!!controller?.signal.aborted||metadataRepairActive&&refreshCancelled;stop.textContent=metadataRepairActive?"Stop Repair":"Stop Scan";}
}
function setScanDebug(value){scanDebug=!!value;try{localStorage.setItem(scanDebugKey,scanDebug?"on":"off");}catch(_){}syncScanVisibility();}

const status=(en,ru=null,error=false)=>{
  const node=$("libraryStatus");if(!node)return;
  clearTimeout(libraryNoticeTimer);clearTimeout(libraryNoticeFadeTimer);
  node.classList.remove("dk-status-leaving");
  node.textContent=ru?say(en,ru):en;
  const active=!error&&/^(Scanning|Checking media categories|Checking library files|Refreshing metadata|Indexing|Preparing library|Saving library catalogue|Reconciling library records)/i.test(en);
  const operation=active||/^(Scan (?:complete|finished|stopped|incomplete|failed)|Metadata refresh (?:finished|stopped)|Library maintenance failed|Empty Trash:)/i.test(en);
  node.classList.toggle("error",error);
  node.classList.toggle("dk-status-active",active);
  node.classList.toggle("dk-status-operation",operation);
  const scanMessage=operation||/^(Loading saved library|Loading library|Checking local media|Checking assigned folders|Library loaded from local cache|Library scan|Metadata refresh|Automatic scan)/i.test(en)||scanning||metadataRepairActive;
  node.classList.toggle("dk-scan-background",scanMessage);
  if(scanMessage)lastScanMessage=en;
  node.classList.toggle("dk-cinema-idle",en==="Library loaded from local cache."&&!error);
  // Only show a determinate bar when the operation reports a known total.
  const ratio=active?/([\d,]+)\s*\/\s*([\d,]+)/.exec(en):null;
  const current=ratio?Number(ratio[1].replace(/,/g,"")):0,total=ratio?Number(ratio[2].replace(/,/g,"")):0;
  const known=Number.isFinite(current)&&Number.isFinite(total)&&total>0&&current>=0&&current<=total;
  node.classList.toggle("dk-status-determinate",!!known);
  node.style.setProperty("--dk-status-progress",known?(100*current/total)+"%":"32%");
  node.setAttribute("role",error?"alert":"status");
  syncHomeScanStop();
  if(error&&!operation){
    // The previous 12px red status was illegible over movie artwork.
    // Keep playback errors visible long enough to read, then fade them.
    const message=node.textContent;
    libraryNoticeTimer=setTimeout(()=>{
      if(node.textContent!==message||!node.classList.contains("error"))return;
      node.classList.add("dk-status-leaving");
      libraryNoticeFadeTimer=setTimeout(()=>{
        if(node.textContent!==message)return;
        node.textContent="";node.classList.remove("error","dk-status-leaving");
        node.setAttribute("role","status");
      },350);
    },8500);
  }
};
const titleCollator=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
const nameSort=(a,b)=>titleCollator.compare(String(a),String(b));
const seriesKey=value=>window.DKMediaMetadata?.normalize(value)||String(value||"").trim().toLowerCase();
function seriesEdition(row){
 const raw=String(row.series||row.title||"").trim(),parts=String(row.relative||row.nativePath||"").split("/").slice(0,-1),parsed=window.DKMediaMetadata?.parseFilename(row.filename);
 const title=raw.replace(/\s*[([]((?:19|20)\d{2})[)\]]\s*$/,"").replace(/\s+(?:19|20)\d{2}$/,"").trim()||raw;
 const suffix=v=>{const m=/[\s._-]+[([]?((?:19|20)\d{2})[)\]]?$/.exec(String(v||"").trim());return m?Number(m[1]):0;};
 const folder=parts.map(v=>v.replace(/[._]+/g," ")).find(v=>suffix(v)&&seriesKey(v.replace(/[\s._-]+[([]?(?:19|20)\d{2}[)\]]?$/,""))===seriesKey(title));
 const year=Number(parsed?.type==="episode"&&parsed.year)||suffix(folder)||suffix(raw)||Number(row.manualFields?.year&&row.year)||Number(row.year)||0;
 const provider=String(row.manualMatch?.providerIds?.Tvmaze||"");
 const label=title+(year>=1900&&year<=2099?" ("+year+")":!year&&/^\d+$/.test(provider)?" [TVmaze "+provider+"]":"");
 return {title,year:year>=1900&&year<=2099?year:0,label,key:seriesKey(label),provider:/^\d+$/.test(provider)?provider:""};
}
const seriesIdentity=row=>seriesEdition(row).key;
const seriesLabel=row=>seriesEdition(row).label;
const formatCode=row=>Number(row.episode)>0?"S"+String(row.season).padStart(2,"0")+"E"+String(row.episode).padStart(2,"0"):say("Unnumbered","Без номера");
const sequenceMovie=row=>{
 if(row.kind!=="movie"||row.manualMatch||row.manualClassification||row.manualFields?.title)return null;
 const parser=window.DKMediaMetadata,clean=parser?.parseFilename(row.filename),raw=parser?.parseFilename(row.filename,{keepSequence:true});
 if(clean?.type!=="movie"||raw?.type!=="movie"||parser.normalize(clean.title)===parser.normalize(raw.title))return null;
 return {clean,raw};
};
const staleSequenceResult=(row,result)=>{
 const seq=sequenceMovie(row);if(!seq||!result?.title)return false;
 const norm=window.DKMediaMetadata.normalize;
 const title=norm(result.title);
 return title===norm(seq.raw.title)||title===norm(seq.raw.title+" "+(seq.clean.year||""))||title===norm(row.filename.replace(/\.[^.]+$/,""));
};
const metadataFilename=row=>sequenceMovie(row)?row.filename:row.manualClassification||row.verifiedClassification?(row.kind==="movie"?row.title.replace(/[:]/g,"")+(row.year?" ("+row.year+")":"")+".mkv":seriesLabel(row)+"."+formatCode(row)+".mkv"):row.kind==="movie"&&(row.featureClassification||store.knownFeatureSpecial(row.filename,row.relative))?row.title.replace(/[:]/g,"")+" ("+row.year+").mkv":row.kind==="movie"&&Number(row.year)===1974&&
  seriesKey(row.title)==="the man with the golden gun"?"The Man with the Golden Gun (1974).mkv":row.kind==="tv"&&
  window.DKMediaMetadata?.parseFilename?.(row.filename)?.type!=="episode"?
  Number(row.episode)>0?seriesLabel(row)+".S"+String(row.season).padStart(2,"0")+
    "E"+String(row.episode).padStart(2,"0")+
    row.filename.slice(row.filename.lastIndexOf(".")):row.filename:
  row.filename;
const mediaName=row=>row.kind==="tv"?
  row.series+" · "+formatCode(row)+
  (row.episodeTitle?" · "+row.episodeTitle:""):
  row.title+(row.year?" ("+row.year+")":"");
// Series posters and episode stills are DIFFERENT artwork records. The
// previous shared TV key made every episode display the series poster.
const artId=(row,series=false)=>row.kind==="tv"&&series?
  "tv-series:"+seriesIdentity(row):
  row.id;
// Disconnected cards can be reclaimed after a replacement render commits.
const cleanImageUrls=()=>posterUrls.sweep();
function create(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined)el.textContent=text;
  return el;
}
// File API timestamps may be rounded while native scans retain fractions.
 // Recover a saved resume position only for an unambiguous catalog match.
function recoverLegacyProgress(rows){
  const byFingerprint=new Map(),result=new Map();
  for(const row of rows){
    if(!Number.isFinite(row.size)||!Number.isFinite(row.modified))continue;
    const key="file:"+row.filename+":"+row.size;
    if(!byFingerprint.has(key))byFingerprint.set(key,[]);
    byFingerprint.get(key).push(row);
  }
  for(const [key,raw] of Object.entries(legacyResume)){
    const split=key.lastIndexOf(":");
    if(split<0||!key.startsWith("file:"))continue;
    const modified=Number(key.slice(split+1)),position=Number(raw);
    if(!Number.isFinite(modified)||!Number.isFinite(position)||position<=2)continue;
    const matches=(byFingerprint.get(key.slice(0,split))||[])
      .filter(row=>Math.abs(row.modified-modified)<=1);
    const live=matches.filter(row=>row.source==="native"&&!row.missing);
    const row=live.length===1?live[0]:matches.length===1?matches[0]:null;
    if(row)result.set(row.id,Math.max(result.get(row.id)||0,position));
  }
  return result;
}
function currentProgress(row){
  if(row.completed)return 0;
  if(nativeBridge&&Number.isFinite(row.watchedSeconds)&&Number.isFinite(row.position))return Math.max(0,row.position);
  if(Number(row.position)>2)return Number(row.position);
  if(row.watchResetAt)return 0;
  if(nativeBridge)return legacyProgressById.get(row.id)||0;
  const key="file:"+row.filename+":"+row.size+":"+row.modified;
  const value=Number(legacyResume[key]);
  return Number.isFinite(value)?value:0;
}
function needsContinue(row){
  if(row.continueHidden||row.completed)return false;
  const value=currentProgress(row),length=Number(row.duration)||0;
  // Once eligible, a rewind to zero, temporary unavailability or a short
  // decoder duration must not remove an unfinished standalone resume card.
  if(nativeBridge)return Number(row.sequenceStartedAt)>Number(row.watchResetAt||0)|| (Number.isFinite(row.watchedSeconds)?row.watchedSeconds>=10:value>=10);
  return !row.missing&&!row.unavailable&&value>2&&(!length||value<length);
}
function coverShell(){
  const shell=create("span","library-poster");
  const fallback=create("span","library-poster-placeholder");
  const mark=create("span",null,"▣");
  const label=create("small",null,say("DK MEDIA WINDOW","ДК КИНЕХОЛЛ"));
  fallback.append(mark,label);
  shell.append(fallback);
  return shell;
}
function seriesRows(row){ensureCatalogueIndex();return seriesIndex.get(seriesIdentity(row))||[];}
function historyBucket(row){return row.completed?"watched":currentProgress(row)>2?"progress":"unwatched";}
function paintWatchedCard(card,row,series=false){
  const box=card.querySelector(".library-poster");
  if(!box)return;
  const rows=series?seriesRows(row):[row],count=rows.filter(x=>x.completed).length;
  const done=rows.length>0&&count===rows.length;
  box.classList.toggle("dk-completed-corner",done);
  let mark=box.querySelector(".dk-watched-mark");
  if(!mark){
    mark=create("button","dk-watched-mark");mark.type="button";
    mark.addEventListener("click",async event=>{
      event.preventDefault();event.stopPropagation();
      if(mark.disabled)return;
      const latest=catalogueItem(card.dataset.libraryId);
      if(!latest)return;
      const targets=card.dataset.displayRole==="series"?seriesRows(latest):[latest];
      if(!targets.length)return;
      const watched=!targets.every(item=>item.completed);
      mark.disabled=true;
      try{await markHistory(targets,watched);}
      finally{mark.disabled=false;}
    });
    box.append(mark);
  }
  mark.textContent="";
  mark.setAttribute("aria-pressed",String(done));
  mark.title=series?(done?say("Mark Entire Series as Unwatched","Отметить весь сериал непросмотренным"):say("Mark Entire Series as Watched","Отметить весь сериал просмотренным")):(done?say("Mark as Unwatched","Отметить непросмотренным"):say("Mark as Watched","Отметить просмотренным"));
  mark.setAttribute("aria-label",mark.title);
  let bar=box.querySelector(".library-progress");
  const value=series?count+rows.filter(x=>!x.completed&&currentProgress(x)>2).reduce((n,x)=>n+Math.min(.99,currentProgress(x)/Math.max(1,Number(x.duration)||currentProgress(x))),0):currentProgress(row),duration=series?rows.length:Number(row.duration)||0;
  if(!done&&(series?value>0:value>2)){
    if(!bar){bar=create("span","library-progress");bar.append(create("span"));box.append(bar);}
    bar.firstElementChild.style.width=duration>0?Math.max(3,Math.min(100,100*value/duration))+"%":"10%";
  }else bar?.remove();
  if(series){
    const detail=card.querySelector(".library-card-detail");
    if(detail)detail.textContent=say(count+" of "+rows.length+" watched","Просмотрено "+count+" из "+rows.length);
  }
}
// Exact duplicate suppression is a reversible display policy. Source rows and history remain intact.
let duplicateReview=[],duplicateVerifying=false,duplicateTimer=null,duplicatePassKey="",duplicateFailures=0;
let versionGroups=new Map(),versionRepresentative=new Map();
const preferredId=id=>versionRepresentative.get(id)||id;
const versionsFor=row=>versionGroups.get(preferredId(row.id))||[row];
const evidenceStamp=r=>JSON.stringify([r.nativePath,r.size,r.modified,r.fileNode||null,r.volumeIdentity||null]);
const evidenceFor=r=>r.duplicateEvidence?.stamp===evidenceStamp(r)?r.duplicateEvidence:{};
const duplicateIdentity=r=>r.kind==="tv"?JSON.stringify(["tv",seriesIdentity(r),Number(r.season)||0,Number(r.episode)||0,seriesEdition(r).provider||""]):JSON.stringify(["movie",window.DKCollections?.movieIdentity(r)||seriesKey(r.title),Number(r.year)||0]);
function duplicateCandidates(rows,exact=false){
 const groups=new Map();
 for(const r of rows){if(r.source!=="native"||r.missing||r.unavailable||!r.nativePath||!Number.isSafeInteger(r.size)||r.size<1||store.excludedDiscovery(r)||!connectedLibraryItem(r))continue;
  const key=JSON.stringify([duplicateIdentity(r),exact?r.size:null]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);
 }
 return [...groups.values()].filter(g=>g.length>1);
}
const qualityNumber=v=>Number.isFinite(Number(v))&&Number(v)>0?Number(v):0;
function qualityEdition(row,info){
 const text=[row.filename,row.relative,info.edition,info.containerTitle].filter(Boolean).join(" ").replace(/[._-]+/g," ").toLowerCase();
 const tags=[["director",/director.?s? cut/],["extended",/extended(?: cut| edition| version)?/],["theatrical",/theatrical(?: cut| edition| version)?/],["unrated",/unrated|uncensored/],["uncut",/\buncut\b/],["special",/special edition|collector.?s edition/],["final",/final cut/],["alternate",/alternate cut|alternate ending/],["restored",/restored|remastered/],["colour",/colou?ri[sz]ed/],["blackwhite",/black and white|black white/],["imax",/\bimax\b/],["3d",/\b3d\b|half sbs|full sbs/],["fanedit",/fan edit|fanedit/],["part",/\b(?:part|disc|cd)\s*[1-9]\b/]];
 return tags.filter(([,re])=>re.test(text)).map(([tag])=>tag).join("|")+(info.edition?"|"+seriesKey(info.edition):"");
}
function qualityFacts(row,info){
 if(info?.probeStatus!=="ok"||!Array.isArray(info.streams)||!qualityNumber(info.duration))return null;
 const video=info.streams.filter(s=>s.codec_type==="video"&&qualityNumber(s.width)&&qualityNumber(s.height)).sort((a,b)=>b.width*b.height-a.width*a.height)[0];
 if(!video)return null;
 const bitrate=s=>qualityNumber(s.bit_rate)||qualityNumber(s.tags?.BPS)||qualityNumber(s.tags?.["BPS-eng"]);
 const audio=info.streams.filter(s=>s.codec_type==="audio"),subs=info.streams.filter(s=>s.codec_type==="subtitle");
 const bestAudio=[...audio].sort((a,b)=>qualityNumber(b.channels)-qualityNumber(a.channels)||bitrate(b)-bitrate(a))[0]||{};
 return {width:Number(video.width),height:Number(video.height),duration:Number(info.duration),videoBitrate:bitrate(video),audioChannels:qualityNumber(bestAudio.channels),audioBitrate:bitrate(bestAudio),audioTracks:audio.length,subtitleTracks:subs.length,edition:qualityEdition(row,info)};
}
function resolutionRank(q){
 if(!q)return 0;
 const w=Math.max(q.width,q.height),h=Math.min(q.width,q.height);
 return w>=7400||h>=4200?4320:w>=3700||h>=2100?2160:w>=2450||h>=1400?1440:w>=1850||h>=1000?1080:w>=1200||h>=700?720:h>=560?576:h>=470?480:h;
}
function estimatedResolution(row){const q=evidenceFor(row).quality;if(q)return resolutionRank(q);const text=String(row.filename||"");const match=/(?:^|[^0-9])(4320|2160|1440|1080|720|576|480)p(?:[^a-z0-9]|$)/i.exec(text);return match?Number(match[1]):/\b4k\b/i.test(text)?2160:0;}
function qualityCompare(a,b){
 const x=evidenceFor(a).quality,y=evidenceFor(b).quality;
 for(const key of ["resolution","videoBitrate","audioChannels","audioBitrate","audioTracks","subtitleTracks"]){
  const av=key==="resolution"?estimatedResolution(a):qualityNumber(x?.[key]),bv=key==="resolution"?estimatedResolution(b):qualityNumber(y?.[key]);
  if(av!==bv&&(key==="resolution"||av&&bv))return bv-av;
 }
 return Number(!!b.manualMatch||!!b.manualFields)-Number(!!a.manualMatch||!!a.manualFields)||Number(!!b.completed)-Number(!!a.completed)||Number(b.lastPlayed||0)-Number(a.lastPlayed||0)||Number(b.position||0)-Number(a.position||0)||String(a.nativePath).localeCompare(String(b.nativePath));
}
function compatibleQuality(a,b){
 if(a.kind==='movie'&&b.kind==='movie'){const api=window.DKCollections;if((api?.editionOverride(a)||api?.editionOverride(b))&&api?.edition(a)!==api?.edition(b))return false;}
 const x=evidenceFor(a),y=evidenceFor(b);
 if(x.full&&y.full&&x.full===y.full&&a.size===b.size)return true;
 const u=x.quality,v=y.quality;if(!u||!v||u.edition!==v.edition)return false;
 // Require a known production and numbered episode, not a title-only guess.
 if(a.kind==="tv"){const e=seriesEdition(a);if(!(e.year||e.provider)||Number(a.episode)<1||Number(a.season)<0)return false;
  if(a.metadataVerified&&b.metadataVerified&&a.episodeTitle&&b.episodeTitle&&seriesKey(a.episodeTitle)!==seriesKey(b.episodeTitle))return false;
 }else if(!(Number(a.year)>=1900&&Number(a.year)<=2099))return false;
 for(const provider of ["Imdb","Tmdb","Tvmaze","Tvdb"]){const id=r=>r.manualMatch?.providerIds?.[provider]||r.jellyfinIdentity?.providerIds?.[provider];if(id(a)&&id(b)&&String(id(a))!==String(id(b)))return false;}
 // Very close durations reduce the chance of combining different cuts.
 return Math.abs(u.duration-v.duration)<=Math.min(2,Math.max(.25,Math.min(u.duration,v.duration)*.001));
}
function sameMovieIdentity(a,b){
 if(a.kind!=="movie"||b.kind!=="movie"||a.classificationReview||b.classificationReview)return false;
 const key=window.DKCollections?.movieIdentity(a);if(!key||key!==window.DKCollections?.movieIdentity(b))return false;
 const id=(r,p)=>r.manualMatch?.providerIds?.[p]||r.jellyfinIdentity?.providerIds?.[p]||(p==="Imdb"?r.movieDetails?.imdbId:null);
 for(const p of ["Imdb","Tmdb","Tvdb"]){const x=id(a,p),y=id(b,p);if(x&&y&&String(x)!==String(y))return false;}
 // Numbered discs/parts are not interchangeable versions of a whole film.
 if([a,b].some(r=>/\b(?:disc|cd|part)[ ._-]*[1-9]\b/i.test(String(r.filename||"").replace(/[._-]+/g," "))&&!/\bpart\s+[1-9]\b/i.test(r.title||"")))return false;
 return true;
}
function suppressExactDuplicates(rows){
 const hidden=new Set(),review=[],nextGroups=new Map(),nextAliases=new Map();
 for(const candidates of duplicateCandidates(rows)){
  const groups=[];for(const row of [...candidates].sort(qualityCompare)){const group=groups.find(g=>g.every(other=>row.kind==="movie"?sameMovieIdentity(row,other)||compatibleQuality(row,other):compatibleQuality(row,other)));if(group)group.push(row);else groups.push([row]);}
  for(const group of groups){if(group.length<2)continue;const copies=window.DKCollections?.choosePreferredVersion(group)||group;review.push(copies);nextGroups.set(copies[0].id,copies);for(const row of copies){nextAliases.set(row.id,copies[0].id);if(row!==copies[0])hidden.add(row.id);}}
 }
 duplicateReview=review;versionGroups=nextGroups;versionRepresentative=nextAliases;window.DKCollections?.setVersionGroups?.(review);
 return rows.filter(r=>!hidden.has(r.id));
}
const historyStamp=r=>Math.max(0,...["lastPlayed","watchedChangedAt","watchResetAt","sequenceStartedAt","continueSelectedAt"].map(k=>Number(r[k])||0));
async function handoffDuplicateHistory(){
 for(const group of duplicateReview){const target=group[0],source=group.filter(r=>r===target||compatibleQuality(target,r)).reduce((best,r)=>historyStamp(r)>historyStamp(best)?r:best,target);
  if(source!==target&&historyStamp(source)>historyStamp(target)){try{const updated=await store.inheritDuplicateHistory(target,source);if(updated)Object.assign(target,updated);}catch(_){}}
 }
}
function scheduleDuplicateVerification(){
 if(!nativeBridge?.duplicateHash||duplicateVerifying||duplicateTimer)return;
 duplicateTimer=setTimeout(()=>{duplicateTimer=null;if(scanning||maintaining){scheduleDuplicateVerification();return;}if(document.hidden)return;void verifyDuplicates();},1500);
}
async function verifyDuplicates(force=false){
 if(duplicateVerifying||!nativeBridge?.duplicateHash)return;
 duplicateVerifying=true;let saved=0,failed=0;
 try{
  const groups=duplicateCandidates(await store.entries());
  const key=JSON.stringify(groups.map(g=>g.map(r=>[r.id,evidenceStamp(r),duplicateIdentity(r)])));
  if(!force&&key===duplicatePassKey)return;
  const getHash=async(r,stage)=>{
   const cached=evidenceFor(r)[stage];if(/^[a-f0-9]{64}$/.test(cached||""))return cached;
   if(scanning||maintaining||document.hidden)return null;
   try{const result=await nativeBridge.duplicateHash({id:r.id,nativePath:r.nativePath,size:r.size,modified:r.modified},stage);
    if(await store.recordDuplicateEvidence(r,result)){r.duplicateEvidence={...evidenceFor(r),stamp:evidenceStamp(r),[stage]:result.hash};saved++;return result.hash;}
   }catch(_){failed++;}
   return null;
  };
  let interrupted=false;
  for(const group of groups){
   if(scanning||maintaining||document.hidden){interrupted=true;break;}
   for(const row of group){
    if(scanning||maintaining||document.hidden){interrupted=true;break;}
    if(evidenceFor(row).quality)continue;
    try{const info=await nativeBridge.fileInfo(row.id,row.nativePath,{size:row.size,modified:row.modified}),quality=qualityFacts(row,info);
     if(!quality){failed++;continue;}
     if(await store.recordDuplicateEvidence(row,{stage:"quality",quality})){row.duplicateEvidence={...evidenceFor(row),stamp:evidenceStamp(row),quality};saved++;}
    }catch(_){failed++;}
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   const sizes=new Map();for(const row of group){if(!sizes.has(row.size))sizes.set(row.size,[]);sizes.get(row.size).push(row);}
   for(const sameSize of sizes.values())if(sameSize.length>1){
    const samples=new Map();
    for(const row of sameSize){const hash=await getHash(row,"sample");if(hash){if(!samples.has(hash))samples.set(hash,[]);samples.get(hash).push(row);}}
    for(const matches of samples.values())if(matches.length>1)for(const row of matches){if(scanning||maintaining||document.hidden){interrupted=true;break;}await getHash(row,"full");await new Promise(resolve=>setTimeout(resolve,50));}
   }
   await uiYield();
  }
  duplicateFailures=failed;if(!interrupted)duplicatePassKey=key;
 }catch(_){duplicateFailures=failed+1;}
 finally{duplicateVerifying=false;if(saved){invalidateCatalogue();if(!scanning&&!maintaining&&!document.hidden)void render();}if(scanning||maintaining)scheduleDuplicateVerification();}
}
async function showMediaDuplicates(force=false){
 if(!force){scheduleDuplicateVerification();return;}
 if(scanning||maintaining){status("Stop the current library operation first.");return;}
 const rows=(await store.entries()).filter(r=>!store.excludedDiscovery(r)&&connectedLibraryItem(r));
 suppressExactDuplicates(rows);
 const dialog=create("dialog","dk-collection-dialog dk-duplicate-dialog"),list=create("div","dk-duplicate-list"),close=create("button","btn","Close");
 close.type="button";close.onclick=()=>dialog.close();
 const hidden=duplicateReview.reduce((n,g)=>n+g.length-1,0);
 const notice=create("p","helper",hidden+" alternate copies excluded from display. One card per matching movie identity; alternate cuts and encodes remain selectable. Measured resolution or filename estimate ranks versions. TV duplicates still require compatible evidence. Original files remain on disk. Conflicting identities stay separate."+(duplicateFailures?" Some files could not be verified.":""));
 const refresh=create("button","btn small","Verify again");refresh.type="button";refresh.onclick=()=>{dialog.close();duplicatePassKey="";void verifyDuplicates(true);};
 dialog.append(create("h2",null,"Automatic Duplicate Manager"),notice,list,refresh,close);
 for(const group of duplicateReview.slice(0,300)){
  const section=create("section","dk-duplicate-group"),first=group[0];section.append(create("strong",null,first.kind==="tv"?seriesLabel(first)+" · "+formatCode(first):first.title+(first.year?" ("+first.year+")":"")));
  for(let i=0;i<group.length;i++){const row=group[i],entry=create("div","dk-duplicate-copy");entry.append(create("p",null,(i===0?"Preferred: ":"Alternate: ")+row.nativePath));const q=evidenceFor(row).quality;if(q)entry.append(create("p","helper",q.width+" × "+q.height+" · "+Math.round(q.duration/60)+" min"+(q.videoBitrate?" · "+(q.videoBitrate/1000000).toFixed(2)+" Mbps video":"")+" · "+q.audioTracks+" audio / "+q.subtitleTracks+" subtitle tracks"));const show=create("button","btn small","Show in Folder");show.type="button";show.onclick=()=>void nativeBridge.showInFolder(row.id,row.nativePath).catch(e=>{notice.textContent=String(e.message||e);});entry.append(show);section.append(entry);}list.append(section);
 }
 if(!duplicateReview.length)list.append(create("p","helper",duplicateVerifying?"Verification is running.":"No matching duplicate groups yet."));
 if(duplicateReview.length>300)list.append(create("p","helper","Showing first 300 verified groups."));
 document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)scheduleDuplicateVerification();});
function refreshSeasonWatched(){
  const count=$("seasonWatchedCount");
  if(!count||!selectedSeries)return;
  const rows=catalogueSeries(selectedSeries).filter(x=>x.season===selectedSeason);
  count.textContent=say(rows.filter(x=>x.completed).length+" of "+rows.length+" watched","Просмотрено "+rows.filter(x=>x.completed).length+" из "+rows.length);
}
function refreshWatchedCards(){
  ensureCatalogueIndex();
  for(const card of document.querySelectorAll("#libraryCollection .library-card,#continueWatching .library-card,#libraryUpNext .library-card,#dkCinemaShelves .library-card")){
    const row=all[rowById.get(card.dataset.libraryId)];
    if(row)paintWatchedCard(card,row,card.dataset.displayRole==="series");
  }
  refreshSeasonWatched();
}
// List-view facts come from indexed files and verified metadata; a blank field
// stays absent rather than becoming a fabricated label or inferred rating.
function listCardFacts(row,series){
 const facts=[],year=cinemaYear(row),genres=cinemaGenres(row),rating=cinemaRating(row);
 if(year>=1900&&year<=2100)facts.push(String(year));
 if(genres.length)facts.push(genres.slice(0,2).join(" / "));
 if(Number.isFinite(rating)&&rating>0)facts.push("★ "+rating.toFixed(1)+"/10");
 if(series&&row.kind==="tv"){
  const episodes=seriesRows(row).filter(x=>x.kind==="tv"&&!x.missing);
  const seasons=new Set(episodes.map(x=>Number(x.season)).filter(x=>Number.isInteger(x)&&x>0));
  if(seasons.size)facts.push(seasons.size+" "+(seasons.size===1?"season":"seasons"));
  if(episodes.length)facts.push(episodes.length+" "+(episodes.length===1?"episode":"episodes"));
 }else{
  if(row.kind==="tv"&&Number(row.episode)>0)facts.push(formatCode(row));
  const duration=Number(row.duration);
  if(Number.isFinite(duration)&&duration>=60){
   const mins=Math.round(duration/60);
   facts.push(mins>=60?Math.floor(mins/60)+"h "+String(mins%60).padStart(2,"0")+"m":mins+" min");
  }
  const match=String(row.filename||"").match(/\.([a-z0-9]{2,6})$/i);
  if(match)facts.push(match[1].toUpperCase());
  if(row.missing||row.unavailable)facts.push("Unavailable");
  else if(row.completed)facts.push("Watched");
  else if(currentProgress(row)>10)facts.push("In progress");
 }
 return facts.slice(0,8);
}
let cardArtworkObserver=null;
const cachedArtworkQueue=[],cachedArtworkReading=new Map(),cachedDetailsQueue=new Map();
let cacheReadBusy=false,cacheReadScheduled=false,detailsBusy=0;
const ART_CACHE_BATCH=16,DETAILS_QUEUE_LIMIT=48;
// Disk-only lookahead outside the mounted row window.
function posterLookahead(total,start,end,columns,direction,limit=48){
 const next=[],previous=[],ahead=Math.min(limit,columns*8),behind=Math.min(limit,columns*3);
 if(direction>=0){
  for(let i=end;i<Math.min(total,end+ahead);i++)next.push(i);
  for(let i=start-1;i>=Math.max(0,start-behind);i--)previous.push(i);
 }else{
  for(let i=start-1;i>=Math.max(0,start-ahead);i--)next.push(i);
  for(let i=end;i<Math.min(total,end+behind);i++)previous.push(i);
 }
 return next.concat(previous).slice(0,limit);
}
function createRecentMisses(limit,ttl,now=()=>Date.now()){
 const entries=new Map();
 return {
  has(id){const end=entries.get(id);if(end===undefined)return false;if(end<=now()){entries.delete(id);return false;}return true;},
  mark(id){entries.delete(id);entries.set(id,now()+ttl);while(entries.size>limit)entries.delete(entries.keys().next().value);},
  delete(id){entries.delete(id);},clear(){entries.clear();},size(){return entries.size;}
 };
}
const posterDiskMisses=createRecentMisses(2048,30000);
const posterPrefetch=new Map();
const PREFETCH_BATCH=8;
function updatePosterPrefetch(owner,ids){posterPrefetch.set(owner,new Set(ids));scheduleCacheRead();}
function takePosterPrefetch(){
 const result=new Set();
 for(const [owner,ids] of posterPrefetch){
  for(const id of ids){
   ids.delete(id);
   if(memoryArtwork.has(id)||posterDiskMisses.has(id)||cachedArtworkReading.has(id))continue;
   result.add(id);
   if(result.size>=PREFETCH_BATCH)break;
  }
  if(!ids.size)posterPrefetch.delete(owner);
  if(result.size>=PREFETCH_BATCH)break;
 }
 return [...result];
}
function scheduleCacheRead(){
 if(!cacheReadScheduled){cacheReadScheduled=true;queueMicrotask(()=>{cacheReadScheduled=false;void pumpCachedArtwork();});}
}

function validArtworkTask(task){return task.epoch===renderEpoch&&task.box.isConnected;}
function queueCachedDetails(task){
 if(task.scene||!nativeBridge||!artworkFinder||titleAttempted.has(task.row.id)||networkTitleCount>=TITLE_LOOKUP_LIMIT)return;
 const latest=catalogueItem(task.row.id)||task.row;
 if(latest.kind==="movie"?!!latest.movieDetails:task.series||!!latest.metadataVerified)return;
 if(cachedDetailsQueue.size>=DETAILS_QUEUE_LIMIT)return;
 cachedDetailsQueue.set(task.row.id,task);pumpCachedDetails();
}
function pumpCachedDetails(){
 if(scanning||maintaining||detailsBusy||imageQueue.length||artworkBusy||cacheReadBusy||cachedArtworkQueue.length)return;
 while(cachedDetailsQueue.size){
  const [id,task]=cachedDetailsQueue.entries().next().value;cachedDetailsQueue.delete(id);
  if(!validArtworkTask(task))continue;
  detailsBusy++;
  void fillCachedDetails(task.row,task.series).catch(()=>{}).finally(()=>{detailsBusy--;setTimeout(pumpCachedDetails,0);});
  return;
 }
}
function joinPosterRead(ticket,task){
 if(!ticket||ticket.invalidated||!Array.isArray(ticket.views))return false;
 if(!ticket.views.includes(task))ticket.views.push(task);
 return true;
}
function enqueueCachedArtwork(task){
 if(task.box.querySelector("img")||cachedArtworkQueue.includes(task)||imageQueue.includes(task)||cachedArtworkReading.get(task.id)?.views?.includes(task))return;
 const blob=recentArtwork(task.id);
 if(blob){displayArtwork(task,blob,true);queueMicrotask(()=>{if(validArtworkTask(task))queueCachedDetails(task);});return;}
 // A scroll into an in-flight disk-only prefetch should promote that
 // existing read to a visible request, not enqueue a second transaction.
 if(joinPosterRead(cachedArtworkReading.get(task.id),task))return;
 if(posterDiskMisses.has(task.id)){if(validArtworkTask(task)&&!task.box.querySelector("img")){imageQueue.push(task);void pumpArtwork();}return;}
 cachedArtworkQueue.push(task);scheduleCacheRead();
}
function artworkTaskDistance(task){
 const r=task.box.getBoundingClientRect();
 return Math.max(0,-r.bottom,r.top-window.innerHeight,-r.right,r.left-window.innerWidth);
}
async function pumpCachedArtwork(){
 if(cacheReadBusy)return;
 cacheReadBusy=true;
 try{
  while(cachedArtworkQueue.length||posterPrefetch.size){
   // Cache hits always bypass the network/metadata worker slots.
   const tasks=cachedArtworkQueue.splice(0).filter(validArtworkTask);
   const priorities=tasks.map(task=>({task,distance:artworkTaskDistance(task)})).sort((a,b)=>a.distance-b.distance);
   const groups=new Map();
   for(const {task} of priorities){
    const blob=recentArtwork(task.id);
    if(blob){displayArtwork(task,blob);queueCachedDetails(task);continue;}
    if(!groups.has(task.id)&&groups.size>=ART_CACHE_BATCH){cachedArtworkQueue.push(task);continue;}
    if(!groups.has(task.id))groups.set(task.id,[]);
    groups.get(task.id).push(task);
   }
   if(!groups.size){for(const id of takePosterPrefetch())groups.set(id,[]);}
   if(!groups.size)continue;
   const epoch=renderEpoch;
   const ids=[...groups.keys()],tickets=ids.map(id=>{const ticket={invalidated:false,views:groups.get(id)};cachedArtworkReading.set(id,ticket);return ticket;});
   let blobs,readFailed=false;
   try{blobs=store.artworkBatch?await store.artworkBatch(ids):await Promise.all(ids.map(async id=>(await store.artwork(id))?.blob||null));}
   catch(_){readFailed=true;blobs=ids.map(()=>null);}
   for(let i=0;i<ids.length;i++){
    const id=ids[i],ticket=tickets[i];cachedArtworkReading.delete(id);
    const views=ticket.views.filter(validArtworkTask);
    if(ticket.invalidated){for(const view of views)cachedArtworkQueue.push(view);continue;}
    const blob=blobs[i];
    if(blob){posterDiskMisses.delete(id);if(views.length||epoch===renderEpoch)rememberArtwork(id,blob);for(const view of views){displayArtwork(view,blob);queueCachedDetails(view);}}
    else {if(!readFailed&&epoch===renderEpoch)posterDiskMisses.mark(id);for(const view of views)if(!view.box.querySelector("img"))imageQueue.push(view);}
   }
   void pumpArtwork();
   if(cachedArtworkQueue.length||posterPrefetch.size)await uiYield();
  }
 }finally{cacheReadBusy=false;pumpCachedDetails();}
}
const changedPosterIds=new Set();
let changedPosterFrame=0;
function scheduleChangedPoster(id){
 changedPosterIds.add(id);
 if(changedPosterFrame)return;
 changedPosterFrame=requestAnimationFrame(()=>{
  changedPosterFrame=0;
  const ids=new Set(changedPosterIds);changedPosterIds.clear();
  for(const box of document.querySelectorAll(".library-poster[data-dk-art-id]")){
   const task=box.dkArtworkTask;
   if(task&&ids.has(task.id)&&validArtworkTask(task)&&!box.querySelector("img")){
    task.decodeRetried=false;enqueueCachedArtwork(task);
   }
  }
 });
}
function queueVisibleArtwork(task){
 task.box.dkArtworkTask=task;task.box.dataset.dkArtId=task.id;
 // Revisited cards can attach the saved image before insertion in the DOM.
 const blob=recentArtwork(task.id);
 if(blob){displayArtwork(task,blob,true);queueMicrotask(()=>{if(validArtworkTask(task))queueCachedDetails(task);});return;}
 if(typeof IntersectionObserver!=="function"){enqueueCachedArtwork(task);return;}
 if(!cardArtworkObserver)cardArtworkObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){if(!entry.isIntersecting)continue;
   const box=entry.target;cardArtworkObserver.unobserve(box);const pending=box.dkPendingArtwork;delete box.dkPendingArtwork;
   if(pending&&validArtworkTask(pending))enqueueCachedArtwork(pending);
  }
 },{rootMargin:"2800px 1400px"});
 task.box.dkPendingArtwork=task;cardArtworkObserver.observe(task.box);
}
function paintFavoriteStar(star){
 const active=window.DKCollections?.has(star.dkFavoriteRow,star.dkFavoriteScope);
 star.textContent=active?"★":"☆";star.setAttribute("aria-pressed",String(!!active));star.title=(active?"Remove from":"Add to")+" Favourites";star.setAttribute("aria-label",star.title);
}
function refreshFavoriteStars(){for(const star of document.querySelectorAll(".dk-favorite-star"))paintFavoriteStar(star);}

/* Cinema previews: on-demand, one hover decoder, no changes to playback history. */
const cinemaPreviewCache=new Map();
function previewMemo(key,work){
 const now=Date.now(),cached=cinemaPreviewCache.get(key);
 if(cached&&cached.until>now)return cached.promise;
 const entry={until:now+600000,promise:null};
 entry.promise=Promise.resolve().then(work).then(value=>{if(!value||Array.isArray(value)&&!value.length)entry.until=Date.now()+60000;return value;},()=>{entry.until=Date.now()+30000;return null;});
 cinemaPreviewCache.delete(key);cinemaPreviewCache.set(key,entry);
 while(cinemaPreviewCache.size>160)cinemaPreviewCache.delete(cinemaPreviewCache.keys().next().value);
 return entry.promise;
}
const previewID=value=>/^tt\d{7,10}$/.test(String(value||""))?String(value):"";
const previewNorm=value=>String(value||"").normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim().replace(/\babbot{1,2} and costell?o\b/g,"abbott and costello");
function previewTitle(row){
 if(row.kind==="tv"){
  const edition=seriesEdition(row),record=seriesMetadata.get(seriesIdentity(row))||{};
  return {title:record.title||edition.title||row.series,year:Number(record.year||edition.year)||0,kind:"series",
   id:previewID(record.details?.imdbId||record.providerIds?.Imdb||record.imdbId)};
 }
 return {title:row.movieTitle||row.title,year:Number(row.movieYear||row.year)||0,kind:"movie",localId:row.source==="native"?row.id:null,localPath:row.source==="native"?row.nativePath:null,
  id:previewID(row.manualMatch?.providerIds?.Imdb||row.movieDetails?.imdbId||row.jellyfinIdentity?.providerIds?.Imdb||row.jellyfinIdentity?.imdbId)};
}
const previewYear=value=>Number(String(value||"").match(/^\d{4}/)?.[0])||0;
async function previewJSON(url){
 if(nativeBridge?.metadataRequest){const r=await nativeBridge.metadataRequest(url,"json");return r.ok?JSON.parse(r.text):null;}
 const r=await fetch(url,{credentials:"omit",signal:AbortSignal.timeout(7000)});return r.ok?await r.json():null;
}
async function previewIdentity(info){
 if(previewID(info.id))return info.id;
 if(!info.title||!info.year)return "";
 return await previewMemo("id:"+info.kind+":"+previewNorm(info.title)+":"+info.year,async()=>{
  const query=String(info.title).trim().slice(0,120);
  const data=await previewJSON("https://v3-cinemeta.strem.io/catalog/"+info.kind+"/top/search="+encodeURIComponent(query)+".json");
  const matches=(Array.isArray(data?.metas)?data.metas:[]).filter(m=>previewNorm(m.name)===previewNorm(info.title)&&previewYear(m.year||m.releaseInfo||m.released)===Number(info.year)&&previewID(m.imdb_id||m.id));
  const ids=[...new Set(matches.map(m=>previewID(m.imdb_id||m.id)))];
  return ids.length===1?ids[0]:"";
 })||"";
}
const previewYouTubeID=value=>/^[A-Za-z0-9_-]{11}$/.test(String(value||""))?String(value):"";
function previewTrailerFromMeta(meta){
 const options=[];
 for(const s of Array.isArray(meta?.trailerStreams)?meta.trailerStreams:[]){
  const id=previewYouTubeID(s.ytId),name=String(s.title||s.name||"Trailer");
  if(id&&!/\b(?:fan.?made|reaction|review|clip|concept)\b/i.test(name))options.push({id,name});
 }
 for(const s of Array.isArray(meta?.trailers)?meta.trailers:[]){
  const id=previewYouTubeID(s.source),name=String(s.name||s.type||"");
  if(id&&/trailer/i.test(s.type||name)&&!/\b(?:fan.?made|reaction|review|clip|concept)\b/i.test(name))options.push({id,name});
 }
 options.sort((a,b)=>Number(/official/i.test(b.name))-Number(/official/i.test(a.name)));
 return options[0]?.id||"";
}
function applePreviewURL(raw){
 try{const u=new URL(raw);if(!["http:","https:"].includes(u.protocol)||u.username||u.password||u.port||!/(?:^|\.)(?:apple\.com|mzstatic\.com)$/.test(u.hostname)||!/\.m(?:p4|4v)(?:$)/i.test(u.pathname))return "";u.protocol="https:";return u.href;}catch(_){return "";}
}
let applePreviewAt=0;
async function previewApple(info){
 if(info.kind!=="movie"||!info.title||!info.year)return null;
 return previewMemo("apple:"+previewNorm(info.title)+":"+info.year,async()=>{
  if(Date.now()-applePreviewAt<3200)return null;applePreviewAt=Date.now();
  const url="https://itunes.apple.com/search?"+new URLSearchParams({term:String(info.title).slice(0,130),country:"US",media:"movie",entity:"movie",limit:"20"});
  const data=await previewJSON(url);
  const matches=(Array.isArray(data?.results)?data.results:[]).filter(r=>r.kind==="feature-movie"&&previewNorm(r.trackName)===previewNorm(info.title)&&previewYear(r.releaseDate)===Number(info.year)&&applePreviewURL(r.previewUrl));
  const urls=[...new Set(matches.map(r=>applePreviewURL(r.previewUrl)))];
  return urls.length===1?urls[0]:null;
 });
}
const localExtraCache=new Map();
async function localMovieExtras(info){if(!nativeBridge?.localExtras||!info?.localId||!info.localPath)return [];const key=info.localId+":"+info.localPath,old=localExtraCache.get(key);if(old&&old.until>Date.now())return old.work;const work=Promise.resolve(nativeBridge.localExtras(info.localId,info.localPath)).then(rows=>Array.isArray(rows)?rows.filter(r=>typeof r.url==="string"&&r.url.startsWith("file://")&&typeof r.title==="string").slice(0,40):[]).catch(()=>[]);localExtraCache.set(key,{until:Date.now()+60000,work});while(localExtraCache.size>128)localExtraCache.delete(localExtraCache.keys().next().value);return work;}
async function cinemaTrailer(info){
 const extras=await localMovieExtras(info),local=extras.find(r=>r.kind==="Trailer");if(local)return {direct:local.url,local:true,title:local.title};
 const key="trailer:"+info.kind+":"+(info.id||previewNorm(info.title)+":"+info.year);
 return previewMemo(key,async()=>{
  const [id,direct]=await Promise.all([previewIdentity(info).catch(()=>""),previewApple(info).catch(()=>null)]);
  const meta=id?await previewJSON("https://v3-cinemeta.strem.io/meta/"+info.kind+"/"+id+".json").catch(()=>null):null;
  const youtube=previewTrailerFromMeta(meta?.meta);
  return direct||youtube?{direct,youtube}:null;
 });
}
// Keep the official remote API inside an opaque-origin sandboxed data
// document. It must never execute in the Library's privileged JS context.
function youtubeTrailerDocument(id,hover){
 const video=previewYouTubeID(id);if(!video)return "";
 return '<!doctype html><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body,#yt{width:100%;height:100%;margin:0;background:#000;overflow:hidden}</style><div id="yt"></div><script>'+
 'let player;const tell=s=>parent.postMessage({dkTrailer:s},"*");window.onYouTubeIframeAPIReady=()=>{try{player=new YT.Player("yt",{host:"https://www.youtube-nocookie.com",width:"100%",height:"100%",videoId:'+JSON.stringify(video)+',playerVars:{autoplay:0,controls:1,playsinline:1,rel:0,widget_referrer:"https://dk-kinehall-metro-gold.desktop/"},events:{onReady:()=>tell("ready"),onError:()=>tell("error"),onStateChange:e=>{if(e.data===1)tell("playing");if(e.data===0)tell("ended");}}});}catch(e){tell("error");}};window.addEventListener("message",e=>{if(e.source!==parent||e.data!=="dk-play-trailer"||!player)return;try{'+(hover?'player.mute();':'')+'player.playVideo();}catch(e){tell("error");}});const script=document.createElement("script");script.src="https://www.youtube.com/iframe_api";script.onerror=()=>tell("error");document.head.append(script);<\/script>';
}
function trailerVisible(box){
 const r=box.getBoundingClientRect();if(r.width<200||r.height<200)return false;
 let left=Math.max(0,r.left),top=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
 for(let p=box.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(s.overflowX+" "+s.overflowY)){const b=p.getBoundingClientRect();left=Math.max(left,b.left);top=Math.max(top,b.top);right=Math.min(right,b.right);bottom=Math.min(bottom,b.bottom);}}
 return Math.max(0,right-left)*Math.max(0,bottom-top)>=r.width*r.height*.5;
}
let activeCinemaPreview=null;
function stopCinemaPreview(){
 const state=activeCinemaPreview;if(!state)return;activeCinemaPreview=null;
 clearTimeout(state.timer);clearInterval(state.check);state.dispose?.();
}
function cinemaPreviewMedia(parent,trailer,{hover=false,valid=()=>true}={}){
 let node=null,dead=false,timeout=0,frameListener=null;
 const cleanup=()=>{clearTimeout(timeout);if(frameListener){window.removeEventListener("message",frameListener);frameListener=null;}parent.classList.remove("dk-trailer-playing","dk-youtube-trailer");if(node?.tagName==="VIDEO"){node.pause();node.removeAttribute("src");node.load();}node?.remove();node=null;};
 const dispose=()=>{dead=true;cleanup();};
 const frame=()=>{
  cleanup();if(dead||!valid())return;
  const fallback=()=>{cleanup();if(dead||!valid())return;if(hover){queueMicrotask(()=>{if(!dead&&valid())stopCinemaPreview();});return;}const hint=create("p","helper",trailer.youtube?"Embedded playback unavailable. Use Watch on YouTube below.":"Trailer playback unavailable.");parent.append(hint);node=hint;};
  if(!previewYouTubeID(trailer.youtube)||!nativeBridge?.internalPages||hover&&!trailerVisible(parent)){fallback();return;}
  const f=document.createElement("iframe");node=f;f.title="YouTube trailer";f.className="dk-cinema-trailer-frame dk-youtube-trailer-frame";
  f.setAttribute("sandbox","allow-scripts allow-same-origin allow-presentation");f.setAttribute("allow","autoplay; encrypted-media; fullscreen; picture-in-picture");f.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
  let ready=false;frameListener=e=>{if(dead||!valid()||node!==f||e.source!==f.contentWindow||!e.data||typeof e.data!=="object")return;const state=e.data.dkTrailer;
   if(state==="ready"&&!ready){ready=true;if(hover&&!trailerVisible(parent)){fallback();return;}parent.classList.add("dk-youtube-trailer","dk-trailer-playing");clearTimeout(timeout);timeout=setTimeout(fallback,10000);requestAnimationFrame(()=>{if(!dead&&valid()&&node===f)f.contentWindow?.postMessage("dk-play-trailer","*");});}
   else if(state==="playing")clearTimeout(timeout);else if(state==="error")fallback();else if(state==="ended"&&hover)stopCinemaPreview();};
  window.addEventListener("message",frameListener);f.src="data:text/html;charset=utf-8,"+encodeURIComponent(youtubeTrailerDocument(trailer.youtube,hover));parent.append(f);timeout=setTimeout(fallback,12000);
 };
 if(trailer.direct){
  const v=document.createElement("video");node=v;v.className="dk-cinema-trailer-frame";v.preload="metadata";v.playsInline=true;v.muted=hover;v.controls=!hover;
  v.src=trailer.direct;
  const fail=()=>{if(node===v&&!dead&&valid())frame();};
  v.addEventListener("error",fail,{once:true});
  v.addEventListener("playing",()=>{clearTimeout(timeout);if(hover&&valid())parent.classList.add("dk-trailer-playing");},{once:true});
  v.addEventListener("ended",()=>{if(hover)stopCinemaPreview();},{once:true});
  parent.append(v);timeout=setTimeout(fail,8500);void v.play().catch(fail);
 }else frame();
 return dispose;
}
function attachCinemaPreview(card,box,info){
 if(!info.title)return;
 card.addEventListener("pointerenter",event=>{
  if(event.pointerType==="touch"||document.hidden||card.closest(".dk-library-list-view"))return;
  stopCinemaPreview();
  const state={card,timer:0,check:0,dispose:null};activeCinemaPreview=state;
  const valid=()=>activeCinemaPreview===state&&card.isConnected&&!document.hidden&&card.matches(":hover")&&!document.querySelector("dialog[open]")&&!card.closest(".dk-library-list-view")&&card.getClientRects().length>0;
  state.timer=setTimeout(async()=>{
   if(!valid()){if(activeCinemaPreview===state)stopCinemaPreview();return;}
   const trailer=await cinemaTrailer(info);
   if(!valid()||!trailer||!trailer.direct&&!trailer.youtube){if(activeCinemaPreview===state)stopCinemaPreview();return;}
   const layer=create("span","dk-cinema-trailer-hover");layer.setAttribute("aria-hidden","true");
   const badge=create("span","dk-cinema-trailer-label","TRAILER · MUTED");box.append(layer);layer.append(badge);
   const remove=cinemaPreviewMedia(layer,trailer,{hover:true,valid});
   state.dispose=()=>{remove();layer.remove();};
   state.check=setInterval(()=>{if(!valid()&&activeCinemaPreview===state)stopCinemaPreview();},500);
  },2000);
 });
 const leave=()=>{if(activeCinemaPreview?.card===card)stopCinemaPreview();};
 card.addEventListener("pointerleave",leave);card.addEventListener("pointerdown",leave);card.addEventListener("contextmenu",leave);
}
window.addEventListener("blur",stopCinemaPreview);window.addEventListener("pagehide",stopCinemaPreview);
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopCinemaPreview();});
function cinemaExternalURL(value){
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port)return "";
  const domains=["justwatch.com","youtube.com","youtu.be","netflix.com","disneyplus.com","paramountplus.com","amazon.com","primevideo.com","hulu.com","max.com","hbomax.com","apple.com","peacocktv.com","tubitv.com","pluto.tv","roku.com","starz.com","britbox.com","mubi.com","crunchyroll.com","fandango.com","vudu.com","google.com","microsoft.com","plex.tv","amcplus.com","kanopy.com","hoopladigital.com","criterionchannel.com","shudder.com","sundancenow.com","acorn.tv","rakuten.tv","imdb.com","wikipedia.org","archive.org","loc.gov","fubo.tv","sling.com","philo.com"];
  const indexSearch=u.hostname==="thepiratebay.org"&&/^\/search\/[^/]+\/1\/99\/0$/.test(u.pathname)&&!u.search&&!u.hash;
  return indexSearch||domains.some(d=>u.hostname===d||u.hostname.endsWith("."+d))?u.href:"";
 }catch(_){return "";}
}
function cinemaExternal(anchor,url){
 const safe=cinemaExternalURL(url);if(!safe)return null;
 anchor.href=safe;anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";
 if(nativeBridge?.openCinemaLink)anchor.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();void nativeBridge.openCinemaLink(safe).catch(()=>status("Could not open the browser."));});
 return anchor;
}
function showCinemaTrailer(info){
 stopCinemaPreview();
 const dialog=create("dialog","dk-cinema-trailer-dialog"),title=create("h2",null,info.title||"Trailer"),close=cinemaButton("Close","Close",()=>dialog.close()),body=create("div","dk-cinema-trailer-screen"),message=create("p","helper","Finding the trailer…");
 dialog.append(title,body,message,close);document.body.append(dialog);dialog.showModal();
 let dispose=()=>{};dialog.addEventListener("close",()=>{dispose();dialog.remove();},{once:true});
 void cinemaTrailer(info).then(trailer=>{
  if(!dialog.open)return;
  if(!trailer){message.textContent="No verified trailer is available.";const search=create("a","btn","Search YouTube for trailer");if(cinemaExternal(search,"https://www.youtube.com/results?search_query="+encodeURIComponent([info.title,info.year,"official trailer"].filter(Boolean).join(" "))))message.after(search);return;}
  dispose=cinemaPreviewMedia(body,trailer,{valid:()=>dialog.open});
  message.textContent=trailer.local?"Local trailer · no internet required":trailer.direct?"Trailer preview from Apple; availability may vary.":"YouTube trailer · external link available if embedding is restricted.";
  if(trailer.youtube){const link=create("a","btn","Watch on YouTube");if(cinemaExternal(link,"https://www.youtube.com/watch?v="+trailer.youtube))message.after(link);}
 });
}
function watchHubOffers(data){
 const result=[],seen=new Set();
 for(const item of Array.isArray(data?.streams)?data.streams:[]){
  const url=cinemaExternalURL(item?.externalUrl),name=String(item?.name||"").trim().slice(0,100),description=String(item?.title||item?.description||"").trim().slice(0,150);
  if(!url||!name||seen.has(url))continue;
  const parsed=new URL(url);
  if(parsed.pathname==="/"&&!parsed.search||/^\/(?:search|home)\/?$/i.test(parsed.pathname))continue;
  if(Array.isArray(item.geos)&&item.geos.length&&!item.geos.some(x=>String(x).toLowerCase()==="us"))continue;
  seen.add(url);result.push({name,url,description:description|| (item.isSubscription?"Subscription":"See provider")});
  if(result.length>=40)break;
 }
 return result;
}
async function cinemaOffers(info){
 const id=await previewIdentity(info);if(!id)return null;
 // A series ID without an episode is not an episode availability claim.
 const target=info.kind==="series"?id+":1:1":id;
 return previewMemo("watchhub:US:"+info.kind+":"+target,async()=>{
  const path="/stream/"+info.kind+"/"+target+".json";
  let data=await previewJSON("https://watchhub-us.strem.io"+path).catch(()=>null);
  if(!Array.isArray(data?.streams))data=await previewJSON("https://watchhub.strem.io"+path).catch(()=>null);
  return Array.isArray(data?.streams)?watchHubOffers(data):null;
 });
}

function createCard(row,{resume=false,series=false,next=false}={}){
  // Separate native buttons for playback and watched status. A button
  // inside another button is invalid and can trigger the wrong action.
  const card=create(nativeBridge?"div":"button","library-card"+((row.missing||row.unavailable)?" library-unavailable":""));
  if(!nativeBridge)card.type="button";
  card.dataset.libraryId=row.id;
  card.dataset.displayRole=series?"series":resume?"resume":next?"next":"entry";
  const box=coverShell();
  const title=create("span","library-card-title",
    series?displaySeriesName(row):row.kind==="tv"?
      (resume||next?displaySeriesName(row)+" · "+formatCode(row):formatCode(row)):
      (nativeBridge?localized(row,"title",row.title):mediaName(row)));
  const detail=create("span","library-card-detail",
    series?"":row.kind==="tv"?localized(row,"title",row.episodeTitle||""):row.year||"");
  if(row.kind==="movie"&&window.DKCollections){const version=window.DKCollections.edition(row);if(version)detail.textContent=[row.year,editionName(version)].filter(Boolean).join(" · ");}
  if(row.classificationReview||row.kind==="tv"&&!Number(row.episode)&&!series){detail.textContent=[detail.textContent,say("Check classification","Проверить категорию")].filter(Boolean).join(" · ");}
  card.append(box,title,detail);
  if(!series&&versionsFor(row).length>1)detail.textContent=[detail.textContent,versionsFor(row).length+" versions"].filter(Boolean).join(" · ");
  if(cinema&&libraryViews[cardViewKey(row,resume,next,series)]==="list"&&!resume&&!next){
   const facts=listCardFacts(row,series);
   if(facts.length){
    const meta=create("span","dk-list-card-facts");
    for(const fact of facts)meta.append(create("span","dk-list-fact",fact));
    meta.setAttribute("aria-label","Details: "+facts.join(", "));
    card.append(meta);
   }
  }
  if(cinema&&homePage==="home"&&libraryViews[cardViewKey(row,resume,next,series)]!=="list"&&!resume&&!next){card.classList.add("dk-cinema-overlay-card");box.append(title);}
  if(nativeBridge){
    const open=create("button","dk-library-open-card");
    open.type="button";
    const label=series?say("Open series","Открыть сериал"):resume||next?say("Play video","Воспроизвести видео"):say("Open details","Открыть сведения");
    open.setAttribute("aria-label",label+": "+[title.textContent,detail.textContent].filter(Boolean).join(" · "));
    card.append(open);
  }
  if(nativeBridge&&window.DKCollections){
    const star=create("button","dk-favorite-star");star.type="button";
    const scope=series?"series":"episode";star.dkFavoriteRow=row;star.dkFavoriteScope=scope;
    paintFavoriteStar(star);star.addEventListener("pointerdown",event=>event.stopPropagation());star.onclick=event=>{event.preventDefault();event.stopPropagation();if(!window.DKCollections.toggle(row,scope))status("Could not save favourite.","Could not save favourite.",true);else paintFavoriteStar(star);};star.addEventListener("dblclick",event=>{event.preventDefault();event.stopPropagation();});card.append(star);
  }
  if(nativeBridge)paintWatchedCard(card,row,series);
  else if(resume){
    const bar=create("span","library-progress");
    const fill=create("span");
    const duration=Number(row.duration)||0;
    fill.style.width=duration>0?
      Math.max(3,Math.min(100,100*currentProgress(row)/duration))+"%":"10%";
    bar.append(fill);box.append(bar);
  }
  if(row.missing||row.unavailable)card.title=say("File unavailable: reconnect its drive",
    "Файл недоступен: подключите накопитель");
  card.addEventListener("contextmenu",event=>{
    if(!nativeBridge)return;
    event.preventDefault();
    if(series&&window.DKCollections){
      showContextMenu(row,event.clientX,event.clientY,false,true);return;
    }
    if(series){
      status("Open the TV show to delete an individual episode.",
        "Откройте сериал и выберите серию для удаления.");
      return;
    }
    showContextMenu(catalogueItem(row.id)||row,event.clientX,event.clientY,resume,false,next);
  });
  let detailClickTimer=null;
  const playCard=()=>{const latest=catalogueItem(row.id)||row;if(!series){void openVideo(latest);return;}const episodes=seriesRows(latest).filter(r=>!r.missing&&!r.unavailable&&!r.userHidden&&Number(r.episode)>0).sort((a,b)=>(Number(a.season)||0)-(Number(b.season)||0)||Number(a.episode)-Number(b.episode));const resume=episodes.filter(needsContinue).sort((a,b)=>(Number(b.lastPlayed)||0)-(Number(a.lastPlayed)||0))[0];const pick=resume||episodes.find(r=>!r.completed)||episodes[0];if(pick)void openVideo(pick);else status("No playable episodes available.");};
  const openCard=()=>{
    if(series){
      homePage=null;mode="tv";collectionFilter={kind:"",value:"",query:"",saved:false};
      selectedSeries=seriesIdentity(row);
      selectedSeason=null;
      visibleCount=72;
      void render().then(recordNavigation);
    }else {const latest=catalogueItem(row.id)||row;if(resume||next)void openVideo(latest);else void showMovieDetails(latest,false);}
  };
  card.addEventListener("click",event=>{if(event.target.closest(".dk-favorite-star"))return;if(resume||next||event.detail===0){openCard();return;}clearTimeout(detailClickTimer);if(event.detail>1)return;detailClickTimer=setTimeout(()=>{if(card.isConnected)openCard();},550);});
  card.addEventListener("dblclick",event=>{if(resume||next||event.target.closest(".dk-favorite-star"))return;event.preventDefault();clearTimeout(detailClickTimer);playCard();});
  // Artwork requests are on-demand and bounded; never fetch every poster
  // or hold all image data in memory when a 25,000-file library opens.
  const scene=resume||next;
  queueVisibleArtwork({id:scene?nextSceneId(row):artId(row,series),row,series,scene,box,epoch:renderEpoch});
  if((row.kind==="movie"||series)&&!resume&&!next)attachCinemaPreview(card,box,previewTitle(row));
  return card;
}
function findLocalArtworkFolder(folder,relative,series=false){
  const parent=relative.split("/").slice(0,-1).filter(Boolean);
  return async function(){
    let current=folder.handle;
    const dirs=[current];
    for(const segment of parent){
      current=await current.getDirectoryHandle(segment,{create:false});
      dirs.push(current);
    }
    const stem=String(relative.split("/").at(-1)||"").replace(/\.[^.]+$/,"");
    const sidecarNames=[
      stem+".jpg",stem+".png",stem+".webp",
      stem+"-still.jpg",stem+"-still.png",stem+"-still.webp"
    ];
    const posterNames=[
      "poster.jpg","poster.png","poster.webp",
      "folder.jpg","folder.png","folder.webp",
      "cover.jpg","cover.png","cover.webp"
    ];
    const check=async(dir,names)=>{
      for(const name of names){
        try{
          const file=await(await dir.getFileHandle(name,{create:false})).getFile();
          if(/^image\/(jpeg|png|webp)$/.test(file.type)&&file.size<3*1024*1024)
            return file;
        }catch(_){}
      }
      return null;
    };
    // A mixed movie folder may contain a poster.jpg for an unrelated
    // title. Only a dedicated subfolder may supply generic poster art.
    if(!series){
      const still=await check(dirs.at(-1),sidecarNames);
      if(still)return still;
      if(parent.length){
        const cover=await check(dirs.at(-1),posterNames);
        if(cover)return cover;
      }
    }else if(parent.length){
      // TV show poster belongs to the series directory, not an individual
      // season or episode. Skip a shared collection root entirely.
      const showFolder=parent.length>=2?dirs.at(-2):dirs.at(-1);
      const cover=await check(showFolder,posterNames);
      if(cover)return cover;
    }
    return null;
  };
}
async function saveMovieResult(row,result){
  if(!result?.title)return false;
  await store.updateMetadata(row.id,{movieTitle:result.title,movieYear:result.year,
    movieDetails:result.details,movieProvider:result.provider,jellyfinIdentity:result.identity});
  return true;
}
async function jellyfinArtwork(row,id,series,force){
  if(!nativeBridge?.metadataRequest||!row.nativePath||!row.id)return null;
  const url="dk-jellyfin://catalog/item?"+new URLSearchParams({id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Episode",series:series?"1":"0",force:force?"1":"0"});
  try{
    const response=await nativeBridge.metadataRequest(url,"json");
    if(!response.ok)return null;
    const result=JSON.parse(response.text);
    if(!result?.title||staleSequenceResult(row,result))return null;
    if(row.kind==="movie")await saveMovieResult(row,result);
    else if(!series)await store.updateMetadata(row.id,{episodeTitle:result.title,episodeDetails:result.details,jellyfinIdentity:result.identity});
    else await store.saveHierarchyMetadata(artId(row,true),result);
    const image=await nativeBridge.metadataRequest(url,"image");
    if(!image.ok)return null;
    const blob=new Blob([image.bytes],{type:image.mime});
    if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||blob.size>3*1024*1024)return null;
    if(!await store.saveArtwork(id,blob,"Jellyfin"))return (await store.artwork(id))?.blob||null;return blob;
  }catch(_){return null;}
}
async function verifyMediaCategory(row){
 if(!nativeBridge||row.manualClassification||row.manualMatch||row.manualFields||row.missing)return row;
 const parsed=window.DKMediaMetadata?.parseFilename(row.filename);
 const known=window.DKMediaMetadata?.knownSeriesEpisode?.(row.filename,row.relative);
 if(known&&(row.kind!=="tv"||row.series!==known.series||row.episode!==known.episode||row.season!==known.season||row.year!==known.year)){const match={kind:"tv",title:known.series,series:known.series,season:known.season,episode:known.episode,year:known.year,episodeTitle:row.episodeTitle||"",provider:"TVmaze"};if(await store.applyVerifiedClassification(row,match))return await store.item(row.id)||row;}
 if(!parsed||row.featureClassification||store.knownFeatureSpecial(row.filename,row.relative)||row.kind==="tv"&&Number(row.episode)>0||row.kind==="movie"&&parsed.type!=="episode"&&row.movieMetadataVerified&&!row.classificationReview)return row;
 let result=null;
 if(nativeBridge.metadataRequest){
  try{
   const params={id:row.id,path:row.nativePath,title:parsed.type==="episode"?parsed.series:parsed.title,series:parsed.type==="episode"?parsed.series:row.kind==="tv"?row.series:""};
   if(parsed.year)params.year=parsed.year;
   if(parsed.type==="episode"){params.season=parsed.season;params.episode=parsed.episode;}
   result=await jfCall("classification",params);
  }catch(_){}
 }
 if((!result||result.ambiguous)&&navigator.onLine&&artworkFinder?.classifyMedia){const alternative=await artworkFinder.classifyMedia(row.filename,{seriesHint:row.kind==="tv"?row.series:""});if(alternative&&!alternative.ambiguous&&alternative.exactArchive===true){const {exactArchive,...verified}=alternative;result=verified;}else if(!result)result=alternative;}
 if(result&&staleSequenceResult(row,result))result=null;
 if(result&&await store.applyVerifiedClassification(row,result))return await store.item(row.id)||row;
 return row;
}
async function findArtwork(row,id,series=false,force=false){
  const cache=await store.artwork(id);
  if(cache?.manual){if(force)await jellyfinArtwork(row,id,series,force);return cache.blob;}
  // A stored poster is usable immediately; missing details cannot invalidate it.
  if(cache?.blob&&!force)return cache.blob;
  if(!force&&nativeBridge&&row.source==="native"&&row.nativePath){
    try{
      const picture=await nativeBridge.localCover(
        row.id,row.nativePath,series,row.kind);
      if(picture?.bytes&&picture.mime){
        const blob=new Blob([picture.bytes],{type:picture.mime});
        if(blob.size<=3*1024*1024){
          if(await store.saveArtwork(id,blob,"Local artwork"))return blob;
          return (await store.artwork(id))?.blob||null;
        }
      }
    }catch(_){}
  }
  const folder=folders.find(x=>x.id===row.folderId);
  if(!force&&folder?.handle){
    try{
      const local=await findLocalArtworkFolder(folder,row.relative,series)();
      if(local){
        if(await store.saveArtwork(id,local,"Local folder"))return local;
        return (await store.artwork(id))?.blob||null;
      }
    }catch(_){}
  }
  if(jfRevision)jfChecked.set(id,jfRevision);
  if(!navigator.onLine&&!force)return cache?.blob||null;
  if(nativeBridge&&!force&&artAttempted.has(id))return cache?.blob||null;
  if(nativeBridge&&!force){artAttempted.add(id);setTimeout(()=>artAttempted.delete(id),120000);}
  if(networkArtworkCount>=ARTWORK_LIMIT&&Date.now()-artworkBudgetAt>600000){networkArtworkCount=0;networkTitleCount=0;artworkBudgetAt=Date.now();}
  // Local Jellyfin catalog is preferred when explicitly configured. Failure
  // leaves the existing provider pipeline and cached art intact.
  const jellyfin=await jellyfinArtwork(row,id,series,force);
  if(jellyfin)return jellyfin;
  const latest=await store.item(row.id);if(latest?.manualMatch&&!(series&&row.kind==="tv"&&latest.manualMatch.providerIds?.Tvmaze))return cache?.blob||null;
  let movieResult=null;
  // Native movie metadata is fetched independently of local and cached art.
  if(nativeBridge&&row.kind==="movie"&&(force||!row.movieDetails)&&
     artworkFinder&&navigator.onLine&&(force||networkTitleCount<TITLE_LOOKUP_LIMIT)&&
     (force||!titleAttempted.has(row.id))){
    titleAttempted.add(row.id);
    networkTitleCount++;
    try{
      movieResult=await artworkFinder.find(metadataFilename(row),{details:true});
      if(!movieResult?.title||!movieResult?.details?.description){const canonical=String(row.title||"").replace(/[:]/g,"")+(row.year?" ("+row.year+")":"")+".mkv";if(row.title&&canonical!==metadataFilename(row)){const alternative=await artworkFinder.find(canonical,{details:true});if(alternative?.title&&(!row.year||!alternative.year||Number(row.year)===Number(alternative.year)))movieResult=alternative;}}
      await saveMovieResult(row,movieResult);
    }catch(_){}
  }
  // Episode titles and stills are independent. A cached local poster must
  // not suppress title retrieval. Only visible episodes are requested,
  // and successful titles are persisted to IndexedDB once.
  if(row.kind==="tv"&&!series&&(force||!row.metadataVerified)&&
     artworkFinder?.episodeTitle&&navigator.onLine&&
     (force||networkTitleCount<TITLE_LOOKUP_LIMIT)&&(force||!titleAttempted.has(row.id))){
    titleAttempted.add(row.id);
    networkTitleCount++;
    try{
      const verified=await artworkFinder.episodeTitle(metadataFilename(row));
      if(verified)await store.updateMetadata(row.id,{episodeTitle:verified});
    }catch(_){}
  }
  if(cache?.blob&&!force)return cache.blob;
  if(!artworkFinder||(!force&&networkArtworkCount>=ARTWORK_LIMIT)||!navigator.onLine)
    return cache?.blob||null;
  networkArtworkCount++;
  try{
    const excluded=[];
    for(let attempt=0;attempt<(row.kind==="movie"?4:1);attempt++){
    const result=series&&row.kind==="tv"?await artworkFinder.series(seriesEdition(row).title,{id:latest?.manualMatch?.providerIds?.Tvmaze,year:seriesEdition(row).year||undefined}):attempt===0&&movieResult?movieResult:await artworkFinder.find(row.kind==="movie"&&attempt>0&&row.title?String(row.title).replace(/[:]/g,"")+(row.year?" ("+row.year+")":"")+".mkv":metadataFilename(row),{excludeProviders:excluded,details:!!nativeBridge&&row.kind==="movie"});
    if(series&&row.kind==="tv"&&result?.title)await store.saveHierarchyMetadata(id,{title:result.title,year:result.year,details:result.details,provider:result.provider,providerIds:result.providerIds});
    if(result?.provider)excluded.push(result.provider);
    else if(!result)break;
    // Episode cards use episode stills; the series grid uses series art.
    const url=row.kind==="tv"&&series?
      (nativeBridge?(result?.seriesUrl||result?.fallbackUrl):(result?.fallbackUrl||result?.url)):result?.url;
    if(row.kind==="tv"&&!series&&
       typeof result?.title==="string"&&result.title.trim()&&
       typeof store.updateMetadata==="function"){
      await store.updateMetadata(row.id,{episodeTitle:result.title.trim().slice(0,180),episodeDetails:result.details||undefined})
        .catch(()=>{});
    }
    if(row.kind==="movie"&&result?.title&&(!movieResult||!movieResult.details?.description))await saveMovieResult(row,result);
    if(!url||!/^https:\/\//.test(url)){if(result?.provider&&row.kind==="movie")continue;return cache?.blob||null;}
    let blob;
    if(nativeBridge?.metadataRequest){
      try{const image=await nativeBridge.metadataRequest(url,"image");
      if(!image.ok)continue;
      blob=new Blob([image.bytes],{type:image.mime});}catch(_){continue;}
    }else{
      try{const response=await fetch(url,{credentials:"omit",mode:"cors",cache:"force-cache"});
      if(!response.ok)continue;
      blob=await response.blob();}catch(_){continue;}
    }
    if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||
       !blob.size||blob.size>3*1024*1024)continue;
    if(typeof createImageBitmap==="function"){try{const decoded=await createImageBitmap(blob);decoded.close();}catch(_){continue;}}
    if(await store.saveArtwork(id,blob,result.provider||""))return blob;
    return (await store.artwork(id))?.blob||null;
    }
    return cache?.blob||null;
  }catch(_){return cache?.blob||null;}
}
// Fetch missing descriptive data independently of cached image display.
// Do not repeatedly request a failed match during the same Home session.
const posterDecodeStats={loaded:0,failed:0,retries:0,totalMs:0,maxMs:0};
async function recoverPosterDecode(view,image,blob){
 posterUrls.release(image);image.remove();
 if(!validArtworkTask(view)||view.box.dkArtworkTask!==view)return;
 if(memoryArtwork.get(view.id)===blob)forgetMemoryArtwork(view.id);
 if(view.decodeRetried)return;
 view.decodeRetried=true;posterDecodeStats.retries++;
 try{
  const original=(await store.artwork(view.id))?.blob;
  if(original&&validArtworkTask(view)&&view.box.dkArtworkTask===view&&!view.box.querySelector("img"))displayArtwork(view,original);
 }catch(_){}
}
function displayArtwork(view,blob,allowDetached=false){
  if(view.epoch!==renderEpoch||(!allowDetached&&!view.box.isConnected)||view.box.querySelector("img"))return;
  const image=create("img"),start=performance.now();image.alt="";image.loading="eager";image.decoding="async";
  image.addEventListener("load",()=>{
   const ms=performance.now()-start;posterDecodeStats.loaded++;posterDecodeStats.totalMs+=ms;posterDecodeStats.maxMs=Math.max(posterDecodeStats.maxMs,ms);
  },{once:true});
  image.addEventListener("error",()=>{posterDecodeStats.failed++;void recoverPosterDecode(view,image,blob);},{once:true});
  image.src=posterUrls.attach(image,blob);
  view.box.prepend(image);
}
async function fillCachedDetails(row,series){
  if(!nativeBridge||!artworkFinder||!navigator.onLine||titleAttempted.has(row.id)||networkTitleCount>=TITLE_LOOKUP_LIMIT)return;
  const latest=catalogueItem(row.id)||row;
  if(latest.kind==="movie"?!!latest.movieDetails:series||!!latest.metadataVerified)return;
  titleAttempted.add(row.id);networkTitleCount++;
  try{
    if(latest.kind==="movie"){
      const result=await artworkFinder.find(metadataFilename(latest),{details:true});
      await saveMovieResult(latest,result);
    }else if(artworkFinder.episodeTitle){
      const title=await artworkFinder.episodeTitle(metadataFilename(latest));
      if(title)await store.updateMetadata(latest.id,{episodeTitle:title});
    }
  }catch(_){}
}
// Both Home history shelves share a landscape-only artwork cache. Never
// replace the portrait art used by search or the collection.
function nextSceneId(row){return "next-scene:v1:"+row.id+":"+String(row.size||0)+":"+String(row.modified||0);}
async function landscapeScene(blob){
 if(!blob||!/^image\/(jpeg|png|webp)$/.test(blob.type)||blob.size>3*1024*1024)return null;
 try{const bitmap=await createImageBitmap(blob);const landscape=bitmap.width>bitmap.height;bitmap.close();return landscape?blob:null;}catch(_){return null;}
}
async function findNextScene(row,id){
 const cached=await landscapeScene((await store.artwork(id))?.blob);
 if(cached)return cached;
 const keep=async blob=>{const scene=await landscapeScene(blob);if(scene){await store.saveArtwork(id,scene,"Library scene");return scene;}return null;};
 if(row.kind==="tv"){
  const episode=await keep((await store.artwork(artId(row,false)))?.blob);
  if(episode)return episode;
 }else{
  const backdrop=await keep((await store.artwork(backdropKey(row,"item")))?.blob);
  if(backdrop)return backdrop;
 }
 if(nativeBridge?.metadataRequest&&row.nativePath){
  const params={id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Episode",scope:"item"};
  for(const image of row.kind==="movie"?["Backdrop","Thumb"]:["Thumb","Primary"]){
   try{const response=await nativeBridge.metadataRequest("dk-jellyfin://catalog/item?"+new URLSearchParams({...params,image}),"image");
    if(response.ok){const scene=await keep(new Blob([response.bytes],{type:response.mime}));if(scene)return scene;}}
   catch(_){}
  }
 }
 if(row.kind==="tv"){
  try{
   const result=await artworkFinder?.find(metadataFilename(row));
   if(result?.url&&result.url!==result.seriesUrl&&/^https:\/\//.test(result.url)){
    const response=await nativeBridge.metadataRequest(result.url,"image");
    if(response.ok){const episode=await keep(new Blob([response.bytes],{type:response.mime}));if(episode)return episode;}
   }
  }catch(_){}
 }
 if(nativeBridge?.metadataRequest&&row.nativePath){
  const duration=Number(row.duration);
  const at=Number.isFinite(duration)&&duration>0?Math.min(600,Math.max(0,duration*.15)):60;
  try{const response=await nativeBridge.metadataRequest("dk-jellyfin://catalog/scene?"+new URLSearchParams({id:row.id,path:row.nativePath,at:String(at)}),"image");
   if(response.ok)return await keep(new Blob([response.bytes],{type:response.mime}));}
  catch(_){}
 }
 return null;
}

async function pumpArtwork(){
  // Prioritize visible misses rather than filling the network slots with
  // speculative lookups far down a page. Cache reads are independent.
  if(imageQueue.length>1){
    const ranked=imageQueue.splice(0).filter(validArtworkTask).map(task=>({task,distance:artworkTaskDistance(task)})).sort((a,b)=>a.distance-b.distance);
    for(const {task} of ranked)imageQueue.push(task);
  }
  while(imageQueue.length){
    const task=imageQueue[0];
    if(!validArtworkTask(task)||task.box.querySelector("img")){
      imageQueue.shift();continue;
    }
    const cached=recentArtwork(task.id);
    if(cached){imageQueue.shift();displayArtwork(task,cached);queueCachedDetails(task);continue;}
    const ongoing=activeArtwork.get(task.id);
    if(ongoing){
      const view=imageQueue.shift();
      if(ongoing.blob)displayArtwork(view,ongoing.blob);
      else if(!ongoing.views.includes(view))ongoing.views.push(view);
      continue;
    }
    if(artworkBusy>=MAX_LOOKUPS)break;
    imageQueue.shift();
    const request={views:[task],blob:null};
    activeArtwork.set(task.id,request);
    artworkBusy++;
    (async()=>{
      try{
        const blob=recentArtwork(task.id)||(task.scene?await findNextScene(task.row,task.id):await findArtwork(task.row,task.id,task.series));
        if(!blob)return;
        rememberArtwork(task.id,blob);request.blob=blob;
        for(const view of request.views)displayArtwork(view,blob);
        request.views.length=0;
        // Descriptive metadata must never occupy a poster loading slot.
        if(validArtworkTask(task))queueCachedDetails(task);
      }catch(_){}
      finally{
        activeArtwork.delete(task.id);
        artworkBusy--;
        setTimeout(()=>{void pumpArtwork();pumpCachedDetails();},0);
      }
    })();
  }
}
function hideContextMenu(){
  contextRow=null;contextSeries=false;
  const menu=$("libraryContextMenu");
  if(menu)menu.hidden=true;
}
function configureContextActions(row,fromContinue=false,seriesOnly=false,fromNext=false){
  const menu=$("libraryContextMenu");
  if(!menu||!nativeBridge||!row?.nativePath)return;
  contextRow=row;contextSeries=seriesOnly;
  const mark=$("markWatched"),unmark=$("markUnwatched");
  mark.hidden=false;unmark.hidden=false;
  mark.textContent=seriesOnly?say("Mark Entire Series as Watched","Отметить весь сериал просмотренным"):say("Mark as Watched","Отметить просмотренным");
  unmark.textContent=seriesOnly?say("Mark Entire Series as Unwatched","Отметить весь сериал непросмотренным"):say("Отметить непросмотренным","Отметить непросмотренным");
  if(!seriesOnly)unmark.textContent=say("Mark as Unwatched","Отметить непросмотренным");
  const watch=$("watchlistAction");
  if(watch){watch.hidden=!window.DKCollections;watch.textContent=window.DKCollections?.has(row,seriesOnly?"series":"episode")?say("Remove from Favourites","Убрать из списка просмотра"):say("Add to Favourites","Добавить в список просмотра");}
  const playlist=$("addToPlaylist");if(playlist){playlist.hidden=!["movie","tv"].includes(row.kind);playlist.textContent=seriesOnly?"Add series to playlist":"Add to playlist";}
  const later=$("watchLaterAction");if(later){later.hidden=!["movie","tv"].includes(row.kind);later.textContent=watchLaterHas(row,seriesOnly)?"Remove from Watchlist":"Add to Watchlist";}
  const assign=$("addToMyTV");if(assign){assign.hidden=!nativeBridge.virtualTV||!["movie","tv"].includes(row.kind);assign.disabled=scanning||maintaining;}
  const collection=$("manageMovieCollection"),edition=$("manageMovieEdition");
  if(collection){collection.hidden=seriesOnly||row.kind!=="movie"||!window.DKCollections;collection.textContent=say("Manage Collections","Управление коллекциями");}
  if(edition){edition.hidden=seriesOnly||row.kind!=="movie"||!window.DKCollections;edition.textContent=say("Movie Editions","Версии фильма");}
  $("deleteFromDisk").hidden=seriesOnly;
  const trailerAction=$("watchMovieTrailer");if(trailerAction)trailerAction.hidden=seriesOnly||row.kind!=="movie";
  $("movieDetailsAction").hidden=false;
  $("movieDetailsAction").textContent=row.kind==="movie"?say("Movie Details","О фильме"):seriesOnly?say("Series Details","О сериале"):say("Episode Details","О серии");
  $("refreshMovieMetadata").hidden=!["movie","tv"].includes(row.kind);
  $("refreshMovieMetadata").disabled=false;
  $("fixMatch").hidden=!["movie","tv"].includes(row.kind);
  $("fixMatch").disabled=false;
  $("editLocalMetadata").hidden=false; $("editLocalMetadata").disabled=false;
  $("localSidecar").hidden=seriesOnly||!nativeBridge.sidecarMetadata||row.source!=="native";$("localSidecar").disabled=!!(scanning||maintaining||row.missing||row.unavailable);
  $("chooseArtwork").hidden=false; $("chooseArtwork").disabled=false;
  $("chooseBackground").hidden=row.kind!=="movie"&&!seriesOnly; $("chooseBackground").disabled=false; $("chooseBackground").textContent=say("Choose Background","Выбрать фон");
  $("reclassifyMedia").hidden=seriesOnly; $("reclassifyMedia").disabled=scanning||maintaining;
  $("reclassifyMedia").textContent=row.kind==="tv"?say("Move to Movies","Перенести в фильмы"):say("Move to TV Shows","Перенести в сериалы");
  $("removeContinueWatching").hidden=seriesOnly||!fromContinue;
  const nextAction=$("removeLibraryUpNext");if(nextAction){nextAction.hidden=!fromNext;nextAction.textContent=say("Remove from Up Next","Убрать из очереди просмотра");}
  $("removeFromLibrary").hidden=seriesOnly;
  $("showInFolder").hidden=seriesOnly||!nativeBridge.showInFolder;
  $("showInFolder").disabled=!!(row.missing||row.unavailable);
  $("locateFile").hidden=seriesOnly||!nativeBridge.locateFile;
  return menu;
}
function showContextMenu(row,x,y,fromContinue=false,seriesOnly=false,fromNext=false){
  const menu=configureContextActions(row,fromContinue,seriesOnly,fromNext);if(!menu)return;
  if(!menu.querySelector(".dk-menu-close")){const close=create("button","dk-menu-close","×");close.type="button";close.setAttribute("aria-label",say("Close","Закрыть"));close.onclick=hideContextMenu;menu.prepend(close);}
  menu.hidden=false;
  const scale=nativeBridge?.internalPages?libraryZoom/100:1;
  menu.style.left=Math.max(4,Math.min(x/scale,
    window.innerWidth/scale-menu.offsetWidth-8))+"px";
  menu.style.top=Math.max(4,Math.min(y/scale,
    window.innerHeight/scale-menu.offsetHeight-8))+"px";
  (seriesOnly?watch:row.kind==="movie"?$("movieDetailsAction"):!$("showInFolder").hidden&&!$("showInFolder").disabled?$("showInFolder"):$("deleteFromDisk")).focus();
}
const creditRole=type=>({Actor:say("Actor","Актёр"),Director:say("Director","Режиссёр"),Writer:say("Writer","Сценарист"),Producer:say("Producer","Продюсер"),GuestStar:say("Guest star","Приглашённый актёр"),Composer:say("Composer","Композитор"),ExecutiveProducer:say("Executive producer","Исполнительный продюсер"),VoiceActor:say("Voice actor","Актёр озвучивания"),Lyricist:say("Lyricist","Автор текста"),Conductor:say("Conductor","Дирижёр"),Arranger:say("Arranger","Аранжировщик"),Sound:say("Sound","Звук"),Unknown:say("Crew","Съёмочная группа")}[type]||say("Crew","Съёмочная группа"));
const creditParams=(row,scope)=>({id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Episode",scope});
const personPhotoPending=new Map(),personProfilePending=new Map();
const personCacheAge=7*86400000,personPhotoAge=30*86400000;
const cachedPersonMatches=(cached,person)=>cached&&seriesKey(cached.name)===seriesKey(person.name);
async function creditImage(row,scope,person,force=false){
 if(!person?.id||!person.name)return null;
 let cached=null;
 try{cached=await store.personCache(person.id,"photo");}catch(_){}
 if(!cachedPersonMatches(cached,person))cached=null;
 if(cached?.blob&&!force&&Date.now()-cached.updatedAt<personPhotoAge)return cached.blob;
 const key=person.id+":"+seriesKey(person.name);
 if(personPhotoPending.has(key))return personPhotoPending.get(key);
 const work=(async()=>{
  try{
   const url="dk-jellyfin://catalog/person-image?"+new URLSearchParams({...creditParams(row,scope),person:person.id});
   const response=await nativeBridge.metadataRequest(url,"image");
   if(!response.ok||!/^image\/(jpeg|png|webp)$/.test(response.mime))return cached?.blob||null;
   const blob=new Blob([response.bytes],{type:response.mime});
   try{await store.savePersonCache(person.id,"photo",person.name,blob);}catch(_){}
   return blob;
  }catch(_){return cached?.blob||null;}
 })().finally(()=>personPhotoPending.delete(key));
 personPhotoPending.set(key,work);return work;
}
async function getPersonProfile(row,scope,person,force=false){
 let cached=null;
 try{cached=await store.personCache(person.id,"profile");}catch(_){}
 if(!cachedPersonMatches(cached,person))cached=null;
 if(cached?.record&&!force&&Date.now()-cached.updatedAt<personCacheAge)return {data:cached.record,cached:true,stale:false,updatedAt:cached.updatedAt};
 const key=person.id+":"+seriesKey(person.name);
 if(personProfilePending.has(key))return personProfilePending.get(key);
 const work=(async()=>{
  try{
   const data=await jfCall("person",{...creditParams(row,scope),person:person.id});
   if(!data?.name)throw Error("Invalid profile");
   try{await store.savePersonCache(person.id,"profile",person.name,data);}catch(_){}
   return {data,cached:false,stale:false,updatedAt:Date.now()};
  }catch(error){if(cached?.record)return {data:cached.record,cached:true,stale:true,updatedAt:cached.updatedAt};throw error;}
 })().finally(()=>personProfilePending.delete(key));
 personProfilePending.set(key,work);return work;
}
async function showPersonProfile(row,scope,credit){
 const {dialog,message,close}=localEditDialog(credit.name);
 const image=create("img","dk-person-photo");image.alt="";image.hidden=true;
 const role=create("p",null,[creditRole(credit.type),credit.role].filter(Boolean).join(" · "));
 const facts=create("dl"),bio=create("p","dk-person-biography"),heading=create("h3",null,say("In your library","В вашей медиатеке")),titles=create("div","dk-person-titles");
 const refresh=cinemaButton("Refresh Profile","Обновить сведения",()=>void load(true));
 let objectURL=null,epoch=0;
 dialog.addEventListener("close",()=>{epoch++;if(objectURL)URL.revokeObjectURL(objectURL);});
 dialog.append(image,role,facts,bio,heading,titles,message,refresh,close);dialog.showModal();
 async function load(force=false){
  const revision=++epoch,valid=()=>dialog.open&&revision===epoch;
  refresh.disabled=true;message.textContent=say("Loading profile…","Загрузка сведений…");
  void (async()=>{try{const blob=await creditImage(row,scope,credit,force);if(blob&&valid()){if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(blob);image.src=objectURL;image.hidden=false;}}catch(_){}})();
  try{
   const {data,cached,stale,updatedAt}=await getPersonProfile(row,scope,credit,force);
   if(!valid())return;
   facts.replaceChildren();titles.replaceChildren();
   const add=(label,value)=>{if(value)facts.append(create("dt",null,label),create("dd",null,String(value)));};
   const date=value=>{if(!value)return "";const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(lang(),{dateStyle:"long",timeZone:"UTC"}).format(d):"";};
   add(say("Born","Дата рождения"),date(data.born));add(say("Died","Дата смерти"),date(data.died));add(say("Locations","Места"),data.locations?.join(", "));
   bio.textContent=data.biography||say("No biography available.","Биография недоступна.");
   // Reconcile cached filmographies against today's catalog, not removed
   // paths or unrelated server titles. Link verified matches to details.
   const owned=new Map();
   for(const r of all){const id=r.kind==="movie"?r.jellyfinIdentity?.itemId:r.jellyfinIdentity?.seriesId;if(id&&!owned.has(id)&&cinemaEligible(r))owned.set(id,r);}
   const credited=new Set();
   for(const title of data.filmography||[]){
    const local=owned.get(title.id);if(!local||credited.has(title.id))continue;credited.add(title.id);
    const item=create("div","dk-person-title");
    const open=cinemaButton(cinemaTitle(local),cinemaTitle(local),()=>{dialog.close();contextRow=local;contextSeries=local.kind==="tv";void showMovieDetails();},"btn small");
    item.append(open,create("span","helper",String(title.year||"")));
    const roles=(title.roles||[]).map(p=>[creditRole(p.type),p.role].filter(Boolean).join(" · ")).join("; ");
    if(roles)item.append(create("span","helper",roles));titles.append(item);
   }
   if(!titles.children.length)titles.append(create("p","helper",data.filmographyAvailable?say("No matching indexed titles.","Нет совпадающих проиндексированных записей."):say("Library credits unavailable.","Сведения о работах в медиатеке недоступны.")));
   const messages=[];if(cached)messages.push((stale?say("Offline/stale profile saved on ","Устаревшие сохранённые сведения от "):say("Cached profile saved on ","Сведения сохранены "))+date(updatedAt));
   if(data.limited)messages.push(say("Some library results may be omitted.","Некоторые записи медиатеки могут быть пропущены."));
   message.textContent=messages.join(" · ");
  }catch(_){if(valid())message.textContent=say("Profile unavailable from the metadata engine.","Сведения недоступны в службе метаданных.");}
  finally{if(valid())refresh.disabled=false;}
 }
 void load();
}

function localCreditRole(type){
 const t=String(type||"").toLowerCase();
 return ["actor","gueststar","voiceactor"].includes(t)?"cast":t==="director"?"director":t==="writer"?"writer":["producer","executiveproducer"].includes(t)?"producer":"crew";
}
function localCreditNames(details){
 const records=[],seen=new Set();
 const add=(name,type,id="",role="")=>{
  if(typeof name!=="string"||!name.trim())return;name=name.trim();type=String(type||"Unknown");id=typeof id==="string"&&/^[a-f0-9]{32}$/i.test(id)?id.toLowerCase():"";
  const key=JSON.stringify([seriesKey(name),type,id,role]);if(seen.has(key))return;seen.add(key);records.push({name,type,id,role:typeof role==="string"?role:""});
 };
 for(const p of Array.isArray(details?.people)?details.people:[])if(p)add(p.name,p.type,p.id,p.role);
 for(const [field,type] of [["cast","Actor"],["directors","Director"],["writers","Writer"],["producers","Producer"]]){
  for(const name of Array.isArray(details?.[field])?details[field]:[]){
   if(typeof name!=="string"||records.some(p=>seriesKey(p.name)===seriesKey(name)&&localCreditRole(p.type)===localCreditRole(type)))continue;add(name,type);
  }
 }
 return records;
}
function addLocalCredits(index,row,scope,details){
 const titleKey=scope==="series"?"series:"+seriesIdentity(row):row.kind==="movie"?"movie:"+preferredId(row.id):"episode:"+row.id;
 const kind=scope==="series"?"series":row.kind==="movie"?"movie":"episode";
 for(const p of localCreditNames(details)){
  const key=p.id?"id:"+p.id:"name:"+seriesKey(p.name);
  let entry=index.get(key);if(!entry){entry={key,name:p.name,id:p.id,titles:new Map(),sample:null};index.set(key,entry);}
  const role=localCreditRole(p.type);let credit=entry.titles.get(titleKey);
  if(!credit){credit={row,scope,kind,roles:new Set()};entry.titles.set(titleKey,credit);}
  credit.roles.add(role);
  if((credit.row.missing||credit.row.unavailable)&&!row.missing&&!row.unavailable)credit.row=row;
  if(p.id&&(!entry.sample||(!entry.sample.row.nativePath&&row.nativePath)))entry.sample={row,scope,p};
 }
}
function localCreditTitle(c){
 const r=c.row;return c.kind==="episode"?[displaySeriesName(r),formatCode(r),r.episodeTitle||r.filename].filter(Boolean).join(" · "):c.kind==="series"?displaySeriesName(r)+(cinemaYear(r)?" ("+cinemaYear(r)+")":""):r.title+(r.year?" ("+r.year+")":"");
}
function openLocalCredits(){
 const dlg=create("dialog","dk-library-filter-dialog"),heading=create("h2",null,"Cast and crew"),controls=create("div","dk-library-filter-form"),search=create("input","select"),role=create("select","select"),media=create("select","select"),sort=create("select","select"),list=create("div","dk-library-history-list"),msg=create("p","helper"),footer=create("p","helper");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 const roles=[["","All roles"],["cast","Cast"],["director","Directors"],["writer","Writers"],["producer","Producers"],["crew","Other crew"]],types=[["","All media"],["movie","Movies"],["series","TV series"],["episode","Episodes"]];
 role.append(...roles.map(([v,t])=>opt(v,t)));media.append(...types.map(([v,t])=>opt(v,t)));sort.append(opt("name","Name A–Z"),opt("count","Most local credits"));
 search.type="search";search.placeholder="Search people";search.setAttribute("aria-label","Search people");role.setAttribute("aria-label","Credit role");media.setAttribute("aria-label","Media type");sort.setAttribute("aria-label","Sort people");
 const index=new Map();let people=[],selected=null,limit=80,ready=false,closed=false,timer=null;
 const more=cinemaButton("Show more","Show more",()=>{limit+=80;draw();});
 const back=cinemaButton("All people","All people",()=>{selected=null;limit=80;draw();});
 const profile=cinemaButton("Person profile","Person profile",()=>{const s=selected?.sample;if(s)void showPersonProfile(s.row,s.scope,s.p);});
 const matches=c=>(!role.value||c.roles.has(role.value))&&(!media.value||c.kind===media.value);
 const labels=s=>roles.filter(([v])=>v&&s.has(v)).map(([,t])=>t).join(", ");
 function draw(){
  if(closed||!ready)return;list.replaceChildren();back.hidden=!selected;profile.hidden=!selected?.sample;controls.hidden=!!selected;
  if(selected){
   heading.textContent=selected.name;const credits=[...selected.titles.values()].filter(matches).sort((a,b)=>nameSort(localCreditTitle(a),localCreditTitle(b)));
   for(const c of credits.slice(0,limit)){const box=create("div","dk-library-history-row"),copy=create("div"),r=c.row;copy.append(create("strong",null,localCreditTitle(c)),create("p","helper",c.kind+" · "+labels(c.roles)));box.append(copy,cinemaButton("Details","Details",()=>{dlg.close();void showMovieDetails(catalogueItem(r.id)||r,c.scope==="series");}));if(c.kind!=="series"){const play=cinemaButton("Play","Play",()=>{dlg.close();void openVideo(catalogueItem(r.id)||r);});play.disabled=!!(r.missing||r.unavailable);box.append(play);}list.append(box);}
   msg.textContent=selected.id?"Matched by cached provider person ID.":"Name-only credits may refer to different people with the same name.";
   footer.textContent="Showing "+Math.min(limit,credits.length)+" of "+credits.length+" matching local credits.";more.hidden=credits.length<=limit;return;
  }
  heading.textContent="Cast and crew";msg.textContent="Browse cached local credits. Name-only records are separate from provider-identified people; missing metadata is not invented.";
  const q=seriesKey(search.value),rows=[];
  for(const p of people){if(q&&!seriesKey(p.name).includes(q))continue;let n=0;for(const c of p.titles.values())if(matches(c))n++;if(n)rows.push({p,n});}
  rows.sort((a,b)=>(sort.value==="count"?b.n-a.n:0)||nameSort(a.p.name,b.p.name)||nameSort(a.p.key,b.p.key));
  for(const {p,n} of rows.slice(0,limit)){const box=create("div","dk-library-history-row"),copy=create("div");copy.append(create("strong",null,p.name),create("p","helper",n+" local title/episode credit(s) · "+(p.id?"Provider identified":"Name only")));box.append(copy,cinemaButton("Browse credits","Browse credits",()=>{selected=p;limit=80;draw();}));list.append(box);}
  footer.textContent=rows.length?"Showing "+Math.min(limit,rows.length)+" of "+rows.length+" matching people.":"No matching cached credits.";more.hidden=rows.length<=limit;
 }
 search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{limit=80;draw();},150);};role.onchange=media.onchange=sort.onchange=()=>{limit=80;draw();};
 controls.append(search,role,media,sort);back.hidden=profile.hidden=more.hidden=true;msg.textContent="Indexing saved library credits…";
 dlg.append(heading,controls,back,profile,msg,list,footer,more,cinemaButton("Close","Close",()=>dlg.close()));document.body.append(dlg);dlg.addEventListener("close",()=>{closed=true;clearTimeout(timer);dlg.remove();},{once:true});dlg.showModal();
 void (async()=>{try{
  const seenSeries=new Set(),rows=all.slice();
  for(let i=0;i<rows.length;i++){if(closed)return;const r=rows[i];
   if(!r.userHidden&&!r.scopeExcluded&&!r.resetArchived&&cinemaEligible(r)){
    if(r.kind==="movie")addLocalCredits(index,r,"item",r.movieDetails);
    else if(r.kind==="tv"){const key=seriesIdentity(r);if(!seenSeries.has(key)){seenSeries.add(key);addLocalCredits(index,r,"series",seriesMetadata.get(key)?.details);}addLocalCredits(index,r,"item",r.episodeDetails);}
   }
   if(i%256===255)await uiYield();
  }
  if(closed)return;people=[...index.values()];ready=true;draw();
 }catch(_){if(!closed)msg.textContent="Could not index cached credits.";}})();
}

function personCreditsPanel(dialog,row,scope,people=[]){
  const panel=create("section","dk-person-credits");
  const heading=create("h3",null,say("Cast and Crew","Актёры и съёмочная группа"));
  const status=create("p","helper");status.setAttribute("role","status");
  const grid=create("div","dk-person-grid");
  const refresh=create("button","btn",say("Load cast and crew","Загрузить актёров и съёмочную группу"));refresh.type="button";
  const more=create("button","btn",say("Show more","Показать ещё"));more.type="button";more.hidden=true;
  let credits=[],shown=0,epoch=0,urls=[],closed=false;
  const clear=()=>{epoch++;for(const url of urls)URL.revokeObjectURL(url);urls=[];grid.replaceChildren();shown=0;};
  const cleanup=()=>{closed=true;clear();};
  dialog.addEventListener("close",cleanup,{once:true});
  function append(){
    const revision=epoch,entries=credits.slice(shown,shown+20),images=[];
    shown+=entries.length;
    for(const person of entries){
      const card=create("button","btn dk-person-card");card.type="button";
      const img=create("img");img.alt="";img.hidden=true;
      card.append(img,create("strong",null,person.name),create("span",null,[creditRole(person.type),person.role].filter(Boolean).join(" · ")));
      card.addEventListener("click",()=>void showPersonProfile(row,scope,person));grid.append(card);
      images.push({person,img});
    }
    more.hidden=shown>=credits.length;
    void (async()=>{for(const {person,img} of images){
      if(closed||!dialog.open||!panel.isConnected||epoch!==revision)break;
      try{const blob=await creditImage(row,scope,person);if(!blob||closed||!dialog.open||!panel.isConnected||epoch!==revision)continue;const u=URL.createObjectURL(blob);urls.push(u);img.src=u;img.hidden=false;}catch(_){}
    }})();
  }
  function show(values){
    clear();credits=Array.isArray(values)?values.filter(x=>x?.id&&x.name):[];
    status.textContent=credits.length?"":say("No person records available.","Сведения об участниках недоступны.");
    append();
  }
  refresh.addEventListener("click",async()=>{
    refresh.disabled=true;status.textContent=say("Loading credits…","Загрузка сведений об участниках…");
    try{const data=await jfCall("item",{...creditParams(row,scope),force:"1"});if(!closed&&panel.isConnected)show(data.details?.people);}
    catch(_){if(!closed)status.textContent=say("Credits unavailable from the metadata engine.","Сведения недоступны в службе метаданных.");}
    finally{refresh.disabled=false;}
  });
  more.addEventListener("click",append);
  panel.append(heading,refresh,status,grid,more);
  // Start only after the caller attaches the panel and opens its dialog.
  queueMicrotask(()=>{if(panel.isConnected&&dialog.open)show(people);});
  panel.dispose=cleanup;return panel;
}

let detailMovieId=null;
// Backdrops use separate cache keys and never overwrite card posters.
const backdropKey=(row,scope)=>"backdrop:"+(scope==="series"?artId(row,true):row.id);
const backdropAttempts=new Set(),backdropPending=new Map(),backdropViews=new WeakMap();
function clearBackdrop(node){
 const view=backdropViews.get(node);if(view?.url)URL.revokeObjectURL(view.url);
 backdropViews.delete(node);node.style.removeProperty("--dk-detail-backdrop");node.classList.remove("dk-has-detail-backdrop");
}
async function paintBackdrop(node,row,scope){
 if(!node||!row||!nativeBridge)return;
 const id=backdropKey(row,scope),prior=backdropViews.get(node);
 if(prior?.id===id&&(prior.url||prior.loading||backdropAttempts.has(id)))return;
 clearBackdrop(node);const view={id,url:null,loading:true};backdropViews.set(node,view);
 try{
  let art=await store.artwork(id);
  if(!art?.blob&&!backdropAttempts.has(id)&&nativeBridge.metadataRequest){
   backdropAttempts.add(id);
   const pending=(async()=>{
    try{const r=await nativeBridge.metadataRequest("dk-jellyfin://catalog/item?"+new URLSearchParams({id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Episode",scope,image:"Backdrop"}),"image");
     if(r.ok&&/^image\/(jpeg|png|webp)$/.test(r.mime)){const blob=new Blob([r.bytes],{type:r.mime});await store.saveArtwork(id,blob,"Jellyfin");}}
    catch(_){}
   })();backdropPending.set(id,pending);await pending;backdropPending.delete(id);
  }else if(backdropPending.has(id))await backdropPending.get(id);
  art=await store.artwork(id);
  if(backdropViews.get(node)!==view||!node.isConnected||!art?.blob)return;
  view.url=URL.createObjectURL(art.blob);node.style.setProperty("--dk-detail-backdrop",'url("'+view.url+'")');node.classList.add("dk-has-detail-backdrop");
 }catch(_){}finally{view.loading=false;}
}
function invalidateBackdrop(id){
 backdropAttempts.delete(id);
 for(const node of [$("movieDetailsDialog"),$("seriesDetail")])if(node&&backdropViews.get(node)?.id===id)clearBackdrop(node);
}
function mediaDetailActions(dialog,row){
 const actions=create("div","dk-media-detail-actions"),message=create("p","helper");message.setAttribute("role","status");
 const play=cinemaButton(row.kind==="tv"?"Play Episode":"Play Movie",row.kind==="tv"?"Воспроизвести серию":"Воспроизвести фильм",()=>{dialog.close();void openVideo(row);},"btn primary dk-detail-play");
 const back=cinemaButton(row.kind==="tv"?"Back to Episodes":"Back to Movies",row.kind==="tv"?"Назад к сериям":"Назад к фильмам",()=>dialog.close());
 play.disabled=!!(row.missing||row.unavailable);actions.append(play);
  if(row.kind==="movie")actions.append(cinemaButton("Watch Trailer","Watch Trailer",()=>showCinemaTrailer(previewTitle(row))));
 const copies=versionsFor(row);let chosenVersion=row;
 if(copies.length>1){const label=create("label","dk-version-picker","Available versions"),select=create("select","select");select.setAttribute("aria-label","Choose playback version");for(const [i,copy] of copies.entries()){const q=evidenceFor(copy).quality,res=estimatedResolution(copy),o=create("option",null,[i===0?"Default":"Version "+(i+1),res?res+"p"+(q?"":" (estimated)"):"Resolution unknown",q?.videoBitrate?(q.videoBitrate/1000000).toFixed(2)+" Mbps":"",editionName(window.DKCollections?.edition(copy))||"",copy.filename].filter(Boolean).join(" · "));o.value=copy.id;select.append(o);}select.value=row.id;select.onchange=()=>{chosenVersion=copies.find(r=>r.id===select.value)||row;};label.append(select);actions.append(label);const playVersion=create("button","btn primary","Play selected version");playVersion.type="button";playVersion.onclick=()=>{dialog.close();void openVideo(chosenVersion);};actions.append(playVersion);}
 if(nativeBridge?.queueLibraryItem){const queue=cinemaButton("Add to Queue","Добавить в очередь",async()=>{
   queue.disabled=true;try{const result=await nativeBridge.queueLibraryItem(row.id);if(!dialog.open)return;if(!["added","already"].includes(result?.state))throw Error("Queue unavailable");message.textContent=result.state==="already"?say("Already in queue.","Уже в очереди."):say("Added to queue.","Добавлено в очередь.");}
   catch(_){if(dialog.open)message.textContent=say("Could not add to queue.","Не удалось добавить в очередь.");}finally{queue.disabled=!!(row.missing||row.unavailable);}
 });queue.disabled=play.disabled;actions.append(queue);}
 actions.append(watchLaterButton(row,false),cinemaButton("Add to playlist","Add to playlist",()=>openMediaPlaylists(row,false)),back,message);
 if(row.kind==="movie"&&nativeBridge&&row.nativePath){
  const panel=create("details","dk-detail-extra-actions"),summary=create("summary",null,say("Movie Options","Настройки фильма")),buttons=create("div","dk-media-detail-actions");
  panel.open=true;panel.append(summary,buttons);actions.append(panel);
  const previousRow=contextRow,previousSeries=contextSeries;
  const menu=configureContextActions(row,false,false,false);
  if(menu)for(const source of menu.querySelectorAll("button[id]")){
   if(source.hidden||source.id==="movieDetailsAction"||source.id==="watchLaterAction"||source.id==="addToPlaylist")continue;
   const b=create("button","btn small",source.textContent);b.type="button";b.disabled=source.disabled;
   b.addEventListener("click",()=>{
    const latest=catalogueItem(row.id)||row;
    configureContextActions(latest,false,false,false);
    if(source.hidden||source.disabled){hideContextMenu();return;}
    dialog.close();source.click();
   });buttons.append(b);
  }
  contextRow=previousRow;contextSeries=previousSeries;
 }
 return actions;
}
function showLocalExtra(extra){
 stopCinemaPreview();const dialog=create("dialog","dk-cinema-trailer-dialog"),title=create("h2",null,extra.title),body=create("div","dk-cinema-trailer-screen"),note=create("p","helper",extra.kind+" · Local media"),close=cinemaButton("Close","Close",()=>dialog.close());dialog.append(title,body,note,close);document.body.append(dialog);dialog.showModal();const dispose=cinemaPreviewMedia(body,{direct:extra.url,local:true},{valid:()=>dialog.open});dialog.addEventListener("close",()=>{dispose();dialog.remove();},{once:true});
}
function localExtrasPanel(dialog,row){
 const section=create("details","dk-local-movie-extras"),summary=create("summary",null,"Local trailers and special features");section.append(summary);
 section.addEventListener("toggle",async()=>{if(!section.open||section.dataset.loaded)return;section.dataset.loaded="1";const note=create("p","helper","Checking this movie's folder…");section.append(note);const rows=await localMovieExtras(previewTitle(row));if(!section.isConnected||!dialog.open)return;note.textContent=rows.length?rows.length+" local extra(s)":"No matching local extras found. Use same-name trailer files or a dedicated movie folder with Trailers, Extras, Featurettes or Deleted Scenes subfolders.";for(const extra of rows){const b=cinemaButton(extra.kind+" · "+extra.title,extra.kind+" · "+extra.title,()=>showLocalExtra(extra));b.classList.add("dk-local-extra-button");section.append(b);}});
 return section;
}
function personalMoviePanel(row){
 const api=window.DKCollections,section=create("section","dk-personal-movie-panel");if(!api?.personalRating)return section;
 const heading=create("h3",null,"Your rating"),line=create("div","dk-personal-rating"),note=create("span","helper");line.setAttribute("role","group");line.setAttribute("aria-label","Your personal movie rating");
 const refresh=()=>{const value=api.personalRating(row);for(const b of line.querySelectorAll("[data-rating]")){const n=Number(b.dataset.rating);b.textContent=n<=value?"★":"☆";b.setAttribute("aria-pressed",String(n===value));}note.textContent=value?value+" / 5":"Not rated";};
 for(let n=1;n<=5;n++){const b=create("button","btn small","☆");b.type="button";b.dataset.rating=String(n);b.setAttribute("aria-label","Rate "+n+" out of 5");b.onclick=()=>{if(api.setPersonalRating(row,n))refresh();};line.append(b);}
 const clear=create("button","btn small","Clear");clear.type="button";clear.onclick=()=>{if(api.setPersonalRating(row,0))refresh();};line.append(clear,note);section.append(heading,line);refresh();return section;
}
function relatedMoviePanel(dialog,row){
 const section=create("details","dk-related-movies"),summary=create("summary",null,"Related movies in your library");section.append(summary);
 section.addEventListener("toggle",()=>{if(!section.open||section.dataset.loaded)return;section.dataset.loaded="1";const rows=window.DKCollections?.relatedMovies?.(row,all,8)||[];
 if(!rows.length){section.append(create("p","helper","No matching local movies yet."));return;}
 const list=create("div","dk-related-movie-list");
 for(const entry of rows){const movie=entry.row,button=create("button","btn dk-related-movie"),title=create("strong",null,movie.title+(movie.year?" ("+movie.year+")":"")),reason=create("span","helper",entry.reason);button.type="button";button.append(title,reason);button.onclick=()=>void showMovieDetails(catalogueItem(movie.id)||movie,false);list.append(button);}section.append(list);
 });return section;
}
function displayMovieDetails(row){
  const d=$("movieDetailsDialog");
  const data=row.movieDetails||{};
  const changed=detailMovieId!==row.id;
  detailMovieId=row.id;
  if(changed||!d.querySelector(".dk-media-detail-actions")){
   d.querySelector(".dk-media-detail-actions")?.remove();$("movieDetailsTitle").after(mediaDetailActions(d,row));
   const poster=$("movieDetailsPoster");if(poster){poster.hidden=true;if(poster.dataset.url)URL.revokeObjectURL(poster.dataset.url);delete poster.dataset.url;poster.removeAttribute("src");
   void store.artwork(artId(row)).then(art=>{if(!d.open||detailMovieId!==row.id||!art?.blob)return;const url=URL.createObjectURL(art.blob);poster.dataset.url=url;poster.src=url;poster.hidden=false;}).catch(()=>{});}
  }
  $("movieDetailsTitle").textContent=localized(row,"title",row.title)+(row.year?" ("+row.year+")":"");
  $("movieDetailsDescription").textContent=localized(row,"description",data.description)||say("No description available.","Описание недоступно.");
  const list=$("movieDetailsFields");list.replaceChildren();
  if(changed||!d.querySelector(".dk-personal-movie-panel")){d.querySelector(".dk-personal-movie-panel")?.remove();d.querySelector(".dk-related-movies")?.remove();d.querySelector(".dk-local-movie-extras")?.remove();list.after(personalMoviePanel(row),relatedMoviePanel(d,row),localExtrasPanel(d,row));}
  const add=(label,value)=>{if(value){list.append(create("dt",null,label),create("dd",null,value));}};
  const addLinks=(label,kind,values)=>{
    if(!window.DKCollections||!Array.isArray(values)||!values.length){add(label,values?.join(", "));return;}
    const dd=create("dd","dk-facet-links");for(const value of values){const b=create("button","btn small",value);b.type="button";b.addEventListener("click",()=>{d.close();window.DKLiveTV?.close();homePage=null;mode="movie";selectedSeries=null;selectedSeason=null;collectionFilter={kind,value,query:"",saved:false};visibleCount=72;void render();});dd.append(b);}list.append(create("dt",null,label),dd);
  };
  addLinks(say("Genre","Жанр"),"genre",data.genres);
  add(say("Runtime","Продолжительность"),data.runtime?data.runtime+say(" min"," мин"):null);
  addLinks(say("Director","Режиссёр"),"director",data.directors);
  addLinks(say("Cast","В ролях"),"actor",data.cast);
  add(say("Rating","Рейтинг"),data.rating);
  add(say("Original title","Оригинальное название"),data.originalTitle);
  add(say("Alternative titles","Другие названия"),data.alternativeTitles?.join(", "));
  add(say("Studios","Студии"),data.studios?.join(", "));
  add(say("Countries","Страны"),data.countries?.join(", "));
  add(say("Release date","Дата выпуска"),data.releaseDate);
  add(say("Age rating","Возрастной рейтинг"),data.officialRating);

  add(say("Source","Источник"),row.movieProvider==="Cinemeta"?say("Cinemeta","Синемета"):row.movieProvider==="Apple"?say("Apple","Эпл"):row.movieProvider||null);
  d.querySelector(".dk-title-reference-links")?.remove();
  const imdbId=row.manualMatch?.providerIds?.Imdb||row.jellyfinIdentity?.providerIds?.Imdb||
   row.movieDetails?.imdbId||row.jellyfinIdentity?.imdbId||"";
  list.after(cinemaReferenceLinks(row.movieTitle||row.title,row.movieYear||row.year,"movie",imdbId));
   d.querySelector(".dk-movie-watch-options")?.remove();
   const watch=create("details","dk-movie-watch-options"),summary=create("summary",null,"Ways to Watch");
   watch.append(summary);watch.addEventListener("toggle",()=>{if(watch.open&&!watch.querySelector(".dk-discovery-watch-links"))watch.append(discoverySearchSources(row.movieTitle||row.title,data.genres,row.movieYear||row.year,imdbId,"movie"));});list.after(watch);
  $("movieDetailsClose").title=say("Close","Закрыть");
  $("movieDetailsClose").setAttribute("aria-label",say("Close","Закрыть"));
  if(!d.open)d.showModal();
  void paintBackdrop(d,row,"item");
  const previous=d.querySelector(".dk-person-credits");
  const key=row.id+":"+JSON.stringify(data.people||[]);
  if(!previous||previous.dataset.creditKey!==key){
    if(previous){previous.dispose?.();previous.remove();}
    const panel=personCreditsPanel(d,row,"item",data.people);panel.dataset.creditKey=key;list.after(panel);
  }
}
let fileInfoRevision=0;
function showFileFields(row,info=null,loading=false){
  const list=$("movieFileFields"),section=$("movieFileSection");
  section.hidden=!nativeBridge; if(section.hidden)return;
  $("movieFileHeading").textContent=say("File Information","Сведения о файле");
  list.replaceChildren();
  const add=(label,value)=>{if(value!==null&&value!==undefined&&value!=="")list.append(create("dt",null,label),create("dd",null,String(value)));};
  const filename=info?.filename||row.filename||"";
  const ext=info?.extension||filename.split(".").pop()?.toUpperCase()||"";
  const formatNames={MKV:"Matroska",MP4:"MPEG-4",M4V:"MPEG-4",MOV:"QuickTime",AVI:"AVI",WEBM:"WebM",TS:"MPEG-TS",M2TS:"MPEG-TS",VOB:"DVD Video"};
  const detected=String(info?.format||"").split(",");
  const family=detected.includes("matroska")?(ext==="WEBM"?"WebM":"Matroska / WebM"):
    detected.includes("mp4")?"MPEG-4 / QuickTime":detected.includes("avi")?"AVI":
    detected.includes("mpegts")?"MPEG-TS":detected.includes("mpeg")?"MPEG":null;
  add(say("Format","Формат"),ext+(family||formatNames[ext]?" ("+(family||formatNames[ext])+")":""));
  if(info?.probeStatus==="ok"&&info.format&&!family)add(say("Detected container","Обнаруженный контейнер"),info.format);
  const bytes=Number(info?.size??row.size);
  if(Number.isFinite(bytes)&&bytes>=0)add(say("File size","Размер файла"),new Intl.NumberFormat(lang(),{maximumFractionDigits:2}).format(bytes/1073741824)+say(" GiB"," ГиБ"));
  add(say("Filename","Имя файла"),filename);
  add(say("Location","Расположение"),info?.path||row.nativePath);
  const streams=Array.isArray(info?.streams)?info.streams:[];
  const video=streams.find(x=>x.codec_type==="video"),audio=streams.filter(x=>x.codec_type==="audio"),subs=streams.filter(x=>x.codec_type==="subtitle");
  const codec=x=>({h264:"H.264 / AVC",hevc:"H.265 / HEVC",av1:"AV1",aac:"AAC",ac3:"AC-3",eac3:"E-AC-3",dts:"DTS",vp9:"VP9",subrip:"SRT"}[x]||String(x||"").toUpperCase());
  const language=x=>{const value=String(x||"und").toLowerCase();try{return new Intl.DisplayNames([lang()],{type:"language"}).of(value);}catch(_){return value==="und"?say("Unspecified","Не указан"):value;}};
  if(video){
    add(say("Video codec","Видеокодек"),codec(video.codec_name));
    if(video.width&&video.height)add(say("Resolution","Разрешение"),video.width+" × "+video.height);
    const rate=String(video.avg_frame_rate||video.r_frame_rate||"").split("/").map(Number);
    const fps=rate.length===2&&rate[1]?rate[0]/rate[1]:rate[0];
    if(Number.isFinite(fps)&&fps>0)add(say("Frame rate","Частота кадров"),new Intl.NumberFormat(lang(),{maximumFractionDigits:3}).format(fps)+say(" FPS"," кадр/с"));
  }
  if(audio.length){
    add(say("Audio codecs","Аудиокодеки"),audio.map(x=>codec(x.codec_name)+(x.tags?.language?" ("+language(x.tags.language)+")":"")).join(", "));
    add(say("Audio channels","Аудиоканалы"),audio.map(x=>x.channels?String(x.channels):"").filter(Boolean).join(", "));
  }
  if(info?.probeStatus==="ok")add(say("Embedded subtitles","Встроенные субтитры"),subs.length?subs.map(x=>language(x.tags?.language)+" ("+codec(x.codec_name)+")").join(", "):say("None","Нет"));
  $("movieFileStatus").textContent=loading?say("Reading local file…","Чтение локального файла…"):info?.probeStatus==="ok"?"":say("Stream details unavailable; format and file size are based on the catalogue or file extension.","Сведения о потоках недоступны; формат и размер указаны по каталогу или расширению файла.");
}
async function showMovieDetails(row=contextRow,series=contextSeries){
  hideContextMenu();
  if(!row)return;
  if(row.kind==="tv"){await showTVDetails(row,series?"series":"item");return;}
  const latest=await store.item(row.id)||row;
  displayMovieDetails(latest);
  const revision=++fileInfoRevision;
  showFileFields(latest,null,!!nativeBridge?.fileInfo);
  if(!nativeBridge?.fileInfo)return;
  try{
    const info=await nativeBridge.fileInfo(latest.id,latest.nativePath);
    if(revision===fileInfoRevision&&detailMovieId===latest.id&&$("movieDetailsDialog").open)showFileFields(latest,info);
  }catch(_){
    if(revision===fileInfoRevision&&detailMovieId===latest.id&&$("movieDetailsDialog").open)showFileFields(latest);
  }
}
const manualRefreshes=new Set();
async function refreshSingleMetadata(row,series=false){
 const id=artId(row,series);if(manualRefreshes.has(id))return;manualRefreshes.add(id);
 try{artworkFinder?.clear();artAttempted.delete(id);titleAttempted.delete(row.id);while(activeArtwork.has(id))await new Promise(r=>setTimeout(r,80));const current=await store.item(row.id);if(!current||current.userHidden)return;
 forgetMemoryArtwork(id);const classified=series?current:await verifyMediaCategory(current);const result=await findArtwork(classified,artId(classified,series),series,true);if(result)rememberArtwork(artId(classified,series),result);await render();if(!scanning&&!maintaining)status(result?"Metadata refreshed.":"Metadata search completed; no new artwork available.");
 }catch(e){if(!scanning&&!maintaining)status("Metadata refresh failed: "+String(e.message||e).slice(0,150),null,true);}finally{manualRefreshes.delete(id);}
}
async function refreshSelection(){
  const row=contextRow,series=contextSeries;hideContextMenu();
  if(!row||!["movie","tv"].includes(row.kind))return;
  if(!navigator.onLine)return status("Metadata refresh requires an internet connection.","Для обновления данных требуется интернет.",true);
  await refreshSingleMetadata(row,series);
}
async function markHistory(rows,watched){
  if(!rows.length)return;
  if(rows.length>1&&!window.confirm(say((watched?"Mark as watched: ":"Mark as unwatched: ")+rows.length+" videos?",(watched?"Отметить просмотренными: ":"Отметить непросмотренными: ")+rows.length+" видео?")))return;
  try{
    await store.setWatched(rows.map(row=>row.id),watched);
    // Old resume snapshots must not resurrect manually reset history.
    const resume=JSON.parse(localStorage.getItem((window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"))||"{}")||{};
    const fingerprints=new Map(rows.map(row=>["file:"+row.filename+":"+row.size,row.modified]));
    for(const key of Object.keys(resume)){
      const split=key.lastIndexOf(":");
      if(fingerprints.has(key.slice(0,split))&&Math.abs(Number(key.slice(split+1))-Number(fingerprints.get(key.slice(0,split))))<=1)delete resume[key];
    }
    localStorage.setItem((window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"),JSON.stringify(resume));
    // Update only history indicators unless an active filter requires
    // rebuilding the collection. Do not reload posters on each click.
    if(watchedFilter)await render();
    else{
      const ids=new Set(rows.map(row=>row.id));
      const latest=new Map((await store.entries()).filter(row=>ids.has(row.id)).map(row=>[row.id,row]));
      all=all.map(row=>latest.get(row.id)||row);
      paintContinueWatching();refreshWatchedCards();
    }
    status(watched?"Marked as watched.":"Marked as unwatched.",watched?"Отмечено просмотренным.":"Отмечено непросмотренным.");return true;
  }catch(_){status("Could not save watched status.","Не удалось сохранить состояние просмотра.",true);return false;}
}
function markContext(watched){
  const row=contextRow,series=contextSeries;hideContextMenu();
  if(row)void markHistory(series?seriesRows(row):[row],watched);
}
async function hideContinueRow(row){
  if(!row)return false;
  try{if(!await store.setContinueHidden(row.id,true))return false;const latest=await store.item(row.id);if(latest)updateCatalogueRow(latest);metroPools=null;paintContinueWatching();return true;}
  catch(_){status("Could not remove from Continue Watching.","Не удалось убрать из списка продолжения просмотра.",true);return false;}
}
async function removeContinueWatching(){const row=contextRow;hideContextMenu();return hideContinueRow(row);}
async function metroMediaAction(command,selection){
 if(command==="stop-player")return await nativeBridge?.metroStopPlaying?.()===true;
 const row=selection?.local&&catalogueItem(selection.local.id);if(!row)return false;
 if(command==="remove")return hideContinueRow(row);
 if(command==="watched"||command==="restart"){
   const ok=await markHistory([row],command==="watched");if(!ok)return false;
   metroPools=null;if(command==="restart"){const latest=await store.item(row.id);if(latest)await openVideo(latest);}
   return true;
 }
 return false;
}
async function removeFromLibrary(){
  const row=contextRow;hideContextMenu();
  if(!row||scanning||maintaining){status("Stop the current library operation first.","Сначала остановите текущую операцию.",true);return;}
  if(!window.confirm(say("Remove this card from the library? The video file will not be deleted, and this path will stay hidden in future scans.","Убрать эту карточку из медиатеки? Видеофайл не будет удалён, а этот путь останется скрытым при следующих проверках.")))return;
  try{
    await store.hideEntry(row.id);await render();
    status("Removed from library. Video file unchanged.","Карточка удалена из медиатеки. Видеофайл не изменён.");
  }catch(_){status("Could not remove library card.","Не удалось удалить карточку.",true);}
}
async function showInFolder(){
  const row=contextRow;hideContextMenu();
  if(!row?.nativePath||!nativeBridge?.showInFolder)return;
  try{await nativeBridge.showInFolder(row.id,row.nativePath);}
  catch(_){status("Could not locate this file. Reconnect its drive or scan the library.","Не удалось найти файл. Подключите накопитель или проверьте медиатеку.",true);}
}
async function deleteFromDisk(){
  const row=contextRow;
  hideContextMenu();
  if(!nativeBridge||!row?.nativePath)return;
  try{
    // The desktop main process performs its own filesystem validation
    // and native OS confirmation, including an irreversible-delete warning.
    const result=await nativeBridge.deleteVideo(row.id,row.nativePath);
    if(!result?.deleted)return;
    await store.removeEntry(row.id);
    await render();
    status(result.method==="trash"?
      "Video moved to Trash and removed from your library.":
      "Video permanently deleted from disk and removed from your library.",
      result.method==="trash"?
      "Видео перемещено в корзину и удалено из медиатеки.":
      "Видео безвозвратно удалено с диска и из медиатеки.");
  }catch(error){
    status("Could not delete the file: "+(error?.message||""),
      "Не удалось удалить файл с диска.",true);
  }
}
let recoveringFile=false;
async function recoverFile(row,manual=false){
 if(recoveringFile||!row?.nativePath||!nativeBridge?.playbackAvailability)return null;
 recoveringFile=true;
 try{
  const latest=await store.item(row.id);if(!latest)return null;row=latest;
  if(await nativeBridge.playbackAvailability(row.id,row.nativePath)){
    if(row.missing||row.unavailable){row=await store.setUnavailable(row.id,false);await render();}
    return row;
  }
  row=await store.setUnavailable(row.id,true);await render();if(!row)return null;
  // No implicit scans, even on missing-file playback. Use Scan Library.
  if(manual){
   const file=await nativeBridge.locateFile(document.documentElement.lang);if(!file)return null;
   if(file.id===row.id){await store.setUnavailable(row.id,false);await render();return store.item(row.id);}
   if(!confirm(say("Use this file for "+row.title+"? Watch history will be transferred to the selected file.","Использовать выбранный файл для этой записи? История просмотра будет перенесена.")))return null;
   const updated=await store.relocateNative(row,file);if(updated){await render();status("File location updated. History restored.","Расположение файла обновлено. История восстановлена.");return updated;}
  }
  status("File unavailable. Right-click its card and choose Locate File.","Файл недоступен. Откройте контекстное меню карточки и выберите поиск файла.",true);
  return null;
 }catch(_){status("Could not recover the video. Reconnect the drive or use Locate File.","Не удалось восстановить видео. Подключите накопитель или найдите файл вручную.",true);return null;}
 finally{recoveringFile=false;}
}
async function openVideo(row){
  if(!connectedLibraryItem(row))return;
  if(row.source==="native"&&nativeBridge?.playbackAvailability){row=await recoverFile(row);if(!row)return;}
  if(row.missing||row.unavailable){
    status("File unavailable. Reconnect its drive and scan again.",
      "Файл недоступен. Подключите накопитель и повторите сканирование.",true);
    return;
  }
  const page=new URL("./index.html",location.href);
  page.searchParams.set("libraryItem",row.id);
  // Desktop IPC creates a separate original player window and preserves
  // the library's state. The web edition opens a separate browser window.
  try{
    if(window.DKLibraryBridge?.openPlayer){
      const selectedAt=Date.now();
      await window.DKLibraryBridge.openPlayer(row.id);
      if(store.markContinueSelected)try{
        await store.markContinueSelected(row.id,selectedAt);
        const latest=await store.item(row.id);
        if(latest){all=all.map(item=>item.id===row.id?latest:item);paintContinueWatching();}
      }catch(_){} 
      if(row.continueHidden)await store.setContinueHidden(row.id,false);
      return;
    }
    const child=window.open(page.href,"dk-kinehall-player");
    if(!child)location.assign(page.href);
    else child.focus();
  }catch(error){
    console.error("[DK Kinehall] Library media launch failed:",error);
    status("Could not open the video player. Please try again.",
      "Не удалось открыть проигрыватель. Повторите попытку.",true);
  }
}
function switchMode(value){
  homePage=null;
  window.DKLiveTV?.close();window.DKDVR?.close();
  if(mode!==(value==="tv"?"tv":"movie"))collectionFilter={kind:"",value:"",query:"",saved:false};
  mode=value==="tv"?"tv":"movie";
  selectedSeries=null;selectedSeason=null;visibleCount=72;
  try{localStorage.setItem("dk-kinehall.library.category.v1",mode);}catch(_){}
  void render().then(recordNavigation);
}
let restoringNavigation=false,lastLibraryRoute=null;
const navView=()=>({mode,series:selectedSeries,season:selectedSeason,homePage,collectionBrowseId,live:!!cinema?.main.classList.contains("dk-live-active"),radio:!!window.DKLiveTV?.isRadio?.(),dvr:!!cinema?.main.classList.contains("dk-dvr-active"),homeFilters:{...homeFilters},collectionFilter:{...collectionFilter},watchedFilter,visibleCount,scroll:window.scrollY,mainScroll:cinema?.main.scrollTop||0,homeScroll:$("dkExperimental")?.querySelector(".dk-metro-grid")?.scrollTop||0});
const routeKey=v=>JSON.stringify(v.dvr?["dvr"]:v.live?[v.radio?"radio":"live"]:v.homePage?[v.homePage,v.homePage==="collections"?v.collectionBrowseId||null:null]:[v.mode,v.mode==="tv"?v.series||null:null,v.mode==="tv"&&v.series?v.season??null:null]);
const navStates=new Map();
function recordNavigation(){
 if(restoringNavigation||!nativeBridge?.recordNavigation)return;
 const view=navView(),key=routeKey(view);
 if(lastLibraryRoute!==key){
  const remembered=navStates.get(key);
  view.scroll=remembered?.scroll||0;view.mainScroll=remembered?.mainScroll||0;view.homeScroll=remembered?.homeScroll||0;
  lastLibraryRoute=key;
 } 
 navStates.set(key,view);
 void nativeBridge.recordNavigation(view).catch(()=>{});
}

// History is a separate view, never a reason to rebuild the collection.
// The actual playback start controls shelf order. A late position save
// from the previous video must never move it ahead of the newly opened one.
function continueStartStamp(row){
  const start=Number(row.sequenceStartedAt)||0,selected=Number(row.continueSelectedAt)||0;
  if(start>0||selected>0)return Math.max(start,selected);
  const n=Number(row.lastPlayed);
  if(Number.isFinite(n)&&n>0)return n;
  const date=Date.parse(row.lastPlayed||"");
  return Number.isFinite(date)?date:0;
}
function compareContinueRecency(a,b){
  return continueStartStamp(b)-continueStartStamp(a)||String(a.id||"").localeCompare(String(b.id||""));
}
// Both horizontal shelves use one stable insertion-order model. Later
// progress writes and metadata refreshes cannot send a new card rightward.
const historyShelfKeys={
 continue:(window.DKProfile?.key("dk-kinehall.shelf.continue-order.v1")||"dk-kinehall.shelf.continue-order.v1"),
 next:(window.DKProfile?.key("dk-kinehall.shelf.up-next-order.v1")||"dk-kinehall.shelf.up-next-order.v1")
};
const historyShelfStates={};
for(const [kind,key] of Object.entries(historyShelfKeys)){
 try{const state=JSON.parse(localStorage.getItem(key)||"null");historyShelfStates[kind]=state&&state.version===1?state:null;}
 catch(_){historyShelfStates[kind]=null;}
}
function orderedShelf(kind,rows,key,stamp,promoteChanges){
 const helper=window.DKHistoryShelfOrder;
 if(!helper?.reconcile)return rows;
 const result=helper.reconcile(rows,historyShelfStates[kind],key,stamp,{promoteChanges});
 historyShelfStates[kind]=result.state;
 if(result.changed)try{localStorage.setItem(historyShelfKeys[kind],JSON.stringify(result.state));}catch(_){}
 return result.rows;
}
function orderedContinueRows(){
 // Reconcile all categories together so switching Movies/TV never makes
 // old hidden-by-filter cards look like newly played entries.
 const eligible=all.filter(r=>needsContinue(r)&&!(nativeBridge&&/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(r.filename||"")));
 return orderedShelf("continue",eligible,r=>r.id,continueStartStamp,true);
}
function shelfArrowTarget(scroll,max,starts,direction){
 const tolerance=2;
 if(direction>0)return Math.min(max,starts.find(x=>x>scroll+tolerance)??max);
 return Math.max(0,[...starts].reverse().find(x=>x<scroll-tolerance)??0);
}
function attachShelfArrows(list){
 const wrap=create("div","dk-shelf-scroll-wrap");list.before(wrap);wrap.append(list);
 // Hybrid tablets retain touch access while a mouse uses hover-only controls.
 wrap.addEventListener("pointerdown",event=>{if(event.pointerType==="touch")wrap.classList.add("dk-shelf-touch");},true);
 wrap.addEventListener("pointerenter",event=>{if(event.pointerType==="mouse")wrap.classList.remove("dk-shelf-touch");});
 wrap.addEventListener("pointermove",event=>{if(event.pointerType==="mouse")wrap.classList.remove("dk-shelf-touch");});
 const arrows=[-1,1].map(direction=>{
  const b=create("button","dk-shelf-scroll-arrow "+(direction<0?"dk-shelf-scroll-left":"dk-shelf-scroll-right"));
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),chevron=document.createElementNS(ns,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");chevron.setAttribute("d",direction<0?"M15 5L8 12L15 19":"M9 5L16 12L9 19");chevron.setAttribute("fill","none");chevron.setAttribute("stroke","currentColor");chevron.setAttribute("stroke-width","2.8");chevron.setAttribute("stroke-linecap","round");chevron.setAttribute("stroke-linejoin","round");svg.append(chevron);b.append(svg);
  b.type="button";b.hidden=true;b.setAttribute("aria-controls",list.id);
  b.addEventListener("click",()=>{
   const scroll=list.scrollLeft,max=Math.max(0,list.scrollWidth-list.clientWidth);
   const cards=[...list.children].filter(card=>card.classList.contains("library-card"));
   if(!cards.length)return;
   // offsetLeft uses the same unzoomed CSS coordinate space as scrollLeft.
   // All direct grid children share an offset parent; subtract the first origin.
   const origin=cards[0].offsetLeft;
   const starts=cards.map(card=>card.offsetLeft-origin);
   list.scrollLeft=shelfArrowTarget(scroll,max,starts,direction);sync();
  });
  wrap.append(b);return b;
 });
 let first=null,scheduled=false;
 const resize=new ResizeObserver(()=>schedule());
 function sync(){
  const card=list.firstElementChild;
  if(card!==first){if(first)resize.unobserve(first);first=card;if(first)resize.observe(first);}
  const max=list.scrollWidth-list.clientWidth,scroll=list.scrollLeft;
  const shown=!!list.clientWidth&&!list.hidden&&!!card&&max>2&&!list.closest(".dk-library-list-view");
  const poster=card?.querySelector(".library-poster");
  if(poster){const r=poster.getBoundingClientRect(),w=wrap.getBoundingClientRect();const scale=wrap.offsetWidth>0?w.width/wrap.offsetWidth:1;const top=(r.top-w.top+r.height/2)/(scale>0?scale:1);if(Number.isFinite(top))wrap.style.setProperty("--dk-shelf-arrow-top",top+"px");}
  arrows.forEach((b,i)=>{
   const label=i===0?say("Scroll left","Прокрутить влево"):say("Scroll right","Прокрутить вправо");
   b.title=label;b.setAttribute("aria-label",label);b.hidden=!shown||(i===0?scroll<=2:scroll>=max-2);
  });
 }
 function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;sync();});}
 list.addEventListener("scroll",schedule,{passive:true});resize.observe(list);
 new MutationObserver(schedule).observe(list,{childList:true,attributes:true,attributeFilter:["hidden"]});
 $("languageSelect")?.addEventListener("change",schedule);schedule();
}
function revealNewestContinue(list,previousFirst){
  const first=list.firstElementChild?.dataset.libraryId;
  if(first&&first!==previousFirst)list.scrollLeft=0;
}
// Local sequences, not the transport queue. Latest actual start or completion
// selects the anchor; duplicate cuts/episode copies are a single logical item.
const nextDismissKey="dk-kinehall.library.up-next.dismissed.v1";
let dismissedNext={};try{const x=JSON.parse(localStorage.getItem(nextDismissKey)||"{}");if(x&&typeof x==="object"&&!Array.isArray(x))dismissedNext=x;}catch(_){}
let nextReasons=new Map();
function nextRecommendations(rows,groups,normalize,identity,progress){
 const available=r=>!r.missing&&!r.unavailable&&!r.userHidden&&!r.resetArchived&&!r.scopeExcluded&&!/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(r.filename||"");
 const seenAt=r=>Math.max(Number(r.sequenceStartedAt)||0,Number(r.lastPlayed)||0,r.completed?Number(r.watchedChangedAt)||0:0);
 const started=r=>r.completed||Number(r.sequenceStartedAt)>Number(r.watchResetAt||0)||progress(r)>0||Number(r.watchedSeconds)>0;
 const tv=new Map(),byId=new Map(rows.map(r=>[r.id,r])),result=new Map();
 const eligible=rows.filter(r=>!r.userHidden&&!r.resetArchived&&!r.scopeExcluded&&!/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(r.filename||""));
 const eligibleIds=new Set(eligible.map(r=>r.id));
 for(const row of eligible){if(row.kind!=="tv"||!row.series||!Number.isInteger(Number(row.season))||Number(row.season)<1||!Number.isInteger(Number(row.episode))||Number(row.episode)<1)continue;const k=seriesIdentity(row);if(!k)continue;if(!tv.has(k))tv.set(k,[]);tv.get(k).push(row);}
 const year=r=>{const y=Number(r.year);return Number.isInteger(y)&&y>=1880&&y<=2100?y:0;};
 const filmOrder=(a,b)=>year(a)-year(b)||String(a.movieDetails?.releaseDate||"").localeCompare(String(b.movieDetails?.releaseDate||""))||String(a.title||"").localeCompare(String(b.title||""))||String(a.id).localeCompare(String(b.id));
 const episodeOrder=(a,b)=>Number(a.season)-Number(b.season)||Number(a.episode)-Number(b.episode)||String(a.id).localeCompare(String(b.id));
 function sequence(list,key,order){
  const slots=new Map();
  for(const r of list){const k=key(r);if(!slots.has(k))slots.set(k,[]);slots.get(k).push(r);}
  const sorted=[...slots.values()].sort((a,b)=>order(a[0],b[0]));
  let anchor=-1,stamp=-1,anchorId="";
  for(let i=0;i<sorted.length;i++)for(const r of sorted[i])if(started(r)){const t=seenAt(r);if(t>stamp||t===stamp&&i>anchor){anchor=i;stamp=t;anchorId=r.id;}}
  if(anchor<0)return;
  // Do not jump over a missing immediate successor or silently suggest an
  // alternate edition. Already watched slots are skipped.
  for(let i=anchor+1;i<sorted.length;i++){
   const slot=sorted[i];if(slot.some(started))continue;
   const row=slot.find(available);if(!row)return;
   const reason=anchorId+"|"+row.id;
   const old=result.get(row.id);if(!old||stamp>old.stamp)result.set(row.id,{row,stamp,reason});return;
  }
 }
 for(const list of tv.values())sequence(list,r=>Number(r.season)+":"+Number(r.episode),episodeOrder);
 for(const group of groups||[]){const list=[...new Set(group.members||[])].map(id=>byId.get(id)).filter(r=>r&&r.kind==="movie"&&year(r)&&eligibleIds.has(r.id));sequence(list,r=>identity(r)||r.id,filmOrder);}
 return [...result.values()].sort((a,b)=>b.stamp-a.stamp||String(a.row.id).localeCompare(String(b.row.id)));
}
function paintLibraryUpNext(){
 const list=$("libraryUpNext"),section=$("libraryUpNextSection");if(!list||!section)return;
 const home=!!nativeBridge&&homePage==="home"&&!cinema?.main.classList.contains("dk-live-active");section.hidden=!home;if(!home)return;
 const heading=$("libraryUpNextTitle");heading.textContent=say("Up Next","Далее");section.setAttribute("aria-label",heading.textContent);
 const candidates=nextRecommendations(all,window.DKCollections?.groups()||[],seriesKey,r=>window.DKCollections?.movieIdentity(r)||r.id,currentProgress).filter(x=>!dismissedNext[x.reason]&&(!cinema||matchesCinema(x.row)));
 // A newly available recommendation goes at the far left, regardless of
 // how old the watched episode/film that produced it might be.
 const rows=orderedShelf("next",candidates,x=>x.reason,x=>x.stamp,false);
 nextReasons=new Map(rows.map(x=>[x.row.id,x.reason]));
 const existing=new Map([...list.children].map(card=>[card.dataset.libraryId,card])),keep=new Set(rows.map(x=>x.row.id)),previous=list.firstElementChild?.dataset.libraryId;
 for(const [id,card] of existing)if(!keep.has(id)){card.remove();discardVirtualCard(card);}
 rows.forEach(({row},i)=>{const card=existing.get(row.id)||createCard(row,{next:true});if(list.children[i]!==card)list.insertBefore(card,list.children[i]||null);});
 applyHomeShelfFolds();
 revealNewestContinue(list,previous);pumpArtwork();
}
function dismissLibraryUpNext(){
 const row=contextRow,reason=row&&nextReasons.get(row.id);hideContextMenu();if(!reason)return;
 dismissedNext[reason]=Date.now();const entries=Object.entries(dismissedNext).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,1000);dismissedNext=Object.fromEntries(entries);try{localStorage.setItem(nextDismissKey,JSON.stringify(dismissedNext));}catch(_){}paintLibraryUpNext();
}
function paintContinueWatching(){
  const list=$("continueWatching"),previousFirst=list.firstElementChild?.dataset.libraryId;
  const candidates=orderedContinueRows().filter(row=>homePage==="home"||row.kind===mode).filter(row=>!cinema||homePage!=="home"||matchesCinema(row));
  const rows=nativeBridge?candidates:candidates.slice(0,30);
  const existing=new Map(Array.from(list.children).map(card=>[card.dataset.libraryId,card]));
  const keep=new Set(rows.map(row=>row.id));
  for(const [id,card] of existing){
    if(keep.has(id))continue;
    card.remove();discardVirtualCard(card);
  }
  rows.forEach((row,i)=>{
    let card=existing.get(row.id);
    if(!card)card=createCard(row,{resume:true});
    if(nativeBridge)paintWatchedCard(card,row,false);
    else{
      const fill=card.querySelector(".library-progress>span");
      const duration=Number(row.duration)||0;
      if(fill)fill.style.width=duration>0?Math.max(3,Math.min(100,100*currentProgress(row)/duration))+"%":"10%";
    }
    card.classList.toggle("library-unavailable",!!(row.missing||row.unavailable));
    if(list.children[i]!==card)list.insertBefore(card,list.children[i]||null);
  });
  revealNewestContinue(list,previousFirst);
  paintLibraryUpNext();pumpArtwork();
}
const historyDirtyIds=new Set();let historyFull=false,lastHistoryFull=0;
function scheduleHistoryRefresh(id=null,ids=null,force=false){
 if(id)historyDirtyIds.add(id);if(Array.isArray(ids))for(const key of ids)historyDirtyIds.add(key);
 if(!id&&!ids&&(force||Date.now()-lastHistoryFull>60000))historyFull=true;
 if(!historyFull&&!historyDirtyIds.size)return;
 if(historyTimer)return;
 historyTimer=setTimeout(async()=>{
  historyTimer=null;const revision=++historyRevision,full=historyFull,keys=[...historyDirtyIds];historyFull=false;historyDirtyIds.clear();
  try{
   if(full){lastHistoryFull=Date.now();const rows=(await store.entries()).filter(row=>!nativeBridge||!store.excludedDiscovery?.(row));if(revision!==historyRevision){historyFull=true;return;}const latest=new Map(rows.map(row=>[row.id,row]));all=all.map(row=>latest.get(row.id)||row);const known=new Set(all.map(row=>row.id));for(const row of rows)if(!known.has(row.id)&&needsContinue(row))all.push(row);if(nativeBridge)legacyProgressById=recoverLegacyProgress(all);}
   else{for(let i=0;i<keys.length;i+=64){const rows=await Promise.all(keys.slice(i,i+64).map(key=>store.item(key)));for(const row of rows)if(row)updateCatalogueRow(row);if(i)await uiYield();}}
   try{legacyResume=JSON.parse(localStorage.getItem((window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"))||"{}")||{};}catch(_){legacyResume={};}
   if(!document.hidden&&!cinema?.main.classList.contains("dk-live-active")&&!cinema?.main.classList.contains("dk-dvr-active")){paintContinueWatching();refreshWatchedCards();}
  }catch(_){}finally{if(historyFull||historyDirtyIds.size)scheduleHistoryRefresh();}
 },250);
}
const editionNames={director:["Director's cut","Режиссёрская версия"],extended:["Extended edition","Расширенная версия"],theatrical:["Theatrical cut","Прокатная версия"],unrated:["Unrated cut","Версия без рейтинга"],special:["Special edition","Специальная версия"],standard:["Standard edition","Обычная версия"],uncut:["Uncut","Uncut"],final:["Final cut","Final cut"],alternate:["Alternate cut","Alternate cut"],restored:["Restored / remastered","Restored / remastered"],colour:["Colourised","Colourised"],blackwhite:["Black and white","Black and white"],imax:["IMAX","IMAX"],"3d":["3D","3D"],fanedit:["Fan edit","Fan edit"],collector:["Collector’s edition","Collector’s edition"]};
function editionName(value){return editionNames[value]?say(...editionNames[value]):"";}
function movieVersionFacts(row){
 const q=evidenceFor(row).quality,res=estimatedResolution(row),size=Number(row.size)||0,seconds=Number(q?.duration)||0;
 return [res?res+"p"+(q?"":" (estimated)"):"Resolution unknown",q?.width&&q?.height?q.width+" × "+q.height:"",seconds?Math.floor(seconds/3600)+":"+String(Math.floor(seconds/60)%60).padStart(2,"0")+":"+String(Math.floor(seconds)%60).padStart(2,"0"):"Duration unknown",q?.videoBitrate?(q.videoBitrate/1e6).toFixed(2)+" Mbps":"",q?.audioTracks?q.audioTracks+" audio track(s)":"",q?.subtitleTracks?q.subtitleTracks+" subtitle track(s)":"",size?(size/1073741824).toFixed(2)+" GB":"",""+(row.filename||row.title||"")].filter(Boolean).join(" · ");
}
function openMovieVersions(row){
 const api=window.DKCollections,dlg=create("dialog","dk-library-filter-dialog"),list=create("div","dk-library-history-list"),msg=create("p","helper"),summary=create("p","helper"),actions=create("div","dk-media-detail-actions");let closed=false;
 let copies=[...versionsFor(row)].sort(qualityCompare);
 const renderVersions=()=>{
  list.replaceChildren();const preferred=api.preferredVersion(row),ordered=api.choosePreferredVersion(copies),active=ordered[0];
  summary.textContent=copies.length+" local version(s) · "+(preferred&&active?.id===preferred?"Your preferred copy is the default.":preferred?"Saved preference unavailable; automatic quality selection is active.":"Automatic highest-quality selection is active.");
  for(const copy of copies){
   const box=create("div","dk-library-history-row"),info=create("div"),tools=create("div","dk-art-options"),select=create("select","select");
   info.append(create("strong",null,(editionName(api.edition(copy))||"Unspecified edition")+(copy.id===active?.id?" · Default":"")),create("p","helper",movieVersionFacts(copy)));
   for(const value of ["",...Object.keys(editionNames)]){const o=create("option",null,value?editionName(value):"Detect from filename");o.value=value;select.append(o);}
   select.value=api.editionOverride(copy);select.setAttribute("aria-label","Edition for "+copy.filename);
   const save=cinemaButton("Save edition","Save edition",()=>{if(!api.setEdition(copy,select.value)){msg.textContent="Could not save edition.";return;}msg.textContent="Edition saved locally.";invalidateCatalogue();void render();renderVersions();});
   const prefer=cinemaButton(copy.id===preferred?"Preferred copy":"Make preferred","Make preferred",()=>{if(!api.setPreferredVersion(row,copy.id,copies)){msg.textContent="Could not save preferred copy.";return;}msg.textContent="Preferred copy saved.";invalidateCatalogue();void render();renderVersions();});
   prefer.disabled=copy.id===preferred||!!(copy.missing||copy.unavailable);
   const play=cinemaButton("Play this version","Play this version",()=>{dlg.close();void openVideo(copy);});play.disabled=!!(copy.missing||copy.unavailable);
   tools.append(select,save,prefer,play);box.append(info,tools);list.append(box);
  }
 };
 actions.append(cinemaButton("Use automatic quality selection","Use automatic quality selection",()=>{if(!api.setPreferredVersion(row,"",copies)){msg.textContent="Could not reset preferred copy.";return;}msg.textContent="Automatic selection restored.";invalidateCatalogue();void render();renderVersions();}),cinemaButton("Close","Close",()=>dlg.close()));
 dlg.append(create("h2",null,"Movie editions and versions"),create("strong",null,row.title+(row.year?" ("+row.year+")":"")),create("p","helper","Manage individual files without renaming or deleting them. Resolution estimates are labelled; verified technical details come from existing file probes."),summary,list,msg,actions);document.body.append(dlg);dlg.addEventListener("close",()=>{closed=true;dlg.remove();},{once:true});renderVersions();dlg.showModal();
}

function collectionDialog(row,mode){
 if(!row||row.kind!=="movie"||!window.DKCollections)return;
 if(mode==="edition"){openMovieVersions(row);return;}
 const api=window.DKCollections,dlg=create("dialog","dk-collection-dialog"),header=create("h2",null,mode==="collection"?say("Manage Collections","Управление коллекциями"):say("Movie Editions","Версии фильма"));
 const body=create("div","dk-collection-dialog-body"),feedback=create("p","helper"),close=create("button","btn",say("Close","Закрыть"));close.type="button";close.addEventListener("click",()=>dlg.close());
 const button=(label,fn)=>{const b=create("button","btn small",label);b.type="button";b.addEventListener("click",fn);return b;};
 const update=()=>{feedback.textContent=say("Saved locally.","Сохранено локально.");void render();};
 const fail=()=>{feedback.textContent=say("Could not save changes.","Не удалось сохранить изменения.");};
 const draw=()=>{
  body.replaceChildren();
  if(mode==="collection"){
   const groups=api.groups().sort((a,b)=>nameSort(a.name,b.name));
   for(const g of groups){const label=create("label","dk-collection-membership"),check=create("input");check.type="checkbox";check.checked=g.members.some(id=>preferredId(id)===preferredId(row.id));label.append(check,create("span",null,api.displayName(g.name)));check.addEventListener("change",()=>{if(api.setMembership(row,g.name,check.checked)){update();draw();}else{fail();check.checked=!check.checked;}});body.append(label);}
   const entry=create("input","select");entry.type="text";entry.maxLength=100;entry.placeholder=say("New collection name","Название новой коллекции");
   const add=()=>{if(api.setMembership(row,entry.value,true)){update();draw();}else fail();};
   const line=create("div","dk-collection-membership");line.append(entry,button(say("Create and Add","Создать и добавить"),add));body.append(line);
  }else{
   const select=create("select","select"),current=api.edition(row);
   for(const key of ["",...Object.keys(editionNames)]){const opt=create("option",null,key?editionName(key):say("Detect from filename","Определять по имени файла"));opt.value=key;select.append(opt);}
   select.value=current||"";body.append(select,button(say("Save Edition","Сохранить версию"),()=>{if(api.setEdition(row,select.value))update();else fail();}));
   const matches=versionsFor(row);
   body.append(create("p","helper",say("Possible versions with the same title and release year. Files are not merged or renamed.","Возможные версии с одинаковым названием и годом выпуска. Файлы не объединяются и не переименовываются.")));
   for(const match of matches){const line=create("div","dk-collection-membership");line.append(create("span",null,(editionName(api.edition(match))||say("Unspecified edition","Версия не указана"))+" · "+match.filename),button(say("Play","Воспроизвести"),()=>{dlg.close();void openVideo(match);}));body.append(line);}
  }
 };
 dlg.append(header,create("strong",null,row.title),body,feedback,close);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});draw();dlg.showModal();
}

// Dedicated TV series filters; never apply these to Home or an opened season.
const tvSmartKey="dk-kinehall.library.tv-smart-filters.v1";
const tvSmartFacets=[["","All categories"],["genre","Genre"],["decade","Decade"],["year","Release year"],["actor","Cast"],["director","Director"],["studio","Studio"],["country","Country"],["certificate","Age rating"],["seasons","Number of local seasons"]];
const tvSmartStates=[["","Any viewing status"],["unstarted","Not started"],["progress","Partially watched / in progress"],["watched","All indexed episodes watched"]];
function normalizeTVSmart(f={}){
 return {kind:tvSmartFacets.some(x=>x[0]===f.kind)?f.kind:"",value:String(f.value||"").slice(0,200),query:String(f.query||"").slice(0,200),state:tvSmartStates.some(x=>x[0]===f.state)?f.state:"",favorite:f.favorite===true};
}
let tvSmartFilter=normalizeTVSmart();
function tvSmartActive(f=tvSmartFilter){return !!(f.kind&&f.value||f.query||f.state||f.favorite);}
function tvSmartGroup(rows){
 const groups=new Map();
 for(const r of rows){
  if(r.kind!=="tv"||r.userHidden||r.scopeExcluded||r.resetArchived||!cinemaEligible(r))continue;
  const key=seriesIdentity(r);let group=groups.get(key);
  if(!group){group={key,row:r,seasons:new Set(),episodes:new Map()};groups.set(key,group);}
  if((group.row.missing||group.row.unavailable)&&!r.missing&&!r.unavailable)group.row=r;
  if(r.season!=null&&r.season!==""&&Number.isInteger(Number(r.season))&&Number(r.season)>=0)group.seasons.add(Number(r.season));
  const numbered=r.season!=null&&r.season!==""&&Number.isInteger(Number(r.season))&&Number(r.season)>=0&&Number.isInteger(Number(r.episode))&&Number(r.episode)>0;
  const id=numbered?Number(r.season)+":"+Number(r.episode):"id:"+r.id;
  const level=r.completed?2:currentProgress(r)>2?1:0;group.episodes.set(id,Math.max(group.episodes.get(id)||0,level));
 }
 for(const g of groups.values()){
  const states=[...g.episodes.values()];g.state=states.length&&states.every(x=>x===2)?"watched":states.some(x=>x>0)?"progress":"unstarted";
 }
 return groups;
}
function tvSmartValues(g,kind){
 const r=g.row,d=cinemaDetails(r),year=cinemaYear(r);
 const a=v=>Array.isArray(v)?v.filter(x=>typeof x==="string"&&x.trim()):typeof v==="string"&&v.trim()?[v]:[];
 switch(kind){
 case "genre":return cinemaGenres(r);
 case "decade":return year?[String(Math.floor(year/10)*10)+"s"]:[];
 case "year":return year?[String(year)]:[];
 case "actor":return a(d.cast);
 case "director":return a(d.directors||d.director);
 case "studio":return a(d.studios);
 case "country":return a(d.countries);
 case "certificate":return a(d.officialRating);
 case "seasons":return [String(g.seasons.size)];
 default:return [];
 }
}
function tvSmartMatches(g,f){
 if(f.state&&g.state!==f.state)return false;
 if(f.favorite&&!window.DKCollections?.has(g.row,"series"))return false;
 if(f.kind&&f.value&&!tvSmartValues(g,f.kind).some(x=>seriesKey(x)===seriesKey(f.value)))return false;
 const q=seriesKey(f.query);if(!q)return true;
 const r=g.row,d=cinemaDetails(r);
 return [displaySeriesName(r),r.series,d.originalTitle,...localizedSearch(r),...localizedSearch(seriesMetadata.get(g.key)),...["genre","actor","director","studio","country","certificate"].flatMap(k=>tvSmartValues(g,k))].some(x=>seriesKey(x).includes(q));
}
function readTVSmartPresets(){
 const raw=localStorage.getItem(tvSmartKey);if(raw===null)return [];
 const list=JSON.parse(raw);if(!Array.isArray(list)||list.some(x=>!x||typeof x.name!=="string"||!x.filter||typeof x.filter!=="object"))throw Error("Invalid TV filter storage");
 return list.map(x=>({name:x.name,filter:normalizeTVSmart(x.filter)}));
}
function saveTVSmartPresets(list){try{localStorage.setItem(tvSmartKey,JSON.stringify(list));return true;}catch(_){return false;}}
function openSmartTVFilters(){
 const dlg=create("dialog","dk-library-filter-dialog"),form=create("div","dk-library-filter-form"),msg=create("p","helper"),name=create("input","select"),saved=create("select","select"),facet=create("select","select"),value=create("select","select"),query=create("input","select"),state=create("select","select"),fav=create("input"),label=create("label","dk-watchlist-filter"),actions=create("div","dk-media-detail-actions");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 const groups=[...tvSmartGroup(catalogueKind("tv")).values()];
 facet.append(...tvSmartFacets.map(([k,t])=>opt(k,t)));state.append(...tvSmartStates.map(([k,t])=>opt(k,t)));
 for(const [el,t] of [[name,"Filter name"],[saved,"Saved TV filters"],[facet,"TV category"],[value,"Category value"],[query,"Search series"],[state,"Series viewing status"]])el.setAttribute("aria-label",t);
 name.placeholder="Filter name";name.maxLength=60;query.type="search";query.placeholder="Search series, cast or genres";fav.type="checkbox";label.append(fav,create("span",null,"Favourite series only"));
 function syncValues(preferred=""){
  const unique=new Map();for(const g of groups)for(const v of tvSmartValues(g,facet.value)){const k=seriesKey(v);if(k&&!unique.has(k))unique.set(k,v);}
  const values=[...unique.values()].sort(nameSort);if(preferred&&!values.includes(preferred))values.unshift(preferred);
  value.replaceChildren(opt("","All values"),...values.map(v=>opt(v,v)));value.value=preferred;value.disabled=!facet.value;
 }
 function get(){return normalizeTVSmart({kind:facet.value,value:value.value,query:query.value.trim(),state:state.value,favorite:fav.checked});}
 function load(f){facet.value=f.kind;syncValues(f.value);query.value=f.query;state.value=f.state;fav.checked=f.favorite;}
 function reload(selected=""){saved.replaceChildren(opt("","Choose a saved TV filter"));try{saved.append(...readTVSmartPresets().map(x=>opt(x.name,x.name)));saved.value=selected;}catch(_){msg.textContent="Saved filters could not be read; existing data will not be overwritten.";}}
 const btn=(t,fn)=>cinemaButton(t,t,fn);
 facet.onchange=()=>syncValues();saved.onchange=()=>{try{const x=readTVSmartPresets().find(x=>x.name===saved.value);if(x){load(x.filter);name.value=x.name;}}catch(_){msg.textContent="Could not read saved filters.";}};
 const save=btn("Save filter",()=>{const n=name.value.trim();if(!n){msg.textContent="Enter a filter name.";return;}try{const list=readTVSmartPresets(),old=list.find(x=>x.name.toLowerCase()===n.toLowerCase());if(old&&!confirm("Replace saved filter "+old.name+"?"))return;if(!saveTVSmartPresets([...list.filter(x=>x!==old),{name:n,filter:get()}]))throw Error();reload(n);msg.textContent="Saved filter: "+n;}catch(_){msg.textContent="Could not save filter."; }});
 const remove=btn("Delete saved filter",()=>{const n=saved.value;if(!n||!confirm("Delete saved filter "+n+"?"))return;try{if(!saveTVSmartPresets(readTVSmartPresets().filter(x=>x.name!==n)))throw Error();reload();name.value="";msg.textContent="Saved filter removed. Media unchanged.";}catch(_){msg.textContent="Could not delete filter.";}});
 const apply=btn("Apply filter",()=>{tvSmartFilter=get();visibleCount=72;dlg.close();void render();});
 const clear=btn("Clear",()=>{load(normalizeTVSmart());name.value="";reload();});
 form.append(saved,name,facet,value,query,state,label);actions.append(apply,save,remove,clear,btn("Close",()=>dlg.close()));dlg.append(create("h2",null,"Advanced TV series filters"),create("p","helper","Filters apply to series, not individual episodes. Viewing status reflects indexed local episodes, not all episodes ever aired. Other Library filters also apply."),form,msg,actions);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});load(tvSmartFilter);reload();dlg.showModal();
}

function openSmartMovieFilters(){
 const api=window.DKCollections;if(!api?.smartFilters)return;
 const dlg=create("dialog","dk-library-filter-dialog"),heading=create("h2",null,"Advanced movie filters"),form=create("div","dk-library-filter-form"),msg=create("p","helper"),name=create("input","select"),saved=create("select","select"),facet=create("select","select"),value=create("select","select"),query=create("input","select"),favorite=create("input"),label=create("label","dk-watchlist-filter"),actions=create("div","dk-media-detail-actions");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 name.placeholder="Filter name";name.maxLength=60;name.setAttribute("aria-label","Filter name");saved.setAttribute("aria-label","Saved filters");facet.setAttribute("aria-label","Filter category");value.setAttribute("aria-label","Filter value");query.type="search";query.placeholder="Search titles, cast or genres";query.setAttribute("aria-label","Search movies");favorite.type="checkbox";label.append(favorite,create("span",null,"Favourites only"));
 const categories=[["","All categories"],["genre","Genre"],["decade","Decade"],["year","Release year"],["actor","Actor"],["director","Director"],["collection","Collection"],["edition","Edition"],["versions","Movie versions"],["studio","Studio"],["country","Country"],["certificate","Age rating"],["personalRating","Your rating"]];
 facet.append(...categories.map(([k,t])=>opt(k,t)));
 const rows=catalogueKind("movie").filter(r=>!r.userHidden&&!r.scopeExcluded&&!r.resetArchived);
 const get=()=>({kind:facet.value,value:value.value,query:query.value.trim(),saved:favorite.checked});
 function syncValues(preferred=""){const kind=facet.value,opts=kind?api.options(rows,kind):[];if(kind==="versions"){const counts=new Map();for(const row of rows){const key=api.movieIdentity(row);if(key)counts.set(key,(counts.get(key)||0)+1);}for(let i=opts.length-1;i>=0;i--)if((counts.get(opts[i])||0)<2)opts.splice(i,1);}if(preferred&&!opts.includes(preferred))opts.unshift(preferred);value.replaceChildren(opt("","All values"),...opts.map(v=>opt(v,v)));value.value=preferred;value.disabled=!kind;}
 function load(f){facet.value=f.kind||"";syncValues(f.value||"");query.value=f.query||"";favorite.checked=!!f.saved;}
 function reload(selected=""){saved.replaceChildren(opt("","Choose a saved filter"),...api.smartFilters().map(f=>opt(f.name,f.name)));saved.value=selected;}
 facet.onchange=()=>syncValues();saved.onchange=()=>{const f=api.smartFilters().find(x=>x.name===saved.value);if(f){load(f);name.value=f.name;}};
 const btn=(text,fn)=>cinemaButton(text,text,fn);
 const save=btn("Save filter",()=>{const n=name.value.trim();if(!n){msg.textContent="Enter a name for this filter.";return;}const existing=api.smartFilters().find(f=>f.name.toLowerCase()===n.toLowerCase());if(existing&&!confirm("Replace saved filter "+existing.name+"?"))return;if(api.saveSmartFilter(n,get())){reload(n);msg.textContent="Saved filter: "+n;}else msg.textContent="Could not save this filter.";});
 const remove=btn("Delete saved filter",()=>{if(!saved.value)return;const n=saved.value;if(confirm("Delete saved filter "+n+"?")&&api.deleteSmartFilter(n)){reload();name.value="";msg.textContent="Deleted saved filter. Media unchanged.";}});
 const apply=btn("Apply filter",()=>{collectionFilter=get();visibleCount=72;dlg.close();void render();});
 const clear=btn("Clear",()=>{load({kind:"",value:"",query:"",saved:false});reload();name.value="";msg.textContent="";});
 form.append(saved,name,facet,value,query,label);actions.append(apply,save,remove,clear,btn("Close",()=>dlg.close()));dlg.append(heading,form,msg,actions);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});load(collectionFilter);reload();dlg.showModal();
}


const mediaPlaylistKey="dk-kinehall.library.media-playlists.v1";
function readMediaPlaylists(){
 const raw=localStorage.getItem(mediaPlaylistKey);if(raw===null)return [];
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows)||rows.length>100||rows.some(p=>!p||typeof p.name!=="string"||!p.name.trim()||typeof p.id!=="string"||!Array.isArray(p.items)||p.items.length>1000||p.items.some(e=>!e||typeof e.id!=="string"||typeof e.title!=="string"||!["movie","episode"].includes(e.type))))throw Error("Invalid playlist storage");
 if(new Set(rows.map(p=>p.id)).size!==rows.length||new Set(rows.map(p=>p.name.trim().toLowerCase())).size!==rows.length)throw Error("Invalid playlist storage");
 return rows;
}
function writeMediaPlaylists(rows){try{localStorage.setItem(mediaPlaylistKey,JSON.stringify(rows));return true;}catch(_){return false;}}
function saveMediaPlaylist(id,name,items){
 name=String(name||"").trim();if(!name||name.length>100||!Array.isArray(items)||items.length>1000)return false;
 try{const rows=readMediaPlaylists(),i=id?rows.findIndex(p=>p.id===id):-1;if(id&&i<0||i<0&&rows.length>=100||rows.some((p,j)=>j!==i&&p.name.trim().toLowerCase()===name.toLowerCase()))return false;
 const seen=new Set(),entries=[];
 for(const e of items){if(!e||typeof e.id!=="string"||!e.id||typeof e.title!=="string"||!["movie","episode"].includes(e.type))return false;if(seen.has(e.id))continue;seen.add(e.id);entries.push({id:e.id,title:e.title.slice(0,500),type:e.type});}
 const record={id:id||crypto.randomUUID(),name,items:entries};if(i>=0)rows[i]=record;else rows.push(record);return writeMediaPlaylists(rows);
 }catch(_){return false;}
}
function movePlaylistItem(items,index,delta){
 const n=index+delta;if(!Number.isInteger(index)||![-1,1].includes(delta)||index<0||index>=items.length||n<0||n>=items.length)return [...items];
 const next=[...items];[next[index],next[n]]=[next[n],next[index]];return next;
}
const playlistEntry=row=>({id:row.id,type:row.kind==="movie"?"movie":"episode",title:watchLaterTitle(row,false)});
function playlistResolve(entry){
 const row=catalogueItem(entry.id)||catalogueItem(preferredId(entry.id));
 if(!row||row.userHidden||row.scopeExcluded||row.resetArchived||row.missing||row.unavailable||!cinemaEligible(row)||row.kind!==(entry.type==="movie"?"movie":"tv"))return null;
 return row;
}
function openMediaPlaylists(addRow=null,wholeSeries=false){
 const dlg=create("dialog","dk-library-filter-dialog"),heading=create("h2",null,"Media playlists"),select=create("select","select"),name=create("input","select"),search=create("input","select"),list=create("div","dk-library-history-list"),matches=create("div","dk-library-history-list"),msg=create("p","helper"),count=create("p","helper"),actions=create("div","dk-media-detail-actions"),tools=create("div","dk-library-filter-form");
 let selected="",items=[],limit=60,searchLimit=60,closed=false,busy=false,dirty=false,timer=null,loadError=false;
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 name.placeholder="Playlist name";name.maxLength=100;name.setAttribute("aria-label","Playlist name");select.setAttribute("aria-label","Choose playlist");
 search.type="search";search.placeholder="Find movies or episodes to add";search.setAttribute("aria-label","Search local media");
 const more=cinemaButton("More playlist items","More playlist items",()=>{limit+=60;draw();});
 const moreMatches=cinemaButton("More search results","More search results",()=>{searchLimit+=60;drawMatches();});
 function reload(id=""){try{const rows=readMediaPlaylists();select.replaceChildren(opt("","New playlist"),...rows.map(p=>opt(p.id,p.name)));select.value=id;loadError=false;}catch(_){loadError=true;msg.textContent="Saved playlists could not be read. Existing data will not be overwritten.";}}
 function load(id){try{const p=readMediaPlaylists().find(p=>p.id===id);selected=p?.id||"";name.value=p?.name||"";items=(p?.items||[]).map(e=>({...e}));dirty=false;limit=60;draw();}catch(_){msg.textContent="Could not load playlist.";}}
 function appendRows(rows){
  const keys=new Set(items.map(e=>e.id));let added=0;
  for(const r of rows){if(items.length>=1000)break;if(keys.has(r.id)||!playlistResolve(playlistEntry(r)))continue;items.push(playlistEntry(r));keys.add(r.id);added++;}
  if(added)dirty=true;msg.textContent=added+" item(s) added to the draft. Save to keep changes.";draw();drawMatches();
 }
 function draw(){
  list.replaceChildren();const available=items.filter(e=>playlistResolve(e)).length;
  count.textContent=items.length+" saved/draft item(s) · "+available+" available · "+(items.length-available)+" unavailable references retained.";
  for(let i=0;i<Math.min(limit,items.length);i++){const e=items[i],row=playlistResolve(e),line=create("div","dk-library-history-row"),copy=create("div");
   copy.append(create("strong",null,(i+1)+". "+(row?watchLaterTitle(row,false):e.title)),create("p","helper",row?e.type:"Unavailable · "+e.type));line.append(copy);
   const up=cinemaButton("Up","Up",()=>{items=movePlaylistItem(items,i,-1);dirty=true;draw();}),down=cinemaButton("Down","Down",()=>{items=movePlaylistItem(items,i,1);dirty=true;draw();});up.disabled=i===0||busy;down.disabled=i===items.length-1||busy;
   const remove=cinemaButton("Remove","Remove",()=>{items.splice(i,1);dirty=true;draw();drawMatches();});remove.disabled=busy;
   const play=cinemaButton("Play","Play",()=>{if(dirty&&!confirm("Leave without saving playlist changes?"))return;dlg.close();void openVideo(row);});play.disabled=!row||busy;
   line.append(up,down,remove,play);list.append(line);}
  more.hidden=items.length<=limit;queue.disabled=busy||!nativeBridge?.queueLibraryItem||!available||loadError;save.disabled=busy||loadError;del.disabled=busy||!selected||loadError;select.disabled=busy;search.disabled=busy;name.disabled=busy;
 }
 function drawMatches(){
  matches.replaceChildren();const q=seriesKey(search.value);if(!q){moreMatches.hidden=true;return;}
  const seen=new Set(items.map(e=>e.id)),found=[];
  for(const r of all){if(!["movie","tv"].includes(r.kind)||seen.has(r.id)||r.missing||r.unavailable||!cinemaEligible(r))continue;const title=watchLaterTitle(r,false);if(seriesKey(title+" "+(r.filename||"")).includes(q))found.push(r);}
  found.sort((a,b)=>nameSort(watchLaterTitle(a,false),watchLaterTitle(b,false)));
  for(const r of found.slice(0,searchLimit)){const line=create("div","dk-library-history-row");line.append(create("span",null,watchLaterTitle(r,false)),cinemaButton("Add","Add",()=>{if(!busy)appendRows([r]);}));matches.append(line);}
  moreMatches.hidden=found.length<=searchLimit;if(!found.length)matches.append(create("p","helper","No matching available titles."));
 }
 const save=cinemaButton("Save playlist","Save playlist",()=>{if(!saveMediaPlaylist(selected,name.value,items)){msg.textContent="Could not save. Use a unique name and no more than 1,000 items.";return;}const saved=readMediaPlaylists().find(p=>p.name.toLowerCase()===name.value.trim().toLowerCase());selected=saved.id;dirty=false;reload(selected);msg.textContent="Playlist saved.";draw();});
 const del=cinemaButton("Delete playlist","Delete playlist",()=>{if(!selected||!confirm("Delete this playlist? Media files and viewing history will remain unchanged."))return;try{if(!writeMediaPlaylists(readMediaPlaylists().filter(p=>p.id!==selected)))throw Error();reload();load("");msg.textContent="Playlist deleted.";}catch(_){msg.textContent="Could not delete playlist.";}});
 const queue=cinemaButton("Add playlist to queue","Add playlist to queue",async()=>{
  if(busy||!nativeBridge?.queueLibraryItem)return;
  const rows=items.map(playlistResolve).filter(Boolean);if(!rows.length)return;
  busy=true;draw();let added=0,already=0,failed=0;msg.textContent="Adding playlist to the existing queue…";
  try{for(const row of rows){if(closed)break;try{const result=await nativeBridge.queueLibraryItem(row.id);if(result?.state==="added")added++;else if(result?.state==="already")already++;else failed++;}catch(_){failed++;}if(!closed)msg.textContent="Added "+added+" · Already queued "+already+" · Failed "+failed;}}
  finally{busy=false;if(!closed){msg.textContent="Added "+added+" · Already queued "+already+" · Failed "+failed+" · Unavailable "+(items.length-rows.length)+". Existing queue items were retained.";draw();}}
 });
 select.onchange=()=>{if(dirty&&!confirm("Discard unsaved playlist changes?")){select.value=selected;return;}load(select.value);if(addRow)appendRows(wholeSeries?seriesRows(addRow).slice().sort((a,b)=>a.season-b.season||a.episode-b.episode):[addRow]);};
 name.oninput=()=>{dirty=true;};search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{searchLimit=60;drawMatches();},150);};
 const close=cinemaButton("Close","Close",()=>{if(!busy&&(!dirty||confirm("Discard unsaved playlist changes?")))dlg.close();});
 dlg.addEventListener("cancel",e=>{if(busy||dirty&&!confirm("Discard unsaved playlist changes?"))e.preventDefault();});
 tools.append(select,name);actions.append(save,del,queue,close);
 dlg.append(heading,create("p","helper","Saved playlists are independent of Favourites, Watchlist and the current queue. Add movies or episodes, reorder them, and append available items to the player queue. Existing queue duplicates are skipped."),tools,count,list,more,search,matches,moreMatches,msg,actions);document.body.append(dlg);dlg.addEventListener("close",()=>{closed=true;clearTimeout(timer);dlg.remove();},{once:true});reload();load("");moreMatches.hidden=true;if(addRow&&!loadError)appendRows(wholeSeries?seriesRows(addRow).slice().sort((a,b)=>a.season-b.season||a.episode-b.episode):[addRow]);dlg.showModal();
}

const watchLaterKey=(window.DKProfile?.key("dk-kinehall.library.watch-later.v1")||"dk-kinehall.library.watch-later.v1");
function readWatchLater(){
 const raw=localStorage.getItem(watchLaterKey);if(raw===null)return [];
 const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.some(x=>!x||!["movie","series","episode"].includes(x.type)||typeof x.id!=="string"||typeof x.title!=="string"||!Number.isFinite(x.added)))throw Error("Invalid Watchlist storage");return rows;
}
function watchLaterType(row,series){return row.kind==="movie"?"movie":series?"series":"episode";}
function watchLaterTitle(row,series){return row.kind==="movie"?String(row.title||row.filename)+(row.year?" ("+row.year+")":""):series?displaySeriesName(row)+(cinemaYear(row)?" ("+cinemaYear(row)+")":""):[displaySeriesName(row),formatCode(row),row.episodeTitle||row.filename].filter(Boolean).join(" · ");}
function watchLaterMatches(entry,row,series){
 const type=watchLaterType(row,series);if(entry.type!==type)return false;
 if(type==="movie")return preferredId(entry.id)===preferredId(row.id);
 if(type==="series"){const original=catalogueItem(entry.id);return entry.id===row.id||entry.series===seriesIdentity(row)||(original?.kind==="tv"&&seriesIdentity(original)===seriesIdentity(row));}
 return entry.id===row.id;
}
function watchLaterHas(row,series){try{return readWatchLater().some(e=>watchLaterMatches(e,row,series));}catch(_){return false;}}
function writeWatchLater(rows){try{localStorage.setItem(watchLaterKey,JSON.stringify(rows));return true;}catch(_){return false;}}
function toggleWatchLater(row,series){
 try{const entries=readWatchLater(),found=entries.some(e=>watchLaterMatches(e,row,series));
 return writeWatchLater(found?entries.filter(e=>!watchLaterMatches(e,row,series)):[{type:watchLaterType(row,series),id:row.id,series:series?seriesIdentity(row):"",title:watchLaterTitle(row,series),added:Date.now()},...entries]);}catch(_){return false;}
}
function watchLaterButton(row,series){
 const btn=cinemaButton("Add to Watchlist","Add to Watchlist",()=>{if(toggleWatchLater(row,series)){paint();msg.textContent="Watchlist updated.";}else msg.textContent="Could not save Watchlist.";});
 const msg=create("span","helper");msg.setAttribute("role","status");const wrap=create("div");wrap.append(btn,msg);
 function paint(){const saved=watchLaterHas(row,series);btn.textContent=saved?"Remove from Watchlist":"Add to Watchlist";btn.setAttribute("aria-pressed",String(saved));}paint();return wrap;
}
function openWatchLater(){
 const dlg=create("dialog","dk-library-filter-dialog"),heading=create("h2",null,"Watchlist"),controls=create("div","dk-library-filter-form"),scope=create("select","select"),search=create("input","select"),sort=create("select","select"),list=create("div","dk-library-history-list"),msg=create("p","helper"),footer=create("p","helper");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 scope.append(opt("","All titles"),opt("movie","Movies"),opt("series","TV series"),opt("episode","Episodes"));scope.setAttribute("aria-label","Watchlist media type");search.type="search";search.placeholder="Search Watchlist";search.setAttribute("aria-label","Search Watchlist");sort.append(opt("recent","Recently added"),opt("title","Title A–Z"),opt("old","Oldest added"));sort.setAttribute("aria-label","Watchlist sort");
 let limit=100;const more=cinemaButton("Show more","Show more",()=>{limit+=100;draw();});
 function draw(){
  let entries;try{entries=readWatchLater();}catch(_){list.replaceChildren();msg.textContent="Watchlist storage could not be read. Saved data has not been overwritten.";footer.textContent="";more.hidden=true;return;}
  msg.textContent="";const eligible=r=>r&&!r.userHidden&&!r.scopeExcluded&&!r.resetArchived&&cinemaEligible(r),available=r=>eligible(r)&&!r.missing&&!r.unavailable;
  const seriesMap=new Map();if(entries.some(e=>e.type==="series"))for(const r of catalogueKind("tv")){if(!eligible(r))continue;const key=seriesIdentity(r),old=seriesMap.get(key);if(!old||!available(old)&&available(r))seriesMap.set(key,r);}
  function resolve(e){
   if(e.type==="movie"){const r=catalogueItem(preferredId(e.id))||catalogueItem(e.id);return eligible(r)&&r.kind==="movie"?r:null;}
   if(e.type==="episode"){const r=catalogueItem(e.id);return eligible(r)&&r.kind==="tv"?r:null;}
   const original=catalogueItem(e.id),key=original?.kind==="tv"?seriesIdentity(original):e.series;return seriesMap.get(key)||seriesMap.get(e.series)||null;
  }
  const q=seriesKey(search.value),rows=entries.map(e=>{const row=resolve(e);return {e,row,title:row?watchLaterTitle(row,e.type==="series"):e.title};}).filter(x=>(!scope.value||x.e.type===scope.value)&&(!q||seriesKey(x.title).includes(q)));
  rows.sort((a,b)=>sort.value==="title"?nameSort(a.title,b.title):sort.value==="old"?a.e.added-b.e.added:b.e.added-a.e.added);list.replaceChildren();
  for(const {e,row,title} of rows.slice(0,limit)){
   const box=create("div","dk-library-history-row"),copy=create("div"),label=e.type==="series"?"TV series":e.type==="episode"?"Episode":"Movie";
   copy.append(create("strong",null,title),create("p","helper",label+" · "+(!available(row)?"Currently unavailable":e.type==="series"?"In your library":row.completed?"Marked watched":currentProgress(row)>2?"In progress":"Not completed")));box.append(copy);
   if(row){box.append(cinemaButton("Details","Details",()=>{dlg.close();void showMovieDetails(row,e.type==="series");}));
    if(e.type!=="series"){const play=cinemaButton(row.completed?"Play again":currentProgress(row)>2?"Resume":"Play",row.completed?"Play again":currentProgress(row)>2?"Resume":"Play",()=>{dlg.close();void openVideo(catalogueItem(row.id)||row);});play.disabled=!available(row);box.append(play);}
   }
   const remove=cinemaButton("Remove","Remove",()=>{try{const latest=readWatchLater();if(!writeWatchLater(latest.filter(x=>!(x.type===e.type&&x.id===e.id&&x.added===e.added))))throw Error();draw();}catch(_){msg.textContent="Could not remove this title.";}});remove.setAttribute("aria-label","Remove "+title+" from Watchlist");box.append(remove);list.append(box);
  }
  footer.textContent=rows.length?"Showing "+Math.min(limit,rows.length)+" of "+rows.length+" matching titles · "+entries.length+" saved.":"No matching titles. Add movies or TV shows from their card menu or details.";more.hidden=rows.length<=limit;
 }
 scope.onchange=sort.onchange=search.oninput=()=>{limit=100;draw();};controls.append(scope,search,sort);dlg.append(heading,create("p","helper","Save local movies, series and episodes for later. Favourites and playback history are separate; watched titles stay here until removed."),controls,msg,list,footer,more,cinemaButton("Close","Close",()=>dlg.close()));document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});draw();dlg.showModal();
}

function openLibraryHistory(){
 const dlg=create("dialog","dk-library-filter-dialog dk-library-history-dialog"),heading=create("h2",null,"Viewing history"),stats=create("p","helper"),scope=create("select","select"),search=create("input","select"),stateFilter=create("select","select"),list=create("div","dk-library-history-list"),footer=create("p","helper");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 scope.append(opt("","All media"),opt("movie","Movies"),opt("tv","Episodes"));scope.setAttribute("aria-label","History media type");stateFilter.append(opt("","All viewing states"),opt("watched","Marked watched"),opt("progress","In progress"),opt("unwatched","Not completed"));stateFilter.setAttribute("aria-label","Viewing state");search.type="search";search.placeholder="Search viewing history";search.setAttribute("aria-label","Search history");
 const unique=new Map();for(const r of all){if(r.userHidden||r.scopeExcluded||r.resetArchived||!Number.isFinite(Number(r.lastPlayed))||Number(r.lastPlayed)<=0)continue;const id=r.kind==="movie"?preferredId(r.id):r.id;const old=unique.get(id);if(!old||Number(old.lastPlayed)<Number(r.lastPlayed))unique.set(id,r);}
 const recent=[...unique.values()].sort((a,b)=>Number(b.lastPlayed)-Number(a.lastPlayed));
 const fmt=n=>new Date(Number(n)).toLocaleString();
 const title=r=>r.kind==="tv"?[displaySeriesName(r),Number.isInteger(Number(r.season))&&Number.isInteger(Number(r.episode))?"S"+String(r.season).padStart(2,"0")+"E"+String(r.episode).padStart(2,"0"):"",r.episodeTitle].filter(Boolean).join(" · "):r.title+(r.year?" ("+r.year+")":"");
 stats.textContent=recent.length.toLocaleString()+" titles with recorded last-played dates · "+recent.filter(r=>r.completed).length.toLocaleString()+" marked watched. This is a last-played history, not total watch-time tracking.";
 function draw(){const q=seriesKey(search.value),rows=recent.filter(r=>(!scope.value||r.kind===scope.value)&&(!stateFilter.value||historyBucket(r)===stateFilter.value)&&(!q||seriesKey(title(r)).includes(q)));list.replaceChildren();
  for(const row of rows.slice(0,100)){const box=create("div","dk-library-history-row"),copy=create("div"),h=create("strong",null,title(row)),meta=create("p","helper",fmt(row.lastPlayed)+" · "+(row.completed?"Marked watched":currentProgress(row)>2?"Saved position "+Math.floor(currentProgress(row)/60)+" min":"No saved position"));copy.append(h,meta);const latest=()=>catalogueItem(row.id)||row,open=cinemaButton("Details","Details",()=>{dlg.close();void showMovieDetails(latest(),false);}),play=cinemaButton(row.completed?"Play again":currentProgress(row)>2?"Resume":"Play",row.completed?"Play again":currentProgress(row)>2?"Resume":"Play",()=>{dlg.close();void openVideo(latest());});play.disabled=!!(row.missing||row.unavailable);box.append(copy,open,play);list.append(box);}footer.textContent=rows.length?"Showing "+Math.min(100,rows.length)+" of "+rows.length+" matching records.":"No matching viewing history.";}
 scope.onchange=stateFilter.onchange=search.oninput=draw;const controls=create("div","dk-library-filter-form");controls.append(scope,stateFilter,search);dlg.append(heading,stats,controls,list,footer,cinemaButton("Close","Close",()=>dlg.close()));document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});draw();dlg.showModal();
}
function setupCollectionTools(){
 if(!window.DKCollections||collectionTools)return;
 const bar=create("div","dk-collection-tools");bar.id="collectionTools";
 const select=create("select","select"),value=create("select","select"),search=create("input","select");
 search.type="search";
 const label=create("label","dk-watchlist-filter"),check=create("input");check.type="checkbox";
 const checkText=create("span");label.append(check,checkText);
 const clear=create("button","btn");clear.type="button";
 const smart=create("select","select"),saveSmart=create("button","btn","Save filter"),deleteSmart=create("button","btn","Delete saved filter");smart.setAttribute("aria-label","Saved smart movie filters");saveSmart.type=deleteSmart.type="button";bar.append(search,select,value,label,clear,smart,saveSmart,deleteSmart);
 $("collectionTitle").closest(".section-heading").after(bar);
 const apply=()=>{visibleCount=72;void render();};
 select.addEventListener("change",()=>{collectionFilter.kind=select.value;collectionFilter.value="";apply();});
 value.addEventListener("change",()=>{collectionFilter.value=value.value;apply();});
 search.addEventListener("change",()=>{collectionFilter.query=search.value;apply();});
 search.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();search.blur();}});
 check.addEventListener("change",()=>{collectionFilter.saved=check.checked;apply();});
 clear.addEventListener("click",()=>{collectionFilter={kind:"",value:"",query:"",saved:false};apply();});
 const reloadSmart=selected=>{smart.replaceChildren(create("option",null,"Saved smart filters"));smart.firstChild.value="";for(const item of window.DKCollections.smartFilters()){const option=create("option",null,item.name);option.value=item.name;smart.append(option);}smart.value=selected||"";deleteSmart.disabled=!smart.value;};
 smart.addEventListener("change",()=>{deleteSmart.disabled=!smart.value;const f=window.DKCollections.smartFilters().find(x=>x.name===smart.value);if(f){collectionFilter={kind:f.kind,value:f.value,query:f.query,saved:f.saved};apply();}});
 saveSmart.addEventListener("click",()=>{const name=prompt("Name this saved movie filter:",smart.value||"");if(!name?.trim())return;const existing=window.DKCollections.smartFilters().find(x=>x.name.toLowerCase()===name.trim().toLowerCase());if(existing&&!confirm("Replace saved filter "+existing.name+"?"))return;if(window.DKCollections.saveSmartFilter(name,collectionFilter))reloadSmart(name.trim().slice(0,60));});
 deleteSmart.addEventListener("click",()=>{if(smart.value&&confirm("Delete saved filter "+smart.value+"?")&&window.DKCollections.deleteSmartFilter(smart.value))reloadSmart("");});reloadSmart("");
 collectionTools={bar,select,value,search,check,checkText,clear,smart,saveSmart,deleteSmart};
}
function syncCollectionTools(rows,tv){
 if(!collectionTools)return;
 const {bar,select,value,search,check,checkText,clear,smart,saveSmart,deleteSmart}=collectionTools;
 smart.hidden=saveSmart.hidden=deleteSmart.hidden=tv;
 const facets=tv?[["","All categories","Все категории"]]:[["","All categories","Все категории"],["genre","Genre","Жанр"],["decade","Decade","Десятилетие"],["actor","Actor","Актёр"],["director","Director","Режиссёр"],["collection","Collections","Коллекции"],["edition","Edition","Версия фильма"],["versions","Movie versions","Версии фильмов"],["year","Release year","Release year"],["studio","Studio","Studio"],["country","Country","Country"],["certificate","Age rating","Age rating"],["personalRating","Your rating","Your rating"]];
 if(!facets.some(x=>x[0]===collectionFilter.kind)){collectionFilter.kind="";collectionFilter.value="";}
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 select.replaceChildren(...facets.map(([v,en,ru])=>opt(v,say(en,ru))));
 select.value=collectionFilter.kind;select.hidden=tv;
 const editionLabels={director:["Director's cut","Режиссёрская версия"],extended:["Extended edition","Расширенная версия"],theatrical:["Theatrical cut","Прокатная версия"],unrated:["Unrated cut","Версия без рейтинга"]};
 let opts=collectionFilter.kind?window.DKCollections.options(rows,collectionFilter.kind):[];
 if(collectionFilter.kind==="versions"){const counts=new Map();for(const row of rows){const id=window.DKCollections.movieIdentity(row);if(id)counts.set(id,(counts.get(id)||0)+1);}opts=opts.filter(x=>(counts.get(x)||0)>1);}
 if(collectionFilter.value&&!opts.includes(collectionFilter.value))opts.unshift(collectionFilter.value);
 value.replaceChildren(opt("",say("All","Все")),...opts.map(v=>opt(v,collectionFilter.kind==="edition"?editionName(v):collectionFilter.kind==="decade"?say(v+"s",v+"-е"):v)));
 value.hidden=!collectionFilter.kind||tv;value.value=collectionFilter.value;
 search.placeholder=say("Search library (Enter)","Поиск в медиатеке (Ввод)");
 search.setAttribute("aria-label",search.placeholder);
 if(document.activeElement!==search)search.value=collectionFilter.query;
 select.setAttribute("aria-label",say("Collection category","Категория коллекции"));
 value.setAttribute("aria-label",say("Collection filter","Фильтр коллекции"));
 check.checked=collectionFilter.saved;checkText.textContent=say("Favourites","Список просмотра");
 clear.textContent=say("Clear Filters","Сбросить фильтры");
}
let viewerPublishTimer=null,viewerPublishing=false,viewerPublishDirty=false;
function publishViewerCatalog(){
 if(!nativeBridge?.publishViewerCatalog)return;viewerPublishDirty=true;
 if(viewerPublishTimer||viewerPublishing)return;
 viewerPublishTimer=setTimeout(async()=>{
  viewerPublishTimer=null;viewerPublishing=true;viewerPublishDirty=false;
  try{const snapshot=all,rows=[];for(let i=0;i<snapshot.length;i++){const r=snapshot[i];if(r.source==="native"&&!r.missing&&!r.unavailable&&!store.excludedDiscovery?.(r))rows.push({id:r.id,nativePath:r.nativePath,kind:r.kind,title:r.title,series:r.series,episodeTitle:r.episodeTitle,year:r.year,season:r.season,episode:r.episode,genres:cinemaGenres(r),description:r.movieDetails?.description||r.episodeDescription||r.episodeDetails?.description||"",keywords:r.movieDetails?.keywords||r.episodeDetails?.keywords||[]});if(i&&i%1024===0)await uiYield();}await nativeBridge.publishViewerCatalog(rows);}catch(_){}finally{viewerPublishing=false;if(viewerPublishDirty)publishViewerCatalog();}
 },10000);
}

/* Virtual vertical grids: mount only viewport rows plus overscan. The
 * spacer rows preserve scroll extent without retaining offscreen cards. */
const virtualGridDisposers=new Set();
function virtualRowWindow(total,columns,pitch,offset,height,overscan=5){
 if(total<=0)return {start:0,end:0,before:0,after:0};
 const rows=Math.ceil(total/columns),first=Math.max(0,Math.min(rows-1,Math.floor(offset/pitch)-overscan)),last=Math.max(first+1,Math.min(rows,Math.ceil((offset+height)/pitch)+overscan));
 return {start:first*columns,end:Math.min(total,last*columns),before:first,after:rows-last};
}
function discardVirtualCard(card){
 for(const box of card.querySelectorAll(".library-poster")){cardArtworkObserver?.unobserve(box);delete box.dkPendingArtwork;delete box.dkArtworkTask;}
 for(const image of card.querySelectorAll("img"))posterUrls.release(image);
}
// Preserve overlapping nodes, decoded posters and focus while the row
// window advances. Do not detach and reinsert every retained card.
function reconcilePosterNodes(list,nodes){
 const keep=new Set(nodes);
 for(const child of [...list.children])if(!keep.has(child))child.remove();
 let cursor=list.firstElementChild;
 for(const node of nodes){
  if(node===cursor)cursor=cursor.nextElementSibling;
  else list.insertBefore(node,cursor||null);
 }
}
function primeMountedPosters(nodes,nearViewport){
 if(!nearViewport)return;
 for(const node of nodes){
  const box=node.querySelector?.(".library-poster"),task=box?.dkPendingArtwork;
  if(!task||!validArtworkTask(task))continue;
  cardArtworkObserver?.unobserve(box);delete box.dkPendingArtwork;
  enqueueCachedArtwork(task);
 }
}
function virtualGrid(list,items,makeCard,artworkKey=null){
 if(!items.length){list.replaceChildren();return;}
 const epoch=renderEpoch,mounted=new Map();let frame=0,disposed=false,columns=1,pitch=0,width=0,first=-1,last=-1,resize=null,previousOffset=null,prefetchSignature="",direction=1;
 const prefetchOwner={};
 const spacer=()=>{const el=create("div","dk-virtual-grid-spacer");el.style.gridColumn="1 / -1";el.style.pointerEvents="none";el.setAttribute("aria-hidden","true");return el;};
 const top=spacer(),bottom=spacer();
 const gap=()=>parseFloat(getComputedStyle(list).rowGap)||0;
 function mount(start,end,before,after){
  const old=mounted;for(const [i,card] of old)if(i<start||i>=end){card.remove();discardVirtualCard(card);old.delete(i);}
  const nodes=[];if(before>0){top.style.height=Math.max(0,before*pitch-gap())+"px";nodes.push(top);}
  for(let i=start;i<end;i++){let card=old.get(i);if(!card){card=makeCard(items[i]);old.set(i,card);}nodes.push(card);}
  if(after>0){bottom.style.height=Math.max(0,after*pitch-gap())+"px";nodes.push(bottom);}
  reconcilePosterNodes(list,nodes);first=start;last=end;cleanImageUrls();
  const rect=list.getBoundingClientRect();
  primeMountedPosters(nodes,rect.top<window.innerHeight+2800&&rect.bottom>-2800);
 }
 function refresh(){
  frame=0;if(disposed||epoch!==renderEpoch||!list.isConnected||!list.getClientRects().length||!list.clientWidth)return;
  if(width!==list.clientWidth||!pitch){
   width=list.clientWidth;mount(0,Math.min(items.length,24),0,0);
   const tracks=getComputedStyle(list).gridTemplateColumns.trim().split(/\s+/).filter(v=>/^\d+(?:\.\d+)?px$/.test(v));
   columns=Math.max(1,tracks.length);pitch=Math.max(1,...Array.from(mounted.values(),c=>c.offsetHeight))+gap();
   first=last=-1;
  }
  const rect=list.getBoundingClientRect(),scale=rect.width/Math.max(1,list.offsetWidth)||1;
  const offset=Math.max(0,-rect.top/scale),height=Math.max(1,Math.min(window.innerHeight,window.innerHeight-rect.top)/scale);
  const w=virtualRowWindow(items.length,columns,pitch,offset,height);
  if(w.start!==first||w.end!==last)mount(w.start,w.end,w.before,w.after);
  if(previousOffset!==null&&Math.abs(offset-previousOffset)>2)direction=offset>previousOffset?1:-1;
  previousOffset=offset;
  if(artworkKey&&rect.top<window.innerHeight+1200&&rect.bottom>-1200){
   const signature=w.start+":"+w.end+":"+columns+":"+direction;
   if(signature!==prefetchSignature){prefetchSignature=signature;updatePosterPrefetch(prefetchOwner,posterLookahead(items.length,w.start,w.end,columns,direction).map(i=>artworkKey(items[i])));}
  }else{prefetchSignature="";posterPrefetch.delete(prefetchOwner);}
  const actual=Math.max(1,...Array.from(mounted.values(),c=>c.offsetHeight))+gap();
  if(actual>pitch+1){pitch=actual;if(w.before)top.style.height=Math.max(0,w.before*pitch-gap())+"px";if(w.after)bottom.style.height=Math.max(0,w.after*pitch-gap())+"px";}
 }
 function schedule(){if(!disposed&&!frame)frame=requestAnimationFrame(refresh);}
 function dispose(){disposed=true;if(frame)cancelAnimationFrame(frame);window.removeEventListener("scroll",schedule,true);window.removeEventListener("resize",schedule);resize?.disconnect();posterPrefetch.delete(prefetchOwner);mounted.clear();virtualGridDisposers.delete(dispose);}
 virtualGridDisposers.add(dispose);window.addEventListener("scroll",schedule,true);window.addEventListener("resize",schedule);
 if(typeof ResizeObserver==="function"){resize=new ResizeObserver(schedule);resize.observe(list);}
 refresh();schedule();
}


function newPerformanceCounters(){return {longTasks:0,longTaskMs:0,worstTaskMs:0,maintenanceTasks:0,maintenanceTaskMs:0,renders:0,lastRenderMs:0,maxRenderMs:0};}
function recordLongTask(c,duration,active){if(!Number.isFinite(duration)||duration<50)return;c.longTasks++;c.longTaskMs+=duration;c.worstTaskMs=Math.max(c.worstTaskMs,duration);if(active){c.maintenanceTasks++;c.maintenanceTaskMs+=duration;}}
const libraryPerformance=newPerformanceCounters();
let longTaskObserver=null,performanceStarted=performance.now();
try{if(typeof PerformanceObserver==="function"&&PerformanceObserver.supportedEntryTypes?.includes("longtask")){longTaskObserver=new PerformanceObserver(list=>{if(document.hidden)return;for(const entry of list.getEntries())recordLongTask(libraryPerformance,entry.duration,scanning||maintaining);});longTaskObserver.observe({entryTypes:["longtask"]});}}catch(_){longTaskObserver=null;}
function performanceChecks(){
 const db=store.workerStatus?.()||{state:"unavailable",pending:0};
 const provider={state:providerWorkerState,pending:providerPendingCount()};
 const workerCheck=(id,w)=>({id,status:w.state==="active"?"information":["local-fallback","failed","unavailable"].includes(w.state)?"attention":"notTested",value:w.state+" · "+w.pending+" pending"});
 const p=libraryPerformance,round=x=>Math.round(x);
 return [
  workerCheck("catalogueWorker",db),workerCheck("providerWorker",provider),
  {id:"uiLongTasks",status:longTaskObserver?"information":"notTested",value:longTaskObserver?"Observed "+round((performance.now()-performanceStarted)/1000)+" s · "+p.longTasks+" tasks ≥50 ms · worst "+round(p.worstTaskMs)+" ms · "+p.maintenanceTasks+" during scan/maintenance":null},
  {id:"libraryRenderTime",status:p.renders?"information":"notTested",value:p.renders?p.renders+" renders · last "+round(p.lastRenderMs)+" ms · max "+round(p.maxRenderMs)+" ms (wall time, includes async reads)":null},
  {id:"libraryWorkingSet",status:"information",value:all.length.toLocaleString("en-US")+" records · "+document.querySelectorAll(".library-card").length+" mounted cards · "+(memoryArtworkBytes/1048576).toFixed(1)+" MiB cached artwork · "+artworkBusy+" network lookups · "+cachedArtworkQueue.length+" queued cached posters · "+posterUrls.count()+" poster image references · "+posterPrefetch.size+" prefetch windows · "+thumbnailCount+" compact posters · thumbnail worker "+thumbnailState+" · "+posterDecodeStats.loaded+" image loads · "+posterDecodeStats.failed+" decode errors · "+posterDecodeStats.retries+" retries"},
  {id:"libraryActivity",status:"information",value:scanning?"Scanning":maintaining?"Maintenance":"Idle"}
 ];
}

async function render(){const start=performance.now();try{return await renderCatalogue();}finally{cleanImageUrls();const duration=performance.now()-start;libraryPerformance.renders++;libraryPerformance.lastRenderMs=duration;libraryPerformance.maxRenderMs=Math.max(libraryPerformance.maxRenderMs,duration);}}
async function renderCatalogue(){
  const epoch=++renderEpoch;
  for(const dispose of [...virtualGridDisposers])dispose();
  recordNavigation();
  if(bottomObserver)bottomObserver.disconnect();
  cardArtworkObserver?.disconnect();cardArtworkObserver=null;
  imageQueue.length=0;cachedArtworkQueue.length=0;cachedDetailsQueue.clear();posterPrefetch.clear();
  historyRevision++;
  await loadCatalogue();
  if(epoch!==renderEpoch)return;
  const tv=mode==="tv";
  if(cinema){syncCinema();if(["dk-start-active","dk-live-active","dk-dvr-active","dk-studio-active"].some(c=>cinema.main.classList.contains(c)))return;if(homePage){if(homePage==="collections")renderCollections();else await renderHome(epoch);if(epoch===renderEpoch)pumpArtwork();return;}}
  $("tabMovies").setAttribute("aria-selected",String(!tv));
  $("tabTV").setAttribute("aria-selected",String(tv));
  window.DKLiveTV?.syncTabs();
  const eligible=x=>!(nativeBridge&&/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(x.filename));
  const unfiltered=catalogueKind(mode).filter(eligible);
  syncCollectionTools(unfiltered,tv);
  const scoped=tv&&selectedSeries?catalogueSeries(selectedSeries).filter(eligible):unfiltered;
  const f={...collectionFilter};
  const baseActive=window.DKCollections&&(f.kind&&f.value||f.query||f.saved)?window.DKCollections.filter(scoped,f.kind,f.value,f.query,f.saved):scoped;
  let activeBase=nativeBridge&&watchedFilter?baseActive.filter(row=>historyBucket(row)===watchedFilter):baseActive;
  if(cinema&&tv&&!selectedSeries&&tvSmartActive()){const groups=tvSmartGroup(unfiltered),keys=new Set([...groups.values()].filter(g=>tvSmartMatches(g,tvSmartFilter)).map(g=>g.key));activeBase=activeBase.filter(r=>keys.has(seriesIdentity(r)));}
  const active=cinema?await filterCinema(activeBase,epoch):activeBase;
  if(!active||epoch!==renderEpoch)return;
  $("watchedFilter").hidden=!nativeBridge;
  $("watchedFilter").value=watchedFilter;
  const visibleIds=new Set(unfiltered.map(row=>row.id));
  const resumeCandidates=orderedContinueRows().filter(row=>visibleIds.has(row.id));
  const resume=nativeBridge?resumeCandidates:resumeCandidates.slice(0,30);
  const continueList=$("continueWatching");
  const previousFirst=continueList.firstElementChild?.dataset.libraryId;
  continueList.replaceChildren(...resume.map(row=>createCard(row,{resume:true})));
  revealNewestContinue(continueList,previousFirst);
  const list=$("libraryCollection");
  const detail=$("seriesDetail");
  detail.hidden=!selectedSeries||!tv;
  if(detail.hidden)clearBackdrop(detail);
  list.classList.toggle("dk-cinema-episodes",!!(tv&&selectedSeries));
  let cards=[];
  if(tv&&selectedSeries){
    const rows=active;
    const seasonRows=scoped;
    const seasons=[...new Set(seasonRows.map(x=>x.season))].sort((a,b)=>a-b);
    if(!seasons.includes(selectedSeason))
      selectedSeason=seasons.length?seasons[0]:null;
    const selected=$("seasonSelect");
    selected.replaceChildren(...seasons.map(n=>{
      const opt=create("option",null,
        say("Season "+n,"Сезон "+n));
      opt.value=String(n);
      opt.selected=n===selectedSeason;
      return opt;
    }));
    $("seriesTitle").textContent=scoped.length?displaySeriesName(scoped[0]):selectedSeries;
    $("tvMetadataActions").hidden=!nativeBridge;
    $("seriesBackground").textContent=say("Series Background","Фон сериала");
    void displayHierarchy();
    $("seasonWatchedCount").hidden=!nativeBridge;
    $("markSeasonWatched").hidden=!nativeBridge;$("markSeasonUnwatched").hidden=!nativeBridge;
    refreshSeasonWatched();
    cards=rows.filter(row=>row.season===selectedSeason)
      .sort((a,b)=>a.episode-b.episode||nameSort(a.filename,b.filename));
    $("collectionTitle").textContent=
      say("Episodes","Серии");
  }else if(tv){
    const series=new Map();
    for(const row of active){
      const key=seriesIdentity(row);
      if(!series.has(key))series.set(key,row);
      else if(!series.get(key).missing&&!row.missing)continue;
      else if(series.get(key).missing&&!row.missing)series.set(key,row);
    }
    cards=cinema?sortCinema([...series.values()]):[...series.values()].sort((a,b)=>nameSort(a.series,b.series));
    $("collectionTitle").textContent=
      cinema?say("Your TV Shows","Ваши сериалы"):say("Your Entire TV Collection","Вся коллекция сериалов");
  }else{
    cards=cinema&&homeFilters.sort!=="title"?sortCinema(active):active.sort((a,b)=>collectionFilter.kind==="collection"?(Number(a.year)||9999)-(Number(b.year)||9999)||nameSort(a.title,b.title):nameSort(a.title,b.title));
    $("collectionTitle").textContent=
      cinema?say("Your Movies","Ваши фильмы"):say("Your Entire Movie Collection","Вся коллекция фильмов");
  }
  if(collectionFilter.saved)$("collectionTitle").textContent=say("Favourites","Список просмотра");
  $("collectionCount").textContent=say(cards.length+" "+(cards.length===1?"title":"titles"),cards.length+" наименований");
  $("emptyLibrary").hidden=unfiltered.length>0;
  if(nativeBridge){
    $("addLibraryFolder").hidden=false;
    $("addFirstFolder").hidden=false;
    $("addLibraryFolder").textContent=say("Add Folder","Добавить папку");
    const empty=$("emptyLibrary");
    const heading=empty?.querySelector("h3");
    const info=empty?.querySelector("p");
    if(heading)heading.textContent=say("No movies or TV shows discovered yet",
      "Фильмы и сериалы пока не найдены");
    if(info)info.textContent=say(
      "Assign Movies and TV Shows folders. Automatic scanning checks those folders unless disabled.",
      "Выберите папки фильмов и сериалов, затем запустите проверку. Поиск выполняется только в выбранных папках.");
  }
  virtualGrid(list,cards,row=>createCard(row,{series:tv&&!selectedSeries}),row=>artId(row,tv&&!selectedSeries));
  const more=$("loadMoreLibrary");more.hidden=true;more.onclick=null;
  $("folderSummary").textContent=nativeBridge?
    scanFolderSummary():
    folders.length?
      say("Saved local folders: ","Сохранённые локальные папки: ")+
        folders.map(folder=>folder.name).join(" · "):
      say("No media folders selected. Local video files are never copied into the library.",
        "Папки не выбраны. Видеофайлы не копируются в медиатеку.");
  if(!scanning&&!maintaining)status(
    nativeBridge?"Library loaded from local cache.":
      folders.length?"Library loaded from local cache.":"Add a local folder to begin.",
    nativeBridge||folders.length?
      "Медиатека загружена из локального хранилища.":
      "Добавьте локальную папку.");
  pumpArtwork();
}
// Scan reports live independently of temporary Home notifications.
const scanHistoryKey="dk-kinehall.library.scan-history.v1";
let scanReports=(()=>{try{const saved=JSON.parse(localStorage.getItem(scanHistoryKey)||"[]");return Array.isArray(saved)?saved.filter(r=>r&&typeof r.id==="string"&&Array.isArray(r.errors)).slice(0,25):[];}catch(_){return [];}})();
function persistScanReports(){
 try{localStorage.setItem(scanHistoryKey,JSON.stringify(scanReports));return true;}
 catch(_){return false;}
}
function saveScanReport(report){
 const issues=Array.isArray(report.errors)?report.errors:[],kept=[];
 let bytes=0;for(const issue of issues){const row={path:String(issue.path||""),operation:String(issue.operation||""),code:String(issue.code||"UNKNOWN")};const cost=JSON.stringify(row).length*2;if(bytes+cost>1400000)break;bytes+=cost;kept.push(row);}
 const record={...report,id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2),time:Date.now(),errors:kept,issueCount:issues.length};
 scanReports.unshift(record);scanReports=scanReports.slice(0,25);
 while(scanReports.length>1&&JSON.stringify(scanReports).length>1800000)scanReports.pop();
 if(!persistScanReports())record.storageWarning=true;
 return record;
}
function scanReportSummary(r){
 return (r.cancelled?"Scan stopped. ":r.failed?"Scan failed. ":r.partial?"Scan finished with errors. ":"Scan complete. ")+
  (r.found||0)+" videos found. "+(r.added||0)+" added, "+(r.updated||0)+" updated, "+(r.missing||0)+" unavailable. "+(r.merged||0)+" duplicate records merged. "+(r.issueCount||0)+" issues.";
}
function scanIssueLabel(issue){
 return (issue.operation==="open-directory"?"Open folder":issue.operation==="read-directory"?"Read folder":"Inspect video")+": "+issue.path+" ("+(issue.code==="UNVERIFIED_VIDEO"?"Video format could not be verified":issue.code)+")";
}
function openScanHistory(latest=false){
 const dlg=create("dialog","dk-collection-dialog dk-library-management dk-scan-history"),header=create("h2",null,"Scan History"),nav=create("div","dk-scan-history-nav"),body=create("div","dk-library-management-body"),feedback=create("p","helper"),selector=create("select","dk-scan-history-select");
 const b=(label,fn)=>{const x=create("button","btn",label);x.type="button";x.onclick=fn;return x;};
 let selected=scanReports[0]?.id||"",busy=false;
 function options(){selector.replaceChildren();for(const r of scanReports){const o=create("option",null,new Date(r.time).toLocaleString()+" · "+(r.scope==="movie"?"Movies":r.scope==="tv"?"TV Shows":r.scope==="retry"?"Failed file retry":"Library")+" · "+(r.issueCount||0)+" issues");o.value=r.id;selector.append(o);}if(!scanReports.some(r=>r.id===selected))selected=scanReports[0]?.id||"";selector.value=selected;}
 async function inspect(action,issues){
  if(busy||scanning||maintaining)return;
  if(!nativeBridge?.scanIssueAction){feedback.textContent="Native file tools are unavailable.";return;}
  busy=true;maintaining=true;syncScanButton();body.inert=true;nav.inert=true;
  try{
   const files=[...new Set(issues.map(i=>i.path).filter(Boolean))],allResults=[],errors=[],items=[];
   feedback.textContent="Checking "+files.length+" selected file(s)…";
   for(let i=0;i<files.length;i+=100){const result=await nativeBridge.scanIssueAction(action,files.slice(i,i+100));allResults.push(...result.results);errors.push(...result.errors);items.push(...result.items);}
   if(action==="retry"){
    const counts=await store.ingestNative({items,complete:false,rejected:[]});
    const r=saveScanReport({...counts,scope:"retry",merged:0,partial:errors.length>0,cancelled:false,errors});
    selected=r.id;await render();options();draw();
    feedback.textContent=allResults.filter(x=>x.verified).length+" verified; "+errors.length+" still have issues. Original scan report retained.";
   }else feedback.textContent=allResults.map(x=>x.path+" — "+(x.verified?(action==="reveal"?"Opened folder":"Video verified"):x.code)).join("\n");
  }catch(e){feedback.textContent=String(e.message||e);}finally{busy=false;maintaining=false;body.inert=false;nav.inert=false;syncScanButton();}
 }
 function draw(){
  body.replaceChildren();const r=scanReports.find(x=>x.id===selected);
  if(!r){body.append(create("p","helper","No saved scans yet. Future scan results will be retained here."));return;}
  body.append(create("strong",null,scanReportSummary(r)));
  if(r.message)body.append(create("p","helper",r.message));
  if(r.storageWarning)body.append(create("p","helper","Report is available this session; persistent storage could not be written."));
  if(r.issueCount>r.errors.length)body.append(create("p","helper","Report exceeded storage limit; showing "+r.errors.length+" of "+r.issueCount+" issues."));
  const failed=r.errors.filter(i=>i.operation==="inspect-video"&&i.path);
  if(failed.length)body.append(b("Retry Failed Files",()=>void inspect("retry",failed)));
  for(const issue of r.errors){
   const row=create("div","dk-scan-history-issue"),label=b(scanIssueLabel(issue),()=>void inspect("reveal",[issue]));label.classList.add("dk-scan-history-path");row.append(label,b("Go to File",()=>void inspect("reveal",[issue])));
   if(issue.operation==="inspect-video")row.append(b("Inspect Video",()=>void inspect("inspect",[issue])),b("Retry",()=>void inspect("retry",[issue])));
   body.append(row);
  }
 }
 selector.onchange=()=>{selected=selector.value;feedback.textContent="";draw();};
 nav.append(selector,b("View Last Scan",()=>{selected=scanReports[0]?.id||"";options();draw();}),b("Clear History",()=>{if(!scanReports.length||!confirm("Clear saved scan reports? Media files and viewing history will not change."))return;scanReports=[];persistScanReports();selected="";options();draw();}));
 const close=b("Close",()=>dlg.close());dlg.append(header,nav,body,feedback,close);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});
 options();draw();dlg.showModal();
}
function showScanIssues(errors){
  let details=$("nativeScanIssues");
  if(!details){
    details=create("details","library-scan-issues");
    details.id="nativeScanIssues";
    const summary=create("summary",null,"");
    const list=create("ul");
    details.append(summary,list);
    $("libraryStatus").after(details);
  }
  const rows=Array.isArray(errors)?errors:[];
  lastScanIssueCount=rows.length;
  details.hidden=!scanDebug||rows.length===0;
  details.open=false;
  details.querySelector("summary").textContent=say("Scan issues ("+rows.length+")","Ошибки проверки ("+rows.length+")");
  const list=details.querySelector("ul");
  // Report all actual paths on demand, keeping the main collection clean.
  list.replaceChildren();
  details.ontoggle=()=>{
    if(!details.open||list.childNodes.length)return;
    const fragment=document.createDocumentFragment();
    for(const issue of rows){
      const operation=issue.operation==="open-directory"?say("Open folder","Открытие папки"):
        issue.operation==="read-directory"?say("Read folder","Чтение папки"):say("Inspect video","Проверка видео");
      const code=issue.code==="UNVERIFIED_VIDEO"?say("Video format could not be verified","Не удалось проверить формат видео"):
        String(issue.code||"UNKNOWN");
      const li=create("li"),link=create("button","btn dk-scan-history-path",operation+": "+String(issue.path||"")+" ("+code+")");link.type="button";link.onclick=()=>openScanHistory(true);li.append(link);fragment.append(li);
    }
    list.append(fragment);
  };
}
function syncHomeScanStop(){
 const node=$("libraryStatus");if(!node)return;
 syncScanVisibility();let button=$("dkHomeScanStop");const show=scanDebug&&(scanning||metadataRepairActive)&&!$("dkStudio")?.open;
 if(!show){button?.remove();node.classList.remove("dk-home-scan-stop");return;}
 if(!button){button=create("button","btn","Stop Scan");button.id="dkHomeScanStop";button.type="button";button.onclick=()=>{if(scanning)void scan(true);else if(metadataRepairActive){refreshCancelled=true;button.disabled=true;}};node.append(button);}
 node.classList.add("dk-home-scan-stop");button.textContent=metadataRepairActive?"Stop Repair":"Stop Scan";button.disabled=metadataRepairActive?refreshCancelled:!!controller?.signal.aborted;
}
function syncScanButton(){
 syncHomeScanStop();
 const button=cinema?.rescan;
 if(!button)return;
 const label=scanning?"Stop Scan":mode==="tv"?"Scan TV":"Scan Movies";
 button.textContent=label;
 button.setAttribute("aria-label",scanning?"Stop the current library scan":mode==="tv"?"Scan TV Shows folders":"Scan Movies folders");
 button.setAttribute("aria-pressed",String(scanning));
 button.classList.toggle("dk-scan-running",scanning);
 button.disabled=maintaining&&!scanning;
 if(cinema.fullScan)cinema.fullScan.disabled=scanning||maintaining;
 for(const control of [cinema.clearCollection,cinema.forgetFolder,cinema.addFolder])if(control)control.disabled=scanning||maintaining;
}
const SCAN_RETRY_MS=24*60*60*1000,SCAN_STALE_MS=30*SCAN_RETRY_MS;
function scanFingerprint(row){return {id:row.id,nativePath:row.nativePath,root:row.nativeRoot,size:row.size,modified:row.modified,fileNode:row.fileNode,volumeIdentity:row.volumeIdentity};}
function scanChanged(row,prior){
 return !prior||prior.missing||prior.unavailable||prior.nativePath!==row.nativePath||prior.size!==row.size||prior.modified!==row.modified||prior.fileNode!==row.fileNode||prior.volumeIdentity!==row.volumeIdentity||prior.kind!==row.kind||prior.series!==row.series||prior.season!==row.season||prior.episode!==row.episode;
}
function scanMetadataDue({changed,complete,at,now,full=false,missingOnly=false}){
 if(full||changed)return true;
 if(missingOnly&&complete)return false;
 if(!Number.isFinite(at)||at<=0)return !complete;
 return now-at>=(complete?SCAN_STALE_MS:SCAN_RETRY_MS);
}
async function planScanMetadata(rows,prior,{full=false,missingOnly=false,now=Date.now(),isCancelled=()=>false}={}){
 const tasks=[],series=new Set();
 for(const row of rows){
  tasks.push({row,series:false,id:artId(row),field:"metadataScanAt",changed:scanChanged(row,prior?.get(row.id)),verified:row.kind==="movie"?!!row.movieMetadataVerified:!!row.metadataVerified});
  if(row.kind==="tv"){
   const id=artId(row,true);
   if(!series.has(id)){series.add(id);tasks.push({row,series:true,id,field:"seriesMetadataScanAt",changed:!prior?.has(row.id),verified:!!seriesMetadata.get(seriesIdentity(row))});}
  }
 }
 const due=[];
 for(let i=0;i<tasks.length&&!isCancelled();i+=128){
  const batch=tasks.slice(i,i+128),present=await store.artworkPresenceBatch(batch.map(t=>t.id));
  for(let j=0;j<batch.length;j++){const t=batch[j];if(scanMetadataDue({changed:t.changed,complete:t.verified&&auditFields(t.row,t.series?seriesMetadata.get(seriesIdentity(t.row))?.details:t.row.kind==="movie"?t.row.movieDetails:t.row.episodeDetails,present[j],t.series).length===0,at:t.row[t.field],now,full,missingOnly}))due.push(t);}
  await uiYield();
 }
 return isCancelled()?[]:due;
}
function journalTask(task){return {id:task.row.id,series:!!task.series,field:task.field,artId:task.id,size:task.row.size,modified:task.row.modified,nativePath:task.row.nativePath||null};}
function sameJournalFile(task,row){return !!row&&!row.missing&&!row.unavailable&&!row.userHidden&&!row.scopeExcluded&&!row.resetArchived&&row.size===task.size&&row.modified===task.modified&&(row.nativePath||null)===task.nativePath;}
async function runMetadataJournal(key,tasks,isCancelled,onProgress,{verify=false}={}){
 let job=await store.loadScanJournal(key);
 if(!job&&tasks.length&&!isCancelled())job=await store.beginScanJournal(key,tasks.map(journalTask));
 if(!job)return {done:0,total:0,paused:false};
 let done=job.cursor;const total=job.tasks.length;
 onProgress(done,total);
 for(;done<total;){
  if(isCancelled()||!navigator.onLine)break;
  const task=job.tasks[done];
  while(activeArtwork.has(task.artId)&&!isCancelled())await new Promise(resolve=>setTimeout(resolve,80));
  if(isCancelled()||!navigator.onLine)break;
  const current=await store.item(task.id);
  if(sameJournalFile(task,current)&&connectedLibraryItem(current)&&!store.excludedDiscovery(current)){
   const row=verify&&!task.series?await verifyMediaCategory(current):current;
   if(!task.series||row.kind==="tv"){
    await findArtwork(row,artId(row,task.series),task.series,true);
    await store.recordScanAttempt(row,task.field,Date.now());
   }
  }else if(key!=="automatic"&&current&&!current.missing&&!current.userHidden&&!connectedLibraryItem(current)){break;}
  // Advance only after the attempt is committed. A crash can repeat at
  // most the in-flight attempt; no completed prefix is replayed.
  done++;await store.advanceScanJournal(key,job.token,done);
  onProgress(done,total);await uiYield();
 }
 if(done===total)await store.advanceScanJournal(key,job.token,done,true);
 return {done,total,paused:done<total};
}

// Serialize preview writes. Coalesce small progress packets and publish
// at most once per interval, avoiding a renderer rebuild per video.
function createScanPreview({save,publish,scopeRoots,interval=2500,batchSize=256,publishInterval=8000}){
 const pending=new Map(),committed=new Set(),inFlight=new Set();
 const totals={added:0,updated:0};let timer=null,running=null,closed=false,failed=false,lastPublish=0;
 function schedule(){if(closed||failed||timer!==null||running||!pending.size)return;timer=setTimeout(()=>{timer=null;void drain(false);},interval);}
 async function drain(final){
  if(running)await running;
  if(failed||(!final&&closed)||!pending.size)return;
  running=(async()=>{
   let dirty=false;
   do{
    const items=[...pending.values()].slice(0,batchSize);
    for(const file of items){pending.delete(file.id);inFlight.add(file.id);}
    try{
     const result=await save({items,scopeRoots,preview:true,complete:false});
     for(const file of items){inFlight.delete(file.id);committed.add(file.id);}
     totals.added+=result.added||0;totals.updated+=result.updated||0;
     dirty=dirty||!!(result.added||result.updated);
    }catch(_){failed=true;pending.clear();inFlight.clear();break;}
   }while(final&&pending.size);
   if(dirty&&(!closed||final)&&Date.now()-lastPublish>=publishInterval){
    lastPublish=Date.now();try{await publish();}catch(_){}
   }
  })();
  try{await running;}finally{running=null;schedule();}
 }
 return {
  add(items){if(closed||failed||!Array.isArray(items))return;for(const file of items)if(file?.id&&!committed.has(file.id)&&!inFlight.has(file.id))pending.set(file.id,file);schedule();},
  async finish(){closed=true;if(timer!==null){clearTimeout(timer);timer=null;}await drain(true);return {...totals,committed,failed};},
 };
}

const AUTO_SCAN_KEY="dk-kinehall.library.auto-scan.v2",AUTO_SCAN_INTERVAL=15*60*1000;
function automaticScanPreference(saved){return saved!=="0";}
let autoScanEnabled=true,autoScanNext=0,autoScanChecking=false,autoScanRunning=false;
try{autoScanEnabled=automaticScanPreference(localStorage.getItem(AUTO_SCAN_KEY));}catch(_){}
function scanFolderSummary(){return "Assigned folders: "+assignedSources.length+" · "+(autoScanEnabled?"Automatic scans on":"Automatic scans off");}
function anyConnectedSource(sources,connectivity){return sources.some(s=>connectivity.get(s.id)===true);}
function newlyConnectedSource(previous,next){return [...next].some(([id,connected])=>connected&&previous.get(id)!==true);}
let autoWatchTimer=null;
function requestAutomaticScan(){if(!autoScanEnabled)return;autoScanNext=Math.min(autoScanNext,Date.now()+1000);clearTimeout(autoWatchTimer);autoWatchTimer=setTimeout(()=>void automaticLibraryTick(),1100);}
function canAutoScan({enabled,visible,busy,sources,now,next}){
 return enabled&&visible&&!busy&&sources>0&&now>=next;
}
function setAutoScan(value){
 autoScanEnabled=!!value;autoScanNext=Date.now()+1000;
 if(nativeBridge?.watchMedia)void nativeBridge.watchMedia(autoScanEnabled).catch(()=>{});
 if($("folderSummary"))$("folderSummary").textContent=scanFolderSummary();
 try{localStorage.setItem(AUTO_SCAN_KEY,autoScanEnabled?"1":"0");}catch(_){}
 if(!autoScanEnabled&&autoScanRunning&&scanning)void scan(true);
}
async function automaticLibraryTick(){
 if(!nativeBridge?.internalPages||!canAutoScan({enabled:autoScanEnabled,visible:true,busy:scanning||maintaining||recoveringFile||autoScanChecking||!!document.querySelector("dialog[open]")||!!cinema?.main.classList.contains("dk-live-active")||!!cinema?.main.classList.contains("dk-dvr-active"),sources:assignedSources.length,now:Date.now(),next:autoScanNext}))return;
 autoScanChecking=true;
 autoScanNext=Date.now()+AUTO_SCAN_INTERVAL;
 try{
  await refreshSourceConnectivity();
  if(!autoScanEnabled||scanning||maintaining||recoveringFile||!anyConnectedSource(assignedSources,sourceConnectivity))return;
  // A paused manual metadata job must not block new-file detection.
  if(!autoScanEnabled||scanning||maintaining||recoveringFile)return;
  autoScanNext=Date.now()+AUTO_SCAN_INTERVAL;
  await scan(true,null,false,true);
 }catch(_){autoScanNext=Date.now()+AUTO_SCAN_INTERVAL;}
 finally{autoScanChecking=false;}
}

async function scan(manual=false,scopeKind=null,full=false,automatic=false){
  if(scopeKind!==null&&!["movie","tv"].includes(scopeKind))return;
  if(maintaining||automatic&&scanning)return;
  if(scanning){
    controller?.abort();
    status("Stopping library scan…","Остановка проверки медиатеки…");
    if(nativeBridge)void nativeBridge.cancelScan().catch(()=>{});
    return;
  }
  scanning=true;autoScanRunning=automatic;controller=new AbortController();
  status("Preparing library scan…","Подготовка проверки медиатеки…");
  syncScanButton();
  if(nativeBridge)showScanIssues([]);
  if(nativeBridge?.internalPages)void nativeBridge.setScanState(true).catch(()=>{});
  $("scanLibrary").textContent=say("Stop Scan","Остановить");
  $("scanLibrary").setAttribute("aria-pressed","true");
  let stopListening=null,preview=null;
  try{
    if(nativeBridge){
      assignedSources=await nativeBridge.librarySources();
      await store.applyNativeScope(assignedSources);
      const selectedSources=scopeKind?assignedSources.filter(source=>source.kind===scopeKind):assignedSources;
      if(!selectedSources.length){
        await render();
        status(scopeKind==="tv"?"Add a TV Shows folder before rescanning.":scopeKind==="movie"?"Add a Movies folder before rescanning.":"Add a Movies or TV Shows folder before scanning.");
        return;
      }
      if(controller.signal.aborted){status("Scan stopped.");return;}
      preview=createScanPreview({save:batch=>store.ingestNative(batch),scopeRoots:selectedSources.map(source=>source.path),publish:async()=>{flushMaintenanceCatalogue();await render();}});
      stopListening=nativeBridge.onScanProgress(progress=>{
        preview.add(progress.preview);
        if(controller.signal.aborted)return;
        status("Scanning assigned folders: "+Number(progress.found||0).toLocaleString("en-US")+" videos found · "+Number(progress.reused||0).toLocaleString("en-US")+" unchanged…",
          "Проверка выбранных папок: найдено видео "+progress.found+"…");
      });
      const selectedRoots=new Set(selectedSources.map(source=>source.path));
      const priorRows=(await store.entries()).filter(row=>row.source==="native"&&selectedRoots.has(row.nativeRoot));
      const prior=new Map(priorRows.map(row=>[row.id,row]));
      const known=full?[]:priorRows.filter(row=>!row.missing&&!row.unavailable&&!row.libraryExcluded&&!row.resetArchived&&!row.scopeExcluded&&!row.userHidden).map(scanFingerprint);
      const discovered=await nativeBridge.discover(manual,scopeKind,full,known);
      stopListening?.();stopListening=null;
      const streamed=await preview.finish();preview=null;
      // The final complete result is still authoritative, including any
      // dropped or failed preview packets and missing-file reconciliation.
      for(const file of discovered.items)if(streamed.committed.has(file.id))file.reusedVerification=true;
      // Disconnected sources are not empty folders: never mark their records missing.
      if(nativeBridge.sourceStatuses){
       try{await refreshSourceConnectivity();if([...sourceConnectivity.values()].some(connected=>!connected))discovered.complete=false;}
       catch(_){discovered.complete=false;}
      }
      // Cancellation retains successfully discovered records. Never mark
      // unseen records missing after an interrupted or errored scan.
      let cancelled=!!discovered.cancelled||controller.signal.aborted;
      if(!cancelled)status("Saving library catalogue…","Сохранение медиатеки…");
      const {sources:_alreadyApplied,...finalDiscovery}=discovered;
      const counts=await store.ingestNative(cancelled?{...finalDiscovery,complete:false}:finalDiscovery);
      counts.added+=streamed.added;counts.updated+=streamed.updated;
      if(!cancelled)status("Reconciling library records…","Сверка записей медиатеки…");
      const merged=cancelled||!(full||counts.added||counts.updated||counts.missing)?0:await store.reconcileNative();
      // Publish the filesystem catalog before optional online enrichment.
      if(!cancelled&&(full||counts.added||counts.updated||counts.missing||merged)){flushMaintenanceCatalogue();await render();}
      if(!cancelled&&manual&&navigator.onLine){
        const eligibleRows=()=>store.entries().then(rows=>rows.filter(row=>row.source==="native"&&selectedRoots.has(row.nativeRoot)&&!store.excludedDiscovery(row)&&!row.missing&&!row.unavailable&&!row.userHidden&&!row.scopeExcluded&&!row.resetArchived&&connectedLibraryItem(row)));
        const candidates=(await eligibleRows()).filter(row=>!row.manualClassification&&!row.manualMatch&&!row.manualFields&&!row.verifiedClassification&&
          (full||row.categoryPending||scanChanged(row,prior.get(row.id)))&&
          (row.kind==="tv"&&!Number(row.episode)||row.kind==="movie"&&window.DKMediaMetadata?.parseFilename(row.filename)?.type==="episode"));
        let lastCategoryProgress=0;
        for(let i=0;i<candidates.length&&!controller.signal.aborted&&navigator.onLine;i++){
          if(i===0||i===candidates.length-1||Date.now()-lastCategoryProgress>=500){lastCategoryProgress=Date.now();status("Checking media categories: "+(i+1)+" / "+candidates.length,"Проверка категорий: "+(i+1)+" / "+candidates.length);}
          try{const checked=await verifyMediaCategory(candidates[i]);await store.recordScanAttempt(checked,"categoryScanAt",Date.now());}catch(_){}
          await uiYield();
        }
        if(!controller.signal.aborted){
          status("Preparing library metadata…");
          const metadataRows=await eligibleRows();
          const journalKey=automatic?"automatic":scopeKind||"all";
          const tasks=await store.hasScanJournal(journalKey)?[]:await planScanMetadata(metadataRows,prior,{missingOnly:automatic,isCancelled:()=>controller.signal.aborted});
          let lastMetadataProgress=0;
          await runMetadataJournal(automatic?"automatic":scopeKind||"all",tasks,()=>controller.signal.aborted,(done,total)=>{if(done===total||Date.now()-lastMetadataProgress>=500){lastMetadataProgress=Date.now();status("Refreshing metadata: "+done+" / "+total);}});
        }
      }
      cancelled=cancelled||controller.signal.aborted;
      if(full||counts.added||counts.updated||counts.missing||merged||maintenanceCatalogueDirty){flushMaintenanceCatalogue();await render();}
      else scheduleHistoryRefresh();
      if(!cancelled)scheduleDuplicateVerification();
      const errors=Array.isArray(discovered.errors)?discovered.errors:[];
      saveScanReport({...counts,scope:scopeKind||"all",full,automatic,reused:discovered.reused||0,inspected:discovered.inspected||0,merged,cancelled,partial:!!discovered.partial,errors});
      showScanIssues(errors);
      status((cancelled?"Scan stopped. ":discovered.partial?"Scan finished with errors. ":"Scan complete. ")+
        counts.found+" videos found. "+counts.added+" added, "+counts.updated+" updated, "+
        counts.missing+" unavailable. "+(discovered.reused||0)+" unchanged, "+(discovered.inspected||0)+" inspected. "+merged+" duplicate records merged."+
        (errors.length?" "+errors.length+" filesystem or video verification issue(s). See Scan History in the Diagnostic Centre.":"")+
        (cancelled?" Discovered videos retained.":""),
        (cancelled?"Проверка остановлена. ":discovered.partial?"Проверка завершена с ошибками. ":"Проверка завершена. ")+
        "Найдено видео: "+counts.found+". Добавлено: "+counts.added+". Обновлено: "+counts.updated+
        ". Недоступно: "+counts.missing+". Объединено записей: "+merged+"."+
        (errors.length?" Ошибок проверки: "+errors.length+". Подробности ниже.":"")+
        (cancelled?" Найденные видео сохранены.":""),errors.length>0);
      return;
    }
    const configured=await store.folders();
    const selectedFolders=scopeKind?configured.filter(folder=>folder.category===scopeKind||folder.category==="both"):configured;
    if(!selectedFolders.length){status("Add a "+(scopeKind==="tv"?"TV Shows":"Movies")+" folder before rescanning.");return;}
    const results=[];
    for(const folder of selectedFolders){
      if(controller.signal.aborted)break;
      results.push(await store.scanFolder(folder,{
        manual,signal:controller.signal,
        onProgress:progress=>status(
          "Scanning "+progress.folder+": "+progress.visits+" checked…",
          "Проверка "+progress.folder+": "+progress.visits+" файлов…")
      }));
    }
    const counts=results.reduce((result,row)=>{
      result.added+=row.added||0;
      result.updated+=row.updated||0;
      result.missing+=row.missing||0;
      result.permissions+=row.needsPermission?1:0;
      result.partial+=row.complete===false?1:0;
      return result;
    },{added:0,updated:0,missing:0,permissions:0,partial:0});
    flushMaintenanceCatalogue();await render();
    const partial=counts.partial+counts.permissions;
    saveScanReport({...counts,scope:scopeKind||"all",merged:0,partial:!!partial,cancelled:controller.signal.aborted,errors:[]});
    status((partial?"Scan incomplete: ":"Scan finished: ")+
      counts.added+" added, "+counts.updated+" updated, "+
      counts.missing+" unavailable."+
      (counts.permissions?" "+counts.permissions+" folder(s) need permission.":"")+
      (counts.partial?" "+counts.partial+" folder(s) reached scan limits or had read errors.":""),
      (partial?"Проверка не завершена: ":"Проверка завершена: ")+
      "добавлено "+counts.added+", обновлено "+
      counts.updated+", недоступно "+counts.missing+"."+
      (counts.permissions?" Требуется разрешение на доступ к папкам.":"")+
      (counts.partial?" Есть ошибки чтения или достигнут предел проверки.":""),
      partial>0);
  }catch(error){
    saveScanReport({scope:scopeKind||"all",failed:!controller.signal.aborted,cancelled:controller.signal.aborted,partial:true,errors:[],message:String(error.message||error)});
    status(controller.signal.aborted?"Scan stopped.":"Scan failed: "+error.message,
      controller.signal.aborted?"Проверка остановлена.":"Ошибка проверки.",true);
  }finally{
    stopListening?.();
    if(preview)await preview.finish();
    scanning=false;autoScanRunning=false;controller=null;
    if(maintenanceCatalogueDirty){flushMaintenanceCatalogue();void render();}
    $("libraryStatus")?.classList.remove("dk-status-active","dk-status-determinate");
    if(nativeBridge?.internalPages)void nativeBridge.setScanState(false).catch(()=>{});
    $("scanLibrary").textContent=say("Scan Library","Проверить медиатеку");
    $("scanLibrary").setAttribute("aria-pressed","false");
    syncScanButton();
  }
}
async function clearCollection(kind){
 if(!["movie","tv"].includes(kind)||scanning||maintaining||recoveringFile)return;
 const name=kind==="movie"?"Movies":"TV";
 if(!confirm("Are you sure you want to clear "+name+"? Video files, assigned folders and viewing history will be kept."))return;
 maintaining=true;syncScanButton();
 try{
  await store.resetNativeLibrary(kind,true);
  selectedSeries=null;selectedSeason=null;visibleCount=72;artAttempted.clear();titleAttempted.clear();
  flushMaintenanceCatalogue();await render();status(name+" cleared. Files and assigned folders unchanged. Automatic scanning will restore them if enabled.");
 }catch(error){status("Could not clear "+name+": "+error.message,undefined,true);}
 finally{maintaining=false;if(maintenanceCatalogueDirty){flushMaintenanceCatalogue();void render();}syncScanButton();}
}
async function forgetCollectionFolders(kind){
 if(!nativeBridge||scanning||maintaining||recoveringFile)return;
 const dlg=create("dialog","dk-collection-dialog dk-library-management"),body=create("div","dk-library-management-body"),close=create("button","btn","Close");
 close.type="button";close.onclick=()=>dlg.close();
 dlg.append(create("h2",null,kind==="movie"?"Movies folders":"TV Shows folders"),body,close);document.body.append(dlg);
 dlg.addEventListener("close",()=>dlg.remove(),{once:true});
 async function draw(){
  assignedSources=await nativeBridge.librarySources();
  await refreshSourceConnectivity();
  body.replaceChildren();
  const rows=assignedSources.filter(s=>s.kind===kind);
  if(!rows.length)body.append(create("p","helper","No folders assigned."));
  for(const source of rows){
   const line=create("div","dk-library-source-row"),info=create("div"),remove=create("button","btn dk-source-red","Forget");
   const count=all.filter(row=>row.kind===kind&&(row.sourceId===source.id||row.nativeRoot===source.path||typeof row.nativePath==="string"&&row.nativePath.startsWith(source.path+"/"))).length;
   const connected=sourceConnectivity.get(source.id);
   info.append(create("div",null,source.path),create("p","helper",(connected===true?"Connected":connected===false?"Disconnected":"Status unknown")+" · "+count+" visible indexed videos"));
   remove.type="button";remove.onclick=async()=>{
    if(scanning||maintaining||recoveringFile)return;
    if(!confirm("Forget this folder? Original files will not be deleted."))return;
    maintaining=true;syncScanButton();body.inert=true;close.disabled=true;
    try{assignedSources=await nativeBridge.removeLibrarySource(source.id);await store.applyNativeScope(assignedSources);flushMaintenanceCatalogue();await render();await draw();}
    catch(error){status("Could not forget folder: "+error.message,undefined,true);}
    finally{maintaining=false;if(maintenanceCatalogueDirty){flushMaintenanceCatalogue();void render();}syncScanButton();body.inert=false;close.disabled=false;}
   };line.append(info,remove);body.append(line);
  }
 }
 try{await draw();dlg.showModal();}catch(error){dlg.remove();status("Could not open folders: "+error.message,undefined,true);}
}
async function openLibraryManagement(){
 if(scanning||maintaining||recoveringFile)return status("Stop the current library operation first.","Сначала остановите текущую операцию.",true);
 const dlg=create("dialog","dk-collection-dialog dk-library-management"),body=create("div","dk-library-management-body"),feedback=create("p","helper"),close=create("button","btn",say("Close","Закрыть"));
 close.type="button";close.addEventListener("click",()=>dlg.close());dlg.append(create("h2",null,say("Library Management","Управление медиатекой")),body,feedback,close);document.body.append(dlg);
 dlg.addEventListener("close",()=>dlg.remove(),{once:true});let busy=false;
 const action=async(fn)=>{if(busy||scanning||maintaining||recoveringFile)return;busy=true;body.inert=true;close.disabled=true;try{await fn();await render();if(dlg.open)draw();}catch(_){feedback.textContent=say("Operation failed. Check folder access and overlapping paths.","Операция не выполнена. Проверьте доступ к папкам и пересечения путей.");}finally{busy=false;body.inert=false;close.disabled=false;}};
 const button=(en,ru,fn,style="")=>{const b=create("button","btn "+style,say(en,ru));b.type="button";b.addEventListener("click",()=>void action(fn));return b;};
 const reset=async(kind,keep)=>{
  if(!confirm(say("Clear the selected library catalogue? Video files will not be deleted. "+(keep?"Keep viewing history.":"Erase viewing history."),"Очистить выбранную медиатеку? Видеофайлы не будут удалены. "+(keep?"Сохранить историю просмотров.":"Удалить историю просмотров."))))return;
  const removed=await store.resetNativeLibrary(kind,keep);
  if(!keep){try{
   const resume=JSON.parse(localStorage.getItem((window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"))||"{}");
   const fingerprints=new Map(removed.map(row=>["file:"+row.filename+":"+row.size,row.modified]));
   for(const key of Object.keys(resume)){const split=key.lastIndexOf(":");if(kind==="all"||fingerprints.has(key.slice(0,split))&&Math.abs(Number(key.slice(split+1))-Number(fingerprints.get(key.slice(0,split))))<=1)delete resume[key];}
   localStorage.setItem((window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"),JSON.stringify(resume));
   localStorage.setItem("dk-kinehall.library-reset.v1",JSON.stringify({kind,ids:removed.map(r=>r.id),time:Date.now()}));
  }catch(_){}}
  selectedSeries=null;selectedSeason=null;visibleCount=72;artAttempted.clear();titleAttempted.clear();
  feedback.textContent=say("Library cleared. Files and folder assignments unchanged. Automatic scanning will restore them if enabled.","Медиатека очищена. Файлы и выбранные папки не изменены. Запустите проверку при необходимости.");
 };
 let preserve=true;
 function draw(){
  body.replaceChildren();
  body.append(create("p","helper",say("Only assigned folders are scanned. Automatic detection is enabled by default.","Поиск по всему устройству отключён. Проверяются только выбранные папки по запросу.")));
  const history=create("button","btn","Scan History"),last=create("button","btn","View Last Scan");history.type=last.type="button";history.onclick=()=>{dlg.close();openScanHistory();};last.onclick=()=>{dlg.close();openScanHistory(true);};body.append(last,history);
  const keep=create("label","dk-collection-membership"),check=create("input");check.type="checkbox";check.checked=preserve;check.addEventListener("change",()=>{preserve=check.checked;});keep.append(check,create("span",null,say("Keep viewing history when clearing","Сохранять историю просмотров при очистке")));body.append(keep);
  for(const [kind,en,ru] of [["movie","Movies","Фильмы"],["tv","TV Shows","Сериалы"]]){
   const group=create("section","dk-library-source-group "+kind);group.append(create("strong",null,say(en,ru)));
   const rows=assignedSources.filter(r=>r.kind===kind);
   if(!rows.length)group.append(create("p","helper",say("No folders assigned","Папки не выбраны")));
   for(const row of rows){
    const line=create("div","dk-library-source-row");line.append(create("span",null,row.path),button("Remove","Удалить",async()=>{if(!confirm(say("Remove this folder from the library? Files stay on disk.","Убрать папку из медиатеки? Файлы останутся на диске.")))return;assignedSources=await nativeBridge.removeLibrarySource(row.id);await store.applyNativeScope(assignedSources);},"dk-source-brown"));group.append(line);
   }
   const scanButton=create("button","btn dk-scan",kind==="movie"?"Scan Movies":"Scan TV");scanButton.type="button";scanButton.disabled=!rows.length;
   scanButton.addEventListener("click",()=>{if(busy||scanning||maintaining||recoveringFile)return;dlg.close();void scan(true,kind);});
   group.append(button("+ Add Folder","+ Добавить папку",async()=>{assignedSources=await nativeBridge.addLibrarySource(kind,lang());await store.applyNativeScope(assignedSources);requestAutomaticScan();},"dk-source-brown"),scanButton,button(kind==="movie"?"Clear Movies":"Clear TV Shows",kind==="movie"?"Очистить фильмы":"Очистить сериалы",()=>reset(kind,preserve),"dk-source-red"));body.append(group);
  }
  body.append(button("Reset Entire Library","Очистить всю медиатеку",()=>reset("all",preserve),"dk-source-red"));

 }
 try{assignedSources=await nativeBridge.librarySources();draw();dlg.showModal();}catch(_){dlg.remove();status("Could not open Library Management.","Не удалось открыть управление медиатекой.",true);}
}
async function chooseFolder(kind=mode){
  if(scanning||maintaining)return;
  if(nativeBridge?.addLibrarySource){
    try{
      const old=new Set(assignedSources.map(source=>source.id));
      assignedSources=await nativeBridge.addLibrarySource(kind,lang());
      if(!assignedSources.some(source=>!old.has(source.id)))return;
      await store.applyNativeScope(assignedSources);
      if(nativeBridge.sourceStatuses)await refreshSourceConnectivity();
      await render();
      void scan(true,kind);
    }catch(_){status("Could not add folder. Library folders must not overlap.","Не удалось добавить папку. Папки не должны пересекаться.",true);}return;
  }
  if(typeof window.showDirectoryPicker!=="function"){
    status("Persistent folder selection is unavailable in this browser.",
      "Постоянный доступ к папкам недоступен в этом браузере.",true);
    return;
  }
  try{
    const handle=await window.showDirectoryPicker({
      id:"dk-kinehall-library",mode:"read"});
    const folder=await store.addFolder(handle,"both");
    await render();
    await scan(true);
  }catch(error){
    if(error?.name!=="AbortError")
      status("Could not add this folder: "+error.message,
        "Не удалось добавить папку.",true);
  }
}
function auditFields(row,details,hasArt,series=false){const missing=[];if(!hasArt)missing.push("Artwork");if(!(series?details?.description:details?.description||row.episodeDescription))missing.push("Description");if(row.kind==="movie"||series){if(!Array.isArray(details?.genres)||!details.genres.length)missing.push("Genres");if(!details?.cast?.length&&!details?.people?.length)missing.push("Cast");if(!(series?cinemaYear(row):row.year))missing.push("Year");}if(!series&&row.classificationReview)missing.push("Classification");return missing;}
async function metadataAuditTasks(rows,cancel=()=>false){const tasks=[],seen=new Set();for(const row of rows){if(row.missing||row.unavailable||row.userHidden||!connectedLibraryItem(row)||store.excludedDiscovery(row)||!cinemaEligible(row))continue;tasks.push({row,series:false,id:artId(row),field:"metadataScanAt"});if(row.kind==="tv"){const id=artId(row,true);if(!seen.has(id)){seen.add(id);tasks.push({row,series:true,id,field:"seriesMetadataScanAt"});}}}const result=[];for(let i=0;i<tasks.length&&!cancel();i+=128){const batch=tasks.slice(i,i+128),present=await store.artworkPresenceBatch(batch.map(t=>t.id));for(let k=0;k<batch.length;k++){const t=batch[k],details=t.series?seriesMetadata.get(seriesIdentity(t.row))?.details:t.row.kind==="movie"?t.row.movieDetails:t.row.episodeDetails;const missing=auditFields(t.row,details,present[k],t.series);if(missing.length)result.push({...t,missing});}await uiYield();}return result;}
async function showMetadataAudit(){if(scanning||maintaining){status("Stop the current maintenance operation first.");return;}const {dialog,message,close}=localEditDialog("Metadata completeness audit");const list=create("div","dk-metadata-audit-list"),repair=create("button","btn primary","Repair missing metadata and artwork");repair.type="button";repair.disabled=true;dialog.append(message,list,repair,close);dialog.showModal();try{await loadCatalogue();const rows=await store.entries();const tasks=await metadataAuditTasks(rows,()=>!dialog.open);if(!dialog.open)return;const counts={};for(const t of tasks)for(const field of t.missing)counts[field]=(counts[field]||0)+1;message.textContent=tasks.length+" incomplete media/series records · "+Object.entries(counts).map(([k,v])=>k+": "+v).join(" · ");for(const t of tasks.slice(0,200)){const entry=create("div");entry.append(create("strong",null,t.series?displaySeriesName(t.row):mediaName(t.row)),create("p","helper",t.missing.join(", ")));list.append(entry);}if(tasks.length>200)list.append(create("p","helper","Showing first 200 records. Repair covers the full audit."));repair.disabled=!tasks.length;repair.onclick=()=>{dialog.close();void libraryMaintenance("repair-missing");};}catch(e){if(dialog.open)message.textContent="Audit failed: "+String(e.message||e);}}
async function libraryMaintenance(action,selection=null,full=false){
  if(maintaining){if((action==="refresh"||action==="repair-missing")&&!selection)refreshCancelled=true;return;}
  if(scanning)return;
  maintaining=true;refreshCancelled=false;
  metadataRepairActive=action==="repair-missing";syncScanButton();
  const send=value=>nativeBridge.setMaintenanceStatus({action:metadataRepairActive||action==="repair-missing"?"refresh":action,...value}).catch(()=>{});
  let result={busy:false};
  try{
    if(action==="trash"){
      if(!nativeBridge.checkCatalogPaths)throw Error("Path verification unavailable");
      const rows=(await store.entries()).filter(row=>row.source==="native"&&row.nativePath);
      const confirmed=[];let uncertain=0;
      for(let start=0;start<rows.length;start+=128){
        const batch=rows.slice(start,start+128).map(({id,nativePath,volumeIdentity})=>({id,nativePath,volumeIdentity}));
        const checked=await nativeBridge.checkCatalogPaths(batch);
        for(const entry of checked){
          if(entry.state==="missing")confirmed.push(entry.id);
          else if(entry.state==="unknown")uncertain++;
        }
        status("Checking library files: "+Math.min(start+128,rows.length)+" / "+rows.length,
          "Проверка файлов: "+Math.min(start+128,rows.length)+" / "+rows.length);
      }
      const removed=await store.emptyTrash(confirmed);
      result={busy:false,removed,merged:0};
      flushMaintenanceCatalogue();await render();
      status("Empty Trash: "+removed+" deleted-file records removed. "+uncertain+" uncertain paths retained.",
        "Корзина очищена: удалено записей "+removed+". Сохранено непроверенных путей: "+uncertain+".");
    }else if(action==="repair-missing"){
      if(!navigator.onLine)throw Error("Internet required");await loadCatalogue();const tasks=await metadataAuditTasks(await store.entries(),()=>refreshCancelled);let last=0;result={busy:false,...await runMetadataJournal("repair-missing",tasks,()=>refreshCancelled,(done,total)=>{if(done===total||Date.now()-last>500){last=Date.now();status("Repairing missing metadata: "+done+" / "+total);void send({busy:true,done,total});}},{verify:true})};flushMaintenanceCatalogue();await render();status(result.paused?"Metadata repair paused.":"Missing metadata repair completed; provider gaps may remain.");
    }else if(action==="refresh"){
      if(!navigator.onLine){status("Internet unavailable. Your saved library, artwork and viewing history are unchanged.","Интернет недоступен. Сохранённая медиатека, обложки и история просмотра не изменены.",true);return;}
      // Explicit full-library refresh: one item at a time, with a stop
      // command. Retain existing metadata/art when providers fail.
      artworkFinder?.clear();artAttempted.clear();titleAttempted.clear();
      const resuming=!selection&&await store.hasScanJournal(full?"full-refresh":"refresh");
      const entries=resuming?[]:(await store.entries()).filter(row=>!row.userHidden&&!store.excludedDiscovery?.(row));
      const rows=selection?entries.filter(row=>selection.series?row.kind==="tv"&&seriesIdentity(row)===seriesIdentity(selection.row):row.id===selection.row.id):entries.filter(row=>!row.missing);
      // Keep each show's episodes together so the provider's bounded cache
      // can serve the whole series without downloading the episode list again.
      rows.sort((a,b)=>nameSort(a.kind,b.kind)||nameSort(a.kind==="tv"?a.series:a.title,b.kind==="tv"?b.series:b.title)||(Number(a.season)||0)-(Number(b.season)||0)||(Number(a.episode)||0)-(Number(b.episode)||0));
      let tasks=rows.map(row=>({row,series:false,id:artId(row),field:"metadataScanAt"}));
      const seen=new Set();
      for(const row of rows){
        if(row.kind!=="tv"||(selection&&!selection.series))continue;
        const id=artId(row,true);
        if(!seen.has(id)){seen.add(id);tasks.push({row,series:true,id,field:"seriesMetadataScanAt"});}
      }
      if(!full&&!selection)tasks=await planScanMetadata(rows,new Map(rows.map(r=>[r.id,r])),{isCancelled:()=>refreshCancelled});
      let lastProgressAt=0;
      if(!selection){
       const progress=(done,total)=>{if(done===total||Date.now()-lastProgressAt>=500){lastProgressAt=Date.now();status("Refreshing metadata: "+done+" / "+total);void send({busy:true,done,total});}};
       const outcome=await runMetadataJournal(full?"full-refresh":"refresh",tasks,()=>refreshCancelled,progress,{verify:full});
       result={busy:false,...outcome,cancelled:outcome.paused};
      }else{
       let done=0;
       for(const task of tasks){
        if(refreshCancelled||!navigator.onLine)break;
        while(activeArtwork.has(task.id)&&!refreshCancelled)await new Promise(resolve=>setTimeout(resolve,80));
        if(refreshCancelled)break;
        const current=await store.item(task.row.id);
        if(current&&!current.missing&&!current.userHidden){const classified=task.series?current:await verifyMediaCategory(current);if(!task.series||classified.kind==="tv"){await findArtwork(classified,artId(classified,task.series),task.series,true);await store.recordScanAttempt(classified,task.field,Date.now());}}
        done++;await uiYield();
       }
       result={busy:false,done,total:tasks.length,cancelled:refreshCancelled};
      }
      flushMaintenanceCatalogue();await render();
      status(result.cancelled?"Metadata refresh paused; select the same refresh action to resume.":"Metadata refresh finished; existing data retained when providers had no match.",
        refreshCancelled?"Обновление остановлено.":"Обновление завершено; прежние данные сохранены при отсутствии совпадений.");
    }
  }catch(_){
    result={busy:false,failed:true};
    status("Library maintenance failed.","Не удалось выполнить обслуживание медиатеки.",true);
  }finally{maintaining=false;metadataRepairActive=false;syncScanButton();if(maintenanceCatalogueDirty){flushMaintenanceCatalogue();void render();}await send(result);}
}
let jfLast=null,jfPollBusy=false,jfPowerBusy=false,jfRevision=0;
let openCinemaSettings=null;
async function jfCall(route,params={}){
  const r=await nativeBridge.metadataRequest("dk-jellyfin://catalog/"+route+"?"+new URLSearchParams(params),"json");
  if(!r.ok)throw Error("Jellyfin unavailable");return JSON.parse(r.text);
}
function paintJellyfinState(data){
 const controls=$("jellyfinServerControls"),button=$("jellyfinPower"),light=$("jellyfinStatusLight"),node=$("jellyfinScanStatus");
 if(!controls||!button||!light||!node)return;
 const messages={off:say("Server off","Сервер выключен"),starting:say("Starting server…","Запуск сервера…"),stopping:say("Stopping server…","Остановка сервера…"),scanning:say("Server running · Scanning library","Сервер работает · Сканирование медиатеки"),ready:say("Server running","Сервер работает"),external:say("External server configured (read only)","Настроен внешний сервер (только чтение)"),unavailable:say("Server unavailable","Сервер недоступен"),unknown:say("Server status unknown","Состояние сервера неизвестно")};
 controls.hidden=false;light.dataset.state=data.state;node.textContent=(messages[data.state]||messages.unknown)+(data.state==="scanning"&&data.progress!=null?" "+Math.round(data.progress)+"%":"");
 light.title=node.textContent;light.setAttribute("aria-label",node.textContent);
 const shortcut=$("dkSidebarServer"),lamp=$("dkSidebarServerLight");
 $("dkViewerAddress")?.closest(".dk-server-settings")?.updateViewer?.(data.viewer);
 if(lamp){lamp.dataset.state=data.state;lamp.title=node.textContent;}
 if(shortcut){shortcut.title=node.textContent+(data.viewer?.url?" · "+data.viewer.url:"");shortcut.setAttribute("aria-label",say("Server Settings","Настройки сервера")+" · "+shortcut.title);}
 const label=$("jellyfinPowerLabel"),action=data.enabled&&(data.state!=="unavailable"||data.runningProcess)?say("Stop Server","Остановить сервер"):say("Start Server","Запустить сервер");
 if(label)label.textContent=action;
 button.title=action+" · "+node.textContent;button.setAttribute("aria-label",button.title);
 button.disabled=jfPowerBusy||!data.controllable||!nativeBridge?.jellyfinPower;
}
async function toggleJellyfinPower(){
 if(jfPowerBusy||!jfLast?.controllable||!nativeBridge?.jellyfinPower)return;
 const enabled=!(jfLast.enabled&&(jfLast.state!=="unavailable"||jfLast.runningProcess));
 jfPowerBusy=true;paintJellyfinState(jfLast);
 try{await nativeBridge.jellyfinPower(enabled);}catch(_){status("Could not change server power.","Не удалось изменить состояние сервера.",true);}
 finally{jfPowerBusy=false;await pollJellyfin();}
}
async function pollJellyfin(){
  if(jfPollBusy||document.hidden||!nativeBridge?.metadataRequest)return;
  jfPollBusy=true;
  try{
    const data=await jfCall("status");paintJellyfinState(data);
    const completed=data.metadataState==="ready"&&jfLast&&(jfLast.metadataState!=="ready"||data.completed!==jfLast.completed);
    jfLast=data;
    if(completed&&!scanning&&!maintaining){
      jfRevision++;backdropAttempts.clear();artAttempted.clear();titleAttempted.clear();networkArtworkCount=0;networkTitleCount=0;
      void render();
    }
  }catch(_){paintJellyfinState({state:"unknown",enabled:false,controllable:false});}finally{jfPollBusy=false;}
}

function metadataAuditIssues(row){
 const movie=row.kind==="movie",d=movie?row.movieDetails||{}:row.episodeDetails||{};
 const text=v=>typeof v==="string"&&v.trim().length>0,issues=[];
 if(!text(movie?row.title:row.episodeTitle))issues.push("title");
 if(movie&&!(Number.isInteger(Number(row.year))&&Number(row.year)>=1800&&Number(row.year)<=2100))issues.push("year");
 if(!text(movie?d.description:row.episodeDescription)||!movie&& !text(row.episodeDescription)&&!text(d.description)){
  if(movie||!text(d.description))issues.push("description");
 }
 if(movie&&!(Array.isArray(d.genres)&&d.genres.some(text)))issues.push("genre");
 if(movie&&!row.movieMetadataVerified||!movie&&!row.metadataVerified)issues.push("unverified");
 return issues;
}
function metadataAuditStatus(row){
 const issues=metadataAuditIssues(row),locked=Object.keys(row.manualFields||{}).filter(k=>row.manualFields[k]===true);
 return {issues,locked,manual:!!row.manualMatch};
}
function metadataMatchScope(row,entries){
 if(row.kind==="movie")return entries.filter(x=>x.id===row.id&&x.kind==="movie"&&!x.userHidden&&!x.scopeExcluded&&!x.resetArchived);
 const key=seriesIdentity(row);
 return entries.filter(x=>x.kind==="tv"&&!x.userHidden&&!x.scopeExcluded&&!x.resetArchived&&x.nativeRoot===row.nativeRoot&&seriesIdentity(x)===key);
}
function openMetadataAudit(){
 const dlg=create("dialog","dk-library-filter-dialog"),heading=create("h2",null,"Metadata manager"),controls=create("div","dk-library-filter-form"),search=create("input","select"),scope=create("select","select"),filter=create("select","select"),list=create("div","dk-library-history-list"),msg=create("p","helper"),footer=create("p","helper");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 scope.append(opt("","Movies and episodes"),opt("movie","Movies"),opt("tv","Episodes"));scope.setAttribute("aria-label","Media type");
 const labels={title:"Missing title",year:"Missing movie year",description:"Missing description",genre:"Missing movie genre",unverified:"Not provider verified"};
 filter.append(opt("","All titles"),opt("incomplete","Any missing field / unverified"),...Object.entries(labels).map(([k,v])=>opt(k,v)),opt("locked","Protected fields"),opt("manual","Manual provider match"),opt("complete","No audited issues"));filter.setAttribute("aria-label","Metadata status");
 search.type="search";search.placeholder="Search title, year or filename";search.setAttribute("aria-label","Search metadata");
 let records=[],limit=80,closed=false,ready=false,timer=null;
 const more=cinemaButton("Show more","Show more",()=>{limit+=80;draw();});
 function draw(){
  if(closed||!ready)return;
  const q=seriesKey(search.value),f=filter.value;
  const rows=records.filter(({row,title,s})=>(!scope.value||row.kind===scope.value)&&(!q||seriesKey(title+" "+(row.filename||"")).includes(q))&&(!f||f==="incomplete"&&s.issues.length||f==="locked"&&s.locked.length||f==="manual"&&s.manual||f==="complete"&&!s.issues.length||s.issues.includes(f)));
  list.replaceChildren();
  for(const {row,title,s} of rows.slice(0,limit)){
   const box=create("div","dk-library-history-row"),copy=create("div");
   copy.append(create("strong",null,title),create("p","helper",s.issues.map(k=>labels[k]).join(" · ")||"No audited issues"));
   if(s.locked.length||s.manual)copy.append(create("p","helper",[s.locked.length?"Protected: "+s.locked.join(", "):"",s.manual?"Manual provider match":""].filter(Boolean).join(" · ")));
   box.append(copy);
   const latest=()=>catalogueItem(row.id)||row;
   const edit=cinemaButton("Edit","Edit",()=>{dlg.close();void editMetadataDialog(latest(),false);});
   const match=cinemaButton("Fix Match","Fix Match",()=>{dlg.close();void showFixMatch(latest());});
   const details=cinemaButton("Details","Details",()=>{dlg.close();void showMovieDetails(latest(),false);});
   match.disabled=!nativeBridge?.metadataRequest||!!(row.missing||row.unavailable);
   box.append(edit,match,details);list.append(box);
  }
  footer.textContent="Showing "+Math.min(limit,rows.length)+" of "+rows.length+" matching records · "+records.length+" audited.";more.hidden=rows.length<=limit;if(!rows.length)list.append(create("p","helper","No matching metadata records."));
 }
 scope.onchange=filter.onchange=()=>{limit=80;draw();};search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{limit=80;draw();},150);};
 controls.append(scope,filter,search);more.hidden=true;msg.textContent="Inspecting cached metadata…";
 dlg.append(heading,create("p","helper","Review cached movie and episode metadata. Missing or unverified fields are not necessarily incorrect. Edits are local; Fix Match uses the existing provider engine and may apply to the entire TV series."),controls,msg,list,footer,more,cinemaButton("Close","Close",()=>dlg.close()));
 document.body.append(dlg);dlg.addEventListener("close",()=>{closed=true;clearTimeout(timer);dlg.remove();},{once:true});dlg.showModal();
 void (async()=>{try{
  const snapshot=all.slice();
  for(let i=0;i<snapshot.length;i++){if(closed)return;const row=snapshot[i];if(["movie","tv"].includes(row.kind)&&!row.userHidden&&!row.scopeExcluded&&!row.resetArchived&&cinemaEligible(row)){
    const title=row.kind==="movie"?(row.title||row.filename)+(row.year?" ("+row.year+")":""):[displaySeriesName(row),formatCode(row),row.episodeTitle||row.filename].filter(Boolean).join(" · ");
    records.push({row,title,s:metadataAuditStatus(row)});
   }if(i%512===511)await uiYield();}
  if(closed)return;records.sort((a,b)=>nameSort(a.title,b.title));ready=true;msg.textContent=records.filter(x=>x.s.issues.length).length+" records with missing fields or unverified metadata · "+records.filter(x=>x.s.locked.length).length+" with protected fields · "+records.filter(x=>x.s.manual).length+" manually matched.";draw();
 }catch(_){if(!closed)msg.textContent="Could not inspect cached metadata.";}})();
}

async function showFixMatch(row=contextRow){
  hideContextMenu();if(!row||!nativeBridge?.metadataRequest)return;
  const dialog=document.createElement("dialog");dialog.className="dk-movie-details dk-fix-match";
  const title=create("h2",null,say("Fix Match","Исправить совпадение"));
  const form=document.createElement("form"),name=document.createElement("input"),year=document.createElement("input");
  name.type="text";name.required=true;name.maxLength=160;name.value=row.kind==="movie"?row.title:row.series;
  year.type="number";year.min="1800";year.max="2100";year.placeholder=say("Year (optional)","Год (необязательно)");const knownYear=row.kind==="movie"?row.year:seriesEdition(row).year;if(knownYear)year.value=knownYear;
  name.setAttribute("aria-label",say("Title","Название"));year.setAttribute("aria-label",say("Year","Год"));
  const search=create("button","btn",say("Search","Поиск"));search.type="submit";
  const close=create("button","btn",say("Close","Закрыть"));close.type="button";
  const message=create("p","helper",say("Search the metadata engine and choose the correct title. For TV, this changes the entire series.","Найдите правильное название. Для телесериала изменяется весь сериал."));
  message.setAttribute("role","status");
  const results=create("div","dk-fix-match-results");let busy=false;
  async function directSeriesChoices(){if(row.kind!=="tv"||!artworkFinder?.searchSeries)return;const choices=await artworkFinder.searchSeries(name.value.trim(),year.value);for(const choice of choices){const b=create("button","btn",choice.title+(choice.year?" ("+choice.year+")":"")+" · TVmaze");b.type="button";b.onclick=async()=>{if(busy)return;setBusy(true);try{const entries=metadataMatchScope(row,await store.entries());if(!entries.length)throw Error("Series no longer indexed");for(const entry of entries)await store.updateMetadata(entry.id,{manualMatch:{providerIds:choice.providerIds,title:choice.title,year:choice.year}});await store.saveHierarchyMetadata(artId(row,true),choice,true);dialog.close();await refreshSingleMetadata(row,true);}catch(e){message.textContent="Could not save match: "+String(e.message||e);setBusy(false);}};results.append(b);}}
  const params={id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Series"};
  const setBusy=value=>{busy=value;search.disabled=value;close.disabled=value;name.disabled=value;year.disabled=value;for(const button of results.querySelectorAll("button"))button.disabled=value;};
  close.addEventListener("click",()=>{if(!busy)dialog.close();});
  dialog.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
  dialog.addEventListener("close",()=>dialog.remove());
  form.append(name,year,search,close);dialog.append(title,form,message,results);document.body.append(dialog);dialog.showModal();
  form.addEventListener("submit",async event=>{
    event.preventDefault();if(busy)return;results.replaceChildren();setBusy(true);message.textContent=say("Searching…","Поиск…");
    try{
      if(row.kind==="tv"){await directSeriesChoices();}
      let data={choices:[]};try{data=await jfCall("search",{...params,name:name.value.trim(),year:year.value});}catch(e){if(!results.children.length)throw e;}
      for(const choice of data.choices||[]){
        const button=create("button","btn",choice.name+(choice.year?" ("+choice.year+")":""));button.type="button";
        button.addEventListener("click",async()=>{
          if(busy)return;setBusy(true);message.textContent=say("Applying match…","Применение совпадения…");
          try{
            const applied=await jfCall("apply",{...params,ticket:choice.ticket});
            if(!applied.applied)throw Error("Match not applied");
            const rows=metadataMatchScope(row,await store.entries());if(!rows.length)throw Error("Title no longer indexed");
            for(const entry of rows){
              await store.updateMetadata(entry.id,{manualMatch:{providerIds:applied.providerIds,title:choice.name,year:choice.year}});
              artAttempted.delete(artId(entry));titleAttempted.delete(entry.id);
            }
            artAttempted.delete(artId(row,true));jfRevision++;
            setBusy(false);dialog.close();await refreshSingleMetadata(row,row.kind==="tv");
          }catch(_){message.textContent=say("Could not apply match. Search again or wait for the metadata scan.","Не удалось применить совпадение. Повторите поиск или дождитесь завершения сканирования.");setBusy(false);}
        });
        results.append(button);
      }
      message.textContent=results.children.length?say("Select the correct match.","Выберите правильное совпадение."):say("No matches found.","Совпадений не найдено.");
    }catch(_){message.textContent=say("Private metadata engine is not ready or the item is not indexed yet.","Служба метаданных не готова или запись ещё не проиндексирована.");}
    finally{setBusy(false);}
  });
}

function localEditDialog(title){
  const dialog=document.createElement("dialog");dialog.className="dk-movie-details dk-local-edit";
  dialog.append(create("h2",null,title));
  const message=create("p","helper");message.setAttribute("role","status");
  const close=create("button","btn",say("Close","Закрыть"));close.type="button";
  close.addEventListener("click",()=>dialog.close());
  dialog.addEventListener("close",()=>dialog.remove());
  document.body.append(dialog);return {dialog,message,close};
}
async function reclassifyDialog(){
 const row=contextRow,seriesOnly=contextSeries;hideContextMenu();if(!row||seriesOnly||scanning||maintaining)return;
 const kind=row.kind==="tv"?"movie":"tv";
 const {dialog,message,close}=localEditDialog(kind==="movie"?say("Move to Movies","Перенести в фильмы"):say("Move to TV Shows","Перенести в сериалы"));
 const form=document.createElement("form");
 const note=create("p","helper",say("Only the library category changes. Your video file, artwork and playback history stay in place.","Изменится только категория библиотеки. Видеофайл, обложка и история просмотра сохранятся."));
 form.append(note);
 const field=(label,value,type="text")=>{const wrapper=create("label",null,label),node=document.createElement("input");node.type=type;node.value=value??"";wrapper.append(node);form.append(wrapper);return node;};
 const known=store.knownFeatureSpecial(row.filename,row.relative);
 const title=field(kind==="movie"?say("Movie title","Название фильма"):say("Series title","Название сериала"),kind==="movie"?(known?.title||row.episodeTitle||row.filename.replace(/\.[^.]+$/,"")):row.title);
 title.required=true;title.maxLength=180;
 const year=field(say("Year (optional)","Год (необязательно)"),known?.year||row.year,"number");year.min="1800";year.max="2100";year.step="1";
 let season,episode,episodeTitle;
 if(kind==="tv"){
  season=field(say("Season number","Номер сезона"),"","number");season.required=true;season.min="0";season.max="99";season.step="1";
  episode=field(say("Episode number","Номер серии"),"","number");episode.required=true;episode.min="1";episode.max="999";episode.step="1";
  episodeTitle=field(say("Episode title (optional)","Название серии (необязательно)"),"");episodeTitle.maxLength=180;
 }
 const save=create("button","btn",say("Save classification","Сохранить категорию"));save.type="submit";
 form.append(save,close);dialog.append(form,message);
 form.addEventListener("submit",async event=>{event.preventDefault();save.disabled=true;try{
  if(scanning||maintaining||!await store.reclassifyNative(row.id,{kind,title:title.value,year:year.value,season:season?.value,episode:episode?.value,episodeTitle:episodeTitle?.value}))throw Error();
  dialog.close();await render();
 }catch(_){message.textContent=say("Could not change the category.","Не удалось изменить категорию.");save.disabled=false;}});
 dialog.showModal();
}
const advancedMetadataFields=[
 ["description","Description","Описание","textarea"],
 ["originalTitle","Original title","Оригинальное название","text"],
 ["alternativeTitles","Alternative titles (comma-separated)","Другие названия (через запятую)","text"],
 ["studios","Studios (comma-separated)","Студии (через запятую)","text"],
 ["countries","Countries (comma-separated)","Страны (через запятую)","text"],
 ["releaseDate","Release date","Дата выпуска","date"],
 ["officialRating","Age rating","Возрастной рейтинг","text"],
 ["rating","Audience rating (0–10)","Оценка зрителей (0–10)","rating"],
 ["genres","Genres (comma-separated)","Жанры (через запятую)","text"]
];
function metadataEditor(form,record,initialLocks,includeYear){
 const fields={},locks={};
 const lockTools=create("div","dk-library-filter-form"),lockCount=create("span","helper");
 const paintLocks=()=>{lockCount.textContent=Object.values(locks).filter(n=>n.checked).length+" / "+Object.keys(locks).length+" fields protected";};
 lockTools.append(cinemaButton("Lock all fields","Lock all fields",()=>{for(const n of Object.values(locks))n.checked=true;paintLocks();}),cinemaButton("Unlock all fields","Unlock all fields",()=>{for(const n of Object.values(locks))n.checked=false;paintLocks();}),lockCount);form.append(lockTools);
 function add(key,en,ru,value,type){
  const row=create("div","dk-meta-edit-row"),label=create("label",null,say(en,ru)),node=create(type==="textarea"?"textarea":"input");
  if(type!=="textarea")node.type=type==="rating"?"number":type;
  if(type==="rating"){node.min="0";node.max="10";node.step="0.1";}
  if(type==="number"){node.min="1800";node.max="2100";}
  if(type==="textarea"){node.maxLength=6000;node.rows=5;}else if(type==="text")node.maxLength=key==="title"?180:5000;
  node.value=Array.isArray(value)?value.join(", "):value??"";
  if(key==="title")node.required=true;
  label.append(node);
  const lockLabel=create("label","dk-meta-lock"),lock=create("input");lock.type="checkbox";lock.checked=!!initialLocks?.[key];lockLabel.append(lock,create("span",null,say("Lock","Защитить")));
  lock.setAttribute("aria-label",say("Lock "+en,"Защитить: "+ru));
  node.addEventListener("input",()=>{lock.checked=true;paintLocks();});lock.addEventListener("change",paintLocks);
  row.append(label,lockLabel);form.append(row);fields[key]=node;locks[key]=lock;
 }
 form.append(create("p","helper",say("Editing a field locks it automatically. Uncheck Lock to allow future provider refreshes. Only checked fields are protected.","При изменении поля защита включается автоматически. Снимите отметку, чтобы разрешить обновление из источника. Защищены только отмеченные поля.")));
 add("title","Title","Название",record.title,"text");
 if(includeYear)add("year","Year","Год",record.year,"number");
 for(const [key,en,ru,type] of advancedMetadataFields)add(key,en,ru,record.details?.[key],type);paintLocks();
 const translated=create("details","dk-localized-fields");translated.append(create("summary",null,say("English and Russian metadata","Английские и русские метаданные")));
 translated.append(create("p","helper",say("Optional local translations. The selected interface language uses its saved text. Blank fields use source metadata; nothing is automatically translated.","Необязательные локальные переводы. Для выбранного языка используются сохранённые тексты. Пустые поля используют исходные метаданные; автоматический перевод не выполняется.")));
 const translations={};
 for(const [code,label] of [["en",say("English","Английский")],["ru",say("Russian","Русский")]]){
  const block=create("fieldset","dk-localized-fieldset");block.append(create("legend",null,label));translations[code]={};
  for(const [key,en,ru,tag,max] of [["title","Title","Название","input",180],["description","Description","Описание","textarea",6000]]){
   const wrap=create("label",null,say(en,ru)),node=create(tag);node.value=record.localizations?.[code]?.[key]||"";node.maxLength=max;node.lang=code;if(tag==="textarea")node.rows=4;wrap.append(node);block.append(wrap);translations[code][key]=node;
  }
  translated.append(block);
 }
 form.append(translated);
 return ()=>{const detailValues={};for(const [key] of advancedMetadataFields)detailValues[key]=fields[key].value;
  return {title:fields.title.value.trim(),year:fields.year?.value||null,description:detailValues.description,details:detailValues,localizations:Object.fromEntries(Object.entries(translations).map(([code,fields])=>[code,{title:fields.title.value,description:fields.description.value}])),locks:Object.fromEntries(Object.entries(locks).map(([key,n])=>[key,n.checked]))};
 };
}
function parseLocalNfo(source,kind){
 if(typeof source!=="string"||source.length>262144||/<!\s*(DOCTYPE|ENTITY)/i.test(source))throw Error("Unsupported NFO document");
 const doc=new DOMParser().parseFromString(source,"application/xml"),root=doc.documentElement;
 if(doc.querySelector("parsererror")||root.localName!==(kind==="movie"?"movie":"episodedetails"))throw Error("NFO media type or XML is invalid");
 const values=tag=>Array.from(root.children).filter(n=>n.localName===tag).map(n=>n.textContent.trim()).filter(Boolean);
 const one=tag=>values(tag)[0]||"";
 const result={title:one("title").slice(0,180),year:Number(one("year"))||null,details:{}};
 for(const [key,tag] of [["description","plot"],["originalTitle","originaltitle"],["releaseDate","premiered"],["officialRating","mpaa"],["rating","rating"]]){const v=one(tag);if(v)result.details[key]=v;}
 for(const [key,tag] of [["genres","genre"],["studios","studio"],["countries","country"]]){const v=values(tag);if(v.length)result.details[key]=v.join(", ");}
 if(!result.title)throw Error("NFO has no title");return result;
}
function serializeLocalNfo(row){
 const doc=document.implementation.createDocument("",row.kind==="movie"?"movie":"episodedetails",null),root=doc.documentElement;
 const add=(tag,value)=>{if(value===undefined||value===null||value==="")return;const n=doc.createElement(tag);n.textContent=String(value);root.append(n);};
 const d=row.kind==="movie"?row.movieDetails||{}:{...row.episodeDetails,description:row.episodeDescription||row.episodeDetails?.description};
 add("title",row.kind==="movie"?row.title:row.episodeTitle||row.title);add("year",row.year);if(row.kind==="tv"){add("showtitle",row.series);add("season",row.season);add("episode",row.episode);}
 for(const [key,tag] of [["description","plot"],["originalTitle","originaltitle"],["releaseDate","premiered"],["officialRating","mpaa"],["rating","rating"]])add(tag,d[key]);
 for(const [key,tag] of [["genres","genre"],["studios","studio"],["countries","country"]])for(const v of Array.isArray(d[key])?d[key]:String(d[key]||"").split(","))add(tag,String(v).trim());
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc)+"\n";
}
async function localSidecarDialog(){
 const selected=contextRow,series=contextSeries;hideContextMenu();if(!selected||series||!nativeBridge?.sidecarMetadata||scanning||maintaining)return;
 const {dialog,message,close}=localEditDialog("Local Metadata & Artwork");
 dialog.append(create("p","helper","Import same-name .nfo metadata or local poster artwork. Export creates new files beside the video and never overwrites existing files."));
 const buttons=[];
 const add=(label,action)=>{const b=create("button","btn",label);b.type="button";b.onclick=async()=>{buttons.forEach(x=>x.disabled=true);try{if(scanning||maintaining)throw Error("Stop the current maintenance operation first.");const row=await store.item(selected.id);if(!row||row.missing||row.unavailable)throw Error("Media unavailable");message.textContent=await action(row)||"Cancelled."; }catch(e){message.textContent=e.code==="EEXIST"?"Sidecar already exists. Nothing was overwritten.":String(e.message||e);}finally{buttons.forEach(x=>x.disabled=false);}};buttons.push(b);dialog.append(b);};
 add("Import NFO",async row=>{const source=await nativeBridge.sidecarMetadata(row.id,row.nativePath,"read");if(!source)return "No same-name NFO found.";const data=parseLocalNfo(source,row.kind);if(!confirm("Import and lock the NFO fields for "+data.title+"?"))return null;const old=row.kind==="movie"?row.movieDetails||{}:{...row.episodeDetails,description:row.episodeDescription||row.episodeDetails?.description};const fields={...old,...data.details};for(const k of ["genres","studios","countries","alternativeTitles"])if(Array.isArray(fields[k]))fields[k]=fields[k].join(", ");const locks={...row.manualFields,title:true,...(row.kind==="movie"&&data.year?{year:true}:{}),...Object.fromEntries(Object.keys(data.details).map(k=>[k,true]))};if(!await store.editLocalMetadata(row.id,{title:data.title,year:data.year||row.year,description:fields.description,details:fields,locks}))throw Error("Could not save NFO metadata");await render();return "NFO imported; imported fields protected.";});
 add("Import Local Artwork",async row=>{const picture=await nativeBridge.localCover(row.id,row.nativePath,false,row.kind);if(!picture?.bytes)return "No supported local artwork found.";if(!confirm("Use this local artwork as the protected poster?"))return null;const blob=new Blob([picture.bytes],{type:picture.mime});if(!await store.saveArtwork(artId(row),blob,"Local sidecar",true))throw Error("Could not save artwork");return "Local artwork imported.";});
 add("Export NFO",async row=>{const name=await nativeBridge.sidecarMetadata(row.id,row.nativePath,"write-nfo",serializeLocalNfo(row));return name?"Created "+name:null;});
 add("Export Artwork",async row=>{const art=await store.artwork(artId(row));if(!art?.blob)return "No cached artwork to export.";const name=await nativeBridge.sidecarMetadata(row.id,row.nativePath,"write-art",{mime:art.blob.type,bytes:new Uint8Array(await art.blob.arrayBuffer())});return name?"Created "+name:null;});
 dialog.append(close,message);dialog.showModal();
}
async function editMetadataDialog(row=contextRow,series=contextSeries){
 hideContextMenu();if(!row)return;
 if(series){await editHierarchyDialog(row,"series");return;}
 const latest=await store.item(row.id)||row;
 const {dialog,message,close}=localEditDialog(say("Edit Metadata","Редактировать метаданные"));
 const form=document.createElement("form");
 const values=metadataEditor(form,{title:latest.kind==="movie"?latest.title:latest.episodeTitle,year:latest.year,localizations:latest.localizations,details:latest.kind==="movie"?latest.movieDetails:{...latest.episodeDetails,description:latest.episodeDescription}},latest.manualFields,latest.kind==="movie");
 const save=create("button","btn",say("Save Metadata","Сохранить метаданные"));save.type="submit";
 const unlock=create("button","btn",say("Unlock All","Снять всю защиту"));unlock.type="button";unlock.disabled=!latest.manualFields;
 form.append(save,unlock,close);dialog.append(form,message);
 form.addEventListener("submit",async event=>{event.preventDefault();save.disabled=true;try{if(!await store.editLocalMetadata(latest.id,values()))throw Error();dialog.close();await render();}catch(_){message.textContent=say("Could not save metadata.","Не удалось сохранить метаданные.");save.disabled=false;}});
 unlock.addEventListener("click",async()=>{try{await store.editLocalMetadata(latest.id,{},true);dialog.close();await render();}catch(_){message.textContent=say("Could not unlock fields.","Не удалось разблокировать поля.");}});
 dialog.showModal();
}
function attachOnlineArtworkGallery(dialog,row,scope,select,isBusy,backdropOnly=false){
  const panel=create("section","dk-online-art");
  const heading=create("h3",null,say("Online Artwork","Обложки из интернета"));
  const filter=document.createElement("select");
  filter.setAttribute("aria-label",say("Artwork type","Тип изображения"));
  for(const [value,en,ru] of [["Primary","Posters","Обложки"],["Backdrop","Backgrounds","Фоновые изображения"],["Thumb","Thumbnails","Миниатюры"]]){
    if(backdropOnly&&value!=="Backdrop")continue;
    const opt=create("option",null,say(en,ru));opt.value=value;filter.append(opt);
  }
  if(!backdropOnly&&row.kind==="tv"&&scope==="item")filter.value="Thumb";
  const load=create("button","btn",say("Browse online","Найти в интернете"));load.type="button";
  const prev=create("button","btn",say("Previous","Назад"));prev.type="button";prev.disabled=true;
  const next=create("button","btn",say("Next","Далее"));next.type="button";next.disabled=true;
  const controls=create("div","dk-art-options");controls.append(filter,load,prev,next);
  const status=create("p","helper");status.setAttribute("role","status");
  const grid=create("div","dk-online-art-grid");
  panel.append(heading,controls,status,grid);
  const params={id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Episode",scope};
  let epoch=0,current=0,nextIndex=0,hasNext=false,loading=false,choosing=false,urls=[];
  const clear=()=>{for(const u of urls)URL.revokeObjectURL(u);urls=[];grid.replaceChildren();};
  const valid=revision=>dialog.open&&revision===epoch;
  const sync=()=>{load.disabled=loading||choosing;filter.disabled=choosing||isBusy();prev.disabled=loading||choosing||current===0;next.disabled=loading||choosing||!hasNext;};
  const requestImage=async(ticket,preview)=>{
    const url="dk-jellyfin://catalog/gallery-image?"+new URLSearchParams({...params,ticket,preview:preview?"1":"0"});
    const r=await nativeBridge.metadataRequest(url,"image");
    if(!r.ok||!/^image\/(jpeg|png|webp)$/.test(r.mime))throw Error("Image unavailable");
    return new Blob([r.bytes],{type:r.mime});
  };
  async function browse(start){
    if(isBusy()||choosing)return;
    const revision=++epoch;clear();grid.dataset.aspect=artworkGalleryAspect(filter.value);loading=true;current=start;hasNext=false;sync();
    status.textContent=say("Searching artwork…","Поиск изображений…");
    try{
      const data=await jfCall("gallery",{...params,image:filter.value,start});
      if(!valid(revision))return;
      const cards=[];
      for(const item of data.choices||[]){
        const card=create("button","btn dk-online-art-card");card.type="button";
        const image=create("img");image.alt="";image.hidden=true;
        const label=create("span",null,[item.width&&item.height?item.width+" × "+item.height:"",item.language||""].filter(Boolean).join(" · ")||say("Image","Изображение"));
        card.append(image,label);grid.append(card);cards.push({item,card,image});
        card.addEventListener("click",async()=>{
          if(choosing||isBusy()||!valid(revision))return;
          choosing=true;sync();status.textContent=say("Loading selected artwork…","Загрузка выбранного изображения…");
          try{const blob=await requestImage(item.ticket,false);if(valid(revision)){const accepted=await select(blob,"Online "+filter.options[filter.selectedIndex].textContent);if(valid(revision)&&accepted){for(const c of cards)c.card.setAttribute("aria-pressed",String(c.card===card));status.textContent="Selected. Save artwork to apply.";}else if(valid(revision))status.textContent="Image was not selected. Check the replacement preview."; }}
          catch(_){if(valid(revision))status.textContent=say("Image unavailable or too large. Choose another image.","Изображение недоступно или слишком велико. Выберите другое.");}
          finally{choosing=false;sync();}
        });
      }
      nextIndex=data.next;hasNext=!!data.hasNext;
      status.textContent=cards.length?say("Choose an image to preview and save.","Выберите изображение для просмотра и сохранения."):say("No supported artwork found on this page.","На этой странице нет поддерживаемых изображений.");
      // Sequential thumbnails avoid competing with normal library lookups.
      void (async()=>{for(const {item,image} of cards){
        if(!valid(revision))break;
        try{const blob=await requestImage(item.ticket,true);if(!valid(revision))break;const u=URL.createObjectURL(blob);urls.push(u);image.src=u;image.hidden=false;}catch(_){}
      }})();
    }catch(_){if(valid(revision))status.textContent=say("Online artwork unavailable. Check the metadata engine and its providers.","Обложки недоступны. Проверьте службу метаданных и её источники.");}
    finally{if(valid(revision)){loading=false;sync();}}
  }
  load.addEventListener("click",()=>void browse(0));
  filter.addEventListener("change",()=>void browse(0));
  prev.addEventListener("click",()=>void browse(Math.max(0,current-12)));
  next.addEventListener("click",()=>void browse(nextIndex));
  dialog.addEventListener("close",()=>{epoch++;clear();});
  return panel;
}


function artworkCandidateSize(blob){
 return !!blob&&Number.isFinite(blob.size)&&blob.size>0&&blob.size<=3*1024*1024&&/^image\/(jpeg|png|webp)$/i.test(blob.type||"");
}
async function inspectArtworkCandidate(blob){
 if(!artworkCandidateSize(blob))return null;
 try{const bitmap=await createImageBitmap(blob);try{const {width,height}=bitmap;if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>8192||height>8192)return null;return {width,height,size:blob.size,type:blob.type};}finally{bitmap.close();}}catch(_){return null;}
}
function artworkCandidateLabel(info){
 return info?info.width+" × "+info.height+" · "+Math.max(1,Math.round(info.size/1024))+" KB · "+info.type.replace(/^image\//,"").toUpperCase():"";
}
function artworkGalleryAspect(kind){return kind==="Backdrop"||kind==="Thumb"?"wide":"portrait";}
async function chooseArtworkDialog(target=null,scope=null,backdropOnly=false){
  const row=target||contextRow,series=scope==="series"||(!target&&contextSeries);hideContextMenu();if(!row)return;
  const resolvedScope=scope||(series?"series":"item"),id=backdropOnly?backdropKey(row,series?"series":"item"):scope==="season"?hierarchyKey(row,"season"):artId(row,series);
  const {dialog,message,close}=localEditDialog(backdropOnly?"Choose Background":"Choose Artwork");
  dialog.classList.add("dk-art-comparison-dialog");
  const comparison=create("div","dk-art-comparison"),oldPanel=create("section","dk-art-comparison-panel"),newPanel=create("section","dk-art-comparison-panel");
  const current=create("img","dk-art-preview"),preview=create("img","dk-art-preview"),oldMeta=create("p","helper","Reading cached artwork…"),newMeta=create("p","helper","No replacement selected.");
  current.alt="Current artwork";preview.alt="Replacement artwork";current.hidden=preview.hidden=true;
  oldPanel.append(create("h3",null,"Current artwork"),current,oldMeta);newPanel.append(create("h3",null,"Replacement"),preview,newMeta);comparison.append(oldPanel,newPanel);
  let blob=null,objectURL=null,currentURL=null,busy=false,revision=0,closed=false,dragDepth=0;
  const source=create("input");source.type="file";source.accept="image/jpeg,image/png,image/webp";source.setAttribute("aria-label","Choose local image");
  const choices=create("div","dk-art-options"),save=create("button","btn","Save artwork"),discard=create("button","btn","Discard replacement"),reset=create("button","btn","Restore automatic artwork");
  save.type=discard.type=reset.type="button";save.disabled=discard.disabled=true;
  const drop=create("div","dk-art-dropzone");drop.append(create("p",null,"Choose or drop a JPEG, PNG or WebP image (up to 3 MB)."),source);
  const setBusy=value=>{busy=value;for(const button of choices.querySelectorAll("button"))button.disabled=value;source.disabled=close.disabled=reset.disabled=value;save.disabled=discard.disabled=value||!blob;};
  function clearSelection(){revision++;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;blob=null;preview.removeAttribute("src");preview.hidden=true;source.value="";newMeta.textContent="No replacement selected.";save.disabled=discard.disabled=true;}
  async function select(next,credit="Local image"){
   const n=++revision;const info=await inspectArtworkCandidate(next);
   if(closed||!dialog.open||n!==revision)return false;
   if(!info){message.textContent="Unsupported, damaged or oversized image. Choose a JPEG, PNG or WebP up to 3 MB and 8192 pixels per side.";return false;}
   if(objectURL)URL.revokeObjectURL(objectURL);blob=next;objectURL=URL.createObjectURL(blob);preview.src=objectURL;preview.hidden=false;newMeta.textContent=credit+" · "+artworkCandidateLabel(info);save.disabled=discard.disabled=busy;message.textContent="Replacement selected. Save to apply it.";return true;
  }
  dialog.addEventListener("close",()=>{closed=true;revision++;if(objectURL)URL.revokeObjectURL(objectURL);if(currentURL)URL.revokeObjectURL(currentURL);});
  dialog.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
  discard.onclick=()=>{if(!busy){clearSelection();message.textContent="Replacement discarded. Current artwork is unchanged.";}};
  source.onchange=()=>{const file=source.files?.[0];if(file&&!busy)void select(file,"Local image");};
  drop.addEventListener("dragenter",e=>{e.preventDefault();if(!busy){dragDepth++;drop.classList.add("dk-art-drop-active");}});
  drop.addEventListener("dragover",e=>{e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect=busy?"none":"copy";});
  drop.addEventListener("dragleave",()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)drop.classList.remove("dk-art-drop-active");});
  drop.addEventListener("drop",e=>{e.preventDefault();dragDepth=0;drop.classList.remove("dk-art-drop-active");if(!busy&&e.dataTransfer?.files.length===1)void select(e.dataTransfer.files[0],"Local image");else if(!busy)message.textContent="Drop one image at a time.";});
  if(nativeBridge?.metadataRequest){
   for(const [kind,label] of [["Primary","Provider poster"],["Backdrop","Provider background"],["Thumb","Provider thumbnail"]]){
    if(backdropOnly&&kind!=="Backdrop")continue;
    const button=create("button","btn",label);button.type="button";choices.append(button);
    button.onclick=async()=>{if(busy)return;setBusy(true);try{const url="dk-jellyfin://catalog/item?"+new URLSearchParams({id:row.id,path:row.nativePath,type:row.kind==="movie"?"Movie":"Episode",series:series?"1":"0",scope:resolvedScope,image:kind});const result=await nativeBridge.metadataRequest(url,"image");if(!result.ok)throw Error();await select(new Blob([result.bytes],{type:result.mime}),label);}catch(_){message.textContent="This image is not available from the metadata engine.";}finally{if(!closed)setBusy(false);}};
   }
  }
  save.onclick=async()=>{if(!blob||busy)return;setBusy(true);const chosen=blob;try{while(activeArtwork.has(id)||backdropPending.has(id))await new Promise(resolve=>setTimeout(resolve,80));if(!await store.saveArtwork(id,chosen,"Manual",true))throw Error();forgetMemoryArtwork(id);if(backdropOnly)invalidateBackdrop(id);dialog.close();await render();}catch(_){if(!closed){message.textContent="Could not save artwork.";setBusy(false);}}};
  reset.onclick=async()=>{if(busy||!confirm("Restore automatic artwork? The current saved image will be removed; your media files are unchanged."))return;setBusy(true);try{while(activeArtwork.has(id)||backdropPending.has(id))await new Promise(resolve=>setTimeout(resolve,80));await store.removeArtwork(id);forgetMemoryArtwork(id);artAttempted.delete(id);jfChecked.delete(id);if(backdropOnly)invalidateBackdrop(id);dialog.close();await render();}catch(_){if(!closed){message.textContent="Could not restore automatic artwork.";setBusy(false);}}};
  const actions=create("div","dk-art-options");actions.append(save,discard,reset,close);
  dialog.append(create("p","helper",backdropOnly?"Choose a background for this title. Its poster is independent.":"Choose artwork for this title. Changes are stored locally and protected against automatic refresh."),comparison,drop,choices,message,actions);
  if(nativeBridge?.metadataRequest)dialog.append(attachOnlineArtworkGallery(dialog,row,resolvedScope,select,()=>busy,backdropOnly));
  dialog.showModal();
  try{const cached=await store.artwork(id);if(closed||!dialog.open)return;if(!cached?.blob){oldMeta.textContent="No cached artwork.";return;}const info=await inspectArtworkCandidate(cached.blob);if(closed||!dialog.open)return;if(!info){oldMeta.textContent="Cached artwork could not be previewed.";return;}currentURL=URL.createObjectURL(cached.blob);current.src=currentURL;current.hidden=false;oldMeta.textContent=(cached.manual?"Protected manual artwork":cached.credit||"Automatic artwork")+" · "+artworkCandidateLabel(info);}catch(_){if(!closed)oldMeta.textContent="Cached artwork unavailable.";}
}

const hierarchyKey=(row,scope)=>scope==="season"?"tv-season:"+seriesIdentity(row)+":"+row.season:artId(row,true);
const tvRepresentative=(scope)=>catalogueSeries(selectedSeries).find(row=>!row.missing&&!row.unavailable&&(scope!=="season"||row.season===selectedSeason));
async function tvRecord(row,scope,force=false){
  const latest=await store.item(row.id)||row;
  const key=scope==="item"?null:hierarchyKey(row,scope);
  const cached=key?await store.hierarchyMetadata(key):null;
  if(cached?.record&&!force)return cached.record;
  const local=scope==="item"?{title:latest.episodeTitle||formatCode(latest),localizations:latest.localizations,details:{...latest.episodeDetails,description:latest.episodeDescription||latest.episodeDetails?.description||""}}:cached?.record||{title:scope==="series"?row.series:say("Season "+row.season,"Сезон "+row.season),details:{}};
  if(!nativeBridge?.metadataRequest)return local;
  try{
    const response=await jfCall("item",{id:row.id,path:row.nativePath,type:"Episode",scope,force:force?"1":"0"});
    if(!response?.title)return local;
    if(key){await store.saveHierarchyMetadata(key,response);return (await store.hierarchyMetadata(key))?.record||response;}
    await store.updateMetadata(row.id,{episodeTitle:response.title,episodeDetails:response.details,jellyfinIdentity:response.identity});
    const saved=await store.item(row.id);
    return {...response,title:saved?.episodeTitle||response.title,localizations:saved?.localizations,details:{...response.details,...saved?.episodeDetails,description:saved?.episodeDescription??response.details?.description}};
  }catch(_){return local;}
}
async function showTVDetails(row,scope){
  const {dialog,message,close}=localEditDialog(scope==="series"?say("Series Details","О сериале"):scope==="season"?say("Season Details","О сезоне"):say("Episode Details","О серии"));
  const image=create("img","dk-art-preview");image.alt="";image.hidden=true;
  let url=null;
  dialog.addEventListener("close",()=>{if(url)URL.revokeObjectURL(url);});
  const heading=create("h3"),description=create("p"),fields=create("dl");
  message.textContent=say("Loading metadata…","Загрузка метаданных…");
  heading.textContent=scope==="item"?displaySeriesName(row)+" · "+formatCode(row)+" · "+localized(row,"title",row.episodeTitle||row.filename):displaySeriesName(row);
  description.textContent=scope==="item"?localized(row,"description",row.episodeDetails?.description||row.episodeDescription||""):"";
  dialog.append(image,heading);if(scope==="item")dialog.append(mediaDetailActions(dialog,row));else if(scope==="series")dialog.append(watchLaterButton(row,true),cinemaButton("Add series to playlist","Add series to playlist",()=>openMediaPlaylists(row,true)));dialog.append(cinemaButton("Watch Series Trailer","Watch Series Trailer",()=>showCinemaTrailer(previewTitle(row))),description,fields,message,close);dialog.showModal();
  const cached=await store.artwork(scope==="item"?artId(row):hierarchyKey(row,scope));
  let blob=cached?.blob;
  if(!blob&&nativeBridge?.metadataRequest){
    try{const r=await nativeBridge.metadataRequest("dk-jellyfin://catalog/item?"+new URLSearchParams({id:row.id,path:row.nativePath,type:"Episode",scope,image:"Primary"}),"image");if(r.ok){blob=new Blob([r.bytes],{type:r.mime});await store.saveArtwork(scope==="item"?artId(row):hierarchyKey(row,scope),blob,"Jellyfin");}}catch(_){}
  }
  if(!dialog.open)return;
  if(blob){url=URL.createObjectURL(blob);image.src=url;image.hidden=false;}
  const data=localizedRecord(await tvRecord(row,scope,false));if(!dialog.open)return;
  heading.textContent=data.title+(data.year?" ("+data.year+")":"");
  description.textContent=data.details?.description||say("No description available.","Описание недоступно.");
  const add=(label,value)=>{if(value)fields.append(create("dt",null,label),create("dd",null,String(value)));};
  add(say("Genre","Жанр"),data.details?.genres?.join(", "));
  add(say("Cast","В ролях"),data.details?.cast?.join(", "));
  add(say("Director","Режиссёр"),data.details?.directors?.join(", "));
  add(say("Rating","Рейтинг"),data.details?.rating);
  add(say("Original title","Оригинальное название"),data.details?.originalTitle);
  add(say("Alternative titles","Другие названия"),data.details?.alternativeTitles?.join(", "));
  add(say("Studios","Студии"),data.details?.studios?.join(", "));
  add(say("Countries","Страны"),data.details?.countries?.join(", "));
  add(say("Release date","Дата выпуска"),data.details?.releaseDate);
  add(say("Age rating","Возрастной рейтинг"),data.details?.officialRating);

  if(scope==="item"){add(say("Series","Сериал"),displaySeriesName(row));add(say("Episode","Серия"),formatCode(row));add(say("Format","Формат"),String(row.filename||"").split(".").pop()?.toUpperCase());add(say("Runtime","Продолжительность"),data.details?.runtime?data.details.runtime+say(" min"," мин"):null);if(nativeBridge?.fileInfo)void nativeBridge.fileInfo(row.id,row.nativePath).then(info=>{if(!dialog.open||info?.probeStatus!=="ok")return;const streams=Array.isArray(info.streams)?info.streams:[],v=streams.find(s=>s.codec_type==="video");if(v?.width&&v?.height)add(say("Resolution","Разрешение"),v.width+" × "+v.height);add(say("Audio tracks","Звуковые дорожки"),String(streams.filter(s=>s.codec_type==="audio").length));add(say("Subtitle tracks","Дорожки субтитров"),String(streams.filter(s=>s.codec_type==="subtitle").length));}).catch(()=>{}); }
  const tvTitle=scope==="item"?displaySeriesName(row):data.title;
  fields.after(cinemaReferenceLinks(tvTitle,data.year||row.year,"series",
   data.providerIds?.Imdb||row.manualMatch?.providerIds?.Imdb||row.jellyfinIdentity?.providerIds?.Imdb||""));
  fields.after(personCreditsPanel(dialog,row,scope,data.details?.people));
  message.textContent="";
}
async function editHierarchyDialog(row,scope){
 const key=hierarchyKey(row,scope),data=await tvRecord(row,scope),prior=await store.hierarchyMetadata(key);
 const {dialog,message,close}=localEditDialog(scope==="season"?say("Edit Season Metadata","Редактировать сведения о сезоне"):say("Edit Series Metadata","Редактировать сведения о сериале"));
 const form=document.createElement("form");
 const values=metadataEditor(form,data,prior?.manualFields??(prior?.manual?{title:true,year:true,description:true}:{}),true);
 const save=create("button","btn",say("Save Metadata","Сохранить метаданные"));save.type="submit";
 const unlock=create("button","btn",say("Unlock All","Снять всю защиту"));unlock.type="button";unlock.disabled=!prior?.manual&&!prior?.manualFields;
 form.append(save,unlock,close);dialog.append(form,message);
 form.addEventListener("submit",async event=>{event.preventDefault();save.disabled=true;try{const v=values();if(!await store.saveHierarchyMetadata(key,{...data,title:v.title,year:Number(v.year)||null,localizations:v.localizations,details:{...data.details,...v.details}},v.locks))throw Error();dialog.close();await render();}catch(_){message.textContent=say("Could not save metadata.","Не удалось сохранить метаданные.");save.disabled=false;}});
 unlock.addEventListener("click",async()=>{try{await store.saveHierarchyMetadata(key,null,false,true);dialog.close();await render();}catch(_){message.textContent=say("Could not unlock fields.","Не удалось разблокировать поля.");}});
 dialog.showModal();
}
let hierarchyRender=0;
async function displayHierarchy(){
  const revision=++hierarchyRender,show=tvRepresentative("series"),season=tvRepresentative("season"),seriesName=selectedSeries,seasonNumber=selectedSeason;
  const summary=$("seriesMetadataSummary"),seasonSummary=$("seasonMetadataSummary");
  summary.textContent="";seasonSummary.textContent="";
  const valid=()=>revision===hierarchyRender&&selectedSeries===seriesName&&selectedSeason===seasonNumber;
  if(!show||!nativeBridge)return;
  void paintBackdrop($("seriesDetail"),show,"series");
  const seriesData=localizedRecord(await tvRecord(show,"series"));
  if(!valid())return;
  $("seriesTitle").textContent=seriesData.title||seriesName;
  summary.textContent=seriesData.details?.description||"";
  if(season){const data=localizedRecord(await tvRecord(season,"season"));if(valid())seasonSummary.textContent=data.details?.description||"";}
}


/* Cinema Home: existing catalog, playback, metadata and history; no new database. */
const cinemaTitle=r=>r.kind==="tv"?displaySeriesName(r):localized(r,"title",r.title);
const cinemaDetails=r=>r.kind==="tv"?(seriesMetadata.get(seriesIdentity(r))?.details||r.episodeDetails||{}):(r.movieDetails||{});
const cinemaGenres=r=>Array.isArray(cinemaDetails(r).genres)?cinemaDetails(r).genres.filter(g=>typeof g==="string"&&g.trim()):[];
const cinemaYear=r=>Number(r.kind==="tv"?(seriesEdition(r).year||seriesMetadata.get(seriesIdentity(r))?.year||r.year):r.year)||0;
const cinemaRating=r=>{const v=cinemaDetails(r).rating;return /^\d+(?:\.\d+)?(?:\s*\/\s*10)?$/.test(String(v||"").trim())?parseFloat(v):0;};
const cinemaEligible=r=>!/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(r.filename||"");
function uniqueSeries(rows){
 const result=new Map();for(const row of rows){const k=seriesIdentity(row);if(!result.has(k)||result.get(k).missing&&!row.missing)result.set(k,row);}return [...result.values()];
}
async function readSeriesMetadata(){
 const rows=uniqueSeries(all.filter(r=>r.kind==="tv")),next=new Map();
 const records=await store.hierarchyMetadataBatch(rows.map(r=>hierarchyKey(r,"series")));
 for(let i=0;i<rows.length;i++){const v=records[i]?.record;if(v)next.set(seriesIdentity(rows[i]),v);}
 seriesMetadata=next;facetRevision++;
}
function makeCinemaPredicate(f){
 const q=seriesKey(f.query),genre=seriesKey(f.genre),year=Number(f.year),rating=Number(f.rating),watched=f.watched;
 if(!q&&!f.genre&&!f.year&&!f.rating&&!watched)return ()=>true;
 return r=>{
  if(watched&&historyBucket(r)!==watched)return false;
  if(f.year&&cinemaYear(r)!==year)return false;
  if(f.rating&&cinemaRating(r)<rating)return false;
  if(f.genre&&!cinemaGenres(r).some(g=>seriesKey(g)===genre))return false;
  if(!q)return true;
  const d=cinemaDetails(r);
  return [cinemaTitle(r),r.title,r.series,r.episodeTitle,...localizedSearch(r),...localizedSearch(seriesMetadata.get(seriesIdentity(r))),d.originalTitle,...(Array.isArray(d.alternativeTitles)?d.alternativeTitles:[]),...cinemaGenres(r),...(Array.isArray(d.cast)?d.cast:[])].some(x=>seriesKey(x).includes(q));
 };
}
// Yield between slices, abandoning obsolete searches as soon as a new
// render takes ownership. No partial result is ever published.
async function cooperativeFilter(rows,predicate,isCurrent,yieldNow,batch=512){
 const result=[];
 for(let i=0;i<rows.length;i++){
  if(predicate(rows[i]))result.push(rows[i]);
  if((i+1)%batch===0&&i+1<rows.length){await yieldNow();if(!isCurrent())return null;}
 }
 return isCurrent()?result:null;
}
function matchesCinema(r){return makeCinemaPredicate(homeFilters)(r);}
async function filterCinema(rows,epoch,eligible=()=>true){
 const predicate=makeCinemaPredicate({...homeFilters});
 return cooperativeFilter(rows,row=>eligible(row)&&predicate(row),()=>epoch===renderEpoch,uiYield);
}
function sortCinema(rows){
 const s=homeFilters.sort;
 const keys=rows.map(row=>({row,title:cinemaTitle(row),value:s==="year"?cinemaYear(row):s==="rating"?cinemaRating(row):s==="played"?Number(row.lastPlayed)||0:0}));return keys.sort((a,b)=>(s==="reverse"?-nameSort(a.title,b.title):b.value-a.value)||nameSort(a.title,b.title)).map(x=>x.row);
}
function cinemaButton(en,ru,action,cls="btn"){
 const b=create("button",cls,say(en,ru));b.type="button";b.addEventListener("click",action);return b;
}
let featureId=null,featureTimer=null,featureEpoch=0,externalShowing=false,externalBusy=false;
let featureSlot=0,discoveryDisplayId=null,discoverSelection=null;
const discoveryIdentity=window.DKDiscoverIdentity;
const discoveryCache=new Map(),discovered=new Set();
function tuneDiscover(){
 if(!cinema)return;
 const old=document.getElementById("dkDiscoverTasteDialog");old?.remove();
 const dialog=create("dialog","dk-discover-taste-dialog");dialog.id="dkDiscoverTasteDialog";
 const heading=create("h2",null,"Tune Discover");
 const hint=create("p","dk-discover-taste-hint","Choose the decades and genres you want to see. Suggestions stay outside your own library.");
 const field=(text,input)=>{const wrap=create("label","dk-discover-taste-field");wrap.append(create("span",null,text),input);return wrap;};
 const period=create("select");
 for(const [value,label] of [["80s-early90s","1980–1994 (80s and early 90s)"],["80s","1980s"],["early90s","1990–1994"],["90s","1990s"],["70s","1970s"],["2000s","2000s"],["2010s","2010s"],["recent","2020–present"],["any","Any year"]]){
  const option=create("option",null,label);option.value=value;period.append(option);
 }
 period.value=discoverTaste.period;
 const frequency=create("select");
 for(const [value,label] of [[6,"Movies only"],[5,"Almost all movies"],[4,"Mostly movies"],[3,"Movies and some TV"],[2,"Balanced"],[1,"More TV shows"]]){
  const option=create("option",null,label);option.value=String(value);frequency.append(option);
 }
 frequency.value=String(discoverTaste.movies);
 const choices=create("div","dk-discover-genre-choices"),selected=new Set(discoverTaste.genres);
 for(const genre of discoverTasteApi?.genres||[]){
  const label=create("label","dk-discover-genre-option"),check=create("input");check.type="checkbox";check.checked=selected.has(genre);
  check.addEventListener("change",()=>{if(check.checked)selected.add(genre);else selected.delete(genre);});
  label.append(check,create("span",null,genre));choices.append(label);
 }
 const buttons=create("div","dk-discover-taste-actions");
 const close=cinemaButton("Cancel","Cancel",()=>dialog.close());
 const reset=cinemaButton("Reset","Reset",()=>{
  const defaults=discoverTasteApi?.defaults()||{period:"80s-early90s",genres:[],movies:4};
  period.value=defaults.period;frequency.value=String(defaults.movies);selected.clear();
  for(const check of choices.querySelectorAll("input"))check.checked=false;
 });
 const save=cinemaButton("Save preferences","Save preferences",()=>{
  discoverTaste=discoverTasteApi?.normalize({period:period.value,movies:Number(frequency.value),genres:[...selected]})||discoverTaste;
  try{localStorage.setItem(discoverTasteKey,JSON.stringify(discoverTaste));}catch(_){}
  discoveryCache.clear();discovered.clear();dialog.close();
  clearFeature();featureSlot=0;nextLocal();nextSuggestion(featureEpoch);
 });
 buttons.append(reset,close,save);
 dialog.append(heading,hint,field("Preferred years",period),field("Suggestions mix",frequency),create("h3",null,"Favourite genres (leave blank for all)"),choices,buttons);
 dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
 dialog.addEventListener("close",()=>dialog.remove());
 document.body.append(dialog);dialog.showModal();
}
function decorateDiscover(){
 if(!cinema||homePage!=="home")return;
 const {hero,discoverToggle,discoverChevron}=cinema;
 hero.querySelector(".dk-discover-top-controls")?.remove();
 if(!hero.querySelector(".dk-discover-menu")){
  const menu=cinemaButton("☰","☰",()=>tuneDiscover(),"btn dk-discover-menu");
  menu.title="Discover suggestion preferences";menu.setAttribute("aria-label","Discover suggestion preferences");
  Object.assign(menu.style,{position:"absolute",top:"10px",right:"10px",zIndex:"5",width:"36px",height:"34px",minHeight:"34px",padding:"0",display:"grid",placeItems:"center",fontSize:"20px",lineHeight:"1",background:"#233f65",color:"#fff",border:"1px solid #597391",borderRadius:"6px"});
  hero.append(menu);
 }
 hero.classList.remove("dk-discover-minimized");
 hero.hidden=discoverMinimized;
 discoverToggle.setAttribute("aria-expanded",String(!discoverMinimized));
 discoverChevron.textContent=discoverMinimized?"▸":"▾";
}
function openDiscoverDetails(chosen){
 if(!chosen||!Array.isArray(chosen.genres)){if(!cinema||homePage!=="home"||discoverMinimized||!discoverSelection)return;chosen=discoverSelection;}
 document.getElementById("dkDiscoverDetailsDialog")?.close();
 document.getElementById("dkDiscoverDetailsDialog")?.remove();
 const dialog=create("dialog","dk-discover-details-dialog");dialog.id="dkDiscoverDetailsDialog";
 dialog.setAttribute("aria-label","Discover: "+chosen.name);
 const head=create("div","dk-discover-details-head");
 const title=create("h2",null,chosen.name),close=cinemaButton("×","×",()=>dialog.close(),"dk-discover-details-close");
 close.setAttribute("aria-label","Close Discover details");head.append(title,close);
 const info=create("div","dk-discover-details-body");
 info.append(create("p","dk-discover-details-meta",[chosen.kind==="series"?"TV Series":"Movie",chosen.year,...chosen.genres.slice(0,4)].filter(Boolean).join(" · ")));
 if(chosen.description)info.append(create("p","dk-discover-details-description",chosen.description));
 const actions=create("div","dk-discover-details-actions");
 if(chosen.local){
  const detailsLabel=chosen.local.kind==="tv"?"Episode Details":"Movie Details";
  actions.append(cinemaButton("▶ Play","▶ Play",()=>{dialog.close();void openVideo(chosen.local);}),
   cinemaButton(detailsLabel,detailsLabel,()=>{dialog.close();contextRow=chosen.local;contextSeries=false;void showMovieDetails();}));
 }
 actions.append(cinemaButton("Library","Library",()=>{dialog.close();navigateCinema("home");}));
 info.append(actions);
 info.append(cinemaButton("Watch Trailer","Watch Trailer",()=>showCinemaTrailer({title:chosen.name,year:chosen.year,kind:chosen.kind,id:previewID(chosen.imdbId)})),
  discoverySearchSources(chosen.name,chosen.genres,chosen.year,chosen.imdbId,chosen.kind));
 dialog.append(head,info);
 dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
 dialog.addEventListener("close",()=>{discoveryServicePickerCleanup?.();discoveryServicePickerCleanup=null;dialog.remove();});
 document.body.append(dialog);dialog.showModal();
}
function profile(){
 const scores=new Map(),seen=new Set();
 for(const r of all){
  if(!cinemaEligible(r)||(!r.completed&&currentProgress(r)<10)||!cinemaGenres(r).length)continue;
  const id=r.kind==="tv"?"series:"+seriesIdentity(r):r.id;if(seen.has(id))continue;seen.add(id);
  for(const g of cinemaGenres(r)){const k=seriesKey(g);scores.set(k,(scores.get(k)||0)+(r.completed?2:1));}
 }
 return {scores,learned:seen.size>=3};
}
function pickMovie(p){
 const pool=all.filter(r=>r.kind==="movie"&&cinemaEligible(r)&&!r.missing&&!r.unavailable);
 if(!pool.length)return null;
 const choices=pool.length>1?pool.filter(r=>r.id!==featureId):pool;
 if(!p.learned)return choices[Math.floor(Math.random()*choices.length)];
 return choices.map(r=>({r,score:cinemaGenres(r).reduce((n,g)=>n+(p.scores.get(seriesKey(g))||0),0)+(r.completed?0:2)+Math.random()})).sort((a,b)=>b.score-a.score)[0].r;
}
function clearFeature(){
 clearTimeout(featureTimer);featureTimer=null;featureEpoch++;externalShowing=false;externalBusy=false;
 discoveryDisplayId=null;discoverSelection=null;
 if(cinema)clearBackdrop(cinema.hero);
}
function nextLocal(){
 if(homePage!=="home"||!cinema)return;
 clearFeature();featureSlot=0;const p=profile(),r=pickMovie(p);featureId=r?.id||null;
 const hero=cinema.hero;hero.replaceChildren();hero.classList.remove("dk-discovery");
 if(r){
  const d=cinemaDetails(r),name=localized(r,"title",r.title);
  const description=localized(r,"description",d.description)||"From your personal movie collection.";
  discoverSelection={local:r,name,year:r.year||"",genres:cinemaGenres(r),description,kind:"movie",imdbId:r.manualMatch?.providerIds?.Imdb||r.jellyfinIdentity?.providerIds?.Imdb||""};
  const layout=create("div","dk-discover-local-layout"),copy=create("div","dk-discover-local-copy");
  copy.append(create("span","dk-hero-kicker","From Your Library"),create("h1",null,name),
   create("p","dk-hero-meta",[r.year,d.runtime?d.runtime+" min":"",...cinemaGenres(r).slice(0,3)].filter(Boolean).join(" · ")),
   create("p","dk-hero-description",description));
  layout.append(copy);hero.append(layout);void paintBackdrop(hero,r,"item");
 }else{
  hero.append(create("span","dk-hero-kicker","From Your Library"),create("h1",null,"Welcome to Kinehall"),
   create("p",null,"Add a movie folder to begin."),cinemaButton("Library Management","Library Management",()=>void openLibraryManagement()));
 }
 const ticket=featureEpoch;const next=cinemaButton("›","›",()=>nextSuggestion(ticket),"btn dk-hero-next");
 next.title="Next suggestion";next.setAttribute("aria-label","Next suggestion");hero.append(next);decorateDiscover();
 featureTimer=setTimeout(()=>rotateFeature(ticket),14000);
}
function nextSuggestion(ticket){
 if(ticket!==featureEpoch||homePage!=="home"||!cinema||externalBusy)return;
 const movies=discoverTaste.movies,onlyMovies=movies===6;
 if(featureSlot>=(onlyMovies?movies:movies+1)){featureSlot=0;nextLocal();return;}
 const kind=onlyMovies||featureSlot<movies?"movie":"series";
 featureSlot++;
 void discover(ticket,kind);
}
function rotateFeature(ticket){
 if(ticket!==featureEpoch||homePage!=="home")return;
 if(discoverMinimized){featureTimer=setTimeout(()=>rotateFeature(ticket),30000);return;}
 if(document.hidden||document.querySelector("dialog[open]")||cinema.hero.matches(":hover")||
    (cinema.hero.contains(document.activeElement)&&!document.activeElement?.classList?.contains("dk-hero-next"))){
  featureTimer=setTimeout(()=>rotateFeature(ticket),4000);return;
 }
 nextSuggestion(ticket);
}
const publicGenres=["Action","Adventure","Animation","Biography","Comedy","Crime","Documentary","Drama","Family","Fantasy","History","Horror","Music","Mystery","Romance","Sci-Fi","Sport","Thriller","War","Western"];
async function discoveryRows(genre,kind="movie",skip=0){
 const key=kind+":"+(genre||"top")+":"+skip,cached=discoveryCache.get(key);
 if(cached&&Date.now()-cached.time<3600000)return cached.rows;
 const extras=[...(genre?["genre="+encodeURIComponent(genre)]:[]),...(skip?["skip="+skip]:[])];
 const url="https://v3-cinemeta.strem.io/catalog/"+kind+"/top"+(extras.length?"/"+extras.join("&"):"")+".json";
 if(!nativeBridge?.metadataRequest)return [];
 try{
  const response=await nativeBridge.metadataRequest(url,"json");
  if(!response.ok)return cached?.rows||[];
  const data=JSON.parse(response.text),rows=Array.isArray(data.metas)?data.metas.slice(0,100):[];
  if(rows.length){discoveryCache.set(key,{time:Date.now(),rows});while(discoveryCache.size>120)discoveryCache.delete(discoveryCache.keys().next().value);}
  return rows.length?rows:cached?.rows||[];
 }catch(_){return cached?.rows||[];}
}
const discoverySources=[
 // Public archives are offered ahead of less-trusted community indexes.
 {name:"Internet Archive",origin:"https://archive.org",path:q=>"/search?query="+encodeURIComponent(q)},
 {name:"Library of Congress",origin:"https://www.loc.gov",path:q=>"/search/?q="+encodeURIComponent(q)},
 {name:"Nyaa",origin:"https://nyaa.si",path:q=>"/?f=0&c=0_0&q="+encodeURIComponent(q),anime:true},
 {name:"The Pirate Bay",origin:"https://thepiratebay.org",path:q=>"/search/"+encodeURIComponent(q)+"/1/99/0"}
];

const discoveryServiceCatalog=[
 {name:"Disney+",url:title=>"https://www.disneyplus.com/search",basic:true},
 {name:"Paramount+",url:title=>"https://www.paramountplus.com/search/",basic:true},
 {name:"Netflix",url:title=>"https://www.netflix.com/search?q="+encodeURIComponent(title),basic:true},
 {name:"Prime Video",url:title=>"https://www.amazon.com/s?k="+encodeURIComponent(title)+"&i=instant-video",basic:true},
 {name:"Hulu",url:title=>"https://www.hulu.com/",basic:true},
 {name:"HBO Max",url:title=>"https://www.hbomax.com/"},
 {name:"Apple TV",url:title=>"https://tv.apple.com/us/search"},
 {name:"Peacock",url:title=>"https://www.peacocktv.com/"},
 {name:"Tubi",url:title=>"https://tubitv.com/",basic:true},
 {name:"Pluto TV",url:title=>"https://pluto.tv/"},
 {name:"Crunchyroll",url:title=>"https://www.crunchyroll.com/"},
 {name:"The Roku Channel",url:title=>"https://therokuchannel.roku.com/"},
 {name:"STARZ",url:title=>"https://www.starz.com/"},
 {name:"BritBox",url:title=>"https://www.britbox.com/"},
 {name:"MUBI",url:title=>"https://mubi.com/"},
 {name:"YouTube Movies",url:title=>"https://www.youtube.com/results?search_query="+encodeURIComponent(title+" movie")}
];
// IMDb title IDs are linked directly only when supplied by the catalog.
// Without a reliable ID, both reference sites open an ordinary title search.
function cinemaReferenceLinks(title,year,kind="movie",imdbId=""){
 const name=String(title||"").trim().slice(0,200);
 const links=create("div","dk-title-reference-links");
 links.setAttribute("aria-label","Title information");
 if(!name)return links;
 const id=String(imdbId||"").trim();
 const imdb=/^tt[0-9]{7,10}$/i.test(id)
  ?"https://www.imdb.com/title/"+id+"/"
  :"https://www.imdb.com/find/?q="+encodeURIComponent([name,year].filter(Boolean).join(" "))+"&s=tt";
 const wiki="https://en.wikipedia.org/wiki/Special:Search?search="+
  encodeURIComponent([name,year,kind==="series"?"television series":"film"].filter(Boolean).join(" "));
 for(const [label,url] of [["IMDb",imdb],["Wikipedia",wiki]]){
  const a=create("a","dk-discovery-source-chip",label);
  a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer";
  a.setAttribute("aria-label","Find "+name+" on "+label);cinemaExternal(a,url);links.append(a);
 }
 return links;
}
let discoveryServicePickerCleanup=null;
// Local-only provider preference. Initial Disney+ selection was requested by the owner.
const discoveryServiceKey=(window.DKProfile?.key("dk-kinehall.discover.subscriptions.v1")||"dk-kinehall.discover.subscriptions.v1");
function subscribedServices(){
 try{
  const saved=JSON.parse(localStorage.getItem(discoveryServiceKey));
  if(Array.isArray(saved))return new Set(saved.filter(x=>typeof x==="string"));
 }catch(_){}
 return new Set(["Disney+"]);
}
function discoverySearchSources(title,genres,year,imdbId="",kind="movie"){
 const query=[title,year].filter(Boolean).join(" ").slice(0,150);
 const list=create("div","dk-discovery-watch-links");
 list.append(create("strong",null,"Where to Watch"));
 const stream=create("div","dk-discovery-source-row");
 const subscribed=subscribedServices();
 const make=(name,url)=>{
  const anchor=create("a","dk-discovery-source-chip",name);
  anchor.href=url;anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";return anchor;
 };
 let offers=null,loaded=false;
 const note=create("p","dk-discovery-source-hint","Checking streaming availability (US)…");
 const search=make("Search JustWatch (not confirmed)","https://www.justwatch.com/us/search?q="+encodeURIComponent(query));
 cinemaExternal(search,search.href);
 const renderServices=()=>{
  if(!loaded){stream.replaceChildren();return;}
  const sorted=(offers||[]).slice().sort((a,b)=>Number(subscribed.has(b.name))-Number(subscribed.has(a.name)));
  stream.replaceChildren();
  for(const offer of sorted){
   const label=offer.name+" · "+offer.description,link=make(label,offer.url);
   if(cinemaExternal(link,offer.url))stream.append(link);
  }
  note.textContent=offers===null?"Availability could not be checked.":offers.length?(kind==="series"?"WatchHub reports offers for the first episode only; region and other episodes may differ.":"WatchHub reports these offers for the requested US region or network region; terms and catalogues may change."):"No offers returned for this lookup; this does not mean the title is unavailable everywhere.";
  stream.append(search);
 };
 list.append(note);
 void cinemaOffers({title,year:Number(year)||0,id:previewID(imdbId),kind}).then(value=>{if(!list.isConnected)return;offers=value;loaded=true;renderServices();}).catch(()=>{if(list.isConnected){loaded=true;renderServices();}});
 renderServices();
 const controls=create("div","dk-discovery-service-controls");
 const picker=create("div","dk-discovery-service-picker");picker.hidden=true;
 const save=()=>{try{localStorage.setItem(discoveryServiceKey,JSON.stringify([...subscribed]));}catch(_){}};
 let mode="";
 const drawPicker=()=>{
  picker.replaceChildren();
  const options=discoveryServiceCatalog.filter(service=>mode==="mine"?subscribed.has(service.name):!subscribed.has(service.name));
  if(!options.length)picker.append(create("span","dk-discovery-source-hint",mode==="mine"?"No services selected. Use Add service.":"All listed services have been added."));
  for(const service of options){
   const button=cinemaButton((mode==="mine"?"Remove ":"+ ")+service.name,"",()=>{
    if(mode==="mine")subscribed.delete(service.name);else subscribed.add(service.name);
    save();renderServices();drawPicker();
   },"dk-discovery-service-choice");
   button.setAttribute("aria-label",(mode==="mine"?"Remove ":"Add ")+service.name);
   picker.append(button);
  }
 };
 const togglePicker=nextMode=>{
  if(mode===nextMode&&!picker.hidden){picker.hidden=true;return;}
  mode=nextMode;drawPicker();picker.hidden=false;
 };
 const mine=cinemaButton("My services","My services",()=>togglePicker("mine"),"dk-discovery-service-action");
 const add=cinemaButton("Add service","Add service",()=>togglePicker("add"),"dk-discovery-service-action");
 controls.append(mine,add);list.append(stream,controls,picker);
 if(discoveryServicePickerCleanup)discoveryServicePickerCleanup();
 const outside=event=>{
  if(!list.isConnected){document.removeEventListener("pointerdown",outside);return;}
  if(!list.contains(event.target))picker.hidden=true;
 };
 document.addEventListener("pointerdown",outside);
 discoveryServicePickerCleanup=()=>document.removeEventListener("pointerdown",outside);
 // Keep the external search action independent of asynchronous streaming offers.
 const indexSource=discoverySources.find(s=>s.name==="The Pirate Bay");
 if(query&&indexSource){
  const row=create("div","dk-discovery-source-row");
  const url=indexSource.origin+indexSource.path(query);
  const link=make(indexSource.name,url);
  link.title="Title search; results are not verified";
  link.setAttribute("aria-label","Search The Pirate Bay for "+query);
  if(cinemaExternal(link,url)){row.append(link);list.append(row);}
 }
 list.append(cinemaReferenceLinks(title,year,kind,imdbId));return list;
}
async function discover(ticket,kind="movie"){
 if(ticket!==featureEpoch||homePage!=="home"||externalBusy)return;
 clearTimeout(featureTimer);externalBusy=true;externalShowing=false;
 const p=profile(),top=[...p.scores].sort((a,b)=>b[1]-a[1])[0]?.[0],local=catalogueItem(featureId);
 const preferred=discoverTaste.genres;
 const genre=preferred.length?preferred[Math.floor(Math.random()*preferred.length)]:
  publicGenres.find(g=>seriesKey(g)===top)||publicGenres.find(g=>local&&cinemaGenres(local).some(x=>seriesKey(x)===seriesKey(g)));
 const targetEra=discoverTasteApi?.periods?.[discoverTaste.period];
 let rows=[];
 try{
  // Fetch more than the current popular 100 so decade preferences can find
  // older films, not only today's most popular titles. Cache each page.
  const pages=kind==="movie"?[0,100,200,300,400]:[0,100];
  for(let i=0;i<pages.length;i+=2){
    if(ticket!==featureEpoch||homePage!=="home")break;
    const batches=await Promise.all(pages.slice(i,i+2).map(skip=>discoveryRows(genre,kind,skip).catch(()=>[])));
    rows.push(...batches.flat());
   }
  if(!rows.length&&genre)rows=await discoveryRows(null,kind);
  // Genre catalog pages can skew contemporary. Search the broader catalog
  // before falling back to other pre-2000 classics.
  if(kind==="movie"&&(!targetEra||targetEra[1]<2000)&&
   !rows.some(item=>{const y=discoverTasteApi.year(item);return targetEra?
    y>=targetEra[0]&&y<=targetEra[1]:y>=1900&&y<2000;})){
   for(const skip of [0,100,200,300,400]){
     if(ticket!==featureEpoch||homePage!=="home")break;
     rows.push(...await discoveryRows(null,kind,skip).catch(()=>[]));
    }
  }
 }catch(_){} 
 if(ticket!==featureEpoch||homePage!=="home"){externalBusy=false;return;}
 externalBusy=false;
 const indexed=discoveryIdentity?.ownedIndex(all,kind);
 const candidates=indexed?discoveryIdentity.candidates(rows,indexed):[];
 const fresh=candidates.filter(r=>!discovered.has(kind+":"+r.id));
 // A classic that already appeared is preferable to a stream of new modern
 // titles after exhausting the vintage pool, including in "Any year" mode.
 const freshPick=fresh.length&&discoverTasteApi?.choose(fresh,discoverTaste,new Set());
 const classicRepeat=discoverTaste.period==="any"&&freshPick&&
  discoverTasteApi.year(freshPick)>=2000?candidates.filter(item=>{
   const y=discoverTasteApi.year(item);return y>=1900&&y<2000;
  }):[];
 const r=(classicRepeat.length&&Math.random()<.97?
   discoverTasteApi?.choose(classicRepeat,discoverTaste,new Set()):freshPick)||
  discoverTasteApi?.choose(candidates,discoverTaste,new Set())||
  (!discoverTasteApi?(fresh[0]||candidates[0]):null);
 if(!r){
  // Keep a visible outside-category result instead of silently reverting to
  // owned movies, which made the broken catalog look like failed rotation.
  externalShowing=true;discoveryDisplayId="unavailable:"+kind;discoverSelection=null;
  const hero=cinema.hero;clearBackdrop(hero);hero.replaceChildren();hero.classList.add("dk-discovery");
  const content=create("div","dk-discovery-content");
  content.append(create("span","dk-hero-kicker","Outside Suggestion"),
   create("h1",null,"Outside "+(kind==="series"?"TV":"movie")+" suggestions unavailable"),
   create("p","dk-hero-description","The outside catalogue could not supply a new "+(kind==="series"?"series":"movie")+
    ". Check the internet connection or retry. Your library and playback are unaffected."));
  const actions=create("div","dk-hero-actions");
  actions.append(cinemaButton("Retry outside "+(kind==="series"?"TV":"movies"),"Retry",()=>void discover(ticket,kind)));
  content.append(actions);hero.append(content,
   cinemaButton("›","›",()=>nextSuggestion(ticket),"btn dk-hero-next"));
  decorateDiscover();featureTimer=setTimeout(()=>rotateFeature(ticket),14000);
  return;
 }
 discovered.add(kind+":"+r.id);if(discovered.size>2000)discovered.clear();externalShowing=true;discoveryDisplayId=kind+":"+r.id;
 const hero=cinema.hero;clearBackdrop(hero);hero.replaceChildren();hero.classList.add("dk-discovery");
 const year=String(r.releaseInfo||r.year||"").slice(0,4),genres=Array.isArray(r.genres)?r.genres:[];
 discoverSelection={local:null,name:String(r.name||"Outside suggestion"),year,genres,description:typeof r.description==="string"?r.description.slice(0,550):"",kind,imdbId:r.id};
 const content=create("div","dk-discovery-content");
 content.append(create("span","dk-hero-kicker","Outside Suggestion"),create("h1",null,r.name),
  create("p","dk-hero-meta",[kind==="series"?"TV Series":"Movie",year,...genres.slice(0,3)].filter(Boolean).join(" · ")),
  create("p","dk-hero-description",typeof r.description==="string"?r.description.slice(0,550):"A title you might enjoy."),
  );
 const next=cinemaButton("›","›",()=>nextSuggestion(ticket),"btn dk-hero-next");next.title="Next suggestion";next.setAttribute("aria-label","Next suggestion");hero.append(content,next);decorateDiscover();
 featureTimer=setTimeout(()=>rotateFeature(ticket),14000);
 const display=discoveryDisplayId;
 try{
  const im=await nativeBridge.metadataRequest("https://images.metahub.space/background/medium/"+r.id+"/img","image");
  if(ticket!==featureEpoch||discoveryDisplayId!==display||!im.ok||!/^image\/(jpeg|png|webp)$/.test(im.mime))return;
  const url=URL.createObjectURL(new Blob([im.bytes],{type:im.mime}));
  backdropViews.set(hero,{id:"discovery:"+r.id,url});hero.style.setProperty("--dk-detail-backdrop",'url("'+url+'")');hero.classList.add("dk-has-detail-backdrop");
 }catch(_){}
}
function navigateCinema(page){
 $("dkStudio")?.close();
 window.DKLiveTV?.close();window.DKDVR?.close();clearFeature();homePage=page;collectionBrowseId=null;selectedSeries=null;selectedSeason=null;visibleCount=72;collectionFilter={kind:"",value:"",query:"",saved:false};
 const scrollHome=()=>{if(!["home","start"].includes(page)||homePage!==page)return;window.scrollTo(0,0);if(document.scrollingElement)document.scrollingElement.scrollTop=0;if(cinema?.main)cinema.main.scrollTop=0;};scrollHome();void render().then(()=>requestAnimationFrame(scrollHome));
}

const studioKey="dk-kinehall.studio.projects.v1";
const studioTypes=[
 ["video","Video Studio","Видеостудия","Timeline planning, editing and export","Планирование монтажа и экспорт"],
 ["audio","Audio Studio","Аудиостудия","Soundtrack projects and audio tools","Звуковые проекты и инструменты"],
 ["disc","Disc Studio","Студия дисков","Build, browse, extract and verify ISO images","Build, browse, extract and verify ISO images"],
 ["cover","Cover Designer","Дизайн обложек","Printable front covers","Печатные обложки"],
 ["restore","Restoration Studio","Студия восстановления","Restoration projects and playback adjustments","Проекты восстановления и настройки воспроизведения"]
];
function studioRead(){
 try{const x=JSON.parse(localStorage.getItem(studioKey)||"[]");return Array.isArray(x)?x.filter(v=>v&&typeof v.id==="string"&&studioTypes.some(t=>t[0]===v.kind)&&typeof v.name==="string"):[];}catch(_){return [];}
}
function studioDownload(name,data,type){
 const url=URL.createObjectURL(new Blob([data],{type})),a=create("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function studioDialog(id,en,ru){
 if($(id)?.open)return null;
 const dlg=create("dialog","dk-studio-dialog");dlg.id=id;dlg.setAttribute("aria-label",say(en,ru));
 const header=create("div","dk-studio-header"),title=create("h2",null,say(en,ru)),close=cinemaButton("×","×",()=>dlg.close());
 close.classList.add("dk-ui-close");close.dataset.dkDialogClose="true";
 close.setAttribute("aria-label",say("Close","Закрыть"));close.title=close.getAttribute("aria-label");
 header.append(title,close);dlg.append(header);
 const embedded=id==="dkStudio"&&!!cinema?.main;
 if(embedded){
  // Studio occupies the existing main page, rather than taking over the screen.
  window.DKDVR?.close();window.DKLiveTV?.close();
  dlg.classList.add("dk-studio-page","dk-menu-no-resize");
  cinema.main.append(dlg);cinema.main.classList.add("dk-studio-active");
  const closeForOtherPage=()=>{
   if(cinema.main.classList.contains("dk-dvr-active")||cinema.main.classList.contains("dk-live-active"))dlg.close();
  };
  window.addEventListener("dk-live-route-change",closeForOtherPage);
  dlg.addEventListener("close",()=>{
   window.removeEventListener("dk-live-route-change",closeForOtherPage);
   cinema.main.classList.remove("dk-studio-active");
  });
 }else document.body.append(dlg);
 dlg.addEventListener("close",()=>{dlg.remove();if(cinema)syncCinema();});
 if(embedded)dlg.show();else dlg.showModal();
 if(cinema)syncCinema();return dlg;
}
async function launchLibraryTool(kind,dlg){
 try{await nativeBridge.openMediaTool(kind);dlg?.close();}catch(_){status("Could not open media tool.","Не удалось открыть инструмент.",true);}
}
function openStudio(workspace="video"){
 homePage=null;const initial=studioTypes.some(t=>t[0]===workspace)?workspace:"video";
 const existing=$("dkStudio");
 if(existing?.open){existing.dispatchEvent(new CustomEvent("dk-studio-workspace",{detail:initial}));return;}
 const dlg=studioDialog("dkStudio","DVR Centre · Studio","DVR Centre · Studio");if(!dlg)return;
 let projects=studioRead(),kind=initial,selected=null,studioView="edit",selectedClip=-1;
 const previewUrls=new Map(),previewFiles=new Map(),renderLinks=new Map(),undoStacks=new Map(),redoStacks=new Map();
 let rendering=false,renderId=null,renderTimer=null,renderMessage="",renderProgress=0;
 const uid=()=>crypto.randomUUID?.()||String(Date.now())+Math.random();
 const playheads=new Map();
 // Browser-decodable, session-linked sources only. No native path is exposed.
 // Keep the program monitor independent of the original source monitor and Player.
 let disposeProgram=()=>{},metadataQueue=Promise.resolve();
 const previewCompatible=f=>/^(video|audio)\//.test(f.type)||/\.(mp4|m4v|webm|mov|mkv|mp3|wav|ogg|opus|m4a|flac|aac)$/i.test(f.name);
 function probePreviewFile(p,asset,file){
  const url=previewUrls.get(asset.id);if(!url||!previewCompatible(file))return;
  metadataQueue=metadataQueue.catch(()=>{}).then(()=>new Promise(resolve=>{
   if(!dlg.open||previewUrls.get(asset.id)!==url){resolve();return;}
   const media=document.createElement("video");let done=false;
   const finish=ok=>{if(done)return;done=true;clearTimeout(timer);const duration=media.duration;media.removeAttribute("src");media.load();
    if(ok&&dlg.open&&previewUrls.get(asset.id)===url&&p.assets.includes(asset)&&Number.isFinite(duration)&&duration>0&&duration<86400){
     if(asset.duration!==duration){asset.duration=duration;save();if(active()===p)render();}
    }resolve();};
   const timer=setTimeout(()=>finish(false),8000);media.preload="metadata";media.onloadedmetadata=()=>finish(true);media.onerror=()=>finish(false);media.src=url;
  }));
 }
 function makeProgramMonitor(p,container,total,readHead,writeHead,sourceMedia){
  const shell=create("section","dk-studio-program"),label=create("strong","dk-studio-program-label","TIMELINE MONITOR"),screen=create("canvas","dk-studio-program-screen");
  screen.width=640;screen.height=360;screen.setAttribute("aria-label","Edited timeline preview");
  const context=screen.getContext("2d"),tools=create("div","dk-studio-program-tools"),status=create("p","helper dk-studio-program-status"),clock=create("span","dk-studio-program-clock");
  status.setAttribute("role","status");shell.append(label,screen,tools,status);container.append(shell);
  const nodes=new Map(),failed=new Set(),hiddenTracks=new Set(),mutedTracks=new Set();let soloTrack="",audio=null,mix=null,playing=false,disposed=false,raf=0,last=0,lastDraw=0,position=readHead(),starting=false;
  const trackKey=x=>(x.track==="video"?"V":"A")+x.lane;
  const visibleRows=t=>timelineRows(p).filter(x=>!x.asset.disabled&&x.track!=="subtitle"&&x.length>0&&t>=x.start&&t<x.start+x.length);
  const allowed=x=>!soloTrack||trackKey(x)===soloTrack;
  const fade=(time,length,fi,fo)=>Math.max(0,Math.min(1,fi>0?time/fi:1,fo>0?(length-time)/fo:1));
  function disconnect(n){n.media.pause();n.media.removeAttribute("src");n.media.load();try{n.source?.disconnect();n.gain?.disconnect();}catch(_){}}
  function getNode(x){
   const url=previewUrls.get(x.asset.id);if(!url||failed.has(x.asset.id))return null;
   let n=nodes.get(x.asset.id);if(n)return n;
   const media=document.createElement(x.track==="video"?"video":"audio");media.preload="auto";media.playsInline=true;media.src=url;media.muted=true;
   n={media,source:null,gain:null,requested:false};nodes.set(x.asset.id,n);
   media.addEventListener("error",()=>{failed.add(x.asset.id);if(!disposed)draw(true);});
   media.addEventListener("loadeddata",()=>{if(!disposed&&!playing)draw(true);});
   return n;
  }
  function connect(n){if(!audio||n.source)return;try{n.source=audio.createMediaElementSource(n.media);n.gain=audio.createGain();n.source.connect(n.gain);n.gain.connect(mix);n.media.muted=false;}catch(_){n.media.muted=true;}}
  function stop(){playing=false;starting=false;cancelAnimationFrame(raf);raf=0;for(const n of nodes.values()){n.media.pause();n.requested=false;}playButton.textContent="▶ Play";last=0;}
  function draw(forceSeek=false){
   if(disposed||!context)return true;
   const t=position,all=visibleRows(t),activeRows=all.filter(x=>allowed(x)),rows=activeRows.slice(0,8);
   const ids=new Set(rows.map(x=>x.asset.id));for(const [id,n] of nodes){if(!ids.has(id)){disconnect(n);nodes.delete(id);}}
   let waiting=false,unavailable=0,top=null;
   for(const x of rows){const a=x.asset,n=getNode(x),relative=t-x.start;if(!n){unavailable++;continue;}const m=n.media,target=(Number(a.in)||0)+relative;
    if(m.readyState>=1&&Math.abs(m.currentTime-target)>(forceSeek?.04:.28)){try{m.currentTime=Math.min(target,Math.max(0,m.duration-.001));}catch(_){}}
    if(m.readyState<2||m.seeking)waiting=true;
    if(audio){connect(n);if(n.gain){const f=fade(relative,x.length,Number(a.audioFadeIn)||0,Number(a.audioFadeOut)||0);n.gain.gain.value=a.mute||mutedTracks.has(trackKey(x))?0:Math.max(0,Math.min(2,Number.isFinite(a.gain)?a.gain:1))*f;}}
    if(x.track==="video"&&!hiddenTracks.has(trackKey(x))&&(!top||x.lane>top.x.lane||x.lane===top.x.lane&&x.index>top.x.index))top={x,n,relative};
   }
   // The export uses an opaque upper layer; an unlinked upper clip must not
   // silently expose the lower track as though it were the finished edit.
   const expected=rows.filter(x=>x.track==="video"&&!hiddenTracks.has(trackKey(x))).sort((a,b)=>b.lane-a.lane||b.index-a.index)[0];
   context.fillStyle="#000";context.fillRect(0,0,640,360);
   if(top&&expected?.asset.id===top.x.asset.id){const m=top.n.media;if(m.readyState>=2&&!m.seeking&&m.videoWidth>0&&m.videoHeight>0){
    const k=Math.min(640/m.videoWidth,360/m.videoHeight),w=m.videoWidth*k,h=m.videoHeight*k,f=fade(top.relative,top.x.length,Number(top.x.asset.videoFadeIn)||0,Number(top.x.asset.videoFadeOut)||0);
    context.globalAlpha=f;context.drawImage(m,(640-w)/2,(360-h)/2,w,h);context.globalAlpha=1;
   }}
   for(const n of nodes.values()){if(playing&&!waiting){if(n.media.paused&&!n.requested){n.requested=true;n.media.play().catch(()=>{for(const [id,v] of nodes)if(v===n)failed.add(id);}).finally(()=>{n.requested=false;});}}else if(!n.media.paused)n.media.pause();}
   clock.textContent=t.toFixed(2)+" / "+total.toFixed(2)+" s";
   const missing=unavailable?unavailable+" active clip(s) need a supported preview source. ":"";
   const capped=activeRows.length>8?"Preview limited to eight simultaneous clips. ":"";
   const info=missing+capped+(waiting?"Buffering preview…":!activeRows.length?"Timeline gap":"Draft preview · subtitles excluded");
   if(status.textContent!==info)status.textContent=info;
   return waiting;
  }
  function loop(now){if(disposed||!playing)return;const dt=last?Math.min(.1,(now-last)/1000):0;last=now;
   if(now-lastDraw>=32){lastDraw=now;const waiting=draw();if(!waiting){position=Math.min(total,position+dt);writeHead(position);}}else if(![...nodes.values()].some(n=>n.media.readyState<2||n.media.seeking)){position=Math.min(total,position+dt);writeHead(position);}
   if(position>=total){stop();draw(true);return;}raf=requestAnimationFrame(loop);
  }
  const playButton=b(tools,"▶ Play","▶ Play",async()=>{
   if(playing||starting){stop();return;}if(!total)return;starting=true;sourceMedia?.pause();
   try{if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(AC){audio=new AC();mix=audio.createDynamicsCompressor();mix.connect(audio.destination);}}if(audio?.state==="suspended")await audio.resume();}catch(_){}
   if(disposed||!starting)return;starting=false;if(position>=total)position=0;writeHead(position);playing=true;playButton.textContent="Ⅱ Pause";last=0;draw(true);raf=requestAnimationFrame(loop);
  });
  function seek(t){stop();position=Math.min(total,Math.max(0,t));writeHead(position);draw(true);}
  b(tools,"⏮ Start","⏮ Start",()=>seek(0));b(tools,"◀ Frame","◀ Frame",()=>seek(position-1/(Number(p.options?.renderFps)||30)));b(tools,"Frame ▶","Frame ▶",()=>seek(position+1/(Number(p.options?.renderFps)||30)));tools.append(clock);
  const tracks=create("div","dk-studio-preview-tracks");tracks.append(create("span","helper","Preview track controls (export unchanged)"));
  for(const key of ["V2","V1","A1","A2"]){const group=create("span","dk-studio-preview-track");group.append(create("strong",null,key));const toggle=(name,fn)=>{const btn=b(group,name,name,()=>{fn();draw(true);});btn.setAttribute("aria-pressed","false");return btn;};
   if(key.startsWith("V")){const hide=toggle("Hide",()=>{hiddenTracks.has(key)?hiddenTracks.delete(key):hiddenTracks.add(key);hide.setAttribute("aria-pressed",String(hiddenTracks.has(key)));});}
   const mute=toggle("Mute",()=>{mutedTracks.has(key)?mutedTracks.delete(key):mutedTracks.add(key);mute.setAttribute("aria-pressed",String(mutedTracks.has(key)));});
   const solo=toggle("Solo",()=>{soloTrack=soloTrack===key?"":key;for(const el of tracks.querySelectorAll("[data-solo]"))el.setAttribute("aria-pressed",String(el.dataset.solo===soloTrack));});solo.dataset.solo=key;tracks.append(group);
  }shell.append(tracks);
  const onSourcePlay=()=>stop();sourceMedia?.addEventListener("play",onSourcePlay);
  const onVisibility=()=>{if(document.hidden)stop();};document.addEventListener("visibilitychange",onVisibility);
  draw(true);
  return {seek,dispose(){disposed=true;stop();sourceMedia?.removeEventListener("play",onSourcePlay);document.removeEventListener("visibilitychange",onVisibility);for(const n of nodes.values())disconnect(n);nodes.clear();audio?.close().catch(()=>{});}};
 }
 const fadeKeys=["videoFadeIn","videoFadeOut","audioFadeIn","audioFadeOut"];
 const clipDuration=a=>Math.max(0,(Number.isFinite(a.out)&&a.out>0?a.out:Number(a.duration)||0)-(Number(a.in)||0));
 function fadeValues(a,length){const result={};for(const k of fadeKeys)result[k]=Math.min(Math.max(0,Number(a[k])||0),Math.max(0,length));for(const prefix of ["video","audio"]){const i=prefix+"FadeIn",o=prefix+"FadeOut",sum=result[i]+result[o];if(sum>length&&sum>0){result[i]*=length/sum;result[o]*=length/sum;}}return result;}
 function timelineRows(p){const ends=new Map();return (p.assets||[]).map((asset,index)=>{const track=asset.track||"video",lane=asset.lane===2?2:1,key=track+lane,start=Number.isFinite(asset.start)&&asset.start>=0?asset.start:ends.get(key)||0,length=clipDuration(asset);ends.set(key,Math.max(ends.get(key)||0,start+length));return {asset,index,track,lane,start,length};});}
 const checkpoint=p=>{const list=undoStacks.get(p.id)||[];list.push(JSON.stringify(p.assets||[]));if(list.length>50)list.shift();undoStacks.set(p.id,list);redoStacks.set(p.id,[]);};
 const history=(p,redo=false)=>{const from=(redo?redoStacks:undoStacks).get(p.id)||[];if(!from.length)return;const to=(redo?undoStacks:redoStacks).get(p.id)||[];to.push(JSON.stringify(p.assets||[]));(redo?undoStacks:redoStacks).set(p.id,to);p.assets=JSON.parse(from.pop());selectedClip=Math.min(selectedClip,p.assets.length-1);save();render();};
 function linkAsset(asset,source){renderLinks.set(asset.id,source);asset.duration=source.duration;asset.name=source.name;asset.size=source.size;}
 async function pickSources(p,asset=null){if(rendering||!nativeBridge.studioPick)return;try{const list=await nativeBridge.studioPick(!asset);if(!dlg.open)return;const valid=list.filter(x=>x.token);if(!valid.length){if(list.length)message.textContent="No supported sources selected.";return;}if(asset){const src=valid[0],different=src.name!==asset.name||src.size!==asset.size;if(different&&!confirm("Replace the source reference with this different file?"))return;checkpoint(p);if(different){asset.in=0;asset.out=null;const old=previewUrls.get(asset.id);if(old)URL.revokeObjectURL(old);previewUrls.delete(asset.id);previewFiles.delete(asset.id);}linkAsset(asset,src);}else{checkpoint(p);for(const src of valid){const item={id:uid(),name:src.name,size:src.size,track:src.video?"video":"audio",lane:1,in:0,out:null};linkAsset(item,src);p.assets.push(item);}selectedClip=p.assets.length-valid.length;}save();render();if(list.length!==valid.length)message.textContent="Some unsupported sources were skipped.";}catch(e){message.textContent=String(e.message||e);}}
 async function deliver(p,settings){if(rendering)return;const rows=timelineRows(p).filter(x=>!x.asset.disabled);if(rows.some(x=>x.track==="subtitle")){message.textContent="Disable subtitle clips before this first timeline export.";return;}const clips=[];for(const x of rows){const a=x.asset,src=renderLinks.get(a.id);if(!src||src.name!==a.name||src.size!==a.size||!x.length){message.textContent="Link and set a valid range for every enabled clip: "+a.name;return;}clips.push({token:src.token,track:x.track,lane:x.lane,start:x.start,in:Number(a.in)||0,out:(Number(a.in)||0)+x.length,gain:Number.isFinite(a.gain)?a.gain:1,mute:!!a.mute,...fadeValues(a,x.length)});}rendering=true;renderId=uid();renderMessage="Choose output filename…";renderProgress=0;render();const id=renderId;renderTimer=setInterval(async()=>{try{const s=await nativeBridge.studioStatus(id);if(!s||renderId!==id)return;renderProgress=s.index===2?99:s.duration?Math.min(98,Math.floor(98*s.seconds/s.duration)):0;renderMessage=s.phase==="cancelling"?"Cancelling…":s.index===2?"Checking output…":s.phase==="selecting"?"Choose output filename…":"Rendering "+renderProgress+"% · "+(s.speed||"");const node=dlg.querySelector(".dk-studio-render-status"),bar=dlg.querySelector(".dk-studio-render-progress");if(node)node.textContent=renderMessage;if(bar)bar.value=renderProgress;}catch(_){}},500);try{const result=await nativeBridge.studioRender(clips,settings,id);renderMessage=result.cancelled?"Export cancelled.":"Exported "+result.name+" · "+result.duration.toFixed(2)+"s";renderProgress=result.cancelled?0:100;}catch(e){renderMessage=String(e.message||e);renderProgress=0;}finally{clearInterval(renderTimer);renderTimer=null;rendering=false;renderId=null;if(dlg.open)render();}}
 dlg.addEventListener("close",()=>{disposeProgram();if(renderId)void nativeBridge.studioCancel?.(renderId).catch(()=>{});clearInterval(renderTimer);for(const url of previewUrls.values())URL.revokeObjectURL(url);previewUrls.clear();});
 dlg.addEventListener("dk-studio-workspace",event=>{
  if(!studioTypes.some(t=>t[0]===event.detail))return;
  kind=event.detail;selected=null;selectedClip=-1;render();
 });
 const tabs=create("nav","dk-studio-tabs"),pages=create("nav","dk-studio-pages"),layout=create("div","dk-studio-layout");
 const left=create("section","dk-studio-projects"),body=create("section","dk-studio-work"),inspector=create("aside","dk-studio-inspector"),message=create("p","helper dk-studio-message");
 pages.setAttribute("aria-label","Studio workflow pages");
 message.setAttribute("role","status");layout.append(left,body,inspector);dlg.append(tabs,message,layout,pages);
 const videoPages=[["media","Media"],["cut","Cut"],["edit","Edit"],["color","Colour"],["fairlight","Fairlight"],["deliver","Deliver"]];
 const b=(parent,en,ru,fn)=>{const node=cinemaButton(en,ru,fn);parent.append(node);return node;};
 const field=(parent,en,ru,value,change,type="text")=>{
  const label=create("label","dk-studio-field",say(en,ru)),input=create("input","field");input.type=type;input.value=value??"";input.addEventListener("input",()=>change(input.value));label.append(input);parent.append(label);return input;
 };
 const save=()=>{try{localStorage.setItem(studioKey,JSON.stringify(projects));message.textContent=say("Project saved locally.","Проект сохранён на устройстве.");}catch(_){message.textContent=say("Could not save projects.","Не удалось сохранить проекты.");}};
 const active=()=>projects.find(x=>x.id===selected&&x.kind===kind);
 const make=()=>{const p={id:crypto.randomUUID?.()||String(Date.now())+Math.random(),kind,name:say("Untitled project","Новый проект"),notes:"",assets:[],options:{},updated:Date.now()};projects.push(p);selected=p.id;selectedClip=-1;save();render();};
 const mutate=(p,key,value)=>{p[key]=value;p.updated=Date.now();save();};
 const option=(p,key,value)=>{p.options={...(p.options||{}),[key]:value};p.updated=Date.now();save();};
 // Every workspace exposes only supported actions for its discipline.
 // Commands go through the existing native media-tool bridge and Player UI.
 const tools={
 video:[["Trim video","Обрезка видео","trim-video"],["Join videos","Объединение видео","join-videos"],["Convert / export video","Преобразовать и экспортировать видео","video-conversion"],["Record video","Записать видео","screen-recording"],["Broadcast Diagnostics","Диагностика вещания","broadcast-diagnostics"]],
 audio:[["Extract / convert audio","Извлечь или преобразовать звук","audio-extraction"],["Record audio","Записать звук","screen-recording"]],
 disc:[["Open optical disc / rip CD","Открыть диск / копировать CD","disc"],["Convert disc footage","Преобразовать видео с диска","video-conversion"]],
 cover:[],
 restore:[["Convert / export footage","Преобразование и экспорт видео","video-conversion"],["Broadcast Diagnostics","Диагностика вещания","broadcast-diagnostics"],["Extract audio for repair","Извлечь звук для обработки","audio-extraction"]]
 };
 function showCover(p,container){
  const options=p.options||{},controls=create("div","dk-studio-fields"),preview=create("div","dk-cover-preview");
  const o=(key,value)=>{option(p,key,value);draw();};
  field(controls,"Cover title","Название обложки",options.title??p.name,v=>o("title",v));
  field(controls,"Subtitle","Подзаголовок",options.subtitle??"",v=>o("subtitle",v));
  field(controls,"Background","Фон",options.background||"#17243b",v=>o("background",v),"color");
  field(controls,"Text colour","Цвет текста",options.ink||"#ffffff",v=>o("ink",v),"color");
  container.append(controls,preview);
  function draw(){
   const v=p.options||{},svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
   svg.setAttribute("xmlns","http://www.w3.org/2000/svg");svg.setAttribute("viewBox","0 0 129 183");svg.setAttribute("width","129mm");svg.setAttribute("height","183mm");
   function element(tag,attrs,text){const el=document.createElementNS(svg.namespaceURI,tag);for(const [k,val] of Object.entries(attrs))el.setAttribute(k,String(val));if(text!==undefined)el.textContent=text;svg.append(el);return el;}
   element("rect",{width:129,height:183,fill:/^#[0-9a-f]{6}$/i.test(v.background||"")?v.background:"#17243b"});
   const ink=/^#[0-9a-f]{6}$/i.test(v.ink||"")?v.ink:"#ffffff";
   const lines=(String(v.title??p.name).match(/.{1,22}(?:\s|$)|.{1,22}/gu)||[""]).slice(0,6);
   lines.forEach((line,i)=>element("text",{x:64.5,y:45+i*9,"text-anchor":"middle","font-family":"sans-serif","font-weight":"bold","font-size":8,fill:ink},line.trim()));
   const sub=(String(v.subtitle||"").match(/.{1,32}(?:\s|$)|.{1,32}/gu)||[]).slice(0,5);
   sub.forEach((line,i)=>element("text",{x:64.5,y:130+i*6,"text-anchor":"middle","font-family":"sans-serif","font-size":5,fill:ink},line.trim()));
   element("rect",{x:5,y:5,width:119,height:173,fill:"none",stroke:ink,"stroke-width":.5});
   preview.replaceChildren(svg);return svg;
  }
  draw();
  b(container,"Export cover SVG","Экспорт обложки SVG",()=>studioDownload("DK-cover.svg",new XMLSerializer().serializeToString(draw()),"image/svg+xml"));
  container.append(create("p","helper",say("Front cover, 129 × 183 mm. Print at actual size.","Лицевая обложка, 129 × 183 мм. Печатайте в исходном масштабе.")));
 }

 let isoBusy=false,isoResult=null,isoFeedback="Checking ISO engine…",isoLabel="DK_KINEHALL",isoExpected="",isoPoll=null;
 function discImagePanel(container){
  const panel=create("section","dk-iso-panel");panel.append(create("h3",null,"ISO Disc Image Tools"));
  if(!nativeBridge.studioISOAction){panel.append(create("p","helper","Update the standalone runtime to enable ISO tools."));container.append(panel);return;}
  const controls=create("div","dk-studio-actions"),label=create("label","dk-studio-field","Volume label"),input=create("input","field");input.maxLength=32;input.value=isoLabel;input.oninput=()=>isoLabel=input.value;label.append(input);
  const checksumLabel=create("label","dk-studio-field","Expected SHA-256 (optional)"),checksum=create("input","field");checksum.maxLength=64;checksum.value=isoExpected;checksum.placeholder="64 hexadecimal characters";checksum.oninput=()=>isoExpected=checksum.value;checksumLabel.append(checksum);
  const feedback=create("p","helper dk-iso-feedback",isoFeedback);feedback.setAttribute("role","status");
  const output=create("pre","dk-iso-output");output.tabIndex=0;
  const showResult=()=>{const r=isoResult;output.hidden=!r;if(!r)return;output.textContent=[r.path,"Volume: "+r.volume,"Image size: "+r.bytes.toLocaleString("en-US")+" bytes","Entries: "+r.entries,(r.extractedEntries!=null?"Extracted entries: "+r.extractedEntries:""),r.sha256?"SHA-256: "+r.sha256:"",r.verified?"Payload read completed.":"",r.checksumMatch===true?"Expected checksum matches.":r.checksumMatch===false?"WARNING: Expected checksum DOES NOT match.":"",r.listingTruncated?"Listing limited to first 1,500 entries.":"",r.listing||""].filter(Boolean).join("\n");};
  const buttons=[];
  const sync=async()=>{try{const s=await nativeBridge.studioISOStatus();if(!panel.isConnected)return;for(const x of buttons)x.disabled=isoBusy||s.busy||!s.available;stop.disabled=!s.busy;feedback.textContent=isoBusy?s.phase:!s.available?"ISO engine unavailable. Run the standard Kinehall updater to provision libarchive-tools.":isoFeedback==="Checking ISO engine…"? "Ready. Choose a data-image operation.":isoFeedback;}catch(_){feedback.textContent="ISO engine status unavailable.";}}; 
  for(const [action,title] of [["create","Build ISO from Folder"],["inspect","Open / Browse ISO"],["extract","Extract ISO"],["verify","Verify / SHA-256"]]){
   const button=b(controls,title,title,async()=>{if(isoBusy)return;isoBusy=true;isoResult=null;showResult();isoFeedback="Starting "+title+"…";feedback.textContent=isoFeedback;for(const x of buttons)x.disabled=true;stop.disabled=false;
    try{const r=await nativeBridge.studioISOAction(action,{label:isoLabel,expected:action==="verify"?isoExpected:""});isoResult=r?.cancelled?null:r;isoFeedback=r?.cancelled?"Cancelled.":r?.checksumMatch===false?"Checksum mismatch.":"Operation completed.";showResult();}
    catch(e){isoFeedback=String(e.message||e);}finally{isoBusy=false;feedback.textContent=isoFeedback;void sync();}
   });buttons.push(button);
  }
  const stop=b(controls,"Cancel Operation","Cancel Operation",()=>void nativeBridge.studioISOCancel());stop.disabled=true;
  const copy=b(controls,"Copy Result","Copy Result",()=>{if(isoResult)void navigator.clipboard.writeText(output.textContent).catch(()=>{});});
  panel.append(label,checksumLabel,controls,feedback,output,create("p","helper","ISO9660 data images with Joliet / Rock Ridge. Existing files are never overwritten. Extraction creates a new folder. Bootable disc authoring, UDF-only images and physical burning are not included yet."));container.append(panel);showResult();clearInterval(isoPoll);isoPoll=setInterval(()=>{if(!panel.isConnected){clearInterval(isoPoll);return;}void sync();},600);void sync();
 }
 dlg.addEventListener("close",()=>{clearInterval(isoPoll);if(isoBusy)void nativeBridge.studioISOCancel?.();});

 function render(){
  disposeProgram();disposeProgram=()=>{};
  tabs.replaceChildren();b(tabs,"Downloads / Recordings","Downloads / Recordings",()=>{dlg.close();homePage=null;window.DKDVR?.open();if(cinema)syncCinema();});for(const t of studioTypes){const tab=b(tabs,t[1],t[2],()=>{kind=t[0];selected=null;selectedClip=-1;render();});tab.setAttribute("aria-pressed",String(kind===t[0]));}
  pages.replaceChildren();
  pages.hidden=kind!=="video";
  if(kind==="video")for(const [id,name] of videoPages){
   const page=b(pages,name,name,()=>{studioView=id;render();});
   page.dataset.studioPage=id;page.setAttribute("aria-pressed",String(studioView===id));
  }
  inspector.replaceChildren(create("h3",null,"Inspector"));
  left.replaceChildren(create("h3",null,say("Projects","Проекты")));b(left,"New project","Новый проект",make);
  for(const p of projects.filter(p=>p.kind===kind).sort((a,b)=>(b.updated||0)-(a.updated||0))){const node=b(left,p.name,p.name,()=>{selected=p.id;selectedClip=-1;render();});node.setAttribute("aria-pressed",String(p.id===selected));}
  const importLabel=create("label","dk-studio-field",say("Import project","Импорт проекта")),picker=create("input","field");picker.type="file";picker.accept=".json,application/json";importLabel.append(picker);left.append(importLabel);
  picker.onchange=async()=>{try{const file=picker.files[0];if(!file)return;const p=JSON.parse(await file.text());if(!p||typeof p.name!=="string"||!studioTypes.some(t=>t[0]===p.kind))throw Error("Invalid project");const assets=Array.isArray(p.assets)?p.assets.filter(x=>x&&typeof x.name==="string"&&Number.isFinite(x.size)&&x.size>=0).slice(0,1000).map(x=>({
 name:x.name.slice(0,240),size:x.size,track:["video","audio","subtitle"].includes(x.track)?x.track:"video",
 in:Number.isFinite(x.in)&&x.in>=0&&x.in<86400?x.in:0,
 out:Number.isFinite(x.out)&&x.out>0&&x.out<86400?x.out:null,
 duration:Number.isFinite(x.duration)&&x.duration>0&&x.duration<86400?x.duration:null,
 lane:x.lane===2?2:1,start:Number.isFinite(x.start)&&x.start>=0&&x.start<=7200?x.start:null,gain:Number.isFinite(x.gain)&&x.gain>=0&&x.gain<=2?x.gain:1,mute:!!x.mute,disabled:!!x.disabled
})):[];const options=Object.fromEntries(Object.entries(p.options||{}).filter(([k,v])=>typeof v==="string"));const copy={id:crypto.randomUUID?.()||String(Date.now())+Math.random(),kind:p.kind,name:p.name,notes:String(p.notes||""),assets:assets.map(a=>({...a,id:crypto.randomUUID?.()||String(Date.now())+Math.random()})),options,updated:Date.now()};projects.push(copy);kind=copy.kind;selected=copy.id;selectedClip=-1;save();render();}catch(_){message.textContent=say("Invalid project file.","Недопустимый файл проекта.");}};
  const t=studioTypes.find(t=>t[0]===kind);
  const pageTitle=kind==="video"?videoPages.find(([id])=>id===studioView)?.[1]||"Edit":say(t[1],t[2]);
  body.replaceChildren(create("h3",null,kind==="video"?pageTitle+" Workspace":say(t[1],t[2])),
   create("p","helper",say(t[3],t[4])));
  left.querySelector("h3").textContent="Projects / Media Pool";
  const quick=create("div","dk-studio-actions");
  const pageToolNames=kind==="video"?({
   media:[],cut:["trim-video","join-videos"],edit:["trim-video","join-videos"],
   color:["video-conversion"],fairlight:[],deliver:["video-conversion","screen-recording","broadcast-diagnostics"]
  }[studioView]||[]):null;
  for(const [en,ru,tool] of tools[kind])
   if(!pageToolNames||pageToolNames.includes(tool))b(quick,en,ru,()=>void launchLibraryTool(tool,dlg));
  if(kind==="video"&&studioView==="color")b(quick,"Open picture adjustments","Open picture adjustments",()=>{dlg.close();void openCinemaSettings?.("picture");});
  if(kind==="video"&&studioView==="fairlight"){
   b(quick,"Audio extraction","Audio extraction",()=>void launchLibraryTool("audio-extraction",dlg));
   b(quick,"Audio enhancements","Audio enhancements",()=>{dlg.close();void openCinemaSettings?.("audio");});
  }
  if(kind==="restore")b(quick,"Picture settings","Настройки изображения",()=>{dlg.close();void openCinemaSettings?.("picture");});
  if(kind==="restore")b(quick,"Audio settings","Настройки звука",()=>{dlg.close();void openCinemaSettings?.("audio");});
  if(kind==="audio")b(quick,"Audio settings","Настройки звука",()=>{dlg.close();void openCinemaSettings?.("audio");});
  body.append(quick);
  if(kind==="disc")discImagePanel(body);
  const p=active();
  if(!p){
   body.append(create("div","dk-studio-viewer-empty","Create or select a project to see the viewer and timeline."));
   inspector.append(create("p","helper","Choose a project from the Media Pool."));
   return;
  }
  if(kind==="video"){
   const monitors=create("div","dk-studio-dual-monitors"),viewer=create("section","dk-studio-viewer");
   const chosen=p.assets?.[selectedClip],src=chosen?.id&&previewUrls.get(chosen.id);
   let previewMedia=null;
   viewer.append(create("span","dk-studio-viewer-label",src?"SOURCE VIEWER":"SOURCE VIEWER · NO CLIP LOADED"));
   if(src){
    const media=create(chosen.track==="audio"?"audio":"video","dk-studio-preview-video");media.controls=true;media.preload="metadata";media.src=src;
    previewMedia=media;
    media.setAttribute("aria-label","Preview "+chosen.name);viewer.append(media);
    media.addEventListener("loadedmetadata",()=>{
     if(!Number.isFinite(media.duration)||media.duration<=0)return;
     const duration=Math.min(86399.9,media.duration);
     if(chosen.duration!==duration){chosen.duration=duration;save();queueMicrotask(()=>{if(dlg.open&&active()===p&&body.contains(media))render();});}
     if(Number.isFinite(chosen.in)&&chosen.in>0&&chosen.in<duration)media.currentTime=chosen.in;
    });
   }else{
    viewer.append(create("div","dk-studio-viewer-empty",chosen?
     "Relink this source in the Inspector for browser preview. Native render links and preview links are separate.":
     "Select a clip in the timeline or add a local source to preview."));
   }
   monitors.append(viewer);body.append(monitors);
   const timeline=create("section","dk-studio-timeline");
   const positions=timelineRows(p),total=Math.max(0,...positions.map(x=>x.start+x.length)),scale=Number(p.options?.zoom)||8;
   timeline.append(create("div","dk-studio-timeline-title","Timeline · "+total.toFixed(1)+"s"));
   const currentHead=Math.min(total,Math.max(0,playheads.get(p.id)||0));
   const controls=create("div","dk-studio-clip-controls");
   const undo=b(controls,"Undo","Undo",()=>history(p)),redo=b(controls,"Redo","Redo",()=>history(p,true));undo.disabled=!(undoStacks.get(p.id)||[]).length;redo.disabled=!(redoStacks.get(p.id)||[]).length;
   b(controls,"Import render sources","Import render sources",()=>void pickSources(p));
   const zoom=create("select","select");for(const value of [2,4,8,16,32]){const o=create("option",null,value+" px/s");o.value=String(value);zoom.append(o);}zoom.value=String(scale);zoom.onchange=()=>{option(p,"zoom",zoom.value);render();};controls.append(zoom);
   const snapLabel=create("label","dk-studio-snap"),snap=create("input");snap.type="checkbox";snap.checked=p.options?.snap!==false;snap.onchange=()=>option(p,"snap",snap.checked);snapLabel.append(snap,document.createTextNode("Snap to clip edges"));controls.append(snapLabel);
   const headLabel=create("label","dk-studio-snap","Playhead (s) "),headInput=create("input","field");headInput.type="number";headInput.min="0";headInput.max=String(total);headInput.step=".01";headInput.value=currentHead.toFixed(2);headLabel.append(headInput);controls.append(headLabel);
   timeline.append(controls);
   const scroller=create("div","dk-studio-time-scroll"),canvas=create("div","dk-studio-time-canvas");canvas.style.width=Math.min(240000,Math.max(640,total*scale+100))+"px";
   const ruler=create("div","dk-studio-ruler");const tick=scale<=4?60:scale<=8?30:scale<=16?10:5;
   for(let t=0;t<=total+tick&&t/tick<1000;t+=tick){const mark=create("span",null,Math.floor(t/60)+":"+String(t%60).padStart(2,"0"));mark.style.left=t*scale+"px";ruler.append(mark);}canvas.append(ruler);
   const playhead=create("div","dk-studio-playhead");playhead.setAttribute("aria-hidden","true");canvas.append(playhead);
   let program=null;
   function setHead(raw,allowSnap=false,fromProgram=false){if(!Number.isFinite(raw))return;let t=Math.min(total,Math.max(0,raw));if(allowSnap&&snap.checked){const edges=[0,total,...positions.flatMap(x=>[x.start,x.start+x.length])];let best=t,dist=Math.min(1,8/scale);for(const e of edges){if(Math.abs(e-t)<=dist){best=e;dist=Math.abs(e-t);}}t=best;}playheads.set(p.id,t);playhead.style.left=t*scale+"px";headInput.value=t.toFixed(2);if(!fromProgram)program?.seek(t);}
   setHead(currentHead);headInput.onchange=()=>setHead(Number(headInput.value));ruler.title="Click to position the timeline playhead";ruler.addEventListener("click",e=>{const rect=ruler.getBoundingClientRect();if(rect.width>0)setHead((e.clientX-rect.left)*ruler.offsetWidth/rect.width/scale,true);});
   program=makeProgramMonitor(p,monitors,total,()=>playheads.get(p.id)||0,t=>setHead(t,false,true),previewMedia);disposeProgram=()=>{program.dispose();previewMedia?.pause();};
   const moveHead=b(controls,"Move selected clip to playhead","Move selected clip to playhead",()=>{const a=p.assets?.[selectedClip];if(!a)return;checkpoint(p);a.start=playheads.get(p.id)||0;save();render();});moveHead.disabled=!p.assets?.[selectedClip]||rendering;
   for(const [lane,number,label] of [["video",2,"V2 · VIDEO"],["video",1,"V1 · VIDEO"],["audio",1,"A1 · AUDIO"],["audio",2,"A2 · AUDIO"],["subtitle",1,"S1 · SUBTITLES"]]){
    const line=create("div","dk-studio-time-lane"),head=create("span","dk-studio-time-label",label);line.append(head);
    for(const x of positions.filter(x=>x.track===lane&&x.lane===number)){
     const asset=x.asset,clip=b(line,asset.name,asset.name,()=>{selectedClip=x.index;render();});clip.classList.add("dk-studio-positioned-clip");clip.dataset.track=lane;clip.setAttribute("aria-pressed",String(selectedClip===x.index));clip.style.left=x.start*scale+"px";clip.style.width=Math.max(36,x.length*scale)+"px";clip.title=asset.name+" · "+x.start.toFixed(2)+"s · "+x.length.toFixed(2)+"s";if(asset.disabled)clip.classList.add("dk-studio-disabled-clip");if(!renderLinks.has(asset.id))clip.append(create("small",null," · Unlinked"));
    }canvas.append(line);
   }scroller.append(canvas);timeline.append(scroller);
   const delivery=create("div","dk-studio-delivery"),settings={height:Number(p.options?.renderHeight)||1080,fps:Number(p.options?.renderFps)||30,crf:Number(p.options?.renderCrf)||23};
   for(const [key,label,values] of [["height","Output resolution",[480,720,1080,2160]],["fps","Frames per second",[24,25,30,50,60]],["crf","Quality",[18,23,28]]]){const l=create("label","dk-studio-field",label),select=create("select","select");for(const value of values){const o=create("option",null,key==="height"?value+"p":key==="crf"?({18:"High",23:"Standard",28:"Small file"}[value]):String(value));o.value=String(value);select.append(o);}select.value=String(settings[key]);select.onchange=()=>{settings[key]=Number(select.value);option(p,({height:"renderHeight",fps:"renderFps",crf:"renderCrf"})[key],select.value);};l.append(select);delivery.append(l);}
   const exportButton=b(delivery,"Render timeline MP4","Render timeline MP4",()=>void deliver(p,settings));exportButton.disabled=rendering||!nativeBridge.studioRender;
   const cancel=b(delivery,"Cancel render","Cancel render",()=>{if(renderId)void nativeBridge.studioCancel(renderId);});cancel.disabled=!rendering;
   const progress=create("progress","dk-studio-render-progress");progress.max=100;progress.value=renderProgress;delivery.append(progress,create("p","helper dk-studio-render-status",renderMessage||"V2 overlays V1; audio clips mix at their timeline positions. Link each render source after reopening a project."));timeline.append(delivery);
   body.append(timeline);
   const selectedAsset=p.assets?.[selectedClip];
   if(selectedAsset){
    inspector.append(create("h4",null,"Selected clip"),create("p","dk-studio-inspected-name",selectedAsset.name));
    const trackLabel=create("label","dk-studio-field","Track"),trackSelect=create("select","select");
    for(const [value,title] of [["video","Video"],["audio","Audio"],["subtitle","Subtitles"]]){
     const choice=create("option",null,title);choice.value=value;trackSelect.append(choice);
    }
    trackSelect.value=selectedAsset.track||"video";
    trackSelect.addEventListener("change",()=>{checkpoint(p);selectedAsset.track=trackSelect.value;if(selectedAsset.track==="subtitle")selectedAsset.lane=1;save();render();});
    trackLabel.append(trackSelect);inspector.append(trackLabel);
    const position=timelineRows(p)[selectedClip];
    const laneLabel=create("label","dk-studio-field","Lane"),laneSelect=create("select","select");for(const v of selectedAsset.track==="subtitle"?[1]:[1,2]){const o=create("option",null,String(v));o.value=String(v);laneSelect.append(o);}laneSelect.value=String(selectedAsset.lane===2?2:1);laneSelect.onchange=()=>{checkpoint(p);selectedAsset.lane=Number(laneSelect.value);save();render();};laneLabel.append(laneSelect);inspector.append(laneLabel);
    const startLabel=create("label","dk-studio-field","Timeline start (seconds)"),startInput=create("input","field");startInput.type="number";startInput.min="0";startInput.max="7200";startInput.step=".1";startInput.value=String(position.start);startInput.onchange=()=>{const v=Number(startInput.value);if(!Number.isFinite(v)||v<0||v>7200)return;checkpoint(p);selectedAsset.start=v;save();render();};startLabel.append(startInput);inspector.append(startLabel);
    b(inspector,"Auto place / ripple","Auto place / ripple",()=>{checkpoint(p);selectedAsset.start=null;save();render();});
    const gainLabel=create("label","dk-studio-field","Clip volume (%)"),gain=create("input","field");gain.type="number";gain.min="0";gain.max="200";gain.step="5";gain.value=String((Number.isFinite(selectedAsset.gain)?selectedAsset.gain:1)*100);gain.onchange=()=>{const v=Number(gain.value);if(!Number.isFinite(v)||v<0||v>200)return;checkpoint(p);selectedAsset.gain=v/100;save();};gainLabel.append(gain);inspector.append(gainLabel);
    const fadeSection=create("div","dk-studio-fade-fields");fadeSection.append(create("h4",null,"Clip fades (seconds)"));const duration=clipDuration(selectedAsset),effective=fadeValues(selectedAsset,duration);
    for(const [key,label] of [["videoFadeIn","Video fade from black"],["videoFadeOut","Video fade to black"],["audioFadeIn","Audio fade in"],["audioFadeOut","Audio fade out"]]){if(key.startsWith("video")&&selectedAsset.track!=="video"||selectedAsset.track==="subtitle")continue;const l=create("label","dk-studio-field",label),input=create("input","field");input.type="number";input.min="0";input.max=String(duration);input.step=".1";input.value=String(Number(effective[key].toFixed(3)));input.disabled=!duration||rendering;input.onchange=()=>{const v=Number(input.value);if(!Number.isFinite(v)||v<0||v>duration){input.value=String(effective[key]);return;}checkpoint(p);const opposite=key.endsWith("In")?key.slice(0,-2)+"Out":key.slice(0,-3)+"In";selectedAsset[key]=v;selectedAsset[opposite]=Math.min(effective[opposite],Math.max(0,duration-v));save();render();};l.append(input);fadeSection.append(l);}
    if(selectedAsset.track!=="subtitle"){fadeSection.append(create("p","helper","Fades are applied to MP4 export. Video fades use black, not transparency or a cross-dissolve."));inspector.append(fadeSection);}
    for(const [key,label] of [["mute","Mute clip audio"],["disabled","Exclude clip from export"]]){const l=create("label","dk-studio-field"),c=create("input");c.type="checkbox";c.checked=!!selectedAsset[key];c.onchange=()=>{checkpoint(p);selectedAsset[key]=c.checked;save();render();};l.append(c,document.createTextNode(label));inspector.append(l);}
    b(inspector,renderLinks.has(selectedAsset.id)?"Change render source":"Link render source","Link render source",()=>void pickSources(p,selectedAsset));
    const relink=create("label","dk-studio-field","Relink source file for this session");
    const relinkInput=create("input","field");relinkInput.type="file";relinkInput.accept="video/*,audio/*";
    relink.append(relinkInput);inspector.append(relink);
    relinkInput.addEventListener("change",()=>{
     const file=relinkInput.files?.[0];if(!file)return;
     if(file.name!==selectedAsset.name||file.size!==selectedAsset.size){
      if(!confirm("This is a different media file. Replace the source reference?"))return;
      checkpoint(p);renderLinks.delete(selectedAsset.id);selectedAsset.name=file.name;selectedAsset.size=file.size;
      selectedAsset.in=0;selectedAsset.out=null;selectedAsset.duration=null;
     }
     const previous=previewUrls.get(selectedAsset.id);if(previous)URL.revokeObjectURL(previous);
     previewFiles.set(selectedAsset.id,file);
     previewUrls.set(selectedAsset.id,URL.createObjectURL(file));
     save();render();probePreviewFile(p,selectedAsset,file);
    });
    const trim=create("div","dk-studio-trim-range");
    const inLabel=create("label","dk-studio-field","In (seconds)"),outLabel=create("label","dk-studio-field","Out (seconds)");
    const inInput=create("input"),outInput=create("input");
    for(const input of [inInput,outInput]){input.type="number";input.min="0";input.max="86399.9";input.step="0.1";}
    inInput.value=String(Number.isFinite(selectedAsset.in)?selectedAsset.in:0);
    outInput.value=Number.isFinite(selectedAsset.out)&&selectedAsset.out>0?String(selectedAsset.out):"";
    outInput.placeholder="End of source";
    inLabel.append(inInput);outLabel.append(outInput);trim.append(inLabel,outLabel);
    const setRange=()=>{
     const start=Number(inInput.value),end=outInput.value===""?null:Number(outInput.value);
     const duration=Number.isFinite(selectedAsset.duration)?selectedAsset.duration:null;
     if(!Number.isFinite(start)||start<0||start>=86400||
        end!==null&&(!Number.isFinite(end)||end<=start||end>=86400)||
        duration!==null&&(start>=duration||end!==null&&end>duration)){
      message.textContent="Invalid In/Out range. Out must be after In and within the source duration.";return false;
     }
     if(selectedAsset.in!==Math.round(start*10)/10||selectedAsset.out!==(end===null?null:Math.round(end*10)/10))checkpoint(p);
     selectedAsset.in=Math.round(start*10)/10;
     selectedAsset.out=end===null?null:Math.round(end*10)/10;
     save();return true;
    };
    inInput.addEventListener("change",()=>{if(setRange())render();});outInput.addEventListener("change",()=>{if(setRange())render();});
    const editRange=create("div","dk-studio-clip-controls");
    b(editRange,"Mark In","Mark In",()=>{
     if(!previewMedia)return;inInput.value=previewMedia.currentTime.toFixed(1);if(setRange()){render();message.textContent="In point saved.";}
    });
    b(editRange,"Mark Out","Mark Out",()=>{
     if(!previewMedia)return;outInput.value=previewMedia.currentTime.toFixed(1);if(setRange()){render();message.textContent="Out point saved.";}
    });
    b(editRange,"Preview range","Preview range",()=>{
     if(!previewMedia||!setRange())return;
     const begin=selectedAsset.in||0,end=selectedAsset.out;
     previewMedia.currentTime=begin;previewMedia.play().catch(()=>{message.textContent="Cannot preview this source format.";});
     const watchRange=()=>{
      if(Number.isFinite(end)&&previewMedia.currentTime>=end){
       previewMedia.pause();previewMedia.removeEventListener("timeupdate",watchRange);
      }
     };
     previewMedia.addEventListener("timeupdate",watchRange,{signal:undefined});
     previewMedia.addEventListener("pause",()=>previewMedia.removeEventListener("timeupdate",watchRange),{once:true});
    });
    b(editRange,"Clear range","Clear range",()=>{
     inInput.value="0";outInput.value="";if(setRange()){render();message.textContent="Range cleared.";}
    });
    // Split only this timeline reference at a real source playhead.
    // The original source bytes are never trimmed or moved.
    b(editRange,"Split at playhead","Split at playhead",()=>{
     if(!previewMedia){message.textContent="Relink the source to split at the playhead.";return;}
     if(!setRange())return;
     const point=Math.round(previewMedia.currentTime*10)/10;
     const start=Number(selectedAsset.in)||0;
     const end=Number.isFinite(selectedAsset.out)&&selectedAsset.out>start?selectedAsset.out:
      Number.isFinite(selectedAsset.duration)?selectedAsset.duration:previewMedia.duration;
     if(!Number.isFinite(point)||!Number.isFinite(end)||point<=start+0.1||point>=end-0.1){
      message.textContent="Choose a playhead position inside the current In/Out range.";return;
     }
     checkpoint(p);const after={...selectedAsset,id:uid(),start:position.start+point-start,
      in:point,out:Number.isFinite(selectedAsset.out)?selectedAsset.out:null};
     for(const prefix of ["video","audio"]){after[prefix+"FadeIn"]=0;selectedAsset[prefix+"FadeOut"]=0;}
     selectedAsset.out=point;selectedAsset.start=position.start;if(renderLinks.has(selectedAsset.id))renderLinks.set(after.id,renderLinks.get(selectedAsset.id));
     p.assets.splice(selectedClip+1,0,after);
     const file=previewFiles.get(selectedAsset.id);
     if(file){previewFiles.set(after.id,file);previewUrls.set(after.id,URL.createObjectURL(file));}
     selectedClip+=1;save();render();
     message.textContent="Reference split at "+point.toFixed(1)+"s. The source file is unchanged.";
    });
    inspector.append(trim,editRange);
    const clipControls=create("div","dk-studio-clip-controls");
    const move=direction=>{
     const destination=selectedClip+direction;
     if(destination<0||destination>=p.assets.length)return;
     checkpoint(p);[p.assets[selectedClip],p.assets[destination]]=[p.assets[destination],p.assets[selectedClip]];
     selectedClip=destination;save();render();
    };
    const earlier=b(clipControls,"↑ Earlier","↑ Earlier",()=>move(-1)),later=b(clipControls,"↓ Later","↓ Later",()=>move(1));
    earlier.disabled=selectedClip===0;later.disabled=selectedClip===p.assets.length-1;
    inspector.append(clipControls);
   }
  }
  const edit=create("div","dk-studio-fields");field(edit,"Project name","Название проекта",p.name,v=>mutate(p,"name",v)).addEventListener("change",render);
  const notesLabel=create("label","dk-studio-field",say("Project notes","Заметки проекта")),notes=create("textarea","field");notes.value=p.notes||"";notes.rows=3;notes.oninput=()=>mutate(p,"notes",notes.value);notesLabel.append(notes);edit.append(notesLabel);inspector.append(edit);
  const actions=create("div","dk-studio-actions");
  b(actions,"Export project","Экспорт проекта",()=>studioDownload("DK-studio-project.json",JSON.stringify(p,null,2),"application/json"));
  b(actions,"Delete project","Удалить проект",()=>{if(!confirm(say("Delete this project record? Media files are not affected.","Удалить запись проекта? Медиафайлы не будут затронуты.")))return;projects=projects.filter(x=>x.id!==p.id);selected=null;save();render();});
  inspector.append(actions);
  if(kind==="cover"){showCover(p,body);return;}
  const assets=create("section","dk-studio-assets"),assetLabel=create("label","dk-studio-field",say("Add source references","Добавить ссылки на исходники")),files=create("input","field");files.type="file";files.multiple=true;assetLabel.append(files);assets.append(assetLabel);
  files.onchange=()=>{
   const additions=Array.from(files.files).map(f=>{
    const asset={id:crypto.randomUUID?.()||String(Date.now())+Math.random(),name:f.name,size:f.size,track:kind==="audio"||/^audio\//.test(f.type)||/\.(mp3|wav|ogg|opus|m4a|flac|aac)$/i.test(f.name)?"audio":"video"};
    if(previewCompatible(f)){previewFiles.set(asset.id,f);previewUrls.set(asset.id,URL.createObjectURL(f));}
    return asset;
   });
   checkpoint(p);p.assets=[...(p.assets||[]),...additions];
   if(selectedClip<0&&additions.length)selectedClip=(p.assets||[]).length-additions.length;
   save();render();for(const asset of additions){const file=previewFiles.get(asset.id);if(file)probePreviewFile(p,asset,file);}
  };
  let total=0;for(const [i,item] of (p.assets||[]).entries()){total+=Number(item.size)||0;const row=create("div","dk-studio-asset-row"),label=create("span",null,item.name+" · "+((item.size||0)/1048576).toFixed(1)+" "+say("MiB","МиБ"));row.append(label);
   if(kind==="video"||kind==="audio"){const select=create("select","select");for(const [id,en,ru] of [["video","Video","Видео"],["audio","Audio","Звук"],["subtitle","Subtitles","Субтитры"]]){const opt=create("option",null,say(en,ru));opt.value=id;select.append(opt);}select.value=item.track||"video";select.onchange=()=>{checkpoint(p);item.track=select.value;save();render();};row.append(select);}
   const move=d=>{const j=i+d;if(j<0||j>=p.assets.length)return;checkpoint(p);[p.assets[i],p.assets[j]]=[p.assets[j],p.assets[i]];save();render();};
   const up=b(row,"↑","↑",()=>move(-1)),down=b(row,"↓","↓",()=>move(1));up.disabled=i===0;down.disabled=i===p.assets.length-1;
   b(row,"Remove","Удалить",()=>{checkpoint(p);p.assets.splice(i,1);selectedClip=Math.min(selectedClip,p.assets.length-1);save();render();});assets.append(row);
  }
  assets.append(create("p","helper",say("Projects store references only. Native render links and browser previews are session-only.","Ссылки содержат только имена и размеры. Выберите исходные файлы повторно в инструментах обработки.")));
  if(kind==="disc"){
   const types=[["cd",700000000,"CD"],["dvd",4700000000,"DVD"],["dvd-dl",8500000000,"DVD DL"],["bd",25000000000,"BD"],["bd-dl",50000000000,"BD DL"]];
   const label=create("label","dk-studio-field",say("Target disc","Целевой диск")),select=create("select","select");
   for(const [id,bytes,name] of types){const o=create("option",null,name);o.value=id;select.append(o);}
   select.value=p.options?.disc||"dvd";select.onchange=()=>{option(p,"disc",select.value);render();};label.append(select);assets.append(label);
   const cap=types.find(x=>x[0]===select.value)?.[1]||4700000000,bar=create("progress");bar.max=cap;bar.value=Math.min(total,cap);assets.append(bar,create("p","helper",(total/1e9).toFixed(2)+" / "+(cap/1e9).toFixed(2)+" "+say("GB (raw file sizes; authoring overhead excluded)","ГБ (без накладных расходов записи)")));
   if(total>cap)assets.append(create("p",null,say("Selected files exceed nominal capacity.","Размер файлов превышает номинальную ёмкость.")));
  }
  if(kind==="restore"){const label=create("label","dk-studio-field",say("Restoration goal","Цель восстановления")),select=create("select","select");for(const [id,en,ru] of [["denoise","Denoise","Шумоподавление"],["upscale","Upscale","Увеличение разрешения"],["colour","Colour correction","Цветокоррекция"],["audio","Audio cleanup","Очистка звука"]]){const o=create("option",null,say(en,ru));o.value=id;select.append(o);}select.value=p.options?.goal||"denoise";select.onchange=()=>option(p,"goal",select.value);label.append(select);assets.append(label);}
  left.append(assets);
  body.append(create("p","helper",say("Video Studio supports bounded MP4 timeline rendering; subtitle export, advanced effects, disc authoring and restoration export remain in development.","Project planning is available. Dedicated timeline rendering, multitrack mixing, disc authoring and restoration export are in development.")));
 }
 render();
}
nativeBridge.onOpenStudio?.(workspace=>openStudio(workspace));
window.addEventListener("dk-dvr-studio",e=>openStudio(e.detail));
function openStudioSkins(){
 const dlg=studioDialog("dkStudioSkins","Skins","Оформление");if(!dlg)return;
 dlg.append(create("h3",null,say("DK Media Window default","Стандартное оформление ДК Кинехолл")),create("p",null,say("Active: red, white and blue. Native skin import and adaptive Kodi layouts are planned. Imported skins will preserve access to DK-only controls.","Активно: красный, белый и синий. Импорт собственных тем и адаптивных тем Коди запланирован. Темы сохранят доступ ко всем функциям ДК.")));
}

function setupCinema(){
 const shell=document.querySelector(".library-shell"),main=shell.querySelector("main"),top=shell.querySelector(".topbar"),tabs=main.querySelector(".library-tabs");
 const side=create("aside","dk-cinema-sidebar"),nav=create("nav","dk-cinema-nav"),bottom=create("div","dk-cinema-bottom"),brand=top.querySelector(".brand");
 const collapse=cinemaButton("☰","☰",()=>{const v=shell.classList.toggle("dk-cinema-collapsed");collapse.setAttribute("aria-expanded",String(!v));try{localStorage.setItem("dk-kinehall.cinema.collapsed",v?"1":"0");}catch(_){}},"btn dk-cinema-collapse");collapse.setAttribute("aria-expanded","true");
 side.id="dkCinemaSidebar";
 const brandRow=create("div","dk-cinema-brand-row");brandRow.append(brand,collapse);side.append(brandRow,nav,bottom);shell.prepend(side);shell.classList.add("dk-cinema");
 try{if(localStorage.getItem("dk-kinehall.cinema.collapsed")==="1"){shell.classList.add("dk-cinema-collapsed");collapse.setAttribute("aria-expanded","false");}}catch(_){}
 const navButton=(id,icon,en,ru,fn)=>{const b=cinemaButton(en,ru,fn);b.id=id;return adopt(b,icon,en,ru);};
 function adopt(b,icon,en,ru){
  if(!b)return null;
  b.classList.add("dk-cinema-nav-button");b.dataset.icon=icon;b.dataset.en=en;b.dataset.ru=ru;b.removeAttribute("role");
  const paths={dkNavLibrary:"M3 4h4v16H3zM10 4h4v16h-4zM17 4h4v16h-4z",dkNavSearch:"M21 21l-5-5M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0",dkNavHome:"M3 10l9-7 9 7v10H4V10M9 20v-7h6v7",tabMovies:"M4 3h16v18H4zM4 8h16M4 16h16M8 3v18M16 3v18",tabTV:"M3 5h18v14H3zM6 9h12M6 12h12M6 15h12",libraryLiveTV:"M3 7h18v13H3zM8 3l4 4 4-4",libraryRadio:"M3 9h18v12H3zM3 9l16-6M7 13h5M7 17h5M17 13a3 3 0 1 0 0 6a3 3 0 1 0 0-6",dkNavWatch:"m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.6l6.2-.9z",dkNavCollections:"M3 4h4v16H3zM10 4h4v16h-4zM17 4h4v16h-4z",dkNavRecordings:"M4 7h16v13H4zM4 11h16M6 3h4l2 4M14 3h4l2 4M8 15h8",showPlayer:"M6 3l15 9-15 9z",dkNavStudio:"M3 8h18v13H3zM3 8l3-5h15l-3 5M9 3l-3 5M15 3l-3 5",dkNavAddons:"M3 4h7v4h4V4h7v7h-4v3h4v7h-7v-4h-4v4H3v-7h4v-3H3z",dkNavSkins:"M12 3a9 9 0 1 0 9 9h-4a2 2 0 0 1-2-2V3zM7 10h.1M10 6h.1M7 15h.1",dkNavMaintenance:"M3 17h18v4H3zM5 17l2-12h10l2 12M8 19h2",librarySettings:"M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0"};
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg"),path=document.createElementNS("http://www.w3.org/2000/svg","path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("class","dk-cinema-nav-icon");path.setAttribute("d",paths[b.id]||paths.dkNavHome);path.setAttribute("fill",b.id==="showPlayer"?"currentColor":"none");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-width","1.65");path.setAttribute("stroke-linejoin","round");path.setAttribute("stroke-linecap","round");svg.append(path);if(b.id==="dkNavHome"){svg.setAttribute("viewBox","0 0 100 100");path.setAttribute("d","M10 25L38 19L38 48L10 48Z M10 52L38 52L38 81L10 75Z M42 18L90 10L90 90L42 82Z M13 31L16 31L16 43L13 43Z M16 31L20 31L23 34L23 40L20 43L16 43L16 40L19 40L20 38L20 36L19 34L16 34Z M25 30L28 30L28 43L25 43Z M28 35L32 30L35 30L31 36L35 43L32 43L28 39Z M56 35L79 50L56 65Z");path.setAttribute("fill","#fff");path.setAttribute("fill-rule","evenodd");path.setAttribute("stroke","none");b.title="Windows";b.setAttribute("aria-label","Windows");}
  b.replaceChildren(svg,create("span","dk-cinema-nav-label",say(en,ru)));return b;
 }
 nav.append(navButton("dkNavHome","▦","Windows","Windows",()=>navigateCinema("start")),navButton("dkNavLibrary","⌂","Library","Library",()=>navigateCinema("home")));
 for(const [id,icon,en,ru] of [["tabMovies","▣","Movies","Фильмы"],["tabTV","▤","TV Shows","Сериалы"],["libraryLiveTV","▦","Live TV","Прямой эфир"],["libraryRadio","♫","Radio TV","Radio TV"]]){const b=adopt($(id),icon,en,ru);if(b)nav.append(b);}
 nav.append(navButton("dkNavWatch","☆","Favourites","Список просмотра",()=>navigateCinema("watch")),navButton("dkNavCollections","▥","Collections","Коллекции",()=>navigateCinema("collections")),
  navButton("dkNavRecordings","▣","DVR Centre","DVR Centre",()=>{
   homePage=null;
   window.DKDVR?.open();
   if(cinema)syncCinema();
   recordNavigation();
  }));
 // When navigating away, remove only the embedded Studio page.
 nav.addEventListener("click",event=>{
  const destination=event.target.closest?.(".dk-cinema-nav-button");
  if(destination&&destination.id!=="dkNavStudio")$("dkStudio")?.close();
 },true);
 const player=adopt($("showPlayer"),"▶","Player","Проигрыватель");if(player){const separator=create("div","dk-nav-divider");separator.setAttribute("role","separator");nav.append(separator,player);}
 if(nativeBridge?.openMediaTool){const separator=create("div","dk-nav-divider");separator.setAttribute("role","separator");nav.append(separator,navButton("dkNavAddons","◇","Add-ons","Дополнения",()=>{window.DKOpenForeignAddons?.((url,name)=>nativeBridge.luaExtension("addons-play",{url,name}));requestAnimationFrame(syncCinema);}),navButton("dkNavSkins","◈","Skins","Оформление",openStudioSkins));}

 const settings=adopt($("librarySettings"),"⚙","Settings","Настройки");if(settings)bottom.append(settings);
 document.addEventListener("close",event=>{if(event.target?.matches?.("dialog.dk-foreign-addons-dialog"))requestAnimationFrame(syncCinema);},true);
 if(settings&&openCinemaSettings){
  const server=cinemaButton("Server","Сервер",()=>void openCinemaSettings("server"),"dk-sidebar-server");
  server.id="dkSidebarServer";
  const lamp=create("span","dk-server-light");lamp.id="dkSidebarServerLight";lamp.dataset.state=jfLast?.state||"unknown";lamp.setAttribute("aria-hidden","true");
  const label=create("span","dk-cinema-nav-label",say("Server","Сервер"));
  server.replaceChildren(lamp,label);server.setAttribute("aria-haspopup","dialog");server.setAttribute("aria-label",say("Server Settings","Настройки сервера"));bottom.append(server);
  if(jfLast)paintJellyfinState(jfLast);
 }
 window.DKMetroSidebar?.attach({shell,side,nav,bottom,pack:window.DKExperimental?.pack,getMedia:metroMedia,openMedia:(selection,tileId)=>selection?.radioStationId?void window.DKLiveTV?.playMetroRadio(selection):openDiscoverDetails(selection)});
 tabs.hidden=true;
 // Keep the application-wide footer outside the sidebar.
 const footer=shell.querySelector(".dk-branded-footer");if(footer){footer.classList.add("dk-cinema-window-footer");shell.append(footer);}
 for(const id of ["addLibraryFolder","scanLibrary","libraryEmptyTrash","libraryRefreshMetadata"])$(id)?.classList.add("dk-management-only");
 const heading=create("h1","dk-cinema-heading");
 const titleLine=create("div","dk-cinema-title-line"),titleCount=create("span","dk-cinema-title-count");
 const viewSwitches=[];
 function makeViewSwitch(key,label,section){
  const group=create("div","dk-library-view-switch");
  group.setAttribute("role","group");group.setAttribute("aria-label",label+" view");
  for(const [value,symbol,name] of [["cards","▦","Cards view"],["list","☷","List view"]]){
   const choice=cinemaButton(symbol,symbol,()=>{
    const activeKey=key();
    if(libraryViews[activeKey]===value)return;
    libraryViews[activeKey]=value;
    try{localStorage.setItem(libraryViewKey+".sections",JSON.stringify(libraryViews));}catch(_){}
    syncViewSwitches();void render();
   },"dk-library-view-choice");
   choice.dataset.view=value;choice.title=name;choice.setAttribute("aria-label",label+" "+name);
   group.append(choice);
  }
  viewSwitches.push({group,key,section});
  return group;
 }
 function syncViewSwitches(){
  for(const {group,key,section} of viewSwitches){
   const value=libraryViews[key()];
   section.classList.toggle("dk-library-list-view",value==="list");
   for(const b of group.querySelectorAll("[data-view]"))b.setAttribute("aria-pressed",String(b.dataset.view===value));
  }
 }
 titleCount.hidden=true;titleCount.setAttribute("aria-label","Library title count");
 titleLine.append(heading);top.prepend(titleLine);
 titleCount.id="dkLibraryTitleTotal";titleCount.setAttribute("role","heading");titleCount.setAttribute("aria-level","2");
 const addFolder=cinemaButton("+ Add Folder","+ Add Folder",()=>void chooseFolder(mode),"btn dk-cinema-add-folder");
 addFolder.id="dkCinemaAddFolder";addFolder.hidden=true;addFolder.setAttribute("aria-label","Add media folder");
 // Both actions appear beside each other, only on Movies and TV pages.
 const rescan=cinemaButton("Scan Movies","Scan Movies",()=>{
  if(scanning||!maintaining)void scan(true,mode);
 },"btn dk-cinema-rescan");
 rescan.id="dkCinemaRescan";rescan.hidden=true;
 rescan.setAttribute("aria-label","Scan Movies folders");
 rescan.setAttribute("aria-pressed","false");
 const fullScan=cinemaButton("Full Scan","Full Scan",()=>{if(!scanning&&!maintaining)void scan(true,mode,true);},"btn dk-cinema-rescan");fullScan.hidden=true;fullScan.title="Reinspect every file in this library";
 const clearCollectionButton=cinemaButton("Clear Movies","Clear Movies",()=>void clearCollection(mode),"btn dk-cinema-clear-folder");
 const forgetFolder=cinemaButton("Forget Folder","Forget Folder",()=>void forgetCollectionFolders(mode),"btn dk-cinema-forget-folder");
 clearCollectionButton.hidden=true;forgetFolder.hidden=true;
 const collectionHead=$("collectionTitle").closest(".section-heading");
 const collectionView=makeViewSwitch(collectionViewKey,"Collection",collectionHead.closest(".library-section"));
 collectionHead.prepend(titleCount);
 const collectionActions=create("div","dk-library-title-actions");collectionActions.append(collectionView,addFolder,clearCollectionButton,forgetFolder,rescan,fullScan);collectionHead.append(collectionActions);
 const discoverSection=create("section","library-section dk-discover-section");discoverSection.id="dkDiscoverSection";
 const discoverHeading=create("div","section-heading dk-discover-heading");
 const discoverH2=create("h2"),discoverToggle=cinemaButton("Discover","Discover",()=>{
  discoverMinimized=!discoverMinimized;try{localStorage.setItem(discoverMinKey,discoverMinimized?"1":"0");}catch(_){}
  decorateDiscover();
 },"dk-cinema-shelf-toggle");
 const discoverChevron=create("span","dk-shelf-chevron","▾");discoverChevron.setAttribute("aria-hidden","true");
 discoverToggle.replaceChildren(discoverChevron,create("span","dk-shelf-label","Discover"));
 discoverToggle.setAttribute("aria-controls","dkCinemaHero");
 discoverH2.append(discoverToggle);discoverHeading.append(discoverH2);
 const hero=create("section","dk-cinema-hero");hero.id="dkCinemaHero";hero.hidden=true;hero.setAttribute("aria-live","polite");
 hero.addEventListener("click",event=>{if(homePage==="home"&&!event.target.closest("button,a"))openDiscoverDetails();});
 hero.addEventListener("keydown",event=>{
  if(homePage==="home"&&event.target===hero&&(event.key==="Enter"||event.key===" ")){event.preventDefault();openDiscoverDetails();}
 });
 hero.tabIndex=0;hero.title="Click for watch options; use the top-right menu for suggestion preferences";
 const filters=create("div","dk-cinema-filters"),input=create("input","select");filters.id="dkCinemaFilters";input.id="dkCinemaSearch";input.type="search";filters.append(input);
 let searchTimer=null;input.addEventListener("input",()=>{homeFilters.query=input.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{visibleCount=72;void render();},180);});
 const controls={};for(const key of ["genre","year","rating","watched","sort"]){const s=create("select","select");s.addEventListener("change",()=>{homeFilters[key]=s.value;visibleCount=72;void render();});controls[key]=s;filters.append(s);}
 const reset=cinemaButton("Clear Filters","Сбросить фильтры",()=>{if(!homePage&&mode==="tv"&&!selectedSeries)tvSmartFilter=normalizeTVSmart();homeFilters={query:"",genre:"",year:"",rating:"",watched:"",sort:"title"};collectionFilter={kind:"",value:"",query:"",saved:false};watchedFilter="";input.value="";visibleCount=72;void render();});filters.append(reset);
 const advanced=cinemaButton("Advanced Filters","Advanced Filters",openSmartMovieFilters),history=cinemaButton("Viewing History","Viewing History",openLibraryHistory);const advancedTV=cinemaButton("Advanced TV Filters","Advanced TV Filters",openSmartTVFilters);advanced.hidden=history.hidden=advancedTV.hidden=true;const watchLater=cinemaButton("Watchlist","Watchlist",openWatchLater);watchLater.hidden=true;const creditsBrowser=cinemaButton("Cast & Crew","Cast & Crew",openLocalCredits);creditsBrowser.hidden=true;const metadataAudit=cinemaButton("Metadata Manager","Metadata Manager",openMetadataAudit);metadataAudit.hidden=true;const playlists=cinemaButton("Playlists","Playlists",()=>openMediaPlaylists());playlists.hidden=true;filters.append(advanced,advancedTV,history,watchLater,creditsBrowser,metadataAudit,playlists);
 const shelves=create("div","dk-cinema-shelves");shelves.id="dkCinemaShelves";
 function shelf(kind,en,ru){
  const section=create("section","library-section"),head=create("div","section-heading"),title=create("h2"),list=create("div","library-posters dk-cinema-shelf");
  let collapsed=false; // Both shelves open on each application launch.
  list.id="dkCinemaShelf-"+kind;
  const toggle=cinemaButton(en,ru,()=>{collapsed=!collapsed;apply();if(!collapsed)void render();},"dk-cinema-shelf-toggle");
  const arrow=create("span","dk-shelf-chevron"),label=create("span","dk-shelf-label",say(en,ru));arrow.setAttribute("aria-hidden","true");toggle.replaceChildren(arrow,label);toggle.setAttribute("aria-controls",list.id);
  function apply(){list.hidden=collapsed;toggle.setAttribute("aria-expanded",String(!collapsed));arrow.textContent=collapsed?"▸":"▾";}
  title.append(toggle);head.append(title,makeViewSwitch(()=>shelfViewKey(kind),en,section));section.append(head,list);shelves.append(section);apply();
  return {title:label,list,toggle,apply};
 }
 const movies=shelf("movie","Your Movies","Ваши фильмы"),tv=shelf("tv","Your TV Shows","Ваши сериалы"),episodes=shelf("episode","Favourite Episodes","Favourite Episodes");episodes.list.parentElement.hidden=true;
 const resume=$("continueWatching");
 for(const [id,key,label] of [["continueSection","home-continue","Continue Watching"],["libraryUpNextSection","home-upNext","Up Next"]]){
  const section=$(id);section.querySelector(".section-heading").append(makeViewSwitch(()=>key,label,section));
 }
 // Continue Watching and Up Next must be interactive, not visual-only arrows.
 for(const [id,key] of [["continueToggle","continue"],["libraryUpNextToggle","upNext"]]){
  $(id)?.addEventListener("click",()=>{
   // Empty Up Next is automatically minimized; do not persist a manual
   // collapse when there are no recommendations to show yet.
   if(key==="upNext"&&!$("libraryUpNext")?.children.length)return;
   homeShelfFolds[key]=!homeShelfFolds[key];
   persistHomeShelfFolds();applyHomeShelfFolds();
  });
 }
 applyHomeShelfFolds();
 // Arrows and direct touch panning navigate these shelves. Mouse wheel
 // stays vertical, including on a trackpad; Ctrl+wheel still zooms.
 for(const shelf of [resume,$("libraryUpNext")]){
  attachShelfArrows(shelf);
  shelf.addEventListener("wheel",event=>{
   if(event.ctrlKey||event.metaKey||event.defaultPrevented)return;
   if(Math.abs(event.deltaX)>0||event.shiftKey&&event.deltaY){
    if(!event.cancelable)return;
    event.preventDefault();
    const scroller=shelf.closest(".library-shell")?.querySelector("main");
    if(scroller&&event.deltaY&&!event.shiftKey)
      scroller.scrollTop+=event.deltaY*(event.deltaMode===1?24:event.deltaMode===2?scroller.clientHeight:1);
   }
  },{passive:false});
 }
 main.prepend($("libraryStatus"));$("libraryStatus").after(discoverSection);discoverSection.append(discoverHeading,hero);discoverSection.after(filters);$("libraryUpNextSection").after(shelves);
 const collection=$("libraryCollection").closest(".library-section");collection.id="dkCinemaCollection";
 cinema={shell,main,side,nav,bottom,collapse,heading,titleCount,viewSwitches,syncViewSwitches,addFolder,clearCollection:clearCollectionButton,forgetFolder,rescan,fullScan,hero,discoverSection,discoverHeading,discoverToggle,discoverChevron,filters,input,controls,reset,advanced,advancedTV,history,watchLater,creditsBrowser,metadataAudit,playlists,shelves,movies,tv,episodes,collection};
 window.addEventListener("dk-live-route-change",()=>{if(cinema)syncCinema();});
 $("languageSelect").addEventListener("change",()=>queueMicrotask(()=>{clearFeature();void render();}));
}
function setOptions(key,label,values){
 const s=cinema.controls[key];s.setAttribute("aria-label",label);
 const signature=JSON.stringify(values);
 if(s.dkOptionSignature!==signature){s.replaceChildren(...values.map(([v,t])=>{const o=create("option",null,t);o.value=String(v);return o;}));s.dkOptionSignature=signature;}
 s.value=homeFilters[key];if(s.selectedIndex<0){homeFilters[key]=key==="sort"?"title":"";s.value=homeFilters[key];}
}

function computeCinemaFacets(rows,{eligible,genres,year,key,compare}){
 const make=()=>({genres:new Map(),years:new Set(),titles:new Set()});
 const result={movie:make(),tv:make(),both:make()};
 for(const row of rows){
  if(!eligible(row)||!result[row.kind]||row.kind==="both")continue;
  const group=result[row.kind],combined=result.both;
  for(const genre of genres(row)){const normalized=key(genre);group.genres.set(normalized,genre);combined.genres.set(normalized,genre);}
  const y=year(row);if(y){group.years.add(y);combined.years.add(y);}
  if(!row.missing&&!row.unavailable&&!row.userHidden&&!row.scopeExcluded&&!row.resetArchived)group.titles.add(row.kind==="tv"?key(row.series||row.title):row.id);
 }
 for(const group of Object.values(result)){group.genres=[...group.genres.values()].sort(compare);group.years=[...group.years].sort((a,b)=>b-a);group.count=group.titles.size;delete group.titles;}
 return result;
}
let cachedFacets=null,facetSource=null,facetAt=-1;
function cinemaFacets(){
 if(facetSource!==all||facetAt!==facetRevision){
  cachedFacets=computeCinemaFacets(all,{eligible:cinemaEligible,genres:cinemaGenres,year:cinemaYear,key:seriesKey,compare:nameSort});
  facetSource=all;facetAt=facetRevision;
 }
 return cachedFacets;
}


/* Home Live Tiles share the library, Discover taste, identity and details flow.
 * A tile publishes its artwork and exact selection as one immutable pair. */
let metroPools=null,metroPoolTime=0,metroPoolSource=null,metroOutsideTurn=0;
const metroArtPending=new Map(),metroArtMiss=new Map();
async function metroTileArtwork(key){
 if(metroArtPending.has(key))return metroArtPending.get(key);
 if((metroArtMiss.get(key)||0)>Date.now())return null;
 const work=Promise.resolve().then(()=>store.artwork(key)).then(a=>{if(!a?.blob){if(metroArtMiss.size>=512)metroArtMiss.delete(metroArtMiss.keys().next().value);metroArtMiss.set(key,Date.now()+15000);}else metroArtMiss.delete(key);return a;}).catch(()=>null).finally(()=>metroArtPending.delete(key));
 metroArtPending.set(key,work);return work;
}
const metroStartupSeen=new Set(),metroFaceWrites=new Map(),metroFaceSaved=new Map(),metroCacheKey=id=>"dk.mediawindow.tile-face.v1."+id;
function cachedTileData(blob){
 if(!(blob instanceof Blob))return Promise.resolve("");
 return (async()=>{let image;try{image=await createImageBitmap(blob);const c=document.createElement("canvas"),ratio=Math.min(1,480/image.width,300/image.height);c.width=Math.max(1,Math.round(image.width*ratio));c.height=Math.max(1,Math.round(image.height*ratio));c.getContext("2d").drawImage(image,0,0,c.width,c.height);const data=c.toDataURL("image/jpeg",.65);return data.length<=150000?data:"";}catch(_){return "";}finally{image?.close?.();}})();
}
function rememberMetroFace(id,item){
 if(id==="showPlayer"||!item?.selection||!item.key||!item.blob)return;
 const previous=metroFaceSaved.get(id);if(previous?.key===item.key&&Date.now()-previous.at<60000)return;
 const stamp=Symbol();metroFaceWrites.set(id,stamp);metroFaceSaved.set(id,{key:item.key,at:Date.now()});
 void cachedTileData(item.blob).then(art=>{
  if(!art||metroFaceWrites.get(id)!==stamp)return;
  const {local,radioArtwork,...selection}=item.selection;
  try{localStorage.setItem(metroCacheKey(id),JSON.stringify({key:item.key,selection,localId:local?.id||"",art,at:Date.now()}));}catch(_){}
 });
}
async function readMetroFace(id,exclude){
 if(id==="showPlayer")return null;
 try{
  const c=JSON.parse(localStorage.getItem(metroCacheKey(id))||"null");
  if(!c?.key||!c.selection?.name||exclude.includes(c.key)||Date.now()-c.at>7*86400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(c.art)||c.art.length>150000)return null;
  const row=c.localId?await store.item(c.localId):null;
  if(c.localId&&(!row||row.missing||row.unavailable||row.userHidden||!connectedLibraryItem(row)))return null;
  if(id==="resume"&&(!row||row.completed||row.continueHidden||!Number(row.position)))return null;
  const blob=new Blob([Uint8Array.from(atob(c.art.split(",")[1]),x=>x.charCodeAt(0))],{type:"image/jpeg"});
  return {key:c.key,selection:{...c.selection,local:row||null},blob,cached:true};
 }catch(_){return null;}
}
async function metroMedia(id,exclude=[],previous){
 if(!metroStartupSeen.has(id)){metroStartupSeen.add(id);const cached=await readMetroFace(id,exclude);if(cached&&window.DKLibraryMediaAvailable(cached))return cached;}
 const result=await resolveMetroMedia(id,exclude,previous);if(!window.DKLibraryMediaAvailable(result))return null;rememberMetroFace(id,result);return result;
}
async function resolveMetroMedia(id,exclude=[],previous){
 if(id==="showPlayer"){try{const p=await nativeBridge?.metroNowPlaying?.();if(!p?.name)return null;let blob=null;const dataBlob=src=>{const m=/^data:(image\/(?:jpeg|png|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(src||"");return m&&src.length<400000?new Blob([Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))],{type:m[1]}):null;};blob=dataBlob(p.radio?p.art:p.frame)||dataBlob(p.art);const row=p.id&&catalogueItem(p.id);if(!blob&&row){for(const k of [backdropKey(row,row.kind==="tv"?"series":"item"),artId(row,row.kind==="tv"),row.id]){try{const a=await store.artwork(k);if(a?.blob){blob=a.blob;break;}}catch(_){}}}return {key:"player:"+p.key,selection:{name:p.name,radio:p.radio,music:p.music||null,player:true,local:row||null},blob};}catch(_){return null;}}
 if(id==="libraryRadio")return await window.DKLiveTV?.metroRadioTile(previous);
 if(!metroPools||metroPoolSource!==all||Date.now()-metroPoolTime>60000){
  const rows=all.filter(r=>cinemaEligible(r)&&!r.missing&&!r.unavailable&&!r.userHidden);
  const movies=rows.filter(r=>r.kind==="movie"),tv=uniqueSeries(rows.filter(r=>r.kind==="tv"));
  const grouped=new Set((window.DKCollections?.groups()||[]).flatMap(g=>g.members||[]));
  metroPools={tabMovies:movies,tabTV:tv,dkNavLibrary:[...movies,...rows.filter(r=>r.kind==="tv")],
   dkNavWatch:rows.filter(r=>window.DKCollections?.has(r,r.kind==="tv"?"episode":undefined)||r.kind==="tv"&&window.DKCollections?.has(r,"series")),
   dkNavCollections:movies.filter(r=>grouped.has(r.id)||r.movieDetails?.collection||r.movieDetails?.collectionName||r.movieDetails?.belongsToCollection),
   discover:[...movies,...tv],resume:orderedContinueRows().filter(r=>!r.missing&&!r.unavailable),
   next:nextRecommendations(all,window.DKCollections?.groups()||[],seriesKey,r=>window.DKCollections?.movieIdentity(r)||r.id,currentProgress).filter(x=>!dismissedNext[x.reason]).map(x=>x.row)};
  metroPoolSource=all;metroPoolTime=Date.now();
 }
 if(id==="discover"&&!scanning&&!maintaining&&++metroOutsideTurn%2===0&&nativeBridge?.metadataRequest){
  try{
   const kind=metroOutsideTurn%4===0?"series":"movie",genre=discoverTaste.genres[0]||null;
   const rows=await discoveryRows(genre,kind,0),index=discoveryIdentity?.ownedIndex(all,kind);
   const choices=(index?discoveryIdentity.candidates(rows,index):[]).filter(r=>!exclude.includes("outside:"+r.id)&&previous!=="outside:"+r.id&&/^tt\d+$/.test(r.id));
   const r=discoverTasteApi?.choose(choices,discoverTaste,new Set())||choices[0];
   if(r){const im=await nativeBridge.metadataRequest("https://images.metahub.space/background/medium/"+r.id+"/img","image");if(im.ok&&/^image\/(jpeg|png|webp)$/.test(im.mime)){
    return {key:"outside:"+r.id,selection:{local:null,name:String(r.name),year:String(r.releaseInfo||r.year||"").slice(0,4),genres:Array.isArray(r.genres)?r.genres:[],description:String(r.description||"").slice(0,550),kind,imdbId:r.id},blob:new Blob([im.bytes],{type:im.mime})};
   }}
  }catch(_){}
 }
 const key=r=>id==="resume"||id==="next"||id==="dkNavLibrary"&&r.kind==="tv"?"episode-item:"+r.id:r.kind==="tv"?"tv:"+seriesIdentity(r):"movie:"+(window.DKCollections?.movieIdentity(r)||r.id);
 const pool=id==="resume"?orderedContinueRows().filter(r=>!r.missing&&!r.unavailable):metroPools[id]||[],excluded=new Set(exclude),fresh=[],available=[];
 for(const row of pool){const k=key(row);if(excluded.has(k))continue;available.push(row);if(k!==previous)fresh.push(row);}
 const candidates=fresh.length?fresh:available.length?available:["tabMovies","dkNavLibrary"].includes(id)?pool.filter(r=>key(r)!==previous):[];if(!candidates.length&&["tabMovies","dkNavLibrary"].includes(id)&&pool.length)candidates.push(pool[0]);if(!candidates.length)return null;
 const previousIndex=pool.findIndex(r=>key(r)===previous);const ordered=id==="resume"||id==="next";if(ordered&&previousIndex>=0){const sequence=[...pool.slice(previousIndex+1),...pool.slice(0,previousIndex+1)],order=new Map(sequence.map((r,i)=>[r.id,i]));candidates.sort((a,b)=>order.get(a.id)-order.get(b.id));}const start=ordered?0:Math.floor(Math.random()*candidates.length);
 let movieFallback=null;
 for(let i=0;i<Math.min(12,candidates.length);i++){
  const r=candidates[(start+i)%candidates.length],isTV=r.kind==="tv",d=cinemaDetails(r);
  let art=null;for(const artKey of [backdropKey(r,isTV?"series":"item"),artId(r,isTV),r.id]){try{art=await metroTileArtwork(artKey);if(art?.blob)break;}catch(_){}}
  if(!art?.blob&&previous&&!scanning&&!maintaining&&nativeBridge?.metadataRequest&&i===0){try{
   const response=await nativeBridge.metadataRequest("dk-jellyfin://catalog/item?"+new URLSearchParams({id:r.id,path:r.nativePath,type:isTV?"Episode":"Movie",scope:isTV?"series":"item",image:"Backdrop"}),"image");
   if(response.ok&&/^image\/(jpeg|png|webp)$/.test(response.mime)){const blob=new Blob([response.bytes],{type:response.mime});await store.saveArtwork(backdropKey(r,isTV?"series":"item"),blob,"Jellyfin");art={blob};}
  }catch(_){}}
  const result={key:key(r),selection:{local:r,name:isTV?cinemaTitle(r)+(r.episodeTitle?" · "+r.episodeTitle:""):cinemaTitle(r),year:cinemaYear(r)||"",genres:cinemaGenres(r),description:localized(r,"description",d.description)||"",kind:isTV?"series":"movie",imdbId:r.manualMatch?.providerIds?.Imdb||r.jellyfinIdentity?.providerIds?.Imdb||""},blob:art?.blob||null};if(art?.blob||id==="resume"||id==="next")return result;if(!movieFallback)movieFallback=result;
 }
 return movieFallback;
}

function syncCinema(){
 const n=cinema,recordings=n.main.classList.contains("dk-dvr-active"),live=n.main.classList.contains("dk-live-active")||recordings,home=homePage==="home",watch=homePage==="watch",collections=homePage==="collections",studioOpen=Boolean($("dkStudio")?.open);
 const start=homePage==="start"&&!live&&!studioOpen;
 n.main.classList.toggle("dk-start-active",start);n.shell.classList.toggle("dk-start-shell",start);
 if(start&&!$("dkExperimental")&&window.DKExperimental)window.DKExperimental.open({mount:n.main,launch:id=>id==="dkNavStudio"?openStudio("video"):$(id)?.click(),getLive:()=>({dkSidebarServer:jfLast?.state||"Unknown"}),getMedia:metroMedia,openMedia:(selection,tileId)=>selection?.radioStationId?void window.DKLiveTV?.playMetroRadio(selection):tileId==="resume"&&selection?.local?void openVideo(catalogueItem(selection.local.id)||selection.local):openDiscoverDetails(selection),mediaAction:metroMediaAction});
 if(!start)$("dkExperimental")?.dkDispose?.();
 n.shell.classList.toggle("dk-cinema-home",home&&!live&&!studioOpen);n.shell.classList.toggle("dk-cinema-watch",watch&&!live&&!studioOpen);
 n.syncViewSwitches();
 // The dedicated Movies and TV Shows grids use matching larger covers.
 // Episode stills, Home shelves, Watchlist and Collections keep their sizes.
 n.shell.classList.toggle("dk-cinema-large-title-posters",
  !home&&!watch&&!collections&&!live&&!studioOpen&&
  (mode==="movie"||mode==="tv"&&!selectedSeries));
 for(const {group} of n.viewSwitches)group.hidden=live||studioOpen;
 if($("dkBoxSetTools"))$("dkBoxSetTools").hidden=!collections||live;
 // Cinema browsing uses its single top filter bar, not a second category/clear row.
 if(collectionTools)collectionTools.bar.hidden=true;
 n.discoverSection.hidden=!home||live;
 n.discoverHeading.hidden=!home||live;n.hero.hidden=!home||live||discoverMinimized;
 n.shelves.hidden=!(home||watch)||live;n.collection.hidden=home||watch||live;
 n.filters.hidden=live||studioOpen;for(const control of Object.values(n.controls))control.hidden=collections;
 const dedicated=!start&&!home&&!watch&&!collections&&!live&&!studioOpen;n.advanced.hidden=!dedicated||mode!=="movie";n.advancedTV.hidden=!dedicated||mode!=="tv"||!!selectedSeries;n.advancedTV.textContent=tvSmartActive()?"Advanced TV Filters (active)":"Advanced TV Filters";n.history.hidden=!dedicated;n.watchLater.hidden=!dedicated;n.creditsBrowser.hidden=!dedicated;n.metadataAudit.hidden=!dedicated;n.playlists.hidden=!dedicated;
 if(home&&!live)decorateDiscover();
 n.addFolder.hidden=home||watch||collections||live;
 n.rescan.hidden=n.addFolder.hidden||studioOpen;n.fullScan.hidden=n.rescan.hidden;
 n.clearCollection.hidden=n.rescan.hidden;n.forgetFolder.hidden=n.rescan.hidden||!nativeBridge?.removeLibrarySource;
 n.clearCollection.textContent=mode==="tv"?"Clear TV":"Clear Movies";
 syncScanButton();
 if(!n.addFolder.hidden){
  n.addFolder.setAttribute("aria-label","Add "+(mode==="tv"?"TV Shows":"Movies")+" folder");
 }
 $("continueSection").hidden=!home||live;
 $("libraryUpNextSection").hidden=!home||live;
 if(home&&!live)applyHomeShelfFolds();
 if(!home||live){if(featureTimer||externalBusy||externalShowing)clearFeature();}
 n.heading.textContent=studioOpen?"DVR Centre":recordings?say("DVR Centre","DVR Centre"):live?(window.DKLiveTV?.isRadio?.()?"Radio TV":say("Live TV","Прямой эфир")):home?"Library":watch?say("Favourites","Список просмотра"):collections?say("Collections","Коллекции"):mode==="tv"?say("TV Shows","Сериалы"):collectionFilter.kind==="collection"?say("Collections","Коллекции"):say("Movies","Фильмы");
 // Count available library titles, not individual TV episodes. Preserve
 // source records and use the existing series grouping; never mutate data.
 n.titleCount.hidden=home||watch||collections||live||studioOpen;
 const summary=cinemaFacets();
 if(!n.titleCount.hidden){
  const total=summary[mode].count;
  n.titleCount.textContent=(mode==="tv"?"TV Shows":"Movies")+" ("+total.toLocaleString("en-US")+")";
 }
 const settingsOpen=Boolean(document.getElementById("dkInlineLibrarySettings")?.open);
 const skinsOpen=Boolean(document.getElementById("dkStudioSkins")?.open);
 const addonsOpen=Boolean(document.querySelector("dialog.dk-foreign-addons-dialog[open]"));
 const selected=settingsOpen?"librarySettings":addonsOpen?"dkNavAddons":skinsOpen?"dkNavSkins":studioOpen?"dkNavRecordings":recordings?"dkNavRecordings":live?(window.DKLiveTV?.isRadio?.()?"libraryRadio":"libraryLiveTV"):start?"dkNavHome":home?"dkNavLibrary":watch?"dkNavWatch":collections?"dkNavCollections":mode==="tv"?"tabTV":collectionFilter.kind==="collection"?"dkNavCollections":"tabMovies";
 for(const b of n.side.querySelectorAll(".dk-cinema-nav-button")){const label=say(b.dataset.en,b.dataset.ru);const span=b.querySelector(".dk-cinema-nav-label");if(span)span.textContent=label;b.title=label;b.setAttribute("aria-label",label);if(b.id===selected)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");if(b.hasAttribute("aria-selected"))b.setAttribute("aria-selected",String(b.id===selected));}
 const shortcut=$("dkSidebarServer");if(shortcut){shortcut.querySelector(".dk-cinema-nav-label").textContent=say("Server","Сервер");if(jfLast)paintJellyfinState(jfLast);else shortcut.setAttribute("aria-label",say("Server Settings","Настройки сервера"));}
 n.collapse.setAttribute("aria-label",say("Toggle sidebar","Свернуть или развернуть меню"));
 n.input.placeholder=home?"Search library":watch?"Search favourites":collections?"Search collections":mode==="tv"?"Search TV shows":"Search movies";n.input.setAttribute("aria-label",n.input.placeholder);if(document.activeElement!==n.input)n.input.value=homeFilters.query;
 const {genres,years}=summary[home||watch?"both":mode];
 setOptions("genre",say("Genre","Жанр"),[["",say("All genres","Все жанры")],...genres.map(g=>[g,g])]);
 setOptions("year",say("Year","Год"),[["",say("All years","Все годы")],...years.map(y=>[y,String(y)])]);
 setOptions("rating",say("Rating","Рейтинг"),[["",say("Any rating","Любой рейтинг")],["6","6+"],["7","7+"],["8","8+"],["9","9+"]]);
 setOptions("watched",say("Viewing status","Статус просмотра"),[["",say("All statuses","Все статусы")],["watched",say("Watched","Просмотрено")],["unwatched",say("Unwatched","Не просмотрено")],["progress",say("In progress","В процессе")]]);
 setOptions("sort",say("Sort","Сортировка"),[["title",say("Title A–Z","Название А–Я")],["reverse",say("Title Z–A","Название Я–А")],["year",say("Year","Год")],["rating",say("Rating","Рейтинг")],["played",say("Last watched","Последний просмотр")]]);
 n.reset.textContent=say("Clear Filters","Сбросить фильтры");n.movies.title.textContent=watch?"Favourite Movies":"Movies ("+summary.movie.count.toLocaleString("en-US")+")";n.tv.title.textContent=watch?"Favourite TV Shows":"TV Shows ("+summary.tv.count.toLocaleString("en-US")+")";n.episodes.list.parentElement.hidden=!watch;
 for(const x of [n.movies,n.tv,n.episodes])x.apply();
}
let collectionBrowseId=null,collectionFetchAt=0,collectionFetchBusy=false,collectionFetchError=false;
function collectionRows(group){
 ensureCatalogueIndex();
 const members=new Set(group.members.map(preferredId));
 return [...members].map(catalogueItem).filter(r=>r&&r.kind==="movie"&&cinemaEligible(r)).sort((a,b)=>(Number(a.year)||9999)-(Number(b.year)||9999)||nameSort(a.title,b.title)||rowById.get(a.id)-rowById.get(b.id));
}
async function refreshAutomaticCollections(force=false){
 if(collectionFetchBusy||(!force&&Date.now()-collectionFetchAt<300000))return;
 window.DKCollections.rebuildLocal(all);
 if(force)collectionArtMisses.clear();
 collectionFetchBusy=true;collectionFetchAt=Date.now();collectionFetchError=false;
 try{
  const data=await jfCall("collections",{force:force?"1":"0"});
  if(!Array.isArray(data))throw Error("Invalid collections");
  const ids=new Map();
  for(const row of all)if(row.kind==="movie"&&row.jellyfinIdentity?.itemId){const key=row.jellyfinIdentity.itemId;if(!ids.has(key))ids.set(key,[]);ids.get(key).push(row.id);}
  window.DKCollections.setAutomatic(data.map(g=>({...g,members:(g.members||[]).flatMap(id=>ids.get(id)||[])})));
 }catch(_){collectionFetchError=true;}
 finally{collectionFetchBusy=false;if(homePage==="collections")void render();else if(homePage==="home")paintLibraryUpNext();}
}
// Collection art is deliberately isolated from all member movie artwork.
const collectionArtPending=new Map(),collectionArtMisses=new Set();
const collectionArtKey=group=>"collection-cover:v2:"+String(group.artName||group.name).normalize("NFKC").trim().toLowerCase();
const collectionPosterURL=value=>typeof value==="string"&&/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i.test(value)?value:null;
// TMDb collection 645. Historical collection metadata provides the poster path;
// do not confuse this collection poster with a member's poster_path.
const collectionPosterSeeds={"james bond collection":"https://image.tmdb.org/t/p/w342/HORpg5CSkmeQlAolx3bKMrKgfi.jpg"};
function collectionPosterSources(group){
 const urls=[];
 for(const row of group.rows||[]){
  const details=row.movieDetails||{};
  if(seriesKey(details.collectionName)===seriesKey(group.name)){
   const url=collectionPosterURL(details.collectionPoster);if(url)urls.push(url);
  }
 }
 const seed=collectionPosterSeeds[seriesKey(group.name)];if(seed)urls.push(seed);
 return [...new Set(urls)];
}
function collectionCover(group){
 const box=coverShell();
 const art=create("span","dk-collection-cover");
 art.append(create("span","dk-collection-cover-mark","▣"),create("strong",null,window.DKCollections.displayName(group.name)),create("small",null,say("MOVIE COLLECTION","КОЛЛЕКЦИЯ ФИЛЬМОВ")));
 box.replaceChildren(art);
 return box;
}
async function validCollectionImage(blob){
 if(!blob||!/^image\/(jpeg|png|webp)$/.test(blob.type)||!blob.size||blob.size>3*1024*1024)return false;
 try{const bitmap=await createImageBitmap(blob);const valid=bitmap.width>0&&bitmap.height>0&&bitmap.width<=8192&&bitmap.height<=8192;bitmap.close();return valid;}catch(_){return false;}
}
async function getCollectionArt(group){
 const key=collectionArtKey(group);
 if(collectionArtPending.has(key))return collectionArtPending.get(key);
 const work=(async()=>{
  const cached=await store.artwork(key);if(cached?.blob)return cached.blob;
  if(collectionArtMisses.has(key)||!nativeBridge?.metadataRequest)return null;
  // Only a collection provider image is allowed. Never use artId(member).
  const urls=[];
  if(group.id)urls.push(["dk-jellyfin://catalog/collection-image?"+new URLSearchParams({id:group.id}),"Jellyfin collection"]);
  for(const url of collectionPosterSources(group))urls.push([url,"TMDb collection"]);
  for(const [url,credit] of urls){
   try{
    const result=await nativeBridge.metadataRequest(url,"image");
    if(!result.ok)continue;
    const blob=new Blob([result.bytes],{type:result.mime});
    if(!await validCollectionImage(blob))continue;
    if(await store.saveArtwork(key,blob,credit))return blob;
    return (await store.artwork(key))?.blob||null;
   }catch(_){}
  }
  collectionArtMisses.add(key);return null;
 })().finally(()=>collectionArtPending.delete(key));
 collectionArtPending.set(key,work);return work;
}
async function paintCollectionArt(box,group,epoch){
 try{const blob=await getCollectionArt(group);if(blob)displayArtwork({box,epoch},blob);}catch(_){}
}
async function collectionArtworkDialog(group){
 const key=collectionArtKey(group),{dialog,message,close}=localEditDialog(say("Collection artwork","Обложка коллекции"));
 const source=create("input");source.type="file";source.accept="image/jpeg,image/png,image/webp";
 source.setAttribute("aria-label",say("Choose collection image","Выбрать изображение коллекции"));
 const save=create("button","btn",say("Save artwork","Сохранить обложку")),refresh=create("button","btn",say("Refresh automatic artwork","Обновить автоматическую обложку"));
 save.type=refresh.type="button";save.disabled=true;
 const preview=create("img","dk-art-preview");preview.hidden=true;
 let chosen=null,previewURL=null,busy=false,revision=0;
 const setBusy=value=>{busy=value;source.disabled=close.disabled=refresh.disabled=value;save.disabled=value||!chosen;};
 dialog.addEventListener("close",()=>{revision++;if(previewURL)URL.revokeObjectURL(previewURL);});
 dialog.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
 source.addEventListener("change",async()=>{
  const n=++revision,file=source.files?.[0];chosen=null;save.disabled=true;
  if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;preview.hidden=true;
  const valid=await validCollectionImage(file);if(n!==revision||!dialog.open)return;
  if(!valid){message.textContent=say("Choose a JPEG, PNG or WebP image up to 3 MB.","Выберите изображение до 3 МБ в поддерживаемом формате.");return;}
  chosen=file;previewURL=URL.createObjectURL(file);preview.src=previewURL;preview.hidden=false;save.disabled=false;message.textContent="";
 });
 save.addEventListener("click",async()=>{
  if(busy||!chosen)return;setBusy(true);
  try{await collectionArtPending.get(key);if(!await store.saveArtwork(key,chosen,"Manual collection",true))throw Error();collectionArtMisses.delete(key);dialog.close();await render();}
  catch(_){message.textContent=say("Could not save artwork.","Не удалось сохранить обложку.");setBusy(false);}
 });
 refresh.addEventListener("click",async()=>{
  if(busy)return;setBusy(true);
  try{await collectionArtPending.get(key);await store.removeArtwork(key);collectionArtMisses.delete(key);dialog.close();await render();}
  catch(_){message.textContent=say("Could not refresh artwork.","Не удалось обновить обложку.");setBusy(false);}
 });
 const actions=create("div","dk-collection-art-dialog");actions.append(save,refresh,close);
 dialog.append(create("strong",null,window.DKCollections.displayName(group.name)),source,preview,message,actions);dialog.showModal();
}

function manageCustomCollection(group=null){
 const api=window.DKCollections;if(!api||group&&!api.editableCollection(group.name))return;
 const dlg=create("dialog","dk-library-filter-dialog"),form=create("div","dk-library-filter-form"),name=create("input","select"),description=create("textarea","select"),order=create("select","select"),search=create("input","select"),only=create("input"),onlyLabel=create("label","dk-watchlist-filter"),list=create("div","dk-library-history-list"),msg=create("p","helper"),count=create("p","helper"),actions=create("div","dk-media-detail-actions");
 name.placeholder="Collection name";name.maxLength=100;name.value=group?.name||"";name.setAttribute("aria-label","Collection name");
 description.placeholder="Collection description (optional)";description.maxLength=3000;description.rows=3;description.value=group?.description||"";description.setAttribute("aria-label","Collection description");
 for(const [v,t] of [["release","Release year, oldest first"],["title","Title A–Z"],["newest","Release year, newest first"]]){const o=create("option",null,t);o.value=v;order.append(o);}order.value=group?.order||"release";order.setAttribute("aria-label","Collection movie order");
 search.type="search";search.placeholder="Find movies to add";search.setAttribute("aria-label","Search movies to add");only.type="checkbox";onlyLabel.append(only,create("span",null,"Selected only"));
 const selected=new Set(group?.members||[]),rows=new Map();
 for(const r of catalogueKind("movie")){if(r.userHidden||r.scopeExcluded||r.resetArchived||!cinemaEligible(r))continue;const id=preferredId(r.id);if(!rows.has(id))rows.set(id,catalogueItem(id)||r);}
 const movies=[...rows.values()].sort((a,b)=>nameSort(a.title,b.title)||Number(a.year||0)-Number(b.year||0)),movieIds=new Set(rows.keys());
 const isSelected=r=>[...selected].some(id=>preferredId(id)===preferredId(r.id));
 let limit=100,searchTimer=null;
 const more=cinemaButton("Show more","Show more",()=>{limit+=100;draw();});
 function draw(){
  const activeIds=new Set([...selected].map(preferredId)),q=seriesKey(search.value);
  const visible=movies.filter(r=>(!only.checked||activeIds.has(preferredId(r.id)))&&(!q||seriesKey([r.title,r.year,r.filename].filter(Boolean).join(" ")).includes(q)));
  list.replaceChildren();
  for(const r of visible.slice(0,limit)){const line=create("label","dk-collection-membership"),check=create("input");check.type="checkbox";check.checked=activeIds.has(preferredId(r.id));check.onchange=()=>{if(check.checked)selected.add(r.id);else for(const id of [...selected])if(preferredId(id)===preferredId(r.id))selected.delete(id);draw();};line.append(check,create("span",null,r.title+(r.year?" ("+r.year+")":"")));list.append(line);}
  const unavailable=[...selected].filter(id=>!movieIds.has(preferredId(id))).length;count.textContent=activeIds.size+" selected · "+unavailable+" unavailable saved file reference(s) retained · "+Math.min(limit,visible.length)+" of "+visible.length+" matching movies.";
  more.hidden=visible.length<=limit;if(!visible.length)list.append(create("p","helper","No matching local movies."));
 }
 search.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{limit=100;draw();},120);};only.onchange=()=>{limit=100;draw();};
 const save=cinemaButton("Save Collection","Save Collection",()=>{if(!api.saveCustomCollection(group?.name||"",{name:name.value,description:description.value,order:order.value,members:[...selected]})){msg.textContent="Could not save. Choose a unique name not reserved by an automatic collection, and keep membership within 10,000 files.";return;}collectionBrowseId=seriesKey(name.value.trim());dlg.close();void render();});
 actions.append(save);
 if(group){actions.append(cinemaButton("Delete Collection","Delete Collection",()=>{if(!confirm("Delete the collection "+group.name+"? Your movie files, Favourites and viewing history will not be deleted."))return;if(!api.deleteCustomCollection(group.name)){msg.textContent="Could not delete collection.";return;}collectionBrowseId=null;dlg.close();void render();}));}
 actions.append(cinemaButton("Cancel","Cancel",()=>dlg.close()));form.append(name,description,order,search,onlyLabel);dlg.append(create("h2",null,group?"Manage collection":"Create collection"),create("p","helper","Choose local movies and save all changes together. Unavailable saved members are retained. Automatic collections are managed separately."),form,count,list,more,msg,actions);document.body.append(dlg);dlg.addEventListener("close",()=>{clearTimeout(searchTimer);dlg.remove();},{once:true});draw();dlg.showModal();
}


function manageSmartCollection(group=null){
 const api=window.DKCollections,dlg=create("dialog","dk-library-filter-dialog"),form=create("div","dk-library-filter-form"),rules=create("div","dk-library-history-list"),msg=create("p","helper"),preview=create("p","helper"),name=create("input","select"),description=create("textarea","select"),match=create("select","select"),order=create("select","select");
 const opt=(v,t)=>{const o=create("option",null,t);o.value=v;return o;};
 const fields=[["title","Title"],["genre","Genre"],["decade","Decade"],["year","Release year"],["actor","Cast"],["director","Director"],["studio","Studio"],["country","Country"],["certificate","Age rating"],["edition","Edition"],["personalRating","Your rating"],["favorite","Favourite"],["watched","Watched"]];
 name.placeholder="Smart collection name";name.value=group?.name||"";name.maxLength=100;name.setAttribute("aria-label","Collection name");
 description.placeholder="Description (optional)";description.value=group?.description||"";description.maxLength=3000;description.setAttribute("aria-label","Collection description");
 match.append(opt("all","Match all rules (AND)"),opt("any","Match any rule (OR)"));match.value=group?.match||"all";match.setAttribute("aria-label","Rule matching mode");
 order.append(opt("release","Release year, oldest first"),opt("title","Title A–Z"),opt("newest","Release year, newest first"));order.value=group?.order||"release";order.setAttribute("aria-label","Collection sort");
 const movies=catalogueKind("movie").filter(cinemaEligible),editors=[],optionsCache=new Map();
 const values=k=>{if(!optionsCache.has(k))optionsCache.set(k,api.options(movies,k));return optionsCache.get(k);};
 const data=()=>({name:name.value.trim(),description:description.value,match:match.value,order:order.value,rules:editors.map(e=>({field:e.field.value,op:e.op.value,value:e.value.value.trim()}))});
 let timer=null,closed=false;
 function update(){clearTimeout(timer);timer=setTimeout(()=>{if(closed)return;const d=data();if(!d.rules.length||d.rules.some(r=>!r.value)){preview.textContent="Complete every rule to preview matches.";return;}const count=api.smartCollectionMembers(movies,{...d,name:d.name||"Preview"}).length;preview.textContent=count+" matching local movie(s). Membership updates as the library changes.";},180);}
 function addRule(initial={field:"genre",op:"is",value:""}){
  if(editors.length>=12)return;
  const box=create("div","dk-library-history-row"),field=create("select","select"),op=create("select","select"),inputWrap=create("div"),e={box,field,op,value:null};
  field.append(...fields.map(([k,t])=>opt(k,t)));field.value=initial.field;field.setAttribute("aria-label","Rule field");op.setAttribute("aria-label","Rule operator");
  function sync(preferred="",operator=""){
   const k=field.value;op.replaceChildren(...(k==="title"?[opt("contains","Contains"),opt("notContains","Does not contain")]:[opt("is","Is"),opt("isNot","Is not")]));if(operator)op.value=operator;
   let input;
   if(k==="title"){input=create("input","select");input.placeholder="Text to match";input.maxLength=250;input.value=preferred;}
   else{input=create("select","select");const choices=k==="favorite"||k==="watched"?["yes","no"]:values(k);input.append(opt("","Choose a value"),...choices.map(v=>opt(v,k==="edition"?editionName(v)||v:k==="decade"?v+"s":v)));if(preferred&&!choices.includes(preferred))input.append(opt(preferred,preferred+" (saved)"));input.value=preferred;}
   input.setAttribute("aria-label","Rule value");input.oninput=update;input.onchange=update;e.value=input;inputWrap.replaceChildren(input);update();
  }
  field.onchange=()=>sync();op.onchange=update;const remove=cinemaButton("Remove rule","Remove rule",()=>{const i=editors.indexOf(e);if(i>=0)editors.splice(i,1);box.remove();update();});
  box.append(field,op,inputWrap,remove);editors.push(e);rules.append(box);sync(initial.value,initial.op);
 }
 form.append(name,description,match,order);match.onchange=update;
 const actions=create("div","dk-media-detail-actions");
 const save=cinemaButton("Save smart collection","Save smart collection",()=>{if(!api.saveSmartCollection(group?.name||"",data())){msg.textContent="Could not save. Choose a unique name and complete all rules.";return;}collectionBrowseId=seriesKey(name.value.trim());dlg.close();void render();});
 actions.append(save);
 if(group)actions.append(cinemaButton("Delete smart collection","Delete smart collection",()=>{if(!confirm("Delete this rule-based collection? Your movies and viewing history will remain unchanged."))return;if(!api.deleteSmartCollection(group.name)){msg.textContent="Could not delete collection.";return;}collectionBrowseId=null;dlg.close();void render();}));
 actions.append(cinemaButton("Cancel","Cancel",()=>dlg.close()));
 dlg.append(create("h2",null,group?"Edit smart collection":"Create smart collection"),create("p","helper","Build a collection from up to 12 rules. Movies with unknown metadata do not satisfy either a positive or negative metadata rule."),form,rules,cinemaButton("Add rule","Add rule",()=>addRule()),preview,msg,actions);document.body.append(dlg);dlg.addEventListener("close",()=>{closed=true;clearTimeout(timer);dlg.remove();},{once:true});for(const r of group?.rules||[{field:"genre",op:"is",value:""}])addRule(r);dlg.showModal();
}

function renderCollections(){
 const list=$("libraryCollection"),section=cinema.collection,api=window.DKCollections;
 $("seriesDetail").hidden=true;$("emptyLibrary").hidden=true;$("loadMoreLibrary").hidden=true;
 $("continueSection").hidden=true;cinema.shelves.hidden=true;list.classList.remove("dk-cinema-episodes");
 if(collectionTools)collectionTools.bar.hidden=true;
 let toolbar=$("dkBoxSetTools");
 if(!toolbar){toolbar=create("div","dk-boxset-tools");toolbar.id="dkBoxSetTools";list.before(toolbar);}
 toolbar.hidden=false;toolbar.replaceChildren();
 const favoriteRows=[...all.filter(r=>r.kind==="movie"&&api.has(r)),...uniqueSeries(all.filter(r=>r.kind==="tv"&&api.has(r,"series"))),...all.filter(r=>r.kind==="tv"&&api.has(r,"episode"))].filter(cinemaEligible);const favoriteGroup={name:"Favorites",favorite:true,rows:favoriteRows,members:favoriteRows.map(r=>r.id)};
 const smartGroups=api.smartCollectionGroups(catalogueKind("movie").filter(cinemaEligible));
 const allGroups=[favoriteGroup,...[...api.groups(),...smartGroups].filter(g=>seriesKey(g.name)!=="favorites").map(g=>({...g,rows:collectionRows(g)})).filter(g=>!g.automatic||g.rows.length).sort((a,b)=>nameSort(a.name,b.name))];
 const q=seriesKey(homeFilters.query);const predicate=makeCinemaPredicate({query:homeFilters.query});
 const groups=allGroups.filter(g=>!q||seriesKey(g.name).includes(q)||g.rows.some(predicate));
 const chosen=allGroups.find(g=>seriesKey(g.name)===collectionBrowseId);
 list.replaceChildren();
 const refresh=cinemaButton("Refresh Collections","Обновить коллекции",()=>void refreshAutomaticCollections(true));
 refresh.disabled=collectionFetchBusy;
 toolbar.append(refresh,cinemaButton("Create Collection","Create Collection",()=>manageCustomCollection()),cinemaButton("Create Smart Collection","Create Smart Collection",()=>manageSmartCollection()));
 if(chosen){
  toolbar.prepend(cinemaButton("All Collections","Все коллекции",()=>{collectionBrowseId=null;void render();}));
  if(!chosen.favorite){if(chosen.smart)toolbar.append(cinemaButton("Edit Smart Rules","Edit Smart Rules",()=>manageSmartCollection(chosen)));else if(api.editableCollection(chosen.name))toolbar.append(cinemaButton("Manage Collection","Manage Collection",()=>manageCustomCollection(chosen)));toolbar.append(cinemaButton("Collection Artwork","Collection Artwork",()=>void collectionArtworkDialog(chosen)));}
  if(chosen.description)toolbar.append(create("p","helper",chosen.description));
  $("collectionTitle").textContent=chosen.favorite?"Favourites":api.displayName(chosen.name);
  const matching=chosen.rows.filter(predicate);if(chosen.order==="title")matching.sort((a,b)=>nameSort(a.title,b.title));else if(chosen.order==="newest")matching.sort((a,b)=>(Number(b.year)||0)-(Number(a.year)||0)||nameSort(a.title,b.title));$("collectionCount").textContent=matching.length+(chosen.favorite?" favourites":" movies");
  virtualGrid(list,matching,row=>createCard(row,{series:!!(chosen.favorite&&row.kind==="tv"&&api.has(row,"series")&&!api.has(row,"episode"))}),row=>artId(row,!!(chosen.favorite&&row.kind==="tv"&&api.has(row,"series")&&!api.has(row,"episode"))));if(!matching.length)list.append(create("p","helper",chosen.favorite?"No matching favourites.":"No matching movies."));
 }else{
  collectionBrowseId=null;$("collectionTitle").textContent=say("Your Collections","Ваши коллекции");$("collectionCount").textContent=say(groups.length+" collections",groups.length+" коллекций");
  const epoch=renderEpoch;
  const makeGroupCard=group=>{
   const card=create("button","library-card dk-boxset-card");card.type="button";
   const box=collectionCover(group);card.append(box,create("span","library-card-title",group.favorite?"Favourites":api.displayName(group.name)),create("span","library-card-detail",say(group.rows.length+" movies",group.rows.length+" фильмов")));
   card.addEventListener("click",()=>{collectionBrowseId=seriesKey(group.name);void render();});
   card.addEventListener("contextmenu",event=>{event.preventDefault();void collectionArtworkDialog(group);});
   card.addEventListener("keydown",event=>{if(event.key==="ContextMenu"||event.shiftKey&&event.key==="F10"){event.preventDefault();void collectionArtworkDialog(group);}});
   card.title=say("Open collection · Right-click for artwork","Открыть коллекцию · Правая кнопка для выбора обложки");
   if(!group.favorite)void paintCollectionArt(box,group,epoch);else card.querySelector(".dk-collection-cover-mark").textContent="★";
   return card;
  };
  for(const [label,items] of [["Favourites",groups.filter(g=>g.favorite)],["Automatic Collections",groups.filter(g=>!g.favorite&&g.automatic)],["My Collections",groups.filter(g=>!g.favorite&&!g.automatic&&!g.smart)],["Smart Collections",groups.filter(g=>g.smart)]]){const section=create("details","dk-collection-category");section.open=true;section.append(create("summary",null,label+" ("+items.length+")"));const grid=create("div","library-posters dk-collection-category-grid");section.append(grid);list.append(section);if(items.length){virtualGrid(grid,items,makeGroupCard);section.addEventListener("toggle",()=>{if(section.open)window.dispatchEvent(new Event("resize"));});}else grid.append(create("p","helper","No collections in this section."));}
  if(!groups.length)list.append(create("p","helper",q?"No matching collections.":say("No collections yet. Add films from the same series or refresh their metadata.","Коллекций пока нет. Добавьте фильмы одной серии или обновите их метаданные.")));
 }
 if(collectionFetchError)toolbar.append(create("p","helper",say("Server collections unavailable. Local and saved collections remain accessible.","Коллекции сервера недоступны. Локальные и сохранённые коллекции доступны.")));
 else if(collectionFetchBusy)toolbar.append(create("p","helper",say("Refreshing collections…","Обновление коллекций…")));
 void refreshAutomaticCollections();
}
async function renderHome(epoch){
 const n=cinema,home=homePage==="home",rows=await filterCinema(all,epoch,cinemaEligible);
 if(!rows||epoch!==renderEpoch)return;
 const movies=sortCinema(rows.filter(r=>r.kind==="movie"&&(home||window.DKCollections?.has(r)))),tv=sortCinema(uniqueSeries(rows.filter(r=>r.kind==="tv"&&(home||window.DKCollections?.has(r,"series"))))),episodes=home?[]:sortCinema(rows.filter(r=>r.kind==="tv"&&window.DKCollections?.has(r,"episode")));
 for(const [s,items,series] of [[n.movies,movies,false],[n.tv,tv,true],[n.episodes,episodes,false]]){
  if(s.list.hidden||s.list.parentElement.hidden){s.list.replaceChildren();continue;}
  virtualGrid(s.list,items,r=>createCard(r,{series}),r=>artId(r,series));
  if(!items.length)s.list.append(create("p","helper",say("No matching titles.","Нет подходящих наименований.")));
 }
 $("libraryCollection").replaceChildren();
 if(home){const resume=$("continueWatching"),scroll=resume.scrollLeft,previousFirst=resume.firstElementChild?.dataset.libraryId;resume.replaceChildren(...orderedContinueRows().filter(cinemaEligible).filter(matchesCinema).map(r=>createCard(r,{resume:true})));resume.scrollLeft=scroll;revealNewestContinue(resume,previousFirst);if(!featureTimer&&!externalBusy)nextLocal();}
 else $("continueWatching").replaceChildren();
 if(home){const next=$("libraryUpNext"),first=next.firstElementChild?.dataset.libraryId,scroll=next.scrollLeft;next.replaceChildren();paintLibraryUpNext();if(first&&next.firstElementChild?.dataset.libraryId===first)next.scrollLeft=scroll;}
 if(home)applyHomeShelfFolds();
 if(!scanning&&!maintaining)status("Library loaded from local cache.","Медиатека загружена из локального хранилища.");
 $("folderSummary").textContent=scanFolderSummary();
}

async function addToMyTV(row,wholeSeries){
 if(!row||!nativeBridge?.virtualTV)return;
 const ids=(wholeSeries?seriesRows(row):[row]).map(r=>r.id);
 const dlg=create("dialog","dk-collection-dialog"),title=create("h2",null,"Add to My TV Channel"),select=create("select","btn"),message=create("p","helper"),save=create("button","btn","Add to Rotation"),cancel=create("button","btn","Close");
 select.setAttribute("aria-label","My TV channel");save.type=cancel.type="button";save.disabled=true;cancel.onclick=()=>dlg.close();dlg.append(title,create("p","helper",(wholeSeries?displaySeriesName(row):row.title||row.episodeTitle)+" · "+ids.length+" video(s)"),select,message,save,cancel);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal();
 try{const state=await nativeBridge.virtualTV("status");if(!dlg.open)return;for(const c of (state.channels||[]).filter(c=>c.kind!=="radio")){const option=create("option",null,c.number+" · "+c.name);option.value=c.id;select.append(option);}save.disabled=!select.options.length;}catch(e){message.textContent=String(e.message||e);}
 save.onclick=async()=>{save.disabled=true;try{const result=await nativeBridge.virtualTV("rotation-add",{id:select.value,ids});message.textContent=result.added+" video(s) assigned to rotation."; }catch(e){message.textContent=String(e.message||e);}finally{save.disabled=false;}};
}
function connect(){
  setupCollectionTools();
  $("addToMyTV")?.addEventListener("click",()=>{const row=contextRow,series=contextSeries;hideContextMenu();void addToMyTV(row,series);});
  window.addEventListener("dk-favorites-changed",()=>{metroPools=null;refreshFavoriteStars();if(homePage==="watch"||homePage==="collections"){const route=routeKey(navView()),y=window.scrollY,mainY=cinema?.main.scrollTop||0;void render().then(()=>{if(route!==routeKey(navView()))return;window.scrollTo({top:y,behavior:"instant"});if(cinema)cinema.main.scrollTop=mainY;});}});
  for(const [id,scope,action] of [["seriesDetails","series",showTVDetails],["seasonDetails","season",showTVDetails],["editSeriesDetails","series",editHierarchyDialog],["editSeasonDetails","season",editHierarchyDialog],["seasonArtwork","season",chooseArtworkDialog]]){
    $(id)?.addEventListener("click",()=>{const row=tvRepresentative(scope);if(row)void action(row,scope);});
  }
  $("watchlistAction")?.addEventListener("click",()=>{const row=contextRow,scope=contextSeries?"series":"episode";hideContextMenu();if(!row||!window.DKCollections)return;if(!window.DKCollections.toggle(row,scope)){status("Could not save favourite.","Не удалось сохранить список просмотра.",true);return;}refreshFavoriteStars();});
  $("addToPlaylist")?.addEventListener("click",()=>{const row=contextRow,series=contextSeries;hideContextMenu();if(row)openMediaPlaylists(row,series);});
  $("watchLaterAction")?.addEventListener("click",()=>{const row=contextRow,series=contextSeries;hideContextMenu();if(!row)return;if(!toggleWatchLater(row,series))alert("Could not save Watchlist.");});
   $("manageMovieCollection")?.addEventListener("click",()=>{const row=contextRow;hideContextMenu();collectionDialog(row,"collection");});
  $("manageMovieEdition")?.addEventListener("click",()=>{const row=contextRow;hideContextMenu();collectionDialog(row,"edition");});
  $("movieDetailsAction").addEventListener("click",()=>void showMovieDetails());
  $("watchMovieTrailer").addEventListener("click",()=>{const row=contextRow;hideContextMenu();if(row?.kind==="movie")showCinemaTrailer(previewTitle(row));});
  $("refreshMovieMetadata").addEventListener("click",()=>void refreshSelection());
  $("fixMatch").addEventListener("click",()=>void showFixMatch());
  $("editLocalMetadata").addEventListener("click",()=>void editMetadataDialog());
  $("localSidecar").addEventListener("click",()=>void localSidecarDialog());
  $("chooseArtwork").addEventListener("click",()=>void chooseArtworkDialog());
  $("chooseBackground").addEventListener("click",()=>void chooseArtworkDialog(null,null,true));
  $("seriesBackground").addEventListener("click",()=>{const row=tvRepresentative("series");if(row)void chooseArtworkDialog(row,"series",true);});
  $("seriesBackground").textContent=say("Series Background","Фон сериала");
  $("reclassifyMedia").addEventListener("click",()=>void reclassifyDialog());
  if(nativeBridge?.metadataRequest){$("jellyfinPower")?.addEventListener("click",()=>void toggleJellyfinPower());paintJellyfinState({state:"unknown",enabled:false,controllable:false});void pollJellyfin();setInterval(pollJellyfin,2000);}
  $("movieDetailsClose").addEventListener("click",()=>$("movieDetailsDialog").close());
  $("movieDetailsDialog").addEventListener("close",()=>{detailMovieId=null;const poster=$("movieDetailsPoster");if(poster?.dataset.url){URL.revokeObjectURL(poster.dataset.url);delete poster.dataset.url;poster.removeAttribute("src");poster.hidden=true;}clearBackdrop($("movieDetailsDialog"));const p=$("movieDetailsDialog").querySelector(".dk-person-credits");p?.dispose?.();p?.remove();});
  $("markWatched").addEventListener("click",()=>markContext(true));
  $("markUnwatched").addEventListener("click",()=>markContext(false));
  $("watchedFilter").addEventListener("change",event=>{watchedFilter=event.target.value;visibleCount=72;void render();});
  for(const [id,watched] of [["markSeasonWatched",true],["markSeasonUnwatched",false]]){
    $(id).addEventListener("click",()=>void markHistory(catalogueSeries(selectedSeries).filter(row=>row.season===selectedSeason),watched));
  }
  $("removeContinueWatching").addEventListener("click",()=>void removeContinueWatching());
  $("removeLibraryUpNext")?.addEventListener("click",dismissLibraryUpNext);
  $("removeFromLibrary").addEventListener("click",()=>void removeFromLibrary());
  $("showInFolder").addEventListener("click",()=>void showInFolder());
  $("locateFile").addEventListener("click",()=>{const row=contextRow;hideContextMenu();void recoverFile(row,true);});
  $("deleteFromDisk").addEventListener("click",()=>void deleteFromDisk());
  document.addEventListener("pointerdown",event=>{
    if(!event.target.closest("#libraryContextMenu"))hideContextMenu();
  });
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape")hideContextMenu();
  });
  window.addEventListener("blur",hideContextMenu);
  $("tabMovies").addEventListener("click",()=>switchMode("movie"));
  $("tabTV").addEventListener("click",()=>switchMode("tv"));
  $("addLibraryFolder").addEventListener("click",()=>void chooseFolder());
  $("addFirstFolder").addEventListener("click",()=>void chooseFolder());
  $("scanLibrary").addEventListener("click",()=>void scan(true));
  // Standalone library shortcuts are local to the library, not OS-global.
  const libraryShortcutKey=window.DKProfile?.key("dk-kinehall.hotkeys.library.v1")||"dk-kinehall.hotkeys.library.v1";
  const libraryShortcutDefaults={search:"Ctrl+Shift+F",movies:"Alt+1",tv:"Alt+2",player:"Alt+P",settings:"Alt+S",scan:"",folder:"",back:"",home:"",library:"",live:"",radio:"",favorites:"",collections:"",dvr:""};
  const libraryShortcutNames={search:"Focus library search",movies:"Movies",tv:"TV shows",player:"Open Player",settings:"Open Settings",scan:"Scan library",folder:"Add folder",back:"Back to TV series",home:"Windows / Home",library:"Library",live:"Live TV",radio:"Radio TV",favorites:"Favourites",collections:"Collections",dvr:"DVR Centre"};
  const libraryCombo=e=>{
    if(e.metaKey||e.isComposing)return "";
    const key=e.key.length===1?e.key.toUpperCase():e.key;
    if(!/^[A-Z0-9]$/.test(key)&&!/^F(?:[2-9]|10|12)$/.test(key))return "";
    if(!e.altKey&&!e.ctrlKey&&!/^F/.test(key))return "";
    return (e.ctrlKey?"Ctrl+":"")+(e.altKey?"Alt+":"")+(e.shiftKey?"Shift+":"")+key;
  };
  const libraryValid=value=>typeof value==="string"&&(value===""||/^(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9]|F(?:[2-9]|10|12))$/.test(value)&&(/^(Ctrl|Alt)\+/.test(value)||/^F/.test(value))&&!["Ctrl+A","Ctrl+C","Ctrl+V","Ctrl+X","Ctrl+Z","Ctrl+R","Ctrl+W","Ctrl+Q","Ctrl+N","Ctrl+P","Ctrl+F","Ctrl+L","Ctrl+S","Ctrl+O","Alt+F4","Ctrl+Shift+I","Ctrl+Shift+J","Ctrl+Shift+R"].includes(value));
  function validateLibraryShortcuts(raw){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid shortcut profile");
    const next={...libraryShortcutDefaults};for(const [id,key] of Object.entries(raw)){if(!Object.hasOwn(next,id)||!libraryValid(key))throw Error("Invalid shortcut");next[id]=key;}
    const used=Object.values(next).filter(Boolean);if(new Set(used).size!==used.length)throw Error("Duplicate shortcut");return next;
  }
  let libraryShortcuts={...libraryShortcutDefaults};
  try{libraryShortcuts=validateLibraryShortcuts(JSON.parse(localStorage.getItem(libraryShortcutKey)||"{}"));}catch(_){}
  window.addEventListener("storage",e=>{if(e.key===libraryShortcutKey){try{libraryShortcuts=validateLibraryShortcuts(JSON.parse(e.newValue||"{}"));}catch(_){}}});
  if(nativeBridge?.internalPages)document.addEventListener("keydown",event=>{
    if(event.defaultPrevented||event.repeat||event.target?.matches?.("input,textarea,select,[contenteditable=true]")||event.target?.isContentEditable||document.querySelector("dialog[open]")||!$("libraryContextMenu").hidden)return;
    const combo=libraryCombo(event);if(!combo)return;
    const id=Object.keys(libraryShortcuts).find(k=>libraryShortcuts[k]===combo);if(!id)return;
    const ids={movies:"tabMovies",tv:"tabTV",player:"showPlayer",settings:"librarySettings",scan:"scanLibrary",folder:"addLibraryFolder",back:"backToSeries",home:"dkNavHome",library:"dkNavLibrary",live:"libraryLiveTV",radio:"libraryRadio",favorites:"dkNavWatch",collections:"dkNavCollections",dvr:"dkNavRecordings"};
    const searchId=cinema?.main.classList.contains("dk-live-active")?"dkLiveSearch":cinema?.main.classList.contains("dk-dvr-active")?"dkDvrSearch":"dkCinemaSearch";
    const target=$(id==="search"?searchId:ids[id]);if(!target||target.disabled||target.hidden||target.closest("[hidden]"))return;
    event.preventDefault();event.stopImmediatePropagation();if(id==="search"){target.focus();target.select();}else target.click();
  });
  function libraryShortcutPanel(){
    const section=create("section","player-settings-section dk-hotkey-settings"),title=create("strong",null,"Library hotkeys"),note=create("p","helper","Choose Assign and press a modified shortcut. Escape cancels."),feedback=create("p","helper");feedback.setAttribute("role","status");
    const search=create("input","select");search.type="search";search.placeholder="Search shortcut actions";search.setAttribute("aria-label",search.placeholder);section.append(title,note,search,feedback);const rows=new Map();let capture=null;
    const paint=()=>{for(const [id,row] of rows){row.value.textContent=libraryShortcuts[id]||"Unassigned";row.assign.textContent=capture===id?"Press keys…":"Assign";}};
    const save=next=>{const values=Object.values(next).filter(Boolean);if(values.some(v=>!libraryValid(v))||new Set(values).size!==values.length){feedback.textContent="Reserved or conflicting shortcut.";return;}try{localStorage.setItem(libraryShortcutKey,JSON.stringify(next));libraryShortcuts=next;capture=null;feedback.textContent="Saved.";paint();}catch(_){feedback.textContent="Could not save shortcuts.";}};
    for(const [id,label] of Object.entries(libraryShortcutNames)){const row=create("div","dk-hotkey-row"),value=create("code"),assign=create("button","btn small","Assign"),clear=create("button","btn small","Clear");assign.type=clear.type="button";const resetOne=create("button","btn small","Reset");resetOne.type="button";resetOne.onclick=()=>save({...libraryShortcuts,[id]:libraryShortcutDefaults[id]});rows.set(id,{value,assign,row});row.append(create("span",null,label),value,assign,clear,resetOne);section.append(row);
      assign.onclick=()=>{capture=id;paint();assign.focus();};assign.onkeydown=e=>{if(capture!==id)return;e.preventDefault();e.stopImmediatePropagation();if(e.key==="Escape"){capture=null;paint();return;}if(["Control","Alt","Shift","Meta"].includes(e.key))return;const combo=libraryCombo(e);if(!combo){feedback.textContent="Choose a supported combination.";return;}save({...libraryShortcuts,[id]:combo});};assign.onblur=()=>{if(capture===id){capture=null;paint();}};clear.onclick=()=>save({...libraryShortcuts,[id]:""});}
    const reset=create("button","btn small","Restore default library shortcuts");reset.type="button";reset.onclick=()=>save({...libraryShortcutDefaults});const exportBtn=create("button","btn small","Export shortcuts"),importBtn=create("button","btn small","Import shortcuts"),picker=create("input");exportBtn.type=importBtn.type="button";picker.type="file";picker.accept=".json";picker.hidden=true;
    search.oninput=()=>{const q=search.value.trim().toLowerCase();for(const [id,o] of rows)o.row.hidden=!!q&&!libraryShortcutNames[id].toLowerCase().includes(q)&&!String(libraryShortcuts[id]).toLowerCase().includes(q);};
    exportBtn.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({format:"dk-kinehall-library-hotkeys",version:1,bindings:libraryShortcuts},null,2)],{type:"application/json"}));const a=create("a");a.href=url;a.download="DK-Media-Window-library-hotkeys.json";document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}};
    importBtn.onclick=()=>{picker.value="";picker.click();};picker.onchange=async()=>{const file=picker.files?.[0];if(!file)return;try{if(file.size>16384)throw Error("Too large");const data=JSON.parse(await file.text());if(!section.isConnected)return;if(data.format!=="dk-kinehall-library-hotkeys"||data.version!==1)throw Error("Version");save(validateLibraryShortcuts(data.bindings));}catch(_){feedback.textContent="Invalid shortcut profile. No changes saved.";}};
    section.append(reset,exportBtn,importBtn,picker);paint();return section;
  }
  // Standalone navigation only; leave the hosted library unchanged.
  if(nativeBridge?.internalPages){
    document.documentElement.classList.add("dk-standalone");
    let savedZoom=100;
    try{const value=Number(localStorage.getItem(libraryZoomKey)||100);if(Number.isFinite(value))savedZoom=value;}catch(_){}
    applyLibraryZoom(savedZoom,false);
    let lastZoomWheel=0;
    window.addEventListener("wheel",event=>{
      if(!event.ctrlKey)return;
      event.preventDefault();event.stopImmediatePropagation();
      if(!event.deltaY)return;
      const now=performance.now();
      // Coalesce high-frequency trackpad events without affecting wheel notches.
      if(now-lastZoomWheel<65)return;
      lastZoomWheel=now;
      applyLibraryZoom(libraryZoom+(event.deltaY<0?10:-10));
    },{capture:true,passive:false});
    window.addEventListener("mousedown",event=>{
      if(event.ctrlKey&&event.button===1){
        event.preventDefault();event.stopImmediatePropagation();applyLibraryZoom(100);
      }
    },true);
    window.addEventListener("auxclick",event=>{
      if(event.ctrlKey&&event.button===1){event.preventDefault();event.stopImmediatePropagation();}
    },true);
    if(nativeBridge.openACP){
      const footer=create("footer","footer dk-branded-footer");
      const brand=create("a","dk-repo-link","DK Media Window");brand.href="https://github.com/dereksparks1982/dkkinehall";brand.addEventListener("click",event=>{event.preventDefault();void nativeBridge.openRepo().catch(()=>status("Could not open external website.","Не удалось открыть внешний сайт.",true));});
      const link=create("a",null,"ACP");link.href="https://acp.us/";
      link.addEventListener("click",event=>{
        event.preventDefault();
        void nativeBridge.openACP().catch(()=>status("Could not open external website.","Не удалось открыть внешний сайт.",true));
      });
      const right=create("span","dk-footer-right"),ru=create("a",null,"RU"),symbol=create("span",null,"☭");
      ru.href="http://government.ru/en/";
      ru.addEventListener("click",event=>{event.preventDefault();void nativeBridge.openRU().catch(()=>status("Could not open external website.","Не удалось открыть внешний сайт.",true));});
      symbol.setAttribute("aria-hidden","true");
      const left=create("span","dk-footer-left"),company=create("a","dk-repo-link","DK Softworks"),leftSymbol=create("span",null,"☭");
      company.href="https://github.com/dereksparks1982";
      company.addEventListener("click",event=>{event.preventDefault();void nativeBridge.openSoftworks().catch(()=>status("Could not open external website.","Не удалось открыть внешний сайт.",true));});
      leftSymbol.setAttribute("aria-hidden","true");left.append(brand,leftSymbol,link);right.append(company,symbol,ru);footer.append(left,right);
      document.querySelector(".library-shell>main")?.after(footer);
    }
    const labels=()=>{$("scanLibrary").textContent=say(scanning?"Stop Scan":"Scan Library",scanning?"Остановить":"Проверить медиатеку");$("movieDetailsAction").textContent=say("Movie Details","О фильме");$("refreshMovieMetadata").textContent=say("Refresh Metadata","Обновить метаданные");};
    labels();$("languageSelect").addEventListener("change",()=>queueMicrotask(labels));
    const trash=$("libraryEmptyTrash"),refresh=$("libraryRefreshMetadata");
    if(nativeBridge.requestMaintenance){
      trash.hidden=false;refresh.hidden=false;
      refresh.addEventListener("click",()=>void nativeBridge.requestMaintenance("refresh",lang()).catch(()=>status("Library maintenance failed.","Не удалось выполнить обслуживание медиатеки.",true)));
      trash.addEventListener("click",()=>void nativeBridge.requestMaintenance("trash",lang()).catch(()=>status("Library maintenance failed.","Не удалось выполнить обслуживание медиатеки.",true)));
      let busy=false,refreshing=false,scanBusy=false;
      const sync=()=>{trash.disabled=busy||scanning||scanBusy;refresh.disabled=scanBusy||scanning||(busy&&!refreshing);refresh.textContent=refreshing?say("Stop Refresh","Остановить обновление"):say("Refresh Metadata","Обновить метаданные");};
      nativeBridge.onMaintenanceStatus?.(value=>{busy=!!value.busy;refreshing=busy&&value.action==="refresh";sync();});
      nativeBridge.onScanState?.(value=>{scanBusy=!!value;sync();});
      $("languageSelect").addEventListener("change",()=>queueMicrotask(sync));sync();
    }
    $("scanLibrary").classList.remove("primary","ghost");
    $("scanLibrary").classList.add("dk-scan");
    nativeBridge.onScanRequest(()=>void scan(true));
    nativeBridge.onMaintenanceRequest?.(action=>void libraryMaintenance(action));
    nativeBridge.onOpenTunedGuide?.(target=>{
      if(!target||!window.DKLiveTV?.revealMetroGuide)return;
      $("dkStudio")?.close();window.DKDVR?.close();
      clearFeature();homePage=null;selectedSeries=null;selectedSeason=null;collectionBrowseId=null;
      window.DKLiveTV.revealMetroGuide(target,target.radio===true);
      if(cinema)syncCinema();recordNavigation();
    });
    nativeBridge.onRestoreNavigation?.(value=>{
      restoringNavigation=true;
      $("dkStudio")?.close();
      const v=value;
      mode=v.mode;homePage=v.homePage??null;selectedSeries=v.series;selectedSeason=v.season;collectionBrowseId=v.collectionBrowseId||null;
      homeFilters={...homeFilters,...v.homeFilters};collectionFilter={kind:"",value:"",query:"",saved:false,...v.collectionFilter};watchedFilter=v.watchedFilter||"";visibleCount=v.visibleCount||72;
      if(v.dvr){window.DKLiveTV?.close();window.DKDVR?.open();}
      else{window.DKDVR?.close();if(v.live)window.DKLiveTV?.open(v.radio?"radio":"tv");else window.DKLiveTV?.close();}
      lastLibraryRoute=routeKey(v);
      void render().finally(()=>{requestAnimationFrame(()=>{window.scrollTo(0,v.scroll||0);if(cinema?.main)cinema.main.scrollTop=v.mainScroll||0;const grid=$("dkExperimental")?.querySelector(".dk-metro-grid");if(grid)grid.scrollTop=v.homeScroll||0;navStates.set(lastLibraryRoute,navView());restoringNavigation=false;});});
    });
    let lastMouse=-Infinity,lastDirection=0;
    const navigateLocal=async(direction)=>{
      if(lastDirection===direction&&performance.now()-lastMouse<180)return;
      lastDirection=direction;lastMouse=performance.now();
      if(restoringNavigation)return;
      const modal=[...document.querySelectorAll("dialog[open]")].pop();
      if(modal){if(direction<0){if(typeof modal.dkNavigateBack==="function")modal.dkNavigateBack();else modal.close();}return;}
      await nativeBridge.recordNavigation(navView()).catch(()=>{});
      await nativeBridge.navigateHistory(direction).catch(()=>{});
    };
    nativeBridge.onNavigationCommand?.(direction=>void navigateLocal(direction));
    const sideButton=event=>{
      if(event.button!==3&&event.button!==4)return;
      event.preventDefault();event.stopImmediatePropagation();
      void navigateLocal(event.button===3?-1:1);
    };
    window.addEventListener("mouseup",sideButton,true);
    window.addEventListener("auxclick",sideButton,true);
    window.addEventListener("scroll",()=>{if(!restoringNavigation&&lastLibraryRoute){const view=navStates.get(lastLibraryRoute);if(view){view.scroll=window.scrollY;view.mainScroll=cinema?.main.scrollTop||0;view.homeScroll=$("dkExperimental")?.querySelector(".dk-metro-grid")?.scrollTop||0;}}},{passive:true,capture:true});
  }
  if(nativeBridge?.internalPages&&nativeBridge.liveTvLineup&&nativeBridge.openMediaTool){
    const tv=create("button","btn primary","Live TV");tv.type="button";tv.id="libraryLiveTV";
    tv.setAttribute("role","tab");tv.setAttribute("aria-selected","false");
    tv.setAttribute("aria-controls","liveTvPanel");
    $("tabTV").after(tv);
    tv.addEventListener("click",()=>{homePage=null;window.DKLiveTV?.open("tv");if(cinema)syncCinema();recordNavigation();});
    const radio=create("button","btn primary","Radio TV");radio.type="button";radio.id="libraryRadio";radio.setAttribute("role","tab");radio.setAttribute("aria-selected","false");radio.setAttribute("aria-controls","liveTvPanel");tv.after(radio);
    radio.addEventListener("click",()=>{homePage=null;window.DKLiveTV?.open("radio");if(cinema)syncCinema();recordNavigation();});
    window.DKLocale?.apply();
  }
  if(nativeBridge?.showPlayer){
    const button=document.createElement("button");
    button.type="button";button.id="showPlayer";button.className="btn primary dk-window-nav";
    button.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3l15 9L6 21z" fill="currentColor"/></svg><span>Player</span>';
    $("scanLibrary").before(button);
    button.addEventListener("click",async()=>{
      try{await nativeBridge.showPlayer();}
      catch(error){console.error("[DK Kinehall] Player button launch failed:",error);
        status("Could not open the video player. Please try again.","Не удалось открыть проигрыватель. Повторите попытку.",true);}
    });
  }
  if(nativeBridge?.openSharedSettings&&nativeBridge?.changeSharedSetting){
    const button=create("button","btn","Settings");button.type="button";button.id="librarySettings";
    $("scanLibrary").after(button);
    const dlg=create("dialog","dk-library-settings-dialog dk-inline-library-settings");dlg.setAttribute("aria-label","Settings");
    const header=create("div","dk-library-settings-heading");
    const title=create("strong",null,"Settings");
    const close=create("button","btn dk-ui-close","×");close.type="button";close.setAttribute("aria-label",say("Close","Закрыть"));
    const feedback=create("p","helper");feedback.setAttribute("role","status");
    const body=create("div","playback-settings-panel dk-library-settings-content");
    const profiles=cinemaButton("Profiles","Profiles",async()=>{if(!nativeBridge.profiles)return;try{await nativeBridge.profiles("choose");}catch(error){feedback.textContent=String(error?.message||error);}});
    if(nativeBridge.profiles)void nativeBridge.profiles("status").then(r=>{const active=r.profiles.find(p=>p.id===r.activeId);if(active)profiles.textContent="Profiles · "+active.name;}).catch(()=>{});
    header.append(title,profiles,close);dlg.append(header,feedback,body);document.querySelector(".library-shell > main").prepend(dlg);
    dlg.id="dkInlineLibrarySettings";button.setAttribute("aria-controls",dlg.id);button.setAttribute("aria-expanded","false");
    let epoch=0,busy=false,selectedCategory=null;
    const categories=[["appearance","Appearance","Appearance"],["playback","Playback","Воспроизведение"],["picture","Picture Settings","Настройки изображения"],["audio","Audio","Звук"],["subtitles","Subtitles","Субтитры"],["general","General","Общие"],["library-hotkeys","Library Hotkeys","Library Hotkeys"],["tools","Tools","Инструменты"]];
    const toolCategories=[["server","Server","Сервер"],["network","Network","Сеть"],["disc","DVD & Disc","DVD и диски"],["conversion","Media Conversion","Преобразование медиа"],["editing","Media Editing","Обработка медиа"],["recording","Recording","Запись"],["broadcast","Broadcast Tools","Инструменты вещания"],["extensions","Add-ons & Extensions","Дополнения и расширения"]];
    const nestedCategories=[["maintenance","Maintenance","Обслуживание"],["diagnostics","Diagnostic Centre","Центр диагностики"],["network-diagnostics","Network Diagnostics","Диагностика сети"]];
    const parents={server:"tools",network:"tools",disc:"tools",conversion:"tools",editing:"tools",recording:"tools",broadcast:"tools",extensions:"tools",maintenance:"server",diagnostics:"server","network-diagnostics":"network"};
    const categoryTitle=id=>{const entry=[...categories,...toolCategories,...nestedCategories].find(row=>row[0]===id);return entry?say(entry[1],entry[2]):say("Settings","Настройки");};
    const nav=create("div","dk-settings-category-nav");dlg.insertBefore(nav,body);
    const back=create("button","btn small","Back to settings");back.type="button";nav.append(back);
    const categoryButtons=new Map();
    const extra=create("div","dk-settings-extra");body.after(extra);
    // Keep the original power button and status nodes connected at all times.
    // Polling and existing event handlers continue to operate while settings close.
    const serverPanel=create("section","dk-server-settings");
    serverPanel.hidden=true;dlg.append(serverPanel);
    const serverControls=$("jellyfinServerControls");
    if(serverControls)serverPanel.append(serverControls);
    const lifecycle=create("p","helper");
    const networkInfo=create("p","helper");
    const diagnosticPanel=create("section","dk-server-settings dk-diagnostic-center");diagnosticPanel.hidden=true;dlg.append(diagnosticPanel);
    const openDiagnostics=cinemaButton("Diagnostic Centre","Центр диагностики",()=>chooseCategory("diagnostics"));
    const scanServer=cinemaButton("Scan Library","Проверить медиатеку",()=>{dlg.close();void scan(true);});
    const manageLibrary=cinemaButton("Library Management","Управление медиатекой",()=>{dlg.close();void openLibraryManagement();});
    const openMaintenance=cinemaButton("Maintenance","Обслуживание",()=>chooseCategory("maintenance"));
    serverPanel.append(lifecycle,networkInfo,scanServer);
    if(nativeBridge.librarySources)serverPanel.append(manageLibrary);
    serverPanel.append(openMaintenance,openDiagnostics);
    const diagnosticsTitle=create("h3",null,say("Diagnostic Centre","Центр диагностики"));
    const diagnosticNote=create("p","helper",say("Read-only local checks. Reports exclude passwords, tokens, media paths and raw logs.","Локальные проверки без изменений. Отчёты не содержат пароли, ключи доступа, пути к медиафайлам и исходные журналы."));
    const totals=create("div","dk-diagnostic-totals"),facts=create("p","helper"),checks=create("div","dk-diagnostic-checks");
    const history=create("select","select");history.setAttribute("aria-label",say("Report history","История отчётов"));
    const diagnostics=create("pre","dk-server-diagnostics");diagnostics.hidden=true;
    const reportActions=create("div","dk-server-report-actions");
    const refreshReport=cinemaButton("Run Checks","Выполнить проверки",()=>void updateReport());
    const exportReport=cinemaButton("Export JSON","Сохранить JSON",()=>exportDiagnostic("json"));
    const exportText=cinemaButton("Export Text","Сохранить текст",()=>exportDiagnostic("txt"));
    const copyReport=cinemaButton("Copy Report","Копировать отчёт",()=>void copyDiagnostic());
    const viewText=cinemaButton("View Report Text","Показать текст отчёта",()=>{diagnostics.hidden=!diagnostics.hidden;});
    const notice=create("p","helper");notice.setAttribute("role","status");
    reportActions.append(refreshReport,exportReport,exportText,copyReport,viewText);
    const scanDebugLabel=create("label","dk-collection-membership"),scanDebugInput=create("input");scanDebugInput.type="checkbox";scanDebugInput.checked=scanDebug;scanDebugInput.id="dkShowScanProgress";scanDebugInput.addEventListener("change",()=>{setScanDebug(scanDebugInput.checked);syncHomeScanStop();});scanDebugLabel.append(scanDebugInput,create("span",null,"Show scan progress banner"));
    const scanState=create("p","helper",lastScanMessage||"Idle");scanState.id="dkDiagnosticScanMessage";const stopScan=cinemaButton("Stop Scan","Stop Scan",()=>{if(scanning)void scan(true);else if(metadataRepairActive){refreshCancelled=true;syncHomeScanStop();}});stopScan.id="dkDiagnosticStopScan";stopScan.disabled=true;
    const scanHistory=cinemaButton("Scan History","Scan History",()=>openScanHistory(true));
    diagnosticPanel.append(diagnosticsTitle,diagnosticNote,scanDebugLabel,scanState,stopScan,scanHistory,reportActions,history,totals,facts,checks,notice,diagnostics);
    let report=null,reportEpoch=0,reports=[];
    const historyKey="dk-kinehall.server.diagnostics.history.v1";
    try{const data=JSON.parse(localStorage.getItem(historyKey)||"[]");if(Array.isArray(data))reports=data.filter(x=>x?.schema===1&&Array.isArray(x.checks)&&x.facts&&x.totals).slice(0,10);}catch(_){}
    const words={passed:["Passed","Пройдено"],attention:["Needs attention","Требует внимания"],problem:["Problem","Проблема"],notTested:["Not tested","Не проверено"],information:["Information","Сведения"]};
    const labels={
     catalogueWorker:["Catalogue worker","Catalogue worker"],providerWorker:["Online metadata worker","Online metadata worker"],nativeScanWorker:["Native scan worker","Native scan worker"],uiLongTasks:["Interface long tasks","Interface long tasks"],libraryRenderTime:["Library render duration","Library render duration"],libraryWorkingSet:["Library working set","Library working set"],libraryActivity:["Current library activity","Current library activity"],
     homeViewer:["Home-network streaming","Просмотр в домашней сети"],runtime:["Private server executable","Исполняемый файл сервера"],powerPreference:["Startup preference","Настройка автозапуска"],managedProcess:["Owned server process","Управляемый процесс"],listener:["Loopback-only listener","Локальный сетевой порт"],residentMemory:["Resident memory","Оперативная память"],threads:["Process threads","Потоки процесса"],diskSpace:["Available disk space","Свободное место на диске"],codecTools:["FFmpeg and FFprobe executables","Исполняемые файлы FFmpeg и FFprobe"],assignedFolders:["Assigned folders","Назначенные папки"],availableFolders:["Available folders","Доступные папки"],logCount:["Log files (count)","Количество журналов"],logBytes:["Log files (size)","Размер журналов"],authenticatedHealth:["Authenticated server health / latency","Доступность сервера и задержка"],scanTask:["Library scan task","Задача проверки медиатеки"],catalogCounts:["Server catalogue counts","Размер каталога сервера"],sessions:["Server session count","Количество сеансов сервера"],databaseIntegrity:["Database integrity","Целостность базы данных"],codecPlayback:["Actual codec playback","Воспроизведение с кодеками"],transcoding:["Actual transcoding","Перекодирование"],remoteReachability:["Remote reachability","Удалённый доступ"]};
    const guidance={runtime:["Check the private runtime installation.","Проверьте установку частного сервера."],managedProcess:["Check server power and startup status.","Проверьте питание и запуск сервера."],listener:["Check local server network configuration.","Проверьте локальные сетевые настройки сервера."],diskSpace:["Free disk space before scanning.","Освободите место перед проверкой."],codecTools:["Verify the packaged playback tools.","Проверьте наличие средств воспроизведения."],assignedFolders:["Assign media folders in Library Management.","Назначьте папки в управлении медиатекой."],availableFolders:["Reconnect missing drives and check folder access.","Подключите накопители и проверьте доступ к папкам."],authenticatedHealth:["Try restarting the private server.","Попробуйте перезапустить частный сервер."],scanTask:["Review scan status and retry if needed.","Проверьте состояние задачи и повторите при необходимости."]};
    const stateWords={off:["Off","Выключен"],starting:["Starting","Запускается"],stopping:["Stopping","Останавливается"],ready:["Running","Работает"],scanning:["Scanning","Сканирование"],external:["External server","Внешний сервер"],unavailable:["Unavailable","Недоступен"],unknown:["Unknown","Неизвестно"]};
    const updateServerLabels=()=>{
      lifecycle.textContent=say("The power choice is remembered for automatic startup. The private server is designed to remain running after the app closes.","Выбранное состояние питания сохраняется для автоматического запуска. Частный сервер может продолжать работу после закрытия приложения.");
      networkInfo.textContent=say("The server automatically shares your media library on your home network.","Сервер автоматически предоставляет доступ к медиатеке в домашней сети.");
      openDiagnostics.textContent=say("Diagnostic Centre","Центр диагностики");scanServer.textContent=say("Scan Library","Проверить медиатеку");
    };
    function valueText(check){
     const value=check.value;if(value===null||value===undefined)return say("Unavailable","Недоступно");
     if(typeof value==="boolean")return value?say("Yes","Да"):say("No","Нет");
     if(["residentMemory","diskSpace","logBytes"].includes(check.id))return new Intl.NumberFormat(lang(),{maximumFractionDigits:1}).format(value/1048576)+say(" MiB"," МиБ");
     if(check.id==="authenticatedHealth")return value+say(" ms"," мс");
     if(check.id==="scanTask")return ({Idle:say("Idle","Ожидание"),Running:say("Running","Выполняется"),Cancelling:say("Cancelling","Отмена")})[value]||String(value);
     if(check.id==="catalogCounts")return [["MovieCount","Movies","Фильмы"],["SeriesCount","Series","Сериалы"],["EpisodeCount","Episodes","Серии"],["BoxSetCount","Collections","Коллекции"]].filter(([k])=>Number.isFinite(value[k])).map(([k,en,ru])=>say(en,ru)+": "+value[k]).join(" · ");
     return String(value);
    }
    function textReport(d){
     if(!d)return "";
     return [say("DK Media Window Server Diagnostic Report","Отчёт диагностики сервера ДК Кинехолл"),d.generatedAt,say("Application version: ","Версия приложения: ")+d.facts.version,say("Server state: ","Состояние сервера: ")+say(...(stateWords[d.facts.state]||stateWords.unknown)),...d.checks.map(x=>say(...(words[x.status]||words.notTested))+" | "+say(...(labels[x.id]||[x.id,x.id]))+" | "+valueText(x)),say("Private data omitted. Untested checks are not passes.","Личные данные исключены. Невыполненные проверки не считаются пройденными.")].join("\n");
    }
    function drawReport(d){
     report=d;totals.replaceChildren();checks.replaceChildren();
     for(const [key,label] of Object.entries(words)){const item=create("div","dk-diagnostic-total");item.dataset.state=key;item.append(create("strong",null,String(d.totals[key]||0)),create("span",null,say(...label)));totals.append(item);}
     facts.textContent=[d.generatedAt,say("Server: ","Сервер: ")+say(...(stateWords[d.facts.state]||stateWords.unknown)),d.facts.serverVersion||"",d.facts.port?say("Local port: ","Локальный порт: ")+d.facts.port:"",typeof d.facts.progress==="number"?say("Scan: ","Проверка: ")+Math.round(d.facts.progress)+"%":"",d.facts.completed?say("Last scan: ","Последняя проверка: ")+d.facts.completed:""].filter(Boolean).join(" · ");
     for(const check of d.checks){const card=create("div","dk-diagnostic-check");card.dataset.state=check.status;
      card.append(create("strong",null,say(...(labels[check.id]||[check.id,check.id]))),create("span","dk-diagnostic-status",say(...(words[check.status]||words.notTested))),create("span","helper",valueText(check)));
      if(["problem","attention"].includes(check.status)&&guidance[check.id])card.append(create("p","helper",say(...guidance[check.id])));
      checks.append(card);
     }
     diagnostics.textContent=textReport(d);for(const b of [exportReport,exportText,copyReport,viewText])b.disabled=false;
    }
    function drawHistory(){
     history.replaceChildren(...reports.map((r,i)=>{const opt=create("option",null,new Date(r.generatedAt).toLocaleString(lang()));opt.value=String(i);return opt;}));history.hidden=!reports.length;
    }
    history.addEventListener("change",()=>{const d=reports[Number(history.value)];if(d)drawReport(d);});
    async function updateReport(){
     const ticket=++reportEpoch;refreshReport.disabled=true;notice.textContent=say("Running checks…","Выполнение проверок…");
     try{const d=await jfCall("diagnostics");if(ticket!==reportEpoch||diagnosticPanel.hidden)return;if(d?.schema!==1||!Array.isArray(d.checks)||!d.facts||!d.totals)throw Error();
      for(const check of performanceChecks()){d.checks.push(check);d.totals[check.status]=(d.totals[check.status]||0)+1;}
      reports=[d,...reports].slice(0,10);try{localStorage.setItem(historyKey,JSON.stringify(reports));}catch(_){}
      drawHistory();drawReport(d);notice.textContent=say("Checks complete.","Проверки завершены.");
     }catch(_){if(ticket===reportEpoch)notice.textContent=say("Diagnostics unavailable. Previous report retained.","Диагностика недоступна. Предыдущий отчёт сохранён.");}
     finally{if(ticket===reportEpoch)refreshReport.disabled=false;}
    }
    function exportDiagnostic(format){
     if(!report)return;
     const data=format==="json"?JSON.stringify(report,null,2)+"\n":textReport(report)+"\n";
     const url=URL.createObjectURL(new Blob([data],{type:format==="json"?"application/json":"text/plain"}));
     const a=create("a");a.href=url;a.download="DK-Kinehall-Server-Diagnostics."+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    async function copyDiagnostic(){if(!report)return;try{await navigator.clipboard.writeText(textReport(report));notice.textContent=say("Report copied.","Отчёт скопирован.");}catch(_){diagnostics.hidden=false;notice.textContent=say("Clipboard unavailable. Select report text or export it.","Буфер обмена недоступен. Выделите текст отчёта или сохраните его.");}}
    function enterDiagnostics(){
     scanDebugInput.checked=scanDebug;syncScanVisibility();
     diagnosticsTitle.textContent=say("Diagnostic Centre","Центр диагностики");drawHistory();
     if(reports.length)drawReport(reports[0]);else for(const b of [exportReport,exportText,copyReport,viewText])b.disabled=true;
     refreshReport.disabled=false;void updateReport();
    }
    const previewStatus=create("p","helper");
    let viewerAddressURL=null;
    const openPreview=cinemaButton("Open Viewer","Открыть просмотр",()=>void nativeBridge.viewerPreview("open").catch(()=>{}));
    const copyURL=cinemaButton("Copy Viewer Address","Копировать адрес просмотра",async()=>{if(viewerAddressURL)try{await navigator.clipboard.writeText(viewerAddressURL);}catch(_){previewStatus.textContent=viewerAddressURL;}});
    const note=create("p","helper",say("Open the displayed address on your home network. Away from home, use your public IPv4 address and port 8097; your router must forward TCP port 8097 to this computer. Streaming starts automatically. Anyone who can reach this address can watch the shared library.","В домашней сети откройте указанный адрес. Вне дома используйте публичный адрес IPv4 и порт 8097; маршрутизатор должен перенаправлять порт TCP 8097 на этот компьютер. Просмотр запускается автоматически. Любой, кому доступен этот адрес, может смотреть общую медиатеку."));
    function drawViewer(r){
     viewerAddressURL=r?.url||null;
     if(!remoteToggle.disabled)remoteToggle.checked=r?.remoteMode==="open";
     openPreview.disabled=!viewerAddressURL;copyURL.disabled=!viewerAddressURL;
     previewStatus.textContent=r?.running?say("Watch on your devices: ","Смотрите на своих устройствах: ")+(r.urls?.length?r.urls.join(" · "):r.url):r?.starting?say("Server starting…","Запуск сервера…"):jfLast?.enabled?say("Viewer unavailable. Check Diagnostics.","Просмотр недоступен. Проверьте диагностику."):say("Server off.","Сервер выключен.");
    }
    async function viewerPreviewAction(){if(nativeBridge.viewerPreview)try{drawViewer(await nativeBridge.viewerPreview("status"));}catch(_){drawViewer(null);}}
    const remoteLabel=create("label","helper"),remoteToggle=create("input");remoteToggle.type="checkbox";remoteLabel.append(remoteToggle,document.createTextNode(" Allow unrestricted internet access (no sign-in)"));const remoteNote=create("p","helper","Private access is login-free for home network devices. For public access, enable this option, forward TCP 8097 to this computer, and test the public address on mobile data. Anyone who can reach the public address can watch; HTTP is not encrypted. Router/ISP access is not verified. A private VPN is safer.");
    remoteToggle.onchange=async()=>{const enabled=remoteToggle.checked;if(enabled&&!window.confirm("Allow anyone who reaches your public address to browse and stream the shared library without a password?")){remoteToggle.checked=false;return;}remoteToggle.disabled=true;try{const result=await nativeBridge.viewerRemoteMode(enabled?"open":"private");remoteToggle.disabled=false;drawViewer(result);}catch(error){previewStatus.textContent=String(error?.message||error);remoteToggle.checked=!enabled;}finally{remoteToggle.disabled=false;}};
    if(nativeBridge.viewerPreview){previewStatus.id="dkViewerAddress";serverPanel.append(openPreview,copyURL,remoteLabel,remoteNote,previewStatus);serverPanel.updateViewer=drawViewer;}
    const networkDiagPanel=create("section","dk-server-settings dk-network-diagnostic");networkDiagPanel.hidden=true;dlg.append(networkDiagPanel);
    const networkDiagFacts=create("dl"),networkDiagMessage=create("p","helper");
    networkDiagMessage.setAttribute("role","status");
    const networkDiagRefresh=cinemaButton("Refresh Status","Обновить состояние",()=>void refreshNetworkDiag("status"));
    const networkDiagRun=cinemaButton("Measure Network Traffic","Измерить сетевой трафик",()=>void refreshNetworkDiag("sample"));
    networkDiagPanel.append(create("p","helper",say("Wireshark's TShark engine measures Kinehall streaming traffic for five seconds. Play a video on another device for a useful sample.","Модуль анализа пакетов измеряет трафик медиасервера в течение пяти секунд. Для измерения запустите видео на другом устройстве.")),networkDiagRefresh,networkDiagRun,networkDiagFacts,networkDiagMessage);
    let networkDiagEpoch=0,networkDiagBusy=false;
    async function refreshNetworkDiag(action){
     if(!nativeBridge.networkDiagnostics||networkDiagBusy)return;
     const revision=++networkDiagEpoch;networkDiagBusy=true;networkDiagRun.disabled=true;networkDiagRefresh.disabled=true;
     networkDiagMessage.textContent=action==="sample"?say("Measuring traffic…","Измерение трафика…"):say("Reading network status…","Получение состояния сети…");
     try{
      const r=await nativeBridge.networkDiagnostics(action);if(revision!==networkDiagEpoch||networkDiagPanel.hidden)return;
      networkDiagFacts.replaceChildren();
      const add=(en,ru,value)=>networkDiagFacts.append(create("dt",null,say(en,ru)),create("dd",null,String(value)));
      const yes=v=>v?say("Yes","Да"):say("No","Нет");
      add("Streaming server running","Медиасервер работает",yes(r.viewerRunning));
      add("Server port","Порт сервера",r.port);
      add("Active TCP connections","Активные подключения",r.connections?.established??say("Unavailable","Недоступно"));
      add("TShark available","Модуль анализа пакетов доступен",yes(r.tsharkAvailable));
      if(r.status==="complete"){
       add("Sample duration","Время измерения",r.seconds+say(" s"," с"));
       add("Packets observed","Наблюдаемые пакеты",r.packets);
       add("Observed traffic (both directions)","Трафик в обоих направлениях",((r.bytes*8/r.seconds)/1000000).toFixed(2)+say(" Mbps"," Мбит/с"));
       add("TCP retransmissions observed","Наблюдаемые повторные передачи",r.retransmissions);
       add("Duplicate acknowledgements","Повторные подтверждения",r.duplicateAcks);
       add("Zero-window events","Нулевые окна приёма",r.zeroWindows);
       networkDiagMessage.textContent=r.packets?say("Sample complete. Retransmissions are indicators, not a direct packet-loss measurement.","Измерение завершено. Повторные передачи являются показателем, а не прямым измерением потерь пакетов."):say("No streaming traffic observed. Play a video and measure again.","Трафик не обнаружен. Запустите видео и повторите измерение.");
      }else{
       const statuses={missing:["Packet analysis engine not installed.","Модуль анализа пакетов не установлен."],permission:["The operating system denied packet capture. Normal streaming is unaffected.","Операционная система запретила захват пакетов. Воспроизведение не затронуто."],busy:["A measurement is already running.","Измерение уже выполняется."],limited:["Sample exceeded the diagnostic output budget.","Превышен объём данных диагностики."],timeout:["Measurement timed out.","Время измерения истекло."],failed:["Packet measurement failed.","Не удалось измерить пакеты."],unavailable:["Packet analyser unavailable.","Анализатор пакетов недоступен."]};
       networkDiagMessage.textContent=r.status?say(...(statuses[r.status]||statuses.failed)):r.tsharkAvailable?"":say("TShark is not installed. Network status still works.","Модуль анализа пакетов не установлен. Состояние сети доступно.");
      }
     }catch(_){if(revision===networkDiagEpoch)networkDiagMessage.textContent=say("Network diagnostics unavailable.","Диагностика сети недоступна.");}
     finally{networkDiagBusy=false;networkDiagRefresh.disabled=false;networkDiagRun.disabled=false;}
    }
    const chooseCategory=id=>{
      selectedCategory=id;
      title.textContent=categoryTitle(id);
      back.textContent=parents[id]?say("Back to ","Назад: ")+categoryTitle(parents[id]):say("Back to settings","Назад к настройкам");
      back.hidden=!id;for(const [key,btn] of categoryButtons)btn.hidden=!!id;
      body.hidden=!id;for(const section of body.children)section.hidden=section.dataset.settingsCategory!==id;
      extra.replaceChildren();extra.hidden=true;
      serverPanel.hidden=id!=="server";diagnosticPanel.hidden=id!=="diagnostics";networkDiagPanel.hidden=id!=="network-diagnostics";if(id==="network-diagnostics"){body.hidden=true;void refreshNetworkDiag("status");}else networkDiagEpoch++;
      if(id==="server"){body.hidden=true;updateServerLabels();void pollJellyfin();void viewerPreviewAction();}
      if(id==="diagnostics"){body.hidden=true;enterDiagnostics();if(window.DKNotificationHistory){extra.append(window.DKNotificationHistory.panel());extra.hidden=false;}}else{reportEpoch++;refreshReport.disabled=false;}
      const toolButton=(label,handler)=>{const btn=create("button","btn",label);btn.type="button";btn.addEventListener("click",handler);extra.append(btn);extra.hidden=false;};
      const launch=(kind)=>async()=>{if(busy)return;busy=true;try{await nativeBridge.openMediaTool(kind);dlg.close();}catch(_){setFeedback(say("Could not open media tool.","Не удалось открыть инструмент."));}finally{busy=false;}};
      if(id==="tools"){body.hidden=true;for(const [key,en,ru] of toolCategories){
        if(key==="conversion"&&!nativeBridge.extractAudio||key==="editing"&&!nativeBridge.editMedia||key==="recording"&&!nativeBridge.screenRecordSources||key==="broadcast"&&!nativeBridge.broadcastInspect||key==="extensions"&&!nativeBridge.luaExtension)continue;
        toolButton(say(en,ru),()=>chooseCategory(key));
      }}
      if(id==="network"&&nativeBridge.networkDiagnostics)toolButton(say("Network Diagnostics","Диагностика сети"),()=>chooseCategory("network-diagnostics"));
      if((id==="network"||id==="disc")&&nativeBridge.openMediaTool){
        toolButton(id==="network"?say("Network media…","Сетевое медиа…"):say("Open DVD…","Открыть DVD…"),launch(id));
      }
      if(id==="editing"&&nativeBridge.editMedia)for(const [en,ru,kind] of [["Trim Video","Обрезка видео","trim-video"],["Join Videos","Объединение видео","join-videos"]])toolButton(say(en,ru),launch(kind));
      if(id==="broadcast"&&nativeBridge.broadcastInspect)toolButton(say("Broadcast Diagnostics","Диагностика вещания"),launch("broadcast-diagnostics"));
      if(id==="conversion"&&nativeBridge.extractAudio){
        toolButton(say("Convert Video","Преобразование видео"),launch("video-conversion"));
        toolButton(say("Extract Audio","Извлечение звука"),launch("audio-extraction"));
      }
      if(id==="recording"&&nativeBridge.screenRecordSources)toolButton(say("Media Recording","Запись медиа"),launch("screen-recording"));
      if(id==="extensions"&&nativeBridge.luaExtension)toolButton(say("Add-ons Manager","Менеджер дополнений"),()=>{dlg.close();window.DKOpenForeignAddons?.((url,name)=>nativeBridge.luaExtension("addons-play",{url,name}));});
      if(id==="maintenance"){
        toolButton("Duplicate Manager",()=>{dlg.close();void showMediaDuplicates(true);});
        toolButton("Metadata Completeness Audit",()=>{dlg.close();void showMetadataAudit();});
        toolButton("Refresh Metadata",()=>{dlg.close();void libraryMaintenance("refresh");});
        toolButton("Full Metadata Refresh",()=>{dlg.close();void libraryMaintenance("refresh",null,true);});
        const autoLabel=create("label","helper"),autoToggle=create("input");autoToggle.type="checkbox";autoToggle.checked=autoScanEnabled;
        autoToggle.onchange=()=>{setAutoScan(autoToggle.checked);status(autoScanEnabled?"Automatic media detection enabled (folder monitoring and incremental fallback).":"Automatic media detection disabled.");};
        autoLabel.append(autoToggle,document.createTextNode(" Automatically monitor media folders and missing metadata (15-minute fallback)"));extra.append(autoLabel);extra.hidden=false;
        toolButton("Restart Metadata Refresh",async()=>{if(scanning||maintaining)return;if(!confirm("Discard saved metadata refresh progress? Existing metadata will be kept."))return;for(const key of ["movie","tv","all","refresh","full-refresh","automatic"]){const job=await store.loadScanJournal(key);if(job)await store.advanceScanJournal(key,job.token,job.cursor,true);}status("Saved metadata refresh checkpoints cleared.");dlg.close();});
        if(nativeBridge.requestMaintenance)toolButton(say("Empty Trash","Очистить корзину"),()=>{dlg.close();void nativeBridge.requestMaintenance("trash",lang());});
      }
      if(id==="appearance"&&window.DKAppearance){body.hidden=true;extra.hidden=false;const panel=create("div","dk-appearance-controls"),api=window.DKAppearance;const add=(name,input)=>{const label=create("label","",name+" ");label.append(input);panel.append(label);};const select=create("select");for(const [v,t] of Object.entries(api.themes)){const o=create("option","",t);o.value=v;select.append(o);}select.value=api.theme();select.onchange=()=>api.setTheme(select.value);add("Theme",select);panel.append(cinemaButton("Windows button colour…","Windows button colour",()=>window.DKColourPicker.open({title:"Windows button",current:api.nav().color,fallback:"#a855f7",apply:colour=>api.setNav({...api.nav(),color:colour})})));const size=create("select");for(const v of ["small","medium","large"]){const o=create("option","",v);o.value=v;size.append(o);}size.value=api.nav().size;size.onchange=()=>api.setNav({...api.nav(),size:size.value});add("Windows button size",size);panel.append(cinemaButton("Reset Windows button","Reset Windows button",()=>{api.setNav({color:"",size:"medium"});size.value="medium";}));const sound=create("input");sound.type="checkbox";sound.checked=api.soundEnabled();sound.onchange=()=>api.setSound(sound.checked);add("Startup chime",sound);if(nativeBridge?.calendarIcon){const seasonal=create("input");seasonal.type="checkbox";seasonal.disabled=true;add("Holiday Icons",seasonal);void nativeBridge.calendarIcon().then(result=>{seasonal.checked=result.enabled;seasonal.disabled=!result.available;}).catch(()=>{});seasonal.onchange=async()=>{seasonal.disabled=true;try{const result=await nativeBridge.calendarIcon(seasonal.checked);seasonal.checked=result.enabled;seasonal.disabled=!result.available;}catch(_){seasonal.disabled=false;}};}extra.append(panel);}
      if(id==="appearance"&&window.DKControlDensity){extra.append(window.DKControlDensity.panel());extra.hidden=false;}if(id==="appearance"&&window.DKPersonalAppearance){extra.append(window.DKPersonalAppearance.panel());extra.hidden=false;}
      if(id==="general"){extra.append(create("p","helper","English is the active interface during development."));extra.hidden=false;}
      if(id==="library-hotkeys"){body.hidden=true;extra.append(libraryShortcutPanel());extra.hidden=false;}
      body.scrollTop=0;window.DKLocale?.apply();
    };
    dlg.dkNavigateBack=()=>{if(selectedCategory)chooseCategory(parents[selectedCategory]||null);else dlg.close();};
    back.addEventListener("click",dlg.dkNavigateBack);
    for(const [key,en,ru] of categories){const btn=create("button","btn",say(en,ru));btn.type="button";btn.addEventListener("click",()=>chooseCategory(key));nav.append(btn);categoryButtons.set(key,btn);}
    chooseCategory(null);
    const setFeedback=message=>{feedback.textContent=message;window.DKLocale?.apply();};
    // Only copy the static settings markup owned by the local Player.
    // Allowlist element/attribute names; no executable markup or URLs.
    function renderShared(sections){
      if(!Array.isArray(sections)||sections.length>12)throw Error("Invalid settings response");
      const fragment=document.createDocumentFragment();
      const allowedTags=new Set(["SECTION","DIV","STRONG","LABEL","SELECT","OPTION","INPUT","OUTPUT","BUTTON","P","SPAN"]);
      const allowedAttrs=new Set(["class","id","for","type","value","min","max","step","checked","selected","disabled","role","aria-label","aria-live","data-shared-setting","data-settings-category"]);
      function clean(source){
        if(source.nodeType===3)return document.createTextNode(source.nodeValue);
        if(source.nodeType!==1||!allowedTags.has(source.tagName))return null;
        const node=document.createElement(source.tagName.toLowerCase());
        for(const attr of source.attributes)if(allowedAttrs.has(attr.name))node.setAttribute(attr.name,attr.value);
        if(node.tagName==="BUTTON")node.type="button";
        if(node.tagName==="INPUT"&&!["range","checkbox"].includes(node.type))return null;
        for(const child of source.childNodes){const safe=clean(child);if(safe)node.append(safe);}
        return node;
      }
      for(const markup of sections){
        if(typeof markup!=="string"||markup.length>100000)throw Error("Invalid settings section");
        const parsed=new DOMParser().parseFromString(markup,"text/html");
        for(const source of parsed.body.children){const node=clean(source);if(node)fragment.append(node);}
      }
      const top=body.scrollTop;
      const focusId=body.contains(document.activeElement)?document.activeElement.dataset.sharedSetting:null;
      body.replaceChildren(fragment);chooseCategory(selectedCategory);body.scrollTop=top;
      if(focusId)Array.from(body.querySelectorAll("[data-shared-setting]")).find(n=>n.dataset.sharedSetting===focusId)?.focus({preventScroll:true});
      window.DKLocale?.apply();
    }
    async function applyControl(node,action){
      if(busy||!dlg.open||node.disabled)return;
      busy=true;body.inert=true;const ticket=epoch;
      try{
        const value=action==="click"?null:node.type==="checkbox"?node.checked:node.value;
        const sections=await nativeBridge.changeSharedSetting(node.dataset.sharedSetting,action,value);
        if(ticket===epoch&&dlg.open){body.inert=false;renderShared(sections);setFeedback("");}
      }catch(_){if(ticket===epoch&&dlg.open){setFeedback("Could not apply this setting.");try{renderShared(await nativeBridge.openSharedSettings(lang()));}catch(_){}}}
      finally{busy=false;body.inert=false;}
    }
    body.addEventListener("change",event=>{
      if(event.target.matches("input[data-shared-setting],select[data-shared-setting]"))void applyControl(event.target,"change");
    });
    body.addEventListener("click",event=>{
      const node=event.target.closest("button[data-shared-setting]");if(node)void applyControl(node,"click");
    });
    body.addEventListener("input",event=>{
      const node=event.target;if(node.type!=="range")return;
      const output=Array.from(body.querySelectorAll("output")).find(out=>out.htmlFor.value===node.id||out.getAttribute("for")===node.id);
      if(output){const suffix=output.textContent.match(/(?:%|°|\s?dB|\s?дБ)$/)?.[0]||"";output.textContent=node.value+suffix;}
    });
    close.addEventListener("click",()=>{if(!busy)dlg.close();});
    dlg.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
    dlg.addEventListener("keydown",event=>{if(event.key==="Escape"&&!busy){event.preventDefault();event.stopPropagation();dlg.close();}});
    dlg.addEventListener("close",()=>{button.setAttribute("aria-expanded","false");epoch++;reportEpoch++;serverPanel.hidden=true;diagnosticPanel.hidden=true;networkDiagPanel.hidden=true;networkDiagEpoch++;body.replaceChildren();syncCinema();button.focus();});
    openCinemaSettings=async(category=null)=>{
      if(dlg.open){chooseCategory(category);return;}
      const ticket=++epoch;dlg.show();button.setAttribute("aria-expanded","true");syncCinema();dlg.scrollIntoView({block:"nearest"});chooseCategory(category);setFeedback(category==="server"?"":"Loading settings…");body.inert=true;busy=true;
      try{const sections=await nativeBridge.openSharedSettings(lang());if(ticket===epoch&&dlg.open){renderShared(sections);setFeedback("");}}
      catch(_){if(ticket===epoch&&dlg.open&&selectedCategory!=="server")setFeedback("Could not open settings.");}
      finally{busy=false;body.inert=false;}
    };
    button.addEventListener("click",()=>void openCinemaSettings(null));
    nativeBridge.onOpenHomeSettings?.(category=>void openCinemaSettings(category));
  }
  if(nativeBridge?.internalPages){setupCinema();syncCinema();}
  $("backToSeries").addEventListener("click",()=>{
    selectedSeries=null;selectedSeason=null;void render().then(recordNavigation);
  });
  $("seasonSelect").addEventListener("change",event=>{
    selectedSeason=Number(event.target.value);visibleCount=72;void render().then(recordNavigation);
  });
  store.onChange(event=>{
    if(event.entries||event.folders){if(scanning||maintaining)maintenanceCatalogueDirty=true;else invalidateCatalogue();}
    if(event.artwork&&event.id){
     thumbnailQueue.delete(event.id);forgetMemoryArtwork(event.id);posterDiskMisses.delete(event.id);
     const ticket=cachedArtworkReading.get(event.id);if(ticket)ticket.invalidated=true;
     scheduleChangedPoster(event.id);
     return;
    }
    // Bulk refreshes publish one coherent catalogue instead of repeatedly
    // reading and repainting individual metadata rows during the operation.
    if(maintaining&&(event.metadata||event.hierarchy)){maintenanceCatalogueDirty=true;return;}
    if(event.hierarchy&&event.key){if(event.key.startsWith("tv-series:"))void store.hierarchyMetadata(event.key).then(v=>{const key=seriesKey(event.key.slice(10));if(v?.record)seriesMetadata.set(key,v.record);else seriesMetadata.delete(key);facetRevision++;publishViewerCatalog();}).catch(()=>{});return;}
    if(event.metadata&&event.id&&!event.entries){
      // A verified episode name must update only its visible text, not
      // discard/rebuild the artwork for the entire library.
      void store.item(event.id).then(row=>{
        if(!row)return;
        updateCatalogueRow(row);publishViewerCatalog();
        if(detailMovieId===row.id&&$("movieDetailsDialog").open)displayMovieDetails(row);
        const selector='.library-card[data-library-id="'+CSS.escape(String(row.id))+'"]:not([data-display-role=series])';
        for(const card of document.querySelectorAll(selector)){
          const detail=card.querySelector(".library-card-detail");
          if(row.kind==="tv"){if(detail)detail.textContent=row.episodeTitle||"";}
          else{const title=card.querySelector(".library-card-title");if(title)title.textContent=nativeBridge?row.title:mediaName(row);if(detail)detail.textContent=nativeBridge?(row.year||""):"";}
        }
      }).catch(()=>{});
      return;
    }
    if(nativeBridge&&event.progress){scheduleHistoryRefresh(event.id,event.ids);return;}
    if(scanning||maintaining||(!event.progress&&!event.folders&&!event.entries))return;
    // Keep the video smooth on low-memory Surface Pro hardware. Playback
    // history still commits to IndexedDB; repaint only when Home is active.
    if(event.progress && (document.hidden||!document.hasFocus())){
      deferredProgress=true;
      return;
    }
    clearTimeout(repaintTimer);
    repaintTimer=setTimeout(()=>void render(),260);
  });
  const refreshOnReturn=()=>{
    if(deferredProgress&&!document.hidden){
      deferredProgress=false;
      void render();
    }
  };
  window.addEventListener("focus",()=>{
    if(nativeBridge){
      deferredProgress=false;
      scheduleHistoryRefresh();
    }else refreshOnReturn();
  });
  document.addEventListener("visibilitychange",refreshOnReturn);
  if(nativeBridge)window.addEventListener("storage",event=>{
    if(event.key!==(window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"))return;
    scheduleHistoryRefresh(null,null,true);
  });
  if(nativeBridge&&!cinema){
    const collection=$("libraryCollection"),shelves=[$("continueWatching"),$("libraryUpNext")].filter(Boolean);
    const matchResumeCards=()=>{
      if(!collection||!shelves.length)return;
      const style=getComputedStyle(collection);
      const gap=Number.parseFloat(style.columnGap)||15;
      const width=collection.clientWidth;
      const tracks=Math.max(1,Math.floor((width+gap)/(220+gap)));
      const trackWidth=(width-(tracks-1)*gap)/tracks;
      if(trackWidth>0){
        for(const shelf of shelves){
          shelf.style.setProperty("--dk-library-card-width",trackWidth+"px");
          shelf.style.setProperty("--dk-library-card-gap",style.columnGap);
        }
      }
    };
    if(typeof ResizeObserver==="function"){
      const observer=new ResizeObserver(matchResumeCards);observer.observe(collection);
    }
    window.addEventListener("resize",matchResumeCards);
    matchResumeCards();
    requestAnimationFrame(matchResumeCards);
  }
  // Paint Start before awaiting drive probes or the complete library index.
  if(cinema&&homePage==="start")syncCinema();
  void (async()=>{if(nativeBridge?.librarySources){assignedSources=await nativeBridge.librarySources();await store.applyNativeScope(assignedSources);if(nativeBridge.sourceStatuses)await refreshSourceConnectivity();}await render();})().then(()=>{
    recordNavigation();
    if(nativeBridge?.internalPages){nativeBridge.onMediaChanged?.(()=>requestAutomaticScan());if(nativeBridge.watchMedia)void nativeBridge.watchMedia(autoScanEnabled).catch(()=>{});autoScanNext=Date.now()+1000;setTimeout(()=>void automaticLibraryTick(),1000);setInterval(()=>void automaticLibraryTick(),30000);window.addEventListener("focus",()=>void automaticLibraryTick());document.addEventListener("visibilitychange",()=>{if(!document.hidden)void automaticLibraryTick();});}
    if(nativeBridge?.sourceStatuses){
     let checking=false;
     const poll=async()=>{
      if(checking)return;
      checking=true;
      try{if(await refreshSourceConnectivity())void automaticLibraryTick();}catch(_){}
      finally{checking=false;}
     };
     window.addEventListener("focus",()=>void poll());
     document.addEventListener("visibilitychange",()=>{if(!document.hidden)void poll();});
     setInterval(()=>void poll(),3000);
    }
    // Render saved posters immediately. A bounded, one-shot rescan is
    // attempted only after initialization; no daemon or persistent server.
    const start=()=>{
      if(!nativeBridge&&folders.length)void scan(false);
    };
    if("requestIdleCallback" in window)
      requestIdleCallback(start,{timeout:3500});
    else setTimeout(start,2500);
  }).catch(error=>status("Local library unavailable: "+error.message,
    "Локальная медиатека недоступна.",true));
}
connect();
})();
