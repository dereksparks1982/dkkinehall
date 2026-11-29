#!/usr/bin/env python3
"""Generate scientific, animation and archival fixtures and verify all frames."""
import argparse
import json
from pathlib import Path
import struct
import subprocess
import tempfile

CASES = [
    ('gif','gif','rgb8'), ('apng','apng','rgba'), ('h261','h261','yuv420p'),
    ('avi','huffyuv','yuv422p'), ('avi','magicyuv','yuv420p'),
    ('mov','cfhd','yuv422p10le'), ('mov','hap','rgba'), ('mkv','ffv1','yuv420p'),
    ('avi','utvideo','yuv420p'), ('avi','zmbv','bgr0'), ('fits','fits','gray16be'),
]


def run(binary, *args):
    p = subprocess.run([binary, '-v', 'error', *args], capture_output=True,
                       text=True, timeout=60)
    if p.returncode:
        raise RuntimeError(p.stderr or str(p.returncode))
    return p.stdout


def verify(args, path, codec):
    info = json.loads(run(args.ffprobe, '-count_frames', '-select_streams', 'v:0',
                          '-show_entries', 'stream=codec_name,nb_read_frames',
                          '-of', 'json', str(path)))['streams'][0]
    if info['codec_name'] != codec or int(info['nb_read_frames']) != 5:
        raise RuntimeError('Unexpected decoded stream: ' + repr(info))
    run(args.ffmpeg, '-nostdin', '-xerror', '-i', str(path),
        '-map', '0:v:0', '-f', 'null', '-')
    print('PASS:', path.name, codec, '5 frames', flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--ffmpeg', required=True)
    p.add_argument('--ffprobe', required=True)
    p.add_argument('--fixture-ffmpeg', default='ffmpeg')
    args = p.parse_args()
    with tempfile.TemporaryDirectory(prefix='dk-scientific-') as temp:
        for ext, codec, pixel in CASES:
            target = Path(temp) / (codec + '.' + ext)
            run(args.fixture_ffmpeg, '-y', '-f', 'lavfi', '-i',
                'testsrc2=size=176x144:rate=25', '-frames:v', '5', '-an',
                '-c:v', codec, '-pix_fmt', pixel, '-threads', '1', str(target))
            verify(args, target, codec)
        target = Path(temp) / 'capture.ser'
        w, h, n = 32, 24, 5
        target.write_bytes(b'LUCAM-RECORDER' + struct.pack('<7I', 0, 0, 0, w, h, 8, n)
                           + bytes(120) + struct.pack('<2Q', 0, 0)
                           + bytes(i % 256 for i in range(w*h*n)))
        verify(args, target, 'rawvideo')


if __name__ == '__main__':
    main()
