#!/usr/bin/env python3
"""Calendar-driven DK Media Window launcher art, with no image dependencies."""
import datetime as dt
import colorsys
from functools import lru_cache
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import zlib

# The three colours are background, window panes and the DK monogram.
PALETTES = {
    "standard": ("#24262e", "#a855f7", "#24262e"),
    "christmas": ("#b91c2b", "#16834a", "#ffffff"),
    "halloween": ("#ff7917", "#171717", "#ff9b40"),
    "thanksgiving": ("#bd571e", "#efc568", "#713415"),
    "valentine": ("#c51f43", "#ffb4ce", "#94172e"),
    "st-david": ("#167542", "#ffdb30", "#167542"),
    "st-patrick": ("#176a36", "#bcebb7", "#176a36"),
    "easter": ("#a58ad7", "#fff1b0", "#7258a4"),
    "st-andrew": ("#1459a5", "#ffffff", "#1459a5"),
    "new-year": ("#171c30", "#eac25b", "#171c30"),
    "bonfire": ("#542641", "#ff9a35", "#542641"),
    "independence": ("#174784", "#ffffff", "#c52738"),
    "st-george": ("#be2439", "#ffffff", "#be2439"),
    "maslenitsa": ("#bd4825", "#ffdc77", "#803619"),
    "defender": ("#465932", "#d8cda3", "#465932"),
    "women": ("#a03b79", "#f8c8e2", "#8b285e"),
    "labour": ("#c33132", "#ffd377", "#9b2425"),
    "victory": ("#222222", "#f68c25", "#222222"),
    "russia": ("#2054a2", "#ffffff", "#c52738"),
    "unity": ("#b72f3b", "#f3db99", "#9c2831"),
    "remembrance": ("#242429", "#d73b42", "#ffffff"),
}
FIXED = {
    (1,1):"new-year", (1,7):"christmas", (1,14):"new-year",
    (2,14):"valentine", (2,23):"defender", (3,1):"st-david",
    (3,8):"women", (3,17):"st-patrick", (4,23):"st-george",
    (5,1):"labour", (5,9):"victory", (6,12):"russia",
    (7,4):"independence", (10,31):"halloween", (11,4):"unity",
    (11,5):"bonfire", (11,11):"remembrance", (11,30):"st-andrew",
    (12,24):"christmas", (12,25):"christmas", (12,31):"new-year",
}
def easter(year):
    a=year%19
    b,c=divmod(year,100)
    d,e=divmod(b,4)
    f=(b+8)//25
    g=(b-f+1)//3
    h=(19*a+b-d-g+15)%30
    i,k=divmod(c,4)
    l=(32+2*e+2*i-h-k)%7
    m=(a+11*h+22*l)//451
    n=h+l-7*m+114
    return dt.date(year,n//31,n%31+1)

def orthodox_easter(year):
    a,b,c=year%4,year%7,year%19
    d=(19*c+15)%30
    e=(2*a+4*b-d+34)%7
    n=d+e+114
    return dt.date(year,n//31,n%31+1)+dt.timedelta(days=year//100-year//400-2)

def thanksgiving(year):
    first=dt.date(year,11,1)
    return first+dt.timedelta(days=(3-first.weekday())%7+21)

def palette_for(now,enabled=True):
    if not enabled:
        return "standard"
    day=now.date()
    if (day.month,day.day) in FIXED:
        return FIXED[(day.month,day.day)]
    if day==thanksgiving(day.year):
        return "thanksgiving"
    if day in (easter(day.year),orthodox_easter(day.year)):
        return "easter"
    if -55<=(day-orthodox_easter(day.year)).days<=-49:
        return "maslenitsa"
    return "standard"

# Approved cinematic master; no Pillow or external executable required.
MASTER=Path(__file__).resolve().parent/"assets"/"dk-media-window-brand.png"
SIG=b"\x89PNG\r\n\x1a\n"

@lru_cache(maxsize=1)
def master_pixels():
    data=MASTER.read_bytes()
    assert data.startswith(SIG)
    w,h,depth,kind,comp,filt,interlace=struct.unpack(">IIBBBBB",data[16:29])
    if (w,h,depth,kind,comp,filt,interlace)!=(512,512,8,2,0,0,0):
        raise ValueError("Unexpected DK master PNG format")
    parts=[]; pos=8
    while pos+12<=len(data):
        n=struct.unpack_from(">I",data,pos)[0]
        tag=data[pos+4:pos+8]
        if tag==b"IDAT": parts.append(data[pos+8:pos+8+n])
        if tag==b"IEND": break
        pos+=12+n
    raw=zlib.decompress(b"".join(parts)); stride=w*3
    if len(raw)!=(stride+1)*h: raise ValueError("Invalid DK master scanlines")
    rows=[]; prev=bytearray(stride)
    for y in range(h):
        offset=y*(stride+1); mode=raw[offset]; row=bytearray(raw[offset+1:offset+1+stride])
        if mode not in range(5): raise ValueError("Invalid PNG filter")
        if mode:
            for x in range(stride):
                a=row[x-3] if x>=3 else 0; b=prev[x]
                if mode==1: p=a
                elif mode==2: p=b
                elif mode==3: p=(a+b)//2
                else:
                    c=prev[x-3] if x>=3 else 0; q=a+b-c
                    da,db,dc=abs(q-a),abs(q-b),abs(q-c)
                    p=a if da<=db and da<=dc else b if db<=dc else c
                row[x]=(row[x]+p)&255
        rows.append(bytes(row));prev=row
    return w,h,tuple(rows)

def render_png(palette,size=256):
    if palette=="standard" and size==512:
        return MASTER.read_bytes()
    w,h,rows=master_pixels()
    raw=bytearray()
    target=[tuple(int(v[i:i+2],16)/255 for i in (1,3,5)) for v in PALETTES[palette][:2]]
    hues=[colorsys.rgb_to_hsv(*rgb) for rgb in target]
    def pixel(x,y):
        i=x*3
        return rows[y][i:i+3]
    axis=[(min(w-1,max(0,(i+.5)*w/size-.5))) for i in range(size)]
    for y in range(size):
        sy=axis[y]; iy=int(sy); fy=sy-iy; jy=min(h-1,iy+1)
        raw.append(0)
        for sx in axis:
            ix=int(sx); fx=sx-ix; jx=min(w-1,ix+1)
            p,q,r,t=pixel(ix,iy),pixel(jx,iy),pixel(ix,jy),pixel(jx,jy)
            rgb=tuple(round((p[c]*(1-fx)+q[c]*fx)*(1-fy)+(r[c]*(1-fx)+t[c]*fx)*fy) for c in range(3))
            if palette!="standard":
                hue,sat,val=colorsys.rgb_to_hsv(*(v/255 for v in rgb))
                # Recolour the original purple/blue glow, not silver letters or dark neutral areas.
                if .58<=hue<=.96 and sat>.28 and val>.12:
                    th,ts,tv=hues[0 if hue>.79 else 1]
                    sat2=max(.08,min(1,sat*(.35+.65*ts)))
                    val2=val*(.5+.5*tv)
                    rgb=tuple(round(v*255) for v in colorsys.hsv_to_rgb(th,sat2,val2))
            raw.extend(rgb)
    def chunk(kind,data):
        return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data)&0xffffffff)
    return SIG+chunk(b"IHDR",struct.pack(">IIBBBBB",size,size,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(raw,6))+chunk(b"IEND",b"")

def atomic_write(target,data,mode=0o644):
    target.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent,prefix=".dk-icon-",delete=False) as out:
        name=Path(out.name)
        try:
            out.write(data);out.close();name.chmod(mode);os.replace(name,target)
        finally:
            name.unlink(missing_ok=True)

