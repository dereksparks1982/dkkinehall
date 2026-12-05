#!/usr/bin/env python3
"""Read-only Linux posture detection. No device grabs, permission changes or events written."""
import fcntl
import json
import os
from pathlib import Path
import re
import sys

SW_TABLET_MODE = 1
EV_SW = 5

def bit(words, index):
    try:
        value = int("".join(word.zfill(16 if sys.maxsize > 2**32 else 8)
                            for word in words.split()), 16)
        return bool(value & (1 << index))
    except ValueError:
        return False

def switch_state(device):
    # EVIOCGSW(len): _IOC(_IOC_READ, 'E', 0x1b, len), x86/arm Linux.
    buf = bytearray(8)
    request = (2 << 30) | (len(buf) << 16) | (ord("E") << 8) | 0x1b
    fd = os.open(str(device), os.O_RDONLY | os.O_NONBLOCK | os.O_CLOEXEC)
    try:
        fcntl.ioctl(fd, request, buf, True)
        return bool(buf[0] & (1 << SW_TABLET_MODE))
    finally:
        os.close(fd)

def classify(model, names, switches, unreadable=False):
    known = set(switches)
    if len(known) == 1:
        return {"mode": "tablet" if True in known else "desktop", "source": "tablet-switch"}
    if len(known) > 1 or unreadable:
        return {"mode": "unknown", "source": "switch-unavailable"}
    # Only known detachable Surface Pro family, not a Surface Laptop/Go or arbitrary tablet.
    if re.search(r"\bsurface pro (?:[4-9]|1[01])\b", model, re.I):
        if any(re.search(r"surface.*(?:type cover|signature keyboard|pro keyboard)|(?:type cover|signature keyboard)", n, re.I) for n in names):
            return {"mode": "desktop", "source": "surface-cover"}
        # A missing cover name does not prove absence: firmware/kernel naming varies.
        return {"mode": "unknown", "source": "surface-cover-unconfirmed"}
    return {"mode": "unknown", "source": "no-posture-signal"}

def detect():
    names, switches = [], []
    unreadable = False
    try:
        model = Path("/sys/class/dmi/id/product_name").read_text().strip()
    except OSError:
        model = ""
    for entry in sorted(Path("/sys/class/input").glob("event[0-9]*"))[:256]:
        try:
            names.append((entry / "device/name").read_text().strip())
            if not bit((entry / "device/capabilities/sw").read_text(), SW_TABLET_MODE):
                continue
            try:
                switches.append(switch_state(Path("/dev/input") / entry.name))
            except OSError:
                unreadable = True
        except OSError:
            continue
    return classify(model, names, switches, unreadable)

def selftest():
    assert bit("2", 1) and not bit("1", 1)
    assert classify("Surface Pro 8", [], [True])["mode"] == "tablet"
    assert classify("Surface Pro 8", [], [False])["mode"] == "desktop"
    assert classify("Surface Pro 8", ["Microsoft Surface Type Cover"], [])["mode"] == "desktop"
    assert classify("Surface Pro 8", [], [])["mode"] == "unknown"
    assert classify("Surface Laptop", [], [])["mode"] == "unknown"
    assert classify("Surface Pro 8", [], [True, False])["mode"] == "unknown"
    assert classify("Surface Pro 8", [], [], True)["mode"] == "unknown"

if __name__ == "__main__":
    if "--self-test" in sys.argv:
        selftest()
        print("PASS posture classification")
    else:
        print(json.dumps(detect(), separators=(",", ":")))
