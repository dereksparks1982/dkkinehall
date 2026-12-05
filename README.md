<p align="center">
  <img src="docs/assets/mw-monogram.svg" width="120" height="120" alt="DK Media Window mirrored MW logo">
</p>

<h1 align="center">DK Media Window</h1>
<p align="center">Every era. Every Format. One Player</p>

DK Media Window is a free, offline-first desktop media player, personal cinema library and entertainment centre from **DK Softworks**. Watch films and television, listen to music and radio, build your own channels and manage your media from one application.

**Current version:** 1.264.0  
**Platform:** Linux desktop

Local playback does not require an account, a subscription or an internet connection. Online metadata, streaming and discovery services require connectivity.

## Features

### Media Player

- Play local video and audio in a wide range of modern and legacy formats, subject to available codec support.
- Playback queues, resume positions, chapter navigation, frame stepping, playback speed, A–B repeat, zoom, fullscreen and picture-in-picture.
- Embedded and external subtitles, audio track selection, picture adjustments, equalizer and volume up to 200%. External plain-text import includes PJS, AQTitle, MPSub, VPlayer, basic RealText and basic JACOSub, plus UTF/WebVTT aliases. Explicit sidecar extensions are discovered automatically; ambiguous TXT/SUB variants are manual imports. Frame-based subtitles use the selected source FPS. Expanded manual subtitle encodings include UTF-16, UTF-32, Central European, Greek, Turkish, Hebrew, Baltic, Vietnamese, Thai, KOI8, Big5, EUC-JP and DOS Cyrillic.
- Network playback and playlist imports for supported streams.
- Purple playback timeline and handle with a charcoal remaining track; chapter ticks and existing seek controls are retained.

### Movies and Television Library

- Automatically detect new media in assigned folders and retrieve available posters, backgrounds and descriptive metadata.
- Browse movies, television series, seasons and episodes in card or list views.
- Continue Watching, Up Next, Favourites, Watchlist, viewing history and personal movie ratings.
- Automatic franchise collections, custom movie collections, alternate movie editions and duplicate management without automatic file deletion.
- Advanced search, saved filters, cast and crew browsing, metadata editing, Fix Match and local artwork selection.
- Discover suggestions, trailers and local cinema extras where available.

### Live TV and My TV

- Watch supported antenna broadcasts, IPTV and network television streams.
- Worldwide public IPTV directory (IPTV-org) and national and Free-TV directories are preconfigured, with automatic loading from the Home live tile or TV guide. No manual playlist import needed; internet access is required for the first download and playback. Channel availability and programme listings vary.
- Live TV Home and sidebar tiles feature eligible stations for two minutes, using a saved shuffled rotation across the available channel pool. Failed channels are temporarily skipped and hovering holds the current preview.
- Browse a compact programme guide with channel artwork, current programmes and upcoming listings where guide data is available. Single-click a TV station or current programme to tune in the embedded guide viewer; double-click or select Full Player to expand. Future programme selection and automatic guide repaint do not retune.
- Create personal My TV channels using your own media, with independent schedules and continuous programming.
- Record supported broadcasts and use available live replay controls.

### Music and Radio

- Play local music, internet radio and scheduled My Radio stations built from your own recordings.
- Organise favourite stations and browse available radio programming.
- Optional AM/FM reception through compatible Linux radio hardware or RTL-SDR receivers.

Hardware radio requires a compatible receiver and its system tools. Native FM uses V4L2 and ALSA capture; supported RTL-SDR reception uses `rtl_fm`. These optional tools are detected rather than automatically installed. A DVB-only television tuner is not necessarily a radio receiver.

### DVR Centre and Media Tools

- Manage recordings, supported video downloads and peer-to-peer transfers in a dedicated workspace.
- Transfer queues, scheduling, priorities, bandwidth controls and supported playback while downloading.
- Media inspection, conversion, trimming, joining and disc-image tools.
- DK Studio provides an evolving editing workspace with source preview, timeline editing and supported export options.

### Interface and Home Media Access

- Metro Obsidian styling with customisable dashboard and sidebar tiles, named layouts, resizing and layout locks.
- Live media previews, keyboard shortcuts and configurable player controls.
- One-click series, film and radio Favourites from Now Playing; queue stars remain episode-specific.
- Live TV tile opens the guide and locates the selected channel.
- Optional Jellyfin integration and a home-network companion viewer.
- Offline household profiles with independent viewing history, Favourites, Watchlist and ratings, a horizontal startup chooser and optional default profile.
- Login-free LAN viewing, optional unrestricted internet access, original/compatible playback and remote quality selection; external connectivity requires owner network configuration.

## Installation and Updates

The standalone Linux edition provides the full desktop interface and native media tools. See the [Linux installation and update guide](docs/PORTABLE_LINUX.md) for requirements and setup. A fully verified fresh-install distribution package is not currently published.

### Update an Existing Installation

Run the following command in a terminal:

```bash
bash -c 'set -o pipefail; curl -fsSL https://raw.githubusercontent.com/dereksparks1982/dkmediawindow/main/maintenance/update_existing_linux.sh | bash'
```

The updater is intended for an existing installation, not a fresh installation. It handles application shutdown, backup and synchronisation. The default installation directory is `~/DKLab/Projects/DK Media Window`; existing installations under `DK Kinehall` are also recognized.

The 1.197.0 maintenance hotfix accepts original, legacy Library Home and profile-aware Chromium startup sequences when preserving installed native codecs. It retains the unique startup/preload checks and rollback protection; no player UI or native codec binaries are changed by this hotfix.

