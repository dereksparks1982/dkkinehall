/* Subtitle file conversion for native browser text tracks.
   Does not decode subtitles embedded in Matroska containers. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DKSubtitleText = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const clean = input => String(input || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const cueTime = String.raw`(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{1,3})`;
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
    if(encoding!=="auto")return new TextDecoder(encoding,{fatal:true}).decode(data);
    if(data[0]===255&&data[1]===254)return new TextDecoder("utf-16le").decode(data);
    if(data[0]===254&&data[1]===255)return new TextDecoder("utf-16be").decode(data);
    return new TextDecoder("utf-8",{fatal:true}).decode(data);
  }
  function toWebVTT(input, filename) {
    const text = clean(input);
    if(/\.(ass|ssa)$/i.test(filename))return assToVTT(text);
    if (/\.vtt$/i.test(filename)) {
      if (!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(text)) throw new Error("Invalid WebVTT header");
      return text;
    }
    if (!/\.srt$/i.test(filename)) throw new Error("Unsupported subtitle type");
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
  return {toWebVTT,assToVTT,decodeBytes};
});