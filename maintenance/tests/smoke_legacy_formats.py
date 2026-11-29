#!/usr/bin/env python3
"""Generated media decode tests; no external media or end-user dependencies."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

CASES = (
    ('clip.h263', 'h263', 'h263', 'h263', '176x144', 25, ()),
    ('clip.m1v', 'mpeg1video', 'mpeg1video', 'mpeg1video', '160x120', 25, ()),
    ('clip.m2v', 'mpeg2video', 'mpeg2video', 'mpeg2video', '160x120', 25, ()),
    ('clip.mjpeg', 'mjpeg', 'mjpeg', 'mjpeg', '160x120', 25, ()),
    ('clip.ivf', 'ivf', 'libvpx', 'vp8', '160x120', 25, ()),
    ('clip.y4m', 'yuv4mpegpipe', 'rawvideo', 'rawvideo', '160x120', 25, ()),
    ('clip.rm', 'rm', 'rv10', 'rv10', '160x128', 25, ()),
    ('clip.dv', 'dv', 'dvvideo', 'dvvideo', '720x576', 25, ('-pix_fmt','yuv420p')),
    ('clip.gxf', 'gxf', 'mpeg2video', 'mpeg2video', '720x576', 25, ('-pix_fmt','yuv420p')),
    ('clip.cpk', 'film_cpk', 'cinepak', 'cinepak', '160x120', 25, ()),
    ('clip.drc', 'dirac', 'vc2', 'dirac', '160x120', 25, ()),
    ('clip.h264', 'h264', 'libx264', 'h264', '160x120', 25, ('-preset','ultrafast')),
)


def run(binary, *args):
    p = subprocess.run([binary, '-v', 'error', *args], check=False,
                       capture_output=True, text=True, timeout=90)
    if p.returncode:
        raise RuntimeError(p.stderr.strip() or f'{binary} exited {p.returncode}')
    return p.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ffmpeg', required=True)
    parser.add_argument('--ffprobe', required=True)
    parser.add_argument('--fixture-ffmpeg', default='ffmpeg')
    args = parser.parse_args()
    failed = []
    with tempfile.TemporaryDirectory(prefix='dk-legacy-') as tmp:
        for name, muxer, encoder, decoder, size, rate, options in CASES:
            target = str(Path(tmp) / name)
            try:
                run(args.fixture_ffmpeg, '-y', '-f', 'lavfi', '-i',
                    f'testsrc2=size={size}:rate={rate}', '-frames:v', '8',
                    '-an', '-c:v', encoder, '-threads', '1', *options, '-f', muxer, target)
                data = json.loads(run(args.ffprobe, '-show_entries',
                    'stream=codec_name,codec_type:format=format_name', '-of', 'json', target))
                assert any(x['codec_type']=='video' and x['codec_name']==decoder for x in data['streams']), data
                expected = {'mpeg1video':'mpegvideo','mpeg2video':'mpegvideo','mjpeg':'jpeg_pipe'}.get(muxer,muxer)
                assert expected in data['format']['format_name'].split(',') or (muxer=='mjpeg' and 'mjpeg' in data['format']['format_name'].split(',')), data
                run(args.ffmpeg, '-nostdin', '-xerror', '-i', target, '-map','0:v:0', '-f','null','-')
                print('PASS:', name, decoder, flush=True)
            except (RuntimeError, AssertionError, subprocess.TimeoutExpired) as error:
                failed.append(name)
                print('FAIL:',name,error,flush=True)
    if failed:
        raise SystemExit('Failed: '+', '.join(failed))


if __name__ == '__main__':
    main()