def config_path(home):
    return home/".config"/"dk-media-window"/"seasonal-icons.json"

def preference(home):
    try:
        return json.loads(config_path(home).read_text()).get("enabled") is not False
    except (OSError,ValueError,AttributeError):
        return True

def icon_for(home,now=None,enabled=None):
    enabled=preference(home) if enabled is None else enabled
    palette=palette_for(now or dt.datetime.now(),enabled)
    target=home/".local"/"share"/"icons"/"hicolor"/"256x256"/"apps"/("dk-media-window-calendar-v4-"+palette+".png")
    if not target.is_file():
        atomic_write(target,render_png(palette))
    return target,palette

def refresh(home,enabled=None):
    if enabled is not None:
        atomic_write(config_path(home),json.dumps({"enabled":enabled}).encode())
    icon,palette=icon_for(home)
    menu=home/".local"/"share"/"applications"/"dk-kinehall-metro-gold.desktop"
    # Preserve the launcher identity, Exec, favourite position and other keys.
    try:
        original=menu.read_text()
        if "StartupWMClass=dk-kinehall" in original and "Name=DK Media Window" in original:
            app_dir=next((Path(s[5:]) for s in original.splitlines() if s.startswith("Path=")),None)
            paths=[menu]
            if app_dir and app_dir.is_absolute():
                paths.append(app_dir/"DK Kinehall.desktop")
            for launcher in paths:
                try:
                    old=launcher.read_text()
                    if "StartupWMClass=dk-kinehall" not in old or "Name=DK Media Window" not in old:
                        continue
                    new="\n".join("Icon="+str(icon) if line.startswith("Icon=") else line for line in old.splitlines())+"\n"
                    if new!=old:
                        atomic_write(launcher,new.encode(),launcher.stat().st_mode&0o777)
                except OSError:
                    pass
    except OSError:
        pass
    return {"path":str(icon),"palette":palette,"enabled":preference(home)}

def self_test():
    for date,expected in (
        ((2026,12,5,18,59),"standard"),((2026,12,5,19,0),"standard"),
        ((2026,12,23,23,59),"standard"),((2026,12,24,0,0),"christmas"),
        ((2026,12,25,23,59),"christmas"),((2026,12,26,0,0),"standard"),
        ((2027,1,7,12,0),"christmas"),((2026,11,26,12,0),"thanksgiving"),
        ((2026,4,5,12,0),"easter"),((2026,4,12,12,0),"easter"),
        ((2026,2,16,12,0),"maslenitsa"),((2026,5,9,12,0),"victory"),
        ((2026,6,12,12,0),"russia"),((2026,10,31,12,0),"halloween"),
        ((2026,12,5,7,0),"standard"),
    ):
        assert palette_for(dt.datetime(*date))==expected,(date,expected)
    assert palette_for(dt.datetime(2026,12,24),False)=="standard"
    for hour in range(24):
        assert palette_for(dt.datetime(2026,12,5,hour))=="standard"
        assert palette_for(dt.datetime(2026,12,24,hour),False)=="standard"
        assert palette_for(dt.datetime(2026,12,24,hour))=="christmas"
    assert master_pixels()[:2]==(512,512)
    assert render_png("standard",512)==MASTER.read_bytes()
    assert render_png("christmas",32)!=render_png("standard",32)
    for key in PALETTES:
        png=render_png(key,32)
        assert png.startswith(b"\x89PNG\r\n\x1a\n") and struct.unpack(">II",png[16:24])==(32,32)
    print("Calendar and icon rendering checks passed")

if __name__=="__main__":
    if "--self-test" in sys.argv:
        self_test()
    else:
        enabled=True if "--enable" in sys.argv else False if "--disable" in sys.argv else None
        print(json.dumps(refresh(Path.home(),enabled)))
