# VideoLAN component reuse in DK Kinehall

Updated 2026-11-30. This is the integration ledger for the owner's directive to **reuse proven VideoLAN components for missing VLC capabilities**, not recreate their internals and not replace Kinehall's original Player, controls or Library.

## Engineering rule

VLC's individual plugins are not standalone functions. They depend on VLC's module loader, core and interfaces. Prefer (1) proven VideoLAN libraries or self-contained modules, (2) linkable libVLC subsystems only when an isolated media backend can feed Kinehall's original output and controls, and (3) limited DK glue for lifecycle, IPC, playlist and UI. Do not instantiate a separate VLC media-player window or port another complete UI. Maintain an honest status line until the packaged code and actual Ubuntu media have been checked. No unverified universal-codec or full-parity claims.

## Integrated: VideoLAN biTStream MPEG PSI (source added)

**Upstream:** https://github.com/videolan/bitstream at commit `5bdcdb719b3e09b77f0e4201b67abb070ed561f9`, headers copied **without modification** into `desktop/dvb/vendor/bitstream/`:

- `common.h`
- `mpeg/ts.h`
- `mpeg/psi/psi.h`
- `mpeg/psi/pat.h`
- `mpeg/psi/descriptors.h`
- `mpeg/psi/pmt.h`
- `COPYING`

**What it replaces:** Kinehall's ad-hoc PAT/PMT field parsing in `desktop/dvb/atsc_stream.hpp`. Existing DVB ioctl tuning, Linux ATSC channel selection, player stream delivery and TV artwork remain Kinehall-owned. The glue validates complete section bounds and an actual MPEG-2 CRC before calling VideoLAN's structure/descriptor checks. Invalid or truncated PAT/PMT sections reject a channel instead of being silently misread.

**Packaging:** `maintenance/library_bundle.py` compiles the upstream header-only library into the existing `dk-atsc` binary via its vendored include path, with **no new end-user shared-library dependency**. The distribution also includes VideoLAN's unchanged MIT notice in `resources/app/third-party/VideoLAN-biTStream-LICENSE.txt` when that binary is staged. Existing software remains under its existing licenses; this notice concerns the independent VideoLAN material only.

**Tests:** `desktop/dvb/tests/atsc_stream_test.cpp` now creates CRC-correct PAT/PMT samples, checks selected audio/video PIDs and rejects corrupt CRCs, wrong programs, malformed descriptors and invalid lengths. `desktop/tests/videolan-bitstream.cjs` verifies each copied file's exact Git blob SHA, the original Player wiring, compiler options, notice packaging and, where a C++ compiler exists, compiles and runs the native tests. Source integration is committed; installed Hauppauge reception and audio are not yet accepted.

## Next upstream pieces to integrate, in order of genuinely missing capability

| Capability | Existing source or potential upstream reuse | Integration boundary |
|---|---|---|
| Interactive DVD menus | VideoLAN's **libdvdnav/libdvdread**, plus VLC navigation behavior as reference | Reuse authored menu/navigation machinery in the original DVD workflow; retain Kinehall video and controls. Requires concrete menu-event/rendering integration, not just copying a VLC plugin file |
| Interactive Blu-ray menus | Existing FFmpeg/libbluray-backed selection; reuse **libbluray** for HDMV navigation | Fill menu activation and menu rendering around current BDMV paths rather than replacing the player |
| Further ATSC/DVB broadcast tables | VideoLAN **biTStream** or **libdvbpsi** | Reuse PSI/PSIP table decoding inside existing scan, guide and DVR paths |
| Missing network protocols / audio/video decoders | VLC's **libVLC** or specialized VideoLAN libraries, evaluated by backend | Only package an additional backend if necessary and route its decoded output into the original media UI. Do not silently require installed VLC |
| Advanced VLC features, including VLM | Source-level VLC modules plus libVLC's APIs, with their dependencies | Integrate scheduling/streaming behavior into existing Library and server processes; do not copy dependent module files as standalone code |
| HDR, color and hardware output | Prefer existing FFmpeg/Chromium pipeline and verified native APIs; evaluate VLC implementation where directly reusable | Genuine HDR display requires hardware- and compositor-aware output, not a cosmetic filter |

## Official upstream references

- VLC 3.0.24 official source release: https://downloads.videolan.org/videolan/vlc/3.0.24/
- libVLC embedding documentation: https://images.videolan.org/vlc/libvlc.html
- VideoLAN biTStream: https://images.videolan.org/developers/bitstream.html
- VideoLAN libraries: https://images.videolan.org/projects/
- VideoLAN copyright notices remain in each vendored header and `COPYING`.

## Remaining acceptance

Do not close entire VLC parity based on this import. Compile/link the code in the actual Linux runtime, run the native parser fixture, validate rescanned over-the-air channels with the Hauppauge tuner, and test existing playback, guide and audio. Each later VLC component gets its own source/version provenance, original-user-path integration and corresponding regression tests before marking it complete.
