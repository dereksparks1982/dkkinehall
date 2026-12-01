# DK Kinehall

**Every era. Every format. One player.**

DK Kinehall is a free, offline-first media player from **DK Softworks**, with an integrated personal cinema and television library.

![DK Kinehall screenshot](assets/images/Screenshot%20From%202026-11-30%2002-36-45.png)

![DK Kinehall interface screenshot](assets/images/Screenshot%20From%202026-11-30%2002-41-33.png)

## Features

- Play local movies, TV shows and music in a wide range of formats; ongoing universal format work including professional cinema, numbered image sequences, vintage games, scientific footage, archival codecs, legacy camera and surveillance formats, discontinued editing and screen capture codecs, historical game cinematics and elementary video streams.
- Browse your library with artwork, collections, Continue Watching and Up Next; open movie and episode information before playing or adding to the queue. The standalone Movies and TV Shows pages use a Netflix-style single browsing-filter row (no duplicated **All categories** or **Clear Filters** panel), with a small library-title count beside the top Movies/TV Shows heading. The redundant second collection title and its count are hidden while **+ Add Folder** remains in the collection action row; the original legacy collection controls are preserved for non-cinema views.
- Use the muted Imperial Cinema button palette and dismiss standalone menus using their close control or an outside click.
- Browse built-in U.S. and Free-TV public channel directories without entering M3U addresses, select a state/territory, or use World TV, Antenna TV, Saved Channels and My Channels. Reception and stream availability vary.
- **Drive-aware folders (source build):** Each standalone Movies/TV view now offers a contextual **+ Add Folder** control reusing the original category-specific picker, then performs the initial scan. Mounted-source checks at launch, focus and six-second intervals hide disconnected-drive items across library views, leaving saved metadata, artwork and resume positions untouched. Connected sources reappear without a destructive rescan. Actual Ubuntu drive-unplug acceptance is pending.
- Customize playback with subtitles, audio and picture controls, chapter navigation and up to 200% volume. Playback Settings now includes a remembered **Preserve voice pitch** option for speed changes, when the playback engine supports it. Picture Settings now includes 90°/180°/270° rotation, horizontal and vertical flips, and a separate reset, alongside the existing zoom, crop and aspect controls. The original Player **Media Information** dialog includes live playback statistics for local files and network streams: buffers, video-frame counters where exposed, observed frame rate, playback stalls, and available stream bandwidth.
- Convert, trim, join and record media using integrated tools. The standalone converter offers historical and professional codec presets, including an original Autodesk FLI/FLC encoder, 10-bit archival presets and professional MPEG-2 MXF, DV, ProRes and DNxHR exports, when its bundled runtime supports them; universal bidirectional compatibility is an ongoing development goal.
- Inspect broadcast and archival recordings with local codec, timecode, colour and track diagnostics, plus newly added VideoLAN-backed SCTE-35 cue detection for 188-byte MPEG-TS recordings, and export a JSON report; preserve or set verified starting SMPTE timecode in supported MOV/MXF exports and convert professional multichannel audio to 16/24-bit PCM at 48 kHz, including separate mono tracks.
- Stream media to compatible devices on your home network; Server Settings is accessible from the Studio menu, with Library Management, Maintenance and the Diagnostic Centre grouped together; its white Start/Stop Server button includes the status lamp.
- English interface during active development. Other interface languages are deferred; existing translation sources are preserved. Media languages and subtitles are unaffected.

No mandatory account, subscription or internet connection for local playback. Online metadata and internet TV are optional.

