# DK Media Window

**Every era. Every format. One player.**

**DK Kinehall** is a free, offline-first media player and personal cinema library from **DK Softworks**. Watch movies and TV episodes, enjoy music, manage your collection and use built-in media tools in one desktop application.

![DK Kinehall home library](assets/images/Screenshot%20From%202026-11-30%2002-36-45.png)

![DK Kinehall player interface](assets/images/Screenshot%20From%202026-11-30%2002-41-33.png)

## Features

- **1.166.0:** Local cinema extras: discover same-basename trailers and extras, plus recognised extras subfolders in exact dedicated movie folders; prefer eligible local trailers for movie-card previews and explicit playback. Read-only, bounded, source-root-validated discovery with symlink rejection. Native browser-compatible MP4/M4V/WebM/MOV only; no automatic reclassification or deletion of media. Local extras are opened in separate preview dialogs without changing the main Player history. No Home dashboard changes. Native acceptance pending.

- **1.165.0:** Plex-style smart movie filters: saved and reusable dynamic filter presets with search, category and Favorites state, plus release year, studio, country, age certificate and personal rating facets. Saved filters update against the current library; no files or existing collections changed. Movies page only; no Home dashboard or scan notification changes. Native acceptance pending.

- **1.164.0:** Plex-inspired local movie detail features: personal five-star ratings with clear/reset, version-aware rating identity, on-demand related movies based on shared local collection membership, director, cast and genres; no external recommendations or network requests. No Home layout changes. Native acceptance pending.

- **1.163.0:** Movie-card Watch Trailer context action, poster remains visible until an eligible direct trailer actually plays, muted direct hover trailers, manual trailer playback with audio and verified YouTube link fallback. Parallel trailer identity/Apple lookup and classic-film spelling normalization. Disabled unreliable local-file YouTube iframe playback pending compliant desktop client identity configuration; YouTube-only titles do not autoplay on hover. No Home layout changes. Native acceptance pending.

- **1.162.0:** Owner-requested Home tile and layout locking: persistent global lock per layout, individual lock protection for move/resize/reset/unpin, layout edit actions hidden while locked. Preserve existing tile geometry and notification rules. Correct common Abbott and Costello spelling variations in movie lookup without changing source filenames. Native acceptance pending.

- **1.161.1 rollback:** Restores v1.159.0 sources before the Chromecast expansion. Scan notifications including errors and inline scan issues are hidden unless enabled in the Diagnostic Centre. Scan history retained. No saved tile layout changes. Native acceptance pending.

- **1.159.0:** DVR Centre responsiveness and fault tolerance: update transfer rows in place, preserve selection and reduce table rebuilds, continue showing last known data if one status service fails, refresh transfer progress while editing inspector settings, coalesce burst notifications, and retry a forced refresh after an in-flight request. Native acceptance pending; transfer engines and recording files unchanged.

- **1.158.0:** Guide navigation and programme continuity: keyboard arrow navigation across stations and programme slots, a consistent guide time reference, reject malformed programme ranges, merge new guide coverage without erasing existing nonoverlapping listings, and retry failed guide sources sooner. Defer availability checks until newly rendered cards are mounted. Native acceptance pending.

- **1.157.0:** Live TV and Radio reliability: coalesce duplicate IPTV availability probes, discard stale queued requests when changing guide views, retry transient negative checks after five minutes instead of three hours, back off empty preview inventories and give saved channels and favorite radio stations additional rotation opportunities. Native acceptance pending.

- **1.156.0:** Performance and playback reliability. Improve MP4 seek recovery, protect deliberate tile-preview pauses from network watchdog reconnects, reuse Player snapshot canvas and cached frames, reduce live-frame polling to four requests per second, reduce repeated tile and catalogue workload, limit intermediate scan renders, and back off disconnected-source scans and background TV preview checks during radio playback. Existing Metro layout and playback handoff retained. Native runtime and performance measurements pending.

- **1.155.1:** Pause the primary Player during audible tile previews and resume the same media instance on release. Preserve already-paused media; ordinary navigation does not mute the Player. Native playback acceptance pending.

- **1.155.0:** Keep Player audio independent of tile hover and navigation; disable legacy automatic tile muting in both renderer and host. Explicit hover previews request audio priority only when playback starts. Add TV and radio favorite stars on Start and sidebar using existing Saved Channels and Radio Favorites. Paint Start before source probes and catalogue initialization, cache bounded thumbnails and validate local IDs before reuse, retry empty faces promptly and limit concurrent tile requests. No changes to saved progress or original yellow icon. Source checks and simulated favorite/audio policy checks passed; native startup timing and playback acceptance pending. Follow-up removes special context-menu audio handling and retains continuous Player audio.

