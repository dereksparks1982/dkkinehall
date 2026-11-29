"use strict";
/* Optional Linux integration acceptance test. No changes to user data, no
 * GitHub Actions, no download, no GUI, no real media files. Run:
 *   node desktop/tests/broadcast-network.cjs
 *   node desktop/tests/broadcast-network.cjs --app-root /path/to/resources/app
 * Optional --electron /path/to/electron exercises Electron's Node-mode host.
 * Optional --rtsp-port PORT targets an already running local RTSP publishing
 * server (e.g. MediaMTX) on 127.0.0.1. No RTSP pass is claimed when skipped.
 */
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const http=require("node:http"),net=require("node:net"),dgram=require("node:dgram"),crypto=require("node:crypto");
const {spawn,execFileSync}=require("node:child_process");
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const args=process.argv.slice(2),option=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
const installed=option("--app-root"),electron=option("--electron"),rtspPort=Number(option("--rtsp-port")||0);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"dk-broadcast-test-"));
const userData=path.join(tmp,"profile"),appRoot=installed?path.resolve(installed):path.join(tmp,"app");
const socketDir=path.join(os.tmpdir(),"dk-kinehall-broadcast-"+process.getuid()+"-"+crypto.createHash("sha256").update(userData).digest("hex").slice(0,24));
const socket=path.join(socketDir,"control.sock");
const children=new Set(),receivers=new Set();let worker=null,workerLog="";
const tools=name=>path.join(appRoot,"bin",name);
const env={...process.env,LD_LIBRARY_PATH:path.join(appRoot,"lib")+path.delimiter+(process.env.LD_LIBRARY_PATH||"")};
function run(name,args,options={}){return execFileSync(tools(name),args,{env,timeout:45000,maxBuffer:16*1024*1024,...options});}
function child(command,args,options={}){
 const proc=spawn(command,args,options);children.add(proc);proc.once("close",()=>children.delete(proc));proc.once("error",()=>{});return proc;
}
function stage(){
 fs.mkdirSync(userData,{mode:0o700});
 if(!installed){
  fs.mkdirSync(path.join(appRoot,"desktop"),{recursive:true});
  fs.mkdirSync(path.join(appRoot,"bin"));
  for(const name of ["codec-host.cjs","codec-policy.cjs","codec-source.cjs"])fs.copyFileSync(path.join(__dirname,"..",name),path.join(appRoot,"desktop",name));
  for(const name of ["ffmpeg","ffprobe"]){const source=execFileSync("which",[name],{encoding:"utf8"}).trim();fs.symlinkSync(source,tools(name));}
 }
 for(const name of ["ffmpeg","ffprobe"])fs.accessSync(tools(name),fs.constants.X_OK);
}
function request(action,payload={}){
 const body=JSON.stringify({version:1,action,payload});
 return new Promise((resolve,reject)=>{
  const req=http.request({socketPath:socket,path:"/control",method:"POST",headers:{"Content-Length":Buffer.byteLength(body),"Content-Type":"application/json"}},res=>{
   const chunks=[];res.on("data",c=>chunks.push(c));res.once("error",reject);
   res.once("end",()=>{try{const row=JSON.parse(Buffer.concat(chunks));if(res.statusCode!==200||!row.ok)throw Error(row.error||"Control failed");resolve(row.value);}catch(e){reject(e);}});
  });req.setTimeout(12000,()=>req.destroy(Error("Control timeout")));req.once("error",reject);req.end(body);
 });
}
async function until(fn,label,ms=20000){
 const end=Date.now()+ms;let last;
 while(Date.now()<end){try{const result=await fn();if(result)return result;}catch(e){last=e;}await sleep(100);}
 throw Error(label+" timed out"+(last?": "+last.message:"")+"\n"+workerLog);
}
async function launch(){
 workerLog="";const executable=electron||process.execPath;
 worker=child(executable,[path.join(appRoot,"desktop","codec-host.cjs"),"--dk-kinehall-broadcast-worker",userData],{env:{...env,...(electron?{ELECTRON_RUN_AS_NODE:"1"}:{})},stdio:["ignore","ignore","pipe"]});
 worker.stderr.on("data",data=>{workerLog=(workerLog+data).slice(-8192);});
 await until(async()=>{if(worker.exitCode!==null)throw Error("Worker exited");return (await request("ping")).running;},"Worker readiness");
 assert.equal(fs.statSync(socketDir).mode&0o777,0o700);
 assert.equal(fs.statSync(socket).mode&0o777,0o600);
}
async function shutdown(){
 if(!worker)return;
 const proc=worker;worker=null;
 if(proc.exitCode===null&&proc.signalCode===null){
  const ended=new Promise(resolve=>proc.once("close",resolve));proc.kill("SIGTERM");
  let timer;try{await Promise.race([ended,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Worker shutdown timeout")),5000);})]);}finally{clearTimeout(timer);}
 }
 assert.equal(proc.exitCode,0,"Worker did not exit cleanly");
 assert(!fs.existsSync(socket),"Worker control socket left behind");
}
function makeFixtures(){
 const files=["red","green","blue"].map(c=>path.join(tmp,c+".mp4"));
 for(let i=0;i<files.length;i++)run("ffmpeg",["-hide_banner","-nostdin","-v","error","-f","lavfi","-i","color=c="+["red","green","blue"][i]+":s=160x90:r=25","-f","lavfi","-i","sine=frequency="+(440+i*110)+":sample_rate=48000","-t","2.4","-c:v","mpeg4","-q:v","5","-c:a","aac","-y",files[i]]);
 return files;
}
async function freePort(host){
 const server=net.createServer();await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,host,resolve);});
 const port=server.address().port;await new Promise(resolve=>server.close(resolve));return port;
}
async function create(files,protocol,host,port,extra={}){
 const name="test-"+protocol+"-"+crypto.randomBytes(4).toString("hex");
 const rows=await request("create",{source:files[0],extra:files.slice(1),options:{name,protocol,host,port,offset:0,audioIndex:0,startAt:0,stopAt:0,repeatDays:0,...extra}});
 const row=rows.find(row=>row.name===name);assert(row);assert.equal(row.playlistCount,files.length);return row;
}
const getRow=async id=>(await request("list")).find(row=>row.id===id);
async function waitPhase(id,phase,ms=20000){return until(async()=>{const row=await getRow(id);if(row?.phase==="error")throw Error(row.error||"Broadcast error");return row?.phase===phase?row:null;},"Channel "+phase,ms);}
async function remove(id){const row=await getRow(id);if(!row)return;if(["scheduled","starting","waiting","sending","stopping"].includes(row.phase)||row.repeatDays){await request("manage",{id,action:"stop"});await waitPhase(id,"stopped",5000);}await request("manage",{id,action:"remove"});}
function download(url){
 return new Promise((resolve,reject)=>{
  const req=http.get(url,res=>{
   if(res.statusCode!==200){res.resume();reject(Error("HTTP status "+res.statusCode));return;}
   const chunks=[];let total=0;
   res.on("data",c=>{total+=c.length;if(total>32*1024*1024)req.destroy(Error("Capture limit"));else chunks.push(c);});
   res.once("error",reject);res.once("end",()=>resolve(Buffer.concat(chunks)));
  });req.setTimeout(30000,()=>req.destroy(Error("HTTP capture timeout")));req.once("error",reject);
 });
}
function verifyCapture(label,buffer,minFrames=150){
 assert(buffer.length>10000,label+" produced no useful media");
 const file=path.join(tmp,label+".ts");fs.writeFileSync(file,buffer);
 const data=JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_packets","-show_entries","stream=index,codec_type,codec_name:packet=stream_index,dts_time","-of","json",file]));
 const video=data.streams.find(s=>s.codec_type==="video"),audio=data.streams.find(s=>s.codec_type==="audio");
 assert.equal(video?.codec_name,"h264");assert.equal(audio?.codec_name,"aac");
 for(const stream of [video,audio]){
  const times=data.packets.filter(p=>p.stream_index===stream.index&&p.dts_time!==undefined).map(p=>Number(p.dts_time));
  assert(times.length>=(stream===video?minFrames:200),label+" lost a substantial part of the playlist");
  for(let i=1;i<times.length;i++){assert(times[i]>times[i-1],label+" non-increasing DTS");assert(times[i]-times[i-1]<.6,label+" timestamp gap");}
 }
 run("ffmpeg",["-hide_banner","-nostdin","-v","error","-xerror","-i",file,"-map","0:v:0","-map","0:a:0","-f","null","-"]);
 // Confirm that all three distinct source pictures arrived in sequence.
 const pixels=run("ffmpeg",["-hide_banner","-nostdin","-v","error","-i",file,"-vf","fps=1,scale=1:1","-pix_fmt","rgb24","-f","rawvideo","pipe:1"]);
 const colors=[];for(let i=0;i+2<pixels.length;i+=3){const p=[pixels[i],pixels[i+1],pixels[i+2]],c=p.indexOf(Math.max(...p));if(colors.at(-1)!==c)colors.push(c);}
 assert.deepEqual(colors,[0,1,2],label+" source order");
 console.log("PASS "+label+": decoded H.264/AAC, all three files in order, monotonic DTS");
}
function rtpPayload(packet){
 assert(packet.length>=12&&(packet[0]>>6)===2,"Invalid RTP packet");
 let start=12+(packet[0]&15)*4;
 if(packet[0]&16){assert(packet.length>=start+4);start+=4+packet.readUInt16BE(start+2)*4;}
 const end=packet.length-((packet[0]&32)?packet.at(-1):0);assert(end>start);
 return packet.subarray(start,end);
}
async function udpReceiver(protocol){
 for(let attempt=0;attempt<20;attempt++){
  const sock=dgram.createSocket("udp4");let ok=true;
  try{await new Promise((resolve,reject)=>{sock.once("error",reject);sock.bind(0,"127.0.0.1",resolve);});}catch(_){ok=false;}
  if(!ok||(protocol==="rtp"&&sock.address().port%2)){try{sock.close();}catch(_){}continue;}
  receivers.add(sock);const packets=[];let bytes=0;
  sock.on("message",packet=>{bytes+=packet.length;if(bytes<32*1024*1024)packets.push(packet);});
  return {sock,port:sock.address().port,read:()=>Buffer.concat(protocol==="rtp"?packets.map(rtpPayload):packets)};
 }
 throw Error("No receiver port");
}
async function main(){
 stage();const files=makeFixtures();await launch();
 await assert.rejects(request("create",{source:files[0],extra:[],options:{name:"invalid",protocol:"bad",port:0}}));
 const host=Object.values(os.networkInterfaces()).flat().find(x=>x&&!x.internal&&(x.family==="IPv4"||x.family===4))?.address;
 assert(host,"HTTP sender requires a local non-loopback IPv4 interface");
 const httpRow=await create(files,"http",host,await freePort(host));
 const ready=await waitPhase(httpRow.id,"waiting");
 // A fresh control connection and two independent HTTP clients must work.
 const [a,b]=await Promise.all([download(ready.receiver),download(ready.receiver)]);
 verifyCapture("http-first",a);verifyCapture("http-second",b);
 assert.equal((await getRow(httpRow.id)).failures,0);await remove(httpRow.id);
 for(const protocol of ["udp","rtp"]){
  const receiver=await udpReceiver(protocol);
  try{const row=await create(files,protocol,"127.0.0.1",receiver.port);await waitPhase(row.id,"finished",35000);await sleep(300);verifyCapture(protocol,receiver.read());await remove(row.id);}
  finally{receiver.sock.close();receivers.delete(receiver.sock);}
 }
 const startAt=Date.now()+60000;
 const scheduled=await create(files,"http",host,await freePort(host),{startAt,stopAt:startAt+60000});
 await shutdown();await launch();const recovered=await getRow(scheduled.id);
 assert.equal(recovered?.phase,"scheduled");assert.equal(recovered?.playlistCount,3);assert.equal(recovered?.receiver,scheduled.receiver);
 await remove(scheduled.id);console.log("PASS schedule recovery and cancellation across worker restart");
 if(rtspPort){
  const route="/dk-test-"+crypto.randomBytes(6).toString("hex");
  const row=await create(files,"rtsp","127.0.0.1",rtspPort,{route});
  await waitPhase(row.id,"sending"); // publisher starts; subscriber may miss initial frames
  const out=path.join(tmp,"rtsp.ts");
  const reader=child(tools("ffmpeg"),["-hide_banner","-nostdin","-v","error","-rtsp_transport","tcp","-i",row.receiver,"-t","3","-c","copy","-f","mpegts",out],{env,stdio:"ignore"});
  const code=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{reader.kill("SIGKILL");reject(Error("RTSP receiver timeout"));},15000);reader.once("close",code=>{clearTimeout(timer);resolve(code);});});
  assert.equal(code,0);await waitPhase(row.id,"finished",35000);
  assert(fs.statSync(out).size>10000);run("ffmpeg",["-hide_banner","-nostdin","-v","error","-xerror","-i",out,"-f","null","-"]);await remove(row.id);console.log("PASS RTSP publication and receiver decode");
 }else console.log("SKIP RTSP: supply --rtsp-port for a local publishing server");
 await shutdown();console.log("PASS clean worker shutdown");
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
 for(const sock of receivers)try{sock.close();}catch(_){}
 if(worker)try{await shutdown();}catch(error){console.error(error);process.exitCode=1;}
 for(const proc of children)try{proc.kill("SIGKILL");}catch(_){}
 // Only this test's uniquely named profile/socket directory is removed.
 fs.rmSync(socketDir,{recursive:true,force:true});fs.rmSync(tmp,{recursive:true,force:true});
});
