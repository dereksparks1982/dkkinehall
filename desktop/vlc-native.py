#!/usr/bin/env python3
"""DK Kinehall's own JSON-line bridge to the separately supplied libVLC 3 ABI."""
import ctypes as C
import json
import sys
import os
import threading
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
    options=[b"--ignore-config",b"--no-plugins-cache",b"--no-video-title-show",b"--no-osd"]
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
    class Device(C.Structure): pass
    Device._fields_=[("next",C.POINTER(Device)),("device",S),("description",S)]
    device_list=fn("audio_output_device_enum",C.POINTER(Device),P)
    free_devices=fn("audio_output_device_list_release",None,C.POINTER(Device))
    device_ids={}
    def devices():
        head=device_list(mp);rows=[];device_ids.clear()
        try:
            item=head
            while item and len(rows)<256:
                row=item.contents
                if row.device is not None:
                    key=str(len(rows));device_ids[key]=row.device
                    rows.append({"id":key,"name":(row.description or row.device).decode(errors="replace")[:300]})
                item=row.next
        finally:
            if head: free_devices(head)
        return rows
    class RendererService(C.Structure):
        _fields_=[("name",S),("description",S)]
    class RendererEvent(C.Structure):
        _fields_=[("type",I),("object",P),("item",P)]
    Callback=C.CFUNCTYPE(None,C.POINTER(RendererEvent),P)
    renderer_lock=threading.RLock()
    renderers={}
    discoverers=[]
    renderer_sequence=0
    selected_renderer=""
    hold_renderer=fn("renderer_item_hold",P,P)
    release_renderer=fn("renderer_item_release",None,P)
    renderer_name=fn("renderer_item_name",S,P)
    renderer_type=fn("renderer_item_type",S,P)
    renderer_flags=fn("renderer_item_flags",I,P)
    @Callback
    def renderer_event(event,_):
        nonlocal renderer_sequence
        try:
            ev=event.contents
            if not ev.item:return
            with renderer_lock:
                if ev.type==0x502 and ev.item not in renderers:
                    held=hold_renderer(ev.item)
                    if not held:return
                    renderer_sequence+=1
                    renderers[ev.item]=(held,str(renderer_sequence),(renderer_name(held) or b"Renderer").decode(errors="replace")[:300],(renderer_type(held) or b"").decode(errors="replace")[:80],renderer_flags(held))
                elif ev.type==0x503:
                    old=renderers.pop(ev.item,None)
                    if old:release_renderer(old[0])
        except Exception:pass
    def discover():
        if discoverers:return True
        services=C.POINTER(C.POINTER(RendererService))()
        count=fn("renderer_discoverer_list_get",C.c_size_t,P,C.POINTER(C.POINTER(C.POINTER(RendererService))))(instance,C.byref(services))
        try:
            for i in range(min(count,32)):
                name=services[i].contents.name
                rd=fn("renderer_discoverer_new",P,P,S)(instance,name)
                if not rd:continue
                mgr=fn("renderer_discoverer_event_manager",P,P)(rd)
                attach=fn("event_attach",I,P,I,Callback,P)
                if attach(mgr,0x502,renderer_event,None)==0 and attach(mgr,0x503,renderer_event,None)==0 and fn("renderer_discoverer_start",I,P)(rd)==0:
                    discoverers.append(rd)
                else:fn("renderer_discoverer_release",None,P)(rd)
        finally:
            if services:fn("renderer_discoverer_list_release",None,C.POINTER(C.POINTER(RendererService)),C.c_size_t)(services,count)
        if not discoverers:raise RuntimeError("No native renderer discovery plugin is available")
        return True
    def renderer_rows():
        with renderer_lock:
            return [{"id":r[1],"name":r[2]+(" ("+r[3]+")" if r[3] else ""),"flags":r[4]} for r in renderers.values()]
    def select_renderer(value):
        nonlocal selected_renderer
        target=None
        if value:
            with renderer_lock:
                row=next((r for r in renderers.values() if r[1]==value),None)
                if not row:raise RuntimeError("Renderer is no longer available")
                target=hold_renderer(row[0])
        at=max(0,gettime(mp))/1000
        prior=getstate(mp)
        try:
            stop(mp)
            checked(fn("media_player_set_renderer",I,P,P)(mp,target))
            selected_renderer=value
            if prior in (1,2,3,4):checked(play(mp))
            return {"time":at,"playing":prior in (1,2,3,4)}
        finally:
            if target:release_renderer(target)
    def stop_discovery():
        for rd in discoverers:
            fn("renderer_discoverer_stop",None,P)(rd)
            fn("renderer_discoverer_release",None,P)(rd)
        discoverers.clear()
        with renderer_lock:
            for row in renderers.values():release_renderer(row[0])
            renderers.clear()
    def presets():
        count=fn("audio_equalizer_get_preset_count",U)()
        name=fn("audio_equalizer_get_preset_name",S,U)
        return [{"id":str(i),"name":(name(i) or b"Preset").decode(errors="replace")} for i in range(min(count,128))]
    def equalizer(value):
        eq=None
        try:
            if value!="off":
                index=int(value)
                if not 0<=index<fn("audio_equalizer_get_preset_count",U)():raise RuntimeError("Unknown equalizer preset")
                eq=fn("audio_equalizer_new_from_preset",P,U)(index)
                if not eq:raise RuntimeError("Equalizer unavailable")
            checked(fn("media_player_set_equalizer",I,P,P)(mp,eq))
        finally:
            if eq:fn("audio_equalizer_release",None,P)(eq)
    def metadata():
        md=fn("media_player_get_media",P,P)(mp)
        if not md:return {}
        data={}
        try:
            get=fn("media_get_meta",P,P,I)
            free=fn("free",None,P)
            for index,key in [(0,"title"),(1,"artist"),(2,"genre"),(4,"album"),(5,"track"),(6,"description"),(8,"date"),(12,"language"),(17,"nowPlaying")]:
                ptr=get(md,index)
                if ptr:
                    try:data[key]=C.string_at(ptr).decode(errors="replace")[:500]
                    finally:free(ptr)
            return data
        finally:fn("media_release",None,P)(md)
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
        elif action in ("subtitle-file","audio-file"):
            checked(fn("media_player_add_slave",I,P,I,S,B)(mp,0 if action=="subtitle-file" else 1,("file://"+quote(v,safe="/")).encode(),True))
        elif action=="equalizer-presets":return presets()
        elif action=="equalizer":equalizer(v)
        elif action=="metadata":return metadata()
        elif action=="mute":fn("audio_set_mute",None,P,I)(mp,int(bool(v)))
        elif action=="next-chapter":fn("media_player_next_chapter",None,P)(mp)
        elif action=="previous-chapter":fn("media_player_previous_chapter",None,P)(mp)
        elif action=="viewpoint":
            view=Viewpoint(bounded(v[0],-180,180),bounded(v[1],-90,90),0,bounded(v[2],20,150))
            checked(fn("video_update_viewpoint",I,P,C.POINTER(Viewpoint),B)(mp,C.byref(view),True))
        elif action=="audio-devices": return devices()
        elif action=="audio-device":
            if v not in device_ids:raise RuntimeError("Audio device is no longer available")
            fn("audio_output_device_set",None,P,S,S)(mp,None,device_ids[v])
        elif action=="discover-renderers": return discover()
        elif action=="renderer-list": return renderer_rows()
        elif action=="renderer-select": return select_renderer(v)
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
        stop_discovery()
        fn("media_player_release",None,P)(mp)
        fn("release",None,P)(instance)
        destroy(display,child);flush(display);close_display(display)

if __name__=="__main__":
    try: main()
    except Exception as exc:
        emit({"error":str(exc)[:500]})
        sys.exit(1)
