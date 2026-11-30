# DK Kinehall menu and dialog audit — 2026-11-30 (1.26.0)

**Scope:** Source-level audit of original Chromium/Electron Kinehall Library and Player. This is not a recorded installed Ubuntu GUI or hardware-acceptance run.

## Confirmed fixes in current main

| Surface | Previous finding | Current source policy |
| --- | --- | --- |
| Library DK Studio and Skins | Text **Close** in Studio header plus automatically generated **×** | A single existing X is styled as the dialog close control; shared controller detects it and does not inject another |
| Other Library dialogs | Footer **Close** plus automatically generated **×** | Shared controller adopts existing Close and positions it as the single top-right ×, retaining original click listener and disabled state |
| Player standard dialogs | Same duplicate possibility with programmatic Close buttons | Same shared controller and original media/decoder guards; DVD, time jump and recording explicitly identify their dismiss controls |
| Player native top bar | Studio menu mixed settings, network source, DVD source, playback scripts and editing tools | Studio contains existing five workspaces and direct editing tools; Media opens media sources, Playback handles playback utilities, Settings handles configuration and add-ons |
| Home and Player Studio | Distinct access routes to the same existing Studio dialog | A bounded Player-to-Library native IPC handoff selects video/audio/disc/cover/restore in the original Studio renderer, not a duplicate workspace/engine |
| Studio tools | Audio page exposed the video converter; Restoration omitted audio settings | Audio page now uses the audio extractor/converter and recorder; Restoration includes video export, technical diagnostics, audio extraction, picture and audio settings |
| Context/application menus | Risk of multiple dismiss controls | Library context and Player application dropdowns retain their existing close X, outside-click and Escape handlers, separate from dialog injection |
| Settings Back to Top | Risk of showing on short dialogs | Shared handler limits the control to supported Settings containers with overflow, not Studio or short media cards |

**Changed existing files:** `docs/ui-dismiss.js`, `docs/library-home.js`, `docs/player.js`, `desktop/library-host.cjs`, `desktop/library-preload.cjs`, `docs/index.html`, `docs/library.html` and version/release documentation. No second player, app-wide CSS redesign, package manager replacement or new runtime dependency.

## Source-level controls and regression fixtures

- `docs/tests/dialog-single-dismiss.cjs`: simulated controller prepares an existing X, a text Close, a dialog without any close control and a Cancel form; guards against duplicate generated × and preserves the adopted button's disabled state and handler.
- `docs/tests/studio-menu-contract.cjs`: checks menu groups and literal action-label uniqueness, source-registered Studio workspace names, native IPC allowlist, tool routes, renamed menu CSS key and static source versions.
- Complete JavaScript syntax parse remains a **source** check only. The tests do **not** claim that every settings popup, native file picker, DVD menu or modal performed correctly during real UI interaction.

## Required installed acceptance (open)

1. Open Studio from **Library Home** and **Player → Studio** and switch every workspace. Verify one X, outside click and Escape with both mouse and touch.
2. From Video, Audio, Disc, Cover and Restoration workspaces launch each visible existing tool. Confirm the right Player page/dialog and no accidental media playback; do not claim that project planning is timeline editing.
3. Exercise Player menu keyboard arrows, Escape, focus return, hover switching, outside click, scrolling and the Studio/menu colour at native and zoomed resolutions.
4. Test Library details, collections, local edit, artwork, fix match, add-on manager, Server settings and long Settings panels. Check modal stacking, busy/cancel vetoes and Back to Top only where needed.
5. During recording or export, test hide versus stop behavior and ensure menu dismissal never discards unsaved output or leaves controls inaccessible.
6. Confirm all existing menu functions remain accessible (especially Server, IPTV/Network, DVD/CD, add-ons, conversion and screen recording).

Only close the corresponding GUI acceptance findings after actual installed evidence. No GitHub Actions are added. Product phase priority remains VLC parity, with the dockable DK Studio nonlinear editor following it.
