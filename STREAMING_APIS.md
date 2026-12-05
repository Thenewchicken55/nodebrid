# Streaming APIs and Libraries Reference

This document catalogs streaming APIs, embed providers, and libraries that can be integrated into the Stremio addon to increase stream availability.

---

## Simple Embed Providers

These providers follow the same pattern as existing VidSrc/VidLink sources - construct iframe URLs from TMDB IDs. Easy to add as new Source classes.

### Current Providers (in addon)
- **VidSrc** - `vidsrc-embed.ru` / `/embed/movie/{id}` / `/embed/tv/{id}/{s}-{e}`
- **VixSrc** - `/movie/{tmdbId}` / `/tv/{tmdbId}/{season}/{episode}`
- **VidLink** - `vidlink.pro` / `/movie/{id}` / `/tv/{id}/{season}/{episode}`
- **Vidy** - `vidy.xyz`
- **VidKing** - Multi-server
- **VidFast** - Popular with developers, theme color, server picker, postMessage
- **VidCore** - `vidcore.io` and `vidcore.org`
- **VidNest** - Multi-server backend

### New Simple Providers to Add

#### 1. VidSrc.fyi
- **URL:** `https://vidsrc.fyi`
- **Pattern:** `/embed/movie/{id}` / `/embed/tv/{id}/{season}/{ep}`
- **Notes:** "Next generation" VidSrc API, claims 1080p+ quality, multi-server failover, multi-language subtitles
- **Status:** Active, new in 2026
- **Example:** `https://vidsrc.fyi/embed/movie/927085`

#### 2. VidZee
- **URL:** `https://vidzee.wtf`
- **Pattern:** `/embed/movie/{tmdb_id}` / `/embed/tv/{tmdb_id}/{season}/{episode}`
- **V2 endpoints:** `/v2/embed/movie/{tmdb_id}` / `/v2/embed/tv/{tmdb_id}/{season}/{episode}`
- **Notes:** Lightning-fast API, alternative player available
- **Status:** Active
- **Example:** `https://player.vidzee.wtf/embed/movie/550`

#### 3. EmbedWave
- **URL:** `https://embedwave.cc`
- **Pattern:** `/embed/movie/{tmdb_id}` / `/embed/tv/{tmdb_id}/{season}/{episode}`
- **Notes:** Ad-free (no popunders, trackers, redirects), multi-server dropdown, no API key required, drop-in VidSrc replacement
- **Status:** New (2026), marketed as clean alternative
- **Example:** `https://embedwave.cc/embed/movie/533535`

#### 4. MultiEmbed (SuperEmbed)
- **URL:** `https://multiembed.mov`
- **Pattern:** `/?video_id={tmdb_id}&tmdb=1` for movies, add `&s={season}&e={episode}` for TV
- **Notes:** Multi-server, customizable player API, customizable theme colors
- **Status:** Active, popular
- **Example:** `https://multiembed.mov/?video_id=522931&tmdb=1`

#### 5. 2Embed
- **Domains:** `2embed.cc`, `2embed.skin`
- **Pattern:** `/embed/{id}` for movies, `/embedtv/{id}&s={season}&e={episode}` for TV
- **Notes:** Old name with JSON metadata API available, has ads
- **Status:** Active
- **Example:** `https://www.2embed.cc/embed/550`

#### 6. Additional VidSrc Mirrors
- **vidsrc.pm** - `/embed/movie/{id}` / `/embed/tv/{id}/{s}/{e}`
- **vidsrc.to** - `/embed/movie/{id}` / `/embed/tv/{id}/{s}/{e}`
- **vidsrc.cc** - Dead: the host accepts connections but never answers
- **vidsrc.wiki** - Dead: the domain no longer resolves
- **Notes:** The remaining mirrors still rotate their domains
- **Status:** vidsrc.pm and vidsrc.to are active

#### 7. AutoEmbed
- **URL:** `https://player.autoembed.co`
- **Pattern:** `/embed/movie/{id}` / `/embed/tv/{id}/{season}/{episode}`
- **Notes:** Asian-friendly content, multi-language soft subtitles
- **Status:** Active

#### 8. SmashyStream
- **URL:** `https://embed.smashystream.com`
- **Pattern:** `/playere.php?tmdb={id}` for movies, add `&season={season}&episode={episode}` for TV
- **Notes:** Multi-server embed
- **Status:** Active

