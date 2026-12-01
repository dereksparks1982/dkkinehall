### 2026-12-01: 1.35.0 RSS subscriptions, magnet automation and weekday bandwidth scheduling

Opt-in RSS/Atom feed subscriptions, safe bounded public-HTTP(S) reader, optional future-only magnet auto-add with title filters, manual magnet queue buttons, 30-minute in-app polling and 20-feed limit. Fixed Electron runtime archive source allowlist and post-build verification to include new `desktop/dvr-rss.cjs`. Weekday-selectable bandwidth caps with overnight handling are included in the same development version. Integration is source-only pending Ubuntu installation, and remote .torrent enclosures remain unsupported.

### 2026-12-01: 1.34.0 temporary torrent stream cache, bandwidth scheduler/graphs, VLC sleep timer and Studio cuts

Opt-in temporary magnet/.torrent sessions use isolated app-owned disk cache and auto-open Player after finding video metadata; the cache is cleaned after playback/page navigation and on next launch after crashes. Ordinary downloads are preserved. Existing native P2P speed caps now support one daily schedule with normal-limit restoration; real in-session speed samples charted in DVR Activity. Player Settings gains a sleep timer that calls original Stop, and Studio gains project In/Out metadata, source relinking and preview-range playback. Multi-track export, full µTorrent/VLC parity and installed verification remain open. Development version 1.34.0, release_ready=false.

### 2026-12-01: 1.33.0 Home repair, P2P watched streaming/labels, VLC EQ presets and new Studio workspace

Restored Movies and TV shelves below Up Next on Home after the 1.32.0 visibility/render regression. Added true collapse buttons for Continue Watching and Up Next, restyled Discover as a larger borderless art panel with plain matching heading, and made list rows and fonts larger. DVR Centre gains Watch in Player for a running torrent via Kinehall's own loopback byte-range streaming bridge plus persistent torrent labels/filter/sort. The original libtorrent helper and Player are retained; stream-only cache deletion and full µTorrent parity remain outstanding. VLC audio enhancements gain named, locally saved ten-band EQ presets. Studio gains a responsive source viewer/sequence-lane/Inspector layout with existing native media-tool launchers and temporary local-file preview; it is not yet a full multitrack editor. Source checks were run; real installed hardware and UI acceptance remain pending, and `release_ready=false`. Version advanced from 1.32.0 to 1.33.0 as a multi-feature build.


### 2026-12-01: VLC parity resumed, HDMI receiver validation (development 1.31.0)

Owner resumed VLC work and directed the next active parity build. Added source-preserving Linux ELD HDMI format compatibility and digital-audio receiver disconnect recovery to the existing native mpv IEC61937 pipeline. Selected device capability appears in the Player Audio settings and known incompatibilities return to the original decoded PCM output. Source: `desktop/digital-audio-route.cjs`, `desktop/codec-host.cjs`, `desktop/codec-preload.cjs`, `docs/player.js`; original Linux packaging: `maintenance/codec_bundle.py`, `maintenance/sync_original_runtime.py`. Regression fixtures: `desktop/tests/vlc-digital-receiver.cjs`. Previous multi-feature DVR/Live TV/Discover/Library/companion commits are included in the corrected **1.31.0 development version**. No physical receiver or bundle-license acceptance yet, `release_ready=false`; tag publication deferred to authorized updater/release tagging.

### DVR transfer queue reliability

Pausing an active torrent now saves fast-resume state and releases its worker slot, then resumes through DK Media Plus's real restore API. DVR up/down moves the persistent job order, avoiding a no-op libtorrent command in each independent per-job process. Live and DVR remain separate screens.

### 2026-12-01: DVR native P2P engine import and routing hardening

Committed the real original DK Media Plus P2P engine and loopback preview source (commit `6b99ca5244cbbc5d24a104e033b9106e649782be`). Added Kinehall IPC helper, corrected the original runtime synchronizer to replace the DVR host on every local update, fixed P2P resume/paused polling, improved sidebar navigation history, and exposed file priorities, trackers, seeding and rate limits in the dedicated DVR page. Physical native compilation, yt-dlp and magnet association remain pending installed acceptance. VLC parity is shelved by owner request.

## 2026-12-01: Dedicated DVR Center workstream

Owner changed priority to a proper TiVo-style DVR, separate from Live TV. Implemented dedicated DVR page, persistent downloads coordination, yt-dlp job launch, saved magnet/torrent ingress, optional helper provisioning, original TV schedule presentation, and Linux magnet-handler registration. Preserved existing decoder, channel guide and tuner/scheduler. Native libtorrent helper is a real dependency; must not claim tested until installed. Details: `docs/DVR_INTEGRATION_PLAN.md`.

2026-12-01 (VLC sidecar fallback, source): Retained the original subtitle loader and added one-level `Subs` / `Subtitles` lookup after adjacent exact-match candidates, skipping symlink directories. Expanded native reader fixtures; player decoder, CC preferences and media sources unchanged. Installed acceptance pending.

2026-12-01 | Native-first VLC parity acceleration approved: grouped future builds and targeted replacement where necessary; do not comment out working code prematurely. Network Media bundle source added: saved and recent streams, M3U/M3U8/PLS/XSPF/ASX/WPL network playlist importer using original native protocol grants and Up Next queue. Staged helper resources in installed runtime and updater. Local receiver/protocol testing pending.\n
2026-12-01 | VLC parity: Added opt-in wave/water distortion (0–100%) inside existing Picture Enhancements. The optional 0–18px video-only SVG displacement leaves the original decoder, audio, subtitles, queue and source files untouched; neutral values bypass. Helper: docs/video-wave-distortion.js; source test: desktop/tests/vlc-video-wave-effect.cjs. Physical GPU acceptance pending.

2026-12-01 | Playback repair: explicit Library Play now starts the selected item immediately instead of silently adding it to Up Next during active playback; queue-only mode stays noninterrupting. Prevented the queue success toast from masking errors, added readable diagnostic notices and regression coverage (`desktop/tests/library-play-now.cjs`). Source-only; installed episode acceptance pending.

## 2026-12-01 — Prevent overlapping local episode launches

Corrected the existing Library → Player startup path without replacing the player or codec engine. Opening Continue Watching, Up Next or the Player button while another launch is loading now serializes the entire `openPlayer` sequence, including file load, renderer initialization, page visibility and selection delivery. A failed request releases the gate so the next episode can create a fresh view. Extended `desktop/tests/library-local-player-recovery.cjs` with overlapping requests and recovery from an initial failed load. Simulated rapid South Park S06E06/S06E07 requests delivered the second selection to the same ready view. Physical Ubuntu playback of the owner's files still requires confirmation.

The public README remains a product overview; the change record is retained here and in `docs/ROADMAP.md`.

## 2026-11-30 — additive VLC-style Gradient and Edge video effects

After checking the existing Picture Enhancements and the VLC Colors panel, added `docs/video-gradient-edges.js`, a self-contained SVG edge/gradient control helper. Extended only the existing Picture spec array, filter definitions and filter chain, adding a mode selector and intensity slider under the same Picture Enhancements UI alongside Posterize. The options are Off, colored edge contours, black-on-white gradient contours, and cartoon ink. Original Reset Picture, named presets and per-video/series preferences remain in charge. Loaded the helper before the existing player and required it in the existing Linux runtime packager. Added deterministic `desktop/tests/vlc-picture-gradient.cjs` checking mode normalization, off bypass, effect node configuration, UI grouping and packaging. This is not the native VLC Hough filter and does not alter decoders, media files or output recording. Installed Ubuntu visual and hardware acceptance remains pending.

## 2026-11-30 — VLC Posterize added inside original Picture Enhancements

Filled the missing VLC video Color → Posterize gap as an additive display-only SVG component-transfer filter. The new `docs/video-posterize.js` helper creates discrete, monotonically increasing RGB transfer tables for 2–256 levels; 0 is Off. `docs/player.js` extends the existing Picture Enhancements specification array, existing video filter string and existing per-video/default/preset/reset behavior. `docs/index.html` loads the helper before the original player, and `maintenance/sync_original_runtime.py` includes the file. Regression `desktop/tests/vlc-picture-posterize.cjs` checks quantization, off bypass, the original picture reset, one grouped control, and no audio/decoder alteration. No separate menu, no codec replacement, no version increment or native Ubuntu acceptance claimed.

# Development history

## 2026-11-30 — optional room spatializer added alongside existing Audio Enhancements

After inspecting VLC spatializer's room size, width, wet, dry and damping controls, introduced a separate optional `docs/room-spatializer.js` effect for Kinehall's supported decoded stereo PCM route. The module uses two bounded short delays with lowpass-damped feedback and adjustable crossfeed and wet/dry levels. It is not a direct VLC Freeverb port. The default Off state creates no effect graph, and switching back Off disconnects the temporary feedback loops. Extended `docs/player.js` only with a guarded effect stage and five inline sliders plus checkbox in the original Audio Enhancements section. Existing stereo width, Bass, Treble, Balance, equalizer, hardware output and player stay in place, and Reset Audio Enhancements clears the new setting. Added packaged resources and `desktop/tests/vlc-room-spatializer.cjs` regression for coefficient bounds, feedback cleanup, source gating, original route and no duplicate menus. No version increment, published tag, local install or real hardware acceptance claimed.

## 2026-11-30 — additive VLC stereo widening inside existing Audio controls

Implemented a bounded optional 12-ms anti-phase crossfeed stereo widener for supported decoded PCM. `docs/stereo-widener.js` creates no nodes for a zero-strength input and disconnects temporary nodes on bypass/route changes. `docs/player.js` adds an optional stage to the existing audio effects graph and a single Stereo width slider alongside Bass, Treble and Stereo Balance. Reset Audio enhancements also resets width. `docs/index.html` and `maintenance/sync_original_runtime.py` load and include the new helper; `desktop/tests/vlc-stereo-widener.cjs` checks coefficients, routing, neutral bypass, controls, and packaging. Unlike VLC's own filter, this is a conservative Web Audio implementation and currently cannot promise parity for compressed passthrough or separate native/MKV audio decoders. Original playback/codec pipeline untouched. Hardware listening, installed acceptance and release tagging pending.

## 2026-11-30 — related controls together: Audio selector consolidation and global UI rule

Owner instructed that newly added features must be placed with related options throughout Kinehall rather than split into additional menus. Removed the newly added separate Stereo channel dropdown and merged Mono, Left, Right, and Reverse Stereo choices into the pre-existing Audio output selector alongside Automatic, Headphones, Stereo speakers and Surround. A pure `DKAudioChannelMode.outputSelection/selectedOutput` adapter maps each displayed choice back to the same existing output layout and optional PCM matrix, retaining the original audio graph, saved preferences and remembered volume safeguards. Updated the same `desktop/tests/vlc-stereo-mode.cjs` to assert a single selector and all eight choices. Added UI grouping principle to the master roadmap; no release tag, installed audio tests or broad whole-app audit implied.

## 2026-11-30 — VLC stereo channel modes, additive source-only build

Added an opt-in five-mode decoded-PCM channel matrix (plus unchanged Original) under the existing Audio settings. New `docs/audio-channel-mode.js` implements Stereo, Mono, Left, Right, and Reverse Stereo matrices with native Web Audio nodes, no dependency or new media source. `docs/player.js` adds only a gated stage to the existing effect route when selected; the default graph and original audio output module are retained. `docs/index.html` loads the helper and the runtime package requires it. Added `desktop/tests/vlc-stereo-mode.cjs` source/invariant regression. No codec or app version change, local updater, tagged release, or hardware acceptance claimed. Decoder-specific bypass paths remain open.


## 2026-11-30 — unauthorized VideoLAN replacement reverted; new SCTE-35 feature added separately

Owner rejected all replacement of the existing Kinehall ATSC PAT/PMT parser and permitted only **additions of missing components**. Commit `04f1f8faea7ddbd36ac321fa7a27a9b01081e31c` restores the exact previously working ATSC source, tests, packaging scripts and documentation, deleting all unauthorized replacement files. No force-reset of the branch history.

The separate new functionality is **SCTE-35 cue inspection** of user-selected 188-byte MPEG-TS recordings in the existing Broadcast Diagnostics panel. VideoLAN biTStream `scte/35.h` and required upstream dependencies are vendored without modification in `desktop/broadcast/vendor/bitstream`, separate from `desktop/dvb`. New source files `desktop/broadcast/scte35-scan.hpp` and `scte35-scan.cpp` read recordings without modifying playback, detect CRC-valid splice cue sections and extract supported event/timing fields. The existing build optionally adds an extra `dk-scte35` binary plus the unchanged VideoLAN MIT notice. The host adds only a supplementary cue scan when a chosen recording is MPEG-TS, and the existing diagnostics UI shows results and preserves them in its JSON report. No VLC window, duplicate player or replaced decoder/tuner.

