# DK Kinehall standalone Linux

The current standalone edition uses the approved DK Kinehall interface in a bundled Chromium/Electron runtime. The separate Qt/libmpv source in `native/` is not the installed edition described here.

## Update an existing installation

Run the standard updater in a terminal. It requests shutdown of DK Kinehall and its private Jellyfin server and waits for detected processes to exit; no manual Task Manager step is required:

```bash
python3 - <<'PY'
import urllib.request
import subprocess

url = "https://raw.githubusercontent.com/dereksparks1982/dkkinehall/main/maintenance/update_existing_linux.sh"

with urllib.request.urlopen(url, timeout=30) as response:
    subprocess.run(["bash"], input=response.read(), check=True)
PY
```

The updater synchronizes the Player, Library and native bridge in the existing installation, preserves approved icons and installed codec binaries unless a verified replacement is available, creates a backup, and reopens the player. The private server starts automatically on a new app session and stays running after the player closes. Stop Server stops it for the current session; the next app launch starts it again. The updater aborts before modifying installed files if detected processes do not exit. Installed process detection and lifecycle verification are pending. The default installation location is `~/DKLab/Projects/DK Kinehall`.

## VLC playback statistics in the existing Player

While a video or stream is open, right-click the playing picture and choose **Media information**. The same information dialog contains a live **Playback statistics** section for current position, buffering, dropped frames and measured output frame rate where the playback decoder exposes those values. Network throughput and stream bitrate appear when existing network metrics are available; unknown values display **Not reported**. No separate overlay, player window, browser, account or codec installation is required. Closing the dialog stops its statistics refresh. Actual decoder metrics depend on the source and installed backend.

## New installations

A fully verified standalone distribution package is not currently published in this repository. The existing-installation updater is not a fresh installer. No separate preview installation is required for routine updates.

## New Live TV guide and recording controls

The red **REC** button between Next and Volume starts/stops recording without entering a submenu. Antenna TV captures packets from the already playing station directly to MPEG-TS in `~/Videos/Recordings`; no second tuner or desktop capture is used. Switching channels ends the current antenna recording. IPTV and ordinary video capture the player's decoded video element plus available audio to WebM, without the desktop, cursor, seek bar or controls. Screen/Window recording is a separate optional capture tool. External subtitle overlays are not yet guaranteed to appear in Player Video recordings. Test long recordings and audio on the installed machine.

The Antenna TV toolbar offers both **Refresh Broadcast Guide** (PSIP) and **Refresh Online Local Guide** (XMLTV). The online loader tries free sources in order, extracting only scanned station listings while streaming large gzip archives instead of forwarding entire nationwide guide files through Electron IPC. If broadcasters and providers supply no matches, guide cells remain empty. Reachable IPTV sources are not labeled as successfully playing until media rendering is confirmed. M3U stream-specific HTTP User-Agent/Referer and common HLS variables are supported.

## Live TV

The Library provides Movies, TV Shows and Live TV buttons. Live TV has six sections: U.S. TV, Free TV, World TV, Antenna TV, Saved Channels and My Channels. The Antenna TV section offers Scan Antenna, Load Saved Antenna Channels and Refresh Broadcast Guide for accessible Linux tuners. It displays channel cards with the original 101 DK Media Plus logos; the standard updater installs and verifies the exact pinned artwork, reusing existing verified assets on subsequent updates. Import an M3U channel list and optional XMLTV guide. Programme data is session-only; favourites and imported channels are stored locally. HDHomeRun scanning and playback use the existing native backend; Compatible Linux USB/internal ATSC 1.0 tuners can scan RF channels, load a per-device channel cache and explicitly refresh broadcast PSIP guide data using the native helper ported from DK Media Plus. The helper is compiled by the runtime synchronizer when a C++ compiler and Linux DVB headers are available; no compiler is automatically installed. A future bundled binary is needed for dependency-free fresh installs. ATSC 1.0 tuner playback is implemented in source through the original Player, with automatic loading of saved stations and readable tuning failures. The user has confirmed receiving antenna video on the Hauppauge, while codec breadth and guide reliability still require acceptance; other broadcast standards are separate unfinished work. Public HTTP/HTTPS IPv4 streams now support bounded redirects and rewritten HLS manifests through the loopback-only decoder bridge. LAN redirects stay on the original host. World TV loads IPTV-ORG worldwide or country playlists on demand, with raster logos from playlist metadata, regional free XMLTV where configured and user-supplied guide URLs (including gzip). Guide matching and availability are not guaranteed; DVR remains pending. The native runtime must include the HLS demuxer and required decoder/protocol support; hardware and live playback acceptance remain pending.

