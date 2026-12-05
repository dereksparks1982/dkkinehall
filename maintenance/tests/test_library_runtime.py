#!/usr/bin/env python3
"""Source-only runtime integration regression checks. No compiling/installing.

These tests use synthetic Electron startup/preload source and never touch the
actual installed player's binary, codecs or icons.
"""
import io
import pathlib
import sys
import tarfile
import tempfile
import unittest

ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"maintenance"))
from library_bundle import LibraryBundle, ORIGINAL, LEGACY_LIBRARY, LIBRARY, BOOT
from codec_bundle import CodecBundle
from sync_original_runtime import verify_player_settings, stage_standalone_background

class LibraryRuntimeTest(unittest.TestCase):
    def setUp(self):
        self.bridge=LibraryBundle(ROOT)


    def test_only_history_shelves_allow_landscape(self):
        allowed = ("#libraryUpNext > .library-card > .library-poster",
                   "#continueWatching > .library-card > .library-poster")
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            docs = root / "docs"
            docs.mkdir()
            for name in ("library-home.css", "player.css", "live-tv.css"):
                (docs / name).write_bytes((ROOT / "docs" / name).read_bytes())
            validator = LibraryBundle.__new__(LibraryBundle)
            validator.root = root
            validator.assert_portrait_cards()
            css = docs / "library-home.css"
            original = css.read_text()
            for shelf in allowed:
                self.assertIn(shelf + "{aspect-ratio:16/9!important", original)
                for selector in ("#libraryCollection > .library-card > .library-poster",
                                 ".library-card .library-poster",
                                 shelf + ", #libraryCollection .library-poster"):
                    with self.subTest(shelf=shelf, selector=selector):
                        css.write_text(original.replace(shelf + "{aspect-ratio:16/9", selector + "{aspect-ratio:16/9"))
                        with self.assertRaisesRegex(RuntimeError, "Non-portrait"):
                            validator.assert_portrait_cards()
                css.write_text(original.replace(shelf + "{aspect-ratio:16/9", shelf + "{aspect-ratio:4/3"))
                with self.assertRaisesRegex(RuntimeError, "Non-portrait"):
                    validator.assert_portrait_cards()

    def test_background_staging_accepts_current_source_and_legacy_rules(self):
        desired = 'url("./images/tricolour-mosaic.png") center center / 100% 100% fixed no-repeat'
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            docs = root / "docs"
            docs.mkdir()
            source = root / "assets/images/Triangular Blue Red Geometric Mosaic.png"
            source.parent.mkdir(parents=True)
            source.write_bytes(b"background fixture")
            css = docs / "player.css"
            # Exercise actual current repository CSS, not just fixtures.
            css.write_bytes((ROOT / "docs/player.css").read_bytes())
            stage_standalone_background(root, docs)
            installed = css.read_text()
            self.assertEqual(installed.count(desired), 1)
            root_rule = installed[installed.index("/* Paint on the unzoomed"):installed.index(".topbar {",installed.index("/* Paint on the unzoomed"))]
            self.assertIn("html {", root_rule)
            self.assertIn(desired, root_rule)
            self.assertIn("body { background:transparent; }", root_rule)
            for name in ("soviet-poster.png", "vintage-film-frame.png", "tricolour-mosaic.png"):
                for size in ("contain", "cover", "100% 100%"):
                    with self.subTest(name=name, size=size):
                        css.write_text(f'body {{background: url("./images/{name}") center center / {size} fixed no-repeat #1b0508;}}')
                        stage_standalone_background(root, docs)
                        self.assertEqual(css.read_text().count(desired), 1)
                        self.assertEqual((docs / "images/tricolour-mosaic.png").read_bytes(), b"background fixture")
                        before = css.read_text()
                        stage_standalone_background(root, docs)
                        self.assertEqual(css.read_text(), before)
            for invalid in ("body {}", desired + ";" + desired):
                css.write_text(invalid)
                with self.assertRaisesRegex(RuntimeError, "exactly one"):
                    stage_standalone_background(root, docs)

    def test_settings_gear_only_on_video_bar(self):
        html=(ROOT/"docs"/"index.html").read_bytes()
        verify_player_settings(html)
        self.assertEqual(html.count(b'data-settings-location="player-bar"'),1)

    def test_legacy_top_playback_button_is_rejected(self):
        html=(ROOT/"docs"/"index.html").read_bytes()
        self.assertIn(b'<div class="header-tools">',html)
        old=(b'<div class="header-tools">'
             b'<details class="playback-settings">'
             b'<summary>Playback settings</summary></details>')
        legacy=html.replace(b'<div class="header-tools">',old,1)
        with self.assertRaisesRegex(RuntimeError,"Legacy Playback settings"):
            verify_player_settings(legacy)

    def test_original_player_startup_stays_available_in_second_window(self):
        main=(b'"use strict";\n'
              b'app.setAppUserModelId("org.dksoftworks.dk-kinehall");\n'
              b'const player="/app/docs/index.html";\n'
              b'void win.loadFile(player);\n')
        patched=self.bridge.patch_main(main)
        self.assertNotIn(ORIGINAL,patched)
        self.assertIn(LIBRARY,patched)
        self.assertIn(BOOT,patched)
        self.assertIn(b'dk-kinehall',patched)
        # A later installer run creates a fresh adapter over the patched
        # archive, and must not duplicate the Library Home bootstrap.
        second=LibraryBundle(ROOT).patch_main(patched)
        self.assertEqual(second.count(BOOT),1)
        self.assertEqual(self.bridge.main_count,1)

    def test_original_preload_survives_library_injection(self):
        preload=(b'const {contextBridge}=require("electron");\n'
                 b'contextBridge.exposeInMainWorld("DKStandalone", {});\n')
        once=self.bridge.patch_preload("resources/app/preload.cjs",preload)
        self.assertIn(preload,once)
        self.assertIn(b'exposeInMainWorld("DKLibraryBridge"',once)
        self.assertEqual(once.count(b"DK Kinehall library preload start"),1)

    def test_ambiguous_preload_is_rejected(self):
        preload=(b'const {contextBridge}=require("electron");\n'
                 b'contextBridge.exposeInMainWorld("DKStandalone", {});\n')
        self.bridge.patch_preload("resources/app/preload.cjs",preload)
        with self.assertRaisesRegex(RuntimeError,"More than one"):
            self.bridge.patch_preload("resources/app/extra.cjs",preload)

    @staticmethod
    def enabled_codec():
        # Exercise the native-codec path without requiring binary payloads.
        codec=CodecBundle.__new__(CodecBundle)
        codec.enabled=True
        codec.main_count=0
        codec.main_done=False
        return codec

    def test_enabled_codec_accepts_all_startup_generations_repeatedly(self):
        for source in (ORIGINAL, LEGACY_LIBRARY+b"\n"+BOOT, LIBRARY+b"\n"+BOOT):
            with self.subTest(source=source):
                data=source
                for _ in range(3):
                    codec=self.enabled_codec()
                    self.assertEqual(codec.patch("resources/app/main.cjs",data),data)
                    self.assertTrue(codec.main_done)
                    data=LibraryBundle(ROOT).patch_main(data)
                    self.assertEqual(data.count(LIBRARY),1)
                    self.assertEqual(data.count(BOOT),1)

    def test_enabled_codec_rejects_ambiguous_or_incomplete_startup(self):
        for source in (b"unknown", ORIGINAL+ORIGINAL, ORIGINAL+LIBRARY+BOOT,
                       LIBRARY, LEGACY_LIBRARY, LIBRARY+LIBRARY+BOOT,
                       LIBRARY+BOOT+BOOT, ORIGINAL+BOOT):
            with self.subTest(source=source):
                with self.assertRaises(RuntimeError):
                    self.enabled_codec().patch("resources/app/main.cjs",source)

    def test_enabled_codec_rejects_duplicate_main_members(self):
        codec=self.enabled_codec()
        codec.patch("resources/app/main.cjs",ORIGINAL)
        with self.assertRaises(RuntimeError):
            codec.patch("resources/app/main.cjs",ORIGINAL)

    def test_empty_codec_backend_never_claims_bundled_decoder(self):
        codecs=CodecBundle(ROOT)
        self.assertFalse(codecs.enabled)
        sample=b'void win.loadFile(player);'
        self.assertEqual(codecs.patch("resources/app/main.cjs",sample),sample)
        codecs.assert_ready()

    def test_patched_window_contains_no_server_dependency(self):
        code=(ROOT/"desktop"/"library-host.cjs").read_text()
        self.assertIn("new BrowserWindow",code)
        self.assertIn("Original DKStandalone preload missing",code)
        self.assertIn('path.join(appRoot,"preload.cjs")',code)
        self.assertIn("player.loadFile(playerFile",code)
        self.assertIn('dk-library:discover',code)
        self.assertIn('dk-library:delete-video',code)
        self.assertTrue((ROOT/"desktop"/"library-indexer.cjs").is_file())
        self.assertNotIn("jellyfin-server",code)
        self.assertNotIn("plex-server",code)

if __name__=="__main__":
    unittest.main()
