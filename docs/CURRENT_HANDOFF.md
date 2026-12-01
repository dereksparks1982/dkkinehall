## Library top-gap removal + richer Movies/TV list bars (2026-12-01)

- The previously hidden 8px topbar has been removed from the layout rather than leaving an empty grid track. All standalone Library routes use one content grid row; Home, Movies, TV, Live TV, DVR and Studio start at that top edge. DVR/Studio also remove the remaining internal outer insets while preserving the sidebar, OS title bar and fixed application footer.
- Card sizes from the preceding builds are unchanged. List view now adds a facts row to Movies and TV Shows titles only, including real release year, up to two known genres, verified rating, duration and file extension, or TV season and episode totals from the indexed library. Unavailable/progress labels reflect stored history. Missing fields stay blank, no synthetic years/ratings/runtime.
- This is a renderer/style change only. No scanner, DVR/recording engine, source files, codec or indexed metadata were modified.

---

## DVR Centre opening and page-fit repair (2026-12-01)

- Root cause: `open()` called `resetWindowSize()` although that function was defined only inside `init()`, causing a `ReferenceError` before DVR could open. The original reset handler, workspace and size state now share the enclosing DVR module scope and are reused on Open, Reopen and Reset.
- DVR Centre alone now removes the invisible 8-pixel title/header grid row. Its existing workspace fills the page to the right of the navigation sidebar, beneath the native window title bar and above the app footer. Studio and other pages are unaffected.
- No P2P, yt-dlp, DVR recording, video playback or user media data were modified. Manual resizing remains session-only.
- Source regression tests cover the opening path, reopening after close, preserved mixed-job controls, and route-scoped layout. Physical Ubuntu window acceptance is still pending.

---

## Collection-only Rescan Movies and Rescan TV (2026-12-01)

- **Movies page:** The **Rescan Movies** button sits immediately next to **Add Folder** in the collection's existing action row.
- **TV Shows page:** The **Rescan TV** button occupies the same position, with no redundant top-bar button. Neither button appears on Home, Watchlist, Collections, Live TV, Studio or DVR.
- Both reuse the existing manual, cancellable library scanner. The standalone IPC bridge accepts an optional movie/TV source kind and searches only corresponding assigned roots, keeping the shared source registry unchanged. The IndexedDB ingest restricts missing-file reconciliation to those roots; it never marks the other collection unavailable merely because that collection wasn't scanned. Disconnected sources and cancelled scans keep their previous safeguards. Browser fallback scans the matching saved folder category.
- Buttons disable while a scan or maintenance operation is active. Existing metadata verification for the scanned roots and viewing-history preservation are retained. The top-level Scan Library action still scans all assigned folders.
- JavaScript syntax, source checks and an isolated ingestion fixture confirm that TV-only rescan cannot mark movies missing (and vice versa), that a scan with zero roots changes nothing, and that incomplete scans do not mark items missing. Native Ubuntu UI/drive runtime verification remains outstanding.

---
## Approved compact Home navigation and vintage Discover (2026-12-01)

- **Top:** Remove duplicate page-name headings such as Home, Movies, TV, DVR Centre, and Studio. Keep navigation in the existing sidebar, and reclaim the heading height to raise Discover and expose more of Up Next. No changes to artwork/card dimensions or the existing section collapse controls.
- **Sidebar:** Persisted Cards/List controls are now a compact **icon-only pair** (`▦`/`☷`) above Settings. Accessible labels and hover titles still identify the actions. The Server shortcut is restored **directly under Settings** in the sidebar, preserving its server-status light and Settings → Server behavior.
- **Discover:** Fix the unintentional modern-movie fallback when the selected vintage era has no catalog matches. The default remains 1980–1994, weighted toward the 1980s; if that era runs out, prefer other pre-2000 classics, not recent releases. Search unfiltered film catalogs when a genre-limited search is overly modern, and allow previously shown vintage suggestions to repeat before using a modern film. If no suitable vintage film exists, show the existing unavailable/retry message rather than falsely claiming a modern title matched. Explicit 2000s/2010s/recent tastes still honor those user choices.
- **Later build: local profiles:** After the current UI/DVR/Studio work is settled, plan a household profile switcher with a shared media library and **separate watch history, resume progress, watchlist, Up Next and Discover taste preferences**. Migrate existing data into the default profile without losing it. Keep profiles local and optional, **no account, sign-in, pairing, cloud sync or mandatory passwords**; no server/engine replacement. Profile UI, persistence migration, and acceptance tests are **roadmap only, not implemented yet**.

