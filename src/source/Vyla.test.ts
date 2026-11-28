import { ContentType } from 'stremio-addon-sdk';
import winston from 'winston';
import { ExtractorRegistry } from '../extractor';
import { createTestContext } from '../test';
import { Format } from '../types';
import { FetcherMock, StreamResolver } from '../utils';
import { TmdbId } from '../utils/id';
import { checkSubtitle, checkVylaPlayback } from '../utils/MediaProbe';
import {
  createVylaPack,
  createVylaSources,
  DEFAULT_VYLA_PROVIDERS,
  getVylaStatus,
  setVylaStatus,
  Vyla,
  VylaClient,
  VylaProvider,
  VylaSdkLoader,
  VylaStream,
} from './Vyla';
jest.mock('../utils/MediaProbe');

const ctx = createTestContext();
const fetcher = new FetcherMock('/dev/null');

const PROVIDERS: VylaProvider[] = [
  { key: 'vidlink', label: 'Vidlink' },
  { key: 'vidzee', label: 'VidZee' },
  { key: 'disabled-one', label: 'Disabled', disabled: true },
];

class MockVylaClient implements VylaClient {
  public readonly responses: (VylaStream | { allUrls: VylaStream[] } | null)[] = [];

  public readonly requestedProviders: VylaProvider[];

  public constructor(requestedProviders: VylaProvider[] = PROVIDERS) {
    this.requestedProviders = requestedProviders;
  }

  public getSources(): VylaProvider[] {
    return this.requestedProviders;
  }

  public async getStream(): Promise<VylaStream | { allUrls: VylaStream[] } | null> {
    return this.responses.shift() ?? null;
  }
}

const createSource = (client: VylaClient, provider: VylaProvider = PROVIDERS[0] as VylaProvider): Vyla =>
  new Vyla(fetcher, client, provider);

const fakeSdkLoader = (providers: VylaProvider[] = PROVIDERS): { loadSdk: VylaSdkLoader; constructedWith: { tmdbApiKey: string }[] } => {
  const constructedWith: { tmdbApiKey: string }[] = [];

  const loadSdk: VylaSdkLoader = async () => ({
    default: class {
      public constructor(options: { tmdbApiKey: string }) {
        constructedWith.push(options);
      }

      public getSources(): VylaProvider[] {
        return providers;
      }

      public async getStream(): Promise<VylaStream | null> {
        return null;
      }
    },
  });

  return { loadSdk, constructedWith };
};

const VYLA_ENV_KEYS = ['VYLA_TMDB_API_KEY', 'VYLA_ENABLED', 'VYLA_PROVIDERS', 'VYLA_PLAYBACK_CHECK'] as const;

const withVylaEnv = (overrides: Partial<Record<typeof VYLA_ENV_KEYS[number], string | undefined>>): void => {
  VYLA_ENV_KEYS.forEach((key) => {
    const value = overrides[key];
    if (value === undefined) {
      Reflect.deleteProperty(process.env, key);
    } else {
      process.env[key] = value;
    }
  });
};

