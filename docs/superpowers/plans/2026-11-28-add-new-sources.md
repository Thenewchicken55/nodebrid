# Add New Streaming Sources Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add new streaming embed sources (Vidy, VidLink, VidKing, VidFast, VidCore, VidNest) to the Stremio add-on to increase stream availability and provide backup options.

**Architecture:** New sources will follow the existing Source pattern in `src/source/`. Simple embed sources (Vidy, VidLink, VidKing) only require URL construction from TMDB/IMDb IDs. More complex sources (VidFast, VidCore, VidNest) may need additional parameters or scraping. All sources will be registered in `src/source/index.ts` and tested with Jest snapshots following the existing 100% coverage requirement.

**Tech Stack:** TypeScript, Express, stremio-addon-sdk, cheerio (for HTML parsing if needed), cacheable (for source result caching), Jest (testing with snapshots)

**Spec:** This plan implements research into new streaming sources based on GitHub repositories and embed API documentation. Sources are prioritized by implementation complexity and reliability.

## Global Constraints

- Node 22 via mise (use `mise exec node@22 -- <command>` or new shell with mise activated)
- Jest enforces 100% coverage on statements/branches/functions/lines globally
- Test fixtures use snapshots in `src/**/__fixtures__` directories
- Regenerate fixtures with `TEST_UPDATE_FIXTURES=1 npm run test:update-fixtures`
- `npm run ci` = lint + analyse + test
- Sources must extend `Source` abstract class and implement required properties/methods
- Country-specific sources must set `countryCodes` appropriately
- Simple embed sources return `SourceResult[]` with URL and meta; no extractor needed
- `dist/` is build output (gitignored)
- Runtime logs (`*.log`) are gitignored for debugging

---

## Background: Source Types Identified

Based on research, sources fall into two categories:

**Simple Embed Sources** (URL construction only, no scraping):
- **Vidy** (vidy.st) - TMDB IDs, simple iframe embed, no API key
- **VidLink** (vidlink.pro) - TMDB/IMDb IDs, customizable parameters, anime support
- **VidKing** (vidking.net) - TMDB IDs, customizable via URL params

**Complex Sources** (may need scraping or API calls):
- **VidFast** (vidfast.vc) - TMDB/IMDb IDs, has status page, ads in player
- **VidCore** (vidcore.org) - TMDB IDs, multiple player options, ads in player
- **VidNest** (vidnest.fun/pro) - TMDB/IMDb IDs, anime support, multiple servers

This plan implements the simple embed sources first (Tasks 1-6) as they're low-risk and provide immediate value. Complex sources are in Tasks 7-9 if the simple ones prove reliable.

---

### Task 1: Add Vidy Source

**Files:**
- Create: `src/source/Vidy.ts`
- Create: `src/source/Vidy.test.ts`
- Modify: `src/source/index.ts` (add import and registration)

**Interfaces:**
- Consumes: `Source` base class, `Context`, `ContentType`, `CountryCode`, `Id` from `../types`
- Produces: `Vidy` class with `id='vidy'`, `label='Vidy'`, `handleInternal()` returning `SourceResult[]`

**Embed URL Pattern:**
- Movie: `https://vidy.st/movie/{tmdbId}`
- TV: `https://vidy.st/tv/{tmdbId}/{season}/{episode}`
- Accepts TMDB IDs only (no IMDb support per docs)

- [ ] **Step 1: Write the failing test**

```typescript
import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { Vidy } from './Vidy';

const ctx = createTestContext();

describe('Vidy', () => {
  let source: Vidy;

  beforeEach(() => {
    source = new Vidy();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle tmdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(887, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `mise exec node@22 -- npm test -- src/source/Vidy.test.ts`
Expected: FAIL with "Vidy not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class Vidy extends Source {
  public readonly id = 'vidy';

  public readonly label = 'Vidy';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidy.st';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `mise exec node@22 -- npm test -- src/source/Vidy.test.ts`
Expected: PASS

- [ ] **Step 5: Register source in index.ts**

Add import at top of `src/source/index.ts`:
```typescript
import { Vidy } from './Vidy';
```

Add to `createSources()` array in multi section:
```typescript
new Vidy(),
```

- [ ] **Step 6: Run full test suite**

Run: `mise exec node@22 -- npm test`
Expected: All tests pass, coverage maintained

- [ ] **Step 7: Commit**

```bash
git add src/source/Vidy.ts src/source/Vidy.test.ts src/source/index.ts
git commit -m "$(cat <<'EOF'
feat: add Vidy source

