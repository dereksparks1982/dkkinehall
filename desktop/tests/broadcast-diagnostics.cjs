"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const start=host.indexOf("function broadcastDiagnosticReport("),end=host.indexOf("let broadcastInspectionBusy",start);
assert.ok(start>=0&&end>start);
const report=vm.runInNewContext(host.slice(start,end)+"\nbroadcastDiagnosticReport;");
function checks(report){
 const probe={format:{format_name:"mxf",duration:"10.5",bit_rate:"50000000",tags:{TIMECODE:"01:00:00:00"}},streams:[
 {index:0,codec_type:"video",codec_name:"mpeg2video",width:1920,height:1080,pix_fmt:"yuv422p",avg_frame_rate:"30000/1001",r_frame_rate:"60000/1001",field_order:"tt",closed_captions:1,bits_per_raw_sample:"8",color_primaries:"bt709",tags:{timecode:"01:00:00:00"}},
 {index:1,codec_type:"audio",codec_name:"pcm_s24le",sample_rate:"48000",channels:8,channel_layout:"7.1",bits_per_sample:24},
 {index:2,codec_type:"audio",codec_name:"pcm_s16le",sample_rate:"44100",channels:2},
 {index:3,codec_type:"subtitle",codec_name:"eia_608"},
 {index:4,codec_type:"video",codec_name:"mjpeg",disposition:{attached_pic:1}},
 {index:5,codec_type:"data",codec_tag_string:"tmcd",tags:{timecode:"02:00:00;00"}}
 ],chapters:[{}]};
 const r=report(probe,"News.mxf",12345);
 assert.equal(r.summary.videoTracks,1);assert.equal(r.summary.audioTracks,2);assert.equal(r.summary.subtitleTracks,1);assert.equal(r.summary.dataTracks,1);
 assert.equal(r.summary.captionSignal,"detected");assert.equal(r.summary.audio48k,"other-rate");assert.equal(r.summary.timecodeCount,3);
 assert.equal(r.tracks[0].averageRate,"30000/1001");assert.equal(r.tracks[0].bitDepth,8);assert.equal(r.tracks[1].channels,8);assert.equal(r.tracks[1].bitDepth,24);assert.equal(r.chapters,1);
 const m=report({streams:[{index:0,codec_type:"video",avg_frame_rate:"0/0",bits_per_raw_sample:"N/A",closed_captions:0,color_primaries:"unknown"},{index:1,codec_type:"audio",sample_rate:"N/A"}]},"clip",0);
 assert.equal(m.summary.captionSignal,"not-confirmed");assert.equal(m.summary.audio48k,"unknown");assert.equal(m.tracks[0].averageRate,null);assert.equal(m.tracks[0].bitDepth,null);assert.equal(m.tracks[0].colourPrimaries,null);assert.equal(m.file.duration,null);assert.equal(m.file.size,0);
 assert.equal(report({streams:[{index:0,codec_type:"audio",sample_rate:"48000"}]},"a",5).summary.audio48k,"all-48k");
 assert.equal(report({},"empty",1).summary.audio48k,"no-audio");
 assert.equal(report({streams:[{index:0,codec_type:"video",closed_captions:0},{index:1,codec_type:"subtitle",codec_name:"eia_608"}]},"captions",1).summary.captionSignal,"not-confirmed");
 assert.equal(report({streams:[null,{index:-1,codec_type:"video"}]},"bad",1).tracks.length,0);
 console.log("PASS: broadcast track metadata, rational rates, caption uncertainty, timecodes and audio indicators");
}
checks(report);
