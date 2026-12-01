/* Dedicated DK Kinehall DVR workspace. Live TV does not own this page. */
(() => {
 "use strict";
 const bridge=window.DKLibraryBridge;
 if(!bridge?.internalPages||!bridge.dvrCenter)return;
 const $=id=>document.getElementById(id);
 const make=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=String(text);return node;};
 const button=(label,action)=>{const b=make("button","dk-dvr-button",label);b.type="button";b.addEventListener("click",action);return b;};
 let panel=null,body=null,summary=null,filter="all",refresh=null,busy=false,lastError="",detail=new Set();
 const size=n=>{const v=Number(n)||0;return v>=1024*1024*1024?(v/(1024*1024*1024)).toFixed(1)+" GB":v>=1024*1024?(v/(1024*1024)).toFixed(1)+" MB":v>=1024?(v/1024).toFixed(1)+" KB":v+" B";};
 const speed=n=>size(n)+"/s";
 const notify=err=>{lastError=String(err?.message||err).slice(0,260);void draw();};
 const call=async(action,value)=>{try{busy=true;return await bridge.dvrCenter(action,value);}catch(err){notify(err);return null;}finally{busy=false;}};
 function init(){
  if(panel)return;
  panel=make("section","dk-dvr-center");panel.id="dkDvrCenter";panel.hidden=true;
  panel.setAttribute("aria-label","DVR Center");
  const header=make("header","dk-dvr-header");
  const words=make("div","dk-dvr-intro");words.append(make("h2","", "DVR Center"),make("p","","Record television, save online videos and manage peer-to-peer transfers without leaving Kinehall."));
  summary=make("div","dk-dvr-summary");header.append(words,summary);
  const add=make("div","dk-dvr-add");
  const address=make("input","dk-dvr-address");address.id="dkDvrAddress";address.type="url";address.inputMode="url";address.placeholder="Paste a YouTube/video URL or magnet link";address.setAttribute("aria-label","Download URL or magnet link");
  const quality=make("select","dk-dvr-quality");quality.id="dkDvrQuality";
  for(const [value,label] of [["best","Best quality"],["1080","Up to 1080p"],["720","Up to 720p"],["480","Up to 480p"]]){const option=make("option","",label);option.value=value;quality.append(option);}
  const queue=async()=>{const url=address.value.trim();if(!url)return;const result=await call("add",{url,quality:quality.value});if(result){address.value="";lastError="";}void draw();};
  address.addEventListener("keydown",event=>{if(event.key==="Enter")void queue();});
  add.append(address,quality,button("Add to DVR",queue),button("Open .torrent",async()=>{await call("torrent-file");void draw();}),button("Recording Folder",async()=>{await call("folder");void draw();}));
  const tabs=make("nav","dk-dvr-tabs");tabs.setAttribute("aria-label","DVR activity");
  for(const [value,label] of [["all","All Activity"],["active","Downloading / Recording"],["scheduled","Scheduled"],["complete","Completed"],["paused","Paused / Errors"]]){
   const b=button(label,()=>{filter=value;void draw();});b.dataset.filter=value;tabs.append(b);
  }
  body=make("div","dk-dvr-rows");body.setAttribute("aria-live","polite");panel.append(header,add,tabs,body);
  $("libraryStatus").after(panel);
 }
 const isActive=()=>panel&&!panel.hidden;
 const jobButton=(label,action,value)=>{
  const b=button(label,async()=>{const result=await call(action,value);if(result)lastError="";void draw();});
  return b;
 };
 async function draw(){
  if(!isActive()||busy)return;
   if(panel.contains(document.activeElement)&&document.activeElement.matches(".dk-dvr-peer-options input"))return;
  try{
   const [downloads,tv]=await Promise.all([bridge.dvrCenter("status"),bridge.liveTvDVR("status")]);
   if(!isActive())return;
   summary.textContent=(downloads.engines.youtube?"yt-dlp ready":"yt-dlp not installed")+" · "+(downloads.engines.p2p?"P2P ready":"P2P helper not installed")+" · "+(downloads.folder||"");
   body.replaceChildren();
   const banner=make("p",lastError?"dk-dvr-alert":"dk-dvr-hint",lastError||"Downloads and TV recordings share the selected Recording Folder. Existing files are never deleted when removing a job.");body.append(banner);
   const tvJobs=Array.isArray(tv.jobs)?tv.jobs.slice().reverse():[];
   const jobs=downloads.jobs||[];
   const filterJob=job=>{
    if(filter==="active")return ["downloading","recording","seeding","queued","getting-metadata"].includes(job.state);
    if(filter==="scheduled")return job.kind==="tv"&&job.state==="scheduled";
    if(filter==="complete")return ["complete","seeding"].includes(job.state);
    if(filter==="paused")return ["paused","failed","cancelled","interrupted","missed"].includes(job.state);
    return true;
   };
   const all=jobs.map(j=>({...j})).concat(tvJobs.map(j=>({...j,kind:"tv",name:j.name+" · "+j.title,added:1000*(j.start||0)}))).filter(filterJob);
   all.sort((a,b)=>Number(b.added||0)-Number(a.added||0));
   const list=make("div","dk-dvr-list");body.append(list);
   if(!all.length)list.append(make("p","dk-dvr-empty",filter==="all"?"No DVR jobs yet. Paste a URL or magnet link above, or schedule something from the Live TV guide.":"No jobs in this view."));
   for(const job of all.slice(0,200)){
    const row=make("article","dk-dvr-row");
    const heading=make("div","dk-dvr-job-heading");heading.append(make("strong","",job.name||"Untitled download"),make("span","dk-dvr-kind",job.kind==="tv"?"TV recording":job.kind==="p2p"?"P2P":"yt-dlp"),make("span","dk-dvr-state",job.state||"Unknown"));
    row.append(heading);
    const meter=make("progress","dk-dvr-progress");meter.max=100;meter.value=Math.min(100,Math.max(0,Number(job.progress)||0));if(job.kind!=="tv")row.append(meter);
    row.append(make("p","dk-dvr-job-detail",job.kind==="tv"?
       new Date((job.start||0)*1000).toLocaleString():
       Math.round(Number(job.progress)||0)+"% · "+size(job.downloaded)+" / "+size(job.total)+" · ↓ "+speed(job.speed)+(job.kind==="p2p"?" · ↑ "+speed(job.uploadSpeed)+" · "+(job.peers||0)+" peers · ratio "+(Number(job.ratio)||0).toFixed(2):"")));
    if(job.error)row.append(make("p","dk-dvr-job-error",job.error));
    const actions=make("div","dk-dvr-actions");
    if(job.kind==="tv"){
     if(["scheduled","recording"].includes(job.state))actions.append(button("Cancel",async()=>{try{await bridge.liveTvDVR("cancel",job.id);void draw();}catch(err){notify(err);}}));
    }else{
     if(["downloading","queued","getting-metadata","seeding"].includes(job.state))actions.append(jobButton("Pause","pause",{id:job.id}));
     if(["paused","failed"].includes(job.state))actions.append(jobButton(job.state==="failed"?"Retry":"Resume",job.state==="failed"?"retry":"resume",{id:job.id}));
     actions.append(jobButton("Remove from list","remove",{id:job.id}));
     if(job.kind==="p2p"){
      const expand=button(detail.has(job.id)?"Hide details":"Files / Peers",()=>{if(detail.has(job.id))detail.delete(job.id);else detail.add(job.id);void draw();});actions.append(expand);
     }
    }
    row.append(actions);
    if(job.kind==="p2p"&&detail.has(job.id)){
     const p=make("div","dk-dvr-peer-options");
     const files=Array.isArray(job.files)?job.files:[];
     if(files.length){
      p.append(make("h3","","Torrent files"));
      for(const file of files.slice(0,100)){
       const l=make("div","dk-dvr-file");l.append(make("span","",String(file.path||"File")+" · "+size(file.size)));
       for(const [priority,name] of [[0,"Skip"],[4,"Download"],[7,"High"]])l.append(jobButton(name,"file-priority",{id:job.id,index:file.index,priority}));
       if(file.video)l.append(jobButton("Select for preview","select-file",{id:job.id,index:file.index}));p.append(l);
      }
     }else p.append(make("p","","Waiting for torrent metadata."));
     const commands=make("div","dk-dvr-actions");
     commands.append(jobButton("Reannounce","reannounce",{id:job.id}),jobButton("Recheck","recheck",{id:job.id}),jobButton("Move up","queue-up",{id:job.id}),jobButton("Move down","queue-down",{id:job.id}));
     commands.append(button("Trackers",async()=>{
      const answer=await call("trackers",{id:job.id});if(!answer)return;
      const view=make("div","dk-dvr-trackers");view.append(make("h3","","Trackers"));
      for(const tracker of (answer.trackers||[]).slice(0,120))view.append(make("p","",String(tracker.url||"")+" · "+String(tracker.message||"")));
      p.querySelector(".dk-dvr-trackers")?.remove();p.append(view);
     }));
     commands.append(button("Local preview URL",async()=>{
      const answer=await call("stream-start",{id:job.id});
      if(answer?.url){p.querySelector(".dk-dvr-preview")?.remove();p.append(make("p","dk-dvr-hint dk-dvr-preview",answer.url));}
     }));
     const settingRow=make("div","dk-dvr-actions");
     const field=label=>{const input=make("input","dk-dvr-quality");input.type="number";input.min="0";input.max="1000000";input.placeholder=label;input.setAttribute("aria-label",label);input.style.maxWidth="140px";return input;};
     const down=field("↓ KiB/s"),up=field("↑ KiB/s"),ratio=field("Seed ratio"),minutes=field("Seed minutes");
     settingRow.append(down,up,button("Save speed limits",async()=>{
      await call("speed-limits",{id:job.id,down:down.value,up:up.value});void draw();
     }),ratio,minutes,button("Save seed rules",async()=>{
      await call("seed-rules",{id:job.id,ratio:ratio.value,minutes:minutes.value});void draw();
     }));
     p.append(commands,settingRow);
     row.append(p);
    }
    list.append(row);
   }
   if(tv?.series?.length){
    const rules=make("section","dk-dvr-rules");rules.append(make("h3","","Series recording rules"));
    for(const rule of tv.series.slice(0,100)){const line=make("div","dk-dvr-file");line.append(make("span","",rule.title||"Series"),button("Remove rule",async()=>{try{await bridge.liveTvDVR("remove-series",rule);void draw();}catch(err){notify(err);}}));rules.append(line);}
    body.append(rules);
   }
   for(const b of panel.querySelectorAll("[data-filter]"))b.setAttribute("aria-current",String(b.dataset.filter===filter));
  }catch(err){body.replaceChildren(make("p","dk-dvr-alert","DVR unavailable: "+String(err?.message||err).slice(0,240)));}
 }
 function open(){
  init();window.DKLiveTV?.close();
  panel.hidden=false;panel.parentElement.classList.add("dk-dvr-active");
  window.dispatchEvent(new Event("dk-live-route-change"));
  clearInterval(refresh);refresh=setInterval(()=>{if(isActive())void draw();},3000);
  void draw();
 }
 function close(){
  if(!panel)return;clearInterval(refresh);refresh=null;panel.hidden=true;
  panel.parentElement.classList.remove("dk-dvr-active");
  window.dispatchEvent(new Event("dk-live-route-change"));
 }
 bridge.onDVRIncoming?.(()=>open());
 bridge.onDVRChanged?.(()=>{if(isActive())void draw();});
 window.DKDVR={open,close};
})();