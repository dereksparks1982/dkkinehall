"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const start=source.indexOf("  if(entry.virtual){",source.indexOf("async function serveNetwork("));
const end=source.indexOf("  if(entry.atsc)",start);
assert.ok(start>=0&&end>start,"Locate the actual virtual stream branch");
const branch=source.slice(start,end);

const run=new Function("entry","root","req","res","netHTTP","URL","token","networkClients","fail",branch);
function fixture({mime,status=200,method="GET",fast=true,destroyed=false,ended=false}){
 const entry={virtual:"http://127.0.0.1:12345/live",virtualId:"station",clients:new Set()};
 const req={url:"/media/token"+(fast?".webm":""),method};
 let replyDestroyed=false,piped=false,head=null,failed=null,endedResponse=false,format=null,callback=null;
 const res={destroyed,writableEnded:ended,headersSent:false,writeHead(code,headers){head={code,headers};this.headersSent=true;},end(){endedResponse=true;},once(){},destroy(){this.destroyed=true;}};
 const reply={statusCode:status,headers:{"content-type":mime},destroy(){replyDestroyed=true;},on(){},pipe(){piped=true;}};
 const upstream={once(){},setTimeout(){},destroy(){},end(){callback(reply);}};
 const netHTTP={request(target,opts,cb){format=target.searchParams.get("format");callback=cb;return upstream;}};
 run(entry,true,req,res,netHTTP,URL,"token",new Set(),code=>{failed=code;});
 return {head,failed,piped,replyDestroyed,endedResponse,format,failure:entry.failure};
}
const audio=fixture({mime:"audio/webm"});assert.equal(audio.head.headers["Content-Type"],"audio/webm");assert.equal(audio.format,"webm");assert.ok(audio.piped);
const video=fixture({mime:"video/webm; codecs=vp9"});assert.equal(video.head.headers["Content-Type"],"video/webm");assert.ok(video.piped);
const head=fixture({mime:"audio/webm",method:"HEAD"});assert.equal(head.head.headers["Content-Type"],"audio/webm");assert.ok(head.replyDestroyed&&head.endedResponse&&!head.piped);
const legacy=fixture({mime:"video/mp2t",fast:false});assert.equal(legacy.head.headers["Content-Type"],"video/mp2t");assert.equal(legacy.format,null);assert.ok(legacy.piped);
for(const mime of ["text/html",undefined,"video/mp2t"]){const invalid=fixture({mime});assert.equal(invalid.failed,502);assert.equal(invalid.failure,"upstream");assert.ok(invalid.replyDestroyed&&!invalid.piped&&!invalid.head);}
for(const flag of ["destroyed","ended"]){const closed=fixture({mime:"audio/webm",[flag]:true});assert.ok(closed.replyDestroyed&&!closed.piped&&!closed.head);}
const offline=fixture({mime:"text/html",status:404});assert.equal(offline.failed,502);assert.equal(offline.failure,"offline");
console.log("Virtual TV proxy callback: radio, video, HEAD, legacy, MIME rejection, closed response and offline checks passed.");