**Discover:** IMDb and Wikipedia links appear on movie/TV information cards and Discovery suggestions. An IMDb title ID opens its direct page when known; unknown matches and Wikipedia open searches, not guessed title pages. The Home Discovery card shows six mainstream streaming-provider links by default (Disney+, Paramount+, Netflix, Prime Video, Hulu and Tubi); more providers appear when selected through Add service. The same always-visible source list includes Internet Archive, Library of Congress and applicable community index searches alongside streaming services, with no separate or collapsed **Other sources** section. 1337x is removed due to advertising/quality complaints; no unverified Demonoid mirror is added. These are links, not six verified offers. The existing Home banner rotates through owned movies, outside movies and outside TV series with the labels **Discover: Your Library** and **Discover: Outside Suggestion**. A dedicated title-identity matcher prevents owned shows (including partially collected series) from being recommended as unowned while allowing distinct movie remakes with different release years. Unicode titles are supported. Streaming-service preferences are saved locally, with Disney+ initially selected. A single **My services** control and one **Add service** control manage additional provider links; selected providers appear first. Provider and external-index buttons show site names only, without `· Search`, in one **Where to Watch** area; a search link is **not** a verified title availability claim. Actual title-level provider availability and deep links still need an authorized catalog source. [Design specification](docs/FEATURED_DISCOVERY_SPEC.md) · [Implementation roadmap](docs/FEATURED_DISCOVERY_ROADMAP.md).

**Discover outside-catalog repair (2026-11-30):** The standalone metadata bridge now follows Cinemeta's documented 307 redirect from `v3-cinemeta.strem.io` to its exact matching catalog path at `cinemeta-catalogs.strem.io` for movie and series catalogs. Previously, JSON redirects were rejected and the Home banner silently reverted to owned movies. Unavailable outside catalogs now show a retryable status inside the existing Home banner. The installer checks for the Discover identity helper. Deterministic redirect and rejection tests: `node desktop/tests/discover-catalog-redirect.cjs`. **Update the existing installed app** to receive the repaired desktop bridge; committing the change to `main` alone does not change the local installation.

**VLC parity:** External subtitle import includes SBV, TTML/DFXP/IMSC text and synchronized LRC lyrics (with timestamp and offset handling). The Player subtitle picker now lists these formats. Run `node desktop/tests/discover-caption-reliability.cjs` for deterministic identity and caption regression checks. These updates are committed directly to `main`; installation testing remains necessary.

**Future DK Studio editor:** a professional, non-destructive multitrack timeline with customizable dockable panels is planned after VLC parity, using compatible open-source components where beneficial. This is a roadmap, not a finished video editor. [Editor blueprint](docs/STUDIO_EDITOR_BLUEPRINT.md).

**VLC-style Gradient / Edge Effects (source build):** The existing **Player → Picture Enhancements** section now has a single **Gradient / edge effect** selector (Off, Edge contours, Gradient black-on-white, Cartoon ink) and a related **Edge intensity** slider. Off is the default and adds no processing to the video; Reset Picture, picture presets and existing per-video/per-series settings handle these controls alongside other picture effects. New helper: `docs/video-gradient-edges.js`; test: `node desktop/tests/vlc-picture-gradient.cjs`. This is an SVG luminance edge/outline approximation, **not** VLC's native Gradient/Hough filter or an exported-video change. Surface/Ubuntu visual acceptance is pending.

