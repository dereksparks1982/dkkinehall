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
const promptAt=180,livePositions=new WeakMap();
function prompt(title,yes,no){
 const n=document.createElement("div");n.className="dk-live-resume-prompt";n.setAttribute("role","status");
 const text=document.createElement("strong");text.textContent="Add "+title+" to Continue Watching?";
 const button=(name,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=name;b.onclick=()=>{n.remove();fn();};return b;};
 n.append(text,button("Add",yes),button("Not now",no));document.body.append(n);return ()=>n.remove();
}
function liveTracker(video,getProgramme,ask=null,eligible=()=>!document.hidden){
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
   if(!eligible()||video.paused||video.seeking||video.readyState<2||video.ended){w.sample=null;return;}
   const t=Number(video.currentTime),now=performance.now();if(!Number.isFinite(t))return;
   if(w.anchor===null){const elapsed=clamp(Date.now()/1000-p.start,0,duration);const fromEncoder=Math.max(0,Number(p.offsetAtStart)||0)+t;w.anchor=clamp(Math.abs(elapsed-fromEncoder)>5?elapsed-1:fromEncoder,0,duration)-t;}
   const sample=clock(w.sample,t,now,video.playbackRate);w.sample=sample;w.played+=sample.delta;w.delta+=sample.delta;w.position=clamp(w.anchor+t,0,duration);livePositions.set(video,{instance:p.instance,position:w.position});
   if(!w.asked&&(ask||!document.hidden)&&w.played>=promptAt){
    const current=w,row=await store()?.item(w.id);if(closed||w!==current||!eligible())return;w.asked=true;
    if(row&&!row.completed&&!row.resetArchived&&!row.scopeExcluded){const accept=()=>{if(closed||w!==current)return;current.accepted=true;void (async()=>{await store().setContinueHidden(current.id,false);await persist(current,true);})().catch(()=>{});};if(ask)void Promise.resolve(ask(p)).then(yes=>{if(yes)accept();}).catch(()=>{});else removePrompt=prompt(w.title,accept,()=>{});}
   }
   await persist(w);
  }catch(_){}finally{busy=false;}
 }
 timer=setInterval(tick,1000);void tick();
 return ()=>{closed=true;clearInterval(timer);finish();};
}
let audible=null;
function previewMenuOpen(){return !!document.querySelector?.(".dk-sidebar-tile-menu,.dk-metro-menu,dialog[open]:not(#dkExperimental)");}
function shouldSilencePlayer(){return false;}
function releaseAudition(){audible?.leave();setPlayerGate(false);}
function hover(tile,video,owner,activate,release){
 let closed=false,wanted=false,epoch=0,active=false,queue=Promise.resolve();
 const valid=()=>!closed&&wanted&&!document.hidden&&!previewMenuOpen()&&tile.isConnected&&tile.matches(":hover")&&tile.getClientRects().length>0;
 const silence=()=>{video.muted=true;video.defaultMuted=true;video.volume=0;};
 const sound=()=>{if(!valid()||!active)return;video.defaultMuted=false;video.volume=.8;video.muted=false;};
 const retrySound=()=>{if(!valid()||!active)return;sound();};
 const releaseSafe=()=>{try{return Promise.resolve(release()).catch(()=>{});}catch(_){return Promise.resolve();}};
 const leave=()=>{++epoch;wanted=false;active=false;silence();if(audible===owner)audible=null;void releaseSafe();};
 const enter=event=>{
  if(event?.pointerType==="touch"||closed||document.hidden||previewMenuOpen()||wanted||!tile.matches(":hover"))return;
  if(audible&&audible!==owner)audible.leave();audible=owner;
  wanted=true;const id=++epoch;const current=()=>valid()&&id===epoch&&audible===owner;
  queue=queue.catch(()=>{}).then(async()=>{
   if(!current())return;
   try{
    const ok=await activate(current);
    if(!current()||!ok){silence();await releaseSafe();return;}
    active=true;sound();
    if(video.getAttribute("src")&&video.paused)await video.play();
    if(!current()){silence();await releaseSafe();}
   }catch(_){if(current()){active=false;silence();}await releaseSafe();}
  });
 };
 owner.leave=leave;
 owner.isAuditioning=()=>valid()&&active;
 silence();tile.addEventListener("pointerenter",enter);tile.addEventListener("pointerleave",leave);
 tile.addEventListener("pointercancel",leave);tile.addEventListener("pointerdown",leave);
 video.addEventListener("playing",retrySound);video.addEventListener("loadeddata",retrySound);
 window.addEventListener("blur",leave);
 const hidden=()=>{if(document.hidden)leave();};
 document.addEventListener("visibilitychange",hidden);if(tile.matches(":hover"))enter();
 return ()=>{closed=true;leave();tile.removeEventListener("pointerenter",enter);tile.removeEventListener("pointerleave",leave);tile.removeEventListener("pointercancel",leave);tile.removeEventListener("pointerdown",leave);video.removeEventListener("playing",retrySound);video.removeEventListener("loadeddata",retrySound);window.removeEventListener("blur",leave);document.removeEventListener("visibilitychange",hidden);};
}
const states=new Map();
const playerSelector='#showPlayer.dk-sidebar-live-face, #dkExperimental [data-tile="showPlayer"]:has(.dk-exp-live:not(:empty))';
let playerBusy=false,playerGate=null,playerHoverAt=0;
function visible(n){return !!n&&n.isConnected&&!document.hidden&&n.getClientRects().length>0&&n.getBoundingClientRect().width>0;}
function clear(tile){
 const s=states.get(tile);if(!s)return Promise.resolve();
 states.delete(tile);s.closed=true;s.unhover?.();return s.release?.()||Promise.resolve();
}
function attach(tile,id,item){
 if(!tile||!["resume","libraryRadio"].includes(id))return;
 const key=item?.key;if(states.get(tile)?.key===key)return;
 void clear(tile);if(!key||!tile.isConnected||!bridge()?.metroTileMedia)return;
 if(id==="resume"&&!item.selection?.local?.id||id==="libraryRadio"&&!item.selection?.radioStationId)return;
 const s={key,closed:false,id,token:null};states.set(tile,s);
 const video=document.createElement(id==="resume"?"video":"audio");
 video.preload="none";video.playsInline=true;video.muted=true;video.volume=0;
 video.className="dk-resume-preview-video";video.setAttribute("aria-hidden","true");video.tabIndex=-1;
 const valid=()=>!s.closed&&states.get(tile)===s&&visible(tile);
 const closeGrant=token=>token?Promise.resolve(bridge()?.metroTileMedia("close",{token})).catch(()=>{}):Promise.resolve();
 let startupTimer=0;
 const release=()=>{
  clearTimeout(startupTimer);
  tile.classList.remove("dk-resume-preview-loading");
  const token=s.token;s.token=null;
  video.muted=true;video.volume=0;video.pause();
  if(video.hasAttribute("src")){video.removeAttribute("src");video.load();}
  video.remove();if(states.get(tile)===s||!states.has(tile))tile.classList.remove("dk-resume-preview-playing");
  return closeGrant(token);
 };
 s.release=release;
 const activate=async isCurrent=>{
  const current=()=>valid()&&isCurrent();
  if(!current())return false;
  if(id==="resume")tile.classList.add("dk-resume-preview-loading");
  let g;
  if(id==="radio"||id==="libraryRadio"){
   g=await bridge().metroTileMedia("radio",{id:item.selection.radioStationId});
  }else{
   const row=await store()?.item(item.selection.local.id);
   if(!current()||!row||row.completed||row.continueHidden||row.missing||row.unavailable)return false;
   if(!current())return false;
   // A hidden Player holding this title must not veto a read-only preview.
   // The audio gate ducks the real Player without altering its queue.
   // Snapshot the real resume point for each deliberate hover. Never write
   // position, elapsed viewing time, completion or last-played from a preview.
   g=await bridge().metroTileMedia("resume",{id:row.id,path:row.nativePath,position:Math.max(0,Number(row.position)||0)});
  }
  if(!g?.token||!g.src||!current()){await closeGrant(g?.token);return false;}
  s.token=g.token;
  if(!current()){await release();return false;}
  if(id==="resume"){
   tile.prepend(video);video.preload="auto";
   startupTimer=setTimeout(()=>{if(current()&&!tile.classList.contains("dk-resume-preview-playing")){console.warn("[DK Media Window] Resume preview timed out");s.leave?.();}},20000);
  }
  video.src=g.src;
  return true;
 };
 video.addEventListener("playing",()=>{
  if(!valid()||!s.isAuditioning?.()||!s.token)return;
  const token=s.token;
  void bridge().metroTileMedia("audio",{token,on:true}).then(ok=>{if(!ok&&s.token===token)s.leave?.();else if(s.token!==token||!s.isAuditioning?.())void bridge().metroTileMedia("audio",{token,on:false}).catch(()=>{});}).catch(()=>{if(s.token===token)s.leave?.();});
  if(id==="resume"){clearTimeout(startupTimer);tile.classList.remove("dk-resume-preview-loading");tile.classList.add("dk-resume-preview-playing");}
 });
 video.addEventListener("ended",()=>s.leave?.());
 video.addEventListener("error",()=>{if(s.token){if(id==="resume")console.warn("[DK Media Window] Resume preview media error",video.error?.code||0);s.leave?.();}});
 s.unhover=hover(tile,video,s,activate,release);
}
async function open(tile,callback){await clear(tile);return callback();}
function sweep(){for(const [tile,s] of states)if(!visible(tile))void clear(tile);else if(s.token&&!tile.matches(":hover"))s.leave?.();}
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
  const audibleHover=hovering;
  setPlayerGate(shouldSilencePlayer(data,isVideo,audibleHover,previewMenuOpen()));
  for(const n of tiles){let img=n.querySelector(".dk-player-live-frame");if(!isVideo||!visible(n)){img?.remove();continue;}if(!img){img=document.createElement("img");img.className="dk-player-live-frame";img.alt="";img.draggable=false;img.setAttribute("aria-hidden","true");n.prepend(img);}if(img.src!==data.frame)img.src=data.frame;}
 }catch(_){setPlayerGate(false);}finally{playerBusy=false;}
}
if(typeof document!=="undefined"&&document.querySelector('script[src*="library-home.js"]')){
 document.addEventListener("contextmenu",releaseAudition,true);
 document.addEventListener("pointerdown",event=>{if(event.button===2)releaseAudition();},true);
 setInterval(paintPlayer,150);document.addEventListener("visibilitychange",()=>{if(document.hidden){setPlayerGate(false);playerHoverAt=0;}});window.addEventListener("pagehide",()=>setPlayerGate(false));
}
if(typeof document!=="undefined"){setInterval(sweep,1000);document.addEventListener("visibilitychange",sweep);window.addEventListener("pagehide",()=>{for(const tile of states.keys())void clear(tile);});}
root.DKMetroMediaPreview={attach,clear,open,liveTracker,hover,clock,promptAt,livePosition:(video,instance)=>{const p=livePositions.get(video);return p?.instance===instance?p.position:undefined;}};
if(typeof module==="object"&&module.exports)module.exports={clock,promptAt,hover,attach,clear,liveTracker,shouldSilencePlayer};
})(globalThis);
