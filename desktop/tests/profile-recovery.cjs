"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"../.."),host=fs.readFileSync(path.join(root,"desktop/library-host.cjs"),"utf8");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"dk-profile-recovery-"));
try{
 const file=path.join(tmp,"dk-profiles-v1.json");
 const ctx=vm.createContext({fs,path,randomBytes:require("node:crypto").randomBytes,console,app:{getPath:()=>tmp}});
 const writeStart=host.indexOf("function jfWrite("),writeEnd=host.indexOf("// One desktop power switch",writeStart);
 const profileStart=host.indexOf("const profileFile="),profileEnd=host.indexOf("function profilePageAllowed",profileStart);
 assert(writeStart>=0&&writeEnd>writeStart&&profileStart>=0&&profileEnd>profileStart);
 vm.runInContext(host.slice(writeStart,writeEnd)+host.slice(profileStart,profileEnd),ctx);
 const read=()=>vm.runInContext("readProfiles()",ctx);
 const original=read(), id=original.profiles[1].id;
 assert.equal(original.profiles.length,2);
 const saved=JSON.stringify({...original,defaultId:id});
 fs.writeFileSync(file+".bak",saved);
 fs.writeFileSync(file,"damaged");
 assert.equal(read().profiles[1].id,id);
 assert.equal(read().defaultId,null);
 assert.equal(fs.readFileSync(file+".bak","utf8"),saved);
 assert.equal(fs.readFileSync(path.join(tmp,fs.readdirSync(tmp).find(n=>n.includes(".damaged-"))),"utf8"),"damaged");
 fs.unlinkSync(file);
 assert.equal(read().profiles[1].id,id);
 fs.writeFileSync(file,"bad");fs.writeFileSync(file+".bak","bad backup");
 assert.throws(read,/could not be read/);
 assert.equal(fs.readFileSync(file,"utf8"),"bad");
 console.log("PASS profile recovery");
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