**VLC-style SDP session import (source build, 2026-12-01):** The original Network media dialog includes **Open SDP session file**, reusing the existing SAP announcement parser and RTP datagram proxy. It imports bounded local SDP session descriptions for one IPv4 multicast RTP/MPEG-TS program (static payload 33), with no reconfiguration of playback/queue or network permission model. Unsupported/complex SDP formats are rejected rather than pretending they are playable. This is the next additive step toward VLC network compatibility, not full RFC SDP/RTCP/IPv6 support. Source checks: `node desktop/tests/vlc-sdp-import.cjs`. Installed network acceptance deferred.
**VLC-style External Audio (source build, 2026-12-01):** The original Player → Audio settings now offers **Load external audio** / **Use original audio**, using a selected local audio file as a separate, synchronized playback track. Pause/play, seek and rate changes follow the existing video clock, with bounded drift correction, per-video signed audio offsets, original soundtrack muting and restoration, existing volume (up to 200% where Web Audio is supported), and remembered output device routing. The file grant is session-only and is released on file change/stop. Supported audio formats depend on the installed Chromium audio decoder; this does not yet import VideoLAN's binary audio-slave engine or support every external codec. The original player, native FFmpeg path, MKV decoder, digital audio path and media files remain untouched. Source checks: `node desktop/tests/vlc-external-audio.cjs`. Real hardware/format acceptance is deferred.
**VLC-style Film Grain (source build, 2026-12-01):** A new **Film grain 0–100%** slider has been added inside the existing Player → Picture Enhancements group, next to Sharpness, Posterize and Gradient/Edge. **0% is Off** and bypasses the new filter completely. The optional SVG turbulence/monochrome/soft-light chain adds a static playback-only texture while leaving the source video, subtitle overlay, queue, codecs, export path and normal picture settings untouched. Default, per-video, per-series, Reset Picture and custom presets use the same original Picture settings model. This is an original display-only analogue of VLC's Grain video filter, not imported VLC code or a claim of full native effect parity; live Ubuntu video/GPU acceptance remains pending. Test: `node desktop/tests/vlc-picture-grain.cjs`.
**VLC-style Posterize (source build):** The existing Player → Picture Enhancements adjustments now include a **Posterize color levels** slider. **0 is Off**, while 2–256 discrete levels reduce colors per RGB channel on the displayed video. The standard picture reset, named presets, personal presets, per-video and per-series overrides all use the original Picture Enhancements machinery. The new helper `docs/video-posterize.js` supplies an SVG component-transfer filter, not a new decoder, transcode step, menu or video export. The effect applies only to the displayed video. Test: `node desktop/tests/vlc-picture-posterize.cjs`; local Ubuntu display and native compatibility acceptance are still pending.

**VLC-style Room Spatializer (source build):** Added an optional **Room spatializer** checkbox and five related adjustments (**Room size, Room width, Wet, Dry, Damping**) directly beside the existing Audio Enhancements, Bass/Treble, Stereo Balance and Stereo Width controls. Off is the default, with a true no-node bypass. The supported decoded-PCM path uses a bounded two-channel delay/filtered-feedback room approximation with live controls; it is **not VLC's Freeverb filter** or a replacement for the codec backend. Enabling can downmix surround to stereo; separate native/MKV outputs and digital HDMI passthrough remain unchanged. Reset Audio Enhancements disables this effect. Source regression: `node desktop/tests/vlc-room-spatializer.cjs`. Installed listening and GUI acceptance remain pending.

**VLC-style Stereo Widener (source build):** In the same **Audio enhancements** adjustment group as Bass, Treble, and Stereo Balance, a new **Stereo width 0–100%** slider adds optional short-delay opposite-channel mixing. **Off (0%)** is the default and preserves the original PCM/5.1/7.1 route with no new processing nodes. The effect is not a verbatim VideoLAN filter: only supported decoded Web Audio PCM is modified; independent MKV/audio decoders and compressed HDMI passthrough may bypass it. Selecting a nonzero value can downmix multi-channel audio to stereo. Reset Audio enhancements returns this slider to Off. New helper: `docs/stereo-widener.js`; regression: `node desktop/tests/vlc-stereo-widener.cjs`. Real speaker tests and output-path checks on Ubuntu remain pending.

## VLC stereo channel modes (source build, 2026-11-30)

Player → Audio settings now uses **one Output and channel mode selector** for Automatic, Headphones, Stereo speakers, Surround, Mono, Left, Right, and Reverse Stereo. The old separate Stereo channel mode selector has been removed to keep related options together. Automatic and other unmodified layout choices retain the existing audio path, device routing, 0–200% gain, EQ, audio delay, recording, and player. The new `docs/audio-channel-mode.js` creates a separate channel matrix only when a non-original mode is selected. This is an audio output option, not a second audio decoder. Compressed HDMI bitstream passthrough and independent MKV/native audio output paths may bypass the PCM matrix; these still require dedicated parity work. The current choice is saved locally. Actual speaker-channel verification and all output backends require installed Ubuntu acceptance. Regression: `node desktop/tests/vlc-stereo-mode.cjs`.