The updater checks source and startup fixtures before stopping the application. On failure after shutdown it attempts to reopen the previous installation after restoring the backup. Detached startup output is retained at `$XDG_STATE_HOME/dk-media-window/startup.log` (default `~/.local/state/dk-media-window/startup.log`). A valid profile backup can recover a damaged or missing profile catalogue; the original damaged file is retained and the profile chooser opens. If neither profile file is readable, the app does not reset existing profiles.

An optional Linux interactive DVD snapshot navigator uses the already bundled libdvdnav to execute authored button commands. It exposes root/title menu calls, direction selection, activation and a title/chapter handoff. It is not continuous interactive DVD playback: animated menus, DVD SPU graphics and VM state transfer into the title decoder remain incomplete. The existing authored preview browser is retained as fallback.

The Metro Player top and bottom toolbars are now directly rearrangeable by dragging original controls. Layouts are profile-local, unlocked by default, limited to four per row (one row can have five during live TV); right-click or Shift+F10 for movement, lock and reset. See [Personalisation Studio roadmap](docs/PERSONALISATION_ROADMAP.md) for the staged visual, CSS and restricted HTML customisation architecture.

Touch-first design follows the Windows 8 approach: comfortable targets, readable menus, no hover-only essentials. History shelf arrows are 64px, live tile arrows up to 52px, history shelf wheel-to-horizontal conversion removed, search inputs white. See [Tablet roadmap](docs/TABLET_ROADMAP.md). These changes do not modify the Home tile arrangement.

The Linux posture bridge reads SW_TABLET_MODE only when permitted and identifies an attached Surface Type Cover by kernel input name. Missing or inaccessible signals return unknown, not a guessed detached state. No permission changes or input capture. Automatic control density now consumes this bridge. Settings > Appearance offers Automatic, Desktop, Tablet and Large, saved per profile. Unknown native posture falls back to touch capability. Two consecutive readings debounce attachment changes.

Larger Player transport hit areas, app menus, settings, dialogs, checkboxes, sliders and scrollbars; narrow transport row remains scrollable. Preserve video and existing seek/volume colours. Desktop density unchanged.

TV source buttons, view selectors, programme actions, search and radio tools receive density-dependent touch targets. Keep existing guide layout, mini-player and station tuning behavior.

DVR actions, categories and inspector tabs; Studio tools; library filters and Home/sidebar context menus sized for touch. Timeline geometry and media card layout preserved.

Portrait and landscape follow the operating system's rotated display and actual window viewport. Touch layouts adapt guide details, library columns and menu bounds without rewriting saved layouts or restarting playback. Long-press a Player toolbar button to open its customisation menu; moving your finger cancels the hold and starts drag when unlocked.

Right-click or long-press a Metro Player toolbar button to customise its label and colour independently of position. Custom colours choose contrasting text automatically; the original action remains attached. Restore an individual appearance or reset the whole layout. Profile-local; no HTML execution yet.

Profile-local background colour and font tokens are available in Appearance. Notifications are off by default, opt-in for four-second bursts, and recorded in a bounded local history in Settings > Tools > Server > Diagnostic Centre. Export notification text and review before sharing; common credential and path patterns are redacted. Existing detailed scan and server reports remain separate.

Blu-ray chapter browser exposes confirmed chapter indices and timestamps where unambiguous, and a longest-playlist selection shortcut (not a guarantee of the main feature). No authored interactive Blu-ray menu support yet. The ten-build source batch is documented in [acceptance checklist](docs/BATCH_1.205-1.214_ACCEPTANCE.md); installed acceptance is pending.

## Getting Started

1. Open **Library**, select **Movies** or **TV Shows**, and choose **Add Folder**.
2. Browse your indexed media and open a title for details or playback.
3. Use **Player → Settings** to adjust playback, subtitles, audio and picture options.
4. Open **Live TV**, **Radio** or **DVR Centre** to access the other entertainment and media tools.

## Compatibility and Documentation

DK Media Window is under active development. Codec coverage, hardware reception, online metadata, streaming services and advanced editing capabilities depend on the installed runtime, equipment and source availability. Not every format or device has been verified.

- [Linux installation and technical guide](docs/PORTABLE_LINUX.md)
- [Project roadmap](docs/ROADMAP.md)
- [Universal media format roadmap](docs/UNIVERSAL_FORMAT_ROADMAP.md)
- [Contact DK Softworks](CONTACT.md)

## License

Copyright © 2026 DK Softworks.

DK Softworks' original software is free for personal and business use under the [DK Softworks Original Work License](LICENSE). Selling, paywalling or repackaging the covered software for distribution requires prior written permission. Third-party components retain their respective licenses; see [Third-Party Notices](THIRD_PARTY_NOTICES.md).

### Library availability and touch controls

Disconnected native volumes are excluded from the visible library, including Favourites, while cached metadata and profile history remain stored. Mount topology is checked every three seconds, with live tile faces and navigation history invalidated on availability changes. Reconnect at the original mount path to restore visibility; a changed device identity may require the existing incremental scan. Live tile arrow targets are enlarged up to 44 CSS pixels and remain visible on touch-capable devices. Local films prefer a main English soundtrack unless a saved manual selection takes precedence. The volume slider and speaker use white (0–50%), yellow (above 50–100%) and red (above 100%). Muted uses a white speaker with a red X. The numeric volume display remains white.

### Calendar icon

