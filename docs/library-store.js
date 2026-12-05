/* DK Kinehall persistent, server-free Movies/TV catalog.
 * Only IndexedDB metadata and optional artwork blobs are cached; movie bytes
 * remain in their original directories. There are no background processes.
 */
(function(root,factory) {
 if(root.DKLibraryBridge?.internalPages&&!root.DKProfile)return;
 const profileId=root.DKProfile?.id||"owner";
 const api=factory({profileId});
 if(typeof module==="object"&&module.exports){module.exports=api;return;}
 // Use the exact production parser and database transactions in a dedicated
 // Blob worker. Verify shared IndexedDB before dispatching any writes.
 const operations=new Set(["prepareNativeCatalogue","applyNativeScope","recordScanAttempt","recordDuplicateEvidence","inheritDuplicateHistory","beginScanJournal","advanceScanJournal","ingestNative","reconcileNative","resetNativeLibrary","emptyTrash","updateMetadata","applyVerifiedClassification","saveHierarchyMetadata","saveArtwork","removeArtwork","savePersonCache","reclassifyNative","editLocalMetadata","relocateNative"]);
 let starting=null,worker=null,sequence=0,prepared=null,workerState="not-started";
 const pending=new Map();
 function workerProgram(){
 globalThis.DKMediaMetadata=globalThis.__dkParserFactory();
 const store=globalThis.__dkStoreFactory({workerMode:true,nativeMode:true,profileId:globalThis.__dkProfileId}),allowed=new Set(globalThis.__dkWorkerOperations);
 store.onChange(event=>postMessage({type:"change",event}));
 globalThis.onmessage=async ({data:m})=>{
   if(m.type==="probe"){try{postMessage({type:"ready",ok:await store.workerProbe(m.token,"read")===m.token});}catch(_){postMessage({type:"ready",ok:false});}return;}
   if(m.type!=="call"||!allowed.has(m.op)||!Array.isArray(m.args))return;
   try{const value=await store[m.op](...m.args);postMessage({type:"result",id:m.id,value});}
   catch(error){postMessage({type:"result",id:m.id,error:String(error?.message||error)});}
 };
}
 function launch(){
   if(starting)return starting;
   if(!root.DKLibraryBridge?.internalPages||typeof Worker!=="function"||!root.DKMediaMetadataWorkerSource)return Promise.resolve(null);
   workerState="starting";
   starting=(async()=>{
     let token=null,candidate=null,url=null,ready=false;
     try{
       token=Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,"0")).join("");
       await api.workerProbe(token,"write");
       const code="globalThis.__dkParserFactory=("+root.DKMediaMetadataWorkerSource+");globalThis.__dkStoreFactory=("+factory.toString()+");globalThis.__dkProfileId="+JSON.stringify(profileId)+";globalThis.__dkWorkerOperations="+JSON.stringify([...operations])+";("+workerProgram.toString()+")();";
       url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
       candidate=new Worker(url,{name:"DK Kinehall catalogue"});
       const ok=await new Promise(resolve=>{
         const timer=setTimeout(()=>resolve(false),4000);
         const finish=value=>{clearTimeout(timer);resolve(value);};
         candidate.onmessage=({data:m})=>{if(m.type==="ready")finish(m.ok===true);};
         candidate.onerror=()=>finish(false);candidate.onmessageerror=()=>finish(false);
         candidate.postMessage({type:"probe",token});
       });
       if(!ok){console.warn("DK Kinehall: catalogue worker could not verify shared storage; using local transactions.");return null;}
       const w=candidate;
       const fail=()=>{
         if(worker!==w)return;
         worker=null;starting=null;prepared=null;workerState="failed";w.terminate();
         for(const request of pending.values())request.reject(Error("Catalogue worker stopped; operation may have partially completed. Retry explicitly."));
         pending.clear();
       };
       w.onerror=fail;w.onmessageerror=fail;
       w.onmessage=({data:m})=>{
         if(m.type==="change"){api.forwardWorkerChange(m.event);return;}
         if(m.type!=="result")return;
         const request=pending.get(m.id);if(!request)return;pending.delete(m.id);
         if(m.error)request.reject(Error(m.error));else request.resolve(m.value);
       };
       worker=w;ready=true;workerState="active";return w;
     }catch(error){console.warn("DK Kinehall: catalogue worker startup failed",error);return null;}
     finally{
       if(url)URL.revokeObjectURL(url);
       if(!ready){workerState="local-fallback";candidate?.terminate();}
       if(token)try{await api.workerProbe(token,"delete");}catch(_){}
     }
   })();
   return starting;
 }
 async function call(op,args){
   const w=await launch();
   // Fallback only before dispatch: never silently replay an interrupted mutation.
   if(!w)return api[op](...args);
   if(w!==worker)throw Error("Catalogue worker unavailable; retry explicitly.");
   return new Promise((resolve,reject)=>{
     const id=++sequence;pending.set(id,{resolve,reject});
     try{w.postMessage({type:"call",id,op,args});}
     catch(error){pending.delete(id);reject(error);}
   });
 }
 const exposed={...api,workerStatus:()=>({state:!root.DKLibraryBridge?.internalPages?"not-applicable":typeof Worker!=="function"||!root.DKMediaMetadataWorkerSource?"unavailable":workerState,pending:pending.size})};
 for(const op of operations)exposed[op]=(...args)=>call(op,args);
 exposed.entries=async()=>{
   if(!root.DKLibraryBridge?.internalPages)return api.profileEntries();
   if(!prepared)prepared=call("prepareNativeCatalogue",[]).catch(error=>{prepared=null;throw error;});
   await prepared;return api.profileEntries({skipRepair:true});
 };
 exposed.item=api.profileItem;
 exposed.setUnavailable=async(...args)=>api.profileRow(await api.setUnavailable(...args));
 exposed.relocateNative=async(...args)=>api.profileRow(await call("relocateNative",args));
 root.DKLibraryStore=Object.freeze(exposed);
})(typeof window!=="undefined"?window:globalThis,function(options){
"use strict";
const {workerMode=false,nativeMode=false,profileId="owner"}=options||{};
const historyFields=["position","lastPlayed","completed","watchedSeconds","sequenceStartedAt","continueSelectedAt","watchResetAt","watchedChangedAt","continueHidden"];
function historyView(row,id=profileId){if(!row)return row;const {profileHistory,...shared}=row;if(id==="owner")return shared;for(const key of historyFields)delete shared[key];const record=profileHistory?.[id]||{},patch={};for(const key of historyFields)if(Object.hasOwn(record,key))patch[key]=record[key];return {...shared,position:0,lastPlayed:0,completed:false,...patch};}
function historyWrite(raw,patch,id=profileId){if(id==="owner"){const next={...raw};for(const key of historyFields)if(Object.hasOwn(patch,key))next[key]=patch[key];if(Number.isFinite(patch.duration))next.duration=patch.duration;return next;}const next={...(raw.profileHistory?.[id]||{})};for(const key of historyFields)if(Object.hasOwn(patch,key))next[key]=patch[key];return {...raw,profileHistory:{...raw.profileHistory,[id]:next},...(Number.isFinite(patch.duration)?{duration:Math.max(Number(raw.duration)||0,patch.duration)}:{})};}
function mergeProfileHistory(a,b){const result={...a?.profileHistory,...b?.profileHistory};for(const id of Object.keys(a?.profileHistory||{})){const x=a.profileHistory[id],y=b?.profileHistory?.[id];if(!y||duplicateHistoryTime(x)>duplicateHistoryTime(y))result[id]=x;}return result;}
const DB_NAME="dk-kinehall.local-library.v1",VERSION=1;
const MAX_FILES=25000,MAX_VISITS=60000,MAX_DEPTH=12,MAX_IMAGE_BYTES=3*1024*1024;
const CHANNEL="dk-kinehall-library";
let dbPromise=null;
const listeners=new Set();
let channel=null;
if(!workerMode&&typeof window!=="undefined"&&typeof BroadcastChannel==="function"){
  try{
    channel=new BroadcastChannel(CHANNEL);
    channel.addEventListener("message",event=>{
      if(event.data?.type==="updated")notify(event.data);
    });
  }catch(_){}
}
function notify(event) {
  listeners.forEach(callback=>{try{callback(event);}catch(_){}});
}
function changed(detail={}) {
  const event={type:"updated",...detail};
  notify(event);
  try{channel?.postMessage(event);}catch(_){}
}
function forwardWorkerChange(event){
 if(event?.type!=="updated")return;
 notify(event);
 try{channel?.postMessage(event);}catch(_){}
}
function onChange(callback) {
  listeners.add(callback);
  return ()=>listeners.delete(callback);
}
function open() {
  if(dbPromise)return dbPromise;
  if(typeof indexedDB==="undefined")return Promise.reject(
    new Error("Local library database is not available in this browser"));
  dbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,VERSION);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains("folders"))
        db.createObjectStore("folders",{keyPath:"id"});
      if(!db.objectStoreNames.contains("entries")) {
        const entries=db.createObjectStore("entries",{keyPath:"id"});
        entries.createIndex("folderId","folderId");
        entries.createIndex("kind","kind");
      }
      if(!db.objectStoreNames.contains("art"))
        db.createObjectStore("art",{keyPath:"id"});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>{
      dbPromise=null;
      reject(request.error||new Error("Library database could not be opened"));
    };
    request.onblocked=()=>{dbPromise=null;reject(new Error("Close other Kinehall library windows and retry"));};
  });
  return dbPromise;
}
async function operation(table,mode,action) {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(table,mode),store=tx.objectStore(table);
    let result;
    try{
      const request=action(store);
      if(request){
        request.onsuccess=()=>{result=request.result;};
      }
    }catch(error){tx.abort();reject(error);return;}
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error||new Error("Local library database transaction failed"));
    tx.onerror=()=>{};
  });
}
const get=(table,key)=>operation(table,"readonly",s=>s.get(key));
const list=table=>operation(table,"readonly",s=>s.getAll());
const put=(table,row)=>operation(table,"readwrite",s=>s.put(row));
const erase=(table,key)=>operation(table,"readwrite",s=>s.delete(key));
async function putBatch(table,rows){
  if(!rows.length)return;
  const db=await open();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(table,"readwrite"),s=tx.objectStore(table);
    for(const row of rows){
      if(table!=="entries"){s.put(row);continue;}
      // A scan may have started before the latest playback update.
      // Preserve live history from within this same write transaction.
      const request=s.get(row.id);
      request.onsuccess=()=>{
        const live=request.result;
        if(live?.userHidden) return;
        const protectedMeta={};if(live&&live.kind===row.kind){for(const key of ["manualMatch","manualFields","localizations","jellyfinIdentity"])if(live[key]!==undefined)protectedMeta[key]=live[key];if(live.manualMatch||live.manualFields){for(const key of ["title","year","episodeTitle","episodeDetails","episodeDescription","metadataVerified","movieDetails","movieProvider","movieMetadataVerified"])if(live[key]!==undefined)protectedMeta[key]=live[key];}}
        s.put(live?{...row,...protectedMeta,position:live.position||0,duration:live.duration||0,
          lastPlayed:live.lastPlayed||0,completed:!!live.completed,continueHidden:!!live.continueHidden,watchedSeconds:live.watchedSeconds,sequenceStartedAt:live.sequenceStartedAt,continueSelectedAt:live.continueSelectedAt,watchResetAt:live.watchResetAt,watchedChangedAt:live.watchedChangedAt,profileHistory:live.profileHistory}:row);
      };
    }
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error||new Error("Library save failed"));
  });
}
function classify(name,relative=name){
  if(!/\.(mp4|m4v|mov|qt|mkv|avi|webm|ogv|ts|mts|m2ts|mpeg|mpg|m2v|mxf|vob|wmv|asf|flv|f4v|3gp|3g2|dv|divx|rm|rmvb|mpv|nut|fli|flc|r3d|roq|flx|cdxl|anm|smk|bik|bk2|mve|vmd|str|viv|vivo|nsv|nuv|ivf|h263|h264|264|hevc|h265|265|vvc|h266|266|vc1|mjpeg|mjpg|m1v|pva|gxf|y4m|cpk|thp|wtv|dxa|xmv|4xm|amv|drc|dirac|vqa|ser|apng|h261|obu|av1|ogm|m2t|trp|tod|dvr-ms|mj2|mjp2|cine|mlv|dav|dhav|mvi|bfi|c93|rl2|rpl|sga|siff|yop|pmp|jv|mtv|cavs|vc2|mod|mxg|bmv|gdv|hnm|tmv|ipu)$/i.test(name))return null;
  if(/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(name))return null;
  const parsed=globalThis.DKMediaMetadata?.knownSeriesEpisode?.(name,relative)||globalThis.DKMediaMetadata?.parseFilename?.(name)||null;
  if(parsed?.type==="episode")return {
    kind:"tv",title:parsed.series,series:parsed.series,season:parsed.season,
    episode:parsed.episode,episodeTitle:parsed.episodeTitle||"",
    year:parsed.year||null
  };
  // TV libraries are often stored as Show / Season 1 / 01 - Title.mkv,
  // without S01E01 in the filename. Use folder context, not the mere fact
  // that a name starts with a number (which may be a movie).
  const folders=String(relative).split("/").slice(0,-1);
  const seasonAt=folders.findIndex(part=>
    /^(?:season|series|сезон|s)[ ._-]*0*\d{1,2}(?:\b|$)/i.test(part));
  if(seasonAt>0){
    const found=/^(?:season|series|сезон|s)[ ._-]*0*(\d{1,2})(?:\b|$)/i
      .exec(folders[seasonAt]);
    const indexed=/^(?:episode|ep|e)?[ ._-]*0*(\d{1,3})(?:[ ._-]+|$)/i
      .exec(String(name).replace(/\.[^.]+$/,""));
    const season=found?Number(found[1]):NaN;
    const episode=indexed?Number(indexed[1]):NaN;
    let series=folders[seasonAt-1].replace(/[._]+/g," ").trim();
    if(/^south[ ._-]+park$/i.test(series))series="South Park";
    if(Number.isSafeInteger(season)&&season<=99&&
       Number.isSafeInteger(episode)&&episode>=1&&episode<=999&&
       series.length>=2){
      const episodeTitle=String(name).replace(/\.[^.]+$/,"")
        .slice(indexed[0].length).replace(/^[ ._-]+/,"")
        .replace(/[._]+/g," ").trim().slice(0,140);
      return {kind:"tv",title:series,series,season,episode,
        episodeTitle,year:null};
    }
  }
  const fallback=String(name).replace(/\.[^.]+$/,"").replace(/[._]+/g," ").trim();
  return {kind:"movie",title:parsed?.title||fallback,
    year:parsed?.year||null,series:null,season:null,episode:null,episodeTitle:""};
}
function nameSort(a,b){
  return String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:"base"});
}
function stableId(folderId,relative){return folderId+"|"+relative;}
function nextId(){
  if(typeof crypto!=="undefined"&&crypto.randomUUID)return crypto.randomUUID();
  return "folder-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
}
async function folders(){return (await list("folders")).sort((a,b)=>nameSort(a.name,b.name));}
async function addFolder(handle,category="both"){
  if(!handle||handle.kind!=="directory")throw new Error("Choose a local folder");
  const saved=await folders();
  for(const folder of saved){
    if(typeof handle.isSameEntry==="function"&&folder.handle){
      try{
        if(await handle.isSameEntry(folder.handle))return folder;
      }catch(_){}
    }
  }
  const folder={id:nextId(),name:handle.name,handle,category,
    addedAt:Date.now(),lastScan:0};
  await put("folders",folder);
  changed({folders:true});
  return folder;
}
async function removeFolder(id) {
  const all=await list("entries");
  const db=await open();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(["folders","entries","art"],"readwrite");
    tx.objectStore("folders").delete(id);
    for(const entry of all){
      if(entry.folderId!==id)continue;
      tx.objectStore("entries").delete(entry.id);
      tx.objectStore("art").delete(entry.id);
    }
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error||new Error("Unable to remove folder"));
  });
  changed({folders:true,entries:true});
}
// Repair existing Golden Gun records before painting either library view.
// No schema reset, full rescan, media rename or playback-history rewrite.
let goldenGunRepair=null;
function goldenGunIdentity(row){
  if(row?.kind!=="movie")return false;
  const parsed=globalThis.DKMediaMetadata?.parseFilename?.(row.filename)||null;
  const norm=value=>String(value||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  return parsed?.type==="movie"&&parsed.year===1974&&norm(parsed.title)==="the man with the golden gun"||
    Number(row.year)===1974&&["the with the golden gun","the man with the golden gun"].includes(norm(row.title));
}
// Correct already-indexed episodes without changing stable IDs or playback history.
function repairKnownEpisode(row){
 if(!row||row.userHidden||row.manualClassification||row.manualMatch||row.manualFields)return row;
 const known=globalThis.DKMediaMetadata?.knownSeriesEpisode?.(row.filename,row.nativePath||row.relative);
 if(!known)return row;
 if(row.kind==="tv"&&row.title===known.series&&row.series===known.series&&Number(row.season)===known.season&&Number(row.episode)===known.episode&&Number(row.year)===known.year&&(!row.verifiedClassification||row.verifiedClassification.series===known.series&&Number(row.verifiedClassification.season)===known.season&&Number(row.verifiedClassification.episode)===known.episode))return row;
 return {...row,kind:"tv",title:known.series,series:known.series,season:known.season,episode:known.episode,year:known.year,episodeTitle:"",
   verifiedClassification:null,classificationProvider:null,classificationReview:false,featureClassification:null,jellyfinIdentity:null,localizations:null,
   metadataVerified:false,episodeDetails:null,episodeDescription:null,movieMetadataVerified:false,movieDetails:null,movieProvider:null,
   categoryPending:true,categoryScanAt:0,metadataScanAt:0,seriesMetadataScanAt:0};
}
async function repairGoldenGun(){
  if(goldenGunRepair)return goldenGunRepair;
  goldenGunRepair=(async()=>{
    const db=await open();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(["entries","art"],"readwrite"),entries=tx.objectStore("entries"),art=tx.objectStore("art");
      const request=entries.openCursor();
      request.onsuccess=()=>{
        const cursor=request.result;if(!cursor)return;
        const row=cursor.value,corrected=repairKnownEpisode(row);
        if(corrected!==row){
          cursor.update(corrected);
          const cached=art.get(row.id);
          cached.onsuccess=()=>{if(cached.result&&!cached.result.manual&&!/^Local(?:\s|$)/i.test(String(cached.result.credit||"")))art.delete(row.id);};
          cursor.continue();return;
        }
        if(row.kind==="movie"&&!row.userHidden&&goldenGunIdentity(row)&&(row.title!=="The Man with the Golden Gun"||Number(row.year)!==1974)){
          cursor.update({...row,title:"The Man with the Golden Gun",year:1974,
            movieMetadataVerified:false,movieDetails:null,movieProvider:null});
          // Only invalidate this row's old provider artwork. Local covers
          // are independent of provider title identity and are retained.
          const cached=art.get(row.id);
          cached.onsuccess=()=>{
            if(cached.result&&!/^Local(?:\s|$)/i.test(String(cached.result.credit||"")))art.delete(row.id);
          };
        }
        else if(row.kind==="movie"&&!row.userHidden&&!row.manualClassification&&!row.manualMatch&&!row.manualFields&&!row.sequenceRepairV2){
          const parser=globalThis.DKMediaMetadata,parsed=parser?.parseFilename(row.filename),original=parser?.parseFilename(row.filename,{keepSequence:true});
          if(parsed?.type==="movie"&&original?.type==="movie"&&parser.normalize(parsed.title)!==parser.normalize(original.title)&&(parser.normalize(row.title)===parser.normalize(original.title)||parser.normalize(row.title)===parser.normalize(row.filename.replace(/\.[^.]+$/,""))||parser.normalize(row.title)===parser.normalize(original.title+" "+(parsed.year||"")))){
            cursor.update({...row,title:parsed.title,year:parsed.year||row.year,movieMetadataVerified:false,movieDetails:null,movieProvider:null,verifiedClassification:null,jellyfinIdentity:null,sequenceRepairV2:true});
            const cached=art.get(row.id);
            cached.onsuccess=()=>{if(cached.result&&!cached.result.manual&&!/^Local(?:\s|$)/i.test(String(cached.result.credit||"")))art.delete(row.id);};
          }
        }
        cursor.continue();
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error||new Error("Movie metadata repair failed"));
    });
  })().catch(error=>{goldenGunRepair=null;throw error;});
  return goldenGunRepair;
}
async function prepareNativeCatalogue(){return repairGoldenGun();}
async function entries({skipRepair=false}={}){
 if(!skipRepair&&(nativeMode||globalThis.DKLibraryBridge?.internalPages))await repairGoldenGun();
 return list("entries");
}
async function profileEntries(options){return (await entries(options)).map(row=>historyView(row));}
async function profileItem(id){return historyView(await item(id));}
async function workerProbe(token,action){
 if(typeof token!=="string"||!/^[a-f0-9]{32}$/.test(token))throw Error("Invalid worker probe");
 const id="dk-worker-probe:"+token;
 if(action==="write"){await put("art",{id,token});return;}
 if(action==="delete"){await erase("art",id);return;}
 if(action==="read")return (await get("art",id))?.token;
 throw Error("Invalid worker probe action");
}
async function folderEntries(folderId){
  return operation("entries","readonly",s=>s.index("folderId").getAll(folderId));
}
// One readonly transaction for a bounded set of keys.
async function readKeys(table,ids){
 if(!ids.length)return [];
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(table,"readonly"),object=tx.objectStore(table),rows=new Array(ids.length);
  ids.forEach((id,i)=>{const req=object.get(id);req.onsuccess=()=>{rows[i]=req.result;};});
  tx.oncomplete=()=>resolve(rows);tx.onabort=()=>reject(tx.error||Error("Catalogue batch read failed"));
 });
}