- **1.154.3:** Radio reliability pass. Keep the primary radio audible when leaving the Player tile. Remove Radio Player visualisers and all Player tile visualiser overlays, polling and tile settings; standalone music retains visualisers. Prefer audio-only WebM for local radio even when its recordings use video containers, retaining compatibility fallback. Defer automatic TV preview starts while radio is active unless explicitly hovered/requested. Syntax and mocked audio-policy checks passed; native buffer and audio acceptance pending.

- **1.154.2:** Separate Live TV tile navigation from Watch Live. The Windows home and sidebar Live TV tiles open the Guide, locate their displayed channel and tune in the mini Player if needed. Watch Live (including the classic grid) opens the normal Player view, and reuses an already tuned channel instead of restarting it. Neither path requests fullscreen. Guide/Full Player navigation and Radio behaviour are retained. Mocked routing regression checks passed; native playback acceptance pending.

- **1.154.1:** Keep the Player action bar in one non-wrapping row, sharing available width among visible tiles. Correct the layered CSS rule that revealed hidden Guide buttons during on-demand playback. Metro seek fill and thumb are yellow, chapter marks remain white, volume remains translucent and the Library search stays blue. Static CSS/markup regression checks passed; native visual acceptance pending.

- **1.154.0:** Fix Player-to-Library routing by forwarding explicit Home/Windows destinations. The selected sidebar Library tile opens its displayed title, while Library navigation from elsewhere remains intact. Add a live-only Guide tile and a non-Metro Guide button that locate the current channel and retain its playback. Permit bounded Cinemeta pagination through the existing redirect policy, limit simultaneous Discover requests and cache successful catalog results. Metro search field uses solid blue and white. Original yellow icon retained; native acceptance pending.

- **1.153.1:** Continue Watching hover no longer rejects the selected title when it is already playing in the hidden Player. Its dedicated decoder remains read-only, opens at the saved position, shows a loading state, times out on startup failure and releases on mouse exit or click. Sidebar refreshes cannot replace an actively hovered title. Local WebM proxy waits for encoded bytes before sending success and logs decoder failures. Yellow Metro icon unchanged. Native playback acceptance pending.

- **1.153.0:** Continue Watching Home and sidebar previews start only on mouse hover, stop and release the decoder on exit, and are read-only: no resume position, last-played, watched time or completion updates. Audio unmutes without a fixed delay after a valid preview grant; the original Electron Library enables hover autoplay. Live programme prompt now requires 180 seconds of observed eligible playback; background tiles do not count until audibly hovered. The preview hard limit is extended to allow long deliberate hovers; normal channel rotation remains 90 seconds. Native audio and visual acceptance pending.

- **1.152.2:** Fix the Electron main-process ReferenceError in the radio/My TV WebM proxy. The proxy uses the owned upstream server's validated audio/video WebM content type rather than accessing a channel object outside its lexical scope. Legacy MPEG-TS fallback is unchanged; invalid WebM MIME returns 502 and disconnected clients are ignored. HTTP callback regression fixtures cover radio, TV, HEAD, legacy stream, invalid MIME and closed response; native radio acceptance pending.

- **1.152.1:** Restore the movie poster if a direct hover preview fails without a YouTube fallback. Try the official WatchHub endpoint when its US-specific endpoint is unavailable; distinguish the requested US region from network-based fallback. Live endpoint and native acceptance pending.

- **1.152.0:** Cinema Previews: two-second muted movie/series card hover, one active preview, title/year or IMDb identity matching, bounded metadata cache, and Watch Trailer in movie/series and Discover details. Apple direct previews when matched, Cinemeta YouTube trailer fallback. Ways to Watch uses US WatchHub title-specific external offers, labels provider-reported availability and separates JustWatch search; generic service shortcuts removed from results. Native browser opening uses an HTTPS provider allowlist. Series availability is first-episode only. Online provider and native playback acceptance pending; missing or embedding-restricted trailers can remain unavailable.

- **1.151.0:** Programme information separate from technical media details; local My TV can switch to on demand at the observed viewing position or restart, and Pause requests a paused local file. Guide On demand button. Smoked-glass volume and seek sliders. Radio audio-only WebM fast path with compatibility fallback; canonical title/year metadata retry and verified IMDb identity for A Minecraft Movie (2025), tt3566834; Player tiles mirror at up to 10 frames/second with hover audio. Native acceptance pending; external broadcasts cannot become local on demand and exact handover position is subject to stream timing.

