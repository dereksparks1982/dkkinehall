/* Independent Windows 8.1-inspired Start workspace. No library writes. */
(function(root,factory){
 const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKExperimental=api;
})(globalThis,function(){
 "use strict";
 const key="dk-kinehall.experimental.tiles.v1";
 const sizes={small:[1,1],medium:[2,2],wide:[4,2],large:[4,4]};
 const catalog=[
 ["dkNavLibrary","Library","⌂","#315c91","wide"],["tabMovies","Movies","▣","#ad2449","large"],["tabTV","TV Shows","▤","#6942ad","wide"],
 ["libraryLiveTV","Live TV","▦","#006eaa","medium"],["libraryRadio","Radio TV","♫","#a64c19","medium"],["dkNavWatch","Favorites","☆","#a92267","medium"],
 ["dkNavCollections","Collections","▥","#087c79","medium"],["dkNavRecordings","DVR Centre","▣","#236bba","wide"],["showPlayer","Player","▶","#287c35","medium"],
 ["dkNavStudio","Video Editing","▰","#354e70","medium"],["dkNavAddons","Add-ons","◇","#067b85","medium"],["dkNavSkins","Skins","◈","#9b4e21","medium"],
 ["librarySettings","Settings","⚙","#506379","small"],["dkSidebarServer","Server","●","#297543","small"],["clock","Clock","◷","#18558d","wide"]
 ].map(([id,label,icon,color,size])=>({id,label,icon,color,size}));
 const byId=new Map(catalog.map(t=>[t.id,t]));
 const colors=["#176f9f","#ad2449","#6942ad","#006eaa","#a64c19","#a92267","#087c79","#236bba","#287c35","#663a9b","#067b85","#9b4e21","#506379","#297543","#18558d","#3d4659"];
 const makeTile=id=>({id,size:byId.get(id).size,color:byId.get(id).color,live:true});
 function defaults(){return {theme:"app",density:"normal",groups:[
  {id:"media",name:"Library",tiles:["dkNavLibrary","tabMovies","tabTV","dkNavWatch","dkNavCollections"].map(makeTile)},
  {id:"broadcast",name:"Entertainment",tiles:["showPlayer","libraryLiveTV","libraryRadio","dkNavRecordings","clock"].map(makeTile)},
  {id:"tools",name:"Tools",tiles:["dkNavStudio","dkNavAddons","dkNavSkins","librarySettings","dkSidebarServer"].map(makeTile)}
 ]};}
 function normalize(raw){
 if(raw&&Array.isArray(raw.groups))raw={...raw,groups:raw.groups.map(g=>g&&({...g,tiles:Array.isArray(g.tiles)?g.tiles.map(t=>t?.id==="dkNavHome"?{...t,id:"dkNavLibrary"}:t):[]}))};
  if(!raw||!Array.isArray(raw.groups))return defaults();
  const seen=new Set(),groupIds=new Set(),groups=[];
  for(const g of raw.groups.slice(0,24)){if(!g||typeof g.id!=="string"||groupIds.has(g.id))continue;groupIds.add(g.id);
   const tiles=[];for(const t of Array.isArray(g.tiles)?g.tiles:[]){if(!byId.has(t?.id)||seen.has(t.id))continue;seen.add(t.id);const base=makeTile(t.id);tiles.push({...base,size:Object.hasOwn(sizes,t.size)?t.size:base.size,color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:base.color,live:t.live!==false});}
   groups.push({id:g.id,name:String(g.name||"Group").slice(0,60),tiles});
  }
  return {theme:["app","violet","blue","charcoal","green"].includes(raw.theme)?raw.theme:"app",density:["normal","compact","overview"].includes(raw.density)?raw.density:"normal",groups:groups.length?groups:[{id:"media",name:"Media Centre",tiles:[]}]};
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
 function open({mount=null,launch=()=>{},onClose=()=>{},getLive=()=>({})}={}){
  const previous=document.getElementById("dkExperimental");if(previous)return;
  let layout;try{layout=normalize(JSON.parse(localStorage.getItem(key)||"null"));}catch(_){layout=defaults();}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(layout));}catch(_){notice.textContent="Layout could not be saved.";}};
  const el=(tag,cls="",value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
  const btn=(parent,label,fn,cls="")=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);parent.append(b);return b;};
  const dlg=el(mount?"section":"dialog","dk-experimental dk-menu-no-resize"+(mount?" dk-home-tiles":""));dlg.id="dkExperimental";dlg.setAttribute("aria-label","Home tile workspace");
  const header=el("header","dk-exp-header"),title=el("div","dk-exp-title"),actions=el("div","dk-exp-actions");
  title.append(el("h1","","Home"),el("p","","DK Kinehall"));header.append(title,actions);
  if(!mount){const close=btn(dlg,"×",()=>dlg.close(),"dk-ui-close");close.setAttribute("aria-label","Close");close.dataset.dkClosePrepared="1";}
  const edit=btn(actions,"Customize",()=>{editing=!editing;selection.clear();paint();});const all=btn(actions,"All tiles",()=>{showAll=!showAll;paint();});
  const density=el("select","");density.setAttribute("aria-label","Tile scale");for(const [v,t] of [["normal","Normal"],["compact","Compact"],["overview","Overview"]]){const o=el("option","",t);o.value=v;density.append(o);}density.value=layout.density;density.onchange=()=>{layout.density=density.value;save();paint();};actions.append(density);
  const theme=el("select","");theme.setAttribute("aria-label","Background theme");for(const [v,t] of [["app","App theme"],["violet","Violet"],["blue","Blue"],["charcoal","Charcoal"],["green","Green"]]){const o=el("option","",t);o.value=v;theme.append(o);}theme.value=layout.theme;theme.onchange=()=>{layout.theme=theme.value;save();paint();};actions.append(theme);
  btn(actions,"Reset layout",()=>{if(confirm("Reset only the Home tile layout?")){layout=defaults();selection.clear();density.value=layout.density;theme.value=layout.theme;save();paint();}});
  const notice=el("div","dk-exp-notice");notice.setAttribute("role","status");
  const strip=el("div","dk-exp-strip"),commands=el("section","dk-exp-commands"),library=el("section","dk-exp-catalog");
  dlg.append(header,notice,strip,library,commands);(mount||document.body).append(dlg);
  let editing=false,showAll=false,dragIds=[],selection=new Set();
  const selectedTiles=()=>layout.groups.flatMap(g=>g.tiles).filter(t=>selection.has(t.id));
  function changed(){save();paint();}
  function choose(id,multi){if(!multi)selection.clear();if(selection.has(id)&&multi)selection.delete(id);else selection.add(id);paintCommands();for(const n of strip.querySelectorAll("[data-tile]"))n.setAttribute("aria-pressed",String(selection.has(n.dataset.tile)));}
  function available(){return catalog.filter(t=>t.id==="clock"||t.id==="dkNavStudio"||document.getElementById(t.id));}
  function live(){const data=getLive()||{},now=new Date();for(const n of strip.querySelectorAll("[data-live]")){const id=n.dataset.live;n.textContent=id==="clock"?now.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):String(data[id]||"");}}
  function paintCommands(){
   commands.replaceChildren();commands.hidden=!editing;edit.setAttribute("aria-pressed",String(editing));if(!editing)return;
   const selected=selectedTiles(),label=el("strong","",selected.length?selected.length+" selected":"Select tiles to customize");commands.append(label);
   for(const size of Object.keys(sizes)){const b=btn(commands,size[0].toUpperCase()+size.slice(1),()=>{for(const t of selected)t.size=size;changed();});b.disabled=!selected.length;}
   const color=el("select","");color.setAttribute("aria-label","Tile colour");const first=el("option","","Tile colour");first.value="";color.append(first);for(const c of colors){const o=el("option","",c);o.value=c;o.style.background=c;color.append(o);}color.disabled=!selected.length;color.onchange=()=>{if(colors.includes(color.value)){for(const t of selected)t.color=color.value;changed();}};commands.append(color);const custom=el("input","");custom.type="color";custom.setAttribute("aria-label","Custom tile colour");custom.value=selected[0]?.color||"#315c91";custom.disabled=!selected.length;custom.onchange=()=>{for(const t of selected)t.color=custom.value;changed();};commands.append(custom);
   const dest=el("select","");dest.setAttribute("aria-label","Move selected tiles to group");const o=el("option","","Move to group…");o.value="";dest.append(o);for(const g of layout.groups){const o=el("option","",g.name);o.value=g.id;dest.append(o);}dest.disabled=!selected.length;dest.onchange=()=>{if(dest.value&&moveTiles(layout,[...selection],dest.value))changed();};commands.append(dest);
   for(const direction of [-1,1]){const b=btn(commands,direction<0?"Move earlier":"Move later",()=>{for(const g of layout.groups){const a=g.tiles;if(direction<0){for(let i=1;i<a.length;i++)if(selection.has(a[i].id)&&!selection.has(a[i-1].id))[a[i-1],a[i]]=[a[i],a[i-1]];}else{for(let i=a.length-2;i>=0;i--)if(selection.has(a[i].id)&&!selection.has(a[i+1].id))[a[i],a[i+1]]=[a[i+1],a[i]];}}changed();});b.disabled=!selected.length;}
   const toggle=btn(commands,selected.some(t=>t.live)?"Turn live tiles off":"Turn live tiles on",()=>{const value=!selected.some(t=>t.live);for(const t of selected)t.live=value;changed();});toggle.disabled=!selected.length;
   const unpin=btn(commands,"Unpin",()=>{for(const g of layout.groups)g.tiles=g.tiles.filter(t=>!selection.has(t.id));selection.clear();changed();});unpin.disabled=!selected.length;
   btn(commands,"New group",()=>{if(layout.groups.length>=24)return;const name=prompt("Group name","New group");if(name===null)return;const id=globalThis.crypto?.randomUUID?.()||String(Date.now());layout.groups.push({id,name:name.trim().slice(0,60)||"Group",tiles:[]});if(selection.size)moveTiles(layout,[...selection],id);changed();});
  }
  function paint(){
   const scroll=strip.scrollLeft;dlg.dataset.theme=layout.theme;dlg.dataset.density=layout.density;dlg.dataset.edit=String(editing);
   notice.textContent=editing?"Select tiles, right-click for customization, or drag selected tiles into another group.":"Choose a tile to open its existing Kinehall feature. Right-click to customize.";
   strip.replaceChildren();const enabled=new Set(available().map(t=>t.id));
   for(const [index,g] of layout.groups.entries()){
    const group=el("section","dk-exp-group"),heading=el("div","dk-exp-group-head");group.dataset.group=g.id;
    if(editing){const name=el("input","");name.value=g.name;name.maxLength=60;name.setAttribute("aria-label","Group name");name.onchange=()=>{g.name=name.value.trim()||"Group";changed();};heading.append(name);
     for(const d of [-1,1]){const b=btn(heading,d<0?"←":"→",()=>{const j=index+d;if(j<0||j>=layout.groups.length)return;[layout.groups[index],layout.groups[j]]=[layout.groups[j],layout.groups[index]];changed();});b.disabled=index+d<0||index+d>=layout.groups.length;b.setAttribute("aria-label",d<0?"Move group left":"Move group right");}
     if(!g.tiles.length&&layout.groups.length>1)btn(heading,"Delete group",()=>{layout.groups=layout.groups.filter(x=>x!==g);changed();});
    }else heading.append(el("h2","",g.name));
    const grid=el("div","dk-exp-grid"),packed=place(g.tiles.filter(t=>enabled.has(t.id)));grid.style.setProperty("--cols",String(packed.width));group.append(heading,grid);
    group.ondragover=e=>{if(editing&&dragIds.length){e.preventDefault();e.dataTransfer.dropEffect="move";group.classList.add("dk-exp-drop");}};group.ondragleave=e=>{if(!group.contains(e.relatedTarget))group.classList.remove("dk-exp-drop");};group.ondrop=e=>{if(!editing||!dragIds.length)return;e.preventDefault();const ids=dragIds;dragIds=[];if(moveTiles(layout,ids,g.id))changed();};
    for(const {tile,x,y,w,h} of packed.items){const spec=byId.get(tile.id),node=btn(grid,"",e=>{if(editing){choose(tile.id,true);return;}if(tile.id==="clock")return;if(!mount)dlg.close();launch(tile.id);},"dk-exp-tile");
     node.dataset.tile=tile.id;node.dataset.size=tile.size;node.style.setProperty("--tile",tile.color);node.style.gridColumn=(x+1)+" / span "+w;node.style.gridRow=(y+1)+" / span "+h;node.title=spec.label;node.setAttribute("aria-label",spec.label);node.setAttribute("aria-pressed",String(editing&&selection.has(tile.id)));node.draggable=editing;
     node.append(el("span","dk-exp-icon",spec.icon),el("span","dk-exp-label",spec.label));if(tile.live&&tile.size!=="small"){const l=el("span","dk-exp-live");l.dataset.live=tile.id;node.append(l);}
     node.oncontextmenu=e=>{e.preventDefault();if(!editing){editing=true;selection=new Set([tile.id]);paint();}else choose(tile.id,e.ctrlKey||e.shiftKey);};
     node.ondragstart=e=>{if(!editing){e.preventDefault();return;}if(!selection.has(tile.id))selection=new Set([tile.id]);dragIds=[...selection];e.dataTransfer.setData("text/plain","dk-experimental-tile");e.dataTransfer.effectAllowed="move";paintCommands();};
     node.ondragend=()=>{dragIds=[];for(const g of strip.querySelectorAll(".dk-exp-drop"))g.classList.remove("dk-exp-drop");};
     node.ondragover=e=>{if(editing&&dragIds.length){e.preventDefault();e.stopPropagation();}};
     node.ondrop=e=>{if(!editing||!dragIds.length)return;e.preventDefault();e.stopPropagation();const ids=dragIds;dragIds=[];if(moveTiles(layout,ids,g.id,tile.id))changed();};
    }strip.append(group);
   }
   library.replaceChildren();library.hidden=!showAll;all.setAttribute("aria-pressed",String(showAll));if(showAll){
    const pinned=new Set(layout.groups.flatMap(g=>g.tiles.map(t=>t.id)));library.append(el("h2","","All available tiles"));
    for(const t of available()){const b=btn(library,(pinned.has(t.id)?"✓ ":"+ ")+t.label,()=>{if(pinned.has(t.id))return;layout.groups[0].tiles.push(makeTile(t.id));changed();});b.disabled=pinned.has(t.id);}}
   paintCommands();strip.scrollLeft=scroll;live();
  }
  strip.addEventListener("wheel",e=>{if(e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||strip.scrollWidth<=strip.clientWidth)return;e.preventDefault();strip.scrollLeft+=e.deltaY;},{passive:false});
  const timer=setInterval(live,1000);let disposed=false;dlg.dkDispose=()=>{if(disposed)return;disposed=true;clearInterval(timer);dlg.remove();onClose();};if(!mount)dlg.addEventListener("close",dlg.dkDispose,{once:true});
  paint();if(!mount)dlg.showModal();
 }
 return {open,defaults,normalize,moveTiles,place,sizes,catalog};
});