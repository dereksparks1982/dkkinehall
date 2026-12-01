# CURRENT BUILD HANDOFF (replace in place, not permanent)

Updated 2026-12-01. This file replaces older, superseded handoff instructions. Delete when its contents are fully absorbed into the authoritative plans. No dated handoff pile.

## Active owner directions
- Repository: https://github.com/dereksparks1982/dkkinehall ; **single main branch**, no GitHub Actions, no experimental release branch. User says **build** to authorize changes. Do not supply local-update commands unless requested. No gratuitous version bump.
- **Priority shifted to DVR and Live TV. VLC parity is shelved.** Integrate parts thoughtfully, prefer original reliable Player, existing indexer, tuner, current IPTV guide, native P2P/yt-dlp DVR.
- **Virtual television networks**: always advancing clock-based movies/episodes; central Live TV EPG. Normal channels get *modern/current* commercials so user can stay informed. Only retro-specific channels get era-matched commercials. Commercial insertion/source discovery must be automatic, not manual. Current code has scheduling foundation but NO automatic ad content feed.
- Sidebar all navigation buttons: **selected white, unselected blue**, including **Home**; Player red unchanged. The existing `dkNavRecordings` destination is visibly named **DVR Center**, with the same route/icon/selection behavior; do not rename the stable code ID. Discover suggestion hero must stay one uniform large size when the cards rotate. Scroll excess text inside, keep Next suggestion in the same fixed corner.
- Keep README concise, developer detail here/in dedicated docs. User wants a well-polished release before public promotion.

## Current committed source
- DVR Center separate from Live TV. docs/dvr-center.js + desktop/dvr-center.cjs implement yt-dlp saved jobs and optional real native DK Media Plus libtorrent P2P helper. Original TV DVR remains independent. See docs/DVR_INTEGRATION_PLAN.md for precise acceptance gaps.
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
