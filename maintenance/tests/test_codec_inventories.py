#!/usr/bin/env python3
"""Codec inventory and packaging safety checks using synthetic fixtures.

No downloading, compiling, installing or real media playback.
"""
from pathlib import Path
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"maintenance"))
from prepare_desktop_codecs import (
    demuxer_lines,codec_lines,verify,REQUIRED_DECODERS,
    REQUIRED_ENCODERS,REQUIRED_DEMUXERS,
)

class CodecInventoryTest(unittest.TestCase):
    def test_demuxer_aliases(self):
        inventory="""File formats:
  D. = Demuxing supported
 --
 D  matroska,webm           Matroska/WebM
 D  mov,mp4,m4a,3gp,3g2,mj2 QuickTime
 D  avi AVI
 D  mpegts MPEG transport stream
 D  asf ASF
 D  flv FLV
 D  flic Autodesk Animator
 D  mxf Material eXchange Format
 D  r3d REDCODE R3D
 D  roq id RoQ
 D  image2 image sequence
"""
        names=demuxer_lines(inventory)
        self.assertTrue({"matroska","mov","avi","mpegts","asf","flv","flic","mxf","r3d","roq","image2"}.issubset(names))
        self.assertIn("webm",names)
        self.assertIn("mp4",names)

    def make_bundle(self,root,gpl=False):
        (root/"bin").mkdir()
        (root/"lib").mkdir()
        for name in ("ffmpeg","ffprobe"):
            binary=root/"bin"/name
            binary.write_bytes(b"\x7fELF synthetic test fixture")
            binary.chmod(0o755)
        for stem in ("avcodec","avformat","avutil","swresample","swscale"):
            (root/"lib"/("lib"+stem+".so.99")).write_bytes(
                b"\x7fELF synthetic test fixture")
        video={"h264","hevc","vp9","av1","mpeg2video","mpeg4","flic","dnxhd","prores","jpeg2000","qtrle","rpza","smc","cinepak","svq1","svq3","mjpeg","mjpegb","aic","8bps","roqvideo","dpx","exr","tiff"}
        decoders="\n".join(
            (" V..... " if x in video else " A..... ")+x+"  test decoder"
            for x in REQUIRED_DECODERS)+"\n"
        encoders="\n".join(
            (" S..... " if x=="webvtt" else
             " A..... " if x=="libopus" else " V..... ")+x+" test encoder"
            for x in REQUIRED_ENCODERS)+"\n"
        demuxers="\n".join(" D  "+name+" test demuxer"
                           for name in REQUIRED_DEMUXERS)+"\n"
        (root/"CODECS_INCLUDED.txt").write_text(decoders,encoding="utf-8")
        (root/"ENCODERS_INCLUDED.txt").write_text(encoders,encoding="utf-8")
        (root/"CONTAINERS_INCLUDED.txt").write_text(
            demuxers,encoding="utf-8")
        (root/"FFMPEG_CONFIGURATION.txt").write_text(
            "configuration: --enable-libvpx --enable-libopus "+
            ("--enable-gpl" if gpl else "--disable-gpl"),
            encoding="utf-8")

    def test_complete_lgpl_inventory_is_accepted(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            self.make_bundle(root)
            verify(root)

    def test_digital_runtime_required_for_new_release(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            self.make_bundle(root)
            with self.assertRaisesRegex(RuntimeError,"digital audio executable"):
                verify(root, require_digital=True)

    def test_digital_runtime_manifest_and_elf(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            self.make_bundle(root)
            digital=root/"digital-audio"
            (digital/"bin").mkdir(parents=True)
            (digital/"lib").mkdir()
            mpv=digital/"bin/mpv"
            mpv.write_bytes(b"\x7fELF\x02\x01"+b"\0"*12+b"\x3e\x00")
            mpv.chmod(0o755)
            info=digital/"MPV_BUILD_INFO.txt"
            info.write_text("Source: https://github.com/mpv-player/mpv\nRevision: "+"a"*40+"\nLicense: LGPL-2.1-or-later\nConfiguration: -Dgpl=false -Dalsa=enabled\n")
            notices=digital/"notices"
            notices.mkdir()
            (notices/"COPYING").write_text("synthetic fixture")
            verify(root, require_digital=True)
            info.write_text(info.read_text().replace("-Dgpl=false","-Dgpl=true"))
            with self.assertRaisesRegex(RuntimeError,"GPL-disabled"):
                verify(root, require_digital=True)
            mpv.write_bytes(b"not an elf")
            with self.assertRaisesRegex(RuntimeError,"Linux x86-64 ELF"):
                verify(root, require_digital=True)

    def test_missing_professional_format_is_rejected(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","mxf"), ("CODECS_INCLUDED.txt","dnxhd"), ("CODECS_INCLUDED.txt","pcm_s24le")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                inventory.write_text(inventory.read_text().replace(capability,"unavailable"),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_native_legacy_audit_inventory(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","bmv"), ("CONTAINERS_INCLUDED.txt","simbiosis_imx"), ("CODECS_INCLUDED.txt","asv1"), ("CODECS_INCLUDED.txt","notchlc"), ("CODECS_INCLUDED.txt","vmnc"), ("CODECS_INCLUDED.txt","xan_wc4")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                inventory.write_text(inventory.read_text().replace(" "+capability+" "," missing_"+capability+" "),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_discontinued_codec_inventory_is_mandatory(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","mxg"), ("CONTAINERS_INCLUDED.txt","evc"), ("CODECS_INCLUDED.txt","g2m"), ("CODECS_INCLUDED.txt","mxpeg"), ("CODECS_INCLUDED.txt","hq_hqa"), ("CODECS_INCLUDED.txt","speedhq")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                # Replace a whole inventory token, not a substring of another codec.
                import re
                inventory.write_text(re.sub(r"(?<![\\w-])"+re.escape(capability)+r"(?![\\w-])","unavailable",inventory.read_text()),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_broadcast_and_camera_inventory_is_mandatory(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","obu"), ("CONTAINERS_INCLUDED.txt","mlv"), ("CONTAINERS_INCLUDED.txt","dhav"), ("CODECS_INCLUDED.txt","v210"), ("CODECS_INCLUDED.txt","idcinvideo")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                inventory.write_text(inventory.read_text().replace(capability,"unavailable"),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_scientific_and_archival_inventory_is_mandatory(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","ser"), ("CONTAINERS_INCLUDED.txt","fits"), ("CONTAINERS_INCLUDED.txt","apng"), ("CODECS_INCLUDED.txt","huffyuv"), ("CODECS_INCLUDED.txt","camstudio"), ("CODECS_INCLUDED.txt","cfhd")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                inventory.write_text(inventory.read_text().replace(capability,"unavailable"),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_legacy_inventory_is_mandatory(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","cdxl"), ("CONTAINERS_INCLUDED.txt","ipmovie"), ("CONTAINERS_INCLUDED.txt","vvc"), ("CODECS_INCLUDED.txt","binkvideo"), ("CODECS_INCLUDED.txt","smackvid"), ("CODECS_INCLUDED.txt","interplayvideo")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                inventory.write_text(inventory.read_text().replace(capability,"unavailable"),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_missing_expanded_format_is_rejected(self):
        for filename, capability in (("CONTAINERS_INCLUDED.txt","r3d"), ("CONTAINERS_INCLUDED.txt","roq"), ("CONTAINERS_INCLUDED.txt","image2"), ("CODECS_INCLUDED.txt","roqvideo"), ("CODECS_INCLUDED.txt","tiff")):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/filename
                inventory.write_text(inventory.read_text().replace(capability,"unavailable"),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_missing_quicktime_decoder_is_rejected(self):
        for capability in ("qtrle", "svq3", "qdm2", "mace6"):
            with self.subTest(capability=capability), tempfile.TemporaryDirectory() as temp:
                root=Path(temp)
                self.make_bundle(root)
                inventory=root/"CODECS_INCLUDED.txt"
                inventory.write_text(inventory.read_text().replace(capability,"unavailable"),encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError,capability):
                    verify(root)

    def test_missing_encoder_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            self.make_bundle(root)
            enc=root/"ENCODERS_INCLUDED.txt"
            enc.write_text(enc.read_text().replace("libopus","missing_opus"))
            with self.assertRaisesRegex(RuntimeError,"encoder:libopus"):
                verify(root)

    def test_gpl_packaging_is_not_mislabeled_lgpl(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            self.make_bundle(root,gpl=True)
            with self.assertRaisesRegex(RuntimeError,"GPL/nonfree"):
                verify(root)

if __name__=="__main__":
    unittest.main()
