# CURRENT BUILD HANDOFF (TEMPORARY)

**Date:** 2026-12-01. **Delete this file when its information has been incorporated into the authoritative technical roadmap and current implementation, or replace it on the next thread transition. Do not accumulate numbered handoff files.** This is not user-facing README material.

## Owner instructions in effect

- Original repository: `dereksparks1982/dkkinehall`, **one branch: `main`**. Build/commit only when requested; no GitHub Actions, no experimental/dev releases, and no needless version bumps. Keep the product README short; detailed implementation notes in `docs/ROADMAP.md` and dedicated technical plans.
- Priority: **finish VLC feature parity with grouped/native-source integrations** first, before migrating yt-dlp/P2P to DVR. Target reliable playback and DVD/network/audio/capture coverage; owner accepts replacing incomplete implementations when necessary, but preserve currently reliable playback rather than tearing it apart.
- UI: Home **blue even when active**; other sidebar destinations **blue inactive, white active**; Player **red unchanged**. In the Library sidebar, new **DVR** button immediately after Collections and before Player. Its stable code ID is still `dkNavRecordings` to minimize regression. It currently opens the pre-existing Live TV schedule/recording manager via `DKLiveTV.openRecordings()`; **this is not yet the download/P2P center**.
- Post-parity phase: DVR = unified YouTube/other supported downloads through yt-dlp, reuse proven native P2P, existing screen/window capture, TV DVR, job history, preview/real quality evaluation and *explicit* optional Add to Library. No ad tracking or personal data upload; no forced sign-in/cloud account. Long-term local household profiles are later, not a prerequisite here.
- Release intent: user may eventually publicize Kinehall but prefers near-finished reliability and manageable support requests, not early high-volume audience development.

## Current code entrypoints

- `docs/library-home.js`, `docs/library-home.css`, `docs/library.html` (sidebar and styles; HTML has asset versions to invalidate cached JS/CSS).
- `docs/live-tv.js` (existing TV recording manager and `openRecordings()`), `docs/player.js` and `desktop/library-host.cjs` (existing screen-recording bridge). `desktop/codec-host.cjs` (media inspection/format support), `desktop/library-indexer.cjs` (owned local library indexing).
- User-facing overview: `README.md`; technical truth: `docs/ROADMAP.md`. Source-state test: `desktop/tests/library-sidebar-selected-color.cjs`.
- Exact future DVR source list, architecture and acceptance steps: **[DVR_INTEGRATION_PLAN.md](DVR_INTEGRATION_PLAN.md)**. Avoid re-reading gigantic old repos from scratch: old repo `dereksparks1982/dkmediaplus` main pinned to commit `6b99ca5244cbbc5d24a104e033b9106e649782be` for this analysis. Native `src/p2p_engine.{hpp,cpp}`, `src/p2p_stream_server.{hpp,cpp}`, `src/ytdlp_stream_server.{hpp,cpp}`, `src/youtube_compat.{hpp,cpp}` and `modules-p2p-network.js`. libtorrent-rasterbar required for real P2P; stub mode is not functional. yt-dlp stream feeder is NOT a saved-file downloader on its own. Adapt backend, don't replace UI.

## Important latest stability notes

- User recently confirmed playback regression fixed after original Library Play was made immediate through `play-now` mode in `docs/queue-autoplay.js`, `docs/player.js` (December 1 main commits).
- Preserve the visible large, white-on-dark playback-error notifications, automatic next-episode behavior, Next Up newest-first order and original Player/Library controls.
- Current sidebar route has been integrated; installed-UI testing of the latest label/color revision has not been confirmed in this thread.
- The official update command is in README and `maintenance/update_existing_linux.sh`; only provide it when asked to update locally.

## Handoff hygiene

This one file should be revised in place, not copied with timestamps. After completing DVR transfer and making the roadmap authoritative, **delete `docs/CURRENT_HANDOFF.md`**. Don't put a diary into README. Do not create a pile of `HANDOFF_*.md` files.

## Next ordered work

1. Finish remaining VLC native parity batches and reconcile `docs/ROADMAP.md` against code, with no cosmetic one-feature increments.
2. At owner's direction after that, implement the `docs/DVR_INTEGRATION_PLAN.md` phases, starting with one DVR job list that preserves Live TV; yt-dlp saved-file tasks; old C++ P2P native integration; existing capture unification; quality probe and opt-in Library import.
3. Verify installed standalone workflows before claiming parity or opening public promotion.
