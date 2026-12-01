/* DK Kinehall: optional VLC-style external audio slave for the original video.
 * Uses a user-selected Blob URL, a separate HTML audio element, and existing
 * player seek/volume controls. Does not replace the native media decoder. */
(function(root,factory){
 "use strict";
 const api=factory(root);
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.DKExternalAudio=api;
})(typeof window!=="undefined"?window:null,function(root){
 "use strict";
 function clampDelay(value){
  const n=Number(value);
  return Number.isFinite(n)?Math.max(-5000,Math.min(5000,n)):0;
 }
 function targetTime(videoTime,delayMs){
  const seconds=Number(videoTime);
  if(!Number.isFinite(seconds)||seconds<0)return 0;
  return Math.max(0,seconds-clampDelay(delayMs)/1000);
 }
 function create(options){
  const media=options?.media;
  if(!media||typeof media.addEventListener!=="function")throw new TypeError("Video element required");
  const createAudio=options.createAudio||(()=>new root.Audio());
  const createURL=options.createURL||((file)=>root.URL.createObjectURL(file));
  const revokeURL=options.revokeURL||((url)=>root.URL.revokeObjectURL(url));
  const createContext=options.createContext||(()=>{
   const AudioContext=root?.AudioContext||root?.webkitAudioContext;
   return AudioContext?new AudioContext():null;
  });
  let audio=null,url="",name="",active=false,timer=null,graph=null,token=0,level=1;
  const callback=(event,...args)=>{try{options[event]?.(...args);}catch(_){/* UI never blocks playback */}};
  function setLevel(value){
   const n=Number(value);
   level=Number.isFinite(n)?Math.min(2,Math.max(0,n)):0;
   if(!audio)return;
   if(graph){audio.volume=1;graph.gain.gain.value=level;}
   else audio.volume=Math.min(1,level);
  }
  function sync(force=false){
   const selected=audio;
   if(!active||!selected||selected.readyState<1)return;
   const delay=clampDelay(options.getDelayMs?.()||0);
   const timeline=Number(media.currentTime)||0;
   const target=targetTime(timeline,delay);
   const max=Number(selected.duration);
   const outOfRange=Number.isFinite(max)&&max>0&&target>=max;
   const shouldPlay=!media.paused&&!media.seeking&&!media.ended&&!outOfRange&&timeline>=Math.max(0,delay/1000);
   if(outOfRange||!shouldPlay){selected.pause();if(timeline<delay/1000){try{selected.currentTime=0;}catch(_){}}return;}
   const rate=Number(media.playbackRate);
   if(Number.isFinite(rate)&&rate>0&&rate<=4&&Math.abs(selected.playbackRate-rate)>.001)
    selected.playbackRate=rate;
   if(force||Math.abs(Number(selected.currentTime)-target)>.16){
    try{selected.currentTime=target;}catch(_){}
   }
   if(selected.paused){
    if(graph?.context?.state==="suspended")void graph.context.resume().catch(()=>{});
    void Promise.resolve(selected.play()).catch(()=>{});
   }
  }
  function detach(){
   ++token;
   const wasActive=active;
   active=false;
   if(timer!==null){clearInterval(timer);timer=null;}
   const old=audio,source=url,oldGraph=graph;
   audio=null;url="";name="";graph=null;
   if(old){
    try{old.pause();old.removeAttribute("src");old.load();}catch(_){}
   }
   if(source)try{revokeURL(source);}catch(_){}
   if(oldGraph){callback("onCloseContext",oldGraph.context);void oldGraph.context.close().catch(()=>{});}
   if(wasActive)callback("onState",false,"");
  }
  function attach(file){
   detach();
   if(!file||typeof file.name!=="string"||!file.name.trim())return false;
   const stamp=token,external=createAudio();
   if(!external||typeof external.addEventListener!=="function")return false;
   let source;
   try{source=createURL(file);}catch(_){callback("onError","Cannot open external audio file.");return false;}
   audio=external;url=source;name=file.name.slice(0,220);
   external.preload="auto";external.src=source;
   external.addEventListener("loadedmetadata",()=>{
    if(stamp!==token||audio!==external)return;
    try{
     const context=createContext();
     if(context){
      const input=context.createMediaElementSource(external),gain=context.createGain();
      input.connect(gain);gain.connect(context.destination);
      graph={context,input,gain};
      callback("onContext",context);
     }
    }catch(_){graph=null;}
    active=true;setLevel(level);callback("onState",true,name);
    timer=setInterval(()=>sync(),250);sync(true);
   },{once:true});
   external.addEventListener("error",()=>{
    if(stamp!==token||audio!==external)return;
    detach();callback("onError","External audio could not be decoded. Original soundtrack restored.");
   });
   try{external.load();}catch(_){detach();callback("onError","Cannot load external audio.");return false;}
   callback("onLoading",name);
   return true;
  }
  const listeners=["playing","pause","seeking","seeked","ratechange","loadedmetadata","timeupdate","waiting","ended"];
  for(const event of listeners)media.addEventListener(event,()=>sync(event==="seeked"||event==="loadedmetadata"));
  return Object.freeze({attach,detach,sync,setLevel,active:()=>active,name:()=>name});
 }
 return Object.freeze({create,clampDelay,targetTime});
});
