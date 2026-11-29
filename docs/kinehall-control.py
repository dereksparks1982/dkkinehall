#!/usr/bin/env python3
"""Control the running DK Kinehall desktop player from the same Linux user."""
import argparse
import json
import math
import os
from pathlib import Path
import socket
import stat
import sys

def volume(value):
    n = int(value)
    if not 0 <= n <= 200:
        raise argparse.ArgumentTypeError("Volume must be 0–200")
    return n

def seek(value):
    n = float(value)
    if not math.isfinite(n) or not 0 <= n <= 864000:
        raise argparse.ArgumentTypeError("Invalid seek position in seconds")
    return n

def socket_path():
    root = os.environ.get("XDG_RUNTIME_DIR")
    if not root or not Path(root).is_absolute():
        raise RuntimeError("XDG_RUNTIME_DIR unavailable")
    folder = Path(root) / "dk-kinehall-control"
    for directory in (Path(root), folder):
        st = directory.lstat()
        if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
            raise RuntimeError("Unexpected control socket directory permissions")
    target = folder / "control.sock"
    st = target.lstat()
    if not stat.S_ISSOCK(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise RuntimeError("Unexpected control socket permissions")
    return target

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for command in ("status", "play", "pause", "toggle", "stop", "next", "previous", "mute"):
        sub.add_parser(command)
    sub.add_parser("volume").add_argument("value", type=volume)
    sub.add_parser("seek").add_argument("value", type=seek)
    args = vars(parser.parse_args())
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as conn:
            conn.settimeout(5)
            conn.connect(str(socket_path()))
            conn.sendall((json.dumps(args, allow_nan=False) + "\n").encode())
            data = b""
            while b"\n" not in data:
                chunk = conn.recv(4096)
                if not chunk:
                    raise RuntimeError("Control connection closed without a reply")
                data += chunk
                if len(data) > 8192:
                    raise RuntimeError("Oversized response")
        result = json.loads(data.split(b"\n", 1)[0])
        if not isinstance(result, dict):
            raise RuntimeError("Invalid response")
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result.get("ok") is True else 1
    except (OSError, ValueError, RuntimeError) as error:
        print("DK Kinehall control: " + str(error), file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130

if __name__ == "__main__":
    sys.exit(main())
