"use strict";
/* Standalone Chromium preload: narrowly scoped local decoder bridge.
 * Uses Electron's supported webUtils API to obtain the path of an actual
 * user-selected File; never exposes arbitrary file paths or raw IPC.
 */
const {contextBridge,ipcRenderer,webUtils}=require("electron");
const localPath=file=>{
  if(typeof file?.networkToken==="string"&&/^[a-f0-9]{48}$/.test(file.networkToken))return {kind:"network",token:file.networkToken};
  if(typeof file?.dvdToken==="string"&&/^dvd:[a-f0-9]{48}$/.test(file.dvdToken))
    return {kind:"dvd",id:file.dvdToken};
  // Main verifies this discovered file's ID, path and library scope.
  if(file?.nativeVirtual===true)
    return {kind:"native",id:file.nativeId,path:file.nativePath};
  try {return typeof webUtils?.getPathForFile==="function"?
    webUtils.getPathForFile(file)||"":"";}
  catch(_){return "";}
};
contextBridge.exposeInMainWorld("DKCodecBridge",{
  status:()=>ipcRenderer.invoke("dk-codec:status"),
  broadcastStart:(file,options)=>{const name=localPath(file);if(!name||typeof name==="object"&&name.kind!=="native")return Promise.reject(Error("Select a local media file"));return ipcRenderer.invoke("dk-codec:broadcast-start",name,{protocol:options?.protocol,host:options?.host,port:Number(options?.port),route:String(options?.route||"/kinehall"),offset:Number(options?.offset),audioIndex:Number(options?.audioIndex)});},
  broadcastChannelCreate:(file,options,extra=[])=>{const name=localPath(file);if(!name||typeof name==="object"&&name.kind!=="native")return Promise.reject(Error("Select a local media file"));if(!Array.isArray(extra))return Promise.reject(Error("Invalid broadcast playlist"));const files=extra.map(localPath);if(files.some(p=>!p||typeof p==="object"&&p.kind!=="native"))return Promise.reject(Error("Select local media files"));return ipcRenderer.invoke("dk-codec:broadcast-channel-create",name,{name:String(options?.name||""),protocol:options?.protocol,host:String(options?.host||""),port:Number(options?.port),route:String(options?.route||"/kinehall"),offset:Number(options?.offset),audioIndex:Number(options?.audioIndex),startAt:Number(options?.startAt),stopAt:Number(options?.stopAt),repeatDays:Number(options?.repeatDays)},files);},
  broadcastChannelList:()=>ipcRenderer.invoke("dk-codec:broadcast-channel-list"),
  broadcastChannelAction:(id,action)=>ipcRenderer.invoke("dk-codec:broadcast-channel-action",String(id),String(action)),
  broadcastStatus:()=>ipcRenderer.invoke("dk-codec:broadcast-status"),
  broadcastStop:()=>ipcRenderer.invoke("dk-codec:broadcast-stop"),
  displayHDRDiagnostics:()=>ipcRenderer.invoke("dk-codec:display-hdr"),
  digitalAudioDiagnostics:()=>ipcRenderer.invoke("dk-codec:digital-audio"),
  digitalDevices:()=>ipcRenderer.invoke("dk-codec:digital-devices"),
  digitalRoute:(device,codec)=>ipcRenderer.invoke("dk-codec:digital-route",String(device),String(codec)),
  digitalStart:(file,device,index,position)=>{const name=localPath(file);if(!name||typeof name==="object"&&name.kind!=="native")return Promise.reject(Error("A local file must be selected"));return ipcRenderer.invoke("dk-codec:digital-start",name,String(device),Number(index),Number(position));},
  digitalSync:(id,position,paused,forced=false)=>ipcRenderer.invoke("dk-codec:digital-sync",String(id),Number(position),paused===true,forced===true),
  digitalStop:id=>ipcRenderer.invoke("dk-codec:digital-stop",String(id)),
  selectDVD:(kind,title,chapter,angle,language)=>ipcRenderer.invoke("dk-codec:dvd-select",
    kind,Number(title),Number(chapter),Number(angle),language==="ru"?"ru":"en"),
  exportDisc:(id,language)=>ipcRenderer.invoke("dk-codec:disc-export",String(id),language==="ru"?"ru":"en"),
  ripAudioCD:(id,language)=>ipcRenderer.invoke("dk-codec:cd-rip",String(id),language==="ru"?"ru":"en"),
  dvdVM:(id,action,x=null,y=null)=>ipcRenderer.invoke("dk-codec:dvd-vm",String(id),{action:String(action),x,y}),
  dvdMenuList:id=>ipcRenderer.invoke("dk-codec:dvd-menu-list",String(id)),
  previewDVDMenu:(id,menu,language)=>ipcRenderer.invoke("dk-codec:dvd-menu-preview",String(id),{lu:Number(menu.lu),vts:Number(menu.vts),pgc:Number(menu.pgc),pg:Number(menu.pg)},language==="ru"?"ru":"en"),
  blurayCapabilities:id=>ipcRenderer.invoke("dk-codec:bluray-capabilities",String(id)),
  blurayDirectory:id=>ipcRenderer.invoke("dk-codec:bluray-directory",String(id)),
  changeBluray:(id,playlist,chapter=1,angle=1)=>ipcRenderer.invoke("dk-codec:bluray-change",String(id),Number(playlist),Number(chapter),Number(angle)),
  changeDVD:(id,title,chapter,angle)=>ipcRenderer.invoke("dk-codec:dvd-change",String(id),Number(title),Number(chapter),Number(angle)),
  exportVideo:language=>ipcRenderer.invoke("dk-codec:export",language==="ru"?"ru":"en"),
  commercialCandidates:file=>{const name=localPath(file);if(!name)return Promise.reject(Error("Select a local video"));return ipcRenderer.invoke("dk-codec:commercial-candidates",name);},
  previewFrame:(file,seconds)=>{const name=localPath(file);if(!name)return Promise.resolve(null);return ipcRenderer.invoke("dk-codec:preview-frame",name,Number(seconds));},
  cancelPreview:()=>ipcRenderer.invoke("dk-codec:preview-cancel"),
  probe:file=>{
    const name=localPath(file);
    if(!name)return Promise.reject(new Error("A local file must be selected"));
    return ipcRenderer.invoke("dk-codec:probe",name);
  },
  sidecarSubtitle:file=>{
    const name=localPath(file);
    if(!name)return Promise.reject(Error("Select a local video"));
    return ipcRenderer.invoke("dk-codec:sidecar-subtitle",name);
  },
  adjacentFrame:(file,position,direction)=>{
    const name=localPath(file);
    if(!name)return Promise.reject(new Error("A local file must be selected"));
    return ipcRenderer.invoke("dk-codec:adjacent-frame",name,Number(position),Number(direction));
  },
  streamStatus:token=>ipcRenderer.invoke("dk-codec:stream-status",String(token)),
  start:(file,offset,format="auto",audioIndex=0,frameStep=false,deinterlace="off",smoothing="off",subtitleIndex=-1,hardwareEnabled=true,hdrMode="off",restorationMode="off",spatialOptions=null,audioAdvanceMs=0,styledOptions=null,videoIndex=0)=>{
    const name=localPath(file);
    if(!name)return Promise.reject(new Error("A local file must be selected"));
    return ipcRenderer.invoke("dk-codec:start",name,Number(offset)||0,
      ["mp4","webm"].includes(format)?format:"auto",
      Number.isInteger(audioIndex)?audioIndex:0,frameStep===true,["auto","on"].includes(deinterlace)?deinterlace:"off",
      ["auto","23.976","24","25","29.97","30","50","59.94","60","120"].includes(smoothing)?smoothing:"off",Number.isInteger(subtitleIndex)?subtitleIndex:-1,hardwareEnabled!==false,["off","auto","hable","mobius","reinhard","gamma","linear","clip","hdr-full","sdr709-limited","sdr709-full"].includes(hdrMode)?hdrMode:"off",["off","denoise-light","denoise-strong","deband","archive"].includes(restorationMode)?restorationMode:"off",spatialOptions?{mode:String(spatialOptions.mode),yaw:Number(spatialOptions.yaw),pitch:Number(spatialOptions.pitch),fov:Number(spatialOptions.fov)}:null,Math.max(0,Math.min(5000,Math.round(Number(audioAdvanceMs)||0))),styledOptions?{delay:Number(styledOptions.delay),rate:Number(styledOptions.rate),teletextPage:typeof styledOptions.teletextPage==="string"?styledOptions.teletextPage:undefined,external:styledOptions.external?localPath(styledOptions.external):null}:null,
      Number.isInteger(videoIndex)&&videoIndex>=0&&videoIndex<16?videoIndex:0);
  },
  identifySpeakers:(file,audioIndex,ticket)=>{
    const name=localPath(file);
    if(!name)return Promise.reject(new Error("A local file must be selected"));
    return ipcRenderer.invoke("dk-library:speaker-identify",name,Number(audioIndex),Number(ticket));
  },
  recognizeSpeech:(file,language,audioIndex,ticket)=>{
    const name=localPath(file);
    if(!name)return Promise.reject(new Error("A local file must be selected"));
    return ipcRenderer.invoke("dk-library:asr-generate",name,String(language),Number(audioIndex),Number(ticket));
  },
  subtitleVtt:(file,index,page="subtitle")=>{
    const name=localPath(file);
    if(!name)return Promise.reject(new Error("A local file must be selected"));
    return ipcRenderer.invoke("dk-codec:subtitle-vtt",name,Number(index),page);
  },
  stop:()=>ipcRenderer.invoke("dk-codec:stop")
});
