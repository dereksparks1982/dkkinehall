"use strict";
// DK Kinehall DVR transfer coordinator. The existing TV DVR is independent.
// Jobs use private appData state, explicit destinations and isolated processes.
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const {spawn,spawnSync}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const rss=require("./dvr-rss.cjs");
const activeStates=new Set(["queued","downloading","seeding","getting-metadata","checking"]);
const validMagnet=value=>{
 if(typeof value!=="string"||value.length>8192||/[\x00-\x1f\x7f]/.test(value))return false;
 try{const u=new URL(value);return u.protocol==="magnet:"&&u.searchParams.getAll("xt").some(x=>/^urn:(btih|btmh):[a-z0-9]+$/i.test(x));}catch(_){return false;}
};
const validMediaURL=value=>{
 if(typeof value!=="string"||value.length>4096||/[\x00-\x20\x7f]/.test(value))return false;
 try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password&&!u.hash;}catch(_){return false;}
};
function playlistURL(value,include=false){try{const u=new URL(value);const id=u.searchParams.get("list");return /^(?:www\.|m\.|music\.)?youtube\.com$/i.test(u.hostname)&&(u.pathname==="/playlist"||(include&&u.pathname==="/watch"))&&/^[A-Za-z0-9_-]{2,128}$/.test(id||"")?"https://www.youtube.com/playlist?list="+id:"";}catch(_){return "";}}
function scheduledTime(value){if(value==null||value==="")return 0;const n=Number(value);if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)throw Error("Invalid download start time");return n;}
function retryableVideoError(value){return /timed?\s*out|temporary failure|connection (?:reset|refused|aborted)|network is unreachable|HTTP Error (?:408|429|50[0234])|remote end closed|incomplete read/i.test(String(value||""));}
function executable(file){
 try{const s=fs.statSync(file);return s.isFile()&&(s.mode&0o111)!==0;}catch(_){return false;}
}
function binaryFromPath(name){
 for(const dir of (process.env.PATH||"").split(path.delimiter)){
  if(!dir||!path.isAbsolute(dir))continue;
  const file=path.join(dir,name);if(executable(file))return file;
 }
 return "";
}
function cleanError(value){return String(value||"").replace(/[\x00-\x1f\x7f]/g," ").slice(0,450);}
function validTrackerURL(value){
 if(typeof value!=="string"||!value||value.length>2048||/[\x00-\x20\x7f]/.test(value))return false;
 try{const u=new URL(value);return ["http:","https:","udp:"].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password&&!u.hash;}
 catch(_){return false;}
}
function cleanTorrentLabel(value){
 if(typeof value!=="string"||value.length>48||/[\x00-\x1f\x7f]/.test(value))
  throw Error("Torrent label must be 48 characters or fewer");
 return value.trim();
}
class PeerProcess{
 constructor(binary,job,config,onEnd){
  this.job=job;this.pending=new Map();this.seq=0;this.buffer="";this.closed=false;
  const local=path.join(config,"p2p",job.id);
  fs.mkdirSync(local,{recursive:true,mode:0o700});
  this.resumeFile=path.join(local,"dk-kinehall","dvr-p2p","active.fastresume");
  this.child=spawn(binary,[],{stdio:["pipe","pipe","pipe"],env:{...process.env,XDG_CONFIG_HOME:local},shell:false});
  this.child.stdout.setEncoding("utf8");
  this.child.stdout.on("data",chunk=>{
   this.buffer+=chunk;
   if(this.buffer.length>2*1024*1024){this.child.kill();return;}
   let newline;
   while((newline=this.buffer.indexOf("\n"))>=0){
    const line=this.buffer.slice(0,newline);this.buffer=this.buffer.slice(newline+1);
    let row;try{row=JSON.parse(line);}catch(_){continue;}
    const pending=this.pending.get(row.id);if(!pending)continue;
    this.pending.delete(row.id);clearTimeout(pending.timer);
    if(row.ok)pending.resolve(row);else pending.reject(Error(cleanError(row.error||"P2P operation failed")));
   }
  });
  this.child.stderr.on("data",chunk=>{this.stderr=cleanError((this.stderr||"")+chunk.toString().slice(-450));});
  this.child.on("error",error=>{this.error=cleanError(error.message);});
  this.child.on("close",()=>{
   this.closed=true;
   for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(Error(this.error||this.stderr||"P2P helper stopped"));}
   this.pending.clear();onEnd(this);
  });
 }
 request(action,...values){
  if(this.closed||!this.child.stdin.writable)return Promise.reject(Error("P2P helper unavailable"));
  const id=++this.seq;
  const args=values.map(value=>String(value??""));
  if(args.some(v=>/[\x00-\x1f\x7f]/.test(v)))return Promise.reject(Error("Invalid P2P argument"));
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{this.pending.delete(id);reject(Error("P2P helper did not respond"));},16000);
   this.pending.set(id,{resolve,reject,timer});
   this.child.stdin.write([id,action,...args].join("\t")+"\n",err=>{
    if(err){const p=this.pending.get(id);if(p){this.pending.delete(id);clearTimeout(p.timer);reject(err);}}
   });
  });
 }
 shutdown(){
  if(!this.closed&&this.child.stdin.writable){void this.request("quit").catch(()=>{});setTimeout(()=>{if(!this.closed)this.child.kill("SIGTERM");},3000).unref();}
 }
}
class DVRCenter{
 constructor({app,dialog,home,getTVFolder,setTVFolder}){
  this.app=app;this.dialog=dialog;this.home=home;this.getTVFolder=getTVFolder;this.setTVFolder=setTVFolder;
  this.base=path.join(app.getPath("userData"),"dvr-center-v1");
  this.file=path.join(this.base,"queue.json");this.jobs=[];this.folder="";
  // Temporary torrents are isolated from permanent downloads.
  this.streamRoot=path.join(this.base,"stream-cache");
  fs.mkdirSync(this.streamRoot,{recursive:true,mode:0o700});
  if(!fs.lstatSync(this.streamRoot).isDirectory())throw Error("Temporary torrent cache is not a directory");
  this.streamRoot=fs.realpathSync(this.streamRoot);
  for(const name of fs.readdirSync(this.streamRoot))
   if(/^[a-f0-9]{24}$/.test(name))this.clearStreamCache(name);
  this.processes=new Map();this.peers=new Map();this.bandwidthApplied=new Map();this.speedHistory=new Map();
  this.network=this.validNetwork(null);
  this.schedule={enabled:false,start:"00:00",end:"06:00",down:0,up:0,days:[0,1,2,3,4,5,6]};
  this.rssFeeds=[];this.rssRefreshing=new Set();
  this.stopping=false;this.dirty=false;
  this.toolDir=path.join(os.homedir(),".local","share","dk-kinehall","tools");
  try{
   const saved=JSON.parse(fs.readFileSync(this.file,"utf8"));
   this.folder=typeof saved.folder==="string"&&path.isAbsolute(saved.folder)?saved.folder:"";
   try{this.schedule=this.validSchedule(saved.schedule);}catch(_){}
   try{this.network=this.validNetwork(saved.network);}catch(_){}
   for(const feed of (Array.isArray(saved.rssFeeds)?saved.rssFeeds:[]).slice(0,20)){
    try{
     const url=rss.validateFeedURL(feed.url);
     if(typeof feed.id!=="string"||!/^[a-f0-9]{16}$/.test(feed.id))continue;
     this.rssFeeds.push({
      id:feed.id,url,match:typeof feed.match==="string"?feed.match.slice(0,80):"",
      auto:feed.auto===true,initialized:feed.initialized===true,
      seen:Array.isArray(feed.seen)?feed.seen.filter(x=>typeof x==="string").slice(0,150):[],
      items:Array.isArray(feed.items)?feed.items.slice(0,30):[],
      lastPoll:Number.isFinite(feed.lastPoll)?feed.lastPoll:0,error:""
     });
    }catch(_){}
   }
   if(Array.isArray(saved.jobs))this.jobs=saved.jobs.filter(j=>j&&typeof j.id==="string"&&["youtube","p2p"].includes(j.kind)&&typeof j.url==="string").slice(-700).map(j=>({
    ...j,state:activeStates.has(j.state)?"queued":j.state,
    notBefore:Number.isSafeInteger(j.notBefore)&&j.notBefore>0?j.notBefore:0,
    retryCount:Math.max(0,Math.min(2,Number(j.retryCount)||0)),
    progress:Math.max(0,Math.min(100,Number(j.progress)||0)),
    label:typeof j.label==="string"&&j.label.length<=48&&!/[\x00-\x1f\x7f]/.test(j.label)?j.label.trim():"",
    manualSpeedLimits:j.manualSpeedLimits&&Number.isInteger(j.manualSpeedLimits.down)&&Number.isInteger(j.manualSpeedLimits.up)?
     {down:Math.max(0,Math.min(1000000,j.manualSpeedLimits.down)),up:Math.max(0,Math.min(1000000,j.manualSpeedLimits.up))}:{down:0,up:0},
    speed:0,peers:0
   }));
  }catch(_){}
  this.tickTimer=setInterval(()=>this.pump(),3500);this.tickTimer.unref?.();
  this.rssTimer=setInterval(()=>void this.pollRss(),30*60000);this.rssTimer.unref?.();
  setImmediate(()=>{this.pump();void this.pollRss();});
 }
 destination(){
  const base=this.folder||this.getTVFolder?.()||path.join(this.app.getPath("videos"),"DK Kinehall DVR");
  if(!path.isAbsolute(base)||base===path.parse(base).root)throw Error("Choose a DVR recording folder");
  fs.mkdirSync(base,{recursive:true,mode:0o700});return fs.realpathSync(base);
 }
 streamDestination(job){
  if(!job?.streamOnly||!/^[a-f0-9]{24}$/.test(job.id))throw Error("Invalid temporary stream job");
  const dir=path.join(this.streamRoot,job.id);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if(!fs.lstatSync(dir).isDirectory()||!fs.realpathSync(dir).startsWith(this.streamRoot+path.sep))
   throw Error("Unsafe temporary torrent cache path");
  return dir;
 }
 clearStreamCache(id){
  if(typeof id!=="string"||!/^[a-f0-9]{24}$/.test(id))return false;
  const dir=path.join(this.streamRoot,id);
  if(path.dirname(dir)!==this.streamRoot)return false;
  try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:120});return true;}
  catch(_){return false;} // Retry on next startup if a helper is still exiting.
 }
 validNetwork(row){
  if(!row)return {p2pSlots:2,videoSlots:2,connections:500,port:0,dht:true,lsd:true,proxyHost:"",proxyPort:0};
  const integer=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)throw Error("Invalid DVR connection setting");return v;};
  const host=String(row.proxyHost||"").trim(),port=integer(row.port,0,65531);
  if(port>0&&port<1024)throw Error("Use automatic port 0 or a port between 1024 and 65531");
  if(host&&(!/^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(host)||host.includes("..")))throw Error("Enter a SOCKS5 hostname or IPv4 address without credentials");
  return {p2pSlots:integer(row.p2pSlots,1,4),videoSlots:integer(row.videoSlots,1,4),connections:integer(row.connections,10,500),port,dht:row.dht===true,lsd:row.lsd===true,proxyHost:host,proxyPort:host?integer(row.proxyPort,1,65535):0};
 }
 validSchedule(row){
  if(!row||typeof row!=="object")return {enabled:false,start:"00:00",end:"06:00",down:0,up:0,days:[0,1,2,3,4,5,6]};
  const time=value=>typeof value==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if(!time(row.start)||!time(row.end))throw Error("Use 24-hour HH:MM times");
  const cap=value=>Number.isSafeInteger(Number(value))&&Number(value)>=0&&Number(value)<=1000000;
  if(!cap(row.down)||!cap(row.up))throw Error("Speed caps must be 0–1,000,000 KiB/s");
  const days=row.days===undefined?[0,1,2,3,4,5,6]:row.days;
  if(!Array.isArray(days)||!days.length||days.length>7||days.some(d=>!Number.isInteger(d)||d<0||d>6)||new Set(days).size!==days.length)
   throw Error("Select at least one valid weekday");
  return {enabled:row.enabled===true,start:row.start,end:row.end,
   down:Number(row.down),up:Number(row.up),days:days.slice().sort((a,b)=>a-b)};
 }
 scheduledNow(){
  if(!this.schedule.enabled)return false;
  const at=new Date(),now=at.getHours()*60+at.getMinutes(),today=at.getDay(),yesterday=(today+6)%7;
  const minute=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
  const start=minute(this.schedule.start),end=minute(this.schedule.end);
  const days=new Set(this.schedule.days||[0,1,2,3,4,5,6]);
  if(start===end)return days.has(today);
  if(start<end)return days.has(today)&&now>=start&&now<end;
  return days.has(today)&&now>=start||days.has(yesterday)&&now<end;
 }
 applyBandwidth(job){
  const peer=this.peers.get(job.id);
  if(!peer||peer.closed||job.kind!=="p2p")return;
  const limits=this.scheduledNow()?this.schedule:(job.manualSpeedLimits||{down:0,up:0});
  const key=limits.down+":"+limits.up;
  const old=this.bandwidthApplied.get(job.id);
  if(old?.peer===peer&&old.key===key)return;
  const state={peer,key};this.bandwidthApplied.set(job.id,state);
  void peer.request("limits",limits.down,limits.up).catch(()=>{
   if(this.bandwidthApplied.get(job.id)===state)this.bandwidthApplied.delete(job.id);
  });
 }
 recordSpeed(job){
  if(job.kind!=="p2p")return;
  let samples=this.speedHistory.get(job.id);
  if(!samples){
   if(this.speedHistory.size>=32)this.speedHistory.delete(this.speedHistory.keys().next().value);
   samples=[];this.speedHistory.set(job.id,samples);
  }
  samples.push({at:Date.now(),down:Math.max(0,Math.trunc(Number(job.speed)||0)),
   up:Math.max(0,Math.trunc(Number(job.uploadSpeed)||0))});
  if(samples.length>120)samples.shift();
 }
 async refreshFeed(feed){
  if(this.stopping||!this.rssFeeds.includes(feed)||this.rssRefreshing.has(feed.id))return;
  this.rssRefreshing.add(feed.id);
  try{
   const items=await rss.fetchRSS(feed.url);
   if(this.stopping||!this.rssFeeds.includes(feed))return;
   const old=new Set(feed.seen),fresh=items.filter(x=>!old.has(x.key));
   const first=!feed.initialized;
   feed.items=items.slice(0,30);
   feed.seen=[...new Set([...items.map(x=>x.key),...feed.seen])].slice(0,150);
   feed.initialized=true;feed.error="";feed.lastPoll=Date.now();
   if(!first&&feed.auto){
    let count=0;
    for(const item of fresh){
     if(count>=3)break;
     if(!validMagnet(item.magnet)||feed.match&&!item.title.toLowerCase().includes(feed.match.toLowerCase()))continue;
     try{this.add(item.magnet,{label:"RSS"});count++;}catch(_){}
    }
   }
   this.changed();
  }catch(e){
   if(this.rssFeeds.includes(feed)){feed.error=cleanError(e.message);feed.lastPoll=Date.now();this.changed();}
  }finally{this.rssRefreshing.delete(feed.id);}
 }
 async pollRss(force=false){
  if(this.stopping)return;
  for(const feed of this.rssFeeds){
   if(!force&&feed.lastPoll&&Date.now()-feed.lastPoll<30*60000)continue;
   await this.refreshFeed(feed);
   if(this.stopping)return;
  }
 }
 save(){
  fs.mkdirSync(this.base,{recursive:true,mode:0o700});
  const tmp=this.file+"."+process.pid+".tmp";
  fs.writeFileSync(tmp,JSON.stringify({folder:this.folder,network:this.network,schedule:this.schedule,rssFeeds:this.rssFeeds,jobs:this.jobs.filter(job=>!job.streamOnly)},null,2),{mode:0o600});
  fs.renameSync(tmp,this.file);
 }
 changed(){this.save();if(!this.home?.isDestroyed())this.home.webContents.send("dk-dvr:changed");}
 tools(){
  const youtube=[path.join(this.toolDir,"yt-dlp"),path.join(this.app.getAppPath(),"bin","yt-dlp"),binaryFromPath("yt-dlp")].find(executable)||"";
  const p2p=[path.join(this.toolDir,"dk-kinehall-p2p"),path.join(this.app.getAppPath(),"bin","dk-kinehall-p2p")].find(executable)||"";
  return {youtube:!!youtube,p2p:!!p2p,youtubePath:youtube,p2pPath:p2p};
 }
 list(){
  return {folder:this.folder||this.getTVFolder?.()||path.join(this.app.getPath("videos"),"DK Kinehall DVR"),
   jobs:this.jobs.slice().reverse().map(j=>({...j,files:Array.isArray(j.files)?j.files.slice(0,300):[],speedHistory:j.kind==="p2p"?this.speedHistory.get(j.id)||[]:[]})),
   engines:{youtube:this.tools().youtube,p2p:this.tools().p2p},
   network:this.network,schedule:this.schedule,scheduleActive:this.scheduledNow(),rssFeeds:this.rssFeeds.map(f=>({...f,items:f.items.slice(0,30),seen:undefined})),
   active:this.processes.size+this.peers.size};
 }
 add(url,options={}){
  const kind=validMagnet(url)||options.torrentFile?"p2p":validMediaURL(url)?"youtube":null;
  if(!kind)throw Error("Enter a supported video URL, magnet link or torrent file");
  const streamOnly=kind==="p2p"&&options?.streamOnly===true;
  const notBefore=scheduledTime(options.notBefore);
  if(streamOnly&&(notBefore>Date.now()||options.startPaused===true))throw Error("Temporary streams cannot be scheduled or started paused");
  const playlist=kind==="youtube"?playlistURL(url,options.includePlaylist===true):"";
  if(playlist)url=playlist;
  const previous=this.jobs.find(j=>(j.url===url||(playlist&&playlistURL(j.url)===playlist))&&Boolean(j.streamOnly)===streamOnly&&
   (["scheduled","queued","downloading","seeding","paused","getting-metadata"].includes(j.state)||(playlist&&["complete","failed"].includes(j.state))));
  if(previous&&playlist&&["complete","failed"].includes(previous.state)){
   previous.playlist=true;previous.state=notBefore>Date.now()?"scheduled":"queued";previous.notBefore=notBefore;previous.retryCount=0;previous.error="";previous.progress=0;this.changed();this.pump();return previous.id;
  }
  if(previous)return previous.id;
  if(this.jobs.length>=700)throw Error("DVR list full; remove older jobs");
  const job={id:randomBytes(12).toString("hex"),kind,url,quality:["best","1080","720","480"].includes(options.quality)?options.quality:"best",
   state:kind==="p2p"&&options.startPaused===true?"paused":notBefore>Date.now()?"scheduled":"queued",notBefore:options.startPaused===true&&kind==="p2p"?0:notBefore,retryCount:0,playlist:!!playlist,progress:0,speed:0,peers:0,name:options.torrentFile?path.basename(url):kind==="p2p"?"Magnet transfer":playlist?"YouTube playlist":"Online video",
   added:Date.now(),streamOnly,manualSpeedLimits:{down:0,up:0},label:kind==="p2p"?cleanTorrentLabel(String(options.label||"")):"",
   output:"",error:"",files:[],total:0,downloaded:0};
  if(streamOnly)this.streamDestination(job);else{const folder=this.destination();if(kind==="p2p")job.saveFolder=folder;}
  this.jobs.push(job);this.changed();this.pump();return job.id;
 }
 async pickTorrent(options={}){
  const answer=await this.dialog.showOpenDialog(this.home,{properties:["openFile"],filters:[{name:"Torrent metadata",extensions:["torrent"]}]});
  if(answer.canceled||!answer.filePaths?.[0])return null;
  const file=fs.realpathSync(answer.filePaths[0]),stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>8*1024*1024||!file.toLowerCase().endsWith(".torrent"))throw Error("Invalid torrent file");
  return this.add(file,{torrentFile:true,streamOnly:options?.streamOnly===true,notBefore:options.notBefore,startPaused:options.startPaused===true});
 }
 async selectFolder(){
  const answer=await this.dialog.showOpenDialog(this.home,{properties:["openDirectory","createDirectory"]});
  if(answer.canceled||!answer.filePaths?.[0])return false;
  const dir=fs.realpathSync(answer.filePaths[0]);if(!fs.statSync(dir).isDirectory())throw Error("Invalid recording folder");
  this.folder=dir;this.setTVFolder?.(dir);this.changed();return true;
 }
 pump(){
  if(this.stopping)return;
  const tools=this.tools();
  const activeYT=this.processes.size,activeP2P=this.peers.size;
  let y=activeYT,p=activeP2P;
  for(const job of this.jobs){
   if(job.kind==="p2p"&&this.peers.has(job.id))this.applyBandwidth(job);
   if(job.state==="scheduled"&&Number(job.notBefore||0)<=Date.now()){job.state="queued";job.notBefore=0;this.changed();}
   if(job.state!=="queued"||this.processes.has(job.id)||this.peers.has(job.id))continue;
   const failLaunch=error=>{job.state="failed";job.error=cleanError(error?.message||error);job.speed=0;this.changed();};
   if(job.kind==="youtube"&&tools.youtubePath&&y<this.network.videoSlots){y++;try{this.launchYoutube(job,tools.youtubePath);}catch(error){failLaunch(error);}}
   if(job.kind==="p2p"&&tools.p2pPath&&p<this.network.p2pSlots){p++;void this.launchP2P(job,tools.p2pPath).catch(failLaunch);}
  }
 }
 launchYoutube(job,bin){
  const base=this.destination(),playlist=!!playlistURL(job.url);
  let folder=base;
  if(playlist){if(!/^[a-f0-9]{24}$/.test(job.id))throw Error("Invalid playlist job");folder=path.join(base,"Playlist-"+job.id);if(job.playlistFolder){const saved=job.playlistFolder;if(!path.isAbsolute(saved)||path.basename(saved)!=="Playlist-"+job.id||!fs.existsSync(saved))throw Error("Original playlist folder unavailable; reconnect its drive");folder=saved;}else fs.mkdirSync(folder,{recursive:true,mode:0o700});if(!fs.lstatSync(folder).isDirectory()||fs.realpathSync(folder)!==folder)throw Error("Invalid playlist folder");job.playlist=true;job.playlistFolder=folder;job.playlistCompleted=Array.isArray(job.playlistCompleted)?job.playlistCompleted:[];job.name="YouTube playlist";}
  const quality=job.quality==="best"?"bv*+ba/b": "bv*[height<="+job.quality+"]+ba/b[height<="+job.quality+"]";
  const args=["--ignore-config","--newline","--continue",playlist?"--yes-playlist":"--no-playlist","--no-overwrites",
    "--progress-template","download:%(progress._percent_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.speed)s|%(progress.eta)s",
    "--print","after_move:filepath","--retries","3","--fragment-retries","3","--no-simulate","-P",folder,"-o",playlist?"%(playlist_index)05d - %(title).160B [%(id)s].%(ext)s":"%(title).160B [%(id)s].%(ext)s",
    "-f",quality,"--merge-output-format","mkv","--",job.url];
  if(playlist){args.splice(args.length-2,0,"--download-archive",path.join(folder,".download-archive.txt"),"--print","before_dl:dk-playlist:%(playlist_index)s|%(playlist_count)s|%(title)s");}
  const ffmpeg=path.join(this.app.getAppPath(),"bin","ffmpeg");
  if(executable(ffmpeg))args.splice(args.length-2,0,"--ffmpeg-location",path.dirname(ffmpeg));
  const child=spawn(bin,args,{stdio:["ignore","pipe","pipe"],shell:false,env:{...process.env,NO_COLOR:"1"}});
  this.processes.set(job.id,child);job.state="downloading";job.error="";this.changed();
  let buffer="",errors="";
  child.stdout.setEncoding("utf8");child.stderr.setEncoding("utf8");
  child.stdout.on("data",chunk=>{
   buffer+=chunk;
   if(buffer.length>200000)buffer=buffer.slice(-100000);
   let end;
   while((end=buffer.indexOf("\n"))>=0){
    const line=buffer.slice(0,end).trim();buffer=buffer.slice(end+1);
    if(playlist&&line.startsWith("dk-playlist:")){const [index,count,...title]=line.slice(12).split("|");job.playlistIndex=Number(index)||0;job.playlistCount=Number(count)||0;job.name="Playlist "+(job.playlistIndex||"?")+"/"+(job.playlistCount||"?")+" · "+title.join("|").slice(0,160);job.progress=0;job.downloaded=0;job.total=0;job.speed=0;job.eta=0;}
    else if(line.startsWith("download:")){
     const cols=line.slice(9).split("|");const percent=Number((cols[0]||"").replace(/[^0-9.]/g,""));
     if(Number.isFinite(percent))job.progress=Math.max(0,Math.min(100,percent));
     job.downloaded=Number(cols[1])||job.downloaded;job.total=Number(cols[2])||job.total;job.speed=Number(cols[3])||0;job.eta=Number(cols[4])||0;
    }else if(line.startsWith(folder+path.sep)){job.output=line.slice(0,4096);if(playlist){if(!job.playlistCompleted.includes(job.output))job.playlistCompleted.push(job.output);this.changed();}else job.name=path.basename(job.output);}
   }
  });
  child.stderr.on("data",chunk=>{errors=(errors+chunk).slice(-2800);});
  child.on("error",e=>{job.error=cleanError(e.message);});
  child.on("close",code=>{
   this.processes.delete(job.id);
   if(job.state==="downloading"){
    job.state=code===0?"complete":"failed";if(code===0){job.progress=100;job.retryCount=0;job.notBefore=0;}
    else{job.error=cleanError(job.error||errors||"yt-dlp exited "+code);
     if(!this.stopping&&retryableVideoError(errors+" "+job.error)&&Number(job.retryCount||0)<2){job.retryCount=Number(job.retryCount||0)+1;job.notBefore=Date.now()+30000*job.retryCount;job.state="scheduled";}
    }
   }
   if(playlist)job.name="YouTube playlist · "+job.playlistCompleted.length+" completed";
   job.speed=0;this.changed();this.pump();
  });
 }
 async launchP2P(job,bin){
  let folder;
  if(job.streamOnly)folder=this.streamDestination(job);
  else if(job.saveFolder){if(!path.isAbsolute(job.saveFolder)||path.parse(job.saveFolder).root===job.saveFolder||!fs.existsSync(job.saveFolder)||fs.realpathSync(job.saveFolder)!==job.saveFolder||!fs.statSync(job.saveFolder).isDirectory())throw Error("Original torrent destination unavailable; reconnect its drive");folder=job.saveFolder;}
  else folder=this.destination();
  const network={...this.network};const used=new Set([...this.peers.values()].map(p=>p.networkSlot));let slot=0;while(used.has(slot))slot++;
  const peer=new PeerProcess(bin,job,this.base,()=>{
   if(job.streamOnly&&(!this.peers.has(job.id)||this.peers.get(job.id)===peer))this.clearStreamCache(job.id);
   this.bandwidthApplied.delete(job.id);
   if(this.peers.get(job.id)!==peer)return;
   this.peers.delete(job.id);clearInterval(peer.timer);
   if(!this.stopping&&["downloading","getting-metadata","seeding","checking"].includes(job.state)){
    job.state="failed";job.error=peer.error||peer.stderr||"P2P helper stopped";this.changed();this.pump();
   }
  });
  peer.networkSlot=slot;this.peers.set(job.id,peer);
  job.state="getting-metadata";job.error="";this.changed();
  try{
   const custom=network.connections!==500||network.port!==0||!network.dht||!network.lsd||!!network.proxyHost;
   if(custom)await peer.request("network",network.connections,network.port?network.port+slot:0,network.dht?1:0,network.lsd?1:0,network.proxyHost,network.proxyPort);
   const restored=!job.streamOnly&&fs.existsSync(peer.resumeFile);
   let result;
   if(restored){try{result=await peer.request("restore");}catch(e){if(job.saveFolder)throw Error("Saved torrent could not be restored: "+e.message);result=await peer.request(job.url.startsWith("magnet:")?"start-magnet":"start-torrent",job.url,folder);}if(result.ok)await peer.request("resume");}
   else result=await peer.request(job.url.startsWith("magnet:")?"start-magnet":"start-torrent",job.url,folder);
   if(!result.ok)throw Error(result.error||"Could not start P2P");
   job.state="downloading";this.changed();this.applyBandwidth(job);
   let polling=false;
   const timer=setInterval(async()=>{
    if(peer.closed){clearInterval(timer);return;}
    if(polling||peer.releasing)return;polling=true;
    try{
     const row=await peer.request("status");if(this.peers.get(job.id)!==peer||peer.releasing)return;const st=row.status||{};
     job.name=String(st.name||job.name).slice(0,200);job.progress=Math.max(0,Math.min(100,Number(st.progress||0)*100));
     job.downloaded=Number(st.downloaded)||0;job.total=Number(st.total)||0;job.speed=Number(st.download_rate)||0;
     job.uploadSpeed=Number(st.upload_rate)||0;job.ratio=Number(st.share_ratio)||0;job.peers=Number(st.peers)||0;
     job.seeds=Number(st.seeds)||0;
     job.engineState=String(st.state||"").slice(0,80);job.totalUploaded=Number(st.total_uploaded)||0;job.totalDownloaded=Number(st.total_downloaded)||0;job.knownPeers=Number(st.known_peers)||0;job.knownSeeds=Number(st.known_seeds)||0;job.trackerCount=Number(st.tracker_count)||0;job.hasIncoming=typeof st.has_incoming==="boolean"?st.has_incoming:null;
     job.eta=job.speed>0&&job.total>job.downloaded?Math.ceil((job.total-job.downloaded)/job.speed):null;
     if(!job.streamOnly&&typeof st.save_path==="string"&&path.isAbsolute(st.save_path)&&st.save_path!==path.parse(st.save_path).root){job.saveFolder=st.save_path;}
     if(row.settings){job.seedRules={ratio:Number(row.settings.seed_ratio_limit)||0,minutes:Number(row.settings.seed_time_limit_minutes)||0};}
     if(job.state!=="paused")job.state=st.paused?"paused":/^Checking/.test(job.engineState)?"checking":st.seeding?"seeding":st.metadata_ready?"downloading":"getting-metadata";
     if(st.error)job.error=cleanError(st.error);
     if(Array.isArray(row.files))job.files=row.files.slice(0,300);
     this.recordSpeed(job);this.changed();
     if(st.paused&&!job.streamOnly){peer.releasing=true;try{await peer.request("quit");}catch(e){job.error=cleanError(e.message);peer.shutdown();}finally{clearInterval(timer);if(this.peers.get(job.id)===peer)this.peers.delete(job.id);this.bandwidthApplied.delete(job.id);job.speed=0;job.uploadSpeed=0;this.changed();this.pump();}}
    }catch(e){if(this.peers.get(job.id)===peer){job.error=cleanError(e.message);this.changed();}}finally{polling=false;}
   },2500);
   timer.unref?.();peer.timer=timer;
  }catch(e){
   job.state="failed";job.error=cleanError(e.message);this.changed();peer.shutdown();this.pump();
  }
 }
 async handle(action,value){
  if(action==="status")return this.list();
  if(action==="folder")return this.selectFolder();
  if(action==="rss-add"){
   const url=rss.validateFeedURL(value?.url);
   if(this.rssFeeds.some(f=>f.url===url))throw Error("RSS feed is already subscribed");
   if(this.rssFeeds.length>=20)throw Error("RSS feed limit reached");
   const feed={id:randomBytes(8).toString("hex"),url,match:String(value?.match||"").trim().slice(0,80),
    auto:value?.auto===true,initialized:false,seen:[],items:[],lastPoll:0,error:""};
   this.rssFeeds.push(feed);this.changed();void this.refreshFeed(feed);return this.list();
  }
  if(action==="rss-remove"){
   const index=this.rssFeeds.findIndex(f=>f.id===value?.id);
   if(index<0)throw Error("RSS subscription unavailable");
   this.rssFeeds.splice(index,1);this.changed();return this.list();
  }
  if(action==="rss-update"){
   const feed=this.rssFeeds.find(f=>f.id===value?.id);
   if(!feed)throw Error("RSS subscription unavailable");
   feed.auto=value?.auto===true;feed.match=String(value?.match||"").trim().slice(0,80);
   this.changed();return this.list();
  }
  if(action==="rss-refresh"){
   if(value?.id){
    const feed=this.rssFeeds.find(f=>f.id===value.id);
    if(!feed)throw Error("RSS subscription unavailable");
    await this.refreshFeed(feed);
   }else await this.pollRss(true);
   return this.list();
  }
  if(action==="torrent-file")return this.pickTorrent(value||{});
  if(action==="network-settings"){if(this.peers.size)throw Error("Pause all active torrents before changing connection settings.");this.network=this.validNetwork(value);this.changed();this.pump();return this.list();}
  if(action==="schedule"){
   this.schedule=this.validSchedule(value||{});
   this.bandwidthApplied.clear();this.changed();this.pump();return this.list();
  }
  if(action==="add")return this.add(typeof value==="string"?value:value?.url,typeof value==="object"?value:{});
  if(!["pause","resume","retry","remove","file-priority","select-file","speed-limits","seed-rules","reannounce","recheck","queue-up","queue-down","trackers","tracker-add","tracker-remove","stream-start","stream-stop","label","refresh-playlist","reschedule"].includes(action))throw Error("Unknown DVR action");
  const job=this.jobs.find(j=>j.id===value?.id);if(!job)throw Error("DVR job unavailable");
  if(action==="reschedule"){
   if(job.streamOnly||!["scheduled","queued","paused","failed"].includes(job.state)||this.processes.has(job.id)||this.peers.has(job.id))throw Error("Only inactive permanent jobs can be scheduled");
   job.notBefore=scheduledTime(value.notBefore);job.state=job.notBefore>Date.now()?"scheduled":"queued";job.retryCount=0;job.error="";this.changed();this.pump();return this.list();
  }
  if(action==="refresh-playlist"){
   if(job.kind!=="youtube"||!playlistURL(job.url)||!["complete","failed"].includes(job.state)||this.processes.has(job.id))throw Error("Only finished or failed playlists can be refreshed");
   job.notBefore=0;job.retryCount=0;job.error="";job.progress=0;job.state="queued";this.changed();this.pump();return this.list();
  }
  if(action==="label"){
   if(job.kind!=="p2p")throw Error("Labels are for torrents");
   job.label=cleanTorrentLabel(value?.label);this.changed();return this.list();
  }
  const peer=this.peers.get(job.id),child=this.processes.get(job.id);
  if(action==="queue-up"||action==="queue-down"){
   const idx=this.jobs.indexOf(job),other=idx+(action==="queue-up"?-1:1);
   if(other>=0&&other<this.jobs.length){this.jobs.splice(idx,1);this.jobs.splice(other,0,job);this.changed();}
   this.pump();return this.list();
  }
  if(action==="remove"){
   if(peer){try{await peer.request("remove");}catch(_){}clearInterval(peer.timer);peer.shutdown();this.peers.delete(job.id);this.bandwidthApplied.delete(job.id);}
   else if(job.streamOnly)this.clearStreamCache(job.id);
   if(child)child.kill("SIGINT");
   job.state="cancelled";this.jobs=this.jobs.filter(j=>j!==job);this.speedHistory.delete(job.id);this.changed();this.pump();return this.list();
  }
  if(action==="pause"){
   if(peer){if(peer.releasing)throw Error("Transfer is already stopping");peer.releasing=true;try{await peer.request("pause");job.state="paused";await peer.request("quit");clearInterval(peer.timer);this.peers.delete(job.id);this.bandwidthApplied.delete(job.id);job.speed=0;job.uploadSpeed=0;}finally{peer.releasing=false;}}
   else if(job.streamOnly&&job.state==="queued"){job.state="paused";this.clearStreamCache(job.id);}
   else if(child){job.state="paused";child.kill("SIGINT");}
   else if(["queued","scheduled"].includes(job.state))job.state="paused";
   else throw Error("Job cannot be paused");
   this.changed();this.pump();return this.list();
  }
  if(["resume","retry"].includes(action)){
   if(peer&&!peer.closed){if(peer.releasing)throw Error("Transfer is still stopping; try again");await peer.request("resume");job.state="downloading";job.error="";this.changed();return this.list();}
   if(child)throw Error("Download is already active");
   if(!["paused","failed","cancelled","queued","scheduled","downloading"].includes(job.state))throw Error("Job cannot be restarted");
   job.state="queued";job.notBefore=0;job.retryCount=0;job.error="";this.changed();this.pump();return this.list();
  }
  if(job.kind!=="p2p"||!peer||peer.closed)throw Error("P2P transfer is not running");
  const map={"file-priority":"priority","select-file":"select","speed-limits":"limits","seed-rules":"seed-rules","reannounce":"reannounce","recheck":"recheck","queue-up":"queue-up","queue-down":"queue-down","trackers":"trackers","tracker-add":"tracker-add","tracker-remove":"tracker-remove","stream-start":"stream-start","stream-stop":"stream-stop"};
  let args=[];
  if(action==="file-priority")args=[Math.trunc(Number(value.index)||0),Math.min(7,Math.max(0,Math.trunc(Number(value.priority)||0)))];
  if(action==="select-file")args=[Math.trunc(Number(value.index)||0)];
  if(action==="stream-start"){
   const files=Array.isArray(job.files)?job.files:[];
   const chosen=files.find(f=>f.index===job.selectedFileIndex&&f.video)||files
    .filter(f=>f.video&&Number(f.size)>0)
    .sort((a,b)=>{
     const playability=f=>/\.(mp4|webm|m4v)$/i.test(String(f.path||""))?1:0;
     return playability(b)-playability(a)||Number(b.size)-Number(a.size);
    })[0];
   if(!chosen)throw Error("Torrent metadata has no selectable video file");
   await peer.request("select",Math.trunc(Number(chosen.index)));
   job.selectedFileIndex=chosen.index;
  }
  if(action==="speed-limits"){
   const down=Math.max(0,Math.min(1000000,Math.trunc(Number(value.down)||0)));
   const up=Math.max(0,Math.min(1000000,Math.trunc(Number(value.up)||0)));
   job.manualSpeedLimits={down,up};this.bandwidthApplied.delete(job.id);
   this.applyBandwidth(job);this.changed();return this.list();
  }
  if(action==="seed-rules"){const ratio=Number(value.ratio),minutes=Number(value.minutes);if(!Number.isFinite(ratio)||ratio<0||ratio>10000||!Number.isInteger(minutes)||minutes<0||minutes>1000000)throw Error("Invalid seed limits");args=[ratio,minutes];}
  if(action==="tracker-add"||action==="tracker-remove"){
   if(!validTrackerURL(value?.url))throw Error("Use a valid HTTP, HTTPS or UDP tracker URL");
   args=[value.url];
  }
  const response=await peer.request(map[action],...args);
  if(action==="tracker-add"||action==="tracker-remove")return peer.request("trackers");
  if(action==="select-file")job.selectedFileIndex=args[0];
  if(action==="seed-rules")job.seedRules={ratio:args[0],minutes:args[1]};
  if(action==="file-priority"){const file=job.files?.find(f=>f.index===args[0]);if(file)file.priority=args[1];}
  if(action==="trackers"||action==="stream-start")return response;
  this.changed();return this.list();
 }
 close(){
  this.stopping=true;clearInterval(this.tickTimer);clearInterval(this.rssTimer);
  for(const [id,child] of this.processes){child.kill("SIGINT");const job=this.jobs.find(j=>j.id===id);if(job?.state==="downloading")job.state="queued";}
  for(const [id,peer] of this.peers){clearInterval(peer.timer);peer.shutdown();const job=this.jobs.find(j=>j.id===id);if(job&&["downloading","getting-metadata","seeding","checking"].includes(job.state))job.state="queued";}
  this.save();
 }
}
module.exports={DVRCenter,validMagnet,validMediaURL,validTrackerURL};