## Sequential TV autoplay and viewer check-in (2026-11-30)

**Source-built on `main`; the installed Ubuntu application still needs its normal updater.** After an owned TV episode reaches confirmed end-of-file, Kinehall checks the existing library for the next available episode of that same series, including when nothing is manually queued. That episode now **automatically starts after a 10-second Up Next countdown** rather than disappearing after the old 30-second recommendation timer. Manually queued sequential TV episodes use the same 10-second countdown. Existing movie recommendations and unrelated-show suggestions keep their separate manual recommendation behavior; non-TV queued media keep their original transition behavior.

A **session-only 10-episode automatic handoff counter** prompts **“Are you still watching?”** after the tenth automatic next-episode start, during playback of the eleventh episode in that run. The prompt counts down 30 seconds while the episode plays. **Yes, keep watching** dismisses it and resets the cycle; **Stop now** or no reply invokes Kinehall's existing Stop control, preserving local-library resume behavior. Manually starting the next episode resets the automatic counter. The new helper `docs/episode-continuity.js` tracks same-series sequential episodes without changing the original file/codec/queue systems. The existing Player only has targeted glue for the two Up Next paths and the check-in overlay. Regression coverage: `node desktop/tests/episode-continuity.cjs`.

Checked: JavaScript syntax for the modified player and helper, ten-episode counter behavior in a JS runtime, source wiring and ten-/thirty-second invariants. Not yet accepted: actual Surface/Ubuntu decoding, offline library access, seamless video navigation, check-in visibility during native playback, persistence of watched position after Stop.

## VLC-style sleep timer extension (2026-11-30)

**Added without replacing any existing player, decoder, queue or recorder components.** Player → Playback settings → Sleep timer includes 5/10/15/30/45/60/90/120-minute choices, Start, a visible countdown and Cancel. When the timer expires, it uses the original Play/Pause control to pause playback and preserve the current position. It does **not** shut down the computer, end the app, alter the playlist, or persist its countdown after closing Kinehall. This is an optional convenience capability similar to VLC sleep-timer extensions, not a claim about a stock VLC desktop timer.

Separate sources: `docs/sleep-timer.js` and `docs/sleep-timer.css`; `docs/index.html` only loads these resources after the original player. Test: `node desktop/tests/sleep-timer.cjs`. Source inspection was performed, but actual installed/native playback acceptance remains pending.

## Transport icon direction correction (2026-11-30)

The owner's requested transport glyphs now show the **Play triangle while playback is running** and the **Pause symbol while playback is paused or stopped**, for the standalone icon layout and text fallback. This changes only displayed glyphs. Clicking retains the original play/pause action, accessible action labels, and red-while-playing/white-while-paused state colors. Regression guard: `node desktop/tests/player-icon-direction.cjs`. Installed acceptance is pending the normal update.

## State-colored playback controls (2026-11-30)

The existing Player button colors now reflect their actual states without replacing any player or audio logic. **Play/Pause** is white while paused or stopped and red while playing. **Volume** is white when sound is enabled and red when muted (including zero volume). The existing player JS maintains the state classes and the original muted Imperial Cinema styling applies in all states. Recording remains the corrected red square button. Source checks: `node desktop/tests/player-state-colors.cjs`; installed appearance acceptance remains pending until the existing installation is updated.

## VLC gap-fill continuation and Record button correction (2026-11-30)

The rejected VideoLAN replacement remains rolled back: original Kinehall ATSC, codec, tuner, playback and recording systems stay in place. The additional SCTE-35 read-only MPEG-TS cue inspector remains a separate native utility used only by existing Broadcast Diagnostics, with optional native packaging. Compilation on the actual installation and real recording acceptance are still pending.