Version **1.35.0** remains the current development version. Native Ubuntu appearance and mixed-library acceptance still require installed testing.

---

# CURRENT BUILD HANDOFF (replace in place, not permanent)

Updated 2026-12-01. This file replaces older, superseded handoff instructions. Delete when its contents are fully absorbed into the authoritative plans. No dated handoff pile.


## Integrated DVR and Studio page-fit layout (2026-12-01)

**User-approved page geometry:** DVR Centre and Studio fill only the available main content column to the right of the existing navigation sidebar, under the application top bar and above the fixed footer. Neither is a new fullscreen, standalone window or modal takeover. The navigation stays usable, and the original DVR controls, Player, recording/P2P/yt-dlp engines, and Studio's current three-pane editor features are unchanged.

**DVR Centre:** Its existing panel flexes with the Library main grid and the transfers table/inspector consume the remaining height. Opening it always resets obsolete smaller saved dimensions. Manual Resize still works for that visit and Reset restores the page-fit default. DVR changes were confined to the page class, layout CSS, and sizing state: no downloaded files or user settings other than the legacy panel dimensions are modified.

**Studio:** The existing `#dkStudio` renderer remains the same editor UI, but now opens as a non-modal inline Library page instead of a centered dialog. Close, main-sidebar navigation and live/DVR navigation remove the page and release session-only media previews normally. Existing Audio, Disc, Cover and Restoration Studio modes retain their current controls, and the original editing pipeline and project storage are untouched. The approved editor's Media Pool, preview, timeline, Inspector and page tabs are preserved without pretending that advanced editing/rendering functionality is already implemented.

**Verification boundary:** Source syntax and regression source contracts are available, but physical Ubuntu layout acceptance remains unverified. Version **1.35.0** is unchanged because this is a layout correction rather than a new feature release.

---

## DK Studio: non-destructive Split at Playhead (2026-12-01)

**Built in source on main**, inside the existing DK Studio In/Out inspector: a selected local source clip can be split at the preview playhead into two adjacent timeline references. Split validates a finite source duration, current In/Out boundaries and minimum clearance from both ends; it preserves the original file and copies only reference metadata. Each side gets its own ID and session object URL from the same selected File, so subsequent relinking can be independent. The updated references save through the existing project store. The original Player, video decoder and media-export tools are unchanged.

This is **not** frame-accurate multitrack export, audio mixing or full DaVinci parity. Script syntax and source regressions can be checked without hardware, but playback, pointer interaction and source relink on installed Ubuntu remain unverified. Development stays at 1.35.0 as these are sequential single-feature changes. Next Studio milestones include undo/redo and real timeline composition/export.

---

## µTorrent tracker-management build (1.35.0, 2026-12-01)

Committed additively on `main`: Add, Refresh, and Remove controls live together in the **existing DVR Centre Trackers inspector**, not in another manager. The ported DK Media Plus libtorrent backend uses `torrent_handle::add_tracker` and `replace_trackers`. Removal targets one exact URL and preserves all remaining trackers and tiers; adding duplicates is rejected. URL input is restricted to bounded HTTP(S)/UDP tracker destinations without embedded credentials, fragments or control characters and has a second native check. A torrent supports up to 128 tracker entries. Existing fastresume persistence is used, with no media deletion, player or engine replacement.

Development remains **1.35.0**: source-syntax checks are not a compiled native libtorrent binary or installed Linux acceptance. This is not a tagged release; no local install or GitHub Actions. Next µTorrent items are connection/port/proxy settings and native runtime validation, followed by remaining VLC and Studio parity.

---

## 1.35.0 µTorrent parity slice: RSS subscriptions + weekly bandwidth schedule (2026-12-01)

