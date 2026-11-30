"use strict";
/* DK native VLC worker: isolated process, local JSON IPC and an X11 child surface. */
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {spawn}=require("node:child_process");
const readline=require("node:readline");
const root=()=>path.join(os.homedir(),".local/share/dk-kinehall/vlc-runtime");
let active=null;
function runtime(){
 const base=root(),libdir=path.join(base,"usr","lib");
 let dirs=[];try{dirs=fs.readdirSync(libdir).map(n=>path.join(libdir,n)).filter(p=>fs.existsSync(path.join(p,"libvlc.so.5")));}catch(_){}
 const dir=dirs[0];if(!dir)throw Error("Private VLC runtime not staged. Run the standard Kinehall updater.");
 const plugins=path.join(dir,"vlc","plugins");
 if(!fs.existsSync(plugins))throw Error("Private VLC plugins unavailable.");
 const helper=path.join(__dirname,"vlc-native.py");
 if(!fs.existsSync(helper))throw Error("Native VLC bridge missing.");
 return {helper,env:{...process.env,LD_LIBRARY_PATH:[dir,libdir,process.env.LD_LIBRARY_PATH||""].filter(Boolean).join(":"),VLC_PLUGIN_PATH:plugins,PYTHONNOUSERSITE:"1"}};
}
function status(){
 try{runtime();return {ready:!!process.env.DISPLAY,reason:process.env.DISPLAY?"":"Native video currently requires an X11 session."};}
 catch(e){return {ready:false,reason:e.message};}
}
function stop(){
 const s=active;active=null;if(!s)return;
 for(const p of s.pending.values()){clearTimeout(p.timer);p.reject(Error("Native playback closed"));}
 s.pending.clear();clearTimeout(s.readyTimer);
 if(s.child.exitCode===null&&s.child.signalCode===null){
  try{s.child.stdin.end(JSON.stringify({action:"quit"})+"\n");}catch(_){}
  const timer=setTimeout(()=>{try{s.child.kill("SIGKILL");}catch(_){}},1800);timer.unref();
 }
 if(!s.ready)s.rejectReady?.(Error("Native playback closed"));
}
async function start(win){
 if(active){if(active.win===win)return active.readyPromise;stop();}
 if(!process.env.DISPLAY)throw Error("Native video requires X11/XWayland.");
 const {helper,env}=runtime(),handle=win.getNativeWindowHandle();
 if(handle.length<4)throw Error("Native window handle unavailable.");
 const xid=handle.readUInt32LE(0);if(!xid)throw Error("X11 window handle unavailable.");
 const child=spawn("/usr/bin/python3",["-u",helper,String(xid)],{env,stdio:["pipe","pipe","pipe"],shell:false});
 const s={child,win,pending:new Map(),seq:0,ready:false};active=s;
 s.readyPromise=new Promise((resolve,reject)=>{s.rejectReady=reject;s.readyTimer=setTimeout(()=>{if(active===s)stop();reject(Error("Native VLC startup timed out"));},10000);
  const lines=readline.createInterface({input:child.stdout,crlfDelay:Infinity});
  lines.on("line",line=>{
   if(active!==s||line.length>512000)return;
   let data;try{data=JSON.parse(line);}catch(_){return;}
   if(data.ready&&!s.ready){s.ready=true;clearTimeout(s.readyTimer);resolve({ready:true,version:data.version});return;}
   if(!s.ready&&data.error){reject(Error(data.error));stop();return;}
   const p=s.pending.get(data.id);if(!p)return;
   clearTimeout(p.timer);s.pending.delete(data.id);if(data.error)p.reject(Error(data.error));else p.resolve(data.value);
  });
 });
 child.stderr.resume();child.stdin.on("error",()=>{if(active===s)stop();});
 child.once("error",e=>{s.rejectReady?.(e);if(active===s)stop();});
 child.once("exit",()=>{if(active===s)stop();});
 return s.readyPromise;
}
async function command(win,action,value){
 if(!active)throw Error("Native VLC closed");
 await start(win);const s=active;if(!s||!s.ready)throw Error("Native VLC closed");
 if(s.pending.size>16)throw Error("Native VLC busy");
 return new Promise((resolve,reject)=>{
  const id=++s.seq,timer=setTimeout(()=>{s.pending.delete(id);reject(Error("Native VLC command timed out"));if(active===s)stop();},12000);
  s.pending.set(id,{resolve,reject,timer});
  s.child.stdin.write(JSON.stringify({id,action,value})+"\n",error=>{if(error){clearTimeout(timer);s.pending.delete(id);reject(error);if(active===s)stop();}});
 });
}
module.exports={status,start,command,stop};
