/* DK Kinehall sleep timer: additive Playback settings control.
 * Uses the original Play/Pause control, never replaces the player or decoder.
 * No device shutdown, auto-play, file changes or persistent timer. */
(function(root) {
  "use strict";
  function formatRemaining(ms) {
    const seconds=Math.max(0,Math.ceil(ms/1000));
    const h=Math.floor(seconds/3600),m=Math.floor((seconds%3600)/60),s=seconds%60;
    return h ? [h,m,s].map((n,i)=>i?String(n).padStart(2,"0"):String(n)).join(":")
      : String(m)+":"+String(s).padStart(2,"0");
  }
  function createTimer(now=()=>Date.now(),setTick=setInterval,clearTick=clearInterval) {
    let deadline=0,handle=null,onUpdate=()=>{},onExpire=()=>{};
    const emit=()=>onUpdate({active:deadline>0,remaining:deadline?Math.max(0,deadline-now()):0});
    const cancel=()=>{
      if(handle!==null){clearTick(handle);handle=null;}
      deadline=0;emit();
    };
    const tick=()=>{
      if(!deadline)return;
      if(now()>=deadline){cancel();onExpire();return;}
      emit();
    };
    return {
      start(minutes){
        const value=Number(minutes);
        if(!Number.isFinite(value)||value<=0||value>240)throw new RangeError("Invalid sleep timer duration");
        cancel();deadline=now()+Math.round(value*60000);
        handle=setTick(tick,1000);emit();
      },
      cancel,
      tick,
      bind(update,expire){onUpdate=update;onExpire=expire;emit();},
      get remaining(){return deadline?Math.max(0,deadline-now()):0;},
      get active(){return deadline>0;}
    };
  }
  const api={createTimer,formatRemaining};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(!root||!root.document)return;
  root.DKSleepTimer=api;
  root.document.addEventListener("DOMContentLoaded",()=>{
    const settings=root.document.getElementById("playerSettingsPanel");
    const rate=root.document.getElementById("rate");
    const media=root.document.getElementById("media");
    const play=root.document.getElementById("playPause");
    if(!settings||!rate||!media||!play||root.document.getElementById("dkSleepTimer"))return;
    const parent=rate.closest(".player-settings-section")||settings;
    const section=root.document.createElement("div");
    section.id="dkSleepTimer";
    section.className="dk-sleep-timer";
    const title=root.document.createElement("strong");title.textContent="Sleep timer";
    const label=root.document.createElement("label");label.htmlFor="dkSleepMinutes";label.textContent="Pause playback after";
    const row=root.document.createElement("div");row.className="dk-sleep-timer-row";
    const select=root.document.createElement("select");select.id="dkSleepMinutes";select.className="select";
    for(const minutes of [5,10,15,30,45,60,90,120]){
      const option=root.document.createElement("option");option.value=String(minutes);
      option.textContent=minutes+" minutes";if(minutes===30)option.selected=true;
      select.append(option);
    }
    const start=root.document.createElement("button");start.type="button";start.className="btn small";
    start.textContent="Start";
    const cancel=root.document.createElement("button");cancel.type="button";cancel.className="btn ghost small";
    cancel.textContent="Cancel";cancel.disabled=true;
    const status=root.document.createElement("output");status.id="dkSleepStatus";
    status.className="helper";status.setAttribute("role","status");status.setAttribute("aria-live","off");
    status.textContent="Off";
    const note=root.document.createElement("p");note.className="helper";
    note.textContent="Pauses Kinehall only. Does not shut down the computer. Timer ends when this player closes.";
    row.append(select,start,cancel);section.append(title,label,row,status,note);
    parent.append(section);
    const timer=createTimer();
    timer.bind(({active,remaining})=>{
      start.disabled=active;cancel.disabled=!active;select.disabled=active;
      status.textContent=active?"Pause in "+formatRemaining(remaining):"Off";
    },()=>{
      // Click the existing transport control so native and browser backends
      // receive the same pause logic. A paused player remains paused.
      if(play.classList.contains("is-playing")||play.getAttribute("aria-label")==="Pause"){
        play.click();
      }else if(!media.paused){
        media.pause();
      }
      status.textContent="Timer finished: playback paused";
    });
    start.addEventListener("click",()=>timer.start(Number(select.value)));
    cancel.addEventListener("click",()=>timer.cancel());
    root.addEventListener("pagehide",()=>timer.cancel(),{once:true});
  },{once:true});
})(typeof window!=="undefined"?window:null);