The existing Player **REC** button remains between Next and Volume. Its desktop styling now uses the exact shared `--dk-control-size` square geometry of the transport controls, with red background in idle/disabled states and brighter red while recording. No recorder logic, source capture, server, queue, or playback engines were replaced. Source-level regression checks are in `desktop/tests/record-control-layout.cjs`. The updated installed app needs a standard update to show the CSS correction.

## VLC media statistics (2026-11-30)

Player → right-click video → **Media information** now shows a live-updating **Playback statistics** section inside the existing dialog. It reports actual HTMLMediaElement state, current buffer, decoded/presented-frame counters and drops where available, observed output FPS, and streaming bandwidth when the native bridge exposes it. Unsupported values say *Not reported*, never a made-up rate. Counters reset for the next media item; the refresh timer stops when the dialog closes. This extends the existing network-stream overlay rather than duplicating it. Regression file: `desktop/tests/playback-statistics.cjs`. The code is committed to the existing `main` branch; physical playback acceptance on Ubuntu has not been measured.

## Large Live TV source build (2026-11-30)

The following source changes are committed to the existing `main` branch. **The local installation has not yet been updated, and this is not a newly accepted tagged release.**

- **Local programme guide:** The classic blue-and-gold grid now uses a station-filtered, streamed XMLTV downloader for large feeds, with multiple free U.S. local sources and a Wichita callsign mapping only when the scanned lineup establishes Wichita. Over-the-air PSIP remains a separate source. Missing programme events remain explicitly unknown.
- **IPTV:** M3U `#EXTVLCOPT:http-user-agent` and `http-referrer` settings are passed to the originating HTTP/HLS stream, and common HLS `#EXT-X-DEFINE` variables are expanded. HTTP responsiveness is labeled as unverified playback rather than signal confirmation. Offline, DRM-protected, geo-limited or otherwise unsupported streams are not automatically playable.
- **Recording:** A red **REC** button appears between Next and Volume. While watching antenna TV, it records the currently playing MPEG transport stream directly to a `.ts` file without a second tuner or video re-encoding. For IPTV and ordinary video, the Player Video option records the decoded video element and available audio in WebM, without desktop, pointer, seek bar or other Kinehall controls. Files are saved in the Videos/Recordings folder.
- **Acceptance:** JavaScript syntax checks and synthetic streaming XMLTV extraction checks passed. A deterministic Node test script is in `desktop/tests/live-tv-reliability.cjs`. Real programme data, IPTV picture/audio, recording duration and final files still need on-device acceptance testing. The local updater has **not** been run.

## Permanent shelf ordering (2026-11-30)

**Newest first, always:** New Continue Watching cards appear at the far left, and a fresh Up Next recommendation appears at the far left of its Library shelf. Older cards shift right. Both shelves retain their insertion order across metadata/progress refreshes and application restarts; restarting an older video moves it to the front of Continue Watching. The Player's newly queued files and streams are placed immediately after the current video without interrupting playback; batch imports retain their own playlist order. The standalone UI scrolls to the left when a new leading card appears. The ordering invariant is covered by `node desktop/tests/history-shelf-order.cjs`. Source changes are committed directly to `main`; local installation acceptance remains pending.

## Get DK Kinehall

**Current version: 1.30.0**

The Live TV page has built-in U.S. and Free-TV channel lists, cached listings, twelve-hour refresh, and state selection. **New for 1.30.0:** Antenna TV → Scan Antenna and Watch Live now connect saved ATSC 1.0 channels to a local DVB transport-stream helper and the original Kinehall player. The updated helper uses the scanned channel's saved frequency/program number and forwards video/audio packets for native decoding. One USB tuner can play one tuned broadcast frequency at a time. The development updater rebuilds the helper; older scan-only binaries are not accepted for live playback. **The user has confirmed antenna video playback; full codec and guide acceptance is still pending.** Antenna TV direct stream recording is now source-built; scheduled DVR, timeshift and recording reliability remain unfinished.

