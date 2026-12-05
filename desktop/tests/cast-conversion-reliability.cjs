"use strict";
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const player=fs.readFileSync(path.join(__dirname,"../../docs/player.js"),"utf8");
const section=(start,end)=>{const a=host.indexOf(start),b=host.indexOf(end,a);assert(a>=0&&b>a);return host.slice(a,b);};
const ctx=vm.createContext({castClosing:false,castPreparation:null,editInputFormats:"mov,matroska",Error});
vm.runInContext(section("const castProfiles=","async function castTranscode(")+"\n"+section("function assertCastPending(","function castRelease("),ctx);
const evalIn=s=>vm.runInContext(s,ctx);
const plan={hasVideo:true,hasAudio:true,video:0,audio:1,hdr:true};
ctx.plan=plan;
for(const output of [null,"/tmp/cast-test.mp4"]){
 ctx.output=output;const a=evalIn('castEncodeArgs(plan,"libx264","720",output)');
 assert(a[a.indexOf("-vf")+1].includes("tonemap=tonemap=mobius"));
 assert.equal(a[a.indexOf("-color_trc")+1],"bt709");
 assert.equal(a[a.indexOf("-f")+1],output?"mp4":"mpegts");
}
ctx.plan={...plan,hdr:false};const sdr=evalIn('castEncodeArgs(plan,"libx264","720")');assert(!sdr[sdr.indexOf("-vf")+1].includes("tonemap"));
ctx.info={streams:[{codec_type:"video",codec_name:"h264",pix_fmt:"yuv420p",height:720,width:1280},{codec_type:"audio",codec_name:"aac",channels:2}],format:{format_name:"mp4"}};
assert.equal(evalIn('castPlan(info,"auto").direct'),true);
ctx.info.streams[1].channels=0;assert.equal(evalIn('castPlan(info,"auto").direct'),false);
ctx.info.streams[1].channels=2;ctx.info.streams[0].width=0;assert.equal(evalIn('castPlan(info,"auto").direct'),false);
let kills=0,closes=0;ctx.pending={cancelled:false,child:{kill(){kills++;}},session:{google:{close(){closes++;}}}};ctx.castPreparation=ctx.pending;
evalIn("assertCastPending(pending)");assert.equal(evalIn("cancelCastPreparation()"),true);assert.equal(kills,1);assert.equal(closes,1);assert.throws(()=>evalIn("assertCastPending(pending)"),/cancelled/);
ctx.castPreparation=null;assert.equal(evalIn("cancelCastPreparation()"),false);
assert.match(host,/session\.commandRevision\|\|0\)===revision/);
assert.match(host,/session\.commandRevision=\(session\.commandRevision\|\|0\)\+1/);
assert.match(player,/Cancel connection \/ conversion/);
console.log("Cast conversion reliability fixtures passed");
