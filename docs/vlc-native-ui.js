/* Native VLC control panel for the existing Kinehall window. */
(() => {
"use strict";
function attach({bridge,current,resolveFile,pauseOriginal,position,notice,onProgress=()=>{},onReturn=()=>{},onQueue=()=>false}){
 if(!bridge?.vlcNative)return null;
 const send=(action,value=null)=>bridge.vlcNative(action,value);
 const dialog=document.createElement("dialog");dialog.id="dkNativeVlcDialog";dialog.setAttribute("aria-label","Native VLC playback");
 const header=document.createElement("header"),title=document.createElement("strong"),close=document.createElement("button");
 title.textContent="DK Kinehall · Native playback";close.type="button";close.className="btn";close.textContent="×";close.setAttribute("aria-label","Close native playback");header.append(title,close);
 const video=document.createElement("div");video.className="dk-native-vlc-video";video.setAttribute("aria-label","Native video surface");
 const body=document.createElement("div");body.className="dk-native-vlc-controls";
 const message=document.createElement("p");message.className="helper";message.setAttribute("role","status");message.textContent="Starting native playback…";
 dialog.append(header,video,body,message);document.body.append(dialog);
 let epoch=0,started=false,opening=false,polling=false,timer=0,rectangle="",selected=null,sourceReady=false,firstSeek=null,lastNative=null,launching=false,muted=false,completionReported=false,sessionOpen=false;
 const group=(label)=>{const row=document.createElement("div");row.className="dk-native-vlc-row";row.setAttribute("aria-label",label);body.append(row);return row;};
 const controls=[];
 const button=(row,label,fn,requiresMedia=true)=>{
   const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=label;b.addEventListener("click",()=>void fn());row.append(b);
   controls.push({el:b,requiresMedia});return b;
 };
 const report=e=>{if(dialog.open)message.textContent=String(e?.message||e).replace(/^.*?Error invoking remote method[^:]*:\s*(?:Error:\s*)?/i,"").slice(0,400);};
 const run=async(action,value=null)=>{if(!dialog.open||!started)return;try{return await send(action,value);}catch(e){report(e);}};
 function select(row,label,options,fn){
   const wrap=document.createElement("label"),el=document.createElement("select");wrap.textContent=label+" ";el.setAttribute("aria-label",label);
   for(const [id,name] of options){const o=document.createElement("option");o.value=String(id);o.textContent=name;el.append(o);}
   el.addEventListener("change",()=>void fn(el.value));wrap.append(el);row.append(wrap);controls.push({el,requiresMedia:true});return el;
 }
 function number(row,label,min,max,step,initial,fn){
   const wrap=document.createElement("label"),el=document.createElement("input");el.type="number";el.min=min;el.max=max;el.step=step;el.value=initial;el.setAttribute("aria-label",label);wrap.textContent=label+" ";wrap.append(el);row.append(wrap);controls.push({el,requiresMedia:true});
   el.addEventListener("change",()=>{if(el.checkValidity()&&el.value!=="")void fn(Number(el.value));});return el;
 }
 const sourceRow=group("Media source");
 const markReady=()=>{sourceReady=true;for(const {el,requiresMedia} of controls)if(requiresMedia)el.disabled=false;};
 const pick=async kind=>{
   if(!started||opening)return;opening=true;const e=epoch;
   try{await send("rect",null);rectangle="";if(await send("choose",kind)&&e===epoch&&dialog.open){firstSeek=null;selected=null;lastNative=null;completionReported=false;markReady();message.textContent="Opening "+kind+" with native VLC…";}}
   catch(err){report(err);}finally{opening=false;updateRect();}
 };
 button(sourceRow,"Open file…",()=>pick("file"),false);
 button(sourceRow,"Open DVD…",()=>pick("dvd"),false);
 button(sourceRow,"Open Blu-ray…",()=>pick("bluray"),false);
 button(sourceRow,"Open audio CD…",()=>pick("cdda"),false);
 const playRow=group("Playback");
 const playButton=button(playRow,"Play",()=>run("play"));
 button(playRow,"Pause",()=>run("pause"));button(playRow,"Previous chapter",()=>run("previous-chapter"));button(playRow,"Next chapter",()=>run("next-chapter"));button(playRow,"Stop",()=>run("stop"));button(playRow,"Next frame",()=>run("frame"));
 button(playRow,"Previous queue item",()=>queueStep(-1));button(playRow,"Next queue item",()=>queueStep(1));
 const timeRow=group("Timeline");const time=document.createElement("input");time.type="range";time.min="0";time.max="0";time.step=".1";time.value="0";time.setAttribute("aria-label","Seek native playback");controls.push({el:time,requiresMedia:true});
 const clock=document.createElement("output");clock.textContent="0:00 / 0:00";timeRow.append(time,clock);
 let scrubbing=false;time.addEventListener("pointerdown",()=>{scrubbing=true;});time.addEventListener("pointerup",()=>{scrubbing=false;});time.addEventListener("pointercancel",()=>{scrubbing=false;});time.addEventListener("change",()=>{scrubbing=false;void run("seek",Number(time.value));});
 const audioRow=group("Audio and synchronization");
 const muteButton=button(audioRow,"Mute",async()=>{const next=!muted;if(await run("mute",next)){muted=next;muteButton.textContent=muted?"Unmute":"Mute";}});
 const eq=select(audioRow,"Equalizer",[["off","Off"]],v=>run("equalizer",v));
 button(audioRow,"Load EQ presets",async()=>{const rows=await run("equalizer-presets");if(Array.isArray(rows))fill(eq,[{id:"off",name:"Off"},...rows],eq.value);});
 const volume=number(audioRow,"Volume %",0,200,5,100,v=>run("volume",v));
 const rate=select(audioRow,"Speed",[[.25,"0.25×"],[.5,"0.5×"],[.75,"0.75×"],[1,"1×"],[1.25,"1.25×"],[1.5,"1.5×"],[2,"2×"],[3,"3×"],[4,"4×"]],v=>run("rate",Number(v)));rate.value="1";
 const audioDelay=number(audioRow,"Audio delay ms",-30000,30000,50,0,v=>run("audio-delay",v));
 const subtitleDelay=number(audioRow,"Subtitle delay ms",-30000,30000,50,0,v=>run("subtitle-delay",v));
 const outputRow=group("Native audio output and casting");
 const device=select(outputRow,"Audio output",[],v=>run("audio-device",v));
 button(outputRow,"Refresh audio outputs",async()=>{const rows=await run("audio-devices");if(Array.isArray(rows))fill(device,rows,device.value);});
 const renderer=select(outputRow,"Playback renderer",[["","This computer"]],async v=>{
   const result=await run("renderer-select",v);
   if(result?.playing)firstSeek=result.time;
 });
 let scanningRenderers=false;
 button(outputRow,"Find casting devices",async()=>{
   if(!started)return;
   const ok=await run("discover-renderers");if(ok){scanningRenderers=true;message.textContent="Searching the local network for native playback renderers…";}
 },false);
 const trackRow=group("Tracks");
 const audio=select(trackRow,"Audio track",[],v=>run("audio-track",Number(v)));
 const sub=select(trackRow,"Subtitle track",[],v=>run("subtitle-track",Number(v)));
 const vid=select(trackRow,"Video track",[],v=>run("video-track",Number(v)));
 button(trackRow,"Load subtitles…",async()=>{if(opening)return;opening=true;try{await send("rect",null);rectangle="";await send("subtitle-file");}catch(e){report(e);}finally{opening=false;updateRect();}});
 button(trackRow,"Load external audio…",async()=>{if(opening)return;opening=true;try{await send("rect",null);rectangle="";await send("audio-file");}catch(e){report(e);}finally{opening=false;updateRect();}});
 const metaRow=group("Media information"),meta=document.createElement("span");meta.className="helper";metaRow.append(meta);button(metaRow,"Read media metadata",async()=>{const data=await run("metadata");if(data)meta.textContent=Object.entries(data).filter(([,v])=>v).map(([k,v])=>k+": "+v).join(" · ")||"No embedded metadata available";});
 const discRow=group("Disc navigation");
 const titles=select(discRow,"Title",[],v=>run("title",Number(v)));
 const chapters=select(discRow,"Chapter",[],v=>run("chapter",Number(v)));
 for(const [label,index] of [["Menu",5],["↑",1],["↓",2],["←",3],["→",4],["Select",0]])button(discRow,label,()=>run("navigate",index));
 const pictureRow=group("Video and captions");
 select(pictureRow,"Aspect",[["","Original"],["4:3","4:3"],["16:9","16:9"],["21:9","21:9"],["1:1","1:1"]],v=>run("aspect",v));
 select(pictureRow,"Crop",[["","None"],["4:3","4:3"],["16:9","16:9"],["21:9","21:9"]],v=>run("crop",v));
 select(pictureRow,"Deinterlace",[["","Automatic"],["discard","Discard"],["bob","Bob"],["yadif","Yadif"],["yadif2x","Yadif 2×"]],v=>run("deinterlace",v));
 const teletext=number(pictureRow,"Teletext page (0 off)",0,899,1,0,v=>run("teletext",v));
 const spatial=group("360-degree video");let yaw=0,pitch=0,fov=80;
 const view=()=>run("viewpoint",[yaw,pitch,fov]);
 for(const [label,action] of [["Look left",()=>yaw=Math.max(-180,yaw-15)],["Look right",()=>yaw=Math.min(180,yaw+15)],["Look up",()=>pitch=Math.min(90,pitch+15)],["Look down",()=>pitch=Math.max(-90,pitch-15)],["Zoom in",()=>fov=Math.max(20,fov-10)],["Zoom out",()=>fov=Math.min(150,fov+10)],["Reset view",()=>{yaw=0;pitch=0;fov=80;}]])button(spatial,label,()=>{action();return view();});
 function updateRect(){
   if(!dialog.open||!started||opening||document.hidden)return;
   const r=video.getBoundingClientRect(),scale=window.devicePixelRatio||1;
   const values=[r.left,r.top,r.width,r.height].map(v=>Math.max(0,Math.round(v*scale)));
   const key=values.join(",");
   if(key===rectangle||values[2]<2||values[3]<2)return;rectangle=key;
   void send("rect",values).catch(report);
 }
 const ro=typeof ResizeObserver==="function"?new ResizeObserver(updateRect):null;ro?.observe(video);
 window.addEventListener("resize",updateRect);
 const formatTime=value=>{const n=Math.max(0,Math.floor(Number(value)||0)),h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;return(h?h+":"+String(m).padStart(2,"0"):String(m))+":"+String(s).padStart(2,"0");};
 function fill(select,rows,chosen){
   const signature=JSON.stringify(rows);
   if(select.dataset.signature!==signature){select.replaceChildren(...rows.map(row=>{const option=document.createElement("option");option.value=String(row.id);option.textContent=row.name;return option;}));select.dataset.signature=signature;}
   if(document.activeElement!==select)select.value=String(chosen);
 }
 const numbered=(n,prefix)=>Array.from({length:Math.max(0,Math.min(1000,n||0))},(_,id)=>({id,name:prefix+" "+(id+1)}));
 let lastTrackRead=0,lastRendererRead=0;
 async function poll(){
   if(polling||!dialog.open||!started||opening)return;polling=true;const e=epoch;
   try{
     updateRect();const refresh=Date.now()-lastTrackRead>1800;if(refresh)lastTrackRead=Date.now();
     const s=await send("status",refresh);
     if(e!==epoch||!dialog.open||!s)return;
     if(firstSeek!==null&&s.state===3){const at=firstSeek;firstSeek=null;if(at>0){await send("seek",at);return;}}
     if(s.state===3)completionReported=false;
     if(selected&&sourceReady&&s.duration>0&&[3,4,6].includes(s.state)){lastNative=s;if(s.state!==6||!completionReported)onProgress(selected,s);}
     if(s.state===6&&selected&&sourceReady&&!completionReported){completionReported=true;if(queueStep(1,true))return;}
     if(!scrubbing&&document.activeElement!==time){time.max=String(s.duration||0);time.value=String(Math.min(s.time,s.duration||0));}
     clock.textContent=formatTime(s.time)+" / "+formatTime(s.duration);
     if(scanningRenderers&&Date.now()-lastRendererRead>2000){lastRendererRead=Date.now();const rows=await send("renderer-list");if(e===epoch&&Array.isArray(rows)){const choice=renderer.value;fill(renderer,[{id:"",name:"This computer"},...rows],choice);}}
     if(sourceReady){
       if(document.activeElement!==volume&&s.volume>=0)volume.value=String(s.volume);
       if(document.activeElement!==rate&&Array.from(rate.options).some(o=>Number(o.value)===s.rate))rate.value=String(s.rate);
       if(document.activeElement!==audioDelay)audioDelay.value=String(s.audioDelay);
       if(document.activeElement!==subtitleDelay)subtitleDelay.value=String(s.subtitleDelay);
       time.disabled=!s.duration;
       if(s.audioTracks)fill(audio,s.audioTracks,s.audio);
       if(s.subtitleTracks)fill(sub,s.subtitleTracks,s.subtitle);
       if(s.videoTracks)fill(vid,s.videoTracks,s.video);
       fill(titles,numbered(s.titleCount,"Title"),s.title);fill(chapters,numbered(s.chapterCount,"Chapter"),s.chapter);
       const names=["Idle","Opening","Buffering","Playing","Paused","Stopped","Ended","Error"];
       title.textContent="DK Kinehall · Native playback · "+(names[s.state]||"Active");
     }
   }catch(err){if(e===epoch&&dialog.open){report(err);clearInterval(timer);started=false;}}
   finally{polling=false;}
 }
 function queueStep(delta,completed=false){
   if(!selected||!onQueue(selected,delta,completed,true))return false;
   const item=selected;dismiss(false);onQueue(item,delta,completed,false);return true;
 }
 function cleanup(restore){
   if(!sessionOpen&&!launching)return;
   sessionOpen=false;
   const old=selected,snapshot=lastNative;selected=null;lastNative=null;launching=false;completionReported=false;
   ++epoch;clearInterval(timer);timer=0;rectangle="";started=false;opening=false;sourceReady=false;firstSeek=null;scanningRenderers=false;lastRendererRead=0;
   void send("close").catch(()=>{});
   if(restore&&old&&snapshot)onReturn(old,snapshot);
 }
 function dismiss(restore=true){if(dialog.open)dialog.close();cleanup(restore);}
 close.onclick=()=>dismiss();
 dialog.addEventListener("cancel",e=>{e.preventDefault();dismiss();});
 dialog.addEventListener("close",()=>{if(!dialog.open&&sessionOpen)cleanup(true);});
 dialog.addEventListener("pointerdown",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();}});
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&dialog.open)dismiss();});
 window.addEventListener("pagehide",()=>{if(dialog.open)dismiss(false);});
 async function open(useCurrent=true,options={}){
   if(dialog.open||launching)return false;
   launching=true;lastNative=null;completionReported=false;
   const source=useCurrent?current():null,at=source?(Number.isFinite(options.at)?options.at:position()):0,e=++epoch,sourceEpoch=source?.playbackEpoch;
   const valid=()=>e===epoch&&(!source||source===current()&&source.playbackEpoch===sourceEpoch);
   try{
     const runtime=await send("status-runtime");
     if(!valid())return false;
     if(!runtime.ready){if(!options.quiet)notice(runtime.reason||"Native VLC runtime unavailable. Run the updater.");return false;}
     pauseOriginal();selected=source;sourceReady=false;meta.textContent="";muted=false;muteButton.textContent="Mute";renderer.replaceChildren(new Option("This computer",""));delete renderer.dataset.signature;device.replaceChildren();delete device.dataset.signature;for(const {el,requiresMedia} of controls)el.disabled=requiresMedia;
     message.textContent="Starting native VLC…";dialog.showModal();sessionOpen=true;
     const state=await send("start-runtime");if(!valid()||!dialog.open){if(e===epoch)dismiss(false);return false;}started=true;
     message.textContent="Native engine "+state.version+" ready. Open media or use the current item.";
     updateRect();timer=setInterval(()=>void poll(),500);
     if(source){
       const file=source.file||source.networkSource;if(file){
         try{await send("open",file);}catch(err){const recovered=await resolveFile(file);if(recovered===file)throw err;await send("open",recovered);}
         if(!valid()||!dialog.open){if(e===epoch)dismiss(false);return false;}firstSeek=Number.isFinite(at)?at:0;markReady();message.textContent=source.name||"Native media opened";
       }
     }
     void poll();return true;
   }catch(err){if(e===epoch){if(dialog.open)dismiss(false);if(!options.quiet)notice(String(err?.message||err));}return false;}
   finally{if(e===epoch)launching=false;}
 }
 return {open,active:()=>dialog.open||launching,close:()=>dismiss(false)};
}
window.DKNativeVlcUI=Object.freeze({attach});
})();