- **1.150.0:** Continue Watching dashboard tile plays the selected indexed video from saved progress, records actual decoded playback time, and saves before opening the Player. Radio tiles audition the displayed station on hover. Local My TV previews and Player ask after 60 seconds of observed playback whether to add the indexed programme to Continue Watching. Up Next unchanged. Native media, audio and progress acceptance pending; Player tile now mirrors video frames from the existing decoder at up to roughly 6.7 updates/second, with hover audio for video and the normal Player history clock; this is not full frame-rate video.

- **1.149.0:** My TV fast WebM now shares one encoder per channel with a bounded keyframe-aligned join buffer and a 15-second idle handover grace. Clicking a live preview opens the full Player; the ordinary guide navigation remains available. Selected-station tuning reuses the published schedule rather than generating every guide entry. Upcoming duration checks reuse the existing probe queue. Native playback, latency and exact continuity require acceptance testing; original-codec direct copy and full next-programme prefetch remain pending.

- **1.148.0:** Fill Window uses independent horizontal and vertical tile sizing; proportional and manual sizing remain selectable without rearranging saved layouts. Live TV tile hover audio fades in, temporarily mutes the main player and restores it on exit. My TV gets a single-pass VP8/Opus WebM fast route for preview and Player with existing MPEG-TS compatibility fallback, and reuses valid scheduled programme data for tuning. Local performance and playback acceptance pending. Shared encoder handover, original codec direct-copy and seamless next-programme prefetch remain future work.

- **1.147.0:** Six shared music/radio visualisers (classic spectrum, stereo horizontal, mirror, oscilloscope, circular and analogue VU), traditional green/yellow/red, adaptive frequency mapping, peak hold, sensitivity, custom colours, cycling and optional rotation. Translucent Player tile overlays use the same decoded-audio tap on Windows and sidebar, with configurable opacity and off switch. No second decoder or external dependency. Native audio/visual acceptance pending.

- **1.146.0:** Windows dashboard Fit to Window now scales square tile units against available width and height, centers the layout and fits complete rows whenever possible. The current layout is enabled once without changing saved tile sizes, positions, colours or live settings; right-click can disable fit again. A minimum readable grid unit retains scrolling for very small windows or oversized layouts. Native visual acceptance pending.

- **1.145.0:** Paused video now hides the cursor, seek bar and all transport controls together, keeping the top and bottom Metro app bars visible. Mouse or keyboard activity restores the overlay without changing the paused layout. Existing configurable idle delay (six-second default), playback-only cinematic menu collapse, audio/radio behavior and appearance are retained. Native visual acceptance pending.

- **1.144.0:** Live TV hybrid video/guide view uses the existing native player surface and audio, not a second decoder. Tune from a live tile or Watch Live; browse guide while watching, expand to Full Player, stop or locate the tuned channel. Gold tuned-channel highlight is independent of white guide selection; confirmed playback displays PLAYING. Radio remains guide-only. Sidebar TV preview is suspended while the guide is open. Native Electron geometry, tuner and playback acceptance pending.

- **1.143.0:** Metro Obsidian replaces Golden Metro across app workspaces, using the original charcoal palette and subtle angular CSS shapes. Category headings have plain white text, no grey boxes. Home and sidebar live tiles expose Favorites stars and centered previous/next controls; movie/episode library stars sit above the full-card open button. Stars use the existing favorites store; no saved favorites are reset. Actual video remains black-letterboxed. Native visual and input acceptance pending.

- **1.142.0:** Six-second cinematic auto-hide default, including migration of the former three-second default; other custom delays and disabled preferences are retained. Paused video hides only cursor and seek bar; playing video hides all in-app controls. Sidebar context menus now save, switch, duplicate, rename, update and delete independent named layouts with saved and working arrangements, preserving width, tile dimensions, positions, colours, locks and live preferences. The existing sidebar layout is migrated without reset. Native visual acceptance pending.

- **1.141.0:** Approved abstract Golden Metro artwork is bundled locally and applied as the shared Metro background on the Windows, library and player workspaces, including radio and television, DVR and other tabs. Dark content panels keep text legible; actual video and cinematic playback retain black letterboxing. Existing explicit Home background choices and other skins remain available. Native visual acceptance pending. Named sidebar layout management is a separate queued change.

- **1.140.0:** Home layout options are accessed by right-clicking the background (keyboard context-menu shortcut also supported); the top toolbar is removed. Categories expand sideways into empty space, up to 36 logical columns, with horizontal scrolling and an edge-drag runway when Fit to Window is off. Fixed workspace bands preserve tile coordinates when resizing the application. Fit to Window scales tracks rather than narrowing or repacking categories. Named layouts retain expanded category widths. Native pointer and visual acceptance pending.