**DVR Centre now has an RSS Feeds inspector tab, not a separate manager.** Subscription inputs: a public HTTP(S) RSS/Atom URL, an optional case-insensitive title substring filter, and explicit opt-in to auto-add *new* magnet entries. First successful refresh is baseline only, never an automatic backfill of older entries. Each subscription is persistent with a bounded seen-identity ring; feeds refresh about every 30 minutes while the application is running or on demand. Manual `+ Queue magnet` remains possible. Duplicate subscriptions are rejected; up to 20 feeds are supported; auto-add is limited to three new valid magnets per feed refresh. Removing a feed never deletes previously queued transfers.

**Trust/packaging boundary:** New `desktop/dvr-rss.cjs` reads up to 1 MiB of RSS/Atom XML, rejects DTD/external entities, accepts only standard-port public hostnames, pins a public IPv4 DNS resolution per request, caps redirects and times out network requests. The existing DVR coordinator calls its parser; it never accepts local file URLs, private-host fetches, or arbitrary executables. UI uses textContent for feed data. `maintenance/library_bundle.py` and `sync_original_runtime.py` explicitly include the new module in the Electron archive and verify its bytes, which is necessary to avoid breaking the installed standalone runtime.

**Limitations:** Automatic downloads support valid `magnet:` links only. Feed HTTP(S) .torrent enclosures aren't imported as remote torrent metadata yet; an XML document is not a verified torrent source. RSS is opt-in, does not run with Kinehall closed, and no RSS runtime/network acceptance has been claimed. The existing native torrent engine and Player remain untouched.

**Weekly schedule extension (1.35.0 build):** Select any subset of Monday–Sunday inside the existing P2P bandwidth section. A time range crossing midnight continues into the following day based on the selected start day. A matching start/end means all day on the chosen days. Outside selected days/hours Kinehall restores the torrent's saved manual speed caps. No additional schedule window or new torrent engine.

---

## 1.34.0 source build: temporary P2P streaming, bandwidth schedule/graphs, VLC sleep timer, Studio cut points (2026-12-01)

**Committed to one `main` branch. No replacement of the Player, libtorrent or native editor tools. Local Ubuntu acceptance is still pending.**

### µTorrent parity progress
- DVR's opt-in **Stream only (temporary)** checkbox applies to magnet and .torrent sources. Each temporary transfer downloads into `app.userData/dvr-center-v1/stream-cache/<generated-id>`, never the user's Movies/DVR permanent folder. The job is not persisted to `queue.json`. The cache is erased after its unique Player stream is released, when the user navigates away from Player, or when the transient helper stops; a startup sweep removes stale app-owned 24-hex-id cache directories after crashes. No arbitrary path deletion. The auto-watch request launches the existing Player when metadata exposes a video file.
- `Watch in Player` now chooses the previously selected video or a suitable video candidate automatically, preferring browser-native MP4/WebM. The same original libtorrent HTTP range server provides seeking. A different unsupported codec can still require future native decoder work.
- Global **daily bandwidth schedule** in existing P2P inspector: 24-hour local Start/End times, down/up KiB/s caps, on/off toggle. Wraps midnight, matching start/end means full day; 0 means unlimited. Per-job saved limits are restored outside scheduled hours. The native helper's existing `limits` command applies the effective caps; no extra P2P engine is introduced.
- **Activity transfer graph**: 120 in-memory samples (roughly five minutes) for up to 32 recent P2P jobs, showing real upload/download speeds in blue/red. No synthetic history or persistent telemetry.
- **Caveats:** Temporary mode still uses *disk* for libtorrent's download pieces; it is auto-deleting cache, not a zero-disk streaming engine. No strict disk cap or native zero-priority piece-only policy is claimed. Complete µTorrent parity still needs per-day scheduling/RSS automation, advanced trackers/proxy/port controls, optional remote dashboard, meaningful speed/runtime tests and more.

### VLC parity progress
- Session-only 15/30/45/60/90/120-minute **Sleep Timer** inside original Player Settings. Uses the Player's own Stop behavior, retains resume/watched position and has an Off control. It does not replace the ten-episode "Still watching?" logic. Existing VLC-style EQ presets, playback info, speed, A-B, subtitles and crop stay unchanged.
- Native interactive DVD/Blu-ray navigation, complete output/HDR coverage and full packaged codec acceptance remain open. No full VLC parity claim.

