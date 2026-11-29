#!/usr/bin/env python3
"""Generated legacy video codec regression tests (maintainer-only)."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

CASES = (
    ('asv1','asv1','avi','yuv420p'),
    ('asv2','asv2','avi','yuv420p'),
    ('avrp','avrp','mov','gbrp10le'),
    ('cljr','cljr','avi','yuv411p'),
    ('flashsv','flashsv','flv','bgr24'),
    ('flashsv2','flashsv2','flv','bgr24'),
    ('flv','flv1','flv','yuv420p'),
    ('msmpeg4v2','msmpeg4v2','avi','yuv420p'),
    ('msmpeg4','msmpeg4v3','avi','yuv420p'),
    ('msvideo1','msvideo1','avi','rgb555le'),
    ('snow','snow','avi','yuv420p'),
    ('zlib','zlib','avi','bgr24'),
    ('rv20','rv20','rm','yuv420p'),
)


def run(binary,*args):
    result = subprocess.run([binary,'-v','error',*args],capture_output=True,text=True,timeout=60)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f'exit {result.returncode}')
    return result.stdout


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ffmpeg',required=True)
    parser.add_argument('--ffprobe',required=True)
    parser.add_argument('--fixture-ffmpeg',default='ffmpeg')
    args=parser.parse_args()
    failures=[]
    with tempfile.TemporaryDirectory(prefix='dk-video-') as folder:
        for encoder,codec,container,pix in CASES:
            target=str(Path(folder)/(encoder+'.'+container))
            try:
                run(args.fixture_ffmpeg,'-y','-f','lavfi','-i','testsrc2=size=176x144:rate=25','-frames:v','12','-an','-c:v',encoder,'-threads','1','-pix_fmt',pix,'-f',container,target)
                data=json.loads(run(args.ffprobe,'-count_frames','-select_streams','v:0','-show_entries','stream=codec_name,nb_read_frames','-of','json',target))['streams'][0]
                if data.get('codec_name')!=codec or int(data['nb_read_frames'])!=12:
                    raise RuntimeError(repr(data))
                run(args.ffmpeg,'-nostdin','-xerror','-i',target,'-map','0:v:0','-f','null','-')
                print('PASS:',encoder,flush=True)
            except (RuntimeError,ValueError,KeyError,subprocess.TimeoutExpired) as exc:
                print('FAIL:',encoder,exc,flush=True)
                failures.append(encoder)
    if failures:
        raise SystemExit('Failed: '+', '.join(failures))


if __name__=='__main__':
    main()
