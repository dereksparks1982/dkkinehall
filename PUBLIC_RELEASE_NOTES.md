## 1.151.0: Programme information and on demand

- Separate synopsis and technical information, local live-to-on-demand switching including Pause, guide On demand button, translucent sliders, single-pass radio audio, canonical movie metadata retry with verified Minecraft IMDb identity, Player tile hover refinements. Native playback and metadata verification pending.

## 1.150.0: Interactive media tiles and TV viewing history

- Continue Watching tile playback with real progress, radio station hover audio, My TV 60-second opt-in prompt. Up Next unchanged. Native acceptance pending; Player tile frame mirroring and hover audio are included, but not full frame-rate video.

## 1.149.0: Shared My TV channel streams

- One fast WebM producer per active channel, bounded keyframe-aligned joins, idle handover grace, full Player tile navigation and targeted schedule lookup. Native verification pending; original-codec Direct Play and full prefetch remain pending.

## 1.148.0: Fill Window and faster local TV tuning

- Fill Window, proportional and manual scaling. Hover audio on both Live TV tiles. Single-pass local WebM fast playback and schedule reuse, with existing compatibility route. Native verification pending; exact warm handover and original codec direct copy not yet implemented.

## 1.147.0: Shared audio visualisers

- Six selectable real-audio modes, adaptive spectrum mapping, green/yellow/red defaults, peak indicators, settings, rotation and translucent Player tile overlays. Native audio/visual acceptance pending.

## 1.146.0: Proportional Windows dashboard fit

- Fit the existing tile arrangement to available width and height, center the workspace, retain minimum tile size and scroll fallback. Enable fit once on the active layout, retain all saved layout content and the manual off switch. Native visual acceptance pending.

## 1.145.0: Complete paused-player auto-hide

- Hide the entire seek and transport overlay together while paused; keep main Metro app bars visible. Restore on input, preserve existing delay preferences and playing-video behavior. Native visual acceptance pending.

## 1.132.0: DK Media Window and independent live tiles

- Public application name is now DK Media Window, formerly DK Kinehall; the approved gold icon, Windows workspace, existing installation/executable, repository, application IDs and data remain compatible. Each rotating tile owns an independent timer: most 24–48 seconds, Discover 35–60 seconds, Continue Watching 10 seconds in shelf order, live television 90 seconds of playback, Player snapshots 4 seconds. Small previous/next controls appear on hover or keyboard focus, with bounded history and no layout changes. Live TV can revisit recent channels; Player remains a live snapshot rather than a slideshow.
- Existing DK Kinehall updater and installation paths intentionally retained. Native visual/playback acceptance pending.

## 1.131.0: Library and Player live tiles, guide-first tuning

- Library live tile cycles through the complete eligible movie and TV episode catalogue; left-click opens Library and right-click opens the shown title. Player live tile uses the current decoded picture, station art or cached library artwork, updating every four seconds while Windows is visible; click returns to Player and its menu includes Stop playback. Radio TV and Live TV preview clicks tune in the existing player without leaving the guide, select the exact channel and scroll to it. Existing dashboard geometry and preferences remain unchanged.
- No second decoder for Player tile. Native visual/playback acceptance pending.

## 1.130.0: Windows live television and radio station wheel

- Windows Movies tiles rotate independently of Discover, ignore stale focus and fall back to title when artwork is unavailable. Live TV tile previews one muted low-resolution stream from indexed My TV, saved antenna channels and known tuner/IPTV sources, advances after 90 seconds of decoded playback, skips failures and closes on navigation. Left-click the radio face for a radial selector of available My Radio stations, with network tabs, station artwork, paging, keyboard and mouse selection, and Radio Off. Existing dashboard geometry and preferences retained.
- A busy antenna tuner is not retuned by the tile; unsupported or inaccessible streams are skipped. Native playback acceptance pending.

## 1.129.0: Purpose-coloured extended player controls

- Apply purpose-based Metro colours to extended player menu categories and dropdown actions. Media blue, playback teal, audio orange, video magenta, subtitles gold, Studio purple, View green, settings blue; red for stop, reset, mute, record and other destructive/stop actions. More is purple. Preserve dimensions, controls, availability and keyboard navigation.
- Includes Windows rename, gold navigation and Up Next colours from 1.128.0. Native visual acceptance pending.

## 1.128.0: Windows navigation and Up Next colours

- Rename Home to Windows in sidebar, player and appearance settings. Use approved gold #ffc400 and original white four-pane/play glyph. Reset only the Windows button colour once, keeping existing sizes, layouts and internal routes. Restore Metro role colours on Up Next controls, including active-state outlines, without changing queue logic. Includes 1.127.0 headerless dashboard spacing.
- Native visual acceptance pending.

## 1.127.0: Single-screen Home spacing

- Remove the mounted Home heading and Add section button; keep Add section in the blank-space context menu. Recover vertical space from the header, outer padding, section margins and row gaps without changing tile geometry, saved positions, horizontal spacing, artwork or section names. Keep vertical scrolling only when content exceeds the viewport.
- Native visual acceptance pending.

## 1.126.0: Optional Home row extension

- Preserve the 1.125.0 Home layout, styles, tile dimensions and section placement by default. Allow deliberate drag or resize beyond six units into unoccupied adjacent screen space, preserving existing track sizes. Save explicit section extensions; on smaller windows, temporarily constrain them without discarding saved widths. Occupied neighboring sections are not moved or overlapped.
- No change to Home CSS or default section geometry. Native visual acceptance pending.

## 1.125.0: Home layout rollback

- Restore the 1.123.0 Home screen layout and tile sizing exactly; retain editable sections, live Radio, yellow icon, mixed sidebar tiles and secondary workspace styling.
- No reset of saved media or layout preferences. Native visual acceptance pending.

## 1.124.0: Metro layout freedom and workspace consistency

- Mixed default Metro sidebar sizes and filled Home-style glyphs with bottom-left captions; migrated untouched legacy tile dimensions while preserving custom arrangements. Full-width expandable Home sections with horizontal and vertical scrolling; six medium tiles can occupy one row. Metro appearance expanded across DVR Centre, Studio, TV/radio guides, settings, add-ons and collection dialogs.
- Existing navigation, recording, download, guide and editing logic retained. Native visual acceptance pending.

## 1.123.0: Gold Metro and custom layouts

- Customisable Metro sidebar tiles with shared collision packing, saved sizes/positions/colours, width resizing, locks and reset; editable Home section headings, no Clock tile or header clock; live Radio station artwork and exact-station tuning; horizontal player labels and redundant Metro Record hidden; approved yellow application icon.
- Home and sidebar preferences remain independent; legacy skin controls are retained. Removed groups move their tiles to another section.
- Native Ubuntu visual and radio playback acceptance pending.

## 1.122.0: Metro finishing details

- Icon-only upper and lower player app bars, unchanged actions, colours and dimensions; tooltips and accessible labels retained.
- Server and Settings medium defaults, one-time migration of unmodified small dimensions, server status lamp.
- Continue Watching Home tile actions use the existing library history store; dismiss preserves playback history and files. Mark watched and restart explicitly change history.
- Record Metro design contract for a future skin pack. Native rendering and playback acceptance pending.

## 1.121.0: Quiet scanning and navigation

- Hide routine scan progress by default; diagnostic banner toggle and Stop Scan remain accessible. Errors retained.
- Compact Home heading and spacing; tile dimensions unchanged.
- Fix native history sanitization dropping the Start route; canonical route keys, saved scroll state, menu-first Back and unified mouse/window command handling.
- Correct native window title version. Source checks passed; Electron navigation acceptance pending.

## 1.120.0: Metro player colour and sound

- Colour-coded upper app bar with solid icons; Home respects its configured colour.
- Optional Up Next panel controls follow functional Metro colours, with existing toggle and queue operations unchanged.
- Volume notice at the top centre of the shared video/radio screen, above other in-screen notices.
- Third startup note (440 Hz, 95 ms) is the default click and keyboard feedback. Original flashlight click is selectable in settings; startup sequence unchanged.
- Source checks and generated WAV validation passed; installed appearance and audio acceptance pending.

## 1.119.0: Matching Metro player app bars

- Four equal-width top actions in a single horizontal row, using the same height and spacing as the bottom action tiles.
- Removed redundant in-page player branding; native window title retained. Compact viewport-fit layout unchanged.
- Source assertions passed; Electron rendering and actual installed dimensions pending local verification.

## 1.118.0 — Metro player ergonomics

- Fixed Picture and Audio tiles opening and immediately closing due to a hidden Settings anchor; actual tile anchors and visible fallbacks.
- Compact equal-width stacked header actions, overlay More, smaller action bar and docked video fitted to available window height.
- Geometry and source validation passed. Full Electron installation and visual acceptance pending.

## 1.117.0 — Installation and catalogue repair

- Fixed the exact Live TV CSS aspect-ratio violation that caused 1.116.0 to roll back; the portrait card invariant remains in force.
- Added packaging preflight before installed resources change.
- Scoped Metro colour/shape precedence over legacy blue controls.
- Repair existing Farouk Omar identities automatically, including unchanged indexed files, while preserving manual overrides and playback history.
- Source-level validation; local runtime installation and full visual acceptance pending.

## 1.116.0 — Metro visual refresh

- Library tile always navigates to Library; media tiles retain exact displayed-title actions.
- Named Home groups, larger tiles, solid pictograms, Metro colour identities and optional player controls.
- Compact Live TV and redesigned My TV marks. Existing playback and broadcast engines retained.
- Source-level validation only; Electron visual acceptance pending.

## 1.115.0 — Metro Home and radio continuity

- Full-window Home, persistent tile drag/resize, collision reflow and direct media details.
- Stable wall-clock radio schedule for an unchanged station rotation; graphite player accents.
- MySpace-inspired HTML/CSS customisation roadmap; no upstream Metro 11 source copied because no licence is declared.
- Source-level geometry and phase assertions passed; Electron installation and hardware playback not tested here.

