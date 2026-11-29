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
