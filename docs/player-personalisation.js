/* Move existing player controls; never clone handlers, execute theme HTML, or touch Home. */
(()=>{"use strict";
const api=window.DKPersonalisationLayout,root=document.documentElement;
if(!api||!window.DKLibraryBridge?.internalPages||!window.DKProfile)return;
const top=document.querySelector(".topbar>.header-tools"),bottom=document.querySelector(".dk-metro-player-actions");
if(!top||!bottom)return;
const key=window.DKProfile.key("dk-media-window.personalisation.player.v1");
const elements={open:document.getElementById("dkMetroOpen"),queue:document.getElementById("dkMetroQueue"),more:document.getElementById("dkMetroMore"),windows:document.getElementById("returnToLibrary")};
for(const id of ["library","guide","picture","audio","record"])elements[id]=bottom.querySelector('[data-action="'+id+'"]');
if(api.ids.some(id=>!elements[id]))return;
const guide=elements.guide;
const original=Object.fromEntries(api.ids.map(id=>[id,{label:elements[id].querySelector("span")?.textContent||elements[id].getAttribute("aria-label")||id,aria:elements[id].getAttribute("aria-label"),title:elements[id].title}]));
function applyAppearance(layout){
 for(const id of api.ids){
  const n=elements[id],s=layout.appearance[id]||{},o=original[id],span=n.querySelector("span");
  if(span)span.textContent=s.label||o.label;
  if(s.label)n.setAttribute("aria-label",s.label+" ("+(o.aria||o.label)+")");
  else if(o.aria)n.setAttribute("aria-label",o.aria);
  n.title=s.label?s.label+" · "+o.title:o.title;
  if(s.color){n.style.setProperty("--dk-personal-custom",s.color);n.style.setProperty("--dk-personal-custom-ink",api.ink(s.color));n.dataset.dkPersonalColour="custom";}
  else{n.style.removeProperty("--dk-personal-custom");n.style.removeProperty("--dk-personal-custom-ink");delete n.dataset.dkPersonalColour;}
 }
}
let state=api.defaults(),touch=null,suppressUntil=0,holdTimer=null;
const cancelHold=()=>{clearTimeout(holdTimer);holdTimer=null;};
try{state=api.normalize(JSON.parse(localStorage.getItem(key)||"null"));}catch(_){}
for(const id of api.ids)elements[id].dataset.dkPersonalAction=id;
const metro=()=>root.dataset.dkAppearance==="metro"&&!root.classList.contains("dk-guide-mini-player");
const live=()=>!guide.hidden;
function persist(next){state=api.normalize(next);try{localStorage.setItem(key,JSON.stringify(state));}catch(_){}apply();}
function arrange(container,ids){
 // Do not move already-correct nodes: keep keyboard focus and pointer state.
 const current=[...container.children].filter(n=>n.dataset.dkPersonalAction).map(n=>n.dataset.dkPersonalAction);
 if(current.join("|")===ids.join("|"))return;
 const focus=document.activeElement;
 for(const id of ids)container.append(elements[id]);
 if(focus?.isConnected&&focus.dataset.dkPersonalAction)focus.focus({preventScroll:true});
}
function apply(){
 const active=root.dataset.dkAppearance==="metro",layout=active?state:api.defaults(),p=api.rows(layout,live());
 // Keep hidden Guide in the DOM even outside live playback.
 if(!live()){
  const full=api.rows(layout,true),row=full.top.includes("guide")?"top":"bottom";
  p[row].splice(Math.min(p[row].length,full[row].indexOf("guide")),0,"guide");
 }
 arrange(top,p.top);arrange(bottom,p.bottom);applyAppearance(layout);
 top.dataset.dkPersonalToolbar="top";bottom.dataset.dkPersonalToolbar="bottom";
 for(const id of api.ids){const n=elements[id];n.draggable=false;n.dataset.dkDragUnlocked=String(metro()&&!state.locked);}
 root.dataset.dkPersonalPlayer=active?"ready":"off";
}
const label=id=>elements[id].getAttribute("aria-label")||id;
const locate=(x,y)=>{
 const node=document.elementFromPoint(x,y);let row=node?.closest("[data-dk-personal-toolbar]");
 // Pointer capture changes event targets; geometry remains authoritative.
 if(![top,bottom].includes(row))row=[top,bottom].find(n=>{const r=n.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;});
 if(!row)return null;
 const children=[...row.children].filter(n=>n.dataset.dkPersonalAction&&!n.hidden);
 let index=children.findIndex(n=>x<n.getBoundingClientRect().left+n.getBoundingClientRect().width/2);
 if(index<0)index=children.length;
 return {row:row.dataset.dkPersonalToolbar,index};
};
function clean(){cancelHold();const old=touch;touch=null;if(old?.started){const n=elements[old.id];try{if(n.hasPointerCapture(old.pointer))n.releasePointerCapture(old.pointer);}catch(_){}}for(const n of [top,bottom,...Object.values(elements)])n.classList.remove("dk-personal-dragging","dk-personal-drop","dk-personal-before","dk-personal-after");}
function commit(id,target){const next=target&&metro()&&!state.locked?api.move(state,id,target.row,target.index,live()):null;clean();if(next)persist(next);suppressUntil=performance.now()+350;}
function showTarget(target){for(const n of [top,bottom])n.classList.toggle("dk-personal-drop",target?.row===n.dataset.dkPersonalToolbar);for(const n of Object.values(elements))n.classList.remove("dk-personal-before","dk-personal-after");if(!target)return;const row=target.row==="top"?top:bottom,visible=[...row.children].filter(n=>n.dataset.dkPersonalAction&&!n.hidden);if(visible[target.index])visible[target.index].classList.add("dk-personal-before");else visible.at(-1)?.classList.add("dk-personal-after");}
for(const id of api.ids){
 const n=elements[id];
 // Use one pointer path for mouse, pen and touch; native HTML DnD competes
 // with the player window and can lose its drop when the root changes class.
 n.addEventListener("dragstart",e=>e.preventDefault());
 n.addEventListener("pointerdown",e=>{
  if(!e.isPrimary||e.button!==0||!metro())return;
  clean();touch={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,started:false};
  if(e.pointerType!=="mouse")holdTimer=setTimeout(()=>{if(!touch||touch.started)return;clean();suppressUntil=performance.now()+900;openMenu(id);},550);
 });
 n.addEventListener("contextmenu",e=>{if(!metro())return;e.preventDefault();e.stopPropagation();if(menu.open)return;clean();openMenu(id);});
}
document.addEventListener("pointermove",e=>{
 if(!touch||e.pointerId!==touch.pointer)return;
 if(e.pointerType==="mouse"&&!(e.buttons&1)){clean();return;}
 if(!touch.started&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<8)return;
 cancelHold();if(state.locked||!metro()){clean();return;}
 if(!touch.started){touch.started=true;try{elements[touch.id].setPointerCapture(e.pointerId);}catch(_){}}
 elements[touch.id].classList.add("dk-personal-dragging");e.preventDefault();e.stopPropagation();showTarget(locate(e.clientX,e.clientY));
},{capture:true,passive:false});
document.addEventListener("pointerup",e=>{if(!touch||e.pointerId!==touch.pointer)return;if(touch.started){e.preventDefault();e.stopPropagation();commit(touch.id,locate(e.clientX,e.clientY));}else clean();},true);
document.addEventListener("pointercancel",e=>{if(touch?.pointer===e.pointerId)clean();},true);
window.addEventListener("blur",clean);
window.addEventListener("resize",()=>{if(!touch?.started)clean();});
document.addEventListener("click",e=>{if(performance.now()<suppressUntil&&e.target.closest("[data-dk-personal-action]")){e.preventDefault();e.stopImmediatePropagation();}},true);
const menu=document.createElement("dialog");menu.className="dk-player-personal-menu";menu.setAttribute("aria-label","Customise Player buttons");document.body.append(menu);
let previous=null;
function openMenu(id){
 previous=elements[id];menu.replaceChildren();
 const title=document.createElement("strong");title.textContent=label(id)+" · Personalisation";menu.append(title);
 const add=(text,fn,disabled=false)=>{const b=document.createElement("button");b.type="button";b.textContent=text;b.disabled=disabled;b.onclick=()=>{fn();menu.close();};menu.append(b);};
 const row=previous.parentElement===top?"top":"bottom",other=row==="top"?"bottom":"top",parts=api.rows(state,live()),i=parts[row].indexOf(id);
 add("Move left",()=>persist(api.move(state,id,row,i-1,live())),state.locked||i<=0);
 add("Move right",()=>persist(api.move(state,id,row,i+2,live())),state.locked||i>=parts[row].length-1);
 add("Move to "+other,()=>persist(api.move(state,id,other,parts[other].length,live())),state.locked);

 const style=state.appearance[id]||{},nameField=document.createElement("input"),colourField=document.createElement("input"),enableColour=document.createElement("input");
 nameField.type="text";nameField.maxLength=36;nameField.value=style.label||"";nameField.placeholder=original[id].label;
 colourField.type="color";colourField.value=style.color||getComputedStyle(elements[id]).getPropertyValue("--dk-personal-role").trim()||"#0078c6";enableColour.type="checkbox";enableColour.checked=!!style.color;colourField.disabled=!enableColour.checked;
 enableColour.onchange=()=>{colourField.disabled=!enableColour.checked;};
 const nameLabel=document.createElement("label");nameLabel.textContent="Button label ";nameLabel.append(nameField);
 const colourLabel=document.createElement("label");colourLabel.append(enableColour,document.createTextNode(" Custom colour "),colourField);
 menu.append(nameLabel,colourLabel);
 add("Apply appearance",()=>persist(api.customise(state,id,{label:nameField.value,color:enableColour.checked?colourField.value:""})));
 add("Restore original button appearance",()=>persist(api.customise(state,id,{})));
 add(state.locked?"Unlock buttons":"Lock buttons",()=>persist({...state,locked:!state.locked}));
 add("Restore original layout",()=>persist(api.defaults()));
 add("Close",()=>{});
 if(!menu.open)menu.showModal();
}
menu.addEventListener("close",()=>previous?.focus({preventScroll:true}));
menu.addEventListener("click",e=>{if(e.target===menu)menu.close();});
document.addEventListener("keydown",e=>{const id=e.target.closest?.("[data-dk-personal-action]")?.dataset.dkPersonalAction;if(metro()&&id&&(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")){e.preventDefault();openMenu(id);}},true);
new MutationObserver(()=>{clean();apply();}).observe(guide,{attributes:true,attributeFilter:["hidden"]});
let previousMode=metro();
new MutationObserver(()=>{const next=metro();if(next===previousMode)return;previousMode=next;clean();apply();}).observe(root,{attributes:true,attributeFilter:["data-dk-appearance","class"]});
window.addEventListener("storage",e=>{if(e.key===key){try{state=api.normalize(JSON.parse(e.newValue||"null"));}catch(_){state=api.defaults();}apply();}});
window.DKPlayerPersonalisation=Object.freeze({layout:()=>api.normalize(state),reset:()=>persist(api.defaults()),setLocked:value=>persist({...state,locked:value===true})});
apply();
})();
