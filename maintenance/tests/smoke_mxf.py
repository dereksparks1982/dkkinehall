#!/usr/bin/env python3
"""Generate short MXF fixtures and verify decoding with selected runtime binaries.
Maintainer test only; no end-user dependencies or persistent media writes.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile


def run(binary, *args):
    return subprocess.run(
        [binary, "-v", "error", *args], check=True, timeout=60,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
    ).stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", required=True)
    parser.add_argument("--ffprobe", required=True)
    parser.add_argument("--fixture-ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="dk-mxf-") as temp:
        for codec, options in (("mpeg2video", []), ("dnxhd", ["-profile:v", "dnxhr_lb"])):
            target = str(Path(temp) / (codec + ".mxf"))
            run(args.fixture_ffmpeg, "-y", "-f", "lavfi", "-i",
                "testsrc2=size=640x360:rate=25", "-f", "lavfi", "-i",
                "sine=frequency=440:sample_rate=48000", "-t", "1",
                "-c:v", codec, *options, "-pix_fmt", "yuv422p", "-threads", "2",
                "-c:a", "pcm_s24le", "-f", "mxf", target)
            info = json.loads(run(args.ffprobe, "-show_entries",
                                  "stream=codec_name,codec_type:format=format_name",
                                  "-of", "json", target))
            if "mxf" not in info["format"]["format_name"].split(","):
                raise RuntimeError("MXF demuxer did not identify " + target)
            tracks = {(s["codec_type"], s["codec_name"]) for s in info["streams"]}
            if not {("video", codec), ("audio", "pcm_s24le")} <= tracks:
                raise RuntimeError("Unexpected MXF track inventory: " + repr(tracks))
            run(args.ffmpeg, "-xerror", "-i", target, "-map", "0:v:0",
                "-map", "0:a:0", "-f", "null", "-")
            print("PASS: MXF", codec, "+ PCM 24-bit audio")


if __name__ == "__main__":
    main()
