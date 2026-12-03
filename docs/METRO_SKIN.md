# DK Kinehall Metro skin design record

Current baseline: 1.132.0. Original Windows 8/8.1-inspired implementation; no Microsoft icon asset files copied. Preserve this as a built-in skin and later export a versioned skin pack.

## Visual contract
- Full-window Home, no sidebar; named groups, mixed tile dimensions, live artwork and exact-title click actions, direct drag/corner resize and collision reflow.
- Flat square-edged charcoal surfaces, strong solid section colours, white pictograms, light headings. No mounted Home title or visible Add section control; editable section labels and context-menu Add section, no clock, routine scan notices hidden by default.
- Palette: Library blue #0078c6, Movies magenta #a20075, TV teal #008577, Live TV green #398500, Radio orange #c94b16, DVR crimson #b91d1d, Studio purple #6a00ad, Favorites gold #9b7100, Settings graphite #565656, Server green #387449. Home button may use custom colour.
- Player: upper and lower four-column bars, 46px height, 3px gaps, centred horizontal icon and label pairs with native tooltips and accessible labels. Top actions Open files, Up Next, More, Home; bottom Library, Picture, Audio, Record. Optional queue, advanced flyouts, video-first layout, top-centre volume notice, teal seek and gold chapters.
- Sound: original three-note startup sequence, third note (440 Hz, 95 ms) default feedback, legacy flashlight alternative. Compact TV guide and broadcast wordmarks.
- Utility tiles Settings and Server match Live TV (2×2), status lamp uses ready/scan green, off/unavailable red, transitions amber.

## Implementation map
appearance.js/css: theme and role colours; experimental.js/css: Home geometry and live tiles; index.html/player.js/playback-settings-layer.js: app bars, controls and anchors; library-home.js: routing and media actions; live-tv.js/css and classic-guide.css: broadcast interface; button-sound.js: feedback.

## Skin pack roadmap
Extract scoped style tokens, original SVG glyphs, layout defaults, chime preferences and documentation into a versioned skin manifest; separate visual presentation from navigation, playback, catalogue and diagnostic logic. Provide preview, import/export, validation, fallback and reset. Preserve existing alternate themes. Future user HTML/CSS customisation must be isolated from privileged desktop APIs. Owner selected the gold four-pane play icon, rebuilt as a flat vector-derived PNG/ICO family. No standalone skin bundle yet.


## 1.123.0
Customisable Metro sidebar tiles with shared collision packing, saved sizes/positions/colours, width resizing, locks and reset; editable Home section headings, no Clock tile or header clock; live Radio station artwork and exact-station tuning; horizontal player labels and redundant Metro Record hidden; approved yellow application icon.
Sidebar reuses Start pack(); independent local storage, original navigation nodes and server light, compact single-column collapse retained. Group removal preserves shortcuts. Radio uses existing station IDs, excludes off-air/empty stations and does not autoplay during artwork rotation. Yellow watched corners and progress bars unchanged. Native verification pending.


## 1.124.0
Mixed default Metro sidebar sizes and filled Home-style glyphs with bottom-left captions; migrated untouched legacy tile dimensions while preserving custom arrangements. Full-width expandable Home sections with horizontal and vertical scrolling; six medium tiles can occupy one row. Metro appearance expanded across DVR Centre, Studio, TV/radio guides, settings, add-ons and collection dialogs.
Home sections stack vertically with independent expandable horizontal tracks and fixed 90px base tile units. Sidebar uses a four-unit minimum with filled Start glyphs, large primary destinations, paired medium tiles and small icon-only utilities. Existing custom sizes and positions remain available. DVR transfer meters use gold. Secondary screens preserve their underlying workflows and media artwork. Native visual verification pending.


## 1.125.0
Restore the 1.123.0 Home screen layout and tile sizing exactly; retain editable sections, live Radio, yellow icon, mixed sidebar tiles and secondary workspace styling.
The full-width stacked section experiment from 1.124.0 is no longer active. Home uses the prior responsive group geometry. Native visual acceptance pending.