### Studio progress
- Studio Inspector includes **Relink local media** for the current session, non-destructive **In/Out seconds** saved with project metadata, **Mark In/Out at playhead**, **Preview range** and **Clear range**. Preview is browser-native via session object URLs (revoked when Studio closes); the saved project contains metadata only, not source bytes. Clip blocks display chosen in/out times.
- Timeline is still a planning/edit-decision surface. Rendering a multitrack edited video file, true audio mixing and a color-node compositor are future work. Do not present it as DaVinci parity.
- Bundled feature source touches `desktop/dvr-center.cjs`, `desktop/library-host.cjs`, `docs/dvr-center.js/css`, `docs/player.js/css`, `docs/library-home.js/css`, `docs/index.html`, `docs/library.html` and README. Development version **1.34.0**; release gate remains false.

**Acceptance order:** Update local once from main; verify transient magnet/.torrent playback through Player and cleanup, ordinary permanent torrent untouched; test overnight scheduled caps and restoration; Activity speed chart; Player sleep timer and Studio session relinking/trims. Full hardware/runtime acceptance deferred to owner.

---

## PREVIOUS BUILD: 1.33.0 baseline for 1.34.0 (2026-12-01)

The prior 1.32.0 Home layout directive below is **superseded** where it says hide Home Movies/TV. The user explicitly reported that change broke Home and requires scrolling to Movies and TV again. Source repairs now restore both Home shelves and their cards. The latest approved Home appearance: larger borderless art-forward Discover, plain collapsible heading (same as the other shelves, no highlighted tab), left click watch options, right click taste preferences, independently collapsible Continue Watching and Up Next, silver-blue understated dividers, larger List View rows and legible text. See `docs/library-home.js`, `docs/library-home.css`, `docs/library.html`.

Owner explicitly requested **consecutive builds**, prioritizing µTorrent parity, then VLC, then a Resolve-inspired Studio layout. Committed in development **1.33.0**:
- DVR Centre: native torrent's local byte-range streamer opened in the existing Player using `dk-dvr:play` via private loopback-only bridge; preserved ongoing transfer. Classic persistent torrent labels, inspector edits, dynamic label filters and sort column. **Normal torrent destination is still used**. True temporary stream-only and full classic µTorrent parity NOT complete.
- VLC: inline named 10-band EQ save/recall/delete in original Audio Enhancements, no added playback engine or separate menu.
- DK Studio: original three-pane full-window layout with real session-only video/audio file preview, sequence-reference timeline and editable track assignment/reordering, Inspector, workflow tabs. All actual editing/conversion commands still use existing tools; no frame-accurate multitrack rendering yet.
- Development version/source title: **1.33.0**, `release_ready=false`, README brief; asset cache revisions updated, no version tag claimed. **Physical Linux installation was not performed by this development session.**

Next: confirm updater completes and report any failures; then continue libtorrent temporary stream-only lifecycle/RSS scheduler, VLC authored discs/HDR/output integration and a real non-destructive Studio timeline implementation. Build additively on the single `main` branch. Never replace existing Player/libtorrent engine or import GPL/proprietary source without review.

---


## CURRENT BUILD: Discover + yellow watched corners + section dividers (1.32.0, 2026-12-01)

**Source committed to `main`, local visual acceptance pending.** Home shows Discover, Continue Watching, and Up Next, separated by subtle full-width silver-blue lines. The standalone Movie/TV collection and Watchlist shelf sections use the same dividers. Your Movies/Your TV Shows do not reappear on Home.

Discover has a separate heading and collapse chevron matching other Home sections. The card shows cinematic artwork, title/year/genres and a short description without the former on-card Minimize, Tune Suggestions, or source-link panels. Left-click/Enter opens the movable watch/search dialog; right-click/Context Menu opens decade, genre and movie/TV preferences. The small Next arrow is separate. All existing watched buttons retain their original toggle handling and accessibility state but render as bright yellow folded corners without a circle or checkmark.

