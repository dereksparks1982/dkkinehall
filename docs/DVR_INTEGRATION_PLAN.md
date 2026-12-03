# DK Kinehall 1.100.0 µTorrent Classic transfer control and reliability

Correct the Linux magnet handler Icon entry to reference the installed approved artwork. Add an optional paused start for permanent torrents, pin the destination for new permanent torrent jobs, refuse unavailable pinned paths, resume restored handles explicitly and report native checking state, ETA estimate, all-time transfer totals, known peers/seeds, tracker count, incoming connection state and helper errors. Native file priorities 0–7 are returned to the Files tab; old helpers show Unknown instead of guessing. Seed-rule controls show acknowledged values and automatic seed pauses release the active slot. Status polls are serialized. Existing resume data can still determine the saved path; mount identity protection and corrupted resume recovery remain incomplete. No preflight file-selection dialog, per-job destination chooser, file moving, new engine dependency or full parity claim. Source JavaScript syntax parsed; native compilation, actual transfers, Linux icon display and installation unverified. Owner-directed rotation adjustment: µTorrent moves ahead of VLC for this build; VLC remains next (1.101.0). No local update.

# DK Kinehall 1.92.0 DVR scheduled downloads and playlist refresh

Permanent URL, magnet and local torrent jobs support persistent one-time local start times, rescheduling, pause and start-now. Due jobs enter the existing concurrency-limited queue while Kinehall is running; overdue jobs start on next launch. Temporary streams cannot be scheduled. YouTube playlist refresh reuses the same job, original folder and yt-dlp archive, and optionally converts a watch URL with a playlist ID into an explicit playlist request. Files inspector displays completed file names (latest 300) and current entry progress, not a full pre-enumerated playlist. yt-dlp retries fragments/downloads and the coordinator retries recognizable transient network failures up to twice with 30/60-second delays. No external scheduler, new dependency, or installed runtime verification. Owner-authorized; no local update.

# DK Kinehall 1.91.0 DVR connection settings

Add a global Connections inspector tab with persistent concurrent job counts, native libtorrent connection limits, listening port allocation, DHT/local discovery toggles and optional unauthenticated SOCKS5 host/port. Custom native settings must be acknowledged before starting or restoring the torrent; old helper rejection is visible. Disable DHT/LSD and port mapping when proxy configured; proxy is not an anonymity guarantee. Changes require paused torrents. Fingerprint native helper sources during the local updater to rebuild changed helpers when compiler and libtorrent dependencies exist; retain the previous binary on compilation failure. No new dependencies or installed runtime/compilation verification performed. Owner-authorized; no local update.

## 1.35.0 µTorrent parity slice: RSS subscriptions + weekly bandwidth schedule (2026-12-01)

**DVR Centre now has an RSS Feeds inspector tab, not a separate manager.** Subscription inputs: a public HTTP(S) RSS/Atom URL, an optional case-insensitive title substring filter, and explicit opt-in to auto-add *new* magnet entries. First successful refresh is baseline only, never an automatic backfill of older entries. Each subscription is persistent with a bounded seen-identity ring; feeds refresh about every 30 minutes while the application is running or on demand. Manual `+ Queue magnet` remains possible. Duplicate subscriptions are rejected; up to 20 feeds are supported; auto-add is limited to three new valid magnets per feed refresh. Removing a feed never deletes previously queued transfers.

**Trust/packaging boundary:** New `desktop/dvr-rss.cjs` reads up to 1 MiB of RSS/Atom XML, rejects DTD/external entities, accepts only standard-port public hostnames, pins a public IPv4 DNS resolution per request, caps redirects and times out network requests. The existing DVR coordinator calls its parser; it never accepts local file URLs, private-host fetches, or arbitrary executables. UI uses textContent for feed data. `maintenance/library_bundle.py` and `sync_original_runtime.py` explicitly include the new module in the Electron archive and verify its bytes, which is necessary to avoid breaking the installed standalone runtime.

**Limitations:** Automatic downloads support valid `magnet:` links only. Feed HTTP(S) .torrent enclosures aren't imported as remote torrent metadata yet; an XML document is not a verified torrent source. RSS is opt-in, does not run with Kinehall closed, and no RSS runtime/network acceptance has been claimed. The existing native torrent engine and Player remain untouched.

**Weekly schedule extension (1.35.0 build):** Select any subset of Monday–Sunday inside the existing P2P bandwidth section. A time range crossing midnight continues into the following day based on the selected start day. A matching start/end means all day on the chosen days. Outside selected days/hours Kinehall restores the torrent's saved manual speed caps. No additional schedule window or new torrent engine.

---

# DK Kinehall DVR Centre implementation

## Unified Classic DVR Center contract, December 1 2026

**Owner instruction:** One single desktop-style interface inspired by the older µTorrent Classic, combining **P2P magnets/torrents, yt-dlp videos, live antenna/IPTV/virtual-TV recordings, scheduled TV programmes and completed recordings**. Do not make separate download managers or duplicate recording queues. Retain the existing Kinehall colors, original Player, and native backend engines. One navigation entry named **DVR Center** on a single line; every sidebar navigation button has identical dimensions.

