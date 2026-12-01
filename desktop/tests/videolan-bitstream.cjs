"use strict";
/* Genuine upstream VideoLAN biTStream, rather than DK-owned PAT/PMT parsing.
 * This test verifies exact upstream blobs and compiles/runs the actual ATSC
 * section decoder with synthetic valid and deliberately corrupted PSI tables.
 * Never opens a real tuner.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const os=require("node:os"),crypto=require("node:crypto");
const {spawnSync}=require("node:child_process");
const root=path.resolve(__dirname,"../..");
const vendor=path.join(root,"desktop/dvb/vendor");
const bitstream=path.join(vendor,"bitstream");
const known={
 "common.h":"e504a88c062338dc4cf2e0699fd948ca5d6cf96a",
 "mpeg/ts.h":"637c2c95bfc6142093ccd2ed2ea846b4def8a3b7",
 "mpeg/psi/psi.h":"f844720d533141f0e5be80de07e189f1fe9859d6",
 "mpeg/psi/pat.h":"f245de11c3ca8b6def67d743eb160950ad4ff234",
 "mpeg/psi/descriptors.h":"1b9194896c9775460dc2c721e60da2b4033512ec",
 "mpeg/psi/pmt.h":"ba07c9c60a0e062ca4ac30f916f39df4051a7ddd",
 "COPYING":"fb7e3564ab35794150f40c92bcb7ae2ca2c65e3a"
};
for(const [relative,sha] of Object.entries(known)){
 const bytes=fs.readFileSync(path.join(bitstream,relative));
 const gitSha=crypto.createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0")).update(bytes).digest("hex");
 assert.equal(gitSha,sha,"Upstream VideoLAN file was changed or differs from pinned revision: "+relative);
}
const transport=fs.readFileSync(path.join(root,"desktop/dvb/atsc_stream.hpp"),"utf8");
const bundler=fs.readFileSync(path.join(root,"maintenance/library_bundle.py"),"utf8");
assert(transport.includes("#include <bitstream/mpeg/psi/pat.h>"));
assert(transport.includes("#include <bitstream/mpeg/psi/pmt.h>"));
assert(transport.includes("patn_get_program(entry)"));
assert(transport.includes("patn_get_pid(entry)"));
assert(transport.includes("pmt_get_pcrpid(pmt.data())"));
assert(transport.includes("pmtn_get_pid(es)"));
assert(transport.includes("psi_check_crc(bytes.data())"));
assert(bundler.includes('str(source/"vendor")'));
assert(bundler.includes("VideoLAN-biTStream-LICENSE.txt"));

const compiler=process.env.CXX||"c++";
const found=spawnSync(compiler,["--version"],{encoding:"utf8",timeout:10000});
if(found.error?.code==="ENOENT"){
 console.log("PASS: upstream blobs and source wiring; C++ runtime test SKIPPED (compiler unavailable)");
 process.exit(0);
}
if(found.error||found.status!==0)throw new Error("C++ compiler probe failed");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"dk-bitstream-"));
try{
 const binary=path.join(tmp,"atsc-stream-test");
 const build=spawnSync(compiler,["-std=c++17","-O2","-Wall","-Wextra","-I",vendor,
     path.join(root,"desktop/dvb/tests/atsc_stream_test.cpp"),"-o",binary],
     {encoding:"utf8",timeout:120000});
 assert.equal(build.status,0,"VideoLAN ATSC unit-test compilation failed:\n"+(build.stderr||"")+"\n"+(build.error?.message||""));
 const run=spawnSync(binary,[],{encoding:"utf8",timeout:10000});
 assert.equal(run.status,0,"VideoLAN ATSC unit-test failed:\n"+(run.stderr||""));
 assert(run.stdout.includes("ATSC PAT/PMT selection"));
 console.log("PASS: pinned VideoLAN source, C++ compile, real PAT/PMT decode, CRC and bounds checks");
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
