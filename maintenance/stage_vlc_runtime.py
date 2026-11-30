#!/usr/bin/env python3
"""Stage Ubuntu's existing VLC 3 libraries/plugins privately, without sudo or installing VLC."""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile

BASE=pathlib.Path.home()/".local/share/dk-kinehall"
DEST=BASE/"vlc-runtime"
PACKAGES=["libvlc5","libvlccore9","vlc-data","vlc-plugin-base","vlc-plugin-video-output","vlc-plugin-access-extra","vlc-plugin-video-splitter","vlc-plugin-samba","vlc-plugin-notify"]

def call(args,**kwargs):
    return subprocess.run(args,check=True,**kwargs)

def env_for(root):
    dirs=[p for p in (root/"usr/lib").glob("*") if (p/"libvlc.so.5").exists()]
    if not dirs: raise RuntimeError("libVLC 3 shared library missing")
    env=dict(os.environ)
    env["LD_LIBRARY_PATH"]=str(dirs[0])+":"+str(root/"usr/lib")
    env["VLC_PLUGIN_PATH"]=str(dirs[0]/"vlc/plugins")
    return env

def check(root,helper):
    env=env_for(root)
    out=call(["/usr/bin/python3",str(helper),"--probe"],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=30)
    data=json.loads(out.stdout.splitlines()[-1])
    if not data.get("ready"): raise RuntimeError("libVLC initialization failed")
    return data

def main():
    helper=pathlib.Path(sys.argv[1]).resolve()
    BASE.mkdir(parents=True,exist_ok=True)
    if DEST.exists():
        try:
            print("Private VLC runtime ready:",check(DEST,helper)["version"])
            return
        except Exception: pass
    for tool in ["apt-cache","apt-get","dpkg-deb"]:
        if not shutil.which(tool): raise RuntimeError(tool+" is unavailable")
    packages=[]
    for name in PACKAGES:
        out=call(["apt-cache","policy",name],stdout=subprocess.PIPE,text=True).stdout
        m=re.search(r"Candidate:\s*(\S+)",out)
        if m and m.group(1)!="(none)": packages.append(name)
        elif name in PACKAGES[:5]: raise RuntimeError("Ubuntu package unavailable: "+name)
    # Use APT's real dependency resolver. Stage missing dependencies along
    # with the requested plugin packages; installed system ABI libraries remain host-provided.
    simulation=call(["apt-get","-s","--no-install-recommends","install",*packages],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=60).stdout
    missing=re.findall(r"^Inst\s+(\S+)",simulation,re.M)
    packages=list(dict.fromkeys(packages+missing))
    with tempfile.TemporaryDirectory(prefix=".vlc-stage-",dir=BASE) as temp:
        work=pathlib.Path(temp);root=work/"root";root.mkdir()
        downloads=work/"packages";downloads.mkdir()
        call(["apt-get","download",*packages],cwd=downloads,timeout=420)
        debs=sorted(downloads.glob("*.deb"))
        if not debs: raise RuntimeError("No VLC packages downloaded")
        for deb in debs: call(["dpkg-deb","-x",str(deb),str(root)],timeout=90)
        result=check(root,helper)
        (root/"dk-runtime.json").write_text(json.dumps({"version":result["version"],"packages":[d.name for d in debs]},indent=2)+"\n")
        previous=BASE/".vlc-runtime-previous"
        if previous.exists(): shutil.rmtree(previous)
        if DEST.exists(): DEST.rename(previous)
        try: root.rename(DEST)
        except Exception:
            if previous.exists(): previous.rename(DEST)
            raise
        if previous.exists(): shutil.rmtree(previous)
        print("Private VLC runtime staged:",result["version"])

if __name__=="__main__":
    try: main()
    except Exception as exc:
        print("VLC runtime staging:",exc,file=sys.stderr);sys.exit(1)
