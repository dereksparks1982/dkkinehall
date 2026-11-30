# Integrated Live TV and U.S. digital channel roadmap

Status: **1.29.0 source scaffolding; installed reception not verified.** Integrates with the existing Kinehall Live TV, original Player, guide, favorites and DVR paths.

## First-use behavior
Six Live TV choices: U.S. TV, Free TV, World TV, Antenna TV, Saved Channels, My Channels. U.S. TV reads the iptv-org national U.S. directory automatically. Users may select a U.S. state or territory to load a supplemental regional list. Free TV uses public Free-TV listings. World TV continues the existing country selector; custom playlist import and network streams move under My Channels, without being removed.

Source registry:
- https://iptv-org.github.io/iptv/countries/us.m3u
- https://iptv-org.github.io/iptv/subdivisions/us-ks.m3u (Kansas example; only a selected region is fetched)
- https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8
- Existing world directory: https://iptv-org.github.io/iptv/index.m3u

Remote playlists are fetched through the existing bounded standalone IPC and parsed without evaluating playlist directives. On-demand and twelve-hour refreshes keep bounded channel listing caches as an offline fallback. No stream data or third-party application code is bundled. Catalog metadata, channel logos, filtering, search, EPG/XMLTV, favorites, network stream checks, alternatives and DVR scheduling reuse existing Kinehall logic.

## U.S. coverage expansion backlog
1. Prioritize broadcaster-operated public FAST and free-to-air streams; verify source authorization, publisher terms and geographic restrictions. Do not assume a listed URL is legitimate or playable. Display provenance and last refresh.
2. Identify and deduplicate channels by station callsign, digital virtual channel, TV market and guide ID, not just URL. Preserve multiple variants for automatic same-channel fallback. Improve U.S. state and designated market area browsing, optionally using user-entered ZIP code.
3. Finish real local antenna reception: Linux DVB and ATSC 1.0 tuner tuning, transport-stream handoff to the original Player, HDHomeRun playback, scan results, signal diagnostics, rescanning, local guide. ATSC 3.0 compatibility depends on hardware and encryption status and is a distinct investigation.
4. Improve guide mappings, timing and timezone/DST behavior, legitimate free EPG feeds, no-data display, schedule validation.
5. Establish actual played/decoded status distinct from HTTP reachability, bounded retries, buffer recovery, consistent errors, provider failover, and large-list performance on limited hardware.
6. Finish reliable DVR recordings with sound, permitted broadcasts, pause/rewind live TV and schedule/series reliability. Recording must be tested for each source type.
7. Acceptance: test no network, stale cache, disappearing providers, malformed/duplicate streams, different states, source switch mid-fetch, U.S. channel selection, actual playback, codec bundle, guide, tuner, disk usage and recordings on installed Ubuntu.

## Honest limitations
The national internet playlist is not an antenna scan for the user's physical location. A station listing does not mean the stream is online, region-accessible or authorized for redistribution. Receiving local over-the-air television requires suitable hardware and broadcast signal. No pay-TV bypass, DRM removal, login scraping or geo-restriction evasion. Kinehall remains free, offline-first for local media, account-free and single-window.
