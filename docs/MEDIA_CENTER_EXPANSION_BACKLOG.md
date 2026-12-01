# DK Kinehall: Companion Systems and Experimental Expansion Backlog

**Recorded:** December 1, 2026. **Source:** Owner-supplied three-round ideas list ("what could be paired with a media center", "think outside the box", "even more out of the box"). All **28 distinct proposals are preserved** below, including product/tool names, without treating another AI's suggestions as verified product claims or authorization to build. **Owner did not approve an implementation sequence for these ideas.** Maintain current **DVR Center + Live TV playback/EPG reliability priority**, with VLC parity and unrelated features shelved until reprioritized. See `ROADMAP.md` for the top-level roadmap, `DVR_INTEGRATION_PLAN.md`, and `VIRTUAL_TV_INTEGRATION_PLAN.md`.

## How to interpret the status

- **Foundation present:** a relevant Kinehall subsystem already exists, *not* a claim of full feature parity or hardware acceptance.
- **Proposed:** concept retained for later design/feasibility/owner approval; **not implemented**.
- **Partly related:** an existing capability may be reused, but the proposed integration is **not implemented**.

All integrations should remain free/optional, without new compulsory user accounts or cloud subscriptions, preserving the reliable Player, original local media, current library, and one DVR Center. Avoid inserting extra top-level destinations without need; group features into Library, Live TV, DVR Center, Studio, Add-ons or Settings. Respect upstream software licenses, access controls, copyright and source permissions. No unattended sharing, ripping, posting, physical control, external remote access, or destructive file operations without explicit opt-in. Keep GitHub `main` only, no GitHub Actions, no gratuitous version bumps.

## Round 1: Media-center companions (10 ideas)

### Library automation and metadata

1. **Media management / *arr-stack compatibility (Sonarr, Radarr, Lidarr)** — **Proposed.** Optional library management/import, rename rules, watch folders and monitoring of owned/permitted movies, TV and music. Inspect the existing manual folder/indexer and protect user filenames; no mandatory automated downloads, no unsolicited filesystem mutation. If exposing external companion APIs, keep tokens private. **Home:** Library / Settings.
2. **Subtitle automation (Bazarr)** — **Proposed.** Discover, download and synchronize properly licensed/authorized subtitles for compatible video, with language preferences, embedded subtitle preference and user override. Build on existing CC/subtitle controls. **Home:** Player / Library.
3. **Media request dashboards (Jellyseerr, Ombi)** — **Proposed.** Family-friendly local request/wishlist queue and discovery with optional compatible external provider APIs; differentiate requests from actual downloads and availability. No accounts required for a single-household view. **Home:** Watchlist / Discover / Server.
4. **Metadata and artwork curation (TinyMediaManager/NFO style)** — **Foundation present for existing metadata/artwork; independent NFO editor proposed.** Local posters, fanart, actor/genre metadata, manual overrides, save/read NFO sidecars and preserve user corrections across refresh. **Home:** Movies / TV / Studio metadata editor.

### Gaming and retro emulation

5. **Emulator frontends (RetroArch, EmulationStation, Playnite)** — **Proposed.** Optional local game library and launch targets, controller-friendly navigation, saves and artwork. Avoid shipping proprietary BIOS/ROMs or replacing the movie Player. **Home:** Add-ons / optional Games shelf.
6. **Desktop game streaming (Sunshine/Moonlight)** — **Proposed.** Optional authorized local PC game-stream sessions, controller input and network discovery; confirm encryption/auth requirements of external tools rather than promising security-free compatibility. **Home:** Add-ons / local network.

### Live TV, DVR and music

7. **Network TV tuners (HDHomeRun)** — **Foundation present:** existing Hauppauge/ATSC tuner, network discovery and Live TV/DVR code. **Proposed extension:** discover/configure actual network tuners, channel scan, EPG matching, programme recording, tuner collision and IP/HDHomeRun-compatible sources; confirm real hardware. **Home:** Live TV / DVR Center / Server.
8. **Dedicated lossless music clients (Symfonium, Feishin)** — **Proposed.** Optional standards-based server/client interoperability, gapless and lossless playback, tagging, offline sync and mobile/car interfaces only where supported. Never claim Android Auto or CarPlay parity before verification. **Home:** Music / Server.

### Hardware and couch control

9. **Universal TV remote / air-mouse / mini-keyboard compatibility (Rii, Sofabaton, Bluetooth remotes)** — **Proposed.** Keyboard mapping, media keys, remote profiles, 10-foot focus cues and safe input handling. **Home:** Settings / Input.
10. **Ambient bias lighting (Hyperion)** — **Proposed.** Optional local-only event/image-color integration for LED strips behind the TV; respect playback privacy, device power and low-latency constraints. **Home:** Settings / Add-ons.

