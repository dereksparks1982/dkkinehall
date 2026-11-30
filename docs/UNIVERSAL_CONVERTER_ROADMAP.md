# Universal Media Converter roadmap

DK Kinehall aims to decode, encode, convert and verify every technically supportable media format, including obsolete formats. Use the existing standalone Tools → Convert Video menu and the Library media-tool shortcut. All features are free; users need no separately installed converter or codec pack. The installed private FFmpeg runtime is the first backend; missing encoders are independent engineering targets, not reasons to remove a format from the roadmap.

## Increment 1: historical and professional conversion presets

- Cinepak (AVI) — cinepak, pcm_s16le, rgb24.
- Microsoft Video 1 (AVI) — msvideo1, pcm_s16le, rgb555le.
- QuickTime Animation (MOV) — qtrle, pcm_s16le, rgb24.
- Apple Video / RPZA (MOV) — rpza, pcm_s16le, rgb555le.
- Apple Graphics / SMC (MOV) — smc, pcm_s16le, pal8.
- RealVideo 1 (RM) — rv10, ac3, yuv420p.
- RealVideo 2 (RM) — rv20, ac3, yuv420p.
- Windows Media Video 8 (WMV) — wmv2, wmav2, yuv420p.
- Sorenson Spark (FLV) — flv, libmp3lame, yuv420p.
- MPEG-1 Video (MPG) — mpeg1video, mp2, yuv420p (-r 25).
- MPEG-2 Video (MPG) — mpeg2video, mp2, yuv420p (-r 25).
- FFV1 archival (MKV) — ffv1, flac, yuv444p.
- HuffYUV archival (AVI) — huffyuv, pcm_s16le, yuv422p.
- ProRes 422 (MOV) — prores, pcm_s16le, yuv422p10le (-profile:v 2).
- DNxHR HQ (MXF) — dnxhd, pcm_s16le, yuv422p (-profile:v dnxhr_hq).

These 15 presets use the correct filename suffix, support the existing single/batch conversion controls and maximum height, retain the selected audio track(s) where the container permits them, and are enabled only when the private runtime reports the required encoder, audio encoder, video decoder and muxer. Historical presets re-encode rather than remux; quality/bitrate are preset-controlled and subtitles are not exported. Frames may be padded to multiples of four; MPEG-1/2 are encoded at 25 fps; audio is converted to 48 kHz. The FFV1/HuffYUV codecs are lossless in their chosen pixel format, not a promise of source-bit-exact colour preservation. A first-frame decoding check runs before publication; the source remains untouched and an existing destination is never replaced.

Maintainer FFmpeg 7.1.5 generated a 12-frame MP4 with AAC audio; each of these 15 target codec/container combinations passed actual encoding, frame count, audio frame presence and complete decode. This is a backend fixture test, not installed Kinehall GUI acceptance. The private runtime inventory may differ. Real footage, multiple audio tracks and edge-case resolutions remain to be checked.

The repeatable maintainer regression is `python3 maintenance/tests/smoke_universal_converter.py --ffmpeg /path/to/ffmpeg --ffprobe /path/to/ffprobe`. It reads the actual host profile arguments and verifies output codec, frame count, audio and decoding. Node is required for the maintainer test only.

## Increment 2: original Autodesk FLIC encoder

FLI and FLC output is implemented independently in the existing native converter host. It writes standard 8-bit indexed FLIC headers, colour-palette chunks and full-frame COPY chunks; FFmpeg supplies only resized RGB frames and the playback verification decoder. No external Autodesk software is needed. Single and batch conversion preserve the input files, use temporary output, and verify every output frame before publication. The initial fixed presets are FLI 320×200 and FLC 320×240, both 10 fps, RGB332 (256 colours), silent, with aspect-ratio padding. FLIC has no standard audio track. Full-frame storage is intentionally simple and can be large; the 16-bit frame count and 32-bit file size impose limits. Delta/RLE compression, adaptive palettes, ring frames, variable FLC sizes and user-adjustable cadence remain future work. The source was tested with FFmpeg 7.1.5 on generated MP4 input: both variants decoded 12/12 frames at 10 fps. Original Autodesk DOS software and installed Kinehall GUI acceptance remain unverified.

## Development stages

| Stage | Scope |
|---|---|
| 1 | Historical/professional presets in existing converter; runtime detection and first-frame verification (source increment). |
| 2 | Broader inventory-based codec/container choices with compatible audio/subtitle options, pixel formats, configurable frame rates, quality/bitrate, sample rates, channels and profile levels. |
| 3 | Early animation, game and vintage video: FLI/FLC, RoQ, CDXL, Smacker, Bink, Indeo, Interplay MVE, ANM, VQA and others; implement missing encoders. |
| 4 | Russian/Soviet and international format research: MSU Lossless and Screen Capture, YULS, Alparysoft, regional surveillance formats, Russian broadcast archives; then Chinese, Japanese, Korean and other regional technologies. |
| 5 | Professional broadcast: XDCAM, XAVC, AVC-Intra, AVC-ULTRA, DVCPRO HD, XF-AVC, IMX, ProRes profiles, DNxHD/DNxHR, GXF/LXF, timecode, multichannel audio, captions, interlace, colour and delivery validation. |
| 6 | Scientific, archival, camera RAW and image sequences: FITS, SER, DPX, EXR, CinemaDNG, BRAW, ARRIRAW, R3D and other formats; investigate exact format variants and missing implementations. |
| 7 | Modern codec output: AV1, HEVC, VVC, AVS2/3, EVC and others, including independent compatible encoder/decoder development where required. |
| 8 | Full output playback validation, optional frame checksums for lossless workflows, batch reports, source metadata preservation and historical preset catalog. |
| 9 | Package and test the full private codec payload, document third-party obligations, run GUI acceptance and publish verified releases. |

## Acceptance per format

Track the container, codec and profiles separately: extension recognition, demux, decode, encode, mux, round-trip conversion, audio, subtitles, colour, timing, seek, and installed GUI acceptance. Include real authorized archival samples and synthetic fixtures. Do not represent a decoder-only format as a conversion target until a working encoder exists. Investigate original compatible implementations and SDKs where needed; research does not itself establish redistribution permission. Preserve original files and never silently substitute a different codec.