describe('Vyla', () => {
  const playbackCheck = jest.mocked(checkVylaPlayback);

  beforeEach(() => {
    playbackCheck.mockImplementation(async (_url, format) => format);
  });

  afterEach(() => withVylaEnv({}));

  test('returns HLS stream with quality and playback headers', async () => {
    const client = new MockVylaClient();
    client.responses.push({ url: 'https://cdn.example.com/master.m3u8', quality: '1080p', type: 'hls', headers: { Referer: 'https://vidlink.pro/' } });

    const streams = await createSource(client).handle(ctx, 'movie', new TmdbId(155, undefined, undefined));

    expect(streams).toMatchSnapshot();
    expect(streams[0]?.resolved?.format).toBe('hls');
  });

  test('returns MP4 stream without extra hints', async () => {
    const client = new MockVylaClient();
    client.responses.push({ url: 'https://cdn.example.com/movie.mp4', quality: 'auto', type: 'mp4' });

    const streams = await createSource(client).handle(ctx, 'movie', new TmdbId(156, undefined, undefined));

    expect(streams).toMatchSnapshot();
    expect(streams[0]?.resolved?.format).toBe('mp4');
  });

  test('returns every URL of a multi URL provider', async () => {
    const client = new MockVylaClient();
    client.responses.push({
      allUrls: [
        { url: 'https://cdn.example.com/720p.m3u8', quality: '720p', type: 'hls' },
        { url: 'https://cdn.example.com/master.m3u8', type: 'hls' },
      ],
    });

    const streams = await createSource(client).handle(ctx, 'series', new TmdbId(1399, 1, 1));

    expect(streams).toMatchSnapshot();
    expect(streams).toHaveLength(2);
  });

  test('returns no streams if the provider has nothing', async () => {
    const client = new MockVylaClient();
    client.responses.push(null);

    const streams = await createSource(client).handle(ctx, 'movie', new TmdbId(157, undefined, undefined));

    expect(streams).toStrictEqual([]);
  });

  test('queries the provider with the TMDB id, season and episode', async () => {
    const client = new MockVylaClient();
    const getStream = jest.spyOn(client, 'getStream').mockResolvedValue({ url: 'https://cdn.example.com/master.m3u8', quality: '1080p', type: 'hls' });

    await createSource(client).handle(ctx, 'series', new TmdbId(1399, 2, 3));

    expect(getStream).toHaveBeenCalledWith('vidlink', '1399', 2, 3, undefined);
  });

  test('checks candidates concurrently, publishes only working URLs, and retains the server label in the title', async () => {
    const client = new MockVylaClient();
    client.responses.push({ allUrls: [
      { url: 'https://cdn.example.com/blocked.m3u8' },
      { url: 'https://cdn.example.com/working.mp4', server: '  Server B  ', headers: { Referer: 'https://example.com/' } },
      { url: 'not a URL' },
      { url: 'https://cdn.example.com/slow.mp4' },
    ] });

    const { promise, resolve } = Promise.withResolvers<undefined>();
    const bothStarted = Promise.withResolvers<undefined>();
    playbackCheck.mockReturnValueOnce(promise).mockImplementationOnce(async () => {
      bothStarted.resolve(undefined);
      return Format.mp4;
    }).mockRejectedValueOnce(new Error('request exceeded deadline'));

    const logger = winston.createLogger({ silent: true });
    const resolver = new StreamResolver(logger, new ExtractorRegistry(logger, []));
    const pending = resolver.resolve(ctx, [createSource(client)], 'movie', new TmdbId(301, undefined, undefined));
    await bothStarted.promise;
    resolve(undefined);

    const { streams } = await pending;
    expect(playbackCheck).toHaveBeenNthCalledWith(1, new URL('https://cdn.example.com/blocked.m3u8'), Format.hls, undefined);
    expect(playbackCheck).toHaveBeenNthCalledWith(2, new URL('https://cdn.example.com/working.mp4'), Format.mp4, { Referer: 'https://example.com/' });
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({ url: 'https://cdn.example.com/working.mp4', title: '🔗 Server B from Vyla Vidlink' });
  });

  test('does not cache a playback failure when no candidates pass', async () => {
    const client = new MockVylaClient();
    const candidate = { url: 'https://cdn.example.com/recovered.mp4' };
    client.responses.push(candidate, candidate);
    playbackCheck.mockResolvedValueOnce(undefined);
    const source = createSource(client);
    const id = new TmdbId(302, undefined, undefined);

    await expect(source.handle(ctx, 'movie', id)).rejects.toThrow('No Vyla stream passed playback validation');
    await expect(source.handle(ctx, 'movie', id)).resolves.toHaveLength(1);
  });

  test('returns no results when the provider returns an empty candidate list', async () => {
    const client = new MockVylaClient();
    client.responses.push({ allUrls: [] });

    await expect(createSource(client).handle(ctx, 'movie', new TmdbId(303, undefined, undefined))).resolves.toStrictEqual([]);
    expect(playbackCheck).not.toHaveBeenCalled();
  });

  test('publishes shared title subtitles and per-stream subtitles on the matching Stremio streams', async () => {
    const generalUrl = 'https://cdn.example.com/general.srt';
    const englishUrl = 'https://cdn.example.com/english.vtt';
    const deniedUrl = 'https://cdn.example.com/denied.vtt';
    const getSubtitles = jest.fn(async () => [{ file: generalUrl, label: 'FRA' }]);
    const client = Object.assign(new MockVylaClient(), { getSubtitles });
    client.responses.push(
      { url: 'https://cdn.example.com/a.mp4', subtitles: [
        { url: englishUrl, language: 'en-US' },
        { url: generalUrl, language: 'French' },
        { url: deniedUrl, language: 'de' },
      ] },
      { url: 'https://cdn.example.com/b.mp4' },
    );
    jest.mocked(checkSubtitle).mockImplementation(async url => url.href !== deniedUrl);
    const logger = winston.createLogger({ silent: true });
    const resolver = new StreamResolver(logger, new ExtractorRegistry(logger, []), client);
    const sources = [createSource(client), createSource(client, PROVIDERS[1])];

    const { streams } = await resolver.resolve(ctx, sources, 'series', new TmdbId(305, 2, 3));
    expect(getSubtitles).toHaveBeenCalledTimes(1);
    expect(getSubtitles).toHaveBeenCalledWith(ctx, new TmdbId(305, 2, 3), expect.any(AbortSignal));
    expect(streams).toHaveLength(2);
    expect(streams.find(stream => stream.url?.endsWith('a.mp4'))?.subtitles).toEqual([
      { id: expect.stringMatching(/^[0-9a-f]{64}$/), url: generalUrl, lang: 'fra' },
      { id: expect.stringMatching(/^[0-9a-f]{64}$/), url: englishUrl, lang: 'eng' },
    ]);
    expect(streams.find(stream => stream.url?.endsWith('b.mp4'))?.subtitles).toEqual([
      { id: expect.stringMatching(/^[0-9a-f]{64}$/), url: generalUrl, lang: 'fra' },
    ]);
  });

  test('allows disabling checks without serving unchecked URLs from cache when checks are reenabled', async () => {
    withVylaEnv({ VYLA_PLAYBACK_CHECK: 'off' });
    const client = new MockVylaClient();
    const id = new TmdbId(304, undefined, undefined);
    client.responses.push({ url: 'https://cdn.example.com/unchecked.mp4', server: ' ' }, { url: 'https://cdn.example.com/checked.mp4' });

    const [unchecked] = await createSource(client).handle(ctx, 'movie', id);
    expect(unchecked?.resolved?.label).toBe('Vidlink');
    expect(playbackCheck).not.toHaveBeenCalled();

    withVylaEnv({});
    const [checked] = await createSource(client).handle(ctx, 'movie', id);
    expect(checked?.url.href).toBe('https://cdn.example.com/checked.mp4');
    expect(playbackCheck).toHaveBeenCalledTimes(1);
  });
});