- **1.139.0:** Home tile drag previews use frozen hit geometry, animated neighbouring tiles, visible destination and edge auto-scroll. Drop across any section without exchanging categories; same-section tile-on-tile swaps are preserved. Empty sections accept drops; sections can be reordered from their context menus. Layout Options supports named saved layouts, duplicate, rename, explicit update, delete and restore saved arrangement. Independent working profiles and saved snapshots preserve size, colour, live state, background, spacing and fit. Factory reset retains named layouts. The native layout engine is retained, informed by GridStack and Muuri interaction patterns; no third-party runtime is bundled. Native pointer/touch acceptance pending.

- **1.138.0:** Direct tile-on-tile swaps on Home and sidebar, stable destination positions while dragging, white target outline and animated rearrangement. A deliberate mouse drag works without entering Edit Layout; a short click retains the normal live-tile action. Both context menus expose Resize with Small, Medium, Wide, Large and Custom Size in grid units. Tile colours, live state, saved layouts and resize grips are retained. Native pointer and touchscreen acceptance pending.

- **1.137.0:** Three-second cinematic inactivity timer: during video playback all in-app controls and Metro menus hide together; while paused only the mouse and seek row hide, leaving buttons visible. The old staged timing is replaced with one adjustable delay. Radio and TV guides centre tuned channels and omit off-air entries; management retains empty channels. Radio scheduling preserves the existing broadcast phase across duration corrections. Sidebar tiles reuse Home media sources and cadence, show rotating art, titles and muted TV previews, with per-tile live toggle. Native visual, tuner and playback acceptance pending.

- **1.136.0:** Bright yellow Metro seek progress and handle; white chapter ticks confined to the six-pixel track, with original larger click targets. Home live tile arrows move to the bottom-left; diagonal resize grips remain available at bottom-right for unlocked tiles, even outside Edit Layout. Full-tile dragging still requires Edit Layout. Native visual and pointer acceptance pending.

- **1.135.0:** Cinematic Auto-Hide uses sequential 3 / 3 / 10-second delays: cursor at 3 seconds, seek and transport controls at 6 seconds, and Metro app bars/title/footer at 16 seconds, expanding the video surface while preserving its aspect ratio. Mouse or keyboard activity restores the UI; paused, stopped, radio and audio-only playback, open menus, settings and Up Next remain visible. Playback settings expose persistent enable and delay options. Metro branding is gold DK and white Media Window with a white footer. Native visual acceptance pending.

- **1.134.0:** Six Home layout presets (All-in-One, Classic Metro, Media Dashboard, Uniform Grid, Compact List and Custom Layout), independent saved profiles, fit-to-window, spacing, preset and factory resets. Windows and Library have explicit routes. Radio uses the audio decode path, distinct buffering text and white selection/green confirmed-playing highlights. Native visual and playback acceptance pending.

- **1.133.0:** Home layout editing is explicit, with a visible full reset, individual tile reset, undo, floating pointer previews and animated grid displacement. Continue Watching resumes directly; Up Next retains its information card. Radio has a persistent Home autoplay preference, on by default. Native visual and playback acceptance pending.

- **1.132.0:** Public application name is now DK Media Window, formerly DK Kinehall; the approved gold icon, Windows workspace, existing installation/executable, repository, application IDs and data remain compatible. Each rotating tile owns an independent timer: most 24–48 seconds, Discover 35–60 seconds, Continue Watching 10 seconds in shelf order, live television 90 seconds of playback, Player snapshots 4 seconds. Small previous/next controls appear on hover or keyboard focus, with bounded history and no layout changes. Live TV can revisit recent channels; Player remains a live snapshot rather than a slideshow. Native visual/playback acceptance pending.

- **Metro 1.131.0:** Library live tile cycles through the complete eligible movie and TV episode catalogue; left-click opens Library and right-click opens the shown title. Player live tile uses the current decoded picture, station art or cached library artwork, updating every four seconds while Windows is visible; click returns to Player and its menu includes Stop playback. Radio TV and Live TV preview clicks tune in the existing player without leaving the guide, select the exact channel and scroll to it. Existing dashboard geometry and preferences remain unchanged. Native visual/playback acceptance pending.

