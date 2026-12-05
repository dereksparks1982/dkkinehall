/* DK Classic Guide: DK Softworks original programme-grid component. */
(function(root,factory){"use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.DKClassicGuide=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 const element=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 function segments(programmes,start,end){
  const events=(Array.isArray(programmes)?programmes:[]).filter(p=>Number.isFinite(p.start)&&Number.isFinite(p.end)&&p.end>p.start&&p.end>start&&p.start<end).sort((a,b)=>a.start-b.start||a.end-b.end);
  const out=[];let cursor=start;
  for(const p of events){
   const begin=Math.max(cursor,p.start,start),finish=Math.min(end,p.end);
   if(begin>cursor)out.push({start:cursor,end:begin,event:null});
   if(finish>begin)out.push({start:begin,end:finish,event:p});
   cursor=Math.max(cursor,finish);if(cursor>=end)break;
  }
  if(cursor<end)out.push({start:cursor,end,event:null});
  return out;
 }
 function number(row){
  const m=/^(\d+)(?:\.(\d+))?$/.exec(String(row.number||""));
  return m?Number(m[1])*10000+Number(m[2]||0):Infinity;
 }
 function render(o){
  const {grid,rows,programmes,attachLogo,play,tune,schedule,save,isSaved,key,onShift,onSelect,selection,offset=0,translate}=o;
  const t=(en,ru)=>translate?translate(en,ru):en;
  const time=seconds=>new Date(seconds*1000).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
  const now=Date.now()/1000,from=Math.floor(now/1800)*1800+offset*3600,to=from+7200;
  const btn=(label,fn,cls="dk-classic-button")=>{const b=element("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;};
  const root=element("section","dk-classic-guide"),head=element("header","dk-classic-top"),details=element("div","dk-classic-details"),nav=element("div","dk-classic-nav"),slots=element("div","dk-classic-times"),list=element("div","dk-classic-rows");
  const radio=rows.length>0&&rows.every(row=>row.radio);if(radio)root.classList.add("dk-radio-classic");root.setAttribute("aria-label",radio?"Radio schedule grid":t("Programme grid guide","Таблица телепрограммы"));
  nav.append(btn(t("◀ Earlier","◀ Раньше"),()=>onShift(-2)),btn(t("Now","Сейчас"),()=>onShift(0)),btn(t("Later ▶","Позже ▶"),()=>onShift(2)));
  head.append(details,nav);
  slots.append(element("strong","dk-classic-date",new Date(from*1000).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})));
  for(let i=0;i<4;i++)slots.append(element("strong","dk-classic-hour",time(from+i*1800)));
  let focused=null,keyboardMoving=false;
  const tuneRow=row=>{if(!radio&&!row.radio&&!row.offAir&&!row.guidePending&&typeof tune==="function")tune(row);};
  function choose(row,event,cell){
   details.replaceChildren();
   const description=element("div","dk-classic-copy"),controls=element("div","dk-classic-actions");
   description.append(element("small","dk-classic-channel-label",[o.sourceLabel?.(row),row.number,row.name].filter(Boolean).join(" · ")),
    element("strong","dk-classic-programme-title",row.guidePending?"Checking local media…":row.offAir?"Off Air":radio?row.name:event?.title||row.name),
    element("small","dk-classic-programme-time",event?time(event.start)+" – "+time(event.end):t("No published programme listing","Нет данных программы")));
   if(event?.desc&&!radio){description.title=event.desc;description.append(element("p","dk-classic-description",event.desc));}
   const watch=btn(row.guidePending?"Checking media…":row.offAir?"Off Air":radio?"Listen Live":t("Watch Live","Смотреть"),()=>radio||row.radio?play(row):typeof tune==="function"?tuneRow(row):play(row));watch.disabled=!!(row.offAir||row.guidePending);controls.append(watch,btn(t("Schedule","Расписание"),()=>schedule(row)));if(row.kind==="url"&&event&&event.end>now&&o.record)controls.append(btn("Record programme",()=>o.record(row,event)));
   if(row.radio){const favorite=btn(isSaved(row)?t("★ Saved","★ Сохранено"):t("☆ Save","☆ Сохранить"),()=>{
    save(row);favorite.textContent=isSaved(row)?t("★ Saved","★ Сохранено"):t("☆ Save","☆ Сохранить");
   });controls.append(favorite);}
   const wiki=o.wiki?.(row);if(wiki)controls.append(btn("Station Wiki",wiki));details.append(description,controls);
   focused?.classList.remove("dk-classic-focused");focused=cell;focused?.classList.add("dk-classic-focused");for(const line of list.children){const selected=line.dataset.stationKey===key(row);line.classList.toggle("dk-station-selected",selected);line.querySelector(".dk-classic-station")?.setAttribute("aria-pressed",String(selected));}
   onSelect({key:key(row),start:event?.start??null});
  }
  const sorted=rows;
  let initialRow=null,initialEvent=null,initialCell=null;
  for(const row of sorted){
   const rowKey=key(row),line=element("div","dk-classic-row"+(row.kind==="virtual"?" dk-classic-local":"")+(row.offAir?" dk-classic-off-air":""));
   line.dataset.stationKey=rowKey;const station=btn("",e=>{choose(row,(programmes(row)||[]).find(p=>p.start<=now&&p.end>now)||null,station);if(!keyboardMoving&&e.detail<=1)tuneRow(row);},"dk-classic-station");station.setAttribute("aria-pressed","false");
   const logo=element("span","dk-classic-logo");attachLogo(logo,row);
   station.append(element("strong","dk-classic-number",row.number||"TV"),logo,element("span","dk-classic-station-name",radio?row.name:row.name+" · "+(o.sourceLabel?.(row)||"TV")));
   station.title=[row.number,row.name].filter(Boolean).join(" · ");station.addEventListener("dblclick",()=>{if(!row.offAir&&!row.guidePending)play(row);});
   const strip=element("div","dk-classic-slotlist"),events=programmes(row)||[];
   for(const part of segments(events,from,to)){
    const event=part.event,cell=btn(row.guidePending?"Preparing guide…":row.offAir?"Off Air":radio&&event?row.name:event?.title||t("No guide data","Нет программы"),e=>{choose(row,event,cell);if(!keyboardMoving&&e.detail<=1&&(!event||event.start<=now&&event.end>now))tuneRow(row);},"dk-classic-cell"+(event?"":" dk-classic-empty"));
    cell.style.flexBasis=(100*(part.end-part.start)/7200).toFixed(5)+"%";if(event&&event.start<=now&&event.end>now)cell.classList.add("dk-classic-now");
    cell.title=row.offAir?"Off Air — no matching media":event?[event.title,time(event.start)+" – "+time(event.end),event.desc].filter(Boolean).join("\n"):t("No published programme information for this time","Нет программы на это время");
    cell.addEventListener("dblclick",()=>{if(!row.offAir&&!row.guidePending)play(row);});
    cell.addEventListener("keydown",e=>{if(e.key==="Enter"&&cell.classList.contains("dk-classic-focused")){e.preventDefault();play(row);}});
    strip.append(cell);
    if(selection?.key===rowKey&&selection?.start===(event?.start??null))initialCell=cell;
    if(!selection&&!initialCell&&row===sorted[0]&&part.start<=now&&part.end>now)initialCell=cell;
   }
   line.append(station,strip);list.append(line);
   if(!initialRow||selection?.key===rowKey){
    initialRow=row;
    initialEvent=events.find(e=>e.start<=now&&e.end>now)||null;
    if(selection?.key===rowKey)initialEvent=events.find(e=>e.start===selection.start)||initialEvent;
   }
  }
  list.addEventListener("keydown",e=>{if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;const cell=e.target.closest(".dk-classic-cell,.dk-classic-station"),row=cell?.closest(".dk-classic-row");if(!row)return;const buttons=[...row.querySelectorAll(".dk-classic-station,.dk-classic-cell")],index=buttons.indexOf(cell);let target;if(e.key==="ArrowLeft"||e.key==="ArrowRight")target=buttons[index+(e.key==="ArrowLeft"?-1:1)];else{const other=e.key==="ArrowUp"?row.previousElementSibling:row.nextElementSibling;if(other){const candidates=[...other.querySelectorAll(".dk-classic-station,.dk-classic-cell")];if(index===0)target=candidates[0];else{const x=cell.getBoundingClientRect().left+cell.getBoundingClientRect().width/2;target=candidates.slice(1).find(b=>{const r=b.getBoundingClientRect();return x>=r.left&&x<r.right;})||candidates[Math.min(index,candidates.length-1)];}}}if(target){e.preventDefault();target.focus();keyboardMoving=true;try{target.click();}finally{keyboardMoving=false;}}});
  root.append(head,slots,list);grid.append(root);
  if(initialRow){if(!initialCell&&selection?.key===key(initialRow)){const i=sorted.indexOf(initialRow);initialCell=list.children[i]?.querySelector(".dk-classic-station");}choose(initialRow,initialEvent,initialCell);}
  
 }
 return Object.freeze({segments,render});
});
