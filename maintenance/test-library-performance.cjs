"use strict";
// Run from any directory: node maintenance/test-library-performance.cjs
// Temporary synthetic files only; no access to the owner's media or database.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const root=path.resolve(__dirname,"..");
async function runSourceChecks(home,indexer){
 let checks=0;
 const check=(condition,label)=>{if(!condition)throw Error(label);checks++;};
 const extract=(src,start,end)=>{const a=src.indexOf(start),b=src.indexOf(end,a+start.length);if(a<0||b<0)throw Error("Missing production helper: "+start);return src.slice(a,b);};
 const compile=(src,start,end,name)=>new Function(extract(src,start,end)+";return "+name)();
 const range=compile(home,"function virtualRowWindow(","function discardVirtualCard","virtualRowWindow");
 const look=compile(home,"function posterLookahead(","function createRecentMisses","posterLookahead");
 for(const n of [0,1,100,35000,100000])for(const cols of [1,4,8])for(const offset of [0,1500,500000,1e9]){
  const w=range(n,cols,400,offset,900);
  check(w.start>=0&&w.end<=n&&(n===0?w.end===0:w.end>w.start)&&w.end-w.start<=cols*15,"Virtual range");
  for(const d of [-1,1]){const ids=look(n,w.start,w.end,cols,d);check(ids.length<=48&&ids.every(i=>i>=0&&i<n&&(i<w.start||i>=w.end))&&new Set(ids).size===ids.length,"Prefetch range");}
 }
 const filter=compile(home,"async function cooperativeFilter(","function matchesCinema","cooperativeFilter");
 const rows=Array.from({length:100000},(_,i)=>({id:i,series:i%500}));
 const result=await filter(rows,r=>r.series===123,()=>true,async()=>{});
 check(result.length===200&&result.every(r=>r.series===123),"100,000-record search");
 let batches=0;
 check(await filter(rows,()=>true,()=>batches<2,async()=>{batches++;})===null,"Obsolete search cancelled");
 const same=compile(indexer,"function sameVerifiedFile(","async function discover","sameVerifiedFile");
 const file={id:"native:a",nativePath:"/media/a.mkv",root:"/media",size:1,modified:2,fileNode:"1:2",volumeIdentity:"disk"};
 check(same(file,{...file}),"Fingerprint reuse");
 for(const k of Object.keys(file))check(!same({...file,[k]:"changed"},file),"Fingerprint "+k);
 const due=new Function("const SCAN_RETRY_MS=86400000,SCAN_STALE_MS=30*SCAN_RETRY_MS;"+extract(home,"function scanMetadataDue(","async function planScanMetadata")+";return scanMetadataDue")();
 check(!due({complete:true,now:1}),"Existing complete metadata");
 check(due({complete:false,now:1}),"Missing metadata");
 check(!due({complete:false,at:1,now:2}),"Retry interval");
 check(due({complete:false,at:1,now:86400001}),"Retry due");
 check(due({complete:true,at:1,now:2,changed:true}),"Changed media");
 const pool=compile(home,"function createPosterUrlPool(","const posterUrls=","createPosterUrlPool");
 let created=0,revoked=0;const p=pool(()=>String(++created),()=>revoked++),blob={},a={isConnected:true},b={isConnected:true};
 p.pin(blob);check(p.attach(a,blob)===p.attach(b,blob)&&created===1,"Shared poster URL");p.unpin(blob);check(revoked===0,"Visible poster retained");p.release(a);p.release(b);check(revoked===1,"Poster released");
 const scheduler=compile(home,"function canAutoScan(","function setAutoScan","canAutoScan");
 const base={enabled:true,visible:true,busy:false,sources:4,now:100,next:100};
 check(scheduler(base),"Automatic due");for(const patch of [{enabled:false},{visible:false},{busy:true},{sources:0},{next:101}])check(!scheduler({...base,...patch}),"Automatic gate");
 const prefs=compile(home,"function automaticScanPreference(","let autoScanEnabled","automaticScanPreference");
 check(prefs(null)&&prefs("1")&&!prefs("0"),"Automatic default and explicit opt-out");
 const connected=compile(home,"function anyConnectedSource(","function newlyConnectedSource","anyConnectedSource");
 check(connected([{id:"a"},{id:"b"}],new Map([["a",false],["b",true]]))&&!connected([{id:"a"}],new Map([["a",false]])),"Connected drive independent of offline drive");
 const reconnected=compile(home,"function newlyConnectedSource(","function requestAutomaticScan","newlyConnectedSource");
 check(reconnected(new Map([["a",false]]),new Map([["a",true]]))&&!reconnected(new Map([["a",true]]),new Map([["a",true]])),"Drive reconnection triggers");
 check(!due({complete:true,at:1,now:99999999999,missingOnly:true})&&due({complete:false,now:1,missingOnly:true}),"Automatic missing-only metadata");
 const timers=[];const make=new Function("setTimeout","clearTimeout",extract(home,"function createScanPreview(","const AUTO_SCAN_KEY")+";return createScanPreview")((fn)=>{timers.push(fn);return timers.length;},()=>{});
 let release,started;const entering=new Promise(r=>{started=r});let writes=0;const queue=make({save:async batch=>{writes++;check(batch.preview&&!batch.complete,"Preview additive");if(writes===1){started();await new Promise(r=>{release=r;});}return {added:batch.items.length};},publish:async()=>{},scopeRoots:["/media"],batchSize:2});
 queue.add([{id:"a"},{id:"b"}]);timers.shift()();await entering;queue.add([{id:"a"},{id:"c"}]);const finishing=queue.finish();release();const end=await finishing;
 check(end.added===3&&end.committed.size===3&&writes===2,"In-flight preview deduplication");
 const journalSource=extract(home,"function journalTask(","// Serialize preview writes.");
 let job=null,attempted=[],paused=false;const items=[1,2,3].map(i=>({id:String(i),size:i,modified:1,nativePath:"/media/"+i,kind:"movie"}));
 const db={loadScanJournal:async()=>job,beginScanJournal:async(key,tasks)=>job={token:"t",tasks,cursor:0},advanceScanJournal:async(key,t,c,finished)=>{if(finished)job=null;else job.cursor=c;},item:async id=>items.find(i=>i.id===id),excludedDiscovery:()=>false,recordScanAttempt:async r=>attempted.push(r.id)};
 const run=new Function("store","navigator","activeArtwork","connectedLibraryItem","verifyMediaCategory","findArtwork","artId","uiYield",journalSource+";return runMetadataJournal")(db,{onLine:true},new Map(),()=>true,async r=>r,async()=>{},r=>r.id,async()=>{});
 const tasks=items.map(row=>({row,id:row.id,field:"metadataScanAt"}));
 let state=await run("movie",tasks,()=>paused,d=>{if(d===1)paused=true;});
 check(state.paused&&job.cursor===1,"Persistent pause");
 state=await run("movie",[],()=>false,()=>{});
 check(!state.paused&&job===null&&attempted.join()==="1,2,3","Resume without replay");
 return checks;
}
async function runFilesystemChecks(indexer,fs,path,os){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"dk-kinehall-scan-test-"));
 let checks=0,probes=0;
 const check=(v,label)=>{if(!v)throw Error(label);checks++;};
 const probe=async()=>{probes++;return true;};
 const scan=opts=>indexer.discover({testRoots:[root],probe,...opts});
 async function write(name,size){const handle=await fs.open(path.join(root,name),"w");try{await handle.truncate(size);}finally{await handle.close();}}
 try{
  await write("First.mkv",2*1024*1024);await write("Second.mkv",2*1024*1024);
  const initial=await scan({full:true});check(initial.complete&&initial.items.length===2&&probes===2,"Initial scan");
  const known=initial.items;
  probes=0;const unchanged=await scan({known});check(unchanged.complete&&unchanged.reused===2&&probes===0,"Unchanged skip");
  await write("Second.mkv",3*1024*1024);await write("Third.mkv",2*1024*1024);
  probes=0;let preview=[];const changed=await scan({known,onProgress:p=>preview.push(...p.preview)});
  check(changed.complete&&changed.items.length===3&&changed.reused===1&&probes===2,"New and changed files");
  check(preview.length===2&&new Set(preview.map(f=>f.id)).size===2,"Live preview");
  await fs.unlink(path.join(root,"First.mkv"));const deleted=await scan({known:changed.items});check(deleted.complete&&deleted.items.length===2,"Removed file absent");
  probes=0;const full=await scan({known:deleted.items,full:true});check(full.complete&&full.reused===0&&probes===2,"Full scan bypass");
  const controller=new AbortController();controller.abort();const cancelled=await scan({signal:controller.signal});check(cancelled.cancelled&&!cancelled.complete,"Cancelled scan incomplete");
 }finally{await fs.rm(root,{recursive:true,force:true});}
 return checks;
}
(async()=>{
 const home=fs.readFileSync(path.join(root,"docs/library-home.js"),"utf8"),source=fs.readFileSync(path.join(root,"desktop/library-indexer.cjs"),"utf8");
 for(const name of ["docs/library-home.js","docs/library-store.js","desktop/library-indexer.cjs","desktop/library-host.cjs","desktop/library-preload.cjs"])new Function(fs.readFileSync(path.join(root,name),"utf8"));
 const checks=await runSourceChecks(home,source);
 console.log("Source regression checks passed:",checks);
 const actual=await runFilesystemChecks(require(path.join(root,"desktop/library-indexer.cjs")),fs.promises,path,os);
 console.log("Native filesystem regression checks passed:",actual);
})().catch(error=>{console.error(error);process.exitCode=1;});