The existing window silhouette with a DK monogram is generated from one master, not separately designed holiday artwork. Charcoal and purple is the permanent standard icon at every hour; the previous yellow artwork and day/night switching have been retired. Optional calendar events override the standard icon: Christmas on 24–25 December and 7 January uses the same red/green design; Russian, British, American and other holiday palettes are built in. Toggle Holiday Icons in Settings > Appearance. Disabling holidays always uses the standard charcoal-and-purple icon. The original Ubuntu desktop launcher identity is retained. Tile scrolling no longer changes volume; the main Player wheel control remains intact.


### 1.215.0 · Purple identity and Player toolbar repair

Default top: Windows, Picture, Audio, More. Default bottom: Up Next, Library, Open Files, Record. Guide stays conditional. Existing customised orders and per-button appearances remain profile-local; old untouched defaults migrate. One pointer gesture handles mouse, pen and touch, with a visible insertion target and durable drop commit. Windows uses purple, Picture teal, Audio rust, More charcoal, Up Next green, Library blue, Open Files burnt orange and Record red. Gold Metro accents and the standard calendar launcher artwork change to purple; holiday colours and launcher identity are preserved. No Home tile arrangement changes. Installed mouse/touch and launcher validation still required.


### 1.216.0 · DK MusicID phase 1

My Radio uses locally embedded song title/artist tags and optional timestamped `.musicid.json` files beside long recordings. Song data appears on the Player, Radio cards and existing live tile captions. Unidentified gaps retain the station recording title. No microphone, network recognition service or extra audio decoder is used. Acoustic fingerprint matching and automatic broadcast analysis are still planned. See [MusicID roadmap](docs/MUSICID_ROADMAP.md).


### 1.217.0 · Three-pane DK identity and Radio app workspace

Approved purple three-pane logo replaces the old four-pane vector master and Windows navigation glyphs. The Linux updater regenerates the installed PNG/ICO, calendar and desktop artwork from this master, keeping the desktop launcher ID and seasonal colours. Radio now has a recent-station shelf, artwork cards by default for new preferences, searchable known song metadata and a compact Now Playing bar with station favourite, Full Player and Stop controls. It uses the existing player and station audio; no additional decoder. Existing Home arrangements and explicit Radio view selections remain. Second-instance activation restores and focuses the existing window; installed startup and touch acceptance are still required. The full-library mini-player, song favourites and fingerprint recognition remain planned.


### 1.218.0 · Radio poster cards and list-first navigation

Radio migrates to Channel List by default, with only List and Cards choices; Live TV keeps its grid guide and separate preference. Radio cards have a uniform 2:3 artwork face, contained station logos, top-left favourites and a tap-to-listen surface, with right-click, long-press, keyboard and overflow access to Schedule and Station Wiki. Recently Played artwork is contained in fixed-size cards. Purple replaces residual gold highlights in the shared seek bar, viewing progress, favourites and tuned indicators. Windows tile colour is migrated once to the approved royal purple without changing other tile geometry or colours. Runtime visual and touch acceptance remain required.


### 1.219.0 · Home-style shelf arrows and VLC Blu-ray playlist browser

1.219.0: Continue Watching and Up Next shelf arrows match Home's 52px charcoal translucent controls, with centered SVG chevrons and zoom-corrected vertical alignment. Home controls and card layouts are unchanged; whole-card scrolling is preserved. VLC parity increment: Blu-ray playlist search by ID or duration, sort by number/longest/most chapters, keep unparsed IDs without invented times, retain selection and explicit play action. Interactive authored Blu-ray menus remain incomplete. Source syntax and isolated playlist/scroll fixtures passed; installed rendering, disc playback and touch verification pending.


### 1.220.0 · Cinema Home and live tile interactions

1.220.0: Cinema Home introduces an aligned 12-column layout: Watch Now (Continue Watching, Up Next, Discover), Media Centre (Library, Movies, TV Shows, Player, Favourites, Collections, Live TV, Radio TV), and Tools. All 17 tiles remain available. The previous layout is retained in its preset and copied to Previous Home Layout where named-layout capacity permits. Artwork captions use dark gradients and wrapped titles; utility tiles use charcoal with narrow colour accents. Library/View actions reveal on hover or touch; the displayed title opens its own details. Suggestions hold for 60 seconds (Continue Watching 90) and pause during interaction. Picture/Audio toolbar settings now toggle closed on the same trigger and use one outside-click owner. JS syntax, timer and 17-tile no-overlap fixtures passed; installed visual, touch and playback acceptance remain pending.


### 1.221.0 · Original Home restoration and Library arrows

1.221.0: Undo the Cinema Home redesign. Restore the saved pre-Cinema layout, including tile positions, dimensions, colours, locks and live preferences, using the previous named backup or an unambiguous saved preset. Do not migrate users who never adopted Cinema Home or who already switched layouts. Restore original Home artwork captions and utility styling. Keep Library/View actions, slower suggestions and settings menu toggles. Library shelf arrows are excluded from the higher-specificity legacy blue button theme and explicitly styled as translucent charcoal with centered SVG chevrons, hover/focus visibility and touch access. Source syntax checked; installed layout restoration and visual acceptance pending.


### 1.222.0 · Transparent captions, Home arrows and suggestion navigation

1.222.0: Remove only the coloured caption backgrounds on Home artwork and Live TV preview tiles, retaining existing text, sizing, positions, tile colours, artwork gradients and layout. Home arrows reveal on individual mouse/pen hover, keyboard focus or explicit first touch, and dismiss on pointer leave, outside tap or window blur; touchscreen capability alone no longer forces visibility. Discover suggestion dialog adds a direct Library action, closes before navigating, and uses Play and content-appropriate Details labels. JavaScript syntax checked; installed visual and touch acceptance pending.


