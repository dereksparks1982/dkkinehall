"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const crypto=require("node:crypto"),os=require("node:os");
const {spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"../..");
const base=path.join(root,"desktop/broadcast");
const vendor=path.join(base,"vendor/bitstream");
const pinned={
 "common.h":"e504a88c062338dc4cf2e0699fd948ca5d6cf96a",
 "mpeg/ts.h":"637c2c95bfc6142093ccd2ed2ea846b4def8a3b7",
 "mpeg/psi/psi.h":"f844720d533141f0e5be80de07e189f1fe9859d6",
 "mpeg/psi/descriptors.h":"1b9194896c9775460dc2c721e60da2b4033512ec",
 "scte/35.h":"1488b2e6fa9a2e26791650b5def5accd483152f9",
 "COPYING":"fb7e3564ab35794150f40c92bcb7ae2ca2c65e3a"
};
for(const [file,sha] of Object.entries(pinned)){
 const bytes=fs.readFileSync(path.join(vendor,file));
 assert.equal(crypto.createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0")).update(bytes).digest("hex"),
   sha,"Third-party VideoLAN header must remain unmodified: "+file);
}
const source=fs.readFileSync(path.join(base,"scte35-scan.hpp"),"utf8");
const host=fs.readFileSync(path.join(root,"desktop/library-host.cjs"),"utf8");
const player=fs.readFileSync(path.join(root,"docs/player.js"),"utf8");
const builder=fs.readFileSync(path.join(root,"maintenance/library_bundle.py"),"utf8");
assert(source.includes("#include <bitstream/scte/35.h>"));
assert(source.includes("scte35_validate(bytes.data())"));
assert(source.includes("scte35_get_command_type(bytes.data())"));
assert(host.includes('report.cueScan={status:"scanned",...cues}'));
assert(host.includes('if(/\\.(?:ts|mpegts|m2t)$/i.test(file))'));
assert(player.includes('section("SCTE-35 broadcast cues"'));
assert(builder.includes('self.prepare_scte35()'));
assert(builder.includes('self.add_scte35(archive)'));
assert(builder.includes("VideoLAN-SCTE35-LICENSE.txt"));
const originalDvb=fs.readFileSync(path.join(root,"desktop/dvb/atsc_stream.hpp"),"utf8");
assert(originalDvb.includes("for(size_t i=8;i+4<=pat.size()-4;i+=4)"),
       "Do not replace the original ATSC PAT parser");
assert(originalDvb.includes("while(offset+5<=end && pids.size()<32)"),
       "Do not replace the original PMT parser");
const cxx=process.env.CXX||"c++";
const found=spawnSync(cxx,["--version"],{encoding:"utf8",timeout:10000});
if(found.error?.code==="ENOENT"){
 console.log("SCTE35: upstream unchanged and original playback preserved; native test SKIPPED (compiler absent)");
 process.exit(0);
}
assert.equal(found.status,0,"Cannot query C++ compiler");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"dk-scte35-"));
try{
 const scanner=path.join(tmp,"dk-scte35"),test=path.join(tmp,"test-scte35");
 const build=(source,destination)=>spawnSync(cxx,["-std=c++17","-O2","-Wall","-Wextra","-I",
   path.join(base,"vendor"),source,"-o",destination],{encoding:"utf8",timeout:120000});
 const a=build(path.join(base,"scte35-scan.cpp"),scanner);
 assert.equal(a.status,0,a.stderr||a.error?.message||"Native scanner compile failed");
 const b=build(path.join(base,"tests/scte35-scan-test.cpp"),test);
 assert.equal(b.status,0,b.stderr||b.error?.message||"Native test compile failed");
 const result=spawnSync(test,[],{encoding:"utf8",timeout:10000});
 assert.equal(result.status,0,result.stderr||"Native SCTE-35 test failed");
 console.log("SCTE35: upstream unchanged, new scanner compiled, TS time signal/PTS/CRC tests passed");
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
