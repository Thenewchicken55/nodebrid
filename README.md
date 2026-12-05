# NoDebrid

A self-hosted [Stremio](https://www.stremio.com/) add-on that finds direct HTTP/HLS streams from public streaming websites — **no Debrid account and no torrenting/P2P**.

### How it works

- **No torrenting:** There is no BitTorrent client or P2P swarm.
- **No downloading movies to your server:** When you click a title in Stremio, this server scrapes public streaming sites for embed links, extracts the direct `.mp4` / `.m3u8` URL, and hands that URL back to Stremio. Stremio's player streams the video directly from the hoster.

---

## Getting Started

### 1. Prerequisites

- **Node.js 22 or newer** (or Docker)
- *(Recommended)* A free **TMDB API Read Access Token** from <https://www.themoviedb.org/settings/api>
  - **Without a token:** Catalogs still work (via Cinemeta), and `HDHub4u` + language-specific sources still resolve streams.
  - **With a token:** Catalogs switch to TMDB lists and `4KHDHub`, `VixSrc`, and `RgShows` are unlocked.

### 2. Start the server

#### Option A: Run locally with Node.js

```shell
npm install
cp .env.example .env          # optional: add TMDB_ACCESS_TOKEN
npm run build
node --env-file=.env dist/index.js
```

For local development with auto-reload, run `npm run dev` instead.

#### Option B: Run with Docker

```shell
docker build -t nodebrid .
docker run --rm -p 51546:51546 --env-file .env --name nodebrid nodebrid
```

#### Option C: Deploy to Vercel (HTTPS out of the box)

The repo includes `vercel.json` so you can deploy and get an HTTPS URL (required by Stremio for non-local hosts):

```shell
npm i -g vercel
vercel deploy
```

In the Vercel dashboard (**Settings → Environment Variables**), add your variables from `.env.example` and set `PUBLIC_URL` to your `https://your-app.vercel.app` URL.

> [!WARNING]
> **Vercel Hobby plan has a 10-second function timeout.** Stream resolution fans out to multiple sites and often takes 15–30 seconds, so streams may time out on Hobby. For reliable stream playback, use Vercel Pro (60 s limit) or a persistent host like Docker, Railway, Render, or Fly.io. Do **not** set `CACHE_DIR` on Vercel (its filesystem is ephemeral; leave it unset to use in-memory caching).

---

### 3. Configure & Install in Stremio

1. Open the configuration page in your browser:
   - Local: `http://127.0.0.1:51546/configure` (check your terminal if you set a custom `PORT`)
   - Remote: `https://your-host/configure`
2. Select your **Languages** (this controls which regional/multi sources run), optional resolution filters, and optional **MediaFlow Proxy** URL.
3. Click **Install in Stremio**.

#### Troubleshooting Stremio installation

- **`Install in Stremio` button does nothing (macOS / Stremio 5):**
  Some Stremio 5 builds on macOS ignore `stremio://` deep links ([stremio-bugs#2466](https://github.com/Stremio/stremio-bugs/issues/2466)). Copy the manifest URL shown under the button on `/configure`, then in Stremio go to **Addons → Add Addons** (the puzzle icon), paste the URL, and click **Install**.
- **Stremio tries `https://127.0.0.1:<port>` and fails to connect:**
  The desktop client on macOS sometimes rewrites local URLs to `https://`, even though your local server only speaks `http://`. Paste the `http://` manifest URL manually into **Addons → Add Addons**, e.g.:
  ```text
  http://127.0.0.1:51546/%7B%22multi%22%3A%22on%22%7D/manifest.json
  ```
  Substitute your own `PORT` for `51546` if you changed it (`51546` is the default), and copy the
  exact manifest URL shown under the install button on `/configure` so your languages and options
  are included. Always use `127.0.0.1`, **not** `localhost` — `127.0.0.1` is the only host
  Stremio accepts over plain HTTP.
- **Using Stremio on your phone, TV, or Stremio Web:**
  Remote devices and the web app require **HTTPS**. Host the server behind an HTTPS reverse proxy or tunnel (or on Railway/Render/Fly.io/Vercel) and set `PUBLIC_URL=https://your-host` in `.env` so `/configure` generates the right install link. Install the add-on while signed into the same Stremio account across your devices.

---

### 4. Why do some titles show no streams?

Public streaming sites are less consistent than Debrid services. If a movie or episode returns no streams:

1. **Add `TMDB_ACCESS_TOKEN`:** Without it, `4KHDHub`, `VixSrc`, and `RgShows` cannot look up titles.
2. **Check your language selection on `/configure`:** Sources only run if at least one of their supported languages is enabled (e.g. `multi` for English/multi-language sources).
3. **Enable `Show Errors` on `/configure`:** Failed sources will appear as informational entries in Stremio so you can see whether a site timed out, returned 403/Cloudflare, or had no match.
4. **Enable `Include external URLs in results` on `/configure`:** Sources such as `VidSrc`, `VidLink`, `2Embed`, `MultiEmbed`, `VidKing`, and `VidFast` only return a player page, not a direct file. Without this option they are silently dropped; with it they appear as `⚠️ external` links that Stremio opens in a browser or web view.
5. **Enable the optional Vyla pack:** Set `VYLA_TMDB_API_KEY` (a TMDB **v3 API key**) to unlock 70+ extra providers from `@vyla-entertainment/sdk`.
6. **Cloudflare blocks:** Some sites block datacenter IPs or require a browser challenge; set `FLARESOLVERR_ENDPOINT` if you run FlareSolverr.

---

## Features

- **Direct HTTP/HLS playback** from 20 built-in site sources and 20+ file-hoster extractors (`4KHDHub`, `HDHub4u`, `VixSrc`, `HubCloud`, `FileMoon`, `Mixdrop`, `Streamtape`, `VOE`, …)
- **Optional Vyla provider pack** (`@vyla-entertainment/sdk`): 70+ provider keys (`vidlink`, `vidzee`, `netmirror`, `showbox`, `vidapi`, `kisskh`, …)
- **Catalogs & Search:** Trending, Popular, Top Rated, and Search for movies and series (TMDB with token, Cinemeta public fallback without token)
- Supports `tt…` (IMDb/Cinemeta) and `tmdb:…` IDs
- Per-source and per-extractor disable toggles, resolution filters, and error display
- `Referer` / `Origin` header injection and optional [MediaFlow Proxy](https://github.com/mhdzumair/mediaflow-proxy/) support for IP-locked hosters
- SQLite caching (or in-memory fallback), outbound proxy support, and FlareSolverr integration

## Catalogs

| Catalog | Type | TMDB list | Cinemeta fallback (no token) |
| --- | --- | --- | --- |
| Trending Movies | movie | `/trending/movie/week` | `year` (New) |
| Popular Movies | movie | `/movie/popular` | `top` (Popular) |
| Top Rated Movies | movie | `/movie/top_rated` | `imdbRating` (Featured) |
| Trending Series | series | `/trending/tv/week` | `year` (New) |
| Popular Series | series | `/tv/popular` | `top` (Popular) |
| Top Rated Series | series | `/tv/top_rated` | `imdbRating` (Featured) |
| Search Movies / Series | movie / series | `/search/movie`, `/search/tv` | `top` search |

## Sources & Extractors

- **Native sources:** `4KHDHub`, `HDHub4u`, `VixSrc`, `VidSrc`, `RgShows`, `Kokoshka`, `CineHDPlus`, `Cuevana`, `HomeCine`, `VerHdLink`, `Einschalten`, `KinoGer`, `MegaKino`, `MeineCloud`, `StreamKiste`, `Frembed`, `FrenchCloud`, `Movix`, `Eurostreaming`, `MostraGuarda`
- **Native extractors:** `DoodStream`, `Dropload`, `Fastream`, `FileLions`, `FileMoon`, `Fsst`, `HubCloud`, `HubDrive`, `KinoGer`, `LuluStream`, `Mixdrop`, `RgShows`, `SaveFiles`, `StreamEmbed`, `Streamtape`, `SuperVideo`, `Uqload`, `Vidora`, `VidSrc`, `VixSrc`, `VOE`, `YouTube`
- **Vyla pack (optional):** Set `VYLA_TMDB_API_KEY` (TMDB v3 API key) to enable `@vyla-entertainment/sdk` (defaults: `vidlink`, `vidzee`, `netmirror`, `showbox`, `vidapi`; customize via `VYLA_PROVIDERS` or disable with `VYLA_ENABLED=off`). Each enabled Vyla provider gets its own toggle on `/configure`.
- **Subtitles:** All playable streams can include SRT or WebVTT subtitles that are accessible without playback headers, even when Vyla streams are disabled. Tracks found by title or episode may not match the timing of every release. The title lookup runs alongside stream resolution; if streams are ready first, they can be returned before those tracks are available.

## Configuration

Server-wide options are set via environment variables — see [`.env.example`](.env.example) for the full list (`PORT`, `CACHE_DIR`, `PUBLIC_URL`, `TMDB_ACCESS_TOKEN`, `VYLA_TMDB_API_KEY`, `DISABLED_SOURCES`, `DISABLED_EXTRACTORS`, `PROXY_CONFIG`, `FLARESOLVERR_ENDPOINT`, `MANIFEST_NAME`, `MANIFEST_ID`, `CONFIGURATION_DESCRIPTION`).

Per-user options (languages, source toggles, resolution filters, MediaFlow Proxy) are configured on `/configure` and encoded directly into the manifest URL.

## Known limitations

- **Site reliability:** Public sites change domains, add anti-bot checks, or rate-limit IPs, so individual sources may occasionally return no streams.
- **Android HLS `Referer` bug:** Stremio's Android player drops `Referer` headers on HLS playlists ([stremio-bugs#2389](https://github.com/Stremio/stremio-bugs/issues/2389)); use MediaFlow Proxy as a workaround.
- **IP-locked hosters:** `VOE`, `Mixdrop`, `Streamtape`, and similar hosters lock stream URLs to the requesting IP. They require MediaFlow Proxy unless the add-on runs on the same network as your player.
- **`RgShows`:** Detects shared datacenter IPs and may block public cloud instances.
- **`VidSrc`:** Currently returns no streams upstream due to token/captcha gating.
- **HDHub4u `hubcdn.wiki` links:** "Instant⚡" mirror links expire within minutes behind Cloudflare and are omitted.
- **Vyla playback checks:** Before caching and listing Vyla links, the add-on checks the media URL and the first variant of HLS master playlists. A link that fails or times out is omitted. If your add-on host cannot reach media that your player can, set `VYLA_PLAYBACK_CHECK=off` to skip the checks. Vyla provider URLs are tokenized and cached for 1 hour.

## Legal

This project hosts **no media**. It only collects links that third-party websites publish publicly and hands them to your player, the same way a search engine does. Running it is your responsibility: streaming copyrighted content without permission may be illegal where you live, and running a public instance can make you liable for what your users stream. Use it for content you are allowed to watch, keep it private, and respect the terms of the sites it queries.

## License and credits

MIT — see [LICENSE.txt](LICENSE.txt) and [NOTICE](NOTICE) for upstream fork attribution and changes.

`@vyla-entertainment/sdk` is an optional dependency licensed **CC-BY-NC-4.0** (non-commercial) and is not vendored in this repository.