### 1.223.0 · IPTV compatible playback

1.223.0: Automatic IPTV URL playback uses the same low-overhead continuous WebM encoding profile as the working Home preview (up to 480×270, 15 fps, VP8/Opus), through a dedicated token-scoped player endpoint without the preview's ten-minute duration limit. The preview retains its existing profile. One compatible-path reconnect precedes fallback to the existing native decoder; stall watchdog allows 45 seconds rather than 25 on the compatible path. Explicit playback formats, antenna, My TV and radio retain their existing paths. This is a new connection, not a transfer of the preview buffer. Source syntax and profile equivalence checked; real channel, decoder load and fullscreen acceptance pending.


### 1.224.0 · IPTV quality ladder and recovery

1.224.0: Automatic IPTV compatible playback starts at up to 640×360/24fps; existing network quality preferences 360/480/720 select balanced/standard/HD caps. Recovery steps down through compatible WebM profiles to the original 480×270/15fps preview profile, retries low once, then uses the existing native decoder. Source and 1080 retain the native path. Compatible reconnect replaces stale decoder jobs; native fallback unloads compatible source first. Stream statistics show the selected profile. Home preview settings and layout unchanged. JavaScript syntax and profile/fallback fixtures passed; live channel and installed acceptance pending.


### 1.225.0 · Hover-only live tile arrows

1.225.0: Remove all four tablet/large control-density rules forcing Home and sidebar navigation arrows visible, plus the sidebar any-pointer override. Both surfaces hide arrows and disable hit-testing by default; only the explicitly hovered or touch-revealed tile shows them. Actual pointer hit-testing clears stale hover states even during pointer capture; outside tap, Escape and blur dismiss controls. Keyboard arrow navigation remains available. Arrow appearance, size, layout and captions unchanged. Installed visual acceptance pending.


### 1.226.0 · Collection and series transport

1.226.0: Previous/Next player transport and context-menu actions navigate the recognized movie collection or TV series, independently of the queue. Automatic franchise membership is preferred over unrelated manual collections, with provider collection name preferred when available; custom collection ordering is respected. Duplicate movie editions collapse to the preferred available copy; unavailable/hidden files are excluded. TV episodes follow season/episode order. Boundaries disable transport buttons, and unrelated standalone files retain queue controls. Source syntax and movie/TV sequence fixtures passed; installed playback acceptance pending.


### 1.227.0 · Worldwide channel scanner

1.227.0: Add TV Settings → Channel Scanner, an opt-in whole-catalogue internet TV reachability pass with Start/Resume, Pause, Stop and Rescan All. One low-priority request at a time; main playback and hidden library pause scanning. Persist cursor, catalogue fingerprint and aggregate results; repeat after 24 hours on completion while enabled. Use existing safe network checker and disk cache; expand cache to 30,000 entries. Distinguish successful actual playback from reachable, offline, access denied and unknown. No deep decoder validation or external checker code included yet; no channels deleted or permanently excluded. Syntax and catalogue fingerprint fixture passed; installed scan and playback acceptance pending.


### 1.228.0 · Cinematic app icon

1.228.0: Replace launcher and packaged app branding with the approved cinematic DK Media Window artwork. The 512×512 centre crop of the approved image is stored losslessly as docs/assets/dk-media-window-brand.png; all existing PNG/ICO sizes are generated from it during runtime staging. Calendar variants retain existing dates and preference, recolouring the new artwork rather than reverting to the former window symbol. Fresh icon cache names and HTML asset versions preserve launcher identity and dock position. Installed acceptance pending.


### 1.229.0 · Player toolbar custom colours

1.229.0: Fix Metro player custom colours being saved but not displayed on upper app-bar actions. The legacy ID-specific toolbar colour rule now respects the saved custom background and contrast ink, including the Library/Windows action. Explicit custom styling follows each personalised action between rows and is removed on reset; existing settings and layouts are preserved. JavaScript syntax checked; installed colour/menu-state acceptance pending.


### 1.230.0 · Official MW monogram

1.230.0: Adopt the owner-approved single-colour MW monogram, using the exact 128-unit SVG path, 13-unit stroke, butt caps and bevel joins. Generate all packaged raster/ICO sizes with transparent background from the SVG; seasonal variants change only the accent colour. Keep the existing calendar, desktop ID, dock position, toolbar and Home arrangement. Fresh cache filenames replace the previous cinematic artwork. Christmas uses green and Halloween orange as single-colour accents. Installed verification pending.


### 1.231.0 · Shared colour personalisation

1.231.0: Shared transactional colour picker for Home tiles, Library sidebar tiles, both Player toolbars, Windows button settings and custom background. Common native colour input, preview, preset swatches, Apply appearance, Cancel changes and Restore original appearance. Draft changes are not saved until applied. Existing saved layouts and colours preserved; no logo changes. Draft validation and JavaScript syntax checked; installed visual acceptance pending.


### 1.232.0 · Live TV Favourites

Live TV Favourites: show a white outline / yellow filled star beside the tuned channel title in the full Player, and directly over the existing guide mini player. Remove the separate TV grid-guide Save action; retain channel card/list stars. Reuse the current profile's Saved Channels store and stable channel identity for IPTV, antenna, tuner and My TV, including antenna channel stepping. Cross-window storage changes refresh guide/card and tile favourite state. No Home layout or logo changes. Installed visual and playback acceptance pending.


### 1.233.0 · VLC automation and shortcuts