# DK Kinehall 1.114.0 Home, Library and unified DVR Centre

Promote the tile workspace to default embedded Home; preserve previous Home shelves and storage as Library. Remove Experimental and standalone Studio sidebar entries. Migrate saved tile layout; arbitrary tile colours, independent sidebar Home colour/size. DVR Centre exposes downloads/recordings and five editing workspaces with existing engines/projects; switching workspaces releases session-only preview resources. Add Midnight Sapphire default and three optional palettes, theme-matched spectrum and original three-note startup chime (autoplay may defer until first input). Avoid unnecessary favorite render, preserve scroll when filtered views refresh. Targeted verified Farouk Omar filename and 1962 title-year handling; existing records require metadata refresh, manual locks preserved. Source syntax and pure fixtures checked, installed UI/audio not executed. No local update or tag through connector.

# DK Kinehall 1.113.0 Experimental Start workspace and Hi-Fi spectrum

Add a separate optional Experimental dialog launched from a sidebar button, using Windows 8.1-inspired four-size tiles (1x1, 2x2, 4x2, 4x4), independent local layout, named and reorderable groups, multi-selection, desktop drag/drop, keyboard-accessible edit commands, move between groups, pin/unpin, per-tile colour and live-data toggles, four backgrounds, normal/compact/overview scales, and reset scoped only to Experimental. Tiles invoke existing Kinehall navigation; clock and server state use live data, no external desktop applications or OS shell replacement. No existing Home layout or library mutation. Shared spectrum retains white/blue/red full width and adds segmented illumination and timed peak-hold markers; no change to audio routing. Source syntax and pure packing/move/color fixtures checked; installed interaction, touch drag, visual and audio performance remain unverified. No local update or tag performed through connector.

# DK Kinehall 1.112.0 Russian tricolor spectrum order