async function item(id){return get("entries",id);}
function yieldControl(){return new Promise(resolve=>setTimeout(resolve,0));}
async function checkReadPermission(folder,allowPrompt=false){
  const handle=folder?.handle;
  if(!handle||handle.kind!=="directory")return false;
  try{
    if(typeof handle.queryPermission!=="function")return true;
    const state=await handle.queryPermission({mode:"read"});
    if(state==="granted")return true;
    return allowPrompt&&typeof handle.requestPermission==="function"&&
      await handle.requestPermission({mode:"read"})==="granted";
  }catch(_){return false;}
}
async function scanFolder(folder,{manual=false,onProgress=()=>{},signal}={}){
  if(!await checkReadPermission(folder,manual))
    return {folder:folder.name,needsPermission:true,added:0,updated:0,missing:0};
  // Use the folder index, not the complete library, for each scan. This
  // avoids repeatedly loading every film across different folders.
  const old=await folderEntries(folder.id);
  const existing=new Map(old.map(row=>[row.id,row]));
  const seen=new Set(),pending=[],newRows=[];
  const work=[{handle:folder.handle,path:"",depth:0}];
  let visits=0,added=0,updated=0,missing=0;
  let complete=true;
  const maxFiles=manual?MAX_FILES:Math.min(MAX_FILES,10000);
  const visitLimit=manual?MAX_VISITS:10000;
  while(work.length){
    if(signal?.aborted)throw new Error("Library scan cancelled");
    const next=work.shift();
    if(next.depth>MAX_DEPTH){complete=false;continue;}
    try{
      for await(const [name,handle] of next.handle.entries()){
        visits++;
        if(signal?.aborted)throw new Error("Library scan cancelled");
        if(visits>visitLimit){complete=false;work.length=0;break;}
        if(handle.kind==="directory"){
          if(next.depth<MAX_DEPTH)work.push({
            handle,path:next.path+name+"/",depth:next.depth+1});
          else complete=false;
          continue;
        }
        if(handle.kind!=="file")continue;
        const info=classify(name,next.path+name);
        if(!info||(folder.category!=="both"&&folder.category!==info.kind))continue;
        if(seen.size>=maxFiles){complete=false;continue;}
        const relative=next.path+name,id=stableId(folder.id,relative);
        seen.add(id);
        let file;
        try{file=await handle.getFile();}catch(_){complete=false;continue;}
        const previous=existing.get(id);
        if(previous&&previous.size===file.size&&
           previous.modified===file.lastModified&&!previous.missing)continue;
        const row={
          ...(previous||{}),...info,id,folderId:folder.id,relative,
          // Verified titles survive a file timestamp or size change.
          episodeTitle:previous?.metadataVerified?
            previous.episodeTitle:info.episodeTitle,
          filename:file.name,size:file.size,modified:file.lastModified,
          missing:false,updatedAt:Date.now(),
          position:previous?.position||0,duration:previous?.duration||0,
          lastPlayed:previous?.lastPlayed||0,completed:previous?.completed||false
        };
        pending.push(row);
        if(previous)updated++;
        else {added++;newRows.push(row);}
        if(pending.length>=80){
          await putBatch("entries",pending.splice(0));
          onProgress({folder:folder.name,visits,added,updated,missing});
          await yieldControl();
        }
      }
    }catch(error){
      if(signal?.aborted)throw error;
      complete=false;
    }
    if(visits%400<100){
      onProgress({folder:folder.name,visits,added,updated,missing});
      await yieldControl();
    }
  }
  if(pending.length)await putBatch("entries",pending);
  if(complete){
    // Reconcile true renames without reading movie bytes: unchanged size
    // AND modification time must uniquely match a missing original and a
    // new discovery. Ambiguous duplicate files are never auto-merged.
    const vanished=old.filter(row=>!seen.has(row.id)&&!row.missing);
    const identity=row=>String(row.size)+":"+String(row.modified);
    const oldMatches=new Map(),newMatches=new Map();
    for(const row of vanished){
      const key=identity(row);
      oldMatches.set(key,[...(oldMatches.get(key)||[]),row]);
    }
    for(const row of newRows){
      const key=identity(row);
      newMatches.set(key,[...(newMatches.get(key)||[]),row]);
    }
    const renamedIds=new Set();
    for(const [key,discovered] of newMatches){
      const previous=oldMatches.get(key)||[];
      if(previous.length!==1||discovered.length!==1)continue;
      const from=previous[0],to=discovered[0];
      const merged={...to,profileHistory:mergeProfileHistory(from,to),
        position:from.position||0,duration:from.duration||0,
        lastPlayed:from.lastPlayed||0,completed:from.completed||false,watchedSeconds:from.watchedSeconds,sequenceStartedAt:from.sequenceStartedAt,continueSelectedAt:from.continueSelectedAt,watchResetAt:from.watchResetAt,watchedChangedAt:from.watchedChangedAt,continueHidden:!!from.continueHidden,
        episodeTitle:from.metadataVerified?
          from.episodeTitle:to.episodeTitle,
        metadataVerified:from.metadataVerified||false,
        renamedFrom:from.relative};
      await put("entries",merged);
      // An unambiguous rename is the same video, not a deleted movie.
      // Remove only the superseded catalog row, never the media file.
      await erase("entries",from.id);
      const poster=await artwork(from.id);
      if(poster?.blob){
        await saveArtwork(to.id,poster.blob,poster.credit||"");
        await erase("art",from.id);
      }
      renamedIds.add(from.id);
      added--;updated++;
    }
    const trulyMissing=vanished.filter(row=>!renamedIds.has(row.id));
    missing=trulyMissing.length;
    for(let i=0;i<trulyMissing.length;i+=80)
      await putBatch("entries",trulyMissing.slice(i,i+80)
        .map(row=>({...row,missing:true})));
  }
  folder.lastScan=Date.now();
  folder.lastScanPartial=!complete;
  await put("folders",folder);
  changed({entries:true,folder:folder.id});
  return {folder:folder.name,added,updated,missing,visits,complete};
}
async function scanAll({manual=false,onProgress=()=>{},signal}={}){
  const configured=await folders(),results=[];
  for(const folder of configured){
    if(signal?.aborted)break;
    results.push(await scanFolder(folder,{manual,onProgress,signal}));
  }
  return results;
}
// Quarantine catalog noise without deleting files, artwork or history.
function excludedDiscovery(row){
  if(!row)return false;
  if(row.userHidden||row.libraryExcluded||row.scopeExcluded||row.resetArchived)return true;
  if(row.source!=="native")return false;
  const parts=String(row.nativePath||"").split("/").map(p=>p.toLowerCase());
  return parts.some(p=>["node_modules","__pycache__","cmakefiles","testdata","test-data","fixtures","test-fixtures","desktop-codecs","_internal","vendor","site-packages"].includes(p))||
    parts.some((p,i)=>p==="dklab"&&["projects","archives"].includes(parts[i+1]))||
    /^(?:av1|apv|cardimageurl|compiler[._ -]?depend)\.[^.]+$/i.test(row.filename||"")||
    Number.isFinite(row.size)&&row.size<1024*1024;
}
function sourceFor(row,sources){
 if(row?.source!=="native"||!row.nativePath)return null;
 return sources.find(source=>(source.kind===row.kind||!!row.manualClassification||!!row.verifiedClassification||!!row.featureClassification||!!knownFeatureSpecial(row.filename,row.relative))&&row.nativePath.startsWith(source.path+"/"))||null;
}
// Standalone South Park films, streaming specials and concert presentations
// belong in Movies even when their files are stored alongside TV episodes.
const SOUTH_PARK_FEATURES=[
 [/^bigger longer (?:and )?uncut\b/i,"South Park: Bigger, Longer & Uncut",1999],
 [/^joining the panderverse\b/i,"South Park: Joining the Panderverse",2023],
 [/^not suitable for children\b/i,"South Park (Not Suitable for Children)",2023],
 [/^post covid (?:the )?return of covid\b/i,"South Park: Post COVID: The Return of COVID",2021],
 [/^post covid\b/i,"South Park: Post COVID",2021],
 [/^(?:the )?25th anniversary concert\b/i,"South Park: The 25th Anniversary Concert",2022],
 [/^the end of obesity\b/i,"South Park: The End of Obesity",2024],
 [/^(?:the )?streaming wars (?:part|pt) 2\b/i,"South Park: The Streaming Wars Part 2",2022],
 [/^(?:the )?streaming wars\b/i,"South Park: The Streaming Wars",2022]
];
function knownFeatureSpecial(name,relative=name){
 const clean=value=>String(value||"").replace(/&/g," and ").replace(/[^\p{L}\p{N}]+/gu," ").trim();
 const stem=clean(String(name).replace(/\.[^.]+$/,""));
 if(!/\bsouth park\b/i.test(clean(relative)+" "+stem))return null;
 const titleStem=stem.replace(/^(?:south park\s*|s00e00\s*)+/i,"");
 const match=SOUTH_PARK_FEATURES.find(([pattern])=>pattern.test(titleStem));
 if(!match)return null;
 return {kind:"movie",title:match[1],year:match[2],series:null,season:null,episode:null,episodeTitle:""};
}
function classifyAssigned(file){
 const info=classify(file.filename,file.relative);if(!info)return null;
 const special=knownFeatureSpecial(file.filename,file.relative);if(special)return special;
 if(file.category==="movie"&&info.kind!=="movie"){
  const title=String(file.filename).replace(/\.[^.]+$/,"").replace(/[._]+/g," ").trim();
  return {kind:"movie",title,year:null,series:null,season:null,episode:null,episodeTitle:""};
 }
 if(file.category==="tv"&&info.kind!=="tv"){
  const parts=String(file.relative||file.filename).split("/"),series=(parts.length>1?parts[0]:info.title).replace(/[._]+/g," ").trim();
  return {kind:"tv",title:series,series,season:0,episode:0,episodeTitle:info.title.replace(/^v\d+\s*d\d+\s*[-: ]*/i,""),year:null};
 }
 return info;
}
// Repair the saved catalog even when no filesystem scan is requested.
// Metadata titles are used only for old, unnumbered South Park records.
function cachedFeature(row){
 if(row.manualClassification)return null;
 const direct=knownFeatureSpecial(row.filename,row.relative);
 if(direct)return direct;
 if(row.featureClassification?.kind==="movie")return row.featureClassification;
 if(row.kind==="tv"&&Number(row.season)===0&&Number(row.episode)===0&&
    /^south[ ._-]+park$/i.test(String(row.series||"").trim())&&row.episodeTitle)
  return knownFeatureSpecial(row.episodeTitle+".mkv","South Park/"+row.episodeTitle);
 return null;
}
function repairCachedFeature(row){
 const feature=cachedFeature(row);
 if(!feature||row.kind!=="tv")return row;
 return {...row,...feature,featureClassification:feature,manualMatch:null,manualFields:null,localizations:null,jellyfinIdentity:null,
  movieMetadataVerified:false,movieDetails:null,movieProvider:null,metadataVerified:false,episodeDetails:null,episodeDescription:null};
}
function scopePatch(original,sources){
 const row=original.source==="native"&&!original.userHidden&&!original.resetArchived?repairCachedFeature(original):original,excluded=!sourceFor(row,sources);
 return row!==original||!!row.scopeExcluded!==excluded?{...row,scopeExcluded:excluded}:null;
}
async function applyNativeScope(sources){
 if(!Array.isArray(sources))throw Error("Invalid library sources");
 const rows=await list("entries"),ids=[];
 for(let i=0;i<rows.length;i++){if(scopePatch(rows[i],sources))ids.push(rows[i].id);if(i&&i%512===0)await yieldControl();}
 if(!ids.length)return 0;
 const db=await open();let count=0;
 for(let i=0;i<ids.length;i+=80){
  await new Promise((resolve,reject)=>{
   const tx=db.transaction("entries","readwrite"),table=tx.objectStore("entries");
   for(const id of ids.slice(i,i+80)){const req=table.get(id);req.onsuccess=()=>{if(!req.result)return;const patch=scopePatch(req.result,sources);if(patch){table.put(patch);count++;}};}
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Could not apply library folders"));
  });
  if(i+80<ids.length)await yieldControl();
 }
 if(count)changed({entries:true,native:true});return count;
}
async function resetNativeLibrary(kind,keepHistory){
 if(!["movie","tv","all"].includes(kind))throw Error("Invalid library category");
 const db=await open(),removed=[];
 await new Promise((resolve,reject)=>{
  const tx=db.transaction(["entries","art"],"readwrite"),art=tx.objectStore("art"),req=tx.objectStore("entries").openCursor();
  req.onsuccess=()=>{const cursor=req.result;if(!cursor)return;const row=cursor.value;
   if(kind==="all"||row.kind===kind){
    removed.push({id:row.id,filename:row.filename,size:row.size,modified:row.modified});art.delete(row.id);
    if(keepHistory){
     const saved={};for(const key of ["id","source","kind","title","series","season","episode","year","folderId","nativePath","nativeRoot","volumeIdentity","filename","relative","size","modified","fileNode","position","duration","lastPlayed","completed","watchedSeconds","sequenceStartedAt","continueSelectedAt","watchResetAt","watchedChangedAt","continueHidden","manualClassification","profileHistory"])if(row[key]!==undefined)saved[key]=row[key];
     cursor.update({...saved,resetArchived:true,missing:true,scopeExcluded:!!row.scopeExcluded});
    }else cursor.delete();
   }cursor.continue();
  };tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Library reset failed"));
 });
 changed({entries:true,native:true,libraryReset:true,keepHistory:!!keepHistory,kind,removed});return removed;
}
async function ingestNative(scan){
  if(!scan||!Array.isArray(scan.items))
    throw new Error("Invalid native library scan");
  if(Array.isArray(scan.sources))await applyNativeScope(scan.sources);
  // A scoped scan must never mark the other category's unseen files missing.
  // Match the assigned source root, not the guessed movie/TV classification.
  const scopeRoots=Array.isArray(scan.scopeRoots)?scan.scopeRoots.filter(root=>typeof root==="string"&&root.startsWith("/")):null;
  // Preview batches read only their IDs, never the full catalogue. A
  // preview is additive: no absence/rejection reconciliation until final.
  const preview=scan.preview===true;
  const existing=(preview?await readKeys("entries",[...new Set(scan.items.map(file=>file?.id).filter(id=>typeof id==="string"))]):await entries()).filter(row=>row&&row.source==="native"&&
    (!scopeRoots||scopeRoots.some(root=>row.nativeRoot===root||
      typeof row.nativePath==="string"&&row.nativePath.startsWith(root+"/"))));
  const old=new Map(existing.map(row=>[row.id,row]));
  const rejected=new Set(Array.isArray(scan.rejected)?scan.rejected.filter(id=>/^native:[a-f0-9]{64}$/.test(id)):[]);
  const seen=new Set(),changes=[];
  let added=0,updated=0,missing=0;
  let visited=0;for(const file of scan.items){if(++visited%512===0)await new Promise(resolve=>setTimeout(resolve,0));
    if(!file||typeof file.id!=="string"||
       !/^native:[a-f0-9]{64}$/.test(file.id)||
       typeof file.nativePath!=="string"||
       !file.nativePath.startsWith("/")||
       !Number.isFinite(file.size)||!Number.isFinite(file.modified))
      continue;
    let previous=old.get(file.id);const corrected=repairKnownEpisode(previous),repaired=corrected!==previous;previous=corrected;
    if(!repaired&&file.reusedVerification&&previous&&!previous.missing&&!previous.unavailable&&!previous.libraryExcluded&&!previous.resetArchived&&!previous.scopeExcluded&&previous.nativePath===file.nativePath&&previous.nativeRoot===file.root&&previous.size===file.size&&previous.modified===file.modified&&previous.fileNode===file.fileNode&&previous.volumeIdentity===file.volumeIdentity&&previous.sourceId===(file.sourceId||null)){seen.add(file.id);continue;}
    let info=classifyAssigned(file);
    if(!info)continue;
    seen.add(file.id);
    if(previous?.userHidden)continue;
    if(previous?.manualClassification)info={...previous.manualClassification};
    else if(previous?.verifiedClassification&&previous.size===file.size&&previous.modified===file.modified)info={...previous.verifiedClassification};
    else if(previous?.featureClassification&&previous.nativePath===file.nativePath&&previous.size===file.size&&previous.modified===file.modified)info={...previous.featureClassification};
    if(!previous?.manualClassification&&!previous?.verifiedClassification&&info.kind==="movie"&&goldenGunIdentity({...previous,filename:file.filename,kind:"movie"}))
      info={...info,title:"The Man with the Golden Gun",year:1974};
    // A provider label must not preserve an obviously wrong title/year
    // once the original filename has been classified correctly.
    const normalized=value=>globalThis.DKMediaMetadata?.normalize(value)||String(value||"").toLowerCase().trim();
    const validMovie=info.kind==="movie"&&previous?.kind==="movie"&&previous.movieMetadataVerified&&
      (previous.manualMatch||previous.manualFields||normalized(previous.title)===normalized(info.title)&&(!info.year||!previous.year||Number(previous.year)===Number(info.year)));
    const staleMovie=info.kind==="movie"&&previous?.movieMetadataVerified&&!validMovie;
    const sameClass=previous&&previous.kind===info.kind&&previous.series===info.series&&
      previous.season===info.season&&previous.episode===info.episode&&
      !staleMovie&&(validMovie||previous.title===info.title)&&(!info.year||Number(previous.year)===Number(info.year));
    if(!repaired&&sameClass&&previous.size===file.size&&previous.modified===file.modified&&!previous.missing&&!previous.unavailable&&!previous.libraryExcluded&&!previous.resetArchived&&!previous.scopeExcluded&&previous.sourceId===(file.sourceId||null)&&previous.fileNode===(file.fileNode||null)&&previous.volumeIdentity===(file.volumeIdentity||null))continue;
    changes.push({...previous,...info,
      // A verified metadata provider title survives unchanged film contents.
      episodeTitle:previous?.kind===info.kind&&previous?.metadataVerified?
        previous.episodeTitle:info.episodeTitle,
      title:validMovie?previous.title:info.title,
      year:validMovie?(previous.manualFields?.year?previous.year:(info.year||previous.year)):info.year,
      ...(previous&&previous.kind!==info.kind?{manualMatch:null,manualFields:null,localizations:null,jellyfinIdentity:null,episodeDetails:null,episodeDescription:null}:{}),
      movieMetadataVerified:!!validMovie,
      movieDetails:validMovie?previous.movieDetails:null,
      movieProvider:validMovie?previous.movieProvider:null,
      metadataVerified:previous?.kind===info.kind&&Boolean(previous?.metadataVerified),
      categoryPending:!!previous?.categoryPending||!previous||previous.nativePath!==file.nativePath||previous.size!==file.size||previous.modified!==file.modified||previous.fileNode!==(file.fileNode||null)||previous.volumeIdentity!==(file.volumeIdentity||null),
      id:file.id,source:"native",nativePath:file.nativePath,
      nativeRoot:file.root,sourceId:file.sourceId||null,volumeIdentity:file.volumeIdentity||null,filename:file.filename,relative:file.relative,
      size:file.size,modified:file.modified,fileNode:file.fileNode||null,missing:false,unavailable:false,libraryExcluded:false,scopeExcluded:false,resetArchived:false,
      position:previous?.position||0,duration:previous?.duration||0,
      lastPlayed:previous?.lastPlayed||0,completed:previous?.completed||false,
      updatedAt:Date.now()});
    if(previous)updated++;else added++;
  }
  if(!preview)for(const row of existing){
    if(!seen.has(row.id)&&(rejected.has(row.id)||excludedDiscovery(row))&&!row.libraryExcluded){changes.push({...row,libraryExcluded:true});}
  }
  if(!preview&&scan.complete===true){
    for(const row of existing){
      if(!seen.has(row.id)&&!row.missing&&!rejected.has(row.id)&&!excludedDiscovery(row)){
        changes.push({...row,missing:true});
        missing++;
      }
    }
  }
  for(let i=0;i<changes.length;i+=80)
    await putBatch("entries",changes.slice(i,i+80));
  if(changes.length)changed({entries:true,native:true});
  return {added,updated,missing,found:seen.size,complete:!preview&&scan.complete===true};
}
// Consolidate obsolete catalog records, not physical media. Keep two
// independently available native paths even if their fingerprints match.
async function reconcileNative(){
  const rows=await entries(),live=new Map(),bySize=new Map(),legacyFolders=new Map((await folders()).map(f=>[f.id,f]));
  const fingerprint=row=>JSON.stringify([row.filename,row.size,Math.trunc(row.modified)]);
  for(const row of rows){
    if(row.source!=="native"||row.missing||row.unavailable||excludedDiscovery(row))continue;
    const key=fingerprint(row);
    if(!live.has(key))live.set(key,[]);
    live.get(key).push(row);if(!bySize.has(row.size))bySize.set(row.size,[]);bySize.get(row.size).push(row);
  }
  let merged=0,visited=0;
  for(const old of rows){if(++visited%256===0)await new Promise(resolve=>setTimeout(resolve,0));
    if(excludedDiscovery({...old,scopeExcluded:false,resetArchived:false}))continue;
    if(old.source==="native"&&!old.missing&&!old.unavailable&&!old.scopeExcluded&&!old.resetArchived)continue;
    if(!Number.isFinite(old.modified)||!Number.isFinite(old.size))continue;
    const candidates=old.source==="native"?(bySize.get(old.size)||[]).filter(row=>relocationMatches(old,row)):live.get(fingerprint(old))||[];
    if(candidates.length!==1)continue;
    const target=candidates[0];
    if(target.id===old.id)continue;
    if(old.source!=="native"){
      const folder=legacyFolders.get(old.folderId);
      const relative=String(old.relative||old.filename).replace(/\\/g,"/");
      const suffix=folder?.name?"/"+folder.name+"/"+relative:"";
      if(!suffix||!target.nativePath?.endsWith(suffix))continue;
    }
    if(await mergeNativeRows(old,target))merged++;

  }
  if(merged)changed({entries:true,native:true});
  return merged;
}
// Only match unique candidates; size and modification time must agree.
function relocationMatches(old,row){
 if(old.kind==="tv"&&row.kind==="tv"&&old.year&&row.year&&Number(old.year)!==Number(row.year))return false;
 if(old.kind!==row.kind||old.id===row.id||row.source!=="native"||row.missing||row.unavailable||row.userHidden||excludedDiscovery(row)||old.size!==row.size||!Number.isFinite(old.modified)||!Number.isFinite(row.modified)||Math.abs(old.modified-row.modified)>1)return false;
 if(old.fileNode&&row.fileNode&&old.fileNode===row.fileNode&&old.volumeIdentity===row.volumeIdentity)return true;
 if(old.filename===row.filename)return true;
 const norm=v=>String(v||"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
 return old.kind===row.kind&&(old.kind==="tv"?norm(old.series)===norm(row.series)&&old.season===row.season&&old.episode===row.episode:!!norm(old.title)&&norm(old.title)===norm(row.title)&&(!old.year||!row.year||old.year===row.year));
}
async function mergeNativeRows(old,target,candidate=null){
    // Atomic merge with the current playback history, even when the player
    // is writing progress in another internal view.
    const db=await open();
    let didMerge=false;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(["entries","art"],"readwrite"),entries=tx.objectStore("entries"),art=tx.objectStore("art");
      const a=entries.get(old.id),b=entries.get(target.id);
      let count=0;
      const combine=()=>{
        if(++count!==2||!a.result||(!b.result&&!candidate)||b.result?.userHidden||a.result.userHidden||(!a.result.missing&&!a.result.unavailable&&!a.result.scopeExcluded&&!a.result.resetArchived&&a.result.source==="native"))return;
        const from=a.result,to=candidate?{...b.result,...candidate}:b.result;
        if(!to||to.missing||to.unavailable||to.scopeExcluded||to.resetArchived)return;
        let recent=(from.lastPlayed||0)>(to.lastPlayed||0)?from:to;
        // A newly created zero-progress row is not evidence of completion.
        const other=recent===from?to:from;
        if(!recent.completed&&!(Number(recent.position)>2)&&
          !other.completed&&Number(other.position)>2)recent=other;
        const updated={...to,profileHistory:mergeProfileHistory(from,b.result||to),localizations:{...from.localizations,...to.localizations},position:recent.position||0,duration:recent.duration||to.duration||0,
          lastPlayed:recent.lastPlayed||0,completed:!!recent.completed,watchedSeconds:recent.watchedSeconds,sequenceStartedAt:recent.sequenceStartedAt,continueSelectedAt:recent.continueSelectedAt,watchResetAt:recent.watchResetAt,watchedChangedAt:recent.watchedChangedAt,continueHidden:!!recent.continueHidden};
        const watchedSource=(from.watchedChangedAt||0)>(to.watchedChangedAt||0)?from:(to.watchedChangedAt?to:(from.completed?from:to.completed?to:recent));
        updated.completed=!!watchedSource.completed;updated.watchedChangedAt=watchedSource.watchedChangedAt;
        if(updated.completed)updated.position=0;
        if(from.metadataVerified&&!to.metadataVerified){
          updated.episodeTitle=from.episodeTitle;updated.metadataVerified=true;
        }
        if(from.movieMetadataVerified&&!to.movieMetadataVerified){
          for(const field of ["title","year","movieDetails","movieProvider","movieMetadataVerified","manualFields","manualMatch","jellyfinIdentity"])
            if(from[field]!==undefined)updated[field]=from[field];
        }
        entries.put(updated);entries.delete(from.id);
        const oldArt=art.get(from.id),newArt=art.get(to.id);
        let read=0;
        const transfer=()=>{
          if(++read!==2)return;
          if(oldArt.result?.blob&&!newArt.result?.blob)art.put({...oldArt.result,id:to.id});
          art.delete(from.id);
        };
        oldArt.onsuccess=transfer;newArt.onsuccess=transfer;didMerge=true;
      };
      a.onsuccess=combine;b.onsuccess=combine;
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Library reconciliation failed"));
    });

 return didMerge;
}
async function setUnavailable(id,value){
 const db=await open();let result=null;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),entries=tx.objectStore("entries"),request=entries.get(id);
  request.onsuccess=()=>{const row=request.result;if(!row||row.source!=="native")return;result={...row,unavailable:!!value,...(!value?{missing:false}:{})};entries.put(result);};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Could not update availability"));
 });
 if(result)changed({entries:true,id});return result;
}
async function relocateNative(old,file){
 if(!old||old.source!=="native"||(!old.unavailable&&!old.missing)||!file||old.id===file.id||(file.category&&file.category!==old.kind))return null;
 const existing=await item(file.id);if(existing?.userHidden)return null;
 const candidate={id:file.id,source:"native",nativePath:file.nativePath,filename:file.filename,relative:file.relative,nativeRoot:file.root,sourceId:file.sourceId||null,volumeIdentity:file.volumeIdentity||null,fileNode:file.fileNode||null,size:file.size,modified:file.modified,missing:false,unavailable:false,scopeExcluded:false,resetArchived:false,kind:old.kind,title:old.title,series:old.series,season:old.season,episode:old.episode,year:old.year};
 if(!await mergeNativeRows(old,candidate,candidate))return null;
 changed({entries:true,native:true});return item(candidate.id);
}
async function emptyTrash(confirmedIds=[]){
  // Only positively checked paths may be removed. An unavailable record
  // on a disconnected disk is not proof of deletion.
  const ids=[...new Set(confirmedIds)];
  let removed=0;
  for(let start=0;start<ids.length;start+=80){
    const db=await open();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(["entries","art"],"readwrite"),entries=tx.objectStore("entries"),art=tx.objectStore("art");
      for(const id of ids.slice(start,start+80)){
        const request=entries.get(id);
        request.onsuccess=()=>{if(request.result?.source==="native"){entries.delete(id);art.delete(id);removed++;}};
      }
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Empty Trash failed"));
    });
  }
  if(removed)changed({entries:true,native:true});
  return removed;
}
async function hideEntry(id){
  const db=await open();let hidden=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(["entries","art"],"readwrite"),entries=tx.objectStore("entries");
    const request=entries.get(id);
    request.onsuccess=()=>{
      const row=request.result;if(!row||row.source!=="native")return;
      // Retain a path-specific exclusion, not a title-wide ban.
      entries.put({id:row.id,kind:row.kind,source:row.source,nativePath:row.nativePath,
        nativeRoot:row.nativeRoot,volumeIdentity:row.volumeIdentity,filename:row.filename,
        relative:row.relative,size:row.size,modified:row.modified,userHidden:true,
        position:row.position,duration:row.duration,lastPlayed:row.lastPlayed,
        completed:row.completed,watchedSeconds:row.watchedSeconds,sequenceStartedAt:row.sequenceStartedAt,continueSelectedAt:row.continueSelectedAt,watchResetAt:row.watchResetAt,watchedChangedAt:row.watchedChangedAt,continueHidden:true,profileHistory:row.profileHistory});
      tx.objectStore("art").delete(id);hidden=true;
    };
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Remove from library failed"));
  });
  if(hidden)changed({entries:true,id});return hidden;
}
async function removeEntry(id){
  const itemRow=await item(id);
  if(!itemRow)return false;
  const db=await open();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(["entries","art"],"readwrite");
    tx.objectStore("entries").delete(id);
    tx.objectStore("art").delete(id);
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error||new Error("Unable to remove library entry"));
  });
  changed({entries:true,id});
  return true;
}
async function openFile(row,{requestPermission=false}={}){
  if(!row||row.missing)throw new Error("This file is unavailable. Reconnect its drive and scan the library.");
  const folder=await get("folders",row.folderId);
  if(!folder?.handle)throw new Error("This library folder is no longer available");
  if(!await checkReadPermission(folder,requestPermission))
    throw new Error("Access to this library folder needs permission");
  const parts=String(row.relative).split("/").filter(Boolean);
  let parent=folder.handle;
  for(const segment of parts.slice(0,-1))
    parent=await parent.getDirectoryHandle(segment,{create:false});
  const handle=await parent.getFileHandle(parts.at(-1),{create:false});
  const file=await handle.getFile();
  return {file,handle};
}
// Recover the catalog identity of a manually opened or restored local file.
async function resolvePlaybackEntry(file,preferredId=null){
  if(!file||typeof file.name!=="string"||!Number.isFinite(file.size)||
     !Number.isFinite(file.lastModified))return null;
  const rows=await profileEntries();
  const exact=rows.find(row=>row.id===preferredId||row.id===file.nativeId);
  if(exact)return exact;
  if(file.nativePath){
    const paths=rows.filter(row=>row.source==="native"&&row.nativePath===file.nativePath);
    if(paths.length===1)return paths[0];
    // Do not associate a known path with a different copy of the same file.
    return null;
  }
  const relative=String(file.webkitRelativePath||"").replace(/\\/g,"/");
  const matches=rows.filter(row=>row.filename===file.name&&row.size===file.size&&
    Number.isFinite(row.modified)&&Math.abs(row.modified-file.lastModified)<=1&&
    (!relative||row.relative===relative||row.nativePath?.endsWith("/"+relative)));
  const live=matches.filter(row=>row.source==="native"&&!row.missing);
  return live.length===1?live[0]:matches.length===1?matches[0]:null;
}
// Actual playback start, not a click or decoder initialization.
async function markContinueSelected(id,observedAt=Date.now()){
 const db=await open();let saved=false;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),object=tx.objectStore("entries"),req=object.get(id);
  req.onsuccess=()=>{const raw=req.result,row=historyView(raw);if(!row||row.resetArchived||row.scopeExcluded||row.userHidden||Number(row.watchResetAt)>observedAt)return;
   object.put(historyWrite(raw,{continueSelectedAt:Math.max(Number(row.continueSelectedAt)||0,observedAt)}));saved=true;};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Could not record selection"));
 });
 if(saved)changed({progress:true,id});return saved;
}
async function markPlaybackStarted(id,observedAt=Date.now()){
 const db=await open();let saved=false;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),object=tx.objectStore("entries"),req=object.get(id);
  req.onsuccess=()=>{const raw=req.result,row=historyView(raw);if(!row||row.resetArchived||row.scopeExcluded||row.userHidden||Number(row.watchResetAt)>observedAt)return;
   object.put(historyWrite(raw,{sequenceStartedAt:Math.max(Number(row.sequenceStartedAt)||0,observedAt),lastPlayed:Math.max(Number(row.lastPlayed)||0,observedAt),continueHidden:false}));saved=true;};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Could not record playback start"));
 });
 if(saved)changed({progress:true,id});return saved;
}
async function setContinueHidden(id,hidden=true){
  const db=await open();let saved=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("entries","readwrite"),object=tx.objectStore("entries");
    const request=object.get(id);
    request.onsuccess=()=>{const row=request.result;if(!row)return;object.put(historyWrite(row,{continueHidden:!!hidden}));saved=true;};
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Could not update Continue Watching"));
  });
  if(saved)changed({progress:true,id});
  return saved;
}
async function setWatched(ids,watched){
  const unique=[...new Set(Array.isArray(ids)?ids:[ids])].filter(id=>typeof id==="string");
  const db=await open();let saved=0;
  const now=Date.now();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("entries","readwrite"),object=tx.objectStore("entries");
    for(const id of unique){
      const request=object.get(id);
      request.onsuccess=()=>{
        const row=request.result;if(!row)return;
        object.put(historyWrite(row,{completed:!!watched,position:0,watchedSeconds:0,continueSelectedAt:0,
          watchResetAt:now,watchedChangedAt:now,sequenceStartedAt:0,continueHidden:false}));
        saved++;
      };
    }
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Could not save watched status"));
  });
  if(saved)changed({progress:true,watched:true,ids:unique});
  return saved;
}
async function updateProgress(id,position,duration,completed=false,playedDelta=0,observedAt=Date.now()){
  // One read/write transaction prevents overlapping updates from separate
  // library/player windows clobbering a newer playback position.
  const db=await open();
  let saved=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("entries","readwrite");
    const object=tx.objectStore("entries");
    const request=object.get(id);
    request.onsuccess=()=>{
      const raw=request.result,row=historyView(raw);
      if(!row||row.resetArchived||row.scopeExcluded)return;
      const seconds=Number(position),length=Number(duration);
      const progress=Number.isFinite(seconds)?Math.max(0,seconds):row.position||0;
      const standalone=typeof window!=="undefined"&&Boolean(window.DKLibraryBridge?.internalPages);
      const total=standalone?Math.max(0,Number(row.duration)||0,Number.isFinite(length)?length:0):Number.isFinite(length)&&length>0?length:row.duration||0;
      if(standalone&&(Number(row.watchResetAt)>observedAt||Number(row.sequenceStartedAt)>observedAt)){saved=true;return;}
      if(standalone&&(!Number.isFinite(seconds)||seconds<0)){saved=true;return;}
      const finishWindow=Math.min(12,total*0.05);
      // A completion request cannot override the recorded source duration.
      // No percentage threshold or final-seconds allowance in standalone.
      const done=standalone?(!!row.completed||(completed===true&&Number.isFinite(length)&&length>0&&total>0&&seconds>=total)):
        Boolean(completed)||(total>0&&progress>0&&progress>=Math.max(1,total-finishWindow));
      const delta=Math.max(0,Math.min(120,Number(playedDelta)||0));
      // Old records have only a saved position, not measured watch time.
      // Preserve their existing eligibility when transitioning to the new clock.
      const prior=Number.isFinite(row.watchedSeconds)?row.watchedSeconds:Math.min(10,Math.max(0,Number(row.position)||0));
      object.put(historyWrite(raw,{position:done?0:progress,duration:total,
        lastPlayed:standalone?Math.max(Number(row.lastPlayed)||0,Number(row.sequenceStartedAt)||0,Number(observedAt)||0):Date.now(),completed:done,
        ...(standalone?{watchedSeconds:Math.min(10,prior+delta),watchedChangedAt:done&&!row.completed?Date.now():row.watchedChangedAt}: {})}));
      saved=true;
    };
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error||new Error("Playback history could not be saved"));
  });
  if(saved)changed({progress:true,id});
  return saved;
}
const editableDetailKeys=["description","originalTitle","alternativeTitles","studios","countries","releaseDate","officialRating","rating","genres"];
const editableListKeys=new Set(["alternativeTitles","studios","countries","genres"]);
function cleanEditableDetails(input={}){
 const out={};
 for(const key of editableDetailKeys){if(!Object.hasOwn(input,key))continue;
  if(editableListKeys.has(key)){out[key]=(Array.isArray(input[key])?input[key]:String(input[key]||"").split(",")).map(x=>String(x).trim().slice(0,180)).filter(Boolean).slice(0,30);}
  else out[key]=String(input[key]??"").trim().slice(0,key==="description"?6000:180);
 }
 return out;
}
function normalizeLocalizations(value){
 const result={};
 for(const lang of ["en","ru"]){
  const input=value?.[lang];if(!input||typeof input!=="object")continue;
  const title=typeof input.title==="string"?input.title.trim().slice(0,180):"";
  const description=typeof input.description==="string"?input.description.trim().slice(0,6000):"";
  if(title||description)result[lang]={title,description};
 }
 return result;
}
function normalizeMetadataLocks(value,keys){
 const result={};for(const k of keys)if(value?.[k]===true)result[k]=true;
 return Object.keys(result).length?result:null;
}
function mergeLockedDetails(previous,incoming,locks){
 const result={...previous,...incoming};
 for(const key of editableDetailKeys)if(locks?.[key])result[key]=previous?.[key]??(editableListKeys.has(key)?[]:"");
 return result;
}
async function updateMetadata(id,{episodeTitle,episodeDetails,movieTitle,movieYear,movieDetails,movieProvider,jellyfinIdentity,manualMatch}={}){
  // Only verified metadata (from an actual provider result) is written.
  // Use a read/write transaction so a simultaneous playback-position save
  // cannot be overwritten by an older copy of a catalog record.
  const title=typeof episodeTitle==="string"?episodeTitle.trim().slice(0,180):"";
  const film=typeof movieTitle==="string"?movieTitle.trim().slice(0,180):"";
  const year=Number(movieYear)||null;
  if(!title&&!film&&!jellyfinIdentity&&!manualMatch)return false;
  const db=await open();
  let changedRow=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("entries","readwrite");
    const s=tx.objectStore("entries");
    const request=s.get(id);
    request.onsuccess=()=>{
      const row=request.result;
      if(!row||row.userHidden)return;
      if(row.manualMatch&&!jellyfinIdentity&&!manualMatch)return;
      const identity=jellyfinIdentity||row.jellyfinIdentity||null,lockedMatch=manualMatch||row.manualMatch||null;
      const locks=row.manualFields||{};
      const identityChanged=JSON.stringify(identity)!==JSON.stringify(row.jellyfinIdentity||null)||JSON.stringify(lockedMatch)!==JSON.stringify(row.manualMatch||null);
      if(!title&&!film&&identityChanged){s.put({...row,jellyfinIdentity:identity,manualMatch:lockedMatch});changedRow=true;return;}
      if(row.kind==="tv"&&title){
        const episode=locks.title?row.episodeTitle:title;
        const details=episodeDetails&&typeof episodeDetails==="object"?mergeLockedDetails({...row.episodeDetails,description:row.episodeDescription??row.episodeDetails?.description},episodeDetails,locks):row.episodeDetails;
        const description=locks.description?row.episodeDescription:(details?.description||row.episodeDescription||"");
        if(row.episodeTitle===episode&&row.metadataVerified&&!identityChanged&&JSON.stringify(details)===JSON.stringify(row.episodeDetails)&&description===row.episodeDescription)return;
        s.put({...row,episodeTitle:episode,episodeDescription:description,episodeDetails:details,metadataVerified:true,jellyfinIdentity:identity,manualMatch:lockedMatch});
      }else if(row.kind==="movie"&&film){
        // Reject a stale provider result which would reintroduce the bad title.
        if(!locks.title&&!lockedMatch&&goldenGunIdentity(row)&&(film.toLowerCase()!=="the man with the golden gun"||(year&&year!==1974)))return;
        const nextTitle=locks.title?row.title:film,nextYear=locks.year?row.year:(year||row.year);
        let details=movieDetails&&typeof movieDetails==="object"?mergeLockedDetails(row.movieDetails,movieDetails,locks):row.movieDetails;
        const provider=typeof movieProvider==="string"?movieProvider:row.movieProvider;
        if(row.title===nextTitle&&row.movieMetadataVerified&&row.year===nextYear&&
           JSON.stringify(row.movieDetails)===JSON.stringify(details)&&row.movieProvider===provider&&!identityChanged)return;
        s.put({...row,title:nextTitle,year:nextYear,movieMetadataVerified:true,movieDetails:details,movieProvider:provider,jellyfinIdentity:identity,manualMatch:lockedMatch});
      }else return;
      changedRow=true;
    };
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error||new Error("Episode metadata save failed"));
  });
  if(changedRow)changed({metadata:true,id});
  return changedRow;
}
// Manual values are local catalog overrides, not media-file or server writes.
// Explicit classification applies only to this catalog identity, never the source file.
async function applyVerifiedClassification(snapshot,match){
 if(!snapshot?.id||!match)return false;
 const db=await open();let saved=false;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),s=tx.objectStore("entries"),req=s.get(snapshot.id);
  req.onsuccess=()=>{
   const row=req.result;
   if(!row||row.source!=="native"||row.manualClassification||row.manualMatch||row.manualFields||row.userHidden||row.scopeExcluded||row.resetArchived||row.missing||row.nativePath!==snapshot.nativePath||row.size!==snapshot.size||row.modified!==snapshot.modified)return;
   if(match.ambiguous){if(!row.classificationReview){s.put({...row,classificationReview:true});saved=true;}return;}
   if(!["movie","tv"].includes(match.kind)||!["Cinemeta","TVmaze","TMDb","Jellyfin"].includes(match.provider)||!match.title)return;
   if(match.kind==="tv"&&(!match.series||!Number.isInteger(match.season)||match.season<0||!Number.isInteger(match.episode)||match.episode<1))return;
   const {provider,...info}=match;
   const changedKind=row.kind!==info.kind;
   const changedEpisode=info.kind==="tv"&&(row.season!==info.season||row.episode!==info.episode||row.series!==info.series);
   s.put({...row,...info,verifiedClassification:info,classificationProvider:provider,classificationReview:false,
    ...((changedKind||changedEpisode)?{jellyfinIdentity:null,manualMatch:null,movieMetadataVerified:false,movieDetails:null,movieProvider:null,metadataVerified:false,episodeDetails:null,episodeDescription:null}:{})});
   saved=true;
  };
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Classification update failed"));
 });
 if(saved)changed({entries:true,id:snapshot.id});return saved;
}
async function reclassifyNative(id,fields){
 const kind=fields?.kind, title=String(fields?.title||"").trim().slice(0,180);
 if(!["movie","tv"].includes(kind)||!title)return false;
 const year=fields.year==null||String(fields.year).trim()===""?null:Number(fields.year);
 if(year!==null&&(!Number.isInteger(year)||year<1800||year>2100))return false;
 const season=Number(fields.season),episode=Number(fields.episode);
 if(kind==="tv"&&(String(fields.season??"").trim()===""||String(fields.episode??"").trim()===""||!Number.isInteger(season)||season<0||season>99||!Number.isInteger(episode)||episode<1||episode>999))return false;
 const info=kind==="movie"?{kind,title,year,series:null,season:null,episode:null,episodeTitle:""}:
  {kind,title,year,series:title,season,episode,episodeTitle:String(fields.episodeTitle||"").trim().slice(0,180)};
 const db=await open();let saved=false;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),s=tx.objectStore("entries"),req=s.get(id);
  req.onsuccess=()=>{const row=req.result;if(!row||row.source!=="native"||row.userHidden||row.scopeExcluded||row.resetArchived||row.kind===kind)return;
   s.put({...row,...info,manualClassification:info,verifiedClassification:null,classificationReview:false,manualMatch:null,manualFields:null,localizations:null,jellyfinIdentity:null,
    movieMetadataVerified:false,movieDetails:null,movieProvider:null,metadataVerified:false,episodeDetails:null,episodeDescription:null});
   saved=true;};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Classification save failed"));
 });
 if(saved)changed({entries:true,metadata:true,id});return saved;
}

