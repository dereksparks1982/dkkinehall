/* DK Kinehall Network Media: bounded user-saved streams and recent sources.
 * Pure helper. No network requests, credential storage or automatic playback.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.DKNetworkSources=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  const protocols=new Set(["http:","https:","udp:","rtp:","rtsp:","rtsps:",
    "rtmp:","rtmps:","srt:","rist:","ftp:","sftp:","smb:","mms:","mmst:","mmsh:"]);
  const sensitive=/^(?:password|passwd|pwd|token|access_token|refresh_token|apikey|api_key|auth|authorization|secret|signature|sig|key|passphrase|streamid|session|sessionid|credential|credentials|jwt)$/i;
  function source(address,label="",settings={}){
    if(typeof address!=="string"||!address.trim()||address.length>2048||
       /[\x00-\x1f\x7f]/.test(address))throw Error("Invalid network address");
    const parsed=new URL(address.trim());
    if(!protocols.has(parsed.protocol)||!parsed.hostname||parsed.username||
       parsed.password||parsed.hash)throw Error("Only credential-free network addresses can be saved");
    for(const key of parsed.searchParams.keys()){
      if(sensitive.test(key))throw Error("Addresses with access credentials are not stored");
    }
    const clean=/^(?:udp|rtp|rist):\/\/@/i.test(address.trim())?address.trim():parsed.href;
    const name=String(label||"").replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,100)||
      (parsed.hostname+parsed.pathname).slice(0,100);
    const rtsp=["auto","tcp","udp"].includes(settings?.rtspMode)?settings.rtspMode:"auto";
    return Object.freeze({address:clean,label:name,rtspMode:rtsp,
      dash:settings?.dash===true&&["http:","https:"].includes(parsed.protocol)});
  }
  function list(raw,limit=24){
    if(!Array.isArray(raw))return [];
    const result=[],seen=new Set(),cap=Math.max(1,Math.min(32,Math.trunc(limit)||24));
    for(const item of raw){
      if(!item||typeof item!=="object")continue;
      try{
        const entry=source(item.address,item.label,item);
        const id=entry.address+"|"+entry.dash;
        if(seen.has(id))continue;
        seen.add(id);result.push(entry);
        if(result.length>=cap)break;
      }catch(_){}
    }
    return result;
  }
  function add(previous,item,limit=24){
    const entry=source(item.address,item.label,item);
    return list([entry,...list(previous,32)].filter(row=>
      row.address!==entry.address||row.dash!==entry.dash),limit);
  }
  function remove(previous,item,limit=24){
    return list(previous,limit).filter(row=>
      row.address!==item?.address||row.dash!==item?.dash);
  }
  return Object.freeze({source,list,add,remove});
});
