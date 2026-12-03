/* Metro sidebar: shared Start packing, independent preferences, original navigation nodes. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKMetroSidebar=api;})(globalThis,function(){
"use strict";
const key="dk-kinehall.sidebar.metro.v1";
const integer=(x,min,max,fallback)=>Number.isFinite(x)?Math.max(min,Math.min(max,Math.round(x))):fallback;
const preset={dkNavHome:[0,0,4,2],dkNavLibrary:[0,2,4,2],tabMovies:[0,4,2,2],tabTV:[2,4,2,2],libraryLiveTV:[0,6,4,2],libraryRadio:[0,8,2,2],dkNavWatch:[2,8,2,2],dkNavCollections:[0,10,2,2],dkNavRecordings:[2,10,2,2],showPlayer:[0,12,4,1],dkNavAddons:[0,13,1,1],dkNavSkins:[1,13,1,1],librarySettings:[2,13,1,1],dkSidebarServer:[3,13,1,1]};
function defaults(ids){return {version:2,width:null,locked:false,priority:null,tiles:ids.map((id,i)=>{const [x,y,w,h]=preset[id]||[0,14+i,2,2];return {id,x,y,w,h,color:null,locked:false};})};}
function normalize(raw,ids){
 const d=defaults(ids),known=new Map((Array.isArray(raw?.tiles)?raw.tiles:[]).filter(t=>t&&ids.includes(t.id)).map(t=>[t.id,t]));
 d.width=integer(raw?.width,170,520,null);d.locked=raw?.locked===true;d.priority=ids.includes(raw?.priority)?raw.priority:null;
 d.tiles=d.tiles.map(t=>{const v=known.get(t.id);if(!v)return t;const color=/^#[0-9a-f]{6}$/i.test(v.color)?v.color:null,locked=v.locked===true;
 if(raw?.version!==2&&v.x===0&&v.y===ids.indexOf(t.id)&&v.w===0&&v.h===1)return {...t,color,locked};
 return {id:t.id,x:integer(v.x,0,11,t.x),y:integer(v.y,0,200,t.y),w:integer(v.w,0,12,t.w),h:integer(v.h,1,6,t.h),color,locked};});return d;
}
function attach({shell,side,nav,bottom,pack}){
 if(!shell||!side||!nav||!bottom||typeof pack!=="function"||side.dataset.sidebarInstalled)return;
 side.dataset.sidebarInstalled="true";
 const root=document.documentElement,wrap=document.createElement("div");wrap.className="dk-sidebar-grid";nav.before(wrap);wrap.append(nav,bottom);
 const buttons=[...wrap.querySelectorAll("button.dk-cinema-nav-button,#dkSidebarServer")],byId=new Map(buttons.map(b=>[b.id,b])),ids=[...byId.keys()];
 let layout;try{layout=normalize(JSON.parse(localStorage.getItem(key)),ids);if(localStorage.getItem("dk-kinehall.windows-sidebar-gold.v1")!=="yes"){const t=layout.tiles.find(t=>t.id==="dkNavHome");if(t)t.color=null;localStorage.setItem("dk-kinehall.windows-sidebar-gold.v1","yes");}}catch(_){layout=defaults(ids);}
 const grip=document.createElement("div");grip.className="dk-sidebar-width-grip";grip.title="Drag to resize sidebar";grip.tabIndex=0;grip.setAttribute("role","separator");grip.setAttribute("aria-label","Sidebar width");grip.setAttribute("aria-orientation","vertical");side.append(grip);
 let cols=3,step=60,rowStep=60,rects=new Map(),drag=null,wd=null,menu=null,suppress=0,undo=[];
 const active=()=>root.dataset.dkAppearance==="metro"&&!shell.classList.contains("dk-cinema-collapsed")&&!shell.classList.contains("dk-start-shell")&&innerWidth>620;
 const snapshot=()=>{undo.push(JSON.stringify(layout));if(undo.length>25)undo.shift();};
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(layout));}catch(_){}};
 const tile=id=>layout.tiles.find(t=>t.id===id);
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
 function openMenu(e,b){
  if(!active())return;e.preventDefault();e.stopPropagation();close();const t=b&&tile(b.id);menu=document.createElement("div");menu.className="dk-sidebar-tile-menu";menu.setAttribute("role","menu");
  const action=(label,fn)=>{const x=document.createElement("button");x.type="button";x.textContent=label;x.setAttribute("role","menuitem");x.onclick=()=>{close();fn();};menu.append(x);};
  if(t){
   if(!layout.locked&&!t.locked){
    for(const [label,w,h] of [["Small",1,1],["Medium",2,2],["Wide",4,2],["Large",4,4]])action(label,()=>change(()=>{t.w=w;t.h=h;layout.priority=t.id;}));
    const label=document.createElement("label"),color=document.createElement("input");label.textContent="Tile colour ";color.type="color";const c=getComputedStyle(b).getPropertyValue("--metro-role").trim();color.value=t.color||(/^#[0-9a-f]{6}$/i.test(c)?c:"#565656");color.onchange=()=>change(()=>{t.color=color.value;});label.append(color);menu.append(label);
    action("Reset tile",()=>change(()=>{Object.assign(t,defaults(ids).tiles.find(x=>x.id===t.id));layout.priority=t.id;}));
   }
   if(!layout.locked)action(t.locked?"Unlock tile":"Lock tile",()=>change(()=>{t.locked=!t.locked;}));
  }
  action(layout.locked?"Unlock sidebar":"Lock sidebar",()=>change(()=>{layout.locked=!layout.locked;}));
  action("Undo layout change",()=>{if(undo.length){layout=normalize(JSON.parse(undo.pop()),ids);save();draw();}});
  action("Reset sidebar layout",()=>change(()=>{layout=defaults(ids);}));
  document.body.append(menu);const br=b?.getBoundingClientRect(),mr=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(e.clientX||br?.left||8,innerWidth-mr.width-4))+"px";menu.style.top=Math.max(4,Math.min(e.clientY||br?.bottom||8,innerHeight-mr.height-4))+"px";menu.querySelector("button")?.focus();
 }
 for(const b of buttons){
  const ns="http://www.w3.org/2000/svg",glyph=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
  glyph.setAttribute("viewBox","0 0 24 24");glyph.setAttribute("aria-hidden","true");glyph.setAttribute("class","dk-sidebar-metro-glyph");
  path.setAttribute("fill","currentColor");path.setAttribute("fill-rule","evenodd");path.setAttribute("d",b.id==="dkNavHome"?"M177 387 563 313 563 606 177 606Z M606 306 1073 213 1073 606 606 606Z M177 643 563 643 563 973 177 903Z M606 643 1073 643 1073 1058 606 980Z M738 695 962 819 738 940Z":window.DKExperimental?.glyphs?.[b.id]||"M5 2l17 10L5 22z");if(b.id==="dkNavHome"){glyph.setAttribute("viewBox","0 0 1248 1248");path.setAttribute("fill","#fff");}glyph.append(path);b.prepend(glyph);
  const handle=document.createElement("span");handle.className="dk-sidebar-tile-grip";handle.title="Drag to resize";handle.setAttribute("aria-hidden","true");b.append(handle);
  b.addEventListener("pointerdown",e=>{if(!active()||layout.locked||e.button!==0||drag)return;const t=tile(b.id),p=rects.get(b.id);if(!p||t.locked)return;drag={b,t,p,id:e.pointerId,x:e.clientX,y:e.clientY,scroll:side.scrollTop,resize:e.target===handle,old:{...t},priority:layout.priority,moved:false};b.setPointerCapture(e.pointerId);});
  b.addEventListener("pointermove",e=>{const d=drag;if(!d||d.id!==e.pointerId||d.b!==b)return;const zoom=side.getBoundingClientRect().width/(side.offsetWidth||1)||1,dx=(e.clientX-d.x)/zoom,dy=(e.clientY-d.y)/zoom+side.scrollTop-d.scroll;if(!d.moved&&Math.hypot(dx,dy)<6)return;if(!d.moved){snapshot();d.moved=true;b.classList.add("dk-sidebar-dragging");}const mx=Math.round(dx/step),my=Math.round(dy/rowStep);if(d.resize){d.t.x=d.p.x;d.t.y=d.p.y;d.t.w=integer(d.p.w+mx,1,cols-d.p.x,1);d.t.h=integer(d.p.h+my,1,6,1);}else{d.t.x=integer(d.p.x+mx,0,cols-d.p.w,0);d.t.y=integer(d.p.y+my,0,200,0);}layout.priority=d.t.id;draw();});
  const finish=(e,cancel=false)=>{const d=drag;if(!d||d.b!==b||e&&e.pointerId!==d.id)return;drag=null;b.classList.remove("dk-sidebar-dragging");if(b.hasPointerCapture(d.id))b.releasePointerCapture(d.id);if(d.moved||d.resize)suppress=Date.now()+450;if(cancel&&d.moved){Object.assign(d.t,d.old);layout.priority=d.priority;undo.pop();}else if(d.moved)save();draw();};
  b.addEventListener("pointerup",finish.bind(null));b.addEventListener("pointercancel",e=>finish(e,true));b.addEventListener("lostpointercapture",e=>finish(e,true));
  b.addEventListener("contextmenu",e=>openMenu(e,b));b.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")openMenu(e,b);});
 }
 // Capture before the existing navigation callbacks, even on a cancelled drag.
 side.addEventListener("click",e=>{if(Date.now()<suppress||e.target.closest(".dk-sidebar-tile-grip")){e.preventDefault();e.stopImmediatePropagation();}},true);
 side.addEventListener("contextmenu",e=>{if(!e.target.closest("button"))openMenu(e,null);});
 document.addEventListener("pointerdown",e=>{if(menu&&!menu.contains(e.target))close();},true);
 document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
 grip.addEventListener("pointerdown",e=>{if(!active()||layout.locked||e.button!==0)return;snapshot();wd={id:e.pointerId,x:e.clientX,width:side.getBoundingClientRect().width,old:layout.width};grip.setPointerCapture(e.pointerId);e.preventDefault();});
 grip.addEventListener("pointermove",e=>{if(wd?.id!==e.pointerId)return;layout.width=integer(wd.width+e.clientX-wd.x,170,Math.min(520,innerWidth-350),220);draw();});
 function widthEnd(e,cancel=false){if(wd?.id!==e.pointerId)return;const old=wd.old;wd=null;if(cancel){layout.width=old;undo.pop();}else save();if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);draw();}
 grip.addEventListener("pointerup",e=>widthEnd(e));grip.addEventListener("pointercancel",e=>widthEnd(e,true));grip.addEventListener("lostpointercapture",e=>widthEnd(e,true));
 grip.addEventListener("keydown",e=>{if(!active()||layout.locked||!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();change(()=>{layout.width=integer(side.getBoundingClientRect().width+(e.key==="ArrowRight"?16:-16),170,520,220);});});
 save();new ResizeObserver(draw).observe(wrap);new MutationObserver(draw).observe(shell,{attributes:true,attributeFilter:["class"]});new MutationObserver(draw).observe(root,{attributes:true,attributeFilter:["data-dk-appearance"]});window.addEventListener("resize",draw);draw();
}
return {attach,defaults,normalize};
});
