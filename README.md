# DK Kinehall

**Every era. Every format. One player.**

**DK Kinehall** is a free, offline-first media player and personal cinema library from **DK Softworks**. Watch movies and TV episodes, enjoy music, manage your collection and use built-in media tools in one desktop application.

![DK Kinehall home library](assets/images/Screenshot%20From%202026-11-30%2002-36-45.png)

![DK Kinehall player interface](assets/images/Screenshot%20From%202026-11-30%2002-41-33.png)

## Features

- **Movies and TV:** Switch between cards and compact lists across Home, movies, TV, collections, Continue Watching and Up Next. Bright yellow corners toggle watched status without checkmarks. Open a title's details to play it or add it to your queue.
- **Local playback:** Play a wide range of modern and older video and audio formats with the available bundled codecs. Support depends on the file and installed runtime.
- **Player controls:** Chapters, embedded and nearby subtitles, audio tracks, playback speed, frame stepping, zoom, picture-in-picture, fullscreen, keyboard shortcuts, repeat and shuffle.
- **Picture and sound:** Picture adjustments and presets, audio enhancements, sound-device options, and volume up to 200% where supported.
- **Live TV:** Watch antenna, IPTV and online channels, schedule recordings from the programme guide, and create experimental clock-scheduled virtual TV channels from your local library.
- **DVR Centre:** One resizable, classic desktop-style manager with a Reset size control for Live TV recording jobs, yt-dlp video downloads and magnet/torrent transfers through the DK Media Plus P2P engine when installed. View and sort all jobs in one table, manage supported controls and inspect files, peers, trackers and scheduled recordings. The Linux updater registers Kinehall as the magnet-link handler. Download or record only media you have permission to save.
- **Network media:** Open supported network streams, save frequently used addresses, revisit recent sources, and import M3U/M3U8, PLS, XSPF, ASX or WPL stream playlists.
- **Media tools:** Convert, trim, join, inspect and record supported media using the integrated tools.
- **Discover:** Artwork-first suggestions with a matching collapse arrow. Click the card for a movable watch/search-options window; right-click to tune decades, genres and the movie/TV mix. External links are searches, not confirmed availability. Home keeps Continue Watching and Up Next without the extra movie shelf.
- **Optional home viewer:** Browse your library and use a read-only companion display for the currently playing title and progress. Jellyfin integration is also available.

Local playback does **not** require a subscription, an account or an internet connection. Online artwork, streaming and discovery features may use external services.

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

**Current development version: 1.31.0.** A production-ready release is not yet certified.

DK Kinehall is under active development. Some formats, devices, disc menus, network features and advanced tools are incomplete or depend on the installed codec and hardware support. **DK Studio** is evolving toward a fuller video editor; it is not yet a complete professional editing suite.

Detailed implementation notes and work in progress are kept in the project documentation, not in this README.

## Project information

- [Linux installation and updates](docs/PORTABLE_LINUX.md)
- [Roadmap and feature status](docs/ROADMAP.md)
- [Development history](docs/DEVELOPMENT_HISTORY.md)
- [Technical audit](docs/PROJECT_AUDIT_2026-11-30.md)
- [Universal format roadmap](docs/UNIVERSAL_FORMAT_ROADMAP.md)
- [Contact DK Softworks](CONTACT.md)
- [Third-party credits](THIRD_PARTY_NOTICES.md)

## License

Free for personal and business use. DK Softworks' original software may not be sold or repackaged for distribution without permission. See [LICENSE](LICENSE) for the full terms; third-party components retain their own licenses.