VLC automation and hotkey parity increment: use the existing Player/Library shortcut editors and declarative playback-script panel. Add profile-scoped shortcut and script storage (legacy owner keys retained), seven optional Library navigation actions, Library search, individual reset and validated versioned import/export, optional Player favourite and tuned-guide hotkeys, mute/unmute and relative volume script commands, full existing 0.25–3× speed list, dry validation and stale-media editor cancellation. Existing default shortcuts remain unchanged; imports never auto-run. No arbitrary new global accelerators or native engine changes. No Home layout changes. Source syntax and isolated validation fixtures passed; installed acceptance pending.


### 1.234.0 · Subtitle timing and disc navigation

VLC subtitle and optical navigation increment: TTML/DFXP plain-text captions support media-clock frame/subframe times, frame-rate multipliers, frame and explicit tick offsets, inherited parallel-container timing, ancestor end clipping and finite durations. Reject unsupported sequential, drop-frame, non-media and timed-span/animation semantics instead of silently mistiming. Keep bounded XML, escaped plain text and existing renderer. Blu-ray preserves authoritative chapter counts even when duration is unknown and suppresses times from malformed, duplicate or unordered marks; longest-playlist shortcut requires known duration. DVD VM actions remain bound to the originally opened media item. Full native interactive menus, live teletext decoding, TTML styling and physical disc verification remain open. Reference: https://www.w3.org/TR/ttml1/. No Home layout changes. Source syntax and isolated model fixtures passed; installed acceptance pending.


### 1.235.0 · White Player toolbar lettering

Player toolbar colour correction: all nine Metro Player actions retain white lettering and white currentColor glyphs in either toolbar, including light custom backgrounds, menu-open states and saved layouts. The Player-specific colour preview uses white ink; other shared colour-picker users retain their existing contrast logic. No changes to backgrounds, action order, Home, Library tile styling, transport status icons or favourite stars. Source syntax and scoped colour checks passed; installed visual acceptance pending.


### 1.236.0 · Borderless Player favourite star

Full Player Now Playing favourite star is a bare white outline or gold filled glyph, including selected, hovered, active and focused states. Override both the legacy and Metro important-layer rectangular button styles; retain keyboard focus with a glyph glow and underline rather than a box. Preserve its existing click target, title position, saved state and profile storage. Mini-player star and all other buttons, Home and toolbar colours unchanged. Installed visual acceptance pending.


### 1.237.0 · World Radio

World Radio first stage: automatically fetch up to 20,000 Radio Browser entries when Radio TV opens; deduplicate exact stream URLs and stable UUIDs; use a bounded native disk cache with 12-hour freshness and stale-cache fallback. Add World Radio source alongside local radio networks, existing list/cards/search/category/language filters, lazy safe logo loading, profile-specific station favourites and recent listening, and audio-only tuning through the original network grant/proxy. Public network destination validation applies at tune time. No account, extra decoder, Home layout changes or removal of AM/FM/My Radio. Catalogue limit is not a verified playable count; server availability, actual audio/codec support, internet station live metadata, local/decade filters, additional directories, DVR and Home live tiles remain to be implemented or verified. API reference https://docs.radio-browser.info/. Source syntax and model fixtures passed; installed acceptance pending.


### 1.238.0 · Radio navigation, visualiser and filters

Radio TV: tune in-place from station cards, lists and recent stations, keep existing mini bar and only open Full Player on explicit request. Restore the decoded-audio visualiser inside the radio face; circular mode falls back to spectrum for radio, not music. Add dedicated Radio Guide return control and route tuned station back to radio browser without stopping playback. Fix internet-radio programme rendering. Add World Radio country, region, genre, language and decade-tag filters. Existing Home layout unchanged. Installed audio, visualiser, directory and navigation acceptance pending.

### 1.239.0 · Radio catalogue resilience and white queue cards

World Radio catalogue scan: use the Radio Browser DNS pool and fixed de1 fallback, keep the last usable catalogue if the scan fails, and display cached status, directory entry count and last successful scan time. The Scan World Radio action refreshes catalogue entries, not individual stream reachability. Pure white Player queue cards in all interaction states with dark readable labels; retain current-item highlighting and artwork. No Home layout changes. Independent directory sources, per-stream scanning and installed playback/visual acceptance remain pending.

### 1.240.0 · Live internet radio metadata

World Radio live song information: request ICY metadata on initial direct HTTP(S) audio streams, remove interleaved metadata bytes before decoding, and display broadcaster-supplied artist/title in the existing Player and Radio Guide mini bar via the authenticated programme bridge. No separate player or metadata account. Unknown artist is left blank; unsupported stations and HLS retain the ordinary broadcast display. No Home layout changes. Live broadcaster and installed decoder acceptance pending; HLS timed metadata and song recognition are not included.

### 1.241.0 · Radio cleanup, track chapters and audio recording

Radio Player cleanup: hide duplicate Now Playing footer during radio, relocate the existing favourite button to the station heading, retire Player resize/reset buttons without changing other dialog sizing, and keep the radio visualiser and Guide return. My Radio reads embedded timed artist/title chapters in addition to existing .musicid.json track sheets and single-song tags. No guessed track names; recordings with no track metadata display Song information unavailable. Record now selects audio-only WebM/Opus for radio using the existing player capture and recording finalization. Installed playback, recording and UI acceptance pending. Full radio replay and recognition of untagged recordings are not yet implemented. Home layout unchanged.

### 1.242.0 · Radio replay and timeshift

