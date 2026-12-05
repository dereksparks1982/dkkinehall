#!/usr/bin/env python3
"""Bounded native DVD VM snapshot session. Not a continuous DVD playback engine."""
import base64
import ctypes as C
import json
import os
from pathlib import Path
import subprocess
import sys

# libdvdread/libdvdnav may write to stdout; keep the protocol on its own fd.
OUT = os.fdopen(os.dup(1), "w", encoding="utf-8", buffering=1)
os.dup2(2, 1)
P, I, U = C.c_void_p, C.c_int32, C.c_uint32
BLOCK, STILL, NAV, STOP, WAIT = 0, 2, 7, 8, 13
OK = 1
MAX_BLOCKS = 4096
MAX_VIDEO = 4 * 1024 * 1024
# libdvdnav DVDMenuID_t, not guessed title or chapter numbers.
MENU_IDS = {"root": 3, "title-menu": 2, "subtitle-menu": 4,
            "audio-menu": 5, "angle-menu": 6, "chapter-menu": 7}

class Area(C.Structure):
    _fields_ = [("palette", U), ("sx", C.c_uint16), ("sy", C.c_uint16),
                ("ex", C.c_uint16), ("ey", C.c_uint16), ("pts", U), ("buttonN", U)]

class Navigator:
    def __init__(self, disc, libs, ffmpeg):
        self.handle = P()
        self.ffmpeg = ffmpeg
        self.picture = ""
        self.pci = None
        self.lib = None
        for file in sorted(Path(libs).glob("libdvdnav.so*")):
            try:
                self.lib = C.CDLL(str(file))
                break
            except OSError:
                continue
        if self.lib is None:
            raise RuntimeError("Bundled libdvdnav is unavailable")
        self.open = self.bind("dvdnav_open", I, C.POINTER(P), C.c_char_p)
        self.close = self.bind("dvdnav_close", I, P)
        self.reset = self.bind("dvdnav_reset", I, P)
        self.angle_info = self.bind("dvdnav_get_angle_info", I, P, C.POINTER(I), C.POINTER(I))
        self.next = self.bind("dvdnav_get_next_block", I, P, P, C.POINTER(I), C.POINTER(I))
        self.menu = self.bind("dvdnav_menu_call", I, P, I)
        self.title_play = self.bind("dvdnav_title_play", I, P, I)
        self.title_info = self.bind("dvdnav_current_title_info", I, P, C.POINTER(I), C.POINTER(I))
        self.in_title = self.bind("dvdnav_is_domain_vts", C.c_int8, P)
        self.nav = self.bind("dvdnav_get_current_nav_pci", P, P)
        self.highlight = self.bind("dvdnav_get_current_highlight", I, P, C.POINTER(I))
        self.area = self.bind("dvdnav_get_highlight_area", I, P, I, I, C.POINTER(Area))
        self.resolution = self.bind("dvdnav_get_video_resolution", I, P, C.POINTER(U), C.POINTER(U))
        self.still_skip = self.bind("dvdnav_still_skip", I, P)
        self.wait_skip = self.bind("dvdnav_wait_skip", I, P)
        self.actions = {key: self.bind("dvdnav_"+name, I, P, P) for key, name in
                        (("up", "upper_button_select"), ("down", "lower_button_select"),
                         ("left", "left_button_select"), ("right", "right_button_select"),
                         ("activate", "button_activate"))}
        self.mouse = self.bind("dvdnav_mouse_activate", I, P, P, I, I)
        self.mouse_select = self.bind("dvdnav_mouse_select", I, P, P, I, I)
        if self.open(C.byref(self.handle), os.fsencode(disc)) != OK:
            raise RuntimeError("Cannot open the selected DVD in libdvdnav")

    def bind(self, name, result, *args):
        fn = getattr(self.lib, name)
        fn.restype, fn.argtypes = result, args
        return fn

    def current_title(self):
        title, part = I(), I()
        if self.in_title(self.handle) and self.title_info(self.handle, C.byref(title), C.byref(part)) == OK:
            if 1 <= title.value <= 99 and 1 <= part.value <= 999:
                result = {"kind": "title", "title": title.value, "chapter": part.value}
                angle, count = I(), I()
                if self.angle_info(self.handle, C.byref(angle), C.byref(count)) == OK and 1 <= angle.value <= count.value <= 9:
                    result["angle"] = angle.value
                return result
        return None

    def highlight_area(self):
        pci = self.nav(self.handle)
        button, width, height = I(), U(), U()
        if not pci or self.highlight(self.handle, C.byref(button)) != OK or not 1 <= button.value <= 36:
            return None
        area = Area()
        if self.area(pci, button.value, 0, C.byref(area)) != OK:
            return None
        if self.resolution(self.handle, C.byref(width), C.byref(height)) != OK:
            return None
        w, h = width.value, height.value
        if not (1 <= w <= 720 and 1 <= h <= 576 and 0 <= area.sx <= area.ex < w and 0 <= area.sy <= area.ey < h):
            return None
        return {"button": button.value, "x": area.sx/w, "y": area.sy/h,
                "width": (area.ex-area.sx+1)/w, "height": (area.ey-area.sy+1)/h,
                "sourceWidth": w, "sourceHeight": h}

    def snapshot(self, video):
        if not video:
            return ""
        try:
            decoded = subprocess.run([self.ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error",
                "-protocol_whitelist", "pipe", "-f", "mpeg", "-i", "pipe:0", "-map", "0:v:0",
                "-an", "-sn", "-frames:v", "1", "-vf", "scale=720:576",
                "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe", "pipe:1"],
                input=bytes(video), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=6)
            data = decoded.stdout
            if decoded.returncode == 0 and 4 < len(data) <= 500000 and data[:2] == b"\xff\xd8":
                return base64.b64encode(data).decode("ascii")
        except (OSError, subprocess.TimeoutExpired):
            pass
        return ""

    def advance(self):
        video = bytearray()
        buf, event, length = C.create_string_buffer(2048), I(), I()
        self.pci = None
        for _ in range(MAX_BLOCKS):
            if self.next(self.handle, buf, C.byref(event), C.byref(length)) != OK:
                raise RuntimeError("DVD navigation read failed")
            title = self.current_title()
            if title:
                return title
            code = event.value
            if code == STOP:
                return {"kind": "end"}
            if code == WAIT:
                self.wait_skip(self.handle)
                continue
            if code == NAV:
                # New VOBU: clear obsolete picture data. Keep its exact native PCI.
                video.clear()
                self.pci = self.nav(self.handle) if self.highlight_area() else None
            elif code == BLOCK and 0 < length.value <= 2048:
                if len(video) + length.value <= MAX_VIDEO:
                    video.extend(buf.raw[:length.value])
                if self.pci and len(video) >= 256 * 1024:
                    picture = self.snapshot(video)
                    if picture:
                        self.picture = picture
                        return self.state()
            elif code == STILL:
                self.pci = self.nav(self.handle)
                if self.highlight_area():
                    self.picture = self.snapshot(video) or self.picture
                    return self.state()
                self.still_skip(self.handle)
        raise RuntimeError("No interactive menu found within the bounded DVD read")

    def state(self):
        area = self.highlight_area()
        if not area or not self.pci:
            raise RuntimeError("DVD has no currently highlighted interactive button")
        return {"kind": "menu", "highlight": area, "image": self.picture}

    def command(self, cmd):
        action = cmd.get("action")
        if action == "first-play":
            self.picture = ""
            self.pci = None
            if self.reset(self.handle) != OK:
                raise RuntimeError("Cannot restart authored DVD navigation")
            return self.advance()
        if action == "resume-menu":
            self.picture = ""
            self.pci = None
            if self.menu(self.handle, 0) != OK:
                raise RuntimeError("DVD resume command unavailable")
            return self.advance()
        if action in MENU_IDS:
            title = cmd.get("title")
            if type(title) is not int or not 1 <= title <= 99:
                raise RuntimeError("Invalid DVD title")
            self.picture = ""
            self.pci = None
            # Establish the chosen title set before requesting its menu.
            if self.title_play(self.handle, title) != OK or self.menu(self.handle, MENU_IDS[action]) != OK:
                raise RuntimeError("Requested authored DVD menu is unavailable")
            self.picture = ""
            self.pci = None
            return self.advance()
        if action not in (*self.actions, "mouse", "mouse-select") or not self.pci or not self.highlight_area():
            raise RuntimeError("Select an interactive DVD menu first")
        pci = self.nav(self.handle)
        if action in ("mouse", "mouse-select"):
            x, y = cmd.get("x"), cmd.get("y")
            area = self.highlight_area()
            if not isinstance(x, (int,float)) or not isinstance(y, (int,float)) or not 0 <= x < 1 or not 0 <= y < 1:
                raise RuntimeError("Invalid menu coordinates")
            fn = self.mouse_select if action == "mouse-select" else self.mouse
            ok = fn(self.handle, pci, int(x*area["sourceWidth"]), int(y*area["sourceHeight"]))
            if action == "mouse-select" and ok != OK:
                return self.state()
        else:
            ok = self.actions[action](self.handle, pci)
        if ok != OK:
            raise RuntimeError("DVD did not accept that menu command")
        if action in ("activate", "mouse"):
            self.picture = ""
            return self.advance()
        title = self.current_title()
        return title or self.state()

def reply(value):
    OUT.write(json.dumps(value, separators=(",", ":")) + "\n")

def main():
    engine = None
    try:
        engine = Navigator(*sys.argv[1:4])
        for line in sys.stdin:
            if len(line) > 4096:
                break
            try:
                value = json.loads(line)
                if value.get("action") == "close":
                    break
                reply({"ok": True, "result": engine.command(value)})
            except Exception as error:
                reply({"ok": False, "error": str(error)[:240]})
    except Exception as error:
        reply({"ok": False, "error": str(error)[:240]})
    finally:
        if engine and engine.handle:
            engine.close(engine.handle)

if __name__ == "__main__":
    main()