Changed: `docs/library-home.js`, `docs/library-home.css`, `docs/library.html`, `README.md`, `desktop/library-host.cjs`, `maintenance/release-gate.json`, `docs/ROADMAP.md`. **Development version 1.32.0**, `release_ready=false`; player/codec pipeline unchanged. The earlier update preflight false positive for Live TV's intentional list layout was fixed in `maintenance/library_bundle.py` (`b015996`). Local installer and on-screen acceptance remain unverified until updater output is received. VLC and classic µTorrent parity remain unfinished and separate work.

---

## UI SIZE CONTROLS (2026-12-01, committed source)

DVR Centre now has a Player-style bottom-right white Resize arrow and red Reset button. Pointer or keyboard arrows resize the workspace; viewport-clamped width and workspace height persist locally, Reset restores the default. Bigger standalone modal dialogs (such as Studio and Library) now receive equivalent Resize/Reset controls through existing `docs/ui-dismiss.js`, while compact confirmations are left unchanged. Dialog dimensions are clamped to the viewport and their content remains scrollable rather than clipped. Sources: `docs/dvr-center.js`, `docs/dvr-center.css`, `docs/ui-dismiss.js`, `docs/player.css`, `docs/index.html`, `docs/library.html`. This is source-only; installed-UI acceptance remains open. No new build branch, release tag or engine replacement.

---

## LATEST: VLC parity resumed, digital passthrough safety (development 1.31.0, 2026-12-01)

The user's newest direction was **"build whatever is next for vlcparity"**. This supersedes the older handoff's "VLC parity shelved" priority. The active owner-approved VLC queue at `docs/ROADMAP.md` identifies **compressed HDMI/IEC958 digital audio passthrough** as the current feature. Existing Kinehall native mpv/FFmpeg and decoded PCM paths are preserved; **do not begin queued HDR/DVD/Blu-ray items until digital audio reaches an accepted state or the owner changes priority**.

**Committed source:** `desktop/digital-audio-route.cjs` supplies bounded, pure HDMI receiver ELD codec policy. `desktop/codec-host.cjs` matches the selected ALSA card to a uniquely connected receiver, checks format advertisement (AC-3/E-AC-3/DTS/DTS-HD/TrueHD), rejects known unsupported/disconnected routes, and periodically detects active receiver loss. The existing Player then returns to decoded PCM. `desktop/codec-preload.cjs` adds guarded read-only compatibility IPC. `docs/player.js` shows selected output capability and real error reason in the existing Audio settings. SPDIF and ambiguous HDMI routes stay explicitly **unverified**, with native mpv negotiation still mandatory.

**Continuation fix:** When HDMI reports monitor present but ELD is invalid or still refreshing, the receiver policy now reports capability **unverified**, not **disconnected**. Native negotiation remains the deciding check; actual unplugged receivers still report disconnected. Regression fixtures cover both states. No original playback pipeline is replaced.

**Original-install packaging:** `maintenance/codec_bundle.py` includes the policy module in both source and installed-native-codec paths. `maintenance/sync_original_runtime.py` checks actual bundled bytes. Test: `desktop/tests/vlc-digital-receiver.cjs`. Player cache revision updated. Source verification only; neither a physical HDMI receiver nor a private redistributable LGPL mpv SDK was present to complete acceptance.

**Version:** corrected to **1.31.0 development** because prior commits included several substantial Library/Live TV/DVR/Discover features, not merely bug fixes. Updated `desktop/library-host.cjs`, `maintenance/release-gate.json`, roadmap, README, release notes. `release_ready` remains **false**, and physical receiver acceptance remains unverified. **Git tag v1.31.0 still needs publication/verification** (the existing local updater has version-tag publishing; no tag claim until confirmed). No local update requested in this turn, no extra branch or GitHub Actions.

---