Live TV checks actual bundled FFmpeg/FFprobe HLS, MPEG-TS and HTTP/crypto capabilities at runtime. Reconnects for live channels start at the live edge. Available cached channel artwork accompanies the queue item. The free EPG directory includes US2, UK1 and other regional guides; guides remain session-only and unmatched channels show no data.

Automatic Live TV playback now starts through the included FFmpeg decoder rather than waiting for Chromium to reject HLS. Alternate addresses are limited to the same exact channel identifier in the imported directory and public IPv4 validation still applies. Original mode does not transcode. Runtime codec availability is reported; the normal updater does not replace unapproved codec payloads.

Channel metadata is joined from IPTV-ORG's separate current API collections; exact stream URL is a fallback for missing IDs. The free guide is refreshed on demand and periodically while Live TV is open, with bounded regional downloads. A channel with no reliable country or schedule match is explicitly marked unknown. Metadata and logo sources may be incomplete.

Internet TV availability is sampled near visible cards, while successful playback is tracked independently. Cached artwork and programme data persist in the local application data folder. Recordings and scheduled programmes use the bundled FFmpeg and an explicitly chosen destination; Kinehall must remain open. One recording is supported at a time. Replay is opt-in and bounded by completed segments, disk limits and source codec compatibility; use Replay Buffer then Go Live. Commercial candidates in local recordings are approximate; review/approve them before skipping. Automatic commercial skipping is disabled by default.

The standalone player may generate a small seek thumbnail using the bundled decoder when browser preview is unavailable or native playback is active. Only local media is eligible, requests are bounded and cancelled on hover exit. Local collection membership and edition overrides do not alter source videos.

Streaming buffer targets are best effort: Chromium may limit paused progressive buffering, and a bounded fallback resumes when a playable buffer exists. Automatic HLS quality selects a rendition at manifest load/reconnection; it is not seamless in-play adaptive switching. Sources with a single rendition cannot lower their bitrate this way. No hardware decoding capability was added in this pass.

Native network startup preloads before autoplay, with a fallback if Chromium does not fill while paused. Transient playlist/segment requests retry once before response bytes are sent. Compatible stereo AAC-LC audio can be remuxed without encoding; other audio continues through the existing decoder. Automatic buffering decreases after stable playback. No changes to local file encoding behavior.

VA-API network decoding is optional, controlled by Hardware Acceleration. It requires bundled FFmpeg VA-API support, a compatible system driver and an accessible Linux render node. Only eligible 8-bit video transcodes attempt it; passthrough is preferred. A failed hardware initialization is retried in software before output where possible. No driver installation or permissions modification is performed. Actual hardware use must be confirmed in streaming statistics on the installed machine.

Automatic HLS quality attempts in-play rendition changes only for compatible unencrypted muxed MPEG-TS with independent segments, matching codec declarations and aligned programme timestamps. Switches use a discontinuity boundary and retain already advertised segments. Unsupported sources keep the original rendition until reconnect. A short decoder discontinuity may remain; installed validation is required.

Playlist import supports network-address M3U/M3U8, PLS, XSPF and ASX/WAX/WVX. M3U User-Agent and Referer are handled as validated HTTP headers; arbitrary VLC options, XML entities and nested playlists are not executed. Relative addresses are resolved for remotely imported lists. Local filesystem playlist entries and non-HTTP(S) streaming protocols remain unsupported in this pass.

UDP/RTP MPEG-TS is receive-only and explicitly entered in Player Network Media, using a numeric IPv4 multicast group or local interface/0.0.0.0, port 1024–65535. RTP must use payload type 33. The app does not open firewall rules, discover or create broadcasts. Late/backpressured datagrams may drop; no retransmission or RTP reordering in this pass. RTSP and general RTP/SDP remain planned.

## Headless command-line media tools

After a normal update, use the installed CLI (Python 3.8 or newer):

```bash
CLI="$HOME/DKLab/Projects/DK Kinehall/docs/kinehall-cli.py"
python3 "$CLI" --help
python3 "$CLI" probe "/path/to/movie.mkv"
python3 "$CLI" play "/path/to/song.flac" "/path/to/next.mp3"
python3 "$CLI" decode --realtime "/path/to/movie.mkv"
python3 "$CLI" remux "/path/to/movie.mkv" "/path/to/movie.mp4"
```

