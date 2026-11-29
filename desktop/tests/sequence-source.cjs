"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawnSync}=require("node:child_process");
const {sequencePlan,sequenceInput}=require("../sequence-source.cjs");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dk-sequence-"));
try{
 const first=path.join(dir,"shot0001.dpx");
 for(const ext of ["dpx","exr","tiff","dng"]){
  for(const n of [1,2,3,5])fs.writeFileSync(path.join(dir,"shot"+String(n).padStart(4,"0")+"."+ext),"fixture");
  const plan=sequencePlan(path.join(dir,"shot0001."+ext));
  assert.equal(plan.count,3);assert.equal(plan.start,1);assert.equal(plan.fps,24);
  assert.equal(sequenceInput(plan,1/24).args[7],"2");
  assert.equal(sequenceInput(plan,1/24).remaining,2/24);
  assert.equal(sequencePlan(path.join(dir,"shot0005."+ext)),null);
 }
 fs.writeFileSync(path.join(dir,"photo0001.jpg"),"fixture");
 assert.equal(sequencePlan(path.join(dir,"photo0001.jpg")),null);
 fs.symlinkSync(first,path.join(dir,"shot0004.dpx"));
 assert.equal(sequencePlan(first).count,3);
 console.log("PASS: numbered sequence, gap, seek, still-image and symlink handling");
 if(process.argv.includes("--media")){
  function run(binary,args){const p=spawnSync(binary,args,{encoding:"utf8"});assert.equal(p.status,0,p.stderr);return p.stdout;}
  for(const [ext,pixel] of [["dpx","gbrp10le"],["exr","gbrpf32le"],["tiff","rgb48le"]]){
   const pattern=path.join(dir,"real%04d."+ext);
   run("ffmpeg",["-v","error","-y","-f","lavfi","-i","testsrc2=size=64x48:rate=24","-frames:v","4","-c:v",ext,"-pix_fmt",pixel,"-threads","1",pattern]);
   const plan=sequencePlan(path.join(dir,"real0001."+ext));assert.equal(plan.count,4);
   const input=sequenceInput(plan,1/24);
   const report=JSON.parse(run("ffprobe",["-v","error",...input.args,"-count_frames","-show_entries","stream=nb_read_frames,codec_name","-of","json"]));
   assert.equal(report.streams[0].codec_name,ext);assert.equal(report.streams[0].nb_read_frames,"3");
   run("ffmpeg",["-v","error","-xerror",...input.args,"-t",String(input.remaining),"-pix_fmt","yuv420p","-f","null","-"]);
   console.log("PASS: "+ext+" sequence, seek and decode");
  }
 }
}finally{fs.rmSync(dir,{recursive:true,force:true});}
