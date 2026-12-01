# DK Kinehall Featured Discovery: Implementation Roadmap
**Source checkpoint: 2026-11-30 | Status: PARTIALLY BUILT; INSTALLED ACCEPTANCE PENDING**

## Outside movie/series failure corrected (2026-11-30)

- Root cause: the desktop JSON metadata bridge rejected Cinemeta HTTP 307 catalog redirects to its dedicated `cinemeta-catalogs.strem.io` host. Existing movie catalog requests therefore returned no rows; new TV-series catalog requests were not yet permitted either.
- Accepted exact HTTPS catalog redirects for both movie and series catalog paths. Other origins, changed catalog paths, credentials, ports, query additions and arbitrary redirects remain rejected.
- Discover now presents a visible retry action when outside titles cannot be loaded instead of silently switching back to owned movies. Next can continue cycling the existing Home banner.
- Added `desktop/tests/discover-catalog-redirect.cjs` covering accepted movie/series redirect responses and rejection of unmatched destinations. The bridge was additionally simulated with redirected catalog JSON and passed.
- The existing updater copies `desktop/library-host.cjs` into the installed runtime and now requires the Discover identity script. Installed acceptance remains to be checked after updating on Ubuntu.

## Latest source implementation
- Title identity matching is now separated into `docs/discover-identity.js`. Same-title movie remakes with different known years are not wrongly excluded; partially owned TV series are recognized by their series name, and Unicode title normalization is supported.
- Subscription preferences update source display order immediately, using only local storage. The provider search list still does **not** represent verified title-level availability.
- Regression checks cover identity matching, source ordering, subtitle conversions and script loading: `node desktop/tests/discover-caption-reliability.cjs`.

- Existing Home banner now cycles owned movies, external movies, and external TV-series recommendations with the exact labels **Discover: Your Library** and **Discover: Outside Suggestion**.
- Streaming and external index chips show only their provider names, without the old `· Search` suffix. One **My services** control and one **Add service** control manage locally saved provider selections; **six** default mainstream service shortcuts (Disney+, Paramount+, Netflix, Prime Video, Hulu and Tubi) appear ahead of optional services. These links do not represent six verified offers.
- The Pirate Bay, 1337x, and context-dependent Nyaa/Internet Archive searches appear below streaming services. No claim of listing availability or automated download is made.
- A Home-script syntax error introduced during the first Discover implementation was fixed. JavaScript syntax compilation checks pass for Home, Player and subtitle converters.
- Still missing: reliable streaming offer feed and title-specific deep links, live on-device verification, external index URL reachability, full UI regression matrix, and accepted release tag.

**Specification:** [FEATURED_DISCOVERY_SPEC.md](FEATURED_DISCOVERY_SPEC.md)

## Owner's requested outcome

Use **one current Home hero**, not separate recommendation pages. Alternate:

1. Movies already in the user's library.
2. Movies not in their library.
3. TV series not in their library (recommend **series**, not individual episodes).

For unowned titles, show **current regional streaming-provider options first** and **The Pirate Bay / 1337x and other relevant index search links immediately below** them, still inside the same featured card. A site-search link is distinct from a confirmed stream offer. The Pirate Bay and 1337x are primary candidates; Nyaa is an anime-relevant option. Original isoHunt is closed, so do not send users to an unverified similarly named site. Do not link to unverified TorrentGalaxy proxies. Preserve the existing backdrop, card geometry and Next suggestion button.

## Existing code and implementation points

- `docs/library-home.js`: `nextLocal()`, `nextSuggestion()`, `rotateFeature()`, `discoveryRows()`, `discover()`, `profile()`, `pickMovie()`, `paintBackdrop()`, `cinemaButton()`.
- `docs/library-store.js`: indexed native library and persistent identity.
- `docs/library-collections.js`: locally saved Watchlist and collections.
- `docs/episode-metadata.js`: title/series parsing, IDs and optional metadata lookup.
- `docs/library-home.css`: approved banner layout. **Do not redesign.**
- `desktop/library-host.cjs` / preload: existing bounded metadata request route, subject to provider policy and URL validation.
- `docs/tests/` and `desktop/tests/`: tests before acceptance; one branch only.

