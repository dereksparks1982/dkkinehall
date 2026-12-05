# DK MusicID

## 1.216.0: local metadata foundation
- Use embedded title/artist/album/date for single-song files (up to 20 minutes).
- Long recordings may supply a validated track sheet, saved beside the recording, e.g. `Los Santos Rock Radio.mp3.musicid.json`.
- All times are seconds relative to the recording start; intervals are start-inclusive/end-exclusive. Unknown gaps show the recording title rather than an invented song.
- Example:

```json
{"version":1,"tracks":[{"start":12,"end":245,"artist":"Example Artist","title":"Example Song","album":"Example Album","year":"1984"}]}
```

## Next stages
1. Local fingerprint database from owned reference tracks; evaluate audfprint and compatible licensing before integration.
2. Bounded offline broadcast scanner, confidence thresholds, cue-sheet export and manual correction. Never infer track order from a station's general playlist.
3. Optional online recognition only after service permissions, privacy and rate limits are reviewed. No microphone capture.
4. Album artwork, song history/favourites and per-station Now Playing/Next Up. Preserve existing station favourites and Home tile layout.
5. Runtime acceptance: actual audio alignment, track boundaries, DJ gaps, station switching, low CPU, no playback buffering or regressions.
