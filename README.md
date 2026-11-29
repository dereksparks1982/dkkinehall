# DK Kinehall

![DK Kinehall standalone media player screenshot](assets/images/Screenshot%20From%202026-11-27%2011-20-10.png)

![DK Kinehall standalone media library screenshot](assets/images/Screenshot%20From%202026-11-27%2011-24-49.png)

**Your movies. Your music. Your player.**

DK Kinehall (ДК Кинехолл) is a free media player made by **DK Softworks**. Watch movies and TV shows or listen to music saved on your own device.


## Offline first: your media, your hardware, your control

No mandatory account, subscription, internet activation or outside authentication is permitted for local playback, browsing the saved library, Continue Watching, local artwork/subtitles, conversion, recording or local-network viewing. Cached art and local files take priority; new online metadata and internet streams remain optional. The application must remain usable when the internet is disconnected but the home network still works. This is a permanent release acceptance requirement; a disconnected installed-system test remains pending. Local-network casting now reports receiver playback state and timing when supported and offers direct-file seeking; converted live streams remain non-seekable. Experimental Chromecast / Google Cast support discovers compatible devices on the local IPv4 network and sends compatible H.264/AAC MP4 or MP3 files in Automatic quality. Playback controls and status use the local receiver connection. Google's Default Media Receiver may itself need internet access; this does not affect Kinehall's offline playback. Use only on a trusted LAN: device identity authentication is not implemented. Actual Chromecast hardware playback, conversion for incompatible files and broader discovery remain unverified.

## Our direction

DK Kinehall aims to match VLC's practical playback and media tools, exceed them with an integrated personal cinema and television library, support extensions from multiple media-player ecosystems, and eventually provide an optional self-hosted media server and Plex migration tools. The desktop player will remain free, ad-free and usable without a subscription, mandatory account or separate server. Third-party streams may have their own access conditions. These are development commitments, not claims of completed feature parity. See the [master roadmap](docs/ROADMAP.md) for planned work and acceptance requirements.

## Features

- Smooth monochrome glass controls use the three approved blank artwork masters, with nine-slice scaling for regular and square buttons, independently drawn text and glyphs, transparent corners and inset playback focus outlines. The current faceted DK app icon and media artwork remain unchanged. Stream output also supports publishing to an existing RTSP server over TCP, up to four independently reconnectable HTTP receivers, HTTP connection/byte/failure statistics and up to twenty reusable local output profiles. HTTP and RTSP output are unencrypted; each HTTP receiver starts from the selected offset and may require its own conversion. RTSP requires a compatible external publishing server. The Broadcast Manager in Media → Stream output supports named independent channels and optional one-time start/stop dates. Up to four active or scheduled channels (including Quick Stream) share the bundled engine; up to four HTTP receivers across all channels. Scheduled starts retain the selected file and output configuration. Schedules are session-only: closing the application cancels them. Recurrence, persistent schedules and playlist broadcasting are not implemented yet.

- The Player's eight header menus have equal dimensions. Collapsed Library navigation uses equal square glass controls, retaining blue commands, the red Player button and white Server status shortcut. Media → Stream output supports HTTP (MPEG-TS) in addition to UDP/RTP: choose a local interface or leave automatic, start the stream, and open the displayed receiver URL in a compatible player. HTTP serves up to four receivers, starts encoding separately on each connection, and remains available until Stop or application shutdown. It is unencrypted and not intended for direct public internet exposure.

- The standalone Player and Library use the approved red, white and blue smooth glass button artwork, with separate square transport textures, live text/icons and unchanged control sizes. The installer generates transparent DK app icons from the approved master (16–1024 px), replaces the header/idle artwork and registers the refreshed Ubuntu dock/window icon. No extra image software is required. Library navigation, settings, menus and Live TV actions share the same artwork. Both language selectors use transparent outer corners; Library language selection retains full-size, readable dimensions regardless of poster zoom. The red Player shortcut returns to playback, and the white Server button opens Server Settings directly while retaining its status light. Media cards remain unchanged.

- The Player header Settings menu opens directly below its button, matching the other application menus. Choose a settings category to open its existing controls; the playback-bar gear remains available.

- Library Home opens both Movies and TV Shows shelves by default on each launch; collapse either during the current session. Media → Playback devices (also Settings → Network) discovers compatible DLNA MediaRenderer devices and lists their names and addresses. Select a discovered DLNA renderer to request playback of the current supported local file from the beginning, with remote Play, Pause, Stop and Disconnect. Automatic casting inspects source codecs, prefers direct playback for conventional H.264/AAC MP4 or MP3, and otherwise uses bundled FFmpeg H.264/AAC MPEG-TS conversion. Choose Automatic, 1080p, 720p or 480p; explicit resolutions force conversion without intentional upscaling. Automatic retries with conversion if the receiver rejects the initial direct-play command. Converted streams do not support seeking, and receiver support for live MPEG-TS varies. No Chromecast support yet. Casting uses a temporary receiver-specific local HTTP session. The bottom-left DK Kinehall / DK Softworks footer opens this repository in the default browser.

- Russian tricolor interface: red DK, white Kine, blue hall; blue menu/navigation buttons, red primary/destructive actions and a white language selector on both Player and Library. Library Home uses blue sidebar navigation, red active-page accent and matching featured-title controls. Existing mosaic background, artwork and card dimensions retained. Continue Watching places the most recently played item at the far left and returns the shelf to the left edge when the first item changes.

- Player → Media → Stream output (also Settings → Network) sends a selected local media file over UDP/MPEG-TS or RTP/MPEG-TS to an explicit IPv4 unicast or multicast destination. Start from the beginning or current position; start, stop and view sender progress independently of local playback and Jellyfin. Compatible H.264/AAC streams can be copied; other formats use bundled H.264/AAC conversion when available. The receiver must open the displayed address. RTP uses an even port and the following RTCP port. No account or listening server is required.

- Local native playback favors faster low-latency encoding when video conversion is necessary. Repeated or sustained low-buffer stalls with active motion interpolation or restoration can trigger one source-rate recovery at the current position, retaining audio selection and saved preferences. Compatible H.264 video is still copied without re-encoding when opening from the beginning with no active video filters. Accurate resumed playback may still require video encoding.

- Automatic local playback now checks the selected/default audio codec conservatively and retries native decoding once if the browser reports zero decoded audio bytes while playback advances. DVB bitmap subtitles are selectable through native subtitle controls, including native-decoded TV streams, with compatible decoder support. Recorded DVB teletext subtitle tracks can be extracted as text when the bundled libzvbi decoder is available. Live teletext page browsing is not implemented.

- Audio Settings includes read-only digital audio diagnostics: attached Linux HDMI receiver capability reports (ELD), advertised Dolby/DTS formats and PCM channel counts, digital endpoints and bundled FFmpeg IEC 61937/ALSA capability checks. Current playback remains decoded PCM. This is preparation for native bitstream output, not active passthrough.

- Settings is a dedicated Player header button after View, opening the existing categorized settings directly. Tools retains its utilities. Audio Settings adds rumble reduction, speech band and hiss reduction filters plus spectrum bars and waveform visualization for audio-only playback. Defaults are Off; settings are remembered. The 200% master volume and existing output/EQ graph remain available.

- Picture Settings offers optional 360-degree equirectangular projection (fixed yaw, pitch and field of view) and stereoscopic side-by-side/top-bottom eye extraction or red/cyan anaglyph playback. Requires bundled v360/stereo3d filters; default Off and Original bypass. Not a live VR viewer. The queue Forget Folder button is red.

**Development version 0.9.4** consolidates collections, metadata, navigation, disc playback and conversion, HDR tone mapping, and queue improvements. Up Next retains only its folder access controls; scanning, trash and metadata refresh are in Library. Picture Settings now offers optional temporal noise reduction, debanding and combined archive restoration, with Original mode bypass and default Off. Filter availability and installed picture quality require verification.