Existing bug to eliminate: `nextSuggestion()` chooses another owned movie whenever there are two or more in the library, preventing manual cycling to external content. The external discovery call currently requests movies only, so the TV-series category is missing. Existing unowned cards show no reliable source options.

## Ordered implementation slices

### Slice A. Unify title identity and hero rotation

Status **partially implemented; acceptance pending**.

- Introduce a single `FeaturedTitle` shape with owned/unowned movie/series identity.
- Build three distinct candidate pools. Owned TV series are excluded from the **unowned series** pool, even when only one season is installed.
- Stable IMDb/TMDb IDs first; exact kind/title/year matching second; ambiguous matches aren't forced.
- Rotate owned movie → external movie → external series, skipping only genuinely empty pools; Next suggestion must never be trapped in a large owned collection.
- Preserve 14-second automatic rotation behavior and pause triggers, retaining the exact same Home hero.
- New online TV results should be **series identities** (TVmaze/Cinemeta/TMDb where reliably available), not episodes.
- Preserve local movie playback, details, genre learning and recent-duplicate avoidance.

**Exit test:** with >=2 owned movies, multiple Next clicks show an owned movie, unowned movie and unowned series; no unrelated episode appears. Offline mode continues rotating local movies.

### Slice B. Provider/streaming availability adapter

Status **not started; provider access needs verification**.

- Evaluate documented TMDb watch-provider data or partner/API products like JustWatch/Watchmode. Do not assume an unauthenticated or free service grants bulk availability data.
- Fetch a per-title, per-region availability result with cache duration, verified provider ID/name/logo, access type and watch/deep link where actually supplied.
- Expose `US` as an initial region, editable in preferences; store locally, don't infer an exact street address.
- Keep user-selected subscription services at the top, then other streaming providers. Distinguish free, ads, subscription, rent and buy.
- Display `Availability not confirmed` for stale/unknown/no-result cases; do not label a source `Playing now` unless live linear EPG actually verifies it.
- Prefer a real title deep link. If only a provider landing page is available, explicitly call it a service-search link.
- Reuse the current native metadata request and allowlisting; no unnecessary accounts or uploading the entire local library.

**Exit test:** verified streaming offer goes to its service; no fake offers or unsupported prices on no-result/timeout/mismatched-region responses.

### Slice C. Add external index searches below streaming

Status **not started**.

- Within the **same banner's** Where to Watch list, append archive and community index shortcuts directly after streaming links in the **same visible row/container**. No `Other sources` group, accordion, page, menu or separate panel.
- **Current owner direction:** One visible, continuous source list. Streaming shortcuts, Internet Archive, Library of Congress, applicable Nyaa and The Pirate Bay links share the same row; there is no collapsed **Other sources** toggle or second heading. Selected services sort first. Remove 1337x because of reported popups and poor matching; Demonoid remains excluded until its current identity is confirmed. No link asserts rights, title availability, or a verified offer.
- Optional: Nyaa for anime-relevant titles; Internet Archive for archive/public-domain material. No arbitrary mirrors, redirects, URL concatenation or embedded third-party web views.
- Do not automatically show `isoHunt`: original site terminated in 2013, and newer clones cannot be assumed authentic or safe. Revisit only after a verified target exists; record review date.
- Exclude TorrentGalaxy and RARBG clones unless the operator/current identity can be verified in a separate source audit.
- Validate title/year search strings, encoded parameters, output origin and external-browser handoff; no magnet, direct torrent-file, downloader or local-player autoload in this slice.
- Optional user-controlled display visibility only if later requested; do not insert a new setup prompt by default.

