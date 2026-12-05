/* Shared standalone dialog dismissal and settings-only scroll navigation. */
(()=>{
 "use strict";
 if(!window.DKLibraryBridge?.internalPages)return;
 const pair=(en,ru)=>document.documentElement.lang==="ru"?ru:en;
 const closeDialog=d=>{if(!d?.open)return false;if(typeof d.requestClose==="function"){d.requestClose();return !d.open;}if(!d.dispatchEvent(new Event("cancel",{cancelable:true})))return false;if(d.open)d.close();return true;};
 const isOutside=(rect,x,y)=>x<rect.left||x>rect.right||y<rect.top||y>rect.bottom;
 const topDialog=()=>{const dialogs=[...document.querySelectorAll("dialog[open]")];return dialogs.filter(d=>{try{return d.matches(":modal");}catch(_){return false;}}).at(-1)||dialogs.at(-1);};
 let outside=null,pendingClick=null;
 document.addEventListener("pointerdown",event=>{
  outside=null;pendingClick=null;
  const d=topDialog();
  if(d&&event.isPrimary&&event.button===0&&isOutside(d.getBoundingClientRect(),event.clientX,event.clientY))
   outside={d,id:event.pointerId,x:event.clientX,y:event.clientY};
 },true);
 document.addEventListener("pointercancel",event=>{if(outside?.id===event.pointerId)outside=null;},true);
 document.addEventListener("pointerup",event=>{
  const start=outside;
  if(!start||start.id!==event.pointerId)return;
  outside=null;
  if(start.d!==topDialog()||Math.hypot(event.clientX-start.x,event.clientY-start.y)>10||!isOutside(start.d.getBoundingClientRect(),event.clientX,event.clientY))return;
  pendingClick=start;
  setTimeout(()=>{if(pendingClick===start)pendingClick=null;},350);
  setTimeout(()=>{if(start.d.open&&start.d===topDialog())closeDialog(start.d);},0);
 },true);
 document.addEventListener("click",event=>{
  const start=pendingClick;
  if(!start||event.detail===0)return;
  pendingClick=null;
  if(Math.hypot(event.clientX-start.x,event.clientY-start.y)>10)return;
  event.preventDefault();event.stopImmediatePropagation();
 },true);
 document.addEventListener("keydown",event=>{
  if(event.key!=="Escape"||event.defaultPrevented)return;const d=topDialog();
  if(d){event.preventDefault();event.stopImmediatePropagation();closeDialog(d);}
 },true);
 document.addEventListener("pointerdown",event=>{
  if(topDialog())return;
  const settings=document.querySelector(".player-bar-settings[open]"),panel=document.getElementById("playerSettingsPanel");
  // The anchored popover owns its outside-click handling, including its trigger.
  if(settings&&!panel?.classList.contains("dk-anchored-settings")&&!settings.contains(event.target)&&!panel?.contains(event.target)&&!event.target.closest?.('[data-menu="settings"],button[data-action="picture"],button[data-action="audio"]'))settings.open=false;
  const info=document.getElementById("mediaInfo");if(info&&!info.hidden&&!info.contains(event.target))info.hidden=true;
  const chapters=document.getElementById("chapterPicker");if(chapters&&!chapters.hidden&&!chapters.contains(event.target)&&!event.target.closest?.("#chapters"))chapters.hidden=true;
 },true);
 // Reuse the dialog's own dismiss button rather than creating a second
 // Close/X control. Keep its existing click handler and disabled/busy guards.
 // "Cancel" is intentionally not treated as a Close command: it may cancel
 // edits or processing instead of merely dismissing the surface.
 const dismissButton=d=>{
  const buttons=[...d.querySelectorAll("button")];
  return buttons.find(b=>b.matches(".dk-ui-close,.dk-movie-details-close,[data-dk-dialog-close]")||
    b.getAttribute("aria-label")==="Close"||b.getAttribute("aria-label")==="Закрыть"||
    b.textContent.trim()==="×"||b.textContent.trim()==="✕")||
   buttons.find(b=>b.type!=="submit"&&/^(Close|Закрыть)$/.test(b.textContent.trim()));
 };
 const prepare=d=>{
  if(!d.open)return;
  const existing=dismissButton(d);
  if(existing){
   if(existing.dataset.dkClosePrepared==="1")return;
   existing.dataset.dkClosePrepared="1";
   existing.type="button";
   existing.classList.add("dk-ui-close");
   existing.textContent="×";
   existing.setAttribute("aria-label",pair("Close","Закрыть"));
   existing.title=existing.getAttribute("aria-label");
   // Buttons that used to live in a footer retain their original listener,
   // but become the single top-right dismiss control.
   if(!existing.closest(".dk-studio-header,.dk-library-settings-heading")&&existing.parentElement!==d)d.prepend(existing);
   return;
  }
  const x=document.createElement("button");x.className="btn dk-ui-close";x.type="button";x.textContent="×";x.dataset.dkClosePrepared="1";
  x.setAttribute("aria-label",pair("Close","Закрыть"));x.title=x.getAttribute("aria-label");x.onclick=()=>closeDialog(d);d.prepend(x);
 };
 // Apply the Player's Resize/Reset convention to larger modal menus.
 // Small confirmation dialogs keep their compact size and existing actions.
 const prepareSizing=d=>{
  if(!d.open||d.classList.contains("dk-menu-no-resize")||d.querySelector(":scope > .dk-menu-size-actions"))return;
  const bounds=d.getBoundingClientRect();
  if(bounds.width<380||bounds.height<180)return;
  d.classList.add("dk-sizeable-menu");
  const actions=document.createElement("div");actions.className="dk-menu-size-actions";
  const reset=document.createElement("button");reset.type="button";reset.className="dk-player-reset";
  reset.textContent="↺";reset.title="Reset window size and position";reset.setAttribute("aria-label",reset.title);
  const grip=document.createElement("button");grip.type="button";grip.className="dk-player-resize";
  grip.textContent="◢";grip.title="Drag to resize window";grip.setAttribute("aria-label",grip.title);
  const keys=["position","inset","top","left","right","bottom","margin","transform","width","height","max-width","max-height","min-width","min-height"];
  let original=null,cancelPointer=null;
  const clamp=(v,min,max)=>Math.min(Math.max(v,min),Math.max(min,max));
  const snapshot=()=>{
   const rect=d.getBoundingClientRect(),zoom=rect.width/Math.max(1,d.offsetWidth)||1;
   if(!original)original=keys.map(k=>[k,d.style.getPropertyValue(k),d.style.getPropertyPriority(k)]);
   return {rect,zoom};
  };
  const layout=(left,top,width,height,z)=>{
   const w=clamp(width,Math.min(300*z,innerWidth-left),innerWidth-left),h=clamp(height,Math.min(160*z,innerHeight-top),innerHeight-top);
   const set=(key,value)=>d.style.setProperty(key,value,"important");
   set("position","fixed");set("inset","auto");set("margin","0");set("transform","none");
   set("left",left/z+"px");set("top",top/z+"px");
   set("max-width","none");set("max-height","none");set("min-width","0");set("min-height","0");
   set("width",w/z+"px");set("height",h/z+"px");
  };
  const restore=()=>{cancelPointer?.();if(original){for(const [key,value,priority] of original){if(value)d.style.setProperty(key,value,priority);else d.style.removeProperty(key);}original=null;}};
  reset.onclick=restore;d.addEventListener("close",restore);
  const startPointer=(element,event,move)=>{
   if(event.button!==0&&event.pointerType!=="touch")return;
   event.preventDefault();event.stopPropagation();cancelPointer?.();
   const {rect,zoom}=snapshot(),id=event.pointerId,x=event.clientX,y=event.clientY;
   element.setPointerCapture(id);
   const onMove=e=>{if(e.pointerId===id){e.preventDefault();move(rect,zoom,e.clientX-x,e.clientY-y);}};
   const end=e=>{if(e.pointerId!==id)return;for(const type of ["pointerup","pointercancel","lostpointercapture"])element.removeEventListener(type,end);element.removeEventListener("pointermove",onMove);cancelPointer=null;if(element.hasPointerCapture(id))element.releasePointerCapture(id);};
   cancelPointer=()=>end({pointerId:id});element.addEventListener("pointermove",onMove);
   for(const type of ["pointerup","pointercancel","lostpointercapture"])element.addEventListener(type,end);
  };
  grip.addEventListener("pointerdown",event=>startPointer(grip,event,(r,z,dx,dy)=>layout(r.left,r.top,r.width+dx,r.height+dy,z)));
  const heading=d.querySelector(":scope > h2,:scope > header,:scope > .dk-discover-details-head,:scope > .dk-studio-header,:scope > .dk-library-settings-heading");
  if(heading){heading.classList.add("dk-dialog-drag-handle");heading.addEventListener("pointerdown",event=>{
   if(event.target.closest("button,a,input,select,textarea"))return;
   startPointer(heading,event,(r,z,dx,dy)=>layout(clamp(r.left+dx,0,innerWidth-r.width),clamp(r.top+dy,0,innerHeight-r.height),r.width,r.height,z));
  });}
  grip.addEventListener("keydown",event=>{
   if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key))return;
   event.preventDefault();const {rect:r,zoom:z}=snapshot(),step=event.shiftKey?80:25;
   layout(r.left,r.top,r.width+(event.key==="ArrowRight"?step:event.key==="ArrowLeft"?-step:0),r.height+(event.key==="ArrowDown"?step:event.key==="ArrowUp"?-step:0),z);
  });
  actions.append(reset,grip);d.append(actions);
 };
 let scheduled=false;
 function refresh(){
  scheduled=false;for(const d of document.querySelectorAll("dialog[open]")){prepare(d);prepareSizing(d);}
  for(const panel of [document.getElementById("dkInlineLibrarySettings"),document.getElementById("playerSettingsPanel")]){
   if(!panel||!panel.getClientRects().length)continue;
   let b=panel.querySelector(":scope > .dk-settings-back-top");
   if(!b){b=document.createElement("button");b.type="button";b.className="btn dk-settings-back-top";b.hidden=true;b.onclick=()=>panel.scrollTo({top:0,behavior:"smooth"});panel.append(b);}
   const label=pair("Back to Top","Наверх");if(b.textContent!==label)b.textContent=label;
   const extra=b.hidden?0:b.offsetHeight+12;const needed=panel.scrollHeight-extra>panel.clientHeight+8;
   if(b.hidden===needed)b.hidden=!needed;
  }
 }
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(refresh);}};
 new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open","hidden"]});
 window.addEventListener("resize",schedule);document.addEventListener("dk-settings-layout",schedule,true);schedule();
})();