async function editLocalMetadata(id,fields,unlock=false){
  const db=await open();let saved=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("entries","readwrite"),s=tx.objectStore("entries"),req=s.get(id);
    req.onsuccess=()=>{
      const row=req.result;if(!row||row.userHidden)return;
      if(unlock){s.put({...row,manualFields:null});saved=true;return;}
      const title=typeof fields.title==="string"?fields.title.trim().slice(0,180):"";
      if(!title)return;
      const description=String(fields.description||"").slice(0,6000),year=Number(fields.year)||null;
      if(row.kind==="movie"&&year&&(!Number.isInteger(year)||year<1800||year>2100))return;
      const detailPatch=cleanEditableDetails({...fields.details,description});
      const localizations=fields.localizations===undefined?row.localizations:normalizeLocalizations(fields.localizations);
      const locks=normalizeMetadataLocks(fields.locks??{title:true,year:row.kind==="movie",description:true},["title",...(row.kind==="movie"?["year"]:[]),...editableDetailKeys]);
      if(row.kind==="movie")s.put({...row,title,year,movieDetails:{...row.movieDetails,...detailPatch},movieMetadataVerified:true,manualFields:locks,localizations});
      else if(row.kind==="tv")s.put({...row,episodeTitle:title,episodeDescription:description,episodeDetails:{...row.episodeDetails,...detailPatch},metadataVerified:true,manualFields:locks,localizations});
      else return;
      saved=true;
    };
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Metadata edit failed"));
  });
  if(saved)changed({metadata:true,id});return saved;
}