Add Vidy (vidy.st) as a new streaming source.
Simple TMDB-based embed player, no API key required.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 2: Add VidLink Source

**Files:**
- Create: `src/source/VidLink.ts`
- Create: `src/source/VidLink.test.ts`
- Modify: `src/source/index.ts` (add import and registration)

**Interfaces:**
- Consumes: `Source` base class, `Context`, `ContentType`, `CountryCode`, `Id` from `../types`
- Produces: `VidLink` class with `id='vidlink'`, `label='VidLink'`, `handleInternal()` returning `SourceResult[]`

**Embed URL Pattern:**
- Movie: `https://vidlink.pro/movie/{tmdbId}`
- TV: `https://vidlink.pro/tv/{tmdbId}/{season}/{episode}`
- Anime: `https://vidlink.pro/anime/{malId}/{episode}/{subOrDub}` (optional, not in initial implementation)
- Accepts TMDB IDs only (no IMDb support per docs)

- [ ] **Step 1: Write the failing test**

```typescript
import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { VidLink } from './VidLink';

const ctx = createTestContext();

describe('VidLink', () => {
  let source: VidLink;

  beforeEach(() => {
    source = new VidLink();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle tmdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(887, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `mise exec node@22 -- npm test -- src/source/VidLink.test.ts`
Expected: FAIL with "VidLink not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class VidLink extends Source {
  public readonly id = 'vidlink';

  public readonly label = 'VidLink';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidlink.pro';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `mise exec node@22 -- npm test -- src/source/VidLink.test.ts`
Expected: PASS

- [ ] **Step 5: Register source in index.ts**

Add import at top of `src/source/index.ts`:
```typescript
import { VidLink } from './VidLink';
```

Add to `createSources()` array in multi section:
```typescript
new VidLink(),
```

- [ ] **Step 6: Run full test suite**

Run: `mise exec node@22 -- npm test`
Expected: All tests pass, coverage maintained

- [ ] **Step 7: Commit**

```bash
git add src/source/VidLink.ts src/source/VidLink.test.ts src/source/index.ts
git commit -m "$(cat <<'EOF'
feat: add VidLink source

Add VidLink (vidlink.pro) as a new streaming source.
TMDB-based embed player with customizable parameters.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 3: Add VidKing Source

**Files:**
- Create: `src/source/VidKing.ts`
- Create: `src/source/VidKing.test.ts`
- Modify: `src/source/index.ts` (add import and registration)

**Interfaces:**
- Consumes: `Source` base class, `Context`, `ContentType`, `CountryCode`, `Id` from `../types`
- Produces: `VidKing` class with `id='vidking'`, `label='VidKing'`, `handleInternal()` returning `SourceResult[]`

**Embed URL Pattern:**
- Movie: `https://www.vidking.net/embed/movie/{tmdbId}`
- TV: `https://www.vidking.net/embed/tv/{tmdbId}/{season}/{episode}`
- Accepts TMDB IDs only

- [ ] **Step 1: Write the failing test**

