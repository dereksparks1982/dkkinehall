"use strict";
// Exercise the actual writer extracted from the host, without starting Electron.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),vm=require("node:vm"),{spawn,execFileSync}=require("node:child_process");
const host=fs.readFileSync(path.join(__dirname,"../../desktop/library-host.cjs"),"utf8");
const start=host.indexOf("function flicSpec("),end=host.indexOf("async function convertFlic(",start);
assert.ok(start>=0&&end>start);
const {flicInputOptions,writeFlic}=vm.runInNewContext(host.slice(start,end)+"\n({flicInputOptions,writeFlic})",{Buffer,require});
const ffmpeg=process.argv[2]||"ffmpeg",ffprobe=process.argv[3]||"ffprobe";
const run=(binary,args)=>execFileSync(binary,args,{encoding:"utf8",timeout:60000});
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dk-flic-"));
 try{
  const source=path.join(dir,"source.mp4");
  run(ffmpeg,["-v","error","-f","lavfi","-i","testsrc2=size=320x240:rate=25","-f","lavfi","-i","sine=sample_rate=48000","-t","1.2","-c:v","mpeg4","-c:a","aac",source]);
  for(const [id,height,magic] of [["fli",200,0xaf11],["flc",240,0xaf12]]){
   const dest=path.join(dir,"out."+id),child=spawn(ffmpeg,["-v","error","-i",source,...flicInputOptions(id)],{stdio:["ignore","pipe","inherit"]});
   const done=new Promise(resolve=>{child.once("close",resolve);child.once("error",()=>resolve(-1));});
   try{assert.equal((await writeFlic(id,child.stdout,dest)).count,12);assert.equal(await done,0);}finally{if(child.exitCode===null)child.kill();}
   const header=fs.readFileSync(dest).subarray(0,128);assert.equal(header.readUInt16LE(4),magic);assert.equal(header.readUInt16LE(14),1);
   const data=JSON.parse(run(ffprobe,["-v","error","-count_frames","-show_entries","stream=codec_name,width,height,nb_read_frames,r_frame_rate","-of","json",dest])).streams;
   assert.equal(data.length,1);assert.equal(data[0].codec_name,"flic");assert.equal(data[0].width,320);assert.equal(data[0].height,height);assert.equal(data[0].nb_read_frames,"12");assert.equal(data[0].r_frame_rate,"10/1");
   run(ffmpeg,["-v","error","-xerror","-i",dest,"-f","null","-"]);console.log("PASS:",id);
  }
  await assert.rejects(writeFlic("fli",[Buffer.alloc(10)],path.join(dir,"truncated.fli")),/Incomplete/);
  console.log("PASS: truncated RGB source rejected");
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
