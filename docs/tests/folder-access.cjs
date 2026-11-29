"use strict";
const assert = require("node:assert/strict");
const {scan, playable} = require("../folder-access.js");
const file = name => ({kind:"file",name,getFile:async()=>({
  name, type:"video/mp4", size:20, lastModified:1
})});
const dir = (name, children = []) => ({
  kind:"directory",name,async *entries(){for(const child of children)yield [child.name,child];}
});
(async()=>{
  const root=dir("Media",[
    file("Movie 10.mp4"),file("notes.txt"),file("Movie 2.mkv"),
    dir("Season 1",[file("Episode 2.mp4"),file("Episode 1.mp4"),
      dir("Behind",[file("Featurette.webm")])]),
    file("broken.avi")
  ]);
  const bad=root.entries;
  root.entries=async function*(){for await(const x of bad.call(this)){
    if(x[0]==="broken.avi")yield [x[0],{kind:"file",getFile:async()=>{throw Error("unreadable")}}];
    else yield x;
  }};
  const result=await scan(root);
  assert.deepEqual(result.files.map(x=>x.path),[
    "Movie 2.mkv","Movie 10.mp4","Season 1/Behind/Featurette.webm",
    "Season 1/Episode 1.mp4","Season 1/Episode 2.mp4"
  ]);
  assert.equal(result.truncated,false);
  assert.equal(result.files.length,5);
  assert.equal((await scan(root,{maxFiles:2})).files.length,2);
  assert.equal((await scan(root,{maxFiles:2})).truncated,true);
  assert.equal((await scan(root,{maxDepth:1})).truncated,true);
  assert.equal(playable("test.MKV"),true);
  for(const ext of "bmv|gdv|hnm|tmv|ipu".split("|"))assert.equal(playable("old."+ext.toUpperCase()),true,ext);
  for(const ext of "paf|pdv|dfa|imx|cdg|swf".split("|"))assert.equal(playable("ambiguous."+ext),false,ext);
  assert.equal(playable("camcorder.MOD"),true);
  assert.equal(playable("surveillance.MXG"),true);
  assert.equal(playable("unknown.evc"),false);
  for(const ext of "obu|av1|ogm|m2t|trp|tod|dvr-ms|mj2|mjp2|cine|mlv|dav|dhav|mvi|bfi|c93|rl2|rpl|sga|siff|yop|pmp|jv|mtv|cavs|vc2".split("|"))assert.equal(playable("video."+ext),true,ext);
  assert.equal(playable("script.avs"),false);
  assert.equal(playable("data.seq"),false);
  assert.equal(playable("capture.SER"),true);
  assert.equal(playable("animation.APNG"),true);
  assert.equal(playable("old.H261"),true);
  assert.equal(playable("poster.GIF"),false);
  assert.equal(playable("image.FITS"),false);
  for(const ext of "flx|cdxl|anm|smk|bik|bk2|mve|vmd|str|viv|vivo|nsv|nuv|ivf|h263|h264|264|hevc|h265|265|vvc|h266|266|vc1|mjpeg|mjpg|m1v|pva|gxf|y4m|cpk|thp|wtv|dxa|xmv|4xm|amv|drc|dirac|vqa|ser".split("|"))assert.equal(playable("classic."+ext.toUpperCase()),true,ext);
  assert.equal(playable("not-video.avs"),false);
  assert.equal(playable("camera.R3D"),true);
  assert.equal(playable("cinematic.ROQ"),true);
  assert.equal(playable("single-photo.DNG"),false);
  assert.equal(playable("archival.QT"),true);
  assert.equal(playable("archival.MOV"),true);
  assert.equal(playable("archive.MXF"),true);
  assert.equal(playable("animation.FLI"),true);
  assert.equal(playable("animation.FLC"),true);
  assert.equal(playable("document.pdf"),false);
  await assert.rejects(scan(null),TypeError);
  await assert.rejects(scan(root,{signal:{aborted:true}}),/cancelled/);
  console.log("PASS: folder scanning, nested episodes, ordering, caps, filters and cancellation");
})().catch(error=>{console.error(error);process.exitCode=1});