Radio replay stage: extend the existing bounded 60-segment rolling buffer to World Radio and eligible My Radio grants. Encode audio-only segments; build seekable local WebM/Opus snapshots from completed segments; add buffer status, pause live, replay and return-to-live controls. Do not label old audio with current live song metadata. No Home layout changes. Buffer uses an additional upstream connection for internet streams; replay snapshot is finite and returns to live at its end. Installed FFmpeg encoder, station and UI tests pending; live tiles, song recognition and independently sourced directory scanning remain outstanding.

### 1.243.0 · Radio station navigation

Radio navigation: Previous/Next in the Radio Guide mini bar follow the current filtered station order across pages; Full Player Previous/Next on World Radio follow alphabetical stations in the current country, while My Radio retains its network order. Full Player radio face opens the guide for World Radio. Preserve existing player position and queue surfing behavior, retain replay eligibility on local radio station steps and wheel selection, and allow seek bar and ten-second skips during recorded replay only. Radio recents include confirmed listening from the Player. No Home layout changes. Live tiles, independent directory providers and acoustic recognition remain pending; installed station and decoder acceptance pending.

The Full Player now uses a searchable, paginated rectangular station menu rather than the radial wheel. It lists local radio networks and already loaded World Radio stations, highlights the current station, and supports cross-network tuning. No Home layout changes. MusicID acoustic recognition remains outstanding; no song titles are guessed for untagged recordings.

### 1.244.0 · Reference radio mini bar and bare favourites

Owner-approved radio mini bar reference: neutral #212121 rounded single row, small radio glyph and station text left, independent equal-track centre for Back/Play-Pause/Next, bare favourite and Full Player/Stop text actions right. Radio pause/resume controls the existing Player without opening it; Stop stays separate. Global glyph-only favourite styling across Player, queue, library, radio, TV guide, sidebar and Home tiles, with saved colour and keyboard focus indication preserved. No other Home layout changes. Source checks passed; actual installed visual comparison and playback testing pending.

Radio mini bar volume: bare speaker glyph before favourite; transient slider shares the Player's actual volume, including the supported boost range. No extra permanent row or independent audio level.

### 1.245.0 · Compact workspace controls

Radio country, region and genre filters, card/list icons, matching station count and page navigation share one compact toolbar. Language, decade, clear filters and directory scanning remain in Radio Settings. First/previous/next/last page and direct page jump are available for TV and Radio; disabled end controls remain visible. Shared white SVG card/list controls begin with library and guide views. Remove the branded bottom strip and its reserved height. Narrow windows retain horizontal access to the toolbar. Installed Chromium visual and playback acceptance pending.

### 1.246.0 · Standard Radio transport

Replace the experimental Radio Guide mini bar with the normal player-style purple timeline, original white transport glyphs, inline yellow volume slider and white percentage. Station navigation, start/stop, favourite and Full Player remain available; move the transport slightly left. The guide timeline reflects actual player progress and is read-only; unknown-duration broadcasts show LIVE, and replay seeking remains in the Full Player. Remove the duplicate yellow station-card progress indicator, retaining the Full Player timeline. Normal movie and TV playback layout remains unchanged. Installed visual and playback acceptance pending.

### 1.247.0 · Radio guide return and worldwide Home rotation

Explicit Stop from the Full Player ends radio playback and returns to the Radio Guide; background stop and profile shutdown do not navigate. Preserve the existing radio filter context when returning, locate the stopped station when it matches, and fall back to the Radio Guide if the original stream grant is unavailable. Home and sidebar Radio tiles now load World Radio without opening the guide, rotate across worldwide and local radio with favourite/recent weighting and short-term repeat avoidance, use directory artwork or a fallback station mark, and route internet stations through the existing validated World Radio tuner and preview grant. Rename Radio TV to Radio. No new station directory provider or acoustic recognition. Installed visual, stream and navigation acceptance pending.

### 1.248.0 · Consistent guide and personalisation controls

Remove the Grid Guide option and its render path from Live TV; retain Card and List views and migrate legacy grid preferences to List. Preserve channel pagination and programme details. Give favourite stars and colour presets a shared semantic CSS layer with priority over generic menu button surfaces. Favourite stars use bare white outlines and filled gold when saved, with no surrounding button surface and a visible keyboard-focus indication. Restore all seven existing preset colours in the shared transactional colour picker, retain selection highlighting and Apply/Cancel/Restore behaviour, and fill the custom colour input. No new palette or playback behaviour. Installed visual acceptance pending.

### 1.249.0 · Mirrored Media Window identity

Replace the connected MW hourglass with the owner-approved upright M and reflected W, separated by a tapered horizontal mirror line. The scalable single-colour master preserves the approved silhouette and omits photographic glow for crisp small-size rendering. Update launcher cache names, Player Windows action, Home glyph, profile/empty-screen art and favicons; retain seasonal palette rules, desktop ID, dock ordering, existing updater and all playback controls. Raster assets are regenerated from the vector during the existing Linux update. Installed visual acceptance and version tag publication remain pending.

### 1.250.0 · Clickable live tile favourites

Home and sidebar live tile stars now subscribe to radio-specific favourite events as well as ordinary library/TV favourite events, including changes originating in the guide or another window. Repaint immediately after mouse/touch and keyboard favourite actions. Sidebar click suppression no longer intercepts a visible favourite. Raise the transparent hit target above live artwork and arrows without adding a box or changing the tile layout. Installed Chromium pointer/touch acceptance pending.

### 1.251.0 · VLC TTML sequential timing