`play` uses the installed private mpv runtime and plays audio only, with terminal controls; `--loop` repeats the queue and `--start SECONDS` selects a start position. `decode` checks actual decoding without audible or visible output; it does not open the GUI. `remux` copies compatible streams without re-encoding or overwriting an existing output. These commands operate independently of the desktop player. The CLI checks the existing launcher/runtime checksum and stages just the required codec files in temporary storage per invocation, which can take time and disk space. It fails explicitly if the required bundled codec payload is absent. Ctrl+C stops the current operation. This source increment has not yet been accepted against the installed runtime; network streaming and GUI remote control are separate future work.

## Local playback control API

With the standalone app running, the same Linux user can control its existing player:

```bash
CONTROL="$HOME/DKLab/Projects/DK Kinehall/docs/kinehall-control.py"
python3 "$CONTROL" status
python3 "$CONTROL" pause
python3 "$CONTROL" play
python3 "$CONTROL" volume 80
python3 "$CONTROL" seek 120
python3 "$CONTROL" next
```

Also supports `toggle`, `stop`, `previous` and `mute`. The API uses a Unix socket at `$XDG_RUNTIME_DIR/dk-kinehall-control/control.sock`, not a TCP port. Each connection accepts one newline-terminated UTF-8 JSON object (maximum 2048 bytes), for example `{"command":"status"}` or `{"command":"volume","value":80}`, and returns one JSON object followed by a newline. Volume is an integer 0–200; seek is seconds, finite and nonnegative, bounded by the current seekable duration. An `ok: true, accepted: true` response acknowledges dispatch, not completion of asynchronous playback or seek. Status reports the currently loaded title, playback state, position, duration, volume, mute and queue position when available. Commands require an initialized player and selected media, except status. This is a same-user automation API, not remote access from other computers; it does not expose or alter the home viewer. Actual installed-runtime verification is still pending.

## VLC Lua extensions

In the standalone Player, choose **Tools → VLC extensions**, select a trusted local `.lua` file, then select Start extension. Multiple extensions may run concurrently, with independent Stop controls and any available extension menu callbacks. Lua source executes in a separate native Lua process using the ordinary Lua standard libraries; the old literal-command importer and 20-command cap are removed. Supported bridge functions currently cover descriptor, activate/deactivate, menu/trigger_menu, playlist transport/status, volume, basic input metadata and playback variables, timing and messages. The worker prefers bundled Lua 5.4/5.3 shared libraries when present, with system Lua fallback; Python 3 is already required by the Linux updater. A compatible example is available at `docs/tests/vlc-extension-example.lua`.

Only start code you trust: this is process isolation, not an OS security sandbox. Lua runs with your Linux user privileges, including ordinary filesystem and process access. No extensions run automatically. Full VLC-specific dialog, stream/network, event, media-library and other APIs, persistent installation management, verified standalone Lua bundling and installed Electron integration remain outstanding. Unsupported API calls fail explicitly rather than pretending to succeed.

Use **Install extension** to save a selected Lua source in Kinehall's existing user-data directory. It will appear in Installed extensions after reopening the manager or restarting the app. Select Start to run the installed copy, or Run once to execute a selected file without installing it. Stop any active instances before selecting Remove. Removing an installed record does not delete your original Lua file. This version installs individual Lua source files, not multi-file extension packages, and does not automatically run installed extensions at startup. Installed-runtime verification remains pending.

### Extension dialogs

The Lua bridge now supports `vlc.dialog(title)` with `add_label`, `add_text_input`, `add_password`, `add_check_box`, `add_dropdown`, `add_list` and `add_button`, plus basic widget setters/getters and dialog show/hide/update/delete. Buttons call their Lua function with current form values available through widget methods. Dialogs appear as nonmodal Player windows and are removed when their extension stops. HTML/image/spinner widgets and full VLC UI compatibility are not yet implemented; installed testing remains pending.

### Extension networking

