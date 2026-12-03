#!/usr/bin/env python3
"""Provision the optional DVR helpers without modifying system packages."""
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

def get(url):
    request=urllib.request.Request(url,headers={"User-Agent":"DK-Kinehall-DVR/1"})
    with urllib.request.urlopen(request,timeout=55) as response:
        return response.read(75*1024*1024)

def provision_yt_dlp(target):
    if target.is_file() and os.access(target,os.X_OK):
        print("yt-dlp DVR runtime already installed.")
        return
    architecture={"x86_64":"yt-dlp_linux","aarch64":"yt-dlp_linux_aarch64"}.get(platform.machine())
    if not architecture:
        print("yt-dlp standalone binary not supported on this CPU.")
        return
    base="https://github.com/yt-dlp/yt-dlp/releases/latest/download/"
    try:
        checks=get(base+"SHA2-256SUMS").decode("utf-8")
        expected=next((line.split()[0] for line in checks.splitlines() if line.split()[-1].lstrip("*")==architecture),None)
        if not expected or len(expected)!=64:
            raise RuntimeError("yt-dlp checksum not found")
        binary=get(base+architecture)
        if hashlib.sha256(binary).hexdigest()!=expected:raise RuntimeError("yt-dlp checksum mismatch")
        with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as temp:
            temp.write(binary)
            stage=Path(temp.name)
        stage.chmod(0o755);os.replace(stage,target)
        print("yt-dlp standalone DVR engine installed and checksum verified.")
    except Exception as error:
        print("WARNING: yt-dlp provisioning unavailable:",str(error)[:180])

def provision_p2p(source,target):
    root=source/"desktop"/"dvr"
    inputs=["p2p-helper.cpp","p2p_engine.cpp","p2p_engine.hpp","p2p_stream_server.cpp","p2p_stream_server.hpp"]
    if any(not (root/file).is_file() for file in inputs):
        print("WARNING: DK Media Plus P2P source incomplete; retaining installed helper.")
        return
    digest=hashlib.sha256()
    for file in inputs:
        digest.update(file.encode());digest.update((root/file).read_bytes())
    fingerprint=digest.hexdigest()
    stamp=target.with_name(target.name+".source-sha256")
    if target.is_file() and os.access(target,os.X_OK) and stamp.is_file() and stamp.read_text().strip()==fingerprint:
        print("DK Media Plus P2P helper already current.")
        return
    compiler=shutil.which("g++")
    pkg=shutil.which("pkg-config")
    if not compiler or not pkg:
        print("WARNING: P2P engine requires a C++ compiler and libtorrent-rasterbar development files.")
        return
    flags=subprocess.run([pkg,"--cflags","--libs","libtorrent-rasterbar"],capture_output=True,text=True)
    if flags.returncode:
        print("WARNING: P2P cannot build without libtorrent-rasterbar development files; yt-dlp and TV recording remain usable.")
        return
    root=source/"desktop"/"dvr"
    parts=["p2p-helper.cpp","p2p_engine.cpp","p2p_stream_server.cpp"]
    if any(not (root/file).is_file() for file in parts):
        print("WARNING: DK Media Plus P2P source incomplete.")
        return
    with tempfile.TemporaryDirectory(dir=target.parent) as work:
        executable=Path(work)/"dk-kinehall-p2p"
        command=[compiler,"-std=c++17","-O2","-pthread"]+[str(root/file) for file in parts]+flags.stdout.split()+["-o",str(executable)]
        try:
            subprocess.run(command,check=True,timeout=180,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
            executable.chmod(0o755)
            subprocess.run([str(executable),"--version"],check=True,timeout=3,stdout=subprocess.DEVNULL)
            os.replace(executable,target)
            stamp.write_text(fingerprint+"\n")
            print("DK Media Plus real libtorrent P2P engine installed.")
        except (subprocess.CalledProcessError,subprocess.TimeoutExpired,OSError) as error:
            print("WARNING: P2P engine build unavailable:",str(error)[-220:])

def register_magnet(install):
    app=install/"DK Kinehall"
    if not app.is_file():return
    desktop=Path.home()/".local/share/applications/dk-kinehall-magnet.desktop"
    desktop.parent.mkdir(parents=True,exist_ok=True)
    def quote(value):return '"'+str(value).replace('\\','\\\\').replace('"','\\"')+'"'
    desktop.write_text("[Desktop Entry]\nType=Application\nName=DK Kinehall DVR\nExec="+quote(app)+" %u\nIcon=dk-kinehall-faceted-transparent-v1\nTerminal=false\nNoDisplay=true\nMimeType=x-scheme-handler/magnet;application/x-bittorrent;\nCategories=AudioVideo;\n")
    tool=shutil.which("xdg-mime")
    if tool:
        try:
            subprocess.run([tool,"default",desktop.name,"x-scheme-handler/magnet"],check=True,timeout=9,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            print("Magnet protocol now targets DK Kinehall DVR.")
        except (subprocess.SubprocessError,OSError):
            print("WARNING: Could not set DK Kinehall as default magnet handler.")
if __name__=="__main__":
    if len(sys.argv)!=3:raise SystemExit("Usage: install_dvr_tools_linux.py SOURCE_DIR INSTALL_DIR")
    source=Path(sys.argv[1]); install=Path(sys.argv[2])
    tools=Path.home()/".local/share/dk-kinehall/tools"
    tools.mkdir(parents=True,exist_ok=True,mode=0o700)
    provision_yt_dlp(tools/"yt-dlp")
    provision_p2p(source,tools/"dk-kinehall-p2p")
    register_magnet(install)
