/* Profile-local control density; automatic native posture is advisory. */
(function(root,factory){"use strict";const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else api.install(root);})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
const modes=["automatic","desktop","tablet","large"];
const normalize=v=>modes.includes(v)?v:"automatic";
function resolve(mode,posture,touch){mode=normalize(mode);if(mode!=="automatic")return mode;if(posture==="desktop"||posture==="tablet")return posture;return touch?"tablet":"desktop";}
function orientation(width,height){return height>width?"portrait":"landscape";}
function install(w){
 if(!w.DKLibraryBridge?.internalPages||!w.DKProfile)return;
 const doc=w.document,root=doc.documentElement,key=w.DKProfile.key("dk-media-window.control-density.v1");
 let mode="automatic",native="unknown",source="not-checked",candidate=null,streak=0,busy=false;
 try{mode=normalize(w.localStorage.getItem(key));}catch(_){}
 const coarse=w.matchMedia("(any-pointer: coarse)"),touch=()=>coarse.matches||w.navigator.maxTouchPoints>0;
 const updateOrientation=()=>{
  const view=orientation(w.innerWidth,w.innerHeight),screenType=w.screen?.orientation?.type;
  root.dataset.dkViewportOrientation=view;
  root.dataset.dkScreenOrientation=typeof screenType==="string"&&screenType.startsWith("portrait")?"portrait":typeof screenType==="string"&&screenType.startsWith("landscape")?"landscape":view;
 };
 w.addEventListener("resize",updateOrientation);w.screen?.orientation?.addEventListener?.("change",updateOrientation);updateOrientation();
 function apply(){const density=resolve(mode,native,touch());if(root.dataset.dkControlDensity!==density){root.dataset.dkControlDensity=density;w.dispatchEvent(new Event("dk-control-density-change"));}root.dataset.dkControlPreference=mode;}
 async function poll(){
  if(busy||mode!=="automatic"||doc.visibilityState==="hidden")return;busy=true;
  try{
   const p=await w.DKLibraryBridge.tabletPosture?.(),next=["desktop","tablet"].includes(p?.mode)?p.mode:"unknown";
   source=p?.source||"native-unavailable";
   if(candidate!==next){candidate=next;streak=1;}else streak++;
   if(streak>=2)native=next;
  }catch(_){candidate=null;streak=0;source="native-unavailable";}
  finally{busy=false;apply();}
 }
 function set(value){mode=normalize(value);try{w.localStorage.setItem(key,mode);}catch(_){}apply();void poll();}
 function status(){return {mode,density:resolve(mode,native,touch()),native,source,orientation:root.dataset.dkViewportOrientation,screenOrientation:root.dataset.dkScreenOrientation};}
 function panel(){
  const label=doc.createElement("label"),select=doc.createElement("select"),detail=doc.createElement("small");
  label.textContent="Control size ";for(const [v,t] of [["automatic","Automatic (keyboard / tablet)"],["desktop","Desktop"],["tablet","Tablet"],["large","Large"]]){const o=doc.createElement("option");o.value=v;o.textContent=t;select.append(o);}
  select.value=mode;select.onchange=()=>{set(select.value);update();};label.append(select);
  const wrap=doc.createElement("div");wrap.className="dk-control-density-settings";wrap.append(label,detail);
  function update(){const s=status();select.value=s.mode;detail.textContent=s.mode==="automatic"?"Automatic: "+s.density+(s.native==="unknown"?" (touch capability fallback)":" (native posture)"):"Manual: "+s.density;detail.textContent+=" · "+s.orientation;}
  update();const timer=w.setInterval(()=>{if(!wrap.isConnected){w.clearInterval(timer);return;}update();},1000);return wrap;
 }
 w.DKControlDensity=Object.freeze({get:status,set,panel});
 w.addEventListener("storage",e=>{if(e.key===key){mode=normalize(e.newValue);apply();void poll();}});
 w.addEventListener("focus",()=>void poll());doc.addEventListener("visibilitychange",()=>void poll());coarse.addEventListener?.("change",apply);
 w.setInterval(poll,2500);apply();void poll();
}
return Object.freeze({normalize,resolve,orientation,install});
});
