# DK Media Window Personalisation Studio

Owner-approved direction: Metro as the default, direct manipulation as the primary customisation workflow, conventional skins eventually reduced to shareable presets. Inspired by MySpace's creative freedom, not by unrestricted executable page code.

## Product invariants

- Existing Home layout, playback, seek/volume and notification preferences stay unchanged until intentionally customised. Extend existing Home/sidebar arrangements and appearance settings rather than replacing them.
- Editable surfaces unlocked by default; optional per-surface locking. Drag/drop with mouse and touch, accessible keyboard alternatives, context actions, persistent profile-specific designs.
- Player: eight core actions, four per row in normal playback. Guide is conditional for live TV. Either row may hold five during live TV, never both. Overflow moves another button across the shared row boundary; every action keeps its original identity, colour and function.
- Original charcoal Metro remains the default. Instant preview and apply without app restart where possible. Preserve usability, focus, contrast and the ability to restore defaults.
- One main branch. Native bridges, media files, histories, permissions and update paths are not theme-editable.

## Delivery groups

| Group | Scope | Acceptance |
|---|---|---|
| P01 | Shared versioned layout model; unlocked Player drag/drop; move between bars; automatic displacement; conditional Guide; lock/reset; profile storage | Four/four and five/four invariants, original actions survive moves, mouse/touch/keyboard tested on installed desktop |
| P02 | Universal button registry and consistent right-click options for Player, Home, sidebar, TV, Radio and DVR; per-button label, colour, position, icon and lock | Existing layouts migrate without data loss; all original actions remain callable |
| P03 | Background colour, gradient, local wallpaper, font family/size/weight/colour, borders, spacing, opacity, transparency and panel geometry | Immediate preview, readable contrast, video surface remains independent |
| P04 | Local custom icons, textures, button images and optional sounds; validated image/audio formats and size bounds | No external tracking requests or executable asset content |
| P05 | Settings > Personalisation Studio; surface selector, visual editor, live preview, undo/redo, per-surface/global reset | Cancel restores previous state, previews do not mutate playback or media |
| P06 | Advanced CSS editor; scoped selectors and validated declarations; linting, preview, undo, safe fallback | Cannot hide recovery controls, inject remote resources or style privileged UI |
| P07 | Restricted HTML template editor; declarative component/action registry; developer documentation and examples | Allowlisted elements/attributes, no scripts/events/iframes, no raw IPC, filesystem or network bridge; actions use existing handlers |
| P08 | Profile-specific named presets; existing Metro/Obsidian/Sapphire/Emerald/Violet themes retained as presets; portable .dktheme import/export with assets | Validate manifests and paths, preview before apply, no media history or secrets exported |
| P09 | Accessibility, keyboard/touch, performance, compatibility, recovery/safe-start, regression acceptance | Always-accessible reset and native recovery, corrupt/untrusted theme rejected, installed tests pass |

## Architecture

Separate the durable schema from surface controllers and style application. Stable semantic action IDs reference existing handlers, not arbitrary executable strings. P01 starts with a versioned profile-keyed Player layout. Future schema migrations must preserve unknown-but-valid optional data only after validation and reject unsupported versions. Store user artwork in an app-owned directory with bounded local data references. Keep original actions usable even if a preset is malformed.

Future HTML concept (not currently implemented):

```html
<button class="cinema" data-dk-action="player.open">
  <span>▶</span> Cinema
</button>
```

Future documented actions include player.open, player.playpause, library.open, tv.guide, radio.open, dvr.open, settings.open, player.record. These are proposed public action names, not current APIs. A trusted dispatcher maps allowed IDs to existing commands; no eval, arbitrary JS, inline handlers, native IPC or file paths from templates. Render a restricted representation; CSS is parsed and bounded rather than pasted unrestricted into privileged documents. No remote URLs by default. Preview, import confirmation, safe reset and native safe-start remain outside customisable surfaces.

Future .dktheme manifest: schema version, metadata, surface layouts, validated appearance tokens, approved HTML templates and scoped CSS, local asset manifest. Export excludes paths, accounts, profile viewing data, secrets and media. Preset imports never execute code. Keep backups and atomic migration before switching designs.

## Current delivery

P01 source scaffolding started at v1.204.0. Shared model, mouse drag/drop, touch gesture, context menu and keyboard movement/reset are present in source. Installed UI and touch tests remain required. P02–P09 planned. VLC parity remains a separate parallel roadmap; this is not a claim of completion.

## Tablet-first cross-cutting requirement

Automatic/Desktop/Tablet/Large control density, native posture detection where available, larger menus and touch targets, reliable long-press and keyboard alternatives. See [Tablet roadmap](TABLET_ROADMAP.md). Keep all existing controls and user layouts; never scale the video itself to simulate a touch UI.

P02 initial delivery at 1.212.0: Player button labels and colours with contrast and individual reset. Stable action IDs and old layout migration retained. Home/sidebar/TV/Radio/DVR unified registry and custom icons remain subsequent work.

P03 initial delivery at 1.213.0: validated profile-local background colour and font presets, immediate apply and reset. Wallpaper, gradients, arbitrary font selection, opacity and advanced CSS remain planned.


1.215.0: corrected default order and purple Windows branding; replace native drag-and-drop with one pointer gesture and ignore unrelated root class mutations. Preserve custom orders, label/colour overrides, lock and conditional Guide. Verify mouse and touch drop, reload persistence and both toolbar directions on installed desktop.
