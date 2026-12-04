/* DK Kinehall DVR Centre, single classic desktop transfer workspace.
 * Renderer merges already-existing yt-dlp/P2P and TV-DVR snapshots.
 * Original native recording, transfer and playback engines are untouched.
 */
(() => {
 "use strict";
 const bridge=window.DKLibraryBridge;
 if(!bridge?.internalPages||!bridge.dvrCenter||!bridge.liveTvDVR)return;
 const $=id=>document.getElementById(id);
 const el=(tag,cls="",value)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(value!==undefined)node.textContent=String(value);return node;};
 const button=(label,action,cls="")=>{const node=el("button","dk-dvr-button"+(cls?" "+cls:""),label);node.type="button";node.addEventListener("click",action);return node;};
 const byId=job=>job.kind+":"+job.id;
 const fmtBytes=n=>{const v=Number(n);if(!Number.isFinite(v)||v<=0)return "—";return v>=1024**3?(v/1024**3).toFixed(2)+" GB":v>=1024**2?(v/1024**2).toFixed(1)+" MB":v>=1024?(v/1024).toFixed(0)+" KB":Math.round(v)+" B";};
 const fmtRate=n=>Number(n)>0?fmtBytes(n)+"/s":"—";
 const fmtTime=n=>{const v=Number(n);if(!Number.isFinite(v)||v<0)return "—";if(v>86400)return Math.floor(v/86400)+"d "+Math.floor(v%86400/3600)+"h";if(v>=3600)return Math.floor(v/3600)+"h "+Math.floor(v%3600/60)+"m";if(v>=60)return Math.floor(v/60)+"m "+Math.floor(v%60)+"s";return Math.round(v)+"s";};
 const date=n=>Number.isFinite(Number(n))&&Number(n)>0?new Date(Number(n)).toLocaleString():"—";
 const types={youtube:"yt-dlp",p2p:"P2P",tv:"Live TV"};
 const columns=[["name","Name"],["label","Label"],["kind","Type"],["state","Status"],["progress","Progress"],["total","Size"],["speed","Down"],["uploadSpeed","Up"],["eta","ETA"],["peers","Peers"],["added","Added"]];
 const categories=[["all","All Jobs"],["active","Active"],["scheduled","Scheduled"],["complete","Completed"],["paused","Paused / Errors"],["p2p","Torrents / Magnets"],["labeled","Labeled Torrents"],["unlabeled","Unlabeled Torrents"],["youtube","Online Videos"],["tv","TV Recordings"]];
 const tabs=[["general","General"],["files","Files"],["peers","Peers"],["trackers","Trackers"],["recording","Recording"],["activity","Activity"],["feeds","RSS Feeds"],["network","Connections"]];
 const statesActive=new Set(["queued","downloading","recording","getting-metadata","seeding","checking"]);
 const statesError=new Set(["failed","interrupted","missed","cancelled"]);
 let panel=null,tbody=null,inspector=null,sidebar=null,summary=null,footer=null,notice=null,empty=null;
 let workspace=null,draggingSize=null,restoreWindowSize=()=>{},resizeObserver=null;
 const sizeKey="dk-kinehall.dvr-centre-size.v2";
 let address=null,quality=null,refreshTimer=null,loading=false,refreshAgain=false,changeTimer=null,acting=false,requestId=0,error="";
 const tableRows=new Map();
 let downloads=null,tv=null,jobs=[],chosen=null,filter="all",tab="general",sortKey="added",sortDirection=-1;
 let detailHeight=250,trackers=new Map(),previewLinks=new Map(),pendingStreamWatch=null,transferQuery="";
 const active=()=>panel&&!panel.hidden;
 // Shared by the Reset button and open(). Keeping this at module scope
 // prevents the ReferenceError caused by defining it only inside init().
 function resetWindowSize(){
  if(!panel)return;
  delete panel.dataset.dvrUserSize;
  panel.style.removeProperty("width");panel.style.removeProperty("height");
  workspace?.style.removeProperty("height");
  try{localStorage.removeItem(sizeKey);}catch(_){}
 }
 const current=()=>jobs.find(x=>byId(x)===chosen)||null;
 function normalizeStatus(data,television){
  const out=[];
  for(const raw of Array.isArray(data?.jobs)?data.jobs:[]){
   if(!raw||typeof raw.id!=="string")continue;
   out.push({...raw,kind:raw.kind==="p2p"?"p2p":"youtube",
    name:String(raw.name||"Untitled download").slice(0,250),
    state:String(raw.state||"queued"),progress:Math.max(0,Math.min(100,Number(raw.progress)||0)),
    added:Number(raw.added)||0,total:Number(raw.total)||0,downloaded:Number(raw.downloaded)||0,
    speed:Number(raw.speed)||0,uploadSpeed:Number(raw.uploadSpeed)||0,peers:Number(raw.peers)||0,
    eta:raw.state==="scheduled"?Math.max(0,(Number(raw.notBefore)-Date.now())/1000):raw.eta==null?NaN:Number(raw.eta),output:String(raw.output||"")});
  }
  const now=Date.now()/1000;
  for(const raw of Array.isArray(television?.jobs)?television.jobs:[]){
   if(!raw||typeof raw.id!=="string")continue;
   const start=Number(raw.start)||0,end=Number(raw.end)||0;
   const progress=raw.state==="complete"?100:raw.state==="recording"&&end>start?Math.max(0,Math.min(100,(now-start)/(end-start)*100)):0;
   out.push({...raw,kind:"tv",name:[raw.name,raw.title].filter(Boolean).join(" · ")||"Television recording",
    state:String(raw.state||"scheduled"),progress,added:start*1000,
    downloaded:0,total:0,speed:0,uploadSpeed:0,peers:0,eta:raw.state==="recording"?end-now:raw.state==="scheduled"?start-now:NaN,
    output:String(raw.file||""),start,end});
  }
  return out.slice(0,1500);
 }
 function matches(job,key){
  if(key==="all")return true;
  if(key==="active")return statesActive.has(job.state);
  if(key==="scheduled")return job.state==="scheduled";
  if(key==="complete")return ["complete","seeding"].includes(job.state);
  if(key==="paused")return job.state==="paused"||statesError.has(job.state);
  if(key==="labeled")return job.kind==="p2p"&&!!job.label;
  if(key==="unlabeled")return job.kind==="p2p"&&!job.label;
  if(key.startsWith("label:"))return job.kind==="p2p"&&job.label===key.slice(6);
  return job.kind===key;
 }
 const rank={scheduled:1,queued:2,"getting-metadata":3,checking:3,downloading:4,recording:5,seeding:6,paused:7,complete:8,failed:9,cancelled:10,interrupted:11,missed:12};
 const numberValue=(job,key)=>key==="added"?Number(job.added)||0:key==="progress"?Number(job.progress)||0:key==="eta"?Number.isFinite(job.eta)?Number(job.eta):Infinity:key==="total"?Number(job.total)||0:key==="speed"?Number(job.speed)||0:key==="uploadSpeed"?Number(job.uploadSpeed)||0:key==="peers"?Number(job.peers)||0:0;
 function ordered(){
  const q=transferQuery.trim().toLowerCase();const list=jobs.filter(job=>matches(job,filter)&&(!q||[job.name,job.label,job.kind,job.state,job.output].some(v=>String(v||"").toLowerCase().includes(q))));
  list.sort((a,b)=>{
   let diff=0;
   if(["name","label","kind","state"].includes(sortKey)){
    const left=sortKey==="state"?String(rank[a.state]||99).padStart(2,"0"):String(a[sortKey]||"");
    const right=sortKey==="state"?String(rank[b.state]||99).padStart(2,"0"):String(b[sortKey]||"");
    diff=left.localeCompare(right,undefined,{numeric:true,sensitivity:"base"});
   }else diff=numberValue(a,sortKey)-numberValue(b,sortKey);
   return diff*sortDirection||byId(a).localeCompare(byId(b));
  });return list;
 }
 const showError=err=>{error=String(err?.message||err||"DVR request failed").replace(/[\x00-\x1f\x7f]/g," ").slice(0,260);if(notice){notice.hidden=false;notice.textContent=error;}};
 const command=async(kind,value)=>{if(acting)return null;acting=true;paintToolbar();try{
   const result=await bridge.dvrCenter(kind,value);
   error="";if(notice){notice.hidden=true;notice.textContent="";}
   await draw(true);return result;
  }catch(err){showError(err);return null;}finally{acting=false;paintToolbar();}
 };
 const tvCommand=async(kind,value)=>{if(acting)return null;acting=true;paintToolbar();try{
   const result=await bridge.liveTvDVR(kind,value);
   error="";if(notice)notice.hidden=true;
   await draw(true);return result;
  }catch(err){showError(err);return null;}finally{acting=false;paintToolbar();}
 };
 function selectedAction(action){
  const job=current();if(!job||acting)return;
  if(job.kind==="tv"){
   if(action==="stop"&&["scheduled","recording"].includes(job.state))void tvCommand("cancel",job.id);
   if(action==="remove"&&!["scheduled","recording"].includes(job.state))void tvCommand("remove-job",job.id);
   return;
  }
  if(action==="start"&&["paused","failed","queued","scheduled"].includes(job.state))void command(job.state==="failed"?"retry":"resume",{id:job.id});
  if(action==="pause"&&(statesActive.has(job.state)||job.state==="scheduled"))void command("pause",{id:job.id});
  if(action==="stop"&&(statesActive.has(job.state)||job.state==="scheduled"))void command("pause",{id:job.id});
  if(action==="remove")void command("remove",{id:job.id});
  if((action==="queue-up"||action==="queue-down")&&job.kind!=="tv")void command(action,{id:job.id});
 }
 function paintToolbar(){
  if(!panel)return;
  const job=current(),able=!acting&&!!job,isTV=job?.kind==="tv",live=statesActive.has(job?.state)||job?.state==="scheduled";
  const enabled={
   start:able&&!isTV&&["paused","failed","queued","scheduled"].includes(job.state),
   pause:able&&!isTV&&live,
   stop:able&&(isTV?["scheduled","recording"].includes(job.state):live),
   remove:able&&(!isTV||!["scheduled","recording"].includes(job.state)),
   "queue-up":able&&!isTV,
   "queue-down":able&&!isTV
  };
  for(const b of panel.querySelectorAll("[data-dvr-action]"))b.disabled=!enabled[b.dataset.dvrAction];
 }
 function init(){
  if(panel)return;
  panel=el("section","dk-dvr-center");panel.id="dkDvrCenter";panel.hidden=true;panel.setAttribute("aria-label","DVR Centre");
  const headline=el("header","dk-dvr-header");
  const title=el("div","dk-dvr-heading");title.append(el("h2","","DVR Centre"),el("span","","Downloads · P2P · TV recordings"));
  summary=el("div","dk-dvr-summary");headline.append(title,summary);
  const workspaces=el("nav","dk-dvr-studio-tabs");workspaces.setAttribute("aria-label","DVR Centre workspaces");const downloadsTab=button("Downloads / Recordings",()=>{});downloadsTab.setAttribute("aria-current","page");workspaces.append(downloadsTab);for(const [id,name] of [["video","Video Studio"],["audio","Audio Studio"],["disc","Disc Studio"],["restore","Restoration"],["cover","Cover Designer"]])workspaces.append(button(name,()=>window.dispatchEvent(new CustomEvent("dk-dvr-studio",{detail:id}))));
  // Match the Player's arrow + Reset interaction without changing the DVR engines.
  const sizeReset=button("Reset",()=>resetWindowSize(),"dk-dvr-size-reset");
  sizeReset.setAttribute("aria-label","Reset DVR Centre size");
  const sizeGrip=button("⇲",()=>{},"dk-dvr-size-grip");
  sizeGrip.setAttribute("aria-label","Resize DVR Centre");sizeGrip.title="Drag to resize DVR Centre";
  // All dimensions are panel border-box CSS pixels, not screen pixels.
  function availableSize(){
   const parent=panel.parentElement,r=panel.getBoundingClientRect(),pr=parent.getBoundingClientRect();
   const zoom=pr.width/Math.max(1,parent.offsetWidth)||1;
   const style=getComputedStyle(parent),right=(parseFloat(style.paddingRight)||0)+(parseFloat(style.borderRightWidth)||0),bottom=(parseFloat(style.paddingBottom)||0)+(parseFloat(style.borderBottomWidth)||0);
   return {width:Math.max(1,(pr.right-r.left)/zoom-right),height:Math.max(1,(pr.bottom-r.top)/zoom-bottom),zoom};
  }
  const bounded=(value,min,max)=>Math.max(Math.min(min,max),Math.min(max,value));
  function applyWindowSize(width,height,remember=true){
   if(!workspace||!active())return;
   const a=availableSize(),w=bounded(Number.isFinite(width)?width:a.width,480,a.width),h=bounded(Number.isFinite(height)?height:a.height,280,a.height);
   panel.dataset.dvrUserSize="true";
   panel.style.width=w+"px";panel.style.height=h+"px";
   if(remember){try{localStorage.setItem(sizeKey,JSON.stringify({width:w,height:h,fullWidth:a.width-w<2,fullHeight:a.height-h<2}));}catch(_){}}
  }
  restoreWindowSize=()=>{
   if(!active())return;
   try{const saved=JSON.parse(localStorage.getItem(sizeKey)||"null");if(saved&&Number.isFinite(saved.width)&&Number.isFinite(saved.height)){const a=availableSize();applyWindowSize(saved.fullWidth?a.width:saved.width,saved.fullHeight?a.height:saved.height,false);}}catch(_){}
  };
  sizeGrip.addEventListener("pointerdown",event=>{
   if((event.button!==0&&event.pointerType!=="touch")||!workspace)return;
   const bounds=panel.getBoundingClientRect(),a=availableSize();
   draggingSize={id:event.pointerId,x:event.clientX,y:event.clientY,width:bounds.width/a.zoom,height:bounds.height/a.zoom,zoom:a.zoom};
   sizeGrip.setPointerCapture(event.pointerId);event.preventDefault();
  });
  sizeGrip.addEventListener("pointermove",event=>{
   if(!draggingSize||draggingSize.id!==event.pointerId)return;
   event.preventDefault();
   applyWindowSize(draggingSize.width+(event.clientX-draggingSize.x)/draggingSize.zoom,
    draggingSize.height+(event.clientY-draggingSize.y)/draggingSize.zoom);
  });
  const stopSizing=event=>{
   if(!draggingSize||draggingSize.id!==event.pointerId)return;
   draggingSize=null;if(sizeGrip.hasPointerCapture(event.pointerId))sizeGrip.releasePointerCapture(event.pointerId);
  };
  for(const name of ["pointerup","pointercancel","lostpointercapture"])sizeGrip.addEventListener(name,stopSizing);
  sizeGrip.addEventListener("keydown",event=>{
   if(!["ArrowRight","ArrowLeft","ArrowDown","ArrowUp"].includes(event.key)||!workspace)return;
   event.preventDefault();const step=event.shiftKey?80:25,a=availableSize(),r=panel.getBoundingClientRect();
   applyWindowSize(r.width/a.zoom+(event.key==="ArrowRight"?step:event.key==="ArrowLeft"?-step:0),
    r.height/a.zoom+(event.key==="ArrowDown"?step:event.key==="ArrowUp"?-step:0));
  });
  const refit=()=>{if(active()&&!draggingSize&&panel.dataset.dvrUserSize==="true")restoreWindowSize();};
  window.addEventListener("resize",refit);
  if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(refit);observer.observe(panel.parentElement||document.body);const scan=$("libraryStatus");if(scan)observer.observe(scan);resizeObserver=observer;}
  const tools=el("div","dk-dvr-toolbar");
  address=el("input","dk-dvr-address");address.id="dkDvrAddress";address.type="text";address.maxLength=8192;
  address.placeholder="Paste video URL or magnet link";address.setAttribute("aria-label","Video URL or magnet link");
  quality=el("select","dk-dvr-quality");quality.id="dkDvrQuality";quality.setAttribute("aria-label","Download quality");
  for(const [v,t] of [["best","Best"],["1080","1080p"],["720","720p"],["480","480p"]]){const opt=el("option","",t);opt.value=v;quality.append(opt);}
  const streamChoice=el("label","dk-dvr-stream-choice");
  const streamOnly=el("input");streamOnly.type="checkbox";streamOnly.id="dkDvrStreamOnly";
  streamOnly.setAttribute("aria-label","Stream torrent temporarily and clear files after playback");
  streamChoice.append(streamOnly,el("span","","Stream only (temporary)"));
  const pausedChoice=el("label","dk-dvr-stream-choice"),startPaused=el("input");startPaused.type="checkbox";pausedChoice.append(startPaused,el("span","","Add torrent paused"));
  const scheduleChoice=el("label","dk-dvr-schedule-time","Start at (optional)"),startAt=el("input");
  startAt.type="datetime-local";startAt.setAttribute("aria-label","Download start time");scheduleChoice.append(startAt);
  const playlistChoice=el("label","dk-dvr-stream-choice"),includePlaylist=el("input");includePlaylist.type="checkbox";
  playlistChoice.append(includePlaylist,el("span","","Include YouTube playlist"));
  const chosenTime=()=>{if(!startAt.value)return 0;const n=new Date(startAt.value).getTime();if(!Number.isFinite(n)||n<=Date.now())throw Error("Choose a future download start time");return n;};
  const add=async()=>{
   const url=address.value.trim();if(!url)return;
   if(streamOnly.checked&&!/^magnet:/i.test(url)){
    showError("Stream-only is available for magnet links and .torrent files.");return;
   }
   let notBefore;try{notBefore=chosenTime();}catch(e){showError(e.message);return;}
   if((notBefore||startPaused.checked)&&streamOnly.checked){showError("Temporary streams cannot be scheduled or started paused.");return;}
   if(startPaused.checked&&(!/^magnet:/i.test(url)||notBefore)){showError("Add paused is for unscheduled torrents.");return;}
   const result=await command("add",{url,quality:quality.value,streamOnly:streamOnly.checked,notBefore,startPaused:startPaused.checked,includePlaylist:includePlaylist.checked});
   if(result){address.value="";startAt.value="";includePlaylist.checked=false;
    if(streamOnly.checked){pendingStreamWatch=result;showError("Finding video in torrent…");}
   }
  };
  address.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();void add();}});
  tools.append(address,quality,streamChoice,pausedChoice,scheduleChoice,playlistChoice,button("＋ Add",()=>void add()),button("Open .torrent",async()=>{
   let notBefore;try{notBefore=chosenTime();}catch(e){showError(e.message);return;}
   if((notBefore||startPaused.checked)&&streamOnly.checked||notBefore&&startPaused.checked){showError("Choose only one of stream-only, scheduled, or paused.");return;}
   const result=await command("torrent-file",{streamOnly:streamOnly.checked,notBefore,startPaused:startPaused.checked});if(result)startAt.value="";
   if(result&&streamOnly.checked){pendingStreamWatch=result;showError("Finding video in torrent…");}
  }),button("Recording Folder",()=>void command("folder")),button("TV Guide / Schedule",()=>{
   $("libraryLiveTV")?.click();
  }));
  const controls=el("div","dk-dvr-controls");
  for(const [id,label] of [["start","▶ Start"],["pause","Ⅱ Pause"],["stop","■ Stop"],["remove","✕ Remove"],["queue-up","↑ Priority"],["queue-down","↓ Priority"]]){
   const b=button(label,()=>selectedAction(id));b.dataset.dvrAction=id;controls.append(b);
  }
  workspace=el("div","dk-dvr-workspace");
  sidebar=el("aside","dk-dvr-groups");sidebar.setAttribute("aria-label","DVR job groups");
  sidebar.append(el("h3","","Jobs"));
  for(const [id,label] of categories){const b=button(label,()=>{filter=id;paintGroups();paintTable();paintFooter();},"dk-dvr-group");b.dataset.dvrFilter=id;b.setAttribute("aria-pressed",String(id===filter));sidebar.append(b);}
  const main=el("div","dk-dvr-main");
  const area=el("div","dk-dvr-table-area");area.setAttribute("aria-label","All DVR transfers and recordings");
  const table=el("table","dk-dvr-table"),head=el("thead"),tr=el("tr");
  for(const [id,label] of columns){
   const th=el("th");th.scope="col";const b=button(label,()=>{
    if(sortKey===id)sortDirection=-sortDirection;
    else{sortKey=id;sortDirection=["added","progress","total","speed","uploadSpeed","peers"].includes(id)?-1:1;}
    paintTable();
   },"dk-dvr-sort");b.dataset.sort=id;b.setAttribute("aria-label","Sort by "+label);th.append(b);tr.append(th);
  }
  head.append(tr);tbody=el("tbody");table.append(head,tbody);
  empty=el("p","dk-dvr-empty","No DVR jobs yet. Add a URL, a magnet, a .torrent file, or schedule a programme from Live TV.");
  area.append(table,empty);
  const splitter=el("div","dk-dvr-splitter");splitter.setAttribute("role","separator");splitter.setAttribute("aria-label","Resize DVR details pane");splitter.setAttribute("aria-orientation","horizontal");splitter.tabIndex=0;
  let startY=0,startHeight=0;
  const changeHeight=height=>{detailHeight=Math.max(160,Math.min(520,height));panel.style.setProperty("--dk-dvr-inspector-height",detailHeight+"px");splitter.setAttribute("aria-valuenow",String(detailHeight));};
  splitter.setAttribute("aria-valuemin","160");splitter.setAttribute("aria-valuemax","520");
  splitter.addEventListener("pointerdown",event=>{if(event.button!==0)return;startY=event.clientY;startHeight=detailHeight;splitter.setPointerCapture(event.pointerId);event.preventDefault();});
  splitter.addEventListener("pointermove",event=>{if(splitter.hasPointerCapture(event.pointerId))changeHeight(startHeight+startY-event.clientY);});
  splitter.addEventListener("keydown",event=>{if(event.key==="ArrowUp"||event.key==="ArrowDown"){event.preventDefault();changeHeight(detailHeight+(event.key==="ArrowUp"?25:-25));}});
  changeHeight(detailHeight);
  inspector=el("section","dk-dvr-inspector");inspector.setAttribute("aria-label","Selected DVR job details");
  main.append(area,splitter,inspector);workspace.append(sidebar,main);
  footer=el("footer","dk-dvr-footer");
  notice=el("p","dk-dvr-alert");notice.hidden=true;notice.setAttribute("role","alert");
  const searchRow=el("div","dk-dvr-page-search"),transferSearch=el("input","dk-dvr-address");transferSearch.type="search";transferSearch.id="dkDvrSearch";transferSearch.placeholder="Search transfers";transferSearch.setAttribute("aria-label","Search transfers");transferSearch.addEventListener("input",()=>{transferQuery=transferSearch.value;if(!ordered().some(job=>byId(job)===chosen)){chosen=null;paintInspector();}paintTable();});searchRow.append(transferSearch);
  panel.append(notice,searchRow,headline,workspaces,tools,controls,workspace,footer,sizeReset,sizeGrip);
  $("libraryStatus").after(panel);
  resetWindowSize();
  panel.addEventListener("keydown",event=>{
   if(event.target.closest("input,select,textarea,button")||!["ArrowUp","ArrowDown"].includes(event.key))return;
   const rows=ordered(),at=rows.findIndex(job=>byId(job)===chosen);
   const next=rows[Math.max(0,Math.min(rows.length-1,at+(event.key==="ArrowDown"?1:-1)))];
   if(next){event.preventDefault();chosen=byId(next);tab="general";paintTable();paintInspector();}
  });
  paintToolbar();paintGroups();paintInspector();
 }
 function paintGroups(){
  if(!panel)return;
  const labels=[...new Set(jobs.filter(job=>job.kind==="p2p"&&job.label).map(job=>job.label))].sort((a,b)=>a.localeCompare(b));
  let labelHeading=sidebar.querySelector(".dk-dvr-label-header");
  if(labels.length&&!labelHeading){labelHeading=el("h3","dk-dvr-label-header","Torrent labels");sidebar.append(labelHeading);}
  if(!labels.length)labelHeading?.remove();
  for(const b of [...sidebar.querySelectorAll("[data-dvr-custom-label]")]){
   if(!labels.includes(b.dataset.dvrCustomLabel))b.remove();
  }
  for(const label of labels){
   let b=[...sidebar.querySelectorAll("[data-dvr-custom-label]")].find(x=>x.dataset.dvrCustomLabel===label);
   if(!b){const key="label:"+label;b=button(label,()=>{filter=key;paintGroups();paintTable();paintFooter();},"dk-dvr-group");
    b.dataset.dvrFilter=key;b.dataset.dvrCustomLabel=label;sidebar.append(b);}
  }
  for(const b of sidebar.querySelectorAll("[data-dvr-filter]")){
   const key=b.dataset.dvrFilter,count=jobs.filter(job=>matches(job,key)).length;
   const label=categories.find(x=>x[0]===key)?.[1]||b.dataset.dvrCustomLabel||key;
   b.replaceChildren(el("span","",label),el("small","",String(count)));
   b.setAttribute("aria-pressed",String(filter===key));
  }
 }
 function value(job,key){
  if(key==="name")return job.name;
  if(key==="label")return job.kind==="p2p"?(job.label||"—"):"—";
  if(key==="kind")return job.kind==="p2p"&&job.streamOnly?"Stream only":types[job.kind]||job.kind;
  if(key==="state")return job.state.replace(/-/g," ");
  if(key==="progress")return job.progress>0||job.state==="complete"?Math.round(job.progress)+"%":"—";
  if(key==="total")return fmtBytes(job.total);
  if(key==="speed")return fmtRate(job.speed);
  if(key==="uploadSpeed")return job.kind==="p2p"?fmtRate(job.uploadSpeed):"—";
  if(key==="eta")return fmtTime(job.eta);
  if(key==="peers")return job.kind==="p2p"?String(job.peers||0):"—";
  if(key==="added")return date(job.added);
  return "—";
 }
 function paintTable(){
  if(!tbody)return;
  const scroll=tbody.closest(".dk-dvr-table-area"),top=scroll?.scrollTop||0,left=scroll?.scrollLeft||0;
  const rows=ordered(),shown=rows.slice(0,500),visibleKeys=new Set(shown.map(byId));
  empty.hidden=rows.length>0;empty.textContent=jobs.length?(transferQuery.trim()?"No matching transfers.":"No DVR jobs in this category."):"No DVR jobs yet. Add a URL, magnet, torrent, or schedule from the TV Guide.";
  for(const [key,record] of tableRows)if(!visibleKeys.has(key)){record.row.remove();tableRows.delete(key);}
  for(let i=0;i<shown.length;i++){
   const job=shown[i],id=byId(job);let record=tableRows.get(id);
   if(!record){
    const row=el("tr","dk-dvr-row");row.tabIndex=0;row.dataset.job=id;
    const select=()=>{if(chosen!==id){chosen=id;tab="general";trackers.clear();paintTable();paintInspector();}};
    row.addEventListener("click",select);
    row.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select();}});
    const cells=new Map();
    for(const [key] of columns){
     const cell=el("td","dk-dvr-cell dk-dvr-cell-"+key);let text=cell,fill=null;
     if(key==="name"){text=el("strong");cell.append(text);}
     else if(key==="progress"){const meter=el("div","dk-dvr-meter");fill=el("div","dk-dvr-meter-fill");meter.append(fill);text=el("span");cell.append(meter,text);}
     else if(key==="state"){text=el("span","dk-dvr-status");cell.append(text);}
     cells.set(key,{cell,text,fill});row.append(cell);
    }
    record={row,cells};tableRows.set(id,record);
   }
   const {row,cells}=record;row.setAttribute("aria-selected",String(chosen===id));
   for(const [key,{cell,text,fill}] of cells){const next=value(job,key);if(text.textContent!==next)text.textContent=next;if(key==="name")cell.title=job.name;if(key==="state")text.dataset.state=job.state;if(fill)fill.style.width=job.progress+"%";}
   if(tbody.children[i]!==row)tbody.insertBefore(row,tbody.children[i]||null);
  }
  for(const b of panel.querySelectorAll("[data-sort]")){b.setAttribute("aria-sort",sortKey===b.dataset.sort?(sortDirection===1?"ascending":"descending"):"none");b.textContent=columns.find(x=>x[0]===b.dataset.sort)[1]+(sortKey===b.dataset.sort?(sortDirection===1?" ↑":" ↓"):"");}
  if(scroll){scroll.scrollTop=top;scroll.scrollLeft=left;}
  paintToolbar();
 }
 function dataField(label,val){
  const row=el("div","dk-dvr-field");row.append(el("dt","",label),el("dd","",val==null||val===""?"—":String(val)));return row;
 }
 function fieldList(rows){const list=el("dl","dk-dvr-fields");for(const [a,b] of rows)list.append(dataField(a,b));return list;}
 function execButton(label,action,value){return button(label,()=>void command(action,value));}
 function renderSeries(target){
  const rules=Array.isArray(tv?.series)?tv.series:[];const container=el("div","dk-dvr-series");
  container.append(el("h4","","Series recording rules"));
  if(!rules.length)container.append(el("p","dk-dvr-muted","No series recording rules yet. Schedule one from the Live TV Guide."));
  for(const rule of rules.slice(0,100)){
   const line=el("div","dk-dvr-file");
   line.append(el("span","",String(rule.title||"TV Series")),button("Remove rule",()=>void tvCommand("remove-series",rule)));
   container.append(line);
  }
  target.append(container);
 }
 function renderP2PSettings(target,job){
  const settings=el("div","dk-dvr-settings");
  const numeric=(label,max=1000000)=>{const input=el("input","dk-dvr-number");input.type="number";input.min="0";input.max=String(max);input.placeholder=label;input.setAttribute("aria-label",label);return input;};
  const down=numeric("Down KiB/s"),up=numeric("Up KiB/s"),ratio=numeric("Seed ratio",10000),minutes=numeric("Seed minutes");
  down.value=String(job.manualSpeedLimits?.down||0);up.value=String(job.manualSpeedLimits?.up||0);
  ratio.step=".01";ratio.value=String(job.seedRules?.ratio||0);minutes.value=String(job.seedRules?.minutes||0);
  const speeds=el("div","dk-dvr-control-line"),seeds=el("div","dk-dvr-control-line");
  speeds.append(down,up,button("Set speeds",()=>void command("speed-limits",{id:job.id,down:down.value,up:up.value})));
  seeds.append(ratio,minutes,button("Set seed rules",()=>void command("seed-rules",{id:job.id,ratio:ratio.value,minutes:minutes.value})));
  const label=el("input","dk-dvr-label-input");label.type="text";label.maxLength=48;
  label.value=job.label||"";label.placeholder="Torrent label (e.g. Movies)";
  label.setAttribute("aria-label","Torrent label");
  const labelControls=el("div","dk-dvr-control-line");
  const labelSave=button("Set label",()=>void command("label",{id:job.id,label:label.value}),"dk-dvr-label-action");
  const labelClear=button("Clear label",()=>void command("label",{id:job.id,label:""}),"dk-dvr-label-action");
  labelControls.append(label,labelSave,labelClear);
  const plan=downloads?.schedule||{enabled:false,start:"00:00",end:"06:00",down:0,up:0,days:[0,1,2,3,4,5,6]};
  const scheduleHeading=el("h4","","Weekly bandwidth schedule");
  const scheduleControls=el("div","dk-dvr-control-line dk-dvr-schedule-controls");
  const scheduleOn=el("input");scheduleOn.type="checkbox";scheduleOn.checked=plan.enabled===true;
  scheduleOn.setAttribute("aria-label","Enable weekly torrent bandwidth schedule");
  const enableLabel=el("label","dk-dvr-schedule-enabled");
  enableLabel.append(scheduleOn,el("span","","Enabled"));
  const timeField=(text,value)=>{
   const label=el("label","dk-dvr-schedule-time",text);
   const input=el("input");input.type="time";input.value=value;input.setAttribute("aria-label",text);
   label.append(input);return {label,input};
  };
  const from=timeField("From",plan.start||"00:00"),until=timeField("Until",plan.end||"06:00");
  const scheduleDown=numeric("Scheduled down KiB/s"),scheduleUp=numeric("Scheduled up KiB/s");
  scheduleDown.value=String(plan.down||0);scheduleUp.value=String(plan.up||0);
  const dayRow=el("div","dk-dvr-schedule-days");
  dayRow.setAttribute("role","group");dayRow.setAttribute("aria-label","Days when scheduled limits apply");
  const dayChecks=[];
  for(const [day,name] of [[1,"Mon"],[2,"Tue"],[3,"Wed"],[4,"Thu"],[5,"Fri"],[6,"Sat"],[0,"Sun"]]){
   const cell=el("label","dk-dvr-schedule-day");
   const input=el("input");input.type="checkbox";
   input.checked=Array.isArray(plan.days)?plan.days.includes(day):true;
   input.setAttribute("aria-label",name);cell.append(input,el("span","",name));
   dayRow.append(cell);dayChecks.push({day,input});
  }
  scheduleControls.append(enableLabel,from.label,until.label,scheduleDown,scheduleUp,
   button("Save schedule",()=>void command("schedule",{
    enabled:scheduleOn.checked,start:from.input.value,end:until.input.value,
    down:Number(scheduleDown.value)||0,up:Number(scheduleUp.value)||0,
    days:dayChecks.filter(row=>row.input.checked).map(row=>row.day)
   }),"dk-dvr-schedule-action"));
  const scheduleNote=el("p","dk-dvr-muted dk-dvr-schedule-note",
   (downloads?.scheduleActive?"Scheduled caps active now. ":"Outside scheduled hours. ")+
   "0 KiB/s means unlimited. Overnight windows continue into the next day; individual limits apply outside selected days and hours.");
  settings.append(el("h4","","P2P controls"),labelControls,speeds,seeds,
   scheduleHeading,scheduleControls,dayRow,scheduleNote,el("div","dk-dvr-control-line"));
  const actions=settings.lastChild;
  actions.append(execButton("Reannounce","reannounce",{id:job.id}),execButton("Recheck","recheck",{id:job.id}),
   button("Watch in Player",async()=>{
    if(!bridge.dvrPlay){showError("Torrent playback bridge unavailable");return;}
    try{await bridge.dvrPlay(job.id);close();}catch(err){showError(err);}
   }),
   button("Preview address",async()=>{
    const response=await command("stream-start",{id:job.id});
    if(response?.url){previewLinks.set(job.id,response.url);paintInspector();}
   }),
   button("Stop preview",async()=>{
    await command("stream-stop",{id:job.id});previewLinks.delete(job.id);paintInspector();
   }));
  if(previewLinks.has(job.id))settings.append(el("p","dk-dvr-preview-link",previewLinks.get(job.id)));
  if(!["downloading","seeding","getting-metadata"].includes(job.state))
   for(const b of settings.querySelectorAll("button"))if(!b.classList.contains("dk-dvr-label-action")&&!b.classList.contains("dk-dvr-schedule-action"))b.disabled=true;
  target.append(settings);
 }
 function renderSpeedGraph(target,job){
  const samples=(Array.isArray(job.speedHistory)?job.speedHistory:[])
   .filter(p=>p&&Number.isFinite(p.down)&&Number.isFinite(p.up)&&p.down>=0&&p.up>=0).slice(-120);
  const block=el("section","dk-dvr-speed-history");
  block.append(el("h4","","Transfer speed · last 5 minutes"));
  const legend=el("div","dk-dvr-speed-legend");
  const latest=samples[samples.length-1]||{};
  legend.append(el("span","dk-dvr-speed-down","↓ Download "+fmtRate(latest.down||0)),
   el("span","dk-dvr-speed-up","↑ Upload "+fmtRate(latest.up||0)));
  block.append(legend);
  if(!samples.length){block.append(el("p","dk-dvr-muted","Speed history starts when a running torrent reports its first sample."));target.append(block);return;}
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 640 180");svg.setAttribute("role","img");
  svg.setAttribute("aria-label","Torrent download and upload speeds for the last "+samples.length+" samples");
  svg.classList.add("dk-dvr-speed-chart");
  const make=(tag,attrs,text)=>{
   const node=document.createElementNS(svg.namespaceURI,tag);
   for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
   if(text!==undefined)node.textContent=String(text);
   svg.append(node);return node;
  };
  const max=Math.max(1024,...samples.flatMap(p=>[p.down,p.up]));
  const top=12,bottom=150,left=70,right=630,height=bottom-top;
  for(const fraction of [0,0.5,1]){
   const y=bottom-fraction*height;
   make("line",{x1:left,y1:y,x2:right,y2:y,class:"dk-dvr-speed-grid"});
   make("text",{x:62,y:y+4,"text-anchor":"end",class:"dk-dvr-speed-tick"},fmtRate(Math.round(max*fraction)));
  }
  const points=key=>samples.map((sample,index)=>{
   const x=left+(right-left)*index/Math.max(1,samples.length-1);
   const y=bottom-(Math.max(0,sample[key])/max)*height;
   return x.toFixed(1)+","+y.toFixed(1);
  }).join(" ");
  make("polyline",{points:points("down"),class:"dk-dvr-speed-line-down"});
  make("polyline",{points:points("up"),class:"dk-dvr-speed-line-up"});
  make("text",{x:left,y:171,class:"dk-dvr-speed-tick"},new Date(samples[0].at).toLocaleTimeString());
  make("text",{x:right,y:171,"text-anchor":"end",class:"dk-dvr-speed-tick"},"Now");
  block.append(svg);target.append(block);
 }
 function renderRSSFeeds(target){
  const wrap=el("section","dk-dvr-rss");
  wrap.append(el("h4","","RSS torrent subscriptions"),
   el("p","dk-dvr-muted","Feed URLs must be public HTTP(S) hosts. Automatic magnet downloads are opt-in and only apply to new entries after the first refresh."));
  const addRow=el("div","dk-dvr-rss-add"),url=el("input"),match=el("input");
  url.type="url";url.placeholder="https://example.com/feed.xml";url.maxLength=2048;
  url.setAttribute("aria-label","RSS feed URL");
  match.type="text";match.maxLength=80;match.placeholder="Title contains (optional)";
  match.setAttribute("aria-label","RSS title filter for automatic downloads");
  const autoLabel=el("label","dk-dvr-rss-autodownload"),auto=el("input");
  auto.type="checkbox";autoLabel.append(auto,el("span","","Auto-add new magnets"));
  const add=button("Subscribe",async()=>{
   if(!url.value.trim())return;
   const result=await command("rss-add",{url:url.value.trim(),match:match.value,auto:auto.checked});
   if(result){url.value="";match.value="";auto.checked=false;}
  });
  addRow.append(url,match,autoLabel,add);
  wrap.append(addRow,button("Refresh all feeds",()=>void command("rss-refresh",{}),"dk-dvr-rss-refresh"));
  const feeds=Array.isArray(downloads?.rssFeeds)?downloads.rssFeeds:[];
  if(!feeds.length)wrap.append(el("p","dk-dvr-muted","No RSS feeds yet. Add a feed to follow new releases."));
  for(const feed of feeds){
   const block=el("div","dk-dvr-rss-feed");
   block.append(el("strong","dk-dvr-rss-feed-name",feed.url),
    el("small","",feed.lastPoll?"Checked "+date(feed.lastPoll):"First check pending"));
   if(feed.error)block.append(el("p","dk-dvr-alert",feed.error));
   const controls=el("div","dk-dvr-rss-feed-controls");
   const expression=el("input");expression.type="text";expression.maxLength=80;
   expression.value=feed.match||"";expression.placeholder="Title filter";
   expression.setAttribute("aria-label","Title filter for "+feed.url);
   const enabled=el("input");enabled.type="checkbox";enabled.checked=feed.auto===true;
   const enabledLabel=el("label","dk-dvr-rss-autodownload");enabledLabel.append(enabled,el("span","","Auto-add new magnets"));
   controls.append(expression,enabledLabel,
    button("Save",()=>void command("rss-update",{id:feed.id,match:expression.value,auto:enabled.checked})),
    button("Refresh",()=>void command("rss-refresh",{id:feed.id})),
    button("Remove",()=>void command("rss-remove",{id:feed.id})));
   block.append(controls);
   const itemList=el("div","dk-dvr-rss-items");
   for(const entry of (feed.items||[]).slice(0,30)){
    const line=el("div","dk-dvr-rss-item");
    line.append(el("span","",entry.title));
    if(typeof entry.magnet==="string"&&entry.magnet.startsWith("magnet:"))
     line.append(button("＋ Queue magnet",()=>void command("add",{url:entry.magnet})));
    itemList.append(line);
   }
   if(!itemList.childElementCount)block.append(el("p","dk-dvr-muted","No feed items loaded yet."));
   else block.append(itemList);
   wrap.append(block);
  }
  target.append(wrap);
 }
 function renderNetworkSettings(target){
  const plan=downloads?.network||{p2pSlots:2,videoSlots:2,connections:500,port:0,dht:true,lsd:true,proxyHost:"",proxyPort:0};
  const box=el("div","dk-dvr-settings");
  const number=(label,key,min,max)=>{const wrap=el("label","dk-dvr-schedule-time",label),input=el("input");input.type="number";input.min=String(min);input.max=String(max);input.step="1";input.value=String(plan[key]);wrap.append(input);box.append(wrap);return input;};
  const toggle=(label,key)=>{const wrap=el("label","dk-dvr-schedule-enabled"),input=el("input");input.type="checkbox";input.checked=plan[key]===true;wrap.append(input,el("span","",label));box.append(wrap);return input;};
  const p2p=number("Concurrent torrents","p2pSlots",1,4),video=number("Concurrent video downloads","videoSlots",1,4),connections=number("Connections per torrent","connections",10,500),port=number("First listening port (0 = automatic)","port",0,65531);
  const dht=toggle("Distributed hash table (DHT)","dht"),lsd=toggle("Local peer discovery","lsd");
  const hostLabel=el("label","dk-dvr-schedule-time","SOCKS5 proxy host (optional)"),host=el("input");host.type="text";host.maxLength=253;host.value=plan.proxyHost;hostLabel.append(host);box.append(hostLabel);
  const proxy=number("Proxy port","proxyPort",0,65535);
  box.append(button("Save connection settings",()=>void command("network-settings",{p2pSlots:Number(p2p.value),videoSlots:Number(video.value),connections:Number(connections.value),port:Number(port.value),dht:dht.checked,lsd:lsd.checked,proxyHost:host.value,proxyPort:Number(proxy.value)})));
  target.append(el("h4","","Transfer connection settings"),box,el("p","dk-dvr-muted","Pause all torrents before saving. Settings apply to subsequently started transfers; fixed ports are assigned consecutively to active torrent slots. SOCKS5 is unauthenticated and applies only to P2P, not yt-dlp or RSS. It is not an anonymity guarantee."));
 }
 function paintInspector(){
  if(!inspector)return;
  // Keep user-entered speed/seed settings intact while background status polls.
  if(inspector.contains(document.activeElement)&&document.activeElement.matches("input,select,textarea"))return;
  inspector.replaceChildren();
  const selected=current(),head=el("div","dk-dvr-inspector-head");
  head.append(el("strong","",selected?.name||"Job details"));
  const nav=el("nav","dk-dvr-inspector-tabs");nav.setAttribute("aria-label","DVR details tabs");
  for(const [id,label] of tabs){const b=button(label,()=>{tab=id;paintInspector();});b.dataset.tab=id;b.setAttribute("aria-selected",String(id===tab));nav.append(b);}
  inspector.append(head,nav);const content=el("div","dk-dvr-inspector-body");inspector.append(content);
  if(tab==="feeds"){renderRSSFeeds(content);return;}
  if(tab==="network"){renderNetworkSettings(content);return;}
  if(!selected){
   content.append(el("p","dk-dvr-muted","Select a transfer or recording to inspect details and manage its options."));
   if(tab==="recording")renderSeries(content);
   return;
  }
  const job=selected;
  if(tab==="general"){
   content.append(fieldList([
    ["Name",job.name],["Label",job.kind==="p2p"?job.label||"Unlabeled":"—"],["Source",job.streamOnly?"Temporary torrent":types[job.kind]||job.kind],["Status",job.state],["Progress",Math.round(job.progress)+"%"],
    ["Downloaded",fmtBytes(job.downloaded)],["Size",fmtBytes(job.total)],["Download speed",fmtRate(job.speed)],
    ["Upload speed",job.kind==="p2p"?fmtRate(job.uploadSpeed):"—"],["Added",date(job.added)],
    ["Destination",job.streamOnly?"Temporary app cache (removed when playback ends)":job.output||job.saveFolder||downloads?.folder||tv?.folder||"Not selected"],
    ["Source address",job.kind==="tv"?job.url:job.url||"—"]
   ]));
   if(job.kind!=="tv"){
    if(job.notBefore)content.append(dataField("Next start",date(job.notBefore)));
    if(job.retryCount)content.append(dataField("Automatic retry",job.retryCount+" of 2"));
    if(!job.streamOnly&&["scheduled","queued","paused","failed"].includes(job.state)){
     const row=el("div","dk-dvr-settings dk-dvr-control-line"),when=el("input");when.type="datetime-local";when.setAttribute("aria-label","New start time");
     if(job.notBefore>Date.now()){const local=new Date(job.notBefore);when.value=new Date(local.getTime()-local.getTimezoneOffset()*60000).toISOString().slice(0,16);}
     row.append(when,button("Set start time",()=>{const n=new Date(when.value).getTime();if(!Number.isFinite(n)||n<=Date.now()){showError("Choose a future download start time");return;}void command("reschedule",{id:job.id,notBefore:n});}));content.append(row);
    }
    if(job.playlist&&["complete","failed"].includes(job.state))content.append(execButton("Refresh playlist / download new entries","refresh-playlist",{id:job.id}));
   }
   if(job.kind==="p2p"){content.append(fieldList([["Engine state",job.engineState||"—"],["Transfer error",job.error||"None reported"],["Tracker count",job.trackerCount??"—"],["Incoming connections",job.hasIncoming==null?"—":job.hasIncoming?"Yes":"Not detected"],["Total uploaded",fmtBytes(job.totalUploaded)],["Total downloaded",fmtBytes(job.totalDownloaded)]]));renderP2PSettings(content,job);}
  }else if(tab==="files"){
   if(job.kind==="p2p"){
    if(!Array.isArray(job.files)||!job.files.length)content.append(el("p","dk-dvr-muted","Waiting for torrent file metadata."));
    for(const file of (job.files||[]).slice(0,300)){
     const line=el("div","dk-dvr-file");line.append(el("span","",String(file.path||"File")+" · "+fmtBytes(file.size)));
     const select=el("select","dk-dvr-file-priority");select.setAttribute("aria-label","Priority for "+String(file.path||"file"));
     for(const [value,label] of [[-1,"Unknown"],[0,"Skip"],[1,"Low"],[2,"Priority 2"],[3,"Priority 3"],[4,"Normal"],[5,"Priority 5"],[6,"Priority 6"],[7,"High"]]){const opt=el("option","",label);opt.value=String(value);select.append(opt);}
     select.firstElementChild.disabled=true;select.value=Number.isInteger(file.priority)&&file.priority>=0&&file.priority<=7?String(file.priority):"-1";
     select.disabled=job.state!=="downloading";
     select.addEventListener("change",()=>void command("file-priority",{id:job.id,index:file.index,priority:Number(select.value)}));
     line.append(select);
     if(file.video)line.append(execButton("Select for preview","select-file",{id:job.id,index:file.index}));
     content.append(line);
    }
   }else if(job.playlist){
    const entries=Array.isArray(job.playlistCompleted)?job.playlistCompleted:[];
    content.append(fieldList([["Completed files",entries.length],["Current entry",job.playlistIndex?job.playlistIndex+" / "+(job.playlistCount||"?"):"—"],["Current entry progress",job.state==="downloading"?job.progress.toFixed(1)+"%":"—"],["Playlist folder",job.playlistFolder||"Not created"]]));
    for(const file of entries.slice(-300))content.append(el("div","dk-dvr-file",String(file).split("/").pop()+" · Completed"));
    if(entries.length>300)content.append(el("p","dk-dvr-muted","Showing most recent 300 completed files."));
   }else content.append(fieldList([["Output file",job.output||"Not created"],["Folder",downloads?.folder||tv?.folder||"—"]]));
  }else if(tab==="peers"){
   if(job.kind!=="p2p")content.append(el("p","dk-dvr-muted","Peer information applies to P2P jobs only."));
   else content.append(fieldList([["Connected peers",job.peers||0],["Seeds",job.seeds||0],["Known peers",job.knownPeers??"—"],["Known seeds",job.knownSeeds??"—"],
    ["Upload",fmtRate(job.uploadSpeed)],["Download",fmtRate(job.speed)],["Share ratio",Number(job.ratio||0).toFixed(2)]]));
  }else if(tab==="trackers"){
   if(job.kind!=="p2p")content.append(el("p","dk-dvr-muted","Torrent trackers apply to P2P jobs only."));
   else{
    const active=["downloading","getting-metadata","seeding"].includes(job.state);
    const refresh=button("Refresh trackers",async()=>{
     const result=await command("trackers",{id:job.id});
     if(result){trackers.set(byId(job),result);paintInspector();}
    });refresh.disabled=!active;
    const controls=el("div","dk-dvr-tracker-controls"),input=el("input");
    input.type="url";input.placeholder="https://tracker.example/announce";
    input.maxLength=2048;input.setAttribute("aria-label","New torrent tracker address");
    const add=button("Add tracker",async()=>{
     const result=await command("tracker-add",{id:job.id,url:input.value.trim()});
     if(result){trackers.set(byId(job),result);paintInspector();}
    });add.disabled=!active;
    controls.append(input,add,refresh);content.append(controls);
    const rows=trackers.get(byId(job))?.trackers||[];
    if(!rows.length)content.append(el("p","dk-dvr-muted","No trackers loaded. Use Refresh trackers while the transfer is running."));
    for(const item of rows.slice(0,120)){
     const line=el("div","dk-dvr-tracker-row");
     line.append(dataField(String(item.url||"Tracker"),String(item.message||"")));
     const remove=button("Remove",async()=>{
      const result=await command("tracker-remove",{id:job.id,url:item.url});
      if(result){trackers.set(byId(job),result);paintInspector();}
     });remove.disabled=!active;remove.setAttribute("aria-label","Remove torrent tracker "+String(item.url||""));
     line.append(remove);content.append(line);
    }
   }
  }else if(tab==="recording"){
   if(job.kind==="tv"){
    content.append(fieldList([["Channel",job.name.split(" · ")[0]],["Programme",job.title||"—"],["Start",date(job.start*1000)],
     ["End",date(job.end*1000)],["Duration",fmtTime(job.end-job.start)],["Recording file",job.output||"Not recorded yet"],["State",job.state]]));
    if(["scheduled","recording"].includes(job.state))content.append(button("Cancel scheduled recording",()=>void tvCommand("cancel",job.id)));
   }else content.append(el("p","dk-dvr-muted","Schedule television recordings from Live TV. yt-dlp and P2P jobs run through their own transfer engines."));
   renderSeries(content);
  }else if(tab==="activity"){
   content.append(fieldList([["Status",job.state],["Source",types[job.kind]||job.kind],["Started / scheduled",date(job.added)],
    ["Remaining",fmtTime(job.eta)],["Completed",job.state==="complete"?"Yes":"No"]]));
   if(job.error)content.append(el("p","dk-dvr-alert",job.error));
   else content.append(el("p","dk-dvr-muted","No error reported by this engine."));
   if(job.kind==="p2p")renderSpeedGraph(content,job);
  }
 }
 function paintFooter(){
  if(!footer)return;
  const all=jobs.length,activeCount=jobs.filter(j=>statesActive.has(j.state)).length,tvCount=jobs.filter(j=>j.kind==="tv"&&j.state==="recording").length;
  const down=jobs.reduce((a,j)=>a+(Number(j.speed)||0),0),up=jobs.reduce((a,j)=>a+(Number(j.uploadSpeed)||0),0);
  footer.replaceChildren(el("span","","Jobs "+all+" · Active "+activeCount+" · Recording "+tvCount),
   el("span","","↓ "+fmtRate(down)+"    ↑ "+fmtRate(up)),
   el("span","",(downloads?.engines?.youtube?"yt-dlp ready":"yt-dlp missing")+" · "+(downloads?.engines?.p2p?"P2P ready":"P2P unavailable")));
 }
 async function draw(force=false){
  if(!active())return;
  if(loading){if(force)refreshAgain=true;return;}
  if(!force&&document.hidden)return;
  const seq=++requestId;loading=true;
  try{
   const [nextDownloads,nextTV]=await Promise.allSettled([bridge.dvrCenter("status"),bridge.liveTvDVR("status")]);
   if(!active()||seq!==requestId)return;
   if(nextDownloads.status==="rejected"&&nextTV.status==="rejected")throw Error("Both DVR status services are temporarily unavailable.");
   if(nextDownloads.status==="fulfilled")downloads=nextDownloads.value||{};
   if(nextTV.status==="fulfilled")tv=nextTV.value||{};
   if(nextDownloads.status==="rejected"||nextTV.status==="rejected")showError("One DVR service is temporarily unavailable; showing its last known status.");
   else if(error.startsWith("One DVR service")||error.startsWith("Both DVR status")){error="";notice.hidden=true;}
   jobs=normalizeStatus(downloads,tv);
   if(chosen&&!jobs.some(x=>byId(x)===chosen)){chosen=null;tab="general";}
   if(pendingStreamWatch){
    const pending=jobs.find(x=>x.kind==="p2p"&&x.id===pendingStreamWatch);
    if(nextDownloads.status==="fulfilled"&&(!pending||["failed","cancelled"].includes(pending.state))){
     pendingStreamWatch=null;showError("Temporary torrent could not start.");
    }else if(nextDownloads.status==="fulfilled"&&Array.isArray(pending?.files)&&pending.files.length){
     if(!pending.files.some(file=>file.video)){
      pendingStreamWatch=null;showError("Torrent contains no supported video file.");
     }else if(["downloading","seeding"].includes(pending.state)){
      const id=pendingStreamWatch;pendingStreamWatch=null;
      void bridge.dvrPlay(id).then(()=>close()).catch(showError);
     }
    }
   }
   const newest=jobs.filter(x=>matches(x,filter));
   if(!chosen&&newest.length){chosen=byId(newest.sort((a,b)=>b.added-a.added)[0]);}
   summary.textContent=(downloads?.folder||tv?.folder||"Choose a recording folder");
   paintGroups();paintTable();paintInspector();paintFooter();
  }catch(err){showError(err);}
  finally{loading=false;if(refreshAgain){refreshAgain=false;if(active())queueMicrotask(()=>void draw(true));}}
 }
 function open(){
  init();window.DKLiveTV?.close();
  panel.hidden=false;panel.parentElement.classList.add("dk-dvr-active");
  if(resizeObserver)resizeObserver.observe(panel.parentElement);restoreWindowSize();
  window.dispatchEvent(new Event("dk-live-route-change"));
  clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(active())void draw();},3000);
  void draw(true);
 }
 function close(){
  if(!panel)return;draggingSize=null;pendingStreamWatch=null;refreshAgain=false;clearTimeout(changeTimer);changeTimer=null;clearInterval(refreshTimer);refreshTimer=null;requestId++;panel.hidden=true;
  panel.parentElement.classList.remove("dk-dvr-active");
  window.dispatchEvent(new Event("dk-live-route-change"));
 }
 bridge.onDVRIncoming?.(()=>open());
 bridge.onDVRChanged?.(()=>{if(!active()||changeTimer!==null)return;changeTimer=setTimeout(()=>{changeTimer=null;void draw(true);},250);});
 document.addEventListener("visibilitychange",()=>{if(active()&&!document.hidden)void draw(true);});
 window.DKDVR={open,close};
})();
