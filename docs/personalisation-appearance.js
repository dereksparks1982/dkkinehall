/* Validated appearance tokens only. No executable CSS or HTML. */
(function(root,factory){"use strict";const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else api.install(root);})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
const fonts={system:"system-ui",classic:"Georgia, serif",modern:"Arial, sans-serif",mono:"monospace"};
function normalize(v){return {background:typeof v?.background==="string"&&/^#[a-f0-9]{6}$/i.test(v.background)?v.background.toLowerCase():"",font:Object.hasOwn(fonts,v?.font)?v.font:"system"};}
function install(w){
 if(!w.DKLibraryBridge?.internalPages||!w.DKProfile)return;
 const d=w.document,r=d.documentElement,key=w.DKProfile.key("dk-media-window.appearance.tokens.v1");let state=normalize(null);
 try{state=normalize(JSON.parse(w.localStorage.getItem(key)||"null"));}catch(_){}
 function apply(){if(state.background){r.style.setProperty("--dk-custom-background",state.background);r.dataset.dkCustomBackground="yes";}else{r.style.removeProperty("--dk-custom-background");delete r.dataset.dkCustomBackground;}if(state.font!=="system"){r.style.setProperty("--dk-custom-font",fonts[state.font]);r.dataset.dkCustomFont="yes";}else{r.style.removeProperty("--dk-custom-font");delete r.dataset.dkCustomFont;}}
 function save(v){state=normalize(v);try{w.localStorage.setItem(key,JSON.stringify(state));}catch(_){}apply();}
 function panel(){
  const section=d.createElement("section"),title=d.createElement("h3"),font=d.createElement("select"),edit=d.createElement("button"),reset=d.createElement("button");
  title.textContent="Personalisation · background and font";edit.type=reset.type="button";edit.className=reset.className="btn";edit.textContent="Background colour…";reset.textContent="Restore background and font";
  const label=(text,...inputs)=>{const l=d.createElement("label");l.append(d.createTextNode(text+" "),...inputs);return l;};
  for(const [value,name] of Object.entries({system:"Original",classic:"Classic serif",modern:"Modern sans-serif",mono:"Monospace"})){const o=d.createElement("option");o.value=value;o.textContent=name;font.append(o);}
  const refresh=()=>{font.value=state.font;};
  edit.onclick=()=>w.DKColourPicker.open({title:"Background",current:state.background,fallback:"#24262e",apply:colour=>{save({...state,background:colour});refresh();}});
  font.onchange=()=>save({...state,font:font.value});reset.onclick=()=>{save(null);refresh();};
  section.className="dk-control-density-settings";section.append(title,edit,label("Font",font),reset);refresh();return section;
 }
 w.addEventListener("storage",e=>{if(e.key===key){try{state=normalize(JSON.parse(e.newValue||"null"));}catch(_){state=normalize(null);}apply();}});w.DKPersonalAppearance=Object.freeze({panel});apply();
}
return Object.freeze({normalize,install});
});