// Hierarchy records are kept apart from episode/history records. Use the
// existing cache store and distinct keys, avoiding a database migration.
async function hierarchyMetadata(key){return get("art","meta:"+key);}
async function hierarchyMetadataBatch(keys){if(!keys.length)return [];const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction("art","readonly"),a=tx.objectStore("art"),records=new Array(keys.length);for(let i=0;i<keys.length;i++){const req=a.get("meta:"+keys[i]);req.onsuccess=()=>{records[i]=req.result;};}tx.oncomplete=()=>resolve(records);tx.onabort=()=>reject(tx.error||Error("Hierarchy metadata read failed"));});}
async function saveHierarchyMetadata(key,record,manual=false,unlock=false){
  if(typeof key!=="string"||!/^tv-(series|season):/.test(key)||key.length>1024)return false;
  const db=await open();let saved=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("art","readwrite"),s=tx.objectStore("art"),id="meta:"+key,req=s.get(id);
    req.onsuccess=()=>{
      const old=req.result;
      if(unlock){if(old){s.put({...old,manual:false,manualFields:null});saved=true;}return;}
      if(!record||typeof record.title!=="string"||!record.title.trim())return;
      let locks=old?.manualFields??(old?.manual?{title:true,year:true,description:true}:null);
      let next={...record,localizations:old?.record?.localizations||{}};
      if(manual){
       locks=normalizeMetadataLocks(typeof manual==="object"?manual:{title:true,year:true,description:true},["title","year",...editableDetailKeys]);
       next={...record,localizations:record.localizations===undefined?old?.record?.localizations||{}:normalizeLocalizations(record.localizations),details:{...old?.record?.details,...record.details,...cleanEditableDetails(record.details)}};
      }else if(old?.record&&locks){
       next={...next,title:locks.title?old.record.title:record.title,year:locks.year?old.record.year:record.year,details:mergeLockedDetails(old.record.details,record.details,locks)};
      }
      s.put({id,record:next,manual:false,manualFields:locks,updatedAt:Date.now()});saved=true;
    };
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Hierarchy metadata save failed"));
  });
  if(saved)changed({hierarchy:true,key});return saved;
}

