/* Settings popover: anchor to the actual visible control, including Metro tiles.
 * Browser top layer avoids clipping by the accelerated video surface. */
(function(root){
  "use strict";
  function menuBounds(rect,viewportWidth,viewportHeight,preferBelow=false){
    const width=Math.min(380,Math.max(0,viewportWidth-24));
    const top=Math.max(12,Math.min(viewportHeight-12,rect.top));
    const bottom=Math.max(12,Math.min(viewportHeight-12,rect.bottom));
    const above=Math.max(0,top-20),below=Math.max(0,viewportHeight-bottom-20);
    const upward=preferBelow?below<160&&above>below:above>=120||above>=below;
    return {width,left:Math.max(12,Math.min(rect.right-width,viewportWidth-width-12)),maxHeight:upward?above:below,upward,edge:upward?top-8:bottom+8};
  }
  function visibleRect(element,viewportHeight){
    if(!element?.isConnected)return null;
    const rect=element.getBoundingClientRect();
    return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<viewportHeight?rect:null;
  }
  if(typeof module==="object"&&module.exports){module.exports={menuBounds,visibleRect};return;}
  const init=()=>{
    const details=document.querySelector(".player-bar-settings"),panel=details?.querySelector(".playback-settings-panel"),summary=details?.querySelector("summary");
    if(!details||!panel||!summary||typeof panel.showPopover!=="function")return;
    panel.classList.remove("dk-inline-settings-panel");panel.classList.add("dk-anchored-settings");
    panel.setAttribute("popover","manual");document.body.append(panel);
    summary.setAttribute("aria-controls",panel.id);
    let anchor=summary,requested=null,frame=0;
    const markAnchor=element=>{
      if(anchor!==summary)anchor?.setAttribute("aria-expanded","false");
      anchor=element||summary;
      if(anchor!==summary){anchor.setAttribute("aria-controls",panel.id);anchor.setAttribute("aria-expanded",String(details.open));}
    };
    const chooseAnchor=()=>[requested,summary,document.getElementById("dkMetroMore")].find(el=>visibleRect(el,innerHeight))||null;
    const reposition=()=>{
      if(!details.open||!panel.matches(":popover-open"))return;
      const target=chooseAnchor();
      if(target){markAnchor(target);const rect=visibleRect(target,innerHeight),b=menuBounds(rect,innerWidth,innerHeight,Boolean(target.closest(".topbar")));
        panel.style.width=b.width+"px";panel.style.maxHeight=b.maxHeight+"px";panel.style.left=b.left+"px";
        panel.style.top=Math.max(12,Math.min(innerHeight-panel.getBoundingClientRect().height-12,b.upward?b.edge-panel.getBoundingClientRect().height:b.edge))+"px";
      }else{
        // Controls may move during resizing/fullscreen. Never dismiss an open
        // settings panel solely because the original anchor is off-screen.
        const width=Math.min(380,Math.max(0,innerWidth-24));panel.style.width=width+"px";panel.style.maxHeight=Math.max(0,innerHeight-24)+"px";panel.style.left=Math.max(12,innerWidth-width-12)+"px";panel.style.top="12px";
      }
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(reposition);};
    const close=()=>{if(panel.matches(":popover-open"))panel.hidePopover();markAnchor(summary);requested=null;};
    panel.addEventListener("dk-settings-anchor",event=>{requested=event.detail instanceof Element?event.detail:null;markAnchor(requested||summary);schedule();});
    summary.addEventListener("click",()=>{requested=null;markAnchor(summary);schedule();});
    details.addEventListener("toggle",()=>{
      summary.setAttribute("aria-expanded",String(details.open));
      if(!details.open){close();return;}
      markAnchor(chooseAnchor()||requested||summary);
      try{if(!panel.matches(":popover-open"))panel.showPopover();reposition();}catch(_){details.open=false;}
    });
    document.addEventListener("pointerdown",event=>{
      if(!details.open||details.contains(event.target)||panel.contains(event.target)||anchor?.contains(event.target))return;
      // Switching between Picture and Audio is one continuous interaction,
      // not a close/reopen race between native details and popover events.
      if(event.target.closest?.(':is(.dk-metro-player-actions,.header-tools) button:is([data-action="picture"],[data-action="audio"])'))return;
      details.open=false;
    });
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&details.open){event.preventDefault();event.stopImmediatePropagation();const previous=anchor;details.open=false;if(visibleRect(previous,innerHeight))previous.focus();}},true);
    panel.addEventListener("dk-settings-layout",schedule);
    document.addEventListener("fullscreenchange",schedule);
    window.addEventListener("resize",schedule);window.addEventListener("scroll",schedule,{passive:true,capture:true});
    if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(schedule);observer.observe(panel);observer.observe(summary);}
    panel.addEventListener("toggle",()=>{if(!panel.matches(":popover-open")&&details.open)details.open=false;});
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})(globalThis);
