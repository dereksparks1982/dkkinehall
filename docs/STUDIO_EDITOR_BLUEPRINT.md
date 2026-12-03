# DK Kinehall 1.99.0 DK Studio fades and timeline placement

Add persisted per-clip video fade from/to black and audio fade in/out durations, with trim-aware limits, undo/redo and actual native FFmpeg fade/afade filters applied before timeline placement and audio mixing. Splitting removes fades at the new internal boundary; shortening a trim proportionally bounds overlapping fades at render time. Timeline ruler click positions a visible playhead, optional snapping to clip edges, numeric time entry and move-selected-clip command; placement uses existing project history. Playhead is session-local. No cross-dissolve, alpha fade, composited program preview, keyframes, subtitle export or waveform generation in this increment. Existing 16-clip/two-hour render bounds and session relinking remain. No new dependencies, source-file changes or local installation. Owner-authorized; installed UI and actual bundled FFmpeg rendering unverified.

# DK Kinehall 1.98.0 DK Studio multitrack export foundation

Timed V1/V2 and A1/A2 timeline with ruler, zoom, auto or explicit clip placement, trim/split, per-clip volume/mute/exclude, 50-level session clip undo/redo and persisted edit properties. Native picker grants session-scoped source tokens; relink on reopen, existing browser source preview remains separate. Render actual MP4 H.264/AAC using existing FFmpeg conversion engine: black background, upper video overlays lower, timed clip trims, audio mixing with silence fallback and limiter, 480p–2160p, 24–60fps, quality presets, progress and cancel. Render only enabled video/audio clips (max 16, two hours); no subtitle compositing, transitions, keyframes, program preview, frame-accurate verification or Dockview yet. Export is staged beside selected new output, source stat checked and output duration/video/audio streams inspected before exclusive publication; no source modification. Source syntax checked; actual FFmpeg execution and installed UI not verified. Owner-authorized; no local update.

## DK Studio: non-destructive Split at Playhead (2026-12-01)

**Built in source on main**, inside the existing DK Studio In/Out inspector: a selected local source clip can be split at the preview playhead into two adjacent timeline references. Split validates a finite source duration, current In/Out boundaries and minimum clearance from both ends; it preserves the original file and copies only reference metadata. Each side gets its own ID and session object URL from the same selected File, so subsequent relinking can be independent. The updated references save through the existing project store. The original Player, video decoder and media-export tools are unchanged.

This is **not** frame-accurate multitrack export, audio mixing or full DaVinci parity. Script syntax and source regressions can be checked without hardware, but playback, pointer interaction and source relink on installed Ubuntu remain unverified. Development stays at 1.35.0 as these are sequential single-feature changes. Next Studio milestones include undo/redo and real timeline composition/export.

---

# DK Studio: professional nonlinear editor blueprint

**Status:** approved direction, future work following VLC playback parity. This is a design specification, **not** a claim that the current DK Studio planning modal is a functional nonlinear editor.

## Product goal

Evolve the existing DK Studio workspace into a real, free, offline-first, non-destructive video editor, while preserving DK Kinehall's original player, library, Live TV, server, assets and existing Studio projects. No second playback engine as a hidden replacement. DK Softworks retains ownership of new application code and the project data model.

The editing target is broadly comparable to the established nonlinear-editor workflows of **DaVinci Resolve** and **Kdenlive**, with a **Unity-style rearrangeable docked workspace**. The owner's exact visual arrangement is not yet decided: save a configurable layout rather than freezing an imitation of someone else's interface.

## Workspace system

Start with a usable default **Edit** preset:
- Project Bin / Media Pool: sources, folders, tags, proxies and sequences
- Source Viewer and Program Viewer: source trims versus rendered timeline
- Timeline: multiple independent video, audio and subtitle tracks, snapping, playhead, time ruler, clip thumbnails and waveforms
- Inspector / Effects: selected clip properties, transforms, effects and keyframes
- Audio meters and export/jobs status accessible without leaving the editing context

Additional switchable presets: **Cut**, **Color**, **Audio**, **Effects/Compositing**, **Deliver** and **Custom**. These are future editor layouts, not replacements for existing DK Studio Video/Audio/Disc/Cover/Restoration pages.

Dock behavior:
1. Drag panels by their title bar to the left/right/top/bottom or into tab groups.
2. Resize splitters; collapse/restore, maximize, float or re-dock panels.
3. Save, name, export/import and reset layouts separately from project data.
4. Preserve single-screen layouts and optional dual-screen arrangements when practical.
5. Every panel provides one visible ×, consistent outside-click/ESC rules for transient dialogs, and a recoverable workspace reset.
6. At small resolutions or high zoom, use tab stacks or scroll rather than forcing minimum sizes that hide critical controls. Respect touch and keyboard operation.
7. Never lose a project, a playback queue or a recording merely because a panel is closed or undocked.