Support finite sequential TTML body/div paragraph blocks in the original plain-text subtitle decoder. Each sequential child starts relative to the previous active end; nested containers, explicit duration/end and ancestor clipping are handled, retaining parallel timing. Reject untimed sequential paragraphs rather than guessing their duration. Timed inline spans, styling, animation and non-media time bases remain unsupported. Reference: W3C TTML1 third edition §10.2.4 and media time semantics, https://www.w3.org/TR/ttml1/. No player or Home layout changes. Browser regression fixtures added; installed acceptance pending. Synchronize host version with development gate after intervening 1.250.0 changes.

### 1.252.0 · VLC external subtitle loading parity

Use the subtitle converter's single supported-extension registry for the Player file chooser and manual file validation. Restore manual access to PJS, AQTitle, MPSub, RealText, JACOSub, VPlayer, UTF, WebVTT and recognised legacy TXT content already supported by the converter. Reject files above the existing 8 MiB text limit before reading. Original ASS/SSA native styling, encoding, frame-rate settings and sidecar behaviour remain unchanged. Add regression fixtures for registry and chooser integration. Installed acceptance pending.

### 1.253.0 · Permanent white Up Next cards

Restore pure white (#FFFFFF) on both the queued-item row and its playback button, including the current item and hover/keyboard/pressed states. Exclude queue controls from generic Metro menu button styling; enforce the card surface in the existing priority semantic-controls layer. Retain the red current-item outline, dark readable text, bare dark unsaved and gold saved favourite stars, red remove glyph, drag/drop indicators, artwork and card geometry. Add browser computed-style regression fixture. Includes prior 1.251.0 and 1.252.0 VLC subtitle increments; no new VLC feature or playback changes in this visual repair. Installed acceptance pending.

### 1.254.0 · Secondary toolbar personalisation and VLC timed subtitles

Extend the existing Metro personalisation experience and shared seven-colour picker to the eight expanded More menu headings, their generated action buttons, queue file/play-order/folder buttons, and selected stable Library toolbar actions. Right-click, keyboard context menu and touch long-press expose labels, colour previews, Apply/Cancel/Restore, group-local reordering, group lock and layout reset. Store validated choices in the current offline profile; move original nodes and preserve their existing handlers, action identities, disabled state and Server status light. Existing primary toolbar and Home/sidebar editors remain in place; dynamic contextual/media-card controls and arbitrary third-party menus are not yet covered. Preserve white queue cards. VLC increment: timed parallel inline TTML spans and line breaks are clipped to their ancestors, split at timing boundaries and converted into bounded plain-text WebVTT cues. Sequential inline containers, animation, full styling and native broadcast teletext remain outstanding. Syntax checks and secondary layout model checks passed; browser fixtures added, installed UI and media acceptance pending.

### 1.255.0 · VLC subtitle, caption and continuous-audio compatibility group

Extend the original TTML decoder with explicitly timed sequential inline spans (including finite nested sequences), fractional offsets without a leading zero, existing parallel spans and ancestor clipping. Ambiguous untimed sequential children and animation remain rejected. Improve synchronized LRC: empty time markers clear lyrics, identical timestamps group and deduplicate lines, and short intervals are not artificially extended. Avoid repeated scans of duplicate timestamps in legacy dialogue. Reject reversed SRT timing, skip reversed ASS dialogue, and enforce the existing byte limit for every text encoding. Adjacent .sub and .xml are offered only for recognized text subtitle signatures, not binary VobSub or unrelated XML; newer rescan requests supersede older results and unreadable preferred sidecars no longer block remaining choices. Expand native subtitle track selection to SubViewer/SubViewer1, MPL2, JACOsub, PJS, VPlayer, Spruce STL and demuxed EIA-608/CEA captions where the bundled FFmpeg can decode and convert them. Report empty converted tracks/teletext pages instead of claiming success. Continuous audio discards stale warm decoders after seeks outside the preload window, checks source presence, and avoids a handoff at the auxiliary decoder's end. No new menus, layout, dependencies or sample-accurate gapless claim. TTML reference: https://www.w3.org/TR/ttml1/ (time containers). Syntax, synthetic subtitle/sidecar checks and system FFmpeg decoder inventory verified; installed media, physical devices, real native subtitle extraction and full browser tests pending. Live teletext and interactive optical menus remain partial.

Live TV and Radio navigation hotfix: remove the obsolete gridChoice.dataset assignment that threw a ReferenceError during first guide initialization following the Grid Guide removal. Retain Card and List views. Refresh guide script cache version. Installed navigation acceptance pending.

### 1.256.0 · Direct Radio Guide navigation

Retain the 1.255.0 guide initialization fix. Home and sidebar Radio tiles open the Radio Guide before waiting for the native preview release, including the first touch. Preserve the Home autoplay preference and selected station handoff; wait for preview release before playback, and avoid tuning after the guide is closed or replaced. Favourite and arrow targets retain their separate actions. The existing local updater no longer attempts Git version tag publication. No new layout, controls or codec changes. Installed navigation acceptance pending.

### 1.257.0 · VLC advanced text subtitle appearance

Extend existing text subtitle settings with weight, italic/upright, underline, horizontal placement, more text/background colours, and a thicker outline. Use bounded CSS values; vertical and horizontal placement retain independent original cue geometry and can be restored separately. Existing bitmap and libass-burned captions retain source styling. Synchronize desktop host version. No new dependencies or unrelated layout changes. Source and isolated style model checks passed; installed Chromium rendering, live teletext, full authored optical menus, and complete VLC parity remain outstanding.

### 1.258.0 · VLC authored DVD menu entry points and Lua volume

Expose the native DVD VM subtitle, audio, angle and chapter menu calls alongside root/title; allow these entry points to reopen expired sessions and keep existing owner/media token validation. Clear the old snapshot when calling another menu. Preserve the bounded snapshot renderer and explicit title handoff: full moving menus, continuous VM playback and applying every authored audio/subtitle/angle selection are not claimed. Discs without the requested authored menu report an error. VLC Lua volume increment/decrement now uses 32-unit steps, with finite numeric input and the application's existing 0–200% limit. References: libdvdnav DVDMenuID_t (https://fossies.org/dox/xine-lib-1.2.13/dvd__types_8h.html), VLC Lua README (https://github.com/videolan/vlc/blob/master/share/lua/README.txt). JavaScript syntax and source wiring checked; Python/Lua runtime and physical media acceptance pending.

### 1.259.0 · VLC native live teletext path

Enable selectable DVB teletext captions for native-decoded network video when the probe exposes a DVB teletext track and the bundled FFmpeg includes libzvbi_teletextdec. Decode bitmap teletext into the existing sub2video compositor, with automatic subtitle page or validated 100–899 page selection. Existing native playback restart/fallback, stream grants, local-file timed-text extraction and subtitle toggle remain intact. This does not implement a full interactive teletext browser or captions in browser-only/compatible-preview paths that do not expose the native subtitle track. System FFmpeg decoder options and changed JavaScript syntax checked; actual network broadcast, bundled decoder and installed compositor acceptance pending.

### 1.260.0 · VLC Lua player controls and continuous audio reliability

Extend the trusted Lua bridge with modern player time, fractional position, rate, absolute and relative seeking, supported speed steps and basic item metadata, plus legacy rate get/set. Use the existing bounded same-user playback RPC; reject unsupported speeds, non-seekable live playback and malformed numeric requests. Relative seeks are calculated atomically against the current player state and clamped within the seekable duration. Continuous audio handoff rejects ended/seeking auxiliary decoders, retries synchronization on time updates and clears on remote seeks; it is not sample-accurate gapless playback. Lua API reference: https://github.com/videolan/vlc/blob/master/share/lua/README.txt. JavaScript syntax and command validation fixtures checked. Installed Lua and audio acceptance remain pending.

### 1.261.0 · VLC DVD first-play and pointer navigation

Add native DVD VM reset/first-play and menu escape/resume commands; resume only in the established disc session. Native mouse selection updates the authored highlight, separate from activation, with bounded hover requests and a queued click while hover is busy. Preserve reported authored angle when handing a selected title and chapter to the existing playback engine. Keep existing source grants and bounded snapshot rendering. No continuous VM video/audio, full resume position, Blu-ray menu engine or exact subpicture composition claim. Native APIs checked against libdvdnav header: https://sources.debian.org/src/kodi/2%3A21.2%2Bdfsg-4/libdvdnav-embedded/src/dvdnav/dvdnav.h/. JavaScript syntax and source wiring checks passed; installed DVD VM and Python execution remain unverified.

### 1.262.0 · VLC Blu-ray angle and authored chapter reliability

Correct one-based camera angle selection to FFmpeg's zero-based libbluray index (chapter input remains one-based). Read native authored chapter start times for Blu-ray images and drives using the libbluray title/chapter structure; bound directory timestamps to 16,000 entries and reject incomplete, nonzero-origin, out-of-range or unordered chapter tables without discarding the authoritative count. Existing grants and folder MPLS parser remain intact. Sources: https://ffmpeg.org/doxygen/trunk/bluray_8c_source.html and https://github.com/ShiftMediaProject/libbluray/blob/master/src/libbluray/bluray.h. JavaScript syntax and isolated angle/chapter model checks passed. Native Python ABI, real media and full authored interactive Blu-ray menus remain unverified or incomplete.

### 1.263.0 · VLC native bitmap captions and Blu-ray menu diagnostics

Expand the existing native bitmap compositor to Blu-ray PGS, DVD bitmap subtitles in regular files, and XSUB, including per-codec decoder availability checks. Preserve local browser-based MKV caption support and native playback fallback. Add read-only libbluray 1.1+ capability inspection for authorized Blu-ray folders, images and drives: HDMV/BD-J title counts, first-play/top-menu availability and Java runtime status. Bound the subprocess, reject unexpected ABI versions and invalid results, and ignore stale dialog responses. This does not execute BD-J applications or implement an interactive menu renderer. Source: https://videolan.videolan.me/libbluray/bluray_8h_source.html. System FFmpeg decoder inventory and JavaScript syntax/model tests checked; actual subtitle composition, bundled libbluray ABI and physical media remain unverified.

### 1.264.0 · VLC Blu-ray chapter-relative playback timeline

Use native libbluray authored chapter information for explicitly selected playlists in folders as well as images and drives. When a complete validated chapter table is available, derive the remaining segment duration and rebase chapter marks to the selected chapter, retaining authored chapter numbers. Avoid displaying full-playlist MPLS fallback chapter marks or duration for later-chapter starts when the native table is unavailable; preserve demuxer-reported metadata in that case. Existing FFmpeg chapter and angle arguments, grants and folder fallback parser retained. Reference: https://ffmpeg.org/doxygen/trunk/bluray_8c_source.html and https://videolan.videolan.me/libbluray/bluray_8h.html. JavaScript syntax and isolated segment timeline cases checked. Actual optical playback, seek behavior, native ABI and full interactive disc menus remain unverified or incomplete.
