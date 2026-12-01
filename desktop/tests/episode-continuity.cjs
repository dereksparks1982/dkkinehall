"use strict";
/* Deterministic episode continuity and source integration checks.
   Run: node desktop/tests/episode-continuity.cjs */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const api=require("../../docs/episode-continuity.js");
const episode=(n,series="Example Show",season=1)=>({
  kind:"tv",series,season,episode:n,id:series+":"+season+":"+n
});
assert(api.sequential(episode(1),episode(2)));
assert(api.sequential(episode(22,"Example Show",1),episode(1,"Example Show",2)));
assert(!api.sequential(episode(1),episode(1)),"same episode is not next");
assert(!api.sequential(episode(2),episode(1)),"cannot auto-go backwards");
assert(!api.sequential(episode(1),episode(2,"Different Show")),"no cross-show autoplay");
assert(!api.sequential({kind:"movie"},episode(2)),"no movie autoplay");
assert(!api.sequential(episode(1),{kind:"movie"}),"no cross-media autoplay");
const flow=api.create(10);
for(let i=1;i<=10;i++){
  const result=flow.acceptAutomatic(episode(i),episode(i+1));
  assert(result.sequential);
  assert.equal(result.count,i);
  assert.equal(result.checkin,i===10,"must prompt on eleventh episode only");
}
assert.equal(flow.count,10);
flow.reset(); // "Yes, keep watching" starts the next ten-episode cycle.
assert.equal(flow.acceptAutomatic(episode(11),episode(12)).count,1);
assert.equal(flow.acceptAutomatic(episode(12),episode(13,"Different Show")).checkin,false);
assert.equal(flow.count,0);
assert.equal(flow.acceptAutomatic(episode(1),episode(2)).count,1);
assert.equal(flow.acceptAutomatic(episode(5),episode(6)).count,1,"manual navigation breaks streak");
assert.throws(()=>api.create(0),RangeError);
const html=read("docs/index.html"),player=read("docs/player.js");
assert(html.indexOf('episode-continuity.js')>=0);
assert(html.indexOf('episode-continuity.js')<html.indexOf('player.js?v='),"helper loads before player");
assert(player.includes('const automaticEpisode=!!window.DKEpisodeContinuity?.sequential(fromEpisode,toEpisode);'));
assert(player.includes('const automaticEpisode=!!window.DKEpisodeContinuity?.sequential(finished,row);'));
assert(player.includes('Date.now()+(automaticEpisode?10000:5000)'),"queued TV gets ten seconds");
assert(player.includes('Date.now()+(automaticEpisode?10000:30000)'),"empty-queue TV gets ten seconds");
assert(player.includes('if(automaticEpisode)void startSuggestedEpisode(true);'),"auto play rather than dismiss");
assert(player.includes('const result=episodeFlow.acceptAutomatic(finished,row);'));
assert(player.includes('const result=episodeFlow.acceptAutomatic(fromEpisode,toEpisode);'));
assert(player.includes('if(result.checkin)requestWatchCheckin('),"prompt on the eleventh episode");
assert(player.includes('deadline=Date.now()+30000'),"viewer check-in is thirty seconds");
assert(player.includes('byId("stop").click();'),"uses existing Stop and resume implementation");
assert(player.includes('pending.playNow();'),"reused queue overlay points to current entry");
assert(player.includes('clearWatchCheckin();episodeFlow?.reset();'),"manual stop clears streak");
assert(!player.includes('episodeFlow?.sequential('),"no call to missing helper method");
console.log("Episode continuity, ten-second autoplay and viewer-presence guards passed");