// Independent bounded person cache in the existing art store. Never evict
// movie artwork or manual metadata, and avoid catalog change broadcasts.
const personPrefix="person-cache:";
const personCacheId=(id,kind)=>/^[a-f0-9]{32}$/i.test(id)&&["profile","photo"].includes(kind)?personPrefix+kind+":"+id:null;
function personCacheEvictions(rows,maxRows=400,maxBytes=48*1024*1024){
 let bytes=0;
 const ordered=[...rows].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 return ordered.filter((row,i)=>{bytes+=Math.max(0,Number(row.bytes)||0);return i>=maxRows||bytes>maxBytes;}).map(row=>row.id);
}
async function personCache(id,kind){
 const key=personCacheId(id,kind);return key?get("art",key):null;
}
async function savePersonCache(id,kind,name,value){
 const key=personCacheId(id,kind);
 if(!key||typeof name!=="string"||!name.trim())return false;
 let row={id:key,name:name.trim().slice(0,180),updatedAt:Date.now()};
 if(kind==="photo"){
  if(!(value instanceof Blob)||value.size>MAX_IMAGE_BYTES||!/^image\/(jpeg|png|webp)$/.test(value.type))return false;
  row={...row,blob:value,bytes:value.size};
 }else{
  if(!value||typeof value!=="object")return false;
  const serialized=JSON.stringify(value);if(serialized.length>200000)return false;
  row={...row,record:JSON.parse(serialized),bytes:serialized.length*2};
 }
 const db=await open();
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("art","readwrite"),a=tx.objectStore("art"),req=a.openCursor(IDBKeyRange.bound(personPrefix,personPrefix+"\uffff")),rows=[row];
  req.onsuccess=()=>{const cur=req.result;if(cur){if(cur.key!==key)rows.push({id:cur.key,bytes:cur.value.bytes,updatedAt:cur.value.updatedAt});cur.continue();return;}
   a.put(row);for(const id of personCacheEvictions(rows))a.delete(id);
  };
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Person cache write failed"));
 });
 return true;
}
// Store scan attempt times on the existing record, without rewriting any
// playback or manually edited fields. Stale fingerprints cannot mark a new file.
// One persistent manifest and a tiny cursor per operation; no schema change.
const scanJournalKeys=new Set(["movie","tv","all","refresh","full-refresh","automatic"]);
const scanJournalKey=key=>{if(!scanJournalKeys.has(key))throw Error("Invalid scan journal key");return "dk-scan-journal:v1:"+key;};
async function loadScanJournal(key){
 const id=scanJournalKey(key),[manifest,progress]=await readKeys("art",[id,id+":cursor"]);
 if(!manifest||!Array.isArray(manifest.tasks)||typeof manifest.token!=="string")return null;
 return {...manifest,cursor:progress?.token===manifest.token?Math.max(0,Math.min(manifest.tasks.length,Math.trunc(progress.cursor)||0)):0};
}
async function hasScanJournal(key){return !!await operation("art","readonly",table=>table.getKey(scanJournalKey(key)));}
async function beginScanJournal(key,tasks){
 const id=scanJournalKey(key),token=Date.now()+"-"+Math.random().toString(36).slice(2);
 const manifest={id,token,started:Date.now(),tasks};
 await putBatch("art",[manifest,{id:id+":cursor",token,cursor:0}]);return {...manifest,cursor:0};
}
async function advanceScanJournal(key,token,cursor,finished=false){
 const id=scanJournalKey(key),db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("art","readwrite"),table=tx.objectStore("art"),req=table.get(id+":cursor");
  req.onsuccess=()=>{const job=req.result;if(job?.token!==token)return;if(finished){table.delete(id);table.delete(id+":cursor");}else table.put({id:id+":cursor",token,cursor:Math.max(job.cursor||0,cursor)});};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Scan checkpoint failed"));
 });
}

