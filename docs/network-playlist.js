/* DK Kinehall Network Media playlist reader.
 * User-selected local UTF-8 files only: no remote fetch or file access.
 * Entries are validated before passing to the existing native stream grants.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.DKNetworkPlaylist=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  const MAX_BYTES=256*1024,MAX_ITEMS=64;
  const schemes=new Set(["http:","https:","udp:","rtp:","rtsp:","rtsps:",
    "rtmp:","rtmps:","srt:","rist:","ftp:","sftp:","smb:","mms:","mmst:","mmsh:"]);
  function extension(name){
    const text=String(name||"").toLowerCase();
    const match=/\.(m3u8?|pls|xspf|asx|wpl)$/.exec(text);
    if(!match)throw Error("Unsupported network playlist format");
    return match[1];
  }
  function address(value){
    const raw=String(value||"").trim();
    if(!raw||raw.length>2048||/[\x00-\x1f\x7f]/.test(raw))return null;
    try{
      const url=new URL(raw);
      if(!schemes.has(url.protocol)||!url.hostname||url.username||url.password||url.hash)return null;
      // Preserve receiver/listener syntax such as udp://@239.1.1.1:5000.
      return /^(udp|rtp|rist):\/\/@/i.test(raw)?raw:url.href;
    }catch(_){return null;}
  }
  function title(value){
    return String(value||"").replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,120);
  }
  function parse(text,name,parser){
    if(typeof text!=="string"||text.length>MAX_BYTES||/[\x00]/.test(text))
      throw Error("Network playlist is empty, too large or not UTF-8 text");
    const ext=extension(name),rows=[],seen=new Set();
    const add=(url,label)=>{
      const safe=address(url);
      if(!safe||seen.has(safe))return;
      seen.add(safe);
      if(rows.length>=MAX_ITEMS)throw Error("Network playlist exceeds 64 unique streams");
      rows.push(Object.freeze({address:safe,label:title(label)||safe.slice(0,100)}));
    };
    if(ext==="m3u"||ext==="m3u8"){
      let label="";
      for(const line of text.replace(/^\uFEFF/,"").split(/\r?\n/)){
        const raw=line.trim();if(!raw)continue;
        if(/^#EXTINF:/i.test(raw)){label=title(raw.includes(",")?raw.slice(raw.lastIndexOf(",")+1):"");continue;}
        if(raw.startsWith("#"))continue;
        add(raw,label);label="";
      }
    }else if(ext==="pls"){
      const values=new Map();let inPlaylist=false;
      for(const line of text.replace(/^\uFEFF/,"").split(/\r?\n/)){
        const raw=line.trim();
        if(/^\[playlist\]$/i.test(raw)){inPlaylist=true;continue;}
        if(!inPlaylist||!raw||/^[;#\[]/.test(raw))continue;
        const match=/^(File|Title)(\d{1,3})\s*=\s*(.*)$/i.exec(raw);
        if(!match)continue;
        const number=Number(match[2]);
        if(number<1||number>256)continue;
        if(!values.has(number))values.set(number,{});
        values.get(number)[match[1].toLowerCase()]=match[3];
      }
      if(!inPlaylist)throw Error("Invalid PLS playlist");
      for(const [key,val]of[...values].sort((a,b)=>a[0]-b[0]))add(val.file,val.title);
    }else{
      if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("External XML entities are not supported");
      const XML=parser||(typeof DOMParser!=="undefined"?new DOMParser():null);
      if(!XML?.parseFromString)throw Error("XML playlist reader unavailable");
      const doc=XML.parseFromString(text,"application/xml");
      if(doc.getElementsByTagName("parsererror").length)throw Error("Invalid playlist XML");
      const root=doc.documentElement;
      const required=ext==="xspf"?"playlist":ext==="asx"?"asx":"smil";
      if(root?.localName?.toLowerCase()!==required)throw Error("Unexpected playlist XML document");
      const tagged=(element,tag)=>Array.from(element.getElementsByTagName("*"))
        .filter(node=>node.localName?.toLowerCase()===tag);
      if(ext==="xspf"){
        for(const track of tagged(root,"track")){
          const location=tagged(track,"location")[0]?.textContent;
          const caption=tagged(track,"title")[0]?.textContent;
          add(location,caption);
        }
      }else if(ext==="asx"){
        for(const entry of tagged(root,"entry")){
          const ref=tagged(entry,"ref")[0];
          const caption=tagged(entry,"title")[0]?.textContent;
          add(ref?.getAttribute("href"),caption);
        }
      }else{
        for(const media of tagged(root,"media"))add(media.getAttribute("src"),media.getAttribute("name"));
      }
    }
    if(!rows.length)throw Error("No supported network stream addresses in playlist");
    return Object.freeze(rows);
  }
  return Object.freeze({parse,address,extension,MAX_BYTES,MAX_ITEMS});
});
