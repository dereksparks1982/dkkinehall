"use strict";
// Integrated Network Media batch: favorites, recent sources and bounded
// network playlists all reuse the original native grants and Up Next queue.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const sources=require(path.join(root,"docs/network-sources.js"));
const playlists=require(path.join(root,"docs/network-playlist.js"));
const player=read("docs/player.js"),html=read("docs/index.html"),css=read("docs/player.css");
new vm.Script(player);
assert.equal(sources.source("https://example.org/movie.m3u8","Movie").label,"Movie");
assert.throws(()=>sources.source("http://user:password@example.org/video"),/credential/i);
assert.throws(()=>sources.source("https://example.org/a?access_token=secret"),/credential/i);
assert.throws(()=>sources.source("file:///etc/passwd"),/address/i);
assert.equal(sources.source("udp://@239.1.1.1:5000").address,"udp://@239.1.1.1:5000");
const original=[sources.source("rtsp://192.168.1.2/live","Cam")];
const duplicate=sources.add(original,sources.source("rtsp://192.168.1.2/live","Cam 2"));
assert.equal(duplicate.length,1);
assert.equal(duplicate[0].label,"Cam 2");
assert.equal(sources.remove(duplicate,duplicate[0]).length,0);
const m3u=playlists.parse("#EXTM3U\n#EXTINF:-1,News\nhttps://example.org/live.m3u8\n#EXTINF:-1,Sport\nrtsp://192.168.1.2/live\n","stations.m3u8");
assert.equal(m3u.length,2);
assert.equal(m3u[0].label,"News");
assert.equal(m3u[1].address,"rtsp://192.168.1.2/live");
const pls=playlists.parse("[playlist]\nTitle2=Second\nFile2=rtmp://example.org/live\nFile1=https://example.org/first\nTitle1=First","my.pls");
assert.equal(pls.length,2);
assert.equal(pls[0].label,"First");
assert.equal(pls[1].label,"Second");
assert.throws(()=>playlists.parse("#EXTM3U\nfile:///etc/shadow","hidden.m3u"),/No supported/);
assert.throws(()=>playlists.parse("#EXTM3U\nhttps://user:pass@example.org/live","creds.m3u"),/No supported/);
assert.throws(()=>playlists.parse("!DOCTYPE","feed.xspf"),/XML|entity|document/i);
assert.throws(()=>playlists.parse("https://example.org","nope.txt"),/Unsupported/);
// A small fake XML DOM checks format traversal without bundling XML packages.
const element=(name,text="",attrs={},children=[])=>({
  localName:name,textContent:text,getAttribute:key=>attrs[key]||null,
  getElementsByTagName(tag){
    const descendants=children.flatMap(node=>[node,...node.getElementsByTagName("*")]);
    return tag==="*"?descendants:descendants.filter(node=>node.localName===tag);
  }
});
const doc=rootNode=>({documentElement:rootNode,getElementsByTagName:()=>[]});
const xml=rootNode=>({parseFromString:()=>doc(rootNode)});
const xspf=element("playlist","",{},[element("track", "",{},[
  element("location","https://example.org/show.mp4"),element("title","Example Show")
])]);
assert.equal(playlists.parse("<playlist/>","show.xspf",xml(xspf))[0].label,"Example Show");
const asx=element("asx","",{},[element("entry","",{},[
  element("title","Radio"),element("ref","",{href:"http://example.org/radio"})
])]);
assert.equal(playlists.parse("<asx/>","radio.asx",xml(asx))[0].label,"Radio");
const wpl=element("smil","",{},[element("body","",{},[
  element("media","",{src:"https://example.org/movie.mp4",name:"Movie"})
])]);
assert.equal(playlists.parse("<smil/>","video.wpl",xml(wpl))[0].label,"Movie");
assert(player.includes("const grantNetworkSource="));
assert(player.includes("await grantNetworkSource(null,row.address,kind)"));
assert(player.includes('if(queueOnly.checked&&state.current>=0)'));
assert(player.includes("window.DKNetworkPlaylist.parse(await file.text(),file.name)"));
assert(player.includes("sourceGroup"));
assert(player.includes("rememberRecent(address,name,datagram)"));
assert(css.includes(".dk-network-source-row"));
assert(html.includes('network-sources.js?v=20261201-network-bundle1'));
assert(html.includes('network-playlist.js?v=20261201-network-bundle1'));
assert(html.includes('player.js?v=20261201-network-bundle2'));
assert(html.indexOf("network-sources.js")<html.indexOf("player.js?v="));
assert(html.indexOf("network-playlist.js")<html.indexOf("player.js?v="));
const sync=read("maintenance/sync_original_runtime.py");
const update=read("maintenance/update_existing_linux.sh");
for(const file of ["network-sources.js","network-playlist.js"]){
  assert(sync.includes(file),"staging requires "+file);
  assert(update.includes(file),"updater requires "+file);
}
console.log("Network favorites, safe recent history, M3U/PLS/XSPF/ASX/WPL parser, native grant and packaging PASS");
