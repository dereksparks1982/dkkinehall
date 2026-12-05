/* Shared, transactional colour selection for DK personalisation surfaces. */
(function(root,factory){"use strict";const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKColourPicker=api;})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
const valid=v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v)?v.toLowerCase():"";
const presets=["#a855f7","#0078c6","#008577","#398500","#b91d1d","#eac25b","#565656"];
function draft(current,fallback){const base=valid(fallback)||"#565656",saved=valid(current);return {base,saved,enabled:!!saved,colour:saved||base};}
function value(s){return s.enabled?valid(s.colour)||s.base:"";}
function create(options){
 const d=document,s=draft(options.current,options.fallback),panel=d.createElement("section");panel.className="dk-shared-colour-picker";
 const make=(tag,cls,text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const label=make("label","dk-shared-colour-label"),toggle=make("input"),input=make("input");toggle.type="checkbox";input.type="color";input.setAttribute("aria-label","Choose custom colour");toggle.setAttribute("aria-label","Custom colour");
 label.append(toggle,d.createTextNode("Custom colour"),input);
 const preview=make("div","dk-shared-colour-preview","Live colour preview"),swatches=make("div","dk-shared-colour-swatches"),actions=make("div","dk-shared-colour-actions");
 const button=(text,fn)=>{const b=make("button","",text);b.type="button";b.addEventListener("click",fn);return b;};
 function paint(){toggle.checked=s.enabled;input.disabled=!s.enabled;input.value=s.colour;const c=s.enabled?s.colour:s.base;preview.style.backgroundColor=c;const channels=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);preview.style.color=options.fixedWhiteInk===true?"#ffffff":.2126*channels[0]+.7152*channels[1]+.0722*channels[2]>.179?"#181818":"#ffffff";for(const b of swatches.children)b.setAttribute("aria-pressed",String(s.enabled&&b.dataset.colour===s.colour));}
 toggle.addEventListener("change",()=>{s.enabled=toggle.checked;paint();});
 input.addEventListener("input",()=>{s.colour=valid(input.value)||s.base;paint();});
 input.addEventListener("change",()=>{s.colour=valid(input.value)||s.base;paint();});
 for(const c of presets){const b=button("",()=>{s.colour=c;s.enabled=true;paint();});b.dataset.colour=c;b.classList.add("dk-colour-preset");b.style.setProperty("--dk-preset-colour",c);b.style.setProperty("background-color",c,"important");b.title=c;b.setAttribute("aria-label","Colour "+c);swatches.append(b);}
 actions.append(button("Apply appearance",()=>options.apply(value(s))),button("Cancel changes",()=>options.cancel?.()),button("Restore original appearance",()=>options.restore?options.restore():options.apply("")));
 panel.append(label,preview,swatches,actions);paint();return panel;
}
function open(options){
 const d=document,dialog=d.createElement("dialog"),focus=d.activeElement;dialog.className="dk-player-personal-menu dk-shared-colour-dialog";dialog.setAttribute("aria-label",options.title||"Personalisation");
 const heading=d.createElement("strong");heading.textContent=(options.title||"Colour")+" · Personalisation";
 const close=()=>dialog.close();dialog.append(heading,create({...options,apply:v=>{close();options.apply(v);},cancel:close,restore:()=>{close();if(options.restore)options.restore();else options.apply("");}}));d.body.append(dialog);
 dialog.addEventListener("close",()=>{dialog.remove();if(focus?.isConnected)focus.focus({preventScroll:true});},{once:true});dialog.addEventListener("click",e=>{if(e.target===dialog)close();});dialog.showModal();
}
return Object.freeze({valid,draft,value,create,open});
});
