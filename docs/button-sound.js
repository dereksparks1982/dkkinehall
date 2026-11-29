(() => {
  "use strict";
  if(!window.DKStandalone&&!window.DKLibraryBridge?.internalPages)return;
  const key="dk-kinehall.button-sound.v1";
  let enabled=true,last=-Infinity;
  const sound=new Audio(new URL("./assets/sound/button-click.wav",document.baseURI).href);
  sound.preload="auto";sound.volume=.32;
  const read=()=>{try{enabled=localStorage.getItem(key)!=="off";}catch(_){}return enabled;};
  const set=value=>{enabled=!!value;try{localStorage.setItem(key,enabled?"on":"off");}catch(_){}};
  read();
  window.DKButtonSound=Object.freeze({enabled:read,set});
  window.addEventListener("storage",event=>{if(event.key===key){read();const input=document.getElementById("buttonSoundEnabled");if(input)input.checked=enabled;}});
  document.addEventListener("change",event=>{if(event.target?.id==="buttonSoundEnabled")set(event.target.checked);},true);
  const play=()=>{
    if(!read()||performance.now()-last<50)return;
    last=performance.now();
    try{sound.currentTime=0;void sound.play().catch(()=>{});}catch(_){}
  };
  let keyboardAt=-Infinity;
  document.addEventListener("keydown",event=>{
    if(!event.isTrusted||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||event.repeat)return;
    const node=event.target instanceof Element?event.target:null;
    if(node?.closest('textarea,select,[contenteditable]:not([contenteditable="false"]),input:not([type="button"]):not([type="range"]):not([type="checkbox"]):not([type="radio"])'))return;
    if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," ","Enter","Escape"].includes(event.key))return;
    if(event.key==="Enter"&&!node?.closest('button,[role="button"],[role="menuitem"],summary,input[type="button"]'))return;
    keyboardAt=performance.now();play();
  },true);
  document.addEventListener("click",event=>{
    if(!event.isTrusted||!read())return;
    const target=event.target instanceof Element?event.target:null;
    const node=target?.closest('button,[role="button"],[role="menuitem"],summary,input[type="button"]');
    if(node){
      if(node.disabled||node.getAttribute("aria-disabled")==="true")return;
    }else{
      // A trusted click is shared by mouse and touch: do not additionally
      // listen to touchend/pointerup, which would duplicate tap feedback.
      if(event.button!==0||!target?.closest("#screen")||
         target.closest('#screenControls,dialog,input,select,textarea,label,a,[contenteditable],.player-context-menu,.media-info,.dk-live-player-tools'))return;
      if(!target.matches("#screen,#media,canvas")&&!target.closest(".empty-screen,.audio-art"))return;
    }
    if(event.detail===0&&performance.now()-keyboardAt<1500)return;
    play();
  },true);
})();

/* Shared floating-dialog movement for both standalone pages. Dropdowns stay anchored. */
(()=>{
 "use strict";
 if(!window.DKStandalone&&!window.DKLibraryBridge?.internalPages)return;
 const key="dk-kinehall.dialog-positions.v1:"+location.pathname;
 let saved={};try{saved=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch(_){}
 const states=new WeakMap();let drag=null;
 const identity=d=>d.id||d.getAttribute("aria-label")||d.querySelector(":scope > h2,:scope > h3,:scope > strong")?.textContent?.trim()||Array.from(d.classList).filter(x=>x!=="dk-dialog-drag-handle").join(".");
 const zoom=d=>Number(d.currentCSSZoom)||Number(getComputedStyle(d).zoom)||1;
 function clamp(d,x,y){
   const r=d.getBoundingClientRect(),z=zoom(d);
   const left=r.left-x*z,top=r.top-y*z;
   // Keep the entire dialog in view where its dimensions permit.
   const nx=Math.min(Math.max(x,(8-left)/z),(Math.max(8,innerWidth-r.width-8)-left)/z);
   const ny=Math.min(Math.max(y,(8-top)/z),(Math.max(8,innerHeight-r.height-8)-top)/z);
   return [nx,ny];
 }
 function put(d,x,y,limit=true){
   const st=states.get(d);if(!st)return;
   st.x=x;st.y=y;d.style.translate=x+"px "+y+"px";
   if(limit){const v=clamp(d,x,y);st.x=v[0];st.y=v[1];d.style.translate=st.x+"px "+st.y+"px";}
 }
 function persist(d){const st=states.get(d),id=identity(d);if(!st||!id)return;saved[id]=[st.x,st.y];try{localStorage.setItem(key,JSON.stringify(saved));}catch(_){}}
 function attach(d){
   if(states.has(d))return;
   const handle=d.querySelector(":scope > .dk-studio-header,:scope > .dk-library-settings-heading,:scope > header,:scope > h2,:scope > h3,:scope > strong,:scope > .dialog-header,:scope > .dialog-heading");
   // Dialogs without a heading get a small accessible drag grip.
   let grip=handle;
   if(!grip){grip=document.createElement("div");grip.className="dk-dialog-drag-grip";grip.setAttribute("aria-hidden","true");grip.textContent="⋯";d.prepend(grip);}
   grip.classList.add("dk-dialog-drag-handle");states.set(d,{x:0,y:0,grip});
   const value=saved[identity(d)];
   if(Array.isArray(value)&&value.every(Number.isFinite))put(d,value[0],value[1]);
   grip.addEventListener("pointerdown",e=>{
     if(e.button!==0||!e.isPrimary||e.target.closest("button,input,select,textarea,a,summary,[contenteditable]"))return;
     const st=states.get(d);drag={d,grip,id:e.pointerId,x:e.clientX,y:e.clientY,ox:st.x,oy:st.y,z:zoom(d)};
     grip.setPointerCapture(e.pointerId);e.preventDefault();
   });
   grip.addEventListener("pointermove",e=>{if(drag?.id!==e.pointerId||drag.d!==d)return;put(d,drag.ox+(e.clientX-drag.x)/drag.z,drag.oy+(e.clientY-drag.y)/drag.z);});
   const end=e=>{if(drag?.id===e.pointerId&&drag.d===d){persist(d);drag=null;}};
   for(const ev of ["pointerup","pointercancel","lostpointercapture"])grip.addEventListener(ev,end);
   grip.addEventListener("dblclick",e=>{if(e.target.closest("button,input,select,textarea,a,summary"))return;e.stopPropagation();put(d,0,0,true);persist(d);});
 }
 function scan(){for(const d of document.querySelectorAll("dialog[open]")){attach(d);const st=states.get(d);if(st&&drag?.d!==d)put(d,st.x,st.y);}}
 new MutationObserver(records=>{if(records.some(r=>r.attributeName==="open"&&r.target.matches("dialog")||r.type==="childList"&&Array.from(r.addedNodes).some(n=>n instanceof Element&&(n.matches("dialog[open]")||n.querySelector("dialog[open]")))))scan();}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
 window.addEventListener("resize",scan);scan();
})();
