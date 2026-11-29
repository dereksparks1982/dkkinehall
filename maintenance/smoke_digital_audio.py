#!/usr/bin/env python3
"""Exercise real local mpv IPC and playback without an HDMI receiver.

Use the already compiled private FFmpeg SDK and isolated audio candidate.
Only creates temporary synthetic audio. Null audio output is NOT a bitstream test.
"""
import json
import os
import re
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

from digital_audio_candidate import candidate_entries

def environment(lib):
    env=dict(os.environ,LD_LIBRARY_PATH=str(lib),LC_ALL="C")
    for name in ("LD_PRELOAD","LD_AUDIT"):
        env.pop(name,None)
    return env

class IPC:
    def __init__(self,sock):
        self.sock=sock
        self.buffer=b""
        self.seq=0
    def request(self,*command):
        self.seq+=1
        request=self.seq
        self.sock.sendall((json.dumps({"command":command,"request_id":request})+"\n").encode())
        deadline=time.monotonic()+3
        while time.monotonic()<deadline:
            if b"\n" not in self.buffer:
                self.sock.settimeout(max(.01,deadline-time.monotonic()))
                data=self.sock.recv(65536)
                if not data:
                    raise RuntimeError("mpv IPC closed")
                self.buffer+=data
                if len(self.buffer)>1024*1024:
                    raise RuntimeError("Oversized IPC reply")
                continue
            line,self.buffer=self.buffer.split(b"\n",1)
            message=json.loads(line)
            if message.get("request_id")!=request:
                continue
            if message.get("error")!="success":
                raise RuntimeError(str(message.get("error")))
            return message.get("data")
        raise TimeoutError("mpv IPC reply timed out")

def wait_for(test,description,seconds=8):
    deadline=time.monotonic()+seconds
    while time.monotonic()<deadline:
        try:
            value=test()
            if value:
                return value
        except RuntimeError:
            pass
        time.sleep(.1)
    raise RuntimeError("Timed out: "+description)

def smoke(root,sdk):
    root=root.resolve(strict=True)
    sdk=sdk.resolve(strict=True)
    candidate_entries(root)
    options=subprocess.check_output([str(root/"bin/mpv"),"--no-config","--list-options"],env=environment(root/"lib"),text=True,timeout=15)
    script_flags=["--"+name+"=no" for name in ("load-scripts","ytdl") if re.search(r"(?m)^\s*--"+name+r"(?:\s|=|$)",options)]
    with tempfile.TemporaryDirectory(prefix="dk-audio-smoke-") as folder:
        sample=Path(folder)/"dual-track.mka"
        subprocess.run([str(sdk/"bin/ffmpeg"),"-nostdin","-v","error","-f","lavfi",
            "-i","sine=frequency=440:sample_rate=48000:duration=20","-f","lavfi",
            "-i","sine=frequency=660:sample_rate=48000:duration=20",
            "-map","0:a","-map","1:a","-c:a","ac3","-b:a","192k",str(sample)],
            env=environment(sdk/"lib"),check=True,timeout=60)
        print("PASS: generated two AC-3 tracks",flush=True)
        with sample.open("rb") as media:
            parent,child=socket.socketpair()
            with parent,child:
                fd=media.fileno()
                args=[str(root/"bin/mpv"),"--no-config",*script_flags,
                      "--autoload-files=no","--access-references=no",
                      "--demuxer=lavf","--no-video","--audio-display=no","--pause",
                      "--terminal=yes","--msg-level=all=v","--idle=no","--aid=1","--ao=null",
                      "--input-ipc-client=fd://"+str(child.fileno()),
                      "--","/proc/self/fd/"+str(fd)]
                with tempfile.TemporaryFile() as log:
                    proc=subprocess.Popen(args,stdin=subprocess.DEVNULL,stdout=log,
                        stderr=log,env=environment(root/"lib"),
                        pass_fds=(fd,child.fileno()))
                    child.close()
                    ipc=IPC(parent)
                    try:
                        def ready_tracks():
                            rows=ipc.request("get_property","track-list") or []
                            return rows if sum(t.get("type")=="audio" for t in rows)==2 else None
                        tracks=wait_for(ready_tracks,"two audio tracks")
                        tracks=[t for t in tracks if t.get("type")=="audio"]
                        if len(tracks)!=2 or {t.get("ff-index") for t in tracks}!={0,1}:
                            raise RuntimeError("Incorrect audio stream mapping: "+str(tracks))
                        print("PASS: inherited media descriptor and exact FFmpeg stream IDs",flush=True)
                        second=next(t["id"] for t in tracks if t["ff-index"]==1)
                        ipc.request("set_property","aid",second)
                        wait_for(lambda:ipc.request("get_property","aid")==second,
                                 "audio track selection")
                        print("PASS: select second soundtrack",flush=True)
                        ipc.request("seek",5,"absolute+exact")
                        wait_for(lambda:abs(float(ipc.request("get_property","time-pos") or -100)-5)<.25,
                                 "paused exact seek")
                        print("PASS: paused seek",flush=True)
                        ipc.request("set_property","pause",False)
                        wait_for(lambda:float(ipc.request("get_property","time-pos") or 0)>5.5,
                                 "playback clock")
                        ipc.request("set_property","pause",True)
                        start=float(ipc.request("get_property","time-pos"))
                        time.sleep(.35)
                        end=float(ipc.request("get_property","time-pos"))
                        if abs(end-start)>.15:
                            raise RuntimeError("Clock advanced while paused")
                        print("PASS: playback clock and pause",flush=True)
                        parent.close()
                        proc.wait(timeout=5)
                        print("PASS: mpv exits on inherited IPC disconnect",flush=True)
                    finally:
                        if proc.poll() is None:
                            proc.kill()
                            proc.wait(timeout=5)
                        if sys.exc_info()[0]:
                            log.seek(0,os.SEEK_END)
                            log.seek(max(0,log.tell()-24000))
                            print("\n=== MPV STARTUP / PLAYBACK LOG ===",file=sys.stderr)
                            print(log.read().decode(errors="replace"),file=sys.stderr)
                            print("mpv exit status:",proc.returncode,file=sys.stderr)
    print("Real mpv local playback smoke test passed. No HDMI bitstream verified.")

if __name__=="__main__":
    if len(sys.argv)!=3:
        raise SystemExit("Usage: smoke_digital_audio.py CANDIDATE PRIVATE_FFMPEG_SDK")
    smoke(Path(sys.argv[1]),Path(sys.argv[2]))
