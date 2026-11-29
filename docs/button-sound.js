(() => {
  "use strict";
  if(!window.DKStandalone&&!window.DKLibraryBridge?.internalPages)return;
  const key="dk-kinehall.button-sound.v1";
  let enabled=true,last=-Infinity;
  const sound=new Audio(new URL("./assets/sound/button-click.wav",document.baseURI).href);
  sound.preload="auto";sound.volume=.32;
  const read=()=>{try{enabled=localStorage.getItem(key)!=="off";}catch(_){}return enabled;};
  const set=value=>{enabled=!!value;try{localStorage.setItem(key,enabled?"on":"off");}catch(_){}};
  read();
  window.DKButtonSound=Object.freeze({enabled:read,set});
  window.addEventListener("storage",event=>{if(event.key===key){read();const input=document.getElementById("buttonSoundEnabled");if(input)input.checked=enabled;}});
  document.addEventListener("change",event=>{if(event.target?.id==="buttonSoundEnabled")set(event.target.checked);},true);
  const play=()=>{
    if(!read()||performance.now()-last<50)return;
    last=performance.now();
    try{sound.currentTime=0;void sound.play().catch(()=>{});}catch(_){}
  };
  let keyboardAt=-Infinity;
  document.addEventListener("keydown",event=>{
    if(!event.isTrusted||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||event.repeat)return;
    const node=event.target instanceof Element?event.target:null;
    if(node?.closest('textarea,select,[contenteditable]:not([contenteditable="false"]),input:not([type="button"]):not([type="range"]):not([type="checkbox"]):not([type="radio"])'))return;
    if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," ","Enter","Escape"].includes(event.key))return;
    if(event.key==="Enter"&&!node?.closest('button,[role="button"],[role="menuitem"],summary,input[type="button"]'))return;
    keyboardAt=performance.now();play();
  },true);
  document.addEventListener("click",event=>{
    if(!event.isTrusted||!read())return;
    const target=event.target instanceof Element?event.target:null;
    const node=target?.closest('button,[role="button"],[role="menuitem"],summary,input[type="button"]');
    if(node){
      if(node.disabled||node.getAttribute("aria-disabled")==="true")return;
    }else{
      // A trusted click is shared by mouse and touch: do not additionally
      // listen to touchend/pointerup, which would duplicate tap feedback.
      if(event.button!==0||!target?.closest("#screen")||
         target.closest('#screenControls,dialog,input,select,textarea,label,a,[contenteditable],.player-context-menu,.media-info,.dk-live-player-tools'))return;
      if(!target.matches("#screen,#media,canvas")&&!target.closest(".empty-screen,.audio-art"))return;
    }
    if(event.detail===0&&performance.now()-keyboardAt<1500)return;
    play();
  },true);
})();