## Editing engine and project ownership

**Phase A: durable editing projects.** Create a versioned, self-contained project manifest with clip IDs, source identifiers, rational time bases, aspect ratio, audio sample rate, proxies, metadata and portable references. Provide relink/missing-media recovery. Current Studio JSON stores only file names and sizes; this is not sufficient for persistent editing.

**Phase B: first actual timeline.** Multi-track video/audio clips; drag/drop; split, trim, slip, ripple delete, snapping, magnetic editing toggle, markers, track lock/mute/solo, keyboard shortcuts and comprehensive undo/redo. Deterministic project serialization and auto-save/recovery.

**Phase C: editing preview.** Reuse Kinehall's packaged FFmpeg/codec support via a separate *editing-preview worker*, keeping playback state and UI responsive. Source/program preview, accurate source in/out, timeline clock, waveform caches, low-resolution proxies, lossless seeking where possible. Do not impersonate the current Player with a second permanent player.

**Phase D: real deliver/export.** Convert timeline edits into a deterministic render graph with video overlays/transitions and mixed audio. Expose rendered output progress, cancellation, codec/output metadata and format validation. An exported file must really contain the edited clips and transitions, not only a project manifest.

**Phase E: editing depth.** Color wheels/curves, scopes (histogram/waveform/vectorscope), keyframed effects, basic compositing, chroma key, audio bus/mixer, fades, title templates, captions and multi-camera editing. Later: motion tracking, nodes, advanced restoration, hardware decode/encode parity and collaboration. Separate capability availability and measured acceptance from UI mockups.

**Phase F: hardening.** Media relinking, missing plugins, large projects, recovery after crashes, multi-hour exports, picture/audio synchronization, portable project archives and migration between versions.

Minimum first editor acceptance: import two genuine video clips and an audio track, split/trim and rearrange them on the timeline, save/reopen the project, undo/redo, export a playable resulting video with audio, and verify the encoded duration and cuts using the bundled probe.

## Reuse versus original code

Prefer creating DK-owned project schema, editing commands, UI integration, playback glue, export planning and diagnostics. Reuse mature, well-maintained components when their alternative would take years, retaining their independent notices and licenses.

**Owner decision (2026-11-30):** Dockview is approved as the preferred docking/layout component for DK Studio's future editor. Implement it after VLC parity using a pinned compatible version, with DK-owned workspace state and editor integration. Other specialist components remain subject to their individual suitability; no new editor dependency is installed by this update.

Candidate components, **not dependencies added by this plan**:
- **Dockview core** (MIT) for draggable/persistable layouts in browser-based windows, including vanilla JavaScript support: https://dockview.dev/docs/overview/licence/ and https://dockview.dev/docs/overview/introduction/
- **Golden Layout** (MIT) as another JavaScript docking alternative: https://github.com/golden-layout/golden-layout
- **FFmpeg** functionality already used by Kinehall for decoding, encoding and filtering, subject to the actual shipped component inventory and individual notices
- **MLT** as an optional professional timeline/rendering reference or separately integrated component only after checking its GPL/LGPL build variants: https://www.mltframework.org/features/

**Kdenlive** demonstrates strong bin/timeline/preset workflows: https://docs.kdenlive.org/en/user_interface/workspace_layouts.html . **DaVinci Resolve** is a reference for specialist editing/color/audio/deliver workspaces, not a code dependency. **Shotcut** is useful as a workflow reference but its editor source is GPLv3, not an automatic drop-in for DK Softworks' existing licensing.

Do not silently bundle third-party code, replace the original player, change DK Softworks' license, or introduce an account/subscription. Any proposed external component requires a specific feature gap, license/version record, source provenance, packaging check and reversible migration plan. Creative Commons permissions are usually for artwork/assets; software components need their applicable code licenses reviewed separately.

## Long-term independence

Target a **roughly ten-year** incremental migration toward DK-owned replacements where practical. Replacement is a maintenance strategy, not a prerequisite to shipping a useful editor now. Keep interfaces modular so one dependency can be replaced without rewriting media libraries, user projects, or the editor UI.

## Near-term rule

VLC parity remains the immediate development priority. Until the owner starts editor implementation, only maintain the Studio entry points, working tools, project safety, UI consistency and this specification. Do not present layout sketches, project planning and static previews as a finished editing engine.