## Round 2: Unusual integration companions (9 ideas)

### Pseudo-TV and IPTV

11. **Virtual 24/7 TV networks (ErsatzTV, dizqueTV concepts)** — **Foundation present:** local channel scheduler, Clock/EPG and initial FFmpeg playout in `desktop/virtual-tv.cjs`; end-to-end installed acceptance remains open. Program genre/actor/era networks, logos, bumpers, programme transitions, ad breaks and TiVo-like recordings. **Owner-specific advertising rule:** **current modern advertisements by default**, vintage spots **only on explicitly retro/classic channels**. Content discovery and insertion should become automatic, but a legitimate current-commercial source is **not yet integrated**. Never claim the reference projects supply commercial inventory. **Home:** Live TV / DVR Center.
12. **Custom IPTV aggregator (Threadfin concepts)** — **Partly related:** Live TV already knows several sources; **unified persistent M3U/XMLTV aggregation not complete**. Merge permitted public streams, local news, antenna tuners, IPTV playlists and virtual networks; deduplicate IDs, maintain guide mappings, monitor sources, export a single channel/guide listing. **Home:** Live TV / Server.

### Physical-to-digital bridges

13. **Automatic disc ingestion (Automatic Ripping Machine / ARM)** — **Proposed.** Optional optical-drive detection of CD/DVD/Blu-ray, user-authorized backup/import, correct titles/artwork and target formats. Differentiate readable discs from encrypted/protected media; no DRM circumvention. Keep original discs and media untouched. **Home:** DVR Center / Studio / Library.
14. **NFC/RFID physical media cards (TapTo-style)** — **Proposed.** Optional USB reader/card registration that launches an existing owned film, album or game when tapped, with friendly reassignment and no external pairing requirement. **Home:** Library / Settings / Add-ons.

### Decentralized sharing and synchronous viewing

15. **Trusted-device P2P library syncing and streaming (Syncthing, IPFS, WebTorrent)** — **Partly related:** Kinehall's existing **DVR Center P2P downloader is not a general-purpose library-sharing server**. Optional, consent-based trusted-device sync and local playback from selected shareable media; explicit privacy boundaries, permitted material and separate storage quotas. **Home:** DVR Center / Server.
16. **Synchronized watch parties (Syncplay concept)** — **Proposed.** Shared timebase/play/pause/seek between separately authorized viewers of their own content, latency/jitter handling, opt-in remote connections. Avoid claiming no authentication/encryption for public internet traffic. **Home:** Player / Server.

### Smart home and upscaling

17. **Home Assistant playback webhooks** — **Proposed.** User-configured local events for play/pause/stop, light dimming and muted notifications; throttle, permission scope, safe failure. **Home:** Settings / Add-ons.
18. **Real-time upscaling/post-processing shaders (Anime4K, FSR, NNEDI3)** — **Proposed.** Original, reversible shaders with hardware-based opt-in and performance benchmark; preserve the source image, aspect ratio, framerate and existing Player. Mention MPV/libmpv only as a reference, not a required Player replacement. **Home:** Player / Video / Studio.

### Automated archiving

19. **Scheduled web video preservation / lost-media archiver (yt-dlp, TubeArchivist)** — **Partly related:** yt-dlp saved jobs are in DVR Center. **Proposed:** authorized channel/playlist monitoring, opt-in scheduled archiving, metadata, thumbnails, deduplication, expiry controls, storage budgets and recoverable failures. Respect site rights and terms; do not enable unrestricted scraping. **Home:** DVR Center / Library.

## Round 3: Experimental living-media-center concepts (9 ideas)

### Procedural room experiences

20. **Weather/time-reactive ambience and soundscapes** — **Proposed.** Optional clock/weather-conditioned visuals and environmental audio, using legitimate weather source and local compositions/recordings; work offline with last known state and clear user control. Do not add background image generation by default. **Home:** Skins / Studio / Screensaver.
21. **Generative intermission channels** — **Proposed.** Metadata-driven intermissions between owned programmes, trivia, period-appropriate newsreels and PSAs when rights permit, or simple station IDs. Distinguish scheduled station continuity from modern advertising on normal channels. **Home:** Live TV / Studio.

### Physical effects and vintage displays

