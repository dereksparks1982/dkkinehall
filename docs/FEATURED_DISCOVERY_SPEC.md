# DK Kinehall Featured Discovery and Where to Watch
**Owner-approved requirements captured 2026-11-30 · Partly implemented directly on main · Remaining provider integration and device acceptance pending**

## Decision

Extend the **existing Home hero/banner**. Do not add another discovery page, extra hero, or a separate piracy panel. The large banner currently showing owned movies (e.g. Spectre) must rotate among:

1. **Owned movie**: playable directly from DK Kinehall.
2. **Unowned movie**: discovery title with current regional streaming choices.
3. **Unowned TV series**: discovery title at **series level**, not an arbitrary episode.

The single banner keeps the current dimensions, backdrop, typography, **Next suggestion ›**, and usual hover/focus/visibility pause. The source list appears within the same title details experience. For an unowned title, **normal streaming providers appear first, and torrent/index search links immediately underneath** in the same **Where to watch / Other sources** area. Do not open an extra source window inside Kinehall.

Do **not** treat a torrent search link as a verified way to watch, and do **not** claim streaming availability without a provider result. This is primarily a discovery and outbound link feature, not an integrated download client.

## What Plex actually does

Research checked against Plex's own documentation on 2026-11-30:

- [Plex Discover](https://support.plex.tv/articles/discover/) assembles one universal title/details experience for matching server items, Plex free content, selected services, other streaming services, and transactional options.
- Plex puts the user's **selected services first**; third-party provider selection normally sends the user to a corresponding external app/page, not to Plex's own video decoder.
- [Universal Watchlist](https://support.plex.tv/articles/universal-watchlist/) retains titles and can show which watchlisted titles are presently streamable. Plex checks personal-server matching when details are viewed rather than needing to upload the entire library.
- Plex distinguishes *available now in a streaming catalog* from actually playing a live linear broadcast. Kinehall must use the same distinction.

**DK difference:** same Home banner and locally held library identity, no required Plex/Kinehall account, plus external torrent-search indexes **below** streaming sources. The latter is a DK-specific feature, not a claim about Plex.

## Current Kinehall behavior and exact change points

Inspected current `main`:

- `docs/library-home.js`: `pickMovie(profile)` chooses only owned movies; `nextLocal()` builds their hero with Play/Details. `nextSuggestion()` currently bypasses discovery whenever more than one owned movie exists; that needs replacing with a genuinely mixed category rotation.
- `discoveryRows()` reads a Cinemeta **movie-only** catalog. `discover()` handles unowned movies with artwork but not unowned series or provider availability. The external card currently has only a return-to-library action; it must gain usable title details and source choices.
- `docs/library-store.js` and `docs/episode-metadata.js` provide local title/series identity and metadata. Use them for deduplication; avoid duplicating library scanning.
- `docs/library-collections.js` already has a local watchlist mechanism. Reuse it rather than creating another account/watchlist.
- `docs/library-home.css` owns the existing hero styling. **Do not alter its dimensions**, Continued Watching, Up Next order, or the normal player controls.

### Recommendation object (proposed contract)

A single validated title object, independent of which source produced it:

```text
kind: owned_movie | external_movie | external_series
canonicalId: provider-id where known
title, year, genres, overview, artwork
libraryMatch: unique playable item ID | null
providerOffers: [{serviceId, name, region, accessType, targetUrl, checkedAt}]
externalSearches: [{siteId, name, verifiedBaseUrl, action: "Search"}]
sourceState: current | stale | unknown | unavailable
```

`external_series` **always** denotes a series. Even for episodic/self-contained shows like South Park or The Smurfs, this hero recommends the *show*, not individual season/episode entries. Sequential series should never jump to random episodes.

### Ownership matching

Prefer stable provider IDs when present (TMDb, IMDb/TVDb-compatible identifier), then strict normalized title + release/first-air year and kind; treat collisions as ambiguous rather than falsely marking unowned. A series owned anywhere in the Library must not appear as an unowned recommendation merely because only one season is present. Never require automatic disk scanning beyond the already configured Library folders.

## One hero, one source list

This is the **order within the existing banner/details area**:

```text
FEATURED · MOVIE / TV SERIES · IN LIBRARY / DISCOVER
[Backdrop and title]
[Description, year, genres]       [Next suggestion ›]

WHERE TO WATCH
  In your library: [▶ Play]                  (only if actually owned)
  Streaming: [Netflix · Subscription] [...]
             [Tubi · Free with ads] [...]
             [Apple TV · Rent] [...]         (only verified provider offers)
  Services (six default shortcuts): [Disney+] [Paramount+] [Netflix]
                                   [Prime Video] [Hulu] [Tubi]
  ▸ Other sources (collapsed by default)
    On expand: [Internet Archive] [Library of Congress]
               [Nyaa] (anime-related only) [The Pirate Bay]
  More information: [IMDb] [Wikipedia] (direct IMDb ID or search)
```

Use a single **My services** button to remove saved provider preferences and a single **Add service** button to select from additional official streaming services. Do not repeat the toggle beside each provider; all outbound source buttons show the provider name alone. IMDb and Wikipedia are additional title-information links for locally owned titles and outside suggestions; do not treat a search result as a verified encyclopedia entry.

For unowned movies/shows, omit the nonexistent Play-in-Kinehall action. Use **Details**, **Watchlist**, and verified outbound **Watch**/provider actions. If a provider has a title deep link, open it; otherwise use the provider's verified landing/search page and say so. The source list is in the same existing banner, with compact rows or a short expandable area if necessary, **not another panel or screen**.

Never display more than one play button for the same local owned item. Do not show torrent indexes in the verified subscription/free/rent/buy category. Their action is `Search`, not `Stream` or `Available`.

### Services and catalog freshness

Streaming offers require a **region** (default user's explicitly configured country; initial default US, changeable), provider identity, monetization type (`subscription`, `free`, `ads`, `rent`, `buy`) and a timestamp. Optional streaming-provider preferences affect order but do not hide the remaining providers. Unknown/stale listings say **Availability not confirmed** rather than asserting availability.

Possible integration candidates to evaluate before implementation:
- [TMDb developer API](https://developer.themoviedb.org/docs/getting-started) with available movie/series Watch Providers and appropriate access configuration.
- [JustWatch partner offering](https://www.justwatch.com/us/JustWatch-Streaming-API) or another documented streaming-availability service, **only after access/licensing/API requirements are checked**. Do not treat a page scraping endpoint as a stable free API.
- Current Cinemeta discovery for movie/series metadata may remain a fallback if its provider output meets our title-identity and user privacy checks.

Do not promise live title-level service links until a feed actually supplies them. Caching, rate limits, offline fallback and visible timestamps are required.

## External index/search source registry

**Under** the normal streaming choices, in one **collapsed-by-default** `Other sources` group. These are outbound searches, not automatic torrents, magnet handlers, downloads or a claim that the selected title is available.

| Source | URL to verify/allowlist | Status / inclusion |
| --- | --- | --- |
| The Pirate Bay | https://thepiratebay.org/ | Primary general torrent index. The `.org` is the established domain; [TorrentFreak](https://torrentfreak.com/tag/the-pirate-bay/) identifies it as official. |
| 1337x | https://1337x.to/ | Primary general index. The [operator-published domain directory](https://1337x-to.github.io/domains) lists it; verify each allowed destination before implementation. |
| Nyaa | https://nyaa.si/ | Optional specialist for anime/East Asian media; shown only for relevant titles/categories. |
| Internet Archive | https://archive.org/ | Optional archive/public-domain source, **not** a torrent index equivalent. Show it when archival/older titles warrant it; verify per-item metadata before claiming availability. |
| isoHunt | No verified original active domain | **Do not auto-link to an unverified clone.** Original isoHunt shut down in October 2013; [report](https://torrentfreak.com/isohunt-shuts-down-early-to-block-backup-plan-131021/). Re-evaluate only if a distinct currently active site's identity and behavior can be verified. |
| TorrentGalaxy | None accepted | Excluded for now; [TorrentFreak reported a dubious takeover/reappearance](https://torrentfreak.com/torrentgalaxy-to-returns-as-a-dubious-memecoin-promo-page/). Do not add proxy links based only on aggregators. |

No embedded site pages/scripts, no credential collection, no unverified proxy hopping. A site listed here is not automatically proof of legal access to a particular title; users are responsible for the material they choose to access. Site availability may change. Use an allowlisted HTTPS origin and a safe search-string encoder; never turn an untrusted catalog field into a raw URL, command, or magnet URI.

If a site is unavailable or the search URL pattern cannot be validated, display `Search unavailable` and do not fabricate a link. Prefer opening an external browser, consistent with current Kinehall web handling. Keep all site choices configurable for future removal/replacement; no baked-in assumptions that domains remain permanently active.

## Rotation and behavior

- Rotate **owned movie → unowned movie → unowned TV series → repeat**. If one category has no candidates, skip it without stalling. Do not exhaust one category before showing another.
- **Next suggestion ›** explicitly advances category and title. An automatic rotation occurs at the current UI cadence, subject to pause on hover, focus, modal, or hidden window.
- Avoid recently shown duplicates; dedupe identical series and title variants across catalog sources. Do not accidentally mark a movie owned because a TV series has the same title.
- Save only minimal local suggestion state: recent shown identities, selected services/country, and user dismissals. Library content stays local. No account/sign-in required; no search/personal data uploads beyond an explicitly enabled metadata/availability lookup.
- If network access fails, keep rotating owned recommendations and display unavailable online options as unavailable; don't freeze the hero or display blank artwork.
- **Never** start unowned-provider playback in the Kinehall decoder without an actual playable authorized media source.
- The feature must not affect Continue Watching/Up Next leftmost-newest ordering, episode sequential playback, its 10-episode Still Watching requirement, local controls, DVR or Live TV.

## Acceptance criteria before calling this complete

1. The **same** hero cycles through all three title categories in deterministic sequence, including an owned library with many movies. Repeated Next clicks reach a series.
2. Unowned series appear once by **series**, not by episode; owned shows (even one installed season) are excluded from unowned-series picks.
3. An owned title Play action opens that specific file; an external title cannot present a bogus Play action.
4. Stream providers are shown only when the catalog actually reports the regional offer, with the correct free/subscription/rent/buy label and a valid destination.
5. The Pirate Bay and 1337x searchable links appear **directly below** the ordinary streaming providers, not elsewhere. Nyaa only when relevant. isoHunt and unverified mirrors are not silently added.
6. Offline/timeout/provider-API failure leaves the existing hero responsive and the local-library playback untouched.
7. Refresh, app restart, Home navigation, library changes and title matching do not duplicate suggestions, corrupt watch history or change newest-first history shelf order.
8. Standalone visual, keyboard, window zoom and external-browser navigation are tested before acceptance. The spec's full acceptance state remains **PENDING** until then.

## Source review log

- 2026-11-30: reviewed Plex Discover and Universal Watchlist documentation (URLs above).
- 2026-11-30: reviewed Kinehall `docs/library-home.js`, `docs/library-store.js`, `docs/library-collections.js`, `docs/episode-metadata.js`, `docs/library-home.css`.
- 2026-11-30: verified public references for TPB/1337x/Nyaa and historical isoHunt shutdown; provider identity/reachability must be revisited during implementation.
- **Implementation update:** Discover cycling, outside-title matching and external search links now exist on `main`; verified streaming provider offers and installed UI acceptance remain incomplete. All changes stay on the existing `main` branch; no additional branches or GitHub Actions.