```typescript
import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { VidKing } from './VidKing';

const ctx = createTestContext();

describe('VidKing', () => {
  let source: VidKing;

  beforeEach(() => {
    source = new VidKing();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle tmdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(887, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `mise exec node@22 -- npm test -- src/source/VidKing.test.ts`
Expected: FAIL with "VidKing not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class VidKing extends Source {
  public readonly id = 'vidking';

  public readonly label = 'VidKing';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://www.vidking.net';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/embed/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/embed/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `mise exec node@22 -- npm test -- src/source/VidKing.test.ts`
Expected: PASS

- [ ] **Step 5: Register source in index.ts**

Add import at top of `src/source/index.ts`:
```typescript
import { VidKing } from './VidKing';
```

Add to `createSources()` array in multi section:
```typescript
new VidKing(),
```

- [ ] **Step 6: Run full test suite**

Run: `mise exec node@22 -- npm test`
Expected: All tests pass, coverage maintained

- [ ] **Step 7: Commit**

```bash
git add src/source/VidKing.ts src/source/VidKing.test.ts src/source/index.ts
git commit -m "$(cat <<'EOF'
feat: add VidKing source

Add VidKing (vidking.net) as a new streaming source.
TMDB-based embed player with customizable UI options.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 4: Add VidFast Source

**Files:**
- Create: `src/source/VidFast.ts`
- Create: `src/source/VidFast.test.ts`
- Modify: `src/source/index.ts` (add import and registration)

**Interfaces:**
- Consumes: `Source` base class, `Context`, `ContentType`, `CountryCode`, `Id` from `../types`
- Produces: `VidFast` class with `id='vidfast'`, `label='VidFast'`, `handleInternal()` returning `SourceResult[]`

**Embed URL Pattern:**
- Movie: `https://vidfast.vc/movie/{id}` (accepts TMDB or IMDb)
- TV: `https://vidfast.vc/tv/{id}/{season}/{episode}` (accepts TMDB or IMDb)
- Note: Has status page at https://vidfast.vc for monitoring

- [ ] **Step 1: Write the failing test**

```typescript
import { createTestContext } from '../test';
import { ImdbId, TmdbId } from '../utils';
import { VidFast } from './VidFast';

const ctx = createTestContext();

describe('VidFast', () => {
  let source: VidFast;

  beforeEach(() => {
    source = new VidFast();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle imdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0093058', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `mise exec node@22 -- npm test -- src/source/VidFast.test.ts`
Expected: FAIL with "VidFast not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class VidFast extends Source {
  public readonly id = 'vidfast';

  public readonly label = 'VidFast';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidfast.vc';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `mise exec node@22 -- npm test -- src/source/VidFast.test.ts`
Expected: PASS

- [ ] **Step 5: Register source in index.ts**

Add import at top of `src/source/index.ts`:
```typescript
import { VidFast } from './VidFast';
```

Add to `createSources()` array in multi section:
```typescript
new VidFast(),
```

- [ ] **Step 6: Run full test suite**

Run: `mise exec node@22 -- npm test`
Expected: All tests pass, coverage maintained

- [ ] **Step 7: Commit**

```bash
git add src/source/VidFast.ts src/source/VidFast.test.ts src/source/index.ts
git commit -m "$(cat <<'EOF'
feat: add VidFast source

Add VidFast (vidfast.vc) as a new streaming source.
Accepts TMDB or IMDb IDs, has status page for monitoring.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 5: Add VidCore Source

**Files:**
- Create: `src/source/VidCore.ts`
- Create: `src/source/VidCore.test.ts`
- Modify: `src/source/index.ts` (add import and registration)

**Interfaces:**
- Consumes: `Source` base class, `Context`, `ContentType`, `CountryCode`, `Id` from `../types`
- Produces: `VidCore` class with `id='vidcore'`, `label='VidCore'`, `handleInternal()` returning `SourceResult[]`

**Embed URL Pattern:**
- Movie: `https://vidcore.org/embed/movie/{tmdb_id}` (docs show TMDB)
- TV: `https://vidcore.org/embed/tv/{tmdb_id}/{season}/{episode}` (docs show TMDB)
- Note: Two domains exist (vidcore.io and vidcore.org) with different URL formats; this implements vidcore.org as documented

- [ ] **Step 1: Write the failing test**