22. **Physical playback-triggered effects (ESP32 / Raspberry Pi GPIO)** — **Proposed, high opt-in.** Local control of safe LED marquee indicators, low-power fan relays or a properly limited tactile bass transducer. Explicit user configuration, device safety/current limits, no unattended hazardous actuation, hardware kill switch. **Home:** Settings / Add-ons.
23. **Coaxial/analog TV output (RF modulator for vintage CRTs)** — **Proposed, hardware-dependent.** Feed authorized custom channels through an external modulator over **closed in-home coaxial cabling**; require compatibility and applicable RF rules. Do not suggest uncontrolled over-the-air transmission. **Home:** Live TV / Server / Devices.

### Offline AI restoration and forensic indexing

24. **Local restoration/colorization/frame interpolation (DeOldify, Real-ESRGAN, RIFE)** — **Proposed.** Optional background jobs to denoise, stabilize, recolor, upscale or interpolate damaged/personal archives; preview before/after; keep originals, maintain metadata and outputs separately, report GPU/runtime cost. **Home:** Studio / DVR Center.
25. **Semantic scene/audio search (Whisper, vision indexing)** — **Proposed.** On-device speech transcription and searchable scene/quote/object/sound index with timecoded navigation, optional image/audio embeddings, per-library opt-in and private local index. **Home:** Library / Player / Studio.

### Off-grid circulation and physical transfers

26. **Local Wi-Fi offline media portal (PirateBox/captive-portal concept)** — **Proposed, careful boundaries.** Secondary-adapter local portal for **explicitly shared, permitted** movies, books, zines and software, with connection isolation and visibility controls. It is not permission to expose the entire library or run an uncontrolled public hotspot; review Wi-Fi/router security and copyright first. **Home:** Server / Settings.
27. **Sneakernet USB/SD import/export and dead-drop syncing** — **Proposed.** Device-approved removable-media archive diff, manifests, opt-in bidirectional copy and collision protection. **Never automatically copy from/to a newly plugged drive without explicit consent.** Deduplicate without deleting source material. **Home:** Library / DVR Center / Settings.

### Second-screen and companion context

28. **Spoiler-aware live companion display (tablet/e-ink second screen)** — **First source slice built (2026-12-01), remaining features proposed.** The existing home viewer now hosts a read-only `/companion` screen and `/api/companion` showing current Player title, state and rounded progress from a private native snapshot, without future spoilers, filesystem paths or remote controls. Source: `docs/player.js`, `desktop/library-host.cjs`, `desktop/library-indexer.cjs`. **Still pending:** actor credits, filmography, production notes and fictional maps keyed to verified playback timestamp, e-ink optimization and installed tablet acceptance. Respect metadata licensing; no required account. **Home:** Player / Server / Add-ons.

## Suggested ordering, not authorization

**Current gate: DVR + Live TV stability.** Close public/virtual live-channel playback, tuner/EPG reliability, unify antenna/virtual/IPTV recording jobs, and accept the installed one-window DVR Center first. These are already owner-directed work.

**Next logical extensions (owner to select):** (a) smart virtual channel presets and IPTV aggregation, (b) local metadata/NFO curation and authorized subtitle automation, (c) scheduled yt-dlp archival using the existing DVR job engine, (d) TV-remote usability and network tuner interoperability. Do not allow an experimental side feature to derail DVR reliability.

**Optional companion layer:** media requests, *arr compatibility, dedicated music clients, smart-home hooks, trusted sync, watch parties, NFC/cards, gaming/game streaming, automatic disc intake, upscaling and image restoration.

**Research/hardware layer:** Hyperion, weather ambience, intermissions, ESP32 relays, closed-coax CRT output, semantic indexing, offline portal, consent-based sneakernet and second-screen contexts. Require a real hardware/use-case decision and technical feasibility before developing.

## Engineering guardrails and acceptance

- Each feature gets its own approved scope before code is written, with data flow, native dependencies, hardware/network requirements, owner UX, reversible switches and incremental tests.
- UI belongs in existing sections and original styling. No duplicate manager, cloud account, DRM bypass, automatic public media publishing or surprise power/control actions.
- For external projects, compare maintained APIs/licensing/current platform support before copying parts. Some projects are inspirations, not dependencies.
- Distinguish **concept**, **existing foundation**, **source implemented**, **installed accepted** and **release ready**. Search-engine suggestions alone are not evidence of integration.
- Preserve the user’s current priority, free-to-use distribution goals and noncommercial licensing conditions. Public README stays short; technical detail belongs here.
- On future thread handoffs, read `CURRENT_HANDOFF.md`, `DVR_INTEGRATION_PLAN.md`, `VIRTUAL_TV_INTEGRATION_PLAN.md`, then this backlog. As features are actually built, update their status here and link exact source/acceptance.

**Inventory check:** Round 1 = 10; Round 2 = 9; Round 3 = 9. **Total = 28 proposals.**