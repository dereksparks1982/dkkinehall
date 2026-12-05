# 1.205.0–1.214.0 cumulative acceptance

Source batch only. No installed result is a pass until observed. Do not tag an accepted release based solely on these commits.

- [ ] Run standard updater once; verify rollback if packaging fails and startup of the installed application.
- [ ] Verify history shelf arrows advance full cards; vertical mouse wheel no longer navigates shelves sideways, Ctrl+wheel still zooms, direct touch works; search is white; Home positions unchanged.
- [ ] Automatic mode: attach/detach Surface cover; inspect native evidence in settings; confirm two consistent readings; manually select Desktop, Tablet, Large and verify restart persistence and profile isolation. Unknown signals use touch fallback; physical detach not guaranteed detectable.
- [ ] Rotate OS display portrait/landscape during playback and in library; no playback restart, clipped panels or saved layout mutation.
- [ ] Inspect Player transport, More menu, Picture, Audio, all settings/dialogs, TV, radio, DVR, Studio at both sizes; narrow transport remains scrollable; verify recording and menu dismissal.
- [ ] Drag all original toolbar buttons between rows, normal 4/4 and live 4/5 or 5/4; mouse/touch, long-press, locking and keyboard actions; test original click handlers after move.
- [ ] Verify individual label/colour, contrast, background/font apply/reset, profile isolation and old saved layouts.
- [ ] Confirm global notifications default off; opt-in 4-second maximum burst; test errors, scan progress and direct status writes; history/export/clear; review reports for private content. Detailed inline task status remains intentional.
- [ ] Test DVD snapshot fallback and Blu-ray chapter list, longest playlist selection, chapter changes and actual optical playback. Native animated DVD and Blu-ray authored interactive menu parity remains incomplete.
- [ ] Verify seek, volume, favourite star, guide mini-player audio and channel surfing, existing profiles and seasonal icon.
- [ ] Record observed issues, complete fixes, and obtain owner acceptance before tagging.

Source checks: layout capacity fixtures from 1.204.0; 30 density decisions; 4 viewport orientation cases; label/colour and appearance token validation; Blu-ray chapter directory fixtures. Python native posture helper self-test and full installed runtime tests still outstanding.
