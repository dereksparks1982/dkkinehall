# Integrated Live TV and U.S. digital channel roadmap

Status: **1.30.0 with a large unaccepted Live TV source build; antenna video reception confirmed, guide and recording acceptance pending.**

## Connected Hauppauge WinTV-HVR-955Q
The user's Ubuntu kernel recognized USB ID 2040:b123, cx231xx DVB driver, LGDT3306A VSB/QAM frontend and `/dev/dvb/adapter0/{frontend0,demux0,dvr0}`. An antenna is attached. The 1.30.0 helper can now tune a saved ATSC 1.0 channel by program ID and stream its MPEG transport to the original Kinehall Player. The user has confirmed KSNW-DT antenna video playback and several received channels. New guide sources, recording duration and complete audio/codec acceptance remain **untested on the installed machine**. The helper's capabilities are checked so stale scanner-only copies cannot be used for Live TV playback. Direct ATSC MPEG transport recording is now source-built; scheduled DVR and timeshift remain planned. Integrates with the existing Kinehall Live TV, original Player, guide, favorites and DVR paths.

**Next hardware-test slice (2026-11-30):** Automatically restore saved ATSC services in the Antenna TV screen, propagate helper scan and guide diagnostics, and show native stream startup faults in the original player. These are source changes awaiting testing on the connected Hauppauge. Use Scan Antenna if no cached stations appear, then Watch Live to check picture and AC-3 sound.

**Classic Grid Guide build (2026-11-30):** Added a separate reusable grid UI with 30-minute columns, channel-number rail, yellow programme selection, top programme details and 2-hour navigation, inspired by early 2000s satellite EPGs. Channel Cards remains selectable. Existing ATSC PSIP/XMLTV sources feed the schedule; coverage and exact EPG-to-callsign matching require validation on the installed tuner.

**Live PSIP capture (2026-11-30):** The native helper now exposes guide-live using the previously imported DK Media Plus current-multiplex guide reader. The original player begins a bounded guide harvest after stable antenna transport arrives, without retuning the frontend. Reopening the Antenna TV screen reloads this persisted guide and retains optional US XMLTV fallback. This is not a guarantee that stations broadcast EIT or that every title is decodable; installed reception/EPG validation is pending.

**Large Live TV source slice (2026-11-30):** Added streamed filtered XMLTV for large U.S. local guides, fallback providers and true callsign matching, M3U HTTP headers, ordinary HLS variable support, honest HTTP responsiveness labels, one-click Player Video recording, direct ATSC transport recording and packaging for the new extractor. Actual hardware acceptance is still pending and no local update or release tag has been performed.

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
3. **ATSC 1.0 source-built, hardware acceptance pending:** tuning and original Player MPEG transport handoff added in 1.30.0. Verify actual Hauppauge audio/video/subchannels, tuner availability, signal diagnostics, channel rescan and local guide. HDHomeRun playback uses its existing separate network path. ATSC 3.0 support remains a separate hardware and encryption investigation.
4. Improve guide mappings, timing and timezone/DST behavior, legitimate free EPG feeds, no-data display, schedule validation.
5. Establish actual played/decoded status distinct from HTTP reachability, bounded retries, buffer recovery, consistent errors, provider failover, and large-list performance on limited hardware.
6. Finish reliable DVR recordings with sound, permitted broadcasts, pause/rewind live TV and schedule/series reliability. Recording must be tested for each source type.
7. Acceptance: test no network, stale cache, disappearing providers, malformed/duplicate streams, different states, source switch mid-fetch, U.S. channel selection, actual playback, codec bundle, guide, tuner, disk usage and recordings on installed Ubuntu.

## Honest limitations
The national internet playlist is not an antenna scan for the user's physical location. A station listing does not mean the stream is online, region-accessible or authorized for redistribution. Receiving local over-the-air television requires suitable hardware and broadcast signal. No pay-TV bypass, DRM removal, login scraping or geo-restriction evasion. Kinehall remains free, offline-first for local media, account-free and single-window.