- **Metro 1.130.0:** Windows Movies tiles rotate independently of Discover, ignore stale focus and fall back to title when artwork is unavailable. Live TV tile previews one muted low-resolution stream from indexed My TV, saved antenna channels and known tuner/IPTV sources, advances after 90 seconds of decoded playback, skips failures and closes on navigation. Left-click the radio face for a radial selector of available My Radio stations, with network tabs, station artwork, paging, keyboard and mouse selection, and Radio Off. Existing dashboard geometry and preferences retained. Native playback acceptance pending.

- **Metro 1.129.0:** Apply purpose-based Metro colours to extended player menu categories and dropdown actions. Media blue, playback teal, audio orange, video magenta, subtitles gold, Studio purple, View green, settings blue; red for stop, reset, mute, record and other destructive/stop actions. More is purple. Preserve dimensions, controls, availability and keyboard navigation. Native visual acceptance pending.

- **Metro 1.128.0:** Rename Home to Windows in sidebar, player and appearance settings. Use approved gold #ffc400 and original white four-pane/play glyph. Reset only the Windows button colour once, keeping existing sizes, layouts and internal routes. Restore Metro role colours on Up Next controls, including active-state outlines, without changing queue logic. Includes 1.127.0 headerless dashboard spacing. Native visual acceptance pending.

- **Metro 1.127.0:** Remove the mounted Home heading and Add section button; keep Add section in the blank-space context menu. Recover vertical space from the header, outer padding, section margins and row gaps without changing tile geometry, saved positions, horizontal spacing, artwork or section names. Keep vertical scrolling only when content exceeds the viewport. Native visual acceptance pending.

- **Metro 1.126.0:** Preserve the 1.125.0 Home layout, styles, tile dimensions and section placement by default. Allow deliberate drag or resize beyond six units into unoccupied adjacent screen space, preserving existing track sizes. Save explicit section extensions; on smaller windows, temporarily constrain them without discarding saved widths. Occupied neighboring sections are not moved or overlapped. Native visual acceptance pending.

- **Metro 1.125.0:** Restore the 1.123.0 Home screen layout and tile sizing exactly; retain editable sections, live Radio, yellow icon, mixed sidebar tiles and secondary workspace styling. Native visual acceptance pending.

- **Metro 1.124.0:** Mixed default Metro sidebar sizes and filled Home-style glyphs with bottom-left captions; migrated untouched legacy tile dimensions while preserving custom arrangements. Full-width Home layout experiment (reverted in 1.125.0). Metro appearance expanded across DVR Centre, Studio, TV/radio guides, settings, add-ons and collection dialogs. Native visual acceptance pending.

- **Metro 1.123.0:** Customisable Metro sidebar tiles with shared collision packing, saved sizes/positions/colours, width resizing, locks and reset; editable Home section headings, no Clock tile or header clock; live Radio station artwork and exact-station tuning; horizontal player labels and redundant Metro Record hidden; approved yellow application icon. See [Metro skin design record](docs/METRO_SKIN.md). Native visual and playback acceptance pending.

- **Metro 1.122.0:** Eight player-facing app-bar tiles now use centred icon-only controls with tooltips and accessible labels; Home Settings and Server default to the Live TV tile size; Continue Watching tile actions dismiss, mark watched or restart the displayed item. See [Metro skin design record](docs/METRO_SKIN.md) for design history and future skin-pack extraction.

- **Metro 1.121.0:** Scan progress hidden by default, with a persistent Show scan progress banner option and Stop Scan in Settings → Tools → Server → Diagnostic Centre. Scan errors are retained in diagnostics; scan banners and inline issues are hidden unless explicitly enabled. Home title is 24px with reduced padding. Back/Forward distinguishes the Start dashboard from Library, normalises routes, restores scroll state, and handles open settings before navigating between pages. Native title version corrected.

- **Metro 1.120.0:** Colour-coded player header and optional Up Next panel, matching pictograms, shared 46px app-bar geometry, top-centre volume feedback for video and radio, and the third startup note as the default interface sound. Original flashlight click remains selectable; startup chime and sound-disable preference retained.

- **Metro Player 1.119.0:** Open files, Up Next, More and Home now form one horizontal row matching the lower four-button app bar in default docked view, with shared 46px height and 3px gaps. No stacked or wrapped header; the native title bar identifies the application. Existing playback actions are unchanged.

- **Metro Player 1.118.0:** Picture and Audio tiles open the existing settings directly above their actual visible anchors. Switching between settings no longer closes the panel. Compact stacked header actions, floating More menu, viewport-fit docked video and a shorter four-colour app bar; fullscreen and floating-player modes retained. Native visual acceptance pending.

