"use strict";
/* node desktop/tests/vlc-external-audio.cjs */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../.."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const audio=require("../../docs/external-audio.js");
assert.equal(audio.clampDelay(-9000),-5000);
assert.equal(audio.clampDelay(8000),5000);
assert.equal(audio.clampDelay(NaN),0);
assert.equal(audio.targetTime(30,250),29.75);
assert.equal(audio.targetTime(30,-250),30.25);
assert.equal(audio.targetTime(0,500),0);
const listeners={};
const media={paused:true,seeking:false,ended:false,currentTime:12,playbackRate:1,
 addEventListener:(event,fn)=>{listeners[event]=fn}};
let instance,states=[],messages=[],revoked=[],level=0;
class FakeAudio{
 constructor(){instance=this;this.events={};this.readyState=0;this.paused=true;this.volume=1;this.playbackRate=1;this.currentTime=0;this.duration=100;}
 addEventListener(event,fn){this.events[event]=fn}
 load(){}
 pause(){this.paused=true}
 play(){this.paused=false;return Promise.resolve()}
 removeAttribute(){}
}
const track=audio.create({media,createAudio:()=>new FakeAudio(),createURL:()=> "blob:track",
 revokeURL:s=>revoked.push(s),createContext:()=>null,getDelayMs:()=>250,
 onState:(active,name)=>states.push([active,name]),onError:m=>messages.push(m)});
assert.equal(track.active(),false);
assert.equal(track.attach({name:"Alternate.wav"}),true);
instance.readyState=1;instance.events.loadedmetadata();
assert.equal(track.active(),true);
assert.deepEqual(states[0],[true,"Alternate.wav"]);
assert.equal(instance.currentTime,0); // Loaded while paused.
media.paused=false;track.sync(true);
assert.equal(instance.paused,false);
assert.equal(instance.currentTime,11.75);
media.currentTime=30;listeners.seeked();assert.equal(instance.currentTime,29.75);
media.playbackRate=1.25;listeners.ratechange();assert.equal(instance.playbackRate,1.25);
track.setLevel(1.8);assert.equal(instance.volume,1);
media.paused=true;listeners.pause();assert.equal(instance.paused,true);
track.detach();assert.equal(track.active(),false);
assert.deepEqual(revoked,["blob:track"]);assert.deepEqual(states[1],[false,""]);
const player=read("docs/player.js"),index=read("docs/index.html"),pkg=read("maintenance/sync_original_runtime.py");
new vm.Script(player,{filename:"docs/player.js"});
assert(player.includes('const externalSelected=Boolean(externalAudioControl?.active());'));
assert(player.includes('externalAudioControl?.setLevel(userMuted?0:volumePercent/100);'));
assert(player.includes('externalAudioControl?.detach(); // Separate audio must not leak'));
assert(player.includes('externalAudioControl=window.DKExternalAudio.create({'));
assert(index.indexOf("external-audio.js")<index.indexOf("player.js?v="));
assert(pkg.includes('"external-audio.js"'));
console.log("VLC-style external audio source/clock/volume, source routing and loader checks: PASS");
