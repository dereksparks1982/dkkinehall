(() => {
  "use strict";
  if(window.DKLibraryBridge?.internalPages&&!window.DKProfile){document.body.textContent="No viewing profile selected. Reopen DK Media Window.";return;}
  const byId = id => document.getElementById(id);
  const media = byId("media");
  // Follow the actual lower action dimensions, including changes in dock width.
  if(window.DKLibraryBridge?.internalPages&&typeof ResizeObserver==="function"){
    const reference=byId("selectFolder");
    if(reference){const syncActionSize=()=>{const {width,height}=reference.getBoundingClientRect();if(width>0&&height>0){document.documentElement.style.setProperty("--dk-folder-action-width",width+"px");document.documentElement.style.setProperty("--dk-folder-action-height",height+"px");}};const observer=new ResizeObserver(syncActionSize);observer.observe(reference);syncActionSize();}
  }

  let translationRun=0,translationBusy=false,translationReady=false,translationOriginals=null;
  let translationSession=null;
  let resetVoiceover=()=>{},refreshVoiceover=()=>{},voiceoverOriginalFactor=()=>1,voiceoverCenterFactor=()=>null,updateVoiceoverGain=()=>{};
  let nextCountdown=null;
  let refreshSegmentSkip=()=>{};
  let deferStartup=Boolean(window.DKLibraryBridge?.internalPages&&new URLSearchParams(location.search).get("settingsOnly")==="1");
  let mkvAudio = null;
  let externalAudioControl = null; // Optional, independent audio slave.
  let userMuted = false;
  const screen = byId("screen");
  const pgsCanvas = byId("pgsOverlay");
  const queueView = byId("queue");
  const store = {
    resume: (window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"),
    volume: "dkmedia.web.volume.v2",
    lastMedia: (window.DKProfile?.key("dkmedia.web.last-media.v1")||"dkmedia.web.last-media.v1"),
    subtitlePreference: (window.DKProfile?.key("dkmedia.web.subtitle-preference.v1")||"dkmedia.web.subtitle-preference.v1"),
    subtitleDelays: (window.DKProfile?.key("dkmedia.web.subtitle-delays.v1")||"dkmedia.web.subtitle-delays.v1"),
    audioPreferences: (window.DKProfile?.key("dkmedia.web.audio-preferences.v1")||"dkmedia.web.audio-preferences.v1"),
    embeddedSubtitlePreferences: (window.DKProfile?.key("dkmedia.web.mkv-subtitle-preferences.v1")||"dkmedia.web.mkv-subtitle-preferences.v1"),
    folderName: "dkmedia.web.folder-name.v1",
    playbackSettings: "dkmedia.web.playback-settings.v1",
    queueOrder: (window.DKProfile?.key("dk-kinehall.queue-order.v1")||"dk-kinehall.queue-order.v1"),
    queueSequence: (window.DKProfile?.key("dk-kinehall.queue-sequence.v1")||"dk-kinehall.queue-sequence.v1")
  };
  const read = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value === null ? fallback : value;
    } catch (_) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (_) { /* Playback still works if storage is unavailable. */ }
  };
  const resumeData = read(store.resume, {});
  const state = {
    queue: [], current: -1,
    resume: resumeData && typeof resumeData === "object" && !Array.isArray(resumeData) ? resumeData : {},
    subtitleObject: null, subtitleNode: null, nativeSubtitle: null,
    lastResumeSave: 0,
    subtitleEpoch: 0, mkvSubtitleAbort: null, mkvSubtitlePending: false,
    activeEmbeddedTrack: null,
    activePgsTrack: null, pgsEvents: null, pgsLastFrame: null, subtitleRenderer: null,
    restoreHandle: null, pendingPickerMode: "open", stopped: false,
    folderHandle: null, folderScanVersion: 0, folderName: read("dkmedia.web.folder-name.v1", ""),
    audioPreferences: (() => {
      const saved = read(store.audioPreferences, {});
      return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    })(),
    embeddedSubtitlePreferences: (() => {
      const saved = read(store.embeddedSubtitlePreferences,{});
      return saved && typeof saved==="object" && !Array.isArray(saved)?saved:{};
    })(),
    subtitlePreference: (() => {
      const pref = read(store.subtitlePreference, {mode: "off"});
      return pref && pref.mode === "track" ? {
        mode: "track", label: String(pref.label || "").slice(0, 200),
        language: String(pref.language || "").slice(0, 32)
      } : {mode: "off"};
    })()
  };
  window.addEventListener("storage",event=>{if(event.key===(window.DKProfile?.key("dkmedia.web.resume.v1")||"dkmedia.web.resume.v1"))state.resume=read(store.resume,{});if(event.key==="dk-kinehall.library-reset.v1"){state.resume=read(store.resume,{});try{const reset=JSON.parse(event.newValue||"{}"),ids=new Set(reset.ids||[]);for(const item of state.queue){if(reset.kind==="all"||ids.has(item.libraryId)||ids.has(item.file?.nativeId)){delete state.resume[item.key];item.watchPending=0;item.historyReady=false;item.historyResumeTarget=0;item.libraryId=null;}}}catch(_){}}});
  const validPlaybackFormats = ["auto","original","mp4","webm"];
  const savedPlayback = read(store.playbackSettings, {});
  const playbackSettings = {
    format: validPlaybackFormats.includes(savedPlayback?.format) ? savedPlayback.format : "auto",
    hardware: savedPlayback?.hardware !== false,
    remember: savedPlayback?.remember !== false,
    removeWatched: savedPlayback?.removeWatched !== false,
    continuousAudio: savedPlayback?.continuousAudio === true
  };
  const deinterlaceKey="dk-kinehall.deinterlace.v1";
  const standaloneDeinterlace=Boolean(window.DKLibraryBridge?.internalPages&&window.DKCodecBridge?.probe);
  const savedDeinterlace=standaloneDeinterlace?read(deinterlaceKey,"off"):"off";
  let deinterlacePreference=["off","auto","on","auto-bob","on-bob","on-yadif","on-yadif-bob","on-bob-tff","on-bob-bff"].includes(savedDeinterlace)?savedDeinterlace:"off";
  const smoothingKey="dk-kinehall.smoothing.v1";
  const savedSmoothing=standaloneDeinterlace?read(smoothingKey,"off"):"off";
  let smoothingPreference=["off","auto","23.976","24","25","29.97","30","50","59.94","60","120"].includes(savedSmoothing)?savedSmoothing:"off";
  const hdrKey="dk-kinehall.hdr-tonemap.v1",hdrModes=["off","auto","hable","mobius","reinhard","gamma","linear","clip","hdr-full","sdr709-limited","sdr709-full"];
  const savedHdr=standaloneDeinterlace?read(hdrKey,"off"):"off";
  let hdrPreference=hdrModes.includes(savedHdr)?savedHdr:"off";
  const restorationKey="dk-kinehall.video-restoration.v1",restorationModes=["off","denoise-light","denoise-strong","deband","archive"];
  const savedRestoration=standaloneDeinterlace?read(restorationKey,"off"):"off";
  let restorationPreference=restorationModes.includes(savedRestoration)?savedRestoration:"off";
  const spatialKey="dk-kinehall.spatial-video.v1",spatialModes=["off","360","360-live","sbs-left","sbs-right","sbs-anaglyph","tb-left","tb-right","tb-anaglyph"];
  const spatialSaved=standaloneDeinterlace?read(spatialKey,{}):{};
  const spatialBound=(n,min,max,fallback)=>typeof n==="number"&&Number.isFinite(n)?Math.round(Math.min(max,Math.max(min,n))):fallback;
  let spatialPreference={mode:spatialModes.includes(spatialSaved?.mode)?spatialSaved.mode:"off",yaw:spatialBound(spatialSaved?.yaw,-180,180,0),pitch:spatialBound(spatialSaved?.pitch,-85,85,0),fov:spatialBound(spatialSaved?.fov,40,120,90)};
  let reapplyCurrentFormat = null, sharedSettingsEditing=false, refreshLiveSpatial=()=>{};
  const playbackFormatInput = byId("playbackFormat");
  if(window.DKCodecBridge?.exportVideo){
    const button=document.createElement("button");
    button.type="button";button.className="btn ghost";button.id="nativeExportVideo";
    const language=()=>byId("languageSelect").value==="ru"?"ru":"en";
    const refresh=()=>{button.textContent=window.DKLocale?.pair("Convert video…","Конвертировать видео…")||"Convert video…";};
    button.addEventListener("click",()=>{void window.DKCodecBridge.exportVideo(language()).catch(()=>{});});
    byId("playbackFormatNote").after(button);
    byId("languageSelect").addEventListener("change",()=>queueMicrotask(refresh));refresh();
  }
  const hardwareInput = byId("playbackHardware");
  const rememberInput = byId("playbackRemember");
  const removeWatchedInput = byId("removeWatched");
  playbackFormatInput.value = playbackSettings.format;
  hardwareInput.checked = playbackSettings.hardware;
  rememberInput.checked = playbackSettings.remember;
  removeWatchedInput.checked = playbackSettings.removeWatched;
  const continuousAudioInput=document.createElement("input");
  continuousAudioInput.type="checkbox";continuousAudioInput.id="dkContinuousAudio";
  continuousAudioInput.checked=playbackSettings.continuousAudio;
  const continuousAudioLabel=document.createElement("label"),continuousAudioText=document.createTextNode("");
  continuousAudioLabel.append(continuousAudioInput,continuousAudioText);
  removeWatchedInput.closest("label").after(continuousAudioLabel);
  const refreshContinuousAudioLabel=()=>{
    continuousAudioText.textContent=byId("languageSelect").value==="ru"?
      " Непрерывное воспроизведение музыки (предзагрузка, без отсчёта)":" Continuous music playback (preloaded handoff, no countdown)";
  };
  byId("languageSelect").addEventListener("change",refreshContinuousAudioLabel);
  refreshContinuousAudioLabel();
  const updatePlaybackSettings = event => {
    const formatChanged = event?.target === playbackFormatInput;
    playbackSettings.format = playbackFormatInput.value;
    playbackSettings.hardware = hardwareInput.checked;
    playbackSettings.remember = rememberInput.checked;
    playbackSettings.removeWatched = removeWatchedInput.checked;
    playbackSettings.continuousAudio = continuousAudioInput.checked;
    if(!playbackSettings.continuousAudio)resetSeamlessAudio();
    try {
      if (playbackSettings.remember) write(store.playbackSettings, playbackSettings);
      else localStorage.removeItem(store.playbackSettings);
    } catch (_) {}
    byId("playbackFormatNote").textContent = playbackSettings.format === "original"
      ? "Original mode skips conversion and keeps the local source unchanged."
      : "Supported MKV files can be remuxed without re-encoding. Full transcoding and GPU switching are not installed.";
    if (formatChanged && reapplyCurrentFormat && !sharedSettingsEditing) reapplyCurrentFormat();
  };
  for (const control of [playbackFormatInput,hardwareInput,rememberInput,removeWatchedInput,continuousAudioInput])
    control.addEventListener("change",updatePlaybackSettings);
  const current = () => state.queue[state.current] || null;
  let saveLocalPlaylist=()=>{};
  let refreshReplayGain=()=>{};
  // Additive viewer-presence guard. The original queue, decoder and
  // completed-media accounting remain authoritative.
  const episodeFlow=window.DKEpisodeContinuity?.create(10)||null;
  const queuedEpisode=item=>{
    if(!item||item.kind!=="file")return null;
    const parsed=window.DKMediaMetadata?.parseFilename(item.metadataFilename||item.name||"");
    return parsed?.type==="episode"?{
      kind:"tv",series:parsed.series,season:parsed.season,episode:parsed.episode
    }:null;
  };
  let watchCheckinPending=null,watchCheckinTimer=null;
  const clearWatchCheckin=()=>{
    watchCheckinPending=null;
    if(watchCheckinTimer!==null){clearInterval(watchCheckinTimer);watchCheckinTimer=null;}
    byId("dkStillWatching")?.remove();
  };
  const showWatchCheckin=()=>{
    const item=watchCheckinPending;
    if(!item||current()!==item||state.stopped||media.paused||media.ended||
       byId("dkStillWatching"))return;
    watchCheckinPending=null;
    const overlay=document.createElement("div");
    overlay.id="dkStillWatching";overlay.className="dk-next-countdown";
    overlay.innerHTML='<div class="dk-next-card" role="dialog" aria-modal="false" aria-label="Are you still watching?"><strong>Are you still watching?</strong><span class="dk-next-title"></span><progress max="30" value="30"></progress><span class="dk-next-clock" role="status" aria-live="polite"></span><div class="dk-next-actions"><button type="button" class="btn primary" data-still-yes>Yes, keep watching</button><button type="button" class="btn" data-still-stop>Stop now</button></div></div>';
    const parsed=queuedEpisode(item);
    overlay.querySelector(".dk-next-title").textContent=parsed?
      parsed.series+" · S"+String(parsed.season).padStart(2,"0")+
      "E"+String(parsed.episode).padStart(2,"0"):item.name||"";
    const done=stop=>{
      if(!overlay.isConnected)return;
      clearWatchCheckin();
      episodeFlow?.reset();
      if(stop&&current()===item&&!state.stopped){
        // The existing Stop control saves the local library resume position.
        byId("stop").click();
        status("Stopped after 30 seconds without a viewer response.");
      }
    };
    overlay.querySelector("[data-still-yes]").addEventListener("click",()=>done(false));
    overlay.querySelector("[data-still-stop]").addEventListener("click",()=>done(true));
    overlay.addEventListener("click",e=>e.stopPropagation());
    overlay.addEventListener("dblclick",e=>e.stopPropagation());
    screen.append(overlay);
    const deadline=Date.now()+30000;
    const tick=()=>{
      if(current()!==item||state.stopped||media.ended){clearWatchCheckin();return;}
      const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      if(!left){done(true);return;}
      overlay.querySelector("progress").value=left;
      overlay.querySelector(".dk-next-clock").textContent=
        "Confirm within "+left+" seconds or playback stops";
    };
    watchCheckinTimer=setInterval(tick,100);
    tick();
  };
  const requestWatchCheckin=item=>{
    clearWatchCheckin();
    watchCheckinPending=item;
    showWatchCheckin();
  };
  media.addEventListener("playing",showWatchCheckin);
  let recommendationEpoch=0;
  const cancelNextCountdown=()=>{
    recommendationEpoch++;
    const recommendation=byId("dkEndRecommendation");if(recommendation){if(recommendation.dataset.artUrl)URL.revokeObjectURL(recommendation.dataset.artUrl);recommendation.remove();}
    if(nextCountdown){clearInterval(nextCountdown.timer);nextCountdown=null;}
    const overlay=byId("dkNextCountdown");if(overlay)overlay.hidden=true;
  };
  function continuousAudioPair(from,to,format){
  const localAudio=item=>Boolean(item?.kind==="file"&&item.audio&&item.file&&!item.file.dvdToken&&/\.(mp3|wav|flac|ogg|oga|opus|m4a|aac)$/i.test(item.name||""));
  return Boolean(from!==to&&localAudio(from)&&localAudio(to)&&["auto","original"].includes(format));
}
  // A resumed track or a different effective audio route cannot use the
  // temporary unprocessed decoder without changing audible playback.
  function continuousAudioResume(item,resume){
    const offset=Number.isFinite(item?.libraryResumeOverride)?item.libraryResumeOverride:Number(resume?.[item?.key]||0);
    return Number.isFinite(offset)&&offset>0;
  }
  // Keep a second local audio decoder warmed for the next compatible track.
  // The primary media element and its queue, subtitle and video handling stay
  // untouched. Incompatible tracks retain the existing no-countdown fallback.
  let seamlessWarm=null,seamlessHandoff=null,seamlessDeadline=null;
  let seamlessGain=()=>1,seamlessAllowed=()=>true,seamlessRestore=()=>{};
  const disposeSeamlessAudio=entry=>{
    if(!entry?.audio)return;
    const audio=entry.audio;
    audio.pause();audio.removeAttribute("src");audio.load();
  };
  const resetSeamlessAudio=()=>{
    clearTimeout(seamlessDeadline);seamlessDeadline=null;
    if(seamlessWarm){disposeSeamlessAudio(seamlessWarm);seamlessWarm=null;}
    if(seamlessHandoff){disposeSeamlessAudio(seamlessHandoff);seamlessHandoff=null;seamlessRestore();}
  };
  const warmContinuousAudio=()=>{
    const from=current(),next=state.queue[state.current+1]||(playbackOrder.loop==="all"?state.queue[0]:null);
    const eligible=playbackSettings.continuousAudio&&!state.stopped&&!media.paused&&!media.seeking&&
      !activeAB()&&playbackOrder.loop!=="one"&&media.playbackRate===1&&seamlessAllowed()&&
      continuousAudioPair(from,next,playbackSettings.format)&&typeof next.src==="string"&&!!next.src&&!continuousAudioResume(next,state.resume)&&
      seamlessAllowed(from,next)&&!codecPlayback?.isActive(from);
    if(!eligible){
      if(seamlessWarm){disposeSeamlessAudio(seamlessWarm);seamlessWarm=null;}
      return;
    }
    const remaining=Number(media.duration)-Number(media.currentTime);
    if(!Number.isFinite(remaining)||remaining<0||remaining>20){if(seamlessWarm){disposeSeamlessAudio(seamlessWarm);seamlessWarm=null;}return;}
    if(seamlessWarm?.from===from&&seamlessWarm?.next===next&&seamlessWarm.source===next.src){
      // A failed warm decoder must not be repeatedly reopened on every timeupdate.
      return;
    }
    if(seamlessWarm)disposeSeamlessAudio(seamlessWarm);
    const audio=new Audio();audio.preload="auto";audio.volume=seamlessGain();
    const entry={from,next,audio,source:next.src};
    seamlessWarm=entry;
    audio.addEventListener("error",()=>{entry.failed=true;},{once:true});
    try{audio.src=next.src;audio.load();}catch(_){entry.failed=true;}
  };
  const startSeamlessHandoff=(from,next)=>{
    const entry=seamlessWarm;
    if(!entry||entry.from!==from||entry.next!==next||entry.failed||entry.audio.readyState<3||
       entry.source!==next.src||entry.audio.ended||entry.audio.seeking||continuousAudioResume(next,state.resume)||
       !seamlessAllowed(from,next)||media.playbackRate!==1||!playbackSettings.continuousAudio)return false;
    seamlessWarm=null;
    seamlessHandoff={next,audio:entry.audio,source:entry.source,synchronized:false,started:false};
    clearTimeout(seamlessDeadline);seamlessDeadline=setTimeout(()=>{if(seamlessHandoff?.audio===entry.audio)resetSeamlessAudio();},8000);
    entry.audio.addEventListener("ended",()=>{if(seamlessHandoff?.audio===entry.audio)resetSeamlessAudio();},{once:true});
    entry.audio.addEventListener("error",()=>{if(seamlessHandoff?.audio===entry.audio)resetSeamlessAudio();},{once:true});
    entry.audio.addEventListener("playing",()=>{if(seamlessHandoff?.audio===entry.audio)queueMicrotask(finishSeamlessHandoff);},{once:true});
    entry.audio.volume=seamlessGain();
    try{
      const result=entry.audio.play();
      if(result?.catch)result.catch(()=>{if(seamlessHandoff?.audio===entry.audio)resetSeamlessAudio();});
    }catch(_){resetSeamlessAudio();return false;}
    return true;
  };
  const finishSeamlessHandoff=()=>{
    const handoff=seamlessHandoff;
    if(!handoff||handoff.next!==current()||state.stopped)return;
    if(!seamlessAllowed(handoff.next,handoff.next)||handoff.next.historyResumeTarget>0||handoff.next.src!==handoff.source){resetSeamlessAudio();return;}
    if(media.currentSrc!==handoff.audio.currentSrc||!media.currentSrc||media.paused||media.seeking||media.readyState<3||handoff.audio.paused)return;
    handoff.started=true;
    if(Number.isFinite(handoff.audio.duration)&&handoff.audio.duration-handoff.audio.currentTime<.05){resetSeamlessAudio();return;}
    if(!handoff.synchronized){
      handoff.synchronized=true;
      const position=Number(handoff.audio.currentTime);
      if(Number.isFinite(position)&&Math.abs(position-Number(media.currentTime))>.08){
        try{media.currentTime=Math.min(position,Number.isFinite(media.duration)?Math.max(0,media.duration-.05):position);return;}
        catch(_){}
      }
    }
    clearTimeout(seamlessDeadline);seamlessDeadline=null;
    seamlessHandoff=null;
    disposeSeamlessAudio(handoff);
    seamlessRestore();
  };
  for(const event of ["playing","seeked","canplay","timeupdate"])media.addEventListener(event,()=>{if(seamlessHandoff)queueMicrotask(finishSeamlessHandoff);});
  media.addEventListener("ratechange",()=>{if(media.playbackRate!==1)resetSeamlessAudio();});
  media.addEventListener("error",()=>{if(seamlessHandoff)resetSeamlessAudio();});
  media.addEventListener("pause",()=>{
    const handoff=seamlessHandoff;
    if(handoff?.started&&handoff.next===current()&&media.paused&&media.currentSrc===handoff.audio.currentSrc)resetSeamlessAudio();
  });
  const scheduleNextCountdown=(item,completed=null)=>{
    if(!item)return;
    if(playbackSettings.continuousAudio&&continuousAudioPair(completed,item,playbackSettings.format)){
      const index=state.queue.indexOf(item);
      if(index>=0){startSeamlessHandoff(completed,item);cancelNextCountdown();load(index,true);}
      return;
    }
    if(!window.DKLibraryBridge?.internalPages){load(state.queue.indexOf(item),true);return;}
    const fromEpisode=queuedEpisode(completed),toEpisode=queuedEpisode(item);
    const automaticEpisode=!!window.DKEpisodeContinuity?.sequential(fromEpisode,toEpisode);
    const startQueuedNext=automatic=>{
      const index=state.queue.indexOf(item);
      if(index<0){cancelNextCountdown();return;}
      cancelNextCountdown();
      if(!automatic)episodeFlow?.reset();
      load(index,true);
      if(automaticEpisode&&automatic){
        const result=episodeFlow.acceptAutomatic(fromEpisode,toEpisode);
        if(result.checkin)requestWatchCheckin(item);
      }else if(automatic&&!automaticEpisode){
        episodeFlow?.reset();
      }
    };
    cancelNextCountdown();
    let overlay=byId("dkNextCountdown");
    if(!overlay){
      overlay=document.createElement("div");overlay.id="dkNextCountdown";overlay.className="dk-next-countdown";overlay.hidden=true;
      overlay.innerHTML='<div class="dk-next-card"><strong>Up Next</strong><span class="dk-next-title"></span><span class="dk-next-clock" role="status" aria-live="polite"></span><div class="dk-next-actions"><button type="button" class="btn primary" data-next-play>Play now</button><button type="button" class="btn" data-next-cancel>Cancel</button></div></div>';
      screen.append(overlay);
      overlay.querySelector("[data-next-play]").addEventListener("click",()=>{
        const pending=nextCountdown;if(!pending?.playNow)return;
        pending.playNow();
      });
      overlay.querySelector("[data-next-cancel]").addEventListener("click",cancelNextCountdown);
      overlay.addEventListener("dblclick",e=>e.stopPropagation());
    }
    const parsed=window.DKMediaMetadata?.parseFilename(item.metadataFilename||item.name);
    overlay.querySelector(".dk-next-title").textContent=parsed?.type==="episode"?parsed.series+" · S"+String(parsed.season).padStart(2,"0")+"E"+String(parsed.episode).padStart(2,"0"):parsed?.title||item.name;
    const clock=overlay.querySelector(".dk-next-clock"),deadline=Date.now()+(automaticEpisode?10000:5000);
    const tick=()=>{
      if(!nextCountdown||nextCountdown.item!==item)return;
      const index=state.queue.indexOf(item);
      if(index<0){cancelNextCountdown();return;}
      const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      if(!remaining){startQueuedNext(true);return;}
      clock.textContent=(window.DKLocale?.get()==="ru"?"Начало через ":"Starting in ")+remaining+(window.DKLocale?.get()==="ru"?" с":" s");
    };
    nextCountdown={item,timer:setInterval(tick,100),playNow:()=>startQueuedNext(false)};
    overlay.hidden=false;tick();window.DKLocale?.apply();
  };

  function chooseEndRecommendation(rows,finished,groups,identity,random=Math.random){
    const eligible=r=>r&&!r.missing&&!r.unavailable&&!r.userHidden&&!r.resetArchived&&!r.scopeExcluded&&!/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(r.filename||"");
    const norm=s=>String(s||"").normalize("NFKC").trim().toLocaleLowerCase();
    const movieKey=r=>identity(r)||r.id;
    const tvKey=r=>norm(r.series||r.title);
    const validEpisode=r=>Number.isInteger(Number(r.season))&&Number(r.season)>0&&Number.isInteger(Number(r.episode))&&Number(r.episode)>0;
    const episodeOrder=(a,b)=>Number(a.season)-Number(b.season)||Number(a.episode)-Number(b.episode);
    const filmOrder=(a,b)=>(Number(a.year)||9999)-(Number(b.year)||9999)||String(a.movieDetails?.releaseDate||"").localeCompare(String(b.movieDetails?.releaseDate||""))||String(a.title||"").localeCompare(String(b.title||""));
    const pick=list=>list.length?list[Math.min(list.length-1,Math.floor(random()*list.length))]:null;
    const chooseSlot=(list,key,order)=>{
      const slots=new Map();
      for(const r of list){const k=key(r);if(!slots.has(k))slots.set(k,[]);slots.get(k).push(r);}
      return [...slots.values()].sort((a,b)=>order(a[0],b[0]));
    };
    const available=rows.filter(eligible);
    const unwatched=slot=>!slot.some(r=>r.completed||r.id===finished.id);
    if(finished.kind==="tv"){
      if(!validEpisode(finished)||!tvKey(finished))return null;
      const tv=available.filter(r=>r.kind==="tv"&&validEpisode(r)&&tvKey(r));
      const same=tv.filter(r=>tvKey(r)===tvKey(finished)&&episodeOrder(r,finished)>0).sort(episodeOrder);
      if(same.length)return same[0];
      const other=new Map();
      for(const r of tv)if(tvKey(r)!==tvKey(finished)){const k=tvKey(r);if(!other.has(k))other.set(k,[]);other.get(k).push(r);}
      const shows=[...other.values()].map(list=>{const slots=chooseSlot(list,r=>Number(r.season)+":"+Number(r.episode),episodeOrder);return slots.find(unwatched)?.[0]||slots[0]?.[0];}).filter(Boolean);
      return pick(shows);
    }
    if(finished.kind!=="movie")return null;
    const movies=available.filter(r=>r.kind==="movie");
    const groupIds=new Set((groups||[]).filter(g=>g.members?.includes(finished.id)).flatMap(g=>g.members));
    const same=movies.filter(r=>groupIds.has(r.id));
    const key=movieKey(finished);
    const slots=chooseSlot(same,movieKey,filmOrder);
    const at=slots.findIndex(slot=>slot.some(r=>movieKey(r)===key));
    if(at>=0&&at+1<slots.length)return slots[at+1][0];
    const unseen=slots.find(slot=>unwatched(slot)&&movieKey(slot[0])!==key);
    if(unseen)return unseen[0];
    const other=chooseSlot(movies.filter(r=>movieKey(r)!==key&&!groupIds.has(r.id)),movieKey,filmOrder);
    const fresh=other.filter(unwatched);
    return pick((fresh.length?fresh:other).map(slot=>slot[0]));
  }

  async function suggestAfterEnd(completed){
    if(!window.DKLibraryBridge?.internalPages||completed.kind!=="file"||completed.audio||completed.file?.dvdToken||!window.DKLibraryStore)return;
    cancelNextCountdown();const ticket=recommendationEpoch;
    const valid=()=>ticket===recommendationEpoch&&(current()===completed||!current())&&(!current()||state.current===state.queue.length-1);
    try{
      await completed.historyWrites?.catch(()=>{});
      if(!valid())return;
      const store=window.DKLibraryStore,rows=await store.entries();
      if(!valid())return;
      const finished=rows.find(r=>r.id===(completed.libraryId||completed.file?.nativeId))||rows.find(r=>completed.file?.nativePath&&r.nativePath===completed.file.nativePath);
      if(!finished)return;
      const collections=window.DKCollections;
      collections?.reload?.();collections?.rebuildLocal(rows);
      const row=chooseEndRecommendation(rows,finished,collections?.groups()||[],r=>collections?.movieIdentity(r)||r.id);
      if(!row)return;
      const automaticEpisode=!!window.DKEpisodeContinuity?.sequential(finished,row);
      const startSuggestedEpisode=async automatic=>{
        if(!valid())return cancelNextCountdown();
        cancelNextCountdown();
        if(!automatic)episodeFlow?.reset();
        await openFromLibrary(row.id);
        const playing=current();
        if(!playing||String(playing.libraryId||playing.file?.nativeId||"")!==String(row.id))return;
        if(automatic){
          const result=episodeFlow.acceptAutomatic(finished,row);
          if(result.checkin)requestWatchCheckin(playing);
        }
      };
      const overlay=document.createElement("div");overlay.id="dkEndRecommendation";overlay.className="dk-next-countdown";
      overlay.innerHTML='<div class="dk-next-card" role="dialog" aria-modal="false"><strong></strong><img class="dk-recommend-art" hidden alt=""><span class="dk-next-title"></span><p class="dk-recommend-description"></p><progress max="30" value="30"></progress><span class="dk-next-clock" role="status"></span><div class="dk-next-actions"><button type="button" class="btn primary" data-next-play></button><button type="button" class="btn" data-next-cancel></button></div></div>';
      const t=(en,ru)=>byId("languageSelect").value==="ru"?ru:en;
      const card=overlay.firstElementChild;card.querySelector("strong").textContent=t("Up Next","Далее");
      card.querySelector(".dk-next-title").textContent=row.kind==="tv"?row.series+" · S"+String(row.season).padStart(2,"0")+"E"+String(row.episode).padStart(2,"0")+(row.episodeTitle?" · "+row.episodeTitle:""):(row.title||row.filename)+(row.year?" ("+row.year+")":"");
      card.querySelector(".dk-recommend-description").textContent=(row.kind==="tv"?row.episodeDetails?.overview||row.episodeDetails?.description:row.movieDetails?.overview||row.movieDetails?.description)||t("Would you like to watch this next?","Хотите посмотреть это далее?");
      const play=card.querySelector("[data-next-play]"),dismiss=card.querySelector("[data-next-cancel]");
      play.textContent=t("Play now","Воспроизвести");dismiss.textContent=automaticEpisode?"Cancel autoplay":t("Dismiss","Закрыть");
      play.onclick=()=>{void startSuggestedEpisode(false);};
      dismiss.onclick=cancelNextCountdown;
      overlay.addEventListener("click",e=>{if(e.target===overlay)cancelNextCountdown();e.stopPropagation();});
      overlay.addEventListener("dblclick",e=>e.stopPropagation());
      screen.append(overlay);
      const deadline=Date.now()+(automaticEpisode?10000:30000);
      card.querySelector("progress").max=automaticEpisode?10:30;
      if(automaticEpisode)card.querySelector(".dk-recommend-description").textContent=
        "The next episode will play automatically. Cancel to stop autoplay.";
      const tick=()=>{
        if(!valid())return cancelNextCountdown();
        const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
        if(!remaining){
          if(automaticEpisode)void startSuggestedEpisode(true);
          else cancelNextCountdown();
          return;
        }
        card.querySelector("progress").value=remaining;
        card.querySelector(".dk-next-clock").textContent=
          (automaticEpisode?"Starting in ":t("Closes in ","Закроется через "))+remaining+t(" s"," с");
      };
      nextCountdown={recommendation:row.id,timer:setInterval(tick,100)};tick();
      void (async()=>{try{const art=await store.artwork(row.id)||(row.kind==="tv"?await store.artwork("tv-series:"+String(row.series||"").normalize("NFKC").toLowerCase()):null);if(art?.blob&&valid()&&overlay.isConnected){const url=URL.createObjectURL(art.blob);overlay.dataset.artUrl=url;const image=card.querySelector("img");image.src=url;image.hidden=false;}}catch(_){}})();
    }catch(_){if(ticket===recommendationEpoch)cancelNextCountdown();}
  }
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&byId("dkEndRecommendation")){e.preventDefault();e.stopImmediatePropagation();cancelNextCountdown();}},true);
  document.addEventListener("click",e=>{const overlay=byId("dkEndRecommendation");if(overlay&&!overlay.contains(e.target)){cancelNextCountdown();}},true);
  const queueIdentity = item =>
    item.kind+"|"+String(item.path||item.name||"")+"|"+String(item.key||"");
  const rememberQueueSequence = () => {
    write(store.queueSequence,state.queue.slice(0,500).map(queueIdentity));
  };
  const restoreQueueSequence = () => {
    const saved=read(store.queueSequence,[]);
    if(!Array.isArray(saved)||!saved.length||playbackOrder.shuffle)return;
    const ranks=new Map(saved.slice(0,500)
      .filter(key=>typeof key==="string").map((key,index)=>[key,index]));
    const active=current();
    state.queue.sort((a,b)=>{
      const rankA=ranks.get(queueIdentity(a)),rankB=ranks.get(queueIdentity(b));
      return (rankA===undefined?Infinity:rankA)-
        (rankB===undefined?Infinity:rankB);
    });
    state.current=active?state.queue.indexOf(active):-1;
    renderQueue();
  };
  const savedOrder = read(store.queueOrder, {});
  const playbackOrder = {
    shuffle: savedOrder?.shuffle === true,
    loop: ["off","one","all"].includes(savedOrder?.loop) ? savedOrder.loop : "off"
  };
  const rememberOrder = () => write(store.queueOrder, playbackOrder);
  const shuffleUpcoming = () => {
    // Never disturb a video currently playing or previous entries.
    const start = Math.max(0, state.current + 1);
    for (let i = state.queue.length - 1; i > start; i--) {
      const other = start + Math.floor(Math.random() * (i - start + 1));
      [state.queue[i],state.queue[other]] = [state.queue[other],state.queue[i]];
    }
    rememberQueueSequence();
  };
  const updateOrderButtons = () => {
    const shuffle = byId("shuffleQueue"), loop = byId("loopQueue");
    shuffle.setAttribute("aria-pressed", String(playbackOrder.shuffle));
    shuffle.classList.toggle("order-active", playbackOrder.shuffle);
    const labels = {off:"Off",one:"One",all:"All"};
    loop.textContent = "Loop: " + labels[playbackOrder.loop];
    loop.setAttribute("aria-label", loop.textContent);
    loop.title = "Repeat mode: " + labels[playbackOrder.loop];
    loop.classList.toggle("order-active", playbackOrder.loop !== "off");
    const barShuffle=byId("dkShuffleToggle"),barRepeat=byId("dkRepeatToggle");
    if(barShuffle)barShuffle.setAttribute("aria-pressed",String(playbackOrder.shuffle));
    if(barRepeat){barRepeat.setAttribute("aria-pressed",String(playbackOrder.loop!=="off"));const mode=playbackOrder.loop==="one"?"one":"repeat";if(barRepeat.dataset.glyph!==mode){barRepeat.innerHTML=mode==="one"?"<svg class=\"player-tool-icon\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" ><path d=\"m17 2 4 4-4 4\" /><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\" /><path d=\"m7 22-4-4 4-4\" /><path d=\"M21 13v1a4 4 0 0 1-4 4H3\" /><path d=\"M11 10h1v4\" /></svg>":"<svg class=\"player-tool-icon\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" ><path d=\"m17 2 4 4-4 4\" /><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\" /><path d=\"m7 22-4-4 4-4\" /><path d=\"M21 13v1a4 4 0 0 1-4 4H3\" /></svg>";barRepeat.dataset.glyph=mode;}barRepeat.dataset.repeatMode=playbackOrder.loop;barRepeat.title=loop.title;barRepeat.setAttribute("aria-label",loop.title);}
    window.DKLocale?.apply();
  };
  byId("shuffleQueue").addEventListener("click", () => {
    playbackOrder.shuffle = !playbackOrder.shuffle;
    if (playbackOrder.shuffle) shuffleUpcoming();
    rememberOrder();
    updateOrderButtons();
    renderQueue();
    status(playbackOrder.shuffle ? "Shuffle enabled." : "Shuffle disabled.", true);
  });
  byId("loopQueue").addEventListener("click", () => {
    const modes = ["off","one","all"];
    playbackOrder.loop = modes[(modes.indexOf(playbackOrder.loop) + 1) % modes.length];
    rememberOrder();
    updateOrderButtons();
    updateButtons();
    status("Repeat mode: " + ({off:"Off",one:"One",all:"All"}[playbackOrder.loop]), true);
  });
  updateOrderButtons();

  // FileSystemFileHandle objects can be structured-cloned into IndexedDB.
  // Only a reference to the user's chosen file is stored, never its contents.
  // Local playback remains possible even if IndexedDB is unavailable.
  const handleDb = "dkmedia.web.local-files.v1";
  const handleStore = "handles";
  const lastHandleKey = window.DKProfile?.key("lastPlayingFile")||"lastPlayingFile";
  const folderHandleKey = "selectedMediaFolder";
  const openHandleDatabase = () => new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error("IndexedDB unavailable")); return; }
    const request = window.indexedDB.open(handleDb, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(handleStore)) {
        request.result.createObjectStore(handleStore);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Unable to open file storage"));
  });
  const storedHandle = async (operation, handle = null, key = lastHandleKey) => {
    const database = await openHandleDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(handleStore, operation === "read" ? "readonly" : "readwrite");
      const store = transaction.objectStore(handleStore);
      let result = null;
      const request = operation === "read" ? store.get(key) :
        operation === "save" ? store.put(handle, key) : store.delete(key);
      request.onsuccess = () => { result = request.result || null; };
      transaction.oncomplete = () => { database.close(); resolve(result); };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error || new Error("Unable to update file storage"));
      };
    });
  };
  let handleWrites = Promise.resolve();
  let nativeRestoreWrites=Promise.resolve(),restoreInFlight=null;
  const updateStoredHandle = handle => {
    // Serialize writes so the last media selection always wins.
    handleWrites = handleWrites.catch(() => {}).then(
      () => storedHandle(handle ? "save" : "delete", handle)
    );
    handleWrites.catch(() => { /* Browser storage can be disabled. */ });
  };
  const clearRememberedMedia = () => {
    try { localStorage.removeItem(store.lastMedia); } catch (_) {}
    updateStoredHandle(null);
    if(window.DKLibraryBridge?.forgetMedia)nativeRestoreWrites=nativeRestoreWrites.catch(()=>{}).then(()=>window.DKLibraryBridge.forgetMedia()).catch(()=>{});
    byId("restoreMedia").hidden = true;
    byId("restoreHint").hidden = true;
  };
  const rememberSelectedMedia = item => {
    if(item.file?.dvdToken||item.kind==="network")return; // Session-only sources do not replace the last local file.
    if (item.handle) {
      write(store.lastMedia, {kind: "file", name: item.name, key: item.key,libraryId:item.libraryId||null});
      updateStoredHandle(item.handle);
    } else {
      // Files selected via the legacy input or drag-and-drop are session-only.
      write(store.lastMedia, {kind: "temporary-file", name: item.name, key: item.key,libraryId:item.libraryId||null});
      updateStoredHandle(null);
    }
    if(window.DKLibraryBridge?.rememberMedia){
      const bridge=window.DKLibraryBridge;
      nativeRestoreWrites=nativeRestoreWrites.catch(()=>{}).then(async()=>{
        if(!item.file)return;
        const remembered=await bridge.rememberMedia(item.file,item.key).catch(()=>false);
        if(remembered)return;
        const resolved=await codecSource(item.file);
        if(resolved!==item.file)await bridge.rememberMedia({
          ...resolved,name:item.file.name,size:item.file.size,lastModified:item.file.lastModified
        },item.key);
      }).catch(()=>{});
    }
    byId("restoreMedia").hidden = true;
    byId("restoreHint").hidden = true;
  };
  let statusTimer=null;
  const status = (message, good = false, persistent = false) => {
    const node = byId("status");
    node.textContent = message;
    node.classList.toggle("good", good);
    if(window.DKLibraryBridge?.internalPages){
      if(node.parentElement!==screen)screen.append(node);
      clearTimeout(statusTimer);
      node.classList.toggle("dk-notice-visible",Boolean(message));
      if(message)statusTimer=setTimeout(()=>{
        node.classList.remove("dk-notice-visible");
      },5000);
    }
  };
  const time = seconds => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const s = Math.floor(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s % 60).padStart(2, "0");
  };
  const fileIsMedia = file => !!file && (
    (typeof file.type === "string" && /^(video|audio)\//.test(file.type)) ||
    /\.(mp4|m4v|mov|qt|mkv|avi|webm|ogg|ogv|mp3|m4a|aac|wav|flac|opus|ts|mts|m2ts|mpeg|mpg|m2v|mxf|vob|wmv|asf|flv|f4v|3gp|3g2|dv|divx|rm|rmvb|mpv|nut|fli|flc|r3d|roq|flx|cdxl|anm|smk|bik|bk2|mve|vmd|str|viv|vivo|nsv|nuv|ivf|h263|h264|264|hevc|h265|265|vvc|h266|266|vc1|mjpeg|mjpg|m1v|pva|gxf|y4m|cpk|thp|wtv|dxa|xmv|4xm|amv|drc|dirac|vqa|ser|apng|gif|fits|fit|fts|h261|obu|av1|ogm|m2t|trp|tod|dvr-ms|mj2|mjp2|cine|mlv|dav|dhav|mvi|bfi|c93|rl2|rpl|sga|siff|yop|pmp|jv|mtv|cavs|vc2|mod|mxg|bmv|gdv|hnm|tmv|ipu|paf|pdv|dfa|imx|cdg|swf|g2m|evc|cin|vid|seq|mm|mv|avs2|avs3|mka|mp2|aiff?|ape|alac|wma|m4b|caf|dsf|dff|amr|ac3|dts)$/i.test(file.name)
  );
  const fileIsAudio = file => !!file && (
    file.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|flac|opus)$/i.test(file.name)
  );
  // FileSystemFileHandle.getFile() may produce a File without an Electron
  // native path. Recover only an unambiguous existing native catalog match;
  // the main process still validates the native ID and scope.
  const rawCodecBridge=window.DKCodecBridge;
  let codecCatalog=null;
  const codecSource=async file=>{
    if(file?.nativeVirtual||!file||!window.DKLibraryBridge?.internalPages)return file;
    const catalog=window.DKLibraryStore;
    if(!catalog?.entries)return file;
    if(!codecCatalog)codecCatalog=Promise.resolve(catalog.entries()).catch(()=>[]);
    const rows=await codecCatalog;
    const relative=String(file.webkitRelativePath||"").replace(/\\/g,"/");
    const matches=rows.filter(row=>row.source==="native"&&row.nativePath&&
      row.filename===file.name&&Number(row.size)===Number(file.size)&&
      Math.abs(Number(row.modified)-Number(file.lastModified))<=1&&
      (!relative||row.nativePath.endsWith("/"+relative)));
    if(matches.length!==1)return file;
    const row=matches[0];
    try{
      const opened=await window.DKLibraryBridge.nativeOpen(row.id,row.nativePath);
      if(Number(opened.size)!==Number(file.size)||
        Math.abs(Number(opened.modified)-Number(file.lastModified))>1)return file;
      return {nativeVirtual:true,nativeId:row.id,nativePath:row.nativePath};
    }catch(_){return file;}
  };
  window.DKLibraryBridge?.onScanState?.(scanning=>{if(!scanning)codecCatalog=null;});
  const codecCall=async(method,file,...args)=>{
    try{return await rawCodecBridge[method](file,...args);}
    catch(error){
      if(!/local file must be selected/i.test(String(error?.message||error)))throw error;
      const recovered=await codecSource(file);
      if(recovered===file)throw Error("Local file path unavailable. Scan Library or open the file from Library.");
      return rawCodecBridge[method](recovered,...args);
    }
  };
  const localCodecBridge=rawCodecBridge?{
    ...rawCodecBridge,
    probe:(file)=>codecCall("probe",file),
    adjacentFrame:typeof rawCodecBridge.adjacentFrame==="function"?(file,...args)=>codecCall("adjacentFrame",file,...args):null,
    start:(file,...args)=>codecCall("start",file,...args),
    recognizeSpeech:typeof rawCodecBridge.recognizeSpeech==="function"?(file,...args)=>codecCall("recognizeSpeech",file,...args):null,
    broadcastStart:(file,...args)=>codecCall("broadcastStart",file,...args),
    broadcastChannelCreate:(file,...args)=>codecCall("broadcastChannelCreate",file,...args),
    subtitleVtt:(file,...args)=>codecCall("subtitleVtt",file,...args),
    sidecarSubtitle:typeof rawCodecBridge.sidecarSubtitle==="function"?(file)=>codecCall("sidecarSubtitle",file):null
  }:null;
  const codecPlayback = window.DKCodecPlayback?.attach({
    media,bridge:localCodecBridge,current,
    onStatus:(message,good)=>status(message,good),
    onClockChanged:()=>{updateTime();updateChapterMarkers();},
    onChaptersChanged:()=>updateChapterMarkers(),
    onTracksChanged:()=>updateSubtitleStatus(),
    onBeforeAutoplay:item=>isStream(item)&&primeStream(item,"startup"),
    hardwareEnabled:()=>playbackSettings.hardware,
    resolveAudioIndex:async(item,index)=>{
      if(item.kind!=="file"||item.file?.dvdToken||item.sourceAudioResolved||!audioApi)return index;
      const epoch=item.playbackEpoch;
      try{const info=await localCodecBridge.probe(item.file);if(current()!==item||state.stopped||item.playbackEpoch!==epoch)return index;const tracks=info.audioTracks||[];item.sourceAudioResolved=true;return Math.max(0,audioApi.sourceIndex(tracks,state.audioPreferences[item.key],item.embeddedAudio));}catch(_){return index;}
    },
    onOffsetChanged:(item,at)=>{
      const native=state.nativeSubtitle;
      if(native?.item===item)installSubtitleVTT(
        shiftedWebVtt(native.vtt,at),native.label,native.language,null,true);
    }
  }) || null;
  const playbackSeconds = () => codecPlayback ?
    codecPlayback.position(current()) : media.currentTime;
  const playbackDuration = () => codecPlayback ?
    codecPlayback.duration(current()) : media.duration;
  const isLiveRadio=item=>item?.radio===true||item?.networkTransport==="virtual"&&item.programme?.kind==="radio";
  let pendingSeek=null,seekTimer=null,seekWatchdog=null,seekRunning=false,scrubTarget=null;
  const cancelUserSeek=()=>{clearTimeout(seekTimer);clearTimeout(seekWatchdog);seekTimer=seekWatchdog=null;pendingSeek=null;scrubTarget=null;};
  const validSeek=q=>q&&current()===q.item&&q.epoch===q.item.playbackEpoch&&!state.stopped;
  const seekBase=()=>validSeek(pendingSeek)?pendingSeek.at:playbackSeconds();
  const mp4SeekCandidate=q=>q.item.kind==="file"&&/\.(?:mp4|m4v|mov)$/i.test(q.item.file?.name||q.item.name||"")&&q.item.requestedFormat==="auto";
  function recoverMp4Seek(q,wasPlaying){
    if(!validSeek(q)||pendingSeek&&pendingSeek!==q||codecPlayback?.isActive(q.item)||q.item.codecAttempted||q.item.mp4SeekRecovered||!mp4SeekCandidate(q))return false;
    q.item.mp4SeekRecovered=true;q.item.autoplayRequested=wasPlaying;status("Recovering MP4 seek with included codecs…");
    void tryNativeCodec(q.item,q.at).then(ok=>{if(!ok&&validSeek(q))status("MP4 seek recovery failed. Try again.");}).catch(()=>{if(validSeek(q))status("MP4 seek recovery failed. Try again.");});return true;
  }
  const flushUserSeek=async()=>{
    seekTimer=null;if(seekRunning||!validSeek(pendingSeek))return;
    const q=pendingSeek;seekRunning=true;clearTimeout(seekWatchdog);
    try{q.item.historyResumeTarget=0;watchSample=null;
      if(codecPlayback?.isActive(q.item)){const ok=await codecPlayback.seek(q.item,q.at);if(!ok&&validSeek(q)&&pendingSeek===q)status("Seek failed. Try again.");}
      else{
        const before=Number(media.currentTime),wasPlaying=!media.paused,started=performance.now();
        try{media.currentTime=q.at;}catch(error){if(!recoverMp4Seek(q,wasPlaying))throw error;return;}
        if(mp4SeekCandidate(q)&&Math.abs(before-q.at)>.5){
          seekWatchdog=setTimeout(()=>{
            if(!validSeek(q)||pendingSeek&&pendingSeek!==q)return;
            const at=Number(media.currentTime),elapsed=(performance.now()-started)/1000;
            const upper=q.at+(wasPlaying?elapsed*Math.max(1,Math.abs(media.playbackRate)||1)+1:1);
            if(!media.seeking&&media.readyState>=2&&Number.isFinite(at)&&at>=q.at-1&&at<=upper)return;
            recoverMp4Seek(q,!media.paused);
          },4500);
        }
      }
    }catch(_){if(validSeek(q))status("Unable to seek to this position.");}
    finally{seekRunning=false;if(pendingSeek===q)pendingSeek=null;else if(validSeek(pendingSeek)){clearTimeout(seekTimer);seekTimer=setTimeout(()=>void flushUserSeek(),100);}updateTime();}
  };
  const setPlaybackPosition = seconds => {
    cancelNextCountdown();const item=current();if(!item||isLiveRadio(item)||state.stopped)return;
    resetSeamlessAudio();
    const length=playbackDuration(),value=Math.max(0,Math.min(Number.isFinite(length)?Math.max(0,length-.05):Infinity,Number(seconds)||0));
    if(!window.DKLibraryBridge?.internalPages||item.kind!=="file"){item.historyResumeTarget=0;if(codecPlayback?.isActive(item))void codecPlayback.seek(item,value);else media.currentTime=value;return;}
    clearTimeout(seekWatchdog);pendingSeek={item,epoch:item.playbackEpoch,at:value};clearTimeout(seekTimer);seekTimer=setTimeout(()=>void flushUserSeek(),100);updateTime();
  };
  // Session-only A–B repeat uses the original media clock, not the
  // decoder's temporary segment clock. Never change whole-file repeat.
  let abLoop=null;
  const abCountValid=n=>Number.isInteger(n)&&n>=0&&n<=999;
  const abLabel=loop=>loop.limit?Math.max(0,loop.limit-loop.repeated)+" repeats remaining":"Infinite repeat";
  const canSetAB=()=>{
    const item=current(),length=playbackDuration(),at=playbackSeconds();
    return Boolean(window.DKLibraryBridge?.internalPages&&item?.kind==="file"&&
      !item.file?.dvdToken&&!state.stopped&&item.historyReady&&!media.seeking&&
      Number.isFinite(length)&&length>0&&Number.isFinite(at)&&at>=0&&at<=length);
  };
  const validAB=(item,loop)=>Boolean(loop&&item&&loop.item===item&&loop.epoch===item.playbackEpoch&&!state.stopped);
  const activeAB=()=>validAB(current(),abLoop)&&Number.isFinite(abLoop.b);
  const abRangeValid=(a,b,length)=>Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(length)&&a>=0&&b-a>=0.5&&b<=length;
  const clearAB=(announce=false)=>{
    abLoop=null;
    if(announce)status("A–B loop cleared.",true);
  };
  const setABStart=()=>{
    if(!canSetAB())return;
    const item=current(),at=playbackSeconds();
    if(at>=playbackDuration())return;
    abLoop={item,epoch:item.playbackEpoch,a:at,b:null,busy:false,limit:0,repeated:0};
    status(streamSay("Loop start A: ","Начало повтора А: ")+time(at),true);
  };
  const setABEnd=()=>{
    if(!canSetAB()||!validAB(current(),abLoop))return;
    const at=playbackSeconds();
    if(!abRangeValid(abLoop.a,at,playbackDuration())){status("Point B must be at least half a second after point A.");return;}
    abLoop.b=at;abLoop.repeated=0;
    cancelNextCountdown();
    status(streamSay("A–B loop: ","Повтор А–Б: ")+time(abLoop.a)+" – "+time(at),true);
    if(!media.paused)repeatAB(false);
  };
  const repeatAB=ended=>{
    const loop=abLoop,item=current();
    if(!activeAB())return false;
    if(loop.busy)return true;
    if(!item.historyReady||media.seeking||(!ended&&media.paused))return false;
    const at=playbackSeconds(),length=playbackDuration();
    if(!abRangeValid(loop.a,loop.b,length)){clearAB();return false;}
    if(!Number.isFinite(at)||at<loop.b)return false;
    if(loop.limit>0&&loop.repeated>=loop.limit){clearAB();status("A–B repeat completed.",true);return false;}
    loop.busy=true;cancelNextCountdown();watchSample=null;
    item.historyResumeTarget=0;
    const finish=ok=>{
      if(abLoop!==loop||!validAB(current(),loop))return;
      loop.busy=false;
      if(!ok){clearAB();status("A–B repeat could not seek.");return;}
      loop.repeated++;if(loop.limit>0)status("A–B loop: "+abLabel(loop),true);
    };
    if(codecPlayback?.isActive(item)){
      const request=ended?codecPlayback.start(item,loop.a,true,
        ["mp4","webm"].includes(item.requestedFormat)?item.requestedFormat:"auto",
        item.codecAudioIndex||0):codecPlayback.seek(item,loop.a);
      void Promise.resolve(request).then(finish,()=>finish(false));
    }else{
      try{
        media.currentTime=loop.a;
        if(ended){const request=media.play();void Promise.resolve(request).then(()=>finish(true),()=>finish(false));}
        else finish(true);
      }catch(_){finish(false);}
    }
    return true;
  };
  // Accumulate actual advancing playback time, not seek position. Reset
  // samples at interruptions, and cap gaps so sleeping/buffering is not counted.
  let watchSample=null;
  const sampleWatchTime=()=>{
    const item=current(),now=performance.now(),position=playbackSeconds();
    if(!window.DKLibraryBridge?.internalPages||!item?.file||item.audio||item.file.dvdToken||
       state.stopped||!item.historyReady||media.paused||media.seeking||media.readyState<2||
       !Number.isFinite(position)){watchSample=null;return;}
    if(watchSample?.item===item){
      const elapsed=(now-watchSample.now)/1000,advance=position-watchSample.position;
      const rate=Math.max(0.1,Number(media.playbackRate)||1);
      if(elapsed>0&&elapsed<=2.5&&advance>0&&advance<=elapsed*rate+0.5)
        item.watchPending=Math.min(120,(item.watchPending||0)+Math.min(elapsed,advance/rate));
    }
    watchSample={item,now,position};
  };
  for(const event of ["seeking","pause","waiting","emptied","ratechange"])
    media.addEventListener(event,()=>{watchSample=null;});
  media.addEventListener("playing",sampleWatchTime);
  const recordHistoryStart=()=>{
    const item=current(),catalog=window.DKLibraryStore,epoch=item?.playbackEpoch;
    if(!window.DKLibraryBridge?.internalPages||!catalog?.markPlaybackStarted||!item?.file||item.audio||item.file.dvdToken||item.kind==="network"||state.stopped||media.paused||media.readyState<2||item.sequenceStartEpoch===epoch&&item.sequenceStartRecorded)return;
    item.sequenceStartEpoch=epoch;item.sequenceStartRecorded=true;
    const at=item.historyLoadStartedAt||Date.now();
    item.historyWrites=(item.historyWrites||Promise.resolve()).catch(()=>{}).then(async()=>{
      const id=item.libraryId||item.file.nativeId;
      if(id&&await catalog.markPlaybackStarted(id,at)){item.libraryId=id;return;}
      const row=await catalog.resolvePlaybackEntry(item.file,id);
      if(row&&await catalog.markPlaybackStarted(row.id,at))item.libraryId=row.id;
      else item.sequenceStartRecorded=false;
    }).catch(()=>{if(item.playbackEpoch===epoch)item.sequenceStartRecorded=false;});
  };
  media.addEventListener("playing",recordHistoryStart);
  media.addEventListener("timeupdate",recordHistoryStart);
  // Keep catalog writes ordered even if playback ends during identity recovery.
  const saveLibraryProgress=(item,position,duration,completed=false)=>{
    const catalog=window.DKLibraryStore;
    if(!catalog||!item)return;
    if(!window.DKLibraryBridge?.internalPages){
      if(item.libraryId)void catalog.updateProgress(item.libraryId,position,duration,completed).catch(()=>{});
      return;
    }
    if(!item.file||item.audio||item.file.dvdToken)return;
    const delta=item.watchPending||0,observedAt=Date.now();item.watchPending=0;
    item.historyWrites=(item.historyWrites||Promise.resolve()).catch(()=>{}).then(async()=>{
      const id=item.libraryId||item.file.nativeId;
      if(id&&await catalog.updateProgress(id,position,duration,completed,delta,observedAt)){
        item.libraryId=id;return;
      }
      // A scan may not have indexed this file yet. Retry periodically, not
      // on every clock tick, and always attempt a final completion write.
      const now=Date.now();
      if(!completed&&now-(item.historyLookupAt||0)<15000){item.watchPending=Math.min(120,(item.watchPending||0)+delta);return;}
      item.historyLookupAt=now;
      const row=await catalog.resolvePlaybackEntry(item.file,id);
      if(row&&await catalog.updateProgress(row.id,position,duration,completed,delta,observedAt)){
        item.libraryId=row.id;
      }else item.watchPending=Math.min(120,(item.watchPending||0)+delta);
    }).catch(()=>{item.watchPending=Math.min(120,(item.watchPending||0)+delta);});
  };
  const historyDuration=item=>{
    const length=codecPlayback?.isActive(item)?codecPlayback.sourceDuration(item):Number(media.duration);
    if(Number.isFinite(length)&&length>0)item.historyDuration=Math.max(item.historyDuration||0,length);
    return item.historyDuration||0;
  };
  const rememberPosition = (allowEnded=false) => {
    if(state.stopped)return;
    const item = current();
    if (!item || item.file?.dvdToken || item.kind==="network") return;
    const duration=window.DKLibraryBridge?.internalPages?historyDuration(item):playbackDuration(),position=playbackSeconds();
    if(!window.DKLibraryBridge?.internalPages&&(!Number.isFinite(duration)||duration<=0))return;
    if(window.DKLibraryBridge?.internalPages){
      // Never overwrite saved progress with an initializing decoder clock.
      if(!item.historyReady||media.readyState<2||media.seeking||
         !Number.isFinite(position)||position<0||item.deinterlacePending)return;
      if(item.historyResumeTarget>0&&position+0.5<item.historyResumeTarget)return;
      item.historyResumeTarget=0;
      if(media.ended&&!allowEnded)return;
      state.resume[item.key]=position;
    }else{
      if (position >= duration - 4) delete state.resume[item.key];
      else if (position > 2) state.resume[item.key] = position;
    }
    saveLibraryProgress(item,position,duration,false);
    const keys = Object.keys(state.resume);
    if (keys.length > 160) keys.slice(0, keys.length - 160).forEach(key => delete state.resume[key]);
    write(store.resume, state.resume);
  };
  // Only browser-exposed tracks can be enabled by HTMLMediaElement.
  const subtitleTracks = () => {
    try { return Array.from(media.textTracks || []).filter(track =>
      track.kind === "subtitles" || track.kind === "captions"); }
    catch (_) { return []; }
  };
  const normalizeSubtitleLanguage = value => {
    const lang = String(value || "").toLowerCase().split("-")[0];
    return {eng:"en",spa:"es",fre:"fr",fra:"fr",ger:"de",deu:"de",
      rus:"ru",ara:"ar",ita:"it",por:"pt",jpn:"ja"}[lang] || lang;
  };
  const sync = window.DKSubtitleSync;
  const savedDelays = read(store.subtitleDelays, {});
  const subtitleDelays = savedDelays && typeof savedDelays === "object" &&
    !Array.isArray(savedDelays) ? savedDelays : {};
  const subtitleRateKey="dk-kinehall.subtitle-rates.v1";
  const savedSubtitleRates=read(subtitleRateKey,{});
  const subtitleRates=Object.assign(Object.create(null),savedSubtitleRates&&typeof savedSubtitleRates==="object"&&!Array.isArray(savedSubtitleRates)?savedSubtitleRates:{});
  const subtitleRateForCurrent=()=>sync?.clampRate(subtitleRates[current()?.key])||1;
  const subtitleDelayForCurrent = () => {
    const item = current();
    return item && sync ? sync.clampDelay(subtitleDelays[item.key] || 0) : 0;
  };
  const updateSubtitleDelayControls = () => {
    const enabled = !!current() && !!sync;
    const seconds = subtitleDelayForCurrent();
    for (const id of ["subtitleDelayEarlier","subtitleDelayLater","subtitleDelayReset"])
      byId(id).disabled = !enabled;
    byId("subtitleDelayEarlier").disabled ||= seconds <= -30;
    byId("subtitleDelayLater").disabled ||= seconds >= 30;
    byId("subtitleDelayReset").disabled ||= seconds === 0;
    const step=byId("subtitleDelayStep");if(step){step.disabled=!enabled;const ru=document.documentElement.lang==="ru";step.setAttribute("aria-label",ru?"Шаг задержки субтитров":"Subtitle delay step");for(const option of step.options)option.textContent=option.value==="1"?(ru?"1 с":"1 s"):(Number(option.value)*1000)+(ru?" мс":" ms");for(const id of ["subtitleDelayEarlier","subtitleDelayLater"]){const b=byId(id);b.title=(ru?"Изменить задержку субтитров":"Adjust subtitle delay")+" "+(id==="subtitleDelayEarlier"?"−":"+");b.setAttribute("aria-label",b.title);}}
    const rate=byId("dkSubtitleRate");if(rate){rate.disabled=!enabled;rate.value=String(subtitleRateForCurrent());}
    byId("subtitleDelayValue").textContent = sync ?
      sync.displayDelay(seconds, document.documentElement.lang) : "0.00 s";
  };
  let refreshSubtitlePosition=()=>{};
  const applySubtitleDelayToText = () => {
    if (!sync) return;
    const delay = subtitleDelayForCurrent();
    for (const track of subtitleTracks()) sync.shiftTextTrack(track,delay,subtitleRateForCurrent(),state.nativeSubtitle?.item===current()&&codecPlayback?.isActive(current())?Math.max(0,playbackSeconds()-media.currentTime):0);
    refreshSubtitlePosition();
  };
  const dvdSubOn=item=>!!item&&Number.isInteger(item.dvdSubtitleIndex)&&item.dvdSubtitleIndex!==-1;
  const isStyledSubtitle=(item,track)=>!!item?.file&&!item.file.dvdToken&&item.kind==="file"&&/^(ass|ssa)$/i.test(String(track?.codec||""));
  const authoredOn=item=>dvdSubOn(item)&&(item.dvdSubtitleIndex===-2||isStyledSubtitle(item,item.nativeSubtitleTracks?.[item.dvdSubtitleIndex]));
  const isLiveTeletext=(item,track)=>item?.kind==="network"&&track?.codec==="dvb_teletext";
  const isDVDSubtitle=(item,track)=>!!item&&(isLiveTeletext(item,track)||/^(dvb_subtitle|hdmv_pgs_subtitle|dvd_subtitle|xsub)$/.test(track?.codec||"")||isStyledSubtitle(item,track));
  const nativeSubtitleAvailable=item=>!!item&&(codecPlayback?.isActive(item)||item.kind!=="network"&&item.file&&item.requestedFormat!=="original"&&!!item.nativeSubtitleTracks?.length);
  const broadcastTextAllowed=(item,track)=>track?.codec!=="dvb_teletext"||!!item?.file&&!item.file.dvdToken&&item.kind!=="network";
  const subtitleIsOn = () => dvdSubOn(current()) || !!state.activePgsTrack ||
    state.activeEmbeddedTrack !== null || state.mkvSubtitlePending ||
    subtitleTracks().some(track => track.mode === "showing");
  const usableEmbeddedSubtitles = item => (item?.embeddedSubtitles || []).filter(track =>
    (window.DKMkvSubtitles && window.DKMkvSubtitles.canExtract(track.codec)) ||
    (window.DKPGS && window.DKPGS.canRender(track.codec)) ||
    (window.DKVobSub && window.DKVobSub.canRender(track.codec)));
  const isTextNativeSubtitle = track =>
    /^(subrip|ass|ssa|webvtt|mov_text|text|ttml|microdvd|sami|realtext|subviewer|subviewer1|mpl2|jacosub|pjs|vplayer|stl|eia_608|dvb_teletext)$/i
      .test(String(track?.codec||""));
  // Defined below with the existing subtitle-switching functions. The
  // status updater may run before menu initialization during startup.
  let refreshSubtitleTrackOptions = () => {};
  const updateSubtitleToggle = () => {
    const button = byId("subtitleToggle");
    const item = current();
    const on = subtitleIsOn();
    button.disabled = !item || (!on && !usableEmbeddedSubtitles(item).length &&
      !subtitleTracks().length &&
      !(nativeSubtitleAvailable(item) &&
        (item.nativeSubtitleTracks||[]).some(track=>isTextNativeSubtitle(track)&&broadcastTextAllowed(item,track)||isDVDSubtitle(item,track))));
    if(window.DKLibraryBridge?.internalPages){
      if(button.dataset.ccGlyph!=="approved"){
        button.innerHTML="<svg class=\"subtitle-cc\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"1.5\" y=\"4\" width=\"21\" height=\"16\" rx=\"2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"/><path d=\"M10 9a3.5 3.5 0 1 0 0 6M18 9a3.5 3.5 0 1 0 0 6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/></svg>";
        button.dataset.ccGlyph="approved";
      }
    }else{
      const label=button.querySelector(".subtitle-state");
      if(label)label.textContent=on?"On":"Off";
      else button.textContent=on?"On":"Off";
    }
    button.setAttribute("aria-pressed",String(on));
    button.setAttribute("aria-label",on ? "Turn subtitles off" : "Turn subtitles on");
    button.title = on ? "Turn subtitles off" : "Turn subtitles on";
  };
  const updateSubtitleStatus = () => {
    const showing = subtitleTracks().find(track => track.mode === "showing");
    const item = current();
    const detected = item && item.embeddedSubtitles ? item.embeddedSubtitles.length : 0;
    byId("subtitleLabel").textContent = state.mkvSubtitlePending ?
      "Reading embedded MKV subtitles…" : dvdSubOn(item) ? (authoredOn(item)?"Original ASS/SSA styling on":"Bitmap subtitles on") : state.activePgsTrack ?
      "Subtitles: " + state.activePgsTrack.label + " · " +
        (state.activePgsTrack.codec || "PGS") : showing ?
      "Subtitles: " + (showing.label || showing.language || "On") :
      detected ? "Subtitles off · " + detected + " embedded MKV track" +
        (detected === 1 ? "" : "s") + " found" : "Subtitles off";
    const adjacent=byId("dkAdjacentSubtitles");if(adjacent){const list=item?.sidecarEpoch===item?.playbackEpoch?item?.adjacentChoices||[]:[];const signature=JSON.stringify(list.map(x=>x.name));if(adjacent.dataset.signature!==signature){adjacent.replaceChildren(new Option("Choose local subtitle…",""),...list.map((x,i)=>new Option(x.name,String(i))));adjacent.dataset.signature=signature;}adjacent.disabled=!list.length||state.stopped;adjacent.value="";}
    updateSubtitleToggle();
    updateSubtitleDelayControls();
    refreshSubtitleTrackOptions();
    refreshTranslationControls();refreshVoiceover();
  };
  const applySubtitlePreference = () => {
    const tracks = subtitleTracks(), pref = state.subtitlePreference;
    const selection = pref.mode === "track" ?
      (tracks.find(t => pref.label && t.label === pref.label) ||
       tracks.find(t => pref.language && normalizeSubtitleLanguage(t.language) ===
         normalizeSubtitleLanguage(pref.language))) : null;
    tracks.forEach(track => {
      try { track.mode = track === selection ? "showing" : "disabled"; }
      catch (_) { /* Read-only subtitle tracks cannot be changed. */ }
    });
    applySubtitleDelayToText();
    updateSubtitleStatus();
  };
  const chooseSubtitleTrack = track => {
    resetTranslation();
    state.subtitlePreference = track ? {
      mode: "track", label: String(track.label || ""),
      language: String(track.language || "")
    } : {mode: "off"};
    write(store.subtitlePreference, state.subtitlePreference);
    applySubtitlePreference();
  };
  // PGS graphics occupy the actual picture rectangle, not the black bars.
  // Keep the image aligned on resize/fullscreen and when picture-fit changes.
  let pictureGeometry=null, setPictureFit=null, refreshPictureProfile=null, beginDefaultPicture=null, endDefaultPicture=null;
  const positionPgsOverlay = () => {
    if (!pgsCanvas || !media.videoWidth || !media.videoHeight) return;
    const box = media.getBoundingClientRect();
    const outer = screen.getBoundingClientRect();
    const ratio = media.videoWidth / media.videoHeight;
    if (!box.width || !box.height || !ratio) return;
    if(pictureGeometry){
      const {left,top,width,height,clip}=pictureGeometry;
      Object.assign(pgsCanvas.style,{left:left+"px",top:top+"px",width:width+"px",height:height+"px",clipPath:clip});
      return;
    }
    const cover = screen.classList.contains("fit-cover");
    const scale = cover ?
      Math.max(box.width / media.videoWidth,box.height / media.videoHeight) :
      Math.min(box.width / media.videoWidth,box.height / media.videoHeight);
    const width = media.videoWidth * scale, height = media.videoHeight * scale;
    const left = box.left - outer.left + (box.width - width) / 2;
    const top = box.top - outer.top + (box.height - height) / 2;
    pgsCanvas.style.left = left + "px";
    pgsCanvas.style.top = top + "px";
    pgsCanvas.style.width = width + "px";
    pgsCanvas.style.height = height + "px";
    if (cover) {
      const right = Math.max(0, left + width - outer.width);
      const bottom = Math.max(0, top + height - outer.height);
      pgsCanvas.style.clipPath = "inset(" + Math.max(0,-top) + "px " +
        right + "px " + bottom + "px " + Math.max(0,-left) + "px)";
    } else pgsCanvas.style.clipPath = "none";
  };
  const syncPgsOverlay = () => {
    const api = state.subtitleRenderer || window.DKPGS, events = state.pgsEvents;
    if (!pgsCanvas || !api || !state.activePgsTrack || !events ||
        !current() || state.stopped || screen.classList.contains("empty")) {
      if (pgsCanvas) pgsCanvas.hidden = true;
      return;
    }
    const frame = api.frameAt(events,sync?sync.shiftedTime(playbackSeconds(),subtitleDelayForCurrent(),subtitleRateForCurrent()):playbackSeconds());
    if (!frame || (frame.regions && !frame.regions.length)) { pgsCanvas.hidden = true; return; }
    try {
      if (state.pgsLastFrame !== frame) {
        api.render(pgsCanvas,frame);
        state.pgsLastFrame = frame;
      }
      positionPgsOverlay();
      pgsCanvas.hidden = false;
    } catch (error) {
      pgsCanvas.hidden = true;
      status("Couldn't display PGS subtitles.");
    }
  };
  const clearSubtitles = (keepNative = false) => {
    resetTranslation();
    if (!keepNative)state.nativeSubtitle=null;
    // Invalidate pending reads when changing video, subtitle choice or closing.
    state.subtitleEpoch++;
    if (state.mkvSubtitleAbort) {
      state.mkvSubtitleAbort.abort();
      state.mkvSubtitleAbort = null;
    }
    state.mkvSubtitlePending = false;
    state.activeEmbeddedTrack = null;
    state.activePgsTrack = null;
    state.subtitleRenderer = null;
    state.pgsEvents = null;
    state.pgsLastFrame = null;
    if (pgsCanvas) {
      pgsCanvas.hidden = true;
      pgsCanvas.getContext("2d").clearRect(0,0,pgsCanvas.width,pgsCanvas.height);
    }
    if (state.subtitleNode) { state.subtitleNode.remove(); state.subtitleNode = null; }
    if (state.subtitleObject) { URL.revokeObjectURL(state.subtitleObject); state.subtitleObject = null; }
    updateSubtitleStatus();
  };
  const shiftedWebVtt = (raw,position) => {
    // FFmpeg returns captions timed to the original source. A restarted
    // native stream begins at zero, so subtract its source start offset.
    const seconds=Math.max(0,Number(position)||0);
    if(!seconds)return raw;
    const parse=stamp=>{
      const fields=stamp.trim().split(":");
      if(fields.length<2||fields.length>3)return NaN;
      const last=Number(fields.pop()),middle=Number(fields.pop());
      const hours=fields.length?Number(fields.pop()):0;
      return hours*3600+middle*60+last;
    };
    const format=value=>{
      const total=Math.max(0,Math.round(value*1000));
      const h=Math.floor(total/3600000);
      const m=Math.floor(total/60000)%60;
      const sec=Math.floor(total/1000)%60;
      const ms=total%1000;
      return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+
        ":"+String(sec).padStart(2,"0")+"."+String(ms).padStart(3,"0");
    };
    const sections=String(raw).replace(/\r\n/g,"\n").split(/\n{2,}/);
    const output=["WEBVTT",""];
    for(const part of sections.slice(1)){
      const lines=part.split("\n");
      const index=lines.findIndex(line=>line.includes("-->"));
      if(index<0)continue;
      const [startRaw,endAndSettings]=lines[index].split("-->");
      const endMatch=endAndSettings?.trim().match(/^(\S+)(.*)$/);
      if(!endMatch)continue;
      const start=parse(startRaw),end=parse(endMatch[1]);
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=seconds)continue;
      lines[index]=format(Math.max(0,start-seconds))+" --> "+
        format(Math.max(0.01,end-seconds))+endMatch[2];
      output.push(lines.join("\n"),"");
    }
    return output.join("\n");
  };
  const installSubtitleVTT = (vtt, label, language,
                              embeddedNumber = null, keepNative = false, activate = true) => {
    clearSubtitles(keepNative);
    state.subtitleObject = URL.createObjectURL(new Blob([vtt], {type: "text/vtt"}));
    const node = document.createElement("track");
    node.kind = "subtitles";
    node.label = label;
    node.srclang = normalizeSubtitleLanguage(language) || "und";
    node.src = state.subtitleObject;
    node.default = false;
    // Install before applying preference so the browser has a TextTrack.
    media.append(node);
    state.subtitleNode = node;
    state.activeEmbeddedTrack = embeddedNumber;
    // Adjacent subtitles can be discovered without overriding CC=Off or a
    // remembered embedded-language preference; manual imports still activate.
    if(activate)chooseSubtitleTrack({label, language: node.srclang});
    else applySubtitlePreference();
    node.addEventListener("load", applySubtitlePreference, {once: true});
    node.addEventListener("error", () => status("This subtitle track could not be displayed."), {once: true});
    applySubtitlePreference();
  };
  // VLC-style automatic sidecar discovery. Reuse the existing SRT/VTT/ASS
  // importer, track selector and source validation; never overwrite the user's
  // explicit CC choice or a track already installed by another decoder.
  const installAdjacentChoice=(sidecar,activate)=>{const bytes=Uint8Array.from(atob(sidecar.data),c=>c.charCodeAt(0));const raw=window.DKSubtitleText.decodeBytes(bytes.buffer,subtitleStyle.encoding);const vtt=window.DKSubtitleText.toWebVTT(raw,sidecar.name,{fps:Number(subtitleStyle.sourceFps)});installSubtitleVTT(vtt,sidecar.name,sidecar.language||"und",null,false,activate);};
  const loadAdjacentSubtitle=async item=>{
    if(!window.DKLibraryBridge?.internalPages||!localCodecBridge?.sidecarSubtitle||
       !window.DKSubtitleText||!item?.file||item.file.dvdToken||
       item.kind!=="file"||state.stopped||item.sidecarEpoch===item.playbackEpoch)return;
    item.sidecarEpoch=item.playbackEpoch;item.adjacentChoices=[];const request={};item.sidecarRequest=request;
    const epoch=item.playbackEpoch,subtitleEpoch=state.subtitleEpoch;
    try{
      const result=await localCodecBridge.sidecarSubtitle(item.file);
      if(current()!==item||state.stopped||item.playbackEpoch!==epoch||item.sidecarRequest!==request)return;
      item.adjacentChoices=result?[result,...(result.alternatives||[])].slice(0,8).map(({name,language,data})=>({name,language,data})):[];
      updateSubtitleStatus();
      if(!item.adjacentChoices.length||state.subtitleEpoch!==subtitleEpoch||state.subtitleNode||state.nativeSubtitle||state.activePgsTrack)return;
      const pref=state.subtitlePreference;
      const rank=x=>pref.label&&x.name===pref.label?0:pref.language&&normalizeSubtitleLanguage(x.language)===normalizeSubtitleLanguage(pref.language)?1:2;
      const candidates=[...item.adjacentChoices].sort((a,b)=>rank(a)-rank(b));
      for(const sidecar of candidates){
        const activate=pref.mode==="track"&&(!pref.label||rank(sidecar)<2);
        try{installAdjacentChoice(sidecar,activate);break;}catch(_){/* An unreadable first candidate must not block other available subtitles. */}
      }
    }catch(_){/* Missing/unsupported subtitle sidecars never block video. */}
  };
  const rememberEmbeddedSubtitle = track => {
    const item = current();
    if (!item || !track) return;
    state.embeddedSubtitlePreferences[item.key] = {number:track.number};
    const keys = Object.keys(state.embeddedSubtitlePreferences);
    if (keys.length > 120)
      keys.slice(0,keys.length-120).forEach(key =>
        delete state.embeddedSubtitlePreferences[key]);
    write(store.embeddedSubtitlePreferences,state.embeddedSubtitlePreferences);
  };
  const loadNativeSubtitle = async(item,track,index,page=item?.teletextPages?.[index]||"subtitle") => {
    if(!nativeSubtitleAvailable(item) || !isTextNativeSubtitle(track) || !broadcastTextAllowed(item,track) || !item.file || item.file.dvdToken ||
       typeof window.DKCodecBridge?.subtitleVtt!=="function")return;
    if(dvdSubOn(item)){await changeDVDSubtitle(item,-1);if(current()!==item||dvdSubOn(item))return;}
    const ticket=++state.subtitleEpoch;
    const isTeletext=track.codec==="dvb_teletext";
    const label=(track.title||track.language||"Subtitle "+(index+1))+(isTeletext?" · Teletext "+(page==="subtitle"?"auto":page):"");
    status("Reading embedded subtitles…");
    try{
      const vtt=await localCodecBridge.subtitleVtt(item.file,index,isTeletext?page:"subtitle");
      if(current()!==item||ticket!==state.subtitleEpoch||state.stopped)return;
      if(isTeletext){item.teletextPages ||= {};item.teletextPages[index]=page;}
      const saved={item,vtt,label,language:track.language||"und",index,page:isTeletext?page:null};
      state.nativeSubtitle=saved;
      installSubtitleVTT(shiftedWebVtt(vtt,codecPlayback?.offset(item)||0),
        label,saved.language,null,true);
      status("Embedded subtitles loaded.",true);
    }catch(error){
      if(current()===item&&ticket===state.subtitleEpoch)
        status("Cannot read this subtitle track: "+String(error?.message||error));
    }
  };
  const loadEmbeddedTrack = async track => {
    const item = current();
    if (!item || !item.file || !window.DKMkvSubtitles ||
        !window.DKMkvSubtitles.canExtract(track.codec)) return;
    clearSubtitles();
    const epoch = state.subtitleEpoch;
    const controller = new AbortController();
    state.mkvSubtitleAbort = controller;
    state.mkvSubtitlePending = true;
    updateSubtitleStatus();
    status("Reading embedded MKV subtitles…");
    try {
      const result = await window.DKMkvSubtitles.extractTextTrack(item.file, track,
        {signal: controller.signal});
      if (controller.signal.aborted || epoch !== state.subtitleEpoch ||
          current() !== item) return;
      const label = (track.name || track.language || "Subtitle " + track.number) + " · MKV";
      installSubtitleVTT(result.vtt, label, track.language, track.number);
      rememberEmbeddedSubtitle(track);
      status("Embedded MKV text subtitles loaded.", true);
    } catch (error) {
      if (controller.signal.aborted || epoch !== state.subtitleEpoch ||
          current() !== item) return;
      state.mkvSubtitleAbort = null;
      state.mkvSubtitlePending = false;
      updateSubtitleStatus();
      status("Couldn't read embedded MKV subtitles: " +
        (error && error.message ? error.message : "Unknown format"));
    }
  };
  const loadPgsTrack = async track => {
    const item = current();
    if (!item || !item.file || !window.DKPGS ||
        !window.DKPGS.canRender(track.codec)) return;
    clearSubtitles();
    chooseSubtitleTrack(null);
    const epoch = state.subtitleEpoch;
    const controller = new AbortController();
    state.mkvSubtitleAbort = controller;
    state.mkvSubtitlePending = true;
    updateSubtitleStatus();
    status("Reading embedded PGS graphics…");
    try {
      const result = await window.DKPGS.extract(item.file,track,
        {signal:controller.signal});
      if (controller.signal.aborted || epoch !== state.subtitleEpoch ||
          current() !== item) return;
      state.mkvSubtitleAbort = null;
      state.mkvSubtitlePending = false;
      state.pgsEvents = result.events;
      state.subtitleRenderer = window.DKPGS;
      state.activePgsTrack = {
        number:track.number,label:track.name || track.language || "PGS",codec:"PGS"
      };
      state.pgsLastFrame = null;
      rememberEmbeddedSubtitle(track);
      updateSubtitleStatus();
      syncPgsOverlay();
      status(result.damaged?"PGS subtitles loaded; "+result.damaged+" damaged packet(s) skipped.":"PGS subtitles loaded.",true);
    } catch (error) {
      if (controller.signal.aborted || epoch !== state.subtitleEpoch ||
          current() !== item) return;
      state.mkvSubtitleAbort = null;
      state.mkvSubtitlePending = false;
      updateSubtitleStatus();
      status("Couldn't read PGS subtitles: " +
        (error && error.message ? error.message : "Unknown format"));
    }
  };
  const loadVobSubTrack = async track => {
    const item = current();
    if (!item?.file || !window.DKVobSub?.canRender(track.codec)) return;
    clearSubtitles();
    chooseSubtitleTrack(null);
    const epoch = state.subtitleEpoch;
    const controller = new AbortController();
    state.mkvSubtitleAbort = controller;
    state.mkvSubtitlePending = true;
    updateSubtitleStatus();
    status("Reading embedded VobSub graphics…");
    try {
      const result = await window.DKVobSub.extract(item.file,track,
        {signal:controller.signal});
      if (controller.signal.aborted || epoch !== state.subtitleEpoch ||
          current() !== item) return;
      state.mkvSubtitleAbort = null;
      state.mkvSubtitlePending = false;
      state.pgsEvents = result.events;
      state.subtitleRenderer = window.DKVobSub;
      state.activePgsTrack = {
        number:track.number,label:track.name || track.language || "VobSub",
        codec:"VobSub"
      };
      state.pgsLastFrame = null;
      rememberEmbeddedSubtitle(track);
      updateSubtitleStatus();
      syncPgsOverlay();
      status("Embedded VobSub subtitles loaded locally.",true);
    } catch (error) {
      if (controller.signal.aborted || epoch !== state.subtitleEpoch ||
          current() !== item) return;
      state.mkvSubtitleAbort = null;
      state.mkvSubtitlePending = false;
      updateSubtitleStatus();
      status("Couldn't decode VobSub subtitles: " +
        (error?.message || "Unsupported packet"));
    }
  };
  const restoreEmbeddedSubtitlePreference = item => {
    if (!item || item !== current() || state.mkvSubtitlePending ||
        state.activePgsTrack || state.activeEmbeddedTrack !== null) return;
    const saved = state.embeddedSubtitlePreferences[item.key];
    if (!saved || !Number.isInteger(saved.number)) return;
    const track = (item.embeddedSubtitles || []).find(t => t.number === saved.number);
    if (!track) return;
    if (window.DKPGS?.canRender(track.codec)) void loadPgsTrack(track);
    else if (window.DKVobSub?.canRender(track.codec)) void loadVobSubTrack(track);
    else if (window.DKMkvSubtitles?.canExtract(track.codec))
      void loadEmbeddedTrack(track);
  };
  // Standalone transport artwork follows the approved six-button reference.
  // Keep the existing buttons, keyboard bindings and ten-second actions.
  const modernTransport=Boolean(window.DKLibraryBridge?.internalPages);
  const transportGlyphs={
    previous:'<path d="M5 5v14M19 5l-10 7 10 7z"/>',
    rewind10:'<path d="M11 7.5 4 12l7 4.5zM20 7.5 13 12l7 4.5z" fill="currentColor" stroke-linejoin="round"/>',
    play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z" fill="currentColor" stroke="none"/>',
    pause:'<circle cx="12" cy="12" r="9"/><path d="M9 8v8m6-8v8" stroke-width="2.5"/>',
    forward10:'<path d="m4 7.5 7 4.5-7 4.5zM13 7.5 20 12l-7 4.5z" fill="currentColor" stroke-linejoin="round"/>',
    stop:'<rect x="4.5" y="4.5" width="15" height="15" rx="2"/>',
    next:'<path d="M19 5v14M5 5l10 7-10 7z"/>'
  };
  const setTransportGlyph=(id,name)=>{
    const button=byId(id);
    if(button.dataset.transportGlyph===name)return;
    button.innerHTML='<svg class="dk-transport-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+transportGlyphs[name]+'</svg>';
    button.dataset.transportGlyph=name;
  };
  if(modernTransport){
    for(const id of ["previous","rewind10","forward10","stop","next"])setTransportGlyph(id,id);
    setTransportGlyph("playPause","pause");
  }
  // A single franchise, not a union of unrelated custom collections.
  function collectionNeighbours(rows,finished,groups,identity,preferred){
    const eligible=r=>r&&!r.missing&&!r.unavailable&&!r.userHidden&&!r.resetArchived&&!r.scopeExcluded&&!/(?:^|[ ._-])sample(?:[ ._-]|$)/i.test(r.filename||"");
    if(!finished||!eligible(finished))return null;
    const norm=v=>String(v||"").normalize("NFKC").trim().toLocaleLowerCase();
    const available=rows.filter(eligible),movieKey=r=>identity(r)||r.id;
    let ordered=[],label="";
    if(finished.kind==="tv"){
      const valid=r=>r.kind==="tv"&&norm(r.series||r.title)===norm(finished.series||finished.title)&&Number.isInteger(Number(r.season))&&Number(r.season)>0&&Number.isInteger(Number(r.episode))&&Number(r.episode)>0;
      if(!valid(finished))return null;
      const slots=new Map();for(const r of available.filter(valid)){const key=Number(r.season)+":"+Number(r.episode);if(!slots.has(key)||r.id===finished.id)slots.set(key,r);}
      ordered=[...slots.values()].sort((a,b)=>Number(a.season)-Number(b.season)||Number(a.episode)-Number(b.episode));
      label=finished.series||finished.title;
    }else if(finished.kind==="movie"){
      const key=movieKey(finished),copies=available.filter(r=>r.kind==="movie"&&movieKey(r)===key),ids=new Set(copies.map(r=>r.id));
      const candidates=(groups||[]).filter(g=>!g.smart&&!/^(favorites|favourites)$/i.test(g.name||"")&&g.members?.some(id=>ids.has(id)));
      const explicit=norm(finished.movieDetails?.collectionName);
      candidates.sort((a,b)=>Number(norm(b.name)===explicit&&!!explicit)-Number(norm(a.name)===explicit&&!!explicit)||Number(!!b.automatic)-Number(!!a.automatic)||String(a.name).localeCompare(String(b.name)));
      const group=candidates[0];if(!group)return null;label=group.name;
      const members=new Set(group.members),keys=new Set(available.filter(r=>r.kind==="movie"&&members.has(r.id)).map(movieKey));keys.add(key);
      const slots=new Map();for(const r of available){if(r.kind!=="movie"||!keys.has(movieKey(r)))continue;const k=movieKey(r);if(!slots.has(k))slots.set(k,[]);slots.get(k).push(r);}
      ordered=[...slots.values()].map(c=>c.find(r=>r.id===finished.id)||preferred(c)[0]||c[0]);
      const release=(a,b)=>(Number(a.year)||9999)-(Number(b.year)||9999)||String(a.movieDetails?.releaseDate||"").localeCompare(String(b.movieDetails?.releaseDate||""))||String(a.title||"").localeCompare(String(b.title||""));
      ordered.sort(group.order==="title"?(a,b)=>String(a.title||"").localeCompare(String(b.title||"")):group.order==="newest"?(a,b)=>(Number(b.year)||0)-(Number(a.year)||0)||release(a,b):release);
    }else return null;
    const at=ordered.findIndex(r=>r.id===finished.id);
    if(at<0)return null;
    return {label,previous:ordered[at-1]||null,next:ordered[at+1]||null};
  }
  let collectionNavigation=null,collectionNavigationEpoch=0,collectionNavigationBusy=false;
  function refreshCollectionNavigation(item){
    const epoch=++collectionNavigationEpoch;collectionNavigation=null;
    if(!item||item.kind!=="file"||item.audio||!window.DKLibraryBridge?.internalPages||!window.DKLibraryStore||!(item.libraryId||item.file?.nativeId))return;
    void (async()=>{
      try{
        const rows=await window.DKLibraryStore.entries();
        if(epoch!==collectionNavigationEpoch||current()!==item)return;
        const finished=rows.find(r=>r.id===(item.libraryId||item.file?.nativeId));if(!finished)return;
        const api=window.DKCollections;api?.reload?.();api?.rebuildLocal(rows);
        const neighbours=collectionNeighbours(rows,finished,api?.groups()||[],r=>api?.movieIdentity(r)||r.id,c=>api?.choosePreferredVersion(c)||c);
        if(epoch!==collectionNavigationEpoch||current()!==item)return;
        if(neighbours)collectionNavigation={item,...neighbours};updateButtons();
      }catch(_){}
    })();
  }
  function collectionStep(direction){
    const nav=collectionNavigation;if(nav?.item!==current()||!nav)return false;
    const row=direction<0?nav.previous:nav.next;if(!row||collectionNavigationBusy)return true;
    collectionNavigationBusy=true;updateButtons();cancelNextCountdown();episodeFlow?.reset();
    void openFromLibrary(row.id).finally(()=>{collectionNavigationBusy=false;updateButtons();});return true;
  }
  const updateButtons = () => {
    const item = current();
    const isPlaying = !!item && (!media.paused&&!media.ended||item.kind==="network"&&item.autoplayRequested&&item.streamBuffering&&!state.stopped);
    if(modernTransport)setTransportGlyph("playPause",isPlaying?"play":"pause");
    else byId("playPause").textContent = isPlaying ? "▶" : "⏸";
    byId("playPause").classList.toggle("is-playing", isPlaying);
    byId("playPause").setAttribute("aria-label", isPlaying ? "Pause" : "Play");
    byId("playPause").title = isPlaying ? "Pause" : "Play";
    ["playPause", "stop"].forEach(id => { byId(id).disabled = !item; });
    const radio=isLiveRadio(item),antennaNavigation=item?.kind==="network"&&(item.networkTransport==="atsc"||radio);
    byId("rate").disabled=radio;if(radio&&media.playbackRate!==1){media.playbackRate=1;byId("rate").value="1";}
    if(radio){if(modernTransport)setTransportGlyph("playPause","play");byId("playPause").title="Start radio";byId("playPause").setAttribute("aria-label","Start radio");byId("playPause").disabled=!state.stopped&&!media.paused;byId("stop").disabled=state.stopped;byId("stop").title="Stop radio";byId("stop").setAttribute("aria-label","Stop radio");}else{byId("stop").title="Stop";byId("stop").setAttribute("aria-label","Stop");}
    byId("previous").disabled = !antennaNavigation&&(state.current < 0 ||
      (state.current === 0 && !(playbackOrder.loop === "all" && state.queue.length > 1)));
    byId("next").disabled = !antennaNavigation&&(state.current < 0 ||
      (state.current >= state.queue.length - 1 &&
       !(playbackOrder.loop === "all" && state.queue.length > 1)));
    const nav=collectionNavigation?.item===item?collectionNavigation:null;
    // For a known franchise or series, these two buttons navigate that sequence.
    // The explicit Up Next queue remains independently selectable.
    for(const [id,row] of [["previous",nav?.previous],["next",nav?.next]]){
      const b=byId(id);if(nav&&!antennaNavigation)b.disabled=!row||collectionNavigationBusy;
      const title=id==="previous"?"Previous":"Next";b.title=row?title+": "+(row.title||row.filename):title;b.setAttribute("aria-label",b.title);
    }
    byId("clearQueue").disabled = state.current >= 0 ? state.current >= state.queue.length - 1 : state.queue.length === 0;
    byId("addSubtitles").disabled = !item;
    const muted = userMuted || volumePercent === 0;
    byId("mute").classList.toggle("is-muted", muted);
    byId("mute").setAttribute("aria-label", muted ? "Unmute" : "Mute");
    byId("mute").title = muted ? "Unmute" : "Mute";
    updateOrderButtons();
  };
  const updateTime = () => {
    const live=current()?.networkTransport==="virtual"&&!current()?.tvReplay;if(live){const p=current().programme,at=Date.now()/1000,length=p?Math.max(0,p.end-p.start):0,position=p?Math.max(0,Math.min(length,at-p.start)):0;byId("currentTime").textContent=p?time(position):"LIVE";byId("duration").textContent=p?(p.estimated?"~":"")+time(length):"LIVE";byId("seek").disabled=true;byId("rewind10").disabled=true;byId("forward10").disabled=true;byId("seek").value=length?String(Math.round(1000*position/length)):"0";chapterMarkers.replaceChildren();syncChapterThumb();return;}
    const length = playbackDuration();
    const position = scrubTarget?.item===current()&&scrubTarget.epoch===current()?.playbackEpoch?scrubTarget.at:validSeek(pendingSeek)?pendingSeek.at:playbackSeconds();
    const seekable = Number.isFinite(length) && length > 0;
    byId("currentTime").textContent = time(position);
    byId("duration").textContent = seekable ? time(length) : "0:00";
    byId("seek").disabled = !current() || !seekable;
    byId("rewind10").disabled = !current() || !seekable || state.stopped;
    byId("forward10").disabled = !current() || !seekable || state.stopped;
    byId("seek").value = seekable ? String(Math.max(0, Math.min(1000, Math.round(1000 * position / length)))) : "0";
    syncChapterThumb();
    if(!activeAB())refreshSegmentSkip();
  };
  const queueHover = window.DKQueueHover && window.DKQueueHover.create({
    makeVideo: () => document.createElement("video")
  });
  // Native chapter cues and embedded metadata take priority. The standalone
  // timeline divides videos without usable chapter boundaries into ten sections.
  const chapterPicker = byId("chapterPicker");
  // Fullscreen and float mode move only #screen; keep the visible chapter
  // selector inside that surface so it remains accessible in both modes.
  if (chapterPicker.parentElement !== screen) screen.append(chapterPicker);
  const chapterEntries = byId("chapterEntries");
  const standaloneChapters=Boolean(window.DKLibraryBridge?.internalPages);
  const chapterMarkers=document.createElement("div");
  chapterMarkers.className="dk-chapter-markers";
  chapterMarkers.setAttribute("role","group");
  chapterMarkers.setAttribute("aria-label",window.DKLocale?.t("Chapters")||"Chapters");
  let chapterMarkerSignature="",chapterMarkerItem=null;
  function syncChapterThumb(){const seek=byId("seek"),fraction=Math.max(0,Math.min(1,Number(seek.value)/Number(seek.max||1000)));seek.style.setProperty("--dk-seek-progress",(fraction*100)+"%");if(!chapterMarkers.isConnected)return;const width=chapterMarkers.clientWidth;if(!width)return;for(const marker of chapterMarkers.children){const at=parseFloat(marker.style.left)/100;marker.classList.toggle("dk-marker-under-thumb",Math.abs(at-fraction)*width<12);}}
  byId("seek").addEventListener("input",syncChapterThumb);
  if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(syncChapterThumb);observer.observe(byId("seek"));}
  if(standaloneChapters){
    byId("chapters").remove();
    chapterPicker.remove();
    byId("seek").after(chapterMarkers);
    byId("languageSelect").addEventListener("change",()=>queueMicrotask(updateChapterMarkers));
  }
  const getChapterEntries = () => {
    const item = current();
    if (!item) return [];
    const entries = [...(Array.isArray(item.chapters) ? item.chapters : [])];
    try {
      for (const track of Array.from(media.textTracks || [])) {
        if (track.kind !== "chapters") continue;
        if (track.mode === "disabled") {
          try { track.mode = "hidden"; } catch (_) {}
        }
        for (const cue of Array.from(track.cues || []))
          entries.push({startTime:cue.startTime,text:cue.text || "Chapter"});
      }
    } catch (_) {}
    return entries.filter(ch=>Number.isFinite(ch.startTime) && ch.startTime >= 0)
      .sort((a,b)=>a.startTime-b.startTime)
      .filter((ch,i,list)=>i===0 || Math.abs(ch.startTime-list[i-1].startTime)>.01)
      .slice(0,500);
  };
  const updateChapterMarkers = () => {
    if(standaloneChapters){
      const item=current(),length=playbackDuration();
      const usable=Boolean(item&&!state.stopped&&Number.isFinite(length)&&length>0);
      let entries=usable?getChapterEntries().filter(ch=>ch.startTime>0&&ch.startTime<length):[];
      // Zero and the end of the video are implicit boundaries, not ticks.
      // Never persist synthetic chapters or mix them with embedded ones.
      if(usable&&!item.audio&&!item.file?.dvdToken&&!entries.length){
        entries=Array.from({length:9},(_,i)=>({
          startTime:length*(i+1)/10,text:"Virtual chapter",virtual:true,number:i+2
        }));
      }
      const signature=JSON.stringify([length,entries,window.DKLocale?.get()]);
      if(item===chapterMarkerItem&&signature===chapterMarkerSignature)return;
      chapterMarkerItem=item;chapterMarkerSignature=signature;
      chapterMarkers.replaceChildren();
      for(const chapter of entries){
        const marker=document.createElement("button");
        marker.type="button";marker.className="dk-chapter-marker";
        marker.style.left=(100*chapter.startTime/length)+"%";
        const raw=String(chapter.text||"Chapter");
        const label=chapter.virtual?
          (window.DKLocale?.t("Virtual chapter")||"Virtual chapter")+" "+chapter.number:
          raw.replace(/^Chapter(?=\s|$)/,window.DKLocale?.t("Chapter")||"Chapter");
        marker.title=label+" · "+time(chapter.startTime);
        marker.setAttribute("aria-label",marker.title);
        marker.addEventListener("pointerdown",event=>event.stopPropagation());
        marker.addEventListener("click",event=>{
          event.stopPropagation();
          if(current()===item&&!state.stopped){
            setPlaybackPosition(chapter.startTime);
            updateTime();
          }
        });
        chapterMarkers.append(marker);
      }
      syncChapterThumb();
      return;
    }
    const available = getChapterEntries().length > 0 && !state.stopped;
    const button = byId("chapters");
    button.disabled = !available;
    button.title = available ? "Select chapters" : "No chapters available";
    if (!available) chapterPicker.hidden = true;
  };
  const showChapterPicker = () => {
    const chapters = getChapterEntries();
    if (!chapters.length) return;
    chapterEntries.replaceChildren();
    for (const chapter of chapters) {
      const button = document.createElement("button");
      button.type = "button";
      const timestamp = document.createElement("time");
      timestamp.textContent = time(chapter.startTime);
      const title = document.createElement("span");
      title.textContent = String(chapter.text || "Chapter").slice(0,200);
      button.append(timestamp,title);
      button.addEventListener("click",()=>{
        setPlaybackPosition(chapter.startTime);
        chapterPicker.hidden = true;
        updateTime();
      });
      chapterEntries.append(button);
    }
    chapterPicker.hidden = !chapterPicker.hidden;
    if (!chapterPicker.hidden) chapterEntries.querySelector("button")?.focus();
  };
  if(!standaloneChapters){
    byId("chapters").addEventListener("click",showChapterPicker);
    byId("closeChapters").addEventListener("click",()=>{chapterPicker.hidden=true;});
  }
  const mergeChapters=(item,entries)=>{
    if(!Array.isArray(entries)||!entries.length)return;
    item.chapters=[...entries,...(item.chapters||[])].filter(ch=>Number.isFinite(ch.startTime)&&ch.startTime>=0)
      .sort((a,b)=>a.startTime-b.startTime)
      .filter((ch,i,list)=>i===0||Math.abs(ch.startTime-list[i-1].startTime)>.01).slice(0,500);
    if(current()===item){updateChapterMarkers();refreshSegmentSkip();}
  };
  if(standaloneChapters&&window.DKSegmentSkip){
    const key="dk-kinehall.segment-skip.v1",stored=read(key,{});
    const options={enabled:stored?.enabled!==false,autoIntro:stored?.autoIntro===true,autoCredits:stored?.autoCredits===true,autoCommercial:stored?.autoCommercial===true};
    const markerKey="dk-kinehall.manual-segments.v1";let manual=read(markerKey,{});if(!manual||Array.isArray(manual)||typeof manual!=="object")manual={};
    const commercialKey="dk-kinehall.commercial-markers.v1";let commercial=read(commercialKey,{});if(!commercial||Array.isArray(commercial)||typeof commercial!=="object")commercial={};
    const local=(en,ru)=>window.DKLocale?.pair(en,ru)??(document.documentElement.lang==="ru"?ru:en);
    const overlay=document.createElement("button");overlay.type="button";overlay.id="dkSegmentSkip";overlay.className="dk-segment-skip";overlay.hidden=true;screen.append(overlay);
    const section=document.createElement("section");section.className="player-settings-section";section.id="segmentSkipSettings";
    const heading=document.createElement("strong");heading.textContent=local("Intro and credits","Заставки и титры");section.append(heading);
    function setting(id,prop,en,ru){
      const label=document.createElement("label"),input=document.createElement("input"),text=document.createElement("span");
      input.type="checkbox";input.id=id;input.checked=options[prop];text.textContent=local(en,ru);label.append(input,text);section.append(label);
      input.addEventListener("change",()=>{options[prop]=input.checked;write(key,options);refreshSegmentSkip();});
      return input;
    }
    setting("showSegmentSkip","enabled","Show Skip Intro and Skip Credits buttons","Показывать кнопки пропуска заставки и титров");
    setting("autoSkipIntro","autoIntro","Automatically skip marked intros","Автоматически пропускать отмеченные заставки");
    setting("autoSkipCredits","autoCredits","Automatically skip bounded credits","Автоматически пропускать титры с известной границей");
    setting("autoSkipCommercial","autoCommercial","Automatically skip approved commercial breaks","Автоматически пропускать подтверждённую рекламу");
    const note=document.createElement("p");note.className="helper";note.textContent=local("Skipping is manual by default. Named chapter boundaries and your saved markers are supported. Final credits are never skipped automatically.","По умолчанию пропуск выполняется вручную. Поддерживаются только именованные главы. Финальные титры не пропускаются автоматически.");
    section.append(note);byId("playerSettingsPanel").append(section);
    const markerBox=document.createElement("div"),markerHeading=document.createElement("strong"),markerKind=document.createElement("select"),markerStart=document.createElement("input"),markerEnd=document.createElement("input"),markerStatus=document.createElement("p");
    markerBox.dataset.mediaOnly="true";markerHeading.textContent="Custom intro and credits markers";markerStatus.className="helper";markerKind.setAttribute("aria-label","Marker type");
    for(const [value,label] of [["intro","Intro"],["credits","Credits"]]){const o=document.createElement("option");o.value=value;o.textContent=label;markerKind.append(o);}
    for(const [input,label] of [[markerStart,"Start seconds"],[markerEnd,"End seconds"]]){input.type="number";input.min="0";input.step=".1";input.placeholder=label;input.setAttribute("aria-label",label);}
    const markerButton=(label,fn)=>{const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=label;b.addEventListener("click",fn);return b;};
    const markerEligible=item=>!!(item?.file&&!item.file.dvdToken&&!item.audio&&!state.stopped&&Number.isFinite(playbackDuration())&&playbackDuration()>0);
    let markerItem=null,markerEpoch=null;
    function paintMarkerEditor(force=false){const item=current();if(!force&&markerItem===item&&markerEpoch===item?.playbackEpoch)return;markerItem=item;markerEpoch=item?.playbackEpoch;const saved=markerEligible(item)?window.DKSegmentSkip.manual(manual[item.key],playbackDuration()).find(s=>s.kind===markerKind.value):null;markerStart.value=saved?String(saved.start):"";markerEnd.value=saved?String(saved.end):"";markerStatus.textContent=saved?"Saved: "+time(saved.start)+" – "+time(saved.end):"Choose start and end positions for this file.";}
    markerKind.addEventListener("change",()=>paintMarkerEditor(true));
    const capture=input=>{const item=current();if(!markerEligible(item))return;const at=playbackSeconds();if(Number.isFinite(at))input.value=String(Math.round(at*10)/10);};
    const saveMarker=markerButton("Save marker",()=>{const item=current(),length=playbackDuration();if(!markerEligible(item)||!markerStart.value||!markerEnd.value){markerStatus.textContent="Open a local video and choose both positions.";return;}const kind=markerKind.value,validated=window.DKSegmentSkip.manual([{kind,start:Number(markerStart.value),end:Number(markerEnd.value)}],length)[0];if(!validated){markerStatus.textContent="Invalid marker. End must be within this file and at least 3 seconds after start.";return;}const existing=Array.isArray(manual[item.key])?manual[item.key]:[];manual[item.key]=[...existing.filter(s=>s.kind!==kind),validated].slice(0,2);const keys=Object.keys(manual);for(const k of keys.slice(0,Math.max(0,keys.length-1000)))delete manual[k];write(markerKey,manual);paintMarkerEditor(true);refreshSegmentSkip();});
    const clearMarker=markerButton("Clear selected marker",()=>{const item=current();if(!markerEligible(item))return;const list=Array.isArray(manual[item.key])?manual[item.key]:[];const next=list.filter(s=>s.kind!==markerKind.value);if(next.length)manual[item.key]=next;else delete manual[item.key];write(markerKey,manual);paintMarkerEditor(true);refreshSegmentSkip();});
    const endFile=markerButton("Use file end",()=>{if(markerEligible(current()))markerEnd.value=String(playbackDuration());});
    markerBox.append(markerHeading,markerKind,markerStart,markerButton("Use current start",()=>capture(markerStart)),markerEnd,markerButton("Use current end",()=>capture(markerEnd)),endFile,saveMarker,clearMarker,markerStatus);section.append(markerBox);
    const scanAds=document.createElement("button"),adResults=document.createElement("div");scanAds.type="button";scanAds.className="btn small";scanAds.dataset.mediaOnly="true";adResults.dataset.mediaOnly="true";
    scanAds.textContent=local("Find possible commercial breaks","Найти возможные рекламные паузы");section.append(scanAds,adResults);
    let adBusy=false;
    scanAds.addEventListener("click",async()=>{
      const item=current();if(adBusy||!item?.file||item.file.dvdToken||item.audio||!window.DKCodecBridge?.commercialCandidates)return;
      adBusy=true;scanAds.disabled=true;adResults.textContent=local("Analysing local video…","Анализ местного видео…");
      try{
        const rows=await window.DKCodecBridge.commercialCandidates(item.file);if(current()!==item)return;
        adResults.replaceChildren();const warning=document.createElement("p");warning.textContent=local("Possible breaks only. Preview and approve individually; false matches are possible.","Только возможные паузы. Просмотрите и подтвердите каждую; возможны ошибки.");adResults.append(warning);
        const clear=document.createElement("button");clear.type="button";clear.className="btn small";clear.textContent=local("Clear approved breaks","Удалить подтверждённые паузы");clear.addEventListener("click",()=>{delete commercial[item.key];write(commercialKey,commercial);refreshSegmentSkip();adResults.replaceChildren();});adResults.append(clear);
        for(const r of rows.slice(0,60)){
          const line=document.createElement("div"),label=document.createElement("span"),preview=document.createElement("button"),approve=document.createElement("button");
          label.textContent=time(r.start)+" – "+time(r.end);preview.type=approve.type="button";preview.className=approve.className="btn small";preview.textContent=local("Preview","Просмотр");approve.textContent=local("Approve","Подтвердить");
          preview.addEventListener("click",()=>{if(current()===item)setPlaybackPosition(r.start);});
          approve.addEventListener("click",()=>{if(current()!==item)return;const list=Array.isArray(commercial[item.key])?commercial[item.key]:[];if(!list.some(x=>x.start===r.start&&x.end===r.end))commercial[item.key]=[...list,r].slice(0,60);const keys=Object.keys(commercial);for(const k of keys.slice(0,Math.max(0,keys.length-200)))delete commercial[k];write(commercialKey,commercial);approve.disabled=true;refreshSegmentSkip();});
          line.append(label,preview,approve);adResults.append(line);
        }
      }catch(_){adResults.textContent=local("Commercial analysis unavailable.","Анализ рекламы недоступен.");}finally{adBusy=false;scanAds.disabled=false;}
    });
    let lastItem=null,lastEpoch=null,lastAt=NaN,shown=null,cachedRows=null,cachedLength=null,cachedSegments=[],cachedLanguage="",lastLabel="";
    const used=new Set();
    const hide=()=>{shown=null;overlay.hidden=true;};
    function refresh(){
      const item=current(),at=playbackSeconds(),length=playbackDuration();
      paintMarkerEditor();
      if(item!==lastItem||item?.playbackEpoch!==lastEpoch){
        lastItem=item;lastEpoch=item?.playbackEpoch;lastAt=NaN;used.clear();cachedRows=null;cachedLength=null;hide();
      }
      if(!item||item.audio||!item.file||item.file.dvdToken||state.stopped||!options.enabled||!Number.isFinite(at)||!Number.isFinite(length)||length<=0){lastAt=NaN;hide();return;}
      const rows=getChapterEntries();
      const signature=rows.map(c=>[c.startTime,c.endTime,c.text,c.virtual].join("\u0001")).join("\u0002");
      if(signature!==cachedRows||length!==cachedLength){cachedRows=signature;cachedLength=length;cachedSegments=window.DKSegmentSkip.identify(rows,length);}
      const approved=(Array.isArray(commercial[item.key])?commercial[item.key]:[]).filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&s.end<length-.5).map(s=>({...s,kind:"commercial",autoSafe:true}));
      const customSegments=window.DKSegmentSkip.manual(manual[item.key],length),overridden=new Set(customSegments.map(s=>s.kind));
      const segment=[...customSegments,...cachedSegments.filter(s=>!overridden.has(s.kind)),...approved].find(s=>at>=s.start&&at<s.end-.1);
      const prior=lastAt;lastAt=at;
      if(!segment){hide();return;}
      const tag=segment.kind+":"+segment.start+":"+segment.end;
      shown={item,epoch:item.playbackEpoch,tag,segment};
      const language=window.DKLocale?.get()||document.documentElement.lang;
      if(lastLabel!==segment.kind||cachedLanguage!==language){
        lastLabel=segment.kind;cachedLanguage=language;
        overlay.textContent=segment.kind==="intro"?local("Skip Intro","Пропустить заставку"):segment.kind==="commercial"?local("Skip Commercials","Пропустить рекламу"):local("Skip Credits","Пропустить титры");
      }
      overlay.hidden=false;
      const natural=Number.isFinite(prior)&&at>=prior&&at-prior<=2.5&&(prior<segment.start||segment.start===0&&prior===0&&at<=2.5);
      const automatic=segment.kind==="intro"?options.autoIntro:segment.kind==="commercial"?options.autoCommercial:options.autoCredits;
      if(automatic&&segment.autoSafe&&natural&&!media.paused&&!media.seeking&&!used.has(tag)){
        used.add(tag);hide();try{setPlaybackPosition(segment.end);}catch(_){}
      }
    }
    refreshSegmentSkip=refresh;
    overlay.addEventListener("pointerdown",e=>e.stopPropagation());
    overlay.addEventListener("dblclick",e=>e.stopPropagation());
    overlay.addEventListener("click",e=>{
      e.stopPropagation();const choice=shown;
      if(!choice||choice.item!==current()||choice.epoch!==current()?.playbackEpoch||state.stopped)return;
      const at=playbackSeconds();
      if(at<choice.segment.start||at>=choice.segment.end)return;
      used.add(choice.tag);hide();
      try{setPlaybackPosition(choice.segment.end);}catch(_){}
    });
    for(const event of ["loadedmetadata","loadeddata","seeked","seeking","emptied","ended","pause","play"])media.addEventListener(event,refresh);
    new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  }
  let dragItem = null;
  const clearDropMarkers = () => {
    for (const li of queueView.children)
      li.classList.remove("queue-dragging","queue-drop-before","queue-drop-after");
  };
  const moveQueueItem = (source,target,after=false) => {
    const from=state.queue.indexOf(source);
    if (from<0 || !target || source===target) return false;
    const nowPlaying=current();
    state.queue.splice(from,1);
    const targetIndex=state.queue.indexOf(target);
    if (targetIndex<0) {state.queue.splice(from,0,source); return false;}
    state.queue.splice(targetIndex+(after?1:0),0,source);
    state.current=state.queue.indexOf(nowPlaying);
    rememberQueueSequence();
    renderQueue(); // Only queue DOM changes; media.src and playback remain intact.
    return true;
  };
  const programmeTitle=p=>p?(p.kind==="tv"?[p.series,p.season&&p.episode?"S"+String(p.season).padStart(2,"0")+"E"+String(p.episode).padStart(2,"0"):"",p.title].filter(Boolean).join(" · "):p.title+(p.year?" ("+p.year+")":"")):"";
  const programmeOverlay=document.createElement("div");programmeOverlay.className="dk-virtual-now";programmeOverlay.hidden=true;screen.append(programmeOverlay);
  const radioDisplay=document.createElement("div");radioDisplay.className="dk-radio-display";radioDisplay.hidden=true;
  const radioPanel=document.createElement("div");radioPanel.className="dk-radio-face";
  const radioLogo=document.createElement("img");radioLogo.alt="Station artwork";radioLogo.hidden=true;
  const radioIdentity=document.createElement("div");radioIdentity.className="dk-radio-identity";
  const radioNetwork=document.createElement("small"),radioName=document.createElement("strong"),radioTitle=document.createElement("span"),radioClock=document.createElement("small");

  const radioWikiButton=document.createElement("button");radioWikiButton.type="button";radioWikiButton.className="btn small";radioWikiButton.textContent="Station Wiki";radioWikiButton.hidden=true;
  const openStationWiki=()=>{const id=current()?.radioStationId;if(id)void window.DKLibraryBridge?.virtualTV?.("radio-wiki",id).catch(e=>status(String(e.message||e)));};
  radioWikiButton.addEventListener("click",event=>{event.stopPropagation();openStationWiki();});
  radioDisplay.addEventListener("click",event=>{event.stopPropagation();cancelVideoClick();revealControls();if(!event.target.closest("button")){void openRadioWheel();}});
  radioDisplay.tabIndex=0;radioDisplay.setAttribute("aria-label","Radio display. Select to change station.");
  radioDisplay.addEventListener("keydown",event=>{if(event.target===radioDisplay&&["Enter"," "].includes(event.key)){event.preventDefault();void openRadioWheel();}});
  let wheelDialog=null,wheelBusy=false;
  async function openRadioWheel(){
   const bridge=window.DKLibraryBridge,item=current();if(wheelBusy||wheelDialog?.open||!item?.radioStationId||!bridge?.radioWheel)return;
   wheelBusy=true;let rows;try{rows=await bridge.radioWheel("list");}catch(e){status(String(e.message||e));return;}finally{wheelBusy=false;}
   if(current()!==item||state.stopped||!Array.isArray(rows)||!rows.length)return;
   const dlg=document.createElement("dialog");wheelDialog=dlg;dlg.className="dk-radio-station-menu";dlg.setAttribute("aria-label","Radio stations");
   const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
   const button=(text,fn,cls="")=>{const b=el("button",cls,text);b.type="button";b.onclick=fn;return b;};
   const head=el("header","dk-radio-menu-head"),close=button("×",()=>dlg.close());close.setAttribute("aria-label","Close station menu");head.append(el("h2","","Radio stations"),close);
   const filters=el("div","dk-radio-menu-filters"),group=el("select"),search=el("input"),list=el("div","dk-radio-menu-list"),foot=el("div","dk-radio-menu-footer"),message=el("span"),count=el("span");
   group.setAttribute("aria-label","Radio network");search.type="search";search.placeholder="Search stations";search.setAttribute("aria-label","Search radio stations");
   const networks=[...new Set(rows.map(r=>r.network||"Other"))].sort();for(const name of ["All networks",...networks]){const option=el("option","",name);option.value=name==="All networks"?"":name;group.append(option);}
   group.value=rows.find(r=>r.id===item.radioStationId)?.network||"";filters.append(group,search);
   let page=0,tuning=false;const size=80;
   const tune=async row=>{if(tuning||current()!==item||state.stopped)return;tuning=true;message.textContent="Tuning "+row.name+"…";try{await bridge.radioWheel("tune",{id:row.id,token:item.tvOriginal?.token||item.networkToken});dlg.close();}catch(e){message.textContent=String(e.message||e);tuning=false;}};
   const previous=button("Previous",()=>{page--;paint();}),next=button("Next",()=>{page++;paint();}),off=button("Radio Off",()=>{dlg.close();byId("stop")?.click();});
   function paint(){const q=search.value.trim().toLowerCase(),matching=rows.filter(r=>(!group.value||(r.network||"Other")===group.value)&&(!q||[r.name,r.country,r.network,r.number].join(" ").toLowerCase().includes(q)));const pages=Math.max(1,Math.ceil(matching.length/size));page=Math.max(0,Math.min(pages-1,page));list.replaceChildren();for(const row of matching.slice(page*size,(page+1)*size)){const b=button("",()=>void tune(row),"dk-radio-menu-row");const active=row.id===item.radioStationId;b.setAttribute("aria-pressed",String(active));if(radioArtAllowed(row.artwork)){const img=el("img");img.src=row.artwork;img.alt="";b.append(img);}else b.append(el("span","dk-radio-menu-symbol","♫"));const info=el("span","dk-radio-menu-copy");info.append(el("strong","",row.name),el("small","",[row.network,row.country,row.number?"CH "+row.number:""].filter(Boolean).join(" · ")));b.append(info,el("span","dk-radio-menu-onair",active?"ON AIR":""));list.append(b);}if(!matching.length)list.append(el("p","","No matching stations."));count.textContent=matching.length+" stations · "+(page+1)+" / "+pages;previous.disabled=page===0;next.disabled=page>=pages-1;list.scrollTop=0;}
   group.onchange=search.oninput=()=>{page=0;paint();};foot.append(off,previous,count,next);dlg.append(head,filters,list,message,foot);
   dlg.addEventListener("close",()=>{dlg.remove();if(wheelDialog===dlg)wheelDialog=null;radioDisplay.focus({preventScroll:true});},{once:true});
   dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close();});
   document.body.append(dlg);paint();dlg.showModal();search.focus();
  }
  const radioVizSlot=document.createElement("div");radioVizSlot.className="dk-radio-viz-slot";const radioBack=document.createElement("button");radioBack.type="button";radioBack.className="btn small";radioBack.textContent="← Radio Guide";radioBack.addEventListener("click",e=>{e.stopPropagation();void openTunedGuide();});const radioHeading=document.createElement("div");radioHeading.className="dk-radio-heading";radioHeading.append(radioName);radioIdentity.append(radioNetwork,radioHeading,radioTitle,radioClock,radioWikiButton,radioBack);radioPanel.append(radioLogo,radioIdentity,radioVizSlot);radioDisplay.append(radioPanel);screen.append(radioDisplay);
  const radioArtAllowed=src=>typeof src==="string"&&src.length<=400000&&/^data:image\/(?:png|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(src);
  function paintRadio(item,p){
   const on=!!(isLiveRadio(item)&&p?.kind==="radio"&&p.audioOnly&&!state.stopped);
   radioDisplay.hidden=!on;screen.classList.toggle("dk-radio-playing",on);const star=byId("dkNowFavourite"),home=byId("nowTitle")?.parentElement;if(star){if(on&&star.parentElement!==radioHeading)radioHeading.append(star);else if(!on&&home&&star.parentElement!==home)home.append(star);}if(!on){if(wheelDialog?.open)wheelDialog.close();return;}radioWikiButton.hidden=!item.radioWiki;
   queueMicrotask(()=>{if(current()===item&&!state.stopped){syncViz();}});
   const art=item.channelArtwork;if(radioArtAllowed(art)){if(radioLogo.getAttribute("src")!==art){radioLogo.src=art;}radioLogo.hidden=false;}else{radioLogo.removeAttribute("src");radioLogo.hidden=true;}
   radioNetwork.textContent=[p.network,p.number?"CH "+p.number:"",p.internet?"INTERNET RADIO":"MY RADIO"].filter(Boolean).join(" · ");
   radioName.textContent=p.channel||item.name;radioTitle.textContent=item.tvReplay?"Recorded radio replay":p.music?[p.music.artist,p.music.title].filter(Boolean).join(" · "):p.internet?"Live broadcast":"Song information unavailable";radioTitle.title=p.music?[p.music.album,p.music.year,p.music.source==="icy"?"Live broadcaster metadata":p.music.source==="tags"?"Embedded music tags":p.music.source==="chapters"?"Embedded track chapters":"Timed track list"].filter(Boolean).join(" · "):"";
   const span=Math.max(0,p.end-p.start),elapsed=Math.max(0,Math.min(span,Date.now()/1000-p.start));
   radioClock.textContent=item.tvReplay?"REPLAY · "+time(media.currentTime):p.internet?(media.paused?"TUNING":"ON AIR")+" · LIVE":p.hardware?"LIVE · ANTENNA":(media.paused?"TUNING":"ON AIR")+" · "+time(elapsed)+" / "+(p.estimated?"~":"")+time(span);
  }
  const paintProgramme=()=>{const item=current(),p=item?.networkTransport==="virtual"||isLiveRadio(item)?item.programme:null;paintRadio(item,p);programmeOverlay.hidden=!p||state.stopped||!radioDisplay.hidden;if(!p||state.stopped)return;const name=p.kind==="radio"&&p.music?[p.music.artist,p.music.title].filter(Boolean).join(" · "):programmeTitle(p);programmeOverlay.textContent=item.name+" · "+name;byId("nowTitle").textContent=name;byId("nowSource").textContent=item.name+(p.kind==="radio"?(p.internet?" · World Radio":" · My Radio"):" · Live TV");byId("nowSource").hidden=false;};
  // Never count a late tune-in, partial watch or a mere clock-based guide event.
  // Only an encoder-confirmed full programme and continuous decoded playback
  // can set watched status. Ambiguous decoder discontinuities fail closed.
  let liveWatch=null,lastLiveCompletion="";
  function observeLiveWatch(){
    const item=current(),w=liveWatch;if(!w)return;
    if(item!==w.item||item.playbackEpoch!==w.epoch||state.stopped){liveWatch=null;return;}
    if(media.paused||media.seeking||media.readyState<2)return;
    const position=Number(media.currentTime),at=performance.now();
    if(!Number.isFinite(position))return;
    if(w.first===null){if(position>.35){w.invalid=true;return;}w.first=position;w.last=position;w.at=at;return;}
    const delta=position-w.last,elapsed=(at-w.at)/1000;
    if(delta<-.05||delta>elapsed*Math.max(1,media.playbackRate)+.35||media.playbackRate!==1)w.invalid=true;
    else if(delta>0)w.played+=delta;
    w.last=position;w.at=at;
  }
  for(const event of ["timeupdate","playing"])media.addEventListener(event,observeLiveWatch);
  for(const event of ["seeking","ratechange","pause","error","emptied"])media.addEventListener(event,()=>{if(liveWatch?.first!==null&&liveWatch)liveWatch.invalid=true;});
  function trackLiveProgramme(item,p){
    const completed=p?.completed,w=liveWatch;
    if(completed?.instance&&completed.instance!==lastLiveCompletion&&w?.instance===completed.instance){
      observeLiveWatch();
      const length=completed.end-completed.start;
      // ffprobe durations are rounded up to whole seconds. Require the
      // encoder's successful end and at least the rounded-down media duration.
      if(!w.invalid&&w.item===item&&w.epoch===item.playbackEpoch&&completed.offsetAtStart===0&&!completed.estimated&&completed.id&&w.first!==null&&length>1&&w.played>=length-1){
        lastLiveCompletion=completed.instance;
        void window.DKLibraryStore?.setWatched([completed.id],true).catch(()=>{});
      }
    }
    if(!p?.instance||p.instance===liveWatch?.instance)return;
    liveWatch=p.offsetAtStart===0&&!p.estimated&&p.id&&["movie","tv"].includes(p.kind)?{item,epoch:item.playbackEpoch,instance:p.instance,first:null,last:0,at:0,played:0,invalid:false}:null;
    observeLiveWatch();
  }
  let programmePending=false;const pollProgramme=async()=>{const item=current();if(isLiveRadio(item)&&item.tvReplay&&!state.stopped){paintProgramme();return;}if(isLiveRadio(item)&&item.networkTransport!=="virtual"&&!state.stopped){if(programmePending)return;programmePending=true;try{const token=item.networkToken;const p=await window.DKLibraryBridge?.liveTvProgramme?.(token);if(current()!==item||state.stopped||item.networkToken!==token)return;if(p?.internet)item.programme=p;paintProgramme();}catch(_){}finally{programmePending=false;}return;}if(item?.networkTransport!=="virtual"||state.stopped){programmeOverlay.hidden=true;radioDisplay.hidden=true;screen.classList.remove("dk-radio-playing");liveWatch=null;return;}if(programmePending)return;programmePending=true;try{const p=await window.DKLibraryBridge?.liveTvProgramme?.(item.networkToken);if(current()!==item||state.stopped)return;if(p){trackLiveProgramme(item,p);const changed=!item.programme||item.programme.instance!==p.instance;item.programme=p;if(changed)renderQueue();}paintProgramme();updateTime();}catch(_){}finally{programmePending=false;}};
  setInterval(()=>void pollProgramme(),1500);
  window.DKMetroMediaPreview?.liveTracker(media,()=>{const item=current();return item?.networkTransport==="virtual"&&!state.stopped?Promise.resolve(item.programme):null;},p=>window.DKLibraryBridge?.liveTvResumePrompt?.(current()?.networkToken,p.instance));
  const paintQueueFavorite=star=>{if(star.dkRadioId){const active=window.DKCollections?.radioHas(star.dkRadioId);star.textContent=active?"★":"☆";star.setAttribute("aria-pressed",String(!!active));star.title=(active?"Remove from":"Add to")+" radio Favourites";star.setAttribute("aria-label",star.title);return;}if(!star.dkFavoriteRow)return;const active=window.DKCollections?.has(star.dkFavoriteRow,"episode");star.textContent=active?"★":"☆";star.setAttribute("aria-pressed",String(!!active));star.title=(active?"Remove from":"Add to")+" Favourites";star.setAttribute("aria-label",star.title);};
  const syncQueueFavorites=()=>{window.DKCollections?.reloadFavorites?.();for(const star of queueView.querySelectorAll(".dk-queue-favorite"))paintQueueFavorite(star);};
  window.addEventListener("dk-favorites-changed",syncQueueFavorites);window.addEventListener("dk-radio-favorites-changed",syncQueueFavorites);
  window.addEventListener("focus",syncQueueFavorites);
  const renderQueue = () => {
    if (queueHover) queueHover.stop();
    const scrollPosition=queueView.scrollTop;
    queueView.replaceChildren();
    // Keep queued items in their selected order. Finished entries can be
    // automatically removed by the queue lifecycle preference.
    const pending = state.queue;
    byId("queueCount").textContent = pending.length ? pending.length + (pending.length === 1 ? " item" : " items") : "";
    pending.forEach((item, index) => {
      const li = document.createElement("li");
      // The artwork controller needs this precise local item to read optional
      // embedded covers or preview frames, never a file path or remote upload.
      li.dkQueueItem = item;
      li.dataset.queueKind = item.kind;
      li.dataset.queueAudio = item.audio ? "1" : "0";
      // The original filename remains attached for artwork and playback.
      const parsed = window.DKMediaMetadata?.parseFilename(item.metadataFilename||item.name);
      const isEpisode = parsed?.type === "episode";
      if (isEpisode) li.dataset.queueEpisode = "1";
      const episodeCode = isEpisode ? "S" + String(parsed.season).padStart(2,"0") +
        "E" + String(parsed.episode).padStart(2,"0") : "";
      const displayName = isEpisode ? parsed.series :
        parsed?.type === "movie" ? parsed.title +
          (parsed.year ? " (" + parsed.year + ")" : "") :
        item.name.replace(/\.[a-z0-9]{2,5}$/i,"").replace(/[._]+/g," ").trim();
      if (index === state.current) {
        li.classList.add("current");
        li.setAttribute("aria-current", "true");
      }
      const play = document.createElement("button");
      play.type = "button";
      play.className = "item-play";
      play.title = "Play " + displayName + (isEpisode ? " " + episodeCode : "");
      const artworkBox = document.createElement("span");
      artworkBox.className = "queue-artwork";
      artworkBox.setAttribute("aria-hidden", "true");
      const fallback = document.createElement("span");
      fallback.className = "queue-artwork-fallback";
      fallback.textContent = item.audio ? "♫" : "▶";
      artworkBox.append(fallback);
      if(item.kind==="network"&&item.channelArtwork){const image=document.createElement("img");image.alt="";image.loading="lazy";image.src=item.channelArtwork;image.className="dk-channel-queue-logo";fallback.hidden=true;image.addEventListener("error",()=>{image.remove();fallback.hidden=false;},{once:true});artworkBox.append(image);}
      if(item.programme?.id&&window.DKLibraryStore){void window.DKLibraryStore.artwork(item.programme.id).then(art=>{if(!li.isConnected||!art?.blob)return;const image=document.createElement("img"),url=URL.createObjectURL(art.blob);image.alt="";image.className="dk-channel-queue-logo";image.onload=image.onerror=()=>URL.revokeObjectURL(url);artworkBox.replaceChildren(image);image.src=url;}).catch(()=>{});}
      if (queueHover&&!item.file?.dvdToken&&item.kind!=="network") queueHover.bind(play, item, artworkBox);
      const labels = document.createElement("span");
      labels.className = "queue-item-labels";
      const title = document.createElement("span");
      title.className = "item-title";
      title.textContent = item.programme?programmeTitle(item.programme):displayName;
      labels.append(title);
      if(item.programme){const station=document.createElement("span");station.className="item-meta";station.textContent=item.name+" · Live";labels.append(station);}
      if (isEpisode&&!item.programme) {
        const source = document.createElement("span");
        source.className = "item-meta";
        source.textContent = episodeCode;
        const episodeName = document.createElement("span");
        episodeName.className = "item-episode-name";
        const knownTitle = item.episodeTitle || parsed.episodeTitle || "";
        if (knownTitle) episodeName.textContent = " · " + knownTitle;
        source.append(episodeName);
        labels.append(source);
      }
      play.append(artworkBox, labels);
      play.addEventListener("click", () => load(index));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-btn remove";
      remove.textContent = "×";
      remove.title = "Remove from queue";
      remove.setAttribute("aria-label", "Remove " + item.name);
      remove.addEventListener("click", () => removeItem(index));
      const grip = document.createElement("button");
      grip.type = "button";
      grip.className = "queue-grip";
      grip.textContent = "⋮⋮";
      grip.title = "Drag to reorder";
      grip.setAttribute("aria-label","Move queued video");
      grip.draggable = true;
      grip.addEventListener("keydown",event=>{
        if (!["ArrowUp","ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const direction=event.key==="ArrowUp"?-1:1;
        const neighbour=state.queue[index+direction];
        if (!neighbour) return;
        if (moveQueueItem(item,neighbour,direction>0))
          queueView.children[index+direction]?.querySelector(".queue-grip")?.focus();
      });
      grip.addEventListener("dragstart",event=>{
        dragItem=item;
        event.dataTransfer.effectAllowed="move";
        event.dataTransfer.setData("text/plain","dk-kinehall-queue");
        li.classList.add("queue-dragging");
      });
      grip.addEventListener("dragend",()=>{
        dragItem=null;
        clearDropMarkers();
      });
      li.addEventListener("dragover",event=>{
        if (!dragItem || dragItem===item) return;
        event.preventDefault();
        event.dataTransfer.dropEffect="move";
        clearDropMarkers();
        const after=event.clientY>li.getBoundingClientRect().top+li.offsetHeight/2;
        li.classList.add(after?"queue-drop-after":"queue-drop-before");
      });
      li.addEventListener("drop",event=>{
        if (!dragItem) return;
        event.preventDefault();
        const source=dragItem;
        const after=event.clientY>li.getBoundingClientRect().top+li.offsetHeight/2;
        dragItem=null;
        clearDropMarkers();
        moveQueueItem(source,item,after);
      });
      // Touchscreen reordering uses pointer capture; native HTML5 dragging
      // is reserved for mouse users, keeping click-to-play independent.
      grip.addEventListener("pointerdown",event=>{
        if (event.pointerType==="mouse" || event.button!==0) return;
        event.preventDefault();
        const id=event.pointerId,fromY=event.clientY;
        let target=null,after=false,moved=false;
        grip.setPointerCapture(id);
        const move=e=>{
          if(e.pointerId!==id)return;
          e.preventDefault();
          if(Math.abs(e.clientY-fromY)>7)moved=true;
          if(!moved)return;
          const node=document.elementFromPoint(e.clientX,e.clientY)?.closest("li");
          clearDropMarkers();
          li.classList.add("queue-dragging");
          if(node?.dkQueueItem && node.dkQueueItem!==item){
            target=node.dkQueueItem;
            after=e.clientY>node.getBoundingClientRect().top+node.offsetHeight/2;
            node.classList.add(after?"queue-drop-after":"queue-drop-before");
          }
          const area=queueView.getBoundingClientRect();
          if(e.clientY<area.top+22)queueView.scrollTop-=12;
          else if(e.clientY>area.bottom-22)queueView.scrollTop+=12;
        };
        const end=e=>{
          if(e.pointerId!==id)return;
          grip.removeEventListener("pointermove",move);
          grip.removeEventListener("pointerup",end);
          grip.removeEventListener("pointercancel",end);
          if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);
          clearDropMarkers();
          if(e.type==="pointerup"&&target)moveQueueItem(item,target,after);
        };
        grip.addEventListener("pointermove",move);
        grip.addEventListener("pointerup",end);
        grip.addEventListener("pointercancel",end);
      });
      li.append(grip,play,remove);
      if(isLiveRadio(item)&&item.radioStationId&&window.DKCollections){const star=document.createElement("button");star.type="button";star.className="dk-queue-favorite";star.dkRadioId=item.radioStationId;paintQueueFavorite(star);star.onclick=e=>{e.stopPropagation();if(!window.DKCollections.radioToggle(item.radioStationId))status("Could not save radio favourite.");};li.append(star);}
      else if(window.DKCollections&&window.DKLibraryStore&&(item.kind==="file"&&!item.audio&&!item.file?.dvdToken||item.programme?.id&&["movie","tv"].includes(item.programme.kind))){
        const star=document.createElement("button");star.type="button";star.className="dk-queue-favorite";star.textContent="☆";star.disabled=true;star.title="Finding library entry";star.setAttribute("aria-label",star.title);li.append(star);
        const catalog=window.DKLibraryStore,entryId=item.programme?.id||item.libraryId||item.file?.nativeId;
        void (async()=>{let row=entryId?await catalog.item(entryId):null;if(!row&&item.file)row=await catalog.resolvePlaybackEntry?.(item.file,entryId);if(!li.isConnected||!row||!["movie","tv"].includes(row.kind)){if(li.isConnected)star.title="Scan or add this video to the library first";return;}
          star.dkFavoriteRow=row;star.disabled=false;paintQueueFavorite(star);
          star.onclick=e=>{e.stopPropagation();if(!window.DKCollections.toggle(row,"episode"))status("Could not save favourite.");};
        })().catch(()=>{star.title="Library entry unavailable";});
      }
      queueView.append(li);
    });
    queueView.scrollTop=scrollPosition;
    updateButtons();
    updateChapterMarkers();
  };
  let networkRetryTimer=null;
  const streamBridge=window.DKLibraryBridge?.internalPages?window.DKLibraryBridge:null;
  const streamPrefsKey="dk-kinehall.stream-buffer.v1",storedStream=read(streamPrefsKey,{})||{};
  const streamPrefs={buffer:["auto","1","3","5","10","20","30"].includes(storedStream.buffer)?storedStream.buffer:"auto",quality:["auto","source","360","480","720","1080"].includes(storedStream.quality)?storedStream.quality:"auto",stats:storedStream.stats===true};
  const streamSay=(en,ru)=>window.DKLocale?.pair(en,ru)??(document.documentElement.lang==="ru"?ru:en);
  let bufferGate=null,stallSince=0,lastStreamTime=0,lastProgressAt=0,stableSince=0,lastStatsAt=0,statsPending=false,streamStats=null,statsNode=null;
  const isStream=item=>Boolean(streamBridge&&item?.kind==="network"&&!item.tvReplay);
  const isIPTV=item=>Boolean(isStream(item)&&item.liveChannel&&(!item.networkTransport||["http","atsc","virtual"].includes(item.networkTransport)));
  const iptvInitialProfile=quality=>({auto:"balanced","360":"balanced","480":"standard","720":"hd"}[quality]||null);
  const iptvLowerProfile=profile=>({hd:"standard",standard:"balanced",balanced:"low",low:null}[profile]||null);
  const iptvProfileLabel=profile=>({hd:"720p / 25 fps",standard:"480p / 25 fps",balanced:"360p / 24 fps",low:"270p / 15 fps"}[profile]||"");
  const iptvProfileSrc=item=>item.iptvCompatibleSrc+"/"+item.iptvProfile;
  const bufferTarget=item=>streamPrefs.buffer==="auto"?Math.min(30,5+5*(item?.streamLevel||0)):Number(streamPrefs.buffer);
  function bufferedAhead(){
    try{const at=media.currentTime,rs=media.buffered;for(let i=0;i<rs.length;i++)if(rs.start(i)<=at+.1&&rs.end(i)>=at)return Math.max(0,rs.end(i)-at);}catch(_){}
    return 0;
  }
  function cancelBufferGate(){if(bufferGate?.item)bufferGate.item.streamBuffering=false;bufferGate=null;stallSince=0;stableSince=0;}
  const cancelNetworkRetry=()=>{if(networkRetryTimer!==null){clearTimeout(networkRetryTimer);networkRetryTimer=null;}cancelBufferGate();};
  function resetStreamClock(item){
    cancelBufferGate();lastStreamTime=Number(media.currentTime)||0;lastProgressAt=Date.now();stableSince=0;streamStats=null;lastStatsAt=0;
    if(item){item.streamPrimed=false;item.streamStalls=0;item.streamLevel=0;item.streamBuffering=false;item.streamLastStall=0;}
  }
  function primeStream(item,reason="startup"){
    if(!isStream(item)||state.stopped||!item.autoplayRequested||bufferGate||media.ended)return false;
    // Let Chromium consume real-time HTTP live TV instead of hard-pausing the muxer.
    if(isIPTV(item)){item.streamPrimed=true;item.streamBuffering=false;return false;}
    const target=bufferTarget(item);
    if(bufferedAhead()>=target&&media.readyState>=3){item.streamPrimed=true;return false;}
    bufferGate={item,epoch:item.playbackEpoch,src:media.getAttribute("src"),at:Date.now(),target,reason,peak:bufferedAhead(),progressAt:Date.now()};
    item.streamBuffering=true;media.preload="auto";media.pause();updateButtons();
    status(streamSay("Buffering network stream…","Буферизация сетевого потока…"));
    return true;
  }
  function resumeStream(item){
    if(current()!==item||state.stopped||!item.autoplayRequested)return;
    item.streamBuffering=false;item.streamPrimed=true;lastProgressAt=Date.now();stallSince=0;updateButtons();
    const play=media.play();if(play?.catch)play.catch(error=>{if(current()===item&&error?.name!=="AbortError")status(streamSay("Could not resume stream.","Не удалось продолжить поток."));});
  }
  if(streamBridge){
    statsNode=document.createElement("div");statsNode.className="dk-stream-statistics";statsNode.hidden=true;screen.append(statsNode);
    media.addEventListener("playing",()=>{
      const item=current();if(!isStream(item)||state.stopped||!item.autoplayRequested)return;
      stallSince=0;lastProgressAt=Date.now();if(!stableSince)stableSince=Date.now();
      item.networkError="";
      if(isIPTV(item)){item.streamPrimed=true;item.streamBuffering=false;status("",true);updateButtons();return;}
      if(!item.streamPrimed)primeStream(item);
    });
    for(const event of ["waiting","stalled"])media.addEventListener(event,()=>{
      const item=current();if(!isStream(item)||state.stopped||media.seeking||media.paused||!item.autoplayRequested||item.networkStarting||bufferGate||media.readyState>=3)return;
      if(!stallSince){stallSince=Date.now();stableSince=0;if(stallSince-(item.streamLastStall||0)>4000){item.streamLastStall=stallSince;item.streamStalls=(item.streamStalls||0)+1;if(streamPrefs.buffer==="auto")item.streamLevel=Math.min(5,(item.streamLevel||0)+1);}}
      if(isIPTV(item)){status(isLiveRadio(item)?"Buffering radio…":streamSay("Buffering live TV…","Буферизация телеканала…"),false,true);return;}
      if(bufferTarget(item)>1)primeStream(item,"stall");
    });
    media.addEventListener("emptied",()=>{if(!bufferGate||bufferGate.src!==media.getAttribute("src"))cancelBufferGate();lastProgressAt=Date.now();lastStreamTime=0;});
    setInterval(()=>{
      const item=current(),now=Date.now();
      if(!isStream(item)||state.stopped){if(statsNode)statsNode.hidden=true;return;}
      const ahead=bufferedAhead(),at=Number(media.currentTime)||0;
      if(Math.abs(at-lastStreamTime)>.05){lastStreamTime=at;lastProgressAt=now;if(!media.paused&&media.readyState>=3){if(!stableSince)stableSince=now;if(now-stableSince>60000){item.networkRetries=0;if(item.iptvCompatibleActive)item.iptvLowRetries=0;if(streamPrefs.buffer==="auto"&&(item.streamLevel||0)>0)item.streamLevel--;stableSince=now;}}}
      const gate=bufferGate;
      if(gate){
        if(ahead>gate.peak+.2){gate.peak=ahead;gate.progressAt=now;}
        if(gate.item!==item||gate.epoch!==item.playbackEpoch||!item.autoplayRequested||gate.src!==media.getAttribute("src"))cancelBufferGate();
        else if(media.error){cancelBufferGate();}
        else if(media.readyState>=2&&(ahead>=gate.target||ahead>=.75&&now-gate.progressAt>=3000&&now-gate.at>=5000||ahead>=.5&&now-gate.at>Math.max(12000,gate.target*1000+4000))){
          bufferGate=null;resumeStream(item);
        }else if(now-gate.at>Math.max(30000,gate.target*1000+15000)){
          // A browser may decline to fill while paused. Try normal playback
          // when a decodable frame exists instead of reopening a good source.
          bufferGate=null;item.streamBuffering=false;
          if(media.readyState>=2)resumeStream(item);
          else {item.streamPrimed=false;if(!recoverNetwork(item,true))status(networkErrorText(item),false,true);}
        }
      }else if(item.autoplayRequested&&!metroPreviewPause&&(!media.paused||isIPTV(item))&&!media.seeking&&!item.networkStarting&&networkRetryTimer===null&&now-lastProgressAt>(item.iptvCompatibleActive?45000:isLiveRadio(item)?18000:25000)){
        lastProgressAt=now;item.streamLevel=Math.min(4,(item.streamLevel||0)+1);
        if(!item.networkError)item.networkError="TV stream timed out";
        if(!recoverNetwork(item,true))status(networkErrorText(item),false,true);
      }
      if(!statsNode)return;statsNode.hidden=!streamPrefs.stats;
      if(!streamPrefs.stats)return;
      if(!statsPending&&now-lastStatsAt>=2500&&streamBridge.networkStreamStats){lastStatsAt=now;statsPending=true;Promise.all([streamBridge.networkStreamStats(item.networkToken),rawCodecBridge?.streamStatus?.(item.networkToken).catch(()=>null)]).then(([value,decoder])=>{if(current()===item)streamStats={...value,decoder};}).catch(()=>{}).finally(()=>statsPending=false);}
      const quality=media.getVideoPlaybackQuality?.(),bps=Number(streamStats?.measuredBps)||0,selected=Number(streamStats?.selectedBitrate)||0;
      statsNode.textContent=[item.iptvCompatibleActive?"IPTV compatible · "+iptvProfileLabel(item.iptvProfile):"",streamSay("Buffer","Буфер")+": "+ahead.toFixed(1)+"/"+bufferTarget(item)+" "+streamSay("s","с"),media.videoWidth?media.videoWidth+"×"+media.videoHeight:"",bps?streamSay("Download","Загрузка")+": "+(bps/1e6).toFixed(2)+" "+streamSay("Mbps","Мбит/с"):"",selected?streamSay("Stream bitrate","Битрейт потока")+": "+(selected/1e6).toFixed(2)+" "+streamSay("Mbps","Мбит/с"):"",quality?streamSay("Dropped frames","Пропущено кадров")+": "+quality.droppedVideoFrames+"/"+quality.totalVideoFrames:"",streamSay("Stalls","Остановки")+": "+(item.streamStalls||0),streamStats?.segmentRetries?streamSay("Segment retries","Повторные запросы фрагментов")+": "+streamStats.segmentRetries:"",streamStats?.adaptiveActive?streamSay("In-play quality changes","Смены качества при воспроизведении")+": "+streamStats.adaptiveSwitches:"",streamStats?.datagramDrops?streamSay("Dropped datagrams","Отброшено пакетов")+": "+streamStats.datagramDrops:"",item.nativePassthrough?.video?streamSay("Video passthrough","Видео без перекодирования"):"",item.nativePassthrough?.audio?streamSay("Audio passthrough","Звук без перекодирования"):"",streamStats?.decoder?.hardware==="vaapi"?streamSay("Hardware decoding: VA-API","Аппаратное декодирование: VA-API"):streamStats?.decoder?.hardware==="vaapi-pending"?streamSay("Hardware initialization","Инициализация аппаратного декодера"):streamStats?.decoder?.hardwareFallback?streamSay("Software decoding (fallback)","Программное декодирование (резерв)"):streamStats?.decoder?.hardware==="software"?streamSay("Software decoding","Программное декодирование"):"",Number.isFinite(streamStats?.decoder?.speed)?streamSay("Decoder speed","Скорость декодирования")+": "+streamStats.decoder.speed.toFixed(2)+"×":""].filter(Boolean).join("\n");
    },250);
  }
  const idle = () => {
    clearWatchCheckin();
    resetSeamlessAudio();
    cancelNetworkRetry();
    cancelNextCountdown();resetVoiceover();
    if (seekPreview) seekPreview.reset();
    state.current = -1;
    state.stopped = false;
    externalAudioControl?.detach();
    clearSubtitles();
    if (mkvAudio) mkvAudio.stop();
    media.pause();
    media.removeAttribute("src");
    media.load();
    screen.classList.add("empty");
    screen.classList.remove("audio", "stopped", "cursor-hidden", "ui-hidden");
    byId("emptyTitle").textContent = "Ready when you are";
    byId("emptyDescription").textContent = "Choose a video or music file from this device.";
    byId("nowTitle").textContent = "Nothing playing";
    byId("nowSource").textContent = "Select media to get started";
    byId("nowSource").hidden = false;
    byId("kindBadge").textContent = "Ready";
    byId("kindBadge").hidden = false;
    renderQueue();
    updateTime();
  };
  const seekPreview = window.DKSeekPreview && window.DKSeekPreview.attach({
    seek: byId("seek"), bubble: byId("seekPreview"), frame: byId("previewFrame"),
    label: byId("previewTime"), current, duration: playbackDuration,
    formatTime: time
  });
  const playCurrent = () => {
    cancelNextCountdown();
    if(seamlessHandoff?.next===current()&&seamlessHandoff.audio.paused){
      const handoff=seamlessHandoff;
      void handoff.audio.play().catch(()=>{if(seamlessHandoff===handoff)resetSeamlessAudio();});
    }
    if (!current()) { status("Open a video or music file first."); return; }
    if(current().kind==="network"&&current().networkStarting){current().autoplayRequested=true;return;}
    if (state.stopped) {
      state.stopped = false;
      current().historyResumeTarget=0;
      screen.classList.remove("empty", "stopped");
      updateChapterMarkers();
      syncPgsOverlay();
      screen.classList.toggle("audio", current().audio);
      if(current().codecRestart && codecPlayback) {
        current().codecRestart=false;
        current().codecAttempted=true;
        void codecPlayback.start(current(),0,true,
          ["mp4","webm"].includes(current().requestedFormat)?
          current().requestedFormat:"auto");
        return;
      }
      try { media.currentTime = 0; } catch (_) {}
      restoreAudioPreference();
    }
    current().autoplayRequested = true;
    if(current().file?.dvdToken&&!codecPlayback?.isActive(current())){
      const item=current();if(item.deinterlacePending)return;
      item.codecAttempted=false;item.deinterlacePending=true;
      void tryNativeCodec(item).finally(()=>{item.deinterlacePending=false;});return;
    }
    if(isStream(current())&&!current().streamPrimed&&primeStream(current()))return;
    const result = media.play();
    if (result && typeof result.catch === "function") result.catch(err => {
      if (err && err.name === "NotAllowedError") status("Tap Play to start playback on this device.");
      else if (err && err.name !== "AbortError") status("Couldn't start this media. Check its format or source.");
    });
  };
  // MKV headers are read only for the selected item, not the entire folder.
  // Keep one pipeline active and at most one waiting selection. Rapid skips
  // replace the waiting selection instead of accumulating pending file reads.
  let inspectionActive=null,inspectionNext=null;
  const inspectSelectedMkv=item=>{
    if(!item?.file||item.file.dvdToken||!/\.mkv$/i.test(item.name))return;
    const needsTracks=!!window.DKMatroska&&["not-mkv","deferred","pending"].includes(item.mkvInspection);
    const needsChapters=!!window.DKMkvChapters&&!item.chaptersInspected;
    if(!needsTracks&&!needsChapters)return;
    if(inspectionActive===item){ 
      if(inspectionNext&&inspectionNext!==item&&inspectionNext.mkvInspection==="pending")
        inspectionNext.mkvInspection="deferred";
      inspectionNext=null;
      return;
    }
    if(inspectionNext&&inspectionNext!==item&&inspectionNext.mkvInspection==="pending")
      inspectionNext.mkvInspection="deferred";
    if(needsTracks)item.mkvInspection="pending";
    inspectionNext=item;
    if(inspectionActive)return;
    const pump=async()=>{
      while(inspectionNext){
        const selected=inspectionNext;
        inspectionNext=null;
        if(!state.queue.includes(selected)||current()!==selected){
          if(selected.mkvInspection==="pending")selected.mkvInspection="deferred";
          continue;
        }
        inspectionActive=selected;
        try{
          if(selected.mkvInspection==="pending"&&window.DKMatroska){
            try{
              const result=await window.DKMatroska.inspectFile(selected.file);
              if(!state.queue.includes(selected))continue;
              selected.embeddedSubtitles=result.tracks||[];
              selected.embeddedAudio=result.audioTracks||[];
              selected.embeddedVideo=result.videoTracks||[];
              selected.mkvInspection=result.truncated?"partial":"complete";
            }catch(_){selected.mkvInspection="unavailable";}
            if(current()===selected&&!state.stopped){
              updateSubtitleStatus();
              restoreAudioPreference();
              restoreEmbeddedSubtitlePreference(selected);
              refreshOpenSubtitleMenu();
              if(selected.compatPending){
                selected.compatPending=false;
                const epoch=selected.playbackEpoch;
                void tryCompatibleFallback(selected).then(ok=>{
                  if(!ok&&current()===selected&&selected.playbackEpoch===epoch&&!state.stopped)
                    void tryNativeCodec(selected);
                }).catch(()=>{});
              }
            }
          }
          if(current()===selected&&state.queue.includes(selected)&&!state.stopped&&
             !selected.chaptersInspected&&window.DKMkvChapters){
            try{
              const chapters=await window.DKMkvChapters.inspectFile(selected.file);
              if(state.queue.includes(selected)){
                selected.chaptersInspected=true;
                mergeChapters(selected,chapters);
              }
            }catch(_){/* Optional chapter metadata may be unavailable. */}
          }
        }finally{inspectionActive=null;}
      }
    };
    void pump().catch(()=>{inspectionActive=null;});
  };
  const liveControlBridge=window.DKLibraryBridge;
  let liveControlBusy=false,livePanel=null;
  function resetTVBuffer(item){
    if(!item?.liveChannel)return;
    const token=item.tvOriginal?.token||item.networkToken;
    if(item.tvOriginal){item.networkToken=token;item.networkSource=Object.freeze({networkToken:token});item.src=item.tvOriginal.src;item.tvOriginal=null;}
    item.tvReplay=false;item.tvBuffer=false;item.tvPaused=false;
    void liveControlBridge?.liveTvBuffer?.("stop",token).catch(()=>{});
  }
  function returnToLive(item){
    if(!item?.tvOriginal)return;
    item.networkToken=item.tvOriginal.token;item.networkSource=Object.freeze({networkToken:item.networkToken});item.src=item.tvOriginal.src;item.tvOriginal=null;item.tvReplay=false;item.tvPaused=false;
    load(state.queue.indexOf(item),true);
  }
  function refreshLiveControls(){
    const item=current(),live=!!item?.liveChannel&&!state.stopped;
    if(livePanel)livePanel.hidden=!item?.liveChannel||state.stopped||["udp","rtp","rtsp","rtmp","rtmps","srt","rist","atsc"].includes(item?.networkTransport)||item?.networkTransport==="virtual"&&!isLiveRadio(item);
    const guide=document.querySelector('#page-player [data-action="guide"],.header-tools [data-action="guide"]');if(guide){guide.hidden=!live;const label=guide.querySelector(".visually-hidden,.dk-metro-action-label");if(label)label.textContent=isLiveRadio(item)?"Radio Guide":"Guide";guide.title=isLiveRadio(item)?"Return to Radio Guide":"Open TV Guide";}
    const overlay=byId("dkPlayerTunedGuide");if(overlay)overlay.hidden=!live;
  }
  async function openTunedGuide(){
    const item=current(),token=item?.tvOriginal?.token||item?.networkToken;
    if(!item?.liveChannel||!token)return;
    try{if(!await liveControlBridge?.showTunedGuide?.(token))status("The current channel could not be located in the Guide.");}catch(_){status("Could not open the TV Guide.");}
  }
  if(liveControlBridge?.liveTvBuffer){
    livePanel=document.createElement("div");livePanel.className="dk-live-player-tools";livePanel.hidden=true;screen.append(livePanel);
    const controls=[],bufferStatus=document.createElement("span");bufferStatus.className="dk-radio-buffer-status";bufferStatus.hidden=true;livePanel.append(bufferStatus);
    const showBufferStatus=text=>{bufferStatus.hidden=false;bufferStatus.textContent=text;};
    const add=(en,ru,action)=>{const b=document.createElement("button");b.type="button";b.className="btn small";controls.push({b,en,ru});b.addEventListener("click",async e=>{
      e.stopPropagation();const item=current();if(!item?.liveChannel||state.stopped||liveControlBusy)return;
      liveControlBusy=true;try{await action(item);}catch(error){if(isLiveRadio(item))showBufferStatus(String(error?.message||"Replay unavailable").slice(0,160));else status(window.DKLocale?.pair("Live buffer not ready or unavailable.","Буфер эфира не готов или недоступен.")||"Live buffer not ready or unavailable.");}finally{liveControlBusy=false;}
    });livePanel.append(b);};
    const say=(en,ru)=>window.DKLocale?.pair(en,ru)||en;
    const enable=async item=>{const token=item.tvOriginal?.token||item.networkToken;await liveControlBridge.liveTvBuffer("start",token);if(current()!==item||state.stopped){void liveControlBridge.liveTvBuffer("stop",token);return false;}item.tvBuffer=true;return true;};
    add("Enable Replay","Включить повтор",async item=>{if(await enable(item)){if(isLiveRadio(item))showBufferStatus("Buffering radio…");else status(say("Live buffer recording; wait for completed segments.","Буфер эфира записывается; дождитесь готовых фрагментов."));}});
    add("Pause Live","Пауза эфира",async item=>{if(item.tvReplay){media.pause();return;}if(await enable(item)){media.pause();item.tvPaused=true;status(say("Live paused. Use Replay to resume from the rolling buffer.","Эфир приостановлен. Для продолжения используйте повтор."));}});
    add("Replay Buffer","Повтор из буфера",async item=>{
      if(!item.tvBuffer){await enable(item);if(isLiveRadio(item))showBufferStatus("Buffering radio…");else status(say("Wait for the live buffer to fill.","Дождитесь заполнения буфера."));return;}
      if(isLiveRadio(item))showBufferStatus("Preparing replay…");
      const source=item.tvOriginal||{token:item.networkToken,src:item.src};const grant=await liveControlBridge.liveTvBuffer("snapshot",source.token);if(current()!==item||state.stopped)return;
      item.tvOriginal=source;item.networkToken=grant.token;item.networkSource=Object.freeze({networkToken:grant.token});item.src=grant.src;item.tvReplay=true;item.tvPaused=false;if(isLiveRadio(item)&&item.programme)item.programme={...item.programme,music:null};load(state.queue.indexOf(item),true);
    });
    add("Go Live","К прямому эфиру",async item=>{if(item.tvOriginal)returnToLive(item);else{item.tvPaused=false;load(state.queue.indexOf(item),true);}});
    let bufferStatusBusy=false;setInterval(async()=>{const item=current();if(!isLiveRadio(item)||state.stopped){bufferStatus.hidden=true;return;}if(liveControlBusy||bufferStatusBusy)return;if(!item.tvBuffer){bufferStatus.hidden=true;return;}bufferStatusBusy=true;try{const info=await liveControlBridge.liveTvBuffer("status",item.tvOriginal?.token||item.networkToken);if(current()!==item||state.stopped)return;if(!info.active){item.tvBuffer=false;showBufferStatus("Replay buffer stopped");return;}showBufferStatus(item.tvReplay?"Playing replay":item.tvPaused?"Live paused · "+info.segments+" buffered segments":info.segments?"Replay ready · "+info.segments+" buffered segments":"Buffering radio…");}catch(_){}finally{bufferStatusBusy=false;}},1500);
    const translate=()=>{for(const {b,en,ru} of controls)b.textContent=say(en,ru);};translate();new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
    livePanel.addEventListener("pointerdown",e=>e.stopPropagation());livePanel.addEventListener("dblclick",e=>e.stopPropagation());
    const guide=document.createElement("button");guide.type="button";guide.id="dkPlayerTunedGuide";guide.className="btn small dk-player-tuned-guide";guide.textContent="Guide";guide.hidden=true;guide.title="Open TV Guide at the current channel";guide.addEventListener("click",e=>{e.stopPropagation();void openTunedGuide();});guide.addEventListener("pointerdown",e=>e.stopPropagation());screen.append(guide);
  }
  const load = (index, autoplay = true) => {
    cancelUserSeek();
    if (index < 0 || index >= state.queue.length) return;
    clearWatchCheckin();
    if(seamlessHandoff?.next!==state.queue[index])resetSeamlessAudio();
    if(seamlessWarm){disposeSeamlessAudio(seamlessWarm);seamlessWarm=null;}
    cancelNextCountdown();resetVoiceover();cancelNetworkRetry();
    clearAB();
    const previous=current();
    externalAudioControl?.detach(); // Separate audio must not leak into the next item.
    if(previous&&previous!==state.queue[index])resetTVBuffer(previous);
    if(previous?.remuxAbort){
      previous.remuxAbort.abort();
      previous.remuxAbort=null;
    }
    if (seekPreview) seekPreview.reset();
    if (!state.stopped) rememberPosition();
    if(previous)previous.historyReady=false;
    if(codecPlayback?.isActive(previous)||previous?.networkStarting)void codecPlayback?.stop();
    if(previous)previous.networkStarting=false;
    state.stopped = false;
    clearSubtitles();
    if (mkvAudio) mkvAudio.stop();
    media.pause();
    if(seamlessHandoff?.next===state.queue[index])media.muted=true;
    state.current = index;
    const item = current();refreshLiveControls();refreshCollectionNavigation(item);
    refreshPictureProfile?.();
    // Restore this file’s remembered subtitle offset immediately, including
    // for non-MKV files before any subtitle track is loaded.
    updateSubtitleDelayControls();
    rememberSelectedMedia(item);
    item.autoplayRequested = autoplay;
    item.historyReady=false;
    if(Number.isFinite(item.libraryResumeOverride)){
      state.resume[item.key]=item.libraryResumeOverride;delete item.libraryResumeOverride;write(store.resume,state.resume);
    }
    item.historyResumeTarget=Math.max(0,Number(state.resume[item.key])||0);
    item.historyLoadStartedAt=Date.now();
    item.lastHistorySave=0;watchSample=null;
    // Reset stale conversion attempts when revisiting a file or selecting a
    // different format. An old asynchronous remux may not replace a new load.
    item.playbackEpoch = (item.playbackEpoch || 0) + 1;
    void refreshReplayGain(item);
    item.compatAttempted = false;
    item.codecAttempted = false;
    item.dvdSubtitleIndex=-1;item.styledSubtitleOptions=null;item.externalStyledFile=null;
    item.sourceVideoExpected=false;item.sourceAudioExpected=false;item.audioWatch=null;item.nativeSubtitleTracks=[];item.sourceAudioResolved=false;item.codecAudioIndex=0;item.codecVideoIndex=0;item.audioAdvanceMs=codecPlayback&&!item.file?.dvdToken?Math.max(0,-audioDelayFor(item)):0;
    item.localStallRecovery=false;item.localStallPending=false;item.localStallEvents=[];item.localStallTimer=0;
    item.networkStarting=false;item.networkRetries=0;item.networkResume=0;item.networkLastPosition=0;item.networkKnownDuration=0;item.networkError="";item.networkSoftwareOnly=false;resetStreamClock(item.kind==="network"?item:null);
    item.nativeAlternateAttempted = false;
    item.codecActive = false;
    item.codecRestart = false;
    item.compatPending = false;
    inspectSelectedMkv(item);
    item.requestedFormat = item.file?.dvdToken||["atsc","virtual","udp","rtp","rtsp","rtmp","rtmps","srt","rist","dash","mms","ftp","sftp","smb"].includes(item.networkTransport)?"auto":playbackSettings.format;
    item.iptvProfile=iptvInitialProfile(streamPrefs.quality);item.iptvLowRetries=0;
    item.iptvCompatibleActive=!!(item.liveChannel&&!item.radio&&item.iptvCompatibleSrc&&item.requestedFormat==="auto"&&item.iptvProfile);
    item.deinterlaceMode=item.kind!=="network"&&standaloneDeinterlace&&item.requestedFormat!=="original"?deinterlacePreference:"off";
    item.activeDeinterlace="off";
    item.smoothingMode=item.kind!=="network"&&standaloneDeinterlace&&item.requestedFormat!=="original"?smoothingPreference:"off";
    item.activeSmoothing=0;
    item.activeFrameRateProcessing="off";item.activeFrameRateTarget=0;
    item.hdrMode=item.kind!=="network"&&standaloneDeinterlace&&item.requestedFormat!=="original"?hdrPreference:"off";
    item.activeHdrToneMapping="off";item.hdrUnavailable=false;item.activeColourMode="off";item.colourUnavailable=false;
    item.restorationMode=item.kind!=="network"&&standaloneDeinterlace&&item.requestedFormat!=="original"?restorationPreference:"off";
    item.activeRestoration="off";item.restorationUnavailable=false;
    item.spatialOptions=item.kind!=="network"&&standaloneDeinterlace&&item.requestedFormat!=="original"?{...spatialPreference}:{mode:"off"};
    item.liveSpatialRequested=item.spatialOptions.mode==="360-live";
    if(item.liveSpatialRequested)item.spatialOptions={mode:"off"};
    item.activeSpatial="off";item.spatialUnavailable=false;refreshLiveSpatial();
    item.deinterlacePending=false;
    item.playbackMethod = (item.compatSrc && item.requestedFormat === "auto")
      ? "Cached lossless remux" : "Original source";
    const forcingContainer = item.requestedFormat === "mp4" || item.requestedFormat === "webm";
    if (item.compatSrc && (forcingContainer || item.requestedFormat === "original")) {
      URL.revokeObjectURL(item.compatSrc);
      item.compatSrc = null;
    }
    const directFormat = item.name.toLowerCase().endsWith("." + item.requestedFormat);
    const needsRemux = forcingContainer && !directFormat &&
      /\.mkv$/i.test(item.name) && !!item.file && !item.file.nativeVirtual;
    const cannotConvert = forcingContainer && !directFormat && !needsRemux;
    media.removeAttribute("crossorigin");
    if(item.kind==="network")media.crossOrigin="anonymous";
    if(item.tvReplay&&isLiveRadio(item)){media.src=item.src;item.playbackMethod="Radio replay WebM";}else if(item.iptvCompatibleActive&&!item.tvReplay){media.preload="auto";media.src=iptvProfileSrc(item);item.playbackMethod="IPTV compatible WebM · "+iptvProfileLabel(item.iptvProfile);}else if(item.fastSrc&&!item.tvReplay){media.src=item.fastSrc;item.playbackMethod="My TV fast WebM";}else if (item.file?.dvdToken || item.kind==="network"&&(["dash","mms","ftp","sftp","smb","virtual"].includes(item.networkTransport)||forcingContainer||item.liveChannel&&item.requestedFormat!=="original"&&codecPlayback) || needsRemux || cannotConvert) {
      // Do not play an MKV under an MP4/WebM label before remuxing finishes.
      media.removeAttribute("src");
    } else {
      media.src = item.requestedFormat === "auto" ? (item.compatSrc || item.src) : item.src;
    }
    media.load();
    // Converted video blobs belong to the current playback, not the playlist.
    if(previous&&previous!==item)releaseCompatible(previous);
    screen.classList.remove("empty", "stopped");
    screen.classList.toggle("audio", item.audio);
    applySubtitlePreference();
    screen.classList.remove("ui-hidden", "cursor-hidden");
    chapterPicker.hidden = true;
    if(standaloneChapters){chapterMarkers.replaceChildren();chapterMarkerSignature="";}
    const titleInfo = window.DKMediaMetadata?.parseFilename(item.metadataFilename||item.name);
    const episode = titleInfo?.type === "episode";
    const displayName = episode ? titleInfo.series :
      titleInfo?.type === "movie" ? titleInfo.title +
        (titleInfo.year ? " (" + titleInfo.year + ")" : "") :
      item.name.replace(/\.[a-z0-9]{2,5}$/i,"").replace(/[._]+/g," ").trim();
    const episodeCode = episode ? "S" + String(titleInfo.season).padStart(2,"0") +
      "E" + String(titleInfo.episode).padStart(2,"0") : "";
    const episodeTitle = episode ? (item.episodeTitle || titleInfo.episodeTitle || "") : "";
    byId("nowTitle").textContent = displayName;
    byId("nowSource").textContent = episodeCode +
      (episodeTitle ? " · " + episodeTitle : "");
    byId("nowSource").hidden = !episode;
    paintProgramme();if(item.networkTransport==="virtual")void pollProgramme();
    // No redundant LOCAL badge or local-device label for selected files.
    byId("kindBadge").hidden = true;
    renderQueue();
    updateTime();
    status("");
    if (item.embeddedSubtitles?.length)
      queueMicrotask(() => restoreEmbeddedSubtitlePreference(item));
    if(item.audioAdvanceMs&&item.kind==="file"&&item.file&&!item.audio){
      const epoch=item.playbackEpoch;
      void codecPlayback.start(item,item.historyResumeTarget||0,autoplay,item.requestedFormat==="original"?"auto":item.requestedFormat,item.codecAudioIndex||0).then(ok=>{if(!ok&&current()===item&&item.playbackEpoch===epoch){item.audioAdvanceMs=0;status("Audio advance unavailable; reset synchronisation and reopen the video.");}});
      return;
    }
    if(item.file?.dvdToken){
      const epoch=item.playbackEpoch;
      item.deinterlacePending=true;
      void tryNativeCodec(item).then(ok=>{
        if(current()!==item||item.playbackEpoch!==epoch)return;
        item.deinterlacePending=false;
        if(!ok&&!state.stopped)status(item.file.audioCD?"Cannot open this audio CD. Check the disc and drive.":item.file.legacyVideoCD?"Cannot open this video CD folder.":item.file.dvdMenu?"Cannot preview this DVD menu. Check the coordinates and decoder.":"DVD title could not be played.");
      });
      return;
    }
    if(item.kind==="network"){
      if(item.tvReplay&&isLiveRadio(item)){if(autoplay)playCurrent();return;}
      if((item.iptvCompatibleActive||item.fastSrc)&&!item.tvReplay){if(autoplay)playCurrent();return;}
      if(["dash","mms","ftp","sftp","smb","virtual"].includes(item.networkTransport)||forcingContainer||item.liveChannel&&item.requestedFormat!=="original"&&codecPlayback){const epoch=item.playbackEpoch;void startNetworkDecoder(item,0).then(ok=>{if(!ok&&current()===item&&item.playbackEpoch===epoch&&!state.stopped){if(!recoverNetwork(item,true))status(networkErrorText(item),false,true);}});}
      else if(autoplay)playCurrent();
      return;
    }
    const proceedNormal=()=>{
    // Standalone only: a playable picture does not prove audio is decodable.
    // Probe before normal playback; the web edition has no native bridge.
    if (codecPlayback && window.DKCodecBridge?.probe && item.file &&
        item.requestedFormat === "auto") {
      const epoch=item.playbackEpoch;
      const stillCurrent=()=>current()===item && item.playbackEpoch===epoch && !state.stopped;
      void localCodecBridge.probe(item.file).then(async info=>{
        if(!stillCurrent())return;
        mergeChapters(item,info.chapters);
        const preferred=state.audioPreferences[item.key];
        const tracks=info.audioTracks||[];
        const ordinal=Math.max(0,audioApi?.sourceIndex(tracks,preferred,item.embeddedAudio)||0);
        item.sourceAudioResolved=true;
        const track=tracks[ordinal]||{codec:info.audioCodec||""};
        item.codecAudioIndex=ordinal;
        item.sourceAudioExpected=info.hasAudio===true;
        item.nativeSubtitleTracks=info.subtitleTracks||[];updateSubtitleStatus();
        item.sourceVideoExpected=info.hasVideo===true;
        if(item.sourceVideoExpected){item.audio=false;screen.classList.remove("audio");}
        else if(info.hasVideo===false&&info.hasAudio){item.audio=true;screen.classList.add("audio");}
        // Chromium can accept an audio track while ignoring an unsupported
        // picture track. Route known non-browser video codecs to FFmpeg.
        const videoCodec=String(info.videoCodec||"").toLowerCase();
        const nativeVideo=item.sourceVideoExpected&&videoCodec&&
          (info.imageSequence||/\.(?:flx|cdxl|anm|smk|bik|bk2|mve|vmd|str|viv|vivo|nsv|nuv|ivf|h263|h264|264|hevc|h265|265|vvc|h266|266|vc1|mjpeg|mjpg|m1v|pva|gxf|y4m|cpk|thp|wtv|dxa|xmv|4xm|amv|drc|dirac|vqa|ser|apng|gif|fits|fit|fts|h261|obu|av1|ogm|m2t|trp|tod|dvr-ms|mj2|mjp2|cine|mlv|dav|dhav|mvi|bfi|c93|rl2|rpl|sga|siff|yop|pmp|jv|mtv|cavs|vc2|mod|mxg|bmv|gdv|hnm|tmv|ipu|paf|pdv|dfa|imx|cdg|swf|g2m|evc|cin|vid|seq|mm|mv|avs2|avs3|r3d|roq|m2v|dv)$/i.test(item.file?.name||"")||!["h264","vp8","vp9","av1","theora"].includes(videoCodec)||
           videoCodec==="h264"&&info.videoPixelFormat&&!/^(yuv420p|yuvj420p)$/.test(info.videoPixelFormat));
        if(nativeVideo){
          item.codecAudioIndex=Math.max(0,ordinal);
          if(await tryNativeCodec(item))return;
          if(!stillCurrent())return;
          status("Included video decoder unavailable.");
        }
        if(item.sourceAudioExpected&&(needsNativeAudio(track)||ordinal!==Math.max(0,tracks.findIndex(t=>t.default)))){
          item.codecAudioIndex=Math.max(0,ordinal);
          if(await tryNativeCodec(item))return;
          if(!stillCurrent())return;
          status("Included audio decoder unavailable.");
        }
        if(autoplay&&stillCurrent())playCurrent();
      }).catch(()=>{if(autoplay&&stillCurrent())playCurrent();});
      return;
    }
    if(standaloneChapters&&item.file&&window.DKCodecBridge?.probe){
      // Explicit Original/MP4/WebM selections also need embedded chapters.
      void localCodecBridge.probe(item.file).then(info=>{
        if(state.queue.includes(item))mergeChapters(item,info.chapters);
      }).catch(()=>{});
    }
    if (needsRemux) {
      item.playbackMethod = "Preparing " + item.requestedFormat.toUpperCase();
      if (item.mkvInspection === "pending") {
        item.compatPending = true;
        status("Checking MKV for the requested format…");
      } else void tryCompatibleFallback(item).then(ok=>{
        if(!ok)void tryNativeCodec(item);
      });
    } else if (cannotConvert) {
      if(codecPlayback && item.file) {
        item.playbackMethod="Preparing included codecs";
        void tryNativeCodec(item);
      }else{
        item.playbackMethod="Unsupported conversion";
        status("Requested format is not available for this file. It has not been converted.");
      }
    } else if (autoplay) {
      playCurrent();
    }
    };
    // Inspect field-order metadata before electing a native filtered stream.
    // Off and Original preserve the old path; Auto never transcodes solely
    // for progressive/unknown metadata. On explicitly forces the filter.
    if((item.deinterlaceMode!=="off"||item.smoothingMode!=="off"||item.hdrMode!=="off"||item.restorationMode!=="off"||item.spatialOptions?.mode!=="off")&&item.file&&codecPlayback){
      const epoch=item.playbackEpoch;
      const valid=()=>current()===item&&item.playbackEpoch===epoch&&!state.stopped;
      item.deinterlacePending=true;
      void (async()=>{
        let filtered=false;
        try{
          const info=await localCodecBridge.probe(item.file);
          if(!valid())return;
          mergeChapters(item,info.chapters);
          const deinterlaceNeeded=info.hasVideo&&(item.deinterlaceMode.startsWith("on")||
            item.deinterlaceMode.startsWith("auto")&&["tt","bb","tb","bt"].includes(info.fieldOrder));
          const target=item.smoothingMode==="auto"?(info.autoSmoothing?60:0):Number(item.smoothingMode)||0;
          const fpsTolerance=["23.976","29.97","59.94"].includes(item.smoothingMode)?0.002:0.5;
          const smoothingNeeded=info.hasVideo&&target>0&&info.sourceFps>0&&Math.abs(info.sourceFps-target)>fpsTolerance;
          const hdrNeeded=info.hasVideo&&!!info.hdr&&["auto","hable","mobius","reinhard","gamma","linear","clip","hdr-full"].includes(item.hdrMode);
          const colourNeeded=info.hasVideo&&!info.hdr&&item.hdrMode.startsWith("sdr709-");
          const restorationNeeded=info.hasVideo&&item.restorationMode!=="off";
          const spatialNeeded=info.hasVideo&&item.spatialOptions?.mode!=="off";
          if(deinterlaceNeeded||smoothingNeeded||hdrNeeded||colourNeeded||restorationNeeded||spatialNeeded){
            status(spatialNeeded?"Preparing spatial video…":hdrNeeded?"Preparing HDR tone mapping…":colourNeeded?"Preparing SDR colour conversion…":restorationNeeded?"Preparing video restoration…":smoothingNeeded?(info.sourceFps>target?"Preparing cinema frame cadence…":"Preparing motion interpolation…"):"Preparing deinterlaced video…");
            filtered=await tryNativeCodec(item);
            if(!filtered&&valid()&&smoothingNeeded&&deinterlaceNeeded){
              item.smoothingMode="off";item.codecAttempted=false;
              filtered=await tryNativeCodec(item);
            }
          }
        }catch(_){}
        if(!valid())return;
        item.deinterlacePending=false;
        if(filtered)return;
        // Failed/unsupported filter must not prevent ordinary playback.
        item.deinterlaceMode="off";
        item.smoothingMode="off";
        item.hdrMode="off";item.restorationMode="off";item.spatialOptions={mode:"off"};
        item.codecAttempted=false;
        proceedNormal();
      })();
    }else proceedNormal();
  };
  reapplyCurrentFormat = () => {
    if (!current()) return;
    const index = state.current;
    const autoplay = !media.paused && !media.ended && !state.stopped;
    load(index, autoplay);
  };
  // When Chromium rejects an MKV container, repackage compatible EBML
  // metadata as WebM without touching its compressed frames or sound.
  // This ONLY applies to VP8/VP9/AV1 plus WebM-permitted audio codecs.
  const retryAsWebM = async item => {
    if (!item || !item.file || item.compatAttempted ||
        !window.DKMkvWebM) return false;
    const info={videoTracks:item.embeddedVideo,
      audioTracks:item.embeddedAudio,tracks:item.embeddedSubtitles};
    const compatible=window.DKMkvWebM.eligible(info,item.file);
    if(!compatible || !media.canPlayType(compatible.mime)){
      if(item.requestedFormat==="webm" && current()===item)
        status("This video format is not supported by the current playback engine.");
      return false;
    }
    const epoch=item.playbackEpoch;
    item.compatAttempted=true;
    try {
      const output=await window.DKMkvWebM.wrap(item.file,info);
      if(!state.queue.includes(item) || current()!==item ||
         item.playbackEpoch!==epoch || state.stopped)return false;
      if(item.compatSrc)URL.revokeObjectURL(item.compatSrc);
      item.compatSrc=URL.createObjectURL(output.blob);
      item.playbackMethod="WebM lossless remux";
      // Another selected item must never inherit this source.
      // Do not interrupt a successfully playing native MKV.
      if(current()===item && !state.stopped &&
         (item.requestedFormat === "webm" ||
          (media.error && (media.error.code===3||media.error.code===4)))){
        media.src=item.compatSrc;
        media.load();
        if(item.autoplayRequested)playCurrent();
        status("Playing MKV using compatible WebM container.",true);
      }
      return true;
    } catch(error){
      if(current()===item && item.playbackEpoch===epoch)
        status("MKV container fallback failed: "+(error?.message||"invalid header"));
      return false;
    }
  };
  const compatibleInfo = item => ({
    videoTracks:item.embeddedVideo,
    audioTracks:item.embeddedAudio,tracks:item.embeddedSubtitles
  });
  const retryAsMP4 = async item => {
    if(!item?.file||item.compatAttempted||!window.DKMkvMP4 ||
       !window.DKMkvMP4.eligible(compatibleInfo(item),item.file))return false;
    const epoch=item.playbackEpoch;
    item.compatAttempted=true;
    const controller=new AbortController();
    item.remuxAbort=controller;
    status("Preparing H.264 and AAC video…");
    try{
      const output=await window.DKMkvMP4.remux(item.file,compatibleInfo(item),{
        signal:controller.signal,
        onProgress:percent=>{
          if(current()===item && item.playbackEpoch===epoch && !state.stopped)
            status("Preparing MP4: "+percent+"% scanned…");
        }
      });
      if(!state.queue.includes(item) || current()!==item ||
         item.playbackEpoch!==epoch || state.stopped)return false;
      if(!media.canPlayType(output.mime))
        throw Error("This H.264/AAC video profile is not supported by the playback engine");
      if(item.compatSrc)URL.revokeObjectURL(item.compatSrc);
      item.compatSrc=URL.createObjectURL(output.blob);
      item.playbackMethod="MP4 lossless remux";
      item.remuxTrackSummary={
        copiedAudioTrack:output.copiedAudioTrack||null,
        skippedTracks:output.skippedTrackCount||0
      };
      if(current()===item&&!state.stopped&&
        (item.requestedFormat === "mp4" ||
         (media.error && (media.error.code===3||media.error.code===4)))){
        media.src=item.compatSrc;media.load();
        if(item.autoplayRequested)playCurrent();
        status("Playing H.264/AAC MKV through an MP4 container.",true);
      }
      return true;
    }catch(error){
      if(error?.name==="AbortError")return false;
      if(current()===item && item.playbackEpoch===epoch) {
        item.playbackMethod="Unsupported conversion";
        status("H.264/AAC container fallback unavailable: "+
          (error?.message||"unsupported stream"));
      }
      return false;
    }finally{
      if(item.remuxAbort===controller)item.remuxAbort=null;
    }
  };
  const tryCompatibleFallback = async item => {
    // Electron-discovered media are not whole-memory Blobs. Their MKV
    // inspection uses range reads, while format changes use native FFmpeg.
    if(!item?.file || item.file.nativeVirtual ||
       item.requestedFormat === "original") return false;
    const info=compatibleInfo(item);
    if(item.requestedFormat === "mp4") {
      if(window.DKMkvMP4?.eligible(info,item.file)) return retryAsMP4(item);
      status("MP4 requires transcoding for this source; unavailable in this build.");
      return false;
    }
    if(item.requestedFormat === "webm") {
      if(window.DKMkvWebM?.eligible(info,item.file)) return retryAsWebM(item);
      status("WebM requires transcoding for this source; unavailable in this build.");
      return false;
    }
    if(window.DKMkvWebM?.eligible(info,item.file)) return retryAsWebM(item);
    if(window.DKMkvMP4?.eligible(info,item.file)) return retryAsMP4(item);
    return false;
  };
  // Conservative browser audio allowlist: an unfamiliar stream is decoded
  // natively rather than accepting video-only playback.
  const needsNativeAudio=track=>{
    const codec=String(track?.codec||"").toLowerCase(),profile=String(track?.profile||"").toLowerCase();
    if(codec==="aac")return !!profile&&!["lc","low complexity"].includes(profile);
    if(codec==="mp3"||codec==="opus"||codec==="vorbis"||codec==="flac")return false;
    return true;
  };
  const tryNativeCodec = async (item,overridePosition=null) => {
    if(!codecPlayback||!(item?.file||item?.networkSource)||item.codecAttempted ||
       item.requestedFormat==="original" ||
       current()!==item||state.stopped)return false;
    item.codecAttempted=true;
    // The previous MKV WebCodecs audio path must be shut down when the
    // complete native FFmpeg stream takes over video AND sound.
    if(mkvAudio) {
      mkvAudio.stop();
      applyVolume();
    }
    const discResume=item.file?.dvdToken&&Number.isFinite(item.discResumeOnce)?Math.max(0,item.discResumeOnce):null;
    if(discResume!==null)delete item.discResumeOnce;
    const resume=Number(item.historyResumeTarget||state.resume[item.key]||0);
    const at=discResume!==null?discResume:item.liveChannel&&!item.tvReplay?0:item.historyResumeTarget>0?Math.max(item.historyResumeTarget,Number.isFinite(overridePosition)?overridePosition:0):
      overridePosition!==null&&Number.isFinite(overridePosition)?Math.max(0,overridePosition):
      Number.isFinite(resume)&&resume>0?resume:
      (Number.isFinite(media.currentTime)?Math.max(0,media.currentTime):0);
    const preferred=state.audioPreferences[item.key];
    if(preferred?.mode==="mkv") {
      const ordinal=(item.embeddedAudio||[]).findIndex(t=>t.number===preferred.number);
      if(ordinal>=0)item.codecAudioIndex=ordinal;
    }
    if(isStream(item)){try{await streamBridge.networkStreamPolicy?.(item.networkToken,{quality:streamPrefs.quality,level:item.streamLevel||0});}catch(_){}if(current()!==item||state.stopped)return false;item.streamPrimed=false;lastProgressAt=Date.now();}
    return codecPlayback.start(item,at,Boolean(item.autoplayRequested),
      ["mp4","webm"].includes(item.requestedFormat)?
          item.requestedFormat:"auto");
  };
  const startNetworkDecoder=async(item,at)=>{
    if(item.networkStarting||current()!==item||state.stopped)return false;
    const epoch=item.playbackEpoch;
    item.fastSrc="";item.iptvCompatibleActive=false;item.networkStarting=true;
    try{
      const ok=await tryNativeCodec(item,at);
      if(ok&&current()===item&&item.playbackEpoch===epoch&&media.error){item.networkError="TV stream could not be decoded";return false;}
      return ok;
    }finally{if(item.playbackEpoch===epoch)item.networkStarting=false;}
  };
  const networkErrorText=item=>{const raw=String(item?.networkError||"");if(item?.networkTransport==="virtual")return (isLiveRadio(item)?"My Radio: ":"My TV: ")+(raw||"Local channel could not be decoded.");if(item?.networkTransport==="atsc")return streamSay(raw?"Antenna TV: "+raw:"Antenna TV unavailable. Check signal or rescan.","Эфирное ТВ недоступно. Проверьте сигнал или повторите поиск.");const pairs=[["Bundled decoder lacks SMB support","Встроенный декодер не поддерживает SMB"],["SMB file could not be opened","Не удалось открыть файл SMB"],["Bundled decoder lacks FTP support","Встроенный декодер не поддерживает FTP"],["Bundled decoder lacks SFTP support","Встроенный декодер не поддерживает SFTP"],["Bundled SFTP decoder cannot verify server identity","Встроенный декодер SFTP не может проверить ключ сервера"],["SFTP file could not be opened or server key is untrusted","Не удалось открыть файл SFTP или ключ сервера не доверен"],["FTP file could not be opened","Не удалось открыть файл FTP"],["Bundled decoder lacks MMS support","Встроенный декодер не поддерживает MMS"],["MMS stream could not be opened","Не удалось открыть поток MMS"],["Bundled decoder lacks RIST support","Встроенный декодер не поддерживает RIST"],["RIST stream could not be opened","Не удалось открыть поток RIST"],["Bundled decoder lacks RTMPS support","Встроенный декодер не поддерживает RTMPS"],["Bundled RTMPS TLS backend requires verification","Требуется проверка модуля TLS для RTMPS"],["RTMPS stream could not be opened securely","Не удалось безопасно открыть поток RTMPS"],["Bundled decoder lacks DASH support","Встроенный декодер не поддерживает DASH"],["DASH manifest could not be opened","Не удалось открыть манифест DASH"],["Bundled decoder lacks SRT support","Встроенный декодер не поддерживает SRT"],["SRT stream could not be opened","Не удалось открыть поток SRT"],["RTMP stream could not be opened","Не удалось открыть поток RTMP"],["RTSP stream could not be opened","Не удалось открыть поток RTSP"],["TV stream denied by broadcaster","Телеканал отклонил запрос"],["TV stream no longer available","Телеканал больше недоступен"],["TV broadcaster returned an error","Ошибка на стороне телеканала"],["Unsupported TV stream format","Неподдерживаемый формат телеканала"],["Unsupported HLS manifest","Неподдерживаемый манифест HLS"],["TV stream destination rejected","Адрес телеканала отклонён"],["TV stream timed out","Время ожидания телеканала истекло"],["TV stream connection failed","Не удалось подключиться к телеканалу"],["Bundled decoder lacks HLS support","Встроенный декодер не поддерживает HLS"],["Bundled decoder lacks HTTP support","Встроенный декодер не поддерживает HTTP"],["Bundled FFmpeg/FFprobe are missing","Встроенные декодеры отсутствуют"],["TV stream could not be decoded","Не удалось декодировать телеканал"]];const pair=pairs.find(([en])=>raw.includes(en))||["Network stream unavailable or unsupported.","Сетевой поток недоступен или не поддерживается."];return raw.startsWith("TV stream could not be decoded:")?raw:window.DKLocale?.pair(...pair)||pair[0];};
  const recoverNetwork=(item,forceNative=false)=>{
    if(item.kind!=="network"||item.networkStarting||state.stopped||metroPreviewPause||!item.autoplayRequested||networkRetryTimer!==null)return false;
    if(item.networkRetries>=5){cancelBufferGate();item.streamBuffering=false;item.autoplayRequested=false;media.pause();if(codecPlayback?.isActive(item))void codecPlayback.stop();updateButtons();status(networkErrorText(item),false,true);return false;}
    const epoch=item.playbackEpoch,at=item.liveChannel&&!item.tvReplay?0:Math.max(0,Number(item.networkLastPosition)||0);
    const lowerProfile=item.iptvCompatibleActive?iptvLowerProfile(item.iptvProfile):null;
    const compatibleRetry=item.iptvCompatibleActive&&(!!lowerProfile||(item.iptvLowRetries||0)<1);
    if(compatibleRetry){if(lowerProfile)item.iptvProfile=lowerProfile;else item.iptvLowRetries=(item.iptvLowRetries||0)+1;item.playbackMethod="IPTV compatible WebM · "+iptvProfileLabel(item.iptvProfile);}
    const native=!compatibleRetry&&(forceNative||item.iptvCompatibleActive||["dash","mms","ftp","sftp","smb","virtual"].includes(item.networkTransport)||codecPlayback?.isActive(item)||["mp4","webm"].includes(item.requestedFormat));
    cancelBufferGate();item.networkRetries++;if(isIPTV(item))item.networkSoftwareOnly=true;item.streamPrimed=false;item.streamBuffering=true;item.streamLevel=Math.min(5,Math.max(item.streamLevel||0,item.networkRetries-1));updateButtons();
    status(compatibleRetry?"Reconnecting IPTV · "+iptvProfileLabel(item.iptvProfile):streamSay("Reconnecting to network media…","Повторное подключение к сетевому потоку…"));
    networkRetryTimer=setTimeout(async()=>{
      networkRetryTimer=null;
      if(current()!==item||item.playbackEpoch!==epoch||state.stopped||!item.autoplayRequested){item.streamBuffering=false;return;}
      if(native&&item.requestedFormat!=="original"&&codecPlayback){
        if(isIPTV(item)){
          media.pause();if(item.iptvCompatibleActive){media.removeAttribute("src");media.load();}item.networkStarting=true;
          try{await codecPlayback.stop();}finally{if(item.playbackEpoch===epoch)item.networkStarting=false;}
          if(current()!==item||item.playbackEpoch!==epoch||state.stopped||!item.autoplayRequested){item.streamBuffering=false;return;}
          lastProgressAt=Date.now();
        }
        if(item.liveChannel&&!item.tvReplay&&(item.networkRetries>=2||/denied|no longer available|could not be decoded/i.test(item.networkError||""))){
          const alternate=await window.DKLibraryBridge?.liveTvAlternate?.(item.networkToken).catch(()=>false);
          if(current()!==item||item.playbackEpoch!==epoch||state.stopped||!item.autoplayRequested){item.streamBuffering=false;return;}
          if(alternate){item.networkError="";status(window.DKLocale?.pair("Trying another channel source…","Подключение к другому источнику телеканала…")||"Trying another channel source…");}
        }
        item.codecAttempted=false;
        const ok=await startNetworkDecoder(item,at);
        if(!ok&&current()===item&&item.playbackEpoch===epoch&&!state.stopped){
          if(!recoverNetwork(item,true))status(networkErrorText(item),false,true);
        }
      }else{
        item.networkResume=at;
        media.pause();media.crossOrigin="anonymous";media.preload="auto";media.src=compatibleRetry?iptvProfileSrc(item):item.src;media.load();
        if(isStream(item)&&primeStream(item,"reconnect"))return;
        lastProgressAt=Date.now();item.streamBuffering=false;
        const play=media.play();
        if(play?.catch)play.catch(()=>{if(current()===item&&item.playbackEpoch===epoch&&!state.stopped&&!media.error)status(networkErrorText(item),false,true);});
      }
    },Math.min(12000,1000*2**(item.networkRetries-1)));
    return true;
  };
  const releaseCompatible = item => {
    if(item?.remuxAbort){
      item.remuxAbort.abort();
      item.remuxAbort=null;
    }
    if(item?.compatSrc){
      try{URL.revokeObjectURL(item.compatSrc);}catch(_){}
      item.compatSrc=null;
    }
  };
  const releaseNetwork=item=>{if(item?.liveChannel)resetTVBuffer(item);if(item?.networkToken)void window.DKLibraryBridge?.networkRelease(item.networkToken).catch(()=>{});};
  const releaseArtwork = item => {
    if(item?.folderArtworkSrc){
      try{URL.revokeObjectURL(item.folderArtworkSrc);}catch(_){}
      item.folderArtworkSrc=null;
    }
    if(item?.thumbnailBlob && item.thumbnail){
      try { URL.revokeObjectURL(item.thumbnail); } catch (_) {}
      item.thumbnail=null;item.thumbnailBlob=false;
    }
  };
  const removeItem = index => {
    if (index < 0 || index >= state.queue.length) return;
    resetSeamlessAudio();
    if(nextCountdown?.item===state.queue[index]||state.current===index)cancelNextCountdown();
    const wasCurrent = state.current === index;
    if (wasCurrent) rememberPosition();
    const old = state.queue.splice(index, 1)[0];
    if (wasCurrent) {
      if (state.queue.length) { state.current = -1; load(Math.min(index, state.queue.length - 1), false); }
      else { idle(); if(old.kind!=="network"&&!old.file?.dvdToken)clearRememberedMedia(); }
    } else {
      if (index < state.current) state.current--;
      renderQueue();
    }
    releaseArtwork(old);
    releaseNetwork(old);
    releaseCompatible(old);
    if (old.kind === "file") URL.revokeObjectURL(old.src);
    rememberQueueSequence();
  };
  // Open files selects a movie to watch now unless another is playing.
  // The Up Next button queues without ever interrupting current playback.
  // Restore reopens the previous file paused at its remembered position.
  const addFiles = (files, handles = [], mode = "open", artData = null) => {
    const posterMap = artData && window.DKLocalArtwork
      ? window.DKLocalArtwork.match(artData.media, artData.artwork) : new Map();
    const accepted = Array.from(files || []).map((file, index) => ({
      file, handle: handles[index] || null,
      path: artData?.media?.[index]?.path || file.webkitRelativePath || file.name
    })).filter(entry => !!entry.file);
    // User-selected files are handed to the decoder regardless of suffix;
    // container recognition and successful playback are separate questions.
    if (!accepted.length) { status("No supported media file selected. Choose a video or audio file."); return; }
    const playing = Boolean(current()) && !state.stopped && !media.paused && !media.ended;
    const plan = window.DKQueueAutoplay.plan(mode, state.current, state.queue.length, playing);
    const newItems = [];
    for (const {file, handle, path} of accepted) {
      const item = {kind: "file", name: file.name, audio: fileIsAudio(file), chapters:Array.isArray(artData?.cueChapters)?artData.cueChapters:[],
        libraryId:artData?.libraryId||(window.DKLibraryBridge?.internalPages&&
          String(file.nativeId||"").startsWith("native:")?file.nativeId:null),
        historyDuration:Number(artData?.libraryDuration)||0,
        episodeTitle:artData?.episodeTitle||"",
        // Metadata-only name for Show/Season 1/01 - Title layouts.
        // The actual media file, handle, MIME and decoder path are unchanged.
        metadataFilename:artData?.metadataFilename||file.name,
        file, src:file.nativeVirtual&&artData?.nativeSrc?
          artData.nativeSrc:URL.createObjectURL(file), handle,
        path, folderArtwork: posterMap.get(path) || null,
        size: file.size, mime: file.type || "",
        key: file.dvdToken||("file:" + file.name + ":" + file.size + ":" + file.lastModified),
        embeddedSubtitles: [], embeddedAudio: [], embeddedVideo: [], mkvInspection: "not-mkv"};
      newItems.push(item);
      if(window.DKLibraryBridge?.internalPages&&item.libraryId&&artData?.libraryId){
        item.libraryResumeOverride=Math.max(0,Number(artData.libraryPosition)||0);
      }else{
        if(artData?.libraryHistoryReset){delete state.resume[item.key];write(store.resume,state.resume);}
        if(item.libraryId&&Number(artData?.libraryPosition)>2&&!(Number(state.resume[item.key])>2))
          state.resume[item.key]=Number(artData.libraryPosition);
      }

    }
    // Put an explicitly opened movie ahead of pending entries, retaining
    // existing queue order. Multi-selection starts only the first new file.
    state.queue.splice(plan.insertAt, 0, ...newItems);
    if (playbackOrder.shuffle) {
      if (plan.activate) {
        // Keep the newly opened selection first, shuffle only its successors.
        const active=state.queue[plan.insertAt];
        state.current=plan.insertAt;
        shuffleUpcoming();
        state.current=-1;
        if (state.queue[plan.insertAt]!==active)
          throw new Error("Shuffle changed the activated item");
      } else shuffleUpcoming();
    }
    rememberQueueSequence();
    if (plan.activate) load(plan.insertAt, plan.autoplay);
    else renderQueue();
    // An explicit Library Play is not a queue-only action. Do not cover
    // a real playback error with a misleading "Added to queue" notice.
    if(mode!=="play-now")status("Added " + accepted.length + (accepted.length === 1 ? " file" : " files") + " to the queue.", true);
  };

  // Folder selection is permission-scoped. Chromium and standalone Kinehall
  // store the approved directory handle, never the media bytes themselves.
  const folderLabel = byId("folderStatus");
  const folderReconnectButton = byId("reopenFolder");
  const folderForgetButton = byId("forgetFolder");
  const folderInput = byId("folderFallback");
  const folderLimit = window.DKFolderAccess.MAX_FILES;
  const mediaKeyFor = file => "file:" + file.name + ":" + file.size + ":" + file.lastModified;
  const updateFolderUI = (message = null) => {
    const standaloneFolders=Boolean(window.DKLibraryBridge?.internalPages);
    folderReconnectButton.hidden = !standaloneFolders && !state.folderName;
    folderForgetButton.hidden = !standaloneFolders && !state.folderName;
    folderReconnectButton.disabled = standaloneFolders && !state.folderName;
    folderForgetButton.disabled = standaloneFolders && !state.folderName;
    folderLabel.textContent = message ||
      (state.folderName ? "Saved folder: " + state.folderName : "No folder selected");
  };
  updateFolderUI();
  const collectFolder = async (handle, reason) => {
    const epoch = ++state.folderScanVersion;
    folderLabel.textContent = "Scanning folder: " + handle.name;
    try {
      const result = await window.DKFolderAccess.scan(handle, {maxFiles:folderLimit});
      if (epoch !== state.folderScanVersion) return;
      const known = new Set(state.queue.map(item => item.key));
      const selections = [];
      for (const item of result.files) {
        const key = mediaKeyFor(item.file);
        if (!known.has(key)) {
          known.add(key);
          selections.push(item);
        }
      }
      if (selections.length) addFiles(selections.map(e => e.file),
        selections.map(e => e.handle), "queue",
        {media:selections,artwork:result.artwork});
      // Opening a folder can also supply artwork for a movie that was
      // already opened manually before the folder was selected.
      if (window.DKLocalArtwork && result.artwork?.length) {
        const posters=window.DKLocalArtwork.match(result.files,result.artwork);
        let updated=false;
        for(const entry of result.files){
          const existing=state.queue.find(item=>item.key===mediaKeyFor(entry.file));
          if(existing&&!existing.folderArtwork&&posters.has(entry.path)){
            existing.folderArtwork=posters.get(entry.path);
            updated=true;
          }
        }
        if(updated)renderQueue();
      }
      // A previously watched file can be recovered through a still-approved
      // directory handle even if its individual file handle expired.
      if (reason === "startup" && !current()) {
        restoreQueueSequence();
        const saved = read(store.lastMedia, null);
        const previous = saved ? state.queue.findIndex(item =>
          saved.key ? item.key === saved.key : item.name === saved.name) : -1;
        if (previous >= 0) load(previous, false);
      }
      const count = result.files.length;
      updateFolderUI("Folder: " + handle.name);
      if (!count) status("Folder contains no supported media files.");
      else if (result.truncated)
        status("Folder scan limited to " + folderLimit + " files.", true);
      else if (selections.length)
        status("Added " + selections.length + " files from folder.", true);
      else if (reason !== "startup") status("Folder is already in Up Next.", true);
    } catch (_) {
      if (epoch !== state.folderScanVersion) return;
      updateFolderUI("Saved folder: " + handle.name);
      status("Folder access failed. Choose or reconnect the folder.");
    }
  };
  const chooseFolder = async () => {
    if (typeof window.showDirectoryPicker !== "function") {
      // Chromium fallback offers a one-session folder selection.
      folderInput.click();
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({
        id: "dk-kinehall-media-folder", mode: "read"
      });
      if (!handle || handle.kind !== "directory") return;
      ++state.folderScanVersion;
      state.folderHandle = handle;
      state.folderName = handle.name;
      write(store.folderName, handle.name);
      updateFolderUI();
      try {
        await storedHandle("save", handle, folderHandleKey);
      } catch (_) {
        status("Folder available for this session. Choose it again next time.");
      }
      await collectFolder(handle, "selection");
    } catch (error) {
      if (error?.name !== "AbortError")
        status("Folder access failed. Choose or reconnect the folder.");
    }
  };
  const reopenFolder = async () => {
    let handle = state.folderHandle;
    if (!handle) {
      try { handle = await storedHandle("read", null, folderHandleKey); }
      catch (_) {}
    }
    if (!handle || handle.kind !== "directory") {
      await chooseFolder();
      return;
    }
    try {
      let permission = typeof handle.queryPermission === "function" ?
        await handle.queryPermission({mode:"read"}) : "prompt";
      if (permission !== "granted" && typeof handle.requestPermission === "function")
        permission = await handle.requestPermission({mode:"read"});
      if (permission !== "granted") {
        updateFolderUI("Saved folder: " + handle.name);
        status("Folder access needs permission. Reopen to grant access.");
        return;
      }
      state.folderHandle = handle;
      state.folderName = handle.name;
      updateFolderUI();
      await collectFolder(handle, "reopen");
    } catch (_) {
      status("Folder access failed. Choose or reconnect the folder.");
    }
  };
  const forgetFolder = async () => {
    ++state.folderScanVersion;
    state.folderHandle = null;
    state.folderName = "";
    try {
      localStorage.removeItem(store.folderName);
      localStorage.removeItem(store.queueSequence);
    } catch (_) {}
    try { await storedHandle("delete", null, folderHandleKey); } catch (_) {}
    updateFolderUI();
    status("Folder forgotten. Queued movies remain available this session.", true);
  };
  const restoreSavedFolder = async () => {
    if (!state.folderName) return;
    updateFolderUI();
    try {
      const handle = await storedHandle("read", null, folderHandleKey);
      if (!handle || handle.kind !== "directory") {
        status("Folder access needs permission. Reopen to grant access.");
        return;
      }
      state.folderHandle = handle;
      const permission = typeof handle.queryPermission === "function" ?
        await handle.queryPermission({mode:"read"}) : "prompt";
      if (permission === "granted") await collectFolder(handle, "startup");
      else status("Folder access needs permission. Reopen to grant access.");
    } catch (_) {
      status("Folder access needs permission. Reopen to grant access.");
    }
  };
  byId("selectFolder").addEventListener("click", () => { void chooseFolder(); });
  folderReconnectButton.addEventListener("click", () => { void reopenFolder(); });
  folderForgetButton.addEventListener("click", () => { void forgetFolder(); });
  folderInput.addEventListener("change", event => {
    const entries=Array.from(event.target.files||[]);
    event.target.value="";
    if(!entries.length)return;
    const name=String(entries[0].webkitRelativePath||"").split("/")[0];
    if(name)updateFolderUI("Session folder: "+name);
    const mediaFiles=entries.filter(fileIsMedia).slice(0,folderLimit);
    const artwork=entries.filter(file=>/\.(?:jpe?g|png|webp)$/i.test(file.name))
      .slice(0,1000).map(file=>({file,path:file.webkitRelativePath||file.name}));
    addFiles(mediaFiles,[],"queue",{
      media:mediaFiles.map(file=>({file,path:file.webkitRelativePath||file.name})),
      artwork
    });
    status("Folder available for this session. Choose it again next time.", true);
  });

  // Chromium's File System Access picker provides permissioned file handles.
  // If the picker API is unavailable in the current Chromium context, use
  // a temporary file input without persistent-file permissions.
  const openLocalFiles = async (mode = "open") => {
    state.pendingPickerMode = mode;
    if(window.DKLibraryBridge?.internalPages){
      // Native Chromium file inputs preserve the selected disk path for
      // Electron webUtils; File System Access handles may not.
      byId("filePicker").click();return;
    }
    if (typeof window.showOpenFilePicker !== "function") {
      byId("filePicker").click();
      return;
    }
    try {
      const handles = await window.showOpenFilePicker({id: "dk-media-player", multiple: true});
      const selected = [];
      for (const handle of handles) {
        try {
          const file = await handle.getFile();
          // Explicitly selected files are probed by the playback engine;
          // never reject an unusual codec solely by its filename extension.
          selected.push({file, handle});
        } catch (_) { /* Continue opening remaining files. */ }
      }
      if (selected.length) addFiles(selected.map(item => item.file),
                                    selected.map(item => item.handle), mode);
      else status("No readable video or audio file was selected.");
    } catch (error) {
      if (error && error.name === "AbortError") return;
      status("The file picker could not open. Try dragging a file onto the player.");
    }
  };

  const showRestoreChoice = (saved, hint) => {
    const button = byId("restoreMedia");
    button.textContent = "Restore " + (saved.name || "last file");
    button.hidden = false;
    byId("restoreHint").textContent = hint;
    byId("restoreHint").hidden = false;
  };
  const sameSavedFile=(saved,file)=>Boolean(file&&saved.key===
    "file:"+file.name+":"+file.size+":"+file.lastModified);
  const findSavedCatalogRow=async saved=>{
    const rows=await window.DKLibraryStore?.entries?.()||[];
    // Older temporary-file records lack a native path. Use the complete
    // stored fingerprint, not merely a filename or a fuzzy title.
    const matches=rows.filter(row=>row.source==="native"&&!row.missing&&
      row.filename===saved.name&&(
        saved.key==="file:"+row.filename+":"+row.size+":"+row.modified||
        saved.key==="file:"+row.filename+":"+row.size+":"+Math.trunc(row.modified)
      )&&(!saved.libraryId||row.id===saved.libraryId));
    return matches.length===1?matches[0]:null;
  };
  const restoreStandalone=async(saved,allowPermission=false)=>{
    if(restoreInFlight)return restoreInFlight;
    restoreInFlight=(async()=>{
      const bridge=window.DKLibraryBridge;
      if(!saved?.key||!bridge?.internalPages)return false;
      await nativeRestoreWrites;
      if(read(store.lastMedia,null)?.key!==saved.key)return false;
      const existing=state.queue.map((item,index)=>({item,index})).filter(({item})=>
        item.key===saved.key&&(!saved.libraryId||item.libraryId===saved.libraryId));
      if(existing.length===1){
        if(existing[0].index!==state.current||state.stopped)load(existing[0].index,false);
        status("Last file restored. Press Play to resume.",true);
        return true;
      }
      if(existing.length>1)return false;
      // If a previously saved native grant is invalid, fail rather than
      // guessing a different file with the same name.
      let nativeSelection;
      try{nativeSelection=await bridge.restoreMedia?.(saved.key);}
      catch(_){return false;}
      let catalogRow=null;
      if(!nativeSelection){
        try{
          catalogRow=await findSavedCatalogRow(saved);
          if(catalogRow)nativeSelection={row:catalogRow,opened:
            await bridge.nativeOpen(catalogRow.id,catalogRow.nativePath)};
        }catch(_){catalogRow=null;}
      }
      if(nativeSelection){
        const selected=window.DKNativeFile.create(nativeSelection.row,nativeSelection.opened,bridge);
        if(!sameSavedFile(saved,selected.file)){
          // Chromium File timestamps use integer milliseconds; catalog
          // filesystem timestamps may retain the fractional part.
          const rounded="file:"+selected.file.name+":"+selected.file.size+":"+Math.trunc(selected.file.lastModified);
          if(!catalogRow||rounded!==saved.key)return false;
          if(Number(state.resume[saved.key])>0)
            state.resume["file:"+selected.file.name+":"+selected.file.size+":"+selected.file.lastModified]=state.resume[saved.key];
        }
        if(read(store.lastMedia,null)?.key!==saved.key||current())return false;
        if(!catalogRow)catalogRow=await window.DKLibraryStore?.resolvePlaybackEntry?.(
          selected.file,saved.libraryId).catch(()=>null);
        if(read(store.lastMedia,null)?.key!==saved.key||current())return false;
        addFiles([selected.file],[],"restore",{
          nativeSrc:selected.src,libraryId:catalogRow?.id||saved.libraryId||null,
          libraryPosition:catalogRow?.position||0,episodeTitle:catalogRow?.episodeTitle||""
        });
        status("Last file restored. Press Play to resume.",true);
        return true;
      }
      // Retain valid historical FileSystem handles, including explicit
      // permission prompts on a Restore click, without opening a picker.
      if(saved.kind==="file"){
        try{
          await handleWrites;
          const handle=await storedHandle("read");
          if(!handle?.getFile)return false;
          let permission=await handle.queryPermission?.({mode:"read"});
          if(permission!=="granted"&&allowPermission)
            permission=await handle.requestPermission?.({mode:"read"});
          if(permission!=="granted")return false;
          const file=await handle.getFile();
          if(!sameSavedFile(saved,file)||current()||read(store.lastMedia,null)?.key!==saved.key)return false;
          addFiles([file],[handle],"restore",{libraryId:saved.libraryId||null});
          status("Last file restored. Press Play to resume.",true);
          return true;
        }catch(_){}
      }
      return false;
    })().catch(()=>false).finally(()=>{restoreInFlight=null;});
    return restoreInFlight;
  };
  const restoreLastMedia = async () => {
    const saved = read(store.lastMedia, null);
    if (!saved || state.queue.length) return;
    if (saved.kind === "url") {
      // Do not reopen links remembered by an older release.
      try { localStorage.removeItem(store.lastMedia); } catch (_) {}
      return;
    }
    if (saved.kind !== "file" && saved.kind !== "temporary-file") return;
    if(window.DKLibraryBridge?.internalPages){
      showRestoreChoice(saved,"Restore the previously selected file.");
      if(!await restoreStandalone(saved))
        showRestoreChoice(saved,"Saved file unavailable. Reconnect its drive or scan Library.");
      return;
    }
    // Permission can expire, and temporary inputs cannot reopen a file
    // silently. Offer the user a Chromium reselect/permission workflow.
    showRestoreChoice(saved, "Choose the same file again to resume where you stopped.");
    if (saved.kind === "temporary-file") return;
    try {
      await handleWrites;
      const handle = await storedHandle("read");
      if (!handle || typeof handle.getFile !== "function" || state.queue.length) return;
      state.restoreHandle = handle;
      const permission = typeof handle.queryPermission === "function" ?
        await handle.queryPermission({mode: "read"}) : "prompt";
      if (state.queue.length) return;
      if (permission === "granted") {
        const file = await handle.getFile();
        if (state.queue.length) return;
        addFiles([file], [handle], "restore");
        status("Last file restored. Press Play to resume.", true);
      } else {
        showRestoreChoice(saved, "Allow access or select the same file again to resume.");
      }
    } catch (_) {
      showRestoreChoice(saved, "The saved file could not be reopened. Select it again.");
    }
  };
  byId("restoreMedia").addEventListener("click", async () => {
    if(window.DKLibraryBridge?.internalPages){
      const saved=read(store.lastMedia,null);
      if(!await restoreStandalone(saved,true))status("Saved file unavailable. Reconnect its drive or scan Library.");
      return;
    }
    if (state.queue.length) return;
    const handle = state.restoreHandle;
    if (handle) {
      try {
        const permission = typeof handle.requestPermission === "function" ?
          await handle.requestPermission({mode: "read"}) : "prompt";
        if (permission === "granted") {
          const file = await handle.getFile();
          if (state.queue.length) return;
          addFiles([file], [handle], "restore");
          status("File restored. Press Play to resume.", true);
          return;
        }
      } catch (_) { /* Fall back to the normal file picker below. */ }
    }
    status("Choose your previously opened file to restore its saved position.");
    await openLocalFiles("restore");
  });
  byId("openEmpty").addEventListener("click", () => { void openLocalFiles("open"); });
  if(window.DKLibraryBridge?.nativeLibrary&&window.DKLibraryBridge?.showLibrary){
    const button=byId("returnToLibrary");
    button.classList.remove("ghost");button.classList.add("primary","dk-window-nav");
    button.innerHTML='<svg class="dk-metro-top-icon" width="16" height="16" viewBox="0 0 1248 1248" aria-hidden="true" focusable="false"><path fill="#fff" fill-rule="evenodd" d="M177 387 563 313 563 606 177 606Z M606 306 1073 213 1073 606 606 606Z M177 643 563 643 563 973 177 903Z M606 643 1073 643 1073 1058 606 980Z M738 695 962 819 738 940Z"/></svg><span>Windows</span>';button.title="Windows";button.setAttribute("aria-label","Windows");
  }
  if(window.DKLibraryBridge?.internalPages){
    document.documentElement.classList.add("dk-standalone");
    const footer=document.querySelector(".footer");
    if(footer&&window.DKLibraryBridge.openACP){
      footer.classList.add("dk-branded-footer");
      const brand=document.createElement("a"),link=document.createElement("a");
      brand.className="dk-repo-link";brand.href="https://github.com/dereksparks1982/dkkinehall";brand.addEventListener("click",event=>{event.preventDefault();void window.DKLibraryBridge.openRepo().catch(()=>status("Could not open external website."));});
      brand.textContent="DK Media Window";
      const left=document.createElement("span"),company=document.createElement("a"),leftSymbol=document.createElement("span");
      left.className="dk-footer-left";company.className="dk-repo-link";company.href="https://github.com/dereksparks1982";company.textContent="DK Softworks";
      company.addEventListener("click",event=>{event.preventDefault();void window.DKLibraryBridge.openSoftworks().catch(()=>status("Could not open external website."));});
      leftSymbol.textContent="☭";leftSymbol.setAttribute("aria-hidden","true");left.append(brand,leftSymbol,link);
      link.href="https://acp.us/";link.textContent="ACP";
      link.addEventListener("click",event=>{
        event.preventDefault();
        void window.DKLibraryBridge.openACP().catch(()=>status("Could not open external website."));
      });
      const right=document.createElement("span"),ru=document.createElement("a"),symbol=document.createElement("span");
      right.className="dk-footer-right";ru.textContent="RU";ru.href="http://government.ru/en/";
      ru.addEventListener("click",event=>{event.preventDefault();void window.DKLibraryBridge.openRU().catch(()=>status("Could not open external website."));});
      symbol.textContent="☭";symbol.setAttribute("aria-hidden","true");right.append(company,symbol,ru);
      footer.replaceChildren(left,right);
    }
    const bridge=window.DKLibraryBridge;
    let lastSideButton=-Infinity,lastSideDirection=0;
    const navigateLocal=direction=>{
      if(lastSideDirection===direction&&performance.now()-lastSideButton<180)return;
      lastSideDirection=direction;lastSideButton=performance.now();
      const modal=[...document.querySelectorAll("dialog[open]")].pop();
      if(modal){if(direction<0)modal.close();return;}
      if(settingsDetails?.open){if(direction<0)settingsDetails.open=false;return;}
      if(document.body.classList.contains("dk-metro-more-open")){if(direction<0)byId("dkMetroMore")?.click();return;}
      void bridge.navigateHistory?.(direction).catch(()=>{});
    };
    bridge.onNavigationCommand?.(navigateLocal);
    const navigateMouse=event=>{
      if(event.button!==3&&event.button!==4)return;
      event.preventDefault();event.stopImmediatePropagation();
      navigateLocal(event.button===3?-1:1);
    };
    window.addEventListener("mouseup",navigateMouse,true);window.addEventListener("auxclick",navigateMouse,true);
  }
  if(window.DKLibraryBridge?.internalPages){
    const server=byId("playerServer"),lamp=byId("playerServerLight"),bridge=window.DKLibraryBridge;
    server.hidden=false;server.addEventListener("click",()=>void bridge.showLibrary("server"));
    let busy=false,state="unknown";
    const labels={
      ready:["Server running","Сервер работает"],scanning:["Server running · Scanning library","Сервер работает · Сканирование медиатеки"],
      off:["Server off","Сервер выключен"],unavailable:["Server unavailable","Сервер недоступен"],
      starting:["Starting server…","Запуск сервера…"],stopping:["Stopping server…","Остановка сервера…"],
      external:["External server configured","Настроен внешний сервер"],unknown:["Server status unknown","Состояние сервера неизвестно"]
    };
    const paint=()=>{const ru=byId("languageSelect").value==="ru",label=(labels[state]||labels.unknown)[ru?1:0];lamp.dataset.state=state;server.title=label;server.setAttribute("aria-label",(ru?"Настройки сервера":"Server Settings")+" · "+label);};
    const poll=async()=>{
      if(busy||document.hidden)return;busy=true;
      try{const response=await bridge.metadataRequest("dk-jellyfin://catalog/status","json");if(!response.ok)throw Error("Server status unavailable");const value=JSON.parse(response.text);state=Object.hasOwn(labels,value.state)?value.state:"unknown";}
      catch(_){state="unknown";}finally{busy=false;paint();}
    };
    byId("languageSelect").addEventListener("change",paint);document.addEventListener("visibilitychange",()=>void poll());
    paint();void poll();setInterval(()=>void poll(),3000);
  }
  byId("returnToLibrary").addEventListener("click",()=>{
    if(window.DKLibraryBridge?.showLibrary) {
      void window.DKLibraryBridge.showLibrary("start");
    }else if(window.opener&&!window.opener.closed) {
      window.opener.focus();
    }else{
      const home=window.open("./library.html","dk-kinehall-library");
      if(!home)window.location.assign("./library.html");
    }
  });
  byId("addQueueFiles").addEventListener("click", () => { void openLocalFiles("queue"); });
  // Local playlist controls are standalone-only; the web edition is unchanged.
  if(window.DKLibraryBridge?.importLocalPlaylist){
    const buttons=[];
    let importing=false;
    const importPlaylist=async mode=>{
      if(importing)return;
      importing=true;buttons.forEach(button=>button.disabled=true);
      try{
        const result=await window.DKLibraryBridge.importLocalPlaylist(document.documentElement.lang);
        if(result?.cancelled)return;
        const selected=[];
        let skipped=Number(result?.skipped)||0;
        for(const {row,opened,cueChapters} of result?.rows||[]){
          try{const native=window.DKNativeFile.create(row,opened,window.DKLibraryBridge);
            selected.push({...native,cueChapters:(Array.isArray(cueChapters)?cueChapters:[]).filter(ch=>Number.isFinite(ch.startTime)&&ch.startTime>=0).map(ch=>({startTime:ch.startTime,text:ch.text||streamSay("Track ","Дорожка ")+ch.number}))});}
          catch(_){skipped++;}
        }
        if(!selected.length){
          status(streamSay("No accessible local videos in this playlist.","В списке нет доступных местных видео."));return;
        }
        // New queue entries are inserted at the front, so insert a playlist
        // batch backward to preserve its own authored track order. Opening
        // from idle still starts its first entry, with successors queued next.
        const active=!!current()&&!state.stopped&&!media.paused&&!media.ended;
        const enqueue=item=>addFiles([item.file],[],"queue",{nativeSrc:item.src,cueChapters:item.cueChapters});
        if(mode==="open"&&!active){
          const first=selected[0];
          addFiles([first.file],[],"open",{nativeSrc:first.src,cueChapters:first.cueChapters});
          for(const item of selected.slice(1).reverse())enqueue(item);
        }else{
          for(const item of [...selected].reverse())enqueue(item);
        }
        status(streamSay("Playlist imported. Added: "+selected.length+". Skipped: "+skipped+".",
          "Список импортирован. Добавлено: "+selected.length+". Пропущено: "+skipped+"."),true);
      }catch(_){
        status(streamSay("Cannot import this local playlist. Use a supported UTF-8 video list with up to 256 entries.",
          "Не удалось импортировать список. Выберите список видео в кодировке ЮТФ-8 с числом записей не более 256."));
      }finally{importing=false;buttons.forEach(button=>button.disabled=false);}
    };

    // The Media menu owns both import and export. No new sidebar button,
    // playlist window or duplicate queue management control is needed.
    saveLocalPlaylist=async()=>{
      const bridge=window.DKLibraryBridge;
      if(importing||!bridge?.exportLocalPlaylist)return;
      const pending=state.queue.slice(Math.max(0,state.current)).filter(item=>item?.kind==="file"&&item.file&&!item.file.dvdToken);
      if(!pending.length){status("No local files in Up Next to save.");return;}
      if(pending.length>256){status("A playlist can contain at most 256 local files.");return;}
      importing=true;buttons.forEach(button=>button.disabled=true);
      try{
        const result=await bridge.exportLocalPlaylist(pending.map(item=>item.file));
        if(result?.cancelled)return;
        if(!result?.saved){status("No accessible local files were saved.");return;}
        status("Up Next playlist saved: "+result.filename+" · "+result.saved+" files"+
          (result.skipped?" · "+result.skipped+" skipped":""),true);
      }catch(_){status("Could not save this playlist. Choose a new playlist filename and try again.");}
      finally{importing=false;buttons.forEach(button=>button.disabled=false);}
    };
    for(const [anchor,mode] of [["openEmpty","open"],["addQueueFiles","queue"]]){
      const button=document.createElement("button");
      button.type="button";button.className="btn ghost";
      button.textContent=mode==="queue"?"+ Playlist":"Import local playlist…";
      if(mode==="queue"){button.id="addQueuePlaylist";button.title=streamSay("Import local playlist…","Импорт списка воспроизведения…");}
      button.addEventListener("click",()=>void importPlaylist(mode));
      byId(anchor).after(button);buttons.push(button);
      if(mode==="queue"&&window.DKLibraryBridge?.internalPages)button.hidden=true;
    }
    window.DKLocale?.apply();
  }
  byId("filePicker").addEventListener("change", event => {
    const mode = state.pendingPickerMode;
    state.pendingPickerMode = "open";
    if (event.target.files && event.target.files.length)
      addFiles(event.target.files, [], mode);
    event.target.value = "";
  });
  for (const eventName of ["dragenter", "dragover"]) screen.addEventListener(eventName, event => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    screen.classList.add("dragging");
  });
  for (const eventName of ["dragleave", "drop"]) screen.addEventListener(eventName, event => {
    event.preventDefault();
    screen.classList.remove("dragging");
  });
  screen.addEventListener("drop", event => {
    const files = event.dataTransfer && event.dataTransfer.files;
    if (!files || !files.length) return;
    // Only one drop target: the picture itself. Start playback when empty;
    // otherwise add all dropped media to Up Next without interrupting
    // the movie, even if it is paused or stopped.
    addFiles(files, [], current() ? "queue" : "open");
  });
  byId("clearQueue").addEventListener("click", () => {
    resetSeamlessAudio();
    cancelNextCountdown();
    // Clearing Up Next should not interrupt the episode currently on screen.
    const old = state.queue.splice(state.current + 1);
    old.forEach(item => {
      releaseArtwork(item);
      releaseNetwork(item);
      releaseCompatible(item);
      if (item.kind === "file") URL.revokeObjectURL(item.src);
    });
    rememberQueueSequence();
    renderQueue();
    status("Up Next cleared.", true);
  });
  const togglePlayback = () => {
    metroPreviewPause=null;
    const item=current();if(!item)return;
    if(canOnDemand(item)&&!media.paused&&!state.stopped){void switchOnDemand(true);return;}
    if(isLiveRadio(item)){if(state.stopped)load(state.current,true);else if(media.paused)playCurrent();else stopCurrent(true);return;}
    if(isStream(item)&&!state.stopped){
      if(bufferGate||networkRetryTimer!==null||(!media.paused&&!media.ended)||item.networkStarting){item.autoplayRequested=false;cancelNetworkRetry();item.streamBuffering=false;media.pause();updateButtons();status("");return;}
      item.autoplayRequested=true;item.streamPrimed=false;
      if(item.networkStarting)return;
      if(media.error||media.ended||item.networkRetries>=5||!media.getAttribute("src")){item.networkRetries=0;item.codecAttempted=false;if(item.iptvCompatibleActive){item.iptvLowRetries=0;recoverNetwork(item,false);return;}if(item.requestedFormat!=="original"&&codecPlayback){void startNetworkDecoder(item,item.liveChannel?0:Math.max(0,Number(item.networkLastPosition)||0)).then(ok=>{if(!ok&&current()===item&&!state.stopped&&!recoverNetwork(item,true))status(networkErrorText(item),false,true);});}else recoverNetwork(item,false);return;}
    }
    if (media.paused || media.ended) playCurrent();
    else {resetSeamlessAudio();media.pause();}
  };
  // On-picture controls are visible while paused, when focused, or while the
  // user interacts; they fade during uninterrupted playback.
  const controls = byId("screenControls");
  const contextMenu = byId("playerContextMenu");
  const infoPanel = byId("mediaInfo");
  const settingsDetails = document.querySelector(".player-bar-settings");
  let openPictureAdjustments=null;
  if(window.DKLibraryBridge?.internalPages && settingsDetails){
    const close=document.createElement("button");
    close.type="button";close.id="closePlayerSettings";close.className="dk-settings-close";
    close.textContent="×";
    const label=()=>{const text=window.DKLocale?.pair("Close settings","Закрыть настройки")||"Close settings";close.title=text;close.setAttribute("aria-label",text);};
    label();
    byId("languageSelect").addEventListener("change",()=>queueMicrotask(label));
    byId("playerSettingsPanel").prepend(close);
    close.addEventListener("click",()=>{settingsDetails.open=false;settingsDetails.querySelector("summary")?.focus();});
  }
  // Standalone picture enhancements only. CSS and local SVG filters operate
  // on the existing video element; no decoding, canvas copies or file writes.
  if(window.DKLibraryBridge?.internalPages&&settingsDetails){
    const key="dk-kinehall.picture.v1";
    const posterizeEngine=window.DKVideoPosterize;
    const gradientEngine=window.DKVideoGradientEdges;
    const grainEngine=window.DKVideoGrain;
    const logoEngine=window.DKVideoLogoOverlay;
    const specs=[
      {id:"brightness",label:"Brightness",min:0,max:200,step:1,neutral:100,unit:"%"},
      {id:"contrast",label:"Contrast",min:0,max:200,step:1,neutral:100,unit:"%"},
      {id:"saturation",label:"Saturation",min:0,max:200,step:1,neutral:100,unit:"%"},
      {id:"hue",label:"Hue",min:-180,max:180,step:1,neutral:0,unit:"°"},
      {id:"gamma",label:"Gamma",min:0.25,max:3,step:0.05,neutral:1,unit:""},
      {id:"sharpness",label:"Sharpness",min:0,max:100,step:1,neutral:0,unit:"%"},
      {id:"softening",label:"Spatial noise smoothing",min:0,max:100,step:1,neutral:0,unit:"%"},
      {id:"warmth",label:"Colour warmth",min:-100,max:100,step:1,neutral:0,unit:"%"},
      {id:"blackPoint",label:"Black point",min:0,max:30,step:1,neutral:0,unit:"%"},
      {id:"whitePoint",label:"White point",min:70,max:100,step:1,neutral:100,unit:"%"},
      {id:"sepia",label:"Sepia",min:0,max:100,step:1,neutral:0,unit:"%"},
      {id:"invert",label:"Colour inversion",min:0,max:100,step:1,neutral:0,unit:"%"},
      {id:"posterize",label:"Posterise colour levels",min:0,max:256,step:1,neutral:0,unit:""},
      {id:"edgeMode",label:"Gradient / edge effect",min:0,max:3,step:1,neutral:0,unit:""},
      {id:"edgeStrength",label:"Edge intensity",min:0,max:100,step:1,neutral:50,unit:"%"},
      {id:"filmGrain",label:"Film grain",min:0,max:100,step:1,neutral:0,unit:"%"},
      {id:"brightnessThreshold",label:"Brightness threshold (0 = Off)",min:0,max:100,step:1,neutral:0,unit:"%"},
      {id:"waveDistortion",label:"Wave / water distortion (0 = Off)",min:0,max:100,step:1,neutral:0,unit:"%"}
    ];
    const saved=read(key,{})||{},values={},controls=new Map();
    const presetKey="dk-kinehall.picture-presets.v1",perMediaKey="dk-kinehall.picture-per-media.v1";
    const builtins={
      original:[100,100,100,0,1,0],
      dark:[115,100,100,0,1.35,0],
      veryDark:[130,95,100,0,1.55,0],
      bright:[85,105,100,0,.85,0],
      classic:[105,110,85,0,1.1,0],
      animation:[105,110,125,0,1.05,10],
      soft:[100,90,95,0,1,0],
      monochrome:[100,110,0,0,1,0],
      warmCinema:[100,105,100,0,1,0,0,24,2,98,0,0],
      noisyArchive:[100,100,95,0,1,5,30,0,0,100,0,0],
      sepiaArchive:[100,105,85,0,1,0,0,0,0,100,85,0]
    };
    const names={original:"Original",dark:"Dark cinema",veryDark:"Very dark scenes",bright:"Overexposed picture",classic:"Classic films",animation:"Vivid animation",soft:"Soft picture",monochrome:"Black and white",warmCinema:"Warm cinema",noisyArchive:"Noisy archive",sepiaArchive:"Sepia archive"};
    let custom=read(presetKey,null);const perMedia=read(perMediaKey,{})||{};
    const validValues=source=>Object.fromEntries(specs.map((spec,i)=>{
      const value=Array.isArray(source)?source[i]:source?.[spec.id];
      const bounded=value!=null&&Number.isFinite(Number(value))?
        Math.min(spec.max,Math.max(spec.min,Number(value))):spec.neutral;
      return [spec.id,spec.id==="edgeMode"&&gradientEngine?
        gradientEngine.normalizeMode(bounded):bounded];
    }));
    let defaultValues=validValues(saved),pictureScope="default";
    const mediaProfileKey=scope=>{
      const item=current();if(!item||item.kind!=="file"||item.file?.dvdToken)return null;
      if(scope==="series"){
        const parsed=window.DKMediaMetadata?.parseFilename(item.metadataFilename||item.name);
        return parsed?.type==="episode"?"series:"+String(parsed.series).toLowerCase():null;
      }
      return "video:"+(item.libraryId||item.key);
    };
    const persistPicture=()=>{
      const id=sharedSettingsEditing||pictureScope==="default"?null:mediaProfileKey(pictureScope);
      if(id){perMedia[id]={...values};const ids=Object.keys(perMedia);if(ids.length>500)ids.slice(0,ids.length-500).forEach(k=>delete perMedia[k]);write(perMediaKey,perMedia);}
      else {defaultValues={...values};write(key,defaultValues);}
    };
    for(const spec of specs){
      const n=Number(saved[spec.id]);
      values[spec.id]=saved[spec.id]!=null&&Number.isFinite(n)?
        Math.min(spec.max,Math.max(spec.min,n)):spec.neutral;
    }
    const ns="http://www.w3.org/2000/svg";
    const svgNode=(tag,attrs={})=>{
      const node=document.createElementNS(ns,tag);
      for(const [name,value] of Object.entries(attrs))node.setAttribute(name,String(value));
      return node;
    };
    const svg=svgNode("svg",{width:0,height:0,"aria-hidden":"true",focusable:"false",class:"dk-picture-filter-defs"});
    const defs=svgNode("defs");
    const gammaFilter=svgNode("filter",{id:"dk-picture-gamma",x:0,y:0,width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
    const transfer=svgNode("feComponentTransfer");
    const gammaChannels=["R","G","B"].map(channel=>svgNode("feFunc"+channel,{type:"gamma",amplitude:1,exponent:1,offset:0}));
    transfer.append(...gammaChannels);gammaFilter.append(transfer);
    const sharpFilter=svgNode("filter",{id:"dk-picture-sharpness",x:0,y:0,width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
    const convolution=svgNode("feConvolveMatrix",{order:3,kernelMatrix:"0 0 0 0 1 0 0 0 0",divisor:1,bias:0,edgeMode:"duplicate",preserveAlpha:"true"});
    sharpFilter.append(convolution);
    const smoothFilter=svgNode("filter",{id:"dk-picture-noise",x:0,y:0,width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
    const smoothKernel=svgNode("feConvolveMatrix",{order:3,kernelMatrix:"0 0 0 0 1 0 0 0 0",divisor:1,edgeMode:"duplicate",preserveAlpha:"true"});
    smoothFilter.append(smoothKernel);
    const levelsFilter=svgNode("filter",{id:"dk-picture-levels",x:0,y:0,width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
    const levelsTransfer=svgNode("feComponentTransfer");
    const levelChannels=["R","G","B"].map(channel=>svgNode("feFunc"+channel,{type:"linear",slope:1,intercept:0}));
    levelsTransfer.append(...levelChannels);levelsFilter.append(levelsTransfer);
    const warmthFilter=svgNode("filter",{id:"dk-picture-warmth",x:0,y:0,width:"100%",height:"100%","color-interpolation-filters":"sRGB"});
    const warmthMatrix=svgNode("feColorMatrix",{type:"matrix",values:"1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"});
    warmthFilter.append(warmthMatrix);
    const posterizeFilter=svgNode("filter",{
      id:"dk-picture-posterize",x:0,y:0,width:"100%",height:"100%",
      "color-interpolation-filters":"sRGB"
    });
    const posterizeTransfer=svgNode("feComponentTransfer");
    const posterizeChannels=["R","G","B"].map(channel=>
      svgNode("feFunc"+channel,{type:"discrete",tableValues:"0 1"}));
    posterizeTransfer.append(...posterizeChannels);
    posterizeFilter.append(posterizeTransfer);
    // Bounded SVG luminance morphology. Only the display receives this
    // filter. Original video, subtitles, source files and decoders stay put.
    const edgeFilter=svgNode("filter",{
      id:"dk-picture-gradient-edges",x:0,y:0,width:"100%",height:"100%",
      "color-interpolation-filters":"sRGB"
    });
    const edgeLuma=svgNode("feColorMatrix",{
      in:"SourceGraphic",type:"matrix",
      values:"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .2126 .7152 .0722 0 0",
      result:"dk-edge-luminance"
    });
    const edgeDilate=svgNode("feMorphology",{
      in:"dk-edge-luminance",operator:"dilate",radius:1,result:"dk-edge-dilate"
    });
    const edgeErode=svgNode("feMorphology",{
      in:"dk-edge-luminance",operator:"erode",radius:1,result:"dk-edge-erode"
    });
    const edgeDelta=svgNode("feComposite",{
      in:"dk-edge-dilate",in2:"dk-edge-erode",
      operator:"arithmetic",k1:0,k2:1,k3:-1,k4:0,result:"dk-edge-difference"
    });
    const edgeMask=svgNode("feComponentTransfer",{
      in:"dk-edge-difference",result:"dk-edge-mask"
    });
    const edgeAlpha=svgNode("feFuncA",{type:"linear",slope:1,intercept:0});
    edgeMask.append(edgeAlpha);
    const edgeBlack=svgNode("feFlood",{ "flood-color":"#000000",result:"dk-edge-black"});
    const edgeInk=svgNode("feComposite",{
      in:"dk-edge-black",in2:"dk-edge-mask",operator:"in",result:"dk-edge-ink"
    });
    const edgeWhite=svgNode("feFlood",{
      "flood-color":"#ffffff",result:"dk-edge-white"
    });
    const edgeCartoon=svgNode("feComponentTransfer",{
      in:"SourceGraphic",result:"dk-edge-cartoon"
    });
    edgeCartoon.append(...["R","G","B"].map(channel=>
      svgNode("feFunc"+channel,{
        type:"discrete",tableValues:"0 0.33333333 0.66666667 1"
      })
    ));
    const edgeComposite=svgNode("feMerge");
    const edgeBase=svgNode("feMergeNode",{in:"SourceGraphic"});
    const edgeOverlay=svgNode("feMergeNode",{in:"dk-edge-ink"});
    edgeComposite.append(edgeBase,edgeOverlay);
    edgeFilter.append(edgeLuma,edgeDilate,edgeErode,edgeDelta,edgeMask,
      edgeBlack,edgeInk,edgeWhite,edgeCartoon,edgeComposite);
    // VLC's grain-effect counterpart for the existing display filter chain.
    // No frame readback, decoder changes or file writes; neutral = bypass.
    const grainFilter=svgNode("filter",{
      id:"dk-picture-film-grain",x:0,y:0,width:"100%",height:"100%",
      "color-interpolation-filters":"sRGB"
    });
    const grainNoise=svgNode("feTurbulence",{
      type:"fractalNoise",baseFrequency:.68,numOctaves:2,seed:7,
      stitchTiles:"stitch",result:"dk-grain-source"
    });
    const grainMono=svgNode("feColorMatrix",{
      in:"dk-grain-source",type:"saturate",values:0,result:"dk-grain-grey"
    });
    const grainOpacity=svgNode("feComponentTransfer",{
      in:"dk-grain-grey",result:"dk-grain-opacity"
    });
    const grainAlpha=svgNode("feFuncA",{type:"linear",slope:0,intercept:0});
    grainOpacity.append(grainAlpha);
    const grainBlend=svgNode("feBlend",{
      in:"SourceGraphic",in2:"dk-grain-opacity",mode:"soft-light"
    });
    grainFilter.append(grainNoise,grainMono,grainOpacity,grainBlend);
    // Optional VLC-style brightness threshold. RGB outputs are binary white/black
    // after Rec.709 luminance conversion; source alpha and decoder are retained.
    const thresholdFilter=svgNode("filter",{
      id:"dk-picture-brightness-threshold",x:0,y:0,width:"100%",height:"100%",
      "color-interpolation-filters":"sRGB"
    });
    const thresholdLuma=svgNode("feColorMatrix",{
      in:"SourceGraphic",type:"matrix",
      values:"0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"
    });
    const thresholdTransfer=svgNode("feComponentTransfer");
    const thresholdChannels=["R","G","B"].map(channel=>
      svgNode("feFunc"+channel,{type:"discrete",tableValues:"0 1"}));
    thresholdTransfer.append(...thresholdChannels);
    thresholdFilter.append(thresholdLuma,thresholdTransfer);
    // Optional animated displacement of the video surface, similar to VLC's
    // wave/water distortion. Source frames, subtitles and decoder are untouched.
    const waveFilter=svgNode("filter",{
      id:"dk-picture-wave",x:0,y:0,width:"100%",height:"100%",
      "color-interpolation-filters":"sRGB"
    });
    const waveTurbulence=svgNode("feTurbulence",{
      type:"turbulence",baseFrequency:"0.005 0.042",numOctaves:1,
      seed:3,stitchTiles:"stitch",result:"dk-wave-noise"
    });
    const waveMotion=svgNode("animate",{
      attributeName:"seed",values:"3;5;7;3",dur:"5s",repeatCount:"indefinite"
    });
    waveTurbulence.append(waveMotion);
    const waveDisplacement=svgNode("feDisplacementMap",{
      in:"SourceGraphic",in2:"dk-wave-noise",scale:0,
      xChannelSelector:"R",yChannelSelector:"G"
    });
    waveFilter.append(waveTurbulence,waveDisplacement);
    defs.append(gammaFilter,sharpFilter,smoothFilter,levelsFilter,warmthFilter,
      posterizeFilter,edgeFilter,grainFilter,thresholdFilter,waveFilter);svg.append(defs);
    document.body.append(svg);
    const section=document.createElement("section");
    section.id="pictureEnhancements";section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="Picture enhancements";section.append(title);
    // A multi-video-track file stays in the same player and queue; switching
    // selects another source stream in the existing native FFmpeg renderer.
    const videoTrackRow=document.createElement("div");
    videoTrackRow.className="dk-picture-adjustment";
    const videoTrackLabel=document.createElement("label");
    videoTrackLabel.htmlFor="dkVideoTrack";videoTrackLabel.textContent="Video track";
    const videoTrackSelect=document.createElement("select");
    videoTrackSelect.id="dkVideoTrack";
    const videoTrackNote=document.createElement("p");videoTrackNote.className="helper";
    videoTrackNote.textContent="Select another video stream from a local file, if available. Playback stays in this window.";
    const refreshVideoTracks=async()=>{
      const item=current(),epoch=item?.playbackEpoch;
      videoTrackRow.hidden=!item?.file||!!item.file.dvdToken||item.kind!=="file"||state.stopped;
      if(videoTrackRow.hidden||!localCodecBridge?.probe)return;
      try{
        const info=await localCodecBridge.probe(item.file);
        if(current()!==item||item.playbackEpoch!==epoch||state.stopped)return;
        const tracks=info.videoTracks||[];
        videoTrackSelect.replaceChildren(...tracks.map((track,index)=>{
          const option=document.createElement("option");
          option.value=String(index);
          option.textContent=(index+1)+": "+(track.title||track.codec.toUpperCase()||"Video")+
            (track.width&&track.height?" ("+track.width+" × "+track.height+")":"");
          return option;
        }));
        videoTrackRow.hidden=tracks.length<2;
        videoTrackSelect.value=String(item.codecVideoIndex||0);
        if(videoTrackSelect.selectedIndex<0)videoTrackSelect.value="0";
      }catch(_){videoTrackRow.hidden=true;}
    };
    videoTrackSelect.addEventListener("change",async()=>{
      const item=current(),selected=Number(videoTrackSelect.value);
      if(!item||!item.file||item.file.dvdToken||state.stopped||!codecPlayback||
         !Number.isInteger(selected)||selected<0||selected>=16)return;
      const prior=item.codecVideoIndex||0;
      if(selected===prior)return;
      videoTrackSelect.disabled=true;
      const at=playbackSeconds(),playing=!media.paused;
      item.codecVideoIndex=selected;
      let changed=false;
      try{changed=await codecPlayback.start(item,at,playing,item.nativeOutputFormat||"auto",item.codecAudioIndex||0);}
      catch(_){}
      if(current()===item&&!changed){
        item.codecVideoIndex=prior;
        status("That video track could not be opened. Restoring original picture.");
        try{await codecPlayback.start(item,at,playing,item.nativeOutputFormat||"auto",item.codecAudioIndex||0);}catch(_){}
      }
      if(current()===item){videoTrackSelect.value=String(item.codecVideoIndex||0);videoTrackSelect.disabled=false;}
    });
    videoTrackRow.append(videoTrackLabel,videoTrackSelect);
    section.append(videoTrackRow,videoTrackNote);
    media.addEventListener("loadedmetadata",()=>void refreshVideoTracks());
    const presetLabel=document.createElement("label");presetLabel.htmlFor="picturePreset";presetLabel.textContent="Picture preset";
    const preset=document.createElement("select");preset.id="picturePreset";
    const refreshPreset=()=>{
      const choices=[...Object.entries(names),...(Array.isArray(custom)?[["saved","My custom preset"]]:[]),["custom","Custom"]];
      const signature=JSON.stringify(choices);
      if(preset.dataset.signature!==signature){
        preset.replaceChildren(...choices.map(([id,name])=>{const o=document.createElement("option");o.value=id;o.textContent=window.DKLocale?.t(name)||name;return o;}));
        preset.dataset.signature=signature;
      }
      const match=Object.entries(builtins).find(([,entry])=>specs.every((spec,i)=>Math.abs(values[spec.id]-(entry[i]??spec.neutral))<0.001));
      const savedMatch=Array.isArray(custom)&&specs.every((spec,i)=>Math.abs(values[spec.id]-(custom[i]??spec.neutral))<0.001);
      preset.value=match?.[0]||(savedMatch?"saved":"custom");
    };
    const saveCustom=document.createElement("button");saveCustom.type="button";saveCustom.className="btn small";saveCustom.textContent="Save custom picture preset";
    saveCustom.id="saveCustomPicture";
    const profileActions=document.createElement("div");profileActions.className="dk-picture-profile-actions";profileActions.dataset.mediaOnly="true";
    const scopeLabel=document.createElement("label");scopeLabel.htmlFor="pictureScope";scopeLabel.textContent="Apply picture settings to";
    const scopeSelect=document.createElement("select");scopeSelect.id="pictureScope";
    for(const [value,label] of [["default","All videos (default)"],["video","This video only"],["series","This TV series"]]){
      const option=document.createElement("option");option.value=value;option.textContent=window.DKLocale?.t(label)||label;scopeSelect.append(option);
    }
    scopeSelect.addEventListener("change",()=>{
      pictureScope=scopeSelect.value;
      const id=pictureScope==="default"?null:mediaProfileKey(pictureScope);
      const source=id&&(perMedia[id]||(pictureScope==="video"&&perMedia[mediaProfileKey("series")]));
      Object.assign(values,source?validValues(source):defaultValues);applyPicture();
    });
    profileActions.append(scopeLabel,scopeSelect);
    const clearProfile=document.createElement("button");clearProfile.type="button";clearProfile.className="btn small";clearProfile.textContent="Remove selected picture override";
    clearProfile.addEventListener("click",()=>{
      const id=pictureScope==="default"?null:mediaProfileKey(pictureScope);if(!id)return;
      delete perMedia[id];write(perMediaKey,perMedia);applyMediaProfile();
    });
    profileActions.append(clearProfile);
    section.append(profileActions,presetLabel,preset,saveCustom);
    const applyPicture=()=>{
      const filters=[];
      // Blend a normalized 3x3 Gaussian-weighted kernel with the identity.
      // This reduces fine spatial noise but is not temporal denoising.
      if(values.softening!==0){
        const amount=values.softening/100;
        const k=[1,2,1,2,4,2,1,2,1].map((n,i)=>n*amount/16+(i===4?1-amount:0));
        smoothKernel.setAttribute("kernelMatrix",k.join(" "));
        filters.push("url(#dk-picture-noise)");
      }
      if(values.blackPoint!==0||values.whitePoint!==100){
        const low=values.blackPoint/100,high=values.whitePoint/100;
        const slope=1/(high-low);
        for(const channel of levelChannels){
          channel.setAttribute("slope",String(slope));
          channel.setAttribute("intercept",String(-low*slope));
        }
        filters.push("url(#dk-picture-levels)");
      }
      if(values.brightness!==100)filters.push("brightness("+values.brightness+"%)");
      if(values.contrast!==100)filters.push("contrast("+values.contrast+"%)");
      if(values.saturation!==100)filters.push("saturate("+values.saturation+"%)");
      if(values.hue!==0)filters.push("hue-rotate("+values.hue+"deg)");
      if(values.gamma!==1){
        for(const channel of gammaChannels)channel.setAttribute("exponent",String(1/values.gamma));
        filters.push("url(#dk-picture-gamma)");
      }
      if(values.warmth!==0){
        const w=values.warmth/100;
        const red=1+.18*w,blue=1-.18*w,green=1-.04*Math.abs(w);
        warmthMatrix.setAttribute("values",[red,0,0,0,0,0,green,0,0,0,0,0,blue,0,0,0,0,0,1,0].join(" "));
        filters.push("url(#dk-picture-warmth)");
      }
      if(values.sepia!==0)filters.push("sepia("+values.sepia+"%)");
      if(values.invert!==0)filters.push("invert("+values.invert+"%)");
      // VLC-style Posterize is an optional display filter, not video re-encoding.
      if(posterizeEngine?.apply(posterizeChannels,values.posterize)){
        filters.push("url(#dk-picture-posterize)");
      }
      if(gradientEngine?.apply({
        mergeBase:edgeBase,dilate:edgeDilate,erode:edgeErode,alpha:edgeAlpha
      },values.edgeMode,values.edgeStrength)){
        filters.push("url(#dk-picture-gradient-edges)");
      }
      if(values.sharpness!==0){
        const amount=values.sharpness/200;
        convolution.setAttribute("kernelMatrix",[0,-amount,0,-amount,1+4*amount,-amount,0,-amount,0].join(" "));
        filters.push("url(#dk-picture-sharpness)");
      }
      if(grainEngine?.apply(grainAlpha,values.filmGrain)){
        filters.push("url(#dk-picture-film-grain)");
      }
      // Fixed monochrome luminance cutoff (not VLC's native adaptive filter).
      // 0 is a complete bypass; nonzero values choose the black/white cutoff.
      if(values.brightnessThreshold>0){
        const cutoff=Math.round(values.brightnessThreshold*255/100);
        const table=Array.from({length:256},(_,index)=>index<cutoff?"0":"1").join(" ");
        for(const channel of thresholdChannels)channel.setAttribute("tableValues",table);
        filters.push("url(#dk-picture-brightness-threshold)");
      }
      if(window.DKVideoWave?.apply(waveTurbulence,waveDisplacement,values.waveDistortion)){
        filters.push("url(#dk-picture-wave)");
      }
      // A neutral picture uses no filter at all. Do not alter overlays,
      // controls or artwork, and do not force CPU copies of each video frame.
      media.style.filter=filters.length?filters.join(" "):"";
      refreshPreset();scopeSelect.value=pictureScope;
      scopeSelect.options[1].disabled=!mediaProfileKey("video");scopeSelect.options[2].disabled=!mediaProfileKey("series");
      clearProfile.disabled=pictureScope==="default"||!perMedia[mediaProfileKey(pictureScope)];
      for(const spec of specs){
        const entry=controls.get(spec.id);
        if(!entry)continue;
        entry.input.value=String(values[spec.id]);
        entry.output.textContent=spec.id==="posterize"?
          (posterizeEngine?.normalizeLevels(values.posterize)?"".concat(posterizeEngine.normalizeLevels(values.posterize)," levels"):"Off"):
          spec.id==="edgeMode"?"":((spec.id==="gamma"?values[spec.id].toFixed(2):
          String(Math.round(values[spec.id])))+spec.unit);
        if(spec.id==="edgeStrength")entry.input.disabled=!gradientEngine||!values.edgeMode;
      }
    };
    for(const spec of specs){
      const row=document.createElement("div");row.className="dk-picture-adjustment";
      const label=document.createElement("label");
      const input=document.createElement(spec.id==="edgeMode"?"select":"input");
      const output=document.createElement("output");
      input.id="picture-"+spec.id;
      if(spec.id==="edgeMode"){
        for(const mode of gradientEngine?.modes||[{value:0,label:"Off"}]){
          const option=document.createElement("option");
          option.value=String(mode.value);option.textContent=mode.label;input.append(option);
        }
      }else{
        input.type="range";input.min=String(spec.min);
        input.max=String(spec.max);input.step=String(spec.step);
      }
      label.htmlFor=input.id;label.textContent=spec.label;
      output.htmlFor=input.id;controls.set(spec.id,{input,output});
      input.addEventListener("input",()=>{
        values[spec.id]=Math.min(spec.max,Math.max(spec.min,Number(input.value)));
        if(spec.id==="posterize"&&posterizeEngine)
          values[spec.id]=posterizeEngine.normalizeLevels(values[spec.id]);
        if(spec.id==="edgeMode"&&gradientEngine)
          values[spec.id]=gradientEngine.normalizeMode(values[spec.id]);
        applyPicture();
      });
      input.addEventListener("change",()=>{
        if(spec.id==="edgeMode"&&gradientEngine)
          values[spec.id]=gradientEngine.normalizeMode(input.value);
        persistPicture();applyPicture();
      });
      if(spec.id==="posterize"&&!posterizeEngine){
        input.disabled=true;input.title="Posterize filter unavailable in this build.";
      }
      if((spec.id==="edgeMode"||spec.id==="edgeStrength")&&!gradientEngine){
        input.disabled=true;input.title="Gradient edge filter unavailable in this build.";
      }
      if(spec.id==="filmGrain"&&!grainEngine){
        input.disabled=true;input.title="Film grain effect unavailable in this build.";
      }
      row.append(label,output,input);section.append(row);
    }
    // VLC-style local logo overlay lives inside the original Picture controls.
    // The chosen image is held only as a session object URL; no source-file
    // rewriting, decoder swapping, server access or second settings dialog.
    if(logoEngine){
      const logoKey="dk-kinehall.picture-logo.v1";
      const logoSaved=read(logoKey,{})||{};
      const logoPosition=logoEngine.placements.some(p=>p[0]===logoSaved.position)?logoSaved.position:"top-right";
      const logoSettings={position:logoPosition,
        size:Number.isFinite(logoSaved.size)?Math.min(40,Math.max(5,logoSaved.size)):20,
        opacity:Number.isFinite(logoSaved.opacity)?Math.min(100,Math.max(0,logoSaved.opacity)):85};
      let logoURL=null,logoSize=null,logoGeneration=0;
      const logoOverlay=document.createElement("img");
      logoOverlay.id="dkVideoLogoOverlay";logoOverlay.alt="";
      logoOverlay.setAttribute("aria-hidden","true");logoOverlay.hidden=true;
      screen.append(logoOverlay);
      const row=document.createElement("div");row.className="dk-video-logo-settings";
      row.dataset.mediaOnly="true";
      const heading=document.createElement("strong");heading.textContent="Video overlays";
      const logoInput=document.createElement("input");logoInput.type="file";
      logoInput.id="pictureLogoFile";logoInput.accept="image/png,image/jpeg,image/webp";
      logoInput.hidden=true;
      const load=document.createElement("button");load.type="button";
      load.id="pictureLogoLoad";load.className="btn small";load.textContent="Load image…";
      const clear=document.createElement("button");clear.type="button";
      clear.id="pictureLogoClear";clear.className="btn small";clear.textContent="Remove logo";
      clear.disabled=true;
      const fileActions=document.createElement("div");fileActions.className="inline-buttons";
      fileActions.append(load,clear,logoInput);
      const makeRange=(id,labelText,min,max,initial,unit)=>{
        const wrap=document.createElement("div");wrap.className="dk-picture-adjustment";
        const label=document.createElement("label");label.htmlFor=id;label.textContent=labelText;
        const input=document.createElement("input");input.type="range";
        input.id=id;input.min=String(min);input.max=String(max);input.step="1";input.value=String(initial);
        const output=document.createElement("output");output.htmlFor=id;output.textContent=initial+unit;
        wrap.append(label,output,input);return {wrap,input,output,unit};
      };
      const opacity=makeRange("pictureLogoOpacity","Logo opacity",0,100,logoSettings.opacity,"%");
      const size=makeRange("pictureLogoSize","Logo width",5,40,logoSettings.size,"%");
      const posLabel=document.createElement("label");posLabel.htmlFor="pictureLogoPosition";
      posLabel.textContent="Logo position";
      const pos=document.createElement("select");pos.id="pictureLogoPosition";
      for(const [value,text] of logoEngine.placements){
        const option=document.createElement("option");option.value=value;option.textContent=text;pos.append(option);
      }
      pos.value=logoSettings.position;
      const help=document.createElement("p");help.className="helper";
      help.textContent="PNG, JPEG or WebP up to 5 MiB. Shown on playback only; not burned into saved or recorded media. The image is not saved between sessions.";
      const renderLogo=()=>{
        if(!logoURL||!logoSize||!current()||state.stopped||
          screen.classList.contains("empty")||screen.classList.contains("audio")||
          !(media.videoWidth>0&&media.videoHeight>0)){
          logoOverlay.hidden=true;return;
        }
        const rect=logoEngine.place({
          width:screen.clientWidth,height:screen.clientHeight,
          sourceWidth:media.videoWidth,sourceHeight:media.videoHeight,
          imageWidth:logoSize.width,imageHeight:logoSize.height,
          size:logoSettings.size,position:logoSettings.position,
          fit:getComputedStyle(media).objectFit
        });
        if(!rect){logoOverlay.hidden=true;return;}
        logoOverlay.style.left=rect.left+"px";logoOverlay.style.top=rect.top+"px";
        logoOverlay.style.width=rect.width+"px";logoOverlay.style.height=rect.height+"px";
        logoOverlay.style.opacity=String(logoSettings.opacity/100);
        logoOverlay.hidden=false;
      };
      const saveLogoOptions=()=>write(logoKey,logoSettings);
      const removeLogo=()=>{
        ++logoGeneration;
        logoOverlay.hidden=true;logoOverlay.removeAttribute("src");
        if(logoURL)URL.revokeObjectURL(logoURL);
        logoURL=null;logoSize=null;logoInput.value="";clear.disabled=true;
      };
      load.addEventListener("click",()=>logoInput.click());
      clear.addEventListener("click",()=>{removeLogo();status("Video logo removed.",true);});
      logoInput.addEventListener("change",async()=>{
        const file=logoInput.files?.[0];if(!file)return;
        if(file.size>5*1024*1024||file.size<=0||
          !["image/png","image/jpeg","image/webp"].includes(file.type)){
          logoInput.value="";status("Select a PNG, JPEG or WebP image under 5 MiB.");return;
        }
        const url=URL.createObjectURL(file),generation=++logoGeneration;
        try{
          const probe=new Image();probe.src=url;await probe.decode();
          if(generation!==logoGeneration){URL.revokeObjectURL(url);return;}
          if(!probe.naturalWidth||!probe.naturalHeight||
            probe.naturalWidth>8192||probe.naturalHeight>8192)throw Error("Invalid image dimensions");
          removeLogo();logoURL=url;
          logoSize={width:probe.naturalWidth,height:probe.naturalHeight};
          logoOverlay.src=url;clear.disabled=false;renderLogo();
          status("Video logo loaded for this session.",true);
        }catch(_){if(logoURL===url)removeLogo();else URL.revokeObjectURL(url);
          status("Could not display this logo image.");}
        finally{logoInput.value="";}
      });
      opacity.input.addEventListener("input",()=>{
        logoSettings.opacity=Number(opacity.input.value);
        opacity.output.textContent=logoSettings.opacity+"%";renderLogo();
      });
      opacity.input.addEventListener("change",saveLogoOptions);
      size.input.addEventListener("input",()=>{
        logoSettings.size=Number(size.input.value);
        size.output.textContent=logoSettings.size+"%";renderLogo();
      });
      size.input.addEventListener("change",saveLogoOptions);
      pos.addEventListener("change",()=>{
        logoSettings.position=pos.value;saveLogoOptions();renderLogo();
      });
      for(const event of ["loadedmetadata","resize","emptied"]){
        media.addEventListener(event,renderLogo);
      }
      screen.addEventListener("fullscreenchange",renderLogo);
      window.addEventListener("resize",renderLogo);
      if(typeof ResizeObserver==="function")new ResizeObserver(renderLogo).observe(screen);
      window.addEventListener("pagehide",removeLogo,{once:true});
      // The existing global Reset Picture action also clears the local logo.
      section.addEventListener("dk-picture-reset",()=>{
        removeLogo();Object.assign(logoSettings,{position:"top-right",size:20,opacity:85});
        opacity.input.value="85";opacity.output.textContent="85%";
        size.input.value="20";size.output.textContent="20%";
        pos.value="top-right";saveLogoOptions();
      });
      // VideoLAN-style marquee text shares this one overlay section with logos.
      // Use textContent (never HTML) and source-frame-relative coordinates.
      const marqueeKey="dk-kinehall.picture-marquee.v1";
      const marqueeSaved=read(marqueeKey,{})||{};
      const marqueePrefs={
        text:typeof marqueeSaved.text==="string"?marqueeSaved.text.slice(0,120):"",
        position:logoEngine.placements.some(p=>p[0]===marqueeSaved.position)?marqueeSaved.position:"bottom-left",
        fontSize:Number.isFinite(marqueeSaved.fontSize)?Math.max(12,Math.min(54,marqueeSaved.fontSize)):24,
        opacity:Number.isFinite(marqueeSaved.opacity)?Math.max(0,Math.min(100,marqueeSaved.opacity)):100,
        color:typeof marqueeSaved.color==="string"&&/^#[0-9a-f]{6}$/i.test(marqueeSaved.color)?marqueeSaved.color:"#ffffff"
      };
      const marqueeOverlay=document.createElement("span");marqueeOverlay.id="dkVideoMarqueeOverlay";
      marqueeOverlay.setAttribute("aria-hidden","true");marqueeOverlay.hidden=true;
      screen.append(marqueeOverlay);
      const marqueeTitle=document.createElement("strong");marqueeTitle.textContent="Text overlay";
      const marqueeLabel=document.createElement("label");marqueeLabel.htmlFor="pictureMarqueeText";
      marqueeLabel.textContent="Text shown over the video";
      const marqueeText=document.createElement("input");marqueeText.id="pictureMarqueeText";
      marqueeText.type="text";marqueeText.maxLength=120;marqueeText.value=marqueePrefs.text;
      marqueeText.placeholder="Leave blank to disable";
      const marqueePosLabel=document.createElement("label");marqueePosLabel.htmlFor="pictureMarqueePosition";
      marqueePosLabel.textContent="Text position";
      const marqueePosition=document.createElement("select");marqueePosition.id="pictureMarqueePosition";
      for(const [value,label] of logoEngine.placements){
        const option=document.createElement("option");option.value=value;option.textContent=label;marqueePosition.append(option);
      }
      marqueePosition.value=marqueePrefs.position;
      const marqueeOpacity=makeRange("pictureMarqueeOpacity","Text opacity",0,100,marqueePrefs.opacity,"%");
      const marqueeFont=makeRange("pictureMarqueeFontSize","Text size",12,54,marqueePrefs.fontSize,"px");
      const marqueeColorLabel=document.createElement("label");marqueeColorLabel.htmlFor="pictureMarqueeColor";
      marqueeColorLabel.textContent="Text colour";
      const marqueeColor=document.createElement("input");marqueeColor.type="color";
      marqueeColor.id="pictureMarqueeColor";marqueeColor.value=marqueePrefs.color;
      const marqueeHelp=document.createElement("p");marqueeHelp.className="helper";
      marqueeHelp.textContent="Optional static text overlay, separate from subtitles. Display-only; not written to the original video, screenshots or recordings.";
      const saveMarquee=()=>write(marqueeKey,marqueePrefs);
      const renderMarquee=()=>{
        if(!marqueePrefs.text.trim()||!current()||state.stopped||
          screen.classList.contains("empty")||screen.classList.contains("audio")||
          !(media.videoWidth>0&&media.videoHeight>0)){
          marqueeOverlay.hidden=true;return;
        }
        marqueeOverlay.hidden=false;marqueeOverlay.style.visibility="hidden";
        marqueeOverlay.style.fontSize=marqueePrefs.fontSize+"px";
        marqueeOverlay.style.color=marqueePrefs.color;
        marqueeOverlay.style.opacity=String(marqueePrefs.opacity/100);
        marqueeOverlay.textContent=marqueePrefs.text;
        marqueeOverlay.style.width="auto";
        marqueeOverlay.style.maxWidth=Math.max(1,screen.clientWidth*.8)+"px";
        const measured=marqueeOverlay.getBoundingClientRect();
        const rect=logoEngine.placeBox({
          width:screen.clientWidth,height:screen.clientHeight,
          sourceWidth:media.videoWidth,sourceHeight:media.videoHeight,
          boxWidth:measured.width,boxHeight:measured.height,
          position:marqueePrefs.position,fit:getComputedStyle(media).objectFit
        });
        if(!rect){marqueeOverlay.hidden=true;return;}
        marqueeOverlay.style.left=rect.left+"px";marqueeOverlay.style.top=rect.top+"px";
        marqueeOverlay.style.width=rect.width+"px";marqueeOverlay.style.visibility="visible";
      };
      marqueeText.addEventListener("input",()=>{
        marqueePrefs.text=marqueeText.value.slice(0,120);renderMarquee();
      });
      marqueeText.addEventListener("change",saveMarquee);
      marqueePosition.addEventListener("change",()=>{
        marqueePrefs.position=marqueePosition.value;saveMarquee();renderMarquee();
      });
      marqueeOpacity.input.addEventListener("input",()=>{
        marqueePrefs.opacity=Number(marqueeOpacity.input.value);
        marqueeOpacity.output.textContent=marqueePrefs.opacity+"%";renderMarquee();
      });
      marqueeOpacity.input.addEventListener("change",saveMarquee);
      marqueeFont.input.addEventListener("input",()=>{
        marqueePrefs.fontSize=Number(marqueeFont.input.value);
        marqueeFont.output.textContent=marqueePrefs.fontSize+"px";renderMarquee();
      });
      marqueeFont.input.addEventListener("change",saveMarquee);
      marqueeColor.addEventListener("input",()=>{
        marqueePrefs.color=marqueeColor.value;saveMarquee();renderMarquee();
      });
      for(const event of ["loadedmetadata","resize","emptied"]){
        media.addEventListener(event,renderMarquee);
      }
      screen.addEventListener("fullscreenchange",renderMarquee);
      window.addEventListener("resize",renderMarquee);
      if(typeof ResizeObserver==="function")new ResizeObserver(renderMarquee).observe(screen);
      section.addEventListener("dk-picture-reset",()=>{
        Object.assign(marqueePrefs,{text:"",position:"bottom-left",fontSize:24,opacity:100,color:"#ffffff"});
        marqueeText.value="";marqueePosition.value="bottom-left";
        marqueeOpacity.input.value="100";marqueeOpacity.output.textContent="100%";
        marqueeFont.input.value="24";marqueeFont.output.textContent="24px";
        marqueeColor.value="#ffffff";marqueeOverlay.hidden=true;saveMarquee();
      });
      const logoSubheading=document.createElement("strong");logoSubheading.textContent="Logo image";
      row.append(heading,logoSubheading,fileActions,posLabel,pos,opacity.wrap,size.wrap,help,
        marqueeTitle,marqueeLabel,marqueeText,marqueePosLabel,marqueePosition,
        marqueeOpacity.wrap,marqueeFont.wrap,marqueeColorLabel,marqueeColor,marqueeHelp);
      section.append(row);
    }
    const reset=document.createElement("button");
    reset.type="button";reset.className="btn small dk-picture-reset";reset.textContent="Reset picture";
    reset.addEventListener("click",()=>{
      for(const spec of specs)values[spec.id]=spec.neutral;
      section.dispatchEvent(new Event("dk-picture-reset"));
      persistPicture();applyPicture();
    });
    const note=document.createElement("p");note.className="helper";
    note.textContent="Picture adjustments affect playback only, not the original video or exported file. Brightness threshold turns the displayed picture into black and white at a chosen cutoff (0 is Off). Film grain adds a subtle display-only texture and may use extra GPU resources. Spatial noise smoothing reduces fine noise but can soften detail. Black and white points can clip shadow and highlight detail. Colour warmth is a display tint, not calibrated white balance.";
    preset.addEventListener("change",()=>{
      const next=preset.value==="saved"?custom:builtins[preset.value];if(!next)return;
      Object.assign(values,validValues(next));applyPicture();persistPicture();
    });
    saveCustom.addEventListener("click",()=>{
      const entry=specs.map(spec=>values[spec.id]);
      if(Array.isArray(custom))custom.splice(0,custom.length,...entry);
      else custom=entry;
      write(presetKey,entry);refreshPreset();preset.value="saved";status("Picture preset saved.",true);
    });
    const applyMediaProfile=()=>{
      const video=perMedia[mediaProfileKey("video")],series=perMedia[mediaProfileKey("series")];
      const row=video||series;pictureScope=video?"video":series?"series":"default";Object.assign(values,row?validValues(row):defaultValues);applyPicture();
    };
    section.append(reset,note);
    byId("playerSettingsPanel").append(section);
    refreshPictureProfile=applyMediaProfile;
    void refreshVideoTracks();
    beginDefaultPicture=()=>{Object.assign(values,defaultValues);applyPicture();};
    endDefaultPicture=applyMediaProfile;
    byId("languageSelect").addEventListener("change",()=>{delete preset.dataset.signature;queueMicrotask(()=>{refreshPreset();["All videos (default)","This video only","This TV series"].forEach((label,i)=>scopeSelect.options[i].textContent=window.DKLocale?.t(label)||label);});});
    applyPicture();
    window.DKLocale?.apply();
  }
  // Standalone geometry controls act on the existing picture, not its
  // container. Controls and seek previews retain their original geometry.
  if(window.DKLibraryBridge?.internalPages&&settingsDetails){
    const key="dk-kinehall.picture-geometry.v1";
    const saved=read(key,{})||{},orientationEngine=window.DKPictureOrientation;
    const ratios={source:0,"4:3":4/3,"16:9":16/9,"1:1":1,"21:9":21/9,"2.35:1":2.35};
    const bound=(value,min,max,fallback)=>Number.isFinite(Number(value))&&value!=null?Math.max(min,Math.min(max,Number(value))):fallback;
    const prefs={fit:saved.fit==="fill"?"fill":"fit",
      aspect:Object.hasOwn(ratios,saved.aspect)?saved.aspect:"source",
      zoom:bound(saved.zoom,50,300,100),x:bound(saved.x,-100,100,0),y:bound(saved.y,-100,100,0),
      rotation:[0,90,180,270].includes(Number(saved.rotation))?Number(saved.rotation):0,
      flipH:saved.flipH===true,flipV:saved.flipV===true};
    const section=document.createElement("section");
    section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="Zoom and cropping";section.append(title);
    const select=(id,labelText,options)=>{
      const label=document.createElement("label");label.htmlFor=id;label.textContent=labelText;
      const node=document.createElement("select");node.id=id;
      for(const [value,name] of options){const option=document.createElement("option");option.value=value;option.textContent=name;node.append(option);}
      section.append(label,node);return node;
    };
    const fit=select("picture-fit","Picture fit",[["fit","Fit full picture"],["fill","Fill frame (crop edges)"]]);
    const aspect=select("picture-aspect","Aspect ratio",[["source","Original aspect ratio"],...Object.keys(ratios).filter(x=>x!=="source").map(x=>[x,x])]);
    const preset=select("picture-zoom-preset","Zoom preset",[["50","50%"],["100","100%"],["150","150%"],["200","200%"],["custom","Custom zoom"]]);
    const rotation=select("picture-rotation","Rotate picture",[["0","Original (0°)"],["90","90° clockwise"],["180","180°"],["270","270° clockwise"]]);
    const flips={};
    for(const [id,labelText] of [["flipH","Flip picture horizontally"],["flipV","Flip picture vertically"]]){
      const label=document.createElement("label"),input=document.createElement("input");
      label.className="dk-picture-orientation-toggle";
      input.type="checkbox";input.id="picture-"+id;label.append(input,document.createTextNode(labelText));
      flips[id]=input;section.append(label);
      input.addEventListener("change",()=>{prefs[id]=input.checked;applyGeometry();write(key,prefs);});
    }
    rotation.addEventListener("change",()=>{prefs.rotation=Number(rotation.value);applyGeometry();write(key,prefs);});
    const ranges={};
    for(const [id,labelText,min,max] of [["zoom","Custom zoom",50,300],["x","Horizontal pan",-100,100],["y","Vertical pan",-100,100]]){
      const row=document.createElement("div");row.className="dk-picture-adjustment";
      const label=document.createElement("label"),input=document.createElement("input"),output=document.createElement("output");
      input.id="picture-geometry-"+id;input.type="range";input.min=min;input.max=max;input.step=1;
      label.htmlFor=input.id;label.textContent=labelText;output.htmlFor=input.id;
      ranges[id]={input,output};row.append(label,output,input);section.append(row);
      input.addEventListener("input",()=>{prefs[id]=Number(input.value);applyGeometry();});
      input.addEventListener("change",()=>write(key,prefs));
    }
    const applyGeometry=()=>{
      fit.value=prefs.fit;aspect.value=prefs.aspect;
      rotation.value=String(prefs.rotation);
      for(const [id,input] of Object.entries(flips))input.checked=prefs[id];
      preset.value=[50,100,150,200].includes(prefs.zoom)?String(prefs.zoom):"custom";
      for(const [id,entry] of Object.entries(ranges)){
        entry.input.value=String(prefs[id]);entry.output.textContent=prefs[id]+"%";
      }
      screen.classList.toggle("fit-cover",prefs.fit==="fill");
      const active=Boolean(media.videoWidth&&media.videoHeight&&current()&&!current().audio&&!state.stopped);
      const custom=prefs.aspect!=="source"||prefs.zoom!==100||prefs.x!==0||prefs.y!==0||
        prefs.rotation!==0||prefs.flipH||prefs.flipV;
      if(!active||!custom||screen.clientWidth<=0||screen.clientHeight<=0){
        pictureGeometry=null;screen.classList.remove("dk-custom-picture");
        for(const prop of ["--dk-picture-left","--dk-picture-top","--dk-picture-width","--dk-picture-height","--dk-picture-clip","--dk-picture-transform"])media.style.removeProperty(prop);
        if(pgsCanvas)pgsCanvas.style.transform="none";
        ranges.x.input.disabled=ranges.y.input.disabled=true;
        syncPgsOverlay();return;
      }
      const ratio=ratios[prefs.aspect]||media.videoWidth/media.videoHeight;
      const geometry=orientationEngine?.layout({
        screenWidth:screen.clientWidth,screenHeight:screen.clientHeight,
        sourceWidth:media.videoWidth,sourceHeight:media.videoHeight,aspect:ratio,
        fit:prefs.fit,zoom:prefs.zoom,x:prefs.x,y:prefs.y,
        rotation:prefs.rotation,flipH:prefs.flipH,flipV:prefs.flipV
      });
      if(!geometry)return;
      const {left,top,width,height,clip,transform,overflowX:xOverflow,overflowY:yOverflow}=geometry;
      pictureGeometry={left,top,width,height,clip,transform};
      for(const [prop,value] of Object.entries({left:left+"px",top:top+"px",width:width+"px",height:height+"px",clip,transform}))
        media.style.setProperty("--dk-picture-"+prop,value);
      if(pgsCanvas){pgsCanvas.style.transform=transform;pgsCanvas.style.transformOrigin="center center";}
      screen.classList.add("dk-custom-picture");
      ranges.x.input.disabled=xOverflow<=0;ranges.y.input.disabled=yOverflow<=0;
      syncPgsOverlay();
    };
    setPictureFit=value=>{prefs.fit=value==="fill"?"fill":"fit";applyGeometry();write(key,prefs);};
    fit.addEventListener("change",()=>setPictureFit(fit.value));
    aspect.addEventListener("change",()=>{prefs.aspect=aspect.value;applyGeometry();write(key,prefs);});
    preset.addEventListener("change",()=>{
      if(preset.value==="custom"){ranges.zoom.input.focus();return;}
      prefs.zoom=Number(preset.value);applyGeometry();write(key,prefs);
    });
    const reset=document.createElement("button");reset.type="button";reset.className="btn small dk-picture-reset";reset.textContent="Reset zoom and cropping";
    reset.addEventListener("click",()=>{Object.assign(prefs,{fit:"fit",aspect:"source",zoom:100,x:0,y:0});applyGeometry();write(key,prefs);});
    const resetOrientation=document.createElement("button");resetOrientation.type="button";resetOrientation.className="btn small dk-picture-reset";
    resetOrientation.textContent="Reset rotation and flips";
    resetOrientation.addEventListener("click",()=>{Object.assign(prefs,{rotation:0,flipH:false,flipV:false});applyGeometry();write(key,prefs);});
    const note=document.createElement("p");note.className="helper";note.textContent="Rotation and flips affect the picture, not the player controls. External bitmap subtitle overlays follow the same orientation. Aspect ratio overrides may stretch the image.";
    section.append(reset,resetOrientation,note);
    byId("pictureEnhancements")?.after(section);
    if(!section.isConnected)byId("playerSettingsPanel").append(section);
    for(const event of ["loadedmetadata","loadeddata","emptied","resize"])media.addEventListener(event,applyGeometry);
    byId("stop").addEventListener("click",()=>queueMicrotask(applyGeometry));
    window.addEventListener("resize",applyGeometry);
    document.addEventListener("fullscreenchange",()=>requestAnimationFrame(applyGeometry));
    if(typeof ResizeObserver==="function")new ResizeObserver(applyGeometry).observe(screen);
    applyGeometry();window.DKLocale?.apply();
  }
  if(standaloneDeinterlace&&settingsDetails){
    const section=document.createElement("section");
    section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="Deinterlacing";
    const label=document.createElement("label");label.htmlFor="deinterlaceMode";label.textContent="Deinterlacing mode";
    const select=document.createElement("select");select.id="deinterlaceMode";
    for(const [value,text] of [["off","Off"],["auto","Automatic"],["on","On"],["auto-bob","Automatic double rate (BWDIF)"],["on-bob","Double rate (BWDIF)"],["on-yadif","Single rate (YADIF)"],["on-yadif-bob","Double rate (YADIF)"],["on-bob-tff","Double rate, top field first"],["on-bob-bff","Double rate, bottom field first"]]){
      const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
    }
    select.value=deinterlacePreference;
    select.addEventListener("change",()=>{
      deinterlacePreference=select.value;write(deinterlaceKey,deinterlacePreference);
      status("Deinterlacing preference applies the next time a video opens.",true);
    });
    const note=document.createElement("p");note.className="helper";
    note.textContent="Automatic uses interlaced stream metadata. Double rate outputs one frame per field (typically 50 or 60 frames per second). Manual modes force deinterlacing; field order overrides can correct reversed motion. Original format bypasses conversion. Changes apply when a video next opens.";
    section.append(title,label,select,note);
    byId("playerSettingsPanel").append(section);
    window.DKLocale?.apply();
  }
  if(standaloneDeinterlace&&settingsDetails){
    const section=document.createElement("section");section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="Frame-rate processing";
    const label=document.createElement("label");label.htmlFor="smoothingMode";label.textContent="Output frame-rate target";
    const select=document.createElement("select");select.id="smoothingMode";
    for(const [value,text] of [["off","Off"],["auto","Automatic"],["23.976","23.976 FPS · Film / NTSC"],["24","24 FPS · Cinema"],["25","25 FPS · PAL"],["29.97","29.97 FPS · NTSC"],["30","30 FPS"],["50","50 FPS"],["59.94","59.94 FPS · NTSC"],["60","60 FPS"],["120","120 FPS"]]){
      const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
    }
    select.value=smoothingPreference;
    select.addEventListener("change",()=>{
      smoothingPreference=select.value;write(smoothingKey,smoothingPreference);
      status("Frame-rate target applies the next time a video opens.",true);
    });
    const note=document.createElement("p");note.className="helper";
    note.textContent="Automatic interpolates eligible low-frame-rate sources to 60 FPS. Manual targets insert frames when a source is slower or drop frames when faster; 23.976, 29.97 and 59.94 use exact 1000/1001 timing. Programme duration and audio pitch are unchanged. Original playback bypasses processing. High rates can be demanding; changes apply on the next video."
    section.append(title,label,select,note);
    byId("playerSettingsPanel").append(section);window.DKLocale?.apply();
  }
  if(standaloneDeinterlace&&settingsDetails){
    const section=document.createElement("section");section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="HDR and colour management";
    const label=document.createElement("label");label.htmlFor="hdrToneMapping";label.textContent=window.DKLocale?.pair("Colour processing","Обработка цвета")||"Colour processing";
    const select=document.createElement("select");select.id="hdrToneMapping";
    for(const [value,text] of [["off","Off"],["auto","Automatic (Mobius)"],["hable","Hable"],["mobius","Mobius"],["reinhard","Reinhard"],["gamma","Gamma"],["linear","Linear"],["clip","Clip (hard highlight clipping)"],["hdr-full","HDR → BT.709 (full range)"],["sdr709-limited",window.DKLocale?.pair("SDR → BT.709 (limited range)","СДР → BT.709 (ограниченный диапазон)")||"SDR → BT.709 (limited range)"],["sdr709-full",window.DKLocale?.pair("SDR → BT.709 (full range)","СДР → BT.709 (полный диапазон)")||"SDR → BT.709 (full range)"]]){
      const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
    }
    select.value=hdrPreference;select.addEventListener("change",()=>{hdrPreference=select.value;write(hdrKey,hdrPreference);status("HDR preference applies the next time a video opens.",true);});
    const note=document.createElement("p");note.className="helper";note.textContent=window.DKLocale?.pair("HDR curves convert tagged PQ/HLG to SDR. SDR modes convert fully tagged sources to BT.709 with the selected output range. Unknown tags are not guessed; Off and Original bypass conversion.","Кривые HDR преобразуют PQ/HLG с известными параметрами в СДР. Режимы СДР преобразуют источники с полными цветовыми данными в BT.709 с выбранным диапазоном. Неизвестные параметры не подменяются; выключенный и исходный режимы обходят преобразование.")||"Tagged colour conversion; unknown tags are not guessed.";
    const applyColour=document.createElement("button");applyColour.type="button";applyColour.className="btn";applyColour.dataset.mediaOnly="1";applyColour.textContent=window.DKLocale?.pair("Apply colour processing now","Применить обработку цвета")||"Apply colour processing now";
    applyColour.addEventListener("click",()=>{if(current()&&!state.stopped&&current().kind==="file"&&playbackSettings.format!=="original"){settingsDetails.open=false;reapplyCurrentFormat?.();}});
    section.append(applyColour);
    const hlocal=(en,ru)=>window.DKLocale?.pair(en,ru)||en;
    const inspect=document.createElement("button"),report=document.createElement("div");inspect.type="button";inspect.className="btn small";inspect.textContent=hlocal("Check HDR source and display","Проверить HDR источника и дисплея");report.className="helper";report.style.whiteSpace="pre-wrap";report.setAttribute("role","status");
    inspect.addEventListener("click",async()=>{inspect.disabled=true;report.textContent=hlocal("Checking HDR capabilities…","Проверка возможностей HDR…");const item=current();try{const [display,source]=await Promise.all([window.DKCodecBridge.displayHDRDiagnostics(),item?.file?localCodecBridge.probe(item.file).catch(()=>null):null]);if(item!==current()){report.textContent=hlocal("Media changed. Check again.","Медиа изменилось. Повторите проверку.");return;}const rows=[];if(source){const m=source.hdrMetadata||{};rows.push(hlocal("Source transfer: ","Передаточная функция источника: ")+(source.hdr||source.colorTransfer||hlocal("Unknown","Неизвестно")),hlocal("Source pixel format: ","Формат пикселей источника: ")+(source.videoPixelFormat||hlocal("Unknown","Неизвестно")),hlocal("Colour primaries: ","Основные цвета: ")+(source.colorPrimaries||hlocal("Unknown","Неизвестно")));if(m.masteringMax!=null)rows.push(hlocal("Mastering peak: ","Пиковая яркость мастеринга: ")+m.masteringMax+" "+hlocal("nits","нит"));if(m.maxCLL!=null)rows.push("MaxCLL: "+m.maxCLL+" · MaxFALL: "+(m.maxFALL??"—"));if(m.dolbyVision)rows.push(hlocal("Dolby Vision profile: ","Профиль Долби Вижн: ")+(m.dolbyVision.profile??"—"));rows.push(hlocal("Active tone mapping: ","Активное тональное отображение: ")+(item.activeHdrToneMapping||hlocal("Off","Выкл.")),hlocal("Active SDR conversion: ","Активное преобразование СДР: ")+(item.activeColourMode||"off"),hlocal("SDR conversion unavailable: ","Преобразование СДР недоступно: ")+(item.colourUnavailable?hlocal("Yes","Да"):hlocal("No","Нет")));}rows.push("",hlocal("Linux session: ","Сеанс Linux: ")+display.sessionType,hlocal("Browser dynamic range: ","Динамический диапазон браузера: ")+(window.matchMedia("(dynamic-range: high)").matches?hlocal("High reported","Заявлен высокий"):hlocal("Standard or unknown","Стандартный или неизвестный")),hlocal("Tone mapping filters: ","Фильтры тонального отображения: ")+(display.toneMapping?hlocal("Available","Доступны"):hlocal("Unavailable","Недоступны")));for(const d of display.displays||[]){const c=d.capabilities;rows.push("",d.connector+": "+(c?.eotfs?.join(", ")||hlocal("HDR capabilities unknown","Возможности HDR неизвестны")));if(c?.peakNits!=null)rows.push(hlocal("Advertised peak: ","Заявленная пиковая яркость: ")+c.peakNits+" "+hlocal("nits","нит"));if(c?.averageNits!=null)rows.push("Advertised frame-average luminance: "+c.averageNits+" nits");if(c?.minimumNits!=null)rows.push("Advertised minimum luminance: "+c.minimumNits+" nits");if(c)rows.push("BT.2020: "+(c.bt2020?"advertised":"not advertised")+" · Static metadata type 1: "+(c.staticType1?"advertised":"not advertised"));}rows.push("",hlocal("Native HDR output is not verified. Display capability does not prove active HDR output.","Нативный вывод HDR не подтверждён. Возможности дисплея не подтверждают активный вывод HDR."));report.textContent=rows.join("\n");}catch(_){report.textContent=hlocal("HDR diagnostics unavailable.","Диагностика HDR недоступна.");}finally{inspect.disabled=false;}});
    section.append(title,label,select,note);if(window.DKCodecBridge?.displayHDRDiagnostics)section.append(inspect,report);byId("playerSettingsPanel").append(section);window.DKLocale?.apply();
  }
  if(standaloneDeinterlace&&settingsDetails){
    const section=document.createElement("section");section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="Advanced video restoration";
    const label=document.createElement("label");label.htmlFor="videoRestoration";label.textContent="Restoration filter";
    const select=document.createElement("select");select.id="videoRestoration";
    for(const [value,text] of [["off","Off"],["denoise-light","Light temporal noise reduction"],["denoise-strong","Strong temporal noise reduction"],["deband","Gradient debanding"],["archive","Archive restoration"]]){
      const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
    }
    select.value=restorationPreference;select.addEventListener("change",()=>{restorationPreference=select.value;write(restorationKey,restorationPreference);status("Video restoration applies the next time a video opens.",true);});
    const note=document.createElement("p");note.className="helper";note.textContent="Temporal noise reduction smooths noise across frames. Debanding reduces visible steps in gradients. Strong filters may remove fine detail and increase CPU use. Original playback bypasses these filters.";
    section.append(title,label,select,note);byId("playerSettingsPanel").append(section);window.DKLocale?.apply();
  }
  if(standaloneDeinterlace&&settingsDetails){
    const section=document.createElement("section");section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent="360° and stereoscopic video";
    const label=document.createElement("label");label.htmlFor="spatialVideoMode";label.textContent="Spatial video mode";
    const select=document.createElement("select");select.id="spatialVideoMode";
    for(const [value,text] of [["off","Off"],["360","360° equirectangular view"],["360-live",window.DKLocale?.pair("360° interactive view","Интерактивный обзор 360°")||"360° interactive view"],["sbs-left","Side by side: left eye"],["sbs-right","Side by side: right eye"],["sbs-anaglyph","Side by side: red/cyan 3D"],["tb-left","Top and bottom: left eye"],["tb-right","Top and bottom: right eye"],["tb-anaglyph","Top and bottom: red/cyan 3D"]]){
      const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
    }
    select.value=spatialPreference.mode;section.append(title,label,select);
    const rows=[],inputs=new Map();
    const spatialAnglesVisible=()=>["360","360-live"].includes(spatialPreference.mode);
    const syncSpatial=()=>{write(spatialKey,spatialPreference);for(const row of rows)row.hidden=!spatialAnglesVisible();refreshLiveSpatial();};
    const saveSpatial=()=>{syncSpatial();status(window.DKLocale?.pair("Spatial video settings saved. Apply to the current video or open another file.","Настройки пространственного видео сохранены. Примените их к текущему видео или откройте другой файл.")||"Spatial video settings saved.",true);};
    for(const [key,text,min,max] of [["yaw","Horizontal viewing angle",-180,180],["pitch","Vertical viewing angle",-85,85],["fov","Horizontal field of view",40,120]]){
      const row=document.createElement("label");row.textContent=text;
      const input=document.createElement("input");input.type="number";input.min=String(min);input.max=String(max);input.step="1";input.value=String(spatialPreference[key]);input.setAttribute("aria-label",text);
      input.addEventListener("change",()=>{spatialPreference[key]=spatialBound(input.valueAsNumber,min,max,spatialPreference[key]);input.value=String(spatialPreference[key]);saveSpatial();});
      inputs.set(key,input);row.append(input);row.hidden=!spatialAnglesVisible();rows.push(row);section.append(row);
    }
    select.addEventListener("change",()=>{spatialPreference.mode=select.value;saveSpatial();});
    const apply=document.createElement("button"),reset=document.createElement("button");apply.type=reset.type="button";apply.className=reset.className="btn";
    const spatialLabel=(en,ru)=>window.DKLocale?.pair(en,ru)||en;
    const labels=()=>{apply.textContent=spatialLabel("Apply to current video","Применить к текущему видео");reset.textContent=spatialLabel("Reset viewing angles","Сбросить углы обзора");};
    labels();byId("languageSelect").addEventListener("change",()=>queueMicrotask(labels));
    apply.addEventListener("click",()=>{const item=current();if(!item||item.kind!=="file"||item.audio||item.file?.dvdToken||state.stopped||playbackSettings.format==="original"){status(spatialLabel("Open a local video in Automatic, MP4 or WebM mode first.","Сначала откройте локальное видео в автоматическом режиме, MP4 или WebM."),true);return;}syncSpatial();settingsDetails.open=false;if(item.liveSpatialRequested&&spatialPreference.mode==="360-live"){refreshLiveSpatial();return;}reapplyCurrentFormat?.();});
    reset.addEventListener("click",()=>{Object.assign(spatialPreference,{yaw:0,pitch:0,fov:90});for(const [key,input] of inputs)input.value=String(spatialPreference[key]);saveSpatial();});
    section.append(apply,reset);
    const note=document.createElement("p");note.className="helper";const updateNote=()=>{note.textContent=spatialLabel("Choose the source layout and viewing angles, then Apply to current video. Applying restarts the decoder at the remembered playback position; Interactive mode supports dragging and Ctrl+wheel zoom without restarting playback. Original mode bypasses projection.","Выберите формат источника и углы обзора, затем примените к текущему видео. Декодер перезапускается с сохранённой позиции; в интерактивном режиме перетаскивайте изображение и меняйте масштаб сочетанием Ctrl и колёсика без перезапуска. Исходный режим обходит проекцию.");};updateNote();byId("languageSelect").addEventListener("change",()=>queueMicrotask(updateNote));
    section.append(note);byId("playerSettingsPanel").append(section);window.DKLocale?.apply();

    // Equirectangular texture -> perspective viewport. The original video
    // remains the only decoder and audio clock. No readback or network fetch.
    function interactiveAngles(prefs,dx,dy,width,height,zoom=0){
      const wrap=n=>((n+180)%360+360)%360-180;
      return {yaw:Math.round(wrap(prefs.yaw-dx*prefs.fov/Math.max(1,width))),
        pitch:Math.round(Math.max(-85,Math.min(85,prefs.pitch+dy*prefs.fov/Math.max(1,height)))),
        fov:Math.round(Math.max(40,Math.min(120,prefs.fov+zoom)))};
    }
    const canvas=document.createElement("canvas");canvas.className="dk-live-spatial";canvas.hidden=true;canvas.tabIndex=0;
    canvas.setAttribute("aria-label",spatialLabel("Interactive 360° view. Drag to look around, Ctrl and wheel to zoom.","Интерактивный обзор 360°. Перетаскивайте изображение, меняйте масштаб сочетанием Ctrl и колёсика."));
    media.after(canvas);
    let gl=null,program=null,texture=null,buffer=null,uniforms=null,frame=0,dirty=true,lastTime=-1,lastItem=null,lastEpoch=-1,failed=false,drag=null,moved=false,saveTimer=0;
    const active=()=>{const item=current();return Boolean(item?.liveSpatialRequested&&item.kind==="file"&&!item.audio&&!state.stopped&&item.requestedFormat!=="original");};
    const notifyFailure=()=>{if(failed)return;failed=true;canvas.hidden=true;status(spatialLabel("Interactive 360° unavailable for this video or graphics device. Fixed-angle mode is still available.","Интерактивный обзор 360° недоступен для этого видео или графического устройства. Доступен режим с фиксированным углом."),true);};
    function makeProjection(){
      gl=canvas.getContext("webgl",{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
      if(!gl)throw Error("WebGL unavailable");
      const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error("Projection shader unavailable");}return shader;};
      const vertex=compile(gl.VERTEX_SHADER,"attribute vec2 a; varying vec2 uv; void main(){uv=a;gl_Position=vec4(a,0.0,1.0);}");
      const fragment=compile(gl.FRAGMENT_SHADER,[
        "precision mediump float; varying vec2 uv; uniform sampler2D video; uniform float yaw,pitch,scale,aspect;",
        "void main(){vec3 v=normalize(vec3(uv.x*scale,uv.y*scale/aspect,1.0));",
        "float cp=cos(pitch),sp=sin(pitch),cy=cos(yaw),sy=sin(yaw);",
        "v=vec3(v.x,cp*v.y+sp*v.z,-sp*v.y+cp*v.z);",
        "v=vec3(cy*v.x+sy*v.z,v.y,-sy*v.x+cy*v.z);",
        "float u=fract(atan(v.x,v.z)/6.28318530718+0.5);",
        "float t=0.5-asin(clamp(v.y,-1.0,1.0))/3.14159265359;",
        "gl_FragColor=texture2D(video,vec2(u,t));}"
      ].join("\n"));
      program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("Projection link failed");
      gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      const attr=gl.getAttribLocation(program,"a");gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
      texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
      uniforms=Object.fromEntries(["video","yaw","pitch","scale","aspect"].map(k=>[k,gl.getUniformLocation(program,k)]));
      gl.uniform1i(uniforms.video,0);
    }
    const queueFrame=()=>{if(!frame&&active()&&!failed)frame=requestAnimationFrame(draw);};
    function draw(){
      frame=0;if(!active()||failed){canvas.hidden=true;return;}
      if(media.readyState<2||!media.videoWidth||!media.videoHeight||document.hidden||document.pictureInPictureElement===media){canvas.hidden=true;return;}
      // Native text cues are composited by Chromium on the original video.
      // Do not silently cover a user's enabled native captions.
      if(Array.from(media.textTracks||[]).some(t=>t.mode==="showing")){canvas.hidden=true;if(!media.paused)queueFrame();return;}
      try{
        if(!gl||!program)makeProjection();
        const scale=Math.min(devicePixelRatio||1,1920/Math.max(1,screen.clientWidth),1080/Math.max(1,screen.clientHeight));
        const w=Math.max(1,Math.round(screen.clientWidth*scale)),h=Math.max(1,Math.round(screen.clientHeight*scale));
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;dirty=true;}
        if(dirty||media.currentTime!==lastTime||canvas.hidden){
          gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D,texture);
          if(lastTime!==media.currentTime||canvas.hidden){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,media);lastTime=media.currentTime;}
          if(gl.getError()!==gl.NO_ERROR)throw Error("Video texture unavailable");
          const rad=Math.PI/180;gl.viewport(0,0,w,h);gl.uniform1f(uniforms.yaw,spatialPreference.yaw*rad);gl.uniform1f(uniforms.pitch,spatialPreference.pitch*rad);gl.uniform1f(uniforms.scale,Math.tan(spatialPreference.fov*rad/2));gl.uniform1f(uniforms.aspect,w/h);
          gl.drawArrays(gl.TRIANGLE_STRIP,0,4);canvas.hidden=false;dirty=false;
        }
        if(!media.paused&&!media.ended)queueFrame();
      }catch(_){notifyFailure();}
    }
    refreshLiveSpatial=()=>{
      const item=current(),epoch=item?.playbackEpoch;
      if(lastItem!==item||lastEpoch!==epoch){lastItem=item;lastEpoch=epoch;failed=false;lastTime=-1;canvas.hidden=true;drag=null;}
      dirty=true;
      if(!active()){cancelAnimationFrame(frame);frame=0;canvas.hidden=true;drag=null;return;}
      queueFrame();
    };
    const updateAngles=(dx,dy,zoom=0)=>{
      Object.assign(spatialPreference,interactiveAngles(spatialPreference,dx,dy,canvas.clientWidth,canvas.clientHeight,zoom));
      for(const [key,input] of inputs)input.value=String(spatialPreference[key]);
      dirty=true;queueFrame();clearTimeout(saveTimer);saveTimer=setTimeout(()=>write(spatialKey,spatialPreference),150);
    };
    canvas.addEventListener("pointerdown",e=>{if(e.button!==0||!active())return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};moved=false;canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!moved&&Math.hypot(dx,dy)<3)return;moved=true;drag.x=e.clientX;drag.y=e.clientY;updateAngles(dx,dy);});
    for(const name of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(name,()=>{drag=null;});
    canvas.addEventListener("click",e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false;return;}media.dispatchEvent(new MouseEvent("click",{bubbles:false,detail:e.detail}));});
    canvas.addEventListener("wheel",e=>{if(!active()||!e.ctrlKey)return;e.preventDefault();e.stopPropagation();updateAngles(0,0,e.deltaY>0?5:-5);},{passive:false});
    canvas.addEventListener("keydown",e=>{if(!active()||!e.altKey)return;const moves={ArrowLeft:[20,0],ArrowRight:[-20,0],ArrowUp:[0,20],ArrowDown:[0,-20]};if(!moves[e.key])return;e.preventDefault();e.stopPropagation();updateAngles(...moves[e.key]);});
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();notifyFailure();});
    canvas.addEventListener("webglcontextrestored",()=>{gl=null;program=null;lastTime=-1;failed=false;refreshLiveSpatial();});
    media.addEventListener("loadstart",()=>{lastTime=-1;canvas.hidden=true;});
    media.addEventListener("emptied",()=>{lastTime=-1;canvas.hidden=true;cancelAnimationFrame(frame);frame=0;});
    for(const name of ["loadeddata","playing","pause","seeked","resize","enterpictureinpicture","leavepictureinpicture","ended"])media.addEventListener(name,refreshLiveSpatial);
    media.textTracks?.addEventListener?.("change",refreshLiveSpatial);
    document.addEventListener("visibilitychange",refreshLiveSpatial);
    document.addEventListener("fullscreenchange",refreshLiveSpatial);
    if(typeof ResizeObserver==="function")new ResizeObserver(refreshLiveSpatial).observe(screen);

  }
  if(window.DKLibraryBridge?.internalPages&&window.DKCodecBridge?.selectDVD&&settingsDetails){
    const section=document.createElement("section");section.id="dvdSettings";section.className="player-settings-section dk-picture-settings";
    const title=document.createElement("strong");title.textContent=window.DKLocale?.pair("DVD & Blu-ray playback","Воспроизведение DVD и Блю-рей")||"DVD & Blu-ray playback";
    const numberField=(id,text,max)=>{
      const label=document.createElement("label");label.htmlFor=id;label.textContent=text;
      const select=document.createElement("select");select.id=id;
      for(let value=1;value<=max;value++){
        const option=document.createElement("option");option.value=String(value);option.textContent=String(value);select.append(option);
      }
      section.append(label,select);return select;
    };
    section.append(title);
    const titleNumber=numberField("dvdTitleNumber","DVD title",99);
    const chapterNumber=numberField("dvdChapterNumber","Start chapter",999);
    const angleNumber=numberField("dvdAngleNumber","DVD angle",9);
    const dvdDialog=document.createElement("dialog");dvdDialog.className="dk-dvd-dialog";
    const discInfo=document.createElement("p");discInfo.className="helper";section.append(discInfo);
    let knownTitles=[];
    const fillNumbers=(select,max,selected)=>{
      const options=[];
      for(let i=1;i<=max;i++){const option=document.createElement("option");option.value=String(i);option.textContent=String(i);options.push(option);}
      select.replaceChildren(...options);select.value=String(Math.max(1,Math.min(max,Number(selected)||1)));
    };
    const updateDiscFields=(chapter=1,angle=1)=>{
      const entry=knownTitles.find(row=>row.title===Number(titleNumber.value));
      fillNumbers(chapterNumber,entry?.chapters||999,chapter);
      fillNumbers(angleNumber,entry?.angles||9,angle);
    };
    titleNumber.addEventListener("change",()=>updateDiscFields());

    const buttons=[];let choosing=false;
    const sayCDTrack=n=>window.DKLocale?.get()==="ru"?"Дорожка "+n:"Track "+n;
    const openDiscResult=result=>{
      const entries=Array.isArray(result?.items)?result.items:[result];
      if(!entries.length||entries.some(entry=>!entry?.id||typeof entry.name!=="string"))return false;
      if(!entries.some(entry=>entry.dvdMenu===true)){returnDiscItem=null;returnDiscPosition=0;}
      const files=entries.map(entry=>Object.freeze({nativeVirtual:true,dvdToken:entry.id,dvdTitle:entry.title,
        dvdChapter:entry.chapter,dvdAngle:entry.angle,dvdMenuCoordinates:entry.dvdMenu===true&&entry.menuCoordinates?Object.freeze({...entry.menuCoordinates}):null,bluray:entry.bluray===true,blurayIso:entry.blurayIso===true,blurayDrive:entry.blurayDrive===true,blurayPlaylist:entry.playlist,blurayPlaylists:Array.isArray(entry.playlists)?entry.playlists:[],audioCD:entry.audioCD===true,cdMetadata:entry.discMetadata||null,cdTracks:Array.isArray(entry.cdTracks)?entry.cdTracks:[],legacyVideoCD:entry.legacyVideoCD||null,dvdMenu:entry.dvdMenu===true,dvdTitles:Array.isArray(entry.titles)?entry.titles:[],name:entry.name,
        size:0,lastModified:0,type:entry.audioCD?"audio/wav":"video/mpeg",webkitRelativePath:""}));
      addFiles(files,[],"open",{nativeSrc:"about:blank",cueChapters:result.audioCD?(result.chapters||[]).map((chapter,index)=>({...chapter,text:result.cdTracks?.[index]?.title||sayCDTrack(result.cdTracks?.[index]?.number||index+1)})):result.bluray?(result.chapters||[]):[]});
      const index=state.queue.findIndex(item=>item.key===entries[0].id);
      if(index>=0&&index!==state.current)load(index,true);
      settingsDetails.open=false;if(dvdDialog.open)dvdDialog.close();
      return true;
    };
    const change=document.createElement("button");change.type="button";change.className="btn small";
    change.textContent="Play selected title on current disc";change.hidden=true;
    buttons.push(change);section.append(change);
    change.addEventListener("click",async()=>{
      const item=current();
      if(choosing||!item?.file?.dvdToken||!window.DKCodecBridge.changeDVD)return;
      choosing=true;buttons.forEach(b=>b.disabled=true);
      try{
        status("Checking DVD support and selected title…");
        const result=await window.DKCodecBridge.changeDVD(item.file.dvdToken,Number(titleNumber.value),
          Number(chapterNumber.value),Number(angleNumber.value));
        if(current()===item)openDiscResult(result);
      }catch(_){status("Cannot open this DVD title. Check the disc, title, chapter and angle.");}
      finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
    });
    for(const [kind,text] of [["drive","Open DVD drive…"],["iso","Open DVD image…"],["folder","Open DVD folder…"]]){
      const button=document.createElement("button");button.type="button";button.className="btn small";button.textContent=text;
      buttons.push(button);section.append(button);
      button.addEventListener("click",async()=>{
        if(choosing)return;
        choosing=true;buttons.forEach(b=>b.disabled=true);
        try{
          status("Checking DVD support and selected title…");
          const result=await window.DKCodecBridge.selectDVD(kind,Number(titleNumber.value),
            Number(chapterNumber.value),Number(angleNumber.value),window.DKLocale?.get()==="ru"?"ru":"en");
          if(!result){status("");return;}
          if(result.unavailable){status("DVD playback backend is unavailable in this installation.");return;}
          if(result.noDrive){status("No optical DVD drive found.");return;}
          openDiscResult(result);
        }catch(_){status("Cannot open this DVD title. Check the disc, title, chapter and angle.");}
        finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
      });
    }

    // Separate native VM snapshot controls; keep the authored preview fallback.
    const vmPanel=document.createElement("section");vmPanel.className="dk-dvd-vm";vmPanel.hidden=true;
    const vmHeading=document.createElement("strong");vmHeading.textContent="Interactive DVD menu (snapshot)";
    const vmStatus=document.createElement("p");vmStatus.className="helper";vmStatus.setAttribute("role","status");
    const vmFrame=document.createElement("div");vmFrame.className="dk-dvd-vm-frame";vmFrame.hidden=true;
    const vmImage=document.createElement("img");vmImage.alt="DVD menu snapshot";vmFrame.append(vmImage);
    const vmHighlight=document.createElement("span");vmHighlight.className="dk-dvd-vm-highlight";vmHighlight.hidden=true;vmFrame.append(vmHighlight);
    const vmControls=document.createElement("div");vmControls.className="dk-disc-menu-actions";
    let vmBusy=false,vmEpoch=0,vmResult=null,vmItem=null;
    const vmButtons=[],vmMenuActions=new Set(["first-play","root","title-menu","subtitle-menu","audio-menu","angle-menu","chapter-menu"]);
    let vmHoverAt=0,vmHoverBusy=false,vmQueuedClick=null;
    const paintVM=result=>{
      vmResult=result;vmFrame.hidden=result?.kind!=="menu"||!result.image;vmHighlight.hidden=true;
      vmPlay.hidden=result?.kind!=="title";
      if(result?.kind==="menu"){
        vmStatus.textContent="DVD button "+result.highlight.button+" selected. Use arrows or Activate.";
        if(result.image){
          vmImage.src="data:image/jpeg;base64,"+result.image;
          const h=result.highlight;
          Object.assign(vmHighlight.style,{left:h.x*100+"%",top:h.y*100+"%",width:h.width*100+"%",height:h.height*100+"%"});
          vmHighlight.hidden=false;
        }
      }else if(result?.kind==="title")vmStatus.textContent="DVD selected title "+result.title+", chapter "+result.chapter+(result.angle?", angle "+result.angle:"")+".";
      else vmStatus.textContent="DVD navigation ended.";
      for(const b of vmButtons)b.disabled=vmBusy||(!vmMenuActions.has(b.dataset.action)&&result?.kind!=="menu");
    };
    const runVM=async(action,x=null,y=null)=>{
      const item=current(),token=item?.file?.dvdToken;
      if(vmBusy||choosing||!token||item!==vmItem||!window.DKCodecBridge.dvdVM)return;
      vmBusy=true;vmHoverBusy=action==="mouse-select";const epoch=++vmEpoch;for(const b of vmButtons)b.disabled=true;
      if(!vmHoverBusy)vmStatus.textContent="Reading authored DVD menu…";
      try{
        const result=await window.DKCodecBridge.dvdVM(token,action,x,y);
        if(epoch===vmEpoch&&dvdDialog.open&&current()===item){vmBusy=false;paintVM(result);}
      }catch(error){if(epoch===vmEpoch&&dvdDialog.open&&current()===vmItem){if(action!=="mouse-select"){vmStatus.textContent=String(error?.message||error);vmResult=null;vmFrame.hidden=true;vmPlay.hidden=true;}}}
      finally{if(epoch===vmEpoch){vmBusy=false;vmHoverBusy=false;for(const b of vmButtons)b.disabled=!vmMenuActions.has(b.dataset.action)&&vmResult?.kind!=="menu";const click=vmQueuedClick;vmQueuedClick=null;if(click&&dvdDialog.open&&current()===item&&vmResult?.kind==="menu")void runVM("mouse",click.x,click.y);}}
    };
    for(const [action,label] of [["first-play","Disc start"],["root","Root menu"],["title-menu","Title menu"],["subtitle-menu","Subtitle menu"],["audio-menu","Audio menu"],["angle-menu","Angle menu"],["chapter-menu","Chapter menu"],["resume-menu","DVD resume"],["up","↑"],["left","←"],["activate","Activate"],["right","→"],["down","↓"]]){
      const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=label;b.dataset.action=action;b.onclick=()=>void runVM(action);vmButtons.push(b);vmControls.append(b);
    }
    const vmPlay=document.createElement("button");vmPlay.type="button";vmPlay.className="btn small";vmPlay.textContent="Play selected title";vmPlay.hidden=true;
    vmPlay.onclick=async()=>{
      const item=current(),r=vmResult;if(vmBusy||choosing||r?.kind!=="title"||item!==vmItem||!item?.file?.dvdToken)return;
      vmBusy=true;choosing=true;vmPlay.disabled=true;
      try{const result=await window.DKCodecBridge.changeDVD(item.file.dvdToken,r.title,r.chapter,r.angle||1);if(result&&current()===item&&dvdDialog.open)openDiscResult(result);}
      catch(error){vmStatus.textContent=String(error?.message||error);}
      finally{vmBusy=false;choosing=false;vmPlay.disabled=false;}
    };
    const vmPointer=event=>{
      if(vmResult?.kind!=="menu"||vmFrame.hidden)return null;
      const r=vmImage.getBoundingClientRect();if(!r.width||!r.height)return null;
      const x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;
      return x>=0&&x<1&&y>=0&&y<1?{x,y}:null;
    };
    vmFrame.addEventListener("pointermove",event=>{
      if(event.pointerType!=="mouse"||vmBusy||Date.now()-vmHoverAt<180)return;
      const p=vmPointer(event);if(!p)return;
      const h=vmResult.highlight;if(p.x>=h.x&&p.x<h.x+h.width&&p.y>=h.y&&p.y<h.y+h.height)return;
      vmHoverAt=Date.now();void runVM("mouse-select",p.x,p.y);
    });
    vmFrame.addEventListener("click",event=>{
      const p=vmPointer(event);if(!p)return;
      if(vmHoverBusy){vmQueuedClick=p;return;}
      if(!vmBusy)void runVM("mouse",p.x,p.y);
    });
    vmPanel.tabIndex=0;vmPanel.addEventListener("keydown",event=>{
      if(event.target.closest("button,input,select"))return;
      const action={ArrowUp:"up",ArrowDown:"down",ArrowLeft:"left",ArrowRight:"right",Enter:"activate"}[event.key];
      if(action){event.preventDefault();event.stopPropagation();void runVM(action);}
    });
    const vmNote=document.createElement("p");vmNote.className="helper";vmNote.textContent="Uses original DVD button commands. Snapshot only: animated menus, exact subpicture highlights and continuous DVD VM playback are not yet supported. Use the authored preview below if unavailable.";
    vmPanel.append(vmHeading,vmFrame,vmControls,vmPlay,vmStatus,vmNote);section.append(vmPanel);

    const menuPanel=document.createElement("div");menuPanel.className="player-settings-section";menuPanel.hidden=true;
    const menuHeading=document.createElement("strong");menuHeading.textContent=window.DKLocale?.pair("DVD authored-menu browser","Обзор меню диска DVD")||"DVD authored-menu browser";menuPanel.append(menuHeading);
    const menuFields={};
    for(const [key,label,min,max,initial] of [["vts","Title set (0 = root menu)",0,99,0],["lu","Menu language unit",1,99,1],["pgc","Program chain",1,65535,1],["pg","Program",1,255,1]]){
      const text=document.createElement("label");text.textContent=label;const field=document.createElement("input");field.type="number";field.min=String(min);field.max=String(max);field.step="1";field.value=String(initial);field.required=true;text.append(field);menuPanel.append(text);menuFields[key]=field;
    }
    const menuNavigator=window.DKDVDMenuNavigation;
    const menuKnown=document.createElement("select");menuKnown.hidden=true;menuKnown.setAttribute("aria-label","Disc menus");let menuEntries=[];
    menuKnown.addEventListener("change",()=>{
      const entry=menuEntries[Number(menuKnown.value)];if(!entry)return;
      for(const key of ["vts","lu","pgc"])menuFields[key].value=String(entry[key]);
      menuFields.pg.max=String(entry.programs);menuFields.pg.value="1";
      updateMenuBrowser();
    });
    menuPanel.prepend(menuKnown);
    const menuBrowser=document.createElement("div");menuBrowser.className="dk-dvd-menu-browser";
    menuBrowser.tabIndex=0;menuBrowser.hidden=true;menuBrowser.setAttribute("role","group");
    const browserHelp=document.createElement("p");browserHelp.className="helper";
    const browserState=document.createElement("p");browserState.className="helper";
    browserState.setAttribute("role","status");browserState.setAttribute("aria-live","polite");
    const menuNavActions=document.createElement("div");menuNavActions.className="dk-disc-menu-actions";
    const makeMenuNavigationButton=(en,ru,handler)=>{
      const button=document.createElement("button");button.type="button";button.className="btn small";
      button.textContent=window.DKLocale?.get()==="ru"?ru:en;
      button.dataset.en=en;button.dataset.ru=ru;
      button.addEventListener("click",handler);
      menuNavActions.append(button);return button;
    };
    const selectMenuDelta=delta=>{
      if(choosing||!menuEntries.length||!menuNavigator)return;
      const next=menuNavigator.nextIndex(Number(menuKnown.value),menuEntries.length,delta);
      if(next<0)return;menuKnown.value=String(next);menuKnown.dispatchEvent(new Event("change"));
    };
    const selectProgramDelta=delta=>{
      const entry=menuEntries[Number(menuKnown.value)];
      if(choosing||!entry||!menuNavigator)return;
      menuFields.pg.value=String(menuNavigator.nextProgram(Number(menuFields.pg.value),entry.programs,delta));
      updateMenuBrowser();
    };
    const previousMenu=makeMenuNavigationButton("Previous menu","Предыдущее меню",()=>selectMenuDelta(-1));
    const nextMenu=makeMenuNavigationButton("Next menu","Следующее меню",()=>selectMenuDelta(1));
    const previousProgram=makeMenuNavigationButton("Previous program","Предыдущая программа",()=>selectProgramDelta(-1));
    const nextProgram=makeMenuNavigationButton("Next program","Следующая программа",()=>selectProgramDelta(1));
    const updateMenuBrowser=()=>{
      const entry=menuEntries[Number(menuKnown.value)],ru=window.DKLocale?.get()==="ru";
      menuBrowser.hidden=!entry;
      if(!entry)return;
      const program=Math.max(1,Math.min(entry.programs,Number(menuFields.pg.value)||1));
      menuFields.pg.max=String(entry.programs);menuFields.pg.value=String(program);
      browserState.textContent=menuNavigator.caption(entry,ru)+" · "+
        (ru?"Программа ":"Program ")+program+" / "+entry.programs;
      browserHelp.textContent=ru?
        "↑ ↓: другое меню. ← →: программа. Ввод: просмотр. Esc: закрыть окно.":
        "↑ ↓: menu. ← →: program. Enter: preview. Esc: close.";
      menuBrowser.setAttribute("aria-label",ru?"Навигатор меню диска":"DVD authored-menu navigator");
      for(const button of menuNavActions.querySelectorAll("button")){
        button.disabled=choosing;
        button.textContent=ru?button.dataset.ru:button.dataset.en;
      }
    };
    menuFields.pg.addEventListener("input",updateMenuBrowser);
    menuBrowser.addEventListener("keydown",event=>{
      if(choosing||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||
         event.target.closest("input,select,textarea"))return;
      const actions={ArrowUp:()=>selectMenuDelta(-1),ArrowDown:()=>selectMenuDelta(1),
        ArrowLeft:()=>selectProgramDelta(-1),ArrowRight:()=>selectProgramDelta(1)};
      if(actions[event.key]){event.preventDefault();event.stopPropagation();actions[event.key]();}
      else if(event.key==="Enter"&&event.target===menuBrowser){
        event.preventDefault();event.stopPropagation();menuPreview.click();
      }
    });
    menuBrowser.append(browserHelp,browserState,menuNavActions);
    menuPanel.append(menuBrowser);
    byId("languageSelect").addEventListener("change",updateMenuBrowser);
    let returnDiscItem=null,returnDiscPosition=0,menuDirectoryRevision=0;
    const menuQuick=document.createElement("div");menuQuick.className="dk-disc-menu-actions";menuPanel.append(menuQuick);
    const returnDisc=document.createElement("button");returnDisc.type="button";returnDisc.className="btn small";returnDisc.hidden=true;buttons.push(returnDisc);menuPanel.append(returnDisc);
    returnDisc.addEventListener("click",()=>{if(choosing||!returnDiscItem)return;const index=state.queue.indexOf(returnDiscItem);if(index<0)return;returnDiscItem.discResumeOnce=returnDiscPosition;load(index,true);returnDiscItem=null;returnDiscPosition=0;if(dvdDialog.open)dvdDialog.close();});
    const menuPreview=document.createElement("button");menuPreview.type="button";menuPreview.className="btn small";menuPreview.textContent="Preview selected DVD menu";buttons.push(menuPreview);
    const menuNote=document.createElement("p");menuNote.className="helper";
    const updateMenuNote=()=>{
      const ru=window.DKLocale?.get()==="ru";
      menuHeading.textContent=ru?"Обзор меню диска DVD":"DVD authored-menu browser";
      menuPreview.textContent=ru?"Просмотреть программу меню DVD":"Preview selected DVD menu program";
      menuNote.textContent=ru?
        "Выбор меню и программы воспроизводит содержимое диска. Кнопки исходного меню пока не действуют. Для перехода к фильму выберите раздел DVD.":
        "Menu/program selection plays authored assets. The authored preview is not interactive. Use the separate interactive snapshot browser or DVD title controls.";
    };
    byId("languageSelect").addEventListener("change",updateMenuNote);
    updateMenuNote();
    menuPanel.append(menuPreview,menuNote);section.append(menuPanel);
    menuPreview.addEventListener("click",async()=>{
      const item=current();if(choosing||!item?.file?.dvdToken||!window.DKCodecBridge.previewDVDMenu||Object.values(menuFields).some(field=>!field.checkValidity()))return;
      choosing=true;buttons.forEach(b=>b.disabled=true);
      try{status("Reading DVD menu preview…");const result=await window.DKCodecBridge.previewDVDMenu(item.file.dvdToken,Object.fromEntries(Object.entries(menuFields).map(([key,field])=>[key,Number(field.value)])),window.DKLocale?.get()==="ru"?"ru":"en");if(current()===item&&result){if(!item.file.dvdMenu){returnDiscItem=item;returnDiscPosition=!state.stopped&&Number.isFinite(playbackSeconds())?Math.max(0,playbackSeconds()):0;}openDiscResult(result);}}
      catch(_){status("Cannot preview this DVD menu. Check the coordinates and decoder.");}
      finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
    });
    for(const [kind,label] of [["vcd","Open VCD folder…"],["svcd","Open SVCD folder…"]]){
      const button=document.createElement("button");button.type="button";button.className="btn small";button.textContent=label;buttons.push(button);section.append(button);
      button.addEventListener("click",async()=>{
        if(choosing)return;choosing=true;buttons.forEach(b=>b.disabled=true);
        try{status("Reading video CD tracks…");const result=await window.DKCodecBridge.selectDVD(kind,1,1,1,window.DKLocale?.get()==="ru"?"ru":"en");if(!result){status("");return;}if(result.unavailable){status("Video CD backend is unavailable in this installation.");return;}openDiscResult(result);}
        catch(_){status("Cannot open this video CD folder.");}finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
      });
    }
    const cdOpen=document.createElement("button");cdOpen.type="button";cdOpen.className="btn small";cdOpen.textContent="Open Audio CD…";buttons.push(cdOpen);section.append(cdOpen);
    cdOpen.addEventListener("click",async()=>{
      if(choosing)return;
      choosing=true;buttons.forEach(b=>b.disabled=true);
      try{
        status("Checking audio CD drive and tracks…");
        const result=await window.DKCodecBridge.selectDVD("audioCD",1,1,1,window.DKLocale?.get()==="ru"?"ru":"en");
        if(!result){status("");return;}
        if(result.unavailable){status("Audio CD backend is unavailable in this installation.");return;}
        if(result.noDrive){status("No optical CD drive found.");return;}
        openDiscResult(result);
      }catch(_){status("Cannot open this audio CD. Check the disc and drive.");}
      finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
    });
    const discExport=document.createElement("button");discExport.type="button";discExport.className="btn small";discExport.textContent="Convert current disc video…";discExport.hidden=true;buttons.push(discExport);section.append(discExport);
    discExport.addEventListener("click",async()=>{
      const item=current();
      if(choosing||!item?.file?.dvdToken||item.file.audioCD||item.file.dvdMenu||!window.DKCodecBridge.exportDisc)return;
      choosing=true;buttons.forEach(b=>b.disabled=true);
      try{media.pause();await codecPlayback?.stop();await window.DKCodecBridge.exportDisc(item.file.dvdToken,window.DKLocale?.get()==="ru"?"ru":"en");}
      catch(_){status("Disc conversion failed.");}
      finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
    });
    const cdRip=document.createElement("button");cdRip.type="button";cdRip.className="btn small";cdRip.textContent="Rip current Audio CD…";cdRip.hidden=true;buttons.push(cdRip);section.append(cdRip);
    cdRip.addEventListener("click",async()=>{
      const item=current();if(choosing||!item?.file?.audioCD||!window.DKCodecBridge.ripAudioCD)return;
      choosing=true;buttons.forEach(b=>b.disabled=true);
      try{media.pause();await codecPlayback?.stop();await window.DKCodecBridge.ripAudioCD(item.file.dvdToken,window.DKLocale?.get()==="ru"?"ru":"en");}
      catch(_){status("Audio CD extraction failed");}finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
    });
    const cdNote=document.createElement("p");cdNote.className="helper";cdNote.textContent="Audio CD tracks use chapter controls. CD-Text album, artist and track names are read directly from the disc when available. Unnamed tracks retain numbered labels.";section.append(cdNote);
    const bdLabel=document.createElement("label");bdLabel.htmlFor="dkBlurayPlaylist";bdLabel.textContent="Blu-ray playlist (blank = automatic)";
    const bdPlaylist=document.createElement("input");bdPlaylist.id="dkBlurayPlaylist";bdPlaylist.type="number";bdPlaylist.min="0";bdPlaylist.max="99999";bdPlaylist.step="1";
    const bdChapterLabel=document.createElement("label");bdChapterLabel.htmlFor="dkBlurayChapter";bdChapterLabel.textContent="Blu-ray start chapter";
    const bdChapter=document.createElement("input");bdChapter.id="dkBlurayChapter";bdChapter.type="number";bdChapter.min="1";bdChapter.max="999";bdChapter.step="1";bdChapter.value="1";
    const bdAngleLabel=document.createElement("label");bdAngleLabel.htmlFor="dkBlurayAngle";bdAngleLabel.textContent="Blu-ray camera angle";
    const bdAngle=document.createElement("input");bdAngle.id="dkBlurayAngle";bdAngle.type="number";bdAngle.min="1";bdAngle.max="9";bdAngle.step="1";bdAngle.value="1";
    const bdOpen=document.createElement("button");bdOpen.type="button";bdOpen.className="btn small";bdOpen.textContent="Open Blu-ray folder…";buttons.push(bdOpen);
    const bdIso=document.createElement("button");bdIso.type="button";bdIso.className="btn small";bdIso.textContent="Open Blu-ray image…";buttons.push(bdIso);
    const bdDrive=document.createElement("button");bdDrive.type="button";bdDrive.className="btn small";bdDrive.textContent="Open Blu-ray drive…";buttons.push(bdDrive);
    const bdChange=document.createElement("button");bdChange.type="button";bdChange.className="btn small";bdChange.textContent="Play selected Blu-ray playlist / chapter / angle";bdChange.hidden=true;buttons.push(bdChange);
    const bdSummary=document.createElement("p");bdSummary.className="helper";bdSummary.hidden=true;
    let bdDirectoryRows=[],bdAvailable=[],bdDirectoryRevision=0;
    const bdSearch=document.createElement("input");bdSearch.type="search";bdSearch.placeholder="Filter playlist number or duration";bdSearch.setAttribute("aria-label","Filter Blu-ray playlists");bdSearch.maxLength=80;bdSearch.hidden=true;
    const bdOrder=document.createElement("select");bdOrder.setAttribute("aria-label","Sort Blu-ray playlists");bdOrder.hidden=true;
    for(const [value,label] of [["number","Playlist number"],["duration","Longest first"],["chapters","Most chapters first"]]){const opt=document.createElement("option");opt.value=value;opt.textContent=label;bdOrder.append(opt);}
    const bdCount=document.createElement("span");bdCount.className="helper";bdCount.hidden=true;
    const bdChapterList=document.createElement("select");bdChapterList.hidden=true;bdChapterList.setAttribute("aria-label","Authored Blu-ray chapters");
    bdChapterList.addEventListener("change",()=>{if(bdChapterList.value){bdChapter.value=bdChapterList.value;showBDInfo();}});
    const bdMainFeature=document.createElement("button");bdMainFeature.type="button";bdMainFeature.className="btn small";bdMainFeature.hidden=true;bdMainFeature.textContent="Choose longest playlist";
    bdMainFeature.addEventListener("click",()=>{
      const row=bdDirectoryRows.filter(r=>Number.isFinite(r.duration)&&r.duration>0).slice().sort((a,b)=>b.duration-a.duration||a.playlist-b.playlist)[0];
      if(!row)return;bdPlaylist.value=String(row.playlist);paintBDPlaylists();bdChapter.value="1";bdAngle.value="1";showBDInfo();
    });
    const bdClock=value=>{if(!Number.isFinite(value)||value<0)return "Unknown";const n=Math.floor(value);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,"0")).join(":");};
    const showBDInfo=()=>{
      const ru=window.DKLocale?.get()==="ru",row=bdDirectoryRows.find(x=>String(x.playlist)===bdPlaylist.value);
      const authoredAngles=Number(row?.angles)||9;
      bdAngle.max=String(Math.max(1,Math.min(9,authoredAngles)));bdChapter.max=String(Number.isInteger(row?.chapterCount)&&row.chapterCount>0?Math.min(999,row.chapterCount):999);
      const chapterRows=window.DKBlurayChapterBrowser?.chapters(row)||[];
      bdChapterList.replaceChildren();
      const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Select authored chapter…";bdChapterList.append(placeholder);
      for(const chapter of chapterRows){const option=document.createElement("option");option.value=String(chapter.number);option.textContent="Chapter "+chapter.number+(chapter.seconds===null?"":" · "+bdClock(chapter.seconds));bdChapterList.append(option);}
      bdChapterList.hidden=!chapterRows.length;bdChapterList.value=bdChapter.value;
      bdMainFeature.hidden=!bdDirectoryRows.some(r=>Number.isFinite(r.duration)&&r.duration>0);
      bdSummary.hidden=!row;
      bdSummary.textContent=row?(ru?"Длительность: ":"Duration: ")+bdClock(row.duration)+" · "+(ru?"Отметки глав: ":"Chapter marks: ")+(row.chapterCount??(Array.isArray(row.chapters)?row.chapters.length:"Unknown"))+" · "+(ru?"Фрагменты: ":"Clips: ")+row.clips+" · "+(ru?"Ракурсы: ":"Angles: ")+row.angles:"";
    };
    const bdKnown=document.createElement("select");bdKnown.hidden=true;bdKnown.setAttribute("aria-label","Available Blu-ray playlists");
    function paintBDPlaylists(){
      const rows=window.DKBlurayChapterBrowser?.playlists(bdDirectoryRows,bdAvailable,bdSearch.value,bdOrder.value,bdPlaylist.value)||[];
      const all=window.DKBlurayChapterBrowser?.playlists(bdDirectoryRows,bdAvailable)||[];
      const automatic=document.createElement("option");automatic.value="";automatic.textContent="Automatic";bdKnown.replaceChildren(automatic);
      for(const row of rows){const o=document.createElement("option");o.value=String(row.playlist);o.textContent=String(row.playlist).padStart(5,"0")+(row.duration===null?"":" · "+bdClock(row.duration))+(row.chapterCount===null?"":" · "+row.chapterCount+" ch.");bdKnown.append(o);}
      bdKnown.value=bdPlaylist.value;bdKnown.hidden=!all.length;bdSearch.hidden=bdOrder.hidden=bdCount.hidden=!all.length;bdCount.textContent=rows.length+" of "+all.length+" playlists";
    }
    bdSearch.addEventListener("input",paintBDPlaylists);bdOrder.addEventListener("change",paintBDPlaylists);
    bdKnown.addEventListener("change",()=>{bdPlaylist.value=bdKnown.value;bdChapter.value="1";bdAngle.value="1";showBDInfo();});
    bdPlaylist.addEventListener("input",()=>{paintBDPlaylists();bdChapter.value="1";bdAngle.value="1";showBDInfo();});
    bdChapter.addEventListener("change",showBDInfo);bdAngle.addEventListener("change",showBDInfo);
    section.append(bdLabel,bdPlaylist,bdSearch,bdOrder,bdCount,bdKnown,bdMainFeature,bdChapterLabel,bdChapter,bdChapterList,bdAngleLabel,bdAngle,bdSummary,bdOpen,bdIso,bdDrive,bdChange);
    const openBluray=async(kind)=>{
      if(choosing)return;
      const value=bdPlaylist.value.trim(),playlist=value===""?-1:Number(value);
      const chapter=Number(bdChapter.value),angle=Number(bdAngle.value);
      if(!Number.isInteger(playlist)||playlist< -1||playlist>99999||!bdPlaylist.checkValidity()||
         !Number.isInteger(chapter)||!Number.isInteger(angle)||!bdChapter.checkValidity()||!bdAngle.checkValidity()){
        status(window.DKLocale?.pair("Choose a valid Blu-ray playlist, chapter and angle.","Выберите правильный список воспроизведения, главу и ракурс.")||"Invalid Blu-ray selection.");return;
      }
      choosing=true;buttons.forEach(b=>b.disabled=true);
      try{
        status(window.DKLocale?.pair("Checking Blu-ray playlist, chapter and angle…","Проверка списка воспроизведения, главы и ракурса Блю-рей…")||"Checking Blu-ray playback…");
        const item=current();
        const result=kind==="change"?await window.DKCodecBridge.changeBluray(item?.file?.dvdToken,playlist,chapter,angle):await window.DKCodecBridge.selectDVD(kind,playlist,chapter,angle,window.DKLocale?.get()==="ru"?"ru":"en");
        if(kind==="change"&&current()!==item)return;
        if(!result){status("");return;}
        if(result.unavailable){status("Blu-ray playback backend is unavailable in this installation.");return;}if(result.noDrive){status("No optical drive found.");return;}
        openDiscResult(result);
      }catch(_){status(window.DKLocale?.pair("Cannot open this Blu-ray playlist, chapter or angle.","Не удалось открыть список, главу или ракурс Блю-рей.")||"Blu-ray selection unavailable.");}
      finally{choosing=false;buttons.forEach(b=>b.disabled=false);}
    };
    bdOpen.addEventListener("click",()=>void openBluray("bluray"));
    bdIso.addEventListener("click",()=>void openBluray("blurayIso"));
    bdDrive.addEventListener("click",()=>void openBluray("blurayDrive"));
    bdChange.addEventListener("click",()=>{if(current()?.file?.bluray&&window.DKCodecBridge.changeBluray)void openBluray("change");});
    const bdNote=document.createElement("p");bdNote.className="helper";section.append(bdNote);
    const bdCapabilities=document.createElement("p");bdCapabilities.className="helper";bdCapabilities.hidden=true;bdCapabilities.setAttribute("role","status");section.append(bdCapabilities);
    const translateBD=()=>{
      const say=(en,ru)=>window.DKLocale?.pair(en,ru)||(window.DKLocale?.get()==="ru"?ru:en);
      bdLabel.textContent=say("Blu-ray playlist (blank = automatic)","Список Блю-рей (пусто = автоматически)");
      bdChapterLabel.textContent=say("Blu-ray start chapter","Начальная глава Блю-рей");
      bdAngleLabel.textContent=say("Blu-ray camera angle","Ракурс камеры Блю-рей");
      bdOpen.textContent=say("Open Blu-ray folder…","Открыть папку Блю-рей…");
      bdIso.textContent=say("Open Blu-ray image…","Открыть образ Блю-рей…");
      bdChange.textContent=say("Play selected Blu-ray playlist / chapter / angle","Воспроизвести список Блю-рей / главу / ракурс");
      bdKnown.setAttribute("aria-label",say("Available Blu-ray playlists","Доступные списки Блю-рей"));
      bdNote.textContent=say("Blu-ray playlist, chapter and angle selection uses the bundled decoder. Authored interactive Blu-ray menus remain a separate parity task.","Выбор списка воспроизведения, главы и ракурса Блю-рей использует встроенный декодер. Интерактивные меню диска пока не поддерживаются.");
      showBDInfo();
    };
    byId("languageSelect").addEventListener("change",translateBD);
    translateBD();
    const note=document.createElement("p");note.className="helper";
    note.textContent="DVD titles use automatic native decoding. A compatible decoder is required. Bitmap subtitles are experimental. Original interactive menus are not supported yet. Disc selections are session-only.";
    section.append(note);byId("playerSettingsPanel").append(section);
    // The playback bar is hidden when idle, so make DVD opening reachable
    // without first playing an unrelated file. Reuse the same controls.
    const closeDVD=document.createElement("button");closeDVD.type="button";closeDVD.className="btn";closeDVD.textContent="Cancel";closeDVD.dataset.dkDialogClose="true";
    const openDVD=document.createElement("button");openDVD.id="dkOpenDVD";openDVD.type="button";openDVD.className="btn ghost";openDVD.textContent="Open DVD…";
    dvdDialog.append(closeDVD);document.body.append(dvdDialog);
    byId("openEmpty").after(openDVD);
    window.DKLibraryBridge.onOpenMediaTool?.(kind=>{if(kind==="disc"){deferStartup=false;settingsDetails.open=false;openDVD.click();}});
    dvdDialog.addEventListener("close",()=>{vmEpoch++;vmBusy=false;vmHoverBusy=false;vmQueuedClick=null;vmResult=null;vmItem=null;void window.DKCodecBridge.dvdVM?.("", "close").catch(()=>{});});
    openDVD.addEventListener("click",()=>{
      if(dvdDialog.open)return;
      const file=current()?.file;
      change.hidden=!file?.dvdToken||file.bluray||file.audioCD||!!file.legacyVideoCD||!window.DKCodecBridge.changeDVD;
      menuPanel.hidden=change.hidden||!window.DKCodecBridge.previewDVDMenu;
      vmPanel.hidden=change.hidden||!window.DKCodecBridge.dvdVM;vmItem=current();vmBusy=false;vmHoverBusy=false;vmQueuedClick=null;vmHoverAt=0;vmEpoch++;vmStatus.textContent="Choose an authored menu available on this DVD.";vmResult=null;vmFrame.hidden=true;vmPlay.hidden=true;for(const b of vmButtons)b.disabled=!vmMenuActions.has(b.dataset.action);
      menuEntries=[];menuKnown.hidden=true;menuKnown.replaceChildren();menuFields.pg.max="255";menuQuick.replaceChildren();menuBrowser.hidden=true;
      returnDisc.textContent=window.DKLocale?.get()==="ru"?"Вернуться к фильму":"Resume disc title"+(returnDiscPosition>0?" · "+time(returnDiscPosition):"");returnDisc.hidden=!file?.dvdMenu||!returnDiscItem||!state.queue.includes(returnDiscItem);
      const menuRevision=++menuDirectoryRevision;
      if(!menuPanel.hidden&&window.DKCodecBridge.dvdMenuList){
        const token=file.dvdToken;
        void window.DKCodecBridge.dvdMenuList(token).then(rows=>{
          if(menuRevision!==menuDirectoryRevision||!dvdDialog.open||current()?.file?.dvdToken!==token)return;
          menuEntries=menuNavigator?.normalize(rows)||[];
          if(!menuEntries.length)return;
          const ru=window.DKLocale?.get()==="ru";
          const empty=document.createElement("option");
          empty.value="-1";empty.textContent=ru?"Выберите меню диска":"Choose disc menu";
          menuKnown.append(empty);
          menuEntries.forEach((entry,index)=>{
            const option=document.createElement("option");option.value=String(index);
            option.textContent=menuNavigator.caption(entry,ru);
            menuKnown.append(option);
          });
          menuKnown.hidden=false;
          menuQuick.replaceChildren();
          for(const type of [2,3,4,5,6,7]){
            const matching=menuEntries.filter(entry=>entry.type===type);
            const choice=matching.find(entry=>entry.language===(ru?"ru":"en")&&entry.vts===0)||
              matching.find(entry=>entry.language===(ru?"ru":"en"))||matching[0];
            if(!choice)continue;
            const button=document.createElement("button");button.type="button";button.className="btn small";
            button.textContent=menuNavigator.caption(choice,ru).split(" · ")[0];
            button.addEventListener("click",()=>{
              if(choosing)return;
              menuKnown.value=String(menuEntries.indexOf(choice));
              menuKnown.dispatchEvent(new Event("change"));
              menuPreview.click();
            });
            menuQuick.append(button);
          }
          const saved=file.dvdMenuCoordinates;
          const restored=saved?menuEntries.findIndex(entry=>
            entry.vts===saved.vts&&entry.lu===saved.lu&&entry.pgc===saved.pgc):-1;
          menuKnown.value=String(restored>=0?restored:0);
          menuKnown.dispatchEvent(new Event("change"));
          if(restored>=0&&menuNavigator.coordinates(menuEntries[restored],saved.pg)){
            menuFields.pg.value=String(saved.pg);
          }
          updateMenuBrowser();
        }).catch(()=>{if(menuRevision===menuDirectoryRevision&&dvdDialog.open){menuEntries=[];menuBrowser.hidden=true;}});
      }
      cdRip.hidden=!file?.audioCD||!window.DKCodecBridge.ripAudioCD;
      if(file?.audioCD){const m=file.cdMetadata||{};cdNote.textContent=[m.title,m.artist,m.genre].filter(Boolean).join(" · ")||"No CD-Text album information. Numbered track labels remain available.";}else cdNote.textContent="Audio CD tracks use chapter controls. CD-Text is read directly from the disc when available.";
      discExport.hidden=!file?.dvdToken||file.audioCD||file.dvdMenu||!window.DKCodecBridge.exportDisc;
      bdChange.hidden=!file?.bluray||!window.DKCodecBridge.changeBluray;
      bdPlaylist.value=file?.bluray&&Number.isInteger(file.blurayPlaylist)&&file.blurayPlaylist>=0?String(file.blurayPlaylist):"";
      bdChapter.value=file?.bluray?String(file.dvdChapter||1):"1";
      bdAngle.value=file?.bluray?String(file.dvdAngle||1):"1";
      bdAvailable=file?.bluray&&Array.isArray(file.blurayPlaylists)?file.blurayPlaylists:[];bdDirectoryRows=[];bdSearch.value="";bdOrder.value="number";paintBDPlaylists();showBDInfo();
      const directoryRevision=++bdDirectoryRevision;
      bdCapabilities.hidden=!file?.bluray;bdCapabilities.textContent="Checking native Blu-ray menu capabilities…";
      if(file?.bluray){const token=file.dvdToken;const currentCheck=()=>directoryRevision===bdDirectoryRevision&&dvdDialog.open&&current()?.file?.dvdToken===token;const unavailable=()=>{if(currentCheck())bdCapabilities.textContent="Native menu capability information unavailable.";};
        if(window.DKCodecBridge.blurayCapabilities)void window.DKCodecBridge.blurayCapabilities(token).then(r=>{if(!currentCheck())return;if(!r){unavailable();return;}bdCapabilities.textContent="libbluray "+r.version+" · HDMV titles: "+r.hdmv+" · BD-J titles: "+r.bdj+" · First play: "+(r.firstPlay?"available":"not reported")+" · Top menu: "+(r.topMenu?"available":"not reported")+(r.bdj?" · Java: "+(r.javaHandled?"runtime detected and usable":"runtime unavailable or unsupported"):"")+(r.noMenu?" · Disc menu support unavailable":"")+". Interactive menu playback is not yet implemented.";}).catch(unavailable);else queueMicrotask(unavailable);
      }
      if(file?.bluray&&window.DKCodecBridge.blurayDirectory){const token=file.dvdToken;void window.DKCodecBridge.blurayDirectory(token).then(rows=>{if(directoryRevision!==bdDirectoryRevision||!dvdDialog.open||current()?.file?.dvdToken!==token||!Array.isArray(rows)||!rows.length)return;bdDirectoryRows=rows;paintBDPlaylists();showBDInfo();}).catch(()=>{});}
      knownTitles=Array.isArray(file?.dvdTitles)?file.dvdTitles:[];
      fillNumbers(titleNumber,knownTitles.length||99,file?.dvdTitle||1);
      updateDiscFields(file?.dvdChapter||1,file?.dvdAngle||1);
      discInfo.textContent=knownTitles.length?(window.DKLocale?.get()==="ru"?"Разделов на диске: ":"Disc titles: ")+knownTitles.length:"";
      window.DKLocale?.apply();
      section.hidden=false;dvdDialog.prepend(section);dvdDialog.showModal();
    });
    closeDVD.addEventListener("click",()=>{if(!choosing)dvdDialog.close();});
    dvdDialog.addEventListener("cancel",event=>{if(choosing)event.preventDefault();});
    dvdDialog.addEventListener("close",()=>{bdDirectoryRevision++;menuDirectoryRevision++;section.hidden=true;byId("playerSettingsPanel").append(section);});
    window.DKLocale?.apply();
  }
  if(window.DKLibraryBridge?.internalPages&&window.DKLibraryBridge?.networkDiscover&&settingsDetails){
    const bridge=window.DKLibraryBridge;
    const networkSources=window.DKNetworkSources;
    const savedSourceKey="dk-kinehall.network.saved.v1";
    const recentSourceKey="dk-kinehall.network.recent.v1";
    let savedSources=networkSources?.list(read(savedSourceKey,[]),24)||[];
    let recentSources=networkSources?.list(read(recentSourceKey,[]),12)||[];
    const dlg=document.createElement("dialog");dlg.className="dk-dvd-dialog dk-network-dialog";
    const translate=value=>window.DKLocale?.t(value)||value;
    const makeButton=(label,action)=>{
      const button=document.createElement("button");button.type="button";button.className="btn small";
      button.textContent=label;button.addEventListener("click",action);return button;
    };
    const heading=document.createElement("strong");heading.textContent="Network media";
    const note=document.createElement("p");note.className="helper";
    note.textContent="Browse DLNA servers or enter an HTTP, UDP, RTP, RTSP, RTSPS, RTMP, RTMPS, SRT, RIST, MMS, FTP, SFTP, SMB or MPEG-DASH media address.";
    const message=document.createElement("p");message.className="helper";message.setAttribute("role","status");
    const results=document.createElement("div");results.className="dk-network-results";
    const url=document.createElement("input");url.type="text";url.placeholder="http://192.168.1.10/video.mp4";url.setAttribute("aria-label","Network media URL");
    const rtspLabel=document.createElement("label"),rtspText=document.createElement("span"),rtspMode=document.createElement("select");
    rtspText.textContent="RTSP transport";rtspLabel.append(rtspText,rtspMode);
    for(const [value,label] of [["auto","Automatic (TCP preferred)"],["tcp","TCP"],["udp","UDP"]]){const option=document.createElement("option");option.value=value;option.textContent=label;rtspMode.append(option);}
    rtspLabel.hidden=!bridge.networkRTSPGrant;
    const dashLabel=document.createElement("label"),dashMode=document.createElement("input"),dashText=document.createElement("span");
    dashMode.type="checkbox";dashText.textContent="Open as MPEG-DASH manifest";dashLabel.append(dashMode,dashText);dashLabel.hidden=!bridge.networkDASHGrant;
    const serverURL=document.createElement("input");serverURL.type="url";serverURL.placeholder="http://192.168.1.10:8200/rootDesc.xml";serverURL.setAttribute("aria-label","Media server description URL");
    const queueLabel=document.createElement("label"),queueOnly=document.createElement("input");
    const queueText=document.createElement("span");queueText.textContent="Add to queue only";
    queueOnly.type="checkbox";queueLabel.append(queueOnly,queueText);
    let generation=0,opening=false;
    const say=value=>{message.textContent=value;window.DKLocale?.apply();};
    const parse=value=>{
      if(typeof value!=="string"||/<!DOCTYPE|<!ENTITY/i.test(value))throw Error("Invalid XML");
      const doc=new DOMParser().parseFromString(value,"application/xml");
      if(doc.getElementsByTagName("parsererror").length)throw Error("Invalid XML");
      return doc;
    };
    const nodes=(root,name)=>Array.from(root.getElementsByTagNameNS("*",name));
    const first=(root,name)=>nodes(root,name)[0]?.textContent?.trim()||"";
    const makeNetworkItem=(grant,name,audio)=>({kind:"network",networkToken:grant.token,networkSource:Object.freeze({networkToken:grant.token}),key:"network:"+grant.token,
      name:String(name||"Network media").slice(0,250),audio,src:grant.src,iptvCompatibleSrc:typeof grant.iptvCompatibleSrc==="string"?grant.iptvCompatibleSrc:"",fastSrc:grant.transport==="virtual"&&typeof grant.fastSrc==="string"?grant.fastSrc:"",networkTransport:grant.transport||"http",
      embeddedSubtitles:[],embeddedAudio:[],embeddedVideo:[],chapters:[],mkvInspection:"not-mkv"});
    bridge.onLiveTvAtscError?.(payload=>{
      const item=current();
      if(!item||item.networkTransport!=="atsc"||item.networkToken!==payload?.token)return;
      const reason=String(payload.reason||"Antenna signal unavailable").replace(/[\x00-\x1f\x7f]/g," ").slice(0,250);
      item.networkError=reason;item.networkRetries=5;
      status(streamSay("Antenna TV: "+reason,"Эфирное ТВ недоступно. Проверьте сигнал или повторите поиск."),false,true);
    });
    bridge.onLiveTvPlay?.(payload=>{
      const grant=payload?.grant;
      if(!grant?.token||!grant?.src)return;
      deferStartup=false;settingsDetails.open=false;
      const item=makeNetworkItem(grant,payload.name||"Live TV",grant.radio===true);
      item.tvFavoriteChannel=payload.channel||null;item.channelArtwork=grant.radio&&radioArtAllowed(grant.radioArtwork)?grant.radioArtwork:typeof payload.artwork==="string"?payload.artwork:"";item.liveChannel=payload.addon!==true;item.radio=grant.radio===true;item.radioStationId=grant.radioStationId||"";item.radioWiki=grant.radioWiki===true;if(grant.transport==="virtual"||grant.radio)item.programme=grant.programme||null;
      const index=state.current<0?state.queue.length:state.current+1;
      state.queue.splice(index,0,item);load(index,true);
      if(item.radioStationId&&!item.radioStationId.startsWith("rb:"))void bridge.virtualTV?.("radio-artwork",item.radioStationId).then(art=>{if(state.queue.includes(item)&&radioArtAllowed(art)&&item.channelArtwork!==art){item.channelArtwork=art;renderQueue();if(current()===item)paintProgramme();}}).catch(()=>{});
      // Channel surfing replaces the last antenna programme in Up Next.
      // Let load() clean up the old stream first, then remove its queue entry.
      if(payload.surf&&index>0&&(state.queue[index-1]?.liveChannel||isLiveRadio(state.queue[index-1]))){
        releaseNetwork(state.queue[index-1]);
        state.queue.splice(index-1,1);state.current--;renderQueue();updateButtons();
      }
    });
    const queuePage=async(serverId,entries)=>{
      if(opening||!entries.length)return;
      opening=true;const epoch=generation,staged=[];
      const valid=()=>dlg.open&&epoch===generation;
      try{
        say("Adding network media to queue…");
        for(const entry of entries){
          if(!valid())return;
          const grant=await bridge.networkGrant(serverId,entry.address);
          staged.push(makeNetworkItem(grant,entry.name,entry.audio));
          if(!valid())return;
        }
        // Publish only after every grant succeeded; partial failures or
        // navigation cancel the entire batch and release staged grants.
        const firstIndex=state.current<0?0:state.current+1;
        state.queue.splice(firstIndex,0,...staged);
        staged.length=0;
        rememberQueueSequence();
        if(state.current<0)load(firstIndex,false);else{renderQueue();updateButtons();}
        settingsDetails.open=false;dlg.close();
      }catch(_){if(valid())say("Cannot add this page to the queue.");}
      finally{
        for(const item of staged)void bridge.networkRelease(item.networkToken).catch(()=>{});
        opening=false;
      }
    };
    // Direct stream opens and imported network playlists share exactly
    // one native grant path. No second decoder, proxy, or network player.
    const grantNetworkSource=(serverId,address,kind)=>kind==="transfer"?bridge.networkTransferGrant(address,document.documentElement.lang):kind==="mms"?bridge.networkMMSGrant(address,document.documentElement.lang):kind==="rist"?bridge.networkRISTGrant(address,document.documentElement.lang):kind==="dash"?bridge.networkDASHGrant(address,document.documentElement.lang):kind==="srt"?bridge.networkSRTGrant(address,document.documentElement.lang):kind==="rtmp"?bridge.networkRTMPGrant(address,document.documentElement.lang):kind==="rtsp"?bridge.networkRTSPGrant(address,document.documentElement.lang,rtspMode.value):kind?bridge.networkDatagramGrant(address):bridge.networkGrant(serverId,address);
    const networkKindFor=address=>{
      const protocol=new URL(address.replace(/^rist:\/\/@/i,"rist://")).protocol;
      if(["ftp:","sftp:","smb:"].includes(protocol))return "transfer";
      if(["mms:","mmst:","mmsh:"].includes(protocol))return "mms";
      if(protocol==="rist:")return "rist";
      if(protocol==="srt:")return "srt";
      if(protocol==="rtmp:"||protocol==="rtmps:")return "rtmp";
      if(protocol==="rtsp:"||protocol==="rtsps:")return "rtsp";
      if(protocol==="udp:"||protocol==="rtp:")return true;
      if(["http:","https:"].includes(protocol)&&/\.mpd(?:$|\?)/i.test(address))return "dash";
      return false;
    };
    const addNetwork=async(serverId,address,name,audio=false,datagram=false)=>{
      if(opening)return;opening=true;const epoch=generation;
      try{
        say("Opening network media…");
        const grant=await grantNetworkSource(serverId,address,datagram);
        if(!dlg.open||epoch!==generation){void bridge.networkRelease(grant.token).catch(()=>{});return;}
        const item=makeNetworkItem(grant,name,audio);if(datagram&&!["dash","mms","transfer"].includes(datagram))item.liveChannel=true;
        // Only remember successfully granted direct sources; never write
        // credentials, passwords, signed URLs or discovered server resources.
        if(!serverId)rememberRecent(address,name,datagram);
        if(queueOnly.checked){
          const insertAt=state.current<0?0:state.current+1;
          state.queue.splice(insertAt,0,item);
          rememberQueueSequence();
          if(state.current<0)load(insertAt,false);else{renderQueue();updateButtons();}
        }
        else{
          const index=state.current<0?state.queue.length:state.current+1;
          state.queue.splice(index,0,item);load(index,true);
        }
        settingsDetails.open=false;dlg.close();
      }catch(_){if(dlg.open&&epoch===generation)say("Cannot open network media.");}
      finally{opening=false;}
    };
    const showServers=async()=>{
      const epoch=++generation;results.replaceChildren();say("Searching for media servers…");
      try{
        const servers=await bridge.networkDiscover();
        if(!dlg.open||epoch!==generation)return;
        say(servers.length?"Choose a media server.":"No DLNA media servers found.");
        for(const server of servers){
          let label;try{label=new URL(server.location).host;}catch(_){continue;}
          const button=makeButton(label,()=>void openServer(server));
          results.append(button);
        }
        // Fetch display names in bounded parallel groups, never delaying
        // the initial clickable addresses.
        const buttons=Array.from(results.children);
        for(let start=0;start<servers.length;start+=3){
          if(!dlg.open||epoch!==generation)break;
          await Promise.all(servers.slice(start,start+3).map(async(server,i)=>{
            try{
              const info=await bridge.networkDescription(server.id);
              const name=first(parse(info.xml),"friendlyName");
              const button=buttons[start+i];
              if(name&&button&&dlg.open&&epoch===generation)button.textContent=name.slice(0,180)+" ("+new URL(server.location).host+")";
            }catch(_){}
          }));
        }
      }catch(_){if(dlg.open&&epoch===generation)say("Network discovery failed.");}
    };
    const openServer=async (server,provided=null)=>{
      const epoch=++generation;results.replaceChildren();say("Reading media server…");
      try{
        const info=provided||await bridge.networkDescription(server.id);
        if(!dlg.open||epoch!==generation)return;
        const description=parse(info.xml);
        const service=nodes(description,"service").find(s=>/^urn:schemas-upnp-org:service:ContentDirectory:[1-4]$/.test(first(s,"serviceType")));
        if(!service)throw Error("ContentDirectory unavailable");
        const base=first(description,"URLBase")||info.location;
        const control=new URL(first(service,"controlURL"),base).href;
        const ctx={id:server.id,control,type:first(service,"serviceType"),base,name:first(description,"friendlyName")||new URL(info.location).host};
        await browse(ctx,[{id:"0",name:ctx.name}],0);
      }catch(_){if(dlg.open&&epoch===generation){say("Cannot read this media server.");results.append(makeButton("Back to servers",()=>void showServers()));}}
    };
    const browse=async(ctx,trail,start,query=null,previousOffsets=[])=>{
      const epoch=++generation;results.replaceChildren();say("Loading media folder…");
      const folder=trail[trail.length-1];
      try{
        const soap=parse(await bridge.networkBrowse(ctx.id,ctx.control,ctx.type,folder.id,start,query));
        const result=first(soap,"Result");
        const doc=parse(result);
        if(!dlg.open||epoch!==generation)return;
        say(folder.name);
        const searchBox=document.createElement("input");searchBox.type="search";searchBox.maxLength=150;
        searchBox.value=query||"";searchBox.placeholder=translate("Search media titles");
        searchBox.setAttribute("aria-label",translate("Search media titles"));
        const search=()=>{const value=searchBox.value.trim();if(value)void browse(ctx,trail,0,value);};
        searchBox.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();search();}});
        results.append(searchBox,makeButton("Search media titles",search));
        if(query!==null)results.append(makeButton("Clear search",()=>void browse(ctx,trail,0)));
        results.append(makeButton(trail.length>1?"Parent folder":"Back to servers",()=>trail.length>1?void browse(ctx,trail.slice(0,-1),0):void showServers()));
        const page=[],seenAddresses=new Set();
        for(const element of Array.from(doc.documentElement.children).slice(0,100)){
          const id=element.getAttribute("id"),name=first(element,"title").slice(0,250)||translate("Untitled");
          if(element.localName==="container"&&id!==null){
            results.append(makeButton("▸ "+name,()=>void browse(ctx,[...trail,{id,name}],0)));continue;
          }
          if(element.localName!=="item")continue;
          const cls=first(element,"class");
          if(!/^object\.item\.(videoItem|audioItem)/i.test(cls))continue;
          // DLNA items may offer several renditions. Prefer a resource
          // Chromium reports as playable, never cross the server host.
          const resources=nodes(element,"res").flatMap(r=>{
            const match=/^http-get:[^:]*:((?:video\/|audio\/|application\/octet-stream)[^:]*):/i.exec(r.getAttribute("protocolInfo")||"");
            if(!match||!r.textContent.trim())return [];
            try{
              const url=new URL(r.textContent.trim(),ctx.base);
              if(!["http:","https:"].includes(url.protocol)||url.hostname!==new URL(ctx.control).hostname||url.username||url.password||url.hash)return [];
              const support=media.canPlayType(match[1]);
              return [{address:url.href,rank:support==="probably"?2:support==="maybe"?1:0}];
            }catch(_){return [];}
          }).sort((a,b)=>b.rank-a.rank);
          if(!resources.length)continue;
          const address=resources[0].address,audio=/audioItem/i.test(cls);
          if(!seenAddresses.has(address)){page.push({address,name,audio});seenAddresses.add(address);}
          results.append(makeButton("▶ "+name,()=>void addNetwork(ctx.id,address,name,audio)));
        }
        if(page.length)results.prepend(makeButton("Add this page to queue",()=>void queuePage(ctx.id,page)));
        const count=Number(first(soap,"NumberReturned")),total=Number(first(soap,"TotalMatches"));
        if(start>0)results.append(makeButton("Previous page",()=>void browse(ctx,trail,previousOffsets.at(-1)??0,query,previousOffsets.slice(0,-1))));
        if(Number.isInteger(count)&&count>0&&count<=100&&Number.isFinite(total)&&start+count<total)results.append(makeButton("Next page",()=>void browse(ctx,trail,start+count,query,[...previousOffsets,start])));
      }catch(_){if(dlg.open&&epoch===generation){say(query===null?"Cannot read this media folder.":"This server could not search media titles.");if(query!==null)results.append(makeButton("Clear search",()=>void browse(ctx,trail,0)));results.append(makeButton("Back to servers",()=>void showServers()));}}
    };
    const direct=makeButton("Open network URL",()=>{
      try{
        const value=url.value.trim();
        if(bridge.networkDASHGrant&&/^https?:\/\//i.test(value)){
          const address=new URL(value);
          if(dashMode.checked||/\.mpd$/i.test(address.pathname)){url.value="";void addNetwork(null,address.href,address.host+" · DASH",false,"dash");return;}
        }
        if(/^nfs:\/\//i.test(value)){say("NFS: open the file from a mounted share using Browse mounted share.");return;}
        if(/^(ftp|sftp|smb):\/\//i.test(value)){
          if(!bridge.networkTransferGrant)throw Error("Remote files unavailable");
          const address=new URL(value),name=decodeURIComponent(address.pathname.split("/").filter(Boolean).pop()||address.host);url.value="";
          void addNetwork(null,address.href,name,/\.(mp3|flac|wav|m4a|aac|opus|ogg|aiff|wv)$/i.test(name),"transfer");return;
        }
        if(/^mms[th]?:\/\//i.test(value)){
          if(!bridge.networkMMSGrant)throw Error("MMS unavailable");
          const address=new URL(value);url.value="";
          void addNetwork(null,address.href,address.host+" · MMS",false,"mms");return;
        }
        if(/^rist:\/\//i.test(value)){
          if(!bridge.networkRISTGrant)throw Error("RIST unavailable");
          const address=new URL(value.replace(/^rist:\/\/@/i,"rist://"));url.value="";
          void addNetwork(null,value,address.host+" · RIST",false,"rist");return;
        }
        if(/^srt:\/\//i.test(value)){
          if(!bridge.networkSRTGrant)throw Error("SRT unavailable");
          const address=new URL(value);url.value="";
          void addNetwork(null,address.href,address.host+" · SRT",false,"srt");return;
        }
        if(/^rtmps?:\/\//i.test(value)){
          if(!bridge.networkRTMPGrant)throw Error("RTMP unavailable");
          const address=new URL(value);url.value="";
          void addNetwork(null,address.href,address.hostname+" · "+address.protocol.slice(0,-1).toUpperCase(),false,"rtmp");return;
        }
        if(/^rtsps?:\/\//i.test(value)){
          if(!bridge.networkRTSPGrant)throw Error("RTSP unavailable");
          const address=new URL(value);
          url.value="";
          void addNetwork(null,address.href,address.hostname+" · "+address.protocol.slice(0,-1).toUpperCase(),false,"rtsp");return;
        }
        if(/^(udp|rtp):\/\//i.test(value)){
          if(!bridge.networkDatagramGrant)throw Error("Receiver unavailable");
          void addNetwork(null,value,value.slice(0,100),false,true);return;
        }
        const address=new URL(value);
        if(!["http:","https:"].includes(address.protocol)||address.username||address.password||address.hash)throw Error("Unsupported address");
        const name=decodeURIComponent(address.pathname.split("/").filter(Boolean).pop()||address.host);
        void addNetwork(null,address.href,name,/\.(mp3|flac|wav|m4a|aac|opus|ogg)$/i.test(name));
      }catch(_){say("Enter a valid network media URL.");}
    });
    // VLC-style recent media and saved network locations live within
    // the existing Network Media window. They only reuse the original
    // validated native-grant path; no second network client or player.
    const sourceLabel=document.createElement("input");
    sourceLabel.type="text";sourceLabel.maxLength=100;
    sourceLabel.placeholder="Name for saved source (optional)";
    sourceLabel.setAttribute("aria-label","Saved network source name");
    const saveSource=makeButton("Save network address",()=>{
      if(!networkSources){say("Saved sources are unavailable.");return;}
      try{
        const entry=networkSources.source(url.value.trim(),sourceLabel.value.trim(),{
          rtspMode:rtspMode.value,dash:dashMode.checked
        });
        savedSources=networkSources.add(savedSources,entry,24);
        write(savedSourceKey,savedSources);renderSources();sourceLabel.value="";
        say("Network address saved. Select it below to open later.");
      }catch(_){
        say("Cannot save this address. Links containing credentials must be entered when needed.");
      }
    });
    const favoritesTitle=document.createElement("strong");
    favoritesTitle.textContent="Saved network sources";
    const favorites=document.createElement("div");favorites.className="dk-network-source-list";
    const recentTitle=document.createElement("strong");
    recentTitle.textContent="Recently opened network sources";
    const recent=document.createElement("div");recent.className="dk-network-source-list";
    const clearRecent=makeButton("Clear recent",()=>{
      recentSources=[];write(recentSourceKey,[]);renderSources();
      say("Recent network sources cleared.");
    });
    const sourceGroup=document.createElement("div");
    sourceGroup.className="dk-network-source-group";
    sourceGroup.append(sourceLabel,saveSource,favoritesTitle,favorites,
      recentTitle,recent,clearRecent);
    function renderSources(){
      if(!networkSources)return;
      const paint=(container,rows,kind)=>{
        container.replaceChildren();
        for(const row of rows){
          const line=document.createElement("div");line.className="dk-network-source-row";
          const name=document.createElement("span");name.className="dk-network-source-name";
          name.textContent=row.label;name.title=row.address;
          const play=makeButton("Open",()=>{
            url.value=row.address;rtspMode.value=row.rtspMode;
            dashMode.checked=row.dash;direct.click();
          });
          play.setAttribute("aria-label","Open "+row.label);
          const remove=makeButton("Remove",()=>{
            if(kind==="saved"){
              savedSources=networkSources.remove(savedSources,row,24);
              write(savedSourceKey,savedSources);
            }else{
              recentSources=networkSources.remove(recentSources,row,12);
              write(recentSourceKey,recentSources);
            }
            renderSources();
          });
          remove.setAttribute("aria-label","Remove "+row.label);
          line.append(name,play,remove);container.append(line);
        }
      };
      paint(favorites,savedSources,"saved");paint(recent,recentSources,"recent");
      favoritesTitle.hidden=favorites.hidden=!savedSources.length;
      recentTitle.hidden=recent.hidden=clearRecent.hidden=!recentSources.length;
    }
    function rememberRecent(address,name,transport){
      if(!networkSources)return;
      try{
        const entry=networkSources.source(address,name,{
          rtspMode:rtspMode.value,dash:transport==="dash"
        });
        recentSources=networkSources.add(recentSources,entry,12);
        write(recentSourceKey,recentSources);renderSources();
      }catch(_){/* Sensitive URLs stay playable but are never persisted. */}
    }
    renderSources();
    const manual=makeButton("Connect to media server",async()=>{
      if(!bridge.networkRegister)return;
      const epoch=++generation;results.replaceChildren();say("Reading media server…");
      try{
        const server=await bridge.networkRegister(serverURL.value.trim());
        if(dlg.open&&epoch===generation)await openServer(server,server);
      }catch(_){if(dlg.open&&epoch===generation)say("Cannot read this media server.");}
    });
    const discover=makeButton("Find DLNA servers",()=>void showServers());
    const close=makeButton("Close",()=>dlg.close());
    dlg.append(heading,note,discover);
    if(bridge.networkSAPDiscover){
      const sapButton=makeButton("Find multicast streams (SAP)",async()=>{
        if(opening||sapButton.disabled)return;
        const epoch=++generation;results.replaceChildren();sapButton.disabled=true;say("Listening for multicast announcements…");
        try{
          const rows=await bridge.networkSAPDiscover();
          if(!dlg.open||epoch!==generation)return;
          say(rows.length?"Choose a multicast stream.":"No compatible announcements received. Try again if your network advertises streams infrequently.");
          for(const row of rows){
            const button=makeButton(row.name+" · "+row.address,()=>void addNetwork(null,row.address,row.name,false,true));
            results.append(button);
          }
        }catch(_){if(dlg.open&&epoch===generation)say("Multicast discovery failed.");}
        finally{sapButton.disabled=false;}
      });
      dlg.append(sapButton);
    }
    if(bridge.networkSDPSession){
      const sessionFile=document.createElement("input");
      sessionFile.type="file";sessionFile.accept=".sdp,application/sdp,text/plain";
      sessionFile.hidden=true;sessionFile.setAttribute("aria-label","Choose SDP session file");
      const chooseSession=makeButton("Open SDP session file",()=>{if(!opening)sessionFile.click();});
      sessionFile.addEventListener("change",async()=>{
        const file=sessionFile.files?.[0];sessionFile.value="";
        if(!file||opening)return;
        if(file.size>8000){say("SDP session file is too large.");return;}
        const epoch=generation;chooseSession.disabled=true;
        try{
          const text=await file.text();
          const session=await bridge.networkSDPSession(text);
          if(!dlg.open||epoch!==generation)return;
          if(!session){say("This SDP does not describe a supported RTP/MPEG-TS multicast session.");return;}
          void addNetwork(null,session.address,session.name,false,true);
        }catch(_){if(dlg.open&&epoch===generation)say("Cannot read the SDP session file.");}
        finally{chooseSession.disabled=false;}
      });
      dlg.append(chooseSession,sessionFile);
    }
    // Import user-chosen network playlists directly into the existing Up
    // Next queue. URLs are validated by the local parser AND by native grants.
    // Files are never fetched remotely, and playlists are never autoloaded.
    if(window.DKNetworkPlaylist){
      const playlistPicker=document.createElement("input");
      playlistPicker.type="file";playlistPicker.hidden=true;
      playlistPicker.accept=".m3u,.m3u8,.pls,.xspf,.asx,.wpl";
      playlistPicker.setAttribute("aria-label","Choose a network playlist");
      const choosePlaylist=makeButton("Import network playlist…",()=>{
        if(!opening)playlistPicker.click();
      });
      playlistPicker.addEventListener("change",async()=>{
        const file=playlistPicker.files?.[0];playlistPicker.value="";
        if(!file||opening)return;
        if(file.size>window.DKNetworkPlaylist.MAX_BYTES){
          say("Network playlist is too large (256 KiB maximum).");return;
        }
        const epoch=generation,staged=[];let skipped=0;
        opening=true;choosePlaylist.disabled=true;
        const valid=()=>dlg.open&&epoch===generation;
        try{
          const rows=window.DKNetworkPlaylist.parse(await file.text(),file.name);
          if(!valid())return;
          for(let index=0;index<rows.length;index++){
            if(!valid())return;
            const row=rows[index],kind=networkKindFor(row.address);
            say("Connecting to playlist streams… "+(index+1)+" / "+rows.length);
            try{
              const grant=await grantNetworkSource(null,row.address,kind);
              if(!grant?.token||!grant?.src)throw Error("No playable network grant");
              const item=makeNetworkItem(grant,row.label,false);
              if(kind&&!["dash","mms","transfer"].includes(kind))item.liveChannel=true;
              staged.push(item);
            }catch(_){skipped++;}
          }
          if(!valid())return;
          if(!staged.length)throw Error("No supported sources could be opened");
          const at=state.current<0?0:state.current+1;
          const incoming=staged.splice(0);
          state.queue.splice(at,0,...incoming);
          rememberQueueSequence();
          if(queueOnly.checked&&state.current>=0){
            renderQueue();updateButtons();
          }else load(at,!queueOnly.checked);
          settingsDetails.open=false;dlg.close();
          status("Imported "+incoming.length+" network streams to Up Next"+
            (skipped?" ("+skipped+" unavailable).":"."),true);
        }catch(error){
          if(valid())say("Network playlist not imported: "+String(error?.message||"Unsupported sources").slice(0,150));
        }finally{
          for(const item of staged)void bridge.networkRelease(item.networkToken).catch(()=>{});
          opening=false;choosePlaylist.disabled=false;
        }
      });
      dlg.append(choosePlaylist,playlistPicker);
    }
    if(bridge.networkRegister)dlg.append(serverURL,manual);
    const mounted=makeButton("Browse mounted share (SMB / NFS)",()=>{
      if(opening)return;
      const mode=queueOnly.checked?"queue":"open";settingsDetails.open=false;dlg.close();void openLocalFiles(mode);
    });
    dlg.append(url,rtspLabel,dashLabel,direct,mounted,queueLabel,sourceGroup,message,results,close);
    document.body.append(dlg);
    const open=()=>{if(!dlg.open){results.replaceChildren();say("");renderSources();dlg.showModal();window.DKLocale?.apply();}};
    dlg.addEventListener("close",()=>{generation++;results.replaceChildren();});
    const openNetworkButton=makeButton("Network media…",open);openNetworkButton.id="dkOpenNetwork";byId("openEmpty").after(openNetworkButton);
    const section=document.createElement("section");section.className="player-settings-section dk-picture-settings";
    section.id="networkSettings";
    section.append(makeButton("Network media…",open));
    if(bridge.networkRenderers&&bridge.castStart&&bridge.castControl){
      const cast=document.createElement("dialog");cast.className="dk-dvd-dialog dk-network-dialog";
      const pair=(en,ru)=>window.DKLocale?.pair(en,ru)||en;
      const title=document.createElement("strong"),status=document.createElement("p"),list=document.createElement("div");
      status.setAttribute("role","status");list.className="dk-network-results";
      let revision=0,busy=false,connected=false;
      const buttons=[];
      const qualityLabel=document.createElement("label"),qualityText=document.createElement("span"),quality=document.createElement("select");
      qualityLabel.append(qualityText,quality);
      for(const [value,en,ru] of [["auto","Automatic","Автоматически"],["1080","1080p","1080p"],["720","720p","720p"],["480","480p","480p"]]){const option=document.createElement("option");option.value=value;option.dataset.en=en;option.dataset.ru=ru;option.textContent=pair(en,ru);quality.append(option);}
      const info=document.createElement("p");info.className="helper";
      const remoteTime=document.createElement("p"),remoteSeek=document.createElement("input");remoteTime.className="helper";remoteSeek.type="range";remoteSeek.min="0";remoteSeek.max="0";remoteSeek.step="1";remoteSeek.hidden=true;let dragging=false;const timeText=value=>Number.isFinite(value)?[Math.floor(value/3600),Math.floor(value/60)%60,Math.floor(value)%60].map(n=>String(n).padStart(2,"0")).join(":"):"--:--";
      const renderStatus=result=>{connected=result.connected;remoteSeek.hidden=!result.seekable;remoteSeek.disabled=busy||!result.seekable;remoteSeek.setAttribute("aria-label",pair("Receiver playback position","Позиция воспроизведения приёмника"));if(!dragging&&result.seekable){remoteSeek.max=String(Math.max(0,Math.floor(result.duration)-1));remoteSeek.value=String(Math.max(0,Math.min(Number(remoteSeek.max),Math.floor(result.position||0))));}const transport={PLAYING:["Playing","Воспроизведение"],PAUSED_PLAYBACK:["Paused","Пауза"],STOPPED:["Stopped","Остановлено"],TRANSITIONING:["Loading","Загрузка"],NO_MEDIA_PRESENT:["No media","Нет медиа"]}[result.transport];remoteTime.textContent=connected?(result.reachable===false?pair("Receiver status unavailable","Состояние приёмника недоступно"):(transport?pair(...transport)+" · ":"")+timeText(result.position)+" / "+timeText(result.duration)):"";info.textContent=result.mode==="convert"?pair("Compatible H.264/AAC stream · seeking unavailable","Совместимый поток H.264/AAC · перемотка недоступна"):result.mode==="prepared"?"Prepared compatible MP4 · seekable":result.mode==="direct"?pair("Original file · direct playback","Исходный файл · прямое воспроизведение"):"";if(result.failure==="encoder")status.textContent=pair("Conversion failed. Disconnect and try a lower quality.","Преобразование не удалось. Отключите устройство и выберите качество ниже.");};
      let poll=null;
      const setBusy=value=>{busy=value;scan.disabled=value;quality.disabled=value||connected;remoteSeek.disabled=value||remoteSeek.hidden;for(const b of buttons)b.disabled=value||!connected;for(const b of list.querySelectorAll("button"))b.disabled=value||connected;};
      const control=async(action,value)=>{if(busy)return;setBusy(true);try{const result=await bridge.castControl(action,value);renderStatus(result);status.textContent=connected?pair("Playback command accepted.","Команда воспроизведения принята."):pair("Disconnected.","Устройство отключено.");}catch(_){status.textContent=pair("Playback command failed.","Не удалось выполнить команду.");try{connected=(await bridge.castControl("status")).connected;}catch(_){}}finally{setBusy(false);}};
      const scan=makeButton("",async()=>{
        if(busy)return;const epoch=++revision;setBusy(true);list.replaceChildren();status.textContent=pair("Searching for playback devices…","Поиск устройств воспроизведения…");
        try{
          const rows=await bridge.networkRenderers();
          if(!cast.open||epoch!==revision)return;
          for(const row of rows){try{const google=row.kind==="googlecast";const name=google?row.name:first(parse(row.xml),"friendlyName")||pair("Media renderer","Медиапроигрыватель");const line=makeButton(String(name||"Google Cast").slice(0,180)+" · "+(google?row.host+" · Chromecast":new URL(row.location).host+" · DLNA"),async()=>{
            if(busy||connected)return;const item=current();if(!item?.file||item.file.dvdToken||item.kind==="network"){status.textContent=pair("Open a local media file first.","Сначала откройте локальный медиафайл.");return;}
            if(google&&!window.confirm(pair("Connect to this Google Cast device on your trusted home network? Device identity is not authenticated in this experimental sender. Google’s receiver app may require internet access.","Подключиться к устройству Google Cast в доверенной домашней сети? В экспериментальной версии подлинность устройства не проверяется. Приложению приёмника может потребоваться интернет.")))return;
            setBusy(true);status.textContent=google?"Connecting or preparing a compatible temporary MP4. Larger files may take longer.":"Connecting to playback device…";
            try{let result;try{result=await bridge.castStart(row.id,item.file,quality.value);}catch(error){if(!/selected local file/i.test(String(error?.message||error)))throw error;const recovered=await codecSource(item.file);if(recovered===item.file||current()!==item)throw error;result=await bridge.castStart(row.id,recovered,quality.value);}status.textContent=pair("Playback requested on device. Check the television.","Воспроизведение запрошено. Проверьте телевизор.");renderStatus(result);}
            catch(error){status.textContent=/Cast preparation cancelled/i.test(String(error?.message||error))?"Casting cancelled.":/Cast HDR colour metadata unavailable|HDR conversion filters unavailable/i.test(String(error?.message||error))?"HDR conversion unavailable: check source colour metadata and bundled decoder filters.":/Google Cast requires/i.test(String(error?.message||error))?pair("Google Cast currently requires compatible H.264/AAC MP4 or MP3 in Automatic quality.","Для передачи Google Cast пока необходим совместимый MP4 с H.264/AAC или MP3 в автоматическом режиме."):/encoder unavailable|inspection unavailable/i.test(String(error?.message||error))?pair("Bundled decoder or compatible encoder unavailable.","Встроенный декодер или совместимый кодировщик недоступен."):pair("Casting failed. Check device and file compatibility.","Передача не удалась. Проверьте совместимость устройства и файла.");}
            finally{setBusy(false);}
          });list.append(line);}catch(_){}}
          status.textContent=list.children.length?pair("Choose a device to play the current local file from the beginning.","Выберите устройство для воспроизведения текущего файла с начала."):pair("No compatible DLNA or Google Cast devices found.","Совместимые устройства DLNA или Google Cast не найдены.");
        }catch(_){if(cast.open&&epoch===revision)status.textContent=pair("Device discovery failed.","Не удалось найти устройства.");}
        finally{setBusy(false);}
      });
      for(const [action,en,ru] of [["play","Play","Воспроизвести"],["pause","Pause","Пауза"],["stop","Stop","Стоп"],["disconnect","Disconnect","Отключить"]]){const b=makeButton(pair(en,ru),()=>void control(action));b.dataset.castEn=en;b.dataset.castRu=ru;buttons.push(b);}
      remoteSeek.addEventListener("input",()=>{dragging=true;remoteTime.textContent=timeText(Number(remoteSeek.value));});remoteSeek.addEventListener("change",()=>{dragging=false;void control("seek",Number(remoteSeek.value));});remoteSeek.addEventListener("blur",()=>{dragging=false;});
      const cancelPreparation=makeButton("Cancel connection / conversion",async()=>{try{const r=await bridge.castControl("status");if(r.preparing){await bridge.castControl("cancel-preparation");status.textContent="Cancelling casting…";}else status.textContent="No casting setup is currently running.";}catch(_){status.textContent="Could not cancel casting.";}});cancelPreparation.hidden=true;
      const closeCast=makeButton("",()=>{if(!busy)cast.close();});
      cast.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
      cast.append(title,qualityLabel,info,remoteTime,remoteSeek,scan,status,list,...buttons,cancelPreparation,closeCast);document.body.append(cast);
      cast.addEventListener("close",()=>{revision++;clearInterval(poll);poll=null;});
      const showCast=()=>{if(cast.open)return;title.textContent=pair("Playback devices","Устройства воспроизведения");scan.textContent=pair("Find devices","Найти устройства");closeCast.textContent=pair("Close","Закрыть");qualityText.textContent=pair("Casting quality","Качество передачи");for(const o of quality.options)o.textContent=pair(o.dataset.en,o.dataset.ru);info.textContent="";status.textContent="";list.replaceChildren();for(const b of buttons)b.textContent=pair(b.dataset.castEn,b.dataset.castRu);cast.showModal();setBusy(true);void bridge.castControl("status").then(result=>{if(result.connected)status.textContent=pair("Playback device connected.","Устройство воспроизведения подключено.");renderStatus(result);}).catch(()=>{connected=false;}).finally(()=>setBusy(false));poll=setInterval(async()=>{if(!cast.open)return;try{const result=await bridge.castControl("status");if(!cast.open)return;cancelPreparation.hidden=!result.preparing;if(busy)return;renderStatus(result);setBusy(false);}catch(_){}},1000);};
      const button=makeButton("Playback devices",showCast);button.id="dkPlaybackDevices";section.append(button);
      const localize=()=>{button.textContent=pair("Playback devices","Устройства воспроизведения");};localize();byId("languageSelect")?.addEventListener("change",()=>queueMicrotask(localize));
    }
    if(rawCodecBridge?.broadcastStart){
      const dialog=document.createElement("dialog");dialog.className="dk-dvd-dialog dk-network-dialog";
      const title=document.createElement("strong");title.textContent="Stream output";
      const note=document.createElement("p");note.className="helper";note.textContent="Send the selected local file to another player. Streaming runs independently of local playback.";
      const source=document.createElement("p");source.className="helper";
      const protocol=document.createElement("select");for(const [key,text] of [["udp","UDP (MPEG-TS)"],["rtp","RTP (MPEG-TS)"],["http","HTTP (MPEG-TS)"],["rtsp","RTSP"]]){const option=document.createElement("option");option.value=key;option.textContent=text;protocol.append(option);}
      const host=document.createElement("input");host.type="text";host.placeholder="192.168.1.20";
      const port=document.createElement("input");port.type="number";port.min="1";port.max="65535";port.value="1234";
      const from=document.createElement("select");for(const [key,text] of [["begin","From beginning"],["position","From current position"]]){const option=document.createElement("option");option.value=key;option.textContent=text;from.append(option);}
      const field=(text,node)=>{const label=document.createElement("label");label.append(document.createTextNode(text),node);return label;};
      const hostLabel=document.createElement("label"),hostText=document.createElement("span");hostLabel.append(hostText,host);
      const portLabel=document.createElement("label"),portText=document.createElement("span");portLabel.append(portText,port);
      const route=document.createElement("input");route.type="text";route.value="/kinehall";route.maxLength=128;
      const routeLabel=field(streamSay("RTSP publishing path","Путь публикации RTSP"),route);
      const stats=document.createElement("p");stats.className="helper";
      const profileKey="dk-kinehall.broadcast.profiles.v1",profiles=document.createElement("select"),profileName=document.createElement("input");
      profileName.type="text";profileName.maxLength=64;profileName.placeholder=streamSay("Profile name","Название профиля");
      let saved=[];try{const rows=JSON.parse(localStorage.getItem(profileKey)||"[]");if(Array.isArray(rows))saved=rows.filter(x=>x&&typeof x.name==="string"&&["udp","rtp","http","rtsp"].includes(x.protocol)&&typeof x.host==="string"&&Number.isInteger(x.port)&&x.port>0&&x.port<=65535).slice(0,20);}catch(_){}
      const renderProfiles=()=>{const chosen=profiles.value;profiles.replaceChildren();const empty=document.createElement("option");empty.value="";empty.textContent=streamSay("Saved profiles","Сохранённые профили");profiles.append(empty);saved.forEach((p,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=p.name;profiles.append(o);});if([...profiles.options].some(o=>o.value===chosen))profiles.value=chosen;};
      const persistProfiles=()=>{try{localStorage.setItem(profileKey,JSON.stringify(saved));}catch(_){}renderProfiles();};
      const saveProfile=makeButton(streamSay("Save profile","Сохранить профиль"),()=>{const name=profileName.value.trim().slice(0,64);if(!name||!port.checkValidity()||!port.value)return;const p={name,protocol:protocol.value,host:host.value.trim().slice(0,64),port:Number(port.value),route:route.value.slice(0,128),from:from.value};const index=saved.findIndex(x=>x.name===name);if(index>=0)saved[index]=p;else if(saved.length<20)saved.push(p);persistProfiles();profiles.value=String(saved.findIndex(x=>x.name===name));render();});
      const deleteProfile=makeButton(streamSay("Delete profile","Удалить профиль"),()=>{if(profiles.value==="")return;saved.splice(Number(profiles.value),1);profiles.value="";persistProfiles();profileName.value="";render();});
      profiles.addEventListener("change",()=>{if(profiles.value==="")return;const p=saved[Number(profiles.value)];if(!p||busy)return;profileName.value=p.name;protocol.value=p.protocol;host.value=p.host;port.value=String(p.port);route.value=p.route||"/kinehall";from.value=p.from==="position"?"position":"begin";render();});
      renderProfiles();
      const message=document.createElement("p");message.className="helper";message.setAttribute("role","status");
      const receive=document.createElement("input");receive.readOnly=true;receive.hidden=true;receive.setAttribute("aria-label","Receiver address");
      let busy=false,report={phase:"idle"},timer=null,revision=0;
      const selected=()=>{const item=current();return item?.file&&!item.file.dvdToken&&item.kind!=="network"?item:null;};
      const active=()=>["starting","waiting","sending","stopping"].includes(report.phase);
      const phases={idle:["Not streaming","Передача выключена"],starting:["Starting stream…","Запуск потока…"],waiting:["Waiting for receiver…","Ожидание приёмника…"],sending:["Sending stream","Передача потока"],stopping:["Stopping…","Остановка…"],stopped:["Stream stopped","Поток остановлен"],finished:["Stream finished","Передача завершена"],error:["Stream failed","Ошибка передачи"]};
      const render=()=>{
        source.textContent=selected()?.name||streamSay("Open a local media file first.","Сначала откройте локальный медиафайл.");
        start.disabled=busy||active()||!selected();stop.disabled=busy||!["starting","waiting","sending"].includes(report.phase);
        const httpMode=protocol.value==="http",rtspMode=protocol.value==="rtsp";routeLabel.hidden=!rtspMode;hostText.textContent=httpMode?streamSay("Local IPv4 address (optional)","Локальный адрес IPv4 (необязательно)"):streamSay("Destination IPv4 address","Адрес назначения");host.placeholder=httpMode?streamSay("Automatic","Автоматически"):"192.168.1.20";if(rtspMode)hostText.textContent=streamSay("RTSP server IPv4 address","Адрес IPv4 сервера RTSP");portText.textContent=httpMode?streamSay("Listening port","Порт прослушивания"):streamSay("Destination port","Порт назначения");receiverNote.textContent=httpMode?streamSay("Open the HTTP receiver address in a compatible player. Up to four receivers; reconnect to restart.","Откройте адрес HTTP в совместимом проигрывателе. До четырёх приёмников; переподключение для повторного запуска."):streamSay("Open the receiver address on the destination device. Transmission does not confirm that a receiver is listening.","Откройте адрес приёмника на устройстве назначения. Передача не подтверждает наличие принимающего устройства.");
        if(rtspMode)receiverNote.textContent=streamSay("Publish to an existing RTSP server that accepts TCP publishing; this does not create an RTSP server.","Публикация на существующем сервере RTSP с поддержкой TCP; новый сервер RTSP не создаётся.");
        for(const node of [protocol,host,port,from,route,profiles,profileName,saveProfile,deleteProfile])node.disabled=busy;
        stats.hidden=report.protocol!=="http"||!active();stats.textContent=streamSay("Receivers","Приёмники")+": "+(report.connections||0)+"/4 · "+streamSay("Connections","Подключения")+": "+(report.totalConnections||0)+" · "+((report.bytes||0)/1048576).toFixed(1)+streamSay(" MiB sent"," МиБ передано")+" · "+streamSay("Failures","Ошибки")+": "+(report.failures||0);
        const label=phases[report.phase]||phases.error;
        message.textContent=streamSay(...label)+(report.phase==="sending"?" · "+Math.floor(report.seconds||0)+streamSay(" s sent"," с передано"):"");
        receive.hidden=!report.receiver||!active();receive.value=report.receiver||"";
      };
      const refresh=async()=>{if(busy)return;const request=revision;try{const value=await rawCodecBridge.broadcastStatus();if(request===revision&&!busy){report=value;render();}}catch(_){}};
      const start=makeButton("Start stream",async()=>{
        const item=selected();if(!item||busy||active())return;
        if((protocol.value!=="http"&&!host.value.trim())||!port.value||!port.checkValidity()||protocol.value==="rtp"&&Number(port.value)%2){message.textContent=streamSay("Enter a destination address and valid port. RTP needs an even port.","Введите адрес и допустимый порт. Для РТП нужен чётный порт.");return;}
        busy=true;revision++;render();
        try{report=await localCodecBridge.broadcastStart(item.file,{protocol:protocol.value,host:host.value,port:Number(port.value),route:route.value,offset:from.value==="position"?playbackSeconds():0,audioIndex:item.codecAudioIndex||0});}
        catch(_){report={phase:"error"};}
        finally{busy=false;render();}
      });
      const stop=makeButton("Stop stream",async()=>{if(busy)return;busy=true;revision++;render();try{report=await rawCodecBridge.broadcastStop();}catch(_){}finally{busy=false;render();}});
      const manager=document.createElement("section"),managerTitle=document.createElement("strong"),channelName=document.createElement("input"),startAt=document.createElement("input"),stopAt=document.createElement("input"),repeat=document.createElement("select"),channelList=document.createElement("div"),channelNote=document.createElement("p"),channelMessage=document.createElement("p");
      managerTitle.textContent=streamSay("Broadcast manager","Управление трансляциями");
      const useQueue=document.createElement("input");useQueue.type="checkbox";
      const queueLabel=field(streamSay("Broadcast current item and following queue","Транслировать текущий файл и следующие файлы очереди"),useQueue);
      const queueInfo=document.createElement("p");queueInfo.className="helper";
      const playlistItems=()=>state.queue.slice(Math.max(0,state.current));
      const updatePlaylistInfo=()=>{
        const items=selected()?playlistItems():[];
        useQueue.disabled=items.length<2;
        if(useQueue.disabled)useQueue.checked=false;
        queueInfo.textContent=useQueue.checked?items.length+streamSay(" local files, in queue order."," локальных файлов в порядке очереди."):"";
      };
      useQueue.addEventListener("change",updatePlaylistInfo);
      protocol.addEventListener("change",updatePlaylistInfo);
      channelName.type="text";channelName.maxLength=64;startAt.type=stopAt.type="datetime-local";
      for(const [value,en,ru] of [["0","Once","Однократно"],["1","Daily","Ежедневно"],["7","Weekly","Еженедельно"]]){const option=document.createElement("option");option.value=value;option.textContent=streamSay(en,ru);repeat.append(option);}channelNote.className=channelMessage.className="helper";
      channelNote.textContent=streamSay("Use the output settings above to create independent channels. Leave the start empty for immediate streaming. Broadcasts continue after closing Kinehall. Reopen the manager to stop them.","Используйте параметры выше для создания независимых каналов. Пустое время начала означает немедленный запуск. Трансляции продолжаются после закрытия Кинехолла. Чтобы остановить их, снова откройте управление.");
      channelMessage.setAttribute("role","status");
      channelList.style.display="grid";channelList.style.gap="8px";
      let channels=[],channelBusy=false,channelEpoch=0;
      const channelActive=row=>!!row.repeatDays||["scheduled","starting","waiting","sending","stopping"].includes(row.phase);
      const channelPhases={...phases,scheduled:["Scheduled","По расписанию"]};
      const paintChannels=()=>{
        updatePlaylistInfo();channelList.replaceChildren();
        for(const row of channels){
          const card=document.createElement("div"),heading=document.createElement("strong"),detail=document.createElement("p"),address=document.createElement("input");
          card.style.border="1px solid #647fa9";card.style.borderRadius="8px";card.style.padding="8px";
          heading.textContent=row.name+" · "+streamSay(...(channelPhases[row.phase]||channelPhases.error));
          detail.className="helper";detail.textContent=row.source+" · "+String(row.protocol).toUpperCase()+" · "+Math.floor(row.seconds||0)+streamSay(" s sent"," с передано");if(row.playlistCount>1)detail.textContent+=" · "+streamSay(row.protocol==="http"?"Furthest item":"Item",row.protocol==="http"?"Последний достигнутый файл":"Файл")+" "+row.playlistIndex+"/"+row.playlistCount;
          if(row.startAt)detail.textContent+=" · "+streamSay("Start","Начало")+": "+new Date(row.startAt).toLocaleString(document.documentElement.lang||"en");
          if(row.stopAt)detail.textContent+=" · "+streamSay("Stop","Окончание")+": "+new Date(row.stopAt).toLocaleString(document.documentElement.lang||"en");
          if(row.repeatDays)detail.textContent+=" · "+(row.repeatDays===1?streamSay("Daily","Ежедневно"):streamSay("Weekly","Еженедельно"));
          if(row.protocol==="http")detail.textContent+=" · "+streamSay("Receivers","Приёмники")+": "+row.connections+" · "+((row.bytes||0)/1048576).toFixed(1)+streamSay(" MiB sent"," МиБ передано");
          address.readOnly=true;address.value=row.receiver||"";address.setAttribute("aria-label",streamSay("Receiver address","Адрес приёмника"));
          const action=channelActive(row)?"stop":"remove",control=makeButton(action==="stop"?streamSay("Stop channel","Остановить канал"):streamSay("Remove channel","Удалить канал"),async()=>{
            if(channelBusy)return;channelBusy=true;channelEpoch++;try{channels=await rawCodecBridge.broadcastChannelAction(row.id,action);channelMessage.textContent="";}catch(_){channelMessage.textContent=streamSay("Channel command failed.","Не удалось выполнить команду канала.");}finally{channelBusy=false;paintChannels();}
          });
          control.disabled=channelBusy||row.phase==="stopping";card.append(heading,detail,address,control);channelList.append(card);
        }
        if(!channels.length){const empty=document.createElement("p");empty.className="helper";empty.textContent=streamSay("No broadcast channels.","Нет каналов трансляции.");channelList.append(empty);}
        addChannel.disabled=channelBusy||busy||!selected()||channels.filter(channelActive).length>=4;
      };
      const refreshChannels=async()=>{if(channelBusy||!dialog.open||!rawCodecBridge.broadcastChannelList)return;const epoch=channelEpoch;try{const rows=await rawCodecBridge.broadcastChannelList();if(epoch===channelEpoch&&!channelBusy){const changed=JSON.stringify(rows)!==JSON.stringify(channels);channels=rows;if(changed||!channelList.children.length)paintChannels();else addChannel.disabled=channelBusy||busy||!selected()||channels.filter(channelActive).length>=4;}}catch(_){}};
      const addChannel=makeButton(streamSay("Create channel","Создать канал"),async()=>{
        const item=selected();if(!item||channelBusy||busy)return;
        const begin=startAt.value?new Date(startAt.value).getTime():0,end=stopAt.value?new Date(stopAt.value).getTime():0;
        if(!channelName.value.trim()||!port.value||!port.checkValidity()||(protocol.value!=="http"&&!host.value.trim())||protocol.value==="rtp"&&Number(port.value)%2||!Number.isFinite(begin)||!Number.isFinite(end)||end&&end<=Math.max(Date.now(),begin)||Number(repeat.value)&&(!begin||!end)){
          channelMessage.textContent=streamSay("Check channel name, output address, port and schedule.","Проверьте название канала, адрес, порт и расписание.");return;
        }
        const following=useQueue.checked?playlistItems().slice(1):[];
        if(following.some(row=>!row.file||row.kind==="network"||row.file.dvdToken)){channelMessage.textContent=streamSay("Use a queue of local media files.","Используйте очередь локальных файлов.");return;}
        channelBusy=true;channelEpoch++;addChannel.disabled=true;
        const channelOptions={name:channelName.value,protocol:protocol.value,host:host.value,port:Number(port.value),route:route.value,offset:from.value==="position"?playbackSeconds():0,audioIndex:item.codecAudioIndex||0,startAt:begin,stopAt:end,repeatDays:Number(repeat.value)};
        try{
          const extra=[];
          for(const row of following){
            if(!dialog.open)throw Error("Broadcast dialog closed");
            extra.push(await codecSource(row.file));
            if(extra.length%32===0){
              channelMessage.textContent=streamSay("Preparing playlist: ","Подготовка списка: ")+extra.length+"/"+following.length;
              await new Promise(resolve=>setTimeout(resolve,0));
            }
          }
          if(!dialog.open)throw Error("Broadcast dialog closed");
          channels=await localCodecBridge.broadcastChannelCreate(item.file,channelOptions,extra);channelMessage.textContent=streamSay("Channel created.","Канал создан.");channelName.value="";startAt.value=stopAt.value="";repeat.value="0";useQueue.checked=false;}
        catch(error){channelMessage.textContent=/metadata exceeds/i.test(String(error?.message||error))?streamSay("Playlist metadata is too large. Shorten the queue.","Слишком большой объём данных списка. Сократите очередь."):streamSay("Channel could not be created. Check the schedule, files, destination and four-channel limit.","Не удалось создать канал. Проверьте расписание, файлы, адрес и ограничение в четыре канала.");}
        finally{channelBusy=false;paintChannels();}
      });
      manager.style.display="grid";manager.style.gap="8px";manager.style.borderTop="1px solid #647fa9";manager.style.paddingTop="12px";
      manager.append(managerTitle,channelNote,field(streamSay("Channel name","Название канала"),channelName),field(streamSay("Start date and time (optional)","Дата и время начала (необязательно)"),startAt),field(streamSay("Stop date and time (optional)","Дата и время окончания (необязательно)"),stopAt),field(streamSay("Repeat schedule (requires start and stop)","Повтор расписания (требуется начало и окончание)"),repeat),queueLabel,queueInfo,addChannel,channelMessage,channelList);
      manager.hidden=!rawCodecBridge.broadcastChannelCreate;
      const close=makeButton("Close",()=>dialog.close());
      const receiverNote=document.createElement("p");receiverNote.className="helper";receiverNote.textContent="Open the receiver address on the destination device. Transmission does not confirm that a receiver is listening.";
      dialog.append(title,note,source,field("Output protocol",protocol),hostLabel,portLabel,routeLabel,field("Start position",from),profiles,profileName,saveProfile,deleteProfile,start,stop,message,stats,receiverNote,receive,manager,close);document.body.append(dialog);
      const show=()=>{if(dialog.open)return;settingsDetails.open=false;dialog.showModal();render();void refresh();void refreshChannels();paintChannels();timer=setInterval(()=>{void refresh();void refreshChannels();},1000);window.DKLocale?.apply();};
      protocol.addEventListener("change",()=>{host.value="";port.value=protocol.value==="http"?"8088":protocol.value==="rtsp"?"8554":"1234";render();});
      dialog.addEventListener("close",()=>{clearInterval(timer);timer=null;});
      const button=makeButton("Stream output",show);button.id="dkStreamOutput";section.append(button);render();
    }
    const bufferLabel=document.createElement("label"),bufferText=document.createElement("span"),bufferSelect=document.createElement("select");
    bufferSelect.id="networkBufferMode";bufferLabel.append(bufferText,bufferSelect);
    const qualityLabel=document.createElement("label"),qualityText=document.createElement("span"),qualitySelect=document.createElement("select");
    qualitySelect.id="networkStreamQuality";qualityLabel.append(qualityText,qualitySelect);
    const statsLabel=document.createElement("label"),statsCheck=document.createElement("input"),statsText=document.createElement("span");statsCheck.type="checkbox";statsCheck.id="networkStreamStats";statsCheck.checked=streamPrefs.stats;statsLabel.append(statsCheck,statsText);
    const bufferOptions=[["auto","Automatic (adaptive)","Автоматически (адаптивно)"],["1","1 s · Low latency","1 с · Малая задержка"],["3","3 s","3 с"],["5","5 s · Balanced","5 с · Сбалансировано"],["10","10 s · Stable","10 с · Стабильно"],["20","20 s","20 с"],["30","30 s · Unstable connection","30 с · Нестабильное соединение"]];
    const qualityOptions=[["auto","Automatic (HLS)","Автоматически"],["source","Original quality","Исходное качество"],["360","Up to 360p","До 360"],["480","Up to 480p","До 480"],["720","Up to 720p","До 720"],["1080","Up to 1080p","До 1080"]];
    const bufferNote=document.createElement("p");bufferNote.className="helper";
    const translateStream=()=>{
      bufferText.textContent=streamSay("Network buffer","Сетевой буфер");qualityText.textContent=streamSay("Stream quality","Качество потока");statsText.textContent=streamSay("Show streaming statistics","Показывать статистику потока");
      const options=(node,rows,value)=>{node.replaceChildren(...rows.map(([key,en,ru])=>{const o=document.createElement("option");o.value=key;o.textContent=streamSay(en,ru);return o;}));node.value=value;};
      options(bufferSelect,bufferOptions,streamPrefs.buffer);options(qualitySelect,qualityOptions,streamPrefs.quality);
      bufferNote.textContent=streamSay("Buffer targets depend on the source. Automatic quality can switch during compatible HLS playback; manual quality takes effect on reconnect.","Размер буфера зависит от источника. Автоматическое качество может меняться во время совместимого воспроизведения; ручной выбор применяется при повторном подключении.");
    };
    bufferSelect.addEventListener("change",()=>{streamPrefs.buffer=bufferSelect.value;write(streamPrefsKey,streamPrefs);if(bufferGate)bufferGate.target=bufferTarget(current());});
    qualitySelect.addEventListener("change",()=>{streamPrefs.quality=qualitySelect.value;write(streamPrefsKey,streamPrefs);});
    statsCheck.addEventListener("change",()=>{streamPrefs.stats=statsCheck.checked;write(streamPrefsKey,streamPrefs);if(statsNode&&!streamPrefs.stats)statsNode.hidden=true;});
    translateStream();new MutationObserver(translateStream).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
    section.append(bufferLabel,qualityLabel,statsLabel,bufferNote);byId("playerSettingsPanel").append(section);
    window.DKLibraryBridge.onOpenMediaTool?.(kind=>{if(kind==="network"){deferStartup=false;settingsDetails.open=false;open();}});
    if(bridge.liveTvLineup&&bridge.liveTvGrant){
      const tv=document.createElement("dialog");tv.className="dk-dvd-dialog dk-network-dialog dk-live-tv-dialog";
      const title=document.createElement("strong");title.textContent="Live TV";
      const hint=document.createElement("p");hint.className="helper";hint.textContent="Enter the local IPv4 address of your HDHomeRun tuner.";
      const host=document.createElement("input");host.type="text";host.placeholder="192.168.1.10";host.setAttribute("aria-label","Tuner address");
      const status=document.createElement("p");status.className="helper";status.setAttribute("role","status");
      const channels=document.createElement("div");channels.className="dk-network-results";
      let revision=0,busy=false;
      const report=msg=>{status.textContent=msg;window.DKLocale?.apply();};
      const scan=makeButton("Load channels",async()=>{
        if(busy)return;busy=true;scan.disabled=true;channels.replaceChildren();
        const epoch=++revision;filter.value="";report("Loading channels…");
        try{
          const rows=await bridge.liveTvLineup(host.value.trim());
          if(!tv.open||epoch!==revision)return;
          report(rows.length?"Choose a channel.":"No compatible channels found.");
          for(const row of rows){
            const b=makeButton(row.number+" "+row.name,async()=>{
              if(busy)return;busy=true;scan.disabled=true;report("Opening channel…");
              const selected=revision;let grant=null;
              try{
                grant=await bridge.liveTvGrant(row.id);
                if(!tv.open||selected!==revision)return;
                const item=makeNetworkItem(grant,row.number+" "+row.name,false);
                const index=state.current<0?state.queue.length:state.current+1;
                state.queue.splice(index,0,item);grant=null;load(index,true);tv.close();
              }catch(_){if(tv.open&&selected===revision)report("Cannot open channel.");}
              finally{if(grant)void bridge.networkRelease(grant.token).catch(()=>{});busy=false;scan.disabled=false;}
            });
            channels.append(b);
          }
        }catch(_){if(tv.open&&epoch===revision)report("Cannot load tuner channels.");}
        finally{busy=false;scan.disabled=false;}
      });
      const devices=document.createElement("div");devices.className="dk-network-results";
      const discover=makeButton("Find TV tuners",async()=>{
        if(busy)return;busy=true;scan.disabled=true;discover.disabled=true;
        const epoch=++revision;devices.replaceChildren();channels.replaceChildren();report("Searching for TV tuners…");
        try{
          const rows=await bridge.liveTvDiscover();
          if(!tv.open||epoch!==revision)return;
          report(rows.length?"Choose a TV tuner.":"No TV tuners found. Enter the address manually.");
          for(const row of rows){
            devices.append(makeButton("HDHomeRun "+row.id+" ("+row.host+")",()=>{
              if(busy)return;host.value=row.host;scan.click();
            }));
          }
        }catch(_){if(tv.open&&epoch===revision)report("Tuner discovery failed.");}
        finally{busy=false;scan.disabled=false;discover.disabled=false;}
      });
      discover.hidden=!bridge.liveTvDiscover;
      const filter=document.createElement("input");filter.type="search";filter.setAttribute("aria-label","Search channels");filter.placeholder="Search channels";
      filter.addEventListener("input",()=>{
        const query=filter.value.trim().toLocaleLowerCase();
        for(const button of channels.children)button.hidden=!button.textContent.toLocaleLowerCase().includes(query);
      });
      const localDevices=document.createElement("div");localDevices.className="dk-network-results";
      const local=makeButton("Find USB and internal TV tuners",async()=>{
        if(busy)return;busy=true;local.disabled=true;localDevices.replaceChildren();
        const epoch=revision;report("Checking local TV tuners…");
        try{
          const rows=await bridge.liveTvLocalTuners();
          if(!tv.open||epoch!==revision)return;
          report(rows.length?"Local TV tuners found. Channel scanning is not yet available.":"No local TV tuners found.");
          for(const row of rows){
            const p=document.createElement("p");
            p.textContent=(row.name||"DVB")+" "+row.adapter+":"+row.frontend+" · "+translate(row.accessible?"Device accessible":"Device permission required");
            localDevices.append(p);
          }
        }catch(_){if(tv.open&&epoch===revision)report("Cannot inspect local TV tuners.");}
        finally{busy=false;local.disabled=false;}
      });
      local.hidden=!bridge.liveTvLocalTuners;
      const close=makeButton("Close",()=>tv.close());
      for(const [button,action] of [[discover,"discover"],[scan,"load"],[local,"local"],[close,"close"]])button.dataset.liveAction=action;
      tv.append(title,hint,discover,devices,host,scan,local,localDevices,status,filter,channels,close);
      document.body.append(tv);
      tv.addEventListener("close",()=>{revision++;channels.replaceChildren();devices.replaceChildren();localDevices.replaceChildren();filter.value="";});
      bridge.onOpenMediaTool?.(kind=>{
        if(kind!=="live-tv")return;
        deferStartup=false;settingsDetails.open=false;
        if(!tv.open){report("");tv.showModal();window.DKLocale?.apply();}
      });
    }
    window.DKLocale?.apply();
  }
  // Frame stepping uses actual source presentation timestamps. Pause before
  // seeking; do not substitute guessed 24/30-fps offsets when unavailable.
  let stepFrame=null;
  if(window.DKLibraryBridge?.internalPages&&settingsDetails){
    const section=document.createElement("section");
    section.className="player-settings-section dk-frame-settings";
    const title=document.createElement("strong");title.textContent="Frame navigation";
    const row=document.createElement("div");row.className="dk-frame-buttons";
    const previous=document.createElement("button"),next=document.createElement("button");
    previous.type=next.type="button";
    previous.className=next.className="btn small";
    previous.textContent="Previous frame";next.textContent="Next frame";
    row.append(previous,next);
    const note=document.createElement("p");note.className="helper";
    note.textContent="Frame navigation pauses playback and uses source frame timestamps. Decoder support is required.";
    section.append(title,row,note);
    const picture=byId("pictureEnhancements");
    if(picture)picture.after(section);else byId("playerSettingsPanel").append(section);
    let busy=false;
    const refresh=()=>{
      const item=current();
      previous.disabled=next.disabled=busy||!localCodecBridge?.adjacentFrame||!item?.file||item.file.dvdToken||item.audio||
        state.stopped||!Number.isFinite(playbackDuration())||playbackDuration()<=0||!media.videoWidth;
    };
    stepFrame=async direction=>{
      refresh();
      if(previous.disabled||busy)return;
      const item=current(),epoch=item.playbackEpoch;
      media.pause();
      keepControlsVisible();
      const at=playbackSeconds(),source=media.currentSrc;
      busy=true;refresh();
      try{
        const result=await localCodecBridge.adjacentFrame(item.file,at,direction);
        if(current()!==item||item.playbackEpoch!==epoch||state.stopped||
           !media.paused||media.currentSrc!==source||Math.abs(playbackSeconds()-at)>0.001)return;
        if(!result||!Number.isFinite(result.target)||!Number.isFinite(result.sample)){
          status("No adjacent frame found.");return;
        }
        const target=Math.max(0,result.target);
        if(codecPlayback?.isActive(item)){
          const started=await codecPlayback.seek(item,target,{frameStep:true});
          if(!started||current()!==item||state.stopped)return;
        }else{
          // Land just inside the chosen presentation interval rather than
          // on a rounding-sensitive boundary.
          media.currentTime=Math.min(result.sample,Math.max(0,playbackDuration()-0.000001));
        }
        if(current()===item&&!state.stopped){updateTime();revealControls();}
      }catch(_){
        if(current()===item&&!state.stopped)status("Frame navigation unavailable for this video.");
      }finally{busy=false;refresh();}
    };
    previous.addEventListener("click",()=>void stepFrame(-1));
    next.addEventListener("click",()=>void stepFrame(1));
    for(const event of ["loadedmetadata","loadeddata","emptied","durationchange","seeked","playing","pause","error"])
      media.addEventListener(event,refresh);
    settingsDetails.addEventListener("toggle",refresh);
    byId("stop").addEventListener("click",()=>queueMicrotask(refresh));
    refresh();
    window.DKLocale?.apply();
  }
  let hideControlsTimer = null;
  let menuOpen = false;
  let cursorIdleTimer = null,cinemaMenuTimer=null;
  let controlPointer=null,keyboardControlFocus=false;
  const cinematicKey="dk-media-window.cinematic-hide.v3";
  const cinematicDefaults={enabled:true,delay:6};
  const normalizeCinematic=raw=>{const p=raw&&typeof raw==="object"?raw:{};const seconds=(n,fallback)=>Number.isFinite(n)?Math.min(60,Math.max(1,Math.round(n))):fallback;return {enabled:p.enabled!==false,delay:seconds(p.delay,6)};};
  const previousCinematic=read("dk-media-window.cinematic-hide.v2",null)||read("dk-media-window.cinematic-hide.v1",{})||{};
  let cinematic=normalizeCinematic(read(cinematicKey,{enabled:previousCinematic.enabled!==false,delay:previousCinematic.delay===3?6:previousCinematic.delay}));
  write(cinematicKey,cinematic);
  const idleEligible=()=>Boolean(cinematic.enabled&&current()&&!current().audio&&!isLiveRadio(current())&&!state.stopped&&!media.ended&&!screen.classList.contains("empty"));
  const idleBlocked=()=>menuOpen||settingsDetails?.open||!infoPanel.hidden||
    (!standaloneChapters&&!chapterPicker.hidden)||controlPointer!==null||
    Boolean(document.querySelector("dialog[open]"))||document.body.classList.contains("dk-metro-more-open")||document.body.classList.contains("dk-metro-queue-open")||
    (keyboardControlFocus&&document.activeElement?.matches("button,summary,input,select,textarea,a[href]"));
  const clearCinemaTimers=()=>{clearTimeout(hideControlsTimer);clearTimeout(cursorIdleTimer);clearTimeout(cinemaMenuTimer);};
  const restoreCinemaLayers=()=>{screen.classList.remove("ui-hidden","cursor-hidden");document.body.classList.remove("dk-cinematic-cursor-hidden","dk-cinematic-menus-hidden");};
  const cinemaStage=()=>{if(!idleEligible()||idleBlocked()){keepControlsVisible();return;}screen.classList.add("cursor-hidden");document.body.classList.add("dk-cinematic-cursor-hidden");screen.classList.add("ui-hidden");document.body.classList.toggle("dk-cinematic-menus-hidden",!media.paused);};
  const revealControls = () => {
    screen.classList.remove("ui-hidden");
    clearTimeout(hideControlsTimer);
    if(standaloneChapters){
      clearCinemaTimers();restoreCinemaLayers();
      if(!idleEligible()||idleBlocked())return;
      hideControlsTimer=setTimeout(cinemaStage,cinematic.delay*1000);
      return;
    }
    // Retain the hosted edition's original playback-only policy.
    if (!media.paused && current() && !menuOpen &&
        !settingsDetails?.open) {
      hideControlsTimer = setTimeout(() => {
        if (controls.matches(":hover") || controls.contains(document.activeElement) ||
            !infoPanel.hidden || menuOpen || settingsDetails?.open ||
            media.paused) {
          revealControls();
          return;
        }
        screen.classList.add("ui-hidden");
      },2700);
    }
  };
  const keepControlsVisible = () => {
    clearTimeout(hideControlsTimer);
    screen.classList.remove("ui-hidden");
    if(standaloneChapters){clearCinemaTimers();restoreCinemaLayers();}
  };
  settingsDetails?.addEventListener("toggle",()=>{
    if(settingsDetails.open)keepControlsVisible();
    else revealControls();
  });
  if(!standaloneChapters){
    screen.addEventListener("pointermove", revealControls);
    screen.addEventListener("pointerleave",()=>{if(!media.paused&&current()&&!menuOpen)revealControls();});
  }
  // Hosted cursor behavior remains unchanged.
  const showCursor = () => {
    if(standaloneChapters){revealControls();return;}
    screen.classList.remove("cursor-hidden");
    clearTimeout(cursorIdleTimer);
    if (!current() || menuOpen || !infoPanel.hidden) return;
    cursorIdleTimer = setTimeout(() => {
      if (!current() || menuOpen || !infoPanel.hidden ||
          !screen.matches(":hover") || controls.matches(":hover") ||
          controls.contains(document.activeElement)) return;
      screen.classList.add("cursor-hidden");
    }, 3000);
  };
  if(standaloneChapters){
    let lastPointer=null;
    document.addEventListener("pointermove",event=>{
      const point=[event.clientX,event.clientY];if(lastPointer&&lastPointer[0]===point[0]&&lastPointer[1]===point[1])return;
      lastPointer=point;keyboardControlFocus=false;revealControls();
    },{capture:true,passive:true});
    document.addEventListener("pointerdown",event=>{
      keyboardControlFocus=false;
      if(controls.contains(event.target))controlPointer=event.pointerId;
      revealControls();
    },true);
    document.addEventListener("wheel",()=>{keyboardControlFocus=false;revealControls();},{capture:true,passive:true});
    document.addEventListener("close",()=>queueMicrotask(revealControls),true);
    document.addEventListener("toggle",event=>{if(event.target?.tagName==="DIALOG")queueMicrotask(revealControls);},true);
    document.addEventListener("focusout",()=>{if(keyboardControlFocus)queueMicrotask(revealControls);},true);
    window.addEventListener("storage",event=>{if(event.key===cinematicKey){cinematic=normalizeCinematic(read(cinematicKey,cinematicDefaults));syncCinematicSettings();revealControls();}});
    const section=document.createElement("section");section.className="player-settings-section";section.id="cinematicAutoHideSettings";
    const title=document.createElement("strong");title.textContent="Cinematic Auto-Hide";section.append(title);
    const enabledLabel=document.createElement("label"),enabledInput=document.createElement("input");enabledInput.type="checkbox";enabledInput.id="cinematicAutoHideEnabled";enabledLabel.append(enabledInput,document.createTextNode(" Enable cinematic auto-hide"));section.append(enabledLabel);
    const fields=[];
    for(const [id,label,key] of [["cinematicIdleDelay","Hide after inactivity","delay"]]){
      const caption=document.createElement("label"),choice=document.createElement("select");caption.htmlFor=id;caption.textContent=label;choice.id=id;
      for(let n=1;n<=60;n++){const option=document.createElement("option");option.value=String(n);option.textContent=n+" second"+(n===1?"":"s");choice.append(option);}
      fields.push({key,choice});section.append(caption,choice);
      choice.addEventListener("change",()=>{cinematic=normalizeCinematic({...cinematic,[key]:Number(choice.value)});write(cinematicKey,cinematic);revealControls();});
    }
    function syncCinematicSettings(){enabledInput.checked=cinematic.enabled;for(const {key,choice} of fields)choice.value=String(cinematic[key]);}
    enabledInput.addEventListener("change",()=>{cinematic.enabled=enabledInput.checked;write(cinematicKey,cinematic);revealControls();});
    const reset=document.createElement("button");reset.type="button";reset.className="btn small";reset.textContent="Restore 6-second default";reset.addEventListener("click",()=>{cinematic={...cinematicDefaults};write(cinematicKey,cinematic);syncCinematicSettings();revealControls();});section.append(reset);
    const note=document.createElement("p");note.className="helper";note.textContent="While playing video, hide cursor, seek bar, controls and menus together. While paused, hide the cursor, seek bar and all playback buttons, but keep the main app bars visible. Mouse movement or a key restores everything. Radio, audio-only media and open menus stay visible.";section.append(note);
    byId("playerSettingsPanel").append(section);syncCinematicSettings();
    const releaseControl=event=>{
      if(controlPointer!==event.pointerId)return;
      controlPointer=null;
      revealControls();
    };
    window.addEventListener("pointerup",releaseControl,true);
    window.addEventListener("pointercancel",releaseControl,true);
    window.addEventListener("blur",()=>{
      controlPointer=null;keyboardControlFocus=false;revealControls();
    });
    document.addEventListener("keydown",event=>{
      if(event.key==="Tab")keyboardControlFocus=true;
      revealControls();
    },true);
    controls.addEventListener("focusin",revealControls);
    controls.addEventListener("focusout",()=>queueMicrotask(revealControls));
    media.addEventListener("loadeddata",revealControls);
  }else{
    screen.addEventListener("pointermove", showCursor);
    screen.addEventListener("pointerenter", showCursor);
    screen.addEventListener("pointerdown", showCursor);
    screen.addEventListener("pointerleave", () => {
      clearTimeout(cursorIdleTimer);
      screen.classList.remove("cursor-hidden");
    });
    controls.addEventListener("focusin", keepControlsVisible);
    controls.addEventListener("focusout", revealControls);
  }
  document.addEventListener("fullscreenchange", showCursor);
  media.addEventListener("pause",()=>{if(window.DKLibraryBridge?.internalPages)rememberPosition();});
  for (const eventName of ["play", "playing", "pause", "ended", "emptied"]) {
    media.addEventListener(eventName, () => {
      if(standaloneChapters){
        if(eventName==="ended"||eventName==="emptied"||!idleEligible())keepControlsVisible();
        else revealControls();
      }else if (media.paused || media.ended || !current()) keepControlsVisible();
      else revealControls();
    });
  }
  byId("playPause").addEventListener("click", togglePlayback);
  // Wait briefly before treating a video click as play/pause. Otherwise the
  // first click of a double-click pauses the film just before fullscreen.
  let pendingVideoClick = null;
  const cancelVideoClick = () => {
    if (pendingVideoClick !== null) {
      clearTimeout(pendingVideoClick);
      pendingVideoClick = null;
    }
  };
  media.addEventListener("click", event => {
    if (!current()) return;
    revealControls();
    if(isLiveRadio(current())){cancelVideoClick();return;}
    if (event.detail > 1) { cancelVideoClick(); return; }
    cancelVideoClick();
    pendingVideoClick = setTimeout(() => {
      pendingVideoClick = null;
      togglePlayback();
    }, 330);
  });
  const stopCurrent = (returnRadioGuide=false) => {
    clearWatchCheckin();episodeFlow?.reset();
    clearAB();
    resetSeamlessAudio();
    cancelNextCountdown();resetVoiceover();cancelNetworkRetry();
    if (seekPreview) seekPreview.reset();
    const item = current();
    if (!item) return;
    const returnGuide=returnRadioGuide===true&&isLiveRadio(item),radioToken=returnGuide?(item.tvOriginal?.token||item.networkToken):null;
    cancelVideoClick();
    const preserveLibraryPosition=Boolean(window.DKLibraryBridge?.internalPages);
    if(preserveLibraryPosition)rememberPosition();
    state.stopped = true;refreshLiveSpatial();
    resetTVBuffer(item);refreshLiveControls();
    resetTranslation();
    media.pause();
    if(codecPlayback?.isActive(item)||item.networkStarting) {
      item.networkStarting=false;
      item.codecRestart=true;
      void codecPlayback.stop();
    }
    if(item.remuxAbort){
      item.remuxAbort.abort();
      item.remuxAbort=null;
    }
    if (mkvAudio) mkvAudio.stop();
    if(!preserveLibraryPosition){
      delete state.resume[item.key];
      write(store.resume,state.resume);
      if(item.libraryId&&window.DKLibraryStore)
        void window.DKLibraryStore.updateProgress(item.libraryId,0,playbackDuration(),false).catch(()=>{});
    }
    try { media.currentTime = 0; } catch (_) {}
    screen.classList.add("empty", "stopped");
    cancelUserSeek();radioDisplay.hidden=true;screen.classList.remove("dk-radio-playing");
    if(isLiveRadio(item)||item.iptvCompatibleActive){item.autoplayRequested=false;item.streamBuffering=false;media.removeAttribute("src");media.load();if(isLiveRadio(item))stopViz();}
    syncPgsOverlay();
    screen.classList.remove("audio", "ui-hidden", "cursor-hidden");
    byId("emptyTitle").textContent = "Stopped";
    byId("emptyDescription").textContent = isLiveRadio(item)?"Radio off. Press Play to tune in again.":"Press the red Play button to restart this movie.";
    updateChapterMarkers();
    keepControlsVisible();
    updateButtons();
    updateTime();
    if(returnGuide){void (async()=>{try{if(radioToken&&await liveControlBridge?.showTunedGuide?.(radioToken,true))return;await liveControlBridge?.showLibrary?.("radio");}catch(_){status("Could not return to the Radio Guide.");}})();}
  };
  window.DKFlushProfilePlayback=async()=>{const item=current();if(item&&!state.stopped)stopCurrent();await Promise.all(state.queue.map(row=>row.historyWrites||Promise.resolve()));if(codecPlayback)await codecPlayback.stop();return true;};
  byId("stop").addEventListener("click",()=>stopCurrent(true));
  let antennaStepBusy=false;
  const surfAntenna=direction=>{
    const item=current();
    if(item?.networkTransport!=="atsc"&&!isLiveRadio(item))return false;
    if(antennaStepBusy)return true;
    if(!window.DKLibraryBridge?.liveTvChannelStep){status("Antenna channel controls unavailable. Update Kinehall.");return true;}
    antennaStepBusy=true;
    void window.DKLibraryBridge.liveTvChannelStep(item.tvOriginal?.token||item.networkToken,direction).catch(error=>{
      status(streamSay("Cannot change channel: "+String(error?.message||"Unavailable").slice(0,140),"Не удалось переключить канал. Проверьте антенну или повторите поиск."),false,true);
    }).finally(()=>{antennaStepBusy=false;});
    return true;
  };
  byId("previous").addEventListener("click", () => {
    if(surfAntenna(-1))return;
    if(collectionStep(-1))return;
    if (state.current<0) return;
    const previous = state.current===0 && playbackOrder.loop==="all"
      ? state.queue.length-1 : state.current-1;
    load(previous);
  });
  byId("next").addEventListener("click", () => {
    if(surfAntenna(1))return;
    if(collectionStep(1))return;
    if (state.current<0) return;
    const next = state.current===state.queue.length-1 && playbackOrder.loop==="all"
      ? 0 : state.current+1;
    load(next);
  });
  const jumpStepKey="dk-kinehall.jump-steps.v1";
  const jumpDefaults={short:3,medium:30,long:300};
  const jumpChoices={short:[1,2,3,5],medium:[15,20,30,45,60],long:[90,120,180,300,600]};
  const jumpControls={short:byId("dkJumpShort"),medium:byId("dkJumpMedium"),long:byId("dkJumpLong")};
  const jumpSteps=()=>{const saved=read(jumpStepKey,{});return Object.fromEntries(Object.keys(jumpDefaults).map(k=>[k,jumpChoices[k].includes(Number(saved?.[k]))?Number(saved[k]):jumpDefaults[k]]));};
  const syncJumpSteps=()=>{const pref=jumpSteps();for(const [k,control] of Object.entries(jumpControls))if(control)control.value=String(pref[k]);};
  syncJumpSteps();
  for(const [k,control] of Object.entries(jumpControls))control?.addEventListener("change",()=>{const n=Number(control.value);if(jumpChoices[k].includes(n))write(jumpStepKey,{...jumpSteps(),[k]:n});syncJumpSteps();});
  window.addEventListener("storage",e=>{if(e.key===jumpStepKey)syncJumpSteps();});
  const skipTen = delta => {
    const length=playbackDuration();
    if(!current()||isLiveRadio(current())&&!current()?.tvReplay||state.stopped||!Number.isFinite(length)||length<=0)return;
    setPlaybackPosition(Math.max(0,Math.min(length,seekBase()+delta)));
    updateTime();
  };
  const seekTierAvailable=()=>Boolean(current()&&!isLiveRadio(current())&&!current()?.liveChannel&&!state.stopped&&Number.isFinite(playbackDuration())&&playbackDuration()>0);
  const seekTier=(tier,direction)=>{if(!seekTierAvailable())return;const seconds=jumpSteps()[tier];if(!Number.isFinite(seconds))return;skipTen(seconds*direction);revealControls();};
  byId("rewind10").addEventListener("click", () => skipTen(-10));
  byId("forward10").addEventListener("click", () => skipTen(10));
  byId("seek").addEventListener("input", event => {
    if(isLiveRadio(current())&&!current()?.tvReplay)return;
    const length=playbackDuration();
    if(!Number.isFinite(length)||length<=0)return;
    const item=current();if(!item)return;
    scrubTarget={item,epoch:item.playbackEpoch,at:length*Number(event.target.value)/1000};
    byId("currentTime").textContent=time(scrubTarget.at);
  });
  // Restart a native-transcoded stream only after the user releases the
  // seek bar, not continuously for each thumb movement.
  byId("seek").addEventListener("change",event=>{
    if(isLiveRadio(current())&&!current()?.tvReplay)return;
    const length=playbackDuration(),target=scrubTarget;scrubTarget=null;
    if(Number.isFinite(length)&&length>0)setPlaybackPosition(target?.item===current()?target.at:length*Number(event.target.value)/1000);
  });
  byId("seek").addEventListener("pointercancel",()=>{scrubTarget=null;updateTime();});
  media.addEventListener("seeked",()=>{if(!media.seeking&&media.readyState>=2){clearTimeout(seekWatchdog);seekWatchdog=null;}});
  media.addEventListener("loadedmetadata", () => {
    const item = current();
    if (!item) return;
    applySubtitlePreference();
    restoreAudioPreference();
    if (state.stopped) { updateTime(); return; }
    void loadAdjacentSubtitle(item);
    item.historyReady=true;
    if(window.DKLibraryBridge?.internalPages&&item.kind==="file"&&!item.file?.dvdToken)historyDuration(item);
    if(item.kind==="network"&&item.networkResume>0&&!codecPlayback?.isActive(item)){
      const at=item.networkResume;item.networkResume=0;
      if(Number.isFinite(media.duration)&&at<media.duration){try{media.currentTime=at;}catch(_){}}
    }
    if(codecPlayback?.isActive(item)) {
      // The stream has already been started at the original source time.
      updateTime();updateChapterMarkers();return;
    }
    const position = Number(item.historyResumeTarget||state.resume[item.key]||0);
    if (position > (window.DKLibraryBridge?.internalPages?0:2) && Number.isFinite(media.duration) && position < media.duration - (window.DKLibraryBridge?.internalPages?0:4)) {
      try { media.currentTime = position; } catch (_) {}
    }
    updateTime();
    updateChapterMarkers();
  });
  // Native local playback may be CPU-bound when an incompatible audio
  // track forces conversion and optional interpolation is also active.
  // Recover only once per load, only after observed low-buffer stalls.
  // Preferences remain untouched; seek/reopen of this item keeps the
  // session fallback until the next explicit load.
  const localRecoveryEligible=item=>!!item&&item.kind!=="network"&&!!item.file&&
    !item.file.dvdToken&&item.requestedFormat==="auto"&&codecPlayback?.isActive(item)&&
    !item.localStallRecovery&&!item.localStallPending&&!state.stopped&&!media.paused&&!media.seeking&&!media.ended&&
    (item.activeSmoothing>0||item.activeRestoration&&item.activeRestoration!=="off");
  const clearLocalStall=item=>{if(item?.localStallTimer){clearTimeout(item.localStallTimer);item.localStallTimer=0;}};
  const recoverLocalStall=async item=>{
    if(!localRecoveryEligible(item)||media.readyState>=3||bufferedAhead()>=.75)return;
    const epoch=item.playbackEpoch,src=media.getAttribute("src");
    item.localStallPending=true;
    try{
      const report=await codecPlayback.streamStatus(item);
      if(current()!==item||item.playbackEpoch!==epoch||media.getAttribute("src")!==src||state.stopped||media.paused||media.seeking||media.ended||media.readyState>=3||bufferedAhead()>=.75)return;
      // A prolonged wait or repeated waits can occur even when the last
      // recorded FFmpeg speed is stale. Prefer continuous source-rate video.
      const at=codecPlayback.position(item);
      if(!Number.isFinite(at))return;
      item.localStallRecovery=true;
      item.smoothingMode="off";item.restorationMode="off";
      status("Keeping playback smooth with automatic decoder recovery…");
      const ok=await codecPlayback.start(item,at,true,item.nativeOutputFormat||"auto",item.codecAudioIndex||0);
      if(!ok&&current()===item&&item.playbackEpoch===epoch)status("Automatic decoder recovery failed.");
      else if(ok&&current()===item&&item.playbackEpoch===epoch)item.localRecoverySpeed=report?.speed??null;
    }finally{if(item.playbackEpoch===epoch)item.localStallPending=false;}
  };
  for(const event of ["waiting","stalled"])media.addEventListener(event,()=>{
    const item=current();if(!localRecoveryEligible(item)||bufferedAhead()>=.75||media.readyState>=3)return;
    const now=Date.now(),events=(item.localStallEvents||[]).filter(t=>now-t<20000);
    if(!events.length||now-events[events.length-1]>800)events.push(now);
    item.localStallEvents=events;
    if(!item.localStallTimer)item.localStallTimer=setTimeout(()=>{item.localStallTimer=0;if(current()===item)void recoverLocalStall(item);},events.length>=2?350:2500);
  });
  for(const event of ["playing","pause","seeking","ended","emptied"])media.addEventListener(event,()=>clearLocalStall(current()));
  media.addEventListener("timeupdate", () => {
    warmContinuousAudio();
    sampleWatchTime();
    if(repeatAB(false)){updateTime();return;}
    const item=current();
    if(item?.kind==="network"&&!state.stopped&&!media.seeking&&media.readyState>=2){
      const at=playbackSeconds(),duration=playbackDuration();
      if(Number.isFinite(at))item.networkLastPosition=at;
      if(Number.isFinite(duration)&&duration>0)item.networkKnownDuration=duration;
    }
    if(item?.sourceAudioExpected&&item.file&&item.requestedFormat==="auto"&&codecPlayback&&
       !state.stopped&&!media.paused&&!media.seeking&&!item.codecAttempted&&!item.deinterlacePending&&
       !codecPlayback.isActive(item)&&!mkvAudio?.active()&&media.readyState>=2){
      const bytes=media.webkitAudioDecodedByteCount,at=Number(media.currentTime);
      // Zero decoded bytes while the picture advances is not quiet dialogue:
      // actual silence still has decoded samples. Unsupported counters are ignored.
      if(typeof bytes==="number"&&Number.isFinite(bytes)&&bytes===0&&Number.isFinite(at)){
        if(!item.audioWatch||at<item.audioWatch.at||at-item.audioWatch.last>1.5)item.audioWatch={at,last:at};
        else item.audioWatch.last=at;
        if(at-item.audioWatch.at>=2.5){
          item.audioWatch=null;status("Recovering missing audio with included codecs…");
          void tryNativeCodec(item,at).then(ok=>{if(!ok&&current()===item)status("Included audio decoder unavailable.");});
          return;
        }
      }else item.audioWatch=null;
    }else if(item)item.audioWatch=null;
    if(item?.sourceVideoExpected&&item.file&&item.requestedFormat==="auto"&&
       !state.stopped&&!media.paused&&!media.seeking&&!item.codecAttempted&&
       !item.deinterlacePending&&!codecPlayback?.isActive(item)&&
       media.readyState>=2&&media.currentTime>1&&!media.videoWidth){
      // Audio-only success never fires the media error handler.
      const at=media.currentTime;
      void tryNativeCodec(item,at).then(ok=>{if(!ok&&current()===item)status("Video decoder unavailable for this file.");});
      return;
    }
    updateTime();
    syncPgsOverlay();
    const now = Date.now();
    if(window.DKLibraryBridge?.internalPages&&item?.file){
      // Frequent lightweight writes minimize lost history on shutdown and
      // make the new ten-second threshold visible without a long delay.
      if(now-(item.lastHistorySave||0)>=1000){item.lastHistorySave=now;rememberPosition();}
    }else if (now - state.lastResumeSave > 5000) {
      state.lastResumeSave = now;
      rememberPosition();
    }
  });
  for (const eventName of ["play", "pause", "ended", "emptied"]) media.addEventListener(eventName, updateButtons);
  media.addEventListener("durationchange",()=>{updateTime();updateChapterMarkers();});
  media.addEventListener("loadeddata", updateChapterMarkers);
  if(media.textTracks && typeof media.textTracks.addEventListener==="function")
    media.textTracks.addEventListener("addtrack",()=>setTimeout(updateChapterMarkers,0));
  media.addEventListener("loadeddata", applySubtitlePreference);
  // Register lazily: restoreAudioPreference is defined later in this module.
  media.addEventListener("loadeddata", () => restoreAudioPreference());
  // Stop old buffered audio during a seek. Re-prime after the media
  // element reaches its final destination, avoiding repeated decode
  // restarts while the user drags the timeline.
  media.addEventListener("seeking", () => { if (mkvAudio) mkvAudio.hold(); });
  media.addEventListener("seeked", () => { if (mkvAudio) mkvAudio.restart(); });
  media.addEventListener("ratechange", () => { if (mkvAudio) mkvAudio.restart(); });
  if (media.audioTracks && typeof media.audioTracks.addEventListener === "function") {
    // Audio tracks can become available after the metadata event.
    media.audioTracks.addEventListener("addtrack", () => setTimeout(restoreAudioPreference,0));
  }
  for (const event of ["seeked","loadedmetadata","resize"])
    media.addEventListener(event,syncPgsOverlay);
  window.addEventListener("resize",syncPgsOverlay);
  // Same media element and controls in both docked and movable modes.
  const playerWindow = window.DKPlayerWindow?.attach({
    screen,button:byId("floatPlayer"),theaterButton:window.DKLibraryBridge?.internalPages?byId("theaterMode"):null,onResize:syncPgsOverlay
  });
  if (media.textTracks && typeof media.textTracks.addEventListener === "function") {
    media.textTracks.addEventListener("addtrack", () => setTimeout(applySubtitlePreference, 0));
    media.textTracks.addEventListener("removetrack", () => setTimeout(applySubtitlePreference, 0));
  }
  media.addEventListener("playing",()=>{const item=current();if(item?.liveChannel&&!["udp","rtp","rtsp","rtmp","rtmps","srt","rist"].includes(item.networkTransport)&&!item.tvReplay&&!item.tvConfirmed&&!item.streamBuffering){item.tvConfirmed=true;void window.DKLibraryBridge?.liveTvPlayed?.(item.networkToken).catch(()=>{});}});
  media.addEventListener("ended", () => {
    const completed = current();
    if (!completed) return;
    if(completed.file?.dvdMenu){updateButtons();renderQueue();return;}
    if(repeatAB(true))return;
    // A failed or premature end while repeating must not become watched.
    if(activeAB()){clearAB();rememberPosition(true);status("A–B repeat ended unexpectedly.");return;}
    if(completed.liveChannel){if(completed.tvReplay){returnToLive(completed);return;}if(completed.fastSrc&&completed.autoplayRequested&&!state.stopped&&completed.programme?.end&&Date.now()/1000>=completed.programme.end-3){completed.networkRetries=0;completed.streamPrimed=false;lastProgressAt=Date.now();media.src=completed.fastSrc;media.load();void media.play().catch(()=>{if(current()===completed)recoverNetwork(completed,true);});return;}if(!recoverNetwork(completed,true))status(networkErrorText(completed),false,true);return;}
    if(completed.kind==="network"&&completed.networkKnownDuration>0&&playbackSeconds()+5<completed.networkKnownDuration){
      if(!recoverNetwork(completed))status("Network stream ended unexpectedly.");
      return;
    }
    if(window.DKLibraryBridge?.internalPages&&completed.kind==="file"&&!completed.file?.dvdToken){
      // Native decoder EOF is not proof of source EOF. Never synthesize a
      // completed position from a shortened output stream or stale event.
      if(state.stopped||!completed.historyReady)return;
      const position=playbackSeconds(),duration=historyDuration(completed);
      const confirmedDuration=codecPlayback?.isActive(completed)?codecPlayback.sourceDuration(completed):Number(media.duration);
      if(!media.ended||media.seeking||!Number.isFinite(confirmedDuration)||confirmedDuration<=0||!Number.isFinite(position)||duration<=0||position<duration||media.error){
        rememberPosition(true);
        status(streamSay("Playback ended early. Your progress was kept.","Воспроизведение прервано. Позиция просмотра сохранена."),false,true);
        updateButtons();renderQueue();return;
      }
      saveLibraryProgress(completed,position,duration,true);
    }else{
      rememberPosition();
      saveLibraryProgress(completed,playbackDuration(),playbackDuration(),true);
    }
    delete state.resume[completed.key];
    write(store.resume, state.resume);
    if (playbackOrder.loop === "one") {
      state.stopped = false;
      if(codecPlayback?.isActive(completed)) {
        void codecPlayback.start(completed,0,true,
          ["mp4","webm"].includes(completed.requestedFormat)?
          completed.requestedFormat:"auto",
          completed.codecAudioIndex||0);
      }else{
        try { media.currentTime = 0; } catch (_) {}
        const restarted = media.play();
        if (restarted?.catch) restarted.catch(()=>status("Couldn't restart video."));
      }
    } else if (playbackOrder.loop === "all") {
      const next=state.queue[(state.current+1)%state.queue.length];
      if(next===completed)load(state.current,true);else scheduleNextCountdown(next,completed);
    } else if (playbackSettings.removeWatched) {
      const previousIndex = state.current;
      state.queue.splice(previousIndex, 1);
      // Detach the completed source before revoking the old object URL.
      // Preserve the order of remaining movies; never replay past items.
      const next=state.queue[previousIndex];
      if(window.DKLibraryBridge?.internalPages){
        if(codecPlayback?.isActive(completed))void codecPlayback.stop();
        state.current=-1;
        // Do not clear the warm decoder before handing off the next audio item.
        if(next&&playbackSettings.continuousAudio&&continuousAudioPair(completed,next,playbackSettings.format)){
          scheduleNextCountdown(next,completed);
        }else{
          idle();
          if(next)scheduleNextCountdown(next,completed);else void suggestAfterEnd(completed);
        }
      }else{
        state.current=-1;
        if(next)load(previousIndex,true);else idle();
      }
      releaseArtwork(completed);
      releaseCompatible(completed);
      releaseNetwork(completed);
      if (completed.kind === "file") URL.revokeObjectURL(completed.src);
    } else if (state.current < state.queue.length - 1) {
      scheduleNextCountdown(state.queue[state.current+1],completed);
    } else {
      resetSeamlessAudio();
      updateButtons();
      renderQueue();
      void suggestAfterEnd(completed);
    }
  });
  media.addEventListener("error", () => {
    if (!current() || !media.error || state.stopped) return;
    const code = media.error.code;
    const item=current();
    if(item.kind==="network"){
      if(item.networkStarting||networkRetryTimer!==null)return;
      if(dvdSubOn(item)){
        item.dvdSubtitleIndex=-1;item.styledSubtitleOptions=null;updateSubtitleStatus();
        void codecPlayback.start(item,item.liveChannel?0:Math.max(0,Number(item.networkLastPosition)||0),Boolean(item.autoplayRequested),item.nativeOutputFormat||"auto",item.codecAudioIndex||0).then(ok=>{if(current()===item&&!ok&&!recoverNetwork(item,true))status(networkErrorText(item),false,true);});
        return;
      }
      if(!item.networkError)item.networkError=code===2?"TV stream connection failed":"TV stream could not be decoded";
      if(item.iptvCompatibleActive){if(!recoverNetwork(item,true))status(networkErrorText(item),false,true);updateButtons();return;}
      if(!codecPlayback?.isActive(item)&&!item.codecAttempted&&item.requestedFormat!=="original"&&codecPlayback&&[3,4].includes(code)){
        const epoch=item.playbackEpoch;
        void startNetworkDecoder(item,Math.max(0,Number(item.networkLastPosition)||0)).then(ok=>{
          if(!ok&&current()===item&&item.playbackEpoch===epoch&&!state.stopped){
            if(!recoverNetwork(item,true))status(networkErrorText(item),false,true);
          }
        });
      }else if(!recoverNetwork(item))status(networkErrorText(item),false,true);
      updateButtons();return;
    }
    if(item.deinterlacePending&&!codecPlayback?.isActive(item))return;
    if(codecPlayback?.isActive(item)){
      if(dvdSubOn(item)){
        const at=playbackSeconds();
        item.dvdSubtitleIndex=-1;item.styledSubtitleOptions=null;
        void codecPlayback.start(item,at,Boolean(item.autoplayRequested),item.nativeOutputFormat||"auto",item.codecAudioIndex||0).then(ok=>{
          if(current()===item){updateSubtitleStatus();status(ok?"Bitmap subtitles unavailable; restored playback without subtitles.":"Included decoder output could not be played.");}
        });
        return;
      }
      if(item.activeSmoothing&&item.smoothingMode!=="off"){
        const at=playbackSeconds();
        item.smoothingMode="off";item.activeSmoothing=0;
        const epoch=item.playbackEpoch;
        void codecPlayback.start(item,at,Boolean(item.autoplayRequested),
          ["mp4","webm"].includes(item.requestedFormat)?item.requestedFormat:"auto",
          item.codecAudioIndex||0).then(ok=>{
          if(!ok&&current()===item&&item.playbackEpoch===epoch)
            status("Included decoder output could not be played.");
        });
        return;
      }
      if(!item.nativeAlternateAttempted&&item.requestedFormat==="auto"){
        void codecPlayback.retryAlternate(item).then(ok=>{if(!ok&&current()===item)status("Included decoder output could not be played.");});
      }else status("Included decoder output could not be played.");
      return;
    }
    if((code===3||code===4)&&item?.file && /\.mkv$/i.test(item.name) &&
       !item.compatAttempted && item.requestedFormat !== "original" &&
       (window.DKMkvWebM||window.DKMkvMP4)){
      if(item.mkvInspection==="pending"){
        item.compatPending=true;
        status("Checking MKV container compatibility…");
        return;
      }
      if(item.requestedFormat === "mp4" || item.requestedFormat === "webm" ||
         window.DKMkvWebM?.eligible(compatibleInfo(item),item.file) ||
         window.DKMkvMP4?.eligible(compatibleInfo(item),item.file)){
        void tryCompatibleFallback(item).then(ok=>{
          if(!ok && current()===item)void tryNativeCodec(item);
        });
        return;
      }
    }
    if((code===3||code===4)&&!item.codecAttempted&&codecPlayback&&
       item.file&&item.requestedFormat!=="original") {
      void tryNativeCodec(item);
      return;
    }
    const mkvVideo = current().embeddedVideo?.[0]?.codec || null;
    const message = code === 4 && mkvVideo ?
      "This MKV video codec is not supported: " + mkvVideo + "." :
      code === 4 ? "This media format could not be decoded." :
      code === 2 ? "The media file couldn't be read." :
      code === 3 ? "This media format could not be decoded." :
      "Unable to play this media source.";
    status(message);
    updateButtons();
  });
  let volumeOverlayTimer = null;
  // Approved standalone range: 0–200%. Do not reduce this without user approval.
  // Hosted web playback retains its original 0–100% behavior.
  const desktopVolume=Boolean(window.DKLibraryBridge?.internalPages||
    typeof window.DKStandalone?.setFullscreen==="function");
  const AudioContextType=window.AudioContext||window.webkitAudioContext;
  const supportsVolumeBoost=desktopVolume&&typeof AudioContextType==="function";
  let volumeLimit=supportsVolumeBoost?200:100;
  const volumeSlider=byId("volume");
  volumeSlider.max=String(volumeLimit);
  // The media element and separately decoded MKV audio use the same EQ
  // topology and preferences. Neutral/bypassed settings retain the original
  // signal path and never impose a stereo downmix merely by enabling EQ.
  const outputKey="dk-kinehall.audio-output.v1";
  const outputModes=["auto","headphones","stereo","surround"];
  const outputStored=desktopVolume?read(outputKey,{}):{};
  const outputPrefs={mode:outputModes.includes(outputStored?.mode)?outputStored.mode:"auto",protect:outputStored?.protect!==false,levels:{}};
  for(const mode of outputModes){const n=outputStored?.levels?.[mode];if(typeof n==="number"&&Number.isFinite(n))outputPrefs.levels[mode]=Math.max(0,Math.min(200,Math.round(n)));}
  const sinkKey="dk-kinehall.audio-device.v1";
  let preferredSink=desktopVolume?String(read(sinkKey,"")||""):"",sinkRevision=0,sinkChanging=false;
  const audioContexts=new Set();
  const sinkTargets=()=>{for(const c of audioContexts)if(c.state==="closed")audioContexts.delete(c);return [...audioContexts];};
  const setAudioSink=async id=>{
    if(sinkChanging)return false;sinkChanging=true;const old=preferredSink,rev=++sinkRevision;
    try{
      const targets=sinkTargets();
      if(targets.some(c=>typeof c.setSinkId!=="function")||!targets.length&&typeof media.setSinkId!=="function")throw Error("Output routing unavailable");
      for(const c of targets)await c.setSinkId(id);
      if(typeof media.setSinkId==="function")await media.setSinkId(id);
      preferredSink=id;write(sinkKey,id);return true;
    }catch(_){
      for(const c of sinkTargets())if(typeof c.setSinkId==="function")await c.setSinkId(old).catch(()=>c.setSinkId("").catch(()=>{}));
      if(typeof media.setSinkId==="function")await media.setSinkId(old).catch(()=>media.setSinkId("").catch(()=>{}));return false;
    }finally{if(rev===sinkRevision)sinkChanging=false;}
  };
  if(preferredSink&&typeof media.setSinkId==="function")void media.setSinkId(preferredSink).catch(()=>{});
  const createAudioOutput=(context,gain)=>{
    audioContexts.add(context);
    if(preferredSink&&typeof context.setSinkId==="function")void context.setSinkId(preferredSink).catch(()=>{status(window.DKLocale?.pair("Selected audio device unavailable for this decoder; system output may be used.","Выбранное звуковое устройство недоступно для декодера; может использоваться системный выход.")||"Selected audio device unavailable for this decoder; system output may be used.");});
    return window.DKAudioOutput?.create(context,gain,()=>outputPrefs);
  };
  const explicitStereo=()=>outputPrefs.mode==="headphones"||outputPrefs.mode==="stereo";
  // VLC-style channel modes are a separate, optional PCM-only mixer stage.
  // Original is the exact existing graph (including surround and passthrough).
  const channelModeApi=window.DKAudioChannelMode;
  const channelModeKey="dk-kinehall.audio-channel-mode.v1";
  let channelMode=desktopVolume&&channelModeApi?
    channelModeApi.normalized(read(channelModeKey,"original")):"original";
  // Stereo widening belongs to the existing EQ/balance section.
  // It is entirely absent on the default zero-strength output path.
  const stereoWidenApi=window.DKStereoWidener;
  const stereoWidenKey="dk-kinehall.stereo-width.v1";
  let stereoWidth=desktopVolume&&stereoWidenApi?
    stereoWidenApi.clamp(read(stereoWidenKey,0)):0;
  // VLC-style room spatialization shares the existing Audio Enhancements
  // controls and is strictly optional. No additional output/source node
  // exists while this setting is disabled.
  const roomSpatialApi=window.DKRoomSpatializer;
  const roomSpatialKey="dk-kinehall.room-spatializer.v1";
  const roomSpatial=desktopVolume&&roomSpatialApi?
    roomSpatialApi.normalize(read(roomSpatialKey,{})):null;
  const replayGainApi=window.DKReplayGain;
  let replayGainFactor=1,replayGainItem=null;
  const eqKey="dk-kinehall.audio-enhancements.v1";
  const eqFrequencies=[31,62,125,250,500,1000,2000,4000,8000,16000];
  const eqPresets={
    flat:[0,0,0,0,0,0,0,0,0,0],
    cinema:[4,3,1,-1,0,2,3,2,1,0],
    speech:[-6,-4,-2,0,2,4,5,3,0,-2],
    rock:[4,3,1,-1,-2,0,2,3,4,3],
    classical:[2,1,0,0,-1,-1,0,1,2,2],
    jazz:[3,2,1,1,0,1,2,1,2,2],
    bass:[6,5,3,1,0,0,0,0,0,0],
    treble:[0,0,0,0,0,1,2,3,4,5],
    headphones:[0,1,0,-1,-1,0,1,1,-1,-2]
  };
  const savedEQ=desktopVolume?(read(eqKey,{})||{}):{};
  const eqClamp=(value,min,max)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Math.round(Number(value)))):0;
  const frequencyProfiles={off:[],rumble:[["highpass",80]],speech:[["highpass",120],["lowpass",6500]],hiss:[["lowpass",8500]]};
  const eq={frequencyProfile:Object.hasOwn(frequencyProfiles,savedEQ.frequencyProfile)?savedEQ.frequencyProfile:"off",enabled:desktopVolume&&savedEQ.enabled===true,
    bands:eqFrequencies.map((_,index)=>eqClamp(savedEQ.bands?.[index],-12,12)),
    bass:eqClamp(savedEQ.bass,-12,12),treble:eqClamp(savedEQ.treble,-12,12),
    balance:eqClamp(savedEQ.balance,-100,100),headroom:savedEQ.headroom!==false,
    leveling:desktopVolume&&savedEQ.leveling===true,levelStrength:savedEQ.levelStrength==null?50:eqClamp(savedEQ.levelStrength,0,100),
    dialogue:desktopVolume&&savedEQ.dialogue===true,dialogueStrength:savedEQ.dialogueStrength==null?50:eqClamp(savedEQ.dialogueStrength,0,100),
    replayGainMode:desktopVolume&&replayGainApi?replayGainApi.mode(savedEQ.replayGainMode):"off"};
  const eqActive=()=>eq.enabled&&(eq.bands.some(Boolean)||eq.bass!==0||eq.treble!==0||eq.balance!==0);
  const dynamicsActive=()=>Boolean(eq.leveling&&eq.levelStrength||eq.dialogue&&eq.dialogueStrength);
  const audioEffectsActive=()=>eqActive()||dynamicsActive()||eq.frequencyProfile!=="off"||
    channelMode!=="original"&&!!channelModeApi||stereoWidth>0&&!!stereoWidenApi||
    roomSpatial?.enabled===true;
  const createAudioEffects=(context,input,output=context.destination)=>{
    // Allocate filters lazily, keep the normal gain stage for 0–200%
    // independent, and use a direct connection for neutral settings.
    let filters=null,headroom=null,panner=null,compressor=null,makeup=null,voiceFilters=null,route="",frequencyNodes=[],channelStage=null,widenStage=null,roomStage=null;
    const nodes=()=>{
      if(filters)return;
      const make=(type,frequency)=>{
        const node=context.createBiquadFilter();node.type=type;
        node.frequency.value=Math.min(frequency,context.sampleRate*.49);
        return node;
      };
      const bass=make("lowshelf",100),treble=make("highshelf",10000);
      const bands=eqFrequencies.map(frequency=>{
        const node=make("peaking",frequency);node.Q.value=1.4;return node;
      });
      const compensation=context.createGain();
      const stereo=typeof context.createStereoPanner==="function"?context.createStereoPanner():null;
      filters=[bass,...bands,treble];headroom=compensation;panner=stereo;
    };
    const dynamicsNodes=()=>{
      if(eq.leveling&&eq.levelStrength&&!compressor){compressor=context.createDynamicsCompressor();makeup=context.createGain();}
      if(eq.dialogue&&eq.dialogueStrength&&!voiceFilters){
        const low=context.createBiquadFilter();low.type="lowshelf";low.frequency.value=180;
        const presence=context.createBiquadFilter();presence.type="peaking";presence.frequency.value=2200;presence.Q.value=.8;
        const clarity=context.createBiquadFilter();clarity.type="peaking";clarity.frequency.value=3800;clarity.Q.value=1.2;
        voiceFilters=[low,presence,clarity];
      }
    };
    const reconnect=next=>{
      if(next===route)return;
      input.disconnect();
      channelStage?.disconnect();channelStage=null;
      widenStage?.disconnect();widenStage=null;
      roomStage?.disconnect();roomStage=null;
      for(const node of [...(filters||[]),headroom,panner,...(voiceFilters||[]),compressor,makeup,...frequencyNodes])if(node)node.disconnect();
      frequencyNodes=frequencyProfiles[eq.frequencyProfile].map(([type,hz])=>{const node=context.createBiquadFilter();node.type=type;node.frequency.value=Math.min(hz,context.sampleRate*.45);node.Q.value=.707;return node;});
      let tail=input;
      const append=node=>{tail.connect(node);tail=node;};
      for(const node of frequencyNodes)append(node);
      if(eqActive()){
        for(const node of filters)append(node);
        append(headroom);
      }
      if(eq.dialogue&&eq.dialogueStrength)for(const node of voiceFilters)append(node);
      if(eq.leveling&&eq.levelStrength){append(compressor);append(makeup);}
      if(eqActive()&&eq.balance!==0&&panner)append(panner);
      if(stereoWidth>0&&stereoWidenApi){
        widenStage=stereoWidenApi.create(context,stereoWidth);
        if(widenStage){tail.connect(widenStage.input);tail=widenStage.output;}
      }
      if(roomSpatial?.enabled&&roomSpatialApi){
        roomStage=roomSpatialApi.create(context,roomSpatial);
        if(roomStage){tail.connect(roomStage.input);tail=roomStage.output;}
      }
      if(channelMode!=="original"&&channelModeApi){
        channelStage=channelModeApi.create(context,channelMode);
        if(channelStage){tail.connect(channelStage.input);tail=channelStage.output;}
      }
      tail.connect(output);route=next;
    };
    const apply=()=>{
      window.DKAudioOutput?.setChannels(input,outputPrefs.mode);
      if(!audioEffectsActive()){reconnect("direct");return;}
      dynamicsNodes();
      if(eqActive()){
      nodes();
      const gains=[eq.bass,...eq.bands,eq.treble];
      filters.forEach((node,i)=>{node.gain.value=gains[i];});
      if(panner)panner.pan.value=eq.balance/100;
      // Estimate peak boost of the combined filter response across the
      // audible spectrum. This is optional headroom, not a peak limiter.
      let boost=1;
      if(eq.headroom&&gains.some(value=>value>0)){
        const count=128,frequencies=new Float32Array(count),magnitude=new Float32Array(count),phase=new Float32Array(count),combined=new Float32Array(count).fill(1);
        const high=Math.min(22000,context.sampleRate*.49);
        for(let i=0;i<count;i++)frequencies[i]=20*Math.pow(high/20,i/(count-1));
        for(const node of filters){
          node.getFrequencyResponse(frequencies,magnitude,phase);
          for(let i=0;i<count;i++)if(Number.isFinite(magnitude[i]))combined[i]*=magnitude[i];
        }
        for(const value of combined)if(Number.isFinite(value))boost=Math.max(boost,value);
      }
      headroom.gain.value=1/boost;
      }
      if(eq.dialogue&&eq.dialogueStrength){
        const strength=eq.dialogueStrength/100;
        voiceFilters[0].gain.value=-4*strength;
        voiceFilters[1].gain.value=5*strength;
        voiceFilters[2].gain.value=2*strength;
      }
      if(eq.leveling&&eq.levelStrength){
        const strength=eq.levelStrength/100;
        compressor.threshold.value=-12-20*strength;
        compressor.knee.value=18;
        compressor.ratio.value=1+4*strength;
        compressor.attack.value=.012;
        compressor.release.value=.35;
        // Conservative makeup; master gain is downstream. This is dynamic
        // range compression, not measured integrated loudness normalization.
        makeup.gain.value=Math.pow(10,2*strength/20);
      }
      reconnect([eqActive()?"eq":"",eqActive()&&eq.balance!==0&&panner?"stereo":"",eq.dialogue&&eq.dialogueStrength?"voice":"",eq.leveling&&eq.levelStrength?"level":"",eq.frequencyProfile,channelMode,stereoWidth>0?"widen":"",roomSpatial?.enabled?"room":""].join(":"));
      widenStage?.update(stereoWidth);
      roomStage?.update(roomSpatial);
    };
    try{apply();}catch(error){
      try{input.disconnect();input.connect(output);route="direct";}catch(_){}
      throw error;
    }
    return {apply};
  };
  let volumeAudioGraph=null;
  const resumeBoost=()=>{
    if(volumeAudioGraph?.context.state==="suspended")
      void volumeAudioGraph.context.resume().catch(()=>{});
  };
  const ensureVolumeBoost=()=>{
    if(volumeAudioGraph)return true;
    if(!supportsVolumeBoost)return false;
    let context=null;
    try{
      context=new AudioContextType();
      const gain=context.createGain();
      const input=context.createGain(),processingInput=context.createGain();
      input.connect(processingInput);
      const output=desktopVolume?createAudioOutput(context,gain):null;
      if(!output)gain.connect(context.destination);
      // Set up output before binding the media source (binding is one-time).
      let effects=null;
      if(desktopVolume){
        try{effects=createAudioEffects(context,processingInput,gain);}catch(_){processingInput.disconnect();processingInput.connect(gain);}
      }else processingInput.connect(gain);
      const source=context.createMediaElementSource(media);
      source.connect(input);
      volumeAudioGraph={context,gain,effects,source,input,processingInput,output,center:null,delayNode:null,delayMs:0};
      media.addEventListener("play",resumeBoost);
      resumeBoost();
      return true;
    }catch(_){
      if(context)void context.close().catch(()=>{});
      status("200% volume isn't available with this audio output.");
      return false;
    }
  };
  // Audio-only delay for the decoded media-element path. Zero is a direct
  // connection. Recreate the delay on discontinuities so old samples cannot leak.
  const audioSyncKey="dk-kinehall.audio-delay.v1";
  const rawAudioDelayPrefs=read(audioSyncKey,{});
  const audioDelayPrefs=Object.assign(Object.create(null),rawAudioDelayPrefs&&typeof rawAudioDelayPrefs==="object"&&!Array.isArray(rawAudioDelayPrefs)?rawAudioDelayPrefs:{});
  const clampAudioDelay=value=>Math.max(-5000,Math.min(5000,Math.round(Number(value)||0)));
  const audioDelayFor=item=>item?.key&&audioDelayPrefs&&Object.hasOwn(audioDelayPrefs,item.key)?clampAudioDelay(audioDelayPrefs[item.key]):0;
  const routeAudioDelay=(graph,value,flush=false)=>{
    if(!graph)return value===0;
    const ms=Math.max(0,clampAudioDelay(value));
    if(graph.delayMs===ms&&!flush)return true;
    const {context,input,processingInput}=graph;
    try{
      input.disconnect();
      if(graph.delayNode){graph.delayNode.disconnect();graph.delayNode=null;}
      if(ms){
        const delay=context.createDelay(5);
        delay.delayTime.value=ms/1000;
        input.connect(delay);delay.connect(processingInput);graph.delayNode=delay;
      }else input.connect(processingInput);
      graph.delayMs=ms;return true;
    }catch(_){
      try{input.disconnect();graph.delayNode?.disconnect();input.connect(processingInput);}catch(_){}
      graph.delayNode=null;graph.delayMs=0;return false;
    }
  };
  let refreshAudioDelayUI=()=>{};
  // Optional stereo mid/side matrix. Side signal is retained; mid gain
  // is reduced. This is NOT a learned dialogue/background separator.
  const setVoiceCenter=factor=>{
    const graph=volumeAudioGraph;
    if(!graph)return false;
    const {context,source,input}=graph;
    if(factor!==null&&!graph.center){
      let direct=null,splitter=null;
      const nodes=[];
      try{
        direct=context.createGain();direct.gain.value=1;
        splitter=context.createChannelSplitter(2);
        // Explicit speakers downmix to stereo only in this optional path.
        const stereo=context.createGain();stereo.channelCount=2;stereo.channelCountMode="explicit";stereo.channelInterpretation="speakers";
        const merger=context.createChannelMerger(2),wet=context.createGain();
        wet.gain.value=0;
        nodes.push(direct,splitter,stereo,merger,wet);
        const gains=[0,1,2,3].map(()=>context.createGain());nodes.push(...gains);
        gains.forEach((g,i)=>{splitter.connect(g,i<2?0:1);g.connect(merger,0,i%2);});
        stereo.connect(splitter);merger.connect(wet);wet.connect(input);direct.connect(input);
        source.connect(direct);source.connect(stereo);source.disconnect(input);
        graph.center={direct,wet,gains,factor:null,active:false};
      }catch(_){
        for(const node of nodes)try{node.disconnect();}catch(_){}
        try{if(direct)source.disconnect(direct);}catch(_){}
        try{source.disconnect();source.connect(input);}catch(_){}
        return false;
      }
    }
    const route=graph.center;
    if(!route)return false;
    const active=factor!==null;
    const value=active?Math.max(0,Math.min(1,factor)):1;
    if(route.active!==active||route.factor!==value){
      const t=context.currentTime;
      const ramp=(node,target)=>{node.gain.cancelScheduledValues(t);node.gain.setTargetAtTime(target,t,.025);};
      const same=(1+value)/2,cross=(value-1)/2;
      [same,cross,cross,same].forEach((v,i)=>ramp(route.gains[i],v));
      ramp(route.direct,active?0:1);ramp(route.wet,active?1:0);
      route.active=active;route.factor=value;
    }
    return active;
  };
  // Shared decoded audio tap: main player and dashboard use the same sample.
  const vizApi=window.DKAudioVisualizers,vizKey="dk-kinehall.audio-visualization.v1",vizPrefsKey="dk-media-window.visualiser.v2";
  let vizPrefs=vizApi.normalize(read(vizPrefsKey,{mode:read(vizKey,"spectrum")==="waveform"?"waveform":"spectrum"})),vizMode=vizPrefs.mode,vizTap=null,vizFrame=0,vizLastDraw=0,vizNext=0,vizCached=null,vizCachedAt=0;
  const vizCanvas=document.createElement("canvas");vizCanvas.className="dk-audio-visualizer";vizCanvas.hidden=true;vizCanvas.setAttribute("aria-hidden","true");
  const vizPanel=document.createElement("div");vizPanel.className="dk-viz-panel";vizPanel.hidden=true;vizPanel.append(vizCanvas);
  const vizTools=document.createElement("div");vizTools.className="dk-viz-tools";
  const vizButton=(label,text,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=text;b.title=label;b.setAttribute("aria-label",label);b.onclick=e=>{e.stopPropagation();fn();};vizTools.append(b);return b;};
  const vizName=document.createElement("span");vizName.className="dk-viz-name";
  vizButton("Previous visualiser","‹",()=>changeViz({mode:vizApi.next(vizMode,-1)}));vizTools.append(vizName);
  vizButton("Next visualiser","›",()=>changeViz({mode:vizApi.next(vizMode)}));vizButton("Visualiser settings","⚙",()=>vizApi.settings(vizPrefs,changeViz));vizPanel.append(vizTools);
  screen.querySelector(".audio-art")?.append(vizPanel);
  vizPanel.addEventListener("click",e=>{e.stopPropagation();if(!e.target.closest("button"))changeViz({mode:vizApi.next(vizMode)});});
  vizPanel.addEventListener("contextmenu",e=>{e.preventDefault();e.stopPropagation();vizApi.settings(vizPrefs,changeViz);});
  const radioVizActive=()=>isLiveRadio(current());
  const effectiveVizMode=()=>radioVizActive()&&vizMode==="circular"?"spectrum":vizMode;
  const audioVizItem=()=>Boolean((current()?.audio||radioVizActive())&&!state.stopped&&!media.ended);
  const canViz=()=>desktopVolume&&audioVizItem()&&effectiveVizMode()!=="off"&&!media.paused;
  const disconnectViz=()=>{vizTap?.close();vizTap=null;vizCached=null;vizCachedAt=0;};
  const stopViz=()=>{if(vizFrame)cancelAnimationFrame(vizFrame);vizFrame=0;disconnectViz();vizCanvas.hidden=true;};
  function changeViz(p){vizPrefs=vizApi.normalize({...vizPrefs,...p});vizMode=vizPrefs.mode;write(vizPrefsKey,vizPrefs);write(vizKey,vizMode);vizNext=performance.now()+15000;const s=byId("audioVisualization");if(s)s.value=vizMode;syncViz();}
  function sampleViz(){
    if(!canViz())return null;
    if(!mkvAudio?.active()&&!volumeAudioGraph){if(!ensureVolumeBoost())return null;applyVolume();}resumeBoost();
    const source=mkvAudio?.active()?mkvAudio.visualizationSource?.():volumeAudioGraph;
    if(!source?.context||!source.gain||source.context.state!=="running"){disconnectViz();return null;}
    if(vizTap?.gain!==source.gain){disconnectViz();try{vizTap=vizApi.sampler(source);}catch(_){return null;}}
    const now=performance.now();if(vizPrefs.rotate){if(!vizNext)vizNext=now+15000;if(now>=vizNext){vizPrefs=vizApi.normalize({...vizPrefs,mode:vizApi.next(vizMode)});vizMode=vizPrefs.mode;write(vizPrefsKey,vizPrefs);write(vizKey,vizMode);const s=byId("audioVisualization");if(s)s.value=vizMode;vizNext=now+15000;}}
    if(!vizCached||now-vizCachedAt>=30){vizCached=vizTap.sample(vizPrefs,now);vizCachedAt=now;}return vizCached;
  }
  const drawViz=()=>{vizFrame=0;if(!canViz()||document.hidden){stopViz();return;}const frame=sampleViz(),now=performance.now();vizCanvas.hidden=!frame;if(frame&&now-vizLastDraw>=30){vizLastDraw=now;vizApi.render(vizCanvas,frame,{...vizPrefs,mode:effectiveVizMode()});}vizName.textContent=vizApi.modes.find(x=>x[0]===vizMode)?.[1]||"";vizFrame=requestAnimationFrame(drawViz);};
  function syncViz(){
    const radio=radioVizActive(),mount=radio?radioVizSlot:screen.querySelector(".audio-art");if(mount&&vizPanel.parentElement!==mount)mount.append(vizPanel);radioVizSlot.hidden=!radio||effectiveVizMode()==="off";
    vizPanel.hidden=!audioVizItem();vizName.textContent=vizApi.modes.find(x=>x[0]===vizMode)?.[1]||"";
    if(!canViz()||document.hidden){stopViz();return;}
    if(!document.hidden&&!vizFrame)vizFrame=requestAnimationFrame(drawViz);
  }
  window.DKMetroAudioVisualiser=(action,p)=>{if(action==="settings")changeViz(p||{});return {prefs:vizPrefs,frame:null};};
  for(const name of ["play","playing","pause","ended","emptied","loadedmetadata"])media.addEventListener(name,()=>queueMicrotask(syncViz));
  document.addEventListener("visibilitychange",syncViz);
  window.addEventListener("pagehide",stopViz);
  const savedVolumeV2=read(store.volume,null);
  const legacyVolume=Number(read("dkmedia.web.volume.v1",1));
  let volumePercent=savedVolumeV2===null?
    Math.round(legacyVolume*100):Number(savedVolumeV2);
  if(!Number.isFinite(volumePercent))volumePercent=100;
  volumePercent=Math.max(0,Math.min(volumeLimit,Math.round(volumePercent)));
  if(desktopVolume&&Object.hasOwn(outputPrefs.levels,outputPrefs.mode))volumePercent=Math.min(volumeLimit,outputPrefs.levels[outputPrefs.mode]);
  const saveOutputVolume=()=>{if(desktopVolume){outputPrefs.levels[outputPrefs.mode]=volumePercent;write(outputKey,outputPrefs);}};
  // A negotiated native digital session replaces decoded audio only while active.
  let digitalLink=null,digitalOpening=false,digitalWaiting=false,digitalPoll=0,digitalBusy=false,digitalGeneration=0,digitalSeekSerial=0;
  let digitalNotice=()=>{};
  const digitalEligible=()=>{const item=current();return Boolean(!externalAudioControl?.active()&&item?.kind==="file"&&item.file&&!item.file.dvdToken&&!isStream(item)&&!state.stopped&&!media.ended&&media.playbackRate===1&&!userMuted&&!audioEffectsActive()&&!explicitStereo()&&!byId("dkVoiceEnabled")?.checked);};
  const digitalIndex=()=>current()?.codecAudioIndex||0;
  const digitalDeviceKey="dk-kinehall.digital-output.device.v1";
  const digitalEnd=async(message)=>{
    ++digitalGeneration;const link=digitalLink;clearInterval(digitalPoll);digitalPoll=0;
    if(link){try{await rawCodecBridge.digitalStop(link.id);}catch(_){}if(digitalLink===link){digitalLink=null;applyVolume();}}
    digitalNotice(message||streamSay("Decoded audio restored.","Декодированный звук восстановлен."));
  };
  const digitalTick=async()=>{
    const link=digitalLink;if(!link||digitalBusy)return;
    if(!digitalEligible()||current()!==link.item||link.epoch!==link.item.playbackEpoch||digitalIndex()!==link.index||volumePercent!==link.volume){void digitalEnd(streamSay("Playback settings changed; decoded audio restored.","Настройки воспроизведения изменены; декодированный звук восстановлен."));return;}
    digitalBusy=true;
    try{
      const target=Number(playbackSeconds())-audioDelayFor(link.item)/1000;
      const at=Math.max(0,target);
      const serial=digitalSeekSerial;
      const report=await rawCodecBridge.digitalSync(link.id,at,target<0||media.paused||media.seeking||digitalWaiting||media.readyState<2,serial!==(link.seekSerial??0));
      if(digitalLink!==link)return;
      if(!report.busy){link.seekSerial=serial;digitalNotice(streamSay("Compressed output: ","Сжатый звуковой поток: ")+report.format);}
    }catch(_){if(digitalLink===link)void digitalEnd(streamSay("Digital output lost; decoded audio restored.","Цифровой вывод потерян; декодированный звук восстановлен."));}
    finally{digitalBusy=false;}
  };
  for(const name of ["waiting","seeking"])media.addEventListener(name,()=>{if(name==="seeking")++digitalSeekSerial;digitalWaiting=true;void digitalTick();});
  for(const name of ["playing","seeked","canplay"])media.addEventListener(name,()=>{if(name==="seeked")++digitalSeekSerial;digitalWaiting=false;void digitalTick();});
  for(const name of ["pause","ratechange","ended","emptied","error"])media.addEventListener(name,()=>void digitalTick());
  window.addEventListener("pagehide",()=>{if(digitalLink)void rawCodecBridge.digitalStop(digitalLink.id).catch(()=>{});});
  const audioDelayAvailable=()=>Boolean(desktopVolume&&supportsVolumeBoost&&typeof AudioContextType?.prototype?.createDelay==="function"&&current()?.kind==="file"&&!current()?.audio&&!state.stopped&&!digitalOpening);
  const syncAudioDelay=(flush=false)=>{
    const desired=audioDelayAvailable()?audioDelayFor(current()):0;
    if(externalAudioControl?.active())return routeAudioDelay(volumeAudioGraph,0,flush);
    if(mkvAudio?.active()){mkvAudio.setOffset?.(desired/1000);return routeAudioDelay(volumeAudioGraph,0,flush);}
    if(digitalLink)return routeAudioDelay(volumeAudioGraph,0,flush);
    if(desired>0&&!media.paused&&!media.seeking&&!media.ended){
      const hadGraph=Boolean(volumeAudioGraph);
      if(!ensureVolumeBoost())return false;
      // Initialize volume only for a newly bound source; never overwrite an
      // existing center-matrix, voiceover or master-volume decision.
      if(!hadGraph){media.volume=1;volumeAudioGraph.gain.gain.value=userMuted?0:volumePercent/100*voiceoverOriginalFactor();}
      return routeAudioDelay(volumeAudioGraph,desired,flush);
    }
    return routeAudioDelay(volumeAudioGraph,0,flush);
  };
  const applyVolume = () => {
    if(seamlessHandoff&&!seamlessAllowed(seamlessHandoff.next,seamlessHandoff.next)){resetSeamlessAudio();return;}
    const externalSelected=Boolean(externalAudioControl?.active());
    const separateAudio=Boolean(mkvAudio?.active());
    if(!separateAudio&&!externalSelected&&(volumePercent>100||replayGainFactor!==1||
      ((audioEffectsActive()||explicitStereo()||outputPrefs.mode==="surround"||(effectiveVizMode()!=="off"&&audioVizItem()))&&current()&&!state.stopped))){
      if(!ensureVolumeBoost()&&volumePercent>100)volumePercent=100;
    }
    syncAudioDelay();
    const center=setVoiceCenter(separateAudio?null:voiceoverCenterFactor());
    const originalLevel=volumePercent/100*(center?1:voiceoverOriginalFactor());
    const replayLevel=replayGainItem===current()&&!externalSelected&&!separateAudio&&!digitalLink?
      originalLevel*replayGainFactor:originalLevel;
    media.volume=volumeAudioGraph?1:Math.min(1,replayLevel);
    if(volumeAudioGraph)volumeAudioGraph.gain.gain.value=userMuted||externalSelected||separateAudio||digitalLink||seamlessHandoff?.next===current()?0:replayLevel;
    if(seamlessHandoff)seamlessHandoff.audio.volume=seamlessGain();
    media.muted=externalSelected||separateAudio||userMuted||!!digitalLink||Boolean(seamlessHandoff?.next===current());
    refreshAudioDelayUI();
    resumeBoost();
    if(mkvAudio)mkvAudio.setVolume(userMuted||digitalLink||externalSelected?0:originalLevel);
    externalAudioControl?.setLevel(userMuted?0:volumePercent/100);
    updateVoiceoverGain();
    volumeSlider.value=String(volumePercent);volumeSlider.style.setProperty("--dk-volume-progress",Math.max(0,Math.min(100,100*volumePercent/Number(volumeSlider.max||200)))+"%");
    byId("volumeValue").textContent=(userMuted?0:volumePercent)+"%";
    const colour=window.DKAudioTracks?.volumeColour(volumePercent,userMuted)||(userMuted||volumePercent>100?"#ff4545":volumePercent>50?"#ffd329":"#f5f7fb");
    volumeSlider.closest(".volume")?.style.setProperty("--dk-volume-colour",colour);
    byId("volumeOverlay")?.style.setProperty("--dk-volume-colour",colour);
    updateButtons();
  };
  // Read tagged loudness once per local video, without delaying playback.
  // Real ReplayGain tags set a bounded gain; absent tags always mean 0 dB.
  refreshReplayGain=async item=>{
    replayGainFactor=1;replayGainItem=null;
    if(current()===item)applyVolume();
    if(!item?.file||item.file.dvdToken||!replayGainApi||
       eq.replayGainMode==="off"||!localCodecBridge?.probe)return;
    const epoch=item.playbackEpoch,mode=eq.replayGainMode;
    try{
      const info=await localCodecBridge.probe(item.file);
      if(current()!==item||state.stopped||item.playbackEpoch!==epoch||eq.replayGainMode!==mode)return;
      const tags=info.audioTracks?.[item.codecAudioIndex||0]?.replayGain||info.replayGain;
      const plan=replayGainApi.gain(tags,mode);
      replayGainItem=item;replayGainFactor=plan.factor;
      applyVolume();
    }catch(_){/* No tags or unsupported media leaves the original level. */}
  };
  seamlessGain=()=>userMuted?0:Math.min(1,volumePercent/100);
  seamlessAllowed=(from=current(),next=from)=>!digitalLink&&!externalAudioControl?.active()&&!mkvAudio?.active()&&volumePercent<=100&&
    !audioEffectsActive()&&eq.replayGainMode==="off"&&!audioDelayFor(from)&&!audioDelayFor(next)&&
    !preferredSink&&outputPrefs.mode==="auto"&&!byId("dkVoiceEnabled")?.checked;
  seamlessRestore=()=>applyVolume();
  window.addEventListener("pagehide",resetSeamlessAudio);
  const showVolumeOverlay = () => {
    const overlay = byId("volumeOverlay");
    overlay.textContent = "Volume " + (userMuted ? 0 : volumePercent) + "%";
    overlay.classList.add("visible");
    clearTimeout(volumeOverlayTimer);
    volumeOverlayTimer = setTimeout(() => overlay.classList.remove("visible"), 1250);
  };
  const setVolume = percent => {
    const next=Math.max(0,Math.min(volumeLimit,Math.round(Number(percent))));
    if (!Number.isFinite(next)) return;
    volumePercent=next;
    if(digitalLink)void digitalEnd();
    userMuted = false;
    applyVolume();
    resumeBoost();
    write(store.volume, volumePercent);saveOutputVolume();
    showVolumeOverlay();
  };
  screen.addEventListener("wheel", event => {
    if (!current() || !event.deltaY || event.defaultPrevented || event.ctrlKey) return;
    // Menus and settings live inside the video screen. Leave their native
    // scrolling alone, including at the top and bottom of a scroll panel.
    if (menuOpen || !contextMenu.hidden || !infoPanel.hidden ||
        settingsDetails?.open || (chapterPicker && !chapterPicker.hidden)) return;
    const target = event.target;
    // Only the actual media surface (including audio art and subtitles)
    // owns the volume gesture; interactive controls and overlays do not.
    if (target !== media && target !== screen && !target?.classList?.contains("dk-live-spatial") &&
        !target?.closest?.(".audio-art,.mkv-pgs-overlay,.dk-radio-display")) return;
    if(target?.closest?.("button,input,select,a,textarea"))return;
    event.preventDefault();
    setVolume(volumePercent + (event.deltaY < 0 ? 5 : -5));
  }, {passive: false});

  // Audio controls remain in the player-bar settings gear, not a new bar.
  if(desktopVolume&&settingsDetails){
    const section=document.createElement("section");
    section.className="player-settings-section dk-audio-settings";
    const local=(en,ru)=>window.DKLocale?.pair(en,ru)??(document.documentElement.lang==="ru"?ru:en);
    const outputTitle=document.createElement("strong");outputTitle.textContent=local("Audio output","Вывод звука");section.append(outputTitle);
    const modeLabel=document.createElement("label");modeLabel.htmlFor="audioOutputMode";modeLabel.textContent="Output and channel mode";
    const modeSelect=document.createElement("select");modeSelect.id="audioOutputMode";
    // One selector for related output layouts and stereo-channel options.
    const audioChoices=[
      ["auto","Automatic (system)","Автоматически (система)"],
      ["headphones","Headphones (stereo)","Наушники (стерео)"],
      ["stereo","Stereo speakers","Стереодинамики"],
      ["surround","Surround (system channels)","Объёмный звук (каналы системы)"]
    ];
    if(channelModeApi)audioChoices.push(
      ["mono","Mono (left + right)","Моно (левый + правый)"],
      ["left","Left channel (both speakers)","Левый канал (оба динамика)"],
      ["right","Right channel (both speakers)","Правый канал (оба динамика)"],
      ["reverse","Reverse stereo","Обратное стерео"]
    );
    for(const [value,en,ru] of audioChoices){
      const option=document.createElement("option");option.value=value;option.textContent=local(en,ru);modeSelect.append(option);
    }
    const protect=document.createElement("input");protect.type="checkbox";protect.id="audioPeakProtection";
    const protectLabel=document.createElement("label"),protectText=document.createElement("span");
    protectText.textContent=local("Peak protection for boosted or processed audio","Защита от пиков при усилении или обработке звука");protectLabel.append(protect,protectText);
    const outputNote=document.createElement("p");outputNote.className="helper";
    outputNote.textContent="Choose output layout and channel routing here. Mono, Left, Right and Reverse Stereo work with supported decoded PCM, not compressed HDMI passthrough or separate decoder paths. These channel choices share Stereo's remembered volume. Peak protection reduces clipping inside the player.";
    section.append(modeLabel,modeSelect,protectLabel,outputNote);
    const syncTitle=document.createElement("strong");syncTitle.textContent="Audio synchronisation";
    const syncRow=document.createElement("div");syncRow.className="inline-buttons";
    const syncValue=document.createElement("output");syncValue.setAttribute("aria-live","polite");
    const syncNote=document.createElement("p");syncNote.className="helper";
    const syncButtons=[["Earlier (−50 ms)",-50],["Later (+50 ms)",50],["Reset",0]].map(([label,step])=>{
      const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=label;b.id=step<0?"dkAudioSyncEarlier":step>0?"dkAudioSyncLater":"dkAudioSyncReset";
      b.addEventListener("click",()=>{
        const item=current();if(!audioDelayAvailable()||!item?.key)return;
        const ms=step?clampAudioDelay(audioDelayFor(item)+step):0;
        if(ms<0&&!externalAudioControl?.active()&&!digitalLink&&!mkvAudio?.active()&&(!codecPlayback||!item.file||item.file.dvdToken)){status("Audio advance requires a local file and the included decoder.");return;}
        if(ms>0&&!externalAudioControl?.active()&&!digitalLink&&!mkvAudio?.active()&&!ensureVolumeBoost()){status("Audio delay unavailable for this output.");return;}
        const previousAdvance=item.audioAdvanceMs||0;
        const next=Object.assign(Object.create(null),audioDelayPrefs||{});
        delete next[item.key];if(ms)next[item.key]=ms;
        const keys=Object.keys(next);for(const key of keys.slice(0,Math.max(0,keys.length-120)))delete next[key];
        if(audioDelayPrefs&&typeof audioDelayPrefs==="object"){
          for(const key of Object.keys(audioDelayPrefs))delete audioDelayPrefs[key];
          for(const key of Object.keys(next))Object.defineProperty(audioDelayPrefs,key,{value:next[key],writable:true,enumerable:true,configurable:true});
          write(audioSyncKey,audioDelayPrefs);
        }
        if(externalAudioControl?.active()){externalAudioControl.sync(true);refreshAudioDelayUI();return;}
        if(digitalLink){++digitalSeekSerial;void digitalTick();refreshAudioDelayUI();return;}
        if(mkvAudio?.active()){mkvAudio.setOffset?.(ms/1000);refreshAudioDelayUI();return;}
        item.audioAdvanceMs=Math.max(0,-ms);
        if(item.audioAdvanceMs!==previousAdvance&&codecPlayback){
          const at=playbackSeconds(),playing=!media.paused;
          void codecPlayback.start(item,at,playing,item.nativeOutputFormat||"auto",item.codecAudioIndex||0).then(ok=>{if(!ok&&current()===item)status("Audio synchronisation decoder restart failed.");});
        }
        applyVolume();const ok=syncAudioDelay(true);refreshAudioDelayUI();
        status(ok?"Audio delay: "+ms+" ms":"Audio delay unavailable for this output.",ok);
      });syncRow.append(b);return b;
    });
    syncRow.append(syncValue);
    refreshAudioDelayUI=()=>{
      const ms=audioDelayFor(current()),available=audioDelayAvailable();
      syncValue.textContent=ms+" ms";
      syncButtons[0].disabled=!available||ms===-5000;
      syncButtons[1].disabled=!available||ms===5000;
      syncButtons[2].disabled=!available||ms===0;
      syncNote.textContent=available?"Advance or delay audio by up to 5 seconds. Advancing ordinary decoded audio uses the included decoder; separate MKV and digital audio use their own clocks. Saved per video.":"Open a local video to adjust synchronisation.";
    };
    section.append(syncTitle,syncRow,syncNote);refreshAudioDelayUI();
    // VLC-style external audio belongs in this existing Audio settings group.
    // File choices are session-only Blob URLs, never persisted as stale grants.
    if(window.DKExternalAudio){
      const externalTitle=document.createElement("strong");externalTitle.textContent="External audio track";
      const externalRow=document.createElement("div");externalRow.className="inline-buttons";
      const externalChoose=document.createElement("button"),externalRemove=document.createElement("button");
      externalChoose.type=externalRemove.type="button";externalChoose.className=externalRemove.className="btn small";
      externalChoose.textContent="Load external audio";externalRemove.textContent="Use original audio";
      const externalLabel=document.createElement("p");externalLabel.className="helper";
      externalLabel.setAttribute("role","status");
      const fileInput=document.createElement("input");
      fileInput.type="file";fileInput.accept="audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.ac3,.dts,.mka";
      fileInput.hidden=true;fileInput.setAttribute("aria-label","Choose external audio track");
      const updateExternal=()=>{
        const selected=Boolean(externalAudioControl?.active());
        externalRemove.disabled=!selected;
        externalChoose.disabled=!current()||current()?.kind!=="file"||!current()?.file||
          !!current()?.file?.dvdToken||state.stopped;
        externalLabel.textContent=selected?"External audio: "+externalAudioControl.name():
          "Use a local audio file synchronised to this video. Audio delay controls above adjust its timing.";
      };
      externalAudioControl=window.DKExternalAudio.create({
        media,
        getDelayMs:()=>audioDelayFor(current()),
        onState:active=>{if(active&&digitalLink)void digitalEnd();applyVolume();updateExternal();},
        onLoading:name=>{externalLabel.textContent="Loading external audio: "+name;},
        onError:message=>{status(message);updateExternal();},
        onContext:context=>{
          audioContexts.add(context);
          if(preferredSink&&typeof context.setSinkId==="function")
            void context.setSinkId(preferredSink).catch(()=>{});
        },
        onCloseContext:context=>audioContexts.delete(context)
      });
      externalChoose.addEventListener("click",()=>{if(!externalChoose.disabled)fileInput.click();});
      fileInput.addEventListener("change",()=>{
        const file=fileInput.files?.[0];fileInput.value="";
        if(!file||externalChoose.disabled)return;
        externalAudioControl.attach(file);
      });
      externalRemove.addEventListener("click",()=>externalAudioControl.detach());
      byId("stop").addEventListener("click",()=>externalAudioControl.detach());
      window.addEventListener("pagehide",()=>externalAudioControl.detach());
      for(const event of ["loadedmetadata","emptied","ended","playing"])
        media.addEventListener(event,updateExternal);
      externalRow.append(externalChoose,externalRemove,fileInput);
      section.append(externalTitle,externalRow,externalLabel);
      updateExternal();
    }
    for(const name of ["playing","pause","seeking","seeked","emptied","ended","loadedmetadata","error"]){
      media.addEventListener(name,()=>{syncAudioDelay(["pause","seeking","emptied","ended","error"].includes(name));refreshAudioDelayUI();});
    }
    const sinkLabel=document.createElement("label"),sinkSelect=document.createElement("select"),sinkRefresh=document.createElement("button"),sinkNote=document.createElement("p");
    sinkLabel.htmlFor="dkOutputDevice";sinkLabel.textContent=local("Playback device","Устройство воспроизведения");sinkSelect.id="dkOutputDevice";sinkRefresh.type="button";sinkRefresh.className="btn small";sinkRefresh.textContent=local("Refresh output devices","Обновить устройства вывода");sinkNote.className="helper";sinkNote.setAttribute("role","status");
    const refreshSinks=async()=>{let devices=[];try{devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audiooutput"&&d.deviceId&&d.deviceId!=="default"&&d.deviceId!=="communications");}catch(_){}const option=document.createElement("option");option.value="";option.textContent=local("System default","Системное устройство");sinkSelect.replaceChildren(option);let n=0;for(const d of devices){const o=document.createElement("option");o.value=d.deviceId;o.textContent=d.label||local("Audio output ","Звуковой выход ")+(++n);sinkSelect.append(o);}if(preferredSink&&!devices.some(d=>d.deviceId===preferredSink)){const ok=await setAudioSink("");sinkNote.textContent=ok?local("Saved device unavailable; using system default.","Сохранённое устройство недоступно; используется системное."):local("Saved output unavailable; check system routing.","Сохранённый выход недоступен; проверьте системные настройки.");}sinkSelect.value=preferredSink;sinkSelect.disabled=!devices.length||typeof AudioContextType?.prototype?.setSinkId!=="function";if(!devices.length)sinkNote.textContent=local("No selectable outputs exposed by the system. System routing remains available.","Система не предоставила выходы для выбора. Системный вывод доступен.");};
    sinkSelect.addEventListener("change",async()=>{const id=sinkSelect.value;sinkSelect.disabled=sinkRefresh.disabled=true;const ok=await setAudioSink(id);sinkNote.textContent=ok?local("Decoded audio output selected.","Выбран выход декодированного звука."):local("Could not switch audio output. Previous routing retained where available.","Не удалось переключить выход. По возможности сохранён прежний маршрут.");sinkSelect.value=preferredSink;sinkSelect.disabled=sinkRefresh.disabled=false;});
    sinkRefresh.addEventListener("click",()=>void refreshSinks());navigator.mediaDevices?.addEventListener?.("devicechange",()=>void refreshSinks());
    section.append(sinkLabel,sinkSelect,sinkRefresh,sinkNote);void refreshSinks();

    const surroundNote=document.createElement("p");surroundNote.className="helper";surroundNote.textContent=local("Surround mode requests supported 5.1 or 7.1 decoded PCM output. Local native decoding retains standard 5.1 AAC or Opus and 7.1 Opus channels where supported. HDMI receiver and system routing determine actual output. For compressed digital output, choose a compatible HDMI device below.","Режим объёмного звука запрашивает поддерживаемый декодированный вывод ИКМ 5.1 или 7.1. Локальное декодирование сохраняет стандартные каналы ААС или Опус 5.1 и Опус 7.1 при наличии поддержки. Фактический вывод зависит от приёмника и системных настроек. Для передачи сжатого потока выберите совместимое устройство HDMI ниже.");section.append(surroundNote);
    const digitalTitle=document.createElement("strong");digitalTitle.textContent=local("Digital audio diagnostics","Диагностика цифрового звука");
    const digitalCheck=document.createElement("button");digitalCheck.type="button";digitalCheck.className="btn small";digitalCheck.textContent=local("Check HDMI and digital audio","Проверить HDMI и цифровой звук");
    const digitalReport=document.createElement("div");digitalReport.className="helper";digitalReport.setAttribute("role","status");digitalReport.style.whiteSpace="pre-wrap";
    const renderDigital=async()=>{
      digitalCheck.disabled=true;digitalReport.textContent=local("Checking audio devices…","Проверка звуковых устройств…");
      try{
        const item=current();const [report,source]=await Promise.all([window.DKCodecBridge.digitalAudioDiagnostics(),item?.file?localCodecBridge.probe(item.file).catch(()=>null):null]);
        const yes=value=>value?local("Available","Доступно"):local("Unavailable","Недоступно");
        const rows=[report.passthroughActive?local("Playback output: native compressed audio","Вывод: нативный сжатый поток"):local("Playback output: decoded PCM","Вывод при воспроизведении: декодированный ИКМ"),
          report.passthroughActive?local("Encoded passthrough: active","Передача закодированного потока: активна"):local("Encoded passthrough: not active","Передача закодированного потока: не активна"),
          local("IEC 61937 muxer: ","Мультиплексор МЭК 61937: ")+yes(report.spdifMuxer),
          local("Native ALSA output: ","Нативный звуковой вывод: ")+yes(report.alsaOutput)];
        const codecNames={LPCM:local("LPCM","Линейный ИКМ"),AC3:local("Dolby Digital","Долби Диджитал"),EAC3:local("Dolby Digital Plus","Долби Диджитал Плюс"),DTS:local("DTS","ДТС"),DTSHD:local("DTS-HD","ДТС высокой чёткости"),TRUEHD:local("Dolby TrueHD","Долби Тру Эйч Ди"),MPEG1:local("MPEG-1","МПЕГ-1"),MPEG2:local("MPEG-2","МПЕГ-2"),MP3:local("MP3","МП3"),AAC:local("AAC","ААС"),ATRAC:local("ATRAC","АТРАК"),DSD:local("DSD","ДСД"),DST:local("DST","ДСТ"),WMA:local("WMA","ВМА")};
        if(report.receivers.length){
          for(const [index,receiver] of report.receivers.entries()){
            rows.push("",local("Receiver ","Приёмник ")+(index+1)+": "+(receiver.name||local("Unnamed","Без названия")),
              local("Advertised formats: ","Заявленные форматы: ")+(receiver.formats.map(code=>codecNames[code]||code).join(", ")||local("Unknown","Неизвестно")),
              local("Maximum reported PCM channels: ","Заявленное максимальное число каналов ИКМ: ")+(receiver.pcmChannels||local("Unknown","Неизвестно")));
          }
        }else rows.push(local("No valid HDMI receiver capability report found.","Не найден действительный отчёт о возможностях приёмника."));
        if(source&&item===current()){const track=source.audioTracks?.[item.codecAudioIndex||0]||source.audioTracks?.[0];if(track){const code=({ac3:"AC3",eac3:"EAC3",dts:"DTS",truehd:"TRUEHD"})[track.codec];rows.push("",local("Selected source codec: ","Выбранный кодек источника: ")+track.codec+(track.profile?" · "+track.profile:""),local("Source channels: ","Каналы источника: ")+(track.channels||"—"));if(code)rows.push(local("Receiver advertises this format: ","Приёмник заявляет этот формат: ")+yes(report.receivers.some(receiver=>receiver.formats.includes(code))));}}
        rows.push("",local("Digital playback endpoints detected: ","Обнаружено цифровых выходов: ")+report.devices.length,
          local("These are advertised capabilities, not confirmation of active routing or bitstream support.","Это заявленные возможности, а не подтверждение активного маршрута или передачи закодированного потока."));
        digitalReport.textContent=rows.join("\n");
      }catch(_){digitalReport.textContent=local("Digital audio diagnostics unavailable.","Диагностика цифрового звука недоступна.");}
      finally{digitalCheck.disabled=false;}
    };
    if(window.DKCodecBridge?.digitalAudioDiagnostics){digitalCheck.addEventListener("click",()=>void renderDigital());section.append(digitalTitle,digitalCheck,digitalReport);}
    if(window.DKCodecBridge?.digitalStart){
      const hdmiTitle=document.createElement("strong"),hdmiDevice=document.createElement("select"),hdmiRefresh=document.createElement("button"),hdmiToggle=document.createElement("button"),hdmiInfo=document.createElement("p"),hdmiHelp=document.createElement("p");
      hdmiTitle.textContent=local("Compressed HDMI / digital audio","Сжатый цифровой звук HDMI");
      hdmiDevice.setAttribute("aria-label",hdmiTitle.textContent);hdmiInfo.className=hdmiHelp.className="helper";hdmiInfo.setAttribute("role","status");
      hdmiHelp.textContent=local("Local files, normal speed, no sound processing or voiceover. Control bitstream volume on your receiver. Changing media or player volume returns to decoded audio.","Локальные файлы, обычная скорость, без обработки звука и озвучивания. Регулируйте громкость на приёмнике. При смене медиа или громкости возвращается декодированный звук.");
      for(const b of [hdmiRefresh,hdmiToggle]){b.type="button";b.className="btn small";}
      hdmiRefresh.textContent=local("Find digital outputs","Найти цифровые выходы");
      const updateDigitalButton=()=>{hdmiToggle.textContent=digitalLink?local("Return to decoded audio","Вернуться к декодированному звуку"):local("Start compressed audio","Включить сжатый звук");hdmiToggle.disabled=digitalOpening||(!digitalLink&&!hdmiDevice.value);hdmiDevice.disabled=!!digitalLink||digitalOpening;};

      const explainDigitalRoute=async()=>{
        if(!hdmiDevice.value||!rawCodecBridge.digitalRoute)return;
        const chosen=hdmiDevice.value,item=current();if(!item?.file)return;
        try{
          const source=await localCodecBridge.probe(item.file),track=source?.audioTracks?.[digitalIndex()];
          if(chosen!==hdmiDevice.value||item!==current()||!track)return;
          const codec=track.codec==="dts"&&/DTS.HD|DTS:X|DTS Express/i.test(track.profile||"")?"dts-hd":track.codec;
          const result=await rawCodecBridge.digitalRoute(chosen,codec);
          if(chosen!==hdmiDevice.value||item!==current()||digitalLink)return;
          hdmiInfo.textContent=result.status==="advertised"?
            local("Receiver advertises ","Приёмник заявляет ")+result.codec+
              local("; native playback must still negotiate the actual output.","; фактический вывод ещё должен быть согласован."):
            ["disconnected","unsupported"].includes(result.status)?
              local("Digital output cannot start: ","Цифровой вывод не может быть включён: ")+result.reason:
              local("Receiver capability unverified; native output negotiation is required.","Совместимость приёмника не подтверждена; требуется согласование нативного вывода.");
        }catch(_){if(chosen===hdmiDevice.value&&!digitalLink)hdmiInfo.textContent=local("Receiver check unavailable; decoded audio is unaffected.","Проверка приёмника недоступна; декодированный звук не затронут.");}
      };

      digitalNotice=msg=>{hdmiInfo.textContent=msg;updateDigitalButton();};
      hdmiRefresh.addEventListener("click",async()=>{
        hdmiRefresh.disabled=true;try{
          const list=await rawCodecBridge.digitalDevices();hdmiDevice.replaceChildren();
          for(const device of list){const option=document.createElement("option");option.value=device;option.textContent=device;hdmiDevice.append(option);}
          const remembered=read(digitalDeviceKey,"");
          if(list.includes(remembered))hdmiDevice.value=remembered;
          hdmiInfo.textContent=list.length?local("Select a connected receiver.","Выберите подключённый приёмник."):local("No supported digital output or native runtime found.","Поддерживаемые цифровые выходы или нативная среда не найдены.");
        }catch(_){hdmiInfo.textContent=local("Digital outputs unavailable.","Цифровые выходы недоступны.");}finally{hdmiRefresh.disabled=false;updateDigitalButton();if(hdmiDevice.value)void explainDigitalRoute();}
      });
      hdmiDevice.addEventListener("change",()=>{if(hdmiDevice.value)write(digitalDeviceKey,hdmiDevice.value);updateDigitalButton();void explainDigitalRoute();});
      hdmiToggle.addEventListener("click",async()=>{
        if(digitalOpening)return;
        if(digitalLink){await digitalEnd();return;}
        if(!digitalEligible()||!hdmiDevice.value){digitalNotice(local("Open compatible local media at normal speed with audio effects and voiceover disabled.","Откройте совместимый локальный файл с обычной скоростью, без звуковых эффектов и озвучивания."));return;}
        const item=current(),epoch=item.playbackEpoch,index=digitalIndex(),generation=++digitalGeneration,wasPlaying=!media.paused;
        digitalOpening=true;media.pause();digitalNotice(local("Negotiating compressed output…","Согласование сжатого звукового потока…"));
        try{
          const result=await codecCall("digitalStart",item.file,hdmiDevice.value,index,Math.max(0,Number(playbackSeconds())-audioDelayFor(item)/1000));
          if(generation!==digitalGeneration||current()!==item||item.playbackEpoch!==epoch||!digitalEligible()||digitalIndex()!==index){await rawCodecBridge.digitalStop(result.id);throw Error("Media changed");}
          write(digitalDeviceKey,result.device);
          digitalLink={...result,item,epoch,index,volume:volumePercent};
          digitalWaiting=false;applyVolume();
          digitalPoll=setInterval(()=>void digitalTick(),250);
          digitalNotice(local("Compressed output: ","Сжатый звуковой поток: ")+result.format+(result.receiver==="advertised"&&result.receiverName?" · "+result.receiverName:""));
        }catch(error){const reason=String(error?.message||"").replace(/[\r\n\t]/g," ").slice(0,140);digitalNotice(local("Compressed output unavailable; decoded audio retained.","Сжатый вывод недоступен; сохранён декодированный звук.")+(reason?" "+reason:""));}
        finally{digitalOpening=false;updateDigitalButton();if(wasPlaying&&current()===item&&item.playbackEpoch===epoch&&!state.stopped)void media.play().catch(()=>{});void digitalTick();}
      });
      section.append(hdmiTitle,hdmiDevice,hdmiRefresh,hdmiToggle,hdmiHelp,hdmiInfo);updateDigitalButton();
    }
    const title=document.createElement("strong");title.textContent="Audio enhancements";section.append(title);
    const enable=document.createElement("input");enable.type="checkbox";enable.id="audioEnhancementsEnabled";
    const enabledLabel=document.createElement("label");enabledLabel.append(enable,document.createTextNode("Enable audio enhancements"));section.append(enabledLabel);
    const presetLabel=document.createElement("label");presetLabel.htmlFor="audioEQPreset";presetLabel.textContent="Equalizer preset";
    const preset=document.createElement("select");preset.id="audioEQPreset";
    for(const [value,label] of Object.entries({flat:"Flat",cinema:"Cinema",speech:"Speech",rock:"Rock",classical:"Classical",jazz:"Jazz",bass:"Bass boost",treble:"Treble boost",headphones:local("Headphones","Наушники"),custom:"Custom equalizer"})){
      const option=document.createElement("option");option.value=value;option.textContent=label;preset.append(option);
    }
    section.append(presetLabel,preset);
    // Named VLC-style EQ presets share the existing Audio Enhancements group.
    // Only the 10 validated gain values are saved, never audio or media bytes.
    const namedEqKey="dk-kinehall.audio-eq-saved.v1";
    const namedEq=new Map();
    try{
      const savedNames=read(namedEqKey,{});
      if(savedNames&&typeof savedNames==="object"&&!Array.isArray(savedNames))
       for(const [name,gains] of Object.entries(savedNames).slice(0,24)){
        if(name.length<1||name.length>32||!/^[-\w .()]+$/.test(name)||
           !Array.isArray(gains)||gains.length!==eqFrequencies.length||
           !gains.every(value=>Number.isFinite(value)&&value>=-12&&value<=12))continue;
        namedEq.set(name,gains.map(value=>Math.round(value)));
       }
    }catch(_){}
    const userPresetRow=document.createElement("div");
    userPresetRow.className="inline-buttons dk-eq-preset-tools";
    const userPresetName=document.createElement("input");
    userPresetName.type="text";userPresetName.maxLength=32;
    userPresetName.placeholder="Preset name";userPresetName.setAttribute("aria-label","Name for saved equalizer preset");
    const saveEq=document.createElement("button"),deleteEq=document.createElement("button");
    saveEq.type="button";deleteEq.type="button";
    saveEq.className="btn small";deleteEq.className="btn small";
    saveEq.textContent="Save EQ preset";deleteEq.textContent="Delete saved preset";
    userPresetRow.append(userPresetName,saveEq,deleteEq);section.append(userPresetRow);
    const syncNamedEq=()=>{
      for(const option of [...preset.options])if(option.dataset.userEq==="true")option.remove();
      for(const name of [...namedEq.keys()].sort((a,b)=>a.localeCompare(b))){
        const option=document.createElement("option");option.dataset.userEq="true";
        option.value="saved:"+name;option.textContent=name;preset.append(option);
      }
      deleteEq.disabled=!preset.value.startsWith("saved:");
    };
    const saveNamedEq=()=>write(namedEqKey,Object.fromEntries(namedEq));
    saveEq.addEventListener("click",()=>{
      const name=userPresetName.value.trim();
      if(!name||name.length>32||!/^[-\w .()]+$/.test(name)){status("Choose a name of 1–32 letters, numbers, spaces or common punctuation.");return;}
      if(!namedEq.has(name)&&namedEq.size>=24){status("Remove a saved EQ preset before adding another.");return;}
      namedEq.set(name,eq.bands.map(value=>eqClamp(value,-12,12)));
      saveNamedEq();syncNamedEq();preset.value="saved:"+name;deleteEq.disabled=false;
      status("Saved equalizer preset: "+name,true);
    });
    deleteEq.addEventListener("click",()=>{
      const selected=preset.value;
      if(!selected.startsWith("saved:"))return;
      const name=selected.slice(6);if(!namedEq.delete(name))return;
      saveNamedEq();syncNamedEq();applyAudioSettings();
      status("Deleted equalizer preset: "+name,true);
    });
    syncNamedEq();
    const bands=document.createElement("div");bands.className="dk-eq-bands";bands.setAttribute("role","group");bands.setAttribute("aria-label","Ten-band equalizer");
    const entries=[];
    for(const [index,frequency] of eqFrequencies.entries()){
      const cell=document.createElement("div");cell.className="dk-eq-band";
      const input=document.createElement("input");input.id="audioEQBand"+index;input.type="range";input.min="-12";input.max="12";input.step="1";
      const label=document.createElement("label");label.htmlFor=input.id;label.textContent=frequency>=1000?frequency/1000+"k":String(frequency);
      input.setAttribute("aria-label",frequency>=1000?frequency/1000+" kHz":frequency+" Hz");
      const output=document.createElement("output");output.htmlFor=input.id;
      cell.append(output,input,label);bands.append(cell);entries.push({input,output});
      input.addEventListener("input",()=>{eq.bands[index]=eqClamp(input.value,-12,12);eq.enabled=true;applyAudioSettings();});
      input.addEventListener("change",()=>write(eqKey,eq));
    }
    section.append(bands);
    const extras={};
    for(const [id,labelText,min,max] of [["bass","Bass",-12,12],["treble","Treble",-12,12],["balance","Stereo balance",-100,100]]){
      const row=document.createElement("div");row.className="dk-picture-adjustment";
      const label=document.createElement("label"),input=document.createElement("input"),output=document.createElement("output");
      input.id="audioEQ-"+id;input.type="range";input.min=String(min);input.max=String(max);input.step="1";
      label.htmlFor=input.id;label.textContent=labelText;output.htmlFor=input.id;extras[id]={input,output};
      row.append(label,output,input);section.append(row);
      input.addEventListener("input",()=>{eq[id]=eqClamp(input.value,min,max);eq.enabled=true;applyAudioSettings();});
      input.addEventListener("change",()=>write(eqKey,eq));
    }
    // Same adjustment group as Bass, Treble and Stereo balance.
    // No new panel, selector, menu or toggle is introduced.
    let stereoWidthControl=null;
    if(stereoWidenApi){
      const row=document.createElement("div");row.className="dk-picture-adjustment";
      const label=document.createElement("label");label.htmlFor="dkAudioStereoWidth";
      label.textContent="Stereo width";
      const value=document.createElement("output");value.htmlFor="dkAudioStereoWidth";
      const input=document.createElement("input");input.id="dkAudioStereoWidth";
      input.type="range";input.min="0";input.max="100";input.step="5";
      input.setAttribute("aria-label","Stereo width, 0 percent off");
      input.title="Widens decoded stereo using delayed opposite-channel mixing. May downmix surround.";
      row.append(label,value,input);section.append(row);
      stereoWidthControl={input,value};
      input.addEventListener("input",()=>{
        stereoWidth=stereoWidenApi.clamp(input.value);
        applyAudioSettings();
      });
      input.addEventListener("change",()=>write(stereoWidenKey,stereoWidth));
    }
    // Room spatializer is grouped inline with the existing EQ/stereo controls,
    // not promoted to another category, modal, or audio settings menu.
    let roomSpatialControls=null;
    if(roomSpatialApi&&roomSpatial){
      const enabled=document.createElement("input");enabled.type="checkbox";
      enabled.id="dkAudioRoomSpatializer";
      const enabledLabel=document.createElement("label");
      enabledLabel.append(enabled,document.createTextNode("Room spatializer"));
      section.append(enabledLabel);
      const inputs={};
      for(const [key,labelText] of [
        ["size","Room size"],["width","Room width"],["wet","Wet level"],
        ["dry","Dry level"],["damp","Damping"]
      ]){
        const row=document.createElement("div");row.className="dk-picture-adjustment";
        const label=document.createElement("label"),input=document.createElement("input");
        const value=document.createElement("output");
        input.id="dkAudioRoom"+key.charAt(0).toUpperCase()+key.slice(1);
        input.type="range";input.min="0";input.max="100";input.step="5";
        input.setAttribute("aria-label","Room spatializer "+labelText);
        label.htmlFor=input.id;label.textContent=labelText;value.htmlFor=input.id;
        row.append(label,value,input);section.append(row);
        inputs[key]={input,value};
        input.addEventListener("input",()=>{
          roomSpatial[key]=roomSpatialApi.clamp(input.value);
          applyAudioSettings();
        });
        input.addEventListener("change",()=>write(roomSpatialKey,roomSpatial));
      }
      const note=document.createElement("p");note.className="helper";
      note.textContent="Adds a subtle room echo to decoded audio only. May downmix surround. Compressed HDMI output and separate decoders are unchanged.";
      section.append(note);
      roomSpatialControls={enabled,inputs};
      enabled.addEventListener("change",()=>{
        roomSpatial.enabled=enabled.checked;
        applyAudioSettings();
        write(roomSpatialKey,roomSpatial);
      });
    }
    const headroom=document.createElement("input");headroom.type="checkbox";
    const headroomLabel=document.createElement("label");headroomLabel.append(headroom,document.createTextNode("Automatic EQ headroom"));section.append(headroomLabel);
    const dynamicsTitle=document.createElement("strong");dynamicsTitle.textContent="Volume leveling and dialogue";section.append(dynamicsTitle);
    const dynamicsControls=[];
    for(const [flag,strength,labelText,strengthText] of [
      ["leveling","levelStrength","Automatic volume leveling","Leveling strength"],
      ["dialogue","dialogueStrength","Dialogue enhancement","Dialogue strength"]
    ]){
      const toggle=document.createElement("input");toggle.type="checkbox";
      const toggleLabel=document.createElement("label");toggleLabel.append(toggle,document.createTextNode(labelText));section.append(toggleLabel);
      const row=document.createElement("div");row.className="dk-picture-adjustment";
      const label=document.createElement("label"),input=document.createElement("input"),output=document.createElement("output");
      input.type="range";input.id="audioDynamics-"+strength;input.min="0";input.max="100";input.step="5";
      label.htmlFor=input.id;label.textContent=strengthText;output.htmlFor=input.id;
      row.append(label,output,input);section.append(row);
      dynamicsControls.push({flag,strength,toggle,input,output});
      toggle.addEventListener("change",()=>{eq[flag]=toggle.checked;applyAudioSettings();write(eqKey,eq);});
      input.addEventListener("input",()=>{eq[strength]=eqClamp(input.value,0,100);applyAudioSettings();});
      input.addEventListener("change",()=>write(eqKey,eq));
    }
    const replayLabel=document.createElement("label");replayLabel.htmlFor="dkReplayGainMode";replayLabel.textContent="ReplayGain";
    const replaySelect=document.createElement("select");replaySelect.id="dkReplayGainMode";
    for(const [value,text] of [["off","Off"],["track","Track gain"],["album","Album gain"]]){
      const option=document.createElement("option");option.value=value;option.textContent=text;replaySelect.append(option);
    }
    const replayNote=document.createElement("p");replayNote.className="helper";
    replayNote.textContent="Applies ReplayGain tags when a local file supplies them; it does not scan or change the media. Separate MKV audio and encoded HDMI passthrough remain independent.";
    replaySelect.disabled=!replayGainApi;replaySelect.value=eq.replayGainMode;
    replaySelect.addEventListener("change",()=>{
      eq.replayGainMode=replayGainApi?.mode(replaySelect.value)||"off";
      write(eqKey,eq);void refreshReplayGain(current());
    });
    section.append(replayLabel,replaySelect,replayNote);
    const dynamicsNote=document.createElement("p");dynamicsNote.className="helper";
    dynamicsNote.textContent="Leveling reduces loud-to-quiet differences. Dialogue enhancement emphasizes speech frequencies, not isolated voices. Leveling may downmix surround audio.";
    section.append(dynamicsNote);
    const frequencyLabel=document.createElement("label");frequencyLabel.htmlFor="audioFrequencyProfile";frequencyLabel.textContent="Frequency filter";
    const frequencySelect=document.createElement("select");frequencySelect.id="audioFrequencyProfile";
    for(const [value,text] of [["off","Off"],["rumble","Low-frequency rumble reduction"],["speech","Speech band filter"],["hiss","High-frequency hiss reduction"]]){const option=document.createElement("option");option.value=value;option.textContent=text;frequencySelect.append(option);}
    frequencySelect.addEventListener("change",()=>{eq.frequencyProfile=frequencySelect.value;applyAudioSettings();write(eqKey,eq);});
    const vizLabel=document.createElement("label");vizLabel.htmlFor="audioVisualization";vizLabel.textContent="Audio visualisation";
    const vizSelect=document.createElement("select");vizSelect.id="audioVisualization";
    for(const [value,text] of vizApi.modes){const option=document.createElement("option");option.value=value;option.textContent=text;vizSelect.append(option);}
    vizSelect.addEventListener("change",()=>{changeViz({mode:vizSelect.value});applyAudioSettings();});
    const visualNote=document.createElement("p");visualNote.className="helper";visualNote.textContent="Music and radio visualiser. Click or use arrows to switch; right-click for settings. Frequency filters affect playback, not the original file.";
    section.append(frequencyLabel,frequencySelect,vizLabel,vizSelect,visualNote);
    const reset=document.createElement("button");reset.type="button";reset.className="btn small dk-picture-reset";reset.textContent="Reset audio enhancements";
    const note=document.createElement("p");note.className="helper";note.textContent="Equalizer affects playback only. Stereo balance may downmix surround audio. Headroom reduces estimated filter boost, not all clipping.";
    section.append(reset,note);
    const applyAudioSettings=()=>{
      modeSelect.value=channelModeApi?.selectedOutput(outputPrefs.mode,channelMode)||outputPrefs.mode;protect.checked=outputPrefs.protect;
      enable.checked=eq.enabled;headroom.checked=eq.headroom;frequencySelect.value=eq.frequencyProfile;vizSelect.value=vizMode;
      replaySelect.value=eq.replayGainMode;
      for(const c of dynamicsControls){c.toggle.checked=eq[c.flag];c.input.value=String(eq[c.strength]);c.input.disabled=!eq[c.flag]||!supportsVolumeBoost;c.output.textContent=eq[c.strength]+"%";}
      const matching=Object.keys(eqPresets).find(name=>eqPresets[name].every((value,index)=>value===eq.bands[index]));
      const savedMatching=[...namedEq].find(([,values])=>values.every((value,index)=>value===eq.bands[index]));
      preset.value=savedMatching?"saved:"+savedMatching[0]:matching||"custom";
      deleteEq.disabled=!preset.value.startsWith("saved:");
      const db=value=>(value>0?"+":"")+value+" "+(window.DKLocale?.get()==="ru"?"дБ":"dB");
      const ru=window.DKLocale?.get()==="ru";
      for(const [index,entry] of entries.entries()){
        const hz=eqFrequencies[index];
        entry.input.value=String(eq.bands[index]);entry.output.textContent=db(eq.bands[index]);
        entry.input.setAttribute("aria-label",hz>=1000?hz/1000+(ru?" кГц":" kHz"):hz+(ru?" Гц":" Hz"));
        entry.input.parentElement.querySelector("label").textContent=hz>=1000?hz/1000+(ru?"к":"k"):String(hz);
      }
      for(const [id,entry] of Object.entries(extras)){entry.input.value=String(eq[id]);entry.output.textContent=id==="balance"?String(eq[id])+"%":db(eq[id]);}
      if(stereoWidthControl){
        stereoWidthControl.input.value=String(stereoWidth);
        stereoWidthControl.value.textContent=stereoWidth===0?"Off":stereoWidth+"%";
      }
      if(roomSpatialControls){
        roomSpatialControls.enabled.checked=roomSpatial.enabled;
        for(const [key,entry] of Object.entries(roomSpatialControls.inputs)){
          entry.input.value=String(roomSpatial[key]);
          entry.input.disabled=!roomSpatial.enabled;
          entry.value.textContent=String(roomSpatial[key])+"%";
        }
      }
      applyVolume();
      try{
        volumeAudioGraph?.effects?.apply();volumeAudioGraph?.output?.apply();mkvAudio?.applyEffects?.();
        if(audioEffectsActive()&&current()&&!state.stopped&&!mkvAudio?.active()&&!volumeAudioGraph?.effects)
          status("Audio enhancements unavailable for this output.");
      }catch(_){status("Audio enhancements unavailable for this output.");}
    };
    modeSelect.addEventListener("change",()=>{
      const selected=channelModeApi?.outputSelection(modeSelect.value)||
        (outputModes.includes(modeSelect.value)?{outputMode:modeSelect.value,channelMode:"original"}:null);
      if(!selected)return;
      const mode=selected.outputMode,nextChannels=selected.channelMode;
      if(mode===outputPrefs.mode&&nextChannels===channelMode)return;
      const modeChanged=mode!==outputPrefs.mode;
      if(modeChanged){
        const previous=volumePercent;saveOutputVolume();outputPrefs.mode=mode;
        // Retain original volume safety and per-output remembered levels.
        volumePercent=Math.min(volumeLimit,Object.hasOwn(outputPrefs.levels,mode)?
          outputPrefs.levels[mode]:Math.min(previous,70));
      }
      channelMode=nextChannels;
      applyAudioSettings();
      if(modeChanged){saveOutputVolume();write(store.volume,volumePercent);}
      write(channelModeKey,channelMode);
    });
    protect.addEventListener("change",()=>{outputPrefs.protect=protect.checked;write(outputKey,outputPrefs);applyAudioSettings();});
    enable.addEventListener("change",()=>{eq.enabled=enable.checked;applyAudioSettings();write(eqKey,eq);});
    preset.addEventListener("change",()=>{
      const gains=preset.value.startsWith("saved:")?namedEq.get(preset.value.slice(6)):eqPresets[preset.value];
      if(!gains)return;
      eq.bands=[...gains];eq.enabled=true;applyAudioSettings();write(eqKey,eq);
    });
    headroom.addEventListener("change",()=>{eq.headroom=headroom.checked;applyAudioSettings();write(eqKey,eq);});
    reset.addEventListener("click",()=>{
      Object.assign(eq,{frequencyProfile:"off",enabled:false,bands:[...eqPresets.flat],bass:0,treble:0,balance:0,headroom:true,leveling:false,levelStrength:50,dialogue:false,dialogueStrength:50,replayGainMode:"off"});
      void refreshReplayGain(current());
      changeViz({mode:"spectrum",rotate:false,peaks:true,overlay:true,opacity:.35,sensitivity:1,colors:vizApi.colors});
      stereoWidth=0;write(stereoWidenKey,0);
      if(roomSpatial){Object.assign(roomSpatial,roomSpatialApi.normalize({}));write(roomSpatialKey,roomSpatial);}
      applyAudioSettings();write(eqKey,eq);
    });
    byId("playerSettingsPanel").append(section);
    byId("languageSelect").addEventListener("change",()=>queueMicrotask(applyAudioSettings));
    media.addEventListener("loadedmetadata",()=>{if(audioEffectsActive()||explicitStereo()||outputPrefs.mode==="surround"||volumeAudioGraph)applyAudioSettings();});
    if(!supportsVolumeBoost){for(const control of section.querySelectorAll("input,select,button"))control.disabled=true;}
    // Existing preferences can be shown before a file is selected.
    applyAudioSettings();window.DKLocale?.apply();
  }
  applyVolume();
  if(supportsVolumeBoost){
    document.addEventListener("pointerdown",resumeBoost,{passive:true});
    document.addEventListener("keydown",resumeBoost);
  }
  byId("volume").addEventListener("input", event => setVolume(event.target.value));
  byId("mute").addEventListener("click", () => {
    userMuted = !userMuted;
    applyVolume();
    showVolumeOverlay();
  });
  byId("rate").addEventListener("change", event => {
    const control=event.target,requested=Number(control.value);
    if(isLiveRadio(current())){control.value="1";media.playbackRate=1;return;}
    if(!Number.isFinite(requested)||requested<.25||requested>3)return;
    try{media.playbackRate=requested;if(Math.abs(media.playbackRate-requested)>.001)throw Error("Rate unavailable");}
    catch(_){const actual=String(media.playbackRate);control.value=Array.from(control.options).some(o=>o.value===actual)?actual:"1";status("This playback engine does not support the requested speed.");}
  });

  // Opt-in session sleep timer, grouped in the existing Player settings.
  // Stop goes through the original Stop button to preserve resume/history.
  // No background playback service or persisted future timer is introduced.
  if(window.DKLibraryBridge?.internalPages&&byId("playerSettingsPanel")){
    const sleepSection=document.createElement("section");sleepSection.className="player-settings-section dk-sleep-settings";
    const sleepHeading=document.createElement("strong");sleepHeading.textContent="Sleep timer";
    const sleepLabel=document.createElement("label");sleepLabel.htmlFor="dkSleepMinutes";sleepLabel.textContent="Stop playback after";
    const sleepSelect=document.createElement("select");sleepSelect.id="dkSleepMinutes";
    for(const [value,label] of [[0,"Off"],[15,"15 minutes"],[30,"30 minutes"],[45,"45 minutes"],[60,"1 hour"],[90,"1½ hours"],[120,"2 hours"]]){
      const option=document.createElement("option");option.value=String(value);option.textContent=label;sleepSelect.append(option);
    }
    const sleepTime=document.createElement("output");sleepTime.className="dk-sleep-remaining";
    sleepTime.setAttribute("aria-live","polite");sleepTime.textContent="Off";
    const sleepNote=document.createElement("p");sleepNote.className="helper";
    sleepNote.textContent="Stops through the normal Player controls. Your watched position is retained. This timer lasts only for this session.";
    sleepSection.append(sleepHeading,sleepLabel,sleepSelect,sleepTime,sleepNote);
    byId("playerSettingsPanel").append(sleepSection);
    let sleepDeadline=0;
    const cancelSleep=()=>{sleepDeadline=0;sleepSelect.value="0";sleepTime.textContent="Off";};
    sleepSelect.addEventListener("change",()=>{
      const minutes=Number(sleepSelect.value);
      if(!Number.isFinite(minutes)||minutes<=0){cancelSleep();return;}
      sleepDeadline=Date.now()+minutes*60000;
      sleepTime.textContent=minutes+" min remaining";
    });
    byId("stop")?.addEventListener("click",cancelSleep);
    const timer=setInterval(()=>{
      if(!sleepDeadline)return;
      const remain=Math.max(0,Math.ceil((sleepDeadline-Date.now())/1000));
      if(remain>0){
        const hours=Math.floor(remain/3600),minutes=Math.floor(remain%3600/60),seconds=remain%60;
        sleepTime.textContent=(hours?hours+":":"")+String(minutes).padStart(hours?2:1,"0")+":"+String(seconds).padStart(2,"0")+" remaining";
        return;
      }
      cancelSleep();
      const stopButton=byId("stop");
      if(stopButton&&!stopButton.disabled)stopButton.click();
      else media.pause();
      status("Sleep timer ended; playback stopped.",true);
    },1000);
    window.addEventListener("pagehide",()=>{clearInterval(timer);cancelSleep();},{once:true});
  }

  // VLC-style playback speed pitch preservation. Keep this tied to the
  // existing media element; never add a second decoder or change playback rate.
  const pitchAdapter=window.DKPlaybackPitch;
  const pitchToggle=byId("dkPreservePitch"),pitchNote=byId("dkPreservePitchNote");
  const pitchPreferenceKey="dk-kinehall.playback-preserves-pitch.v1";
  let preservePitch=read(pitchPreferenceKey,true)!==false;
  const refreshPitchPreference=()=>{
    if(!pitchToggle||!pitchAdapter)return;
    const result=pitchAdapter.apply(media,preservePitch);
    pitchToggle.disabled=!result.supported;
    pitchToggle.checked=result.supported&&result.applied?preservePitch:result.enabled??preservePitch;
    if(pitchNote)pitchNote.textContent=!result.supported?
      "Pitch correction cannot be configured by this playback engine.":
      !result.applied?"Pitch correction is not adjustable on this media output.":
      preservePitch?"Preserve the original voice pitch when changing speed, where supported. Separate MKV or digital audio may behave differently.":
      "Let audio pitch rise or fall with the playback speed, where supported.";
    pitchToggle.title=pitchToggle.disabled?"The current playback engine cannot change pitch preservation":"";
  };
  pitchToggle?.addEventListener("change",()=>{
    if(!pitchAdapter)return;
    const requested=pitchToggle.checked;
    const result=pitchAdapter.apply(media,requested);
    if(result.applied){
      preservePitch=requested;
      write(pitchPreferenceKey,preservePitch);
    }
    refreshPitchPreference();
  });
  media.addEventListener("loadedmetadata",refreshPitchPreference);
  media.addEventListener("ratechange",refreshPitchPreference);
  refreshPitchPreference();

  if(window.DKLibraryBridge?.internalPages){
    // Exact Lucide 0.456.0 artwork from the approved mockup. ISC: docs/LUCIDE-LICENSE.txt.
    const summary=settingsDetails?.querySelector("summary");
    if(summary){
      summary.id="dkSettingsToggle";
      summary.title="Settings";summary.setAttribute("aria-label","Settings");
      summary.innerHTML="<svg class=\"player-tool-icon\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" ><line x1=\"21\" x2=\"14\" y1=\"4\" y2=\"4\" /><line x1=\"10\" x2=\"3\" y1=\"4\" y2=\"4\" /><line x1=\"21\" x2=\"12\" y1=\"12\" y2=\"12\" /><line x1=\"8\" x2=\"3\" y1=\"12\" y2=\"12\" /><line x1=\"21\" x2=\"16\" y1=\"20\" y2=\"20\" /><line x1=\"12\" x2=\"3\" y1=\"20\" y2=\"20\" /><line x1=\"14\" x2=\"14\" y1=\"2\" y2=\"6\" /><line x1=\"8\" x2=\"8\" y1=\"10\" y2=\"14\" /><line x1=\"16\" x2=\"16\" y1=\"18\" y2=\"22\" /></svg><span class=\"visually-hidden\">Settings</span>";
    }
    byId("pip").innerHTML="<svg class=\"player-tool-icon\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" ><path d=\"M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4\" /><rect width=\"10\" height=\"7\" x=\"12\" y=\"13\" rx=\"2\" /></svg>";
    byId("fullscreen").innerHTML="<svg class=\"player-tool-icon\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"butt\" stroke-linejoin=\"miter\"><path d=\"M12 6h6v6M6 12v6h6\"/></svg>";
    window.DKLocale?.apply();
  }
  if (!document.pictureInPictureEnabled || typeof media.requestPictureInPicture !== "function") {
    byId("pip").disabled = true;
    byId("pip").title = "Picture in picture isn't available for this video or player.";
  }
  byId("pip").addEventListener("click", async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (current()) await media.requestPictureInPicture();
    } catch (_) { status("Picture in picture isn't available for this video or player."); }
  });
  // The website uses the browser Fullscreen API. The standalone app must also
  // fullscreen its NATIVE window, not merely resize a video within that window.
  const desktopFullscreen = window.DKLibraryBridge?.internalPages ? window.DKLibraryBridge :
    (window.DKStandalone && typeof window.DKStandalone.setFullscreen === "function" ? window.DKStandalone : null);
  const isFullscreen = () => document.fullscreenElement === screen ||
    screen.classList.contains("desktop-fullscreen");
  const updateFullscreenButton = () => {
    const fullscreen = isFullscreen();
    const button = byId("fullscreen");
    button.setAttribute("aria-label", fullscreen ? "Exit fullscreen" : "Fullscreen");
    button.title = fullscreen ? "Exit fullscreen" : "Fullscreen";
    button.setAttribute("aria-pressed", String(fullscreen));
  };
  const applyDesktopFullscreen = fullscreen => {
    const wasFullscreen=screen.classList.contains("desktop-fullscreen");
    screen.classList.toggle("desktop-fullscreen", !!fullscreen);
    document.documentElement.classList.toggle("dk-desktop-fullscreen", !!fullscreen);
    if(wasFullscreen&&!fullscreen&&window.DKLibraryBridge?.internalPages)playerWindow?.reset();
    else playerWindow?.layout();
    updateFullscreenButton();
    requestAnimationFrame(syncPgsOverlay);
    revealControls();
  };
  if (desktopFullscreen && typeof desktopFullscreen.onFullscreenChanged === "function") {
    desktopFullscreen.onFullscreenChanged(applyDesktopFullscreen);
  }
  const toggleFullscreen = async () => {
    if (desktopFullscreen) {
      try {
        // Electron controls the actual OS window. Its event also handles
        // exit via OS/window-manager controls, so both stay synchronized.
        applyDesktopFullscreen(await desktopFullscreen.setFullscreen(!isFullscreen()));
      } catch (_) {
        status("Fullscreen isn't available for this window.");
      }
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof screen.requestFullscreen === "function") {
        await screen.requestFullscreen();
      } else if (typeof screen.webkitRequestFullscreen === "function") {
        await screen.webkitRequestFullscreen();
      } else {
        status("Fullscreen isn't available in this player.");
      }
    } catch (_) {
      status("Fullscreen isn't available for this video.");
    }
    updateFullscreenButton();
  };
  byId("fullscreen").addEventListener("click", () => { void toggleFullscreen(); });
  // Double-click anywhere on the picture, even before opening a file.
  screen.addEventListener("dblclick", event => {
    if (event.target.closest && event.target.closest(
        "button,input,select,.player-context-menu,.media-info")) return;
    event.preventDefault();
    cancelVideoClick();
    if(document.documentElement.classList.contains("dk-guide-mini-player"))return;
    void toggleFullscreen();
  });
  // Video context menu works in normal and fullscreen mode because it lives
  // inside the fullscreen player surface, not the document body.
  const closeContextMenu = () => {
    contextMenu.hidden = true;
    contextMenu.replaceChildren();
    menuOpen = false;
    revealControls();
  };
  let activeMenuSection = contextMenu;
  let contextAnchor = {x:8, y:8};
  // The main menu stays compact: expand one group at a time. This makes
  // Subtitles visible immediately instead of burying it after six speeds.
  const fitContextMenu = () => {
    if (contextMenu.hidden) return;
    const bounds = screen.getBoundingClientRect();
    const rect = contextMenu.getBoundingClientRect();
    contextMenu.style.left = Math.max(8, Math.min(bounds.width - rect.width - 8, contextAnchor.x)) + "px";
    contextMenu.style.top = Math.max(8, Math.min(bounds.height - rect.height - 8, contextAnchor.y)) + "px";
  };
  const addMenuHeading = label => {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "context-section-toggle";
    toggle.setAttribute("role", "menuitem");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = label;
    // Stable internal section name, unaffected by Russian UI translations.
    toggle.dataset.menuSection = label;
    const group = document.createElement("div");
    group.className = "context-section-items";
    group.hidden = true;
    toggle.addEventListener("click", event => {
      event.stopPropagation();
      const expand = group.hidden;
      contextMenu.querySelectorAll(".context-section-items").forEach(section => {
        section.hidden = true;
        const heading = section.previousElementSibling;
        if (heading) heading.setAttribute("aria-expanded", "false");
      });
      group.hidden = !expand;
      toggle.setAttribute("aria-expanded", String(expand));
      fitContextMenu();
      toggle.focus();
    });
    contextMenu.append(toggle, group);
    activeMenuSection = group;
  };
  const addMenuSubheading = label => {
    const heading = document.createElement("div");
    heading.className = "context-group-caption";
    heading.textContent = label;
    activeMenuSection.append(heading);
  };
  const addMenuItem = (label, action, options = {}) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "context-item";
    button.textContent = label;
    button.setAttribute("role", options.checked === undefined ? "menuitem" : "menuitemradio");
    if (options.checked !== undefined)
      button.setAttribute("aria-checked", String(Boolean(options.checked)));
    button.disabled = Boolean(options.disabled);
    if (options.disabled) button.title = options.reason || "Not available for this media";
    button.addEventListener("click", event => {
      event.stopPropagation();
      closeContextMenu();
      if (!button.disabled) action();
    });
    activeMenuSection.append(button);
    return button;
  };
  const availableTracks = () => {
    try { return Array.from(media.textTracks || []); }
    catch (_) { return []; }
  };
  const audioApi = window.DKAudioTracks;
  mkvAudio = window.DKMkvAudio ? window.DKMkvAudio.create({
    media, isMuted: () => userMuted,
    createEffects:desktopVolume?createAudioEffects:null,
    createOutput:desktopVolume?createAudioOutput:null,
    onError: err => {
      applyVolume();
      status("MKV audio decoding stopped: " +
        (err && err.message ? err.message : "Unsupported codec"));
    }
  }) : null;
  const audioTracks = () => audioApi ? audioApi.nativeTracks(media) : [];
  const chooseEmbeddedAudio = async (item,track,remember = true) => {
    if (!item || !item.file) return;
    if (codecPlayback?.isActive(item)) {
      const ordinal=(item.embeddedAudio || []).findIndex(t=>t.number===track.number);
      if (ordinal<0) return;
      if(remember){item.sourceAudioResolved=true;state.audioPreferences[item.key]={mode:"mkv",number:track.number};write(store.audioPreferences,state.audioPreferences);}
      if(item.codecAudioIndex===ordinal)return;
      item.codecAudioIndex=ordinal;
      if (remember) {
        state.audioPreferences[item.key]={mode:"mkv",number:track.number};
        write(store.audioPreferences,state.audioPreferences);
      }
      void codecPlayback.start(item,playbackSeconds(),!media.paused,
        ["mp4","webm"].includes(item.requestedFormat)?
          item.requestedFormat:"auto",ordinal);
      return;
    }
    if (!mkvAudio || !mkvAudio.canAttempt(track)) return;
    if (mkvAudio.selectedNumber() === track.number && current() === item) {if(remember){state.audioPreferences[item.key]={mode:"mkv",number:track.number};write(store.audioPreferences,state.audioPreferences);}return;}
    status("Opening embedded MKV audio…");
    try {
      mkvAudio.setOffset?.(audioDelayFor(item)/1000);
      const started = await mkvAudio.start(item.file,track);
      if (!started || current() !== item || state.stopped) return;
      if (remember) {
        state.audioPreferences[item.key] = {mode:"mkv",number:track.number};
        write(store.audioPreferences,state.audioPreferences);
      }
      applyVolume();
      status("MKV audio decoder started: " +
        (audioApi ? audioApi.labelEmbedded(track) : track.codec),true);
    } catch (err) {
      if (current() !== item) return;
      applyVolume();
      status("Cannot play this MKV audio track: " +
        (err && err.message ? err.message : "Unsupported encoding"));
    }
  };
  const restoreOriginalAudio = () => {
    if (mkvAudio) mkvAudio.stop();
    const item = current();
    if (item) {
      delete state.audioPreferences[item.key];
      write(store.audioPreferences,state.audioPreferences);
    }
    applyVolume();
    status("Using original audio track.",true);
  };
  const rememberAudioPreference = (item, track, index) => {
    if (!item || !audioApi) return;
    state.audioPreferences[item.key] = audioApi.preferenceFor(track,index);
    const keys = Object.keys(state.audioPreferences);
    if (keys.length > 10000)
      keys.slice(0,keys.length-10000).forEach(key => delete state.audioPreferences[key]);
    write(store.audioPreferences,state.audioPreferences);
  };
  const selectAudioTrack = (index, remember = true) => {
    if (!audioApi) return false;
    const item = current();
    if (mkvAudio) mkvAudio.stop();
    applyVolume();
    const result = audioApi.selectNative(media,index);
    if (!result.ok) {
      if (remember) status(result.reason);
      return false;
    }
    if (remember) {
      const tracks = audioTracks();
      rememberAudioPreference(item,tracks[index],index);
      status("Audio track selected: " + result.label,true);
    }
    return true;
  };
  const restoreAudioPreference = () => {
    const item = current(), tracks = audioTracks();
    if (!item || state.stopped || codecPlayback?.isActive(item)) return;
    const saved = state.audioPreferences[item.key];
    if (!saved&&item.kind!=="file") return;
    if (saved?.mode === "mkv") {
      const track = (item.embeddedAudio || []).find(t => t.number === saved.number);
      if (track && mkvAudio) void chooseEmbeddedAudio(item,track,false);
      return;
    }
    if (!audioApi || !tracks.length) return;
    const target = item.kind==="file"?audioApi.sourceIndex(tracks,saved,item.embeddedAudio):audioApi.preferredIndex(tracks,saved);
    if (target >= 0 && !tracks[target].enabled)
      selectAudioTrack(target,false);
  };
  const changeDVDSubtitle=async(item,index)=>{
    if(!item||!codecPlayback||item.dvdSubtitleBusy||state.stopped||item.requestedFormat==="original")return false;
    if(index===-2&&(!item.externalStyledFile||item.kind!=="file"||item.file?.dvdToken))return false;
    if(index!==-1&&index!==-2&&(!nativeSubtitleAvailable(item)||!isDVDSubtitle(item,item.nativeSubtitleTracks?.[index])))return false;
    const at=item.liveChannel?0:playbackSeconds(),playing=!media.paused,epoch=item.playbackEpoch;
    item.dvdSubtitleBusy=true;
    try{
      if(index!==-1){
        clearSubtitles();
        for(const track of subtitleTracks())track.mode="disabled";
        item.lastSubtitleChoice=index===-2?"styled-external:0":"native:"+index;
      }
      item.dvdSubtitleIndex=index;
      item.styledSubtitleOptions=authoredOn(item)?{external:index===-2?item.externalStyledFile:null,delay:subtitleDelayForCurrent(),rate:subtitleRateForCurrent()}:isLiveTeletext(item,item.nativeSubtitleTracks?.[index])?{teletextPage:item.teletextPages?.[index]||"subtitle"}:null;
      item.codecAttempted=true;
      const ok=await codecPlayback.start(item,at,playing,item.nativeOutputFormat||"auto",item.codecAudioIndex||0);
      if(!ok&&current()===item&&item.playbackEpoch===epoch){
        item.dvdSubtitleIndex=-1;item.styledSubtitleOptions=null;
        await codecPlayback.start(item,at,playing,item.nativeOutputFormat||"auto",item.codecAudioIndex||0);
        const track=index>=0?item.nativeSubtitleTracks?.[index]:null;
        if(isStyledSubtitle(item,track)&&current()===item&&item.playbackEpoch===epoch){
          await loadNativeSubtitle(item,track,index);
        }else status("Original subtitle rendering unavailable; restored playback without rendered subtitles.");
      }
      return ok;
    }finally{item.dvdSubtitleBusy=false;if(current()===item)updateSubtitleStatus();}
  };
  const switchSubtitles = async index => {
    const item = current();
    if(dvdSubOn(item)){await changeDVDSubtitle(item,-1);if(current()!==item||dvdSubOn(item)||index<0)return;}
    if(index<0&&item&&subtitleIsOn()){
      const choice=byId("subtitleTrackSelect").value;
      if(choice&&choice!=="off")item.lastSubtitleChoice=choice;
    }
    if (item && state.embeddedSubtitlePreferences[item.key]) {
      delete state.embeddedSubtitlePreferences[item.key];
      write(store.embeddedSubtitlePreferences,state.embeddedSubtitlePreferences);
    }
    const selected = index >= 0 ? subtitleTracks()[index] || null : null;
    // Leave manually loaded SRT/VTT and native text tracks available when
    // switching Off. Their modes are disabled, not their files discarded.
    // Embedded bitmap/MKV extraction is still cancelled/cleared normally.
    if (state.mkvSubtitlePending || state.activePgsTrack ||
        (state.subtitleNode &&
          ((state.activeEmbeddedTrack!==null &&
            (!selected || selected!==state.subtitleNode.track)) ||
           (selected && selected!==state.subtitleNode.track))))
      clearSubtitles();
    chooseSubtitleTrack(selected);
  };
  const subtitleTrackSelect=byId("subtitleTrackSelect");
  const teletextControl=document.createElement("div"),teletextInput=document.createElement("input"),teletextApply=document.createElement("button"),teletextLabel=document.createElement("label");
  teletextControl.hidden=true;teletextInput.type="text";teletextInput.id="dkTeletextPage";teletextInput.inputMode="numeric";teletextInput.maxLength=3;teletextInput.placeholder="Auto";teletextLabel.htmlFor=teletextInput.id;teletextLabel.textContent="Teletext subtitle page (blank = automatic)";teletextApply.type="button";teletextApply.className="btn small";teletextApply.textContent="Apply teletext page";teletextControl.append(teletextLabel,teletextInput,teletextApply);subtitleTrackSelect.after(teletextControl);
  let teletextSelection=null;
  teletextApply.onclick=()=>{const item=current(),index=teletextSelection?.index,track=item?.nativeSubtitleTracks?.[index];if(item!==teletextSelection?.item||track?.codec!=="dvb_teletext")return;const page=teletextInput.value.trim()||"subtitle";if(page!=="subtitle"&&!/^[1-8][0-9]{2}$/.test(page)){status("Enter a teletext page from 100 to 899.");return;}if(isLiveTeletext(item,track)){if(item.dvdSubtitleBusy)return;item.teletextPages ||= {};item.teletextPages[index]=page;void changeDVDSubtitle(item,index);}else void loadNativeSubtitle(item,track,index,page);};
  refreshSubtitleTrackOptions=()=>{
    if(!subtitleTrackSelect)return;
    const tr=text=>window.DKLocale?.t(text)||text;
    const item=current();
    const visible=subtitleTracks();
    const options=[{value:"off",label:tr("Subtitles off"),disabled:false}];
    if(item?.externalStyledFile)options.push({value:"styled-external:0",label:item.externalStyledFile.name+" · original styling",disabled:false});
    visible.forEach((track,index)=>options.push({
      value:"browser:"+index,
      label:track.label||track.language||tr("Subtitle track")+" "+(index+1),
      disabled:false
    }));
    if(nativeSubtitleAvailable(item)){
      (item.nativeSubtitleTracks||[]).forEach((track,index)=>{
        const supported=isDVDSubtitle(item,track)||isTextNativeSubtitle(track)&&broadcastTextAllowed(item,track)&&!!item.file&&!item.file.dvdToken&&
          typeof window.DKCodecBridge?.subtitleVtt==="function";
        options.push({
          value:"native:"+index,
          label:(track.title||track.language||tr("Subtitle track")+" "+(index+1))+
            (track.codec?" · "+track.codec:"")+(isStyledSubtitle(item,track)?" · original styling":""),
          disabled:!supported
        });
      });
    }
    if(item){
      (item.embeddedSubtitles||[]).forEach(track=>{
        const supported=Boolean(
          window.DKMkvSubtitles?.canExtract(track.codec)||
          window.DKPGS?.canRender(track.codec)||
          window.DKVobSub?.canRender(track.codec));
        options.push({
          value:"mkv:"+track.number,
          label:(track.name||track.language||tr("Subtitle track")+" "+track.number)+
            (track.codec?" · "+track.codec:""),
          disabled:!supported
        });
      });
      if(item.mkvInspection==="pending"&&
         !(item.embeddedSubtitles||[]).length)
        options.push({value:"pending",label:tr("Checking MKV subtitle tracks…"),
          disabled:true});
    }
    const signature=JSON.stringify(options);
    if(subtitleTrackSelect.dataset.choiceSignature!==signature){
      subtitleTrackSelect.replaceChildren(...options.map(choice=>{
        const option=document.createElement("option");
        option.value=choice.value;
        option.textContent=choice.label;
        option.disabled=choice.disabled;
        return option;
      }));
      subtitleTrackSelect.dataset.choiceSignature=signature;
      if(window.DKLocale)window.DKLocale.apply();
    }
    subtitleTrackSelect.disabled=!item;
    let choice="off";
    const activeNative=state.nativeSubtitle;
    if(dvdSubOn(item))choice=item.dvdSubtitleIndex===-2?"styled-external:0":"native:"+item.dvdSubtitleIndex;
    else if(subtitleIsOn()&&activeNative?.item===item&&Number.isInteger(activeNative.index))
      choice="native:"+activeNative.index;
    else if(state.activePgsTrack)
      choice="mkv:"+state.activePgsTrack.number;
    else if(state.activeEmbeddedTrack!==null)
      choice="mkv:"+state.activeEmbeddedTrack;
    else {
      const index=visible.findIndex(track=>track.mode==="showing");
      if(index>=0)choice="browser:"+index;
    }
    if(!options.some(option=>option.value===choice&&!option.disabled))
      choice="off";
    subtitleTrackSelect.value=choice;
    const selectedIndex=choice.startsWith("native:")?Number(choice.slice(7)):-1;
    const selectedTrack=item?.nativeSubtitleTracks?.[selectedIndex];
    const isTeletext=selectedTrack?.codec==="dvb_teletext"&&(broadcastTextAllowed(item,selectedTrack)||isLiveTeletext(item,selectedTrack));
    teletextControl.hidden=!isTeletext;
    if(isTeletext){if(teletextSelection?.item!==item||teletextSelection?.index!==selectedIndex){const page=item.teletextPages?.[selectedIndex]||"subtitle";teletextInput.value=page==="subtitle"?"":page;teletextSelection={item,index:selectedIndex};}}else teletextSelection=null;
  };
  // Native <option> labels are intentionally not altered by the global
  // text-node translator, so update the playback format options explicitly
  // when switching between the English and fully Cyrillic Russian UI.
  const translateGearOptions=()=>{
    const format=byId("playbackFormat");
    for(const option of format.options){
      if(!option.dataset.englishLabel)
        option.dataset.englishLabel=option.textContent;
      option.textContent=window.DKLocale?.t(option.dataset.englishLabel)||
        option.dataset.englishLabel;
    }
    subtitleTrackSelect.dataset.choiceSignature="";
    refreshSubtitleTrackOptions();
  };
  byId("languageSelect").addEventListener("change",()=>{
    queueMicrotask(translateGearOptions);
  });
  translateGearOptions();
  subtitleTrackSelect.addEventListener("change",event=>{
    const item=current();
    if(!item)return;
    const value=event.target.value;
    if(value==="off"){switchSubtitles(-1);return;}
    item.lastSubtitleChoice=value;
    const [kind,index]=value.split(":");
    const number=Number(index);
    if(!Number.isSafeInteger(number)||number<0)return;
    if(kind==="styled-external"){void changeDVDSubtitle(item,-2);return;}
    if(kind==="browser"){void switchSubtitles(number);return;}
    if(kind==="native"){
      const track=item.nativeSubtitleTracks?.[number];
      if(isDVDSubtitle(item,track))void changeDVDSubtitle(item,number);
      else if(track&&isTextNativeSubtitle(track))
        void loadNativeSubtitle(item,track,number);
      return;
    }
    if(kind==="mkv"){
      const track=(item.embeddedSubtitles||[]).find(x=>x.number===number);
      if(!track)return;
      if(dvdSubOn(item)){void changeDVDSubtitle(item,-1).then(()=>{if(current()===item&&!dvdSubOn(item)){subtitleTrackSelect.value=value;subtitleTrackSelect.dispatchEvent(new Event("change",{bubbles:true}));}});return;}
      if(window.DKPGS?.canRender(track.codec))void loadPgsTrack(track);
      else if(window.DKVobSub?.canRender(track.codec))
        void loadVobSubTrack(track);
      else if(window.DKMkvSubtitles?.canExtract(track.codec))
        void loadEmbeddedTrack(track);
    }
  });
  // Capture the displayed decoded frame, not a desktop screenshot or a
  // composite of the HTML controls. No seeking, pausing or source changes.
  let snapshotBusy=false;
  const snapshotDimensions=(width,height)=>Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&width<=8192&&height<=8192&&width*height<=33554432;
  const canTakeSnapshot=()=>Boolean(window.DKLibraryBridge?.internalPages&&!snapshotBusy&&current()&&!state.stopped&&!current().audio&&!media.seeking&&media.readyState>=2&&snapshotDimensions(media.videoWidth,media.videoHeight));
  const snapshotFilename=(at,now=Date.now())=>{
    const seconds=Math.max(0,Math.floor(Number.isFinite(at)?at:0));
    return "DK-Kinehall-Snapshot-"+now+"-"+seconds+"s.png";
  };
  const takeVideoSnapshot=async()=>{
    if(!canTakeSnapshot())return;
    const filename=snapshotFilename(playbackSeconds());
    snapshotBusy=true;
    let canvas=null,url=null;
    try{
      canvas=document.createElement("canvas");
      canvas.width=media.videoWidth;canvas.height=media.videoHeight;
      const context=canvas.getContext("2d",{alpha:false});
      if(!context)throw Error("Snapshot canvas unavailable");
      // Draw synchronously before any await, so the picture belongs to the
      // source timestamp recorded when the user activated the command.
      context.drawImage(media,0,0,canvas.width,canvas.height);
      const blob=await new Promise((resolve,reject)=>{
        try{canvas.toBlob(value=>value?resolve(value):reject(Error("PNG encoding failed")),"image/png");}
        catch(error){reject(error);}
      });
      if(blob.type!=="image/png"||blob.size<1||blob.size>160*1024*1024)throw Error("Invalid snapshot");
      url=URL.createObjectURL(blob);
      const link=document.createElement("a");link.href=url;link.download=filename;link.hidden=true;
      document.body.append(link);
      try{link.click();}finally{link.remove();}
      // Let Chromium acquire the Blob before releasing the renderer's URL.
      const release=url;url=null;setTimeout(()=>URL.revokeObjectURL(release),60000);
      status("Choose where to save the video snapshot.",true);
    }catch(_){status("Could not capture this video frame.");}
    finally{if(url)URL.revokeObjectURL(url);if(canvas){canvas.width=0;canvas.height=0;}snapshotBusy=false;}
  };
  // Modeless capture controls remain usable while ordinary playback continues.
  function conversionProgressUI(dialog,message,controls,bridge,t){
    const bar=document.createElement("progress"),status=document.createElement("p"),cancel=document.createElement("button");bar.max=100;bar.style.width="100%";status.setAttribute("role","status");cancel.type="button";cancel.className="btn";controls.append(cancel);message.before(bar,status);
    let id=null,timer=null,polling=false,serial=0;
    bar.hidden=status.hidden=cancel.hidden=true;
    const clock=n=>{n=Math.max(0,Math.floor(n||0));return Math.floor(n/3600)+":"+String(Math.floor(n/60)%60).padStart(2,"0")+":"+String(n%60).padStart(2,"0");};
    async function poll(){if(!id||polling)return;const current=id;polling=true;try{const p=await bridge.conversionStatus(current);if(current!==id||!p)return;const active=p.phase==="processing"||p.phase==="cancelling";cancel.disabled=p.phase!=="processing";if(!active)return;bar.hidden=status.hidden=false;if(p.duration>0)bar.value=Math.min(99.9,Math.max(0,p.seconds/p.duration*100));else bar.removeAttribute("value");status.textContent=p.phase==="cancelling"?t("Cancelling…","Отмена…"):t("Stage ","Этап ")+p.index+"/"+p.total+" · "+clock(p.seconds)+(p.duration>0?" / "+clock(p.duration)+" · "+Math.floor(bar.value)+"%":"")+(p.speed&&p.speed!=="N/A"?" · "+p.speed:"");}catch(_){}finally{polling=false;}}
    cancel.onclick=async()=>{if(!id||cancel.disabled)return;const current=id;cancel.disabled=true;try{if(await bridge.conversionCancel(current)&&id===current)status.textContent=t("Cancelling…","Отмена…");}catch(_){if(id===current)cancel.disabled=false;}};
    return {begin(){if(!bridge.conversionStatus)return "";id="dk-"+Date.now()+"-"+(++serial)+"-"+Math.random().toString(36).slice(2);bar.hidden=status.hidden=cancel.hidden=false;bar.removeAttribute("value");status.textContent=t("Waiting for file selection…","Ожидание выбора файла…");cancel.textContent=t("Cancel","Отменить");cancel.disabled=true;timer=setInterval(()=>void poll(),400);return id;},end(){id=null;clearInterval(timer);timer=null;bar.hidden=status.hidden=cancel.hidden=true;}};
  }
  let openTrimVideo=()=>{},openJoinVideos=()=>{};
  if(window.DKLibraryBridge?.editMedia){
    const bridge=window.DKLibraryBridge,t=(en,ru)=>window.DKLocale?.get()==="ru"?ru:en;
    const el=(tag,text="")=>{const x=document.createElement(tag);x.textContent=text;return x;};
    const d=el("dialog"),title=el("h2"),hint=el("p"),message=el("p"),list=el("ol"),controls=el("div");d.className="dk-screen-recorder";controls.className="dk-screen-record-actions";message.setAttribute("role","status");
    const button=()=>{const b=el("button");b.type="button";b.className="btn";return b;};
    const pick=button(),run=button(),close=button();controls.append(pick,run,close);
    const field=input=>{const label=el("label"),text=el("span");label.append(text,input);return {label,text,input};};
    const start=field(el("input")),end=field(el("input")),method=field(el("select")),height=field(el("select")),fps=field(el("select"));
    for(const x of [start,end]){x.input.type="text";x.input.inputMode="decimal";x.input.placeholder="00:00:00";}
    const fill=(select,rows)=>{const old=select.value;select.replaceChildren();for(const [v,label] of rows){const o=el("option",label);o.value=String(v);select.append(o);}if([...select.options].some(o=>o.value===old))select.value=old;};
    fill(height.input,[480,720,1080,2160].map(v=>[v,v+"p"]));height.input.value="1080";fill(fps.input,[24,25,30,50,60].map(v=>[v,v+" FPS"]));fps.input.value="24";
    d.append(title,hint,list,start.label,end.label,method.label,height.label,fps.label,message,controls);document.body.append(d);
    const progress=conversionProgressUI(d,message,controls,bridge,t);
    let mode="trim",selection=null,rows=[],busy=false;
    const parse=value=>{const v=String(value).trim();if(!/^\d+(?::\d{1,2}){0,2}(?:\.\d{1,3})?$/.test(v))return NaN;const parts=v.split(":").map(Number);if(parts.slice(1).some(x=>x>=60))return NaN;return parts.reduce((total,x)=>total*60+x,0);};
    function draw(){
      const trim=mode==="trim",copy=method.input.value==="copy";
      title.textContent=trim?t("Trim Video","Обрезка видео"):t("Join Videos","Объединение видео");
      hint.textContent=trim?t("Choose a file and enter start and end times. Accurate mode re-encodes; lossless mode cuts near keyframes.","Выберите файл и введите начало и конец. Точная обрезка перекодирует видео; без потерь обрезает около ключевых кадров."):t("Choose clips and arrange their order. Lossless joining requires matching stream layouts. Re-encoding makes a common video size and frame rate.","Выберите клипы и настройте порядок. Объединение без потерь требует одинаковых потоков. Перекодирование приводит размер и частоту кадров к общим значениям.");
      start.text.textContent=t("Start time","Начало");end.text.textContent=t("End time","Конец");method.text.textContent=t("Editing mode","Режим обработки");height.text.textContent=t("Output resolution","Разрешение файла");fps.text.textContent=t("Output frame rate","Частота кадров");
      fill(method.input,[["encode",t("Accurate re-encoding · MP4","Точное перекодирование · MP4")],["copy",t("Lossless stream copy · MKV","Копирование без потерь · MKV")]]);
      start.label.hidden=end.label.hidden=!trim;height.label.hidden=fps.label.hidden=trim||copy;
      pick.textContent=trim?t("Choose video","Выбрать видео"):t("Choose clips","Выбрать клипы");run.textContent=trim?t("Trim and save","Обрезать и сохранить"):t("Join and save","Объединить и сохранить");close.textContent=t("Close","Закрыть");
      pick.disabled=busy;close.disabled=false;run.disabled=busy||!selection||(trim?rows.length!==1:rows.length<2);
      for(const f of [start,end,method,height,fps])f.input.disabled=busy;
      list.replaceChildren();rows.forEach((row,i)=>{const li=el("li",row.name+" ");if(!trim){for(const [delta,caption] of [[-1,"↑"],[1,"↓"]]){const b=button();b.textContent=caption;b.setAttribute("aria-label",delta<0?t("Move up","Переместить вверх"):t("Move down","Переместить вниз"));b.disabled=busy||i+delta<0||i+delta>=rows.length;b.onclick=()=>{[rows[i],rows[i+delta]]=[rows[i+delta],rows[i]];draw();};li.append(b);}}list.append(li);});
    }
    method.input.onchange=draw;
    pick.onclick=async()=>{if(busy)return;busy=true;draw();try{const result=await bridge.pickEditFiles(mode);if(result){selection=result.token;rows=result.files;message.textContent="";}}catch(error){message.textContent=t("Could not select files: ","Не удалось выбрать файлы: ")+String(error?.message||error);}finally{busy=false;draw();}};
    run.onclick=async()=>{if(busy||!selection)return;const a=parse(start.input.value),b=parse(end.input.value);if(mode==="trim"&&(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)){message.textContent=t("Enter valid start and end times, with end after start.","Введите верные начало и конец; конец должен быть позже начала.");return;}busy=true;draw();const job=progress.begin();message.textContent=t("Processing video…","Обработка видео…");try{const result=await bridge.editMedia(selection,rows.map(x=>x.id),{copy:method.input.value==="copy",start:a,end:b,height:Number(height.input.value),fps:Number(fps.input.value)},job);message.textContent=result.cancelled?t("Cancelled.","Отменено."):t("Saved: ","Сохранено: ")+result.name;}catch(error){message.textContent=t("Editing failed: ","Ошибка обработки: ")+String(error?.message||error);}finally{progress.end();busy=false;draw();}};
    close.onclick=()=>d.close();
    function openEdit(next){settingsDetails.open=false;if(!busy&&mode!==next){mode=next;selection=null;rows=[];message.textContent="";}draw();if(!d.open)d.show();}
    openTrimVideo=()=>openEdit("trim");openJoinVideos=()=>openEdit("join");bridge.onOpenMediaTool?.(kind=>{if(kind==="trim-video")openTrimVideo();if(kind==="join-videos")openJoinVideos();});
  }
  let openBroadcastDiagnostics=()=>{};
  if(window.DKLibraryBridge?.broadcastInspect){
    const bridge=window.DKLibraryBridge,t=(en,ru)=>window.DKLocale?.get()==="ru"?ru:en;
    const node=(tag,txt="")=>{const el=document.createElement(tag);el.textContent=txt;return el;};
    const d=node("dialog");d.className="dk-screen-recorder";
    const title=node("h2"),intro=node("p"),body=node("div"),status=node("p"),actions=node("div");
    status.setAttribute("role","status");actions.className="dk-screen-record-actions";body.style.maxHeight="52vh";body.style.overflow="auto";body.style.overflowWrap="anywhere";
    const choose=node("button"),save=node("button"),close=node("button");for(const b of [choose,save,close]){b.className="btn";b.type="button";actions.append(b);}
    d.append(title,intro,body,status,actions);document.body.append(d);
    let busy=false,report=null;
    const value=v=>v===null||v===undefined?t("Unknown","Неизвестно"):typeof v==="boolean"?(v?t("Yes","Да"):t("No","Нет")):String(v);
    const detail=(parent,en,ru,v)=>{const row=node("p");const strong=node("strong",t(en,ru)+": ");row.append(strong,document.createTextNode(value(v)));parent.append(row);};
    const section=(en,ru)=>{const s=node("section");s.append(node("h3",t(en,ru)));body.append(s);return s;};
    function draw(){
      title.textContent=t("Broadcast Diagnostics","Диагностика вещания");
      intro.textContent=t("Inspect a local recording using the bundled probe. Reported metadata is not a full decode, caption scan, loudness measurement or broadcast certification.","Проверка локальной записи встроенным анализатором. Метаданные не заменяют полное декодирование, проверку субтитров, измерение громкости или сертификацию вещания.");
      choose.textContent=t("Choose recording","Выбрать запись");save.textContent=t("Save JSON report","Сохранить отчёт JSON");close.textContent=t("Close","Закрыть");choose.disabled=close.disabled=busy;save.disabled=busy||!report;
      body.replaceChildren();if(!report)return;
      const f=report.file,s=report.summary,summary=section("Recording","Запись");
      detail(summary,"File","Файл",f.name);detail(summary,"Container","Контейнер",f.container);detail(summary,"Bytes","Байт",f.size);detail(summary,"Duration (s)","Длительность (с)",f.duration);detail(summary,"Bitrate (bit/s)","Битрейт (бит/с)",f.bitRate);
      detail(summary,"Video tracks","Видеодорожки",s.videoTracks);detail(summary,"Audio tracks","Звуковые дорожки",s.audioTracks);detail(summary,"Subtitle tracks","Дорожки субтитров",s.subtitleTracks);detail(summary,"Data tracks","Дорожки данных",s.dataTracks);detail(summary,"Chapters","Главы",report.chapters);
      const checks=section("Technical indicators","Технические показатели");
      const audioLabels={"all-48k":t("All reported audio tracks are 48 kHz","Все обнаруженные звуковые дорожки — 48 кГц"),"other-rate":t("Non-48 kHz audio reported","Обнаружен звук с частотой не 48 кГц"),"no-audio":t("No audio tracks","Нет звуковых дорожек"),"unknown":t("Sample rate unknown","Частота дискретизации неизвестна")};
      detail(checks,"Audio sample rate","Частота дискретизации звука",audioLabels[s.audio48k]);detail(checks,"Embedded caption signal","Сигнал скрытых субтитров",s.captionSignal==="detected"?t("Detected by probe","Обнаружен анализатором"):t("Not confirmed; absence is not established","Не подтверждён; отсутствие не установлено"));
      detail(checks,"Timecode metadata","Метаданные тайм-кода",report.timecodes.length?report.timecodes.map(x=>x.value+" ("+(x.source==="container"?t("container","контейнер"):t("stream ","поток ")+x.source.split(":")[1])+")").join("; "):t("Not reported","Не обнаружены"));
      // Extra VideoLAN-backed cue information appears only when a TS recording
      // was selected. The original probe and all existing track fields remain.
      if(report.cueScan){
        const cue=report.cueScan,area=section("SCTE-35 broadcast cues","Маркеры SCTE-35");
        if(cue.status!=="scanned")
          detail(area,"Status","Статус",t("Scanner unavailable for this recording","Анализатор недоступен для этой записи"));
        else {
          detail(area,"Analysed TS packets","Проверено пакетов",cue.packets);
          detail(area,"Cue sections examined","Разделов с маркерами",cue.sections);
          detail(area,"Invalid cue sections","Ошибочных разделов",cue.badSections);
          detail(area,"Cue markers detected","Обнаружено маркеров",cue.cues.length);
          if(cue.omittedCues)detail(area,"Additional markers not listed","Дополнительных маркеров",cue.omittedCues);
          for(const event of cue.cues.slice(0,40)){
            const line=node("p");
            const label=event.command==="time_signal"?"Time signal":event.command==="splice_insert"?"Splice insert":String(event.command);
            line.textContent=label+" · PID "+event.pid+
              (event.eventId!==undefined?" · Event "+event.eventId:"")+
              (event.ptsSeconds!==undefined?" · PTS "+Number(event.ptsSeconds).toFixed(3)+" s":"")+
              (event.encrypted?" · Encrypted":"");
            area.append(line);
          }
          if(cue.cues.length>40)area.append(node("p",t("Additional cues are included in the saved JSON report.","Дополнительные маркеры находятся в JSON-отчёте.")));
        }
      }
      const types={video:t("Video","Видео"),audio:t("Audio","Звук"),subtitle:t("Subtitle","Субтитры"),data:t("Data","Данные"),attachment:t("Attachment","Вложение")};
      const common=[["codec","Codec","Кодек"],["codecTag","Codec tag","Метка кодека"],["profile","Profile","Профиль"],["bitRate","Bitrate (bit/s)","Битрейт (бит/с)"],["duration","Duration (s)","Длительность (с)"],["language","Language","Язык"],["title","Title","Название"],["default","Default","По умолчанию"],["timecode","Timecode","Тайм-код"]];
      const video=[["width","Width","Ширина"],["height","Height","Высота"],["pixelFormat","Pixel format","Формат пикселей"],["bitDepth","Reported bit depth","Указанная битность"],["averageRate","Average frame rate","Средняя частота кадров"],["nominalRate","Nominal frame rate","Номинальная частота кадров"],["fieldOrder","Field order","Порядок полей"],["sampleAspect","Pixel aspect ratio","Пропорции пикселя"],["displayAspect","Display aspect ratio","Пропорции кадра"],["colourRange","Colour range","Цветовой диапазон"],["colourSpace","Colour space","Цветовое пространство"],["colourTransfer","Transfer function","Передаточная функция"],["colourPrimaries","Colour primaries","Основные цвета"],["attachedPicture","Attached picture","Вложенное изображение"]];
      const audio=[["sampleRate","Sample rate (Hz)","Частота дискретизации (Гц)"],["channels","Channels","Каналы"],["channelLayout","Channel layout","Расположение каналов"],["bitDepth","Reported bit depth","Указанная битность"],["sampleFormat","Sample format","Формат отсчётов"]];
      for(const track of report.tracks){
        const row=node("section");row.append(node("h3",(types[track.type]||t("Other track","Прочая дорожка"))+" #"+track.index));body.append(row);
        for(const [key,en,ru] of [...common,...(track.type==="video"?video:track.type==="audio"?audio:[])])detail(row,en,ru,track[key]);
      }
    }
    choose.onclick=async()=>{if(busy)return;busy=true;status.textContent=t("Inspecting recording…","Проверка записи…");draw();try{const result=await bridge.broadcastInspect();if(result){report=result;status.textContent=t("Inspection complete.","Проверка завершена.");}else status.textContent=t("Selection cancelled.","Выбор отменён.");}catch(_){status.textContent=t("Could not inspect this recording with the bundled probe.","Не удалось проверить запись встроенным анализатором.");}finally{busy=false;draw();}};
    save.onclick=async()=>{if(busy||!report)return;busy=true;draw();try{const name=await bridge.broadcastReportSave();status.textContent=name?t("Saved: ","Сохранено: ")+name:t("Save cancelled.","Сохранение отменено.");}catch(_){status.textContent=t("Could not save report. Choose a new filename.","Не удалось сохранить отчёт. Выберите новое имя файла.");}finally{busy=false;draw();}};
    close.onclick=()=>{if(!busy)d.close();};d.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
    openBroadcastDiagnostics=()=>{settingsDetails.open=false;draw();if(!d.open)d.show();};
    bridge.onOpenMediaTool?.(kind=>{if(kind==="broadcast-diagnostics")openBroadcastDiagnostics();});
  }

  let openAudioExtractor=()=>{},openVideoConverter=()=>{};
  if(window.DKLibraryBridge?.extractAudio){
    const bridge=window.DKLibraryBridge,t=(en,ru)=>window.DKLocale?.get()==="ru"?ru:en;
    const d=document.createElement("dialog");d.className="dk-screen-recorder";
    const title=document.createElement("h2"),hint=document.createElement("p"),label=document.createElement("label"),formatText=document.createElement("span"),format=document.createElement("select"),message=document.createElement("p");
    const historicalFormats=[["fli","Autodesk Animator FLI (320×200)","Autodesk Animator FLI (320×200)"],["flc","Autodesk Animator Pro FLC (320×240)","Autodesk Animator Pro FLC (320×240)"],["cinepak","Cinepak (AVI)","Cinepak (AVI)"],["msvideo1","Microsoft Video 1 (AVI)","Microsoft Video 1 (AVI)"],["qtrle","QuickTime Animation (MOV)","Анимация QuickTime (MOV)"],["rpza","Apple Video / RPZA (MOV)","Видео Apple / RPZA (MOV)"],["smc","Apple Graphics / SMC (MOV)","Графика Apple / SMC (MOV)"],["rv10","RealVideo 1 (RM)","RealVideo 1 (RM)"],["rv20","RealVideo 2 (RM)","RealVideo 2 (RM)"],["wmv2","Windows Media Video 8 (WMV)","Windows Media Video 8 (WMV)"],["flv1","Sorenson Spark (FLV)","Sorenson Spark (FLV)"],["mpeg1","MPEG-1 Video (MPG)","Видео MPEG-1 (MPG)"],["mpeg2","MPEG-2 Video (MPG)","Видео MPEG-2 (MPG)"],["ffv1","FFV1 archival (MKV)","Архивный FFV1 (MKV)"],["huffyuv","HuffYUV archival (AVI)","Архивный HuffYUV (AVI)"],["prores","ProRes 422 (MOV)","ProRes 422 (MOV)"],["dnxhr","DNxHR HQ (MXF)","DNxHR HQ (MXF)"],["xdcam60","MPEG-2 422 50 Mb/s · 1080i59.94 (MXF)","MPEG-2 422 50 Мбит/с · 1080i59,94 (MXF)"],["xdcam50","MPEG-2 422 50 Mb/s · 1080i50 (MXF)","MPEG-2 422 50 Мбит/с · 1080i50 (MXF)"],["dvntsc","DV NTSC · 720×480 (DV)","DV NTSC · 720×480 (DV)"],["dvpal","DV PAL · 720×576 (DV)","DV PAL · 720×576 (DV)"],["prores_hq","ProRes 422 HQ (MOV)","ProRes 422 HQ (MOV)"],["prores_proxy","ProRes 422 Proxy (MOV)","ProRes 422 Proxy (MOV)"],["dnxhr_hqx","DNxHR HQX 10-bit (MXF)","DNxHR HQX 10 бит (MXF)"],["dnxhr_lb","DNxHR LB (MXF)","DNxHR LB (MXF)"],["archive10","FFV1 10-bit archival (MKV)","Архивный FFV1 10 бит (MKV)"],["utvideo","Ut Video lossless (AVI)","Ut Video без потерь (AVI)"],["magicyuv","MagicYUV lossless (AVI)","MagicYUV без потерь (AVI)"],["zmbv","DOSBox ZMBV (AVI)","DOSBox ZMBV (AVI)"]];
    const historicalIds=new Set(historicalFormats.map(row=>row[0]));
    let availableHistorical=new Set();
    const baseVideoFormats=["mp4","mkv","webm","avi","mov","ts"];
    const historical=()=>historicalIds.has(format.value);
    const flic=()=>videoMode&&["fli","flc"].includes(format.value);
    const fixedBroadcast=()=>videoMode&&["xdcam60","xdcam50","dvntsc","dvpal"].includes(format.value);
    const dvOutput=()=>videoMode&&["dvntsc","dvpal"].includes(format.value);
    function populate(video){const old=format.value;format.replaceChildren();for(const value of video?baseVideoFormats:["mp3","flac","aac","wav"]){const o=document.createElement("option");o.value=value;o.textContent=value==="ts"?"MPEG-TS":value.toUpperCase();format.append(o);}
      if(video){const group=document.createElement("optgroup");group.label=t("Historical and professional codecs","Исторические и профессиональные кодеки");for(const [id,en,ru] of historicalFormats){const o=document.createElement("option");o.value=id;o.textContent=t(en,ru)+(availableHistorical.has(id)?"":t(" · unavailable"," · недоступно"));o.disabled=!availableHistorical.has(id);group.append(o);}format.append(group);}
      if([...format.options].some(o=>o.value===old&&!o.disabled))format.value=old;
    }populate(false);
    const controls=document.createElement("div");controls.className="dk-screen-record-actions";
    const start=document.createElement("button"),close=document.createElement("button");for(const b of [start,close]){b.type="button";b.className="btn";controls.append(b);}
    const field=()=>{const l=document.createElement("label"),text=document.createElement("span"),select=document.createElement("select");l.append(text,select);return {l,text,select};};
    const preset=field(),height=field(),quality=field(),bitrate=field(),method=field(),videoTrack=field(),audioTrack=field(),subtitleTrack=field(),timecodeMode=field(),professionalAudioMode=field(),professionalAudioDepth=field();
    const professionalAudioNote=document.createElement("p");professionalAudioNote.className="helper";
    const timecodeLabel=document.createElement("label"),timecodeText=document.createElement("span"),timecodeInput=document.createElement("input"),timecodeNote=document.createElement("p");
    timecodeInput.type="text";timecodeInput.maxLength=11;timecodeInput.placeholder="01:00:00:00";timecodeLabel.append(timecodeText,timecodeInput);timecodeNote.className="helper";
    const timecodeFormats=new Set(["mov","qtrle","rpza","smc","prores","prores_hq","prores_proxy","dnxhr","dnxhr_hqx","dnxhr_lb","xdcam60","xdcam50"]);
    const pickSource=document.createElement("button"),sourceName=document.createElement("p");pickSource.type="button";pickSource.className="btn";
    const batch=document.createElement("input"),batchLabel=document.createElement("label"),batchText=document.createElement("span");batch.type="checkbox";batchLabel.append(batch,batchText);
    const fill=(select,rows)=>{const old=select.value;select.replaceChildren();for(const [value,text] of rows){const o=document.createElement("option");o.value=value;o.textContent=text;select.append(o);}if([...select.options].some(o=>o.value===old))select.value=old;};
    const presetName=document.createElement("input");presetName.type="text";presetName.maxLength=80;const savePreset=document.createElement("button"),deletePreset=document.createElement("button");for(const b of [savePreset,deletePreset]){b.type="button";b.className="btn";controls.prepend(b);}
    let saved=[];try{const raw=JSON.parse(localStorage.getItem("dk-conversion-profiles-v1")||"[]");if(Array.isArray(raw))saved=raw.filter(p=>p&&typeof p.name==="string"&&typeof p.video==="boolean"&&[...baseVideoFormats,...historicalIds,"mp3","flac","aac","wav"].includes(p.format)&&[0,480,720,1080,1440,2160].includes(p.height)&&["high","standard","small"].includes(p.quality)&&[0,64,96,128,192,256,320].includes(p.bitrate)).slice(0,40);}catch(_){}
    label.append(formatText,format);message.setAttribute("role","status");d.append(title,hint,preset.l,label,method.l,height.l,quality.l,bitrate.l,presetName,batchLabel,pickSource,sourceName,videoTrack.l,audioTrack.l,subtitleTrack.l,professionalAudioMode.l,professionalAudioDepth.l,professionalAudioNote,timecodeMode.l,timecodeLabel,timecodeNote,message,controls);document.body.append(d);
    const progress=conversionProgressUI(d,message,controls,bridge,t);
    let busy=false,videoMode=false,source=null;
    const textSubs=new Set(["subrip","srt","ass","ssa","webvtt","mov_text","text","microdvd","sami","subviewer","subviewer1"]),mkvSubs=new Set(["subrip","srt","ass","ssa","webvtt","hdmv_pgs_subtitle","dvd_subtitle","dvb_subtitle"]);
    const copying=()=>videoMode&&!historical()&&method.select.value==="copy";
    const canTimecode=()=>videoMode&&!copying()&&timecodeFormats.has(format.value);
    const canProfessionalAudio=()=>canTimecode()||videoMode&&!copying()&&["mkv","ffv1","archive10"].includes(format.value);
    const professionalAudioActive=()=>canProfessionalAudio()&&professionalAudioMode.select.value!=="default";
    function drawProfessionalAudio(){const active=canProfessionalAudio();professionalAudioMode.l.hidden=!active;professionalAudioDepth.l.hidden=professionalAudioNote.hidden=!professionalAudioActive();professionalAudioMode.select.disabled=professionalAudioDepth.select.disabled=busy;professionalAudioNote.textContent=t("48 kHz PCM. Selected audio tracks are preserved or separated into mono tracks in source order. Batch mode includes all audio tracks. Layout labels may be absent in MXF.","ИКМ 48 кГц. Выбранные звуковые дорожки сохраняются или разделяются на монофонические в исходном порядке. Пакетный режим включает все звуковые дорожки. В MXF метки расположения каналов могут отсутствовать.");if(professionalAudioActive())bitrate.l.hidden=true;}
    function audioResult(a){return a?" · "+t("Verified PCM: ","Проверенный ИКМ: ")+a.tracks+t(" tracks / "," дорожек / ")+a.channels+t(" channels"," кан.")+" · "+(a.layoutVerified?t("layout verified","расположение проверено"):t("layout not confirmed","расположение не подтверждено")):"";}
    function drawTimecode(){const active=canTimecode();timecodeMode.l.hidden=timecodeNote.hidden=!active;timecodeLabel.hidden=!active||timecodeMode.select.value!=="set";timecodeMode.select.disabled=timecodeInput.disabled=busy;const tc=source?.timecodes?.find(x=>String(x.index)===videoTrack.select.value);timecodeNote.textContent=t("Starting timecode only; matching frame rate required for preservation. Continuity is not verified.","Только начальный тайм-код; для сохранения требуется совпадение частоты кадров. Непрерывность не проверяется.")+(active&&!batch.checked&&tc?.value?" · "+t("Source: ","Источник: ")+tc.value+(tc.rate?" · "+tc.rate:""):active&&!batch.checked&&tc?.ambiguous?" · "+t("Ambiguous source timecode","Неоднозначный тайм-код источника"):"");}
    const subtitleCompatible=st=>copying()?true:format.value==="mkv"?mkvSubs.has(st.codec):["mp4","mov","webm"].includes(format.value)&&textSubs.has(st.codec);
    const trackLabel=st=>["#"+st.index,st.language,st.title,st.codec,st.width&&st.height?st.width+"×"+st.height:"",st.channels?st.channels+t(" channels"," кан."): "",st.channelLayout,st.sampleRate?st.sampleRate+t(" Hz"," Гц"):"",st.bitDepth?st.bitDepth+t(" bit"," бит"):"",st.default?t("Default","По умолчанию"):"",st.forced?t("Forced","Принудительная"):""].filter(Boolean).join(" · ");
    function drawTracks(){const visible=!!source&&!batch.checked,tracks=source?.tracks||[],videos=tracks.filter(x=>x.type==="video"),audios=tracks.filter(x=>x.type==="audio"),subs=tracks.filter(x=>x.type==="subtitle"),compatible=subs.filter(subtitleCompatible);
      pickSource.hidden=sourceName.hidden=batch.checked;pickSource.disabled=busy;pickSource.textContent=source?t("Change source file","Изменить исходный файл"):t("Choose source file","Выбрать исходный файл");sourceName.textContent=source?source.name:"";
      videoTrack.text.textContent=t("Video track","Видеодорожка");audioTrack.text.textContent=t("Audio track","Звуковая дорожка");subtitleTrack.text.textContent=t("Subtitle tracks","Дорожки субтитров");
      videoTrack.l.hidden=!visible||!videoMode;audioTrack.l.hidden=!visible||flic();subtitleTrack.l.hidden=!visible||!videoMode||flic();
      fill(videoTrack.select,[...videos.map(st=>[st.index,trackLabel(st)]),...(copying()&&videos.length>1?[[-3,t("All video tracks","Все видеодорожки")]]:[])]);fill(audioTrack.select,[...(videoMode?[[-2,t("No audio","Без звука")],...(audios.length>1&&!dvOutput()?[[-3,t("All audio tracks","Все звуковые дорожки")]]:[])]:[]),...audios.map(st=>[st.index,trackLabel(st)])]);
      fill(subtitleTrack.select,[[-2,t("No subtitles","Без субтитров")],...(compatible.length>1&&compatible.length===subs.length?[[-3,t("All subtitle tracks","Все дорожки субтитров")]]:[]),...compatible.map(st=>[st.index,trackLabel(st)])]);
      for(const f of [videoTrack,audioTrack,subtitleTrack])f.select.disabled=busy;
      drawTimecode();
      start.disabled=busy||(!batch.checked&&(!source||(videoMode?!videos.length:!audios.length)));
    }
    pickSource.onclick=async()=>{if(busy)return;busy=true;draw();try{const chosen=await bridge.pickConversionSource();if(chosen){source=chosen;for(const f of [videoTrack,audioTrack,subtitleTrack])f.select.replaceChildren();drawTracks();if(source.tracks.some(x=>x.type==="audio"))audioTrack.select.value=String(source.tracks.find(x=>x.type==="audio").index);message.textContent="";}}catch(error){message.textContent=t("Could not inspect tracks: ","Не удалось проверить дорожки: ")+String(error?.message||error);}finally{busy=false;draw();}};
    batch.onchange=draw;method.select.onchange=()=>{preset.select.value="custom";draw();};timecodeMode.select.onchange=draw;videoTrack.select.onchange=drawTimecode;professionalAudioMode.select.onchange=draw;professionalAudioDepth.select.onchange=draw;
    const profile=()=>({height:videoMode?Number(height.select.value):0,quality:videoMode?quality.select.value:"standard",bitrate:Number(bitrate.select.value),copy:copying()});
    function applyProfile(p){method.select.value=p.copy?"copy":"encode";if([...format.options].some(o=>o.value===p.format&&!o.disabled))format.value=p.format;height.select.value=String(p.height);quality.select.value=p.quality;bitrate.select.value=String(p.bitrate);draw();}
    function storeProfiles(){try{localStorage.setItem("dk-conversion-profiles-v1",JSON.stringify(saved));return true;}catch(_){return false;}}
    function builtins(){return videoMode?[
      {id:"standard",name:t("Original size · standard","Исходный размер · стандарт"),format:"mp4",height:0,quality:"standard",bitrate:0},
      {id:"high",name:t("High quality · 1080p","Высокое качество · 1080p"),format:"mp4",height:1080,quality:"high",bitrate:256},
      {id:"mobile",name:t("Mobile · 720p","Мобильные устройства · 720p"),format:"mp4",height:720,quality:"small",bitrate:128},
      {id:"compact",name:t("Compact · 480p","Компактный · 480p"),format:"webm",height:480,quality:"small",bitrate:96}
    ]:[{id:"standard",name:t("MP3 · standard","MP3 · стандарт"),format:"mp3",height:0,quality:"standard",bitrate:192},{id:"high",name:t("MP3 · high quality","MP3 · высокое качество"),format:"mp3",height:0,quality:"standard",bitrate:320},{id:"lossless",name:t("FLAC · lossless","FLAC · без потерь"),format:"flac",height:0,quality:"standard",bitrate:0}];}
    function drawPresets(){fill(preset.select,[["custom",t("Custom","Свои настройки")],...builtins().map(p=>[p.id,p.name]),...saved.map((p,i)=>[p,i]).filter(([p])=>p.video===videoMode).map(([p,i])=>["saved:"+i,p.name])]);}
    preset.select.onchange=()=>{const id=preset.select.value,p=id.startsWith("saved:")?saved[Number(id.slice(6))]:builtins().find(x=>x.id===id);if(p)applyProfile(p);else draw();};
    savePreset.onclick=()=>{if(busy)return;const name=presetName.value.trim();if(!name){presetName.focus();return;}const p={name:name.trim().slice(0,80),video:videoMode,format:format.value,...profile()},i=saved.findIndex(x=>x.name===p.name&&x.video===p.video);if(i>=0)saved[i]=p;else if(saved.length<40)saved.push(p);else{message.textContent=t("Delete an existing preset first.","Сначала удалите существующий профиль.");return;}const ok=storeProfiles();drawPresets();preset.select.value="saved:"+saved.indexOf(p);message.textContent=ok?t("Preset saved.","Профиль сохранён."):t("Preset retained for this session only.","Профиль сохранён только на время сеанса.");draw();};
    deletePreset.onclick=()=>{const id=preset.select.value;if(busy||!id.startsWith("saved:"))return;saved.splice(Number(id.slice(6)),1);storeProfiles();preset.select.value="custom";draw();};
    for(const select of [format,height.select,quality.select,bitrate.select])select.onchange=()=>{preset.select.value="custom";draw();};
    function draw(){
      title.textContent=videoMode?t("Convert Video","Преобразование видео"):t("Extract Audio","Извлечение звука");hint.textContent=copying()?(batch.checked?t("Copy video, audio and subtitles without re-encoding. Incompatible containers fail without changing the source.","Копирование видео, звука и субтитров без перекодирования. При несовместимости контейнера исходный файл не изменяется."):t("Copy selected streams without re-encoding. Codecs must be compatible with the output container. Chapters and metadata are retained where supported.","Копирование выбранных потоков без перекодирования. Кодеки должны поддерживаться выходным контейнером. Главы и метаданные сохраняются при наличии поддержки.")):batch.checked?t("Batch mode uses the first video and audio tracks. Original files stay unchanged.","Пакетный режим использует первые видео- и звуковые дорожки. Исходные файлы не изменяются."):videoMode?t("Choose a source and select video, audio and compatible subtitle tracks. Original files stay unchanged.","Выберите исходный файл, видео, звук и совместимые субтитры. Исходный файл не изменяется."):t("Choose a source and select the audio track to extract. Original files stay unchanged.","Выберите исходный файл и звуковую дорожку для извлечения. Исходный файл не изменяется.");
      batchText.textContent=t("Convert multiple files","Преобразовать несколько файлов");batch.disabled=busy;
      preset.text.textContent=t("Conversion preset","Профиль преобразования");height.text.textContent=t("Maximum height","Максимальная высота");quality.text.textContent=t("Video quality","Качество видео");bitrate.text.textContent=t("Audio bitrate","Битрейт звука");
      fill(height.select,[[0,t("Original","Исходный")],...[480,720,1080,1440,2160].map(v=>[v,v+"p"])]);fill(quality.select,[["standard",t("Standard","Стандарт")],["high",t("High","Высокое")],["small",t("Small file","Малый размер")]]);fill(bitrate.select,[[0,t("Automatic","Автоматически")],...[64,96,128,192,256,320].map(v=>[v,v+t(" kbps"," кбит/с")])]);drawPresets();method.text.textContent=t("Conversion mode","Режим преобразования");fill(method.select,[["encode",t("Re-encode","Перекодирование")],["copy",t("Lossless stream copy (remux)","Копирование потоков без потерь")]]);method.l.hidden=!videoMode;method.select.disabled=busy;height.l.hidden=quality.l.hidden=!videoMode||copying();bitrate.l.hidden=copying()||(!videoMode&&["flac","wav"].includes(format.value));presetName.placeholder=t("New preset name","Название нового профиля");presetName.setAttribute("aria-label",presetName.placeholder);presetName.disabled=busy;savePreset.textContent=t("Save preset","Сохранить профиль");deletePreset.textContent=t("Delete preset","Удалить профиль");for(const x of [preset,height,quality,bitrate])x.select.disabled=busy;savePreset.disabled=busy;deletePreset.disabled=busy||!preset.select.value.startsWith("saved:");
      if(videoMode&&historical()){method.select.value="encode";method.l.hidden=true;quality.l.hidden=bitrate.l.hidden=true;hint.textContent=t("Historical codec preset. May change pixel format, pad dimensions and convert audio to 48 kHz. MPEG-1/2 use 25 fps. No subtitle export. A decoded frame is checked before saving.","Исторический профиль. Возможны изменение формата пикселей, дополнение размеров и преобразование звука в 48 кГц. MPEG-1/2 используют 25 кадр/с. Без экспорта субтитров. Перед сохранением проверяется декодирование кадра.");}
      if(fixedBroadcast()){height.l.hidden=true;hint.textContent=dvOutput()?t("Fixed 4:3 DV size and television frame rate; audio is converted to one 48 kHz stereo track. No subtitles. Full output decoding before saving.","Фиксированный размер DV 4:3 и телевизионная частота кадров; звук преобразуется в одну стереодорожку 48 кГц. Без субтитров. Полное декодирование перед сохранением."):t("Fixed 1920×1080 interlaced MPEG-2 4:2:2, 50 Mb/s target, 24-bit PCM at 48 kHz. Resampling and padding may occur. No subtitles. Full decoding check; not broadcaster certification.","Фиксированный чересстрочный формат MPEG-2 4:2:2 1920×1080, целевой битрейт 50 Мбит/с, ИКМ 24 бит 48 кГц. Возможны изменение частоты кадров и поля. Без субтитров. Полная проверка декодирования не является сертификацией вещателя.");}
      else if(videoMode&&["prores_hq","prores_proxy","dnxhr_hqx","dnxhr_lb","archive10","utvideo","magicyuv","zmbv"].includes(format.value)){hint.textContent=t("Professional or archival preset. Pixel format and 48 kHz audio may differ from the original; no subtitles. Full video and audio decoding before saving.","Профессиональный или архивный профиль. Формат пикселей и звук 48 кГц могут отличаться от исходных; без субтитров. Полное декодирование видео и звука перед сохранением.");}
      if(flic()){height.l.hidden=true;hint.textContent=t("Original Kinehall FLIC encoder: fixed 256-colour palette, 10 fps, silent video (audio and subtitles omitted). FLI: 320×200; FLC: 320×240. Aspect ratio preserved with padding. Output is fully decoded before saving.","Собственный кодировщик FLIC: фиксированная палитра 256 цветов, 10 кадр/с, без звука и субтитров. FLI: 320×200; FLC: 320×240. Пропорции сохраняются с полями. Перед сохранением проверяется декодирование всего файла.");}
      professionalAudioMode.text.textContent=t("Professional audio","Профессиональный звук");professionalAudioDepth.text.textContent=t("PCM bit depth","Битность ИКМ");fill(professionalAudioMode.select,[["default",t("Format default","По умолчанию для формата")],["preserve",t("Preserve channel counts and tracks","Сохранить число каналов и дорожки")],["mono",t("Split channels into mono tracks","Разделить каналы на монофонические дорожки")]]);fill(professionalAudioDepth.select,[[24,t("24-bit","24 бита")],[16,t("16-bit","16 бит")]]);drawProfessionalAudio();
      timecodeMode.text.textContent=t("Starting SMPTE timecode","Начальный тайм-код SMPTE");timecodeText.textContent=t("New timecode (HH:MM:SS:FF or drop-frame HH:MM:SS;FF)","Новый тайм-код (ЧЧ:ММ:СС:КК или ЧЧ:ММ:СС;КК с пропуском номеров кадров)");fill(timecodeMode.select,[["preserve",t("Preserve when present","Сохранять при наличии")],["set",t("Set new starting timecode","Задать новый начальный тайм-код")],["skip",t("Do not preserve","Не сохранять")]]);
      formatText.textContent=videoMode?t("Video format","Формат видео"):t("Audio format","Формат звука");start.textContent=copying()?t("Remux","Перепаковать"):videoMode?t("Convert","Преобразовать"):t("Extract audio","Извлечь звук");close.textContent=t("Close","Закрыть");format.disabled=busy;close.disabled=false;drawTracks();
    }
    start.onclick=async()=>{if(busy)return;busy=true;draw();const job=progress.begin();message.textContent=videoMode?t("Selecting file or converting video…","Выбор файла или преобразование видео…"):t("Selecting file or extracting audio…","Выбор файла или извлечение звука…");try{const result=await bridge.extractAudio(format.value,{...profile(),batch:batch.checked,sourceToken:batch.checked?"":source?.token,videoTrack:videoMode?Number(videoTrack.select.value):-1,audioTrack:Number(audioTrack.select.value),subtitleTrack:videoMode?Number(subtitleTrack.select.value):-2,timecodeMode:canTimecode()?timecodeMode.select.value:"skip",customTimecode:canTimecode()&&timecodeMode.select.value==="set"?timecodeInput.value.trim():"",professionalAudioMode:professionalAudioActive()?professionalAudioMode.select.value:"default",professionalAudioDepth:Number(professionalAudioDepth.select.value||24)},job);if(result.cancelled&&!result.batch)message.textContent=t("Cancelled.","Отменено.");else if(result.batch){const ok=result.results.filter(x=>x.ok).length;message.textContent=(result.cancelled?t("Cancelled. ","Отменено. "):"")+t("Completed: ","Готово: ")+ok+"/"+result.total+" · "+t("Failed: ","Ошибок: ")+result.results.filter(x=>!x.ok).length;const list=document.createElement("ul");for(const row of result.results){const item=document.createElement("li");item.textContent=(row.ok?"✓ ":"✗ ")+row.name+(row.timecode?" · "+row.timecode:"")+audioResult(row.audio)+(row.error?" · "+row.error:"");list.append(item);}message.append(list);}else message.textContent=t("Saved: ","Сохранено: ")+result.name+(result.timecode?" · "+t("Verified timecode: ","Проверенный тайм-код: ")+result.timecode:"")+audioResult(result.audio);}catch(error){message.textContent=t("Media processing failed: ","Ошибка обработки медиа: ")+String(error?.message||error);}finally{progress.end();busy=false;draw();}};
    close.onclick=()=>d.close();
    function openConverter(video){settingsDetails.open=false;if(!busy&&videoMode!==video){videoMode=video;source=null;method.select.value="encode";populate(video);preset.select.value="custom";height.select.value="0";quality.select.value="standard";bitrate.select.value="0";message.textContent="";}draw();if(!d.open)d.show();if(video&&bridge.conversionFormats&&!busy){bridge.conversionFormats().then(ids=>{if(!videoMode||busy)return;availableHistorical=new Set(Array.isArray(ids)?ids:[]);populate(true);draw();}).catch(()=>{if(!videoMode||busy)return;availableHistorical=new Set();populate(true);draw();});}}
    openAudioExtractor=()=>openConverter(false);openVideoConverter=()=>openConverter(true);
    bridge.onOpenMediaTool?.(kind=>{if(kind==="audio-extraction")openAudioExtractor();if(kind==="video-conversion")openVideoConverter();});
  }
  let openScreenRecorder=()=>{};
  if(window.DKLibraryBridge?.screenRecordSources&&typeof MediaRecorder==="function"){
    const bridge=window.DKLibraryBridge,t=(en,ru)=>window.DKLocale?.get()==="ru"?ru:en;
    const node=(tag,label="")=>{const el=document.createElement(tag);el.textContent=label;return el;};
    const dialog=node("dialog");dialog.className="dk-screen-recorder";
    const title=node("h2"),hint=node("p"),source=node("select"),rate=node("select"),resolution=node("select"),message=node("p"),destination=node("p");destination.className="helper";message.setAttribute("role","status");
    const button=()=>{const b=node("button");b.type="button";b.className="btn";return b;};
    const refresh=button(),start=button(),pause=button(),stop=button(),discard=button(),close=button(),controls=node("div");controls.className="dk-screen-record-actions";controls.append(refresh,start,pause,stop,discard,close);
    const sourceLabel=node("label"),rateLabel=node("label"),sizeLabel=node("label"),sourceText=node("span"),rateText=node("span"),sizeText=node("span");
    sourceLabel.append(sourceText,source);rateLabel.append(rateText,rate);sizeLabel.append(sizeText,resolution);
    for(const value of ["auto","15","23.976","24","25","29.97","30","50","59.94","60","custom"]){const o=node("option",value==="auto"?t("Automatic","Автоматически"):value==="custom"?t("Custom","Своя частота"):value+" FPS");o.value=value;rate.append(o);}rate.value="24";
    for(const value of ["480","720","1080","1440","2160","custom"]){const o=node("option",value==="custom"?t("Custom","Свои размеры"):value+"p");o.value=value;resolution.append(o);}resolution.value="1080";
    const mic=node("input"),micLabel=node("label"),micText=node("span");mic.type="checkbox";micLabel.append(mic,micText);
    const cameraDevice=node("select"),audioDevice=node("select"),cameraLabel=node("label"),audioLabel=node("label"),cameraText=node("span"),audioText=node("span");cameraLabel.append(cameraText,cameraDevice);audioLabel.append(audioText,audioDevice);
    const systemDevice=node("select"),systemLabel=node("label"),systemText=node("span"),systemHint=node("small");systemLabel.append(systemText,systemDevice,systemHint);
    const format=node("select"),formatLabel=node("label"),formatText=node("span");for(const value of ["webm","mp4"]){const option=node("option",value.toUpperCase());option.value=value;format.append(option);}formatLabel.append(formatText,format);
    const videoCodec=node("select"),audioCodec=node("select"),videoCodecLabel=node("label"),audioCodecLabel=node("label"),videoCodecText=node("span"),audioCodecText=node("span");videoCodecLabel.append(videoCodecText,videoCodec);audioCodecLabel.append(audioCodecText,audioCodec);
    const numberField=(min,max,value)=>{const el=node("input");el.type="number";el.min=String(min);el.max=String(max);el.step="1";el.value=String(value);return el;};
    const widthInput=numberField(160,7680,1920),heightInput=numberField(120,4320,1080),qualityInput=numberField(0,100,0),videoRate=numberField(0,100000,0),audioRate=numberField(0,320,0);
    const field=(input)=>{const label=node("label"),text=node("span");label.append(text,input);return {label,text};};
    const widthField=field(widthInput),heightField=field(heightInput),qualityField=field(qualityInput),videoRateField=field(videoRate),audioRateField=field(audioRate),customRate=numberField(1,120,24),customRateField=field(customRate);customRate.step="0.001";
    dialog.append(title,hint,destination,sourceLabel,cameraLabel,rateLabel,customRateField.label,sizeLabel,widthField.label,heightField.label,formatLabel,videoCodecLabel,audioCodecLabel,qualityField.label,videoRateField.label,audioRateField.label,micLabel,audioLabel,systemLabel,message,controls);document.body.append(dialog);
    let recording=null,opening=false,refreshing=false,notice="";
    let nativeAtscRecording=null,nativeAtscBusy=false,nativeAtscClock=null;
    const stopNativeClock=()=>{if(nativeAtscClock!==null){clearInterval(nativeAtscClock);nativeAtscClock=null;}};
    const antennaRecorded=data=>{
      if(!nativeAtscRecording||nativeAtscRecording.token!==data?.token)return;
      nativeAtscRecording=null;stopNativeClock();refreshQuick();
      if(data.name)status(t("Saved antenna recording: ","Эфирная запись сохранена: ")+data.name,true,true);
      else status(t("Antenna recording stopped. Check Recordings for any partial file.","Запись прекращена. Проверьте папку записей."),false,true);
    };
    bridge.onLiveTvAtscRecordingEnd?.(antennaRecorded);
    const quickRecord=byId("recordVideo"),quickTime=byId("recordVideoTime");
    const refreshQuick=()=>{
      if(!quickRecord)return;
      const active=!!recording||!!nativeAtscRecording;
      quickRecord.disabled=nativeAtscBusy||(!active&&(opening||!current()||state.stopped||media.readyState<2));
      quickRecord.setAttribute("aria-pressed",String(active));
      quickRecord.title=active?t("Stop and save recording","Остановить и сохранить запись"):t("Record only playing video and audio","Записать только видео и звук");
      quickRecord.setAttribute("aria-label",quickRecord.title);
      if(quickTime){
       quickTime.hidden=!active;
       quickTime.textContent=recording?elapsed(recording):nativeAtscRecording?(()=>{
        const seconds=Math.max(0,Math.floor((Date.now()-nativeAtscRecording.started)/1000));
        return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
       })():"0:00";
      }
    };
    for(const ev of ["playing","loadeddata","emptied","ended"])media.addEventListener(ev,refreshQuick);
    quickRecord?.addEventListener("click",()=>{
      if(nativeAtscBusy)return;
      if(nativeAtscRecording){
        const token=nativeAtscRecording.token;
        nativeAtscBusy=true;refreshQuick();
        void bridge.liveTvAtscRecord("stop",token).catch(error=>{
          status(t("Could not save antenna recording: ","Не удалось сохранить запись: ")+String(error?.message||error).slice(0,160),false,true);
        }).finally(()=>{nativeAtscBusy=false;refreshQuick();});
        return;
      }
      if(recording){stopNow(recording);return;}
      if(opening||!current()||state.stopped||media.readyState<2)return;
      const channel=current();
      if(channel?.networkTransport==="atsc"&&bridge.liveTvAtscRecord){
        nativeAtscBusy=true;refreshQuick();
        void bridge.liveTvAtscRecord("start",channel.networkToken,channel.name).then(info=>{
          nativeAtscRecording={token:channel.networkToken,started:Date.now(),name:info.name};
          stopNativeClock();nativeAtscClock=setInterval(refreshQuick,1000);
          status(t("Recording original antenna stream: ","Запись исходного эфирного потока: ")+info.name,true,true);
        }).catch(error=>{
          status(t("Could not record antenna TV: ","Не удалось записать эфир: ")+String(error?.message||error).slice(0,160),false,true);
        }).finally(()=>{nativeAtscBusy=false;refreshQuick();});
        return;
      }
      const captureId=isLiveRadio(channel)?"dk-player-audio":"dk-player-video";
      if(![...source.options].some(option=>option.value===captureId)){
        const option=node("option",captureId==="dk-player-audio"?"Radio audio only":t("Player Video (no desktop or controls)","Видео плеера без рабочего стола и кнопок"));
        option.value=captureId;source.prepend(option);
      }
      source.value=captureId;format.value="webm";labels();void begin();
    });
    const indicator=button();indicator.className="dk-recording-indicator";indicator.hidden=true;screen.append(indicator);
    indicator.onclick=()=>{if(recording&&!dialog.open){dialog.show();labels();}};
    const setIndicator=()=>{refreshQuick();indicator.hidden=!recording;indicator.textContent=recording?(recording.stopping?t("Saving…","Сохранение…"):(recording.recorder.state==="paused"?t("Paused","Пауза"):"● REC")+" "+elapsed(recording)):"";indicator.title=t("Open recording controls","Открыть управление записью");indicator.setAttribute("aria-label",indicator.title+" "+indicator.textContent);};
    function labels(){
      refreshQuick();title.textContent=t("Media Recording","Запись медиа");hint.textContent=t("Choose a capture source and output format. MP4 is encoded after recording stops.","Выберите источник и формат записи. Кодирование MP4 выполняется после остановки записи.");
      micText.textContent=t("Include microphone","Записывать микрофон");cameraText.textContent=t("Camera device","Видеокамера");audioText.textContent=t("Microphone device","Микрофон");
      videoCodecText.textContent=t("Video codec","Видеокодек");audioCodecText.textContent=t("Audio codec","Аудиокодек");
      formatText.textContent=t("Output format","Формат файла");format.options[1].disabled=source.value==="dk-microphone";if(format.options[1].disabled)format.value="webm";
      const mp4=format.value==="mp4",audioOnly=source.value==="dk-microphone";
      const setOptions=(select,choices)=>{const old=select.value;select.replaceChildren();for(const [value,label] of choices){const o=node("option",label);o.value=value;select.append(o);}if(choices.some(x=>x[0]===old))select.value=old;};
      setOptions(videoCodec,mp4?[["h264","H.264 / AVC"],["hevc","H.265 / HEVC"],["mpeg4","MPEG-4 Part 2"]]:[["auto",t("Automatic","Автоматически")],["vp8","VP8"],["vp9","VP9"]]);
      setOptions(audioCodec,mp4?[["aac","AAC"],["alac","ALAC"],["none",t("No audio","Без звука")]]:[["opus","Opus"]]);videoCodecLabel.hidden=audioOnly;
      resolution.options[resolution.options.length-1].textContent=t("Custom","Свои размеры");
      widthField.text.textContent=t("Maximum width (pixels)","Максимальная ширина (пиксели)");heightField.text.textContent=t("Maximum height (pixels)","Максимальная высота (пиксели)");
      qualityField.text.textContent=t("MP4 quality: 1–100 (0 = automatic)","Качество MP4: 1–100 (0 = автоматически)");videoRateField.text.textContent=t("Video bitrate, kbps (0 = automatic)","Битрейт видео, кбит/с (0 = автоматически)");audioRateField.text.textContent=t("Audio bitrate, kbps (0 = automatic)","Битрейт звука, кбит/с (0 = автоматически)");
      widthField.label.hidden=heightField.label.hidden=audioOnly||resolution.value!=="custom";qualityField.label.hidden=audioOnly||!mp4;videoRateField.label.hidden=audioOnly;audioRateField.label.hidden=mp4&&audioCodec.value!=="aac";
      const controlsLocked=!!recording||opening||refreshing;widthInput.disabled=heightInput.disabled=videoRate.disabled=audioRate.disabled=controlsLocked;qualityInput.disabled=controlsLocked||Number(videoRate.value)>0;
      cameraLabel.hidden=source.value!=="dk-camera";audioLabel.hidden=source.value!=="dk-microphone"&&!mic.checked;
      systemText.textContent=t("System audio source","Источник системного звука");systemHint.textContent=t("Automatic tries desktop audio, a Linux output monitor, then decoded Kinehall audio. Choose Off only for a silent recording.","Автоматический режим использует звук рабочего стола, монитор аудиовыхода Linux или декодированный звук Кинехолла. Выберите «Выключено» только для записи без звука.");systemLabel.hidden=source.value==="dk-microphone";
      rate.options[0].textContent=t("Automatic","Автоматически");rate.options[rate.options.length-1].textContent=t("Custom","Своя частота");customRateField.text.textContent=t("Custom frame rate (1–120 FPS)","Своя частота кадров (1–120 кадр/с)");customRateField.label.hidden=audioOnly||rate.value!=="custom";customRate.disabled=controlsLocked||audioOnly;
      sourceText.textContent=t("Capture source","Источник записи");rateText.textContent=t("Frame rate","Частота кадров");sizeText.textContent=t("Maximum resolution","Максимальное разрешение");
      refresh.textContent=t("Refresh sources","Обновить источники");start.textContent=t("Start recording","Начать запись");stop.textContent=t("Stop and save","Остановить и сохранить");discard.textContent=t("Discard recording","Удалить запись");close.textContent="×";close.dataset.dkDialogClose="true";close.setAttribute("aria-label",recording?t("Hide controls","Скрыть управление"):t("Close","Закрыть"));close.title=close.getAttribute("aria-label");
      const locked=!!recording||opening;refreshQuick();source.disabled=refresh.disabled=cameraDevice.disabled=audioDevice.disabled=systemDevice.disabled=format.disabled=videoCodec.disabled=audioCodec.disabled=locked||refreshing;rate.disabled=resolution.disabled=mic.disabled=locked||refreshing||source.value==="dk-microphone";start.disabled=locked||refreshing||!source.value;stop.disabled=!recording||recording.stopping;pause.disabled=stop.disabled;pause.textContent=recording?.recorder.state==="paused"?t("Resume recording","Продолжить запись"):t("Pause recording","Приостановить запись");discard.disabled=stop.disabled;close.disabled=opening;setIndicator();
    }
    async function refreshDevices(){
      let devices=[];try{devices=await navigator.mediaDevices.enumerateDevices();}catch(_){}
      for(const [select,kind,en,ru] of [[cameraDevice,"videoinput","Camera","Камера"],[audioDevice,"audioinput","Microphone","Микрофон"]]){const old=select.value,def=node("option",t("System default","Системное устройство"));def.value="";select.replaceChildren(def);let n=0;for(const d of devices){if(d.kind!==kind||!d.deviceId||["default","communications"].includes(d.deviceId))continue;const o=node("option",d.label||t(en,ru)+" "+(++n));o.value=d.deviceId;select.append(o);}if([...select.options].some(o=>o.value===old))select.value=old;}
      const oldSystem=systemDevice.options.length?systemDevice.value:"auto",automatic=node("option",t("Automatic (recommended)","Автоматически (рекомендуется)")),off=node("option",t("Off","Выключено"));automatic.value="auto";off.value="";systemDevice.replaceChildren(automatic,off);
      for(const d of devices){if(d.kind!=="audioinput"||!d.deviceId||["default","communications"].includes(d.deviceId)||!/(monitor|loopback|stereo mix|монитор|стереомикшер)/i.test(d.label||""))continue;const o=node("option",d.label);o.value=d.deviceId;systemDevice.append(o);}
      if([...systemDevice.options].some(o=>o.value===oldSystem))systemDevice.value=oldSystem;
    }
    async function sources(){
      if(recording||opening||refreshing)return;refreshing=true;labels();message.textContent=t("Finding screens and windows…","Поиск экранов и окон…");
      const old=source.value;source.replaceChildren();
      const playerOption=node("option",t("Player Video (no desktop or controls)","Видео плеера без рабочего стола и кнопок"));playerOption.value="dk-player-video";source.append(playerOption);
      const camera=node("option",t("Default camera","Камера по умолчанию"));camera.value="dk-camera";const microphone=node("option",t("Microphone only","Только микрофон"));microphone.value="dk-microphone";source.append(camera,microphone);
      try{
        if(bridge.recordingsFolder)destination.textContent=t("Recordings folder: ","Папка записей: ")+await bridge.recordingsFolder();
        const rows=await bridge.screenRecordSources();
        for(const row of rows){const o=node("option",row.name||row.id);o.value=row.id;source.append(o);}if(old==="dk-player-video"||old==="dk-camera"||old==="dk-microphone"||rows.some(r=>r.id===old))source.value=old;else source.value="dk-player-video";
        message.textContent=rows.length?"":t("No screen or window sources found. Camera recording may still work.","Экраны и окна не найдены. Запись камеры может быть доступна.");
      }catch(_){message.textContent=t("Could not list capture sources.","Не удалось получить список источников.");}
      finally{await refreshDevices();refreshing=false;labels();}
    }
    function elapsed(r){const s=Math.max(0,Math.floor(((r.pausedAt||Date.now())-r.started-r.pausedMs)/1000));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
    function progress(r){message.textContent=(r.recorder.state==="paused"?t("Paused","Пауза"):t("Recording","Идёт запись"))+" · "+elapsed(r)+" · "+(r.bytes/1048576).toFixed(1)+t(" MB"," МБ")+(r.audioLabel?" · "+r.audioLabel:"");setIndicator();}
    async function finalize(r){
      if(r.finalizing)return;r.finalizing=true;clearInterval(r.timer);
      for(const track of r.stream.getTracks())track.stop();
      for(const input of r.audioInputs||[])for(const track of input.getTracks())track.stop();
      if(r.tap)try{r.tap.disconnect();}catch(_){}
      if(r.mix)await r.mix.close().catch(()=>{});
      await r.writes.catch(()=>{});
      try{
        if(r.discard){await bridge.screenRecordAction("cancel",r.token);message.textContent=t("Recording discarded.","Запись удалена.");}
        else if(r.failed){const result=await bridge.screenRecordAction("recover",r.token);message.textContent=t("Recording interrupted: ","Запись прервана: ")+(r.error||"")+(result.bytes?t(" · Partial recording retained: "," · Частичная запись сохранена: ")+result.name:t(" · No recording data saved."," · Данные записи отсутствуют."));}
        else{if(r.format==="mp4")message.textContent=t("Exporting MP4…","Экспорт MP4…");const result=await bridge.screenRecordAction("finish",r.token);message.textContent=(result.exportFailed?t("MP4 export failed. Original WebM retained: ","Ошибка экспорта MP4. Исходный WebM сохранён: "):t("Saved: ","Сохранено: "))+result.name;if(r.expectAudio&&result.audioVerified!==true)message.textContent+=result.audioVerified===false?t(" · Warning: no audio track in saved file."," · Внимание: в файле нет звуковой дорожки."):t(" · Audio track could not be verified."," · Не удалось проверить звуковую дорожку.");}
      }catch(_){message.textContent=t("Could not finalize the recording. Check the destination for a partial file.","Не удалось завершить запись. Проверьте папку назначения на наличие частичного файла.");}
      finally{if(recording===r)recording=null;labels();if(!dialog.open)status(message.textContent,!r.failed&&!r.discard,true);}
    }
    function stopNow(r,remove=false){
      if(!r||r.stopping)return;r.stopping=true;r.discard=remove;labels();
      message.textContent=t("Finishing recording…","Завершение записи…");
      try{if(r.recorder.state!=="inactive")r.recorder.stop();else void finalize(r);}catch(_){void finalize(r);}
    }
    async function begin(){
      if(opening||recording||!source.value)return;opening=true;labels();
      let grant=null,stream=null,mix=null,tap=null,audioInputs=[];
      try{
        const radioCapture=source.value==="dk-player-audio",audioOnly=source.value==="dk-microphone"||radioCapture,playerCapture=source.value==="dk-player-video"||radioCapture,noAudio=format.value==="mp4"&&audioCodec.value==="none",systemId=audioOnly||noAudio||playerCapture?"":systemDevice.value;
        const wantMic=!audioOnly&&!noAudio&&!playerCapture&&mic.checked,expectAudio=audioOnly||wantMic||!!systemId||playerCapture;
        const explicitWebm=format.value==="webm"&&!audioOnly&&["vp8","vp9"].includes(videoCodec.value);
        let audioLabel="";
        const custom=resolution.value==="custom",height=custom?Number(heightInput.value):Number(resolution.value),width=custom?Number(widthInput.value):Math.round(height*16/9),fps=rate.value==="auto"?null:rate.value==="custom"?Number(customRate.value):Number(rate.value);
        if(!audioOnly&&fps!==null&&(!Number.isFinite(fps)||fps<1||fps>120)){message.textContent=t("Choose a frame rate from 1 to 120 FPS.","Выберите частоту от 1 до 120 кадр/с.");return;}
        const videoKbps=audioOnly?0:Number(videoRate.value),audioKbps=Number(audioRate.value),quality=format.value==="mp4"?Number(qualityInput.value):0;
        if((!audioOnly&&(!Number.isInteger(width)||width<160||width>7680||!Number.isInteger(height)||height<120||height>4320))||!Number.isInteger(videoKbps)||(videoKbps!==0&&(videoKbps<250||videoKbps>100000))||!Number.isInteger(audioKbps)||(audioKbps!==0&&(audioKbps<32||audioKbps>320))||!Number.isInteger(quality)||quality<0||quality>100){message.textContent=t("Check resolution and bitrate values: video 250–100000 kbps, audio 32–320 kbps, or 0 for automatic.","Проверьте разрешение и битрейт: видео 250–100000 кбит/с, звук 32–320 кбит/с или 0 для автоматического выбора.");return;}
        grant=await bridge.screenRecordBegin(source.value,format.value,videoCodec.value,audioCodec.value,{quality,videoKbps,audioKbps,expectAudio,title:current()?.name||"Video"});if(!grant)return;
        destination.textContent=t("Recordings folder: ","Папка записей: ")+grant.folder;
        const audioConstraint=audioDevice.value?{deviceId:{exact:audioDevice.value}}:true;
        stream=playerCapture?(media.captureStream?.()||media.mozCaptureStream?.()):audioOnly?await navigator.mediaDevices.getUserMedia({audio:audioConstraint,video:false}):await navigator.mediaDevices.getUserMedia({audio:false,video:grant.sourceId==="dk-camera"?{...(cameraDevice.value?{deviceId:{exact:cameraDevice.value}}:{}),width:{ideal:width,max:width},height:{ideal:height,max:height},...(fps===null?{}:{frameRate:{ideal:fps,max:fps}})}:{mandatory:{chromeMediaSource:"desktop",chromeMediaSourceId:grant.sourceId,maxWidth:width,maxHeight:height,...(fps===null?{}:{maxFrameRate:fps})}}});
        if(playerCapture){
          if(!radioCapture&&(!stream||!stream.getVideoTracks().some(track=>track.readyState==="live")))
            throw Error(t("Video capture unavailable for this media.","Невозможно записать видео."));
          // HTMLMediaElement.captureStream() captures the decoded picture only.
          // No window, mouse, seek bar or controls ever enter this stream.
          if(radioCapture){const captured=stream;stream=new MediaStream(captured?.getAudioTracks()||[]);if(captured)for(const track of captured.getVideoTracks())track.stop();audioLabel="Radio audio only";}
          if(!stream.getAudioTracks().length&&ensureVolumeBoost()){
            const graph=volumeAudioGraph;await graph.context.resume();
            const audioDest=graph.context.createMediaStreamDestination();
            graph.gain.connect(audioDest);tap={disconnect:()=>graph.gain.disconnect(audioDest)};
            audioInputs.push(audioDest.stream);
          }
        }
        if(wantMic)audioInputs.push(await navigator.mediaDevices.getUserMedia({audio:audioConstraint,video:false}));
        if(systemId){
          const monitor=async id=>navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:id},echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
          let input=null;
          if(systemId!=="auto"){input=await monitor(systemId);audioLabel=t("System audio monitor","Монитор системного звука");}
          else{
            if(grant.sourceId!=="dk-camera")try{
              input=await navigator.mediaDevices.getUserMedia({audio:{mandatory:{chromeMediaSource:"desktop",chromeMediaSourceId:grant.sourceId}},video:false});
              audioLabel=t("Desktop audio","Звук рабочего стола");
            }catch(_){}
            if(input&&!input.getAudioTracks().length){input.getTracks().forEach(track=>track.stop());input=null;}
            if(!input){
              for(const option of Array.from(systemDevice.options).filter(o=>o.value&&o.value!=="auto")){
                try{input=await monitor(option.value);if(input.getAudioTracks().length){audioLabel=t("System audio monitor","Монитор системного звука");break;}input.getTracks().forEach(track=>track.stop());input=null;}catch(_){input=null;}
              }
            }
            if(!input){
              // Tap the existing decoded audio graph rather than binding the
              // media element twice or playing a second copy of the audio.
              if(!current()||state.stopped||digitalLink||mkvAudio||!ensureVolumeBoost())throw Error(t("System audio is unavailable. Choose an output monitor, open a decoded video, or explicitly select Off.","Системный звук недоступен. Выберите монитор аудиовыхода, откройте декодированное видео или явно отключите звук."));
              const graph=volumeAudioGraph;await graph.context.resume();
              const destination=graph.context.createMediaStreamDestination();
              graph.gain.connect(destination);tap={disconnect:()=>graph.gain.disconnect(destination)};
              input=destination.stream;audioLabel=t("Kinehall audio only","Только звук Кинехолла");
            }
          }
          audioInputs.push(input);
        }
        if(audioInputs.some(input=>!input.getAudioTracks().length))throw Error("Audio input unavailable");
        if(audioInputs.length===1){for(const track of audioInputs[0].getAudioTracks())stream.addTrack(track);}
        if(audioInputs.length>1){
          mix=new AudioContext();await mix.resume();
          const dest=mix.createMediaStreamDestination();
          for(const input of audioInputs){const gain=mix.createGain();gain.gain.value=0.5;mix.createMediaStreamSource(input).connect(gain).connect(dest);}
          for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
        }
        const captureVideoRate=format.value==="webm"&&videoKbps?videoKbps*1000:height>=2160?12000000:height>=1080?6000000:3000000;
        const captureAudioRate=format.value==="webm"&&audioKbps?audioKbps*1000:128000;
        const hasAudio=stream.getAudioTracks().some(track=>track.readyState==="live");
        if(expectAudio&&!hasAudio)throw Error(t("Requested audio track unavailable","Запрошенная звуковая дорожка недоступна"));
        const mime=(explicitWebm?[`video/webm;codecs=${videoCodec.value}${hasAudio?",opus":""}`]:audioOnly?["audio/webm;codecs=opus","audio/webm"]:hasAudio?["video/webm;codecs=vp8,opus","video/webm;codecs=vp9,opus","video/webm"]:["video/webm;codecs=vp8","video/webm;codecs=vp9","video/webm"]).find(x=>MediaRecorder.isTypeSupported(x));
        if(!mime)throw Error("WebM recording unavailable");
        const recorder=new MediaRecorder(stream,audioOnly?{mimeType:mime,audioBitsPerSecond:captureAudioRate}:{mimeType:mime,videoBitsPerSecond:captureVideoRate,...(stream.getAudioTracks().length?{audioBitsPerSecond:captureAudioRate}:{})});
        const r={token:grant.token,format:format.value,stream,recorder,mix,tap,audioInputs,expectAudio,audioLabel,started:Date.now(),pausedAt:0,pausedMs:0,bytes:0,writes:Promise.resolve(),pending:0,stopping:false,failed:false,discard:false};
        recording=r;
        recorder.ondataavailable=e=>{
          if(!e.data.size||r.discard||r.failed)return;
          r.pending+=e.data.size;
          if(r.pending>64*1024*1024){r.failed=true;r.error=t("Disk write queue overloaded","Очередь записи на диск переполнена");stopNow(r);return;}
          r.writes=r.writes.then(async()=>{
            for(let at=0;at<e.data.size;at+=4*1024*1024){
              if(r.discard||r.failed)return;
              const bytes=new Uint8Array(await e.data.slice(at,at+4*1024*1024).arrayBuffer());
              r.bytes=await bridge.screenRecordAction("append",r.token,bytes);
            }
          }).catch(error=>{r.failed=true;r.error=String(error?.message||error);stopNow(r);}).finally(()=>{r.pending-=e.data.size;});
        };
        recorder.onpause=()=>{r.pausedAt=Date.now();labels();progress(r);};
        recorder.onresume=()=>{if(r.pausedAt)r.pausedMs+=Date.now()-r.pausedAt;r.pausedAt=0;labels();progress(r);};
        recorder.onerror=event=>{r.failed=true;r.error=String(event.error?.message||event.error?.name||t("Encoder error","Ошибка кодировщика"));stopNow(r);};
        recorder.onstop=()=>void finalize(r);
        for(const track of new Set([...stream.getTracks(),...audioInputs.flatMap(input=>input.getAudioTracks())]))track.addEventListener("ended",()=>{if(!r.stopping&&!r.finalizing){r.failed=true;r.error=t("Capture source ended","Источник записи отключился");stopNow(r);}}, {once:true});
        recorder.start(1000);r.timer=setInterval(()=>{if(!r.stopping)progress(r);},1000);progress(r);dialog.close();grant=null;stream=null;mix=null;tap=null;audioInputs=[];
      }catch(error){
        if(stream)for(const track of stream.getTracks())track.stop();
        for(const input of audioInputs)for(const track of input.getTracks())track.stop();
        if(tap)try{tap.disconnect();}catch(_){}
        if(mix)await mix.close().catch(()=>{});
        if(grant)try{await bridge.screenRecordAction("cancel",grant.token);}catch(_){}
        if(recording){clearInterval(recording.timer);recording=null;}
        message.textContent=t("Capture could not start: ","Не удалось начать запись: ")+String(error?.message||error?.name||error);if(!dialog.open)status(message.textContent,false,true);
      }finally{opening=false;labels();}
    }
    refresh.onclick=()=>void sources();source.onchange=mic.onchange=format.onchange=resolution.onchange=rate.onchange=audioCodec.onchange=videoRate.onchange=labels;start.onclick=()=>void begin();stop.onclick=()=>stopNow(recording);
    pause.onclick=()=>{const r=recording;if(!r||r.stopping)return;try{if(r.recorder.state==="recording")r.recorder.pause();else if(r.recorder.state==="paused")r.recorder.resume();}catch(_){message.textContent=t("Recording state could not be changed.","Не удалось изменить состояние записи.");}labels();};
    discard.onclick=()=>{if(confirm(t("Discard this recording?","Удалить эту запись?")))stopNow(recording,true);};
    close.onclick=()=>{if(!opening)dialog.close();};
    dialog.addEventListener("cancel",event=>{if(opening)event.preventDefault();});
    dialog.addEventListener("keydown",event=>{if(event.key==="Escape"&&!opening){event.preventDefault();event.stopImmediatePropagation();dialog.close();}});
    openScreenRecorder=()=>{
      settingsDetails.open=false;labels();if(!dialog.open)dialog.show();if(!recording)void sources();
    };
    bridge.onOpenMediaTool?.(kind=>{if(kind==="screen-recording")openScreenRecorder();});
    refreshQuick();
  }
  const canJumpToTime=()=>{
    const item=current(),length=playbackDuration();
    return Boolean(item&&!state.stopped&&!item.liveChannel&&Number.isFinite(length)&&length>0);
  };
  const parseJumpTime=raw=>{
    const value=String(raw).trim();
    if(!/^\d{1,7}(?::\d{1,2}){0,2}(?:\.\d{1,3})?$/.test(value))return NaN;
    const parts=value.split(":").map(Number);
    if(parts.slice(1).some(part=>part>=60))return NaN;
    return parts.reduce((total,part)=>total*60+part,0);
  };
  const openJumpToTime=()=>{
    if(!window.DKLibraryBridge?.internalPages||!canJumpToTime()||document.querySelector("dialog[open]"))return;
    const item=current(),epoch=item.playbackEpoch;
    const dlg=document.createElement("dialog");dlg.className="dk-jump-dialog";
    dlg.setAttribute("aria-labelledby","dkJumpHeading");
    dlg.innerHTML='<form><strong id="dkJumpHeading">Jump to Time</strong><label for="dkJumpPosition">Time (hours:minutes:seconds)</label><input id="dkJumpPosition" type="text" inputmode="decimal" autocomplete="off" maxlength="24" required><p class="helper" id="dkJumpLength"></p><p class="helper" id="dkJumpError" role="alert"></p><div class="inline-buttons"><button type="button" class="btn" data-jump-cancel data-dk-dialog-close="true">Cancel</button><button type="submit" class="btn primary">Jump</button></div></form>';
    const input=dlg.querySelector("input"),feedback=dlg.querySelector("#dkJumpError");
    input.value=time(playbackSeconds());input.setAttribute("aria-describedby","dkJumpLength dkJumpError");
    dlg.querySelector("#dkJumpLength").textContent=streamSay("Duration: ","Длительность: ")+time(playbackDuration());
    dlg.querySelector("[data-jump-cancel]").addEventListener("click",()=>dlg.close());
    dlg.querySelector("form").addEventListener("submit",event=>{
      event.preventDefault();
      if(current()!==item||item.playbackEpoch!==epoch||!canJumpToTime()){dlg.close();return;}
      const value=parseJumpTime(input.value),length=playbackDuration();
      if(!Number.isFinite(value)||value<0||value>=length){feedback.textContent="Enter a valid time before the end of the video.";window.DKLocale?.apply();input.focus();return;}
      dlg.close();setPlaybackPosition(value);updateTime();revealControls();
    });
    dlg.addEventListener("close",()=>{dlg.remove();revealControls();},{once:true});
    screen.append(dlg);dlg.showModal();window.DKLocale?.apply();input.focus();input.select();revealControls();
  };
  // Edit exact original-media positions without changing the whole-file repeat mode.
  const openABEditor=()=>{
    if(!canSetAB()||document.querySelector("dialog[open]"))return;
    const item=current(),epoch=item.playbackEpoch,existing=validAB(item,abLoop)?abLoop:null;
    const dialog=document.createElement("dialog");dialog.className="dk-jump-dialog dk-ab-dialog";dialog.setAttribute("aria-labelledby","dkABHeading");
    dialog.innerHTML='<form><strong id="dkABHeading">A–B Repeat</strong><p class="helper" data-ab-duration></p><label for="dkABStart">Start A (seconds or hh:mm:ss.sss)</label><div class="dk-ab-field"><input id="dkABStart" type="text" maxlength="24" required><button type="button" class="btn" data-ab-start>Use current</button></div><label for="dkABEnd">End B (seconds or hh:mm:ss.sss)</label><div class="dk-ab-field"><input id="dkABEnd" type="text" maxlength="24" required><button type="button" class="btn" data-ab-end>Use current</button></div><label for="dkABCount">Additional repeats (0 = infinite)</label><input id="dkABCount" type="number" min="0" max="999" step="1" required><p class="helper">After the final pass, normal playback continues. Original files are unchanged.</p><p class="helper" data-ab-error role="alert"></p><div class="inline-buttons"><button type="submit" class="btn primary">Apply and seek to A</button><button type="button" class="btn" data-ab-clear>Clear loop</button><button type="button" class="btn" data-ab-cancel>Cancel</button></div></form>';
    const a=dialog.querySelector("#dkABStart"),b=dialog.querySelector("#dkABEnd"),count=dialog.querySelector("#dkABCount"),error=dialog.querySelector("[data-ab-error]");
    const precise=n=>String(Math.round(n*1000)/1000),length=playbackDuration(),at=playbackSeconds(),start=existing?.a??Math.min(at,Math.max(0,length-.5));
    a.value=precise(start);b.value=precise(existing?.b??Math.min(length,start+10));count.value=String(existing?.limit||0);dialog.querySelector("[data-ab-duration]").textContent="Duration: "+time(length)+(existing?.b!=null?" · "+abLabel(existing):"");
    const valid=()=>current()===item&&item.playbackEpoch===epoch&&canSetAB();
    for(const [selector,input] of [["[data-ab-start]",a],["[data-ab-end]",b]])dialog.querySelector(selector).onclick=()=>{if(valid())input.value=precise(playbackSeconds());};
    dialog.querySelector("[data-ab-cancel]").onclick=()=>dialog.close();dialog.querySelector("[data-ab-clear]").onclick=()=>{if(validAB(item,abLoop)&&current()===item)clearAB(true);dialog.close();};
    dialog.querySelector("form").onsubmit=event=>{event.preventDefault();if(!valid()){dialog.close();return;}const start=parseJumpTime(a.value),end=parseJumpTime(b.value),limit=Number(count.value);if(!abRangeValid(start,end,playbackDuration())||count.value===""||!abCountValid(limit)){error.textContent="Enter a valid range at least 0.5 seconds long, within the video, and 0–999 additional repeats.";return;}
      const loop={item,epoch,a:start,b:end,limit,repeated:0,busy:true};abLoop=loop;cancelNextCountdown();watchSample=null;item.historyResumeTarget=0;dialog.close();
      const done=ok=>{if(abLoop!==loop||!validAB(current(),loop))return;loop.busy=false;if(!ok){clearAB();status("Could not seek to loop start.");return;}status("A–B: "+time(start)+" to "+time(end)+" · "+abLabel(loop),true);};
      if(codecPlayback?.isActive(item))void Promise.resolve(codecPlayback.seek(item,start)).then(done,()=>done(false));else{try{media.currentTime=start;done(true);}catch(_){done(false);}}updateTime();};
    dialog.addEventListener("close",()=>{dialog.remove();revealControls();},{once:true});screen.append(dialog);dialog.showModal();a.focus();a.select();revealControls();
  };
  // Named source-clock bookmarks are separate from resume/watched history.
  // Use a validated catalog identity and edition fingerprint, never a title.
  const bookmarkKey=item=>{
    const file=item?.file,id=item?.libraryId||file?.nativeId;
    if(!file||file.dvdToken||item.kind!=="file"||!/^native:[a-f0-9]{64}$/.test(String(id||""))||
       !Number.isFinite(file.size)||!Number.isFinite(file.lastModified))return null;
    return "dk-kinehall.bookmarks.v1:"+id+":"+file.size+":"+Math.trunc(file.lastModified);
  };
  const canBookmark=()=>Boolean(window.DKLibraryBridge?.internalPages&&canJumpToTime()&&bookmarkKey(current()));
  const readBookmarks=key=>{
    const rows=read(key,[]);
    return Array.isArray(rows)?rows.filter(row=>row&&typeof row.name==="string"&&row.name.length<=120&&Number.isFinite(row.at)&&row.at>=0).slice(0,100):[];
  };
  const openBookmarks=()=>{
    if(!canBookmark()||document.querySelector("dialog[open]"))return;
    const item=current(),key=bookmarkKey(item),epoch=item.playbackEpoch;
    const valid=()=>current()===item&&item.playbackEpoch===epoch&&bookmarkKey(item)===key&&canBookmark();
    const dialog=document.createElement("dialog");dialog.className="dk-jump-dialog dk-bookmark-dialog";
    dialog.setAttribute("aria-labelledby","dkBookmarkHeading");
    dialog.innerHTML='<form><strong id="dkBookmarkHeading">Scene bookmarks</strong><label for="dkBookmarkName">Bookmark name</label><input id="dkBookmarkName" type="text" maxlength="120" autocomplete="off" required><label for="dkBookmarkTime">Time (hours:minutes:seconds)</label><input id="dkBookmarkTime" type="text" maxlength="24" autocomplete="off" required><div class="inline-buttons"><button class="btn primary" type="submit">Save bookmark</button><button type="button" class="btn" data-bookmark-current>Use current time</button><button type="button" class="btn" data-bookmark-new>New bookmark</button></div><p class="helper" role="alert" data-bookmark-feedback></p><div class="dk-bookmark-list" data-bookmark-list></div><button type="button" class="btn" data-bookmark-close>Close</button></form>';
    const name=dialog.querySelector("#dkBookmarkName"),at=dialog.querySelector("#dkBookmarkTime"),feedback=dialog.querySelector("[data-bookmark-feedback]"),list=dialog.querySelector("[data-bookmark-list]");
    let rows=readBookmarks(key),editing=-1;
    const position=()=>String(Math.max(0,Math.floor((Number(playbackSeconds())||0)*1000)/1000));
    const report=label=>{feedback.textContent=label;window.DKLocale?.apply();};
    const storeRows=next=>{
      if(!valid()){dialog.close();return false;}
      try{localStorage.setItem(key,JSON.stringify(next));rows=next;return true;}
      catch(_){report("Could not save bookmarks.");return false;}
    };
    const reset=()=>{editing=-1;name.value="";at.value=position();};
    const button=(label,action)=>{
      const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=label;b.addEventListener("click",action);return b;
    };
    const draw=()=>{
      list.replaceChildren();
      const ordered=rows.map((row,index)=>({row,index})).sort((a,b)=>a.row.at-b.row.at);
      if(!ordered.length){const empty=document.createElement("p");empty.className="helper";empty.textContent="No scene bookmarks yet.";list.append(empty);}
      for(const {row,index} of ordered){
        const entry=document.createElement("div");entry.className="dk-bookmark-entry";
        const label=document.createElement("span");label.textContent=time(row.at)+" · "+row.name;
        const actions=document.createElement("div");actions.className="inline-buttons";
        const jump=button("Jump",()=>{if(!valid()){dialog.close();return;}if(row.at>=playbackDuration()){report("Enter a valid time before the end of the video.");return;}dialog.close();setPlaybackPosition(row.at);updateTime();});
        jump.disabled=row.at>=playbackDuration();
        actions.append(jump,button("Edit",()=>{editing=index;name.value=row.name;at.value=String(row.at);name.focus();}),button("Delete",()=>{
          if(storeRows(rows.filter((_,i)=>i!==index))){reset();draw();report("Bookmark deleted.");}
        }));
        entry.append(label,actions);list.append(entry);
      }
      window.DKLocale?.apply();
    };
    dialog.querySelector("[data-bookmark-current]").addEventListener("click",()=>{at.value=position();});
    dialog.querySelector("[data-bookmark-new]").addEventListener("click",()=>{reset();name.focus();});
    dialog.querySelector("[data-bookmark-close]").addEventListener("click",()=>dialog.close());
    dialog.querySelector("form").addEventListener("submit",event=>{
      event.preventDefault();
      if(!valid()){dialog.close();return;}
      const title=name.value.trim(),seconds=parseJumpTime(at.value);
      if(!title){report("Enter a bookmark name.");name.focus();return;}
      if(!Number.isFinite(seconds)||seconds<0||seconds>=playbackDuration()){report("Enter a valid time before the end of the video.");at.focus();return;}
      if(editing<0&&rows.length>=100){report("This file already has 100 bookmarks.");return;}
      const next=rows.slice(),row={name:title.slice(0,120),at:seconds};
      if(editing>=0)next[editing]=row;else next.push(row);
      if(storeRows(next)){reset();draw();report("Bookmark saved.");}
    });
    dialog.addEventListener("close",()=>{dialog.remove();revealControls();},{once:true});
    reset();draw();screen.append(dialog);dialog.showModal();window.DKLocale?.apply();name.focus();revealControls();
  };
  const buildContextMenu = () => {
    contextMenu.replaceChildren();
    const close=document.createElement("button");close.type="button";close.className="dk-menu-close";close.textContent="×";close.setAttribute("aria-label",streamSay("Close","Закрыть"));close.onclick=closeContextMenu;contextMenu.append(close);
    activeMenuSection = contextMenu;
    addMenuHeading("Playback");
    if(isLiveRadio(current())&&current()?.radioWiki)addMenuItem("Station Wiki",openStationWiki);
    addMenuItem(isLiveRadio(current())?(state.stopped?"Power On":"Power Off"):media.paused ? "▶  Play" : "⏸  Pause", togglePlayback);
    addMenuItem("⏹  Stop", () => byId("stop").click());
    addMenuItem("⏮  Previous", () => byId("previous").click(), {disabled:byId("previous").disabled});
    addMenuItem("⏭  Next", () => byId("next").click(), {disabled:byId("next").disabled});
    addMenuItem("↶  Back 10 seconds", () => skipTen(-10),
      {disabled: !current() || !Number.isFinite(media.duration) || state.stopped});
    addMenuItem("↷  Forward 10 seconds", () => skipTen(10),
      {disabled: !current() || !Number.isFinite(media.duration) || state.stopped});

    if(window.DKLibraryBridge?.internalPages){for(const tier of ["short","medium","long"]){const seconds=jumpSteps()[tier];addMenuItem("Back "+seconds+" seconds",()=>seekTier(tier,-1),{disabled:!seekTierAvailable()});addMenuItem("Forward "+seconds+" seconds",()=>seekTier(tier,1),{disabled:!seekTierAvailable()});}addMenuItem("Jump to Time",openJumpToTime,{disabled:!canJumpToTime()});addMenuItem("Scene bookmarks",openBookmarks,{disabled:!canBookmark()});
      addMenuItem("Edit A–B repeat…",openABEditor,{disabled:!canSetAB()});
      addMenuItem("Set loop start (A)",setABStart,{disabled:!canSetAB()});
      addMenuItem("Set loop end (B)",setABEnd,{disabled:!canSetAB()||!validAB(current(),abLoop)});
      addMenuItem("Clear A–B loop",()=>clearAB(true),{disabled:!validAB(current(),abLoop)});
    }
    addMenuHeading("Playback format");
    for (const [value,label] of [["auto","Automatic"],["original","Original (no conversion)"],
      ["mp4","MP4 (H.264/AAC)"],["webm","WebM (VP9/Opus)"]]) {
      addMenuItem(label, () => {
        if(playbackFormatInput.value===value)return;
        playbackFormatInput.value=value;
        playbackFormatInput.dispatchEvent(new Event("change",{bubbles:true}));
      }, {checked: playbackSettings.format===value});
    }

    addMenuHeading("Subtitles");
    const tracks = subtitleTracks();
    addMenuItem("Subtitles off", () => switchSubtitles(-1),
      {checked: !dvdSubOn(current()) && !state.activePgsTrack && state.activeEmbeddedTrack === null &&
        !state.mkvSubtitlePending &&
        tracks.every(track => track.mode !== "showing")});
    tracks.forEach((track, index) => addMenuItem(
      track.label || track.language || "Subtitle track " + (index + 1),
      () => switchSubtitles(index), {checked: track.mode === "showing"}));
    const item = current();
    if(nativeSubtitleAvailable(item)) {
      const nativeTracks=item.nativeSubtitleTracks||[];
      if(nativeTracks.length) {
        addMenuSubheading("Included subtitle tracks");
        nativeTracks.forEach((track,index)=>{
          const bitmap=isDVDSubtitle(item,track);
          const supported=bitmap||isTextNativeSubtitle(track)&&broadcastTextAllowed(item,track)&&!!item.file&&!item.file.dvdToken&&
            typeof window.DKCodecBridge?.subtitleVtt==="function";
          addMenuItem((track.title||track.language||"Subtitle "+(index+1))+
            (track.codec?" · "+track.codec:""),
            ()=>{if(bitmap)void changeDVDSubtitle(item,index);else if(supported)void loadNativeSubtitle(item,track,index);},
            {checked:bitmap?item.dvdSubtitleIndex===index:supported?state.nativeSubtitle?.item===item &&
              state.nativeSubtitle.index===index:undefined,
              disabled:!supported,
              reason:"This graphical subtitle track needs a separate decoder."});
        });
      }
    }
    if (item && item.mkvInspection && item.mkvInspection !== "not-mkv") {
      const embedded = item.embeddedSubtitles || [];
      if (embedded.length) {
        addMenuSubheading("MKV embedded subtitles");
        embedded.forEach(track => {
          const name = track.name || track.language || "Subtitle " + track.number;
          const text = !!(window.DKMkvSubtitles &&
            window.DKMkvSubtitles.canExtract(track.codec));
          const pgs = !!(window.DKPGS && window.DKPGS.canRender(track.codec));
          const vobsub = !!(window.DKVobSub && window.DKVobSub.canRender(track.codec));
          const supported = text || pgs || vobsub;
          const selected = state.activePgsTrack ?
            state.activePgsTrack.number === track.number :
            state.activeEmbeddedTrack === track.number &&
            tracks.some(t => t.mode === "showing" && state.subtitleNode &&
              t === state.subtitleNode.track);
          addMenuItem(name + " · " + track.codec +
            (supported ? "" : " · Codec unsupported"),
            () => { if (pgs) void loadPgsTrack(track);
              else if (vobsub) void loadVobSubTrack(track);
              else void loadEmbeddedTrack(track); },
            {checked: supported ? selected : undefined, disabled: !supported,
              reason: "This subtitle codec is not yet supported by the player."});
        });
      } else if (item.mkvInspection === "pending") {
        addMenuItem("Checking MKV subtitle tracks…", () => {}, {disabled: true});
      } else {
        addMenuItem(item.mkvInspection === "unavailable" ?
          "Could not inspect embedded MKV tracks" :
          "No embedded subtitle tracks found", () => {}, {disabled: true});
      }
    }
    addMenuItem("＋ Load subtitle file…", () => byId("subtitlePicker").click());

    addMenuHeading("Audio tracks");
    if (codecPlayback?.isActive(current())) {
      const item=current();
      const nativeTracks=item.nativeAudioTracks||[];
      if(nativeTracks.length) {
        addMenuSubheading("Included audio tracks");
        nativeTracks.forEach((track,index)=>addMenuItem(
          (track.title||track.language||"Audio track "+(index+1))+
            (track.codec?" · "+track.codec:""),
          ()=>{
            item.codecAudioIndex=index;
            item.sourceAudioResolved=true;
            state.audioPreferences[item.key]=audioApi.sourcePreference(track,index);
            write(store.audioPreferences,state.audioPreferences);
            void codecPlayback.start(item,playbackSeconds(),!media.paused,
              ["mp4","webm"].includes(item.requestedFormat)?
          item.requestedFormat:"auto",index);
          },
          {checked:(item.codecAudioIndex||0)===index}
        ));
      }
    }
    if (mkvAudio && mkvAudio.selectedNumber() !== null)
      addMenuItem("Use original audio",restoreOriginalAudio);
    const audios = audioTracks();
    if (audios.length) {
      addMenuSubheading("Player audio tracks");
      audios.forEach((track,index) => addMenuItem(
        audioApi.labelNative(track,index),
        () => selectAudioTrack(index), {checked: Boolean(track.enabled)}));
    } else if (!codecPlayback?.isActive(current())) {
      addMenuItem("Audio-track switching unavailable", () => {},
        {disabled: true,reason: "This playback engine does not expose switchable audio streams."});
    }
    if (item && item.mkvInspection !== "not-mkv") {
      if (item.embeddedAudio && item.embeddedAudio.length) {
        addMenuSubheading("Embedded MKV audio · WebCodecs");
        item.embeddedAudio.forEach(track => {
          const usingNative=!!codecPlayback?.isActive(item);
          const possible = usingNative || !!(mkvAudio && mkvAudio.canAttempt(track));
          const selected=usingNative?
            (item.embeddedAudio||[]).findIndex(t=>t.number===track.number) ===
              (item.codecAudioIndex||0) :
            !!(mkvAudio && mkvAudio.selectedNumber()===track.number);
          addMenuItem(audioApi ? audioApi.labelEmbedded(track) :
            (track.name || track.language || track.codec),
            () => { if (possible) void chooseEmbeddedAudio(item,track); },
            {checked:possible ? selected : undefined,
              disabled:!possible,
              reason:"This audio format is not supported by the current decoder."});
        });
      } else if (item.mkvInspection === "pending") {
        addMenuItem("Checking MKV audio tracks…", () => {}, {disabled:true});
      }
    }

    addMenuHeading("Speed");
    for (const speed of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
      addMenuItem(speed + "×", () => {
        media.playbackRate = speed;
        byId("rate").value = String(speed);
      }, {checked: Math.abs(media.playbackRate - speed) < 0.01});
    }
    const cues = getChapterEntries();
    if (cues.length) {
      addMenuHeading("Chapters");
      for (const cue of cues) addMenuItem(
        time(cue.startTime) + "  " + (cue.text || "Chapter"),
        () => { setPlaybackPosition(cue.startTime); });
    }

    // Standalone: one entry opens the real picture settings category.
    // Preserve the hosted menu and all of its original shortcuts.
    if(openPictureAdjustments){
      activeMenuSection=contextMenu;
      addMenuItem("Picture Settings",()=>openPictureAdjustments(),
        {disabled:!current()||current().audio||state.stopped}).classList.add("dk-menu-picture-adjustments");
    }else{
      addMenuHeading("Picture");
      addMenuItem("Fit full picture", () => {
        if(setPictureFit)setPictureFit("fit");else{screen.classList.remove("fit-cover");syncPgsOverlay();}
      }, {checked: !screen.classList.contains("fit-cover")});
      addMenuItem("Fill frame (crop edges)", () => {
        if(setPictureFit)setPictureFit("fill");else{screen.classList.add("fit-cover");syncPgsOverlay();}
      }, {checked: screen.classList.contains("fit-cover")});
      addMenuItem(document.fullscreenElement ? "Exit fullscreen" : "Fullscreen",
        () => { void toggleFullscreen(); });
      addMenuItem("Picture in picture", () => byId("pip").click(),
        {disabled: byId("pip").hidden});
    }
    activeMenuSection=contextMenu;
    if(window.DKLibraryBridge?.internalPages)addMenuItem("Take video snapshot",()=>void takeVideoSnapshot(),{disabled:!canTakeSnapshot()});
    addMenuItem("Programme information",()=>void openProgrammeInfo(),{disabled:!current()});
    if(canOnDemand(current())){addMenuItem("Watch on demand",()=>void switchOnDemand(false));addMenuItem("Start programme from beginning",()=>void switchOnDemand(false,true));}
    addMenuItem("Media information (technical)", openMediaInfo).classList.add("dk-menu-information");
  };
  // If Matroska inspection finishes while the Subtitles section is open,
  // replace its temporary "Checking..." row with the actual embedded tracks.
  // Keep the section expanded and never launch the external file chooser.
  const refreshOpenSubtitleMenu = () => {
    if (!menuOpen || contextMenu.hidden) return;
    const existing = contextMenu.querySelector(
      '.context-section-toggle[data-menu-section="Subtitles"]');
    if (!existing || existing.getAttribute("aria-expanded") !== "true") return;
    const scrollTop = contextMenu.scrollTop;
    buildContextMenu();
    if (window.DKLocale) window.DKLocale.apply();
    const section = contextMenu.querySelector(
      '.context-section-toggle[data-menu-section="Subtitles"]');
    if (section) section.click();
    contextMenu.scrollTop = scrollTop;
    fitContextMenu();
  };
  // VLC-style Statistics in the original Media Information dialog.
  // Reading the HTMLMediaElement is safe for both files and network streams;
  // unavailable decoder counters remain "Not reported", not invented zeros.
  const playbackStats=window.DKPlaybackStatistics?.createTracker?.()||null;
  const mediaStatsEntries=[
    ["State",v=>v.state],
    ["Position",v=>v.position.toFixed(1)+" s"],
    ["Duration",v=>v.duration===null?"Live / unknown":v.duration.toFixed(1)+" s"],
    ["Playback speed",v=>v.speed.toFixed(2)+"×"],
    ["Video size",v=>v.width&&v.height?v.width+" × "+v.height:"Not reported"],
    ["Buffered ahead",v=>v.ahead.toFixed(1)+" s"],
    ["Buffered ranges",v=>String(v.ranges)],
    ["Buffered total",v=>v.bufferedSeconds.toFixed(1)+" s"],
    ["Decoder ready state",v=>String(v.readyState)+" / 4"],
    ["Video frames",v=>v.totalFrames===null?"Not reported":String(v.totalFrames)],
    ["Dropped frames",v=>v.droppedFrames===null?"Not reported":String(v.droppedFrames)],
    ["Corrupted frames",v=>v.corruptFrames===null?"Not reported":String(v.corruptFrames)],
    ["Observed frame rate",v=>v.decodedFps===null?"Not reported":v.decodedFps.toFixed(1)+" fps"],
    ["Mean observed playing FPS",v=>v.averageFps===null?"Not reported":v.averageFps.toFixed(1)+" fps"],
    ["Dropped frame percentage",v=>v.dropPercent===null?"Not reported":v.dropPercent.toFixed(2)+"%"],
    ["Sampled time",v=>v.observed.toFixed(1)+" s"],
    ["Sampled playing time",v=>v.playing.toFixed(1)+" s"],
    ["Sampled buffering time",v=>v.bufferingTime.toFixed(1)+" s"],
    ["Sampled paused time",v=>v.pausedTime.toFixed(1)+" s"],
    ["Observed stalls",v=>String(v.stalls)],
    ["Observed waits",v=>String(v.waits)],
    ["Network throughput",v=>v.measuredBps===null?"Not reported":(v.measuredBps/1e6).toFixed(2)+" Mbps"],
    ["Selected stream bitrate",v=>v.selectedBitrate===null?"Not reported":(v.selectedBitrate/1e6).toFixed(2)+" Mbps"],
    ["Segment retries",v=>v.retries===null?"Not reported":String(v.retries)],
    ["Peak sampled throughput",v=>v.peakBps===null?"Not reported":(v.peakBps/1e6).toFixed(2)+" Mbps"],
    ["Adaptive quality changes",v=>v.adaptiveSwitches===null?"Not reported":String(v.adaptiveSwitches)],
    ["Dropped network datagrams",v=>v.datagramDrops===null?"Not reported":String(v.datagramDrops)],
    ["Stream decoder mode",v=>v.decoderHardware||"Not reported"],
    ["Stream decoder speed",v=>v.decoderSpeed===null?"Not reported":v.decoderSpeed.toFixed(2)+"×"]
  ];
  const mediaStatsCells=[];
  const mediaStatsDetails=byId("mediaStatsDetails");
  if(mediaStatsDetails&&playbackStats){
    for(const [label] of mediaStatsEntries){
      const dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=label;dd.textContent="Not reported";
      mediaStatsDetails.append(dt,dd);mediaStatsCells.push(dd);
    }
  }
  let mediaStatsTimer=null,statsRequestPending=false,lastInfoStreamStats=0;
  const stopMediaStats=()=>{
    if(mediaStatsTimer!==null){clearInterval(mediaStatsTimer);mediaStatsTimer=null;}playbackStats?.suspend();
  };
  const refreshMediaStats=()=>{
    if(infoPanel.hidden||!current()){stopMediaStats();return;}
    if(!playbackStats)return;
    const item=current();
    const stats=playbackStats.sample(media,item,{
      stopped:state.stopped,
      streamStats:isStream(item)?streamStats:null
    });
    for(let i=0;i<mediaStatsCells.length;i++)
      mediaStatsCells[i].textContent=mediaStatsEntries[i][1](stats);
    // The stream overlay has an independent opt-in visibility setting.
    // Media Information may request the same already-available counters
    // without enabling a permanent on-picture overlay or restarting media.
    if(isStream(item)&&streamBridge?.networkStreamStats&&item.networkToken&&
        !statsRequestPending&&Date.now()-lastInfoStreamStats>=2500){
      statsRequestPending=true;lastInfoStreamStats=Date.now();
      const token=item.networkToken,epoch=item.playbackEpoch;
      Promise.all([Promise.resolve().then(()=>streamBridge.networkStreamStats(token)),
        Promise.resolve().then(()=>rawCodecBridge?.streamStatus?.(token)).catch(()=>null)])
        .then(([value,decoder])=>{
          if(current()===item&&item.playbackEpoch===epoch&&item.networkToken===token&&value&&typeof value==="object")
            streamStats={...value,decoder};
        }).catch(()=>{}).finally(()=>{statsRequestPending=false;});
    }
  };
  const startMediaStats=()=>{
    stopMediaStats();refreshMediaStats();
    if(!infoPanel.hidden)mediaStatsTimer=setInterval(refreshMediaStats,1000);
  };
  byId("resetMediaStats")?.addEventListener("click",()=>{playbackStats?.reset();refreshMediaStats();});
  for(const kind of ["waiting","stalled"])
    media.addEventListener(kind,()=>{
      if(current()&&!state.stopped&&!media.paused&&!media.seeking)
        playbackStats?.record(current(),kind);
    });
  let onDemandBusy=false;
  function canOnDemand(item){const p=item?.programme;return !!(item?.networkTransport==="virtual"&&!item.tvReplay&&!isLiveRadio(item)&&p?.id&&["movie","tv"].includes(p.kind)&&!state.stopped);}
  async function switchOnDemand(paused=false,restart=false){
    const item=current();if(onDemandBusy||!canOnDemand(item))return false;onDemandBusy=true;
    const epoch=item.playbackEpoch,programme=item.programme;
    const at=restart?0:Math.max(0,Math.min(Math.max(0,programme.end-programme.start-.1),window.DKMetroMediaPreview?.livePosition?.(media,programme.instance)??((Date.now()/1000)-programme.start)));
    try{
      const row=await window.DKLibraryStore?.item(programme.id);
      if(current()!==item||item.playbackEpoch!==epoch||!row||row.resetArchived||row.scopeExcluded||row.missing||row.unavailable)throw Error("Local programme unavailable");
      const selected=row.source==="native"?window.DKNativeFile.create(row,await window.DKLibraryBridge.nativeOpen(row.id,row.nativePath),window.DKLibraryBridge):await window.DKLibraryStore.openFile(row,{requestPermission:true});
      if(current()!==item||item.playbackEpoch!==epoch)return false;
      if(paused){item.autoplayRequested=false;cancelNetworkRetry();media.pause();}
      let index=existingLibraryIndex(row);
      if(index<0){addFiles([selected.file],[selected.handle],"queue",{libraryId:row.id,libraryPosition:at,libraryDuration:row.duration||programme.end-programme.start,episodeTitle:row.episodeTitle||"",nativeSrc:selected.src||null});index=existingLibraryIndex(row);}
      if(index<0)throw Error("Could not queue on-demand file");
      const next=state.queue[index];next.libraryResumeOverride=at;
      if(restart)await window.DKLibraryStore.setWatched([row.id],false);
      if(current()!==item||item.playbackEpoch!==epoch)return false;
      await window.DKLibraryStore.setContinueHidden(row.id,false);
      if(current()!==item||item.playbackEpoch!==epoch)return false;
      load(index,!paused);
      const old=state.queue.indexOf(item);if(old>=0&&current()!==item){releaseNetwork(item);state.queue.splice(old,1);if(old<state.current)state.current--;renderQueue();updateButtons();rememberQueueSequence();}
      status(paused?"On demand · paused":"On demand",true);return true;
    }catch(error){if(current()===item)status("Could not switch to on demand: "+String(error?.message||error),false,true);return false;}
    finally{onDemandBusy=false;}
  }
  async function openProgrammeInfo(){
    const item=current();if(!item)return;
    const d=document.createElement("dialog");d.className="dk-programme-info";
    const close=document.createElement("button");close.type="button";close.textContent="Close";close.onclick=()=>d.close();
    const title=document.createElement("h2");title.textContent=item.programme?.title||byId("nowTitle")?.textContent||item.name;
    const facts=document.createElement("p"),description=document.createElement("p"),actions=document.createElement("div");description.textContent="Loading programme information…";
    d.append(title,facts,description,actions,close);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();
    const button=(label,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;actions.append(b);};
    if(canOnDemand(item)){button("Watch on demand",()=>{d.close();void switchOnDemand(false);});button("Start from beginning",()=>{d.close();void switchOnDemand(false,true);});}
    try{
      const p=item.programme,row=await window.DKLibraryStore?.item(p?.id||item.libraryId||item.file?.nativeId||"");
      let detail=row?.kind==="tv"?row.episodeDetails:row?.movieDetails,year=row?.year||p?.year,name=row?.kind==="tv"?row.episodeTitle||p?.title:row?.title||p?.title;
      if(!detail?.description&&window.DKMediaMetadata&&window.DKLibraryBridge?.metadataRequest){
        const filename=row?.kind==="tv"&&row.series?row.series+".S"+String(row.season).padStart(2,"0")+"E"+String(row.episode).padStart(2,"0")+".mkv":row?.kind==="movie"&&row.title?row.title+(row.year?" ("+row.year+")":"")+".mkv":item.metadataFilename||item.name;
        const finder=window.DKMediaMetadata.create({enabled:()=>true,token:()=>"",appleSearch:null,fetchJSON:async url=>{const result=await window.DKLibraryBridge.metadataRequest(String(url),"json");return {ok:result?.ok===true,status:result?.status||0,text:async()=>result?.text||"",json:async()=>JSON.parse(result?.text||"null")};}});
        const result=await finder.find(filename,{details:true});
        if(result?.details){detail={...detail,...result.details};name=result.title||name;year=result.year||year;if(row?.id)await window.DKLibraryStore.updateMetadata(row.id,row.kind==="movie"?{movieTitle:result.title,movieYear:result.year,movieDetails:detail,movieProvider:result.provider}:{episodeDetails:detail});}
      }
      if(!d.open)return;title.textContent=name||title.textContent;
      facts.textContent=[year,Array.isArray(detail?.genres)?detail.genres.join(" · "):"",detail?.runtime?detail.runtime+" min":"",detail?.rating?"Rating "+detail.rating:""].filter(Boolean).join(" · ");
      description.textContent=detail?.description||p?.description||"No synopsis has been found for this title.";
      if(Array.isArray(detail?.cast)&&detail.cast.length){const cast=document.createElement("p");cast.textContent="Cast: "+detail.cast.slice(0,8).join(", ");description.after(cast);}
    }catch(_){if(d.open)description.textContent="Programme information unavailable. Refresh its metadata from the Library.";}
  }
  if(window.DKLibraryBridge?.internalPages)window.DKMetroOnDemand=()=>switchOnDemand(false);
  const openMediaInfo = () => {
    const item = current();
    if (!item) return;
    const info = byId("mediaInfoDetails");
    info.replaceChildren();
    const addDetail = (label, value) => {
      const key = document.createElement("dt");
      key.textContent = label;
      const data = document.createElement("dd");
      data.textContent = String(value);
      info.append(key, data);
    };
    addDetail("Title", item.name);
    if (item.kind !== "file") addDetail("Source", "Direct stream URL");
    addDetail("Requested playback format",item.requestedFormat || "auto");
    addDetail("Actual playback method",item.playbackMethod || "Original source");
    if(item.kind==="file"&&!item.audio&&!item.file?.dvdToken){
      const requested=item.smoothingMode||"off";
      addDetail("Requested output frame rate",requested==="off"?"Off":requested==="auto"?"Automatic":requested+" FPS");
      const method=item.activeFrameRateProcessing||"off";
      addDetail("Actual frame-rate processing",
        method==="interpolation"?"Motion interpolation":method==="cadence"?"Frame reduction":"None (original rate or no conversion)");
      if(item.activeFrameRateTarget>0)
        addDetail("Native output frame-rate target",Number(item.activeFrameRateTarget).toFixed(3)+" FPS");
    }
    addDetail("Hardware acceleration preference",playbackSettings.hardware
      ? "Enabled (GPU availability depends on the playback engine)" : "Disabled (GPU availability depends on the playback engine)");
    if (item.size !== undefined) addDetail("Size", (item.size / 1048576).toFixed(1) + " MiB");
    if (item.mime) addDetail("Format", item.mime);
    if (media.videoWidth && media.videoHeight)
      addDetail("Resolution", media.videoWidth + " × " + media.videoHeight);
    addDetail("Duration", Number.isFinite(playbackDuration()) ?
      time(playbackDuration()) : "Live / unknown");
    addDetail("Speed", media.playbackRate + "×");
    if (item.embeddedVideo && item.embeddedVideo.length)
      addDetail("Detected MKV video codec",item.embeddedVideo.map(t =>
        t.codec+(t.width&&t.height?" · "+t.width+" × "+t.height:"")).join("; "));
    if(item.playbackMethod==="MP4 lossless remux"&&item.remuxTrackSummary){
      addDetail("MP4 included audio track",item.remuxTrackSummary.copiedAudioTrack
        ? "Original MKV track "+item.remuxTrackSummary.copiedAudioTrack : "No soundtrack");
      addDetail("Original-only MKV tracks",item.remuxTrackSummary.skippedTracks);
      addDetail("Embedded MKV subtitles","Available from original file, not copied into MP4");
    }
    addDetail("Player subtitle tracks", subtitleTracks().length);
    addDetail("Player audio tracks", audioTracks().length);
    if (item.embeddedAudio && item.embeddedAudio.length)
      addDetail("Detected MKV audio tracks",item.embeddedAudio.map(
        t => audioApi ? audioApi.labelEmbedded(t) :
          (t.name || t.language || t.codec)).join("; "));
    if (state.activePgsTrack)
      addDetail("PGS bitmap subtitle track",state.activePgsTrack.label);
    if (item.mkvInspection && item.mkvInspection !== "not-mkv")
      addDetail("Detected MKV subtitle tracks", item.embeddedSubtitles.length ?
        item.embeddedSubtitles.map(t => (t.name || t.language || "Subtitle") + " (" + t.codec + ")").join(", ") :
        item.mkvInspection === "pending" ? "Scanning…" : "None in inspected header");
    infoPanel.hidden = false;
    startMediaStats();
    keepControlsVisible();
    byId("closeMediaInfo").focus();
  };
  byId("closeMediaInfo").addEventListener("click", () => {
    infoPanel.hidden = true;
    stopMediaStats();
    revealControls();
  });
  screen.addEventListener("contextmenu", event => {
    if (!current() || (event.target.closest && event.target.closest(".player-context-menu,.media-info"))) return;
    event.preventDefault();
    cancelVideoClick();
    buildContextMenu();
    // Translate before measuring the menu so longer Russian labels fit.
    if (window.DKLocale) window.DKLocale.apply();
    contextMenu.hidden = false;
    menuOpen = true;
    keepControlsVisible();
    const bounds = screen.getBoundingClientRect();
    contextAnchor = {x:event.clientX - bounds.left, y:event.clientY - bounds.top};
    fitContextMenu();
    const first = contextMenu.querySelector("button:not(:disabled)");
    if (first) first.focus();
  });
  document.addEventListener("pointerdown", event => {
    if (menuOpen && !contextMenu.contains(event.target)) closeContextMenu();
  });
  contextMenu.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); closeContextMenu(); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const options = Array.from(contextMenu.querySelectorAll("button:not(:disabled)")).filter(button => !button.closest("[hidden]"));
    const index = options.indexOf(document.activeElement);
    const next = (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
    if (options[next]) { event.preventDefault(); options[next].focus(); }
  });
  let browserWasFullscreen=Boolean(document.fullscreenElement);
  document.addEventListener("fullscreenchange",()=>{
    const fullscreen=Boolean(document.fullscreenElement);
    if(browserWasFullscreen&&!fullscreen&&window.DKLibraryBridge?.internalPages)playerWindow?.reset();
    browserWasFullscreen=fullscreen;
    updateFullscreenButton();
  });
  document.addEventListener("fullscreenchange", () => requestAnimationFrame(syncPgsOverlay));
  updateFullscreenButton();
  // Subtitle tracks and delay live in the gear menu. An external SRT/VTT
  // is a direct file picker, without opening a second nested settings menu.
  byId("dkAdjacentSubtitles")?.addEventListener("change",async event=>{const item=current(),value=event.target.value;event.target.value="";if(value===""||!item||state.stopped||item.sidecarEpoch!==item.playbackEpoch)return;const choice=item.adjacentChoices?.[Number(value)];if(!choice)return;try{if(dvdSubOn(item)){await changeDVDSubtitle(item,-1);if(current()!==item||dvdSubOn(item))return;}installAdjacentChoice(choice,true);}catch(_){status("Could not load the selected local subtitle.");}});
  byId("dkRefreshAdjacentSubtitles")?.addEventListener("click",()=>{const item=current();if(item&&!state.stopped){item.sidecarEpoch=null;void loadAdjacentSubtitle(item);}});
  byId("addSubtitles").addEventListener("click", () => {
    if (!current()) return;
    byId("subtitlePicker").click();
  });
  // Shift playback subtitle timing without changing video/audio or media files.
  const setSubtitleDelay = seconds => {
    const item = current();
    if (!item || !sync) return;
    const next = sync.clampDelay(seconds);
    if (next) subtitleDelays[item.key] = next;
    else delete subtitleDelays[item.key];
    const keys = Object.keys(subtitleDelays);
    if (keys.length > 160) keys.slice(0, keys.length - 160)
      .forEach(key => delete subtitleDelays[key]);
    write(store.subtitleDelays, subtitleDelays);
    applySubtitleDelayToText();
    state.pgsLastFrame = null;
    syncPgsOverlay();
    updateSubtitleDelayControls();
    if(authoredOn(item))void changeDVDSubtitle(item,item.dvdSubtitleIndex);
  };
  const rateControl=byId("dkSubtitleRate");if(rateControl)rateControl.addEventListener("change",()=>{const item=current();if(!item||!sync)return;const n=sync.clampRate(rateControl.value);if(n===1)delete subtitleRates[item.key];else subtitleRates[item.key]=n;const keys=Object.keys(subtitleRates);for(const key of keys.slice(0,Math.max(0,keys.length-160)))delete subtitleRates[key];write(subtitleRateKey,subtitleRates);applySubtitleDelayToText();state.pgsLastFrame=null;syncPgsOverlay();updateSubtitleDelayControls();if(authoredOn(item))void changeDVDSubtitle(item,item.dvdSubtitleIndex);});
  const subtitleStep=()=>{const n=Number(byId("subtitleDelayStep")?.value);return [.05,.25,1].includes(n)?n:.25;};
  const delayStep=byId("subtitleDelayStep");if(delayStep){const saved=read("dk-kinehall.subtitle-step.v1","0.25");if(["0.05","0.25","1"].includes(saved))delayStep.value=saved;delayStep.addEventListener("change",()=>{write("dk-kinehall.subtitle-step.v1",String(subtitleStep()));updateSubtitleDelayControls();});}
  byId("subtitleDelayEarlier").addEventListener("click",
    () => setSubtitleDelay(subtitleDelayForCurrent() - subtitleStep()));
  byId("subtitleDelayLater").addEventListener("click",
    () => setSubtitleDelay(subtitleDelayForCurrent() + subtitleStep()));
  byId("subtitleDelayReset").addEventListener("click",
    () => setSubtitleDelay(0));

  // One-click embedded subtitles. Never invokes the external SRT picker.
  byId("subtitleToggle").addEventListener("click", () => {
    const item = current();
    if (!item) return;
    if (subtitleIsOn()) {
      switchSubtitles(-1);
      status("Subtitles turned off.",true);
      return;
    }
    // The quick CC button restores the last explicitly chosen track
    // (including native, MKV and external captions) when still available.
    const previous=item.lastSubtitleChoice;
    const selector=byId("subtitleTrackSelect");
    if(previous&&previous!=="off"&&
       Array.from(selector.options).some(o=>o.value===previous&&!o.disabled)){
      selector.value=previous;
      selector.dispatchEvent(new Event("change",{bubbles:true}));
      return;
    }
    const available = usableEmbeddedSubtitles(item);
    const selected = available.find(track => track.default || track.flagDefault) ||
      available.find(track => /^(en|eng)$/i.test(String(track.language || ""))) ||
      available[0];
    if (selected) {
      if (window.DKPGS?.canRender(selected.codec)) void loadPgsTrack(selected);
      else if (window.DKVobSub?.canRender(selected.codec)) void loadVobSubTrack(selected);
      else void loadEmbeddedTrack(selected);
    } else {
      const nativeTrack=nativeSubtitleAvailable(item)?
        (item.nativeSubtitleTracks||[]).findIndex(track=>isDVDSubtitle(item,track)||isTextNativeSubtitle(track)&&broadcastTextAllowed(item,track)&&!!item.file&&!item.file.dvdToken):-1;
      if(nativeTrack>=0) {
        const track=item.nativeSubtitleTracks[nativeTrack];
        if(isDVDSubtitle(item,track))void changeDVDSubtitle(item,nativeTrack);else void loadNativeSubtitle(item,track,nativeTrack);
      }else {
        const native=subtitleTracks()[0];
        if(native)chooseSubtitleTrack(native);
        else status("No supported embedded subtitles were detected.");
      }
    }
  });
  // Shared text subtitle appearance. Bitmap and burned-in captions retain
  // the source artwork and are intentionally not recolored.
  const subtitleStyleKey="dk-kinehall.subtitle-style.v1";
  const subtitleStyleDefaults={size:"default",font:"default",foreground:"default",background:"default",edge:"default",position:"default",horizontal:"default",weight:"default",slant:"default",decoration:"default",encoding:"auto",sourceFps:"25"};
  const subtitleStyleOptions={
    size:{default:"Automatic",small:"Small",medium:"Medium",large:"Large",huge:"Extra large"},
    font:{default:"Source / system",sans:"Sans-serif",serif:"Serif",mono:"Monospace"},
    foreground:{default:"Source / system",white:"White",yellow:"Yellow",cyan:"Cyan",green:"Green",red:"Red",blue:"Blue",black:"Black"},
    background:{default:"Source / system",transparent:"Transparent",light:"30% black",dark:"60% black",opaque:"85% black",black:"Solid black",white:"Solid white"},
    edge:{default:"Source / system",outline:"Outline",thick:"Thick outline",shadow:"Shadow",none:"None"},
    weight:{default:"Original weight",normal:"Normal",bold:"Bold"},
    slant:{default:"Original style",normal:"Upright",italic:"Italic"},
    decoration:{default:"Original decoration",none:"None",underline:"Underline"},
    horizontal:{default:"Original alignment",left:"Left",center:"Centre",right:"Right"},
    position:{default:"Original placement",bottom:"Bottom",middle:"Middle",top:"Top"},
    sourceFps:{"23.976":"23.976 fps","24":"24 fps","25":"25 fps","29.97":"29.97 fps","30":"30 fps","50":"50 fps","59.94":"59.94 fps","60":"60 fps"},
    encoding:{auto:"Automatic (Unicode)", "utf-8":"UTF-8","windows-1252":"Western European","windows-1251":"Cyrillic","iso-8859-6":"Arabic","windows-1256":"Arabic (Windows)","shift_jis":"Japanese","gb18030":"Chinese","euc-kr":"Korean","utf-16le":"UTF-16 LE","utf-16be":"UTF-16 BE","utf-32le":"UTF-32 LE","utf-32be":"UTF-32 BE","windows-1250":"Central European","windows-1253":"Greek","windows-1254":"Turkish","windows-1255":"Hebrew","windows-1257":"Baltic","windows-1258":"Vietnamese","windows-874":"Thai","koi8-r":"Russian (KOI8-R)","koi8-u":"Ukrainian (KOI8-U)","big5":"Traditional Chinese","euc-jp":"Japanese (EUC-JP)","ibm866":"DOS Cyrillic"}
  };
  const savedSubtitleStyle=read(subtitleStyleKey,{})||{};
  const subtitleStyle={...subtitleStyleDefaults};
  for(const [key,options] of Object.entries(subtitleStyleOptions))if(Object.hasOwn(options,savedSubtitleStyle[key]))subtitleStyle[key]=savedSubtitleStyle[key];
  const cueStyle=document.createElement("style");document.head.append(cueStyle);
  const applyCueAppearance=window.DKSubtitleText?.cueAppearance(),observedSubtitleTracks=new WeakSet();
  refreshSubtitlePosition=()=>{
    for(const track of subtitleTracks()){
      if(!observedSubtitleTracks.has(track)){observedSubtitleTracks.add(track);track.addEventListener?.("cuechange",refreshSubtitlePosition);}
      if(track.mode==="disabled")continue;
      for(const cue of Array.from(track.cues||[]))try{applyCueAppearance?.(cue,subtitleStyle);}catch(_){}
    }
  };
  media.textTracks?.addEventListener?.("addtrack",refreshSubtitlePosition);
  media.addEventListener("loadedmetadata",refreshSubtitlePosition);
  const applySubtitleStyle=()=>{
    cueStyle.textContent=window.DKSubtitleText?.appearanceCSS(subtitleStyle)||"";
    refreshSubtitlePosition();
  };
  const subtitleSection=byId("subtitleTrackSelect").closest(".player-settings-section");
  const subtitleStyleBox=document.createElement("div");subtitleStyleBox.className="player-settings-section dk-subtitle-appearance";
  const styleTitle=document.createElement("strong");styleTitle.textContent="Subtitle appearance and encoding";subtitleStyleBox.append(styleTitle);
  const styleLabels={size:"Text size",font:"Font",foreground:"Text colour",background:"Background",edge:"Text edge",position:"Vertical position",horizontal:"Horizontal alignment",weight:"Text weight",slant:"Text style",decoration:"Text decoration",encoding:"External file encoding",sourceFps:"Frame-based subtitle FPS"};
  const styleInputs={};
  for(const [key,options] of Object.entries(subtitleStyleOptions)){
    const label=document.createElement("label"),input=document.createElement("select");input.id="dkSubtitleStyle-"+key;label.htmlFor=input.id;label.textContent=styleLabels[key];
    for(const [value,name] of Object.entries(options)){const o=document.createElement("option");o.value=value;o.textContent=name;input.append(o);}
    input.value=subtitleStyle[key];styleInputs[key]=input;
    input.addEventListener("change",()=>{subtitleStyle[key]=input.value;write(subtitleStyleKey,subtitleStyle);applySubtitleStyle();});
    subtitleStyleBox.append(label,input);
  }
  const styleReset=document.createElement("button");styleReset.type="button";styleReset.className="btn small";styleReset.textContent="Reset subtitle appearance";styleReset.onclick=()=>{Object.assign(subtitleStyle,subtitleStyleDefaults);for(const [key,input] of Object.entries(styleInputs))input.value=subtitleStyle[key];write(subtitleStyleKey,subtitleStyle);applySubtitleStyle();};
  const styleHelp=document.createElement("p");styleHelp.className="helper";styleHelp.textContent="Text appearance overrides apply to ordinary text cues. Original ASS/SSA styling uses the included libass filter when available, with plain dialogue as fallback. Reopen an external file after changing its encoding.";
  subtitleStyleBox.append(styleReset,styleHelp);subtitleSection.append(subtitleStyleBox);applySubtitleStyle();
  if(window.DKSubtitleText?.externalExtensions)byId("subtitlePicker").accept=window.DKSubtitleText.externalExtensions.map(ext=>"."+ext).concat(["text/vtt","application/x-subrip"]).join(",");
  byId("subtitlePicker").addEventListener("change", async event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    const selectedItem = current();
    if (!file || !selectedItem) return;
    if (!window.DKSubtitleText?.supportsFilename(file.name)) { status("Choose a supported text subtitle file."); return; }
    if(file.size>8*1024*1024){status("Subtitle file exceeds 8 MiB.");return;}
    try {
      if(/\.(ass|ssa)$/i.test(file.name)&&codecPlayback&&selectedItem.kind==="file"&&!selectedItem.file?.dvdToken&&selectedItem.requestedFormat!=="original"){
        selectedItem.externalStyledFile=file;
        const ok=await changeDVDSubtitle(selectedItem,-2);
        if(current()!==selectedItem)return;
        if(ok){status("Original ASS/SSA subtitle styling enabled.",true);return;}
      }else if(dvdSubOn(selectedItem)){await changeDVDSubtitle(selectedItem,-1);if(current()!==selectedItem||dvdSubOn(selectedItem))return;}
      if (!window.DKSubtitleText) throw new Error("Subtitle conversion unavailable");
      const body = window.DKSubtitleText.toWebVTT(window.DKSubtitleText.decodeBytes(await file.arrayBuffer(),subtitleStyle.encoding), file.name,{fps:Number(subtitleStyle.sourceFps)});
      if (current() !== selectedItem) return; // Media changed while reading.
      installSubtitleVTT(body, file.name, "und");
      status("Subtitle track loaded.", true);
    } catch (err) { status("Couldn't read that subtitle file: "+String(err?.message||"Unsupported format")); }
  });
  // Player-only keyboard preferences. Keep the original handler as the
  // default behavior, replacing only bindings explicitly edited by the owner.
  const hotkeyDefaults=Object.freeze({play:"Space",playAlternate:"K",mute:"M",back:"ArrowLeft",forward:"ArrowRight",volumeUp:"ArrowUp",volumeDown:"ArrowDown",fullscreen:"F",theater:"T",snapshot:"Shift+S",jump:"Ctrl+T",frameBack:"Shift+ArrowLeft",frameForward:"Shift+ArrowRight",stop:"",previous:"",next:"",subtitles:"",pip:"",repeat:"",shuffle:"",subtitleEarlier:"",subtitleLater:"",subtitleReset:"",audioEarlier:"",audioLater:"",audioReset:"",loopA:"",loopB:"",loopClear:"",speedUp:"",speedDown:"",speedReset:"",jumpShortBack:"",jumpShortForward:"",jumpMediumBack:"",jumpMediumForward:"",jumpLongBack:"",jumpLongForward:"",favourite:"",tvGuide:""});
  const hotkeyKey=window.DKProfile?.key("dk-kinehall.hotkeys.player.v1")||"dk-kinehall.hotkeys.player.v1";
  const allowedHotkey=value=>typeof value==="string"&&(value===""||/^(?:(?:Ctrl\+Shift|Ctrl|Shift)\+)?(?:[A-Z0-9]|Space|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|F[2-9]|F10|F12)$/.test(value)&&!["Ctrl+A","Ctrl+C","Ctrl+V","Ctrl+X","Ctrl+Z","Ctrl+Y","Ctrl+R","Ctrl+W","Ctrl+Q","Ctrl+N","Ctrl+P","Ctrl+F","Ctrl+L","Ctrl+S","Ctrl+O","Ctrl+Shift+I","Ctrl+Shift+J","Ctrl+Shift+R"].includes(value));
  function keyCombination(event){
    if(event.altKey||event.metaKey||event.isComposing)return null;
    let key=event.key===" "?"Space":event.key;
    if(/^[a-z]$/i.test(key))key=key.toUpperCase();
    else if(/^[а-яё]$/i.test(key)&&/^Key[A-Z]$/.test(event.code||""))key=event.code.slice(3);
    if(event.ctrlKey)key=(event.shiftKey?"Ctrl+Shift+":"Ctrl+")+key;
    else if(event.shiftKey)key="Shift+"+key;
    return allowedHotkey(key)&&key?key:null;
  }
  function validatedHotkeys(value){
    if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid shortcut profile");
    const next={...hotkeyDefaults},used=new Set();
    for(const [id,key] of Object.entries(value)){
      if(!Object.hasOwn(hotkeyDefaults,id)||!allowedHotkey(key))throw Error("Invalid shortcut");
      next[id]=key;
    }
    for(const key of Object.values(next)){if(key&&used.has(key))throw Error("Duplicate shortcut");if(key)used.add(key);}
    return next;
  }
  let hotkeyBindings=(()=>{try{return validatedHotkeys(read(hotkeyKey,{}));}catch(_){return {...hotkeyDefaults};}})();
  const hotkeyNames={
    play:["Play / pause","Воспроизведение / пауза"],playAlternate:["Play / pause (alternate)","Воспроизведение / пауза (доп.)"],
    mute:["Mute","Без звука"],back:["Back 10 seconds","Назад на 10 секунд"],forward:["Forward 10 seconds","Вперёд на 10 секунд"],
    volumeUp:["Increase volume","Увеличить громкость"],volumeDown:["Decrease volume","Уменьшить громкость"],fullscreen:["Fullscreen","Полноэкранный режим"],
    theater:["Theatre Mode","Режим кинотеатра"],snapshot:["Take video snapshot","Снимок видео"],jump:["Jump to Time","Переход ко времени"],
    frameBack:["Previous frame","Предыдущий кадр"],frameForward:["Next frame","Следующий кадр"],stop:["Stop","Остановить"],previous:["Previous","Предыдущий"],next:["Next","Следующий"],
    subtitles:["Toggle subtitles","Переключить субтитры"],pip:["Picture in picture","Картинка в картинке"],repeat:["Repeat","Повтор"],shuffle:["Shuffle","Случайный порядок"],subtitleEarlier:["Subtitles earlier"],subtitleLater:["Subtitles later"],subtitleReset:["Reset subtitle delay"],audioEarlier:["Audio earlier"],audioLater:["Audio later"],audioReset:["Reset audio delay"],loopA:["Set loop start (A)"],loopB:["Set loop end (B)"],loopClear:["Clear A–B loop"],speedUp:["Increase playback speed"],speedDown:["Decrease playback speed"],speedReset:["Reset playback speed"],jumpShortBack:["Short jump backward"],jumpShortForward:["Short jump forward"],jumpMediumBack:["Medium jump backward"],jumpMediumForward:["Medium jump forward"],jumpLongBack:["Long jump backward"],jumpLongForward:["Long jump forward"],favourite:["Toggle current favourite"],tvGuide:["Find tuned TV channel in Guide"]
  };
  const shortcutLabel=(en,ru)=>document.documentElement.lang==="ru"?ru:en;
  function applyHotkey(event){
    if(!window.DKLibraryBridge?.internalPages||event.defaultPrevented||event.isComposing||event.key==="Escape")return false;
    const target=event.target;
    if(["INPUT","TEXTAREA","SELECT"].includes(target?.tagName)||target?.isContentEditable||target?.closest?.("dialog,[role=dialog],[role=menu],#dkApplicationMenu,.playback-settings-panel")||document.querySelector("dialog[open]")||menuOpen||settingsDetails?.open||!infoPanel.hidden)return false;
    const combo=keyCombination(event);if(!combo)return false;
    const id=Object.keys(hotkeyBindings).find(id=>hotkeyBindings[id]===combo);
    const original=Object.keys(hotkeyDefaults).find(id=>hotkeyDefaults[id]===combo);
    // Unmodified existing bindings go through the original keyboard handler.
    if(id&&id===original&&event.key!=="Space"&&!/^[а-яё]$/i.test(event.key))return false;
    if(!id&&!original)return false;
    if(target?.tagName==="BUTTON"&&combo==="Space")return false;
    event.preventDefault();event.stopImmediatePropagation();
    if(!id||event.repeat&&!["back","forward","volumeUp","volumeDown","frameBack","frameForward","jumpShortBack","jumpShortForward","jumpMediumBack","jumpMediumForward","jumpLongBack","jumpLongForward"].includes(id))return true;
    const click=key=>{const b=byId(key);if(b&&!b.disabled&&!b.hidden)b.click();};
    switch(id){
      case "fullscreen":void toggleFullscreen();break;
      case "theater":playerWindow?.toggleTheater();break;
      case "volumeUp":setVolume(volumePercent+5);break;
      case "volumeDown":setVolume(volumePercent-5);break;
      case "repeat":click("dkRepeatToggle");break;
      case "shuffle":click("dkShuffleToggle");break;
      default:
        if(!current()||state.stopped&&id!=="play"&&id!=="playAlternate")break;
        switch(id){
          case "play":case "playAlternate":click("playPause");break;
          case "mute":click("mute");break;
          case "back":case "forward":if(Number.isFinite(playbackDuration())&&playbackDuration()>0)skipTen(id==="back"?-10:10);break;
          case "jumpShortBack":case "jumpShortForward":seekTier("short",id.endsWith("Back")?-1:1);break;
          case "jumpMediumBack":case "jumpMediumForward":seekTier("medium",id.endsWith("Back")?-1:1);break;
          case "jumpLongBack":case "jumpLongForward":seekTier("long",id.endsWith("Back")?-1:1);break;
          case "snapshot":if(canTakeSnapshot())void takeVideoSnapshot();break;
          case "jump":if(canJumpToTime())openJumpToTime();break;
          case "frameBack":case "frameForward":void stepFrame?.(id==="frameBack"?-1:1);break;
          case "stop":click("stop");break;
          case "previous":click("previous");break;
          case "next":click("next");break;
          case "subtitles":click("subtitleToggle");break;
          case "favourite":click("dkNowFavourite");break;
          case "tvGuide":if(current()?.liveChannel&&!isLiveRadio(current()))void openTunedGuide();break;
          case "pip":click("pip");break;
          case "subtitleEarlier":click("subtitleDelayEarlier");break;
          case "subtitleLater":click("subtitleDelayLater");break;
          case "subtitleReset":click("subtitleDelayReset");break;
          case "audioEarlier":click("dkAudioSyncEarlier");break;
          case "audioLater":click("dkAudioSyncLater");break;
          case "audioReset":click("dkAudioSyncReset");break;
          case "loopA":if(canSetAB())setABStart();break;
          case "loopB":if(canSetAB())setABEnd();break;
          case "loopClear":clearAB(true);break;
          case "speedUp":case "speedDown":case "speedReset":{
            const select=byId("rate"),opts=Array.from(select.options),index=opts.findIndex(o=>o.value===select.value);
            const target=id==="speedReset"?opts.findIndex(o=>Number(o.value)===1):Math.max(0,Math.min(opts.length-1,index+(id==="speedUp"?1:-1)));
            if(target>=0){select.value=opts[target].value;select.dispatchEvent(new Event("change",{bubbles:true}));}
            break;
          }
        }
    }
    revealControls();return true;
  }
  window.addEventListener("storage",event=>{if(event.key===hotkeyKey){try{hotkeyBindings=validatedHotkeys(read(hotkeyKey,{}));}catch(_){}}});
  function createHotkeySettings(){
    const section=document.createElement("section");section.id="dkHotkeySettings";section.className="player-settings-section dk-hotkey-settings";
    const heading=document.createElement("strong");heading.textContent=shortcutLabel("Player hotkeys","Горячие клавиши проигрывателя");
    const help=document.createElement("p");help.className="helper";help.textContent=shortcutLabel("Choose Assign, then press a key combination. Escape cancels assignment and remains the window reset key. Existing shortcuts stay unchanged until edited.","Выберите «Назначить» и нажмите сочетание клавиш. Escape отменяет назначение и остаётся клавишей сброса окна. Существующие сочетания не меняются до редактирования.");
    const search=document.createElement("input");search.type="search";search.placeholder=shortcutLabel("Search actions","Поиск действий");search.setAttribute("aria-label",search.placeholder);
    const message=document.createElement("p");message.className="helper";message.setAttribute("role","status");
    const list=document.createElement("div"),buttons=document.createElement("div");buttons.className="inline-buttons";
    const btn=(en,ru)=>{const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=shortcutLabel(en,ru);return b;};
    let capture=null;
    const globalMediaRow=document.createElement("label");globalMediaRow.className="dk-hotkey-global";
    const globalMediaToggle=document.createElement("input");globalMediaToggle.type="checkbox";
    const globalMediaTitle=document.createElement("span");globalMediaTitle.textContent="Global media keys (Play/Pause, Stop, Previous, Next)";
    const globalMediaState=document.createElement("p");globalMediaState.className="helper";globalMediaState.setAttribute("role","status");
    globalMediaRow.append(globalMediaToggle,globalMediaTitle);
    const showGlobalMediaState=result=>{
      globalMediaToggle.checked=result?.enabled===true;
      const count=Array.isArray(result?.registered)?result.registered.length:0;
      globalMediaState.textContent=!globalMediaToggle.checked?"Global media keys are off.":count===4?"Global media keys are active outside Kinehall.":count?"Global media keys are partly available ("+count+" of 4 registered).":"The desktop did not grant the global media keys.";
    };
    if(typeof window.DKLibraryBridge?.globalMediaKeys!=="function"){
      globalMediaToggle.disabled=true;globalMediaState.textContent="Global media keys are unavailable in this runtime.";
    }else{
      void window.DKLibraryBridge.globalMediaKeys("get").then(showGlobalMediaState).catch(()=>{globalMediaToggle.disabled=true;globalMediaState.textContent="Global media keys are unavailable in this desktop session.";});
      globalMediaToggle.addEventListener("change",async()=>{
        globalMediaToggle.disabled=true;
        try{showGlobalMediaState(await window.DKLibraryBridge.globalMediaKeys("set",globalMediaToggle.checked));}
        catch(_){globalMediaToggle.checked=!globalMediaToggle.checked;globalMediaState.textContent="Could not change global media keys.";}
        globalMediaToggle.disabled=false;
      });
    }
    const rows=new Map();
    const keyLabel=key=>{if(!key)return shortcutLabel("Unassigned","Не назначено");if(document.documentElement.lang!=="ru")return key;return key.replace("Ctrl","Ctrl").replace("Shift","Shift").replace("Space","Пробел").replace("ArrowLeft","←").replace("ArrowRight","→").replace("ArrowUp","↑").replace("ArrowDown","↓");};
    const update=()=>{for(const [id,row] of rows){row.value.textContent=keyLabel(hotkeyBindings[id]);row.assign.textContent=capture===id?shortcutLabel("Press keys…","Нажмите клавиши…"):shortcutLabel("Assign","Назначить");}};
    const storeBindings=next=>{try{const validated=validatedHotkeys(next);localStorage.setItem(hotkeyKey,JSON.stringify(validated));hotkeyBindings=validated;capture=null;update();message.textContent=shortcutLabel("Shortcuts saved.","Сочетания сохранены.");return true;}catch(_){message.textContent=shortcutLabel("Conflicting or unsupported shortcut. No changes saved.","Конфликт или неподдерживаемое сочетание. Изменения не сохранены.");return false;}};
    for(const [id,names] of Object.entries(hotkeyNames)){
      const row=document.createElement("div");row.className="dk-hotkey-row";
      const name=document.createElement("span");name.textContent=shortcutLabel(...names);const value=document.createElement("code");
      const assign=btn("Assign","Назначить"),clear=btn("Clear","Очистить"),reset=btn("Reset","Сбросить");
      rows.set(id,{row,value,assign,name});row.append(name,value,assign,clear,reset);list.append(row);
      assign.onclick=()=>{capture=id;update();assign.focus();};
      assign.addEventListener("keydown",e=>{
        if(capture!==id)return;e.preventDefault();e.stopImmediatePropagation();
        if(e.key==="Escape"){capture=null;update();return;}
        if(["Control","Shift","Alt","Meta"].includes(e.key))return;
        const key=keyCombination(e);
        if(!key){message.textContent=shortcutLabel("That combination is reserved or unsupported.","Это сочетание зарезервировано или не поддерживается.");return;}
        const other=Object.keys(hotkeyBindings).find(k=>k!==id&&hotkeyBindings[k]===key);
        if(other){message.textContent=shortcutLabel("Already assigned to: ","Уже назначено: ")+shortcutLabel(...hotkeyNames[other]);return;}
        storeBindings({...hotkeyBindings,[id]:key});
      });
      assign.addEventListener("blur",()=>{if(capture===id){capture=null;update();}});
      clear.onclick=()=>storeBindings({...hotkeyBindings,[id]:""});
      reset.onclick=()=>storeBindings({...hotkeyBindings,[id]:hotkeyDefaults[id]});
    }
    search.addEventListener("input",()=>{const query=search.value.toLowerCase();for(const row of rows.values())row.row.hidden=!row.name.textContent.toLowerCase().includes(query);});
    const resetAll=btn("Restore defaults","Восстановить значения"),exporter=btn("Export shortcuts","Экспорт сочетаний"),importer=btn("Import shortcuts","Импорт сочетаний"),picker=document.createElement("input");
    picker.type="file";picker.accept=".json";picker.hidden=true;
    resetAll.onclick=()=>storeBindings({...hotkeyDefaults});
    exporter.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({format:"dk-kinehall-player-hotkeys",version:1,bindings:hotkeyBindings},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="DK-Kinehall-hotkeys.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);};
    importer.onclick=()=>{picker.value="";picker.click();};
    picker.addEventListener("change",async()=>{const file=picker.files?.[0];if(!file)return;try{if(file.size>16384)throw Error("Too large");const profile=JSON.parse(await file.text());if(profile.format!=="dk-kinehall-player-hotkeys"||profile.version!==1)throw Error("Version");storeBindings(profile.bindings);}catch(_){message.textContent=shortcutLabel("Invalid shortcut profile.","Недопустимый профиль сочетаний.");}});
    buttons.append(resetAll,exporter,importer,picker);section.append(heading,help,globalMediaRow,globalMediaState,search,message,list,buttons);update();return section;
  }
  document.addEventListener("keydown", event => {
    if(applyHotkey(event))return;
    if(window.DKLibraryBridge?.internalPages&&event.shiftKey&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.repeat&&event.key.toLowerCase()==="s"&&!["INPUT","TEXTAREA","SELECT"].includes(event.target?.tagName)&&!event.target?.isContentEditable&&!document.querySelector("dialog[open]")&&!settingsDetails?.open&&!event.target?.closest?.("#dkApplicationMenu")){
      if(canTakeSnapshot()){event.preventDefault();if(menuOpen)closeContextMenu();void takeVideoSnapshot();}return;
    }
    if(window.DKLibraryBridge?.internalPages&&event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.shiftKey&&event.key.toLowerCase()==="t"&&!["INPUT","TEXTAREA","SELECT"].includes(event.target?.tagName)&&!event.target?.isContentEditable&&!document.querySelector("dialog[open]")){
      if(canJumpToTime()){event.preventDefault();if(menuOpen)closeContextMenu();openJumpToTime();}return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      if(window.DKLibraryBridge?.internalPages){
        // Native modal dialogs retain their own Escape/cancel behavior.
        if(document.querySelector("dialog[open]"))return;
        event.preventDefault();
        if(!standaloneChapters&&!chapterPicker.hidden)chapterPicker.hidden=true;
        if(menuOpen)closeContextMenu();
        if(!infoPanel.hidden)infoPanel.hidden=true;
        if(settingsDetails?.open)settingsDetails.open=false;
        playerWindow?.reset();
        if(desktopFullscreen&&screen.classList.contains("desktop-fullscreen")){
          void desktopFullscreen.setFullscreen(false).then(applyDesktopFullscreen).catch(()=>status("Fullscreen isn't available for this window."));
        }else if(document.fullscreenElement){
          void document.exitFullscreen().catch(()=>{});
        }
        revealControls();
        return;
      }
      if (!standaloneChapters&&!chapterPicker.hidden) { event.preventDefault(); chapterPicker.hidden = true; }
      else if (menuOpen) { event.preventDefault(); closeContextMenu(); }
      else if (!infoPanel.hidden) { infoPanel.hidden = true; revealControls(); }
      else if (settingsDetails?.open) { event.preventDefault(); settingsDetails.open=false; settingsDetails.querySelector("summary")?.focus(); }
      else if (desktopFullscreen && screen.classList.contains("desktop-fullscreen")) {
        event.preventDefault();
        void desktopFullscreen.setFullscreen(false);
      }
      return;
    }
    const tag = event.target && event.target.tagName;
    const key = event.key.toLowerCase();
    const arrowSeek=key==="arrowleft"||key==="arrowright";
    if(stepFrame&&event.shiftKey&&arrowSeek&&!menuOpen&&!settingsDetails?.open&&infoPanel.hidden&&
       !["INPUT","TEXTAREA","SELECT"].includes(tag)&&!event.target?.isContentEditable&&current()){
      event.preventDefault();void stepFrame(key==="arrowleft"?-1:1);return;
    }
    if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)||event.target?.isContentEditable) return;
    if(window.DKLibraryBridge?.internalPages&&key==="t"&&!event.shiftKey&&!event.repeat&&!menuOpen&&!settingsDetails?.open&&infoPanel.hidden&&!document.querySelector("dialog[open]")&&!event.target?.closest?.('[role="menu"],[role="dialog"]')){
      if(playerWindow?.toggleTheater()){event.preventDefault();revealControls();}return;
    }
    // Keep native form/menu navigation intact, but a focused queue or
    // transport button must not swallow the standalone seek shortcut.
    if(tag==="BUTTON"&&!(standaloneChapters&&arrowSeek))return;
    if(standaloneChapters&&arrowSeek){
      if(menuOpen||settingsDetails?.open||!infoPanel.hidden||
         event.target?.closest?.('[role="dialog"],dialog,[role="menu"]'))return;
      if(!current()||state.stopped)return;
      const length=playbackDuration();
      if(!Number.isFinite(length)||length<=0)return;
      event.preventDefault();
      revealControls();
      skipTen(key==="arrowleft"?-10:10);
      return;
    }
    // Fullscreen is a window command, not a media-decoder command: F works
    // even on the welcome screen before the first file is selected.
    if (key === "f") {
      event.preventDefault();
      void toggleFullscreen();
      return;
    }
    if (!current()) return;
    if(["+","-","="].includes(key)&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!isLiveRadio(current())&&!state.stopped&&!menuOpen&&!settingsDetails?.open&&infoPanel.hidden&&!document.querySelector("dialog[open]")&&Number.isFinite(playbackDuration())){
      const control=byId("rate"),rates=Array.from(control.options,o=>Number(o.value)).filter(Number.isFinite).sort((a,b)=>a-b),rate=media.playbackRate;
      const next=key==="="?1:key==="+"?(rates.find(x=>x>rate+.001)??rates.at(-1)):([...rates].reverse().find(x=>x<rate-.001)??rates[0]);
      if(Number.isFinite(next)){event.preventDefault();control.value=String(next);control.dispatchEvent(new Event("change",{bubbles:true}));revealControls();status("Playback speed: "+next+"×");}return;
    }
    if ([" ", "k", "arrowleft", "arrowright", "arrowup", "arrowdown", "m"].includes(key)) event.preventDefault();
    if (key === " " || key === "k") byId("playPause").click();
    if (key === "m") byId("mute").click();
    if (key === "arrowup") setVolume(volumePercent + 5);
    if (key === "arrowdown") setVolume(volumePercent - 5);
    if (key === "arrowleft" && Number.isFinite(playbackDuration()))
      setPlaybackPosition(Math.max(0,playbackSeconds()-5));
    if (key === "arrowright" && Number.isFinite(playbackDuration()))
      setPlaybackPosition(Math.min(playbackDuration(),playbackSeconds()+5));
  });
  window.addEventListener("pagehide", () => {
    cancelNextCountdown();resetVoiceover();
    cancelVideoClick();
    if (mkvAudio) mkvAudio.stop();
    clearTimeout(hideControlsTimer);
    clearTimeout(cursorIdleTimer);
    clearTimeout(cinemaMenuTimer);
    rememberPosition();
    if(codecPlayback)void codecPlayback.stop();
    clearSubtitles();
    state.queue.forEach(item => { releaseArtwork(item); releaseNetwork(item); releaseCompatible(item); if (item.kind === "file") URL.revokeObjectURL(item.src); });
  });
  idle();
  // Library selections launch in this original player window, not a new
  // playback implementation. Their durable ID resolves to the user's own
  // permissioned file, while the database stores no duplicated movie bytes.
  let externalChain=Promise.resolve();
  const acceptExternal=()=>{
    if(!window.DKLibraryBridge?.externalSelection)return Promise.resolve(false);
    externalChain=externalChain.catch(()=>{}).then(async()=>{
      const rows=await window.DKLibraryBridge.externalSelection();
      const selected=[];
      for(const {row,opened} of rows||[]){
        try{selected.push(window.DKNativeFile.create(row,opened,window.DKLibraryBridge));}
        catch(_){}
      }
      // One Open action lets the existing queue policy start only if idle.
      // Remaining files join Up Next without disturbing the current movie.
      if(selected.length){
        addFiles([selected[0].file],[],"open",{nativeSrc:selected[0].src});
        for(const item of selected.slice(1))
          addFiles([item.file],[],"queue",{nativeSrc:item.src});
      }
      return selected.length>0;
    }).catch(()=>{status("Cannot open the selected local video.");return false;});
    return externalChain;
  };
  window.DKLibraryBridge?.onExternalReady?.(()=>{deferStartup=false;void acceptExternal();});
  // Match durable identity first. A file opened by the OS can already have
  // a native file ID/path even if the library ID was not set at that time.
  function existingLibraryIndex(row){
    const matches=state.queue.map((item,index)=>({item,index})).filter(({item})=>
      item.kind==="file"&&(!item.file?.nativePath||item.file.nativePath===row.nativePath)&&(item.libraryId===row.id||item.file?.nativeId===row.id||
        (row.nativePath&&item.file?.nativePath===row.nativePath)));
    if(matches.length){
      return matches.find(entry=>entry.index===state.current)?.index??matches[0].index;
    }
    // Only reuse an unambiguous manually opened file with no known
    // conflicting library identity or native path.
    const key="file:"+row.filename+":"+row.size+":"+row.modified;
    const candidates=state.queue.map((item,index)=>({item,index})).filter(({item})=>
      item.kind==="file"&&item.key===key&&!item.libraryId&&!item.file?.nativeId&&!item.file?.nativePath);
    return candidates.length===1?candidates[0].index:-1;
  }
  function libraryResumePosition(row,legacy){
  if(row.completed)return 0;
  const position=Number(row.position);
  if(Number.isFinite(position)&&position>0)return position;
  if(row.watchResetAt||Number.isFinite(row.watchedSeconds)&&row.watchedSeconds>0)return 0;
  return Number.isFinite(legacy)&&legacy>0?legacy:0;
}
  const legacyLibraryResume=row=>{
    const values=read(store.resume,{});
    const prefix="file:"+row.filename+":"+row.size+":";
    const matches=Object.entries(values).filter(([key,value])=>key.startsWith(prefix)&&
      Math.abs(Number(key.slice(prefix.length))-Number(row.modified))<=1&&Number.isFinite(Number(value))&&Number(value)>0);
    return matches.length===1?Number(matches[0][1]):0;
  };
  const openFromLibrary = async (selectionId=null,queueOnly=false) => {
    const params=new URLSearchParams(window.location.search);
    const external=params.get("externalItem");
    if(!selectionId&&external&&window.DKLibraryBridge?.externalSelection){
      await acceptExternal();return true;
    }
    const id=selectionId||params.get("libraryItem");
    if(!id)return false;
    if(!window.DKLibraryStore){
      if(queueOnly)throw Error("Local library unavailable");
      status("The local library is unavailable.");return true;
    }
    try{
      const active=current();
      if(!queueOnly&&(active?.libraryId===id||active?.file?.nativeId===id)){
        if(!state.stopped)rememberPosition();
        await active.historyWrites?.catch(()=>{});
      }
      const row=await window.DKLibraryStore.item(id);
      if(!row||row.resetArchived||row.scopeExcluded)throw new Error("The library item was not found");
      if(row.source==="native"&&window.DKLibraryBridge?.playbackAvailability&&!await window.DKLibraryBridge.playbackAvailability(row.id,row.nativePath)){
        await window.DKLibraryStore.setUnavailable(row.id,true);if(queueOnly)throw Error("File unavailable");status(window.DKLocale?.pair("File moved or unavailable. Return to Library and choose Locate File.","Файл перемещён или недоступен. Вернитесь в медиатеку и найдите файл.")||"File moved or unavailable. Return to Library and choose Locate File.");return true;
      }
      const savedPosition=libraryResumePosition(row,legacyLibraryResume(row));
      const metadataFilename=row.kind==="tv"&&
        window.DKMediaMetadata?.parseFilename(row.filename)?.type!=="episode"?
        row.series+".S"+String(row.season).padStart(2,"0")+
          "E"+String(row.episode).padStart(2,"0")+
          row.filename.slice(row.filename.lastIndexOf(".")):
        row.filename;
      if(window.DKLibraryBridge?.internalPages){
        const index=existingLibraryIndex(row);
        if(index>=0){
          if(queueOnly)return {state:"already"};
          const item=state.queue[index];
          item.libraryId=id;
          item.historyDuration=Math.max(item.historyDuration||0,Number(row.duration)||0);
          item.episodeTitle=row.episodeTitle||item.episodeTitle||"";
          item.metadataFilename=metadataFilename;
          if(index===state.current&&!state.stopped&&!media.ended&&item.historyReady){
            if(media.paused)playCurrent();
          }else{
            item.libraryResumeOverride=savedPosition;
            if(row.completed||row.watchResetAt)item.watchPending=0;
            load(index,true);
          }
          return true;
        }
      }
      const selected=row.source==="native"?
        window.DKNativeFile.create(row,
          await window.DKLibraryBridge.nativeOpen(row.id,row.nativePath),
          window.DKLibraryBridge):
        await window.DKLibraryStore.openFile(row,{requestPermission:true});

      addFiles([selected.file],[selected.handle],queueOnly?"queue":"play-now",{
        libraryId:id,libraryPosition:savedPosition,libraryDuration:row.duration||0,libraryHistoryReset:!!(row.completed||row.watchResetAt),
        episodeTitle:row.episodeTitle||"",metadataFilename,
        nativeSrc:selected.src||null
      });
      if(queueOnly){if(existingLibraryIndex(row)<0)throw Error("Queue insertion failed");return {state:"added"};}
      if(window.DKLibraryBridge?.internalPages){
        const index=existingLibraryIndex(row);
        if(index>=0&&index!==state.current)load(index,true);
      }
      return true;
    }catch(error){
      if(queueOnly)throw error;
      console.error("[DK Kinehall] Library video selection failed:",error);
      const reason=String(error?.message||"");
      const detail=/ENOENT|not found|unavailable|missing/i.test(reason)?
        "File unavailable. Reconnect the drive or locate the video in Library.":
        /EACCES|EPERM|permission|access denied/i.test(reason)?
        "File access denied. Check permissions or reopen its library folder.":
        /library|preload|native|bridge|IPC/i.test(reason)?
        "Playback connection failed. Return to Library and try again.":
        "Check the selected file and its drive connection.";
      status("Could not open this library video. "+detail,false,true);
      return true;
    }
  };
  // Progressive translation prioritizes cues near and ahead of the playhead.
  // Original text remains visible until each complete cue is translated.
  function refreshTranslationControls(){
    const start=byId("dkTranslateStart");if(!start)return;
    const track=subtitleTracks().find(t=>t.mode==="showing");
    start.disabled=!translationReady||translationBusy||!current()||state.stopped||
      !!state.activePgsTrack||!track?.cues?.length||!!translationOriginals;
    byId("dkTranslateCancel").disabled=!translationBusy;
    byId("dkTranslateRestore").disabled=!translationOriginals;
    byId("dkTranslateDirection").disabled=translationBusy;
    byId("dkTranslateExport").disabled=!translationSession?.complete||translationBusy||!window.DKLibraryBridge?.exportTranslatedSRT;
  }
  function resetTranslation(){
    translationRun++;
    if(translationBusy)void window.DKLibraryBridge?.cancelTranslation?.().catch(()=>{});
    if(translationOriginals){
      for(const {cue,text} of translationOriginals)try{cue.text=text;}catch(_){}
      translationOriginals=null;
    }
    translationSession=null;
    const progress=byId("dkTranslateProgress");
    if(progress)progress.textContent="";
    const label=byId("dkTranslateStatus");
    if(label)label.textContent=translationReady?"Select a text subtitle track":"Offline language model not installed";
    refreshTranslationControls();
  }
  function setupTranslation(){
    const bridge=window.DKLibraryBridge;
    if(!bridge?.internalPages||!bridge.translateSubtitles)return;
    const section=byId("subtitleTrackSelect")?.closest(".player-settings-section");
    if(!section)return;
    const group=document.createElement("div");
    group.className="player-settings-section dk-translation";
    group.innerHTML='<strong>Offline subtitle translation</strong><label for="dkTranslateDirection">Translation direction</label><select id="dkTranslateDirection"><option value="en-ru">English → Russian</option><option value="ru-en">Russian → English</option><option value="en-ar">English → Arabic</option><option value="ar-en">Arabic → English</option><option value="ru-ar">Russian → Arabic</option><option value="ar-ru">Arabic → Russian</option></select><label><input type="checkbox" id="dkTranslateBilingual"> Show original and translated subtitles</label><label><input type="checkbox" id="dkTranslateAuto"> Automatically translate selected text subtitles</label><button type="button" class="btn ghost small" id="dkTranslateStart">Translate selected subtitles</button><button type="button" class="btn ghost small" id="dkTranslateCancel" disabled>Cancel translation</button><button type="button" class="btn ghost small" id="dkTranslateRestore" disabled>Restore original subtitles</button><button type="button" class="btn ghost small" id="dkTranslateExport" disabled>Export translated SRT</button><span class="helper" id="dkTranslateStatus" role="status" aria-live="polite"></span><output id="dkTranslateProgress" aria-live="polite"></output>';
    section.after(group);
    const direction=byId("dkTranslateDirection"),label=byId("dkTranslateStatus"),progress=byId("dkTranslateProgress");
    const bilingual=byId("dkTranslateBilingual"),auto=byId("dkTranslateAuto");
    const key="dk-kinehall.subtitle-translation.v1",saved=read(key,{})||{};
    direction.value=["en-ru","ru-en","en-ar","ar-en","ru-ar","ar-ru"].includes(saved.direction)?saved.direction:"en-ru";
    bilingual.checked=saved.bilingual===true;auto.checked=saved.auto===true;
    const persist=()=>write(key,{direction:direction.value,bilingual:bilingual.checked,auto:auto.checked});
    const refreshLanguage=()=>{
      const tr=t=>window.DKLocale?.t(t)||t;
      const names={"en-ru":"English → Russian","ru-en":"Russian → English","en-ar":"English → Arabic","ar-en":"Arabic → English","ru-ar":"Russian → Arabic","ar-ru":"Arabic → Russian"};
      for(const option of direction.options)option.textContent=tr(names[option.value]);
    };
    const escapeText=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    const valid=session=>session&&session.ticket===translationRun&&current()===session.item&&!state.stopped&&session.track.mode==="showing"&&!state.activePgsTrack;
    const applyCue=(session,row)=>{
      if(!row.pieces.every(p=>p.index===undefined||typeof session.result[p.index]==="string"))return;
      const text=row.pieces.map(p=>p.index===undefined?p.blank:session.result[p.index]).join("\n");
      row.translated=text;
      row.cue.text=bilingual.checked?escapeText(row.plain)+"\n"+escapeText(text):escapeText(text);
    };
    // Avoid retry storms: only auto-start once per selected track/direction
    // until a new selection, direction change or explicit user action.
    const attempted=new WeakMap();
    let statusTicket=0;
    const maybeAuto=()=>{
      if(!auto.checked||!translationReady||translationBusy||translationOriginals||!current()||state.stopped||state.activePgsTrack)return;
      const track=subtitleTracks().find(t=>t.mode==="showing");
      if(!track?.cues?.length||attempted.get(track)===direction.value)return;
      const source=normalizeSubtitleLanguage(track.language);
      // Automatically translate only known matching source languages.
      if(source!==direction.value.split("-")[0])return;
      attempted.set(track,direction.value);
      void startTranslation();
    };
    const check=async()=>{
      const ticket=++statusTicket;translationReady=false;refreshTranslationControls();
      label.textContent="Checking offline translation model…";
      const ready=await bridge.translationStatus(direction.value).catch(()=>false);
      if(ticket!==statusTicket)return;
      translationReady=ready;
      label.textContent=ready?"Select a text subtitle track":"Offline language model not installed";
      refreshTranslationControls();maybeAuto();
    };
    direction.addEventListener("change",()=>{persist();resetTranslation();void check();});
    bilingual.addEventListener("change",()=>{persist();if(valid(translationSession))for(const row of translationSession.rows)if(row.translated!==undefined)applyCue(translationSession,row);});
    auto.addEventListener("change",()=>{persist();maybeAuto();});
    byId("languageSelect")?.addEventListener("change",refreshLanguage);
    refreshLanguage();
    byId("dkTranslateCancel").addEventListener("click",resetTranslation);
    byId("dkTranslateRestore").addEventListener("click",resetTranslation);
    bridge.onTranslationProgress?.(data=>{
      const session=translationSession;
      if(!valid(session)||data.ticket!==session.ticket||!translationBusy||!Array.isArray(data.batch))return;
      for(let i=0;i<data.batch.length;i++)session.result[data.start+i]=data.batch[i];
      // The worker sends contiguous batches; touch only affected cues.
      const affected=new Set();
      for(let i=0;i<data.batch.length;i++){const row=session.owners[data.start+i];if(row)affected.add(row);}
      for(const row of affected)applyCue(session,row);
      if(data.total>0)progress.textContent=Math.min(100,Math.floor(data.done*100/data.total))+"%";
    });
    async function startTranslation(){
      if(translationBusy||!translationReady||translationOriginals)return;
      const item=current(),track=subtitleTracks().find(t=>t.mode==="showing");
      if(!item||state.stopped||!track?.cues?.length||state.activePgsTrack)return;
      attempted.set(track,direction.value);
      const originals=[],lines=[],owners=[],now=Number(media.currentTime)||0;
      const cues=Array.from(track.cues).filter(c=>typeof c.text==="string");
      // Current/future cues first, earlier cues afterward for seeking/export.
      cues.sort((a,b)=>Number(a.endTime<now)-Number(b.endTime<now)||a.startTime-b.startTime);
      for(const cue of cues){
        let plain=cue.text;
        try{plain=cue.getCueAsHTML().textContent;}catch(_){}
        const row={cue,text:cue.text,plain,pieces:[],translated:undefined};
        row.pieces=plain.split(/\r?\n/).map(part=>{
          if(!part.trim())return {blank:part};
          const index=lines.length;lines.push(part);owners.push(row);return {index};
        });
        if(row.pieces.some(p=>p.index!==undefined))originals.push(row);
      }
      if(!lines.length){label.textContent="No readable text subtitles";return;}
      const ticket=++translationRun;translationBusy=true;
      const session={ticket,item,track,rows:originals,owners,result:[],complete:false};
      translationSession=session;translationOriginals=originals;
      label.textContent="Translating subtitles locally…";progress.textContent="0%";refreshTranslationControls();
      try{
        const translated=await bridge.translateSubtitles(direction.value,lines,ticket);
        if(!valid(session))return;
        session.result=translated;
        for(const row of originals)applyCue(session,row);
        session.complete=true;
        label.textContent="Translated subtitles ready";progress.textContent="100%";
      }catch(_){
        if(valid(session)){
          for(const row of originals)try{row.cue.text=row.text;}catch(_){}
          translationOriginals=null;translationSession=null;
          label.textContent="Translation failed; original subtitles kept";progress.textContent="";
        }
      }finally{
        translationBusy=false;
        if(translationSession===session&&!valid(session))resetTranslation();
        refreshTranslationControls();
      }
    }
    byId("dkTranslateStart").addEventListener("click",()=>void startTranslation());
    byId("dkTranslateExport").addEventListener("click",async()=>{
      const session=translationSession;
      if(!valid(session)||!session.complete||!bridge.exportTranslatedSRT)return;
      const stamp=seconds=>{
        const ms=Math.max(0,Math.round(seconds*1000));
        return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,"0")).join(":")+","+String(ms%1000).padStart(3,"0");
      };
      // Export the actual source timeline, including native stream offset
      // and the current subtitle delay, not the loopback stream clock.
      const offset=codecPlayback?.isActive(session.item)?codecPlayback.offset(session.item):0;
      const rows=session.rows.filter(r=>r.translated!==undefined).sort((a,b)=>a.cue.startTime-b.cue.startTime);
      const content=rows.map((r,i)=>(i+1)+"\n"+stamp(r.cue.startTime+offset)+" --> "+stamp(r.cue.endTime+offset)+"\n"+r.translated.replace(/\r/g,"").replace(/\n{2,}/g,"\n")).join("\n\n")+"\n";
      try{if(await bridge.exportTranslatedSRT(content,window.DKLocale?.get()))status("Translated subtitles exported.",true);}
      catch(_){status("Could not save translated subtitles. Choose a new file name.");}
    });
    media.textTracks?.addEventListener("change",()=>{refreshTranslationControls();maybeAuto();});
    media.addEventListener("loadeddata",()=>{refreshTranslationControls();maybeAuto();});
    media.addEventListener("timeupdate",()=>{if(!translationBusy){refreshTranslationControls();maybeAuto();}});
    settingsDetails?.addEventListener("toggle",()=>{if(settingsDetails.open&&!translationReady&&!translationBusy)void check();});
    void check();
  }
  setupTranslation();
  // Pre-generated timed speech mixed with the original soundtrack. Speech recognition remains pending.
  function setupVoiceover(){
    const bridge=window.DKLibraryBridge;
    if(!bridge?.internalPages||!bridge.generateVoiceover)return;
    const group=document.createElement("div");
    group.className="player-settings-section dk-voiceover";group.id="voiceoverSettings";
    group.innerHTML='<strong>DK Voiceover</strong><p class="helper">Generate translated speech from original text subtitles or recognize dialogue from the movie locally.</p><label for="dkVoiceDirection">Translation direction</label><select id="dkVoiceDirection"><option value="en-ru">English → Russian</option><option value="ru-en">Russian → English</option><option value="en-ar">English → Arabic</option><option value="ar-en">Arabic → English</option><option value="ru-ar">Russian → Arabic</option><option value="ar-ru">Arabic → Russian</option><option value="auto">Detect source (English, Russian or Arabic)</option><option value="auto-en">Detect source → English</option><option value="auto-ru">Detect source → Russian</option><option value="auto-ar">Detect source → Arabic</option></select><label for="dkVoiceProfile">Voice profile</label><select id="dkVoiceProfile"><option value="default">Default voice</option><option value="male">Male voice (optional model)</option><option value="female">Female voice (optional model)</option><option value="speakers">Speaker-aware voices (optional models)</option></select><div class="dk-voiceover-cache" id="dkSpeakerSettings" hidden><p class="helper">Identify speakers in films up to three hours. Review anonymous voice assignments; uncertain speech uses the default voice.</p><button class="btn small" type="button" id="dkIdentifySpeakers" disabled>Identify speakers</button><span class="helper" id="dkSpeakerStatus" role="status" aria-live="polite"></span><div id="dkSpeakerAssignments"></div></div><span class="helper" id="dkVoiceDetected" role="status" aria-live="polite"></span><button class="btn small" type="button" id="dkSpeechGenerate" disabled>Generate subtitles from audio</button><button class="btn small" type="button" id="dkSpeechExport" disabled>Save generated subtitles</button><label><input type="checkbox" id="dkVoiceProgressive"> Play generated audio while synthesis continues</label><p class="helper">Current playback and nearby segments are generated first. Unfinished audio uses the original soundtrack.</p><button class="btn small" type="button" id="dkVoiceGenerate" disabled>Generate voiceover</button><button class="btn small" type="button" id="dkVoiceCancel" disabled>Cancel voiceover</button><label><input type="checkbox" id="dkVoiceEnabled" disabled> Enable voiceover</label><label for="dkVoiceOriginal">Original audio level</label><input type="range" id="dkVoiceOriginal" min="0" max="100" step="5" value="35"><output id="dkVoiceOriginalValue">35%</output><label for="dkVoiceLevel">Voiceover volume</label><input type="range" id="dkVoiceLevel" min="0" max="100" step="5" value="100"><output id="dkVoiceLevelValue">100%</output><label><input type="checkbox" id="dkVoiceSpeechDuck"> Reduce original audio only while translated speech is audible</label><label><input type="checkbox" id="dkVoiceCenter"> Reduce centered sound (stereo approximation)</label><p class="helper">Stereo center reduction can also reduce centered music and effects. It is not true dialogue separation.</p><button class="btn small" type="button" id="dkVoiceExport" disabled>Export voiceover audio</button><span class="helper" id="dkVoiceStatus" role="status" aria-live="polite"></span><progress id="dkVoiceProgress" max="100" value="0"></progress><output id="dkVoicePercent">0%</output>';
    byId("playerSettingsPanel").append(group);
    // Cache management remains usable even without installed speech models.
    const cacheControls=document.createElement("div");
    cacheControls.className="dk-voiceover-cache";
    cacheControls.innerHTML='<strong>Voiceover cache</strong><span class="helper">Saved soundtracks: <output id="dkVoiceCacheCount">—</output></span><span class="helper">Stored audio size (MiB): <output id="dkVoiceCacheSize">—</output></span><button type="button" class="btn small" id="dkVoiceCacheClear" disabled>Clear voiceover cache</button><span class="helper" id="dkVoiceCacheStatus" role="status" aria-live="polite"></span>';
    if(bridge.voiceoverCacheStats&&bridge.clearVoiceoverCache)group.append(cacheControls);
    const cacheCount=cacheControls.querySelector("#dkVoiceCacheCount"),cacheSize=cacheControls.querySelector("#dkVoiceCacheSize");
    const cacheClear=cacheControls.querySelector("#dkVoiceCacheClear"),cacheStatus=cacheControls.querySelector("#dkVoiceCacheStatus");
    let cacheBusy=false,cacheEntries=0,cacheEpoch=0;
    const cacheMessage=value=>{cacheStatus.textContent=value;window.DKLocale?.apply();};
    const updateCacheButton=()=>{cacheClear.disabled=cacheBusy||busy||exporting||cacheEntries<=0;};
    const refreshCache=async()=>{
      if(!bridge.voiceoverCacheStats)return;
      const epoch=++cacheEpoch;
      try{
        const info=await bridge.voiceoverCacheStats();
        if(epoch!==cacheEpoch)return;
        cacheEntries=Number.isSafeInteger(info.count)&&info.count>=0?info.count:0;
        const size=Number.isFinite(info.bytes)&&info.bytes>=0?info.bytes:0;
        const locale=window.DKLocale?.get()==="ru"?"ru-RU":"en-US";
        cacheCount.value=new Intl.NumberFormat(locale).format(cacheEntries);
        cacheSize.value=new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(size/1048576);
      }catch(_){
        if(epoch!==cacheEpoch)return;
        cacheEntries=0;cacheCount.value="—";cacheSize.value="—";cacheMessage("Could not read voiceover cache.");
      }finally{if(epoch===cacheEpoch)updateCacheButton();}
    };
    cacheClear.addEventListener("click",async()=>{
      if(cacheClear.disabled)return;
      cacheBusy=true;updateCacheButton();refreshVoiceover();
      try{
        const info=await bridge.clearVoiceoverCache(window.DKLocale?.get());
        if(!info.cancelled)cacheMessage(info.failed||info.count?"Some saved soundtracks could not be removed.":"Voiceover cache cleared.");
      }catch(_){cacheMessage("Could not clear voiceover cache.");}
      finally{cacheBusy=false;await refreshCache();refreshVoiceover();}
    });

    const direction=byId("dkVoiceDirection"),profile=byId("dkVoiceProfile"),generate=byId("dkVoiceGenerate"),cancel=byId("dkVoiceCancel"),exportButton=byId("dkVoiceExport");
    const label=byId("dkVoiceStatus"),progress=byId("dkVoiceProgress"),percent=byId("dkVoicePercent");
    let ready=false,busy=false,ticket=0,checkTicket=0,result=null,exporting=false;
    let speechReady=false,generated=null,recognizing=false,jobAudio=null;
    let availablePairs=new Set(),speakerReady=false,speakerState=null,analyzing=false;
    let voiceGain=null,voicePlaying=false,videoWaiting=false,voiceEpoch=0,playPending=false;
    let voiceAnalyser=null,voiceSamples=null,duckTimer=null,speechActive=false,lastSpeech=0;
    let sourceEpoch=0,loadedSegment=null,pendingSegment=null,segmentOffset=0,graphReady=false,lastPriority=-1;
    const voice=new Audio();voice.crossOrigin="anonymous";voice.preload="metadata";
    const enabled=byId("dkVoiceEnabled"),original=byId("dkVoiceOriginal"),level=byId("dkVoiceLevel"),progressive=byId("dkVoiceProgressive");
    const progressiveKey="dk-kinehall.voiceover-progressive.v1";
    progressive.checked=read(progressiveKey,false)===true;
    progressive.addEventListener("change",()=>write(progressiveKey,progressive.checked));
    const speechDuck=byId("dkVoiceSpeechDuck"),centerMode=byId("dkVoiceCenter");
    const mixKey="dk-kinehall.voiceover-mix.v1",mix=read(mixKey,{})||{};
    speechDuck.checked=mix.speechDuck!==false;centerMode.checked=mix.center===true;
    const percentValue=(value,fallback)=>Number.isFinite(Number(value))&&value!=null?Math.max(0,Math.min(100,Number(value))):fallback;
    original.value=String(percentValue(mix.original,35));level.value=String(percentValue(mix.level,100));
    const key="dk-kinehall.voiceover-direction.v1";
    const savedDirection=read(key,"en-ru");
    const pairs=["en-ru","ru-en","en-ar","ar-en","ru-ar","ar-ru"],directionNames={...{"en-ru":"English → Russian","ru-en":"Russian → English","en-ar":"English → Arabic","ar-en":"Arabic → English","ru-ar":"Russian → Arabic","ar-ru":"Arabic → Russian"},auto:"Detect source (English, Russian or Arabic)","auto-en":"Detect source → English","auto-ru":"Detect source → Russian","auto-ar":"Detect source → Arabic"};
    direction.value=Object.hasOwn(directionNames,savedDirection)?savedDirection:"en-ru";
    const profileKey="dk-kinehall.voiceover-profile.v1",savedProfile=read(profileKey,"default");
    profile.value=["default","male","female","speakers"].includes(savedProfile)?savedProfile:"default";
    const setStatus=value=>{label.textContent=window.DKLocale?.t(value)||value;};
    const setProgress=value=>{progress.value=value;percent.textContent=Math.floor(value)+"%";};
    const track=()=>subtitleTracks().find(t=>t.mode==="showing");
    const mixActive=()=>enabled.checked&&voicePlaying&&result?.item===current()&&!media.paused&&!media.ended&&!state.stopped&&
      voiceGain&&volumeAudioGraph?.context.state==="running"&&Number(level.value)>0;
    const duckActive=()=>mixActive()&&(!speechDuck.checked||!voiceAnalyser||speechActive);
    voiceoverOriginalFactor=()=>duckActive()?Number(original.value)/100:1;
    voiceoverCenterFactor=()=>duckActive()&&centerMode.checked?Number(original.value)/100:null;
    updateVoiceoverGain=()=>{
      if(voiceGain)voiceGain.gain.value=mixActive()&&!userMuted?volumePercent/100*Number(level.value)/100:0;
    };
    const updateMix=()=>{
      byId("dkVoiceOriginalValue").textContent=original.value+"%";
      byId("dkVoiceLevelValue").textContent=level.value+"%";
      write(mixKey,{original:Number(original.value),level:Number(level.value),speechDuck:speechDuck.checked,center:centerMode.checked});
      applyVolume();
    };
    const stopVoice=(clear=false)=>{
      voiceEpoch++;playPending=false;voicePlaying=false;speechActive=false;lastSpeech=0;voice.pause();
      if(clear){if(duckTimer!==null){clearInterval(duckTimer);duckTimer=null;}enabled.checked=false;sourceEpoch++;loadedSegment=null;pendingSegment=null;segmentOffset=0;graphReady=false;voice.removeAttribute("src");voice.load();}
      applyVolume();
    };
    const fallback=()=>{
      stopVoice(true);setStatus("Voiceover playback failed; original audio restored.");refreshVoiceover();
    };
    const selectSegment=position=>{
      if(!result)return null;
      if(result.complete)return {key:"full",index:null,offset:0};
      const index=Math.floor(position/30),duration=result.chunks?.get(index);
      if(!Number.isFinite(duration)||position>=index*30+duration)return null;
      return {key:"chunk-"+index,index,offset:index*30};
    };
    const loadVoiceSegment=async(segment)=>{
      const selected=result,epoch=++sourceEpoch;
      stopVoice();pendingSegment=segment.key;loadedSegment=null;
      voice.removeAttribute("src");voice.load();
      try{
        const src=await bridge.voiceoverSource(selected.ticket,segment.index);
        if(epoch!==sourceEpoch||result!==selected||!enabled.checked)return;
        pendingSegment=null;loadedSegment=segment.key;segmentOffset=segment.offset;
        voice.src=src;voice.load();syncVoice(true);
      }catch(_){
        if(epoch!==sourceEpoch)return;
        pendingSegment=null;loadedSegment=null;
        // A revoked/failed partial segment must not interrupt original playback.
        fallback();
      }
    };
    const syncVoice=(force=false)=>{
      if(!enabled.checked||!graphReady||!result||result.item!==current()||state.stopped||media.paused||media.ended||media.seeking||videoWaiting){
        if(voicePlaying||playPending||!voice.paused)stopVoice();
        return;
      }
      const position=Number(playbackSeconds());
      if(!Number.isFinite(position)||position<0)return;
      const segment=selectSegment(position);
      if(!segment){
        if(voicePlaying||playPending||!voice.paused)stopVoice();
        if(pendingSegment!==null){sourceEpoch++;pendingSegment=null;}
        return;
      }
      if(loadedSegment!==segment.key){
        if(pendingSegment!==segment.key)void loadVoiceSegment(segment);
        return;
      }
      if(voice.readyState<1)return;
      const relative=position-segmentOffset;
      if(!Number.isFinite(voice.duration)||relative<0||relative>=voice.duration){
        if(voicePlaying||playPending||!voice.paused)stopVoice();
        return;
      }
      try{
        if(force||Math.abs(voice.currentTime-relative)>.35)voice.currentTime=Math.max(0,relative);
        voice.playbackRate=media.playbackRate;
      }catch(_){fallback();return;}
      if(voice.paused&&!playPending){
        const epoch=voiceEpoch;playPending=true;
        voice.play().then(()=>{
          if(epoch!==voiceEpoch)return;
          playPending=false;voicePlaying=!voice.paused;applyVolume();
        }).catch(()=>{if(epoch===voiceEpoch){playPending=false;fallback();}});
      }
    };
    enabled.addEventListener("change",async()=>{
      if(!enabled.checked){stopVoice(true);return;}
      if(!result||!bridge.voiceoverSource||!ensureVolumeBoost()){fallback();return;}
      const selected=result,epoch=++sourceEpoch;
      try{
        const context=volumeAudioGraph.context;
        if(!voiceGain){
          voiceGain=context.createGain();voiceGain.gain.value=0;
          const source=context.createMediaElementSource(voice);
          source.connect(voiceGain);voiceGain.connect(volumeAudioGraph.output?.bus||context.destination);
          try{
            voiceAnalyser=context.createAnalyser();voiceAnalyser.fftSize=512;
            voiceSamples=new Float32Array(voiceAnalyser.fftSize);
            source.connect(voiceAnalyser);
            // Keep the analyser in an active render graph without audible
            // duplicate output.
            const silent=context.createGain();silent.gain.value=0;
            voiceAnalyser.connect(silent);silent.connect(context.destination);
          }catch(_){voiceAnalyser=null;voiceSamples=null;}
        }
        await context.resume();
        if(epoch!==sourceEpoch||result!==selected||!enabled.checked)return;
        graphReady=true;
        if(duckTimer===null)duckTimer=setInterval(()=>{
          if(!enabled.checked||!voiceAnalyser||!voiceSamples)return;
          let active=false;
          if(mixActive()){
            voiceAnalyser.getFloatTimeDomainData(voiceSamples);
            let power=0;for(const sample of voiceSamples)power+=sample*sample;
            const now=performance.now();
            if(Math.sqrt(power/voiceSamples.length)>.008)lastSpeech=now;
            active=lastSpeech>0&&now-lastSpeech<250;
          }
          if(active!==speechActive){speechActive=active;applyVolume();}
        },60);
        syncVoice(true);
      }catch(_){if(epoch===sourceEpoch)fallback();}
    });
    original.addEventListener("input",updateMix);level.addEventListener("input",updateMix);
    speechDuck.addEventListener("change",updateMix);centerMode.addEventListener("change",updateMix);
    for(const event of ["pause","seeking","ended","emptied","waiting","stalled"]){
      media.addEventListener(event,()=>{
        if(event==="waiting"||event==="stalled"||event==="emptied")videoWaiting=true;
        if(voicePlaying||playPending||!voice.paused)stopVoice();
      });
    }
    for(const event of ["playing","canplay","seeked","loadeddata"]){
      media.addEventListener(event,()=>{videoWaiting=false;syncVoice(true);});
    }
    const prioritize=()=>{
      if(!busy||!result||result.complete||!bridge.prioritizeVoiceover)return;
      const position=Math.max(0,Math.min(10800,Number(playbackSeconds())||0));
      const index=Math.floor(position/30);
      if(index===lastPriority)return;
      lastPriority=index;
      void bridge.prioritizeVoiceover(result.ticket,position).catch(()=>{});
    };
    media.addEventListener("timeupdate",()=>{prioritize();syncVoice();});
    media.addEventListener("seeked",prioritize);
    media.addEventListener("ratechange",()=>syncVoice(true));
    voice.addEventListener("loadedmetadata",()=>syncVoice(true));
    voice.addEventListener("playing",()=>{const segment=selectSegment(Number(playbackSeconds()));if(enabled.checked&&segment?.key===loadedSegment&&!media.paused&&!media.seeking&&!videoWaiting){voicePlaying=true;applyVolume();}else voice.pause();});
    voice.addEventListener("waiting",()=>{voicePlaying=false;applyVolume();});
    voice.addEventListener("pause",()=>{voicePlaying=false;applyVolume();});
    voice.addEventListener("ended",()=>{voicePlaying=false;applyVolume();});
    voice.addEventListener("error",()=>{if(enabled.checked&&loadedSegment!==null&&voice.getAttribute("src"))fallback();});
    updateMix();
    const speechButton=byId("dkSpeechGenerate"),speechExport=byId("dkSpeechExport");
    const localMovie=()=>{const item=current();return !!(item?.file&&item.kind==="file"&&!item.audio&&!item.file.dvdToken&&!state.stopped);};
    const audioOrdinal=()=>{
      const item=current();
      if(codecPlayback?.isActive(item))return item.codecAudioIndex||0;
      const selected=mkvAudio?.selectedNumber();
      if(selected!=null){const index=(item?.embeddedAudio||[]).findIndex(t=>t.number===selected);if(index>=0)return index;}
      const index=audioTracks().findIndex(t=>t.enabled);
      return Math.max(0,index);
    };
    const speakerSettings=byId("dkSpeakerSettings"),speakerButton=byId("dkIdentifySpeakers"),speakerStatus=byId("dkSpeakerStatus"),speakerAssignments=byId("dkSpeakerAssignments");
    const speakerNames={default:"Default voice",male:"Male voice (optional model)",female:"Female voice (optional model)"};
    const validSpeakers=()=>speakerState&&speakerState.item===current()&&speakerState.audio===audioOrdinal();
    const speakerMessage=value=>{speakerStatus.textContent=value;window.DKLocale?.apply();};
    const renderSpeakers=()=>{
      speakerAssignments.replaceChildren();
      if(!validSpeakers())return;
      for(let i=0;i<speakerState.count;i++){
        const label=document.createElement("label"),number=document.createElement("span"),select=document.createElement("select");
        label.htmlFor="dkSpeakerVoice"+i;label.append(document.createTextNode("Speaker "),number);
        number.textContent=String(i+1);select.id=label.htmlFor;
        for(const [value,name] of Object.entries(speakerNames)){
          const option=document.createElement("option");option.value=value;option.textContent=name;select.append(option);
        }
        select.value=speakerState.voices[i];
        select.addEventListener("change",()=>{
          if(!validSpeakers()||busy||exporting)return;
          speakerState.voices[i]=select.value;
          if(result){
            stopVoice(true);ticket++;result=null;
            void bridge.discardVoiceover().catch(()=>{});
            setProgress(0);setStatus("Voice assignment changed; generate voiceover again.");
          }
          refreshVoiceover();
        });
        speakerAssignments.append(label,select);
      }
      window.DKLocale?.apply();
    };
    const assignVoices=rows=>{
      if(!validSpeakers())throw Error("Speaker analysis missing");
      const segments=speakerState.segments;
      let cursor=0;
      return rows.map(row=>{
        while(cursor<segments.length&&segments[cursor].end<=row.start)cursor++;
        const scores=new Map();
        for(let i=cursor;i<segments.length&&segments[i].start<row.end;i++){
          const seg=segments[i],seconds=Math.max(0,Math.min(row.end,seg.end)-Math.max(row.start,seg.start));
          if(seconds>0)scores.set(seg.speaker,(scores.get(seg.speaker)||0)+seconds);
        }
        const ranked=[...scores].sort((a,b)=>b[1]-a[1]);
        const first=ranked[0],second=ranked[1];
        const clear=first&&first[1]>=Math.min(.25,(row.end-row.start)*.5)&&(!second||first[1]>second[1]+.1);
        return {...row,voice:clear?speakerState.voices[first[0]]||"default":"default"};
      });
    };
    speakerButton.addEventListener("click",async()=>{
      if(speakerButton.disabled)return;
      const item=current(),audio=audioOrdinal(),job=++ticket;
      if(result){stopVoice(true);result=null;await bridge.discardVoiceover().catch(()=>{});}
      jobAudio=audio;speakerState=null;renderSpeakers();busy=true;analyzing=true;setProgress(0);
      speakerMessage("Identifying speakers locally…");refreshVoiceover();
      try{
        const data=await localCodecBridge.identifySpeakers(item.file,audio,job);
        if(job!==ticket||item!==current()||audio!==audioOrdinal())return;
        if(!Number.isInteger(data?.count)||data.count<1||data.count>32||!Array.isArray(data.segments)||!data.segments.length)throw Error("No speakers");
        speakerState={item,audio,count:data.count,segments:data.segments,voices:Array.from({length:data.count},(_,i)=>i%2?"female":"male")};
        renderSpeakers();setProgress(100);speakerMessage(data.unassigned>0?"Speakers detected. Uncertain speech will use the default voice.":"Speakers detected. Review their voice assignments.");
      }catch(_){if(job===ticket){setProgress(0);speakerMessage("Speaker analysis failed or exceeds the three-hour limit.");}}
      finally{analyzing=false;busy=false;refreshVoiceover();}
    });
    const sourceLang=()=>direction.value.split("-")[0];
    const validGenerated=()=>generated&&generated.item===current()&&generated.requested===sourceLang()&&generated.audio===audioOrdinal();
    const detectedLabel=byId("dkVoiceDetected");
    const refreshDetected=()=>{
      detectedLabel.textContent=sourceLang()==="auto"&&validGenerated()?
        ({en:"Detected spoken language: English",ru:"Detected spoken language: Russian",ar:"Detected spoken language: Arabic"}[generated.language]||""):"";
      window.DKLocale?.apply();
    };
    const resolvedPair=()=>{
      if(sourceLang()!=="auto")return direction.value;
      if(!validGenerated())return null;
      const target=direction.value==="auto"?(generated.language==="en"?"ru":"en"):direction.value.split("-")[1];
      return generated.language+"-"+target;
    };
    const compatibleTrack=()=>{
      // Auto means inspect the selected audio, not trust subtitle metadata.
      if(sourceLang()==="auto")return null;
      const source=track();
      if(!source?.cues?.length||state.activePgsTrack||translationOriginals||translationBusy||
         (codecPlayback?.isActive(current())&&codecPlayback.offset(current())>0))return null;
      const language=normalizeSubtitleLanguage(source.language);
      return !language||language==="und"||language===sourceLang()?source:null;
    };
    const textRows=()=>{
      if(validGenerated())return generated.rows;
      const source=compatibleTrack();if(!source)return [];
      return Array.from(source.cues).flatMap(cue=>{
        let plain=cue.text;
        try{plain=cue.getCueAsHTML().textContent;}catch(_){}
        if(typeof plain!=="string"||!plain.trim()||!Number.isFinite(cue.startTime)||!Number.isFinite(cue.endTime))return [];
        return [{start:Math.max(0,cue.startTime),end:cue.endTime,text:plain.trim().replace(/\s+/g," ")}];
      }).filter(r=>r.end>r.start).sort((a,b)=>a.start-b.start);
    };
    refreshVoiceover=()=>{
      const currentAudio=audioOrdinal();
      if(jobAudio!==null&&jobAudio!==currentAudio&&(busy||result||generated||speakerState)){resetVoiceover();return;}
      const candidate=localMovie(),speech=!!(speechReady&&localCodecBridge?.recognizeSpeech);
      const pair=resolvedPair(),pairReady=pair?availablePairs.has(pair):ready;
      generate.disabled=!pairReady||busy||exporting||!candidate||(!speech&&!validGenerated()&&!compatibleTrack())||(profile.value==="speakers"&&!validSpeakers());
      speakerSettings.hidden=profile.value!=="speakers";
      const duration=playbackDuration();
      speakerButton.disabled=!speakerReady||!localCodecBridge?.identifySpeakers||busy||exporting||cacheBusy||!candidate||!(duration>0&&duration<=10800);
      for(const select of speakerAssignments.querySelectorAll("select"))select.disabled=busy||exporting||cacheBusy;
      speechButton.disabled=!speech||busy||exporting||!candidate;
      speechExport.disabled=!validGenerated()||busy||exporting;
      cancel.disabled=!busy;
      exportButton.disabled=!result||busy||exporting||result.item!==current();
      direction.disabled=busy||exporting||cacheBusy;profile.disabled=direction.disabled;progressive.disabled=direction.disabled;
      if(cacheBusy){generate.disabled=true;speechButton.disabled=true;speechExport.disabled=true;exportButton.disabled=true;}
      updateCacheButton();
      enabled.disabled=!result||exporting||result.item!==current()||!bridge.voiceoverSource||(!result.complete&&!result.chunks?.size);
    };
    resetVoiceover=()=>{
      stopVoice(true);videoWaiting=false;generated=null;speakerState=null;jobAudio=null;refreshDetected();renderSpeakers();speakerMessage("");
      if(busy||result){ticket++;result=null;void bridge.cancelSpeech?.().catch(()=>{});void bridge.discardVoiceover().catch(()=>{});}
      setProgress(0);setStatus(ready?"Choose original subtitles or generate them from audio.":"Offline voiceover runtime or voice model not installed.");
      refreshVoiceover();
    };
    const check=async()=>{
      const id=++checkTicket;ready=false;refreshVoiceover();
      setStatus("Checking offline voiceover runtime…");
      const [availability,asr,speakers]=await Promise.all([Promise.all(pairs.map(pair=>bridge.voiceoverStatus(pair,profile.value).catch(()=>false))),bridge.speechStatus?.().catch(()=>false),bridge.speakerStatus?.().catch(()=>false)]);
      if(id!==checkTicket)return;
      availablePairs=new Set(pairs.filter((pair,i)=>availability[i]));
      const target=direction.value.split("-")[1];
      ready=sourceLang()==="auto"?pairs.some(pair=>availablePairs.has(pair)&&(!target||pair.endsWith("-"+target))):availablePairs.has(direction.value);
      speechReady=!!asr;speakerReady=!!speakers;
      setStatus(ready?"Choose original subtitles or generate them from audio.":speechReady?"Speech recognition ready; voice models not installed.":"Offline voiceover runtime or voice model not installed.");
      refreshVoiceover();
    };
    direction.addEventListener("change",()=>{write(key,direction.value);resetVoiceover();void check();});
    profile.addEventListener("change",()=>{write(profileKey,profile.value);resetVoiceover();void check();});
    cancel.addEventListener("click",resetVoiceover);
    bridge.onSpeechProgress?.(data=>{
      if(!busy||(!recognizing&&!analyzing)||data.ticket!==ticket)return;
      setProgress(data.percent);
      if(analyzing){speakerMessage(data.stage==="speaker-extract"?"Extracting movie audio…":"Identifying speakers locally…");return;}
      setStatus(data.stage==="extract"?"Extracting movie audio…":data.stage==="cached"?"Using saved subtitles.":data.stage==="detect"?"Detecting spoken language locally…":"Recognising dialogue locally…");
    });
    bridge.onVoiceoverProgress?.(data=>{
      if(!busy||recognizing||data.ticket!==ticket)return;
      if(data.stage==="chunk"){
        if(result?.ticket===ticket&&!result.complete&&Number.isInteger(data.index)&&data.index>=0&&data.index<360&&Number.isFinite(data.duration)&&data.duration>0&&data.duration<=30){
          result.chunks.set(data.index,data.duration);refreshVoiceover();syncVoice();
        }
        return;
      }
      if(!data.total)return;
      const fraction=data.done/data.total;
      setProgress(Math.min(99,data.stage==="complete"?99:fraction*99));
      setStatus("Translating and generating speech…");
    });
    const obtainSpeech=async(item,job,audio)=>{
      if(!speechReady||!localCodecBridge?.recognizeSpeech)throw Error("Speech runtime unavailable");
      recognizing=true;setProgress(0);setStatus("Extracting movie audio…");
      try{
        const data=await localCodecBridge.recognizeSpeech(item.file,sourceLang(),audio,job);
        if(job!==ticket||current()!==item||audioOrdinal()!==audio)throw Error("Speech request expired");
        if(!Array.isArray(data?.rows)||!data.rows.length||typeof data.srt!=="string")throw Error("No speech recognised");
        const requested=sourceLang(),language=data.language||(requested==="auto"?null:requested);
        if(!["en","ru","ar"].includes(language)||(requested!=="auto"&&language!==requested))throw Error("Unsupported speech language");
        generated={item,requested,language,audio,rows:data.rows,srt:data.srt};refreshDetected();
        return data.rows;
      }finally{recognizing=false;}
    };
    const showGenerated=()=>{
      if(!validGenerated())return;
      const vtt="WEBVTT\n\n"+generated.rows.map((row,i)=>{
        const stamp=n=>{const ms=Math.max(0,Math.round(n*1000));return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,"0")).join(":")+"."+String(ms%1000).padStart(3,"0");};
        const plain=String(row.text).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
        return (i+1)+"\n"+stamp(row.start)+" --> "+stamp(row.end)+"\n"+plain;
      }).join("\n\n");
      const saved={item:current(),vtt,label:"Generated subtitles",language:generated.language};
      state.nativeSubtitle=saved;
      installSubtitleVTT(shiftedWebVtt(vtt,codecPlayback?.isActive(saved.item)?codecPlayback.offset(saved.item):0),saved.label,saved.language,null,true);
    };
    speechButton.addEventListener("click",async()=>{
      if(speechButton.disabled)return;
      const item=current(),job=++ticket,audio=audioOrdinal();jobAudio=audio;busy=true;refreshVoiceover();
      try{
        await obtainSpeech(item,job,audio);
        if(job!==ticket||current()!==item)return;
        showGenerated();setProgress(100);setStatus("Generated subtitles ready.");
      }catch(_){if(job===ticket){setProgress(0);setStatus(sourceLang()==="auto"?"Automatic detection or transcription failed; select the original language manually.":"Could not generate subtitles from audio.");}}
      finally{busy=false;refreshVoiceover();}
    });
    speechExport.addEventListener("click",async()=>{
      if(speechExport.disabled||!validGenerated())return;
      exporting=true;refreshVoiceover();
      try{if(await bridge.exportGeneratedSRT(generated.srt,window.DKLocale?.get()))setStatus("Generated subtitles saved.");}
      catch(_){setStatus("Could not save generated subtitles.");}
      finally{exporting=false;refreshVoiceover();}
    });
    generate.addEventListener("click",async()=>{
      if(generate.disabled)return;
      const item=current(),audio=audioOrdinal();let rows=textRows();
      stopVoice(true);
      const job=++ticket;jobAudio=audio;result=null;busy=true;setProgress(0);refreshVoiceover();
      try{
        if(!rows.length)rows=await obtainSpeech(item,job,audio);
        if(job!==ticket||current()!==item||audioOrdinal()!==audio)return;
        const pair=resolvedPair();
        if(pair&&pair.split("-")[0]===pair.split("-")[1]){setStatus("The original and target languages match. Choose another target.");setProgress(0);return;}
        if(!pair||!availablePairs.has(pair)){setStatus("The detected translation direction is not installed.");setProgress(0);return;}
        setProgress(0);setStatus("Translating dialogue…");
        const prepared=profile.value==="speakers"?assignVoices(rows):rows;
        const incremental=progressive.checked;
        if(incremental)result={item,ticket:job,complete:false,chunks:new Map()};
        const position=Math.max(0,Math.min(10800,Number(playbackSeconds())||0));
        lastPriority=Math.floor(position/30);
        const info=await bridge.generateVoiceover(pair,prepared,job,profile.value,incremental,position);
        if(job!==ticket||current()!==item){await bridge.discardVoiceover();return;}
        if(result?.ticket===job){result.complete=true;syncVoice(true);}
        else result={item,ticket:job,complete:true,chunks:new Map()};
        setProgress(100);
        setStatus(info.cached?(info.skipped?"Cached voiceover ready; some lines could not fit their timing.":"Cached voiceover audio ready."):(info.skipped?"Voiceover ready; some lines could not fit their timing.":"Voiceover audio ready."));
      }catch(_){if(job===ticket){stopVoice(true);result=null;setStatus("Voiceover generation failed; original playback unchanged.");setProgress(0);}}
      finally{busy=false;refreshVoiceover();void refreshCache();}
    });
    exportButton.addEventListener("click",async()=>{
      if(exportButton.disabled||!result)return;
      exporting=true;refreshVoiceover();
      try{if(await bridge.exportVoiceover(result.ticket,window.DKLocale?.get()))setStatus("Voiceover audio exported.");}
      catch(_){setStatus("Could not save voiceover. Choose a new file name.");}
      finally{exporting=false;refreshVoiceover();}
    });
    const localize=()=>{const tr=value=>window.DKLocale?.t(value)||value;for(const option of direction.options)option.textContent=tr(directionNames[option.value]);const names={default:"Default voice",male:"Male voice (optional model)",female:"Female voice (optional model)",speakers:"Speaker-aware voices (optional models)"};for(const option of profile.options)option.textContent=tr(names[option.value]);refreshDetected();};
    byId("languageSelect")?.addEventListener("change",()=>{localize();void refreshCache();});localize();
    media.addEventListener("timeupdate",refreshVoiceover);
    media.addEventListener("loadeddata",refreshVoiceover);
    media.textTracks?.addEventListener("change",refreshVoiceover);
    settingsDetails?.addEventListener("toggle",()=>{if(settingsDetails.open){if(!ready&&!busy)void check();void refreshCache();}});
    void check();void refreshCache();
  }
  setupVoiceover();
  if(window.DKLibraryBridge?.internalPages){
    // This is a live projection of the real controls, not a second settings
    // store. Exclude actions that depend on a selected movie or open files.
    const panel=byId("playerSettingsPanel");
    const globalSubtitles=document.createElement("section");
    globalSubtitles.className="player-settings-section";
    globalSubtitles.id="globalSubtitleSettings";
    const subtitleHeading=document.createElement("strong");subtitleHeading.textContent="Default text subtitles";
    const subtitleLabel=document.createElement("label");subtitleLabel.htmlFor="defaultSubtitleLanguage";subtitleLabel.textContent="Preferred text subtitle language";
    const subtitleChoice=document.createElement("select");subtitleChoice.id="defaultSubtitleLanguage";
    for(const [value,label] of [["remembered","Remembered track"],["off","Subtitles off"],["en","English"],["ru","Russian"],["ar","Arabic"]]){
      const option=document.createElement("option");option.value=value;option.textContent=label;subtitleChoice.append(option);
    }
    const subtitleNote=document.createElement("p");subtitleNote.className="helper";
    subtitleNote.textContent="Applies to matching text tracks. Per-file embedded subtitle choices are preserved.";
    const syncSubtitleDefault=()=>{
      const pref=state.subtitlePreference;
      subtitleChoice.value=pref.mode!=="track"?"off":!pref.label&&["en","ru","ar"].includes(normalizeSubtitleLanguage(pref.language))?normalizeSubtitleLanguage(pref.language):"remembered";
      subtitleChoice.options[0].disabled=subtitleChoice.value!=="remembered";
    };
    subtitleChoice.addEventListener("change",()=>{
      if(subtitleChoice.value==="remembered")return;
      state.subtitlePreference=subtitleChoice.value==="off"?{mode:"off"}:{mode:"track",label:"",language:subtitleChoice.value};
      write(store.subtitlePreference,state.subtitlePreference);syncSubtitleDefault();
      if(!sharedSettingsEditing&&current()&&!state.stopped)applySubtitlePreference();
    });
    globalSubtitles.append(subtitleHeading,subtitleLabel,subtitleChoice,subtitleNote);panel.append(globalSubtitles);
    syncSubtitleDefault();
    const buttonSoundSection=document.createElement("section");buttonSoundSection.className="player-settings-section";buttonSoundSection.id="buttonSoundSettings";
    const soundLabel=document.createElement("label"),soundInput=document.createElement("input");soundInput.type="checkbox";soundInput.id="buttonSoundEnabled";
    soundInput.checked=window.DKButtonSound?.enabled()!==false;
    const soundCaption=document.createElement("span");soundCaption.textContent="Button click sound";
    soundLabel.append(soundInput,soundCaption);buttonSoundSection.append(soundLabel);
    const toneLabel=document.createElement("label"),toneSelect=document.createElement("select");toneLabel.textContent="Interface sound ";toneSelect.id="buttonSoundTone";
    for(const [value,label] of [["chime","Startup chime (third note)"],["flashlight","Original flashlight click"]]){const option=document.createElement("option");option.value=value;option.textContent=label;toneSelect.append(option);}
    toneSelect.value=window.DKButtonSound?.tone()||"chime";toneLabel.append(toneSelect);buttonSoundSection.append(toneLabel);panel.append(buttonSoundSection);
    toneSelect.addEventListener("change",()=>{window.DKButtonSound?.setTone(toneSelect.value);window.DKButtonSound?.preview();});
    soundInput.addEventListener("change",()=>window.DKButtonSound?.set(soundInput.checked));
    const allowedSections=()=>[
      buttonSoundSection,
      byId("cinematicAutoHideSettings"),
      byId("playbackFormat")?.closest(".player-settings-section"),
      byId("segmentSkipSettings"),
      globalSubtitles,
      byId("pictureEnhancements"),
      byId("picture-fit")?.closest(".player-settings-section"),
      byId("deinterlaceMode")?.closest(".player-settings-section"),
      byId("smoothingMode")?.closest(".player-settings-section"),
      byId("hdrToneMapping")?.closest(".player-settings-section"),
      byId("videoRestoration")?.closest(".player-settings-section"),
      byId("spatialVideoMode")?.closest(".player-settings-section"),
      byId("audioEnhancementsEnabled")?.closest(".player-settings-section")
    ].filter(Boolean);
    // Window actions from the old Picture context menu belong here too.
    // They are local player actions, not global Library preferences.
    const pictureDisplay=document.createElement("section");
    pictureDisplay.className="player-settings-section dk-picture-settings";
    pictureDisplay.id="pictureDisplayActions";
    const displayTitle=document.createElement("strong");
    displayTitle.textContent="Display mode";
    const fullAction=document.createElement("button"),pipAction=document.createElement("button");
    fullAction.type=pipAction.type="button";fullAction.className=pipAction.className="btn small";
    const syncDisplayActions=()=>{
      fullAction.textContent=isFullscreen()?"Exit fullscreen":"Fullscreen";
      pipAction.textContent="Picture in picture";
      pipAction.disabled=byId("pip").hidden||byId("pip").disabled;
      window.DKLocale?.apply();
    };
    fullAction.addEventListener("click",()=>{settingsDetails.open=false;void toggleFullscreen();});
    pipAction.addEventListener("click",()=>{settingsDetails.open=false;byId("pip").click();});
    pictureDisplay.append(displayTitle,fullAction,pipAction);if(!window.DKLibraryBridge?.internalPages)panel.append(pictureDisplay);
    settingsDetails.addEventListener("toggle",()=>{if(settingsDetails.open)syncDisplayActions();});
    document.addEventListener("fullscreenchange",syncDisplayActions);
    syncDisplayActions();
    panel.append(createHotkeySettings());
    const categoryFor=section=>section.id==="cinematicAutoHideSettings"?"playback":section.id==="dkHotkeySettings"?"general":section.id==="voiceoverSettings"?"audio":section.id==="networkSettings"?"network":section.id==="dvdSettings"?"disc":section===globalSubtitles||section.classList.contains("dk-translation")||section.contains(byId("subtitleTrackSelect"))?"subtitles":section.classList.contains("dk-audio-settings")?"audio":section.contains(byId("playbackFormat"))?"playback":section.classList.contains("dk-picture-settings")?"picture":"general";
    const categories=[["playback","Playback"],["picture","Picture Settings"],["audio","Audio"],["subtitles","Subtitles"],["general","General"],["tools","Tools"],["disc","DVD & Disc"],["network","Network"]];
    const toolSubcategories=new Set(["disc","network"]);
    const nav=document.createElement("div");nav.className="dk-settings-category-nav";
    const heading=document.createElement("strong");heading.textContent="Settings";nav.append(heading);
    const sections=Array.from(panel.querySelectorAll(":scope > .player-settings-section"));
    let selectedCategory=null;
    const chooseCategory=category=>{
      selectedCategory=category;
      for(const section of sections)section.hidden=categoryFor(section)!==category;
      for(const button of nav.querySelectorAll("button[data-category]"))button.hidden=category==="tools"?!toolSubcategories.has(button.dataset.category):!!category||toolSubcategories.has(button.dataset.category);
      back.hidden=!category;back.textContent=toolSubcategories.has(category)?streamSay("Back to Tools","Назад к инструментам"):"Back to settings";heading.textContent=categories.find(([id])=>id===category)?.[1]||"Settings";
      panel.scrollTop=0;window.DKLocale?.apply();
      panel.dispatchEvent(new Event("dk-settings-layout"));
    };
    openPictureAdjustments=()=>{
      if(!current()||current().audio||state.stopped)return;
      chooseCategory("picture");
      settingsDetails.open=true;
      keepControlsVisible();
      // Wait until the existing popover has entered the top layer.
      requestAnimationFrame(()=>{if(settingsDetails.open)byId("picturePreset")?.focus({preventScroll:true});});
    };
    const back=document.createElement("button");back.type="button";back.className="btn small";back.textContent="Back to settings";back.addEventListener("click",()=>chooseCategory(toolSubcategories.has(selectedCategory)?"tools":null));nav.append(back);
    for(const [id,label] of categories){if(id!=="tools"&&!sections.some(section=>categoryFor(section)===id))continue;const button=document.createElement("button");button.type="button";button.className="btn";button.dataset.category=id;button.textContent=label;button.addEventListener("click",()=>chooseCategory(id));nav.append(button);}
    byId("closePlayerSettings")?.after(nav);chooseCategory(null);
    settingsDetails.addEventListener("toggle",()=>{if(!settingsDetails.open)chooseCategory(null);});
    const controlMap=new Map();
    const exclude=new Set(["rate","nativeExportVideo"]);
    let sequence=0;
    const controlId=node=>{
      if(!node.dataset.sharedSetting)node.dataset.sharedSetting="shared-"+(++sequence);
      controlMap.set(node.dataset.sharedSetting,node);return node.dataset.sharedSetting;
    };
    const available=node=>!exclude.has(node.id)&&!node.closest("[data-media-only]")&&!(node.id==="picture-geometry-x"||node.id==="picture-geometry-y");
    const snapshot=()=>{
      syncSubtitleDefault();soundInput.checked=window.DKButtonSound?.enabled()!==false;toneSelect.value=window.DKButtonSound?.tone()||"chime";controlMap.clear();beginDefaultPicture?.();
      try{return allowedSections().map(section=>{
        const clone=section.cloneNode(true);window.DKLocale?.restoreClone(section,clone);clone.hidden=false;clone.dataset.settingsCategory=categoryFor(section);
        const live=Array.from(section.querySelectorAll("input,select,button"));
        const copies=Array.from(clone.querySelectorAll("input,select,button"));
        live.forEach((node,i)=>{
          const copy=copies[i];
          if(!available(node)){
            if(node.id==="picture-geometry-x"||node.id==="picture-geometry-y")copy.closest(".dk-picture-adjustment")?.remove();
            else {clone.querySelector('label[for="'+node.id+'"]')?.remove();copy.remove();}
            return;
          }
          copy.dataset.sharedSetting=controlId(node);
          if(node.tagName==="SELECT"){
            Array.from(copy.options).forEach((option,j)=>{
              option.toggleAttribute("selected",node.options[j].selected);
            });
          }else if(node.tagName==="INPUT"){
            if(node.type==="checkbox")copy.toggleAttribute("checked",node.checked);
            else copy.setAttribute("value",node.value);
          }
          copy.toggleAttribute("disabled",node.disabled);
        });
        clone.querySelectorAll(".dk-picture-profile-actions").forEach(node=>node.remove());
        return clone.outerHTML;
      });}finally{endDefaultPicture?.();}
    };
    window.DKSharedSettings=Object.freeze({snapshot,change:(id,action,value)=>{
      const node=controlMap.get(id);
      if(!node||node.disabled||!node.isConnected||!available(node))throw Error("Shared setting unavailable");
      sharedSettingsEditing=true;
      const pictureChange=byId("pictureEnhancements")?.contains(node);if(pictureChange)beginDefaultPicture?.();
      try{
        if(action==="click"&&node.tagName==="BUTTON"){node.click();}
        else if(action==="change"&&(node.tagName==="SELECT"||node.tagName==="INPUT")){
          if(node.type==="checkbox"){if(typeof value!=="boolean")throw Error("Invalid setting");node.checked=value;}
          else if(node.tagName==="SELECT"){
            if(!Array.from(node.options).some(o=>o.value===value&&!o.disabled))throw Error("Invalid option");
            node.value=value;
          }else if(node.type==="range"){
            const n=Number(value);if(!Number.isFinite(n)||n<Number(node.min)||n>Number(node.max))throw Error("Invalid range");
            node.value=String(n);node.dispatchEvent(new Event("input",{bubbles:true}));
          }else throw Error("Unsupported setting");
          node.dispatchEvent(new Event("change",{bubbles:true}));
        }else throw Error("Unsupported setting action");
      }finally{sharedSettingsEditing=false;if(pictureChange)endDefaultPicture?.();}
      return snapshot();
    }});
  }




  // Extension-created interfaces are separate nonmodal windows inside the
  // existing Player. No new media element or browser window is needed.
  const luaDialogViews=new Map();
  let luaDialogPolling=false,luaDialogTimer=null;
  const refreshLuaDialogs=async()=>{
    if(luaDialogPolling||!window.DKLibraryBridge?.luaExtension)return;
    luaDialogPolling=true;
    try{
      const report=await window.DKLibraryBridge.luaExtension("status");
      renderLuaDialogs(report);
    }catch(_){}finally{luaDialogPolling=false;}
  };
  const renderLuaDialogs=report=>{
    const live=new Set();
    for(const extension of report.extensions||[])for(const data of extension.dialogs||[]){
      if(!data.visible)continue;
      const key=extension.id+":"+data.id;live.add(key);
      let view=luaDialogViews.get(key);
      if(!view){
        const dialog=document.createElement("dialog");dialog.className="dialog dk-lua-dialog";
        dialog.style.cssText="position:fixed;inset:12% auto auto 8%;margin:0;max-width:84vw;max-height:78vh;overflow:auto;z-index:500;";
        const title=document.createElement("h2"),grid=document.createElement("div"),close=document.createElement("button");
        grid.style.cssText="display:grid;gap:8px;align-items:center;margin-block:12px;";
        close.type="button";close.className="btn";close.textContent=streamSay("Close","Закрыть");
        dialog.append(title,grid,close);document.body.append(dialog);
        view={dialog,title,grid,close,widgets:new Map(),busy:false,signature:"",pending:false};luaDialogViews.set(key,view);
        const collect=()=>[...view.widgets.values()].flatMap(({model,node})=>{
          if(["text","password"].includes(model.kind))return [{id:model.id,value:node.value}];
          if(model.kind==="checkbox")return [{id:model.id,value:node.checked}];
          if(model.kind==="dropdown")return node.selectedIndex<0?[]:[{id:model.id,value:Number(node.value)}];
          if(model.kind==="list")return [{id:model.id,value:[...node.selectedOptions].map(o=>Number(o.value))}];
          return [];
        });
        view.chain=Promise.resolve();
        view.send=(kind,widgetId)=>{
          if(view.busy)return;
          const values=collect();
          view.pending=true;view.queued=(view.queued||0)+1;
          view.chain=view.chain.catch(()=>{}).then(async()=>{
            if(!view.dialog.isConnected)return;
            const result=await window.DKLibraryBridge.luaExtension("dialog-event",{extensionId:extension.id,dialogId:data.id,kind,widgetId,values});
            renderLuaDialogs(result);
          }).catch(error=>status(String(error.message||error),false,true)).finally(()=>{
            view.queued--;view.pending=view.queued>0;
          });
          return view.chain;
        };
        close.onclick=()=>void view.send("close");
        dialog.addEventListener("cancel",event=>{event.preventDefault();void view.send("close");});
        dialog.show();
      }
      view.title.textContent=data.title;view.busy=extension.busy;view.close.disabled=extension.busy;
      const structure=JSON.stringify(data.widgets.map(w=>[w.id,w.kind,w.visible,w.col,w.row,w.colspan,w.rowspan,w.width,w.height]));
      if(view.signature!==structure){
        view.signature=structure;view.grid.replaceChildren();view.widgets.clear();
        for(const w of data.widgets){
          if(!w.visible)continue;
          let node,outer;
          if(w.kind==="label"){node=document.createElement("span");outer=node;}
          else if(w.kind==="html"){node=document.createElement("iframe");node.setAttribute("sandbox","");node.style.cssText="width:100%;min-height:100px;border:0;background:white";node.title=streamSay("Extension content","Содержимое расширения");outer=node;}
          else if(w.kind==="image"){node=document.createElement("img");node.style.cssText="max-width:100%;max-height:60vh;object-fit:contain";node.alt="";outer=node;}
          else if(w.kind==="spinner"){node=document.createElement("span");node.style.cssText="display:block;width:24px;height:24px;border:3px solid #8da3be;border-top-color:#fff;border-radius:50%;";node.setAttribute("role","status");node.setAttribute("aria-label",streamSay("Working","Выполняется"));outer=node;}
          else if(w.kind==="button"){node=document.createElement("button");node.type="button";node.className="btn";node.onclick=()=>void view.send("click",w.id);outer=node;}
          else if(w.kind==="checkbox"){outer=document.createElement("label");node=document.createElement("input");node.type="checkbox";const text=document.createElement("span");outer.append(node,text);}
          else if(w.kind==="dropdown"||w.kind==="list"){node=document.createElement("select");node.multiple=w.kind==="list";if(node.multiple)node.size=5;outer=node;}
          else{node=document.createElement("input");node.type=w.kind==="password"?"password":"text";outer=node;}
          if(w.col||w.colspan)outer.style.gridColumn=(w.col||"auto")+" / span "+(w.colspan||1);
          if(w.row||w.rowspan)outer.style.gridRow=(w.row||"auto")+" / span "+(w.rowspan||1);
          if(w.width)outer.style.minWidth=w.width+"px";if(w.height)outer.style.minHeight=w.height+"px";
          node.addEventListener("change",()=>void view.send("change",w.id));
          view.grid.append(outer);view.widgets.set(w.id,{node,outer,model:w,optionsKey:null});
        }
      }
      for(const w of data.widgets){
        const entry=view.widgets.get(w.id);if(!entry)continue;
        const {node,outer}=entry;entry.model=w;node.disabled=extension.busy||!w.enabled;
        if(w.kind==="label"||w.kind==="button")node.textContent=w.text;
        else if(w.kind==="html"){if(entry.html!==w.text){entry.html=w.text;node.srcdoc="<meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline'\"><style>body{font:14px sans-serif;overflow-wrap:anywhere}</style>"+w.text;}}
        else if(w.kind==="image"){if(entry.image!==w.image){entry.image=w.image;if(w.image)node.src=w.image;else node.removeAttribute("src");}}
        else if(w.kind==="spinner"){const k=String(w.spinning)+":"+w.animationRevision+":"+w.loops;if(entry.spin!==k){entry.spin=k;entry.animation?.cancel();node.style.visibility=w.spinning?"visible":"hidden";if(w.spinning)entry.animation=node.animate([{transform:"rotate(0deg)"},{transform:"rotate(360deg)"}],{duration:850,iterations:w.loops>0?w.loops:Infinity});}}
        else if(w.kind==="checkbox"){outer.lastChild.textContent=w.text;if(document.activeElement!==node&&!view.pending)node.checked=w.checked;}
        else if(["text","password"].includes(w.kind)){if(document.activeElement!==node&&!view.pending)node.value=w.text;}
        else{
          const k=JSON.stringify(w.options);
          if(entry.optionsKey!==k){entry.optionsKey=k;node.replaceChildren();for(const option of w.options){const o=document.createElement("option");o.value=String(option.value);o.textContent=option.label;node.append(o);}}
          if(document.activeElement!==node&&!view.pending){
            if(w.kind==="dropdown")node.value=w.value===null?"":String(w.value);
            else for(const o of node.options)o.selected=w.selection.includes(Number(o.value));
          }
        }
      }
    }
    for(const [key,view] of luaDialogViews)if(!live.has(key)){view.dialog.close();view.dialog.remove();luaDialogViews.delete(key);}
    if((report.extensions||[]).length&&!luaDialogTimer)luaDialogTimer=setInterval(()=>void refreshLuaDialogs(),500);
    else if(!(report.extensions||[]).length&&luaDialogTimer){clearInterval(luaDialogTimer);luaDialogTimer=null;}
  };


  const openForeignAddons=()=>window.DKOpenForeignAddons?.(async(url,name)=>{
    const grant=await window.DKLibraryBridge.networkGrant(null,url);
    const item={kind:"network",networkToken:grant.token,networkSource:Object.freeze({networkToken:grant.token}),key:"network:"+grant.token,name:String(name||"Network media"),audio:false,src:grant.src,networkTransport:grant.transport||"http",embeddedSubtitles:[],embeddedAudio:[],embeddedVideo:[],chapters:[],mkvInspection:"not-mkv"};
    const index=state.current<0?state.queue.length:state.current+1;
    state.queue.splice(index,0,item);load(index,true);
  });
  const openVlcExtension=()=>{
    if(byId("dkVlcExtensionDialog"))return;
    const bridge=window.DKLibraryBridge,t=(en,ru)=>streamSay(en,ru),dialog=document.createElement("dialog");
    dialog.id="dkVlcExtensionDialog";dialog.className="dialog";
    const title=document.createElement("h2");title.textContent=t("VLC extensions","Расширения VLC");
    const help=document.createElement("p");help.textContent=t("Extensions run as your Linux user in a separate Lua process. Only start extensions you trust.","Расширения запускаются от имени вашего пользователя Linux в отдельном процессе Lua. Запускайте только доверенные расширения.");
    const picker=document.createElement("input");picker.type="file";picker.accept=".lua";picker.setAttribute("aria-label",t("Choose Lua extension","Выбрать расширение Lua"));
    const folderPicker=document.createElement("input");folderPicker.type="file";folderPicker.webkitdirectory=true;folderPicker.multiple=true;folderPicker.hidden=true;
    const entryPicker=document.createElement("select");entryPicker.hidden=true;entryPicker.setAttribute("aria-label","Lua package entry script");
    const info=document.createElement("p");info.setAttribute("role","status");
    const list=document.createElement("div");list.className="inline-buttons";
    const row=document.createElement("div");row.className="inline-buttons";
    const button=(parent,en,ru)=>{const b=document.createElement("button");b.type="button";b.className="btn";b.textContent=t(en,ru);parent.append(b);return b;};
    const install=button(row,"Install extension","Установить расширение"),start=button(row,"Run once","Запустить один раз"),close=button(row,"Close","Закрыть");
    const chooseFolder=button(row,"Choose extension folder…","Выбрать папку расширения…");
    const packageNote=document.createElement("p");packageNote.className="helper";packageNote.textContent="Optional: import a folder of Lua source modules, then choose its entry script. Other resources are not copied.";
    install.classList.add("primary");install.disabled=start.disabled=true;
    dialog.append(title,help,picker,folderPicker,entryPicker,packageNote,info,row,list);document.body.append(dialog);
    let selected=null,packageFiles=null,pending=false,epoch=0,signature="";
    const render=report=>{
      if(!dialog.isConnected)return;
      install.disabled=start.disabled=pending||!selected;
      picker.disabled=chooseFolder.disabled=entryPicker.disabled=pending;
      const extensions=report.extensions||[],installed=report.installed||[];
      renderLuaDialogs(report);
      info.textContent=report.error||t("Installed: ","Установлено: ")+installed.length+" · "+t("Active: ","Активно: ")+extensions.length;
      const key=JSON.stringify([installed,extensions]);
      if(key!==signature){signature=key;list.replaceChildren();
        const installedTitle=document.createElement("h3");installedTitle.textContent=t("Installed extensions","Установленные расширения");list.append(installedTitle);
        for(const entry of installed){
          const section=document.createElement("section"),label=document.createElement("p");label.textContent=entry.name+(entry.moduleCount>1?" · "+entry.moduleCount+" Lua files":"")+(entry.invalid?" · "+t("Invalid record","Повреждённая запись"):"");section.append(label);list.append(section);
          const launch=button(section,"Start","Запустить"),remove=button(section,"Remove","Удалить");
          launch.disabled=Boolean(entry.invalid)||extensions.some(e=>e.installedId===entry.id);launch.onclick=()=>void action("start-installed",{installedId:entry.id});
          remove.disabled=extensions.some(e=>e.installedId===entry.id);remove.onclick=()=>void action("remove-installed",{installedId:entry.id});
        }
        const activeTitle=document.createElement("h3");activeTitle.textContent=t("Active extensions","Активные расширения");list.append(activeTitle);
        for(const extension of extensions){
          const section=document.createElement("section"),label=document.createElement("p");
          label.textContent=[extension.title,extension.author,extension.version,extension.busy?t("Running…","Выполняется…"):t("Active","Активно"),extension.message].filter(Boolean).join(" · ");
          section.append(label);list.append(section);
          const stop=button(section,"Stop extension","Остановить расширение");
          stop.onclick=()=>void action("stop",{extensionId:extension.id});
          for(const item of extension.menu||[]){const b=document.createElement("button");b.type="button";b.className="btn";b.textContent=item.label;b.disabled=extension.busy;b.onclick=()=>void action("invoke",{extensionId:extension.id,id:item.id});section.append(b);}
        }
      }
    };
    const refresh=async()=>{if(pending||!dialog.isConnected)return;try{render(await bridge.luaExtension("status"));}catch(_){info.textContent=t("Extension runtime unavailable","Среда выполнения расширений недоступна");}};
    const action=async(name,data=null)=>{
      if(pending)return;pending=true;install.disabled=start.disabled=true;
      try{const report=await bridge.luaExtension(name,data);if(name==="install"){selected=null;packageFiles=null;picker.value="";folderPicker.value="";entryPicker.hidden=true;entryPicker.replaceChildren();}pending=false;render(report);}
      catch(e){pending=false;install.disabled=start.disabled=!selected;info.textContent=String(e.message||e);}
      finally{pending=false;}
    };
    picker.onchange=async()=>{const ticket=++epoch;selected=null;packageFiles=null;entryPicker.hidden=true;entryPicker.replaceChildren();folderPicker.value="";install.disabled=start.disabled=true;const file=picker.files?.[0];if(!file)return;
      try{const source=await file.text();if(ticket!==epoch||!dialog.isConnected)return;selected={name:file.name,source};void refresh();}
      catch(_){info.textContent=t("Could not read extension","Не удалось прочитать расширение");}
    };
    const selectPackageEntry=()=>{const entry=packageFiles?.find(file=>file.path===entryPicker.value);selected=entry?{name:entry.path.split("/").pop(),source:entry.source,package:{entry:entry.path,files:packageFiles}}:null;install.disabled=start.disabled=!selected;};
    entryPicker.onchange=selectPackageEntry;
    chooseFolder.onclick=()=>{if(!pending){folderPicker.value="";folderPicker.click();}};
    folderPicker.onchange=async()=>{
      const ticket=++epoch;selected=null;packageFiles=null;picker.value="";entryPicker.hidden=true;entryPicker.replaceChildren();install.disabled=start.disabled=true;
      const rows=Array.from(folderPicker.files||[]).filter(file=>/\.lua$/i.test(file.name));if(!rows.length){info.textContent="No Lua source files found.";return;}
      try{
        if(rows.length>512||rows.some(file=>file.size>2*1024*1024)||rows.reduce((sum,file)=>sum+file.size,0)>8*1024*1024)throw Error("Lua package is too large");
        const files=await Promise.all(rows.map(async file=>({path:file.webkitRelativePath.split("/").slice(1).join("/"),source:await file.text()})));
        if(ticket!==epoch||!dialog.isConnected)return;
        if(files.some(file=>!file.path))throw Error("Folder paths unavailable");
        packageFiles=files.sort((a,b)=>a.path.localeCompare(b.path));
        for(const file of packageFiles){const option=document.createElement("option");option.value=file.path;option.textContent=file.path;entryPicker.append(option);}
        const suggested=packageFiles.find(file=>/^main\.lua$/i.test(file.path))||packageFiles.find(file=>!file.path.includes("/"))||packageFiles[0];entryPicker.value=suggested.path;entryPicker.hidden=false;selectPackageEntry();info.textContent="Choose the entry script, then install or run once.";
      }catch(error){if(ticket===epoch&&dialog.isConnected)info.textContent=String(error.message||error);}
    };
    install.onclick=()=>{if(selected)void action("install",selected);};
    start.onclick=()=>{if(selected)void action("start",selected);};
    close.onclick=()=>dialog.close();
    const timer=setInterval(()=>void refresh(),700);
    dialog.addEventListener("close",()=>{epoch++;clearInterval(timer);dialog.remove();},{once:true});
    dialog.show();void refresh();
  };

  // Bounded, local playback command scripts. Never evaluate source as JS.
  // Versioned, declarative playback scripts: never eval imported content.
  const parsePlaybackScript=(source)=>{
    if(typeof source!=="string"||source.length>4096)throw new Error("0");
    const commands=[],aliases={volume:"volume","громкость":"volume",speed:"speed","скорость":"speed",wait:"wait","ждать":"wait",seek:"seek","переход":"seek",play:"play","воспроизвести":"play",pause:"pause","пауза":"pause",mute:"mute",unmute:"unmute","volume-up":"volume-up","volume-down":"volume-down"};
    let waitTotal=0;
    for(const [index,raw] of source.replace(/^\uFEFF/,"").split(/\r?\n/).entries()){
      const line=raw.trim();if(!line||line.startsWith("#"))continue;
      const parts=line.toLowerCase().split(/\s+/),op=Object.hasOwn(aliases,parts[0])?aliases[parts[0]]:null;
      const n=parts.length===2&&/^\d+(?:\.\d+)?$/.test(parts[1])?Number(parts[1]):NaN;
      const valid=["play","pause","mute","unmute"].includes(op)?parts.length===1:op==="volume"?Number.isInteger(n)&&n>=0&&n<=200:op==="volume-up"||op==="volume-down"?Number.isInteger(n)&&n>=1&&n<=200:op==="speed"?[.25,.5,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3].includes(n):op==="wait"?n>=.1&&n<=30:op==="seek"?Number.isFinite(n)&&n>=0&&n<=864000:false;
      if(!valid||commands.length>=40)throw new Error(String(index+1));
      if(op==="wait"){waitTotal+=n;if(waitTotal>120)throw new Error(String(index+1));}
      if(commands.some(c=>c.op==="seek"))throw new Error(String(index+1));
      commands.push({op,n,line:index+1});
    }
    if(!commands.length)throw new Error("0");
    return commands;
  };
  const scriptName=value=>typeof value==="string"?value.trim().slice(0,80):"";
  const validateScriptProfile=(row)=>{
    if(!row||typeof row!=="object"||!scriptName(row.name)||typeof row.source!=="string")throw Error("Invalid script profile");
    parsePlaybackScript(row.source);return {name:scriptName(row.name),source:row.source};
  };
  const readScriptImport=raw=>{
    if(typeof raw!=="string"||raw.length>32768)throw Error("Invalid script file");
    const text=raw.replace(/^\uFEFF/,"").trim();
    if(text.startsWith("{")){
      const data=JSON.parse(text);
      if(data.format!=="dk-kinehall-playback-script"||data.version!==1)throw Error("Unsupported script version");
      return validateScriptProfile(data);
    }
    return validateScriptProfile({name:"Imported script",source:text});
  };
  const encodeScriptProfile=row=>JSON.stringify({format:"dk-kinehall-playback-script",version:1,...validateScriptProfile(row)},null,2)+"\n";
  const normalizeScriptProfiles=value=>{
    if(!Array.isArray(value))return [];
    const rows=[];
    for(const entry of value.slice(0,50)){
      try{const row=validateScriptProfile(entry);if(!rows.some(p=>p.name===row.name))rows.push(row);}catch(_){}
    }
    return rows;
  };
  let playbackScriptPanel=null;
  const openPlaybackScript=()=>{
    if(document.querySelector("dialog[open]")||current()?.kind!=="file"||isStream(current())||state.stopped)return;
    if(playbackScriptPanel?.isConnected){playbackScriptPanel.scrollIntoView({block:"nearest"});return;}
    const item=current(),epoch=item.playbackEpoch,t=streamSay;
    const panel=document.createElement("section");panel.className="playback-settings-panel dk-inline-settings-panel dk-playback-script-panel";panel.id="dkPlaybackScript";
    playbackScriptPanel=panel;
    panel.setAttribute("aria-label",t("Playback script","Сценарий воспроизведения"));
    const form=document.createElement("form"),heading=document.createElement("strong"),help=document.createElement("p"),area=document.createElement("textarea"),feedback=document.createElement("p"),row=document.createElement("div"),profiles=document.createElement("select"),name=document.createElement("input"),picker=document.createElement("input");
    heading.textContent=t("Playback script","Сценарий воспроизведения");
    help.className="helper";help.textContent=t("One command per line: volume 0–200, volume-up / volume-down 1–200, mute, unmute, speed 0.25/0.5/0.75/0.9/1/1.1/1.25/1.5/1.75/2/2.5/3, play, pause, wait 0.1–30 seconds, seek seconds (last command only). # begins a comment. Maximum 40 commands and 120 seconds of waiting. Imported scripts never run automatically.","Одна команда на строку: громкость 0–200, скорость 0.5/0.75/1/1.25/1.5/2, воспроизвести, пауза, ждать 0.1–30 секунд, переход в секундах (только последняя команда). # начинает комментарий. Не более 40 команд и 120 секунд ожидания. Импортированные сценарии не запускаются автоматически.");
    area.rows=8;area.maxLength=4096;area.spellcheck=false;area.style.width="100%";area.setAttribute("aria-label",heading.textContent);
    const scoped=k=>window.DKProfile?.key(k)||k,key=scoped("dk.playbackScript.v1."+(document.documentElement.lang==="ru"?"ru":"en")),profileKey=scoped("dk.playbackScript.profiles.v1");
    try{area.value=localStorage.getItem(key)||"";}catch(_){}
    if(!area.value)area.value=t("volume 100\nspeed 1\nplay","громкость 100\nскорость 1\nвоспроизвести");
    let saved=normalizeScriptProfiles(read(profileKey,[])),running=false,controller=null,closed=false,importEpoch=0;
    name.type="text";name.maxLength=80;name.placeholder=t("Script name","Название сценария");name.setAttribute("aria-label",name.placeholder);
    profiles.setAttribute("aria-label",t("Saved scripts","Сохранённые сценарии"));
    picker.type="file";picker.accept=".json,.txt,.dkscript";picker.hidden=true;
    feedback.className="helper";feedback.setAttribute("role","status");row.className="inline-buttons";
    const button=(label,type="button")=>{const b=document.createElement("button");b.type=type;b.className="btn";b.textContent=label;row.append(b);return b;};
    const check=button("Validate script"),run=button(t("Run","Запустить"),"submit"),cancel=button(t("Stop script","Остановить сценарий")),save=button(t("Save script","Сохранить сценарий")),remove=button(t("Delete saved script","Удалить сохранённый сценарий")),importButton=button(t("Import script","Импорт сценария")),exportButton=button(t("Export script","Экспорт сценария")),close=button(t("Close","Закрыть"));
    run.classList.add("primary");cancel.disabled=true;
    const refreshProfiles=selected=>{
      profiles.replaceChildren();const empty=document.createElement("option");empty.value="";empty.textContent=t("Saved scripts","Сохранённые сценарии");profiles.append(empty);
      saved.forEach((p,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=p.name;profiles.append(o);});
      const i=saved.findIndex(p=>p.name===selected);profiles.value=i<0?"":String(i);
      remove.disabled=running||profiles.value==="";
    };
    refreshProfiles("");
    const valid=()=>!closed&&panel.isConnected&&current()===item&&item.playbackEpoch===epoch&&!state.stopped;
    const parse=()=>{try{return parsePlaybackScript(area.value);}catch(e){feedback.textContent=e.message==="0"?t("Enter a valid nonempty script.","Введите допустимый непустой сценарий."):t("Invalid command on line ","Недопустимая команда в строке ")+e.message;return null;}};
    check.onclick=()=>{const commands=parse();if(!commands)return;const seek=commands.find(c=>c.op==="seek");if(!valid()||seek&&(!canJumpToTime()||seek.n>=playbackDuration())){feedback.textContent="The current media or requested seek is unavailable.";return;}feedback.textContent="Valid: "+commands.length+" commands, "+commands.filter(c=>c.op==="wait").reduce((n,c)=>n+c.n,0).toFixed(1)+" seconds of scripted waiting. Nothing executed.";};
    const updateBusy=value=>{running=value;for(const b of [check,run,save,profiles,name,area,importButton,exportButton])b.disabled=value;cancel.disabled=!value;remove.disabled=value||profiles.value==="";};
    const persist=next=>{try{localStorage.setItem(profileKey,JSON.stringify(next));saved=next;return true;}catch(_){feedback.textContent=t("Unable to save.","Не удалось сохранить.");return false;}};
    profiles.addEventListener("change",()=>{if(running)return;remove.disabled=profiles.value==="";if(profiles.value==="")return;const p=saved[Number(profiles.value)];if(p){name.value=p.name;area.value=p.source;feedback.textContent="";}});
    save.addEventListener("click",()=>{
      if(running||!parse())return;
      const label=scriptName(name.value)||t("My script","Мой сценарий");
      const p={name:label,source:area.value},next=saved.slice(),i=next.findIndex(r=>r.name===label);
      if(i<0&&next.length>=50){feedback.textContent=t("Delete a saved script before adding another.","Удалите сохранённый сценарий, прежде чем добавить новый.");return;}
      if(i<0)next.push(p);else next[i]=p;
      if(!persist(next))return;
      try{localStorage.setItem(key,area.value);}catch(_){}
      name.value=label;refreshProfiles(label);feedback.textContent=t("Saved locally.","Сохранено локально.");
    });
    remove.addEventListener("click",()=>{
      if(running||profiles.value==="")return;
      const index=Number(profiles.value),next=saved.filter((_,i)=>i!==index);
      if(!persist(next))return;
      refreshProfiles("");feedback.textContent=t("Saved script deleted. Editor contents retained.","Сохранённый сценарий удалён. Содержимое редактора сохранено.");
    });
    importButton.addEventListener("click",()=>{if(!running){picker.value="";picker.click();}});
    picker.addEventListener("change",async()=>{
      const file=picker.files?.[0],ticket=++importEpoch;if(!file||running)return;
      try{
        if(file.size>32768)throw Error("Script too large");
        const p=readScriptImport(await file.text());
        if(closed||running||ticket!==importEpoch)return;
        name.value=p.name==="Imported script"?t("Imported script","Импортированный сценарий"):p.name;area.value=p.source;refreshProfiles("");
        feedback.textContent=t("Imported. Review and press Run to execute.","Импорт завершён. Проверьте сценарий и нажмите «Запустить».");
      }catch(_){if(!closed&&ticket===importEpoch)feedback.textContent=t("Invalid or unsupported script file.","Недопустимый или неподдерживаемый файл сценария.");}
    });
    exportButton.addEventListener("click",()=>{
      if(running||!parse())return;
      try{
        const p={name:scriptName(name.value)||t("My script","Мой сценарий"),source:area.value};
        const url=URL.createObjectURL(new Blob([encodeScriptProfile(p)],{type:"application/json"}));
        const link=document.createElement("a");link.hidden=true;link.href=url;link.download=(p.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_")||"script")+".dkscript";
        document.body.append(link);try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
      }catch(_){feedback.textContent=t("Unable to export script.","Не удалось экспортировать сценарий.");}
    });
    cancel.addEventListener("click",()=>controller?.abort());
    const dispose=()=>{closed=true;clearInterval(mediaGuard);importEpoch++;controller?.abort();panel.remove();if(playbackScriptPanel===panel)playbackScriptPanel=null;revealControls();};
    const mediaGuard=setInterval(()=>{if(!panel.isConnected||!valid())dispose();},250);
    close.addEventListener("click",dispose);
    panel.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();event.stopImmediatePropagation();if(running)controller?.abort();else dispose();}});
    const wait=(ms,signal)=>new Promise(resolve=>{
      if(signal.aborted){resolve();return;}
      const done=()=>{clearTimeout(timer);signal.removeEventListener("abort",done);resolve();};
      const timer=setTimeout(done,ms);signal.addEventListener("abort",done,{once:true});
    });
    form.addEventListener("submit",async event=>{
      event.preventDefault();if(running)return;
      const commands=parse();if(!commands)return;
      if(!valid()){feedback.textContent=t("Media changed. Reopen the script editor for the current file.","Медиафайл изменился. Откройте редактор для текущего файла.");return;}
      const seek=commands.find(c=>c.op==="seek");
      if(seek&&(!canJumpToTime()||seek.n>=playbackDuration())){feedback.textContent=t("Seek is unavailable or outside this media.","Переход недоступен или находится за пределами медиа.");return;}
      const job=new AbortController();controller=job;importEpoch++;updateBusy(true);
      const active=()=>!job.signal.aborted&&valid();
      try{
        for(const [i,c] of commands.entries()){
          if(!active())throw Error("cancel");
          feedback.textContent=t("Running command ","Выполнение команды ")+(i+1)+"/"+commands.length;
          if(c.op==="volume")setVolume(c.n);
          else if(c.op==="volume-up"||c.op==="volume-down")setVolume(volumePercent+(c.op==="volume-up"?c.n:-c.n));
          else if(c.op==="mute"||c.op==="unmute"){if(userMuted!==(c.op==="mute"))byId("mute").click();}
          else if(c.op==="speed"){const control=byId("rate");control.value=String(c.n);control.dispatchEvent(new Event("change",{bubbles:true}));}
          else if(c.op==="play"){if(media.paused)playCurrent();}
          else if(c.op==="pause"){if(!media.paused)media.pause();}
          else if(c.op==="seek"){if(!canJumpToTime()||c.n>=playbackDuration())throw Error("seek");setPlaybackPosition(c.n);}
          else if(c.op==="wait"){
            const end=performance.now()+c.n*1000;
            while(active()&&performance.now()<end)await wait(Math.min(100,Math.max(1,end-performance.now())),job.signal);
          }
          if(c.op!=="seek"&&!active())throw Error("cancel");
        }
        feedback.textContent=t("Script commands dispatched.","Команды сценария отправлены.");
      }catch(_){feedback.textContent=t("Script stopped. Previous changes are retained.","Сценарий остановлен. Предыдущие изменения сохранены.");}
      finally{controller=null;if(!closed)updateBusy(false);}
    });
    form.append(heading,help,profiles,name,area,feedback,row,picker);panel.append(form);
    document.querySelector(".shell > main").before(panel);panel.scrollIntoView({block:"nearest"});area.focus({preventScroll:true});revealControls();
    window.DKLocale?.apply();
  };

  // Standalone application menu and toolbar are aliases of the real controls.
  // Keep one repeat/shuffle state and one dock layout.
  if(window.DKLibraryBridge?.internalPages){
    const menu=byId("dkApplicationMenu"),toolbarIds=["dkRepeatToggle","dkShuffleToggle"];
    for(const id of toolbarIds)byId(id).hidden=false;
    const click=id=>{const node=byId(id);if(node&&!node.disabled)node.click();};
    const categoryAvailable=id=>Boolean(byId("playerSettingsPanel")?.querySelector('[data-category="'+id+'"]'));
    let lastSettingsOrigin=null;
    const settings=(category,origin=null)=>{
      if(!settingsDetails)return;
      if(origin&&settingsDetails.open&&lastSettingsOrigin===origin){settingsDetails.open=false;lastSettingsOrigin=null;keepControlsVisible();return;}
      lastSettingsOrigin=origin;
      const panel=byId("playerSettingsPanel");
      const trigger=origin||menu.querySelector('.dk-app-menu-trigger[data-menu="settings"]');
      const visible=element=>element?.isConnected&&element.getBoundingClientRect().width>0&&element.getBoundingClientRect().height>0;
      const anchor=visible(trigger)?trigger:visible(byId("dkMetroMore"))?byId("dkMetroMore"):settingsDetails.querySelector("summary");
      panel?.dispatchEvent(new CustomEvent("dk-settings-anchor",{detail:anchor}));
      settingsDetails.open=true;
      const back=byId("playerSettingsPanel")?.querySelector(".dk-settings-category-nav > button:not([data-category])");
      for(let i=0;i<2&&back&&!back.hidden;i++)back.click();
      if(category)byId("playerSettingsPanel")?.querySelector('[data-category="'+category+'"]')?.click();
      keepControlsVisible();
    };
    byId("dkRepeatToggle").addEventListener("click",()=>click("loopQueue"));
    byId("dkShuffleToggle").addEventListener("click",()=>click("shuffleQueue"));
    updateOrderButtons();playerWindow?.layout();
    const hasMedia=()=>Boolean(current()&&!state.stopped);
    const enabled=id=>Boolean(byId(id)&&!byId(id).disabled);
    const canLayout=()=>Boolean(playerWindow&&byId("theaterMode")&&!byId("theaterMode").disabled);
    const setSpeed=value=>{const control=byId("rate");if(control){control.value=String(value);control.dispatchEvent(new Event("change",{bubbles:true}));}};
    const changeVideoWallpaper=async action=>{
      try{
        const result=await window.DKLibraryBridge.videoWallpaper(action);
        if(result?.reason==="cancelled")return;
        if(result?.reason==="session"){status(streamSay("Video wallpaper requires an X11 desktop session.","Для видеообоев требуется сеанс рабочего стола X11."),false,true);return;}
        if(result?.reason==="busy"){status(streamSay("Wallpaper is starting. Please try again.","Видеообои запускаются. Повторите попытку."));return;}
        if(result?.active){status(streamSay("Video wallpaper started.","Видеообои включены."));return;}
        if(action==="stop"){status(streamSay("Video wallpaper stopped.","Видеообои выключены."));return;}
        status(streamSay("Could not play the wallpaper video.","Не удалось воспроизвести видеообои."),false,true);
      }catch(_){status(streamSay("Video wallpaper is unavailable.","Видеообои недоступны."),false,true);}
    };
    const openStudioWorkspace=workspace=>{
      if(!window.DKLibraryBridge?.showLibrary)return;
      void window.DKLibraryBridge.showLibrary("studio-"+workspace).then(ok=>{
        if(!ok)status("Could not open Studio.");
      }).catch(()=>status("Could not open Studio."));
    };
    const entries=[
      ["Media",[
        ["Open files",()=>void openLocalFiles("open")],
        ["Choose folder",()=>click("selectFolder"),()=>enabled("selectFolder")],
        ["Import local playlist…",()=>click("addQueuePlaylist"),()=>enabled("addQueuePlaylist")],
        ["Save Up Next playlist…",()=>void saveLocalPlaylist(),()=>Boolean(window.DKLibraryBridge?.exportLocalPlaylist)&&state.queue.some(item=>item?.kind==="file"&&item.file&&!item.file.dvdToken)],
        ["Open optical disc…",()=>click("dkOpenDVD"),()=>enabled("dkOpenDVD")],
        ["Open network media…",()=>click("dkOpenNetwork"),()=>enabled("dkOpenNetwork")],
        ["Stream output",()=>click("dkStreamOutput"),()=>enabled("dkStreamOutput")],
        ["Playback devices",()=>click("dkPlaybackDevices"),()=>enabled("dkPlaybackDevices")]
      ]],
      ["Playback",[
        ["Play or pause",togglePlayback,()=>Boolean(current())],
        ["Stop",()=>click("stop"),hasMedia],
        ["Previous",()=>click("previous"),()=>enabled("previous")],
        ["Next",()=>click("next"),()=>enabled("next")],
        ["Back 10 seconds",()=>skipTen(-10),hasMedia],
        ["Forward 10 seconds",()=>skipTen(10),hasMedia],
        ...["short","medium","long"].flatMap(tier=>[["Back "+jumpSteps()[tier]+" seconds",()=>seekTier(tier,-1),seekTierAvailable],["Forward "+jumpSteps()[tier]+" seconds",()=>seekTier(tier,1),seekTierAvailable]]),
        ["Jump to Time",openJumpToTime,canJumpToTime],
        ["Scene bookmarks",openBookmarks,canBookmark],
        ["Media information",openMediaInfo,hasMedia],
        [streamSay("Playback script…","Сценарий воспроизведения…"),openPlaybackScript,()=>hasMedia()&&current()?.kind==="file"&&!isStream(current())],
        ["Edit A–B repeat…",openABEditor,canSetAB],
        ["Set loop start (A)",setABStart,canSetAB],
        ["Set loop end (B)",setABEnd,()=>canSetAB()&&validAB(current(),abLoop)],
        ["Clear A–B loop",()=>clearAB(true),()=>validAB(current(),abLoop)],
        ["Slower (0.75×)",()=>setSpeed(.75),hasMedia],
        ["Normal speed (1×)",()=>setSpeed(1),hasMedia],
        ["Faster (1.5×)",()=>setSpeed(1.5),hasMedia],
        ["Previous frame",()=>void stepFrame?.(-1),()=>hasMedia()&&!!stepFrame],
        ["Next frame",()=>void stepFrame?.(1),()=>hasMedia()&&!!stepFrame],
        ["Repeat",()=>click("loopQueue")],
        ["Shuffle",()=>click("shuffleQueue")]
      ]],
      ["Audio",[
        ["Audio settings",()=>settings("audio"),()=>categoryAvailable("audio")],
        ["Mute",()=>click("mute"),()=>enabled("mute")],
        ["Increase volume",()=>setVolume(volumePercent+5)],
        ["Decrease volume",()=>setVolume(volumePercent-5)]
      ]],
      ["Video",[
        ["Take video snapshot",()=>void takeVideoSnapshot(),canTakeSnapshot],
        ["Picture Settings",()=>settings("picture"),()=>categoryAvailable("picture")]
      ]],
      ["Subtitle",[
        ["Subtitles",()=>settings("subtitles"),()=>categoryAvailable("subtitles")],
        ["Toggle subtitles",()=>click("subtitleToggle"),()=>enabled("subtitleToggle")],
        ["Load subtitle file",()=>click("addSubtitles"),()=>enabled("addSubtitles")]
      ]],
      ["Studio",[
        ["Video Studio",()=>openStudioWorkspace("video")],
        ["Audio Studio",()=>openStudioWorkspace("audio")],
        ["Disc Studio",()=>openStudioWorkspace("disc")],
        ["Cover Designer",()=>openStudioWorkspace("cover")],
        ["Restoration Studio",()=>openStudioWorkspace("restore")],
        ["Trim Video",()=>openTrimVideo(),()=>!!window.DKLibraryBridge?.editMedia],
        ["Join Videos",()=>openJoinVideos(),()=>!!window.DKLibraryBridge?.editMedia],
        ["Convert Video",()=>openVideoConverter(),()=>!!window.DKLibraryBridge?.extractAudio],
        ["Extract Audio",()=>openAudioExtractor(),()=>!!window.DKLibraryBridge?.extractAudio],
        ["Record media",()=>openScreenRecorder(),()=>!!window.DKLibraryBridge?.screenRecordSources&&typeof MediaRecorder==="function"],
        ["Broadcast Diagnostics",()=>openBroadcastDiagnostics(),()=>!!window.DKLibraryBridge?.broadcastInspect]
      ]],
      ["View",[
        ["Fullscreen",()=>void toggleFullscreen()],
        ["Theatre Mode",()=>playerWindow?.toggleTheater(),canLayout],
        ["Float player",()=>click("floatPlayer"),()=>enabled("floatPlayer")],
        ["Picture in picture",()=>click("pip"),()=>enabled("pip")&&!byId("pip").hidden],
        [streamSay("Start video wallpaper…","Включить видеообои…"),()=>void changeVideoWallpaper("start"),()=>!!window.DKLibraryBridge?.videoWallpaper],
        [streamSay("Stop video wallpaper","Выключить видеообои"),()=>void changeVideoWallpaper("stop"),()=>!!window.DKLibraryBridge?.videoWallpaper],
        ["Reset player size",()=>playerWindow?.reset()]
      ]],
      ["Settings",[
        ["Playback",()=>settings("playback"),()=>categoryAvailable("playback")],
        ["Picture Settings",()=>settings("picture"),()=>categoryAvailable("picture")],
        ["Audio",()=>settings("audio"),()=>categoryAvailable("audio")],
        ["Subtitles",()=>settings("subtitles"),()=>categoryAvailable("subtitles")],
        ["General",()=>settings("general"),()=>categoryAvailable("general")],
        [streamSay("Server settings","Настройки сервера"),()=>void window.DKLibraryBridge.showLibrary("server")],
        ["Network settings",()=>settings("network"),()=>categoryAvailable("network")],
        ["DVD & Disc settings",()=>settings("disc"),()=>categoryAvailable("disc")],
        [streamSay("DK Add-ons Manager…","Менеджер дополнений ДК…"),openForeignAddons,()=>!!window.DKLibraryBridge?.luaExtension],
        [streamSay("VLC extensions…","Расширения VLC…"),openVlcExtension,()=>!!window.DKLibraryBridge?.luaExtension]
      ]]
    ];
    let active=null;const groups=[];
    const closeMenu=(focus=false)=>{
      if(!active)return;
      const previous=active;active=null;previous.panel.hidden=true;
      previous.trigger.setAttribute("aria-expanded","false");
      if(focus)previous.trigger.focus();
    };
    const openMenu=group=>{
      if(active===group){closeMenu(true);return;}
      closeMenu();active=group;
      group.refresh();group.panel.hidden=false;
      // Keep rightmost and wrapped header dropdowns inside the viewport.
      group.panel.style.left="0px";
      const bounds=group.panel.getBoundingClientRect();
      group.panel.style.left=(Math.max(8,Math.min(bounds.left,innerWidth-bounds.width-8))-bounds.left)+"px";
      group.trigger.setAttribute("aria-expanded","true");
    };
    entries.forEach(([label,actions],index)=>{
      const group=document.createElement("div");group.className="dk-app-menu-group";group.dataset.menu=label.toLowerCase();
      const trigger=document.createElement("button"),panel=document.createElement("div");
      trigger.type="button";trigger.className="dk-app-menu-trigger";trigger.dataset.menu=label.toLowerCase();trigger.textContent=label;
      trigger.setAttribute("aria-expanded","false");trigger.setAttribute("aria-controls","dk-app-menu-"+index);
      panel.id="dk-app-menu-"+index;panel.className="dk-app-menu-panel";panel.hidden=true;
      const dismiss=document.createElement("button");dismiss.type="button";dismiss.className="dk-menu-close";dismiss.textContent="×";dismiss.setAttribute("aria-label",streamSay("Close","Закрыть"));dismiss.onclick=()=>closeMenu(true);panel.append(dismiss);
      const items=actions.map(([text,action,available],actionIndex)=>{
        const item=document.createElement("button");item.type="button";item.textContent=text;item.dataset.dkMenuPersonalId=String(actionIndex)+"-"+String(text).toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,80);item.dataset.menuAction=/^(Stop|Clear|Mute|Remove|Forget|Reset)/i.test(text)?"stop":/^(Record media)/i.test(text)?"record":/^(Open|Choose|Import|Load|Save)/i.test(text)?"file":"";
        item.addEventListener("click",()=>{if(item.disabled)return;closeMenu();action();});
        panel.append(item);return {item,available};
      });
      const row={trigger,panel,refresh:()=>items.forEach(({item,available})=>{item.disabled=available?!available():false;})};
      groups.push(row);trigger.addEventListener("click",()=>openMenu(row));
      trigger.addEventListener("mouseenter",()=>{if(active&&active!==row)openMenu(row);});
      group.append(trigger,panel);menu.append(group);
    });
    settingsDetails?.addEventListener("toggle",()=>menu.querySelector('[data-menu="settings"]')?.classList.toggle("dk-settings-selected",settingsDetails.open));
    window.addEventListener("resize",()=>closeMenu());
    document.addEventListener("pointerdown",event=>{if(active&&!menu.contains(event.target))closeMenu();},true);
    document.addEventListener("focusin",event=>{if(active&&!menu.contains(event.target))closeMenu();});
    document.addEventListener("keydown",event=>{
      if(document.querySelector(".dk-secondary-personal-menu[open]")||!active&&!menu.contains(event.target))return;
      if(event.key==="Escape"&&active){event.preventDefault();event.stopImmediatePropagation();closeMenu(true);return;}
      if(!["ArrowLeft","ArrowRight","ArrowDown","ArrowUp","Home","End"].includes(event.key))return;
      const group=active||groups.find(row=>row.trigger===event.target);
      if(!group)return;
      event.preventDefault();event.stopImmediatePropagation();
      if(event.key==="ArrowLeft"||event.key==="ArrowRight"){
        const ordered=[...menu.children].map(node=>groups.find(row=>row.trigger.parentElement===node)).filter(Boolean);const next=ordered[(ordered.indexOf(group)+(event.key==="ArrowRight"?1:ordered.length-1))%ordered.length];
        if(active)openMenu(next);next.trigger.focus();return;
      }
      if(!active)openMenu(group);
      const items=Array.from(group.panel.querySelectorAll("button:not(:disabled)"));
      if(!items.length)return;
      const index=items.indexOf(document.activeElement);
      const target=event.key==="Home"?0:event.key==="End"?items.length-1:event.key==="ArrowDown"?(index+1)%items.length:(index<0?items.length-1:(index+items.length-1)%items.length);
      items[target].focus();
    },true);
    menu.hidden=false;window.DKLocale?.apply();
    const more=byId("dkMetroMore"),queue=byId("dkMetroQueue"),open=byId("dkMetroOpen"),appbar=document.querySelector(".dk-metro-player-actions");
    const setMore=value=>{document.body.classList.toggle("dk-metro-more-open",value);more?.setAttribute("aria-expanded",String(value));if(!value)closeMenu();revealControls();};
    more?.addEventListener("click",()=>setMore(!document.body.classList.contains("dk-metro-more-open")));open?.addEventListener("click",()=>void openLocalFiles("open"));
    queue?.addEventListener("click",()=>{const visible=document.body.classList.toggle("dk-metro-queue-open");queue.setAttribute("aria-expanded",String(visible));revealControls();});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!document.querySelector(".dk-secondary-personal-menu[open]")&&document.body.classList.contains("dk-metro-more-open"))setMore(false);});
    for(const tile of appbar?.querySelectorAll("button[data-action]")||[])tile.addEventListener("click",()=>{const action=tile.dataset.action;if(action==="library"){if(window.DKLibraryBridge?.showLibrary)void window.DKLibraryBridge.showLibrary("home");else byId("returnToLibrary")?.click();}else if(action==="guide")void openTunedGuide();else if(action==="picture"||action==="audio")settings(action,tile);else if(action==="record")byId("recordVideo")?.click();});
    const recording=byId("recordVideo"),recordTile=appbar?.querySelector('[data-action="record"]');if(recording&&recordTile){const sync=()=>{recordTile.disabled=recording.disabled;recordTile.setAttribute("aria-pressed",recording.getAttribute("aria-pressed")||"false");};new MutationObserver(sync).observe(recording,{attributes:true,attributeFilter:["disabled","aria-pressed"]});sync();}
  }
  // Local remote controls invoke the existing playback handlers, so queue,
  // resume, decoder and transport behavior stay shared with the UI.
  window.DKLibraryBridge?.onRemoteCommand?.(request=>{
    const respond=result=>{void window.DKLibraryBridge.remoteReply(request.id,result).catch(()=>{});};
    try{
      const item=current(),command=request.command;
      if(command==="status"){
        const finite=n=>Number.isFinite(n)?n:null;
        respond({ok:true,state:!item?"idle":state.stopped?"stopped":media.ended?"ended":media.paused?"paused":"playing",
          title:item?byId("nowTitle").textContent.slice(0,300):null,position:item?finite(playbackSeconds()):null,
          duration:item?finite(playbackDuration()):null,volume:volumePercent,muted:userMuted,
          queueLength:state.queue.length,queueIndex:state.current,rate:media.playbackRate});return;
      }
      if(!item){respond({ok:false,error:"no-media"});return;}
      if(command==="play"){if(media.paused||media.ended||state.stopped)playCurrent();}
      else if(command==="pause"){
        metroPreviewPause=null;
        if(!state.stopped){
          if(isStream(item)){item.autoplayRequested=false;cancelNetworkRetry();item.streamBuffering=false;}
          media.pause();updateButtons();
        }
      }
      else if(command==="toggle")togglePlayback();
      else if(command==="stop")stopCurrent(true);
      else if(command==="volume")setVolume(request.value);
      else if(command==="mute")byId("mute").click();
      else if(command==="rate"){
        const control=byId("rate");
        if(control.disabled||!Array.from(control.options).some(o=>Number(o.value)===request.value)){respond({ok:false,error:"rate-unavailable"});return;}
        control.value=String(request.value);control.dispatchEvent(new Event("change",{bubbles:true}));
        if(Math.abs(media.playbackRate-request.value)>.001){respond({ok:false,error:"rate-unavailable"});return;}
      }else if(["seek","seek-fraction","seek-relative","seek-relative-fraction"].includes(command)){
        const length=playbackDuration(),at=playbackSeconds();
        if(state.stopped||!Number.isFinite(length)||length<=0||item.liveChannel&&!item.tvReplay){respond({ok:false,error:"not-seekable-or-out-of-range"});return;}
        let target=command==="seek"?request.value:command==="seek-fraction"?request.value*length:command==="seek-relative"?at+request.value:at+request.value*length;
        if(command.startsWith("seek-relative"))target=Math.max(0,Math.min(Math.max(0,length-.001),target));
        if(!Number.isFinite(target)||target<0||target>=length){respond({ok:false,error:"not-seekable-or-out-of-range"});return;}
        resetSeamlessAudio();setPlaybackPosition(target);updateTime();
      }else if(command==="next"||command==="previous"){
        const button=byId(command);
        if(button.disabled){respond({ok:false,error:"queue-boundary"});return;}
        button.click();
      }else{respond({ok:false,error:"invalid-command"});return;}
      respond({ok:true,accepted:true});
    }catch(_){respond({ok:false,error:"playback-command-failed"});}
  });

  // Publish changes in the actual shared media state, not control clicks.
  // Track selection and metadata can also change asynchronously without
  // a native media event, so a lightweight deduplicated check covers them.
  if(window.DKLibraryBridge?.luaPlayerEvent){
    const identities=new WeakMap();let serial=0,last="",pending=false;
    const publish=()=>{
      const item=current();
      if(item&&!identities.has(item))identities.set(item,++serial);
      const status=!item||state.stopped?0:media.error?6:media.ended?5:
        media.readyState===0?1:media.paused?4:media.readyState<3?2:3;
      const data={input:item?identities.get(item):null,state:status,
        position:item&&Number.isFinite(media.currentTime)?Math.floor(Math.max(0,media.currentTime)/5)*5:null,
        meta:item?JSON.stringify([byId("nowTitle")?.textContent,item.episodeTitle,
          Number.isFinite(playbackDuration())?Math.round(playbackDuration()):null,
          item.codecAudioIndex,item.codecSubtitleIndex,
          state.audioPreferences[item.key],byId("subtitleTrackSelect")?.value,
          item.nativeAudioTracks?.length,item.nativeSubtitleTracks?.length]):""};
      const signature=JSON.stringify(data);if(signature===last)return;last=signature;
      void window.DKLibraryBridge.luaPlayerEvent(data).catch(()=>{if(last===signature)last="";});
    };
    const schedule=()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;publish();});};
    for(const event of ["loadstart","loadedmetadata","durationchange","playing","play","pause","waiting","canplay","ended","emptied","error","seeked","timeupdate"])
      media.addEventListener(event,schedule);
    const observer=new MutationObserver(schedule);
    observer.observe(byId("nowTitle"),{childList:true,characterData:true,subtree:true});
    const timer=setInterval(publish,500);
    window.addEventListener("pagehide",()=>{clearInterval(timer);observer.disconnect();},{once:true});
    publish();
  }

  let metroPreviewPause=null;
  // Only resume the exact media instance that this preview paused.
  media.addEventListener("play",()=>{metroPreviewPause=null;});
  window.DKMetroPreviewPause=on=>{
    const item=current();
    if(on){
      if(metroPreviewPause)return true;
      if(!item||state.stopped||media.paused||media.ended)return false;
      metroPreviewPause={item,epoch:item.playbackEpoch,src:media.getAttribute("src"),autoplay:item.autoplayRequested};
      if(isStream(item)){item.autoplayRequested=false;cancelNetworkRetry();}
      media.pause();updateButtons();return true;
    }
    const ticket=metroPreviewPause;metroPreviewPause=null;
    if(!ticket||ticket.item!==item||ticket.epoch!==item?.playbackEpoch||ticket.src!==media.getAttribute("src")||state.stopped||media.ended||!media.paused)return false;
    if(isStream(item)){item.autoplayRequested=ticket.autoplay!==false;lastProgressAt=Date.now();stallSince=0;stableSince=0;}
    void media.play().catch(()=>{if(current()===item&&isStream(item)&&item.autoplayRequested)recoverNetwork(item,true);});updateButtons();return true;
  };
  let librarySelectionChain=Promise.resolve();
  if(window.DKLibraryBridge?.internalPages)window.DKQueueLibraryItem=id=>{const work=librarySelectionChain.catch(()=>{}).then(()=>openFromLibrary(id,true));librarySelectionChain=work;return work;};
  let metroFrameCache=null,metroFrameCanvas=null;
  // Read-only, on-demand snapshot from the existing player. No second decoder.
  if(window.DKLibraryBridge?.internalPages){
    window.DKMetroNowPlaying=(statusOnly=false)=>{
      const item=current();if(!item||state.stopped||media.ended){metroFrameCache=null;return null;}
      const p=item.programme,radio=isLiveRadio(item),id=p?.id||item.libraryId||item.file?.nativeId||"";
      const name=radio?(p?.channel||item.name):p?programmeTitle(p):byId("nowTitle")?.textContent?.trim()||item.name;
      let frame="";
      if(!statusOnly&&!radio&&!item.audio&&media.readyState>=2&&media.videoWidth>0&&media.videoHeight>0){
        try{
          const now=performance.now(),at=media.currentTime,src=media.getAttribute("src"),old=metroFrameCache;
          if(old&&old.item===item&&old.src===src&&old.epoch===item.playbackEpoch&&(Math.abs(old.at-at)<.025||!media.paused&&now-old.now<220))frame=old.frame;
          else{const c=metroFrameCanvas||(metroFrameCanvas=document.createElement("canvas")),ratio=Math.min(1,480/media.videoWidth,270/media.videoHeight),w=Math.max(1,Math.round(media.videoWidth*ratio)),h=Math.max(1,Math.round(media.videoHeight*ratio));if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;c.getContext("2d").drawImage(media,0,0,w,h);frame=c.toDataURL("image/jpeg",.72);metroFrameCache={item,src,epoch:item.playbackEpoch,at,now,frame};}
        }catch(_){}
      }
      const art=!statusOnly&&typeof item.channelArtwork==="string"&&item.channelArtwork.length<=400000?item.channelArtwork:"";
      return {id:String(id).slice(0,500),key:String(item.key||item.networkToken||id||name).slice(0,700),name:String(name||"Player").slice(0,250),source:String(byId("nowSource")?.textContent||"").slice(0,250),radio,music:radio?p?.music||null:null,audio:!!item.audio,onDemand:canOnDemand(item),liveChannel:item.liveChannel===true,networkToken:item.tvOriginal?.token||item.networkToken||"",channelName:item.name||"",radioStationId:item.radioStationId||"",playing:!media.paused&&media.readyState>=2&&!item.streamBuffering,paused:media.paused,volume:volumePercent,muted:userMuted,volumeMax:volumeLimit,radioPosition:radio?String(byId("currentTime").textContent||""):null,radioDuration:radio?String(byId("duration").textContent||""):null,radioProgress:radio?Number(byId("seek").value)/1000:null,radioFinite:radio?Boolean(item.tvReplay||item.networkTransport==="virtual"&&!p?.internet&&!p?.hardware&&Number(p?.end)>Number(p?.start)):false,art,frame};
    };
    window.DKMetroRadioVolume=(station,level)=>{
      const item=current();if(!isLiveRadio(item)||state.stopped||item.radioStationId!==station||!Number.isInteger(level)||level<0||level>volumeLimit)return false;
      setVolume(level);return true;
    };
    window.DKMetroRadioPause=(station,paused)=>{
      const item=current();if(!isLiveRadio(item)||state.stopped||item.radioStationId!==station)return false;
      if(paused){item.autoplayRequested=false;cancelNetworkRetry();item.streamBuffering=false;media.pause();updateButtons();return true;}
      if(media.error||media.ended||!media.getAttribute("src"))load(state.current,true);else playCurrent();
      return true;
    };
    window.DKMetroStopPlaying=()=>{if(!current()||state.stopped)return false;stopCurrent();return true;};
  }
  // Series-wide favourite for Now Playing; queue stars remain episode-specific.
  const nowFavourite=byId("dkNowFavourite");
  if(nowFavourite&&window.DKCollections&&window.DKLibraryStore){
    let selection=null,identity=null,serial=0,retryAt=0;
    const tvKey=window.DKProfile?.key("dk-kinehall.live.saved.v1")||"dk-kinehall.live.saved.v1";
    const recentKey=window.DKProfile?.key("dk-kinehall.live.recent.v1")||"dk-kinehall.live.recent.v1";
    const channelKey=row=>!row?"":row.kind==="url"&&row.url?"url:"+row.url:row.kind==="virtual"&&row.id?"virtual:"+row.id:row.kind==="atsc"&&row.device&&row.number?"atsc:"+row.device+":"+row.number:row.kind==="tuner"&&row.host&&row.number?"tuner:"+row.host+":"+row.number:"";
    const channelRows=key=>{try{const rows=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(rows)?rows.filter(Boolean):[];}catch(_){return [];}};
    const tvSaved=row=>channelRows(tvKey).some(x=>channelKey(x)===channelKey(row));
    const toggleTV=row=>{
      const key=channelKey(row);if(!key)return false;
      const rows=channelRows(tvKey),removing=rows.some(x=>channelKey(x)===key);
      if(!removing&&rows.length>=3000)return false;
      const known=channelRows(recentKey).find(x=>channelKey(x)===key);
      const next=removing?rows.filter(x=>channelKey(x)!==key):[...rows,{...row,...known}];
      try{localStorage.setItem(tvKey,JSON.stringify(next));window.dispatchEvent(new Event("dk-favorites-changed"));return true;}catch(_){return false;}
    };
    const miniFavourite=document.createElement("button");miniFavourite.type="button";miniFavourite.id="dkMiniTVFavourite";miniFavourite.hidden=true;miniFavourite.textContent="☆";screen.append(miniFavourite);
    const target=()=>{
      const item=current();if(!item||state.stopped||media.ended)return null;
      if(isLiveRadio(item)&&item.radioStationId)return {item,key:"radio:"+item.radioStationId,radio:item.radioStationId};
      if(item.liveChannel&&!isLiveRadio(item)&&channelKey(item.tvFavoriteChannel))return {item,key:channelKey(item.tvFavoriteChannel),channel:item.tvFavoriteChannel};
      const programme=item.programme;
      if(programme?.id&&["movie","tv"].includes(programme.kind))return {item,key:"programme:"+programme.id+":"+programme.instance,id:programme.id};
      if(item.kind==="file"&&!item.audio&&!item.file?.dvdToken)return {item,key:"file:"+(item.libraryId||item.file?.nativeId||item.key||""),id:item.libraryId||item.file?.nativeId,file:item.file};
      return null;
    };
    const same=(a,b)=>!!a&&!!b&&a.item===b.item&&a.key===b.key;
    const paint=()=>{
      const row=selection?.row,radio=selection?.radio,channel=selection?.channel,api=window.DKCollections;
      miniFavourite.hidden=!channel;
      nowFavourite.hidden=!row&&!radio&&!channel;if(nowFavourite.hidden)return;
      api.reloadFavorites?.();
      const saved=channel?tvSaved(channel):radio?api.radioHas(radio):api.has(row,"series");
      const subject=channel?"TV channel":radio?"radio station":row.kind==="tv"?"series":"film";
      for(const star of channel?[nowFavourite,miniFavourite]:[nowFavourite]){
        star.textContent=saved?"★":"☆";star.setAttribute("aria-pressed",String(!!saved));
        star.title=(saved?"Remove ":"Add ")+subject+(saved?" from Favourites":" to Favourites");star.setAttribute("aria-label",star.title);
      }
    };
    const refresh=async()=>{
      const next=target();
      if(!next){if(identity||selection){identity=null;selection=null;++serial;paint();}return;}
      if(same(next,identity)&&(selection||Date.now()<retryAt))return;
      identity=next;selection=null;retryAt=Date.now()+5000;const token=++serial;paint();
      if(next.radio||next.channel){selection=next;paint();return;}
      try{let row=next.id?await window.DKLibraryStore.item(next.id):null;
        if(!row&&next.file)row=await window.DKLibraryStore.resolvePlaybackEntry?.(next.file,next.id);
        if(token!==serial||!same(next,target())||!row||!["movie","tv"].includes(row.kind))return;
        selection={...next,row};paint();
      }catch(_){}
    };
    const toggleNow=event=>{
      event.preventDefault();event.stopPropagation();if(!selection||!same(selection,target())){void refresh();return;}
      const api=window.DKCollections;
      if(!(selection.channel?toggleTV(selection.channel):selection.radio?api.radioToggle(selection.radio):api.toggle(selection.row,"series")))status("Could not save favourite.");
      paint();revealControls();
    };
    for(const star of [nowFavourite,miniFavourite]){star.addEventListener("click",toggleNow);star.addEventListener("pointerdown",e=>e.stopPropagation());star.addEventListener("dblclick",e=>{e.preventDefault();e.stopPropagation();});}
    window.addEventListener("storage",event=>{if(event.key===tvKey)paint();});
    window.addEventListener("dk-favorites-changed",paint);window.addEventListener("dk-radio-favorites-changed",paint);
    window.addEventListener("focus",()=>{void refresh();paint();});
    const favouriteTimer=setInterval(()=>void refresh(),500);window.addEventListener("pagehide",()=>clearInterval(favouriteTimer),{once:true});void refresh();
  }
  window.DKLibraryBridge?.onLibrarySelection?.(id=>{
    deferStartup=false;
    librarySelectionChain=librarySelectionChain.catch(()=>{}).then(()=>openFromLibrary(id));
  });
  window.DKLibraryBridge?.onActivatePlayer?.(()=>{
    if(!deferStartup)return;deferStartup=false;
    librarySelectionChain=librarySelectionChain.catch(()=>{}).then(async()=>{
      if(!state.queue.length&&!await acceptExternal()){await restoreLastMedia();await restoreSavedFolder();}
    });
  });
  // Restore plain file selection only when this is not a library launch.
  librarySelectionChain=librarySelectionChain.catch(()=>{}).then(async()=>{
    if(deferStartup)return;
    const selected=await openFromLibrary();
    if(!selected&&!await acceptExternal()){
      await restoreLastMedia();
      await restoreSavedFolder();
    }
  });
})();