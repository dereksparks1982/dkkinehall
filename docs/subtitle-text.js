/* Subtitle file conversion for native browser text tracks.
   Does not decode subtitles embedded in Matroska containers. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DKSubtitleText = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const clean = input => String(input || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const cueTime = String.raw`(?:(\d{1,6}):)?(\d{2}):(\d{2})[,.](\d{1,3})`;
  const pattern = new RegExp("^\\s*" + cueTime + "\\s*-->\\s*" + cueTime + "(.*)$");
  const format = (hours, minutes, seconds, ms) =>
    String(Number(hours || 0)).padStart(2, "0") + ":" + minutes + ":" +
      seconds + "." + ms.padEnd(3, "0");
  function assTime(value) {
    const m=/^(\d+):(\d{2}):(\d{2})[.](\d{1,3})$/.exec(value.trim());
    if(!m||+m[2]>59||+m[3]>59)return null;
    return format(m[1],m[2],m[3],m[4]);
  }
  function assToVTT(text){
    let events=false,fields=[],cues=[];
    for(const line of text.split("\n")){
      const section=/^\s*\[([^\]]+)\]/.exec(line);
      if(section){events=section[1].toLowerCase()==="events";continue;}
      if(!events)continue;
      const schema=/^\s*Format:\s*(.*)$/i.exec(line);
      if(schema){fields=schema[1].split(",").map(v=>v.trim().toLowerCase());continue;}
      const match=/^\s*Dialogue:\s*(.*)$/i.exec(line);
      if(!match||!fields.length||fields.at(-1)!=="text")continue;
      const values=match[1].split(",");
      if(values.length<fields.length)continue;
      const start=assTime(values[fields.indexOf("start")]||""),end=assTime(values[fields.indexOf("end")]||"");
      if(!start||!end||start===end)continue;
      // Plain text fallback. Do not execute override tags, drawings or effects.
      const raw=values.slice(fields.length-1).join(",");
      if(/\{[^}]*\\p[1-9]\d*[^}]*\}/i.test(raw))continue;
      const body=raw.replace(/\{[^}]*\}/g,"").replace(/\\[Nn]/g,"\n").replace(/\\h/g," ")
        .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").trim();
      if(body)cues.push(start+" --> "+end+"\n"+body);
    }
    if(!cues.length)throw Error("No readable ASS/SSA dialogue found");
    return "WEBVTT\n\n"+cues.join("\n\n")+"\n";
  }
  function decodeBytes(bytes,encoding="auto"){
    const data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);

    const le=data[0]===255&&data[1]===254&&data[2]===0&&data[3]===0;
    const be=data[0]===0&&data[1]===0&&data[2]===254&&data[3]===255;
    if(encoding==="utf-32le"||encoding==="utf-32be"||encoding==="auto"&&(le||be)){
      const little=encoding==="auto"?le:encoding==="utf-32le";
      if(data.length%4||little&&be||!little&&le)throw Error("Invalid UTF-32 subtitle byte order or length");
      if(data.length>8*1024*1024)throw Error("Subtitle exceeds 8 MiB");
      const view=new DataView(data.buffer,data.byteOffset,data.byteLength),parts=[];
      for(let i=le||be?4:0;i<data.length;i+=4){
        const cp=view.getUint32(i,little);
        if(cp>0x10ffff||cp>=0xd800&&cp<=0xdfff)throw Error("Invalid UTF-32 subtitle character");
        parts.push(String.fromCodePoint(cp));
      }
      return parts.join("");
    }
    if(encoding!=="auto")return new TextDecoder(encoding,{fatal:true}).decode(data);
    if(data[0]===255&&data[1]===254)return new TextDecoder("utf-16le",{fatal:true}).decode(data);
    if(data[0]===254&&data[1]===255)return new TextDecoder("utf-16be",{fatal:true}).decode(data);
    return new TextDecoder("utf-8",{fatal:true}).decode(data);
  }
  function stamp(seconds){
    const ms=Math.max(0,Math.round(seconds*1000));
    return String(Math.floor(ms/3600000)).padStart(2,"0")+":"+String(Math.floor(ms/60000)%60).padStart(2,"0")+":"+String(Math.floor(ms/1000)%60).padStart(2,"0")+"."+String(ms%1000).padStart(3,"0");
  }
  function plain(value){
    return String(value).replace(/<br\s*\/?>/gi,"\n").replace(/<[^>]*>/g,"")
      .replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
      .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").trim();
  }
  function legacyToVTT(text,filename,fps){
    const cues=[];
    const add=(a,b,body)=>{if(Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&body)cues.push(stamp(a)+" --> "+stamp(b)+"\n"+body);};
    if(/\.(smi|sami)$/i.test(filename)){
      const matches=[...text.matchAll(/<sync\b[^>]*\bstart\s*=\s*["']?(\d+)["']?[^>]*>([\s\S]*?)(?=<sync\b|$)/gi)];
      matches.forEach((m,i)=>{const a=+m[1]/1000,b=matches[i+1]?+matches[i+1][1]/1000:a+3;add(a,b,plain(m[2]));});
    }else if(/\.(mpl|mpl2)$/i.test(filename)){
      for(const line of text.split("\n")){const m=/^\[(\d+)\]\[(\d+)\](.*)$/.exec(line);if(m)add(+m[1]/10,+m[2]/10,plain(m[3].replace(/(^|\|)\//g,"$1").replace(/\|/g,"\n")));}
    }else if(/^\s*\{\d+\}\{\d+\}/m.test(text)){
      const lines=text.split("\n");let rate=Number(fps);
      for(const line of lines){const m=/^\{(\d+)\}\{(\d+)\}(.*)$/.exec(line);if(!m)continue;
        if(m[1]===m[2]&&(+m[1]===0||+m[1]===1)&&/^\d+(?:\.\d+)?$/.test(m[3].trim())){const declared=Number(m[3]);if(declared>=1&&declared<=240)rate=declared;break;}}
      if(!(rate>=1&&rate<=240))throw Error("Select the source frame rate for this MicroDVD file");
      for(const line of lines){const m=/^\{(\d+)\}\{(\d+)\}(.*)$/.exec(line);if(m)add(+m[1]/rate,+m[2]/rate,plain(m[3].replace(/\{[^}]*\}/g,"").replace(/\|/g,"\n")));}
    }else{
      const parse=v=>{const m=/^(\d+):(\d{2}):(\d{2})[.,](\d{1,3})$/.exec(v.trim());return m?+m[1]*3600 + +m[2]*60 + +m[3] + Number("0."+m[4]):NaN;};
      const lines=text.split("\n");
      for(let i=0;i<lines.length;i++){const m=/^(\d+:\d{2}:\d{2}[.,]\d{1,3})\s*,\s*(\d+:\d{2}:\d{2}[.,]\d{1,3})$/.exec(lines[i].trim());if(!m)continue;let body=[];while(i+1<lines.length&&lines[i+1].trim())body.push(lines[++i]);add(parse(m[1]),parse(m[2]),plain(body.join("\n").replace(/\[br\]/gi,"\n")));}
    }
    if(!cues.length)throw Error("No readable legacy subtitle cues");
    return "WEBVTT\n\n"+cues.join("\n\n")+"\n";
  }
  // VLC parity: import YouTube/SubViewer SBV timestamped captions.
  function sbvToVTT(text){
    const lines=text.split("\n"),cues=[];
    const parse=value=>{
      const match=/^(?:(\d+):)?(\d{1,2}):(\d{2})\.(\d{1,3})$/.exec(value.trim());
      if(!match||Number(match[2])>59||Number(match[3])>59)return null;
      return Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3])+Number(match[4].padEnd(3,"0"))/1000;
    };
    for(let i=0;i<lines.length;i++){
      const pair=/^\s*((?:\d+:)?\d{1,2}:\d{2}\.\d{1,3})\s*,\s*((?:\d+:)?\d{1,2}:\d{2}\.\d{1,3})\s*$/.exec(lines[i]);
      if(!pair)continue;
      const a=parse(pair[1]),b=parse(pair[2]),body=[];
      while(i+1<lines.length&&lines[i+1].trim())body.push(lines[++i]);
      if(a===null||b===null||b<=a||!body.length)continue;
      const cleanText=body.join("\n").replace(/<[^>]*>/g,"").trim();
      if(cleanText)cues.push(stamp(a)+" --> "+stamp(b)+"\n"+cleanText.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"));
    }
    if(!cues.length)throw Error("No readable SBV subtitle cues");
    return "WEBVTT\n\n"+cues.join("\n\n")+"\n";
  }
  // VLC parity: external TTML/DFXP/IMSC timed-text interchange.
  function ttmlToVTT(text){
    // No HTML is rendered from source captions. Keep WebVTT output text-only.
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("TTML document declarations are not supported");
    const xml=new DOMParser().parseFromString(text,"application/xml");
    if(xml.querySelector("parsererror"))throw Error("Malformed TTML subtitle XML");
    const root=xml.documentElement;
    if(root.localName!=="tt")throw Error("Invalid TTML root");
    const parseTime=value=>{
      if(!value)return null;
      const input=String(value).trim();
      const clock=/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(input);
      if(clock){
        if(+clock[2]>59||+clock[3]>59)return null;
        return +(clock[1]||0)*3600 + +clock[2]*60 + +clock[3] + +(clock[4]||"0").padEnd(3,"0")/1000;
      }
      const offset=/^(\d+(?:\.\d+)?)(h|m|s|ms)$/i.exec(input);
      if(offset){const scale={h:3600,m:60,s:1,ms:.001};return +offset[1]*scale[offset[2].toLowerCase()];}
      return null;
    };
    const cues=[];
    const paragraphs=[...root.getElementsByTagName("*")].filter(node=>node.localName==="p");
    for(const p of paragraphs){
      const start=parseTime(p.getAttribute("begin"));
      let end=parseTime(p.getAttribute("end"));
      const duration=parseTime(p.getAttribute("dur"));
      if(end===null&&start!==null&&duration!==null)end=start+duration;
      if(start===null||end===null||start<0||end<=start)continue;
      const extract=node=>{
        let out="";
        for(const child of node.childNodes){
          if(child.nodeType===3||child.nodeType===4)out+=child.nodeValue;
          else if(child.nodeType===1){
            if(child.localName==="br")out+="\n";
            else out+=extract(child);
          }
        }
        return out;
      };
      const body=extract(p).replace(/\r/g,"").trim();
      if(!body)continue;
      const safe=body.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      cues.push(stamp(start)+" --> "+stamp(end)+"\n"+safe);
    }
    if(!cues.length)throw Error("No readable TTML subtitle cues");
    return "WEBVTT\n\n"+cues.join("\n\n")+"\n";
  }
  // VLC parity: synchronized LRC lyrics, including multiple tags per line
  // and optional millisecond offset. Lyrics are converted to plain-text cues.
  function lrcToVTT(text){
    const lines=text.split("\n"),cues=[];
    const offsetTag=/^\s*\[offset:([+-]?\d+)\]\s*$/i;
    let offset=0,order=0;
    for(const line of lines){
      const found=offsetTag.exec(line);
      if(found)offset=Math.max(-600000,Math.min(600000,Number(found[1])))/1000;
    }
    for(const line of lines){
      const tag=/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
      const markers=[...line.matchAll(tag)];
      if(!markers.length)continue;
      const body=line.replace(tag,"").replace(/<\d{1,3}:[0-5]\d(?:[.:]\d{1,3})?>/g,"").trim();
      if(!body)continue;
      const safe=body.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      for(const m of markers){
        const fraction=m[3]||"0";
        const start=Math.max(0,Number(m[1])*60+Number(m[2])+Number(fraction.padEnd(3,"0"))/1000+offset);
        if(Number.isFinite(start))cues.push({start,order:order++,body:safe});
      }
    }
    if(!cues.length)throw Error("No readable synchronized LRC lyrics");
    cues.sort((a,b)=>a.start-b.start||a.order-b.order);
    const result=[];
    for(let i=0;i<cues.length;i++){
      const cue=cues[i];let next=i+1;
      while(next<cues.length&&cues[next].start<=cue.start)next++;
      const end=Math.min(next<cues.length?cues[next].start:Infinity,cue.start+8);
      result.push(stamp(cue.start)+" --> "+stamp(Math.max(end,cue.start+.1))+"\n"+cue.body);
    }
    return "WEBVTT\n\n"+result.join("\n\n")+"\n";
  }

  // Plain-text interchange for older players. Never execute markup or scripts.
  function archiveToVTT(text,kind,options={}){
    const lines=text.split("\n"),rows=[];
    const fps=Number(options.fps);
    const clock=value=>{
      const m=/^(?:(\d+):)?(\d{1,2}):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(value.trim());
      return m&&+m[2]<60?+(m[1]||0)*3600+ +m[2]*60+ +m[3]+Number("0."+(m[4]||"0")):NaN;
    };
    const body=s=>plain(s.replace(/\|/g,"\n"));
    const add=(start,end,value)=>{
      if(Number.isFinite(start)&&start>=0&&(end===null||Number.isFinite(end)&&end>start))
        rows.push({start,end,body:body(value),order:rows.length});
    };
    if(kind==="pjs"){
      for(const line of lines){
        const m=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*"((?:[^"]|"")*)"\s*$/.exec(line);
        if(m)add(+m[1]/10,+m[2]/10,m[3].replace(/""/g,'"'));
      }
    }else if(kind==="vplayer"){
      for(const line of lines){
        const m=/^\s*(\d+:[0-5]\d:[0-5]\d)[:=;](.*)$/.exec(line);
        if(m)add(clock(m[1]),null,m[2]);
      }
    }else if(kind==="aqt"){
      if(!(fps>=1&&fps<=240))throw Error("Select the source frame rate for AQTitle");
      let frame=null,parts=[];
      const flush=()=>{if(frame!==null)add(frame/fps,null,parts.join("\n"));};
      for(const line of lines){
        const m=/^\s*-->>\s*(\d+)\s*$/.exec(line);
        if(m){flush();frame=+m[1];parts=[];}else if(frame!==null)parts.push(line);
      }
      flush();
    }else if(kind==="mpsub"){
      const header=lines.findIndex(line=>/^\s*FORMAT\s*=/i.test(line));
      if(header<0)throw Error("Missing MPSub FORMAT header");
      const unit=lines[header].split("=")[1].trim(),rate=/^TIME$/i.test(unit)?1:Number(unit);
      if(!(rate>=1&&rate<=240))throw Error("Invalid MPSub frame rate");
      let previous=0;
      for(let i=header+1;i<lines.length;i++){
        const m=/^\s*((?:\d+(?:\.\d+)?|\.\d+))\s+((?:\d+(?:\.\d+)?|\.\d+))\s*$/.exec(lines[i]);
        if(!m)continue;
        const start=previous+ +m[1]/rate,end=start+ +m[2]/rate,parts=[];
        previous=end;
        while(i+1<lines.length&&lines[i+1].trim())parts.push(lines[++i]);
        add(start,end,parts.join("\n"));
      }
    }else if(kind==="rt"){
      const marks=[...text.matchAll(/<time\b([^>]*)\/?>/gi)];
      const attr=(s,key)=>new RegExp("\\b"+key+"\\s*=\\s*([\"'])(.*?)\\1","i").exec(s)?.[2];
      for(let i=0;i<marks.length;i++){
        const m=marks[i],a=attr(m[1],"begin"),b=attr(m[1],"end");
        if(!a)continue;
        add(clock(a),b?clock(b):null,text.slice(m.index+m[0].length,marks[i+1]?.index??text.length));
      }
    }else if(kind==="jss"){
      // Basic timestamped JACOSub dialogue; refuse SHIFT rather than mistime it.
      if(lines.some(line=>/^\s*#(?:SHIFT|S)\b/i.test(line)))throw Error("JACOSub SHIFT directives are not supported");
      let resolution=30;
      const time=value=>{
        if(/^@\d+$/.test(value))return +value.slice(1)/resolution;
        const m=/^(\d+):([0-5]\d):([0-5]\d)\.(\d+)$/.exec(value);
        return m&&+m[4]<resolution?+m[1]*3600+ +m[2]*60+ +m[3]+ +m[4]/resolution:NaN;
      };
      for(const line of lines){
        const directive=/^\s*#(?:TIMERES|T)\s+(\d+)\s*$/i.exec(line);
        if(directive){resolution=+directive[1];if(resolution<1||resolution>100000)throw Error("Invalid JACOSub time resolution");continue;}
        const m=/^\s*(@\d+|\d+:\d{2}:\d{2}\.\d+)\s+(@\d+|\d+:\d{2}:\d{2}\.\d+)\s+(.*)$/.exec(line);
        if(m)add(time(m[1]),time(m[2]),m[3].replace(/^D\s+/i,"").replace(/\\[nN]/g,"\n").replace(/\{[^}]*\}/g,""));
      }
    }
    rows.sort((a,b)=>a.start-b.start||a.order-b.order);
    const cues=[];
    for(let i=0;i<rows.length;i++){
      const r=rows[i];
      if(!r.body)continue; // Empty markers still terminate the preceding cue.
      let next=i+1;
      while(next<rows.length&&rows[next].start<=r.start)next++;
      const end=r.end??(rows[next]?.start??r.start+3);
      if(end>r.start)cues.push(stamp(r.start)+" --> "+stamp(end)+"\n"+r.body);
    }
    if(!cues.length)throw Error("No readable "+kind+" subtitle cues");
    return "WEBVTT\n\n"+cues.join("\n\n")+"\n";
  }

  function toWebVTT(input, filename, options={}) {
    const text = clean(input);
    if(text.length>8*1024*1024)throw Error("Subtitle text exceeds 8 MiB");
    const ext=String(filename||"").split(".").pop().toLowerCase();
    if(["pjs","aqt","mpsub","rt","jss","vplayer"].includes(ext))return archiveToVTT(text,ext,options);
    if(["sub","txt"].includes(ext)&&/^\s*FORMAT\s*=/im.test(text))return archiveToVTT(text,"mpsub",options);
    if(["sub","txt"].includes(ext)&&/^\s*\d+:[0-5]\d:[0-5]\d[:=;]/m.test(text))return archiveToVTT(text,"vplayer",options);
    if(ext==="txt"&&/^\s*-->>\s*\d+\s*$/m.test(text))return archiveToVTT(text,"aqt",options);
    if(/\.(ass|ssa)$/i.test(filename))return assToVTT(text);
    if(/\.sbv$/i.test(filename))return sbvToVTT(text);
    if(/\.lrc$/i.test(filename))return lrcToVTT(text);
    if(/\.(ttml|dfxp|xml)$/i.test(filename))return ttmlToVTT(text);
    if(/\.(sub|smi|sami|mpl|mpl2)$/i.test(filename))return legacyToVTT(text,filename,options.fps);
    if (/\.(vtt|webvtt)$/i.test(filename)) {
      if (!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(text)) throw new Error("Invalid WebVTT header");
      return text;
    }
    if (!/\.(srt|utf|webvtt)$/i.test(filename)) throw new Error("Unsupported subtitle type");
    let cues = 0;
    const lines = text.split("\n").map(line => {
      const found = pattern.exec(line);
      if (!found) return line;
      const [all, h1, m1, s1, ms1, h2, m2, s2, ms2, extras] = found;
      if (Number(m1) > 59 || Number(s1) > 59 || Number(m2) > 59 || Number(s2) > 59)
        throw new Error("Invalid subtitle timestamp");
      cues++;
      return format(h1, m1, s1, ms1) + " --> " +
        format(h2, m2, s2, ms2) + extras;
    });
    if (!cues) throw new Error("No subtitle cues found");
    return "WEBVTT\n\n" + lines.join("\n");
  }
  return {toWebVTT,assToVTT,legacyToVTT,sbvToVTT,ttmlToVTT,lrcToVTT,decodeBytes};
});