# NoDebrid

A [Stremio](https://www.stremio.com/) add-on that streams movies and series **directly from public streaming websites**.
No Debrid account, no TorBox, no P2P: it scrapes the sites, resolves the file hosters and returns playable HTTP/HLS
URLs plus a browsable catalog.

It is a fork of [WebStreamr](https://github.com/webstreamr/webstreamr) (MIT), which already ships a solid scraping
core: 20 site sources, 20+ file-hoster extractors, caching, proxy support, fixtures and tests.

## Features

- **Direct HTTP/HLS playback** from streaming sites and file hosters (`vidlink`, `vidzee`, `vixsrc`, `vidsrc`,
  `4KHDHub`, `HubCloud`, `FileMoon`, `Mixdrop`, `Streamtape`, `VOE`, …)
- **Optional Vyla provider pack** (`@vyla-entertainment/sdk`): 70+ provider keys such as `netmirror`, `showbox`,
  `vidapi`, `vidbolt`, `kisskh`
- **Catalogs and search** powered by TMDB: Trending / Popular / Top Rated for movies and series, plus search inside
  Stremio's Discover page
- Works with `tt…` (Cinemeta) and `tmdb:…` IDs
- Per-source and per-extractor toggles, resolution filters, error display
- Referer/Origin header injection for CDNs that refuse direct playback
- SQLite caching, optional outbound proxies and FlareSolverr support
- Optional [MediaFlow Proxy](https://github.com/mhdzumair/mediaflow-proxy/) for hosters that lock streams to an IP

## Requirements

- Node.js **22 or newer** (Docker image uses Node 24)
- A free TMDB **API Read Access Token**: <https://www.themoviedb.org/settings/api>
  (no token means no titles, no catalogs and no streams, because every source lookup starts from a TMDB ID)

## Run locally

```shell
npm install
cp .env.example .env          # set TMDB_ACCESS_TOKEN
npm run build
node --env-file=.env dist/index.js
```

Then open <http://127.0.0.1:51546/configure>, pick your languages/sources and press **Install**.
The manifest URL is `http://127.0.0.1:51546/manifest.json`.

For development use `npm run dev` (nodemon + ts-node) with the same env file.

### Docker

```shell
docker build -t nodebrid .
docker run --rm -p 51546:51546 --env-file .env --name nodebrid nodebrid
```

## Install in Stremio

1. Open the configuration page of your instance, e.g. `http://127.0.0.1:51546/configure`.
2. Enable the languages and sources you want, optionally add a MediaFlow Proxy URL.
3. Click **Install**. The config is encoded into the manifest URL, so you can also paste
   `http://127.0.0.1:51546/<config>/manifest.json` into Stremio's add-on search.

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

## Configuration

All configuration is environment based. See [`.env.example`](.env.example) for the full list, including `PORT`,
`CACHE_DIR`, `MANIFEST_NAME`, `MANIFEST_ID`, `DISABLED_SOURCES`, `DISABLED_EXTRACTORS`, `PROXY_CONFIG`,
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
  `HDHub4u` and the language packs work without it.
- The "Instant⚡" links on HDHub4u's mirror pages go through `hubcdn.wiki`, a redirector that hands out Google-hosted
  URLs which expire within minutes. They are left out of the results for now.

## Status

Checked against the built server with no `TMDB_ACCESS_TOKEN` set (2026-11-27):

| Request | Result |
| --- | --- |
| `GET /stream/movie/tt0111161.json` | 2 streams (HDHub4u via HubCloud FSL and PixelServer), both fetched with HTTP 206 and Matroska bytes |
| `GET /stream/series/tt0903747:1:1.json` | 3 episode streams, fetched with HTTP 206 and Matroska bytes |
| `GET /stream/movie/tt0167260.json` | 1 stream (PixelServer), fetched with HTTP 206 and Matroska bytes |
| `GET /manifest.json` | 200 |
| `GET /catalog/movie/nodebrid-trending-movies.json` | `502 {"metas":[]}` without a token, server keeps running |

The same results reproduce from a fresh clone of `origin/main` (`npm ci && npm run build`, clean cache), with no
unhandled rejections or uncaught exceptions in the log.

Coverage is partial because of how the sites publish links: HDHub4u pages that only offer `hubcdn.wiki` downloads are
not usable yet, since that redirector's download API answers `403` behind Cloudflare. Of eight well-known movies
sampled (`tt0111161`, `tt0167260`, `tt0108052`, `tt0110912`, `tt0468569`, `tt0080684`, `tt1375666`, `tt0816692`),
two returned playable streams; the sampled series (`tt0903747`) resolved three episode links.

Catalog content and the TMDB-backed sources need a TMDB token. Playing the returned URLs in Stremio additionally needs
this host to be reachable by the player.

## Legal

This project hosts **no media**. It only collects links that third-party websites publish publicly and hands them to
your player, the same way a search engine does. Running it is your responsibility: streaming copyrighted content
without permission may be illegal where you live, and running a public instance can make you liable for what your
users stream. Use it for content you are allowed to watch, keep it private, and respect the terms of the sites it
queries. Rights holders can contact the operators of those sites directly.

## License and credits

MIT, see [LICENSE.txt](LICENSE.txt). Forked from [WebStreamr](https://github.com/webstreamr/webstreamr), Copyright
(c) 2025 WebStreamr; the upstream commit history is preserved in this repository. See [NOTICE](NOTICE) for details.

`@vyla-entertainment/sdk` is licensed **CC-BY-NC-4.0** (non-commercial). It is an optional dependency and is not
vendored here.
