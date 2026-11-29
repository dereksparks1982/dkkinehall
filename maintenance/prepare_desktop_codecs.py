#!/usr/bin/env python3
"""Maintainer staging for original Chromium Kinehall's bundled codec backend.

Input is a self-contained native FFmpeg/libav bundle produced by the native
packager. Output is desktop-codecs/ for codec_bundle.py to inject into the
ORIGINAL Electron runtime. This script does not install or launch anything.
"""
from pathlib import Path
import os
import re
import shutil
import sys
import tempfile
import subprocess

REQUIRED_DECODERS=(
    "h264","hevc","vp9","av1","mpeg2video","mpeg4","flic","dnxhd","prores","jpeg2000",
    "pcm_s16le","pcm_s24le","pcm_s32be",
    "roqvideo","roq_dpcm","dpx","exr","tiff",
    # Legacy animation, game, camera and elementary-stream coverage.
    "anm","cdxl","iff","binkvideo","binkaudio_dct","binkaudio_rdft","smackvid","smackaud","interplayvideo","interplay_dpcm","vmdvideo","vmdaudio","mdec","nuv",
    "rv10","rv20","rv30","rv40","vp8","vp3","vp5","vp6","vp6f","h263","indeo2","indeo3","indeo4","indeo5",
    "cavs","dirac","vc1","dvvideo","thp","adpcm_thp","vqavideo","adpcm_ima_ws","4xm","adpcm_4xm","dxa","rawvideo","vvc","mpeg1video","amv","adpcm_ima_amv",
    # Scientific media, animation, screen capture and archival codecs.
    "fits","apng","gif","h261","huffyuv","ffvhuff","lagarith","magicyuv",
    "camstudio","camtasia","tscc2","fraps","cfhd","hap","ffv1","utvideo","zmbv",
    "mszh","zlib","qpeg","msvideo1","aasc","loco","msrle","screenpresso",
    # Broadcast RGB/YUV, early Windows and game cinematics.
    "theora","v210","r210","r10k","v410","v308","v408","y41p","yuv4","wmv1","wmv2","wmv3","wmv3image","vc1image","mss1",
    "mss2","bethsoftvid","bfi","c93","dsicinvideo","idcinvideo","jv","mmvideo","motionpixels","rl2","sanm","tiertexseqvideo","yop","escape124","escape130","mimic","mobiclip","cdtoons",
    # Discontinued screen, surveillance and professional editing codecs.
    "g2m","clearvideo","truemotion1","truemotion2","truemotion2rt","vp7",
    "hq_hqa","hqx","cllc","speedhq","mxpeg",
    # Native legacy video decoder audit (FFmpeg 7.1.x).
    "012v","agm","arbc","argo","asv1","asv2","aura","aura2","avrn","avrp","avs","avui",
    "bitpacked","bmv_video","cdgraphics","cljr","eacmv","cpia","cri","cyuv","dfa","dxtory","dxv","fic",
    "flashsv","flashsv2","flv","fmvc","frwu","gdv","h263i","h263p","hnm4video","hymt","imm4","imm5",
    "ipu","kgv1","kmvc","lead","lscr","m101","eamad","media100","msa1","mscc","msmpeg4v1","msmpeg4v2",
    "msmpeg4","mts2","mv30","mvc1","mvc2","mvdv","mvha","mwsc","notchlc","paf_video","pdv","pixlet",
    "prosumer","rasc","rscc","rtv1","scpr","sga","sgirle","sheervideo","simbiosis_imx","smvjpeg","snow","sp5x",
    "srgc","targa_y216","tdsc","eatgq","eatgv","tmv","eatqi","ultimotion","v210x","vb","vble","vbn",
    "vcr1","xl","vmix","vmnc","vp4","vp6a","vqc","wcmv","wnv1","xan_wc3","xan_wc4","ylc",
    "zerocodec",
    # Classic QuickTime video and audio; no proprietary Apple runtime.
    "qtrle","rpza","smc","cinepak","svq1","svq3","mjpeg","mjpegb","aic","8bps",
    "qdmc","qdm2","mace3","mace6","adpcm_ima_qt","pcm_s16be","alac",
    "aac","ac3","eac3","dca","truehd","mlp","flac","mp3","opus","vorbis",
)
# VP9/Opus is the license-compatible baseline; MP4/H.264 is optional.
# libx264 must never be required by an LGPL-oriented build.
REQUIRED_ENCODERS=("libvpx-vp9","libopus","aac","webvtt")
REQUIRED_DEMUXERS=("matroska","mov","avi","mpegts","asf","flv","flic","mxf","r3d","roq","image2",
    "cdxl","iff","anm","smk","bink","ipmovie","vmd","psxstr","vivo","nsv","nuv","ivf",
    "h263","h264","hevc","vvc","vc1","mjpeg","jpeg_pipe","mpegvideo","dv","pva","gxf","yuv4mpegpipe",
    "film_cpk","thp","wtv","dxa","xmv","4xm","cavsvideo","dirac","ea","wsvqa","rm","ser","fits","apng","gif","h261",
    "av1","obu","ogg","cine","mlv","dhav","mvi","bethsoftvid","bfi","c93","dsicin","idcin","jv",
    "mm","rl2","rpl","sga","siff","tiertexseq","yop","pmp","mtv","mjpeg_2000","smjpeg","mv","mxg","mpeg","avs2","avs3","evc",
    "avs","bmv","cdg","dfa","gdv","hnm","ipu","paf","pdv","simbiosis_imx","swf")