**UI architecture:** compact input/actions toolbar; left category tree (All, Active, Scheduled, Completed, Paused/Errors, optionally source groups); central sortable job table (Name, Type, Progress, Status, Size, Down, Up, ETA, Seeds/Peers, Time); draggable splitter; lower details pane with General, Files, Peers, Trackers, Recording, Activity; footer totals and connected-engine indicators. Keyboard accessible, no card-wall, no gratuitous popups. Sort and selection are presentation state, not changes to queue order. Preserve per-job P2P file priorities, seeding controls, trackers, live recordings and series rules in relevant detail tabs.

**Data contract:** merge existing `DKLibraryBridge.dvrCenter("status")` and `liveTvDVR("status")` into one renderer table. Each item has a stable `kind`, `id`, `state`, `name`, `bytes`, `progress` and destination. Engine-specific actions route through their original native IPC; do not reinterpret TV recording as pause/resume or pretend yt-dlp has peer metadata. A shared selected recording folder already exists. Include TV series rules in the inspector rather than a competing workspace. User-owned output files must not be deleted by removing jobs. Original queue processes stay native.

**Acceptance requirements:** existing magnets/yt-dlp launch and resume; metadata/waiting states; P2P peers/tracker info and file-priority controls; scheduled, active, cancelled and completed TV recording rows; table sort, row selection, splitter resizing, toolbar state and keyboard navigation; no HTML injection from file names; engine errors remain visible. Show unknown speeds/size/ETA as dashes, not fake zeros. During ongoing refresh, preserve selected job and active text inputs. Avoid resetting the bottom pane on each 3-second poll. No new separate binary, branch, cloud account, paid subscription or GitHub Actions.

**Build checkpoint:** The unified three-engine table, category sidebar, sortable headers, shared Start/Pause/Stop/Remove/priority controls, keyboard selection, draggable inspector, P2P Files/Peers/Trackers/seed and speed options, local preview URL, TV recording details/series rules, and combined status bar have been committed on `main`. The original IPTV TV DVR status and downloading/p2p status remain separate native backends underneath one UI. A new guarded TV action removes completed history entries without touching the recording files. The old tall DVR cards are gone. One-line/equal-height navigation is in `docs/library-home.css`. The public README, handoff and regression tests are updated. This is source implementation, **not** confirmation of working jobs on the installed Ubuntu machine.

**Boundaries for this build:** a unified *interface* and task model do not magically provide unimplemented recorder features. The current legacy TV scheduler only schedules supported IPTV URL programmes, while antenna recording and virtual-channel programme DVR need additional native integrations. Existing Player screen recording is not yet a schedulable DVR job. Do not label them completed until connected to this job list with real status and callbacks. Full on-device download/recording acceptance remains to be done.

---

**Owner priority changed 2026-12-01: DVR work now takes precedence. VLC parity remains shelved.** Live TV and DVR are different destinations, each with its own screen. This supersedes the older sequencing below.

## Built in source

- Separate `docs/dvr-center.js` and CSS surface, launched by the DVR sidebar button. Live TV guide and channel tiles remain in their own page.
- Original TV scheduler and series rules are reused through `liveTvDVR`; new downloads are persisted independently by `desktop/dvr-center.cjs`.
- yt-dlp uses direct spawned processes, bounded progress capture, restartable `.part` downloads, configurable folder and quality options. The Linux updater installs the official checksum-verified standalone yt-dlp binary if network allows.
- Linux magnet protocol .desktop registration forwards external URIs to the original Kinehall process, which queues transfers and navigates to DVR, not qBittorrent.
- The four original DK Media Plus libtorrent engine and loopback preview source files are now imported in `desktop/dvr/` with a bounded Kinehall native IPC helper. The updater compiles it only with real libtorrent headers and libraries. If absent, DVR correctly reports P2P unavailable; no stub pretends to transfer.
- Removing a download job never deletes the user's media. DVR uses the same selected recording folder as the existing TV scheduler; app/player decoding is unchanged.

## Remaining work and acceptance

- Verify real P2P engine compilation and physical transfer with permitted test magnet, resume, seeding, file priority, and preview. Native P2P needs the actual libtorrent-rasterbar development/runtime dependency, not a stub.
- Review/probe completed outputs, opt-in library import, metadata quality reporting, recording conflicts, season-pass scheduling, and full multi-device TiVo-style management.
- Verify Firefox magnet handler preference, live TV guide recording and yt-dlp with appropriate permitted sources on the installed Linux machine. The source was committed without execution acceptance.

## Original design/source inventory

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

**Current next action:** Complete the one-window DVR table and recording integrations, verify the physical Ubuntu build, then address the outstanding antenna, virtual-channel and screen-capture job adapters. VLC parity remains shelved.
