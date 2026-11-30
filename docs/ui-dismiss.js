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
  if(settings&&!settings.contains(event.target)&&!panel?.contains(event.target)&&!event.target.closest?.('[data-menu="settings"]'))settings.open=false;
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
 let scheduled=false;
 function refresh(){
  scheduled=false;for(const d of document.querySelectorAll("dialog[open]"))prepare(d);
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