#### 9. P-Stream
- **URL:** `https://iframe.pstream.org`
- **Pattern:** `/embed/tmdb-movie-{id}` / `/embed/tmdb-tv-{id}/{season}/{episode}`
- **Notes:** P-Stream embeds
- **Status:** Active

#### 10. VidEasy
- **URL:** `https://player.videasy.net`
- **Pattern:** `/movie/{id}` / `/tv/{id}/{season}/{episode}`
- **Notes:** 10-server parallel scraper via enc-dec.app decrypt relay
- **Status:** Dead: redirects to `player.videasy.to`, which no longer resolves

#### 11. Nontongo
- **URL:** `https://nontongo.win`
- **Pattern:** TBA (needs investigation)
- **Notes:** Indonesian-focused, strongest K/C/J-drama coverage, Asian-friendly
- **Status:** Active, rotates domains frequently

#### 12. MoviesAPI
- **URL:** `https://moviesapi.to`
- **Pattern:** TBA (needs investigation)
- **Notes:** Has JSON endpoint for movie lists, Asian-friendly
- **Status:** Active

---

## Complex Integration Options

### CinePro Core
- **Repo:** https://github.com/cinepro-org/core
- **Type:** Standalone scraper service
- **Sources:** 50+ unique sources for a single movie/TV show
- **API:** OMSS-compliant HTTP API
- **Tech:** Node.js 20+, TypeScript, Redis caching, Docker support
- **Stremio:** Built-in Stremio addon at `/stremio/manifest.json` when `STREMIO_ADDON` env var is set
- **Integration Options:**
  1. Run as separate service and call its API from addon
  2. Integrate source modules directly into addon
- **Pros:** Huge source count, actively maintained, MCP support for AI agents
- **Cons:** Designed for personal/home use, resource-intensive scraping
- **Quick Start:**
  ```bash
  git clone https://github.com/cinepro-org/core.git && cd core
  npm install
  cp .env.example .env  # add TMDB_API_KEY
  npm run dev  # http://localhost:3000
  ```

### TMDB-Embed-API
- **Repo:** https://github.com/Inside4ndroid/TMDB-Embed-API
- **Type:** Self-hosted aggregation API
- **Built-in Providers (13):**
  - showbox (Showbox/FebBox - requires FebBox JWT cookie)
  - 4khdhub
  - vixsrc
  - videasy (10 servers)
  - vidlink
  - dahmermovies (direct file links)
  - streamflix (direct MP4 links)
  - vaplayer (HLS via IMDb ID)
  - castletv (AES-128 encrypted API)
  - hdghartv (title-matched search + IMDb verification)
  - netmirror (Netflix direct + NewTV platform fallback)
  - onetouchtv (AES-256 encrypted API)
  - zxcstreams (multi-server backend, dynamic domain discovery)
- **Features:**
  - Multi-TMDB key rotation
  - Plugin system (drop new providers in `providers/` folder)
  - Dynamic filtering (quality, codec exclusion)
  - Admin UI at `/config.html` (login protected)
  - Session auth + rate limiting
  - Optional stream proxy layer for uniform headers
- **Tech:** Node.js 18+, Docker support
- **Integration Options:**
  1. Run alongside addon as companion service
  2. Port individual provider modules into addon
- **Docker:**
  ```bash
  docker pull inside4ndroid/tmdb-embed-api:latest
  docker run -p 8787:8787 -e TMDB_API_KEY=YOUR_KEY inside4ndroid/tmdb-embed-api:latest
  ```

### Vyla Provider Pack (partially integrated)
- **SDK:** `@vyla-entertainment/sdk` (ESM-only)
- **Status:** Already in addon as `src/source/Vyla.ts`
- **Current State:** Disabled by default, needs `VYLA_TMDB_API_KEY` env var
- **Default Providers:** vidlink, vidzee, netmirror, showbox, vidapi
- **Features:**
  - Returns direct stream URLs (not just embeds)
  - Playback validation (optional via `VYLA_PLAYBACK_CHECK`)
  - Subtitle support
  - Short TTL (1h) due to CDN tokens
- **To Enable:** Set `VYLA_TMDB_API_KEY` env var with a TMDB read token
- **Custom Providers:** Configure via `VYLA_PROVIDERS` env var (comma-separated)

---

## NPM Packages

### tmdb-embed-providers
- **Package:** `tmdb-embed-providers`
- **Repo:** https://github.com/Astralchemist/tmdb-embed-providers
- **Type:** Curated provider list with health checks
- **Tiers:**
  - **Core (7 providers):** vidfast, vidlink, vidsrc.pm, 2embed.skin, vidsrc.to, vidsrc.cc, 2embed.cc
  - **Extras (5 providers):** nontongo.win, autoembed.co, moviesapi.to, smashystream, frembed