- Picture Settings includes optional HDR-to-SDR tone mapping for correctly tagged PQ/HLG BT.2020 sources. Automatic (Mobius), Hable, Mobius and Reinhard curves are available when the bundled FFmpeg has zscale and tonemap. Output is tagged SDR BT.709; default Off, original playback and SDR remain unchanged. Native HDR display output is not claimed.

- Convert an opened DVD title, Blu-ray playlist or VCD/SVCD video track to MKV (stream copy), MP4 or WebM where the bundled codecs support the format. Export retains compatible audio, chapter and subtitle streams, shows progress with cancellation, verifies the output and never overwrites an existing file. Disc playback is paused for conversion; direct protected-disc decryption is not supplied.

- Up Next gold cards extend across the available panel width with a red X in the top-right corner and wrapping movie titles. Blu-ray playback can select an accessible ISO image through the native chooser when the bundled libbluray protocol supports it, list folder playlists and switch playlists on an opened disc without selecting the source again. Original interactive menus remain outstanding.

- Open VCD/SVCD folders from the disc dialog, including mounted media exposing standard MPEGAV/AVSEQ.DAT or MPEG2/AVSEQ.MPG tracks. Select one track or queue all accessible tracks in order. DVD menu preview can read menu video/audio with exact title-set, language-unit, program-chain and program coordinates when the bundled dvdvideo demuxer supports it. Interactive authored menus, raw VCD sectors and playback-control menus are not implemented.

- Audio CD extraction for an opened audio disc: select one track or the entire disc, FLAC/WAV/MP3/AAC, progress and cancellation, no overwrite, completed tracks retained. Uses available native disc tags when exposed by the decoder. Library mouse navigation records Home, Movies, TV, Collections and nested collection/season routes; numbered movie recovery also clears stale automatically verified names and rejects raw filename matches.

- Audio CD playback: Open Audio CD in the disc dialog, detect Linux optical drives, read the disc's track boundaries and navigate tracks using chapter controls. Uses the bundled libcdio input when present; no music-library changes. Physical-disc validation, CD-Text and ripping remain outstanding.

- Collection covers are separate from individual movie posters: use available Jellyfin or TMDb collection art, a collection-specific title cover offline, or right-click to refresh or choose a local image. The shared background paints on the unzoomed root rather than the zoomed library body.

- Linux updates stage the approved tricolour using full-width and full-height background sizing; the updater recognizes both previous and current background rules without restoring the cropped version.

- Open accessible Blu-ray BDMV folders (including mounted discs) from Open DVD, with automatic longest-playlist selection or a specific playlist number when the bundled FFmpeg and FFprobe support Blu-ray. Original disc menus and protected media are not supported by this source pass. Actual installed decoder capability and disc playback remain to be verified.

- Numbered movie filenames are cleaned for metadata matching without renaming files. Exact numeric titles are preserved or checked against the original filename. Collections automatically combine local title/year identities, available provider collection information and server memberships; manual collection controls remain available. The shared mosaic background fills the viewport without losing its red stripe.

- Standalone Player and Library use the approved geometric white, blue and red mosaic background. Next Suggestion cycles available local movies and reports unavailable alternatives. Gold chapter markers clear the seek handle as it passes. Mounted optical DVDs are detected, with title/chapter/angle validation when disc metadata is readable.

- Player Library and Up Next action buttons match the lower folder action grid dimensions, including dock resizing.

- Convert Video includes a lossless remux mode for MP4, MKV, MOV, WebM, AVI and MPEG-TS. Copy compatible streams without re-encoding, retain chapters and metadata where supported, and use the existing progress and cancellation controls. Incompatible streams fail without changing the source.

- Single-file conversion allows selection of a video track, one or all audio tracks, and compatible subtitle tracks. Audio extraction allows choosing the source audio track. Track labels show available language, title, codec, resolution or channel count. Batch conversion retains automatic first-track selection.

- Player colour accents: red Play/Pause, Volume, Reset, Library and Add Files buttons, red seek bar with visible gold chapter markers and red button hover outlines; Scan Library is gold. Other button backgrounds are unchanged.

- Video conversion, audio extraction, trimming and joining show processing progress, elapsed media time and encoding speed. Cancel an active job without overwriting source files; completed batch outputs are retained.

- Trim videos by start/end time or join ordered clips through Tools. Accurate re-encoding saves MP4; lossless stream copying saves MKV and requires compatible streams for joining. Re-encoded joins normalize picture size and frame rate. Original files remain unchanged.

- Recordings are automatically saved with dated filenames in the Recordings folder inside Videos. The recording panel displays its actual path; interrupted recordings retain any captured data as a partial WebM file.

- Convert multiple local media files sequentially with a shared preset, choose a destination folder, and review individual results. Recording defaults to 24 FPS with automatic, cinema, broadcast and custom frame rate choices.

- Reuse built-in conversion profiles or save named custom presets for video resolution, encoding quality and audio bitrate.

- Convert local videos to MP4, MKV, WebM, AVI, MOV or MPEG-TS through Tools → Convert Video. The first video and optional first audio track are encoded into a separate file without subtitles; the original remains unchanged.

- Extract the first audio track from a local media file to MP3, FLAC, AAC or WAV through Tools → Extract Audio. The original file is preserved.

- Player notifications appear at the top left, leaving the top right clear for the volume indicator.

- Media Recording: capture a screen, window, camera or microphone to WebM, or export video recordings to MP4 with H.264, H.265 or MPEG-4 video and AAC, ALAC or no audio; WebM supports automatic, VP8 or VP9 video selection; adjustable capture dimensions, video/audio target bitrates and MP4 encoding quality; select available capture devices, include microphone audio and available Linux output-monitor audio with video, pause, resume, save or discard. Actual device support depends on the installed desktop runtime.

- Play movies, TV shows and music.
- Organize your local media with posters, titles and movie information.
- Resume videos with Continue Watching and manage your Up Next playlist.
- In the standalone Library, search titles, filter movies by genre, decade, actor, director or filename-marked edition, and save movies or entire TV series to your local Watchlist.
- Add large TV collections to Up Next without scanning every episode at once.
- Adjust picture, sound, subtitles and playback speed. Standalone audio supports 0–200% volume, selectable stereo headphone/speaker modes, remembered volume by mode, a headphone EQ preset, dialogue enhancement, volume leveling and optional post-gain peak protection.
- Optional standalone Skip Intro and Skip Credits buttons for explicitly named chapters. Skipping is manual by default; automatic options are off unless enabled. Unmarked introductions and credits are not detected yet.
- Watch fullscreen or resize the player.
- Use the interface in English or Russian.

The standalone Linux edition also offers library scanning, file information, library cleanup and additional playback controls. Live TV is built into the Library beside Movies and TV Shows. Discover network media servers, enter a compatible HTTP/HTTPS stream, import an M3U channel list, find HDHomeRun and local television tuners, browse free internet channels by country through World TV, and save favourites. The channel guide uses the original DK Media Plus artwork (installed by the updater) and uses available playlist logos and supports free regional or manually supplied XMLTV guide URLs and files for the current session. HDHomeRun playback requires compatible hardware. Compatible Linux ATSC 1.0 USB/internal tuners have a ported native channel scanner and broadcast programme-guide reader, pending hardware validation and helper compilation. Local antenna playback and DVR remain outstanding. HLS and validated redirects are added at source level; actual playback requires a compatible bundled decoder and working upstream streams.

## Library controls

The Player header menus group each action by purpose: Media opens sources, Playback controls transport, Audio handles sound and voiceover, Video handles picture and snapshots, Subtitle handles caption tracks, Tools handles recording/conversion and diagnostics, and View handles display modes. Library scanning and metadata refresh remain in the library controls.