def codec_lines(text,video_audio=True):
    result=set()
    for line in text.splitlines():
        # FFmpeg -decoders and -encoders use capability flags at the start.
        # Example: " V..... h264  H.264 / AVC ..."
        match=re.match(r"^\s*[VAS][A-Z.]{5}\s+([A-Za-z0-9_-]+)\s",line)
        if match:result.add(match.group(1))
    return result

def read(path):
    if not path.is_file():raise RuntimeError("Missing codec inventory: "+str(path))
    return path.read_text(encoding="utf-8",errors="replace")

def demuxer_lines(text):
    """FFmpeg lists demuxer aliases as a comma-separated group, e.g.
    ' D  mov,mp4,m4a,3gp,3g2,mj2'; all names must be preserved."""
    result=set()
    for line in text.splitlines():
        match=re.match(r"^\s*D\s+([^\s]+)",line)
        if match:
            result.update(part.strip().lower()
                          for part in match.group(1).split(",") if part.strip())
    return result


def verify_digital_runtime(source, execute=False):
    """Check the separately licensed, maintainer-built mpv payload.
    Release-gated source/notice review is still mandatory."""
    digital=source/"digital-audio"
    mpv=digital/"bin/mpv"
    if not mpv.is_file() or not os.access(mpv,os.X_OK):
        raise RuntimeError("Bundled digital audio executable missing: mpv")
    with mpv.open("rb") as handle:
        header=handle.read(20)
    if len(header)!=20 or header[:6]!=b"\x7fELF\x02\x01" or header[18:20]!=b"\x3e\x00":
        raise RuntimeError("mpv must be a Linux x86-64 ELF")
    info=read(digital/"MPV_BUILD_INFO.txt")
    if not re.search(r"(?m)^Source: https://\S+\s*$",info) or not re.search(r"(?m)^Revision: [0-9a-f]{40}\s*$",info):
        raise RuntimeError("mpv source URL and pinned revision are required")
    if not re.search(r"(?m)^License: LGPL-2\.1-or-later\s*$",info):
        raise RuntimeError("An audited LGPL mpv build is required")
    if not re.search(r"(?m)^Configuration: .*\-Dgpl=false(?:\s|$)",info):
        raise RuntimeError("mpv GPL-disabled build configuration is required")
    if any(p.is_symlink() for p in digital.rglob("*")):
        raise RuntimeError("Digital runtime must contain regular files, not symlinks")
    if not (digital/"lib").is_dir():
        raise RuntimeError("Digital runtime private libraries missing")
    notices=digital/"notices"
    if not notices.is_dir() or not any(p.is_file() and p.stat().st_size>0 for p in notices.rglob("*")):
        raise RuntimeError("mpv and linked dependency notices are missing")
    if execute:
        from digital_audio_candidate import candidate_entries
        candidate_entries(digital)
        env=dict(os.environ,LD_LIBRARY_PATH=str(digital/"lib"),LC_ALL="C")
        env.pop("LD_PRELOAD",None)
        env.pop("LD_AUDIT",None)
        def run(*args):
            return subprocess.run([str(mpv),"--no-config",*args],env=env,
                                  check=True,timeout=15,stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT,text=True).stdout
        version=run("--version")
        if not re.search(r"(?im)^mpv\s",version):
            raise RuntimeError("mpv runtime version check failed")
        drivers=run("--ao=help")
        if not re.search(r"(?m)^\s*alsa(?:\s|$)",drivers):
            raise RuntimeError("mpv build lacks the ALSA audio driver")
        options=run("--list-options")
        for option in ("audio-spdif","audio-device","input-ipc-client","access-references","audio-fallback-to-null"):
            if not re.search(r"(?m)^\s*--"+re.escape(option)+r"(?:\s|=|$)",options):
                raise RuntimeError("mpv build lacks option: "+option)
        # The decoder capability is independent of any attached receiver.
        # Actual encoded output and sync must be accepted on physical hardware.
        return version.splitlines()[0]
    return None