- **Features:**
  - Zero runtime dependencies
  - ESM + TypeScript
  - Built-in `probeProvider()` health check
  - Asian-friendly extras tier
- **Usage:**
  ```ts
  import { buildMovieSources, buildTvSources } from 'tmdb-embed-providers';

  // All providers
  const sources = buildMovieSources(27205); // Inception

  // Asian-friendly only
  const asian = buildMovieSources(496243, { bias: ['asian-friendly'] });

  // Core only (stable)
  const stable = buildTvSources(60059, 1, 1, { tiers: ['core'] });

  // Specific providers
  const picked = buildMovieSources(27205, { ids: ['vidfast', 'nontongo'] });
  ```
- **Integration:** Could be used to programmatically add providers with health checks

---

## Provider Comparison (from external sources)

### Tier List (MovieStreamingAPI.com)
| Tier | API | No Ads | Max Quality | Servers | IMDb IDs | TV Shows | Notes |
|------|-----|--------|-------------|---------|----------|----------|-------|
| S | BingeAPI | Yes | 4K | 12 | Yes | Yes | No key, auto failover |
| A | EmbedMaster | Paid | 4K | 10+ | Yes | Yes | Player builder |
| B | VidSrc | No | 1080p | ? | Yes | Yes | Most popular, ads |
| B | VidFast | No | ? | Several | Yes | Yes | Theme color, postMessage |
| C | VidCore | No | 4K (claimed) | Several | Yes | Yes | Two domains |
| C | VidLink | No | ? | 13+ | TMDB only | Yes | Anime by MAL ID |
| C | 2Embed | No | ? | ? | Yes | Yes | JSON metadata API |

---

## Regional/Language-Specific Providers

### French
- **Frembed** - Already in addon
- **FrenchCloud** - Already in addon
- **Movix** - Already in addon

### German
- **Einschalten** - Already in addon
- **KinoGer** - Already in addon
- **MegaKino** - Already in addon
- **MeineCloud** - Already in addon
- **StreamKiste** - Already in addon

### Italian
- **Eurostreaming** - Already in addon
- **MostraGuarda** - Already in addon

### Spanish/Mexican
- **CineHDPlus** - Already in addon
- **Cuevana** - Already in addon
- **HomeCine** - Already in addon
- **VerHdLink** - Already in addon

### Albanian
- **Kokoshka** - Already in addon

### Portuguese
- **Superflixapi** - Mentioned in forums, needs investigation

### Asian-friendly
- **Nontongo** - Indonesian (K/C/J-drama focus)
- **AutoEmbed** - Multi-language soft subtitles
- **MoviesAPI** - Asian content

---

## Implementation Notes

### Adding Simple Embed Providers
1. Create new Source class in `src/source/`
2. Extend `Source` base class
3. Implement `handleInternal()` to construct iframe URLs
4. Add to `src/source/index.ts` in `createSources()`
5. Add tests in `src/source/[Provider].test.ts`
6. Consider `useOnlyWithMaxUrlsFound` for fallback-only sources

### Provider Health Checks
- Embed providers go down frequently
- Implement health checks like Vyla's `checkVylaPlayback`
- Consider `tmdb-embed-providers` package's `probeProvider()`
- Disable failing sources via config or automatic health monitoring

### API Keys
- **TMDB:** Many providers need TMDB API keys for title resolution
- **FebBox:** Showbox/FebBox requires JWT cookie (`FEBBOX_COOKIES` env var)
- **Vyla:** Needs `VYLA_TMDB_API_KEY` for provider pack

### Caching
- Embed URLs are generally stable, cache aggressively (12h TTL like existing sources)
- Direct stream URLs (Vyla) need shorter TTL (1h) due to CDN tokens
- Source-level caching already implemented in `Source.ts`

### Error Handling
- Sources are flaky by design (dead hosters, Cloudflare, rotating domains)
- Source-level errors only surface when `showErrors` config is enabled
- Always include fallback sources in results

---

## Additional Resources

- **GitHub Search:** Search for `vidsrc-api` (55+ repos) or `tmdb-api streaming`
- **Forum Discussions:** WJunction streaming API collection thread
- **Comparison Sites:** moviestreamingapi.com, embedwave.cc/alternatives
- **Repos to Study:** FlickWatch, CINEXTMA (for embed integration patterns)

---

## Last Updated
2026-12-03