The worker supports `vlc.stream(url)`, `vlc.memory_stream(data)`, stream `read`, `readline`, `getsize`, `seek` and `close`, and `vlc.net.connect_tcp`, `listen_tcp`, `send`, `recv`, `read`, `write`, `poll` and `close`. TCP listeners provide `accept` and `fds`. URI helpers include `vlc.strings.encode_uri_component`, `decode_uri`, `make_uri`, `url_parse` and the legacy `vlc.net.url_parse` alias. Network streams use standard certificate verification for HTTPS and a temporary cache for seeking; the worker retains binary data without routing it through the UI. These are networking primitives for extensions, not a new media playback protocol or full VLC API implementation. Only run trusted extensions; an extension can explicitly bind a TCP listener. Backend regression tests: `python3 docs/tests/vlc-lua-network.py`. Full worker and installed compatibility testing remains pending.

### Extension playback events

Declare `capabilities = {"input-listener", "playing-listener", "meta-listener"}` in the extension descriptor, and implement `input_changed()`, `playing_changed(state)` and `meta_changed()` as needed. Kinehall delivers media-selection, playback-state and observed title/duration/track metadata changes to active extension workers. A legacy `status_changed(state)` handler is used if `playing_changed` is absent. Pending events of the same kind coalesce while a Lua callback is running, and stop discards pending callbacks. Load `docs/tests/vlc-lua-events.lua` through Tools → VLC extensions to observe callbacks. State mapping and complete installed-runtime compatibility remain pending verification.

### Lua dialog rich-content widgets (1.6.0)

`dialog:add_html(text, ...)` displays non-editable rich content; `dialog:add_image(path, ...)` displays a local image (absolute or installation-relative path); `dialog:add_spin_icon(loop_count, ...)` creates a spin icon, with zero for continuous animation. Use `widget:animate()` or `widget:stop()` to restart or stop animation. HTML is displayed in an isolated read-only frame. Full installed runtime acceptance remains pending.

### Lua configuration directory API (1.7.0)

`vlc.config.datadir()`, `userdatadir()`, `homedir()`, `configdir()` and `cachedir()` return the corresponding local paths. `vlc.config.datadir_list(name)` returns the user and installation data paths with the optional name appended. The three extension-writable directories are created under the existing application user data folder on demand. VLC-specific configuration values (`get`/`set`) and third-party acceptance remain outstanding.

### DK Add-ons Manager (1.8.0)

Open Tools → DK Add-ons Manager. Import a ZIP or select an unpacked Kodi add-on or Plex bundle directory. The manager identifies the package from its manifest, displays declared metadata, copies it into persistent app storage and can remove that copy without touching the original. Packages do not run yet. The existing VLC extension manager remains available separately.

### Kodi video plug-in preview (1.9.0)

In Tools → DK Add-ons Manager, import a trusted Python Kodi video plug-in and click Open. The initial bridge supports basic directory listing, same-plugin navigation, per-add-on settings storage and HTTP/HTTPS media handoff. The Python process runs with your OS user's access. External dependencies and full Kodi API compatibility are not yet implemented. Legacy Plex packages can be imported but not run. Installed acceptance remains pending.

### Legacy Plex channel preview (1.10.0)

Import a trusted Plex bundle and click Open in Tools → DK Add-ons Manager. The initial Python 3 framework adapter supports simple channel directories, callbacks and HTTP/HTTPS playback results. Python 2-only code, metadata agents and the complete legacy framework are not yet supported. Kodi typed settings and declared defaults are also now implemented. Runtime acceptance remains pending.

### DK Studio (1.11.0)

Open Studio from the Library navigation. Create a project in any of the five workspaces, save notes and source references, export/import project JSON, estimate disc capacity or export a printable SVG front cover. Existing media operations remain available through Studio shortcuts. Dedicated render, mixing, burning and restoration engines are still in development. Add-ons, Skins and Maintenance are also accessible from the Library. Third-party skins are not yet supported.

Version 1.11.1: the existing button click sound preference also applies to clicking or tapping the video surface.

Version 1.12.0: Home replaces the Player Library button; both pages have direct Server Settings shortcuts. Maintenance is in Settings. Floating dialogs support mouse and touch dragging; anchored menus remain anchored.

Version 1.13.0: Home Add-ons opens directly in a shared modal. Clicking/tapping outside dialogs requests dismissal, respecting active-operation guards. Sidebar dividers separate Player and creative tools. VLC Lua file and directory API subset added.

Version 1.13.1: white Settings shortcuts on both pages; Player Server shortcut displays live Jellyfin status.

Version 1.14.0: end-of-playback local movie and TV recommendations offer a 30-second opt-in prompt after the queue ends; timeout does not play anything. Existing queue playback is unchanged. Server lights follow the Server label. VLC Lua XML and charset helpers added.