## 1.126.0
Preserve the 1.125.0 Home layout, styles, tile dimensions and section placement by default. Allow deliberate drag or resize beyond six units into unoccupied adjacent screen space, preserving existing track sizes. Save explicit section extensions; on smaller windows, temporarily constrain them without discarding saved widths. Occupied neighboring sections are not moved or overlapped.
The extension retains the original six-unit group's width and CSS, extending only its internal grid by the original cell width and gap. There is no forced full-width or stacked layout, and no horizontal scrolling. Native visual acceptance pending.


## 1.127.0
Remove the mounted Home heading and Add section button; keep Add section in the blank-space context menu. Recover vertical space from the header, outer padding, section margins and row gaps without changing tile geometry, saved positions, horizontal spacing, artwork or section names. Keep vertical scrolling only when content exceeds the viewport.
Vertical row gap 8px, heading bottom margin 4px, mounted outer vertical padding 2px. Stable scrollbar gutter avoids horizontal track jumps. Single-screen fit depends on viewport and tile arrangement. Native visual acceptance pending.


## 1.128.0
Rename Home to Windows in sidebar, player and appearance settings. Use approved gold #ffc400 and original white four-pane/play glyph. Reset only the Windows button colour once, keeping existing sizes, layouts and internal routes. Restore Metro role colours on Up Next controls, including active-state outlines, without changing queue logic. Includes 1.127.0 headerless dashboard spacing.
Windows is the workspace launcher. Keep the dashboard background charcoal and the existing tile palette. Queue roles: add/choose blue, clear/forget red, shuffle/loop teal, reopen purple, server orange. Native visual acceptance pending.


## 1.129.0
Apply purpose-based Metro colours to extended player menu categories and dropdown actions. Media blue, playback teal, audio orange, video magenta, subtitles gold, Studio purple, View green, settings blue; red for stop, reset, mute, record and other destructive/stop actions. More is purple. Preserve dimensions, controls, availability and keyboard navigation.
Native visual acceptance pending.


## 1.130.0
Windows Movies tiles rotate independently of Discover, ignore stale focus and fall back to title when artwork is unavailable. Live TV tile previews one muted low-resolution stream from indexed My TV, saved antenna channels and known tuner/IPTV sources, advances after 90 seconds of decoded playback, skips failures and closes on navigation. Left-click the radio face for a radial selector of available My Radio stations, with network tabs, station artwork, paging, keyboard and mouse selection, and Radio Off. Existing dashboard geometry and preferences retained.
Live preview uses one scoped proxy grant, muted 480×270 maximum 15fps WebM, source safety checks, expiry and renderer/native cleanup. Radio wheel is a modal overlay with up to 12 stations per page. No new dashboard tiles or changed dimensions; existing Live TV and Radio TV tiles are used. Native playback acceptance pending.


## 1.131.0
Library live tile cycles through the complete eligible movie and TV episode catalogue; left-click opens Library and right-click opens the shown title. Player live tile uses the current decoded picture, station art or cached library artwork, updating every four seconds while Windows is visible; click returns to Player and its menu includes Stop playback. Radio TV and Live TV preview clicks tune in the existing player without leaving the guide, select the exact channel and scroll to it. Existing dashboard geometry and preferences remain unchanged.
Player images are requested on demand, limited to 480×270, and not stored permanently. No new tiles or dimension changes. Native acceptance pending.


## 1.132.0
Public application name is now DK Media Window, formerly DK Kinehall; the approved gold icon, Windows workspace, existing installation/executable, repository, application IDs and data remain compatible. Each rotating tile owns an independent timer: most 24–48 seconds, Discover 35–60 seconds, Continue Watching 10 seconds in shelf order, live television 90 seconds of playback, Player snapshots 4 seconds. Small previous/next controls appear on hover or keyboard focus, with bounded history and no layout changes. Live TV can revisit recent channels; Player remains a live snapshot rather than a slideshow.
Rotation pauses while hovering or manipulating the dashboard, but focus alone does not stop automatic cycling. Up to five artwork entries per tile and twelve TV channel identities retained in memory. Native acceptance pending.