async function recordDuplicateEvidence(snapshot,evidence){
 if(!snapshot?.id||!evidence||!["sample","full","quality"].includes(evidence.stage))return false;
 const q=evidence.quality;
 if(evidence.stage==="quality"){if(!q||!Number.isFinite(q.duration)||q.duration<=0||!Number.isInteger(q.width)||!Number.isInteger(q.height)||q.width<1||q.height<1||q.width>32768||q.height>32768||typeof q.edition!=="string"||q.edition.length>500)return false;}
 else if(!/^[a-f0-9]{64}$/.test(evidence.hash))return false;
 const db=await open();let saved=false;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),table=tx.objectStore("entries"),req=table.get(snapshot.id);
  req.onsuccess=()=>{const r=req.result;if(!r||r.missing||r.unavailable||excludedDiscovery(r)||r.nativePath!==snapshot.nativePath||r.size!==snapshot.size||r.modified!==snapshot.modified||r.fileNode!==snapshot.fileNode||r.volumeIdentity!==snapshot.volumeIdentity)return;
   const stamp=JSON.stringify([r.nativePath,r.size,r.modified,r.fileNode||null,r.volumeIdentity||null]),old=r.duplicateEvidence?.stamp===stamp?r.duplicateEvidence:{stamp};
   table.put({...r,duplicateEvidence:{...old,[evidence.stage]:evidence.stage==="quality"?q:evidence.hash}});saved=true;};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Duplicate evidence save failed"));
 });return saved;
}
const duplicateHistoryTime=r=>Math.max(0,...["lastPlayed","watchedChangedAt","watchResetAt","sequenceStartedAt","continueSelectedAt"].map(k=>Number(r[k])||0));
async function inheritDuplicateHistory(target,source){
 if(!target?.id||!source?.id||target.id===source.id)return null;
 const db=await open();let result=null;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),table=tx.objectStore("entries"),a=table.get(target.id),b=table.get(source.id);
  b.onsuccess=()=>{
   const raw=a.result,to=historyView(raw),from=historyView(b.result);
   const same=(r,s)=>r&&!r.missing&&!r.unavailable&&!excludedDiscovery(r)&&r.nativePath===s.nativePath&&r.size===s.size&&r.modified===s.modified&&r.fileNode===s.fileNode&&r.volumeIdentity===s.volumeIdentity&&JSON.stringify(r.duplicateEvidence)===JSON.stringify(s.duplicateEvidence)&&r.kind===s.kind&&r.series===s.series&&r.title===s.title&&r.year===s.year&&r.season===s.season&&r.episode===s.episode;
   if(!same(to,target)||!same(from,source))return;
   result=to;
   if(duplicateHistoryTime(from)<=duplicateHistoryTime(to))return;
   const patch={...to};for(const k of ["position","lastPlayed","completed","watchedSeconds","sequenceStartedAt","continueSelectedAt","watchResetAt","watchedChangedAt","continueHidden"])patch[k]=from[k];
   const duration=Number(to.duplicateEvidence?.quality?.duration)||Number(to.duration)||Number(from.duration)||0;
   patch.duration=duration;patch.position=Math.max(0,Math.min(Number(from.position)||0,duration||Infinity));if(patch.completed)patch.position=0;
   table.put(historyWrite(raw,patch));result=patch;
  };
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Duplicate history handoff failed"));
 });return result;
}
async function recordScanAttempt(snapshot,field,at){
 if(!["categoryScanAt","metadataScanAt","seriesMetadataScanAt"].includes(field)||!Number.isFinite(at)||!snapshot?.id)return false;
 const db=await open();let saved=false;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction("entries","readwrite"),table=tx.objectStore("entries"),req=table.get(snapshot.id);
  req.onsuccess=()=>{const r=req.result;if(!r||r.userHidden||r.missing||r.nativePath!==snapshot.nativePath||r.size!==snapshot.size||r.modified!==snapshot.modified)return;table.put({...r,[field]:at,...(field==="categoryScanAt"?{categoryPending:false}:{})});saved=true;};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Scan timestamp save failed"));
 });
 return saved;
}
async function artworkPresenceBatch(ids){
 if(!Array.isArray(ids)||!ids.length)return [];
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("art","readonly"),table=tx.objectStore("art"),rows=new Array(ids.length);
  for(let i=0;i<ids.length;i++){const req=table.getKey(ids[i]);req.onsuccess=()=>{rows[i]=req.result!==undefined;};}
  tx.oncomplete=()=>resolve(rows);tx.onabort=()=>reject(tx.error||Error("Artwork presence read failed"));
 });
}

