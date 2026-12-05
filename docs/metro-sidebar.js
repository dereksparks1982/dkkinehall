/* Metro sidebar: shared Start packing, independent preferences, original navigation nodes. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKMetroSidebar=api;})(globalThis,function(){
"use strict";
const key="dk-kinehall.sidebar.metro.v1",profilesKey=key+".layouts.v1";
const integer=(x,min,max,fallback)=>Number.isFinite(x)?Math.max(min,Math.min(max,Math.round(x))):fallback;
const preset={dkNavHome:[0,0,4,2],dkNavLibrary:[0,2,4,2],tabMovies:[0,4,2,2],tabTV:[2,4,2,2],libraryLiveTV:[0,6,4,2],libraryRadio:[0,8,2,2],dkNavWatch:[2,8,2,2],dkNavCollections:[0,10,2,2],dkNavRecordings:[2,10,2,2],showPlayer:[0,12,4,1],dkNavAddons:[0,13,1,1],dkNavSkins:[1,13,1,1],librarySettings:[2,13,1,1],dkSidebarServer:[3,13,1,1]};
function defaults(ids){return {version:2,width:null,locked:false,priority:null,tiles:ids.map((id,i)=>{const [x,y,w,h]=preset[id]||[0,14+i,2,2];return {id,x,y,w,h,color:null,locked:false,live:true};})};}
function normalize(raw,ids){
 const d=defaults(ids),known=new Map((Array.isArray(raw?.tiles)?raw.tiles:[]).filter(t=>t&&ids.includes(t.id)).map(t=>[t.id,t]));
 d.width=integer(raw?.width,170,520,null);d.locked=raw?.locked===true;d.priority=ids.includes(raw?.priority)?raw.priority:null;
 d.tiles=d.tiles.map(t=>{const v=known.get(t.id);if(!v)return t;const color=/^#[0-9a-f]{6}$/i.test(v.color)?v.color:null,locked=v.locked===true;
 if(raw?.version!==2&&v.x===0&&v.y===ids.indexOf(t.id)&&v.w===0&&v.h===1)return {...t,color,locked};
 return {id:t.id,x:integer(v.x,0,11,t.x),y:integer(v.y,0,200,t.y),w:integer(v.w,0,12,t.w),h:integer(v.h,1,6,t.h),color,locked,live:v.live!==false};});return d;
}
const cleanName=value=>String(value??"").trim().replace(/\s+/g," ").slice(0,60);
function normalizeProfiles(raw,ids,legacy){
 const out={active:"default",working:normalize(raw?.working||legacy,ids),layouts:{}};
 for(const [id,item] of Object.entries(raw?.layouts&&typeof raw.layouts==="object"?raw.layouts:{}).slice(0,100)){
  if(!/^sidebar-[a-z0-9-]{1,80}$/i.test(id)||!cleanName(item?.name)||!Array.isArray(item?.saved?.tiles))continue;
  out.layouts[id]={name:cleanName(item.name),saved:normalize(item.saved,ids),working:normalize(item.working||item.saved,ids)};
 }
 if(Object.hasOwn(out.layouts,raw?.active))out.active=raw.active;
 return out;
}
function attach({shell,side,nav,bottom,pack,getMedia,openMedia}){
 if(!shell||!side||!nav||!bottom||typeof pack!=="function"||side.dataset.sidebarInstalled)return;
 side.dataset.sidebarInstalled="true";
 const root=document.documentElement,wrap=document.createElement("div");wrap.className="dk-sidebar-grid";nav.before(wrap);wrap.append(nav,bottom);
 const buttons=[...wrap.querySelectorAll("button.dk-cinema-nav-button,#dkSidebarServer")],byId=new Map(buttons.map(b=>[b.id,b])),ids=[...byId.keys()];
 let layout;try{layout=normalize(JSON.parse(localStorage.getItem(key)),ids);if(localStorage.getItem("dk-kinehall.windows-sidebar-gold.v1")!=="yes"){const t=layout.tiles.find(t=>t.id==="dkNavHome");if(t)t.color=null;localStorage.setItem("dk-kinehall.windows-sidebar-gold.v1","yes");}}catch(_){layout=defaults(ids);}
 let profiles;try{profiles=normalizeProfiles(JSON.parse(localStorage.getItem(profilesKey)),ids,layout);}catch(_){profiles=normalizeProfiles(null,ids,layout);}
 const purpleMigration="dk-kinehall.windows-sidebar-purple.v3";try{if(localStorage.getItem(purpleMigration)!=="yes"){for(const state of [profiles.working,...Object.values(profiles.layouts).flatMap(p=>[p.saved,p.working])]){const t=state.tiles.find(t=>t.id==="dkNavHome");if(t)t.color=null;}localStorage.setItem(profilesKey,JSON.stringify(profiles));localStorage.setItem(purpleMigration,"yes");}}catch(_){}
 layout=normalize(profiles.active==="default"?profiles.working:profiles.layouts[profiles.active].working,ids);
 const grip=document.createElement("div");grip.className="dk-sidebar-width-grip";grip.title="Drag to resize sidebar";grip.tabIndex=0;grip.setAttribute("role","separator");grip.setAttribute("aria-label","Sidebar width");grip.setAttribute("aria-orientation","vertical");side.append(grip);
 let cols=3,step=60,rowStep=60,rects=new Map(),drag=null,wd=null,menu=null,suppress=0,undo=[];
 const active=()=>root.dataset.dkAppearance==="metro"&&!shell.classList.contains("dk-cinema-collapsed")&&!shell.classList.contains("dk-start-shell")&&innerWidth>620;
 const snapshot=()=>{undo.push(JSON.stringify(layout));if(undo.length>25)undo.shift();};
 const save=()=>{const copy=normalize(layout,ids);if(profiles.active==="default")profiles.working=copy;else if(profiles.layouts[profiles.active])profiles.layouts[profiles.active].working=copy;try{localStorage.setItem(profilesKey,JSON.stringify(profiles));localStorage.setItem(key,JSON.stringify(layout));return true;}catch(_){return false;}};
 const tile=id=>layout.tiles.find(t=>t.id===id);
 const liveIDs=new Set(["dkNavLibrary","tabMovies","tabTV","libraryLiveTV","libraryRadio","dkNavWatch","dkNavCollections","showPlayer"]);
 function draw(){
  const on=active();side.classList.toggle("dk-sidebar-tiles-active",on);side.classList.toggle("dk-sidebar-edit-locked",layout.locked);shell.classList.toggle("dk-sidebar-custom",on&&!!layout.width);
  if(layout.width)shell.style.setProperty("--dk-sidebar-custom-width",layout.width+"px");else shell.style.removeProperty("--dk-sidebar-custom-width");
  grip.setAttribute("aria-valuemin","170");grip.setAttribute("aria-valuemax","520");grip.setAttribute("aria-valuenow",String(Math.round(side.getBoundingClientRect().width)));
  if(!on||!wrap.clientWidth)return;
  if(!drag){const zoom=side.getBoundingClientRect().width/(side.offsetWidth||1)||1;cols=Math.max(4,Math.min(12,Math.floor(wrap.clientWidth*zoom/44)));step=(wrap.clientWidth+3)/cols;rowStep=step;}
  wrap.style.setProperty("--sidebar-cols",String(cols));wrap.style.setProperty("--sidebar-cell",Math.max(20,rowStep-3)+"px");
  rects=pack(layout.tiles.map(t=>({...t,w:t.w||cols})),cols,layout.priority);
  for(const t of layout.tiles){const b=byId.get(t.id),p=rects.get(t.id);if(!p)continue;b.style.gridColumn=(p.x+1)+" / span "+p.w;b.style.gridRow=(p.y+1)+" / span "+p.h;b.dataset.sidebarCompact=String(p.w===1&&p.h===1);b.dataset.sidebarTall=String(p.h>1);b.dataset.sidebarLocked=String(layout.locked||t.locked);
   if(t.color){b.style.setProperty("--dk-sidebar-tile-color",t.color);const rgb=[1,3,5].map(i=>parseInt(t.color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);b.style.setProperty("--dk-sidebar-tile-ink",.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?"#181818":"#fff");}else{b.style.removeProperty("--dk-sidebar-tile-color");b.style.removeProperty("--dk-sidebar-tile-ink");}
  }
 }
 function change(fn){snapshot();fn();save();draw();}
 function close(){menu?.remove();menu=null;}
 function nameDialog(title,initial,accept){
  const dialog=document.createElement("dialog"),form=document.createElement("form"),heading=document.createElement("h2"),label=document.createElement("label"),input=document.createElement("input"),actions=document.createElement("div"),cancel=document.createElement("button"),submit=document.createElement("button"),error=document.createElement("p");
  dialog.className="dk-sidebar-name-dialog";heading.textContent=title;label.textContent="Layout name";input.type="text";input.maxLength=60;input.required=true;input.value=initial;label.append(input);error.setAttribute("role","alert");cancel.type="button";cancel.textContent="Cancel";cancel.onclick=()=>dialog.close();submit.type="submit";submit.textContent="Save";actions.append(cancel,submit);form.append(heading,label,error,actions);dialog.append(form);document.body.append(dialog);
  form.onsubmit=e=>{e.preventDefault();const name=cleanName(input.value);if(!name){error.textContent="Enter a layout name.";return;}const message=accept(name);if(message){error.textContent=message;return;}dialog.close();};dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();input.focus();input.select();
 }
 const currentName=()=>profiles.layouts[profiles.active]?.name||"Default Sidebar";
 const nameTaken=(name,except)=>name.toLowerCase()==="default sidebar"||Object.entries(profiles.layouts).some(([id,item])=>id!==except&&item.name.toLowerCase()===name.toLowerCase());
 function activateLayout(id){
  if(id!=="default"&&!Object.hasOwn(profiles.layouts,id)||id===profiles.active||drag||wd)return;
  save();profiles.active=id;layout=normalize(id==="default"?profiles.working:profiles.layouts[id].working,ids);undo=[];save();draw();liveTick();
 }
 function captureLayout(){const copy=normalize(layout,ids);if(copy.width===null&&side.getBoundingClientRect().width>=170)copy.width=integer(side.getBoundingClientRect().width,170,520,null);return copy;}
 function saveNamed(duplicate=false){
  if(Object.keys(profiles.layouts).length>=100){alert("Sidebar layout limit reached (100).");return;}
  nameDialog(duplicate?"Duplicate sidebar layout":"Save sidebar layout as",duplicate?currentName()+" copy":"",name=>{
   if(nameTaken(name))return "A layout with this name already exists.";
   if(drag||wd)return "Finish moving or resizing the tile first.";
   if(!save())return "Could not save sidebar preferences.";
   const id="sidebar-"+crypto.randomUUID(),copy=captureLayout(),previous=profiles.active;
   profiles.layouts[id]={name,saved:normalize(copy,ids),working:normalize(copy,ids)};profiles.active=id;
   const oldLayout=layout;layout=copy;if(!save()){delete profiles.layouts[id];profiles.active=previous;layout=oldLayout;return "Could not save the named layout.";}
   undo=[];draw();liveTick();return "";
  });
 }
 function renameNamed(){const id=profiles.active;if(!profiles.layouts[id])return;nameDialog("Rename sidebar layout",currentName(),name=>{if(nameTaken(name,id))return "A layout with this name already exists.";const old=profiles.layouts[id].name;profiles.layouts[id].name=name;if(!save()){profiles.layouts[id].name=old;return "Could not save the new name.";}return "";});}
 function updateNamed(){const item=profiles.layouts[profiles.active];if(!item)return;const old=item.saved;item.saved=captureLayout();if(!save()){item.saved=old;alert("Could not update the saved layout.");}}
 function deleteNamed(){const id=profiles.active;if(!profiles.layouts[id]||!confirm("Delete sidebar layout "+currentName()+"?"))return;const old=profiles.layouts[id],oldLayout=layout;delete profiles.layouts[id];profiles.active="default";layout=normalize(profiles.working,ids);if(!save()){profiles.layouts[id]=old;profiles.active=id;layout=oldLayout;alert("Could not delete the layout.");return;}undo=[];draw();liveTick();}
 function resetCurrent(){if(!confirm("Restore "+currentName()+" to its saved arrangement?"))return;change(()=>{layout=profiles.active==="default"?defaults(ids):normalize(profiles.layouts[profiles.active].saved,ids);});liveTick();}

 function openMenu(e,b){
  if(!active())return;e.preventDefault();e.stopPropagation();close();const t=b&&tile(b.id);menu=document.createElement("div");menu.className="dk-sidebar-tile-menu";menu.setAttribute("role","menu");
  const action=(label,fn)=>{const x=document.createElement("button");x.type="button";x.textContent=label;x.setAttribute("role","menuitem");x.onclick=()=>{close();fn();};menu.append(x);};
  if(t){
   const selection=faces.get(t.id)?.item?.selection,fav=window.DKExperimental?.favoriteLabel(selection,t.id,window.DKCollections);if(fav)action(fav,()=>window.DKExperimental.toggleTileFavorite(selection,t.id,window.DKCollections));
   if(t.id==="dkNavLibrary"){action("Open Library",()=>b.click());if(selection)action("View displayed title",()=>openMedia(selection,t.id));}
   if(liveIDs.has(t.id))action(t.live===false?"Enable live tile":"Disable live tile",()=>{change(()=>{t.live=t.live===false;});if(t.live===false){if(t.id==="libraryLiveTV")stopPreview();clearFace(t.id);}else due.set(t.id,0);});
   if(!layout.locked&&!t.locked){
    const p=rects.get(t.id);if(p)window.DKExperimental?.resizeMenu(menu,{width:p.w,height:p.h,maxWidth:cols,maxHeight:6,close,apply:(w,h)=>{if(layout.locked||t.locked)return;const before=new Map(buttons.map(n=>[n.id,n.getBoundingClientRect()]));snapshot();for(const item of layout.tiles){const r=rects.get(item.id);if(r)Object.assign(item,{x:r.x,y:r.y});}t.w=w;t.h=h;t.x=Math.min(p.x,cols-w);layout.priority=t.id;draw();for(const item of layout.tiles){const r=rects.get(item.id);if(r)Object.assign(item,{x:r.x,y:r.y});}layout.priority=null;save();window.DKExperimental?.animateTilePositions(byId,before);}});
    action("Tile colour…",()=>{const c=getComputedStyle(b).getPropertyValue("--metro-role").trim();window.DKColourPicker.open({title:b.textContent.trim()||"Sidebar tile",current:t.color,fallback:c,apply:colour=>{if(layout.locked||t.locked||tile(t.id)!==t)return;change(()=>{t.color=colour||null;});}});});
    action("Reset tile",()=>change(()=>{Object.assign(t,defaults(ids).tiles.find(x=>x.id===t.id));layout.priority=t.id;}));
   }
   if(!layout.locked)action(t.locked?"Unlock tile":"Lock tile",()=>change(()=>{t.locked=!t.locked;}));
  }
  const heading=document.createElement("div");heading.className="dk-sidebar-layout-heading";heading.textContent="SIDEBAR LAYOUTS · "+currentName();menu.append(heading);
  action((profiles.active==="default"?"✓ ":"")+"Default Sidebar",()=>activateLayout("default"));
  for(const [id,item] of Object.entries(profiles.layouts).sort((a,b)=>a[1].name.localeCompare(b[1].name)))action((profiles.active===id?"✓ ":"")+item.name,()=>activateLayout(id));
  action("Save Sidebar Layout As…",()=>saveNamed());
  action("Duplicate Sidebar Layout…",()=>saveNamed(true));
  if(profiles.active!=="default"){action("Update Saved Layout",updateNamed);action("Rename Saved Layout…",renameNamed);action("Delete Saved Layout…",deleteNamed);}
  action(layout.locked?"Unlock sidebar":"Lock sidebar",()=>change(()=>{layout.locked=!layout.locked;}));
  action("Undo layout change",()=>{if(undo.length){layout=normalize(JSON.parse(undo.pop()),ids);save();draw();}});
  action("Reset sidebar layout",resetCurrent);
  document.body.append(menu);const br=b?.getBoundingClientRect(),mr=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(e.clientX||br?.left||8,innerWidth-mr.width-4))+"px";menu.style.top=Math.max(4,Math.min(e.clientY||br?.bottom||8,innerHeight-mr.height-4))+"px";menu.querySelector("button")?.focus();
 }
 for(const b of buttons){
  const ns="http://www.w3.org/2000/svg",glyph=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
  glyph.setAttribute("viewBox","0 0 24 24");glyph.setAttribute("aria-hidden","true");glyph.setAttribute("class","dk-sidebar-metro-glyph");
  path.setAttribute("fill","currentColor");path.setAttribute("fill-rule","evenodd");path.setAttribute("d",b.id==="dkNavHome"?"M28.5 15.5 L64 46.3 L99.5 15.5 L99.5 61.1 L87.8 61.1 L87.8 38 L64 59.5 L40.2 38 L40.2 61.1 L28.5 61.1 Z M28.5 112.5 L64 81.7 L99.5 112.5 L99.5 66.9 L87.8 66.9 L87.8 90 L64 68.5 L40.2 90 L40.2 66.9 L28.5 66.9 Z M10 64 L64 62.5 L118 64 L64 65.5 Z":window.DKExperimental?.glyphs?.[b.id]||"M5 2l17 10L5 22z");if(b.id==="dkNavHome"){glyph.setAttribute("viewBox","0 0 128 128");path.setAttribute("fill","currentColor");path.setAttribute("fill-rule","nonzero");}glyph.append(path);b.prepend(glyph);
  const handle=document.createElement("span");handle.className="dk-sidebar-tile-grip";handle.title="Drag to resize";handle.setAttribute("aria-hidden","true");b.append(handle);
  b.addEventListener("pointerdown",e=>{if(!active()||layout.locked||e.button!==0||drag||e.target.closest(".dk-sidebar-live-arrows,.dk-sidebar-live-favorite"))return;const t=tile(b.id),p=rects.get(b.id);if(!p||t.locked)return;drag={b,t,p,id:e.pointerId,x:e.clientX,y:e.clientY,scroll:side.scrollTop,resize:e.target===handle,old:{...t},priority:layout.priority,moved:false,initial:new Map(rects),bounds:b.getBoundingClientRect(),target:null,ghost:null};b.setPointerCapture(e.pointerId);});
  b.addEventListener("pointermove",e=>{
   const d=drag;if(!d||d.id!==e.pointerId||d.b!==b)return;const zoom=side.getBoundingClientRect().width/(side.offsetWidth||1)||1,dx=(e.clientX-d.x)/zoom,dy=(e.clientY-d.y)/zoom+side.scrollTop-d.scroll;
   if(!d.moved&&Math.hypot(dx,dy)<(d.resize?5:8))return;
   if(!d.moved){snapshot();d.moved=true;b.classList.add("dk-sidebar-dragging");if(!d.resize){const ghost=b.cloneNode(true);ghost.removeAttribute("id");ghost.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));ghost.querySelectorAll("video,.dk-sidebar-tile-grip,.dk-sidebar-live-arrows,.dk-sidebar-live-favorite").forEach(n=>n.remove());ghost.classList.add("dk-sidebar-floating");ghost.setAttribute("aria-hidden","true");ghost.tabIndex=-1;Object.assign(ghost.style,{position:"fixed",left:d.bounds.left+"px",top:d.bounds.top+"px",width:d.bounds.width+"px",height:d.bounds.height+"px",background:getComputedStyle(b).backgroundColor,color:getComputedStyle(b).color,pointerEvents:"none",zIndex:"10001"});document.body.append(ghost);d.ghost=ghost;}}
   e.preventDefault();if(!d.resize){if(d.ghost)d.ghost.style.transform="translate3d("+(e.clientX-d.x)+"px,"+(e.clientY-d.y)+"px,0)";const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest("button"),next=hit&&hit!==b&&byId.get(hit.id)===hit&&!tile(hit.id)?.locked?hit:null;if(d.target!==next){d.target?.classList.remove("dk-tile-drop-target");d.target=next;next?.classList.add("dk-tile-drop-target");}return;}
   const mx=Math.round(dx/step),my=Math.round(dy/rowStep);d.t.x=d.p.x;d.t.y=d.p.y;d.t.w=integer(d.p.w+mx,1,cols-d.p.x,1);d.t.h=integer(d.p.h+my,1,6,1);layout.priority=d.t.id;draw();
  });
  const finish=(e,cancel=false)=>{
   const d=drag;if(!d||d.b!==b||e&&e.pointerId!==d.id)return;
   const hit=!cancel&&!d.resize&&e?document.elementFromPoint(e.clientX,e.clientY):null,targetNode=hit?.closest("button"),target=targetNode&&targetNode!==b&&byId.get(targetNode.id)===targetNode?tile(targetNode.id):null;
   const before=new Map(buttons.map(n=>[n.id,n.getBoundingClientRect()]));drag=null;d.target?.classList.remove("dk-tile-drop-target");d.ghost?.remove();b.classList.remove("dk-sidebar-dragging");if(b.hasPointerCapture(d.id))b.releasePointerCapture(d.id);
   if(d.moved||d.resize)suppress=Date.now()+450;if(!d.moved)return;
   if(cancel||target?.locked||!d.resize&&!wrap.contains(hit)){Object.assign(d.t,d.old);layout.priority=d.priority;undo.pop();draw();return;}
   if(!d.resize){for(const item of layout.tiles){const p=d.initial.get(item.id);if(p)Object.assign(item,{x:p.x,y:p.y});}if(!target||!window.DKExperimental?.swapTilePositions(d.t,target,d.initial)){const bounds=wrap.getBoundingClientRect(),zoom=side.getBoundingClientRect().width/(side.offsetWidth||1)||1;d.t.x=integer(Math.round((e.clientX-bounds.left-(d.x-d.bounds.left))/zoom/step),0,cols-d.p.w,0);const bottom=Math.max(0,...[...d.initial.values()].map(p=>p.y+p.h));d.t.y=integer(Math.round((e.clientY-bounds.top-(d.y-d.bounds.top))/zoom/rowStep),0,bottom,0);}}
   layout.priority=d.t.id;draw();for(const item of layout.tiles){const p=rects.get(item.id);if(p)Object.assign(item,{x:p.x,y:p.y});}layout.priority=null;save();if(!d.resize)window.DKExperimental?.animateTilePositions(byId,before);
  };
  b.addEventListener("pointerup",finish.bind(null));b.addEventListener("pointercancel",e=>finish(e,true));b.addEventListener("lostpointercapture",e=>finish(e,true));
  b.addEventListener("contextmenu",e=>openMenu(e,b));b.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")openMenu(e,b);});
 }
 // Capture before the existing navigation callbacks, even on a cancelled drag.
 side.addEventListener("click",e=>{
  if(e.target.closest(".dk-sidebar-live-favorite:not([hidden])"))return;
  if(Date.now()<suppress||e.target.closest(".dk-sidebar-tile-grip")){e.preventDefault();e.stopImmediatePropagation();return;}
  if(!e.isTrusted||!liveActive()||e.target.closest(".dk-sidebar-live-arrows,.dk-sidebar-live-favorite"))return;
  const b=e.target.closest("button"),id=b?.id;if(tile(id)?.live===false||id==="showPlayer")return;
  if(id!=="libraryRadio"&&b&&arrows.has(id)&&!arrows.get(id).wrap.hidden&&b.dataset.dkTilePointer==="touch"&&e.detail!==0&&!b.classList.contains("dk-tile-controls-visible")){showSidebarControls(b);e.preventDefault();e.stopImmediatePropagation();return;}
   if(id==="dkNavLibrary"&&b.getAttribute("aria-current")!=="page")return;
  if(id==="libraryLiveTV"){if(preview?.ready){const row=preview.row;e.preventDefault();e.stopImmediatePropagation();stopPreview();void window.DKLiveTV?.playMetroTV(row);}else stopPreview();return;}
  const item=faces.get(id)?.item;if(item?.selection&&typeof openMedia==="function"){e.preventDefault();e.stopImmediatePropagation();if(id==="libraryRadio"){if(window.DKLiveTV?.playMetroRadio)void window.DKLiveTV.playMetroRadio(item.selection,()=>window.DKMetroMediaPreview?.clear(b));else b.click();}else if(id==="resume")void window.DKMetroMediaPreview.open(b,()=>openMedia(item.selection,id));else openMedia(item.selection,id);}
 },true);
 side.addEventListener("contextmenu",e=>{if(!e.target.closest("button"))openMenu(e,null);});
 document.addEventListener("pointerdown",e=>{if(menu&&!menu.contains(e.target))close();},true);
 document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
 grip.addEventListener("pointerdown",e=>{if(!active()||layout.locked||e.button!==0)return;snapshot();wd={id:e.pointerId,x:e.clientX,width:side.getBoundingClientRect().width,old:layout.width};grip.setPointerCapture(e.pointerId);e.preventDefault();});
 grip.addEventListener("pointermove",e=>{if(wd?.id!==e.pointerId)return;layout.width=integer(wd.width+e.clientX-wd.x,170,Math.min(520,innerWidth-350),220);draw();});
 function widthEnd(e,cancel=false){if(wd?.id!==e.pointerId)return;const old=wd.old;wd=null;if(cancel){layout.width=old;undo.pop();}else save();if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);draw();}
 grip.addEventListener("pointerup",e=>widthEnd(e));grip.addEventListener("pointercancel",e=>widthEnd(e,true));grip.addEventListener("lostpointercapture",e=>widthEnd(e,true));
 grip.addEventListener("keydown",e=>{if(!active()||layout.locked||!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();change(()=>{layout.width=integer(side.getBoundingClientRect().width+(e.key==="ArrowRight"?16:-16),170,520,220);});});
 // Use Home's existing media resolver and rotation cadence. The desktop
 // owns one TV preview grant, so the sidebar releases it before Home opens.
 const faces=new Map(),due=new Map(),pending=new Set(),histories=new Map(),arrows=new Map(),stars=new Map();
 const showSidebarControls=b=>{for(const n of buttons)n.classList.toggle("dk-tile-controls-visible",n===b);};
 const hideSidebarControls=()=>showSidebarControls(null);
 document.addEventListener("pointerdown",e=>{for(const n of buttons)if(!n.contains(e.target))n.classList.remove("dk-tile-controls-visible");},true);
 document.addEventListener("pointermove",e=>{if(e.pointerType==="touch")return;const hit=document.elementFromPoint(e.clientX,e.clientY);for(const n of buttons)if(!hit||!n.contains(hit))n.classList.remove("dk-tile-controls-visible");},true);
 window.addEventListener("blur",hideSidebarControls);
 document.addEventListener("keydown",e=>{if(e.key==="Escape")hideSidebarControls();});
 function syncFavorite(id){const star=stars.get(id);if(star)window.DKExperimental?.paintTileFavorite(star,faces.get(id)?.item?.selection,id,window.DKCollections);}
 const refreshFavorites=()=>{for(const id of stars.keys())syncFavorite(id);};window.addEventListener("dk-favorites-changed",refreshFavorites);window.addEventListener("dk-radio-favorites-changed",refreshFavorites);
 let generation=0,previewEpoch=0,preview=null,previewPending=false,previewDue=0,previewPrevious="",previewHistory=[],previewIndex=-1,wasLive=false;
 const liveActive=()=>active()&&!document.hidden&&side.isConnected&&side.getClientRects().length>0;
 const delay=id=>id==="showPlayer"?4000:window.DKExperimental?.intervalFor?.(id)||30000;
 function clearFace(id){
  const b=byId.get(id),old=faces.get(id);if(old?.url)URL.revokeObjectURL(old.url);
  void window.DKMetroMediaPreview?.clear(b);old?.node?.remove();old?.caption?.remove();faces.delete(id);syncFavorite(id);b?.classList.remove("dk-sidebar-live-face","dk-sidebar-live-radio");
  if(b){const label=b.querySelector(".dk-cinema-nav-label")?.textContent||id;b.title=label;b.setAttribute("aria-label",label);}
 }
 function setFace(id,item){
  const b=byId.get(id);if(!b||!item?.selection||window.DKLibraryMediaAvailable?.(item)===false)return;clearFace(id);
  const art=document.createElement("img"),caption=document.createElement("span");caption.className="dk-sidebar-live-caption";caption.textContent=[item.selection.name,item.selection.music?[item.selection.music.artist,item.selection.music.title].filter(Boolean).join(" · "):""].filter(Boolean).join(" · ");
  let url="";if(item.blob instanceof Blob){url=URL.createObjectURL(item.blob);art.className="dk-sidebar-live-art";art.alt="";art.draggable=false;art.src=url;b.prepend(art);}
  b.append(caption);b.classList.add("dk-sidebar-live-face");b.classList.toggle("dk-sidebar-live-radio",id==="libraryRadio"||item.selection.radio===true);
  b.title=(b.querySelector(".dk-cinema-nav-label")?.textContent||id)+" · "+caption.textContent;b.setAttribute("aria-label",b.title);
  faces.set(id,{item,url,node:url?art:null,caption});window.DKMetroMediaPreview?.attach(b,id,item);syncArrows(id);syncFavorite(id);
 }
 function syncArrows(id){
  const a=arrows.get(id);if(!a)return;const h=histories.get(id),available=id==="libraryLiveTV"?previewIndex>0:!!h&&h.index>0;
  a.prev.setAttribute("aria-disabled",String(!available));a.next.setAttribute("aria-disabled",String(id==="libraryLiveTV"?previewPending:pending.has(id)));
  a.wrap.hidden=tile(id)?.live===false;
 }
 async function refreshFace(id,force=false){
  const b=byId.get(id);if(!liveActive()||tile(id)?.live===false||pending.has(id)||!b||(!force&&id!=="showPlayer"&&b.matches(":hover"))||typeof getMedia!=="function")return;
  const token=generation;pending.add(id);syncArrows(id);
  try{const item=await getMedia(id,[...faces.entries()].filter(([k])=>k!==id).map(([,v])=>v.item?.key).filter(Boolean),faces.get(id)?.item?.key);
   if(token!==generation||!liveActive()||tile(id)?.live===false||(!force&&id!=="showPlayer"&&faces.has(id)&&b.matches(":hover")))return;
   if(!item?.selection||window.DKLibraryMediaAvailable?.(item)===false){clearFace(id);return;}
   if(id!=="showPlayer"){let h=histories.get(id)||{items:[],index:-1};if(h.items[h.index]?.key!==item.key){h.items=h.items.slice(0,h.index+1);h.items.push(item);if(h.items.length>5)h.items.shift();h.index=h.items.length-1;}else h.items[h.index]=item;histories.set(id,h);}
   setFace(id,item);
  }catch(_){}finally{pending.delete(id);due.set(id,Date.now()+(!faces.has(id)||faces.get(id)?.item?.cached?1500:delay(id)));syncArrows(id);}
 }
 function stopPreview(){
  previewEpoch++;const old=preview,owned=!!old||previewPending;preview=null;previewPending=false;previewDue=Date.now()+30000;
  if(old){old.unhover?.();old.video.onplaying=old.video.onerror=old.video.onended=null;old.video.pause();old.video.removeAttribute("src");old.video.load();old.video.remove();clearFace("libraryLiveTV");}
  if(owned)void window.DKLibraryBridge?.metroTVPreview?.("stop").catch(()=>{});
  syncArrows("libraryLiveTV");
 }
 async function startPreview(row=null,index=null){
  const b=byId.get("libraryLiveTV"),bridge=window.DKLibraryBridge,api=window.DKLiveTV;
  if(!liveActive()||shell.querySelector("main.dk-live-active")||tile("libraryLiveTV")?.live===false||!b||preview||previewPending||!bridge?.metroTVPreview||!api?.nextMetroTV)return;
  previewPending=true;const token=++previewEpoch;syncArrows("libraryLiveTV");
  try{const playing=await bridge.metroNowPlaying?.(true).catch(()=>null);
   if(token!==previewEpoch||!liveActive())return;
   if(playing?.radio&&!b.matches(":hover")&&!row){previewDue=Date.now()+5000;return;}
   row=row||await api.nextMetroTV(previewPrevious);if(token!==previewEpoch||!liveActive()||tile("libraryLiveTV")?.live===false)return;if(!row){previewDue=Date.now()+30000;return;}
   const grant=await bridge.metroTVPreview("start",row);if(token!==previewEpoch||!liveActive()||tile("libraryLiveTV")?.live===false)return;
   const video=document.createElement("video");video.className="dk-sidebar-live-video";video.muted=true;video.defaultMuted=true;video.playsInline=true;video.autoplay=true;video.tabIndex=-1;video.setAttribute("aria-hidden","true");
   const p={row,video,ready:false};preview=p;p.unhover=api.bindPreviewAudio?.(b,video,grant.token);
   const fail=()=>{if(preview!==p)return;api.metroTVFail(row);stopPreview();};
   video.onplaying=()=>{if(preview!==p||p.ready)return;p.ready=true;previewPrevious=row.kind+":"+row.value;if(index!==null)previewIndex=index;else if(previewHistory[previewIndex]?.value!==row.value){previewHistory=previewHistory.slice(0,previewIndex+1);previewHistory.push(row);if(previewHistory.length>12)previewHistory.shift();previewIndex=previewHistory.length-1;}setFace("libraryLiveTV",{key:previewPrevious,selection:{name:row.name,tvChannel:row}});previewDue=Date.now()+(window.DKLiveSources?.previewDurationMs||120000);syncArrows("libraryLiveTV");};
   video.onerror=video.onended=fail;b.prepend(video);video.src=grant.src;previewDue=Date.now()+20000;void video.play().catch(fail);
  }catch(_){previewDue=Date.now()+30000;}finally{if(token===previewEpoch){previewPending=false;syncArrows("libraryLiveTV");}}
 }
 function stepLiveFace(id,dir){
  if(!liveActive()||tile(id)?.live===false)return;
  if(id==="libraryLiveTV"){if(previewPending||dir<0&&previewIndex<=0)return;const index=previewIndex+dir,row=previewHistory[index];stopPreview();void startPreview(row||null,row?index:null);return;}
  const h=histories.get(id),i=(h?.index??-1)+dir;
  if(h&&i>=0&&i<h.items.length){h.index=i;setFace(id,h.items[i]);due.set(id,Date.now()+delay(id));}else if(dir>0)void refreshFace(id,true);
 }
 for(const id of liveIDs){const b=byId.get(id);if(!b)continue;const star=document.createElement("span");star.className="dk-sidebar-live-favorite";star.hidden=true;star.setAttribute("aria-hidden","true");star.addEventListener("pointerdown",e=>e.stopPropagation());star.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();window.DKExperimental?.toggleTileFavorite(faces.get(id)?.item?.selection,id,window.DKCollections);syncFavorite(id);});b.append(star);stars.set(id,star);b.setAttribute("aria-keyshortcuts","F");b.addEventListener("keydown",e=>{if(e.key.toLowerCase()==="f"&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&window.DKExperimental?.favoriteLabel(faces.get(id)?.item?.selection,id,window.DKCollections)){e.preventDefault();e.stopPropagation();window.DKExperimental.toggleTileFavorite(faces.get(id)?.item?.selection,id,window.DKCollections);syncFavorite(id);}});if(id==="showPlayer")continue;const wrap=document.createElement("span");wrap.className="dk-sidebar-live-arrows";const pair={wrap};
  for(const [dir,name,glyph] of [[-1,"prev","‹"],[1,"next","›"]]){const arrow=document.createElement("span");arrow.className="dk-sidebar-live-arrow dk-sidebar-live-"+name;arrow.textContent=glyph;arrow.title=dir<0?"Previous live title":"Next live title";arrow.setAttribute("aria-hidden","true");arrow.addEventListener("pointerdown",e=>e.stopPropagation());arrow.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(arrow.getAttribute("aria-disabled")!=="true")stepLiveFace(id,dir);});wrap.append(arrow);pair[name]=arrow;}
  b.append(wrap);arrows.set(id,pair);syncArrows(id);
  b.addEventListener("pointerdown",e=>{b.dataset.dkTilePointer=e.pointerType;},true);
  const reveal=e=>{if(!liveActive()||wrap.hidden||!(e.pointerType==="mouse"||e.pointerType==="pen"))return;const hit=document.elementFromPoint(e.clientX,e.clientY);if(hit&&b.contains(hit))showSidebarControls(b);else b.classList.remove("dk-tile-controls-visible");};
  b.addEventListener("pointerenter",reveal);b.addEventListener("pointermove",reveal);b.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch")b.classList.remove("dk-tile-controls-visible");});b.addEventListener("pointercancel",()=>b.classList.remove("dk-tile-controls-visible"));
  b.addEventListener("keydown",e=>{if(liveActive()&&!wrap.hidden&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();e.stopPropagation();stepLiveFace(id,e.key==="ArrowLeft"?-1:1);}});
 }
 function liveTick(){
  const on=liveActive();if(!on){hideSidebarControls();if(wasLive){generation++;stopPreview();for(const id of faces.keys())clearFace(id);due.clear();}wasLive=false;return;}wasLive=true;
  for(const id of liveIDs)if(tile(id)?.live===false){if(id==="libraryLiveTV"&&(preview||previewPending))stopPreview();if(faces.has(id))clearFace(id);syncArrows(id);}
  if(shell.querySelector("main.dk-live-active")&&(preview||previewPending))stopPreview();
  const now=Date.now();if(!shell.querySelector("main.dk-live-active")&&byId.has("libraryLiveTV")&&tile("libraryLiveTV")?.live!==false&&now>=previewDue&&!previewPending&&!(preview?.ready&&byId.get("libraryLiveTV")?.matches(":hover"))){if(preview)stopPreview();void startPreview();}
  if(pending.size>=2)return;
  for(const id of liveIDs){if(id==="libraryLiveTV"||!byId.has(id)||tile(id)?.live===false)continue;if(!due.has(id))due.set(id,now);if(now>=due.get(id)&&!(id!=="showPlayer"&&byId.get(id)?.matches(":hover"))){void refreshFace(id);break;}}
 }
 const refreshAvailability=()=>{for(const [id,h] of histories){const current=h.items[h.index];h.items=h.items.filter(item=>window.DKLibraryMediaAvailable?.(item)!==false);h.index=h.items.indexOf(current);if(h.index<0)h.index=h.items.length-1;syncArrows(id);}for(const [id,face] of faces)if(window.DKLibraryMediaAvailable?.(face.item)===false){clearFace(id);due.set(id,Date.now());}};window.addEventListener("dk-library-availability-changed",refreshAvailability);
 const liveTimer=setInterval(liveTick,500);document.addEventListener("visibilitychange",liveTick);new MutationObserver(liveTick).observe(shell,{attributes:true,attributeFilter:["class"]});window.addEventListener("pagehide",()=>{generation++;clearInterval(liveTimer);window.removeEventListener("dk-favorites-changed",refreshFavorites);window.removeEventListener("dk-radio-favorites-changed",refreshFavorites);window.removeEventListener("dk-library-availability-changed",refreshAvailability);stopPreview();for(const id of faces.keys())clearFace(id);},{once:true});
 save();new ResizeObserver(draw).observe(wrap);new MutationObserver(draw).observe(shell,{attributes:true,attributeFilter:["class"]});new MutationObserver(draw).observe(root,{attributes:true,attributeFilter:["data-dk-appearance"]});window.addEventListener("resize",draw);draw();
}
return {attach,defaults,normalize,normalizeProfiles,cleanName};
});
