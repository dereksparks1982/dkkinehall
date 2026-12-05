const assert=require("node:assert/strict");
const source=require("../../docs/live-tv-sources.js");
assert.equal(source.sources.worldwide.url,"https://iptv-org.github.io/iptv/index.m3u");
const entries=Array.from({length:13000},(_,i)=>({kind:"url",url:"https://example.org/"+i}));
assert.equal(source.decorate(entries,source.sources.worldwide).length,13000);
assert.equal(source.merge([entries[0],entries[0]]).length,1);
assert.equal(source.decorate([entries[0]],source.sources.worldwide)[0].sourceId,"worldwide");
console.log("Worldwide IPTV source checks passed");