describe('createVylaPack', () => {
  afterEach(() => {
    withVylaEnv({});
  });

  test('reports a switched off pack', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key', VYLA_ENABLED: 'off' });

    const pack = await createVylaPack(fetcher, fakeSdkLoader().loadSdk);

    expect(pack.sources).toStrictEqual([]);
    expect(pack.status).toStrictEqual({
      available: false,
      reason: 'VYLA_ENABLED=off',
      providers: DEFAULT_VYLA_PROVIDERS,
    });
  });

  test('falls back to the bundled SDK loader when no loader is injected', async () => {
    withVylaEnv({});

    const pack = await createVylaPack(fetcher);

    expect(pack.status.reason).toBe('VYLA_TMDB_API_KEY is not set');
  });

  test('reports a missing TMDB API key and the configured providers', async () => {
    withVylaEnv({ VYLA_PROVIDERS: 'vidlink, vidzee' });

    const pack = await createVylaPack(fetcher, fakeSdkLoader().loadSdk);

    expect(pack.sources).toStrictEqual([]);
    expect(pack.status).toStrictEqual({
      available: false,
      reason: 'VYLA_TMDB_API_KEY is not set',
      providers: ['vidlink', 'vidzee'],
    });
  });

  test('reports an SDK that can not be loaded', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key' });

    const pack = await createVylaPack(fetcher, async () => {
      throw new Error('Cannot find module @vyla-entertainment/sdk');
    });

    expect(pack.status.available).toBe(false);
    expect(pack.status.reason).toBe('@vyla-entertainment/sdk could not be loaded (Cannot find module @vyla-entertainment/sdk)');
  });

  test('stringifies a non-Error SDK failure', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key' });

    const pack = await createVylaPack(fetcher, () => Promise.reject('boom'));

    expect(pack.status.reason).toBe('@vyla-entertainment/sdk could not be loaded (boom)');
  });

  test('reports an SDK without enabled providers', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key' });

    const pack = await createVylaPack(fetcher, fakeSdkLoader([]).loadSdk);

    expect(pack.status).toStrictEqual({
      available: false,
      reason: 'the SDK reports no enabled providers',
      providers: DEFAULT_VYLA_PROVIDERS,
    });
  });

  test('creates one cached source per available provider', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key' });

    const { loadSdk, constructedWith } = fakeSdkLoader();
    const pack = await createVylaPack(fetcher, loadSdk);

    expect(pack.sources.map(source => source.id)).toStrictEqual(['vyla-vidlink', 'vyla-vidzee']);
    expect(pack.sources.map(source => source.ttl)).toStrictEqual([3600000, 3600000]);
    expect(pack.status).toStrictEqual({
      available: true,
      providers: ['Vyla Vidlink', 'Vyla VidZee'],
    });
    expect(constructedWith).toStrictEqual([{ tmdbApiKey: 'tmdb-key' }]);
  });

  test('uses the configured providers and skips unknown or disabled ones', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key', VYLA_PROVIDERS: 'vidzee, missing-provider, disabled-one, vidlink' });

    const pack = await createVylaPack(fetcher, fakeSdkLoader().loadSdk);

    expect(pack.sources.map(source => source.id)).toStrictEqual(['vyla-vidzee', 'vyla-vidlink']);
    expect(pack.sources.map(source => source.label)).toStrictEqual(['Vyla VidZee', 'Vyla Vidlink']);
    expect(pack.sources.map(source => source.contentTypes)).toStrictEqual<ContentType[][]>([['movie', 'series'], ['movie', 'series']]);
  });

  test('reports when none of the configured providers is available', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key', VYLA_PROVIDERS: 'missing-provider' });

    const pack = await createVylaPack(fetcher, fakeSdkLoader().loadSdk);

    expect(pack.sources).toStrictEqual([]);
    expect(pack.status).toStrictEqual({
      available: false,
      reason: 'none of the configured providers (missing-provider) is available',
      providers: ['missing-provider'],
    });
  });
});

