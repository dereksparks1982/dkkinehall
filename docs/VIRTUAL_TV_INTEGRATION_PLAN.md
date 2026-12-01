# DK Kinehall: Virtual TV Networks and IPTV Integration

**Source baseline:** December 1, 2026. Work on **main** only. Priority is DVR/Live TV, not VLC parity. This document is the durable technical plan for future thread transitions.

## Pending next increment: Westerns, Holiday and broadcaster recovery (2026-12-01)

- **Westerns:** dedicated 24-hour channel using owned Western movies and television episodes. Prefer trusted genre metadata; conservative title/filename fallback and manual corrections where metadata is absent. Automatically incorporate newly indexed eligible titles, rotate programming and preserve independent clock-based scheduling.
- **Holiday:** dedicated movie-only channel. Identify genuine holiday-related films using cached titles, keywords, plot metadata and curated known-title matching, with manual inclusion/exclusion. Cover Christmas, Halloween, Thanksgiving, Easter, Valentine's Day, Independence Day and New Year's, with extensible categories. Prioritize upcoming holidays while remaining available year-round. Do not classify generic horror or patriotic films as holiday movies without holiday-specific evidence. Never pad the schedule with unrelated films or TV episodes; show an explicit empty-channel state if no eligible films exist.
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

**Ads and informational spots:** Modern, currently relevant commercials are the default. Only explicitly retro/classic networks use old, era-matched spots. The user does not want to acquire or insert commercials manually. Neither ErsatzTV nor dizqueTV supplies a live feed of current commercials: they schedule filler that is already available. Therefore ads need a legitimate, rights-cleared content source, automatic selection, rotation, rights checking, break scheduling and fallback. Never fabricate a feed, track viewing habits for advertising, or pretend the ad-sourcing integration is already done. If ads cannot be lawfully obtained, play programmes back-to-back or safe station continuity instead.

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

1. Automatic modern commercial sourcing, refresh and legitimate rights-cleared placements are **not built**. Era selection is a channel policy placeholder, not ad insertion. Station bumpers, loudness matching and advertising rotation still need work.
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
5. Research and integrate rights-cleared *modern* commercial/informational sources, with automatic matching, scheduling and fallback. Only classic networks get period-appropriate spots.
6. Integrate programme/series recording of virtual networks with the existing DVR jobs, storage management, conflict resolution and recording history.
7. On-device acceptance in the existing Ubuntu standalone app: Live TV guide, classic network, DVR/yt-dlp/P2P, source media integrity, Home/Movies button state, fixed Discover height, rotating links, timer, USB drive and player playback.

## Next-thread breadcrumbs

Read this file first, then docs/CURRENT_HANDOFF.md and docs/DVR_INTEGRATION_PLAN.md, then inspect the *current* main branch. Do not rely on the older handoff claim that VLC parity precedes DVR, or on previous snippets stating P2P/yt-dlp were not started. Check actual code.

File map: desktop/virtual-tv.cjs (clock/playout); desktop/library-host.cjs (trusted routing/DVR); desktop/library-preload.cjs (renderer bridge); docs/live-tv.js / docs/classic-guide.js / docs/live-tv.css (UI + EPG); docs/live-tv-sources.js (public source definitions); docs/library-home.js (viewer catalog and Discover hero); desktop/dvr-center.cjs (DVR transfers); maintenance/library_bundle.py / maintenance/sync_original_runtime.py / maintenance/update_existing_linux.sh (real packaged updater).

Reference projects: https://ersatztv.org/ , https://github.com/vexorian/dizquetv , https://github.com/Threadfin/Threadfin . Reuse compatible ideas with proper licenses, do not transplant competing UIs. One main branch, free distribution goals, no GitHub Actions, no gratuitous version increments, compact public README and one replaceable handoff file.