Regression source and native C++ fixtures were added, but the compiled helper, real MPEG-TS recordings and installed Ubuntu UI require execution before declaring runtime acceptance. The existing unchanged player remains usable if the new scanner is unavailable.

## 2026-11-30 — VLC playback-speed voice pitch preference

Extended the existing Player → Settings → Playback speed control with a **Preserve voice pitch** toggle. Added a small `docs/playback-pitch.js` adapter for the HTMLMediaElement standard and vendor-prefixed pitch-preservation properties; persists the setting locally, reapplies on speed/metadata events and reports unsupported engines rather than claiming DSP capability. `docs/index.html`, `docs/player.js` and `docs/player.css` retain the original single Player and muted UI. Added `desktop/tests/playback-pitch.cjs` and the existing installer validates the new helper. Documented in README and roadmap. Changes go directly to GitHub `main`; no local installation update was requested or performed. Browser/native audio integration and real media acceptance remain to be checked.

## 2026-11-30 — VLC picture rotation and flipping

Extended the existing Player Picture Settings with 90°/180°/270° clockwise rotation, horizontal/vertical mirroring and an orientation-specific reset. Added `docs/picture-orientation.js`, which computes transformed portrait/landscape dimensions, pan/zoom and clipping without altering the transport or media file. The existing PGS/DVD bitmap overlay canvas receives the same transform. Persistent local defaults remain unrotated/unflipped. Added `desktop/tests/picture-orientation.cjs` and refreshed Player scripts/styles on `main`; README and roadmap updated. Source and pure geometry checks completed, actual Linux media visual tests pending. User explicitly requested GitHub build only, not local update.

## 2026-11-30 — VLC playback statistics in existing Player

Implemented live playback statistics inside the existing Media Information dialog, rather than adding another window or playback engine. Player exposes measured position, duration, speed, buffer, decoder readiness, frames and drops when reported, observed FPS, wait/stall counts and optional existing stream bridge rates. Unsupported counters remain visibly unreported. Timer is active only while the dialog is open, with per-media reset and isolated non-blocking stream stats lookup. Added `docs/playback-statistics.js`, updated Player HTML/CSS/script references, required runtime resource check in the existing Linux updater, and `desktop/tests/playback-statistics.cjs`. Committed directly to main. Source and deterministic helper checks pass; installed decoder/UI acceptance has not been performed.

## 2026-11-30 — 1.30.0

Added Linux DVB transport streaming from an already scanned ATSC 1.0 station, using the original tuner backend and player instead of launching an alternate player. Helper validates saved channels, reads PAT/PMT, attaches selected-program DVB PID filters, and delivers MPEG-TS via stdout. Native host bridges that output to its existing session-scoped loopback proxy, handles tuner release, channel changes and scanner conflicts, and enables Watch Live on Antenna TV cards. Old helpers are detected by a capability check. Added a C++ synthetic PAT/PMT unit-test fixture and Node source regression assertions. Installed Hauppauge HVR-955Q reception and audio verification remain outstanding. No direct local DVB recording yet.

## 2026-11-30 — 1.29.0

Built-in U.S. and Free-TV directories, 50 states plus territories/DC selection, six Live TV start choices and bounded cache/refresh wired into original Live TV rather than a new subsystem. Existing Player, EPG, saved channels, DVR, World TV, tuner discovery and My Channels remain. Added docs/live-tv-sources.js, source contract tests and LIVE_TV_BUILTIN_US_ROADMAP.md. Source syntax and selected adapter checks pass; installed channel reception and local antenna live playback not verified.

## 2026-11-30 — 1.28.0

Added DVD IFO menu-program navigation inside the existing Player disc dialog. Up/Down switches parsed authored menus, Left/Right changes their program, Enter previews using the original DVD decoder and return-to-title route; pointer controls and English/Russian text included. Menu preview coordinate retention, bounded helper, simulated regressions and responsive styling added. Original DVD hotspot/VM activation and Blu-ray HDMV/BD-J menus are still missing. Source only, not installed hardware acceptance.

## 2026-11-30 — 1.27.0

Extended existing libbluray/FFmpeg disc input with selectable playlist, opening chapter and camera angle. Added bounded backend validation, renderer settings and authorized IPC, original player chapter metadata handoff, and native codec bundling/runtime staging for the new helper. English/Russian disc labels included. Source checks and packaged-resource assertions only; installed media acceptance and authored interactive DVD/Blu-ray menus remain unfinished.

## 2026-11-30 — 1.26.0

Consolidated modal Close/X behavior into the existing shared dialog controller, made Studio dialogs use one X, and identified special DVD/recording/time-jump dismiss controls. Refactored the Player Studio menu to route into Library's five native Studio workspaces; moved unrelated commands to Media, Playback or Settings without deleting functionality. Expanded workspace-appropriate existing tools, added source menu regression assertions, documented the planned Unity-style dockable professional video editor after VLC parity. Source work only; full installed GUI interaction acceptance remains pending. No new editing engine or third-party runtime.

## 2026-11-30 — 1.25.1

Renamed the Player top-bar Tools dropdown to Studio, including its style selector and retained localization. Existing commands, menu behavior and settings hierarchy unchanged. Source correction; visual acceptance pending.

## 2026-11-30 — 1.25.0

Existing continuous music playback now optionally preloads a compatible next direct-play audio track and bridges the audio while the original Kinehall media element opens and synchronizes that track. Incompatible formats or audio output settings safely retain the no-countdown transition. Preserves the original player; source and syntax verification only. Hardware timing and sample-accurate gapless parity remain open.

## 2026-11-30 — 1.24.0

Added optional OS-wide media keys under Player Hotkeys: Play/Pause, Stop, Previous and Next. The native host registers only those media accelerators, routes them through the existing playback command bridge, unregisters only Kinehall-owned keys, and exposes partial registration status to the UI. Disabled by default to avoid taking over another media application's controls. Source build; installed X11/Wayland acceptance outstanding.

## 2026-11-30 — 1.16.0

Owner-approved muted Imperial Cinema UI, detail-first movie and TV episode cards, native queue-only handoff, shared dialog close behavior, Settings Back to Top, and 50/250/1000 ms subtitle synchronization increments. Source build; installed acceptance outstanding.

Archived README as of November 26, 2026. This preserves the technical notes and previous decisions, including superseded statements. Consult [ROADMAP.md](ROADMAP.md) for current development status.

# DK Kinehall

![DK Kinehall standalone media player screenshot](../assets/images/Screenshot%20From%202026-11-26%2005-06-07.png)

**Standalone development version: v0.9.3 (2026-11-26).** The codec policy now permits compatible 8-bit 4:2:0 H.264 stream-copy with AAC audio even when the optional H.264 encoder is absent. Codec staging requires AAC encoding and AC-3, E-AC-3, DTS, TrueHD and MLP decoding. Seeking and other video formats can still need full transcoding. No codec release asset or installed playback has been verified. Multiple local video paths can now reach the existing player without reloading it; idle playback starts the first file and subsequent files join Up Next. The existing approved desktop launcher already accepts `%F`; its registration source now advertises supported video MIME types, without modifying icon artwork or dock identity. Actual installed launcher argument forwarding and Ubuntu dock drop delivery remain unverified. Not an accepted release. Linux file-manager launch handling now routes validated video command-line arguments to the original Player, including file URLs and paths containing spaces, with second-instance forwarding. Requires the installed launcher and file association to forward arguments to Electron; this has not been verified. Supported external paths currently use the native library roots. The standalone player window title displays the version. Codec packaging now includes the required source validator and refreshes previously embedded codec preloads.

**DK Kinehall (ДК Кинехолл)** is a free media player from **DK Softworks** for watching movies, television episodes, and listening to music from your own device.

**Approved button design:** All standalone command buttons, playback controls, queue actions, tabs and selectors use the same rounded solid button family. Primary actions remain red, Scan Library white, and secondary actions dark burgundy with gold accents. Icon artwork and media-card layout remain unchanged.

## v0.9.3 installed update

**Approved chapter markers:** The standalone player removes the separate Chapters button and picker. Actual embedded chapter starts appear as thin white 1.5 × 5 px ticks inside the existing gold seek bar, with chapter name/time on hover and click-to-seek. MKV parsing and native FFprobe chapter data are merged without duplicates, including Original playback mode. Videos without usable embedded chapter boundaries show nine equally spaced white ticks dividing the duration into ten virtual chapters. Virtual ticks have distinct hover labels, use click-to-seek, and are replaced automatically by real chapter boundaries when discovered. The hosted Web App retains its existing chapter controls.

**Approved folder controls:** The Player sidebar uses a two-by-two grid of equal-sized buttons: Choose folder and Reopen folder on the first row, Forget folder and white Scan Library on the second. The three folder controls have brown backgrounds, gold borders and gold lettering. Reopen and Forget remain visible but disabled without a saved folder. Scan Library is removed from the Player header; the Library Home header remains unchanged.

**Continue Watching:** Standalone library selections reuse the existing queue entry by library ID or native file identity, with an unambiguous file fingerprint fallback for manually opened files. Repeated selections are serialized, do not append duplicate entries, and resume the selected movie without rearranging the existing queue. Stop preserves the unfinished source position for Continue Watching; pressing Play directly after Stop still restarts the movie. Existing duplicate entries are not automatically deleted.

**Volume requirement:** The standalone volume slider and thumb are red. Standalone volume is 0–200%, including slider, scroll wheel, keyboard and remembered settings. Values above 100% use actual audio gain. Do not reduce the standalone maximum without explicit user approval. Hosted Web App volume stays at 0–100%.

**Native codec improvements:** Audio-only sources no longer treat embedded cover images as video. The native decoder supports audio-only AAC/Opus streams, selects the actual video stream, and retries the other supported output format once in Automatic mode. Explicit format choices are honored. The self-contained release codec asset remains pending.

**Resize handle:** In the standalone docked player, the original grip is positioned at the bottom-right edge of the entire player panel, beneath the video, playback controls and media information. Dragging resizes the panel width while retaining the video aspect ratio. Floating-player resizing and fullscreen behavior remain unchanged.

**Playback settings:** The standalone settings panel has a red × in its upper-right corner to close the panel and return focus to the existing gear. No playback icon artwork or application branding changes.

For updates to an existing installation, `maintenance/update_development_linux.sh` backs up and refreshes the original executable and runtime in place, preserving approved icons and the existing launcher path. It reuses locally installed FFmpeg/FFprobe; without them it refreshes the UI and library without adding native codecs. It does not open the release gate. Close the existing application before updating and reopen through its normal dock icon afterward. Real installed playback and dock launch still need verification. Library Home retains its white Scan Library header button. The Player places Scan Library in the sidebar folder controls.

## v0.9.3 development preview (not a release)

For local testing only, `maintenance/preview_existing_linux.sh` creates a temporary copy of the installed original Chromium runtime and stages the current source. It requires existing local FFmpeg and FFprobe, uses an isolated Electron profile, disables native library deletion, preserves the installed icons and does not update the existing installation. It launches Electron directly, so the original executable/file association and dock drop are not validated by this preview. Close the application window to remove its temporary files. Local system codecs are a test convenience only, not the bundled codec release. No release gate is opened. Preview launch and playback must still be tested on the target Linux machine.

**Subtitle translation roadmap:** [Offline English/Russian subtitle translation](SUBTITLE_TRANSLATION_ROADMAP.md), including text tracks, external subtitles, bilingual display, cached translations and export. Engine/model integration is pending; no translation feature is yet shipped.

## Choose your edition

### Web App

