/* DK Media Window: preview actual local media and record observed play time. */
(function(root){
"use strict";
const store=()=>root.DKLibraryStore,bridge=()=>root.DKLibraryBridge;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function clock(previous,position,now,rate=1){
 if(!Number.isFinite(position)||position<0)return {position,now,delta:0};
 const elapsed=previous?Math.max(0,(now-previous.now)/1000):0,d=previous?position-previous.position:0;
 return {position,now,delta:d>0&&elapsed<5&&d<=elapsed*Math.max(1,rate)+.4?d:0};
}
const promptAt=60,livePositions=new WeakMap();
function prompt(title,yes,no){
 const n=document.createElement("div");n.className="dk-live-resume-prompt";n.setAttribute("role","status");
 const text=document.createElement("strong");text.textContent="Add "+title+" to Continue Watching?";
 const button=(name,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=name;b.onclick=()=>{n.remove();fn();};return b;};
 n.append(text,button("Add",yes),button("Not now",no));document.body.append(n);return ()=>n.remove();
}
function liveTracker(video,getProgramme,ask=null){
 let closed=false,busy=false,w=null,timer=0,removePrompt=null;
 const persist=async(w,force=false)=>{if(!w?.accepted||(!force&&Date.now()-w.savedAt<5000)||w.delta<=0)return;const delta=w.delta;w.delta=0;w.savedAt=Date.now();const row=await store()?.item(w.id);if(!row||row.completed||row.resetArchived||row.scopeExcluded||Number(row.watchResetAt)>w.started)return;await store().updateProgress(w.id,clamp(w.position,0,w.duration),w.duration,false,delta,Date.now());};
 const finish=()=>{if(w)void persist(w,true).catch(()=>{});removePrompt?.();removePrompt=null;w=null;};
 async function tick(){
  if(closed||busy)return;busy=true;
  try{
   const p=await getProgramme();if(closed)return;
   if(!p?.instance||!p.id||!["movie","tv"].includes(p.kind)||p.estimated){finish();return;}
   const duration=p.end-p.start;if(duration<=0)return;
   if(w?.instance!==p.instance){finish();w={instance:p.instance,id:p.id,title:p.title||"this programme",duration,started:Date.now(),sample:null,played:0,delta:0,position:0,savedAt:0,asked:false,accepted:false,anchor:null};}
   if(video.paused||video.seeking||video.readyState<2||video.ended){w.sample=null;return;}
   const t=Number(video.currentTime),now=performance.now();if(!Number.isFinite(t))return;
   if(w.anchor===null){const elapsed=clamp(Date.now()/1000-p.start,0,duration);const fromEncoder=Math.max(0,Number(p.offsetAtStart)||0)+t;w.anchor=clamp(Math.abs(elapsed-fromEncoder)>5?elapsed-1:fromEncoder,0,duration)-t;}
   const sample=clock(w.sample,t,now,video.playbackRate);w.sample=sample;w.played+=sample.delta;w.delta+=sample.delta;w.position=clamp(w.anchor+t,0,duration);livePositions.set(video,{instance:p.instance,position:w.position});
   if(!w.asked&&(ask||!document.hidden)&&w.played>=promptAt){
    const current=w,row=await store()?.item(w.id);if(closed||w!==current)return;w.asked=true;
    if(row&&!row.completed&&!row.resetArchived&&!row.scopeExcluded){const accept=()=>{if(closed||w!==current)return;current.accepted=true;void (async()=>{await store().setContinueHidden(current.id,false);await persist(current,true);})().catch(()=>{});};if(ask)void Promise.resolve(ask(p)).then(yes=>{if(yes)accept();}).catch(()=>{});else removePrompt=prompt(w.title,accept,()=>{});}
   }
   await persist(w);
  }catch(_){}finally{busy=false;}
 }
 timer=setInterval(tick,1000);void tick();
 return ()=>{closed=true;clearInterval(timer);finish();};
}
let audible=null;
function hover(tile,video,owner,activate,release){
 let timer=0,raf=0,closed=false,epoch=0;
 const fade=target=>{cancelAnimationFrame(raf);const from=video.volume,at=performance.now();const step=now=>{if(closed)return;const f=Math.min(1,(now-at)/180);video.volume=from+(target-from)*f;if(f<1)raf=requestAnimationFrame(step);else if(target===0)video.muted=true;};raf=requestAnimationFrame(step);};
 const leave=()=>{++epoch;clearTimeout(timer);fade(0);if(audible===owner)audible=null;void release();};
 const enter=()=>{clearTimeout(timer);const id=++epoch;timer=setTimeout(async()=>{if(closed||id!==epoch||document.hidden||!tile.matches(":hover"))return;if(audible&&audible!==owner)audible.leave();audible=owner;try{const ok=await activate();if(!ok||closed||id!==epoch){if(ok)void release();return;}video.volume=0;video.muted=false;fade(.45);}catch(_){}},300);};
 owner.leave=leave;video.volume=0;video.muted=true;tile.addEventListener("pointerenter",enter);tile.addEventListener("pointerleave",leave);window.addEventListener("blur",leave);
 const hidden=()=>{if(document.hidden)leave();};document.addEventListener("visibilitychange",hidden);if(tile.matches(":hover"))enter();
 return ()=>{leave();closed=true;cancelAnimationFrame(raf);video.muted=true;video.volume=0;tile.removeEventListener("pointerenter",enter);tile.removeEventListener("pointerleave",leave);window.removeEventListener("blur",leave);document.removeEventListener("visibilitychange",hidden);};
}
const states=new Map();
const playerSelector='#showPlayer.dk-sidebar-live-face, #dkExperimental [data-tile="showPlayer"]:has(.dk-exp-live:not(:empty))';
let playerBusy=false,playerGate=null,playerHoverAt=0;
function visible(n){return n.isConnected&&!document.hidden&&n.getClientRects().length>0&&n.getBoundingClientRect().width>0;}
function clear(tile){const s=states.get(tile);if(!s)return Promise.resolve();states.delete(tile);s.closed=true;s.unhover?.();clearInterval(s.timer);s.video?.pause();const saved=s.flush?.(true);if(s.video){s.video.removeAttribute("src");s.video.load();s.video.remove();}if(s.token)void bridge()?.metroTileMedia("close",{token:s.token}).catch(()=>{});tile.classList.remove("dk-resume-preview-playing");return Promise.resolve(saved).catch(()=>{});}
function attach(tile,id,item){
 if(!tile||!["resume","libraryRadio"].includes(id))return;
 const key=item?.key;if(states.get(tile)?.key===key)return;
 void clear(tile);if(!key||!visible(tile)||!bridge()?.metroTileMedia)return;
 if(id==="resume"&&!item.selection?.local?.id||id==="libraryRadio"&&!item.selection?.radioStationId)return;
 const s={key,closed:false,id,item,token:null,video:null,timer:0};states.set(tile,s);
 const video=document.createElement(id==="resume"?"video":"audio");video.preload="auto";video.playsInline=true;video.muted=true;video.volume=0;video.className="dk-resume-preview-video";video.setAttribute("aria-hidden","true");video.tabIndex=-1;s.video=video;
 const valid=()=>!s.closed&&states.get(tile)===s&&visible(tile);
 if(id==="libraryRadio"){
  // Tune only when auditioning the station shown on the tile.
  const activate=async()=>{if(!valid())return false;if(!s.token){const g=await bridge().metroTileMedia("radio",{id:item.selection.radioStationId});if(!valid()||!tile.matches(":hover")){if(g?.token)void bridge().metroTileMedia("close",{token:g.token});return false;}s.token=g.token;video.src=g.src;await video.play();}return bridge().metroTileMedia("audio",{token:s.token,on:true});};
  const release=async()=>{const token=s.token;s.token=null;video.pause();video.removeAttribute("src");video.load();if(token)await bridge().metroTileMedia("close",{token}).catch(()=>{});};
  s.unhover=hover(tile,video,s,activate,release);return;
 }
 (async()=>{
  const row=await store().item(item.selection.local.id);if(!valid()||!row||row.completed||row.continueHidden||row.missing||row.unavailable)return;
  const playing=await bridge().metroNowPlaying?.(true);if(!valid())return;
  // Do not decode or advance the same title twice when it is already in Player.
  if(playing?.id===row.id&&playing.playing)return;
  const position=Math.max(0,Number(row.position)||0),g=await bridge().metroTileMedia("resume",{id:row.id,path:row.nativePath,position});if(!valid()){if(g?.token)void bridge().metroTileMedia("close",{token:g.token});return;}
  s.token=g.token;let offset=Number(g.offset)||0,ready=false,sample=null,delta=0,last=0,writes=Promise.resolve(),finished=false;
  s.flush=(force=false)=>{if(!ready||(!force&&Date.now()-last<3000)||(!delta&&!finished))return writes;const elapsed=delta;delta=0;last=Date.now();const observedAt=Date.now(),at=offset+Number(video.currentTime),duration=Number(row.duration)||Number(video.duration)||0,done=finished&&Number.isFinite(duration)&&duration>0&&at>=duration-.25;writes=writes.catch(()=>{}).then(async()=>{const latest=await store().item(row.id);if(!latest||latest.continueHidden||latest.completed||Number(latest.watchResetAt)>Number(row.watchResetAt||0))return;await store().updateProgress(row.id,done?duration:at,duration,done,elapsed,observedAt);});return writes;};
  function observe(){if(!ready||video.paused||video.seeking||video.readyState<2){sample=null;return;}const t=Number(video.currentTime),next=clock(sample,t,performance.now(),video.playbackRate);sample=next;delta+=next.delta;void s.flush();}
  s.timer=setInterval(()=>{if(!valid()){void clear(tile);return;}observe();},500);
  video.addEventListener("timeupdate",observe);video.addEventListener("pause",()=>{sample=null;void s.flush(true);});video.addEventListener("ended",()=>{finished=true;void s.flush(true);tile.classList.remove("dk-resume-preview-playing");});
  video.addEventListener("playing",()=>{ready=true;tile.classList.add("dk-resume-preview-playing");});video.addEventListener("error",()=>{if(valid())void clear(tile);});
  s.unhover=hover(tile,video,s,()=>bridge().metroTileMedia("audio",{token:s.token,on:true}),()=>bridge().metroTileMedia("audio",{token:s.token,on:false}).catch(()=>{}));
  tile.prepend(video);video.src=g.src;await video.play();
 })().catch(()=>{if(valid())void clear(tile);});
}
async function open(tile,callback){await clear(tile);return callback();}
function sweep(){for(const [tile,s] of states)if(!visible(tile))void clear(tile);}
function setPlayerGate(on){if(playerGate===on)return;playerGate=on;void bridge()?.metroTileMedia("player-silent",{on}).catch(()=>{playerGate=null;});}
async function paintPlayer(){
 if(playerBusy)return;
 const tiles=[...document.querySelectorAll(playerSelector)].filter(visible);
 for(const img of document.querySelectorAll(".dk-player-live-frame"))if(!tiles.includes(img.parentElement))img.remove();
 if(!tiles.length){playerHoverAt=0;setPlayerGate(false);return;}
 playerBusy=true;
 try{
  const data=await bridge()?.metroNowPlaying?.();
  const isVideo=!!data?.frame&&!data.radio&&!data.audio;
  const hovering=tiles.some(n=>n.matches(":hover"));
  if(hovering){if(!playerHoverAt)playerHoverAt=performance.now();}else playerHoverAt=0;
  const audibleHover=hovering&&performance.now()-playerHoverAt>=300;
  setPlayerGate(!!((isVideo||data?.radio)&&data.playing&&!audibleHover));
  for(const n of tiles){let img=n.querySelector(".dk-player-live-frame");if(!isVideo||!visible(n)){img?.remove();continue;}if(!img){img=document.createElement("img");img.className="dk-player-live-frame";img.alt="";img.draggable=false;img.setAttribute("aria-hidden","true");n.prepend(img);}if(img.src!==data.frame)img.src=data.frame;}
 }catch(_){setPlayerGate(false);}finally{playerBusy=false;}
}
if(typeof document!=="undefined"&&document.querySelector('script[src*="library-home.js"]')){
 setInterval(paintPlayer,100);document.addEventListener("visibilitychange",()=>{if(document.hidden){setPlayerGate(false);playerHoverAt=0;}});window.addEventListener("pagehide",()=>setPlayerGate(false));
}
if(typeof document!=="undefined"){setInterval(sweep,1000);document.addEventListener("visibilitychange",sweep);window.addEventListener("pagehide",()=>{for(const tile of states.keys())void clear(tile);});}
root.DKMetroMediaPreview={attach,clear,open,liveTracker,hover,clock,promptAt,livePosition:(video,instance)=>{const p=livePositions.get(video);return p?.instance===instance?p.position:undefined;}};
if(typeof module==="object"&&module.exports)module.exports={clock,promptAt};
})(globalThis);