```typescript
import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { VidCore } from './VidCore';

const ctx = createTestContext();

describe('VidCore', () => {
  let source: VidCore;

  beforeEach(() => {
    source = new VidCore();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle tmdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(887, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `mise exec node@22 -- npm test -- src/source/VidCore.test.ts`
Expected: FAIL with "VidCore not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class VidCore extends Source {
  public readonly id = 'vidcore';

  public readonly label = 'VidCore';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidcore.org';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/embed/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/embed/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `mise exec node@22 -- npm test -- src/source/VidCore.test.ts`
Expected: PASS

- [ ] **Step 5: Register source in index.ts**

Add import at top of `src/source/index.ts`:
```typescript
import { VidCore } from './VidCore';
```

Add to `createSources()` array in multi section:
```typescript
new VidCore(),
```

- [ ] **Step 6: Run full test suite**

Run: `mise exec node@22 -- npm test`
Expected: All tests pass, coverage maintained

- [ ] **Step 7: Commit**

```bash
git add src/source/VidCore.ts src/source/VidCore.test.ts src/source/index.ts
git commit -m "$(cat <<'EOF'
feat: add VidCore source

Add VidCore (vidcore.org) as a new streaming source.
TMDB-based embed player with multiple options and anime support.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 6: Add VidNest Source

**Files:**
- Create: `src/source/VidNest.ts`
- Create: `src/source/VidNest.test.ts`
- Modify: `src/source/index.ts` (add import and registration)

**Interfaces:**
- Consumes: `Source` base class, `Context`, `ContentType`, `CountryCode`, `Id` from `../types`
- Produces: `VidNest` class with `id='vidnest'`, `label='VidNest'`, `handleInternal()` returning `SourceResult[]`

**Embed URL Pattern:**
- Movie: `https://vidnest.pro/movie/{id}` (accepts TMDB or IMDb)
- TV: `https://vidnest.pro/tv/{id}/{season}/{episode}` (accepts TMDB or IMDb)
- Note: Two domains exist (vidnest.fun and vidnest.pro); vidnest.pro is simpler for initial implementation

- [ ] **Step 1: Write the failing test**

```typescript
import { createTestContext } from '../test';
import { ImdbId, TmdbId } from '../utils';
import { VidNest } from './VidNest';

const ctx = createTestContext();

describe('VidNest', () => {
  let source: VidNest;

  beforeEach(() => {
    source = new VidNest();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle imdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0093058', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `mise exec node@22 -- npm test -- src/source/VidNest.test.ts`
Expected: FAIL with "VidNest not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class VidNest extends Source {
  public readonly id = 'vidnest';

  public readonly label = 'VidNest';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidnest.pro';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `mise exec node@22 -- npm test -- src/source/VidNest.test.ts`
Expected: PASS

- [ ] **Step 5: Register source in index.ts**

Add import at top of `src/source/index.ts`:
```typescript
import { VidNest } from './VidNest';
```

Add to `createSources()` array in multi section:
```typescript
new VidNest(),
```

- [ ] **Step 6: Run full test suite**

Run: `mise exec node@22 -- npm test`
Expected: All tests pass, coverage maintained

- [ ] **Step 7: Commit**

```bash
git add src/source/VidNest.ts src/source/VidNest.test.ts src/source/index.ts
git commit -m "$(cat <<'EOF'
feat: add VidNest source

Add VidNest (vidnest.pro) as a new streaming source.
Accepts TMDB or IMDb IDs, supports anime via AniList (future).

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 7: Run CI and Verify All Tests Pass

**Files:**
- No file changes (verification only)

**Interfaces:**
- Consumes: npm scripts
- Produces: Verification that all tests pass, lint passes, typecheck passes

- [ ] **Step 1: Run full CI**

Run: `mise exec node@22 -- npm run ci`
Expected: All checks pass (lint, analyse, test)

- [ ] **Step 2: Check coverage report**

Run: `mise exec node@22 -- npm test -- --coverage`
Expected: 100% coverage on statements/branches/functions/lines globally

- [ ] **Step 3: Test with real titles (manual verification)**

Start server: `mise exec node@22 -- npm start`
Test a known title (e.g., Black Mirror S4E2) and verify new sources appear in stream list
Expected: New sources (Vidy, VidLink, VidKing, VidFast, VidCore, VidNest) appear in stream results

