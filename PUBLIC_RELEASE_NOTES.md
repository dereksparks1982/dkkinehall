# DK Kinehall 1.5.0 development build

November 29, 2026. The version now reflects the accumulated development milestones. This is a source baseline correction, not a claim of full VLC parity or an accepted standalone release.

| Development milestone | Scope |
| --- | --- |
| 1.0.0 | Standalone player, native decoder integration and core playback |
| 1.1.0 | Cinema library, collections, artwork and viewing history |
| 1.2.0 | Live TV, IPTV, Jellyfin and home-network viewing |
| 1.3.0 | Advanced audio/video, recording, conversion and translation |
| 1.4.0 | Broadcasting, scripting, CLI and remote playback control |
| 1.5.0 | Lua runtime, extension installation, dialogs, networking and playback callbacks |

Recent additions include persistent Lua extension management, native Lua execution, basic dialog widgets, network streams and TCP APIs, playback event callbacks, and Continue Watching ordering and resume repairs. Complete extension compatibility, bundled Lua and other runtime acceptance remain in development.

See [development history](docs/DEVELOPMENT_HISTORY.md), [roadmap](docs/ROADMAP.md) and [Linux update instructions](docs/PORTABLE_LINUX.md).

---

# DK Media v0.1.11 Public Preservation Release

This repository is a runnable public packaging of the original DK Media v0.1.11 source recovered from the supplied historical archive.

Public-release changes are deliberately narrow: the embedded personal SubDL API credential was removed, machine-specific launcher paths were replaced with portable Linux launchers, and Ubuntu/Debian install and package-building support was added.

The original player behavior and UI were not redesigned. The supplied historical preservation bundle, kept separately from this lean GitHub tree, contains the original documentation, regression tests, and compiled ELF launcher.

The GitHub-upload connector has per-write text limits, so the three largest original Python modules are reconstructed at import time from ordered source fragments. The resulting layout was validated with `python3 -m dkmedia --help`, direct module imports, and Python `compileall` before publication.
