#!/usr/bin/env python3
"""Source-only startup checks; no installed files or codecs are modified."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from codec_bundle import CodecBundle
from library_bundle import ORIGINAL, LEGACY_LIBRARY, LIBRARY, BOOT, LibraryBundle

class StartupTest(unittest.TestCase):
    def codec(self):
        bundle=CodecBundle.__new__(CodecBundle)
        bundle.enabled=True
        bundle.main_count=0
        bundle.main_done=False
        return bundle

    def test_repeated_generations(self):
        for data in (ORIGINAL, LEGACY_LIBRARY+b"\n"+BOOT, LIBRARY+b"\n"+BOOT):
            for _ in range(3):
                codec=self.codec()
                self.assertEqual(codec.patch("resources/app/main.cjs",data),data)
                self.assertTrue(codec.main_done)
                library=LibraryBundle.__new__(LibraryBundle)
                library.main_count=0
                data=library.patch_main(data)
                self.assertEqual(data.count(LIBRARY),1)
                self.assertEqual(data.count(BOOT),1)

    def test_invalid_startup_rejected(self):
        for data in (b"unknown", ORIGINAL+ORIGINAL, LIBRARY, LIBRARY+BOOT+BOOT, ORIGINAL+LIBRARY+BOOT):
            with self.subTest(data=data), self.assertRaises(RuntimeError):
                self.codec().patch("resources/app/main.cjs",data)

if __name__=="__main__":
    unittest.main()