## Active owner directions
- Repository: https://github.com/dereksparks1982/dkkinehall ; **single main branch**, no GitHub Actions, no experimental release branch. User says **build** to authorize changes. Do not supply local-update commands unless requested. No gratuitous version bump.
- **Current priority:** accept 1.32.0 Discover/corners/dividers on the installed Home screen, then resume missing VLC and classic µTorrent parity via additive, vetted components. Preserve the reliable Player, indexer, tuner and existing P2P/yt-dlp DVR.
- **Virtual television networks**: always advancing clock-based movies/episodes; central Live TV EPG. Normal channels get *modern/current* commercials so user can stay informed. Only retro-specific channels get era-matched commercials. Commercial insertion/source discovery must be automatic, not manual. Current code has scheduling foundation but NO automatic ad content feed.
- Sidebar all navigation buttons: **selected white, unselected blue**, including **Home**; Player red unchanged. The existing `dkNavRecordings` destination is visibly named **DVR Centre**, with the same route/icon/selection behavior; do not rename the stable code ID. Discover stays compact (210–265px, or 56px minimized), including right-side details and the fixed Next suggestion control; preserve Cards/List browsing.
- Keep README concise, developer detail here/in dedicated docs. User wants a well-polished release before public promotion.

## NEWEST SOURCE BUILD: compact Discover, List View, random item #28 (2026-12-01)

User requested to fix the Discover size that covered half of Up Next, provide List View for all Library areas, right-click preferences to see mostly **1980s / early 1990s movies** and favorite genres, then choose and implement one random expansion-backlog item. User said **build** explicitly; `main` has source commits.

- `docs/discover-taste.js`: original local recommendation preference normalizer / chooser. Defaults: 1980–1994, with the 1980s preferred about 75% when both 80s and early-90s candidates exist, and mostly movies. Uses Cinemeta metadata and bounded paginated catalog queries; source can still be unavailable or lack matching years, so avoid claiming perfect suggestions.
- `docs/library-home.js` / `docs/library-home.css`: consistent **210–265px Discover**, left info/right quick links (external stream sources or local Play/Details/reference links), an explicit **Minimize/Expand** that persists as a 56px strip and stops wasteful background rotation while minimized. Right-click/Shift+F10 opens Tune Discover (era, multiple genres, movie/TV mix). Saved via localStorage. No new account or library file mutation.
- Cards/List control in Library top bar and compatible list rows for **Home, Movies, TV, individual episodes/seasons, Watchlist, Collections, Continue Watching and Up Next**. Preserve collapse states, click/right-click and watched markers. Live TV adds **Channel List** beside Cards and grid EPG; DVR Centre retains its integrated classic job table. `docs/library.html` cache revisions updated.
- **Random pick from the 28-item expansion backlog: #28, read-only second-screen companion.** First working-source slice: existing home-viewer endpoint `/companion` and read-only API `/api/companion`, reading only sanitized title/play state/rounded progress from a private native snapshot. Existing Player event channel writes snapshot, no new service or playback controls, no future spoilers. Sources: `docs/player.js`, `desktop/library-host.cjs`, `desktop/library-indexer.cjs`. `docs/index.html` Player revision updated. **Remaining** actor/filmography context, time-aware maps, polished e-ink mode and installed acceptance: backlog item #28 is *not fully complete*.
- Regression `desktop/tests/discover-list-companion.cjs` and updated `desktop/tests/library-sidebar-selected-color.cjs`. README/roadmap/backlog synchronized.
- **No local update requested** in this step. No new release, branch or GitHub Actions. Source-level checks are not proof of real installed UI.

**Next thread:** Check `docs/ROADMAP.md` top section and current main HEAD, then test 900px-tall Home (Up Next in view), actual right-click preference persistence, list rows and Card toggle, Live TV channel list, optional viewer `http://<existing-viewer-host>:8097/companion` on an authorized device, and idle/paused/playing current-title behavior. Complete any bugs without altering reliable local playback. After owner prioritizes again, resume DVR Centre and Live TV reliability (not VLC parity).

---

## 28-item companion expansion backlog, 2026-12-01

