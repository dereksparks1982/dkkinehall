"use strict";
/* DK Kinehall standalone-only codec bridge.
 * A bundled FFmpeg/FFprobe pair decodes source video/audio on demand and
 * streams H.264/AAC fragmented MP4 into the ORIGINAL Chromium video element.
 * No file bytes go to the Internet; stream port is loopback-only and tokenized.
 * Requires the packaged executables and their native linked libraries.
 *
 * This module is deliberately independent from the web player and its icons.
 */
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const http=require("node:http");
const crypto=require("node:crypto");
const nativeSpawn=require("node:child_process").spawn;
const workerMode=require.main===module&&process.argv[2]==="--dk-kinehall-broadcast-worker";
const workerChildren=new Set();
function spawn(...args){
 const child=nativeSpawn(...args);
 if(workerMode){workerChildren.add(child);child.once("close",()=>workerChildren.delete(child));}
 return child;
}
const {app,ipcMain,dialog,BrowserWindow}=workerMode?{app:{
 getAppPath:()=>path.dirname(__dirname),
 getPath:name=>{if(name!=="userData")throw Error("Unavailable worker path");return process.argv[3];}
}}:require("electron");
const {capabilityFromEncoders,chooseOutput}=require("./codec-policy.cjs");
const {resolveSource}=require("./codec-source.cjs");
const {inspect:inspectDigitalRoute}=require("./digital-audio-route.cjs");
const {read:readAdjacentSubtitle}=require("./subtitle-sidecar.cjs");
const {sequencePlan,sequenceInput}=require("./sequence-source.cjs");
const {validate:validateBluraySelection,inputArgs:blurayInputArgs,segmentTimeline:bluraySegmentTimeline}=require("./bluray-navigation.cjs");
const checkVideo=(id,filePath)=>require("./library-host.cjs").checkPlayableSource(id,filePath);

const BIND_ADDRESS="127.0.0.1";
const MAX_PROBE_OUTPUT=512*1024;
let installed=false,windowRef=null,playerContents=null,server=null,session=null,availability=null;
const probeCache=new Map();
const MAX_CACHED_PROBES=64;
let frameCache=null,frameProbeBusy=false;
let deinterlaceCapability=null,smoothingCapability=null,dvdCapability=null,dvdPicking=false,networkCapability=null,rtmpsTLSCapability=null;
async function networkFeatures(){
 if(!networkCapability)networkCapability=Promise.all(["ffmpeg","ffprobe"].map(async name=>{
   const [d,p]=await Promise.all([processOutput(binary(name),["-hide_banner","-demuxers"],8000),processOutput(binary(name),["-hide_banner","-protocols"],8000)]);
   const has=n=>d.split("\n").some(line=>{const m=/^\s*D\s+([^\s]+)/.exec(line);return m&&m[1].split(",").includes(n);});
   const proto=n=>p.split("\n").some(line=>line.trim()===n);
   return {hls:has("hls"),mpegts:has("mpegts"),http:proto("http")&&proto("tcp"),crypto:proto("crypto"),srt:proto("srt"),rist:proto("rist"),ftp:proto("ftp")&&proto("tcp"),sftp:proto("sftp"),smb:proto("smb"),mmst:proto("mmst")&&has("asf"),mmsh:proto("mmsh")&&has("asf"),dash:has("dash"),https:proto("https")&&proto("tls"),rtmps:proto("rtmps")&&proto("tls")&&has("flv")};
 })).then(rows=>Object.fromEntries(["hls","mpegts","http","crypto","srt","rist","ftp","sftp","smb","mmst","mmsh","dash","https","rtmps"].map(k=>[k,rows.every(r=>r[k])]))).catch(()=>null);
 return networkCapability;
}
const dvdGrants=new Map();
const isDVD=source=>Boolean(source&&typeof source==="object"&&source.kind==="dvd");
function discInput(source){return source.bluray?"bluray:"+source.path:source.path;}
let blurayCapability=null;
async function blurayAvailable(){
 if(!blurayCapability)blurayCapability=(async()=>{
  if(!(await status()).ready)return false;
  const protocols=await Promise.all(["ffmpeg","ffprobe"].map(name=>processOutput(binary(name),["-hide_banner","-protocols"],8000)));
  return protocols.every(list=>list.split("\n").some(line=>line.trim()==="bluray"));
 })().catch(()=>false);
 return blurayCapability;
}
function blurayPlaylists(root){
 const folder=path.join(root,"BDMV","PLAYLIST");
 if(!fs.statSync(folder).isDirectory()||!fs.statSync(path.join(root,"BDMV","STREAM")).isDirectory())throw Error("Invalid Blu-ray folder");
 return fs.readdirSync(folder,{withFileTypes:true}).filter(entry=>entry.isFile()&&/^\d{5}\.mpls$/i.test(entry.name)).map(entry=>Number(entry.name.slice(0,5))).sort((a,b)=>a-b);
}
// MPLS directory reader: playlist intervals and chapter entry marks in 45 kHz ticks.
function parseBlurayPlaylist(b,playlist){
 if(b.length<40||b.toString("ascii",0,4)!=="MPLS"||!/^\d{4}$/.test(b.toString("ascii",4,8)))return null;
 const pl=b.readUInt32BE(8),mark=b.readUInt32BE(12);
 if(pl<40||pl+10>b.length)return null;
 const end=pl+4+b.readUInt32BE(pl),count=b.readUInt16BE(pl+6);
 if(end>b.length||end<pl+10||!count||count>4096)return null;
 let p=pl+10,total=0,angles=1;const items=[];
 for(let i=0;i<count;i++){
  if(p+2>end)return null;const n=b.readUInt16BE(p);p+=2;
  if(n<32||p+n>end)return null;
  const clip=b.toString("ascii",p,p+5),codec=b.toString("ascii",p+5,p+9),start=b.readUInt32BE(p+12),stop=b.readUInt32BE(p+16);
  if(!/^\d{5}$/.test(clip)||codec!=="M2TS"||stop<start)return null;
  if(b[p+10]&16){if(n<34)return null;const a=b[p+32];if(a<1||a>9||34+(a-1)*10>n)return null;angles=Math.max(angles,a);}
  items.push({clip,start,stop,offset:total});total+=stop-start;p+=n;
 }
 if(!total||total>45000*86400*7)return null;
 const chapters=[];
 if(mark>=40&&mark+6<=b.length){
  const last=mark+4+b.readUInt32BE(mark),n=b.readUInt16BE(mark+4);
  if(last<=b.length&&last>=mark+6+14*n&&n<=4096)for(let i=0;i<n;i++){
   const pos=mark+6+14*i;if(b[pos+1]!==1)continue;const item=items[b.readUInt16BE(pos+2)],stamp=b.readUInt32BE(pos+4);
   if(!item||stamp<item.start||stamp>=item.stop)continue;const offset=item.offset+stamp-item.start;
   if(offset<total)chapters.push(offset/45000);
  }
 }
 return {playlist,duration:total/45000,clips:count,angles,chapters:[...new Set(chapters)].sort((a,b)=>a-b)};
}
const blurayDirectoryPython="import ctypes as C, ctypes.util, json, os, sys\nfrom pathlib import Path\nclass Chapter(C.Structure):\n    _fields_=[(\"idx\",C.c_uint32),(\"start\",C.c_uint64),(\"duration\",C.c_uint64),(\"offset\",C.c_uint64),(\"clip_ref\",C.c_uint)]\nclass Title(C.Structure):\n    _fields_=[(\"idx\",C.c_uint32),(\"playlist\",C.c_uint32),(\"duration\",C.c_uint64),(\"clips\",C.c_uint32),(\"angles\",C.c_uint8),(\"chapters\",C.c_uint32),(\"marks\",C.c_uint32),(\"clip_info\",C.c_void_p),(\"chapter_info\",C.POINTER(Chapter))]\ndef main():\n    root=Path(sys.argv[2])\n    names=[str(p) for p in sorted(root.glob(\"libbluray.so*\")) if p.is_file()]+[ctypes.util.find_library(\"bluray\")]\n    lib=None\n    for name in names:\n        if not name:continue\n        try:\n            lib=C.CDLL(name)\n            if all(hasattr(lib,k) for k in (\"bd_open\",\"bd_close\",\"bd_get_titles\",\"bd_get_title_info\",\"bd_free_title_info\",\"bd_get_playlist_info\")):break\n            lib=None\n        except OSError:pass\n    if lib is None:return []\n    def bind(n,r,*a):\n        f=getattr(lib,n);f.restype=r;f.argtypes=a;return f\n    P=C.c_void_p;U=C.c_uint32;T=C.POINTER(Title)\n    open_disc=bind(\"bd_open\",P,C.c_char_p,C.c_char_p)\n    close=bind(\"bd_close\",None,P)\n    count=bind(\"bd_get_titles\",U,P,C.c_uint8,U)\n    info=bind(\"bd_get_title_info\",T,P,U,C.c_uint)\n    playlist_info=bind(\"bd_get_playlist_info\",T,P,U,C.c_uint)\n    free=bind(\"bd_free_title_info\",None,T)\n    disc=open_disc(os.fsencode(sys.argv[1]),None)\n    if not disc:return []\n    out=[]\n    chosen=int(sys.argv[3])\n    chapter_budget=[16000]\n    def add(p):\n        if not p:return\n        try:\n            t=p.contents\n            if 0<=t.playlist<=99999 and 0<t.duration<=90000*86400*7 and 0<t.clips<=4096 and 1<=t.angles<=9 and t.chapters<=4096:\n                # Limit the directory payload; retain count if times are not reliable.\n                times=[]\n                if t.chapter_info and t.chapters<=999 and (chosen>=0 or chapter_budget[0]>=t.chapters):\n                    prev=-1\n                    for i in range(t.chapters):\n                        c=t.chapter_info[i]\n                        if c.idx!=i or c.clip_ref>=t.clips or c.start<=prev or c.start>=t.duration:\n                            times=[]\n                            break\n                        times.append(c.start/90000)\n                        prev=c.start\n                    if len(times)!=t.chapters or (times and times[0]!=0):\n                        times=[]\n                    chapter_budget[0]-=len(times)\n                out.append({\"playlist\":t.playlist,\"duration\":t.duration/90000,\"clips\":t.clips,\"angles\":t.angles,\"chapterCount\":t.chapters,\"chapters\":times})\n        finally:free(p)\n    try:\n        if chosen>=0:add(playlist_info(disc,chosen,0))\n        else:\n            for i in range(min(count(disc,0,0),2000)):add(info(disc,i,0))\n        return out\n    finally:close(disc)\ntry:print(json.dumps(main(),separators=(\",\",\":\")))\nexcept Exception:print(\"[]\")\n";
function normalizeNativeBluray(rows){
 const unique=new Map();if(!Array.isArray(rows))return [];
 for(const r of rows.slice(0,2000)){
  if(!r||!Number.isInteger(r.playlist)||r.playlist<0||r.playlist>99999||!Number.isFinite(r.duration)||r.duration<=0||r.duration>604800||!Number.isInteger(r.clips)||r.clips<1||r.clips>4096||!Number.isInteger(r.angles)||r.angles<1||r.angles>9||!Number.isInteger(r.chapterCount)||r.chapterCount<0||r.chapterCount>4096)continue;
  const times=Array.isArray(r.chapters)&&r.chapters.length===r.chapterCount&&r.chapters.length<=999&&r.chapters.every((v,i)=>Number.isFinite(v)&&v>=0&&v<r.duration&&(i===0?v===0:v>r.chapters[i-1]))?r.chapters.slice():[];
  unique.set(r.playlist,{playlist:r.playlist,duration:r.duration,clips:r.clips,angles:r.angles,chapterCount:r.chapterCount,chapters:times});
 }
 return [...unique.values()].sort((a,b)=>b.duration-a.duration||a.playlist-b.playlist);
}
async function nativeBlurayDirectory(source,playlist=-1){
 if(!source?.bluray||process.platform!=="linux")return [];
 try{
  verifyDVD(source);
  const rows=JSON.parse(await processOutput("/usr/bin/python3",["-I","-c",blurayDirectoryPython,source.path,path.join(app.getAppPath(),"lib"),String(playlist)],30000,1024*1024));
  verifyDVD(source);return normalizeNativeBluray(rows);
 }catch(_){return [];}
}

