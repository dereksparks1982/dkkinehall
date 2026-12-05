/* Independent Windows 8.1-inspired Start workspace. No library writes. */
(function(root,factory){
 const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKExperimental=api;
})(globalThis,function(){
 "use strict";
 const key="dk-kinehall.home.metro.v3",previousKey="dk-kinehall.home.metro.v2",legacyKey="dk-kinehall.experimental.tiles.v1";
 const intervalFor=id=>id==="resume"?90000:60000;
 const MAX_COLUMNS=36;
 const sizes={small:[1,1],medium:[2,2],wide:[4,2],large:[4,4]};
 const catalog=[
 ["dkNavLibrary","Library","⌂","#315c91","wide"],["tabMovies","Movies","▣","#ad2449","large"],["tabTV","TV Shows","▤","#6942ad","wide"],
 ["libraryLiveTV","Live TV","▦","#006eaa","medium"],["libraryRadio","Radio","♫","#a64c19","medium"],["dkNavWatch","Favourites","☆","#a92267","medium"],
 ["dkNavCollections","Collections","▥","#087c79","medium"],["dkNavRecordings","DVR Centre","▣","#236bba","wide"],["showPlayer","Player","▶","#287c35","medium"],
 ["dkNavStudio","Video Editing","▰","#354e70","medium"],["dkNavAddons","Add-ons","◇","#067b85","medium"],["dkNavSkins","Skins","◈","#9b4e21","medium"],
 ["librarySettings","Settings","⚙","#506379","medium"],["dkSidebarServer","Server","●","#297543","medium"],["discover","Discover","✦","#7651a8","wide"],["resume","Continue Watching","▷","#2e659c","wide"],["next","Up Next","»","#236b76","medium"]
 ].map(([id,label,icon,color,size])=>({id,label,icon,color,size}));
 const palette={"dkNavHome":"#7935b8","dkNavLibrary":"#0078c6","tabMovies":"#a20075","tabTV":"#008577","libraryLiveTV":"#398500","libraryRadio":"#c94b16","dkNavWatch":"#9b7100","dkNavCollections":"#7953a4","dkNavRecordings":"#b91d1d","showPlayer":"#008577","dkNavStudio":"#6a00ad","dkNavAddons":"#0050a4","dkNavSkins":"#9f247a","librarySettings":"#565656","dkSidebarServer":"#387449","clock":"#005a9e","discover":"#6a00ad","resume":"#0078c6","next":"#008577"},glyphs={"dkNavHome":"M2.4 6L9.12 4.56L9.12 11.52L2.4 11.52Z M2.4 12.48L9.12 12.48L9.12 19.44L2.4 18Z M10.08 4.32L21.6 2.4L21.6 21.6L10.08 19.68Z M3.12 7.44L3.84 7.44L3.84 10.32L3.12 10.32Z M3.84 7.44L4.8 7.44L5.52 8.16L5.52 9.6L4.8 10.32L3.84 10.32L3.84 9.6L4.56 9.6L4.8 9.12L4.8 8.64L4.56 8.16L3.84 8.16Z M6 7.2L6.72 7.2L6.72 10.32L6 10.32Z M6.72 8.4L7.68 7.2L8.4 7.2L7.44 8.64L8.4 10.32L7.68 10.32L6.72 9.36Z M13.44 8.4L18.96 12L13.44 15.6Z","dkNavLibrary":"M2 3h5v18H2zM9 3h5v18H9zM16 4l4-1 4 17-4 1z","tabMovies":"M2 3h20v18H2z M4 5v3h3V5z M4 10v4h3v-4z M4 16v3h3v-3z M17 5v3h3V5z M17 10v4h3v-4z M17 16v3h3v-3z M9 7v10l7-5z","tabTV":"M3 4h18v14H3z M5 6v10h14V6z M8 19h8v2H8z","libraryLiveTV":"M2 7h20v14H2z M4 9v10h16V9z M6 1l6 5 6-5 1 2-7 5-7-5z","libraryRadio":"M2 8h20v13H2z M4 10v9h8v-9z M15 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0z M4 5l15-4 1 2L5 7z","dkNavWatch":"M12 1l3.5 7 7.5 1.1-5.5 5.4 1.3 7.5L12 18.5 5.2 22l1.3-7.5L1 9.1l7.5-1.1z","dkNavCollections":"M2 3h20v4H2zM3 8h18v13H3zM8 11h8v3H8z","dkNavRecordings":"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z","showPlayer":"M5 2l17 10L5 22z","dkNavStudio":"M2 8h20v13H2z M2 3l19-2 1 5L2 8z M9 11v7l6-3.5z","dkNavAddons":"M3 3h7v3a2 2 0 1 0 4 0V3h7v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3z","dkNavSkins":"M12 2a10 10 0 1 0 10 10H12z M14 2v8h8a10 10 0 0 0-8-8z","librarySettings":"M10 1h4l1 3 3 1 3-1 2 4-2 2v4l2 2-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-2v-4L1 8l2-4 3 1 3-1z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z","dkSidebarServer":"M2 3h20v8H2z M2 13h20v8H2z M5 6h3v2H5z M5 16h3v2H5z","clock":"M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22z M11 4h2v7l5 3-1 2-6-4z","discover":"M12 1l2.8 7.2L22 11l-7.2 2.8L12 22l-2.8-8.2L2 11l7.2-2.8z","resume":"M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22z M9 6v12l9-6z","next":"M3 3l11 9L3 21z M16 3h4v18h-4z"},oldColors=Object.fromEntries(catalog.map(t=>[t.id,t.color]));for(const t of catalog)t.color=palette[t.id]||t.color;
 const byId=new Map(catalog.map(t=>[t.id,t]));
 const colors=["#176f9f","#ad2449","#6942ad","#006eaa","#a64c19","#a92267","#087c79","#236bba","#287c35","#663a9b","#067b85","#9b4e21","#506379","#297543","#18558d","#3d4659"];
 const makeTile=id=>({id,size:byId.get(id).size,color:byId.get(id).color,live:true});
 function defaults(){return {theme:"app",density:"normal",groups:[
  {id:"media",name:"Media Centre",tiles:["dkNavLibrary","tabMovies","tabTV","dkNavWatch","dkNavCollections"].map(makeTile)},
  {id:"discover",name:"Discover",tiles:["discover","resume","next"].map(makeTile)},
  {id:"broadcast",name:"Entertainment",tiles:["showPlayer","libraryLiveTV","libraryRadio","dkNavRecordings"].map(makeTile)},
  {id:"tools",name:"Tools",tiles:["dkNavStudio","dkNavAddons","dkNavSkins","librarySettings","dkSidebarServer"].map(makeTile)}
 ]};}
 const presets={"all":"All-in-One","classic":"Classic Metro","media":"Media Dashboard","uniform":"Uniform Grid","list":"Compact List","custom":"Custom Layout"};
 function presetLayout(id){const base=defaults();if(id==="classic"||id==="custom")return base;const order=id==="media"?["showPlayer","resume","next","discover",...catalog.map(t=>t.id).filter(x=>!["showPlayer","resume","next","discover"].includes(x))]:catalog.map(t=>t.id);const tiles=order.map(makeTile);for(const [i,t] of tiles.entries()){if(id==="all"){t.w=1;t.h=1;t.x=i%6;t.y=Math.floor(i/6);}else if(id==="uniform"){t.w=2;t.h=2;t.x=(i%3)*2;t.y=Math.floor(i/3)*2;}else if(id==="list"){t.w=6;t.h=1;t.x=0;t.y=i;}else if(id==="media"){t.w=["showPlayer","resume"].includes(t.id)?4:2;t.h=["showPlayer","resume"].includes(t.id)?3:2;}}return {...base,groups:[{id:"workspace",name:presets[id],tiles}]};}
 function normalize(raw){
 if(raw&&Array.isArray(raw.groups))raw={...raw,groups:raw.groups.map(g=>g&&({...g,tiles:Array.isArray(g.tiles)?g.tiles.map(t=>t?.id==="dkNavHome"?{...t,id:"dkNavLibrary"}:t):[]}))};
  if(!raw||!Array.isArray(raw.groups))return defaults();
  const seen=new Set(),groupIds=new Set(),groups=[];
  for(const g of raw.groups.slice(0,24)){if(!g||typeof g.id!=="string"||groupIds.has(g.id))continue;groupIds.add(g.id);
   const tiles=[];for(const t of Array.isArray(g.tiles)?g.tiles:[]){if(!byId.has(t?.id)||seen.has(t.id))continue;seen.add(t.id);const base=makeTile(t.id);tiles.push({...base,size:Object.hasOwn(sizes,t.size)?t.size:base.size,color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:base.color,live:t.live!==false,w:Number.isFinite(t.w)?Math.max(1,Math.min(MAX_COLUMNS,Math.round(t.w))):undefined,h:Number.isFinite(t.h)?Math.max(1,Math.min(12,Math.round(t.h))):undefined,x:Number.isFinite(t.x)?Math.max(0,Math.min(200,Math.round(t.x))):undefined,y:Number.isFinite(t.y)?Math.max(0,Math.min(200,Math.round(t.y))):undefined,locked:t.locked===true});}
   groups.push({id:g.id,name:String(g.name||"Group").slice(0,60),tiles,...(Number.isFinite(g.columns)&&g.columns>6?{columns:Math.min(MAX_COLUMNS,Math.round(g.columns))}:{})});
  }
  return {locked:raw.locked===true,theme:["app","violet","blue","charcoal","green","slate","brushed"].includes(raw.theme)?raw.theme:"app",density:["normal","compact","overview"].includes(raw.density)?raw.density:"normal",priority:seen.has(raw.priority)?raw.priority:null,groups:groups.length?groups:[{id:"media",name:"Media Centre",tiles:[]}]};
 }
 function migrate(raw){const layout=normalize(raw);for(const g of layout.groups)for(const t of g.tiles){delete t.x;delete t.y;if(t.color===oldColors[t.id]||t.color==="#315c91"||t.color==="#236bba")t.color=byId.get(t.id).color;}const media=layout.groups.find(g=>g.id==="media");if(media&&media.name==="Library")media.name="Media Centre";if(!layout.groups.some(g=>g.id==="discover")){const group={id:"discover",name:"Discover",tiles:[]};for(const id of ["discover","resume","next"]){const t=layout.groups.flatMap(g=>g.tiles).find(t=>t.id===id)||makeTile(id);for(const g of layout.groups)g.tiles=g.tiles.filter(x=>x.id!==id);group.tiles.push(t);}layout.groups.splice(1,0,group);}layout.priority=null;return layout;}
 function upgradeUtilitySizes(layout){
  for(const t of layout.groups.flatMap(g=>g.tiles))if(["librarySettings","dkSidebarServer"].includes(t.id)&&t.size==="small"&&!t.w&&!t.h){t.size="medium";}
  return layout;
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
 // Exchange the displayed coordinates, not stale preferred coordinates.
 // Tile dimensions, artwork, colours and live preferences remain attached to IDs.
 function swapTilePositions(a,b,positions){const p=positions.get(a?.id),q=positions.get(b?.id);if(!p||!q||a===b||a.locked||b.locked)return false;Object.assign(a,{x:q.x,y:q.y});Object.assign(b,{x:p.x,y:p.y});return true;}
 function animateTilePositions(nodes,before){if(typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;for(const [id,a] of before){const n=nodes.get(id);if(!n?.isConnected)continue;const b=n.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(Math.abs(dx)+Math.abs(dy)<1)continue;n.getAnimations().filter(x=>x.id==="metro-move").forEach(x=>x.cancel());const animation=n.animate([{transform:"translate("+dx+"px,"+dy+"px)"},{transform:"none"}],{duration:180,easing:"ease-out"});animation.id="metro-move";}}
 function resizeMenu(menu,{width,height,maxWidth,maxHeight,apply,close}){
  const make=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
  const toggle=make("button","Resize ▸"),options=make("div");toggle.type="button";toggle.setAttribute("aria-expanded","false");options.className="dk-tile-resize-options";options.hidden=true;
  toggle.onclick=()=>{options.hidden=!options.hidden;toggle.setAttribute("aria-expanded",String(!options.hidden));toggle.textContent=options.hidden?"Resize ▸":"Resize ▾";const r=menu.getBoundingClientRect();if(r.bottom>innerHeight-5)menu.style.top=Math.max(4,innerHeight-r.height-5)+"px";};
  for(const [label,w,h] of [["Small",1,1],["Medium",2,2],["Wide",4,2],["Large",4,4]]){const button=make("button",label+" · "+Math.min(w,maxWidth)+" × "+Math.min(h,maxHeight));button.type="button";button.onclick=()=>{close();apply(Math.min(w,maxWidth),Math.min(h,maxHeight));};options.append(button);}
  const custom=make("button","Custom Size…");custom.type="button";custom.onclick=()=>{close();const dialog=make("dialog"),form=make("form");dialog.className="dk-tile-size-dialog";form.append(make("h2","Custom tile size"));const fields=[];
   for(const [label,value,max] of [["Width (grid units)",width,maxWidth],["Height (grid units)",height,maxHeight]]){const l=make("label",label),input=make("input");input.type="number";input.min="1";input.max=String(max);input.step="1";input.required=true;input.value=String(Math.max(1,Math.min(max,value)));l.append(input);form.append(l);fields.push(input);}
   const actions=make("div"),cancel=make("button","Cancel"),save=make("button","Apply");cancel.type="button";cancel.onclick=()=>dialog.close();save.type="submit";actions.append(cancel,save);form.append(actions);dialog.append(form);document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const [w,h]=fields.map(n=>Number(n.value));dialog.close();apply(w,h);};dialog.showModal();fields[0].focus();fields[0].select();};options.append(custom);menu.append(toggle,options);
 }
 // Create a collision-free drop plan without changing the real layout or live DOM.
 function planTileDrop(layout,id,destination,x,y,positions,widths,targetId=null){
  const copy=JSON.parse(JSON.stringify(layout)),source=copy.groups.find(g=>g.tiles.some(t=>t.id===id)),dest=copy.groups.find(g=>g.id===destination),tile=source?.tiles.find(t=>t.id===id);
  if(!tile||tile.locked||!dest)return null;
  const dimension=t=>({...t,w:t.w||(sizes[t.size]||sizes.medium)[0],h:t.h||(sizes[t.size]||sizes.medium)[1]});
  for(const g of copy.groups)for(const t of g.tiles){const p=positions.get(t.id);if(p)Object.assign(t,{x:p.x,y:p.y});}
  const target=dest.tiles.find(t=>t.id===targetId&&t.id!==id);if(target?.locked)return null;
  const own=dimension(tile),requested=Math.max(0,Math.round(x)),width=Math.min(MAX_COLUMNS,Math.max(widths.get(dest.id)||6,requested+own.w));if(width>(dest.columns||6))dest.columns=width;
  if(source===dest&&target){swapTilePositions(tile,target,positions);}
  else{if(source!==dest){source.tiles=source.tiles.filter(t=>t.id!==id);dest.tiles.push(tile);}tile.x=Math.max(0,Math.min(Math.max(0,width-own.w),Math.round(x)));tile.y=Math.max(0,Math.min(200,Math.round(y)));}
  // Keep declared sizes intact; the existing packer clamps only the rendered width.
  const packed=new Map();
  for(const g of copy.groups){
   const p=pack(g.tiles.map(dimension),g===dest?width:widths.get(g.id)||6,g===dest?id:null);
   for(const t of g.tiles){const r=p.get(t.id);if(!r)return null;const old=positions.get(t.id);if(t.locked&&old&&(old.x!==r.x||old.y!==r.y))return null;Object.assign(t,{x:r.x,y:r.y});packed.set(t.id,{...r,group:g.id});}
  }
  copy.priority=null;return {layout:copy,positions:packed};
 }
 function layoutName(value){return String(value||"").trim().replace(/\s+/g," ").slice(0,60);}
 function readNamedLayouts(raw){const result={};for(const [id,entry] of Object.entries(raw&&typeof raw==="object"?raw:{}).slice(0,100)){if(!/^user-[a-z0-9-]{1,80}$/i.test(id)||!layoutName(entry?.name)||!Array.isArray(entry?.saved?.groups))continue;result[id]={name:layoutName(entry.name),saved:normalize(entry.saved),fit:entry.fit==="fill"||entry.fit==="proportional"?entry.fit:entry.fit===true?"proportional":entry.fit===false?"manual":"fill",spacing:[3,6,10].includes(entry.spacing)?entry.spacing:6,style:Object.hasOwn(presets,entry.style)?entry.style:"custom"};}return result;}
 // Workspace bands are independent of viewport size: resizing the window scales
 // or scrolls the workspace, never changes its saved tile coordinates.
 function workspaceBands(groups){const base=groups.length===1?6:12;const widths=new Map(groups.map(g=>[g.id,Math.min(MAX_COLUMNS,Math.max(6,g.columns||6))]));const bands=[];let band=[],used=0;for(const g of groups){const w=widths.get(g.id);if(band.length&&used+w>base){bands.push(band);band=[];used=0;}band.push({id:g.id,x:used,w});used+=w;if(used>=base){bands.push(band);band=[];used=0;}}if(band.length)bands.push(band);return {bands,width:Math.max(base,...bands.map(b=>b.reduce((n,g)=>n+g.w,0))),base,widths};}
 function fitWorkspace(width,height,columns,bands,gap,rowGap,list=false){
 const min=36, max=110;
 const widthLimit=Math.floor((width-(columns-1)*gap)/Math.max(1,columns));
 const fits=unit=>bands.reduce((sum,band)=>sum+Math.max(0,...band.map(g=>Math.max(g.minHeight||0,g.header+(g.rows?g.rows*(list?Math.min(48,unit):unit)+(g.rows-1)*gap:Math.max(g.emptyHeight||96,unit))))),0)+Math.max(0,bands.length-1)*rowGap<=height;
 let unit=Math.max(min,Math.min(max,widthLimit));
 while(unit>min&&!fits(unit))unit--;
 return {unit,cell:list?Math.min(48,unit):unit};
}
 function sectionCapacity(index,total,count){const remaining=Math.max(1,count-index%count),occupied=Math.min(remaining,Math.max(1,total-index));return 6*(remaining-occupied+1);}
 function sectionColumns(group,index,total,count){return Math.min(sectionCapacity(index,total,count),Math.max(6,group.columns||6));}
 function trackWidth(columns){return `calc(${columns/6*100}% + ${(columns/6-1)*6}px)`;}
 function favoriteTarget(selection,tileId){const row=selection?.local;if(!row?.id||!["movie","tv"].includes(row.kind)||selection.radio)return null;return {row,scope:row.kind==="tv"&&(tileId==="tabTV"||tileId==="discover")?"series":"episode"};}
 function favoriteLabel(selection,id,api){
  if(selection?.radioStationId&&api?.radioHas)return (api.radioHas(selection.radioStationId)?"Remove from":"Add to")+" Radio Favourites";
  if(selection?.tvChannel)return globalThis.DKLiveTV?.tileFavoriteLabel(selection.tvChannel)||"";
  const t=favoriteTarget(selection,id);return t&&api?(api.has(t.row,t.scope)?"Remove from":"Add to")+" Favourites":"";
 }
 function paintTileFavorite(star,selection,id,api){const label=favoriteLabel(selection,id,api);star.hidden=!label;if(!label){star.textContent="";return;}const on=label.startsWith("Remove");star.textContent=on?"★":"☆";star.dataset.favorite=String(on);star.title=label;}
 function toggleTileFavorite(selection,id,api){
  if(selection?.radioStationId)return !!api?.radioToggle?.(selection.radioStationId);
  if(selection?.tvChannel)return !!globalThis.DKLiveTV?.toggleTileFavorite(selection.tvChannel);
  const t=favoriteTarget(selection,id);return !!(t&&api&&api.toggle(t.row,t.scope));
 }
 function open({mount=null,launch=()=>{},onClose=()=>{},getLive=()=>({}),getMedia=async()=>null,openMedia=()=>{},mediaAction=async()=>false}={}){
  if(document.getElementById("dkExperimental"))return;
  let layout;try{const saved=localStorage.getItem(key),older=localStorage.getItem(previousKey)||localStorage.getItem(legacyKey);layout=saved?normalize(JSON.parse(saved)):older?migrate(JSON.parse(older)):defaults();if(localStorage.getItem("dk-kinehall.metro-utility-size.v1")!=="yes"){upgradeUtilitySizes(layout);localStorage.setItem(key,JSON.stringify(layout));localStorage.setItem("dk-kinehall.metro-utility-size.v1","yes");}}catch(_){layout=defaults();}
  const presetKey=key+".presets";let activePreset="custom",profiles={},fitOptions={},spacingOptions={},named={},fitSchema=0;
  const knownPreset=id=>Object.hasOwn(presets,id)||Object.hasOwn(named,id);
  const presetName=id=>named[id]?.name||presets[id]||"Custom Layout";
  const presetStyle=id=>named[id]?.style||id;
  const presetBase=id=>named[id]?normalize(named[id].saved):presetLayout(id);
  try{const p=JSON.parse(localStorage.getItem(presetKey)||"null");if(p){named=readNamedLayouts(p.named);profiles=p.profiles||{};fitOptions=p.fit||{};fitSchema=p.fitSchema||0;spacingOptions=p.spacing||{};if(knownPreset(p.active)){activePreset=p.active;layout=profiles[activePreset]?normalize(profiles[activePreset]):presetBase(activePreset);}}}catch(_){}
  // Enable proportional fit once for the currently selected layout, without touching its tiles.
  if(fitSchema<2){fitOptions[activePreset]="fill";fitSchema=2;}
  // Restore the exact pre-Cinema saved layout once, without changing tile properties.
  const restoreKey=key+".restore-pre-cinema-v1";
  let restoring=false;
  try{if(localStorage.getItem(key+".cinema-home-v1")==="yes"&&localStorage.getItem(restoreKey)!=="yes"){
   const saved=JSON.parse(localStorage.getItem(presetKey)||"null");
   if(saved?.active==="cinema"){
    const previous=named["user-before-cinema-home-v1"];
    if(previous){
     const same=Object.keys(profiles).find(id=>id!=="cinema"&&knownPreset(id)&&JSON.stringify(normalize(profiles[id]))===JSON.stringify(previous.saved));
     activePreset=same||"user-before-cinema-home-v1";layout=normalize(previous.saved);
     if(!same){fitOptions[activePreset]=previous.fit;spacingOptions[activePreset]=previous.spacing;}
     restoring=true;
    }else{
     const candidates=Object.keys(profiles).filter(id=>id!=="cinema"&&knownPreset(id));
     if(candidates.length===1){activePreset=candidates[0];layout=normalize(profiles[activePreset]);restoring=true;}
    }
   }else restoring=true; // User already selected another layout; leave it alone.
  }}catch(_){}
  const el=(tag,cls="",value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  const btn=(parent,label,fn,cls="")=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);parent.append(b);return b;};
  const dlg=el(mount?"section":"dialog","dk-experimental dk-menu-no-resize dk-metro"+(mount?" dk-home-tiles":""));dlg.id="dkExperimental";dlg.setAttribute("aria-label","Windows tile workspace");
  // The mounted Home needs no header; section creation is in its existing context menu.
  if(!mount){const header=el("header","dk-metro-head");btn(header,"Close",()=>dlg.close());dlg.append(header);}
  const grid=el("div","dk-metro-grid"),status=el("div","dk-metro-status");status.setAttribute("role","status");
  dlg.append(grid,status);(mount||document.body).append(dlg);grid.tabIndex=0;grid.setAttribute("aria-label","Home tiles. Right-click the background for layout options.");
  const groupNodes=new Map(),nodes=new Map(),media=new Map(),urls=new Map(),pending=new Set(),tokens=new Map(),undo=[],tileDue=new Map(),tileHistory=new Map();
  const rotatingTiles=new Set(["tabMovies","tabTV","dkNavWatch","dkNavCollections","discover","resume","next","libraryRadio","dkNavLibrary"]);
  const arm=id=>tileDue.set(id,Date.now()+intervalFor(id));
  const controlsVisible=n=>!!n&&(n.classList.contains("dk-tile-controls-visible")||n.matches(":focus-visible"));
  const hideTileControls=(n,id)=>{if(n.classList.contains("dk-tile-controls-visible")){n.classList.remove("dk-tile-controls-visible");if(media.has(id))arm(id);}};
  const hideOutsideControls=event=>{for(const [id,n] of nodes)if(!n.contains(event.target))hideTileControls(n,id);};
  const hideAllControls=()=>{for(const [id,n] of nodes)hideTileControls(n,id);};
  document.addEventListener("pointerdown",hideOutsideControls,true);
  const trackTilePointer=e=>{if(e.pointerType==="touch")return;const hit=document.elementFromPoint(e.clientX,e.clientY);for(const [id,n] of nodes)if(!hit||!n.contains(hit))hideTileControls(n,id);};
  document.addEventListener("pointermove",trackTilePointer,true);
  window.addEventListener("blur",hideAllControls);
  const displayedSelection=id=>id==="libraryLiveTV"?(tvPreview?.ready?{name:tvPreview.row.name,tvChannel:tvPreview.row}:null):media.get(id)?.selection;
  function syncTileStar(id){const star=nodes.get(id)?.querySelector(".dk-tile-favorite");if(star)paintTileFavorite(star,displayedSelection(id),id,window.DKCollections);}
  function updateArrows(id){const n=nodes.get(id),h=tileHistory.get(id),prev=n?.querySelector(".dk-tile-prev"),next=n?.querySelector(".dk-tile-next");if(prev){const available=id==="libraryLiveTV"?tvCursor>0:!!h&&h.index>0;prev.setAttribute("aria-disabled",String(!available));}if(next)next.setAttribute("aria-disabled",String(pending.has(id)||id==="libraryLiveTV"&&tvStarting));}
  function publishMedia(id,item,remember=true){
   if(window.DKLibraryMediaAvailable?.(item)===false)return;
   if(remember&&rotatingTiles.has(id)){let h=tileHistory.get(id);if(!h)h={items:[],index:-1};if(h.items[h.index]?.key!==item.key){h.items=h.items.slice(0,h.index+1);h.items.push(item);if(h.items.length>5)h.items.shift();h.index=h.items.length-1;}else h.items[h.index]=item;tileHistory.set(id,h);}
   clearArt(id);if(item.blob instanceof Blob)urls.set(id,URL.createObjectURL(item.blob));media.set(id,item);drawMedia(id);updateArrows(id);
  }
  function stepTile(tile,dir){
   const id=tile.id;if(!tile.live||pending.has(id))return;
   if(id==="libraryLiveTV"){if(tvStarting)return;if(dir<0&&tvCursor<=0)return;const position=tvCursor+dir,known=tvHistory[position];stopTVPreview();void startTVPreview(known||null,known?position:null);return;}
   const h=tileHistory.get(id),i=(h?.index??-1)+dir;if(h&&i>=0&&i<h.items.length){h.index=i;publishMedia(id,h.items[i],false);arm(id);return;}
   if(dir>0)void refreshOne(tile,true);
  }let editing=false,disposed=false,drag=null,suppress=0,cols=6,groupCount=1,cell=60,columnStep=66,gap=6,priority=layout.priority||null,menu=null,mediaTimer=null,menuCleanup=null,rotating=false;
  const save=()=>{layout.priority=priority;try{profiles[activePreset]=JSON.parse(JSON.stringify(layout));localStorage.setItem(key,JSON.stringify(layout));localStorage.setItem(presetKey,JSON.stringify({active:activePreset,profiles,fit:fitOptions,fitSchema,spacing:spacingOptions,named}));}catch(_){status.textContent="Layout could not be saved.";}};const snapshot=()=>{undo.push(JSON.stringify(layout));if(undo.length>30)undo.shift();};
  function setEditing(value){value=!!value&&!layout.locked;if(drag)endPointer(null,true);editing=value;dlg.classList.toggle("dk-metro-editing",editing);}
  const fitMode=()=>{const v=fitOptions[activePreset]??named[activePreset]?.fit??"fill";return v===true?"proportional":v===false?"manual":v;};
  const fitEnabled=()=>fitMode()!=="manual";
  function switchPreset(id){if(!knownPreset(id)||id===activePreset)return;if(drag)endPointer(null,true);save();activePreset=id;layout=profiles[id]?normalize(profiles[id]):presetBase(id);priority=layout.priority||null;undo.length=0;setEditing(false);seedMissing();save();paint();grid.scrollTop=0;}
  function resetLayout(){if(!confirm("Restore the current layout to its saved or factory arrangement?"))return;if(drag)endPointer(null,true);snapshot();layout=presetBase(activePreset);priority=null;delete fitOptions[activePreset];delete spacingOptions[activePreset];seedMissing();save();paint();grid.scrollTop=0;}
  function resetFactory(){if(!confirm("Restore built-in Home layouts? Your named saved layouts, media and settings will be kept."))return;if(drag)endPointer(null,true);for(const id of Object.keys(presets)){delete profiles[id];delete fitOptions[id];delete spacingOptions[id];}activePreset="classic";layout=defaults();priority=null;undo.length=0;setEditing(false);seedMissing();save();paint();grid.scrollTop=0;}
  function saveNamed(copy=false){if(Object.keys(named).length>=100){status.textContent="Saved layout limit reached (100).";return;}sectionName(copy?"Duplicate layout":"Save current layout as",copy?presetName(activePreset)+" copy":"",value=>{const name=layoutName(value);if(!name)return;if(Object.values(named).some(n=>n.name.toLowerCase()===name.toLowerCase())||Object.values(presets).some(n=>n.toLowerCase()===name.toLowerCase())){alert("A layout with this name already exists.");return;}save();const id="user-"+crypto.randomUUID();named[id]={name,saved:normalize(layout),fit:fitMode(),spacing:gap,style:presetStyle(activePreset)};profiles[id]=normalize(layout);fitOptions[id]=fitMode();spacingOptions[id]=gap;switchPreset(id);});}
  function renameNamed(){const id=activePreset;if(!named[id])return;sectionName("Rename saved layout",named[id].name,value=>{const name=layoutName(value);if(!name)return;if(Object.entries(named).some(([k,n])=>k!==id&&n.name.toLowerCase()===name.toLowerCase())||Object.values(presets).some(n=>n.toLowerCase()===name.toLowerCase())){alert("A layout with this name already exists.");return;}named[id].name=name;save();});}
  function updateNamed(){if(!named[activePreset])return;named[activePreset]={...named[activePreset],saved:normalize(layout),fit:fitMode(),spacing:gap};save();status.textContent="Saved layout updated.";}
  function deleteNamed(){const id=activePreset;if(!named[id]||!confirm("Delete saved layout "+named[id].name+"?"))return;delete named[id];delete profiles[id];delete fitOptions[id];delete spacingOptions[id];activePreset="classic";layout=profiles.classic?normalize(profiles.classic):defaults();priority=layout.priority||null;undo.length=0;setEditing(false);seedMissing();save();paint();grid.scrollTop=0;}
  const tiles=()=>layout.groups.flatMap(g=>g.tiles).filter(t=>byId.has(t.id));
  const dimensions=t=>{const a=sizes[t.size]||sizes.medium;return {...t,w:t.w||a[0],h:t.h||a[1]};};
  const clearArt=id=>{if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.delete(id);};
  const groupFor=id=>layout.groups.find(g=>g.tiles.some(t=>t.id===id));
  const groupCols=g=>Math.min(MAX_COLUMNS,Math.max(6,g.columns||6));
  const groupLimit=()=>MAX_COLUMNS;
  function seedMissing(){for(const g of layout.groups){const packed=pack(g.tiles.map(dimensions),Math.max(6,g.columns||6),priority);for(const tile of g.tiles){const r=packed.get(tile.id);if(!Number.isFinite(tile.x)||!Number.isFinite(tile.y)){tile.x=r.x;tile.y=r.y;}}}}
  function metrics(){if(drag?.moved)return;const canvas=workspaceBands(layout.groups);gap=[3,6,10].includes(spacingOptions[activePreset])?spacingOptions[activePreset]:named[activePreset]?.spacing||6;
   const style=getComputedStyle(grid),px=v=>parseFloat(v)||0;
   const width=Math.max(1,(grid.clientWidth||dlg.clientWidth||900)-px(style.paddingLeft)-px(style.paddingRight)-2);
   const fit=fitEnabled(),list=presetStyle(activePreset)==="list";grid.dataset.fit=String(fit);
   const unit=Math.max(48,Math.floor((width-(canvas.base-1)*gap)/canvas.base));
   columnStep=unit+gap;cell=list?48:Math.max(36,Math.min(110,unit));
   if(fit){
    const bands=canvas.bands.map(band=>band.map(item=>{const g=layout.groups.find(g=>g.id===item.id),p=pack(g.tiles.map(dimensions),item.w,priority),sub=groupNodes.get(item.id),heading=sub?.previousElementSibling,hs=heading&&getComputedStyle(heading),header=heading?Math.ceil(heading.getBoundingClientRect().height+px(hs.marginTop)+px(hs.marginBottom)):34;return {rows:Math.max(0,...[...p.values()].map(r=>r.y+r.h)),header,minHeight:95,emptyHeight:96};}));
    const height=Math.max(1,(grid.clientHeight||Math.max(120,dlg.clientHeight-10))-px(style.paddingTop)-px(style.paddingBottom)-4);
    const result=fitWorkspace(width,height,canvas.width,bands,gap,px(style.rowGap)||8,list);
    columnStep=(fitMode()==="fill"?Math.max(36,Math.floor((width-(canvas.width-1)*gap)/canvas.width)):result.unit)+gap;cell=result.cell;
   }
   grid.style.setProperty("--tile-gap",gap+"px");grid.style.setProperty("--unit",cell+"px");grid.style.setProperty("--dk-home-column",(columnStep-gap)+"px");
  }
  function current(active=priority){const out=new Map();for(const g of layout.groups)for(const [id,r] of pack(g.tiles.map(dimensions),groupCols(g),active))out.set(id,r);return out;}
  function reflow(active=priority){const animate=drag?.moved&&!matchMedia("(prefers-reduced-motion: reduce)").matches;const before=animate?new Map([...nodes].filter(([id])=>id!==drag.id).map(([id,n])=>[id,n.getBoundingClientRect()])):null;metrics();const canvas=workspaceBands(layout.groups);grid.style.gridTemplateColumns="repeat("+canvas.width+", var(--dk-home-column))";for(const [row,band] of canvas.bands.entries())for(const item of band){const sub=groupNodes.get(item.id);if(!sub)continue;sub.parentElement.style.gridColumn=(item.x+1)+" / span "+item.w;sub.parentElement.style.gridRow=String(row+1);sub.style.gridTemplateColumns="repeat("+item.w+", minmax(0,1fr))";sub.style.removeProperty("width");}const p=current(active);for(const [id,r] of p){const n=nodes.get(id);if(!n)continue;n.style.gridColumn=(r.x+1)+" / span "+r.w;n.style.gridRow=(r.y+1)+" / span "+r.h;n.dataset.compact=String(r.w===1||r.h===1);}if(before)for(const [id,a] of before){const n=nodes.get(id),b=n.getBoundingClientRect();if(Math.abs(a.left-b.left)+Math.abs(a.top-b.top)>1){n.getAnimations().filter(x=>x.id==="metro-move").forEach(x=>x.cancel());const animation=n.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`},{transform:"none"}],{duration:145,easing:"ease-out"});animation.id="metro-move";}}return p;}
  function resizeTile(tile,w,h){if(layout.locked||tile.locked)return;const g=groupFor(tile.id),before=new Map([...nodes].map(([id,n])=>[id,n.getBoundingClientRect()])),positions=current();snapshot();for(const t of g.tiles){const p=positions.get(t.id);if(p)Object.assign(t,{x:p.x,y:p.y});}const r=positions.get(tile.id),limit=groupLimit(g);tile.w=Math.max(1,Math.min(limit,w));tile.h=Math.max(1,Math.min(12,h));tile.x=Math.max(0,Math.min(r.x,limit-tile.w));if(tile.x+tile.w>6)g.columns=Math.max(g.columns||6,tile.x+tile.w);priority=tile.id;const placed=reflow();for(const t of g.tiles){const p=placed.get(t.id);if(p)Object.assign(t,{x:p.x,y:p.y});}priority=null;save();animateTilePositions(nodes,before);}
  function closeMenu(){menuCleanup?.();menuCleanup=null;menu?.remove();menu=null;}
  function sectionName(title,value,apply){
   const editor=el("dialog","dk-metro-section-editor"),form=el("form"),heading=el("h2","",title),input=el("input");
   input.type="text";input.maxLength=60;input.required=true;input.value=value||"";input.setAttribute("aria-label","Section name");
   const actions=el("div","dk-metro-section-actions"),cancel=btn(actions,"Cancel",()=>editor.close()),submit=el("button","","Save");submit.type="submit";actions.append(submit);form.append(heading,input,actions);editor.append(form);document.body.append(editor);
   editor.addEventListener("close",()=>editor.remove(),{once:true});form.onsubmit=e=>{e.preventDefault();const name=input.value.trim();if(!name)return;editor.close();apply(name);};editor.showModal();input.focus();input.select();
  }
  function newGroup(){if(layout.groups.length>=24)return;sectionName("Add section","",name=>{snapshot();layout.groups.push({id:crypto.randomUUID(),name,tiles:[]});save();paint();});}
  function removeGroup(g){if(layout.groups.length<=1)return;if(!confirm("Remove "+g.name+"? Its tiles will move to another section."))return;snapshot();const target=layout.groups.find(x=>x!==g);for(const t of g.tiles){delete t.x;delete t.y;target.tiles.push(t);}layout.groups=layout.groups.filter(x=>x!==g);priority=null;seedMissing();save();paint();}
  function menuAt(e,tile){
   closeMenu();menu=el("div","dk-metro-menu");menu.setAttribute("role","menu");document.body.append(menu);
   const action=(label,fn)=>btn(menu,label,()=>{closeMenu();fn();});
   if(tile){
    const spec=byId.get(tile.id),presetTile=presetBase(activePreset).groups.flatMap(g=>g.tiles).find(t=>t.id===tile.id)||makeTile(tile.id);action("Open "+spec.label,()=>launchTile(tile.id,false));
    if(media.has(tile.id)&&tile.id==="dkNavLibrary"){const displayed=media.get(tile.id).selection;action("Open displayed title",()=>openMedia(displayed));}else if(media.has(tile.id)&&tile.id==="showPlayer"){action("Stop playback",()=>void mediaAction("stop-player",media.get(tile.id).selection).then(()=>refreshOne(tile,true)));}else if(media.has(tile.id))action("Open displayed title",()=>launchTile(tile.id,true));
    if(!layout.locked&&!tile.locked){const r=current().get(tile.id);if(r)resizeMenu(menu,{width:r.w,height:r.h,maxWidth:groupLimit(groupFor(tile.id)),maxHeight:12,apply:(w,h)=>resizeTile(tile,w,h),close:closeMenu});action("Move tile",()=>{setEditing(true);nodes.get(tile.id)?.focus();});}
    const shown=displayedSelection(tile.id);
    const favLabel=favoriteLabel(shown,tile.id,window.DKCollections);if(favLabel)action(favLabel,()=>toggleTileFavorite(shown,tile.id,window.DKCollections));
    if(tile.id==="resume"&&shown?.local){
     for(const [command,label] of [["remove","Remove from Continue Watching"],["watched","Mark as watched"],["restart","Start from beginning"]])action(label,()=>void applyMediaAction(tile,shown,command));
    }
    action(tile.live?"Turn Live Tile off":"Turn Live Tile on",()=>{snapshot();tile.live=!tile.live;save();paint();});
    if(rotatingTiles.has(tile.id)||tile.id==="libraryLiveTV"){action("Previous title / channel",()=>stepTile(tile,-1));action("Next title / channel",()=>stepTile(tile,1));}
    action(layout.locked?"Unlock Home layout":"Lock Home layout",()=>{snapshot();layout.locked=!layout.locked;setEditing(false);save();paint();});
    if(!layout.locked)action(tile.locked?"Unlock tile":"Lock tile",()=>{snapshot();tile.locked=!tile.locked;save();paint();});
    if(!layout.locked&&!tile.locked){
    action("Tile colour…",()=>window.DKColourPicker.open({title:spec.label,current:tile.color===spec.color?"":tile.color,fallback:spec.color,apply:colour=>{if(layout.locked||tile.locked||!tiles().includes(tile))return;snapshot();tile.color=colour||spec.color;save();paint();}}));
    action("Reset tile size",()=>{snapshot();delete tile.w;delete tile.h;tile.size=presetTile.size;if(presetTile.w)tile.w=presetTile.w;if(presetTile.h)tile.h=presetTile.h;priority=tile.id;save();reflow();});
    action("Reset tile position",()=>{snapshot();const group=presetBase(activePreset).groups.find(g=>g.tiles.some(t=>t.id===tile.id)),d=group&&pack(group.tiles.map(dimensions),6).get(tile.id);if(d){tile.x=d.x;tile.y=d.y;}else{delete tile.x;delete tile.y;}priority=tile.id;seedMissing();save();reflow();});
    action("Reset tile",()=>{snapshot();const original=presetBase(activePreset).groups.find(g=>g.tiles.some(t=>t.id===tile.id));const target=layout.groups.find(g=>g.id===original?.id)||groupFor(tile.id);if(target!==groupFor(tile.id))moveTiles(layout,[tile.id],target.id);for(const k of Object.keys(tile))delete tile[k];Object.assign(tile,presetTile);const originalPosition=original&&pack(original.tiles.map(dimensions),6).get(tile.id);if(originalPosition){tile.x=originalPosition.x;tile.y=originalPosition.y;}priority=tile.id;seedMissing();save();paint();});
    for(const g of layout.groups.filter(g=>g!==groupFor(tile.id)))action("Move to "+g.name,()=>{snapshot();moveTiles(layout,[tile.id],g.id);delete tile.x;delete tile.y;priority=tile.id;seedMissing();save();paint();});
    action("Unpin tile",()=>{snapshot();for(const g of layout.groups)g.tiles=g.tiles.filter(t=>t.id!==tile.id);save();paint();});
    }
   }else{
    action(layout.locked?"Unlock Home layout":"Lock Home layout",()=>{snapshot();layout.locked=!layout.locked;setEditing(false);save();paint();});
    if(!layout.locked){
    menu.append(el("div","dk-layout-menu-heading","LAYOUT OPTIONS · "+presetName(activePreset)));for(const [id,label] of Object.entries(presets))action((id===activePreset?"✓ ":"")+label,()=>switchPreset(id));if(Object.keys(named).length)menu.append(el("div","dk-layout-menu-heading","MY SAVED LAYOUTS"));for(const [id,entry] of Object.entries(named).sort((a,b)=>a[1].name.localeCompare(b[1].name)))action((id===activePreset?"✓ ":"")+entry.name,()=>switchPreset(id));action("Save Current Layout As…",()=>saveNamed());action("Duplicate Current Layout…",()=>saveNamed(true));if(named[activePreset]){action("Update Saved Layout",updateNamed);action("Rename Saved Layout…",renameNamed);action("Delete Saved Layout…",deleteNamed);}for(const [mode,label] of [["fill","Fill Window"],["proportional","Proportional Fit"],["manual","Manual size"]])action((fitMode()===mode?"✓ ":"")+label,()=>{fitOptions[activePreset]=mode;save();reflow();});for(const [size,label] of [[3,"Tight"],[6,"Normal"],[10,"Wide"]])action("Tile spacing: "+label,()=>{spacingOptions[activePreset]=size;save();reflow();});action("Restore Factory Defaults",resetFactory);action("Undo layout change",undoLast);const group=e.target.closest(".dk-metro-group")?.dataset.group;if(group){const g=layout.groups.find(x=>x.id===group);if(g){action("Rename section",()=>{sectionName("Rename section",g.name,name=>{snapshot();g.name=name;save();paint();});});action("Expand category sideways",()=>{if(groupCols(g)>=MAX_COLUMNS)return;snapshot();g.columns=Math.min(MAX_COLUMNS,groupCols(g)+2);save();reflow();});const i=layout.groups.indexOf(g);for(const [dir,label] of [[-1,"Move section earlier"],[1,"Move section later"]])if(i+dir>=0&&i+dir<layout.groups.length)action(label,()=>{snapshot();layout.groups.splice(i,1);layout.groups.splice(i+dir,0,g);save();paint();});if(layout.groups.length>1)action("Remove section",()=>removeGroup(g));}}action("Add section",newGroup);
    action(editing?"Done editing":"Edit layout",()=>setEditing(!editing));action("Reset Home Layout",resetLayout);
    const pinned=new Set(tiles().map(t=>t.id));for(const spec of catalog.filter(t=>!pinned.has(t.id)))action("Pin "+spec.label,()=>{snapshot();layout.groups[0].tiles.push(makeTile(spec.id));seedMissing();save();paint();});
    for(const [theme,name] of [["app","Metro Obsidian"],["charcoal","Original Charcoal"],["slate","Midnight Slate"],["brushed","Brushed Charcoal"],["blue","Blue"],["violet","Violet"],["green","Green"]])action("Background: "+name,()=>{snapshot();layout.theme=theme;save();paint();});
    }
   }
   const rect=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-rect.width-5))+"px";menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-rect.height-5))+"px";
   const outside=event=>{if(!menu?.contains(event.target))closeMenu();};document.addEventListener("pointerdown",outside,true);menuCleanup=()=>document.removeEventListener("pointerdown",outside,true);
  }
  function undoLast(){if(layout.locked||!undo.length)return;layout=normalize(JSON.parse(undo.pop()));priority=layout.priority||null;save();paint();}
  function launchTile(id,displayed=true){if(id==="showPlayer"||id==="dkNavLibrary"&&(!displayed||!media.has(id))){if(!mount)dlg.close();launch(id);return;}if(id==="libraryLiveTV"){const row=displayed&&tvPreview?.ready?tvPreview.row:null;stopTVPreview();if(!mount)dlg.close();if(row)void window.DKLiveTV?.playMetroTV(row);else launch(id);return;}if(displayed&&media.has(id)){const selection=media.get(id).selection;if(id==="libraryRadio"){const node=nodes.get(id);if(window.DKLiveTV?.playMetroRadio)void window.DKLiveTV.playMetroRadio(selection,()=>window.DKMetroMediaPreview?.clear(node));else launch(id);}else if(id==="resume"){void window.DKMetroMediaPreview.open(nodes.get(id),()=>openMedia(selection,id));}else openMedia(selection,id);return;}if(["discover","resume","next"].includes(id)){launch("dkNavLibrary");return;}if(!mount)dlg.close();launch(id);}
  function live(){const data=getLive()||{};for(const [id,n] of nodes){const l=n.querySelector(".dk-exp-live");if(!l||media.has(id))continue;l.textContent=String(data[id]||"");if(id==="dkSidebarServer")n.dataset.serverState=String(data[id]||"unknown").toLowerCase();}}
  async function applyMediaAction(tile,selection,command){
   try{if(!await mediaAction(command,selection))return;if(disposed)return;
    if(command==="remove"||command==="watched")tileHistory.delete(tile.id);
    if(media.get(tile.id)?.selection?.local?.id===selection.local?.id){await window.DKMetroMediaPreview?.clear(nodes.get(tile.id));tokens.set(tile.id,(tokens.get(tile.id)||0)+1);pending.delete(tile.id);media.delete(tile.id);clearArt(tile.id);drawMedia(tile.id);}
    if(command!=="restart")await refreshOne(tile,true);
   }catch(_){status.textContent="Could not update Continue Watching.";}
  }
  function drawMedia(id){const n=nodes.get(id),item=media.get(id);if(!n)return;window.DKMetroMediaPreview?.attach(n,id,item);const l=n.querySelector(".dk-exp-live");if(item){n.classList.toggle("dk-metro-art",urls.has(id));n.classList.toggle("dk-metro-radio-art",(id==="libraryRadio"||id==="showPlayer"&&item.selection.radio)&&urls.has(id));n.style.removeProperty("--art");if(urls.has(id))n.style.setProperty("--art",'url("'+urls.get(id)+'")');const music=item.selection.music;const title=music&&music.artist&&music.title?[item.selection.name,music.artist+" · "+music.title].join(" — "):item.selection.name;l.textContent=title;n.title=title+" · "+byId.get(id).label;n.setAttribute("aria-label",n.title);}else{n.classList.remove("dk-metro-art","dk-metro-radio-art");n.style.removeProperty("--art");l.textContent="";n.title=byId.get(id).label;n.setAttribute("aria-label",n.title);}const star=n.querySelector(".dk-tile-favorite");if(star)paintTileFavorite(star,item?.selection,id,window.DKCollections);const actions=n.querySelector(".dk-library-tile-actions");if(actions)actions.hidden=!item?.selection;}
  async function refreshOne(tile,force=false){
   const id=tile.id,n=nodes.get(id);if(!force&&id==="resume"&&n?.classList.contains("dk-resume-preview-playing"))return;if(!tile.live||!n||pending.has(id)||(!force&&(menu||drag||document.hidden||document.querySelector("dialog[open]:not(#dkExperimental)")||(id!=="showPlayer"&&media.has(id)&&controlsVisible(n)))))return;
   if(!rotatingTiles.has(id)&&id!=="showPlayer")return;
   pending.add(id);updateArrows(id);const token=(tokens.get(id)||0)+1;tokens.set(id,token);
   try{const exclude=[...media.entries()].filter(([k])=>k!==id).map(([,v])=>v.key);const item=await getMedia(id,exclude,media.get(id)?.key);if(disposed||tokens.get(id)!==token||!tiles().some(t=>t.id===id&&t.live)||(!force&&(menu||drag||document.hidden||(id!=="showPlayer"&&media.has(id)&&controlsVisible(nodes.get(id))||document.querySelector("dialog[open]:not(#dkExperimental)")))))return;
    if(!item?.selection){if(id==="resume"||id==="libraryRadio"||id==="showPlayer"){window.DKMetroMediaPreview?.clear(n);media.delete(id);tileHistory.delete(id);clearArt(id);drawMedia(id);}return;}publishMedia(id,item);
   }catch(_){}finally{if(tokens.get(id)===token){pending.delete(id);if(rotatingTiles.has(id)){if(!media.has(id))tileDue.set(id,Date.now()+1500);else arm(id);}updateArrows(id);}}
  }
  function rotate(){if(disposed)return;const blocked=document.hidden||menu||drag||document.querySelector("dialog[open]:not(#dkExperimental)");const now=Date.now();for(const t of tiles()){if(!t.live||!rotatingTiles.has(t.id))continue;if(media.has(t.id)&&(blocked||controlsVisible(nodes.get(t.id)))){arm(t.id);continue;}if(blocked||pending.has(t.id))continue;if(!tileDue.has(t.id))tileDue.set(t.id,now);if(pending.size>=3)continue;if(tileDue.get(t.id)<=now)void refreshOne(t);} }
  let tvPreview=null,tvGeneration=0,tvStarting=false,tvTimer=null,tvPrevious="",tvRetry=null,tvHistory=[],tvCursor=-1;
  function stopTVPreview(){
   tvGeneration++;tvStarting=false;updateArrows("libraryLiveTV");clearTimeout(tvTimer);clearTimeout(tvRetry);tvTimer=tvRetry=null;
   const p=tvPreview;tvPreview=null;syncTileStar("libraryLiveTV");if(p){p.unhover?.();p.video.onplaying=p.video.onerror=p.video.onended=null;p.video.pause();p.video.removeAttribute("src");p.video.load();p.video.remove();const n=nodes.get("libraryLiveTV");if(n){n.classList.remove("dk-metro-tv-preview");const l=n.querySelector(".dk-exp-live");if(l)l.textContent="";n.title="Live TV";n.setAttribute("aria-label","Live TV");}}
   void window.DKLibraryBridge?.metroTVPreview?.("stop").catch(()=>{});
  }
  function previewRetry(ms){clearTimeout(tvRetry);if(!disposed&&!document.hidden)tvRetry=setTimeout(()=>void startTVPreview(),ms);}
  async function startTVPreview(requested=null,historyIndex=null){
   const tile=tiles().find(t=>t.id==="libraryLiveTV"),node=nodes.get("libraryLiveTV"),bridge=window.DKLibraryBridge,api=window.DKLiveTV;
   if(disposed||document.hidden||!tile?.live||!node||!bridge?.metroTVPreview||!api?.nextMetroTV||tvStarting||tvPreview)return;
   tvStarting=true;updateArrows("libraryLiveTV");const generation=++tvGeneration;let row=null;
   try{
    const playing=await bridge.metroNowPlaying?.(true).catch(()=>null);
    if(disposed||generation!==tvGeneration)return;
    if(playing?.radio&&!node.matches(":hover")&&!requested){tvStarting=false;updateArrows("libraryLiveTV");previewRetry(5000);return;}
    row=requested||await api.nextMetroTV(tvPrevious);if(disposed||generation!==tvGeneration)return;
    if(!row){tvStarting=false;updateArrows("libraryLiveTV");previewRetry(30000);return;}
    const grant=await bridge.metroTVPreview("start",row);if(disposed||generation!==tvGeneration)return;
    const video=el("video","dk-metro-tv-video");video.muted=true;video.defaultMuted=true;video.playsInline=true;video.autoplay=true;video.preload="auto";video.setAttribute("aria-hidden","true");video.tabIndex=-1;
    const p={row,video,ready:false};tvPreview=p;tvStarting=false;p.unhover=api.bindPreviewAudio?.(node,video,grant.token);
    const fail=()=>{if(tvPreview!==p)return;api.metroTVFail(row);stopTVPreview();previewRetry(600);};
    video.onplaying=()=>{if(tvPreview!==p||p.ready)return;p.ready=true;syncTileStar("libraryLiveTV");clearTimeout(tvTimer);tvPrevious=row.kind+":"+row.value;if(historyIndex!==null)tvCursor=historyIndex;else if(tvHistory[tvCursor]?.kind+":"+tvHistory[tvCursor]?.value!==tvPrevious){tvHistory=tvHistory.slice(0,tvCursor+1);tvHistory.push(row);if(tvHistory.length>12)tvHistory.shift();tvCursor=tvHistory.length-1;}updateArrows("libraryLiveTV");node.classList.add("dk-metro-tv-preview");node.querySelector(".dk-exp-live").textContent=row.name;node.title=row.name+" · Live TV";node.setAttribute("aria-label",node.title);const rotate=()=>{if(node.matches(":hover")){tvTimer=setTimeout(rotate,1000);return;}stopTVPreview();previewRetry(400);};tvTimer=setTimeout(rotate,window.DKLiveSources?.previewDurationMs||120000);};
    video.onerror=fail;video.onended=fail;node.prepend(video);video.src=grant.src;tvTimer=setTimeout(fail,20000);void video.play().catch(fail);
   }catch(_){if(generation!==tvGeneration)return;if(row)api.metroTVFail(row);stopTVPreview();previewRetry(900);}
  }
  const tvVisibility=()=>{if(document.hidden)stopTVPreview();else previewRetry(250);};document.addEventListener("visibilitychange",tvVisibility);
  function startPointer(e,tile,node){
   if(e.button!==0||layout.locked||tile.locked||drag||e.target.closest(".dk-metro-menu,.dk-tile-arrows,.dk-tile-favorite,.dk-library-tile-actions"))return;
   const resize=e.target.closest(".dk-metro-grip");if(resize)e.preventDefault();const positions=current(),r=positions.get(tile.id);if(!r)return;const group=groupFor(tile.id);
   drag={id:tile.id,tile,node,pointer:e.pointerId,resize:!!resize,rect:r,group,startX:e.clientX,startY:e.clientY,old:{...tile},oldPriority:priority,oldColumns:group.columns,initialPositions:positions,originalTiles:group.tiles.map(t=>({t,old:{...t}})),expanded:false,scrollY:grid.scrollTop,scrollX:grid.scrollLeft,moved:false,frame:0,ghost:null,lastCell:"",bounds:node.getBoundingClientRect(),widths:new Map(layout.groups.map(g=>[g.id,groupCols(g)])),geometry:new Map([...groupNodes].map(([id,n])=>{const r=n.getBoundingClientRect(),section=n.parentElement.getBoundingClientRect(),cols=groupCols(layout.groups.find(g=>g.id===id)),scale=r.width/(n.offsetWidth||1)||1;return [id,{r,section,step:(r.width+gap*scale)/cols,row:(cell+gap)*scale,gap:gap*scale}];})),plan:null,point:null,scrollFrame:0,previewNodes:new Set()};node.setPointerCapture(e.pointerId);
  }
  function movePointer(e){
   if(!drag||e.pointerId!==drag.pointer)return;
   const d=drag,scale=grid.getBoundingClientRect().width/(grid.offsetWidth||1)||1,dx=(e.clientX-d.startX)/scale+grid.scrollLeft-d.scrollX,dy=(e.clientY-d.startY)/scale+grid.scrollTop-d.scrollY;
   if(!d.moved&&Math.hypot(dx,dy)<(d.resize?5:8))return;
   if(!d.moved){d.moved=true;snapshot();d.node.classList.add("dk-metro-dragging");{const ghost=d.node.cloneNode(true);ghost.querySelectorAll("video,.dk-tile-arrows,.dk-metro-grip,.dk-tile-favorite,.dk-library-tile-actions").forEach(v=>v.remove());ghost.classList.add("dk-metro-floating");ghost.setAttribute("aria-hidden","true");ghost.tabIndex=-1;Object.assign(ghost.style,{position:"fixed",left:d.bounds.left+"px",top:d.bounds.top+"px",width:d.bounds.width+"px",height:d.bounds.height+"px",margin:"0",pointerEvents:"none",zIndex:"10000"});dlg.append(ghost);d.ghost=ghost;}}
   e.preventDefault();if(d.ghost){if(d.resize){d.ghost.style.width=Math.max(columnStep-gap,d.bounds.width+e.clientX-d.startX)+"px";d.ghost.style.height=Math.max(cell,d.bounds.height+e.clientY-d.startY)+"px";}else d.ghost.style.transform=`translate3d(${e.clientX-d.startX}px,${e.clientY-d.startY}px,0)`;}d.latest={dx,dy};if(!d.resize){d.point={x:e.clientX,y:e.clientY};if(!d.scrollFrame)dragFrame(d);return;}if(!d.frame)d.frame=requestAnimationFrame(()=>{d.frame=0;if(drag===d)applyPointer(d);});
  }
  function clearDropPreview(d){
   d.targetSection?.classList.remove("dk-metro-section-target");d.targetSection=null;d.marker?.remove();d.marker=null;
   for(const n of d.previewNodes){n.style.removeProperty("translate");n.classList.remove("dk-metro-preview-shift");}d.previewNodes.clear();
  }
  function previewDrop(d){
   const point=d.point;if(!point)return;const scroll=grid.scrollTop-d.scrollY,viewport=grid.getBoundingClientRect();
   let group=null,geo=null;
   if(point.x>=viewport.left&&point.x<=viewport.right&&point.y>=viewport.top&&point.y<=viewport.bottom){
    let distance=Infinity;const scrollX=grid.scrollLeft-d.scrollX;for(const [id,g] of d.geometry){const r=g.section,top=r.top-scroll,bottom=r.bottom-scroll,left=r.left-scrollX,right=r.right-scrollX;const dx=Math.max(left-point.x,0,point.x-right),dy=Math.max(top-point.y,0,point.y-bottom);const dist=Math.hypot(dx,dy);if(dist<distance&&dist<=24){group=id;geo=g;distance=dist;}}if(!group){let nearest=-Infinity;for(const [id,g] of d.geometry){const r=g.section,left=r.left-scrollX,right=r.right-scrollX;if(point.y>=r.top-scroll-12&&point.y<=r.bottom-scroll+12&&point.x>=right&&point.x>=left&&right>nearest){group=id;geo=g;nearest=right;}}}
   }
   if(!group){if(d.dropKey!==null){clearDropPreview(d);d.dropKey=null;d.plan=null;}return;}
   const rawX=(point.x-geo.r.left+grid.scrollLeft-d.scrollX)/geo.step,rawY=(point.y-geo.r.top+scroll)/geo.row;
   const width=d.widths.get(group),bottom=Math.max(0,...layout.groups.find(g=>g.id===group).tiles.filter(t=>t.id!==d.id).map(t=>{const p=d.initialPositions.get(t.id);return p?p.y+p.h:0;}));
   const cx=Math.max(0,Math.min(MAX_COLUMNS-1,Math.floor(rawX))),cy=Math.max(0,Math.min(bottom,Math.floor(rawY)));
   const target=layout.groups.find(g=>g.id===group).tiles.find(t=>{const p=d.initialPositions.get(t.id);return t.id!==d.id&&p&&rawY>=p.y&&rawY<p.y+p.h&&rawX>=p.x&&rawX<p.x+p.w;});
   const own=dimensions(d.tile),x=Math.max(0,Math.min(Math.max(0,MAX_COLUMNS-own.w),target?d.initialPositions.get(target.id).x:cx)),y=target?d.initialPositions.get(target.id).y:cy;
   const key=[group,x,y,target?.id||""].join(":");
   if(key!==d.dropKey){clearDropPreview(d);d.dropKey=key;d.plan=planTileDrop(layout,d.id,group,x,y,d.initialPositions,d.widths,target?.id);
    if(d.plan){d.targetSection=groupNodes.get(group)?.parentElement;d.targetSection?.classList.add("dk-metro-section-target");d.marker=el("div","dk-metro-drop-placeholder");dlg.append(d.marker);
     for(const [id,p] of d.plan.positions){if(id===d.id)continue;const orig=d.initialPositions.get(id),n=nodes.get(id),g=d.geometry.get(p.group);if(!orig||!n||!g||groupFor(id)?.id!==p.group)continue;const dx=(p.x-orig.x)*g.step,dy=(p.y-orig.y)*g.row;if(dx||dy){n.classList.add("dk-metro-preview-shift");n.style.translate=dx+"px "+dy+"px";d.previewNodes.add(n);}}
    }
   }
   if(d.plan&&d.marker){const p=d.plan.positions.get(d.id),g=d.geometry.get(p.group);Object.assign(d.marker.style,{left:g.r.left-(grid.scrollLeft-d.scrollX)+p.x*g.step+"px",top:g.r.top-scroll+p.y*g.row+"px",width:p.w*g.step-g.gap+"px",height:p.h*g.row-g.gap+"px"});}
  }
  function dragFrame(d){if(drag!==d||!d.moved||d.resize)return;const point=d.point,v=grid.getBoundingClientRect(),edge=65;if(point&&point.x>=v.left-20&&point.x<=v.right+20){const speed=point.y<v.top+edge?-Math.min(20,Math.max(0,(v.top+edge-point.y)/3)):point.y>v.bottom-edge?Math.min(20,Math.max(0,(point.y-v.bottom+edge)/3)):0;if(speed)grid.scrollTop+=speed;const hs=point.x<v.left+edge?-Math.min(20,Math.max(0,(v.left+edge-point.x)/3)):point.x>v.right-edge?Math.min(20,Math.max(0,(point.x-v.right+edge)/3)):0;if(hs>0&&grid.scrollLeft+grid.clientWidth>=grid.scrollWidth-3&&!fitEnabled()){const limit=MAX_COLUMNS*columnStep;if(grid.scrollWidth<limit){if(!d.runway){d.runway=el("div","dk-metro-drag-runway");grid.append(d.runway);}d.runway.style.left=Math.min(limit,grid.scrollWidth+columnStep*2)+"px";}}if(hs)grid.scrollLeft+=hs;}
   previewDrop(d);d.scrollFrame=requestAnimationFrame(()=>{d.scrollFrame=0;dragFrame(d);});
  }
  function applyPointer(d){const {dx,dy}=d.latest;const deltaX=Math.round(dx/columnStep),deltaY=Math.round(dy/(cell+gap));priority=d.id;
   const limit=groupLimit(d.group),x=d.resize?d.rect.x:Math.max(0,Math.min(limit-d.rect.w,d.rect.x+deltaX)),w=d.resize?Math.max(1,Math.min(limit-x,d.rect.w+deltaX)):d.rect.w;
   const bottom=Math.max(0,...d.originalTiles.filter(({t})=>t.id!==d.id).map(({t})=>{const p=d.initialPositions.get(t.id);return p?p.y+p.h:0;}));const wantedY=Math.max(0,Math.min(Math.max(d.rect.y,bottom),d.rect.y+deltaY)),wantedH=Math.max(1,Math.min(12,d.rect.h+deltaY));const cellKey=[x,w,wantedY,wantedH].join(":");if(cellKey===d.lastCell)return;d.lastCell=cellKey;
   const needed=Math.max(6,d.oldColumns||6,x+w);
   if(needed>6&&!d.expanded){d.expanded=true;for(const {t} of d.originalTiles){const p=d.initialPositions.get(t.id);if(p){t.x=p.x;t.y=p.y;}}}
   if(d.expanded){if(needed>6)d.group.columns=needed;else delete d.group.columns;}
   if(d.resize){d.tile.x=x;d.tile.y=d.rect.y;d.tile.w=w;d.tile.h=Math.max(1,Math.min(12,d.rect.h+deltaY));}
   else{d.tile.x=x;d.tile.y=wantedY;}
   reflow(d.id);
  }
  function endPointer(e,cancel=false){
   if(!drag||e&&e.pointerId!==drag.pointer)return;const d=drag;
   if(d.frame){cancelAnimationFrame(d.frame);d.frame=0;if(!cancel&&d.latest)applyPointer(d);}
   if(d.scrollFrame)cancelAnimationFrame(d.scrollFrame);
   if(!cancel&&!d.resize&&d.moved&&e){d.point={x:e.clientX,y:e.clientY};previewDrop(d);}
   const before=new Map([...nodes].map(([id,n])=>[id,n.getBoundingClientRect()]));
   clearDropPreview(d);d.runway?.remove();d.ghost?.remove();drag=null;d.node.classList.remove("dk-metro-dragging");
   if(d.node.hasPointerCapture(d.pointer))d.node.releasePointerCapture(d.pointer);if(d.resize||d.moved)suppress=Date.now()+350;if(!d.moved)return;
   if(cancel||!d.resize&&!d.plan){for(const {t,old} of d.originalTiles){Object.assign(t,old);for(const k of ["x","y","w","h"])if(!(k in old))delete t[k];}if(d.oldColumns===undefined)delete d.group.columns;else d.group.columns=d.oldColumns;priority=d.oldPriority;undo.pop();reflow();return;}
   if(!d.resize){const next=d.plan.layout;
    // Keep existing live nodes attached to their own tile objects and move only the DOM nodes that change section.
    const original=new Map(tiles().map(t=>[t.id,t]));for(const g of next.groups){const actual=layout.groups.find(x=>x.id===g.id);if(g.columns>6)actual.columns=g.columns;else delete actual.columns;actual.tiles=g.tiles.map(p=>{const t=original.get(p.id);Object.assign(t,{x:p.x,y:p.y});return t;});for(const t of actual.tiles){const n=nodes.get(t.id),sub=groupNodes.get(g.id);if(n.parentElement!==sub)sub.append(n);}}
    priority=null;reflow();save();animateTilePositions(nodes,before);return;
   }
   priority=d.id;const placed=reflow();for(const t of tiles()){const r=placed.get(t.id);if(r)Object.assign(t,{x:r.x,y:r.y});}priority=null;save();if(!d.resize)animateTilePositions(nodes,before);
  }
  function paint(){
   stopTVPreview();for(const n of nodes.values())void window.DKMetroMediaPreview?.clear(n);closeMenu();dlg.dataset.theme=layout.theme;dlg.dataset.preset=presetStyle(activePreset);grid.replaceChildren();nodes.clear();groupNodes.clear();
   const ids=new Set(tiles().map(t=>t.id));for(const id of new Set([...media.keys(),...pending,...tileDue.keys()]))if(!ids.has(id)||!tiles().find(t=>t.id===id)?.live){media.delete(id);tileHistory.delete(id);tileDue.delete(id);pending.delete(id);clearArt(id);tokens.set(id,(tokens.get(id)||0)+1);}
   for(const group of layout.groups){const section=el("section","dk-metro-group");section.dataset.group=group.id;const heading=el("h2","dk-metro-group-name");const label=btn(heading,group.name,e=>{e.stopPropagation();menuAt(e,null);},"dk-metro-section-label");label.title="Edit section: "+group.name;label.setAttribute("aria-haspopup","menu");section.append(heading);const sub=el("div","dk-metro-group-grid");section.append(sub);grid.append(section);groupNodes.set(group.id,sub);for(const tile of group.tiles){
    const spec=byId.get(tile.id),node=btn(sub,"",e=>{if(editing||Date.now()<suppress&&e.detail!==0)return;if(e.target.closest(".dk-metro-grip,.dk-tile-arrows,.dk-tile-favorite,.dk-library-tile-actions"))return;if(tile.id!=="libraryRadio"&&tile.live&&node.querySelector(".dk-tile-arrows")&&e.detail!==0&&node.dataset.lastPointer==="touch"&&!node.classList.contains("dk-tile-controls-visible")){node.classList.add("dk-tile-controls-visible");arm(tile.id);return;}launchTile(tile.id,true);},"dk-exp-tile dk-metro-tile");nodes.set(tile.id,node);node.dataset.tile=tile.id;node.style.setProperty("--tile",tile.color);node.style.setProperty("--metro-role",tile.color);node.title=spec.label;node.setAttribute("aria-label",spec.label);node.draggable=false;
    const icon=el("span","dk-exp-icon"),ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");path.setAttribute("d",glyphs[tile.id]||glyphs.showPlayer);path.setAttribute("fill","currentColor");path.setAttribute("fill-rule","evenodd");svg.append(path);icon.append(svg);
    const copy=el("span","dk-metro-copy");copy.append(el("span","dk-exp-label",spec.label),el("span","dk-exp-live"));node.append(icon,copy);
    if(tile.id==="dkNavLibrary"&&tile.live){
     const actions=el("span","dk-library-tile-actions");actions.hidden=true;
     for(const [label,title,displayed] of [["Library","Open the media library (L)",false],["View","Open the displayed suggestion (Enter)",true]]){const action=el("span","dk-library-tile-action",label);action.title=title;action.setAttribute("aria-hidden","true");action.addEventListener("pointerdown",e=>e.stopPropagation());action.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(!editing)launchTile(tile.id,displayed);});actions.append(action);}node.append(actions);
     node.addEventListener("keydown",e=>{if(e.key.toLowerCase()==="l"&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!editing){e.preventDefault();e.stopPropagation();launchTile(tile.id,false);}});
    }
    const star=el("span","dk-tile-favorite");star.hidden=true;star.setAttribute("aria-hidden","true");star.addEventListener("pointerdown",e=>e.stopPropagation());star.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();const selected=displayedSelection(tile.id);if(!toggleTileFavorite(selected,tile.id,window.DKCollections))status.textContent="Could not save favourite.";syncTileStar(tile.id);});node.append(star);node.addEventListener("keydown",e=>{if(e.key.toLowerCase()==="f"&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&favoriteLabel(displayedSelection(tile.id),tile.id,window.DKCollections)){e.preventDefault();e.stopPropagation();toggleTileFavorite(displayedSelection(tile.id),tile.id,window.DKCollections);syncTileStar(tile.id);}});node.setAttribute("aria-keyshortcuts",tile.id==="dkNavLibrary"?"F L Enter":"F");
    if(tile.live&&(rotatingTiles.has(tile.id)||tile.id==="libraryLiveTV")){const controls=el("span","dk-tile-arrows");for(const [dir,cls,label,glyph] of [[-1,"dk-tile-prev","Previous title or channel","‹"],[1,"dk-tile-next","Next title or channel","›"]]){const arrow=el("span","dk-tile-arrow "+cls,glyph);arrow.title=label;arrow.setAttribute("aria-hidden","true");arrow.addEventListener("pointerdown",e=>e.stopPropagation());arrow.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(arrow.getAttribute("aria-disabled")!=="true")stepTile(tile,dir);});controls.append(arrow);}node.append(controls);node.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();e.stopPropagation();stepTile(tile,e.key==="ArrowLeft"?-1:1);}});}
    if(!layout.locked&&!tile.locked){const grip=el("span","dk-metro-grip");grip.title="Drag corner to resize tile";grip.setAttribute("aria-hidden","true");node.append(grip);}
    if(tile.live&&node.querySelector(".dk-tile-arrows")){
     node.addEventListener("pointerdown",e=>{node.dataset.lastPointer=e.pointerType;},true);
     const reveal=e=>{if(e.pointerType==="mouse"||e.pointerType==="pen"){const hit=document.elementFromPoint(e.clientX,e.clientY);if(!hit||!node.contains(hit)){hideTileControls(node,tile.id);return;}for(const [id,other] of nodes)if(other!==node)hideTileControls(other,id);node.classList.add("dk-tile-controls-visible");}};
     node.addEventListener("pointerenter",reveal);node.addEventListener("pointermove",reveal);
     node.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch")hideTileControls(node,tile.id);});
     node.addEventListener("pointercancel",()=>hideTileControls(node,tile.id));
    }
    node.addEventListener("pointerdown",e=>startPointer(e,tile,node));node.addEventListener("pointermove",movePointer);node.addEventListener("pointerup",e=>endPointer(e));node.addEventListener("pointercancel",e=>endPointer(e,true));node.addEventListener("lostpointercapture",e=>endPointer(e,true));
    node.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();menuAt(e,tile);};
    drawMedia(tile.id);updateArrows(tile.id);
   }}
   reflow();live();previewRetry(400);
  }
  dlg.oncontextmenu=e=>{e.preventDefault();menuAt(e,null);};
  const cancelDragOnBlur=()=>{if(drag)endPointer(null,true);};window.addEventListener("blur",cancelDragOnBlur);
  const keyboard=e=>{if((e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")&&dlg.contains(document.activeElement)&&!document.activeElement.closest(".dk-metro-tile")){e.preventDefault();const r=grid.getBoundingClientRect();menuAt({target:grid,clientX:r.left+12,clientY:r.top+12},null);return;}if(e.key==="Escape"){if(drag)endPointer(null,true);else {closeMenu();hideAllControls();}}if(!layout.locked&&(editing||undo.length>0)&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!document.querySelector("dialog[open]:not(#dkExperimental)")){e.preventDefault();undoLast();}};
  const refreshFavorites=()=>{for(const id of nodes.keys())syncTileStar(id);};window.addEventListener("dk-favorites-changed",refreshFavorites);window.addEventListener("dk-radio-favorites-changed",refreshFavorites);
  const refreshAvailability=()=>{
   for(const [id,h] of tileHistory){const current=h.items[h.index];h.items=h.items.filter(item=>window.DKLibraryMediaAvailable?.(item)!==false);h.index=h.items.indexOf(current);if(h.index<0)h.index=h.items.length-1;updateArrows(id);}
   for(const [id,item] of media){if(window.DKLibraryMediaAvailable?.(item)!==false)continue;
    tokens.set(id,(tokens.get(id)||0)+1);pending.delete(id);void window.DKMetroMediaPreview?.clear(nodes.get(id));media.delete(id);clearArt(id);drawMedia(id);updateArrows(id);tileDue.set(id,Date.now());
   }
  };window.addEventListener("dk-library-availability-changed",refreshAvailability);
  document.addEventListener("keydown",keyboard);const observer=new ResizeObserver(()=>{if(!drag)reflow();});observer.observe(dlg);observer.observe(grid);
  setEditing(false);const timer=setInterval(live,1000);const playerTimer=setInterval(()=>{const t=tiles().find(x=>x.id==="showPlayer");if(t)void refreshOne(t);},4000);mediaTimer=setInterval(rotate,500);
  dlg.dkDispose=()=>{if(disposed)return;if(drag)endPointer(null,true);disposed=true;for(const n of nodes.values())void window.DKMetroMediaPreview?.clear(n);stopTVPreview();document.removeEventListener("visibilitychange",tvVisibility);document.removeEventListener("pointerdown",hideOutsideControls,true);document.removeEventListener("pointermove",trackTilePointer,true);window.removeEventListener("blur",hideAllControls);clearInterval(timer);clearInterval(playerTimer);clearInterval(mediaTimer);observer.disconnect();window.removeEventListener("blur",cancelDragOnBlur);window.removeEventListener("dk-favorites-changed",refreshFavorites);window.removeEventListener("dk-radio-favorites-changed",refreshFavorites);window.removeEventListener("dk-library-availability-changed",refreshAvailability);document.removeEventListener("keydown",keyboard);closeMenu();for(const id of urls.keys())clearArt(id);dlg.remove();onClose();};
  if(!mount)dlg.addEventListener("close",dlg.dkDispose,{once:true});
  seedMissing();paint();save();if(restoring){try{const stored=JSON.parse(localStorage.getItem(presetKey)||"null");if(stored?.active===activePreset&&stored.profiles?.[activePreset])localStorage.setItem(restoreKey,"yes");}catch(_){}}if(!mount)dlg.showModal();rotate();const firstPlayer=tiles().find(t=>t.id==="showPlayer");if(firstPlayer)void refreshOne(firstPlayer);
 }
 return {open,defaults,presetLayout,presets,normalize,migrate,upgradeUtilitySizes,moveTiles,place,pack,sizes,catalog,palette,glyphs,sectionCapacity,sectionColumns,trackWidth,intervalFor,swapTilePositions,animateTilePositions,resizeMenu,planTileDrop,layoutName,readNamedLayouts,workspaceBands,fitWorkspace,MAX_COLUMNS,favoriteTarget,favoriteLabel,paintTileFavorite,toggleTileFavorite};
});