**[Open DK Kinehall Web App](https://dereksparks1982.github.io/dkkinehall/)**

Open the **Movies/TV Library Home** first, then launch media in the separate original player window. Both share the same background, icons, artwork and playback controls. All library files remain on your device. Browser security and codec restrictions can limit file access, MKV playback, embedded subtitles, and other advanced features.

### Standalone Linux

DK Kinehall also has a standalone Linux edition that uses the **same web player interface** in its own bundled Chromium window. It does not require you to install a separate browser. Keep the included `_internal` runtime alongside the **DK Kinehall** executable. Media and subtitle support still depends on the codecs available to that bundled player.

The updater preserves the existing **approved DK cinema emblem, launcher and dock icon** without changing or re-registering them. After a successful update, it opens the **installed standalone Chromium player**, not the hosted Web App. The original Chromium player is preserved.

The two editions are separate. The Web App remains available regardless of changes to the standalone version.

## Local Library Home (new source; release not verified)

**Catalog corrections:** Native rescans reclassify unchanged files when their classification differs, skip sample clips, and group TV series by normalized name across seasons. In the Grey is treated as a movie. Keyless movie search and poster retrieval use restricted native HTTPS requests rather than renderer CORS or remote JSONP scripts; successful movie title/year updates are stored separately from playback history. Movie lookup removes the 007 James Bond collection prefix before matching titles and release years. The standalone library retrieves movie descriptions, genre, runtime, cast and directors when supplied by Cinemeta or Apple; it saves metadata independently of local artwork. Right-click a movie for Movie Details or Refresh Metadata. Unknown or unavailable provider fields remain blank; existing playback history is retained. Provider availability and the installed UI have not been verified.

**v0.9.3 standalone navigation:** A single native window opens on Library and switches to the persistent embedded Player view. Red navigation buttons keep the approved design. Scan Library buttons on both pages must remain white with dark text, including during scanning and hover. They share the same scan and show its active state; gold trim applies only to standalone pages. Switching pages does not reload the player. Installed behavior is not yet verified.

**Standalone automatic discovery:** No folder selection is required. On startup
DK Kinehall loads its saved collection immediately, then performs one bounded
scan of the user's home and connected volumes mounted under `/media/$USER`,
`/run/media/$USER` or `/mnt`. The visible **Scan Library** button forces
another scan. Media files are opened from validated native paths without a
browser folder-selection prompt. The player uses current file size and
modification time when opening a cached video, even if that file changed
since the last scan. App caches, hidden/system folders, symlinks and Trash are
excluded to limit CPU, I/O and accidental catalog entries. Scans have depth,
time and item limits and report incomplete results; a partial scan never
marks all unseen files as deleted. The scanner runs only in the existing
Electron application, not as a separate server.

**Delete actual files:** Right-click an individual movie or episode and choose
**Delete from Disk…**. The standalone native dialog offers Cancel, Move to
Trash, or Delete Permanently. Permanent removal requires a second
confirmation. Filesystem validation and scope checks happen in Electron main;
only after a successful filesystem operation does the catalog entry disappear.
Right-clicking a TV series header does not delete every episode at once.
The hosted website cannot discover or erase arbitrary local files because
browsers prohibit that access; it retains its folder-permission workflow.

- **Movies | TV Shows:** Only these two library categories, with TV Season 0 specials included when present. Folder structures such as `South Park/Season 1/01 - Episode Name.mkv` are recognized as TV even without SxxExx in the filename. Audio-only Ogg files are not treated as movies. A **Continue Watching** row appears above the full collection for the selected category. Television series open into seasons and episodes. No music, Recently Added or server dashboard sections in the library.
- **TV naming:** The existing player and Up Next show the series name above SxxExx and the episode title, including when TV organization comes from a season folder. A metadata-only display alias does not change the actual file name or decoding path.
- **One window:** The standalone Library is the original window, with a persistent internal Player view. Selecting a movie or episode routes to the Player without creating a second application window. Hosted web navigation is unchanged.
- **Same appearance:** Both standalone pages share the approved static Crimson Flow backdrop, the original player styling, fonts, colors and icons. The hosted web edition retains its Soviet-themed backdrop. No replacement video player.
- **Local persistent database:** IndexedDB retains chosen folders, categorized filenames and file information, watched/resume positions, verified episode titles, and separate TV-series posters and episode stills. Movie/video bytes are **not** cached or duplicated.
- **Collection browsing:** The full selected collection loads in small batches while scrolling, so large libraries stay accessible without creating thousands of poster elements at once.
- **Manual scanning:** A visible **Scan Library** button checks automatically discovered movie/TV locations in the standalone app (or permissioned folders in the hosted web version), finds new or changed files, conservatively reconciles uniquely identifiable renamed videos without losing progress or artwork, and marks genuinely missing entries unavailable without erasing history. A cancel option is available while scanning. Incomplete or permission-blocked scans are reported honestly rather than claiming a complete scan.
- **Startup:** Cached catalog and artwork render before a one-shot, bounded background-in-the-window check. Continue Watching repainting is deferred when the Library Home is unfocused, so playback does not continually redraw the poster grid. Scans query the selected folder's database index instead of rereading every catalog entry for each folder; repeated poster requests for the same TV show are shared. No continuously running process, media server, account, or subscription. Reconnect prompts are user-initiated if folder permission expires.
- **Resume accuracy:** Stopping at 0:00 clears Continue Watching for that file and cannot accidentally mark short videos as fully watched. Verified TV episode names and posters are kept across recognized renames.
- **Efficient metadata updates:** A verified episode name updates the visible episode card directly without re-rendering the entire library grid on the Surface Pro.
- **Accurate local artwork:** Video-specific sidecar images are preferred. Generic folder posters are used only from dedicated title/series subfolders, not indiscriminately from a mixed collection root. Episode stills and series posters have separate cache keys.
- **Sources:** See [third_party/SOURCES.md](../third_party/SOURCES.md). MPV and auxiliary metadata/subtitle sources are pinned for audited build-time integration; Jellyfin remains an architectural reference, **not** a dependency or media server.

**Status:** The new library and two-window wiring are committed as source-level development, not yet verified as a finished Linux package. The updater remains closed.

## Features

- **Local playback:** Open video and music stored on your device. Explicitly selected uncommon formats are passed to the playback engine for probing rather than rejected solely by extension. Folder scanning also recognizes many older container extensions, although recognition alone does not prove the file is decodable.
- **Up Next:** Reorder queued videos with mouse/touch drag handles or keyboard arrows without interrupting the playing video.
- **Shuffle / repeat:** Shuffle upcoming videos. Repeat Off, One or All; remember these preferences. Repeat modes keep played entries available.
- **Chapters:** The standalone player displays small white chapter markers on its gold seek bar instead of a separate button. Real embedded chapters take precedence. Videos without usable interior chapter boundaries receive ten equal virtual sections, with nine internal markers. The hosted Web App retains its previous controls.
- **Resizable/movable video:** Resize the existing player with the corner handle; press **Float** to move and resize the video within the app window, then **Dock** to return.
- **Picture-in-Picture:** A visible PiP button opens Chromium's native movable, resizable video window where supported.
- **Codec roadmap:** **Release requirement:** The standalone player must automatically bundle its own playback engine, codecs, and demuxers for broad video/audio and legacy format support, including MKV, MP4, AVI, MOV, TS, WebM and their common codec combinations. The user must not be required to install codecs, switch players, or manually convert files. **Not yet met:** the current Chromium build has selective decoding and remuxing; this update does not add a universal decoder. See `docs/CODEC_PACKAGING.md` for the required standalone backend work and acceptance checks. TV episodes show the **series name** on the first line and the **complete SxxExx number plus actual episode title** together on the second wrapping line. Metadata provides verified titles, with a filename title fallback when available. No raw release filenames or redundant “Local file” labels appear in the sidebar. Artwork and playback still use the original filenames; existing icons and artwork dimensions are unchanged.
- **Playback controls:** Play, pause, stop, seek, previous, next, and 10-second rewind or fast-forward.
- **Fullscreen:** Watch videos in fullscreen using the player controls.
- **Playback settings on the player bar:** The gear icon is inside the existing video control bar, not the top header. The top-header Playback settings button has been removed; the runtime packager now rejects any legacy header button or duplicate settings gear before allowing an update. Opening it reveals one settings panel over the picture, above the video and Up Next. The gear panel contains subtitle track selection, optional external SRT/VTT file loading, subtitle delay (earlier/later by 0.25 seconds and reset), playback speed, playback format, hardware preference, preference persistence, and automatic removal of watched queue items. There is no separate subtitle control strip below the player.
- **One-click subtitles on the player bar:** A caption icon with **On/Off** sits directly on the controls beside the settings gear. The setting is off by default; pressing it toggles captions without opening Settings. The gear's track selector includes available browser, native decoded, and embedded MKV subtitle tracks, disabling unsupported choices. Turning captions off and back on restores the last selected available track. Text and graphical subtitle timing preferences are remembered per media file. The separate two-line show title and SxxExx/episode name immediately below the video are unchanged. The standalone edition retains the approved **0–200% volume** range with actual audio amplification; the hosted Web App remains at 0–100%.
- **Playback resume:** Return to where you stopped in a movie when the edition can restore access to that file.
- **Artwork:** Display movie posters, episode stills, and local cover images when available, with automatic recovery when an online artwork source fails. The native Qt/libmpv source now also includes TVmaze show lookup, season/episode title resolution, and still caching; that prototype is not the approved standalone release.
- **Languages:** English and Russian interface options. Error messages in the standalone edition describe DK Kinehall's available decoding capabilities rather than implying that another browser needs to be installed.
- **Background artwork:** Standalone v0.9.3 development uses the approved `assets/images/Crimson Liquid Wave Texture.png` as a static, full-window backdrop in both Player and Library. Desktop staging copies it locally and uses cover sizing while preserving the existing dimming overlay, controls and icons. The video surface and hosted web background are unchanged. Preview and release staging are wired; installed appearance is not yet verified.

## Native codec integration under development

The existing Chromium-based player has source code for a guarded desktop decoding adapter. The latest source changes make Electron validate auto-discovered media paths again before handing them to FFprobe/FFmpeg (rather than trusting a page-supplied path). The codec packager now requires the encoder manifest, checks FFmpeg demuxer aliases, and rejects GPL/nonfree build flags for an LGPL-designated release payload. The separate Player window also locates the original DKStandalone preload explicitly, including when Electron's nonpublic preferences helper is absent. The new desktop window router must attach native codec IPC to the second **Player** window rather than the Library Home. When an FFmpeg/FFprobe payload is actually bundled and its Electron bridge works, an unsupported local file can be decoded inside the application into WebM (VP9/Opus) or MP4 (H.264/AAC, when an appropriate encoder is bundled) and played through the **same video surface and controls**. Automatic mode chooses a supported packaged output instead of requiring GPL-linked libx264 in an LGPL configuration. FFprobe metadata is cached in memory per file size and modification time so repeated seeking and audio-track changes do not unnecessarily re-probe an unchanged file. The decoder source also offers on-demand selection of supported embedded text subtitles in more containers. FFmpeg converts those to WebVTT, and the player realigns timestamps after a native seek. Text subtitles remain Off until selected; graphical subtitles such as PGS/VobSub need separate verification. When bundled FFmpeg takes over playback, the previous MKV audio decoder is stopped to prevent duplicate or muted audio. The adapter reports playback success only after the video actually begins playing, not merely after FFmpeg returns a stream URL. The current installed standalone has **not** been verified with this backend. No user codec installations, other media players or manual conversion should be necessary in the finished release. The explicit **Original (no conversion)** setting does not engage native transcoding; Automatic remains the normal broad-format mode.

## Additional decoding source progress

**v0.9.3 continued:** The standalone playback gear now offers Convert video, alongside the existing shortcut. MP4 export can copy compatible H.264 video, MP4/WebM export maps supported text subtitles (with a warning about style/bitmap loss), and MKV export remuxes original video, audio, subtitles and attachments. Original files are not overwritten. Export controls require the bundled desktop bridge; hosted playback is unchanged. Full runtime and subtitle export verification remain outstanding.

**Silent video compatibility:** In Automatic mode the standalone player probes selected media before playback and routes AC-3, E-AC-3, DTS, TrueHD and MLP audio through the bundled decoder instead of waiting for a video error. MP4 native output converts audio to stereo AAC; H.264 video starting at zero is stream-copied without re-encoding. Seeking/resuming may still require video transcoding for accurate timestamps, and WebM-only bundles still use the existing full transcode. The shared player change is guarded by the native Electron bridge, so hosted playback is unchanged. Requires the packaged codec backend; actual sound on the reported files remains unverified.

The standalone playback transcoder now reports FFmpeg encoded-time progress through the native Electron window/taskbar progress API, with indeterminate progress for unknown duration and clearing on stop or process exit. Linux desktop support for this indicator is environment-dependent. This is a source-level streaming conversion indicator. Separately, the standalone Player now has a native video export dialog (Ctrl+Shift+E), with local file selection, supported MP4/WebM output, timestamp-based percentage progress and cancellation. The original is never overwritten; completed exports are published to a new destination only after FFmpeg exits successfully. Export currently excludes subtitles, attachments and additional video streams, requires a destination filesystem supporting hard links, and still needs runtime verification and a visible player control. No hosted web files changed.

The bundled-codec adapter now also has source-level selection of alternate audio streams and actual chapter markers discovered by FFprobe, including for source formats beyond Matroska. Repeat One explicitly restarts a transcoded file at the beginning. Both still require real standalone runtime verification and do not make the release complete.

## Final acceptance gate

The complete checklist is in [docs/ROADMAP.md](ROADMAP.md). The native prototype packaging now includes FFmpeg/FFprobe and generates decoder/container inventories, but that native backend is not yet underneath the approved Chromium interface. Neither a code commit nor a successful subtitle lookup establishes universal media decoding. The standalone codec/backend integration and package verification remain unfinished. The maintainer-only codec asset builder produces an audited tarball and SHA-256 digest for GitHub Releases without activating the updater. The updater is blocked by `maintenance/release-gate.json` until all acceptance checks are verified. Once approved, its native codec payload must be retrieved automatically from a DK Kinehall release asset and verified against a pinned SHA-256 checksum before any installed files are touched. No end-user update instructions should be given until all requested functionality is accepted.

## Getting started

Choose the **Web App** link above to play media in a browser, or use the standalone Linux edition for native playback. Open a local movie or music file, then use **Up Next** to queue more. You can also drop files directly onto the player: they play automatically when nothing is loaded, or join **Up Next** without interrupting the loaded movie.

## Pinned third-party integrations

The Git repository pins build/reference sources for libmpv packaging, official render examples, MediaInfo.js, and JavascriptSubtitlesOctopus. Their independent licenses remain intact. No GPL Jellyfin desktop code is imported into DK Kinehall, and no third-party library is advertised as bundled until it is actually packaged and verified. See [third_party/SOURCES.md](../third_party/SOURCES.md).

## License

DK Softworks' original code may not be sold or commercially repackaged. Third-party components retain their own licenses.


**Offline translation foundation (standalone, v0.9.3):** Playback settings now provide English → Russian and Russian → English translation of a selected text subtitle track, progress, cancellation, and restoration of original text. A restricted native worker uses local CTranslate2 and SentencePiece assets only, with 32-line batches, two CPU threads, bounded input and no download or online API code. Existing cue timestamps and line breaks are retained; translated styling is plain text. Translation is manually initiated and applied after completion. Changing media or tracks, stopping, or rebuilding a native-transcoded subtitle track invalidates the translation. Image subtitles, automatic translation during playback, and export remain pending.

**Runtime packaging is not complete:** the worker requires a trusted local Python environment with compatible CTranslate2 and SentencePiece modules at Electron's the local XDG data directory's dk-kinehall/translation-runtime/bin/python3, and direct bilingual model directories at the translation-runtime/models/en-ru and ru-en, each containing model/model.bin (and its required configuration/vocabulary files), source.model and target.model. These models must be compatible with the worker's unprefixed encoder-decoder tokenization contract. No model or engine is installed by this update. Model availability is a filesystem check, not a runtime validation. Pin versions, audit code and model redistribution terms separately, package verified assets, and verify on the standalone Linux target before declaring support shipped.


### v0.9.3 AVI local-file recovery and offline model installation

The standalone decoder now retries a missing Electron File path using a unique matching native library record (exact filename, size, modification time within 1 ms, and relative path when available), then validates the file again through the native library bridge. This applies to probing, decoding, and native text subtitle extraction. Standalone Add files uses the Chromium file input to preserve native selection paths. If no unambiguous match exists, scan the Library and open the video there. No video contents are uploaded, duplicated or converted on disk by this recovery path. The hosted web player is unchanged.

The separate opt-in maintenance/install_translation_linux.py --install command provisions a private Python virtual environment using binary wheels for CTranslate2 4.6.0 and SentencePiece 0.2.0, and official OPUS-MT archives en-ru opus-2020-02-11 and ru-en opus-2020-02-26 from Helsinki-NLP. The upstream ct2-opus-mt-converter produces INT8 models; only the converted models and tokenizers are retained. See https://github.com/Helsinki-NLP/OPUS-MT-train and https://opennmt.net/CTranslate2/guides/opus_mt.html. Assets are installed in ${XDG_DATA_HOME:-$HOME/.local/share}/dk-kinehall/translation-runtime, with a completion manifest and attribution. The archived original model releases are CC BY 4.0; dependency notices are retained. SHA256 digests are recorded after download, not independently authenticated. Transitive dependencies are not fully locked. Redistribution audit and standalone verification are pending. The normal development updater does not download language models or Python packages. The installer has not been executed; translation is unavailable until successful installation.


**Virtual chapter fallback:** Standalone videos with a known positive duration always have timeline divisions: embedded chapter boundaries when available, otherwise nine small white ticks at 10% through 90%. Virtual chapters are labeled in the current interface language and are never written to the media file. The existing gold seek bar and chapter-marker dimensions are unchanged. Audio-only files receive no synthetic markers.


**Standalone exact-file restore:** Restore remembers the actual selected local file through Electron rather than opening File Explorer. A local private record retains only the last file identity and validates filename, size and modification time before restoring it paused at the saved position. A restricted session grant permits decoding and bounded media reads, not deleting files or scanning new directories. Existing matching queue entries are reused. Older filename-only records can be recovered only if the saved full fingerprint uniquely matches a native library record, or a valid saved file handle remains. Missing, moved, changed, or ambiguous files report unavailability rather than opening the picker or substituting another file. Existing Open/Add Files behavior, hosted Web App, icons, and player styling are unchanged. Standalone runtime verification is pending.


### Standalone library controls and navigation

The approved Player sidebar has three rows: brown Choose folder / Reopen folder, white Forget folder / Scan Library, gold Empty Trash / Refresh Metadata. Add files and Clear queue remain red. Shuffle and Loop are white with an inset gold active-state indicator. Gold is used for selected Library tabs and metadata actions; the existing red navigation, volume slider, gold seek bar, white chapter ticks, crimson background and original icons are retained.

- Empty Trash is a confirmed **catalog-only** operation, removing records already marked unavailable and associated cached artwork. It never invokes native file deletion. Reconnect disconnected drives and scan before using it, because unavailable entries may have viewing history that will be removed.
- Native scan reconciliation consolidates an unambiguous stale record with a live native record using filename, size and modification time (integer milliseconds); legacy folder records also require a matching relative folder suffix. Most recent viewing history and verified metadata are retained, along with cached artwork when the destination lacks it. Distinct available native files are not merged, and ambiguous matches are left alone. This is a metadata heuristic, not a byte-for-byte content comparison.
- Refresh Metadata runs through available movies, TV episodes and one poster per TV series, sequentially with progress and a stop command. Existing cached data is retained on provider failures. Internet access is required for online providers; it does not rescan or modify video files.
- Mouse Back and Forward navigate the current session's Library and Player history, including movie/TV mode, selected series and season. The persistent Player view is not recreated and changing views does not restart playback. Forward history is discarded when the user takes a new navigation path.
- Standalone only; source changes committed to main. No runtime testing or compilation performed. Version stays at 0.9.3 for this incremental update.


### Standalone playback fixes (v0.9.3)

Shuffle and Loop use the same fixed 46 px height, two equal-width columns and 8 px gap as the Up Next action row. Off, One, All, shuffle on/off, hover, focus, pressed and disabled states keep the same geometry. Active and keyboard-focus indicators are inset; no expanding outer focus ring. Both controls remain white with dark text.

During standalone playback, Left/Right arrows seek backward/forward ten seconds and reveal the existing controls. Repeated arrow presses restart the three-second inactivity timer, and the existing seek position/time display updates through the playback clock. Paused playback keeps the controls visible. Form inputs and open menus retain their own keyboard handling. No hosted player behavior changed.

### Classic Windows Media Player feature-parity roadmap (standalone)

All items are in scope, including network playback; none are deferred indefinitely. Source-level implementation and successful runtime acceptance are separate milestones.

| Priority | Feature | Status |
|---|---|---|
| Preserve | Playback speed, fullscreen, mini-player, chapters | Existing; retain |
| 1 | Brightness, contrast, saturation, hue, reset picture settings | Source added; runtime acceptance pending |
| 2 | Gamma correction and sharpness | Source added; runtime acceptance pending |
| 3 | Single-frame forward and reverse navigation | Source added; rendered-frame accuracy and decoder acceptance pending |
| 4 | 50%, 100%, 150%, 200% and custom zoom, crop, aspect ratio | Source added; runtime acceptance pending |
| 5 | Ten-band graphic equalizer, presets, bass/treble, stereo balance | Source added; runtime acceptance pending |
| 6 | Automatic volume leveling and dialogue enhancement | Source added; runtime acceptance pending |
| 7 | Deinterlacing | Source added; runtime acceptance pending |
| 8 | Video smoothing | User-tested working 2026-11-26; specific modes/performance not independently verified |
| 9 | Physical DVD, ISO and VIDEO_TS playback, interactive menus, chapters, bonus material, audio/subtitle and angle selection | Partial source; compatible DVD decoder and full navigation still outstanding |
| 10 | DLNA/UPnP discovery, network shares and client-side streaming | Partial source; compatible IPv4 LAN playback, further support and runtime acceptance outstanding |
| 11 | Offline subtitle translation | In development; local runtime/model installation and acceptance outstanding |
| 12 | DK Voiceover (offline English/Russian translated speech) | Planned; [detailed roadmap](VOICEOVER_ROADMAP.md) |
| Preserve | Video format conversion and 200% volume amplification | Existing source; retain and improve |

Enhancements belong in the existing settings gear and must not modify original media files. Preserve the approved palette, icons, background and existing controls. No compiling, runtime testing or hosted development in this update.


### Standalone picture enhancements (v0.9.3)

The existing playback gear now includes six live picture sliders: brightness, contrast and saturation (0–200%, neutral 100%), hue (−180° to +180°, neutral 0°), gamma (0.25–3.00, neutral 1.00), and sharpness (0–100%, neutral 0%). Values are remembered locally; Reset picture restores all neutral settings. CSS picture filters and local SVG gamma/convolution filters apply only to the existing video element, with no filtering at neutral defaults. Original media, export output, icons, crimson background and playback bar layout are not changed. Native Picture-in-Picture, subtitle rendering and performance with non-neutral filters require later runtime acceptance.

[Master development and acceptance roadmap](ROADMAP.md) is the consolidated source of truth for all outstanding classic player features, previous library/player fixes, translation and codec packaging, design requirements and acceptance gates. Next: zoom, cropping and aspect ratio controls. Standalone source only; no compilation, testing, downloads or terminal commands in this update.


### Expandable docked player and frame navigation

Drag the docked player's right edge or existing bottom-right resize grip beyond the normal two-column boundary to hide Up Next. Drag to the left across the boundary to restore the sidebar. The same video element, playlist and current playback remain mounted; full available content width does not require fullscreen. Width and expanded state are saved. Float/dock behavior remains separate.

Frame navigation in the settings gear adds Previous frame and Next frame; Shift+Left and Shift+Right are keyboard shortcuts. Playback pauses and the guarded native decoder bridge obtains presentation timestamps from the actual local source video using bounded FFprobe windows and a small reusable cache. Direct playback seeks just inside the selected frame interval, while native transcoded playback restarts paused at the selected source timestamp with a frame-specific end clamp. No assumed frame rate, whole-film indexing or modification of the source file. This is source-level implementation, not proof of frame-perfect rendering: variable frame rates, nonzero timestamp origins, browser/remux timelines, decoder keyframes, final frames and native stream startup need acceptance. FFprobe and the existing native bridge are required.

Next implementation priority: video zoom, cropping and aspect ratio controls. Master roadmap updated. No compile, runtime tests, downloads or terminal commands.


### Standalone footer and picture geometry

The Player and Library now have the same gold text-only footer: DK Kinehall ☭ DK Softworks on the left, ACP on the right. The latter opens https://acp.us/ in the system default browser via a fixed, guarded Electron command, not by navigating either internal view. No ACP logo asset, background box or new application icon. The Russian interface localizes the labels.

The playback gear now has fit/fill, zoom presets 50/100/150/200%, a custom 50–300% slider, horizontal and vertical pan (available when the corresponding picture dimension exceeds the viewport), original and override aspect ratios (4:3, 16:9, 1:1, 21:9, 2.35:1), and Reset zoom and cropping. Overrides deliberately allow stretching to the selected ratio. Saved preferences affect the displayed picture, not the source or export. The video and bitmap subtitle overlay share calculated geometry and clipping; the control bar is not scaled. Existing right-click fit/fill actions use the same preferences. Native Picture-in-Picture, browser-rendered text captions, fullscreen and actual rendering performance require runtime acceptance.

Next priority: ten-band graphic equalizer, presets, bass/treble and stereo balance. Standalone source changes only, no compiling/testing. Master roadmap updated.


### Standalone audio enhancements

The playback settings gear now includes an optional ten-band graphic equalizer (31, 62, 125, 250, 500 Hz; 1, 2, 4, 8, 16 kHz, each −12 to +12 dB), eight presets (Flat, Cinema, Speech, Rock, Classical, Jazz, Bass boost, Treble boost), custom settings, independent bass/treble shelves (±12 dB), stereo balance and reset. Settings persist locally. Neutral/disabled effects bypass processing; filters are allocated only when necessary. The existing 0–200% volume gain remains independent. Optional EQ headroom compensates for the estimated frequency-response boost; this is not an automatic loudness normalizer or clipping guarantee.

The same Web Audio effect topology is used by the normal media element, loopback native codec stream and separate MKV WebCodecs audio path. Nonzero stereo balance can downmix surround sound. No change to original media, export, transport, icons or crimson background. Actual local-file and loopback audio behavior, separate audio switching, frequency response and output compatibility are unverified. No compiling or testing.

Next priority: automatic volume leveling and dialogue enhancement. Master roadmap updated.


### Standalone volume leveling, dialogue and context menu

The settings gear adds independent, off-by-default Automatic volume leveling and Dialogue enhancement switches, 0–100% strength adjustments, saved preferences and reset. Leveling uses dynamic range compression and modest makeup gain, not measured integrated loudness normalization. Dialogue enhancement uses speech-frequency emphasis (not voice isolation or translated speech). Master volume gain remains downstream of processing, including 200% amplification. Normal, native-transcoded and separately decoded MKV audio share the effect topology. Web Audio compression and stereo balance can downmix surround channels; clipping, latency/lip sync, audio output and channel-aware processing remain acceptance work.

The approved top-level right-click palette uses red Playback, gold Playback format/Speed/Picture, and white Subtitles/Audio tracks/Media information. Other sections stay brown/gold; nested entries remain unchanged. Focus indicators are inset. No icon/background changes.

**DK Voiceover:** the full offline translated movie speech feature is now tracked in [docs/VOICEOVER_ROADMAP.md](VOICEOVER_ROADMAP.md) and the master roadmap. Candidate local ASR, translation and TTS/diarization engines require pinned models, license review, provisioning, secure processing, mixing, synchronized playback, cache/export and real runtime verification. No engine/model downloads or voiceover implementation yet.

Next priority: deinterlacing. Standalone source only; no compilation, testing or terminal commands.


### Approved transport colours

Transport palette: solid brown Previous/Next with gold glyphs; solid white 10-second Rewind/Fast-forward with dark glyphs; red Play/Pause with white glyph; solid gold Stop with dark square. Use the approved compact SVG symbols: outlined Previous/Next triangles with bars, filled double-triangle Rewind/Fast-forward, circled Play/Pause, and outlined rounded-square Stop. Keep the order, dimensions, spacing, gold borders, inset focus indicators and muted disabled states. Rewind/Fast-forward still skip ten seconds. Standalone CSS only. Runtime appearance remains unverified; next feature remains deinterlacing.


### Standalone deinterlacing

The existing gear now includes Deinterlacing: Off (default), Automatic and On. Automatic checks FFprobe field-order metadata and elects the native decoder only for declared interlaced video; unknown or progressive sources are not forced through this filter. On explicitly requests FFmpeg BWDIF for video. The fixed native filter uses send_frame and automatic field parity; the selected native output is re-encoded, never stream-copied through a filter. Original playback format bypasses native conversion, and the selected mode takes effect when opening the next video. Preferences are saved locally. Native seeks, repeat and audio selection carry the selected mode. Initial filter preparation failures fall back to ordinary playback; subsequent decoder errors use the existing codec error handling. Requires an available FFmpeg BWDIF filter and a usable output encoder. Source and exported files are unchanged. Interlacing flags, field parity, mixed material, synchronization, actual rendering and CPU performance remain unverified.

Next priority: video smoothing. Master roadmap updated. Source-only changes; no compilation or runtime testing.


### Approved replacement transport symbols

The standalone six-button transport uses compact SVG symbols matching the approved reference. Play/Pause switches between circled play and pause; previous/next and stop use outlines; the ten-second rewind/forward use filled double triangles. No playback actions or application/launcher icons changed. Hosted playback retains its prior symbols. Runtime appearance remains unverified. Next feature: video smoothing.


### Standalone history and default player size repairs

Continue Watching retains unfinished entries above two seconds, including unavailable media until their storage is reconnected. Existing legacy resume positions remain a fallback. The standalone player ignores zero/uninitialized/seeking clocks and waits for resume positioning before updating history; completion requires the actual ended event. Native source transitions suspend stale-clock writes. Scan batch transactions preserve the current row's playback fields instead of stale snapshots, and native duplicate reconciliation does not prefer an accidental zero over meaningful unfinished progress. No database deletion, version reset or profile replacement. Previously lost or overwritten entries cannot be guaranteed recoverable; actual local history must be checked after installation.

The standalone player opens docked at the full width of its left grid column, ignoring stale saved pixel widths and expanded/floating startup state. Up Next retains its existing column. Manual drag sizing and expansion remain available during the session, and double-clicking the right resize edge restores automatic width. Floating dimensions and position are retained. Float/Dock was subsequently changed to brown with gold text; Settings gear styling was subsequently superseded by the approved white button with Russian red icon in both languages. No changes to approved SVG shapes, app icons or background.

Source-only repair build, v0.9.3. Runtime acceptance pending; next new feature remains video smoothing.


### Permanent standalone Russian red palette

All existing solid red interface accents use the shared Russian red token `#D52B1E` across the Player and Library in both languages. Red-tinted supporting text, darker trim and translucent highlights derive from the same hue. The settings gear is permanently Russian red on pure white with a gold border, including idle, open, hovered, pressed and focused states. The gear-specific CSS selectors match the actual summary classes to outrank the shared transport button palette. The approved gold, white and brown palette, transport symbols, dimensions, crimson background and application icons are preserved. The hosted web palette retains its original fallback colours. Source styling only; actual installed rendering remains unverified. Next feature remains video smoothing.

Picture-in-Picture uses solid Russian red with the original white glyph and gold border in idle, hover, pressed, focused and active states. Existing dimensions and behavior remain unchanged.

Closed captions use solid gold with the original brown CC glyph and brown On/Off text in both subtitle states. The speaker/mute button uses solid Russian red with its original white speaker and mute glyphs. Both retain gold borders and their colours during hover, press and focus; existing disabled semantics, dimensions, volume slider and playback behavior are unchanged. Standalone appearance remains unverified on the installed runtime.

Fullscreen/Exit fullscreen is also solid gold with a dark symbol and gold border, matching Stop. Existing fullscreen behavior, symbols, dimensions and spacing remain unchanged.

### Compact standalone player footer

Removed the persistent status strip and reserved bottom padding below Now Playing. The existing corner resize grip now sits inside the bottom-right corner of the Now Playing title row when docked, with space reserved for the grip, not a separate footer. Floating mode retains its original resize grip on the video. The right-edge resizing and sidebar expansion remain available. Status messages are still announced through the existing accessible live region and displayed as a temporary five-second, non-blocking overlay rather than a permanent strip. Folder access handling remains unchanged. Hosted web layout is unchanged. Source-only v0.9.3 repair; runtime verification pending.

### Standalone Continue Watching identity repair

Manually opened, OS-launched and restored videos now resolve to the existing library record using native ID, exact native path or an unambiguous file fingerprint. Progress and completion writes are serialized per queue item; missing catalog records are retried periodically. The Library can recover existing unfinished positions from the player resume store when native filesystem timestamps differ from Chromium File timestamps by at most one millisecond. Ambiguous matches are not guessed, and completed catalog entries are not resurrected by legacy positions. Returning to Library refreshes the visible history. No database reset, profile replacement, media file changes or icon changes. Recovery requires a surviving saved position and matching catalog record; installed runtime acceptance is pending. Standalone source only, v0.9.3.

### Standalone video smoothing and Float/Dock palette

The existing playback settings gear offers Off (default), Automatic, 60 FPS and 120 FPS. The native FFmpeg backend uses motion-compensated minterpolate, not simple duplicate frames. Automatic targets 60 FPS only for source rates below 59.5 FPS, dimensions at most 1280×720, at least eight available logical CPUs and 7 GiB RAM; this is a conservative eligibility heuristic, not a benchmark. Manual modes request interpolation only when the measured source rate is below the target. Deinterlacing runs first when enabled. Original playback and source-frame stepping bypass interpolation; preferences apply on the next open. Native filter/encoder support is required. Initial setup failures fall back to ordinary playback, and interpolation-stream errors attempt a native restart without smoothing. Real-time throughput, actual output FPS, timing, subtitle synchronization, seeking, final frames and audio behavior remain unverified. Original files and exports are unchanged.

Float/Dock returns to brown (#462A25) with gold (#E2B956) lettering and its existing gold border, retaining the original geometry and behavior. Other approved controls and history are unchanged. Standalone source only; no compile or runtime tests. Next priority: DVD, ISO, VIDEO_TS and interactive menus. Master roadmap updated.

### DVD title playback foundation and right-click menu refinements

Standalone-only source adds native selection of Linux optical drives, ISO files and VIDEO_TS folders, with title, starting chapter and angle selection through the existing settings gear or Open DVD on the empty player. The selected source is represented by an opaque session grant, and the original video element receives the native stream. DVD capability is checked before selection; FFmpeg and FFprobe must contain the dvdvideo demuxer (GPL-enabled libdvdnav/libdvdread). The existing LGPL release codec policy is not relaxed. No new binaries, disc decryption, interactive menus, disc subtitle rendering or automatic title enumeration are provided; DVD selections are session-only and do not replace normal file restore history. Audio selection and timeline use the existing native path, but physical media, seeking, chapter offsets, duration, multi-angle, audio and actual playback remain unverified. See https://ffmpeg.org/ffmpeg-formats.html#dvdvideo. Full interactive navigation and licensed packaging remain mandatory roadmap work.

The player right-click menu now uses a stable varied palette: red, gold, white, brown, gold, optional white, brown, white. No two brown top-level buttons are adjacent. Hover and keyboard focus retain normal button fill and ink, with an inset outline only; nested items also retain their normal fill. Existing dimensions, actions, controls, icons and background remain unchanged. No compile or runtime tests performed.

### Standalone network media client foundation

Network media is available from the empty player and playback settings gear. An explicit SSDP scan searches for IPv4 UPnP MediaServer devices; ContentDirectory Browse requests expose nested media folders and paginated results. Compatible video/audio resources can be played immediately or added to Up Next. Private IPv4 HTTP(S) media URLs can also be entered manually. The standalone main process validates addresses, rejects redirects and URL credentials, limits discovery/metadata requests, and grants session-only loopback URLs with single-range forwarding to the original Chromium video element. Discovered control/media URLs must remain on the discovered server's IP; no external-facing server or periodic scan is installed. Network items do not replace the remembered local file or enter the durable local library. The English and Russian UI uses the existing controls and palette.

This is a source-only foundation: only Chromium-decodable streams are supported initially. Native network decoding, authenticated shares, direct SMB/NFS, IPv6, hostnames, public streaming URLs and adaptive playlists are not implemented. Mounted shares still use ordinary local-file access. Actual SSDP discovery, device compatibility, byte-range seeking, proxy and queue cleanup, playback and disconnect behavior remain unverified. Existing DVD navigation and packaging work remains open. No compile, runtime test or heavy CI performed. Next roadmap feature: complete offline English/Russian subtitle translation.

### Shared Library Home settings and attribution cleanup

The standalone Library Home header now includes a gold Settings button immediately after Scan Library, matching its existing navigation button dimensions and language-specific widths. The dialog projects the actual existing global Player settings controls, including brightness, gamma, other picture adjustments, zoom/aspect, audio enhancements, playback format, hardware preference, remember format, queue behavior and capability-gated deinterlacing/smoothing. A shared default text subtitle language selector uses existing subtitle preferences and preserves per-file embedded choices. Both entry points use the same persistent Player renderer and settings handlers, not parallel preference files. Current-track selection, subtitle timing, playback speed, frame stepping, pan, file opening and other media-dependent actions remain in the Player. Library format changes apply at the next video open; opening Settings on first launch defers automatic media restoration until normal Player activation. The Artwork: prefix has been removed from the player attribution while retaining all provider links. English/Russian translations included. No compile or runtime verification performed. Master roadmap updated; offline subtitle translation remains the next larger development feature.

### Categorized settings, cinematic presets and library discovery repair

User reported video smoothing working on 2026-11-26 and positively confirmed brightness adjustment. This records user acceptance of the tested experience, not certification of every frame rate, input format or performance condition. No automated tests or compilation were performed in this source build.

Both standalone settings entry points now use category navigation. Library Network and DVD & Disc launch the existing real Player tools rather than inert placeholders. Library catalog maintenance has its own category. Picture offers Original, Dark cinema, Very dark scenes, Overexposed picture, Classic films, Vivid animation, Soft picture and Black and white, plus one reusable custom preset. Explicit all-video, individual video and TV series scope selectors keep local overrides separate from the global default. The Library Settings dialog edits default picture values. These adjustments do not rewrite files. Additional named presets and category-level acceptance remain roadmap work.

Automatic discovery excludes DKLab Projects/Archives, development/fixture directories, reported technical basenames, and candidates under 1 MiB. A bounded packaged FFprobe check looks for actual video streams when available; recognizable binary container signatures are used as a fallback, and unknown unverified types are skipped. Known false catalog entries are quarantined from display without deleting any physical media or viewing history. Explicit manual opening remains unchanged. Movie poster lookup now uses the stored title/year, handles additional release-year fields and includes a specific Casino Royale (2006) IMDb identity fallback, retrying alternative providers and allowlisted HTTPS image redirects. Actual poster retrieval, full media coverage, local runtime behavior and scan speed remain unverified. Existing library card sizes, grid, spacing, background and player icons are unchanged. Master roadmap updated.

### Direct right-click picture adjustments

The standalone video context menu includes a gold Picture adjustments button with brown text, immediately before Media information. It opens the existing Picture settings category directly, with the same presets, brightness/gamma and other live picture controls, reset and individual video/series scope. No duplicate controls, settings store or additional playback-bar icon. The button is disabled for audio-only or stopped playback. The settings layer repositions when its category changes; Escape closes settings before leaving desktop fullscreen. Existing menu colors retain their outline-only hover behavior. English and Russian labels included. Source-only build; local playback and fullscreen behavior remain to be verified.

### Progressive offline subtitle translation and queue palette

Standalone subtitle translation now streams validated local worker batches of up to 32 lines. Current/future cues are prioritized; unprocessed cues retain their original text. Optional bilingual display and opt-in automatic translation of a selected known matching source-language text track are persisted. Cancel/restore returns original text. SRT export writes translated available cues with the source timeline offset and current subtitle delay, using a native save dialog that refuses to overwrite existing files. Native stream restarts can omit earlier cues; full-track export and seek behavior need verification. No online translation service or automatic downloads are introduced. The separate runtime/model installer, packaging, persistent cache, bitmap OCR and end-to-end testing remain outstanding.

Shuffle and Loop now use gold (#E2B956) backgrounds and brown (#462A25) text, retaining the existing 46px dimensions and active-state inset outline. Other buttons and Library Home layout are unchanged. English/Russian labels updated. Source only; no compile, installation or runtime tests performed.

### Standalone player-size reset and queue layout repair

The standalone Now Playing footer now has adjacent 25px controls: Russian-red Reset with a white reset symbol, and gold Resize with a brown corner symbol. The same controls follow the floating surface. Reset and Escape restore the default docked size, restore Up Next, clear custom resize/expanded state, and cancel active dragging without reopening the video or rebuilding the queue. Escape also exits fullscreen; native and browser fullscreen exit events restore the normal dock layout. Native modal dialogs keep their normal Escape-to-cancel behavior. Standalone now reserves a right-hand queue column even below the website's 970px breakpoint and limits docked shrinking relative to available width; deliberate expansion remains available. The web layout and other approved controls remain unchanged. Source committed only; local runtime verification remains outstanding.

### DK Voiceover first stage and on-video Up Next countdown

Standalone Settings now has a Voiceover category for explicit English/Russian translated speech generation from the selected original text subtitles. The native source implementation uses the existing offline translation runtime and a separately provisioned candidate sherpa-onnx VITS voice runtime/model, stage progress, cancellation and separate WAV export with no overwrite. Source-only: voice runtime and models are not installed or verified, and live dubbing, speech recognition, speaker selection, persistent cache and synchronized original-audio mixing remain outstanding. Original media is unchanged.

Automatic advancement now shows a five-second countdown directly on the video area, including the next title or episode code, Play now and Cancel. Repeat One stays immediate, deliberate manual playback and queue removal cancel stale transitions, and auto-remove watched still removes the completed catalog queue item rather than deleting its file. This applies to standalone only. Existing library layout, controls and approved icons unchanged. Roadmaps updated; no compile, runtime test, model download or local installation performed.

Future language expansion: Arabic ↔ English and Arabic ↔ Russian, with explicit source and target selection. Evaluate multilingual Arabic ASR, direct translation models (or explicitly documented pivot if no suitable direct model exists), Arabic TTS voices, Modern Standard Arabic first and dialect support only after validation. Preserve local-only operation and opt-in installation. Arabic models, voice quality, dialect coverage and RTL subtitle UI remain unimplemented and require licensing/accuracy review.

### Stable artwork during playback

Standalone playback-history writes and legacy-resume storage notifications now update only the keyed Continue Watching cards and their progress indicators instead of rebuilding the entire movie/TV collection. Returning focus does not trigger a full library redraw. Existing cached poster blobs display before descriptive metadata retrieval; bounded per-session attempts prevent repeatedly requesting failed matches. Explicit metadata refresh remains available. Native automatic scans only redraw the collection when reported catalog counts change. Normalize both James Bond 007 and 007 James Bond filename prefixes for canonical metadata lookup (including Octopussy). Remove the player sidebar TVmaze/Cinemeta/Apple link footer; provider lookups and existing credits remain. TVmaze API attribution: https://www.tvmaze.com/api (CC BY-SA); Cinemeta: https://v3-cinemeta.strem.io/; Apple metadata: https://www.apple.com/apple-tv-app/. No change to the existing playback-history save cadence, library design or icons. Source-only repair; live artwork stability and Octopussy retrieval require local verification.

### Synchronized Voiceover and resize color correction

Second-stage standalone Voiceover source streams generated timed speech from a restricted loopback WAV endpoint. Optional speech playback follows the video clock and speed, with independent original and voiceover levels, master volume/mute and original fallback. It requires pre-generated original-text-subtitle-derived speech and a separately provisioned offline runtime and voice models; it is not instant speech recognition or true dialogue separation. No model downloads, compilation or runtime testing performed. Removed legacy CSS specificity conflict so Resize is gold and Reset remains red. See current roadmap for acceptance requirements.

### Shared interface language

Native standalone language preference is persisted in the existing user profile and broadcast to both views, using revisioned updates. Localized UI pairs and source strings allow dynamic labels, explicit-value options and shared settings snapshots to be restored when switching back to English. Library and Player do not reload or clear history on a language switch. Russian Scan Library text wraps within the existing button. Source-only change; verify both directions, active playback, scans, menus and relaunch. Literal media data is not modified.

### Show in folder

Standalone library context menu opens the selected movie or individual episode in the system file manager via native file identity and root validation. Local files are not modified. Missing entries cannot be revealed; reconnect or rescan. The menu is bilingual. Source only; verify native file-manager selection on Ubuntu.

### Local speech recognition and catalogue controls

Added source for selected-audio FFmpeg extraction, Whisper.cpp timestamped SRT generation, private bounded transcript caching, cancellation, display/export and Voiceover fallback. Separate runtime/model provisioning and actual verification remain outstanding. Corrected Bond collection/year parsing and stale catalogue titles using actual filenames. Added right-click Continue Watching dismissal with saved resume retained. No files renamed, deleted, downloaded, compiled or tested.

### Menu scrolling repair

Restrict wheel-driven volume changes to the actual media surface, bypassing the screen-level volume handler whenever menus, settings, media information or the chapter picker are open. Preserve native overlay scrolling and contain scroll chaining. No change to volume step, menu design or playback behavior. Runtime acceptance remains pending.


## November 29, 2026: README cleanup

The [archived README](README_ARCHIVE_2026-11-29.md) preserves all prior feature and development notes. Future development notes belong in this directory, not the public README.


Owner footer correction (2026-11-29): Library and Player show RU ☭ ACP at the right, matching the left-hand text style. RU opens the exact requested http://government.ru/en/ address in the default browser through a fixed native IPC action; ACP retains its existing destination. Russian labels are РУ and АКП. No other layout, version or public README changes. Source syntax and footer wiring checked; installed visual and link-opening verification pending.


November 29, 2026: separate footer links in Player and Library. DK Kinehall retains the project repository; DK Softworks opens https://github.com/dereksparks1982 via fixed native IPC. Existing symbol and RU/ACP destinations preserved. JavaScript syntax checked; installed link behavior pending. Public README and version unchanged.


Owner correction (2026-11-29): restore the original vertical, button-anchored Player application dropdown menus, including viewport clamping, outside-click/Escape dismissal and keyboard navigation. Remove the expanding multi-column header command layout. Opening a dropdown must not increase header height, move the Library/language buttons or push the video down. Dedicated Picture/Playback Settings, Library Settings and the script editor remain inline; right-click context menus, existing button artwork, labels, footer links and all media behavior remain unchanged. This supersedes the earlier prohibition on anchored top-bar dropdowns; installed visual verification remains pending. Version and public README unchanged.


Owner transport dropdown correction and VLC spatial increment (2026-11-29): the playback settings gear again opens a vertically scrollable menu anchored immediately above the trigger (below only when there is insufficient room), using the browser top layer solely to avoid clipping by accelerated video. Top-bar Settings category selections anchor beneath the header Settings button; no video/header reflow. CC retains one-click toggle; existing right-click and chapter behavior unchanged. Add Apply to current video and Reset viewing angles controls to the existing 360°/stereoscopic settings, using the existing format reload and remembered-position behavior rather than requiring another file to be opened. No real-time projection or drag/zoom claim; decoder restart, physical playback and visual acceptance pending. Two syntax and four geometry fixtures passed. Public README and version unchanged.


VLC interactive 360° source increment (2026-11-29): add an explicitly selected 360° interactive mode alongside the existing fixed-angle FFmpeg and stereo modes. A WebGL perspective projection samples the existing video frame without restarting the decoder for pan, tilt or zoom. Drag to view, Ctrl+wheel to zoom, Alt+arrows while the panorama is focused; ordinary wheel volume retained. Angles persist locally; the same audio clock and transport remain in use. Cap output drawing resolution at 1920×1080, skip duplicate frame uploads, hide on stop/source changes/PiP and native text caption display, fall back to original decoded picture when texture upload or graphics support fails. Fixed-angle mode remains available; switching projection modes may reload the source. Real GPU playback, native/converted-source texture compatibility, subtitle interactions, snapshots and performance remain unverified; no VR or complete parity claim. Player syntax and six angle-boundary fixtures passed. Public README and version unchanged.


Owner recording repair (2026-11-29): recorder dismisses its controls immediately after starting and permits Hide controls/Escape without stopping. Compact red elapsed-time indicator reopens Pause/Resume/Stop/Discard; save/failure status remains available if hidden. System audio defaults to Automatic (desktop audio, exposed Linux output monitor, then existing decoded Kinehall master gain tap); microphone remains optional and unchecked. Explicit Off/no-audio respected. MIME selected after audio tracks are acquired, requested audio cannot silently proceed without a live track, and saved WebM/MP4 audio-track presence is checked by bundled FFprobe with explicit missing/unverified warnings. Player-only fallback excludes other applications and is unavailable for initial separate MKV audio or compressed HDMI output; system monitor/desktop capture depends on Linux/Electron permissions. Track verification does not certify audible samples. Native recording, actual audio and installed UI tests pending. Three JavaScript syntax checks and seven source wiring checks passed. README and version unchanged.


VLC advanced colour increment (2026-11-29): explicit SDR BT.709 conversion with full/limited output range using bundled zscale, source matrix/primaries/transfer/range allowlists and explicit BT.709 output tags. Fully tagged SDR only; untagged and HDR sources bypass SDR conversion rather than guessing. Off/Original unchanged; existing HDR curves retained as separate choices, hardware/copy path bypassed for active transforms, Apply restarts current file at remembered position, diagnostics report active mode/unavailability. Four JavaScript syntax checks and eight filter-plan fixtures passed. Independent system FFmpeg synthetic SMPTE170M-to-BT.709 test produced correct limited and full range output tags; bundled runtime/rendering not tested. ICC display profiles, actual native HDR scanout, gamut mapping beyond supported conversion and physical display testing remain pending. README/version unchanged.


VLC customizable hotkeys source increment (2026-11-29): Player Settings → Hotkeys offers 20 action bindings (including alternate play/pause), searchable actions, press-to-assign, clear, reset individual/all, duplicate and reserved-key rejection, local persistence and versioned JSON import/export. Existing default shortcuts use the previous handler; changed bindings dispatch existing actions. Escape stays reserved, form/menu/dialog focus and repeat handling are respected, and Russian physical letter keys are recognized for customized bindings. Player-only; Library and global desktop shortcuts are not implemented by this increment. Two JavaScript syntax checks and twelve extracted validation fixtures passed; installed keyboard, focus, locale, profile and playback action testing pending. No version change or public README expansion.

VLC gapless playback foundation (2026-11-29): add opt-in Continuous music playback (no countdown) to existing Player playback settings, off by default to preserve established behavior. Adjacent local audio files with supported filename extensions in Automatic or Original mode bypass the five-second Up Next countdown at confirmed EOF; existing watched/history, queue order, loop, resume and decoder paths remain in use. Warm up to 512 KiB of the next file during the final twelve seconds of eligible direct playback, one read at a time, without retaining the bytes. Network, disc, video, forced-container and single-item repeat transitions keep existing behavior. Nine eligibility fixtures passed in JavaScript. This is a continuous-transition source increment, not sample-accurate gapless playback: the single media element still reloads, and the decoder may introduce a pause. Actual installed playback, memory/IO behavior, settings localization and acoustic continuity remain unverified. True sample-contiguous audio scheduling remains open. No version increment or new branch.

VLC video wallpaper source increment (2026-11-29): View → Start video wallpaper / Stop video wallpaper opens an explicitly selected local MP4/M4V/WebM in a separate muted looping, non-focusable, click-through Electron desktop-type surface on the primary X11 display. The original Player and system wallpaper configuration are unchanged. The surface closes on explicit stop, main-window close, app quit, renderer failure, video error or display-topology changes. Playback must start with a valid video picture before the surface is shown. Wayland and non-Linux sessions return an explicit unavailable message; no fullscreen or always-on-top substitute, external player or newly installed dependency. Desktop stacking, icon visibility, actual Electron codec support, performance and restoration require installed X11 acceptance; GNOME/other compositor compatibility is not guaranteed. Eleven session/extension predicate fixtures passed; complete source syntax and real desktop playback were not run here. No version increment or new branch.

VLC headless command-line source increment (2026-11-29): installed docs/kinehall-cli.py exposes Linux probe (JSON metadata), play (audio-only terminal queue with start position/repeat and native mpv controls), decode (video/audio to null, optionally real-time) and remux (lossless MKV/MP4/MOV/WebM with no-overwrite atomic publication). It validates the installed split archive against the launcher checksum, extracts only required bundled codec files to a temporary directory, never substitutes system codecs, and cleans up on normal exit or handled interrupt/termination. Requires Python 3.8+ (already used by the standard Linux updater; CLI itself adds no external Python packages). Startup requires reading the large archive; no permanent build folder or second installed copy. Exact committed Git blob syntax-compiled locally; seven integration fixtures passed using a synthetic split archive with system FFmpeg/FFprobe, including probe, decode, remux, no overwrite, missing mpv, invalid seek and checksum rejection. Actual installed archive and audible mpv playback not tested; headless streaming CLI and external control of the running GUI remain open. No version increment or new branch.

VLC remote playback control source increment (2026-11-29): local same-user Unix-domain socket under $XDG_RUNTIME_DIR/dk-kinehall-control/control.sock (private 0700 directories, 0600 socket). Starts with the standalone app after its single-instance lock, closes with the main window/app. Bounded newline-delimited JSON requests, allowlisted status/play/pause/toggle/stop/next/previous/mute/volume/seek commands, numeric validation, timeouts, limited concurrency and existing renderer playback handlers. No network listener, arbitrary path or command execution, mandatory account or change to home viewer. Terminal client docs/kinehall-control.py supports all commands. Replies acknowledge acceptance rather than guaranteeing asynchronous decode/seek completion. Thirteen JavaScript command-validation fixtures passed; full installed Electron/socket lifecycle, transport, volume, seek, and renderer reply testing remain pending. LAN remote control and external media loading are not implemented. No version increment or new branch.

VLC Lua extension compatibility foundation (2026-11-29): standalone Tools → Import VLC extension accepts a deliberately restricted .lua source grammar (literal descriptor table, activate function, optional empty deactivate; no event capabilities). It parses and previews up to 20 allowlisted actions and requires explicit Run once. Supported VLC calls: playlist.play/pause/stop/next/prev (at most one transport command, last), volume.set with literal integer 0–512 mapped from VLC's 256=100% scale, and literal msg.info/dbg/warn shown in the action preview only. No arbitrary Lua interpreter, dynamic code, filesystem, network, callbacks, dialogs, modules, loops, expressions or automatic startup. A sample file is provided in docs/tests/vlc-extension-example.lua. Seventeen JavaScript parser/volume fixtures passed before commit; whole-player syntax, installed UI and actual extension interoperability remain unverified. Full VLC Lua compatibility still requires an isolated runtime, broader capability API and real third-party extension tests. No version increment or additional branch.

VLC Lua runtime correction (2026-11-29): replace the restricted literal parser and 20-action cap with actual Lua 5.4/5.3 execution in independent Python/ctypes child processes. Ordinary Lua syntax, functions, loops, libraries and multiple concurrent extension sessions are supported; the user starts a selected source explicitly. The bridge implements descriptor/activate/deactivate, menu/trigger_menu, playlist transport/status, VLC-scaled volume, basic input metadata and time/position variables, timing and messages via existing player transport. Stop invokes deactivate when idle or terminates a busy worker; app close terminates workers. No mandatory account, new permission dialog or artificial command-count ceiling. The Lua runtime prefers bundled shared libraries when available, otherwise uses system Lua; independent portable bundling has not yet been verified. Standard Lua libraries have the current user's OS access: process separation is not a security sandbox. Three complete JavaScript source syntax checks passed. The committed Python worker's exact Git blob SHA was matched to the locally tested source; Python syntax compilation and a real Lua 5.4 worker integration test exercised a loop, descriptor, volume, playback, menu registration, menu callback and deactivation with a simulated player bridge. Actual installed Electron IPC, multiple simultaneous workers, third-party extensions and full VLC dialog/stream/network/event APIs remain unverified or unfinished. Persistent extension installation management and fully bundled Lua are still open. No version increment or additional branch.

VLC persistent extension management (2026-11-29): Tools → VLC extensions now supports Install extension (save without executing), Run once, starting saved extensions without reopening the original file, and removal. Installed sources are stored as individual versioned records in the existing Electron user-data folder lua-extensions-v1, using generated IDs and atomic no-overwrite publication. Active sessions are linked to their installed records and have independent stop/menu controls; removal requires stopping sessions using that record. Ordinary updates do not touch this catalog. The original Lua file is never modified or deleted. No new command cap, mandatory account, or auto-execution. Twelve fixtures exercised the exact production catalog functions against an in-memory filesystem, including persistence across catalog reconstruction, exact source retention, cleanup, invalid IDs, corrupt records and removal; two complete JavaScript source syntax checks passed. Actual installed filesystem/IPC/UI acceptance remains pending. Bundled Lua, external modules/package installation, VLC-specific dialogs, stream/network APIs and callbacks remain unfinished. No version increment or additional branch.

VLC Lua dialog API increment (2026-11-29): real Lua extensions can create nonmodal dialogs in the standalone Player with labels, text/password inputs, checkboxes, dropdowns, multi-select lists and callback buttons. The worker exposes vlc.dialog, show/hide/update/delete, widget creation/removal, text/checked/value/selection access, options, visibility and enabled state, grid coordinates and basic dimensions. The host maintains dialog state per extension; form edits are serialized before callbacks, callback clicks invoke the owning Lua worker, and dialog closure invokes an optional close callback. Dialogs are removed when the worker exits. The manager is now nonmodal so extension dialogs can be used without closing it; no media surface replacement. Sixteen fixtures exercised the exact production host dialog functions, including field synchronization, dropdown/list values, callback dispatch and removal. Two whole-file JavaScript syntax checks passed. The revised Python/Lua worker and actual Electron UI have not been executed in this environment. HTML/image/spinner widgets, richer layout, extension event listeners, network APIs, multi-file packages and bundled Lua remain outstanding. No version increment or new branch.

Owner regression repair (2026-11-29): Continue Watching newest-first ordering now uses explicit successful library-open recency independently of delayed position saves, plus actual playback-start recording retried on timeupdate, with load-order timestamps. Home reconciliation includes newly indexed history rows; existing card DOM and leftmost reveal behavior retained. Selection recency survives scans and history transfers. Library reopening uses catalog position as authoritative, legacy fingerprint fallback for older non-reset records, and applies a per-load resume override after saving the previous item, including stopped/reused queue entries. Pending target survives loadedmetadata and native fallback rather than reverting to a zero startup clock. Await pending history writes when reopening the same item. Six resume-selection fixtures and a four-row recency ordering fixture passed, and all three full JavaScript sources syntax-checked. Installed regression verification remains pending; previously overwritten history cannot be reconstructed from source changes. No card size, layout, version or branch changes.

VLC Lua networking API increment (2026-11-29): add per-extension native TCP client/listener, accept, close, send/receive, read/write aliases, poll and event flags, plus stream and memory_stream objects, binary-safe reads, line reads, size, seek and close. HTTP/HTTPS and supported urllib protocols run in the worker, local paths and file URIs supported; network streams incrementally cache read bytes in temporary files for backward seeking. Standard HTTPS certificate validation remains enabled. URL parsing and URI encoding/decoding helpers added. Network payloads bypass renderer JSON and preserve arbitrary byte strings through the Lua C API. No artificial command-count limits, app-wide network listener or changes to the home viewer. Explicit extension TCP listeners use their requested bind address. Exact committed backend blob 415a54d19fe3c1a12179947d4e44daa4ac4ac78d syntax-compiled and tested locally with real loopback HTTP redirect and binary stream reads/seeks, local file URI, memory stream, TCP listener/connect/poll/send/receive/EOF and invalid handle, URI helpers and cleanup. Repeatable backend test docs/tests/vlc-lua-network.py added. Revised Lua-worker integration, actual HTTPS, remote service and third-party extension tests remain outstanding; stream filters, VLC directory/file metadata APIs, full protocol parity and playlist URL ingestion are not implemented by this increment. No version increment or new branch.

VLC Lua event callback increment (2026-11-29): extensions declaring input-listener, playing-listener and meta-listener capabilities receive input_changed(), playing_changed(state) (status_changed fallback), and meta_changed() respectively. Player publishes deduplicated snapshots of queue-item identity, media state, title, duration and available/selected audio/subtitle indicators; native media events and a lightweight periodic comparison cover asynchronous changes. Host serializes callbacks with existing activation/menu/dialog execution, coalescing pending changes of the same type to their latest state while a worker is busy. Stop clears queued callbacks; extensions without a declared capability receive no corresponding events. State values follow a VLC 3-style approximation (0 stopped, 1 opening, 2 buffering, 3 playing, 4 paused, 5 ended, 6 error); actual timing and full VLC event/API equivalence remain to be tested. Twelve fixtures executed the exact committed host event functions with simulated worker messaging, covering subscription routing, deduplication, state changes, serial dispatch, coalescing, unload and stop. Three complete JavaScript syntax checks passed. Updated Python/Lua worker and installed Electron callback delivery not executed here. Sample extension docs/tests/vlc-lua-events.lua added. No new command count limit, version increment or branch. Remaining HTML/image/spinner widgets, multi-file packages, bundled Lua and third-party acceptance remain open.

## 2026-11-29: Development version correction to 1.5.0

The owner directed that accumulated feature development be reflected in the product version, rather than retaining 0.9.4 until VLC parity. The milestones below are a retrospective grouping of development scope, not previously published or independently accepted releases.

| Development milestone | Scope |
| --- | --- |
| 1.0.0 | Standalone player, native decoder integration and core playback |
| 1.1.0 | Cinema library, collections, artwork and viewing history |
| 1.2.0 | Live TV, IPTV, Jellyfin and home-network viewing |
| 1.3.0 | Advanced audio/video, recording, conversion and translation |
| 1.4.0 | Broadcasting, scripting, CLI and remote playback control |
| 1.5.0 | Lua runtime, extension installation, dialogs, networking and playback callbacks |

Version 1.5.0 is the first corrected baseline. It includes the existing source work, not additional feature implementation. Remaining VLC compatibility, portable runtime packaging and installed acceptance remain open; the release gate is unchanged. Future completed feature builds increment minor versions and bug-fix-only builds increment patch versions, with synchronized version sources and matching Git tags.

## 1.6.0 development build (2026-11-29)

Continue Watching and Up Next now have small left/right overlay chevrons that appear only when more cards exist in the indicated direction. Clicking advances to the adjacent card position; mouse-wheel scrolling and shelf track sizes are unchanged. Arrows refresh after scrolling, content changes and resizing; labels are localized in English and Russian. Up Next retains its scroll position on a full redraw when the leading item is unchanged.

VLC Lua dialog API adds HTML/rich-text widgets, local image widgets, and spin icons with finite or continuous animation and animate/stop methods. Images are read by the worker and embedded as image data; relative paths resolve from the installation root. HTML is rendered in an isolated read-only frame, not in the privileged application document. Six arrow-position and seven dialog-model fixtures passed against the actual source, plus three JavaScript syntax checks. Installed visual, Lua worker and Electron dialog tests remain pending. Version 1.6.0 is a feature build, not a verified full parity release. No new branch or changes to other shelf dimensions, server or release acceptance. Git tag remains pending because the connector does not expose tag creation.

## 1.7.0 development build (2026-11-29)

Player header: Library and language selector now share the measured Choose folder button width and height, the same 8px gap, and the same 14px inset from the right panel border. The existing ResizeObserver updates sizing as the sidebar changes. Library stays red, language white; no changes to menu appearance, library card sizing or shelf navigation.

VLC Lua compatibility: add documented config.datadir(), userdatadir(), homedir(), configdir(), cachedir() and datadir_list(name) directory lookups. The native worker uses the installed root, user's home and app-owned persistent lua-data, lua-config and lua-cache subdirectories of Electron userData; these are created on demand. This does not implement arbitrary VLC config.get/set, multi-file package installation or full extension compatibility. Source committed; installed visual and runtime verification remain pending. No release tag created because tag creation is not exposed by the available GitHub connector.

## 1.8.0 development build (2026-11-29)

Owner-directed pause of VLC parity: preserve the unfinished VLC backlog and resume it later. Active work is the shared foreign add-on manager, beginning with Kodi and legacy Plex.

Tools → DK Add-ons Manager imports Kodi ZIP or unpacked add-on folders (addon.xml) and legacy Plex ZIP or .bundle folders (Contents/Info.plist). It identifies package type, ID, name, version, Kodi author, declared dependencies and entry points. Imported copies and metadata persist in the application user-data directory; listing and removal work without touching the original. Archives remain intact and are not extracted or executed. Duplicate IDs are rejected rather than silently overwritten; path traversal, duplicate paths and symbolic links are rejected during inspection. The native chooser and existing player IPC are used; no new third-party Python dependency or network service. The separate VLC manager remains available.

This is the package-management foundation, not executable Kodi/Plex compatibility. Next: implement Kodi Python plugin API, directory browsing and media playback handoff, then Plex legacy Python framework adapter and media routes. Repository catalogs, dependency resolution, updates, unified VLC manager and installed acceptance are pending. Both complete modified JavaScript files passed syntax checks. Python package operations and installed Electron UI are not yet verified. No Git tag created (connector lacks tag creation).

## 1.9.0 development build (2026-11-29)

Both Continue Watching and Up Next arrows use card offsets relative to the first card in unzoomed CSS scroll coordinates instead of zoomed bounding rectangles. Next/previous clicks target adjacent whole-card starts and clamp at shelf ends. Existing card dimensions, arrows, wheel scrolling and recency remain unchanged. Seven target fixtures and complete library JavaScript syntax validation passed; installed zoomed UI acceptance pending.

Kodi Python compatibility increment: Tools → DK Add-ons Manager → Open on installed Python plugin-source add-ons executes the declared entry point in a separate Python process with basic xbmc, xbmcgui.ListItem, xbmcplugin directory/resolved URL, xbmcaddon metadata/settings and xbmcvfs APIs. Local package extraction is temporary, persistent settings are per package, same-add-on plugin routes can be browsed with Back, and HTTP/HTTPS results use the existing network playback bridge. The worker runs with the current OS user's access, not a security sandbox; use trusted packages. This is an initial API subset, not full Kodi compatibility. External dependencies, dialogs, header-bearing playback URLs, DRM/inputstream, repositories, broad settings and third-party tests remain open. Legacy Plex package import remains available; its execution adapter is still pending. VLC work remains paused. Full modified JavaScript syntax checks passed; Python worker execution and installed UI/media tests remain unverified. No tag published through the available connector.

## 1.10.0 development build (2026-11-29)

Legacy Plex compatibility: the DK Add-ons Manager now offers Open on installed Plex bundles. The initial Python 3 channel adapter loads Contents/Code/__init__.py in a separate worker, invokes Start and a registered channel handler or MainMenu/Main, handles decorated routes and serializable Callback arguments, normalizes ObjectContainer, DirectoryObject, VideoClipObject, MediaObject and PartObject results, and passes compatible HTTP/HTTPS media to the existing player. Basic HTTP, JSON, XML, logging, persistent Dict storage (explicit Save), default preferences and bundled library import paths are provided. This is an initial channel framework subset, not a complete Plex runtime. Python 2-only bundles, metadata agents, interactive preferences, complex media resolution, full framework APIs and external service compatibility remain open.

Kodi compatibility: read declared settings defaults from resources/settings.xml, support typed Boolean/integer/number/string settings access and persistence, and provide basic Monitor and notification constants. External module dependencies, repository browsing and broader Kodi API support remain pending.

Both modified JavaScript files passed complete source syntax checks. Embedded Python execution, actual third-party add-ons and installed playback remain unverified. Both compatibility workers execute trusted add-on code with the user's OS access; they are not security sandboxes. VLC remains paused; no card or player layout changes. No tag published through the available connector.

## 1.11.0 development build (2026-11-29)

Library navigation now includes Studio, Add-ons, Skins and Maintenance, retaining the existing Player, Live TV, Server and Settings controls. Add-ons opens the existing Kodi/Plex manager via the native Player bridge. Maintenance links existing folder, scan, metadata refresh, trash and server diagnostics actions. Skins identifies the current default appearance and documents adaptive compatibility goals; importing or applying third-party skins is not yet implemented.

DK Studio provides five separate workspaces: Video Studio, Audio Studio, Disc Studio, Cover Designer and Restoration Studio. Local project records support creation, selection, naming, notes, deletion, JSON import/export, source-reference lists with ordering and track categories, and persistent settings. Source references currently store filenames and byte sizes, not durable media access handles. Disc Studio estimates raw capacity for CD, DVD, dual-layer DVD and Blu-ray. Cover Designer creates a customizable 129 × 183 mm vector front-cover preview with title, subtitle and colours and downloadable SVG. Video/audio/disc/restoration shortcuts reuse existing native tools and shared settings. This is substantial workspace scaffolding, not completed timeline rendering, waveform editing, optical authoring/burning or AI restoration.

Next Studio work: durable project media handles, timeline/clip model, preview and FFmpeg render pipeline; audio waveform and multitrack mixing; optical disc creation and verification; full cover layouts and artwork; restoration processing. Adaptive skins must preserve access to DK-specific controls. Existing Kodi/Plex and paused VLC work retained.

Three complete modified JavaScript files passed syntax validation. Installed layout, project persistence, export and native handoffs have not yet been tested. No new dependency or branch. No tag published through the available connector.

## 1.11.1 development build (2026-11-29)

Extend existing Maglite button sound to trusted primary clicks and touch-generated clicks on the video surface, including empty screen and canvas. Use the existing sound asset, volume, setting and debounce; no extra touch listener, no change to playback or fullscreen behavior. Exclude interactive controls and dialogs from surface fallback. Existing button and keyboard feedback remains unchanged. Source syntax checked; installed mouse/touch audio acceptance pending.

## 1.12.0 development build (2026-11-29)

Owner-directed interface corrections: rename the red Player Library shortcut to Home (house icon, Russian Главная); add a white Server shortcut alongside Forget folder in the two-column folder action grid, opening Home Settings → Server through the existing native page switch; move the Home Server shortcut and its status lamp from the sidebar to immediately beside the language selector, matching its 120 × 46 pixel zoom-adjusted dimensions. Remove Maintenance from the sidebar; place scan, metadata refresh and trash management in Settings → Maintenance, retain folder management under Library and diagnostics under Server. Future backup, duplicates and file repair remain planned.

Standalone Library and Player HTML dialogs share mouse/touch title-area dragging, saved positions, double-click reset and viewport clamping. Dialogs without a heading have a drag grip. Library Settings is a movable floating window; button-anchored player settings and dropdown menus remain anchored. Native OS file choosers use OS window behavior. Existing player controls and tricolour artwork retained.

Owner product direction: Kinehall is the unified free media suite, with separate creation workspaces and future filmmaker-grade editing, compositing, colour grading, 3D and CGI tooling. Preserve offline-first usage, no subscriptions/premium tier, and the existing license. Keep this as a development objective, not a claim of professional pipeline readiness.

Full modified JavaScript source syntax checks passed. Installed mouse/touch dragging, viewport behavior, button geometry, IPC handoff and localization remain to be tested on Ubuntu. No tag published through available connector.

## 1.13.0 development build (2026-11-29)

Owner UI corrections: separate Player from media navigation with a horizontal divider, and Studio/Add-ons/Skins from Player with a second matching divider; retain the Settings divider. Shared foreign add-on manager opens as a centered top-layer modal on Home or Player, rather than switching from Home to the Player to browse/install. Only selecting playable media from Home requests the existing network grant and switches to Player; add-on media is not marked as live TV. Both pages share the same catalog and manager implementation.

Floating HTML dialogs gain mouse/touch outside-click dismissal. Require both down and up outside the dialog with little movement; dragging does not dismiss. Use native requestClose/cancel handling to respect existing in-progress operation guards and cleanup. Existing anchored dropdowns retain their behavior. Non-modal dialog stacking is raised; modal Add-ons is above the video surface. Native OS dialogs are outside this change.

VLC parity resumed at owner direction, preserving Studio, Kodi and Plex backlogs. Next Lua API increment provides vlc.io.readdir, stat (type/size/mode/ownership/timestamps/inode/device/link count), mkdir, unlink and rename using the local Python worker and current OS user's permissions. No added dependency or new sandbox claim. This is an initial filesystem API subset; full VLC compatibility, actual Lua runtime and installed tests remain outstanding.

Four modified JavaScript sources passed syntax checks. Installed mouse/touch dismissal, modal layering, add-on handoff and Lua filesystem runtime verification remain pending. No Git tag published through the available connector.

## 1.13.1 development build (2026-11-29)

Settings buttons on both Home and Player use the approved white faceted artwork and dark text. Player Server shortcut beside Forget folder now includes a live status lamp using the same state colours as Home, reading the existing native Jellyfin status endpoint on startup, visibility changes and every three seconds while visible. Green for ready/scanning, red for off/unavailable, pale for transitions, grey for unknown/external. Preserve button sizes, placement and Server Settings handoff. No server lifecycle changes. Player and host JavaScript syntax checks passed; installed visual and live-status verification pending.

## 1.14.0 development build (2026-11-29)

End-of-playback recommendations: after a confirmed local video completion with no next queued item and no active repeat, consult the current local library and existing collection membership. Movies suggest the next local collection film by year and cached release date, or the earliest unwatched film after the last film, then a different library movie (prefer unwatched). TV suggests the next locally available episode, including across seasons, then a randomly selected different series with its earliest unwatched episode or first available episode if watched. Exclude unavailable, hidden, archived and sample files, and avoid duplicate film identities. Show cached artwork when available, title, episode information, cached description or prompt and a 30-second progress countdown. Play only on explicit acceptance using existing library playback and queue handling; ignore, dismiss, outside click or Escape closes without starting media. Manual queued items and existing repeat/continuous-audio behavior remain unchanged. Collection membership is refreshed from local storage and rebuilt from local entries. Same-year release order without cached date uses title as a deterministic fallback. No online lookup required. Seven synthetic selection fixtures passed; installed end-of-playback, artwork, timing and queue integration still require verification.

Move Home and Player Server status lights after the word Server, preserving existing live status and button geometry.

VLC Lua strings API slice: resolve_xml_special_chars, convert_xml_special_chars and from_charset, including named XML entities, numeric references and binary input for character-set decoding. Actual embedded Python/Lua runtime tests remain pending. Four JavaScript source syntax checks passed. No tag published through available connector.

## 1.15.0 development build (2026-11-29)

Owner-directed priority: universal native video format coverage beyond VLC; keep extension infrastructure as a bridge for features not yet native, rather than the main development focus.

First historical format increment: Autodesk Animator FLI and FLC animation. Accept .fli/.flc through existing Add Files, folder ingestion and Library classification; native discovery recognizes valid FLIC headers and permits small classic animations below the existing 1 MiB threshold. Existing Automatic playback probes the source video codec and routes non-browser FLIC video through bundled FFmpeg. Require the flic decoder and demuxer in future verified codec payloads. No additional end-user dependencies or UI changes. Existing installed codec binaries remain unchanged by the standard updater; FLIC must be present in that payload for playback.

Five complete JavaScript syntax checks and filename classification checks passed. A generated three-frame palette-based FLC sample was probed and decoded/transcoded by this environment's system FFmpeg to VP9 WebM; FFprobe confirmed all three decoded output frames. This validates a representative codec path, not installed Kinehall playback, the existing installed decoder inventory, or every FLI/FLC variant. Installed acceptance remains pending. No tag published through available connector.