- **Metro 1.117.0:** Fixed the Live TV portrait-card packaging rejection without removing the invariant. The updater checks source layout and player settings before modifying installed resources. Metro controls override the legacy blue and rounded button skin through a scoped CSS cascade layer. Farouk Omar (2012) numbered files are grouped under one series, season 1, and existing incorrect catalogue identities are repaired in place; manual overrides and playback history are preserved. No physical media renamed.

- **Metro 1.116.0:** Named Home groups, larger varied tiles, solid white pictograms, direct resizing and group movement; Library always opens the Library rather than a movie. Metro default palette and flatter controls across desktop routes, optional player queue and More menu, direct Library/Picture/Audio/Record app bar. Compact TV controls, My TV management dialog and new original broadcast wordmarks. Old flat tile coordinates are re-seeded for groups; known old default colours change. Visual acceptance is pending.

- **Metro Home (1.115.0):** Full-window Start dashboard without a sidebar. Drag tiles directly; resize from the lower-right corner. Preferred coordinates are preserved while displaced tiles reflow; right-click for colours, reset, lock and pin/unpin; Ctrl+Z undoes layout changes. Live media tiles share Discover details and open the exact displayed title. Original shelves remain Library. Radio schedules use a station-specific absolute UTC phase. Player controls use graphite, silver and amber accents.

- **Roadmap: MySpace-style Home themes:** a user-authored HTML/CSS template editor, preview, import/export, scoped styles and a sandboxed renderer with no native bridge or filesystem access. Safe reset and recovery must remain available. This is planned, not implemented.

- **Audio spectrum:** Full-width white, blue and red frequency bars with a visible quiet-band baseline in music and Radio TV.

- **Studio draft preview:** Dual source/timeline monitors, browser-linked multitrack composition, clip fades, audio mixing and preview track controls. DVR grip supports the full workspace at the current zoom.

- **Radio TV:** Compact station list by default, independent guide preferences, radio settings dialog and improved station artwork compatibility. Scan journal completion no longer sends transaction Events through its worker.

- **Scan controls:** The shared progress banner keeps its red Stop Scan / Stop Repair control at the far right, with the progress bar below.

- **Disc Studio ISO tools:** create ISO9660 data images from a folder, browse contents, extract into a newly created directory, verify readable payload and calculate/compare SHA-256. Uses Ubuntu's optional BSD-licensed libarchive-tools (`bsdtar`); no source files or existing images overwritten. Radio spectrum is red/white/blue, volume feedback centered, local seek requests coalesced with bounded MP4 recovery.

- **Precise A–B repeat:** Edit original-source start/end times to millisecond precision, capture the current playback position, choose infinite or up to 999 additional repeats, and continue normal playback after the final pass. Available from Playback and right-click menus for supported local video.

- **Movie versions and collections:** one card for compatible movie identities, preferred resolution by native probe or labelled filename estimate, selectable alternate cuts/encodes, expanded offline franchise matching, Favorites and automatic/custom collection sections. Maintenance includes a missing metadata/artwork audit and targeted repair.

- **Player and radio controls:** Playback notices are anchored at the upper right of the screen. My Radio keeps the normal transport controls accessible and uses an automatic live spectrum visualization, with wheel volume. Movie/episode cards offer double-click playback alongside single-click details. Missing person images can fall back to approved remote images for verified Jellyfin credits.

- **Integrated search:** Home, Movies, TV Shows, Favorites and Collections have page-level search, with Home search below Discover. Active library notices precede content, and Live TV, Radio and DVR have their own search fields.

- **Automatic duplicates:** Keep separate TV productions by series year (including years in filenames or show folders). Same-identity copies are inspected for resolution, video bitrate, audio and subtitles. Prefer higher-resolution copies when production identity, edition labels and closely matching running times agree; byte-identical copies also qualify. No automatic deletion. Different editions, uncertain matches and original files are retained.

- **Precision navigation:** Additional configurable short, medium and long seek intervals (3, 30 and 300 seconds by default), optional individual hotkeys and playback speed choices from 0.25× to 3× where supported. Existing 10-second transport controls remain unchanged.

- **Unified TV guide:** All Channels combines loaded antenna, IPTV and My TV stations, with source selection, 60-channel pages, current-programme highlights, per-page guide coverage and direct recording for supported IPTV programmes.

- **DVR downloads:** Schedule permanent downloads for a local start time, change the schedule or start immediately, refresh completed YouTube playlists in their original folder using the download archive, see completed entries and current entry progress, and retry transient video network failures automatically (up to twice). Kinehall must be running for scheduled starts.

