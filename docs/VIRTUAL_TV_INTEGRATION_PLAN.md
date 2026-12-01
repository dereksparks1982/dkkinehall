## 1.52.0 Separate My Radio and editable My TV rotations (2026-12-01)

My Radio is now an independent Live TV tab with its own guide, Manage My Radio stations panel, grouped network sections, station creation, drop targets and separate default-station restoration. My TV shows television channels only. Edit Rotation opens a paginated searchable catalogue, with Automatic, Manual and Hybrid modes, include/exclude choices, sequential or shuffle order, and persisted assignments. Right-click Add to My TV Channel works for movies, episodes and entire indexed series; movie detail actions reuse the same context action. Manual additions override genre matching in hybrid/manual mode; automatic exclusions are retained. No original file is modified or removed. Existing active encoder runs are not intentionally interrupted, but guide reconciliation at rotation changes needs installed acceptance. Sequential mode prioritizes explicitly selected IDs in insertion order; drag reordering, media-file drop onto TV rotations, collection/season shortcuts, marathons, radio renaming and custom artwork remain planned. No recordings bundled. Installed UI/playout verification, packaging and tagging remain open.

## 1.51.0 My TV channel and radio expansion (2026-12-01)

All preset channels remain visible with Off Air guide cells when no matching media is indexed; Horror and Westerns were already defined and are restored when missing. Uniform 78px My TV guide rows and larger station names/logos. Forty starter radio and soundtrack slots across GTA Vice City, GTA V/Online, Mafia Definitive Edition and original Mafia; exact exhaustive game station inventories still require verification. Folders under Videos/Stations are created when available or on import; native picker and in-app file-drop import supported local recordings without overwriting. Increased channel safety ceiling to 1024; guide still shows first 250 matching channels. No real commercials inserted. My TV watched tracking only credits encoder-confirmed completion from zero offset with verified duration and continuous decoded playback; partial viewing writes no viewing progress. Completed library cards have a yellow corner. Conservative timing checks can miss full viewing if metadata arrives late or decoder timestamps reset. Installed validation of this behavior remains open. Owner intends to index one external drive at a time to review duplicate media; preserve existing files and folder assignments unless explicitly changed.

---

# DK Kinehall: Virtual TV Networks and IPTV Integration

**Source baseline:** December 1, 2026. Work on **main** only. Priority is DVR/Live TV, not VLC parity. This document is the durable technical plan for future thread transitions.

## 1.44.0 station folder foundation

Implemented source for explicit station creation under Videos/Stations/<network>/<station>, Open Folder for filesystem drag/drop, Add Media picker, Rescan Station, folder-based clock scheduling and audio-only MPEG-TS playout with a plain background. Original recordings remain untouched; duplicate filenames are not overwritten. No inserted advertisements. Actual installed playback is unverified. Direct in-app drag/drop, group numbering and station artwork remain pending.

## Approved My TV commercial-free programming and Radio expansion (2026-12-01)

**Status: planned; documentation only.** Owner reports roughly 35,000 discovered video files. This direction supersedes all earlier My TV advertising proposals.