User provided three rounds of media-center companion ideas in an attached pasted search conversation and asked that **all of them be added to the roadmap**. This is a documentation-only request, not authorization to start building 28 new systems. Completed documentation:
- `docs/ROADMAP.md`: an explicit **28-item future checklist** grouped as practical companion integrations (10), extended media-center features (9) and experimental/hardware ideas (9).
- `docs/MEDIA_CENTER_EXPANSION_BACKLOG.md`: **all 28 proposals**, including original named reference tools (Sonarr/Radarr/Lidarr, Bazarr, Jellyseerr/Ombi, TinyMediaManager, RetroArch/EmulationStation/Playnite, Sunshine/Moonlight, HDHomeRun, Symfonium/Feishin, Hyperion, ErsatzTV/dizqueTV, Threadfin, ARM, NFC/TapTo, Syncthing/IPFS/WebTorrent, Syncplay, Home Assistant, Anime4K/FSR/NNEDI3, TubeArchivist, weather ambience, intermissions, ESP32 physical effects, RF CRT coax, DeOldify/Real-ESRGAN/RIFE, Whisper/semantic scene search, offline portal, USB sneakernet, second screen). Includes distinctions between foundations and unbuilt functions, permissions/privacy and implementation ordering.
- Existing DVR/Live TV priorities remain at the very top. Do NOT mistake ideas in the pasted material for owner-selected development work or verified product capabilities. **Modern commercials remain default; retro ads only on classic networks**, per current owner policy.

**Next thread:** read the new backlog if owner asks for any of these companions or unusual features. Otherwise stay focused on physical DVR Centre, Live TV and EPG acceptance.

---

## Unified Classic DVR Centre build, 2026-12-01 (latest)

User approved one interface for yt-dlp downloads, torrents/magnets, and current Live TV recordings/schedules, modeled on traditional µTorrent Classic. Keep Kinehall's established player and engines, no duplicate managers. Sidebar DVR Centre must stay on one line, and every sidebar navigation button has identical size.

**Committed source:**
- `docs/dvr-center.js` replaced the previous tall card list with one compact sortable 10-column job table, category pane, selection, shared job toolbar, responsive status footer, and keyboard/draggable lower inspector with General/Files/Peers/Trackers/Recording/Activity. P2P file priorities, reannounce/recheck, speed/seed controls, preview command remain in proper context. TV row cancellation and series rules use original Live TV DVR bridge. yt-dlp / P2P statuses still use the real native DVR Centre bridge. Source strings use textContent, not innerHTML. Background refresh preserves selection, scroll positions and active edit inputs.
- `docs/dvr-center.css`: compact desktop style integrated with current dark Kinehall colors, not a standalone separate app.
- `docs/library-home.css`: expanded navigation width and exact same button heights. Labels including DVR Centre are nowrap with desktop sizing; selected-white/unselected-blue and red Player remain unchanged.
- `docs/library.html`: revisioned DVR JS/CSS and sidebar CSS for installed-cache updates.
- `desktop/tests/dvr-unified-workspace.cjs`: deterministic mixed-job display and TV cancel routing check; `desktop/tests/library-sidebar-selected-color.cjs`: nav geometry check.
- `README.md`, `docs/ROADMAP.md`, `docs/DVR_INTEGRATION_PLAN.md`: concise public description and detailed technical roadmap.

**Scope truth:** Single UI now combines existing downloadable yt-dlp/P2P jobs with existing IPTV TV-DVR scheduled/recording jobs. It does not add unsupported native commands to the TV recorder. Recording from virtual channels, direct antenna programme scheduling, and screen capture feeding the DVR job database are still separate backend integration tasks. Real Ubuntu acceptance of installed UI, torrent libtorrent runtime and TV recordings remains outstanding. No additional developer branch, GitHub Actions, cloud sign-in or destructive changes to media files.

**Next:** complete source checks, use original `maintenance/update_existing_linux.sh` to update the installed app when user requests, verify UI/torrent downloader/TV scheduler, then add truly supported antenna, virtual channel and screen-capture job adapters rather than pretending those were integrated.

---
 
## Live TV reliability repair, 2026-12-01

Owner supplied screenshots showing: failed public channels (BBC Food/Buzzr), failed newly created local virtual network even while its guide showed The Americans/Dr No, absent World TV / antenna guide content, a large upper-left network error toast overlapping live replay buttons.

