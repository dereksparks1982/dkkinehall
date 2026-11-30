#!/usr/bin/env python3
"""DK Kinehall's own JSON-line bridge to the separately supplied libVLC 3 ABI."""
import ctypes as C
import json
import sys
import os
from urllib.parse import quote

P=C.c_void_p
I=C.c_int
U=C.c_uint
L=C.c_int64
S=C.c_char_p
F=C.c_float
B=C.c_bool
X=C.c_ulong

def bind(lib,name,result,*args):
    fn=getattr(lib,name)
    fn.restype=result
    fn.argtypes=args
    return fn

def emit(value):
    print(json.dumps(value,ensure_ascii=True,allow_nan=False),flush=True)

def main():
    vlc=C.CDLL("libvlc.so.5")
    fn=lambda name,result,*args:bind(vlc,"libvlc_"+name,result,*args)
    version=fn("get_version",S)().decode(errors="replace")
    if not version.startswith("3."):
        raise RuntimeError("The native bridge expects libVLC 3")
    if "--probe" in sys.argv:
        args=(S*2)(b"--ignore-config",b"--no-plugins-cache")
        instance=fn("new",P,I,C.POINTER(S))(2,args)
        if not instance: raise RuntimeError("libVLC plugin initialization failed")
        fn("release",None,P)(instance)
        emit({"ready":True,"version":version})
        return
    xlib=C.CDLL("libX11.so.6")
    x=lambda name,result,*args:bind(xlib,name,result,*args)
    x("XInitThreads",I)()
    display=x("XOpenDisplay",P,S)(None)
    if not display: raise RuntimeError("Native video requires an X11/XWayland display")
    parent=int(sys.argv[1])
    child=x("XCreateSimpleWindow",X,P,X,I,I,U,U,U,X,X)(display,parent,0,0,2,2,0,0,0)
    if not child: raise RuntimeError("Could not create native video surface")
    flush=x("XFlush",I,P)
    move=x("XMoveResizeWindow",I,P,X,I,I,U,U)
    map_window=x("XMapRaised",I,P,X)
    unmap=x("XUnmapWindow",I,P,X)
    destroy=x("XDestroyWindow",I,P,X)
    close_display=x("XCloseDisplay",I,P)
    options=[b"--ignore-config",b"--no-plugins-cache",b"--no-video-title-show",b"--no-osd",b"--no-media-library"]
    args=(S*len(options))(*options)
    instance=fn("new",P,I,C.POINTER(S))(len(options),args)
    if not instance: raise RuntimeError("libVLC initialization failed")
    mp=fn("media_player_new",P,P)(instance)
    if not mp: raise RuntimeError("libVLC player initialization failed")
    fn("media_player_set_xwindow",None,P,C.c_uint32)(mp,child)
    fn("video_set_mouse_input",None,P,B)(mp,True)
    fn("video_set_key_input",None,P,B)(mp,False)
    play=fn("media_player_play",I,P)
    stop=fn("media_player_stop",None,P)
    pause=fn("media_player_set_pause",None,P,I)
    gettime=fn("media_player_get_time",L,P)
    getlen=fn("media_player_get_length",L,P)
    settime=fn("media_player_set_time",None,P,L)
    getstate=fn("media_player_get_state",I,P)
    getrate=fn("media_player_get_rate",F,P)
    getvol=fn("audio_get_volume",I,P)
    getadelay=fn("audio_get_delay",L,P)
    getsdelay=fn("video_get_spu_delay",L,P)
    class Track(C.Structure): pass
    Track._fields_=[("id",I),("name",S),("next",C.POINTER(Track))]
    free_tracks=fn("track_description_list_release",None,C.POINTER(Track))
    def tracks(kind):
        head=fn(kind+"_description",C.POINTER(Track),P)(mp)
        rows=[]
        try:
            item=head
            while item and len(rows)<256:
                row=item.contents
                rows.append({"id":row.id,"name":(row.name or b"").decode(errors="replace")[:300]})
                item=row.next
        finally:
            if head: free_tracks(head)
        return rows
    class Viewpoint(C.Structure):
        _fields_=[("yaw",F),("pitch",F),("roll",F),("fov",F)]
    def bounded(v,lo,hi):
        return max(lo,min(hi,float(v)))
    def checked(result):
        if result==-1: raise RuntimeError("The active media or output does not support this action")
    def handle(cmd):
        action=cmd["action"]
        v=cmd.get("value")
        if action=="rect":
            if not v: unmap(display,child)
            else:
                a,b,w,h=[int(n) for n in v]
                move(display,child,a,b,max(1,w),max(1,h));map_window(display,child)
            flush(display)
        elif action=="open":
            stop(mp)
            source=v["source"]
            if v["kind"]=="file":
                media=fn("media_new_path",P,P,S)(instance,os.fsencode(source))
            else:
                if v["kind"] in ("dvd","bluray","cdda"):
                    source=v["kind"]+"://"+quote(source,safe="/")
                media=fn("media_new_location",P,P,S)(instance,source.encode())
            if not media: raise RuntimeError("Could not open native media")
            try:
                fn("media_player_set_media",None,P,P)(mp,media)
            finally:
                fn("media_release",None,P)(media)
            checked(play(mp))
        elif action=="play": checked(play(mp))
        elif action=="pause": pause(mp,1)
        elif action=="stop": stop(mp)
        elif action=="seek": settime(mp,max(0,int(float(v)*1000)))
        elif action=="rate": checked(fn("media_player_set_rate",I,P,F)(mp,bounded(v,.25,4)))
        elif action=="volume": checked(fn("audio_set_volume",I,P,I)(mp,int(bounded(v,0,200))))
        elif action=="audio-delay": checked(fn("audio_set_delay",I,P,L)(mp,int(bounded(v,-30000,30000)*1000)))
        elif action=="subtitle-delay": checked(fn("video_set_spu_delay",I,P,L)(mp,int(bounded(v,-30000,30000)*1000)))
        elif action=="audio-track": checked(fn("audio_set_track",I,P,I)(mp,int(v)))
        elif action=="subtitle-track": checked(fn("video_set_spu",I,P,I)(mp,int(v)))
        elif action=="video-track": checked(fn("video_set_track",I,P,I)(mp,int(v)))
        elif action=="title": fn("media_player_set_title",None,P,I)(mp,int(v))
        elif action=="chapter": fn("media_player_set_chapter",None,P,I)(mp,int(v))
        elif action=="navigate": fn("media_player_navigate",None,P,U)(mp,int(bounded(v,0,5)))
        elif action=="teletext": fn("video_set_teletext",None,P,I)(mp,int(bounded(v,0,899)))
        elif action=="frame": fn("media_player_next_frame",None,P)(mp)
        elif action=="aspect": fn("video_set_aspect_ratio",None,P,S)(mp,v.encode() if v else None)
        elif action=="crop": fn("video_set_crop_geometry",None,P,S)(mp,v.encode() if v else None)
        elif action=="deinterlace": fn("video_set_deinterlace",None,P,S)(mp,v.encode() if v else None)
        elif action=="subtitle-file":
            checked(fn("media_player_add_slave",I,P,I,S,B)(mp,0,("file://"+quote(v,safe="/")).encode(),True))
        elif action=="viewpoint":
            view=Viewpoint(bounded(v[0],-180,180),bounded(v[1],-90,90),0,bounded(v[2],20,150))
            checked(fn("video_update_viewpoint",I,P,C.POINTER(Viewpoint),B)(mp,C.byref(view),True))
        elif action=="status":
            state=getstate(mp)
            result={"state":state,"time":max(0,gettime(mp))/1000,"duration":max(0,getlen(mp))/1000,
                    "rate":getrate(mp),"volume":getvol(mp),"audioDelay":getadelay(mp)/1000,"subtitleDelay":getsdelay(mp)/1000,
                    "title":fn("media_player_get_title",I,P)(mp),"titleCount":fn("media_player_get_title_count",I,P)(mp),
                    "chapter":fn("media_player_get_chapter",I,P)(mp),"chapterCount":fn("media_player_get_chapter_count",I,P)(mp),
                    "audio":fn("audio_get_track",I,P)(mp),"subtitle":fn("video_get_spu",I,P)(mp),"video":fn("video_get_track",I,P)(mp)}
            if v:
                result.update(audioTracks=tracks("audio_get_track"),subtitleTracks=tracks("video_get_spu"),videoTracks=tracks("video_get_track"))
            return result
        else: raise RuntimeError("Unknown native playback action")
        return True
    emit({"ready":True,"version":version})
    try:
        for line in sys.stdin:
            if len(line)>65536: break
            request={}
            try:
                request=json.loads(line)
                if request.get("action")=="quit": break
                emit({"id":request["id"],"value":handle(request)})
            except Exception as exc:
                emit({"id":request.get("id"),"error":str(exc)[:400]})
    finally:
        stop(mp)
        fn("media_player_release",None,P)(mp)
        fn("release",None,P)(instance)
        destroy(display,child);flush(display);close_display(display)

if __name__=="__main__":
    try: main()
    except Exception as exc:
        emit({"error":str(exc)[:500]})
        sys.exit(1)
