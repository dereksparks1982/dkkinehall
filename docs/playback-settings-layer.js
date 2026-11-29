/* Button-anchored settings menu. The browser top layer avoids clipping
 * by the accelerated video surface; geometry always follows its trigger. */
(() => {
  "use strict";
  function menuBounds(rect,viewportWidth,viewportHeight){
    const width=Math.min(360,Math.max(0,viewportWidth-24));
    const above=Math.max(0,Math.min(viewportHeight-12,rect.top)-20);
    const below=Math.max(0,viewportHeight-Math.max(12,rect.bottom)-20);
    const upward=above>=120||above>=below;
    return {width,left:Math.max(12,Math.min(rect.right-width,viewportWidth-width-12)),maxHeight:upward?above:below,upward,edge:upward?rect.top-8:rect.bottom+8};
  }
  const init=()=>{
    const details=document.querySelector(".player-bar-settings"),panel=details?.querySelector(".playback-settings-panel"),summary=details?.querySelector("summary");
    if(!details||!panel||!summary||typeof panel.showPopover!=="function")return;
    panel.classList.remove("dk-inline-settings-panel");panel.classList.add("dk-anchored-settings");
    panel.setAttribute("popover","manual");document.body.append(panel);
    summary.setAttribute("aria-controls",panel.id);
    let anchor=summary,headerAnchor=null,frame=0;
    panel.addEventListener("dk-settings-anchor",event=>{headerAnchor=event.detail instanceof Element?event.detail:null;anchor=headerAnchor||summary;});
    const reposition=()=>{
      if(!details.open||!panel.matches(":popover-open"))return;
      const rect=anchor.getBoundingClientRect();
      if(rect.bottom<=0||rect.top>=innerHeight||rect.width<=0){details.open=false;return;}
      const b=menuBounds(rect,innerWidth,innerHeight);
      const isHeader=anchor!==summary;
      const maxHeight=isHeader?Math.max(0,innerHeight-rect.bottom-20):b.maxHeight;
      panel.style.width=b.width+"px";panel.style.maxHeight=maxHeight+"px";
      panel.style.left=b.left+"px";panel.style.top=(isHeader?rect.bottom+8:b.upward?b.edge-panel.getBoundingClientRect().height:b.edge)+"px";
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(reposition);};
    const close=()=>{if(panel.matches(":popover-open"))panel.hidePopover();headerAnchor=null;anchor=summary;};
    summary.addEventListener("click",()=>{headerAnchor=null;anchor=summary;});
    details.addEventListener("toggle",()=>{
      summary.setAttribute("aria-expanded",String(details.open));
      if(!details.open){close();return;}
      anchor=headerAnchor||summary;
      try{if(!panel.matches(":popover-open"))panel.showPopover();reposition();}catch(_){details.open=false;}
    });
    document.addEventListener("pointerdown",event=>{if(details.open&&!details.contains(event.target)&&!panel.contains(event.target)&&!anchor.contains(event.target))details.open=false;});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&details.open){event.preventDefault();event.stopImmediatePropagation();const previous=anchor;details.open=false;previous.focus();}},true);
    panel.addEventListener("dk-settings-layout",schedule);
    document.addEventListener("fullscreenchange",schedule);
    window.addEventListener("resize",schedule);window.addEventListener("scroll",schedule,{passive:true,capture:true});
    if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(schedule);observer.observe(panel);observer.observe(summary);}
    panel.addEventListener("toggle",()=>{if(!panel.matches(":popover-open")&&details.open)details.open=false;});
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
