"use strict";
/* DK Kinehall virtual television: local-only clock-based playout.
 * Original DK Softworks module. Does not mutate source media or replace Player.
 */
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const {spawn,execFile}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const CHANNEL_LIMIT=32,MEDIA_LIMIT=600,CLIENT_LIMIT=4;
// Built-in local networks use 1, 2 and 3; user-created channels stay 901+.
const PRESET_CHANNELS=Object.freeze([
 {preset:"all",number:"1",name:"All",kind:"mixed",era:"modern",filter:""},
 {preset:"cartoons",number:"2",name:"Cartoons",kind:"mixed",era:"modern",filter:""},
 {preset:"classics",number:"3",name:"Classics",kind:"mixed",era:"classic",filter:""}
]);
const CARTOON_SERIES=/\b(?:looney tunes|merrie melodies|tom and jerry|south park|the simpsons|the smurfs|scooby[ -]?doo|flintstones|jetsons|animaniacs|tiny toon adventures|pinky and the brain|popeye|betty boop|woody woodpecker|ren and stimpy|rugrats|ducktales|garfield|futurama|family guy|american dad|king of the hill|spongebob|batman the animated series)\b/i;
const isCartoon=item=>Array.isArray(item.genres)&&item.genres.some(g=>/\banimation\b|\bcartoon\b/i.test(g))||
 CARTOON_SERIES.test([item.series,item.title,item.path].join(" "));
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
  rows.push({title:item.title,start:at,end:finish,desc:item.kind==="tv"?item.series||"TV episode":"Movie",estimated:item.estimated});
  t=finish;
 }
 return rows;
}
// Programme identities deliberately ignore duplicate copies of the same title.
// Channel ordering is deterministic, but each persisted channel ID is a
// separate seed. A common clock no longer means identical playlists.
const norm=value=>String(value||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function programmeKey(item){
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
function planSchedules(channels,pools,previous,start,end){
 const plans={},states=[];
 for(const channel of channels){
  const pool=(pools.get(channel.id)||[]).filter(x=>Number.isFinite(x.seconds)&&x.seconds>0);
  if(!pool.length){plans[channel.id]=[];continue;}
  const byPath=new Map(pool.map(x=>[x.path,x]));
  const order=pool.slice().sort((a,b)=>seedHash(channel.id+":"+a.path)-seedHash(channel.id+":"+b.path)||a.path.localeCompare(b.path));
  const old=Array.isArray(previous?.[channel.id])?previous[channel.id]:[];
  const rows=[];
  for(const entry of old){
   if(entry.end<=start)continue;
   const item=byPath.get(entry.path);
   if(!item||item.mtime!==entry.mtime||!Number.isFinite(entry.start)||!Number.isFinite(entry.end)||entry.end<=entry.start||(!rows.length&&entry.start>start)||(rows.length&&entry.start!==rows[rows.length-1].end))break;
   rows.push({...entry,key:programmeKey(item)});
  }
  plans[channel.id]=rows;
  states.push({channel,order,rows,next:rows.length?rows[rows.length-1].end:start});
 }
 for(let guard=0;guard<300000;guard++){
  states.sort((a,b)=>a.next-b.next||seedHash(a.channel.id)-seedHash(b.channel.id));
  const state=states[0];if(!state||state.next>=end)break;
  const {channel,order,rows,next}=state;
  const last=rows[rows.length-1],previousIndex=last?order.findIndex(x=>x.path===last.path):-1;
  const offset=previousIndex>=0?(previousIndex+1)%order.length:seedHash(channel.id+":"+next)%order.length;
  let chosen=null,fallback=null;
  for(let i=0;i<order.length;i++){
   const item=order[(offset+i)%order.length],key=programmeKey(item);
   if(!fallback)fallback=item;
   if(order.length>1&&last?.key===key&&i<order.length-1)continue;
   const finish=next+Math.ceil(item.seconds);
   const overlaps=states.some(other=>other!==state&&other.rows.some(entry=>entry.key===key&&entry.start<finish&&entry.end>next));
   if(!overlaps){chosen=item;break;}
  }
  chosen=chosen||fallback;
  const finish=next+Math.ceil(chosen.seconds);
  rows.push({path:chosen.path,mtime:chosen.mtime,start:next,end:finish,key:programmeKey(chosen),estimated:!!chosen.estimated});
  state.next=finish;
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
  return {title:item.title,start:entry.start,end:entry.end,desc:item.kind==="tv"?item.series||"TV episode":"Movie",estimated:entry.estimated};
 }).filter(Boolean);
}
class VirtualTV{
 constructor({app,getSources,inSource}){
  this.app=app;this.getSources=getSources;this.inSource=inSource;
  this.base=path.join(app.getPath("userData"),"virtual-tv-v1");
  this.file=path.join(this.base,"channels.json");this.durationFile=path.join(this.base,"durations.json");
  this.presetMarker=path.join(this.base,"default-channels-v1.json");
  this.scheduleFile=path.join(this.base,"programme-schedules-v2.json");this.schedules={};
  this.channels=[];this.durations={};this.server=null;this.listening=null;this.clients=new Set();
  this.probeQueue=[];this.probeQueued=new Set();this.probeActive=0;this.closed=false;
  try{const data=JSON.parse(fs.readFileSync(this.file,"utf8"));if(Array.isArray(data))this.channels=data.filter(c=>c&&/^[a-f0-9]{16}$/.test(c.id)&&typeof c.name==="string").slice(0,CHANNEL_LIMIT);}catch(_){}
  try{const data=JSON.parse(fs.readFileSync(this.durationFile,"utf8"));if(data&&typeof data==="object"&&!Array.isArray(data))this.durations=data;}catch(_){}
  try{const data=JSON.parse(fs.readFileSync(this.scheduleFile,"utf8"));if(data&&typeof data==="object"&&!Array.isArray(data))this.schedules=data;}catch(_){}
  // Initial installation adds these once. Deleted presets never reappear
  // automatically, but Restore default channels remains available.
  if(!fs.existsSync(this.presetMarker)){
   try{
    this.restorePresets();
    fs.mkdirSync(this.base,{recursive:true,mode:0o700});
    fs.writeFileSync(this.presetMarker,JSON.stringify({seeded:true,version:1}),{mode:0o600,flag:"wx"});
   }catch(_){/* Missing permissions must not prevent the main app starting. */}
  }
 }
 restorePresets(){
  let added=0;const now=Math.floor(Date.now()/1000);
  for(const preset of PRESET_CHANNELS){
   if(this.channels.length>=CHANNEL_LIMIT||
    this.channels.some(c=>c.preset===preset.preset||String(c.number)===preset.number))continue;
   this.channels.push({...preset,id:randomBytes(8).toString("hex"),anchor:now});
   added++;
  }
  if(added)this.persist();
  return added;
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
  let rows=[];try{const file=path.join(this.app.getPath("userData"),"viewer-catalog.json");if(fs.statSync(file).size>64*1024*1024)return [];rows=JSON.parse(fs.readFileSync(file,"utf8"));}catch(_){return [];}
  if(!Array.isArray(rows))return [];
  const roots=this.getSources().map(r=>r.path),seen=new Set(),result=[];
  for(const r of rows){
   if(!r||!["movie","tv"].includes(r.kind)||typeof r.nativePath!=="string"||seen.has(r.nativePath))continue;
   try{
    const actual=fs.realpathSync(r.nativePath),st=fs.statSync(actual);
    if(!st.isFile()||!roots.some(root=>this.inSource(root,actual)))continue;
    // Archive year folders are usable when historical-shorts metadata
    // has not yet provided a release year.
    const folderYear=Number(path.basename(path.dirname(actual)));
    const year=Number(r.year)||(Number.isInteger(folderYear)&&folderYear>=1900&&folderYear<=2099?folderYear:0);
    seen.add(r.nativePath);result.push({path:actual,mtime:Math.floor(st.mtimeMs),kind:r.kind,
     title:safeText(r.episodeTitle||r.title||path.basename(actual),200),
     series:safeText(r.series,160),season:Number(r.season)||0,episode:Number(r.episode)||0,year,
     genres:Array.isArray(r.genres)?r.genres.filter(x=>typeof x==="string").slice(0,12):[]});
   }catch(_){}
   if(result.length>=3000)break;
  }
  return result;
 }
 chosen(channel,catalog){
  const search=String(channel.filter||"").toLowerCase();
  // The Classics preset runs through the 1990s; user-created classic-era
  // networks retain their original pre-1980 behavior.
  const cutoff=channel.preset==="classics"?2000:channel.era==="classic"?1980:0;
  return catalog.filter(item=>(channel.kind==="mixed"||item.kind===channel.kind)
    &&(!cutoff||item.year>0&&item.year<cutoff)
    &&(channel.preset!=="cartoons"||isCartoon(item))
    &&(!search||[item.title,item.series].join(" ").toLowerCase().includes(search)))
    .sort((a,b)=>a.kind.localeCompare(b.kind)||a.series.localeCompare(b.series)||a.season-b.season||a.episode-b.episode||a.year-b.year||a.title.localeCompare(b.title))
    .slice(0,MEDIA_LIMIT);
 }
 duration(item){
  const existing=this.durations[item.path];
  if(existing&&existing.mtime===item.mtime&&existing.seconds>0)return {seconds:existing.seconds,estimated:false};
  // Never spawnSync from Electron's main process: repeated 1200ms probes
  // made live tuning and EPG refresh block for many seconds.
  if(!this.closed&&!this.probeQueued.has(item.path)&&this.probeQueue.length<128){
   this.probeQueued.add(item.path);this.probeQueue.push(item);this.pumpProbes();
  }
  return {seconds:item.kind==="movie"?7200:1800,estimated:true};
 }
 pumpProbes(){
  while(!this.closed&&this.probeActive<2&&this.probeQueue.length){
   const item=this.probeQueue.shift(),probe=this.executable("ffprobe");
   if(!probe){this.probeQueued.delete(item.path);return;}
   this.probeActive++;
   execFile(probe,["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1","--",item.path],
    {encoding:"utf8",timeout:5500,maxBuffer:32768,env:this.codecEnv(probe)},(error,stdout)=>{
      if(!this.closed&&!error){
       const seconds=Math.ceil(Number(String(stdout||"").trim()));
       if(Number.isSafeInteger(seconds)&&seconds>=5&&seconds<=24*3600&&this.durations[item.path]?.mtime!==item.mtime){
        this.durations[item.path]={mtime:item.mtime,seconds};
        try{this.persist();}catch(_){}
       }
      }
      this.probeQueued.delete(item.path);this.probeActive--;this.pumpProbes();
    });
  }
 }
 items(channel,catalog){
  return this.chosen(channel,catalog).map(item=>({...item,...this.duration(item)}));
 }
 schedule(catalog,now){
  const pools=new Map(this.channels.map(c=>[c.id,this.items(c,catalog)]));
  // Keep enough history for the guide, plus a stable future schedule.
  const start=Math.floor(now/3600)*3600-2*3600,end=Math.floor(now/3600)*3600+26*3600;
  const plans=planSchedules(this.channels,pools,this.schedules,start,end);
  const before=JSON.stringify(this.schedules),after=JSON.stringify(plans);
  this.schedules=plans;
  if(before!==after){
   try{fs.mkdirSync(this.base,{recursive:true,mode:0o700});const temp=this.scheduleFile+"."+process.pid+".tmp";fs.writeFileSync(temp,after,{mode:0o600});fs.renameSync(temp,this.scheduleFile);}catch(_){}
  }
  return {pools,plans};
 }
 async ensureServer(){
  if(this.server?.listening)return this.server.address().port;
  if(this.listening)return this.listening;
  this.listening=new Promise((resolve,reject)=>{
   const server=http.createServer((req,res)=>this.serve(req,res));
   server.once("error",reject);
   server.listen(0,"127.0.0.1",()=>{this.server=server;server.unref();resolve(server.address().port);});
  }).finally(()=>{this.listening=null;});
  return this.listening;
 }
 async status(){
  const port=await this.ensureServer(),now=Math.floor(Date.now()/1000),catalog=this.catalog();

  const rows=[],programs=[],{pools,plans}=this.schedule(catalog,now);
  for(const c of this.channels){
   const items=pools.get(c.id)||[],current=scheduledPoint(plans[c.id],items,now);
   rows.push({kind:"virtual",id:c.id,name:c.name,number:String(c.number),url:"http://127.0.0.1:"+port+"/channel/"+c.id,
     guideId:"dk-virtual-"+c.id,categories:[c.preset==="cartoons"?"cartoons":c.preset==="classics"?"classics":c.kind==="movie"?"movies":"entertainment"],era:c.era,count:items.length,
     estimated:items.some(x=>x.estimated),current:current?.title||"",commercials:c.era==="classic"?"era-matched":"modern"});
   programs.push(["dk-virtual-"+c.id,scheduledGuide(plans[c.id],items,now-3600,now+24*3600)]);
  }

  return {rows,programs,channels:this.channels.map(c=>({...c})),catalogCount:catalog.length,port,
   m3u:"http://127.0.0.1:"+port+"/channels.m3u",xmltv:"http://127.0.0.1:"+port+"/guide.xml",
   note:"Automatic commercial sourcing is not yet connected. No invented advertisements."};
 }
 async handle(action,value){
  if(action==="status")return this.status();
  if(action==="restore-presets"){this.restorePresets();return this.status();}
  if(action==="create"){
   if(this.channels.length>=CHANNEL_LIMIT)throw Error("Virtual channel limit reached");
   const name=safeText(value?.name,80),kind=value?.kind,era=value?.era;
   if(name.length<2||!["movie","tv","mixed"].includes(kind)||!["modern","classic"].includes(era))throw Error("Choose a channel name, content and era");
   const filter=safeText(value?.filter,80),used=new Set(this.channels.map(c=>String(c.number)));
   const number=String(Array.from({length:CHANNEL_LIMIT},(_,i)=>901+i).find(i=>!used.has(String(i))));
   const c={id:randomBytes(8).toString("hex"),name,number,kind,era,filter,anchor:Math.floor(Date.now()/1000)};
   if(!this.chosen(c,this.catalog()).length)throw Error("No matching indexed media. Change content or keyword.");
   this.channels.push(c);this.persist();return this.status();
  }
  if(action==="remove"){
   const id=String(value||"");this.channels=this.channels.filter(c=>c.id!==id);this.persist();return this.status();
  }
  if(action==="refresh"){this.durations={};this.persist();return this.status();}
  throw Error("Unknown virtual TV action");
 }
 async serve(req,res){
  const pathname=(()=>{try{return new URL(req.url,"http://127.0.0.1").pathname;}catch(_){return "";}})();
  if(!["GET","HEAD"].includes(req.method))return res.writeHead(405).end();
  if(pathname==="/channels.m3u"||pathname==="/guide.xml"){
   const status=await this.status().catch(()=>null);if(!status)return res.writeHead(503).end();
   let body="",mime="";
   if(pathname==="/channels.m3u"){
    mime="audio/x-mpegurl";body="#EXTM3U\n"+status.rows.map(r=>"#EXTINF:-1 tvg-id=\""+r.guideId+"\" tvg-chno=\""+r.number+"\" group-title=\"My TV\","+r.name.replace(/[\r\n,]/g," ")+"\n"+r.url+"\n").join("");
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
  if(!channel)return res.writeHead(404).end();
  if(req.method==="HEAD"){res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store"});return res.end();}
  if(this.clients.size>=CLIENT_LIMIT)return res.writeHead(503).end("My TV tuner busy");
  const ffmpeg=this.executable("ffmpeg");if(!ffmpeg)return res.writeHead(503).end("Bundled FFmpeg unavailable");
  const initial=this.schedule(this.catalog(),Math.floor(Date.now()/1000));
  if(!initial.pools.get(channel.id)?.length)return res.writeHead(503).end("Channel has no media");
  const client={res,child:null,stopped:false};this.clients.add(client);
  // Do not commit 200 until FFmpeg actually emits video. Broken source files
  // or missing codec libraries must produce 503, not a blank playable channel.
  let startedOutput=false,failed=false,previousStart=null,retryTimer=null;
  const fail=reason=>{if(failed||res.destroyed)return;failed=true;
   if(!res.headersSent)res.writeHead(503,{"Content-Type":"text/plain","Cache-Control":"no-store"});
   if(!res.writableEnded)res.end("My TV channel unavailable: "+reason);};
  const stop=()=>{client.stopped=true;clearTimeout(retryTimer);this.clients.delete(client);if(client.child&&!client.child.killed)client.child.kill("SIGTERM");};
  res.once("close",stop);
  const playNext=()=>{
   if(client.stopped||res.destroyed)return;
   const now=Date.now()/1000,{pools,plans}=this.schedule(this.catalog(),Math.floor(now));
   const point=scheduledPoint(plans[channel.id],pools.get(channel.id)||[],now);
   if(!point)return res.end();
   if(point.start===previousStart){
    // Avoid starting the next programme before its advertised airtime.
    // Estimated durations can leave a gap; reconnect rather than show a
    // different title from the guide when that gap is substantial.
    const delay=Math.max(10,Math.ceil((point.end-now)*1000));
    if(delay>5000)return res.end();
    retryTimer=setTimeout(playNext,delay);return;
   }
   previousStart=point.start;let produced=false;
   // FFmpeg reads only explicitly selected indexed files, not arbitrary URLs.
   const started=Date.now(),args=["-nostdin","-hide_banner","-loglevel","error","-ss",String(point.offset),"-re","-i",point.path,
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
    produced=true;clearTimeout(startup);
     if(!startedOutput){startedOutput=true;
     res.writeHead(200,{"Content-Type":"video/mp2t","Cache-Control":"no-store","Access-Control-Allow-Origin":"null"});
    }
    if(!res.write(buf)){child.stdout.pause();res.once("drain",()=>child.stdout.resume());}
   });
   child.once("error",()=>{clearTimeout(startup);if(!client.stopped)fail("encoder process unavailable");});
   child.once("close",code=>{
    clearTimeout(startup);
    if(client.stopped||res.destroyed||failed)return;
    if(!produced||code!==0){
      fail(/No such file|not found/i.test(stderr)?"media drive or file missing":safeText(stderr||"encoder produced no video",220));return;
     }
     setImmediate(playNext);
   });
  };
  playNext();
 }
 close(){
  this.closed=true;this.probeQueue.length=0;
  for(const client of this.clients){client.stopped=true;client.child?.kill("SIGTERM");client.res.destroy();}
  this.clients.clear();this.server?.close();this.server=null;
 }
}
module.exports={VirtualTV,findItem,guide,programmeKey,planSchedules,scheduledPoint,scheduledGuide};
