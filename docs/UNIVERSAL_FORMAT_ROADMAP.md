# Universal video format roadmap

Goal: DK Kinehall is a free, offline-first universal video player. Open historical and professional footage without external codec packs, paid converters or another application. Treat containers, codecs, raw image sequences and operating-system associations as separate capabilities. No claim of complete coverage until tested.

## Bidirectional format compatibility

Every format remains a playback and encoding research target. See the [Universal Media Converter roadmap](UNIVERSAL_CONVERTER_ROADMAP.md) for output presets, historical and international codec research, and encode/decode acceptance criteria. Decoder support does not imply encoder availability. No premium feature or additional end-user application is planned.

## Priority queue

| Order | Format / family | Current evidence and next work |
|---|---|---|
| 1 | Autodesk FLIC (.fli, .flc) | 1.15.0 source recognizes files and requires decoder/demuxer. Verify actual packaged playback. |
| 2 | MXF (.mxf) | Existing picker and library recognition. This change requires MXF and professional decoders in future codec bundles, adds Linux MIME registration and generated-fixture smoke test. Actual packaged playback remains unverified. |
| 3 | REDCODE RAW (.r3d) | Added source recognition and required FFmpeg R3D demuxer; JPEG 2000 and PCM decoders required. Real camera sample decode, colour, clip spans and modern SDK coverage remain unverified. |
| 4 | CinemaDNG (.dng sequences) | Numbered sequence playback source added at 24 fps; synthetic Bayer DNG FFmpeg decode/SDR conversion passed. Real camera colour, compressed RAW variants, sidecar audio and adjustable FPS remain unverified/pending. |
| 5 | DPX, OpenEXR, TIFF cinema sequences | Numbered sequence source, seeking and preview implementation added. Generated 10-bit DPX, float EXR and 16-bit TIFF backend decode and seek passed; full GUI and HDR/colour fidelity acceptance pending. |
| 6 | ProRes, DNxHD/DNxHR | Verify profiles, containers, PCM audio, alpha and seek behavior. |
| 7 | Blackmagic RAW, ARRIRAW | Evaluate SDK/decode availability and redistribution; test actual camera samples. |
| 8 | Other animation and early multimedia | Added ANM, CDXL, Smacker, Vivo, NSV extension handling and FFmpeg inventory requirements. IFF decoder/demuxer required; animated IFF identification and real files still need validation. RealVideo 1 backend fixture passed. |
| 9 | Game and proprietary legacy video | Bink, Smacker, MVE, VMD, STR, THP, CPK, DXA, XMV, 4XM, VQA source recognition added. Sega FILM CPK backend fixture passed. Other real game samples pending. RoQ source recognition and required video/audio decoders added; generated fixture decoded on maintainer FFmpeg 7.1.5. Packaged playback remains unverified. Bink, MVE, VMD, STR and other cinematics pending. |
| 10 | Camera, surveillance, capture and scientific formats | SER and multi-frame FITS backend fixtures passed; APNG, GIF, H.261, archival and screen capture decoder requirements expanded. Raw sensor variants and genuine recordings need testing. |
| 11 | Modern and remaining historical formats | Audit FFmpeg/mpv actual inventory, missing demuxers and codecs, raw elementary streams, and additional maintained decoders. Repeat against historical inventories and newly discovered formats. |

## QuickTime heritage

First source increment: .qt recognition in player/folder/library, recognition of small classic MOV/QT clips, and mandatory classic decoder inventory for future bundles. Six generated QuickTime clips (qtrle, rpza, smc, cinepak, svq1, mjpeg with ima4 audio) passed decoding on a maintainer FFmpeg runtime. Packaged Kinehall playback, genuine archival samples, QuickTime VR and the remaining codecs are not yet verified. Run `python3 maintenance/tests/smoke_quicktime.py --ffmpeg /path/to/bundled/ffmpeg --ffprobe /path/to/bundled/ffprobe --fixture-ffmpeg /path/to/maintainer/ffmpeg`. This is an independent compatible implementation, not a fork of Apple proprietary code.

Dedicated QuickTime restoration is shelved; retain ordinary MOV/QT playback compatibility within the universal format programme. Preserve legacy QuickTime 7 media without installing the obsolete Apple runtime. MOV is already recognized; verify the codecs separately.

- Containers: .mov, .qt; inspect older atom layouts, compressed headers, resource-fork/sidecar metadata and reference movies with local references.
- Video: QuickTime Animation (qtrle), Apple Video (rpza), Apple Graphics (smc), Cinepak, Sorenson Video 1/3 (svq1/svq3), Photo-JPEG and Motion JPEG A/B (mjpeg/mjpegb), Apple Intermediate Codec (aic), QuickTime 8BPS, uncompressed video, ProRes and DV.
- Audio: QDesign Music 1/2 (qdm/qdm2), MACE 3:1/6:1, IMA ADPCM, PCM, ALAC and AAC.
- Audit actual packaged decoder availability; add missing legal redistributable decoders, file-picker/library recognition for .qt and MIME associations; test genuine archival clips with audio, seeking, timing and alpha handling.
- QuickTime VR panoramas, interactive movies and other historical media tracks are separate compatibility targets, not ordinary video-decoder claims.
- No dependency on QuickTime 7 installation, Adobe products, paid codec packs or network services. Document unsupported proprietary variants and retain originals unmodified.