def verify(source, require_digital=False):
    for name in ("ffmpeg","ffprobe"):
        path=source/"bin"/name
        if not path.is_file() or not os.access(path,os.X_OK):
            raise RuntimeError("Bundled codec executable missing: "+name)
        with path.open("rb") as handle:
            if handle.read(4)!=b"\x7fELF":
                raise RuntimeError("Not a Linux ELF executable: "+name)
    if not (source/"lib").is_dir():
        raise RuntimeError("Codec bundle has no private shared libraries")
    for stem in ("avcodec","avformat","avutil","swresample","swscale"):
        if not any((source/"lib").glob("lib"+stem+".so.*")):
            raise RuntimeError("Bundled FFmpeg library missing: "+stem)
    decoders=codec_lines(read(source/"CODECS_INCLUDED.txt"))
    encoders=codec_lines(read(source/"ENCODERS_INCLUDED.txt"))
    missed=[x for x in REQUIRED_DECODERS if x not in decoders]
    missed+=["encoder:"+x for x in REQUIRED_ENCODERS if x not in encoders]
    if missed:
        raise RuntimeError("Codec build lacks required capabilities: "+", ".join(missed))
    demux=demuxer_lines(read(source/"CONTAINERS_INCLUDED.txt"))
    missed=[name for name in REQUIRED_DEMUXERS if name not in demux]
    if missed:
        raise RuntimeError("Codec build lacks required demuxers: "+", ".join(missed))
    config=read(source/"FFMPEG_CONFIGURATION.txt")
    # Nonfree/GPL builds may not be redistributed under the expected
    # LGPL-only portable codec terms. Audit licensing separately if needed.
    if re.search(r"(?<!\S)--enable-(?:gpl|nonfree)(?!\S)",config):
        raise RuntimeError("Codec build enables GPL/nonfree components; LGPL bundle rejected")
    if require_digital or (source/"digital-audio").exists():
        verify_digital_runtime(source)

def stage(root,source):
    root=root.resolve()
    source=source.resolve()
    verify(source, require_digital=True)
    verify_digital_runtime(source, execute=True)
    output=root/"desktop-codecs"
    temp=Path(tempfile.mkdtemp(prefix=".dk-codecs-",dir=root))
    try:
        (temp/"bin").mkdir()
        for name in ("ffmpeg","ffprobe"):
            shutil.copy2(source/"bin"/name,temp/"bin"/name)
        shutil.copytree(source/"lib",temp/"lib",symlinks=False)
        shutil.copytree(source/"digital-audio",temp/"digital-audio",symlinks=False)
        for filename in (
            "CODECS_INCLUDED.txt","CONTAINERS_INCLUDED.txt",
            "ENCODERS_INCLUDED.txt","FFMPEG_CONFIGURATION.txt",
        ):
            shutil.copy2(source/filename,temp/filename)
        if (root/"THIRD_PARTY_NOTICES.md").is_file():
            shutil.copy2(root/"THIRD_PARTY_NOTICES.md",temp/"THIRD_PARTY_NOTICES.md")
        verify(temp, require_digital=True)
        verify_digital_runtime(temp, execute=True)
        if output.exists():
            shutil.rmtree(output)
        os.replace(temp,output)
        print("Native codec payload prepared for original Chromium player:",output)
    finally:
        if temp.exists():shutil.rmtree(temp)

if __name__=="__main__":
    if len(sys.argv)!=3:
        raise SystemExit("Maintainer usage: prepare_desktop_codecs.py PROJECT_ROOT NATIVE_BUNDLE")
    stage(Path(sys.argv[1]),Path(sys.argv[2]))