- **Movies and TV:** Browse Home shelves for Continue Watching, Up Next, Movies and TV, or open dedicated collections. List view displays known film years, genres, ratings, runtimes and formats, plus TV series season/episode counts without guessing missing metadata. Switch between cards and larger, easier-to-read list rows using independent icon controls on the right of each Home shelf heading or immediately before Add Folder on the dedicated Movies and TV pages. Each section remembers its own selection. Movies and TV series have matching larger portrait covers both in their dedicated pages and in the Home page's Your Movies / Your TV Shows sections; Continue Watching, Up Next and individual episode stills retain their normal sizes. Automatic incremental detection is on by default for assigned media folders: check at startup, after debounced native folder-change notifications, every 15 minutes as a fallback, and after detected drive reconnection. The watcher runs in a separate worker for assigned mounted roots; nested notifications depend on OS/runtime support, with incremental fallback if unavailable. Scans can run while the Player is visible but do not overlap other library maintenance. Unchanged video fingerprints and valid metadata are reused; missing metadata is retried. Unmounted drives are protected from missing-file reconciliation. The Maintenance settings toggle can disable automatic checks. Clearing a catalogue while detection is enabled allows it to repopulate. On the Movies or TV Shows page, **Scan Movies** and **Scan TV** sit beside **Add Folder** and scan only that collection's assigned folders. While scanning, the same enabled button becomes red **Stop Scan**, allowing cancellation while retaining discovered records. **Clear Movies** and **Clear TV** clear only the selected catalog after one confirmation, preserving files, folder assignments and viewing history. **Forget Folder** lists assigned roots and removes individual associations without deleting files. Bright yellow card corners appear only on fully watched items (or series with every episode watched); the corner remains clickable to toggle status when invisible. Thick yellow progress indicators show partial viewing progress. Large, high-contrast library notifications display scan activity and counts, metadata progress and persistent scan results. Rescans flag possible duplicate titles and episodes for review, without deleting files. Library Management retains recent scan reports, with View Last Scan, file location, inspection and failed-video-only retry. Year-based episode numbering and original Popeye metadata are supported.
- **Local playback:** Play a wide range of modern and older video and audio formats with the available bundled codecs. Support depends on the file and installed runtime.
- **Player controls:** Chapters, embedded and nearby subtitles, audio tracks, playback speed, frame stepping, zoom, picture-in-picture, fullscreen, keyboard shortcuts, repeat, shuffle and a session-only sleep timer.
- **Picture and sound:** Picture adjustments, sound-device options and volume up to 200% where supported. The ten-band audio equalizer includes named presets you can save, recall and delete.
- **Live TV:** Watch antenna, IPTV and online channels, schedule recordings from the programme guide, and use twenty-eight themed My TV stations including **Movies**, **Cartoons**, **Classics**, **Westerns**, **Holiday**, **Horror**, and **Sci-Fi**. Each channel has its own persistent programme schedule, avoiding simultaneous broadcasts of the same title when alternatives are available. All twenty-eight stations have offline vector icons, including Food, Masterclass, Nature, Science, Travel, Home & Garden, Automotive and Military; empty stations show Off Air. Automatic, manual and hybrid rotations use locally owned media. Custom clock-scheduled channels and local radio station folders remain available. My Radio imports completed recordings from a selected folder or drag-and-drop, matches station names within the selected network, and reports unmatched or existing files without deleting originals. Station folders are checked automatically; completed loose recordings in a network folder are copied to matching stations, with originals retained. The guide updates without a manual scan. My Radio has individual offline station artwork, custom image selection, editable station names and numbers, and a vintage radio display for audio recordings with the existing optional spectrum/waveform visualizer. My TV, My Radio, antenna and IPTV share a large, uniform satellite-style programme guide with prominent channel logos, station numbers and programme titles, plus enlarged card and list views; channel creation is tucked into Manage My TV channels.
- **DVR Centre:** TV recordings, yt-dlp downloads and libtorrent P2P transfers in a page-filling Library workspace beside the sidebar, with larger, readable controls, transfer rows and inspector tabs, working Open, Reopen and Reset controls and optional manual resizing when the native helper is installed. Watch a downloading torrent in Player, or select **Stream only (temporary)** for an isolated cache that is discarded when playback ends or after an interrupted session. Includes torrent labels, inline tracker management, a weekday/hour bandwidth schedule, live transfer-speed graphs, and opt-in RSS/Atom feed subscriptions with future-only magnet automation. Permanent torrents can be added paused, retain their original download destination, report native file priorities, checking state, transfer totals and estimated remaining time, and release their active slot when seed limits pause them. The magnet handler uses the approved Kinehall icon. Full classic µTorrent parity and runtime verification are still pending.
- **Network media:** Open supported network streams, save frequently used addresses, revisit recent sources, and import M3U/M3U8, PLS, XSPF, ASX or WPL stream playlists.
- **DK Studio:** Three-pane editing workspace embedded in the Library page, with Media Pool, source viewer, sequence-reference timeline, Inspector and editing pages; the sidebar and application bars remain visible. Relink local files, set non-destructive clip In/Out points, split source references at the playhead and preview the chosen range. Native trim, join, conversion and recording tools remain available. Video Studio now supports bounded MP4 timeline export with two video layers and two audio lanes, trim/placement, mixed audio, per-clip gain/mute, undo/redo and render progress/cancellation. Video and audio clip fades are included in native export, with a timeline playhead, optional edge snapping and selected-clip placement. Render sources must be linked through the native chooser each session; composited preview, cross-dissolves, keyframes, subtitle export and full professional editing parity remain in development.
- **Discover:** Artwork-first suggestions with a matching collapse arrow. Vintage periods favor 1980s and early-1990s films instead of falling back to modern releases. Click the card for a movable watch/search-options window; right-click to tune decades, genres and the movie/TV mix. WatchHub reports US title-specific offers when available; the JustWatch search is labelled separately and is not confirmed availability. Home scrolls through Continue Watching, Up Next, Movies and TV.
- **Optional home viewer:** Browse your library and use a read-only companion display for the currently playing title and progress. Jellyfin integration is also available, with a leading server status light in the Library sidebar.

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