**Exit test:** ordinary streamer rows are above Pirate Bay/1337x, links open the allowed external site only on click, unknown/inactive source generates no misleading redirect.

### Slice D. UX, hardening, regression and installed acceptance

Status **not started**.

- One card remains visually readable on Surface Pro 8 Ubuntu and desktop screens. Cap source chips; add compact overflow instead of changing hero dimensions.
- Keyboard/focus/zoom and manual Next work consistently; no scroll stealing or external app launched without click.
- No side effects to **Continue Watching newest-left**, **Up Next newest-left**, current episode autoplay and 10-episode Still Watching design, subtitle/video controls or Live TV.
- Network failures do not block the hero, folder scans or local playback.
- Test unmatched provider IDs, remakes with same title, shows with partial owned seasons, no source offers, offline app, provider rate limits, disabled metadata, changed service catalog, and bad outbound URLs.
- Final installed regression matrix on Surface Pro (standalone app): three-category rotation, banner rendering, correct own/unowned badges, provider listings and URL opening, scroll/focus, library dedupe and no player impact.
- Update README and reference screenshots when the feature actually ships. Version increment and tag only with an accepted multi-feature release as per project policy.

**Exit test:** all spec acceptance criteria demonstrated in the installed app and recorded as accepted. Source checks alone must not be described as acceptance.

## Dependency and source matrix

| Dependency | What it provides | Present state |
| --- | --- | --- |
| Kinehall local Index | Owned movies/series and playable IDs | Present; must be authoritative for ownership |
| Existing Cinemeta movie discovery | Candidate unowned movies, genre metadata | Present; movie-only, not enough |
| Series metadata discovery source | Unowned series candidates | New adapter required |
| Verified streaming-offer feed | Current regional provider/service links | New adapter required; review data access first |
| External site registry | Pirate Bay, 1337x, optionally Nyaa/Internet Archive | New data/config only, verified URLs |
| Existing Home hero | Background, title, details, Next control | Present; preserve dimensions |
| Local watchlist | Saved external titles | Existing data store to reuse |
| Runtime/regression tests | Acceptance evidence | To be added per slice |

## Non-goals and invariants

- This does **not** introduce a second player, account, sign-in, paywall, required external service, piracy downloader, torrent streaming engine, automatic magnet dispatch or external page embedding.
- This does **not** recommend individual TV episodes in the featured banner. Some sitcoms are episodic, but the banner still recommends the complete series.
- This does **not** assume all torrent sites host the title. Show only external **Search** actions.
- This does **not** modify the native playable library, existing user files, the Live TV guide, the autoplay sleep protection or Continue Watching/Up Next order.
- Every future implementation commit goes **directly to the existing `main` branch**, never development/experimental branches. No GitHub Actions.
- **Owner asked documentation and roadmap before code. This checkpoint is docs-only; no feature code has been implemented.**

## Research record (2026-11-30)

- Plex [Discover Source](https://support.plex.tv/articles/discover/) and [Universal Watchlist](https://support.plex.tv/articles/universal-watchlist/): preferred streaming first, external app handoff, local-library match at title-details time.
- Plex [Discover marketing overview](https://www.plex.tv/discover/): universal movie/series recommendations.
- [TMDb API introduction](https://developer.themoviedb.org/docs/getting-started), [JustWatch provider API](https://www.justwatch.com/us/JustWatch-Streaming-API): provider-access candidates, not implemented dependencies.
- [1337x published domains](https://1337x-to.github.io/domains), [Pirate Bay / TorrentFreak](https://torrentfreak.com/tag/the-pirate-bay/), [isoHunt shutdown](https://torrentfreak.com/isohunt-shuts-down-early-to-block-backup-plan-131021/), [Nyaa domain](https://nyaa.si/), [TorrentGalaxy domain warning](https://torrentfreak.com/torrentgalaxy-to-returns-as-a-dubious-memecoin-promo-page/).