References: [Apple QuickTime 7 retirement](https://support.apple.com/en-us/106375), [Adobe QuickTime migration](https://blog.adobe.com/en/publish/2016/04/16/quicktime-on-windows), [FFmpeg codec inventory](https://www.ffmpeg.org/general.html).

## Current expansion increment

R3D and RoQ are recognized in the player, folder scan and library source. Existing native FFmpeg fallback is reused. Future bundle inventory requires R3D, RoQ, image2 and relevant decoders. Generated RoQ video with DPCM audio passed FFmpeg 7.1.5 probe/decode; packaged app was not tested. No real R3D sample is available yet. CinemaDNG, DPX and EXR sequence playback requires separate implementation; decoder inventory is not sufficient. Individual DNG photos are not automatically catalogued. Run `python3 maintenance/tests/smoke_expanded_formats.py --ffmpeg /path/to/bundled/ffmpeg --ffprobe /path/to/bundled/ffprobe --fixture-ffmpeg /path/to/maintainer/ffmpeg` and optionally `--r3d /path/to/authorized/sample.R3D` for a bounded initial decode. No new release or bundled binary is claimed.

## Legacy and elementary stream expansion

41 additional suffixes/aliases are accepted in the existing player, folder scanner and library source; the standalone's automatic native fallback is preferred for these inputs. Decoder/demuxer inventory gates cover the corresponding FFmpeg capabilities. Actual FFmpeg 7.1.5 generated fixtures passed H.263, MPEG-1, MPEG-2, MJPEG, IVF/VP8, YUV4MPEG, RealVideo 1, DV, GXF, Sega FILM/Cinepak, Dirac and H.264. MJPEG can probe as jpeg_pipe. Tests are maintainer-backend results only; no installed or packaged Kinehall build was tested. Most vintage game formats still require authentic samples. Ambiguous .avs scripts and individual DNG photographs are not auto-enrolled. No release version bump before a verified multi-feature release.

Run `python3 maintenance/tests/smoke_legacy_formats.py --ffmpeg ffmpeg --ffprobe ffprobe` with a suitable maintainer fixture encoder build. The fixture generator may use encoders excluded from the redistributable player; only decode is required from the selected player runtime.

## Cinema image sequence increment

Use Add Files or drop the first numbered DPX, EXR, TIFF or DNG frame into the player. The standalone native decoder detects same-prefix, same-extension, contiguous, equally padded frame names in the selected directory; playback begins at that frame at 24 fps and stops at the first missing frame. It leaves source files untouched and does not auto-catalogue still photographs. A single frame is not treated as a movie sequence. Seeking and frame stepping use the sequence frame index. Generated DPX/EXR/TIFF sequence seek/decode and a synthetic Bayer-pattern DNG decode/SDR conversion passed in FFmpeg 7.1.5; actual camera DNG variants, precise colour pipeline, sidecar audio, adjustable FPS, and packaged graphical playback remain outstanding. See `node desktop/tests/sequence-source.cjs --media` for the backend regression.

## Scientific, animation and archival expansion

FFmpeg 7.1.5 generated five-frame fixtures passed decode and exact frame count: GIF, APNG, H.261, HuffYUV, MagicYUV, CineForm, Hap, FFV1, Ut Video, ZMBV, multi-frame FITS, and a synthetic 8-bit monochrome SER stream (12/12). Existing native fallback is reused. GIF and FITS can be opened explicitly; they are not auto-catalogued as movies because still images and astronomical data files are common. APNG, SER and H.261 are recognized in the library/folder filters. Mandatory codec inventory additionally includes Lagarith, CamStudio, TechSmith TSCC/TSCC2, Fraps, FFVHuff, MSZH, ZLIB, QPEG, Microsoft Video 1, Autodesk RLE, LOCO, MS RLE and Screenpresso; authentic footage for those decoders is not yet verified. No installed player or codec bundle tested. Run `python3 maintenance/tests/smoke_scientific_formats.py --ffmpeg ffmpeg --ffprobe ffprobe` for backend regression. GIF/FITS explicit playback and duration/colour acceptance still need GUI testing.

## Camera, broadcast and game expansion

Added explicit recognition for AV1 OBU/Annex B, OGM, M2T, TRP, TOD, DVR-MS, MJ2/MJP2, Phantom CINE, Magic Lantern MLV, DAV/DHAV, MVI, BFI, C93, RL2, RPL, SGA, SIFF, YOP, PMP, JV, MTV, CAVS and VC2. Ambiguous CIN/VID/SEQ/MM/MV and AVS2/AVS3 extensions are explicit-open only; AVS2/3 software decode remains unverified and not mandatory in the current runtime. Actual generated FFmpeg 7.1.5 fixtures passed raw AV1 OBU, Ogg/Theora, M2T/MPEG-2, ASF/WMV2 (DVR-MS suffix only, not a genuine DVR-MS sample), v210, r210, v410 and MOV/JPEG 2000 (MJ2 suffix only, not a genuine MJ2 profile sample). Each fixture decoded 12 frames. Other camera and game formats are source-recognized or inventory-gated only; real samples and end-to-end packaged playback remain outstanding. See `maintenance/tests/smoke_camera_formats.py`.

## Discontinued codecs and surveillance increment

Added MOD (MPEG program-stream camcorder video) and MXG (Mobotix) recognition in the player, folder and library filters. G2M and EVC suffixes are explicit-open candidates, not proof of decoder support. Existing native fallback handles codecs outside Chromium. Added mandatory FFmpeg decoder inventory for G2M, ClearVideo, TrueMotion 1/2/2RT, VP7, Canopus HQ/HQA, HQX and Lossless, SpeedHQ and MxPEG. Added MXG, MPEG program stream, AVS2, AVS3 and EVC demuxer inventory. The current maintainer FFmpeg 7.1.5 lists all previous mandatory decoders/demuxers and these new entries. AVS2, AVS3 and EVC have demuxers but no corresponding software decoder in this environment; LCEVC enhancement is not verified. Do not present them as playable until a supported decoder has been integrated and tested. MOD can also be a tracker music file; native library video probing must distinguish it from camera video.

Nine generated media fixtures passed actual FFmpeg decoding and 12-frame video counts: AMV (including 12 IMA ADPCM audio frames), MPEG-2 program stream with MOD suffix, SpeedHQ, FFVHuff, r10k, v308, v408, y41p and yuv4. This is backend testing, not packaged Kinehall testing. The AMV fixture uses 160x128 to satisfy its encoder. The other newly required historical decoders still need authentic samples. See `maintenance/tests/smoke_discontinued_formats.py`. Blackmagic RAW, ARRIRAW and modern RED remain separate SDK/decoder investigations.

## Native legacy video decoder audit

This increment adds 97 further native decoder names and 11 demuxers to the future bundle acceptance inventory. All listed names were inspected in maintainer FFmpeg 7.1.5 output; the inventory does not establish actual packaged playback or decode of every profile. Added BMV, GDV, HNM, TMV and IPU recognition; PAF, PDV, DFA, IMX, CDG and SWF are explicit-open candidates, not automatic movie library entries. SWF support is limited to demuxing supported media streams, not running interactive Flash applications. Existing automatic native fallback handles non-browser codecs within normal containers.

Executed `python3 maintenance/tests/smoke_remaining_video.py --ffmpeg ffmpeg --ffprobe ffprobe` using generated 12-frame fixtures: ASUS V1/V2, Avid AVRP, AccuPak, Flash Screen Video 1/2, Sorenson Spark, Microsoft MPEG-4 V2/V3, Microsoft Video 1, Snow, ZLIB and RealVideo 2.0 all passed probe frame-count and decode checks (13/13). No new packaged player was built. Original samples still needed for other decoders. New requirements apply to future codec bundles; existing installed codec payload is preserved by ordinary updater unless an approved replacement exists.

## Additional decoder libraries

- AVS2: [davs2](https://github.com/pkuvcl/davs2), GPL-2.0 upstream. FFmpeg `--enable-libdavs2` requires GPL-compatible build terms; current LGPL-only bundle cannot simply include it. Evaluate separate compliant distribution and IPC if necessary.
- AVS3: [uavs3d](https://github.com/uavs3/uavs3d), BSD 3-clause per current upstream README; FFmpeg `--enable-libuavs3d`. Baseline profile and bit-depth support must be tested.
- EVC: [xevd](https://github.com/mpeg5/xevd), FFmpeg `--enable-libxevd`. Review exact revision license/patent provisions before distribution.
- LCEVC: [LCEVCdec](https://github.com/v-novaltd/LCEVCdec), BSD-3-Clause-Clear software terms do not grant patent rights. FFmpeg `--enable-liblcevc-dec` on a compatible version; test enhancement output rather than mere base-layer decode.
- [FFmpeg codec documentation](https://ffmpeg.org/ffmpeg-codecs.html), [FFmpeg external libraries](https://ffmpeg.org/general.html).

External libraries have not been compiled or imported; local build environment cannot resolve GitHub for source downloads. Preserve offline playback and bundle only verified redistributable dependencies. Real BRAW, ARRIRAW, modern R3D and X-OCN remain open.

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