**Current version: 1.166.0.** Owner-authorized build. Testing is optional and does not block versioning, releases or local updates. Verification results describe only checks actually performed. Existing codec binaries are retained unless a separately approved, checksum-pinned replacement is available.

DK Kinehall is under active development. Some formats, devices, disc menus, network features and advanced tools are incomplete or depend on the installed codec and hardware support. **DK Studio** is evolving toward a fuller video editor; it is not yet a complete professional editing suite.

Detailed implementation notes and work in progress are kept in the project documentation, not in this README.

## Project information

The standalone Player and Library footers group DK Kinehall with ACP on the left, and DK Softworks with RU on the right.

- [Linux installation and updates](docs/PORTABLE_LINUX.md)
- [Roadmap and feature status](docs/ROADMAP.md)
- [Development history](docs/DEVELOPMENT_HISTORY.md)
- [Technical audit](docs/PROJECT_AUDIT_2026-11-30.md)
- [Universal format roadmap](docs/UNIVERSAL_FORMAT_ROADMAP.md)
- [Contact DK Softworks](CONTACT.md)
- [Third-party credits](THIRD_PARTY_NOTICES.md)

## License

Free for personal and business use. DK Softworks' original software may not be sold or repackaged for distribution without permission. See [LICENSE](LICENSE) for the full terms; third-party components retain their own licenses.

### Radio receivers

The Radio sidebar contains My Radio and an AM/FM hardware receiver panel. Native FM uses a Linux V4L2 radio device, `v4l2-ctl`, matching Hauppauge/cx231xx ALSA capture and `arecord`. An optional compatible RTL-SDR receiver uses `rtl_fm` for FM or AM; medium-wave AM requires a receiver capable of that band. These optional hardware tools are detected, not silently installed. A DVB-only television frontend is not a radio receiver. Hardware reception is not yet certified on installed systems.

### Library performance regression checks

From the project checkout, run `node maintenance/test-library-performance.cjs`. This uses temporary synthetic video fixtures, not your media library. Installed playback and scrolling tests are optional and can be performed by the owner at their discretion.

Local metadata portability: right-click an individual movie or episode → **Local Metadata & Artwork**. Import same-basename NFO fields or local artwork with confirmation, or export a new NFO or cached poster beside the source video. Existing sidecar files are not overwritten. Series-level and automatic NFO ingestion are not included in this increment.

Local subtitles: automatic adjacent/ Subs / Subtitles folder discovery now exposes up to eight matching text tracks in Player Settings → Subtitles. Select a local track or find files again after adding one; remembered language and explicit CC-off are respected by automatic discovery. Online subtitle-provider downloads are not part of this increment.

DVR Centre → Connections adds persistent concurrent torrent/video limits, per-torrent connection limit, optional fixed listening port, DHT/local discovery switches and unauthenticated SOCKS5 configuration. Pause active torrents before changing settings. A source fingerprint prompts the local updater to rebuild an outdated helper if native dependencies are available; a custom setting is rejected by an older helper rather than silently ignored. Proxy is not an anonymity guarantee.