describe('createVylaSources', () => {
  afterEach(() => {
    withVylaEnv({});
  });

  test('returns no sources without a TMDB API key', async () => {
    withVylaEnv({});

    expect(await createVylaSources(fetcher, fakeSdkLoader().loadSdk)).toStrictEqual([]);
    expect(getVylaStatus().reason).toBe('VYLA_TMDB_API_KEY is not set');
  });

  test('publishes the pack status for the configure page', async () => {
    withVylaEnv({ VYLA_TMDB_API_KEY: 'tmdb-key' });

    const sources = await createVylaSources(fetcher, fakeSdkLoader().loadSdk);

    expect(sources.map(source => source.id)).toStrictEqual(['vyla-vidlink', 'vyla-vidzee']);
    expect(getVylaStatus()).toStrictEqual({ available: true, providers: ['Vyla Vidlink', 'Vyla VidZee'] });
  });
});

describe('Vyla status', () => {
  test('stores the latest pack status for the configure page', () => {
    setVylaStatus({ available: false, reason: 'not loaded yet', providers: [] });
    expect(getVylaStatus()).toStrictEqual({ available: false, reason: 'not loaded yet', providers: [] });

    setVylaStatus({ available: true, providers: ['Vyla Vidlink'] });

    expect(getVylaStatus()).toStrictEqual({ available: true, providers: ['Vyla Vidlink'] });
  });
});
