/* Independent Windows 8.1-inspired Start workspace. No library writes. */
(function(root,factory){
 const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKExperimental=api;
})(globalThis,function(){
 "use strict";
 const key="dk-kinehall.home.metro.v2",legacyKey="dk-kinehall.experimental.tiles.v1";
 const sizes={small:[1,1],medium:[2,2],wide:[4,2],large:[4,3]};
 const catalog=[
 ["dkNavLibrary","Library","⌂","#315c91","wide"],["tabMovies","Movies","▣","#ad2449","large"],["tabTV","TV Shows","▤","#6942ad","wide"],
 ["libraryLiveTV","Live TV","▦","#006eaa","medium"],["libraryRadio","Radio TV","♫","#a64c19","medium"],["dkNavWatch","Favorites","☆","#a92267","medium"],
 ["dkNavCollections","Collections","▥","#087c79","medium"],["dkNavRecordings","DVR Centre","▣","#236bba","wide"],["showPlayer","Player","▶","#287c35","medium"],
 ["dkNavStudio","Video Editing","▰","#354e70","medium"],["dkNavAddons","Add-ons","◇","#067b85","medium"],["dkNavSkins","Skins","◈","#9b4e21","medium"],
 ["librarySettings","Settings","⚙","#506379","small"],["dkSidebarServer","Server","●","#297543","small"],["clock","Clock","◷","#18558d","wide"],["discover","Discover","✦","#7651a8","wide"],["resume","Continue Watching","▷","#2e659c","wide"],["next","Up Next","»","#236b76","medium"]
 ].map(([id,label,icon,color,size])=>({id,label,icon,color,size}));
 const byId=new Map(catalog.map(t=>[t.id,t]));
 const colors=["#176f9f","#ad2449","#6942ad","#006eaa","#a64c19","#a92267","#087c79","#236bba","#287c35","#663a9b","#067b85","#9b4e21","#506379","#297543","#18558d","#3d4659"];
 const makeTile=id=>({id,size:byId.get(id).size,color:byId.get(id).color,live:true});
 function defaults(){return {theme:"app",density:"normal",groups:[
  {id:"media",name:"Library",tiles:["dkNavLibrary","tabMovies","tabTV","dkNavWatch","dkNavCollections","discover","resume","next"].map(makeTile)},
  {id:"broadcast",name:"Entertainment",tiles:["showPlayer","libraryLiveTV","libraryRadio","dkNavRecordings","clock"].map(makeTile)},
  {id:"tools",name:"Tools",tiles:["dkNavStudio","dkNavAddons","dkNavSkins","librarySettings","dkSidebarServer"].map(makeTile)}
 ]};}
 function normalize(raw){
 if(raw&&Array.isArray(raw.groups))raw={...raw,groups:raw.groups.map(g=>g&&({...g,tiles:Array.isArray(g.tiles)?g.tiles.map(t=>t?.id==="dkNavHome"?{...t,id:"dkNavLibrary"}:t):[]}))};
  if(!raw||!Array.isArray(raw.groups))return defaults();
  const seen=new Set(),groupIds=new Set(),groups=[];
  for(const g of raw.groups.slice(0,24)){if(!g||typeof g.id!=="string"||groupIds.has(g.id))continue;groupIds.add(g.id);
   const tiles=[];for(const t of Array.isArray(g.tiles)?g.tiles:[]){if(!byId.has(t?.id)||seen.has(t.id))continue;seen.add(t.id);const base=makeTile(t.id);tiles.push({...base,size:Object.hasOwn(sizes,t.size)?t.size:base.size,color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:base.color,live:t.live!==false,w:Number.isFinite(t.w)?Math.max(1,Math.min(12,Math.round(t.w))):undefined,h:Number.isFinite(t.h)?Math.max(1,Math.min(12,Math.round(t.h))):undefined,x:Number.isFinite(t.x)?Math.max(0,Math.min(200,Math.round(t.x))):undefined,y:Number.isFinite(t.y)?Math.max(0,Math.min(200,Math.round(t.y))):undefined,locked:t.locked===true});}
   groups.push({id:g.id,name:String(g.name||"Group").slice(0,60),tiles});
  }
  return {theme:["app","violet","blue","charcoal","green"].includes(raw.theme)?raw.theme:"app",density:["normal","compact","overview"].includes(raw.density)?raw.density:"normal",priority:seen.has(raw.priority)?raw.priority:null,groups:groups.length?groups:[{id:"media",name:"Media Centre",tiles:[]}]};
 }
 function moveTiles(layout,ids,destId,before=null){
  const dest=layout.groups.find(g=>g.id===destId);if(!dest||ids.includes(before))return false;
  const selected=new Set(ids),moving=layout.groups.flatMap(g=>g.tiles.filter(t=>selected.has(t.id)));if(!moving.length)return false;
  for(const g of layout.groups)g.tiles=g.tiles.filter(t=>!selected.has(t.id));
  const at=before?dest.tiles.findIndex(t=>t.id===before):-1;dest.tiles.splice(at<0?dest.tiles.length:at,0,...moving);return true;
 }
 // Pack sequentially down six rows before extending to the right.
 // A large tile is 4x4, a wide tile 4x2, medium 2x2, small 1x1.
 function place(tiles){
  const occupied=new Set(),out=[];let width=0;
  for(const tile of tiles){const [w,h]=sizes[tile.size]||sizes.medium;let found=null;
   for(let x=0;!found;x++)for(let y=0;y+h<=6;y++){let free=true;for(let dx=0;dx<w;dx++)for(let dy=0;dy<h;dy++)if(occupied.has((x+dx)+":"+(y+dy)))free=false;
    if(free){found={x,y,w,h};break;}}
   for(let dx=0;dx<w;dx++)for(let dy=0;dy<h;dy++)occupied.add((found.x+dx)+":"+(found.y+dy));
   width=Math.max(width,found.x+w);out.push({...found,tile});
  }return {width:Math.max(4,width),items:out};
 }

 function pack(tiles,cols,active=null){
 const used=new Set(),out=new Map(), clamp=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v)));
 const free=(x,y,w,h)=>{if(x<0||y<0||x+w>cols)return false;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(used.has(j*cols+i))return false;return true};
 const ordered=active?[...tiles.filter(t=>t.id===active),...tiles.filter(t=>t.id!==active)]:tiles;
 for(const tile of ordered){
  const w=clamp(tile.w||2,1,cols),h=clamp(tile.h||2,1,12),desired=Number.isFinite(tile.x)&&Number.isFinite(tile.y);
  const x0=desired?clamp(tile.x,0,cols-w):0,y0=desired?clamp(tile.y,0,200):0;
  let found=free(x0,y0,w,h)?{x:x0,y:y0}:null;
  if(!found){let best=Infinity;for(let y=0;y<=Math.max(240,tiles.length*12);y++){if(y>y0+best)break;for(let x=0;x<=cols-w;x++){const d=Math.abs(y-y0)+Math.abs(x-x0);if(d<best&&free(x,y,w,h)){best=d;found={x,y};}}}}
  if(!found)throw Error("Unable to place Home tile");
  for(let y=found.y;y<found.y+h;y++)for(let x=found.x;x<found.x+w;x++)used.add(y*cols+x);
  out.set(tile.id,{...found,w,h});
 }
 return out;
}
 function open({mount=null,launch=()=>{},onClose=()=>{},getLive=()=>({}),getMedia=async()=>null,openMedia=()=>{}}={}){
  if(document.getElementById("dkExperimental"))return;
  let layout;try{const saved=localStorage.getItem(key);layout=normalize(JSON.parse(saved||localStorage.getItem(legacyKey)||"null"));if(!saved){const existing=new Set(layout.groups.flatMap(g=>g.tiles.map(t=>t.id)));for(const id of ["discover","resume","next"])if(!existing.has(id))layout.groups[0].tiles.push(makeTile(id));}}catch(_){layout=defaults();}
  const el=(tag,cls="",value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  const btn=(parent,label,fn,cls="")=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);parent.append(b);return b;};
  const dlg=el(mount?"section":"dialog","dk-experimental dk-menu-no-resize dk-metro"+(mount?" dk-home-tiles":""));dlg.id="dkExperimental";dlg.setAttribute("aria-label","Home tile workspace");
  const header=el("header","dk-metro-head");header.append(el("h1","","Home"),el("span","dk-metro-clock"));if(!mount)btn(header,"Close",()=>dlg.close());
  const grid=el("div","dk-metro-grid"),status=el("div","dk-metro-status");status.setAttribute("role","status");
  dlg.append(header,grid,status);(mount||document.body).append(dlg);
  const nodes=new Map(),media=new Map(),urls=new Map(),pending=new Set(),tokens=new Map(),undo=[];let disposed=false,drag=null,suppress=0,cols=12,cell=60,columnStep=66,gap=6,priority=layout.priority||null,menu=null,mediaTimer=null,menuCleanup=null,rotating=false;
  const save=()=>{layout.priority=priority;try{localStorage.setItem(key,JSON.stringify(layout));}catch(_){status.textContent="Layout could not be saved.";}};const snapshot=()=>{undo.push(JSON.stringify(layout));if(undo.length>30)undo.shift();};
  const tiles=()=>layout.groups.flatMap(g=>g.tiles).filter(t=>byId.has(t.id));
  const dimensions=t=>{const a=sizes[t.size]||sizes.medium;return {...t,w:t.w||a[0],h:t.h||a[1]};};
  const clearArt=id=>{if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.delete(id);};
  function seedMissing(){
   const packed=pack(tiles().map(dimensions),12,priority);
   for(const tile of tiles()){const r=packed.get(tile.id);if(!Number.isFinite(tile.x)||!Number.isFinite(tile.y)){tile.x=r.x;tile.y=r.y;}}
  }
  function metrics(){
   if(drag?.moved)return;
   const width=Math.max(1,(grid.clientWidth||dlg.clientWidth||900)-6);cols=width>=1000?12:width>=620?8:6;columnStep=(width+gap)/cols;
   const initial=pack(defaults().groups.flatMap(g=>g.tiles).map(dimensions),cols);
   const rows=Math.max(1,...[...initial.values()].map(r=>r.y+r.h));
   const fit=(grid.clientHeight-6-(rows-1)*gap)/rows;
   cell=Math.max(38,Math.min(96,Math.floor(columnStep-gap),Math.floor(fit)||60));
   grid.style.setProperty("--cols",String(cols));grid.style.setProperty("--unit",cell+"px");
  }
  function current(active=priority){return pack(tiles().map(dimensions),cols,active);}
  function reflow(active=priority){metrics();const p=current(active);for(const [id,r] of p){const n=nodes.get(id);if(!n)continue;n.style.gridColumn=(r.x+1)+" / span "+r.w;n.style.gridRow=(r.y+1)+" / span "+r.h;n.dataset.compact=String(r.w===1||r.h===1);}return p;}
  function closeMenu(){menuCleanup?.();menuCleanup=null;menu?.remove();menu=null;}
  function menuAt(e,tile){
   closeMenu();menu=el("div","dk-metro-menu");menu.setAttribute("role","menu");document.body.append(menu);
   const action=(label,fn)=>btn(menu,label,()=>{closeMenu();fn();});
   if(tile){
    const spec=byId.get(tile.id);action("Open "+spec.label,()=>launchTile(tile.id,false));
    if(media.has(tile.id))action("Open displayed title",()=>launchTile(tile.id,true));
    action(tile.live?"Turn Live Tile off":"Turn Live Tile on",()=>{snapshot();tile.live=!tile.live;save();paint();});
    action("Next suggestion",()=>void refreshOne(tile,true));
    const label=el("label","","Tile colour ");const input=el("input");input.type="color";input.value=tile.color;input.onchange=()=>{snapshot();tile.color=input.value;save();paint();closeMenu();};label.append(input);menu.append(label);
    action(tile.locked?"Unlock tile":"Lock tile",()=>{snapshot();tile.locked=!tile.locked;save();paint();});
    action("Reset tile size",()=>{snapshot();delete tile.w;delete tile.h;tile.size=spec.size;priority=tile.id;save();reflow();});
    action("Reset tile position",()=>{snapshot();const d=pack(defaults().groups.flatMap(g=>g.tiles).map(dimensions),12).get(tile.id);if(d){tile.x=d.x;tile.y=d.y;}else{delete tile.x;delete tile.y;}priority=tile.id;seedMissing();save();reflow();});
    action("Reset tile colour",()=>{snapshot();tile.color=spec.color;save();paint();});
    action("Unpin tile",()=>{snapshot();for(const g of layout.groups)g.tiles=g.tiles.filter(t=>t.id!==tile.id);save();paint();});
   }else{
    action("Undo layout change",undoLast);
    action("Restore default layout",()=>{if(confirm("Restore default Home tiles?")){snapshot();layout=defaults();priority=null;seedMissing();save();paint();}});
    const pinned=new Set(tiles().map(t=>t.id));for(const spec of catalog.filter(t=>!pinned.has(t.id)))action("Pin "+spec.label,()=>{snapshot();layout.groups[0].tiles.push(makeTile(spec.id));seedMissing();save();paint();});
    for(const theme of ["app","charcoal","blue","violet","green"])action("Background: "+theme,()=>{snapshot();layout.theme=theme;save();paint();});
   }
   const rect=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-rect.width-5))+"px";menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-rect.height-5))+"px";
   const outside=event=>{if(!menu?.contains(event.target))closeMenu();};document.addEventListener("pointerdown",outside,true);menuCleanup=()=>document.removeEventListener("pointerdown",outside,true);
  }
  function undoLast(){if(!undo.length)return;layout=normalize(JSON.parse(undo.pop()));priority=layout.priority||null;save();paint();}
  function launchTile(id,displayed=true){if(displayed&&media.has(id)){openMedia(media.get(id).selection);return;}if(id==="clock")return;if(["discover","resume","next"].includes(id)){launch("dkNavLibrary");return;}if(!mount)dlg.close();launch(id);}
  function live(){const data=getLive()||{},now=new Date();header.querySelector(".dk-metro-clock").textContent=now.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});for(const [id,n] of nodes){const l=n.querySelector(".dk-exp-live");if(!l||media.has(id))continue;l.textContent=id==="clock"?now.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):String(data[id]||"");}}
  function drawMedia(id){const n=nodes.get(id),item=media.get(id);if(!n)return;const l=n.querySelector(".dk-exp-live");if(item){n.classList.add("dk-metro-art");if(urls.has(id))n.style.setProperty("--art",'url("'+urls.get(id)+'")');l.textContent=item.selection.name;n.title=item.selection.name+" · "+byId.get(id).label;n.setAttribute("aria-label",n.title);}else{n.classList.remove("dk-metro-art");n.style.removeProperty("--art");l.textContent="";n.title=byId.get(id).label;n.setAttribute("aria-label",n.title);}}
  async function refreshOne(tile,force=false){
   const id=tile.id,n=nodes.get(id);if(!tile.live||!n||pending.has(id)||(!force&&(drag||document.hidden||document.querySelector("dialog[open]")||n.matches(":hover")||n===document.activeElement)))return;
   if(!["dkNavLibrary","tabMovies","tabTV","dkNavWatch","dkNavCollections","discover","resume","next"].includes(id))return;
   pending.add(id);const token=(tokens.get(id)||0)+1;tokens.set(id,token);
   try{const exclude=[...media.entries()].filter(([k])=>k!==id).map(([,v])=>v.key);const item=await getMedia(id,exclude,media.get(id)?.key);if(disposed||tokens.get(id)!==token||!tiles().some(t=>t.id===id&&t.live)||(!force&&(drag||nodes.get(id)?.matches(":hover")||nodes.get(id)===document.activeElement)))return;
    if(!item?.selection)return;clearArt(id);if(item.blob instanceof Blob)urls.set(id,URL.createObjectURL(item.blob));media.set(id,item);drawMedia(id);
   }catch(_){}finally{pending.delete(id);}
  }
  async function rotate(){if(rotating||disposed||document.hidden||drag||document.querySelector("dialog[open]"))return;rotating=true;try{for(const tile of tiles()){if(disposed)break;await refreshOne(tile);}}finally{rotating=false;}}
  function startPointer(e,tile,node){
   if(e.button!==0||tile.locked||drag||e.target.closest(".dk-metro-menu"))return;
   const resize=e.target.closest(".dk-metro-grip");const r=current().get(tile.id);if(!r)return;
   drag={id:tile.id,tile,node,pointer:e.pointerId,resize:!!resize,rect:r,startX:e.clientX,startY:e.clientY,old:{...tile},oldPriority:priority,moved:false};node.setPointerCapture(e.pointerId);
  }
  function movePointer(e){
   if(!drag||e.pointerId!==drag.pointer)return;
   const d=drag,scale=grid.getBoundingClientRect().width/(grid.offsetWidth||1)||1,dx=(e.clientX-d.startX)/scale,dy=(e.clientY-d.startY)/scale;
   if(!d.moved&&Math.hypot(dx,dy)<6)return;
   if(!d.moved){d.moved=true;snapshot();d.node.classList.add("dk-metro-dragging");}
   e.preventDefault();const deltaX=Math.round(dx/columnStep),deltaY=Math.round(dy/(cell+gap));priority=d.id;
   if(d.resize){d.tile.x=d.rect.x;d.tile.y=d.rect.y;d.tile.w=Math.max(1,Math.min(cols-d.rect.x,d.rect.w+deltaX));d.tile.h=Math.max(1,Math.min(12,d.rect.h+deltaY));}
   else{d.tile.x=Math.max(0,Math.min(cols-d.rect.w,d.rect.x+deltaX));d.tile.y=Math.max(0,Math.min(200,d.rect.y+deltaY));}
   reflow(d.id);
  }
  function endPointer(e,cancel=false){if(!drag||e&&e.pointerId!==drag.pointer)return;const d=drag;drag=null;d.node.classList.remove("dk-metro-dragging");if(d.node.hasPointerCapture(d.pointer))d.node.releasePointerCapture(d.pointer);if(d.resize)suppress=Date.now()+350;if(d.moved){suppress=Date.now()+350;if(cancel){Object.assign(d.tile,d.old);for(const k of ["x","y","w","h"])if(!(k in d.old))delete d.tile[k];priority=d.oldPriority;undo.pop();}else save();reflow();}}
  function paint(){
   closeMenu();dlg.dataset.theme=layout.theme;grid.replaceChildren();nodes.clear();
   const ids=new Set(tiles().map(t=>t.id));for(const id of media.keys())if(!ids.has(id)||!tiles().find(t=>t.id===id)?.live){media.delete(id);clearArt(id);tokens.set(id,(tokens.get(id)||0)+1);}
   for(const tile of tiles()){
    const spec=byId.get(tile.id),node=btn(grid,"",e=>{if(Date.now()<suppress&&e.detail!==0)return;if(e.target.closest(".dk-metro-grip"))return;launchTile(tile.id,true);},"dk-exp-tile dk-metro-tile");nodes.set(tile.id,node);node.dataset.tile=tile.id;node.style.setProperty("--tile",tile.color);node.title=spec.label;node.setAttribute("aria-label",spec.label);node.draggable=false;
    const navIcon=document.getElementById(tile.id)?.querySelector("svg");const icon=el("span","dk-exp-icon");if(navIcon)icon.append(navIcon.cloneNode(true));else icon.textContent=spec.icon;
    const copy=el("span","dk-metro-copy");copy.append(el("span","dk-exp-label",spec.label),el("span","dk-exp-live"));node.append(icon,copy);
    if(!tile.locked){const grip=el("span","dk-metro-grip");grip.title="Drag to resize";grip.setAttribute("aria-hidden","true");node.append(grip);}
    node.addEventListener("pointerdown",e=>startPointer(e,tile,node));node.addEventListener("pointermove",movePointer);node.addEventListener("pointerup",e=>endPointer(e));node.addEventListener("pointercancel",e=>endPointer(e,true));node.addEventListener("lostpointercapture",e=>endPointer(e,true));
    node.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();menuAt(e,tile);};
    drawMedia(tile.id);
   }
   reflow();live();
  }
  dlg.oncontextmenu=e=>{e.preventDefault();menuAt(e,null);};
  const keyboard=e=>{if(e.key==="Escape"){if(drag)endPointer(null,true);else closeMenu();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!document.querySelector("dialog[open]")){e.preventDefault();undoLast();}};
  document.addEventListener("keydown",keyboard);const observer=new ResizeObserver(()=>{if(!drag)reflow();});observer.observe(dlg);
  const timer=setInterval(live,1000);mediaTimer=setInterval(()=>void rotate(),18000);
  dlg.dkDispose=()=>{if(disposed)return;disposed=true;clearInterval(timer);clearInterval(mediaTimer);observer.disconnect();document.removeEventListener("keydown",keyboard);closeMenu();for(const id of urls.keys())clearArt(id);dlg.remove();onClose();};
  if(!mount)dlg.addEventListener("close",dlg.dkDispose,{once:true});
  seedMissing();paint();save();if(!mount)dlg.showModal();void rotate();
 }
 return {open,defaults,normalize,moveTiles,place,pack,sizes,catalog};
});
