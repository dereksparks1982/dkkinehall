#!/usr/bin/env python3
"""Maintainer-only decode checks for discontinued formats and packed video."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

CASES = [
    ("amv", "amv", "amv", "yuvj420p", "160x128"),
    ("mod", "mpeg", "mpeg2video", "yuv420p", "176x144"),
    ("avi", "avi", "speedhq", "yuv422p", "176x144"),
    ("avi", "avi", "ffvhuff", "yuv422p", "176x144"),
    ("mov", "mov", "r10k", "gbrp10le", "176x144"),
    ("mov", "mov", "v308", "yuv444p", "176x144"),
    ("mov", "mov", "v408", "yuva444p", "176x144"),
    ("avi", "avi", "y41p", "yuv411p", "176x144"),
    ("avi", "avi", "yuv4", "yuv420p", "176x144"),
]


def run(binary, *args):
    result = subprocess.run([binary, "-v", "error", *args], check=True,
                            capture_output=True, text=True, timeout=60)
    return result.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", required=True)
    parser.add_argument("--ffprobe", required=True)
    parser.add_argument("--fixture-ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="dk-discontinued-") as tmp:
        for ext, muxer, codec, pixel, size in CASES:
            target = str(Path(tmp) / (codec + "." + ext))
            sound = codec == "amv"
            run(args.fixture_ffmpeg, "-y", "-f", "lavfi", "-i",
                "testsrc2=size=" + size + ":rate=25",
                *(["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=22050"] if sound else []),
                "-frames:v", "12", "-c:v", codec, "-pix_fmt", pixel, "-threads", "1",
                *(["-c:a", "adpcm_ima_amv", "-ac", "1", "-ar", "22050", "-block_size", "882"] if sound else ["-an"]),
                "-f", muxer, target)
            report = json.loads(run(args.ffprobe, "-count_frames", "-show_entries",
                "stream=codec_name,codec_type,nb_read_frames", "-of", "json", target))
            tracks = {(s["codec_type"], s["codec_name"]): int(s["nb_read_frames"])
                      for s in report["streams"]}
            if tracks.get(("video", codec)) != 12:
                raise RuntimeError("Unexpected video stream: " + repr(tracks))
            if sound and tracks.get(("audio", "adpcm_ima_amv")) != 12:
                raise RuntimeError("Unexpected AMV audio: " + repr(tracks))
            run(args.ffmpeg, "-nostdin", "-xerror", "-i", target,
                "-map", "0:v:0", "-map", "0:a:0?", "-f", "null", "-")
            print("PASS:", codec, "12 video frames", "+ 12 audio frames" if sound else "", flush=True)


if __name__ == "__main__":
    main()
