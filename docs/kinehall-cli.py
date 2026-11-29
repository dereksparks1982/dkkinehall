#!/usr/bin/env python3
"""DK Kinehall local, standalone command-line media tools (Linux)."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile

PREFIX = "resources/app/"
VERSION = "0.9.4"
CONTAINERS = {".mkv":"matroska", ".mp4":"mp4", ".webm":"webm", ".mov":"mov"}

def local_file(value):
    p = Path(value).expanduser().resolve(strict=True)
    if not p.is_file():
        raise ValueError("Not a local regular file: " + str(p))
    return p

def runtime_member(name, digital):
    name = name.removeprefix("./")
    root = PREFIX + ("digital-audio/" if digital else "")
    if not name.startswith(root):
        return None
    rel = name[len(root):]
    if rel in ({"bin/mpv"} if digital else {"bin/ffmpeg", "bin/ffprobe"}):
        return rel
    if re.fullmatch(r"lib/[A-Za-z0-9_.+-]+\.so(?:\.[A-Za-z0-9_.+-]+)*", rel):
        return rel
    return None

def unpack_runtime(app, work, digital):
    parts = sorted((app / "_internal").glob("runtime.tar.gz.*"))
    if len(parts) < 2 or [p.name for p in parts] != [
        f"runtime.tar.gz.{i:03d}" for i in range(len(parts))
    ]:
        raise RuntimeError("Missing or incomplete installed runtime parts")
    archive = work / "runtime.tar.gz"
    digest = hashlib.sha256()
    with archive.open("xb") as output:
        for part in parts:
            with part.open("rb") as src:
                while chunk := src.read(1024 * 1024):
                    digest.update(chunk)
                    output.write(chunk)
    if (app / "DK Kinehall").read_bytes().count(digest.hexdigest().encode("ascii")) != 1:
        raise RuntimeError("Installed launcher/runtime checksum mismatch")
    root = work / "codecs"
    seen = set()
    total = 0
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar:
            rel = runtime_member(member.name, digital)
            if rel is None:
                continue
            if not member.isfile() or rel in seen or member.size > 300 * 1024**2:
                raise RuntimeError("Invalid bundled codec member: " + member.name)
            seen.add(rel)
            total += member.size
            if len(seen) > 2500 or total > 2 * 1024**3:
                raise RuntimeError("Bundled codec payload exceeds extraction budget")
            target = root / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(member) as src, target.open("xb") as dst:
                shutil.copyfileobj(src, dst, 1024 * 1024)
            target.chmod(0o700 if rel.startswith("bin/") else 0o600)
    archive.unlink()
    required = {"bin/mpv"} if digital else {"bin/ffmpeg", "bin/ffprobe"}
    if not required.issubset(seen):
        raise RuntimeError("Requested bundled codec runtime is not installed")
    return root

def environment(root):
    env = dict(os.environ, LD_LIBRARY_PATH=str(root / "lib"), LC_ALL="C")
    for key in ("LD_PRELOAD", "LD_AUDIT"):
        env.pop(key, None)
    return env

def run(root, name, args):
    child = subprocess.Popen([str(root / "bin" / name), *map(str,args)],
                             env=environment(root), start_new_session=False)
    try:
        code = child.wait()
        return code if code >= 0 else 128 - code
    except KeyboardInterrupt:
        if child.poll() is None:
            child.send_signal(signal.SIGINT)
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()
        return 130
    finally:
        if child.poll() is None:
            child.terminate()
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()

def positive_time(text):
    import math
    value = float(text)
    if not math.isfinite(value) or value < 0:
        raise argparse.ArgumentTypeError("Expected finite non-negative seconds")
    return value

def remux(root, source, destination):
    dest = Path(destination).expanduser().absolute()
    fmt = CONTAINERS.get(dest.suffix.lower())
    if not fmt:
        raise ValueError("Choose an MKV, MP4, MOV or WebM destination")
    if dest.exists() or dest.is_symlink():
        raise FileExistsError("Destination already exists")
    with tempfile.TemporaryDirectory(prefix=".dk-remux-", dir=dest.parent) as folder:
        candidate = Path(folder) / ("output" + dest.suffix)
        code = run(root, "ffmpeg", ["-hide_banner","-nostdin","-n","-protocol_whitelist","file",
                  "-i",source,"-map","0","-c","copy","-f",fmt,candidate])
        if code:
            return code
        if not candidate.is_file() or candidate.stat().st_size == 0:
            raise RuntimeError("Empty remux output")
        # Atomic publication without ever replacing an existing file.
        os.link(candidate, dest)
        return 0

def parser():
    p = argparse.ArgumentParser(description="DK Kinehall headless media tools")
    p.add_argument("--version", action="version", version=VERSION)
    commands = p.add_subparsers(dest="command", required=True)
    probe = commands.add_parser("probe", help="Inspect a local file as JSON")
    probe.add_argument("file")
    play = commands.add_parser("play", help="Play local audio tracks without a window")
    play.add_argument("--start", type=positive_time, default=0)
    play.add_argument("--loop", action="store_true", help="Repeat the audio queue")
    play.add_argument("files", nargs="+")
    decode = commands.add_parser("decode", help="Decode local video/audio to a null sink")
    decode.add_argument("--start", type=positive_time, default=0)
    decode.add_argument("--realtime", action="store_true")
    decode.add_argument("file")
    convert = commands.add_parser("remux", help="Lossless container conversion, no overwrite")
    convert.add_argument("file")
    convert.add_argument("output")
    return p

def main(argv=None):
    args = parser().parse_args(argv)
    def terminate(_signum, _frame):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, terminate)
    try:
        if sys.platform != "linux":
            raise RuntimeError("Standalone CLI requires Linux")
        files = [local_file(p) for p in (args.files if args.command == "play" else [args.file])]
        app = Path(__file__).resolve().parent.parent
        with tempfile.TemporaryDirectory(prefix="dk-kinehall-cli-") as folder:
            root = unpack_runtime(app, Path(folder), args.command == "play")
            if args.command == "probe":
                return run(root,"ffprobe",["-v","error","-protocol_whitelist","file",
                    "-show_format","-show_streams","-show_chapters","-of","json",files[0]])
            if args.command == "play":
                return run(root,"mpv",["--no-config","--load-scripts=no","--ytdl=no",
                    "--autoload-files=no","--access-references=no","--no-video",
                    "--audio-display=no","--terminal=yes","--idle=no",
                    "--start="+str(args.start),"--loop-playlist="+("inf" if args.loop else "no"),
                    "--",*files])
            if args.command == "decode":
                return run(root,"ffmpeg",["-hide_banner","-nostdin","-xerror",
                    "-protocol_whitelist","file",*(["-re"] if args.realtime else []),
                    "-ss",args.start,"-i",files[0],"-map","0:v?","-map","0:a?",
                    "-f","null","-"])
            return remux(root, files[0], args.output)
    except KeyboardInterrupt:
        return 130
    except (OSError, ValueError, RuntimeError, tarfile.TarError) as exc:
        print("DK Kinehall: " + str(exc), file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