**Live TV development (2026-11-30):** The user confirmed actual antenna reception on the Hauppauge WinTV-HVR-955Q, including KSNW-DT. The standalone Live TV page now offers a classic blue-and-gold time grid with channel numbers, half-hour programme slots, station artwork and an optional Channel Cards view. Wichita callsign and subchannel artwork maps to the original DK Media Plus logo collection. While viewing an antenna channel, the app can harvest PSIP guide data from the tuned multiplex without interrupting playback, and it reloads saved guide listings on reopening Live TV. Optional U.S. XMLTV may fill gaps. Previous and Next navigate scanned antenna channels numerically, wrapping at the ends. **Guide coverage, new UI and channel navigation still require installed acceptance testing.**

For accessible VIDEO_TS DVD folders, the original disc dialog now has a **keyboard and mouse menu-program browser**: browse authored menu groups with Up/Down, their programs with Left/Right, and preview the selection with Enter. It preserves the original title return route and the existing decoder. Original on-screen DVD button activation and Blu-ray HDMV/BD-J menus are still unfinished.

Blu-ray discs and accessible disc images now offer native **playlist, starting chapter and camera angle** selection through the existing bundled FFmpeg/libbluray playback path. Original interactive disc menus remain unfinished and are not claimed as complete.

The Player’s **Studio** menu now opens the same five DK Studio workspaces as Library Home, with video/audio/disc/restoration tools routed to the existing Player commands. Media, Playback and Settings hold their own non-editing options. DK Studio and other dialogs reuse one dismiss × instead of showing duplicate Close and × buttons.

Optional global desktop media keys are now available under Player Hotkeys. When enabled, Play/Pause, Stop, Previous and Next continue to control Kinehall even while another application has focus; desktop registration failures are reported without taking over unrelated shortcuts.

Audio CD playback and ripping now read offline CD-Text album, artist and track information directly through libcdio, with numbered fallback labels and descriptive tagged rip filenames.

Original Kinehall playback restored. ASS/SSA authored styling is now available through the existing subtitle controls when the included FFmpeg build supplies libass; existing plain-text subtitle import remains available.

Added legacy MicroDVD, SubViewer, SAMI and MPL2 text subtitle import; subtitle timing-speed correction; more assignable Player shortcuts; and customizable Library shortcuts.

Audio synchronization now includes signed offsets, native audio advance, separately decoded MKV audio timing and compressed digital clock adjustment. Physical output and media-specific behavior will be evaluated during normal use.

Text subtitle appearance and vertical placement controls, legacy file encoding selection and external ASS/SSA plain-dialogue import are also included. Full ASS typesetting, animation and bitmap styling remain separate work.

Development maintenance (2026-11-30): consolidated duplicate outside-click dismissal into one shared controller, preserved primary-pointer, drag and cancel guards, and corrected the chapter trigger. Five simulated dismissal checks and syntax checks passed; installed GUI acceptance remains pending. This is a source maintenance slice, not a new VLC feature or packaged release.

- [Standalone Linux edition and update instructions](docs/PORTABLE_LINUX.md)
- [Try the Web App](https://dereksparks1982.github.io/dkkinehall/) (limited compared with the standalone edition)

The standalone edition is under active development. Some advanced features depend on installed codec and hardware support.

## Project information

- [Roadmap and development status](docs/ROADMAP.md)
- [Whole-project source and acceptance audit](docs/PROJECT_AUDIT_2026-11-30.md)
- [Universal video format roadmap](docs/UNIVERSAL_FORMAT_ROADMAP.md)
- [Universal media converter roadmap](docs/UNIVERSAL_CONVERTER_ROADMAP.md)
- [Development history](docs/DEVELOPMENT_HISTORY.md)
- [Contact DK Softworks](CONTACT.md)
- [Third-party credits](THIRD_PARTY_NOTICES.md)

## License

Free for personal and business use. DK Softworks' original software may not be sold or repackaged for distribution without permission. See the [license](LICENSE) for full terms.