async function readSelectedMPLS(source){
 if(!source?.bluray||source.playlist<0)return null;
 const native=(await nativeBlurayDirectory(source,source.playlist)).find(row=>row.playlist===source.playlist)||null;
 if(native||source.iso||source.drive)return native;
 let handle;
 try{
  const dir=path.join(source.path,"BDMV","PLAYLIST"),stem=String(source.playlist).padStart(5,"0"),entry=(await fs.promises.readdir(dir,{withFileTypes:true})).find(e=>e.isFile()&&e.name.toLowerCase()===stem+".mpls");
  if(!entry)return null;handle=await fs.promises.open(path.join(dir,entry.name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const st=await handle.stat();if(!st.isFile()||st.size<40||st.size>1024*1024)return null;
  const data=Buffer.alloc(st.size),{bytesRead}=await handle.read(data,0,data.length,0);if(bytesRead!==data.length)return null;
  return parseBlurayPlaylist(data,source.playlist);
 }catch(_){return null;}finally{if(handle)await handle.close().catch(()=>{});}
}
async function blurayDirectory(id){
 const source=await resolvePlaybackSource({kind:"dvd",id});
 if(!source.bluray)return [];
 if(source.iso||source.drive)return nativeBlurayDirectory(source);
 verifyDVD(source);
 const dir=path.join(source.path,"BDMV","PLAYLIST"),names=(await fs.promises.readdir(dir,{withFileTypes:true})).filter(e=>e.isFile()&&/^\d{5}\.mpls$/i.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,2000);
 const result=[];let bytes=0;
 for(const entry of names){
  let fd;
  try{
   fd=await fs.promises.open(path.join(dir,entry.name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
   const st=await fd.stat();if(!st.isFile()||st.size<40||st.size>1024*1024||bytes+st.size>32*1024*1024)continue;
   bytes+=st.size;const b=Buffer.alloc(st.size),{bytesRead}=await fd.read(b,0,b.length,0);if(bytesRead!==b.length)continue;const info=parseBlurayPlaylist(b,Number(entry.name.slice(0,5)));if(info)result.push(info);
  }catch(_){}finally{if(fd)await fd.close().catch(()=>{});}
 }
 verifyDVD(source);
 return result.sort((a,b)=>b.duration-a.duration||a.playlist-b.playlist);
}
let audioCDCapability=null;
async function audioCDAvailable(){
 if(!audioCDCapability)audioCDCapability=(async()=>{
  if(!(await status()).ready)return false;
  const lists=await Promise.all(["ffmpeg","ffprobe"].map(name=>processOutput(binary(name),["-hide_banner","-devices"],8000)));
  return lists.every(list=>/^\s*D\s+libcdio\s/m.test(list));
 })().catch(()=>false);
 return audioCDCapability;
}
function dvdArgs(source){
  if(source.legacyVideoCD)return ["-protocol_whitelist","file","-f","mpeg"];
  if(source.dvdMenu){const m=source.dvdMenu;return ["-f","dvdvideo","-menu","1","-menu_lu",String(m.lu),"-menu_vts",String(m.vts),"-pgc",String(m.pgc),"-pg",String(m.pg)];}
  if(source.audioCD)return ["-f","libcdio","-paranoia_mode","verify"];
  if(source.bluray)return blurayInputArgs(source);
  return ["-f","dvdvideo","-title",String(source.title),"-chapter_start",String(source.chapter),
    "-angle",String(source.angle),"-preindex",source.drive?"0":"1"];
}
async function dvdAvailable(){
  if(!dvdCapability)dvdCapability=(async()=>{
    if(!(await status()).ready)return false;
    const lists=await Promise.all(["ffmpeg","ffprobe"].map(name=>
      processOutput(binary(name),["-hide_banner","-demuxers"],8000)));
    return lists.every(list=>/^\s*D\s+dvdvideo\s/m.test(list));
  })().catch(()=>false);
  return dvdCapability;
}
function opticalDrives(){
  if(process.platform!=="linux")return [];
  try{return fs.readdirSync("/sys/class/block").filter(name=>/^sr\d+$/.test(name))
    .filter(name=>{try{return fs.readFileSync("/sys/class/block/"+name+"/device/type","utf8").trim()==="5"&&fs.statSync("/dev/"+name).isBlockDevice();}catch(_){return false;}})
    .slice(0,8).map(name=>"/dev/"+name);}
  catch(_){return [];}
}
function mountedDVDs(drives){
  const decode=v=>v.replace(/\\([0-7]{3})/g,(_,n)=>String.fromCharCode(parseInt(n,8)));
  const found=new Map();
  try{
    for(const line of fs.readFileSync("/proc/self/mountinfo","utf8").split("\n")){
      const at=line.indexOf(" - ");if(at<0)continue;
      const lhs=line.slice(0,at).split(" "),rhs=line.slice(at+3).split(" ");
      if(!["udf","iso9660"].includes(rhs[0]))continue;
      let device;try{device=fs.realpathSync(decode(rhs[1]));}catch(_){continue;}
      if(!drives.includes(device))continue;
      try{
        const root=fs.realpathSync(decode(lhs[4])),folder=fs.realpathSync(path.join(root,"VIDEO_TS"));
        if(fs.statSync(path.join(folder,"VIDEO_TS.IFO")).isFile())found.set(device,folder);
      }catch(_){}
    }
  }catch(_){}
  return found;
}
function sameDiscNode(stat,identity){return !identity||(stat.dev===identity.dev&&stat.ino===identity.ino&&stat.size===identity.size&&stat.mtimeMs===identity.modified);}
function discNodeIdentity(stat){return {dev:stat.dev,ino:stat.ino,size:stat.size,modified:stat.mtimeMs};}
function dvdFolderIdentity(root){const file=path.join(root,"VIDEO_TS.IFO"),st=fs.lstatSync(file);if(!st.isFile())throw Error("DVD title information unavailable");return discNodeIdentity(st);}
function verifyDVD(source){
  const stat=fs.statSync(source.path);
  if(source.legacyVideoCD){
    const root=fs.statSync(source.discRoot);
    if(!root.isDirectory()||root.dev!==source.rootDevice||root.ino!==source.rootInode||!stat.isFile()||stat.dev!==source.device||stat.ino!==source.inode||stat.size!==source.size||stat.mtimeMs!==source.modified||fs.realpathSync(source.path)!==source.path)throw Error("Video CD track unavailable or changed");
    return stat;
  }
  if(source.bluray){
    if(source.drive){if(!stat.isBlockDevice()||!opticalDrives().includes(source.path)||stat.rdev!==source.rdev)throw Error("Blu-ray drive unavailable");return stat;}
    if(source.iso){
      if(!stat.isFile()||! /\.iso$/i.test(source.path)||stat.dev!==source.device||stat.ino!==source.inode||stat.size!==source.size||stat.mtimeMs!==source.modified)throw Error("Blu-ray image unavailable or changed");
      return stat;
    }
    if(!stat.isDirectory()||stat.dev!==source.device||stat.ino!==source.inode)throw Error("Blu-ray folder unavailable or changed");
    const playlists=blurayPlaylists(source.path);
    if(!playlists.length||source.playlist>=0&&!playlists.includes(source.playlist))throw Error("Blu-ray playlist unavailable");
    return stat;
  }
  if(source.mountedDevice&&mountedDVDs(opticalDrives()).get(source.mountedDevice)!==source.path)throw Error("Mounted DVD changed or was ejected");
  if(source.drive){
    if(!stat.isBlockDevice()||!opticalDrives().includes(source.path)||source.rdev!==undefined&&stat.rdev!==source.rdev)throw Error("DVD drive unavailable");
  }else if(source.folder){
    if(!stat.isDirectory()||source.device!==undefined&&(stat.dev!==source.device||stat.ino!==source.inode)||!sameDiscNode(fs.lstatSync(path.join(source.path,"VIDEO_TS.IFO")),source.ifoIdentity)||!fs.lstatSync(path.join(source.path,"VIDEO_TS.IFO")).isFile())throw Error("DVD folder unavailable or changed");
  }else if(!stat.isFile()||!(/\.iso$/i.test(source.path))||stat.size!==source.size||stat.mtimeMs!==source.modified||source.device!==undefined&&(stat.dev!==source.device||stat.ino!==source.inode))
    throw Error("DVD image unavailable or changed");
  return stat;
}
const isNetwork=source=>source?.kind==="network";
// Restrict remote inputs to ordinary media containers, excluding playlists,
// concat, image sequences, and other external-resource demuxers.
function rtspInputArgs(options){
 const secure=options?.secure===true,mode=secure?"tcp":options?.mode==="udp"?"udp":options?.mode==="tcp"?"tcp":"tcp+udp";
 return ["-protocol_whitelist",secure?"tcp,tls":mode==="tcp"?"tcp":"tcp,udp,rtp",
 "-format_whitelist","rtsp","-rtsp_transport",mode,"-rtsp_flags",mode==="tcp"?"prefer_tcp":mode==="udp"?"filter_src":"prefer_tcp+filter_src",
 ...(secure?["-tls_verify","1","-verifyhost",options.host]:[]),
 "-timeout","12000000","-probesize","4194304","-analyzeduration","3000000","-f","rtsp"];
}
const rtmpInputArgs=["-protocol_whitelist","rtmp,tcp","-format_whitelist","flv","-rw_timeout","12000000","-probesize","4194304","-analyzeduration","3000000","-rtmp_live","any","-f","flv"];
// Native RTMP forwards protocol options into its TLS child. GnuTLS
// validates the peer hostname; do not assume the same for all FFmpeg TLS
// backends or external librtmp builds. No plaintext fallback.
const rtmpsInputArgs=rtmpInputArgs.map((arg,i)=>i===1?"rtmps,tls,tcp":arg).concat(["-tls_verify","1"]);
async function requireRTMPSTLS(){
 const caps=await networkFeatures();
 if(!caps?.rtmps)throw Error("Bundled decoder lacks RTMPS support");
 if(!rtmpsTLSCapability)rtmpsTLSCapability=Promise.all(["ffmpeg","ffprobe"].map(async name=>{
   const config=await processOutput(binary(name),["-hide_banner","-buildconf"],8000);
   const flags=()=>config.split(/\s+/);
   return flags().includes("--enable-gnutls")&&!flags().includes("--enable-librtmp")&&!flags().includes("--enable-openssl")&&!flags().includes("--enable-mbedtls")&&!flags().includes("--enable-libtls");
 })).then(rows=>rows.every(Boolean)).catch(()=>false);
 if(!await rtmpsTLSCapability)throw Error("Bundled RTMPS TLS backend requires verification");
}
// Restrict nested demuxers to ordinary media files; don't interpret remote
// playlists as access grants to additional hosts or local files.
const transferFormats="mov,matroska,webm,avi,mpeg,mpegts,asf,flv,ogg,mp3,flac,wav,aac,ac3,eac3,ape,rm,ivf,mpc,mpc8,dsf,dff,aiff,wv,tta,au,amr,opus,m4v,h264,hevc";
function transferInputArgs(transport){
 return ["-protocol_whitelist",transport==="smb"?"smb":transport==="sftp"?"sftp":"ftp,tcp","-format_whitelist",transferFormats,"-rw_timeout","12000000","-probesize","4194304","-analyzeduration","3000000",...(transport==="sftp"?["-verify","1"]:transport==="smb"?["-timeout","12000"]:[])];
}
let sftpVerification=null;
async function requireTransfer(transport){
 const caps=await networkFeatures();
 if(!caps?.[transport])throw Error(transport==="smb"?"Bundled decoder lacks SMB support":transport==="sftp"?"Bundled decoder lacks SFTP support":"Bundled decoder lacks FTP support");
 if(transport!=="sftp")return;
 if(!sftpVerification)sftpVerification=Promise.all(["ffmpeg","ffprobe"].map(async name=>{
  const help=await processOutput(binary(name),["-hide_banner","-h","protocol=sftp"],8000);
  return /^\s+-verify\s+.*(?:known_hosts|host key)/im.test(help);
 })).then(rows=>rows.every(Boolean)).catch(()=>false);
 if(!await sftpVerification)throw Error("Bundled SFTP decoder cannot verify server identity");
}
const mmsInputArgs=["-protocol_whitelist","mmst,mmsh,http,tcp","-format_whitelist","asf","-rw_timeout","12000000","-probesize","4194304","-analyzeduration","3000000","-f","asf"];
const dashInputArgs=["-protocol_whitelist","http,https,tcp,tls","-format_whitelist","dash,mov,matroska,webm,mpegts","-tls_verify","1","-rw_timeout","12000000","-probesize","4194304","-analyzeduration","3000000","-f","dash"];
const networkInputArgs=["-protocol_whitelist","http,tcp,crypto","-format_whitelist","hls,mov,matroska,webm,avi,mpeg,mpegts,asf,flv,ogg,mp3,flac,wav,aac,ac3,eac3,ape,rm,ivf,webvtt","-rw_timeout","25000000","-http_proxy","","-probesize","4194304","-analyzeduration","3000000"];
async function resolvePlaybackSource(value){
  if(value?.kind==="network")return {kind:"network",token:value.token,url:await require("./library-host.cjs").resolveNetworkMedia(value.token)};
  if(value?.kind!=="dvd")return resolveSource(value,checkVideo);
  if(typeof value.id!=="string"||!/^dvd:[a-f0-9]{48}$/.test(value.id))throw Error("Invalid DVD selection");
  const source=dvdGrants.get(value.id);
  if(!source)throw Error("DVD selection expired");
  verifyDVD(source);
  return source;
}
// VIDEO_TS.IFO VMGI title-search table: sector pointer 0xC4,
// eight-byte table header, twelve-byte entries. Read only bounded metadata.
function dvdFolderTitles(source){
  if(!source.folder||source.bluray)return [];
  let fd;
  try{
    verifyDVD(source);
    fd=fs.openSync(path.join(source.path,"VIDEO_TS.IFO"),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
    const stat=fs.fstatSync(fd);
    if(!stat.isFile()||stat.size<2048||stat.size>16*1024*1024)return [];
    const header=Buffer.alloc(2048);
    if(fs.readSync(fd,header,0,header.length,0)!==header.length||header.toString("ascii",0,12)!=="DVDVIDEO-VMG")return [];
    const offset=header.readUInt32BE(0xc4)*2048;
    if(offset<2048||offset+8>stat.size)return [];
    const table=Buffer.alloc(8);
    if(fs.readSync(fd,table,0,8,offset)!==8)return [];
    const count=table.readUInt16BE(0),length=table.readUInt32BE(4)+1;
    if(count<1||count>99||length<8+count*12||offset+length>stat.size)return [];
    const entries=Buffer.alloc(count*12);
    if(fs.readSync(fd,entries,0,entries.length,offset+8)!==entries.length)return [];
    return Array.from({length:count},(_,i)=>{
      const p=i*12,angles=entries[p+1],chapters=entries.readUInt16BE(p+2);
      return {title:i+1,chapters:chapters>=1&&chapters<=999?chapters:null,angles:angles>=1&&angles<=9?angles:null};
    });
  }catch(_){return [];}
  finally{if(fd!==undefined)fs.closeSync(fd);}
}
// Use the existing libdvdread runtime for IFO metadata on an explicitly
// selected image or drive. No mount, new dependency, or VM execution.
const dvdIFOPython="import ctypes as C, ctypes.util, json, os, sys, base64\nfrom pathlib import Path\ndef main():\n    root=Path(sys.argv[2])\n    names=[str(p) for p in sorted(root.glob(\"libdvdread.so*\")) if p.is_file()]\n    names += [ctypes.util.find_library(\"dvdread\")]\n    lib=None\n    for name in names:\n        if not name: continue\n        try:\n            lib=C.CDLL(name)\n            if all(hasattr(lib,k) for k in (\"DVDOpen\",\"DVDClose\",\"DVDOpenFile\",\"DVDCloseFile\",\"DVDFileSize\",\"DVDFileSeek\",\"DVDReadBytes\")): break\n            lib=None\n        except OSError: pass\n    if lib is None:return {}\n    def bind(name,restype,*args):\n        f=getattr(lib,name);f.restype=restype;f.argtypes=args;return f\n    P=C.c_void_p\n    open_disc=bind(\"DVDOpen\",P,C.c_char_p)\n    close_disc=bind(\"DVDClose\",None,P)\n    open_file=bind(\"DVDOpenFile\",P,P,C.c_int,C.c_int)\n    close_file=bind(\"DVDCloseFile\",None,P)\n    size=bind(\"DVDFileSize\",C.c_ssize_t,P)\n    seek=bind(\"DVDFileSeek\",C.c_int32,P,C.c_int32)\n    read=bind(\"DVDReadBytes\",C.c_ssize_t,P,P,C.c_size_t)\n    disc=open_disc(os.fsencode(sys.argv[1]))\n    if not disc:return {}\n    total=0\n    out={\"titles\":\"\",\"menus\":[]}\n    def table(file,header,ptr,limit):\n        nonlocal total\n        offset=int.from_bytes(header[ptr:ptr+4],\"big\")*2048\n        length=size(file)*2048\n        if offset<2048 or offset+8>length or offset>16*1024*1024:return b\"\"\n        if seek(file,offset)!=offset:return b\"\"\n        buf=C.create_string_buffer(8)\n        if read(file,buf,8)!=8:return b\"\"\n        n=int.from_bytes(buf.raw[4:8],\"big\")+1\n        if n<8 or n>limit or offset+n>length or total+n>2*1024*1024:return b\"\"\n        if seek(file,offset)!=offset:return b\"\"\n        buf=C.create_string_buffer(n)\n        if read(file,buf,n)!=n:return b\"\"\n        total+=n\n        return buf.raw\n    def read_ifo(vts):\n        file=open_file(disc,vts,0)\n        if not file:return b\"\"\n        try:\n            if size(file)<1 or size(file)>8192:return b\"\"\n            h=C.create_string_buffer(2048)\n            if read(file,h,2048)!=2048:return b\"\"\n            header=h.raw\n            if header[:12]!=(b\"DVDVIDEO-VTS\" if vts else b\"DVDVIDEO-VMG\"):return b\"\"\n            titles=table(file,header,0xc4,2048) if vts==0 else b\"\"\n            menu=table(file,header,0xd0 if vts else 0xc8,1024*1024)\n            if menu:out[\"menus\"].append({\"vts\":vts,\"data\":base64.b64encode(menu).decode(\"ascii\")})\n            return titles\n        finally:close_file(file)\n    try:\n        titles=read_ifo(0)\n        if len(titles)>=8:\n            count=int.from_bytes(titles[:2],\"big\")\n            if 1<=count<=99 and len(titles)>=8+12*count:\n                out[\"titles\"]=base64.b64encode(titles).decode(\"ascii\")\n                if sys.argv[3]==\"menus\":\n                    for vts in sorted(set(titles[8+12*i+6] for i in range(count))):\n                        if 1<=vts<=99:read_ifo(vts)\n        return out\n    finally:close_disc(disc)\ntry:print(json.dumps(main(),separators=(\",\",\":\")))\nexcept Exception:print(\"{}\")\n";

function dvdTitleTable(table){
 if(table.length<8)return [];
 const count=table.readUInt16BE(0),length=table.readUInt32BE(4)+1;
 if(count<1||count>99||length>table.length||length<8+count*12)return [];
 return Array.from({length:count},(_,i)=>{
  const p=8+i*12,angles=table[p+1],chapters=table.readUInt16BE(p+2);
  return {title:i+1,chapters:chapters>=1&&chapters<=999?chapters:null,angles:angles>=1&&angles<=9?angles:null};
 });
}
async function dvdNativeDirectory(source,menus=false){
 if(source.folder||source.bluray||source.audioCD||source.legacyVideoCD||process.platform!=="linux")return {titles:[],menus:[]};
 try{
  verifyDVD(source);
  const raw=JSON.parse(await processOutput("/usr/bin/python3",["-I","-c",dvdIFOPython,source.path,path.join(app.getAppPath(),"lib"),menus?"menus":"titles"],menus?30000:12000,4*1024*1024));
  verifyDVD(source);
  const titles=typeof raw?.titles==="string"&&raw.titles.length<=4096?dvdTitleTable(Buffer.from(raw.titles,"base64")):[],rows=[];
  if(menus&&Array.isArray(raw?.menus))for(const item of raw.menus.slice(0,100)){
   if(!Number.isInteger(item?.vts)||item.vts<0||item.vts>99||typeof item.data!=="string"||item.data.length>1400000)continue;
   rows.push(...dvdMenuTable(Buffer.from(item.data,"base64"),item.vts));if(rows.length>=512)break;
  }
  return {titles,menus:rows.slice(0,512)};
 }catch(_){return {titles:[],menus:[]};}
}
async function dvdDiscTitles(source){return source.folder?dvdFolderTitles(source):(await dvdNativeDirectory(source)).titles;}

async function selectDVD(win,kind,title,chapter,angle,language){
  if(dvdPicking)throw Error("DVD selection already open");
  if(["bluray","blurayIso","blurayDrive"].includes(kind))return selectBluray(win,title,language,kind==="blurayIso",chapter,angle,kind==="blurayDrive");
  if(kind==="audioCD")return selectAudioCD(win,language);
  if(kind==="vcd"||kind==="svcd")return selectVideoCD(win,kind,language);
  if(!["drive","iso","folder"].includes(kind)||!Number.isInteger(title)||title<1||title>99||
     !Number.isInteger(chapter)||chapter<1||chapter>999||!Number.isInteger(angle)||angle<1||angle>9)
    throw Error("Invalid DVD title selection");
  if(!await dvdAvailable())return {unavailable:true};
  if(dvdPicking)throw Error("DVD selection already open");
  dvdPicking=true;
  const t=(en,ru)=>language==="ru"?ru:en;
  try{
    let target,mountedDevice=null;
    if(kind==="drive"){
      const drives=opticalDrives();
      if(!drives.length)return {noDrive:true};
      const mounted=mountedDVDs(drives);
      const chosen=await dialog.showMessageBox(win,{type:"question",message:t("Choose DVD drive","Выберите привод DVD"),
        buttons:[...drives.map(d=>mounted.has(d)?d+" · "+path.basename(path.dirname(mounted.get(d))):d),t("Cancel","Отмена")],cancelId:drives.length,defaultId:0,noLink:true});
      if(chosen.response>=drives.length)return null;
      target=drives[chosen.response];if(mounted.has(target)){mountedDevice=target;target=mounted.get(target);}
    }else{
      const pick=await dialog.showOpenDialog(win,{title:kind==="iso"?t("Open DVD image","Открыть образ DVD"):t("Open DVD folder","Открыть папку DVD"),
        properties:[kind==="iso"?"openFile":"openDirectory"],
        ...(kind==="iso"?{filters:[{name:t("DVD image","Образ DVD"),extensions:["iso"]}]}:{})});
      if(pick.canceled||!pick.filePaths[0])return null;
      target=fs.realpathSync(pick.filePaths[0]);
      if(kind==="folder"&&!fs.existsSync(path.join(target,"VIDEO_TS.IFO")))target=fs.realpathSync(path.join(target,"VIDEO_TS"));
    }
    const stat=fs.statSync(target);
    const id="dvd:"+crypto.randomBytes(24).toString("hex");
    const source={kind:"dvd",id,path:target,title,chapter,angle,drive:kind==="drive"&&!mountedDevice,folder:kind==="folder"||Boolean(mountedDevice),mountedDevice,size:stat.size,modified:stat.mtimeMs,device:stat.dev,inode:stat.ino,rdev:stat.rdev};
    if(source.folder)source.ifoIdentity=dvdFolderIdentity(target);
    verifyDVD(source);
    const titles=await dvdDiscTitles(source),entry=titles.find(row=>row.title===title);
    if(titles.length&&(!entry||(entry.chapters&&chapter>entry.chapters)||(entry.angles&&angle>entry.angles)))throw Error("Selected title, chapter or angle is not on this disc");
    const info=await probe(source);
    if(!info.hasVideo)throw Error("DVD title has no video");
    verifyDVD(source);
    if(win.isDestroyed())return null;
    dvdGrants.set(id,source);
    if(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
    return {id,name:source.folder?path.basename(path.dirname(target)):path.basename(target),title,chapter,angle,titles};
  }finally{dvdPicking=false;}
}
// CD-Text and the real disc TOC come from libcdio, the same specialist
// library used by the audio CD decoder. No network lookup or new player.
const cdTextPython="import ctypes as C, ctypes.util, json, os, sys, hashlib\nfrom pathlib import Path\ndef main():\n    # Load the installed codec library first, or the host's compatible libcdio.\n    root=Path(sys.argv[2])\n    candidates=[str(p) for p in sorted(root.glob(\"libcdio.so*\")) if p.is_file()]\n    candidates += [ctypes.util.find_library(\"cdio\"), \"libcdio.so.19\", \"libcdio.so.20\"]\n    lib=None\n    for name in candidates:\n        if not name: continue\n        try:\n            lib=C.CDLL(name)\n            if hasattr(lib,\"cdtext_get_const\"): break\n            lib=None\n        except OSError: pass\n    if lib is None: return {}\n    def bind(name, result, *args):\n        f=getattr(lib,name); f.restype=result; f.argtypes=args; return f\n    P=C.c_void_p; T=C.c_uint8; S=C.c_char_p; I=C.c_int\n    cd=bind(\"cdio_open\",P,S,I)(os.fsencode(sys.argv[1]),0)\n    if not cd: return {}\n    try:\n        first=bind(\"cdio_get_first_track_num\",T,P)(cd)\n        last=bind(\"cdio_get_last_track_num\",T,P)(cd)\n        if not 1<=first<=last<=99:return {}\n        lsn=bind(\"cdio_get_track_lsn\",C.c_int32,P,T)\n        fmt=bind(\"cdio_get_track_format\",I,P,T)\n        rows=[{\"number\":n,\"lsn\":lsn(cd,n),\"audio\":fmt(cd,n)==0} for n in range(first,last+1)]\n        leadout=lsn(cd,0xaa)\n        if leadout<=rows[-1][\"lsn\"] or any(r[\"lsn\"]<0 for r in rows): return {}\n        toc=json.dumps([first,last,leadout,rows],sort_keys=True,separators=(\",\",\":\"))\n        result={\"tocId\":hashlib.sha256(toc.encode()).hexdigest(),\"leadout\":leadout,\"tracks\":rows,\"disc\":{}}\n        text=bind(\"cdio_get_cdtext\",P,P)(cd)\n        if text:\n            get=bind(\"cdtext_get_const\",S,P,I,T)\n            def fields(n):\n                out={}\n                for k,i in [(\"title\",0),(\"artist\",1),(\"songwriter\",2),(\"composer\",3),(\"arranger\",4),(\"message\",5),(\"genre\",7)]:\n                    value=get(text,i,n)\n                    if value:\n                        out[k]=\" \".join(value.decode(\"utf-8\",\"replace\").split())[:300]\n                return out\n            result[\"disc\"]=fields(0)\n            for r in rows:r.update(fields(r[\"number\"]))\n        return result\n    finally:bind(\"cdio_destroy\",None,P)(cd)\ntry: print(json.dumps(main(),ensure_ascii=True))\nexcept Exception: print(\"{}\")\n";
async function readCDText(source){
  if(!source?.audioCD||process.platform!=="linux")return {};
  try{
    verifyDVD(source);
    const result=JSON.parse(await processOutput("/usr/bin/python3",["-I","-c",cdTextPython,source.path,path.join(app.getAppPath(),"lib")],12000,128*1024));
    return result&&typeof result==="object"&&!Array.isArray(result)?result:{};
  }catch(_){return {};}
}
function mergeCDText(info,raw){
  const rows=Array.isArray(raw?.tracks)?raw.tracks.filter(t=>t.audio===true):[];
  const tracks=info.cdTracks||[];
  const disc={...info.discMetadata};
  for(const key of ["title","artist","genre","composer","songwriter","arranger"])if(raw?.disc?.[key])disc[key]=String(raw.disc[key]).slice(0,300);
  // Only align CD-Text with the decoder's track boundaries when the TOC
  // count matches and its relative frame offsets agree with the chapters.
  const aligned=rows.length===tracks.length&&rows.length>0&&rows.every((r,i)=>Number.isFinite(r.lsn)&&Math.abs((r.lsn-rows[0].lsn)/75-(tracks[i].start-tracks[0].start))<1.5);
  const merged=tracks.map((track,i)=>{
    const row=aligned?rows[i]:null;
    const out={...track,number:row?.number||track.number};
    for(const key of ["title","artist","genre","composer","songwriter","arranger"])if(row?.[key])out[key]=String(row[key]).slice(0,300);
    if(!out.artist&&disc.artist)out.artist=disc.artist;
    return out;
  });
  const chapters=(info.chapters||[]).map((chapter,i)=>({...chapter,text:merged[i]?.title||"Track "+(merged[i]?.number||i+1)}));
  return {...info,discMetadata:disc,cdTracks:merged,chapters,cdTocId:typeof raw?.tocId==="string"&&/^[a-f0-9]{64}$/.test(raw.tocId)?raw.tocId:null,cdTextPresent:Boolean(Object.values(raw?.disc||{}).some(Boolean)||aligned&&rows.some(r=>r.title||r.artist))};
}
// MusicBrainz Disc ID: all-audio, single-session TOCs only. Mixed-mode
// discs keep their existing local metadata rather than guessing a leadout.
function cdDiscHex(raw){
 const rows=raw?.tracks,leadout=raw?.leadout;
 if(!Array.isArray(rows)||!rows.length||rows.length>99||!Number.isInteger(leadout)||leadout<=0||leadout>1000000)return null;
 if(rows.some((r,i)=>r.audio!==true||r.number!==i+1||!Number.isInteger(r.lsn)||r.lsn<0||r.lsn>=leadout||i>0&&r.lsn<=rows[i-1].lsn))return null;
 const hex=(n,w)=>n.toString(16).toUpperCase().padStart(w,"0");
 return hex(1,2)+hex(rows.length,2)+hex(leadout+150,8)+Array.from({length:99},(_,i)=>hex(i<rows.length?rows[i].lsn+150:0,8)).join("");
}
function musicBrainzDiscId(raw){
 const input=cdDiscHex(raw);if(!input)return null;
 return crypto.createHash("sha1").update(input,"ascii").digest("base64").replace(/\+/g,".").replace(/\//g,"_").replace(/=/g,"-");
}
const cdClean=v=>typeof v==="string"?v.replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,300):"";
function cdArtistCredit(v){
 return Array.isArray(v)?cdClean(v.slice(0,20).map(a=>cdClean(a?.name||a?.artist?.name)+cdClean(a?.joinphrase)+(a?.joinphrase?.endsWith(" ")?" ":"")).join("")):"";
}
function cdReleaseChoices(data,id,raw){
 const result=[];
 for(const release of (Array.isArray(data?.releases)?data.releases:[]).slice(0,100)){
  if(!cdClean(release?.title))continue;
  for(const medium of (Array.isArray(release.media)?release.media:[]).slice(0,50)){
   if(!Array.isArray(medium?.discs)||!medium.discs.some(d=>d?.id===id)||!Array.isArray(medium.tracks)||medium.tracks.length!==raw.tracks.length)continue;
   if(medium.tracks.some((t,i)=>Number(t?.position)!==i+1||!cdClean(t.title||t.recording?.title)))continue;
   const tracks=medium.tracks.map((t,i)=>({number:i+1,title:cdClean(t.title||t.recording?.title),artist:cdArtistCredit(t["artist-credit"]||t.recording?.["artist-credit"])}));
   result.push({title:cdClean(release.title),artist:cdArtistCredit(release["artist-credit"]),date:cdClean(release.date),country:cdClean(release.country),tracks});
   if(result.length>=12)return result;
  }
 }
 return result;
}
function mergeOnlineCD(info,choice,raw){
 if(!choice||!info.cdTocId||info.cdTocId!==raw?.tocId||choice.tracks.length!==info.cdTracks.length)return info;
 const disc={...info.discMetadata};
 if(!disc.title)disc.title=choice.title;if(!disc.artist)disc.artist=choice.artist;
 const tracks=info.cdTracks.map((track,i)=>{
  const local=raw.tracks[i],online=choice.tracks[i];if(local?.number!==track.number||online.number!==track.number)return track;
  const title=cdClean(local.title)||cdClean(track.title)||online.title;
  return {...track,title,artist:cdClean(local.artist)||online.artist||track.artist||disc.artist};
 });
 return {...info,discMetadata:disc,cdTracks:tracks,chapters:(info.chapters||[]).map((c,i)=>({...c,text:tracks[i]?.title||c.text}))};
}
async function chooseOnlineCD(win,raw,info){
 const id=musicBrainzDiscId(raw);
 if(!id||!info.cdTocId||info.cdTracks.length!==raw.tracks.length||!raw.tracks.every((r,i)=>info.cdTracks[i]?.number===r.number&&Math.abs((r.lsn-raw.tracks[0].lsn)/75-(info.cdTracks[i].start-info.cdTracks[0].start))<1.5))return null;
 if(info.discMetadata?.title&&info.cdTracks.every(t=>t.title&&t.artist))return null;
 const ask=await dialog.showMessageBox(win,{type:"question",message:"Look up this audio CD?",detail:"Optionally send the disc's calculated identifier (not audio or file paths) to MusicBrainz for album and track names. Offline CD playback remains available.",buttons:["Look up album","Continue offline"],defaultId:1,cancelId:1,noLink:true});
 if(ask.response!==0||win.isDestroyed())return null;
 try{
  const response=await fetch("https://musicbrainz.org/ws/2/discid/"+id+"?inc=recordings+artist-credits+discids&fmt=json&cdstubs=no",{redirect:"error",signal:AbortSignal.timeout(10000),headers:{"User-Agent":"DKMediaWindow/1.183.0 (https://github.com/dereksparks1982/dkmediawindow)","Accept":"application/json"}});
  if(!response.ok||!response.body)return null;
  const reader=response.body.getReader(),parts=[];let bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2*1024*1024)throw Error("Metadata response too large");parts.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  const choices=cdReleaseChoices(JSON.parse(Buffer.concat(parts).toString("utf8")),id,raw);
  if(!choices.length||win.isDestroyed())return null;
  const pick=await dialog.showMessageBox(win,{type:"question",message:"Choose matching album",detail:"Confirm the correct release; the disc identifier can match more than one edition.",buttons:[...choices.map(c=>[c.title,c.artist,c.date,c.country].filter(Boolean).join(" · ").slice(0,180)),"Keep local metadata"],defaultId:choices.length,cancelId:choices.length,noLink:true});
  return choices[pick.response]||null;
 }catch(_){return null;}
}

function cdTrackStem(track){
 const title=String(track.title||"").replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().replace(/[. ]+$/g,"");
 const prefix=String(track.number).padStart(2,"0");
 return title?prefix+" - "+Array.from(title).slice(0,60).join(""):"Track "+prefix;
}
async function selectAudioCD(win,language){
 if(!await audioCDAvailable())return {unavailable:true};
 if(dvdPicking)throw Error("Disc selection already open");
 dvdPicking=true;
 const t=(en,ru)=>language==="ru"?ru:en;
 try{
  const drives=opticalDrives();if(!drives.length)return {noDrive:true};
  let target=drives[0];
  if(drives.length>1){
   const result=await dialog.showMessageBox(win,{type:"question",message:t("Choose audio CD drive","Выберите привод аудиодиска"),buttons:[...drives,t("Cancel","Отмена")],cancelId:drives.length,defaultId:0,noLink:true});
   if(result.response>=drives.length)return null;target=drives[result.response];
  }
  const source={kind:"dvd",audioCD:true,id:"dvd:"+crypto.randomBytes(24).toString("hex"),path:target,drive:true,title:1,chapter:1,angle:1,rdev:fs.statSync(target).rdev};
  verifyDVD(source);
  const raw=await readCDText(source);let info=mergeCDText(await probe(source),raw);
  if(!info.hasAudio||info.hasVideo||!info.chapters.length)throw Error("No audio CD tracks");
  const choice=await chooseOnlineCD(win,raw,info);
  if(choice){const current=await readCDText(source);if(current.tocId===raw.tocId){info=mergeOnlineCD(info,choice,raw);source.cdOnlineChoice=choice;}}
  source.cdTocId=info.cdTocId;source.cdMetadata=info.discMetadata;source.cdTracks=info.cdTracks;
  if(win.isDestroyed())return null;
  // Keep the disc selection session-scoped; each new open probes the drive again.
  dvdGrants.set(source.id,source);
  if(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
  return {id:source.id,name:info.discMetadata?.title||t("Audio CD","Аудиодиск")+" · "+path.basename(target),audioCD:true,title:1,chapter:1,angle:1,titles:[],chapters:info.chapters,cdTracks:info.cdTracks,discMetadata:info.discMetadata,cdTextPresent:info.cdTextPresent};
 }finally{dvdPicking=false;}
}
// Open mounted or extracted standard VCD/SVCD file layouts. No raw-sector
// reader or playback-control VM is implied by ordinary MPEG playback.
function videoCDTrackNames(kind,entries){
 const re=kind==="vcd"?/^AVSEQ\d{2,3}\.DAT$/i:/^AVSEQ\d{2,3}\.MPG$/i;
 return entries.filter(entry=>entry.isFile()&&re.test(entry.name)).map(entry=>entry.name).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).slice(0,48);
}
async function selectVideoCD(win,kind,language){
 if(dvdPicking)throw Error("Disc selection already open");
 if(!(await status()).ready)return {unavailable:true};
 if(dvdPicking)throw Error("Disc selection already open");
 dvdPicking=true;
 const t=(en,ru)=>language==="ru"?ru:en;
 try{
  const pick=await dialog.showOpenDialog(win,{title:kind==="vcd"?t("Open VCD folder","Открыть папку видеодиска"):t("Open SVCD folder","Открыть папку супервидеодиска"),properties:["openDirectory"]});
  if(pick.canceled||!pick.filePaths[0])return null;
  const root=fs.realpathSync(pick.filePaths[0]),folderName=kind==="vcd"?"MPEGAV":"MPEG2";
  let folder=root;
  if(path.basename(root).toUpperCase()!==folderName){
   const dir=fs.readdirSync(root,{withFileTypes:true}).find(entry=>entry.isDirectory()&&entry.name.toUpperCase()===folderName);
   if(!dir)throw Error("Standard Video CD folder not found");
   folder=fs.realpathSync(path.join(root,dir.name));
   if(path.dirname(folder)!==root)throw Error("Video CD folder changed");
  }
  const names=videoCDTrackNames(kind,fs.readdirSync(folder,{withFileTypes:true}));
  if(!names.length)throw Error("No Video CD tracks");
  const selection=await dialog.showMessageBox(win,{type:"question",message:t("Choose video tracks","Выберите видеодорожки"),buttons:[t("Play all tracks","Воспроизвести все дорожки"),...names,t("Cancel","Отмена")],cancelId:names.length+1,defaultId:0,noLink:true});
  if(selection.response>names.length)return null;
  const chosen=selection.response===0?names:[names[selection.response-1]],rootStat=fs.statSync(folder),sources=[];
  for(const name of chosen){
   const target=path.join(folder,name),stat=fs.lstatSync(target);
   if(!stat.isFile()||fs.realpathSync(target)!==target||stat.size<=0)throw Error("Invalid Video CD track");
   const id="dvd:"+crypto.randomBytes(24).toString("hex");
   sources.push({kind:"dvd",legacyVideoCD:kind,id,path:target,discRoot:folder,rootDevice:rootStat.dev,rootInode:rootStat.ino,device:stat.dev,inode:stat.ino,size:stat.size,modified:stat.mtimeMs,title:names.indexOf(name)+1,chapter:1,angle:1});
  }
  if(!(await probe(sources[0])).hasVideo)throw Error("Video CD track contains no video");
  if(win.isDestroyed())return null;
  const items=[];
  for(const source of sources){verifyDVD(source);dvdGrants.set(source.id,source);items.push({id:source.id,name:kind.toUpperCase()+" · "+t("Track ","Дорожка ")+source.title,legacyVideoCD:kind,title:source.title,chapter:1,angle:1,titles:[]});}
  while(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
  return {items};
 }finally{dvdPicking=false;}
}
function validBlurayPlaylist(playlist){try{validateBluraySelection(playlist);return true;}catch(_){return false;}}
async function selectBluray(win,playlist,language,iso=false,chapter=1,angle=1,drive=false){
 validateBluraySelection(playlist,chapter,angle);
 if(!await blurayAvailable())return {unavailable:true};
 if(dvdPicking)throw Error("Disc selection already open");
 dvdPicking=true;
 const t=(en,ru)=>language==="ru"?ru:en;
 try{
  let target;
  if(drive){
   const drives=opticalDrives();if(!drives.length)return {noDrive:true};
   const pick=await dialog.showMessageBox(win,{type:"question",message:"Choose Blu-ray drive",buttons:[...drives,"Cancel"],cancelId:drives.length,noLink:true});
   if(pick.response>=drives.length)return null;target=drives[pick.response];
  }else{
   const pick=await dialog.showOpenDialog(win,{title:iso?t("Open Blu-ray image","Открыть образ Блю-рей"):t("Open Blu-ray folder","Открыть папку Блю-рей"),properties:[iso?"openFile":"openDirectory"],...(iso?{filters:[{name:t("Blu-ray image","Образ Блю-рей"),extensions:["iso"]}]}:{})});
   if(pick.canceled||!pick.filePaths[0])return null;
   target=fs.realpathSync(pick.filePaths[0]);
   if(!iso&&path.basename(target).toUpperCase()==="BDMV")target=fs.realpathSync(path.dirname(target));
  }
  const stat=fs.statSync(target),id="dvd:"+crypto.randomBytes(24).toString("hex");
  const source={kind:"dvd",bluray:true,iso,drive,id,path:target,folder:!iso&&!drive,playlist,device:stat.dev,inode:stat.ino,rdev:stat.rdev,size:stat.size,modified:stat.mtimeMs,title:1,chapter,angle};
  verifyDVD(source);
  const authored=await readSelectedMPLS(source);
  validateBluraySelection(playlist,chapter,angle,authored);
  const info=await probe(source);
  if(!info.hasVideo)throw Error("Blu-ray playlist has no video");
  verifyDVD(source);
  if(win.isDestroyed())return null;
  dvdGrants.set(id,source);
  if(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
  return blurayResult(source,info);
 }finally{dvdPicking=false;}
}
function blurayResult(source,info){
 const playlists=source.iso||source.drive?[]:blurayPlaylists(source.path);
 return {id:source.id,name:path.basename(source.path)+(source.playlist>=0?" · "+String(source.playlist).padStart(5,"0"):""),bluray:true,blurayIso:source.iso===true,blurayDrive:source.drive===true,playlist:source.playlist,playlists:playlists.slice(0,2000),title:1,chapter:source.chapter,angle:source.angle,titles:[],chapters:info.chapters||[]};
}
async function changeBluray(win,id,playlist,chapter=1,angle=1){
 validateBluraySelection(playlist,chapter,angle);
 if(dvdPicking)throw Error("Disc selection already open");
 const previous=await resolvePlaybackSource({kind:"dvd",id});
 if(!previous.bluray)throw Error("Open a Blu-ray disc first");
 if(dvdPicking)throw Error("Disc selection already open");
 dvdPicking=true;
 try{
  const source={...previous,id:"dvd:"+crypto.randomBytes(24).toString("hex"),playlist,chapter,angle};
  verifyDVD(source);
  const authored=await readSelectedMPLS(source);
  validateBluraySelection(playlist,chapter,angle,authored);
  const info=await probe(source);if(!info.hasVideo)throw Error("Blu-ray playlist has no video");
  verifyDVD(source);if(win.isDestroyed())return null;
  dvdGrants.set(source.id,source);while(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
  return blurayResult(source,info);
 }finally{dvdPicking=false;}
}
// Change titles on the already-authorized disc without a second file picker.
async function changeDVD(win,id,title,chapter,angle){
  if(dvdPicking)throw Error("DVD selection already open");
  if(!Number.isInteger(title)||title<1||title>99||!Number.isInteger(chapter)||chapter<1||chapter>999||
     !Number.isInteger(angle)||angle<1||angle>9)throw Error("Invalid DVD title selection");
  const previous=await resolvePlaybackSource({kind:"dvd",id});
  if(previous.bluray||previous.audioCD||previous.legacyVideoCD)throw Error("Use the appropriate disc selection");
  if(dvdPicking)throw Error("DVD selection already open");
  dvdPicking=true;
  try{
    const source={...previous,dvdMenu:null,id:"dvd:"+crypto.randomBytes(24).toString("hex"),title,chapter,angle};
    verifyDVD(source);
    const titles=await dvdDiscTitles(source),entry=titles.find(row=>row.title===title);
    if(titles.length&&(!entry||(entry.chapters&&chapter>entry.chapters)||(entry.angles&&angle>entry.angles)))throw Error("Selected title, chapter or angle is not on this disc");
    const info=await probe(source);
    if(!info.hasVideo)throw Error("DVD title has no video");
    verifyDVD(source);
    if(!win||win.isDestroyed())return null;
    dvdGrants.set(source.id,source);
    if(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
    return {id:source.id,name:source.folder?path.basename(path.dirname(source.path)):path.basename(source.path),title,chapter,angle,titles};
  }finally{dvdPicking=false;}
}
// Read authored menu directories without interpreting disc VM commands.
function dvdMenuTable(table,vts){
 if(table.length<8)return [];
 const count=table.readUInt16BE(0),limit=table.readUInt32BE(4)+1;
 if(count<1||count>99||limit>table.length||limit<8+8*count)return [];
 const rows=[];
 for(let u=0;u<count;u++){
  const ptr=8+u*8,lang=table.toString("ascii",ptr,ptr+2),base=table.readUInt32BE(ptr+4);
  if(base<8+count*8||base+8>limit)continue;
  const n=table.readUInt16BE(base),end=base+table.readUInt32BE(base+4)+1;
  if(!n||n>2048||end>limit||end<base+8+8*n)continue;
  for(let j=0;j<n&&rows.length<512;j++){
   const entry=base+8+j*8,pgc=base+table.readUInt32BE(entry+4);
   if(pgc<base+8+8*n||pgc+236>end)continue;
   const programs=table[pgc+2],cells=table[pgc+3];if(!programs||!cells||programs>cells)continue;
   const type=table[entry]&128?table[entry]&15:0;
   rows.push({vts,lu:u+1,pgc:j+1,pg:1,programs,language:/^[a-z]{2}$/.test(lang)?lang:"",type:[2,3,4,5,6,7].includes(type)?type:0});
  }
 }
 return rows;
}
function dvdFolderMenus(source){
 if(!source.folder||source.bluray||source.audioCD||source.legacyVideoCD)return [];
 verifyDVD(source);const rows=[];
 for(const name of fs.readdirSync(source.path).filter(n=>/^VIDEO_TS\.IFO$|^VTS_[0-9]{2}_0\.IFO$/i.test(n)).sort().slice(0,100)){
  let fd;
  try{
   const vts=/^VTS_(\d{2})/i.test(name)?Number(name.slice(4,6)):0;
   fd=fs.openSync(path.join(source.path,name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
   const st=fs.fstatSync(fd);if(!st.isFile()||st.size<2048||st.size>16*1024*1024)continue;
   const h=Buffer.alloc(2048);if(fs.readSync(fd,h,0,h.length,0)!==h.length||h.toString("ascii",0,12)!==(vts?"DVDVIDEO-VTS":"DVDVIDEO-VMG"))continue;
   const off=h.readUInt32BE(vts?0xd0:0xc8)*2048;if(off<2048||off+8>st.size)continue;
   const head=Buffer.alloc(8);if(fs.readSync(fd,head,0,8,off)!==8)continue;
   const len=head.readUInt32BE(4)+1;if(len<8||len>1024*1024||off+len>st.size)continue;
   const body=Buffer.alloc(len);if(fs.readSync(fd,body,0,len,off)!==len)continue;
   rows.push(...dvdMenuTable(body,vts));if(rows.length>=512)break;
  }catch(_){}finally{if(fd!==undefined)try{fs.closeSync(fd);}catch(_){}}
 }
 return rows.slice(0,512);
}
async function dvdMenuList(id){
 const source=await resolvePlaybackSource({kind:"dvd",id});return source.folder?dvdFolderMenus(source):(await dvdNativeDirectory(source,true)).menus;
}
function validDVDMenu(m){return m&&[m.lu,m.vts,m.pgc,m.pg].every(Number.isInteger)&&m.lu>=1&&m.lu<=99&&m.vts>=0&&m.vts<=99&&m.pgc>=1&&m.pgc<=65535&&m.pg>=1&&m.pg<=255;}
async function previewDVDMenu(win,id,menu,language){
 if(!validDVDMenu(menu))throw Error("Invalid DVD menu coordinates");
 if(dvdPicking)throw Error("Disc selection already open");
 const previous=await resolvePlaybackSource({kind:"dvd",id});
 if(previous.bluray||previous.audioCD||previous.legacyVideoCD)throw Error("Open a DVD first");
 if(dvdPicking)throw Error("Disc selection already open");
 dvdPicking=true;
 try{
  const source={...previous,id:"dvd:"+crypto.randomBytes(24).toString("hex"),dvdMenu:{lu:menu.lu,vts:menu.vts,pgc:menu.pgc,pg:menu.pg}};
  verifyDVD(source);
  const directory=source.folder?{menus:dvdFolderMenus(source),titles:dvdFolderTitles(source)}:await dvdNativeDirectory(source,true);
  if(directory.menus.length&&!directory.menus.some(r=>r.lu===menu.lu&&r.vts===menu.vts&&r.pgc===menu.pgc&&menu.pg<=r.programs))throw Error("Menu program not found on this disc");
  const info=await probe(source);if(!info.hasVideo)throw Error("No DVD menu video");
  verifyDVD(source);if(win.isDestroyed())return null;
  dvdGrants.set(source.id,source);while(dvdGrants.size>64)dvdGrants.delete(dvdGrants.keys().next().value);
  return {id:source.id,name:language==="ru"?"Предпросмотр меню ДВД":"DVD menu preview",dvdMenu:true,menuCoordinates:{lu:menu.lu,vts:menu.vts,pgc:menu.pgc,pg:menu.pg},title:source.title,chapter:source.chapter,angle:source.angle,titles:directory.titles};
 }finally{dvdPicking=false;}
}

let dvdVM=null;
function closeDVDVM(){
 const s=dvdVM;dvdVM=null;if(!s)return;
 clearTimeout(s.idle);clearTimeout(s.timer);
 s.pending?.reject(Error("DVD menu session closed"));s.pending=null;
 try{s.child.kill("SIGKILL");}catch(_){}
}
function nativeDVDVM(source,owner){
 const child=spawn("/usr/bin/python3",["-I",path.join(app.getAppPath(),"docs","dvdnav-session.py"),source.path,path.join(app.getAppPath(),"lib"),binary("ffmpeg")],{stdio:["pipe","pipe","pipe"],env:codecEnvironment(),windowsHide:true});
 const s={source,owner,child,pending:null,buffer:"",idle:null,timer:null};dvdVM=s;
 const fail=()=>{if(dvdVM===s)closeDVDVM();};
 child.once("error",fail);child.once("exit",fail);child.stdin.on("error",fail);child.stderr.resume();
 child.stdout.setEncoding("utf8");child.stdout.on("data",chunk=>{
  if(dvdVM!==s)return;
  s.buffer+=chunk;if(s.buffer.length>800000){fail();return;}
  const end=s.buffer.indexOf("\n");if(end<0)return;
  const line=s.buffer.slice(0,end);s.buffer=s.buffer.slice(end+1);
  if(!s.pending||s.buffer.length){fail();return;}
  const pending=s.pending;s.pending=null;clearTimeout(s.timer);
  try{
   const msg=JSON.parse(line);
   if(msg.ok!==true)throw Error(String(msg.error||"DVD menu command failed").slice(0,240));
   verifyDVD(s.source);
   const r=msg.result;
   if(!r||!["menu","title","end"].includes(r.kind))throw Error("Invalid DVD menu result");
   if(r.kind==="menu"){
    const h=r.highlight;if(!h||!Number.isInteger(h.button)||h.button<1||h.button>36||![h.x,h.y,h.width,h.height].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||h.x+h.width>1.00001||h.y+h.height>1.00001||typeof r.image!=="string"||r.image.length>670000||!/^[A-Za-z0-9+/=]*$/.test(r.image))throw Error("Invalid DVD menu snapshot");
   }
   if(r.kind==="title"&&(!Number.isInteger(r.title)||r.title<1||r.title>99||!Number.isInteger(r.chapter)||r.chapter<1||r.chapter>999||r.angle!==undefined&&(!Number.isInteger(r.angle)||r.angle<1||r.angle>9)))throw Error("Invalid DVD title");
   pending.resolve(r);
  }catch(error){pending.reject(error);}
  s.idle=setTimeout(fail,120000);
 });
 return s;
}
const dvdVMMenuActions=new Set(["first-play","root","title-menu","subtitle-menu","audio-menu","angle-menu","chapter-menu"]);
async function dvdVMCommand(event,id,command){
 if(!onlyWindow(event))throw Error("Rejected DVD menu request");
 const action=command?.action;
 if(action==="close"){if(dvdVM?.owner===event.sender)closeDVDVM();return null;}
 if(!dvdVMMenuActions.has(action)&&!["up","down","left","right","activate","mouse","mouse-select","resume-menu"].includes(action))throw Error("Invalid DVD menu command");
 const source=await resolvePlaybackSource({kind:"dvd",id});
 if(source.bluray||source.audioCD||source.legacyVideoCD||process.platform!=="linux")throw Error("Select a Linux DVD source");
 if(dvdVM?.pending)throw Error("DVD menu is busy");
 if(!dvdVM||dvdVM.source!==source||dvdVM.owner!==event.sender){
  if(!dvdVMMenuActions.has(action))throw Error("DVD menu session expired; reopen the menu");
  closeDVDVM();nativeDVDVM(source,event.sender);
 }
 const s=dvdVM;verifyDVD(source);clearTimeout(s.idle);
 const request={action,title:source.title||1};
 if(action==="mouse"||action==="mouse-select"){
  if(![command.x,command.y].every(x=>Number.isFinite(x)&&x>=0&&x<1))throw Error("Invalid DVD menu pointer");
  request.x=command.x;request.y=command.y;
 }
 return new Promise((resolve,reject)=>{
  s.pending={resolve,reject};s.timer=setTimeout(()=>{if(dvdVM===s)closeDVDVM();},25000);
  s.child.stdin.write(JSON.stringify(request)+"\n",error=>{if(error&&dvdVM===s)closeDVDVM();});
 });
}

function frameRate(value){
  const [n,d=1]=String(value||"").split("/").map(Number);
  const fps=n/d;return Number.isFinite(fps)&&fps>0?fps:null;
}

function binary(name) {
  const base=app.getAppPath();
  return path.join(base,"bin",name);
}
function codecEnvironment() {
  const libs=path.join(app.getAppPath(),"lib");
  return {...process.env,
    LD_LIBRARY_PATH:libs+path.delimiter+(process.env.LD_LIBRARY_PATH||""),
    PATH:path.join(app.getAppPath(),"bin")+path.delimiter+(process.env.PATH||"")};
}
function executable(file) {
  try {fs.accessSync(file,fs.constants.X_OK);return true;}
  catch(_){return false;}
}
function processOutput(command,args,timeout=15000,maxOutput=MAX_PROBE_OUTPUT,environment=codecEnvironment()) {
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:["ignore","pipe","pipe"],windowsHide:true,
      env:environment});
    const stdoutChunks=[];
    let stdoutBytes=0,stderr="",settled=false;
    const settle=(err,result)=>{
      if(settled)return;
      settled=true;clearTimeout(timer);
      if(err)reject(err);else resolve(result);
    };
    const timer=setTimeout(()=>{
      child.kill("SIGKILL");settle(new Error("Native decoder timed out"));
    },timeout);
    child.on("error",error=>settle(error));
    child.stdout.on("data",buffer=>{
      stdoutBytes+=buffer.length;
      if(stdoutBytes>maxOutput) {
        child.kill("SIGKILL");settle(new Error("Codec output exceeds safety limit"));
      }else stdoutChunks.push(buffer);
    });
    child.stderr.on("data",buffer=>{
      if(stderr.length<4096)stderr+=buffer.toString("utf8").slice(0,4096);
    });
    child.on("close",code=>{
      if(code===0) {
        // Decode Unicode once, after receiving complete bytes. Splitting a
        // multibyte subtitle character over chunks must not corrupt text.
        settle(null,Buffer.concat(stdoutChunks,stdoutBytes).toString("utf8"));
      } else {
        let reason=(stderr.trim()||"Native codec process exited with an error")
          .slice(-500);
        for(const arg of args) {
          if(typeof arg==="string" && (path.isAbsolute(arg)||/^http:\/\/127\.0\.0\.1:/.test(arg)))
            reason=reason.split(arg).join("selected media");
        }
        settle(new Error(reason));
      }
    });
  });
}
// Native VA-API is optional. Discover only real, accessible Linux render
// nodes and a decoder capability listed by the bundled FFmpeg. A successful
// initialization is not inferred from the capability list.
let vaapiCapability=null;
const failedHardware=new Set();
async function vaapiDevice(){
 if(process.platform!=="linux")return null;
 if(!vaapiCapability)vaapiCapability=(async()=>{
  const supported=await processOutput(binary("ffmpeg"),["-hide_banner","-hwaccels"],5000);
  if(!supported.split(/\r?\n/).some(line=>line.trim()==="vaapi"))return null;
  for(const name of fs.readdirSync("/dev/dri").filter(n=>/^renderD\d+$/.test(n)).sort()){
   const device=path.join("/dev/dri",name);
   try{if(!fs.statSync(device).isCharacterDevice())continue;fs.accessSync(device,fs.constants.R_OK|fs.constants.W_OK);return device;}catch(_){}
  }
  return null;
 })().catch(()=>null);
 return vaapiCapability;
}
async function hardwarePlan(info,enabled,copyVideo,network,frameStep){
 if(!enabled||!network||copyVideo||frameStep||!info.hasVideo||!["h264","hevc","mpeg2video","vp8","vp9"].includes(info.videoCodec)||!["yuv420p","nv12"].includes(info.videoPixelFormat))return null;
 const device=await vaapiDevice(),key=device+":"+info.videoCodec;
 return device&&!failedHardware.has(key)?{device,key}:null;
}
// Read-only receiver capabilities. An ELD report describes an attached sink,
// not a promise that the OS has routed audio to that sink.
// Read-only display capabilities: CTA-861 static HDR data blocks, not proof of active HDR scanout.
function parseHDRDisplay(b){
 if(b.length<128||b.length%128||[0,255,255,255,255,255,255,0].some((v,i)=>b[i]!==v))return null;
 const valid=offset=>{let sum=0;for(let i=offset;i<offset+128;i++)sum+=b[i];return sum%256===0;};
 if(!valid(0))return null;
 const eotfs=new Set();let staticType1=false,bt2020=false,peakNits=null,averageNits=null,minimumNits=null;
 for(let i=1;i<=Math.min(b[126],b.length/128-1,16);i++){
  const off=i*128;if(!valid(off)||b[off]!==2)continue;
  const end=b[off+2];if(end<4||end>127)continue;
  for(let p=off+4;p<off+end;){
   const tag=b[p]>>5,len=b[p]&31;p++;if(p+len>off+end)break;
   if(tag===7&&len>=3&&b[p]===6){
    for(const [bit,name] of [[0,"SDR"],[1,"HDR"],[2,"PQ"],[3,"HLG"]])if(b[p+1]&(1<<bit))eotfs.add(name);
    staticType1 ||= !!(b[p+2]&1);
    const peak=len>=4&&b[p+3]?50*Math.pow(2,b[p+3]/32):null;
    if(peak!==null)peakNits=Math.round(peak);
    if(len>=5&&b[p+4])averageNits=Math.round(50*Math.pow(2,b[p+4]/32));
    if(peak!==null&&len>=6&&b[p+5])minimumNits=Number((peak*Math.pow(b[p+5]/255,2)/100).toFixed(4));
   }
   if(tag===7&&len>=2&&b[p]===5)bt2020 ||= !!(b[p+1]&224);
   p+=len;
  }
 }
 return {eotfs:[...eotfs],staticType1,bt2020,peakNits,averageNits,minimumNits};
}
async function displayHDRDiagnostics(){
 const displays=[];
 if(process.platform==="linux"){
  const root="/sys/class/drm";
  try{for(const name of (await fs.promises.readdir(root)).filter(n=>/^card\d+-(?:HDMI-A|DP|eDP|DVI-D|DVI-I|Virtual)-\d+(?:-\d+)*$/.test(n)).slice(0,32)){
   try{if((await fs.promises.readFile(path.join(root,name,"status"),"utf8")).trim()!=="connected")continue;
    const handle=await fs.promises.open(path.join(root,name,"edid"),"r");let caps;
    try{const bytes=Buffer.alloc(2176),{bytesRead}=await handle.read(bytes,0,bytes.length,0);caps=parseHDRDisplay(bytes.subarray(0,bytesRead));}finally{await handle.close();}
    displays.push({connector:name,capabilities:caps});
   }catch(_){}
  }}catch(_){}
 }
 return {platform:process.platform,sessionType:["wayland","x11"].includes(process.env.XDG_SESSION_TYPE)?process.env.XDG_SESSION_TYPE:"unknown",displays,toneMapping:await hdrFiltersAvailable(),nativeOutputVerified:false};
}
function sourceHDRMetadata(video){
 const side=Array.isArray(video?.side_data_list)?video.side_data_list:[];
 const mastering=side.find(x=>x.side_data_type==="Mastering display metadata");
 const light=side.find(x=>x.side_data_type==="Content light level metadata");
 const dv=side.find(x=>/DOVI configuration record|Dolby Vision configuration/i.test(x.side_data_type||""));
 const rational=v=>{const m=/^(\d{1,12})(?:\/(\d{1,12}))?$/.exec(String(v??""));if(!m)return null;const n=Number(m[1])/Number(m[2]||1);return Number.isFinite(n)&&n>=0&&n<=100000?n:null;};
 const integer=v=>v!==null&&v!==undefined&&v!==""&&(typeof v==="number"||typeof v==="string"&&/^\d+$/.test(v))&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<=65535?Number(v):null;
 return {masteringMax:rational(mastering?.max_luminance),masteringMin:rational(mastering?.min_luminance),maxCLL:integer(light?.max_content),maxFALL:integer(light?.max_average),dolbyVision:dv?{profile:integer(dv.dv_profile),level:integer(dv.dv_level),compatibility:integer(dv.dv_bl_signal_compatibility_id)}:null};
}
function parseReceiverELD(text){
 const fields=new Map(String(text).split(/\r?\n/).map(line=>{const match=/^(\S+)\s+(.+)$/.exec(line.trim());return match?[match[1],match[2].trim()]:["",""];}));
 const connected=fields.get("monitor_present")==="1",valid=fields.get("eld_valid")==="1";
 if(!connected||!valid)return null;
 const codes={1:"LPCM",2:"AC3",3:"MPEG1",4:"MP3",5:"MPEG2",6:"AAC",7:"DTS",8:"ATRAC",9:"DSD",10:"EAC3",11:"DTSHD",12:"TRUEHD",13:"DST",14:"WMA"};
 const formats=new Set();let pcmChannels=0;
 for(let j=0;j<32;j++){
  const raw=fields.get("sad"+j+"_coding_type")||"",match=/^\[0x([0-9a-f]+)\]/i.exec(raw);
  if(!match)continue;
  const codec=codes[parseInt(match[1],16)];if(!codec)continue;
  formats.add(codec);
  const count=Number(fields.get("sad"+j+"_channels"));
  if(codec==="LPCM"&&Number.isInteger(count)&&count>=1&&count<=32)pcmChannels=Math.max(pcmChannels,count);
 }
 return {name:(fields.get("monitor_name")||"").slice(0,100),formats:[...formats],pcmChannels};
}

// Linux /proc/asound ELD is per display connector. Matching an ALSA CARD id
// is reliable only when exactly one HDMI receiver on that card is connected.
// SPDIF output and ambiguous multiple-display routes are NOT blocked solely
// for lacking ELD; mpv must independently negotiate IEC61937 in every case.
async function digitalReceiverRoute(device,codec){
 if(!digitalDevicePattern.test(device))throw Error("Invalid digital audio device");
 const cards=[],root="/proc/asound";
 try{
  const names=(await fs.promises.readdir(root)).filter(name=>/^card\d+$/.test(name)).slice(0,32);
  for(const name of names){
   try{
    const id=(await fs.promises.readFile(path.join(root,name,"id"),"utf8")).trim();
    if(!/^[A-Za-z0-9_]+$/.test(id))continue;
    const files=(await fs.promises.readdir(path.join(root,name))).filter(f=>/^eld#\d+\.\d+$/.test(f)).slice(0,32);
    const elds=[];
    for(const file of files){
     try{
      const text=(await fs.promises.readFile(path.join(root,name,file),"utf8")).slice(0,32768);
      const parsed=parseReceiverELD(text);
      elds.push({connected:/^monitor_present\s+1\s*$/m.test(text),
       valid:/^eld_valid\s+1\s*$/m.test(text),
       connector:name+"/"+file,name:parsed?.name||"",formats:parsed?.formats||[]});
     }catch(_){}
    }
    cards.push({card:name,id,elds});
   }catch(_){}
  }
 }catch(_){}
 return inspectDigitalRoute(device,codec,cards);
}
/* Native IEC 61937 output in an audio-only mpv session. The Chromium
 * picture remains in place. Never write encapsulated packets to a PCM sink. */
let digitalSession=null;
const digitalRoot=()=>path.join(app.getAppPath(),"digital-audio");
const digitalMpv=()=>{const file=path.join(digitalRoot(),"bin","mpv");return process.platform==="linux"&&executable(file)?file:null;};
function digitalEnvironment(){
 const env={...process.env,LD_LIBRARY_PATH:path.join(digitalRoot(),"lib"),LC_ALL:"C"};
 delete env.LD_PRELOAD;delete env.LD_AUDIT;return env;
}
const digitalDevicePattern=/^alsa\/(?:hdmi|iec958|spdif):CARD=[A-Za-z0-9_]+(?:,DEV=\d{1,2})?$/;
function digitalCodec(track){
 if(track?.codec==="ac3")return "ac3";
 if(track?.codec==="eac3")return "eac3";
 if(track?.codec==="truehd")return "truehd";
 if(track?.codec==="dts")return /DTS.HD|DTS:X|DTS Express/i.test(track.profile||"")?"dts-hd":"dts";
 return null;
}
function digitalFormatMatches(codec,format,ao){
 const expected={ac3:"spdif-ac3",eac3:"spdif-eac3",dts:"spdif-dts","dts-hd":"spdif-dtshd",truehd:"spdif-truehd"};
 return ao==="alsa"&&Object.hasOwn(expected,codec)&&expected[codec]===format;
}
async function digitalDevices(){
 const cmd=digitalMpv();if(!cmd)return [];
 const lines=await processOutput(cmd,["--no-config","--audio-device=help"],5000,65536,digitalEnvironment());
 return [...new Set(lines.split(/\r?\n/).map(line=>/^\s*'([^']+)'/.exec(line)?.[1]).filter(v=>v&&digitalDevicePattern.test(v)))].slice(0,32);
}
function closeDigital(){
 const s=digitalSession;digitalSession=null;if(!s)return;
 clearTimeout(s.watchdog);s.socket?.destroy();
 for(const pending of s.pending.values()){clearTimeout(pending.timer);pending.reject(Error("Digital output closed"));}
 s.pending.clear();
 if(s.child&&s.child.exitCode===null&&s.child.signalCode===null)s.child.kill("SIGKILL");

}
function digitalRPC(s,command){
 if(digitalSession!==s||!s.socket||s.socket.destroyed)return Promise.reject(Error("Digital output closed"));
 return new Promise((resolve,reject)=>{
  const request_id=++s.seq,timer=setTimeout(()=>{s.pending.delete(request_id);reject(Error("Digital audio command timed out"));},1800);
  s.pending.set(request_id,{resolve,reject,timer});
  s.socket.write(JSON.stringify({command,request_id})+"\n",error=>{if(error){const p=s.pending.get(request_id);if(p){clearTimeout(p.timer);s.pending.delete(request_id);p.reject(error);}}});
 });
}
const digitalGet=(s,name)=>digitalRPC(s,["get_property",name]);
async function digitalStart(source,device,index,position){
 if(digitalSession)throw Error("Digital output already in use");
 if(!digitalDevicePattern.test(device)||!Number.isInteger(index)||index<0||index>255||!Number.isFinite(position)||position<0)throw Error("Invalid digital audio request");
 const mpv=digitalMpv();if(!mpv)throw Error("Native digital audio runtime unavailable");
 const file=selectedFile(await resolveSource(source,checkVideo)),identity=fs.statSync(file),info=await probe(file);
 const track=info.audioTracks[index],codec=digitalCodec(track);
 if(!codec||!Number.isFinite(info.duration)||position>=info.duration)throw Error("Unsupported digital soundtrack");
 const devices=await digitalDevices();
 const options=await processOutput(mpv,["--no-config","--list-options"],5000,MAX_PROBE_OUTPUT,digitalEnvironment());
 const scriptFlags=["load-scripts","ytdl"].filter(name=>new RegExp("^\\s*--"+name+"(?:\\s|=|$)","m").test(options)).map(name=>"--"+name+"=no");
 if(!devices.includes(device))throw Error("Digital device unavailable");
 const route=await digitalReceiverRoute(device,codec);
 if(["unsupported","disconnected"].includes(route.status))throw Error(route.reason);
 if(digitalSession||!windowRef||windowRef.isDestroyed())throw Error("Digital output unavailable");
 const s={id:crypto.randomBytes(18).toString("hex"),pending:new Map(),seq:0,codec,device,busy:false,paused:true,
  receiverEvidence:route.status==="advertised"?route.evidence:null,receiverCheckedAt:Date.now()};
 digitalSession=s;
 let handle;
 try{
  // Only the validated opened file and a private inherited duplex IPC channel
  // are passed to mpv. It exits automatically when the parent channel closes.
  handle=await fs.promises.open(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const actual=await handle.stat(),expected=identity;
  if(!actual.isFile()||actual.dev!==expected.dev||actual.ino!==expected.ino||actual.size!==expected.size||actual.mtimeMs!==expected.mtimeMs)throw Error("Digital source changed");
  if(digitalSession!==s||!windowRef||windowRef.isDestroyed())throw Error("Digital output closed");
  const args=["--no-config",...scriptFlags,"--autoload-files=no","--access-references=no","--demuxer=lavf","--no-video","--audio-display=no","--pause","--no-terminal","--idle=no","--aid="+String(index+1),"--audio-spdif="+codec,"--audio-fallback-to-null=no","--audio-device="+device,"--input-ipc-client=fd://3","--","/proc/self/fd/4"];
  s.child=spawn(mpv,args,{stdio:["ignore","ignore","ignore","pipe",handle.fd],shell:false,env:digitalEnvironment()});
  s.socket=s.child.stdio[3];
  s.child.once("error",()=>{if(digitalSession===s)closeDigital();});
  s.child.once("exit",()=>{if(digitalSession===s)closeDigital();});
  if(!s.socket)throw Error("Digital IPC unavailable");
  const deadline=Date.now()+8000;
  let incoming="";
  s.socket.setEncoding("utf8");
  s.socket.on("data",data=>{
   incoming+=data;if(incoming.length>262144){if(digitalSession===s)closeDigital();return;}
   let end;while((end=incoming.indexOf("\n"))>=0){
    const line=incoming.slice(0,end);incoming=incoming.slice(end+1);
    let msg;try{msg=JSON.parse(line);}catch(_){continue;}
    if(msg.event==="end-file"||msg.event==="shutdown"){if(digitalSession===s)closeDigital();return;}
    const p=s.pending.get(msg.request_id);if(!p)continue;
    clearTimeout(p.timer);s.pending.delete(msg.request_id);
    if(msg.error==="success")p.resolve(msg.data);else p.reject(Error("Digital audio property unavailable"));
   }
  });
  s.socket.on("error",()=>{if(digitalSession===s)closeDigital();});
  s.socket.on("close",()=>{if(digitalSession===s)closeDigital();});
  let tracks;
  while(Date.now()<deadline&&digitalSession===s){
   tracks=await digitalGet(s,"track-list").catch(()=>null);
   if(Array.isArray(tracks)&&tracks.some(t=>t.type==="audio"))break;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  const selected=tracks?.find(t=>t.type==="audio"&&t["ff-index"]===track.streamIndex&&!t.external);
  if(!selected||!Number.isInteger(selected.id))throw Error("Could not match selected audio stream");
  await digitalRPC(s,["set_property","aid",selected.id]);
  await digitalRPC(s,["seek",position,"absolute+exact"]);
  let format="",ao="";
  const outputDeadline=Date.now()+4000;
  while(Date.now()<outputDeadline&&digitalSession===s){
   format=String(await digitalGet(s,"audio-out-params/format").catch(()=>""));
   ao=String(await digitalGet(s,"current-ao").catch(()=>""));
   if(digitalFormatMatches(codec,format,ao))break;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  if(digitalSession!==s||!digitalFormatMatches(codec,format,ao))throw Error("Receiver did not negotiate compressed output");
  s.format=format;s.lastCommand=Date.now();
  const watchdog=()=>{if(digitalSession!==s)return;if(Date.now()-s.lastCommand>4000){closeDigital();return;}s.watchdog=setTimeout(watchdog,500);};watchdog();
  return {id:s.id,format,device,receiver:route.status,receiverName:route.evidence?.name||""};
 }catch(error){if(digitalSession===s)closeDigital();throw error;}finally{if(handle)await handle.close().catch(()=>{});}
}
// Intentional seeks are not clock instability. Repeated corrective seeks
// are a failed synchronization session, not something to mask indefinitely.
function digitalCorrection(history,now,drift,forced){
 const recent=forced?[]:history.filter(at=>now-at<10000);
 const seek=forced||Math.abs(drift)>.35;
 if(seek&&!forced)recent.push(now);
 return {seek,recent,unstable:recent.length>3};
}
async function digitalSync(id,position,paused,forced=false){
 const s=digitalSession;
 if(!s||s.id!==id)throw Error("Digital output ended");
 if(!Number.isFinite(position)||position<0||typeof paused!=="boolean"||typeof forced!=="boolean")throw Error("Invalid digital clock");
 if(s.busy)return {busy:true};
 s.busy=true;s.lastCommand=Date.now();
 try{
  if(paused&&!s.paused){await digitalRPC(s,["set_property","pause",true]);s.paused=true;}
  let at=await digitalGet(s,"audio-pts").catch(()=>null);
  if(!Number.isFinite(at))at=await digitalGet(s,"time-pos");
  if(!Number.isFinite(at))throw Error("Digital clock unavailable");
  const drift=position-at,plan=digitalCorrection(s.corrections||[],Date.now(),drift,forced);
  if(plan.unstable)throw Error("Digital playback clocks could not remain synchronized");
  s.corrections=plan.recent;
  if(plan.seek)await digitalRPC(s,["seek",position,"absolute+exact"]);
  if(!paused&&s.paused){await digitalRPC(s,["set_property","pause",false]);s.paused=false;}
  const format=await digitalGet(s,"audio-out-params/format"),ao=await digitalGet(s,"current-ao");
  if(!digitalFormatMatches(s.codec,format,ao))throw Error("Compressed output lost");
  // If we started on a specifically identified HDMI receiver, fail closed on
  // hot-unplug or format change. Existing renderer will restore decoded PCM.
  if(s.receiverEvidence&&Date.now()-s.receiverCheckedAt>=4500){
   s.receiverCheckedAt=Date.now();
   const route=await digitalReceiverRoute(s.device,s.codec);
   if(route.status!=="advertised"||route.evidence?.connector!==s.receiverEvidence.connector)
    throw Error("HDMI receiver disconnected or lost compressed format support");
  }
  return {format,drift,corrected:plan.seek};
 }catch(e){if(digitalSession===s)closeDigital();throw e;}finally{s.busy=false;}
}

async function digitalAudioDiagnostics(){
 const receivers=[],devices=[];
 if(process.platform==="linux"){
  const root="/proc/asound";
  try{
   const pcm=await fs.promises.readFile(path.join(root,"pcm"),"utf8");
   for(const line of pcm.split("\n").slice(0,128))if(/playback\s+\d+/i.test(line)&&/HDMI|IEC958|S\/PDIF|SPDIF|Digital/i.test(line))devices.push(line.slice(0,180));
  }catch(_){}
  try{
   const cards=(await fs.promises.readdir(root)).filter(name=>/^card\d+$/.test(name)).slice(0,32);
   for(const card of cards){
    try{
     const files=(await fs.promises.readdir(path.join(root,card))).filter(name=>/^eld#\d+\.\d+$/.test(name)).slice(0,32);
     for(const file of files){
      try{const value=parseReceiverELD((await fs.promises.readFile(path.join(root,card,file),"utf8")).slice(0,32768));if(value)receivers.push({...value,connector:card+"/"+file});}catch(_){}
     }
    }catch(_){}
   }
  }catch(_){}
 }
 const list=async flag=>{try{return await processOutput(binary("ffmpeg"),["-hide_banner",flag],5000);}catch(_){return "";}};
 const mpv=digitalMpv();
 const [muxers,outputs,decoders,drivers]=await Promise.all([list("-muxers"),list("-devices"),list("-decoders"),mpv?processOutput(mpv,["--no-config","--ao=help"],5000,65536,digitalEnvironment()).catch(()=>""):""]);
 const decoded=["ac3","eac3","dca","truehd"].filter(name=>decoders.split("\n").some(line=>new RegExp("^\\s*A\\S{5}\\s+"+name+"\\s").test(line)));
 return {platform:process.platform,receivers:receivers.slice(0,32),devices:devices.slice(0,32),
  spdifMuxer:/^\s*E\s+spdif\s/m.test(muxers),alsaOutput:/^\s*alsa\s/m.test(drivers)||/^\s*(?:DE|E)\s+alsa\s/m.test(outputs)||/^\s*D?\s+E\s+alsa\s/m.test(outputs),
  decoders:decoded,backend:digitalSession?.format?"native-digital":"decoded-pcm",passthroughActive:!!digitalSession?.format,nativeRuntime:!!digitalMpv()};
}
async function status() {
  if(availability)return availability;
  const ffmpeg=binary("ffmpeg"),ffprobe=binary("ffprobe");
  if(!executable(ffmpeg)||!executable(ffprobe))
    return {ready:false,reason:"Bundled FFmpeg/FFprobe are missing"};
  try {
    const encoders=await processOutput(ffmpeg,["-hide_banner","-encoders"]);
    await processOutput(ffprobe,["-version"],8000);
    availability={...capabilityFromEncoders(encoders),network:await networkFeatures()};
    return availability;
  }catch(error){
    return {ready:false,reason:String(error.message||error).slice(0,200)};
  }
}
function selectedFile(localPath) {
  if(typeof localPath!=="string"||localPath.length>4096||
     !path.isAbsolute(localPath)||localPath.includes("\0"))
    throw new Error("A local selected file is required");
  const stat=fs.statSync(localPath);
  if(!stat.isFile())throw new Error("Selected path is not a file");
  return localPath;
}
async function probe(localPath) {
  // Probing chapters and streams does not require a usable output encoder.
  if(!executable(binary("ffprobe")))throw new Error("Bundled FFprobe is missing");
  const dvd=isDVD(localPath)?localPath:null;
  const network=isNetwork(localPath);
  const transport=network?require("./library-host.cjs").networkTransport(localPath.token):null;
  const file=network?await require("./library-host.cjs").resolveNetworkMedia(localPath.token):dvd?discInput(dvd):selectedFile(localPath);
  const stat=network?null:dvd?verifyDVD(dvd):fs.statSync(file);
  const sequence=!network&&!dvd?sequencePlan(file):null;
  const key=JSON.stringify([file,stat?.size,stat?.mtimeMs,dvd?.id||null]);
  const cacheable=!network&&!dvd?.drive&&!sequence;
  if(cacheable&&probeCache.has(key))return probeCache.get(key);
  const work=(async()=>{
  if(transport==="rtmps")await requireRTMPSTLS();
  if(["ftp","sftp","smb"].includes(transport))await requireTransfer(transport);
  let stdout;
  try{
    const args=[
    "-v","error","-show_entries",
    "format=duration,format_name,start_time:format_tags=title,artist,album,replaygain_track_gain,replaygain_album_gain,replaygain_track_peak,replaygain_album_peak:stream=index,codec_type,codec_name,profile,pix_fmt,width,height,color_space,color_transfer,color_primaries,color_range,field_order,avg_frame_rate,r_frame_rate,channels,channel_layout,sample_rate,duration:stream_disposition=attached_pic,default:stream_tags=language,title,replaygain_track_gain,replaygain_album_gain,replaygain_track_peak,replaygain_album_peak:stream_side_data=side_data_type,max_luminance,min_luminance,max_content,max_average,dv_profile,dv_level,dv_bl_signal_compatibility_id:chapter=start_time,end_time:chapter_tags=title,artist",
    "-show_chapters","-of","json",...(network?(transport==="rtsp"?rtspInputArgs(require("./library-host.cjs").rtspOptions(localPath.token)):transport==="rtmp"?rtmpInputArgs:transport==="rtmps"?rtmpsInputArgs:transport==="dash"?dashInputArgs:transport==="mms"?mmsInputArgs:["ftp","sftp","smb"].includes(transport)?transferInputArgs(transport):[...networkInputArgs,...(["udp","rtp","srt","rist","virtual"].includes(transport)?["-f","mpegts"]:[])]):dvd?dvdArgs(dvd):[]),"-i"
    ];
    if(transport==="mms"){
      const host=require("./library-host.cjs"),caps=await networkFeatures();
      const candidates=host.mmsCandidates(localPath.token).filter(v=>!caps||caps[new URL(v).protocol.slice(0,-1)]);
      if(!candidates.length)throw Error("Bundled decoder lacks MMS support");
      let lastError;
      for(const address of candidates){try{stdout=await processOutput(binary("ffprobe"),[...args,address],15000);const parsed=JSON.parse(stdout);if(!parsed.streams?.some(s=>s.codec_type==="video"||s.codec_type==="audio"))throw Error("No MMS media tracks");host.selectMMS(localPath.token,address);break;}catch(error){stdout=undefined;lastError=error;}}
      if(stdout===undefined)throw lastError||Error("MMS stream could not be opened");
    }else stdout=await processOutput(binary("ffprobe"),sequence?[...args.slice(0,-1),"-protocol_whitelist","file,pipe",...sequenceInput(sequence).args]:[...args,file],dvd&&!dvd.drive?90000:30000);
  }catch(error){
    if(!network)throw error;
    const failure=require("./library-host.cjs").networkFailure(localPath.token);
    const caps=await networkFeatures();
    const msg=String(error?.message||"");
    const reason={denied:"TV stream denied by broadcaster",offline:"TV stream no longer available",upstream:"TV broadcaster returned an error",format:"Unsupported TV stream format",manifest:"Unsupported HLS manifest",address:"TV stream destination rejected",timeout:"TV stream timed out",connection:"TV stream connection failed"}[failure];
    if(reason)throw Error(reason);
    if(transport==="rtsp")throw Error("RTSP stream could not be opened");
    if(transport==="smb")throw Error("SMB file could not be opened");
    if(transport==="ftp"||transport==="sftp")throw Error(transport==="sftp"?"SFTP file could not be opened or server key is untrusted":"FTP file could not be opened");
    if(transport==="mms"){if(/lacks MMS support/.test(msg))throw Error("Bundled decoder lacks MMS support");throw Error("MMS stream could not be opened");}
    if(transport==="rtmp")throw Error("RTMP stream could not be opened");
    if(transport==="rtmps")throw Error("RTMPS stream could not be opened securely");
    if(transport==="dash"){if(caps&&!caps.dash)throw Error("Bundled decoder lacks DASH support");throw Error("DASH manifest could not be opened");}
    if(transport==="rist"){if(caps&&!caps.rist)throw Error("Bundled decoder lacks RIST support");throw Error("RIST stream could not be opened");}
    if(transport==="srt"){if(caps&&!caps.srt)throw Error("Bundled decoder lacks SRT support");throw Error("SRT stream could not be opened");}
    if(transport!=="http"&&caps&&!caps.mpegts)throw Error("Bundled decoder lacks MPEG-TS support");
    if(transport==="http"&&/\.m3u8$/.test(file)&&caps&&!caps.hls)throw Error("Bundled decoder lacks HLS support");
    if(caps&&!caps.http)throw Error("Bundled decoder lacks HTTP support");
    if(/timed out/i.test(msg))throw Error("TV stream timed out");
    if(transport==="http"){const detail=msg.replace(/https?:\/\/[^\s\x27\x22]+/g,"[stream]").replace(/[\x00-\x1f\x7f]+/g," ").trim().slice(0,150);throw Error("TV stream could not be decoded"+(detail?": "+detail:""));}
    throw Error("TV stream could not be decoded");
  }
  const json=JSON.parse(stdout);
  const streams=Array.isArray(json.streams)?json.streams:[];
  const video=streams.find(s=>s.codec_type==="video"&&!Number(s.disposition?.attached_pic));
  const hasVideo=Boolean(video);
  const hasAudio=streams.some(s=>s.codec_type==="audio");
  if(!hasVideo&&!hasAudio)throw new Error("The selected file has no playable media streams");
  const cdEnd=dvd?.audioCD?Math.max(0,...(Array.isArray(json.chapters)?json.chapters:[]).map(c=>Number(c.end_time)||0)):0;
  const authored=await readSelectedMPLS(dvd);
  const discSegment=bluraySegmentTimeline(dvd,authored);
  const seconds=sequence?sequence.count/sequence.fps:discSegment?.duration??(cdEnd||Number(json.format?.duration)||Number(streams.find(s=>s.codec_type==="audio")?.duration)||(dvd?.bluray&&dvd.chapter>1?null:authored?.duration));
  const fps=frameRate(video?.avg_frame_rate)||frameRate(video?.r_frame_rate);
  const cores=typeof os.availableParallelism==="function"?os.availableParallelism():os.cpus().length;
  const autoSmoothing=Boolean(!sequence&&fps&&fps<59.5&&video?.width<=1280&&video?.height<=720&&
    video?.width>0&&video?.height>0&&cores>=8&&os.totalmem()>=7*1024**3);
  // Return only the four standard ReplayGain tags from selected audio and
  // container metadata, never arbitrary file tags or decoder arguments.
  const replayTags=(...sources)=>{
    const tags={};
    for(const source of sources)for(const [key,value] of Object.entries(source||{}))
      if(typeof value==="string")tags[key.toLowerCase()]=value.slice(0,48);
    return {trackGain:tags.replaygain_track_gain||null,
      albumGain:tags.replaygain_album_gain||null,
      trackPeak:tags.replaygain_track_peak||null,
      albumPeak:tags.replaygain_album_peak||null};
  };
  return {ready:true,duration:Number.isFinite(seconds)&&seconds>0?seconds:null,
    hasVideo,hasAudio,format:String(json.format?.format_name||"").slice(0,120),
    ...(sequence?{imageSequence:{count:sequence.count,fps:sequence.fps,start:sequence.start}}:{}),
    startTime:Number.isFinite(Number(json.format?.start_time))?Number(json.format.start_time):0,
    videoCodec:String(video?.codec_name||""),
    videoPixelFormat:String(video?.pix_fmt||""),
    colorTransfer:String(video?.color_transfer||""),colorPrimaries:String(video?.color_primaries||""),colorSpace:String(video?.color_space||""),colorRange:String(video?.color_range||""),
    hdr:video?.color_transfer==="smpte2084"?"PQ":video?.color_transfer==="arib-std-b67"?"HLG":null,
    hdrMetadata:sourceHDRMetadata(video),
    fieldOrder:["progressive","tt","bb","tb","bt"].includes(video?.field_order)?video.field_order:"unknown",
    videoStreamIndex:hasVideo?video.index:null,sourceFps:fps,autoSmoothing,
    videoTracks:streams.filter(s=>s.codec_type==="video"&&!Number(s.disposition?.attached_pic))
      .slice(0,16).map((s,index)=>({
        index,streamIndex:s.index,codec:String(s.codec_name||"").slice(0,60),
        pixelFormat:String(s.pix_fmt||""),width:Number(s.width)||null,height:Number(s.height)||null,
        colorTransfer:String(s.color_transfer||""),colorPrimaries:String(s.color_primaries||""),
        colorSpace:String(s.color_space||""),colorRange:String(s.color_range||""),
        fieldOrder:["progressive","tt","bb","tb","bt"].includes(s.field_order)?s.field_order:"unknown",
        sourceFps:frameRate(s.avg_frame_rate)||frameRate(s.r_frame_rate),
        hdr:s.color_transfer==="smpte2084"?"PQ":s.color_transfer==="arib-std-b67"?"HLG":null,
        hdrMetadata:sourceHDRMetadata(s),default:s.disposition?.default===1,
        language:String(s.tags?.language||"").slice(0,20),title:String(s.tags?.title||"").slice(0,100)
      })),
    width:Number(video?.width)||null,height:Number(video?.height)||null,
    audioCodec:String(streams.find(s=>s.codec_type==="audio")?.codec_name||""),
    replayGain:replayTags(json.format?.tags),
    audioTracks:streams.filter(s=>s.codec_type==="audio").map((s,index)=>({
      replayGain:replayTags(json.format?.tags,s.tags),
      index,streamIndex:s.index,codec:String(s.codec_name||""),profile:String(s.profile||"").slice(0,40),default:s.disposition?.default===1,
      channels:Number(s.channels)||null,layout:String(s.channel_layout||"").slice(0,40),sampleRate:Number(s.sample_rate)||null,
      language:String(s.tags?.language||"").slice(0,20),
      title:String(s.tags?.title||"").slice(0,100)
    })),
    subtitleTracks:streams.filter(s=>s.codec_type==="subtitle")
      .map((s,index)=>({
        index,streamIndex:s.index,codec:String(s.codec_name||"").slice(0,60),
        language:String(s.tags?.language||"").slice(0,20),
        title:String(s.tags?.title||"").slice(0,100)
      })),
    ...(dvd?.audioCD?{discMetadata:{title:String(json.format?.tags?.title||"").slice(0,180),artist:String(json.format?.tags?.artist||"").slice(0,180)},cdTracks:(Array.isArray(json.chapters)?json.chapters:[]).slice(0,99).map((chapter,index)=>({number:index+1,start:Number(chapter.start_time),end:Number(chapter.end_time),title:String(chapter.tags?.title||"").slice(0,180),artist:String(chapter.tags?.artist||"").slice(0,180)})).filter(track=>Number.isFinite(track.start)&&Number.isFinite(track.end)&&track.start>=0&&track.end>track.start)}:{}),
    chapters:discSegment?discSegment.chapters.slice(0,500):(Array.isArray(json.chapters)&&json.chapters.length?json.chapters:(dvd?.bluray&&dvd.chapter>1?[]:(authored?.chapters||[])).map(start_time=>({start_time}))).slice(0,500)
      .map((chapter,index)=>({
        startTime:Number(chapter.start_time),
        text:String(chapter.tags?.title||"Chapter "+(index+1)).slice(0,180)
      }))
      .filter(chapter=>Number.isFinite(chapter.startTime)&&chapter.startTime>=0)
      .sort((a,b)=>a.startTime-b.startTime)};
  })();
  if(cacheable)probeCache.set(key,work);
  if(probeCache.size>MAX_CACHED_PROBES)
    probeCache.delete(probeCache.keys().next().value);
  try{return await work;}
  catch(error){probeCache.delete(key);throw error;}
}
// Read presentation timestamps from the selected video stream. Bounded
// windows and one in-flight probe avoid indexing an entire film in RAM.
async function adjacentFrame(localPath,position,direction){
  if(![-1,1].includes(direction)||!Number.isFinite(position)||position<0||position>7*86400)
    throw Error("Invalid frame step");
  if(frameProbeBusy)throw Error("Frame lookup is already running");
  frameProbeBusy=true;
  try{
    const file=selectedFile(localPath),info=await probe(file);
    if(!info.hasVideo)throw Error("No video stream");
    if(info.imageSequence){const {fps,count}=info.imageSequence,index=Math.floor(position*fps+0.00025)+direction;if(index<0||index>=count)return null;return {target:index/fps,sample:index/fps};}
    const stat=fs.statSync(file),key=JSON.stringify([file,stat.size,stat.mtimeMs,info.videoStreamIndex]);
    const select=times=>{
      // The current frame is the final timestamp at or before the playhead.
      // Do not estimate a fixed FPS, including on variable-frame-rate files.
      const epsilon=0.00025;
      let index=-1;
      for(let i=0;i<times.length&&times[i]<=position+epsilon;i++)index=i;
      if(index<0&&position>0.001)return null;
      const targetIndex=index+direction;
      if(targetIndex<0||targetIndex>=times.length)return null;
      const target=times[targetIndex],next=times[targetIndex+1];
      return {target,sample:Number.isFinite(next)&&next>target?
        target+Math.min(0.005,(next-target)/2):target};
    };
    if(frameCache?.key===key&&frameCache.times[0]<=position+0.00025&&
       frameCache.times.at(-1)>position){
      const result=select(frameCache.times);
      if(result)return result;
    }
    for(const lookback of [3,15,45]){
      const begin=Math.max(0,position-lookback),end=position+3;
      const interval=(begin===0?"":(begin+info.startTime).toFixed(6))+"%"+(end+info.startTime).toFixed(6);
      const data=await processOutput(binary("ffprobe"),[
        "-v","error","-select_streams",String(info.videoStreamIndex),
        "-read_intervals",interval,"-show_frames","-show_entries",
        "frame=best_effort_timestamp_time","-of","json","-i",file
      ],18000,1024*1024);
      const json=JSON.parse(data);
      const times=[...new Set((Array.isArray(json.frames)?json.frames:[])
        .map(frame=>Number(frame.best_effort_timestamp_time)-info.startTime)
        .filter(value=>Number.isFinite(value)&&value>=-0.00025)
        .map(value=>Math.max(0,value)))].sort((a,b)=>a-b);
      frameCache={key,times};
      // If a bounded probe did not reach the playhead, do not mistake
      // its final decoded frame for the current one.
      const reachesPlayhead=times.at(-1)>=position-0.00025||
        (info.duration!==null&&end>=info.duration&&position<=info.duration&&times.length>0);
      const result=reachesPlayhead?select(times):null;
      if(result)return result;
      if(begin===0)break;
    }
    return null;
  }finally{frameProbeBusy=false;}
}
function nativeBitmapDecoder(codec,network=false){
 const codecs={dvb_subtitle:"dvbsub",hdmv_pgs_subtitle:"pgssub",dvd_subtitle:"dvdsub",xsub:"xsub"};
 return typeof codec==="string"&&Object.hasOwn(codecs,codec)?codecs[codec]:network&&codec==="dvb_teletext"?"libzvbi_teletextdec":null;
}
function normalizeBlurayCapabilities(r){
 if(!r||typeof r.version!=="string"||!/^1\.\d+\.\d+$/.test(r.version)||!["firstPlay","topMenu","noMenu","javaDetected","javaHandled"].every(k=>typeof r[k]==="boolean")||!["hdmv","bdj","unsupported"].every(k=>Number.isInteger(r[k])&&r[k]>=0&&r[k]<=100000))return null;
 return {version:r.version,firstPlay:r.firstPlay,topMenu:r.topMenu,noMenu:r.noMenu,javaDetected:r.javaDetected,javaHandled:r.javaHandled,hdmv:r.hdmv,bdj:r.bdj,unsupported:r.unsupported};
}
const blurayCapabilitiesPython="import ctypes as C, ctypes.util, json, os, sys\nfrom pathlib import Path\nP=C.c_void_p\nU=C.c_uint32\nB=C.c_uint8\nclass Disc(C.Structure):\n    _fields_=[(\"detected\",B),(\"name\",P),(\"volume\",P),(\"id\",B*20),\n      (\"no_menu\",B),(\"first_play\",B),(\"top_menu\",B),(\"titles\",U),\n      (\"title_table\",P),(\"first_title\",P),(\"top_title\",P),\n      (\"hdmv\",U),(\"bdj\",U),(\"unsupported\",U),(\"bdj_detected\",B),\n      (\"bdj_supported\",B),(\"jvm\",B),(\"bdj_handled\",B)]\ndef main():\n    names=[str(p) for p in sorted(Path(sys.argv[2]).glob(\"libbluray.so*\")) if p.is_file()]\n    names.append(ctypes.util.find_library(\"bluray\"))\n    lib=None\n    for name in names:\n        if not name: continue\n        try:\n            candidate=C.CDLL(name)\n            if all(hasattr(candidate,k) for k in (\"bd_open\",\"bd_close\",\"bd_get_version\",\"bd_get_disc_info\")):\n                lib=candidate\n                break\n        except OSError: pass\n    if lib is None: return None\n    def bind(n,r,*args):\n        f=getattr(lib,n);f.restype=r;f.argtypes=args;return f\n    version=bind(\"bd_get_version\",None,C.POINTER(C.c_int),C.POINTER(C.c_int),C.POINTER(C.c_int))\n    a,b,c=C.c_int(),C.c_int(),C.c_int()\n    version(C.byref(a),C.byref(b),C.byref(c))\n    # This public struct prefix matches the modern libbluray 1.x ABI.\n    if a.value!=1 or b.value<1: return None\n    op=bind(\"bd_open\",P,C.c_char_p,C.c_char_p)\n    close=bind(\"bd_close\",None,P)\n    get=bind(\"bd_get_disc_info\",C.POINTER(Disc),P)\n    disc=op(os.fsencode(sys.argv[1]),None)\n    if not disc: return None\n    try:\n        ptr=get(disc)\n        if not ptr: return None\n        d=ptr.contents\n        if d.detected!=1 or any(v>100000 for v in (d.titles,d.hdmv,d.bdj,d.unsupported)): return None\n        return {\"version\":f\"{a.value}.{b.value}.{c.value}\",\"firstPlay\":bool(d.first_play),\"topMenu\":bool(d.top_menu),\n                \"noMenu\":bool(d.no_menu),\"hdmv\":d.hdmv,\"bdj\":d.bdj,\"unsupported\":d.unsupported,\n                \"javaDetected\":bool(d.jvm),\"javaHandled\":bool(d.bdj_handled)}\n    finally: close(disc)\ntry: print(json.dumps(main(),separators=(\",\",\":\")))\nexcept Exception: print(\"null\")\n";
let blurayCapabilitiesBusy=false;
async function blurayCapabilities(id){
 if(blurayCapabilitiesBusy)throw Error("Blu-ray capability check is busy");
 const source=await resolvePlaybackSource({kind:"dvd",id});
 if(!source.bluray||process.platform!=="linux")return null;
 if(blurayCapabilitiesBusy)throw Error("Blu-ray capability check is busy");
 blurayCapabilitiesBusy=true;
 try{
  verifyDVD(source);
  const result=JSON.parse(await processOutput("/usr/bin/python3",["-I","-c",blurayCapabilitiesPython,source.path,path.join(app.getAppPath(),"lib")],15000,8192));
  verifyDVD(source);return normalizeBlurayCapabilities(result);
 }finally{blurayCapabilitiesBusy=false;}
}

function teletextPage(value="subtitle"){
 if(value==="subtitle"||value===undefined)return "subtitle";
 if(typeof value!=="string"||!/^[1-8][0-9]{2}$/.test(value))throw Error("Enter a teletext page from 100 to 899");
 return value;
}

async function subtitleVtt(localPath,index,page="subtitle") {
  const info=await probe(localPath);
  const ordinal=Number(index);
  if(!Number.isInteger(ordinal)||ordinal<0 ||
     ordinal>=info.subtitleTracks.length)
    throw new Error("Subtitle track is not available");
  const codec=info.subtitleTracks[ordinal].codec.toLowerCase();
  const teletext=codec==="dvb_teletext";
  const selectedPage=teletext?teletextPage(page):"subtitle";
  if(teletext){
    const decoders=await processOutput(binary("ffmpeg"),["-hide_banner","-decoders"],8000);
    if(!/\blibzvbi_teletextdec\b/.test(decoders))throw Error("Bundled teletext decoder unavailable");
  }
  // FFmpeg's WebVTT encoder converts text captions. Bitmap subtitles such
  // as PGS or DVD VobSub require the separate graphics path.
  if(!teletext&&!/^(subrip|ass|ssa|webvtt|mov_text|text|ttml|microdvd|sami|realtext|subviewer|subviewer1|mpl2|jacosub|pjs|vplayer|stl|eia_608)$/.test(codec))
    throw new Error("This subtitle track is graphical or unsupported");
  const data=await processOutput(binary("ffmpeg"),[
    "-hide_banner","-v","error","-nostdin",
    ...(teletext?["-c:s","libzvbi_teletextdec","-txt_format","text","-txt_page",selectedPage]:[]),
    "-i",selectedFile(localPath),"-map","0:s:"+ordinal,
    "-c:s","webvtt","-f","webvtt","pipe:1"
  ],90000,4*1024*1024);
  if(!/^WEBVTT\s/m.test(data)||data.length>4*1024*1024)
    throw new Error("This subtitle track cannot be converted to text captions");
  if(!/^\s*(?:\d+:)?[0-5]\d:[0-5]\d\.\d{3}\s*-->\s*(?:\d+:)?[0-5]\d:[0-5]\d\.\d{3}/m.test(data))
    throw new Error(teletext?"No captions found on the selected teletext page":"No timed text captions found in this track");
  return data;
}
function clearConversionProgress() {
  if(windowRef&&!windowRef.isDestroyed())windowRef.setProgressBar(-1);
}
function cancelStream() {
  clearConversionProgress();
  if(!session)return;
  const old=session;session=null;
  try {old.process?.kill("SIGTERM");} catch(_){}
  try {old.response?.end();} catch(_){}
}
function serve(req,res) {
  const active=session;
  const requestPath=(req.url||"").split("?")[0];
  if(req.method!=="GET"||!active||requestPath!=="/media/"+active.token){
    res.writeHead(404,{"Cache-Control":"no-store"});
    res.end();return;
  }
  if(active.process||active.response) {
    res.writeHead(409);res.end();return;
  }
  function launch(hardware){
  if(session!==active||res.destroyed||res.writableEnded)return;
  const args=["-hide_banner","-loglevel","error","-nostdin",
    "-progress","pipe:2","-nostats",
    ...(hardware?["-hwaccel","vaapi","-hwaccel_device",hardware.device,"-hwaccel_output_format","vaapi"]:[]),
    ...(active.liveTeletext?["-c:s:"+active.liveTeletext.ordinal,"libzvbi_teletextdec","-txt_format","bitmap","-txt_page",active.liveTeletext.page]:[]),
    ...(active.network?[...(active.transport==="rtsp"?rtspInputArgs(active.rtspOptions):active.transport==="rtmp"?rtmpInputArgs:active.transport==="rtmps"?rtmpsInputArgs:active.transport==="dash"?dashInputArgs:active.transport==="mms"?mmsInputArgs:["ftp","sftp","smb"].includes(active.transport)?transferInputArgs(active.transport):[...networkInputArgs,...(["udp","rtp","srt","rist","virtual"].includes(active.transport)?["-f","mpegts"]:[])]),...(active.position>0?["-ss",String(active.position)]:[]),"-i",active.path]:active.dvd?.audioCD?[...dvdArgs(active.dvd),...(active.position>0?["-ss",String(active.position)]:[]),"-i",active.path]:active.dvd?[...dvdArgs({...active.dvd,drive:true}),"-i",active.path,"-ss",String(active.position)]:active.sequence?["-protocol_whitelist","file,pipe",...sequenceInput(active.sequence,active.position).args,"-t",String(sequenceInput(active.sequence,active.position).remaining)]:["-ss",String(active.position),"-i",active.path]),
    ...(active.audioAdvance?["-ss",String(active.position+active.audioAdvance),"-i",active.path]:[]),
    ...(active.hasVideo?["-map",active.bitmapSubtitle!==null?"[dkvideo]":"0:"+active.videoStreamIndex]:[]),
    ...(active.hasAudio?["-map",(active.audioAdvance?"1":"0")+":a:"+active.audioOrdinal]:[]),"-sn","-dn"];
  const filters=hardware?["hwdownload","format=nv12","format=yuv420p"]:[];
  if(active.deinterlaceFilter)filters.push(active.deinterlaceFilter);
  // Motion-compensated interpolation generates intermediate frames; no
  // fps-only duplication. Deinterlace before interpolation when enabled.
  if(active.hdrPlan)filters.push(active.hdrPlan.expression);
  if(active.colourPlan)filters.push(active.colourPlan.expression);
  if(active.restoration)filters.push(...active.restoration.filters);
  if(active.spatial)filters.push(active.spatial.expression);
  if(active.smoothing)filters.push("minterpolate=fps="+(active.smoothingFilterRate||active.smoothing)+":mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1");
  if(active.cadenceFps)filters.push("fps=fps="+(active.cadenceFilterRate||active.cadenceFps)+":round=near");
  let styledWork=null;
  const removeStyledWork=()=>{if(styledWork){try{fs.rmSync(styledWork,{recursive:true,force:true});}catch(_){}styledWork=null;}};
  if(active.styledSubtitle){
    try{
      const sub=active.styledSubtitle;
      styledWork=fs.mkdtempSync(path.join(os.tmpdir(),"dk-styled-sub-"));
      const suffix=path.extname(sub.source).toLowerCase();
      const alias="source"+(/^[.][a-z0-9]{1,10}$/.test(suffix)?suffix:".mkv");
      fs.symlinkSync(sub.source,path.join(styledWork,alias));
      // Rebase decoded segment timestamps to original subtitle time, then
      // restore the video timeline. libass reads the original authored track
      // and embedded fonts directly; no text conversion or source mutation.
      const shift=(active.position-sub.delay).toFixed(6),rate=sub.rate.toFixed(9);
      filters.push("setpts=(PTS+("+shift+")/TB)*"+rate,"subtitles=filename="+alias+":si="+sub.ordinal,"setpts=PTS/"+rate+"-("+shift+")/TB");
    }catch(_){removeStyledWork();if(!res.headersSent)res.writeHead(502);res.end();return;}
  }
  if(active.bitmapSubtitle!==null){
    // FFmpeg's bitmap subtitle input is converted to video by sub2video.
    // Composite before the normal picture filters, using validated indices.
    const graph="[0:"+active.videoStreamIndex+"][0:"+active.bitmapSubtitle+"]overlay=eof_action=pass"+(filters.length?","+filters.join(","):"")+"[dkvideo]";
    args.push("-filter_complex",graph);
    if(filters.length)args.push("-fps_mode","passthrough");
  }else if(filters.length)args.push("-vf",filters.join(","),"-fps_mode","passthrough");
  if(active.hdrPlan||active.colourPlan)args.push("-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709","-color_range",active.colourPlan?.range||active.hdrPlan?.range||"tv");
  if(active.format==="webm") {
    if(active.hasVideo)args.push("-c:v","libvpx-vp9","-deadline","realtime","-cpu-used","7","-b:v","0","-crf","33","-pix_fmt","yuv420p",...(!active.network&&!active.dvd?["-lag-in-frames","0"]:[]));
    if(active.hasAudio)args.push(...active.audioOutput.args);
    args.push("-f","webm","pipe:1");
  }else{
    // Prefer an LGPL-compatible OpenH264 build when supplied. libx264
    // carries GPL obligations and must never be silently mandatory.
    if(active.hasVideo){
    if(active.copyVideo)
      args.push("-c:v","copy");
    else if(active.encoder==="libopenh264")
      args.push("-c:v","libopenh264","-b:v","2400k",...(!active.network&&!active.dvd?["-complexity","low"]:[]));
    else
      args.push("-c:v","libx264","-preset",!active.network&&!active.dvd?"ultrafast":"veryfast","-crf","23",...(!active.network&&!active.dvd?["-tune","zerolatency"]:[]));
    if(!active.copyVideo)args.push("-pix_fmt","yuv420p","-g","48");
    }
    if(active.hasAudio){if(active.copyAudio)args.push("-c:a","copy");else args.push(...active.audioOutput.args);}
    args.push(
      "-movflags","+frag_keyframe+empty_moov+default_base_moof",
      "-frag_duration",!active.network&&!active.dvd&&!active.copyVideo?"500000":"1000000","-f","mp4","pipe:1");
  }
  let child;
  try {child=spawn(binary("ffmpeg"),args,{stdio:["ignore","pipe","pipe"],windowsHide:true,env:codecEnvironment(),...(styledWork?{cwd:styledWork}:{})});}
  catch(_){removeStyledWork();if(hardware){failedHardware.add(hardware.key);active.hardwareFallback=true;launch(null);return;}if(!res.headersSent)res.writeHead(500);res.end();return;}
  active.process=child;active.response=res;active.hardwareMode=hardware?"vaapi-pending":active.copyVideo?"copy":"software";active.decodeSpeed=null;
  let pending="",stderrTail="",sent=0,lastOutput=Date.now(),finished=false,watchdog=false;
  const remaining=active.duration===null?null:active.duration-active.position;
  if(windowRef&&!windowRef.isDestroyed()&&!active.network)windowRef.setProgressBar(remaining>0?0:2);
  const timer=active.network?setInterval(()=>{
   if(session!==active||res.destroyed||res.writableEnded){clearInterval(timer);return;}
   // Pipe backpressure is normal during a user's pause or prebuffer gate.
   if(res.writableNeedDrain||child.stdout.isPaused()){lastOutput=Date.now();return;}
   if(Date.now()-lastOutput>35000){watchdog=true;active.decoderStalled=true;child.kill("SIGKILL");}
  },5000):null;
  child.stdout.on("data",chunk=>{
   sent+=chunk.length;lastOutput=Date.now();
   if(!res.headersSent)res.writeHead(200,{"Content-Type":(active.hasVideo?"video/":"audio/")+(active.format==="webm"?"webm":"mp4"),"Cache-Control":"no-store","Access-Control-Allow-Origin":"null","X-Content-Type-Options":"nosniff"});
  });
  child.stdout.pipe(res,{end:false});
  child.stderr.setEncoding("utf8");
  child.stderr.on("data",chunk=>{
   if(session!==active)return;
   stderrTail=(stderrTail+chunk).slice(-4096);pending+=chunk;
   const lines=pending.split(/\r?\n/);pending=lines.pop().slice(-4096);
   for(const line of lines){
    const match=/^out_time_us=(\d+)$/.exec(line);
    if(match&&remaining>0&&!active.network&&windowRef&&!windowRef.isDestroyed())windowRef.setProgressBar(Math.min(.99,Number(match[1])/1e6/remaining));
    const frame=/^frame=\s*(\d+)$/.exec(line);
    if(hardware&&frame&&+frame[1]>0&&sent>0)active.hardwareMode="vaapi";
    const speed=/^speed=\s*([0-9.]+)x$/.exec(line);if(speed)active.decodeSpeed=Number(speed[1]);
   }
  });
  const finish=code=>{
   if(finished)return;finished=true;if(timer)clearInterval(timer);removeStyledWork();
   if(session!==active||res.destroyed||res.writableEnded)return;
   const hwError=hardware&&/vaapi|hwaccel|hardware device|hwdownload|surface|device setup|failed to transfer/i.test(stderrTail);
   if(hardware&&(hwError||code!==0&&!sent&&!watchdog)){
    failedHardware.add(hardware.key);active.hardwareFallback=true;
    if(!sent){active.process=null;launch(null);return;}
    // Bytes already delivered cannot be replaced within the same container.
    // The next player reconnect will select software.
    active.hardwareMode="failed";
   }
   clearConversionProgress();
   if(!res.headersSent)res.writeHead(code===0?200:502,{"Cache-Control":"no-store","Access-Control-Allow-Origin":"null"});
   res.end();
  };
  child.once("error",()=>finish(-1));child.once("close",finish);
  }
  res.on("close",()=>{try{active.process?.kill("SIGTERM");}catch(_){}});
  active.response=res;launch(active.hardware);
}
async function loopback() {
  if(server)return server.address().port;
  server=http.createServer(serve);
  try {
    await new Promise((resolve,reject)=>{
      server.once("error",reject);
      server.listen(0,BIND_ADDRESS,()=>{
        server.removeListener("error",reject);
        resolve();
      });
    });
  }catch(error){server.close();server=null;throw error;}
  return server.address().port;
}
// Decoded surround, not IEC 61937/HDMI compressed bitstream passthrough.
// Keep the established stereo stream path for network and disc sessions.
// Restrict preservation to standard speaker layouts supported by the output
// encoders; unfamiliar layouts keep the existing stereo compatibility path.
function audioOutputPlan(track,format,network=false,dvd=false){
  const count=Number(track?.channels),layout=String(track?.layout||"");
  let channels=2;
  if(!network&&!dvd){
    if(count===6&&["5.1","5.1(side)"].includes(layout))channels=6;
    else if(count===8&&layout==="7.1")channels=format==="webm"?8:6;
  }
  const bitrate=channels===8?384:channels===6?384:160;
  const args=format==="webm"?["-c:a","libopus","-b:a",bitrate+"k","-ac",String(channels),...(channels>2?["-mapping_family","1"]:[])]:
    ["-c:a","aac","-ac",String(channels),"-b:a",bitrate+"k"];
  return {channels,args};
}

const deinterlaceModes=["off","auto","on","auto-bob","on-bob","on-yadif","on-yadif-bob","on-bob-tff","on-bob-bff"];
function deinterlacePlan(mode,info,frameStep=false){
  if(!info.hasVideo||!deinterlaceModes.includes(mode)||mode==="off")return null;
  const auto=mode.startsWith("auto");
  if(auto&&!["tt","bb","tb","bt"].includes(info.fieldOrder))return null;
  const algorithm=mode.includes("yadif")?"yadif":"bwdif";
  const doubleRate=mode.includes("bob")&&!frameStep;
  const parity=mode.endsWith("-tff")?"tff":mode.endsWith("-bff")?"bff":"auto";
  return {algorithm,doubleRate,expression:algorithm+":mode="+(doubleRate?"send_field":"send_frame")+":parity="+parity+":deint="+(auto?"interlaced":"all")};
}

const hdrModes=["off","auto","hable","mobius","reinhard","gamma","linear","clip","hdr-full","sdr709-limited","sdr709-full"];
let hdrCapability=null;
function sdrColourPlan(info,mode){
 if(!info.hasVideo||info.hdr||!["sdr709-limited","sdr709-full"].includes(mode))return null;
 const primaries=["bt709","bt470bg","smpte170m","smpte240m","bt2020","smpte432"];
 const transfers=["bt709","smpte170m","smpte240m","iec61966-2-1","bt2020-10","bt2020-12"];
 const matrices=["bt709","bt470bg","smpte170m","smpte240m","bt2020nc"];
 if(!primaries.includes(info.colorPrimaries)||!transfers.includes(info.colorTransfer)||!matrices.includes(info.colorSpace)||!["tv","pc"].includes(info.colorRange))return null;
 const range=mode==="sdr709-full"?"pc":"tv";
 return {mode,range,expression:"zscale=pin="+info.colorPrimaries+":tin="+info.colorTransfer+":min="+info.colorSpace+":rin="+info.colorRange+":p=bt709:t=bt709:m=bt709:r="+range+",format=yuv420p"};
}
let colourCapability=null;
async function colourFilterAvailable(){
 if(!colourCapability)colourCapability=processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000).then(list=>/\bzscale\s+V->V\b/.test(list)).catch(()=>false);
 return colourCapability;
}
function hdrFilterPlan(info,mode){
 if(!info.hasVideo||!["PQ","HLG"].includes(info.hdr)||!["auto","hable","mobius","reinhard","gamma","linear","clip","hdr-full"].includes(mode))return null;
 // Only infer missing matrix/primaries for tagged BT.2020 HDR, never for SDR.
 if(info.colorPrimaries!=="bt2020"||!["bt2020nc","bt2020c"].includes(info.colorSpace))return null;
 const curve=mode==="auto"||mode==="hdr-full"?"mobius":mode,range=mode==="hdr-full"?"pc":"tv";
 const transfer=info.hdr==="PQ"?"smpte2084":"arib-std-b67";
 if(info.colorTransfer&&info.colorTransfer!==transfer)return null;
 const inputRange=["tv","pc"].includes(info.colorRange)?":rin="+info.colorRange:"";
 return {curve,range,expression:"zscale=pin=bt2020:tin="+transfer+":min="+info.colorSpace+inputRange+":t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap="+curve+",zscale=t=bt709:m=bt709:r="+range+",format=yuv420p"};
}
async function hdrFiltersAvailable(){
 if(!hdrCapability)hdrCapability=processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000).then(list=>/\bzscale\s+V->V\b/.test(list)&&/\btonemap\s+V->V\b/.test(list)).catch(()=>false);
 return hdrCapability;
}
const restorationModes=["off","denoise-light","denoise-strong","deband","archive"];
const restorationFilters={
 "denoise-light":[["hqdn3d","hqdn3d=1.5:1.2:3:2.4"]],
 "denoise-strong":[["hqdn3d","hqdn3d=3:2.25:6:4.5"]],
 "deband":[["deband","deband=1thr=0.015:2thr=0.015:3thr=0.015:range=12"]],
 "archive":[["hqdn3d","hqdn3d=2:1.5:4:3"],["deband","deband=1thr=0.012:2thr=0.012:3thr=0.012:range=12"]]
};
let restorationCapability=null;
function restorationPlan(info,mode,available){
 if(!info.hasVideo||!Object.hasOwn(restorationFilters,mode))return null;
 const plan=restorationFilters[mode];
 if(!plan.every(([name])=>available.includes(name)))return null;
 return {mode,filters:plan.map(([,expression])=>expression)};
}
async function restorationAvailable(){
 if(!restorationCapability)restorationCapability=processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000).then(list=>["hqdn3d","deband"].filter(name=>new RegExp("\\b"+name+"\\s+V->V\\b").test(list))).catch(()=>[]);
 return restorationCapability;
}
const spatialModes=["off","360","sbs-left","sbs-right","sbs-anaglyph","tb-left","tb-right","tb-anaglyph"];
let spatialCapability=null;
function spatialPlan(info,options,available){
 if(!info.hasVideo||!options||!spatialModes.includes(options.mode)||options.mode==="off")return null;
 const mode=options.mode;
 if(mode==="360"){
  if(!available.includes("v360"))return null;
  const bounded=(n,min,max,fallback)=>typeof n==="number"&&Number.isFinite(n)?Math.round(Math.min(max,Math.max(min,n))):fallback;
  const yaw=bounded(options.yaw,-180,180,0),pitch=bounded(options.pitch,-85,85,0),fov=bounded(options.fov,40,120,90);
  return {mode,expression:"v360=input=equirect:output=flat:w=1280:h=720:yaw="+yaw+":pitch="+pitch+":h_fov="+fov+",setsar=1"};
 }
 if(!available.includes("stereo3d"))return null;
 const input=mode.startsWith("sbs-")?"sbsl":"abl",output=mode.endsWith("-left")?"ml":mode.endsWith("-right")?"mr":"arcd";
 return {mode,expression:"stereo3d="+input+":"+output};
}
async function spatialAvailable(){
 if(!spatialCapability)spatialCapability=processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000).then(list=>["v360","stereo3d"].filter(name=>new RegExp("\\b"+name+"\\s+V->V\\b").test(list))).catch(()=>[]);
 return spatialCapability;
}
async function start(localPath,offset=0,format="auto",audioIndex=0,frameStep=false,deinterlace="off",smoothing="off",subtitleIndex=-1,hardwareEnabled=true,hdrMode="off",restorationMode="off",spatialOptions=null,audioAdvanceMs=0,styledOptions=null,videoIndex=0) {
  const original=await probe(localPath);
  const ordinal=Number(videoIndex);
  if(!Number.isInteger(ordinal)||ordinal<0||ordinal>=Math.max(1,original.videoTracks?.length||0))throw Error("Invalid video track selection");
  const selectedVideo=original.videoTracks?.[ordinal];
  const info=ordinal===0||!selectedVideo?original:{
    ...original,videoStreamIndex:selectedVideo.streamIndex,videoCodec:selectedVideo.codec,
    videoPixelFormat:selectedVideo.pixelFormat,width:selectedVideo.width,height:selectedVideo.height,
    colorTransfer:selectedVideo.colorTransfer,colorPrimaries:selectedVideo.colorPrimaries,
    colorSpace:selectedVideo.colorSpace,colorRange:selectedVideo.colorRange,
    fieldOrder:selectedVideo.fieldOrder,sourceFps:selectedVideo.sourceFps,
    hdr:selectedVideo.hdr,hdrMetadata:selectedVideo.hdrMetadata
  };
  const available=await status();
  const dvd=isDVD(localPath)?localPath:null;
  const network=isNetwork(localPath);
  const transport=network?require("./library-host.cjs").networkTransport(localPath.token):null;
  const target=network?await require("./library-host.cjs").resolveNetworkMedia(localPath.token):dvd?(verifyDVD(dvd),discInput(dvd)):selectedFile(localPath);
  const sequence=!network&&!dvd?sequencePlan(target):null;
  if(ordinal!==0&&(network||dvd||sequence))throw Error("Alternate video tracks require a local regular video");
  const audioAdvance=!network&&!dvd&&!sequence&&info.hasAudio&&info.hasVideo?Math.max(0,Math.min(5000,Math.round(Number(audioAdvanceMs)||0)))/1000:0;
  let bitmapSubtitle=null,styledSubtitle=null,liveTeletext=null;
  const styledTrack=info.subtitleTracks[subtitleIndex];
  if(subtitleIndex===-2||(!network&&!dvd&&/^(ass|ssa)$/i.test(styledTrack?.codec||""))){
    if(network||dvd||sequence||!info.hasVideo)throw Error("Authored subtitles require a local video file");
    const external=subtitleIndex===-2;
    const source=external?selectedFile(styledOptions?.external):target;
    if(external&&!/\.(ass|ssa)$/i.test(source))throw Error("Select an ASS or SSA subtitle file");
    const filters=await processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000);
    if(!/\bsubtitles\s+V->V\b/.test(filters))throw Error("Included decoder does not have the libass subtitle filter");
    const d=Number(styledOptions?.delay),r=Number(styledOptions?.rate);
    styledSubtitle={source,ordinal:external?0:subtitleIndex,delay:Number.isFinite(d)?Math.max(-30,Math.min(30,d)):0,rate:Number.isFinite(r)&&r>=.5&&r<=2?r:1};
  }else if(subtitleIndex!==-1){
    const track=info.subtitleTracks[subtitleIndex];
    const decoder=nativeBitmapDecoder(track?.codec,network);
    if(!info.hasVideo||!Number.isInteger(subtitleIndex)||!decoder||!Number.isInteger(track.streamIndex)||track.streamIndex<0)throw Error("Unsupported bitmap subtitle selection");
    const decoders=await processOutput(binary("ffmpeg"),["-hide_banner","-decoders"],8000);
    if(!decoders.split("\n").some(line=>line.trim().split(/\s+/)[1]===decoder))throw Error("Bundled "+decoder+" subtitle decoder unavailable");
    if(track.codec==="dvb_teletext")liveTeletext={ordinal:subtitleIndex,page:teletextPage(styledOptions?.teletextPage)};
    bitmapSubtitle=track.streamIndex;
  }
  const chosen=Number(audioIndex);
  const audioOrdinal=Number.isInteger(chosen)&&chosen>=0 &&
    chosen<info.audioTracks.length ? chosen:0;
  let position=Math.max(0,Math.min(
    Number.isFinite(Number(offset))?Number(offset):0,
    info.duration===null?24*60*60:Math.max(0,info.duration-(sequence?1/sequence.fps:frameStep===true?0.001:0.5))));
  if(sequence)position=sequenceInput(sequence,position).position;
  const fieldPlan=deinterlacePlan(deinterlace,info,frameStep);
  const filterMode=fieldPlan?deinterlace:null;
  if(fieldPlan){
    if(!deinterlaceCapability)deinterlaceCapability=processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000)
      .then(filters=>({bwdif:/\bbwdif\s+V->V\b/.test(filters),yadif:/\byadif\s+V->V\b/.test(filters)})).catch(error=>{deinterlaceCapability=null;throw error;});
    const supported=await deinterlaceCapability;
    if(!supported[fieldPlan.algorithm]){
      const alternate=fieldPlan.algorithm==="bwdif"?"yadif":"bwdif";
      if(!supported[alternate])throw Error("Bundled decoder does not include a supported deinterlacing filter");
      fieldPlan.expression=alternate+fieldPlan.expression.slice(fieldPlan.algorithm.length);
      fieldPlan.algorithm=alternate;
    }
  }
  // NTSC-derived fractional frame rates require rational FFmpeg expressions,
  // not decimal shorthand that slowly drifts on long programmes.
  const fractionalTargets={"23.976":{fps:24000/1001,rate:"24000/1001"},
    "29.97":{fps:30000/1001,rate:"30000/1001"},
    "59.94":{fps:60000/1001,rate:"60000/1001"}};
  const fractional=fractionalTargets[smoothing]||null;
  const targetFps=fractional?fractional.fps:
    smoothing==="auto"?(!network&&info.autoSmoothing?60:0):
    [24,25,30,50,60,120].includes(Number(smoothing))?Number(smoothing):0;
  const targetFilterRate=fractional?.rate||String(targetFps);
  const fpsTolerance=fractional?0.002:0.5;
  const effectiveFps=info.sourceFps*(fieldPlan?.doubleRate?2:1);
  const smoothFps=info.hasVideo&&!frameStep&&targetFps&&effectiveFps&&effectiveFps<targetFps-fpsTolerance?targetFps:0;
  // Lower output frame rates use timestamp-aware decimation, never interpolation.
  // This preserves programme duration and audio sync (not slow-motion playback).
  const cadenceFps=info.hasVideo&&!frameStep&&targetFps&&effectiveFps&&effectiveFps>targetFps+fpsTolerance?targetFps:0;
  if(smoothFps){
    if(!smoothingCapability)smoothingCapability=processOutput(binary("ffmpeg"),["-hide_banner","-filters"],8000)
      .then(filters=>/\bminterpolate\s+V->V\b/.test(filters)).catch(error=>{smoothingCapability=null;throw error;});
    if(!await smoothingCapability)throw Error("Bundled decoder does not include the motion interpolation filter");
  }
  const hdrRequested=hdrFilterPlan(info,hdrMode);
  const hdrPlan=hdrRequested&&await hdrFiltersAvailable()?hdrRequested:null;
  const hdrUnavailable=!!info.hdr&&["auto","hable","mobius","reinhard","gamma","linear","clip","hdr-full"].includes(hdrMode)&&!hdrPlan;
  const colourRequested=sdrColourPlan(info,hdrMode);
  const colourPlan=colourRequested&&await colourFilterAvailable()?colourRequested:null;
  const colourUnavailable=info.hasVideo&&hdrMode.startsWith("sdr709-")&&!colourPlan;
  const restoration=info.hasVideo&&restorationMode!=="off"?restorationPlan(info,restorationMode,await restorationAvailable()):null;
  const restorationUnavailable=info.hasVideo&&restorationMode!=="off"&&!restoration;
  const spatialRequested=info.hasVideo&&spatialOptions&&spatialModes.includes(spatialOptions.mode)&&spatialOptions.mode!=="off";
  const spatial=spatialRequested?spatialPlan(info,spatialOptions,await spatialAvailable()):null;
  const spatialUnavailable=!!spatialRequested&&!spatial;
  const copyVideo=!dvd&&bitmapSubtitle===null&&!styledSubtitle&&!filterMode&&!smoothFps&&!cadenceFps&&!hdrPlan&&!colourPlan&&!restoration&&!spatial&&info.videoCodec==="h264"&&/^(yuv420p|yuvj420p)$/.test(info.videoPixelFormat)&&position===0;
  const selectedFormat=chooseOutput(available,format,copyVideo,!info.hasVideo);
  const hardware=await hardwarePlan(info,hardwareEnabled&&bitmapSubtitle===null&&!styledSubtitle&&!hdrPlan&&!colourPlan&&!restoration&&!spatial,selectedFormat==="mp4"&&copyVideo,network,frameStep);
  const audioTrack=info.audioTracks[audioOrdinal];
  const audioOutput=audioOutputPlan(audioTrack,selectedFormat,network,Boolean(dvd));
  const copyAudio=network&&selectedFormat==="mp4"&&audioTrack?.codec==="aac"&&audioTrack.profile==="LC"&&audioTrack.channels===2&&[44100,48000].includes(audioTrack.sampleRate);
  const port=await loopback();
  cancelStream();
  const token=crypto.randomBytes(24).toString("hex");
  session={token,path:target,sequence,dvd,network,transport,rtspOptions:transport==="rtsp"?require("./library-host.cjs").rtspOptions(localPath.token):null,networkToken:network?localPath.token:null,position,duration:info.duration,format:selectedFormat,hardware,hardwareMode:hardware?"vaapi-pending":selectedFormat==="mp4"&&copyVideo?"copy":"software",hardwareFallback:false,decoderStalled:false,decodeSpeed:null,
    encoder:available.h264Encoder,audioOrdinal,audioAdvance,hasVideo:info.hasVideo,hasAudio:info.hasAudio,videoStreamIndex:info.videoStreamIndex,videoOrdinal:ordinal,
    copyVideo:selectedFormat==="mp4"&&copyVideo,copyAudio,audioOutput,deinterlace:filterMode,deinterlaceFilter:fieldPlan?.expression||null,smoothing:smoothFps,smoothingFilterRate:smoothFps?targetFilterRate:null,cadenceFps,cadenceFilterRate:cadenceFps?targetFilterRate:null,bitmapSubtitle,styledSubtitle,liveTeletext,hdrPlan,colourPlan,restoration,spatial,
    process:null,response:null};
  return {...info,position,format:selectedFormat,deinterlace:filterMode||"off",smoothing:smoothFps||cadenceFps,frameRateProcessing:smoothFps?"interpolation":cadenceFps?"cadence":"off",hdrToneMapping:hdrPlan?.curve||"off",hdrUnavailable,colourMode:colourPlan?.mode||"off",colourUnavailable,restorationMode:restoration?.mode||"off",restorationUnavailable,spatialMode:spatial?.mode||"off",spatialUnavailable,
    selectedVideoTrack:ordinal,copyVideo:session.copyVideo,copyAudio:session.copyAudio,outputAudioChannels:info.hasAudio?audioOutput.channels:0,
    url:"http://"+BIND_ADDRESS+":"+port+"/media/"+token};
}
// Independent outbound media transmission. Local playback and Jellyfin are unchanged.
let broadcast=null;
const broadcastChannels=new Map();
const activeBroadcast=job=>!!job&&(["scheduled","starting","waiting","sending","stopping"].includes(job.phase)||Boolean(job.repeatDays&&job.scheduleTimer));
const ownsBroadcast=job=>job.id?broadcastChannels.get(job.id)===job:broadcast===job;
const allBroadcasts=()=>[broadcast,...broadcastChannels.values()].filter(Boolean);
const sameDestination=(a,b)=>a.protocol===b.protocol&&a.host===b.host&&a.port===b.port&&(a.protocol!=="rtsp"||a.route===b.route);
function reserveBroadcast(destination,except=null){
 const active=allBroadcasts().filter(j=>j!==except&&activeBroadcast(j));
 if(active.length>=4)throw Error("Four broadcast channels maximum");
 if(active.some(j=>sameDestination(j.destination,destination)))throw Error("Destination already in use");
}
function newBroadcast(destination,extra={}){return {destination,phase:"starting",seconds:0,duration:null,speed:null,error:null,child:null,...extra};}
function broadcastDestination(options){
 const protocol=options?.protocol,host=String(options?.host||"").trim(),port=Number(options?.port);
 if(!["udp","rtp","http","rtsp"].includes(protocol)||!Number.isInteger(port)||port<1||port>65535)throw Error("Enter a valid IPv4 destination and port");
 if(protocol==="http"){
  const interfaces=Object.values(os.networkInterfaces()).flat().filter(x=>x&&(x.family==="IPv4"||x.family===4)&&!x.internal);
  const bind=host&&host!=="auto"?host:interfaces.find(x=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))?.address||interfaces[0]?.address;
  if(!bind||require("node:net").isIP(bind)!==4||!interfaces.some(x=>x.address===bind))throw Error("Choose a local IPv4 interface");
  const route="/stream/"+crypto.randomBytes(16).toString("hex")+".ts";
  return {protocol,host:bind,port,route,url:"pipe:1",receiver:"http://"+bind+":"+port+route,muxer:"mpegts"};
 }
 if(require("node:net").isIP(host)!==4)throw Error("Enter a valid IPv4 destination and port");
 if(protocol==="rtsp"){
  const route=String(options?.route||"/kinehall").trim();
  if(!/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(route)||route.length>128)throw Error("Invalid RTSP publishing path");
  const first=Number(host.split(".")[0]);if(first===0||first>=224)throw Error("Invalid RTSP server");
  const url="rtsp://"+host+":"+port+route;return {protocol,host,port,url,receiver:url,muxer:"rtsp",route};
 }
 const first=Number(host.split(".")[0]);
 if(first===0||first>=240)throw Error("Invalid destination");
 if(protocol==="rtp"&&port%2)throw Error("RTP requires an even port");
 return {protocol,host,port,url:protocol+"://"+host+":"+port+(protocol==="udp"?"?pkt_size=1316":""),
  receiver:protocol+"://@"+(first>=224?host:"")+":"+port,muxer:protocol==="udp"?"mpegts":"rtp_mpegts"};
}
function broadcastSnapshot(job=broadcast){
 if(!job)return {phase:"idle"};
 const {phase,destination,seconds,duration,speed,error}=job;
 return {phase,protocol:destination.protocol,host:destination.host,port:destination.port,receiver:destination.receiver,seconds,duration,speed,error,connections:job.httpClients?.size||0,totalConnections:job.totalConnections||0,bytes:job.bytes||0,failures:job.failures||0,id:job.id||"",name:job.name||"",source:job.sourceLabel||"",startAt:job.startAt||0,stopAt:job.stopAt||0,repeatDays:job.repeatDays||0,playlistCount:job.playlist?.length||1,playlistIndex:(job.playlistIndex||0)+1};
}
function stopBroadcast(job=broadcast,keepSchedule=false){
 if(!activeBroadcast(job)||job.phase==="stopping")return broadcastSnapshot(job);
 if(!keepSchedule){clearInterval(job.scheduleTimer);job.scheduleTimer=null;job.repeatDays=0;}
 job.phase="stopping";
 closeBroadcastHTTP(job);
 job.pipelineCancel?.();
 if(job.child){
  const stoppingChild=job.child;
  try{stoppingChild.kill("SIGTERM");}catch(_){}
  const timer=setTimeout(()=>{if(job.child===stoppingChild&&stoppingChild.exitCode===null)try{stoppingChild.kill("SIGKILL");}catch(_){}},2500);timer.unref();
 }else job.phase="stopped";
 return broadcastSnapshot(job);
}
function stopAllBroadcasts(){for(const job of allBroadcasts())stopBroadcast(job);broadcastChannels.clear();}
function listBroadcasts(){return [...broadcastChannels.values()].map(job=>broadcastSnapshot(job));}
// Durable future windows for explicitly scheduled channels only.
const broadcastSchedulePath=()=>path.join(app.getPath("userData"),"broadcast-schedules-v1.json");
const broadcastIdentity=stat=>({dev:stat.dev,ino:stat.ino,size:stat.size,mtimeMs:stat.mtimeMs});
const sameBroadcastIdentity=(a,b)=>a&&b&&["dev","ino","size","mtimeMs"].every(k=>Number.isFinite(a[k])&&a[k]===b[k]);
// Metadata budgets replace fixed file-count limits.
const MAX_BROADCAST_PLAYLIST_BYTES=2*1024*1024;
const MAX_BROADCAST_SCHEDULE_BYTES=48*1024*1024;
function broadcastEntryBytes(entry){
 return Buffer.byteLength(JSON.stringify({source:entry.source,identity:broadcastIdentity(entry.identity)}),"utf8")+1;
}
function checkBroadcastPlaylistBudget(bytes){
 if(bytes>MAX_BROADCAST_PLAYLIST_BYTES)throw Error("Broadcast playlist metadata exceeds available budget");
}
function validBroadcastPath(file){
 return typeof file==="string"&&file.length>0&&file.length<=4096&&path.isAbsolute(file)&&!file.includes("\0");
}
async function inspectBroadcastPlaylist(files,stillOpen=()=>true){
 if(!Array.isArray(files)||!files.length)throw Error("Select local media files");
 const playlist=[];let bytes=2;
 for(const file of files){
  if(!stillOpen())throw Error("Player closed");
  if(!validBroadcastPath(file))throw Error("Invalid local media selection");
  const source=await fs.promises.realpath(file),identity=await fs.promises.stat(source);
  if(!validBroadcastPath(source)||!identity.isFile())throw Error("Local media unavailable");
  const entry={source,identity};bytes+=broadcastEntryBytes(entry);checkBroadcastPlaylistBudget(bytes);
  playlist.push(entry);
 }
 if(!stillOpen())throw Error("Player closed");
 return playlist;
}
function recoverBroadcastPlaylist(row){
 const entries=row.playlist===undefined?[{source:row.source,identity:row.identity}]:row.playlist;
 if(!Array.isArray(entries)||!entries.length)throw Error("Invalid saved playlist");
 let bytes=2;
 const playlist=entries.map(entry=>{
  if(!entry||!validBroadcastPath(entry.source)||!sameBroadcastIdentity(entry.identity,entry.identity))throw Error("Invalid saved playlist entry");
  bytes+=broadcastEntryBytes(entry);checkBroadcastPlaylistBudget(bytes);
  return {source:entry.source,identity:broadcastIdentity(entry.identity)};
 });
 // Later files are checked before playback, avoiding a startup disk scan.
 const first=playlist[0],source=fs.realpathSync(first.source),identity=fs.statSync(source);
 if(source!==first.source||!identity.isFile()||!sameBroadcastIdentity(first.identity,broadcastIdentity(identity)))throw Error("Selected media changed");
 first.identity=identity;
 return playlist;
}
function resetBroadcastPlaylist(job){
 job.playlistIndex=0;job.sourceLabel=path.basename(job.playlist[0].source);
 job.seconds=0;job.duration=null;job.speed=null;job.error=null;
}
function advanceBroadcastPlaylist(job,now){
 if(!job.playlist||job.playlistIndex+1>=job.playlist.length||job.stopAt&&now>=job.stopAt)return false;
 job.playlistIndex++;job.sourceLabel=path.basename(job.playlist[job.playlistIndex].source);
 job.seconds=0;job.duration=null;job.speed=null;job.error=null;job.phase="scheduled";
 return true;
}
function recoveryWindow(row,now){
 const {startAt,stopAt,repeatDays}=row;
 if(!Number.isSafeInteger(startAt)||startAt<=0||!Number.isSafeInteger(stopAt)||stopAt<0||![0,1,7].includes(repeatDays))throw Error("Invalid saved broadcast window");
 if(stopAt&&stopAt<=startAt)throw Error("Invalid saved stop date");
 if(repeatDays&&(!stopAt||stopAt>=shiftBroadcastDate(startAt,repeatDays)))throw Error("Invalid saved recurrence");
 if(startAt>now)return {startAt,stopAt};
 // Restore still-open explicit windows from the beginning of their playlist.
 // Unbounded past one-shot jobs are not automatically restarted.
 if(stopAt>now)return {startAt,stopAt};
 if(!repeatDays)return null;
 let start=startAt,stop=stopAt,attempts=0;
 while(stop<=now&&attempts++<4000){start=shiftBroadcastDate(start,repeatDays);stop=shiftBroadcastDate(stop,repeatDays);}
 if(!Number.isFinite(start)||!Number.isFinite(stop)||stop<=now||stop<=start)throw Error("Invalid recurring schedule");
 return {startAt:start,stopAt:stop};
}
function saveBroadcastSchedules(exclude=null){
 const file=broadcastSchedulePath(),temp=file+"."+crypto.randomBytes(8).toString("hex")+".tmp";
 const records=[...broadcastChannels.values()].filter(job=>job!==exclude&&job.savedSchedule).map(job=>({...job.savedSchedule,startAt:job.startAt,stopAt:job.stopAt,repeatDays:job.repeatDays}));
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
 try{
  const data=JSON.stringify({version:1,records});
  if(Buffer.byteLength(data,"utf8")>MAX_BROADCAST_SCHEDULE_BYTES)throw Error("Saved broadcast schedule metadata exceeds available budget");
  fs.writeFileSync(temp,data,{mode:0o600,flag:"wx"});
  fs.renameSync(temp,file);
 }finally{try{fs.unlinkSync(temp);}catch(_){}}
}
function restoreBroadcastSchedules(){
 let rows;
 try{
  const file=broadcastSchedulePath();
  if(fs.statSync(file).size>MAX_BROADCAST_SCHEDULE_BYTES)throw Error("Oversized broadcast schedule file");
  const data=JSON.parse(fs.readFileSync(file,"utf8"));
  if(data.version!==1||!Array.isArray(data.records)||data.records.length>20)throw Error("Invalid broadcast schedule file");
  rows=data.records;
 }catch(error){if(error.code!=="ENOENT")console.warn("DK Kinehall: unable to read broadcast schedules",error.message);return;}
 for(const row of rows){
  try{
   if(!row||typeof row.id!=="string"||!/^[a-f0-9]{32}$/.test(row.id)||broadcastChannels.has(row.id)||typeof row.name!=="string"||!row.name.trim()||row.name.length>64)throw Error("Invalid saved broadcast");
   const window=recoveryWindow(row,Date.now());if(!window)continue;
   const options=row.options;
   if(!options||typeof options!=="object")throw Error("Invalid saved broadcast options");
   const playlist=recoverBroadcastPlaylist(row),{source,identity}=playlist[0];
   const destination=broadcastDestination(options);
   if(destination.protocol==="http"&&typeof row.httpRoute==="string"&&/^\/stream\/[a-f0-9]{32}\.ts$/.test(row.httpRoute)){
    destination.route=row.httpRoute;destination.receiver="http://"+destination.host+":"+destination.port+destination.route;
   }
   reserveBroadcast(destination);
   const job=newBroadcast(destination,{id:row.id,name:row.name,sourceLabel:path.basename(source),...window,repeatDays:row.repeatDays,phase:"scheduled",savedSchedule:row,playlist,playlistIndex:0});
   broadcastChannels.set(job.id,job);
   armBroadcastChannel(job,source,options,identity);
  }catch(error){console.warn("DK Kinehall: skipped saved broadcast",error.message);}
 }
}
function manageBroadcast(id,action){
 const job=broadcastChannels.get(String(id));
 if(!job)throw Error("Unknown broadcast channel");
 if(action==="stop"){
  if(job.savedSchedule){saveBroadcastSchedules(job);job.savedSchedule=null;}
  job.repeatDays=0;clearInterval(job.scheduleTimer);job.scheduleTimer=null;stopBroadcast(job);
 }
 else if(action==="remove"){if(activeBroadcast(job))throw Error("Stop the channel first");if(job.savedSchedule)saveBroadcastSchedules(job);clearInterval(job.scheduleTimer);broadcastChannels.delete(job.id);}
 else throw Error("Invalid broadcast command");
 return listBroadcasts();
}
function shiftBroadcastDate(at,days){
 const date=new Date(at);date.setDate(date.getDate()+days);return date.getTime();
}
function advanceBroadcastWindow(startAt,stopAt,days,now){
 // Skip completed/missed windows rather than replaying their streams.
 let attempts=0;
 while(startAt<=now&&attempts++<4000){
  startAt=shiftBroadcastDate(startAt,days);stopAt=shiftBroadcastDate(stopAt,days);
 }
 if(startAt<=now||!Number.isFinite(startAt)||!Number.isFinite(stopAt)||stopAt<=startAt)throw Error("Invalid recurring schedule");
 return {startAt,stopAt};
}
function armBroadcastChannel(job,source,options,identity){
 const tick=()=>{
  if(!ownsBroadcast(job)){clearInterval(job.scheduleTimer);job.scheduleTimer=null;return;}
  const time=Date.now();
  if(["finished","error","stopped"].includes(job.phase)){
   if(!job.repeatDays){clearInterval(job.scheduleTimer);job.scheduleTimer=null;return;}
   try{Object.assign(job,advanceBroadcastWindow(job.startAt,job.stopAt,job.repeatDays,time));}
   catch(_){clearInterval(job.scheduleTimer);job.scheduleTimer=null;job.phase="error";return;}
   job.phase="scheduled";resetBroadcastPlaylist(job);
   if(job.savedSchedule)try{saveBroadcastSchedules();}catch(error){console.warn("DK broadcast schedule update:",error.message);}
   return;
  }
  if(job.phase==="stopping")return;
  if(job.stopAt&&time>=job.stopAt){
   stopBroadcast(job,Boolean(job.repeatDays));return;
  }
  if(job.phase!=="scheduled"||job.startAt>time)return;
  job.phase="starting";
  const entry=job.playlist[job.playlistIndex];
  const itemOptions=job.playlistIndex===0?options:{...options,offset:0,audioIndex:-1};
  if(job.playlist.length>1)void startContinuousBroadcast(job,options).catch(()=>{});
  else void runBroadcast(job,entry.source,itemOptions,entry.identity).catch(()=>{});
 };
 job.scheduleTimer=setInterval(tick,500);job.scheduleTimer.unref();tick();
}
async function createBroadcastChannel(localPath,options,extraFiles=[],stillOpen=()=>true){
 if(broadcastChannels.size>=20)throw Error("Remove an old channel first");
 const name=String(options?.name||"").trim().slice(0,64);
 if(!name)throw Error("Enter a channel name");
 const now=Date.now(),startAt=Number(options?.startAt)||0,stopAt=Number(options?.stopAt)||0,repeatDays=Number(options?.repeatDays)||0;
 if(![0,1,7].includes(repeatDays))throw Error("Invalid recurrence");
 if(startAt&&(!Number.isSafeInteger(startAt)||startAt<now-60000||startAt>now+30*86400000))throw Error("Invalid start date");
 if(stopAt&&(!Number.isSafeInteger(stopAt)||stopAt<=Math.max(now,startAt)||stopAt>now+30*86400000))throw Error("Invalid stop date");
 if(repeatDays&&(!startAt||!stopAt||stopAt>=shiftBroadcastDate(startAt,repeatDays)))throw Error("Recurring channels need a start and a stop before the next occurrence");
 const destination=broadcastDestination(options);
 reserveBroadcast(destination);
 const playlist=await inspectBroadcastPlaylist([localPath,...extraFiles],stillOpen),{source,identity}=playlist[0];
 if(!stillOpen())throw Error("Player closed");
 if(broadcastChannels.size>=20)throw Error("Remove an old channel first");
 reserveBroadcast(destination);
 if(stopAt&&stopAt<=Date.now())throw Error("Broadcast window expired during preparation");
 const job=newBroadcast(destination,{id:crypto.randomBytes(16).toString("hex"),name,sourceLabel:path.basename(source),startAt,stopAt,repeatDays,phase:"scheduled",playlist,playlistIndex:0});
 broadcastChannels.set(job.id,job);
 if(startAt){
  job.savedSchedule={id:job.id,name,source,identity:broadcastIdentity(identity),playlist:playlist.map(entry=>({source:entry.source,identity:broadcastIdentity(entry.identity)})),options:{protocol:destination.protocol,host:options.host,port:destination.port,route:destination.route,offset:Number.isFinite(options.offset)?options.offset:0,audioIndex:Number.isInteger(options.audioIndex)?options.audioIndex:-1},httpRoute:destination.protocol==="http"?destination.route:null};
  try{saveBroadcastSchedules();}catch(error){broadcastChannels.delete(job.id);throw Error("Unable to save broadcast schedule: "+error.message);}
 }
 armBroadcastChannel(job,source,options,identity);
 return listBroadcasts();
}
function closeBroadcastHTTP(job){
 const listener=job.httpServer;job.httpServer=null;
 for(const client of job.httpClients||[]){client.cancelled=true;client.cancel?.();client.res.destroy();if(client.child)try{client.child.kill("SIGKILL");}catch(_){}}
 job.httpClients?.clear();
 if(listener)try{listener.close();listener.closeAllConnections?.();}catch(_){}
}
// Multi-file streams keep a single destination muxer alive. Individual source
// decoders produce uniform H.264/AAC transport segments with cumulative clocks.
function playlistSegmentArgs(info,options,caps,offset){
 if(!info.hasVideo&&!info.hasAudio)throw Error("No playable media");
 if(!caps.h264Encoder||!caps.audioMp4)throw Error("Bundled playlist encoders unavailable");
 if(!Number.isFinite(info.duration)||info.duration<=0)throw Error("Playlist media duration unavailable");
 const at=Math.max(0,Math.min(Number.isFinite(options.offset)?options.offset:0,Math.max(0,info.duration-.05)));
 const duration=info.duration-at;
 const audioIndex=Number.isInteger(options.audioIndex)&&options.audioIndex>=0&&options.audioIndex<info.audioTracks.length?options.audioIndex:Math.max(0,info.audioTracks.findIndex(track=>track.default));
 const args=["-hide_banner","-nostdin","-loglevel","error","-progress","pipe:2","-nostats","-re",...(at?["-ss",String(at)]:[]),"-protocol_whitelist","file,pipe","-i","/proc/self/fd/3"];
 let nextInput=1;
 const video=info.hasVideo?"0:"+info.videoStreamIndex:String(nextInput++)+":v:0";
 if(!info.hasVideo)args.push("-f","lavfi","-i","color=c=black:s=1280x720:r=25");
 const audio=info.hasAudio?"0:a:"+audioIndex:String(nextInput++)+":a:0";
 if(!info.hasAudio)args.push("-f","lavfi","-i","anullsrc=r=48000:cl=stereo");
 args.push("-map",video,"-map",audio,"-sn","-dn","-t",String(duration),"-vf","scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25","-af","aresample=48000:async=1:first_pts=0,apad","-pix_fmt","yuv420p","-c:v",caps.h264Encoder);
 if(caps.h264Encoder==="libopenh264")args.push("-complexity","low","-b:v","2400k");
 else args.push("-preset","ultrafast","-tune","zerolatency","-crf","23");
 args.push("-g","25","-bf","0","-threads","2","-c:a","aac","-ar","48000","-ac","2","-b:a","160k","-muxdelay","0","-muxpreload","0","-output_ts_offset",String(offset),"-mpegts_flags","+resend_headers+initial_discontinuity","-f","mpegts","pipe:1");
 return {args,duration};
}
function playlistMuxArgs(destination){
 const args=["-hide_banner","-nostdin","-loglevel","error","-fflags","+genpts","-dts_delta_threshold","0.5","-probesize","128000","-analyzeduration","1000000","-f","mpegts","-i","pipe:0","-map","0:v:0","-map","0:a:0","-c","copy"];
 if(destination.protocol==="rtsp")args.push("-rtsp_transport","tcp");
 else args.push("-muxdelay","0","-muxpreload","0");
 args.push("-f",destination.muxer,destination.protocol==="http"?"pipe:1":destination.url);
 return args;
}
function nextPlaylistClock(offset,duration,observed){
 return offset+Math.ceil(Math.max(duration,observed)*25)/25+.04;
}
function continuousPlaylist(job,options,caps,onData,onItem,onDone){
 let mux=null,producer=null,cancelled=false,settled=false,allFed=false;
 const live=()=>!cancelled&&!settled&&ownsBroadcast(job)&&["starting","waiting","sending"].includes(job.phase);
 const kill=child=>{if(child&&child.exitCode===null)try{child.kill("SIGKILL");}catch(_){}};
 const finish=(ok,reason)=>{
  if(settled)return;settled=true;kill(producer);kill(mux);onDone(ok,reason);
 };
 const cancel=()=>{cancelled=true;finish(false,"cancelled");};
 const launch=async()=>{
  try{
   if(!live())return cancel();
   mux=spawn(binary("ffmpeg"),playlistMuxArgs(job.destination),{env:codecEnvironment(),stdio:["pipe","pipe","pipe"],windowsHide:true});
   mux.stderr.resume();mux.stdin.on("error",()=>finish(false,"Output pipe closed"));
   mux.once("error",()=>finish(false,"Output could not start"));
   mux.once("close",code=>finish(code===0&&allFed,code===0&&allFed?null:"Output failed"));
   if(onData)onData(mux.stdout);else mux.stdout.resume();
   let offset=0;
   for(let i=0;i<job.playlist.length;i++){
    if(!live())return cancel();
    const entry=job.playlist[i],before=await fs.promises.stat(entry.source);
    if(!before.isFile()||!sameBroadcastIdentity(broadcastIdentity(entry.identity),broadcastIdentity(before)))throw Error("Selected media changed");
    if(!live())return cancel();
    const info=await probe(entry.source);
    if(!live())return cancel();
    const plan=playlistSegmentArgs(info,i===0?options:{offset:0,audioIndex:-1},caps,offset);
    const handle=await fs.promises.open(entry.source,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    let child;
    try{
     const stat=await handle.stat();
     if(!live()){await handle.close().catch(()=>{});return cancel();}
     if(!stat.isFile()||!sameBroadcastIdentity(broadcastIdentity(entry.identity),broadcastIdentity(stat)))throw Error("Selected media changed");
     child=spawn(binary("ffmpeg"),plan.args,{env:codecEnvironment(),stdio:["ignore","pipe","pipe",handle.fd],windowsHide:true});
     producer=child;
    }catch(error){await handle.close().catch(()=>{});throw error;}
    let observed=0,pending="";
    onItem(i,0,plan.duration,offset);
    const completed=new Promise(resolve=>{
     child.once("error",()=>resolve(-1));child.once("close",resolve);
     child.stdout.on("error",()=>finish(false,"Source pipe failed"));
     child.stderr.setEncoding("utf8");child.stderr.on("data",chunk=>{
      pending+=chunk;const lines=pending.split(/\r?\n/);pending=lines.pop().slice(-1024);
      for(const line of lines){const m=/^out_time_us=(\d+)$/.exec(line);if(m){observed=Number(m[1])/1e6;onItem(i,observed,plan.duration,offset);}}
     });
     if(!live()){kill(child);return;}
     child.stdout.pipe(mux.stdin,{end:false});
    });
    await handle.close().catch(()=>{});
    const code=await completed;
    producer=null;
    if(!live())return cancel();
    if(code!==0)throw Error("Playlist source failed");
    offset=nextPlaylistClock(offset,plan.duration,observed);
   }
   allFed=true;mux.stdin.end();
  }catch(error){finish(false,error.message);}
 };
 // Defer startup until the caller has installed cancellation handlers.
 queueMicrotask(()=>void launch());
 return {cancel};
}
async function startContinuousBroadcast(job,options){
 try{
  const caps=await status();
  if(!ownsBroadcast(job)||job.phase!=="starting")return;
  if(!caps.h264Encoder||!caps.audioMp4)throw Error("Bundled playlist encoders unavailable");
  if(job.destination.protocol==="http"){
   await serveContinuousHTTP(job,options,caps);return;
  }
  const pipeline=continuousPlaylist(job,options,caps,null,(i,seconds,duration)=>{
   if(!ownsBroadcast(job)||!["starting","sending"].includes(job.phase))return;
   job.playlistIndex=i;job.sourceLabel=path.basename(job.playlist[i].source);job.seconds=seconds;job.duration=duration;job.phase="sending";
  },(ok,reason)=>{
   job.pipelineCancel=null;
   if(!ownsBroadcast(job))return;
   if(job.phase==="stopping"||reason==="cancelled")job.phase="stopped";
   else if(ok)job.phase="finished";
   else{job.phase="error";job.error="Playlist transmission failed";}
  });
  job.pipelineCancel=pipeline.cancel;
 }catch(error){if(ownsBroadcast(job)&&job.phase==="starting"){closeBroadcastHTTP(job);job.phase="error";job.error="Playlist could not start";}}
}
async function serveContinuousHTTP(job,options,caps){
 job.httpClients=new Set();job.totalConnections=0;job.bytes=0;job.failures=0;
 const listener=http.createServer((req,res)=>{
  if(req.url!==job.destination.route||!["GET","HEAD"].includes(req.method)){res.writeHead(404);res.end();return;}
  if(!ownsBroadcast(job)||!["waiting","sending"].includes(job.phase)){res.writeHead(503);res.end();return;}
  const headers={"Content-Type":"video/mp2t","Cache-Control":"no-store","Accept-Ranges":"none"};
  if(req.method==="HEAD"){res.writeHead(200,headers);res.end();return;}
  if(req.headers.range&&!/^bytes=0-$/.test(req.headers.range)){res.writeHead(416);res.end();return;}
  if(allBroadcasts().reduce((sum,j)=>sum+(j.httpClients?.size||0),0)>=4){res.writeHead(503,{"Retry-After":"3"});res.end();return;}
  const client={res,cancelled:false};job.httpClients.add(client);job.totalConnections++;job.phase="sending";
  let started=false,done=false,timer=null,output=null;
  const cleanup=(ok,reason)=>{
   if(done)return;done=true;clearTimeout(timer);job.httpClients.delete(client);
   if(!ok&&reason!=="cancelled"){job.failures++;job.error="Receiver playlist failed";}
   if(!res.destroyed){if(!started)res.writeHead(503);if(ok||!started)res.end();else res.destroy();}
   if(job.httpServer===listener&&job.phase==="sending"&&!job.httpClients.size)job.phase="waiting";
  };
  const pipeline=continuousPlaylist(job,options,caps,stream=>{
   output=stream;
   stream.on("data",data=>{
    if(done)return;
    if(!started){started=true;clearTimeout(timer);res.writeHead(200,headers);}
    job.bytes+=data.length;if(!res.write(data))stream.pause();
   });
  },(i,seconds,duration)=>{
   if(i>job.playlistIndex||i===job.playlistIndex&&seconds>=job.seconds){job.playlistIndex=i;job.sourceLabel=path.basename(job.playlist[i].source);job.seconds=seconds;job.duration=duration;}
  },cleanup);
  client.cancel=pipeline.cancel;
  res.on("drain",()=>{if(!done)output?.resume();});
  res.once("close",()=>pipeline.cancel());res.setTimeout(30000,()=>pipeline.cancel());
  timer=setTimeout(()=>pipeline.cancel(),30000);
 });
 listener.requestTimeout=10000;listener.headersTimeout=10000;listener.maxConnections=16;
 job.httpServer=listener;
 try{await new Promise((resolve,reject)=>{listener.once("error",reject);listener.listen(job.destination.port,job.destination.host,resolve);});}
 catch(error){closeBroadcastHTTP(job);throw error;}
 listener.on("error",()=>{if(job.httpServer===listener){job.phase="error";job.error="HTTP listener failed";closeBroadcastHTTP(job);}});
 if(!ownsBroadcast(job)||job.phase!=="starting"||job.httpServer!==listener){try{listener.close();}catch(_){}return;}
 job.phase="waiting";
}
async function serveBroadcastHTTP(job,source,args,identity){
 if(!identity.isFile())throw Error("Local media unavailable");
 if(!ownsBroadcast(job)||job.phase!=="starting")return;
 job.httpClients=new Set();job.totalConnections=0;job.bytes=0;job.failures=0;
 const listener=http.createServer(async(req,res)=>{
  if(req.url!==job.destination.route||!["GET","HEAD"].includes(req.method)){res.writeHead(404);res.end();return;}
  if(!["waiting","sending"].includes(job.phase)||!ownsBroadcast(job)){res.writeHead(503);res.end();return;}
  const headers={"Content-Type":"video/mp2t","Cache-Control":"no-store","Accept-Ranges":"none"};
  if(req.method==="HEAD"){res.writeHead(200,headers);res.end();return;}
  if(req.headers.range&&!/^bytes=0-$/.test(req.headers.range)){res.writeHead(416);res.end();return;}
  if(job.httpClients.size>=4||allBroadcasts().reduce((sum,j)=>sum+(j.httpClients?.size||0),0)>=4){res.writeHead(503,{"Retry-After":"3"});res.end();return;}
  const client={res,child:null,cancelled:false,seconds:0};job.httpClients.add(client);job.totalConnections++;job.phase="sending";
  let handle,child,done=false,started=false,timer=null;
  const finish=(code,disconnected=false)=>{
   if(done)return;done=true;clearTimeout(timer);job.httpClients.delete(client);
   if(child&&child.exitCode===null)try{child.kill("SIGKILL");}catch(_){}
   if(!disconnected&&code!==0&&!client.cancelled){job.failures++;job.error="Receiver stream failed; reconnect to retry";}
   if(!res.destroyed){if(!res.headersSent)res.writeHead(503);if(code===0||!started)res.end();else res.destroy();}
   if(job.httpServer===listener&&job.phase==="sending"&&!job.httpClients.size)job.phase="waiting";
  };
  res.once("close",()=>finish(-1,true));
  res.setTimeout(30000,()=>finish(-1,true));
  try{
   handle=await fs.promises.open(source,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
   const st=await handle.stat();
   if(done||client.cancelled||job.httpServer!==listener||!ownsBroadcast(job)||!st.isFile()||st.dev!==identity.dev||st.ino!==identity.ino||st.size!==identity.size||st.mtimeMs!==identity.mtimeMs)throw Error("Media changed");
   const ffargs=args.slice();ffargs[ffargs.indexOf("pipe:1")]="pipe:4";ffargs[ffargs.indexOf("-i")+1]="/proc/self/fd/3";
   child=spawn(binary("ffmpeg"),ffargs,{stdio:["ignore","pipe","pipe",handle.fd,"pipe"],windowsHide:true,env:codecEnvironment()});client.child=child;
   child.stderr.resume();let pending="";
   child.stdio[4].setEncoding("utf8");child.stdio[4].on("data",chunk=>{
    pending+=chunk;const lines=pending.split(/\r?\n/);pending=lines.pop().slice(-1024);
    for(const line of lines){const clock=/^out_time_us=(\d+)$/.exec(line);if(clock){client.seconds=Number(clock[1])/1e6;job.seconds=Math.max(job.seconds,client.seconds);}const speed=/^speed=\s*([0-9.]+)x$/.exec(line);if(speed)job.speed=Number(speed[1]);}
   });
   child.stdout.on("data",data=>{
    if(done)return;
    if(!started){started=true;clearTimeout(timer);res.writeHead(200,headers);}
    job.bytes+=data.length;if(!res.write(data))child.stdout.pause();
   });
   res.on("drain",()=>{if(!done)child.stdout.resume();});
   child.once("error",()=>finish(-1));child.once("close",code=>finish(code));
   timer=setTimeout(()=>finish(-1),30000);
  }catch(_){finish(-1);}finally{if(handle)await handle.close().catch(()=>{});}
 });
 listener.requestTimeout=10000;listener.headersTimeout=10000;listener.maxConnections=16;
 job.httpServer=listener;
 try{await new Promise((resolve,reject)=>{listener.once("error",reject);listener.listen(job.destination.port,job.destination.host,resolve);});}
 catch(error){closeBroadcastHTTP(job);throw error;}
 listener.on("error",()=>{if(job.httpServer===listener){job.phase="error";job.error="HTTP listener failed";closeBroadcastHTTP(job);}});
 if(!ownsBroadcast(job)||job.phase!=="starting"||job.httpServer!==listener){try{listener.close();}catch(_){}return;}
 job.phase="waiting";
}
async function startBroadcast(localPath,options){
 if(activeBroadcast(broadcast))throw Error("A stream is already running");
 const destination=broadcastDestination(options);reserveBroadcast(destination);
 const source=fs.realpathSync(selectedFile(localPath)),identity=fs.statSync(source);
 const job=newBroadcast(destination);broadcast=job;
 return runBroadcast(job,source,options,identity);
}
async function runBroadcast(job,source,options,identity){
 const destination=job.destination;
 let handle=null;
 try{
  const before=fs.statSync(source);if(!before.isFile()||before.dev!==identity.dev||before.ino!==identity.ino||before.size!==identity.size||before.mtimeMs!==identity.mtimeMs)throw Error("Selected media changed");
  const info=await probe(source);
  const [caps,muxers,protocols]=await Promise.all([status(),processOutput(binary("ffmpeg"),["-hide_banner","-muxers"],8000),processOutput(binary("ffmpeg"),["-hide_banner","-protocols"],8000)]);
  if(!ownsBroadcast(job)||job.phase!=="starting")return broadcastSnapshot(job);
  if(!info.hasVideo&&!info.hasAudio)throw Error("No playable media");
  if(!new RegExp("^\\s*E\\s+"+destination.muxer+"\\s","m").test(muxers)||(destination.protocol!=="http"&&!protocols.split(/\r?\n/).some(line=>line.trim()===(destination.protocol==="rtsp"?"tcp":destination.protocol))))throw Error("Bundled stream output is unavailable");
  const at=Number.isFinite(options?.offset)?Math.max(0,Math.min(options.offset,info.duration?Math.max(0,info.duration-.5):0)):0;
  const index=Number.isInteger(options?.audioIndex)&&options.audioIndex>=0&&options.audioIndex<info.audioTracks.length?options.audioIndex:Math.max(0,info.audioTracks.findIndex(track=>track.default));
  const track=info.audioTracks[index];
  const copyVideo=info.videoCodec==="h264"&&/^(yuv420p|yuvj420p)$/.test(info.videoPixelFormat)&&at===0;
  const copyAudio=track?.codec==="aac"&&track.profile==="LC"&&track.channels<=2;
  if(info.hasVideo&&!copyVideo&&!caps.h264Encoder)throw Error("Bundled H.264 encoder unavailable");
  if(info.hasAudio&&!copyAudio&&!caps.audioMp4)throw Error("Bundled AAC encoder unavailable");
  const args=["-hide_banner","-nostdin","-loglevel","error","-progress","pipe:1","-nostats","-re",
   ...(at>0?["-ss",String(at)]:[]),"-i",source,
   ...(info.hasVideo?["-map","0:"+info.videoStreamIndex]:[]),...(info.hasAudio?["-map","0:a:"+index]:[]),"-sn","-dn"];
  if(info.hasVideo){
   if(copyVideo)args.push("-c:v","copy");
   else if(caps.h264Encoder==="libopenh264")args.push("-c:v","libopenh264","-complexity","low","-b:v","2400k","-pix_fmt","yuv420p","-g","48");
   else args.push("-c:v","libx264","-preset","ultrafast","-tune","zerolatency","-crf","23","-pix_fmt","yuv420p","-g","48");
  }
  if(info.hasAudio)args.push(...(copyAudio?["-c:a","copy"]:["-c:a","aac","-ac","2","-b:a","160k"]));
  if(destination.protocol==="rtsp")args.push("-rtsp_transport","tcp");
  args.push("-f",destination.muxer,destination.url);
  job.duration=info.duration===null?null:Math.max(0,info.duration-at);
  if(destination.protocol==="http"){await serveBroadcastHTTP(job,source,args,identity);return broadcastSnapshot(job);}
  handle=await fs.promises.open(source,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const opened=await handle.stat();
  if(!ownsBroadcast(job)||job.phase!=="starting")return broadcastSnapshot(job);
  if(!opened.isFile()||opened.dev!==identity.dev||opened.ino!==identity.ino||opened.size!==identity.size||opened.mtimeMs!==identity.mtimeMs)throw Error("Selected media changed");
  args[args.indexOf("-i")+1]="/proc/self/fd/3";
  const child=spawn(binary("ffmpeg"),args,{stdio:["ignore","pipe","pipe",handle.fd],windowsHide:true,env:codecEnvironment()});job.child=child;
  let pending="",finished=false;
  child.stdout.setEncoding("utf8");child.stdout.on("data",chunk=>{
   pending+=chunk;const lines=pending.split(/\r?\n/);pending=lines.pop().slice(-1024);
   for(const line of lines){
    const clock=/^out_time_us=(\d+)$/.exec(line);if(clock){job.seconds=Number(clock[1])/1e6;if(job.seconds>0&&job.phase==="starting")job.phase="sending";}
    const speed=/^speed=\s*([0-9.]+)x$/.exec(line);if(speed)job.speed=Number(speed[1]);
   }
  });
  child.stderr.resume();
  const finish=code=>{if(finished)return;finished=true;job.child=null;if(job.phase==="stopping")job.phase="stopped";else if(code===0){if(!ownsBroadcast(job)||!advanceBroadcastPlaylist(job,Date.now()))job.phase="finished";}else{job.phase="error";job.error="Stream transmission failed";}};
  child.once("error",()=>finish(-1));child.once("close",finish);
  return broadcastSnapshot(job);
 }catch(error){
  if(ownsBroadcast(job)&&job.phase==="starting"){closeBroadcastHTTP(job);job.phase="error";job.error="Stream could not start";throw error;}
  return broadcastSnapshot(job);
 }finally{if(handle)await handle.close().catch(()=>{});}
}
function onlyWindow(event) {
  return windowRef && !windowRef.isDestroyed() &&
    event.sender===playerContents &&
    event.senderFrame?.url?.startsWith("file://");
}

let exportBusy=false;
// Native-only export. Dialog-selected paths never originate from renderer IPC.
async function exportVideo(win,language="en",discId=null){
  const ru=language==="ru";
  const t=(en,rus)=>ru?rus:en;
  if(exportBusy||win.isDestroyed())return;
  exportBusy=true;
  let temp=null,child=null,panel=null,cancelled=false;
  try {
    let source,disc=null;
    if(discId!==null){
      disc=await resolvePlaybackSource({kind:"dvd",id:discId});
      if(disc.audioCD||disc.dvdMenu)throw Error("Select a video title or playlist first");
      source=discInput(disc);
    }else{
      const pick=await dialog.showOpenDialog(win,{title:t("Convert video","Конвертация видео"),properties:["openFile"]});
      if(pick.canceled||!pick.filePaths[0])return;
      source=selectedFile(pick.filePaths[0]);
    }
    const info=await probe(disc||source),caps=await status();
    const copyH264=info.videoCodec==="h264"&&/^(yuv420p|yuvj420p)$/.test(info.videoPixelFormat);
    const formats=["mp4","webm","mkv"].filter(f=>f==="mkv"||caps[f]||(f==="mp4"&&copyH264&&caps.mp4Copy));
    if(!info.hasVideo||!formats.length)throw Error("No supported video export format");
    const choice=await dialog.showMessageBox(win,{type:"question",title:t("Convert video","Конвертация видео"),
      message:t("Choose output format","Выберите формат"),buttons:[...formats.map(f=>f.toUpperCase()),t("Cancel","Отмена")],
      cancelId:formats.length,defaultId:0});
    if(choice.response>=formats.length)return;
    const format=formats[choice.response];
    const discSuffix=disc?(disc.bluray?(disc.playlist>=0?"-playlist-"+String(disc.playlist).padStart(5,"0"):"-main-feature"):disc.legacyVideoCD?"-track-"+disc.title:"-title-"+disc.title+"-chapter-"+disc.chapter+"-angle-"+disc.angle):"";
    const stem=disc?(disc.drive?"DVD":path.basename(disc.path,path.extname(disc.path))||"Disc")+discSuffix:path.basename(source,path.extname(source));
    const save=await dialog.showSaveDialog(win,{title:t("Save converted video","Сохранить видео"),
      defaultPath:path.join(disc?app.getPath("videos"):path.dirname(source),stem+"-converted."+format),
      filters:[{name:format.toUpperCase(),extensions:[format]}]});
    if(save.canceled||!save.filePath)return;
    const target=save.filePath;
    const supportedText=/^(subrip|ass|ssa|webvtt|mov_text|text|ttml|microdvd|sami|realtext)$/i;
    const textTracks=info.subtitleTracks.filter(track=>supportedText.test(track.codec));
    if(format!=="mkv"&&info.subtitleTracks.length){
      const warning=await dialog.showMessageBox(win,{type:"warning",
        message:t("Some subtitle features may not survive conversion.","Некоторые свойства субтитров могут быть потеряны."),
        detail:t("Text subtitles will be converted. Bitmap subtitles are excluded. Choose MKV to retain the original subtitle streams.","Текстовые субтитры будут преобразованы. Графические субтитры исключаются. Выберите MKV для сохранения исходных дорожек."),
        buttons:[t("Continue","Продолжить"),t("Cancel","Отмена")],defaultId:1,cancelId:1});
      if(warning.response!==0)return;
    }
    if(path.extname(target).toLowerCase()!=="."+format)
      throw Error("Output filename must end in ."+format);
    if(fs.existsSync(target))throw Error("Choose a new filename; existing files are never overwritten");
    temp=await fs.promises.mkdtemp(path.join(path.dirname(target),".dk-convert-"));
    const output=path.join(temp,"output."+format);
    if(win.isDestroyed())return;
    panel=new BrowserWindow({parent:win,modal:true,width:390,height:190,resizable:false,
      title:t("Convert video","Конвертация видео"),webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
    panel.setMenu(null);
    panel.on("close",()=>{cancelled=true;if(child){const active=child;active.kill("SIGTERM");const timer=setTimeout(()=>{if(active.exitCode===null&&active.signalCode===null)active.kill("SIGKILL");},2000);timer.unref?.();}});
    await panel.loadURL("data:text/html;charset=utf-8,"+encodeURIComponent(
      '<!doctype html><meta charset=utf-8><style>body{background:#202020;color:white;font:16px sans-serif;padding:20px}progress{width:100%;accent-color:#b62525}</style><div id="label">'+t("Preparing conversion…","Подготовка…")+'</div><p><progress id="bar" max="100"></progress></p><button onclick="window.close()">'+t("Cancel","Отмена")+'</button>'));
    if(cancelled||panel.isDestroyed()||win.isDestroyed())return;
    if(disc){verifyDVD(disc);cancelStream();}
    const args=["-hide_banner","-loglevel","error","-nostdin","-n","-progress","pipe:1","-nostats",
      ...(disc?dvdArgs(disc):[]),"-i",source,"-map","0:"+info.videoStreamIndex,"-map","0:a?","-map_metadata","0","-map_chapters","0","-dn"];
    if(format==="mkv")args.push("-map","0:s?","-map","0:t?","-c","copy");
    else {
      for(const track of textTracks)args.push("-map","0:s:"+track.index);
      if(textTracks.length)args.push("-c:s",format==="mp4"?"mov_text":"webvtt");
    }
    if(format==="webm")args.push("-c:v","libvpx-vp9","-deadline","good","-cpu-used","4","-crf","30","-b:v","0","-c:a","libopus");
    else if(format==="mp4") {
      if(copyH264)args.push("-c:v","copy");
      else if(caps.h264Encoder==="libopenh264")args.push("-c:v","libopenh264","-b:v","4000k");
      else args.push("-c:v","libx264","-preset","veryfast","-crf","23");
      if(!copyH264)args.push("-pix_fmt","yuv420p");
      args.push("-c:a","aac","-movflags","+faststart");
    }
    args.push("-f",format==="mkv"?"matroska":format,output);
    await new Promise((resolve,reject)=>{
      child=spawn(binary("ffmpeg"),args,{stdio:["ignore","pipe","pipe"],env:codecEnvironment()});
      let pending="",last=-1;
      child.stdout.setEncoding("utf8");
      child.stdout.on("data",chunk=>{
        pending+=chunk;
        const lines=pending.split(/\r?\n/);pending=lines.pop().slice(-4096);
        for(const line of lines){
          const match=/^out_time_us=(\d+)$/.exec(line);
          if(!match||!info.duration||panel.isDestroyed())continue;
          const percent=Math.min(99,Math.max(0,Math.floor(Number(match[1])/1e4/info.duration)));
          if(percent===last)continue;
          last=percent;
          panel.webContents.executeJavaScript("document.getElementById('bar').value="+percent+
            ";document.getElementById('label').textContent="+JSON.stringify(t("Converting: ","Конвертация: ")+percent+"%")).catch(()=>{});
        }
      });
      child.stderr.resume();
      child.once("error",reject);
      child.once("close",code=>code===0&&!cancelled?resolve():reject(Error("Conversion did not complete")));
    });
    if(cancelled)return;
    if(disc){
      verifyDVD(disc);
      const checked=await probe(output);
      if(!checked.hasVideo||!checked.duration)throw Error("Converted video could not be verified");
      if(cancelled||win.isDestroyed())return;
    }
    // Hard-link publication is atomic and fails if the target appeared meanwhile.
    await fs.promises.link(output,target);
    if(panel&&!panel.isDestroyed())panel.destroy();
    if(!win.isDestroyed())await dialog.showMessageBox(win,{type:"info",message:t("Conversion complete (100%)","Конвертация завершена (100%)"),detail:target});
  }catch(error){
    if(!cancelled&&!win.isDestroyed())await dialog.showMessageBox(win,{type:"error",message:t("Conversion failed","Ошибка конвертации"),detail:ru?"Не удалось создать выходной файл.":String(error.message).slice(0,250)});
  }finally{
    if(panel&&!panel.isDestroyed())panel.destroy();
    if(temp)await fs.promises.rm(temp,{recursive:true,force:true}).catch(()=>{});
    exportBusy=false;
  }
}
// Ripping uses the already granted physical CD only. No renderer path input.
async function ripAudioCD(win,id,language){
 if(exportBusy||win.isDestroyed())return false;
 exportBusy=true;
 const t=(en,ru)=>language==="ru"?ru:en;
 let panel,child,temp,cancelled=false,finished=0;
 try{
  const source=await resolvePlaybackSource({kind:"dvd",id});if(!source.audioCD)throw Error("Open an audio CD first");
  if(session?.dvd?.id===id)cancelStream();
  const raw=await readCDText(source);
  if(source.cdTocId&&source.cdTocId!==raw.tocId)throw Error("The disc has changed or could not be identified. Reopen the audio CD.");
  let info=mergeCDText(await probe(source),raw);if(source.cdOnlineChoice&&source.cdTocId===raw.tocId)info=mergeOnlineCD(info,source.cdOnlineChoice,raw);const tracks=info.cdTracks||[];
  if(!tracks.length)throw Error("No readable audio CD tracks");
  const select=await dialog.showMessageBox(win,{type:"question",message:t("Choose tracks to rip","Выберите дорожки для извлечения"),buttons:[t("Entire disc","Весь диск"),...tracks.map(track=>cdTrackStem(track)),t("Cancel","Отмена")],cancelId:tracks.length+1,defaultId:0,noLink:true});
  if(select.response>tracks.length)return false;
  const chosen=select.response===0?tracks:[tracks[select.response-1]];
  const formats=[["flac","flac","flac"],["wav","pcm_s16le","wav"],["mp3","libmp3lame","mp3"],["aac","aac","adts"]];
  const f=await dialog.showMessageBox(win,{type:"question",message:t("Choose audio format","Выберите формат звука"),buttons:[...formats.map(v=>v[0].toUpperCase()),t("Cancel","Отмена")],cancelId:formats.length,defaultId:0,noLink:true});
  if(f.response>=formats.length)return false;
  const [ext,encoder,container]=formats[f.response];
  const dest=await dialog.showOpenDialog(win,{title:t("Choose output folder","Выберите папку назначения"),properties:["openDirectory","createDirectory"]});
  if(dest.canceled||!dest.filePaths[0])return false;
  const root=dest.filePaths[0];temp=await fs.promises.mkdtemp(path.join(root,".dk-cd-"));
  panel=new BrowserWindow({parent:win,modal:true,width:390,height:190,resizable:false,title:t("Rip audio CD","Извлечение аудиодиска"),webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  panel.setMenu(null);
  panel.on("close",()=>{cancelled=true;if(child){const active=child;active.kill("SIGTERM");const timer=setTimeout(()=>{if(active.exitCode===null)active.kill("SIGKILL");},2000);timer.unref?.();}});
  await panel.loadURL("data:text/html;charset=utf-8,"+encodeURIComponent('<!doctype html><meta charset=utf-8><style>body{background:#202020;color:white;font:16px sans-serif;padding:20px}progress{width:100%;accent-color:#b62525}</style><div id="label"></div><p><progress id="bar" max="100"></progress></p><button onclick="window.close()">'+t("Cancel","Отмена")+'</button>'));
  for(const track of chosen){
   if(cancelled||win.isDestroyed())break;
   verifyDVD(source);
   const duration=track.end-track.start,stem=cdTrackStem(track);
   const output=path.join(temp,stem+"."+ext),target=path.join(root,stem+"."+ext);
   if(fs.existsSync(target))throw Error("Output already exists");
   const args=["-hide_banner","-loglevel","error","-nostdin","-n","-progress","pipe:1","-nostats",...dvdArgs(source),"-ss",String(track.start),"-i",source.path,"-t",String(duration),"-map","0:a:0","-vn","-c:a",encoder,...(ext==="mp3"||ext==="aac"?["-b:a","192k"]:[]),"-metadata","track="+track.number,...(track.title?["-metadata","title="+track.title]:[]),...(track.artist?["-metadata","artist="+track.artist]:[]),...(info.discMetadata?.title?["-metadata","album="+info.discMetadata.title]:[]),...(info.discMetadata?.artist?["-metadata","album_artist="+info.discMetadata.artist]:[]),...(track.genre||info.discMetadata?.genre?["-metadata","genre="+(track.genre||info.discMetadata.genre)]:[]),...(track.composer?["-metadata","composer="+track.composer]:[]),"-f",container,output];
   await new Promise((resolve,reject)=>{
    child=spawn(binary("ffmpeg"),args,{stdio:["ignore","pipe","pipe"],env:codecEnvironment()});
    let pending="";
    child.stdout.setEncoding("utf8");child.stdout.on("data",chunk=>{
     pending+=chunk;const lines=pending.split(/\r?\n/);pending=lines.pop().slice(-4096);
     for(const line of lines){const match=/^out_time_us=(\d+)$/.exec(line);if(!match||panel.isDestroyed())continue;const percent=Math.min(99,Math.floor(100*(finished+Math.min(1,Number(match[1])/1e6/duration))/chosen.length));panel.webContents.executeJavaScript("document.getElementById('bar').value="+percent+";document.getElementById('label').textContent="+JSON.stringify(t("Extracting track ","Извлечение дорожки ")+track.number+" · "+percent+"%")).catch(()=>{});}
    });child.stderr.resume();child.once("error",reject);child.once("close",code=>{child=null;code===0&&!cancelled?resolve():reject(Error("Audio extraction did not complete"));});
   });
   if(cancelled)break;
   await fs.promises.link(output,target);finished++;await fs.promises.unlink(output);
  }
  if(!cancelled&&!win.isDestroyed())await dialog.showMessageBox(win,{type:"info",message:t("Audio CD extraction complete","Извлечение аудиодиска завершено"),detail:String(finished)});
  return !cancelled;
 }catch(error){if(!cancelled&&!win.isDestroyed())await dialog.showMessageBox(win,{type:"error",message:t("Audio CD extraction failed","Не удалось извлечь аудиодиск"),detail:t("Completed tracks: ","Готовых дорожек: ")+finished});return false;}
 finally{if(panel&&!panel.isDestroyed())panel.destroy();if(temp)await fs.promises.rm(temp,{recursive:true,force:true}).catch(()=>{});exportBusy=false;}
}
function attachExport(win,contents){
  // Preserve existing menu and icons; Ctrl+Shift+E is desktop-only.
  contents.on("before-input-event",(event,input)=>{
    if(input.type==="keyDown"&&input.control&&input.shift&&!input.alt&&String(input.key).toLowerCase()==="e"){
      event.preventDefault();if(!input.isAutoRepeat)void exportVideo(win);
    }
  });
}

// Black-frame transitions are candidate boundaries, never proof of ads.
let commercialBusy=false,commercialProcess=null;
async function commercialCandidates(source){
 const file=selectedFile(source);if(commercialBusy)throw Error("Commercial analysis already running");
 commercialBusy=true;
 try{
  const info=await probe(file);if(!info.hasVideo||!info.duration||info.duration>8*3600)throw Error("Unsupported recording duration");
  return await new Promise((resolve,reject)=>{
   const child=spawn(binary("ffmpeg"),["-hide_banner","-nostdin","-v","info","-protocol_whitelist","file,pipe","-i",file,"-an","-vf","scale=320:-2,blackdetect=d=0.25:pix_th=0.10:pic_th=0.96","-f","null","-"],{env:codecEnvironment(),stdio:["ignore","ignore","pipe"]});commercialProcess=child;
   let pending="",points=[],finished=false;
   const finish=(error,rows)=>{if(finished)return;finished=true;clearTimeout(timer);if(commercialProcess===child)commercialProcess=null;error?reject(error):resolve(rows);};
   const timer=setTimeout(()=>{child.kill("SIGKILL");finish(Error("Commercial analysis timed out"));},600000);
   child.stderr.on("data",chunk=>{
    pending+=chunk.toString("utf8");const lines=pending.split(/[\r\n]+/);pending=lines.pop().slice(-4096);
    for(const line of lines){const m=/black_start:([0-9.]+)\s+black_end:([0-9.]+)\s+black_duration:([0-9.]+)/.exec(line);if(m&&points.length<3000){const at=(+m[1]+ +m[2])/2;if(at>5&&at<info.duration-5)points.push(at);}}
   });
   child.once("error",e=>finish(e));child.once("close",code=>{
    if(code!==0)return finish(Error("Commercial analysis failed"));
    const rows=[];for(let i=1;i<points.length;i++){const start=points[i-1],end=points[i],length=end-start;if(length>=15&&length<=180&&Math.abs(length-Math.round(length/15)*15)<=2.5)rows.push({start:Math.round(start*10)/10,end:Math.round(end*10)/10});}
    finish(null,rows.slice(0,60));
   });
  });
 }finally{commercialBusy=false;}
}
// Bounded local thumbnails, separate from the active playback process.
let previewProcess=null,previewSequence=0;
const previewCache=new Map();
function cancelPreview(){previewSequence++;if(previewProcess){previewProcess.kill("SIGKILL");previewProcess=null;}}
async function previewFrame(source,seconds){
 const ticket=++previewSequence;
 if(previewProcess){previewProcess.kill("SIGKILL");previewProcess=null;}
 if(!Number.isFinite(seconds)||seconds<0||seconds>7*86400)throw Error("Invalid preview position");
 const file=selectedFile(source),stat=fs.statSync(file),info=await probe(file);
 if(ticket!==previewSequence||!info.hasVideo||!info.duration)return null;
 const sequence=info.imageSequence?sequencePlan(file):null;
 const at=sequence?sequenceInput(sequence,seconds).position:Math.min(Math.max(0,info.duration-.25),Math.floor(seconds/2)*2);
 const key=JSON.stringify([file,stat.size,stat.mtimeMs,at,info.videoStreamIndex]);
 if(!sequence&&previewCache.has(key)){const hit=previewCache.get(key);previewCache.delete(key);previewCache.set(key,hit);return hit;}
 return new Promise((resolve,reject)=>{
  const child=spawn(binary("ffmpeg"),["-hide_banner","-nostdin","-v","error","-protocol_whitelist","file,pipe",...(sequence?sequenceInput(sequence,at).args:["-ss",String(at),"-i",file]),"-map","0:"+info.videoStreamIndex,"-frames:v","1","-an","-sn","-vf","scale=240:144:force_original_aspect_ratio=decrease:force_divisible_by=2","-c:v","mjpeg","-q:v","5","-f","image2pipe","pipe:1"],{env:codecEnvironment(),stdio:["ignore","pipe","ignore"]});
  previewProcess=child;let size=0,done=false;const chunks=[];
  const finish=(err,result)=>{if(done)return;done=true;clearTimeout(timer);if(previewProcess===child)previewProcess=null;err?reject(err):resolve(result);};
  const timer=setTimeout(()=>{child.kill("SIGKILL");finish(null,null);},6000);
  child.stdout.on("data",chunk=>{size+=chunk.length;if(size>160*1024){child.kill("SIGKILL");finish(null,null);}else chunks.push(chunk);});
  child.once("error",e=>finish(e));child.once("close",code=>{
   if(done)return;
   if(code!==0||ticket!==previewSequence||size<4)return finish(null,null);
   const bytes=Buffer.concat(chunks,size);if(bytes[0]!==255||bytes[1]!==216)return finish(null,null);
   const result={at,base64:bytes.toString("base64")};if(!sequence)previewCache.set(key,result);while(previewCache.size>48)previewCache.delete(previewCache.keys().next().value);finish(null,result);
  });
 });
}
// Same-user private control socket, separate from receiver network endpoints.
function broadcastSocketPath(){
 const root=path.join(os.tmpdir(),"dk-kinehall-broadcast-"+process.getuid()+"-"+crypto.createHash("sha256").update(app.getPath("userData")).digest("hex").slice(0,24));
 try{fs.mkdirSync(root,{mode:0o700});}catch(error){if(error.code!=="EEXIST")throw error;}
 const stat=fs.lstatSync(root);
 if(!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o077))throw Error("Unsafe broadcast control directory");
 return path.join(root,"control.sock");
}
function workerRequest(action,payload={},timeout=120000){
 const body=JSON.stringify({version:1,action,payload});
 if(Buffer.byteLength(body)>8*1024*1024)return Promise.reject(Error("Broadcast request too large"));
 return new Promise((resolve,reject)=>{
  const request=http.request({socketPath:broadcastSocketPath(),path:"/control",method:"POST",headers:{"Content-Type":"application/json","Content-Length":Buffer.byteLength(body)}},response=>{
   let raw="";response.setEncoding("utf8");
   response.on("data",chunk=>{raw+=chunk;if(raw.length>2*1024*1024)request.destroy(Error("Broadcast response too large"));});
   response.once("error",reject);
   response.once("end",()=>{try{const row=JSON.parse(raw);if(response.statusCode!==200||row.version!==1||row.ok!==true)throw Error(row.error||"Broadcast worker request failed");resolve(row.value);}catch(error){reject(error);}});
  });
  request.once("error",reject);request.setTimeout(timeout,()=>request.destroy(Error("Broadcast worker timed out")));request.end(body);
 });
}
let workerStarting=null,workerChild=null;
async function ensureBroadcastWorker(){
 if(workerStarting)return workerStarting;
 workerStarting=(async()=>{
  try{return await workerRequest("ping",{},1500);}catch(error){
   if(!["ENOENT","ECONNREFUSED"].includes(error.code))throw error;
  }
  const socket=broadcastSocketPath();
  if(!workerChild){
   try{const st=fs.lstatSync(socket);if(!st.isSocket()||st.uid!==process.getuid())throw Error("Unsafe broadcast socket");fs.unlinkSync(socket);}catch(error){if(error.code!=="ENOENT")throw error;}
   const child=nativeSpawn(process.execPath,[__filename,"--dk-kinehall-broadcast-worker",app.getPath("userData")],{detached:true,stdio:"ignore",env:{...process.env,ELECTRON_RUN_AS_NODE:"1"}});
   workerChild=child;
   const clear=()=>{if(workerChild===child)workerChild=null;};
   child.once("error",clear);child.once("exit",clear);child.unref();
  }
  for(let i=0;i<50;i++){
   try{return await workerRequest("ping",{},1000);}catch(error){if(!["ENOENT","ECONNREFUSED"].includes(error.code))throw error;}
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error("Background broadcast worker unavailable");
 })();
 try{return await workerStarting;}finally{workerStarting=null;}
}
async function broadcastCommand(action,payload){
 await ensureBroadcastWorker();
 return workerRequest(action,payload);
}
function startScheduledBroadcastWorker(){
 if(fs.existsSync(broadcastSchedulePath()))void ensureBroadcastWorker().catch(error=>console.warn("DK Kinehall broadcast worker:",error.message));
}
let workerPreparing=false,workerClosing=false;
async function dispatchBroadcastWorker(action,payload){
 if(workerClosing)throw Error("Broadcast worker stopping");
 switch(action){
  case "ping":return {running:true,version:1};
  case "status":return broadcastSnapshot();
  case "list":return listBroadcasts();
  case "stop":return stopBroadcast();
  case "manage":return manageBroadcast(payload.id,payload.action);
  case "start":return startBroadcast(payload.source,payload.options);
  case "create":
   if(!Array.isArray(payload.extra))throw Error("Invalid broadcast playlist");
   if(workerPreparing)throw Error("Broadcast preparation already running");
   workerPreparing=true;
   try{return await createBroadcastChannel(payload.source,payload.options,payload.extra,()=>!workerClosing);}
   finally{workerPreparing=false;}
  default:throw Error("Unknown broadcast control command");
 }
}
function runBroadcastWorker(){
 if(process.platform!=="linux"||!path.isAbsolute(app.getPath("userData")||""))throw Error("Invalid worker environment");
 const socket=broadcastSocketPath();
 const control=http.createServer((req,res)=>{
  if(workerClosing||req.method!=="POST"||req.url!=="/control"){res.writeHead(404);res.end();return;}
  const reply=(code,value)=>{if(!res.destroyed){res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(value));}};
  let bytes=0;const chunks=[];
  req.on("data",chunk=>{bytes+=chunk.length;if(bytes>8*1024*1024)req.destroy();else chunks.push(chunk);});
  req.once("error",()=>{});
  req.once("end",async()=>{
   try{
    const row=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if(row.version!==1||typeof row.action!=="string"||!row.payload||typeof row.payload!=="object")throw Error("Invalid broadcast command");
    const value=await dispatchBroadcastWorker(row.action,row.payload);reply(200,{version:1,ok:true,value});
   }catch(error){reply(400,{version:1,ok:false,error:String(error.message||error).slice(0,300)});}
  });
 });
 control.maxConnections=16;control.requestTimeout=120000;control.headersTimeout=10000;
 let socketIdentity=null;
 const shutdown=()=>{
  if(workerClosing)return;workerClosing=true;
  stopAllBroadcasts();
  for(const child of workerChildren)try{child.kill("SIGTERM");}catch(_){}
  control.close();control.closeAllConnections?.();
  const end=()=>{
   for(const child of workerChildren)try{child.kill("SIGKILL");}catch(_){}
   try{const st=fs.lstatSync(socket);if(socketIdentity&&st.ino===socketIdentity.ino&&st.dev===socketIdentity.dev)fs.unlinkSync(socket);}catch(_){}
   process.exit(0);
  };
  if(!workerChildren.size)return end();
  setTimeout(end,1500);
 };
 process.once("SIGTERM",shutdown);process.once("SIGINT",shutdown);
 control.once("error",error=>{console.error(error.message);process.exitCode=1;});
 control.listen(socket,()=>{
  fs.chmodSync(socket,0o600);socketIdentity=fs.lstatSync(socket);
  restoreBroadcastSchedules();
 });
}
function install(win,contents=win?.webContents) {
  if(!contents)throw new Error("A DK Kinehall player view is required");
  if(playerContents!==contents)closeDVDVM();
  playerContents=contents;
  contents.once("destroyed",()=>{if(dvdVM?.owner===contents)closeDVDVM();});
  attachExport(win,contents);
  // Re-opened Player windows must reconnect to the same IPC service.
  if(installed){
    if(windowRef&&!windowRef.isDestroyed()&&windowRef!==win)
      throw new Error("A native decoder is already attached to another player");
    windowRef=win;
    try{startScheduledBroadcastWorker();}catch(error){console.warn("DK Kinehall broadcast startup:",error.message);}
    win.once("closed",()=>{closeDigital();cancelStream();server?.close();server=null;windowRef=null;});
    return;
  }
  installed=true;windowRef=win;
  ipcMain.handle("dk-codec:export",async(event,language)=>{
    if(!onlyWindow(event))throw Error("Rejected export request");
    await exportVideo(windowRef,language==="ru"?"ru":"en");
    return true;
  });
  ipcMain.handle("dk-codec:status",async event=>
    onlyWindow(event)?status():{ready:false});
  ipcMain.handle("dk-codec:broadcast-start",async(event,source,options)=>{
    if(!onlyWindow(event))throw Error("Rejected stream request");
    const resolved=await resolveSource(source,checkVideo);
    if(!onlyWindow(event))throw Error("Player closed");
    return broadcastCommand("start",{source:resolved,options});
  });
  let preparingBroadcast=false;
  ipcMain.handle("dk-codec:broadcast-channel-create",async(event,source,options,extra=[])=>
  {
    if(!onlyWindow(event)||!Array.isArray(extra)||preparingBroadcast)throw Error("Rejected broadcast request");
    let bytes=2;
    for(const entry of extra){
      if(typeof entry!=="string"&&(!entry||typeof entry!=="object"||typeof entry.path!=="string"||typeof entry.id!=="string"))throw Error("Invalid media selection");
      bytes+=Buffer.byteLength(typeof entry==="string"?entry:entry.path,"utf8")+128;
      checkBroadcastPlaylistBudget(bytes);
    }
    preparingBroadcast=true;
    const stillOpen=()=>onlyWindow(event);
    try{
      const resolved=await resolveSource(source,checkVideo),files=[];
      for(const entry of extra){
        if(!stillOpen())throw Error("Player closed");
        files.push(await resolveSource(entry,checkVideo));
        if(files.length%64===0)await new Promise(resolve=>setImmediate(resolve));
      }
      if(!stillOpen())throw Error("Player closed");
      return await broadcastCommand("create",{source:resolved,options,extra:files});
    }finally{preparingBroadcast=false;}
  });
  ipcMain.handle("dk-codec:broadcast-channel-list",event=>onlyWindow(event)?broadcastCommand("list",{}):[]);
  ipcMain.handle("dk-codec:broadcast-channel-action",(event,id,action)=>{if(!onlyWindow(event))throw Error("Rejected broadcast request");return broadcastCommand("manage",{id,action});});
  ipcMain.handle("dk-codec:broadcast-status",event=>onlyWindow(event)?broadcastCommand("status",{}):{phase:"idle"});
  ipcMain.handle("dk-codec:broadcast-stop",event=>onlyWindow(event)?broadcastCommand("stop",{}):{phase:"idle"});
  ipcMain.handle("dk-codec:display-hdr",async event=>{if(!onlyWindow(event))throw Error("Rejected display diagnostics");return displayHDRDiagnostics();});
  ipcMain.handle("dk-codec:digital-devices",async event=>{if(!onlyWindow(event))throw Error("Rejected digital output request");return digitalDevices();});
  ipcMain.handle("dk-codec:digital-route",async(event,device,codec)=>{if(!onlyWindow(event))throw Error("Rejected digital output request");return digitalReceiverRoute(String(device),String(codec));});
  ipcMain.handle("dk-codec:digital-start",async(event,source,device,index,position)=>{if(!onlyWindow(event))throw Error("Rejected digital output request");return digitalStart(source,device,index,position);});
  ipcMain.handle("dk-codec:digital-sync",async(event,id,position,paused,forced)=>{if(!onlyWindow(event))throw Error("Rejected digital output request");return digitalSync(id,position,paused,forced===true);});
  ipcMain.handle("dk-codec:digital-stop",(event,id)=>{if(onlyWindow(event)&&digitalSession?.id===id)closeDigital();return true;});
  ipcMain.handle("dk-codec:digital-audio",async event=>{
    if(!onlyWindow(event))throw Error("Rejected digital audio request");
    return digitalAudioDiagnostics();
  });
  ipcMain.handle("dk-codec:dvd-select",async(event,kind,title,chapter,angle,language)=>{
    if(!onlyWindow(event))throw Error("Rejected DVD request");
    return selectDVD(windowRef,kind,title,chapter,angle,language);
  });
  ipcMain.handle("dk-codec:disc-export",async(event,id,language)=>{
    if(!onlyWindow(event))throw Error("Rejected disc export request");
    return exportVideo(windowRef,language==="ru"?"ru":"en",String(id));
  });
  ipcMain.handle("dk-codec:cd-rip",async(event,id,language)=>{
    if(!onlyWindow(event))throw Error("Rejected CD request");
    return ripAudioCD(windowRef,String(id),language==="ru"?"ru":"en");
  });
  ipcMain.handle("dk-codec:dvd-vm",dvdVMCommand);
  ipcMain.handle("dk-codec:dvd-menu-list",async(event,id)=>{if(!onlyWindow(event))throw Error("Rejected DVD request");return dvdMenuList(String(id));});
  ipcMain.handle("dk-codec:dvd-menu-preview",async(event,id,menu,language)=>{
    if(!onlyWindow(event))throw Error("Rejected DVD request");
    return previewDVDMenu(windowRef,String(id),menu,language==="ru"?"ru":"en");
  });
  ipcMain.handle("dk-codec:bluray-capabilities",async(event,id)=>{if(!onlyWindow(event))throw Error("Rejected Blu-ray request");return blurayCapabilities(String(id));});
  ipcMain.handle("dk-codec:bluray-directory",async(event,id)=>{if(!onlyWindow(event))throw Error("Rejected Blu-ray request");return blurayDirectory(String(id));});
  ipcMain.handle("dk-codec:bluray-change",async(event,id,playlist,chapter=1,angle=1)=>{
    if(!onlyWindow(event))throw Error("Rejected Blu-ray request");
    return changeBluray(windowRef,String(id),playlist,chapter,angle);
  });
  ipcMain.handle("dk-codec:dvd-change",async(event,id,title,chapter,angle)=>{
    if(!onlyWindow(event))throw Error("Rejected DVD request");
    return changeDVD(windowRef,id,title,chapter,angle);
  });
  ipcMain.handle("dk-codec:commercial-candidates",async(event,localPath)=>{
    if(!onlyWindow(event))throw Error("Rejected commercial analysis");return commercialCandidates(await resolveSource(localPath,checkVideo));
  });
  ipcMain.handle("dk-codec:preview-frame",async(event,localPath,seconds)=>{
    if(!onlyWindow(event))throw Error("Rejected preview request");return previewFrame(await resolveSource(localPath,checkVideo),seconds);
  });
  ipcMain.handle("dk-codec:preview-cancel",event=>{if(onlyWindow(event))cancelPreview();return true;});
  ipcMain.handle("dk-codec:probe",async(event,localPath)=>{
    if(!onlyWindow(event))throw new Error("Rejected media request");
    return probe(await resolvePlaybackSource(localPath));
  });
  ipcMain.handle("dk-codec:adjacent-frame",async(event,localPath,position,direction)=>{
    if(!onlyWindow(event))throw Error("Rejected frame request");
    return adjacentFrame(await resolveSource(localPath,checkVideo),position,direction);
  });
  ipcMain.handle("dk-codec:sidecar-subtitle",async(event,localPath)=>{
    if(!onlyWindow(event))throw Error("Rejected adjacent subtitle request");
    const resolved=selectedFile(await resolveSource(localPath,checkVideo));
    return readAdjacentSubtitle(resolved);
  });
  ipcMain.handle("dk-codec:subtitle-vtt",async(event,localPath,index,page="subtitle")=>{
    if(!onlyWindow(event))throw new Error("Rejected subtitle request");
    return subtitleVtt(await resolveSource(localPath,checkVideo),index,page);
  });
  ipcMain.handle("dk-codec:stream-status",(event,token)=>{
    if(!onlyWindow(event)||!session||!(session.network?session.networkToken===token:session.token===token))return null;
    return {hardware:session.hardwareMode,hardwareFallback:session.hardwareFallback,decoderStalled:session.decoderStalled,speed:session.decodeSpeed};
  });
  ipcMain.handle("dk-codec:start",async(event,localPath,offset,format,audioIndex,frameStep,deinterlace,smoothing,subtitleIndex=-1,hardwareEnabled=true,hdrMode="off",restorationMode="off",spatialOptions=null,audioAdvanceMs=0,styledOptions=null,videoIndex=0)=>{
    if(!onlyWindow(event))throw new Error("Rejected media request");
    const style=styledOptions&&typeof styledOptions==="object"?{delay:Number(styledOptions.delay),rate:Number(styledOptions.rate),teletextPage:styledOptions.teletextPage,external:subtitleIndex===-2?await resolveSource(styledOptions.external,checkVideo):null}:null;
    return start(await resolvePlaybackSource(localPath),
      offset,format,audioIndex,frameStep===true,deinterlaceModes.includes(deinterlace)?deinterlace:"off",
      ["auto","23.976","24","25","29.97","30","50","59.94","60","120"].includes(smoothing)?smoothing:"off",Number.isInteger(subtitleIndex)?subtitleIndex:-1,hardwareEnabled!==false,hdrModes.includes(hdrMode)?hdrMode:"off",restorationModes.includes(restorationMode)?restorationMode:"off",spatialOptions&&typeof spatialOptions==="object"?{mode:spatialOptions.mode,yaw:spatialOptions.yaw,pitch:spatialOptions.pitch,fov:spatialOptions.fov}:null,audioAdvanceMs,style,Number.isInteger(videoIndex)?videoIndex:0);
  });
  ipcMain.handle("dk-codec:stop",async event=>{
    if(!onlyWindow(event))return;
    cancelStream();return true;
  });
  win.once("closed",()=>{closeDigital();cancelStream();server?.close();server=null;windowRef=null;});
  app.once("before-quit",()=>{closeDVDVM();closeDigital();cancelPreview();commercialProcess?.kill("SIGKILL");dvdGrants.clear();cancelStream();server?.close();server=null;});
  // Scheduled broadcasting is optional; do not let startup failure prevent codec IPC registration.
  try{startScheduledBroadcastWorker();}catch(error){console.warn("DK Kinehall broadcast startup:",error.message);}
}
module.exports={install,startScheduledBroadcastWorker};
if(workerMode)runBroadcastWorker();
