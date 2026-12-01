"use strict";
/* Deterministic source tests. No network, tuner hardware, GUI or Actions. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {Readable}=require("node:stream");
const {gzipSync}=require("node:zlib");
const {normalize,picker,extract}=require("../xmltv-guide-slice.cjs");
const root=path.join(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const xml='<?xml version="1.0"?><tv>'
  +'<channel id="KSNW-DT.us_locals1"><display-name>KSNW-DT</display-name></channel>'
  +'<channel id="KAKE-DT.us_locals1"><display-name>KAKE-DT</display-name></channel>'
  +'<programme channel="KSNW-DT.us_locals1" start="20261130110000 -0600" stop="20261130120000 -0600"><title>Local News</title></programme>'
  +'<programme channel="KAKE-DT.us_locals1" start="20261130110000 -0600" stop="20261130120000 -0600"><title>Second Show</title></programme>'
  +'</tv>';
(async()=>{
 assert.equal(normalize("KSNW-DT.us_locals1"),"KSNWDT");
 assert.equal(normalize("KPTS-HD"),"KPTSHD");
 const p=picker(["KSNW-DT"]);for(let i=0;i<xml.length;i+=11)p.feed(xml.slice(i,i+11));
 const one=p.finish();assert.equal(one.channels,1);assert.equal(one.programmes,1);
 assert(one.text.includes("Local News"));assert(!one.text.includes("Second Show"));
 const gz=gzipSync(Buffer.from(xml)),parts=[];
 for(let i=0;i<gz.length;i+=7)parts.push(gz.subarray(i,i+7));
 const filtered=await extract(Readable.from(parts),{names:["KAKE-DT"],gzip:true});
 assert.equal(filtered.channels,1);assert.equal(filtered.programmes,1);
 assert(filtered.text.includes("Second Show"));assert(!filtered.text.includes("Local News"));
 await assert.rejects(()=>extract(Readable.from(parts),{names:["WILL-NOT-MATCH"],gzip:true}),/requested stations matched/);
 const host=read("desktop/library-host.cjs"),preload=read("desktop/library-preload.cjs");
 const ui=read("docs/live-tv.js"),player=read("docs/player.js"),html=read("docs/index.html");
 const packaging=read("maintenance/library_bundle.py"),sync=read("maintenance/sync_original_runtime.py");
 assert(packaging.includes('GUIDE_SLICE="resources/app/desktop/xmltv-guide-slice.cjs"'));
 assert(sync.includes('archive.extractfile("./resources/app/desktop/xmltv-guide-slice.cjs")'));
 assert(ui.includes("localBroadcastGuideSources=["));
 assert(ui.includes("isWichitaAntenna=()"));
 assert(ui.includes('Refresh Online Local Guide'));
 for(const needle of [
  'require("./xmltv-guide-slice.cjs").extract',
  'ipcMain.handle("dk-live-tv:record-atsc"',
  'function saveAtscPacket(token,stream,chunk)',
  'saveAtscPacket(token,child,chunk)',
  'function endAtscRecording(token=null,reason="")',
  'function sanitizeTVHeaders(input)',
  'function expandTVHlsVariables(text,entry)'
 ])assert(host.includes(needle),"Missing host flow: "+needle);
 assert(preload.includes("liveTvAtscRecord:"));
 assert(preload.includes("onLiveTvAtscRecordingEnd:"));
 assert(ui.includes('localBroadcastGuide="https://epgshare01.online/epgshare01/epg_ripper_US_LOCALS1.xml.gz"'));
 assert(ui.includes('const names=guideTargetNames();'),"EPG slices selected live channels, not entire feeds");
 assert(ui.includes('const localSources=isWichitaAntenna()?'),"Wichita guide falls back to region-matched source");
 assert(ui.includes('const counts=new Map();for(const raw of [...builtinRows.us'),"Builtin TV directories count toward guide source selection");
 assert(ui.includes('readGuideHeader(data.text);'),"Provider-supplied guide URLs are retained");
 assert(ui.includes('Channel unavailable: '),"Unavailable channels explain source errors");
 assert(ui.includes("#EXTVLCOPT:http-user-agent="));
 assert(ui.includes("#EXTVLCOPT:http-referrer="));
 assert(player.includes("media.captureStream?.()"));
 assert(player.includes('source.value="dk-player-video"'));
 assert(player.includes('bridge.liveTvAtscRecord("start"'));
 assert(player.includes('bridge.liveTvAtscRecord("stop"'));
 assert(html.indexOf('id="next"')<html.indexOf('id="recordVideo"'));
 assert(html.indexOf('id="recordVideo"')<html.indexOf('id="mute"'));
 console.log("DK Kinehall large Live TV build: deterministic tests passed");
})().catch(error=>{console.error(error);process.exitCode=1;});
