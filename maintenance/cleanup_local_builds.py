#!/usr/bin/env python3
"""Remove only known disposable Kinehall build outputs after checking the installed runtime.

Never remove a library, user data, the project, or unrelated build files.
If the candidate is not installed, run the ordinary updater first.
"""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

from digital_audio_candidate import candidate_entries, PREFIX

KNOWN = {"dk-digital-audio.HSwlXK", "ffmpeg-lgpl-sdk", "ffmpeg-lgpl-8.0.1",
         "mpv-0.41.0", "audio-test", "audio-test-results.txt"}

def digest(stream):
    h=hashlib.sha256()
    while data:=stream.read(1024*1024):
        h.update(data)
    return h.digest()

def verify_installed(app, candidates):
    parts=sorted((app/"_internal").glob("runtime.tar.gz.*"))
    if len(parts)<2 or not (app/"DK Kinehall").is_file():
        raise RuntimeError("Existing DK Kinehall installation not found")
    with tempfile.TemporaryDirectory(prefix="dk-audio-check-") as work:
        temp=Path(work)
        archive=temp/"runtime.tar.gz"
        with archive.open("wb") as out:
            for part in parts:
                with part.open("rb") as src:
                    shutil.copyfileobj(src,out,1024*1024)
        launcher=(app/"DK Kinehall").read_bytes()
        with archive.open("rb") as stream:
            checksum=digest(stream).hex().encode("ascii")
        if launcher.count(checksum)!=1:
            raise RuntimeError("Installed launcher/runtime checksum mismatch")
        payload=temp/"digital-audio"
        installed={}
        with tarfile.open(archive,"r:gz") as tar:
            for member in tar:
                name=member.name.removeprefix("./")
                if not name.startswith(PREFIX) or member.isdir():
                    continue
                relative=Path(name[len(PREFIX):])
                if not member.isfile() or relative.is_absolute() or ".." in relative.parts or name in installed:
                    raise RuntimeError("Unsafe or duplicate audio archive member")
                if member.size>100*1024*1024 or len(installed)>=500:
                    raise RuntimeError("Oversized installed audio runtime")
                target=payload/relative
                target.parent.mkdir(parents=True,exist_ok=True)
                with tar.extractfile(member) as src,target.open("wb") as out:
                    shutil.copyfileobj(src,out,1024*1024)
                target.chmod(member.mode & 0o777)
                installed[name]=target
        if PREFIX+"bin/mpv" not in installed:
            return False
        candidate_entries(payload)
        for root in candidates:
            for name,source in candidate_entries(root).items():
                other=installed.get(name)
                if other is None:
                    return False
                with source.open("rb") as a,other.open("rb") as b:
                    if digest(a)!=digest(b):
                        return False
        print("Installed private audio runtime validated; compiled candidate matches.")
        return True

def main(updater):
    app=Path.home()/"DKLab/Projects/DK Kinehall"
    roots=[Path.home()/"DKLab/Builds",app/".builds"]
    for root in roots:
        if root.is_symlink() or (root.exists() and not root.is_dir()):
            raise RuntimeError("Unexpected build path; refusing cleanup: "+str(root))
    candidates=[root/"dk-digital-audio.HSwlXK" for root in roots
                if (root/"dk-digital-audio.HSwlXK").is_dir()]
    if not verify_installed(app,candidates):
        if not candidates:
            raise RuntimeError("Audio runtime not installed and no compiled candidate remains")
        env=dict(os.environ,DK_KINEHALL_DIR=str(app),
                 DK_KINEHALL_DIGITAL_CANDIDATE=str(candidates[0]),
                 GIT_TERMINAL_PROMPT="0")
        subprocess.run(["bash",str(updater)],env=env,check=True)
        if not verify_installed(app,candidates):
            raise RuntimeError("Updated runtime failed verification; build files preserved")
    for root in roots:
        if not root.is_dir():
            continue
        for child in root.iterdir():
            if child.name not in KNOWN:
                print("Unrelated file retained:",child)
                continue
            if child.is_symlink() or not child.is_dir():
                child.unlink()
            else:
                shutil.rmtree(child)
        if not any(root.iterdir()):
            root.rmdir()
            print("Removed:",root)
        else:
            print("Folder retained only because it contains unrelated files:",root)
    print("SUCCESS: installed audio preserved; known temporary build outputs removed.")

if __name__=="__main__":
    if len(sys.argv)!=2:
        raise SystemExit("Usage: cleanup_local_builds.py UPDATE_SCRIPT")
    main(Path(sys.argv[1]).resolve(strict=True))
