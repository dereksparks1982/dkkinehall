#!/usr/bin/env python3
"""Regression: every native codec module is included in installed archives."""
import io
import pathlib
import re
import sys
import tarfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "maintenance"))
from codec_bundle import InstalledCodecBundle, APP_PREFIX

class CodecDependenciesTest(unittest.TestCase):
    def test_codec_module_closure(self):
        bundle = InstalledCodecBundle(ROOT)
        source = (ROOT / "desktop/codec-host.cjs").read_text()
        required = set(re.findall(r'require\(["\x27]\./([^"\x27]+\.cjs)["\x27]\)', source))
        # Library host is supplied by the separate LibraryBundle.
        required.discard("library-host.cjs")
        self.assertIn("subtitle-sidecar.cjs", required)
        archive_data = io.BytesIO()
        with tarfile.open(fileobj=archive_data, mode="w") as archive:
            bundle.add_entries(archive)
        archive_data.seek(0)
        with tarfile.open(fileobj=archive_data, mode="r") as archive:
            for name in required:
                target = "./" + APP_PREFIX + "desktop/" + name
                self.assertEqual(archive.extractfile(target).read(), (ROOT / "desktop" / name).read_bytes())

if __name__ == "__main__":
    unittest.main()
