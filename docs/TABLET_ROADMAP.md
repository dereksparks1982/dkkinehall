# DK Media Window tablet-first roadmap

Goal: VLC playback breadth, Windows 8 touch usability, MySpace-inspired personalisation. Do not imitate VLC's small desktop-first menus. The Surface Pro keyboard can be attached or removed without interrupting playback or changing the saved arrangement.

## Ten-build source batch (no intermediate local update)

| Version | Group | Acceptance |
|---|---|---|
| 1.205.0 | T01 history shelves and search | 64px shelf arrows; 52px preview arrows where space permits; no mouse wheel horizontal history scroll; white search |
| 1.206.0 | T02 Linux posture detection | Native tablet switch, detachable Surface keyboard detection, unknown fallback, no root or device permission changes |
| 1.207.0 | T03 control density | Automatic/Desktop/Tablet/Large, profile-local, live changes, keyboard attach/detach debounce |
| 1.208.0 | T04 player and menus | Large transport targets, popovers, settings and dialogs, no changes to seek/volume colours |
| 1.209.0 | T05 TV and Radio | Readable touch guide, controls and station tools, preserve mini-player and useful vertical space |
| 1.210.0 | T06 DVR and Studio | Touch-sized action buttons, lists, inspector and editing handles, preserve desktop density |
| 1.211.0 | T07 gestures and accessibility | Long-press context menus on opt-in surfaces, drag threshold, cancel and keyboard alternatives |
| 1.212.0 | P02 personalisation | Stable Player action registry, validated per-button label and colour, reset; broader surfaces follow |
| 1.213.0 | P03 appearance foundation | Profile-local validated background/font controls, recovery/defaults, no arbitrary HTML/CSS execution |
| 1.214.0 | V02/acceptance | Blu-ray parity improvement and source regression checklist; installed acceptance remains required |

## Implementation constraints

44px minimum targets where practical in Tablet; Large may use 56px. Desktop remains precise. Do not force size on tiny timeline markers or hide functions in narrow panes. Keep all original media paths, Home tile positions, colours (unless explicitly changed), button functions, seek and volume controls. Touch navigation may remain available when keyboard attached. A native device report is advisory; never guess that a missing or inaccessible input device means detached. Unknown posture uses a documented fallback and manual override.

The automatic mode should use Linux SW_TABLET_MODE if readable, then identify a Surface Type Cover or detachable keyboard via kernel input metadata, then touch capability; report evidence and avoid generic Bluetooth or virtual keyboard assumptions. Do not open privileged devices without permission or alter permissions. No network queries, no new dependency, no external device IDs exposed to renderer.

Testing: verify normal/touch/large mode with/without cover; verify guide remains playable; inspect every surface at narrow and wide widths, actual touch and keyboard, scrollbar, focus, menu dismissal and playback continuity. Source checks are not installed acceptance. Keep release tags subject to existing acceptance workflow.

HTML/CSS editors, custom assets and full .dktheme sharing remain in the dedicated personalisation roadmap.

## Rotation requirement (owner addition)

Recognise portrait and landscape changes when Ubuntu rotates the display; adapt to actual viewport dimensions independently of physical screen orientation. Keep native playback, user layouts and current page unchanged. Portrait uses fewer media columns, wrapping guide details and viewport-bounded menus. Do not require root, force compositor rotation or override an OS rotation lock. Verify physical rotation on the Surface. Long-press starts with Player toolbar controls; remaining surfaces retain native context menus until their gesture acceptance is checked.

Owner addition: global transient notifications must never remain permanently on screen. Default off; opt-in brief messages, local Diagnostic Centre history and export. Inline task/dialog status and detailed existing scan reports are distinct from transient notices.

## Source batch status

1.205.0–1.214.0 committed. T01–T06 and T07 orientation/Player long-press source changes present; P02/P03 initial Player and token foundations; final Blu-ray chapter browser is partial V02 work, not full authored menus. See [acceptance checklist](BATCH_1.205-1.214_ACCEPTANCE.md). Remaining cross-surface gesture, custom asset, HTML/CSS and native disc work stays open. No local update performed by these commits.


1.219.0: Continue Watching and Up Next shelf arrows match Home's 52px charcoal translucent controls, with centered SVG chevrons and zoom-corrected vertical alignment. Home controls and card layouts are unchanged; whole-card scrolling is preserved. VLC parity increment: Blu-ray playlist search by ID or duration, sort by number/longest/most chapters, keep unparsed IDs without invented times, retain selection and explicit play action. Interactive authored Blu-ray menus remain incomplete. Source syntax and isolated playlist/scroll fixtures passed; installed rendering, disc playback and touch verification pending.