/* Shared floating-dialog movement for both standalone pages. Dropdowns stay anchored. */
(()=>{
 "use strict";
 if(!window.DKStandalone&&!window.DKLibraryBridge?.internalPages)return;
 const key="dk-kinehall.dialog-positions.v1:"+location.pathname;
 let saved={};try{saved=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch(_){}
 const states=new WeakMap();let drag=null;
 const identity=d=>d.id||d.getAttribute("aria-label")||d.querySelector(":scope > h2,:scope > h3,:scope > strong")?.textContent?.trim()||Array.from(d.classList).filter(x=>x!=="dk-dialog-drag-handle").join(".");
 const zoom=d=>Number(d.currentCSSZoom)||Number(getComputedStyle(d).zoom)||1;
 function clamp(d,x,y){
   const r=d.getBoundingClientRect(),z=zoom(d);
   const left=r.left-x*z,top=r.top-y*z;
   // Keep the entire dialog in view where its dimensions permit.
   const nx=Math.min(Math.max(x,(8-left)/z),(Math.max(8,innerWidth-r.width-8)-left)/z);
   const ny=Math.min(Math.max(y,(8-top)/z),(Math.max(8,innerHeight-r.height-8)-top)/z);
   return [nx,ny];
 }
 function put(d,x,y,limit=true){
   const st=states.get(d);if(!st)return;
   st.x=x;st.y=y;d.style.translate=x+"px "+y+"px";
   if(limit){const v=clamp(d,x,y);st.x=v[0];st.y=v[1];d.style.translate=st.x+"px "+st.y+"px";}
 }
 function persist(d){const st=states.get(d),id=identity(d);if(!st||!id)return;saved[id]=[st.x,st.y];try{localStorage.setItem(key,JSON.stringify(saved));}catch(_){}}
 function attach(d){
   if(states.has(d))return;
   const handle=d.querySelector(":scope > .dk-studio-header,:scope > .dk-library-settings-heading,:scope > header,:scope > h2,:scope > h3,:scope > strong,:scope > .dialog-header,:scope > .dialog-heading");
   // Dialogs without a heading get a small accessible drag grip.
   let grip=handle;
   if(!grip){grip=document.createElement("div");grip.className="dk-dialog-drag-grip";grip.setAttribute("aria-hidden","true");grip.textContent="⋯";d.prepend(grip);}
   grip.classList.add("dk-dialog-drag-handle");states.set(d,{x:0,y:0,grip});
   const value=saved[identity(d)];
   if(Array.isArray(value)&&value.every(Number.isFinite))put(d,value[0],value[1]);
   grip.addEventListener("pointerdown",e=>{
     if(e.button!==0||!e.isPrimary||e.target.closest("button,input,select,textarea,a,summary,[contenteditable]"))return;
     const st=states.get(d);drag={d,grip,id:e.pointerId,x:e.clientX,y:e.clientY,ox:st.x,oy:st.y,z:zoom(d)};
     grip.setPointerCapture(e.pointerId);e.preventDefault();
   });
   grip.addEventListener("pointermove",e=>{if(drag?.id!==e.pointerId||drag.d!==d)return;put(d,drag.ox+(e.clientX-drag.x)/drag.z,drag.oy+(e.clientY-drag.y)/drag.z);});
   const end=e=>{if(drag?.id===e.pointerId&&drag.d===d){persist(d);drag=null;}};
   for(const ev of ["pointerup","pointercancel","lostpointercapture"])grip.addEventListener(ev,end);
   grip.addEventListener("dblclick",e=>{if(e.target.closest("button,input,select,textarea,a,summary"))return;e.stopPropagation();put(d,0,0,true);persist(d);});
 }
 function scan(){for(const d of document.querySelectorAll("dialog[open]")){attach(d);const st=states.get(d);if(st&&drag?.d!==d)put(d,st.x,st.y);}}
 new MutationObserver(records=>{if(records.some(r=>r.attributeName==="open"&&r.target.matches("dialog")||r.type==="childList"&&Array.from(r.addedNodes).some(n=>n instanceof Element&&(n.matches("dialog[open]")||n.querySelector("dialog[open]")))))scan();}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
 window.addEventListener("resize",scan);scan();
})();

/* Shared Kodi/Plex manager for both internal pages. */
(()=>{
 if(!window.DKLibraryBridge?.internalPages)return;
  window.DKOpenForeignAddons=(playMedia)=>{
    if(document.getElementById("dkForeignAddons"))return;
    const bridge=window.DKLibraryBridge,t=(en,ru)=>document.getElementById("languageSelect")?.value==="ru"?ru:en,dialog=document.createElement("dialog");
    dialog.id="dkForeignAddons";dialog.className="dialog dk-foreign-addons-dialog";
    const title=document.createElement("h2");title.textContent=t("DK Add-ons Manager","Менеджер дополнений ДК");
    const help=document.createElement("p");help.textContent=t("Import Kodi ZIP add-ons or legacy Plex bundles. Compatible Kodi and legacy Plex Python video plug-ins can be opened. Use trusted packages.","Импорт дополнений Коди и устаревших пакетов Плекс. Совместимые видеодополнения Коди и Плекс можно открыть. Используйте только доверенные пакеты.");
    const info=document.createElement("p");info.setAttribute("role","status");
    const list=document.createElement("div");list.style.cssText="display:grid;gap:8px;max-height:52vh;overflow:auto";
    const buttons=document.createElement("div");buttons.className="inline-buttons";
    const button=(parent,label,action)=>{const b=document.createElement("button");b.type="button";b.className="btn";b.textContent=label;b.onclick=action;parent.append(b);return b;};
    let busy=false;
    const run=async(action,data={})=>{
      if(busy)return;busy=true;for(const b of dialog.querySelectorAll("button"))b.disabled=true;
      info.textContent=t("Working…","Выполняется…");
      try{
        const report=await bridge.luaExtension(action,data);
        if(!dialog.isConnected||!dialog.open)return;
        list.replaceChildren();
        for(const pkg of report.packages||[]){
          const row=document.createElement("section");row.style.cssText="border:1px solid #647fa9;border-radius:8px;padding:9px";
          const heading=document.createElement("strong");heading.textContent=pkg.name+" · "+(pkg.kind==="kodi"?t("Kodi","Коди"):t("Legacy Plex","Устаревший Плекс"));
          const details=document.createElement("p");details.textContent=[pkg.id,pkg.version,pkg.author].filter(Boolean).join(" · ");
          row.append(heading,details);
          if(pkg.dependencies?.length){const deps=document.createElement("p");deps.textContent=t("Declared dependencies: ","Заявленные зависимости: ")+pkg.dependencies.map(d=>d.id+(d.version?" ≥ "+d.version:"")+(d.optional?t(" (optional)"," (необязательно)"):"")).join(", ");row.append(deps);}
          if(pkg.entrypoints?.length){const entry=document.createElement("p");entry.textContent=t("Entry points: ","Точки входа: ")+pkg.entrypoints.map(x=>x.point+(x.library?" · "+x.library:"")).join(", ");row.append(entry);}
          if(pkg.kind==="plex"||(pkg.kind==="kodi"&&pkg.entrypoints?.some(e=>e.point==="xbmc.python.pluginsource")))button(row,t("Open","Открыть"),()=>void browse(pkg));
          button(row,t("Remove","Удалить"),()=>void run("addons-remove",{key:pkg.key}));
          list.append(row);
        }
        info.textContent=t("Installed packages: ","Установленные пакеты: ")+(report.packages||[]).length;
      }catch(error){info.textContent=t("Package operation failed: ","Ошибка операции с пакетом: ")+(window.DKLocale?.get()==="ru"?"":String(error.message||error));}
      finally{busy=false;for(const b of dialog.querySelectorAll("button"))b.disabled=false;}
    };

    const playAddonUrl=async(value,name)=>{
      const url=new URL(value);
      if(!["http:","https:"].includes(url.protocol))throw Error(t("Unsupported media address","Неподдерживаемый адрес медиа"));
      await playMedia(url.href,name);
      if(dialog.open)dialog.close();
    };
    const browse=async(pkg,url="",history=[])=>{
      if(busy)return;busy=true;for(const b of dialog.querySelectorAll("button"))b.disabled=true;
      info.textContent=t("Opening add-on…","Открытие дополнения…");
      try{
        const report=await bridge.luaExtension(pkg.kind==="plex"?"addons-plex":"addons-kodi",{key:pkg.key,url});
        if(!dialog.isConnected||!dialog.open)return;
        if(report.resolved){await playAddonUrl(report.resolved,pkg.name);return;}
        if(!report.success)throw Error(t("Add-on did not return a successful directory","Дополнение не вернуло каталог"));
        list.replaceChildren();
        button(list,t("Back","Назад"),()=>history.length?void browse(pkg,history[history.length-1],history.slice(0,-1)):void run("addons-list"));
        for(const item of report.items||[]){
          button(list,(item.folder?"▸ ":"▶ ")+item.label,()=>{
            if(item.url.startsWith("plugin://")||item.url.startsWith("plex-route:")||item.url.startsWith("plex-path:"))void browse(pkg,item.url,[...history,url]);
            else if(!item.folder)void playAddonUrl(item.url,item.label).catch(e=>{info.textContent=String(e.message||e);});
          });
        }
        info.textContent=pkg.name+" · "+(report.items||[]).length;
      }catch(error){info.textContent=t("Unable to open add-on: ","Не удалось открыть дополнение: ")+(window.DKLocale?.get()==="ru"?"":String(error.message||error));}
      finally{busy=false;for(const b of dialog.querySelectorAll("button"))b.disabled=false;}
    };
    button(buttons,t("Import ZIP","Импорт архива"),()=>void run("addons-import",{folder:false}));
    button(buttons,t("Import folder / bundle","Импорт папки или пакета"),()=>void run("addons-import",{folder:true}));
    button(buttons,t("Close","Закрыть"),()=>{dialog.close();dialog.remove();});
    dialog.append(title,help,buttons,info,list);document.body.append(dialog);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();void run("addons-list");
  };


})();

/* Light dismiss: a complete outside tap/click, not the end of a drag. */
(()=>{
 if(!window.DKLibraryBridge?.internalPages)return;
 let outside=null;
 const topDialog=()=>{const all=[...document.querySelectorAll("dialog[open]")];return all.filter(d=>d.matches(":modal")).pop()||all.pop();};
 const isOutside=(d,e)=>{const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
 const dismiss=d=>{
   if(typeof d.requestClose==="function")d.requestClose();
   else if(d.dispatchEvent(new Event("cancel",{cancelable:true})))d.close();
 };
 document.addEventListener("pointerdown",e=>{
   outside=null;const d=topDialog();if(d&&e.isPrimary&&e.button===0&&isOutside(d,e))outside={d,id:e.pointerId,x:e.clientX,y:e.clientY};
 },true);
 document.addEventListener("pointercancel",()=>{outside=null;},true);
 document.addEventListener("pointerup",e=>{
   const start=outside;outside=null;
   if(!start||start.id!==e.pointerId||start.d!==topDialog()||Math.hypot(e.clientX-start.x,e.clientY-start.y)>10||!isOutside(start.d,e))return;
   const d=start.d;
   // Suppress the click that would otherwise activate a control behind a non-modal dialog.
   const consume=event=>{event.preventDefault();event.stopImmediatePropagation();};
   document.addEventListener("click",consume,{capture:true,once:true});setTimeout(()=>document.removeEventListener("click",consume,true),350);
   setTimeout(()=>{if(d.open)dismiss(d);},0);
 },true);
})();