Owner-requested white, blue (#0039A6), red (#D52B1E) sequence from left to right in the shared music/radio spectrum. Retain the 1.111.0 full-width column geometry, quiet-band baseline and live resizing. No audio routing or waveform changes. Source syntax and color/geometry fixtures checked; installed visual acceptance and local update pending. Prior 1.111.0 changes are included in this cumulative update.

# DK Kinehall 1.111.0 Full-width audio spectrum

The shared radio and music spectrum allocates 48 integer-boundary columns across the complete canvas, with sixteen red, sixteen white and sixteen blue bands. Quiet frequency bands retain a dim three-CSS-pixel baseline rather than disappearing; active bar height continues to represent measured frequency amplitude. First and last columns reach the canvas edges, spacing scales with device pixel ratio, and existing live resizing, waveform, audio routing and visualisation height remain unchanged. Source syntax and geometry fixtures checked; installed visual/audio acceptance pending. No local installation or tag performed via connector.

# DK Kinehall 1.110.0 Subtitle resilience, compact volume notice and missing artwork

Top-centre volume feedback matches playback notice typography, padding and border. PGS decoder supports bounded incomplete segment reassembly and recognises additional segment types; damaged packets reset the pending display set and recover at the next composition, with a diagnostic count instead of silently declaring full success. Memory and event limits remain enforced. Exact 1989 Miss Marple identity and both reported movie poster fallbacks (Wikimedia Commons historical Carmen reissue poster; TheTVDB Miss Marple artwork) use narrowly allowlisted URLs, without distributing artwork or merging editions. Provider lookup continues after metadata-only results, image errors or invalid image bytes; normal missing-art scan retries remain active. No manual artwork or source files changed. Syntax and source fixtures checked; actual movie subtitle track and installed download/render behaviour require local verification.

# DK Kinehall 1.109.0 DVR workspace grip and Studio draft composition preview

DVR now resizes its entire border-box within the remaining content workspace (including visible scan banner), converting pointer movement to CSS pixels at the actual page zoom. Custom sizes persist; full-width/full-height intent follows changes in viewport, and Reset restores fill. Studio's embedded page remains exempt from the floating dialog grip; ordinary dialogs already account for zoom. Studio gains side-by-side source and timeline monitors, draft composition preview for browser-decodable session-linked files, upper video layering, black gaps, trim/placement, clip fades, Web Audio gain and mixing, play/pause, start and approximate frame stepping, and preview-only track hide/mute/solo. At most eight simultaneously active preview clips, 640x360 preview canvas; native render sources require separate browser relink for preview, and export remains unchanged. No subtitle compositing, waveform/thumbnails, track locking, proxy or frame-accurate guarantee yet. Source syntax and pure layout/preview fixtures checked; actual Ubuntu UI/audio/video and local install not executed via connector.

# DK Kinehall 1.108.0 Radio artwork installer compatibility

Correct the runtime synchronizer's portrait invariant to permit only the two exact radio-scoped 4:3 artwork selectors introduced in 1.107.0. Preserve normal movie, television, queue and non-radio channel portrait validation and existing Home exceptions. Validate all current aspect-ratio rules with a source-level equivalent check and negative fixtures. Full installed runtime remains pending; no local installation or tag performed through this connector.

# DK Kinehall 1.107.0 Compact Radio TV and scan checkpoint repair

Radio defaults to a compact station list with independently remembered view, preserving the satellite grid and cards. Radio Settings opens an on-demand dialog for station management and AM/FM receiver controls; network navigation, search, favorites and listening remain accessible. Compact grid selection strip, smaller consistent landscape station logos, readable rows and Listen Live terminology. Preserve original user artwork, support valid WebP logos directly in Chromium rather than relying on Electron nativeImage decoding, cache successful remote PNG/WebP/SVG with bounded SVG retry, and use the existing pinned source and wiki fallback. Original logos remain dependent on source availability; no claim every station logo was retrieved. Fix IndexedDB completion callbacks to resolve without DOM Events, including scan journal checkpoint, so worker replies are cloneable. Existing scan journals and cancellation remain intact. No local runtime or release tag performed via connector.

# DK Kinehall 1.106.0 Shared scan banner alignment

Anchor the existing red Stop Scan / Stop Repair control at the far right of the full-width shared library status banner, using a dedicated trailing grid column. Progress text occupies the flexible left column and can wrap; the yellow progress bar remains beneath both. Apply the same grid layout on Live TV, Radio and DVR rather than allowing the page-specific block rule to override it. Cancellation handlers and scan logic are unchanged. Installed Ubuntu visual acceptance is pending; no local installation or release tag performed through this connector.

# DK Kinehall 1.105.0 Disc Studio ISO tooling, radio and seek repair

Owner-directed build takes precedence over TiVo rotation. Disc Studio native file pickers authorize ISO9660 data-image creation (folder input, volume label, level 3, Joliet/Rock Ridge via libarchive defaults), directory listing, extraction to newly created folder, readable payload verification and SHA-256 generation/comparison. Separate BSD-licensed system libarchive-tools (https://www.libarchive.org/), optional noninteractive Ubuntu provisioning in standard updater; no upstream code copied. No shell execution, source-tree link/special-file rejection, output staging/no overwrite, structural validation, bounded listing, cancellable child processes. Not bootable image authoring, UDF-only support, mounting, physical disc burning, BIN/CUE or full classic utility parity. Red/white/blue spectrum across music/radio, bold centered shared volume overlay above radio/status layers. Remove old Mafia/Definitive Edition seeded station definitions and one-time migration archives retired preset records, leaves source audio untouched; GTA networks retained. Local file seek coalescing, accumulated rapid skip targets, preview-only scrubbing until release, one bounded automatic MP4 decoder fallback when seek stalls. Actual Ubuntu playback, ISO roundtrip, installed engine provisioning and device performance pending runtime acceptance; source syntax only unless stated otherwise. TiVo remains next. No tag or local execution claimed.

# DK Kinehall 1.104.0 VLC parity: advanced A–B repeat

Extend existing session-only A–B loop rather than adding a competing transport engine. Playback and context menus expose exact original-source start/end editing (seconds or hours:minutes:seconds with up to three fractional digits), capture current position, validated range (minimum 0.5 s), zero for infinite or 1–999 additional repeats, seek to A, remaining-repeat notices and clear/cancel. Increment repeat count only after acknowledged seek; preserve existing source-clock/epoch validation and native/browser seek paths. Normal playback continues when the finite loop finishes; whole-file repeat/shuffle unchanged. Quick A/B commands remain infinite. No network/live/disc expansion. Millisecond input precision does not guarantee decoder seek/frame accuracy. Source syntax and isolated loop behavior fixtures only; installed playback and native seek acceptance pending. Next rotation focus: TiVo / Live TV and DVR, since the µTorrent increment was brought forward. No tag or local install performed through this connector.

# DK Kinehall 1.103.0 Plex / TinyMediaManager parity increment

Group matching movie title/year identities including alternate encodes/cuts on one visible representative; retain all files, block conflicting known provider IDs and obvious multipart files, retain strict TV duplicate evidence. Prefer measured resolution or labelled filename estimate, then existing probe quality comparator. Preserve same-cut history inheritance and alias favorite/collection membership to version groups. Movie/episode cards expose version selection; single click opens details, double click plays, whole-series double click resumes or selects first unwatched. Expand offline franchise map with Fast & Furious, Rocky/Creed, Indiana Jones, Alien, Terminator and Back to the Future. Collections gains collapsible Favorites, Automatic Collections and My Collections sections. Player menu triggers blue unless expanded/Settings active. Maintenance gains cooperative metadata completeness audit (artwork, description, genres, cast, year and classification) and journaled missing-only repair. Existing artwork choice/gallery retained. Follow-up source checks: version-aware collection membership and old edition menu, repair cancellation in the shared status banner, and routine incremental completeness scheduling. NFO import/export, actor-photo completeness and backdrop auditing remain planned; no claim of all-provider coverage or installed acceptance. No local installation or tag. Owner-directed combined Plex/TinyMediaManager increment; VLC remains queued.

# DK Kinehall 1.102.0 Player/radio controls and historical metadata repair

Owner-directed correction takes precedence over the VLC rotation. Shared Player status moves inside the video screen at upper right; reserve left title space and move live tools below a visible notice. Keep standard transport controls visible above My Radio artwork; wheel volume works over radio surface, Stop clears radio media source and preserves the station reference for retuning. Radio always selects real decoded spectrum bars, with late programme sync and audio graph initialization; music preferences unchanged. Single-click movie/episode details remain with a short delay for double-click playback, keyboard activation immediate. Explicit 1915 Chaplin A Burlesque on Carmen alias/IMDb identity tt0005077 (IMDb and Chaplin official filmography), do not merge the expanded 1916 edition; manual refresh rechecks classification. Attempt person photos even when an image flag is absent, then request approved remote provider artwork for verified Jellyfin credit IDs only, with existing cache and validation. This is not universal actor coverage; no SAG-AFTRA scraping or new dependency. Actual installed visualizer/audio, layout, native metadata provider responses and playback unverified; JS syntax checks only. VLC remains next; no local installation performed remotely.

# DK Kinehall 1.101.0 unified page search and top notifications

Remove standalone Search navigation; Home remains selected and its search/filter row is always present below Discover. Place shared scan/maintenance notification first in the content area, preserve Stop Scan, hide idle status, and keep active notices accessible on Live TV and DVR pages. Movies, TV and Favorites use the existing page-scoped library filters; Collections supports collection/member title search, with nonapplicable facet controls hidden. Home history shelves follow the active library filters. Live TV and Radio use their existing channel query at the top; DVR gains independent transfer search by name, label, type, state or output. Search shortcuts target the visible page search. Existing library filtering values remain shared across Home/Movies/TV/Favorites/Collections. Source JavaScript syntax checked; installed layout and interactive runtime verification remain outstanding. Owner-directed UI correction overrides the rotation for this build; VLC remains next. No local installation performed remotely.

# DK Kinehall 1.100.0 µTorrent Classic transfer control and reliability

Correct the Linux magnet handler Icon entry to reference the installed approved artwork. Add an optional paused start for permanent torrents, pin the destination for new permanent torrent jobs, refuse unavailable pinned paths, resume restored handles explicitly and report native checking state, ETA estimate, all-time transfer totals, known peers/seeds, tracker count, incoming connection state and helper errors. Native file priorities 0–7 are returned to the Files tab; old helpers show Unknown instead of guessing. Seed-rule controls show acknowledged values and automatic seed pauses release the active slot. Status polls are serialized. Existing resume data can still determine the saved path; mount identity protection and corrupted resume recovery remain incomplete. No preflight file-selection dialog, per-job destination chooser, file moving, new engine dependency or full parity claim. Source JavaScript syntax parsed; native compilation, actual transfers, Linux icon display and installation unverified. Owner-directed rotation adjustment: µTorrent moves ahead of VLC for this build; VLC remains next (1.101.0). No local update.

# DK Kinehall 1.99.0 DK Studio fades and timeline placement

Add persisted per-clip video fade from/to black and audio fade in/out durations, with trim-aware limits, undo/redo and actual native FFmpeg fade/afade filters applied before timeline placement and audio mixing. Splitting removes fades at the new internal boundary; shortening a trim proportionally bounds overlapping fades at render time. Timeline ruler click positions a visible playhead, optional snapping to clip edges, numeric time entry and move-selected-clip command; placement uses existing project history. Playhead is session-local. No cross-dissolve, alpha fade, composited program preview, keyframes, subtitle export or waveform generation in this increment. Existing 16-clip/two-hour render bounds and session relinking remain. No new dependencies, source-file changes or local installation. Owner-authorized; installed UI and actual bundled FFmpeg rendering unverified.

# DK Kinehall 1.98.0 DK Studio multitrack export foundation

Timed V1/V2 and A1/A2 timeline with ruler, zoom, auto or explicit clip placement, trim/split, per-clip volume/mute/exclude, 50-level session clip undo/redo and persisted edit properties. Native picker grants session-scoped source tokens; relink on reopen, existing browser source preview remains separate. Render actual MP4 H.264/AAC using existing FFmpeg conversion engine: black background, upper video overlays lower, timed clip trims, audio mixing with silence fallback and limiter, 480p–2160p, 24–60fps, quality presets, progress and cancel. Render only enabled video/audio clips (max 16, two hours); no subtitle compositing, transitions, keyframes, program preview, frame-accurate verification or Dockview yet. Export is staged beside selected new output, source stat checked and output duration/video/audio streams inspected before exclusive publication; no source modification. Source syntax checked; actual FFmpeg execution and installed UI not verified. Owner-authorized; no local update.

# DK Kinehall 1.97.0 automatic quality-ranked duplicates

Inspect only candidate groups using existing native FFprobe, one at a time, cache results by path/size/mtime/file node/volume, check file identity before and after inspection, retain exact SHA-256 fallback. Prefer resolution tier, then known video bitrate, audio channels/bitrate and track counts, with history/metadata as tie-breakers. Different encodings may be grouped only for matching known production/episode identity, no explicit provider conflict, matching detected edition labels and running times within at most two seconds (or 0.1% with 0.25-second minimum); all members must pairwise match. This is a conservative heuristic, not content equivalence proof: unlabeled alternate edits with near-identical running times can still match, and unknown years, distinct edits with differing lengths or failed probes can remain visible. No original file or history record deletion. Copy latest timestamped history to preferred available copy using a guarded transaction, retain original history; disconnected copies cannot supply history until available. Duplicate Manager shows actual inspected dimensions and track counts. Runtime probe/database/installed checks not performed; owner-authorized. Local updater still required.

# DK Kinehall 1.96.0 automatic exact duplicates and series editions

Replace routine duplicate dialogs with automatic non-destructive visibility filtering of same-identity, same-size media after sampled and full SHA-256 verification. Candidate reads are sequential, use validated assigned mounted paths, no-follow opens and stat checks, persist evidence guarded by catalog fingerprint, and avoid repeated hashing on unchanged files. Prefer copies with manual metadata and viewing history; all original records remain and another verified available copy can become visible if the preferred one is disconnected. Optional Duplicate Manager lists verified groups and can open their folders. No automatic Trash or deletion. Distinct cuts/encodings remain visible. Series grouping, artwork keys, metadata year selection and Up Next use year-qualified identities from filenames, show folders or metadata; explicitly different years cannot be relocation candidates. Unknown or incorrect years without usable identifying evidence remain a limitation; no universal provider-ID resolution or full migration of historic unqualified series artwork. Verification may take time for large matching files, runs while the library is visible and stops starting new reads during maintenance. Installed filesystem/IndexedDB verification not performed; owner-authorized, no local update.

# DK Kinehall 1.95.0 readable Player context menu

Unify the original right-click menu section labels, standalone actions, nested options and group captions at 16px bold with high-contrast white on the existing blue palette. Action rows share a 44px minimum height, aligned padding and wrapping for long labels; submenu arrows remain right aligned, checked states use gold accents, disabled options stay distinguishable, and the close control is unchanged. Scope is the Player context menu only. No playback, navigation or decoder changes. Installed visual verification not performed; owner-authorized. Studio multitrack work remains queued.

# DK Kinehall 1.94.0 VLC parity: precision seeking and speed steps

Add persistent short (1–5 seconds), medium (15–60 seconds) and long (90–600 seconds) seek intervals in Playback settings, defaulting to 3/30/300 seconds. Both directions available in Playback and context menus; six optional assignable hotkeys are unassigned by default to preserve user shortcuts. Use existing source-clock seek and disable extra jumps on live channels/radio. Keep original 10-second buttons and arrows. Expand playback rate choices to 0.25×–3×, including near-normal and finer steps; use the existing rate handler and report rejected rates. Audio behavior at extremes depends on engine. No native decoder changes or complete VLC parity claim; interactive authored disc menus, network transport and HDR/output coverage remain open. Owner-authorized; installed runtime not verified; no local update.

# DK Kinehall 1.93.0 unified programme guide

All Channels loads saved accessible local antenna lineups (cached only, no scan), existing public IPTV directories and My TV schedules; source filter separates Antenna, IPTV and My TV without losing the combined view. Radio remains separate. Grid, cards and list use a shared sorted 60-channel page with navigation instead of the previous first-250 rendering cap; online guide lookups target the visible non-virtual page. Show actual current-listing coverage and highlight current programmes; selected IPTV programme can be recorded directly via the existing DVR. Preserve grid scroll on ordinary refresh. No new guide provider, recording support for antenna/My TV, or guaranteed listings; existing import/source limits remain. Installed tuner, playback and layout verification not performed. Owner-authorized, no local update.

# DK Kinehall 1.92.0 DVR scheduled downloads and playlist refresh

Permanent URL, magnet and local torrent jobs support persistent one-time local start times, rescheduling, pause and start-now. Due jobs enter the existing concurrency-limited queue while Kinehall is running; overdue jobs start on next launch. Temporary streams cannot be scheduled. YouTube playlist refresh reuses the same job, original folder and yt-dlp archive, and optionally converts a watch URL with a playlist ID into an explicit playlist request. Files inspector displays completed file names (latest 300) and current entry progress, not a full pre-enumerated playlist. yt-dlp retries fragments/downloads and the coordinator retries recognizable transient network failures up to twice with 30/60-second delays. No external scheduler, new dependency, or installed runtime verification. Owner-authorized; no local update.

# DK Kinehall 1.91.0 DVR connection settings

Add a global Connections inspector tab with persistent concurrent job counts, native libtorrent connection limits, listening port allocation, DHT/local discovery toggles and optional unauthenticated SOCKS5 host/port. Custom native settings must be acknowledged before starting or restoring the torrent; old helper rejection is visible. Disable DHT/LSD and port mapping when proxy configured; proxy is not an anonymity guarantee. Changes require paused torrents. Fingerprint native helper sources during the local updater to rebuild changed helpers when compiler and libtorrent dependencies exist; retain the previous binary on compilation failure. No new dependencies or installed runtime/compilation verification performed. Owner-authorized; no local update.

# DK Kinehall 1.90.0 multiple local subtitle discovery

Expand the existing native sidecar reader to return up to eight matching text subtitles from the video folder and conventional Subs/Subtitles child directories, within a bounded IPC payload. Prefer remembered label/language, retain automatic CC-off behavior, allow explicit local subtitle selection and on-demand rediscovery inside the existing subtitle settings. Reuse the existing text conversion and subtitle sync engine. No online provider downloads or bitmap-sidecar support added. Owner-authorized; installed testing left to owner, no local update.

# DK Kinehall 1.89.0 local metadata and artwork sidecars

Add explicit per-movie/episode NFO and artwork import/export through the existing context menu. Import uses bounded XML with DTD/entities rejected, protects imported fields, preserves other values and history; export writes new same-basename NFO or poster sidecars with native confirmation and exclusive creation. Reuse native assigned-folder checks and existing artwork cache. Series/season NFO, batch or automatic NFO import, and wider Kodi tags remain future work. Owner-authorized; no installed tests or local update performed.

# DK Kinehall 1.88.0 native media folder monitoring

Add an opt-out native worker watcher on assigned mounted roots, recursive when supported by Node/Linux with root-only fallback and periodic incremental checks retained. Coalesce file changes (12 seconds quiet, at most 60 seconds during continuous changes), refresh mounted roots every 15 seconds, and schedule incremental scans including while the Player view is active. Watchers stop on opt-out or exit. Existing scan/metadata/cancellation safeguards and source scope remain. No new dependencies, no media-file writes. Watch delivery depends on filesystem/runtime support; moved-file history uses existing reconciliation, not a new guaranteed move tracker. Runtime tests left to owner. Owner-authorized build; no local update.

# DK Kinehall 1.87.0 owner-controlled release acceptance

Owner approval controls application build acceptance, versioning, release and local update eligibility. Test results remain informational; unperformed tests are not marked as passed. Existing codec binaries are retained unless a separately approved, checksum-pinned replacement payload is available; archive integrity, installation preflight and rollback safeguards remain. The application release is authorized. No runtime tests or local update performed for this policy change.

# DK Kinehall 1.86.0 automatic incremental library detection

Enable automatic scans by default for assigned folders with a one-time v2 preference migration; explicit opt-outs made in this version persist. Schedule a startup check and checks every 15 minutes while the library is visible and idle; request a check on detected reconnection or adding a folder through management. A disconnected source no longer blocks discovery on connected sources; mount guards and conservative incomplete-scan reconciliation protect disconnected records. Check missing metadata even for unchanged media while skipping complete existing metadata in automatic mode. Keep manual paused metadata checkpoints separate from automatic file discovery. Clear catalogue can repopulate with automatic detection on. Source regression checks and syntax checks only; installed Electron, native filesystem suite, UI performance, release tagging and acceptance remain outstanding. Release gate stays closed.

# DK Kinehall 1.85.0 performance regression runner and scan fixes

Add repeatable maintenance/test-library-performance.cjs using Node built-ins, production helper source, a 100,000-record search fixture, virtual-window and lookahead checks, cache URL lifecycle, scheduler gates, incremental verification, preview deduplication and journal resume. A separate temporary-filesystem test exercises the real native indexer; it is runnable locally but has not been executed in this environment. Fix duplicate preview packets arriving while a write is in flight, interrupted metadata planning, and persist pending classification on new/changed native records so cancelled category work can be picked up next scan. 209 source regression assertions passed plus five syntax checks here. Direct repository checkout and isolated Chromium navigation are unavailable in the execution environment, so installed Electron, real filesystem suite, IndexedDB worker and actual playback/scrolling acceptance remain open. The development release gate is not marked ready. No local update performed.

# DK Kinehall 1.84.0 database contention reduction

Use one readonly batch transaction for preview ID lookups. Scope reconciliation reads without a catalogue-wide write lock, computes changes outside the transaction, then revalidates live records in short 80-record write batches; unchanged scopes perform no writes. Avoid repeated scope application at scan completion. Read the small journal cursor rather than the full manifest on every progress checkpoint; existence checks use keys only and resumed metadata jobs skip replanning. Cursor progress is monotonic for a matching job token. Existing storage schema, playback history and manual metadata safeguards retained. Source syntax and mock scope/cursor checks passed; real Electron/IndexedDB timing remains outstanding.

# DK Kinehall 1.83.0 optional automatic media detection

Settings → Maintenance adds a persistent opt-in automatic detection checkbox, disabled by default. While the library is visible and idle, run an incremental scan of assigned folders every 15 minutes (first check after a minute). Skip disconnected sources by postponing checks until all assigned sources are connected; never auto-resume manual checkpoints, launch duplicate dialogs, or initiate full scans. Auto metadata targets changed/new items and has its own resume journal. Turning off cancels an automatic scan without cancelling manual work. This is periodic discovery, not a filesystem watcher; no background service or system startup changes. Source checks and scheduler fixtures passed; device/runtime verification outstanding.

# DK Kinehall 1.82.0 persistent metadata progress

Persist metadata task manifests and cursor in the existing IndexedDB store (separate per Movies, TV, all, incremental refresh and full refresh). Resume with the same action; revalidate file fingerprints, pause on disconnected source or offline status, checkpoint after attempts, and retain saved metadata on failure. Restart Metadata Refresh clears checkpoints only. Filesystem traversal restarts incrementally; no exact traversal cursor. A crash may repeat the current task; new files not in a resumed manifest are picked up on a subsequent scan. No schema change. Mock checkpoint, resume and cancellation tests and syntax checks; installed IndexedDB/Electron acceptance outstanding.

# DK Kinehall 1.81.0 development live scan publishing

- Native discovery emits newly inspected video records in bounded progress packets (up to 128 records); the host assigns the same source/category identity used for final discovery. The renderer coalesces packets, serializes additive catalogue writes in batches of 256 and throttles library publication. Existing unchanged files are not streamed again.
- Preview ingestion reads just the relevant record IDs and cannot mark missing files or exclude unseen records. Final discovery remains authoritative for reconciliation, fallback after failed preview ingestion, and scan totals. Cancellation retains committed discoveries. No new media count restriction, database schema change or dependencies.
- Source syntax and mocked queue/coalescing, serialization, final flush and failure fallback checks performed. Installed Electron IPC, IndexedDB contention, real-world scan throughput and scroll continuity remain unverified. Preview writes may be delayed by busy storage; final ingestion still performs a complete reconciliation pass. No local update performed.

# DK Kinehall 1.80.0 incremental library scanning

Normal Scan Movies and Scan TV enumerate assigned roots but reuse matching persisted native file fingerprints (path, root, size, modification time, inode/device and volume). Skip unchanged catalogue classification and unnecessary reconciliation/duplicate review. Full Scan explicitly bypasses verification cache and probes all selected candidates. Adding a folder scans only its category. Offline/incomplete scans retain missing-file safeguards. Incremental category verification targets new/changed files; metadata enrichment targets new/changed, incomplete or due records, including series art. Artwork presence checked by key without loading blobs. Persist attempt timestamps with fingerprint guard; retry incomplete records after one day and previously attempted complete records after 30 days; older complete records without timestamps are retained. Explicit Full Metadata Refresh remains available in Settings → Maintenance. Existing verified metadata, manual artwork and viewing history retained. An initial scan can still inspect files lacking matching stored fingerprints or fill a backlog of missing metadata. Full Scan is not automatically a Full Metadata Refresh. Source syntax and fingerprint/due-policy fixtures checked; installed scanning, IPC payloads, metadata provider behavior and UI layout require acceptance. No media file changes, library size cap or database schema migration.

# DK Kinehall 1.79.0 development poster read continuity and recovery build

- Promote a mounted poster into an already-running disk prefetch instead of re-reading its artwork. Start nearby grid cache reads immediately after mounting cards rather than waiting for observer callbacks. Coalesce artwork-save notifications into a single frame scan of mounted posters, keeping cache invalidation immediate.
- Recover failed display images with one retry of original stored artwork without deleting or overwriting the saved image. Count image loads, failures and recovery attempts in library diagnostics. Respect artwork-store write rejection (including manual artwork) in local and online provider return paths.
- Source syntax and mocked prefetch promotion, mounting, coalesced notification, and decode retry fixtures checked. Installed Chromium image decoding, IndexedDB timing, visual continuity and performance still need acceptance. Invalid or missing stored artwork may still show a placeholder. No library limits, dependencies, schema change or local update.

# DK Kinehall 1.78.0 development compact poster cache build

- Create optional smaller in-memory display copies of large artwork in an isolated browser worker using OffscreenCanvas and WebP. Original saved artwork remains unchanged and first display never waits for conversion. Limit the longest display-copy edge to 1152 pixels, preserve aspect ratio subject to integer pixel rounding, keep a copy only when smaller than the original, and skip obsolete or evicted blobs. One active conversion and at most 12 queued entries; pause new conversions during scanning, maintenance and pending visible cache reads. Unsupported, failed or timed-out worker paths retain original art.
- Deduplicate queued and in-flight requests for the same card; skip network requests when its poster is already present. Invalidate queued conversions when original artwork changes. Report compact copy count and worker state in library diagnostics.
- Syntax, aspect-ratio sizing, mock canvas conversion, no-upscale and original-preservation checks passed at source level. Actual Electron worker launch, encoding cost, visual quality at high zoom and installed scrolling/memory performance remain unverified. Compact copies are session-only and may soften large posters at high zoom. No saved artwork modifications, schema changes, dependencies or local update.

# DK Kinehall 1.77.0 development directional poster lookahead build

- Prefetch stored artwork beyond mounted cards in the current scroll direction (up to eight further rows, three behind, maximum 48 IDs per nearby grid window). Read low-priority batches of eight only when mounted reads are not queued; no speculative network retrieval for unmounted cards.
- Remember recent disk-cache misses for 30 seconds in a bounded 2,048-key cache; invalidate on artwork changes. Fill mounted blank posters when metadata refresh writes their artwork without rebuilding the grid or clearing existing images.
- Syntax, directional window, cache-miss expiry/eviction and prefetch scheduling fixtures checked. No installed latency or Electron runtime acceptance. Cached posters may still require disk/decode time following a large scrollbar jump; unavailable artwork requires retrieval. No library limits, schema changes, dependencies or local update.

# DK Kinehall 1.76.0 development poster continuity build

- Reuse poster object URLs across cards while the original Blob is retained in the bounded LRU cache. Reference-count visible images independently so cache eviction never revokes a URL still displayed by a card. Release disconnected cards after replacement instead of invalidating every poster before asynchronous filtering completes.
- Reconcile virtual grid child nodes incrementally instead of detaching/reinserting all retained cards each scroll. Preserve overlapping cards and their images, guard empty/overscrolled row windows, and keep speculative detail enrichment behind pending cached poster reads.
- Syntax, shared URL lifecycle, cache eviction while visible, detached-card cleanup, incremental node reconciliation and row-window fixtures checked. Actual Chromium decoding reuse, fast scrolling and installed memory/latency remain unverified; uncached artwork still requires retrieval. No new dependency, library limit, schema change or local update.

# DK Kinehall 1.75.0 development predictive poster loading build

- Cached poster reads now have their own batched IndexedDB pipeline, independent of online metadata/artwork slots. Prioritize near-viewport reads, preload up to five mounted rows in either direction with an expanded observer margin, eagerly request image decoding, and attach recent cached images before card insertion.
- Use a 64 MiB/384-image LRU blob cache (not a catalogue limit); keep missing descriptive metadata in a separate bounded queue, suspend speculative detail enrichment during maintenance, and prioritize visible artwork misses. In-flight cache reads invalidated by artwork changes are retried. No deletion of saved posters, provider changes or schema migration.
- Source syntax, cache eviction, near-viewport window and batched read routing fixtures checked. Actual installed IndexedDB latency, image decoding, scrolling geometry, fast jumps and contention with real metadata refresh remain unverified. Uncached or unavailable artwork cannot be displayed before it is retrieved. No local update performed.

# DK Kinehall 1.74.0 development search and indexed browsing build

- Evaluate search filters in cooperative 512-record slices with cancellation when a newer navigation or search render supersedes the current one. Compile query and filter normalization once; skip metadata lookups when no filters are selected. Do not publish partial search results.
- Index movie/TV groups and selected-series episodes, avoid unnecessary collection filtering and duplicate sorting, resolve collection members by ID instead of scanning the entire library for each collection, reuse unchanged filter option elements, and use indexed lookup for card and feature actions. Preserve episode and collection ordering, all search fields, favorite semantics, and existing media.
- Source syntax, 100,000-record search equivalence and cancellation, index/collection membership and ordering fixtures checked. Cooperative filtering is not worker isolation and sorting remains synchronous. Installed geometry, actual response latency and simultaneous playback remain unverified; no new library limits, local update, dependencies or database migration.

# DK Kinehall 1.73.0 development navigation and performance diagnostics build

- Cache library counts and genre/year filter options in a single indexed catalogue pass, reusing the result until records or hierarchy metadata change. Use one reusable numeric title collator instead of creating locale options for every comparison.
- Extend Settings → Server → Diagnostic Centre reports with actual native scan, catalogue and online provider worker states, pending jobs, observed renderer long tasks, render wall times, mounted cards, artwork memory and current maintenance activity. A local fallback is explicitly identified; no diagnostic claims that untested playback or latency checks passed. Reports retain no new paths, titles, credentials or raw logs. Long-task metrics observe visible renderer tasks only; maintenance attribution is based on callback-time state, and render duration includes async reads.
- Syntax checks, 100,000-record/500-series facet equivalence, sorting and counter fixtures passed at source level. Installed Electron worker state, geometry, device timing and simultaneous playback still need acceptance; the owner is currently testing 1.72.0. No local update or interruption, no media changes, no new library cap.

# DK Kinehall 1.72.0 development metadata provider worker build

- Run public-provider JSON parsing, movie and episode matching, classification and artwork selection in a dedicated worker. Preserve the native metadata bridge, URL allowlist, response limits and provider rate controls; direct Jellyfin/native image requests continue through the established bridge. Fall back to local matching only when the worker cannot start or for later requests after a worker failure.
- Bound provider caches without limiting catalogue size, group full-refresh episodes by series to reuse provider results, and defer individual metadata repaint events during bulk maintenance until the final catalogue refresh.
- Source syntax, provider worker message routing, cache eviction and synthetic catalogue grouping fixtures checked. Installed Electron worker startup, real-provider integration, playback under concurrent load and measured large-library responsiveness remain unverified. The full maintenance orchestration is still asynchronous in the renderer; the new worker isolates public-provider matching and decoding, not every operation. No library reset, media-file changes, new dependency or branch.

# DK Kinehall 1.71.0 development catalogue worker build

- Route native scope updates, scan ingestion, reconciliation, initial title repair, library reset/trash, verified metadata, artwork and selected catalogue writes through a dedicated browser worker using the existing IndexedDB transactions and exact filename parser. Verify shared storage before dispatch; local fallback only if worker startup fails. Playback history writes remain independent. Never silently replay an interrupted mutation.
- Coalesce catalogue invalidation during scans and maintenance; refresh snapshots at phase boundaries, yield during category enrichment, throttle status updates and use indexed card lookups.
- Source syntax and worker factory/parser fixtures checked. Installed Electron Blob worker launch, shared IndexedDB, concurrent playback and cancellation, provider latency and performance require actual device testing. Provider requests remain asynchronous in the renderer and use the existing native bridge; full provider-worker isolation is not established. No changes to media files, library caps or database schema.

# DK Kinehall 1.70.0 development performance build

- Move native filesystem discovery and FFprobe validation into a persistent worker thread, retaining cancellation, partial results and the warm verification cache.
- Window vertical movie, TV, episode, Home, Favorites and Collections grids to viewport rows with overscan; discard offscreen cards and release their artwork URLs. Full catalog remains accessible by scrolling.
- Source syntax and virtual-row range fixtures checked. Installed Electron worker launch, actual scroll geometry, keyboard navigation, simultaneous playback and scan/metadata latency require real-device validation. Renderer-side IndexedDB ingestion and metadata enrichment remain cooperative rather than fully worker-isolated. No library size cap or media-file changes.

# DK Kinehall 1.69.0 development performance build

Cached library navigation, series indexes, batched hierarchy reads, targeted history refresh, bounded artwork memory, cooperative maintenance, viewer catalogue worker and reduced Jellyfin rebuilds. Installed performance acceptance pending.

---

# DK Kinehall 1.68.0 development repair

Fix portrait-card CSS ratios that caused the 1.67.0 local updater to roll back. Preserve the full-width guide and all earlier changes. Portrait invariant source check passed; local packaging and acceptance pending.

---

# DK Kinehall 1.67.0 development build

Home Stop Scan, title totals, scroll reset, inline toolbar counts, independent metadata refresh and TVmaze series-first match. Manual metadata locks retained during scan writes. Installed acceptance pending.

---

# DK Kinehall 1.66.0 development repair

Radio and Live TV Grid Guide, Channel Cards and Channel List sizing repaired; stale network filters cleared. Existing radio playback unchanged. Chromium layout fixture and syntax checks passed; installed visual acceptance pending.

---

# DK Kinehall 1.65.0 development repair

Movies and TV Shows totals share the collection toolbar with the enlarged, high-contrast controls. No playback or guide changes. Installed visual acceptance pending.

---

# DK Kinehall 1.64.0 development build

Persistent left-aligned movie, TV series, radio station, My TV and IPTV counts. No episode or on/off-air totals. Existing playback and guide code retained. Prior acceptance remains pending.

---

# DK Kinehall 1.63.0 development repair

Flush Live TV and Radio TV layout, batched local catalogue checks, broader guide sources, and direct artwork sources for 24 GTA stations. Installed results not verified.

---

# DK Kinehall 1.62.0 development build

Radio TV network tabs, On Air first, station favorites and Wiki references, optional Wiki artwork and non-destructive display clicks. VLC-style speed keyboard shortcuts for finite playback. Actual artwork retrieval and installed behaviour remain unverified.

---

# DK Kinehall 1.61.0 development build

Antenna and IPTV programme guide matching, PSIP/online fallback, direct guide refresh, search-scoped guide requests and actual listing coverage. Existing stations and local My TV/Radio schedules retained. Installed tuner and online guide coverage remain unverified.

---

# DK Kinehall 1.60.0 development build

Restores immediate My TV station visibility before programme scheduling, remembers My TV, isolates stale online guide work, allows WebVTT and E-AC-3 for IPTV playback and DVR, and extends graceful Jellyfin shutdown. Saved stations and rotations are preserved. Installed verification pending.

---

# DK Kinehall 1.59.0 development build

Live TV startup hardening: deferred startup, sequential public channel/catalog loads, validated programme cache restoration and no unfiltered automatic XMLTV fetch. Radio remains independent and existing recordings are untouched. Installed crash resolution and hardware reception remain unverified.

---

# DK Kinehall 1.58.0 development build

AM/FM hardware receiver panel alongside My Radio, adapted from DK Media Plus. V4L2/ALSA FM and optional RTL-SDR AM/FM paths, frequency tuning and live Player integration. Supported hardware/tools are required; physical acceptance remains pending. Includes 1.57.0 Live TV isolation and independent Radio sidebar.

---

# DK Kinehall 1.57.0 development build

Independent Radio sidebar, on-demand television/radio schedule scopes, async catalogue checks, bounded scheduling, deduplicated requests and live-only radio controls. Native renderer-exit diagnostics. AM/FM source audit completed; hardware receiver integration pending. Installed verification pending.

---

# DK Kinehall 1.56.0 development build

My Radio station-specific original artwork, user-selected local artwork, display-name and number editing with preserved folder identities, and dedicated vintage radio face for audio-only broadcasts. Reuses the existing optional spectrum/waveform visualization and Player transport. Corrects stale native displayed version and README version. Installed verification and tagging remain pending.

---

# DK Kinehall 1.55.0 development build

Persistent Scan History and View Last Scan under Library Management, clickable issue paths, Go to File, Inspect Video, targeted retry and confirmed Clear History. Recent reports persist in bounded local storage, with a separate retry report and no unrelated missing-file reconciliation. Previously discarded reports are not retroactively recovered. Source changes committed; installed acceptance and tag publication pending.

---

# DK Kinehall 1.54.0 development build

Automatic My Radio station-folder detection and network-parent sorting, with a ten-second scan, 60-second modification-age safeguard, no overwrite or source deletion, persistent import receipts, and revision-based guide refresh. Existing station folders, rotation, artwork and playback engine retained. Unmatched files stay where they are. Source regression fixtures added; installed acceptance and tagging pending.

---
# DK Kinehall 1.53.0 development build

Network-scoped automatic radio folder import with filename matching, folder picker and drag/drop, safe exclusive publication of completed recordings, and detailed import results. Original files are preserved; recently modified, ambiguous and unmatched recordings are skipped. Version reconciles the documented 1.52.0 development milestone and subsequent misnumbered 1.36.0–1.37.1 source changes. No historical tags are rewritten. Installed acceptance, standalone packaging and tag publication remain pending.

---

# DK Kinehall 1.37.1 development repair

Corrected the 1.37.0 Live TV card styles rejected by the existing standalone packaging portrait-card invariant. Cards retain 3:4 geometry and artwork containers retain 2:3 geometry in both card and list views; larger artwork widths, equal card sizing and the 116px guide rows with 120 × 90px guide logos remain. The packaging guard is unchanged. Source invariant checked before committing; installed updater verification remains pending.

---

# DK Kinehall 1.37.0 development build

Enlarged the shared TV/Radio guide to uniform 116px desktop rows, 120 × 90px logos, 20px station names and numbers, 18px programme labels and a wider station column aligned with the time header. Responsive container rules preserve guide geometry in narrower windows. Card and list views now use larger uniform layouts and logos; empty stations show prominent OFF AIR text. No sidebar, playback, media or rotation changes. Installed visual acceptance and packaging remain pending.

---

# DK Kinehall 1.36.0 development build

Eight specialty My TV stations with offline vector icons and local metadata-based rotations: Food, Masterclass, Nature, Science, Travel, Home & Garden, Automotive and Military. Existing Documentary and History are unchanged. One-time migration preserves custom channel numbers and rotations; empty channels show Off Air. Manual and hybrid rotation controls remain available. Source regression fixtures added; installed playback and packaging acceptance remain pending. Release gate remains closed.

---

# DK Kinehall 1.31.0 development build

A multi-feature development increment following 1.30.0: the compact unified DVR Center, Live TV and virtual-network source work, Card/List browsing, a compact and minimizable Discover with editable decade/genre preferences, and a read-only second-screen companion. Most of these features were committed previously on `main`; version metadata had not been advanced at that time.

**VLC parity continuation in 1.31.0:** Extended the existing optional native HDMI/IEC958 compressed-audio route with source-validated receiver-format reports from Linux ALSA ELD. When a selected HDMI card has a uniquely identifiable connected receiver, known missing Dolby/DTS format support prevents starting passthrough; receiver disconnect or capability loss ends the native session and returns the original Player to decoded PCM. Unknown ELD/S/PDIF is reported as unverified rather than treated as a false failure. The existing Audio menu shows route readiness and failure details. No core Player replacement, new account, or native disc decoder replacement.

Code and packaging checks were added, but no real HDMI receiver bitstream tests, latency/sync acceptance, distribution license audit or end-to-end installed Ubuntu verification have been completed. `release_ready=false` remains unchanged. This is **development version 1.31.0**, not a claim of full VLC parity or a public production release. Tag publication is pending confirmation.

---

# DK Kinehall 1.30.0 development build

Added the original-player ATSC 1.0 Linux DVB source path for locally scanned channels on devices such as Hauppauge WinTV-HVR-955Q. The native helper accepts only saved channel identities, tunes the stored broadcast frequency, reads PAT/PMT and filters transport PIDs for the requested service. It streams MPEG-TS to Kinehall's existing loopback network proxy; the original player and bundled FFmpeg path handle audio/video decode. The Antenna TV guide now offers Watch Live for scanned services. Channel changes, source release and shutdown terminate the previous tuner stream. Old scan-only helpers are refused for playback; the standard updater recompiles the helper when a suitable compiler is installed. Source unit-test fixtures and contract checks are included.

This development source is **not** tested reception: the user's Ubuntu kernel detected the 955Q, frontend, demux and DVR nodes, but working picture, sound, selected subchannel, broadcast guide, signal lock, codec bundle, installed packaging and USB/tuner stability still require actual viewing. ATSC recording, live pause/rewind and physical tuner signal diagnostics are not complete. No alternate player, subscription, credentials, third-party streaming app, or commercial TV feed is introduced.

# DK Kinehall 1.29.0 development build

Built-in public U.S. and Free-TV IPTV directories through the existing Live TV page. Six primary choices, optional state/territory playlists, a twelve-hour listings refresh with bounded cache and automatic fallback to previously cached lists. Existing World TV, favorites, live guide, IPTV import, tuner discovery, original player streaming and DVR controls are preserved. Public URLs are not bundled television content or guaranteed broadcasts. Local ATSC channel playback, actual stream playback and recordings have not been accepted on installed hardware. This release adds no alternate player or third-party executable. Source/module contract assertions have run; installed GUI acceptance remains pending.

# DK Kinehall 1.28.0 development build

VLC physical-disc navigation increment: accessible VIDEO_TS authored DVD menu PGC/program metadata can now be browsed inside Kinehall's existing disc dialog using keyboard Up/Down (menu), Left/Right (program), Enter (preview), pointer buttons and the existing menu drop-down. A bounded, duplicate-filtering menu metadata helper supports English and Russian labels and validates FFmpeg menu coordinates. Preview results now preserve their authored menu coordinates when reopening the dialog and retain the return-to-title path. The DVD dialog uses a modest width increase and compact focusable controls at high zoom.

This is **not** full authored menu interaction: FFmpeg menu demuxing previews PGC video but does not execute DVD VM highlight/button commands; native libdvdnav menu state, DVD pointer hotspots, and Blu-ray HDMV/BD-J overlays remain open VLC parity gaps. Source-level regression and syntax checks pass; installed real DVD playback, overlay and hardware acceptance still pending. No new third-party libraries, codec downloads, alternate player or app redesign.

# DK Kinehall 1.27.0 development build

VLC physical-media parity increment: the original Player's DVD & Blu-ray dialog now exposes Blu-ray playlist, starting chapter and camera angle. Both initial folder/ISO opening and changing a currently authorized disc selection route through the existing FFmpeg/libbluray input and native scoped IPC. Authored playlist metadata constrains unsupported angles when readable; chapter/angle values have bounded validation. FFprobe-derived chapter marks continue into Kinehall's existing queue/chapter handling. Audio/video decoder architecture, player UI layout, offline behavior and session-only source grants remain unchanged.

Codec packaging and local updater now include the small Blu-ray navigation helper, with installed-runtime archive verification so a missing helper fails the staged update rather than breaking the launched player. Regression tests cover input argument construction, invalid selections and authored angle bounds. Installed FFmpeg capabilities and real disc/playback/seek tests remain outstanding; authored HDMV/BD-J and DVD interactive menu activation are NOT implemented by this increment. No new codec, external dependency, engine or package purchase.

# DK Kinehall 1.26.0 development build

App-wide dialog dismissal correction: the shared controller now adopts a dialog's existing Close command as its single top-right × instead of creating a second dismiss button. The DK Studio header has one ×; DVD selection, time-jump and recording controls explicitly designate their existing dismiss action. Existing busy/disabled guards and outside-click/Escape handler remain intact.

The Player Studio menu now opens the same five existing Studio workspaces as Library Home. Video and audio tools, disc functions, restoration diagnostics, conversion/export and recording remain wired to the established native tools; non-editing commands are grouped under Media, Playback and Settings without removing them. Studio project creation/import/export remains planning functionality, not a working multitrack timeline. The next-stage dockable editor direction is documented in docs/STUDIO_EDITOR_BLUEPRINT.md and is deferred until VLC parity. Static source and syntax checking only; installed UI acceptance still pending. No new third-party dependency or engine.

# DK Kinehall 1.25.1 development correction

Player top-bar Tools menu renamed Studio. Existing Server, Network, DVD & Disc, add-on, media conversion, recording and diagnostic commands remain in place. Existing menu behavior and styling preserved. Settings hierarchy and underlying action identifiers unchanged. Source/UI correction, not a new VLC capability; installed visual verification pending.

# DK Kinehall 1.25.0 development build

Continuous-music audio handoff: preload the next compatible direct-play local audio track using a second browser audio decoder during the final 20 seconds. At the verified end of the current track, start the warmed audio immediately while the existing Kinehall player loads, seeks and takes over the next track. Keep the existing queue, resume, controls and decoder fallback. Skip the handoff when the format, codec, custom device, digital passthrough, effects or output configuration cannot be safely shared; preserve the existing no-countdown path. Cleanup covers Stop, manual queue changes, disabling continuous music, page exit, audio errors and completion. Source implementation; real media timing, audio hardware, effects, volume boost and exact sample-accurate gapless parity remain open. No alternate player, layout changes or new runtime. Git tag not published via current connector.

# DK Kinehall 1.24.0 development build

Optional global desktop media keys. Settings → Hotkeys can enable OS-wide Play/Pause, Stop, Previous and Next controls. Registration uses Electron's global shortcut facility and the existing bounded Kinehall playback-command bridge; unavailable or occupied desktop shortcuts fail individually and are reported in the UI. Disabled by default so Kinehall does not seize another media application's keys. Source implementation; installed X11/Wayland desktop acceptance remains pending. No alternate player.

# DK Kinehall 1.23.0 development build

Offline libcdio CD-Text/TOC metadata for existing audio CD playback and ripping. Disc and track names, metadata tags, descriptive filenames, disc-change check and numbered fallback. No new playback engine. Online metadata/artwork remain open. No tag published via connector.

# DK Kinehall 1.22.0 development build

Owner-directed rollback of 1.20.0/1.21.0 alternate VLC player. Preserve original 1.19.0 player and add authored local ASS/SSA rendering through the existing included FFmpeg/libass filter, CC selection and playback clock. No alternate engine or UI. Capability depends on installed decoder. No tag published via connector.

# DK Kinehall 1.19.0 development build

Four VLC implementation slices: legacy text subtitle import (MicroDVD, SubViewer, SAMI, MPL2); subtitle rate correction; expanded customizable Player hotkeys; customizable Library hotkeys. Source implementation. No global shortcuts or full ASS typesetting claim. No tag published via connector.

# DK Kinehall 1.18.0 development build

Text subtitle appearance (size, font, colour, background, edge, vertical placement), selectable external encoding and plain-dialogue ASS/SSA import added. Full ASS effects not implemented.

Signed audio synchronization for local video: native audio advance, separately decoded Matroska audio timestamps and compressed digital clock offsets. Retain per-video storage and reset. Source implementation; no hardware acceptance claim. Disc and sequence advance excluded. No tag published via connector.

# DK Kinehall 1.17.0 development build

English-only Player, Library and web UI; Russian sources retained inactive. Initial audio synchronization (0–5000 ms, 50 ms steps, per-video preference, reset and seek-buffer recreation) for decoded local video through the media element. Negative offsets and independent audio/passthrough paths not implemented. JavaScript syntax and five simulated audio-delay graph checks passed; no installed playback or production release acceptance. No tag published via the available connector.

# DK Kinehall 1.16.0 development build

Audit clarification (2026-11-30): selectable subtitle synchronization increments enhance the existing 250 ms subtitle-delay feature; they do not add a new VLC capability. Outside-click dismissal already existed in 1.13.0 and the duplicate implementation needs consolidation. See [project audit](docs/PROJECT_AUDIT_2026-11-30.md). No application version change.

Imperial Cinema flat muted buttons; movie and episode detail-first browsing, explicit Play and Add to Queue, shared dialog dismissal, Settings-only Back to Top, and adjustable subtitle synchronization increments (50/250/1000 ms). Syntax checks, queue planning and fine subtitle timing helper assertions passed; no accepted binary release or installed UI verification. Prior broadcast converter and diagnostics work remains in place. No tag published through the available connector.

# DK Kinehall 1.15.0 development build

Owner-directed priority: universal native video format coverage beyond VLC; keep extension infrastructure as a bridge for features not yet native, rather than the main development focus.

First historical format increment: Autodesk Animator FLI and FLC animation. Accept .fli/.flc through existing Add Files, folder ingestion and Library classification; native discovery recognizes valid FLIC headers and permits small classic animations below the existing 1 MiB threshold. Existing Automatic playback probes the source video codec and routes non-browser FLIC video through bundled FFmpeg. Require the flic decoder and demuxer in future verified codec payloads. No additional end-user dependencies or UI changes. Existing installed codec binaries remain unchanged by the standard updater; FLIC must be present in that payload for playback.

Five complete JavaScript syntax checks and filename classification checks passed. A generated three-frame palette-based FLC sample was probed and decoded/transcoded by this environment's system FFmpeg to VP9 WebM; FFprobe confirmed all three decoded output frames. This validates a representative codec path, not installed Kinehall playback, the existing installed decoder inventory, or every FLI/FLC variant. Installed acceptance remains pending. No tag published through available connector.

# DK Kinehall 1.14.0 development build

End-of-playback recommendations: after a confirmed local video completion with no next queued item and no active repeat, consult the current local library and existing collection membership. Movies suggest the next local collection film by year and cached release date, or the earliest unwatched film after the last film, then a different library movie (prefer unwatched). TV suggests the next locally available episode, including across seasons, then a randomly selected different series with its earliest unwatched episode or first available episode if watched. Exclude unavailable, hidden, archived and sample files, and avoid duplicate film identities. Show cached artwork when available, title, episode information, cached description or prompt and a 30-second progress countdown. Play only on explicit acceptance using existing library playback and queue handling; ignore, dismiss, outside click or Escape closes without starting media. Manual queued items and existing repeat/continuous-audio behavior remain unchanged. Collection membership is refreshed from local storage and rebuilt from local entries. Same-year release order without cached date uses title as a deterministic fallback. No online lookup required. Seven synthetic selection fixtures passed; installed end-of-playback, artwork, timing and queue integration still require verification.

Move Home and Player Server status lights after the word Server, preserving existing live status and button geometry.

VLC Lua strings API slice: resolve_xml_special_chars, convert_xml_special_chars and from_charset, including named XML entities, numeric references and binary input for character-set decoding. Actual embedded Python/Lua runtime tests remain pending. Four JavaScript source syntax checks passed. No tag published through available connector.

# DK Kinehall 1.13.1 development build

Settings buttons on both Home and Player use the approved white faceted artwork and dark text. Player Server shortcut beside Forget folder now includes a live status lamp using the same state colours as Home, reading the existing native Jellyfin status endpoint on startup, visibility changes and every three seconds while visible. Green for ready/scanning, red for off/unavailable, pale for transitions, grey for unknown/external. Preserve button sizes, placement and Server Settings handoff. No server lifecycle changes. Player and host JavaScript syntax checks passed; installed visual and live-status verification pending.

# DK Kinehall 1.13.0 development build

Owner UI corrections: separate Player from media navigation with a horizontal divider, and Studio/Add-ons/Skins from Player with a second matching divider; retain the Settings divider. Shared foreign add-on manager opens as a centered top-layer modal on Home or Player, rather than switching from Home to the Player to browse/install. Only selecting playable media from Home requests the existing network grant and switches to Player; add-on media is not marked as live TV. Both pages share the same catalog and manager implementation.

Floating HTML dialogs gain mouse/touch outside-click dismissal. Require both down and up outside the dialog with little movement; dragging does not dismiss. Use native requestClose/cancel handling to respect existing in-progress operation guards and cleanup. Existing anchored dropdowns retain their behavior. Non-modal dialog stacking is raised; modal Add-ons is above the video surface. Native OS dialogs are outside this change.

VLC parity resumed at owner direction, preserving Studio, Kodi and Plex backlogs. Next Lua API increment provides vlc.io.readdir, stat (type/size/mode/ownership/timestamps/inode/device/link count), mkdir, unlink and rename using the local Python worker and current OS user's permissions. No added dependency or new sandbox claim. This is an initial filesystem API subset; full VLC compatibility, actual Lua runtime and installed tests remain outstanding.

Four modified JavaScript sources passed syntax checks. Installed mouse/touch dismissal, modal layering, add-on handoff and Lua filesystem runtime verification remain pending. No Git tag published through the available connector.

# DK Kinehall 1.12.0 development build

Owner-directed interface corrections: rename the red Player Library shortcut to Home (house icon, Russian Главная); add a white Server shortcut alongside Forget folder in the two-column folder action grid, opening Home Settings → Server through the existing native page switch; move the Home Server shortcut and its status lamp from the sidebar to immediately beside the language selector, matching its 120 × 46 pixel zoom-adjusted dimensions. Remove Maintenance from the sidebar; place scan, metadata refresh and trash management in Settings → Maintenance, retain folder management under Library and diagnostics under Server. Future backup, duplicates and file repair remain planned.

Standalone Library and Player HTML dialogs share mouse/touch title-area dragging, saved positions, double-click reset and viewport clamping. Dialogs without a heading have a drag grip. Library Settings is a movable floating window; button-anchored player settings and dropdown menus remain anchored. Native OS file choosers use OS window behavior. Existing player controls and tricolour artwork retained.

Owner product direction: Kinehall is the unified free media suite, with separate creation workspaces and future filmmaker-grade editing, compositing, colour grading, 3D and CGI tooling. Preserve offline-first usage, no subscriptions/premium tier, and the existing license. Keep this as a development objective, not a claim of professional pipeline readiness.

Full modified JavaScript source syntax checks passed. Installed mouse/touch dragging, viewport behavior, button geometry, IPC handoff and localization remain to be tested on Ubuntu. No tag published through available connector.

# DK Kinehall 1.11.1 development build

Extend existing Maglite button sound to trusted primary clicks and touch-generated clicks on the video surface, including empty screen and canvas. Use the existing sound asset, volume, setting and debounce; no extra touch listener, no change to playback or fullscreen behavior. Exclude interactive controls and dialogs from surface fallback. Existing button and keyboard feedback remains unchanged. Source syntax checked; installed mouse/touch audio acceptance pending.

# DK Kinehall 1.11.0 development build

Library navigation now includes Studio, Add-ons, Skins and Maintenance, retaining the existing Player, Live TV, Server and Settings controls. Add-ons opens the existing Kodi/Plex manager via the native Player bridge. Maintenance links existing folder, scan, metadata refresh, trash and server diagnostics actions. Skins identifies the current default appearance and documents adaptive compatibility goals; importing or applying third-party skins is not yet implemented.

DK Studio provides five separate workspaces: Video Studio, Audio Studio, Disc Studio, Cover Designer and Restoration Studio. Local project records support creation, selection, naming, notes, deletion, JSON import/export, source-reference lists with ordering and track categories, and persistent settings. Source references currently store filenames and byte sizes, not durable media access handles. Disc Studio estimates raw capacity for CD, DVD, dual-layer DVD and Blu-ray. Cover Designer creates a customizable 129 × 183 mm vector front-cover preview with title, subtitle and colours and downloadable SVG. Video/audio/disc/restoration shortcuts reuse existing native tools and shared settings. This is substantial workspace scaffolding, not completed timeline rendering, waveform editing, optical authoring/burning or AI restoration.

Next Studio work: durable project media handles, timeline/clip model, preview and FFmpeg render pipeline; audio waveform and multitrack mixing; optical disc creation and verification; full cover layouts and artwork; restoration processing. Adaptive skins must preserve access to DK-specific controls. Existing Kodi/Plex and paused VLC work retained.

Three complete modified JavaScript files passed syntax validation. Installed layout, project persistence, export and native handoffs have not yet been tested. No new dependency or branch. No tag published through the available connector.

# DK Kinehall 1.10.0 development build

Legacy Plex compatibility: the DK Add-ons Manager now offers Open on installed Plex bundles. The initial Python 3 channel adapter loads Contents/Code/__init__.py in a separate worker, invokes Start and a registered channel handler or MainMenu/Main, handles decorated routes and serializable Callback arguments, normalizes ObjectContainer, DirectoryObject, VideoClipObject, MediaObject and PartObject results, and passes compatible HTTP/HTTPS media to the existing player. Basic HTTP, JSON, XML, logging, persistent Dict storage (explicit Save), default preferences and bundled library import paths are provided. This is an initial channel framework subset, not a complete Plex runtime. Python 2-only bundles, metadata agents, interactive preferences, complex media resolution, full framework APIs and external service compatibility remain open.

Kodi compatibility: read declared settings defaults from resources/settings.xml, support typed Boolean/integer/number/string settings access and persistence, and provide basic Monitor and notification constants. External module dependencies, repository browsing and broader Kodi API support remain pending.

Both modified JavaScript files passed complete source syntax checks. Embedded Python execution, actual third-party add-ons and installed playback remain unverified. Both compatibility workers execute trusted add-on code with the user's OS access; they are not security sandboxes. VLC remains paused; no card or player layout changes. No tag published through the available connector.

# DK Kinehall 1.9.0 development build

Both Continue Watching and Up Next arrows use card offsets relative to the first card in unzoomed CSS scroll coordinates instead of zoomed bounding rectangles. Next/previous clicks target adjacent whole-card starts and clamp at shelf ends. Existing card dimensions, arrows, wheel scrolling and recency remain unchanged. Seven target fixtures and complete library JavaScript syntax validation passed; installed zoomed UI acceptance pending.

Kodi Python compatibility increment: Tools → DK Add-ons Manager → Open on installed Python plugin-source add-ons executes the declared entry point in a separate Python process with basic xbmc, xbmcgui.ListItem, xbmcplugin directory/resolved URL, xbmcaddon metadata/settings and xbmcvfs APIs. Local package extraction is temporary, persistent settings are per package, same-add-on plugin routes can be browsed with Back, and HTTP/HTTPS results use the existing network playback bridge. The worker runs with the current OS user's access, not a security sandbox; use trusted packages. This is an initial API subset, not full Kodi compatibility. External dependencies, dialogs, header-bearing playback URLs, DRM/inputstream, repositories, broad settings and third-party tests remain open. Legacy Plex package import remains available; its execution adapter is still pending. VLC work remains paused. Full modified JavaScript syntax checks passed; Python worker execution and installed UI/media tests remain unverified. No tag published through the available connector.

# DK Kinehall 1.8.0 development build

Owner-directed pause of VLC parity: preserve the unfinished VLC backlog and resume it later. Active work is the shared foreign add-on manager, beginning with Kodi and legacy Plex.

Tools → DK Add-ons Manager imports Kodi ZIP or unpacked add-on folders (addon.xml) and legacy Plex ZIP or .bundle folders (Contents/Info.plist). It identifies package type, ID, name, version, Kodi author, declared dependencies and entry points. Imported copies and metadata persist in the application user-data directory; listing and removal work without touching the original. Archives remain intact and are not extracted or executed. Duplicate IDs are rejected rather than silently overwritten; path traversal, duplicate paths and symbolic links are rejected during inspection. The native chooser and existing player IPC are used; no new third-party Python dependency or network service. The separate VLC manager remains available.

This is the package-management foundation, not executable Kodi/Plex compatibility. Next: implement Kodi Python plugin API, directory browsing and media playback handoff, then Plex legacy Python framework adapter and media routes. Repository catalogs, dependency resolution, updates, unified VLC manager and installed acceptance are pending. Both complete modified JavaScript files passed syntax checks. Python package operations and installed Electron UI are not yet verified. No Git tag created (connector lacks tag creation).

# DK Kinehall 1.7.0 development build

Player header: Library and language selector now share the measured Choose folder button width and height, the same 8px gap, and the same 14px inset from the right panel border. The existing ResizeObserver updates sizing as the sidebar changes. Library stays red, language white; no changes to menu appearance, library card sizing or shelf navigation.

VLC Lua compatibility: add documented config.datadir(), userdatadir(), homedir(), configdir(), cachedir() and datadir_list(name) directory lookups. The native worker uses the installed root, user's home and app-owned persistent lua-data, lua-config and lua-cache subdirectories of Electron userData; these are created on demand. This does not implement arbitrary VLC config.get/set, multi-file package installation or full extension compatibility. Source committed; installed visual and runtime verification remain pending. No release tag created because tag creation is not exposed by the available GitHub connector.

# DK Kinehall 1.6.0 development build

Continue Watching and Up Next now have small left/right overlay chevrons that appear only when more cards exist in the indicated direction. Clicking advances to the adjacent card position; mouse-wheel scrolling and shelf track sizes are unchanged. Arrows refresh after scrolling, content changes and resizing; labels are localized in English and Russian. Up Next retains its scroll position on a full redraw when the leading item is unchanged.

VLC Lua dialog API adds HTML/rich-text widgets, local image widgets, and spin icons with finite or continuous animation and animate/stop methods. Images are read by the worker and embedded as image data; relative paths resolve from the installation root. HTML is rendered in an isolated read-only frame, not in the privileged application document. Six arrow-position and seven dialog-model fixtures passed against the actual source, plus three JavaScript syntax checks. Installed visual, Lua worker and Electron dialog tests remain pending. Version 1.6.0 is a feature build, not a verified full parity release. No new branch or changes to other shelf dimensions, server or release acceptance. Git tag remains pending because the connector does not expose tag creation.

---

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

### 1.245.0 · Compact workspace controls

Radio country, region and genre filters, card/list icons, matching station count and page navigation share one compact toolbar. Language, decade, clear filters and directory scanning remain in Radio Settings. First/previous/next/last page and direct page jump are available for TV and Radio; disabled end controls remain visible. Shared white SVG card/list controls begin with library and guide views. Remove the branded bottom strip and its reserved height. Narrow windows retain horizontal access to the toolbar. Installed Chromium visual and playback acceptance pending.

### 1.246.0 · Standard Radio transport

Replace the experimental Radio Guide mini bar with the normal player-style purple timeline, original white transport glyphs, inline yellow volume slider and white percentage. Station navigation, start/stop, favourite and Full Player remain available; move the transport slightly left. The guide timeline reflects actual player progress and is read-only; unknown-duration broadcasts show LIVE, and replay seeking remains in the Full Player. Remove the duplicate yellow station-card progress indicator, retaining the Full Player timeline. Normal movie and TV playback layout remains unchanged. Installed visual and playback acceptance pending.

### 1.247.0 · Radio guide return and worldwide Home rotation

Explicit Stop from the Full Player ends radio playback and returns to the Radio Guide; background stop and profile shutdown do not navigate. Preserve the existing radio filter context when returning, locate the stopped station when it matches, and fall back to the Radio Guide if the original stream grant is unavailable. Home and sidebar Radio tiles now load World Radio without opening the guide, rotate across worldwide and local radio with favourite/recent weighting and short-term repeat avoidance, use directory artwork or a fallback station mark, and route internet stations through the existing validated World Radio tuner and preview grant. Rename Radio TV to Radio. No new station directory provider or acoustic recognition. Installed visual, stream and navigation acceptance pending.

### 1.248.0 · Consistent guide and personalisation controls

Remove the Grid Guide option and its render path from Live TV; retain Card and List views and migrate legacy grid preferences to List. Preserve channel pagination and programme details. Give favourite stars and colour presets a shared semantic CSS layer with priority over generic menu button surfaces. Favourite stars use bare white outlines and filled gold when saved, with no surrounding button surface and a visible keyboard-focus indication. Restore all seven existing preset colours in the shared transactional colour picker, retain selection highlighting and Apply/Cancel/Restore behaviour, and fill the custom colour input. No new palette or playback behaviour. Installed visual acceptance pending.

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
