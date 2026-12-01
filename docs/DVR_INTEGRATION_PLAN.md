# DK Kinehall DVR: future integration plan

**Status: PLANNED ONLY, NOT IMPLEMENTED.** Owner decision 2026-12-01. First finish the existing VLC parity/native capability work; this is the *next product workstream after that*. The sidebar button is now **DVR**, directly below Collections. The present route continues to open the working Live TV recording manager. Do not imply yt-dlp or the old P2P backend is installed in Kinehall.

## Product outcome

One coherent **DVR** workspace, not separate Download, Torrent, Capture and TV applications. It can:
- Record live TV through Kinehall's current guide, antenna/network tuner and scheduled DVR facilities.
- Download user-authorized media through an integrated **yt-dlp** engine, including supported YouTube URLs and other supported sites.
- Import torrents or magnet links for user-authorized peer-to-peer media through the **old DK Media Plus native P2P engine**, including selecting a specific media file and showing transfer/seed progress.
- Record the user's screen or selected window using the **existing Kinehall screen recorder**, including audio when supported, with proper stop/start and failure recovery.
- Keep completed outputs in one configurable local **Recordings** location and show a unified history of running, queued, failed, paused and completed jobs.
- Offer **Review / Play / Add to Library** for completed outputs. **Never automatically move or alter source media.** Probe resolution, codec, container, duration, decodability and audio using bundled FFprobe and actual playback where possible; display real quality attributes rather than promising that numeric bitrate proves visible quality. An acceptable output is ultimately a user choice. On Add to Library, select Movies or TV destination and use the *existing* library folder/indexer, classification, metadata and artwork workflows. Preserve files and viewing history. File moves/copies are opt-in and collision-safe.

No remote cloud accounts, ad/tracking SDKs, sharing of viewing/recording history, or compulsory sign-in. Network access for downloading/peer transfers is only on explicit use. Use the tools only for material users own or have permission to record/download. DRM circumvention is outside scope.

## Verified source reuse targets

Inspected **[DK Media Plus](https://github.com/dereksparks1982/dkmediaplus)** on `main` at commit `6b99ca5244cbbc5d24a104e033b9106e649782be`:

| File | What it already has | Porting note |
| --- | --- | --- |
| `src/p2p_engine.hpp`, `src/p2p_engine.cpp` | Native C++ torrent/magnet engine, progress, download/upload rates, pause/resume, file priority, tracker/peer information, resume and streaming-oriented piece priority | Backend uses **libtorrent-rasterbar**; `REDDMEDIA_P2P_STUB` compiles a no-transfer stub and **does not count as usable P2P** |
| `src/p2p_stream_server.hpp`, `src/p2p_stream_server.cpp` | HTTP byte-range access to the selected P2P file as a local stream | Adapt loopback port ownership and lifecycle to Kinehall, don't expose on LAN by accident |
| `src/ytdlp_stream_server.hpp`, `src/ytdlp_stream_server.cpp` | C++ yt-dlp/feeder-based streaming and local HTTP cache with start/stop/status | **This is primarily a playback feeder, NOT yet a finished saved-file downloader.** Reuse its process management/compatibility portions but build a proper persistent download job path |
| `src/youtube_compat.hpp`, `src/youtube_compat.cpp` | YouTube URL/format compatibility settings and JS-runtime selection | yt-dlp and YouTube behavior changes; use current supported yt-dlp release rather than hardcode obsolete extractor arguments |
| `modules-p2p-network.js` and old modules/main UI | Peer management/search front end for DK Media Plus | **Do not transplant the old UI wholesale.** Build on Kinehall's current sidebar, dialogs, job queue and theme |
| `CMakeLists.txt` | Links libtorrent-rasterbar when not in stub mode | Review actual runtime deps and source/third-party notices before packaging |

Current **Kinehall** already implements screen/window recording in `docs/player.js` and `desktop/library-host.cjs`, and scheduled TV recordings via `docs/live-tv.js` and its existing native bridge. Its `desktop/codec-host.cjs` and `desktop/library-indexer.cjs` are the playback/inspection/library integration points. Current Kinehall has **no wired yt-dlp or libtorrent backend** in those inspected files.

## Integration order after VLC parity

1. **Unify the DVR front end**: keep existing TV recording controls, add sections for Capture, Downloads, P2P and Finished; one job queue with status/error messages, no redundant menus. Maintain the single-window behavior and existing Player playback.
2. **yt-dlp jobs**: package or resolve the supported yt-dlp version and runtime, separate download job process from playback feeder, allow URL and output format/quality selection, job progress/cancel/retry, bounded logs, explicit destination, and safe final-file creation. Recheck sites and extractor support at implementation time.
3. **P2P**: port/compile the proven C++ engine as an isolated backend/helper with libtorrent-rasterbar; adapt its API to Kinehall via bounded native IPC or subprocess calls. Magnet/torrent entry, selective file download, progress/rates, pause/resume, local-only preview, seeding controls and clean shutdown. Avoid moving the working video decoder into the P2P backend.
4. **Capture and TV**: wire existing recorders to the unified DVR job list and output folder, fix audio/early-stop regressions as needed. Don't create another screen recording engine just because the older project has one.
5. **Review and optional import**: FFprobe validation and preview, no automatic acceptance, one-click choice of Movies/TV destinations with confirmation. Atomic completion, recovery after crash and no duplicate catalog entries.
6. **Installed acceptance**: test real YouTube URLs that are permitted to download, P2P using permitted test media, screen capture with/without audio, antenna/IPTV DVR, cancellation/restart, USB storage unplug/replug, queue reliability, and library import. Test supported resolution/frame-rate/audio metadata before claiming completion. Keep the README short and user-focused; technical detail belongs here.

## Explicitly deferred / not to copy

- Rebuilding the old DK Media Plus interface or entire Qt application; preserve Kinehall's current UI and playback engine.
- Any libtorrent **stub** masquerading as functional P2P.
- Automatic library imports, automatic network posting, cloud profiles, ad telemetry, and unrestricted access to private filesystem paths.
- A new download/capture implementation invented from scratch when the proven old engine or existing Kinehall media tools are sufficient.

## Release policy

Don't publicize a release as nearly complete until playback, conversion, subtitles, DVR, imports, missing optical/network/audio capabilities and Linux packaging meet a consolidated installed acceptance gate. Release to a wider audience only when the owner is satisfied with reliability; keep public support and feature requests manageable. No GitHub Actions, one `main` branch, no experimental/dev release, no gratuitous version increments. Document technical gaps in docs, not README.

**Next action today:** Continue closing VLC parity gaps. Do **not** migrate P2P/yt-dlp yet; the button label change is independent of backend integration.