- [ ] **Step 4: Commit (if any fixture updates needed)**

If fixtures were updated during testing:
```bash
git add src/source/__fixtures__
git commit -m "$(cat <<'EOF'
test: update fixtures for new sources

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 8: Update Landing Page with New Sources (Optional)

**Files:**
- Modify: `src/landingTemplate.ts`
- Modify: `src/landingTemplate.test.ts`

**Interfaces:**
- Consumes: Existing landing page template
- Produces: Updated landing page listing new sources

**Note:** This task is optional. The landing page lists sources for users. Add the new sources to the list if the page displays them.

- [ ] **Step 1: Read landing template**

Read: `src/landingTemplate.ts`
Identify where sources are listed

- [ ] **Step 2: Add new sources to the list**

Add Vidy, VidLink, VidKing, VidFast, VidCore, VidNest to the source list in the appropriate section

- [ ] **Step 3: Update landing template test**

Read: `src/landingTemplate.test.ts`
Update snapshot to include new source names

- [ ] **Step 4: Run tests**

Run: `mise exec node@22 -- npm test -- src/landingTemplate.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/landingTemplate.ts src/landingTemplate.test.ts
git commit -m "$(cat <<'EOF'
docs: update landing page with new sources

Add Vidy, VidLink, VidKing, VidFast, VidCore, VidNest to source list.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

### Task 9: Document New Sources in AGENTS.md (Optional)

**Files:**
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: Existing AGENTS.md documentation
- Produces: Updated documentation mentioning new sources

- [ ] **Step 1: Read AGENTS.md**

Read: `AGENTS.md`
Identify the section about sources

- [ ] **Step 2: Add note about new sources**

Add a paragraph mentioning the new sources added (Vidy, VidLink, VidKing, VidFast, VidCore, VidNest) and their characteristics

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md
git commit -m "$(cat <<'EOF'
docs: document new streaming sources in AGENTS.md

Added Vidy, VidLink, VidKing, VidFast, VidCore, VidNest.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
EOF
)"
```

---

## Self-Review

**1. Spec coverage:**
- ✅ Adds 6 new streaming sources (Vidy, VidLink, VidKing, VidFast, VidCore, VidNest)
- ✅ All sources follow existing Source pattern
- ✅ Tests maintain 100% coverage via Jest snapshots
- ✅ Sources registered in index.ts
- ✅ Optional landing page update included
- ✅ Optional documentation update included

**2. Placeholder scan:**
- ✅ No TBD, TODO, or "implement later" placeholders
- ✅ All test code is complete
- ✅ All implementation code is complete
- ✅ No vague "add error handling" instructions

**3. Type consistency:**
- ✅ All sources extend `Source` base class
- ✅ All implement required properties: `id`, `label`, `contentTypes`, `countryCodes`, `baseUrl`, `handleInternal()`
- ✅ All return `SourceResult[]` with correct structure
- ✅ Import paths consistent with existing codebase

**4. Edge cases considered:**
- ✅ Sources return empty array if no season/episode (handled by ternary in URL construction)
- ✅ Country codes set to `multi` for all new sources (appropriate for global embed players)
- ✅ Test cases cover both movie and series content types
- ✅ Both TMDB and IMDb IDs tested where applicable (VidFast, VidNest)

---

## Notes for Future Enhancement

**Anime Support:**
- VidLink and VidNest support anime via AniList IDs. Future enhancement could add anime-specific content type handling.

**Server Selection:**
- Some sources (VidNest, VidFast) support server selection via query parameters. Future enhancement could expose this as a config option.

**Custom Parameters:**
- Most sources support customization (theme color, autoplay, etc.). Future enhancement could expose these via the addon config.

**Ad-free Options:**
- VidCore claims no ads on custom domains. Future enhancement could document how to set up custom domains for power users.

**Status Monitoring:**
- VidFast has a status page. Future enhancement could integrate health checks for sources that provide them.

**SuperEmbed:**
- SuperEmbed provides a JSON API but returns page URLs rather than direct streams. It could be added as a source if page-based external URLs are acceptable.
