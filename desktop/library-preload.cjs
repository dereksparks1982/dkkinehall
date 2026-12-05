"use strict";
/* Add native discovery controls to the ORIGINAL DKStandalone preload.
 * No arbitrary shell, file-write or raw ipcRenderer exposure.
 */
const {contextBridge:libContextBridge,ipcRenderer:libIpc,webUtils:libWebUtils}=require("electron");
const subscribe=(channel,callback)=>{
  if(typeof callback!=="function")return ()=>{};
  const listener=(_event,value)=>callback(value);
  libIpc.on(channel,listener);
  return ()=>libIpc.removeListener(channel,listener);
};
const nativeLibrary=Object.freeze({
  internalPages:true,
  tabletPosture:()=>libIpc.invoke("dk-library:tablet-posture"),
  profileContext:()=>libIpc.sendSync("dk-library:profile-context"),
  profiles:(action,data=null)=>libIpc.invoke("dk-library:profiles",String(action),data),
  viewerRemoteMode:mode=>libIpc.invoke("dk-library:viewer-remote-mode",String(mode)),
  viewerPreview:action=>libIpc.invoke("dk-library:viewer-preview",String(action)),
  publishViewerCatalog:rows=>libIpc.invoke("dk-library:viewer-catalog",rows),
  calendarIcon:(enabled=null)=>libIpc.invoke("dk-library:calendar-icon",enabled===null?null:enabled===true),
  getInterfaceLanguage:fallback=>libIpc.invoke("dk-library:language-get",fallback==="ru"?"ru":"en"),
  setInterfaceLanguage:value=>libIpc.invoke("dk-library:language-set",value==="ru"?"ru":"en"),
  onInterfaceLanguage:callback=>subscribe("dk-library:language-changed",callback),
  metroNowPlaying:(statusOnly=false)=>libIpc.invoke("dk-library:metro-now-playing",statusOnly===true),
  metroAudioVisualiser:(action,value=null)=>libIpc.invoke("dk-library:metro-audio-visualiser",action,value),
  guidePlayer:bounds=>libIpc.invoke("dk-live-tv:guide-player",bounds),
  metroRadioVolume:(station,level)=>libIpc.invoke("dk-library:metro-radio-volume",String(station),level),
  metroRadioPause:(station,paused)=>libIpc.invoke("dk-library:metro-radio-pause",String(station),paused===true),
  metroStopPlaying:()=>libIpc.invoke("dk-library:metro-stop-playing"),
  metroTVPreview:(action,row=null)=>libIpc.invoke("dk-live-tv:metro-preview",String(action),row),
  metroTileMedia:(action,row=null)=>libIpc.invoke("dk-library:metro-tile-media",String(action),row),
  radioWheel:(action,value=null)=>libIpc.invoke("dk-live-tv:radio-wheel",String(action),value),
  liveTvLocalTuners:()=>libIpc.invoke("dk-live-tv:local-tuners"),
  liveTvAtscStatus:()=>libIpc.invoke("dk-live-tv:atsc-status"),
  liveTvAtscRun:(action,device)=>libIpc.invoke("dk-live-tv:atsc-run",String(action),String(device)),
  liveTvAtscCancel:()=>libIpc.invoke("dk-live-tv:atsc-cancel"),
  onLiveTvAtscProgress:callback=>subscribe("dk-live-tv:atsc-progress",callback),
  onLiveTvAtscError:callback=>subscribe("dk-live-tv:atsc-error",callback),
  networkStreamPolicy:(token,policy)=>libIpc.invoke("dk-network:stream-policy",String(token),policy),
  networkStreamStats:token=>libIpc.invoke("dk-network:stream-stats",String(token)),
  liveTvCheck:(url,force=false)=>libIpc.invoke("dk-live-tv:check",String(url),force===true),
  liveTvProgramme:token=>libIpc.invoke("dk-live-tv:programme",String(token)),
  liveTvResumePrompt:(token,instance)=>libIpc.invoke("dk-live-tv:resume-prompt",String(token),String(instance)),
  liveTvPlayed:token=>libIpc.invoke("dk-live-tv:played",String(token)),
  liveTvGuideCache:(action,value=null)=>libIpc.invoke("dk-live-tv:guide-cache",String(action),value),
  liveTvDVR:(action,value=null)=>libIpc.invoke("dk-live-tv:dvr",String(action),value),
  dropStationMedia:(id,files)=>{const paths=[];for(const file of Array.from(files||[]).slice(0,100)){try{const p=libWebUtils.getPathForFile(file);if(p)paths.push(p);}catch(_){}}if(!paths.length)return Promise.reject(Error("Drop local audio or video files"));return libIpc.invoke("dk-live-tv:virtual","drop-station-media",{id:String(id),paths});},
  dropRadioFolder:(network,files)=>{const paths=[];for(const file of Array.from(files||[]).slice(0,100)){try{const p=libWebUtils.getPathForFile(file);if(p)paths.push(p);}catch(_){}}if(!paths.length)return Promise.reject(Error("Drop a local folder or recordings"));return libIpc.invoke("dk-live-tv:virtual","bulk-radio-drop",{network:String(network),paths});},
  virtualTV:(action,value=null)=>libIpc.invoke("dk-live-tv:virtual",String(action),value),
  dvrCenter:(action,value=null)=>libIpc.invoke("dk-dvr:center",String(action),value),
  dvrPlay:id=>libIpc.invoke("dk-dvr:play",String(id)),
  onDVRIncoming:callback=>subscribe("dk-dvr:incoming",callback),
  onDVRChanged:callback=>subscribe("dk-dvr:changed",callback),
  liveTvBuffer:(action,token)=>libIpc.invoke("dk-live-tv:buffer",String(action),String(token)),
  liveTvCatalog:rows=>libIpc.invoke("dk-live-tv:catalog",rows),
  liveTvResource:(url,kind,names=[])=>libIpc.invoke("dk-live-tv:resource",String(url),String(kind),Array.isArray(names)?names.slice(0,300).map(String):[]),
  liveTvDiscover:()=>libIpc.invoke("dk-live-tv:discover"),
  liveTvLineup:host=>libIpc.invoke("dk-live-tv:lineup",String(host)),
  liveTvGrant:id=>libIpc.invoke("dk-live-tv:grant",String(id)),
  liveTvPlay:(kind,value,name,artwork="",alternates=[],headers=null,stayInGuide=false)=>libIpc.invoke("dk-live-tv:play",String(kind),String(value),String(name),String(artwork),Array.isArray(alternates)?alternates.slice(0,2).map(String):[],headers,stayInGuide===true),
  liveTvChannelStep:(token,direction)=>libIpc.invoke("dk-live-tv:channel-step",String(token),direction<0?-1:1),
  liveTvAtscRecord:(action,token,title="")=>libIpc.invoke("dk-live-tv:record-atsc",String(action),String(token),String(title)),
  onLiveTvAtscRecordingEnd:callback=>subscribe("dk-live-tv:atsc-recording-end",callback),
  liveTvAlternate:token=>libIpc.invoke("dk-live-tv:alternate",String(token)),
  onLiveTvPlay:callback=>subscribe("dk-live-tv:play-channel",callback),
  networkDiagnostics:action=>libIpc.invoke("dk-network:diagnostics",String(action)),
  castControl:(action,value)=>libIpc.invoke("dk-network:cast-control",String(action),Number(value)),
  castStart:(id,file,quality="auto")=>{
    let source;if(file?.nativeVirtual===true)source={kind:"native",id:file.nativeId,path:file.nativePath};else{try{source=libWebUtils?.getPathForFile?.(file)||"";}catch(_){} }
    if(!source)return Promise.reject(Error("A selected local file is required"));return libIpc.invoke("dk-network:cast-start",String(id),source,String(quality));
  },
  networkRenderers:()=>libIpc.invoke("dk-network:renderers"),
  networkDiscover:()=>libIpc.invoke("dk-network:discover"),
  networkRegister:value=>libIpc.invoke("dk-network:register",String(value)),
  networkDescription:id=>libIpc.invoke("dk-network:description",String(id)),
  networkBrowse:(id,control,type,objectId,start,query=null)=>libIpc.invoke("dk-network:browse",
    String(id),String(control),String(type),String(objectId),Number(start),query===null?null:String(query)),
  networkGrant:(id,url)=>libIpc.invoke("dk-network:grant",id===null?null:String(id),String(url)),
  networkDASHGrant:(url,language)=>libIpc.invoke("dk-network:dash-grant",String(url),String(language)),
  networkTransferGrant:(url,language)=>libIpc.invoke("dk-network:transfer-grant",String(url),String(language)),
  networkMMSGrant:(url,language)=>libIpc.invoke("dk-network:mms-grant",String(url),String(language)),
  networkRISTGrant:(url,language)=>libIpc.invoke("dk-network:rist-grant",String(url),String(language)),
  networkSRTGrant:(url,language)=>libIpc.invoke("dk-network:srt-grant",String(url),String(language)),
  networkRTMPGrant:(url,language)=>libIpc.invoke("dk-network:rtmp-grant",String(url),String(language)),
  networkRTSPGrant:(url,language,mode)=>libIpc.invoke("dk-network:rtsp-grant",String(url),String(language),String(mode)),
  networkSAPDiscover:()=>libIpc.invoke("dk-network:sap-discover"),
  networkSDPSession:text=>libIpc.invoke("dk-network:sdp-session",String(text)),
  networkDatagramGrant:url=>libIpc.invoke("dk-network:datagram-grant",String(url)),
  networkRelease:token=>libIpc.invoke("dk-network:release",String(token)),
  openRepo:()=>libIpc.invoke("dk-library:open-repo"),
  openSoftworks:()=>libIpc.invoke("dk-library:open-softworks"),
  openRU:()=>libIpc.invoke("dk-library:open-ru"),
  openACP:()=>libIpc.invoke("dk-library:open-acp"),
  recordNavigation:value=>libIpc.invoke("dk-library:record-navigation",value),
  navigateHistory:direction=>libIpc.invoke("dk-library:navigate-history",Number(direction)),
  onRestoreNavigation:callback=>subscribe("dk-library:restore-navigation",callback),
  onNavigationCommand:callback=>subscribe("dk-library:navigation-command",callback),
  requestMaintenance:(action,language)=>libIpc.invoke("dk-library:maintenance-request",String(action),String(language)),
  setMaintenanceStatus:value=>libIpc.invoke("dk-library:maintenance-status",value),
  onMaintenanceRequest:callback=>subscribe("dk-library:maintenance-request",callback),
  onMaintenanceStatus:callback=>subscribe("dk-library:maintenance-status",callback),
  rememberMedia:(file,key)=>{
    if(!file)return Promise.resolve(false);
    let source;
    if(file.nativeVirtual===true)source={kind:"native",id:file.nativeId,path:file.nativePath};
    else{
      let selected="";
      try{selected=libWebUtils?.getPathForFile?.(file)||"";}catch(_){}
      if(!selected)return Promise.resolve(false);
      source={kind:"picked",path:selected};
    }
    return libIpc.invoke("dk-library:remember-media",{
      ...source,name:file.name,size:file.size,modified:file.lastModified
    },String(key));
  },
  restoreMedia:key=>libIpc.invoke("dk-library:restore-media",String(key)),
  forgetMedia:()=>libIpc.invoke("dk-library:forget-media"),
  speechStatus:()=>libIpc.invoke("dk-library:asr-status"),
  speakerStatus:()=>libIpc.invoke("dk-library:speaker-status"),
  cancelSpeech:()=>libIpc.invoke("dk-library:asr-cancel"),
  onSpeechProgress:callback=>subscribe("dk-library:asr-progress",callback),
  exportGeneratedSRT:(content,language)=>libIpc.invoke("dk-library:export-translated-srt",String(content),language==="ru"?"ru":"en",true),
  voiceoverStatus:(pair,profile="default")=>libIpc.invoke("dk-library:voiceover-status",String(pair),String(profile)),
  voiceoverCacheStats:()=>libIpc.invoke("dk-library:voiceover-cache-stats"),
  clearVoiceoverCache:language=>libIpc.invoke("dk-library:voiceover-cache-clear",language==="ru"?"ru":"en"),
  generateVoiceover:(pair,rows,ticket,profile="default",progressive=false,position=0)=>libIpc.invoke("dk-library:voiceover-generate",String(pair),rows,Number(ticket),String(profile),progressive===true,Number(position)),
  prioritizeVoiceover:(ticket,position)=>libIpc.invoke("dk-library:voiceover-priority",Number(ticket),Number(position)),
  discardVoiceover:()=>libIpc.invoke("dk-library:voiceover-discard"),
  voiceoverSource:(ticket,index=null)=>libIpc.invoke("dk-library:voiceover-source",Number(ticket),index===null?null:Number(index)),
  exportVoiceover:(ticket,language)=>libIpc.invoke("dk-library:voiceover-export",Number(ticket),language==="ru"?"ru":"en"),
  onVoiceoverProgress:callback=>subscribe("dk-library:voiceover-progress",callback),
  translationStatus:pair=>libIpc.invoke("dk-library:translation-status",String(pair)),
  translateSubtitles:(pair,lines,ticket)=>libIpc.invoke("dk-library:translate",String(pair),lines,Number(ticket)),
  exportTranslatedSRT:(content,language)=>libIpc.invoke("dk-library:export-translated-srt",String(content),language==="ru"?"ru":"en"),
  cancelTranslation:()=>libIpc.invoke("dk-library:cancel-translation"),
  onTranslationProgress:callback=>subscribe("dk-library:translation-progress",callback),
  jellyfinPower:enabled=>libIpc.invoke("dk-library:jellyfin-power",enabled===true),
  openCinemaLink:url=>libIpc.invoke("dk-library:cinema-link",String(url)),
  metadataRequest:(url,kind)=>libIpc.invoke("dk-library:metadata-request",String(url),String(kind)),
  onLibrarySelection:callback=>subscribe("dk-library:selection",callback),
  requestScan:()=>libIpc.invoke("dk-library:request-scan"),
  onScanRequest:callback=>subscribe("dk-library:scan-request",callback),
  setScanState:value=>libIpc.invoke("dk-library:scan-state",Boolean(value)),
  onScanState:callback=>subscribe("dk-library:scan-state",callback),
  setFullscreen:value=>libIpc.invoke("dk-library:player-fullscreen",Boolean(value)),
  videoWallpaper:action=>libIpc.invoke("dk-library:video-wallpaper",String(action)),
  onFullscreenChanged:callback=>subscribe("dk-library:fullscreen-state",callback),
  nativeLibrary:true,
  importLocalPlaylist:language=>libIpc.invoke("dk-library:import-local-playlist",language==="ru"?"ru":"en"),
  exportLocalPlaylist:files=>{
    const sources=[];
    for(const file of Array.isArray(files)?files.slice(0,256):[]){
      if(file?.nativeVirtual===true){
        sources.push({kind:"native",id:file.nativeId,path:file.nativePath});
      }else{
        let selected="";
        try{selected=libWebUtils?.getPathForFile?.(file)||"";}catch(_){}
        if(selected)sources.push({kind:"picked",path:selected});
      }
    }
    return libIpc.invoke("dk-library:export-local-playlist",sources);
  },
  externalSelection:()=>libIpc.invoke("dk-library:external-selection"),
  onExternalReady:callback=>{
    if(typeof callback!=="function")return ()=>{};
    const listener=()=>callback();
    libIpc.on("dk-library:external-ready",listener);
    return ()=>libIpc.removeListener("dk-library:external-ready",listener);
  },
  openPlayer:id=>libIpc.invoke("dk-library:open-player",String(id)),
  queueLibraryItem:id=>libIpc.invoke("dk-library:queue-item",String(id)),
  showLibrary:category=>libIpc.invoke("dk-library:show-home",typeof category==="string"&&/^(start|home|radio|server|studio-(video|audio|disc|cover|restore))$/.test(category)?category:null),
  showTunedGuide:(token,preserveRadio=false)=>libIpc.invoke("dk-library:show-tuned-guide",String(token||""),preserveRadio===true),
  onOpenTunedGuide:callback=>subscribe("dk-library:open-tuned-guide",callback),
  onOpenHomeSettings:callback=>subscribe("dk-library:open-home-settings",callback),
  onOpenStudio:callback=>subscribe("dk-library:open-studio",callback),
  showPlayer:()=>libIpc.invoke("dk-library:show-player"),
  metroOnDemand:()=>libIpc.invoke("dk-library:metro-on-demand"),
  openSharedSettings:language=>libIpc.invoke("dk-library:settings-open",language==="ru"?"ru":"en"),
  recordingsFolder:()=>libIpc.invoke("dk-library:recordings-folder"),
  screenRecordSources:()=>libIpc.invoke("dk-library:screen-record-sources"),
  screenRecordBegin:(id,format="webm",videoCodec="h264",audioCodec="aac",encoding={})=>libIpc.invoke("dk-library:screen-record-begin",String(id),String(format),String(videoCodec),String(audioCodec),{quality:Number(encoding.quality??0),videoKbps:Number(encoding.videoKbps??0),audioKbps:Number(encoding.audioKbps??0),expectAudio:encoding.expectAudio===true}),
  screenRecordAction:(action,token,chunk=null)=>libIpc.invoke("dk-library:screen-record-action",String(action),String(token),chunk),
  broadcastInspect:()=>libIpc.invoke("dk-library:broadcast-inspect"),
  broadcastReportSave:()=>libIpc.invoke("dk-library:broadcast-report-save"),
  conversionFormats:()=>libIpc.invoke("dk-library:conversion-formats"),
  extractAudio:(format,profile={},id)=>libIpc.invoke("dk-library:extract-audio",String(format),{height:Number(profile.height??0),quality:String(profile.quality??"standard"),bitrate:Number(profile.bitrate??0),batch:profile.batch===true,copy:profile.copy===true,sourceToken:String(profile.sourceToken||""),videoTrack:Number(profile.videoTrack??-1),audioTrack:Number(profile.audioTrack??-1),subtitleTrack:Number(profile.subtitleTrack??-2),timecodeMode:String(profile.timecodeMode??"skip"),customTimecode:String(profile.customTimecode??""),professionalAudioMode:String(profile.professionalAudioMode??"default"),professionalAudioDepth:Number(profile.professionalAudioDepth??24)},String(id)),
  pickConversionSource:()=>libIpc.invoke("dk-library:conversion-pick"),
  studioISOStatus:()=>libIpc.invoke("dk-studio:iso-status"),
  studioISOCancel:()=>libIpc.invoke("dk-studio:iso-cancel"),
  studioISOAction:(action,options={})=>libIpc.invoke("dk-studio:iso-action",String(action),{label:String(options.label||""),expected:String(options.expected||"")}),
  studioPick:multiple=>libIpc.invoke("dk-studio:pick",multiple===true),
  studioRender:(clips,settings,id)=>libIpc.invoke("dk-studio:render",clips,settings,String(id)),
  studioStatus:id=>libIpc.invoke("dk-studio:status",String(id)),
  studioCancel:id=>libIpc.invoke("dk-studio:cancel",String(id)),
  pickEditFiles:mode=>libIpc.invoke("dk-library:edit-pick",String(mode)),
  editMedia:(token,order,opts,id)=>libIpc.invoke("dk-library:edit-media",String(token),order.map(Number),{copy:opts.copy===true,start:Number(opts.start),end:Number(opts.end),height:Number(opts.height),fps:Number(opts.fps)},String(id)),
  conversionStatus:id=>libIpc.invoke("dk-library:conversion-status",String(id)),
  conversionCancel:id=>libIpc.invoke("dk-library:conversion-cancel",String(id)),
  openMediaTool:kind=>libIpc.invoke("dk-library:open-media-tool",String(kind)),
  onOpenMediaTool:callback=>subscribe("dk-library:open-media-tool",callback),
  changeSharedSetting:(id,action,value)=>libIpc.invoke("dk-library:settings-change",String(id),String(action),value),
  onActivatePlayer:callback=>subscribe("dk-library:activate-player",callback),
  onRemoteCommand:callback=>subscribe("dk-library:remote-command",callback),
  luaExtension:(action,data=null)=>libIpc.invoke("dk-library:lua-extension",String(action),data),
  luaPlayerEvent:data=>libIpc.invoke("dk-library:lua-player-event",data),
  remoteReply:(id,result)=>libIpc.invoke("dk-library:remote-reply",String(id),result),
  globalMediaKeys:(action,value=false)=>libIpc.invoke("dk-library:global-media-keys",String(action),value===true),
  librarySources:()=>libIpc.invoke("dk-library:sources"),
  sourceStatuses:()=>libIpc.invoke("dk-library:source-statuses"),
  watchMedia:enabled=>libIpc.invoke("dk-library:watch-media",enabled===true),
  onMediaChanged:callback=>subscribe("dk-library:media-changed",callback),
  addLibrarySource:(kind,language)=>libIpc.invoke("dk-library:add-source",String(kind),String(language)),
  removeLibrarySource:id=>libIpc.invoke("dk-library:remove-source",String(id)),
  discover:(manual,kind=null,full=false,known=[])=>libIpc.invoke("dk-library:discover",Boolean(manual),kind||null,full===true,known),
  cancelScan:()=>libIpc.invoke("dk-library:cancel-scan"),
  scanIssueAction:(action,paths)=>libIpc.invoke("dk-library:scan-issue-action",String(action),paths),
  nativeOpen:(id,filePath)=>libIpc.invoke("dk-library:native-open",
    String(id),String(filePath)),
  readRange:(id,filePath,start,end)=>libIpc.invoke("dk-library:read-range",
    String(id),String(filePath),Number(start),Number(end)),
  localExtras:(id,filePath)=>libIpc.invoke("dk-library:local-extras",String(id),String(filePath)),
  sidecarMetadata:(id,filePath,action,payload=null)=>libIpc.invoke("dk-library:sidecar-metadata",String(id),String(filePath),String(action),payload),
  localCover:(id,filePath,series,kind)=>libIpc.invoke("dk-library:local-cover",
    String(id),String(filePath),Boolean(series),String(kind)),
  playbackAvailability:(id,filePath)=>libIpc.invoke("dk-library:playback-availability",String(id),String(filePath)),
  locateFile:language=>libIpc.invoke("dk-library:locate-file",String(language)),
  checkCatalogPaths:rows=>libIpc.invoke("dk-library:check-catalog-paths",rows),
  duplicateHash:(row,stage)=>libIpc.invoke("dk-library:duplicate-hash",row,stage),
  fileInfo:(id,filePath,expected=null)=>libIpc.invoke("dk-library:file-info",String(id),String(filePath),expected),
  showInFolder:(id,filePath)=>libIpc.invoke("dk-library:show-in-folder",String(id),String(filePath)),
  deleteVideo:(id,filePath,trashOnly=false)=>libIpc.invoke("dk-library:delete-video",
    String(id),String(filePath),trashOnly===true),
  onScanProgress:callback=>{
    if(typeof callback!=="function")return ()=>{};
    const listener=(_event,progress)=>callback(progress);
    libIpc.on("dk-library:scan-progress",listener);
    return ()=>libIpc.removeListener("dk-library:scan-progress",listener);
  }
});
libContextBridge.exposeInMainWorld("DKLibraryBridge",nativeLibrary);
