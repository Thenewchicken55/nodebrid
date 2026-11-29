# Agent notes for nodebrid (stremio-stream)

Stremio add-on (Node/TypeScript, Express) that resolves streams from public streaming websites.
No Debrid service, no P2P. Self-hosted; the `/configure` page is the landing/install UI.

## Environment quirks (important)

- **macOS 13 (Ventura) + Homebrew: no bottles, everything compiles from source.** Homebrew only ships
  prebuilt bottles for recent macOS releases; Ventura builds everything from source (rust, python, etc.),
  which takes hours and often fails. For this repo, do NOT rely on brew's node.
- **Use mise for Node:** Node 22 is installed via mise (`~/.local/bin/mise`). Run commands as
  `mise exec node@22 -- <command>` or open a new shell (mise is activated in `~/.zshrc`) and use
  `node`/`npm` directly. The tarball at `~/.local/node22` was removed in favor of mise.
- **`bun` (1.4.x) works for `bun run build`** but NOT for `npm test`: jest needs the real
  Node runtime because `sqlite3` is a native module.
- `npm run ci` = lint + analyse + test. `npm run analyse` is `tsc --noEmit`.
- Jest enforces **100% coverage** on statements/branches/functions/lines globally — any new
  code path needs a test or CI fails. Snapshots are used heavily; fixture HTML lives in
  `src/**/__fixtures__` and is regenerated with `TEST_UPDATE_FIXTURES=1 npm run test:update-fixtures`.
- `dist/` is build output (gitignored). Runtime logs (`*.log`, e.g. `.server.log`,
  `.audit-server.log`) are gitignored — check them when debugging live client issues.

## Stremio protocol quirks (learned the hard way)

- The add-on config travels as a **URL-encoded JSON path segment**:
  `/{encodeURIComponent(JSON.stringify(config))}/manifest.json` and the same prefix on
  `/stream/...` and `/catalog/...`. Always parse it via `parseConfigParam` in
  `src/utils/config.ts` — some clients re-encode or mangle the segment, and a bare
  `JSON.parse` 500s the whole request (this caused empty stream lists in the desktop client).
- `stremio://` deep links open the **desktop client** and carry the manifest URL inside.
  The web app resolves `stremio://` as HTTPS, so plain-HTTP installs can't use it there.
  Stremio 5 on macOS has dropped `stremio://` links entirely
  (stremio-bugs#2466) — the paste-into-**Addons → Add Addons** path is the fallback.
- Stremio only accepts **http:// for 127.0.0.1/localhost**; every other host needs HTTPS.
  `PUBLIC_URL` env var overrides the origin advertised on `/configure`.
- Stream `behaviorHints.notWebReady: true` means "won't play in a browser" — the desktop
  client (mpv) still plays it. Set it for non-mp4 formats, streams needing `proxyHeaders`
  (Referer), and releases whose filename advertises DD/DTS-family audio (browsers decode
  no sound from AC3/E-AC3/DTS/TrueHD — this was the "video plays, no sound" bug).
- Sources are flaky by nature: dead hosters, Cloudflare, rotating domains. Source-level
  errors only surface as streams when the user enables `showErrors` in the config.

## Architecture map

- `src/index.ts` — Express app, middleware order matters (404 and error handlers are last).
- `src/controller/` — `StreamController` (`/stream/:type/:id.json`), `CatalogController`,
  `ManifestController`, `ConfigureController` (`/configure` landing page), `ExtractController`.
- `src/source/` — one class per streaming site (`Source` base in `Source.ts`, `createSources`
  in `index.ts`). Sources find page URLs; `src/extractor/` turns those into direct file URLs.
- `src/utils/StreamResolver.ts` — fans out to sources+extractors, sorts/dedupes results,
  builds the final `Stream[]` (name/title/behaviorHints). This is where stream metadata
  decisions (notWebReady, codec hints, sorting) live.
- `src/source/Vyla.ts` — optional ESM-only provider pack loaded async at boot; needs
  `VYLA_TMDB_API_KEY`. Status surfaces on the configure page via `getVylaStatus()`.
- Multi-region embed sources (no scraping needed): VidSrc, VixSrc, Vidy, VidLink, VidKing,
  VidFast, VidCore, VidNest. These construct simple iframe URLs from TMDB/IMDb IDs.
- Config keys: country codes (`en`, `hi`, `multi`, …) gate sources by `source.countryCodes`;
  `disableSource_<id>`, `disableExtractor_<id>`, `excludeResolution_<r>`, `showErrors`,
  `includeExternalUrls`, `mediaFlowProxyUrl/Password`. Defaults come from `getDefaultConfig()`.
- Catalogs come from Cinemeta (`v3-cinemeta.strem.io`) unless `TMDB_ACCESS_TOKEN` (v4 read
  token) is set, in which case TMDB lists + `find` for IMDb ids are used.

## Working style notes

- Keep the 100% coverage bar: prefer extracting small pure helpers (like `parseConfigParam`,
  `hasBrowserUnsafeAudio`) that are trivially testable.
- The landing page is a single self-contained HTML string in `src/landingTemplate.ts`
  (inline CSS/JS, no build step) — its tests in `src/landingTemplate.test.ts` assert on
  literal strings, so update them when copy changes.

## Deployment notes

- **`vercel.json` ships in the repo** — `vercel deploy` builds TypeScript via `@vercel/node`
  and serves the Express app as a serverless function. Good for the configure page and
  manifest (HTTPS required for Stremio on non-localhost hosts). Do NOT set `CACHE_DIR` on
  Vercel (filesystem is read-only/ephemeral; the addon falls back to in-memory cache).
- **Stream timeouts on Vercel Hobby**: the 10 s function limit is too short for stream
  resolution (fans out to multiple scrapers). Pro plan raises this to 60 s. For production
  streams use a persistent host: Docker (Dockerfile in repo), Railway, Render, or Fly.io.
- **`src/index.ts` exports `default addon`** and guards `app.listen()` behind
  `if (!process.env['VERCEL'])` so the same file works both standalone and serverless.
  `src/index.ts` and `src/landingTemplate.ts` are excluded from Jest coverage collection
  (see `jest.config.ts`) so changes to these files don't break the coverage gate.