The Your Movies and Your TV Shows section headings use plain white text with fully visible expand/collapse arrows, without button boxes.

Movies, TV Shows and Live TV are the three standalone library navigation buttons. The Player and Library use the Russian tricolor palette with blue navigation, red primary actions and white accents.

- **Ctrl + mouse wheel:** Enlarge or shrink the library.
- **Ctrl + middle-click:** Restore the default library size.
- **Right-click a title:** Access file and library management options.

## Get started

1. Open DK Kinehall.
2. Choose a video or music file, or select a title from your library.
3. Press Play.

**[Try the Web App](https://dereksparks1982.github.io/dkkinehall/)**

**[Standalone Linux edition: standard update instructions](docs/PORTABLE_LINUX.md)**

The normal installed-player updater synchronizes the Player, Library and native application components together, preserving installed codec binaries unless a verified replacement codec package is available.

## More information

- [Third-party credits](THIRD_PARTY_NOTICES.md)
- [Contact DK Softworks](CONTACT.md)

## Free to use

DK Kinehall is free for personal and business use. DK Softworks' original software may not be sold or repackaged for distribution without permission. See the [license](LICENSE) for the full terms.

World TV uses public channel directories and free regional programme guides where available. The player reports specific decoder, broadcaster, connection and format failures instead of treating every unavailable stream as the same error. Live playback and guide matching depend on the stream and bundled decoder.

Live TV starts through the included decoder in Automatic mode and may try up to two alternative addresses for the exact same playlist channel ID. Original mode remains unconverted. No paid guide or tuner is required for internet channels.

World TV matches channels against the IPTV-ORG channel, feed, logo and stream databases for country, category, language and station artwork. Free regional guide downloads are matched by channel ID or unambiguous country-specific name. Coverage depends on published source data; unknown information is explicitly labelled rather than invented.

Live TV also has cached availability checks, persistent channel artwork and programme data, recently opened channels, time-selectable programme schedules, local recording and series rules, and opt-in disk replay for supported streams. Keep Kinehall open for recording. Recordings are written to a folder you choose. Commercial analysis suggests possible breaks in local videos for your review; skipping approved breaks is manual unless you enable automation.

Standalone seek previews can use the included native decoder for supported local files. Create personal movie collections from the movie right-click menu, filter by collection in release order, and edit edition labels without changing filenames. Possible alternate versions are grouped by title and year for review.

Live TV cards use aligned, fixed-size artwork, programme and action areas. The gold favourite star toggles saved channels without rebuilding the channel grid; full programme descriptions remain available through programme-title hover and the schedule.

Network settings include Automatic or adjustable 1–30-second buffer targets, HLS quality preferences and optional streaming statistics. Small completed HLS segments are reused, automatic quality can select a lower bitrate on reconnection, and prolonged stalls trigger bounded recovery. Buffer targets are best effort and depend on the source and browser.

Streaming recovery also retries transient HLS segment and playlist requests before restarting a channel. Native playback prebuffers before autoplay; compatible stereo AAC-LC streams may be passed through without re-encoding. Automatic buffering can reach 30 seconds and relaxes after sustained stable playback.

The existing hardware acceleration preference also controls optional VA-API decoding for eligible internet video on Linux. Compatible streams still use passthrough first. If the bundled decoder or render device cannot support hardware decoding, Kinehall falls back to software; streaming statistics distinguish hardware initialization, confirmed decoder output and fallback.

Automatic quality can now attempt in-session HLS rendition switching for a restricted class of compatible live MPEG-TS streams. Already advertised segments keep their original URLs, and changes use verified aligned timestamps and a discontinuity boundary. Other streams retain reconnect-based quality selection.

Live TV now imports M3U/M3U8 channel lists, PLS, XSPF and ASX-family playlists from local files or public HTTP(S) URLs, retaining supported channel names and artwork. The Player's Open network URL command also accepts explicitly entered public HTTP(S) media through the guarded local proxy. HLS playback manifests remain distinct from channel lists.

The standalone Player accepts explicitly entered UDP MPEG-TS and RTP MPEG-TS receiver addresses, such as udp://@239.10.10.10:5000 or rtp://@239.10.10.10:5000, and local unicast receiver addresses. Streams must already be available on your network. RTP requires static MPEG-TS payload type 33. Other RTP payloads and RTSP are not yet supported.

The standalone Player can import local UTF-8 M3U, M3U8, PLS, XSPF, ASX-family and WPL video playlists from its welcome screen or Up Next. Relative paths, absolute local paths and local file URLs are resolved in order; confirm the file list before adding it. Missing, duplicate, remote and unsupported entries are skipped. The importer does not fetch network URLs or execute playlist directives. Local video scope and the 256-entry limit apply. Installed playback verification remains pending.

XSPF uses local URI references; ASX-family and WPL import ordinary local media entries only. Alternate references, nested playlists, base overrides, custom XML entities and remote streams are not executed or imported by the local playlist tool.

Standalone library cards now show a gold checkmark for completed videos and red progress bars for partially watched videos. Right-click a movie, episode or series to mark it watched or unwatched; season controls mark all local episodes at once and display the watched count. Filter by viewing status. Continue Watching requires at least 10 seconds of measured advancing playback for new records; older histories use the saved position as an approximation. Manual resets clear progress and suppress legacy resume fallback. Existing completion records remain intact; no history is fabricated for missing records.

Every standalone library poster has a permanent gold-outlined watched-status circle. Click it to mark the video watched or unwatched without starting playback. Series circles toggle all local episodes after the existing bulk confirmation. Right-click and season controls remain available.

Playback startup correction: a duplicate variable declaration in the network settings panel prevented the player script from loading, including episode selection from the Library. The declaration conflict is corrected; installed playback still requires acceptance.

The Up Next playlist import button uses the compact **+ Playlist** label in a three-column action row; the welcome-screen import label remains unchanged.

Standalone Network media includes **Find multicast streams (SAP)**: listen for up to 12 seconds for compatible IPv4 SAP/SDP announcements on 224.2.127.254:9875, then select an RTP MPEG-TS stream to play or queue. Only single-stream static payload 33 announcements are supported; no background listener or arbitrary SDP execution. A quiet network may require another scan. Installed reception has not been verified.

Standalone Network Media accepts explicitly confirmed trusted private IPv4 `rtsp://` sources, for example `rtsp://192.168.1.20:554/live`. Native FFprobe/FFmpeg uses RTSP over TCP and the existing playback pipeline; no credentials, public initial addresses, UDP RTSP, or browser playback. A trusted RTSP server may redirect TCP connections, as the native confirmation explains. Actual bundled decoder support and camera playback still require installed validation.

Expanded RTSP input supersedes the previous local-only RTSP limitation: remote/public and local hosts, DNS names, IPv4 and IPv6, URL username/password (percent-encode reserved characters), automatic/TCP/UDP transport, and RTSPS over TCP with requested TLS certificate verification. Example: `rtsp://user:password@camera.example.com:554/live`. Confirmation and queue display host only; entered addresses are cleared from the field. Credentials remain in the session grant and FFmpeg process arguments (visible to sufficiently privileged local processes), not a secure credential vault. RTSPS requires a bundled FFmpeg version with RTSP TLS verification options and trusted certificates; unsupported options fail rather than silently disabling verification. Redirects remain controlled by FFmpeg. Real stream, authentication and TLS acceptance pending.

Standalone Network Media also accepts direct `rtmp://` playback addresses for local or remote servers, including DNS, IPv4 and IPv6, and URL-provided stream paths, query parameters and credentials where supported by the server and decoder. Example: `rtmp://stream.example.com/live/channel`. The native decoder opens FLV over RTMP/TCP, with live or recorded input selected by the server. Confirmation and queue labels show only the host; the input is cleared. RTMP is unencrypted; secrets may be visible to privileged local process inspection. RTMPS, tunneling variants, separate authentication flows, publishing and actual bundled RTMP capability verification remain outstanding.

Network Media accepts SRT MPEG-TS input, e.g. `srt://stream.example.com:9000?mode=caller&latency=200000` (latency in microseconds), or `srt://0.0.0.0:9000?mode=listener`. Caller, listener and rendezvous modes, stream ID, passphrase and key-length options are accepted; listener binds the requested port only after confirmation and actual playback. One native receive/remux process supplies the probe and decoder via an 8 MiB rolling buffer and loopback-only HTTP, with inactivity cleanup. SRT needs a bundled FFmpeg built with libsrt; this has not been verified in the current installed package. Input is live MPEG-TS, not arbitrary file-mode SRT. Passphrases are not shown in queue/confirmation but remain visible in native process arguments to sufficiently privileged local inspection.

Network Media recognizes HTTP(S) `.mpd` MPEG-DASH manifests automatically; select Open as MPEG-DASH manifest for extensionless manifest URLs. The native FFmpeg DASH demuxer handles compatible unencrypted live and recorded streams, using network-only protocol options and requested TLS verification. The grant is session-scoped and confirmation/queue labels omit URL credentials and query values. DASH is not treated as an IPTV live-only channel, so finite content can finish and use existing seeking when supported. The installed decoder must provide DASH and relevant HTTPS/TLS support; automatic bitrate switching, DRM playback and representation selection are not implemented in this pass.

RTMPS encrypted playback is source-added alongside RTMP. Enter `rtmps://stream.example.com/live/channel` in Network Media; local and remote DNS/IPv4/IPv6 are accepted. The native decoder uses RTMPS/TLS/TCP only and requests certificate verification. Both bundled binaries must advertise RTMPS, TLS and FLV and report the native GnuTLS build configuration; other TLS backends and librtmp are not enabled for this path until validated. No automatic downgrade to RTMP. Hostname/certificate behavior, bundled compatibility and actual encrypted playback require installed acceptance. As with RTMP, stream keys and credentials are not shown in queue/confirmation but may be visible in native child arguments.

IPTV recovery correction: HTTP(S) Live TV starts as soon as the native player can decode, rather than hard-pausing until a fixed buffer target is met. Chromium manages live buffering; the selected buffer target remains informational for this path. Failed native sessions are closed before reconnecting, software decode is selected for retry without changing global hardware settings, early media errors are handled, and terminal network errors remain visible until the next action. Existing channels, saved guide/artwork and other protocol support are unchanged. Actual affected-channel playback remains to be checked on the installed player.

RIST live MPEG-TS input is available in source via Network Media, e.g. `rist://stream.example.com:9000?rist_profile=main&buffer_size=1000` or listener `rist://@0.0.0.0:9000`. Simple/main/advanced profile options, retransmission buffer in milliseconds, FIFO options and optional `encryption=128` or `256` with `secret` are forwarded as native decoder options. Uses the existing bounded receive relay with separate session grants; HTTP IPTV playback is unchanged. Bundled librist, profile support, listener and encryption interoperability need installed verification. Secrets are omitted from labels but may be visible to privileged process inspection. Multi-peer, arbitrary librist URL options and output are outstanding.

Button hover appearance: removed hover-specific background, text, border colour and brightness changes across the shared Player, Library, Settings, Live TV and menu styles. Normal approved colours, active selections, artwork and existing focus/outline indicators remain unchanged.

Legacy Microsoft Media Server input: Network Media accepts `mms://`, `mmst://` (TCP) and `mmsh://` (HTTP) for local or remote Windows Media streams. Generic MMS tries TCP then HTTP when supported and remembers the successful transport; explicit schemes stay fixed. Native ASF decoding, capability detection, localized errors and host-only confirmation/queue display are included. MMS is unencrypted. Actual bundled protocol availability, server authentication and live/recorded playback remain to be verified. HTTP IPTV is unchanged.

Remote media files: enter `ftp://host/path/movie.mkv` or `sftp://user@host/path/movie.mkv` in Network Media. Anonymous FTP and URL credentials are passed to the bundled native decoder; SFTP uses native libssh authentication, requires an existing trusted SSH host key and a decoder exposing host-key verification (`-verify 1`). Older unverified SFTP implementations fail closed; never disable verification. FTP is unencrypted. Direct audio/video files use the ordinary seekable network player where the server supports seeking. Credentials are not displayed in the queue or stored in library history, but can appear in local process arguments. Directory browsing, FTPS, remote playlists and actual bundled SFTP verification remain outstanding. Existing HTTP IPTV path unchanged.

Network shares: enter `smb://server/share/movie.mkv` or an authenticated SMB file URL in Network Media. The bundled FFmpeg must expose the native SMB protocol (libsmbclient); otherwise use Browse mounted share (SMB / NFS). That button opens the existing permissioned file picker for shares already mounted by Linux and supports play-now or add-to-queue. NFS currently uses mounted files, not native `nfs://` connections. No automatic mounting, SMB discovery or NFS server browsing. Direct SMB and mounted-share playback, authentication and seeking require runtime verification. SMB credentials are omitted from the queue but can be visible in process arguments. See https://ffmpeg.org/ffmpeg-protocols.html#libsmbclient .

Missing-file recovery: library playback verifies the path before opening the Player. If unavailable, use an explicit Scan Library of assigned folders or Locate File; no automatic recovery scan runs. Right-click Locate File to explicitly select and confirm a replacement when automatic recovery cannot identify it. Relinking transfers catalog watch history and available artwork; unavailable items are excluded from Continue Watching without deleting history or files. Native library scope still applies. Full scan may take time; same-size/timestamp fingerprints are not content hashes. Installed verification pending.

Library Management (standalone): choose Movies and TV Shows directories under Library Settings → Library → Library Management, or use the Add Folder button for the current tab. Only explicitly assigned directories and their subdirectories are scanned, only when Scan Library is requested. No whole-device or startup scans; old out-of-scope catalog cards are hidden. Common partial-file names and files changing during inspection are skipped, but a paused incomplete download with a normal extension is not always detectable. Assign non-overlapping folders; removing a folder hides its catalog records. Clear Movies, Clear TV Shows or Reset Entire Library deletes cached artwork/catalog records, with optional history-only archive for later reconciliation. Folder assignments, actual video files, Live TV and settings are unchanged. Unrecognized TV filenames are grouped in season 0 pending naming/metadata correction. Rebuilding watched history across moved files uses unique fingerprints; collection IDs and legacy resume may require verification. Installed acceptance pending.

Library playback correction (standalone): both the Library and Player views can perform the same read-only file availability check before opening a movie or episode. Native path, file identity and scope validation remain unchanged. Saved folder notification and folder assignments remain unchanged. Installed playback verification pending.

Continue Watching correction (standalone): a decoder ending early no longer counts as a completed local movie or episode. Completion requires the actual playback clock to reach the known source duration; early endings retain saved progress and do not advance or remove the queue item. The viewing threshold is now 10 seconds and manual removal remains. Previously marked watched items can be toggled unwatched and replayed; erased positions cannot be reconstructed automatically.

CUE sheets: the existing local playlist picker accepts UTF-8 `.cue` files referencing supported local videos. Each distinct accessible video is queued once, with valid INDEX 01 positions imported as named chapter markers (75 frames per second). No audio CD image decoding, separate per-track clips, INDEX 00 pregap playback or remote references. The normal local file scope and confirmation apply. Installed playback and CUE acceptance pending.

Theater Mode (standalone): select the gold screen icon immediately after Float, or press T, to hide Up Next and expand the existing player. Toggle again to restore the previous normal width. Manual resizing and Reset remain; Theater Mode is separate from Fullscreen and floating mode. The Float, Theater, PiP and Fullscreen controls use the approved flat brown/gold/red reference design.

Jump to Time (standalone): right-click the video → Playback → Jump to Time, or press Ctrl+T. Enter seconds, minutes:seconds or hours:minutes:seconds (optional fractional seconds) within the current seekable media duration. Uses the existing source-time seek path for native decoding; live channels are excluded. Installed acceptance pending.

Continue Watching policy (standalone): ten seconds of measured advancing playback qualifies an unfinished movie or episode. Automatic completion requires a genuine ended event at or beyond 100% of the known original source duration, with no final-seconds tolerance; the catalog independently validates the completion request. Unfinished eligible items remain visible even after rewind, temporary unavailability or more than 30 entries. Manual watched/removal actions and explicit library reset or folder removal still apply. Older position-only records use saved position as an approximation. Previously erased resume positions cannot be reconstructed. More conservative completion can leave a genuinely finished file listed when container/decoder durations disagree. Installed verification pending.

Standalone Player now has a traditional Media, Playback, Audio, Video, Subtitle, Tools and View header menu, using existing available commands. New Effects and filters, Playlist, Repeat and Shuffle toolbar buttons share the same existing settings, dock state and queue order controls. Effects opens audio effects (picture adjustments are available under Video); Playlist shares Theater Mode's panel toggle. Shuffle is Russian red with a white icon; repeat is gold, playlist white, effects brown. Existing gear and context menu retained. English/Russian labels and keyboard menu navigation are included. Installed layout and interactions remain unverified.

The standalone seven-menu header uses permanent action colours: Media red, Playback and Subtitle gold, Audio white/brown, Video and View brown/gold, Tools white/red. Help removed; existing Library and language controls remain. Narrow layouts wrap within the header. Scene bookmarks: Playback → Scene bookmarks (also right-click → Playback) saves, edits, deletes and jumps to named original-source timestamps. Up to 100 per identified native local file and edition fingerprint, persisted in local storage; files without a native catalog identity, DVD sessions and network streams are excluded. Bookmarks do not alter the source file or watched history. Installed acceptance pending.

The standalone playback toolbar is a single non-wrapping row below the seek bar. Button, icon and volume-slider sizes adapt to the actual video pane width; extremely narrow panes can scroll horizontally. Control order, colours and functionality are unchanged.

Standalone toolbar correction: the duplicate Effects and gear buttons are replaced by a single brown/gold Settings button with the exact approved Lucide sliders-horizontal artwork. It opens all Settings categories. Playlist, repeat (including repeat-one), shuffle, PiP and fullscreen use the original Lucide 0.456.0 SVGs; Theater and Float retain the reference styling. Default 42px buttons and 20px icons scale with the existing single-row layout. Header category shortcuts query the actual settings panel even after it moves to the top layer. Lucide icon license: [ISC](docs/LUCIDE-LICENSE.txt). Installed appearance pending verification.

Standalone: the red language dropdown chevron is restored in Player and Library. A–B repeat: use Playback (header or right-click) → Set loop start (A), then move to the desired ending and choose Set loop end (B). The selected section repeats while playing; choose Clear A–B loop to resume normal playback. Local seekable files only, at least half a second between points; session-only, resets on stop or file load, separate from whole-file repeat. Native decoder seeks may have a short restart gap; precise frame-boundary looping is not promised. Installed acceptance pending.

Video snapshots (standalone): choose Video → Take video snapshot, use the right-click command, or press Shift+S. The current decoded frame is exported as a PNG at its decoded dimensions (up to 8192 per side and 33.5 million pixels), with a timestamped filename and native Save dialog starting in Pictures. Playback is not paused or repositioned. HTML subtitles, interface overlays and CSS picture adjustments are not included; protected or cross-origin frames may be unavailable. Installed acceptance pending.

Standalone display toolbar: Float is now the original Lucide external-link detach icon, retained when docking/undocking; Fullscreen uses the approved two-opposing-corner glyph instead of the four-corner maximize icon. Both are square, retain approved colours and positions, and keep localized action labels. Hosted Float text is unchanged. Installed visual verification pending.

Standalone CC control: the gold square button displays only the brown outlined CC glyph, without On/Off wording in either interface language. The active outline, localized action tooltip, accessible pressed state and existing subtitle availability and switching behavior remain.

Standalone Library: Movies and TV Shows both use Add Folder (Добавить папку); the active category still determines folder assignment. Compact natural-width header controls stay in one row with the title and the language selector at the far right. Narrow windows scroll the header horizontally rather than stacking buttons.

Advanced audio (standalone): the included native decoder now preserves standard local 5.1 tracks as six-channel AAC/Opus and 7.1 as eight-channel Opus when WebM is selected; MP4 converts 7.1 to 5.1. Unknown layouts, network and DVD sessions retain the previous stereo path. Settings → Audio → Output mode → Surround requests the available six/eight-channel Web Audio destination, or stereo if unavailable. This is decoded PCM, not Dolby/DTS/Atmos encoded bitstream passthrough. System/receiver support, browser channel handling and active DSP determine actual output. Installed verification pending.

Library metadata: the gold Refresh Metadata header button refreshes the entire library, with Stop Refresh during work. Right-click a movie, TV series or episode (including Continue Watching) to refresh just that selection. A series refresh includes its episodes and poster. Existing provider data and artwork remain when no replacement is found. Metadata transactions preserve playback history and file locations.

Advanced picture post-processing: Settings → Picture Settings provides adjustable spatial noise smoothing, color warmth, black/white points, sepia and inversion alongside existing controls. New Warm Cinema, Noisy Archive and Sepia Archive presets; existing saved presets and per-video/series overrides remain compatible. Neutral settings bypass the new filters. Playback display only; no file modifications or export processing. Spatial smoothing is not temporal noise reduction, and color warmth is not calibrated white balance.

Standalone Library header now uses flexible compact widths and a small language selector instead of horizontal scrolling. Advanced deinterlacing in Picture Settings adds automatic/forced double-rate BWDIF, single/double-rate YADIF and manual field order. Existing Off/Automatic/On preferences retain their meaning; unavailable algorithms fall back to the other included filter if supported. Settings apply when reopening local video; Original format bypasses conversion.

Jellyfin metadata integration, stage 1: Kinehall can read an existing local Jellyfin catalog (including DK Media Plus) by verified exact local file path and type, using an owner-only `~/.config/dk-kinehall/jellyfin.json` file containing `{"port":8098,"token":"YOUR_API_KEY"}` (optional `userId`). Set file permissions to 0600. The native bridge uses authenticated GET requests to 127.0.0.1 only; no server or file writes. Use the same media folders in Jellyfin. Kinehall retains its own playback/history; unavailable Jellyfin falls back to existing public providers. The separate `maintenance/import_jellyfin_runtime.sh` imports the verified amd64 Ubuntu 26.04 Jellyfin 10.11.11 server package and corresponding GPL source from a local DK Media Plus checkout. Automatic startup, private initialization, folder synchronization and runtime distribution remain pending. The Americans defaults to the 2013 show when the year is omitted; explicitly specified years are respected.

Jellyfin stage 2: the Linux updater attempts a one-time import of the pinned Jellyfin server and matching GPL source from DK Media Plus to `~/.local/share/dk-kinehall/jellyfin` (optional `DK_MEDIA_PLUS_DIR` identifies a local checkout). Failed or incompatible imports leave ordinary updates working. Kinehall starts the private runtime using separate data/config/cache/logs, generated credentials and loopback socket checks. Assigned Movies/TV folders are mirrored as private virtual libraries and scan completion requests a Jellyfin scan. Existing explicitly configured servers are not modified. The child receives SIGTERM on close; a stale lock after an abnormal shutdown requires checking that no private server remains before removal. Package compatibility, actual startup and scans remain unverified. No version change.

Jellyfin stage 3: Library shows actual server scan status/progress when reported. On scan completion visible art is eligible for renewed lookup. Right-click Fix Match searches Jellyfin's remote movie/series providers, then applies the explicitly selected result to the private catalog; external configured servers stay read-only. IndexedDB stores Jellyfin item/series/provider IDs and selected-match information; automatic public-provider title overwrites are blocked on manually matched rows. Matching requires the private backend to be running and the item indexed. Existing local playback and history are unchanged. Installed runtime behavior remains unverified.

Standalone Up Next shows only Add files and Clear queue. Shuffle/repeat remain on the player bar and playlist import remains in the Media menu. Right-click Edit Metadata edits and locks movie title/year/description or episode title/description in Kinehall's local catalog; Unlock fields permits future automatic updates. Choose Artwork previews a local JPEG/PNG/WebP or the existing Jellyfin primary/backdrop/thumbnail and saves a protected local artwork override; Restore automatic artwork removes it. Series artwork is supported, but series-level metadata editing and remote provider image galleries remain pending. Remote viewing outside the home is planned, opt-in, and not enabled by this update.

TV metadata: series and season details retrieve separate Jellyfin records via the indexed episode's verified parent IDs. The series page shows descriptions and provides series/season details, local metadata editing and season artwork selection. Episode Details displays episode descriptions and credits. Series/season manual overrides and artwork use independent local cache records; no video-file edits or filename regrouping. Available primary/backdrop/thumbnail artwork uses existing Jellyfin images; online alternate-image galleries remain pending. Installed behavior unverified.

Online artwork: right-click Choose Artwork and use Browse online to page through provider results for posters, backgrounds and thumbnails. Movie, series, season and episode galleries are scoped to the verified Jellyfin catalog identity; dimensions/language appear when returned. Select an image, then Save artwork to store a protected local override. Downloads are bounded to 3 MB and trusted HTTPS image hosts; TMDb images use display-sized variants. Requires indexed Jellyfin items and available providers. Existing/local artwork options remain. Installed behavior unverified.

Cast and crew: movie, series, season and episode Details dialogs include a cast/crew gallery, credited roles, available Jellyfin person photos and individual profiles with biography, dates and locations when supplied. Person identities come from the exact indexed item's credits. Profiles list matching movies and TV titles in the explicitly assigned local library, not an exhaustive worldwide filmography. Older cached metadata can use Load cast and crew; available person records depend on Jellyfin and its configured providers. No changes to media files or playback. Runtime and live provider results unverified.

Standalone library classification: South Park theatrical films, standalone streaming specials and the 25th Anniversary Concert are cataloged under Movies even when stored in an assigned TV folder. This includes Bigger, Longer & Uncut, Joining the Panderverse, Not Suitable for Children, both Post COVID specials, The End of Obesity and both Streaming Wars specials. Numbered episodes, including numbered season-zero shorts, remain under TV Shows. Scan Library to correct existing entries without moving files or resetting their viewing history. This is a title-based correction; general manual reclassification and installed verification remain outstanding.

Standalone manual classification: right-click an individual movie or episode and choose Move to TV Shows or Move to Movies. Confirm its title and optional year, and provide real season/episode numbers when moving to TV. The local category override survives rescanning the same file; artwork and viewing progress stay intact, while old category-specific metadata is cleared for rematching. No files are moved. Overrides across physical relocation and installed verification remain pending.

Existing South Park catalog repair: on standalone library startup or folder-scope refresh, recognized legacy unnumbered feature records are corrected in place, including records identified by their saved South Park title when the filename is ambiguous. Explicit manual classifications take precedence. No library reset or file move is required. Existing artwork and viewing history are retained; installed verification remains pending.

Metadata-driven library classification: Scan Library checks up to 12 unresolved category candidates, while Refresh Metadata checks eligible titles across the selected or entire library. Exact movie and television evidence can correct the catalog category independently of the assigned directory. Conflicts are flagged for review; missing or failed provider responses do not force a category change. Unnumbered TV records display a review label rather than S00E00. Manual overrides take precedence; files, artwork and viewing history are retained. This first pass uses Cinemeta and TVmaze, not cross-type Jellyfin searching; installed/provider verification remains pending.

Jellyfin classification integration: unresolved cross-category candidates are checked sequentially without the previous 12-item cap. The native bridge checks exact assigned-file identity and provider IDs, and the private metadata server can query both movie and series providers without applying server-side changes. Conflicting identities are flagged; fallback public providers remain available. Corrected catalog categories may retrieve matching Jellyfin details regardless of source-folder type, but the server itself may still index a file under its folder-derived type. External servers remain read-only. Provider and installed runtime validation pending.

Private Jellyfin server control: the standalone Library has a Start Server / Stop Server button and a live status light at the far right of the Movies / TV Shows / Live TV row. Green means the private server responds, gold means starting or stopping, red means off or unavailable, and gray means unknown or an externally configured server. The server starts automatically on each new desktop session, reconnects to its existing detached process if already running, and remains running when the player closes. Stop Server keeps it off until started manually or the next app launch; stopping the private server retains its catalog, artwork and playback history, and fallback metadata remains available. Externally configured Jellyfin servers are not controlled. Installed start/stop and visual verification remain pending.

Standalone updates automatically request shutdown of the current user's Kinehall and private Jellyfin processes, wait for detected processes to exit, and abort if shutdown times out before changing installed files. The updater then reopens the player and starts or reconnects the metadata server. Detached server state is validated by PID, process start time, owner, executable, private data directory and loopback socket ownership. No system service, external Jellyfin control or remote listener is installed. Installed lifecycle and updater verification remain pending.

Standalone movie and TV series backgrounds: open Movie Details or a series to display its independently cached Jellyfin backdrop when available. Use Choose Background from a movie/series context menu or Series Background inside a series to select a local image, a server backdrop or an online backdrop; poster artwork is unaffected. Restore automatic artwork resets only the selected backdrop. The server power button matches the Library navigation button dimensions and sits next to the status lamp, with detailed status available through its tooltip and screen-reader announcement rather than visible text. Installed UI/provider verification remains pending. The ten-build integration roadmap includes the earlier DK Media Plus Diagnostic Center architecture, adapted for Kinehall under Settings → Server → Diagnostics in Build 6.


Standalone appearance: the shared Player and Library background is now the approved Vintage Sepia Ruins Film Frame. It stays fixed while browsing and stretches to fill the entire application viewport, preserving the film sprocket edges without top or bottom gaps. Existing control colours and per-title backdrops remain unchanged. The hosted web player retains its existing background.


Appearance update: antique gold is the uniform action-button palette, including active, disabled and hover/focus states. Media artwork and transparent playback hit targets are excluded; server and other operational status indicators retain meaningful colors. The vintage film background is unchanged.


### Cinema Home (standalone)

The new default Home replaces the old horizontal library navigation with a collapsible sidebar, featured movie, widescreen Continue Watching, Your Movies and Your TV Shows. Movies and TV pages retain their full catalog and context actions; episode cards are widescreen. Filter by genre, year, numeric rating, viewing status or search and sort by title, year, rating or last watched. Settings → Library retains maintenance and assigned-folder controls. Gold buttons and the full-window vintage film frame are unchanged.

The featured area alternates between a random available local movie and metadata-only discovery of titles outside the local library. After at least three distinct watched titles or series with genre metadata, the local recommendation ranking favors familiar genres and unwatched titles. Viewing history stays local; only the top-catalog or public genre request is sent to the existing metadata provider. No external playback or acquisition links. Missing or failed online results fall back to local movies. TV filters use cached series/episode metadata when available. Installed visual and online-provider acceptance pending.


Cinema Home visual correction: the approved reference now governs the layout proportions, flat icon-and-text navigation, bottom-anchored server/settings/branding, compact title strip, cinematic hero, three-wide Continue Watching and six-wide movie/TV shelves at desktop widths. The Home search/filters open from Search instead of interrupting the default shelves; dedicated library pages retain filters. Artwork titles overlay their cards. Gold remains the action and selected-navigation color, and the vintage film background remains unchanged. Local visual acceptance pending.


Home shelf correction: fixed full-window sidebar with consistently left-aligned flat navigation and a single gold current-page highlight. Continue Watching uses uncropped 2:3 poster cards, TV series cover art for resumed episodes, and mouse-wheel horizontal scrolling with hidden scrollbar; episode identity and resume progress are preserved. Movies and TV Shows use independently collapsible wrapping poster grids, with expanded/collapsed preference saved locally. Only Continue Watching scrolls horizontally. Existing featured banner and recommendation logic are unchanged. Installed visual acceptance pending.

Cinema Home footer: DK Kinehall · DK Softworks stays at the application window's bottom left; ACP remains linked at the bottom right. Both use gold, stay visible during scrolling and sidebar collapse, and sit outside the navigation sidebar.


Server controls moved to Settings → Server. The sidebar ends with Settings; the existing server power button, live status lamp, remembered power choice and detached process behavior are preserved. A basic diagnostic report shows runtime availability, process and scan status, local port and folder count, and can be exported as JSON without credentials or media paths. Independent lifecycle switches, remote access configuration and the full legacy diagnostic centre remain planned. Installed acceptance pending.

Server navigation: the sidebar again includes a flat Server shortcut directly beneath Settings, with a live status lamp synchronized to the existing server poll. Clicking Server opens Settings → Server without changing power. Start/Stop and report export remain inside Settings; the application footer is unchanged.


Control cleanup: removed the redundant Playlist toolbar button and its duplicate Theatre Mode menu action; retained Up Next, queue management, playlist import, dedicated Theatre Mode and fullscreen. Library navigation uses 16px labels, 20px icons and 48px targets. Up Next gold cards use dark brown text throughout; chapter marks are plain white ticks with transparent click targets instead of gold boxes. Installed visual verification pending.

Library sidebar readability correction: large 22px navigation labels, 26px icons, and minimum 60px row heights are compensated for the library's independent zoom setting. The Server lamp and gold sidebar collapse control are enlarged. Poster zoom and the approved sidebar width, layout, and palette are retained. Actual installed appearance requires user verification.


Collections now has a dedicated browser with verified private Jellyfin box-set membership, cached collection names/descriptions and artwork, movie counts, release-order member browsing and existing manual collection management. Explicit membership exclusions are preserved locally. Missing collection artwork falls back to a member poster; unavailable server retains cached groups. Automatic grouping depends on Jellyfin supplying box sets and verified local movie identities. No filename guessing, external server collection support or server-side collection writes. Installed acceptance pending.

Advanced local metadata editor: individual lock checkboxes for titles, year where applicable, descriptions, original/alternative titles, studios, countries, release date, age/audience ratings and genres. Edits auto-lock the edited field; unchecked fields remain refreshable. Movie, episode, series and season details retain protected fields during provider refresh, and alternate titles participate in library search. No media files or provider records are written. Jellyfin supplies extended fields when available; alternate titles may need manual input. Installed validation pending.

English/Russian metadata foundation: optional independently saved local title and description translations for movies, episodes, series and seasons in Edit Metadata. Library cards, featured titles, details and series summaries follow the interface language, with original source fallback and search across both local titles. Source matching, grouping and playback identities remain unchanged. Automatic localized provider retrieval and language-specific artwork are not yet implemented. Installed verification pending.


Person profiles now keep bounded offline biography/filmography and portrait caches in the existing catalog database (up to 400 records and 48 MiB of estimated payload). Profile refresh is explicit, cached profiles are identified, failed refresh falls back to saved data, and library filmographies link only to current verified local matches. Full external career filmography and live-provider verification remain outstanding.


Server → Diagnostic Centre: explicit checks with Passed, Needs attention, Problem, Not tested and Information results. Checks cover runtime executable, owned process, loopback listener, authenticated server latency, RSS/threads, disk space, bundled FFmpeg/FFprobe presence, assigned/available media roots, scan status, server catalog/session counts and aggregate log size/count. Last ten reports stay local; TXT/JSON export and clipboard/report-text fallback. Database integrity, actual playback/transcoding and remote reachability remain explicitly not tested. No tokens, raw logs, names or media paths in reports. Independent lifecycle settings, scheduled scan controls, CPU/uptime samples and richer support bundles remain planned. Installed verification pending.












Automatic home and remote streaming: open Kinehall and the existing Server power state starts the detached HTTP viewer on port 8097 automatically. From another device open http://<computer-IP>:8097 (the address is displayed under Server Settings and in the sidebar Server tooltip). No separate viewer startup, accounts, login, certificates, encryption or device pairing. The existing Stop Server button stops both streaming and the managed metadata service; opening the app again starts them. The viewer uses the desktop's assigned, indexed library snapshot and is designed to continue after closing the desktop window. It does not expose arbitrary filesystem paths or metadata administration. Original media is streamed without container restrictions; browser codec support varies. Intended for the private IPv4 home network, not public port forwarding. Installed detached-process, LAN playback and updater acceptance pending.


Settings → Network → Network Diagnostics: server and TCP connection status, plus a five-second packet measurement using Wireshark's separate TShark executable when installed. Reports aggregate traffic rate, packet counts, TCP retransmissions, duplicate ACKs and zero-window events for TCP port 8097. No packet payloads, capture files or client addresses are retained. TShark is optional for diagnostics, uses the operating system's existing capture permissions, and is not yet bundled. Normal viewing and server startup do not depend on it. Future TShark packaging must include applicable GPL license/source notices. Installed capture verification pending.


Browser-compatible streaming: the existing automatically started HTTP server uses Kinehall's bundled FFmpeg to produce H.264/AAC fragmented MP4 for incompatible files (such as MKV/AVI), with original playback preferred for common browser containers and fallback on media errors. Choose Automatic, 1080p, 720p or 480p in the browser player. Resume starts compatible playback from the saved time; original-file seeking remains unchanged. Compatible playback requires a bundled H.264 encoder (OpenH264 or x264) and browser support for streamed fragmented MP4. This first pass uses manual quality presets, not adaptive bitrate or full seekable HLS; subtitles, audio selection and actual cross-device performance validation remain pending. No account or extra server startup step.


Screen Recording (standalone): Player → Video or Tools → Screen Recording; also Library → Settings → Tools → Screen Recording. Choose a screen/window, 15/30/60 FPS, up to 720p/1080p/2160p, and a new WebM destination. Start, stop/save or discard using the modeless recorder. Chromium MediaRecorder writes video-only chunks directly to a temporary output file; normal completion installs the recording without overwriting an existing file. Actual resolution/frame rate depends on the selected display and capture backend. X11/Wayland capture compatibility and recorded output require installed verification; microphone/system audio and MP4 export are future work. Abrupt exit may leave a partial file. Normal playback/server operation unchanged.


Permanent media card design: all media artwork/card surfaces use the standard 2:3 portrait proportions, including episode and special cards, Continue Watching, Movies, TV, Watchlist, Collections, search, Up Next artwork, Live TV and browser catalog tiles. Episode grids follow the same responsive column count as movie posters. Images preserve their original proportions inside portrait frames. The packaging check rejects conflicting card aspect-ratio declarations. Installed visual acceptance pending.

Remote viewing uses the same anonymous HTTP server on TCP port 8097. For outside-home IPv4 access, forward TCP 8097 on the router to the computer, allow inbound connections in any host firewall, and open `http://<public-ip>:8097`. Public reachability depends on the ISP and router; carrier-grade NAT may prevent inbound access. No automatic router changes are made. Anyone who can reach the port can browse and stream the shared catalog. Installed remote playback is not yet verified.


### Library Home: Up Next

Up Next is a permanent shelf immediately below Continue Watching. It collapses to its heading when empty and opens automatically whenever a recommendation is available. Starting a local library video records a separate playback-start marker (without inventing watched seconds), immediately adds unfinished media to Continue Watching, and advances the recommendation to the next available unwatched episode or release in the same movie collection. Each active series and collection has its own recommendation, newest activity first. Numbered episodes continue across seasons; known-year movie collections are sorted by release year and available release date. Duplicate editions and episode copies are grouped. Right-click a recommendation to dismiss it or mark it watched. All sequencing uses local history and saved collection membership, with no internet dependency. Unavailable immediate successor files are not replaced by a later unwatched item. Unknown release years are excluded; same-year ordering without exact dates is approximate. The Player's transport queue is unchanged, and Library has been removed from the View menu because it already has a dedicated button.

DVD folder navigation now discovers authored menu language units and program chains from local IFO metadata. Choose a menu in DVD & Disc to fill its preview coordinates automatically, including the authored title/root, subtitle, audio, angle and chapter menu types when present. This is a read-only menu directory and preview, not an interactive DVD VM. Raw-drive/ISO automatic menu listing, original button activation and Blu-ray HDMV/BD-J menus remain outstanding. Installed runtime verification remains pending.


**Advanced disc navigation:** In DVD & Disc, Blu-ray folders now expose a duration-sorted playlist browser with authored chapter, clip and angle counts. Explicitly selected folder playlists can supply authored chapter marks to the playback controls when the decoder returns none. The longest playlist is not assumed to be the correct feature; the user chooses. DVD folder menu previews have one-click title/root, audio, subtitle, angle and chapter shortcuts when authored, and a return-to-title button (restarts the previous title, not exact position). No external network access is involved. This remains preview/selection navigation, not execution of original disc button commands. Blu-ray ISO directory parsing, live DVD VM, HDMV and BD-J menus, and physical-disc playback testing remain outstanding.


**HDR and digital audio diagnostics:** Picture Settings now reports source transfer function, pixel format, primaries, available stream mastering luminance/content-light and Dolby Vision configuration metadata, Linux connected-display CTA EDID HDR capability, browser-reported dynamic range and tone-map filter availability. These are capability reports, not verified native HDR output. Audio Settings adds an explicit decoded-audio device selector where Chromium exposes devices and sink routing, with a remembered selection, refresh and system-default fallback. Digital diagnostics compare the selected soundtrack format with advertised receiver support. Encoded Dolby/DTS passthrough and native HDR scanout are not yet implemented; both require a native synchronized rendering backend and actual hardware validation. No external account, dependency or internet service is added.


### Playback command scripts

In the standalone player, Tools → Playback script runs validated local-file commands: `volume 100`, `speed 1.25`, `play`, `pause`, `wait 2`, and a final `seek 60` (seconds). One command per line; `#` starts a comment. Save a local script without an account or network connection. English and Russian command names are supported. Scripts are bounded to 40 commands, 120 seconds of total waiting and the current media session; closing the dialog or changing media stops remaining commands. This is a restricted command runner, not arbitrary Lua/JavaScript or VLC extension compatibility. Desktop runtime validation remains pending.


### Compressed HDMI audio

Standalone Settings → Audio → Find digital outputs selects an explicit ALSA HDMI/IEC958 output, then Start compressed audio negotiates AC-3, E-AC-3, DTS, DTS-HD or TrueHD using native mpv. The existing player picture and controls stay in place. The current local soundtrack runs at normal speed; mpv's reported compressed output is checked before decoded audio is silenced. PCM is restored if negotiation fails, the session ends, media/settings change or output is lost. Control bitstream volume at the receiver. This source path requires a compatible packaged mpv executable or an already-present /usr/bin/mpv; portable packaging, receiver tests and dual-clock synchronization measurements are outstanding. Do not claim verified full passthrough parity yet.


**Digital audio packaging:** The maintainer codec release workflow now requires a compatible x86-64 mpv executable at `bin/mpv` in the same audited native codec bundle as FFmpeg/FFprobe, with its shared dependencies in `lib/`. Provide `MPV_BUILD_INFO.txt` (Source: HTTPS upstream URL; Revision: full 40-character commit; License: LGPL-2.1-or-later; Configuration: actual Meson options including -Dgpl=false) and `mpv-notices/` with applicable license/source notices. Staging probes the actual binary, ALSA driver and required command options before and after copying; release archives preserve executable permissions and the existing Electron synchronizer checks the staged binary. A new binary has not been produced or uploaded yet; routine updates retain existing codecs. Compressed playback now requires the exact requested IEC format and ALSA driver, not just any spdif format. Physical HDMI synchronization and fallback acceptance are still required.


**Digital audio runtime build:** Maintainers can use `maintenance/build_digital_audio_runtime.py MPV_SOURCE BASE_CODEC_BUNDLE DEPENDENCY_NOTICES OUTPUT_BUNDLE` with the clean pinned mpv v0.40.0 revision `e48ac7ce08462f5e33af6ef9deeac6fa87eef01e`, a matching FFmpeg development SDK, Meson and reviewed dependency notices. It builds a GPL-disabled ALSA CLI and stages its linked dependencies into a new codec candidate; no changes to an installed player. The native soundtrack now uses an inherited duplex IPC descriptor and a validated opened file descriptor, so it terminates on parent connection loss. The audible audio clock is checked and repeatedly unstable sync falls back to PCM. This is still pending actual binary production and receiver validation, not completed or certified digital output.


Digital audio build correction: the Surface's Ubuntu 26.04/FFmpeg 8 build of mpv 0.40.0 failed at removed FF_PROFILE_* constants. The maintainer builder now pins mpv v0.41.0 (`41f6a645068483470267271e1d09966ca3b9f413`), whose upstream Matroska demuxer uses AV_PROFILE_* constants. Recompilation and HDMI testing remain pending.


### Development order

The [master roadmap](docs/ROADMAP.md#owner-approved-execution-queue-2026-11-28) now records the sequential completion queue: digital audio passthrough first, then the remaining existing VLC partials individually, then missing VLC capabilities (including customizable player/library hotkeys and optional global hotkeys), then final VLC acceptance and later competitor work. No deferred feature implementation starts while digital audio remains open. The Surface compiled mpv 0.41.0 and enumerated HDMI devices; the system-linked FFmpeg was GPL-enabled, so private LGPL-compatible packaging and physical HDMI playback acceptance are still required. This documentation change does not change the player or version 0.9.4.


Digital audio acceptance increment: owner successfully compiled mpv v0.41.0 against private GPL-disabled FFmpeg n8.0.1 on Ubuntu 26.04.1 and ran the 60 MB isolated audio candidate (version and ALSA confirmed). The standard updater accepts an explicit maintainer-only `DK_KINEHALL_DIGITAL_CANDIDATE` directory, checks actual private FFmpeg library resolution and LGPL library license strings, and stages it under `resources/app/digital-audio/` with archive checks. The host uses only this isolated runtime and its private library path, leaving general playback codecs untouched. Ordinary subsequent updates retain the candidate. This is local acceptance staging, not a public release: full third-party licensing/source notices, final isolated release packaging, Linux ABI compatibility, installed playback/synchronization/fallback and receiver testing remain open. No other feature started; version 0.9.4 unchanged.


Continue Watching ordering correction (2026-11-28): all shelf rendering and incremental history refresh paths now rank by the actual recorded playback start (`sequenceStartedAt`), newest first, with legacy `lastPlayed` fallback for records without a start timestamp. Delayed position saves from previous titles cannot outrank a newer playback start; native progress saves use observed event time rather than asynchronous database completion time and discard stale pre-start updates. Existing card geometry, horizontal scrolling, left-edge reveal and completion rules retained. Four recency regression fixtures and JavaScript syntax checks passed; installed UI acceptance pending. Owner-requested library correction only; version 0.9.4 unchanged. No new VLC feature started by this correction.
