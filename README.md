# DK Kinehall

**Every era. Every format. One player.**

DK Kinehall is a **free, offline-first media player and personal cinema** from **DK Softworks**. Play your own films, television episodes and music, manage a local library, and use integrated playback and media tools in one application.

![DK Kinehall home library](assets/images/Screenshot%20From%202026-11-30%2002-36-45.png)

![DK Kinehall interface](assets/images/Screenshot%20From%202026-11-30%2002-41-33.png)

## What you can do

- **Play your own media.** Open local video and audio in a growing range of modern, professional and legacy formats. Support depends on the installed decoding runtime; universal format compatibility is a goal, not a completed claim.
- **Browse a personal cinema.** Add Movies and TV Shows folders, view artwork and title details, organize collections, and resume from **Continue Watching** or **Up Next**. Choose **Play** or **Add to Queue** from a title's information card.
- **Control playback.** Use chapters, seeking, fullscreen, Picture in Picture, subtitles and caption timing, audio-track selection, playback speed, volume up to 200%, audio enhancements and picture adjustments.
- **Watch television.** Explore Free TV and World TV sources, import IPTV playlists, or scan and watch over-the-air channels with a supported Linux antenna tuner. Guide data, broadcast support and recording depend on available sources and hardware.
- **Work with media.** Use built-in conversion, audio extraction, trimming, snapshots and recording tools for supported formats. DK Studio includes early-stage tools; a full professional multitrack editor is planned.
- **Discover more to watch.** Find suggestions and links to information and external services. Search links are **not** confirmation that a specific title is available to stream.
- **Use a home media server.** Optional private Jellyfin integration is available for home-network use. Local playback does not require the server.

**No mandatory account, subscription or internet connection is required for local playback.** Online discovery, metadata, internet television and some server features are optional.

## Get DK Kinehall

### Standalone Linux

The standalone desktop edition is being developed and used on **Ubuntu Linux**. For installation details, requirements and troubleshooting, see the [Standalone Linux guide](docs/PORTABLE_LINUX.md).

**Update an existing installation** from the latest `main` source with the project's single-command updater:

```bash
python3 -c 'import urllib.request,subprocess; subprocess.run(["bash"],input=urllib.request.urlopen("https://raw.githubusercontent.com/dereksparks1982/dkkinehall/main/maintenance/update_existing_linux.sh",timeout=30).read(),check=True)'
```

The updater backs up and synchronizes the existing installation and manages the application's normal restart. This is an update to the existing desktop edition, not a separate development installation.

### Web player

[Open the DK Kinehall web app](https://dereksparks1982.github.io/dkkinehall/). Browser playback has fewer capabilities than the standalone edition.

## Development status

DK Kinehall is **under active development**. Work toward VLC feature parity, broader codec support, robust Live TV/DVR and a full DK Studio editor is ongoing. Features requiring particular media, codecs, devices or displays may not work in every configuration.

The latest source includes recovery handling for failed local Player launches and more readable playback notifications. **Installed playback verification is still pending**; source changes alone are not evidence of successful playback on every computer.

For detailed implementation records and unfinished work, see the documentation below rather than this README.

## Documentation

- [Standalone Linux setup and updater](docs/PORTABLE_LINUX.md)
- [Development roadmap and outstanding work](docs/ROADMAP.md)
- [Universal video format roadmap](docs/UNIVERSAL_FORMAT_ROADMAP.md)
- [Media converter roadmap](docs/UNIVERSAL_CONVERTER_ROADMAP.md)
- [Project audit](docs/PROJECT_AUDIT_2026-11-30.md)
- [Development history](docs/DEVELOPMENT_HISTORY.md)
- [Archived README development notes](docs/README_NOTES_ARCHIVE_2026-12-01.md)

## License and credits

DK Kinehall is free to use, including for business use. **DK Softworks' original code may not be sold or repackaged for distribution without permission.** Third-party components retain their own licenses.

Read the [license](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md), or [contact DK Softworks](CONTACT.md).
