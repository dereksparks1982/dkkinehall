#!/usr/bin/env python3
"""Round-trip regression for the actual historical converter profiles."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
# Evaluate only the pure profile object and argument builder from the host,
# not Electron's application startup code.
NODE = r"""
const fs=require("node:fs"), vm=require("node:vm");
const source=fs.readFileSync(process.argv[1],"utf8");
const start=source.indexOf("const historicalConversionProfiles=");
const end=source.indexOf("// Original DK FLIC writer:",start);
if(start<0||end<0)throw Error("Missing historical converter code");
const rows=vm.runInNewContext(source.slice(start,end)+"\nObject.entries(historicalConversionProfiles).map(([id,p])=>({id,...p,args:historicalConversionOptions(p,0)}));");
process.stdout.write(JSON.stringify(rows));
"""

def run(binary, *args):
    result = subprocess.run([binary, *args], capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f"Exit {result.returncode}")
    return result.stdout

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", required=True)
    parser.add_argument("--ffprobe", required=True)
    parser.add_argument("--fixture-ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    profiles = json.loads(run("node", "-e", NODE, str(ROOT / "desktop/library-host.cjs")))
    if not profiles:
        raise RuntimeError("No converter profiles")
    failures = []
    with tempfile.TemporaryDirectory(prefix="dk-converter-test-") as folder:
        source = str(Path(folder) / "source.mp4")
        run(args.fixture_ffmpeg, "-v", "error", "-f", "lavfi", "-i",
            "testsrc2=size=320x240:rate=25", "-f", "lavfi", "-i",
            "sine=frequency=440:sample_rate=48000", "-t", "0.48",
            "-c:v", "mpeg4", "-c:a", "aac", source)
        for p in profiles:
            try:
                dest = str(Path(folder) / (p["id"] + "." + p["ext"]))
                run(args.ffmpeg, "-v", "error", "-nostdin", "-n",
                    "-protocol_whitelist", "file", "-i", source, *p["args"], dest)
                streams = json.loads(run(args.ffprobe, "-v", "error",
                    "-count_frames", "-show_entries",
                    "stream=codec_name,codec_type,nb_read_frames",
                    "-of", "json", dest))["streams"]
                assert any(s["codec_name"] == p["codec"] and int(s["nb_read_frames"]) == p.get("fixtureFrames", 12)
                           for s in streams if s["codec_type"] == "video"), streams
                assert any(int(s["nb_read_frames"]) > 0
                           for s in streams if s["codec_type"] == "audio"), streams
                run(args.ffmpeg, "-v", "error", "-nostdin", "-xerror",
                    "-abort_on", "empty_output", "-protocol_whitelist", "file",
                    "-i", dest, "-map", "0:V:0", "-map", "0:a:0",
                    "-f", "null", "-")
                print("PASS:", p["id"], flush=True)
            except (RuntimeError, AssertionError, ValueError, KeyError, subprocess.TimeoutExpired) as exc:
                failures.append(p["id"])
                print("FAIL:", p["id"], exc, flush=True)
    if failures:
        raise SystemExit("Failed: " + ", ".join(failures))

if __name__ == "__main__":
    main()
