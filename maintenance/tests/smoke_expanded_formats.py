#!/usr/bin/env python3
"""Maintainer-only generated RoQ and optional real RED camera decode checks."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile


def run(binary, *args):
    return subprocess.run([binary, "-v", "error", *args], check=True,
                          timeout=120, capture_output=True, text=True).stdout


def check(ffmpeg, ffprobe, source, expected_format, expected_tracks, duration=None):
    info = json.loads(run(ffprobe, "-show_entries",
                         "stream=codec_name,codec_type:format=format_name",
                         "-of", "json", str(source)))
    if expected_format not in info["format"]["format_name"].split(","):
        raise RuntimeError("Unexpected container: " + str(source))
    tracks = {(s["codec_type"], s["codec_name"]) for s in info["streams"]}
    if not expected_tracks <= tracks:
        raise RuntimeError("Unexpected tracks: " + repr(tracks))
    args = ["-nostdin", "-xerror", "-i", str(source), "-map", "0:v:0", "-map", "0:a:0?"]
    if duration is not None:
        args += ["-t", str(duration)]
    run(ffmpeg, *args, "-f", "null", "-")
    print("PASS:", expected_format, sorted(tracks))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ffmpeg", required=True)
    p.add_argument("--ffprobe", required=True)
    p.add_argument("--fixture-ffmpeg", default="ffmpeg")
    p.add_argument("--r3d", type=Path, help="Optional lawfully obtained RED camera sample")
    args = p.parse_args()
    with tempfile.TemporaryDirectory(prefix="dk-formats-") as temp:
        target = Path(temp) / "cinematic.roq"
        run(args.fixture_ffmpeg, "-y", "-f", "lavfi", "-i",
            "testsrc2=size=128x128:rate=30", "-f", "lavfi", "-i",
            "sine=frequency=440:sample_rate=22050", "-t", "1",
            "-c:v", "roqvideo", "-threads", "1", "-c:a", "roq_dpcm",
            "-f", "roq", str(target))
        check(args.ffmpeg, args.ffprobe, target, "roq",
              {("video", "roq"), ("audio", "roq_dpcm")})
    if args.r3d:
        check(args.ffmpeg, args.ffprobe, args.r3d.resolve(strict=True), "r3d",
              {("video", "jpeg2000")}, duration=2)
    else:
        print("SKIP: no R3D sample supplied")


if __name__ == "__main__":
    main()
