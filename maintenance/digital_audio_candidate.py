"""Local maintainer acceptance only: stage an isolated digital audio candidate.

Do not publish the result as a release until licensing, supported Linux ABI
and real HDMI receiver acceptance have been completed.
"""
import os
from pathlib import Path
import re
import subprocess
import sys

PREFIX="resources/app/digital-audio/"
FFMPEG_LIBS=("avcodec","avformat","avfilter","avutil","swresample","swscale")

def candidate_entries(root):
    root=Path(root).resolve(strict=True)
    mpv=root/"bin/mpv"
    lib=root/"lib"
    if not mpv.is_file() or not os.access(mpv,os.X_OK) or not lib.is_dir():
        raise RuntimeError("Missing candidate mpv or private libraries")
    entries={}
    for folder in ("bin","lib","notices"):
        directory=root/folder
        if not directory.is_dir():
            raise RuntimeError("Missing candidate directory: "+folder)
        for member in directory.rglob("*"):
            if member.is_symlink():
                raise RuntimeError("Candidate must contain regular files, not links")
            if member.is_file():
                if member.stat().st_size>100*1024*1024:
                    raise RuntimeError("Oversized digital candidate file")
                entries[PREFIX+member.relative_to(root).as_posix()]=member
    if len(entries)>500 or sum(p.stat().st_size for p in entries.values())>300*1024*1024:
        raise RuntimeError("Oversized digital candidate")
    if not all((root/"notices"/name).is_file() and (root/"notices"/name).stat().st_size>0 for name in ("mpv-LICENSE","FFmpeg-LICENSE")):
        raise RuntimeError("Candidate license texts missing")
    with mpv.open("rb") as f:
        head=f.read(20)
    if head[:6]!=b"\x7fELF\x02\x01" or head[18:20]!=b"\x3e\x00":
        raise RuntimeError("Expected x86-64 Linux mpv")
    env=dict(os.environ,LD_LIBRARY_PATH=str(lib),LC_ALL="C")
    for name in ("LD_PRELOAD","LD_AUDIT"):
        env.pop(name,None)
    def run(args):
        return subprocess.check_output(args,env=env,stderr=subprocess.STDOUT,text=True,timeout=20)
    listing=run(["ldd",str(mpv)])
    if "not found" in listing:
        raise RuntimeError("Unresolved digital candidate library")
    system={"libc.so.6","libm.so.6","libpthread.so.0","libdl.so.2","librt.so.1","libresolv.so.2","ld-linux-x86-64.so.2"}
    for name, origin in re.findall(r"(?m)^\s*(\S+)\s+=>\s+(/.*?)\s+\(0x[0-9a-fA-F]+\)",listing):
        if name not in system and not name.startswith("libnss_") and Path(origin).resolve().parent!=lib:
            raise RuntimeError("Missing private dependency: "+name)
    for stem in FFMPEG_LIBS:
        match=re.search(r"(?m)^\s*lib"+stem+r"\.so\.\d+\s+=>\s+(/.*?)\s+\(0x[0-9a-fA-F]+\)",listing)
        if not match or Path(match[1]).resolve().parent!=lib:
            raise RuntimeError("Digital candidate resolved nonprivate FFmpeg library: "+stem)
        license_text=run([sys.executable,"-c",
            "import ctypes,sys; f=getattr(ctypes.CDLL(sys.argv[1]),sys.argv[2]); f.restype=ctypes.c_char_p; print(f().decode())",
            match[1],stem+"_license"])
        if not license_text.strip().startswith("LGPL"):
            raise RuntimeError("Non-LGPL FFmpeg library: "+stem)
    version=run([str(mpv),"--no-config","--version"])
    if not re.search(r"(?m)^mpv v0\.41\.0\b",version):
        raise RuntimeError("Unexpected candidate mpv version")
    if not re.search(r"(?m)^\s*alsa\s",run([str(mpv),"--no-config","--ao=help"])):
        raise RuntimeError("Candidate has no ALSA output")
    options=run([str(mpv),"--no-config","--list-options"])
    for option in ("audio-spdif","audio-device","input-ipc-client","access-references","audio-fallback-to-null"):
        if not re.search(r"(?m)^\s*--"+re.escape(option)+r"(?:\s|=|$)",options):
            raise RuntimeError("Candidate lacks mpv option: "+option)
    manifest=root/"MPV_BUILD_INFO.txt"
    if manifest.is_file():
        entries[PREFIX+"MPV_BUILD_INFO.txt"]=manifest
    print("Verified local digital audio candidate:",root)
    return entries
