"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const start=host.indexOf("const ARTEX_DASHBOARD="),end=host.indexOf("// Adapted from the HDHomeRun",start);
assert.ok(start>=0&&end>start);
const api=vm.runInNewContext(host.slice(start,end)+"\n({artexHealthResult,checkArtexHealth})",{Buffer,setTimeout,clearTimeout});
function checks(assert,parse){
 assert.equal(parse(200,"application/json",'{"ok":true}').state,"responding");
 assert.equal(parse(200,"application/json; charset=utf-8",'{"ok":true,"service":"artex"}').identityVerified,false);
 for(const [status,type,body] of [[301,"application/json",'{"ok":true}'],[200,"text/html",'{"ok":true}'],[200,"application/json",'{"ok":"true"}'],[200,"application/json",'{"ok":false}'],[200,"application/json","bad"],[200,"application/json","null"],[200,"application/json","[]"]])assert.equal(parse(status,type,body).state,"unexpected");
}
checks(assert,api.artexHealthResult);
const {EventEmitter}=require("node:events");
function mock(status,type,body){
 return {get(url,opts,cb){assert.equal(url,"http://127.0.0.1:8787/api/health");assert.equal(opts.agent,false);assert.equal(opts.headers.Accept,"application/json");const req=new EventEmitter();req.destroy=()=>{};queueMicrotask(()=>{const res=new EventEmitter();res.statusCode=status;res.headers={"content-type":type};res.destroy=()=>{};cb(res);res.emit("data",Buffer.from(body));res.emit("end");});return req;}};
}
(async()=>{assert.equal((await api.checkArtexHealth(mock(200,"application/json",'{"ok":true}'))).state,"responding");assert.equal((await api.checkArtexHealth(mock(302,"application/json",'{"ok":true}'))).state,"unexpected");assert.equal((await api.checkArtexHealth(mock(200,"application/json","x".repeat(8193)))).state,"unexpected");console.log("PASS: ARTEX response classification, fixed endpoint, redirects and response bound");})().catch(error=>{console.error(error);process.exitCode=1;});