Committed on main:
- docs/player.css: smaller upper-left notice, live replay controls moved to upper RIGHT of video, separated from notice. docs/index.html cache bust.
- desktop/virtual-tv.cjs: FFmpeg and FFprobe now receive bundled Linux library path, start of stream returns 200 only when video bytes exist; encoder failures signal 503. Media duration probes now asynchronous with max two workers, not main-thread synchronous.
- desktop/codec-host.cjs, docs/player.js and desktop/library-host.cjs: dedicated virtual transport with explicit MPEG-TS demux and native decoding; existing player and other transports remain intact. No support promised for recording virtual channels yet.
- desktop/library-host.cjs: bounded public live source preflight before opening Player; try source alternates if the first stream is denied/dead and carry a reason back to the Live TV screen. Does not bypass geo-blocking/DRM or make third-party offline streams work.
- docs/live-tv.js: public provider M3U EPG URLs captured; EPG source chosen using actual country from US/Free/World directories; bounded, streamed XMLTV extraction for matching channels; Wichita/KS locally scoped fallback when actual scanned call-sign lineup matches; improved ATSC channel aliases and user-visible unavailable-source reason.
- desktop/tests/live-tv-stream-repair.cjs and live-tv-reliability.cjs cover source wiring. docs/index.html and docs/library.html cache versions updated.

**Honest status:** source commits only. Existing Ubuntu installation, Hauppauge HVR-955Q tuning, upstream BBC Food/Buzzr authorization/reachability, channel-to-EPG association and actual codec playback have NOT been verified by this chat. Do not claim full TV guide coverage or all third-party IPTV channels are playable. Plex's own EPG provider can differ from public XMLTV sources; its guide working is not proof an unconnected free EPG provider serves the same schedule. On-device verification is the next real acceptance gate. No forced user login or third-party Plex dependency.

## Current committed source
- DVR Centre separate from Live TV. docs/dvr-center.js + desktop/dvr-center.cjs implement yt-dlp saved jobs and optional real native DK Media Plus libtorrent P2P helper. Original TV DVR remains independent. See docs/DVR_INTEGRATION_PLAN.md for precise acceptance gaps.
- Virtual TV: desktop/virtual-tv.cjs is a new isolated local source clock/EPG/MPEG-TS service. desktop/library-host.cjs and desktop/library-preload.cjs wire guarded virtual channel IDs through current Player without opening arbitrary localhost streams. docs/live-tv.js and docs/live-tv.css add a Virtual TV channel manager and existing-guide integration. docs/library.html revisioned.
- Packaging: maintenance/library_bundle.py and maintenance/sync_original_runtime.py include the virtual engine in the original embedded Linux runtime. No separate executable/app.
- Home selected white / inactive blue CSS override: docs/library-home.css; Discover fixed-size content wrapper: docs/library-home.js, docs/library-home.css; docs/library.html revisions updated.
- Durable integration blueprint: docs/VIRTUAL_TV_INTEGRATION_PLAN.md. Read that for **what remains missing** (auto commercials, metadata presets, stable schedule snapshots, virtual DVR, Threadfin-style source aggregation, installed verification).
- **Status:** source committed to main, not a proven installed Ubuntu 24/7 broadcaster. Do not claim commercial auto-insertion, successful virtual DVR recordings, or actual film playback acceptance from source commits alone.

## Source-preserving follow-up order
1. Inspect current main; do not overwrite prior changes. Confirm native packaging and syntax/source regression checks.
2. Stabilize actual virtual TV stream playback, EPG timing, source duration cache and slow/missing USB disk recovery; maintain Player and other Live TV sources.
3. Smart genre/cast/era-matched virtual networks, then real IPTV aggregation/export, legitimate automatic current commercial source, virtual TV programme DVR.
4. Confirm on existing Ubuntu standalone app only when user explicitly asks to update locally; preserve backups and single updater policy.

## Navigation
- docs/VIRTUAL_TV_INTEGRATION_PLAN.md
- docs/DVR_INTEGRATION_PLAN.md
- docs/ROADMAP.md (large historical roadmap, top section takes precedence)
- docs/library-home.js + .css (Discover/Home)
- docs/live-tv.js + .css, desktop/virtual-tv.cjs (virtual TV)
- desktop/library-host.cjs, desktop/library-preload.cjs (IPC)
- maintenance/library_bundle.py and sync_original_runtime.py (runtime packaging)

No forced account/TLS/pairing for home viewing; no viewing-history ad trackers; user owns source media; preserve third-party licenses. If documentation conflicts, current owner's most recent request wins.