- No inserted commercials whatsoever: remove commercial sourcing, ad breaks, era-matched ads and advertising placeholders from My TV. Play owned programmes back-to-back. Preserve original content, including fictional adverts, DJs, comedy and talk segments already embedded in authorised game-radio recordings; never insert those as separate ads into other programming.
- Authentic television variety: independent 24-hour clock schedules; rotate across the entire eligible collection without arbitrary title limits; avoid repeats until other suitable titles have aired where practical; alternate series while maintaining per-series episode order; occasional themed blocks and franchise marathons; seasonal Holiday priority; avoid simultaneous duplicate programmes when alternatives exist; accurate Now/Next and EPG; seamless transitions and bounded recovery. Never fill empty channels with unrelated media.
- Universal local Radio engine within My TV, not a separate application: assign folders containing authorised audio or video recordings; Add Radio Folder, Rescan Radio, Radio filter, station management, automatic folder-based station discovery and stable numbering. Support game/station subfolders, multiple recordings per station, continuous clock-based tuning, independent schedules, guide integration, station artwork, optional audio visualisation or vintage radio display, audio-only playback with station identity. Preserve existing Player and all television/custom channels. No bundled copyrighted soundtracks, scraping requirement, internet dependency or subscriptions.
- GTA coverage: every station from every game for which the owner supplies recordings, including GTA III, Vice City, San Andreas, Liberty City Stories, Vice City Stories, IV and expansions, V/Online and other games. Examples: Flash FM, V-Rock, Emotion 98.3, Wave 103, Fever 105, K-DST, K-Rose, Radio X, K-JAH, Los Santos Radio, West Coast Classics, Chatterbox FM, VCPR and WCTR. Examples are not a verified exhaustive station inventory.
- Mafia coverage: Mafia (1930s jazz/swing/big bands), Mafia II (1940s–1950s crooners, rhythm and blues and early rock and roll), Mafia III (1960s soul, blues, Motown and rock). Allow individual in-game stations and soundtrack-based mixes. Use period-inspired original vector station marks, optionally user-supplied artwork.
- Personal radio: music by era, Golden Age Radio (1920s–1930s), Wartime Radio (1940s), Rock 'n' Roll Radio (1950s), Soul & Revolution (1960s), 1980s and early 1990s mixes, vintage BBC/American broadcasts, radio dramas and comedy, all from authorised local recordings.
- Proposed numbering (adjustable, not a hard capacity limit): 1–99 TV presets; 100–149 GTA III; 150–199 Vice City; 200–249 San Andreas; 250–299 Liberty City Stories; 300–349 Vice City Stories; 350–399 GTA IV/expansions; 400–499 GTA V/Online; 500–549 other GTA; 600–649 Mafia; 550–599 and 650–899 personal radio; 901+ existing custom TV. Preserve existing IDs/numbers, allow collision-free overflow and user renumbering. Remove fixed 128-station count ceiling with scalable scheduling, bounded work/concurrency and paged management instead; do not promise unlimited tested capacity.
- Implementation order: (1) remove My TV advertising scaffolding and improve rotation, (2) radio source registry/discovery and audio-only playout, (3) persistent station numbering, guide and artwork, (4) era/game grouping and visualisation, (5) large-library and transition acceptance. Keep prior large-library optimisation and broadcaster recovery tasks active.

---

## Historical next increment: Westerns, Holiday and broadcaster recovery (2026-12-01)

- **Westerns:** dedicated 24-hour channel using owned Western movies and television episodes. Prefer trusted genre metadata; conservative title/filename fallback and manual corrections where metadata is absent. Automatically incorporate newly indexed eligible titles, rotate programming and preserve independent clock-based scheduling.
- **Holiday:** dedicated holiday movie and animated-special channel. Identify genuine holiday-related films using cached titles, keywords, plot metadata and curated known-title matching, with manual inclusion/exclusion. Cover Christmas, Halloween, Thanksgiving, Easter, Valentine's Day, Independence Day and New Year's, with extensible categories. Prioritize upcoming holidays while remaining available year-round. Do not classify generic horror or patriotic films as holiday movies without holiday-specific evidence. Never pad the schedule with unrelated films or non-holiday TV episodes; show an explicit empty-channel state if no eligible films exist.
- Preserve existing channels, custom networks, removed-preset preferences and schedules. New presets must migrate existing installations safely; no duplicate media copies. Maintain accurate guide entries and minimize repetition.
- **Regression blocker:** owner screenshot shows Classics failing with “My TV: TV broadcaster returned an error”. Trace trusted local stream route, FFmpeg exit/stderr, source path availability (external drives now use /media/EXT1 10T and /media/EXT2 10T), codec/probe results and schedule lookup. Provide actionable errors, skip missing/unplayable entries with bounded recovery, avoid infinite retry loops and preserve existing player. Confirm tuning, continuous playback and guide alignment on installed Ubuntu runtime.
- Scale selection and schedule generation for approximately 5,000 movies plus a large episode collection; existing channel/title/client bounds need review and measured acceptance, not silent removal or unverified capacity claims.

**Status:** planned only; neither new channel nor regression repair is implemented by this documentation update.

## 1.37.0 approved lineup

1. Movies
2. Cartoons
3. Classics
4. Westerns
5. Holiday
6. Horror
7. Sci-Fi
8. Comedy
9. Action
10. Drama
11. Crime
12. War
13. Documentary
14. Retro TV
15. Family
16. Fantasy
17. Thriller
18. 80s Cinema
19. 90s Cinema
20. History

