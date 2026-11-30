"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const start=host.indexOf("function professionalAudioPlan("),end=host.indexOf("function conversionTimecodeProbe(",start);
assert.ok(start>=0&&end>start);
const api=vm.runInNewContext(host.slice(start,end)+"\n({professionalAudioPlan,professionalAudioOptions,verifyProfessionalAudio})");
function checks(assert,api){
 const {professionalAudioPlan,professionalAudioOptions,verifyProfessionalAudio}=api;
 const probe={streams:[{index:0,codec_type:"video"},{index:1,codec_type:"audio",channels:6,channel_layout:"5.1"},{index:2,codec_type:"audio",channels:1,channel_layout:"mono"}]};
 const keep=professionalAudioPlan(probe,"preserve",-3,24),mono=professionalAudioPlan(probe,"mono",-3,16);
 assert.equal(keep.expected.length,2);assert.equal(keep.expected[0].channels,6);assert.equal(mono.expected.length,7);assert.equal(mono.filters[11],"pan=mono|c0=c5");assert.equal(mono.filters[13],"pan=mono|c0=c0");
 const options=professionalAudioOptions(["-map","0:0","-map","0:1","-map","0:a:0?","-c:a","aac","-b:a","192k","-ar","44100","-c:v","prores","-f","mov"],keep);
 assert.equal(JSON.stringify(options),JSON.stringify(["-map","0:0","-c:v","prores","-f","mov","-map","0:1","-map","0:2","-c:a","pcm_s24le","-ar","48000"]));
 const out={streams:[{codec_type:"audio",codec_name:"pcm_s24le",sample_rate:"48000",channels:6,channel_layout:"5.1"},{codec_type:"audio",codec_name:"pcm_s24le",sample_rate:"48000",channels:1,channel_layout:"mono"}]};
 assert.equal(verifyProfessionalAudio(out,keep).layoutVerified,true);delete out.streams[0].channel_layout;assert.equal(verifyProfessionalAudio(out,keep).layoutVerified,false);
 out.streams[0].channels=2;assert.throws(()=>verifyProfessionalAudio(out,keep));
 assert.equal(professionalAudioPlan(probe,"preserve",-2,24).expected.length,0);assert.equal(professionalAudioPlan(probe,"preserve",2,24).expected.length,1);
 assert.throws(()=>professionalAudioPlan(probe,"mono",9,24));assert.throws(()=>professionalAudioPlan(probe,"mono",-3,32));
}
checks(assert,api);
console.log("PASS: professional PCM routing and output verification");
