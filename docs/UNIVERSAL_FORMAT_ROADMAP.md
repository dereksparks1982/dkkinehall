# Universal video format roadmap

Goal: DK Kinehall is a free, offline-first universal video player. Open historical and professional footage without external codec packs, paid converters or another application. Treat containers, codecs, raw image sequences and operating-system associations as separate capabilities. No claim of complete coverage until tested.

## Priority queue

| Order | Format / family | Current evidence and next work |
|---|---|---|
| 1 | Autodesk FLIC (.fli, .flc) | 1.15.0 source recognizes files and requires decoder/demuxer. Verify actual packaged playback. |
| 2 | MXF (.mxf) | Existing picker and library recognition. This change requires MXF and professional decoders in future codec bundles, adds Linux MIME registration and generated-fixture smoke test. Actual packaged playback remains unverified. |
| 3 | REDCODE RAW (.r3d) | Inspect older R3D demuxing/decoding with representative samples. Assess official RED SDK for modern RAW decoding, colour processing, clip spans and redistribution terms. Do not equate demuxing with playable footage. |
| 4 | CinemaDNG (.dng sequences) | Implement sequence selection, ordering, frame rate, debayering, colour pipeline and optional synchronized audio. Do not indiscriminately add individual camera photos to the movie library. |
| 5 | DPX, OpenEXR, TIFF cinema sequences | Shared sequence pipeline, high bit depth and colour management. |
| 6 | ProRes, DNxHD/DNxHR | Verify profiles, containers, PCM audio, alpha and seek behavior. |
| 7 | Blackmagic RAW, ARRIRAW | Evaluate SDK/decode availability and redistribution; test actual camera samples. |
| 8 | Other animation and early multimedia | ANM, CDXL, IFF ANIM, Smacker, Cinepak, Vivo, RealVideo, NSV. |
| 9 | Game and proprietary legacy video | Bink, RoQ, MVE, VMD, STR, other documented game cinematics. |
| 10 | Camera, surveillance, capture and scientific formats | DV, MJPEG, NuppelVideo, SER, FITS sequences, raw video and vendor variants. |
| 11 | Modern and remaining historical formats | Audit FFmpeg/mpv actual inventory, missing demuxers and codecs, raw elementary streams, and additional maintained decoders. Repeat against historical inventories and newly discovered formats. |

## Per-format acceptance

1. Record the actual demuxer, video/audio decoder, source and redistribution status.
2. Verify actual bundled binaries and dependencies, not merely extension recognition.
3. Open via Add Files, drag/drop, folder/library and external file manager where applicable. Prefer signature/probe-based detection; do not automatically catalogue unrelated files.
4. Test representative genuine files: video and audio output, timing, seek/resume, colour, malformed inputs and reasonable resource use. For raw sequences also test missing frames, numbering, cadence and sidecar audio.
5. Keep the original media untouched. Any internal compatibility playback must be transparent and free.
6. Update the compatibility record, README and release notes; mark only verified capabilities as supported. Continue with the next format; no extra user selection needed.

## MXF regression

Run `python3 maintenance/tests/smoke_mxf.py --ffmpeg /path/to/bundled/ffmpeg --ffprobe /path/to/bundled/ffprobe --fixture-ffmpeg /path/to/maintainer/ffmpeg` with the private runtime libraries available. This generates MPEG-2 and DNxHR LB MXF with PCM audio, probes and decodes both. It is not a substitute for UI playback and external camera/broadcast samples.

## References

- [FFmpeg formats](https://ffmpeg.org/ffmpeg-formats.html)
- [RED R3D SDK](https://www.reddigitalcinema.com/download/r3d-sdk)
- [RED R3D SDK license](https://www.reddigitalcinema.com/legal/red-r3d-sdk-license-agreement)

Some formats require additional proprietary technology or permission to redistribute. Keep these as explicit unresolved items, never as falsely supported formats.
