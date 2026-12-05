"use strict";
/* One native window, persistent Library and Player views. */
const {ipcMain,WebContentsView,app,dialog,shell,desktopCapturer,globalShortcut,nativeImage}=require("electron");
const native=require("./library-indexer.cjs");
const path=require("node:path");
const fs=require("node:fs");
const {fileURLToPath,pathToFileURL}=require("node:url");
const {randomBytes}=require("node:crypto");
const VERSION="1.260.0";

// Disc Studio uses the installed BSD-licensed libarchive frontend, never a shell.
// Native pickers exclusively authorize paths; no arbitrary renderer paths.
let isoJob=null;
const isoTool="/usr/bin/bsdtar";
function isoCancel(){if(!isoJob)return false;isoJob.controller.abort();return true;}
function isoStatus(){return {available:executableExists(isoTool),busy:!!isoJob,phase:isoJob?.phase||"Ready"};}
function isoAssert(job){if(job.controller.signal.aborted)throw Error("ISO operation cancelled");}
async function isoHeader(file){
 const st=await fs.promises.stat(file);if(!st.isFile()||st.size<18*2048)throw Error("Not a supported ISO9660 image");
 const fd=await fs.promises.open(file,"r");let pvd=null;
 try{const sector=Buffer.alloc(2048);for(let i=16;i<80;i++){const r=await fd.read(sector,0,2048,i*2048);if(r.bytesRead!==2048||sector.toString("ascii",1,6)!=="CD001"||sector[6]!==1)break;
 if(sector[0]===1){const blocks=sector.readUInt32LE(80),blockSize=sector.readUInt16LE(128);if(blocks!==sector.readUInt32BE(84)||blockSize!==sector.readUInt16BE(130)||blockSize!==2048||blocks<18||blocks*blockSize>st.size)throw Error("ISO volume is truncated or invalid");pvd={volume:sector.toString("ascii",40,72).trim(),bytes:st.size,volumeBytes:blocks*blockSize};}
 if(sector[0]===255)break;}}finally{await fd.close();}
 if(!pvd)throw Error("ISO9660 primary volume descriptor not found (UDF-only images are not supported)");return pvd;
}
function isoRun(job,args,{discard=false}={}){
 isoAssert(job);
 return new Promise((resolve,reject)=>{
  const {spawn}=require("node:child_process"),child=spawn(isoTool,args,{shell:false,stdio:["ignore",discard?"ignore":"pipe","pipe"],signal:job.controller.signal});
  let out=[],size=0,err="",settled=false;
  const finish=(e,value)=>{if(settled)return;settled=true;clearTimeout(timer);e?reject(e):resolve(value);};
  const timer=setTimeout(()=>{child.kill("SIGKILL");finish(Error("ISO operation timed out"));},2*60*60*1000);timer.unref?.();
  child.stdout?.on("data",b=>{size+=b.length;if(size>16*1024*1024){child.kill("SIGKILL");finish(Error("ISO listing exceeds safe display limit"));}else out.push(b);});
  child.stderr.on("data",b=>{if(err.length<8192)err+=b.toString().slice(0,8192-err.length);});
  child.on("error",e=>finish(e));child.on("close",code=>finish(code===0&&!job.controller.signal.aborted?null:Error(job.controller.signal.aborted?"ISO operation cancelled":err.trim().slice(0,300)||"ISO tool failed"),Buffer.concat(out).toString("utf8")));
 });
}
async function isoTree(root,job){
 let entries=0,bytes=0;const stack=[root];
 while(stack.length){isoAssert(job);const dir=stack.pop(),handle=await fs.promises.opendir(dir);
  for await(const entry of handle){isoAssert(job);if(++entries>200000)throw Error("Image exceeds 200,000 entry safety limit");const target=path.join(dir,entry.name),st=await fs.promises.lstat(target);if(st.isSymbolicLink()||!st.isFile()&&!st.isDirectory())throw Error("Symbolic links and special files are not supported in this data image");if(st.isDirectory())stack.push(target);else bytes+=st.size;}
 }
 return {entries,bytes};
}
async function isoListing(file,job){
 const header=await isoHeader(file);const listing=await isoRun(job,["-tvf",file]);
 // Permit ordinary files/directories only. No symlinks, devices or hardlinks.
 const lines=listing.split("\n").filter(Boolean);if(lines.some(x=>!/^[-d]/.test(x)||/ link to /.test(x)))throw Error("Image contains unsupported link or special entries");
 return {...header,entries:lines.length,listing:lines.slice(0,1500).join("\n"),listingTruncated:lines.length>1500};
}
async function isoDigest(file,job){
 const hash=require("node:crypto").createHash("sha256"),stream=fs.createReadStream(file,{highWaterMark:1024*1024,signal:job.controller.signal});
 for await(const chunk of stream){isoAssert(job);hash.update(chunk);}return hash.digest("hex");
}
async function isoAction(event,action,options){
 if(!["create","inspect","extract","verify"].includes(action))throw Error("Unknown ISO operation");
 if(isoJob)throw Error("Another ISO operation is running");
 if(!executableExists(isoTool))throw Error("ISO engine unavailable: install Ubuntu libarchive-tools");
 const expected=String(options?.expected||"").trim().toLowerCase();if(expected&&!/^[a-f0-9]{64}$/.test(expected))throw Error("Expected checksum must be 64 hexadecimal characters");
 const label=String(options?.label||"DK_KINEHALL").trim().toUpperCase().replace(/[^A-Z0-9_]/g,"_").slice(0,32)||"DK_KINEHALL";
 const job={owner:event.sender.id,controller:new AbortController(),phase:"Choosing files"};isoJob=job;let staging=null;
 try{
  if(action==="create"){
   const pick=await dialog.showOpenDialog(home,{title:"Choose source folder for ISO",properties:["openDirectory"]});if(pick.canceled)return {cancelled:true};
   const source=await fs.promises.realpath(pick.filePaths[0]);const choice=await dialog.showSaveDialog(home,{title:"Save new ISO image",defaultPath:path.join(app.getPath("documents"),path.basename(source)+".iso"),filters:[{name:"ISO disc image",extensions:["iso"]}]});if(choice.canceled)return {cancelled:true};
   isoAssert(job);const dest=path.resolve(choice.filePath);if(!/\.iso$/i.test(dest))throw Error("Choose an .iso filename");const parent=await fs.promises.realpath(path.dirname(dest)),output=path.join(parent,path.basename(dest));if(inSource(source,output))throw Error("Save the ISO outside the source folder");
   try{await fs.promises.lstat(output);throw Error("Choose a new filename; existing images are never overwritten");}catch(e){if(e.code!=="ENOENT")throw e;}
   job.phase="Checking source files";const sourceInfo=await isoTree(source,job);if(!sourceInfo.entries)throw Error("Choose a nonempty source folder");
   staging=await fs.promises.mkdtemp(path.join(parent,".dk-iso-"));const image=path.join(staging,"image.iso");job.phase="Building ISO";
   await isoRun(job,["-c","--format","iso9660","--options","iso9660:volume-id="+label+",iso9660:iso-level=3","-f",image,"-C",source,"."]);
   job.phase="Checking image";const info=await isoListing(image,job);const sha256=await isoDigest(image,job);isoAssert(job);await fs.promises.link(image,output);return {...info,sha256,path:output,sourceEntries:sourceInfo.entries};
  }
  const selected=await dialog.showOpenDialog(home,{title:"Choose an ISO image",properties:["openFile"],filters:[{name:"ISO disc image",extensions:["iso"]}]});if(selected.canceled)return {cancelled:true};isoAssert(job);
  const file=await fs.promises.realpath(selected.filePaths[0]);job.phase="Reading image directory";const info=await isoListing(file,job);
  if(action==="extract"){
   const pick=await dialog.showOpenDialog(home,{title:"Choose parent folder for extracted files",properties:["openDirectory"]});if(pick.canceled)return {cancelled:true};isoAssert(job);
   const parent=await fs.promises.realpath(pick.filePaths[0]);const prefix=path.basename(file,".iso").replace(/[^a-zA-Z0-9_. -]/g,"_").slice(0,100)||"image";
   staging=await fs.promises.mkdtemp(path.join(parent,prefix+"-extracted-"));job.phase="Extracting image";
   await isoRun(job,["-xf",file,"-C",staging,"--no-same-owner","--no-same-permissions","--no-acls","--no-xattrs","--no-fflags"],{discard:true});
   const files=await isoTree(staging,job);isoAssert(job);const result={...info,path:staging,extractedEntries:files.entries,extractedBytes:files.bytes};staging=null;return result;
  }
  if(action==="verify"){job.phase="Reading image payload";await isoRun(job,["-xOf",file],{discard:true});job.phase="Calculating SHA-256";const sha256=await isoDigest(file,job);return {...info,path:file,sha256,verified:true,checksumMatch:expected?sha256===expected:null};}
  return {...info,path:file};
 }finally{if(staging)await fs.promises.rm(staging,{recursive:true,force:true}).catch(()=>{});if(isoJob===job)isoJob=null;}
}

let nativeScanWorkerState="not-started";
// Native folder chooser is the only discovery configuration. Empty means
// no scanning, never a fallback to home or attached drives.
const sourceFile=()=>path.join(app.getPath("userData"),"library-sources-v1.json");
let librarySources=null;
function getLibrarySources(){
 if(librarySources)return librarySources;
 let rows=[];try{rows=JSON.parse(fs.readFileSync(sourceFile(),"utf8"));}catch(_){}
 librarySources=Array.isArray(rows)?rows.filter(r=>r&&["movie","tv"].includes(r.kind)&&typeof r.path==="string"&&path.isAbsolute(r.path)&&r.path!==path.parse(r.path).root&&r.path.length<=4096&&/^[a-f0-9]{32}$/.test(r.id||"")).slice(0,128):[];
 native.setSelectedRoots(librarySources.map(r=>r.path));return librarySources;
}
function inSource(root,target){
 const rel=path.relative(root,target);return rel===""||(!path.isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+path.sep));
}
// Mount topology uses the same identity format as library-indexer.cjs.
// A surviving mount-point directory is not proof that its disk is present.
function libraryMountTopology(text){
 const decode=value=>value.replace(/\\([0-7]{3})/g,(_m,v)=>String.fromCharCode(parseInt(v,8)));
 return String(text||"").trim().split("\n").map(line=>{
  const fields=line.split(" "),separator=fields.indexOf("-");
  if(separator<6||!fields[4]||!fields[2])return null;
  return {point:decode(fields[4]),identity:[fields[2],decode(fields[3]||""),decode(fields[separator+2]||"")].join("|")};
 }).filter(m=>m?.point.startsWith("/")).sort((a,b)=>b.point.length-a.point.length);
}
function currentLibraryMounts(){try{return libraryMountTopology(fs.readFileSync("/proc/self/mountinfo","utf8"));}catch(_){return [];}}
function sourceMountRows(source,mounts){
 return mounts.filter(m=>inSource(m.point,source.path)||inSource(source.path,m.point));
}
// Media source connection status is transient; it never alters the catalog.
function sourceMounted(source,mounts){
 if(!Array.isArray(mounts))mounts=currentLibraryMounts();
 const target=source?.path;
 if(typeof target!=="string"||!path.isAbsolute(target))return false;
 try{
  if(!fs.statSync(target).isDirectory())return false;
  const removable=["/media","/run/media","/mnt"];
  if(!removable.some(root=>inSource(root,target)))return true;
  return mounts.some(m=>m.point!=="/"&&removable.some(root=>inSource(root,m.point))&&inSource(m.point,target));
 }catch(_){return false;}
}
function saveLibrarySources(rows){
 const dest=sourceFile(),temp=dest+".tmp";fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.writeFileSync(temp,JSON.stringify(rows),{mode:0o600});fs.renameSync(temp,dest);
 librarySources=rows;native.setSelectedRoots(rows.map(r=>r.path));refreshLibraryWatch();jfSync(false);return rows;
}

// Watch only explicitly assigned, mounted roots; recursive traversal lives off the main thread.
let libraryWatchWorker=null,libraryWatchEnabled=false,libraryWatchTimer=null,libraryWatchSignature="",libraryWatchQuiet=null,libraryWatchDeadline=null;
function notifyLibraryWatch(){
 clearTimeout(libraryWatchQuiet);clearTimeout(libraryWatchDeadline);libraryWatchQuiet=libraryWatchDeadline=null;
 if(libraryWatchEnabled&&home&&!home.isDestroyed())home.webContents.send("dk-library:media-changed");
}
function queueLibraryWatch(){
 if(!libraryWatchEnabled)return;
 clearTimeout(libraryWatchQuiet);libraryWatchQuiet=setTimeout(notifyLibraryWatch,12000);libraryWatchQuiet.unref?.();
 if(!libraryWatchDeadline){libraryWatchDeadline=setTimeout(notifyLibraryWatch,60000);libraryWatchDeadline.unref?.();}
}
function refreshLibraryWatch(){
 if(!libraryWatchEnabled)return;
 const roots=getLibrarySources().filter(sourceMounted).map(s=>s.path).sort(),signature=JSON.stringify(roots);
 if(!libraryWatchWorker){
  const {Worker}=require("node:worker_threads");
  const workerCode=`const fs=require("node:fs"),{parentPort}=require("node:worker_threads");
   const watchers=new Map();let last=0;
   function changed(){const now=Date.now();if(now-last>=1000){last=now;parentPort.postMessage("changed");}else if(!changed.timer){changed.timer=setTimeout(()=>{changed.timer=null;last=Date.now();parentPort.postMessage("changed");},1000);}}
   function close(root){try{watchers.get(root)?.close();}catch(_){}watchers.delete(root);}
   parentPort.on("message",roots=>{
    for(const root of watchers.keys())if(!roots.includes(root))close(root);
    for(const root of roots){if(watchers.has(root))continue;
     let w;try{w=fs.watch(root,{recursive:true},changed);}catch(_){try{w=fs.watch(root,changed);}catch(_){continue;}}
     watchers.set(root,w);w.on("error",()=>{close(root);parentPort.postMessage("retry");});
    }
   });`;
  try{const w=new Worker(workerCode,{eval:true});libraryWatchWorker=w;libraryWatchSignature="";w.unref();
   w.on("message",msg=>{if(libraryWatchWorker!==w)return;if(msg==="changed")queueLibraryWatch();else if(msg==="retry"){libraryWatchSignature="";queueLibraryWatch();}});
   const failed=()=>{if(libraryWatchWorker===w){libraryWatchWorker=null;libraryWatchSignature="";}};w.on("error",failed);w.on("exit",failed);
  }catch(_){return;}
 }
 if(signature!==libraryWatchSignature){libraryWatchSignature=signature;libraryWatchWorker.postMessage(roots);queueLibraryWatch();}
}
function setLibraryWatch(enabled){
 libraryWatchEnabled=enabled===true;
 if(libraryWatchEnabled){refreshLibraryWatch();if(!libraryWatchTimer){libraryWatchTimer=setInterval(refreshLibraryWatch,15000);libraryWatchTimer.unref?.();}return;}
 clearInterval(libraryWatchTimer);libraryWatchTimer=null;clearTimeout(libraryWatchQuiet);clearTimeout(libraryWatchDeadline);libraryWatchQuiet=libraryWatchDeadline=null;
 const w=libraryWatchWorker;libraryWatchWorker=null;libraryWatchSignature="";if(w)void w.terminate();
}

/* Explicit, bounded IPv4 LAN discovery and read-only network playback.
 * No background discovery, UPnP port mapping, redirects, DNS resolution,
 * credentials, filesystem writes or externally reachable HTTP listener. */
const netHTTP=require("node:http"),netHTTPS=require("node:https"),netUDP=require("node:dgram");
const networkServers=new Map(),networkGrants=new Map(),networkClients=new Set();
let networkScan=null,networkProxy=null,networkProxyOpening=null,networkBrowseBusy=0;
function privateIPv4(host){
  const parts=String(host).split(".");
  if(parts.length!==4||parts.some(p=>!/^(0|[1-9]\d{0,2})$/.test(p)||Number(p)>255))return false;
  const [a,b]=parts.map(Number);
  return a===10||a===192&&b===168||a===172&&b>=16&&b<=31||a===169&&b===254;
}
function networkURL(value,host=null){
  if(typeof value!=="string"||value.length>4096)throw Error("Invalid network URL");
  const url=new URL(value);
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.hash||
    !privateIPv4(url.hostname)||(host&&url.hostname!==host))throw Error("Only private IPv4 media addresses are supported");
  return url;
}
function networkRequest(url,options={},body=null,limit=2*1024*1024){
  return new Promise((resolve,reject)=>{
    const lib=url.protocol==="https:"?netHTTPS:netHTTP;
    const req=lib.request(url,{...options,agent:false},res=>{
      if(res.statusCode!==200){res.destroy();req.destroy();reject(Error("Network server returned an error"));return;}
      const chunks=[];let bytes=0;
      res.on("data",chunk=>{
        bytes+=chunk.length;
        if(bytes>limit){res.destroy();req.destroy();reject(Error("Network response too large"));}
        else chunks.push(chunk);
      });
      res.on("end",()=>resolve(Buffer.concat(chunks).toString("utf8")));
      res.on("error",reject);
      res.on("aborted",()=>reject(Error("Network response interrupted")));
    });
    const timer=setTimeout(()=>req.destroy(Error("Network request timed out")),8000);
    req.on("close",()=>clearTimeout(timer));req.on("error",reject);
    req.end(body||undefined);
  });
}
// Adapted from the HDHomeRun lineup workflow in DK Media Plus.
// Keep the actual channel URLs in the main process; no arbitrary renderer URLs.
let liveLineup=new Map(),liveLineupBusy=false;
// HDHomeRun discovery wire protocol: https://sources.debian.org/src/libhdhomerun/20220303-3/hdhomerun_pkt.h
// Independently implemented UDP discovery, without an external utility.
function hdhrCRC(bytes){
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
}
function hdhrDiscoveryPacket(){
  const packet=Buffer.from([0,2,0,12,1,4,0,0,0,1,2,4,255,255,255,255,0,0,0,0]);
  packet.writeUInt32LE(hdhrCRC(packet.subarray(0,16)),16);
  return packet;
}
function hdhrReply(packet){
  if(packet.length<8||packet.length>1460||packet.readUInt16BE(0)!==3)return null;
  const end=4+packet.readUInt16BE(2);
  if(end+4!==packet.length||packet.readUInt32LE(end)!==hdhrCRC(packet.subarray(0,end)))return null;
  let type=null,id=null,count=null;
  for(let i=4;i<end;){
    if(i+2>end)return null;
    const tag=packet[i++];let len=packet[i++];
    if(len&128){if(i>=end)return null;len=(len&127)|(packet[i++]<<7);}
    if(i+len>end)return null;
    if(tag===1&&len===4)type=packet.readUInt32BE(i);
    if(tag===2&&len===4)id=packet.readUInt32BE(i);
    if(tag===16&&len===1)count=packet[i];
    i+=len;
  }
  if(type!==1||!id||id===0xffffffff)return null;
  return {id:id.toString(16).toUpperCase().padStart(8,"0"),count};
}
let liveDiscovery=null;
function discoverLiveTuners(){
  if(liveDiscovery)return liveDiscovery;
  liveDiscovery=new Promise((resolve,reject)=>{
    const socket=netUDP.createSocket("udp4"),found=new Map();
    let done=false,repeat=null;
    const finish=error=>{
      if(done)return;done=true;clearTimeout(timer);clearTimeout(repeat);
      try{socket.close();}catch(_){}
      if(error&&!found.size)reject(error);else resolve(Array.from(found.values()));
    };
    const timer=setTimeout(()=>finish(),2500);
    socket.on("error",finish);
    socket.on("message",(packet,remote)=>{
      if(done||!privateIPv4(remote.address)||remote.port!==65001||found.size>=64)return;
      const device=hdhrReply(packet);if(device)found.set(remote.address,{...device,host:remote.address});
    });
    socket.bind(0,"0.0.0.0",()=>{
      if(done)return;
      try{
        socket.setBroadcast(true);
        const packet=hdhrDiscoveryPacket(),targets=new Set(["255.255.255.255"]);
        for(const entries of Object.values(require("node:os").networkInterfaces())){
          for(const iface of entries||[]){
            if(iface.family!=="IPv4"||iface.internal||!privateIPv4(iface.address))continue;
            const ip=iface.address.split(".").map(Number),mask=iface.netmask.split(".").map(Number);
            if(mask.length===4)targets.add(ip.map((v,i)=>(v|(~mask[i]&255))).join("."));
          }
        }
        const send=()=>{if(!done)for(const target of Array.from(targets).slice(0,16))socket.send(packet,65001,target,()=>{});};
        send();repeat=setTimeout(send,750);
      }catch(error){finish(error);}
    });
  }).finally(()=>{liveDiscovery=null;});
  return liveDiscovery;
}
// Read-only Linux DVB frontend inventory. No tuner is opened or retuned.
async function listLocalTVTuners(){
  if(process.platform!=="linux")return [];
  const fsp=fs.promises,root="/dev/dvb",out=[];
  let adapters;try{adapters=await fsp.readdir(root);}catch(error){if(error.code==="ENOENT")return [];throw error;}
  for(const adapter of adapters.filter(v=>/^adapter\d{1,4}$/.test(v)).slice(0,64)){
    let nodes;try{nodes=await fsp.readdir(path.join(root,adapter));}catch(_){continue;}
    for(const frontend of nodes.filter(v=>/^frontend\d{1,4}$/.test(v)).slice(0,16)){
      if(out.length>=128)return out;
      const dev=path.join(root,adapter,frontend);
      try{if(!(await fsp.lstat(dev)).isCharacterDevice())continue;}catch(_){continue;}
      let accessible=true;try{await fsp.access(dev,fs.constants.R_OK|fs.constants.W_OK);}catch(_){accessible=false;}
      let name="";
      try{
        const sys="/sys/class/dvb/dvb"+adapter.slice(7)+"."+frontend;
        const text=await fsp.readFile(path.join(sys,"name"),"utf8");
        name=text.trim().slice(0,200);
      }catch(_){}
      out.push({adapter:Number(adapter.slice(7)),frontend:Number(frontend.slice(8)),name,accessible});
    }
  }
  return out;
}
let atscJob=null;
const atscBinary=()=>path.join(app.getAppPath(),"bin","dk-atsc");
function atscReady(){try{fs.accessSync(atscBinary(),fs.constants.X_OK);return true;}catch(_){return false;}}
function atscStreamReady(){
  if(!atscReady())return false;
  try{
    const {spawnSync}=require("node:child_process");
    const result=spawnSync(atscBinary(),["--capabilities"],{encoding:"utf8",timeout:2000,maxBuffer:2048});
    return result.status===0&&JSON.parse(result.stdout)?.stream===true;
  }catch(_){return false;}
}
function cancelAtsc(){
  if(!atscJob)return false;
  atscJob.cancelled=true;atscJob.child.kill("SIGTERM");return true;
}
async function runAtsc(action,device,web){
  if(!atscReady()||!["scan","guide","cached"].includes(action)||typeof device!=="string"||!/^adapter\d{1,4}\/frontend\d{1,4}$/.test(device))throw Error("ATSC helper or device unavailable");
  if(atscJob)throw Error("ATSC operation already running");
  if(action!=="cached"&&[...networkGrants.values()].some(e=>e.atsc?.process))throw Error("Stop watching antenna TV before scanning or reading the guide");
  const cache=path.join(app.getPath("userData"),"atsc-v1",device.replace("/","-"));
  fs.mkdirSync(cache,{recursive:true,mode:0o700});
  return new Promise((resolve,reject)=>{
    const child=spawn(atscBinary(),[action,device,cache],{stdio:["ignore","pipe","pipe"],shell:false});
    const job={child,cancelled:false};atscJob=job;
    let stdout="",stderr="",details=[],done=false,tooLarge=false;
    const timer=setTimeout(()=>{job.cancelled=true;child.kill("SIGKILL");},15*60*1000);
    const finish=(err,value)=>{if(done)return;done=true;clearTimeout(timer);if(atscJob===job)atscJob=null;err?reject(err):resolve(value);};
    child.stdout.on("data",chunk=>{stdout+=chunk.toString("utf8");if(stdout.length>8*1024*1024){tooLarge=true;child.kill("SIGKILL");}});
    child.stderr.on("data",chunk=>{
      stderr+=chunk.toString("utf8");
      const lines=stderr.split("\n");stderr=lines.pop().slice(-1024);
      for(const line of lines){const m=/^PROGRESS (\d+) (\d+) (\d+)$/.exec(line);if(m&&!web.isDestroyed())web.send("dk-live-tv:atsc-progress",{action,completed:+m[1],total:+m[2],found:+m[3]});else if(!m&&line.trim()){details.push(line.trim().slice(0,240));if(details.length>8)details.shift();}}
    });
    child.on("error",error=>finish(error));
    child.on("close",code=>{
      if(job.cancelled)return finish(Error("ATSC operation cancelled"));
      if(code!==0||tooLarge)return finish(Error(tooLarge?"ATSC helper output exceeded safe limit":details.at(-1)||stderr.trim()||"ATSC operation failed"));
      try{const data=JSON.parse(stdout);if(!Array.isArray(data.channels)||!Array.isArray(data.programs)||data.channels.length>5000||data.programs.length>50000)throw Error("Invalid ATSC response");finish(null,data);}
      catch(error){finish(error);}
    });
  });
}
async function loadLiveLineup(host){
  if(typeof host!=="string"||!privateIPv4(host))throw Error("Private IPv4 tuner address required");
  if(liveLineupBusy)throw Error("Tuner request busy");
  liveLineupBusy=true;
  try{
    const raw=JSON.parse(await networkRequest(networkURL("http://"+host+"/lineup.json",host)));
    if(!Array.isArray(raw)||raw.length>5000)throw Error("Invalid tuner lineup");
    const next=new Map(),seen=new Set();
    for(const row of raw){
      if(!row||row.DRM===1||row.DRM===true)continue;
      const number=String(row.GuideNumber??"");
      if(!/^\d{1,6}(?:\.\d{1,6})?$/.test(number)||seen.has(number))continue;
      let url;try{url=networkURL(row.URL,host);}catch(_){continue;}
      if(url.protocol!=="http:"||!/^\/auto\/v\d+(?:\.\d+)?$/.test(url.pathname)||url.search)continue;
      const id=randomBytes(16).toString("hex");
      const name=typeof row.GuideName==="string"?row.GuideName.slice(0,200):number;
      seen.add(number);next.set(id,{id,number,name,url:url.href});
    }
    liveLineup=next;
    return Array.from(next.values(),({id,number,name})=>({id,number,name})).sort((a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true}));
  }finally{liveLineupBusy=false;}
}
async function grantLiveChannel(id){
  const row=liveLineup.get(id);if(!row)throw Error("Channel selection expired");
  return grantNetwork(null,row.url);
}
function discoverNetwork(){
  if(networkScan)return networkScan;
  networkScan=new Promise(resolve=>{
    const socket=netUDP.createSocket("udp4"),seen=new Map();let done=false;
    const finish=()=>{
      if(done)return;done=true;clearTimeout(timer);
      try{socket.close();}catch(_){}
      resolve([...seen.values()]);
    };
    const timer=setTimeout(finish,3200);
    socket.on("error",finish);
    socket.on("message",(data,remote)=>{
      if(data.length>16384||seen.size>=32||!privateIPv4(remote.address))return;
      const lines=data.toString("utf8").split(/\r?\n/);
      if(!/^HTTP\/1\.[01] 200\b/i.test(lines.shift()||""))return;
      const headers=Object.create(null);
      for(const line of lines){
        const split=line.indexOf(":");if(split>0)headers[line.slice(0,split).trim().toLowerCase()]=line.slice(split+1).trim();
      }
      if(!/^urn:schemas-upnp-org:device:MediaServer:\d+$/i.test(headers.st||""))return;
      try{
        const location=networkURL(headers.location,remote.address).href;
        if(seen.has(location))return;
        const id=randomBytes(18).toString("hex");
        seen.set(location,{id,location});
        networkServers.set(id,{location,host:remote.address});
        if(networkServers.size>128)networkServers.delete(networkServers.keys().next().value);
      }catch(_){}
    });
    socket.bind(0,()=>{
      if(done)return;
      const msg=Buffer.from("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: urn:schemas-upnp-org:device:MediaServer:1\r\n\r\n");
      socket.send(msg,1900,"239.255.255.250",error=>{if(error)finish();});
    });
  }).finally(()=>{networkScan=null;});
  return networkScan;
}

/* Session-scoped direct DLNA playback: one chosen renderer, one selected file. */
let castDevices=new Map(),castSession=null,castBusy=false,castClosing=false,castPreparation=null;
/* Experimental local Cast V2 sender; no external sender SDK. */
const googleNS={connection:"urn:x-cast:com.google.cast.tp.connection",heartbeat:"urn:x-cast:com.google.cast.tp.heartbeat",receiver:"urn:x-cast:com.google.cast.receiver",media:"urn:x-cast:com.google.cast.media"};
function googleVarint(n){const a=[];do{a.push((n&127)|(n>=128?128:0));n=Math.floor(n/128);}while(n);return Buffer.from(a);}
function googleField(n,v){const b=Buffer.from(v);return Buffer.concat([googleVarint(n*8+2),googleVarint(b.length),b]);}
function googleFrame(src,dst,ns,msg){const b=Buffer.concat([Buffer.from([8,0]),googleField(2,src),googleField(3,dst),googleField(4,ns),Buffer.from([40,0]),googleField(6,JSON.stringify(msg))]);const h=Buffer.alloc(4);h.writeUInt32BE(b.length);return Buffer.concat([h,b]);}
function googleDecode(b){let p=0;const f={};const read=()=>{let n=0,k=1;for(let i=0;i<5&&p<b.length;i++){const v=b[p++];n+=(v&127)*k;if(!(v&128))return n;k*=128;}throw Error("Invalid Cast message");};while(p<b.length){const t=read(),id=t>>>3,w=t&7;if(!id)throw Error();if(w===0){f[id]=read();continue;}if(w!==2)throw Error();const n=read();if(n>b.length-p)throw Error();if(id!==7)f[id]=b.toString("utf8",p,p+n);p+=n;}return f[5]===0&&typeof f[6]==="string"?{src:f[2],dst:f[3],ns:f[4],msg:JSON.parse(f[6])}:null;}
function googleDNS(b){
 if(b.length<12||!(b.readUInt16BE(2)&32768))return [];
 const q=b.readUInt16BE(4),n=b.readUInt16BE(6)+b.readUInt16BE(8)+b.readUInt16BE(10);if(q>64||n>256)return [];
 function name(p){let end=null,a=[];for(let i=0;i<128&&p<b.length;i++){const v=b[p++];if(!v)return {name:a.join(".").toLowerCase(),end:end??p};if((v&192)===192){if(p>=b.length)throw Error();const j=((v&63)<<8)|b[p++];if(j>=p-2)throw Error();end??=p;p=j;}else{if(v>63||p+v>b.length)throw Error();a.push(b.toString("utf8",p,p+v));p+=v;}}throw Error();}
 let p=12;const rows=[];try{for(let i=0;i<q;i++)p=name(p).end+4;
 for(let i=0;i<n;i++){const a=name(p);p=a.end;if(p+10>b.length)throw Error();const type=b.readUInt16BE(p),cl=b.readUInt16BE(p+2)&32767,ttl=b.readUInt32BE(p+4),size=b.readUInt16BE(p+8);p+=10;const end=p+size;if(end>b.length)throw Error();
 if(cl===1&&ttl){if(type===12){const t=name(p);if(t.end<=end)rows.push({name:a.name,type,target:t.name});}else if(type===33&&size>=7){const t=name(p+6);if(t.end<=end)rows.push({name:a.name,type,port:b.readUInt16BE(p+4),target:t.name});}else if(type===1&&size===4)rows.push({name:a.name,type,ip:[...b.subarray(p,end)].join(".")});else if(type===16){let k=p,fn="";while(k<end){const l=b[k++];if(k+l>end)throw Error();const v=b.toString("utf8",k,k+l);if(v.startsWith("fn="))fn=v.slice(3,183);k+=l;}rows.push({name:a.name,type,fn});}}p=end;}return rows;}catch(_){return [];}
}
function mergeGoogleRecords(cache,host,rows){
 // Join split mDNS replies only from the same validated private responder.
 // Cache is scan-local and bounded; never use another host's address records.
 let saved=cache.get(host);if(!saved){if(cache.size>=64)return [];saved=new Map();cache.set(host,saved);}
 for(const r of rows){if(![1,12,16,33].includes(r.type))continue;
  const key=JSON.stringify([r.type,r.name,r.type===12?r.target:r.type===1?r.ip:""]);
  if(saved.size>=128&&!saved.has(key))continue;saved.set(key,r);
 }
 const records=[...saved.values()],found=[];
 for(const ptr of records.filter(x=>x.type===12&&x.name==="_googlecast._tcp.local")){
  const srv=records.find(x=>x.type===33&&x.name===ptr.target&&x.port===8009);
  if(!srv||!records.some(x=>x.type===1&&x.name===srv.target&&x.ip===host))continue;
  const fn=records.find(x=>x.type===16&&x.name===ptr.target)?.fn;
  found.push({host,kind:"googlecast",name:fn||"Google Cast"});
 }
 return found;
}
function discoverGoogle(){
 return new Promise(resolve=>{
  const service="_googlecast._tcp.local",sock=netUDP.createSocket("udp4"),found=new Map(),cache=new Map();let done=false,retry=null;
  const finish=()=>{if(done)return;done=true;clearTimeout(timer);clearTimeout(retry);try{sock.close();}catch(_){}resolve([...found.values()]);};
  const timer=setTimeout(finish,5000);sock.on("error",finish);
  sock.on("message",(data,remote)=>{
   if(done||remote.port!==5353||!privateIPv4(remote.address))return;
   for(const item of mergeGoogleRecords(cache,remote.address,googleDNS(data))){
    const old=found.get(item.host);if(!old&&found.size>=32)continue;
    found.set(item.host,{...item,id:old?.id||randomBytes(18).toString("hex")});
   }
  });
  sock.bind(0,()=>{
   if(done)return;const h=Buffer.alloc(12);h.writeUInt16BE(1,4);const labels=service.split(".").map(x=>Buffer.concat([Buffer.from([x.length]),Buffer.from(x)]));const packet=Buffer.concat([h,...labels,Buffer.from([0,0,12,128,1])]);
   const query=()=>{if(!done)sock.send(packet,5353,"224.0.0.251",e=>{if(e)finish();});};
   query();retry=setTimeout(query,1700);
  });
 });
}
class GoogleLocalClient{
 constructor(host){this.host=host;this.src="sender-"+randomBytes(8).toString("hex");this.pending=new Map();this.serial=0;this.buffer=Buffer.alloc(0);this.closed=false;}
 async connect(){
  // Scope self-signed device TLS to the explicitly selected private LAN endpoint.
  // Google device certificate challenge authentication is not implemented.
  this.sock=require("node:tls").connect({host:this.host,port:8009,minVersion:"TLSv1.2",rejectUnauthorized:false});
  this.sock.on("error",()=>this.close());this.sock.on("close",()=>this.close());
  this.sock.on("data",chunk=>{try{this.buffer=Buffer.concat([this.buffer,chunk]);if(this.buffer.length>2*1024*1024)throw Error();while(this.buffer.length>=4){const n=this.buffer.readUInt32BE(0);if(!n||n>1024*1024)throw Error();if(this.buffer.length<n+4)break;const f=googleDecode(this.buffer.subarray(4,n+4));this.buffer=this.buffer.subarray(n+4);if(f)this.receive(f);}}catch(_){this.close();}});
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.close();reject(Error("Cast connection timed out"));},8000);this.sock.once("secureConnect",()=>{clearTimeout(t);resolve();});this.sock.once("close",()=>{clearTimeout(t);reject(Error("Cast connection closed"));});});
  if(this.closed)throw Error("Cast closed");this.send("receiver-0",googleNS.connection,{type:"CONNECT"});this.pong=Date.now();this.timer=setInterval(()=>{if(Date.now()-this.pong>20000){this.close();return;}try{this.send("receiver-0",googleNS.heartbeat,{type:"PING"});}catch(_){this.close();}},5000);this.timer.unref();
 }
 send(dst,ns,msg){if(this.closed||!this.sock||this.sock.destroyed)throw Error("Cast disconnected");this.sock.write(googleFrame(this.src,dst,ns,msg));}
 receive(f){if(f.dst!==this.src&&f.dst!=="*")return;const m=f.msg;if(!m||typeof m!=="object")return;if(f.ns===googleNS.heartbeat){if(m.type==="PING")this.send(f.src,googleNS.heartbeat,{type:"PONG"});if(m.type==="PONG")this.pong=Date.now();return;}if(f.ns===googleNS.connection&&m.type==="CLOSE"){this.close();return;}const e=this.pending.get(m.requestId);if(e&&e.dst===f.src&&e.ns===f.ns){this.pending.delete(m.requestId);clearTimeout(e.t);if(e.types.includes(m.type))e.resolve(m);else e.reject(Error("Cast command rejected"));}}
 request(dst,ns,msg,types,ms=10000){if(this.pending.size>=16)return Promise.reject(Error("Cast busy"));return new Promise((resolve,reject)=>{const id=++this.serial,t=setTimeout(()=>{this.pending.delete(id);reject(Error("Cast command timed out"));},ms);this.pending.set(id,{dst,ns,types,resolve,reject,t});try{this.send(dst,ns,{...msg,requestId:id});}catch(e){clearTimeout(t);this.pending.delete(id);reject(e);}});}
 async load(uri,mime,title){const r=await this.request("receiver-0",googleNS.receiver,{type:"LAUNCH",appId:"CC1AD845"},["RECEIVER_STATUS"],25000);const app=r.status?.applications?.find(x=>x.appId==="CC1AD845");if(typeof app?.transportId!=="string"||app.transportId.length>200)throw Error("Default receiver unavailable");this.dst=app.transportId;this.send(this.dst,googleNS.connection,{type:"CONNECT"});const m=await this.request(this.dst,googleNS.media,{type:"LOAD",autoplay:true,currentTime:0,media:{contentId:uri,contentType:mime,streamType:"BUFFERED",metadata:{metadataType:0,title}}},["MEDIA_STATUS"],20000);const media=m.status?.[0];if(!Number.isSafeInteger(media?.mediaSessionId))throw Error("Receiver did not load media");this.id=media.mediaSessionId;return media;}
 async command(type,extra={}){if(!this.dst||!Number.isSafeInteger(this.id))throw Error("No Cast media session");const m=await this.request(this.dst,googleNS.media,{type,mediaSessionId:this.id,...extra},["MEDIA_STATUS"]);return m.status?.find(x=>x.mediaSessionId===this.id)||null;}
 close(){if(this.closed)return;this.closed=true;clearInterval(this.timer);for(const e of this.pending.values()){clearTimeout(e.t);e.reject(Error("Cast disconnected"));}this.pending.clear();this.sock?.destroy();}
}
function googleStatus(s,m){s.transport=m?({PLAYING:"PLAYING",PAUSED:"PAUSED_PLAYBACK",BUFFERING:"TRANSITIONING",LOADING:"TRANSITIONING",IDLE:"STOPPED"})[m.playerState]||"":"STOPPED";s.position=Number.isFinite(m?.currentTime)?m.currentTime:null;s.duration=Number.isFinite(m?.media?.duration)&&m.media.duration>0?m.media.duration:s.duration??null;s.reachable=true;}
function castService(xml,location,host){
 const blocks=xml.match(/<(?:[\w.-]+:)?service(?:\s[^>]*)?>[\s\S]*?<\/(?:[\w.-]+:)?service\s*>/gi)||[];
 for(const block of blocks){
  const type=/<(?:[\w.-]+:)?serviceType\s*>\s*(urn:schemas-upnp-org:service:AVTransport:[1-4])\s*<\//i.exec(block)?.[1];
  const raw=/<(?:[\w.-]+:)?controlURL\s*>\s*([^<]+?)\s*<\//i.exec(block)?.[1];
  if(!type||!raw)continue;
  try{return {type,control:networkURL(new URL(raw.replace(/&amp;/g,"&"),location).href,host)};}catch(_){}
 }
 return null;
}
const castTypes={".mp4":"video/mp4",".m4v":"video/mp4",".mkv":"video/x-matroska",".avi":"video/x-msvideo",".mov":"video/quicktime",".webm":"video/webm",".ts":"video/mp2t",".m2ts":"video/mp2t",".mpg":"video/mpeg",".mpeg":"video/mpeg",".mp3":"audio/mpeg",".flac":"audio/flac",".wav":"audio/wav",".m4a":"audio/mp4"};
function castRoute(host){
 return new Promise((resolve,reject)=>{
  const socket=netUDP.createSocket("udp4");let done=false;
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);try{socket.close();}catch(_){}error?reject(error):resolve(value);};
  const timer=setTimeout(()=>finish(Error("No route to playback device")),3000);
  socket.on("error",finish);socket.connect(1900,host,()=>{try{const local=socket.address().address;if(!privateIPv4(local))throw Error("No local network route");finish(null,local);}catch(error){finish(error);}});
 });
}
function castRange(value,size){
 if(!value)return {start:0,end:size-1,partial:false};
 const match=/^bytes=(\d{0,15})-(\d{0,15})$/.exec(value);
 if(!match||(!match[1]&&!match[2]))return null;
 const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
 const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
 return start<=end&&start<size?{start,end,partial:true}:null;
}

const castProfiles={auto:[1080,5000],1080:[1080,5000],720:[720,2500],480:[480,1200]};
function castExec(binary,args){
 return new Promise((resolve,reject)=>require("node:child_process").execFile(binary,args,{env:tvCodecEnv(),timeout:20000,maxBuffer:2*1024*1024},(err,out)=>err?reject(Error("Bundled media inspection unavailable")):resolve(out)));
}
function castPlan(info,quality){
 const streams=Array.isArray(info.streams)?info.streams:[];
 const video=streams.find(x=>x.codec_type==="video"&&!x.disposition?.attached_pic);
 const audio=streams.find(x=>x.codec_type==="audio"&&x.disposition?.default)||streams.find(x=>x.codec_type==="audio");
 if(!video&&!audio)throw Error("No playable media tracks");
 const format=String(info.format?.format_name||"").split(",");
 const safeAudio=!audio||(audio.codec_name==="aac"&&Number(audio.channels)>0&&Number(audio.channels)<=2&&(!audio.profile||audio.profile==="LC"));
 const safeVideo=video&&video.codec_name==="h264"&&video.pix_fmt==="yuv420p"&&Number(video.height)<=1080&&Number(video.width)<=1920&&Number(video.height)>0&&Number(video.width)>0&&!["smpte2084","arib-std-b67"].includes(video.color_transfer);
 const direct=quality==="auto"&&(safeVideo&&safeAudio&&format.includes("mp4")||!video&&audio?.codec_name==="mp3"&&format.includes("mp3"));
 return {direct,video:video?.index,audio:audio?.index,hasVideo:!!video,hasAudio:!!audio,hdr:["smpte2084","arib-std-b67"].includes(video?.color_transfer),primaries:video?.color_primaries,matrix:video?.color_space,duration:Number(info.format?.duration)};
}
async function castEncoder(plan){
 if(plan.hdr){
  if(plan.primaries!=="bt2020"||!["bt2020nc","bt2020c"].includes(plan.matrix))throw Error("Cast HDR colour metadata unavailable");
  const filters=await castExec(tvDecoder(),["-hide_banner","-filters"]);
  if(!/\bzscale\s+V->V\b/.test(filters)||!/\btonemap\s+V->V\b/.test(filters))throw Error("Bundled HDR conversion filters unavailable");
 }
 const listing=await castExec(tvDecoder(),["-hide_banner","-encoders"]);
 const has=name=>new RegExp("^\\s*[VAS][A-Z.]{5}\\s+"+name+"(?:\\s|$)","m").test(listing);
 const encoder=has("libopenh264")?"libopenh264":has("libx264")?"libx264":null;
 if(plan.hasVideo&&!encoder||plan.hasAudio&&!has("aac"))throw Error("Bundled compatible casting encoder unavailable");
 return encoder;
}
function castEncodeArgs(plan,encoder,quality,output=null){
 const [height,rate]=castProfiles[quality];
 const args=["-hide_banner","-loglevel","error","-nostdin","-protocol_whitelist","file,pipe","-format_whitelist",editInputFormats,"-i","/proc/self/fd/3"];
 if(plan.hasVideo)args.push("-map","0:"+plan.video,"-vf",(plan.hdr?"zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=mobius,zscale=t=bt709:m=bt709:r=tv,":"")+"scale=w='min(iw,"+Math.round(height*16/9)+")':h='min(ih,"+height+")':force_original_aspect_ratio=decrease:force_divisible_by=2","-pix_fmt","yuv420p","-c:v",encoder,...(encoder==="libopenh264"?["-complexity","low"]:["-preset","ultrafast","-tune","zerolatency"]),"-b:v",rate+"k","-maxrate",rate+"k","-bufsize",rate*2+"k","-g","48");
 else args.push("-vn");
 if(plan.hasAudio)args.push("-map","0:"+plan.audio,"-c:a","aac","-b:a","160k","-ac","2","-ar","48000");
 else args.push("-an");
 const clean=[...args,"-sn","-dn","-map_metadata","-1","-map_chapters","-1"];
 if(plan.hdr)clean.push("-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709","-color_range","tv");
 if(output){return [...clean,"-n","-fs",String(8*1024**3),"-movflags","+faststart","-f","mp4",output];}
 return [...clean,"-mpegts_flags","+resend_headers","-f","mpegts","pipe:1"];
}
async function castTranscode(session,req,res,handle){
 if(req.headers.range&&!/^bytes=0-$/.test(req.headers.range)){res.writeHead(416);res.end();return;}
 const headers={"Content-Type":session.mime,"Cache-Control":"no-store","Accept-Ranges":"none","transferMode.dlna.org":"Streaming"};
 if(req.method==="HEAD"){res.writeHead(200,headers);res.end();return;}
 if(session.encoderChild){res.writeHead(503,{"Retry-After":"2"});res.end();return;}
 const child=spawn(tvDecoder(),session.encodeArgs,{env:tvCodecEnv(),stdio:["ignore","pipe","ignore",handle.fd],shell:false});
 session.encoderChild=child;session.failure="";let done=false,started=false;
 const finish=(failure=false)=>{if(done)return;done=true;clearTimeout(timer);if(session.encoderChild===child)session.encoderChild=null;if(failure&&!session.closed)session.failure="encoder";if(child.exitCode===null)try{child.kill("SIGKILL");}catch(_){}};
 const timer=setTimeout(()=>{finish(true);if(!res.headersSent){res.writeHead(503);res.end();}else res.destroy();},30000);
 res.once("close",()=>finish());
 child.stdout.once("data",data=>{
  if(done||session.closed){finish();return;}
  started=true;clearTimeout(timer);res.writeHead(200,headers);if(!res.write(data))child.stdout.pause();
  res.once("drain",()=>child.stdout.resume());child.stdout.pipe(res,{end:false});
 });
 child.once("error",()=>{if(done)return;finish(true);if(!res.headersSent){res.writeHead(503);res.end();}else res.destroy();});
 child.once("close",code=>{if(done)return;finish(code!==0||!started);if(!res.headersSent){res.writeHead(503);res.end();}else if(code===0)res.end();else res.destroy();});
}

async function castServe(session,req,res){
 const fail=(code=404,headers={})=>{if(!res.headersSent)res.writeHead(code,headers);res.end();};
 if(castSession!==session||session.closed||req.socket.remoteAddress!==session.device.host||req.url!==session.route||!["GET","HEAD","OPTIONS"].includes(req.method)||session.streams.size>=8)return fail();
 if(session.device.kind==="googlecast"){res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","GET, HEAD, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Range");res.setHeader("Access-Control-Expose-Headers","Content-Range, Accept-Ranges, Content-Length");}
 if(req.method==="OPTIONS"){if(session.device.kind!=="googlecast")return fail();res.writeHead(204);res.end();return;}
 let handle;
 try{
  handle=await fs.promises.open(session.target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const st=await handle.stat();
  if(session.closed||castSession!==session||!st.isFile()||st.dev!==session.stat.dev||st.ino!==session.stat.ino||st.size!==session.stat.size||st.mtimeMs!==session.stat.mtimeMs)throw Error("Media changed");
  if(session.encodeArgs){await castTranscode(session,req,res,handle);return;}
  const r=castRange(req.headers.range,st.size);if(!r)return fail(416,{"Content-Range":"bytes */"+st.size});
  const headers={"Content-Type":session.mime,"Content-Length":r.end-r.start+1,"Accept-Ranges":"bytes","Cache-Control":"no-store","transferMode.dlna.org":"Streaming"};
  if(r.partial)headers["Content-Range"]="bytes "+r.start+"-"+r.end+"/"+st.size;
  res.writeHead(r.partial?206:200,headers);
  if(req.method==="HEAD"){res.end();return;}
  const stream=handle.createReadStream({start:r.start,end:r.end,autoClose:true});handle=null;session.streams.add(stream);
  stream.on("close",()=>session.streams.delete(stream));stream.on("error",()=>res.destroy());res.on("close",()=>stream.destroy());stream.pipe(res);
 }catch(_){if(res.headersSent)res.destroy();else fail();}
 finally{if(handle)await handle.close().catch(()=>{});}
}
async function castSoap(device,action,args={}){
 const fields=Object.entries({InstanceID:"0",...args}).map(([k,v])=>"<"+k+">"+escapeNetworkXML(String(v))+"</"+k+">").join("");
 const body='<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:'+action+' xmlns:u="'+device.type+'">'+fields+'</u:'+action+'></s:Body></s:Envelope>';
 return networkRequest(device.control,{method:"POST",headers:{"Content-Type":"text/xml; charset=utf-8",SOAPACTION:'"'+device.type+'#'+action+'"',"Content-Length":Buffer.byteLength(body)}},body,256*1024);
}
// Cast's default receiver is given a finite, byte-range-capable MP4, not
// the DLNA MPEG-TS encoder stream. Preparation is private and cancellable.
async function prepareGoogleMedia(target,stat,plan,encoder,quality,pending){
 if(!Number.isFinite(plan.duration)||plan.duration<=0||plan.duration>12*3600)throw Error("Cast conversion requires known media duration");
 assertCastPending(pending);
 const dir=await fs.promises.mkdtemp(path.join(require("node:os").tmpdir(),"dk-cast-")),output=path.join(dir,"media.mp4");
 let handle;
 try{
  if(castClosing)throw Error("Player closing");
  handle=await fs.promises.open(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const fresh=await handle.stat();
  if(!fresh.isFile()||fresh.dev!==stat.dev||fresh.ino!==stat.ino||fresh.size!==stat.size||fresh.mtimeMs!==stat.mtimeMs)throw Error("Media changed");
  if(pending.cancelled||castClosing)throw Error("Cast preparation cancelled");
  await new Promise((resolve,reject)=>{
   const child=spawn(tvDecoder(),castEncodeArgs(plan,encoder,quality,output),{env:tvCodecEnv(),stdio:["ignore","ignore","ignore",handle.fd],shell:false});pending.child=child;
   const timer=setTimeout(()=>{pending.cancelled=true;try{child.kill("SIGKILL");}catch(_){}},20*60*1000);timer.unref?.();
   child.once("error",e=>{clearTimeout(timer);reject(e);});
   child.once("close",code=>{clearTimeout(timer);pending.child=null;if(code===0&&!pending.cancelled&&!castClosing)resolve();else reject(Error("Cast preparation failed or cancelled"));});
  });
  const prepared=await fs.promises.stat(output);
  if(!prepared.isFile()||prepared.size<128||prepared.size>=8*1024**3)throw Error("Cast preparation exceeded size limit");
  const result=JSON.parse(await castExec(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-show_format","-show_streams","-of","json",output]));
  const duration=Number(result.format?.duration);
  if(!Number.isFinite(duration)||Math.abs(duration-plan.duration)>Math.max(2,plan.duration*.005)||pending.cancelled||castClosing)throw Error("Incomplete Cast conversion");
  const streams=Array.isArray(result.streams)?result.streams:[];
  if(plan.hasVideo&&!streams.some(s=>s.codec_type==="video"&&s.codec_name==="h264"&&s.pix_fmt==="yuv420p")||plan.hasAudio&&!streams.some(s=>s.codec_type==="audio"&&s.codec_name==="aac"))throw Error("Incompatible Cast conversion");
  return {dir,target:output,stat:prepared,mime:plan.hasVideo?"video/mp4":"audio/mp4"};
 }catch(e){await fs.promises.rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;}
 finally{if(handle)await handle.close().catch(()=>{});}
}
function assertCastPending(pending){if(castClosing||pending.cancelled||castPreparation!==pending)throw Error("Cast preparation cancelled");}
function cancelCastPreparation(){const pending=castPreparation;if(!pending)return false;pending.cancelled=true;try{pending.child?.kill("SIGKILL");}catch(_){}try{pending.session?.google?.close();}catch(_){}return true;}

function castRelease(){
 cancelCastPreparation();
 const session=castSession;castSession=null;if(!session)return;
 session.closed=true;session.google?.close();for(const stream of session.streams)stream.destroy();
 if(session.encoderChild)try{session.encoderChild.kill("SIGKILL");}catch(_){}
 try{session.server.close();session.server.closeAllConnections?.();}catch(_){}
 if(session.preparedDir)void fs.promises.rm(session.preparedDir,{recursive:true,force:true}).catch(()=>{});
}
async function castStart(id,source,quality="auto"){ 
 if(!Object.prototype.hasOwnProperty.call(castProfiles,quality))throw Error("Invalid casting quality");
 if(castClosing||castBusy||castSession)throw Error("Disconnect the current playback device first");
 const device=castDevices.get(id);if(!device)throw Error("Find playback devices again");
 castBusy=true;let prepared=null;const pending={child:null,cancelled:false,session:null};castPreparation=pending;
 try{
  const selected=await require("./codec-source.cjs").resolveSource(source,checkPlayableSource);
  assertCastPending(pending);
  const target=await fs.promises.realpath(selected),stat=await fs.promises.stat(target),originalMime=castTypes[path.extname(target).toLowerCase()];
  if(!stat.isFile()||!stat.size)throw Error("Unsupported local casting file");
  const info=JSON.parse(await castExec(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-format_whitelist",editInputFormats,"-show_streams","-show_format","-of","json",target]));
  assertCastPending(pending);
  const plan=castPlan(info,quality);
  let mode=plan.direct&&["video/mp4","audio/mpeg"].includes(originalMime)?"direct":device.kind==="googlecast"?"prepared":"convert";
  const encoder=mode!=="direct"?await castEncoder(plan):null;
  assertCastPending(pending);
  if(mode==="prepared")prepared=await prepareGoogleMedia(target,stat,plan,encoder,quality,pending);
  assertCastPending(pending);
  const host=await castRoute(device.host);
  assertCastPending(pending);
  const session={device,target:prepared?.target||target,stat:prepared?.stat||stat,preparedDir:prepared?.dir||null,mime:prepared?.mime||(mode==="direct"?originalMime:"video/mp2t"),route:"/media/"+randomBytes(24).toString("hex")+(mode==="prepared"?".mp4":mode==="direct"?path.extname(target).toLowerCase():".ts"),streams:new Set(),closed:false,mode,encodeArgs:mode==="convert"?castEncodeArgs(plan,encoder,quality):null,failure:""};
  session.server=netHTTP.createServer((req,res)=>void castServe(session,req,res));
  castSession=session;pending.session=session;
  await new Promise((resolve,reject)=>{session.server.once("error",reject);session.server.listen(0,host,resolve);});
  session.server.on("error",()=>{if(castSession===session)castRelease();});
  assertCastPending(pending);if(castSession!==session)throw Error("Player closing");
  const requestPlayback=async()=>{
  const mime=session.mime,uri="http://"+host+":"+session.server.address().port+session.route;
  if(device.kind==="googlecast"){session.google=new GoogleLocalClient(device.host);await session.google.connect();assertCastPending(pending);if(castSession!==session)throw Error("Playback device disconnected");googleStatus(session,await session.google.load(uri,mime,path.basename(target).slice(0,180)));return;}
  const meta='<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="1" parentID="0" restricted="1"><dc:title>'+escapeNetworkXML(path.basename(target))+'</dc:title><upnp:class>'+(plan.hasVideo?"object.item.videoItem":"object.item.audioItem.musicTrack")+'</upnp:class><res protocolInfo="http-get:*:'+mime+':*">'+escapeNetworkXML(uri)+'</res></item></DIDL-Lite>';
  await castSoap(device,"SetAVTransportURI",{CurrentURI:uri,CurrentURIMetaData:meta});
  assertCastPending(pending);if(castSession!==session)throw Error("Playback device disconnected");
  await castSoap(device,"Play",{Speed:"1"});
  if(castSession!==session)throw Error("Playback device disconnected");
  };
  try{await requestPlayback();}catch(error){
   if(device.kind==="googlecast"||mode!=="direct"||castClosing||pending.cancelled||castSession!==session)throw error;
   const fallbackEncoder=await castEncoder(plan);assertCastPending(pending);if(castSession!==session)throw error;
   for(const stream of session.streams)stream.destroy();
   session.mode=mode="convert";session.mime="video/mp2t";session.route="/media/"+randomBytes(24).toString("hex")+".ts";session.encodeArgs=castEncodeArgs(plan,fallbackEncoder,quality);
   await requestPlayback();
  }
  assertCastPending(pending);
  castPreparation=null;
  return castSnapshot(session);
 }catch(error){const cancelled=pending.cancelled;castRelease();if(prepared)await fs.promises.rm(prepared.dir,{recursive:true,force:true}).catch(()=>{});throw cancelled?Error("Cast preparation cancelled"):error;}finally{if(castPreparation===pending)castPreparation=null;castBusy=false;}
}
function castTime(value){
 const m=/^(\d{1,5}):([0-5]\d):([0-5]\d)(?:\.\d+)?$/.exec(String(value||"").trim());
 return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3]):null;
}
function castClock(seconds){
 const n=Math.floor(seconds);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");
}
function castField(xml,tag){
 if(typeof xml!=="string"||/<!DOCTYPE|<!ENTITY/i.test(xml))return "";
 return new RegExp("<(?:[\\w.-]+:)?"+tag+"\\s*>\\s*([^<]{0,120})\\s*<\\/","i").exec(xml)?.[1]?.trim()||"";
}
function castSnapshot(session){
 return {connected:!!session,kind:session?.device.kind||"dlna",host:session?.device.host||"",mode:session?.mode||"",failure:session?.failure||"",transport:session?.transport||"",position:session?.position??null,duration:session?.duration??null,reachable:session?.reachable??null,preparing:!!castPreparation,seekable:["direct","prepared"].includes(session?.mode)&&Number.isFinite(session.duration)&&session.duration>0};
}
async function castPoll(session){
 if(session.polling||Date.now()-(session.polledAt||0)<1800)return;
 session.polling=true;session.polledAt=Date.now();const revision=session.commandRevision||0;
 const current=()=>castSession===session&&!castBusy&&(session.commandRevision||0)===revision;
 try{
  if(session.google){const m=await session.google.command("GET_STATUS");if(current())googleStatus(session,m);return;}
  const transport=await castSoap(session.device,"GetTransportInfo");
  if(!current())return;
  const state=castField(transport,"CurrentTransportState");
  session.transport=["STOPPED","PLAYING","TRANSITIONING","PAUSED_PLAYBACK","NO_MEDIA_PRESENT"].includes(state)?state:"";
  session.reachable=true;
  try{
   const position=await castSoap(session.device,"GetPositionInfo");
   if(!current())return;
   session.position=castTime(castField(position,"RelTime"));session.duration=castTime(castField(position,"TrackDuration"));
  }catch(_){if(current())session.position=session.duration=null;}
 }catch(_){if(current()){session.reachable=false;session.transport="";session.position=session.duration=null;}}
 finally{session.polling=false;}
}
async function castControl(action,value){
 const session=castSession;
 if(action==="cancel-preparation"){cancelCastPreparation();return castSnapshot(session);}
 if(action==="status"){if(session?.google?.closed&&!castBusy){castRelease();return castSnapshot(null);}if(session&&!castBusy)void castPoll(session);return castSnapshot(session);}
 if(castBusy)throw Error("Playback device busy");
 if(!session)throw Error("No playback device connected");
 if(!["play","pause","stop","disconnect","seek"].includes(action))throw Error("Invalid playback command");
 castBusy=true;session.commandRevision=(session.commandRevision||0)+1;
 try{
  if(action==="disconnect"){try{if(session.google){if(!session.google.closed)await session.google.command("STOP");}else await castSoap(session.device,"Stop");}catch(_){}finally{castRelease();}return castSnapshot(null);}
  if(action==="seek"){
   if(!["direct","prepared"].includes(session.mode)||!Number.isFinite(value)||!Number.isFinite(session.duration)||session.duration<=0||value<0||value>=session.duration)throw Error("Seeking unavailable");
   if(session.google)googleStatus(session,await session.google.command("SEEK",{currentTime:value}));else await castSoap(session.device,"Seek",{Unit:"REL_TIME",Target:castClock(value)});
   session.position=value;
  }else if(session.google)googleStatus(session,await session.google.command(action.toUpperCase()));else await castSoap(session.device,{play:"Play",pause:"Pause",stop:"Stop"}[action],action==="play"?{Speed:"1"}:{});
  session.polledAt=0;
  return castSnapshot(session);
 }finally{castBusy=false;}
}

let rendererScan=null;
function discoverRenderers(){
  if(rendererScan)return rendererScan;
  const googleScan=discoverGoogle();
  rendererScan=new Promise(resolve=>{
    const socket=netUDP.createSocket("udp4"),seen=new Map();let done=false;
    const finish=()=>{
      if(done)return;done=true;clearTimeout(timer);
      try{socket.close();}catch(_){}
      resolve([...seen.values()]);
    };
    const timer=setTimeout(finish,3200);
    socket.on("error",finish);
    socket.on("message",(data,remote)=>{
      if(data.length>16384||seen.size>=32||!privateIPv4(remote.address))return;
      const lines=data.toString("utf8").split(/\r?\n/);
      if(!/^HTTP\/1\.[01] 200\b/i.test(lines.shift()||""))return;
      const headers=Object.create(null);
      for(const line of lines){
        const split=line.indexOf(":");if(split>0)headers[line.slice(0,split).trim().toLowerCase()]=line.slice(split+1).trim();
      }
      if(!/^urn:schemas-upnp-org:device:MediaRenderer:\d+$/i.test(headers.st||""))return;
      try{
        const location=networkURL(headers.location,remote.address).href;
        if(seen.has(location))return;
        const id=randomBytes(18).toString("hex");
        seen.set(location,{id,location,host:remote.address});
      }catch(_){}
    });
    socket.bind(0,()=>{
      if(done)return;
      const msg=Buffer.from("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n");
      socket.send(msg,1900,"239.255.255.250",error=>{if(error)finish();});
    });
  }).then(async rows=>{const verified=[];for(let i=0;i<rows.length;i+=4){await Promise.all(rows.slice(i,i+4).map(async row=>{try{const xml=await networkRequest(networkURL(row.location,row.host));if(/<!DOCTYPE|<!ENTITY/i.test(xml)||!/urn:schemas-upnp-org:service:AVTransport:\d+/i.test(xml))return;const service=castService(xml,row.location,row.host);if(!service)return;verified.push({id:row.id,location:row.location,xml,host:row.host,service});}catch(_){}}));}const google=await googleScan;castDevices=new Map([...verified.map(row=>[row.id,{host:row.host,...row.service,kind:"dlna"}]),...google.map(row=>[row.id,row])]);return [...verified.map(({id,location,xml})=>({id,location,xml,kind:"dlna"})),...google.map(({id,host,name,kind})=>({id,host,name,kind}))];}).finally(()=>{rendererScan=null;});
  return rendererScan;
}
async function registerNetworkServer(value){
  const url=networkURL(value);
  if(networkBrowseBusy>=4)throw Error("Network requests busy");
  networkBrowseBusy++;
  try{
    const xml=await networkRequest(url);
    if(!/ContentDirectory:[1-4]/i.test(xml)||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("Not a supported media server description");
    const id=randomBytes(18).toString("hex");
    networkServers.set(id,{location:url.href,host:url.hostname});
    if(networkServers.size>128)networkServers.delete(networkServers.keys().next().value);
    return {id,location:url.href,xml};
  }finally{networkBrowseBusy--;}
}
async function networkDescription(id){
  const server=networkServers.get(id);if(!server)throw Error("Network server selection expired");
  if(networkBrowseBusy>=4)throw Error("Network requests busy");
  networkBrowseBusy++;
  try{return {location:server.location,xml:await networkRequest(networkURL(server.location,server.host))};}
  finally{networkBrowseBusy--;}
}
function escapeNetworkXML(value){return value.replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"}[c]));}
async function browseNetwork(id,control,type,objectId,start,query=null){
  const server=networkServers.get(id);
  if(!server||typeof type!=="string"||!/^urn:schemas-upnp-org:service:ContentDirectory:[1-4]$/.test(type)||
    typeof objectId!=="string"||objectId.length>1024||!Number.isInteger(start)||start<0||start>100000)
    throw Error("Invalid media browse request");
  if(query!==null&&(typeof query!=="string"||!query.trim()||query.length>150||/[\x00-\x1f"\\]/.test(query)))throw Error("Invalid search text");
  const target=networkURL(control,server.host);
  if(networkBrowseBusy>=4)throw Error("Network requests busy");
  const action=query===null?"Browse":"Search";
  const fields=query===null?'<ObjectID>'+escapeNetworkXML(objectId)+'</ObjectID><BrowseFlag>BrowseDirectChildren</BrowseFlag>':'<ContainerID>'+escapeNetworkXML(objectId)+'</ContainerID><SearchCriteria>'+escapeNetworkXML('dc:title contains "'+query.trim()+'"')+'</SearchCriteria>';
  const body='<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:'+action+' xmlns:u="'+type+'">'+fields+'<Filter>*</Filter><StartingIndex>'+start+'</StartingIndex><RequestedCount>100</RequestedCount><SortCriteria></SortCriteria></u:'+action+'></s:Body></s:Envelope>';
  networkBrowseBusy++;
  try{return await networkRequest(target,{method:"POST",headers:{"Content-Type":"text/xml; charset=utf-8","SOAPACTION":'"'+type+'#'+action+'"',"Content-Length":Buffer.byteLength(body)}},body);}
  finally{networkBrowseBusy--;}
}
// Explicit public destinations are resolved and pinned separately at every hop.
// LAN grants never cross their original host; no user credentials or special networks.
const public4=ip=>{
  if(require("node:net").isIP(ip)!==4)return false;
  const [a,b,c]=ip.split(".").map(Number);
  return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||b===0||b===88&&c===99))&&!(a===198&&(b===18||b===19||b===51&&c===100))&&!(a===203&&b===0&&c===113);
};
async function streamTarget(value,lan=null){
  const url=new URL(value);
  if(url.href.length>4096||!["http:","https:"].includes(url.protocol)||url.username||url.password||url.hash)throw Error("Invalid stream address");
  if(lan){if(url.hostname!==lan||!privateIPv4(url.hostname))throw Error("LAN host changed");return {url};}
  const ips=await require("node:dns").promises.lookup(url.hostname,{family:4,all:true});
  if(!ips.length||ips.some(x=>!public4(x.address)))throw Error("Invalid public destination");
  const ip=ips[0].address;
  return {url,lookup:(_host,opts,cb)=>{if(typeof opts==="function"){cb=opts;opts={};}if(opts?.all)cb(null,[{address:ip,family:4}]);else cb(null,ip,4);}};
}
function sanitizeTVHeaders(input){
 const out={};
 if(input&&typeof input==="object"){
  const ua=typeof input.userAgent==="string"?input.userAgent:"";
  if(ua&&ua.length<=220&&!/[\x00-\x1f\x7f]/.test(ua))out.userAgent=ua;
  const ref=typeof input.referer==="string"?input.referer:"";
  if(ref&&ref.length<=2048&&!/[\x00-\x1f\x7f]/.test(ref)){
   try{const url=new URL(ref);if(["http:","https:"].includes(url.protocol)&&!url.username&&!url.password)out.referer=url.href;}catch(_){}
  }
 }
 return out;
}
// Strip interleaved ICY metadata before delivering audio to the decoder.
function icyDemux(interval,emitAudio,emitTitle,decode){
 let audio=interval,remaining=0,metadata=[],lengthByte=false;
 return chunk=>{
  let offset=0;
  while(offset<chunk.length){
   if(audio>0){
    const n=Math.min(audio,chunk.length-offset);emitAudio(chunk.subarray(offset,offset+n));offset+=n;audio-=n;
    if(audio===0)lengthByte=true;
   }else if(lengthByte){
    remaining=chunk[offset++]*16;lengthByte=false;metadata=[];
    if(!remaining)audio=interval;
   }else{
    const n=Math.min(remaining,chunk.length-offset);
    for(let i=0;i<n;i++)metadata.push(chunk[offset+i]);
    offset+=n;remaining-=n;
    if(!remaining){
     const text=decode(Uint8Array.from(metadata)).replace(/\0+$/,"");
     const m=/(?:^|;)\s*StreamTitle\s*=\s*'([\s\S]*?)'\s*(?:;|$)/i.exec(text);
     if(m){const title=m[1].replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,500);if(title){const split=title.indexOf(" - ");emitTitle(split>0&&split<title.length-3?{artist:title.slice(0,split).trim(),title:title.slice(split+3).trim(),source:"icy"}:{artist:"",title,source:"icy"});}}
     metadata=[];audio=interval;
    }
   }
  }
 };
}
function openStream(target,{method="GET",range,timeout=20000,track=()=>{},signal,headers={},icy=false}={}){
  return new Promise((resolve,reject)=>{
    const lib=target.url.protocol==="https:"?netHTTPS:netHTTP;
    const req=lib.request(target.url,{method,agent:false,signal,headers:{"User-Agent":headers.userAgent||"DK Kinehall","Accept":"*/*","Accept-Encoding":"identity",...(headers.referer?{Referer:headers.referer}:{}),...(range?{Range:range}:{}),...(icy?{"Icy-MetaData":"1"}:{})},...(target.lookup?{lookup:target.lookup,family:4}:{})},resolve);
    track(req);req.setTimeout(timeout,()=>req.destroy(Error("Stream timed out")));req.on("error",reject);req.end();
  });
}
async function followStream(value,lan,opts={}){
  let url=new URL(value);
  for(let i=0;i<6;i++){
    const target=await streamTarget(url.href,lan);
    const reply=await openStream(target,opts);
    if(![301,302,303,307,308].includes(reply.statusCode))return {reply,url:target.url};
    const location=reply.headers.location;reply.destroy();
    if(typeof location!=="string"||i===5)throw Error("Redirect limit");
    url=new URL(location,url);
  }
  throw Error("Redirect limit");
}
async function boundedBody(reply,limit){
  const chunks=[];let size=0;
  for await(const chunk of reply){size+=chunk.length;if(size>limit){reply.destroy();throw Error("Response too large");}chunks.push(chunk);}
  return Buffer.concat(chunks);
}
const hlsMime=m=>/^(?:application\/(?:vnd\.apple\.mpegurl|x-mpegurl|mpegurl)|audio\/(?:mpegurl|x-mpegurl))$/i.test(m);
// Reuse completed, small HLS segments between probe and decoder. No
// manifests, keys, range replies or incomplete segments enter this cache.
const tvSegments=new Map();let tvSegmentBytes=0;
function clearTVSegments(token){for(const [k,v] of tvSegments)if(k.startsWith(token+":")){tvSegmentBytes-=v.data.length;tvSegments.delete(k);}}
function saveTVSegment(key,data,headers){
 if(data.length>2*1024**2||!data.length)return;
 const prior=tvSegments.get(key);if(prior){tvSegmentBytes-=prior.data.length;tvSegments.delete(key);}
 tvSegments.set(key,{data,headers,at:Date.now()});tvSegmentBytes+=data.length;
 while(tvSegmentBytes>16*1024**2||tvSegments.size>32){const first=tvSegments.keys().next().value;tvSegmentBytes-=tvSegments.get(first).data.length;tvSegments.delete(first);}
}
// Conservative in-session HLS adaptation. Only independent, unencrypted,
 // muxed MPEG-TS renditions with matching codecs and a verifiable timeline.
 // Preserve the already advertised segment URLs and switch only at a new
 // sequence boundary. Unsupported manifests continue with the fixed rendition.
function parseAlignedLive(text,base){
 const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(lines[0]!=="#EXTM3U"||lines.length>400||lines.some(s=>/^#EXT-X-(?!VERSION:|TARGETDURATION:|MEDIA-SEQUENCE:|PROGRAM-DATE-TIME:|INDEPENDENT-SEGMENTS$)/.test(s)))return null;
 let seq=null,target=0,version=3,date=null,duration=null,rows=[];
 for(const line of lines.slice(1)){
  if(line.startsWith("#EXT-X-MEDIA-SEQUENCE:")){seq=Number(line.slice(22));continue;}
  if(line.startsWith("#EXT-X-TARGETDURATION:")){target=Number(line.slice(22));continue;}
  if(line.startsWith("#EXT-X-VERSION:")){version=Number(line.slice(15));continue;}
  if(line.startsWith("#EXT-X-PROGRAM-DATE-TIME:")){date=Date.parse(line.slice(25));if(!Number.isFinite(date))return null;continue;}
  if(line.startsWith("#EXTINF:")){duration=Number(line.slice(8).split(",")[0]);continue;}
  if(line.startsWith("#"))continue;
  if(!Number.isSafeInteger(seq)||seq<0||!Number.isFinite(date)||!Number.isFinite(duration)||duration<=0||duration>30)return null;
  let url;try{url=new URL(line,base);}catch(_){return null;}
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.hash||url.href.length>4096||!/\.ts$/i.test(url.pathname))return null;
  rows.push({seq:seq+rows.length,url:url.href,date,duration});date+=duration*1000;duration=null;
 }
 if(rows.length<3||rows.length>40||!Number.isInteger(target)||target<1||target>30||!Number.isInteger(version)||version<1||version>7)return null;
 return {rows,target,version};
}
function alignedRows(a,b){
 const index=new Map(a.rows.map(r=>[r.seq,r])),overlap=b.rows.filter(r=>index.has(r.seq));
 return overlap.length>=2&&overlap.every(r=>{const other=index.get(r.seq);return Math.abs(r.date-other.date)<=150&&Math.abs(r.duration-other.duration)<=.15;});
}
function adaptiveManifest(state,parsed){
 const old=state.history;
 const latest=parsed.rows.at(-1).seq;
 if(state.first!==undefined&&parsed.rows[0].seq<state.first)return null;
 if(old.size&&latest<state.highest)return null;
 if(old.size&&parsed.rows[0].seq>state.highest+1)return null;
 for(const r of parsed.rows){const prior=old.get(r.seq);if(prior&&(Math.abs(prior.date-r.date)>150||Math.abs(prior.duration-r.duration)>.15))return null;}
 const rows=parsed.rows.map(r=>old.get(r.seq)||r);
 for(const r of rows)old.set(r.seq,r);
 state.highest=Math.max(state.highest,latest);
 while(old.size>80)old.delete(old.keys().next().value);
 const first=rows[0].seq;state.first=first;
 // Every actual switch is represented as a discontinuity at the first
 // newly advertised segment. Keep the sequence count when it ages out.
 const disc=state.boundaries.filter(n=>n<first).length+state.retired;
 const lines=["#EXTM3U","#EXT-X-VERSION:"+Math.max(3,parsed.version),"#EXT-X-TARGETDURATION:"+parsed.target,"#EXT-X-MEDIA-SEQUENCE:"+first,"#EXT-X-DISCONTINUITY-SEQUENCE:"+disc,"#EXT-X-INDEPENDENT-SEGMENTS"];
 for(const r of rows){if(state.boundaries.includes(r.seq))lines.push("#EXT-X-DISCONTINUITY");lines.push("#EXT-X-PROGRAM-DATE-TIME:"+new Date(r.date).toISOString(),"#EXTINF:"+r.duration.toFixed(6)+",",r.url);}
 const expired=state.boundaries.filter(n=>n<first).length;state.retired+=expired;state.boundaries=state.boundaries.filter(n=>n>=first);
 return lines.join("\n")+"\n";
}
function chooseTVVariant(text,entry,base){
 if(!entry.streamPolicy||entry.streamPolicy.quality==="source")return text;
 const lines=text.split(/\r?\n/),variants=[];
 for(let i=0;i<lines.length;i++){
  if(!/^#EXT-X-STREAM-INF:/i.test(lines[i].trim()))continue;
  let end=i+1;while(end<lines.length&&!lines[end].trim())end++;
  if(end>=lines.length||lines[end].trim().startsWith("#"))return text;
  const tag=lines[i],bandwidth=Number(/(?:^|[:,])BANDWIDTH=(\d+)/i.exec(tag)?.[1]),height=Number(/(?:^|[:,])RESOLUTION=\d+x(\d+)/i.exec(tag)?.[1])||0;
  if(!bandwidth)return text;
  let absolute;try{absolute=new URL(lines[end].trim(),base);}catch(_){return text;}
  const codecs=/CODECS="([^"]+)"/i.exec(tag)?.[1]||"";
  variants.push({i,end,url:lines[end].trim(),absolute:absolute.href,bandwidth,height,codecs,external:/[, :]AUDIO=|[, :]VIDEO=|[, :]SUBTITLES=/i.test(tag),avc:/CODECS="[^"]*avc[13]/i.test(tag)});
 }
 if(variants.length<2)return text;
 const policy=entry.streamPolicy,cap=policy.quality==="auto"?(entry.measuredBps?Math.max(350000,Math.min(5000000,entry.measuredBps*.65)):3500000)/(1.6**policy.level):Infinity;
 const maxHeight=policy.quality==="auto"?Infinity:Number(policy.quality);
 let pool=variants.filter(v=>(!v.height||v.height<=maxHeight)&&v.bandwidth<=cap);
 if(!pool.length)pool=[...variants].sort((a,b)=>a.bandwidth-b.bandwidth).slice(0,1);
 const avc=pool.filter(v=>v.avc);if(avc.length)pool=avc;
 const chosen=variants.find(v=>v.url===entry.variantLock)||pool.sort((a,b)=>b.bandwidth-a.bandwidth)[0];
 entry.variantLock=chosen.url;
 if(!entry.adaptive&&policy.quality==="auto"&&/^#EXT-X-INDEPENDENT-SEGMENTS\s*$/mi.test(text)&&chosen.avc&&!chosen.external&&chosen.codecs&&/mp4a\./i.test(chosen.codecs)){
  const eligible=variants.filter(v=>!v.external&&v.codecs===chosen.codecs&&v.height>0&&v.bandwidth>0&&v.bandwidth<30000000).slice(0,12);
  if(eligible.length>1&&eligible.includes(chosen)){
   entry.adaptive={id:randomBytes(12).toString("hex"),masterURL:chosen.absolute,current:chosen,variants:eligible,history:new Map(),highest:-1,boundaries:[],retired:0,checkedAt:0,switchedAt:Date.now(),switches:0,enabled:true,pending:null,last:null,highSamples:0,sampleRevision:-1};
  }
 }
 if(!entry.adaptive||entry.adaptive.switches===0){entry.selectedBitrate=chosen.bandwidth;entry.selectedHeight=chosen.height;}
 const remove=new Set();for(const v of variants)if(v!==chosen)for(let i=v.i;i<=v.end;i++)remove.add(i);
 return lines.filter((_,i)=>!remove.has(i)).join("\n");
}
function expandTVHlsVariables(text,entry){
  // HLS #EXT-X-DEFINE values are data substitutions, not script execution.
  // IMPORT values from the same origin's master playlist are retained for
  // child playlists. Unknown variables fail visibly instead of making
  // bogus segment URLs and retrying indefinitely.
  const definitions=entry.hlsVariables??new Map();
  entry.hlsVariables=definitions;
  const lines=[];
  for(const line of text.split(/\r?\n/)){
    if(/^#EXT-X-CONTENT-STEERING:/i.test(line.trim()))continue;
    if(/^#EXT-X-DEFINE:/i.test(line.trim())){
      const pick=name=>new RegExp("(?:^|[:,])"+name+'="([^"]{1,2048})"',"i").exec(line)?.[1];
      const name=pick("NAME"),value=pick("VALUE"),imported=pick("IMPORT");
      if(name&&value!==undefined&&/^[a-zA-Z0-9_-]{1,64}$/.test(name)){
        if(definitions.size>=32&&!definitions.has(name))throw Error("Too many HLS variables");
        definitions.set(name,value);
      }else if(!imported||!definitions.has(imported))throw Error("Unsupported imported HLS variable");
      continue;
    }
    lines.push(line.replace(/\{\$([a-zA-Z0-9_-]+)\}/g,(_,key)=>{
      if(!definitions.has(key))throw Error("Undefined HLS variable");
      return definitions.get(key);
    }));
  }
  return lines.join("\n");
}
function rewriteHLS(text,base,entry,token,port){
  if(!/^\uFEFF?#EXTM3U(?:\r?\n|$)/.test(text)||!/#EXT-X-/i.test(text))throw Error("Unsupported HLS manifest");
  text=expandTVHlsVariables(text,entry);
  text=chooseTVVariant(text,entry,base);
  entry.parts??=new Map();entry.partKeys??=new Map();
  const sequenceTag=/^#EXT-X-MEDIA-SEQUENCE:(\d+)\s*$/m.exec(text);let mediaSequence=sequenceTag?Number(sequenceTag[1]):null;
  if(!Number.isSafeInteger(mediaSequence))mediaSequence=null;
  function ref(raw,kind,sequence=null){
    const url=new URL(raw,base);
    if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.hash||url.href.length>4096)throw Error("Unsafe HLS URL");
    const ext=/\.(m3u8|m3u|ts|m4s|mp4|aac|ac3|mp3|vtt|webvtt|key|m4a|cmfv|cmfa)$/i.exec(url.pathname)?.[1]?.toLowerCase();
    const suffix=kind==="playlist"?"m3u8":kind==="key"?"key":kind==="init"?(ext||"mp4"):(ext||(/#EXT-X-MAP:/i.test(text)?"m4s":"ts"));
    const adaptive=kind==="playlist"&&entry.adaptive?.masterURL===url.href?entry.adaptive:null;
    const key=adaptive?"adaptive "+adaptive.id:kind+" "+url.href+(sequence!==null?" seq="+sequence:"");
    let id=entry.partKeys.get(key);
    if(!id){
      while(entry.parts.size>=4096){const first=entry.parts.keys().next().value;const old=entry.parts.get(first);entry.parts.delete(first);entry.partKeys.delete(old.key);}
      id=randomBytes(12).toString("hex");entry.parts.set(id,{url,kind,key,suffix,...(adaptive?{adaptiveId:adaptive.id}:{})});entry.partKeys.set(key,id);
    }
    return "http://127.0.0.1:"+port+"/hls/"+token+"/"+id+"."+suffix;
  }
  let variant=false;
  return text.split(/\r?\n/).map(line=>{
    const trimmed=line.trim();if(!trimmed)return line;
    if(!trimmed.startsWith("#")){const kind=variant?"playlist":"segment";variant=false;const sequence=kind==="segment"&&mediaSequence!==null?mediaSequence++:null;return ref(trimmed,kind,sequence);}
    if(/^#EXT-X-STREAM-INF:/i.test(trimmed))variant=true;
    if(!/^#EXT-X-/i.test(trimmed))return line;
    if(/(?:^|[:,])\s*(?:[A-Z0-9-]*URI)\s*=/i.test(trimmed)){
      const kind=/^#EXT-X-(?:KEY|SESSION-KEY):/i.test(trimmed)?"key":/^#EXT-X-MAP:/i.test(trimmed)?"init":/^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|RENDITION-REPORT):/i.test(trimmed)?"playlist":"segment";
      const rewritten=trimmed.replace(/([:,]\s*(?:[A-Z0-9-]*URI)\s*=\s*)"([^"]+)"/gi,(_,prefix,value)=>prefix+'"'+ref(value,kind)+'"');
      if([...rewritten.matchAll(/(?:^|[:,])\s*(?:[A-Z0-9-]*URI)\s*=([^,]*)/gi)].some(m=>!m[1].trimStart().startsWith('"')))throw Error("Unquoted HLS URI");
      return rewritten;
    }
    return line;
  }).join("\n");
}
// Retry an idempotent segment/playlist request only before sending bytes
// downstream. Do not retry denied, missing or rate-limited sources, or
// attempt to replay an already partially delivered response.
async function openTVResource(entry,resource,options){
 const url=(resource?.url||entry.url).href,deadline=Date.now()+16000;
 const retryable=options.method==="GET"&&["playlist","segment","init"].includes(resource?.kind);
 for(let attempt=0;attempt<2;attempt++){
  if(options.signal?.aborted)throw Error("Stream aborted");
  let result;
  try{
   result=await followStream(url,entry.lan||null,{...options,headers:entry.httpHeaders,timeout:retryable?Math.min(7000,Math.max(1000,deadline-Date.now())):25000});
  }catch(error){
   if(!retryable||attempt||options.signal?.aborted||Date.now()+1000>=deadline||!/timed out|ECONNRESET|EPIPE|ETIMEDOUT|EAI_AGAIN|socket hang up/i.test(String(error?.message||"")+" "+String(error?.code||"")))throw error;
  }
  if(result&&(!retryable||attempt||Date.now()+1000>=deadline||![408,500,502,503,504].includes(result.reply.statusCode)))return result;
  result?.reply.destroy();entry.segmentRetries=(entry.segmentRetries||0)+1;
  await new Promise(resolve=>setTimeout(resolve,350));
 }
 throw Error("Stream connection failed");
}
async function fetchAdaptivePlaylist(entry,variant,opts){
 const {reply,url}=await followStream(variant.absolute,entry.lan||null,{...opts,headers:entry.httpHeaders,method:"GET",timeout:6000});
 if(reply.statusCode!==200){reply.destroy();throw Error("HLS variant unavailable");}
 const raw=(await boundedBody(reply,256*1024)).toString("utf8");
 return {raw,base:url,parsed:parseAlignedLive(raw,url)};
}
async function adaptivePlaylist(entry,state,opts){
 if(state.last&&Date.now()-state.last.at<900)return state.last;
 if(state.pending)return state.pending;
 const task=(async()=>{
  const current=await fetchAdaptivePlaylist(entry,state.current,opts);
  const output=(raw,base)=>({raw,base,at:Date.now()});
  if(!state.enabled||!current.parsed){
   state.enabled=false;
   if(state.switches)throw Error("Adaptive timeline changed");
   return output(current.raw,current.base);
  }
  let parsed=current.parsed;
  const now=Date.now(),rate=entry.measuredBps||0,level=entry.streamPolicy?.level||0;
  // Do not switch on a single sample, and never upshift immediately after
  // a stall. Downshift sooner; upshift only after sustained headroom.
  if(state.sampleRevision!==(entry.sampleRevision||0)){state.sampleRevision=entry.sampleRevision||0;if(rate>state.current.bandwidth*2.1)state.highSamples++;else state.highSamples=0;}
  if((entry.sampleRevision||0)>=3&&rate>0&&now-state.checkedAt>6000&&now-state.switchedAt>15000&&state.highest>=0){
   const down=rate<state.current.bandwidth*1.3,up=state.highSamples>=5&&now-state.switchedAt>45000;
   const cap=rate*(down?0.70:0.55)/(1.25**level),ordered=[...state.variants].sort((a,b)=>a.bandwidth-b.bandwidth);
   const next=ordered.filter(v=>v.bandwidth<=cap).at(-1)||ordered[0];
   if((down&&next.bandwidth<state.current.bandwidth||up&&next.bandwidth>state.current.bandwidth)&&next!==state.current){
    state.checkedAt=now;
    try{
     const candidate=await fetchAdaptivePlaylist(entry,next,opts);
     const firstNew=state.highest+1;
     if(candidate.parsed&&candidate.parsed.target===parsed.target&&alignedRows(parsed,candidate.parsed)&&candidate.parsed.rows.some(r=>r.seq===firstNew)&&candidate.parsed.rows[0].seq<=firstNew&&candidate.parsed.rows.every(r=>{const old=state.history.get(r.seq);return !old||Math.abs(old.date-r.date)<=150&&Math.abs(old.duration-r.duration)<=.15;})){
      state.boundaries.push(firstNew);state.current=next;state.switches++;state.switchedAt=now;state.highSamples=0;parsed=candidate.parsed;
      entry.selectedBitrate=next.bandwidth;entry.selectedHeight=next.height;
     }
    }catch(_){/* Retain current rendition. The main request stays valid. */}
   }
  }
  const raw=adaptiveManifest(state,parsed);
  if(!raw){state.enabled=false;if(state.switches)throw Error("Adaptive timeline changed");return output(current.raw,current.base);}
  return output(raw,current.base);
 })();
 state.pending=task;
 try{const result=await task;state.last=result;return result;}finally{if(state.pending===task)state.pending=null;}
}
// Explicit receive-only IPv4 UDP/RTP MPEG-TS input. No arbitrary native
// FFmpeg networking or remote session description is permitted. The browser
// and FFmpeg see only the existing private tokenized HTTP proxy.
function datagramAddress(value){
 if(typeof value!=="string"||value.length>100)throw Error("Invalid datagram stream");
 const m=/^(udp|rtp):\/\/@?(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})\/?$/i.exec(value.trim());
 if(!m)throw Error("Use a numeric IPv4 receiver address and port");
 const octets=m[2].split(".").map(Number),host=octets.join("."),port=Number(m[3]);
 if(octets.some(n=>n>255)||port<1024||port>65535)throw Error("Invalid datagram receiver");
 const multicast=octets[0]>=224&&octets[0]<=239;
 if(multicast&&octets[0]===224&&octets[1]===0&&octets[2]===0)throw Error("Reserved multicast group");
 const interfaces=Object.values(require("node:os").networkInterfaces()).flat().filter(x=>x&&x.family==="IPv4"&&!x.internal);
 if(!multicast&&host!=="0.0.0.0"&&!interfaces.some(x=>x.address===host))throw Error("Use a local interface or multicast group");
 return {protocol:m[1].toLowerCase(),host,port,multicast};
}
function datagramPayload(packet,rtp){
 let data=packet;
 if(rtp){
  if(packet.length<12||(packet[0]>>6)!==2||(packet[1]&127)!==33)return null;
  let start=12+4*(packet[0]&15),end=packet.length;
  if(start>end)return null;
  if(packet[0]&16){if(start+4>end)return null;start+=4+4*packet.readUInt16BE(start+2);}
  if(packet[0]&32){const padding=packet[end-1];if(!padding)return null;end-=padding;}
  if(start>=end)return null;data=packet.subarray(start,end);
 }
 if(!data.length||data.length%188!==0)return null;
 for(let i=0;i<data.length;i+=188)if(data[i]!==0x47)return null;
 return data;
}
// Bounded receive-side RTP MPEG-TS reorder window. Never mix senders or
// SSRCs; sequence numbers wrap at 65536. No RTCP or retransmission implied.
function createRTPReorder(emit,{windowSize=32,waitMs=80,sourceIdleMs=2000}={}){
 let sender=null,ssrc=null,lastAt=0,expected=null,gapAt=null;
 const pending=new Map();let lost=0,duplicates=0,ignored=0;
 const distance=(a,b)=>(a-b+65536)&65535;
 function drain(now){
  while(pending.has(expected)){const p=pending.get(expected);pending.delete(expected);emit(p,now);expected=(expected+1)&65535;}
  gapAt=pending.size?(gapAt??now):null;
 }
 function skip(now){
  if(!pending.size)return;
  let nearest=null,best=65536;for(const n of pending.keys()){const d=distance(n,expected);if(d<best){best=d;nearest=n;}}
  if(nearest!==null){lost+=best;expected=nearest;gapAt=null;drain(now);}
 }
 function tick(now){if(gapAt!==null&&now-gapAt>=waitMs)skip(now);}
 function push(seq,source,id,data,now){
  if(sender===null||now-lastAt>=sourceIdleMs){sender=source;ssrc=id;expected=seq;pending.clear();gapAt=null;}
  if(sender!==source||ssrc!==id){ignored++;return;}
  let d=distance(seq,expected);
  if(d>=32768||pending.has(seq)){duplicates++;return;}
  lastAt=now;
  while(d>=windowSize&&pending.size){skip(now);d=distance(seq,expected);if(d>=32768){duplicates++;return;}}
  if(d>=windowSize){lost+=d;expected=seq;gapAt=null;}
  pending.set(seq,data);drain(now);
  if(pending.size>=windowSize-1)skip(now);
 }
 return {push,tick,stats:()=>({lost,duplicates,ignored})};
}

function serveDatagram(req,res,entry){
 if(req.method==="HEAD"){res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store","Access-Control-Allow-Origin":"null"});res.end();return;}
 if(req.headers.range&&!/^bytes=0-$/.test(req.headers.range)){res.writeHead(416);res.end();return;}
 if(networkClients.size>=12||entry.clients.size>=2){res.writeHead(503);res.end();return;}
 const spec=entry.datagram;let receiver=entry.receiver;
 if(!receiver){
  const socket=netUDP.createSocket({type:"udp4",reuseAddr:true});
  receiver={socket,subscribers:new Set(),closed:false};entry.receiver=receiver;
  let reorderTimer=null;
  const stop=()=>{if(receiver.closed)return;receiver.closed=true;clearInterval(reorderTimer);if(entry.receiver===receiver)entry.receiver=null;try{socket.close();}catch(_){};};
  receiver.stop=stop;
  socket.on("error",()=>{entry.failure="connection";for(const client of [...receiver.subscribers])client.destroy();stop();});
  const deliver=(data,now)=>{
   entry.failure=null;
   entry.datagramBytes=(entry.datagramBytes||0)+data.length;
   if(!entry.datagramSampleAt)entry.datagramSampleAt=now;
   if(now-entry.datagramSampleAt>=2000){entry.measuredBps=Math.round(entry.datagramBytes*8000/(now-entry.datagramSampleAt));entry.datagramSampleAt=now;entry.datagramBytes=0;}
   for(const client of receiver.subscribers)client.packet(data,now);
  };
  const reorder=spec.protocol==="rtp"?createRTPReorder(deliver):null;
  let priorLost=0;
  const updateLoss=()=>{if(!reorder)return;const n=reorder.stats().lost;entry.datagramDrops=(entry.datagramDrops||0)+n-priorLost;priorLost=n;};
  if(reorder){reorderTimer=setInterval(()=>{reorder.tick(Date.now());updateLoss();},20);reorderTimer.unref?.();}
  socket.on("message",(packet,remote)=>{
   const data=datagramPayload(packet,!!reorder);if(!data)return;
   const now=Date.now();
   if(reorder){reorder.push(packet.readUInt16BE(2),remote.address+":"+remote.port,packet.readUInt32BE(8),data,now);updateLoss();}else deliver(data,now);
  });
  try{socket.bind(spec.port,spec.multicast?"0.0.0.0":spec.host,()=>{
   if(receiver.closed)return;
   try{if(spec.multicast)socket.addMembership(spec.host);socket.setRecvBufferSize(512*1024);}
   catch(_){entry.failure="connection";for(const client of [...receiver.subscribers])client.destroy();stop();}
  });}catch(_){entry.failure="connection";stop();res.writeHead(502);res.end();return;}
 }
 let last=Date.now(),closed=false,blocked=false;
 const client={
  packet(data,now){
   if(closed||res.destroyed)return;
   last=now;
   if(blocked){entry.datagramDrops=(entry.datagramDrops||0)+1;return;}
   if(!res.headersSent)res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store","Access-Control-Allow-Origin":"null","X-Content-Type-Options":"nosniff"});
   blocked=!res.write(data);
  },
  destroy(){
   if(closed)return;closed=true;clearInterval(timer);receiver.subscribers.delete(client);entry.clients.delete(client);networkClients.delete(client);
   if(!receiver.subscribers.size)receiver.stop();
   if(!res.destroyed&&!res.writableEnded){if(!res.headersSent)res.writeHead(502,{"Cache-Control":"no-store"});res.end();}
  }
 };
 const timer=setInterval(()=>{if(Date.now()-last>15000){entry.failure="timeout";client.destroy();}},1000);
 receiver.subscribers.add(client);entry.clients.add(client);networkClients.add(client);
 res.on("drain",()=>{blocked=false;});res.once("close",()=>client.destroy());res.once("error",()=>client.destroy());
}
// RFC 2974 SAPv1, IPv4, plain SDP only. Accept a single static PT33
// multicast MPEG-TS stream; never pass arbitrary SDP to FFmpeg.
function sapAnnouncement(packet){
 if(!Buffer.isBuffer(packet)||packet.length<8||packet.length>8192||packet[0]!==0x20)return null;
 const start=8+packet[1]*4;if(start>=packet.length)return null;
 let payload=packet.subarray(start);
 if(!payload.subarray(0,2).equals(Buffer.from("v="))){
  const zero=payload.indexOf(0);
  if(zero<0||payload.subarray(0,zero).toString("ascii")!=="application/sdp")return null;
  payload=payload.subarray(zero+1);
 }
 const sdp=payload.toString("utf8").replace(/\0$/,"");
 if(/[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/.test(sdp))return null;
 const lines=sdp.split(/\r?\n/).filter(Boolean);
 if(lines.length>128||lines.some(l=>l.length>1024)||lines[0]!=="v=0")return null;
 const media=lines.map((l,i)=>l.startsWith("m=")?i:-1).filter(i=>i>=0);
 if(media.length!==1)return null;
 const index=media[0],m=/^m=(?:video|audio) ([0-9]{1,5}) RTP\/AVP 33$/.exec(lines[index]);
 if(!m)return null;
 if(lines.some(l=>/^a=(?:source-filter:|crypto:|key-mgmt:|rtcp:|rtcp-mux|inactive|recvonly)|^k=|^a=rtpmap:33 (?!MP2T\/90000$)/i.test(l)))return null;
 const session=lines.slice(0,index),section=lines.slice(index+1);
 const connections=section.filter(l=>l.startsWith("c=")),defaults=session.filter(l=>l.startsWith("c="));
 if(connections.length>1||defaults.length>1)return null;
 const c=/^c=IN IP4 ([0-9]{1,3}(?:\.[0-9]{1,3}){3})(?:\/[0-9]{1,3}(?:\/1)?)?$/.exec(connections[0]||defaults[0]||"");
 if(!c)return null;
 let spec;try{spec=datagramAddress("rtp://"+c[1]+":"+m[1]);}catch(_){return null;}
 if(!spec.multicast)return null;
 const name=(session.find(l=>l.startsWith("s="))||"s=").slice(2).trim().slice(0,160);
 const address="rtp://"+spec.host+":"+spec.port;
 return {name:name||address,address};
}
// Import the same bounded, static-PT33 multicast MPEG-TS SDP sessions that
// SAP discovery already understands. No new protocol decoder or arbitrary
// file/URL access is created; invalid/active/credentialed SDP is rejected.
function importedSDPSession(text){
 if(typeof text!=="string"||text.length>8000)return null;
 const payload=Buffer.from(text,"utf8");
 if(payload.length>8000)return null;
 const header=Buffer.alloc(8);header[0]=0x20;
 return sapAnnouncement(Buffer.concat([header,payload]));
}
let sapScan=null;
function discoverSAP(){
 if(sapScan)return sapScan;
 const task=new Promise((resolve,reject)=>{
  const socket=netUDP.createSocket({type:"udp4",reuseAddr:true}),rows=new Map();
  let finished=false,packets=0;
  const finish=error=>{if(finished)return;finished=true;clearTimeout(timer);try{socket.close();}catch(_){};if(error)reject(error);else resolve([...rows.values()]);};
  const timer=setTimeout(()=>finish(),12000);
  socket.on("error",finish);
  socket.on("message",packet=>{
   if(finished||++packets>4096){if(!finished)finish();return;}
   const row=sapAnnouncement(packet);if(!row)return;
   if(!rows.has(row.address))rows.set(row.address,row);
   if(rows.size>=128)finish();
  });
  try{socket.bind(9875,"0.0.0.0",()=>{
   if(finished){try{socket.close();}catch(_){};return;}
   try{socket.addMembership("224.2.127.254");}catch(error){finish(error);}
  });}catch(error){finish(error);}
 });
 sapScan=task;task.then(()=>{if(sapScan===task)sapScan=null;},()=>{if(sapScan===task)sapScan=null;});
 return task;
}
async function grantDatagram(value){
 const datagram=datagramAddress(value);
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const port=await startNetworkProxy(),token=randomBytes(24).toString("hex");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 networkGrants.set(token,{datagram,clients:new Set()});
 return {token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:datagram.protocol};
}

// A locally scanned and persisted DVB service is authorized by its tuner and
// channel number. Never accept frontend paths, raw frequencies or PIDs from UI.
async function grantAtsc(value,web,previewEpoch=null){
  const match=/^(adapter\d{1,4}\/frontend\d{1,4})\|(\d{1,4}\.\d{1,4})$/.exec(value);
  if(!match||!atscStreamReady())throw Error("Updated ATSC stream helper unavailable");
  const [,device,number]=match;
  const saved=await runAtsc("cached",device,web);
  const service=saved.channels.find(row=>row?.number===number&&Number.isInteger(row.program)&&row.program>0&&
    typeof row.frequency==="string"&&/^\d{7,10}$/.test(row.frequency));
  if(!service)throw Error("ATSC channel not scanned or missing service metadata; scan antenna first");
  const tuners=await listLocalTVTuners();
  const matched=tuners.some(t=>"adapter"+t.adapter+"/frontend"+t.frontend===device&&t.accessible);
  if(!matched)throw Error("ATSC tuner permissions or device unavailable");
  const port=await startNetworkProxy();
  if(networkGrants.size>=256)throw Error("Media grant limit reached");
  if(previewEpoch!==null&&(previewEpoch!==metroPreviewEpoch||activePage!=="library"||atscJob||[...networkGrants.values()].some(e=>e.atsc?.device===device)))throw Error("Antenna busy or preview cancelled");
  // The 955Q has one frontend. Switching channels must relinquish the old tune.
  for(const [oldToken,entry] of networkGrants)if(entry.atsc?.device===device)dropTVGrant(oldToken);
  const token=randomBytes(24).toString("hex");
  networkGrants.set(token,{atsc:{device,number,process:null,response:null},clients:new Set()});
  return {token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"atsc"};
}
// Harvest the PSIP guide from the already tuned multiplex. Unlike a full
// guide refresh, this never retunes or interrupts the playing station.
const atscGuideJobs=new Map(),atscGuideSeen=new Map();
function stopAtscLiveGuide(device){
  const task=atscGuideJobs.get(device);
  if(task){atscGuideJobs.delete(device);try{task.kill("SIGTERM");}catch(_){}}
}
function collectAtscLiveGuide(source,stream,token,cache){
  const key=source.device+"|"+source.number.split(".")[0];
  if(atscJob||atscGuideJobs.has(source.device)||Date.now()-(atscGuideSeen.get(key)||0)<15*60*1000)return;
  if(source.process!==stream||!networkGrants.has(token))return;
  atscGuideSeen.set(key,Date.now());
  let child;
  try{child=spawn(atscBinary(),["guide-live",source.device,cache,source.number],
    {stdio:["ignore","pipe","pipe"],shell:false});}
  catch(_){return;}
  atscGuideJobs.set(source.device,child);
  child.stdout.resume(); // PSIP is persisted by the helper; no large IPC copy.
  let detail="";
  child.stderr.on("data",chunk=>{detail=(detail+chunk.toString("utf8")).slice(-1000);});
  child.once("error",()=>{if(atscGuideJobs.get(source.device)===child)atscGuideJobs.delete(source.device);});
  child.once("close",code=>{
    if(atscGuideJobs.get(source.device)===child)atscGuideJobs.delete(source.device);
    if(code!==0&&detail)console.warn("DK Kinehall live ATSC guide:",detail.trim().slice(-240));
  });
}
// Save the selected MPEG transport stream as received from the tuner.
 // No screen, mouse, player controls or second tuner process is captured.
let atscRecording=null;
function endAtscRecording(token=null,reason=""){
 const r=atscRecording;
 if(!r||(token&&r.token!==token))return null;
 atscRecording=null;
 if(r.reconnectTimer)clearTimeout(r.reconnectTimer);
 let error="";
 try{fs.fsyncSync(r.fd);}catch(e){error=String(e.message||e);}
 try{fs.closeSync(r.fd);}catch(e){error=String(e.message||e);}
 let name="",bytes=r.bytes;
 if(!bytes){
  try{fs.unlinkSync(r.temp);}catch(_){}
 }else if(!error){
  try{fs.linkSync(r.temp,r.dest);fs.unlinkSync(r.temp);name=path.basename(r.dest);}
  catch(e){error=String(e.message||e);}
 }
 const result={name,bytes,reason:reason||error,partial:!!error};
 if(installedWindow()&&activePage==="player"){
  try{player.webContents.send("dk-live-tv:atsc-recording-end",{token:r.token,...result});}catch(_){}
 }
 return result;
}
function saveAtscPacket(token,stream,chunk){
 const r=atscRecording;
 if(!r||r.token!==token||networkGrants.get(token)?.atsc?.process!==stream)return;
 if(r.reconnectTimer){clearTimeout(r.reconnectTimer);r.reconnectTimer=null;}
 try{
  let offset=0;
  while(offset<chunk.length){
   const count=fs.writeSync(r.fd,chunk,offset,chunk.length-offset,null);
   if(count<=0)throw Error("Antenna recording write stopped");
   offset+=count;
  }
  r.bytes+=chunk.length;
 }catch(e){endAtscRecording(token,"Recording interrupted: "+String(e.message||e).slice(0,130));}
}
function serveAtsc(req,res,entry,token){
  const source=entry.atsc;
  if(!source||!atscStreamReady()||atscJob||!networkGrants.has(token)){
    res.writeHead(503,{"Cache-Control":"no-store"});return res.end();
  }
  const headers={"Content-Type":"video/mp2t","Access-Control-Allow-Origin":"null",
    "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  if(req.method==="HEAD"){res.writeHead(200,headers);return res.end();}
  // Multiple decoder probes are possible. Keep one stream per physical tuner.
  if(source.response&&!source.response.destroyed)source.response.destroy();
  if(source.process)source.process.kill("SIGTERM");
  const cache=path.join(app.getPath("userData"),"atsc-v1",source.device.replace("/","-"));
  let child;
  try{child=spawn(atscBinary(),["stream",source.device,cache,source.number],
       {stdio:["ignore","pipe","pipe"],shell:false});}
  catch(_){res.writeHead(502,headers);return res.end();}
  source.process=child;source.response=res;entry.clients.add(res);networkClients.add(res);
  let bytes=0,ended=false,stderr="",guideScheduled=false,guideTimer=null;
  const fail=()=>{
    if(res.destroyed||res.writableEnded)return;
    const reason=(stderr.trim().split(/\r?\n/).filter(Boolean).at(-1)||"ATSC signal/tune/stream error").slice(0,250);
    entry.failure=reason;
    if(installedWindow()&&activePage==="player"){
      try{player.webContents.send("dk-live-tv:atsc-error",{token,reason});}catch(_){}
    }
    if(!res.headersSent)res.writeHead(502,{"Cache-Control":"no-store"});
    res.end();
  };
  const startup=setTimeout(()=>{if(!bytes){entry.failure="ATSC tune timed out or no signal";child.kill("SIGTERM");fail();}},18000);
  const cleanup=()=>{
    if(ended)return;ended=true;clearTimeout(startup);clearTimeout(guideTimer);
    if(source.process===child){
      stopAtscLiveGuide(source.device);
      // Permit a brief same-channel decoder reconnect without truncating
      // the recording. Newly streamed packets append to the same .ts file.
      const active=atscRecording;
      if(active?.token===token&&!active.reconnectTimer)
        active.reconnectTimer=setTimeout(()=>{
          if(atscRecording===active&&!source.process)
            endAtscRecording(token,"Antenna signal ended");
        },5000);
    }
    entry.clients.delete(res);networkClients.delete(res);
    if(source.process===child){source.process=null;source.response=null;}
    if(child.exitCode===null&&!child.killed)child.kill("SIGTERM");
  };
  child.stdout.on("data",chunk=>{
    if(res.destroyed)return;
    saveAtscPacket(token,child,chunk);
    bytes+=chunk.length;
    if(!guideScheduled){
      guideScheduled=true;
      guideTimer=setTimeout(()=>collectAtscLiveGuide(source,child,token,cache),6000);
    }
    if(!res.headersSent)res.writeHead(200,headers);
    if(!res.write(chunk))child.stdout.pause();
  });
  res.on("drain",()=>child.stdout.resume());
  child.stderr.on("data",chunk=>{stderr=(stderr+chunk.toString("utf8")).slice(-1024);});
  child.once("error",()=>{fail();cleanup();});
  child.once("close",code=>{
    if(code!==0||!bytes)fail();
    else if(!res.destroyed&&!res.writableEnded)res.end();
    cleanup();
  });
  res.once("close",cleanup);
}

async function serveNetwork(req,res){
  if((req.url||"").startsWith("/metro-preview/"))return serveMetroPreview(req,res);
  if((req.url||"").startsWith("/iptv-compatible/"))return serveCompatibleIPTV(req,res);
  if((req.url||"").startsWith("/metro-tile/"))return serveMetroTile(req,res);
  if((req.url||"").startsWith("/voiceover/"))return serveVoiceover(req,res);
  if(serveBuffer(req,res))return;
  const root=/^\/media\/([a-f0-9]{48})(?:\.m3u8|\.webm)?$/.exec(req.url||"");
  const part=/^\/hls\/([a-f0-9]{48})\/([a-f0-9]{24})\.([a-z0-9]+)$/.exec(req.url||"");
  const token=(root||part)?.[1],entry=token&&networkGrants.get(token);
  const resource=part&&entry?.parts?.get(part[2]);
  const fail=(status=404)=>{if(!res.headersSent)res.writeHead(status,{"Cache-Control":"no-store"});res.end();};
  if(!entry||((req.url||"").endsWith(".webm")&&!entry.virtual)||(part&&(!resource||resource.suffix!==part[3]))||!["GET","HEAD"].includes(req.method)||networkClients.size>=12)return fail();
  if(entry.rtsp||entry.rtmp||entry.dash||entry.mms||entry.transfer)return fail();
  // Torrent playback is a narrow bridge to Kinehall's own native P2P helper.
  // The helper supplies a 127.0.0.1:/stream endpoint; renderer callers never
  // select arbitrary localhost ports. Preserve HTTP byte-range seeking.
  if(entry.torrentStream){
    if(!root)return fail();
    const requestedRange=req.headers.range;
    if(requestedRange&&!/^bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})$/.test(requestedRange))return fail(416);
    const headers=requestedRange?{Range:requestedRange}:{};
    const upstream=netHTTP.request(entry.torrentStream,{method:req.method,headers,agent:false},reply=>{
      if(![200,206,416].includes(reply.statusCode)){reply.destroy();return fail(502);}
      const safe={"Cache-Control":"no-store","Access-Control-Allow-Origin":"null","Accept-Ranges":"bytes"};
      for(const [key,name] of [["content-length","Content-Length"],["content-range","Content-Range"],["content-type","Content-Type"]]){
        const value=reply.headers[key];
        if(typeof value!=="string")continue;
        if(key==="content-length"&&!/^\d{1,18}$/.test(value))continue;
        if(key==="content-range"&&!/^bytes (?:\d{1,18}-\d{1,18}\/\d{1,18}|\*\/\d{1,18})$/.test(value))continue;
        if(key==="content-type"&&!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(value))continue;
        safe[name]=value;
      }
      res.writeHead(reply.statusCode,safe);
      if(req.method==="HEAD"){reply.destroy();return res.end();}
      reply.pipe(res);
    });
    networkClients.add(upstream);entry.clients.add(upstream);
    upstream.once("close",()=>{networkClients.delete(upstream);entry.clients.delete(upstream);});
    upstream.once("error",()=>{if(!res.headersSent)fail(502);else res.destroy();});
    upstream.setTimeout(120000,()=>upstream.destroy(Error("Torrent stream timed out")));
    res.once("close",()=>upstream.destroy());
    upstream.end();return;
  }
  // Virtual TV grants are created exclusively from Kinehall-owned channel IDs.
  // Never relax normal LAN address checks or proxy arbitrary localhost URLs.
  if(entry.virtual){
    if(!root)return fail();
    const fast=(req.url||"").endsWith(".webm")&&!!entry.virtualId;const target=new URL(entry.virtual);if(fast)target.searchParams.set("format","webm");
    const upstream=netHTTP.request(target,{method:req.method,agent:false,headers:{"X-DK-Virtual-Token":token}},reply=>{
      if(reply.statusCode!==200){entry.failure=reply.statusCode===404||reply.statusCode===410?"offline":"upstream";reply.destroy();return fail(502);}
      // The owned virtual-TV server already knows the actual encoded format.
      // Never consult install()-scoped channel state from this HTTP callback.
      if(res.destroyed||res.writableEnded){reply.destroy();return;}
      const mime=String(reply.headers?.["content-type"]||"").split(";")[0].trim().toLowerCase();
      if(fast&&mime!=="audio/webm"&&mime!=="video/webm"){
        entry.failure="upstream";reply.destroy();return fail(502);
      }
      res.writeHead(200,{"Content-Type":fast?mime:"video/mp2t","Cache-Control":"no-store","Access-Control-Allow-Origin":"null"});
      if(req.method==="HEAD"){reply.destroy();return res.end();}
      entry.failure=null;reply.on("error",()=>res.destroy());reply.on("aborted",()=>res.destroy());reply.pipe(res);
    });
    networkClients.add(upstream);entry.clients.add(upstream);
    upstream.once("close",()=>{networkClients.delete(upstream);entry.clients.delete(upstream);});
    upstream.once("error",()=>{entry.failure="connection";if(!res.headersSent)fail(502);else if(!res.destroyed)res.destroy();});
     upstream.setTimeout(25000,()=>upstream.destroy(Error("My TV stream timed out")));
     res.once("close",()=>upstream.destroy());
    upstream.end();return;
  }
  if(entry.atsc){if(!root)return fail();return serveAtsc(req,res,entry,token);}
  if(entry.srt||entry.rist){if(!root)return fail();return serveSRT(req,res,entry);}
  if(entry.datagram){if(!root)return fail();return serveDatagram(req,res,entry);}
  if(entry.snapshot){const data=entry.snapshot.manifest;res.writeHead(200,{"Content-Type":"application/vnd.apple.mpegurl","Content-Length":Buffer.byteLength(data),"Access-Control-Allow-Origin":"null","Cache-Control":"no-store"});return res.end(req.method==="HEAD"?undefined:data);}
  const range=req.headers.range;
  if(range&&!/^bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})$/.test(range))return fail(416);
  const cacheKey=req.method==="GET"&&!range&&resource?.kind==="segment"?token+":"+part[2]:null;
  const cached=cacheKey&&tvSegments.get(cacheKey);
  if(cached&&Date.now()-cached.at<45000){res.writeHead(200,cached.headers);return res.end(cached.data);}
  const controller=new AbortController();res.on("close",()=>controller.abort());
  const track=upstream=>{
    networkClients.add(upstream);entry.clients.add(upstream);
    upstream.on("close",()=>{networkClients.delete(upstream);entry.clients.delete(upstream);});
  };
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
    const openedAt=Date.now();
    if(resource?.adaptiveId&&resource.adaptiveId===entry.adaptive?.id&&!range&&req.method==="GET"){
      const result=await adaptivePlaylist(entry,entry.adaptive,{track,signal:controller.signal});
      if(!networkGrants.has(token)||res.destroyed)return;
      const rewritten=rewriteHLS(result.raw,result.base,entry,token,networkProxy.address().port);
      res.writeHead(200,{"Content-Type":"application/vnd.apple.mpegurl","Content-Length":Buffer.byteLength(rewritten),"Cache-Control":"no-store","Access-Control-Allow-Origin":"null","X-Content-Type-Options":"nosniff"});
      return res.end(rewritten);
    }
    const icy=!!(entry.internetRadio&&root&&!entry.hls&&req.method==="GET"&&(!range||range==="bytes=0-"));
    const {reply,url}=await openTVResource(entry,resource,{method:req.method,range:icy?undefined:range,icy,track,signal:controller.signal});
    clearTimeout(timer);
    if(!networkGrants.has(token)||res.destroyed){reply.destroy();return;}
    if(![200,206,416].includes(reply.statusCode)){entry.failure=[401,403,451].includes(reply.statusCode)?"denied":reply.statusCode===404||reply.statusCode===410?"offline":"upstream";reply.destroy();return fail(502);}
    if(root)entry.failure=null;
    if(resource)entry.lastResourceAt=Date.now();
    const suppliedMime=String(reply.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
    const mime=suppliedMime||(/\.m3u8?$/i.test(url.pathname)?"application/vnd.apple.mpegurl":/\.ts$/i.test(url.pathname)?"video/mp2t":resource?"application/octet-stream":"");
    const manifest=hlsMime(mime)||resource?.kind==="playlist"||/\.m3u8?$/i.test(url.pathname)||(!resource&&(entry.hls||mime==="text/plain"));
    const headers={"Content-Type":mime||"application/octet-stream","Access-Control-Allow-Origin":"null","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
    if(manifest){
      if(req.method==="HEAD"){reply.destroy();res.writeHead(200,{...headers,"Content-Type":"application/vnd.apple.mpegurl"});return res.end();}
      const manifestTimer=setTimeout(()=>controller.abort(),15000);
      let body;try{body=await boundedBody(reply,2*1024*1024);}finally{clearTimeout(manifestTimer);}
      const rewritten=rewriteHLS(body.toString("utf8"),url,entry,token,networkProxy.address().port);
      res.writeHead(200,{...headers,"Content-Type":"application/vnd.apple.mpegurl","Content-Length":Buffer.byteLength(rewritten)});return res.end(rewritten);
    }
    if(reply.statusCode!==416&&!/^(video\/|audio\/|application\/(?:octet-stream|mp4|mpegts|x-mpegts)$|binary\/octet-stream$)/.test(mime)&&!(resource?.kind==="key"||resource?.kind==="init"||resource?.kind==="segment"&&/^text\/vtt$/.test(mime))){
      entry.failure="format";reply.destroy();return fail(415);
    }
    const interval=Number(reply.headers["icy-metaint"]);
    const demux=icy&&reply.statusCode===200&&Number.isSafeInteger(interval)&&interval>0&&interval<=16777216;
    if(!demux)for(const k of ["content-length","content-range","accept-ranges"]){if(typeof reply.headers[k]==="string")headers[k]=reply.headers[k];}
    res.writeHead(reply.statusCode,headers);
    reply.on("error",()=>res.destroy());reply.on("aborted",()=>res.destroy());
    if(req.method==="HEAD"){reply.resume();res.end();}else{
      if(demux){
        const {Transform}=require("node:stream");
        let filter;
        const parse=icyDemux(interval,chunk=>filter.push(chunk),music=>{if(networkGrants.get(token)===entry){entry.radioMusic=music;entry.radioMusicAt=Date.now();}},bytes=>{const utf8=Buffer.from(bytes).toString("utf8");return utf8.includes("\ufffd")?Buffer.from(bytes).toString("latin1"):utf8;});
        filter=new Transform({transform(chunk,_encoding,done){try{parse(chunk);done();}catch(e){done(e);}}});
        filter.on("error",()=>{reply.destroy();res.destroy();});
        res.once("close",()=>{reply.destroy();filter.destroy();});
        reply.pipe(filter).pipe(res);return;
      }
      if(cacheKey&&reply.statusCode===200){
        let chunks=[],bytes=0;
        const expected=Number(reply.headers["content-length"]);
        if(expected>2*1024**2)chunks=null;
        reply.on("data",chunk=>{bytes+=chunk.length;if(chunks){if(bytes<=2*1024**2)chunks.push(chunk);else chunks=null;}});
        reply.once("end",()=>{
          if(!reply.complete||!networkGrants.has(token))return;
          const ms=Math.max(250,Date.now()-openedAt),bps=bytes*8000/ms;
          if(bytes>32768&&Number.isFinite(bps)){entry.measuredBps=entry.measuredBps?entry.measuredBps*.75+bps*.25:bps;entry.sampleRevision=(entry.sampleRevision||0)+1;}
          if(chunks&&(!expected||expected===bytes))saveTVSegment(cacheKey,Buffer.concat(chunks,bytes),headers);
        });
      }
      reply.pipe(res);
    }
  }catch(error){if(!res.destroyed){const msg=String(error?.message||"");entry.failure=/manifest|HLS URI/i.test(msg)?"manifest":/destination|LAN host|address/i.test(msg)?"address":/timed out|abort/i.test(msg)?"timeout":"connection";fail(502);}}finally{clearTimeout(timer);}
}
async function startNetworkProxy(){
  if(networkProxy?.listening)return networkProxy.address().port;
  if(networkProxyOpening)return networkProxyOpening;
  networkProxyOpening=new Promise((resolve,reject)=>{
    const server=netHTTP.createServer(serveNetwork);
    networkProxy=server;
    server.once("error",error=>{networkProxy=null;reject(error);});
    server.listen(0,"127.0.0.1",()=>resolve(server.address().port));
  }).finally(()=>{networkProxyOpening=null;});
  return networkProxyOpening;
}
async function grantNetwork(id,value){
  const server=id===null?null:networkServers.get(id);
  if(id!==null&&!server)throw Error("Network server selection expired");
  const url=networkURL(value,server?.host);
  if(networkGrants.size>=256)throw Error("Network media queue is full");
  const port=await startNetworkProxy(),token=randomBytes(24).toString("hex");
  if(networkGrants.size>=256)throw Error("Network media queue is full");
  networkGrants.set(token,{url,lan:url.hostname,clients:new Set()});
  return {token,src:"http://127.0.0.1:"+port+"/media/"+token};
}
// Public stream grants are session-scoped; redirects and HLS resources are validated individually.
// Check a selected broadcaster before handing control to Player. A valid
// URL is not proof of a working channel. Preserve DNS/redirect protections.
async function preflightLiveStream(value,headers=null){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
 let reply=null;
 try{
  const target=new URL(value),lan=privateIPv4(target.hostname)?target.hostname:null;
   const opened=await followStream(value,lan,{signal:controller.signal,timeout:7000,headers:sanitizeTVHeaders(headers)});
  reply=opened.reply;
  const code=reply.statusCode;
  if(code!==200&&code!==206)throw Error([401,403,451].includes(code)?"Broadcaster denied access":[404,410].includes(code)?"Channel stream no longer exists":"Broadcaster returned HTTP "+code);
  const mime=String(reply.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
  const manifest=hlsMime(mime)||/\.m3u8?(?:$)/i.test(opened.url.pathname)||mime==="text/plain";
  if(manifest){
   const head=await boundedBody(reply,512*1024);
   reply=null;
   if(!/^\uFEFF?#EXTM3U(?:\r?\n|$)/.test(head.toString("utf8"))||!/#EXT-X-/i.test(head.toString("utf8")))throw Error("Broadcaster did not return a valid live playlist");
  }else if(/^(?:text\/html|application\/(?:json|xml)|text\/xml)$/.test(mime)){
   throw Error("Broadcaster returned a web page instead of video");
  }
  return {hls:manifest};
 }finally{reply?.destroy();clearTimeout(timer);}
}

async function grantExplicitLiveStream(value,headers=null,detected=null){
 const u=new URL(value);
 if(privateIPv4(u.hostname)){
  const grant=await grantNetwork(null,u.href),entry=networkGrants.get(grant.token);
  if(entry){entry.httpHeaders=sanitizeTVHeaders(headers);entry.hls=detected?.hls??/\.m3u8?$/i.test(u.pathname);}
   if(entry?.hls)grant.src+=".m3u8";
  return grant;
 }
 await streamTarget(u.href);
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const port=await startNetworkProxy(),token=randomBytes(24).toString("hex");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const hls=detected?.hls??/\.m3u8?$/i.test(u.pathname);
  networkGrants.set(token,{url:u,clients:new Set(),httpHeaders:sanitizeTVHeaders(headers),hls});
 return {token,src:"http://127.0.0.1:"+port+"/media/"+token+(hls?".m3u8":"")};
}
let liveResourceBusy=0;
const tvData=()=>path.join(app.getPath("userData"),"live-tv-v2");
const tvHash=v=>require("node:crypto").createHash("sha256").update(String(v)).digest("hex");
function tvRead(name,fallback){try{const file=path.join(tvData(),name);if(fs.statSync(file).size>12*1024*1024)return fallback;return JSON.parse(fs.readFileSync(file,"utf8"));}catch(_){return fallback;}}
function tvWrite(name,value){
 const root=tvData();fs.mkdirSync(root,{recursive:true,mode:0o700});const text=JSON.stringify(value);if(Buffer.byteLength(text)>12*1024*1024)throw Error("TV cache too large");
 const file=path.join(root,name),tmp=file+".tmp";fs.writeFileSync(tmp,text,{mode:0o600});fs.renameSync(tmp,file);
}
function logoDiskGet(url){const row=tvRead("logo-"+tvHash(url)+".json",null);return row&&Date.now()-row.at<30*86400000&&typeof row.base64==="string"?row:null;}
function logoDiskPut(url,row){try{
 if(row.base64.length>400000)return;tvWrite("logo-"+tvHash(url)+".json",{...row,at:Date.now()});
 const root=tvData(),files=fs.readdirSync(root).filter(x=>/^logo-[a-f0-9]{64}\.json$/.test(x)).map(name=>{const s=fs.statSync(path.join(root,name));return {name,size:s.size,mtime:s.mtimeMs};}).sort((a,b)=>b.mtime-a.mtime);
 let total=0;for(const file of files){total+=file.size;if(total>64*1024*1024)fs.unlinkSync(path.join(root,file.name));}
 }catch(_){}}
const tvBackground=new Set();
function stopTVBackground(){for(const c of tvBackground)c.abort();tvBackground.clear();}
const tvChecks=new Map(),tvCheckPending=new Map();let checksLoaded=false,checksTimer=null;
function loadChecks(){if(checksLoaded)return;checksLoaded=true;const rows=tvRead("availability.json",[]);if(Array.isArray(rows))for(const [key,v] of rows){if(typeof key==="string"&&v&&Number.isFinite(v.at)&&Date.now()-v.at<7*86400000)tvChecks.set(key,v);}}
function rememberCheck(url,state){
 loadChecks();const k=tvHash(url);tvChecks.delete(k);tvChecks.set(k,{state,at:Date.now()});while(tvChecks.size>30000)tvChecks.delete(tvChecks.keys().next().value);
 clearTimeout(checksTimer);checksTimer=setTimeout(()=>{try{tvWrite("availability.json",[...tvChecks]);}catch(_){}},1500);return tvChecks.get(k);
}
async function checkTV(value,force=false){
 const url=tvURL(value);if(!url)return {state:"unknown",at:Date.now()};
 loadChecks();const k=tvHash(url),previous=tvChecks.get(k);
 if(previous&&!force&&Date.now()-previous.at<(previous.state==="working"?12:3)*3600000)return previous;
 if(tvCheckPending.has(k))return tvCheckPending.get(k);
 if(tvCheckPending.size>=3)return previous||{state:"unknown",at:Date.now()};
 const work=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);tvBackground.add(controller);
  try{
   const {reply,url:final}=await followStream(url,null,{signal:controller.signal,timeout:7000});
   const code=reply.statusCode,mime=String(reply.headers["content-type"]||"").split(";")[0].toLowerCase();
   if(code!==200&&code!==206){reply.destroy();return rememberCheck(url,[401,403,451].includes(code)?"denied":[404,410].includes(code)?"offline":"unknown");}
   if(hlsMime(mime)||/\.m3u8?$/i.test(final.pathname)||mime==="text/plain"){
    const text=(await boundedBody(reply,512*1024)).toString("utf8");return rememberCheck(url,/#EXTM3U/i.test(text)&&/#EXT-X-/i.test(text)?"reachable":"unknown");
   }
   reply.destroy();return rememberCheck(url,/^(video\/|audio\/|application\/(?:octet-stream|mp4|mpegts|x-mpegts)$)/.test(mime)?"reachable":"unknown");
  }catch(_){return controller.signal.aborted?previous||{state:"unknown",at:Date.now()}:rememberCheck(url,"unknown");}finally{clearTimeout(timer);tvBackground.delete(controller);}
 })().finally(()=>tvCheckPending.delete(k));tvCheckPending.set(k,work);return work;
}
// Fixed public Radio Browser directory.
const worldRadioEndpoint="https://de1.api.radio-browser.info/json/stations/search?hidebroken=true&order=votes&reverse=true&limit=20000";
const worldRadioId=id=>typeof id==="string"&&/^rb:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
function normalizeWorldRadio(raw){
 if(!Array.isArray(raw))throw Error("Invalid radio directory");
 const clean=(v,max)=>typeof v==="string"?v.replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,max):"";
 const split=v=>[...new Set(clean(v,400).toLowerCase().split(",").map(x=>x.trim()).filter(Boolean))].slice(0,12);
 const ids=new Set(),urls=new Set(),rows=[];
 for(const r of raw.slice(0,20000)){
  if(!r||Number(r.lastcheckok)!==1)continue;
  const id="rb:"+clean(r.stationuuid,36).toLowerCase(),name=clean(r.name,180),url=tvURL(r.url_resolved)||tvURL(r.url);
  if(!worldRadioId(id)||!name||!url||ids.has(id)||urls.has(url))continue;
  const u=new URL(url);if(privateIPv4(u.hostname)||u.hostname==="localhost"||u.hostname.endsWith(".local"))continue;
  const cc=clean(r.countrycode,2).toUpperCase();
  rows.push({kind:"url",radio:true,internetRadio:true,id,name,url,logo:tvURL(r.favicon),network:"World Radio",country:/^[A-Z]{2}$/.test(cc)?cc:"",region:clean(r.state,80),categories:split(r.tags),languages:split(r.languagecodes||r.language),codec:clean(r.codec,20),bitrate:Math.min(10000,Math.max(0,Number(r.bitrate)||0))});
  ids.add(id);urls.add(url);
 }
 return rows;
}
// Radio Browser mirrors are discovered through its DNS pool; never accept arbitrary renderer URLs.
async function worldRadioScan(fetchResource,normalize,endpoint=worldRadioEndpoint){
 const candidates=[endpoint.replace("de1.api.radio-browser.info","all.api.radio-browser.info"),endpoint];
 let lastError;
 for(const url of [...new Set(candidates)]){
  try{
   const data=await fetchResource(url,"catalog");
   const rows=normalize(JSON.parse(data.text));
   if(!rows.length)throw Error("Radio Browser returned no stations");
   return rows;
  }catch(error){lastError=error;}
 }
 throw lastError||Error("Radio directory unavailable");
}
// Stable, country-local internet radio navigation without changing the catalogue.
function radioAdjacent(rows,id,direction){
 const current=rows.find(r=>r.id===id);if(!current)return null;
 const group=rows.filter(r=>r.country===current.country).sort((a,b)=>a.name.localeCompare(b.name,"en")||a.id.localeCompare(b.id));
 const at=group.findIndex(r=>r.id===id);return group[(at+direction+group.length)%group.length]||null;
}
let worldRadioRows=null,worldRadioAt=0,worldRadioPending=null,worldRadioMap=new Map(),worldRadioStale=false;
async function worldRadioDirectory(force=false){
 if(!force&&worldRadioRows&&Date.now()-worldRadioAt<12*3600000)return worldRadioRows;
 if(worldRadioPending)return worldRadioPending;
 worldRadioPending=(async()=>{
  const cached=tvRead("world-radio-v1.json",null);
  const usable=cached&&Array.isArray(cached.rows)&&cached.rows.length>0&&cached.rows.length<=20000&&Number.isFinite(cached.at);
  const install=(rows,at,stale=false)=>{worldRadioRows=rows;worldRadioAt=at;worldRadioStale=stale;worldRadioMap=new Map(rows.map(r=>[r.id,r]));return rows;};
  if(!force&&usable&&Date.now()-cached.at<12*3600000)return install(cached.rows,cached.at);
  try{
   const rows=await worldRadioScan(liveResource,normalizeWorldRadio);
   while(rows.length&&Buffer.byteLength(JSON.stringify(rows))>11*1024*1024)rows.splice(Math.max(0,rows.length-500),500);
   if(!rows.length)throw Error("Radio directory exceeded cache limits");
   const at=Date.now();try{tvWrite("world-radio-v1.json",{at,rows});}catch(_){}
   return install(rows,at);
  }catch(e){if(usable)return install(cached.rows,cached.at,true);if(worldRadioRows){worldRadioStale=true;return worldRadioRows;}throw e;}
 })().finally(()=>worldRadioPending=null);
 return worldRadioPending;
}
async function liveResource(value,kind,guideNames=[]){
 if(typeof value!=="string"||value.length>4096||!["playlist","guide","logo","catalog"].includes(kind)||liveResourceBusy>=6)throw Error("TV resource unavailable");
 if(kind==="logo"){const hit=logoDiskGet(value);if(hit)return hit;}
 // The fixed public worldwide source gets a disk cache, not a partial localStorage copy.
 const world=kind==="playlist"&&value==="https://iptv-org.github.io/iptv/index.m3u",cached=world?tvRead("worldwide-playlist.json",null):null;
 const usable=!!(cached&&typeof cached.text==="string"&&cached.text.startsWith("#EXTM3U")&&cached.text.length<=8*1024*1024);
 if(usable&&Date.now()-cached.at<12*3600000)return {text:cached.text,url:value};
 const limit=kind==="logo"?2*1024*1024:kind==="guide"?32*1024*1024:kind==="catalog"?32*1024*1024:8*1024*1024;
 liveResourceBusy++;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),kind==="guide"&&Array.isArray(guideNames)&&guideNames.length?360000:45000);if(kind==="logo")tvBackground.add(controller);
 try{
  const {reply,url}=await followStream(value,null,{signal:controller.signal,timeout:15000});
  if(reply.statusCode!==200){reply.destroy();throw Error("TV resource unavailable");}
  const mime=String(reply.headers["content-type"]||"").split(";")[0].toLowerCase();
  if(kind==="logo"&&!/^image\/(?:png|jpeg|webp|gif|svg\+xml|avif)$/.test(mime)){reply.destroy();throw Error("Unsupported logo");}
  // Incremental station-filtered XMLTV, instead of moving giant US feeds
  // over Electron IPC or exhausting Surface Pro memory.
  if(kind==="guide"&&Array.isArray(guideNames)&&guideNames.length){
   const names=guideNames.filter(x=>typeof x==="string"&&x.length>=3&&x.length<=100).slice(0,1200);
   if(!names.length){reply.destroy();throw Error("No guide station names selected");}
   const gzip=/\.gz$/i.test(url.pathname)||/gzip/i.test(String(reply.headers["content-encoding"]||""));
   const picked=await require("./xmltv-guide-slice.cjs").extract(reply,{names,gzip});
   return {text:picked.text,url:url.href,matchedChannels:picked.channels,matchedProgrammes:picked.programmes};
  }
  let data=await boundedBody(reply,limit);
  if(kind==="logo"){
   if(mime==="image/svg+xml"){
    const svg=data.toString("utf8");
    if(data.length>256*1024||/<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|\bon[a-z]+\s*=|<iframe\b|<object\b/i.test(svg)||!/<svg[\s>]/i.test(svg))throw Error("Unsupported SVG logo");
   }
   const result={mime,base64:data.toString("base64")};logoDiskPut(value,result);return result;
  }
  if(data[0]===31&&data[1]===139)data=require("node:zlib").gunzipSync(data,{maxOutputLength:kind==="guide"?64*1024*1024:limit});
  const text=data.toString("utf8");if(world&&text.startsWith("#EXTM3U")&&text.includes("#EXTINF:")){try{tvWrite("worldwide-playlist.json",{at:Date.now(),text});}catch(_){}}
  return {text,url:url.href};
 }catch(error){if(usable)return {text:cached.text,url:value};throw error;}finally{clearTimeout(timer);tvBackground.delete(controller);liveResourceBusy--;}
}
// Join the current public catalog schemas in main, and return only compact
// matches for the channels actually requested by the Library.
let tvCatalog=null,tvCatalogAt=0,tvCatalogPending=null;
const tvString=(v,max=250)=>typeof v==="string"?v.slice(0,max):"";
const tvURL=v=>{try{const x=new URL(v);return ["http:","https:"].includes(x.protocol)&&!x.username&&!x.password&&!x.hash&&x.href.length<=4096?x.href:"";}catch(_){return "";}};
async function getTvCatalog(){
 if(tvCatalog&&Date.now()-tvCatalogAt<12*3600000)return tvCatalog;
 if(tvCatalogPending)return tvCatalogPending;
 tvCatalogPending=(async()=>{
  const get=async name=>{
   const data=await liveResource("https://iptv-org.github.io/api/"+name+".json","catalog");
   const rows=JSON.parse(data.text);if(!Array.isArray(rows)||rows.length>250000)throw Error("Invalid catalog");return rows;
  };
  // Avoid four concurrent large response buffers during Live TV startup.
  const channels=await get("channels");
  const optional=async name=>{try{return await get(name);}catch(_){return [];}};
  const feeds=await optional("feeds"),logos=await optional("logos"),streams=await optional("streams");
  const byId=new Map(),byURL=new Map(),byFeed=new Map(),art=new Map();
  for(const row of channels)if(row&&typeof row.id==="string")byId.set(row.id,row);
  for(const row of feeds)if(row&&byId.has(row.channel)&&typeof row.id==="string")byFeed.set(row.channel+"@"+row.id,row);
  for(const row of streams){if(!row||!byId.has(row.channel))continue;const url=tvURL(row.url);if(url)byURL.set(url,{id:row.channel,feed:tvString(row.feed)});}
  for(const row of logos){
   if(!row||!byId.has(row.channel))continue;const url=tvURL(row.url);if(!url)continue;
   const format=tvString(row.format).toUpperCase(),score=(row.in_use===true?20:0)+(["PNG","JPEG","WEBP","AVIF","GIF"].includes(format)?10:0)+(row.tags?.includes?.("horizontal")?2:0);
   const k=row.channel+(row.feed?"@"+row.feed:""),old=art.get(k);if(!old||score>old.score)art.set(k,{url,score});
  }
  const result={byId,byURL,byFeed,art};tvCatalog=result;tvCatalogAt=Date.now();return result;
 })().catch(error=>{if(tvCatalog)return tvCatalog;throw error;}).finally(()=>tvCatalogPending=null);
 return tvCatalogPending;
}
async function matchTvCatalog(rows){
 if(!Array.isArray(rows)||rows.length>12000)throw Error("Invalid channel list");
 const c=await getTvCatalog();
 return rows.map(row=>{
  const raw=tvString(row?.id),url=tvURL(row?.url),fromURL=c.byURL.get(url);
  const [idPart,feedPart]=raw.split("@"),id=c.byId.has(idPart)?idPart:fromURL?.id;
  if(!id)return null;
  const channel=c.byId.get(id),feed=feedPart||fromURL?.feed||"",feedRow=c.byFeed.get(id+"@"+feed);
  const logo=c.art.get(id+"@"+feed)?.url||c.art.get(id)?.url||"";
  return {id,feed,name:tvString(channel.name),country:/^[A-Z]{2}$/.test(channel.country)?channel.country:"",categories:Array.isArray(channel.categories)?channel.categories.filter(x=>typeof x==="string").slice(0,12):[],languages:Array.isArray(feedRow?.languages)?feedRow.languages.filter(x=>typeof x==="string").slice(0,12):[],logo};
 });
}
 // Only the native decoder receives a validated, session-scoped loopback URL.
function rtspAddress(value){
 if(typeof value!=="string"||value.length>2048||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid RTSP address");
 const url=new URL(value);
 if(!["rtsp:","rtsps:"].includes(url.protocol)||!url.hostname||url.hash||
    (url.port&&(Number(url.port)<1||Number(url.port)>65535)))throw Error("Invalid RTSP address");
 const normalized=new URL("https://"+url.host);
 url.hostname=normalized.hostname;
 if(!url.hostname||url.hostname.includes("%"))throw Error("Invalid RTSP host");
 return url;
}
async function grantRTSP(value,language,mode){
 const url=rtspAddress(value),secure=url.protocol==="rtsps:";
 const transport=secure?"tcp":(["auto","tcp","udp"].includes(mode)?mode:"auto");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const ru=language==="ru",safeAddress=url.protocol+"//"+url.host;
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:ru?"Подключиться к серверу RTSP?":"Connect to this RTSP server?",
  detail:safeAddress+"\n"+(ru?"Подключайтесь только к источникам, которым доверяете. Сервер может перенаправить подключение.":"Use a source you trust. The server may redirect the connection."),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex");
 networkGrants.set(token,{rtsp:url.href,rtspMode:transport,rtspSecure:secure,rtspHost:url.hostname.replace(/^\[|\]$/g,""),clients:new Set()});
 return {token,src:"",transport:"rtsp"};
}
function rtspOptions(token){
 const entry=networkGrants.get(token);
 if(!entry?.rtsp)throw Error("RTSP selection expired");
 return {mode:entry.rtspMode,secure:entry.rtspSecure,host:entry.rtspHost};
}
// Explicit user-selected RTMP input. Keep stream keys and credentials
// inside the main-process grant; the renderer receives only a token.
function rtmpAddress(value){
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid RTMP address");
 const url=new URL(value);
 if(!["rtmp:","rtmps:"].includes(url.protocol)||!url.hostname||url.hash||!url.pathname||url.pathname==="/"||
    (url.port&&(Number(url.port)<1||Number(url.port)>65535)))throw Error("Invalid RTMP address");
 const normalized=new URL("https://"+url.host);
 url.hostname=normalized.hostname;
 if(!url.hostname||url.hostname.includes("%"))throw Error("Invalid RTMP host");
 return url;
}
async function grantRTMP(value,language){
 const url=rtmpAddress(value),secure=url.protocol==="rtmps:";
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const ru=language==="ru";
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:secure?(ru?"Подключиться к серверу RTMPS?":"Connect to this RTMPS server?"):(ru?"Подключиться к серверу RTMP?":"Connect to this RTMP server?"),
  detail:url.protocol+"//"+url.host+"\n"+(secure?(ru?"Требуется проверка сертификата и имени сервера.":"Certificate and server-name verification are required."):(ru?"Обычный RTMP не шифрует соединение. Используйте доверенный источник.":"Plain RTMP does not encrypt the connection. Use a source you trust.")),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex");
 networkGrants.set(token,{rtmp:url.href,rtmpSecure:secure,clients:new Set()});
 return {token,src:"",transport:secure?"rtmps":"rtmp"};
}
// SRT input stays alive between FFprobe and the playback decoder. Only
// bounded MPEG-TS bytes cross the private HTTP proxy; no public HTTP server.
function srtAddress(value){
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid SRT address");
 const url=new URL(value);
 if(url.protocol!=="srt:"||!url.hostname||!url.port||url.username||url.password||url.hash||!["","/"].includes(url.pathname))throw Error("Invalid SRT address");
 const normalized=new URL("https://"+url.host);url.hostname=normalized.hostname;
 const options=new Map();
 for(const [key,val] of url.searchParams){
  if(options.has(key)||!["mode","latency","rcvlatency","peerlatency","passphrase","pbkeylen","streamid","srt_streamid","connect_timeout","timeout","listen_timeout","localip","localport","transtype"].includes(key))throw Error("Unsupported SRT option");
  if(/[\x00-\x1f\x7f]/.test(val))throw Error("Invalid SRT option");
  options.set(key,val);
 }
 const mode=options.get("mode")||"caller";
 if(!["caller","listener","rendezvous"].includes(mode))throw Error("Invalid SRT mode");
 const bounded=(key,min,max)=>{if(options.has(key)&&(!/^\d+$/.test(options.get(key))||Number(options.get(key))<min||Number(options.get(key))>max))throw Error("Invalid SRT option");};
 for(const k of ["latency","rcvlatency","peerlatency"])bounded(k,0,60000000);
 bounded("connect_timeout",100,30000);bounded("timeout",100000,30000000);bounded("listen_timeout",100000,30000000);bounded("localport",1,65535);
 if(options.has("localip")&&!require("node:net").isIP(options.get("localip")))throw Error("Invalid SRT local IP");
 if(options.has("transtype")&&options.get("transtype")!=="live")throw Error("Only SRT live mode is supported");
 if(options.has("passphrase")&&(Buffer.byteLength(options.get("passphrase"))<10||Buffer.byteLength(options.get("passphrase"))>79))throw Error("Invalid SRT passphrase");
 if(options.has("pbkeylen")&&!["0","16","24","32"].includes(options.get("pbkeylen")))throw Error("Invalid SRT key length");
 if(options.has("passphrase")&&options.get("pbkeylen")==="0")throw Error("Invalid SRT encryption settings");
 if(options.has("streamid")&&options.has("srt_streamid"))throw Error("Duplicate SRT stream ID");
 for(const k of ["streamid","srt_streamid"])if(options.has(k)&&Buffer.byteLength(options.get(k))>512)throw Error("Invalid SRT stream ID");
 url.searchParams.set("mode",mode);url.searchParams.set("enforced_encryption","1");url.searchParams.set("transtype","live");
 // FFmpeg reads SRT query values itself. Preserve percent escapes; reject
 // ambiguous encoded delimiters in non-secret option names above.
 return {address:url.href,mode,display:url.host,encrypted:options.has("passphrase")};
}
async function grantSRT(value,language){
 const spec=srtAddress(value),ru=language==="ru";
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:ru?"Открыть поток SRT?":"Open SRT stream?",
  detail:spec.display+" · "+spec.mode+"\n"+(spec.mode==="listener"?(ru?"Приложение откроет порт для входящего подключения.":"The player will bind a port for an incoming connection."):(ru?"Подключайтесь только к доверенному источнику.":"Connect only to a source you trust.")),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 const port=await startNetworkProxy();
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex");
 networkGrants.set(token,{srt:spec.address,clients:new Set()});
 return {token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"srt"};
}
// RIST uses the same bounded receiver relay, but has independent grants
// and native protocol options. The @ prefix is librist's listener syntax.
function ristAddress(value){
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid RIST address");
 const listen=/^rist:\/\/@/i.test(value),url=new URL(value.replace(/^rist:\/\/@/i,"rist://"));
 if(url.protocol!=="rist:"||!url.hostname||!url.port||url.username||url.password||url.hash||!["","/"].includes(url.pathname))throw Error("Invalid RIST address");
 const normalized=new URL("https://"+url.host);url.hostname=normalized.hostname;
 if(Number(url.port)<1||Number(url.port)>65535)throw Error("Invalid RIST port");
 const args=[],seen=new Set();
 for(const [key,val] of url.searchParams){
  if(seen.has(key)||/[\x00-\x1f\x7f]/.test(val))throw Error("Invalid RIST option");seen.add(key);
  if(key==="rist_profile"&&!["simple","main","advanced"].includes(val))throw Error("Invalid RIST profile");
  else if(key==="buffer_size"&&(!/^\d+$/.test(val)||Number(val)>30000))throw Error("Invalid RIST buffer");
  else if(key==="fifo_size"&&(!/^\d+$/.test(val)||Number(val)<32||Number(val)>262144||(Number(val)&(Number(val)-1))))throw Error("Invalid RIST FIFO");
  else if(key==="overrun_nonfatal"&&!["0","1"].includes(val))throw Error("Invalid RIST overrun policy");
  else if(key==="encryption"&&!["128","256"].includes(val))throw Error("Invalid RIST encryption");
  else if(key==="secret"&&(!val||Buffer.byteLength(val)>127))throw Error("Invalid RIST secret");
  else if(!["rist_profile","buffer_size","fifo_size","overrun_nonfatal","encryption","secret"].includes(key))throw Error("Unsupported RIST option");
  args.push("-"+key,val);
 }
 if(seen.has("encryption")!==seen.has("secret"))throw Error("RIST encryption requires a secret and key size");
 if(seen.has("encryption")&&url.searchParams.get("rist_profile")==="simple")throw Error("RIST encryption requires main or advanced profile");
 return {address:"rist://"+(listen?"@":"")+url.host,display:url.host,listen,args};
}
async function grantRIST(value,language){
 const spec=ristAddress(value),ru=language==="ru";
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:ru?"Открыть поток RIST?":"Open RIST stream?",
  detail:spec.display+"\n"+(spec.listen?(ru?"Приложение откроет порт для входящего подключения.":"The player will bind a port for incoming connections."):(ru?"Подключайтесь только к доверенному источнику.":"Connect only to a source you trust.")),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 const port=await startNetworkProxy();
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex");
 networkGrants.set(token,{rist:spec.address,ristArgs:spec.args,clients:new Set()});
 return {token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"rist"};
}
const SRT_BUFFER=8*1024*1024;
function serveSRT(req,res,entry){
 if(req.method==="HEAD"){res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store"});return res.end();}
 if(req.headers.range&&!/^bytes=0-$/.test(req.headers.range)){res.writeHead(416);return res.end();}
 if(entry.clients.size>=2||networkClients.size>=12){res.writeHead(503);return res.end();}
 let receiver=entry.srtReceiver;
 if(!receiver){
  let child;
  try{child=spawn(tvDecoder(),["-hide_banner","-loglevel","error","-nostdin","-protocol_whitelist",entry.rist?"rist,udp":"srt,udp","-format_whitelist","mpegts","-rw_timeout","25000000","-probesize","2097152","-analyzeduration","2000000","-f","mpegts",...(entry.ristArgs||[]),"-i",entry.rist||entry.srt,"-map","0:v:0?","-map","0:a:0?","-c","copy","-mpegts_flags","+resend_headers","-f","mpegts","pipe:1"],{env:tvCodecEnv(),stdio:["ignore","pipe","ignore"],shell:false});}
  catch(_){entry.failure=entry.rist?"rist":"srt";res.writeHead(502);return res.end();}
  receiver={child,chunks:[],bytes:0,next:0,subscribers:new Set(),last:Date.now(),idle:Date.now(),closed:false};entry.srtReceiver=receiver;
  receiver.stop=()=>{
   if(receiver.closed)return;receiver.closed=true;clearInterval(receiver.timer);
   if(entry.srtReceiver===receiver)entry.srtReceiver=null;
   try{child.kill("SIGKILL");}catch(_){}
   for(const client of [...receiver.subscribers])client.destroy();
   receiver.chunks.length=0;receiver.bytes=0;
  };
  child.stdout.on("data",data=>{
   if(receiver.closed)return;receiver.last=Date.now();entry.failure=null;
   receiver.chunks.push({seq:receiver.next++,data});receiver.bytes+=data.length;
   while(receiver.bytes>SRT_BUFFER&&receiver.chunks.length){receiver.bytes-=receiver.chunks.shift().data.length;}
   for(const client of [...receiver.subscribers])client.pump();
  });
  child.once("error",()=>{entry.failure=entry.rist?"rist":"srt";receiver.stop();});
  child.once("close",()=>{if(!receiver.closed){entry.failure=entry.rist?"rist":"srt";receiver.stop();}});
  receiver.timer=setInterval(()=>{
   const now=Date.now();
   if(now-receiver.last>45000||(!receiver.subscribers.size&&now-receiver.idle>45000))receiver.stop();
  },1000);
 }
 let cursor=receiver.chunks[0]?.seq??receiver.next,blocked=false,closed=false;
 const client={
  pump(){
   if(closed||blocked||res.destroyed)return;
   const first=receiver.chunks[0]?.seq??receiver.next;
   if(cursor<first){client.destroy();return;}
   while(cursor<receiver.next&&!blocked){
    const chunk=receiver.chunks[cursor-first];if(!chunk){client.destroy();return;}
    if(!res.headersSent)res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store","Access-Control-Allow-Origin":"null","X-Content-Type-Options":"nosniff"});
    cursor++;blocked=!res.write(chunk.data);
   }
  },
  destroy(){
   if(closed)return;closed=true;receiver.subscribers.delete(client);entry.clients.delete(client);networkClients.delete(client);
   receiver.idle=Date.now();
   if(!res.destroyed&&!res.writableEnded){if(!res.headersSent)res.writeHead(502);res.end();}
  }
 };
 receiver.subscribers.add(client);entry.clients.add(client);networkClients.add(client);
 res.on("drain",()=>{blocked=false;client.pump();});res.once("close",()=>client.destroy());res.once("error",()=>client.destroy());client.pump();
}
// Explicit DASH grants use the native demuxer; manifest and segment URLs
// are network-only, with no filesystem or arbitrary protocol access.
async function grantDASH(value,language){
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid DASH URL");
 const url=new URL(value);
 if(!["http:","https:"].includes(url.protocol)||!url.hostname||url.hash)throw Error("Invalid DASH URL");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const ru=language==="ru";
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:ru?"Открыть манифест MPEG-DASH?":"Open this MPEG-DASH manifest?",
  detail:url.origin+"\n"+(ru?"Манифест может содержать ссылки на другие сетевые серверы. Используйте доверенный источник.":"A manifest can reference other network servers. Use a source you trust."),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex");
 networkGrants.set(token,{dash:url.href,clients:new Set()});
 return {token,src:"",transport:"dash"};
}
// Legacy Microsoft Media Server addresses. Generic MMS tries both
// native FFmpeg transports during probe and remembers the successful one.
async function grantMMS(value,language){
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid MMS URL");
 const url=new URL(value);
 if(!["mms:","mmst:","mmsh:"].includes(url.protocol)||!url.hostname||url.hash)throw Error("Invalid MMS URL");
 const normalized=new URL("http://"+url.host);url.hostname=normalized.hostname;
 if(!url.hostname||url.hostname.includes("%")||(url.port&&(Number(url.port)<1||Number(url.port)>65535)))throw Error("Invalid MMS host");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const ru=language==="ru";
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:ru?"Открыть поток MMS?":"Open this MMS stream?",
  detail:url.host+"\n"+(ru?"Соединение MMS не шифруется. Используйте доверенный источник.":"MMS is unencrypted. Use a source you trust."),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex"),auto=url.protocol==="mms:";
 const candidates=auto?["mmst","mmsh"].map(s=>url.href.replace(/^mms:/,s+":")):[url.href];
 networkGrants.set(token,{mms:candidates[0],mmsCandidates:candidates,clients:new Set()});
 return {token,src:"",transport:"mms"};
}
function mmsCandidates(token){
 const entry=networkGrants.get(token);if(!entry?.mms)throw Error("MMS selection expired");
 return [entry.mms,...entry.mmsCandidates.filter(v=>v!==entry.mms)];
}
function selectMMS(token,address){
 const entry=networkGrants.get(token);
 if(!entry?.mmsCandidates?.includes(address))throw Error("MMS selection expired");
 entry.mms=address;
}
// Direct remote files, not directory listings or renderer-controlled paths.
async function grantTransfer(value,language){
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f\\]/.test(value))throw Error("Invalid remote file URL");
 const url=new URL(value);
 if(!["ftp:","sftp:","smb:"].includes(url.protocol)||!url.hostname||url.hash||url.search||!url.pathname||url.pathname==="/"||url.pathname.endsWith("/"))throw Error("A remote file URL is required");
 const normalized=new URL("http://"+url.host);url.hostname=normalized.hostname;
 if(url.protocol==="smb:"&&url.pathname.split("/").filter(Boolean).length<2)throw Error("An SMB share and filename are required");
 for(const part of [url.username,url.password,url.pathname]){
  if(/[\x00-\x1f\x7f\\]/.test(decodeURIComponent(part)))throw Error("Invalid remote file URL");
 }
 if(url.hostname.includes("%")||(url.port&&(Number(url.port)<1||Number(url.port)>65535)))throw Error("Invalid remote host");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const ru=language==="ru",secure=url.protocol==="sftp:",transport=url.protocol.slice(0,-1);
 const answer=await dialog.showMessageBox(home,{type:"question",title:ru?"Сетевое видео":"Network video",
  message:ru?"Открыть удалённый файл?":"Open remote media file?",
  detail:url.host+"\n"+(secure?(ru?"Ключ сервера должен быть проверен по списку известных узлов SSH.":"The SSH server key must match your trusted known_hosts file."):transport==="smb"?(ru?"Подключайтесь только к доверенному общему ресурсу SMB. Защита зависит от настроек сервера и клиента.":"Connect only to a trusted SMB share. Security depends on server and client settings."):(ru?"FTP не шифрует данные и пароль.":"FTP sends data and credentials without encryption.")),
  buttons:ru?["Отмена","Подключиться"]:["Cancel","Connect"],defaultId:0,cancelId:0,noLink:true});
 if(answer.response!==1)throw Error("Connection cancelled");
 if(networkGrants.size>=256)throw Error("Network media queue is full");
 const token=randomBytes(24).toString("hex");
 networkGrants.set(token,{transfer:url.href,transferProtocol:transport,clients:new Set()});
 return {token,src:"",transport};
}
async function resolveNetworkMedia(token){
  if(typeof token!=="string"||!/^[a-f0-9]{48}$/.test(token)||!networkGrants.has(token))throw Error("Network media selection expired");
  const entry=networkGrants.get(token);
  if(entry.rtsp)return entry.rtsp;
  if(entry.rtmp)return entry.rtmp;
  if(entry.mms)return entry.mms;
  if(entry.transfer)return entry.transfer;
  if(entry.dash)return entry.dash;
  const port=await startNetworkProxy();
  if(!networkGrants.has(token))throw Error("Network media selection expired");
  return "http://127.0.0.1:"+port+"/media/"+token+(entry.hls?".m3u8":"");
}
function closeNetwork(){
  stopTVJobs();
  for(const entry of networkGrants.values()){entry.srtReceiver?.stop();entry.atsc?.response?.destroy();entry.atsc?.process?.kill("SIGTERM");}
  for(const req of networkClients)req.destroy();
  networkClients.clear();networkGrants.clear();networkServers.clear();tvSegments.clear();tvSegmentBytes=0;
  networkProxy?.close();networkProxy=null;
}

// Local-only CTranslate2/SentencePiece worker. No model fetcher, shell or
// caller-controlled executable/path. Only a trusted separately provisioned
// runtime and direct bilingual models in the application's data directory.
const {spawn}=require("node:child_process");
// Recording scheduler runs only during the lifetime of Kinehall.
let dvrState=null,dvrTimer=null,dvrBusy=false,dvrChild=null,dvrStopping=false;
function getDVR(){
 if(!dvrState){const saved=tvRead("dvr.json",{});dvrState={folder:typeof saved.folder==="string"?saved.folder:"",jobs:Array.isArray(saved.jobs)?saved.jobs.slice(-500):[],series:Array.isArray(saved.series)?saved.series.slice(0,100):[]};for(const j of dvrState.jobs)if(j.state==="recording")j.state="interrupted";}
 return dvrState;
}
function saveDVR(){tvWrite("dvr.json",getDVR());}
function cleanTVTitle(v){return String(v||"TV").replace(/[\\/:*?"<>|\x00-\x1f]/g," ").trim().slice(0,60)||"TV";}
function tvCodecEnv(){const base=app.getAppPath();return {...process.env,LD_LIBRARY_PATH:path.join(base,"lib")+path.delimiter+(process.env.LD_LIBRARY_PATH||"")};}
function tvDecoder(){return path.join(app.getAppPath(),"bin","ffmpeg");}
function tvInput(source){return ["-hide_banner","-loglevel","error","-nostdin","-protocol_whitelist","http,tcp,crypto","-format_whitelist","hls,mpegts,mov,matroska,webm,flv,asf,aac,mp3,ac3,eac3,webvtt","-rw_timeout","12000000","-http_proxy","","-i",source,"-map","0:v:0?","-map","0:a:0?","-c","copy"];}
// One muted, low-resolution preview, isolated from Player and recording state.
let metroPreview=null,metroPreviewEpoch=0;
let previewDuck=null,previewPauseContents=null,previewPauseChain=Promise.resolve();
function syncPreviewPause(){
 const desired=!!previewDuck,contents=installedWindow()?player.webContents:null;
 previewPauseChain=previewPauseChain.catch(()=>{}).then(async()=>{
  if(previewPauseContents&&(!desired||previewPauseContents!==contents)){
   const old=previewPauseContents;previewPauseContents=null;
   if(!old.isDestroyed())await old.executeJavaScript("window.DKMetroPreviewPause?.(false) || false").catch(()=>{});
  }
  if(desired&&contents&&!contents.isDestroyed()&&previewPauseContents!==contents){
   const paused=await contents.executeJavaScript("window.DKMetroPreviewPause?.(true) || false").catch(()=>false);
   if(paused)previewPauseContents=contents;
  }
 });
 return previewPauseChain;
}
function previewAudio(p,on){if(!p)return false;if(on)previewDuck=p;else if(previewDuck===p)previewDuck=null;return syncPreviewPause().then(()=>true);}
function setPlayerTileSilent(){}
const metroTileGrants=new Map();
function closeMetroTile(token){const p=metroTileGrants.get(token);if(!p)return false;metroTileGrants.delete(token);previewAudio(p,false);clearTimeout(p.timer);try{p.child?.kill("SIGTERM");}catch(_){}p.response?.destroy();if(p.grant)dropTVGrant(p.grant.token);return true;}
function serveMetroTile(req,res){
 const token=/^\/metro-tile\/([a-f0-9]{48})$/.exec(req.url||"")?.[1],p=token&&metroTileGrants.get(token);
 if(!p||activePage!=="library"||!["GET","HEAD"].includes(req.method))return res.writeHead(404).end();
 const headers={"Content-Type":p.radio?"audio/webm":"video/webm","Cache-Control":"no-store","Access-Control-Allow-Origin":"null","Accept-Ranges":"none"};
 if(req.method==="HEAD")return res.writeHead(200,headers).end();
 if(p.child)return res.writeHead(409).end();
 const args=p.radio?["-protocol_whitelist","http,tcp","-rw_timeout","12000000","-i",p.grant.src,"-map","0:a:0","-vn","-c:a","libopus","-b:a","96k"]:["-protocol_whitelist","file","-ss",String(p.position),"-re","-i",p.target,"-map","0:v:0","-map","0:a:0?","-sn","-dn","-vf","scale=480:270:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=15","-c:v","libvpx","-deadline","realtime","-cpu-used","8","-lag-in-frames","0","-threads","2","-g","15","-b:v","500k","-c:a","libopus","-b:a","64k"];
 let child;try{child=spawn(tvDecoder(),["-nostdin","-hide_banner","-loglevel","error",...args,"-ac","2","-f","webm","-live","1","-cluster_time_limit","500","-flush_packets","1","pipe:1"],{env:tvCodecEnv(),shell:false,stdio:["ignore","pipe","pipe"]});}catch(_){res.writeHead(503).end();closeMetroTile(token);return;}
 p.child=child;p.response=res;
 let diagnostic="",started=false;
 child.stderr.on("data",chunk=>{diagnostic=(diagnostic+String(chunk)).slice(-1000);});
 const startup=setTimeout(()=>{if(metroTileGrants.get(token)!==p||started)return;console.warn("[DK Media Window] Local preview decoder startup timeout");if(!res.headersSent&&!res.destroyed)res.writeHead(504).end();p.response=null;closeMetroTile(token);},18000);
 startup.unref?.();
 child.stdout.once("data",chunk=>{
   clearTimeout(startup);
   if(metroTileGrants.get(token)!==p||res.destroyed)return;
   started=true;res.writeHead(200,headers);res.write(chunk);child.stdout.pipe(res);
 });
 child.once("error",error=>{clearTimeout(startup);if(metroTileGrants.get(token)!==p)return;console.warn("[DK Media Window] Local preview decoder failed:",error.code||"spawn");if(!res.headersSent&&!res.destroyed)res.writeHead(502).end();p.response=null;closeMetroTile(token);});
 child.once("close",(code)=>{clearTimeout(startup);if(metroTileGrants.get(token)!==p)return;if(!started||code){console.warn("[DK Media Window] Local preview decoder exited:",code,diagnostic);if(!res.headersSent&&!res.destroyed)res.writeHead(502).end();else if(!res.writableEnded)res.end();}p.response=null;closeMetroTile(token);});
 res.once("close",()=>{clearTimeout(startup);closeMetroTile(token);});
}
function stopMetroPreview(){
 metroPreviewEpoch++;const p=metroPreview;metroPreview=null;if(!p)return;
 previewAudio(p,false);clearTimeout(p.timer);try{p.child?.kill("SIGKILL");}catch(_){}p.response?.destroy();dropTVGrant(p.grant.token);
}
// Preview stays unchanged; player profiles increase resolution only within the selected cap.
const IPTV_PROFILES=Object.freeze({low:[480,270,15,"450k","64k"],balanced:[640,360,24,"800k","96k"],standard:[854,480,25,"1200k","96k"],hd:[1280,720,25,"2200k","128k"]});
function iptvWebmArgs(source,preview=false,profile="low"){const [w,h,fps,bitrate,audio]=IPTV_PROFILES[preview?"low":profile]||IPTV_PROFILES.low;return ["-hide_banner","-loglevel","error","-nostdin","-threads","2","-protocol_whitelist","http,tcp,crypto","-format_whitelist","hls,mpegts,mov,matroska,webm,flv,asf,aac,mp3,ac3,eac3,webvtt","-rw_timeout","12000000","-http_proxy","","-i",source,"-map","0:v:0","-map","0:a:0?","-c:a","libopus","-b:a",audio,"-ac","2","-vf",`scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=${fps}`,"-c:v","libvpx","-deadline","realtime","-cpu-used","8","-lag-in-frames","0","-threads","2","-b:v",bitrate,"-g",String(fps),...(preview?["-t","600"]:[]),"-f","webm","-live","1","-cluster_time_limit","1000","pipe:1"];}
function serveCompatibleIPTV(req,res){
 const match=/^\/iptv-compatible\/([a-f0-9]{48})(?:\/(low|balanced|standard|hd))?$/.exec(req.url||""),token=match?.[1],profile=match?.[2]||"low",entry=token&&networkGrants.get(token);
 const fail=(code)=>{if(!res.headersSent&&!res.destroyed)res.writeHead(code,{"Cache-Control":"no-store"}).end();else if(!res.destroyed&&!res.writableEnded)res.end();};
 if(!entry?.iptvCompatibleSource||!["GET","HEAD"].includes(req.method))return fail(404);
 const headers={"Content-Type":"video/webm","Cache-Control":"no-store","Access-Control-Allow-Origin":"null","Accept-Ranges":"none"};
 if(req.method==="HEAD"){res.writeHead(200,headers);return res.end();}
 if(entry.iptvCompatibleJob){const old=entry.iptvCompatibleJob;old.response.destroy();try{old.child.kill("SIGKILL");}catch(_){}entry.iptvCompatibleJob=null;}
 let child;try{child=spawn(tvDecoder(),iptvWebmArgs(entry.iptvCompatibleSource,false,profile),{env:tvCodecEnv(),stdio:["ignore","pipe","pipe"],shell:false});}catch(_){return fail(503);}
 const job={child,response:res};entry.iptvCompatibleJob=job;
 let started=false,closed=false;
 const finish=()=>{if(closed)return;closed=true;clearTimeout(timer);if(entry.iptvCompatibleJob===job)entry.iptvCompatibleJob=null;try{child.kill("SIGKILL");}catch(_){}};
 const timer=setTimeout(()=>{fail(504);finish();},20000);timer.unref?.();
 child.stderr.resume();
 child.stdout.once("data",chunk=>{if(closed||res.destroyed)return;started=true;clearTimeout(timer);res.writeHead(200,headers);res.write(chunk);child.stdout.pipe(res);});
 child.once("error",()=>{fail(502);finish();});
 child.once("close",()=>{if(!started)fail(502);else if(!res.destroyed&&!res.writableEnded)res.end();finish();});
 res.once("close",finish);
}
function serveMetroPreview(req,res){
 const p=metroPreview,match=/^\/metro-preview\/([a-f0-9]{48})$/.exec(req.url||"");
 if(!p||match?.[1]!==p.token||activePage!=="library"||!["GET","HEAD"].includes(req.method)||p.child){res.writeHead(404);return res.end();}
 const headers={"Content-Type":"video/webm","Cache-Control":"no-store","Access-Control-Allow-Origin":"null","Accept-Ranges":"none"};
 if(req.method==="HEAD"){res.writeHead(200,headers);return res.end();}
 let child;try{child=spawn(tvDecoder(),iptvWebmArgs(p.grant.src,true),{env:tvCodecEnv(),stdio:["ignore","pipe","pipe"],shell:false});}catch(_){res.writeHead(503);res.end();stopMetroPreview();return;}
 p.child=child;p.response=res;res.writeHead(200,headers);child.stderr.resume();child.stdout.pipe(res);child.once("error",()=>{if(metroPreview===p)stopMetroPreview();});child.once("close",()=>{if(metroPreview===p)stopMetroPreview();});res.once("close",()=>{if(metroPreview===p)stopMetroPreview();});
}
function dropTVGrant(token){
 endAtscRecording(token,"Channel changed or stopped");clearTVSegments(token);
 const e=networkGrants.get(token);networkGrants.delete(token);
 if(e?.iptvCompatibleJob){e.iptvCompatibleJob.response.destroy();try{e.iptvCompatibleJob.child.kill("SIGKILL");}catch(_){}}
 if(e?.atsc)stopAtscLiveGuide(e.atsc.device);
 e?.atsc?.process?.kill("SIGTERM");e?.atsc?.response?.destroy();
 for(const client of e?.clients||[])client.destroy();
 // A temporary torrent is never retained once its unique Player grant ends.
 // Ordinary downloads and their data are never touched.
 if(e?.torrentJobId&&dvrDownloads)
  void dvrDownloads.handle("remove",{id:e.torrentJobId}).catch(()=>{});
}
function stopTVJobs(){for(const token of metroTileGrants.keys())closeMetroTile(token);stopMetroPreview();endAtscRecording(null,"Kinehall closing");dvrStopping=true;clearInterval(dvrTimer);dvrTimer=null;if(dvrChild)try{dvrChild.kill("SIGINT");}catch(_){}stopBuffer();}
function newDVRJob(row){
 const s=getDVR(),url=tvURL(row?.url),start=Number(row?.start),end=Number(row?.end),now=Date.now()/1000;
 if(!s.folder||!url||!Number.isFinite(start)||!Number.isFinite(end)||end<=Math.max(now,start)||end-start>8*3600||start>now+30*86400)throw Error("Invalid recording schedule or no destination");
 if(s.jobs.some(j=>j.url===url&&Math.abs(j.start-start)<2&&["scheduled","recording","complete"].includes(j.state)))return false;
 if(s.jobs.filter(j=>["scheduled","recording"].includes(j.state)).length>=100)throw Error("Too many recordings");
 if(s.jobs.length>=500){const i=s.jobs.findIndex(j=>!["scheduled","recording"].includes(j.state));if(i<0)throw Error("Too many recordings");s.jobs.splice(i,1);}
 s.jobs.push({id:randomBytes(12).toString("hex"),url,start,end,name:cleanTVTitle(row.name),title:cleanTVTitle(row.title||row.name),state:"scheduled",file:""});saveDVR();void runDVR();return true;
}
function updateSeries(rows){const s=getDVR();if(!Array.isArray(rows)||rows.length>3000)throw Error("Invalid programme list");for(const row of rows)if(s.series.some(x=>x.url===row.url&&x.title===row.title)){try{newDVRJob(row);}catch(_){}}}
async function runDVR(){
 if(dvrStopping||dvrBusy||dvrChild)return;dvrBusy=true;let grant=null,job=null;
 try{
  const s=getDVR(),now=Date.now()/1000;let changed=false;
  for(const j of s.jobs)if(j.state==="scheduled"&&j.end<=now){j.state="missed";changed=true;}
  job=s.jobs.filter(j=>j.state==="scheduled"&&j.start<=now&&j.end>now).sort((a,b)=>a.start-b.start)[0];if(!job){if(changed)saveDVR();return;}
  const folder=fs.realpathSync(s.folder),stat=fs.statSync(folder);if(!stat.isDirectory())throw Error("Recording folder unavailable");
  const space=fs.statfsSync(folder);if(Number(space.bavail)*Number(space.bsize)<1024**3)throw Error("Insufficient disk space");
  const filename=cleanTVTitle(job.name)+" - "+cleanTVTitle(job.title)+" - "+new Date(job.start*1000).toISOString().replace(/[:.]/g,"-")+" - "+job.id.slice(0,8)+".mkv";
  const output=path.join(folder,filename);
  grant=await grantExplicitLiveStream(job.url);const source=await resolveNetworkMedia(grant.token);
  if(dvrStopping||job.state!=="scheduled"){dropTVGrant(grant.token);return;}
  const child=spawn(tvDecoder(),[...tvInput(source),"-n","-t",String(Math.max(1,job.end-Date.now()/1000)),"-f","matroska",output],{env:tvCodecEnv(),stdio:["ignore","ignore","ignore"],shell:false});
  dvrChild=child;job.state="recording";job.file=output;saveDVR();let cancelled=false;
  const monitor=setInterval(()=>{try{const free=fs.statfsSync(folder);if(Number(free.bavail)*Number(free.bsize)<512*1024**2||Date.now()/1000>job.end+20){cancelled=true;child.kill("SIGINT");}}catch(_){cancelled=true;child.kill("SIGINT");}},5000);
  const finish=code=>{if(dvrChild!==child)return;dvrChild=null;clearInterval(monitor);
   if(job.state!=="cancelled")job.state=code===0&&!cancelled&&Date.now()/1000>=job.end-20?"complete":"interrupted";
   try{saveDVR();}catch(_){}dropTVGrant(grant.token);void runDVR();};
  child.once("error",()=>finish(-1));child.once("close",finish);
 }catch(_){if(job&&job.state!=="cancelled"){job.state="failed";try{saveDVR();}catch(_){}}if(grant)dropTVGrant(grant.token);}
 finally{dvrBusy=false;}
}
function ensureDVR(){if(!dvrTimer){dvrStopping=false;dvrTimer=setInterval(()=>void runDVR(),15000);void runDVR();}}
// Opt-in disk timeshift: a capped rolling HLS buffer and a stable replay
// snapshot. The user can seek within completed segments, then return live.
let bufferJob=null,bufferStarting=false;
function stopBuffer(){
 const b=bufferJob;if(!b)return false;bufferJob=null;clearInterval(b.timer);try{b.child?.kill("SIGINT");}catch(_){}
 dropTVGrant(b.input);for(const token of b.snapshots||[])dropTVGrant(token);
 const remove=()=>{try{fs.rmSync(b.dir,{recursive:true,force:true});}catch(_){}};
 if(b.child&&b.child.exitCode===null&&b.child.signalCode===null)b.child.once("close",remove);else remove();return true;
}
async function startBuffer(token){
 const entry=networkGrants.get(token);if(!entry||(!entry.url&&!entry.virtual)||entry.snapshot||bufferStarting)throw Error("Live stream unavailable");
 const radio=!!(entry.internetRadio||entry.virtual&&entry.guideChannel?.kind==="virtual"&&entry.radioBufferEligible);if(entry.virtual&&!radio)throw Error("Live stream unavailable");
 if(bufferJob?.source===token)return true;
 bufferStarting=true;stopBuffer();let grant=null,dir=null;
 try{
  const root=path.join(tvData(),"timeshift");fs.mkdirSync(root,{recursive:true,mode:0o700});
  const space=fs.statfsSync(root);if(Number(space.bavail)*Number(space.bsize)<2*1024**3)throw Error("Insufficient buffer space");
  dir=fs.mkdtempSync(path.join(root,"session-"));
  if(entry.virtual){const port=await startNetworkProxy(),id=randomBytes(24).toString("hex");if(networkGrants.size>=256)throw Error("Network media queue is full");networkGrants.set(id,{virtual:entry.virtual,virtualId:entry.virtualId,clients:new Set()});grant={token:id,src:"http://127.0.0.1:"+port+"/media/"+id+".webm"};}
  else grant=await grantExplicitLiveStream(entry.url.href,entry.httpHeaders,{hls:entry.hls});
  const source=entry.virtual?grant.src:await resolveNetworkMedia(grant.token);
  if(dvrStopping||!networkGrants.has(token))throw Error("Live stream ended");
  const input=tvInput(source),radioInput=[...input.slice(0,input.indexOf("-map")),"-map","0:a:0","-vn","-c:a","aac","-b:a","128k"];
  const args=[...(radio?radioInput:input),"-f","hls","-hls_time","6","-hls_list_size","60","-hls_flags","delete_segments+temp_file+omit_endlist","-hls_segment_filename",path.join(dir,"seg-%08d.ts"),path.join(dir,"live.m3u8")];
  const child=spawn(tvDecoder(),args,{env:tvCodecEnv(),stdio:["ignore","ignore","ignore"],shell:false});
  const b={source:token,input:grant.token,dir,child,radio,snapshots:[],timer:null};bufferJob=b;
  child.once("error",()=>{if(bufferJob===b)stopBuffer();});child.once("close",()=>{if(bufferJob===b)stopBuffer();try{fs.rmSync(b.dir,{recursive:true,force:true});}catch(_){}});
  b.timer=setInterval(()=>{try{let size=0;for(const n of fs.readdirSync(dir)){const st=fs.statSync(path.join(dir,n));if(st.isFile())size+=st.size;}const free=fs.statfsSync(dir);if(size>1024**3||Number(free.bavail)*Number(free.bsize)<512*1024**2)stopBuffer();}catch(_){stopBuffer();}},5000);return true;
 }catch(error){if(grant)dropTVGrant(grant.token);if(dir)fs.rmSync(dir,{recursive:true,force:true});throw error;}finally{bufferStarting=false;}
}
async function snapshotBuffer(sourceToken){
 const b=bufferJob;if(!b||b.source!==sourceToken)throw Error("Live buffer unavailable");
 const raw=fs.readFileSync(path.join(b.dir,"live.m3u8"),"utf8"),lines=raw.split(/\r?\n/),segments=lines.filter(x=>/^seg-\d{8}\.ts$/.test(x));
 if(!segments.length)throw Error("Live buffer is not ready");
 if(segments.length>60)throw Error("Replay segment limit exceeded");
 const id=randomBytes(24).toString("hex"),files=new Map(),snap=path.join(b.dir,"snap-"+id);fs.mkdirSync(snap,{mode:0o700});
 try{
  let bytes=0;for(const name of segments){const file=path.join(b.dir,name);bytes+=fs.statSync(file).size;if(bytes>512*1024**2)throw Error("Replay buffer too large");const target=path.join(snap,name);fs.linkSync(file,target);files.set(name,target);}
  if(b.radio){
   // Only internally generated segment basenames enter the concat list.
   const list=path.join(snap,"segments.txt"),output=path.join(snap,"radio.webm");
   fs.writeFileSync(list,segments.map(name=>"file '"+name+"'").join("\n")+"\n",{mode:0o600});
   await new Promise((resolve,reject)=>require("node:child_process").execFile(tvDecoder(),["-hide_banner","-loglevel","error","-nostdin","-protocol_whitelist","file","-f","concat","-safe","1","-i",list,"-map","0:a:0","-vn","-c:a","libopus","-b:a","96k","-t","370","-f","webm","-n",output],{env:tvCodecEnv(),timeout:45000,maxBuffer:65536},error=>error?reject(Error("Radio replay encoding failed")):resolve()));
   if(!fs.statSync(output).size)throw Error("Radio replay is empty");
   for(const file of files.values())fs.unlinkSync(file);fs.unlinkSync(list);files.clear();files.set("radio.webm",output);
  }
  const port=await startNetworkProxy();if(bufferJob!==b)throw Error("Buffer stopped");
  const manifest=lines.filter(x=>!/^#EXT-X-ENDLIST/.test(x)).map(x=>files.has(x)?"http://127.0.0.1:"+port+"/buffer/"+id+"/"+x:x).join("\n")+"\n#EXT-X-ENDLIST\n";
  while(b.snapshots.length>=1){const old=b.snapshots.shift(),e=networkGrants.get(old);dropTVGrant(old);if(e?.snapshot?.dir)fs.rmSync(e.snapshot.dir,{recursive:true,force:true});}
  networkGrants.set(id,{clients:new Set(),snapshot:{manifest,files,dir:snap}});b.snapshots.push(id);return {token:id,src:b.radio?"http://127.0.0.1:"+port+"/buffer/"+id+"/radio.webm":"http://127.0.0.1:"+port+"/media/"+id,radio:b.radio};
 }catch(error){fs.rmSync(snap,{recursive:true,force:true});throw error;}
}
function serveBuffer(req,res){
 const m=/^\/buffer\/([a-f0-9]{48})\/(seg-\d{8}\.ts|radio\.webm)$/.exec(req.url||"");if(!m)return false;
 const file=networkGrants.get(m[1])?.snapshot?.files.get(m[2]);
 if(!file||!["GET","HEAD"].includes(req.method)){res.writeHead(404);res.end();return true;}
 try{const st=fs.statSync(file);let start=0,end=st.size-1;const r=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||"");if(r){start=+r[1];end=r[2]?Math.min(+r[2],end):end;if(start>end){res.writeHead(416);res.end();return true;}}
 const headers={"Content-Type":m[2]==="radio.webm"?"audio/webm":"video/mp2t","Content-Length":end-start+1,"Accept-Ranges":"bytes","Cache-Control":"no-store","Access-Control-Allow-Origin":"null"};if(r)headers["Content-Range"]="bytes "+start+"-"+end+"/"+st.size;
 res.writeHead(r?206:200,headers);if(req.method==="HEAD")res.end();else{const stream=fs.createReadStream(file,{start,end});stream.on("error",()=>res.destroy());res.on("close",()=>stream.destroy());stream.pipe(res);}
 }catch(_){res.destroy();}return true;
}

let translationJob=null;
const translationWorker=String.raw`
import json, sys
from pathlib import Path
import ctranslate2
import sentencepiece as spm
root=Path(sys.argv[1])
source=spm.SentencePieceProcessor(model_file=str(root/"source.model"))
target=spm.SentencePieceProcessor(model_file=str(root/"target.model"))
engine=ctranslate2.Translator(str(root/"model"),device="cpu",inter_threads=1,intra_threads=2)
lines=json.load(sys.stdin)
output=[]
for start in range(0,len(lines),32):
    batch=lines[start:start+32]
    tokens=[source.encode(line,out_type=str) for line in batch]
    if any(len(row)>512 for row in tokens):
        raise ValueError("Subtitle line exceeds model input limit")
    results=engine.translate_batch(tokens,beam_size=2,max_input_length=512,max_decoding_length=512)
    translated=[target.decode(row.hypotheses[0]) for row in results]
    output.extend(translated)
    print(json.dumps({"start":start,"batch":translated},ensure_ascii=False),flush=True)
`;
function translationPaths(pair){
  if(!["en-ru","ru-en","en-ar","ar-en","ru-ar","ar-ru"].includes(pair))throw Error("Unsupported translation direction");
  const root=path.join(process.env.XDG_DATA_HOME||path.join(app.getPath("home"),".local","share"),"dk-kinehall","translation-runtime");
  const python=path.join(root,"bin","python3");
  const model=path.join(root,"models",pair);
  const ready=[path.join(root,"READY.json"),python,path.join(model,"model","model.bin"),path.join(model,"source.model"),path.join(model,"target.model")].every(p=>fs.existsSync(p));
  return {python,model,ready};
}
function cancelTranslation(){
  if(translationJob){translationJob.child.kill("SIGKILL");}
}
function translateLocal(event,pair,lines,ticket){
  if(!Number.isSafeInteger(ticket)||ticket<1)throw Error("Invalid translation job");
  const runtime=translationPaths(pair);
  if(!runtime.ready)throw Error("Offline translation runtime or language model is missing");
  if(translationJob||voiceoverJob||asrJob)throw Error("Offline speech or translation job already running");
  if(!Array.isArray(lines)||!lines.length||lines.length>12000||
    lines.some(line=>typeof line!=="string"||!line.trim()||line.length>1000)||
    Buffer.byteLength(JSON.stringify(lines),"utf8")>2*1024*1024)
      throw Error("Invalid subtitle translation input");
  return new Promise((resolve,reject)=>{
    const child=spawn(runtime.python,["-I","-c",translationWorker,runtime.model],{
      shell:false,stdio:["pipe","pipe","pipe"],env:{...process.env,LD_LIBRARY_PATH:"",PYTHONNOUSERSITE:"1",OMP_NUM_THREADS:"2",HF_HUB_OFFLINE:"1",TRANSFORMERS_OFFLINE:"1"}
    });
    const job={child};translationJob=job;
    let pending="",result=[],failed=false,totalBytes=0;
    const timer=setTimeout(()=>child.kill("SIGKILL"),30*60*1000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data",chunk=>{
      pending+=chunk;
      if(pending.length>8*1024*1024){failed=true;child.kill("SIGKILL");return;}
      let end;
      while((end=pending.indexOf("\n"))>=0){
        const line=pending.slice(0,end);pending=pending.slice(end+1);
        try{
          const value=JSON.parse(line);
          const batch=value.batch;
          if(value.start!==result.length||!Array.isArray(batch)||batch.length<1||batch.length>32||
            result.length+batch.length>lines.length||batch.some(line=>typeof line!=="string"||!line.trim()||line.length>4000))
            throw Error("Invalid translation batch");
          totalBytes+=Buffer.byteLength(JSON.stringify(batch),"utf8");
          if(totalBytes>8*1024*1024)throw Error("Translation output too large");
          result.push(...batch);
          if(!event.sender.isDestroyed())
            event.sender.send("dk-library:translation-progress",{ticket,start:value.start,batch,done:result.length,total:lines.length});
        }catch(_){failed=true;child.kill("SIGKILL");}
      }
    });
    child.stderr.resume();
    child.stdin.on("error",()=>{});
    child.on("error",()=>{failed=true;});
    child.on("close",code=>{
      clearTimeout(timer);
      if(translationJob===job)translationJob=null;
      if(code!==0||failed||!Array.isArray(result)||result.length!==lines.length||
        result.some(line=>typeof line!=="string"||!line.trim()||line.length>4000))
        reject(Error("Local translation failed or was cancelled"));
      else resolve(result);
    });
    child.stdin.end(JSON.stringify(lines));
  });
}


// DK Voiceover stage 1: timed text -> local bilingual translation -> timed
// mono WAV. No source file access, network API, downloads or arbitrary commands.
// The separately provisioned TTS package/model must be explicitly installed.
let voiceoverJob=null,voiceoverResult=null,voiceoverExporting=false;
function serveVoiceover(req,res){
  const fail=(code=404,headers={})=>{res.writeHead(code,{"Cache-Control":"no-store",...headers});res.end();};
  const match=/^\/voiceover\/([a-f0-9]{48})(?:\/(\d{1,3}))?$/.exec(req.url||"");
  const entry=match&&[voiceoverResult,voiceoverJob?.preview].find(value=>value&&!value.discarded&&value.token===match[1]);
  if(!entry||!["GET","HEAD"].includes(req.method)||entry.streams.size>=4)return fail();
  const part=match[2]===undefined?(entry.complete?{output:entry.output,size:entry.size}:null):entry.chunks?.get(Number(match[2]));
  if(!part)return fail();
  const size=part.size;
  let start=0,end=size-1,status=200;
  const range=req.headers.range;
  if(range){
    const match=/^bytes=(\d{0,15})-(\d{0,15})$/.exec(range);
    if(!match||(!match[1]&&!match[2]))return fail(416,{"Content-Range":"bytes */"+size});
    if(!match[1])start=Math.max(0,size-Number(match[2]));
    else {start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
    if(start<0||start>end||start>=size)return fail(416,{"Content-Range":"bytes */"+size});
    status=206;
  }
  const headers={"Content-Type":"audio/wav","Content-Length":String(end-start+1),
    "Accept-Ranges":"bytes","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
    "Access-Control-Allow-Origin":"null"};
  if(status===206)headers["Content-Range"]="bytes "+start+"-"+end+"/"+size;
  res.writeHead(status,headers);
  if(req.method==="HEAD"){res.end();return;}
  const stream=fs.createReadStream(part.output,{start,end});
  entry.streams.add(stream);
  stream.on("error",()=>res.destroy());stream.on("close",()=>entry.streams.delete(stream));
  res.on("close",()=>stream.destroy());stream.pipe(res);
}
function removeVoiceoverResult(entry){
  if(!entry)return;
  entry.discarded=true;
  for(const stream of entry.streams)stream.destroy();
  if(!entry.exporting)fs.rmSync(entry.dir,{recursive:true,force:true});
}
const voiceoverWorker=String.raw`
import json, sys, wave, os, struct
from pathlib import Path
import numpy as np
import ctranslate2
import sentencepiece as spm
import sherpa_onnx
translation=Path(sys.argv[1])
voice_paths={key:Path(value) for key,value in json.loads(sys.argv[2]).items()}
output=sys.argv[3]
progressive=sys.argv[4]=="1"
rows=json.load(sys.stdin)
source=spm.SentencePieceProcessor(model_file=str(translation/"source.model"))
target=spm.SentencePieceProcessor(model_file=str(translation/"target.model"))
engine=ctranslate2.Translator(str(translation/"model"),device="cpu",inter_threads=1,intra_threads=2)
engines={}
def engine_for(profile):
    if profile not in voice_paths:
        raise ValueError("Unsupported voice assignment")
    if profile not in engines:
        voice=voice_paths[profile]
        config=sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(
                vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=str(voice/"model.onnx"),tokens=str(voice/"tokens.txt"),data_dir=str(voice/"espeak-ng-data")),
                num_threads=2,provider="cpu"))
        if not config.validate():
            raise ValueError("Invalid voice model")
        engines[profile]=sherpa_onnx.OfflineTts(config)
    return engines[profile]
default_profile=next(iter(voice_paths))
rate=int(engine_for(default_profile).sample_rate)
if not 8000<=rate<=32000:
    raise ValueError("Unsupported sample rate")
def synthesize(tts,text,speed):
    audio=tts.generate(text=text,sid=0,speed=speed)
    samples=np.asarray(audio.samples,dtype=np.float32)
    native=int(audio.sample_rate)
    if not 8000<=native<=32000 or not len(samples) or not np.isfinite(samples).all():
        return np.empty(0,dtype=np.float32)
    if native!=rate:
        # Convert each generated clip to the common output sample rate.
        length=round(len(samples)*rate/native)
        if length<=0:
            return np.empty(0,dtype=np.float32)
        samples=np.interp(np.arange(length,dtype=np.float64)*native/rate,
                          np.arange(len(samples),dtype=np.float64),samples).astype(np.float32)
    return samples
# A sparse, fixed-duration PCM file lets us synthesize any segment first.
# Every cue is synthesized once, including cues spanning segment boundaries.
# A segment is immutable and published only after all its dependencies finish.
last=round(max(r["end"] for r in rows)*rate)
if last<=0 or last*2>=2**32-36:
    raise ValueError("Unsupported output duration")
block=rate*30
count=(last+block-1)//block
bounds=[]
dependencies=[[] for _ in range(count)]
for i,row in enumerate(rows):
    start=max(0,round(row["start"]*rate))
    end=min(last,round(row["end"]*rate))
    if i+1<len(rows):
        end=min(end,round(rows[i+1]["start"]*rate))
    bounds.append((start,end))
    if end>start:
        for segment in range(start//block,(end-1)//block+1):
            dependencies[segment].append(i)
def header(frames):
    size=frames*2
    return struct.pack("<4sI4s4sIHHIIHH4sI",b"RIFF",36+size,b"WAVE",b"fmt ",16,1,1,rate,rate*2,2,16,b"data",size)
priority_path=Path(output).parent/"priority.json"
def priority():
    if not progressive:
        return 0
    try:
        seconds=float(json.loads(priority_path.read_text(encoding="utf-8"))["seconds"])
        if not np.isfinite(seconds): return 0
        return min(count-1,max(0,int(seconds//30)))
    except (OSError,ValueError,KeyError,TypeError,OverflowError):
        return 0
done=set()
pending=set(range(count))
skipped=0
def process_cues(full,indices):
    global skipped
    for batch_start in range(0,len(indices),32):
        batch=indices[batch_start:batch_start+32]
        tokens=[source.encode(rows[i]["text"],out_type=str) for i in batch]
        if any(len(t)>512 for t in tokens):
            raise ValueError("Input exceeds model token limit")
        decoded=engine.translate_batch(tokens,beam_size=2,max_input_length=512,max_decoding_length=512)
        for i,translation in zip(batch,decoded):
            row=rows[i]
            text=target.decode(translation.hypotheses[0])
            start,end=bounds[i]
            room=end-start
            if room>rate/10 and text.strip():
                tts=engine_for(row.get("voice",default_profile))
                samples=synthesize(tts,text,1.0)
                if len(samples)>room:
                    speed=min(1.45,max(1.05,len(samples)/room*1.03))
                    samples=synthesize(tts,text,speed)
                if 0<len(samples)<=room and np.isfinite(samples).all():
                    full.seek(44+start*2)
                    full.write((np.clip(samples,-1,1)*32767).astype("<i2").tobytes())
                else:
                    skipped+=1
            else:
                skipped+=1
            done.add(i)
            print(json.dumps({"stage":"speech","done":len(done),"total":len(rows),"skipped":skipped}),flush=True)
with open(output,"w+b") as full:
    full.write(header(last))
    full.truncate(44+last*2)
    # Invalid/overlapping zero-length cues never belong to a segment.
    for i,(start,end) in enumerate(bounds):
        if end<=start:
            done.add(i)
            skipped+=1
    while pending:
        playhead=priority()
        # Prefer the active segment and a short forward lookahead, then
        # fill earlier gaps. A new seek is honored at the next segment.
        index=min(pending,key=lambda n:(0 if playhead<=n<playhead+3 else 1,abs(n-playhead),n<playhead,n))
        process_cues(full,[i for i in dependencies[index] if i not in done])
        if progressive:
            start=index*block
            frames=min(block,last-start)
            full.flush()
            full.seek(44+start*2)
            pcm=full.read(frames*2)
            if len(pcm)!=frames*2:
                raise ValueError("Incomplete PCM segment")
            target_path=Path(output).parent/("chunk-%03d.wav"%index)
            with open(str(target_path)+".tmp","wb") as part:
                part.write(header(frames))
                part.write(pcm)
            os.replace(str(target_path)+".tmp",target_path)
            print(json.dumps({"stage":"chunk","index":index,"frames":frames,"rate":rate,"total":len(rows)}),flush=True)
        pending.remove(index)
if len(done)!=len(rows) or skipped==len(rows):
    raise ValueError("No complete voiceover could be generated")
print(json.dumps({"stage":"complete","done":len(rows),"total":len(rows),"skipped":skipped}),flush=True)
`;
function voiceoverPaths(pair,profile="default"){
  if(!["default","male","female","speakers"].includes(profile))throw Error("Unsupported voice profile");
  const runtime=translationPaths(pair);
  const root=path.dirname(path.dirname(runtime.model));
  const baseVoice=path.join(root,"voices",pair.split("-")[1]);
  const profiles=profile==="speakers"?["default","male","female"]:[profile];
  const voices=Object.fromEntries(profiles.map(name=>[name,name==="default"?baseVoice:path.join(baseVoice,name)]));
  const ready=runtime.ready&&Object.values(voices).every(voice=>
    [path.join(voice,"READY.json"),path.join(voice,"model.onnx"),path.join(voice,"tokens.txt"),path.join(voice,"espeak-ng-data")].every(p=>fs.existsSync(p)));
  return {...runtime,voices,ready};
}
function discardVoiceover(){
  if(voiceoverJob){voiceoverJob.cancelled=true;voiceoverJob.child?.kill("SIGKILL");
    const preview=voiceoverJob.preview;if(preview){preview.discarded=true;for(const stream of preview.streams)stream.destroy();}}
  const previous=voiceoverResult;voiceoverResult=null;removeVoiceoverResult(previous);
}
// Content-addressed local voiceover cache. Explicit generation is the only
// producer. A per-session hard link keeps playback/export independent of
// eviction; failure to cache must never prevent normal generation.
const VOICE_CACHE_LIMIT=1024*1024*1024,VOICE_CACHE_COUNT=8,VOICE_MAX_BYTES=700*1024*1024;
function voiceCacheRoot(){
  return path.join(app.getPath("userData"),"generated-voiceover-v1");
}
function voiceCacheKey(runtime,pair,rows){
  try{
    const inventory=[];
    const visit=(file,depth=0)=>{
      if(depth>12||inventory.length>=8192)throw Error("Runtime inventory exceeds limit");
      const stat=fs.statSync(file);
      if(stat.isDirectory()){
        for(const name of fs.readdirSync(file).sort())visit(path.join(file,name),depth+1);
      }else if(stat.isFile()){
        inventory.push([file,stat.size,stat.mtimeMs,stat.ctimeMs,stat.ino]);
      }else throw Error("Unsupported runtime file");
    };
    visit(runtime.python);visit(runtime.model);for(const voice of Object.values(runtime.voices))visit(voice);
    visit(path.join(path.dirname(path.dirname(runtime.model)),"READY.json"));
    // The identical timed source text produces identical output regardless of
    // which media file supplied it. A changed track/cue or model invalidates it.
    return require("node:crypto").createHash("sha256")
      .update(JSON.stringify(["voice-cache-v1",voiceoverWorker,pair,rows,inventory])).digest("hex");
  }catch(_){return null;}
}
function voiceCacheWav(file,rows){
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size<44||stat.size>VOICE_MAX_BYTES)throw Error("Invalid cached WAV");
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{
    const header=Buffer.alloc(44);
    if(fs.readSync(fd,header,0,44,0)!==44||
       header.toString("ascii",0,4)!=="RIFF"||header.toString("ascii",8,16)!=="WAVEfmt "||
       header.readUInt32LE(16)!==16||header.readUInt16LE(20)!==1||
       header.readUInt16LE(22)!==1||header.readUInt16LE(34)!==16||
       header.toString("ascii",36,40)!=="data")throw Error("Invalid WAV header");
    const rate=header.readUInt32LE(24),bytes=header.readUInt32LE(40);
    if(rate<8000||rate>32000||header.readUInt32LE(28)!==rate*2||
       header.readUInt16LE(32)!==2||bytes!==stat.size-44||
       header.readUInt32LE(4)!==stat.size-8||
       Math.abs(bytes/2-Math.round(rows.reduce((end,r)=>Math.max(end,r.end),0)*rate))>1)
      throw Error("Invalid cached WAV duration");
    return stat.size;
  }finally{fs.closeSync(fd);}
}
// Enumerate only files owned by the completed generated-audio cache.
// Do not follow symlinks or accept arbitrary paths from a renderer.
function voiceCacheEntries(){
  const root=voiceCacheRoot();
  try{
    if(!fs.lstatSync(root).isDirectory())return [];
    return fs.readdirSync(root).filter(n=>/^[a-f0-9]{64}$/.test(n)).flatMap(n=>{
      const dir=path.join(root,n);
      try{
        if(!fs.lstatSync(dir).isDirectory())return [];
        const wav=fs.lstatSync(path.join(dir,"voiceover.wav"));
        if(!wav.isFile())return [];
        return [{dir,size:wav.size}];
      }catch(_){return [];}
    });
  }catch(error){if(error.code==="ENOENT")return [];throw error;}
}
function voiceCacheStats(){
  const entries=voiceCacheEntries();
  return {count:entries.length,bytes:entries.reduce((sum,item)=>sum+item.size,0)};
}
function removeVoiceCacheDirectory(dir){
  // Only delete known cache-owned names. Unexpected files are left intact.
  if(!fs.lstatSync(dir).isDirectory())throw Error("Invalid cache directory");
  const names=["voiceover.wav","result.json","priority.json","priority.json.tmp",...fs.readdirSync(dir).filter(name=>/^chunk-\d{3}\.wav(?:\.tmp)?$/.test(name))];
  for(const name of names){
    try{
      const file=path.join(dir,name),stat=fs.lstatSync(file);
      if(!stat.isFile())throw Error("Unexpected cache entry");
      fs.unlinkSync(file);
    }catch(error){if(error.code!=="ENOENT")throw error;}
  }
  try{fs.rmdirSync(dir);}catch(error){if(error.code!=="ENOTEMPTY"&&error.code!=="ENOENT")throw error;}
}
function cleanVoiceCacheTemporary(){
  // Called only after obtaining the application single-instance lock.
  try{
    const root=voiceCacheRoot();
    if(!fs.lstatSync(root).isDirectory())return;
    for(const name of fs.readdirSync(root)){
      if(!/^\.(?:session|stage)-[A-Za-z0-9]{6}$/.test(name))continue;
      try{removeVoiceCacheDirectory(path.join(root,name));}catch(_){}
    }
    voiceCachePrune();
  }catch(_){}
}
let voiceCacheConfirming=false;
async function clearVoiceCache(language){
  if(voiceoverJob||asrJob||translationJob||voiceoverExporting||voiceCacheConfirming)
    throw Error("Offline speech operation in progress");
  voiceCacheConfirming=true;
  try{
    if(!voiceCacheStats().count)return {cancelled:false,removed:0,...voiceCacheStats()};
    const ru=language==="ru";
    const answer=await dialog.showMessageBox(home,{
      type:"warning",title:ru?"Очистка кэша озвучивания":"Clear voiceover cache",
      message:ru?"Удалить сохранённые звуковые дорожки озвучивания?":"Remove saved generated voiceover audio?",
      detail:ru?"Фильмы, субтитры, экспортированные файлы и история просмотра сохранятся. Текущее озвучивание не прервётся.":"Movies, subtitles, exported files and playback history are retained. Active voiceover playback is not interrupted.",
      buttons:ru?["Отмена","Очистить кэш"]:["Cancel","Clear cache"],defaultId:0,cancelId:0,noLink:true
    });
    if(answer.response!==1)return {cancelled:true,removed:0,...voiceCacheStats()};
    if(voiceoverJob||asrJob||translationJob||voiceoverExporting)
      throw Error("Offline speech operation in progress");
    let removed=0,failed=0;
    for(const entry of voiceCacheEntries()){
      try{removeVoiceCacheDirectory(entry.dir);removed++;}
      catch(_){failed++;}
    }
    return {cancelled:false,removed,failed,...voiceCacheStats()};
  }finally{voiceCacheConfirming=false;}
}
function voiceCachePrune(){
  try{
    const root=voiceCacheRoot(),entries=[];
    for(const key of fs.readdirSync(root)){
      if(!/^[a-f0-9]{64}$/.test(key))continue;
      const dir=path.join(root,key);
      try{
        const d=fs.lstatSync(dir),wav=fs.lstatSync(path.join(dir,"voiceover.wav"));
        if(d.isDirectory()&&wav.isFile())entries.push({dir,bytes:wav.size,mtime:d.mtimeMs});
      }catch(_){}
    }
    entries.sort((a,b)=>b.mtime-a.mtime);
    let bytes=0,kept=0;
    for(const entry of entries){
      if(kept>=VOICE_CACHE_COUNT||bytes+entry.bytes>VOICE_CACHE_LIMIT)
        fs.rmSync(entry.dir,{recursive:true,force:true});
      else{bytes+=entry.bytes;kept++;}
    }
  }catch(_){}
}
function voiceCacheLoad(key,rows,output){
  if(!key)return null;
  try{
    const dir=path.join(voiceCacheRoot(),key);
    if(!fs.lstatSync(dir).isDirectory())return null;
    const manifest=path.join(dir,"result.json"),info=fs.lstatSync(manifest);
    if(!info.isFile()||info.size>4096)return null;
    const data=JSON.parse(fs.readFileSync(manifest,"utf8"));
    if(data.schema!==1||data.key!==key||data.total!==rows.length||
       !Number.isInteger(data.skipped)||data.skipped<0||data.skipped>=rows.length)return null;
    const wav=path.join(dir,"voiceover.wav"),size=voiceCacheWav(wav,rows);
    if(data.size!==size)return null;
    fs.linkSync(wav,output);
    try{const now=new Date();fs.utimesSync(dir,now,now);}catch(_){}
    return {size,skipped:data.skipped};
  }catch(_){return null;}
}
function voiceCacheSave(key,rows,output,skipped){
  if(!key)return;
  let temp=null;
  try{
    const size=voiceCacheWav(output,rows),root=voiceCacheRoot(),dest=path.join(root,key);
    temp=fs.mkdtempSync(path.join(root,".stage-"));
    fs.linkSync(output,path.join(temp,"voiceover.wav"));
    fs.writeFileSync(path.join(temp,"result.json"),JSON.stringify({schema:1,key,total:rows.length,skipped,size}),{mode:0o600,flag:"wx"});
    // A stale/corrupt entry is replaced only after a valid result is ready.
    if(fs.existsSync(dest))fs.rmSync(dest,{recursive:true,force:true});
    fs.renameSync(temp,dest);temp=null;
    voiceCachePrune();
  }catch(_){}finally{if(temp)try{fs.rmSync(temp,{recursive:true,force:true});}catch(_){}}
}
function generateVoiceover(event,pair,rows,ticket,profile="default",progressive=false,position=0){
  const runtime=voiceoverPaths(pair,profile);
  if(!runtime.ready)throw Error("Voiceover runtime is not installed");
  if(voiceoverJob||translationJob||asrJob||voiceoverExporting||voiceCacheConfirming)throw Error("Offline speech or translation job already running");
  if(typeof progressive!=="boolean"||!Number.isFinite(position)||position<0||position>10800)throw Error("Invalid progressive mode or playhead");
  if(!Number.isSafeInteger(ticket)||ticket<1||!Array.isArray(rows)||!rows.length||rows.length>6000||
    Buffer.byteLength(JSON.stringify(rows),"utf8")>2*1024*1024||
    rows.some((r,i)=>!r||!Number.isFinite(r.start)||!Number.isFinite(r.end)||r.start<0||r.end<=r.start||r.end>10800||
      (i>0&&r.start<rows[i-1].start)||typeof r.text!=="string"||!r.text.trim()||r.text.length>1000||
      (profile==="speakers"?!["default","male","female"].includes(r.voice):r.voice!==undefined)))
    throw Error("Invalid voiceover cues");
  discardVoiceover();
  const key=voiceCacheKey(runtime,pair,rows);
  let dir;
  try{
    const root=voiceCacheRoot();
    fs.mkdirSync(root,{recursive:true,mode:0o700});
    if(!fs.lstatSync(root).isDirectory())throw Error("Invalid cache directory");
    dir=fs.mkdtempSync(path.join(root,".session-"));
  }catch(_){dir=fs.mkdtempSync(path.join(app.getPath("temp"),"dk-voiceover-"));}
  const output=path.join(dir,"voiceover.wav");
  if(progressive)try{fs.writeFileSync(path.join(dir,"priority.json"),JSON.stringify({seconds:position}),{mode:0o600});}catch(error){fs.rmSync(dir,{recursive:true,force:true});throw error;}
  const cached=voiceCacheLoad(key,rows,output);
  if(cached){
    voiceoverResult={dir,output,ticket,size:cached.size,token:randomBytes(24).toString("hex"),streams:new Set(),exporting:false,discarded:false,complete:true,chunks:new Map()};
    return Promise.resolve({skipped:cached.skipped,total:rows.length,cached:true});
  }
  return new Promise((resolve,reject)=>{
    let child;
    try{child=spawn(runtime.python,["-I","-c",voiceoverWorker,runtime.model,JSON.stringify(runtime.voices),output,progressive?"1":"0"],{
      shell:false,stdio:["pipe","pipe","pipe"],env:{...process.env,LD_LIBRARY_PATH:"",PYTHONNOUSERSITE:"1",OMP_NUM_THREADS:"2",HF_HUB_OFFLINE:"1",TRANSFORMERS_OFFLINE:"1"}
    });}catch(error){fs.rmSync(dir,{recursive:true,force:true});reject(error);return;}
    const preview={dir,output,ticket,size:0,token:randomBytes(24).toString("hex"),streams:new Set(),exporting:false,discarded:false,complete:false,chunks:new Map()};
    const job={child,cancelled:false,preview,progressive,priorityIndex:Math.floor(position/30)};voiceoverJob=job;
    let pending="",complete=null,failed=false;
    const timer=setTimeout(()=>child.kill("SIGKILL"),90*60*1000);
    child.stdout.setEncoding("utf8");child.stderr.resume();
    child.stdout.on("data",chunk=>{
      pending+=chunk;if(pending.length>65536){failed=true;child.kill("SIGKILL");return;}
      let end;
      while((end=pending.indexOf("\n"))>=0){
        const line=pending.slice(0,end);pending=pending.slice(end+1);
        try{
          const value=JSON.parse(line);
          if(value.stage==="chunk"){
            const {index,frames,rate}=value;
            if(!progressive||!Number.isInteger(index)||preview.chunks.has(index)||index<0||index>=360||
              !Number.isInteger(rate)||rate<8000||rate>32000||!Number.isInteger(frames)||frames<=0||frames>rate*30)
              throw Error("Invalid generated audio segment");
            const part=path.join(dir,"chunk-"+String(index).padStart(3,"0")+".wav");
            const size=voiceCacheWav(part,[{end:frames/rate}]);
            if(size!==44+frames*2)throw Error("Invalid generated audio segment size");
            preview.chunks.set(index,{output:part,size,duration:frames/rate});
            if(!job.cancelled&&!event.sender.isDestroyed())event.sender.send("dk-library:voiceover-progress",{ticket,stage:"chunk",index,duration:frames/rate});
            continue;
          }
          if(!["translation","speech","complete"].includes(value.stage)||!Number.isInteger(value.done)||value.done<0||
             value.done>rows.length||value.total!==rows.length)throw Error("Invalid worker progress");
          const skipped=Number.isInteger(value.skipped)?Math.max(0,Math.min(rows.length,value.skipped)):0;
          if(value.stage==="complete")complete={skipped};
          if(!event.sender.isDestroyed())event.sender.send("dk-library:voiceover-progress",{ticket,stage:value.stage,done:value.done,total:rows.length,skipped});
        }catch(_){failed=true;child.kill("SIGKILL");}
      }
    });
    child.stdin.on("error",()=>{});child.on("error",()=>{failed=true;});
    child.on("close",code=>{
      clearTimeout(timer);if(voiceoverJob===job)voiceoverJob=null;
      let stat;try{stat=fs.statSync(output);}catch(_){}
      if(code!==0||failed||job.cancelled||!complete||!stat?.isFile()||stat.size<44||stat.size>700*1024*1024){
        removeVoiceoverResult(preview);reject(Error("Voiceover generation failed or was cancelled"));return;
      }
      if(key&&key===voiceCacheKey(runtime,pair,rows))voiceCacheSave(key,rows,output,complete.skipped);
      preview.size=stat.size;preview.complete=true;voiceoverResult=preview;
      resolve({skipped:complete.skipped,total:rows.length,cached:false});
    });
    child.stdin.end(JSON.stringify(rows));
  });
}


/* Offline ASR: separately provisioned Whisper.cpp CLI and multilingual
 * base model. No download, shell, remote audio, or renderer-provided binary. */
let asrJob=null;
const ASR_LIMIT=10800,ASR_BYTES=8*1024*1024;
function asrPaths(){
  const root=path.join(process.env.XDG_DATA_HOME||path.join(app.getPath("home"),".local","share"),"dk-kinehall","speech-runtime");
  const cli=path.join(root,"bin","whisper-cli"),model=path.join(root,"models","ggml-base.bin");
  const ffmpeg=path.join(app.getAppPath(),"bin","ffmpeg"),ffprobe=path.join(app.getAppPath(),"bin","ffprobe");
  let ready=false;
  try{
    for(const file of [cli,ffmpeg,ffprobe])fs.accessSync(file,fs.constants.X_OK);
    const stat=fs.statSync(model);ready=stat.isFile()&&stat.size>1024*1024&&stat.size<512*1024*1024&&fs.existsSync(path.join(root,"READY.json"));
  }catch(_){}
  return {cli,model,ffmpeg,ffprobe,ready};
}
function cancelASR(){
  if(asrJob){asrJob.cancelled=true;asrJob.child?.kill("SIGKILL");}
}
function asrProgress(event,job,stage,percent){
  if(!job.cancelled&&!event.sender.isDestroyed())event.sender.send("dk-library:asr-progress",{ticket:job.ticket,stage,percent:Math.max(0,Math.min(100,Math.floor(percent)))});
}
function asrProcess(job,command,args,timeout,onLine=()=>{},capture=false,extraEnv={}){
  if(job.cancelled)throw Error("Speech recognition cancelled");
  return new Promise((resolve,reject)=>{
    let child;
    try{child=spawn(command,args,{shell:false,stdio:["ignore","pipe","pipe"],env:{...process.env,
      LD_LIBRARY_PATH:path.join(app.getAppPath(),"lib")+path.delimiter+(process.env.LD_LIBRARY_PATH||""),
      OMP_NUM_THREADS:"2",HF_HUB_OFFLINE:"1",TRANSFORMERS_OFFLINE:"1",...extraEnv}});}
    catch(error){reject(error);return;}
    job.child=child;
    let output="",pending="",failed=false;
    const timer=setTimeout(()=>{failed=true;child.kill("SIGKILL");},timeout);
    child.stdout.setEncoding("utf8");child.stderr.setEncoding("utf8");
    child.stdout.on("data",chunk=>{
      if(capture){output+=chunk;if(output.length>512*1024){failed=true;child.kill("SIGKILL");}}
      else onLine(chunk);
    });
    child.stderr.on("data",chunk=>{
      pending+=chunk;
      if(pending.length>65536)pending=pending.slice(-32768);
      const lines=pending.split(/[\r\n]+/);pending=lines.pop()||"";
      for(const line of lines)onLine(line);
    });
    child.on("error",()=>{failed=true;});
    child.on("close",code=>{
      clearTimeout(timer);job.child=null;
      if(failed||job.cancelled||code!==0)reject(Error(job.cancelled?"Speech recognition cancelled":"Offline speech worker failed"));
      else resolve(output);
    });
  });
}
function parseASRSrt(text,duration){
  if(typeof text!=="string"||Buffer.byteLength(text,"utf8")>ASR_BYTES)throw Error("Subtitle output exceeds limit");
  const rows=[];
  const stamp=value=>{
    const m=/^(\d{2}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
    return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000:NaN;
  };
  for(const block of text.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").trim().split(/\n\s*\n/)){
    const lines=block.split("\n"),index=lines.findIndex(line=>line.includes("-->"));
    if(index<0)continue;
    const [a,b]=lines[index].split("-->").map(v=>v.trim());
    const start=stamp(a),end=stamp(b);
    const line=lines.slice(index+1).join(" ").replace(/[\u0000-\u001f]+/g," ").trim();
    if(!line)continue;
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>duration+2||line.length>1000||rows.length>=6000)
      throw Error("Invalid or excessive generated subtitles");
    rows.push({start,end:Math.min(duration,end),text:line});
  }
  const valid=rows.filter(r=>r.end>r.start).sort((a,b)=>a.start-b.start);
  if(!valid.length)throw Error("No speech recognized");
  return valid;
}
function asrCacheRoot(){return path.join(app.getPath("userData"),"generated-subtitles-v1");}
function readASRCache(file,duration){
  try{
    const stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.size>ASR_BYTES)return null;
    const srt=fs.readFileSync(file,"utf8"),rows=parseASRSrt(srt,duration);
    return {rows,srt,cached:true};
  }catch(_){return null;}
}
function saveASRCache(file,srt){
  const root=asrCacheRoot();
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const tmp=file+"."+randomBytes(8).toString("hex")+".tmp";
  try{
    fs.writeFileSync(tmp,srt,{mode:0o600,flag:"wx"});
    fs.renameSync(tmp,file);
  }finally{try{fs.unlinkSync(tmp);}catch(_){}}
  // Keep at most 128 transcripts or 64 MiB, oldest first. No media copies.
  const files=fs.readdirSync(root).filter(n=>/^[a-f0-9]{64}(?:\.[a-z]{2,3})?\.srt$/.test(n)).flatMap(n=>{
    try{const name=path.join(root,n),stat=fs.lstatSync(name);return stat.isFile()?[{name,stat}]:[];}catch(_){return [];}
  }).sort((a,b)=>b.stat.mtimeMs-a.stat.mtimeMs);
  let bytes=0;
  files.forEach((entry,i)=>{bytes+=entry.stat.size;if((i>=128||bytes>64*1024*1024)&&entry.name!==file)try{fs.unlinkSync(entry.name);}catch(_){}});
}
async function generateASR(event,source,language,audioIndex,ticket){
  if(asrJob||translationJob||voiceoverJob)throw Error("Another offline speech job is running");
  if(!["en","ru","ar","auto"].includes(language)||!Number.isInteger(audioIndex)||audioIndex<0||audioIndex>31||
     !Number.isSafeInteger(ticket)||ticket<1)throw Error("Invalid speech recognition request");
  const runtime=asrPaths();if(!runtime.ready)throw Error("Offline speech runtime is not installed");
  const job={ticket,child:null,cancelled:false};asrJob=job;
  let dir=null;
  try{
    // Same selected-file path boundary as the existing codec bridge.
    const target=await require("./codec-source.cjs").resolveSource(source,checkPlayableSource);
    const stat=await fs.promises.stat(target);
    if(!stat.isFile())throw Error("A local media file is required");
    const probe=JSON.parse(await asrProcess(job,runtime.ffprobe,["-v","error","-protocol_whitelist","file,pipe","-show_entries","format=duration,start_time:stream=codec_type","-of","json",target],30000,()=>{},true));
    const duration=Number(probe.format?.duration),tracks=(probe.streams||[]).filter(s=>s.codec_type==="audio");
    if(!Number.isFinite(duration)||duration<=0||duration>ASR_LIMIT||audioIndex>=tracks.length)throw Error("Unsupported duration or audio track");
    const modelStat=fs.statSync(runtime.model),cliStat=fs.statSync(runtime.cli);
    const key=require("node:crypto").createHash("sha256").update(JSON.stringify(["asr-v1",target,stat.size,stat.mtimeMs,stat.ino,audioIndex,language,modelStat.size,modelStat.mtimeMs,cliStat.size,cliStat.mtimeMs])).digest("hex");
    const cacheRoot=asrCacheRoot();
    // A detected-language suffix preserves the actual language across restarts.
    // Do not treat manually forced transcripts as automatically detected.
    const cacheFiles=language==="auto"?["en","ru","ar"].map(code=>({code,file:path.join(cacheRoot,key+"."+code+".srt")})):
      [{code:language,file:path.join(cacheRoot,key+".srt")}];
    for(const entry of cacheFiles){
      const cached=readASRCache(entry.file,duration);
      if(cached){asrProgress(event,job,"cached",100);return {...cached,language:entry.code};}
    }
    dir=fs.mkdtempSync(path.join(app.getPath("temp"),"dk-asr-"));
    const wav=path.join(dir,"audio.wav"),output=path.join(dir,"transcript");
    asrProgress(event,job,"extract",0);
    // Rebase container start to source time zero; fill initial audio gaps
    // instead of shifting the dialogue to the first audio sample.
    await asrProcess(job,runtime.ffmpeg,["-nostdin","-hide_banner","-loglevel","error","-progress","pipe:1","-protocol_whitelist","file,pipe","-threads","2","-copyts","-start_at_zero","-i",target,
      "-map","0:a:"+audioIndex,"-vn","-sn","-dn","-af","aresample=16000:async=1:first_pts=0","-ac","1","-ar","16000","-c:a","pcm_s16le","-t",String(duration),"-y",wav],
      30*60*1000,chunk=>{
        for(const match of String(chunk).matchAll(/out_time_us=(\d+)/g))asrProgress(event,job,"extract",Math.min(15,Number(match[1])/1000000/duration*15));
      });
    const wavStat=fs.statSync(wav);
    if(wavStat.size<44||wavStat.size>ASR_LIMIT*32000+1024*1024)throw Error("Audio extraction exceeds limit");
    let detected=language==="auto"?null:language;
    asrProgress(event,job,language==="auto"?"detect":"recognize",15);
    await asrProcess(job,runtime.cli,["-m",runtime.model,"-f",wav,"-l",language,"-t","2","-ng","-osrt","-of",output,"-pp"],
      4*60*60*1000,line=>{
        if(language==="auto"){
          const found=/auto-detected language:\s*([a-z]{2,3})\s*\(p\s*=\s*([0-9.]+)\)/i.exec(line);
          if(found){
            const confidence=Number(found[2]);
            if(Number.isFinite(confidence)&&confidence>=0.5&&confidence<=1)
              detected=found[1].toLowerCase();
          }
        }
        const match=/progress\s*=\s*(\d+)%/i.exec(line);
        if(match)asrProgress(event,job,"recognize",15+Number(match[1])*.84);
      });
    if(language==="auto"&&!["en","ru","ar"].includes(detected))
      throw Error("Speech language uncertain or unsupported; choose the original language manually");
    const file=path.join(cacheRoot,key+(language==="auto"?"."+detected:"")+".srt");
    const srtFile=output+".srt";
    if(fs.statSync(srtFile).size>ASR_BYTES)throw Error("Subtitle output exceeds limit");
    const srt=fs.readFileSync(srtFile,"utf8"),rows=parseASRSrt(srt,duration);
    const after=await fs.promises.stat(target);
    if(job.cancelled||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ino!==stat.ino)throw Error("Media changed during recognition");
    saveASRCache(file,srt);asrProgress(event,job,"complete",100);
    return {rows,srt,cached:false,language:detected};
  }finally{
    if(dir)fs.rmSync(dir,{recursive:true,force:true});
    if(asrJob===job)asrJob=null;
  }
}


// Optional local speaker clustering. The diarization engine returns anonymous
// speaker numbers only; no identity, gender or biometric matching is inferred.
const DIARIZATION_LIMIT=10800;
const diarizationWorker=String.raw`
import json, sys, wave
from pathlib import Path
import numpy as np
import sherpa_onnx
root=Path(sys.argv[1])
rate=16000
core=300*rate
margin=15*rate
embedding_config=sherpa_onnx.SpeakerEmbeddingExtractorConfig(
    model=str(root/"embedding.onnx"),num_threads=2,provider="cpu")
config=sherpa_onnx.OfflineSpeakerDiarizationConfig(
    segmentation=sherpa_onnx.OfflineSpeakerSegmentationModelConfig(
        pyannote=sherpa_onnx.OfflineSpeakerSegmentationPyannoteModelConfig(
            model=str(root/"segmentation.onnx"),window_shift_ratio=0.1),
        num_threads=2,provider="cpu"),
    embedding=embedding_config,
    clustering=sherpa_onnx.FastClusteringConfig(num_clusters=-1,threshold=0.5),
    min_duration_on=0.3,min_duration_off=0.5)
if not config.validate():
    raise ValueError("Invalid speaker models")
engine=sherpa_onnx.OfflineSpeakerDiarization(config)
extractor=sherpa_onnx.SpeakerEmbeddingExtractor(embedding_config)
if engine.sample_rate!=rate:
    raise ValueError("Unexpected speaker sample rate")
def unit(vector):
    v=np.asarray(vector,dtype=np.float32)
    norm=np.linalg.norm(v)
    return v/norm if v.ndim==1 and np.isfinite(norm) and norm>1e-8 else None
def fingerprint(pcm,segments,local_id):
    # Prefer clean solo speech, not simultaneous voices. Limit each
    # representative sample to 12 seconds.
    candidates=[]
    for start,end,speaker in segments:
        if speaker!=local_id: continue
        if any(other!=speaker and min(end,b)>max(start,a) for a,b,other in segments):
            continue
        if end-start>=1.25:
            candidates.append((start,end))
    samples=[]
    remaining=12*rate
    for start,end in sorted(candidates,key=lambda x:x[1]-x[0],reverse=True):
        a=max(0,round(start*rate))
        b=min(len(pcm),round(end*rate),a+remaining)
        if b>a:
            samples.append(pcm[a:b])
            remaining-=b-a
        if remaining<=0: break
    if sum(len(x) for x in samples)<2*rate:
        return None
    stream=extractor.create_stream()
    stream.accept_waveform(sample_rate=rate,waveform=np.ascontiguousarray(np.concatenate(samples)))
    stream.input_finished()
    if not extractor.is_ready(stream):
        return None
    return unit(extractor.compute(stream))
centroids=[]
weights=[]
rows=[]
unassigned=0
with wave.open(sys.argv[2],"rb") as wav:
    if wav.getnchannels()!=1 or wav.getsampwidth()!=2 or wav.getframerate()!=rate:
        raise ValueError("Unsupported speaker audio")
    n=wav.getnframes()
    if not 0<n<=10800*rate:
        raise ValueError("Speaker audio exceeds duration limit")
    for base in range(0,n,core):
        end_core=min(n,base+core)
        lo=max(0,base-margin)
        hi=min(n,end_core+margin)
        wav.setpos(lo)
        pcm=np.frombuffer(wav.readframes(hi-lo),dtype="<i2").astype(np.float32)/32768.0
        def progress(done,total):
            if total>0:
                p=100*(base+(end_core-base)*min(1,done/total)*0.9)/n
                print("dk_speakers_progress="+str(int(p)),file=sys.stderr,flush=True)
            return 0
        result=engine.process(pcm,callback=progress).sort_by_start_time()
        local=[]
        for seg in result:
            start=max(0,float(seg.start))
            end=min(len(pcm)/rate,float(seg.end))
            if np.isfinite(start) and np.isfinite(end) and end>start:
                local.append((start,end,int(seg.speaker)))
        # Match anonymous local clusters against earlier windows. Do not
        # infer identity or gender; ambiguous matches use the default voice.
        ids={}
        used=set()
        labels=sorted({speaker for a,b,speaker in local},
                      key=lambda speaker:-sum(b-a for a,b,s in local if s==speaker))
        for speaker in labels:
            vector=fingerprint(pcm,local,speaker)
            if vector is None:
                ids[speaker]=-1
                continue
            ranked=sorted(((float(np.dot(vector,c)),i) for i,c in enumerate(centroids)),reverse=True)
            best=ranked[0] if ranked else None
            if best and best[1] not in used and best[0]>=0.72 and (len(ranked)==1 or best[0]-ranked[1][0]>=0.08):
                idx=best[1]
                updated=unit(centroids[idx]*min(weights[idx],4)+vector)
                if updated is not None: centroids[idx]=updated
                weights[idx]+=1
            elif (best and best[0]>=0.55) or len(centroids)>=32:
                ids[speaker]=-1
                continue
            else:
                idx=len(centroids)
                centroids.append(vector)
                weights.append(1)
            ids[speaker]=idx
            used.add(idx)
        for start,end,speaker in local:
            a=max(base/rate,lo/rate+start)
            b=min(end_core/rate,lo/rate+end)
            if b<=a: continue
            idx=ids.get(speaker,-1)
            if idx<0:
                unassigned+=1
                continue
            rows.append([round(a,3),round(b,3),idx])
            if len(rows)>12000:
                raise ValueError("Too many speaker segments")
        print("dk_speakers_progress="+str(int(100*end_core/n)),file=sys.stderr,flush=True)
if not rows:
    raise ValueError("No confident speaker clusters")
rows.sort(key=lambda r:r[0])
print(json.dumps({"rows":rows,"unassigned":unassigned},separators=(",",":")),flush=True)
`;
function diarizationPaths(){
  const base=path.join(process.env.XDG_DATA_HOME||path.join(app.getPath("home"),".local","share"),"dk-kinehall","translation-runtime");
  const python=path.join(base,"bin","python3"),root=path.join(base,"diarization");
  const ffmpeg=path.join(app.getAppPath(),"bin","ffmpeg"),ffprobe=path.join(app.getAppPath(),"bin","ffprobe");
  let ready=false;
  try{
    for(const file of [python,ffmpeg,ffprobe])fs.accessSync(file,fs.constants.X_OK);
    ready=["READY.json","segmentation.onnx","embedding.onnx"].every(name=>fs.statSync(path.join(root,name)).isFile());
  }catch(_){}
  return {python,root,ffmpeg,ffprobe,ready};
}
async function identifySpeakers(event,source,audioIndex,ticket){
  if(asrJob||translationJob||voiceoverJob||voiceoverExporting||voiceCacheConfirming)throw Error("Another offline job is running");
  if(!Number.isInteger(audioIndex)||audioIndex<0||audioIndex>31||!Number.isSafeInteger(ticket)||ticket<1)throw Error("Invalid speaker request");
  const runtime=diarizationPaths();if(!runtime.ready)throw Error("Offline speaker models not installed");
  const job={ticket,child:null,cancelled:false};asrJob=job;
  let dir=null;
  try{
    const target=await require("./codec-source.cjs").resolveSource(source,checkPlayableSource);
    const stat=await fs.promises.stat(target);
    if(!stat.isFile())throw Error("A local media file is required");
    const probe=JSON.parse(await asrProcess(job,runtime.ffprobe,["-v","error","-protocol_whitelist","file,pipe","-show_entries","format=duration:stream=codec_type","-of","json",target],30000,()=>{},true));
    const duration=Number(probe.format?.duration),tracks=(probe.streams||[]).filter(s=>s.codec_type==="audio");
    if(!Number.isFinite(duration)||duration<=0||duration>DIARIZATION_LIMIT||audioIndex>=tracks.length)
      throw Error("Speaker analysis currently supports media up to 180 minutes");
    dir=fs.mkdtempSync(path.join(app.getPath("temp"),"dk-speakers-"));
    const wav=path.join(dir,"audio.wav");
    asrProgress(event,job,"speaker-extract",0);
    await asrProcess(job,runtime.ffmpeg,["-nostdin","-hide_banner","-loglevel","error","-progress","pipe:1","-protocol_whitelist","file,pipe","-threads","2","-copyts","-start_at_zero","-i",target,
      "-map","0:a:"+audioIndex,"-vn","-sn","-dn","-af","aresample=16000:async=1:first_pts=0","-ac","1","-ar","16000","-c:a","pcm_s16le","-t",String(duration),"-y",wav],
      30*60*1000,chunk=>{
        for(const match of String(chunk).matchAll(/out_time_us=(\d+)/g))asrProgress(event,job,"speaker-extract",Math.min(15,Number(match[1])/1000000/duration*15));
      });
    if(fs.statSync(wav).size>DIARIZATION_LIMIT*32000+1024*1024)throw Error("Speaker audio exceeds limit");
    asrProgress(event,job,"speakers",15);
    const raw=await asrProcess(job,runtime.python,["-I","-c",diarizationWorker,runtime.root,wav],180*60*1000,line=>{
      const match=/dk_speakers_progress=(\d+)/.exec(line);
      if(match)asrProgress(event,job,"speakers",15+Number(match[1])*.84);
    },true,{LD_LIBRARY_PATH:"",PYTHONNOUSERSITE:"1"});
    const payload=JSON.parse(raw),rows=payload.rows;
    if(!Number.isSafeInteger(payload.unassigned)||payload.unassigned<0||!Array.isArray(rows)||!rows.length||rows.length>12000||rows.some(r=>!Array.isArray(r)||r.length!==3||
      !Number.isFinite(r[0])||!Number.isFinite(r[1])||r[0]<0||r[1]<=r[0]||r[1]>duration+2||
      !Number.isSafeInteger(r[2])||r[2]<0||r[2]>10000))throw Error("Invalid speaker timeline");
    const sorted=rows.sort((a,b)=>a[0]-b[0]),ids=new Map(),segments=[];
    for(const [start,end,rawId] of sorted){
      if(!ids.has(rawId)){
        if(ids.size>=32)throw Error("Too many detected speakers");
        ids.set(rawId,ids.size);
      }
      if(Math.min(end,duration)>start)segments.push({start,end:Math.min(end,duration),speaker:ids.get(rawId)});
    }
    if(!segments.length)throw Error("No speakers detected");
    const after=await fs.promises.stat(target);
    if(job.cancelled||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ino!==stat.ino)throw Error("Media changed during speaker analysis");
    asrProgress(event,job,"complete",100);
    return {segments,count:ids.size,unassigned:payload.unassigned};
  }finally{
    if(dir)fs.rmSync(dir,{recursive:true,force:true});
    if(asrJob===job)asrJob=null;
  }
}

let externalSelections=[],externalWork=Promise.resolve(),dvrDownloads=null;
let installed=false,home=null,player=null,playerFile=null,playerLoading=null,activePage="library",scanActive=false;
let scanController=null,scanPromise=null;
let metadataBusy=0;
let libraryView={mode:"movie",series:null,season:null,homePage:"start",collectionBrowseId:null,live:false,dvr:false};
let navHistory=[],navIndex=-1,lastNavigationInput=null;
function recordNavigation(page){
  const entry={page,view:{...libraryView}};
  const previous=navHistory[navIndex],route=v=>JSON.stringify(v.dvr?["dvr"]:v.live?[v.radio?"radio":"live"]:v.homePage?[v.homePage,v.homePage==="collections"?v.collectionBrowseId||null:null]:[v.mode,v.mode==="tv"?v.series||null:null,v.mode==="tv"&&v.series?v.season??null:null]);
  if(previous?.page===page&&route(previous.view)===route(entry.view)){navHistory[navIndex]=entry;return;}
  navHistory=navHistory.slice(0,navIndex+1);
  navHistory.push(entry);
  if(navHistory.length>150)navHistory.shift();
  navIndex=navHistory.length-1;
}
function recordLibraryView(value){
  if(!value||!["movie","tv"].includes(value.mode))return false;
  libraryView={mode:value.mode,series:value.mode==="tv"&&typeof value.series==="string"?value.series.slice(0,300):null,
    season:Number.isInteger(value.season)&&value.season>=0?value.season:null,
    homePage:["start","home","watch","collections"].includes(value.homePage)?value.homePage:null,
    collectionBrowseId:typeof value.collectionBrowseId==="string"?value.collectionBrowseId.slice(0,180):null,
    live:value.live===true,radio:value.radio===true,dvr:value.dvr===true,
    homeFilters:Object.fromEntries(["query","genre","year","rating","watched","sort"].map(k=>[k,String(value.homeFilters?.[k]||"").slice(0,180)])),
    collectionFilter:{kind:String(value.collectionFilter?.kind||"").slice(0,40),value:String(value.collectionFilter?.value||"").slice(0,180),query:String(value.collectionFilter?.query||"").slice(0,180),saved:value.collectionFilter?.saved===true},
    watchedFilter:String(value.watchedFilter||"").slice(0,40),visibleCount:Math.max(72,Math.min(10000,Number(value.visibleCount)||72)),scroll:Math.max(0,Math.min(1000000,Number(value.scroll)||0)),mainScroll:Math.max(0,Math.min(1000000,Number(value.mainScroll)||0)),homeScroll:Math.max(0,Math.min(1000000,Number(value.homeScroll)||0))};
  if(activePage==="library")recordNavigation("library");
  return true;
}
async function navigateHistory(direction,origin="renderer"){
  // Some desktop window managers also deliver app-command for the same
  // physical mouse event. Suppress only the cross-channel duplicate.
  const now=Date.now();
  if(lastNavigationInput?.direction===direction&&lastNavigationInput.origin!==origin&&now-lastNavigationInput.time<220)return false;
  lastNavigationInput={direction,origin,time:now};
  if(![-1,1].includes(direction)||navIndex+direction<0||navIndex+direction>=navHistory.length)return false;
  const next=navHistory[navIndex+direction];
  if(next.page==="player"&&!installedWindow())return false;
  navIndex+=direction;
  libraryView={...next.view};
  if(next.page==="library"){
    if(home.isFullScreen())home.setFullScreen(false);
    home.webContents.send("dk-library:restore-navigation",libraryView);
  }
  return showPage(next.page,false);
}
let maintenanceBusy=false;
let metadataRefreshing=false;
function maintenanceStatus(value){
  if(home&&!home.isDestroyed())home.webContents.send("dk-library:maintenance-status",value);
  if(installedWindow())player.webContents.send("dk-library:maintenance-status",value);
}

// Only explicitly selected files receive a restore grant. Keep live grants
// for the session, but persist only the most recently selected file.
// These grants never authorize Library deletion or directory enumeration.
const restoreGrants=new Map();
const rememberedPath=()=>path.join(app.getPath("userData"),"last-selected-media.json");
function verifiedRecord(record){
  if(!record||typeof record.path!=="string"||record.path.length>4096||
    !path.isAbsolute(record.path)||record.path.includes("\0")||
    !/^restore:[a-f0-9]{64}$/.test(record.id||"")||
    !Number.isSafeInteger(record.size)||record.size<0||!Number.isFinite(record.modified)||
    typeof record.key!=="string"||record.key.length>8192)
    throw Error("Invalid saved file");
  const stat=fs.statSync(record.path);
  if(!stat.isFile()||stat.size!==record.size||Math.abs(stat.mtimeMs-record.modified)>1||
     path.basename(record.path)!==record.name||
     record.key!=="file:"+record.name+":"+record.size+":"+record.modified)
    throw Error("Saved file is missing or has changed");
  return {target:record.path,stat};
}
async function checkPlayableSource(id,filePath){
  if(!String(id).startsWith("restore:"))return native.checkVideo(id,filePath);
  const record=restoreGrants.get(id);
  if(!record||record.path!==filePath)throw Error("File restore grant rejected");
  return verifiedRecord(record);
}
async function rememberMedia(source,key){
  if(!source||typeof source!=="object"||typeof source.path!=="string"||
    !path.isAbsolute(source.path)||source.path.length>4096||source.path.includes("\0"))
    return false;
  if(source.kind==="native")await checkPlayableSource(source.id,source.path);
  else if(source.kind!=="picked")return false;
  const record={id:"restore:"+randomBytes(32).toString("hex"),path:source.path,
    name:source.name,size:source.size,modified:source.modified,key};
  verifiedRecord(record);
  const dest=rememberedPath(),temp=dest+".tmp";
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(temp,JSON.stringify(record),{mode:0o600});
  fs.renameSync(temp,dest);
  return true;
}
function restoreMedia(key){
  let record;
  try{record=JSON.parse(fs.readFileSync(rememberedPath(),"utf8"));}
  catch(_){return null;}
  if(record.key!==key)return null;
  verifiedRecord(record);
  restoreGrants.set(record.id,record);
  return {row:{id:record.id,nativePath:record.path,filename:record.name,
    size:record.size,modified:record.modified},opened:{
    url:pathToFileURL(record.path).href,name:record.name,nativePath:record.path,
    size:record.size,modified:record.modified}};
}
async function readPlayableRange(id,filePath,start,end){
  if(!String(id).startsWith("restore:"))return native.readRange(id,filePath,start,end);
  const {target,stat}=await checkPlayableSource(id,filePath);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||
     end<start||end>stat.size||end-start>8*1024*1024)throw Error("Invalid media byte range");
  const handle=await fs.promises.open(target,"r");
  try{
    const bytes=Buffer.alloc(end-start);
    let used=0;
    while(used<bytes.length){
      const {bytesRead}=await handle.read(bytes,used,bytes.length-used,start+used);
      if(!bytesRead)break;
      used+=bytesRead;
    }
    return new Uint8Array(bytes.subarray(0,used));
  }finally{await handle.close();}
}

/* Jellyfin catalog bridge: separate authenticated local HTTP process, as in
 * DK Media Plus. Never forwards arbitrary renderer URLs, credentials, writes,
 * playback commands, or paths outside the selected Kinehall library folders.
 * Only exact file-path and item-kind matches can supply metadata.
 */
// Private, separately licensed Jellyfin runtime. Never adopt an external
// process or modify the explicitly configured read-only Jellyfin server.
let jfState=null,jfConfig=null,jfStarting=false,jfStopping=false,jfClosing=false,jfQueue=Promise.resolve();
const jfPowerFile=()=>path.join(app.getPath("userData"),"jellyfin-power.json");
function jfEnabled(){try{return JSON.parse(fs.readFileSync(jfPowerFile(),"utf8")).enabled!==false;}catch(_){return true;}}
function jfWrite(file,data){
  const tmp=file+"."+randomBytes(8).toString("hex");
  fs.writeFileSync(tmp,data,{mode:0o600,flag:"wx"});
  try{fs.renameSync(tmp,file);}finally{try{fs.unlinkSync(tmp);}catch(_){}}
}
// One desktop power switch controls both the private metadata engine and
// the detached account-free home-network streaming service.
const profileFile=()=>path.join(app.getPath("userData"),"dk-profiles-v1.json");
let activeProfile=null,profileChanging=false,profileLeaving=false,profileDeferredExternal=[];
const profileColors=["#20558a","#765682","#326b58","#955329","#52618f","#844d58"];
function profileName(value){if(typeof value!=="string")throw Error("Enter a profile name");const name=value.trim().normalize("NFC");if(!name||name.length>40||/[\x00-\x1f\x7f]/.test(name))throw Error("Enter a valid profile name");return name;}
function validateProfiles(saved){
 if(saved?.version!==1||!Array.isArray(saved.profiles)||!saved.profiles.length||saved.profiles.length>24||saved.profiles[0]?.id!=="owner")throw Error("Invalid profile file");
 const ids=new Set(),names=new Set();
 for(const row of saved.profiles){if(!row||!(row.id==="owner"||/^[a-f0-9]{32}$/.test(row.id))||ids.has(row.id)||profileName(row.name)!==row.name||names.has(row.name.toLocaleLowerCase())||!/^#[0-9a-f]{6}$/i.test(row.color))throw Error("Invalid profile record");ids.add(row.id);names.add(row.name.toLocaleLowerCase());}
 if(saved.defaultId!==null&&!ids.has(saved.defaultId))throw Error("Invalid default profile");
 return saved;
}
function readProfiles(){
 const file=profileFile(),backup=file+".bak";
 const load=p=>validateProfiles(JSON.parse(fs.readFileSync(p,"utf8")));
 try{return load(file);}catch(error){
  // A valid backup must win over both a corrupt and a missing primary.
  let restored;
  try{restored=load(backup);}catch(backupError){
   if(error.code!=="ENOENT"||backupError.code!=="ENOENT")
    throw Error("Profile file and backup could not be read. Existing data has been kept; repair the profile files before continuing.");
   const created={version:1,defaultId:null,profiles:[{id:"owner",name:"Derek",color:profileColors[0]},{id:randomBytes(16).toString("hex"),name:"Megan",color:profileColors[1]}]};
   fs.mkdirSync(path.dirname(file),{recursive:true});jfWrite(file,JSON.stringify(created));return created;
  }
  // Preserve the failed primary byte-for-byte; never overwrite the good backup.
  if(error.code!=="ENOENT"){
   const evidence=file+".damaged-"+Date.now()+"-"+randomBytes(4).toString("hex");
   fs.copyFileSync(file,evidence,fs.constants.COPYFILE_EXCL);
  }
  // Show the chooser after recovery rather than guessing which profile was active.
  restored.defaultId=null;
  jfWrite(file,JSON.stringify(restored));
  console.warn("DK Media Window: recovered profile catalogue from backup");
  return restored;
 }
}
function saveProfiles(value){const file=profileFile();jfWrite(file+".bak",fs.readFileSync(file,"utf8"));jfWrite(file,JSON.stringify(value));}
function startupPage(library){try{activeProfile=readProfiles().defaultId;return activeProfile?library:"profiles.html";}catch(_){activeProfile=null;return "profiles.html";}}
function profilePageAllowed(event){return home&&!home.isDestroyed()&&event.sender===home.webContents&&event.senderFrame?.url?.startsWith("file://")&&event.senderFrame.url.split("?")[0].endsWith("/profiles.html");}
function profileSnapshot(){return {...readProfiles(),activeId:activeProfile};}
async function profileAction(event,action,data){
 const chooser=profilePageAllowed(event),library=allowed(event);
 if(!chooser&&!library)throw Error("Profile request rejected");
 if(action==="status")return profileSnapshot();
 if(profileChanging)throw Error("Profile switch already in progress");
 if(action==="choose"){
  if(!library)throw Error("Profile chooser already open");
  if(scanActive||scanPromise||maintenanceBusy||metadataRefreshing)throw Error("Finish or stop the current library task before switching profiles.");
  profileChanging=true;profileLeaving=true;
  try{
   await playerOpenQueue.catch(()=>{});
   if(installedWindow()){
    const flushed=await player.webContents.executeJavaScript("window.DKFlushProfilePlayback?.() || false");
    if(flushed!==true)throw Error("Could not save the current profile's playback. Try again.");
   }
   for(const id of luaExtensions.keys())stopLuaExtension(id,true);
   stopMetroPreview();stopTVBackground();for(const token of metroTileGrants.keys())closeMetroTile(token);
   if(installedWindow())disposeFailedPlayer(player);
   setLibraryWatch(false);guidePlayerBounds=null;guidePlayerCompact=false;navHistory=[];navIndex=-1;lastNavigationInput=null;activePage="library";
   activeProfile=null;
   await home.loadFile(path.join(path.dirname(playerFile),"profiles.html"));
   return true;
  }finally{profileChanging=false;profileLeaving=false;}
 }
 if(!chooser)throw Error("Open Profiles to make changes");
 const value=readProfiles(),id=data?.id;
 if(action==="enter"){
  if(!value.profiles.some(row=>row.id===id))throw Error("Unknown profile");
  profileChanging=true;
  try{activeProfile=id;await home.loadFile(path.join(path.dirname(playerFile),"library.html"));}
  catch(error){activeProfile=null;throw error;}finally{profileChanging=false;}
  for(const args of profileDeferredExternal.splice(0))enqueueExternal(...args);return true;
 }
 if(action==="default"){
  if(id!==null&&!value.profiles.some(row=>row.id===id))throw Error("Unknown profile");
  value.defaultId=id;
 }else if(action==="create"||action==="rename"){
  const name=profileName(data?.name);
  if(value.profiles.some(row=>row.id!==id&&row.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error("That profile name already exists");
  if(action==="create"){if(value.profiles.length>=24)throw Error("Maximum 24 local profiles");value.profiles.push({id:randomBytes(16).toString("hex"),name,color:profileColors[value.profiles.length%profileColors.length]});}
  else{const row=value.profiles.find(row=>row.id===id);if(!row)throw Error("Unknown profile");row.name=name;if(data?.color!==undefined){if(!/^#[0-9a-f]{6}$/i.test(data.color))throw Error("Invalid profile colour");row.color=data.color;}}
 }else throw Error("Unknown profile action");
 saveProfiles(value);return profileSnapshot();
}
const viewerRemoteFile=()=>path.join(app.getPath("userData"),"viewer-remote-v1.json");
function viewerRemoteMode(){try{return JSON.parse(fs.readFileSync(viewerRemoteFile(),"utf8")).mode==="open"?"open":"private";}catch(_){return "private";}}
const viewerStatePath=()=>path.join(app.getPath("userData"),"viewer-state.json");
const viewerScriptPath=()=>path.join(__dirname,"library-indexer.cjs");
let viewerChild=null,viewerLaunchAt=0,viewerLastDigest="";
function viewerProcessRecord(){
 try{
  const file=viewerStatePath(),st=fs.lstatSync(file);
  if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o077)||st.size>4096)return null;
  const r=JSON.parse(fs.readFileSync(file,"utf8"));
  if(!Number.isSafeInteger(r.pid)||r.pid<2||r.port!==8097||typeof r.started!=="string"||!/^[a-f0-9]{32}$/.test(r.identity||""))return null;
  const proc="/proc/"+r.pid;
  if(fs.statSync(proc).uid!==process.getuid()||fs.realpathSync(proc+"/exe")!==fs.realpathSync(process.execPath))return null;
  const stat=fs.readFileSync(proc+"/stat","utf8").split(")").pop().trim().split(/\s+/);
  if(stat[0]==="Z"||stat[19]!==r.started)return null;
  const args=fs.readFileSync(proc+"/cmdline","utf8").split("\0");
  if(!args.includes(viewerScriptPath())||!args.includes("--dk-kinehall-viewer")||!args.includes(app.getPath("userData")))return null;
  return r;
 }catch(_){return null;}
}
// Optional Wireshark command-line integration. Only aggregate statistics
// for Kinehall's streaming port; never retain payloads or addresses.
const networkDiagPort=8097;
let networkDiagBusy=false;
function networkDiagTool(){
 for(const file of [path.join(app.getAppPath(),"bin","tshark"),"/usr/bin/tshark","/usr/local/bin/tshark"]){
  try{fs.accessSync(file,fs.constants.X_OK);if(fs.statSync(file).isFile())return file;}catch(_){}
 }
 return null;
}
function networkDiagConnections(){
 try{
  let established=0,listen=false;
  for(const name of ["/proc/net/tcp","/proc/net/tcp6"]){
   let content;try{content=fs.readFileSync(name,"utf8");}catch(e){if(name.endsWith("tcp6")&&e.code==="ENOENT")continue;throw e;}
   for(const line of content.trim().split("\n").slice(1)){
    const fields=line.trim().split(/\s+/);
    if(parseInt(fields[1]?.split(":").pop(),16)!==networkDiagPort)continue;
    if(fields[3]==="0A")listen=true;
    if(fields[3]==="01")established++;
   }
  }
  return {established,listen};
 }catch(_){return null;}
}
function networkDiagSample(){
 return {tsharkAvailable:!!networkDiagTool(),viewerRunning:viewerStatus().running,port:networkDiagPort,connections:networkDiagConnections()};
}
function networkDiagAggregate(lines){
 const out={packets:0,bytes:0,retransmissions:0,duplicateAcks:0,zeroWindows:0};
 for(const line of lines.split("\n")){
  const [length,retry,fast,dup,zero]=line.replace(/\r$/,"").split("\t");
  if(!/^\d+$/.test(length||""))continue;
  const size=Number(length);if(!Number.isSafeInteger(size)||size<1||size>1048576)continue;
  out.packets++;out.bytes+=size;
  if(retry==="1"||fast==="1")out.retransmissions++;
  if(dup==="1")out.duplicateAcks++;
  if(zero==="1")out.zeroWindows++;
 }
 return out;
}
async function networkDiagCapture(){
 const before=networkDiagSample(),tool=networkDiagTool();
 if(!tool)return {...before,status:"missing"};
 if(networkDiagBusy)return {...before,status:"busy"};
 networkDiagBusy=true;
 try{
  const seconds=5;
  const result=await new Promise(resolve=>{
   const args=["-n","-l","-i","any","-f","tcp port "+networkDiagPort,"-a","duration:"+seconds,"-T","fields","-E","separator=/t","-E","occurrence=f","-e","frame.len","-e","tcp.analysis.retransmission","-e","tcp.analysis.fast_retransmission","-e","tcp.analysis.duplicate_ack","-e","tcp.analysis.zero_window"];
   let output="",error="",finished=false,limited=false,timer;
   const child=require("node:child_process").spawn(tool,args,{stdio:["ignore","pipe","pipe"],env:{...process.env,LC_ALL:"C"}});
   const done=value=>{if(finished)return;finished=true;clearTimeout(timer);resolve(value);};
   child.stdout.on("data",chunk=>{if(output.length+chunk.length>8*1024*1024){limited=true;child.kill("SIGKILL");return;}output+=chunk.toString("utf8");});
   child.stderr.on("data",chunk=>{if(error.length<8192)error+=chunk.toString("utf8").slice(0,8192-error.length);});
   child.once("error",()=>done({status:"unavailable"}));
   child.once("close",code=>{if(limited)return done({status:"limited"});if(code!==0)return done({status:/permission|not permitted|dumpcap/i.test(error)?"permission":"failed"});done({status:"complete",seconds,...networkDiagAggregate(output)});});
   timer=setTimeout(()=>{child.kill("SIGKILL");done({status:"timeout"});},12000);
  });
  return {...networkDiagSample(),...result};
 }finally{networkDiagBusy=false;}
}
function viewerAddresses(){
 return Object.values(require("node:os").networkInterfaces()).flat().filter(x=>x?.family==="IPv4"&&!x.internal&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(x.address)).map(x=>"http://"+x.address+":8097");
}
function viewerStatus(){
 const record=viewerProcessRecord(),running=!!record&&Date.now()-Number(record.heartbeat)<7000;
 const urls=running?viewerAddresses():[];
 return {running,starting:!running&&!!viewerChild&&Date.now()-viewerLaunchAt<10000,urls,url:running?(urls[0]||"http://127.0.0.1:8097"):null,remoteMode:viewerRemoteMode(),port:8097,externalVerified:false};
}
function viewerStart(){
 if(jfClosing||!jfEnabled()||viewerProcessRecord()||viewerChild)return;
 viewerLaunchAt=Date.now();
 const child=require("node:child_process").spawn(process.execPath,[viewerScriptPath(),"--dk-kinehall-viewer",app.getPath("userData"),app.getAppPath()],{detached:true,stdio:"ignore",env:{...process.env,ELECTRON_RUN_AS_NODE:"1"}});
 viewerChild=child;const release=()=>{if(viewerChild===child)viewerChild=null;};child.once("error",release);child.once("exit",release);child.unref();
}
function viewerStop(){
 const r=viewerProcessRecord();if(r)try{process.kill(r.pid,"SIGTERM");}catch(_){}
 if(viewerChild)try{viewerChild.kill("SIGTERM");}catch(_){}
}
async function viewerPreview(action){
 if(!["status","open"].includes(action))throw Error("Invalid viewer action");
 const status=viewerStatus();
 if(action==="open"&&status.url)await shell.openExternal(status.url+"/");
 return status;
}
async function viewerPublish(rows){
 if(!Array.isArray(rows))return false;
 const roots=getLibrarySources(),result=[];let visited=0;
 for(const row of rows){if(++visited%1024===0)await new Promise(resolve=>setImmediate(resolve));
  if(!row||typeof row.nativePath!=="string"||!path.isAbsolute(row.nativePath)||row.id!==native.fileIdentity(row.nativePath)||!["movie","tv"].includes(row.kind)||!roots.some(root=>inSource(root.path,row.nativePath)))continue;
  const clip=(v,n)=>typeof v==="string"?v.slice(0,n):"";
  const genres=[...new Set([
    ...(Array.isArray(row.genres)?row.genres:[]),
    ...(Array.isArray(row.movieDetails?.genres)?row.movieDetails.genres:[]),
    ...(Array.isArray(row.episodeDetails?.genres)?row.episodeDetails.genres:[])
   ].filter(x=>typeof x==="string").map(x=>clip(x,60)))].slice(0,12);
  result.push({id:row.id,nativePath:row.nativePath,kind:row.kind,title:clip(row.title,360)||path.basename(row.nativePath),series:clip(row.series,180),episodeTitle:clip(row.episodeTitle,180),year:Number(row.year)||null,season:Number(row.season)||0,episode:Number(row.episode)||0,genres,description:clip(row.description,1800),keywords:Array.isArray(row.keywords)?row.keywords.filter(x=>typeof x==="string").slice(0,20).map(x=>clip(x,80)):[]});
 }
 const file=path.join(app.getPath("userData"),"viewer-catalog.json");
 // Fixed worker program: serialize, hash and atomically write off Electron's main thread.
 const workerCode=()=>{const {parentPort,workerData}=require("node:worker_threads"),fs=require("node:fs"),crypto=require("node:crypto");const {rows,file,prior}=workerData;try{const body=JSON.stringify(rows);if(Buffer.byteLength(body)>64*1024*1024)throw Error("Viewer catalog too large");const digest=crypto.createHash("sha256").update(body).digest("hex");if(digest!==prior||!fs.existsSync(file)){const tmp=file+"."+crypto.randomBytes(8).toString("hex");try{fs.writeFileSync(tmp,body,{mode:0o600,flag:"wx"});fs.renameSync(tmp,file);}finally{try{fs.unlinkSync(tmp);}catch(_){}}}parentPort.postMessage({digest});}catch(e){parentPort.postMessage({error:String(e.message||e)});}};
 const digest=await new Promise((resolve,reject)=>{const {Worker}=require("node:worker_threads");const worker=new Worker("("+workerCode.toString()+")()",{eval:true,workerData:{rows:result,file,prior:viewerLastDigest}});worker.once("message",m=>m.error?reject(Error(m.error)):resolve(m.digest));worker.once("error",reject);worker.once("exit",code=>{if(code)reject(Error("Viewer catalog worker exited: "+code));});});viewerLastDigest=digest;return true;
}
function jfDirectory(dir){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const st=fs.lstatSync(dir);
  if(!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o077))throw Error("Unsafe private Jellyfin directory");
  return dir;
}
function jfFreePort(){
  return new Promise((resolve,reject)=>{
    const server=require("node:net").createServer();
    server.once("error",reject);
    server.listen(0,"127.0.0.1",()=>{const port=server.address().port;server.close(error=>error?reject(error):resolve(port));});
  });
}
// A detached server is adopted only after Linux process identity, owner,
 // executable, private data directory and start time all agree.
function jfProcess(pid,base,executable){
 try{
  if(!Number.isSafeInteger(pid)||pid<2)return null;
  const proc="/proc/"+pid;
  if(fs.statSync(proc).uid!==process.getuid()||fs.realpathSync(proc+"/exe")!==fs.realpathSync(executable))return null;
  const stat=fs.readFileSync(proc+"/stat","utf8"),parts=stat.slice(stat.lastIndexOf(")")+2).split(" ");
  if(parts[0]==="Z"||!/^\d+$/.test(parts[19]))return null;
  const args=fs.readFileSync(proc+"/cmdline","utf8").split("\0");
  const arg=name=>args[args.indexOf(name)+1];
  if(!args.includes("--datadir")||arg("--datadir")!==path.join(base,"data")||!args.includes("--configdir")||arg("--configdir")!==path.join(base,"config"))return null;
  return parts[19];
 }catch(_){return null;}
}
function jfAlive(state){
 return !!state&&jfProcess(state.pid,state.base,state.executable)===state.started;
}
function jfRelease(state){
 if(jfAlive(state))return;
 try{
  const record=JSON.parse(fs.readFileSync(state.lock,"utf8"));
  if(record.pid===state.pid&&record.started===state.started)fs.unlinkSync(state.lock);
 }catch(_){}
 if(jfState===state){jfState=null;jfConfig=null;jellyfinCatalog=null;}
 if(!jfStarting)jfStopping=false;
}
function jfReadExisting(base,executable,lock){
 if(!fs.existsSync(lock)){
  if(fs.readdirSync("/proc").some(n=>/^\d+$/.test(n)&&jfProcess(Number(n),base,executable)))throw Error("Private server identity unavailable");
  return null;
 }
 const st=fs.lstatSync(lock);
 if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o077)||st.size>4096)throw Error("Unsafe server state");
 let record=null;
 try{record=JSON.parse(fs.readFileSync(lock,"utf8"));}catch(_){}
 if(record&&Number.isInteger(record.port)&&record.port>=1024&&record.port<=65535&&typeof record.started==="string"){
  const state={pid:record.pid,started:record.started,port:record.port,base,executable,lock,token:null};
  if(jfAlive(state))return state;
 }
 // An old empty lock or a crash is recoverable only when no matching
 // private server exists. Never start a second process on the same data.
 if(fs.readdirSync("/proc").some(n=>/^\d+$/.test(n)&&jfProcess(Number(n),base,executable)))throw Error("Private server identity unavailable");
 fs.unlinkSync(lock);return null;
}
function jfMonitor(state){
 const timer=setInterval(()=>{if(!jfAlive(state)){clearInterval(timer);jfRelease(state);}},1000);
 timer.unref();
}
function jfOwnListener(state){
  if(!jfAlive(state))return false;
  const fd="/proc/"+state.pid+"/fd",sockets=new Set();
  try{
    for(const name of fs.readdirSync(fd)){
      try{const m=/^socket:\[(\d+)\]$/.exec(fs.readlinkSync(path.join(fd,name)));if(m)sockets.add(m[1]);}catch(_){}
    }
    let ready=false;
    for(const table of ["/proc/net/tcp","/proc/net/tcp6"]){
      if(!fs.existsSync(table))continue;
      for(const line of fs.readFileSync(table,"utf8").trim().split("\n").slice(1)){
        const cols=line.trim().split(/\s+/),[addr,port]=cols[1].split(":");
        if(cols[3]!=="0A"||!sockets.has(cols[9]))continue;
        if(table.endsWith("tcp6")||addr!=="0100007F")throw Error("Non-loopback Jellyfin listener");
        if(parseInt(port,16)===state.port)ready=true;
      }
    }
    return ready;
  }catch(error){if(error.message==="Non-loopback Jellyfin listener")throw error;return false;}
}
async function jfAdmin(state,method,route,body,query={},timeout=10000){
  if(jfState!==state||!jfOwnListener(state))throw Error("Private Jellyfin not ready");
  const u=new URL("http://127.0.0.1:"+state.port+route);
  for(const [k,v] of Object.entries(query))u.searchParams.set(k,String(v));
  const headers={Authorization:'MediaBrowser Client="DK Kinehall", Device="Local", DeviceId="'+state.device+'", Version="'+VERSION+'"'+(state.token?', Token="'+state.token+'"':"")};
  if(body!==undefined)headers["Content-Type"]="application/json";
  const response=await fetch(u,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(timeout)});
  if(!response.ok){await response.body?.cancel();throw Error("Jellyfin request failed");}
  if(response.status===204)return null;
  const reader=response.body?.getReader();if(!reader)return null;
  let size=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2*1024*1024){await reader.cancel();throw Error("Jellyfin response too large");}chunks.push(Buffer.from(value));}
  return size?JSON.parse(Buffer.concat(chunks).toString("utf8")):null;
}
function jfStop(closing=true){
  if(closing!==false)jfClosing=true;
  jfStopping=true;jfConfig=null;jellyfinCatalog=null;
  const state=jfState;
  if(jfAlive(state)){try{process.kill(state.pid,"SIGTERM");}catch(_){}}
  else if(state)jfRelease(state);
  if(!jfState&&!jfStarting&&!jfClosing)jfStopping=false;
}
function jfSetPower(enabled){
  if(typeof enabled!=="boolean"||jfClosing||jfStopping)throw Error("Server control unavailable");
  jfWrite(jfPowerFile(),JSON.stringify({enabled}));
  if(enabled){viewerStart();void jfStart();}else{viewerStop();if(!jellyfinConfig())jfStop(false);}
  return true;
}
async function jfReconcile(state,refresh=false){
  if(jfState!==state||!state.token)return;
  const wanted=new Map(getLibrarySources().map(root=>["DK-"+root.kind+"-"+root.id,root]));
  const folders=await jfAdmin(state,"GET","/Library/VirtualFolders");
  if(!Array.isArray(folders))throw Error("Private Jellyfin folder query failed");
  if(folders.some(folder=>!/^DK-(movie|tv)-[a-f0-9]{32}$/.test(folder?.Name||"")))throw Error("Unexpected private library");
  let changed=false;
  for(const folder of folders){
    const root=wanted.get(folder.Name),locations=folder.Locations||[];
    if(!root||locations.length!==1||locations[0]!==root.path){
      await jfAdmin(state,"DELETE","/Library/VirtualFolders",undefined,{name:folder.Name,refreshLibrary:false});
      changed=true;
    }else wanted.delete(folder.Name);
  }
  for(const [name,root] of wanted){
    try{if(!fs.statSync(root.path).isDirectory())continue;}catch(_){continue;}
    await jfAdmin(state,"POST","/Library/VirtualFolders",{LibraryOptions:{PathInfos:[{Path:root.path}],EnableRealtimeMonitor:false,SaveLocalMetadata:false,MetadataSavers:[],EnableChapterImageExtraction:false,ExtractChapterImagesDuringLibraryScan:false,EnableTrickplayImageExtraction:false,ExtractTrickplayImagesDuringLibraryScan:false}},{name,collectionType:root.kind==="movie"?"movies":"tvshows",refreshLibrary:false});
    changed=true;
  }
  if(changed||refresh){jellyfinCatalog=null;await jfAdmin(state,"POST","/Library/Refresh");}
}
function jfSync(refresh=false){
  const state=jfState;
  if(!jfConfig||!state)return;
  jfQueue=jfQueue.catch(()=>{}).then(()=>jfReconcile(state,refresh)).catch(()=>console.warn("Private Jellyfin sync unavailable; Kinehall library retained."));
}
async function jfStart(){
  if(jfStarting||jfStopping||jfClosing||jfState||!jfEnabled()||jellyfinConfig()||process.platform!=="linux")return;
  const executable=path.join(app.getPath("home"),".local","share","dk-kinehall","jellyfin","runtime","jellyfin");
  try{fs.accessSync(executable,fs.constants.X_OK);}catch(_){return;}
  jfStarting=true;let state=null,unlock=null;
  try{
    const base=jfDirectory(path.join(app.getPath("userData"),"jellyfin-private"));
    const lock=path.join(base,"running.lock");
    const existing=jfReadExisting(base,executable,lock);
    if(!existing){fs.closeSync(fs.openSync(lock,"wx",0o600));unlock=()=>{try{fs.unlinkSync(lock);}catch(_){}};}
    const dirs=Object.fromEntries(["data","config","cache","logs"].map(n=>[n,jfDirectory(path.join(base,n))]));
    const secret=path.join(base,"credentials.json");
    let saved;
    if(fs.existsSync(secret)){
      const st=fs.lstatSync(secret);if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o077)||st.size>4096)throw Error("Unsafe credentials");
      saved=JSON.parse(fs.readFileSync(secret,"utf8"));
    }else{saved={password:randomBytes(32).toString("hex"),device:randomBytes(16).toString("hex")};jfWrite(secret,JSON.stringify(saved));}
    if(!/^[a-f0-9]{64}$/.test(saved.password)||!/^[a-f0-9]{32}$/.test(saved.device))throw Error("Invalid credentials");
    const port=existing?.port||await jfFreePort();
    if(jfStopping&&!existing){if(unlock)unlock();return;}
    if(existing){state={...existing,device:saved.device,adopted:true};jfState=state;jfMonitor(state);}
    else {
    jfWrite(path.join(dirs.config,"network.xml"),'<?xml version="1.0" encoding="utf-8"?><NetworkConfiguration><InternalHttpPort>'+port+'</InternalHttpPort><PublicHttpPort>'+port+'</PublicHttpPort><EnableHttps>false</EnableHttps><RequireHttps>false</RequireHttps><EnableIPv4>true</EnableIPv4><EnableIPv6>false</EnableIPv6><EnableRemoteAccess>false</EnableRemoteAccess><AutoDiscovery>false</AutoDiscovery><EnableUPnP>false</EnableUPnP><LocalNetworkAddresses><string>127.0.0.1</string></LocalNetworkAddresses><LocalNetworkSubnets><string>127.0.0.0/8</string></LocalNetworkSubnets></NetworkConfiguration>');
    const args=["--nowebclient","--nonetchange","--datadir",dirs.data,"--configdir",dirs.config,"--cachedir",dirs.cache,"--logdir",dirs.logs];
    const ffmpeg=path.join(app.getAppPath(),"bin","ffmpeg");
    if(fs.existsSync(ffmpeg))args.push("--ffmpeg",ffmpeg);
    const child=require("node:child_process").spawn(executable,args,{cwd:path.dirname(executable),detached:true,stdio:"ignore",env:{...process.env,ASPNETCORE_URLS:"http://127.0.0.1:"+port}});
    child.on("error",()=>{});
    // Wait for exec to become visible before recording the PID. This also
    // detects immediate spawn failure; the child is not yet unreferenced.
    let started=null;
    for(let n=0;n<50&&!started;n++){started=jfProcess(child.pid,base,executable);if(!started)await new Promise(resolve=>setTimeout(resolve,20));}
    if(!started){try{child.kill("SIGTERM");}catch(_){}throw Error("Private server did not start");}
    state={pid:child.pid,started,base,executable,lock,port,device:saved.device,token:null};jfState=state;
    try{jfWrite(lock,JSON.stringify({pid:state.pid,started,port}));}catch(error){try{child.kill("SIGTERM");}catch(_){}throw error;}
    child.once("exit",()=>jfRelease(state));child.unref();jfMonitor(state);
    }
    if(jfStopping){jfStop(false);return;}
    let info=null;
    const deadline=Date.now()+90000;
    while(Date.now()<deadline&&!jfStopping&&jfState===state){
      if(jfOwnListener(state)){try{info=await jfAdmin(state,"GET","/System/Info/Public");if(info?.Version)break;}catch(_){}}
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    if(!info||!String(info.Version).startsWith("10.11.11")||jfStopping)throw Error("Private Jellyfin startup failed");
    if(info.StartupWizardCompleted===false){
      await jfAdmin(state,"POST","/Startup/Configuration",{ServerName:"DK Kinehall Private Metadata",UICulture:"en-US",MetadataCountryCode:"US",PreferredMetadataLanguage:"en"});
      await jfAdmin(state,"GET","/Startup/User");
      await jfAdmin(state,"POST","/Startup/User",{Name:"DKKinehall",Password:saved.password});
      await jfAdmin(state,"POST","/Startup/RemoteAccess",{EnableRemoteAccess:false,EnableAutomaticPortMapping:false});
      await jfAdmin(state,"POST","/Startup/Complete");
    }
    const auth=await jfAdmin(state,"POST","/Users/AuthenticateByName",{Username:"DKKinehall",Pw:saved.password});
    if(!/^[A-Za-z0-9_-]{16,256}$/.test(auth?.AccessToken||"")||!jellyfinId(auth?.User?.Id))throw Error("Private Jellyfin authentication failed");
    state.token=auth.AccessToken;
    await jfReconcile(state,false);
    if(jfStopping||jfState!==state)return;
    jfConfig={port,token:state.token,userId:auth.User.Id,managed:true};jellyfinCatalog=null;
  }catch(_){
    if(state&&jfState===state){if(jfAlive(state)&&!state.adopted){try{process.kill(state.pid,"SIGTERM");}catch(_){}}jfConfig=null;if(!jfAlive(state))jfRelease(state);}
    else if(!state&&unlock)unlock();
    console.warn("Private Jellyfin unavailable; using existing metadata providers.");
  }finally{jfStarting=false;if(!jfState&&!jfClosing)jfStopping=false;}
}

let jellyfinCatalog=null;
function jellyfinConfig(){
  try{
    const file=path.join(app.getPath("home"),".config","dk-kinehall","jellyfin.json");
    const stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.size>4096||(stat.mode&0o077)!==0||
       (typeof process.getuid==="function"&&stat.uid!==process.getuid()))return null;
    const cfg=JSON.parse(fs.readFileSync(file,"utf8"));
    if(!Number.isInteger(cfg.port)||cfg.port<1024||cfg.port>65535||
       typeof cfg.token!=="string"||!/^[A-Za-z0-9_-]{16,256}$/.test(cfg.token))return null;
    return {port:cfg.port,token:cfg.token,userId:/^[a-f0-9-]{32,36}$/i.test(cfg.userId||"")?cfg.userId:null};
  }catch(_){return null;}
}
function jellyfinId(value){return typeof value==="string"&&/^[a-f0-9]{32}$|^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);}
async function jellyfinGet(cfg,route,query={},image=false,timeout=8000){
  if(cfg.managed&&(!jfState||cfg.port!==jfState.port||!jfOwnListener(jfState)))return null;
  const address=new URL("http://127.0.0.1:"+cfg.port+route);
  for(const [key,value] of Object.entries(query))address.searchParams.set(key,String(value));
  const res=await fetch(address,{headers:{Authorization:'MediaBrowser Client="DK Kinehall", Device="Local", DeviceId="dk-kinehall-local", Version="'+VERSION+'", Token="'+cfg.token+'"'},redirect:"error",signal:AbortSignal.timeout(timeout)});
  if(!res.ok){await res.body?.cancel();return null;}
  const mime=(res.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(image?!/^image\/(jpeg|png|webp)$/.test(mime):!/^application\/(?:json|[^;]+\+json)$/.test(mime)){await res.body?.cancel();return null;}
  const limit=image?3*1024*1024:5*1024*1024;
  if(Number(res.headers.get("content-length"))>limit){await res.body?.cancel();return null;}
  const reader=res.body?.getReader();if(!reader)return null;
  let size=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();return null;}chunks.push(Buffer.from(value));}
  const bytes=Buffer.concat(chunks);
  return image?{ok:true,status:200,mime,bytes:new Uint8Array(bytes)}:JSON.parse(bytes.toString("utf8"));
}
async function jellyfinIndex(cfg,force=false){
  const now=Date.now();
  const key=cfg.port+":"+cfg.token+":"+cfg.userId;
  if(jellyfinCatalog?.key===key&&(jellyfinCatalog.pending||now-jellyfinCatalog.at<(force?60000:120000)))return jellyfinCatalog.work;
  const entry={key,at:now,pending:true,work:null};
  entry.work=(async()=>{
    const result=new Map();
    for(let start=0;start<50000;start+=200){
      const page=await jellyfinGet(cfg,"/Items",{Recursive:true,IncludeItemTypes:"Movie,Episode",Fields:"Path,ProviderIds,Overview,Genres,People,OriginalTitle,Studios,ProductionLocations",EnableUserData:false,EnableImages:true,StartIndex:start,Limit:200,...(cfg.userId?{UserId:cfg.userId}:{})});
      if(!Array.isArray(page?.Items))throw Error("Jellyfin catalog unavailable");
      for(const item of page.Items){
        if(!jellyfinId(item?.Id)||typeof item.Path!=="string"||!path.isAbsolute(item.Path)||!["Movie","Episode"].includes(item.Type))continue;
        const name=path.normalize(item.Path);
        if(result.has(name))result.set(name,null);else result.set(name,item);
      }
      if(page.Items.length<200||Number.isFinite(page.TotalRecordCount)&&start+page.Items.length>=page.TotalRecordCount)break;
    }
    return result;
  })().catch(()=>new Map()).finally(()=>{entry.pending=false;entry.at=Date.now();});
  jellyfinCatalog=entry;return entry.work;
}
const jfMatches=new Map();
const jfJSON=value=>({ok:true,status:200,text:JSON.stringify(value)});
function jfProviderIds(value){
  return Object.fromEntries(Object.entries(value||{}).filter(([key,val])=>/^[A-Za-z0-9_-]{1,40}$/.test(key)&&typeof val==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(val)).slice(0,24));
}
async function jfStatus(){
 const viewer=viewerStatus(),enabled=jfEnabled(),base={enabled,controllable:!jfStopping,viewer,runningProcess:viewer.running||viewer.starting||!!jfAlive(jfState)};
 if(!enabled)return jfJSON({...base,state:jfStopping?"stopping":"off",metadataState:"off"});
 let metadataState=jellyfinConfig()?"external":jfStarting?"starting":jfConfig&&jfState?"ready":"unavailable",progress=null,completed=null;
 if(metadataState==="ready")try{
  const tasks=await jfAdmin(jfState,"GET","/ScheduledTasks",undefined,{},3000);
  const task=Array.isArray(tasks)?tasks.find(x=>x.Key==="RefreshLibrary"):null;
  if(task?.State==="Running"||task?.State==="Cancelling"){metadataState="scanning";progress=typeof task.CurrentProgressPercentage==="number"?Math.max(0,Math.min(100,task.CurrentProgressPercentage)):null;}
  completed=task?.LastExecutionResult?.EndTimeUtc||null;
 }catch(_){metadataState="unavailable";}
 const state=viewer.running?(metadataState==="scanning"?"scanning":"ready"):viewer.starting?"starting":"unavailable";
 return jfJSON({...base,state,metadataState,progress,completed});
}
// Diagnostics contain allowlisted aggregate facts only: no credentials,
 // private paths, raw logs, user names, device names or IP addresses.
function diagnosticTotals(checks){
 const totals={passed:0,attention:0,problem:0,notTested:0,information:0};
 for(const check of checks)if(Object.hasOwn(totals,check.status))totals[check.status]++;
 return totals;
}
async function jfDiagnostics(){
 const generatedAt=new Date().toISOString(),checks=[],facts={version:VERSION};
 const add=(id,status,value=null)=>checks.push({id,status,value});
 const state=jfState,external=!!jellyfinConfig(),enabled=jfEnabled(),alive=!!jfAlive(state);
 facts.enabled=enabled;facts.external=external;facts.runningProcess=alive;facts.port=alive?state.port:null;
 facts.folderCount=getLibrarySources().length;
 const executable=path.join(app.getPath("home"),".local","share","dk-kinehall","jellyfin","runtime","jellyfin");
 function executableExists(file){try{fs.accessSync(file,fs.constants.X_OK);return fs.statSync(file).isFile();}catch(_){return false;}}
 facts.runtimeExecutable=executableExists(executable);
 add("runtime",external?"information":facts.runtimeExecutable?"passed":"problem",facts.runtimeExecutable);
 add("powerPreference","information",enabled);
 add("managedProcess",external?"notTested":alive?"passed":enabled?"attention":"information",alive);
 let listener=false,unsafe=false;
 if(alive){try{listener=jfOwnListener(state);}catch(_){unsafe=true;}}
 add("listener",unsafe?"problem":listener?"passed":alive?"attention":"notTested",listener);
 let memory=null,threads=null;
 if(alive)try{
  const status=fs.readFileSync("/proc/"+state.pid+"/status","utf8");
  const rss=/^VmRSS:\s+(\d+)\s+kB$/m.exec(status),thread=/^Threads:\s+(\d+)$/m.exec(status);
  if(rss)memory=Number(rss[1])*1024;if(thread)threads=Number(thread[1]);
 }catch(_){}
 add("residentMemory",memory===null?"notTested":"information",memory);
 add("threads",threads===null?"notTested":"information",threads);
 try{const st=fs.statfsSync(app.getPath("userData"));const free=Number(st.bavail)*Number(st.bsize);add("diskSpace",free<1024**3?"problem":free<5*1024**3?"attention":"passed",free);}catch(_){add("diskSpace","notTested");}
 const ffmpeg=executableExists(path.join(app.getAppPath(),"bin","ffmpeg")),ffprobe=executableExists(path.join(app.getAppPath(),"bin","ffprobe"));
 add("codecTools",ffmpeg&&ffprobe?"passed":"attention",Number(ffmpeg)+Number(ffprobe));
 add("assignedFolders",facts.folderCount?"information":"attention",facts.folderCount);
 add("nativeScanWorker",nativeScanWorkerState==="failed"?"attention":nativeScanWorkerState==="not-started"?"notTested":"information",nativeScanWorkerState);
 let available=0;
 for(const root of getLibrarySources()){try{if(fs.statSync(root.path).isDirectory())available++;}catch(_){}}
 add("availableFolders",facts.folderCount===0?"notTested":available===facts.folderCount?"passed":"attention",available);
 let logCount=null,logBytes=null;
 try{
  const dir=path.join(app.getPath("userData"),"jellyfin-private","logs");const names=fs.readdirSync(dir).slice(0,500);
  logCount=0;logBytes=0;
  for(const name of names){const st=fs.lstatSync(path.join(dir,name));if(st.isFile()){logCount++;logBytes+=st.size;}}
 }catch(_){}
 add("logCount",logCount===null?"notTested":"information",logCount);add("logBytes",logBytes===null?"notTested":"information",logBytes);
 let status;
 try{status=JSON.parse((await jfStatus()).text);}catch(_){status={state:"unknown"};}
 facts.state=status.state;facts.progress=status.progress??null;facts.completed=status.completed??null;facts.viewerRunning=status.viewer?.running===true;
 add("homeViewer",facts.viewerRunning?"passed":enabled?"problem":"information",facts.viewerRunning);
 if(listener&&state?.token&&!external){
  const t=Date.now();let healthy=false;
  try{const info=await jfAdmin(state,"GET","/System/Info",undefined,{},5000);healthy=typeof info?.Version==="string";if(healthy)facts.serverVersion=info.Version.slice(0,40);}catch(_){}
  add("authenticatedHealth",healthy?"passed":"problem",healthy?Date.now()-t:null);
  if(healthy){
   try{const tasks=await jfAdmin(state,"GET","/ScheduledTasks",undefined,{},5000);
    const scan=Array.isArray(tasks)?tasks.find(x=>x.Key==="RefreshLibrary"):null;
    const scanState=scan?.State,final=scan?.LastExecutionResult?.Status;
    add("scanTask",!scan?"notTested":final==="Failed"?"problem":"information",["Idle","Running","Cancelling"].includes(scanState)?scanState:null);
    const result=scan?.LastExecutionResult?.EndTimeUtc;
    if(typeof result==="string"&&Number.isFinite(Date.parse(result)))facts.completed=result.slice(0,40);
    if(Number.isFinite(scan?.CurrentProgressPercentage))facts.progress=Math.max(0,Math.min(100,scan.CurrentProgressPercentage));
   }catch(_){add("scanTask","notTested");}
   try{const count=await jfAdmin(state,"GET","/Items/Counts",undefined,{},5000);
    const values={};for(const k of ["MovieCount","SeriesCount","EpisodeCount","BoxSetCount"])if(Number.isSafeInteger(count?.[k])&&count[k]>=0)values[k]=count[k];
    add("catalogCounts",Object.keys(values).length?"information":"notTested",Object.keys(values).length?values:null);
   }catch(_){add("catalogCounts","notTested");}
   try{const sessions=await jfAdmin(state,"GET","/Sessions",undefined,{},5000);add("sessions",Array.isArray(sessions)?"information":"notTested",Array.isArray(sessions)?sessions.length:null);}
   catch(_){add("sessions","notTested");}
  }else{for(const id of ["scanTask","catalogCounts","sessions"])add(id,"notTested");}
 }else{for(const id of ["authenticatedHealth","scanTask","catalogCounts","sessions"])add(id,"notTested");}
 for(const id of ["databaseIntegrity","codecPlayback","transcoding","remoteReachability"])add(id,"notTested");
 return jfJSON({schema:1,generatedAt,facts,checks,totals:diagnosticTotals(checks)});
}
async function jfMatch(url,kind){
  const fail={ok:false,status:404};
  const state=jfState,cfg=jfConfig;
  if(kind!=="json"||jellyfinConfig()||!state||!cfg)return fail;
  const id=url.searchParams.get("id"),file=url.searchParams.get("path"),type=url.searchParams.get("type");
  if(!id||!file||file.length>4096||!path.isAbsolute(file)||!["Movie","Series"].includes(type))return fail;
  const grant=await checkPlayableSource(id,file);
  if(!getLibrarySources().some(root=>inSource(root.path,grant.target)))return fail;
  const catalog=await jellyfinIndex(cfg,true);
  const item=catalog.get(path.normalize(grant.target))||catalog.get(path.normalize(file));
  const target=type==="Movie"&&item?.Type==="Movie"?item.Id:type==="Series"&&item?.Type==="Episode"?item.SeriesId:null;
  if(!jellyfinId(target))return fail;
  const now=Date.now();
  for(const [k,v] of jfMatches)if(v.expires<now)jfMatches.delete(k);
  if(url.pathname==="/search"){
    const name=(url.searchParams.get("name")||"").trim(),year=Number(url.searchParams.get("year"))||null;
    if(!name||name.length>160||year&&(year<1800||year>2100||!Number.isInteger(year)))return fail;
    const results=await jfAdmin(state,"POST","/Items/RemoteSearch/"+type,{SearchInfo:{Name:name,...(year?{Year:year}:{})},ItemId:target,IncludeDisabledProviders:false},{},40000);
    if(!Array.isArray(results))return fail;
    const choices=[];
    for(const result of results.slice(0,25)){
      const ids=jfProviderIds(result?.ProviderIds);
      if(!result?.Name||!Object.keys(ids).length)continue;
      const ticket=randomBytes(24).toString("hex");
      jfMatches.set(ticket,{state,target,id,file,type,result,expires:now+300000});
      choices.push({ticket,name:String(result.Name).slice(0,180),year:Number(result.ProductionYear)||null,providerIds:ids});
    }
    while(jfMatches.size>200)jfMatches.delete(jfMatches.keys().next().value);
    return jfJSON({choices});
  }
  if(url.pathname==="/apply"){
    const ticket=url.searchParams.get("ticket"),match=jfMatches.get(ticket);
    if(!match||match.state!==state||match.target!==target||match.id!==id||match.file!==file||match.type!==type)return fail;
    jfMatches.delete(ticket);
    await jfAdmin(state,"POST","/Items/RemoteSearch/Apply/"+target,match.result,{replaceAllImages:true},120000);
    jellyfinCatalog=null;
    return jfJSON({applied:true,providerIds:jfProviderIds(match.result.ProviderIds)});
  }
  return fail;
}

// A provider gallery can return arbitrary URLs. Only approved HTTPS image
// hosts are accepted; URLs and the server token stay in the main process.
const jfImageTickets=new Map();
function jfImageURL(raw){
  if(typeof raw!=="string"||raw.length>2048)return null;
  try{
    const u=new URL(raw);
    if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||
       !["image.tmdb.org","static.tvmaze.com","images.tvmaze.com","artworks.thetvdb.com","assets.fanart.tv"].includes(u.hostname))return null;
    return u;
  }catch(_){return null;}
}
function jfGallerySize(raw,size){
  const u=jfImageURL(raw);
  if(u?.hostname==="image.tmdb.org"&&/^\/t\/p\/(?:original|w\d+)\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname))
    u.pathname=u.pathname.replace(/^\/t\/p\/(?:original|w\d+)\//,"/t/p/"+size+"/");
  return u;
}
async function jfGalleryImage(url){
  const missing={ok:false,status:404};
  let target=url;
  if(!target)return missing;
  try{
    for(let hop=0;hop<3;hop++){
      const r=await fetch(target,{credentials:"omit",redirect:"manual",signal:AbortSignal.timeout(12000)});
      if([301,302,303,307,308].includes(r.status)){
        const location=r.headers.get("location");await r.body?.cancel();
        if(!location)return missing;
        target=jfImageURL(new URL(location,target).href);if(!target)return missing;continue;
      }
      const mime=(r.headers.get("content-type")||"").split(";")[0].trim().toLowerCase(),limit=3*1024*1024;
      if(!r.ok||!/^image\/(jpeg|png|webp)$/.test(mime)||Number(r.headers.get("content-length"))>limit){await r.body?.cancel();return missing;}
      const reader=r.body?.getReader();if(!reader)return missing;
      const chunks=[];let size=0;
      for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();return missing;}chunks.push(Buffer.from(value));}
      if(!size)return missing;
      return {ok:true,status:200,mime,bytes:new Uint8Array(Buffer.concat(chunks))};
    }
  }catch(_){}
  return missing;
}
async function jfGallery(cfg,target,url,kind){
  const missing={ok:false,status:404},now=Date.now();
  const binding=cfg.port+":"+cfg.token+":"+cfg.userId+":"+target;
  for(const [ticket,value] of jfImageTickets)if(value.expires<now)jfImageTickets.delete(ticket);
  if(url.pathname==="/gallery"&&kind==="json"){
    const type=url.searchParams.get("image")||"Primary";
    const start=Number(url.searchParams.get("start")||0);
    if(!["Primary","Backdrop","Thumb"].includes(type)||!Number.isSafeInteger(start)||start<0||start>1000)return missing;
    const data=await jellyfinGet(cfg,"/Items/"+target+"/RemoteImages",{type,startIndex:start,limit:12,includeAllLanguages:true},false,30000);
    if(!Array.isArray(data?.Images))return missing;
    const choices=[];
    for(const image of data.Images.slice(0,12)){
      const original=jfImageURL(image.Url),thumbnail=jfImageURL(image.ThumbnailUrl);
      if(!original||image.Type!==type)continue;
      const ticket=randomBytes(24).toString("hex");
      jfImageTickets.set(ticket,{binding,type,url:original.href,thumb:thumbnail?.href||null,expires:now+600000});
      choices.push({ticket,width:Number(image.Width)||null,height:Number(image.Height)||null,language:typeof image.Language==="string"?image.Language.slice(0,20):null});
    }
    while(jfImageTickets.size>240)jfImageTickets.delete(jfImageTickets.keys().next().value);
    return jfJSON({choices,start,next:start+data.Images.length,hasNext:data.Images.length>0&&start+data.Images.length<Number(data.TotalRecordCount)&&start+data.Images.length<=1000});
  }
  if(url.pathname==="/gallery-image"&&kind==="image"){
    const ticket=jfImageTickets.get(url.searchParams.get("ticket"));
    if(!ticket||ticket.binding!==binding)return missing;
    const preview=url.searchParams.get("preview")==="1";
    const size=preview?"w342":ticket.type==="Backdrop"?"w1280":"w780";
    const targetURL=preview&&ticket.thumb?jfImageURL(ticket.thumb):jfGallerySize(ticket.url,size);
    return jfGalleryImage(targetURL);
  }
  return missing;
}

// Person profiles are authorized only through a verified selected media
// item and its actual credits. The renderer never supplies an arbitrary URL.
function jfCreditList(people){
  const seen=new Set(),results=[];
  for(const p of Array.isArray(people)?people:[]){
    if(!jellyfinId(p?.Id)||typeof p.Name!=="string"||!p.Name.trim())continue;
    const type=typeof p.Type==="string"?p.Type.slice(0,40):"Unknown";
    const role=typeof p.Role==="string"?p.Role.slice(0,180):"";
    const key=p.Id+":"+type+":"+role;
    if(seen.has(key))continue;seen.add(key);
    results.push({id:p.Id,name:p.Name.slice(0,180),type,role,hasImage:!!p.PrimaryImageTag});
    if(results.length>=100)break;
  }
  return results;
}
async function jfPerson(cfg,info,catalog,url,kind){
  const missing={ok:false,status:404};
  const personId=url.searchParams.get("person");
  const credit=jfCreditList(info.People).find(p=>p.id===personId);
  if(!credit)return missing;
  const user=cfg.userId?{UserId:cfg.userId}:{};
  if(url.pathname==="/person-image"&&kind==="image"){
    const cached=await jellyfinGet(cfg,"/Items/"+personId+"/Images/Primary",{maxWidth:280,maxHeight:420,quality:85},true);if(cached?.ok)return cached;
    // Query the provider only for an authenticated credit on this exact item.
    const remote=await jellyfinGet(cfg,"/Items/"+personId+"/RemoteImages",{type:"Primary",startIndex:0,limit:6,includeAllLanguages:true},false,12000);
    for(const image of (Array.isArray(remote?.Images)?remote.Images:[]).slice(0,3)){if(image.Type!=="Primary")continue;const target=jfGallerySize(image.ThumbnailUrl||image.Url,"w342");if(!target)continue;const result=await jfGalleryImage(target);if(result.ok)return result;}
    return missing;
  }
  if(url.pathname!=="/person"||kind!=="json")return missing;
  const person=await jellyfinGet(cfg,"/Items/"+personId,user);
  if(!person||person.Id!==personId||person.Type!=="Person")return missing;
  const selected=getLibrarySources(),allowed=new Set();
  for(const entry of catalog.values()){
    if(!entry||typeof entry.Path!=="string"||!selected.some(root=>root.kind===(entry.Type==="Movie"?"movie":"tv")&&inSource(root.path,entry.Path)))continue;
    if(jellyfinId(entry.Id))allowed.add(entry.Id);
    if(jellyfinId(entry.SeriesId))allowed.add(entry.SeriesId);
  }
  const titles=[],seen=new Set();
  let filmographyAvailable=false,limited=false;
  try{
    for(let start=0;start<600;start+=100){
      const page=await jellyfinGet(cfg,"/Items",{...user,Recursive:true,IncludeItemTypes:"Movie,Series,Episode",PersonIds:personId,EnableUserData:false,EnableImages:false,StartIndex:start,Limit:100,Fields:"People"},false,12000);
      if(!Array.isArray(page?.Items))break;
      filmographyAvailable=true;
      for(const entry of page.Items){
        if(!allowed.has(entry?.Id)||!["Movie","Series","Episode"].includes(entry.Type)||typeof entry.Name!=="string")continue;
        const key=entry.Type==="Episode"&&jellyfinId(entry.SeriesId)&&allowed.has(entry.SeriesId)?entry.SeriesId:entry.Id;
        if(seen.has(key))continue;seen.add(key);
        const isEpisode=entry.Type==="Episode";
        const name=isEpisode&&entry.SeriesName?entry.SeriesName:entry.Name;
        const credits=jfCreditList(entry.People).filter(p=>p.id===personId);
        titles.push({id:key,title:String(name).slice(0,180),year:!isEpisode?Number(entry.ProductionYear)||null:null,type:isEpisode&&entry.SeriesName?"Series":entry.Type,roles:credits.map(p=>({type:p.type,role:p.role})).slice(0,8)});
      }
      const more=page.Items.length===100&&(!Number.isFinite(page.TotalRecordCount)||start+page.Items.length<page.TotalRecordCount);
      if(!more)break;
      if(start===500)limited=true;
    }
  }catch(_){limited=true;}
  const clip=(value,n)=>typeof value==="string"?value.slice(0,n):"";
  titles.sort((a,b)=>(b.year||0)-(a.year||0)||a.title.localeCompare(b.title));
  return jfJSON({name:clip(person.Name,180)||credit.name,biography:clip(person.Overview,18000),
    born:clip(person.PremiereDate,32),died:clip(person.EndDate,32),
    locations:Array.isArray(person.ProductionLocations)?person.ProductionLocations.filter(x=>typeof x==="string").slice(0,8).map(x=>x.slice(0,180)):[],
    credit,filmography:titles.slice(0,150),filmographyAvailable,limited:limited||titles.length>150});
}

// Read the actual indexed type independently of the assigned folder. For
// private catalogs, remote search can corroborate a movie without mutating
// a folder-derived Episode record. Never apply remote search results here.
async function jfClassification(url,kind){
 const fail={ok:false,status:404};
 if(kind!=="json")return fail;
 const external=jellyfinConfig(),cfg=external||jfConfig,state=jfState;
 if(!cfg)return fail;
 const id=url.searchParams.get("id"),file=url.searchParams.get("path"),title=(url.searchParams.get("title")||"").trim(),series=(url.searchParams.get("series")||"").trim();
 const year=Number(url.searchParams.get("year"))||null,season=url.searchParams.get("season"),episode=url.searchParams.get("episode");
 if(!id||!file||file.length>4096||!path.isAbsolute(file)||!title||title.length>180||series.length>180||year&&(!Number.isInteger(year)||year<1800||year>2100))return fail;
 const grant=await checkPlayableSource(id,file);
 if(!getLibrarySources().some(root=>inSource(root.path,grant.target)))return fail;
 const catalog=await jellyfinIndex(cfg),item=catalog.get(path.normalize(grant.target))||catalog.get(path.normalize(file));
 const norm=v=>String(v||"").normalize("NFKD").replace(/\p{M}/gu,"").replace(/&/g," and ").replace(/[^\p{L}\p{N}]+/gu," ").trim().toLowerCase();
 const named=norm(title),hint=norm(series),hasIds=x=>Object.keys(jfProviderIds(x?.ProviderIds)).length>0;
 const movieMatch=x=>x&&hasIds(x)&&norm(x.Name)===named&&(!year||Number(x.ProductionYear)===year);
 const film=x=>({kind:"movie",title:String(x.Name).slice(0,180),year:Number(x.ProductionYear)||year,series:null,season:null,episode:null,episodeTitle:"",provider:"Jellyfin"});
 const numbered=season!==null&&episode!==null&&/^\d{1,2}$/.test(season)&&/^\d{1,3}$/.test(episode)&&Number(episode)>0;
 if(numbered){
  if(item?.Type==="Episode"&&hasIds(item)&&norm(item.SeriesName)===hint&&Number.isInteger(item.ParentIndexNumber)&&Number.isInteger(item.IndexNumber)&&item.ParentIndexNumber===Number(season)&&item.IndexNumber===Number(episode)&&item.Name)
   return jfJSON({kind:"tv",title:String(item.SeriesName).slice(0,180),series:String(item.SeriesName).slice(0,180),season:Number(season),episode:Number(episode),episodeTitle:String(item.Name).slice(0,180),year:null,provider:"Jellyfin"});
  return fail;
 }
 const indexedMovie=item?.Type==="Movie"&&movieMatch(item)?item:null;
 const short=hint&&named.startsWith(hint+" ")?named.slice(hint.length+1):named;
 const indexedEpisode=item?.Type==="Episode"&&hasIds(item)&&hint&&norm(item.SeriesName)===hint&&norm(item.Name)===short&&Number.isInteger(item.ParentIndexNumber)&&item.ParentIndexNumber>=0&&item.ParentIndexNumber<=99&&Number.isInteger(item.IndexNumber)&&item.IndexNumber>=1&&item.IndexNumber<=999&&(!year||Number(item.ProductionYear)===year)?item:null;
 // An external connection remains read-only. Only corroborated exact-path
 // results are usable; private remote searches are query-only POSTs.
 if(external||!state){
  if(indexedMovie)return jfJSON(film(indexedMovie));
  if(indexedEpisode)return jfJSON({kind:"tv",title:String(item.SeriesName).slice(0,180),series:String(item.SeriesName).slice(0,180),season:item.ParentIndexNumber,episode:item.IndexNumber,episodeTitle:String(item.Name).slice(0,180),year:null,provider:"Jellyfin"});
  return fail;
 }
 const query={SearchInfo:{Name:title,...(year?{Year:year}:{})},IncludeDisabledProviders:false};
 const [movies,shows]=await Promise.all([
  jfAdmin(state,"POST","/Items/RemoteSearch/Movie",query,{},20000),
  jfAdmin(state,"POST","/Items/RemoteSearch/Series",query,{},20000)
 ]);
 if(!Array.isArray(movies)||!Array.isArray(shows))return fail;
 const exact=movies.filter(movieMatch),tv=shows.filter(movieMatch);
 const distinct=new Map(exact.map(x=>[JSON.stringify(Object.entries(jfProviderIds(x.ProviderIds)).sort()),x]));
 if(distinct.size>1||tv.length||indexedEpisode&&distinct.size)return jfJSON({ambiguous:true});
 if(distinct.size===1)return jfJSON(film([...distinct.values()][0]));
 if(indexedMovie)return jfJSON(film(indexedMovie));
 if(indexedEpisode)return jfJSON({kind:"tv",title:String(item.SeriesName).slice(0,180),series:String(item.SeriesName).slice(0,180),season:item.ParentIndexNumber,episode:item.IndexNumber,episodeTitle:String(item.Name).slice(0,180),year:null,provider:"Jellyfin"});
 return fail;
}

// Box-set membership is read-only, and only movie IDs from assigned local
// movie/TV roots may leave the private server. No arbitrary collection paths.
let jfBoxSetCache=null;
async function jfBoxSets(cfg,force=false){
 const key=cfg.port+":"+cfg.userId;
 if(jfBoxSetCache?.key===key&&(jfBoxSetCache.pending||Date.now()-jfBoxSetCache.at<(force?2000:300000)))return jfBoxSetCache.work;
 const entry={key,at:Date.now(),pending:true,work:null};jfBoxSetCache=entry;
 entry.work=(async()=>{
  const catalog=await jellyfinIndex(cfg),roots=getLibrarySources();
  const allowed=new Set([...catalog.values()].filter(x=>x?.Type==="Movie"&&jellyfinId(x.Id)&&roots.some(root=>inSource(root.path,x.Path))).map(x=>x.Id));
  const output=[];
  const user=cfg.userId?{UserId:cfg.userId}:{};
  for(let start=0;start<500;start+=100){
   const page=await jellyfinGet(cfg,"/Items",{Recursive:true,IncludeItemTypes:"BoxSet",Fields:"Overview",EnableUserData:false,StartIndex:start,Limit:100,...user});
   if(!Array.isArray(page?.Items))throw Error("Collection query unavailable");
   for(const box of page.Items){
    if(box.Type!=="BoxSet"||!jellyfinId(box.Id)||typeof box.Name!=="string"||!box.Name.trim())continue;
    const ids=new Set();
    for(let offset=0;offset<5000;offset+=200){
     const children=await jellyfinGet(cfg,"/Items",{ParentId:box.Id,Recursive:true,IncludeItemTypes:"Movie",EnableUserData:false,StartIndex:offset,Limit:200,...user});
     if(!Array.isArray(children?.Items))throw Error("Collection membership unavailable");
     for(const child of children.Items)if(child.Type==="Movie"&&allowed.has(child.Id))ids.add(child.Id);
     if(children.Items.length<200||Number.isFinite(children.TotalRecordCount)&&offset+children.Items.length>=children.TotalRecordCount)break;
    }
    if(ids.size)output.push({id:box.Id,name:box.Name.slice(0,180),description:typeof box.Overview==="string"?box.Overview.slice(0,3000):"",members:[...ids]});
   }
   if(page.Items.length<100||Number.isFinite(page.TotalRecordCount)&&start+page.Items.length>=page.TotalRecordCount)break;
  }
  return output;
 })().catch(error=>{if(jfBoxSetCache===entry)jfBoxSetCache=null;throw error;}).finally(()=>{entry.pending=false;entry.at=Date.now();});
 return entry.work;
}
// Local landscape scene for Up Next; never use the active player's decoder.
let nextSceneBusy=0;
async function localNextScene(url){
 const missing={ok:false,status:404};
 if(nextSceneBusy>=2)return {ok:false,status:429};
 nextSceneBusy++;
 let handle;
 try{
  const id=url.searchParams.get("id"),file=url.searchParams.get("path");
  if(!id||!file||file.length>4096||!path.isAbsolute(file))return missing;
  const grant=await native.checkVideo(id,file);
  if(!getLibrarySources().some(root=>inSource(root.path,grant.target)))return missing;
  handle=await fs.promises.open(grant.target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const stat=await handle.stat();
  if(!stat.isFile()||stat.dev!==grant.stat.dev||stat.ino!==grant.stat.ino||stat.size!==grant.stat.size||stat.mtimeMs!==grant.stat.mtimeMs)return missing;
  const proposed=Number(url.searchParams.get("at"));
  const at=Number.isFinite(proposed)?Math.max(0,Math.min(600,proposed)):60;
  const capture=seconds=>new Promise(resolve=>{
   let child;
   try{child=spawn(tvDecoder(),["-hide_banner","-nostdin","-v","error","-protocol_whitelist","file,pipe","-threads","2","-ss",String(seconds),"-i","/proc/self/fd/3","-map","0:V:0","-frames:v","1","-an","-sn","-vf","scale=640:360:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1","-threads","1","-c:v","mjpeg","-q:v","4","-f","image2pipe","pipe:1"],{env:tvCodecEnv(),stdio:["ignore","pipe","ignore",handle.fd],shell:false});}
   catch(_){resolve(null);return;}
   let size=0,done=false;const chunks=[];
   const finish=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value);};
   const abort=()=>{child.kill("SIGKILL");finish(null);};
   const timer=setTimeout(abort,8000);
   child.stdout.on("data",chunk=>{if(done)return;size+=chunk.length;if(size>512*1024)abort();else chunks.push(chunk);});
   child.once("error",()=>finish(null));
   child.once("close",code=>{if(done)return;const bytes=Buffer.concat(chunks);finish(code===0&&bytes.length>4&&bytes[0]===255&&bytes[1]===216?bytes:null);});
  });
  const image=await capture(at)||(at>5?await capture(5):null)||(at>0?await capture(0):null);
  return image?{ok:true,status:200,mime:"image/jpeg",bytes:new Uint8Array(image)}:missing;
 }catch(_){return missing;}finally{if(handle)await handle.close().catch(()=>{});nextSceneBusy--;}
}

async function jellyfinMetadata(raw,kind){
  const missing={ok:false,status:404};
  try{
    const url=new URL(raw);
    if(url.protocol!=="dk-jellyfin:"||url.hostname!=="catalog"||url.username||url.password||url.port||url.hash)return missing;
    if(url.pathname==="/scene"&&kind==="image")return await localNextScene(url);
    if(url.pathname==="/status"&&kind==="json")return await jfStatus();
    if(url.pathname==="/diagnostics"&&kind==="json")return await jfDiagnostics();
    if(url.pathname==="/collections"&&kind==="json"&&jfConfig&&!jellyfinConfig())return jfJSON(await jfBoxSets(jfConfig,url.searchParams.get("force")==="1"));
    if(url.pathname==="/collection-image"&&kind==="image"&&jfConfig&&!jellyfinConfig()){
      const id=url.searchParams.get("id");if(!jellyfinId(id))return missing;
      if(!(await jfBoxSets(jfConfig)).some(g=>g.id===id))return missing;
      return await jellyfinGet(jfConfig,"/Items/"+id+"/Images/Primary",{maxWidth:480,quality:85},true)||missing;
    }
    if(url.pathname==="/classification")return await jfClassification(url,kind);
    if(["/search","/apply"].includes(url.pathname))return await jfMatch(url,kind);
    const cfg=jellyfinConfig()||jfConfig;if(!cfg||!["/item","/gallery","/gallery-image","/person","/person-image"].includes(url.pathname))return missing;
    const id=url.searchParams.get("id"),file=url.searchParams.get("path"),type=url.searchParams.get("type");
    const series=url.searchParams.get("series")==="1";
    if(!id||!file||file.length>4096||!path.isAbsolute(file)||!["Movie","Episode"].includes(type)||series&&type!=="Episode")return missing;
    const grant=await checkPlayableSource(id,file);
    if(!getLibrarySources().some(root=>inSource(root.path,grant.target)))return missing;
    const catalog=await jellyfinIndex(cfg,url.searchParams.get("force")==="1");
    const item=catalog.get(path.normalize(grant.target))||catalog.get(path.normalize(file));
    if(!item||item.Type!==type||!jellyfinId(item.Id)||typeof item.Name!=="string"||!item.Name.trim())return missing;
    const scope=url.searchParams.get("scope")||(series?"series":"item");
    if(!["item","series","season"].includes(scope)||scope!=="item"&&type!=="Episode")return missing;
    const target=scope==="series"?item.SeriesId:scope==="season"?item.SeasonId:item.Id;
    if(!jellyfinId(target))return missing;
    if(["/gallery","/gallery-image"].includes(url.pathname))return await jfGallery(cfg,target,url,kind);
    if(url.pathname==="/item"&&kind==="image"){
      const imageType=url.searchParams.get("image")||"Primary";
      if(!["Primary","Backdrop","Thumb"].includes(imageType))return missing;
      return await jellyfinGet(cfg,"/Items/"+target+"/Images/"+imageType,{maxWidth:imageType==="Backdrop"?960:scope!=="item"||type==="Movie"?480:640,quality:85},true)||missing;
    }
    let info=item;
    if(scope!=="item"){
      const query={Ids:target,Fields:"Overview,Genres,People,ProviderIds,OriginalTitle,Studios,ProductionLocations",EnableUserData:false,EnableImages:true,...(cfg.userId?{UserId:cfg.userId}:{})};
      const response=await jellyfinGet(cfg,"/Items",query);
      info=Array.isArray(response?.Items)?response.Items.find(x=>x.Id===target&&x.Type===(scope==="series"?"Series":"Season")):null;
      if(!info)return missing;
      if(scope==="season"&&info.SeriesId&&info.SeriesId!==item.SeriesId)return missing;
    }
    if(["/person","/person-image"].includes(url.pathname))return await jfPerson(cfg,info,catalog,url,kind);
    const clip=(value,n)=>typeof value==="string"?value.slice(0,n):"";
    const people=Array.isArray(info.People)?info.People:[];
    const result={title:clip(info.Name,180),year:Number(info.ProductionYear)||null,scope,
      provider:"Jellyfin",identity:{itemId:info.Id,seriesId:jellyfinId(item.SeriesId)?item.SeriesId:null,seasonId:jellyfinId(item.SeasonId)?item.SeasonId:null,providerIds:jfProviderIds(info.ProviderIds)},details:{description:clip(info.Overview,6000),people:jfCreditList(people),
      genres:Array.isArray(info.Genres)?info.Genres.filter(x=>typeof x==="string").slice(0,20):[],
      directors:people.filter(x=>x?.Type==="Director").map(x=>clip(x.Name,120)).filter(Boolean).slice(0,15),
      cast:people.filter(x=>x?.Type==="Actor").map(x=>clip(x.Name,120)).filter(Boolean).slice(0,30),
      runtime:Number.isFinite(Number(info.RunTimeTicks))?Math.round(Number(info.RunTimeTicks)/600000000):null,
      rating:info.CommunityRating!=null&&Number.isFinite(Number(info.CommunityRating))?String(info.CommunityRating):"",
      originalTitle:clip(info.OriginalTitle,180),alternativeTitles:Array.isArray(info.AlternateTitles)?info.AlternateTitles.map(x=>clip(x,180)).filter(Boolean).slice(0,30):[],
      studios:Array.isArray(info.Studios)?info.Studios.map(x=>clip(x?.Name,180)).filter(Boolean).slice(0,30):[],
      countries:Array.isArray(info.ProductionLocations)?info.ProductionLocations.map(x=>clip(x,180)).filter(Boolean).slice(0,30):[],
      releaseDate:clip(info.PremiereDate,32).slice(0,10),officialRating:clip(info.OfficialRating,80)}};
    return {ok:true,status:200,text:JSON.stringify(result)};
  }catch(_){return missing;}
}

// Cinemeta's v3 catalog returns HTTP 307 to its dedicated catalog host.
// Only the exact same catalog path may cross that redirect boundary.
function approvedCinemetaCatalog(url){
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash)return false;
  if(!["v3-cinemeta.strem.io","cinemeta-catalogs.strem.io"].includes(url.hostname))return false;
  const name=url.hostname==="cinemeta-catalogs.strem.io"?url.pathname.replace(/^\/top(?=\/catalog\/)/,""):url.pathname;
  return /^\/catalog\/(?:movie|series)\/top(?:\/(?:genre=(?:Action|Adventure|Animation|Biography|Comedy|Crime|Documentary|Drama|Family|Fantasy|History|Horror|Music|Mystery|Romance|Sci-Fi|Sport|Thriller|War|Western)(?:&skip=(?:100|200|300|400))?|skip=(?:100|200|300|400)))?\.json$/.test(name)||
    /^\/catalog\/(?:movie|series)\/top\/search=[^/]{1,180}\.json$/.test(name);
}
function identicalCinemetaPath(a,b){
  const normalize=path=>path.replace(/^\/top(?=\/catalog\/)/,"");
  return normalize(a.pathname)===normalize(b.pathname);
}
// A failed internet provider is optional, never a prerequisite for the local catalog.
const metadataBackoff=new Map();
async function metadataRequest(raw,kind){
  if(typeof raw==="string"&&raw.length<=16000&&raw.startsWith("dk-jellyfin://")&&["json","image"].includes(kind)){
    if(metadataBusy>=4)return {ok:false,status:429};
    metadataBusy++;try{return await jellyfinMetadata(raw,kind);}finally{metadataBusy--;}
  }
  if(typeof raw!=="string"||raw.length>1500||!["json","image"].includes(kind))throw Error("Invalid metadata request");
  const url=new URL(raw);
  const h=url.hostname;
  const json=kind==="json"&&(
    approvedCinemetaCatalog(url)||
    (h==="v3-cinemeta.strem.io"&&/^\/meta\/(?:movie|series)\/tt\d{6,11}\.json$/.test(url.pathname)&&!url.search)||
    (["watchhub-us.strem.io","watchhub.strem.io"].includes(h)&&!url.search&&!url.hash&&/^\/stream\/(?:movie\/tt\d{7,10}|series\/tt\d{7,10}:\d{1,3}:\d{1,4})\.json$/.test(url.pathname))||
    (h==="itunes.apple.com"&&url.pathname==="/search")||
    (h==="api.tvmaze.com"&&(/^\/search\/shows$/.test(url.pathname)||/^\/shows\/\d+(?:\/episodes)?$/.test(url.pathname))));
  const archiveImage=u=>["https://upload.wikimedia.org/wikipedia/commons/2/29/Burlesque_on_Carmen_poster.jpg","https://artworks.thetvdb.com/banners/movies/97060/posters/97060.jpg"].includes(u.href);
  const image=kind==="image"&&(archiveImage(url)||["images.metahub.space","static.tvmaze.com","images.tvmaze.com","image.tmdb.org"].includes(h)||/^(?:is\d+-ssl|a\d+|is\d+)\.mzstatic\.com$/.test(h));
  if(url.protocol!=="https:"||url.username||url.password||url.port||(!json&&!image))throw Error("Metadata provider rejected");
  if((metadataBackoff.get(h)||0)>Date.now())return {ok:false,status:503};
  if(metadataBusy>=4)return {ok:false,status:429};
  metadataBusy++;
  try{
    let target=url,response;
    for(let hop=0;hop<4;hop++){
      response=await fetch(target,{redirect:"manual",credentials:"omit",signal:AbortSignal.timeout(6000)});
      if(![301,302,303,307,308].includes(response.status))break;
      const next=new URL(response.headers.get("location")||"",target);
      await response.body?.cancel();
      const permitted=(kind==="image"&&(archiveImage(next)||["images.metahub.space","static.tvmaze.com","images.tvmaze.com","image.tmdb.org"].includes(next.hostname)||/^(?:is\d+-ssl|a\d+|is\d+)\.mzstatic\.com$/.test(next.hostname)))||
        (kind==="json"&&approvedCinemetaCatalog(target)&&approvedCinemetaCatalog(next)&&identicalCinemetaPath(target,next));
      if(!permitted||next.protocol!=="https:"||next.username||next.password||next.port)return {ok:false,status:502};
      target=next;
    }
    if(!response.ok){if(response.status===429||response.status>=500)metadataBackoff.set(h,Date.now()+30000);return {ok:false,status:response.status};}
    metadataBackoff.delete(h);
    const limit=3*1024*1024;
    const mime=(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    if(kind==="image"&&!/^image\/(jpeg|png|webp)$/.test(mime))return {ok:false,status:415};
    if(Number(response.headers.get("content-length"))>limit)return {ok:false,status:413};
    const reader=response.body?.getReader();
    if(!reader)return {ok:false,status:502};
    const chunks=[];let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
      if(size>limit){await reader.cancel();return {ok:false,status:413};}chunks.push(Buffer.from(value));}
    const data=Buffer.concat(chunks);
    return kind==="json"?{ok:true,status:200,text:data.toString("utf8")}:{ok:true,status:200,mime,bytes:new Uint8Array(data)};
  }catch(_){metadataBackoff.set(h,Date.now()+30000);return {ok:false,status:502};}
  finally{metadataBusy--;}
}
// User-initiated desktop capture. The renderer receives source IDs and
// one recording grant, not an arbitrary filesystem write API.
let screenRecord=null,screenRecordOpening=false,screenRecordExport=null,screenRecordSourceIds=new Set();
function recordingsFolder(){const folder=path.join(app.getPath("videos"),"Recordings");fs.mkdirSync(folder,{recursive:true});return folder;}
async function screenRecordSources(){
 const sources=await desktopCapturer.getSources({types:["screen","window"],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
 screenRecordSourceIds=new Set(sources.map(s=>s.id));
 return sources.map(s=>({id:s.id,name:String(s.name||"").slice(0,240)}));
}
function screenRecordDispose(remove=false){
 const r=screenRecord;if(!r)return;
 screenRecord=null;
 try{fs.closeSync(r.fd);}catch(_){}
 if(remove)try{fs.unlinkSync(r.temp);}catch(_){}
}
async function screenRecordBegin(event,sourceId,format="webm",videoCodec="h264",audioCodec="aac",encoding={}){
 if(!["webm","mp4"].includes(format))throw Error("Invalid recording format");
 if(screenRecord||screenRecordOpening||screenRecordExport||typeof sourceId!=="string"||sourceId.length>200)throw Error("Recorder unavailable");
 screenRecordOpening=true;
 try{
  const camera=sourceId==="dk-camera",microphone=sourceId==="dk-microphone",playerVideo=sourceId==="dk-player-video",playerAudio=sourceId==="dk-player-audio";
  if(!camera&&!microphone&&!playerVideo&&!playerAudio&&!screenRecordSourceIds.has(sourceId))throw Error("Capture source unavailable; refresh sources");
  if(microphone||playerAudio)format="webm";
  const quality=Number(encoding?.quality??0),videoKbps=Number(encoding?.videoKbps??0),audioKbps=Number(encoding?.audioKbps??0);
  if(!Number.isInteger(quality)||quality<0||quality>100||!Number.isInteger(videoKbps)||(videoKbps!==0&&(videoKbps<250||videoKbps>100000))||!Number.isInteger(audioKbps)||(audioKbps!==0&&(audioKbps<32||audioKbps>320)))throw Error("Invalid encoding settings");
  if(format==="mp4"){
   if(!["h264","hevc","mpeg4"].includes(videoCodec)||!["aac","alac","none"].includes(audioCodec))throw Error("Invalid export codec");
   fs.accessSync(tvDecoder(),fs.constants.X_OK);
  }
  if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Capture window changed");
  const folder=recordingsFolder(),stamp=new Date().toISOString().replace(/[:.]/g,"-");
  const title=String(encoding?.title||"Video").replace(/[^a-zA-Z0-9 _-]/g,"").trim().slice(0,70)||"Video";
  const base=(playerVideo||playerAudio?title:microphone?"Microphone":camera?"Camera":"Screen")+"-"+stamp;
  let dest=path.join(folder,base+"."+format),n=2;
  while(fs.existsSync(dest))dest=path.join(folder,base+"-"+n++ +"."+format);
  const token=randomBytes(24).toString("hex"),temp=dest+".partial-"+token.slice(0,10)+".webm";
  const fd=fs.openSync(temp,"wx",0o600);
  screenRecord={fd,temp,dest,format,videoCodec,audioCodec,quality,videoKbps,audioKbps,expectAudio:microphone||playerAudio||encoding?.expectAudio===true,token,owner:event.sender.id,bytes:0};
  return {token,sourceId,name:path.basename(dest),folder:path.dirname(dest)};
 }finally{screenRecordOpening=false;}
}
async function recordingHasAudio(file){
 return new Promise(resolve=>require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-select_streams","a","-show_entries","stream=index","-of","json",file],{env:tvCodecEnv(),timeout:15000,maxBuffer:65536},(error,stdout)=>{
  if(error)return resolve(null);
  try{resolve(JSON.parse(stdout).streams.length>0);}catch(_){resolve(null);}
 }));
}
async function screenRecordAction(event,action,token,chunk){
 const r=screenRecord;
 if(!r||r.token!==token||r.owner!==event.sender.id)throw Error("Recording unavailable");
 if(action==="append"){
  if(!ArrayBuffer.isView(chunk)||chunk.BYTES_PER_ELEMENT!==1)throw Error("Invalid recording chunk");
  const bytes=Buffer.from(chunk.buffer,chunk.byteOffset,chunk.byteLength);
  if(!bytes.length||bytes.length>16*1024*1024)throw Error("Invalid recording chunk size");
  let at=0;while(at<bytes.length){const n=fs.writeSync(r.fd,bytes,at,bytes.length-at,null);if(n<1)throw Error("Recording write failed");at+=n;}
  r.bytes+=bytes.length;return r.bytes;
 }
 if(action==="cancel"){screenRecordDispose(true);return true;}
 if(action==="recover"){const size=fs.fstatSync(r.fd).size;screenRecordDispose(size===0);return {name:size?path.basename(r.temp):"",bytes:size};}
 if(action!=="finish")throw Error("Invalid recording action");
 if(!r.bytes){screenRecordDispose(true);throw Error("Recording empty");}
 fs.fsyncSync(r.fd);screenRecordDispose(false);
 // Hard-link installation is atomic and refuses to overwrite an existing
 // destination. The partial stays available if finalization fails.
 if(r.format==="mp4"){
  const folder=fs.mkdtempSync(path.join(path.dirname(r.dest),".dk-record-export-")),output=path.join(folder,"output.mp4");
  try{
   await new Promise((resolve,reject)=>{
    const hevc=r.videoCodec==="hevc",mpeg4=r.videoCodec==="mpeg4";
    const crf=r.quality?Math.round(40-(r.quality-1)*30/99):hevc?28:23;
    const quantizer=r.quality?Math.round(20-(r.quality-1)*18/99):4;
    const videoArgs=hevc?["-c:v","libx265","-preset","fast","-tag:v","hvc1"]:mpeg4?["-c:v","mpeg4"]:["-c:v","libx264","-preset","fast"];
    videoArgs.push(...(r.videoKbps?["-b:v",r.videoKbps+"k"]:mpeg4?["-q:v",String(quantizer)]:["-crf",String(crf)]));
    const audioArgs=r.audioCodec==="none"?["-an"]:r.audioCodec==="alac"?["-map","0:a:0?","-c:a","alac"]:["-map","0:a:0?","-c:a","aac","-b:a",(r.audioKbps||192)+"k"];
    const child=spawn(tvDecoder(),["-hide_banner","-loglevel","error","-nostdin","-n","-protocol_whitelist","file","-f","matroska","-i",r.temp,"-map","0:v:0","-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2",...videoArgs,"-pix_fmt","yuv420p",...audioArgs,"-movflags","+faststart","-f","mp4",output],{env:tvCodecEnv(),stdio:"ignore",shell:false});
    screenRecordExport=child;
    child.once("error",reject);child.once("close",code=>code===0?resolve():reject(Error("MP4 export failed")));
   });
   if(!fs.statSync(output).size)throw Error("Empty MP4");
   const bytes=fs.statSync(output).size;fs.linkSync(output,r.dest);fs.unlinkSync(r.temp);
   return {name:path.basename(r.dest),bytes,audioVerified:r.expectAudio?await recordingHasAudio(r.dest):null};
  }catch(_){
   return {name:path.basename(r.temp),bytes:r.bytes,exportFailed:true,audioVerified:r.expectAudio?await recordingHasAudio(r.temp):null};
  }finally{screenRecordExport=null;try{fs.rmSync(folder,{recursive:true,force:true});}catch(_){}}
 }
 fs.linkSync(r.temp,r.dest);fs.unlinkSync(r.temp);
 return {name:path.basename(r.dest),bytes:r.bytes,audioVerified:r.expectAudio?await recordingHasAudio(r.dest):null};
}
let audioExtractBusy=false,audioExtractChild=null,conversionJob=null;
function conversionBegin(event,id){
 if(typeof id!=="string"||!/^[a-zA-Z0-9-]{1,100}$/.test(id))throw Error("Invalid conversion identifier");
 conversionJob={owner:event.sender.id,id,phase:"selecting",index:0,total:1,seconds:0,duration:0,speed:"",cancelled:false};
}
function conversionCheck(){if(conversionJob?.cancelled||jfClosing)throw Error("Conversion cancelled");}
function conversionStage(index,total,duration=0){conversionCheck();Object.assign(conversionJob,{phase:"processing",index,total,seconds:0,duration:Number.isFinite(duration)&&duration>0?duration:0,speed:""});}
function conversionStatus(event,id){const j=conversionJob;if(!j||j.owner!==event.sender.id||j.id!==id)return null;const {phase,index,total,seconds,duration,speed,cancelled}=j;return {phase,index,total,seconds,duration,speed,cancelled};}
function conversionCancel(event,id){const j=conversionJob;if(!j||j.owner!==event.sender.id||j.id!==id||j.phase!=="processing")return false;j.cancelled=true;j.phase="cancelling";const child=audioExtractChild;if(child){try{child.kill("SIGTERM");}catch(_){}const timer=setTimeout(()=>{if(audioExtractChild===child&&child.exitCode===null)try{child.kill("SIGKILL");}catch(_){}},2000);timer.unref?.();}return true;}
function conversionDuration(file){
 return new Promise(resolve=>{
  const child=require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-format_whitelist",editInputFormats,"-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file],{env:tvCodecEnv(),timeout:15000,maxBuffer:65536},(error,stdout)=>resolve(error?0:Number(String(stdout).trim())||0));
  audioExtractChild=child;
 });
}
function conversionRun(args){
 conversionCheck();
 return new Promise((resolve,reject)=>{
  const child=spawn(tvDecoder(),["-hide_banner","-loglevel","error","-nostdin","-n","-progress","pipe:1","-nostats",...args],{env:tvCodecEnv(),stdio:["ignore","pipe","pipe"],shell:false});
  audioExtractChild=child;let pending="",errorText="";
  child.stdout.on("data",buf=>{pending+=String(buf);const lines=pending.split(/\r?\n/);pending=lines.pop();for(const line of lines){const at=line.indexOf("=");if(at<0||!conversionJob)continue;const key=line.slice(0,at),value=line.slice(at+1);if(key==="out_time_us"){const n=Number(value)/1000000;if(Number.isFinite(n))conversionJob.seconds=Math.max(0,n);}else if(key==="speed")conversionJob.speed=value.trim().slice(0,24);}});
  child.stderr.on("data",buf=>{errorText=(errorText+String(buf)).slice(-1800);});
  child.once("error",reject);child.once("close",code=>code===0&&!conversionJob?.cancelled?resolve():reject(Error(conversionJob?.cancelled?"Conversion cancelled":"Media processing failed"+(errorText?": "+errorText.split("\n").filter(Boolean).slice(-1)[0]:""))));
 });
}
// Broadcast diagnostics: normalize only known fields; missing values remain null.
function broadcastDiagnosticReport(probe,name,size){
 const str=v=>typeof v==="string"&&v.trim()&&v!=="N/A"&&v!=="unknown"?v.trim().slice(0,500):null;
 const num=v=>{if(v===null||v===undefined||v===""||typeof v==="boolean")return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;};
 const rate=v=>{const s=str(v);if(!s)return null;const m=/^(\d+)\/(\d+)$/.exec(s);return m&&Number(m[1])>0&&Number(m[2])>0?s:null;};
 const flag=v=>v===1||v===true?true:v===0||v===false?false:null;
 const tag=(tags,key)=>{if(!tags||typeof tags!=="object")return null;const k=Object.keys(tags).find(k=>k.toLowerCase()===key);return k?str(tags[k]):null;};
 const timecodes=[];
 const addTimecode=(value,source)=>{if(value&&!timecodes.some(x=>x.value===value&&x.source===source))timecodes.push({value,source});};
 const f=probe?.format||{};
 addTimecode(tag(f.tags,"timecode"),"container");
 const tracks=[];
 for(const s of Array.isArray(probe?.streams)?probe.streams:[]){
  if(!s||!Number.isInteger(s.index)||s.index<0)continue;
  const type=str(s.codec_type)||"unknown", codec=str(s.codec_name), attached=flag(s.disposition?.attached_pic)===true;
  const t={index:s.index,type,codec,codecTag:str(s.codec_tag_string),profile:str(s.profile),bitRate:num(s.bit_rate),duration:num(s.duration),language:tag(s.tags,"language"),title:tag(s.tags,"title"),default:flag(s.disposition?.default),timecode:tag(s.tags,"timecode")};
  addTimecode(t.timecode,"stream:"+s.index);
  if(type==="video")Object.assign(t,{attachedPicture:attached,width:num(s.width),height:num(s.height),pixelFormat:str(s.pix_fmt),bitDepth:num(s.bits_per_raw_sample)||num(s.bits_per_sample)||null,averageRate:rate(s.avg_frame_rate),nominalRate:rate(s.r_frame_rate),fieldOrder:str(s.field_order),sampleAspect:str(s.sample_aspect_ratio),displayAspect:str(s.display_aspect_ratio),colourRange:str(s.color_range),colourSpace:str(s.color_space),colourTransfer:str(s.color_transfer),colourPrimaries:str(s.color_primaries),closedCaptions:flag(s.closed_captions)});
  if(type==="audio")Object.assign(t,{sampleRate:num(s.sample_rate),channels:num(s.channels),channelLayout:str(s.channel_layout),bitDepth:num(s.bits_per_raw_sample)||num(s.bits_per_sample)||null,sampleFormat:str(s.sample_fmt)});
  tracks.push(t);
 }
 const video=tracks.filter(t=>t.type==="video"&&!t.attachedPicture),audio=tracks.filter(t=>t.type==="audio"),subtitles=tracks.filter(t=>t.type==="subtitle");
 return {schema:"dk-kinehall.broadcast-diagnostics.v1",file:{name:str(name),size:num(size),container:str(f.format_name),duration:num(f.duration),bitRate:num(f.bit_rate)},summary:{videoTracks:video.length,audioTracks:audio.length,subtitleTracks:subtitles.length,dataTracks:tracks.filter(t=>t.type==="data").length,timecodeCount:timecodes.length,captionSignal:video.some(t=>t.closedCaptions===true)?"detected":"not-confirmed",audio48k:audio.length===0?"no-audio":audio.some(t=>t.sampleRate===null)?"unknown":audio.every(t=>t.sampleRate===48000)?"all-48k":"other-rate"},timecodes,tracks,chapters:Array.isArray(probe?.chapters)?probe.chapters.length:0};
}
let broadcastInspectionBusy=false,broadcastInspection=null;
async function pickBroadcastInspection(event){
 if(broadcastInspectionBusy||jfClosing)throw Error("Inspection unavailable");
 broadcastInspectionBusy=true;try{
  const ru=readInterfaceLanguage("en")==="ru";
  const pick=await dialog.showOpenDialog(home,{title:ru?"Выберите запись для диагностики":"Choose media for broadcast diagnostics",properties:["openFile"]});
  if(pick.canceled||!pick.filePaths[0])return null;
  const file=fs.realpathSync(pick.filePaths[0]),stat=fs.statSync(file);
  if(!stat.isFile())throw Error("Choose a local media file");
  const probe=await new Promise((resolve,reject)=>require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm,avi,asf,mpeg,mpegts,flv,ogg,mxf,rm,dv,gxf,lxf,nut,wtv,flic,h264,hevc,vc1,mpegvideo,mp3,wav,flac,aac,aiff,ivf,roq,ser,fits","-show_format","-show_streams","-show_chapters","-of","json",file],{env:tvCodecEnv(),timeout:30000,maxBuffer:4*1024*1024},(error,stdout)=>{if(error)return reject(Error("Unable to inspect source with the bundled probe"));try{resolve(JSON.parse(stdout));}catch(e){reject(e);}}));
  if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Player unavailable");
  const after=fs.statSync(file);if(stat.size!==after.size||stat.mtimeMs!==after.mtimeMs)throw Error("Source changed during inspection");
  const report=broadcastDiagnosticReport(probe,path.basename(file),stat.size);
  // Additive VideoLAN SCTE-35 cue inspection. All pre-existing ffprobe fields,
  // file grants, broadcasts, tuners and the Player remain unchanged.
  if(/\.(?:ts|mpegts|m2t)$/i.test(file)){
    const scanner=path.join(app.getAppPath(),"bin","dk-scte35");
    report.cueScan={status:"unavailable",reason:"Cue scanner is not bundled in this runtime"};
    if(fs.existsSync(scanner)){
      try{
        const output=await new Promise((resolve,reject)=>
          require("node:child_process").execFile(scanner,[file],
            {timeout:45000,maxBuffer:1024*1024},
            (error,stdout)=>error?reject(error):resolve(stdout)));
        const cues=JSON.parse(output);
        if(cues?.format==="mpegts-188"&&Array.isArray(cues.cues)&&
           Number.isSafeInteger(cues.packets)&&Number.isSafeInteger(cues.sections))
          report.cueScan={status:"scanned",...cues};
        else report.cueScan={status:"unavailable",reason:"No valid cue report"};
      }catch(_){report.cueScan={status:"unavailable",reason:"MPEG-TS cue scanning was unavailable"};}
    }
    if(!onlyPlayer(event)||activePage!=="player"||jfClosing)
      throw Error("Player unavailable");
    const scanned=fs.statSync(file);
    if(scanned.size!==stat.size||scanned.mtimeMs!==stat.mtimeMs)
      throw Error("Source changed during cue scan");
  }
  broadcastInspection={owner:event.sender.id,report};return report;
 }finally{broadcastInspectionBusy=false;}
}
async function saveBroadcastInspection(event){
 const last=broadcastInspection;if(!last||last.owner!==event.sender.id||broadcastInspectionBusy||jfClosing)throw Error("Inspect a file first");
 broadcastInspectionBusy=true;try{
  const ru=readInterfaceLanguage("en")==="ru",pick=await dialog.showSaveDialog(home,{title:ru?"Сохранить отчёт диагностики":"Save diagnostics report",defaultPath:path.join(app.getPath("documents"),"Kinehall-broadcast-diagnostics.json"),filters:[{name:"JSON",extensions:["json"]}]});
  if(pick.canceled||!pick.filePath)return null;
  if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Player unavailable");
  const dest=path.extname(pick.filePath).toLowerCase()===".json"?pick.filePath:pick.filePath+".json";
  await fs.promises.writeFile(dest,JSON.stringify(last.report,null,2)+"\n",{flag:"wx",mode:0o600});
  return path.basename(dest);
 }finally{broadcastInspectionBusy=false;}
}

// Starting SMPTE timecode: preserve the label and exact supported frame rate.
function timecodeRate(value){
 const m=/^(\d+)\/(\d+)$/.exec(String(value||""));if(!m)return null;
 const a=Number(m[1]),b=Number(m[2]);if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||b<1)return null;
 for(const [n,d] of [[24,1],[25,1],[30,1],[24000,1001],[30000,1001]])if(a*d===b*n)return {rate:n+"/"+d,nominal:Math.round(n/d),drop:n===30000&&d===1001};
 return null;
}
function validateStartTimecode(value,rate){
 const r=timecodeRate(rate),m=/^(\d{2}):(\d{2}):(\d{2})([:;])(\d{2})$/.exec(String(value||""));
 if(!r||!m)throw Error("Unsupported SMPTE timecode or frame rate");
 const hh=Number(m[1]),mm=Number(m[2]),ss=Number(m[3]),ff=Number(m[5]),drop=m[4]===";";
 if(hh>23||mm>59||ss>59||ff>=r.nominal||drop&&!r.drop||drop&&mm%10!==0&&ss===0&&ff<2)throw Error("Invalid SMPTE frame label");
 return {value:m[0],rate:r.rate,drop};
}
function sourceTimecode(probe,index=-1){
 const streams=Array.isArray(probe?.streams)?probe.streams:[],videos=streams.filter(s=>s.codec_type==="video"&&!s.disposition?.attached_pic);
 const selected=index===-1?videos[0]:videos.find(s=>s.index===index);
 if(!selected)throw Error("No selected video track for timecode");
 const tag=s=>{const tags=s?.tags||{},key=Object.keys(tags).find(k=>k.toLowerCase()==="timecode"),v=key?tags[key]:null;return typeof v==="string"&&v.trim()?v.trim():null;};
 const own=tag(selected),container=tag(probe.format),data=streams.filter(s=>s.codec_type==="data"&&String(s.codec_tag_string).toLowerCase()==="tmcd").map(tag).filter(Boolean);
 const distinct=[...new Set(own?[own]:videos.length===1?[container,...data].filter(Boolean):[])];
 const ambiguous=distinct.length>1||(!own&&videos.length>1&&Boolean(container||data.length));
 const r=timecodeRate(selected.avg_frame_rate),n=timecodeRate(selected.r_frame_rate);
 return {value:distinct.length===1?distinct[0]:null,ambiguous,rate:r&&n&&r.rate===n.rate?r.rate:null,reportedRate:selected.avg_frame_rate||null};
}
function planStartTimecode(probe,index,mode,custom,fixedRate=null){
 if(!["preserve","set","skip"].includes(mode))throw Error("Invalid timecode mode");
 if(mode==="skip")return null;
 const source=sourceTimecode(probe,index);
 if(mode==="preserve"){
  if(source.ambiguous)throw Error("Ambiguous source timecode; set a new starting label or skip preservation");
  if(!source.value)return null;
  const result=validateStartTimecode(source.value,source.rate);
  if(fixedRate&&timecodeRate(fixedRate)?.rate!==result.rate)throw Error("Frame-rate change prevents exact timecode preservation; set a new label or skip preservation");
  return result;
 }
 return validateStartTimecode(custom,fixedRate||source.rate);
}
function verifyStartTimecode(probe,plan){
 const actual=sourceTimecode(probe,-1);
 if(actual.ambiguous||actual.rate!==plan.rate||actual.value!==plan.value)throw Error("Output starting timecode or frame rate did not match; file not saved");
 return actual.value;
}
// Professional PCM conversion: preserve track/channel count or explicitly split to mono.
function professionalAudioPlan(probe,mode,selection,depth){
 if(!["preserve","mono"].includes(mode)||![16,24].includes(depth))throw Error("Invalid professional audio configuration");
 const all=(Array.isArray(probe?.streams)?probe.streams:[]).filter(s=>s.codec_type==="audio");
 const tracks=selection===-3?all:selection===-2?[]:selection===-1?all.slice(0,1):all.filter(s=>s.index===selection);
 if(selection>=0&&!tracks.length)throw Error("Selected audio track unavailable");
 const expected=[],maps=[],filters=[];
 const codec=depth===24?"pcm_s24le":"pcm_s16le";
 for(const track of tracks){
  const channels=Number(track.channels);
  if(!Number.isInteger(track.index)||track.index<0||!Number.isInteger(channels)||channels<1||channels>64)throw Error("Audio channel count unavailable or unsupported");
  const layout=typeof track.channel_layout==="string"&&!["unknown","unspecified"].includes(track.channel_layout)?track.channel_layout:null;
  if(mode==="mono"){
   for(let c=0;c<channels;c++){
    maps.push("-map","0:"+track.index);filters.push("-filter:a:"+expected.length,"pan=mono|c0=c"+c);
    expected.push({channels:1,layout:"mono",sourceIndex:track.index,sourceChannel:c});
   }
  }else{maps.push("-map","0:"+track.index);expected.push({channels,layout,sourceIndex:track.index});}
 }
 if(expected.length>128)throw Error("Too many output audio tracks");
 return {codec,expected,maps,filters,sourceIndices:all.map(s=>s.index)};
}
function professionalAudioOptions(options,plan){
 const args=[];
 for(let i=0;i<options.length;i++){
  const key=options[i],v=options[i+1];
  if(key==="-map"&&(/^0:a(?::\d+)?\??$/.test(v)||plan.sourceIndices.some(n=>v==="0:"+n))){i++;continue;}
  if(["-c:a","-b:a","-ar","-ac"].includes(key)){i++;continue;}
  args.push(key);
 }
 return [...args,...plan.maps,...plan.filters,"-c:a",plan.codec,"-ar","48000"];
}
function verifyProfessionalAudio(probe,plan){
 const tracks=(Array.isArray(probe?.streams)?probe.streams:[]).filter(s=>s.codec_type==="audio");
 if(tracks.length!==plan.expected.length)throw Error("Output audio track count did not match");
 let layoutVerified=tracks.length>0;
 for(let i=0;i<tracks.length;i++){
  const actual=tracks[i],expected=plan.expected[i];
  if(actual.codec_name!==plan.codec||Number(actual.sample_rate)!==48000||Number(actual.channels)!==expected.channels)throw Error("Output PCM codec, sample rate or channel count did not match");
  const layout=actual.channel_layout;
  if(!expected.layout||!layout||["unknown","unspecified"].includes(layout))layoutVerified=false;
  else if(layout!==expected.layout)throw Error("Output audio layout did not match");
 }
 return {tracks:tracks.length,channels:tracks.reduce((sum,s)=>sum+Number(s.channels),0),codec:plan.codec,sampleRate:48000,layoutVerified};
}

function conversionTimecodeProbe(file){
 return new Promise((resolve,reject)=>{
  audioExtractChild=require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm,avi,asf,mpeg,mpegts,flv,ogg,mxf,rm,dv,gxf,lxf,nut,wtv,flic,h264,hevc,vc1,mpegvideo,ivf,roq,ser,fits,apng,gif","-show_format","-show_streams","-of","json",file],{env:tvCodecEnv(),timeout:30000,maxBuffer:4*1024*1024},(err,out)=>{if(err)return reject(Error("Timecode inspection failed"));try{resolve(JSON.parse(out));}catch(e){reject(e);}});
 });
}

let conversionSource=null,conversionPicking=false;
async function pickConversionSource(event){
 if(audioExtractBusy||conversionPicking||jfClosing)throw Error("Conversion unavailable");
 conversionPicking=true;try{
  const ru=readInterfaceLanguage("en")==="ru",picked=await dialog.showOpenDialog(home,{title:ru?"Выберите медиафайл":"Choose media file",properties:["openFile"]});
  if(picked.canceled||!picked.filePaths[0])return null;
  const source=fs.realpathSync(picked.filePaths[0]),stat=fs.statSync(source);
  if(!stat.isFile())throw Error("Invalid source");
  const info=await new Promise((resolve,reject)=>require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-show_streams","-show_format","-of","json",source],{env:tvCodecEnv(),timeout:30000,maxBuffer:4*1024*1024},(error,stdout)=>{if(error)return reject(Error("Unable to inspect media tracks"));try{resolve(JSON.parse(stdout));}catch(e){reject(e);}}));
  if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Player unavailable");
  const tracks=(info.streams||[]).filter(st=>Number.isInteger(st.index)&&["video","audio","subtitle"].includes(st.codec_type)&&!st.disposition?.attached_pic).map(st=>({index:st.index,type:st.codec_type,codec:String(st.codec_name||"").slice(0,40),language:String(st.tags?.language||"").slice(0,40),title:String(st.tags?.title||"").slice(0,160),width:Number(st.width)||0,height:Number(st.height)||0,channels:Number(st.channels)||0,channelLayout:String(st.channel_layout||"").slice(0,120),sampleRate:Number(st.sample_rate)||0,bitDepth:Number(st.bits_per_raw_sample)||Number(st.bits_per_sample)||0,default:Boolean(st.disposition?.default),forced:Boolean(st.disposition?.forced)}));
  if(!tracks.length)throw Error("No media tracks");
  const timecodes=tracks.filter(t=>t.type==="video").map(t=>({index:t.index,...sourceTimecode(info,t.index)}));
  const token=randomBytes(24).toString("hex");conversionSource={token,owner:event.sender.id,source,size:stat.size,mtime:stat.mtimeMs,tracks};return {token,name:path.basename(source),tracks,timecodes};
 }finally{conversionPicking=false;}
}
const conversionTextSubs=new Set(["subrip","srt","ass","ssa","webvtt","mov_text","text","microdvd","sami","subviewer","subviewer1"]);
const conversionMkvSubs=new Set(["subrip","srt","ass","ssa","webvtt","hdmv_pgs_subtitle","dvd_subtitle","dvb_subtitle"]);
function conversionTrackOptions(selection,profile,video,format,options,copy=false){
 const tracks=selection.tracks,find=(type,index)=>{const track=tracks.find(st=>st.type===type&&st.index===index);if(!track)throw Error("Selected track unavailable");return track;};
 const audio=Number(profile.audioTrack??-1),v=Number(profile.videoTrack??-1),subs=Number(profile.subtitleTrack??-2);
 if(![audio,v,subs].every(Number.isInteger))throw Error("Invalid track selection");
 const maps=[],extra=[];
 if(video){
  const track=v===-1||(copy&&v===-3)?tracks.find(st=>st.type==="video"):find("video",v);
  if(!track)throw Error("No video track");if(copy&&v===-3){for(const st of tracks.filter(st=>st.type==="video"))maps.push("-map","0:"+st.index);}else maps.push("-map","0:"+track.index);
 }
 if(audio===-3&&video){for(const st of tracks.filter(st=>st.type==="audio"))maps.push("-map","0:"+st.index);}
 else if(audio!==-2||!video){const track=audio===-1?tracks.find(st=>st.type==="audio"):find("audio",audio);if(track)maps.push("-map","0:"+track.index);else if(!video)throw Error("No audio track");}
 if(video&&subs!==-2){
  const chosen=subs===-3?tracks.filter(st=>st.type==="subtitle"):[find("subtitle",subs)];
  for(const st of chosen){if(!copy&&(format==="mkv"?!conversionMkvSubs.has(st.codec):!["mp4","mov","webm"].includes(format)||!conversionTextSubs.has(st.codec)))throw Error("Subtitle codec incompatible with output format");maps.push("-map","0:"+st.index);}
  if(chosen.length&&!copy)extra.push("-c:s",format==="mkv"?"copy":format==="webm"?"webvtt":"mov_text");
 }
 const rest=[];for(let i=0;i<options.length;i++){if(options[i]==="-map"){i++;continue;}if(options[i]==="-sn")continue;rest.push(options[i]);}
 return [...maps,...rest,...extra];
}
// Historical/professional export profiles: identifiers are distinct from file suffixes.
const historicalConversionProfiles={
 "cinepak": {
  "ext": "avi",
  "muxer": "avi",
  "encoder": "cinepak",
  "codec": "cinepak",
  "pixel": "rgb24",
  "audio": "pcm_s16le",
  "extra": []
 },
 "msvideo1": {
  "ext": "avi",
  "muxer": "avi",
  "encoder": "msvideo1",
  "codec": "msvideo1",
  "pixel": "rgb555le",
  "audio": "pcm_s16le",
  "extra": []
 },
 "qtrle": {
  "ext": "mov",
  "muxer": "mov",
  "encoder": "qtrle",
  "codec": "qtrle",
  "pixel": "rgb24",
  "audio": "pcm_s16le",
  "extra": []
 },
 "rpza": {
  "ext": "mov",
  "muxer": "mov",
  "encoder": "rpza",
  "codec": "rpza",
  "pixel": "rgb555le",
  "audio": "pcm_s16le",
  "extra": []
 },
 "smc": {
  "ext": "mov",
  "muxer": "mov",
  "encoder": "smc",
  "codec": "smc",
  "pixel": "pal8",
  "audio": "pcm_s16le",
  "extra": []
 },
 "rv10": {
  "ext": "rm",
  "muxer": "rm",
  "encoder": "rv10",
  "codec": "rv10",
  "pixel": "yuv420p",
  "audio": "ac3",
  "extra": []
 },
 "rv20": {
  "ext": "rm",
  "muxer": "rm",
  "encoder": "rv20",
  "codec": "rv20",
  "pixel": "yuv420p",
  "audio": "ac3",
  "extra": []
 },
 "wmv2": {
  "ext": "wmv",
  "muxer": "asf",
  "encoder": "wmv2",
  "codec": "wmv2",
  "pixel": "yuv420p",
  "audio": "wmav2",
  "extra": []
 },
 "flv1": {
  "ext": "flv",
  "muxer": "flv",
  "encoder": "flv",
  "codec": "flv1",
  "pixel": "yuv420p",
  "audio": "libmp3lame",
  "extra": []
 },
 "mpeg1": {
  "ext": "mpg",
  "muxer": "mpeg",
  "encoder": "mpeg1video",
  "codec": "mpeg1video",
  "pixel": "yuv420p",
  "audio": "mp2",
  "extra": [
   "-r",
   "25"
  ]
 },
 "mpeg2": {
  "ext": "mpg",
  "muxer": "mpeg",
  "encoder": "mpeg2video",
  "codec": "mpeg2video",
  "pixel": "yuv420p",
  "audio": "mp2",
  "extra": [
   "-r",
   "25"
  ]
 },
 "ffv1": {
  "ext": "mkv",
  "muxer": "matroska",
  "encoder": "ffv1",
  "codec": "ffv1",
  "pixel": "yuv444p",
  "audio": "flac",
  "extra": []
 },
 "huffyuv": {
  "ext": "avi",
  "muxer": "avi",
  "encoder": "huffyuv",
  "codec": "huffyuv",
  "pixel": "yuv422p",
  "audio": "pcm_s16le",
  "extra": []
 },
 "prores": {
  "ext": "mov",
  "muxer": "mov",
  "encoder": "prores",
  "codec": "prores",
  "pixel": "yuv422p10le",
  "audio": "pcm_s16le",
  "extra": [
   "-profile:v",
   "2"
  ]
 },
 "dnxhr": {
  "ext": "mxf",
  "muxer": "mxf",
  "encoder": "dnxhd",
  "codec": "dnxhd",
  "pixel": "yuv422p",
  "audio": "pcm_s16le",
  "extra": [
   "-profile:v",
   "dnxhr_hq"
  ]
 },
 "xdcam60": {
  "ext": "mxf",
  "muxer": "mxf",
  "encoder": "mpeg2video",
  "codec": "mpeg2video",
  "pixel": "yuv422p",
  "audio": "pcm_s24le",
  "extra": [
   "-b:v",
   "50M",
   "-minrate",
   "50M",
   "-maxrate",
   "50M",
   "-bufsize",
   "17825792",
   "-g",
   "15",
   "-bf",
   "2",
   "-flags",
   "+ildct+ilme",
   "-top",
   "1",
   "-profile:v",
   "0",
   "-level:v",
   "2",
   "-r",
   "30000/1001"
  ],
  "filter": "scale=trunc(iw*sar/2)*2:ih,setsar=1,scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=60000/1001,tinterlace=interleave_top",
  "fixtureFrames": 14,
  "verifyAll": true
 },
 "xdcam50": {
  "ext": "mxf",
  "muxer": "mxf",
  "encoder": "mpeg2video",
  "codec": "mpeg2video",
  "pixel": "yuv422p",
  "audio": "pcm_s24le",
  "extra": [
   "-b:v",
   "50M",
   "-minrate",
   "50M",
   "-maxrate",
   "50M",
   "-bufsize",
   "17825792",
   "-g",
   "12",
   "-bf",
   "2",
   "-flags",
   "+ildct+ilme",
   "-top",
   "1",
   "-profile:v",
   "0",
   "-level:v",
   "2",
   "-r",
   "25"
  ],
  "filter": "scale=trunc(iw*sar/2)*2:ih,setsar=1,scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=50,tinterlace=interleave_top",
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "dvntsc": {
  "ext": "dv",
  "muxer": "dv",
  "encoder": "dvvideo",
  "codec": "dvvideo",
  "pixel": "yuv411p",
  "audio": "pcm_s16le",
  "extra": [
   "-r",
   "30000/1001",
   "-ac",
   "2"
  ],
  "filter": "scale=trunc(iw*sar/2)*2:ih,setsar=1,scale=640:480:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=640:480:(ow-iw)/2:(oh-ih)/2,scale=720:480,setsar=8/9",
  "fixtureFrames": 14,
  "verifyAll": true
 },
 "dvpal": {
  "ext": "dv",
  "muxer": "dv",
  "encoder": "dvvideo",
  "codec": "dvvideo",
  "pixel": "yuv420p",
  "audio": "pcm_s16le",
  "extra": [
   "-r",
   "25",
   "-ac",
   "2"
  ],
  "filter": "scale=trunc(iw*sar/2)*2:ih,setsar=1,scale=768:576:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=768:576:(ow-iw)/2:(oh-ih)/2,scale=720:576,setsar=16/15",
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "prores_hq": {
  "ext": "mov",
  "muxer": "mov",
  "encoder": "prores",
  "codec": "prores",
  "pixel": "yuv422p10le",
  "audio": "pcm_s24le",
  "extra": [
   "-profile:v",
   "3"
  ],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "prores_proxy": {
  "ext": "mov",
  "muxer": "mov",
  "encoder": "prores",
  "codec": "prores",
  "pixel": "yuv422p10le",
  "audio": "pcm_s16le",
  "extra": [
   "-profile:v",
   "0"
  ],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "dnxhr_hqx": {
  "ext": "mxf",
  "muxer": "mxf",
  "encoder": "dnxhd",
  "codec": "dnxhd",
  "pixel": "yuv422p10le",
  "audio": "pcm_s24le",
  "extra": [
   "-profile:v",
   "dnxhr_hqx"
  ],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "dnxhr_lb": {
  "ext": "mxf",
  "muxer": "mxf",
  "encoder": "dnxhd",
  "codec": "dnxhd",
  "pixel": "yuv422p",
  "audio": "pcm_s16le",
  "extra": [
   "-profile:v",
   "dnxhr_lb"
  ],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "archive10": {
  "ext": "mkv",
  "muxer": "matroska",
  "encoder": "ffv1",
  "codec": "ffv1",
  "pixel": "yuv422p10le",
  "audio": "pcm_s24le",
  "extra": [
   "-level",
   "3",
   "-slicecrc",
   "1"
  ],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "utvideo": {
  "ext": "avi",
  "muxer": "avi",
  "encoder": "utvideo",
  "codec": "utvideo",
  "pixel": "yuv422p",
  "audio": "pcm_s16le",
  "extra": [],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "magicyuv": {
  "ext": "avi",
  "muxer": "avi",
  "encoder": "magicyuv",
  "codec": "magicyuv",
  "pixel": "yuv422p",
  "audio": "pcm_s16le",
  "extra": [],
  "fixtureFrames": 12,
  "verifyAll": true
 },
 "zmbv": {
  "ext": "avi",
  "muxer": "avi",
  "encoder": "zmbv",
  "codec": "zmbv",
  "pixel": "bgr24",
  "audio": "pcm_s16le",
  "extra": [],
  "fixtureFrames": 12,
  "verifyAll": true
 }
};
function historicalConversionOptions(p,height){
 const filter=p.filter||((height?"scale=-2:min(ih\\,"+height+"),":"")+"pad=ceil(iw/4)*4:ceil(ih/4)*4");
 return ["-map","0:V:0","-map","0:a:0?","-sn","-dn","-map_metadata","-1","-vf",filter,"-pix_fmt",p.pixel,"-c:v",p.encoder,"-c:a",p.audio,"-ar","48000",...p.extra,"-threads","1","-f",p.muxer];
}
// Original DK FLIC writer: fixed RGB332 palette and full indexed frames.
function flicSpec(id){
 if(id==='fli')return {width:320,height:200,magic:0xaf11,delay:7,paletteType:11};
 if(id==='flc')return {width:320,height:240,magic:0xaf12,delay:100,paletteType:4};
 throw Error('Unknown FLIC variant');
}
function flicInputOptions(id,track='0:V:0'){
 const {width:w,height:h}=flicSpec(id);
 return ['-map',track,'-an','-sn','-dn','-vf',`fps=10,scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1`,'-pix_fmt','rgb24','-c:v','rawvideo','-threads','1','-f','rawvideo','pipe:1'];
}
async function writeFlic(id,stream,destination,check=()=>{},progress=()=>{}){
 const {width:w,height:h,magic,delay,paletteType}=flicSpec(id),pixels=w*h,raw=Buffer.alloc(pixels*3),indexed=Buffer.alloc(pixels);
 const palette=Buffer.alloc(6+2+2+768);palette.writeUInt32LE(palette.length,0);palette.writeUInt16LE(paletteType,4);palette.writeUInt16LE(1,6);
 const max=paletteType===11?63:255;
 for(let i=0;i<256;i++){
  palette[10+3*i]=Math.round((i>>5)*max/7);palette[11+3*i]=Math.round(((i>>2)&7)*max/7);palette[12+3*i]=Math.round((i&3)*max/3);
 }
 const copy=Buffer.alloc(6);copy.writeUInt32LE(6+pixels,0);copy.writeUInt16LE(16,4);
 const file=await require('node:fs/promises').open(destination,'wx');let count=0,size=128,used=0,second=0;
 async function append(buf,offset){let done=0;while(done<buf.length){const {bytesWritten}=await file.write(buf,done,buf.length-done,offset+done);if(!bytesWritten)throw Error('FLIC write failed');done+=bytesWritten;}}
 try{
  await append(Buffer.alloc(128),0);
  for await(const chunk of stream){
   let pos=0;while(pos<chunk.length){check();const n=Math.min(raw.length-used,chunk.length-pos);chunk.copy(raw,used,pos,pos+n);used+=n;pos+=n;
    if(used!==raw.length)continue;
    if(count===65535)throw Error('FLIC frame limit reached (65535 frames)');
    for(let i=0,j=0;i<pixels;i++,j+=3)indexed[i]=(raw[j]&224)|((raw[j+1]&224)>>3)|(raw[j+2]>>6);
    const frame=Buffer.alloc(16);const length=16+copy.length+pixels+(count===0?palette.length:0);
    frame.writeUInt32LE(length,0);frame.writeUInt16LE(0xf1fa,4);frame.writeUInt16LE(count===0?2:1,6);
    if(size+length>0xffffffff)throw Error('FLIC 4 GiB size limit reached');
    if(count===1)second=size;
    await append(frame,size);size+=frame.length;
    if(count===0){await append(palette,size);size+=palette.length;}
    await append(copy,size);size+=copy.length;await append(indexed,size);size+=indexed.length;
    count++;used=0;progress(count/10);
   }
  }
  check();if(used||!count)throw Error('Incomplete or empty FLIC video');
  const header=Buffer.alloc(128);header.writeUInt32LE(size,0);header.writeUInt16LE(magic,4);header.writeUInt16LE(count,6);header.writeUInt16LE(w,8);header.writeUInt16LE(h,10);header.writeUInt16LE(8,12);header.writeUInt16LE(1,14);
  if(id==='fli')header.writeUInt16LE(delay,16);else{header.writeUInt32LE(delay,16);header.writeUInt16LE(1,38);header.writeUInt16LE(1,40);header.writeUInt32LE(128,80);header.writeUInt32LE(second,84);}
  await append(header,0);return {count,size};
 }finally{await file.close();}
}
async function convertFlic(id,source,output,track){
 conversionCheck();
 const child=spawn(tvDecoder(),["-hide_banner","-loglevel","error","-nostdin","-protocol_whitelist","file","-i",source,...flicInputOptions(id,track)],{env:tvCodecEnv(),stdio:["ignore","pipe","pipe"],shell:false});
 audioExtractChild=child;let errors="";
 child.stderr.on("data",buf=>{errors=(errors+String(buf)).slice(-1800);});
 const done=new Promise(resolve=>{child.once("error",error=>resolve({error}));child.once("close",code=>resolve({code}));});
 try{
  await writeFlic(id,child.stdout,output,conversionCheck,seconds=>{if(conversionJob)conversionJob.seconds=seconds;});
  const result=await done;if(result.error||result.code!==0)throw Error("FLIC source decoding failed: "+(errors||result.error?.message||result.code));
  conversionCheck();
 }catch(error){try{child.kill("SIGKILL");}catch(_){}await done;throw error;}
}
async function historicalConversionAvailability(){
 const [enc,mux,dec,demux]=await Promise.all(["-encoders","-muxers","-decoders","-demuxers"].map(flag=>castExec(tvDecoder(),["-hide_banner",flag])));
 const codecNames=txt=>new Set(txt.split(/\r?\n/).map(line=>/^\s*[VAS][A-Z.]{5}\s+([\w-]+)\s/.exec(line)?.[1]).filter(Boolean));
 const encoders=codecNames(enc),decoders=codecNames(dec),muxers=new Set(mux.split(/\r?\n/).flatMap(line=>(/^\s*(?:DE|E)\s+(\S+)\s/.exec(line)?.[1]||"").split(",")));
 const available=Object.entries(historicalConversionProfiles).filter(([,p])=>encoders.has(p.encoder)&&encoders.has(p.audio)&&decoders.has(p.codec==="flv1"?"flv":p.codec)&&muxers.has(p.muxer)).map(([id])=>id);
 if(encoders.has("rawvideo")&&muxers.has("rawvideo")&&decoders.has("flic")&&/^\s*D\s+flic\s/m.test(demux))available.push("fli","flc");
 return available;
}
async function extractAudio(event,format,profile={},id){
 const batch=profile?.batch===true,copy=profile?.copy===true;
 const formats={mp3:["libmp3lame","mp3",["-b:a","192k"]],flac:["flac","flac",[]],aac:["aac","adts",["-b:a","192k"]],wav:["pcm_s16le","wav",[]]};
 const videoFormats={
 mp4:["mp4",["-c:v","libx264","-preset","fast","-crf","23","-c:a","aac","-b:a","192k","-movflags","+faststart"]],
 mkv:["matroska",["-c:v","libx264","-preset","fast","-crf","23","-c:a","aac","-b:a","192k"]],
 webm:["webm",["-c:v","libvpx-vp9","-crf","32","-b:v","0","-c:a","libopus","-b:a","128k"]],
 avi:["avi",["-c:v","mpeg4","-q:v","4","-c:a","libmp3lame","-b:a","192k"]],
 mov:["mov",["-c:v","libx264","-preset","fast","-crf","23","-c:a","aac","-b:a","192k","-movflags","+faststart"]],
 ts:["mpegts",["-c:v","libx264","-preset","fast","-crf","23","-c:a","aac","-b:a","192k"]]
 };
 const flic=["fli","flc"].includes(format);
 const historical=Object.hasOwn(historicalConversionProfiles,format)?historicalConversionProfiles[format]:null;
 const outputExt=historical?.ext||format;
 const video=flic||!!historical||Object.hasOwn(videoFormats,format);
 const timecodeSupported=!copy&&video&&["mov","mxf"].includes(historical?.muxer||(Object.hasOwn(videoFormats,format)?videoFormats[format][0]:null));
 const professionalAudioMode=String(profile?.professionalAudioMode??"default"),professionalAudioDepth=Number(profile?.professionalAudioDepth??24);
 const professionalAudioSupported=timecodeSupported||(!copy&&video&&(historical?.muxer==="matroska"||format==="mkv"));
 if(!["default","preserve","mono"].includes(professionalAudioMode)||![16,24].includes(professionalAudioDepth)||(!professionalAudioSupported&&professionalAudioMode!=="default"))throw Error("Invalid professional audio configuration");
 const professionalAudio=professionalAudioMode!=="default";
 const timecodeMode=String(profile?.timecodeMode??"skip"),customTimecode=String(profile?.customTimecode??"");
 if(!["preserve","set","skip"].includes(timecodeMode)||customTimecode.length>11||(!timecodeSupported&&timecodeMode!=="skip"))throw Error("Invalid timecode configuration");
 const fixedTimecodeRate=format==="xdcam60"?"30000/1001":format==="xdcam50"?"25/1":null;
 if((flic||historical)&&copy)throw Error("Historical presets require re-encoding");
 if(copy&&!video)throw Error("Stream copy is available in video conversion");
 const height=Number(profile?.height??0),quality=String(profile?.quality??"standard"),bitrate=Number(profile?.bitrate??0);
 if(![0,480,720,1080,1440,2160].includes(height)||!["high","standard","small"].includes(quality)||![0,64,96,128,192,256,320].includes(bitrate))throw Error("Invalid conversion profile");
 if((!video&&!Object.hasOwn(formats,format))||audioExtractBusy||conversionPicking||jfClosing)throw Error("Conversion unavailable");
 conversionBegin(event,id);audioExtractBusy=true;let folder=null;
 try{
  fs.accessSync(tvDecoder(),fs.constants.X_OK);
  if((flic||historical)&&!(await historicalConversionAvailability()).includes(format))throw Error("Selected encoder, decoder or container is unavailable in the installed codec bundle");
  const ru=readInterfaceLanguage("en")==="ru";
  let selection=null;
  if(!batch&&profile.sourceToken){const selected=conversionSource;if(!selected||selected.owner!==event.sender.id||selected.token!==profile.sourceToken)throw Error("Choose the media file again");const st=fs.statSync(selected.source);if(st.size!==selected.size||st.mtimeMs!==selected.mtime)throw Error("Source changed; choose the file again");selection=selected;}
  const input=selection?{canceled:false,filePaths:[selection.source]}:await dialog.showOpenDialog(home,{title:batch?(ru?"Выберите медиафайлы":"Choose media files"):(ru?"Выберите исходный медиафайл":"Choose source media"),properties:batch?["openFile","multiSelections"]:["openFile"]});
  if(input.canceled||!input.filePaths.length)return {cancelled:true};
  let jobs=[];
  if(batch){
   const picked=await dialog.showOpenDialog(home,{title:ru?"Выберите папку назначения":"Choose output folder",properties:["openDirectory","createDirectory"]});
   if(picked.canceled||!picked.filePaths[0])return {cancelled:true};
   const target=fs.realpathSync(picked.filePaths[0]);
   const planned=new Set();
   for(const source of [...new Set(input.filePaths)]){
    const base=path.parse(source).name+(copy?"-remuxed":video?"-converted":"-audio");
    let dest=path.join(target,base+"."+outputExt),n=2;
    while(planned.has(dest)||fs.existsSync(dest))dest=path.join(target,base+"-"+n++ +"."+outputExt);
    planned.add(dest);jobs.push({source,dest});
   }
  }else{
   const source=fs.realpathSync(input.filePaths[0]);if(!fs.statSync(source).isFile())throw Error("Invalid source");
   const save=await dialog.showSaveDialog(home,{title:video?(ru?"Сохранить преобразованное видео":"Save converted video"):(ru?"Сохранить звуковой файл":"Save extracted audio"),defaultPath:path.join(path.dirname(source),path.parse(source).name+(copy?"-remuxed.":video?"-converted.":"-audio.")+outputExt),filters:[{name:outputExt.toUpperCase(),extensions:[outputExt]}]});
   if(save.canceled||!save.filePath)return {cancelled:true};
   const dest=path.extname(save.filePath).toLowerCase()==="."+outputExt?save.filePath:save.filePath+"."+outputExt;
   if(fs.existsSync(dest))throw Error("Choose a new output filename");
   jobs=[{source,dest}];
  }
  if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Player unavailable");
  let options;
  const applyBitrate=args=>{const result=[...args],at=result.indexOf("-b:a");if(bitrate&&at>=0)result[at+1]=bitrate+"k";return result;};
  if(flic){options=[];}
  else if(historical){options=historicalConversionOptions(historical,height);}
  else if(video){
   const [muxer,defaults]=videoFormats[format],args=applyBitrate(defaults);
   const crf=args.indexOf("-crf"),q=args.indexOf("-q:v");
   if(crf>=0)args[crf+1]=String((format==="webm"?{high:22,standard:32,small:40}:{high:18,standard:23,small:30})[quality]);
   if(q>=0)args[q+1]=String({high:2,standard:4,small:8}[quality]);
   const filter=(height?"scale=-2:min(ih\\,"+height+"),":"")+"pad=ceil(iw/2)*2:ceil(ih/2)*2";
   options=["-map","0:V:0","-map","0:a:0?","-sn","-dn","-map_metadata","-1","-vf",filter,"-pix_fmt","yuv420p",...args,"-f",muxer];
  }else{const [codec,muxer,args]=formats[format];options=["-map","0:a:0","-vn","-sn","-dn","-map_metadata","-1","-c:a",codec,...applyBitrate(args),"-f",muxer];}
  if(copy){const muxer=videoFormats[format][0];options=["-map","0:V:0","-map","0:a?","-map","0:s?","-c","copy","-map_metadata","0","-map_chapters","0",...(["mp4","mov"].includes(format)?["-movflags","+faststart"]:[]),"-f",muxer];}
  let flicTrack="0:V:0";
  if(flic&&selection){const index=Number(profile.videoTrack??-1),track=index===-1?selection.tracks.find(st=>st.type==="video"):selection.tracks.find(st=>st.type==="video"&&st.index===index);if(!track)throw Error("No selected video track");flicTrack="0:"+track.index;}
  if(selection&&!flic){if(historical?.muxer==="dv"&&Number(profile.audioTrack)===-3)throw Error("DV preset accepts a single stereo audio track");options=conversionTrackOptions(selection,profile,video,format,options,copy);}
  const results=[];
  for(const [index,job] of jobs.entries()){
   if(jfClosing||conversionJob.cancelled)break;
   conversionStage(index+1,jobs.length);
   try{
    const source=fs.realpathSync(job.source),dest=job.dest;
    if(!fs.statSync(source).isFile()||fs.existsSync(dest))throw Error("Invalid source or destination");
    folder=fs.mkdtempSync(path.join(path.dirname(dest),".dk-media-convert-"));
    const output=path.join(folder,"output."+outputExt);
    const duration=await conversionDuration(source);conversionCheck();conversionJob.duration=duration>0?duration:0;
    let timecodePlan=null,audioPlan=null,jobOptions=options;
    if(professionalAudio||(timecodeSupported&&timecodeMode!=="skip")){
     const info=await conversionTimecodeProbe(source);conversionCheck();
     if(timecodeSupported&&timecodeMode!=="skip")timecodePlan=planStartTimecode(info,selection?Number(profile.videoTrack??-1):-1,timecodeMode,customTimecode,fixedTimecodeRate);
     if(professionalAudio){
      audioPlan=professionalAudioPlan(info,professionalAudioMode,selection?Number(profile.audioTrack??-1):-3,professionalAudioDepth);
      jobOptions=professionalAudioOptions(options,audioPlan);
     }
    }
    if(flic)await convertFlic(format,source,output,flicTrack);
    else await conversionRun(["-protocol_whitelist","file","-i",source,...jobOptions,...(timecodePlan?["-timecode",timecodePlan.value]:[]),output]);
    conversionCheck();const bytes=fs.statSync(output).size;if(!bytes)throw Error("No media output");
    // Verify that a new historical export can actually decode before publishing it.
    if(flic||historical||audioPlan){await conversionRun(["-xerror","-abort_on","empty_output","-protocol_whitelist","file","-i",output,"-map","0:V:0",...(flic||historical?.verifyAll||audioPlan?[]:["-frames:v","1"]),...(historical?.verifyAll||audioPlan?["-map","0:a?"]:["-an"]),"-f","null","-"]);conversionCheck();}
    const outputProbe=timecodePlan||audioPlan?await conversionTimecodeProbe(output):null;
    const verifiedTimecode=timecodePlan?verifyStartTimecode(outputProbe,timecodePlan):null;
    const verifiedAudio=audioPlan?verifyProfessionalAudio(outputProbe,audioPlan):null;conversionCheck();
    fs.linkSync(output,dest);results.push({name:path.basename(dest),bytes,ok:true,timecode:verifiedTimecode,audio:verifiedAudio});
   }catch(error){if(conversionJob.cancelled)break;if(!batch)throw error;results.push({name:path.basename(job.source),ok:false,error:String(error?.message||error).slice(0,500)});}
   finally{audioExtractChild=null;if(folder)try{fs.rmSync(folder,{recursive:true,force:true});}catch(_){}folder=null;}
  }
  if(conversionJob.cancelled)return {cancelled:true,batch,results,total:jobs.length};
  return batch?{batch:true,results,total:jobs.length}:results[0];
 }finally{audioExtractChild=null;audioExtractBusy=false;conversionJob=null;if(folder)try{fs.rmSync(folder,{recursive:true,force:true});}catch(_){}}
}
let editSelection=null;
const editInputFormats="mov,matroska,webm,avi,asf,mpeg,mpegts,flv,ogg,mxf,rm,dv,mp3,wav,flac";
async function pickEditFiles(event,mode){
 if(!["trim","join"].includes(mode)||audioExtractBusy||jfClosing)throw Error("Editing unavailable");
 const ru=readInterfaceLanguage("en")==="ru";
 const picked=await dialog.showOpenDialog(home,{title:mode==="trim"?(ru?"Выберите видео":"Choose video"):(ru?"Выберите видеоклипы":"Choose video clips"),properties:mode==="trim"?["openFile"]:["openFile","multiSelections"]});
 if(picked.canceled||!picked.filePaths.length)return null;
 if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Player unavailable");
 const files=picked.filePaths.map(p=>fs.realpathSync(p));
 if(files.some(p=>!fs.statSync(p).isFile()))throw Error("Invalid source");
 const token=randomBytes(24).toString("hex");
 editSelection={owner:event.sender.id,token,mode,files};
 return {token,files:files.map((p,i)=>({id:i,name:path.basename(p)}))};
}
function editProbe(file){
 return new Promise((resolve,reject)=>{
  audioExtractChild=require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-format_whitelist",editInputFormats,"-show_streams","-show_data_hash","sha256","-show_format","-of","json",file],{env:tvCodecEnv(),timeout:30000,maxBuffer:4*1024*1024},(error,stdout)=>{
   if(error)return reject(Error("Cannot inspect source media"));
   try{const data=JSON.parse(stdout);if(!data.streams?.some(x=>x.codec_type==="video"&&!x.disposition?.attached_pic))throw Error("No video stream");resolve(data);}catch(e){reject(e);}
  });
 });
}
async function editMedia(event,token,order,opts,id){
 const selection=editSelection;
 if(!selection||selection.owner!==event.sender.id||selection.token!==token||audioExtractBusy||jfClosing)throw Error("Choose source files first");
 const mode=selection.mode,copy=opts?.copy===true,start=Number(opts?.start),end=Number(opts?.end),height=Number(opts?.height??1080),fps=Number(opts?.fps??24);
 if(!Array.isArray(order)||order.length!==selection.files.length||new Set(order).size!==order.length||order.some(i=>!Number.isInteger(i)||i<0||i>=selection.files.length))throw Error("Invalid clip order");
 if(mode==="trim"&&(order.length!==1||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start))throw Error("Invalid trim interval");
 if(mode==="join"&&(order.length<2||![480,720,1080,2160].includes(height)||![24,25,30,50,60].includes(fps)))throw Error("Invalid join settings");
 const files=order.map(i=>selection.files[i]);conversionBegin(event,id);audioExtractBusy=true;let folder=null;
 try{
  fs.accessSync(tvDecoder(),fs.constants.X_OK);
  const ru=readInterfaceLanguage("en")==="ru",format=copy?"mkv":"mp4";
  const picked=await dialog.showSaveDialog(home,{title:ru?"Сохранить видео":"Save edited video",defaultPath:path.join(path.dirname(files[0]),path.parse(files[0]).name+(mode==="trim"?"-trimmed.":"-joined.")+format),filters:[{name:format.toUpperCase(),extensions:[format]}]});
  if(picked.canceled||!picked.filePath)return {cancelled:true};
  if(!onlyPlayer(event)||activePage!=="player"||jfClosing)throw Error("Player unavailable");
  const dest=path.extname(picked.filePath).toLowerCase()==="."+format?picked.filePath:picked.filePath+"."+format;
  if(fs.existsSync(dest))throw Error("Choose a new output filename");
  folder=fs.mkdtempSync(path.join(path.dirname(dest),".dk-media-edit-"));
  const output=path.join(folder,"output."+format),inputArgs=file=>["-protocol_whitelist","file","-format_whitelist",editInputFormats,"-i",file];
  const maps=["-map","0:V:0","-map","0:a:0?","-sn","-dn","-map_metadata","-1","-map_chapters","-1"];
  const encode=["-c:v","libx264","-preset","fast","-crf","23","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k"];
  if(mode==="trim"){
   conversionStage(1,1,end-start);
   const info=await editProbe(files[0]),duration=Number(info.format?.duration);conversionCheck();
   if(Number.isFinite(duration)&&(start>=duration||end>duration+0.05))throw Error("Trim interval exceeds source duration");
   await conversionRun([...(copy?["-ss",String(start)]:[]),...inputArgs(files[0]),...(!copy?["-ss",String(start)]:[]),"-t",String(end-start),...maps,...(copy?["-c","copy","-avoid_negative_ts","make_zero"]:["-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2",...encode,"-movflags","+faststart"]),"-f",copy?"matroska":"mp4",output]);
  }else{
   const clips=[];
   let signature=null,totalDuration=0,knownDuration=true;
   for(let i=0;i<files.length;i++){
    conversionStage(i+1,files.length+1);
    const file=files[i],info=await editProbe(file),name="clip-"+String(i).padStart(5,"0")+(copy?".mkv":".mp4"),clip=path.join(folder,name);
    conversionCheck();const duration=Number(info.format?.duration);if(Number.isFinite(duration)&&duration>0){conversionJob.duration=duration;totalDuration+=duration;}else knownDuration=false;
    if(copy){
     const fields=["codec_type","codec_name","codec_tag_string","profile","level","width","height","pix_fmt","sample_aspect_ratio","time_base","sample_fmt","sample_rate","channels","channel_layout","extradata_hash"];
     const sig=JSON.stringify(info.streams.map(st=>fields.map(k=>st[k]??null)));
     if(signature!==null&&sig!==signature)throw Error("Clip streams differ; use re-encoding mode");
     signature=sig;fs.symlinkSync(file,clip);
    }else{
     const w=Math.round(height*16/9/2)*2,hasAudio=info.streams.some(x=>x.codec_type==="audio");
     const filter="scale="+w+":"+height+":force_original_aspect_ratio=decrease:force_divisible_by=2,pad="+w+":"+height+":(ow-iw)/2:(oh-ih)/2,setsar=1,fps="+fps;
     await conversionRun([...inputArgs(file),...(!hasAudio?["-f","lavfi","-i","anullsrc=r=48000:cl=stereo"]:[]),"-map","0:V:0","-map",hasAudio?"0:a:0":"1:a:0","-sn","-dn","-map_metadata","-1","-map_chapters","-1","-vf",filter,"-af","apad","-shortest",...encode,"-ar","48000","-ac","2","-f","mp4",clip]);
    }
    clips.push(name);
   }
   conversionStage(files.length+1,files.length+1,knownDuration?totalDuration:0);
   const list=path.join(folder,"clips.txt");fs.writeFileSync(list,clips.map(n=>"file '"+n+"'").join("\n")+"\n",{flag:"wx"});
   await conversionRun(["-f","concat","-safe","1","-protocol_whitelist","file","-i",list,...maps,"-c","copy",...(!copy?["-movflags","+faststart"]:[]),"-f",copy?"matroska":"mp4",output]);
  }
  conversionCheck();const bytes=fs.statSync(output).size;if(!bytes)throw Error("No output");
  fs.linkSync(output,dest);return {name:path.basename(dest),bytes};
 }catch(error){if(conversionJob?.cancelled)return {cancelled:true};throw error;}finally{audioExtractChild=null;audioExtractBusy=false;conversionJob=null;if(folder)try{fs.rmSync(folder,{recursive:true,force:true});}catch(_){}}
}

// Studio sources are granted only by the native file chooser. Tokens are session-only.
const studioSources=new Map();
function studioProbe(file){
 return new Promise((resolve,reject)=>require("node:child_process").execFile(path.join(app.getAppPath(),"bin","ffprobe"),["-v","error","-protocol_whitelist","file","-format_whitelist",editInputFormats,"-show_entries","format=duration:stream=codec_type:stream_disposition=attached_pic","-of","json",file],{env:tvCodecEnv(),timeout:15000,maxBuffer:262144},(error,stdout)=>{
  if(error)return reject(Error("Cannot inspect Studio source"));try{const data=JSON.parse(stdout),duration=Number(data.format?.duration),video=data.streams?.some(x=>x.codec_type==="video"&&!x.disposition?.attached_pic),audio=data.streams?.some(x=>x.codec_type==="audio");if(!Number.isFinite(duration)||duration<=0||duration>86400||!video&&!audio)throw Error("Unsupported source");resolve({duration,video:!!video,audio:!!audio});}catch(e){reject(e);}
 }));
}
const studioSame=(a,b)=>a.isFile()&&b.isFile()&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs&&a.ino===b.ino&&a.dev===b.dev;
async function studioPick(event,multiple){
 if(audioExtractBusy||jfClosing)throw Error("Studio media selection unavailable");
 const chosen=await dialog.showOpenDialog(home,{title:"Choose Studio source media",properties:multiple?["openFile","multiSelections"]:["openFile"]});
 if(chosen.canceled)return [];
 if(!allowed(event)||activePage!=="library"||jfClosing)throw Error("Studio unavailable");
 const rows=[];
 for(const raw of chosen.filePaths.slice(0,24)){
  try{const file=await fs.promises.realpath(raw),stat=await fs.promises.stat(file);if(!stat.isFile())continue;const info=await studioProbe(file);if(!studioSame(stat,await fs.promises.stat(file)))continue;
   const token=randomBytes(24).toString("hex");studioSources.set(token,{owner:event.sender.id,file,stat,...info});while(studioSources.size>512)studioSources.delete(studioSources.keys().next().value);
   rows.push({token,name:path.basename(file),size:stat.size,...info});
  }catch(_){rows.push({name:path.basename(raw),error:"Unsupported or unavailable media"});}
 }return rows;
}
function studioPlan(clips,settings,owner){
 if(!Array.isArray(clips)||!clips.length||clips.length>16)throw Error("Render requires 1 to 16 enabled clips");
 const height=Number(settings?.height),fps=Number(settings?.fps),crf=Number(settings?.crf);
 if(![480,720,1080,2160].includes(height)||![24,25,30,50,60].includes(fps)||![18,23,28].includes(crf))throw Error("Invalid render settings");
 const width=Math.round(height*16/9/2)*2;
 const rows=clips.map((c,i)=>{
  const src=studioSources.get(c.token),start=Number(c.start),begin=Number(c.in),end=Number(c.out),gain=Number(c.gain);
  if(!src||src.owner!==owner||!["video","audio"].includes(c.track)||![1,2].includes(c.lane)||!Number.isFinite(start)||start<0||!Number.isFinite(begin)||begin<0||!Number.isFinite(end)||end-begin<1/fps||end>src.duration+.05||!Number.isFinite(gain)||gain<0||gain>2||c.track==="video"&&!src.video||c.track==="audio"&&!src.audio)throw Error("Relink and validate every enabled source and its trim range");
  const length=end-begin,fades={};for(const key of ["videoFadeIn","videoFadeOut","audioFadeIn","audioFadeOut"]){const v=Number(c[key]??0);if(!Number.isFinite(v)||v<0||v>length+1e-6)throw Error("Invalid clip fade duration");fades[key]=Math.min(length,v);}
  for(const prefix of ["video","audio"])if(fades[prefix+"FadeIn"]+fades[prefix+"FadeOut"]>length+1e-6)throw Error("Clip fades exceed the trim duration");
  return {...c,...fades,src,i,start,begin,length,gain,mute:c.mute===true};
 });
 const duration=Math.max(...rows.map(c=>c.start+c.length));if(duration>7200||duration<=0)throw Error("Timeline export is limited to two hours");
 if(!rows.some(c=>c.track==="video"))throw Error("Add at least one enabled video clip");
 return {rows,width,height,fps,crf,duration};
}
async function studioRender(event,clips,settings,id){
 if(audioExtractBusy||jfClosing)throw Error("Another export is running");
 const plan=studioPlan(clips,settings,event.sender.id);
 conversionBegin(event,id);audioExtractBusy=true;let folder=null;
 try{
  const {rows,width,height,fps,crf,duration}=plan;
  for(const c of rows)if(!studioSame(c.src.stat,await fs.promises.stat(c.src.file)))throw Error("A source changed; relink it");
  const picked=await dialog.showSaveDialog(home,{title:"Export DK Studio timeline",defaultPath:path.join(app.getPath("videos"),"DK-Studio-Timeline.mp4"),filters:[{name:"MP4 video",extensions:["mp4"]}]});
  if(picked.canceled||!picked.filePath)return {cancelled:true};
  if(!allowed(event)||activePage!=="library"||jfClosing)throw Error("Studio unavailable");
  const dest=path.extname(picked.filePath).toLowerCase()===".mp4"?picked.filePath:picked.filePath+".mp4";
  if(fs.existsSync(dest))throw Error("Choose a new output filename");
  folder=fs.mkdtempSync(path.join(path.dirname(dest),".dk-studio-render-"));const output=path.join(folder,"output.mp4");
  const num=v=>Number(v.toFixed(6)).toString(),total=num(duration),graph=[],inputs=[];
  for(const c of rows){
   if(!studioSame(c.src.stat,await fs.promises.stat(c.src.file)))throw Error("A source changed; relink it");
   inputs.push("-threads","1","-ss",num(c.begin),"-protocol_whitelist","file","-format_whitelist",editInputFormats,"-i",c.src.file);
  }
  graph.push("color=c=black:s="+width+"x"+height+":r="+fps+":d="+total+"[base]");
  let last="base",step=0;const audio=[];
  const fadeFilters=(c,prefix,filter)=>{const fi=c[prefix+"FadeIn"],fo=c[prefix+"FadeOut"];return (fi>=.000001?","+filter+"=t=in:st=0:d="+num(fi):"")+(fo>=.000001?","+filter+"=t=out:st="+num(Math.max(0,c.length-fo))+":d="+num(fo):"");};
  for(const c of rows.filter(c=>c.track==="video").sort((a,b)=>a.lane-b.lane||a.i-b.i)){
   const tag="v"+c.i,next="layer"+(++step);
   graph.push("["+c.i+":V:0]trim=duration="+num(c.length)+",setpts=PTS-STARTPTS,fps="+fps+",scale="+width+":"+height+":force_original_aspect_ratio=decrease:force_divisible_by=2,pad="+width+":"+height+":(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p"+fadeFilters(c,"video","fade")+",setpts=PTS+"+num(c.start)+"/TB["+tag+"]");
   graph.push("["+last+"]["+tag+"]overlay=eof_action=pass:repeatlast=0:enable='gte(t,"+num(c.start)+")*lt(t,"+num(c.start+c.length)+")'["+next+"]");last=next;
  }
  for(const c of rows){if(c.mute||!c.src.audio||c.gain===0)continue;const tag="a"+c.i;
   graph.push("["+c.i+":a:0]atrim=duration="+num(c.length)+",asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume="+num(c.gain)+fadeFilters(c,"audio","afade")+",adelay="+Math.round(c.start*1000)+":all=1,apad,atrim=duration="+total+"["+tag+"]");audio.push("["+tag+"]");
  }
  if(audio.length)graph.push(audio.join("")+"amix=inputs="+audio.length+":duration=longest:normalize=0,alimiter=limit=0.95,atrim=duration="+total+"[mix]");
  else graph.push("anullsrc=r=48000:cl=stereo,atrim=duration="+total+"[mix]");
  conversionStage(1,2,duration);
  await conversionRun([...inputs,"-filter_complex_threads","2","-filter_complex",graph.join(";"),"-map","["+last+"]","-map","[mix]","-t",total,"-c:v","libx264","-threads","2","-preset","fast","-crf",String(crf),"-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-ar","48000","-ac","2","-movflags","+faststart","-f","mp4",output]);
  conversionStage(2,2,duration);
  const verified=await studioProbe(output);conversionCheck();
  if(!verified.video||!verified.audio||Math.abs(verified.duration-duration)>Math.max(.3,2/fps))throw Error("Export failed duration or stream verification");
  for(const c of rows)if(!studioSame(c.src.stat,await fs.promises.stat(c.src.file)))throw Error("A source changed during export");
  const bytes=fs.statSync(output).size;if(!bytes)throw Error("Empty output");fs.linkSync(output,dest);return {name:path.basename(dest),bytes,duration:verified.duration};
 }catch(e){if(conversionJob?.cancelled)return {cancelled:true};throw e;}
 finally{audioExtractChild=null;audioExtractBusy=false;conversionJob=null;if(folder)try{fs.rmSync(folder,{recursive:true,force:true});}catch(_){}}
}

/* Explicit X11 desktop surface. Never change the system wallpaper or
 * reuse the main video element; closing restores the existing desktop. */
function wallpaperSession(env,platform){
  return platform==="linux"&&Boolean(env.DISPLAY)&&(!env.XDG_SESSION_TYPE||env.XDG_SESSION_TYPE==="x11")&&!env.WAYLAND_DISPLAY;
}
function wallpaperExtension(filename){return /\.(mp4|m4v|webm)$/i.test(filename);}
let wallpaperWindow=null,wallpaperBusy=false,wallpaperGeneration=0;
function stopVideoWallpaper(){
  wallpaperGeneration++;
  const win=wallpaperWindow;wallpaperWindow=null;
  if(win&&!win.isDestroyed())win.destroy();
  return {active:false};
}
async function startVideoWallpaper(){
  if(!wallpaperSession(process.env,process.platform))return {active:false,reason:"session"};
  if(wallpaperBusy)return {active:Boolean(wallpaperWindow),reason:"busy"};
  if(wallpaperWindow&&!wallpaperWindow.isDestroyed())return {active:true,reason:"already"};
  wallpaperBusy=true;
  const generation=++wallpaperGeneration;
  let win=null,timer=null,monitor=null;
  const {BrowserWindow,screen:desktopScreen}=require("electron");
  try{
    const ru=readInterfaceLanguage("en")==="ru";
    const picked=await dialog.showOpenDialog(home,{title:ru?"Выбрать видео для рабочего стола":"Choose a desktop wallpaper video",properties:["openFile"],filters:[{name:ru?"Видео":"Video",extensions:["mp4","m4v","webm"]}]});
    if(generation!==wallpaperGeneration||home.isDestroyed()||picked.canceled||!picked.filePaths.length)return {active:false,reason:"cancelled"};
    const filename=await fs.promises.realpath(picked.filePaths[0]);
    const stat=await fs.promises.stat(filename);
    if(!stat.isFile()||!wallpaperExtension(filename))return {active:false,reason:"format"};
    if(generation!==wallpaperGeneration||home.isDestroyed())return {active:false,reason:"cancelled"};
    const bounds=desktopScreen.getPrimaryDisplay().bounds;
    win=new BrowserWindow({...bounds,type:"desktop",show:false,frame:false,focusable:false,skipTaskbar:true,resizable:false,movable:false,backgroundColor:"#000000",webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,webSecurity:true}});
    wallpaperWindow=win;
    win.setMenu(null);win.setIgnoreMouseEvents(true);win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
    win.webContents.on("will-navigate",event=>event.preventDefault());
    win.webContents.once("render-process-gone",()=>{if(!win.isDestroyed())win.destroy();});
    // A display topology change ends the session rather than covering
    // the wrong monitor or leaving an orphaned desktop surface.
    const topologyChanged=()=>{if(!win.isDestroyed())win.destroy();};
    for(const event of ["display-added","display-removed","display-metrics-changed"])desktopScreen.on(event,topologyChanged);
    win.once("closed",()=>{
      clearInterval(monitor);clearTimeout(timer);
      for(const event of ["display-added","display-removed","display-metrics-changed"])desktopScreen.removeListener(event,topologyChanged);
      if(wallpaperWindow===win)wallpaperWindow=null;
    });
    const videoURL=pathToFileURL(filename).href;
    await Promise.race([
      (async()=>{
        await win.loadFile(path.join(path.dirname(playerFile),"video-wallpaper.html"));
        return win.webContents.executeJavaScript("(async()=>{const v=document.querySelector('video');v.src="+JSON.stringify(videoURL)+";v.muted=true;await v.play();return v.videoWidth>0&&v.videoHeight>0;})()");
      })(),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Wallpaper playback timed out")),12000);})
    ]).then(ok=>{if(!ok)throw Error("No playable video");});
    clearTimeout(timer);
    if(generation!==wallpaperGeneration||win.isDestroyed()||home.isDestroyed())throw Error("Wallpaper cancelled");
    win.showInactive();
    monitor=setInterval(()=>{
      if(win.isDestroyed())return;
      void win.webContents.executeJavaScript("Boolean(document.querySelector('video')?.error)").then(failed=>{if(failed&&!win.isDestroyed())win.destroy();}).catch(()=>{if(!win.isDestroyed())win.destroy();});
    },5000);
    return {active:true};
  }catch(error){
    if(win&&!win.isDestroyed())win.destroy();
    return {active:false,reason:generation!==wallpaperGeneration?"cancelled":"playback"};
  }finally{clearTimeout(timer);wallpaperBusy=false;}
}


/* Same-user playback control. No HTTP listener, no LAN exposure and no
 * arbitrary media path, filesystem, renderer script or shell command. */
function validateRemoteCommand(value){
  if(!value||typeof value!=="object"||Array.isArray(value)||typeof value.command!=="string")return null;
  const command=value.command;
  if(["status","play","pause","toggle","stop","next","previous","mute"].includes(command)&&Object.keys(value).length===1)return {command};
  if(Object.keys(value).length!==2||typeof value.value!=="number"||!Number.isFinite(value.value))return null;
  if(command==="volume"&&Number.isInteger(value.value)&&value.value>=0&&value.value<=200)return {command,value:value.value};
  if(command==="seek"&&value.value>=0&&value.value<=864000)return {command,value:value.value};
  if(command==="rate"&&[.25,.5,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3].includes(value.value))return {command,value:value.value};
  if(command==="seek-fraction"&&value.value>=0&&value.value<1)return {command,value:value.value};
  if(command==="seek-relative"&&Math.abs(value.value)<=864000)return {command,value:value.value};
  if(command==="seek-relative-fraction"&&Math.abs(value.value)<=1)return {command,value:value.value};
  return null;
}
let remoteControlServer=null,remoteControlPath=null;
const remoteControlClients=new Set(),remoteControlPending=new Map();
function stopRemoteControl(){
  const server=remoteControlServer,filename=remoteControlPath;
  remoteControlServer=null;remoteControlPath=null;
  for(const socket of remoteControlClients)socket.destroy();
  for(const task of remoteControlPending.values()){clearTimeout(task.timer);task.resolve({ok:false,error:"closed"});}
  remoteControlPending.clear();
  if(server)try{server.close();}catch(_){}
  if(filename)try{const stat=fs.lstatSync(filename);if(stat.isSocket()&&stat.uid===process.getuid())fs.unlinkSync(filename);}catch(_){}
}
function remoteDispatch(command){
  if(!installedWindow()||playerLoading)return Promise.resolve(command.command==="status"?{ok:true,state:"idle"}:{ok:false,error:"player-not-ready"});
  if(remoteControlPending.size>=8)return Promise.resolve({ok:false,error:"busy"});
  const id=randomBytes(16).toString("hex");
  return new Promise(resolve=>{
    const timer=setTimeout(()=>{remoteControlPending.delete(id);resolve({ok:false,error:"timeout"});},3000);
    remoteControlPending.set(id,{resolve,timer});
    try{player.webContents.send("dk-library:remote-command",{id,...command});}
    catch(_){clearTimeout(timer);remoteControlPending.delete(id);resolve({ok:false,error:"player-not-ready"});}
  });
}

/* Optional OS-wide media-key control. These keys are deliberately opt-in:
 * registering them globally can otherwise take Play/Next/Previous away from
 * another media application. The callbacks reuse the same bounded playback
 * command bridge as the local control socket. */
const globalMediaKeyDefinitions=Object.freeze([
  ["MediaPlayPause","toggle"],
  ["MediaStop","stop"],
  ["MediaPreviousTrack","previous"],
  ["MediaNextTrack","next"]
]);
const globalMediaKeysFile=()=>path.join(app.getPath("userData"),"global-media-keys-v1.json");
let globalMediaRegistered=new Set();
function readGlobalMediaKeysEnabled(){
  try{return JSON.parse(fs.readFileSync(globalMediaKeysFile(),"utf8"))?.enabled===true;}catch(_){return false;}
}
function writeGlobalMediaKeysEnabled(enabled){
  const file=globalMediaKeysFile(),temp=file+".tmp";
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(temp,JSON.stringify({enabled:enabled===true}),{mode:0o600});
  fs.renameSync(temp,file);
}
function stopGlobalMediaKeys(){
  for(const accelerator of globalMediaRegistered){
    try{globalShortcut.unregister(accelerator);}catch(_){}
  }
  globalMediaRegistered.clear();
}
function applyGlobalMediaKeys(enabled){
  stopGlobalMediaKeys();
  if(enabled===true&&app.isReady()){
    for(const [accelerator,command] of globalMediaKeyDefinitions){
      try{
        if(globalShortcut.register(accelerator,()=>{void remoteDispatch({command}).catch(()=>{});}))
          globalMediaRegistered.add(accelerator);
      }catch(_){}
    }
  }
  return {enabled:enabled===true,registered:Array.from(globalMediaRegistered)};
}
function startRemoteControl(){
  if(process.platform!=="linux"||remoteControlServer||!process.env.XDG_RUNTIME_DIR)return;
  try{
    const root=process.env.XDG_RUNTIME_DIR,uid=process.getuid();
    if(!path.isAbsolute(root))return;
    const validDirectory=dir=>{const st=fs.lstatSync(dir);return st.isDirectory()&&st.uid===uid&&(st.mode&0o077)===0;};
    if(!validDirectory(root))return;
    const folder=path.join(root,"dk-kinehall-control");
    try{fs.mkdirSync(folder,{mode:0o700});}catch(error){if(error.code!=="EEXIST")throw error;}
    if(!validDirectory(folder))return;
    const filename=path.join(folder,"control.sock");
    if(Buffer.byteLength(filename)>=104)return;
    try{const st=fs.lstatSync(filename);if(!st.isSocket()||st.uid!==uid)return;fs.unlinkSync(filename);}catch(error){if(error.code!=="ENOENT")throw error;}
    const server=require("node:net").createServer(socket=>{
      if(remoteControlClients.size>=16){socket.destroy();return;}
      remoteControlClients.add(socket);socket.setTimeout(5000);
      socket.on("timeout",()=>socket.destroy());socket.on("error",()=>socket.destroy());
      socket.once("close",()=>remoteControlClients.delete(socket));
      let buffer=Buffer.alloc(0),handled=false;
      socket.on("data",chunk=>{
        if(handled)return;
        if(buffer.length+chunk.length>2048){handled=true;socket.end(JSON.stringify({ok:false,error:"request-too-large"})+"\n");return;}
        buffer=Buffer.concat([buffer,chunk]);const end=buffer.indexOf(10);if(end<0)return;
        handled=true;let command=null;
        try{if(buffer.subarray(end+1).toString("utf8").trim()==="")command=validateRemoteCommand(JSON.parse(buffer.subarray(0,end).toString("utf8")));}catch(_){}
        if(!command){socket.end(JSON.stringify({ok:false,error:"invalid-command"})+"\n");return;}
        void remoteDispatch(command).then(result=>{if(!socket.destroyed)socket.end(JSON.stringify(result)+"\n");});
      });
    });
    remoteControlServer=server;
    server.on("error",()=>{if(remoteControlServer===server)stopRemoteControl();});
    server.listen(filename,()=>{
      if(remoteControlServer!==server){server.close();return;}
      remoteControlPath=filename;
      try{fs.chmodSync(filename,0o600);}catch(_){stopRemoteControl();}
    });
  }catch(error){console.warn("DK Kinehall local control:",error.message);}
}


/* Trusted Lua extensions run in their own OS process. This is process
 * isolation, not a filesystem sandbox: scripts run as the current user. */
const luaExtensions=new Map();let luaLastError="";

const luaCatalogFolder=()=>path.join(app.getPath("userData"),"lua-extensions-v1");
// Owner-selected source-only packages. No archive extraction or executable
// native modules are performed by the installer.
function normalizeLuaPackage(source,value){
  if(value==null)return null;
  if(!value||typeof value.entry!=="string"||!Array.isArray(value.files)||!value.files.length||value.files.length>512)throw Error("Invalid Lua package");
  const validPath=name=>typeof name==="string"&&name.length<=512&&/\.lua$/i.test(name)&&
    !/[\\\\;?\x00-\x1f\x7f]/.test(name)&&name.split("/").every(part=>part&&part!=="."&&part!=="..");
  const files=[],seen=new Set();let total=0;
  for(const row of value.files){
    if(!row||!validPath(row.path)||typeof row.source!=="string"||seen.has(row.path))throw Error("Invalid Lua package module");
    const bytes=Buffer.byteLength(row.source,"utf8");total+=bytes;
    if(bytes>2*1024*1024||total>8*1024*1024)throw Error("Lua package is too large");
    seen.add(row.path);files.push({path:row.path,source:row.source});
  }
  if(!validPath(value.entry)||files.find(row=>row.path===value.entry)?.source!==source)throw Error("Invalid Lua package entry");
  for(const name of seen){const parts=name.split("/");while(parts.length>1){parts.pop();if(seen.has(parts.join("/")))throw Error("Lua package path conflict");}}
  return {entry:value.entry,files};
}
function luaRecordValid(record,id){
  return Boolean(record&&record.version===1&&record.id===id&&/^[a-f0-9]{32}$/.test(id)&&
    typeof record.name==="string"&&record.name.trim()&&typeof record.source==="string"&&record.source.trim()&&
    Number.isFinite(record.installedAt));
}
function luaCatalogPath(id){
  if(typeof id!=="string"||!/^[a-f0-9]{32}$/.test(id))throw Error("Invalid extension ID");
  return path.join(luaCatalogFolder(),id+".json");
}
function readInstalledLua(id){
  const filename=luaCatalogPath(id);
  const stat=fs.lstatSync(filename);
  if(!stat.isFile())throw Error("Extension record is not a regular file");
  const record=JSON.parse(fs.readFileSync(filename,"utf8"));
  if(!luaRecordValid(record,id))throw Error("Invalid installed extension record");
  if(record.package!=null)record.package=normalizeLuaPackage(record.source,record.package);
  return record;
}
function listInstalledLua(){
  let files;try{files=fs.readdirSync(luaCatalogFolder());}catch(error){if(error.code==="ENOENT")return [];throw error;}
  const rows=[];
  for(const file of files){
    if(!/^[a-f0-9]{32}\.json$/.test(file))continue;
    const id=file.slice(0,-5);
    try{const {name,installedAt,package:pkg}=readInstalledLua(id);rows.push({id,name,installedAt,moduleCount:pkg?.files.length||1});}
    catch(error){rows.push({id,name:file,invalid:true,error:String(error.message)});}
  }
  return rows.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
function installLuaSource(source,name,packageData=null){
  if(typeof source!=="string"||!source.trim()||typeof name!=="string"||!name.trim())throw Error("Invalid Lua extension");
  // Installing saves source only; it never executes it or enables startup.
  const folder=luaCatalogFolder();
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  const id=randomBytes(16).toString("hex"),filename=luaCatalogPath(id),temp=filename+".tmp";
  const pkg=normalizeLuaPackage(source,packageData);
  const record={version:1,id,name:path.basename(name),source,installedAt:Date.now(),...(pkg?{package:pkg}:{})};
  try{
    fs.writeFileSync(temp,JSON.stringify(record),{flag:"wx",mode:0o600});
    fs.linkSync(temp,filename);
  }finally{try{fs.unlinkSync(temp);}catch(_){}}
  return luaSnapshot();
}
function removeInstalledLua(id){
  const filename=luaCatalogPath(id);
  if([...luaExtensions.values()].some(s=>s.installedId===id))throw Error("Stop this extension before removing it");
  const stat=fs.lstatSync(filename);
  if(!stat.isFile())throw Error("Extension record is not a regular file");
  fs.unlinkSync(filename);
  return luaSnapshot();
}

const luaSnapshot=()=>({installed:listInstalledLua(),extensions:[...luaExtensions.values()].map(s=>({id:s.id,installedId:s.installedId,busy:s.busy,title:s.title,author:s.author,version:s.version,menu:[...s.menu].map(([id,label])=>({id,label})),dialogs:[...s.dialogs.values()].map(d=>({...d,widgets:[...d.widgets.values()]})),message:s.message})),error:luaLastError});


// Imported foreign add-ons are stored intact; importing does not execute code.
const foreignAddonWorker=String.raw`
import json, os, pathlib, plistlib, shutil, stat, sys, tempfile, uuid, zipfile
import xml.etree.ElementTree as ET
root=pathlib.Path(sys.argv[1])
action=sys.argv[2]
arg=sys.argv[3] if len(sys.argv)>3 else ''
def catalog():
    out=[]
    for folder in root.iterdir():
        if not folder.is_dir() or folder.is_symlink() or len(folder.name)!=32: continue
        try:
            row=json.loads((folder/'record.json').read_text(encoding='utf-8'))
            if row['key']==folder.name: out.append(row)
        except (OSError,ValueError,KeyError): pass
    return sorted(out,key=lambda x:(x['name'].casefold(),x['key']))
def metadata(z):
    entries=z.infolist()
    names={}
    for e in entries:
        n=e.filename.rstrip('/')
        if not n or '\\' in n or any(p in ('','.','..') for p in n.split('/')) or ':' in n.split('/')[0]:
            raise ValueError('Invalid package path')
        if n in names: raise ValueError('Duplicate package path')
        if stat.S_ISLNK(e.external_attr>>16): raise ValueError('Symbolic link in package')
        names[n]=e
    candidates=[]
    for n,e in names.items():
        parts=n.split('/')
        if parts[-1]=='addon.xml' and len(parts)<=2:
            candidates.append(('kodi',n))
        if parts[-2:]==['Contents','Info.plist'] and len(parts)<=3:
            candidates.append(('plex',n))
    if len(candidates)!=1: raise ValueError('Expected one Kodi add-on or Plex bundle manifest')
    kind,n=candidates[0]
    if names[n].file_size>2*1024*1024: raise ValueError('Manifest too large')
    data=z.read(n)
    if kind=='kodi':
        if b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper(): raise ValueError('Unsupported manifest declaration')
        doc=ET.fromstring(data)
        if doc.tag!='addon' or not doc.get('id'): raise ValueError('Invalid Kodi manifest')
        return dict(kind=kind,id=doc.get('id'),name=doc.get('name') or doc.get('id'),version=doc.get('version',''),author=doc.get('provider-name',''),dependencies=[dict(id=x.get('addon',''),version=x.get('version',''),optional=x.get('optional')=='true') for x in doc.findall('./requires/import')],entrypoints=[dict(point=x.get('point',''),library=x.get('library','')) for x in doc.findall('./extension')])
    doc=plistlib.loads(data)
    ident=doc.get('CFBundleIdentifier')
    if not isinstance(ident,str) or not ident: raise ValueError('Invalid Plex bundle manifest')
    return dict(kind=kind,id=ident,name=str(doc.get('CFBundleName') or doc.get('CFBundleDisplayName') or ident),version=str(doc.get('CFBundleShortVersionString') or doc.get('CFBundleVersion') or ''),author='',dependencies=[],entrypoints=[])
def import_package():
    source=pathlib.Path(arg)
    with tempfile.TemporaryDirectory(prefix='.import-',dir=root) as temp:
        folder=pathlib.Path(temp)
        archive=folder/'package.zip'
        if source.is_dir():
            with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
                for f in sorted(source.rglob('*')):
                    if f.is_symlink(): raise ValueError('Symbolic link in package')
                    if f.is_file(): z.write(f,f.relative_to(source).as_posix())
                    elif not f.is_dir(): raise ValueError('Unsupported package entry')
        else:
            shutil.copyfile(source,archive)
        with zipfile.ZipFile(archive) as z: row=metadata(z)
        if any(x['kind']==row['kind'] and x['id']==row['id'] for x in catalog()):
            raise ValueError('Package is already installed; remove the old version first')
        row.update(key=uuid.uuid4().hex,source=source.name)
        (folder/'record.json').write_text(json.dumps(row,ensure_ascii=False),encoding='utf-8')
        folder.rename(root/row['key'])
    return catalog()

def run_kodi():
    import contextlib, runpy, types, urllib.parse, io
    request=json.loads(arg)
    key=request['key']
    row=next((x for x in catalog() if x['key']==key and x['kind']=='kodi'),None)
    if not row: raise ValueError('Kodi add-on unavailable')
    plugin='plugin://'+row['id']
    target=request.get('url') or plugin+'/'
    parsed=urllib.parse.urlsplit(target)
    if parsed.scheme!='plugin' or parsed.netloc!=row['id']: raise ValueError('Different add-on route')
    with tempfile.TemporaryDirectory(prefix='dk-kodi-') as temp:
        base=pathlib.Path(temp)
        with zipfile.ZipFile(root/key/'package.zip') as z:
            metadata(z)
            manifest=next(n for n in z.namelist() if n.rstrip('/').split('/')[-1]=='addon.xml' and len(n.rstrip('/').split('/'))<=2)
            z.extractall(base)
        folder=(base/manifest).parent
        doc=ET.parse(folder/'addon.xml').getroot()
        ext=next((e for e in doc.findall('./extension') if e.get('point')=='xbmc.python.pluginsource'),None)
        if ext is None: raise ValueError('No Python plugin source entry point')
        entry=(folder/ext.get('library','')).resolve()
        if folder.resolve() not in entry.parents or not entry.is_file(): raise ValueError('Invalid plugin entry point')
        profile=root/key/'profile'
        profile.mkdir(exist_ok=True)
        settings={}
        settings_file=profile/'settings.json'
        if settings_file.is_file(): settings=json.loads(settings_file.read_text(encoding='utf-8'))
        defaults={}
        settings_xml=folder/'resources'/'settings.xml'
        if settings_xml.is_file():
            for setting in ET.parse(settings_xml).getroot().iter('setting'):
                if setting.get('id'): defaults[setting.get('id')]=setting.get('default',setting.findtext('default',''))
        items=[]; resolved=None
        def module(name,**attrs):
            m=types.ModuleType(name)
            m.__dict__.update(attrs)
            sys.modules[name]=m
            return m
        class ListItem:
            def __init__(self,label='',label2='',path='',**kw):
                self.label=str(label);self.label2=str(label2);self.path=str(path);self.props={};self.art={};self.info={}
            def setLabel(self,label): self.label=str(label)
            def getLabel(self): return self.label
            def setPath(self,path): self.path=str(path)
            def getPath(self): return self.path
            def setProperty(self,key,value): self.props[str(key)]=str(value)
            def getProperty(self,key): return self.props.get(key,'')
            def setArt(self,art): self.art.update(art)
            def setInfo(self,kind,info): self.info.update(info)
            def addContextMenuItems(self,*args,**kw): pass
            def setContentLookup(self,*args): pass
            def setMimeType(self,*args): pass
        class Addon:
            def __init__(self,id=None):
                if id and id!=row['id']: raise ValueError('External add-on dependency not implemented: '+id)
            def getAddonInfo(self,name):
                return str({'id':row['id'],'name':row['name'],'version':row['version'],'author':row['author'],'path':folder,'profile':profile}.get(name,''))
            def getSetting(self,id): return str(settings.get(id,defaults.get(id,'')))
            def getSettingString(self,id): return self.getSetting(id)
            def getSettingBool(self,id): return self.getSetting(id).lower()=='true'
            def getSettingInt(self,id): return int(self.getSetting(id) or 0)
            def getSettingNumber(self,id): return float(self.getSetting(id) or 0)
            def setSettingString(self,id,value): self.setSetting(id,value);return True
            def setSettingBool(self,id,value): self.setSetting(id,'true' if value else 'false');return True
            def setSettingInt(self,id,value): self.setSetting(id,int(value));return True
            def setSettingNumber(self,id,value): self.setSetting(id,float(value));return True
            def setSetting(self,id,value):
                settings[id]=str(value)
                settings_file.write_text(json.dumps(settings,ensure_ascii=False),encoding='utf-8')
            def getLocalizedString(self,id): return str(id)
        def add(handle,url,listitem,isFolder=False,totalItems=0):
            items.append({'url':str(url),'label':listitem.label or str(url),'folder':bool(isFolder),'playable':listitem.props.get('IsPlayable','').lower()=='true'})
            return True
        def add_many(handle,rows,totalItems=0):
            for item in rows: add(handle,*item)
            return True
        def finish(handle,succeeded=True,**kw):
            nonlocal success
            success=bool(succeeded)
        def resolve(handle,succeeded,listitem):
            nonlocal resolved
            if succeeded: resolved=listitem.path
        success=True
        class Monitor:
            def abortRequested(self): return False
            def waitForAbort(self,timeout=0): __import__('time').sleep(max(0,timeout));return False
        module('xbmcgui',ListItem=ListItem,NOTIFICATION_INFO='info',NOTIFICATION_WARNING='warning',NOTIFICATION_ERROR='error')
        module('xbmcaddon',Addon=Addon)
        module('xbmcplugin',addDirectoryItem=add,addDirectoryItems=add_many,endOfDirectory=finish,setResolvedUrl=resolve,setContent=lambda *a,**k:None,addSortMethod=lambda *a,**k:None,setPluginCategory=lambda *a,**k:None,SORT_METHOD_NONE=0,SORT_METHOD_LABEL=1)
        def translate(value):
            for prefix,dest in [('special://profile/',profile),('special://home/',profile),('special://temp/',base)]:
                if value.startswith(prefix): return str(dest/value[len(prefix):])
            return value
        module('xbmcvfs',translatePath=translate,exists=lambda p:os.path.exists(translate(p)),mkdir=lambda p:os.makedirs(translate(p),exist_ok=True) is None,mkdirs=lambda p:os.makedirs(translate(p),exist_ok=True) is None,File=lambda p,m='r':open(translate(p),m))
        module('xbmc',Monitor=Monitor,LOGNOTICE=1,log=lambda *a,**k:None,LOGDEBUG=0,LOGINFO=1,LOGWARNING=2,LOGERROR=3,translatePath=translate,getInfoLabel=lambda k:'20.0' if k=='System.BuildVersion' else '',getCondVisibility=lambda k:False,sleep=lambda ms:__import__('time').sleep(ms/1000))
        sys.path.insert(0,str(folder));sys.path.insert(0,str(entry.parent))
        sys.argv=[plugin+(parsed.path or '/'),'1',('?' + parsed.query) if parsed.query else '']
        os.chdir(folder)
        with contextlib.redirect_stdout(sys.stderr):
            try: exec(compile(entry.read_bytes(),str(entry),'exec'),{'__name__':'__main__','__file__':str(entry),'__package__':None})
            except SystemExit as e:
                if e.code not in (None,0): raise
        return {'items':items,'resolved':resolved,'success':success}


def run_plex():
    import contextlib, urllib.parse, urllib.request, types, inspect
    request=json.loads(arg)
    key=request['key']
    row=next((x for x in catalog() if x['key']==key and x['kind']=='plex'),None)
    if not row: raise ValueError('Plex bundle unavailable')
    with tempfile.TemporaryDirectory(prefix='dk-plex-') as temp:
        base=pathlib.Path(temp)
        with zipfile.ZipFile(root/key/'package.zip') as z:
            metadata(z)
            manifest=next(n for n in z.namelist() if n.split('/')[-2:]==['Contents','Info.plist'] and len(n.split('/'))<=3)
            z.extractall(base)
        contents=(base/manifest).parent
        code=contents/'Code'/'__init__.py'
        if not code.is_file(): raise ValueError('No Plex channel Python entry point')
        routes={}; functions={}; handlers=[]
        class Obj:
            def __init__(self,*args,**kwargs):
                self.__dict__.update(kwargs)
                if args and 'key' not in kwargs: self.key=args[0]
                if len(args)>1 and 'title' not in kwargs: self.title=args[1]
        class Container(Obj):
            def __init__(self,*a,**kw):
                super().__init__(*a,**kw); self.objects=list(kw.get('objects') or [])
            def add(self,item): self.objects.append(item)
            Append=add
            def __iter__(self): return iter(self.objects)
            def __len__(self): return len(self.objects)
        class Directory(Obj): pass
        class Video(Obj): pass
        class Media(Obj): pass
        class Part(Obj): pass
        class Ref:
            def __init__(self,fn,kwargs): self.fn=fn;self.kwargs=kwargs
        def callback(fn,**kw): return Ref(fn,kw)
        def route(path,**options):
            def decorator(fn): routes[path]=fn;return fn
            return decorator
        def handler(path,*a,**kw):
            def decorator(fn):
                routes[path]=fn;handlers.append(path);return fn
            return decorator
        profile=root/key/'profile'
        profile.mkdir(exist_ok=True)
        datafile=profile/'plex-data.json'
        persistent=json.loads(datafile.read_text(encoding='utf-8')) if datafile.is_file() else {}
        class Store(dict):
            def Save(self): datafile.write_text(json.dumps(self,ensure_ascii=False),encoding='utf-8')
            def Reset(self): self.clear();self.Save()
        store=Store(persistent)
        defaults={}
        pref_file=contents/'DefaultPrefs.json'
        if pref_file.is_file():
            for pref in json.loads(pref_file.read_text(encoding='utf-8')):
                if isinstance(pref,dict) and 'id' in pref: defaults[pref['id']]=pref.get('default')
        class PrefStore(dict):
            def __getitem__(self,k): return self.get(k)
        prefs=PrefStore(defaults)
        class HTTP:
            Headers={}
            @classmethod
            def Request(cls,url,values=None,headers=None,timeout=30,**kw):
                body=urllib.parse.urlencode(values).encode() if values is not None else kw.get('data')
                if isinstance(body,str): body=body.encode()
                req=urllib.request.Request(url,data=body,headers={**cls.Headers,**(headers or {})})
                with urllib.request.urlopen(req,timeout=timeout) as response:
                    return types.SimpleNamespace(content=response.read(),headers=dict(response.headers),url=response.geturl())
        class JSON:
            ObjectFromString=staticmethod(json.loads)
            StringFromObject=staticmethod(json.dumps)
            @staticmethod
            def ObjectFromURL(url,**kw): return json.loads(HTTP.Request(url,**kw).content)
        class XML:
            ObjectFromString=staticmethod(ET.fromstring)
            @staticmethod
            def ObjectFromURL(url,**kw): return ET.fromstring(HTTP.Request(url,**kw).content)
        class Log:
            def __call__(self,*a,**kw): print(*a,file=sys.stderr)
            Debug=Info=Warn=Error=Exception=__call__
        env={'__name__':'__main__','__file__':str(code),'handler':handler,'route':route,'Callback':callback,
             'ObjectContainer':Container,'MediaContainer':Container,'DirectoryObject':Directory,'DirectoryItem':Directory,
             'VideoClipObject':Video,'VideoItem':Video,'MovieObject':Video,'EpisodeObject':Video,
             'MediaObject':Media,'PartObject':Part,'HTTP':HTTP,'JSON':JSON,'XML':XML,'Log':Log(),
             'Dict':store,'Prefs':prefs,'L':lambda x:x,'R':lambda x:str(contents/'Resources'/x),
             'Resource':types.SimpleNamespace(ExternalPath=lambda x:str(contents/'Resources'/x)),
             'Plugin':types.SimpleNamespace(AddPrefixHandler=lambda path,fn,*a,**kw:(routes.update({path:fn}),handlers.append(path))),
             'Platform':types.SimpleNamespace(OS='Linux'),'Client':types.SimpleNamespace(Product='DK Kinehall')}
        sys.path.insert(0,str(code.parent))
        for extra in (contents/'Libraries'/'Shared',contents/'Libraries'/'Linux'):
            if extra.is_dir(): sys.path.insert(0,str(extra))
        os.chdir(code.parent)
        def invoke(fn,kw):
            sig=inspect.signature(fn)
            if not any(p.kind==p.VAR_KEYWORD for p in sig.parameters.values()):
                kw={k:v for k,v in kw.items() if k in sig.parameters}
            return fn(**kw)
        def encode_ref(ref):
            return 'plex-route:'+urllib.parse.quote(json.dumps({'fn':ref.fn.__name__,'kwargs':ref.kwargs},ensure_ascii=False),safe='')
        def url_for(value):
            if isinstance(value,Ref): return encode_ref(value)
            if isinstance(value,str):
                if value.startswith('/'): return 'plex-path:'+value
                return value
            return ''
        def normalize(obj):
            if isinstance(obj,Container):
                items=[]
                for item in obj.objects:
                    address=url_for(getattr(item,'key',None))
                    if isinstance(item,Video):
                        for media in getattr(item,'items',[]) or []:
                            for part in getattr(media,'parts',[]) or []:
                                candidate=url_for(getattr(part,'key',None))
                                if candidate: address=candidate;break
                            if address: break
                    if address: items.append({'url':address,'label':str(getattr(item,'title',None) or getattr(item,'name',None) or address),'folder':isinstance(item,Directory),'playable':isinstance(item,Video)})
                return {'items':items,'resolved':None,'success':True}
            if isinstance(obj,Video):
                return normalize(Container(objects=[obj]))
            if isinstance(obj,str) and obj.startswith(('http://','https://')):
                return {'items':[],'resolved':obj,'success':True}
            raise ValueError('Unsupported Plex channel return type')
        with contextlib.redirect_stdout(sys.stderr):
            exec(compile(code.read_bytes(),str(code),'exec'),env)
            if callable(env.get('Start')): env['Start']()
            target=request.get('url') or ''
            if target.startswith('plex-route:'):
                ref=json.loads(urllib.parse.unquote(target[len('plex-route:'):]))
                fn=env.get(ref['fn'])
                if not callable(fn) or getattr(fn,'__globals__',None) is not env: raise ValueError('Unknown Plex callback')
                result=invoke(fn,ref.get('kwargs',{}))
            elif target.startswith('plex-path:'):
                parsed=urllib.parse.urlsplit(target[len('plex-path:'):])
                fn=routes.get(parsed.path)
                if not fn: raise ValueError('Unknown Plex route')
                result=invoke(fn,dict(urllib.parse.parse_qsl(parsed.query)))
            elif not target:
                fn=routes.get(handlers[0]) if handlers else (env.get('MainMenu') or env.get('Main'))
                if not callable(fn): raise ValueError('No Plex channel menu')
                result=invoke(fn,{})
            else: raise ValueError('Unsupported Plex route')
            return normalize(result)

try:
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    if action=='list': result=catalog()
    elif action=='run-kodi':
        print(json.dumps(run_kodi(),ensure_ascii=False));sys.exit(0)
    elif action=='run-plex':
        print(json.dumps(run_plex(),ensure_ascii=False));sys.exit(0)
    elif action=='import': result=import_package()
    elif action=='remove':
        if len(arg)!=32 or any(c not in '0123456789abcdef' for c in arg): raise ValueError('Invalid package key')
        folder=root/arg
        if folder.is_symlink() or not folder.is_dir(): raise ValueError('Package unavailable')
        shutil.rmtree(folder)
        result=catalog()
    else: raise ValueError('Unknown action')
    print(json.dumps({'packages':result},ensure_ascii=False))
except Exception as e:
    print(json.dumps({'error':str(e)},ensure_ascii=False))
`;
let foreignAddonChain=Promise.resolve();
function foreignAddonAction(action,arg=""){
  const task=foreignAddonChain.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
    require("node:child_process").execFile("/usr/bin/python3",["-I","-c",foreignAddonWorker,path.join(app.getPath("userData"),"foreign-addons-v1"),action,arg],{maxBuffer:16*1024*1024,timeout:120000},(error,out)=>{
      if(error)return reject(Error("Add-on package operation failed"));
      try{const report=JSON.parse(out);if(report.error)reject(Error(report.error));else resolve(report);}catch(e){reject(e);}
    });
  }));
  foreignAddonChain=task;return task;
}

const luaEventCapabilities={input:"input-listener",playing:"playing-listener",meta:"meta-listener"};
let luaPlayerSnapshot=null;
let luaCompanionLastWrite=0;
function luaPlayerEventChanges(previous,next){
  if(!previous)return [];
  const inputChanged=previous.input!==next.input;
  const events=[];
  if(inputChanged)events.push({kind:"input",state:next.state});
  if(inputChanged||previous.state!==next.state)events.push({kind:"playing",state:next.state});
  if(next.input!==null&&(inputChanged||previous.meta!==next.meta))events.push({kind:"meta",state:next.state});
  return events;
}
function luaEnqueueEvent(session,event){
  if(session.stopping||!session.capabilities.has(luaEventCapabilities[event.kind]))return;
  // Coalesce each pending event type to its newest state while a worker
  // is executing. Never write a callback into an outstanding RPC reply.
  session.pendingEvents.delete(event.kind);
  session.pendingEvents.set(event.kind,event);
  luaDrainEvents(session);
}
function luaDrainEvents(session){
  if(session.busy||session.stopping||!session.pendingEvents.size)return;
  const [kind,event]=session.pendingEvents.entries().next().value;
  session.pendingEvents.delete(kind);
  session.busy=true;luaWrite(session,{action:"player-event",...event});
}
function luaReceivePlayerSnapshot(data){
  if(!data||!(data.input===null||Number.isSafeInteger(data.input))||
    !Number.isInteger(data.state)||data.state<0||data.state>6||typeof data.meta!=="string")return false;
  const next={input:data.input,state:data.state,meta:data.meta};
  // Spoiler-safe, read-only second-screen snapshot. Never expose a source path,
  // future chapter/episode, library inventory, credentials or playback control.
  // Native Player publishes a rounded progress position every ~5 seconds.
  try{
   const values=JSON.parse(data.meta||"[]");
   const title=data.input!==null&&Array.isArray(values)&&typeof values[0]==="string"?
     values[0].replace(/[\x00-\x1f\x7f]/g," ").slice(0,180):"";
   const position=Number.isFinite(data.position)?Math.max(0,Math.min(7*86400,Math.floor(data.position))):0;
   const duration=Array.isArray(values)&&Number.isFinite(values[2])?Math.max(0,Math.min(7*86400,Math.floor(values[2]))):0;
   const payload={title,state:data.state,position,duration,updated:Date.now()};
   const file=path.join(app.getPath("userData"),"viewer-companion-status.json");
   if(!luaPlayerSnapshot||luaPlayerSnapshot.input!==next.input||luaPlayerSnapshot.state!==next.state||
     luaPlayerSnapshot.meta!==next.meta||Date.now()-(luaCompanionLastWrite||0)>=4500){
    jfWrite(file,JSON.stringify(payload));luaCompanionLastWrite=Date.now();
   }
  }catch(_){}
  const changes=luaPlayerEventChanges(luaPlayerSnapshot,next);luaPlayerSnapshot=next;
  for(const session of luaExtensions.values()){
    // Dispatch an observed change only after the initial activation completes.
    for(const event of changes)luaEnqueueEvent(session,event);
  }
  return true;
}

function luaWrite(session,data){if(!session.child.stdin.destroyed)session.child.stdin.write(JSON.stringify(data)+"\n");}
function stopLuaExtension(id,force=false){
  const session=luaExtensions.get(id);
  if(!session)return luaSnapshot();
  session.stopping=true;session.pendingEvents.clear();
  if(force||session.busy){session.child.kill("SIGTERM");return luaSnapshot();}
  session.busy=true;luaWrite(session,{action:"stop"});
  session.stopTimer=setTimeout(()=>{if(luaExtensions.get(session.id)===session)session.child.kill("SIGTERM");},3000);
  return luaSnapshot();
}

function luaDialogRPC(session,op,args){
  if(op==="dialog-new"){
    const id=++session.dialogSerial;session.dialogs.set(id,{id,title:String(args[0]??""),visible:true,widgets:new Map()});return id;
  }
  const d=session.dialogs.get(args[0]);if(!d)throw Error("Unknown extension dialog");
  if(op==="dialog-delete"){session.dialogs.delete(d.id);return true;}
  if(op==="dialog-title"){d.title=String(args[1]??"");return true;}
  if(op==="dialog-visible"){d.visible=Boolean(args[1]);return true;}
  if(op==="dialog-update")return true;
  if(op==="dialog-add"){
    const [_,kind,text,col,row,colspan,rowspan,width,height]=args;
    if(!["label","text","password","checkbox","dropdown","list","button","html","image","spinner"].includes(kind))throw Error("Unknown widget type");
    const dimension=v=>Number.isSafeInteger(v)&&v>0?v:null;
    const id=++session.dialogSerial;
    const loops=kind==="spinner"&&Number.isSafeInteger(Number(text))&&Number(text)>=0?Number(text):0;
    d.widgets.set(id,{id,kind,text:String(text??""),image:"",loops,spinning:kind==="spinner",animationRevision:0,checked:false,value:null,selection:[],options:[],visible:true,enabled:true,col:dimension(col),row:dimension(row),colspan:dimension(colspan),rowspan:dimension(rowspan),width:dimension(width),height:dimension(height)});
    return id;
  }
  const w=d.widgets.get(args[1]);if(!w)throw Error("Unknown extension widget");
  if(op==="widget-delete"){d.widgets.delete(w.id);return true;}
  if(op==="widget-animate"||op==="widget-stop"){if(w.kind!=="spinner")throw Error("Not a spin icon");w.spinning=op==="widget-animate";w.animationRevision++;return true;}
  if(op==="widget-option"){
    const value=args[3];if(!Number.isSafeInteger(value))throw Error("Invalid widget option ID");
    const old=w.options.find(o=>o.value===value);
    if(old)old.label=String(args[2]??"");else w.options.push({value,label:String(args[2]??"")});
    if(w.kind==="dropdown"&&w.value===null)w.value=value;return true;
  }
  if(op==="widget-clear"){w.options=[];w.selection=[];w.value=null;return true;}
  if(op==="widget-set"){
    const key=args[2],value=args[3];
    if(key==="text")w.text=String(value??"");
    else if(key==="image"&&w.kind==="image"&&typeof value==="string"&&(!value||/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]*$/i.test(value)))w.image=value;
    else if(["checked","visible","enabled"].includes(key))w[key]=Boolean(value);
    else if(key==="value"){if(!w.options.some(o=>o.value===value))throw Error("Unknown widget option");w.value=value;if(w.kind==="list")w.selection=[value];}
    else throw Error("Unknown widget property");
    return true;
  }
  if(op==="widget-get"){
    if(!["text","checked","value","visible","enabled"].includes(args[2]))throw Error("Unknown widget property");
    return w[args[2]]??null;
  }
  const selected=w.options.filter(o=>w.selection.includes(o.value));
  if(op==="widget-selection-count")return selected.length;
  if(op==="widget-selection-key")return selected[args[2]-1]?.value??null;
  if(op==="widget-selection-label")return selected[args[2]-1]?.label??null;
  throw Error("Unknown dialog API");
}
function luaDialogEvent(session,data){
  const d=session.dialogs.get(data?.dialogId);if(!d)throw Error("Unknown extension dialog");
  if(!d.visible||session.busy)throw Error("Extension dialog is busy or hidden");
  // Apply form edits before invoking the callback, even if the user has
  // not left the focused field. Never accept renderer-supplied callbacks.
  if(Array.isArray(data.values))for(const entry of data.values){
    const w=d.widgets.get(entry?.id);if(!w||!w.enabled||!w.visible)continue;
    if(["text","password"].includes(w.kind)&&typeof entry.value==="string")w.text=entry.value;
    else if(w.kind==="checkbox"&&typeof entry.value==="boolean")w.checked=entry.value;
    else if(w.kind==="dropdown"&&w.options.some(o=>o.value===entry.value))w.value=entry.value;
    else if(w.kind==="list"&&Array.isArray(entry.value))w.selection=w.options.filter(o=>entry.value.includes(o.value)).map(o=>o.value);
  }
  if(data.kind==="change")return luaSnapshot();
  if(data.kind==="close"){d.visible=false;session.busy=true;luaWrite(session,{action:"dialog-event",id:d.id,kind:"close"});return luaSnapshot();}
  const w=d.widgets.get(data.widgetId);
  if(data.kind!=="click"||w?.kind!=="button"||!w.visible||!w.enabled)throw Error("Invalid dialog callback");
  session.busy=true;luaWrite(session,{action:"dialog-event",id:w.id,kind:"click"});return luaSnapshot();
}

async function luaExtensionRPC(session,op,args){
  if(!Array.isArray(args))throw Error("Invalid Lua API arguments");
  if(typeof op==="string"&&(op.startsWith("dialog-")||op.startsWith("widget-")))return luaDialogRPC(session,op,args);
  if(op==="descriptor"){[session.title,session.author,session.version]=args.map(v=>String(v??""));return true;}
  if(op==="event-subscribe"){if(!Object.values(luaEventCapabilities).includes(args[0]))throw Error("Unknown event capability");session.capabilities.add(args[0]);return true;}
  if(op==="menu"){if(!Number.isSafeInteger(args[0])||typeof args[1]!=="string")throw Error("Invalid extension menu");session.menu.set(args[0],args[1]);return true;}
  if(op==="message"){session.message=String(args[1]??"");console.info("DK Kinehall Lua:",session.message);return true;}
  if(op==="clock")return Date.now()*1000;
  if(op==="wait"){
    const micros=Number(args[0]);if(!Number.isFinite(micros)||micros<0)throw Error("Invalid wait");
    // Keep long waits in the child, without a fixed extension run duration.
    await new Promise(resolve=>{session.waitResolve=resolve;session.waitTimer=setTimeout(()=>{session.waitResolve=null;resolve();},Math.min(micros/1000,2147483647));});return true;
  }
  if(op==="status"){
    const report=await remoteDispatch({command:"status"});
    if(!report.ok)throw Error(report.error||"Player unavailable");
    if(!["state","title","duration","position","volume","muted","queueLength","queueIndex","rate"].includes(args[0]))throw Error("VLC status field not implemented");
    return report[args[0]]??null;
  }
  if(op==="command"){
    const raw=args[1]===null||args[1]===undefined?{command:args[0]}:{command:args[0],value:args[1]};
    const command=validateRemoteCommand(raw);if(!command)throw Error("Invalid playback command");
    const report=await remoteDispatch(command);
    if(!report.ok)throw Error(report.error||"Playback command failed");
    return true;
  }
  throw Error("VLC API not implemented: "+String(op));
}
function startLuaExtension(source,name,installedId=null,packageData=null){
  if(typeof source!=="string"||!source.trim())throw Error("Empty Lua source");
  if(installedId&&[...luaExtensions.values()].some(session=>session.installedId===installedId))throw Error("This extension is already active");
  const pkg=normalizeLuaPackage(source,packageData);
  const worker=path.join(path.dirname(playerFile),"kinehall-lua.py");
  const env={...process.env,DK_LUA_USER_DATA:app.getPath("userData"),LD_LIBRARY_PATH:[path.join(app.getAppPath(),"lib"),path.join(app.getAppPath(),"digital-audio","lib")].join(path.delimiter)};
  delete env.LD_PRELOAD;delete env.LD_AUDIT;delete env.DK_LUA_PACKAGE_DIR;
  const packageDir=pkg?fs.mkdtempSync(path.join(app.getPath("temp"),"dk-lua-package-")):null;
  const cleanPackage=()=>{if(packageDir)try{fs.rmSync(packageDir,{recursive:true,force:true});}catch(_){}};
  if(packageDir)env.DK_LUA_PACKAGE_DIR=packageDir;
  let child;try{child=spawn("/usr/bin/python3",["-I",worker],{shell:false,stdio:["pipe","pipe","pipe"],env});}catch(error){cleanPackage();throw error;}
  const session={id:randomBytes(16).toString("hex"),installedId,child,busy:true,title:String(name||"Lua"),author:"",version:"",menu:new Map(),dialogs:new Map(),dialogSerial:0,capabilities:new Set(),pendingEvents:new Map(),stopping:false,message:"",waitTimer:null,waitResolve:null,stopTimer:null};
  luaExtensions.set(session.id,session);luaLastError="";
  const finish=error=>{
    if(luaExtensions.get(session.id)!==session)return;
    clearTimeout(session.waitTimer);clearTimeout(session.stopTimer);session.waitResolve?.();
    luaExtensions.delete(session.id);if(error)luaLastError=session.title+": "+String(error);
  };
  child.on("error",error=>{cleanPackage();finish(error.message);});
  child.stdin.on("error",()=>{});
  child.stderr.on("data",chunk=>{session.message=String(chunk).slice(-4096);});
  child.on("close",(code,signal)=>{cleanPackage();finish(code&& !signal?"Lua worker exited ("+code+")":"");});
  const lines=require("node:readline").createInterface({input:child.stdout,crlfDelay:Infinity});
  lines.on("line",line=>{
    if(luaExtensions.get(session.id)!==session)return;
    let row;try{row=JSON.parse(line);}catch(_){child.kill("SIGTERM");finish("Invalid Lua worker response");return;}
    if(row.type==="rpc"){
      void luaExtensionRPC(session,row.op,row.args).then(value=>luaWrite(session,{ok:true,value:value??null}),error=>luaWrite(session,{ok:false,error:error.message}));
    }else if(row.type==="ready"){session.busy=false;luaDrainEvents(session);}
    else if(row.type==="error"){luaLastError=String(row.error);child.kill("SIGTERM");finish(luaLastError);}
    else if(row.type==="stopped"){session.busy=true;}
  });
  luaWrite(session,{source,...(pkg?{package:pkg}:{})});return luaSnapshot();
}

function onlyPlayer(event){
  return player&&!player.webContents.isDestroyed()&&
    event.sender===player.webContents&&
    event.senderFrame?.url?.startsWith("file://")&&
    event.senderFrame.url.includes("/index.html");
}
function allowed(event){
  if(!home||home.isDestroyed()||event.sender!==home.webContents)return false;
  const frame=event.senderFrame?.url||"";
  return frame.startsWith("file://")&&frame.includes("/library.html");
}

let postureCache={mode:"unknown",source:"not-checked"},postureAt=0,posturePending=null;
function tabletPosture(){
 if(process.platform!=="linux")return Promise.resolve({mode:"unknown",source:"unsupported-platform"});
 if(Date.now()-postureAt<2000)return Promise.resolve(postureCache);
 if(posturePending)return posturePending;
 posturePending=new Promise(resolve=>{
  let child,done=false,timer,output="";
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);postureCache=value;postureAt=Date.now();resolve(value);};
  const unknown=()=>finish({mode:"unknown",source:"native-unavailable"});
  try{
   child=spawn("/usr/bin/python3",["-I",path.join(app.getAppPath(),"docs","tablet-posture.py")],{stdio:["ignore","pipe","ignore"],windowsHide:true});
   timer=setTimeout(()=>{child.kill("SIGKILL");unknown();},1500);
   child.stdout.setEncoding("utf8");child.stdout.on("data",chunk=>{output+=chunk;if(output.length>2048){child.kill("SIGKILL");unknown();}});
   child.once("error",unknown);
   child.once("close",code=>{if(code!==0){unknown();return;}try{const p=JSON.parse(output);if(!["tablet","desktop","unknown"].includes(p.mode)||!["tablet-switch","surface-cover","surface-cover-unconfirmed","switch-unavailable","no-posture-signal"].includes(p.source))throw Error("Invalid posture");finish({mode:p.mode,source:p.source});}catch(_){unknown();}});
  }catch(_){unknown();}
 }).finally(()=>{posturePending=null;});
 return posturePending;
}

function installedWindow(){
  return player&&!player.webContents.isDestroyed();
}
// A failed initial player load must never leave a blank but "installed"
// WebContentsView. Release it so the next Library selection can recover.
function disposeFailedPlayer(view){
  if(!view)return;
  try{home?.contentView?.removeChildView(view);}catch(_){}
  try{if(!view.webContents.isDestroyed())view.webContents.close();}catch(_){}
  if(player===view)player=null;
}
// One language preference for the two persistent standalone views.
let interfaceLanguage=null,languageRevision=0;
const languageFile=()=>path.join(app.getPath("userData"),"interface-language.json");
function readInterfaceLanguage(fallback){
  if(interfaceLanguage)return interfaceLanguage;
  try{
    const saved=JSON.parse(fs.readFileSync(languageFile(),"utf8"));
    if(["en","ru"].includes(saved.language))interfaceLanguage=saved.language;
  }catch(_){}
  if(!interfaceLanguage)interfaceLanguage=fallback==="ru"?"ru":"en";
  return interfaceLanguage;
}
function writeInterfaceLanguage(value){
  const dest=languageFile(),temp=dest+".tmp";
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(temp,JSON.stringify({language:value}),{mode:0o600});
  fs.renameSync(temp,dest);
  interfaceLanguage=value;languageRevision++;
  const state={language:value,revision:languageRevision};
  if(home&&!home.isDestroyed())home.webContents.send("dk-library:language-changed",state);
  if(installedWindow())player.webContents.send("dk-library:language-changed",state);
  return state;
}
let guidePlayerBounds=null,guidePlayerCompact=false;
function setGuidePlayerCompact(on){if(!installedWindow()||guidePlayerCompact===on)return;guidePlayerCompact=on;void player.webContents.executeJavaScript("document.documentElement.classList.toggle('dk-guide-mini-player',"+JSON.stringify(on)+")").catch(()=>{});}
function resizePlayer(){
  if(!home||home.isDestroyed()||!installedWindow())return;
  const [width,height]=home.getContentSize();
  if(activePage==="library"&&guidePlayerBounds){const b=guidePlayerBounds,x=Math.max(0,Math.min(width,b.x)),y=Math.max(0,Math.min(height,b.y)),w=Math.min(b.width,width-x),h=Math.min(b.height,height-y);if(w>=80&&h>=45){player.setBounds({x,y,width:w,height:h});return;}guidePlayerBounds=null;player.setVisible(false);setGuidePlayerCompact(false);}
  player.setBounds({x:0,y:0,width,height});
}
function focusWindow(win){
  if(win.isMinimized())win.restore();
  win.show();win.focus();
}
function showPage(page,remember=true){
  if(!home||home.isDestroyed())return false;
  if(page==="player"&&!installedWindow())return false;
  activePage=page;guidePlayerBounds=null;setGuidePlayerCompact(false);
  if(page!=="player"){
   // Stream-only grants have no background playback/retention mode.
   for(const [token,entry] of networkGrants)
    if(entry.torrentJobId)dropTVGrant(token);
  }
  if(page==="player"){setPlayerTileSilent(false);for(const token of metroTileGrants.keys())closeMetroTile(token);stopMetroPreview();stopTVBackground();}
  if(remember)recordNavigation(page);
  if(installedWindow()){
    resizePlayer();
    player.setVisible(page==="player");
  }
  focusWindow(home);
  if(page==="player")player.webContents.focus();
  else home.webContents.focus();
  return true;
}
// Navigation requests can arrive together from Home, Up Next and the
// Player button. Serialize them across *the entire view load*, not merely
// loadFile(): otherwise the second request can dispose a not-yet-ready
// WebContentsView or lose its selected episode before initialization.
let playerOpenQueue=Promise.resolve();
async function openPlayer(id,external=false,settingsOnly=false){
  const next=playerOpenQueue.catch(()=>{}).then(()=>
    openPlayerUnlocked(id,external,settingsOnly));
  // Do not poison the queue if one file or view fails. The next request
  // must still be allowed to restore the original Player.
  playerOpenQueue=next.catch(()=>{});
  return next;
}
async function openPlayerUnlocked(id,external=false,settingsOnly=false){
  if(!home||home.isDestroyed())throw Error("Library window was closed");
  if(!activeProfile||profileLeaving)throw Error("Choose a viewing profile first");
  const nav=id===null&&!external;
  if(!nav&&(typeof id!=="string"||id.length<1||id.length>500||id.includes("\0")))
    throw Error("Invalid library selection");
  if(installedWindow()){
    if(playerLoading)await playerLoading;
    // Never send a media selection into a blank or failed player view.
    // It used to return success even when the renderer never loaded.
    if(!player?.webContents?.isCrashed?.()&&
       player?.webContents?.getURL()?.startsWith("file://")&&
       player.webContents.getURL().includes("/index.html")){
      if(settingsOnly)return true;
      if(!showPage("player"))throw Error("Could not activate the player view");
      if(nav)player.webContents.send("dk-library:activate-player");
      if(external)player.webContents.send("dk-library:external-ready");
      else if(!nav)player.webContents.send("dk-library:selection",id);
      return true;
    }
    disposeFailedPlayer(player);
  }
  if(typeof WebContentsView!=="function")throw Error("Installed Electron does not support internal player views");
  const originalPrefs=home.webContents.getLastWebPreferences?.()||{};
  const appRoot=app.getAppPath();
  const preload=[originalPrefs.preload,path.join(appRoot,"preload.cjs"),path.join(appRoot,"preload.js")]
    .filter(Boolean).find(candidate=>{
      try{return fs.statSync(candidate).isFile()&&fs.readFileSync(candidate,"utf8").includes("DKStandalone");}
      catch(_){return false;}
    });
  if(!preload)throw Error("Original DKStandalone preload missing");
  const view=new WebContentsView({webPreferences:{
    preload,contextIsolation:true,nodeIntegration:false,
    sandbox:originalPrefs.sandbox===true,session:home.webContents.session,
    backgroundThrottling:false,autoplayPolicy:"no-user-gesture-required"
  }});
  player=view;guidePlayerCompact=false;guidePlayerBounds=null;
  home.contentView.addChildView(view);
  resizePlayer();
  view.setVisible(false);
  view.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  view.webContents.on("will-navigate",(event,url)=>{
    try{if(fileURLToPath(url)!==playerFile)event.preventDefault();}
    catch(_){event.preventDefault();}
  });
  // The original HTML player must remain available even when an optional
  // native codec bridge fails to initialize. Keep its failure diagnostic.
  try{
    if(fs.existsSync(path.join(appRoot,"desktop","codec-host.cjs")))
      require("./codec-host.cjs").install(home,view.webContents);
  }catch(error){
    console.error("[DK Kinehall] Native codec bridge unavailable; opening original player:",error);
  }
  const options=settingsOnly?{query:{settingsOnly:"1"}}:nav?{}:{query:external?{externalItem:id}:{libraryItem:id}};
  try{
    playerLoading=view.webContents.loadFile(playerFile,options);
    await playerLoading;
    if(home.isDestroyed())throw Error("Library window was closed");
    const loadedURL=view.webContents.getURL();
    if(!loadedURL.startsWith("file://")||!loadedURL.includes("/index.html"))
      throw Error("Player document did not load");
    if(!settingsOnly&&!showPage("player"))throw Error("Could not activate the player view");
    view.webContents.send("dk-library:scan-state",scanActive);
    view.webContents.send("dk-library:maintenance-status",{action:metadataRefreshing?"refresh":"trash",busy:maintenanceBusy,done:0,total:0});
    return true;
  }catch(error){
    console.error("[DK Kinehall] Could not load the internal player view:",error);
    disposeFailedPlayer(view);
    throw error;
  }finally{playerLoading=null;}
}
// Local playlist import is intentionally separate from the Live TV URL importer.
// Only a native file chooser and a second, explicit approval can grant local entries.
let localPlaylistBusy=false;
const LOCAL_PLAYLIST_LIMIT=1024*1024;
// A small bounded XML reader for local playlist containers only. It has no
// entity resolver, DTD, namespace rewriting, filesystem or network callbacks.
function playlistXMLText(value){
  if(/&(?!(?:amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/.test(value))throw Error("Invalid XML entity");
  return value.replace(/&(amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6});/g,(_,entity)=>{
    if(entity[0]!=="#")return {amp:"&",lt:"<",gt:">",quot:'"',apos:"'"}[entity];
    const n=entity[1]==="x"?parseInt(entity.slice(2),16):Number(entity.slice(1));
    if(n>0x10ffff||n===0||n>=0xd800&&n<=0xdfff||n<32&&![9,10,13].includes(n))throw Error("Invalid XML character");
    return String.fromCodePoint(n);
  });
}
function playlistXMLValues(source,ext){
  if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error("DTD not supported");
  const expected=ext===".xspf"?"playlist":ext===".wpl"?"smil":"asx";
  const tokens=/<\!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<\/[A-Za-z_][\w.:-]*\s*>|<[A-Za-z_][\w.:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>|[^<]+/gy;
  const stack=[],values=[];
  let pos=0,rootSeen=false,rootClosed=false,trackTaken=false,entryTaken=false;
  const push=value=>{if(values.length>=256)throw Error("Too many playlist entries");values.push(value);};
  const signature=()=>stack.map(node=>node.name).join("/");
  while(pos<source.length){
    tokens.lastIndex=pos;
    const m=tokens.exec(source);
    if(!m)throw Error("Invalid playlist XML");
    const token=m[0];pos=tokens.lastIndex;
    if(token.startsWith("<!--"))continue;
    if(token.startsWith("<?")){
      if(rootSeen||!/^<\?(?:xml(?:\s|[?])|wpl(?:\s|[?]))/i.test(token))throw Error("Unsupported XML instruction");
      continue;
    }
    if(token.startsWith("<![CDATA[")){
      if(signature()==="playlist/tracklist/track/location")stack[stack.length-1].text+=token.slice(9,-3);
      else if(!stack.length)throw Error("Invalid XML text");
      continue;
    }
    if(token.startsWith("</")){
      const node=stack.pop();
      if(!node||node.raw!==token.slice(2,-1).trim())throw Error("Mismatched XML element");
      if(ext===".xspf"&&node.name==="location"&&signature()==="playlist/tracklist/track"&&!trackTaken&&node.text.trim()){
        push(node.text.trim());trackTaken=true;
      }
      if(!stack.length)rootClosed=true;
      continue;
    }
    if(token.startsWith("<")){
      const start=/^<([A-Za-z_][\w.:-]*)/.exec(token);
      if(!start)throw Error("Invalid XML element");
      const raw=start[1],name=raw.toLowerCase(),self=/\/\s*>$/.test(token);
      let attrs=token.slice(start[0].length,token.length-(self?2:1)).trim();
      const properties=new Map();
      while(attrs){
        const attr=/^([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
        if(!attr||properties.has(attr[1].toLowerCase()))throw Error("Invalid XML attribute");
        properties.set(attr[1].toLowerCase(),playlistXMLText(attr[2]??attr[3]));
        attrs=attrs.slice(attr[0].length);
        if(attrs&&!/^\s/.test(attrs))throw Error("Invalid XML attribute spacing");
        attrs=attrs.trimStart();
      }
      if(properties.has("xml:base")||name==="base")throw Error("Playlist base override not supported");
      if(!stack.length){
        if(rootSeen||rootClosed||name!==expected)throw Error("Invalid playlist root");
        rootSeen=true;
      }
      if(stack.length>=32)throw Error("Playlist XML too deep");
      stack.push({name,raw,text:""});
      const sig=signature();
      if(sig==="playlist/tracklist/track")trackTaken=false;
      if(sig==="asx/entry")entryTaken=false;
      if(sig==="asx/entry/ref"&&!entryTaken&&properties.get("href")){
        push(properties.get("href"));entryTaken=true;
      }
      if(sig==="smil/body/seq/media"&&properties.get("src"))push(properties.get("src"));
      if(self){stack.pop();if(!stack.length)rootClosed=true;}
      continue;
    }
    if(!stack.length&&token.trim())throw Error("Invalid XML text");
    const value=playlistXMLText(token);
    if(signature()==="playlist/tracklist/track/location"){
      const node=stack[stack.length-1];
      node.text+=value;
      if(node.text.length>4096)throw Error("Playlist address too long");
    }
  }
  if(stack.length||!rootSeen||!rootClosed)throw Error("Incomplete playlist XML");
  return values;
}

function cuePlaylistFiles(source){
  const files=[];let file=null,track=null,tracks=0;
  for(const line of source.split(/\r?\n/)){
    const value=line.trim();
    if(!value)continue;
    if(/^FILE\b/i.test(value)){
      const match=/^FILE\s+(?:"([^"]+)"|(.+?))\s+[A-Z0-9_]+\s*$/i.exec(value);
      if(!match||files.length>=256)throw Error("Invalid CUE file reference");
      file={value:match[1]||match[2],chapters:[]};files.push(file);track=null;
    }else if(/^TRACK\b/i.test(value)){
      const match=/^TRACK\s+(\d{1,3})\s+[A-Z0-9_/]+\s*$/i.exec(value);
      if(!file||!match||Number(match[1])<1||++tracks>256)throw Error("Invalid CUE track");
      track={number:Number(match[1]),text:"",indexed:false};
    }else if(/^TITLE\b/i.test(value)&&track){
      const match=/^TITLE\s+(?:"([^"]*)"|(.+))$/i.exec(value);
      if(match)track.text=(match[1]??match[2]).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,"").slice(0,200);
    }else if(/^INDEX\s+01\b/i.test(value)){
      const match=/^INDEX\s+01\s+(\d{1,6}):(\d{2}):(\d{2})\s*$/i.exec(value);
      if(!track||track.indexed||!match||Number(match[2])>=60||Number(match[3])>=75)throw Error("Invalid CUE index");
      const startTime=Number(match[1])*60+Number(match[2])+Number(match[3])/75;
      if(file.chapters.length&&startTime<=file.chapters[file.chapters.length-1].startTime)throw Error("Unordered CUE indexes");
      file.chapters.push({number:track.number,text:track.text,startTime});track.indexed=true;
    }
  }
  if(!files.length)throw Error("Empty CUE sheet");
  return files;
}

function localPlaylistPaths(raw,filename){
  const source=raw.replace(/^\uFEFF/,"");
  if(source.includes("\0")||/#EXT-X-/i.test(source))throw Error("Not a local media playlist");
  let values=[],cueFiles=[];
  const ext=path.extname(filename).toLowerCase();
  if(ext===".cue"){
    cueFiles=cuePlaylistFiles(source);values=cueFiles.map(file=>file.value);
  }else if(ext===".pls"){
    const lines=source.split(/\r?\n/);
    if(!lines.some(line=>/^\s*\[playlist\]\s*$/i.test(line)))throw Error("Invalid PLS");
    const numbered=new Map();
    for(const line of lines){
      const match=/^\s*File(\d{1,6})\s*=(.*)$/i.exec(line);
      if(match&&Number(match[1])>0&&!numbered.has(Number(match[1])))numbered.set(Number(match[1]),match[2]);
    }
    values=[...numbered].sort((a,b)=>a[0]-b[0]).map(entry=>entry[1]);
  }else if(ext===".m3u"||ext===".m3u8"){
    values=source.split(/\r?\n/).filter(line=>line.trim()&&!line.trimStart().startsWith("#"));
  }else if([".xspf",".asx",".wax",".wvx",".wpl"].includes(ext)){
    values=playlistXMLValues(source,ext);
  }else throw Error("Unsupported playlist");
  if(values.length>256)throw Error("Too many playlist entries");
  const targets=[],seen=new Set(),cueChapters=new Map();
  let skipped=0;
  for(const [index,rawValue] of values.entries()){
    const value=rawValue.trim();
    try{
      if(!value||value.length>4096||/[\x00-\x1f\x7f]/.test(value)||value.startsWith("//")||value.startsWith("\\\\"))throw Error();
      let target;
      if(ext===".xspf"){
        // XSPF locations are URI references, not literal filesystem strings.
        const url=new URL(value,pathToFileURL(filename));
        if(url.protocol!=="file:"||url.host||url.search||url.hash||url.username||url.password)throw Error();
        target=fileURLToPath(url);
      }else if(/^file:/i.test(value)){
        const url=new URL(value);
        if(url.host||url.search||url.hash||url.username||url.password)throw Error();
        target=fileURLToPath(url);
      }else{
        if(/^[a-z][a-z0-9+.-]*:/i.test(value))throw Error();
        target=path.resolve(path.dirname(filename),value);
      }
      if(seen.has(target)){skipped++;continue;}
      seen.add(target);targets.push(target);
      if(ext===".cue")cueChapters.set(target,cueFiles[index].chapters);
    }catch(_){skipped++;}
  }
  return {targets,skipped,cueChapters};
}
async function importLocalPlaylist(language){
  if(localPlaylistBusy)return {cancelled:true};
  localPlaylistBusy=true;
  const ru=language==="ru";
  try{
    const selected=await dialog.showOpenDialog(home,{
      title:ru?"Открыть список воспроизведения":"Open local playlist",
      properties:["openFile"],
      filters:[{name:ru?"Списки воспроизведения":"Playlists",extensions:["m3u","m3u8","pls","xspf","asx","wax","wvx","wpl","cue"]}]
    });
    if(selected.canceled||!selected.filePaths[0])return {cancelled:true};
    const filename=selected.filePaths[0];
    const handle=await fs.promises.open(filename,fs.constants.O_RDONLY|fs.constants.O_NONBLOCK);
    let raw;
    try{
      const stat=await handle.stat();
      if(!stat.isFile()||stat.size>LOCAL_PLAYLIST_LIMIT)throw Error("Invalid playlist size");
      const buffer=Buffer.alloc(LOCAL_PLAYLIST_LIMIT+1);
      let offset=0;
      while(offset<buffer.length){
        const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);
        if(!bytesRead)break;
        offset+=bytesRead;
      }
      if(offset>LOCAL_PLAYLIST_LIMIT)throw Error("Playlist too large");
      raw=new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,offset));
    }finally{await handle.close();}
    const parsed=localPlaylistPaths(raw,filename);
    const entries=[];let skipped=parsed.skipped;
    for(const target of parsed.targets){
      try{
        const id=native.fileIdentity(target);
        const opened=await native.openVideo(id,target);
        entries.push({row:{id,nativePath:target,filename:opened.name,size:opened.size,modified:opened.modified},opened,cueChapters:parsed.cueChapters.get(target)||[]});
      }catch(_){skipped++;}
    }
    if(!entries.length)return {rows:[],skipped};
    // Show each resolved path before granting it; no network entries are fetched.
    const preview=entries.map(e=>e.row.nativePath.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,"?")).join("\n");
    const confirmation=await dialog.showMessageBox(home,{
      type:"question",title:ru?"Импорт списка":"Import playlist",
      message:ru?"Добавить выбранные видео в очередь?":"Add these local videos to the queue?",
      detail:(ru?"Файлов: ":"Files: ")+entries.length+(ru?". Пропущено: ":". Skipped: ")+skipped+"\n\n"+preview,
      buttons:ru?["Отмена","Добавить"]:["Cancel","Add"],defaultId:0,cancelId:0,noLink:true
    });
    return confirmation.response===1?{rows:entries,skipped}:{cancelled:true};
  }finally{localPlaylistBusy=false;}
}


let localPlaylistExportBusy=false;
// Export only local files already present in the original Player queue.
// This is a native save dialog, never an arbitrary renderer-controlled write.
async function exportLocalPlaylist(sources){
  if(localPlaylistExportBusy)return {cancelled:true};
  if(!Array.isArray(sources)||sources.length<1||sources.length>256)throw Error("Playlist item limit exceeded");
  localPlaylistExportBusy=true;
  try{
    const found=[],seen=new Set();let skipped=0;
    for(const source of sources){
      const file=source?.path;
      if(!source||!["native","picked"].includes(source.kind)||
         typeof file!=="string"||!path.isAbsolute(file)||file.length>4096||
         /[\x00-\x1f\x7f]/.test(file)||seen.has(file)){
        skipped++;continue;
      }
      try{
        // Native items retain the exact indexer identity used for playback.
        if(source.kind==="native"&&source.id!==native.fileIdentity(file))throw Error("Media identity mismatch");
        const stat=await fs.promises.stat(file);
        if(!stat.isFile()||stat.size<=0)throw Error("Not a regular local file");
        seen.add(file);
        found.push(file);
      }catch(_){skipped++;}
    }
    if(!found.length)return {saved:0,skipped};
    const formats=[
      {name:"UTF-8 M3U playlist",extensions:["m3u8"]},
      {name:"PLS playlist",extensions:["pls"]},
      {name:"XSPF playlist",extensions:["xspf"]},
      {name:"Windows Media playlist",extensions:["wpl"]},
      {name:"ASX playlist",extensions:["asx"]}
    ];
    const selected=await dialog.showSaveDialog(home,{
      title:"Save Up Next playlist",
      defaultPath:path.join(app.getPath("documents"),"DK-Kinehall-Queue.m3u8"),
      filters:formats
    });
    if(selected.canceled||!selected.filePath)return {cancelled:true};
    let destination=selected.filePath;
    let extension=path.extname(destination).toLowerCase();
    if(![".m3u8",".pls",".xspf",".wpl",".asx"].includes(extension)){
      destination+=".m3u8";extension=".m3u8";
    }
    // URL-encoded file entries preserve spaces, Unicode, # and ? characters.
    // Escaping applies independently to XML content and XML attributes.
    const addresses=found.map(file=>pathToFileURL(file).href);
    const xmlEscape=value=>value.replace(/&/g,"&amp;").replace(/</g,"&lt;")
      .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
    let contents="";
    if(extension===".m3u8"){
      contents="#EXTM3U\n"+addresses.join("\n")+"\n";
    }else if(extension===".pls"){
      contents="[playlist]\n"+addresses.map((uri,i)=>"File"+(i+1)+"="+uri).join("\n")+
        "\nNumberOfEntries="+addresses.length+"\nVersion=2\n";
    }else if(extension===".xspf"){
      contents='<?xml version="1.0" encoding="UTF-8"?>\n'+
        '<playlist version="1" xmlns="http://xspf.org/ns/0/"><trackList>'+
        addresses.map(uri=>"<track><location>"+xmlEscape(uri)+"</location></track>").join("")+
        "</trackList></playlist>\n";
    }else if(extension===".wpl"){
      contents='<?wpl version="1.0"?>\n<smil><body><seq>'+
        addresses.map(uri=>'<media src="'+xmlEscape(uri)+'"/>').join("")+
        "</seq></body></smil>\n";
    }else if(extension===".asx"){
      contents='<asx version="3.0">'+addresses.map(uri=>
        '<entry><ref href="'+xmlEscape(uri)+'"/></entry>').join("")+"</asx>\n";
    }
    if(Buffer.byteLength(contents,"utf8")>1024*1024)throw Error("Playlist exceeds 1 MiB import limit");
    const temporary=destination+".dk-"+randomBytes(8).toString("hex")+".tmp";
    const output=await fs.promises.open(temporary,"wx",0o600);
    try{
      await output.writeFile(contents,"utf8");
      await output.sync();
      await output.close();
      // Same-directory hard link publishes without overwriting an existing file.
      await fs.promises.link(temporary,destination);
    }finally{
      await output.close().catch(()=>{});
      await fs.promises.unlink(temporary).catch(()=>{});
    }
    return {saved:found.length,skipped,filename:path.basename(destination)};
  }finally{localPlaylistExportBusy=false;}
}

async function openExternal(argv,cwd){
  const entries=[],seen=new Set();
  for(const arg of argv.slice(1)){
    if(typeof arg!=="string"||arg.startsWith("-"))continue;
    try{
      const target=arg.startsWith("file://")?fileURLToPath(arg):path.resolve(cwd,arg);
      const id=native.fileIdentity(target);
      if(seen.has(id))continue;
      const opened=await native.openVideo(id,target);
      seen.add(id);
      entries.push({row:{id,nativePath:target,filename:opened.name,
        size:opened.size,modified:opened.modified},opened});
      if(entries.length>=256)break;
    }catch(_){/* Ignore non-media arguments and out-of-scope paths. */}
  }
  if(!entries.length||!home||home.isDestroyed())return false;
  externalSelections.push(...entries);
  if(installedWindow()){
    await openPlayer("pending",true);
  }else{
    await openPlayer("pending",true);
  }
  return true;
}
function enqueueExternal(argv,cwd){
  if(!activeProfile||profileChanging){if(profileDeferredExternal.length<16)profileDeferredExternal.push([argv,cwd]);return;}
  const external=argv.filter(arg=>typeof arg==="string"&&/^magnet:/i.test(arg));
  for(const uri of external){
    if(!dvrDownloads)continue;
    try{
      dvrDownloads.add(uri);
      showPage("library");
      const deliver=()=>{if(!home?.isDestroyed())home.webContents.send("dk-dvr:incoming");};
      if(home.webContents.isLoading())home.webContents.once("did-finish-load",deliver);
      else deliver();
    }catch(error){console.warn("DVR magnet rejected:",String(error.message||error).slice(0,200));}
  }
  const remaining=argv.filter(arg=>typeof arg!=="string"||!/^magnet:/i.test(arg));
  if(remaining.length>1){externalWork=externalWork.catch(()=>{}).then(()=>openExternal(remaining,cwd));void externalWork.catch(()=>{});}
}
function install(originalWindow,originalPlayer){
  if(installed)return;
  if(!originalWindow?.webContents||typeof originalPlayer!=="string")
    throw new Error("Existing DK Kinehall window was not provided");
  installed=true;home=originalWindow;playerFile=originalPlayer;
  // Run only our bundled calendar script. An absolute dated icon filename
  // also helps desktop shells distinguish it from a cached earlier palette.
  let iconTask=Promise.resolve(),lastIcon="",iconClosed=false;
  const refreshCalendarIcon=(enabled=null)=>{
    const work=iconTask.catch(()=>{}).then(()=>new Promise(resolve=>{
      if(iconClosed||process.platform!=="linux"){resolve({enabled:false,available:false});return;}
      const script=path.join(path.dirname(originalPlayer),"seasonal-icon.py");
      const args=[script,...(enabled===true?["--enable"]:enabled===false?["--disable"]:[])];
      require("node:child_process").execFile("/usr/bin/python3",args,{timeout:12000,maxBuffer:16384},(error,stdout)=>{
        try{
          if(error)throw error;const result=JSON.parse(stdout);
          if(typeof result.path!=="string"||!path.isAbsolute(result.path)||!/^dk-media-window-calendar-v1-[a-z-]+\.png$/.test(path.basename(result.path)))throw Error("Invalid calendar icon");
          if(!iconClosed&&result.path!==lastIcon&&!home.isDestroyed()){
            const icon=nativeImage.createFromPath(result.path);
            if(!icon.isEmpty()){home.setIcon(icon);lastIcon=result.path;}
          }
          resolve({enabled:result.enabled===true,palette:result.palette,available:true});
        }catch(_){resolve({enabled:true,available:false});}
      });
    }));iconTask=work;return work;
  };
  // Optional icon work must never reject into the main process startup.
  const safeIconRefresh=()=>{void refreshCalendarIcon().catch(error=>console.warn("DK calendar icon:",error.message));};
  safeIconRefresh();
  const iconTimer=setInterval(safeIconRefresh,30000);
  const iconFocus=safeIconRefresh;home.on("focus",iconFocus);
  home.once("closed",()=>{iconClosed=true;clearInterval(iconTimer);home?.removeListener("focus",iconFocus);});
  ipcMain.handle("dk-library:tablet-posture",event=>{if(!allowed(event)&&!onlyPlayer(event))throw Error("Posture request rejected");return tabletPosture();});
  ipcMain.handle("dk-library:calendar-icon",(event,enabled)=>{
    if(!allowed(event)||!(enabled===null||typeof enabled==="boolean"))throw Error("Calendar icon request rejected");
    return refreshCalendarIcon(enabled);
  });
  ipcMain.on("dk-library:profile-context",event=>{event.returnValue=(allowed(event)||onlyPlayer(event))&&activeProfile?activeProfile:null;});
  ipcMain.handle("dk-library:profiles",profileAction);
  // YouTube requires the registered desktop application identity for embeds
  // loaded from a local document. This is the desktop ID installed by
  // maintenance/install_linux_icon.py, not a third-party website identity.
  const trailerWebContents=home.webContents,trailerReferrer="https://dk-kinehall-metro-gold.desktop/";
  trailerWebContents.session.webRequest.onBeforeSendHeaders({urls:["https://www.youtube.com/embed/*","https://www.youtube-nocookie.com/embed/*"]},(details,callback)=>{
   const headers=details.requestHeaders;
   try{
    const u=new URL(details.url);
    if(details.webContentsId===trailerWebContents.id&&details.resourceType==="subFrame"&&u.protocol==="https:"&&["www.youtube.com","www.youtube-nocookie.com"].includes(u.hostname)&&!u.port&&!u.username&&!u.password&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)){
     for(const key of Object.keys(headers))if(key.toLowerCase()==="referer")delete headers[key];
     headers.Referer=trailerReferrer;
    }
   }catch(_){}
   callback({requestHeaders:headers});
  });
  home.webContents.on("did-fail-load",(_event,code,description,_url,isMainFrame)=>{
    if(isMainFrame&&code!==-3)console.error("[DK Media Window] Startup page load failed:",code,description);
  });
  home.webContents.on("preload-error",(_event,_path,error)=>console.error("[DK Media Window] Preload failed:",error?.stack||error));
  home.webContents.on("render-process-gone",(_event,details)=>{console.error("[DK Kinehall] Library renderer exited:",details);try{fs.appendFileSync(path.join(app.getPath("userData"),"live-tv-crash.log"),new Date().toISOString()+" Library renderer "+JSON.stringify(details)+"\n");}catch(_){}});
  dvrDownloads=new (require("./dvr-center.cjs").DVRCenter)({
    app,dialog,home,getTVFolder:()=>getDVR().folder,
    setTVFolder:folder=>{getDVR().folder=folder;saveDVR();}
  });
  app.once("before-quit",()=>dvrDownloads?.close());
  app.on("open-url",(event,url)=>{event.preventDefault();enqueueExternal(["dk-kinehall",url],process.cwd());});
  ipcMain.handle("dk-dvr:center",(event,action,value)=>{
    if(!allowed(event)||activePage!=="library")throw Error("DVR request rejected");
    return dvrDownloads.handle(action,value);
  });
  // Existing torrent transfer remains running when switching to Player.
  // No extra downloader or second playback engine is introduced.
  ipcMain.handle("dk-dvr:play",async(event,id)=>{
    if(!allowed(event)||activePage!=="library"||typeof id!=="string"||!/^[a-f0-9]{24}$/.test(id))
      throw Error("Torrent player request rejected");
    const job=dvrDownloads?.jobs.find(j=>j.id===id&&j.kind==="p2p");
    if(!job||!["getting-metadata","downloading","seeding"].includes(job.state))
      throw Error("Start the torrent before watching");
    let token=null;
    try{
      const response=await dvrDownloads.handle("stream-start",{id});
      const source=new URL(response?.url||"");
      if(source.protocol!=="http:"||source.hostname!=="127.0.0.1"||
         !/^[1-9]\d{0,4}$/.test(source.port)||Number(source.port)>65535||
         source.pathname!=="/stream"||source.search||source.hash||source.username||source.password)
        throw Error("Invalid local torrent stream");
      if(networkGrants.size>=256)throw Error("Player network queue is full");
      const port=await startNetworkProxy();
      token=randomBytes(24).toString("hex");
      networkGrants.set(token,{torrentStream:source,clients:new Set(),torrentJobId:job.streamOnly?job.id:null});
      await openPlayer(null,false,true);
      if(!installedWindow()||activePage!=="library"||!showPage("player"))
        throw Error("Player unavailable");
      player.webContents.send("dk-live-tv:play-channel",{
        grant:{token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"torrent"},
        name:String(job.name||"Torrent video").slice(0,250),addon:true
      });
      token=null;
      return true;
    }finally{if(token)dropTVGrant(token);}
  });
  home.once("closed",stopVideoWallpaper);
  app.once("before-quit",stopVideoWallpaper);
  ipcMain.handle("dk-library:video-wallpaper",(event,action)=>{
    if(!onlyPlayer(event)||!["start","stop","status"].includes(action))throw Error("Wallpaper request rejected");
    if(action==="stop")return stopVideoWallpaper();
    if(action==="status")return {active:Boolean(wallpaperWindow&&!wallpaperWindow.isDestroyed()),supported:wallpaperSession(process.env,process.platform)};
    if(activePage!=="player")throw Error("Wallpaper request rejected");
    return startVideoWallpaper();
  });
  // Every new desktop session requests the private server by default.
  // A deliberate Stop remains effective until the next app launch.
  try{jfWrite(jfPowerFile(),JSON.stringify({enabled:true}));}catch(_){}
  void jfStart();app.once("before-quit",()=>{jfClosing=true;screenRecordDispose(false);if(screenRecordExport)try{screenRecordExport.kill("SIGTERM");}catch(_){}if(audioExtractChild)try{audioExtractChild.kill("SIGTERM");}catch(_){}});
  // Chromium owns the PNG transfer; only this Player view's named Blob
  // snapshots receive the localized native save prompt. No arbitrary paths
  // or filesystem API are exposed to the renderer.
  const snapshotDownloads=home.webContents.session;
  const onSnapshotDownload=(event,item,contents)=>{
    if(contents===home.webContents&&/^DK-Kinehall-Server-Diagnostics\.(json|txt)$/.test(item.getFilename())&&item.getURL().startsWith("blob:")){
      const size=item.getTotalBytes();
      if(size>2*1024*1024||size<0){event.preventDefault();return;}
      const ru=readInterfaceLanguage("en")==="ru";
      const extension=item.getFilename().endsWith(".json")?"json":"txt";
      item.setSaveDialogOptions({title:ru?"Сохранить отчёт диагностики":"Save diagnostic report",defaultPath:path.join(app.getPath("documents"),item.getFilename()),filters:[{name:extension==="json"?"JSON":ru?"Текст":"Text",extensions:[extension]}]});
      return;
    }
    if(!installedWindow()||contents!==player.webContents||
       !/^DK-Kinehall-Snapshot-\d{1,16}-\d{1,12}s\.png$/.test(item.getFilename())||
       !item.getURL().startsWith("blob:"))return;
    const bytes=item.getTotalBytes();
    if(item.getMimeType()!=="image/png"||bytes>160*1024*1024){event.preventDefault();return;}
    const ru=readInterfaceLanguage("en")==="ru";
    item.setSaveDialogOptions({title:ru?"Сохранить кадр видео":"Save video snapshot",
      defaultPath:path.join(app.getPath("pictures"),item.getFilename()),
      filters:[{name:ru?"Изображение ПНГ":"PNG image",extensions:["png"]}]});
  };
  snapshotDownloads.on("will-download",onSnapshotDownload);
  home.once("closed",()=>snapshotDownloads.removeListener("will-download",onSnapshotDownload));
  home.setTitle("DK Media Window v"+VERSION);
  home.on("page-title-updated",event=>{event.preventDefault();home?.setTitle("DK Media Window v"+VERSION);});
  home.on("resize",resizePlayer);
  home.on("app-command",(event,command)=>{
    if(command!=="browser-backward"&&command!=="browser-forward")return;
    event.preventDefault?.();const target=activePage==="player"&&installedWindow()?player.webContents:home.webContents;target.send("dk-library:navigation-command",command==="browser-backward"?-1:1);
  });
  for(const event of ["enter-full-screen","leave-full-screen"])home.on(event,()=>{
    resizePlayer();
    if(installedWindow())player.webContents.send("dk-library:fullscreen-state",home.isFullScreen());
  });
  if(!app.requestSingleInstanceLock()){app.quit();return;}
  startRemoteControl();
  applyGlobalMediaKeys(readGlobalMediaKeysEnabled());
  home.once("closed",stopGlobalMediaKeys);app.once("will-quit",stopGlobalMediaKeys);
  ipcMain.handle("dk-library:global-media-keys",(event,action,value)=>{
    if(!onlyPlayer(event))throw Error("Global hotkey request rejected");
    if(action==="get")return {enabled:readGlobalMediaKeysEnabled(),registered:Array.from(globalMediaRegistered)};
    if(action==="set"){
      const enabled=value===true;
      writeGlobalMediaKeysEnabled(enabled);
      return applyGlobalMediaKeys(enabled);
    }
    throw Error("Unknown global hotkey action");
  });
  const stopAllLua=()=>{for(const id of luaExtensions.keys())stopLuaExtension(id,true);};
  home.once("closed",stopAllLua);app.once("before-quit",stopAllLua);
  ipcMain.handle("dk-library:lua-player-event",(event,data)=>onlyPlayer(event)&&luaReceivePlayerSnapshot(data));
  ipcMain.handle("dk-library:lua-extension",(event,action,data)=>{
    const fromHome=allowed(event)&&activePage==="library";
    if(!onlyPlayer(event)&&!(fromHome&&["addons-list","addons-remove","addons-import","addons-kodi","addons-plex","addons-play"].includes(action)))throw Error("Extension request rejected");
    if(action==="addons-play")return (async()=>{
      if(!fromHome)throw Error("Home playback request rejected");
      const url=new URL(data?.url);if(!["http:","https:"].includes(url.protocol))throw Error("Unsupported media address");
      await openPlayer(null,false,true);
      const grant=await grantExplicitLiveStream(url.href);
      if(activePage!=="library"||!showPage("player")){dropTVGrant(grant.token);throw Error("Player unavailable");}
      player.webContents.send("dk-live-tv:play-channel",{grant,name:String(data?.name||url.hostname),addon:true});return true;
    })();
    if(action==="addons-kodi")return foreignAddonAction("run-kodi",JSON.stringify({key:data?.key,url:data?.url}));
    if(action==="addons-plex")return foreignAddonAction("run-plex",JSON.stringify({key:data?.key,url:data?.url}));
    if(action==="addons-list")return foreignAddonAction("list");
    if(action==="addons-remove")return foreignAddonAction("remove",data?.key);
    if(action==="addons-import")return (async()=>{
      const ru=readInterfaceLanguage("en")==="ru";
      const picked=await dialog.showOpenDialog(home,{title:ru?"Выберите пакет дополнения":"Choose add-on package",properties:[data?.folder===true?"openDirectory":"openFile"],...(data?.folder===true?{}:{filters:[{name:ru?"Архив дополнения":"Add-on ZIP",extensions:["zip"]}]})});
      return picked.canceled?foreignAddonAction("list"):foreignAddonAction("import",picked.filePaths[0]);
    })();
    if(action==="status")return luaSnapshot();
    if(action==="start")return startLuaExtension(data?.source,data?.name,null,data?.package);
    if(action==="install")return installLuaSource(data?.source,data?.name,data?.package);
    if(action==="start-installed"){
      const record=readInstalledLua(data?.installedId);
      return startLuaExtension(record.source,record.name,record.id,record.package);
    }
    if(action==="remove-installed")return removeInstalledLua(data?.installedId);
    if(action==="stop")return stopLuaExtension(data?.extensionId);
    if(action==="dialog-event"){
      const session=luaExtensions.get(data?.extensionId);if(!session)throw Error("Extension unavailable");
      return luaDialogEvent(session,data);
    }
    if(action==="invoke"){
      const session=luaExtensions.get(data?.extensionId);
      if(!session||session.busy||!session.menu.has(data?.id))throw Error("Extension menu unavailable");
      session.busy=true;luaWrite(session,{action:"invoke",id:data.id});return luaSnapshot();
    }
    throw Error("Unknown extension action");
  });
  home.once("closed",stopRemoteControl);app.once("before-quit",stopRemoteControl);
  ipcMain.handle("dk-library:remote-reply",(event,id,result)=>{
    if(!onlyPlayer(event)||typeof id!=="string"||!remoteControlPending.has(id))return false;
    const task=remoteControlPending.get(id);remoteControlPending.delete(id);clearTimeout(task.timer);
    if(!result||typeof result!=="object"||JSON.stringify(result).length>4096){task.resolve({ok:false,error:"invalid-reply"});return false;}
    task.resolve(result);return true;
  });
  viewerStart();
  try{if(fs.existsSync(path.join(__dirname,"codec-host.cjs")))require("./codec-host.cjs").startScheduledBroadcastWorker?.();}catch(error){console.warn("DK Kinehall broadcast startup:",error.message);}
  cleanVoiceCacheTemporary();
  app.on("second-instance",(_event,argv,cwd)=>{try{if(home&&!home.isDestroyed()){if(home.isMinimized())home.restore();home.show();home.focus();}}catch(_){}enqueueExternal(argv,cwd);});
  ipcMain.handle("dk-library:language-get",(event,fallback)=>{
    if(!allowed(event)&&!onlyPlayer(event))throw Error("Language request rejected");
    return {language:readInterfaceLanguage(fallback),revision:languageRevision};
  });
  ipcMain.handle("dk-library:language-set",(event,value)=>{
    if((!allowed(event)&&!onlyPlayer(event))||!["en","ru"].includes(value))throw Error("Language request rejected");
    return writeInterfaceLanguage(value);
  });
  ipcMain.handle("dk-live-tv:atsc-status",event=>{
    if(!allowed(event)||activePage!=="library")throw Error("ATSC request rejected");
    return atscReady();
  });
  ipcMain.handle("dk-live-tv:atsc-run",(event,action,device)=>{
    if(!allowed(event)||activePage!=="library")throw Error("ATSC request rejected");
    if(action!=="cached")stopMetroPreview();return runAtsc(action,device,event.sender);
  });
  ipcMain.handle("dk-live-tv:atsc-cancel",event=>{
    if(!allowed(event)||activePage!=="library")throw Error("ATSC request rejected");
    return cancelAtsc();
  });
  ipcMain.handle("dk-live-tv:local-tuners",event=>{
    if(!onlyPlayer(event)&&!(allowed(event)&&activePage==="library"))throw Error("Tuner request rejected");
    return listLocalTVTuners();
  });
  ipcMain.handle("dk-live-tv:discover",event=>{
    if(!onlyPlayer(event)&&!(allowed(event)&&activePage==="library"))throw Error("Tuner request rejected");
    return discoverLiveTuners();
  });
  ipcMain.handle("dk-live-tv:lineup",(event,host)=>{
    if(!onlyPlayer(event)&&!(allowed(event)&&activePage==="library"))throw Error("Tuner request rejected");
    return loadLiveLineup(host);
  });
  ipcMain.handle("dk-live-tv:grant",(event,id)=>{
    if(!onlyPlayer(event)||typeof id!=="string")throw Error("Tuner request rejected");
    return grantLiveChannel(id);
  });
  ensureDVR();
  // Separate local-only virtual playout service. The original Live TV tuner, DVR
  // and Player bridges remain the sole owners of their existing routes.
  const virtualTV=new (require("./virtual-tv.cjs").VirtualTV)({
    app,getSources:getLibrarySources,inSource
  });
  const radioWikiInfo=c=>{if(!c||c.kind!=="radio")return null;const name=c.folderName||c.name;
    if(["GTA V","GTA Vice City"].includes(c.network)){const overrides={"VCPR":"Vice_City_Public_Radio","Custom Radio":"Custom_Radio_Stations","Self Radio":"Self_Radio"};const title=overrides[name]||name.replace(/ /g,"_");return {host:"gta.fandom.com",title,art:name!=="Custom Radio"&&name!=="Self Radio"};}
    return null;};
  const radioWikiCache=new Map(),radioWikiPending=new Map();let radioWikiActive=0;
  const gtaAssetBase="https://raw.githubusercontent.com/nyxn3t/GTA-Car-Radio/b68de110598ffbeedc2906393aa3844d2719e54b/logos/";
  const gtaVArt={"Channel X":"channel_x","East Los FM":"east_los_fm","FlyLo FM":"flylo_fm","Los Santos Rock Radio":"los_santos_rock_radio","Non-Stop-Pop FM":"non_stop_pop_fm","Radio Los Santos":"radio_los_santos","Radio Mirror Park":"radio_mirror_park","Rebel Radio":"rebel_radio","Soulwax FM":"soulwax_fm","Space 103.2":"space_103_2","Blue Ark":"the_blue_ark","Worldwide FM":"worldwide_fm","The Lowdown 91.1":"the_lowdown_91_1","Vinewood Boulevard Radio":"vinewood_boulevard_radio","West Coast Classics":"west_coast_classics"};
  const viceArt={"Flash FM":"flash.webp","Emotion 98.3":"emotion.webp","Radio Espantoso":"espant.webp","Fever 105":"fever.webp","K-Chat":"kchat.webp","VCPR":"vcpr.svg","V-Rock":"vrock.svg","Wave 103":"wave.svg","Wildstyle":"wild.webp"};
  const radioAsset=c=>{const name=c?.folderName||c?.name;const v=c?.network==="GTA V"?gtaVArt[name]:null,w=c?.network==="GTA Vice City"?viceArt[name]:null;return typeof v==="string"?gtaAssetBase+"gtav/"+v+".svg":typeof w==="string"?gtaAssetBase+"vicecity/"+w:"";};
  const directRadioArt=async url=>{const cache=logoDiskGet(url+"#radio-v2");if(cache&&["image/svg+xml","image/png","image/webp"].includes(cache.mime))return "data:"+cache.mime+";base64,"+cache.base64;const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000);try{const {reply}=await followStream(url,null,{signal:ctl.signal,timeout:12000});if(reply.statusCode!==200){reply.destroy();throw Error("Logo unavailable");}const data=await boundedBody(reply,512*1024);let row;
    if(url.endsWith(".svg")){const svg=data.toString("utf8").replace(/<!DOCTYPE\s+svg\s+PUBLIC\s+["'][^"']*["']\s+["'][^"']*["']\s*>/i,"");if(!/<svg\b/i.test(svg)||/<!DOCTYPE|<!ENTITY|<\s*(?:script|foreignObject|iframe|object|embed|animate|set)\b|\bon[a-z]+\s*=|@import|(?:xlink:)?href\s*=\s*["'](?!#)/i.test(svg))throw Error("Unsafe SVG");row={mime:"image/svg+xml",base64:Buffer.from(svg).toString("base64")};}
    else if(url.endsWith(".webp")&&data.length>=16&&data.toString("ascii",0,4)==="RIFF"&&data.toString("ascii",8,12)==="WEBP"){row={mime:"image/webp",base64:data.toString("base64")};}
    else{let img=nativeImage.createFromBuffer(data);if(img.isEmpty())throw Error("Unreadable logo");const size=img.getSize(),ratio=Math.min(1,256/Math.max(size.width,size.height));img=img.resize({width:Math.max(1,Math.round(size.width*ratio)),height:Math.max(1,Math.round(size.height*ratio))});row={mime:"image/png",base64:img.toPNG().toString("base64")};}
    if(row.base64.length>390000)throw Error("Logo too large");logoDiskPut(url+"#radio-v2",row);return "data:"+row.mime+";base64,"+row.base64;}finally{clearTimeout(timer);}};
  const radioWait=[];const radioAcquire=()=>new Promise(resolve=>{if(radioWikiActive<3){radioWikiActive++;resolve();}else radioWait.push(resolve);});const radioRelease=()=>{const next=radioWait.shift();if(next)next();else radioWikiActive--;};

  const radioWikiCached=c=>{const local=virtualTV.radioArtwork(c);if(local.startsWith("data:image/png;"))return local;return radioWikiCache.get(c?.id)?.art||local;};
  const radioWikiArtwork=async c=>{const fallback=radioWikiCached(c),info=radioWikiInfo(c);if(!info?.art||fallback.startsWith("data:image/png;"))return fallback;if(radioWikiPending.has(c.id))return radioWikiPending.get(c.id);if(radioWikiCache.get(c.id)?.art||Date.now()-(radioWikiCache.get(c.id)?.at||0)<60000)return fallback;
    const work=(async()=>{await radioAcquire();let art="";const asset=radioAsset(c);if(asset){try{art=await directRadioArt(asset);}catch(_){}}if(art){radioWikiCache.set(c.id,{at:Date.now(),art});return radioWikiCached(c);}try{const url=new URL("https://"+info.host+"/api.php");url.search=new URLSearchParams({action:"query",format:"json",redirects:"1",prop:"pageimages",piprop:"thumbnail|name",pithumbsize:"320",titles:info.title}).toString();const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const {reply}=await followStream(url.href,null,{signal:ctl.signal,timeout:8000});if(reply.statusCode!==200){reply.destroy();throw Error("Wiki unavailable");}const result=JSON.parse((await boundedBody(reply,256*1024)).toString("utf8"));const page=Object.values(result.query?.pages||{})[0],src=page?.thumbnail?.source;if(!src||!page.pageimage)throw Error("No station artwork");const imageURL=new URL(src);if(imageURL.protocol!=="https:"||!["static.wikia.nocookie.net","static.wikia.com","vignette.wikia.nocookie.net"].includes(imageURL.hostname))throw Error("Unexpected image host");const data=await liveResource(imageURL.href,"logo");if(!/^image\/(png|jpeg|webp|gif)$/.test(data.mime))throw Error("Unsupported artwork");if(data.mime==="image/webp"&&data.base64.length<390000){const bytes=Buffer.from(data.base64,"base64");if(bytes.length>=16&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"){art="data:image/webp;base64,"+data.base64;}}if(!art){let image=nativeImage.createFromBuffer(Buffer.from(data.base64,"base64"));if(image.isEmpty())throw Error("Invalid artwork");const size=image.getSize(),ratio=Math.min(1,256/Math.max(size.width,size.height));image=image.resize({width:Math.max(1,Math.round(size.width*ratio)),height:Math.max(1,Math.round(size.height*ratio))});const png=image.toPNG();if(png.length>290000)throw Error("Artwork too large");art="data:image/png;base64,"+png.toString("base64");}}finally{clearTimeout(timer);}}catch(_){}radioWikiCache.set(c.id,{at:Date.now(),art});while(radioWikiCache.size>128)radioWikiCache.delete(radioWikiCache.keys().next().value);return radioWikiCached(c);})().finally(()=>{radioRelease();radioWikiPending.delete(c.id);});radioWikiPending.set(c.id,work);return work;};
  virtualTV.startRadioMonitor();
  app.once("before-quit",()=>virtualTV.close());
  ipcMain.handle("dk-library:metro-tile-media",async(event,action,row)=>{
    if(!allowed(event))throw Error("Tile media request rejected");
    if(action==="player-silent"){if(activePage!=="library"){setPlayerTileSilent(false);return false;}setPlayerTileSilent(row?.on===true);return true;}
    if(action==="close")return closeMetroTile(row?.token);
    if(action==="audio"){const p=metroTileGrants.get(row?.token);return activePage==="library"&&!!p&&previewAudio(p,row.on===true);}
    if(activePage!=="library"||!["resume","radio"].includes(action))throw Error("Tile preview unavailable");
    for(const [token,p] of metroTileGrants)if(p.kind===action)closeMetroTile(token);
    const token=randomBytes(24).toString("hex"),port=await startNetworkProxy();let p={kind:action,radio:action==="radio",timer:null};
    if(action==="resume"){
      const checked=await native.checkVideo(String(row?.id||""),String(row?.path||""));p.target=checked.target;p.position=Math.max(0,Math.min(86400,Number(row?.position)||0));
    }else{
      if(worldRadioId(row?.id)){if(!worldRadioMap.has(row.id))await worldRadioDirectory();const station=worldRadioMap.get(row.id);if(!station)throw Error("Station no longer in directory");await streamTarget(station.url);const detected=await preflightLiveStream(station.url,null);p.grant=await grantExplicitLiveStream(station.url,null,detected);p.worldRadio=true;}else{
      const channel=virtualTV.channels.find(c=>c.id===row?.id&&c.kind==="radio");if(!channel)throw Error("Unknown radio station");
      const station=await virtualTV.tuningRow(channel);if(!station.count||station.offAir)throw Error("Radio station off air");
      const grantToken=randomBytes(24).toString("hex");networkGrants.set(grantToken,{virtual:station.url,virtualId:station.id,clients:new Set()});p.grant={token:grantToken,src:"http://127.0.0.1:"+port+"/media/"+grantToken};
      }
    }
    if(activePage!=="library"){if(p.grant)dropTVGrant(p.grant.token);throw Error("Tile preview cancelled");}
    for(const [old,x] of metroTileGrants)if(x.kind===action)closeMetroTile(old);
    p.timer=setTimeout(()=>closeMetroTile(token),action==="radio"?10*60*1000:6*60*60*1000);p.timer.unref?.();metroTileGrants.set(token,p);
    return {token,src:p.radio&&!p.worldRadio?p.grant.src+".webm":"http://127.0.0.1:"+port+"/metro-tile/"+token,offset:p.position||0};
  });
  ipcMain.handle("dk-live-tv:metro-preview",async(event,action,row)=>{
    if(!allowed(event))throw Error("Preview request rejected");
    if(action==="stop"){stopMetroPreview();return true;}
    if(action==="audio"){if(activePage!=="library"||row?.token!==metroPreview?.token)return false;return previewAudio(metroPreview,row.on===true);}
    if(action==="programme"){if(activePage!=="library"||row?.token!==metroPreview?.token)return null;return virtualTV.currentProgramme(metroPreview.grant.token); }
    if(action!=="start"||activePage!=="library")throw Error("Preview unavailable");
    stopMetroPreview();const epoch=metroPreviewEpoch;let grant=null;
    try{
      if(!row||typeof row.value!=="string"||row.value.length>4096)throw Error("Invalid preview channel");
      if(row.kind==="virtual"){
        const channel=virtualTV.channels.find(c=>c.id===row.value&&c.kind!=="radio");if(!channel)throw Error("Unknown TV channel");
        const item=await virtualTV.tuningRow(channel);
        if(!item.count||item.offAir)throw Error("Channel off air");const port=await startNetworkProxy(),token=randomBytes(24).toString("hex");
        networkGrants.set(token,{virtual:item.url,virtualId:item.id,clients:new Set()});grant={token,src:"http://127.0.0.1:"+port+"/media/"+token};
      }else if(row.kind==="atsc"){
        const device=row.value.split("|")[0];if(atscJob||[...networkGrants.values()].some(e=>e.atsc?.device===device))throw Error("Antenna in use");
        grant=await grantAtsc(row.value,event.sender,epoch);
      }else if(row.kind==="tuner")grant=await grantLiveChannel(row.value);
      else if(row.kind==="url"){const detected=await preflightLiveStream(row.value,row.headers);grant=await grantExplicitLiveStream(row.value,row.headers,detected);}
      else throw Error("Unsupported preview");
      if(epoch!==metroPreviewEpoch||activePage!=="library")throw Error("Preview cancelled");
      const port=await startNetworkProxy();if(epoch!==metroPreviewEpoch||activePage!=="library")throw Error("Preview cancelled");
      const token=randomBytes(24).toString("hex");
      metroPreview={token,grant,child:null,response:null,timer:setTimeout(()=>{if(metroPreview?.token===token)stopMetroPreview();},610000)};
      const src=row.kind==="virtual"?grant.src+".webm":"http://127.0.0.1:"+port+"/metro-preview/"+token;grant=null;return {src,token};
    }finally{if(grant)dropTVGrant(grant.token);}
  });
  ipcMain.handle("dk-live-tv:radio-wheel",async(event,action,value)=>{
    if(!onlyPlayer(event)||activePage!=="player")throw Error("Radio selection rejected");
    if(action==="list"){
      const state=await virtualTV.status("radio");const local=state.rows.filter(r=>r.radio&&r.count&&!r.offAir).map(r=>({id:r.id,name:r.name,network:r.network,number:r.number,artwork:radioWikiCached(virtualTV.channels.find(c=>c.id===r.id))}));
      return [...local,...(worldRadioRows||[]).map(r=>({id:r.id,name:r.name,network:"World Radio",country:r.country}))];
    }
    const prior=networkGrants.get(value?.token);
    if(action!=="tune"||typeof value?.id!=="string"||!prior||!(prior.internetRadio||prior.radioBufferEligible||virtualTV.channels.some(c=>c.id===prior.virtualId&&c.kind==="radio")))throw Error("Radio selection rejected");
    if(worldRadioId(value.id)){
      const row=worldRadioMap.get(value.id);if(!row)throw Error("Station unavailable");if(prior.guideChannel?.value===row.id)return true;
      await streamTarget(row.url);const detected=await preflightLiveStream(row.url);
      if(activePage!=="player"||!networkGrants.has(value.token))throw Error("Station changed");
      const grant=await grantExplicitLiveStream(row.url,null,detected);
      try{if(activePage!=="player"||!networkGrants.has(value.token))throw Error("Station changed");grant.radio=true;grant.radioStationId=row.id;grant.transport="http";grant.programme={kind:"radio",audioOnly:true,internet:true,network:"World Radio",channel:row.name,title:"Live broadcast",start:0,end:0};const entry=networkGrants.get(grant.token);entry.guideChannel={kind:"radio",value:row.id,name:row.name};entry.internetRadio=true;entry.radioBufferEligible=true;entry.radioProgramme=grant.programme;player.webContents.send("dk-live-tv:play-channel",{grant,name:row.name,artwork:"",surf:true});return true;}catch(error){dropTVGrant(grant.token);throw error;}
    }
    const previous=virtualTV.channels.find(c=>c.id===prior.virtualId&&c.kind==="radio");const state=await virtualTV.status("radio"),row=state.rows.find(r=>r.id===value.id&&r.radio&&r.count&&!r.offAir);
    if(!row||activePage!=="player"||!networkGrants.has(value.token))throw Error("Station unavailable");
    if(row.id===previous?.id)return true;if(networkGrants.size>=256)throw Error("Network media queue is full");
    const port=await startNetworkProxy(),token=randomBytes(24).toString("hex"),channel=virtualTV.channels.find(c=>c.id===row.id);
    if(activePage!=="player"||!networkGrants.has(value.token))throw Error("Station changed");
    networkGrants.set(token,{virtual:row.url,virtualId:row.id,clients:new Set(),guideChannel:{kind:"virtual",value:row.id,name:row.name},radioBufferEligible:true});
    const grant={token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"virtual",fastSrc:"http://127.0.0.1:"+port+"/media/"+token+".webm",programme:row.programme,radio:true,radioStationId:row.id,radioWiki:!!radioWikiInfo(channel),radioArtwork:radioWikiCached(channel)};
    try{player.webContents.send("dk-live-tv:play-channel",{grant,name:row.name,artwork:"",surf:true});return true;}catch(e){dropTVGrant(token);throw e;}
  });
  const resumePrompted=new Set();let resumePromptOpen=false;
  ipcMain.handle("dk-live-tv:resume-prompt",async(event,token,instance)=>{
    if(!onlyPlayer(event)||!(activePage==="player"||guidePlayerCompact)||!networkGrants.get(token)?.virtual||resumePromptOpen)return false;
    const p=virtualTV.currentProgramme(token);if(!p?.id||p.instance!==instance||p.estimated||!["movie","tv"].includes(p.kind)||resumePrompted.has(instance))return false;
    resumePrompted.add(instance);if(resumePrompted.size>200)resumePrompted.delete(resumePrompted.values().next().value);resumePromptOpen=true;
    try{const answer=await dialog.showMessageBox(home,{type:"question",buttons:["Add to Continue Watching","Not now"],defaultId:0,cancelId:1,message:"Add "+String(p.title||"this programme").slice(0,200)+" to Continue Watching?",detail:"Your viewing position will be saved so you can finish it later."});return answer.response===0;}finally{resumePromptOpen=false;}
  });
  ipcMain.handle("dk-live-tv:programme",(event,token)=>{if(!onlyPlayer(event))return null;const entry=networkGrants.get(token);if(entry?.virtual)return virtualTV.currentProgramme(token);if(entry?.internetRadio&&entry.radioProgramme)return {...entry.radioProgramme,music:entry.radioMusic||null};return null;});
  ipcMain.handle("dk-live-tv:virtual",(event,action,value)=>{
    if(["radio-wiki","radio-artwork"].includes(action)){if(!(allowed(event)&&(activePage==="library"||action==="radio-artwork"))&&!(onlyPlayer(event)&&(activePage==="player"||action==="radio-artwork")))throw Error("Radio request rejected");const c=virtualTV.channels.find(c=>c.kind==="radio"&&c.id===value);if(!c)throw Error("Unknown radio station");if(action==="radio-artwork")return radioWikiArtwork(c);const info=radioWikiInfo(c);if(!info)throw Error("No station Wiki");return shell.openExternal("https://"+info.host+"/wiki/"+encodeURIComponent(info.title)).then(()=>true);}
    if(!allowed(event)||activePage!=="library"&&!(action==="status"&&["radio","tv"].includes(value)))throw Error("Virtual TV request rejected");
    if(action==="radio-network-source"&&value==="GTA Vice City")return shell.openExternal("https://www.youtube.com/playlist?list=PLLvWV__Bn2_PScPt0yoDe1f_kdJq58fGR").then(()=>true);
    if(action==="radio-hardware-status")return virtualTV.hardwareStatus();
    if(action==="radio-hardware-tune")return (async()=>{
      const receiver=await virtualTV.hardwareGrant(value);if(networkGrants.size>=256)throw Error("Network media queue is full");
      const port=await startNetworkProxy(),token=randomBytes(24).toString("hex");networkGrants.set(token,{virtual:receiver.url,hardwareRadio:{device:value.device,band:value.band,hz:Number(value.hz)},clients:new Set()});
      const grant={token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"virtual",radio:true,programme:receiver.programme};
      try{await openPlayer(null,false,true);if(!installedWindow()||activePage!=="library")throw Error("Player unavailable");showPage("player");player.webContents.send("dk-live-tv:play-channel",{grant,name:receiver.label,artwork:""});return true;}catch(error){dropTVGrant(token);throw error;}
    })();
    if(action==="bulk-radio-folder"||action==="bulk-radio-drop")return (async()=>{
      const network=typeof value?.network==="string"?value.network:"";
      if(!virtualTV.channels.some(c=>c.kind==="radio"&&c.network===network))throw Error("Choose a radio network");
      const selected=action==="bulk-radio-drop"?{canceled:false,filePaths:Array.isArray(value?.paths)?value.paths.filter(x=>typeof x==="string"&&path.isAbsolute(x)).slice(0,100):[]}:await dialog.showOpenDialog({title:"Choose radio recordings folder",properties:["openDirectory"]});
      if(selected.canceled)return {canceled:true};
      const result=await virtualTV.bulkImportRadio(network,selected.filePaths);
      return {result,state:await virtualTV.status("radio")};
    })();
    if(action==="radio-artwork-pick"||action==="radio-artwork-reset")return (async()=>{
      const id=String(value||""),c=virtualTV.channels.find(c=>c.id===id&&c.kind==="radio");if(!c)throw Error("Unknown radio station");
      if(action==="radio-artwork-reset"){virtualTV.saveRadioArtwork(id,null);return virtualTV.status("radio");}
      const picked=await dialog.showOpenDialog(home,{title:"Choose radio station artwork",properties:["openFile"],filters:[{name:"Image",extensions:["png","jpg","jpeg","webp"]}]});
      if(picked.canceled||!picked.filePaths[0])return virtualTV.status("radio");
      const file=picked.filePaths[0],st=await fs.promises.lstat(file);
      if(!st.isFile()||st.isSymbolicLink()||st.size>12*1024*1024)throw Error("Choose an image smaller than 12 MB");
      const bytes=await fs.promises.readFile(file);if(bytes.length>12*1024*1024)throw Error("Image too large");
      const image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())throw Error("Image could not be decoded");
      const size=image.getSize();if(!size.width||!size.height)throw Error("Invalid image dimensions");
      const ratio=Math.min(1,256/Math.max(size.width,size.height)),png=image.resize({width:Math.max(1,Math.round(size.width*ratio)),height:Math.max(1,Math.round(size.height*ratio)),quality:"best"}).toPNG();
      virtualTV.saveRadioArtwork(id,png);return virtualTV.status("radio");
    })();
    if(action==="open-station-folder")return virtualTV.handle("station-folder",value).then(folder=>shell.openPath(folder)).then(error=>{if(error)throw Error(error);return true;});
    if(action==="import-station-media"||action==="drop-station-media")return (async()=>{
      const folder=await virtualTV.handle("station-folder",value?.id);
      const selected=action==="drop-station-media"?{canceled:false,filePaths:Array.isArray(value?.paths)?value.paths.filter(x=>typeof x==="string"&&path.isAbsolute(x)).slice(0,100):[]}:await dialog.showOpenDialog({title:"Add station media",properties:["openFile","multiSelections"],filters:[{name:"Audio and video",extensions:["mp3","flac","m4a","aac","ogg","opus","wav","wma","aiff","aif","alac","mp4","mkv","webm","avi","mov","mpeg","mpg","m4v"]}]});
      if(selected.canceled)return virtualTV.status("radio");
      for(const file of selected.filePaths){
        if(!/\.(?:mp3|flac|m4a|aac|ogg|opus|wav|wma|aiff|aif|alac|mp4|mkv|webm|avi|mov|mpeg|mpg|m4v)$/i.test(file))continue;
        const st=await fs.promises.lstat(file);if(!st.isFile()||st.isSymbolicLink())continue;
        await fs.promises.copyFile(file,path.join(folder,path.basename(file)),fs.constants.COPYFILE_EXCL).catch(e=>{if(e.code!=="EEXIST")throw e;});
      }return virtualTV.status("radio");
    })();
    return virtualTV.handle(String(action),value);
  });
  ipcMain.handle("dk-live-tv:check",(event,url,force)=>{
    if(!allowed(event)||activePage!=="library")throw Error("TV check rejected");return checkTV(url,force===true);
  });
  ipcMain.handle("dk-live-tv:played",(event,token)=>{
    if(!onlyPlayer(event))return false;const e=networkGrants.get(token);if(!e?.url||e.lan)return false;rememberCheck(e.url.href,"working");return true;
  });
  ipcMain.handle("dk-live-tv:guide-cache",(event,action,value)=>{
    if(!allowed(event)||activePage!=="library")throw Error("Guide cache rejected");
    if(action==="read")return tvRead("guide.json",null);
    if(action==="write"&&value&&Array.isArray(value.programs)&&Array.isArray(value.names)&&value.programs.length<=10000&&value.names.length<=40000){tvWrite("guide.json",value);return true;}throw Error("Invalid guide cache");
  });
  ipcMain.handle("dk-live-tv:dvr",async(event,action,row)=>{
    if(!allowed(event)||activePage!=="library")throw Error("Recording request rejected");
    const s=getDVR();
    if(action==="folder"){const picked=await dialog.showOpenDialog(home,{properties:["openDirectory","createDirectory"]});if(!picked.canceled&&picked.filePaths[0]){s.folder=fs.realpathSync(picked.filePaths[0]);saveDVR();}}
    else if(action==="add")newDVRJob(row);
    else if(action==="series"){const url=tvURL(row?.url),title=tvString(row?.title);if(!url||!title||!s.folder)throw Error("Invalid series or recording folder");if(!s.series.some(x=>x.url===url&&x.title===title)&&s.series.length<100){s.series.push({url,title});saveDVR();}newDVRJob(row);}
    else if(action==="sync")updateSeries(row);
    else if(action==="cancel"){const j=s.jobs.find(x=>x.id===row);if(j&&["scheduled","recording"].includes(j.state)){const recording=j.state==="recording";j.state="cancelled";if(recording)dvrChild?.kill("SIGINT");saveDVR();}}
    else if(action==="remove-job"){const at=s.jobs.findIndex(x=>x.id===row);if(at>=0&&!["scheduled","recording"].includes(s.jobs[at].state)){s.jobs.splice(at,1);saveDVR();}} // History only; never delete a recording file.
    else if(action==="remove-series"){s.series=s.series.filter(x=>!(x.url===row?.url&&x.title===row?.title));saveDVR();}
    else if(action!=="status")throw Error("Unknown recording action");
    return s;
  });
  ipcMain.handle("dk-live-tv:buffer",async(event,action,token)=>{
    if(!onlyPlayer(event))throw Error("Buffer request rejected");
    if(action==="start")return startBuffer(token);
    if(action==="snapshot")return snapshotBuffer(token);
    if(action==="status"){const b=bufferJob;if(!b||b.source!==token)return {active:false,segments:0};let segments=0;try{segments=fs.readFileSync(path.join(b.dir,"live.m3u8"),"utf8").split(/\r?\n/).filter(x=>/^seg-\d{8}\.ts$/.test(x)).length;}catch(_){}return {active:true,segments};}
    if(action==="stop"){if(bufferJob?.source===token)return stopBuffer();return false;}
    throw Error("Invalid buffer action");
  });
  ipcMain.handle("dk-live-tv:catalog",(event,rows)=>{
    if(!allowed(event)||activePage!=="library")throw Error("TV catalog request rejected");
    return matchTvCatalog(rows);
  });
  ipcMain.handle("dk-live-tv:resource",(event,url,kind,guideNames=[])=>{
    if(!allowed(event)||activePage!=="library")throw Error("TV resource request rejected");
    if(kind==="playlist"&&(url===worldRadioEndpoint||url===worldRadioEndpoint+"&refresh=1"))return worldRadioDirectory(url.endsWith("&refresh=1")).then(rows=>({text:JSON.stringify(rows),url:worldRadioEndpoint,stale:worldRadioStale,scannedAt:worldRadioAt}));
    if(kind==="catalog")throw Error("Use channel catalog lookup");return liveResource(url,kind,kind==="guide"&&Array.isArray(guideNames)?guideNames:[]);
  });
  ipcMain.handle("dk-live-tv:record-atsc",(event,action,token,title="")=>{
    if(!onlyPlayer(event)||activePage!=="player"||typeof token!=="string"||!/^[a-f0-9]{48}$/.test(token))
      throw Error("Antenna recording request rejected");
    if(action==="stop"){
      if(atscRecording?.owner!==event.sender.id||atscRecording?.token!==token)throw Error("Recording not active");
      return endAtscRecording(token);
    }
    if(action!=="start")throw Error("Unknown recording action");
    if(atscRecording)throw Error("An antenna recording is already running");
    const source=networkGrants.get(token)?.atsc;
    if(!source?.process||source.process.killed||!source.response||source.response.destroyed)
      throw Error("Antenna channel must be playing before recording");
    const folder=recordingsFolder(),stamp=new Date().toISOString().replace(/[:.]/g,"-");
    const name=String(title||"Antenna").replace(/[^a-zA-Z0-9 _-]/g,"").trim().slice(0,70)||"Antenna";
    const base=name+"-"+stamp;
    let destination=path.join(folder,base+".ts"),suffix=2;
    while(fs.existsSync(destination))destination=path.join(folder,base+"-"+suffix++ +".ts");
    const temp=destination+".partial-"+randomBytes(8).toString("hex");
    const fd=fs.openSync(temp,"wx",0o600);
    atscRecording={token,fd,temp,dest:destination,process:source.process,owner:event.sender.id,bytes:0,reconnectTimer:null};
    return {name:path.basename(destination),folder,started:Date.now(),format:"mpegts"};
  });
  ipcMain.handle("dk-live-tv:channel-step",async(event,token,direction)=>{
    if(!onlyPlayer(event)||typeof token!=="string"||!/^[a-f0-9]{48}$/.test(token)||![1,-1].includes(direction))
      throw Error("Antenna navigation rejected");
    const entry=networkGrants.get(token);
    if(entry?.hardwareRadio){const cfg=entry.hardwareRadio,step=cfg.band==="FM"?200000:10000,min=cfg.band==="FM"?87500000:530000,max=cfg.band==="FM"?108000000:1710000;let hz=cfg.hz+direction*step;if(hz>max)hz=min;if(hz<min)hz=max;
      const receiver=await virtualTV.hardwareGrant({...cfg,hz});if(networkGrants.size>=256)throw Error("Network media queue is full");const port=await startNetworkProxy(),nextToken=randomBytes(24).toString("hex");networkGrants.set(nextToken,{virtual:receiver.url,hardwareRadio:{...cfg,hz},clients:new Set()});
      const grant={token:nextToken,src:"http://127.0.0.1:"+port+"/media/"+nextToken,transport:"virtual",radio:true,programme:receiver.programme};try{player.webContents.send("dk-live-tv:play-channel",{grant,name:receiver.label,artwork:"",surf:true});}catch(error){dropTVGrant(nextToken);throw error;}return {name:receiver.label};}
    if(entry?.internetRadio&&worldRadioId(entry.guideChannel?.value)){
      const rows=await worldRadioDirectory(),row=radioAdjacent(rows,entry.guideChannel.value,direction);
      if(!row)throw Error("No adjacent World Radio station");
      if(row.id===entry.guideChannel.value)return {name:row.name};
      await streamTarget(row.url);
      const detected=await preflightLiveStream(row.url);
      if(!networkGrants.has(token))throw Error("Station changed");
      const grant=await grantExplicitLiveStream(row.url,null,detected);
      try{
       if(!networkGrants.has(token))throw Error("Station changed");
       grant.radio=true;grant.radioStationId=row.id;grant.transport="http";
       grant.programme={kind:"radio",audioOnly:true,internet:true,network:"World Radio",channel:row.name,title:"Live broadcast",start:0,end:0};
       const next=networkGrants.get(grant.token);next.guideChannel={kind:"radio",value:row.id,name:row.name};next.internetRadio=true;next.radioBufferEligible=true;next.radioProgramme=grant.programme;
       player.webContents.send("dk-live-tv:play-channel",{grant,name:row.name,artwork:"",surf:true});return {name:row.name};
      }catch(error){dropTVGrant(grant.token);throw error;}
    }
    const radioChannel=entry?.virtualId&&virtualTV.channels.find(c=>c.id===entry.virtualId&&c.kind==="radio");
    if(radioChannel){
      const state=await virtualTV.status("radio"),rows=state.rows.filter(r=>r.radio&&!r.offAir&&r.network===radioChannel.network).sort((a,b)=>Number(a.number)-Number(b.number));
      if(!rows.length)throw Error("No radio stations are on air");
      const index=rows.findIndex(r=>r.id===radioChannel.id),row=rows[(index+direction+rows.length)%rows.length];
      if(row.id===radioChannel.id)return {number:row.number,name:row.name};
      if(networkGrants.size>=256)throw Error("Network media queue is full");
      const port=await startNetworkProxy(),nextToken=randomBytes(24).toString("hex");
      networkGrants.set(nextToken,{virtual:row.url,virtualId:row.id,clients:new Set(),guideChannel:{kind:"virtual",value:row.id,name:row.name},radioBufferEligible:true});
      const grant={token:nextToken,src:"http://127.0.0.1:"+port+"/media/"+nextToken,transport:"virtual",fastSrc:"http://127.0.0.1:"+port+"/media/"+nextToken+".webm",programme:row.programme,radio:true,radioStationId:row.id,radioWiki:!!radioWikiInfo(virtualTV.channels.find(c=>c.id===row.id)),radioArtwork:radioWikiCached(virtualTV.channels.find(c=>c.id===row.id))};
      try{player.webContents.send("dk-live-tv:play-channel",{grant,name:row.name,artwork:"",surf:true});}catch(error){dropTVGrant(nextToken);throw error;}
      return {number:row.number,name:row.name};
    }
    const current=entry?.atsc;
    if(!current)throw Error("No active antenna or radio channel");
    const device=current.device,stored=await runAtsc("cached",device,event.sender);
    const channels=stored.channels.filter(r=>r&&/^[0-9]{1,4}[.][0-9]{1,4}$/.test(r.number||"")&&
      r.program>0&&/^[0-9]{7,10}$/.test(r.frequency||""));
    if(channels.length<2)throw Error("Scan more antenna channels to use Previous and Next");
    const value=r=>{const n=r.number.split(".").map(Number);return n[0]*10000+n[1];};
    channels.sort((a,b)=>value(a)-value(b));
    const index=channels.findIndex(r=>r.number===current.number);
    if(index<0)throw Error("Current channel missing from antenna scan; rescan channels");
    const selected=channels[(index+direction+channels.length)%channels.length];
    const grant=await grantAtsc(device+"|"+selected.number,event.sender);
    const named=String(selected.name||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    const logos={ksnw:"nbc",ksnwdt:"nbc",tmundo:"telemundo",kpts:"pbs",kptshd:"pbs",explore:"pbs",kptskid:"pbs_kids",kake:"abc",kakedt:"abc",kwch:"cbs",kwchdt:"cbs",ksas:"fox",ksastv:"fox",kscw:"cw",kscwdt:"cw",ion:"ion",busted:"busted",create:"create"};
    const isWichita=channels.some(r=>/^(?:KSNW|KPTS|KAKE|KWCH)/i.test(String(r.name||"")));
    const regional={"3.1":"nbc","3.2":"telemundo","3.3":"ion","3.4":"busted",
      "8.1":"pbs","8.2":"pbs","8.3":"create","8.4":"pbs_kids",
      "10.1":"abc","10.2":"metv","10.3":"bounce","10.4":"ion_plus",
      "12.1":"cbs","12.3":"heroes","12.4":"outlaw",
      "24.1":"fox","24.2":"mynetworktv","24.3":"comet",
      "33.1":"cw","33.2":"catchy","33.3":"365blk","33.4":"starttv"};
    const artworkName=logos[named]||(isWichita?regional[selected.number]:null);
    const artwork=artworkName?"./assets/channel_logos/builtin/"+artworkName+".bmp":"";
    try{player.webContents.send("dk-live-tv:play-channel",{grant,name:selected.name,artwork,surf:true,channel:{kind:"atsc",device,number:selected.number,name:selected.name}});}
    catch(error){dropTVGrant(grant.token);throw error;}
    return {number:selected.number,name:selected.name};
  });
  ipcMain.handle("dk-live-tv:play",async(event,kind,value,name,artwork,alternates=[],httpHeaders=null,stayInGuide=false)=>{
    if(!allowed(event)||activePage!=="library"||!["tuner","url","atsc","virtual","radio"].includes(kind)||
       typeof value!=="string"||typeof name!=="string"||name.length>250)throw Error("Live TV request rejected");
    let grant=null;
    try{
      stopMetroPreview();
      let station=null;
      if(kind==="radio"){if(!worldRadioId(value))throw Error("Invalid internet radio station");if(!worldRadioMap.has(value))await worldRadioDirectory();station=worldRadioMap.get(value);if(!station)throw Error("Station no longer in directory");await streamTarget(station.url);name=station.name;}
      const candidates=station?[station.url]:kind==="url"?[value,...(Array.isArray(alternates)?alternates.slice(0,2):[])]:[value];
      let selected=-1,lastChannelError=null;
      for(let i=0;i<candidates.length;i++){
        if(typeof candidates[i]!=="string"||candidates[i].length>4096)continue;
        try{
          if(i>0){const other=new URL(candidates[i]);if(privateIPv4(other.hostname))continue;}
          const detected=kind==="url"||station?await preflightLiveStream(candidates[i],station?null:httpHeaders):null;
          grant=kind==="virtual"?await (async()=>{
            const channel=virtualTV.channels.find(c=>c.id===candidates[i]);if(!channel)throw Error("Unknown local channel");
            const row=await virtualTV.tuningRow(channel);
            if(!row||!row.count||row.offAir)throw Error("My TV channel has no indexed media");
            if(networkGrants.size>=256)throw Error("Network media queue is full");
            const port=await startNetworkProxy(),token=randomBytes(24).toString("hex");
            networkGrants.set(token,{virtual:row.url,virtualId:row.id,clients:new Set()});
            return {token,src:"http://127.0.0.1:"+port+"/media/"+token,transport:"virtual",fastSrc:"http://127.0.0.1:"+port+"/media/"+token+".webm",programme:row.programme,radio:row.radio,radioStationId:row.radio?row.id:"",radioWiki:row.radio&&!!radioWikiInfo(channel),radioArtwork:row.radio?radioWikiCached(channel):""};
          })():kind==="tuner"?await grantLiveChannel(candidates[i]):kind==="atsc"?await grantAtsc(candidates[i],event.sender):await grantExplicitLiveStream(candidates[i],station?null:httpHeaders,detected);if(station){grant.radio=true;grant.radioStationId=station.id;grant.transport="http";grant.programme={kind:"radio",audioOnly:true,internet:true,network:"World Radio",channel:station.name,title:"Live broadcast",start:0,end:0};}selected=i;break;
        }catch(error){lastChannelError=error;if(kind==="atsc"||kind==="virtual")throw error;}
      }
      if(!grant)throw Error(lastChannelError?.message||"No working source for this channel");
      const entry=networkGrants.get(grant.token);
      if(entry){entry.guideChannel={kind,value,name};entry.radioBufferEligible=grant.radio===true;if(station){entry.internetRadio=true;entry.radioProgramme=grant.programme;}}
      if(kind==="url"&&entry?.url&&!grant.radio){entry.iptvCompatibleSource=grant.src;grant.iptvCompatibleSrc="http://127.0.0.1:"+(new URL(grant.src)).port+"/iptv-compatible/"+grant.token;}
      if(kind==="url"&&entry&&!entry.lan)entry.alternates=[...new Set(candidates.slice(selected+1).filter(x=>typeof x==="string"&&x.length<=4096))].slice(0,2);
      await openPlayer(null,false,true);
      if(!installedWindow()||activePage!=="library")throw Error("Player unavailable");
      if(stayInGuide!==true&&!grant.radio)showPage("player");
      const art=typeof artwork==="string"&&artwork.length<=400000&&(/^(?:data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml);base64,[A-Za-z0-9+/=]+|\.\/assets\/channel_logos\/builtin\/[A-Za-z0-9_.%()-]+\.bmp)$/.test(artwork))?artwork:"";
      const channel=kind==="url"?{kind,url:value,name,httpHeaders:sanitizeTVHeaders(httpHeaders)}:kind==="virtual"?{kind,id:value,name}:kind==="atsc"?{kind,device:value.split("|")[0],number:value.split("|")[1],name}:kind==="tuner"&&liveLineup.has(value)?{kind,id:value,host:new URL(liveLineup.get(value).url).hostname,number:liveLineup.get(value).number,name}:null;
      player.webContents.send("dk-live-tv:play-channel",{grant,name,artwork:art,surf:stayInGuide===true||grant.radio===true,channel});
      grant=null;
      return true;
    }finally{if(grant)dropTVGrant(grant.token);}
  });
  ipcMain.handle("dk-network:diagnostics",(event,action)=>{
    if(!allowed(event)||activePage!=="library"||!["status","sample"].includes(action))throw Error("Network diagnostics request rejected");
    return action==="sample"?networkDiagCapture():networkDiagSample();
  });
  ipcMain.handle("dk-network:cast-start",(event,id,source,quality)=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");return castStart(id,source,quality);
  });
  ipcMain.handle("dk-network:cast-control",(event,action,value)=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");return castControl(action,value);
  });
  ipcMain.handle("dk-network:renderers",event=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");return discoverRenderers();
  });
  ipcMain.handle("dk-network:discover",event=>{
    if(!onlyPlayer(event)&&!(allowed(event)&&activePage==="library"))throw Error("Network request rejected");return discoverNetwork();
  });
  ipcMain.handle("dk-network:register",(event,value)=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");
    return registerNetworkServer(value);
  });
  ipcMain.handle("dk-network:description",(event,id)=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");return networkDescription(id);
  });
  ipcMain.handle("dk-network:browse",(event,id,control,type,objectId,start,query=null)=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");return browseNetwork(id,control,type,objectId,start,query);
  });
  ipcMain.handle("dk-network:grant",(event,id,url)=>{
    if(!onlyPlayer(event))throw Error("Network request rejected");return id===null?grantExplicitLiveStream(url):grantNetwork(id,url);
  });
  ipcMain.handle("dk-network:dash-grant",(event,url,language)=>{
    if(!onlyPlayer(event))throw Error("DASH request rejected");return grantDASH(url,language);
  });
  ipcMain.handle("dk-network:transfer-grant",(event,url,language)=>{
    if(!onlyPlayer(event))throw Error("Remote file request rejected");return grantTransfer(url,language);
  });
  ipcMain.handle("dk-network:mms-grant",(event,url,language)=>{
    if(!onlyPlayer(event))throw Error("MMS request rejected");return grantMMS(url,language);
  });
  ipcMain.handle("dk-network:rist-grant",(event,url,language)=>{
    if(!onlyPlayer(event))throw Error("RIST request rejected");return grantRIST(url,language);
  });
  ipcMain.handle("dk-network:srt-grant",(event,url,language)=>{
    if(!onlyPlayer(event))throw Error("SRT request rejected");return grantSRT(url,language);
  });
  ipcMain.handle("dk-network:rtmp-grant",(event,url,language)=>{
    if(!onlyPlayer(event))throw Error("RTMP request rejected");return grantRTMP(url,language);
  });
  ipcMain.handle("dk-network:rtsp-grant",(event,url,language,mode)=>{
    if(!onlyPlayer(event))throw Error("RTSP request rejected");return grantRTSP(url,language,mode);
  });
  ipcMain.handle("dk-network:sap-discover",event=>{
    if(!onlyPlayer(event))throw Error("SAP discovery rejected");return discoverSAP();
  });
  ipcMain.handle("dk-network:sdp-session",(event,text)=>{
    if(!onlyPlayer(event))throw Error("SDP import rejected");
    return importedSDPSession(text);
  });
  ipcMain.handle("dk-network:datagram-grant",(event,url)=>{
    if(!onlyPlayer(event))throw Error("Datagram request rejected");return grantDatagram(url);
  });
  ipcMain.handle("dk-network:stream-policy",(event,token,policy)=>{
    if(!onlyPlayer(event))throw Error("Network policy rejected");
    const e=networkGrants.get(token);if(!e)return false;
    const quality=["auto","source","360","480","720","1080"].includes(policy?.quality)?policy.quality:"auto";
    e.streamPolicy={quality,level:Math.max(0,Math.min(4,Math.floor(Number(policy?.level)||0)))};e.variantLock=null;e.adaptive=null;
    return true;
  });
  ipcMain.handle("dk-network:stream-stats",(event,token)=>{
    if(!onlyPlayer(event))throw Error("Network statistics rejected");
    const e=networkGrants.get(token);if(!e)return null;
    return {measuredBps:Math.round(e.measuredBps||0),selectedBitrate:e.selectedBitrate||0,selectedHeight:e.selectedHeight||0,cacheBytes:tvSegmentBytes,segmentRetries:e.segmentRetries||0,adaptiveSwitches:e.adaptive?.switches||0,adaptiveActive:e.adaptive?.enabled===true&&e.adaptive.history.size>0,datagramDrops:e.datagramDrops||0};
  });
  ipcMain.handle("dk-live-tv:alternate",async(event,token)=>{
    if(!onlyPlayer(event))return false;
    const entry=networkGrants.get(token);if(!entry||entry.lan||entry.datagram||entry.rtsp||entry.rtmp||entry.srt||entry.rist||entry.dash||entry.mms||entry.transfer||entry.switching)return false;
    entry.switching=true;
    try{
      while(entry.alternates?.length){
        const next=entry.alternates.shift();
        try{
          const target=await streamTarget(next);
          if(networkGrants.get(token)!==entry)return false;
          for(const client of entry.clients)client.destroy();
          clearTVSegments(token);entry.url=target.url;entry.parts?.clear();entry.partKeys?.clear();entry.failure=null;entry.measuredBps=0;entry.sampleRevision=0;entry.selectedBitrate=0;entry.selectedHeight=0;entry.variantLock=null;entry.adaptive=null;entry.segmentRetries=0;
          return true;
        }catch(_){}
      }
      return false;
    }finally{entry.switching=false;}
  });
  ipcMain.handle("dk-network:release",(event,token)=>{
    if(!onlyPlayer(event))return false;
    const entry=networkGrants.get(token);
    if(!entry)return false;
    if(bufferJob?.source===token)stopBuffer();
    entry.srtReceiver?.stop();dropTVGrant(token);
    return true;
  });
  ipcMain.handle("dk-library:open-repo",async event=>{
    if(!allowed(event)&&!onlyPlayer(event))throw Error("External link rejected");
    await shell.openExternal("https://github.com/dereksparks1982/dkkinehall");return true;
  });
  ipcMain.handle("dk-library:open-softworks",async event=>{
    if(!allowed(event)&&!onlyPlayer(event))throw Error("External link rejected");
    await shell.openExternal("https://github.com/dereksparks1982");return true;
  });
  ipcMain.handle("dk-library:open-ru",async event=>{
    if(!allowed(event)&&!onlyPlayer(event))throw Error("External link rejected");
    await shell.openExternal("http://government.ru/en/");return true;
  });
  ipcMain.handle("dk-library:open-acp",async event=>{
    if(!allowed(event)&&!onlyPlayer(event))throw Error("External link rejected");
    await shell.openExternal("https://acp.us/");
    return true;
  });
  ipcMain.handle("dk-library:record-navigation",(event,value)=>{
    if(!allowed(event))throw Error("Navigation rejected");
    return recordLibraryView(value);
  });
  ipcMain.handle("dk-library:navigate-history",(event,direction)=>{
    if(!onlyPlayer(event)&&!allowed(event))throw Error("Navigation rejected");
    return navigateHistory(direction);
  });
  ipcMain.handle("dk-library:maintenance-request",async(event,action,language)=>{
    if(!onlyPlayer(event)&&!allowed(event))throw Error("Library maintenance rejected");
    if(!["trash","refresh"].includes(action))throw Error("Invalid library maintenance command");
    if(action==="refresh"&&metadataRefreshing){
      home.webContents.send("dk-library:maintenance-request","refresh");return true;
    }
    if(scanActive||maintenanceBusy)return false;
    if(action==="trash"){
      maintenanceBusy=true;
      try{
        const ru=language==="ru";
        const result=await dialog.showMessageBox(home,{type:"warning",
          title:ru?"Очистить корзину":"Empty Trash",
          message:ru?"Удалить недоступные записи из медиатеки?":"Remove unavailable library records?",
          detail:ru?"Видеофайлы не удаляются. История просмотра недоступных файлов может быть потеряна. Подключите отключённые накопители и сначала выполните проверку.":"No video files are deleted. Viewing history for removed records may be lost. Reconnect any disconnected drives and scan first.",
          buttons:ru?["Отмена","Очистить корзину"]:["Cancel","Empty Trash"],
          defaultId:0,cancelId:0,noLink:true});
        if(result.response!==1){maintenanceBusy=false;return false;}
      }catch(error){maintenanceBusy=false;throw error;}
    }else{maintenanceBusy=true;metadataRefreshing=true;}
    maintenanceStatus({action,busy:true});
    home.webContents.send("dk-library:maintenance-request",action);
    return true;
  });
  ipcMain.handle("dk-library:maintenance-status",(event,value)=>{
    if(!allowed(event))throw Error("Library maintenance status rejected");
    if(!value||!["trash","refresh"].includes(value.action))return false;
    maintenanceBusy=Boolean(value.busy);
    if(value.action==="refresh")metadataRefreshing=maintenanceBusy;
    maintenanceStatus({action:value.action,busy:maintenanceBusy,
      done:Number(value.done)||0,total:Number(value.total)||0,
      removed:Number(value.removed)||0,merged:Number(value.merged)||0,
      failed:Boolean(value.failed),cancelled:Boolean(value.cancelled)});
    return true;
  });
  ipcMain.handle("dk-library:translation-status",(event,pair)=>{
    if(!onlyPlayer(event))throw Error("Translation command rejected");
    return translationPaths(pair).ready;
  });
  ipcMain.handle("dk-library:translate",(event,pair,lines,ticket)=>{
    if(!onlyPlayer(event))throw Error("Translation command rejected");
    return translateLocal(event,pair,lines,ticket);
  });
  let exportingSubtitles=false;
  ipcMain.handle("dk-library:export-translated-srt",async(event,content,language,generated)=>{
    if(!onlyPlayer(event)||exportingSubtitles||typeof content!=="string"||!content.trim()||
       Buffer.byteLength(content,"utf8")>8*1024*1024)throw Error("Subtitle export rejected");
    exportingSubtitles=true;
    try{
      const ru=language==="ru";
      const chosen=await dialog.showSaveDialog(home,{title:generated?(ru?"Сохранить созданные субтитры":"Save generated subtitles"):(ru?"Сохранить переведённые субтитры":"Save translated subtitles"),
        defaultPath:generated?"generated-subtitles.srt":"translated-subtitles.srt",filters:[{name:ru?"Субтитры СРТ":"SRT subtitles",extensions:["srt"]}]});
      if(chosen.canceled||!chosen.filePath)return false;
      if(!/\.srt$/i.test(chosen.filePath))throw Error("SRT extension required");
      // Never overwrite an existing original subtitle, even after dialog confirmation.
      await fs.promises.writeFile(chosen.filePath,content,{encoding:"utf8",flag:"wx",mode:0o600});
      return true;
    }finally{exportingSubtitles=false;}
  });
  ipcMain.handle("dk-library:cancel-translation",event=>{
    if(!onlyPlayer(event))throw Error("Translation command rejected");
    cancelTranslation();return true;
  });
  ipcMain.handle("dk-library:speaker-status",event=>{
    if(!onlyPlayer(event))throw Error("Speaker request rejected");
    return diarizationPaths().ready;
  });
  ipcMain.handle("dk-library:speaker-identify",(event,source,audioIndex,ticket)=>{
    if(!onlyPlayer(event))throw Error("Speaker request rejected");
    return identifySpeakers(event,source,audioIndex,ticket);
  });
  ipcMain.handle("dk-library:asr-status",event=>{
    if(!onlyPlayer(event))throw Error("Speech recognition request rejected");
    return asrPaths().ready;
  });
  ipcMain.handle("dk-library:asr-generate",(event,source,language,audioIndex,ticket)=>{
    if(!onlyPlayer(event))throw Error("Speech recognition request rejected");
    return generateASR(event,source,language,audioIndex,ticket);
  });
  ipcMain.handle("dk-library:asr-cancel",event=>{
    if(!onlyPlayer(event))throw Error("Speech recognition request rejected");
    cancelASR();return true;
  });
  ipcMain.handle("dk-library:voiceover-cache-stats",event=>{
    if(!onlyPlayer(event))throw Error("Voiceover cache request rejected");
    return voiceCacheStats();
  });
  ipcMain.handle("dk-library:voiceover-cache-clear",(event,language)=>{
    if(!onlyPlayer(event)||!["en","ru"].includes(language))throw Error("Voiceover cache request rejected");
    return clearVoiceCache(language);
  });
  ipcMain.handle("dk-library:voiceover-status",(event,pair,profile="default")=>{
    if(!onlyPlayer(event))throw Error("Voiceover request rejected");
    return voiceoverPaths(pair,profile).ready;
  });
  ipcMain.handle("dk-library:voiceover-generate",(event,pair,rows,ticket,profile="default",progressive=false,position=0)=>{
    if(!onlyPlayer(event))throw Error("Voiceover request rejected");
    return generateVoiceover(event,pair,rows,ticket,profile,progressive,position);
  });
  ipcMain.handle("dk-library:voiceover-priority",(event,ticket,seconds)=>{
    if(!onlyPlayer(event)||!Number.isSafeInteger(ticket)||!Number.isFinite(seconds)||seconds<0||seconds>10800)throw Error("Voiceover priority rejected");
    const job=voiceoverJob;
    if(!job||!job.progressive||job.cancelled||job.preview.ticket!==ticket)return false;
    const index=Math.floor(seconds/30);
    if(index===job.priorityIndex)return true;
    const dest=path.join(job.preview.dir,"priority.json");
    fs.writeFileSync(dest+".tmp",JSON.stringify({seconds}),{mode:0o600});
    fs.renameSync(dest+".tmp",dest);job.priorityIndex=index;
    return true;
  });
  ipcMain.handle("dk-library:voiceover-discard",event=>{
    if(!onlyPlayer(event))throw Error("Voiceover request rejected");
    discardVoiceover();return true;
  });
  ipcMain.handle("dk-library:voiceover-source",async(event,ticket,index=null)=>{
    if(!onlyPlayer(event)||!Number.isSafeInteger(ticket)||
      (index!==null&&(!Number.isInteger(index)||index<0||index>=360)))throw Error("Voiceover source rejected");
    const entry=[voiceoverResult,voiceoverJob?.preview].find(value=>value&&value.ticket===ticket&&!value.discarded);
    if(!entry||(index===null?!entry.complete:!entry.chunks.has(index)))throw Error("Voiceover source rejected");
    const port=await startNetworkProxy();
    if((voiceoverResult!==entry&&voiceoverJob?.preview!==entry)||entry.discarded)throw Error("Voiceover source expired");
    return "http://127.0.0.1:"+port+"/voiceover/"+entry.token+(index===null?"":"/"+index);
  });
  ipcMain.handle("dk-library:voiceover-export",async(event,ticket,language)=>{
    if(!onlyPlayer(event)||voiceoverExporting||voiceoverJob||!voiceoverResult||voiceoverResult.ticket!==ticket)throw Error("Voiceover export rejected");
    const result=voiceoverResult;voiceoverExporting=true;result.exporting=true;
    try{
      const ru=language==="ru";
      const chosen=await dialog.showSaveDialog(home,{title:ru?"Сохранить озвучивание":"Save voiceover",defaultPath:"voiceover.wav",filters:[{name:ru?"Звуковой файл ВАВ":"WAV audio",extensions:["wav"]}]});
      if(chosen.canceled||!chosen.filePath)return false;
      if(!/\.wav$/i.test(chosen.filePath))throw Error("WAV extension required");
      await fs.promises.copyFile(result.output,chosen.filePath,fs.constants.COPYFILE_EXCL);
      return true;
    }finally{voiceoverExporting=false;result.exporting=false;if(result.discarded)removeVoiceoverResult(result);}
  });
  home.on("closed",()=>{cancelASR();cancelTranslation();discardVoiceover();});
  ipcMain.handle("dk-library:remember-media",async(event,source,key)=>{
    if(!onlyPlayer(event))throw Error("Media restore request rejected");
    return rememberMedia(source,key);
  });
  ipcMain.handle("dk-library:restore-media",(event,key)=>{
    if(!onlyPlayer(event))throw Error("Media restore request rejected");
    return restoreMedia(key);
  });
  ipcMain.handle("dk-library:forget-media",event=>{
    if(!onlyPlayer(event))throw Error("Media restore request rejected");
    try{fs.unlinkSync(rememberedPath());}catch(error){if(error.code!=="ENOENT")throw error;}
    return true;
  });
  ipcMain.handle("dk-library:import-local-playlist",(event,language)=>{
    if(!onlyPlayer(event)||activePage!=="player")throw Error("Playlist request rejected");
    return importLocalPlaylist(language);
  });
  ipcMain.handle("dk-library:export-local-playlist",(event,sources)=>{
    if(!onlyPlayer(event)||activePage!=="player")throw Error("Playlist export rejected");
    return exportLocalPlaylist(sources);
  });
  ipcMain.handle("dk-library:external-selection",event=>{
    if(!onlyPlayer(event))throw Error("External selection rejected");
    return externalSelections.splice(0);
  });
  enqueueExternal(process.argv,process.cwd());
  ipcMain.handle("dk-library:queue-item",async(event,id)=>{
    if(!allowed(event)||activePage!=="library"||typeof id!=="string"||!id.length||id.length>500||id.includes("\0"))throw Error("Invalid library queue request");
    await openPlayer(null,false,true);
    if(!installedWindow()||activePage!=="library")throw Error("Player queue unavailable");
    return player.webContents.executeJavaScript("window.DKQueueLibraryItem("+JSON.stringify(id)+")");
  });
  ipcMain.handle("dk-library:open-player",(event,id)=>{
    if(!allowed(event))throw new Error("Library command rejected");
    return openPlayer(id);
  });
  ipcMain.handle("dk-library:viewer-remote-mode",(event,mode)=>{if(!allowed(event)||activePage!=="library"||!["private","open"].includes(mode))throw Error("Invalid remote access mode");jfWrite(viewerRemoteFile(),JSON.stringify({mode}));return viewerStatus();});
  ipcMain.handle("dk-library:viewer-preview",(event,action)=>{if(!allowed(event)||activePage!=="library")throw Error("Viewer request rejected");return viewerPreview(action);});
  ipcMain.handle("dk-library:viewer-catalog",(event,rows)=>{if(!allowed(event))throw Error("Viewer catalog request rejected");return viewerPublish(rows);});
  ipcMain.handle("dk-library:jellyfin-power",(event,enabled)=>{if(!allowed(event))throw Error("Server control rejected");return jfSetPower(enabled);});
  ipcMain.handle("dk-library:cinema-link",async(event,raw)=>{
    if(!allowed(event)||activePage!=="library"||typeof raw!=="string"||raw.length>4096)throw Error("Cinema link rejected");
    const url=new URL(raw);
    const domains=["justwatch.com","youtube.com","youtu.be","netflix.com","disneyplus.com","paramountplus.com","amazon.com","primevideo.com","hulu.com","max.com","hbomax.com","apple.com","peacocktv.com","tubitv.com","pluto.tv","roku.com","starz.com","britbox.com","mubi.com","crunchyroll.com","fandango.com","vudu.com","google.com","microsoft.com","plex.tv","amcplus.com","kanopy.com","hoopladigital.com","criterionchannel.com","shudder.com","sundancenow.com","acorn.tv","rakuten.tv","imdb.com","wikipedia.org","archive.org","loc.gov","fubo.tv","sling.com","philo.com"];
    const indexSearch=url.hostname==="thepiratebay.org"&&/^\/search\/[^/]+\/1\/99\/0$/.test(url.pathname)&&!url.search&&!url.hash;
    if(url.protocol!=="https:"||url.username||url.password||url.port||!(indexSearch||domains.some(d=>url.hostname===d||url.hostname.endsWith("."+d))))throw Error("Cinema destination rejected");
    await shell.openExternal(url.href);return true;
  });
  ipcMain.handle("dk-library:metadata-request",(event,url,kind)=>{
    if(!allowed(event)&&!(onlyPlayer(event)&&kind==="json"&&(url==="dk-jellyfin://catalog/status"||/^https:\/\/(?:v3-cinemeta\.strem\.io|cinemeta-catalogs\.strem\.io|api\.tvmaze\.com)\//.test(url))))throw Error("Metadata request rejected");
    return metadataRequest(url,kind);
  });
  // Use the existing persistent Player renderer as the sole settings owner.
  // Library requests are limited to its explicit shared settings API, never
  // renderer-provided JavaScript, selectors or localStorage keys.
  ipcMain.handle("dk-library:recordings-folder",event=>{if(!onlyPlayer(event))throw Error("Capture request rejected");return recordingsFolder();});
  ipcMain.handle("dk-library:screen-record-sources",event=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Capture request rejected");return screenRecordSources();});
  ipcMain.handle("dk-library:screen-record-begin",(event,id,format,videoCodec,audioCodec,encoding)=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Capture request rejected");return screenRecordBegin(event,id,format,videoCodec,audioCodec,encoding);});
  ipcMain.handle("dk-library:screen-record-action",(event,action,token,chunk)=>{if(!onlyPlayer(event))throw Error("Capture request rejected");return screenRecordAction(event,action,token,chunk);});
  app.once("before-quit",isoCancel);
  ipcMain.handle("dk-studio:iso-status",event=>{if(!allowed(event))throw Error("ISO request rejected");return isoStatus();});
  ipcMain.handle("dk-studio:iso-cancel",event=>{if(!allowed(event)||isoJob?.owner!==event.sender.id)return false;return isoCancel();});
  ipcMain.handle("dk-studio:iso-action",(event,action,opts)=>{if(!allowed(event)||activePage!=="library")throw Error("ISO request rejected");return isoAction(event,action,opts);});
  ipcMain.handle("dk-studio:pick",(event,multiple)=>{if(!allowed(event)||activePage!=="library")throw Error("Studio request rejected");return studioPick(event,multiple===true);});
  ipcMain.handle("dk-studio:render",(event,clips,settings,id)=>{if(!allowed(event)||activePage!=="library")throw Error("Studio request rejected");return studioRender(event,clips,settings,id);});
  ipcMain.handle("dk-studio:status",(event,id)=>allowed(event)?conversionStatus(event,id):null);
  ipcMain.handle("dk-studio:cancel",(event,id)=>allowed(event)?conversionCancel(event,id):false);
  ipcMain.handle("dk-library:edit-pick",(event,mode)=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Edit request rejected");return pickEditFiles(event,mode);});
  ipcMain.handle("dk-library:conversion-formats",event=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Conversion request rejected");return historicalConversionAvailability();});
  ipcMain.handle("dk-library:broadcast-inspect",event=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Inspection request rejected");return pickBroadcastInspection(event);});
  ipcMain.handle("dk-library:broadcast-report-save",event=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Inspection request rejected");return saveBroadcastInspection(event);});
  ipcMain.handle("dk-library:conversion-pick",event=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Conversion request rejected");return pickConversionSource(event);});
  ipcMain.handle("dk-library:conversion-status",(event,id)=>onlyPlayer(event)?conversionStatus(event,id):null);
  ipcMain.handle("dk-library:conversion-cancel",(event,id)=>onlyPlayer(event)?conversionCancel(event,id):false);
  ipcMain.handle("dk-library:edit-media",(event,token,order,opts,id)=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Edit request rejected");return editMedia(event,token,order,opts,id);});
  ipcMain.handle("dk-library:extract-audio",(event,format,profile,id)=>{if(!onlyPlayer(event)||activePage!=="player")throw Error("Audio extraction request rejected");return extractAudio(event,format,profile,id);});
  ipcMain.handle("dk-library:open-media-tool",async(event,kind)=>{
    if(!allowed(event)||activePage!=="library"||!["network","disc","live-tv","screen-recording","audio-extraction","video-conversion","trim-video","join-videos","broadcast-diagnostics"].includes(kind))throw Error("Media tool request rejected");
    await openPlayer(null,false,true);
    if(!installedWindow()||activePage!=="library")throw Error("Player unavailable");
    showPage("player");
    player.webContents.send("dk-library:open-media-tool",kind);
    return true;
  });
  ipcMain.handle("dk-library:settings-open",async(event,language)=>{
    if(!allowed(event)||activePage!=="library")throw Error("Settings request rejected");
    await openPlayer(null,false,true);
    if(!installedWindow()||activePage!=="library")throw Error("Settings unavailable");
    return player.webContents.executeJavaScript("window.DKSharedSettings.snapshot()");
  });
  ipcMain.handle("dk-library:settings-change",async(event,id,action,value)=>{
    if(!allowed(event)||activePage!=="library"||!installedWindow()||
       typeof id!=="string"||!/^shared-\d+$/.test(id)||!["change","click"].includes(action)||
       !(typeof value==="boolean"||typeof value==="string"&&value.length<=200||value===null))
      throw Error("Settings request rejected");
    return player.webContents.executeJavaScript("window.DKSharedSettings.change("+[id,action,value].map(v=>JSON.stringify(v)).join(",")+")");
  });
  ipcMain.handle("dk-live-tv:guide-player", (event,bounds)=>{
    if(!allowed(event)||event.sender!==home?.webContents||activePage!=="library")return false;
    if(!installedWindow())return false;
    if(bounds===null){guidePlayerBounds=null;player.setVisible(false);setGuidePlayerCompact(false);return true;}
    if(!bounds||!["x","y","width","height"].every(k=>Number.isFinite(bounds[k]))||bounds.x<0||bounds.y<0||bounds.width<80||bounds.height<45)return false;
    const z=home.webContents.getZoomFactor()||1,[width,height]=home.getContentSize();
    const b=Object.fromEntries(["x","y","width","height"].map(k=>[k,Math.round(bounds[k]*z)]));
    if(b.x+b.width>width+2||b.y+b.height>height+2||b.width>width*.65||b.height>height*.55)return false;
    guidePlayerBounds=b;setGuidePlayerCompact(true);resizePlayer();player.setVisible(true);return true;
  });
  ipcMain.handle("dk-library:metro-audio-visualiser",async(event,action,value)=>{
    if(!allowed(event)||activePage!=="library"||!installedWindow()||player.webContents.isCrashed())return null;
    if(action!=="sample"&&action!=="settings")return null;
    const p=action==="settings"&&value&&typeof value==="object"?{mode:String(value.mode||"").slice(0,20),rotate:value.rotate===true,peaks:value.peaks!==false,overlay:value.overlay!==false,opacity:Number(value.opacity),sensitivity:Number(value.sensitivity),colors:Array.isArray(value.colors)?value.colors.slice(0,3).map(x=>String(x).slice(0,7)):[]}:null;
    try{return await player.webContents.executeJavaScript("window.DKMetroAudioVisualiser?.("+JSON.stringify(action)+","+JSON.stringify(p)+") || null");}catch(_){return null;}
  });
  ipcMain.handle("dk-library:metro-now-playing",async (event,statusOnly=false)=>{
    if(!allowed(event)||activePage!=="library")throw Error("Player tile request rejected");
    if(!installedWindow()||player.webContents.isCrashed())return null;
    try{const p=await player.webContents.executeJavaScript("window.DKMetroNowPlaying?.("+JSON.stringify(statusOnly===true)+") || null");if(!p)return null;const entry=p.liveChannel&&networkGrants.get(p.networkToken);const tuned=entry?.guideChannel||(entry?.atsc?{kind:"atsc",value:entry.atsc.device+"|"+entry.atsc.number}:entry?.virtualId?{kind:"virtual",value:entry.virtualId}:null);delete p.networkToken;return {...p,tuned:tuned||null,guideVisible:!!guidePlayerBounds};}catch(_){return null;}
  });
  ipcMain.handle("dk-library:metro-radio-volume",async(event,station,level)=>{
    if(!allowed(event)||activePage!=="library"||!installedWindow()||typeof station!=="string"||station.length>150||!Number.isInteger(level)||level<0||level>200)return false;
    try{return await player.webContents.executeJavaScript("window.DKMetroRadioVolume?.("+JSON.stringify(station)+","+JSON.stringify(level)+") || false");}catch(_){return false;}
  });
  ipcMain.handle("dk-library:metro-radio-pause",async(event,station,paused)=>{
    if(!allowed(event)||activePage!=="library"||!installedWindow()||typeof station!=="string"||station.length>150||typeof paused!=="boolean")return false;
    try{return await player.webContents.executeJavaScript("window.DKMetroRadioPause?.("+JSON.stringify(station)+","+JSON.stringify(paused)+") || false");}catch(_){return false;}
  });
  ipcMain.handle("dk-library:metro-stop-playing",async event=>{
    if(!allowed(event)||activePage!=="library"||!installedWindow())return false;
    try{return await player.webContents.executeJavaScript("window.DKMetroStopPlaying?.() || false");}catch(_){return false;}
  });
  ipcMain.handle("dk-library:metro-on-demand",async event=>{if(!allowed(event)||activePage!=="library"||!installedWindow())return false;const ok=await player.webContents.executeJavaScript("window.DKMetroOnDemand?.() || false");if(ok)showPage("player");return !!ok;});
  ipcMain.handle("dk-library:show-player",event=>{
    if(!allowed(event))throw new Error("Library navigation rejected");
    return openPlayer(null);
  });
  ipcMain.handle("dk-library:player-fullscreen",(event,value)=>{
    if(!onlyPlayer(event)||activePage!=="player")throw Error("Fullscreen rejected");
    home.setFullScreen(Boolean(value));return Boolean(value);
  });
  ipcMain.handle("dk-library:request-scan",event=>{
    if(!onlyPlayer(event))throw Error("Scan request rejected");
    home.webContents.send("dk-library:scan-request");return true;
  });
  ipcMain.handle("dk-library:scan-state",(event,value)=>{
    if(!allowed(event))throw Error("Scan state rejected");
    const wasScanning=scanActive;scanActive=Boolean(value);
    if(wasScanning&&!scanActive)jfSync(true);
    if(home&&!home.isDestroyed())home.webContents.send("dk-library:scan-state",scanActive);
    if(installedWindow())player.webContents.send("dk-library:scan-state",scanActive);
    return true;
  });
  // The native app discovers the local filesystem directly. The renderer
  // receives small metadata records, never video bytes or root access.
  // Optional packaged FFprobe. No system installation or binary download.
  const probeBin=path.join(app.getAppPath(),"bin","ffprobe");
  let probeAvailable=false;
  try{fs.accessSync(probeBin,fs.constants.X_OK);probeAvailable=true;}catch(_){}
  const probeLibraryVideo=(file,signal,timeoutMs=2500)=>new Promise(resolve=>{
    let child;try{child=spawn(probeBin,["-v","error","-select_streams","v","-show_entries","stream=codec_type:stream_disposition=attached_pic:format=duration","-of","json","-i",file],{
      shell:false,stdio:["ignore","pipe","ignore"],env:{...process.env,LD_LIBRARY_PATH:path.join(app.getAppPath(),"lib")+path.delimiter+(process.env.LD_LIBRARY_PATH||"")}
    });}catch(_){resolve(null);return;}
    let done=false,output="";
    const finish=result=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);resolve(result);};
    const abort=()=>{child.kill("SIGKILL");finish(null);};
    const timer=setTimeout(abort,timeoutMs);
    signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)abort();
    child.stdout.on("data",chunk=>{output+=chunk;if(output.length>65536)abort();});
    child.on("error",()=>finish(null));
    child.on("close",code=>{
      if(code!==0){finish(null);return;}
      try{const info=JSON.parse(output);finish(Array.isArray(info.streams)&&info.streams.some(stream=>stream.codec_type==="video"&&!Number(stream.disposition?.attached_pic)));}
      catch(_){finish(null);}
    });
  });

  // Keep filesystem traversal, format verification and its warm verification
  // cache off Electron's main event loop. Cancellation is cooperative so
  // discovered files survive a stopped scan just as before.
  let scanWorker=null,scanWorkerJob=null,scanWorkerSequence=0;
  function backgroundDiscover(roots,manual,signal,onProgress,full=false,known=[]){
   if(scanWorkerJob)return Promise.reject(Error("Library scanner already running"));
   if(!scanWorker){
    const {Worker}=require("node:worker_threads");
    const workerMain=`const {parentPort,workerData}=require("node:worker_threads");
     const path=require("node:path"),{spawn}=require("node:child_process");
     const native=require(workerData.indexer),probeBin=workerData.probeBin,app={getAppPath:()=>workerData.appPath};
     const probeLibraryVideo=${probeLibraryVideo.toString()};
     let controller=null;
     parentPort.on("message",async m=>{
      if(m.type==="cancel"){controller?.abort();return;}
      if(m.type!=="scan"||controller)return;
      controller=new AbortController();
      try{const result=await native.discover({testRoots:m.roots,manual:m.manual,full:m.full,known:m.known,signal:controller.signal,probe:workerData.probeAvailable?probeLibraryVideo:null,onProgress:p=>parentPort.postMessage({id:m.id,progress:p})});parentPort.postMessage({id:m.id,result});}
      catch(e){parentPort.postMessage({id:m.id,error:String(e.message||e)});}
      finally{controller=null;}
     });`;
    const w=new Worker(workerMain,{eval:true,workerData:{indexer:require.resolve("./library-indexer.cjs"),probeBin,probeAvailable,appPath:app.getAppPath()}});
    scanWorker=w;nativeScanWorkerState="idle";
    const failed=e=>{if(scanWorker!==w)return;scanWorker=null;nativeScanWorkerState="failed";const job=scanWorkerJob;scanWorkerJob=null;if(job)job.finish(e);};
    w.on("error",failed);w.on("exit",code=>failed(Error("Library scan worker exited ("+code+")")));
    w.on("message",m=>{const job=scanWorkerJob;if(!job||job.id!==m.id)return;if(m.progress){job.onProgress(m.progress);return;}scanWorkerJob=null;nativeScanWorkerState=m.error?"failed":"idle";w.unref();job.finish(m.error?Error(m.error):null,m.result);});
    w.unref();
   }
   const w=scanWorker,id=++scanWorkerSequence;w.ref();
   return new Promise((resolve,reject)=>{
    const abort=()=>{try{w.postMessage({type:"cancel",id});}catch(_){}};
    const finish=(error,result)=>{signal?.removeEventListener("abort",abort);if(error)reject(error);else resolve(result);};
    scanWorkerJob={id,finish,onProgress};nativeScanWorkerState="scanning";
    try{w.postMessage({type:"scan",id,roots,manual,full,known});signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)abort();}
    catch(e){scanWorkerJob=null;nativeScanWorkerState="failed";w.unref();finish(e);}
   });
  }
  getLibrarySources();
  ipcMain.handle("dk-library:sources",event=>{
    if(!allowed(event))throw Error("Library sources request rejected");return getLibrarySources();
  });
  home.once("closed",()=>setLibraryWatch(false));app.once("before-quit",()=>setLibraryWatch(false));
  ipcMain.handle("dk-library:watch-media",(event,enabled)=>{if(!allowed(event))throw Error("Library watch request rejected");setLibraryWatch(enabled);return true;});
  ipcMain.handle("dk-library:source-statuses",event=>{
    if(!allowed(event))throw Error("Library drive status request rejected");
    const mounts=currentLibraryMounts();
    return getLibrarySources().map(source=>({id:source.id,connected:sourceMounted(source,mounts),mounts:sourceMountRows(source,mounts)}));
  });
  ipcMain.handle("dk-library:add-source",async(event,kind,language)=>{
    if(!allowed(event)||!["movie","tv"].includes(kind)||scanPromise)throw Error("Library source request rejected");
    const ru=language==="ru",picked=await dialog.showOpenDialog(home,{title:kind==="movie"?(ru?"Выберите папку фильмов":"Choose Movies folder"):(ru?"Выберите папку сериалов":"Choose TV Shows folder"),properties:["openDirectory"]});
    if(picked.canceled||!picked.filePaths[0])return getLibrarySources();
    if(scanPromise)throw Error("Stop the current scan first");
    const root=await fs.promises.realpath(picked.filePaths[0]),rows=getLibrarySources();
    if(root===path.parse(root).root||!(await fs.promises.stat(root)).isDirectory()||root.length>4096)throw Error("Choose a specific media folder");
    if(rows.some(r=>r.path===root&&r.kind===kind))return rows;
    if(rows.length>=128||rows.some(r=>inSource(r.path,root)||inSource(root,r.path)))throw Error("Library folders must not overlap");
    return saveLibrarySources([...rows,{id:randomBytes(16).toString("hex"),path:root,kind}]);
  });
  ipcMain.handle("dk-library:remove-source",(event,id)=>{
    if(!allowed(event)||scanPromise)throw Error("Library source request rejected");
    return saveLibrarySources(getLibrarySources().filter(r=>r.id!==id));
  });
  ipcMain.handle("dk-library:discover",async(event,manual=false,kind=null,full=false,known=[])=>{
    if(!allowed(event)||kind!==null&&kind!=="movie"&&kind!=="tv")throw Error("Native discovery rejected");
    if(scanPromise)return scanPromise;
    const sources=getLibrarySources().slice();
    const selected=kind?sources.filter(source=>source.kind===kind):sources;
    if(!selected.length)return {items:[],sources,scopeRoots:kind?[]:null,roots:[],rejected:[],errors:[],complete:true,partial:false,cancelled:false,found:0};
    scanController=new AbortController();
    scanPromise=(async()=>{
      const roots=[],errors=[];
      for(const source of selected){
        try{if(!sourceMounted(source)||await fs.promises.realpath(source.path)!==source.path)throw Error("Folder changed or disconnected");roots.push(source.path);}
        catch(_){errors.push({path:source.path,operation:"open-directory",code:"SOURCE_UNAVAILABLE"});}
      }
      const rootSet=new Set(roots);
      // Fingerprints are optimisation hints only. The worker still walks
      // assigned roots, checks regular files and compares current stat data.
      const hints=full||!Array.isArray(known)?[]:known.filter(r=>r&&rootSet.has(r.root)&&typeof r.nativePath==="string"&&r.nativePath.length<=4096&&typeof r.id==="string"&&Number.isFinite(r.size)&&Number.isFinite(r.modified));
      const byRoot=new Map(selected.map(source=>[source.path,source]));
      const assign=items=>items.filter(file=>byRoot.has(file.root)).map(file=>({...file,category:byRoot.get(file.root).kind,sourceId:byRoot.get(file.root).id}));
      const result=await backgroundDiscover(roots,Boolean(manual),scanController.signal,p=>{
        if(home&&!home.isDestroyed())home.webContents.send("dk-library:scan-progress",{...p,preview:assign(p.preview||[])});
      },full===true,hints);
      result.items=assign(result.items);
      // Persist the complete folder registry; reconcile missing files only
      // within this collection's scanned roots, never across collections.
      return {...result,sources,scopeRoots:kind?selected.map(source=>source.path):null,
        errors:[...errors,...result.errors],complete:result.complete&&!errors.length,
        partial:result.partial||!!errors.length};
    })();
    try{return await scanPromise;}
    finally{scanPromise=null;scanController=null;}
  });
  let scanIssueBusy=false;
  ipcMain.handle("dk-library:scan-issue-action",async(event,action,paths)=>{
    if(!allowed(event)||activePage!=="library"||!["reveal","inspect","retry"].includes(action)||scanPromise||scanIssueBusy)throw Error("Scan issue action unavailable");
    if(!Array.isArray(paths)||!paths.length||paths.length>100||paths.some(p=>typeof p!=="string"||!path.isAbsolute(p)||p.length>4096))throw Error("Invalid scan issue paths");
    const sources=getLibrarySources(),items=[],errors=[],results=[];
    scanIssueBusy=true;
    try{
      for(const file of [...new Set(paths)]){
        try{
          const target=path.resolve(file),source=sources.find(s=>s.path===target||inSource(s.path,target));
          if(!source||!sourceMounted(source))throw Error("Assigned source is disconnected or removed");
          if(await fs.promises.realpath(target)!==target)throw Error("File path changed");
          if(action==="reveal"){
            const stat=await fs.promises.lstat(target);
            if(stat.isSymbolicLink())throw Error("Symbolic links are not supported");
            if(stat.isDirectory()){const error=await shell.openPath(target);if(error)throw Error(error);}else shell.showItemInFolder(target);
            results.push({path:target,verified:true});continue;
          }
          const result=await native.retryScanVideo(target,source.path,probeAvailable?(p,s)=>probeLibraryVideo(p,s,15000):null);
          results.push({path:target,verified:result.verified,code:result.code||"VERIFIED"});
          if(result.verified&&action==="retry")items.push({...result.item,category:source.kind,sourceId:source.id});
          if(!result.verified)errors.push({path:target,operation:"inspect-video",code:result.code});
        }catch(e){const code=String(e.code||e.message||"UNVERIFIED_VIDEO").slice(0,200);errors.push({path:file,operation:"inspect-video",code});results.push({path:file,verified:false,code});}
      }
      return {items,errors,results,complete:false,scopeRoots:sources.map(s=>s.path)};
    }finally{scanIssueBusy=false;}
  });
  ipcMain.handle("dk-library:cancel-scan",event=>{
    if(!allowed(event))throw Error("Scan cancellation rejected");
    if(scanController)scanController.abort();
    return true;
  });
  ipcMain.handle("dk-library:native-open",(event,id,filePath)=>{
    if(!onlyPlayer(event))throw Error("Native media launch rejected");
    return native.openVideo(id,filePath);
  });
  ipcMain.handle("dk-library:read-range",(event,id,filePath,start,end)=>{
    if(!onlyPlayer(event))throw Error("Native media access rejected");
    return readPlayableRange(id,filePath,start,end);
  });
  ipcMain.handle("dk-library:local-extras",async(event,id,filePath)=>{
    if(!allowed(event)||typeof id!=="string"||typeof filePath!=="string")throw Error("Local extras request rejected");
    const {target}=await native.checkVideo(id,filePath);
    const source=getLibrarySources().find(s=>s.kind==="movie"&&inSource(s.path,target));
    if(!source||!sourceMounted(source)||await fs.promises.realpath(target)!==target)return [];
    const parent=path.dirname(target),base=path.basename(target,path.extname(target));
    const norm=s=>String(s).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
    const stem=norm(base),folder=norm(path.basename(parent)),dedicated=parent!==source.path&&folder===stem;
    const kinds={trailer:"Trailer",trailers:"Trailer","behind the scenes":"Behind the scenes",featurette:"Featurette",featurettes:"Featurette","deleted scene":"Deleted scenes","deleted scenes":"Deleted scenes",bloopers:"Bloopers",interviews:"Interview",interview:"Interview","shorts":"Short",extras:"Extra","bonus":"Extra"};
    const found=[],seen=new Set(),exts=new Set([".mp4",".m4v",".webm",".mov"]);
    async function inspect(dir,kind=null,matchSibling=false){
      if(found.length>=40||!inSource(source.path,dir))return;
      let handle;try{
        const st=await fs.promises.lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||await fs.promises.realpath(dir)!==dir)return;
        handle=await fs.promises.opendir(dir);let count=0;
        for await(const entry of handle){
          if(++count>1000||found.length>=40)break;
          if(!entry.isFile()||entry.isSymbolicLink())continue;
          const ext=path.extname(entry.name).toLowerCase();if(!exts.has(ext))continue;
          const name=path.basename(entry.name,ext),n=norm(name);
          let label=kind;
          if(matchSibling){if(!n.startsWith(stem+" "))continue;const suffix=n.slice(stem.length+1);label=Object.keys(kinds).sort((a,b)=>b.length-a.length).find(k=>suffix===k||suffix.startsWith(k+" "));label=kinds[label];}
          else if(!label)label=kinds[n];
          if(!label)continue;
          const file=path.join(dir,entry.name);if(file===target||seen.has(file)||!inSource(source.path,file))continue;
          try{const s=await fs.promises.lstat(file);if(!s.isFile()||s.isSymbolicLink()||!s.size||await fs.promises.realpath(file)!==file)continue;seen.add(file);found.push({title:name.slice(0,200),kind:label,url:pathToFileURL(file).href});}catch(_){}
        }
      }catch(_){}finally{if(handle)await handle.close().catch(()=>{});}
    }
    await inspect(parent,null,true);
    if(dedicated){
      await inspect(parent);
      const dirs=[["Trailers","Trailer"],["trailers","Trailer"],["Featurettes","Featurette"],["featurettes","Featurette"],["Behind the Scenes","Behind the scenes"],["behind the scenes","Behind the scenes"],["Deleted Scenes","Deleted scenes"],["deleted scenes","Deleted scenes"],["Bloopers","Bloopers"],["bloopers","Bloopers"],["Interviews","Interview"],["interviews","Interview"],["Extras","Extra"],["extras","Extra"],["Bonus","Extra"],["bonus","Extra"]];
      for(const [name,kind] of dirs)await inspect(path.join(parent,name),kind);
    }
    return found.sort((a,b)=>Number(b.kind==="Trailer")-Number(a.kind==="Trailer")||a.title.localeCompare(b.title));
  });
  ipcMain.handle("dk-library:sidecar-metadata",async(event,id,filePath,action,payload)=>{
    if(!allowed(event)||!["read","write-nfo","write-art"].includes(action))throw Error("Metadata sidecar request rejected");
    const {target}=await native.checkVideo(id,filePath);
    const source=getLibrarySources().find(s=>inSource(s.path,target));
    if(!source||!sourceMounted(source)||await fs.promises.realpath(target)!==target)throw Error("Media folder unavailable");
    const base=target.slice(0,-path.extname(target).length);
    if(action==="read"){
      let handle;try{handle=await fs.promises.open(base+".nfo",fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);const stat=await handle.stat();if(!stat.isFile()||stat.size>256*1024)throw Error("Unsupported NFO file");const bytes=Buffer.alloc(256*1024+1);const {bytesRead}=await handle.read(bytes,0,bytes.length,0);if(bytesRead>256*1024)throw Error("NFO exceeds size limit");return bytes.subarray(0,bytesRead).toString("utf8");}catch(e){if(e.code==="ENOENT")return null;throw e;}finally{await handle?.close();}
    }
    let dest,bytes;
    if(action==="write-nfo"){
      if(typeof payload!=="string"||Buffer.byteLength(payload)>256*1024||!/^(<\?xml[^>]*\?>\s*)?<(movie|episodedetails)(?:\s|>)/.test(payload)||/<!\s*(DOCTYPE|ENTITY)/i.test(payload))throw Error("Invalid NFO export");
      dest=base+".nfo";bytes=Buffer.from(payload,"utf8");
    }else{
      const mime=payload?.mime,ext={"image/jpeg":".jpg","image/png":".png","image/webp":".webp"}[mime];
      if(!ext||!(payload.bytes instanceof Uint8Array)||!payload.bytes.length||payload.bytes.length>3*1024*1024)throw Error("Invalid artwork export");
      bytes=Buffer.from(payload.bytes);const valid=ext===".jpg"?bytes[0]===255&&bytes[1]===216:ext===".png"?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP";if(!valid)throw Error("Artwork format mismatch");dest=base+"-poster"+ext;
    }
    const confirm=await dialog.showMessageBox(home,{type:"question",buttons:["Export","Cancel"],defaultId:1,cancelId:1,message:"Write a new sidecar file?",detail:dest+"\nExisting files will not be overwritten."});if(confirm.response!==0)return null;
    if(!sourceMounted(source)||await fs.promises.realpath(target)!==target)throw Error("Media folder changed");
    await fs.promises.writeFile(dest,bytes,{flag:"wx",mode:0o644});return path.basename(dest);
  });
  ipcMain.handle("dk-library:local-cover",(event,id,filePath,series,kind)=>{
    if(!allowed(event))throw Error("Local artwork request rejected");
    return native.localArtwork(id,filePath,{
      series:Boolean(series),kind:kind==="tv"?"tv":"movie"});
  });
  ipcMain.handle("dk-library:playback-availability",(event,id,filePath)=>{
    // Both trusted standalone views preflight the file before playback.
    // Keep the native file identity, path and scope checks in the indexer.
    if(!allowed(event)&&!onlyPlayer(event))throw Error("File status request rejected");
    return native.playbackAvailability(id,filePath);
  });
  ipcMain.handle("dk-library:locate-file",async(event,language)=>{
    if(!allowed(event))throw Error("File location request rejected");
    const ru=language==="ru",picked=await dialog.showOpenDialog(home,{title:ru?"Найти перемещённое видео":"Locate moved video",properties:["openFile"]});
    if(picked.canceled||!picked.filePaths[0])return null;
    const result=await native.relocationCandidate(picked.filePaths[0]);
    const source=getLibrarySources().find(r=>inSource(r.path,result.nativePath));
    if(!source)throw Error("Choose a file inside an assigned library folder");
    return {...result,root:source.path,relative:path.relative(source.path,result.nativePath).split(path.sep).join("/"),category:source.kind,sourceId:source.id};
  });
  ipcMain.handle("dk-library:check-catalog-paths",(event,rows)=>{
    if(!allowed(event))throw Error("Catalog status request rejected");
    return native.checkCatalogPaths(rows);
  });
  let duplicateHashBusy=false;
  ipcMain.handle("dk-library:duplicate-hash",async(event,row,stage)=>{
   if(!allowed(event)||duplicateHashBusy||!["sample","full"].includes(stage)||!row||!Number.isSafeInteger(row.size)||!Number.isFinite(row.modified))throw Error("Duplicate verification unavailable");
   duplicateHashBusy=true;let handle;
   try{
    const {target,stat}=await native.checkVideo(row.id,row.nativePath);
    const source=getLibrarySources().find(s=>inSource(s.path,target));
    if(!source||!sourceMounted(source)||stat.size!==row.size||Math.abs(stat.mtimeMs-row.modified)>1||await fs.promises.realpath(target)!==target)throw Error("File changed or source unavailable");
    handle=await fs.promises.open(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    const before=await handle.stat();
    const same=(a,b)=>a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs&&a.ino===b.ino&&a.dev===b.dev;
    if(!before.isFile()||!same(before,stat))throw Error("File changed before verification");
    const hash=require("node:crypto").createHash("sha256"),buf=Buffer.allocUnsafe(stage==="sample"?65536:262144);
    const offsets=stage==="sample"?[...new Set([0,Math.max(0,Math.floor(before.size/2)-32768),Math.max(0,before.size-buf.length)])]:null;
    if(offsets){for(const offset of offsets){const length=Math.min(buf.length,before.size-offset),{bytesRead}=await handle.read(buf,0,length,offset);if(bytesRead!==length)throw Error("File changed during verification");hash.update(buf.subarray(0,bytesRead));}}
    else{for(let offset=0;offset<before.size;){if(home?.isDestroyed()||!sourceMounted(source))throw Error("Verification interrupted");const length=Math.min(buf.length,before.size-offset),{bytesRead}=await handle.read(buf,0,length,offset);if(bytesRead!==length)throw Error("File changed during verification");hash.update(buf.subarray(0,bytesRead));offset+=bytesRead;if(offset%8388608===0)await new Promise(resolve=>setTimeout(resolve,5));}}
    const after=await handle.stat(),current=await fs.promises.stat(target);if(!same(before,after)||!same(before,current)||!sourceMounted(source))throw Error("File changed during verification");
    return {stage,hash:hash.digest("hex")};
   }finally{try{await handle?.close();}finally{duplicateHashBusy=false;}}
  });
  let fileInfoBusy=false;
  ipcMain.handle("dk-library:file-info",async(event,id,filePath,expected=null)=>{
    if(!allowed(event))throw Error("File information request rejected");
    const {target,stat}=await native.checkVideo(id,filePath);
    const source=expected?getLibrarySources().find(s=>inSource(s.path,target)):null;
    if(expected&&(!source||!sourceMounted(source)||stat.size!==expected.size||Math.abs(stat.mtimeMs-expected.modified)>1||await fs.promises.realpath(target)!==target))throw Error("File changed or source unavailable");
    const result={filename:path.basename(target),path:target,size:stat.size,
      extension:path.extname(target).slice(1).toUpperCase(),streams:[],probeStatus:"unavailable"};
    if(!probeAvailable||fileInfoBusy)return result;
    fileInfoBusy=true;
    try{
      const data=await new Promise(resolve=>{
        let child;
        try{child=spawn(probeBin,["-v","error","-protocol_whitelist","file,pipe",
          "-show_entries","format=format_name,duration:format_tags=edition,title:stream=codec_type,codec_name,width,height,bit_rate,avg_frame_rate,r_frame_rate,channels,channel_layout,sample_rate,bits_per_raw_sample:stream_tags=language,title,BPS,BPS-eng:stream_disposition=attached_pic",
          "-of","json","-i",target],{shell:false,stdio:["ignore","pipe","ignore"],
          env:{...process.env,LD_LIBRARY_PATH:path.join(app.getAppPath(),"lib")+path.delimiter+(process.env.LD_LIBRARY_PATH||"")}});}
        catch(_){resolve(null);return;}
        let output="",done=false;
        const finish=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value);};
        const abort=()=>{child.kill("SIGKILL");finish(null);};
        const timer=setTimeout(abort,10000);
        child.stdout.on("data",chunk=>{if(done)return;output+=chunk;if(output.length>256*1024)abort();});
        child.on("error",()=>finish(null));
        child.on("close",code=>{if(code!==0){finish(null);return;}try{finish(JSON.parse(output));}catch(_){finish(null);}});
      });
      if(expected){const after=await fs.promises.stat(target);if(!sourceMounted(source)||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs||after.ctimeMs!==stat.ctimeMs||after.ino!==stat.ino||after.dev!==stat.dev)throw Error("File changed during inspection");}
      if(data){
        result.edition=String(data.format?.tags?.edition||"").slice(0,180);
        result.containerTitle=String(data.format?.tags?.title||"").slice(0,180);
        result.format=String(data.format?.format_name||"");
        result.duration=Number(data.format?.duration)||null;
        result.streams=(Array.isArray(data.streams)?data.streams:[]).filter(stream=>
          ["video","audio","subtitle"].includes(stream.codec_type)&&!Number(stream.disposition?.attached_pic));
        result.probeStatus="ok";
      }else result.probeStatus="failed";
      return result;
    }finally{fileInfoBusy=false;}
  });
  ipcMain.handle("dk-library:show-in-folder",async(event,id,filePath)=>{
    if(!allowed(event))throw Error("File location request rejected");
    const {target}=await native.checkVideo(id,filePath);
    shell.showItemInFolder(target);
    return true;
  });
  ipcMain.handle("dk-library:delete-video",(event,id,filePath,trashOnly)=>{
    if(!allowed(event))throw Error("Native deletion rejected");
    return native.deleteVideo(id,filePath,{dialog,shell,window:home,trashOnly:trashOnly===true});
  });
  ipcMain.handle("dk-library:show-tuned-guide",(event,token,preserveRadio=false)=>{
    if(!onlyPlayer(event)||typeof token!=="string"||!home||home.isDestroyed())return false;
    const entry=networkGrants.get(token);
    const target=entry?.guideChannel||(entry?.atsc?{kind:"atsc",value:entry.atsc.device+"|"+entry.atsc.number}:entry?.virtualId?{kind:"virtual",value:entry.virtualId}:null);
    if(!target||!["url","atsc","virtual","tuner","radio"].includes(target.kind))return false;
    const radio=target.kind==="radio"||!!entry?.hardwareRadio||!!(entry?.virtualId&&virtualTV.channels.find(c=>c.id===entry.virtualId&&c.kind==="radio"));
    if(home.isFullScreen())home.setFullScreen(false);
    libraryView={...libraryView,homePage:null,series:null,season:null,collectionBrowseId:null,live:!radio,radio,dvr:false,scroll:0,mainScroll:0,homeScroll:0};
    const result=showPage("library");
    if(result)home.webContents.send("dk-library:open-tuned-guide",{kind:target.kind,value:target.value,name:target.name||"",radio,preserveRadio:radio&&preserveRadio===true});
    return result;
  });
  ipcMain.handle("dk-library:show-home",(event,category)=>{
    if(!home||home.isDestroyed())return false;
    // A request from the video player may focus the existing library.
    if(!onlyPlayer(event)&&!allowed(event))return false;
    if(home.isFullScreen())home.setFullScreen(false);
    if(category==="radio"){libraryView={...libraryView,homePage:null,series:null,season:null,collectionBrowseId:null,live:false,radio:true,dvr:false};const result=showPage("library");if(result)home.webContents.send("dk-library:open-tuned-guide",{radio:true,preserveRadio:true});return result;}
    if(category==="start"||category==="home"){
      libraryView={...libraryView,homePage:category,series:null,season:null,collectionBrowseId:null,live:false,radio:false,dvr:false,scroll:0,mainScroll:0,homeScroll:0};
      const result=showPage("library");home.webContents.send("dk-library:restore-navigation",libraryView);return result;
    }
    const result=showPage("library");
    if(category==="server")home.webContents.send("dk-library:open-home-settings","server");
    if(typeof category==="string"&&/^studio-(video|audio|disc|cover|restore)$/.test(category))
      home.webContents.send("dk-library:open-studio",category.slice(7));
    return result;
  });
  home.on("closed",()=>{
    castClosing=true;castRelease();cancelAtsc();closeNetwork();scanController?.abort();
    if(installedWindow())player.webContents.close();
    player=null;home=null;
  });
}
module.exports={install,startupPage,checkPlayableSource,resolveNetworkMedia,rtspOptions,mmsCandidates,selectMMS,networkTransport:token=>networkGrants.get(token)?.virtual?"virtual":networkGrants.get(token)?.rtsp?"rtsp":networkGrants.get(token)?.rtmp?(networkGrants.get(token).rtmpSecure?"rtmps":"rtmp"):networkGrants.get(token)?.srt?"srt":networkGrants.get(token)?.rist?"rist":networkGrants.get(token)?.dash?"dash":networkGrants.get(token)?.mms?"mms":networkGrants.get(token)?.transferProtocol||networkGrants.get(token)?.datagram?.protocol||"http",networkFailure:token=>networkGrants.get(token)?.failure||null};
