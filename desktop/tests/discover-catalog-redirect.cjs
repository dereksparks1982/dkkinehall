"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const host=fs.readFileSync(path.join(__dirname,"../library-host.cjs"),"utf8");
const from=host.indexOf("function approvedCinemetaCatalog(");
const through=host.indexOf("// User-initiated desktop capture",from);
assert(from>=0&&through>from,"Cinemeta metadata policy must exist");
const policy=host.slice(from,through);
const catalog=(kind)=>"https://v3-cinemeta.strem.io/catalog/"+kind+"/top.json";
const destination=(kind)=>"https://cinemeta-catalogs.strem.io/top/catalog/"+kind+"/top.json";
const payload=Buffer.from(JSON.stringify({metas:[{id:"tt0133093",name:"The Matrix"}]}),"utf8");
function sandboxFor(nextUrl){
 const visited=[];
 const sandbox={
  URL,Buffer,Map,Date,Uint8Array,
  metadataBusy:0,
  AbortSignal:{timeout:()=>({})},
  fetch:async url=>{
   visited.push(String(url));
   if(visited.length===1)return {
    status:307,
    headers:{get:()=>nextUrl},
    body:{cancel:async()=>{}}
   };
   let sent=false;
   return {
    status:200,ok:true,
    headers:{get:name=>name==="content-type"?"application/json":String(payload.length)},
    body:{getReader:()=>({read:async()=>{
     if(sent)return {done:true};
     sent=true;return {done:false,value:payload};
    }})}
   };
  }
 };
 vm.runInNewContext(policy,sandbox,{filename:"metadata-policy.js"});
 return {sandbox,visited};
}
async function run(){
 for(const kind of ["movie","series"]){
  const {sandbox,visited}=sandboxFor(destination(kind));
  const result=await sandbox.metadataRequest(catalog(kind),"json");
  assert.equal(result.ok,true,kind+" catalog should survive 307");
  assert.equal(JSON.parse(result.text).metas[0].name,"The Matrix");
  assert.deepEqual(visited,[catalog(kind),destination(kind)]);
 }
 for(const target of [
  "https://example.com/steal.json",
  destination("series")
 ]){
  const {sandbox,visited}=sandboxFor(target);
  const result=await sandbox.metadataRequest(catalog("movie"),"json");
  assert.equal(result.ok,false,"cross-origin/mismatched catalog redirect must fail");
  assert.equal(result.status,502);
  assert.equal(visited.length,1,"untrusted destination must never be fetched");
 }
 const home=fs.readFileSync(path.join(__dirname,"../../docs/library-home.js"),"utf8");
 assert.match(home,/Outside .* suggestions unavailable/);
 assert.match(home,/Retry outside /);
 console.log("Cinemeta 307 movie/series, redirect isolation and Discover failure UI: PASS");
}
run().catch(error=>{console.error(error);process.exitCode=1;});