async function artwork(id){return get("art",id);}
// Read only the requested nearby posters in one readonly transaction.
// Never load the complete artwork store into memory.
async function artworkBatch(ids){
 if(!Array.isArray(ids)||!ids.length)return [];
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("art","readonly"),table=tx.objectStore("art"),rows=new Array(ids.length);
  for(let i=0;i<ids.length;i++){const req=table.get(ids[i]);req.onsuccess=()=>{rows[i]=req.result?.blob||null;};}
  tx.oncomplete=()=>resolve(rows);tx.onabort=()=>reject(tx.error||Error("Artwork batch read failed"));
 });
}
async function removeArtwork(id){await erase("art",id);changed({artwork:true,id});}
async function saveArtwork(id,blob,credit="",manual=false){
  if(!(blob instanceof Blob)||blob.size<=0||blob.size>MAX_IMAGE_BYTES||
     !/^image\/(jpeg|png|webp)$/i.test(blob.type))return false;
  if(/^native:[a-f0-9]{64}$/.test(id)){
    const db=await open();let saved=false;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(["entries","art"],"readwrite"),request=tx.objectStore("entries").get(id),a=tx.objectStore("art");
      request.onsuccess=()=>{if(request.result&&!request.result.userHidden){const prior=a.get(id);prior.onsuccess=()=>{if(prior.result?.manual&&!manual)return;a.put({id,blob,credit,manual:!!manual,updatedAt:Date.now()});saved=true;};}};
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Artwork save failed"));
    });
    if(!saved)return false;
  }else{
    const db=await open();let saved=false;
    await new Promise((resolve,reject)=>{const tx=db.transaction("art","readwrite"),a=tx.objectStore("art"),prior=a.get(id);prior.onsuccess=()=>{if(prior.result?.manual&&!manual)return;a.put({id,blob,credit,manual:!!manual,updatedAt:Date.now()});saved=true;};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("Artwork save failed"));});
    if(!saved)return false;
  }
  changed({artwork:true,id});
  return true;
}
return Object.freeze({workerProbe,forwardWorkerChange,prepareNativeCatalogue,excludedDiscovery,knownFeatureSpecial,repairCachedFeature,repairKnownEpisode,
  folders,addFolder,removeFolder,entries,item,profileEntries,profileItem,profileRow:historyView,classify,scanFolder,scanAll,
  ingestNative,applyNativeScope,resetNativeLibrary,classifyAssigned,reconcileNative,relocationMatches,relocateNative,setUnavailable,emptyTrash,removeEntry,hideEntry,
  checkReadPermission,openFile,resolvePlaybackEntry,updateProgress,markPlaybackStarted,markContinueSelected,setWatched,setContinueHidden,updateMetadata,applyVerifiedClassification,reclassifyNative,editLocalMetadata,hierarchyMetadata,hierarchyMetadataBatch,saveHierarchyMetadata,personCache,savePersonCache,recordScanAttempt,recordDuplicateEvidence,inheritDuplicateHistory,loadScanJournal,hasScanJournal,beginScanJournal,advanceScanJournal,artwork,artworkBatch,artworkPresenceBatch,saveArtwork,removeArtwork,onChange,
  MAX_FILES,MAX_VISITS
});
});
