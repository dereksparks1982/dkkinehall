# DK Media Window

**Every era. Every format. One player.**

**DK Kinehall** is a free, offline-first media player and personal cinema library from **DK Softworks**. Watch movies and TV episodes, enjoy music, manage your collection and use built-in media tools in one desktop application.

## Features

- Local movie and TV library with artwork, metadata, search, collections, Favorites and Watchlist.
- Media playback with resume, queue, subtitles, chapters, audio and picture controls.
- Live TV, internet radio and personal scheduled channels.
- DVR Centre, downloads and media management tools.
- Customisable Metro-style interface and independent tile layouts.
- Advanced library filters, viewing history and local metadata editing.

## Get DK Kinehall

**Standalone Linux:** Follow the [installation and update guide](docs/PORTABLE_LINUX.md). The standalone edition has more features than the browser version.

**Update an existing installation:** Run the official one-command updater in a terminal:

```bash
python3 -c 'import urllib.request,subprocess; subprocess.run(["bash"],input=urllib.request.urlopen("https://raw.githubusercontent.com/dereksparks1982/dkkinehall/main/maintenance/update_existing_linux.sh",timeout=30).read(),check=True)'
```

**Web edition:** [Try DK Kinehall in your browser](https://dereksparks1982.github.io/dkkinehall/) (limited functionality).

## Start watching

1. Open **Home** and use **Add Folder** in Movies or TV Shows to select your media folders.
2. Choose a movie or episode to see its information. **Play** starts that selection immediately; **Add to Queue** preserves what is already playing.
3. Open **Player → Settings** for playback, subtitle, picture and audio controls. Use **Live TV** for supported antenna or internet television.

## Development status

**Current version: 1.173.0.**

DK Kinehall is under active development. Some formats, devices, disc menus, network features and advanced tools are incomplete or depend on the installed codec and hardware support. **DK Studio** is evolving toward a fuller video editor; it is not yet a complete professional editing suite.

Detailed implementation notes and work in progress are kept in the project documentation, not in this README.

## Project information

The standalone Player and Library footers group DK Kinehall with ACP on the left, and DK Softworks with RU on the right.

- [Linux installation and updates](docs/PORTABLE_LINUX.md)
- [Roadmap and feature status](docs/ROADMAP.md)
- [Development history](docs/DEVELOPMENT_HISTORY.md)
- [Technical audit](docs/PROJECT_AUDIT_2026-11-30.md)
- [Universal format roadmap](docs/UNIVERSAL_FORMAT_ROADMAP.md)
- [Contact DK Softworks](CONTACT.md)
- [Third-party credits](THIRD_PARTY_NOTICES.md)

## License

Free for personal and business use. DK Softworks' original software may not be sold or repackaged for distribution without permission. See [LICENSE](LICENSE) for the full terms; third-party components retain their own licenses.

### Radio receivers

The Radio sidebar contains My Radio and an AM/FM hardware receiver panel. Native FM uses a Linux V4L2 radio device, `v4l2-ctl`, matching Hauppauge/cx231xx ALSA capture and `arecord`. An optional compatible RTL-SDR receiver uses `rtl_fm` for FM or AM; medium-wave AM requires a receiver capable of that band. These optional hardware tools are detected, not silently installed. A DVB-only television frontend is not a radio receiver. Hardware reception is not yet certified on installed systems.

### Library performance regression checks

From the project checkout, run `node maintenance/test-library-performance.cjs`. This uses temporary synthetic video fixtures, not your media library. Installed playback and scrolling tests are optional and can be performed by the owner at their discretion.

Local metadata portability: right-click an individual movie or episode → **Local Metadata & Artwork**. Import same-basename NFO fields or local artwork with confirmation, or export a new NFO or cached poster beside the source video. Existing sidecar files are not overwritten. Series-level and automatic NFO ingestion are not included in this increment.

Local subtitles: automatic adjacent/ Subs / Subtitles folder discovery now exposes up to eight matching text tracks in Player Settings → Subtitles. Select a local track or find files again after adding one; remembered language and explicit CC-off are respected by automatic discovery. Online subtitle-provider downloads are not part of this increment.

DVR Centre → Connections adds persistent concurrent torrent/video limits, per-torrent connection limit, optional fixed listening port, DHT/local discovery switches and unauthenticated SOCKS5 configuration. Pause active torrents before changing settings. A source fingerprint prompts the local updater to rebuild an outdated helper if native dependencies are available; a custom setting is rejected by an older helper rather than silently ignored. Proxy is not an anonymity guarantee.
