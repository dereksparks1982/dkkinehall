#!/usr/bin/env python3
"""Maintainer-only, offline-capable mpv build for DK Kinehall digital audio.

Use a clean checkout of the pinned upstream revision, the private LGPL FFmpeg
SDK (PKG_CONFIG_PATH and LD_LIBRARY_PATH), and reviewed dependency notices.
The base general-purpose codec bundle is retained without mixing libraries.
Creates a NEW codec bundle; never modifies the installed application.
"""
from pathlib import Path
import os
import re
import shutil
import subprocess
import sys
import tempfile

from prepare_desktop_codecs import verify, verify_digital_runtime

SOURCE="https://github.com/mpv-player/mpv"
REVISION="41f6a645068483470267271e1d09966ca3b9f413"  # v0.41.0
OPTIONS=("--wrap-mode=nodownload","--auto-features=disabled","-Dgpl=false",
         "-Dcplayer=true","-Dlibmpv=false","-Dalsa=enabled","-Dgl=disabled",
         "-Dlua=disabled","-Dbuild-date=false","-Dbuildtype=release")
SYSTEM_LIBS={"libc.so.6","libm.so.6","libpthread.so.0","libdl.so.2",
             "librt.so.1","libresolv.so.2","ld-linux-x86-64.so.2"}

def output(args,**kwargs):
    return subprocess.run(args,check=True,text=True,stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT,timeout=30,**kwargs).stdout

def dependencies(binary,lib):
    env=dict(os.environ,LC_ALL="C",LD_LIBRARY_PATH=str(lib))
    env.pop("LD_PRELOAD",None)
    env.pop("LD_AUDIT",None)
    listing=output(["ldd",str(binary)],env=env)
    if "not found" in listing:
        raise RuntimeError("Unresolved mpv shared libraries:\n"+listing)
    result={}
    for line in listing.splitlines():
        match=re.match(r"^\s*(\S+)\s+=>\s+(/.*?)\s+\(0x[0-9a-fA-F]+\)",line)
        if not match:
            continue
        name,origin=match.groups()
        if name in SYSTEM_LIBS or name.startswith("libnss_"):
            continue
        if not re.fullmatch(r"[A-Za-z0-9_.+-]+",name):
            raise RuntimeError("Invalid shared library name: "+name)
        path=Path(origin)
        if not path.is_file():
            raise RuntimeError("Missing shared library: "+name)
        result[name]=path
    if not result:
        raise RuntimeError("Expected dynamically linked mpv runtime")
    return result

def build(source,base,notices,destination):
    source,base,notices,destination=(p.resolve() for p in (source,base,notices,destination))
    if destination.exists() or base in destination.parents or source in destination.parents:
        raise RuntimeError("Choose a new output directory outside the inputs")
    if output(["git","-C",str(source),"rev-parse","HEAD"]).strip()!=REVISION:
        raise RuntimeError("mpv checkout does not match pinned v0.41.0 revision")
    if output(["git","-C",str(source),"status","--porcelain","--untracked-files=all"]).strip():
        raise RuntimeError("mpv source checkout must be clean")
    verify(base)
    if not notices.is_dir() or not any(p.is_file() and p.stat().st_size for p in notices.rglob("*")):
        raise RuntimeError("Reviewed linked dependency notices/source information required")
    if any(p.is_symlink() for p in notices.rglob("*")):
        raise RuntimeError("Notice directory must contain regular files")
    destination.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".dk-mpv-",dir=destination.parent) as tmp:
        work=Path(tmp)
        builddir=work/"build"
        env=dict(os.environ,LC_ALL="C")
        if not env.get("PKG_CONFIG_PATH") or not env.get("LD_LIBRARY_PATH"):
            raise RuntimeError("Set PKG_CONFIG_PATH and LD_LIBRARY_PATH to the private LGPL FFmpeg SDK")
        env.pop("LD_PRELOAD",None)
        env.pop("LD_AUDIT",None)
        subprocess.run(["meson","setup",str(builddir),str(source),*OPTIONS],
                       check=True,env=env,timeout=180)
        subprocess.run(["meson","compile","-C",str(builddir),"-j",str(min(8,os.cpu_count() or 2))],
                       check=True,env=env,timeout=1800)
        binary=builddir/"mpv"
        if not binary.is_file():
            raise RuntimeError("mpv CLI was not produced")
        staged=work/"bundle"
        shutil.copytree(base,staged,symlinks=False)
        digital=staged/"digital-audio"
        digital.mkdir()
        lib=digital/"lib"
        lib.mkdir()
        (digital/"bin").mkdir()
        target=digital/"bin/mpv"
        shutil.copy2(binary,target)
        target.chmod(0o755)
        # Resolve against the SDK used to build mpv, not the general player.
        for name,origin in dependencies(binary,env.get("LD_LIBRARY_PATH") or "/nonexistent").items():
            dest=lib/name
            if not dest.exists():
                shutil.copy2(origin,dest)
        dependencies(target,lib)
        notice_dir=digital/"notices"
        if notice_dir.exists():
            raise RuntimeError("Base bundle already has mpv notices; use clean base")
        shutil.copytree(notices,notice_dir/"dependencies")
        shutil.copy2(source/"LICENSE.LGPL",notice_dir/"mpv-LICENSE")
        shutil.copy2(source/"Copyright",notice_dir/"mpv-Copyright")
        if not (notices/"FFmpeg-LICENSE").is_file():
            raise RuntimeError("Reviewed FFmpeg-LICENSE required")
        shutil.copy2(notices/"FFmpeg-LICENSE",notice_dir/"FFmpeg-LICENSE")
        (digital/"MPV_BUILD_INFO.txt").write_text(
            "Source: "+SOURCE+"\nRevision: "+REVISION+
            "\nLicense: LGPL-2.1-or-later\nConfiguration: "+" ".join(OPTIONS)+"\n",
            encoding="utf-8")
        verify(staged,require_digital=True)
        version=verify_digital_runtime(staged,execute=True)
        with (digital/"MPV_BUILD_INFO.txt").open("a",encoding="utf-8") as f:
            f.write("Runtime: "+version+"\n")
        os.replace(staged,destination)
    print("Built candidate codec bundle:",destination)
    print("Physical HDMI acceptance and full license review remain required.")

if __name__=="__main__":
    if len(sys.argv)!=5:
        raise SystemExit("Usage: build_digital_audio_runtime.py MPV_SOURCE BASE_CODEC_BUNDLE DEPENDENCY_NOTICES OUTPUT_BUNDLE")
    build(*map(Path,sys.argv[1:]))
