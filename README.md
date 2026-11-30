# DK Kinehall

**Every era. Every format. One player.**

DK Kinehall is a free, offline-first media player from **DK Softworks**, with an integrated personal cinema and television library.

![DK Kinehall screenshot](assets/images/Screenshot%20From%202026-11-30%2002-36-45.png)

![DK Kinehall interface screenshot](assets/images/Screenshot%20From%202026-11-30%2002-41-33.png)

## Features

- Play local movies, TV shows and music in a wide range of formats; ongoing universal format work including professional cinema, numbered image sequences, vintage games, scientific footage, archival codecs, legacy camera and surveillance formats, discontinued editing and screen capture codecs, historical game cinematics and elementary video streams.
- Browse your library with artwork, collections, Continue Watching and Up Next; open movie and episode information before playing or adding to the queue.
- Use the muted Imperial Cinema button palette and dismiss standalone menus using their close control or an outside click.
- Browse built-in U.S. and Free-TV public channel directories without entering M3U addresses, select a state/territory, or use World TV, Antenna TV, Saved Channels and My Channels. Reception and stream availability vary.
- Customize playback with subtitles, audio and picture controls, chapter navigation and up to 200% volume.
- Convert, trim, join and record media using integrated tools. The standalone converter offers historical and professional codec presets, including an original Autodesk FLI/FLC encoder, 10-bit archival presets and professional MPEG-2 MXF, DV, ProRes and DNxHR exports, when its bundled runtime supports them; universal bidirectional compatibility is an ongoing development goal.
- Inspect broadcast and archival recordings with local codec, timecode, colour and track diagnostics and export a JSON report; preserve or set verified starting SMPTE timecode in supported MOV/MXF exports and convert professional multichannel audio to 16/24-bit PCM at 48 kHz, including separate mono tracks.
- Stream media to compatible devices on your home network; Server Settings is accessible from the Studio menu, with Library Management, Maintenance and the Diagnostic Centre grouped together; its white Start/Stop Server button includes the status lamp.
- English interface during active development. Other interface languages are deferred; existing translation sources are preserved. Media languages and subtitles are unaffected.

No mandatory account, subscription or internet connection for local playback. Online metadata and internet TV are optional.

**Future DK Studio editor:** a professional, non-destructive multitrack timeline with customizable dockable panels is planned after VLC parity, using compatible open-source components where beneficial. This is a roadmap, not a finished video editor. [Editor blueprint](docs/STUDIO_EDITOR_BLUEPRINT.md).

## Get DK Kinehall

**Development version: 1.30.0**

The Live TV page has built-in U.S. and Free-TV channel lists, cached listings, twelve-hour refresh, and state selection. **New for 1.30.0:** Antenna TV → Scan Antenna and Watch Live now connect saved ATSC 1.0 channels to a local DVB transport-stream helper and the original Kinehall player. The updated helper uses the scanned channel's saved frequency/program number and forwards video/audio packets for native decoding. One USB tuner can play one tuned broadcast frequency at a time. The development updater rebuilds the helper; older scan-only binaries are not accepted for live playback. **Source implemented, physical Hauppauge reception and MPEG-2/AC-3 audio still unverified.** Antenna TV DVR recording remains a separate unfinished item.

**Antenna test-readiness source update (2026-11-30):** Opening Antenna TV now reloads previously scanned stations automatically when the Hauppauge is accessible. Scan/guide failures show the native helper detail, and tuning/transport failures are reported in the original Player rather than leaving an unexplained black screen. These changes are not yet verified against the physical tuner; scan, Watch Live and audio/video acceptance remain to be tested locally. No new player or second TV guide was added.

**Live TV artwork/guide improvement (2026-11-30):** Wichita callsigns and subchannels now resolve to the pinned DK Media Plus network BMP artwork when a local callsign-specific image is unavailable, including NBC, PBS, PBS Kids, ABC, FOX and CBS. Saved ATSC channels also attempt optional U.S. XMLTV programme data when the broadcaster cache has no PSIP events. Real guide coverage still requires tuner/metadata validation.\n\n**Classic Live TV Guide (2026-11-30):** The Live TV tab now defaults to a blue-and-gold, early-2000s-style time grid, with station artwork and channel numbers, selectable real programme events spanning thirty-minute clock intervals, details, and Earlier/Now/Later navigation. Channel Cards keeps the previous poster-card layout. When broadcasters or providers supply no data the cells show No guide data rather than invented listings. Visual/hardware acceptance remains pending on the connected Hauppauge.\n\n**Channel surfing from the Player (2026-11-30):** For a scanned antenna channel, Previous and Next now navigate the saved virtual-channel order, with wraparound at either end. The controls remain enabled with one Up Next item; surfing replaces the previously watched antenna queue item. File playback and chapter navigation remain unchanged. Requires testing on the installed Hauppauge.\n\nContinuous music playback now preloads the next compatible local audio file and hands off sound while the original player loads that track. It preserves the previous no-countdown behavior when preloading is unavailable. This is a gap-minimizing source improvement, not a verified sample-accurate gapless guarantee.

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
