/* Settings are an ordinary docked page section, never a floating popover.
 * The transport gear remains in its original location and owns the open state. */
(() => {
  "use strict";
  const init=()=>{
    const details=document.querySelector(".playback-settings");
    const panel=details?.querySelector(".playback-settings-panel");
    const main=document.querySelector(".shell > main");
    const summary=details?.querySelector("summary");
    if(!details||!panel||!main||!summary)return;
    panel.removeAttribute("popover");
    panel.classList.add("dk-inline-settings-panel");
    main.before(panel);
    summary.setAttribute("aria-controls",panel.id);
    let revision=0;
    const sync=async()=>{
      const ticket=++revision;
      summary.setAttribute("aria-expanded",String(details.open));
      panel.hidden=!details.open;
      if(!details.open)return;
      // A full-window video cannot display a normal-flow settings section.
      // Leave fullscreen explicitly rather than putting settings over the film.
      if(document.fullscreenElement){
        try{await document.exitFullscreen();}catch(_){}
      }else if(document.documentElement.classList.contains("dk-desktop-fullscreen")){
        document.getElementById("fullscreen")?.click();
        return;
      }
      if(ticket===revision&&details.open)panel.scrollIntoView({block:"nearest",behavior:"instant"});
    };
    details.addEventListener("toggle",()=>void sync());
    document.addEventListener("fullscreenchange",()=>{if(details.open)void sync();});
    // Native fullscreen changes do not emit the browser fullscreen event.
    const fullscreenObserver=new MutationObserver(()=>{
      if(details.open&&!document.documentElement.classList.contains("dk-desktop-fullscreen")&&!document.fullscreenElement)panel.scrollIntoView({block:"nearest",behavior:"instant"});
    });
    fullscreenObserver.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
    document.addEventListener("keydown",event=>{
      if(event.key==="Escape"&&details.open){event.preventDefault();details.open=false;summary.focus();}
    },true);
    void sync();
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();