Movies and Classics exclude cartoons and TV episodes; Holiday allows genuine holiday films and animated specials. Existing custom channels and saved preset identities survive migration. Empty channels stay in management. Genre-based classification depends on metadata completeness; holiday title/description/keyword heuristics need further review. No unlimited channel claim: 128 total safety ceiling. Logos and end-to-end broadcaster acceptance remain pending.

## Product contract

Build a genuine television experience inside Kinehall. The user chooses a network genre/era; Kinehall automatically determines and plays the programme sequence. Movies and episodes run on a real clock, not from the beginning when the channel is tuned. A themed Classic Westerns network should eventually select owned films matching actors such as John Wayne and Clint Eastwood and play them in sequence. Never assume particular films exist in the user's collection.

**Commercial-free contract:** No inserted commercials or ad sourcing on any My TV station. Preserve fictional advertisements already embedded in authorised recordings.

**Single application:** Live TV owns channels and the electronic guide, including antenna, existing IPTV playlists and virtual TV. DVR remains a separate screen for recording, yt-dlp downloading and the DK Media Plus native P2P engine. Do not replace the existing player, codecs, indexer, or source media. Home is white only while selected and blue otherwise; the Player button stays red. Rotating Discover cards have identical fixed height with content scrolling internally.

## Source implemented and committed

- desktop/virtual-tv.cjs: isolated clock-based virtual channel engine. Reads only the already validated viewer-catalog.json records from existing selected Movies/TV folders. Stores private network configuration and duration cache, supports circular programme lookup and exports virtual-channel XMLTV/M3U. Local MPEG-TS playout via bundled/system FFmpeg. Bounds: 32 channels, 600 titles per channel, 4 streaming clients.
- desktop/library-host.cjs: guarded IPC bridge and virtual IDs used to play through Kinehall's original Player proxy without relaxing ordinary IPTV localhost security.
- desktop/library-preload.cjs: virtualTV action bridge to the native backend.
- docs/live-tv.js: Virtual TV source tile, channel creation/removal, names, kinds and optional filter; virtual channels and programmes included in current guide and cards. Uses docs/classic-guide.js, not another guide UI. docs/live-tv.css adds editor styling.
- maintenance/library_bundle.py and maintenance/sync_original_runtime.py: include and verify the native virtual engine in the existing Linux standalone runtime on updates.
- docs/library-home.js and docs/library-home.css: Discover outside suggestions now use a fixed-height hero with a scrollable content wrapper, keeping Next suggestion pinned. Sidebar Home is white selected, blue unselected. docs/library.html revisions changed to invalidate stale assets.
- Localhost-only M3U and XMLTV are scoped to virtual channels. The full combined antenna/IPTV/virtual network export is not built.

The source was committed on main. Physical installed-app verification has NOT been completed here. Do not claim working TV broadcasts, a full DVR or commercial sourcing yet.


## Latest repair pass: failed virtual TV, public streams and EPG (2026-12-01)

Owner-reported regression: giant error banner covered live controls; tested public IPTV stations including BBC Food and Buzzr showed black; an owned virtual channel displayed its schedule but not video; World TV and antenna lacked EPG even though Plex displayed guides.

**Committed source corrections:**
- Player notifications are smaller and upper-left; replay and live-buffer controls move upper-right, separate from notifications.
- Virtual FFmpeg inherits bundled library environment. The stream reports success only after producing video bytes. Startup errors return failure and media-duration probes are asynchronous and bounded. Virtual media uses native MPEG-TS demux and decoding.
- Live public IPTV source URLs are preflight checked; alternate streams get a chance when available, rather than immediately opening dead media in the Player. Geo restrictions, subscription access and offline broadcasters are not bypassed.
- Live TV EPG now follows playlist-provided guide URLs, uses actual World/US/Free channel IDs and countries, selects names via incremental XMLTV extraction, and adds conditional Wichita scanned station aliases and a KS-specific public EPG fallback.
- Regression checks: desktop/tests/live-tv-stream-repair.cjs, desktop/tests/live-tv-reliability.cjs, desktop/tests/virtual-tv-schedule.cjs. Cache revisions in docs/index.html and docs/library.html.

