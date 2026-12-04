/* DK Media Window: shared decoded-audio visualisation. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKAudioVisualizers=api;})(globalThis,function(){
"use strict";
const modes=[["spectrum","Classic Spectrum"],["horizontal","Stereo Horizontal"],["mirror","Mirror Spectrum"],["waveform","Oscilloscope"],["circular","Circular Spectrum"],["vu","Analogue VU Meters"],["off","Off"]];
const colors=["#28c94e","#e8d32c","#ed4135"],clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function normalize(p={}){return {mode:modes.some(([id])=>id===p.mode)?p.mode:"spectrum",rotate:p.rotate===true,peaks:p.peaks!==false,overlay:p.overlay!==false,opacity:clamp(Number.isFinite(p.opacity)?p.opacity:.35,.1,.8),sensitivity:clamp(Number.isFinite(p.sensitivity)?p.sensitivity:1,.5,2),colors:colors.map((c,i)=>/^#[0-9a-f]{6}$/i.test(p.colors?.[i]||"")?p.colors[i]:c)};}
function next(mode,dir=1){const i=modes.slice(0,6).findIndex(x=>x[0]===mode);return modes[i<0?(dir<0?5:0):(i+dir+6)%6][0];}
function spectrum(data,rate,fft,count=48,sensitivity=1){
 const hz=rate/fft,max=Math.min(data.length-1,Math.floor(16000/hz)),min=Math.max(1,Math.floor(40/hz));let last=min;
 for(let i=min;i<=max;i++)if(data[i]>=18)last=i;
 const end=Math.max(min+1,Math.min(max,Math.max(Math.floor(3000/hz),last)));
 return Array.from({length:count},(_,i)=>{const a=Math.min(end,Math.floor(min*Math.pow((end+1)/min,i/count))),b=Math.min(end+1,Math.max(a+1,Math.ceil(min*Math.pow((end+1)/min,(i+1)/count))));let v=0;for(let j=a;j<b;j++)v=Math.max(v,data[j]||0);return clamp(v/255*sensitivity,0,1);});
}
function rms(data,sensitivity=1){let sum=0;for(const x of data){const a=(x-128)/128;sum+=a*a;}const db=20*Math.log10(Math.sqrt(sum/Math.max(1,data.length))||1e-8);return clamp((db+48)/48*sensitivity,0,1);}
function sampler(source){
 const {context,gain}=source,analyser=context.createAnalyser(),split=context.createChannelSplitter(2),left=context.createAnalyser(),right=context.createAnalyser();
 analyser.fftSize=4096;analyser.smoothingTimeConstant=.7;left.fftSize=right.fftSize=1024;
 gain.connect(analyser);try{gain.connect(split);split.connect(left,0);split.connect(right,1);}catch(error){try{gain.disconnect(analyser);gain.disconnect(split);}catch(_){}throw error;}
 const freq=new Uint8Array(analyser.frequencyBinCount),wave=new Uint8Array(analyser.fftSize),l=new Uint8Array(left.fftSize),r=new Uint8Array(right.fftSize);
 let peaks=Array(48).fill(0),hold=Array(48).fill(0),stereoPeaks=[0,0],stereoHold=[0,0],last=0;
 function update(values,old,times,now,dt){return values.map((v,i)=>{if(v>=old[i]){times[i]=now+450;return v;}return now>times[i]?Math.max(v,old[i]-dt*.9):old[i];});}
 return {gain,sample(p,now=performance.now()){analyser.getByteFrequencyData(freq);analyser.getByteTimeDomainData(wave);left.getByteTimeDomainData(l);right.getByteTimeDomainData(r);
 const dt=last?Math.min(.2,(now-last)/1000):0;last=now;const bands=spectrum(freq,context.sampleRate,analyser.fftSize,48,p.sensitivity),levels=[rms(l,p.sensitivity),rms(r,p.sensitivity)];
 peaks=update(bands,peaks,hold,now,dt);stereoPeaks=update(levels,stereoPeaks,stereoHold,now,dt);
 return {bands,peaks:[...peaks],levels,stereoPeaks:[...stereoPeaks],wave:Array.from({length:128},(_,i)=>clamp((wave[Math.floor(i*wave.length/128)]-128)/128*p.sensitivity,-1,1))};},
 close(){try{gain.disconnect(analyser);}catch(_){}try{gain.disconnect(split);}catch(_){}for(const n of [analyser,split,left,right])try{n.disconnect();}catch(_){}}};
}
function render(canvas,frame,p,transparent=false){
 const rect=canvas.getBoundingClientRect(),d=Math.min(2,globalThis.devicePixelRatio||1),w=Math.round(rect.width*d),h=Math.round(rect.height*d);if(w<2||h<2)return;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}const c=canvas.getContext("2d");if(!c)return;c.clearRect(0,0,w,h);if(!frame||p.mode==="off")return;
 if(!transparent){c.fillStyle="#191c19";c.fillRect(0,0,w,h);}
 const tone=v=>p.colors[v<.55?0:v<.8?1:2],bands=frame.bands,levels=frame.levels,mode=p.mode;
 const segment=(x,y,ww,hh,v)=>{c.fillStyle=tone(v);c.fillRect(x,y,Math.max(0,ww),Math.max(0,hh));};
 const line=(x,y,xx,yy,color,weight=1.5)=>{c.strokeStyle=color;c.lineWidth=d*weight;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();};
 if(mode==="spectrum"||mode==="mirror"){
 const n=bands.length,step=w/n,half=mode==="mirror"?h/2:h,unit=Math.max(3*d,half/16),rows=Math.max(1,Math.floor(half/unit)),gap=Math.max(1,d);
 for(let i=0;i<n;i++){const x=i*step+gap/2,bw=Math.max(0,step-gap),value=bands[i];for(let j=0;j<rows;j++){const v=j/Math.max(1,rows-1),lit=(j+1)/rows<=value;c.globalAlpha=lit?1:transparent?0:.10;segment(x,half-(j+1)*unit,bw,unit-gap,v);if(mode==="mirror")segment(x,half+j*unit,bw,unit-gap,v);}c.globalAlpha=1;if(p.peaks&&frame.peaks[i]>.02){const peak=frame.peaks[i];segment(x,Math.max(0,half-peak*half-gap),bw,gap,peak);if(mode==="mirror")segment(x,half+Math.min(half-gap,peak*half),bw,gap,peak);}}
 }else if(mode==="horizontal"){
 const label=Math.min(24*d,w*.1),step=(w-label-5*d)/40;
 levels.forEach((level,i)=>{const y=h*(.12+i*.43),hh=h*.29;c.font=Math.max(9*d,h*.17)+"px sans-serif";c.fillStyle="#ddd";c.fillText(i?"R":"L",3*d,y+hh*.8);for(let j=0;j<40;j++){c.globalAlpha=(j+1)/40<=level?1:transparent?0:.12;segment(label+j*step,y,step-d,hh,j/39);}c.globalAlpha=1;if(p.peaks&&frame.stereoPeaks[i]>.02)segment(label+Math.min(39,Math.floor(frame.stereoPeaks[i]*40))*step,y,Math.max(1,d),hh,frame.stereoPeaks[i]);});
 }else if(mode==="waveform"){
 if(!transparent)for(let i=1;i<4;i++)line(0,h*i/4,w,h*i/4,"#354039",.6);
 for(let i=1;i<frame.wave.length;i++){const a=frame.wave[i-1],b=frame.wave[i];line((i-1)*w/(frame.wave.length-1),h/2-a*h*.46,i*w/(frame.wave.length-1),h/2-b*h*.46,tone(Math.max(Math.abs(a),Math.abs(b))));}
 }else if(mode==="circular"){
 const cx=w/2,cy=h/2,r=Math.min(w,h)*.19,reach=Math.min(w,h)*.28;
 for(let i=0;i<bands.length;i++){const a=i*2*Math.PI/bands.length-Math.PI/2;for(let j=0;j<10;j++){if((j+1)/10>bands[i])continue;const start=r+j*reach/10,end=start+reach/10*.72;line(cx+Math.cos(a)*start,cy+Math.sin(a)*start,cx+Math.cos(a)*end,cy+Math.sin(a)*end,tone(j/9),1.7);}if(p.peaks&&frame.peaks[i]>.02){const z=r+frame.peaks[i]*reach;line(cx+Math.cos(a)*z,cy+Math.sin(a)*z,cx+Math.cos(a)*(z+d),cy+Math.sin(a)*(z+d),tone(frame.peaks[i]));}}
 }else if(mode==="vu"){
 const ww=w/2;levels.forEach((v,i)=>{const x=i*ww,cx=x+ww/2,cy=h*.88,r=Math.min(ww*.43,h*.72),start=-2.65,sweep=2.16;if(!transparent){c.fillStyle="#ded3b6";c.fillRect(x+3*d,2*d,ww-6*d,h-4*d);}for(let j=0;j<=20;j++){const a=start+sweep*j/20;line(cx+Math.cos(a)*r*.85,cy+Math.sin(a)*r*.85,cx+Math.cos(a)*r,cy+Math.sin(a)*r,tone(j/20),2);}const a=start+sweep*v;line(cx,cy,cx+Math.cos(a)*r*.9,cy+Math.sin(a)*r*.9,transparent?tone(v):"#30291f",2);c.fillStyle=transparent?"#ddd":"#30291f";c.font=Math.max(8*d,h*.12)+"px sans-serif";c.textAlign="center";c.fillText(i?"RIGHT VU":"LEFT VU",cx,cy-r*.22);if(p.peaks&&frame.stereoPeaks[i]>.02){const z=start+sweep*frame.stereoPeaks[i];c.fillStyle=tone(frame.stereoPeaks[i]);c.beginPath();c.arc(cx+Math.cos(z)*r,cy+Math.sin(z)*r,2*d,0,Math.PI*2);c.fill();}c.textAlign="start";});
 }c.globalAlpha=1;
}
function settings(p,apply){
 const dlg=document.createElement("dialog");dlg.className="dk-viz-settings";const form=document.createElement("form");form.method="dialog";const h=document.createElement("h2");h.textContent="Audio Visualiser";form.append(h);let value=normalize(p);
 function field(label,input){const l=document.createElement("label");l.append(document.createTextNode(label),input);form.append(l);}
 const select=document.createElement("select");for(const [id,name] of modes){const o=document.createElement("option");o.value=id;o.textContent=name;select.append(o);}select.value=value.mode;field("Style",select);select.onchange=()=>{value.mode=select.value;};
 for(const [key,label] of [["rotate","Automatic rotation (15 seconds)"],["peaks","Peak indicators"],["overlay","Player tile overlay"]]){const x=document.createElement("input");x.type="checkbox";x.checked=value[key];field(label,x);x.onchange=()=>{value[key]=x.checked;};}
 for(const [key,label,min,max,step] of [["sensitivity","Sensitivity",.5,2,.1],["opacity","Tile opacity",.1,.8,.05]]){const x=document.createElement("input");x.type="range";Object.assign(x,{min,max,step,value:value[key]});field(label,x);x.oninput=()=>{value[key]=Number(x.value);};}
 for(let i=0;i<3;i++){const x=document.createElement("input");x.type="color";x.value=value.colors[i];field(["Normal colour","High colour","Peak colour"][i],x);x.oninput=()=>{value.colors[i]=x.value;};}
 const reset=document.createElement("button");reset.type="button";reset.textContent="Traditional colours";reset.onclick=()=>{value.colors=[...colors];form.querySelectorAll('input[type="color"]').forEach((x,i)=>x.value=colors[i]);};
 const save=document.createElement("button");save.type="submit";save.value="save";save.textContent="Apply";const cancel=document.createElement("button");cancel.type="submit";cancel.value="cancel";cancel.textContent="Cancel";form.append(reset,save,cancel);dlg.append(form);document.body.append(dlg);dlg.addEventListener("close",()=>{if(dlg.returnValue==="save")apply(normalize(value));dlg.remove();},{once:true});dlg.showModal();
}
let tilePrefs=normalize(),polling=false;
async function tileSettings(){const bridge=globalThis.DKLibraryBridge;try{const data=await bridge?.metroAudioVisualiser?.("sample");if(data?.prefs)tilePrefs=normalize(data.prefs);}catch(_){}settings(tilePrefs,p=>{tilePrefs=p;void bridge?.metroAudioVisualiser?.("settings",p).catch(()=>{});});}
function startTiles(){
 if(polling)return;polling=true;let busy=false;const selector='#showPlayer.dk-sidebar-live-face, #dkExperimental [data-tile="showPlayer"]';
 async function tick(){if(busy||document.hidden)return;const nodes=[...document.querySelectorAll(selector)].filter(n=>n.getClientRects().length&&n.getBoundingClientRect().width>0);for(const c of document.querySelectorAll(".dk-tile-visualiser"))if(!nodes.includes(c.parentElement))c.remove();if(!nodes.length)return;busy=true;
 try{const data=await globalThis.DKLibraryBridge?.metroAudioVisualiser?.("sample");if(data?.prefs)tilePrefs=normalize(data.prefs);
 for(const n of nodes){let canvas=n.querySelector(".dk-tile-visualiser");const active=!!data?.frame&&tilePrefs.overlay&&tilePrefs.mode!=="off"&&n.isConnected&&n.matches(selector)&&!(n.dataset.tile==="showPlayer"&&!n.querySelector(".dk-exp-live")?.textContent);if(!active){canvas?.remove();continue;}if(!canvas){canvas=document.createElement("canvas");canvas.className="dk-tile-visualiser";canvas.setAttribute("aria-hidden","true");n.append(canvas);}canvas.style.opacity=String(tilePrefs.opacity);render(canvas,data.frame,tilePrefs,true);}
 }catch(_){for(const n of nodes)n.querySelector(".dk-tile-visualiser")?.remove();}finally{busy=false;}}
 setInterval(tick,100);document.addEventListener("visibilitychange",()=>{if(document.hidden)document.querySelectorAll(".dk-tile-visualiser").forEach(n=>n.remove());});
}
return {modes,colors,normalize,next,spectrum,rms,sampler,render,settings,tileSettings,startTiles};
});
if(typeof window!=="undefined"&&document.querySelector('script[src*="library-home.js"]'))window.DKAudioVisualizers.startTiles();
