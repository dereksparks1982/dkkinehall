/* Local, bounded notification journal. Toasts are opt-in and never persistent. */
(()=>{"use strict";
if(!window.DKLibraryBridge?.internalPages||!window.DKProfile)return;
const root=document.documentElement,key=DKProfile.key("dk-media-window.notice-history.v1"),pref=DKProfile.key("dk-media-window.show-notices.v1");
const source=location.pathname.endsWith("/index.html")?"Player":"Library";
const read=k=>{try{return localStorage.getItem(k);}catch(_){return null;}};
const write=(k,v)=>{try{localStorage.setItem(k,v);}catch(_){}};
const enabled=()=>read(pref)==="on";
function rows(){try{const r=JSON.parse(read(key)||"[]");return Array.isArray(r)?r.filter(x=>x&&typeof x.message==="string"&&typeof x.at==="string").slice(-200):[];}catch(_){return [];}}
function clean(value){return String(value||"").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\b(?:https?|rtsp|rtmp|file):\/\/\S+/gi,"[URL omitted]").replace(/(?:\/home\/|\/media\/|\/mnt\/|\/run\/media\/)[^\n]+/g,"[local path omitted]").replace(/\b(?:token|password|api[_-]?key|authorization)\s*[:=]\s*\S+/gi,"[credential omitted]").trim().slice(0,400);}
function append(value){const message=clean(value);if(!message)return;const r=rows(),last=r.at(-1);if(last?.source===source&&last.message===message&&Date.now()-Date.parse(last.at)<5000)return;r.push({at:new Date().toISOString(),source,message});write(key,JSON.stringify(r.slice(-200)));}
let timer=null,last="",lastShown=0;
const node=document.getElementById(source==="Player"?"status":"libraryStatus");
function hide(){clearTimeout(timer);timer=null;node?.classList.add("dk-notice-expired");}
function apply(){root.dataset.dkShowNotices=enabled()?"yes":"no";if(!enabled())hide();}
function update(){
 const message=[...node.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(" ").trim();
 if(message===last)return;last=message;if(!message){hide();return;}
 append(message);
 if(!enabled())return;
 // New messages cannot indefinitely extend a visible toast; frequent progress is logged.
 if(!timer&&Date.now()-lastShown>=6000){lastShown=Date.now();node.classList.remove("dk-notice-expired");timer=setTimeout(hide,4000);}
}
if(node){node.classList.add("dk-notice-expired");new MutationObserver(update).observe(node,{childList:true,subtree:true,characterData:true});}
apply();window.addEventListener("storage",e=>{if(e.key===pref)apply();});
function panel(){
 const section=document.createElement("section"),heading=document.createElement("h3"),label=document.createElement("label"),toggle=document.createElement("input"),pre=document.createElement("pre"),actions=document.createElement("div");
 heading.textContent="Notification history";toggle.type="checkbox";toggle.checked=enabled();toggle.onchange=()=>{write(pref,toggle.checked?"on":"off");apply();};
 label.append(toggle,document.createTextNode(" Show brief on-screen notifications (4 seconds)"));
 pre.style.cssText="white-space:pre-wrap;overflow:auto;max-height:300px;overflow-wrap:anywhere";
 const report=()=>rows().map(x=>x.at+" | "+x.source+" | "+x.message).join("\n");
 function refresh(){pre.textContent=report()||"No notifications recorded.";}
 const button=(name,fn)=>{const b=document.createElement("button");b.type="button";b.className="btn";b.textContent=name;b.onclick=fn;actions.append(b);};
 button("Refresh history",refresh);
 button("Export notification report",()=>{const url=URL.createObjectURL(new Blob(["DK Media Window notification report\n"+report()],{type:"text/plain"}));const a=document.createElement("a");a.href=url;a.download="dk-notification-report.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 button("Clear history",()=>{if(confirm("Clear the local notification history?")){write(key,"[]");refresh();}});
 const note=document.createElement("p");note.className="helper";note.textContent="Local history, up to 200 messages. Common URLs, paths and credential patterns are removed; review the report before sharing.";
 section.append(heading,label,note,actions,pre);refresh();return section;
}
window.DKNotificationHistory=Object.freeze({panel,append,enabled});
})();