**Acceptance boundary:** Source committed to main, installed Ubuntu playback and exact station mappings not proven here. Plex's internal EPG provider need not match public guide sources. A channel-level source diagnosis, physical tuner confirmation, and real video/audio playback check still remain. Do not claim every third-party stream works.

## Known gaps

1. Remove obsolete advertising placeholders; commercial sourcing is cancelled. Programme variety and audio transitions remain planned.
2. Genre/actor/era intelligent presets are **not built**. Current indexed metadata is limited to title, kind, series/episode, year and path. The current optional keyword filter is a temporary way to narrow items. Classic mode uses known movie years before 1980, not Western genre or actor detection.
3. Duration cache currently does bounded FFprobe calls and estimated fallbacks. Need asynchronous probe/preflight, deterministic 24-48h guide snapshot and stable channel playout order when library media changes.
4. Playback uses on-demand FFmpeg MPEG-2/MP2 output. CPU consumption, audio tracks, real boundaries, malformed files, disk unplug/replug and multi-client acceptance are pending. It is not yet a validated always-on broadcast encoder.
5. Virtual-channel scheduling is not yet wired to the original DVR recording jobs. Existing antenna/IPTV DVR should not be damaged.
6. Threadfin-style M3U consolidation, per-source health, duplicate channel resolution, EPG mapping conflicts, source credentials management and combined exported lineup need implementation. Existing in-app Live TV listing is only the starting point.
7. Local virtual service intentionally listens on loopback only; LAN sharing requires deliberate opt-in and tested firewall/router behavior.

## Next work, ordered

1. Verify/fix actual FFmpeg playout: tune into the middle of a programme, reach natural end and roll into next programme, confirm audio, safe process cleanup, no Player or normal IPTV regression.
2. Build asynchronous indexed-duration cache and immutable next-24h schedule snapshots, with EPG timestamps matching emitted video.
3. Add metadata-driven smart virtual networks: Westerns, Classic Cinema, Modern Movies, TV Comedy, episode order, favorites, genre/actor matching, no manual programme entry.
4. Merge external IPTV, antenna and virtual guide sources in one authoritative deduplicated channel manager; retain M3U/XMLTV import and export, add smart reconciliation.
5. Implement commercial-free varied programming and universal local Radio support as specified above.
6. Integrate programme/series recording of virtual networks with the existing DVR jobs, storage management, conflict resolution and recording history.
7. On-device acceptance in the existing Ubuntu standalone app: Live TV guide, classic network, DVR/yt-dlp/P2P, source media integrity, Home/Movies button state, fixed Discover height, rotating links, timer, USB drive and player playback.

## Next-thread breadcrumbs

Read this file first, then docs/CURRENT_HANDOFF.md and docs/DVR_INTEGRATION_PLAN.md, then inspect the *current* main branch. Do not rely on the older handoff claim that VLC parity precedes DVR, or on previous snippets stating P2P/yt-dlp were not started. Check actual code.

File map: desktop/virtual-tv.cjs (clock/playout); desktop/library-host.cjs (trusted routing/DVR); desktop/library-preload.cjs (renderer bridge); docs/live-tv.js / docs/classic-guide.js / docs/live-tv.css (UI + EPG); docs/live-tv-sources.js (public source definitions); docs/library-home.js (viewer catalog and Discover hero); desktop/dvr-center.cjs (DVR transfers); maintenance/library_bundle.py / maintenance/sync_original_runtime.py / maintenance/update_existing_linux.sh (real packaged updater).

Reference projects: https://ersatztv.org/ , https://github.com/vexorian/dizquetv , https://github.com/Threadfin/Threadfin . Reuse compatible ideas with proper licenses, do not transplant competing UIs. One main branch, free distribution goals, no GitHub Actions, no gratuitous version increments, compact public README and one replaceable handoff file.

## 1.36.0 specialty lineup (2026-12-01)

Added channels 21–28: Food, Masterclass, Nature, Science, Travel, Home & Garden, Automotive and Military. Existing Documentary and History remain. Each has original offline vector art, metadata/title matching, and existing manual/hybrid rotations. A one-time migration preserves existing custom numbers, rotations and deleted older presets; if a new channel number is occupied, the new channel receives the next free number at or above 29. Empty pools remain Off Air. Matching is heuristic; manual additions cover missing metadata. Installed acceptance remains pending.
