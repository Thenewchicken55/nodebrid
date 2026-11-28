# NoDebrid

A [Stremio](https://www.stremio.com/) add-on that streams movies and series **directly from public streaming websites**.
No Debrid account, no P2P: it scrapes the sites, resolves the file hosters and returns playable HTTP/HLS
URLs plus a browsable catalog.

It is a fork of an MIT-licensed Stremio add-on and keeps that project's scraping core: 20 site sources,
20+ file-hoster extractors, caching, proxy support, fixtures and tests. See [NOTICE](NOTICE) and
[LICENSE.txt](LICENSE.txt) for the original attribution.

## Features

- **Direct HTTP/HLS playback** from streaming sites and file hosters (`vidlink`, `vidzee`, `vixsrc`, `vidsrc`,
  `4KHDHub`, `HubCloud`, `FileMoon`, `Mixdrop`, `Streamtape`, `VOE`, …)
- **Optional Vyla provider pack** (`@vyla-entertainment/sdk`): 70+ provider keys such as `netmirror`, `showbox`,
  `vidapi`, `vidbolt`, `kisskh`
- **Catalogs and search**: Trending / Popular / Top Rated for movies and series, plus search inside Stremio's
  Discover page. Uses TMDB with a token and falls back to Cinemeta's public catalogs without one
- Works with `tt…` (Cinemeta) and `tmdb:…` IDs
- Per-source and per-extractor toggles, resolution filters, error display
- Referer/Origin header injection for CDNs that refuse direct playback
- SQLite caching, optional outbound proxies and FlareSolverr support
- Optional [MediaFlow Proxy](https://github.com/mhdzumair/mediaflow-proxy/) for hosters that lock streams to an IP

## Requirements

- Node.js **22 or newer** (Docker image uses Node 24)
- A free TMDB **API Read Access Token**: <https://www.themoviedb.org/settings/api>
  (optional: without it the catalogs come from Cinemeta's public lists and only `HDHub4u` and the language packs
  resolve streams, because `4KHDHub`, `VixSrc` and `RgShows` start every lookup from a TMDB ID)

## Run locally

```shell
npm install
cp .env.example .env          # set TMDB_ACCESS_TOKEN
npm run build
node --env-file=.env dist/index.js
```

Then open <http://127.0.0.1:51546/configure>, pick your languages/sources and copy the add-on URL into Stremio
(see [Install in Stremio](#install-in-stremio)). The manifest URL is `http://127.0.0.1:51546/manifest.json`.

For development use `npm run dev` (nodemon + ts-node) with the same env file.

### Docker

```shell
docker build -t nodebrid .
docker run --rm -p 51546:51546 --env-file .env --name nodebrid nodebrid
```

### Vercel (serverless)

The repo ships a `vercel.json` so you can deploy with one command and get a free
HTTPS URL — which is required for Stremio to install an add-on that isn't on
`127.0.0.1`.

```shell
npm i -g vercel
vercel deploy
```

Set your environment variables in the Vercel dashboard under **Settings → Environment Variables**
(same keys as `.env.example`).  Set `PUBLIC_URL` to your Vercel deployment URL so the configure
page advertises the right install link.

**Known limitations on Vercel:**

| Limitation | Detail |
|---|---|
| **Stream timeouts** | Hobby plan hard-limits each function at **10 s**; stream resolution fans out to multiple scrapers and often takes 15–30 s.  Streams will time out.  Upgrade to Pro (60 s limit) or use Railway/Render/Docker instead. |
| **No persistent cache** | Vercel's filesystem is ephemeral.  `CACHE_DIR` must not be set; the addon falls back to in-memory caching (wiped on cold start). |
| **Cold starts** | Vyla and all in-memory caches re-initialise from scratch on each cold start. |

> [!TIP]
> Vercel works well for the `/configure` page and add-on installation.
> For reliable stream delivery, prefer a persistent host (Docker, Railway, Render, Fly.io).

## Install in Stremio

1. Open the configuration page of your instance, e.g. `http://127.0.0.1:51546/configure`.
2. Enable the languages and sources you want, optionally add a MediaFlow Proxy URL.
3. Press **Install in Stremio**. It follows a `stremio://` deep link, which opens the desktop client
   and installs the configured add-on automatically.

If Stremio does not open (some Stremio 5 builds on macOS drop `stremio://` links —
[stremio-bugs#2466](https://github.com/Stremio/stremio-bugs/issues/2466)), install it by hand: in the
desktop client go to **Addons → Add Addons**, paste the add-on URL shown under the button and press
**Install**. `127.0.0.1` is the one host Stremio accepts over HTTP (use `127.0.0.1`, not `localhost`);
every other host needs HTTPS or a tunnel. The copy box always shows the exact manifest URL, e.g.
`http://127.0.0.1:51546/<config>/manifest.json`.

To use the add-on from another device (phone, TV) put an HTTPS reverse proxy or tunnel in front of it and set
`PUBLIC_URL=https://your-host` — the page then advertises that origin.

Add the add-on to the same Stremio account on every device you want to use it on.

## Catalogs

| Catalog | Type | TMDB list |
| --- | --- | --- |
| Trending Movies | movie | `/trending/movie/week` |
| Popular Movies | movie | `/movie/popular` |
| Top Rated Movies | movie | `/movie/top_rated` |
| Trending Series | series | `/trending/tv/week` |
| Popular Series | series | `/tv/popular` |
| Top Rated Series | series | `/tv/top_rated` |
| Search Movies / Search Series | movie / series | `/search/movie`, `/search/tv` |

Catalog items use IMDb IDs, so Stremio's built-in Cinemeta add-on supplies the detail pages, seasons and episodes.
Streams are then requested from this add-on for those IDs.

Without `TMDB_ACCESS_TOKEN` the same eight catalogs are served from Cinemeta's public lists, which need no key:
`year` (New) backs Trending, `top` (Popular) backs Popular, `imdbRating` (Featured) backs Top Rated and search runs
against `top`. Setting the token switches every catalog to the TMDB lists above.

## Sources

Native sources: `4KHDHub`, `HDHub4u`, `VixSrc`, `VidSrc`, `RgShows`, `Kokoshka`, `CineHDPlus`, `Cuevana`, `HomeCine`,
`VerHdLink`, `Einschalten`, `KinoGer`, `MegaKino`, `MeineCloud`, `StreamKiste`, `Frembed`, `FrenchCloud`, `Movix`,
`Eurostreaming`, `MostraGuarda`.

Native extractors: `DoodStream`, `Dropload`, `Fastream`, `FileLions`, `FileMoon`, `Fsst`, `HubCloud`, `HubDrive`,
`KinoGer`, `LuluStream`, `Mixdrop`, `RgShows`, `SaveFiles`, `StreamEmbed`, `Streamtape`, `SuperVideo`, `Uqload`,
`Vidora`, `VidSrc`, `VixSrc`, `VOE`, `YouTube`.

`HDHub4u` needs no TMDB token: it resolves IMDb IDs directly and follows the site's current mirror automatically, because the
search index still returns links on domains that no longer resolve.

The Vyla pack adds the providers from `@vyla-entertainment/sdk`. Its defaults are `vidlink`, `vidzee`, `netmirror`,
`showbox` and `vidapi`; set `VYLA_PROVIDERS` to any comma separated list of keys the SDK reports, or
`VYLA_ENABLED=off` to disable the pack. It needs its own TMDB **API key (v3)** in `VYLA_TMDB_API_KEY`, not the read
token used by the rest of the addon.

Every enabled Vyla provider shows up on the configure page as its own `Disable source Vyla …` toggle, and the pack's
status line names the exact reason when it is off: `VYLA_TMDB_API_KEY is not set`, `VYLA_ENABLED=off`, the SDK could
not be loaded, or none of the configured providers is available. The add-on keeps serving every other source in that
case, and a provider that returns nothing is simply skipped.

## Configuration

All configuration is environment based. See [`.env.example`](.env.example) for the full list, including `PORT`,
`CACHE_DIR`, `MANIFEST_NAME`, `MANIFEST_ID`, `PUBLIC_URL`, `DISABLED_SOURCES`, `DISABLED_EXTRACTORS`, `PROXY_CONFIG`,
`FLARESOLVERR_ENDPOINT` and `CONFIGURATION_DESCRIPTION`.

Per-user options (languages, source toggles, resolution filters, MediaFlow Proxy) are set on the `/configure` page and
stored in the manifest URL.

## Known limitations

- HTTP streams are less reliable than Debrid: sites change domains, add anti-bot checks or rate limit IPs.
  Everything is cached, but individual sources will occasionally return nothing.
- Some hosters need a `Referer` header that Stremio's Android player drops for HLS playlists
  ([stremio-bugs#2389](https://github.com/Stremio/stremio-bugs/issues/2389)). The addon sends `proxyHeaders` anyway,
  and MediaFlow Proxy is the workaround.
- VOE, Mixdrop, Streamtape and friends often IP-lock streams, so they only work through MediaFlow Proxy or when the
  addon runs on the same network as the player.
- RgShows detects shared IPs and may block public instances.
- The Vyla pack's provider URLs are tokenised, so they are cached for one hour only.
- `VidSrc` moved to a token and captcha gated API, so it currently returns no streams. It stays wired up so a legacy
  mirror can be added without touching the extractor.
- `4KHDHub`, `VixSrc` and `RgShows` map IMDb to TMDB through the TMDB API and therefore need `TMDB_ACCESS_TOKEN`.
  `HDHub4u`, the language packs and the Cinemeta-backed catalogs work without it.
- The "Instant⚡" links on HDHub4u's mirror pages go through `hubcdn.wiki`, a redirector that hands out Google-hosted
  URLs which expire within minutes. They are left out of the results for now.

## Status

Checked against the built server with no `TMDB_ACCESS_TOKEN` set (2026-11-27):

| Request | Result |
| --- | --- |
| `GET /stream/movie/tt0111161.json` | 2 streams (HDHub4u via HubCloud FSL and PixelServer), both fetched with HTTP 206 and Matroska bytes |
| `GET /stream/series/tt0903747:1:1.json` | 3 episode streams, fetched with HTTP 206 and Matroska bytes |
| `GET /stream/movie/tt0167260.json` | 1 stream (PixelServer), fetched with HTTP 206 and Matroska bytes |
| `GET /manifest.json` | 200, id `org.nodebrid.addon`, 8 catalogs |
| `GET /catalog/movie/nodebrid-trending-movies.json` | `200`, 50 IMDb metas from Cinemeta (no token needed) |
| `GET /catalog/series/nodebrid-trending-series.json` | `200`, 50 IMDb metas from Cinemeta |
| `GET /catalog/movie/nodebrid-search-movies.json?search=shawshank` | `200`, IMDb metas for the query |

The same results reproduce from a fresh clone of `origin/main` (`npm ci && npm run build`, clean cache), with no
unhandled rejections or uncaught exceptions in the log.

Coverage is partial because of how the sites publish links: HDHub4u pages that only offer `hubcdn.wiki` downloads are
not usable yet, since that redirector's download API answers `403` behind Cloudflare. Of eight well-known movies
sampled (`tt0111161`, `tt0167260`, `tt0108052`, `tt0110912`, `tt0468569`, `tt0080684`, `tt1375666`, `tt0816692`),
two returned playable streams; the sampled series (`tt0903747`) resolved three episode links.

With a TMDB token the catalogs switch to TMDB's trending / popular / top rated lists, and `4KHDHub`, `VixSrc` and
`RgShows` become usable. Playing the returned URLs in Stremio additionally needs this host to be reachable by the
player.

## Legal

This project hosts **no media**. It only collects links that third-party websites publish publicly and hands them to
your player, the same way a search engine does. Running it is your responsibility: streaming copyrighted content
without permission may be illegal where you live, and running a public instance can make you liable for what your
users stream. Use it for content you are allowed to watch, keep it private, and respect the terms of the sites it
queries. Rights holders can contact the operators of those sites directly.

## License and credits

MIT, see [LICENSE.txt](LICENSE.txt), which keeps the original copyright notice of the project this fork is based on;
the upstream commit history is preserved in this repository. See [NOTICE](NOTICE) for the fork attribution and the
list of changes.

`@vyla-entertainment/sdk` is licensed **CC-BY-NC-4.0** (non-commercial). It is an optional dependency and is not
vendored here.
