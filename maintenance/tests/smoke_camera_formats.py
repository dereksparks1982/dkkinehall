#!/usr/bin/env python3
"""Maintainer-only generated elementary-stream, container and 10-bit tests."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

CASES = (
    ('obu','obu','libaom-av1','av1','yuv420p'),
    ('ogm','ogg','libtheora','theora','yuv420p'),
    ('m2t','mpegts','mpeg2video','mpeg2video','yuv420p'),
    ('dvr-ms','asf','wmv2','wmv2','yuv420p'),
    ('mov','mov','v210','v210','yuv422p10le'),
    ('mov','mov','r210','r210','gbrp10le'),
    ('mov','mov','v410','v410','yuv444p10le'),
    ('mj2','mov','jpeg2000','jpeg2000','rgb24'),
)


def run(binary, *args):
    p = subprocess.run([binary, '-v', 'error', *args], capture_output=True,
                       text=True, timeout=90)
    if p.returncode:
        raise RuntimeError(p.stderr or str(p.returncode))
    return p.stdout


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--ffmpeg', required=True)
    p.add_argument('--ffprobe', required=True)
    p.add_argument('--fixture-ffmpeg', default='ffmpeg')
    args = p.parse_args()
    with tempfile.TemporaryDirectory(prefix='dk-camera-') as temp:
        for i,(ext,mux,enc,dec,pix) in enumerate(CASES):
            target = str(Path(temp) / f'{i}.{ext}')
            run(args.fixture_ffmpeg,'-y','-f','lavfi','-i',
                'testsrc2=size=192x144:rate=25','-frames:v','12','-an',
                '-c:v',enc,'-pix_fmt',pix,'-threads','1','-f',mux,target)
            report = json.loads(run(args.ffprobe,'-count_frames',
                '-select_streams','v:0','-show_entries','stream=codec_name,nb_read_frames',
                '-of','json',target))['streams'][0]
            if report['codec_name'] != dec or int(report['nb_read_frames']) != 12:
                raise RuntimeError(repr(report))
            run(args.ffmpeg,'-nostdin','-xerror','-i',target,'-map','0:v:0','-f','null','-')
            print('PASS:',ext,dec,'12 frames',flush=True)


if __name__ == '__main__':
    main()
