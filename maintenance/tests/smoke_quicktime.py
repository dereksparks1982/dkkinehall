#!/usr/bin/env python3
"""Maintainer QuickTime video + audio fixture smoke test, no Apple runtime."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile


def run(binary, *args):
    return subprocess.run([binary, "-v", "error", *args], check=True,
                          timeout=60, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, text=True).stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", required=True)
    parser.add_argument("--ffprobe", required=True)
    parser.add_argument("--fixture-ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="dk-quicktime-") as temp:
        for codec in ("qtrle", "rpza", "smc", "cinepak", "svq1", "mjpeg"):
            target = str(Path(temp) / (codec + ".qt"))
            run(args.fixture_ffmpeg, "-y", "-f", "lavfi", "-i",
                "testsrc2=size=160x120:rate=15", "-f", "lavfi", "-i",
                "sine=frequency=440:sample_rate=22050", "-t", "1",
                "-c:v", codec, "-threads", "1", "-c:a", "adpcm_ima_qt",
                "-f", "mov", target)
            info = json.loads(run(args.ffprobe, "-show_entries",
                                  "stream=codec_name,codec_type:format=format_name",
                                  "-of", "json", target))
            if "mov" not in info["format"]["format_name"].split(","):
                raise RuntimeError("Not recognized as QuickTime: " + target)
            tracks = {(s["codec_type"], s["codec_name"]) for s in info["streams"]}
            if not {("video", codec), ("audio", "adpcm_ima_qt")} <= tracks:
                raise RuntimeError("Unexpected track inventory: " + repr(tracks))
            run(args.ffmpeg, "-xerror", "-i", target, "-map", "0:v:0",
                "-map", "0:a:0", "-f", "null", "-")
            print("PASS: QuickTime", codec, "+ IMA ADPCM")


if __name__ == "__main__":
    main()
